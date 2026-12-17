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
export type Plant = { kind: Kind; tier: Kind };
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
export const stats = ({ kind, tier }: Plant) => flowers[kind][tier];
export const refund = (p: Plant) =>
  Math.floor((flowers[p.kind][0].price + (p.tier ? stats(p).price : 0)) * 0.8);

export const bugs = [
  { name: "Beetles", hp: 1, speed: 1.64, harm: 1, coins: 5 },
  { name: "Sprinters", hp: 0.64, speed: 2.85, harm: 1, coins: 4 },
  { name: "Guards", hp: 2.55, speed: 1.34, harm: 2, coins: 9 },
  { name: "Queen", hp: 9, speed: 1.12, harm: 6, coins: 30 },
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
  burn: number;
  ember: number;
  flash: number;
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
  | { type: "pop" | "leak"; point: Point; count: number }
  | { type: "gust" };
export type Plan = {
  stage: number;
  wave: number;
  health: number;
  cash: number;
  beds: (Plant | null)[];
};
export type Phase = "plan" | "battle" | "won" | "lost";
export function validPlan(value: unknown): value is Plan {
  if (!value || typeof value !== "object") return false;
  const { stage, wave, health, cash, beds } = value as Plan;
  return (
    Number.isInteger(stage) &&
    !!stages[stage] &&
    Number.isInteger(wave) &&
    wave >= 1 &&
    wave < 10000 &&
    Number.isInteger(health) &&
    health > 0 &&
    health <= 10 &&
    Number.isSafeInteger(cash) &&
    cash >= 0 &&
    Array.isArray(beds) &&
    beds.length === stages[stage].plots.length &&
    beds.every((p) => p === null || (p && types.includes(p.kind) && types.includes(p.tier)))
  );
}

// Each row is a series of packs. A blank gives a brief opening between packs.
const patterns = [
  "0000 0000",
  "0000 111 111 000",
  "2000 00000 1121",
  "11111111 200002 1111111",
  "22000 110011 22002",
  "200002 1111111111 220022",
  "111111 22222 111111 220022",
  "2020202 11111111 222222 111111",
];
export function roster(stage: number, wave: number) {
  const boss = wave >= stages[stage].waves;
  const index = Math.min(patterns.length - 1, wave - 1);
  let text = patterns[index];
  if (stage > 0 && wave >= 2) text += " " + "1".repeat(2 * stage);
  if (boss) text = text.replace(" ", " 3 ");
  if (wave > stages[stage].waves)
    text += " " + "2021".repeat(Math.min(6, Math.floor((wave - stages[stage].waves) / 2)));
  return text;
}

export class Garden {
  state: Plan;
  trail: Trail;
  phase: Phase = "plan";
  enemies: Bug[] = [];
  cooldown: number[];
  private volleys: number[];
  ready = true;
  private queue = "";
  private spawnIn = 0;
  private serial = 0;
  sent = 0;
  total = 0;
  emit: (event: Effect) => void = () => {};
  constructor(stage = 0, save?: Plan) {
    this.state = save
      ? structuredClone(save)
      : { stage, wave: 1, health: 10, cash: 130, beds: stages[stage].plots.map(() => null) };
    this.trail = new Trail(this.map.waypoints);
    this.cooldown = this.map.plots.map(() => 0);
    this.volleys = this.map.plots.map(() => 0);
  }
  snapshot() {
    const { state, phase, enemies, cooldown, volleys, ready, queue, spawnIn, serial, sent, total } =
      this;
    return { state, phase, enemies, cooldown, volleys, ready, queue, spawnIn, serial, sent, total };
  }
  static resume(d: ReturnType<Garden["snapshot"]>) {
    if (
      !d ||
      !validPlan(d.state) ||
      !["battle", "plan"].includes(d.phase) ||
      typeof d.ready !== "boolean" ||
      typeof d.queue !== "string" ||
      !/^[ 0-3]*$/.test(d.queue) ||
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
            e.burn,
            e.ember,
            e.flash,
          ].every(Number.isFinite),
      )
    )
      return;
    const garden = new Garden(d.state.stage, d.state);
    for (const key of Object.keys(garden.snapshot()))
      Object.assign(garden, { [key]: d[key as keyof typeof d] });
    return garden;
  }
  get map() {
    return stages[this.state.stage];
  }
  get stars() {
    return this.state.health === 10
      ? 3
      : this.state.health >= 5
        ? 2
        : this.state.health > 0
          ? 1
          : 0;
  }
  get endless() {
    return this.state.wave > this.map.waves;
  }
  get lineup() {
    return roster(this.state.stage, this.state.wave);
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
    if (old ? old.tier !== 0 || old.kind !== p.kind || p.tier === 0 : p.tier !== 0) return false;
    const cost = stats(p).price;
    if (cost > this.state.cash) return false;
    this.state.cash -= cost;
    this.state.beds[i] = { ...p };
    this.volleys[i] = 0;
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
  start() {
    if (this.phase !== "plan" || !this.state.beds.some(Boolean)) return false;
    this.queue = this.lineup;
    this.spawnIn = 0;
    this.cooldown.fill(0);
    this.volleys.fill(0);
    this.ready = true;
    this.phase = "battle";
    this.sent = 0;
    this.total = this.queue.replaceAll(" ", "").length;
    return true;
  }
  gust() {
    if (this.phase !== "battle" || !this.ready || !this.enemies.length) return false;
    this.ready = false;
    for (const b of this.enemies) b.push = 0.55;
    this.emit({ type: "gust" });
    return true;
  }
  continue() {
    if (this.phase !== "won") return;
    this.state.wave++;
    this.phase = "plan";
    this.ready = true;
  }
  private spawn(kind: number) {
    const { wave, stage } = this.state;
    const curve = [0.86, 0.9, 0.95][wave - 1] ?? 1 + Math.min(0.14, (wave - 3) * 0.028);
    const basic =
      (32 + 11 * (wave - 1) + 3.35 * (wave - 1) ** 2) *
      (1 + stage * 0.14) *
      curve *
      1.18 ** Math.max(0, wave - this.map.waves);
    const hp = Math.round(basic * bugs[kind].hp);
    const speed = bugs[kind].speed * (1 + Math.min(0.45, 0.015 * (wave - 1)));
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
  private hurt(b: Bug, power: number) {
    b.hp -= power;
    b.flash = 0.16;
    if (b.hp > 0) return;
    const count = bugs[b.kind].coins;
    this.state.cash += count;
    this.emit({ type: "pop", point: b.pos, count });
  }
  private attack(plot: number, plant: Plant, target: Bug) {
    const { kind, tier } = plant;
    const s = stats(plant);
    const origin = this.map.plots[plot];
    const boost = this.linked(plot) ? 1.25 : 1;
    const charged = ++this.volleys[plot] % 3 === 0;
    const burst = charged && ((kind === 0 && tier === 0) || (kind === 1 && tier === 1));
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
        const chill = s.slow * (b.kind === 3 ? 0.65 : 1);
        if (!b.cold || chill >= b.chill) {
          b.cold = 1.55;
          b.chill = chill;
        }
        b.ice = Math.max(b.ice, tier ? 10 : 6);
        if (burst) b.frozen = b.kind === 3 ? 0.25 : 0.7;
      } else if (b.ice) {
        damage += b.ice;
        b.ice = 0;
        shot.shatters.push(b.pos);
      }
      if (kind === 2 && tier === 1) {
        b.burn = 1;
        b.ember = 5 * boost;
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
          dist(origin, b.pos) <= s.range
        )
          second = b;
      }
      shot.second = second?.pos ?? target.pos;
      hit(target, second ? s.power : 2 * s.power);
      if (second) hit(second, s.power);
    } else if (kind === 0 && tier === 2) {
      const reach = s.range + 1.5;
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
      if (b.burn > 0) {
        const before = b.burn;
        b.burn = Math.max(0, b.burn - dt);
        if ((before > 0.5 && b.burn <= 0.5) || !b.burn) this.hurt(b, b.ember);
        if (b.hp <= 0) continue;
      }
      if (b.push > 0) {
        b.distance = Math.max(0, b.distance - Math.min(b.push, dt) * (b.kind === 3 ? 4 : 8));
        b.push -= dt;
      } else if (!b.frozen) b.distance += dt * b.speed * (1 - (b.cold ? b.chill : 0));
      b.pos = this.trail.point(b.distance);
      if (b.distance >= this.trail.length) {
        b.hp = 0;
        this.state.health = Math.max(0, this.state.health - bugs[b.kind].harm);
        this.emit({ type: "leak", point: b.pos, count: bugs[b.kind].harm });
      }
    }
    for (let i = 0; i < beds.length; i++) {
      this.cooldown[i] -= dt;
      const p = beds[i];
      if (!p || this.cooldown[i] > 0) continue;
      const s = stats(p);
      let target: Bug | undefined;
      for (const b of this.enemies) {
        if (
          b.hp > 0 &&
          (!target || b.distance > target.distance) &&
          dist(this.map.plots[i], b.pos) <= s.range
        )
          target = b;
      }
      if (!target) continue;
      this.cooldown[i] = s.period + Math.max(-dt, this.cooldown[i]);
      this.attack(i, p, target);
    }
    this.enemies = this.enemies.filter((b) => b.hp > 0);
    if (!this.state.health) this.phase = "lost";
    else if (!this.queue && !this.enemies.length) {
      this.state.cash += 25;
      if (this.state.wave === this.map.waves) this.phase = "won";
      else {
        this.state.wave++;
        this.phase = "plan";
        this.ready = true;
      }
    }
  }
}
