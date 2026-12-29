/** The time on screen. It changes with every frame, so it is kept out of the editor's own state. */
import { useSyncExternalStore } from "react";

export interface Now { time: number; playing: boolean }
export class Clock {
  private now: Now = { time: 0, playing: false };
  private total = 0;
  private listeners = new Set<() => void>();
  get = () => this.now;
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  private set(next: Now) { if (next.time === this.now.time && next.playing === this.now.playing) return; this.now = next; for (const f of this.listeners) f(); }
  /** After an edit the video can be shorter than where we were. */
  setTotal(total: number) { this.total = total; this.set({ time: Math.min(this.now.time, total), playing: this.now.playing && total > 0 }); }
  seek(time: number) { this.set({ ...this.now, time: Math.min(this.total, Math.max(0, time)) }); }
  play() { if (this.total) this.set({ time: this.now.time >= this.total ? 0 : this.now.time, playing: true }); }
  pause() { this.set({ ...this.now, playing: false }); }
  toggle() { if (this.now.playing) this.pause(); else this.play(); }
  tick(seconds: number) { const time = this.now.time + seconds; this.set(time >= this.total ? { time: this.total, playing: false } : { time, playing: this.now.playing }); }
}
export const useClock = (clock: Clock): Now => useSyncExternalStore(clock.subscribe, clock.get, clock.get);
