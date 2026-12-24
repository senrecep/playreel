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
  return {
    load(): Loaded<T> {
      const now = read(key);
      if (now.from !== 'broken') return now;
      const old = read(`${key}.bak`);
      return old.from === 'saved' ? { ...old, from: 'backup' } : now;
    },
    /** False means it is not kept: storage is full or blocked, or a newer game wrote the save. */
    save(data: T): boolean {
      const now = read(key);
      if (now.from === 'newer') return false;
      try {
        // Only a good save becomes the backup. Otherwise a broken one would replace the last good one.
        if (now.from === 'saved') store().setItem(`${key}.bak`, store().getItem(key)!);
        store().setItem(key, JSON.stringify({ version, data }));
        return true;
      } catch { return false; }
    },
  };
}
