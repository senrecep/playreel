// What the player can change. The menu shows a setting only when some part of the game listens to it with `use()`.
import { createSaves } from './saves.ts';

export interface Settings {
  volume: number; effects: number; music: number;
  quality: 'low' | 'medium' | 'high';
  shake: boolean; frameRate: boolean;
  look: number; follow: boolean; // For third-person.md. Without a camera behind a figure nobody listens, and the menu leaves them out.
}
type Key = keyof Settings;

/** Numbers go from 0 to 1. `more` puts a setting under "More settings". */
export const SETTINGS: { [K in Key]: { label: string; value: Settings[K]; of?: readonly Settings[K][]; more?: true } } = {
  volume: { label: 'Volume', value: 0.8 },
  effects: { label: 'Effects', value: 1 },
  music: { label: 'Music', value: 0.6 },
  quality: { label: 'Picture', value: 'medium', of: ['low', 'medium', 'high'], more: true },
  look: { label: 'Camera speed', value: 0.5 },
  follow: { label: 'Camera turns by itself', value: true, more: true },
  shake: { label: 'Shake and flashes', value: !matchMedia('(prefers-reduced-motion: reduce)').matches, more: true },
  frameRate: { label: 'Show frame rate', value: false, more: true },
};
const keys = Object.keys(SETTINGS) as Key[];
const defaults = () => Object.fromEntries(keys.map((key) => [key, SETTINGS[key].value])) as unknown as Settings;

const saves = createSaves<Record<string, unknown>>({
  key: `settings:${location.pathname}`, version: 1, upgrades: {},
  valid: (d): d is Record<string, unknown> => !!d && typeof d === 'object',
});
export const settings = defaults();
const stored = (): Partial<Settings> => {
  const loaded = saves.load();
  return 'data' in loaded ? Object.fromEntries(keys.map((key) => [key, loaded.data[key]] as const).filter(([key, value]) => {
    const { of, value: first } = SETTINGS[key];
    return of ? (of as readonly unknown[]).includes(value) : typeof value === typeof first && (typeof value !== 'number' || (value >= 0 && value <= 1));
  })) : {};
};
Object.assign(settings, stored());

const listeners = new Map<Key, (() => void)[]>();
/** Calls `apply` now and after every change. */
export function use<K extends Key>(key: K, apply: (value: Settings[K]) => void): void {
  const run = () => apply(settings[key]);
  listeners.set(key, [...(listeners.get(key) ?? []), run]);
  run();
}
export const used = (): Key[] => keys.filter((key) => listeners.has(key));

export function change(values: Partial<Settings>): void {
  const before = { ...settings };
  Object.assign(settings, saves.changed() ? stored() : {}, values); // Another tab may have changed the others since.
  saves.save({ ...settings });
  for (const key of keys) if (settings[key] !== before[key]) listeners.get(key)?.forEach((run) => run());
}
export const resetSettings = (): void => change(defaults());
