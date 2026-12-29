/** Remembers a submitted-but-unconfirmed hash across reloads, to prevent paying twice. */
const KEY = 'stellar-pilot:pending';
export const pending = {
  save(hash: string, maxTime: number) { try { localStorage.setItem(KEY, JSON.stringify({ hash, maxTime })); } catch { /* storage blocked */ } },
  get(): { hash: string; maxTime: number } | null { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } },
  clear() { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } },
};
