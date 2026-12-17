import {
  approach,
  bearing,
  center,
  dice,
  dist,
  offset,
  pi,
  point,
  regions,
  relics,
  route,
  seals,
  tau,
  terrain,
  turn,
  walkable,
  weapons,
  type Vec,
  type Island,
} from "./world.ts";

export const foes = [
  "Husk",
  "Pike",
  "Archer",
  "Ogre",
  "Seer",
  "Gatekeeper",
  "Moon Weaver",
  "Hollow Sun",
];
type Move =
  | "sweep"
  | "rush"
  | "volley"
  | "slam"
  | "hex"
  | "spiral"
  | "meteor"
  | "nova";
export type Attack = Vec & {
  kind: Move;
  angle: number;
  time: number;
  duration: number;
  r: number;
  arc: number;
};
type Body = Vec & {
  vx: number;
  vz: number;
  angle: number;
  hp: number;
  max: number;
  r: number;
  blink: number;
  anim: number;
};
export type Enemy = Body & {
  id: number;
  kind: number;
  elite: boolean;
  cd: number;
  attack: Attack | null;
  stun: number;
  poise: number;
  armor: number;
  burn: number;
  tick: number;
  seq: number;
  phase: number;
  side: number;
  rush: number;
  hit: boolean;
};
export type Shot = Vec & {
  id: number;
  angle: number;
  speed: number;
  life: number;
  own: boolean;
  damage: number;
  pierce: number;
  hit: number[];
};
export type Hazard = Vec & {
  id: number;
  time: number;
  duration: number;
  r: number;
};
export type Reward =
  | "gift"
  | "shop"
  | "cross"
  | "lost"
  | "won"
  | "revive"
  | "trial"
  | "spring"
  | "cache"
  | "seal"
  | "";
export type Mode = "story" | "normal" | "daily" | "ascent";
const hero = () => ({
  x: 0,
  z: 4.6,
  angle: pi,
  vx: 0,
  vz: 0,
  r: 0.49,
  hp: 110,
  max: 110,
  fire: 30,
  blink: 0,
  anim: 0,
  combo: 0,
  strideX: 0,
  strideZ: 0,
  chain: 0,
  swing: 0,
  step: 0,
  roll: 0,
  parry: 0,
  inv: 0,
  draw: 0,
  heavy: 0,
  shield: 0,
  hits: [] as number[],
});
export function journey(
  seed: number,
  weapon = 0,
  mode: Mode = "normal",
  tier = 0,
) {
  return {
    version: 1,
    seed,
    random: seed,
    mode,
    tier,
    weapon,
    act: 0,
    world: terrain(0, seed),
    p: hero(),
    bag: relics.map(() => 0),
    level: 1,
    xp: 0,
    coins: 0,
    power: 0,
    kills: 0,
    falls: 0,
    perfect: 0,
    damage: 0,
    clock: 0,
    uid: 1,
    trial: 0,
    hearts: 1,
    used: 0,
    encounter: -1,
    wait: 0,
    enemies: [] as Enemy[],
    shots: [] as Shot[],
    hazards: [] as Hazard[],
    panel: "" as Reward,
    choices: [] as number[],
    store: [] as number[],
    visited: -1,
    checkpoint: 0,
    first: true,
    vows: [] as number[],
    savedByFire: false,
    foxes: 0,
    foxTimer: 0,
    storm: 0,
    hones: 0,
  };
}
export type Run = ReturnType<typeof journey>;
export const has = (s: Run, school: number) =>
  s.bag.slice(school * 4, school * 4 + 4).reduce((a, b) => a + b, 0) >= 3;
export const cost = (s: Run) => 100 - 20 * s.bag[3];
export const xpGoal = (s: Run) => 40 + s.level * 15;
export const damageScale = (s: Run) =>
  1 + 0.067 * (s.level - 1) + 0.12 * s.power;
export const stepTime = (s: Run) => 1.35 * 0.8 ** s.bag[6];
export const drawReady = 0.96;
export const drawReach = (s: Run) =>
  weapons[s.weapon].reach + 1 + 0.5 * s.bag[12];
export const drawTime = (s: Run) => 0.57 * 0.86 ** s.bag[4];
export const shopCosts = [35, 60, 65, 65, 65];
export const priceAt = (s: Run, index: number) =>
  shopCosts[index] + (index === 1 ? s.hones * 35 : 0);
export type EventKind =
  | "cut"
  | "ready"
  | "spark"
  | "number"
  | "flame"
  | "boom"
  | "counter"
  | "hurt"
  | "fall"
  | "step"
  | "break"
  | "shot"
  | "wave"
  | "heal"
  | "level"
  | "win"
  | "note"
  | "bell"
  | "boss";
