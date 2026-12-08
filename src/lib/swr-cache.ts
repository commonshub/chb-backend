/**
 * Stale-while-revalidate, in memory: a value is served from memory right away; once it is older
 * than maxAgeMs, the first read after that refreshes it in the background (still answering with
 * the old value). Only the very first read of a key waits for it. A failed refresh keeps the old
 * value and tries again on the next read.
 */
export function swrCache<T>(maxAgeMs: number, now: () => number = Date.now) {
  const entries = new Map<string, { at: number; value: T }>();
  const loading = new Map<string, Promise<T>>();

  function load(key: string, loader: () => Promise<T>): Promise<T> {
    const running = loading.get(key);
    if (running) return running;
    const p = loader()
      .then((value) => {
        entries.set(key, { at: now(), value });
        return value;
      })
      .finally(() => loading.delete(key));
    loading.set(key, p);
    return p;
  }

  return {
    async get(key: string, loader: () => Promise<T>): Promise<T> {
      const e = entries.get(key);
      if (!e) return await load(key, loader);
      if (now() - e.at > maxAgeMs && !loading.has(key)) {
        load(key, loader).catch((error) => console.error(`[swr-cache] refreshing ${key.split("|")[0]} failed:`, (error as Error)?.message || error));
      }
      return e.value;
    },
    /** Forget it: the next read waits for a fresh value (after a change the reader must see). */
    drop(key: string) {
      entries.delete(key);
    },
    /** Out of date: the next read still answers at once, and refreshes it. */
    stale(key: string) {
      const e = entries.get(key);
      if (e) e.at = -Infinity;
    },
  };
}
