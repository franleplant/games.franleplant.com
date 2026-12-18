import { blessings, lineup, nightWaves, offers, seasons } from "./waves.ts";
// Simulation units are world metres and seconds. The renderer consumes events only.
export type Point = [number, number];
export type Stage = {
  name: string;
  waves: number;
  waypoints: Point[];
  plots: Point[];
};

export const stages: Stage[] = [
  {
    name: "Clover Cove",
    waves: 6,
    waypoints: [
      [-6.9, -3.2],
      [-3, -3.2],
      [-3, 3],
      [1.45, 3],
      [1.45, -2.55],
      [5.7, -2.55],
      [5.7, 2.6],
    ],
    plots: [
      [-5.4, -1.1],
      [-5.1, 2.6],
      [-0.8, -2.5],
      [-0.8, 0.8],
      [1.5, -4.55],
      [3.6, -0.45],
      [3.55, 2.6],
      [0.15, 4.8],
    ],
  },
  {
    name: "Amber Orchard",
    waves: 7,
    waypoints: [
      [-6.9, 2.9],
      [-3.35, 2.9],
      [-3.35, -3.4],
      [3.15, -3.4],
      [3.15, 0.1],
      [-0.15, 0.1],
      [-0.15, 3.55],
      [6.6, 3.55],
    ],
    plots: [
      [-5.5, 1],
      [-5.25, -2.6],
      [-1.42, -1.5],
      [1.05, -1.65],
      [5.3, -2.4],
      [4.9, 1.25],
      [1.55, 1.86],
      [-1.8, 4.35],
    ],
  },
  {
    name: "Twilight Tarn",
    waves: 8,
    waypoints: [
      [-6.9, -2.9],
      [-4.8, -2.9],
      [-4.8, 2.8],
      [4.85, 2.8],
      [4.85, -2.8],
      [1.35, -2.8],
      [1.35, -0.55],
      [-1.75, -0.55],
      [-1.75, -4.5],
    ],
    plots: [
      [-6.65, 0.65],
      [-3, -2.5],
      [-2.83, 0.96],
      [0.25, 1.13],
      [3.15, 0.69],
      [6.58, 1.65],
      [6.55, -2.8],
      [0.07, -3.36],
      [1.6, 4.65],
    ],
  },
  {
    name: "Peach Springs",
    waves: 8,
    waypoints: [
      [-6.8, -3.8],
      [-4, -3.8],
      [-1, 1.4],
      [-4.5, 3.55],
      [1.8, 3.55],
      [1.8, -3.5],
      [5.8, -3.5],
      [5.8, 2.6],
    ],
    plots: [
      [-5.2, -1.55],
      [-4.15, 1.15],
      [-0.75, -2.95],
      [0.15, 0.02],
      [-0.15, 5.15],
      [3.75, -1.65],
      [3.8, 1.3],
      [7.28, -0.5],
      [3.25, 4.1],
    ],
  },
  {
    name: "Honey Hollow",
    waves: 8,
    waypoints: [
      [-6.8, 3.75],
      [-4.25, 3.75],
      [-4.25, -3.6],
      [-0.4, -3.6],
      [-0.4, 2.6],
      [3.75, 2.6],
      [3.75, -2.7],
      [6.75, -2.7],
    ],
    plots: [
      [-6.25, 0.55],
      [-2.3, 1.65],
      [-2.35, -1.5],
      [1.63, -2.72],
      [1.62, 0.48],
      [1.5, 4.6],
      [5.65, -0.6],
      [5.55, 2.7],
      [-1.7, 4.45],
    ],
  },
  {
    name: "Crystal Fjord",
    waves: 9,
    waypoints: [
      [-6.7, -3.8],
      [-4.65, 3.9],
      [-1.5, -3.7],
      [1.7, 3.7],
      [4.6, -3.55],
      [6.35, 2.1],
    ],
    plots: [
      [-6.83, 1.9],
      [-4, -2.98],
      [-4.08, 5.21],
      [-1.72, 2.78],
      [1.23, -3.37],
      [-1.54, 0.36],
      [1.7, -0.78],
      [4.25, 3.5],
      [6.8, -2.96],
    ],
  },
  {
    name: "Palm Lagoon",
    waves: 9,
    waypoints: [
      [-6.8, -2.5],
      [-2.7, 1],
      [-5.8, 3.75],
      [0.6, 3.75],
      [0.6, -3.65],
      [5.9, -3.65],
      [5.9, 3.15],
      [3.25, 3.15],
    ],
    plots: [
      [-5.65, 1.05],
      [-3.85, -2.77],
      [-1.16, -1.06],
      [-1.05, 1.98],
      [3.2, -1.6],
      [3.4, 1.02],
      [7.35, -0.25],
      [-2.9, 5.26],
      [-1.05, -4.1],
    ],
  },
  {
    name: "Ember Ridge",
    waves: 10,
    waypoints: [
      [-6.95, 2.7],
      [-4, 2.7],
      [-4, -3.75],
      [4.85, -3.75],
      [4.85, -0.25],
      [-0.42, -0.25],
      [-0.42, 3.85],
      [6.45, 3.85],
    ],
    plots: [
      [-6.05, -0.1],
      [-2.15, -1.84],
      [-2.15, 1.13],
      [0.95, -1.98],
      [3.4, -1.98],
      [1.45, 1.84],
      [4.68, 1.8],
      [6.7, -1.89],
      [-2.26, 4.2],
      [1.25, -5.28],
    ],
  },
  {
    name: "Starfall Peak",
    waves: 10,
    waypoints: [
      [-6.8, -3.8],
      [5.85, -3.8],
      [5.85, 3.86],
      [-5.3, 3.86],
      [-5.3, -0.15],
      [0.55, -0.15],
    ],
    plots: [
      [-5.4, -2.02],
      [-2.42, -2],
      [1.96, -2.08],
      [4.25, -1.15],
      [3.8, 1.74],
      [0.05, 2.18],
      [-3.35, 1.92],
      [-7, 0.85],
      [7.45, -0.2],
      [2.55, -5.25],
    ],
  },
  {
    name: "Lantern Fen",
    waves: 10,
    waypoints: [
      [-6.8, -3.75],
      [-3.1, -3.75],
      [-3.1, 0],
      [2.7, 0],
      [2.7, -3.75],
      [6.1, -3.75],
      [6.1, 3.75],
      [-5.25, 3.75],
      [-5.25, 0.9],
    ],
    plots: [
      [-4.68, -2.25],
      [-1.46, -1.8],
      [0.96, -3.4],
      [4.42, -1.72],
      [4.29, 1.79],
      [1.47, 1.86],
      [-1.28, 1.85],
      [-3.64, 2.1],
      [7.55, -0.35],
      [0.63, 5.22],
    ],
  },
  {
    name: "Coral Crown",
    waves: 10,
    waypoints: [
      [-6.9, 2.6],
      [-5.55, -3.85],
      [-2.7, 0.48],
      [0, -4.12],
      [2.74, 0.48],
      [5.55, -3.85],
      [6.2, 3.74],
      [-1.24, 3.74],
    ],
    plots: [
      [-4.5, 0.6],
      [-2.77, -2.9],
      [-0.26, -0.28],
      [1.02, 1.98],
      [2.77, -2.99],
      [4.25, 1.07],
      [7.28, -0.65],
      [3.15, 5.2],
      [-3.1, 2.13],
      [-7.42, -2.08],
    ],
  },
  {
    name: "Aurora Vale",
    waves: 11,
    waypoints: [
      [-6.8, -3.45],
      [1.4, -3.45],
      [5.94, 0.65],
      [2.91, 3.86],
      [-5.84, 3.86],
      [-5.84, 0.1],
      [1.4, 0.1],
    ],
    plots: [
      [-5.34, -1.74],
      [-2.62, -1.65],
      [0.04, -1.69],
      [3.7, -3.67],
      [3.78, 0.73],
      [1.3, 2.06],
      [-1.18, 2.04],
      [-3.92, 1.98],
      [-7.36, 1.23],
      [6.85, 2.56],
    ],
  },
];
export const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function mix(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export class Trail {
  nodes: Point[] = [];
  lengths: number[] = [];
  length = 0;
  constructor(points: Point[]) {
    const add = (p: Point) => {
      const prev = this.nodes.at(-1);
      if (prev) this.length += dist(p, prev);
      this.nodes.push(p);
      this.lengths.push(this.length);
    };
    add(points[0]);
    for (let i = 1; i < points.length - 1; i++) {
      const a = points[i - 1],
        b = points[i],
        c = points[i + 1];
      const before = mix(b, a, 0.92 / dist(b, a)),
        after = mix(b, c, 0.92 / dist(b, c));
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        add(mix(mix(before, b, t), mix(b, after, t), t));
      }
    }
    add(points.at(-1)!);
  }
  point(s: number): Point {
    let l = 0,
      h = this.nodes.length - 1;
    while (h - l > 1) {
      const m = (l + h) >> 1;
      if (this.lengths[m] > s) h = m;
      else l = m;
    }
    return mix(
      this.nodes[l],
      this.nodes[h],
      (s - this.lengths[l]) / (this.lengths[h] - this.lengths[l]),
    );
  }
}

