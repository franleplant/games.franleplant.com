import { validPlan, type Plan, type Shot, stages } from "./garden.ts";
import { closeGameAudio, gameAudio, gameOutput } from "../../src/audio-session.ts";

export type RecordBook = { stars: number; cleared: number; save: Plan | null };
function key(stage: number, night: boolean) {
  return (night ? "petal-keep-moon-v1-" : "petal-keep-v1-") + stage;
}
function read(stage: number, night = false): RecordBook {
  try {
    const data: RecordBook = JSON.parse(localStorage.getItem(key(stage, night)) ?? "null");
    if (
      data &&
      Number.isInteger(data.stars) &&
      data.stars >= 0 &&
      data.stars <= 3 &&
      Number.isInteger(data.cleared) &&
      data.cleared >= 0
    ) {
      if (!validPlan(data.save) || data.save.stage !== stage || !!data.save.night !== night)
        data.save = null;
      return data;
    }
  } catch {
    /* Private mode can deny storage. Keep the book in memory. */
  }
  return { stars: 0, cleared: 0, save: null };
}
export const campaign = stages.map((_, i) => read(i));
export const nights = stages.map((_, i) => read(i, true));
// Keep both original milestones when adding gardens beyond Starfall Peak.
export const starfall = 8;
export const moonOpen = () => campaign.slice(0, starfall + 1).every((entry) => entry.stars > 0);
export function sails() {
  const cleared = nights.filter((entry) => entry.stars).length;
  return cleared === nights.length ? "prism" : cleared > starfall ? "gold" : "plain";
}
export function lastNight() {
  try {
    return moonOpen() && localStorage.getItem("petal-keep-mode") === "moon";
  } catch {
    return false;
  }
}
export function lastGarden(book: RecordBook[]) {
  try {
    const current = Number(localStorage.getItem("petal-keep-current"));
    if (book[current]?.save || book[current]?.stars) return current;
  } catch {}
  return Math.max(
    0,
    book.findLastIndex((entry) => entry.save !== null),
  );
}
export function persist(stage: number, book: RecordBook[]) {
  const night = book === nights;
  try {
    const stored = read(stage, night);
    book[stage].stars = Math.max(book[stage].stars, stored.stars);
    book[stage].cleared = Math.max(book[stage].cleared, stored.cleared);
    localStorage.setItem(key(stage, night), JSON.stringify(book[stage]));
    localStorage.setItem("petal-keep-mode", night ? "moon" : "day");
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
    const leave = () => this.sleep();
    window.addEventListener("blur", leave);
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) leave();
    });
  }
  private sleep() {
    if (!this.ctx) return;
    // Some interrupted sessions never resume. Start fresh on the next user gesture.
    this.ctx = undefined;
    closeGameAudio();
  }
  toggle() {
    this.muted = !this.muted;
    try {
      localStorage.setItem("petal-keep-silent", this.muted ? "1" : "0");
    } catch {}
    if (this.muted) this.sleep();
    else {
      this.unlock();
      this.tone(660, 0.14);
    }
  }
  unlock() {
    if (this.muted || document.hidden) return;
    const ctx = gameAudio();
    if (ctx !== this.ctx) {
      // Shot throttles use the audio clock, which restarts at zero.
      this.lastShot.fill(-1);
      this.lastShatter = -1;
      this.ctx = ctx;
    }
  }
  tone(freq: number, duration = 0.09, volume = 0.037, delay = 0, end = freq * 1.06) {
    if (this.muted || !this.ctx || this.ctx.state === "closed") return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(gameOutput(this.ctx));
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }
  private lastShot = [-1, -1, -1];
  private lastShatter = -1;
  attack(e: Shot) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (e.shatters.length && now - this.lastShatter > 0.12) {
      this.lastShatter = now;
      this.tone(1319, 0.17, 0.025, 0.071, 988);
      this.tone(1976, 0.23, 0.012, 0.095, 1568);
    }
    if (now - this.lastShot[e.kind] < 0.057) return;
    this.lastShot[e.kind] = now;
    if (e.kind === 0) {
      this.tone(
        e.end ? 1175 : e.burst ? 880 : 660,
        e.end ? 0.19 : 0.088,
        e.burst ? 0.024 : 0.015,
        0,
        e.end ? 147 : 390,
      );
      if (e.second) this.tone(784, 0.07, 0.013, 0.049, 490);
    } else if (e.kind === 1) {
      this.tone(988, 0.24, 0.017, 0, 1050);
      this.tone(e.burst ? 1976 : 1480, 0.29, 0.012, 0.058, 1475);
    } else {
      this.tone(260, 0.135, 0.023, 0, 380);
      this.tone(e.tier === 2 ? 168 : 205, 0.23, 0.064, 0.12, 56);
      this.tone(390, 0.078, 0.026, 0.134, 87);
    }
  }
  chord(notes: number[]) {
    notes.forEach((f, i) => this.tone(f, 0.28, 0.058, 0.102 * i, f));
  }
}
