import { validPlan, type Plan, stages } from "./garden.ts";

export type RecordBook = { stars: number; cleared: number; save: Plan | null };
function read(stage: number): RecordBook {
  try {
    const data: RecordBook = JSON.parse(localStorage.getItem("petal-keep-v1-" + stage) ?? "null");
    if (
      data &&
      Number.isInteger(data.stars) &&
      data.stars >= 0 &&
      data.stars <= 3 &&
      Number.isInteger(data.cleared) &&
      data.cleared >= 0
    ) {
      if (!validPlan(data.save) || data.save.stage !== stage) data.save = null;
      return data;
    }
  } catch {
    /* Private mode can deny storage. Keep the book in memory. */
  }
  return { stars: 0, cleared: 0, save: null };
}
export const book = stages.map((_, i) => read(i));
export function lastGarden() {
  try {
    const current = Number(localStorage.getItem("petal-keep-current"));
    if (book[current]?.save) return current;
  } catch {}
  return Math.max(
    0,
    book.findLastIndex((entry) => entry.save !== null),
  );
}
export function persist(stage: number) {
  try {
    const stored = read(stage);
    book[stage].stars = Math.max(book[stage].stars, stored.stars);
    book[stage].cleared = Math.max(book[stage].cleared, stored.cleared);
    localStorage.setItem("petal-keep-v1-" + stage, JSON.stringify(book[stage]));
    localStorage.setItem("petal-keep-current", String(stage));
  } catch {
    /* Still playable without a save. */
  }
}

export class Sound {
  private ctx?: AudioContext;
  muted = false;
  constructor() {
    try {
      this.muted = localStorage.getItem("petal-keep-silent") === "1";
    } catch {}
  }
  toggle() {
    this.muted = !this.muted;
    try {
      localStorage.setItem("petal-keep-silent", this.muted ? "1" : "0");
    } catch {}
    if (!this.muted) {
      this.unlock();
      this.tone(660, 0.14);
    }
  }
  unlock() {
    if (this.muted || !window.AudioContext) return;
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
    } catch {
      /* Audio is optional. */
    }
  }
  tone(freq: number, duration = 0.09, volume = 0.037, delay = 0, end = freq * 1.06) {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }
  chord(notes: number[]) {
    notes.forEach((f, i) => this.tone(f, 0.28, 0.058, 0.102 * i, f));
  }
}
