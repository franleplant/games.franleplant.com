import type { Journey } from "./combat.ts";

export const armor = [
  {
    name: "Ember",
    shell: 0xe1e5d8,
    trim: 0xff3316,
    silk: 0xe11e1a,
    region: 0,
    goal: "Issued to every awakened ronin.",
  },
  {
    name: "Frostbite",
    shell: 0x5a8faa,
    trim: 0x58f5ff,
    silk: 0x38bce7,
    region: 1,
    goal: "Clear the first campaign trial.",
  },
  {
    name: "Nightshade",
    shell: 0x643d87,
    trim: 0xff58df,
    silk: 0xb640f4,
    region: 2,
    goal: "Finish Act I by defeating the Architect.",
  },
  {
    name: "Sunbreaker",
    shell: 0x272834,
    trim: 0xff8e12,
    silk: 0xf06a09,
    region: 3,
    goal: "Defeat the Architect in Boss Duel.",
  },
  {
    name: "Golden Crane",
    shell: 0xf4bc54,
    trim: 0xfff5a3,
    silk: 0xfff2cf,
    region: -1,
    goal: "Protect the crane in Last Memory.",
  },
  {
    name: "Jade Tempest",
    shell: 0x226459,
    trim: 0x72ffed,
    silk: 0x1bcabf,
    region: 1,
    goal: "Defeat Stormcoil in Boss Duel.",
  },
  {
    name: "Foxfire",
    shell: 0xe9dfc4,
    trim: 0xff477b,
    silk: 0xa40647,
    region: 0,
    goal: "Defeat the Fox in Boss Duel.",
  },
  {
    name: "Moon silk",
    shell: 0xeff7f2,
    trim: 0x56ffd7,
    silk: 0x177b78,
    region: 1,
    goal: "Defeat Veil Moth in Trial 07 or Boss Duel.",
  },
  {
    name: "Last bell",
    shell: 0x7c2525,
    trim: 0xfcc657,
    silk: 0x301632,
    region: 4,
    goal: "Defeat Bell Warden in Trial 10 or Boss Duel.",
  },
  {
    name: "Afterimage",
    shell: 0x282046,
    trim: 0x8bfff2,
    silk: 0x9076ff,
    region: 2,
    goal: "Defeat all five bosses in one Ghost Run.",
  },
] as const;

export function award(j: Journey) {
  if (j.memory) return 4;
  if (!j.endless && j.stage === 6) return 7;
  if (!j.endless && j.stage === 9) return 8;
  if (j.duel) return j.stage === 0 ? 6 : j.stage === 1 ? 5 : 3;
  if (j.endless) return 0;
  return j.stage === 4 ? 2 : j.stage === 0 ? 1 : 0;
}

export class Armory {
  unlocked = new Set<number>([0]);
  equipped = 0;
  constructor(campaign: Journey | null) {
    if (campaign?.stage) this.unlocked.add(1);
    if (campaign && campaign.stage >= 5) this.unlocked.add(2);
    if (campaign && campaign.stage >= 7) this.unlocked.add(7);
    try {
      if (localStorage.getItem("cot:duel:standard") || localStorage.getItem("cot:duel:story"))
        this.unlocked.add(3);
      if (localStorage.getItem("cot:storm:standard") || localStorage.getItem("cot:storm:story"))
        this.unlocked.add(5);
      if (localStorage.getItem("cot:fox:standard") || localStorage.getItem("cot:fox:story"))
        this.unlocked.add(6);
      if (localStorage.getItem("cot:moth:standard") || localStorage.getItem("cot:moth:story"))
        this.unlocked.add(7);
      if (localStorage.getItem("cot:warden:standard") || localStorage.getItem("cot:warden:story"))
        this.unlocked.add(8);
      const data = JSON.parse(localStorage.getItem("cot:armory") || "null");
      if (Array.isArray(data?.earned))
        for (const n of data.earned) if (Number.isInteger(n) && armor[n]) this.unlocked.add(n);
      if (this.unlocked.has(data?.selected)) this.equipped = data.selected;
      // Preserve previously earned gear if the player replaces a legacy checkpoint.
      if (campaign?.stage && [...this.unlocked].some((n) => !data?.earned?.includes?.(n)))
        this.save();
    } catch {}
  }
  private save() {
    try {
      localStorage.setItem(
        "cot:armory",
        JSON.stringify({ earned: [...this.unlocked], selected: this.equipped }),
      );
    } catch {}
  }
  earn(j: Journey | "ghost") {
    const n = j === "ghost" ? 9 : award(j);
    if (this.unlocked.has(n)) return;
    this.unlocked.add(n);
    if (n === 2) this.unlocked.add(1);
    this.save();
    return armor[n].name;
  }
  equip(n: number) {
    if (!this.unlocked.has(n)) return;
    this.equipped = n;
    this.save();
  }
}
