// Saved games that survive a full storage, a broken file and an update of the game. Plain JSON, no engine objects.

export interface SaveRules<T> {
  key: string;
  /** Raise it when the shape of the data changes, and add the step from the old number. */
  version: number;
  /** upgrades[1] turns the data of version 1 into version 2, and so on. */
  upgrades: Record<number, (old: any) => unknown>;
  valid: (data: any) => data is T;
}
/** Tell the player about everything but 'saved' and 'new'. */
export type Loaded<T> = { from: 'saved' | 'backup'; data: T } | { from: 'new' | 'broken' | 'newer' | 'blocked' };

export function createSaves<T>({ key, version, upgrades, valid }: SaveRules<T>, store: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage) {
  const read = (name: string): Loaded<T> => {
    let text: string | null;
    try { text = store().getItem(name); } catch { return { from: 'blocked' }; }
    if (text === null) return { from: 'new' };
    try {
      let { version: from, data } = JSON.parse(text);
      if (from > version) return { from: 'newer' };
      for (; from < version; from++) data = upgrades[from](data);
      return valid(data) ? { from: 'saved', data } : { from: 'broken' };
    } catch { return { from: 'broken' }; }
  };
  const raw = () => { try { return store().getItem(key); } catch { return null; } };
  let seen: string | null = null;
  return {
    load(): Loaded<T> {
      seen = raw();
      const now = read(key);
      if (now.from !== 'broken') return now;
      const old = read(`${key}.bak`);
      return old.from === 'saved' ? { ...old, from: 'backup' } : now;
    },
    /** Another tab has saved since this one last loaded or saved. */
    changed(): boolean { const text = raw(); return text !== null && text !== seen; },
    /** False means it is not kept: storage is full or blocked, a newer game wrote the save, or `valid` refuses the data. */
    save(data: T): boolean {
      const now = read(key);
      if (now.from === 'newer' || !valid(data)) return false;
      const text = JSON.stringify({ version, data });
      // The same again would push the older save out of the backup, and other tabs would take it for news.
      if (now.from === 'saved' && text === raw()) { seen = text; return true; }
      try {
        // An update that cannot read the old save must not destroy it. A repaired one can still take it from here.
        if (now.from === 'broken') store().setItem(`${key}.broken`, store().getItem(key)!);
        // Only a good save becomes the backup. Otherwise a broken one would replace the last good one.
        if (now.from === 'saved') store().setItem(`${key}.bak`, store().getItem(key)!);
        store().setItem(key, text);
        seen = text;
        return true;
      } catch { return false; }
    },
  };
}
