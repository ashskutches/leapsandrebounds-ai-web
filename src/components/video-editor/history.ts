/** Undo and redo. Plain data, so it can be tested without a page. */
export interface History<T> { now: T; past: T[]; future: T[]; /** The step still being made, and when it last changed. */ open: string | null; at: number }

const MOST = 100, PAUSE_MS = 1000;
export const begin = <T>(now: T): History<T> => ({ now, past: [], future: [], open: null, at: 0 });

/**
 * One drag or one run of typing is one step. Changes with the same `step` are joined while they
 * follow each other quickly; a step that starts with "drag" is joined however long it takes.
 */
export function change<T>(h: History<T>, next: T, step: string | null, at: number): History<T> {
  if (next === h.now) return h;
  const same = step !== null && step === h.open && (step.startsWith("drag") || at - h.at < PAUSE_MS);
  return { now: next, past: same ? h.past : [...h.past, h.now].slice(-MOST), future: [], open: step, at };
}
export const undo = <T>(h: History<T>): History<T> => (h.past.length ? { now: h.past.at(-1)!, past: h.past.slice(0, -1), future: [h.now, ...h.future], open: null, at: 0 } : h);
export const redo = <T>(h: History<T>): History<T> => (h.future.length ? { now: h.future[0]!, past: [...h.past, h.now], future: h.future.slice(1), open: null, at: 0 } : h);
