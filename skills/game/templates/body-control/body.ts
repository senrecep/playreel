// The body of the player as a controller: camera, pose model, neutral values. The pictures stay on the device, but the
// library sends usage numbers to Google. body-control.md says how to tell the player, or how to stop it.
// This file is also its own worker, so the detection never holds up a frame of the game.
import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';

/** Left and right are those of the player, as in a mirror. All zeros while nobody is seen. */
export interface BodyInput { lean: number; crouch: number; armsUp: number; jump: boolean; seen: boolean }
type Points = Float64Array;

/** Distances in torso lengths, shoulder to hip, so they hold for children and at any distance. [starts, full] */
const RANGE = { lean: [0.06, 0.28], crouch: [0.12, 0.5], armsUp: [0.1, 0.8] } as const;
const JUMP = { on: 0.16, off: 0.08 };
const CALIBRATE_MS = 1000, STILL = 0.12, LOST_MS = 400, FORGET_MS = 3000;
/** Landmark numbers of the model. Left comes first in each pair. */
const USED = [11, 12, 15, 16, 23, 24], [SHOULDER, WRIST, HIP] = [0, 4, 8];
const NOBODY: BodyInput = { lean: 0, crouch: 0, armsUp: 0, jump: false, seen: false };

if ('importScripts' in globalThis) {
  let model: PoseLandmarker | undefined;
  onmessage = async ({ data }: MessageEvent<{ base: string } | { frame: ImageBitmap; at: number }>) => {
    try {
      if ('base' in data) {
        // `true` picks the ES module build of the loader. The other one does not run in a module worker.
        model = await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(data.base, true), {
          baseOptions: { modelAssetPath: `${data.base}/pose_landmarker_lite.task`, delegate: 'CPU' }, runningMode: 'VIDEO',
        });
        return postMessage('ready');
      }
      const found = model?.detectForVideo(data.frame, data.at).landmarks[0];
      data.frame.close();
      postMessage({ at: data.at, found: found && USED.map((n) => found[n]) });
    } catch (error) { postMessage(String(error)); }
  };
}

/** One Euro filter: steady while the player stands, quick while the player moves. */
function oneEuro(minCutoff = 1.5, beta = 8) {
  let last: number | undefined, speed = 0;
  const mix = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
  return (value: number, dt: number): number => {
    if (last === undefined) return last = value;
    speed += ((value - last) / dt - speed) * mix(1, dt);
    return last += (value - last) * mix(minCutoff + beta * Math.abs(speed), dt);
  };
}

const ramp = (v: number, [from, to]: readonly [number, number]) => Math.min(1, Math.max(0, (v - from) / (to - from)));
const middle = (p: Points, i: number) => [(p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2] as const;
function measure(p: Points) {
  const [sx, sy] = middle(p, SHOULDER), [hx, hy] = middle(p, HIP);
  return { tilt: hx - sx, shoulder: sy, hip: hy, torso: Math.hypot(sx - hx, sy - hy) };
}

/** Call it from a click, after the player has read why. `base` holds the model and the wasm files, see body-control.md. */
export function startBody(base = 'pose') {
  let worker: Worker | undefined, stream: MediaStream | undefined, stopped = false;
  let filters: ReturnType<typeof oneEuro>[] = [], still: { at: number; p: Points }[] = [];
  let neutral: ReturnType<typeof measure> | undefined, now = NOBODY, seenAt = -Infinity;
  const video = document.createElement('video');
  video.muted = video.playsInline = true;

  const calibrate = () => { neutral = undefined; still = []; now = NOBODY; };
  const stop = () => {
    stopped = true;
    stream?.getTracks().forEach((track) => track.stop());
    worker?.terminate();
    calibrate();
  };

  function take(at: number, found?: NormalizedLandmark[]): void {
    // Shoulders and hips must be in the picture. The model also guesses points that are not.
    if (!found || [0, 1, 4, 5].some((i) => found[i].visibility < 0.5)) return;
    const dt = (at - seenAt) / 1000;
    if (dt * 1000 > LOST_MS) { filters = USED.flatMap(() => [oneEuro(), oneEuro()]); still = []; }
    if (dt * 1000 > FORGET_MS) calibrate();
    seenAt = at;
    const wide = video.videoWidth / video.videoHeight;
    const p = Float64Array.from(found.flatMap(({ x, y }) => [x * wide, y]), (v, i) => filters[i](v, dt));
    const m = measure(p);
    if (!neutral) {
      still.push({ at, p });
      if (p.some((v, i) => Math.abs(v - still[0].p[i]) > STILL * m.torso)) still = [];
      else if (at - still[0].at >= CALIBRATE_MS) neutral = measure(p.map((_, i) => still.reduce((sum, s) => sum + s.p[i], 0) / still.length));
      return;
    }
    const size = neutral.torso, lean = (m.tilt - neutral.tilt) / size, drop = (m.hip - neutral.hip) / size;
    // shortcut: a step towards the camera also moves the hips down in the picture, use the feet if players walk about
    const rise = Math.min(-drop, (neutral.shoulder - m.shoulder) / size);
    const arms = Math.min(p[SHOULDER + 1] - p[WRIST + 1], p[SHOULDER + 3] - p[WRIST + 3]) / size;
    now = {
      lean: Math.sign(lean) * ramp(Math.abs(lean), RANGE.lean), crouch: ramp(drop, RANGE.crouch), armsUp: ramp(arms, RANGE.armsUp),
      jump: rise > (now.jump ? JUMP.off : JUMP.on), seen: true,
    };
  }

  async function open(): Promise<boolean> {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: 640, height: 480, frameRate: 30 } });
      if (stopped) { stop(); return false; }
      video.srcObject = stream;
      await video.play();
      const own = worker = new Worker(new URL('./body.ts', import.meta.url), { type: 'module' });
      await new Promise<void>((ready, failed) => {
        own.onmessage = ({ data }) => (data === 'ready' ? ready() : failed(new Error(data)));
        own.onerror = (e) => failed(new Error(e.message));
        own.postMessage({ base: new URL(base, document.baseURI).href });
      });
      own.onerror = stop;
      // One picture at a time: a slow device gets fewer answers, never a queue of old ones.
      const next = () => video.requestVideoFrameCallback(async (at) => {
        const frame = await createImageBitmap(video);
        own.postMessage({ frame, at }, [frame]);
      });
      own.onmessage = ({ data }) => {
        if (typeof data === 'string') return stop();
        take(data.at, data.found);
        next();
      };
      next();
      return true;
    } catch (error) {
      if (!stopped) console.warn('Body control is off:', error);
      stop();
      return false;
    }
  }

  return {
    /** True when the camera and the model run, false when the player said no or something is missing. */
    ready: open(),
    read: (): BodyInput => (performance.now() - seenAt < LOST_MS ? now : NOBODY),
    calibrate, stop,
  };
}
