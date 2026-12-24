// Joins the simulation to an engine and, in test mode only, to the outside world.
// Engine-neutral: Phaser calls tick() from Scene.update, three.js from setAnimationLoop.
import { reveal } from './loading.ts';
import { createMenu } from './menu.ts';
import { createPanel } from './panel.ts';
import { createRecorder, playBack, type Replay } from './replay.ts';
import { createSaves } from './saves.ts';
import { isSaved, STEP, type Input, type Saved, type State, type Sim } from './sim.ts';
import { TUNING } from './tuning.ts';
import { watchForUpdate } from './update.ts';

export interface GameHook {
  ready: boolean;
  seed(n: number): void;
  state(): State;
  /** Runs the simulation for this long in fixed steps, then resolves once the result is on screen. */
  advance(ms: number): Promise<State>;
  scenario(name: string): Promise<State>;
  /** The round so far, as the panel saves it. */
  recording(): Replay;
  /** Plays a saved round again, whole or for this many seconds, and shows the last picture of it. */
  replay(saved: Replay, seconds?: number): Promise<State>;
  /** Problems the view can see for itself, such as text outside the screen. Empty means none. */
  audit(): string[];
}
declare global { interface Window { __GAME__?: GameHook } }

const allowTest = import.meta.env.DEV || import.meta.env.MODE === 'playtest';
export const testMode = allowTest && new URLSearchParams(location.search).has('test');

const painted = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

export function createHarness(sim: Sim, readInput: () => Input, audit: () => string[] = () => []) {
  const recorder = allowTest ? createRecorder(sim.seed) : undefined;
  let left = 0;
  let clock = 0;
  let paused = false;
  let shown = false; // Behind the loading screen nothing pauses and nothing is saved.
  const open = (on: boolean) => {
    if (!shown) return;
    paused = on;
    document.body.classList.toggle('paused', on);
    menu.show(on);
  };
  /** Stops the rules and opens the menu. Only a running round pauses by itself. */
  const pause = (on: boolean) => { if (!on || sim.state.phase === 'playing') open(on); };

  // The round goes on after a reload. Raise the version when `Saved` in sim.ts changes, see saves.ts.
  const saves = createSaves<Saved>({ key: `round:${location.pathname}`, version: 1, upgrades: {}, valid: isSaved });
  const save = () => { if (shown && !saves.save(sim.save())) menu.tell('This browser does not keep your progress here.'); };
  const menu = createMenu(open, () => {
    const seed = Date.now() >>> 0;
    sim.reset(seed);
    recorder?.begin(seed);
    left = clock = 0;
    open(false);
    save();
  });
  const kept = saves.load();
  if ('data' in kept && kept.data.state.phase === 'playing') { sim.load(kept.data); recorder?.load(kept.data); }
  if (['broken', 'newer'].includes(kept.from)) menu.tell('The saved round could not be read.');
  setInterval(() => { if (!paused) save(); }, 5000);
  addEventListener('pagehide', save);
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'KeyP') open(!paused);
    if (e.code === 'Escape') open(true); // Escape also ends a pointer lock, which pauses too. A toggle would undo that.
  });
  addEventListener('pointerdown', () => pause(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); save(); } });
  addEventListener('webglcontextlost', () => pause(true), true);

  const steps = (seconds: number) => {
    if (paused) return;
    clock += seconds;
    left += seconds;
    // The small margin stops float error from dropping the last step.
    while (left >= STEP - 1e-9) {
      const input = readInput();
      recorder?.step(input);
      sim.step(input);
      left -= STEP;
    }
  };

  return {
    pause,
    /** Seconds for effects. Unlike `state.time` it goes on after a win or a loss, and in test mode only `advance()` moves it. */
    get clock() { return clock; },
    /** Call once per frame with the real time since the last frame. Does nothing in test mode. */
    tick(deltaMs: number): void {
      menu.frame();
      if (!testMode) steps(Math.min(deltaMs, 100) / 1000);
    },
    /** Call when assets are loaded and the first frame can be drawn. More tables of numbers get sliders too: ready({ Look: LOOK }). */
    ready(tables: Record<string, object> = {}): void {
      shown = true;
      reveal(testMode);
      pause(true); // Only a round from a save is already playing.
      watchForUpdate(save);
      if (!recorder) return;
      createPanel({ Rules: TUNING, ...tables }, recorder.replay);
      if (!testMode) return;
      window.__GAME__ = {
        ready: true,
        seed: (n) => { left = clock = 0; pause(false); sim.reset(n); recorder.begin(n); },
        state: () => structuredClone(sim.state),
        advance: async (ms) => { steps(ms / 1000); await painted(); return structuredClone(sim.state); },
        scenario: async (name) => { sim.scenario(name); recorder.scenario(name); await painted(); return structuredClone(sim.state); },
        recording: recorder.replay,
        replay: async (saved, seconds = Infinity) => {
          left = clock = 0;
          pause(false);
          let steps = Math.round(seconds / STEP);
          for (const _ of playBack(sim, saved)) {
            clock += STEP;
            if (--steps <= 0) break;
          }
          await painted();
          return structuredClone(sim.state);
        },
        audit,
      };
    },
  };
}