export type Kind = 0 | 1 | 2;
export type Plant = {
  kind: Kind;
  tier: Kind;
  crown?: boolean;
  powerRank?: number;
  speedRank?: number;
};
export const flowers = [
  [
    {
      name: "Sunbud",
      text: "3rd hit ×2",
      price: 50,
      range: 3.55,
      power: 10,
      period: 0.44,
      area: 0,
      slow: 0,
    },
    {
      name: "Twin sun",
      text: "Twin bolts",
      price: 70,
      range: 3.7,
      power: 11,
      period: 0.44,
      area: 0,
      slow: 0,
    },
    {
      name: "Sun lance",
      text: "Pierces a line",
      price: 90,
      range: 5.15,
      power: 44,
      period: 0.85,
      area: 0,
      slow: 0,
    },
  ],
  [
    {
      name: "Frostbell",
      text: "Slows & ices",
      price: 60,
      range: 3.4,
      power: 10,
      period: 0.85,
      area: 1.08,
      slow: 0.38,
    },
    {
      name: "Deep freeze",
      text: "3rd shot freezes",
      price: 65,
      range: 3.65,
      power: 14,
      period: 0.81,
      area: 1.14,
      slow: 0.65,
    },
    {
      name: "Blizzard",
      text: "Wide ice storm",
      price: 85,
      range: 4.1,
      power: 21,
      period: 0.9,
      area: 2,
      slow: 0.41,
    },
  ],
  [
    {
      name: "Poppy",
      text: "Blast a pack",
      price: 70,
      range: 3.18,
      power: 28,
      period: 1.36,
      area: 1.45,
      slow: 0,
    },
    {
      name: "Wildfire",
      text: "Burns a crowd",
      price: 75,
      range: 3.55,
      power: 36,
      period: 1.2,
      area: 2.3,
      slow: 0,
    },
    {
      name: "Meteor",
      text: "114 at center",
      price: 95,
      range: 3.45,
      power: 76,
      period: 1.5,
      area: 1.45,
      slow: 0,
    },
  ],
];
export const types: Kind[] = [0, 1, 2];
export const crownPrice = 125;
export const bloomPrice = 160;
export const rank = (p: Plant) => (p.powerRank ?? 0) + (p.speedRank ?? 0);
export const firstPrice = 120;
export const priceStep = 30;
export const nextPrice = (p: Plant) => firstPrice + rank(p) * priceStep;
const spent = (p: Plant) => rank(p) * (firstPrice + ((rank(p) - 1) * priceStep) / 2);
export function upgrade(p: Plant, stat: "powerRank" | "speedRank"): Plant {
  return { ...p, [stat]: (p[stat] ?? 0) + 1 };
}
function validRanks(p: Plant, endless: boolean) {
  if (p.powerRank === undefined && p.speedRank === undefined) return true;
  if (!endless || !p.crown || !p.tier) return false;
  return (
    [p.powerRank, p.speedRank].every(
      (n) => n === undefined || (Number.isSafeInteger(n) && n > 0),
    ) && Number.isSafeInteger(spent(p))
  );
}
function nextRank(old: Plant, p: Plant) {
  return (
    old.crown &&
    old.kind === p.kind &&
    old.tier === p.tier &&
    rank(p) === rank(old) + 1 &&
    (p.powerRank ?? 0) >= (old.powerRank ?? 0) &&
    (p.speedRank ?? 0) >= (old.speedRank ?? 0)
  );
}
const powerFactor = (p: Plant) => 1 + 0.3 * (p.powerRank ?? 0);
const firePeriod = (p: Plant) => flowers[p.kind][p.tier].period / (1 + 0.2 * (p.speedRank ?? 0));
export function stats(p: Plant) {
  const base = flowers[p.kind][p.tier];
  if (!p.crown) return base;
  return {
    ...base,
    name: "Crown",
    text: "+50% damage",
    power: base.power * 1.5 * powerFactor(p),
    period: firePeriod(p),
    price: crownPrice,
  };
}
export const refund = (p: Plant) =>
  Math.floor(
    (flowers[p.kind][0].price +
      (p.tier ? flowers[p.kind][p.tier].price : 0) +
      (p.crown ? crownPrice : 0) +
      spent(p)) *
      0.8,
  );

