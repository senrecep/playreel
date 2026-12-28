// Every word that a player reads. For another language translate this file, and the few words of index.html that must be there before any module loads.
import type { ACTIONS } from './input.ts';
import type { Settings } from './settings.ts';
import type { State } from './sim.ts';

export const TEXT = {
  lang: 'en',
  banner: {
    ready: 'Reach every gate before the clock runs out\nArrows or WASD to drive. On a phone hold a side\nSpace or tap to start', playing: '', won: 'You made it\nSpace or tap', lost: 'Out of time\nSpace or tap',
  } satisfies Record<State['phase'], string>,
  gates: (left: number, score: number, all: number) => `${left.toFixed(1)} s · ${score} / ${all}`,
  speed: (kmh: number) => `${kmh} km/h`,
  /** The menu puts the keys beside them, from input.ts. */
  actions: { left: 'Steer left', right: 'Steer right', gas: 'Faster', brake: 'Brake, then back', start: 'Start', menu: 'Menu' } satisfies Record<keyof typeof ACTIONS | 'menu', string>,
  /** What is no key, for the same list. */
  others: [['On a phone', 'Hold a side of the screen and the car drives there. Both sides brake']],
  caps: { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Enter: 'Enter', Escape: 'Escape', ShiftLeft: 'Shift', ShiftRight: 'Shift', Minus: '-', Equal: '=' } as Record<string, string>,
  settings: {
    volume: 'Volume', effects: 'Effects', music: 'Music', look: 'Camera speed', quality: 'Picture', pictures: 'Pictures per second', speed: 'Game speed',
    follow: 'Camera turns by itself', shake: 'Shake and flashes', frameRate: 'Show frame rate',
  } satisfies Record<keyof Settings, string>,
  choices: { low: 'low', medium: 'medium', high: 'high', all: 'all' } as Record<string, string>,
  menu: {
    name: 'Menu', title: 'Paused', go: 'Continue', restart: 'Start again', more: 'More settings', defaults: 'Default settings', keys: 'Keys', rate: 'fps',
    feedback: 'Feedback', ask: 'What happened, or what did you miss?', copy: 'Copy with details', copied: 'Copied. Paste it into a message to the person who gave you the game.',
  },
  trouble: {
    backup: 'The last save could not be read. This is the one before it.',
    broken: 'The saved round could not be read, so this is a new one. The old one is not deleted.',
    newer: 'The saved round comes from a newer version of the game. Reload the page to go on with it. Here nothing is saved.',
    blocked: 'This browser does not keep your progress here.',
    tab: 'The round went on in another tab. You continue from there.',
  },
  update: { ready: 'A new version is ready.', now: 'Update', later: 'Later' },
};