export type FX = Vec & {
  kind: EventKind;
  value: string;
  angle: number;
  n: number;
};
export type Input = {
  x: number;
  z: number;
  step?: boolean;
  nova?: boolean;
  draw?: boolean;
};
const stepDuration = 0.2;
export const idle = { x: 0, z: 0 };
export class Game {
  s: Run;
  fx: FX[] = [];
  navigate: number[] = [];
  waypoints: Vec[] = [];
  freeze = 0;
  changed = false;
  constructor(s: Run) {
    this.s = s;
  }
  emit(kind: EventKind, p: Vec, value = "", angle = 0, n = 0) {
    this.fx.push({ kind, x: p.x, z: p.z, value, angle, n });
  }
  note(value: string) {
    this.emit("note", this.s.p, value);
  }
  rng() {
    const s = this.s;
    return (
      (s.random = (Math.imul(s.random, 1664525) + 1013904223) >>> 0) /
      4294967296
    );
  }
  heal(n: number) {
    const p = this.s.p,
      gain = Math.min(n, p.max - p.hp);
    if (gain > 0) {
      p.hp += gain;
      this.emit("heal", p, "+" + gain);
    }
  }
  fire(n: number) {
    const s = this.s;
    s.p.fire = Math.min(cost(s), s.p.fire + n);
  }
  loot(id: number) {
    const s = this.s;
    if (id < 0) {
      this.heal(36);
      s.coins += 15;
      return;
    }
    s.bag[id]++;
    if (id === 8) {
      s.p.max += 24;
      this.heal(30);
    }
    this.fire(0);
    this.emit("bell", s.p);
    this.note(relics[id].name + "   ·   " + ["I", "II"][s.bag[id] - 1]);
  }
  offers(island = this.s.visited) {
    const { seed, act, mode } = this.s;
    const random =
      mode === "daily"
        ? dice(seed ^ Math.imul(act * 10 + island + 1, 0x9e3779b9))
        : () => this.rng();
    const bag = this.s.bag,
      ids = bag.map((_, i) => i).filter((i) => bag[i] < 2);
    const out: number[] = [];
    while (out.length < 3 && ids.length)
      out.push(ids.splice(Math.floor(random() * ids.length), 1)[0]);
    return out;
  }
  show(panel: Reward) {
    this.s.panel = panel;
    this.changed = true;
    this.navigate = [];
  }
  buy(index: number) {
    const s = this.s,
      price = priceAt(s, index);
    if (
      s.panel !== "shop" ||
      !Number.isFinite(price) ||
      s.coins < price ||
      (index === 0 && s.p.hp >= s.p.max) ||
      (index > 1 &&
        (s.store[index - 2] == null ||
          s.store[index - 2] < 0 ||
          s.bag[s.store[index - 2]] >= 2))
    )
      return false;
    s.coins -= price;
    this.changed = true;
    if (!index) this.heal(60);
    else if (index === 1) {
      s.hones++;
      s.power++;
      this.emit("bell", s.p);
    } else {
      this.loot(s.store[index - 2]);
      s.store[index - 2] = -1;
    }
    return true;
  }
  choose(index = 0) {
    const s = this.s,
      i = s.world.isles[s.visited];
    switch (s.panel) {
      case "gift":
      case "seal":
      case "cache":
        if (index !== -1 && !s.choices.includes(index)) return;
        this.loot(index);
        break;
      case "cross": {
        s.vows.push(index === 1 ? 1 : 0);
        s.act++;
        s.world = terrain(s.act, s.seed);
        s.visited = -1;
        s.checkpoint = 0;
        s.hearts = 1;
        s.store = [];
        Object.assign(s.p, {
          x: 0,
          z: 4.6,
          angle: pi,
          hp: s.p.max,
          fire: cost(s),
          roll: 0,
          draw: 0,
          step: 0,
          strideX: 0,
          strideZ: 0,
          inv: 0,
          vx: 0,
          vz: 0,
        });
        this.emit("bell", s.p);
        break;
      }
      case "trial":
        if (index === 0) this.begin(i);
        break;
      case "spring":
        if (index === 0) {
          this.heal(65);
          this.fire(100);
        } else {
          s.p.max += 14;
          this.heal(14);
        }
        i.clear = true;
        this.emit("bell", s.p);
        break;
      case "revive": {
        if (index !== 0) {
          this.show("lost");
          return;
        }
        s.hearts = Math.max(0, s.hearts - 1);
        s.used++;
        const cp = s.world.isles[s.checkpoint];
        if (s.encounter >= 0) s.world.isles[s.encounter].wave = 0;
        s.enemies = [];
        s.shots = [];
        s.hazards = [];
        s.wait = 0;
        s.encounter = -1;
        s.visited = cp.clear ? cp.id : -1;
        s.p = {
          ...hero(),
          x: cp.x,
          z: cp.z,
          hp: s.p.max,
          max: s.p.max,
          fire: cost(s),
        };
        this.emit("bell", s.p);
        break;
      }
      case "shop":
        break;
      default:
        return;
    }
    this.show("");
  }
  go(id: number) {
    const s = this.s;
    if (s.encounter >= 0 || !s.world.isles[id]) return;
    this.navigate = route(s.world, s.p, id);
    if (!this.navigate.length) return;
    if (id === s.visited && (id === 5 || id === 7)) s.visited = -1;
    const first = s.world.isles[this.navigate[0]],
      next = s.world.isles[this.navigate[1]];
    if (
      next &&
      dist(s.p, first) > first.r - 0.4 &&
      Math.abs(turn(bearing(first, s.p), bearing(first, next))) < 0.18
    )
      this.navigate.shift();
    this.waypoints = approach(s.world, s.p, s.world.isles[this.navigate[0]]);
  }
  spawn(kind: number, pos: Vec, elite = false) {
    const s = this.s,
      boss = kind >= 5;
    const hp = Math.round(
      [60, 87, 52, 174, 79, 690, 1520, 2350][kind] *
        (boss || s.first ? 1 : 1 + s.act * 0.66) *
        (elite ? 1.57 : 1) *
        (1 + s.tier * 0.2),
    );
    const armor =
      [54, 73, 50, 111, 63, 225, 262, 319][kind] * (elite ? 1.45 : 1);
    const e: Enemy = {
      ...pos,
      id: s.uid++,
      kind,
      elite,
      r: (boss ? 1.11 : kind === 3 ? 0.84 : 0.51) * (elite ? 1.15 : 1),
      hp,
      max: hp,
      vx: 0,
      vz: 0,
      blink: 0,
      anim: 0,
      angle: bearing(pos, s.p),
      attack: null,
      cd: 0.55 + this.rng() * 0.65,
      stun: 0,
      poise: armor,
      armor,
      burn: 0,
      tick: 0,
      seq: 0,
      phase: 1,
      side: this.rng() > 0.5 ? 1 : -1,
      rush: 0,
      hit: false,
    };
    s.enemies.push(e);
    this.emit("flame", e, "", 0, boss ? 2 : 1);
    return e;
  }
  begin(i: Island) {
    this.s.savedByFire = false;
    this.s.storm = 3.2;
    this.s.encounter = i.id;
    this.navigate = [];
    this.wave(i);
  }
  wave(i: Island) {
    const s = this.s,
      act = s.act,
      trial = i.kind === "trial";
    i.wave++;
    if (has(s, 2)) s.p.shield = 1;
    const count =
      i.kind === "landing"
        ? 2 + act
        : i.kind === "camp"
          ? 3 + act
          : 2 + i.wave + act;
    const rand = dice(s.seed + i.id * 17313 + act * 137 + i.wave * 787);
    if (i.id === 6) {
      this.spawn(act + 5, offset(i, pi, 2));
      this.emit("boss", i, regions[act].boss);
    } else {
      const toward = bearing(i, s.p) + pi;
      for (let j = 0; j < count; j++) {
        let k = 0;
        if (i.kind === "landing" && act === 0) k = 0;
        else if (j === 0)
          k = trial ? 3 : i.id === 2 ? 2 : i.id === 1 ? 1 : i.id === 3 ? 3 : 4;
        else if (j === 1 && act > 0) k = act === 2 ? 4 : 2;
        else if (j === 2 && i.wave > 1) k = 2;
        else k = rand() < act * 0.12 + 0.25 ? 1 : 0;
        const angle =
          toward + (j - (count - 1) * 0.5) * (count <= 3 ? 1.46 : 4.3 / count);
        this.spawn(
          k,
          offset(i, angle, i.r * (0.29 + rand() * 0.14)),
          j === 0 && (trial || i.wave > 1),
        );
      }
      if (i.kind === "seal" && i.wave === 1)
        this.note(
          i.id === 3
            ? "Fire rain  ·  Watch your feet"
            : "Crossfire  ·  Watch the edges",
        );
      if (i.wave > 1 || trial)
        this.note(i.name + "   /   " + i.wave + " of " + i.total);
    }
  }
  visit() {
    const s = this.s,
      i = center(s.world, s.p),
      d = dist(i, s.p);
    const fighting =
      !i.clear && !["trial", "spring", "forge", "cache"].includes(i.kind);
    if (d > i.r - 0.35) {
      if (d > i.r * 0.85) s.visited = -1;
      return;
    }
    if (!i.seen) {
      i.seen = true;
      this.changed = true;
    }
    if (d > i.r * 0.79 && !fighting) {
      if (d > i.r * 0.84) s.visited = -1;
      return;
    }
    if (!fighting && d > i.r * 0.52) return;
    if (i.id === s.visited) return;
    s.visited = i.id;
    if (i.kind === "forge" && (!i.clear || this.navigate.length < 2)) {
      i.clear = true;
      s.checkpoint = i.id;
      if (!s.store.length) s.store = this.offers(i.id);
      this.show("shop");
    } else if (!i.clear) {
      if (i.kind === "cache") {
        i.clear = true;
        s.choices = this.offers(i.id);
        this.show("cache");
      } else if (i.kind === "spring" || i.kind === "trial") this.show(i.kind);
      else this.begin(i);
    }
  }
  clear(i: Island) {
    const s = this.s;
    i.clear = true;
    s.encounter = -1;
    s.checkpoint = i.id;
    s.shots = [];
    s.hazards = [];
    s.first = false;
    this.emit("win", s.p);
    s.p.draw = 0;
    s.p.step = 0;
    s.p.roll = 0;
    s.p.vx = s.p.vz = 0;
    if (i.id === 6) {
      this.show(s.act === 2 ? "won" : "cross");
      return;
    }
    if (i.id === 7) {
      s.trial++;
      s.power++;
      s.coins += 45;
    }
    this.heal(i.kind === "seal" ? 19 : 10);
    s.choices = this.offers(i.id);
    this.show(i.kind === "seal" ? "seal" : "gift");
  }
  // Resolve against round scenery, then slide along the walkable boundary.
  move(b: Body, x: number, z: number, isEnemy = false) {
    const s = this.s,
      i = s.world.isles[s.encounter];
    const last = { x: b.x, z: b.z };
    b.x += x;
    b.z += z;
    for (const r of s.world.rocks) {
      const d = dist(b, r);
      if (d < r.r + b.r) {
        const t = bearing(r, b),
          n = point(t);
        Object.assign(b, offset(r, t, r.r + b.r));
        const inward = b.vx * n.x + b.vz * n.z;
        if (inward < 0) {
          b.vx -= n.x * inward * 1.32;
          b.vz -= n.z * inward * 1.32;
          if (isEnemy && inward < -8) {
            const e = b as Enemy;
            this.hit(e, 16 * (1 + s.bag[13]), t, 0, 25, "SLAM");
            this.emit("boom", b);
          }
        }
      }
    }
    if (i) {
      const d = dist(i, b);
      if (d > i.r - b.r * 0.65) {
        const e = b as Enemy,
          t = bearing(i, b),
          v = b.vx * Math.sin(t) + b.vz * Math.cos(t);
        if (
          isEnemy &&
          e.kind < 5 &&
          v > 5.4 &&
          !walkable(s.world, offset(i, t, i.r + 0.5))
        ) {
          this.emit("fall", e, "", t, e.kind);
          s.falls++;
          this.kill(e);
          return;
        }
        Object.assign(b, offset(i, t, i.r - b.r * 0.65));
        if (v > 0) {
          b.vx -= Math.sin(t) * v;
          b.vz -= Math.cos(t) * v;
        }
      }
    } else if (!walkable(s.world, b, 0.26)) {
      const len = dist(last, b),
        t = bearing(last, b);
      for (let k = 1; k <= 5; k++)
        for (const dir of [-1, 1]) {
          const p = offset(last, t + dir * k * 0.29, len * Math.cos(k * 0.29));
          if (walkable(s.world, p, 0.26)) {
            Object.assign(b, p);
            return;
          }
        }
      Object.assign(b, last);
    }
  }
  kill(e: Enemy) {
    const s = this.s;
    if (e.hp <= 0) return;
    e.hp = 0;
    this.emit("flame", e, "", 0, 1.2);
    s.kills++;
    s.coins += e.kind >= 5 ? 60 : e.elite ? 19 : 6;
    s.xp += e.kind >= 5 ? 95 : e.elite ? 31 : 14;
    this.fire(3);
    this.heal(2 * s.bag[9]);
    if (s.xp >= xpGoal(s)) {
      s.xp -= xpGoal(s);
      s.level++;
      s.p.max += 5;
      this.heal(9);
      this.emit("level", s.p, "LEVEL " + s.level);
    }
    if (s.bag[1]) {
      this.emit("boom", e, "", 0, 3.7);
      for (const other of s.enemies)
        if (other.hp > 0 && dist(e, other) < 3.7)
          this.hit(other, 24 * s.bag[1], bearing(e, other), 8, 10);
    }
  }
  hit(
    e: Enemy,
    base: number,
    angle: number,
    force: number,
    stagger: number,
    label = "",
    drawn = false,
  ) {
    if (e.hp <= 0) return;
    const s = this.s,
      b = s.bag;
    // The gods harden as the fight progresses. A break or a return
    // bypasses the ward entirely.
    const ward =
      e.kind >= 5 && e.phase >= 2 && e.stun <= 0 && label !== "RETURN";
    const guarded = ward && !drawn && s.mode !== "story";
    const raw = Math.round(
      base *
        (guarded ? 0.42 - 0.08 * s.act : ward && !drawn ? 0.64 : 1) *
        damageScale(s) *
        (e.hp < e.max * 0.5 ? 1 + 0.25 * b[2] : 1) *
        (e.stun > 0 ? 1.38 : 1),
    );
    const floor =
      e.kind >= 5
        ? Math.floor(e.max * (e.phase === 1 ? 0.62 : e.phase === 2 ? 0.27 : 0))
        : 0;
    const damage = Math.min(raw, e.hp - floor);
    if (damage <= 0) return;
    this.emit(
      "number",
      e,
      label ? label + " " + damage : String(damage),
      0,
      base >= 30 ? 1 : 0,
    );
    if (force > 0) {
      this.emit("spark", e, "", angle, force);
      this.fire(3);
      if (b[0]) e.burn = 2.1;
      e.blink = 0.105;
    }
    if (damage >= e.hp) {
      this.kill(e);
      return;
    }
    e.hp -= damage;
    if (e.stun <= 0) {
      e.poise -= stagger * (guarded ? 0.5 : 1) * (1 + 0.25 * b[15]);
      if (e.poise <= 0) {
        e.stun = e.kind >= 5 ? 0.94 : 1;
        e.attack = null;
        e.rush = 0;
        e.poise = e.armor;
        this.fire(10 * b[15]);
        this.emit("break", e, "BREAK");
      }
    }
    const v = point(
      angle,
      force *
        (1 + 0.35 * b[13]) *
        (e.kind >= 5 ? 0.14 : e.kind === 3 || e.elite ? 0.49 : 1),
    );
    e.vx += v.x;
    e.vz += v.z;
  }
  hurt(amount: number, angle: number, e?: Enemy) {
    const s = this.s,
      p = s.p;
    if (p.parry > 0) {
      this.emit("counter", p, "PERFECT", angle);
      if (s.vows[0] === 0)
        for (let j = 0; j < 6; j++)
          this.shoot(p, angle + (j * pi) / 3, 12, 13, true, 2);
      this.freeze = 0.085;
      s.perfect++;
      p.inv = 0.62;
      p.parry = 0;
      p.step = has(s, 1) ? 0 : 0.31;
      this.fire(28);
      this.heal(5 * s.bag[11]);
      if (e) this.hit(e, 40 + 15 * s.bag[14], angle + pi, 21, 85, "RETURN");
      else this.shoot(p, angle + pi, 18, 48 + 15 * s.bag[14], true, 4);
      return;
    }
    if (p.inv > 0 || p.hp <= 0) return;
    if (p.shield) {
      p.shield = 0;
      p.inv = 0.7;
      this.emit("counter", p, "WARD");
      return;
    }
    const n = Math.max(
      1,
      Math.round(
        amount *
          (1 + s.act * 0.2 + s.tier * 0.21) *
          (s.mode === "story" ? 0.59 : 1) *
          0.86 ** s.bag[10],
      ),
    );
    p.hp = Math.max(0, p.hp - n);
    p.inv = 0.87;
    p.blink = 0.24;
    p.draw = 0;
    s.damage += n;
    const v = point(angle, 10);
    p.vx = v.x;
    p.vz = v.z;
    this.emit("hurt", p, "−" + n, angle);
    this.freeze = 0.065;
    if (!p.hp && s.vows[1] === 1 && !s.savedByFire && p.fire >= 40) {
      s.savedByFire = true;
      p.hp = 30;
      p.fire -= 40;
      this.emit("counter", p, "LAST EMBER");
    } else this.fire(10);
    if (!p.hp) this.show(s.hearts || s.mode === "story" ? "revive" : "lost");
  }
  shoot(
    origin: Vec,
    angle: number,
    speed: number,
    damage: number,
    own = false,
    pierce = 0,
  ) {
    const s = this.s;
    s.shots.push({
      x: origin.x,
      z: origin.z,
      id: s.uid++,
      angle,
      speed,
      damage,
      own,
      pierce,
      life: 2.65,
      hit: [],
    });
    this.emit("shot", origin, "", angle, Number(own));
  }
  missiles(dt: number) {
    const s = this.s,
      p = s.p;
    for (const q of s.shots) {
      q.life -= dt;
      Object.assign(q, offset(q, q.angle, dt * q.speed));
      if (s.world.rocks.some((r) => dist(q, r) < r.r)) {
        q.life = 0;
        this.emit("spark", q, "", q.angle);
        continue;
      }
      if (!q.own && dist(q, p) < p.r + 0.26) {
        q.life = 0;
        this.hurt(q.damage, q.angle);
      } else if (q.own) {
        for (const e of s.enemies)
          if (e.hp > 0 && dist(e, q) < e.r + 0.45 && !q.hit.includes(e.id)) {
            this.hit(e, q.damage, q.angle, 9, 25);
            q.hit.push(e.id);
            if (q.pierce-- <= 0) {
              q.life = 0;
              break;
            }
          }
      }
    }
    s.shots = s.shots.filter((q) => q.life > 0);
    for (const h of s.hazards) {
      h.time -= dt;
      if (h.time <= 0) {
        this.emit("boom", h, "", 0, h.r);
        if (dist(p, h) < h.r + p.r * 0.5) this.hurt(18, bearing(h, p));
      }
    }
    s.hazards = s.hazards.filter((h) => h.time > 0);
  }
  windup(e: Enemy, kind: Move) {
    const s = this.s,
      large = e.kind >= 5;
    const [r, arc, duration] = {
      sweep: [large ? 4.55 : 2.56, large ? 1.87 : 1.27, large ? 0.71 : 0.72],
      rush: [large ? 10 : 7.4, large ? 1.26 : 0.78, 0.79],
      slam: [large ? 5.28 : 3.65, pi, 1.03],
      hex: [2.3, pi, 0.44],
      meteor: [2.65, pi, 0.41],
      volley: [11, 0.42, 0.78],
      spiral: [10, pi, 0.65],
      nova: [10, pi, 0.93],
    }[kind];
    const time =
      duration * (e.phase >= 2 ? 0.91 : 1) * (s.mode === "story" ? 1.17 : 1);
    e.attack = {
      kind,
      x: e.x,
      z: e.z,
      angle: bearing(e, s.p),
      time,
      duration: time,
      r,
      arc,
    };
    e.angle = e.attack.angle;
    e.seq++;
  }
  release(e: Enemy, a: Attack) {
    const s = this.s,
      p = s.p,
      big = e.kind >= 5,
      late = e.phase >= 2;
    const angle = a.angle,
      k = a.kind;
    if (big && e.phase === 3 && k !== "meteor") {
      for (let j = 0; j < 4; j++) {
        const mark = offset(p, j * pi * 0.5, j === 0 ? 0 : 3.5);
        const time = 1.2 + j * 0.14;
        s.hazards.push({ ...mark, id: s.uid++, time, duration: time, r: 2.2 });
      }
    }
    e.anim = 0.31;
    e.attack = null;
    e.cd = (big ? 0.62 : 1.25) + this.rng() * 0.36;
    if (late) e.cd *= 0.73;
    if (k === "sweep" || k === "slam") {
      const t = bearing(a, p);
      this.emit(k === "sweep" ? "cut" : "boom", a, "foe", angle, a.r);
      if (
        dist(a, p) < a.r + p.r * 0.55 &&
        Math.abs(turn(t, angle)) < a.arc + 0.1
      )
        this.hurt(big ? 26 : k === "slam" ? 21 : 12, t, e);
      if (big && k === "slam" && e.hp > 0)
        for (let j = 0; j < (late ? 12 : 8); j++)
          this.shoot(a, (j * tau) / (late ? 12 : 8), 6.25, 12);
    } else if (k === "rush") {
      e.rush = a.r / 21;
      e.hit = false;
      e.angle = angle;
    } else if (k === "hex" || k === "meteor") {
      const n = k === "hex" ? 2 : late ? 8 : 5;
      for (let j = 0; j < n; j++) {
        const pos = j === 0 ? p : offset(p, j * 2.4, 3.4 + j * 0.55);
        const time = 0.88 + j * 0.115;
        s.hazards.push({
          id: s.uid++,
          x: pos.x,
          z: pos.z,
          r: a.r,
          duration: time,
          time,
        });
      }
    } else {
      const n =
        k === "volley" ? (big ? 7 : s.act ? 3 : 1) : k === "spiral" ? 14 : 21;
      for (let j = 0; j < n; j++) {
        const t =
          k === "volley"
            ? angle + (j - (n - 1) / 2) * 0.245
            : angle + (j * tau) / n;
        this.shoot(a, t, k === "volley" ? 9 : 6.1, 12);
        if (k === "nova" && late) this.shoot(a, t + pi / n, 3.7, 10);
      }
    }
  }
  enemy(e: Enemy, dt: number) {
    const s = this.s,
      p = s.p,
      k = e.kind,
      big = k >= 5,
      d = dist(e, p),
      t = bearing(e, p);
    e.anim -= dt;
    e.blink -= dt;
    e.stun -= dt;
    e.burn -= dt;
    e.tick -= dt;
    if (e.burn > 0 && e.tick <= 0) {
      this.hit(e, 2.5 * Math.max(1, s.bag[0]), 0, 0, 0);
      e.tick = 0.5;
    }
    if (e.hp <= 0) return;
    if (big && e.phase === 2 && e.hp <= e.max * 0.27) {
      e.phase = 3;
      e.attack = null;
      e.stun = 0;
      e.rush = 0;
      e.poise = e.armor;
      e.cd = 0;
      this.note("Last stand  ·  Break the ward");
      this.windup(e, k === 6 ? "nova" : "meteor");
    }
    if (big && e.phase === 1 && e.hp <= e.max * 0.62) {
      e.phase = 2;
      e.attack = null;
      e.stun = 0;
      e.rush = 0;
      e.poise = e.armor;
      e.cd = 0;
      this.note("Ward up  ·  Counter or break posture");
      this.windup(e, k === 5 ? "slam" : k === 6 ? "meteor" : "nova");
      const i = s.world.isles[s.encounter];
      for (const a of [1.5, -1.5])
        this.spawn(k === 6 ? 1 : k === 7 ? 2 : 0, offset(i, a, 6));
    }
    let vx = 0,
      vz = 0;
    if (e.stun > 0) e.cd = 0.52;
    else if (e.rush > 0) {
      const v = point(e.angle, 21);
      vx = v.x;
      vz = v.z;
      e.rush -= dt;
      if (!e.hit && d < e.r + p.r + 0.39) {
        e.hit = true;
        this.hurt(big ? 20 : 14, e.angle, e);
      }
    } else if (e.attack) {
      e.attack.time -= dt;
      if (e.attack.time <= 0) this.release(e, e.attack);
    } else {
      e.cd -= dt;
      e.angle = t;
      const patterns: Move[][] = [
        ["sweep"],
        ["rush", "sweep"],
        ["volley"],
        ["slam"],
        ["hex"],
        ["rush", "sweep", "slam", "rush", "slam"],
        ["volley", "meteor", "spiral", "rush", "sweep"],
        ["rush", "sweep", "nova", "meteor", "slam", "volley"],
      ];
      let kind = patterns[k][e.seq % patterns[k].length];
      if (kind === "sweep" && d > 5 && big) kind = "rush";
      const range =
        kind === "sweep"
          ? big
            ? 4
            : 2.16
          : kind === "slam"
            ? big
              ? 4.65
              : 3.23
            : kind === "rush"
              ? 7.5
              : 10.3;
      const ranged = k === 2 || k === 4 || k === 6;
      if (e.cd <= 0 && d < range) this.windup(e, kind);
      else {
        const speed = big ? 3.75 : k === 3 ? 2.18 : k === 0 ? 2.87 : 3.3;
        const go = d > range * 0.87 ? 1 : ranged && d < 4.7 ? -0.61 : 0;
        const v = point(
          t + (go < 0 ? pi : go === 0 ? e.side * pi * 0.5 : 0),
          speed * (go === 0 ? 0.38 : Math.abs(go)),
        );
        vx = v.x;
        vz = v.z;
      }
    }
    // Enemies lean around obstacles and keep distinct attack lanes.
    if (e.rush <= 0) {
      for (const r of s.world.rocks) {
        const gap = dist(e, r) - e.r - r.r;
        if (gap < 0.46 && Math.abs(turn(t, bearing(e, r))) < 1.25) {
          const n = point(
            bearing(e, r) + pi * 0.5 * (turn(t, bearing(e, r)) > 0 ? -1 : 1),
            Math.hypot(vx, vz),
          );
          vx = n.x;
          vz = n.z;
        }
      }
    }
    for (const other of [...s.enemies, p]) {
      if (other === e || other.hp <= 0 || (other === p && p.roll > 0)) continue;
      const l = dist(other, e),
        gap = other.r + e.r + 0.14 - l;
      if (gap > 0) {
        const a = bearing(other, e),
          v = point(a, gap * 9);
        vx += v.x;
        vz += v.z;
        const impact = (e.vx * v.x + e.vz * v.z) / (gap * 9);
        if (other !== p && impact < -11) {
          const shove = point(a + pi, -impact * 0.51);
          e.vx *= 0.39;
          e.vz *= 0.39;
          this.hit(other as Enemy, 9, a + pi, 0, 17);
          other.vx += shove.x;
          other.vz += shove.z;
          this.emit("spark", other, "", a + pi);
        }
      }
    }
    this.move(e, (vx + e.vx) * dt, (vz + e.vz) * dt, true);
    const drag = Math.exp(-5.4 * dt);
    e.vx *= drag;
    e.vz *= drag;
  }
  player(input: Input, dt: number) {
    const s = this.s,
      p = s.p,
      b = s.bag,
      w = weapons[s.weapon];
    p.step -= dt;
    p.roll = p.roll > dt + 1e-8 ? p.roll - dt : 0;
    p.parry -= dt;
    p.inv -= dt;
    p.anim -= dt;
    p.swing -= dt;
    p.chain -= dt;
    p.blink -= dt;
    p.heavy -= dt;
    let x = input.x,
      z = input.z;
    if (x || z) this.navigate = [];
    while (this.navigate.length) {
      const i = this.waypoints[0] || s.world.isles[this.navigate[0]];
      if (dist(i, p) < 0.14) {
        if (this.waypoints.length) this.waypoints.shift();
        if (!this.waypoints.length) this.navigate.shift();
        continue;
      }
      const v = point(bearing(p, i));
      x = v.x;
      z = v.z;
      break;
    }
    const moving = x || z;
    const target = s.enemies
      .filter((e) => e.hp > 0)
      .sort((a, b) => dist(a, p) - a.r - dist(b, p) + b.r)[0];
    const facing = moving
      ? Math.atan2(x, z)
      : target
        ? bearing(p, target)
        : p.angle;
    if (input.nova && p.fire >= cost(s)) {
      p.fire = 0;
      p.inv = 0.85;
      p.draw = 0;
      this.emit("wave", p, "NOVA", 0, 8);
      for (const e of s.enemies) {
        if (has(s, 0)) e.burn = 6;
        if (dist(p, e) < 8 + e.r) {
          this.hit(
            e,
            54 + 18 * b[3],
            bearing(p, e),
            23,
            s.vows[1] === 0 ? 145 : 82,
          );
          if (s.vows[1] === 0 && e.kind < 5) {
            e.stun = 2;
            e.attack = null;
            e.rush = 0;
          }
        }
      }
      s.shots = s.shots.filter((q) => q.own || dist(q, p) > 8);
      this.freeze = 0.09;
    }
    if (input.step && p.step <= 0) {
      p.angle = facing;
      p.step = stepTime(s);
      p.roll = stepDuration;
      p.parry = 0.235 + 0.07 * b[14];
      p.inv = 0.34 + 0.07 * b[14];
      p.hits = [];
      p.draw = 0;
      p.vx = p.vz = p.strideX = p.strideZ = 0;
      this.emit("step", p, "", p.angle);
      if (s.encounter >= 0) this.fire(b[7] * 5);
    }
    if (p.roll > 0) {
      // Integrate a linear falloff from 25.5 to 12.5 units per second.
      const interval = Math.min(dt, p.roll);
      const midpoint = (p.roll - interval / 2) / stepDuration;
      const v = point(p.angle, interval * (12.5 + 13 * midpoint));
      this.move(p, v.x, v.z);
      for (const e of s.enemies)
        if (dist(e, p) < e.r + 1.02 && !p.hits.includes(e.id)) {
          p.hits.push(e.id);
          this.hit(e, 11 + b[7] * 14, p.angle, 3, 9);
        }
      return;
    }
    const was = p.draw;
    if (input.draw) p.draw = Math.min(1, p.draw + dt / drawTime(s));
    else p.draw = 0;
    if (was < drawReady && p.draw >= drawReady)
      this.emit("ready", p, "", 0, 1.2);
    const charged = !input.draw && was >= drawReady;
    const inReach = target && dist(p, target) <= w.reach + target.r;
    if (!input.draw && (charged || (p.swing <= 0 && inReach))) {
      if (p.chain <= 0) p.combo = 0;
      p.combo = charged ? 3 : (p.combo % 3) + 1;
      const finisher = p.combo === 3;
      const radius = charged ? drawReach(s) : w.reach,
        arc = charged ? pi : w.arc + (finisher ? 0.45 : 0);
      p.angle =
        target && dist(p, target) < radius + target.r
          ? bearing(p, target)
          : facing;
      p.chain = 1.2;
      p.swing = w.speed * 0.86 ** b[4] * (finisher ? 1.36 : 1);
      p.anim = 0.27;
      p.heavy = charged ? 0.29 : 0;
      this.emit(
        "cut",
        p,
        charged ? "draw" : p.combo === 2 ? "back" : finisher ? "end" : "",
        p.angle,
        radius,
      );
      if (finisher && s.vows[0] === 1) {
        s.shots = s.shots.filter((q) => {
          if (q.own || dist(p, q) > 4) return true;
          this.emit("spark", q, "", bearing(p, q));
          return false;
        });
      }
      if (finisher && b[5]) this.shoot(p, p.angle, 16, b[5] * 18, true, 6);
      if (charged && has(s, 3)) this.emit("wave", p, "", 0, 6.6);
      for (const e of s.enemies) {
        const d = dist(p, e),
          a = bearing(p, e);
        if (d <= radius + e.r && Math.abs(turn(p.angle, a)) <= arc) {
          const power =
            w.power *
            (charged ? 2.9 * (1 + 0.45 * b[12]) : finisher ? 1.67 : 1) *
            (s.weapon === 1 && d >= 2.8 ? 1.35 : 1);
          this.hit(
            e,
            power,
            a,
            (charged ? 30 : finisher ? 20 : 3.45) * w.push,
            (charged ? 58 : finisher ? 27 : 13) * w.push,
            "",
            charged,
          );
          this.freeze = Math.max(
            this.freeze,
            charged ? 0.044 : finisher ? 0.027 : 0,
          );
        } else if (charged && has(s, 3) && d < 6.6) this.hit(e, 28, a, 18, 42);
      }
    } else if (p.anim < 0.13) p.angle = inReach ? bearing(p, target) : facing;
    const speed =
      6.15 * (1 + b[6] * 0.1) * (p.draw ? 0.56 : p.anim > 0.18 ? 0.69 : 1);
    const response = this.navigate.length
      ? 1
      : 1 - Math.exp(-dt * (moving ? 32 : 52));
    p.strideX += (x * speed - p.strideX) * response;
    p.strideZ += (z * speed - p.strideZ) * response;
    if (!moving && Math.hypot(p.strideX, p.strideZ) < 0.06)
      p.strideX = p.strideZ = 0;
    let vx = p.strideX + p.vx,
      vz = p.strideZ + p.vz;
    for (const e of s.enemies) {
      const overlap = p.r + e.r - dist(p, e);
      if (overlap > 0 && e.hp > 0) {
        const v = point(bearing(e, p), overlap * 9);
        vx += v.x;
        vz += v.z;
      }
    }
    this.move(p, vx * dt, vz * dt);
    p.vx *= Math.exp(-dt * 7);
    p.vz *= Math.exp(-dt * 7);
  }
  tick(input: Input, dt = 1 / 60) {
    const s = this.s;
    if (s.panel) return;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    s.clock += dt;
    this.player(input, dt);
    if (s.encounter < 0) {
      this.visit();
      for (const f of s.world.foxes) {
        if (f.found || dist(s.p, f) > 1.53 || !s.world.isles[f.home].clear)
          continue;
        f.found = true;
        s.foxes++;
        s.coins += 15;
        this.changed = true;
        this.emit("bell", f);
        const n = s.world.foxes.filter((q) => q.found).length;
        if (n === 3) s.hearts++;
        this.note(
          "Fox " +
            n +
            "/3  ·  " +
            (n === 3
              ? "Extra revival"
              : s.foxes === 1
                ? "Spirit volley unlocked"
                : "+15 coins"),
        );
      }
      return;
    }
    const arena = s.world.isles[s.encounter];
    if (s.enemies.length) {
      if (s.foxes && (s.foxTimer -= dt) <= 0) {
        const q = offset(s.p, s.clock * 2.1, 1.39);
        this.shoot(q, bearing(q, s.enemies[0]), 17, 9 + s.foxes * 2, true, 1);
        s.foxTimer = 3.3 - 0.18 * s.foxes;
      }
      // Each seal has a different hazard. The late blood trials combine both.
      if (
        (arena.kind === "seal" || arena.kind === "trial") &&
        (s.storm -= dt) <= 0
      ) {
        if (arena.id === 3 || arena.id === 7) {
          for (let j = 0; j < 2 + s.act; j++) {
            const q = offset(s.p, j * 2.4, j * 1.9);
            s.hazards.push({
              ...q,
              id: s.uid++,
              r: 2.1,
              time: 1.22 + j * 0.15,
              duration: 1.22 + j * 0.15,
            });
          }
        }
        if (arena.id === 4 || (arena.id === 7 && s.act > 0)) {
          const t = this.rng() * tau;
          const q = offset(arena, t, arena.r - 0.7);
          for (let j = -1 - s.act; j <= 1 + s.act; j++)
            this.shoot(q, bearing(q, s.p) + 0.25 * j, 5.2, 12);
        }
        s.storm = 4.9 - s.act * 0.61;
      }
    }
    for (const e of s.enemies) if (e.hp > 0 && s.p.hp > 0) this.enemy(e, dt);
    if (!s.p.hp) return;
    this.missiles(dt);
    if (!s.p.hp) return;
    s.enemies = s.enemies.filter((e) => e.hp > 0);
    if (!s.enemies.length) {
      const i = s.world.isles[s.encounter];
      if (s.wait <= 0) s.wait = i.wave >= i.total ? 0.73 : 1.42;
      s.wait -= dt;
      if (s.wait <= 0) {
        s.wait = 0;
        s.shots = [];
        s.hazards = [];
        if (i.wave < i.total) this.wave(i);
        else this.clear(i);
      }
    }
  }
}
export function restore(data: unknown): Run | null {
  try {
    const s = data as Run;
    const position = (p: Vec) => Number.isFinite(p.x) && Number.isFinite(p.z);
    const island = (id: number) => Number.isInteger(id) && id >= 0 && id < 10;
    if (
      !Number.isSafeInteger(s.seed) ||
      !Number.isInteger(s.act) ||
      !Number.isInteger(s.weapon) ||
      !["normal", "story", "daily", "ascent"].includes(s.mode) ||
      !island(s.checkpoint) ||
      !Array.isArray(s.choices) ||
      !s.choices.every((id) => Number.isInteger(id) && !!relics[id]) ||
      !Array.isArray(s.store) ||
      !s.store.every(
        (id) => Number.isInteger(id) && (id === -1 || !!relics[id]),
      ) ||
      !Array.isArray(s.p.hits) ||
      !Array.isArray(s.vows) ||
      s.vows.length !== s.act ||
      !Array.isArray(s.world.foxes) ||
      s.world.foxes.length !== 3 ||
      s.version !== 1 ||
      !weapons[s.weapon] ||
      !regions[s.act] ||
      s.bag.length !== relics.length ||
      !s.bag.every((n) => Number.isInteger(n) && n >= 0 && n <= 2) ||
      !Number.isFinite(s.p.hp) ||
      !Number.isFinite(s.p.z) ||
      !Number.isFinite(s.p.x) ||
      !Array.isArray(s.world.isles) ||
      s.world.isles.length !== 10 ||
      !s.world.isles.every(
        (i, id) => i.id === id && Number.isInteger(i.wave),
      ) ||
      (s.encounter !== -1 && !island(s.encounter)) ||
      !Array.isArray(s.enemies) ||
      !s.enemies.every(
        (e) =>
          position(e) && Number.isInteger(e.kind) && e.kind >= 0 && e.kind < 8,
      ) ||
      !Array.isArray(s.shots) ||
      !s.shots.every((q) => position(q) && Array.isArray(q.hit)) ||
      !Array.isArray(s.hazards) ||
      !s.hazards.every(position)
    )
      return null;
    const world = terrain(s.act, s.seed);
    for (const i of world.isles) {
      const prior = s.world.isles[i.id];
      i.wave = prior.wave;
      i.clear = !!prior.clear;
      i.seen = !!prior.seen;
    }
    world.foxes.forEach((f, i) => (f.found = !!s.world.foxes[i].found));
    const p = { ...s.p };
    for (const key of ["strideX", "strideZ"] as const) {
      if (p[key] === undefined) p[key] = 0;
      if (!Number.isFinite(p[key]) || Math.abs(p[key]) > 9) return null;
    }
    return { ...s, p, world };
  } catch {
    return null;
  }
}
export { seals };