export const sunThief = 7;
export const bugs = [
  { name: "Beetles", hp: 1, speed: 1.64, harm: 1, coins: 5 },
  { name: "Sprinters", hp: 0.64, speed: 2.85, harm: 1, coins: 4 },
  { name: "Guards", hp: 2.55, speed: 1.34, harm: 2, coins: 9 },
  { name: "Queen", hp: 9, speed: 1.12, harm: 6, coins: 30 },
  { name: "Menders", hp: 1.32, speed: 1.56, harm: 1, coins: 8 },
  { name: "Stags", hp: 1.44, speed: 1.48, harm: 2, coins: 8 },
  { name: "Empress", hp: 10.2, speed: 1.04, harm: 8, coins: 48 },
  { name: "Sun thief", hp: 5.5, speed: 1.65, harm: 3, coins: 120 },
];
export type Bug = {
  id: number;
  kind: number;
  pos: Point;
  distance: number;
  max: number;
  hp: number;
  speed: number;
  chill: number;
  cold: number;
  push: number;
  ice: number;
  frozen: number;
  thaw?: number;
  burn: number;
  ember: number;
  flash: number;
  pulse?: number;
  brood?: number;
};
export type Shot = Plant & {
  type: "shot";
  plot: number;
  target: Point;
  second?: Point;
  end?: Point;
  area: number;
  burst: boolean;
  damage: number;
  hits: number;
  shatters: Point[];
};
export type Effect =
  | Shot
  | { type: "bloom"; plot: number; kind: Kind; links: number[] }
  | { type: "pop" | "leak"; kind: number; point: Point; count: number }
  | { type: "gust" }
  | { type: "heal" | "charge" | "hatch"; point: Point; targets: Point[] };
