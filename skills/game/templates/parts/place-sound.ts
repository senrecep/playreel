// Sound that comes from a place. For any engine. Metres, y up.
type P = { x: number; y: number; z: number };

/** Starting values. Up to `near` a sound has its full loudness, and half of it at each doubling of the way. Beyond `most` it is not played. */
export const PLACED = { near: 2, most: 80, speed: 343, /** Hertz that a wall lets through, and how much of them. */ wall: 600, through: 0.5 };

/** `to` is a channel, such as `effects` in sound.ts. */
export function createPlaces(context: BaseAudioContext, to: AudioNode) {
  const ear = context.listener;
  let here: P = { x: 0, y: 0, z: 0 };
  return {
    /** For each picture: where the ears are and which way one looks. Seen from behind: the place of the hero and the look of the camera. */
    listen(at: P, look: P): void {
      here = { x: at.x, y: at.y, z: at.z };
      if (!ear.positionX) { ear.setPosition(at.x, at.y, at.z); ear.setOrientation(look.x, look.y, look.z, 0, 1, 0); return; } // Older browsers.
      ear.positionX.value = at.x; ear.positionY.value = at.y; ear.positionZ.value = at.z;
      ear.forwardX.value = look.x; ear.forwardY.value = look.y; ear.forwardZ.value = look.z;
    },
    /** `hidden`: a wall stands between. For what moves, set `place.positionX.value` and so on. */
    play(buffer: AudioBuffer, at: P, { loud = 1, loop = false, hidden = false } = {}) {
      const far = Math.hypot(at.x - here.x, at.y - here.y, at.z - here.z);
      if (far > PLACED.most && !loop) return;
      const source = new AudioBufferSourceNode(context, { buffer, loop }), gain = new GainNode(context, { gain: loud * (hidden ? PLACED.through : 1) });
      const place = new PannerNode(context, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: PLACED.near, positionX: at.x, positionY: at.y, positionZ: at.z });
      source.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: hidden ? PLACED.wall : context.sampleRate / 2, Q: 0 })).connect(gain).connect(place).connect(to);
      source.onended = () => place.disconnect();
      source.start(context.currentTime + (loop ? 0 : far / PLACED.speed)); // 0.3 s after one sees it at 100 m.
      return { source, place };
    },
  };
}
