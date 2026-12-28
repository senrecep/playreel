// Joins the simulation to an engine and, in test mode only, to the outside world.
// Engine-neutral: Phaser calls tick() from Scene.update, three.js from setAnimationLoop.
import { reveal } from './loading.ts';
import { createMenu, MENU } from './menu.ts';
import { createPanel } from './panel.ts';
import { createRecorder, playBack, type Replay } from './replay.ts';
import { createSaves, type Loaded } from './saves.ts';
import { use } from './settings.ts';
import { createPacer, createSteps, type Between } from './steps.ts';
import { isSaved, STEP, type Input, type Saved, type State, type Sim } from './sim.ts';
import { TEXT } from './text.ts';
import './touch.ts';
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

/** For the audit of the view: the player stands at this place of the page, and it is off the screen or a button lies on it. */
export const hidden = (x: number, y: number): string[] => (document.elementFromPoint(x, y) instanceof HTMLCanvasElement ? [] : ['The player cannot be seen']);

const painted = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

/** `between` draws the picture between two steps. Without it `shown` is the last step as it is. */
export function createHarness(sim: Sim, readInput: () => Input, audit: () => string[] = () => [], between?: Between<State>) {
  const recorder = allowTest ? createRecorder(sim.seed) : undefined;
  const loop = createSteps<State>(sim, () => {
    const input = readInput();
    recorder?.step(input);
    sim.step(input);
  }, testMode ? undefined : between); // In a test the picture is the state that the test reads.
  let clock = 0;
  let paused = false;
  let shown = false; // Behind the loading screen nothing pauses, nothing is saved, and a saved round waits.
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
  const { backup, broken, newer, ...say } = TEXT.trouble, trouble: Partial<Record<Loaded<Saved>['from'], string>> = { backup, broken, newer };
  const now = () => JSON.stringify(sim.save());
  let kept = saves.load(), last = ''; // `last` is the round as this tab loaded or saved it.
  const take = (round: Saved) => { sim.load(round); recorder?.load(round); loop.cut(); last = now(); };
  let asked = false;
  const write = () => {
    if (!saves.save(sim.save())) return menu.tell(kept.from === 'newer' ? newer : say.blocked);
    last = now();
    // A browser may throw away what a page has stored. This asks it not to, once there is something to lose. Some ask the player, some refuse.
    if (!asked) void navigator.storage?.persist?.().catch(() => {});
    asked = true;
  };
  /** Another tab went on with the round. Go on from there, or the older round of this tab would replace it. */
  const follow = () => {
    if (!shown || !saves.changed()) return false;
    const other = saves.load();
    if (other.from !== 'newer' && other.from !== 'saved') return false;
    kept = other;
    if ('data' in other) take(other.data);
    menu.tell(trouble[other.from] ?? say.tab);
    open(true);
    return true;
  };
  /** Only a round that was played here since the last save. A title screen or an idle tab must not replace one. */
  const save = () => { if (shown && sim.state.phase !== 'ready' && now() !== last && !follow()) write(); };
  const menu = createMenu(open, () => {
    const seed = Date.now() >>> 0;
    sim.reset(seed);
    recorder?.begin(seed);
    loop.cut();
    clock = 0;
    open(false);
    write();
  });
  if ('data' in kept && kept.data.state.phase === 'playing') take(kept.data);
  if (trouble[kept.from]) menu.tell(trouble[kept.from]!);
  setInterval(() => { if (!paused) save(); }, 5000);
  addEventListener('pagehide', save);
  addEventListener('storage', follow);
  let unlocked = -Infinity;
  document.addEventListener('pointerlockchange', (e) => { if (!document.pointerLockElement) unlocked = e.timeStamp; });
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    // The Escape that ends a pointer lock has just paused the game. It must not go on at once.
    // The times of the events: on a busy page the handlers run much later.
    if (MENU.includes(e.code)) open(!paused || (e.code === 'Escape' && e.timeStamp - unlocked < 300));
  });
  addEventListener('pointerdown', () => pause(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); save(); } });
  addEventListener('webglcontextlost', () => pause(true), true);

  document.documentElement.lang = TEXT.lang;
  let pace = 1; // "Game speed": a help for players. The steps stay the same, they only come slower, so bots and replays know nothing of it.
  use('speed', (part) => { pace = parseInt(part) / 100; });
  const leaveOut = createPacer();
  let most: number | undefined; // Pictures per second, 0 for all.

  const steps = (seconds: number) => {
    if (paused) return;
    clock += seconds;
    loop.run(seconds);
  };

  return {
    pause,
    /** Seconds for effects. Unlike `state.time` it goes on after a win or a loss, and in test mode only `advance()` moves it. */
    get clock() { return clock; },
    /** The state to draw. Each call mixes it anew. */
    get shown() { return loop.shown; },
    /** Call once per frame with the real time since the last frame. Does nothing in test mode. */
    tick(deltaMs: number): void {
      menu.frame();
      // Never below 0: after a long first frame the clock of the browser can lie behind, and the rules would stand still for as long.
      if (!testMode && shown) steps(Math.max(0, Math.min(deltaMs, 100)) / 1000 * pace);
    },
    /** `if (harness.skip(now)) return;` first in the loop of a 3D view: "Pictures per second". */
    skip(now: number): boolean {
      if (most === undefined) use('pictures', (value) => { most = Number(value) || 0; }); // The menu shows it only where somebody asks.
      return !testMode && !!most && leaveOut(now, most);
    },
    /** Call when assets are loaded and the first frame can be drawn. More tables of numbers get sliders too: ready({ Look: LOOK }). */
    ready(tables: Record<string, object> = {}): void {
      shown = true;
      reveal(testMode);
      if (trouble[kept.from]) open(true); // The player must see it before the new round begins.
      else pause(true); // Only a round from a save is already playing.
      watchForUpdate(save);
      if (!recorder) return;
      createPanel({ Rules: TUNING, ...tables }, recorder.replay);
      if (!testMode) return;
      window.__GAME__ = {
        ready: true,
        seed: (n) => { loop.cut(); clock = 0; pause(false); sim.reset(n); recorder.begin(n); },
        state: () => structuredClone(sim.state),
        advance: async (ms) => { steps(ms / 1000); await painted(); return structuredClone(sim.state); },
        scenario: async (name) => { sim.scenario(name); recorder.scenario(name); await painted(); return structuredClone(sim.state); },
        recording: recorder.replay,
        replay: async (saved, seconds = Infinity) => {
          loop.cut();
          clock = 0;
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