export type Plan = {
  stage: number;
  night?: boolean;
  gifts?: number[];
  wave: number;
  health: number;
  cash: number;
  beds: (Plant | null)[];
};
export type Phase = "plan" | "battle" | "won" | "lost";
export function validPlan(value: unknown): value is Plan {
  if (!value || typeof value !== "object") return false;
  const { stage, wave, health, cash, beds, night, gifts } = value as Plan;
  return (
    Number.isInteger(stage) &&
    !!stages[stage] &&
    Number.isInteger(wave) &&
    wave >= 1 &&
    wave < 10000 &&
    (night === undefined || typeof night === "boolean") &&
    (!night || wave <= nightWaves) &&
    (gifts === undefined ||
      (Array.isArray(gifts) &&
        gifts.length <= Math.max(0, Math.ceil((wave - stages[stage].waves) / 3)) &&
        gifts.every((n) => Number.isInteger(n) && !!blessings[n]))) &&
    Number.isInteger(health) &&
    health > 0 &&
    health <= (night ? 5 : 10) &&
    Number.isSafeInteger(cash) &&
    cash >= 0 &&
    Array.isArray(beds) &&
    beds.length === stages[stage].plots.length &&
    beds.every(
      (p) =>
        p === null ||
        (p &&
          types.includes(p.kind) &&
          types.includes(p.tier) &&
          (p.crown === undefined || (p.crown === true && p.tier !== 0)) &&
          validRanks(p, !night && wave > stages[stage].waves)),
    )
  );
}

export const roster = (stage: number, wave: number, night = false) =>
  lineup(stage, wave, stages[stage].waves, night);
export const boss = (kind: number) => kind === 3 || kind === 6 || kind === sunThief;

