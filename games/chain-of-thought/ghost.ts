import { start, type Journey } from "./combat.ts";

// Practice and Ghost Run use identical opponents. The race carries health,
// links and stolen mods instead of issuing the practice kit at each gate.
export const opponents = [
  {
    name: "The Fox",
    id: "fox",
    stage: 0,
    seed: 4223,
    relic: 11,
    hint: "Flank her guard. Vary your finish.",
  },
  {
    name: "Stormcoil",
    id: "tempest",
    stage: 1,
    seed: 4222,
    relic: 5,
    hint: "Cut a gold orb, then the dragon.",
  },
  {
    name: "The Architect",
    id: "architect",
    stage: 4,
    seed: 4221,
    relic: 9,
    hint: "Parry the blades. Break both mirrors.",
  },
  {
    name: "Veil Moth",
    id: "moth",
    stage: 6,
    seed: 4224,
    relic: 17,
    hint: "Dodge the dive. Catch both sickles.",
  },
  {
    name: "Bell Warden",
    id: "warden",
    stage: 9,
    seed: 4225,
    hint: "Reverse the bell on white.",
  },
];

export function duel(i: number, assist: boolean): Journey {
  const { stage, seed } = opponents[i];
  return {
    ...start(assist, false, seed),
    stage,
    duel: true,
    charge: stage === 0 ? 0 : stage === 4 ? 4 : 2,
    mods: stage === 4 ? [0, 3, 5, 6] : [],
  };
}

// Damage events are sparse. Store each drop once, with cumulative times
// in hundredths of a second. The last event of each fight is its split.
type Cut = [time: number, remaining: number];
type Race = Cut[][];
const key = (assist: boolean) => "cot:ghost:1:" + (assist ? "story" : "standard");
const split = (race: Race, i: number) => race[i]?.at(-1)?.[0] ?? 0;
const guest = new Map<boolean, Race>();
export const clock = (time: number) =>
  Math.floor(time / 6000) + ":" + ((time % 6000) / 100).toFixed(2).padStart(5, "0");

export function readGhost(assist: boolean): Race | undefined {
  if (guest.has(assist)) return guest.get(assist);
  try {
    const race = JSON.parse(localStorage.getItem(key(assist)) || "null");
    if (!Array.isArray(race) || race.length !== opponents.length) return;
    let time = 0;
    for (const fight of race) {
      if (!Array.isArray(fight) || !fight.length || fight.length > 100) return;
      const start = time;
      let hp = 100;
      for (const cut of fight) {
        if (!Array.isArray(cut) || cut.length !== 2) return;
        const [at, left] = cut;
        if (!Number.isSafeInteger(at) || at < time || at <= 0) return;
        if (!Number.isInteger(left) || left < 0 || left >= hp) return;
        hp = left;
        time = at;
      }
      if (hp !== 0 || time <= start) return;
    }
    return race;
  } catch {
    return;
  }
}

export class GhostRun {
  readonly best?: Race;
  readonly assist: boolean;
  readonly rounds: Race = [];
  private hits: Cut[] = [];
  personalBest = false;

  constructor(assist: boolean) {
    this.assist = assist;
    this.best = readGhost(assist);
  }
  get total() {
    return split(this.rounds, this.rounds.length - 1);
  }
  get target() {
    return this.best ? split(this.best, this.rounds.length) : undefined;
  }
  get complete() {
    return this.rounds.length === opponents.length;
  }
  get difference() {
    if (this.best) return this.total - split(this.best, this.rounds.length - 1);
  }
  segment(i: number) {
    return split(this.rounds, i) - split(this.rounds, i - 1);
  }
  time(elapsed: number) {
    return this.total + Math.round(elapsed * 100);
  }
  // Use the overall race clock. An early arrival gets a head start, and
  // the ghost may already have finished this boss if we arrive late.
  remaining(elapsed: number) {
    if (!this.best || this.complete) return;
    const now = this.time(elapsed);
    return this.best[this.rounds.length].findLast(([at]) => at <= now)?.[1] ?? 100;
  }
  sample(elapsed: number, boss: { hp: number; max: number }) {
    const hp = Math.round((100 * boss.hp) / boss.max);
    if (hp > 0 && hp < (this.hits.at(-1)?.[1] ?? 100)) this.hits.push([this.time(elapsed), hp]);
  }
  clear(elapsed: number) {
    if (this.complete) return;
    this.hits.push([this.time(elapsed), 0]);
    this.rounds.push(this.hits);
    this.hits = [];
    if (!this.complete) return;
    // A second tab may have finished a faster race while this one ran.
    const latest = readGhost(this.assist);
    if (latest && split(latest, opponents.length - 1) <= this.total) return;
    this.personalBest = true;
    try {
      localStorage.setItem(key(this.assist), JSON.stringify(this.rounds));
      guest.delete(this.assist);
    } catch {
      // The race can still be replayed in this tab with storage disabled.
      guest.set(this.assist, this.rounds);
    }
  }
  next(j: Journey, steal: boolean): Journey | undefined {
    const i = this.rounds.length;
    if (!i || this.complete || j.stage !== opponents[i - 1].stage || !j.life) return;
    const relic = opponents[i - 1].relic!;
    if (steal && j.life < 2) return;
    return {
      ...duel(i, this.assist),
      life: steal ? j.life - 1 : Math.min(j.life + 2, j.max),
      charge: j.charge,
      mods: steal ? [...j.mods, relic] : [...j.mods],
    };
  }
}