export class Garden {
  state: Plan;
  trail: Trail;
  phase: Phase = "plan";
  enemies: Bug[] = [];
  cooldown: number[];
  private volleys: number[];
  ready = true;
  bloomTime = -1;
  private queue = "";
  private spawnIn = 0;
  private serial = 0;
  sent = 0;
  total = 0;
  emit: (event: Effect) => void = () => {};
  constructor(stage = 0, save?: Plan, night = false) {
    this.state = save
      ? structuredClone(save)
      : {
          stage,
          ...(night ? { night: true } : {}),
          wave: 1,
          health: night ? 5 : 10,
          cash: night ? 520 : 130,
          beds: stages[stage].plots.map(() => null),
        };
    this.trail = new Trail(this.map.waypoints);
    this.cooldown = this.map.plots.map(() => 0);
    this.volleys = this.map.plots.map(() => 0);
  }
  snapshot() {
    const {
      state,
      phase,
      enemies,
      cooldown,
      volleys,
      ready,
      queue,
      spawnIn,
      serial,
      sent,
      total,
      bloomTime,
    } = this;
    return {
      state,
      phase,
      enemies,
      cooldown,
      volleys,
      ready,
      queue,
      spawnIn,
      serial,
      sent,
      total,
      bloomTime,
    };
  }
  static resume(d: ReturnType<Garden["snapshot"]>) {
    if (
      !d ||
      !validPlan(d.state) ||
      !["battle", "plan"].includes(d.phase) ||
      typeof d.ready !== "boolean" ||
      (d.bloomTime !== undefined &&
        (!Number.isFinite(d.bloomTime) || d.bloomTime < -1 || d.bloomTime > 4)) ||
      typeof d.queue !== "string" ||
      !/^[ 0-7]*$/.test(d.queue) ||
      ![d.spawnIn, d.serial, d.sent, d.total].every(Number.isFinite) ||
      ![d.cooldown, d.volleys].every(
        (a) => Array.isArray(a) && a.length === d.state.beds.length && a.every(Number.isFinite),
      ) ||
      !Array.isArray(d.enemies) ||
      !d.enemies.every(
        (e) =>
          e &&
          Number.isInteger(e.kind) &&
          bugs[e.kind] &&
          Array.isArray(e.pos) &&
          e.pos.length === 2 &&
          [
            ...e.pos,
            e.id,
            e.hp,
            e.max,
            e.distance,
            e.speed,
            e.chill,
            e.cold,
            e.push,
            e.ice,
            e.frozen,
            e.thaw ?? 0,
            e.burn,
            e.ember,
            e.flash,
            e.pulse ?? 0,
            e.brood ?? 0,
          ].every(Number.isFinite),
      )
    )
      return;
    const garden = new Garden(d.state.stage, d.state);
    for (const key of Object.keys(garden.snapshot()))
      Object.assign(garden, { [key]: d[key as keyof typeof d] });
    garden.bloomTime ??= -1;
    return garden;
  }
  get map() {
    return stages[this.state.stage];
  }
  get trial() {
    return this.state.night ? this.state.stage : -1;
  }
  get linkBonus() {
    return this.trial === 1 ? 0.6 : 0.25;
  }
  get goal() {
    return this.state.night ? nightWaves : this.map.waves;
  }
  get season() {
    return this.endless ? seasons[(this.state.wave - this.goal - 1) % seasons.length] : undefined;
  }
  get draft() {
    const { stage, wave, gifts = [] } = this.state;
    const round = Math.floor((wave - this.goal - 1) / 3);
    return this.endless && gifts.length <= round ? offers(stage, round) : [];
  }
  choose(id: number) {
    if (this.phase !== "plan" || !this.draft.includes(id)) return false;
    const level = Math.ceil((this.state.wave - this.goal) / 3);
    // Old endless saves enter the new draft at their current milestone.
    const list = (this.state.gifts ??= []);
    while (list.length < level) list.push(id);
    if (id === 5) this.state.health = Math.min(10, this.state.health + 3);
    return true;
  }
  bonus(id: number) {
    return this.state.gifts?.reduce((n, i) => n + Number(i === id), 0) ?? 0;
  }
  range(plant: Plant, plot: number) {
    const base = flowers[plant.kind][plant.tier].range + 0.6 * this.bonus(2);
    if (this.trial === 9) return base + (this.linked(plot, plant.kind) ? 1 : -0.7);
    return base - (this.trial === 7 ? 0.45 : 0);
  }
  period(plant: Plant) {
    return firePeriod(plant) / (1 + 0.2 * this.bonus(3));
  }
  strength(plot: number, plant: Plant) {
    return (
      (this.linked(plot, plant.kind) ? 1 + this.linkBonus : 1) *
      (1 + 0.25 * this.bonus(0)) *
      (plant.kind === 2 && this.trial === 7 ? 1.35 : 1)
    );
  }
  get crowns() {
    return !!this.state.night || this.endless || (this.state.stage >= 3 && this.state.wave >= 6);
  }
  get stars() {
    if (this.state.night)
      return this.state.health === 5
        ? 3
        : this.state.health >= 3
          ? 2
          : this.state.health > 0
            ? 1
            : 0;
    return this.state.health === 10
      ? 3
      : this.state.health >= 5
        ? 2
        : this.state.health > 0
          ? 1
          : 0;
  }
  get endless() {
    return this.state.wave > this.goal;
  }
  get lineup() {
    return roster(this.state.stage, this.state.wave, this.state.night);
  }
  // A bed gets one pollination bonus, even with multiple neighbours.
  pair(i: number, j: number, kind: Kind) {
    const other = this.state.beds[j];
    return (
      !!other && i !== j && kind !== other.kind && dist(this.map.plots[i], this.map.plots[j]) <= 4
    );
  }
  linked(i: number, kind = this.state.beds[i]?.kind) {
    return kind !== undefined && this.state.beds.some((_, j) => this.pair(i, j, kind));
  }
  buy(i: number, p: Plant) {
    const old = this.state.beds[i];
    if (this.phase === "lost" || this.phase === "won" || old === undefined) return false;
    if (!validRanks(p, this.endless)) return false;
    if (rank(p)) {
      if (!old || !nextRank(old, p)) return false;
    } else if (p.crown) {
      if (!this.crowns || !old?.tier || old.crown || p.kind !== old.kind || p.tier !== old.tier)
        return false;
    } else if (old ? old.tier !== 0 || old.kind !== p.kind || p.tier === 0 : p.tier !== 0)
      return false;
    const cost = old?.crown ? nextPrice(old) : stats(p).price;
    if (cost > this.state.cash) return false;
    this.state.cash -= cost;
    this.state.beds[i] = { ...p };
    if (old?.crown) {
      // Preserve attack progress, including the third-shot freeze, through a rank-up.
      if (this.cooldown[i] > 0) this.cooldown[i] *= this.period(p) / this.period(old);
    } else this.volleys[i] = 0;
    const links = this.state.beds.flatMap((_, j) => (this.pair(i, j, p.kind) ? [j] : []));
    this.emit({ type: "bloom", plot: i, kind: p.kind, links });
    return true;
  }
  canSell(i: number) {
    const p = this.state.beds[i];
    // Always leave enough money for a replacement if this is the last flower.
    return (
      !!p &&
      (this.state.cash + refund(p) >= flowers[0][0].price ||
        this.state.beds.some((other, j) => i !== j && other))
    );
  }
  sell(i: number) {
    const p = this.state.beds[i];
    if (!p || !this.canSell(i) || this.phase === "lost" || this.phase === "won") return false;
    this.state.cash += refund(p);
    this.state.beds[i] = null;
    return true;
  }
  start(hunt = false) {
    if (hunt && !this.endless) return false;
    if (this.phase !== "plan" || this.draft.length || !this.state.beds.some(Boolean)) return false;
    // Send the thief with the second pack. The queue also captures the hunt on reload.
    this.queue = hunt ? this.lineup.replace(" ", " " + sunThief) : this.lineup;
    this.bloomTime = -1;
    this.spawnIn = 0;
    this.cooldown.fill(0);
    this.volleys.fill(0);
    this.ready = true;
    this.phase = "battle";
    this.sent = 0;
    this.total = this.queue.replaceAll(" ", "").length;
    return true;
  }
  get canBloom() {
    return this.endless && this.phase === "battle" && !this.ready && this.bloomTime === -1;
  }
  bloom() {
    if (!this.canBloom || this.state.cash < bloomPrice || !this.enemies.length) return false;
    this.bloomTime = 4;
    this.state.cash -= bloomPrice;
    return true;
  }
  gust() {
    if (this.phase !== "battle" || !this.ready || !this.enemies.length) return false;
    this.ready = false;
    for (const b of this.enemies) {
      if (this.trial === 10) {
        this.hurt(b, b.max * 0.3);
        continue;
      }
      b.push = this.trial === 0 ? 1.1 : 0.55;
      if (this.trial === 6) b.frozen = 2.55;
      if (b.kind === 5) b.pulse = 0;
      if (this.bonus(1)) b.frozen = 0.55 + 2 * this.bonus(1);
    }
    if (this.trial === 10) this.enemies = this.enemies.filter((b) => b.hp > 0);
    this.emit({ type: "gust" });
    return true;
  }
  continue() {
    if (this.phase !== "won" || this.state.night) return;
    this.state.wave++;
    this.phase = "plan";
    this.ready = true;
  }
  private spawn(kind: number) {
    const { wave, stage } = this.state;
    const age = Math.min(wave, this.map.waves) - 1;
    const curve = [0.86, 0.9, 0.95][age] ?? 1 + Math.min(0.14, (age - 2) * 0.028);
    const base =
      (32 + 11 * age + 3.35 * age ** 2) *
      curve *
      (1 + Math.min(2, stage) * 0.14 + Math.max(0, stage - 2) * 0.034);
    const basic = this.state.night
      ? [207, 267, 326, 393, 442][wave - 1] *
        (this.trial === 6 ? 0.89 : 1) *
        (1 + stage * 0.032) *
        (this.trial === 1 ? 1.2 : 1)
      : base *
        (stage >= 8 && wave >= 9 ? 0.87 : 1) *
        (stage === 5 || stage === 7 ? 1 + Math.min(age, 6) * 0.022 : 1) *
        1.105 ** Math.max(0, wave - this.goal);
    const hp = Math.round(
      basic * bugs[kind].hp * (kind === 2 && this.season === seasons[3] ? 1.2 : 1),
    );
    const speed =
      bugs[kind].speed *
      (1 + Math.min(0.45, 0.015 * (wave - 1))) *
      (this.season === seasons[0] ? 1.15 : 1) *
      (this.trial === 0 && kind === 1
        ? 1.25
        : this.trial === 2 && kind === 5
          ? 1.3
          : this.trial === 6
            ? 1.2
            : 1);
    this.enemies.push({
      id: ++this.serial,
      kind,
      distance: 0,
      hp,
      max: hp,
      speed,
      pos: this.trail.point(0),
      cold: 0,
      chill: 0,
      push: 0,
      ice: 0,
      frozen: 0,
      ember: 0,
      burn: 0,
      flash: 0,
    });
    this.sent++;
  }
  private special(b: Bug, dt: number) {
    if (b.kind === 4) {
      b.pulse = (b.pulse ?? 0) + dt;
      if (b.pulse < (this.trial === 4 ? 1.4 : 2.8)) return;
      b.pulse = 0;
      const targets: Point[] = [];
      for (const ally of this.enemies) {
        if (ally.hp <= 0 || ally.hp >= ally.max || ally.kind === 4 || dist(ally.pos, b.pos) > 2.65)
          continue;
        ally.hp = Math.min(
          ally.max,
          ally.hp + Math.round(b.max * (this.trial === 4 ? 0.19 : 0.105)),
        );
        targets.push(ally.pos);
      }
      if (targets.length) this.emit({ type: "heal", point: b.pos, targets });
    } else if (b.kind === 5) {
      const clock = b.pulse ?? 0;
      b.pulse = (clock + dt) % 4.6;
      if (clock < 3.6 && b.pulse >= 3.6) this.emit({ type: "charge", point: b.pos, targets: [] });
    } else if (b.kind === 6) {
      const count = b.brood ?? 0;
      if (count >= 2 || b.hp > b.max * (count ? 0.34 : 0.68)) return;
      b.brood = count + 1;
      const targets: Point[] = [];
      for (let i = 1; i <= 3; i++) {
        this.spawn(i === 2 ? 0 : 1);
        this.total++;
        const larva = this.enemies.at(-1)!;
        larva.distance = Math.max(0, b.distance - i * 0.8);
        larva.pos = this.trail.point(larva.distance);
        targets.push(larva.pos);
      }
      this.emit({ type: "hatch", point: b.pos, targets });
    }
  }
  private hurt(b: Bug, power: number) {
    b.hp -= power;
    b.flash = 0.16;
    if (b.hp > 0) return;
    if (this.trial === 3 && b.kind === 2) {
      this.spawn(1);
      this.total++;
      const runner = this.enemies.at(-1)!;
      runner.distance = Math.max(0, b.distance - 0.65);
      runner.pos = this.trail.point(runner.distance);
      this.emit({ type: "hatch", point: b.pos, targets: [runner.pos] });
    }
    const count = bugs[b.kind].coins;
    this.state.cash += count;
    this.emit({ type: "pop", kind: b.kind, point: b.pos, count });
  }
  private attack(plot: number, plant: Plant, target: Bug) {
    const { kind, tier } = plant;
    const s = stats(plant);
    const origin = this.map.plots[plot];
    const boost = this.strength(plot, plant);
    const charged = ++this.volleys[plot] % 3 === 0;
    const burst =
      charged && ((kind === 0 && tier === 0) || (kind === 1 && (tier === 1 || this.trial === 2)));
    const shot: Shot = {
      type: "shot",
      ...plant,
      plot,
      target: target.pos,
      area: s.area,
      damage: 0,
      hits: 0,
      shatters: [],
      burst,
    };
    const hit = (b: Bug, power: number) => {
      let damage = power * boost;
      if (kind === 1) {
        const chill = s.slow * (this.trial === 5 ? 0.5 : 1) * (boss(b.kind) ? 0.65 : 1);
        if (!b.cold || chill >= b.chill) {
          b.cold = 1.55;
          b.chill = chill;
        }
        b.ice = Math.max(b.ice, tier ? 10 : 6);
        // Even overlapping rapid-fire Frostbells must let enemies move between freezes.
        if (burst && !this.endless) b.frozen = boss(b.kind) ? 0.25 : 0.7;
        else if (burst && !b.thaw) {
          b.frozen = Math.max(b.frozen, boss(b.kind) ? 0.25 : 0.7);
          b.thaw = b.frozen + 0.45;
        }
      } else if (b.ice) {
        damage += b.ice + 60 * this.bonus(4) + (this.trial === 5 ? 35 : 0);
        b.ice = 0;
        shot.shatters.push(b.pos);
      }
      if (kind === 2 && tier === 1) {
        if (!this.endless || !b.burn) b.burn = 1;
        b.ember = 5 * boost * powerFactor(plant);
      }
      shot.hits++;
      shot.damage += damage;
      this.hurt(b, damage);
    };
    if (kind === 0 && tier === 1) {
      let second: Bug | undefined;
      for (const b of this.enemies) {
        if (
          b !== target &&
          b.hp > 0 &&
          (!second || b.distance > second.distance) &&
          dist(origin, b.pos) <= this.range(plant, plot)
        )
          second = b;
      }
      shot.second = second?.pos ?? target.pos;
      hit(target, second ? s.power : 2 * s.power);
      if (second) hit(second, s.power);
    } else if (kind === 0 && tier === 2) {
      const reach = this.range(plant, plot) + 1.5;
      const d = dist(origin, target.pos);
      const dx = (target.pos[0] - origin[0]) / d,
        dz = (target.pos[1] - origin[1]) / d;
      shot.end = [origin[0] + reach * dx, origin[1] + reach * dz];
      hit(target, s.power);
      for (const b of this.enemies) {
        if (b.hp <= 0 || b === target) continue;
        const x = b.pos[0] - origin[0],
          z = b.pos[1] - origin[1];
        const along = dx * x + dz * z;
        if (along > 0 && along <= reach && Math.abs(dx * z - dz * x) < 0.68) hit(b, s.power * 0.5);
      }
    } else {
      const multiplier = kind === 0 && burst ? 2 : kind === 2 && tier === 2 ? 1.5 : 1;
      hit(target, s.power * multiplier);
      if (s.area)
        for (const b of this.enemies) {
          if (b.hp > 0 && b !== target && dist(b.pos, target.pos) <= s.area) hit(b, s.power);
        }
    }
    this.emit(shot);
  }
  private target(plot: number, range: number) {
    let target: Bug | undefined;
    for (const b of this.enemies) {
      if (
        b.hp > 0 &&
        (!target || b.distance > target.distance) &&
        dist(this.map.plots[plot], b.pos) <= range
      )
        target = b;
    }
    return target;
  }
  step(dt: number) {
    if (this.phase !== "battle") return;
    this.spawnIn -= dt;
    if (this.queue && this.spawnIn <= 0) {
      const next = this.queue[0];
      this.queue = this.queue.slice(1);
      if (next !== " ") this.spawn(Number(next));
      this.spawnIn += next === "1" ? 0.37 : next === "2" ? 1.06 : next === "3" ? 1.35 : 0.79;
    }
    const { beds } = this.state;
    for (const b of this.enemies) {
      b.flash = Math.max(0, b.flash - dt);
      b.cold = Math.max(0, b.cold - dt);
      if (!b.cold) b.ice = 0;
      b.frozen = Math.max(0, b.frozen - dt);
      if (b.thaw) b.thaw = Math.max(0, b.thaw - dt);
      if (b.burn > 0) {
        const before = b.burn;
        b.burn = Math.max(0, b.burn - dt);
        if ((before > 0.5 && b.burn <= 0.5) || !b.burn) this.hurt(b, b.ember);
        if (b.hp <= 0) continue;
      }
      if (b.push > 0) {
        b.distance = Math.max(0, b.distance - Math.min(b.push, dt) * (boss(b.kind) ? 4 : 8));
        b.push -= dt;
      } else if (!b.frozen) {
        if (b.kind >= 4) this.special(b, dt);
        const charge = b.kind === 5 && (b.pulse ?? 0) >= 3.6;
        const sprint = b.kind === sunThief && b.hp <= b.max / 2;
        b.distance +=
          dt * b.speed * (charge ? 3.05 : sprint ? 2 : 1) * (1 - (b.cold ? b.chill : 0));
      }
      b.pos = this.trail.point(b.distance);
      if (b.distance >= this.trail.length) {
        b.hp = 0;
        this.state.health = Math.max(0, this.state.health - bugs[b.kind].harm);
        this.emit({ type: "leak", kind: b.kind, point: b.pos, count: bugs[b.kind].harm });
      }
    }
    const elapsed = dt * (this.bloomTime > 0 ? 2 : 1);
    for (let i = 0; i < beds.length; i++) {
      this.cooldown[i] -= elapsed;
      const p = beds[i];
      if (!p || this.cooldown[i] > 0) continue;
      const range = this.range(p, i);
      const period = this.period(p);
      // Quick bloom and Speed can combine to fire multiple times in one simulation tick.
      // Bound work on malformed saves and never bank shots while a lane is empty.
      this.cooldown[i] = Math.max(this.cooldown[i], -(p.speedRank ? elapsed : dt));
      for (let shot = 0; shot < 8 && this.cooldown[i] <= 0; shot++) {
        const target = this.target(i, range);
        if (!target) break;
        this.cooldown[i] += period;
        this.attack(i, p, target);
      }
    }
    if (this.bloomTime > 0) this.bloomTime = Math.max(0, this.bloomTime - dt);
    this.enemies = this.enemies.filter((b) => b.hp > 0);
    if (!this.state.health) this.phase = "lost";
    else if (!this.queue && !this.enemies.length) {
      this.state.cash += 25;
      if (this.endless) this.state.health = Math.min(10, this.state.health + this.bonus(5));
      if (this.state.wave === this.goal) this.phase = "won";
      else {
        this.state.wave++;
        this.phase = "plan";
        this.ready = true;
      }
    }
  }
}
