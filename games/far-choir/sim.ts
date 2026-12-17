import {
  chapters,
  survivors,
  type Kind,
  type Line,
  type Voice,
} from "./story.ts";
export const clamp = (x: number, l: number, h: number) =>
  Math.max(l, Math.min(h, x));
export const approach = (v: number, t: number, a: number) => v + (t - v) * a;
export type Save = {
  chapter: number;
  leg: number;
  crew: number[];
  mods: number[];
  kills: number;
  rings: number;
  deflect: number;
  charge: number;
  story: boolean;
  intermission?: boolean;
  done?: "sun" | "void";
};
export function fresh(story = false): Save {
  return {
    chapter: 0,
    leg: 0,
    crew: [],
    mods: [],
    kills: 0,
    rings: 0,
    deflect: 0,
    charge: 0,
    story,
  };
}
export function restore(s: string | null): Save | undefined {
  try {
    const f = JSON.parse(s || "") as Save;
    if (
      chapters[f.chapter]?.legs[f.leg] &&
      Number.isInteger(f.chapter) &&
      Number.isInteger(f.leg) &&
      Array.isArray(f.mods) &&
      f.mods.length === f.chapter &&
      f.mods.every((x) => x === 0 || x === 1) &&
      typeof f.story === "boolean" &&
      Number.isFinite(f.charge) &&
      f.charge >= 0 &&
      f.charge <= 100 &&
      Array.isArray(f.crew) &&
      f.crew.every((x) => Number.isInteger(x) && !!survivors[x]) &&
      [f.kills, f.rings, f.deflect].every(Number.isInteger)
    )
      return f;
  } catch {}
}
export type Vec = { x: number; y: number; z: number };
export type Type = Kind | "hub" | "gun";
export type Ship = Vec & {
  id: number;
  type: Type;
  r: number;
  hp: number;
  max: number;
  x0: number;
  y0: number;
  age: number;
  attack: number;
  phase: number;
  armor: number;
  tow: number;
  lit: number;
  dead: boolean;
  hit: number;
  boss: boolean;
};
export type Shot = Vec & { vx: number; vy: number; vz: number; damage: number };
export type Missile = Vec & { target: Ship; damage: number; age: number };
export type Action =
  | "bolt"
  | "burst"
  | "hurt"
  | "ring"
  | "charge"
  | "zip"
  | "reflect"
  | "tow"
  | "pickup"
  | "scan"
  | "salvo"
  | "radio"
  | "break"
  | "lock"
  | "shield"
  | "vent"
  | "danger"
  | "boost"
  | "echo"
  | "spark";
export type FX = { action: Action; pos: Vec; to?: Vec };
export type Input = {
  x: number;
  y: number;
  fire: boolean;
  paint: boolean;
  tow: boolean;
  roll: boolean;
  boost: boolean;
  ping: boolean;
  echo?: boolean;
  assisted?: boolean;
  target?: Ship;
  aim?: Vec;
};
export function neutral(): Input {
  return {
    x: 0,
    y: 0,
    fire: false,
    paint: false,
    tow: false,
    roll: false,
    boost: false,
    ping: false,
  };
}
export const salvage = (s: Ship) => ["pod", "box", "ammo"].includes(s.type);
export const obstacle = (s: Ship) =>
  ["spin", "rock", "wall", "gate"].includes(s.type);
export const towable = (s: Ship) => salvage(s) || s.armor === 1;
export const targetable = (s: Ship) =>
  !s.dead && s.z > 1 && !obstacle(s) && s.lit >= 0;
export const bossNames: Partial<Record<Kind, string>> = {
  bell: "Toll collector",
  drill: "Locksmith",
  anchor: "Ward carrier",
  duel: "Mara · 208",
  crown: "Old god",
  heart: "Helion",
};
const health: Partial<Record<Type, number>> = {
  wing: 42,
  fang: 85,
  bomber: 105,
  torpedo: 16,
  shade: 50,
  mines: 8,
  prison: 90,
  gun: 145,
  hub: 600,
  duel: 1450,
  mirror: 1,
  furnace: 1,
};
export class Flight {
  save: Save;
  get c() {
    return this.save.chapter;
  }
  get leg() {
    return chapters[this.c].legs[this.save.leg];
  }
  get easy() {
    return this.save.story;
  }
  get tubes() {
    return 4 + Number(this.has(1)) + (this.mod(2, 0) ? 2 : 0);
  }
  get maxHull() {
    return (this.mod(1, 0) ? 140 : 100) + (this.easy ? 60 : 0);
  }
  get reload() {
    return this.mod(2, 1) ? 3 : 5;
  }
  get rollTime() {
    return this.mod(1, 1) ? 1 : 1.7;
  }
  get coreHP() {
    return 670 + this.c * 140;
  }
  get gunHP() {
    return 155 + this.c * 10;
  }
  get bossHP() {
    return this.boss === "duel"
      ? 1450
      : this.coreHP +
          this.gunHP *
            (this.c === 5 ? 6 : this.c === 1 || this.c === 4 ? 4 : 3);
  }
  get range() {
    return this.mod(4, 0) ? 17 : 9;
  }
  has(i: number) {
    return this.save.crew.includes(i);
  }
  mod(i: number, j: number) {
    return this.save.mods[i] === j;
  }
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  speed = 42;
  dist = 0;
  t = 0;
  boost = false;
  energy = 100;
  heat = 0;
  vent = 0;
  hull = 100;
  shield = 50;
  ark = 100;
  roll = 0;
  rollCD = 0;
  side = 1;
  fireCD = 0;
  missileCD = 0;
  pingCD = 0;
  pulse = 0;
  sinceHit = 20;
  flash = 0;
  over = 0;
  event = 0;
  towID = 0;
  lastChance = false;
  assist = 0;
  actors: Ship[] = [];
  shots: Shot[] = [];
  missiles: Missile[] = [];
  locks: Ship[] = [];
  painting = false;
  fuel = false;
  ammoCD = 0;
  boss?: Kind;
  bossDead = false;
  pattern = 0;
  wave = 0;
  echo = 0;
  echoCD = 0;
  status: "live" | "won" | "lost" = "live";
  reason = "";
  line?: Line;
  lineTime = 0;
  history: Line[] = [];
  toast = "";
  toastTime = 0;
  fx: FX[] = [];
  id = 0;
  seed = 0;
  constructor(save: Save) {
    this.save = { ...save, mods: [...save.mods], crew: [...save.crew] };
    this.seed = 1327 + this.c * 108 + save.leg;
    this.hull = this.maxHull;
  }
  random() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  signal(action: Action, p: Vec = this, to?: Vec) {
    this.fx.push({ action, pos: { x: p.x, y: p.y, z: p.z }, to });
  }
  radio(line: Line) {
    this.line = line;
    this.lineTime = Math.min(6, 2.5 + line[1].length * 0.04);
    this.history.push(line);
    this.signal("radio");
  }
  note(text: string) {
    this.toast = text;
    this.toastTime = 2.2;
  }
  add(type: Type, x: number, y: number, z: number, r: number) {
    const hp = health[type] || 1;
    const s: Ship = {
      type,
      x,
      y,
      z,
      x0: x,
      y0: y,
      r,
      hp,
      max: hp,
      id: ++this.id,
      age: 0,
      attack: 1.8 + this.random() * 2.8,
      phase: this.random() * 6.28,
      armor: 0,
      tow: 0,
      lit: type === "shade" || type === "duel" || type === "mirror" ? -1 : 0,
      dead: false,
      hit: 0,
      boss: false,
    };
    this.actors.push(s);
    return s;
  }
  spawn(k: Kind, a = 1, b = 0) {
    if (
      k === "gate" ||
      k === "pod" ||
      k === "box" ||
      k === "prison" ||
      k === "ammo" ||
      k === "furnace"
    ) {
      // A straight course through the center misses every Pilot race gate.
      if (k === "gate" && this.requiredGates && Math.abs(a) < 10) {
        a = (a === 0 ? -Math.sign(b) || 1 : Math.sign(a)) * 10;
      }
      const s = this.add(
        k,
        a,
        b,
        165,
        k === "gate" ? 7 : k === "prison" || k === "furnace" ? 5 : 2.5,
      );
      if (k === "prison") s.armor = 1;
      if (k === "furnace") s.armor = 2;
    } else if (k === "mines" || k === "rock") {
      for (let i = 0; i < a; i++)
        this.add(
          k,
          ((i + this.random() * 0.6 + 0.2) / a - 0.5) * 56,
          this.random() * 24 - 12,
          210 + this.random() * 45,
          k === "rock" ? 3.4 + this.random() * 3 : 2.3,
        );
    } else if (k === "wall" || k === "spin") {
      const s = this.add(k, 0, k === "spin" ? 0 : (a - 1) * 9, 188, 3.7);
      s.phase = a;
      this.signal("danger");
    } else if (bossNames[k]) {
      this.boss = k;
      this.pattern = 5;
      this.wave = 0;
      if (k === "duel") {
        for (let i = 0; i < 3; i++) {
          const s = this.add(i === 1 ? "duel" : "mirror", 0, 0, 138, 4);
          s.phase = i * 2.094;
          s.boss = true;
        }
      } else {
        const core = this.add("hub", 0, 0, 195, 7);
        core.boss = true;
        core.armor = 3;
        core.hp = core.max = this.coreHP;
        const n = k === "heart" ? 6 : k === "crown" || k === "drill" ? 4 : 3;
        for (let i = 0; i < n; i++) {
          const s = this.add("gun", 0, 0, 190, 4);
          s.boss = true;
          s.hp = s.max = this.gunHP;
          s.phase = (i * 6.283) / n;
          s.armor =
            k === "drill"
              ? 1
              : k === "crown" && i % 2 === 0
                ? 2
                : k === "heart"
                  ? [2, 1, 0][i % 3]
                  : 0;
          s.attack = 2 + i * 0.95;
        }
      }
    } else {
      for (let i = 0; i < a; i++) {
        const x = ((i + 0.5) / a - 0.5) * 61 + this.random() * 4 - 2;
        const s = this.add(
          k,
          x,
          this.random() * 21 - 10,
          150 + this.random() * 28,
          k === "torpedo"
            ? 2.3
            : k === "bomber"
              ? 4.6
              : k === "fang"
                ? 3.6
                : 2.8,
        );
        s.y = s.y0 + (this.random() - 0.5) * 65;
        s.x *= 1.55;
        if (k === "bomber") s.attack = 4 + i * 1.3;
      }
    }
  }
  damage(amount: number, reason: string) {
    if (this.roll > 0 || this.sinceHit < 0.32 || this.hull <= 0) return;
    this.signal("hurt");
    this.sinceHit = 0;
    this.flash = 1;
    const left = this.shield - amount * (this.easy ? 0.48 : 1);
    if (left < 0) {
      this.hull = Math.max(0, this.hull + left);
      if (this.shield > 0) this.signal("shield");
    }
    this.shield = Math.max(0, left);
    if (!this.hull) {
      if (this.mod(4, 1) && !this.lastChance) {
        this.lastChance = true;
        this.hull = 35;
        this.note("LAST LIGHT  /  HULL RESTORED");
      } else this.reason = reason;
    }
  }
  shoot(s: Ship, spread = 0) {
    const duration = 1.72 - 0.09 * this.c + (this.easy ? 0.35 : 0);
    this.shots.push({
      x: s.x,
      y: s.y,
      z: s.z,
      vx: (this.x + this.vx * 0.16 + spread - s.x) / duration,
      vy: (this.y + this.vy * 0.16 - s.y) / duration,
      vz: -s.z / duration,
      damage: s.boss ? 21 : 16,
    });
    this.signal("charge", s);
  }
  hit(s: Ship, n: number) {
    if (s.dead || salvage(s) || obstacle(s) || s.lit < 0) return;
    if (s.armor) {
      if (s.hit <= 0) this.signal("break", s);
      s.hit = 0.2;
      return;
    }
    s.hp -= n;
    s.hit = 0.095;
    if (n < 20) this.signal("spark", s);
    if (s.hp > 0) return;
    s.dead = true;
    this.signal("burst", s);
    if (s.type === "mirror") {
      this.note("DECOY");
      return;
    }
    this.save.kills++;
    this.charge(4);
    if (this.mod(3, 0)) this.shield = Math.min(50, this.shield + 6);
    if (s.type === "prison") this.add("box", s.x, s.y, s.z, 2.5);
    if (s.type === "hub" || s.type === "duel") {
      this.bossDead = true;
      this.shots = [];
      for (const e of this.actors) {
        if (!salvage(e)) {
          e.dead = true;
          this.signal("burst", e);
        }
      }
      for (let i = 0; i < 12; i++)
        this.signal("burst", {
          x: s.x + this.random() * 36 - 18,
          y: s.y + this.random() * 24 - 12,
          z: s.z - 10,
        });
      this.note("SIGNAL LOST  /  " + bossNames[this.boss!]);
    }
  }
  collect(s: Ship) {
    if (s.armor === 1) {
      s.armor = 0;
      this.signal("break", s);
      this.note("ARMOR REMOVED");
      s.tow = 0;
      return;
    }
    s.dead = true;
    this.signal("pickup", s);
    if (s.type === "pod") {
      this.save.crew.push(this.c);
      this.charge(30);
      const [v, name, , line] = survivors[this.c];
      this.radio([v, line]);
      this.note("CREW ABOARD  /  " + name);
    } else if (s.type === "ammo") {
      this.fuel = true;
      this.missileCD = 0;
      this.note("FUEL LOADED  /  TARGET RED ARMOR");
    } else {
      this.note("CARGO RECOVERED");
      this.shield = 50;
    }
  }
  get clock() {
    return this.leg.mode === "race" ? this.dist / 50 : this.t;
  }
  get progress() {
    return clamp(this.clock / (this.leg.seconds || 1), 0, 1);
  }
  get visibleEnemies() {
    return this.actors.filter((s) => targetable(s) && !towable(s) && !s.armor);
  }
  get needsFuel() {
    return this.actors.some((s) => s.armor === 2 && !s.dead);
  }
  get missionTarget() {
    return this.actors.find((s) => s.armor === 2);
  }
  get goal() {
    return this.leg.mode === "race" ? Math.max(0, 2400 - this.dist) : 0;
  }
  raceGates = 0;
  get requiredGates() {
    return !this.easy && this.leg.mode === "race" ? (this.c === 5 ? 3 : 2) : 0;
  }
  get order() {
    return this.requiredGates
      ? "Boost 2.4 km through " + this.requiredGates + " blue gates"
      : this.leg.order;
  }
  get timeLeft() {
    return (this.easy ? 54 : 40) - this.t;
  }
  launch() {
    if (this.missileCD > 0) return;
    const locks = this.locks.filter((s) => !s.dead && s.lit >= 0);
    if (this.fuel) {
      const s = locks.find((e) => e.armor === 2) ?? this.missionTarget;
      if (!s) {
        this.note("WAIT FOR RED ARMOR");
        return;
      }
      this.missiles.push({
        x: this.x,
        y: this.y,
        z: 0,
        target: s,
        damage: 999,
        age: 0,
      });
      this.fuel = false;
    } else {
      if (!locks.length) return;
      for (let i = 0; i < this.tubes; i++) {
        const s = locks[i % locks.length];
        this.missiles.push({
          x: this.x + ((i % 2) * 2 - 1) * (3 + i * 0.32),
          y: this.y + Math.floor(i * 0.5) * 1.1,
          z: -1,
          target: s,
          damage: 36,
          age: -i * 0.054,
        });
      }
      this.missileCD = this.reload;
    }
    this.signal("salvo");
  }

  charge(n: number) {
    if (this.echo <= 0) this.save.charge = Math.min(100, this.save.charge + n);
  }
  inRange(s: Ship) {
    return (
      s.type !== "pod" ||
      this.easy ||
      Math.hypot(s.x - this.x, s.y - this.y) < 13
    );
  }
  // The echoes are copies of Needle. Each independently covers one target.
  wingman(side: number) {
    return {
      x: this.x + side * (9 + Math.sin(this.t * 2) * 1.5),
      y: this.y + 3 + Math.cos(this.t * 2 + side),
      z: 13 + Math.sin(this.t + side) * 4,
    };
  }
  echoes(dt: number, i: Input) {
    if (i.echo && this.save.charge === 100) {
      this.save.charge = 0;
      this.echo = 8;
      this.signal("echo");
      this.shield = 50;
      this.note("ECHO LINK   /   TWO WINGMATES");
    }
    this.echo -= dt;
    this.echoCD -= dt;
    if (this.echo > 0 && this.echoCD <= 0) {
      this.echoCD = 0.23;
      const targets = this.visibleEnemies.sort((a, b) => a.z - b.z);
      for (const side of [-1, 1]) {
        const s = targets[side < 0 ? 0 : targets.length - 1];
        if (s && !s.dead) {
          this.hit(s, 11);
          this.signal("bolt", this.wingman(side), s);
        }
      }
    }
  }
  controls(dt: number, i: Input) {
    this.echoes(dt, i);
    this.rollCD -= dt;
    this.fireCD -= dt;
    this.pingCD -= dt;
    this.pulse -= dt;
    this.roll -= dt;
    this.missileCD -= dt;
    this.vent -= dt;
    this.sinceHit += dt;
    this.flash = Math.max(0, this.flash - dt * 2);
    if (this.sinceHit > 3.8)
      this.shield = Math.min(50, this.shield + dt * (this.easy ? 13 : 7));
    if (i.roll && this.rollCD <= 0) {
      this.roll = 0.56;
      this.rollCD = this.rollTime;
      this.side = i.x ? Math.sign(i.x) : this.x > 0 ? -1 : 1;
      this.signal("zip");
    }
    if (i.ping && this.pingCD <= 0) {
      this.pingCD = this.has(3) ? 4 : 6;
      this.pulse = 1.15;
      this.signal("scan");
      for (const e of this.actors) {
        if (e.lit !== 0) e.lit = this.has(3) ? 5.5 : 4;
      }
    }
    const active =
      i.boost && this.energy > 0 && (this.boost || this.energy > 8);
    if (active && !this.boost) this.signal("boost");
    this.boost = active;
    this.energy = clamp(
      this.energy + dt * (active ? (this.mod(3, 1) ? -10 : -19) : 10),
      0,
      100,
    );
    this.speed = approach(this.speed, active ? 83 : 42, dt * 5);
    this.dist += this.speed * dt;
    const len = Math.max(1, Math.hypot(i.x, i.y));
    this.vx = approach(this.vx, (i.x * 32) / len, dt * 10);
    this.vy = approach(this.vy, (i.y * 28) / len, dt * 10);
    this.x = clamp(
      this.x + (this.vx + (this.roll > 0.22 ? this.side * 23 : 0)) * dt,
      -24,
      24,
    );
    this.y = clamp(this.y + this.vy * dt, -12, 12);
    const s = i.target && targetable(i.target) ? i.target : undefined;
    this.towID = 0;
    if (
      i.tow &&
      s &&
      towable(s) &&
      this.inRange(s) &&
      !(this.fuel && s.type === "ammo")
    ) {
      if (!s.tow) this.signal("tow", s);
      this.towID = s.id;
      s.tow += dt * (this.has(0) ? 1.5 : 1) * (this.easy ? 1.35 : 1);
      if (s.tow >= 1.12) this.collect(s);
    }
    if (i.fire && this.vent <= 0 && (!this.towID || s?.armor === 0)) {
      if (this.fireCD <= 0) {
        this.fireCD = 0.098;
        this.signal(
          "bolt",
          { x: this.x + (this.over++ % 2 ? 1.55 : -1.55), y: this.y, z: 1 },
          s ? { x: s.x, y: s.y, z: s.z } : i.aim || { x: 0, y: 0, z: 130 },
        );
        if (s)
          this.hit(
            s,
            8 *
              (i.assisted && !this.easy ? 0.65 : 1) *
              (this.mod(0, 0) ? 1.35 : 1) *
              (this.has(4) ? 1.25 : 1) *
              (this.easy ? 1.3 : 1),
          );
        this.heat += 2.48;
        if (this.heat >= 100) {
          this.signal("vent");
          this.vent = this.mod(0, 1) ? 0.65 : 1.35;
        }
      }
    } else
      this.heat = Math.max(
        0,
        this.heat - dt * (this.vent > 0 ? 85 : 37) * (this.mod(0, 1) ? 2 : 1),
      );
    if (i.paint && this.missileCD <= 0) {
      this.painting = true;
      this.locks = this.locks.filter((e) => !e.dead && e.lit >= 0);
      if (
        s &&
        !this.locks.includes(s) &&
        this.locks.length < this.tubes &&
        !salvage(s) &&
        (!s.armor || (s.armor === 2 && this.fuel))
      ) {
        this.locks.push(s);
        this.signal("lock", s);
      }
    } else if (this.painting) {
      this.launch();
      this.locks = [];
      this.painting = false;
    }
    if (this.has(5)) {
      this.assist -= dt;
      const e = this.visibleEnemies[0];
      if (e && this.assist < 0) {
        this.assist = 0.35;
        this.hit(e, 6);
        this.signal("bolt", { x: this.x, y: this.y + 1, z: 0 }, e);
      }
    }
  }
  updateBoss(dt: number) {
    if (!this.boss || this.bossDead) return;
    this.pattern -= dt;
    if (this.pattern > 0) return;
    const i = this.wave++,
      k = this.boss;
    if (k === "anchor") this.spawn("torpedo", 2 + (i % 2));
    else if (k === "bell") this.spawn(i % 2 ? "mines" : "wing", i % 2 ? 5 : 2);
    else if (k === "drill") this.spawn("spin", i);
    else if (k === "duel") this.spawn("wall", i % 3);
    else
      this.spawn(
        (["wall", "spin", "mines", "wing"] as Kind[])[i % 4],
        [i % 3, i, 6, 2][i % 4],
      );
    if (i % 3 === 2)
      this.spawn("gate", this.random() * 30 - 15, this.random() * 14 - 7);
    this.pattern = k === "bell" ? 10 : k === "anchor" ? 7 : 6;
  }
  updateActor(s: Ship, dt: number) {
    const k = s.type,
      t = (s.age += dt),
      a = s.phase;
    s.hit -= dt;
    if (s.lit > 0) {
      s.lit -= dt;
      if (s.lit <= 0) s.lit = -1;
    }
    if (obstacle(s) || k === "mines") {
      s.z -= this.speed * dt;
      if (k === "spin") s.phase += dt * 0.83;
      if (s.z <= 0 && s.z > -dt * this.speed) {
        const d = Math.hypot(s.x - this.x, s.y - this.y);
        if (k === "gate" && d < s.r + 1) {
          this.energy = 100;
          this.shield = Math.min(50, this.shield + 24);
          if (this.has(2)) this.hull = Math.min(this.maxHull, this.hull + 15);
          this.save.rings++;
          if (this.leg.mode === "race") this.raceGates++;
          this.charge(25);
          this.signal("ring", s);
          s.dead = true;
        } else if (k !== "gate") {
          const inside =
            k === "spin"
              ? Math.abs(Math.cos(a) * this.y - Math.sin(a) * this.x) < s.r
              : k === "wall"
                ? Math.abs(this.y - s.y) < s.r + 1
                : d < s.r + 1.3;
          if (inside) {
            if (
              (k === "rock" || k === "mines") &&
              (this.boost || this.roll > 0)
            ) {
              this.signal("burst", s);
              this.energy = Math.min(100, this.energy + 9);
            } else
              this.damage(
                k === "mines" ? 22 : 30,
                k === "wall" || k === "spin"
                  ? "Roll through the beam as it reaches the ship."
                  : "Boost through ice and mines or steer away.",
              );
            s.dead = true;
          }
        }
      }
      if (s.z < -25) s.dead = true;
      return;
    }
    if (s.boss) {
      if (k === "duel" || k === "mirror") {
        s.x = Math.sin(t * 0.87 + a) * 23;
        s.y = Math.sin(t * 1.14 + a) * 10;
        s.z = 55 + Math.cos(t + a) * 12 + Math.max(0, 105 - t * 43);
      } else {
        const gun = k === "gun";
        s.x = Math.sin(t * 0.5) * 8 + (gun ? Math.cos(a + t * 0.29) * 18 : 0);
        s.y = Math.sin(t * 0.72) * 3 + (gun ? Math.sin(a + t * 0.29) * 13 : 0);
        s.z =
          (gun ? 78 : 84) + Math.cos(t * 0.63) * 8 + Math.max(0, 105 - t * 34);
        if (
          !gun &&
          s.armor &&
          !this.actors.some((e) => e.type === "gun" && !e.dead)
        ) {
          s.armor = 0;
          s.attack = 1;
          this.note("CORE EXPOSED");
          this.signal("shield", s);
        }
      }
    } else if (k === "torpedo") {
      s.z -= dt * 26;
      s.x = approach(s.x, -14 + ((s.x0 + 14) * s.z) / 160, dt * 4);
      s.y = approach(s.y, -6 + ((s.y0 + 6) * s.z) / 160, dt * 4);
      if (s.z <= 0) {
        s.dead = true;
        this.ark = Math.max(0, this.ark - (this.easy ? 10 : 20));
        this.signal("burst", s);
        this.note("CONVOY HIT");
      }
      return;
    } else {
      const dest =
        k === "pod"
          ? 44
          : k === "bomber"
            ? 75
            : k === "ammo"
              ? 51
              : k === "box"
                ? 46
                : 57 + Math.sin(a) * 12;
      s.z = approach(s.z, dest + Math.sin(t * 1.4 + a) * 5, dt * 1.6);
      const sweep =
        salvage(s) || k === "furnace"
          ? 1
          : k === "fang" || k === "shade"
            ? 13
            : 6;
      s.x = approach(
        s.x,
        s.x0 + Math.sin(t * (k === "shade" ? 1.5 : 0.87) + a) * sweep,
        dt * 3,
      );
      s.y = approach(s.y, s.y0 + Math.cos(t * 1.2 + a) * sweep * 0.54, dt * 3);
      if (k === "pod" && t > 18) {
        s.dead = true;
        this.note("CAPSULE OUT OF RANGE");
      }
      if (salvage(s)) return;
    }
    s.attack -= dt;
    if (s.attack <= 0) {
      if (k === "bomber") {
        const torp = this.add("torpedo", s.x, s.y, s.z - 3, 2.3);
        torp.x0 = s.x * 2;
        torp.y0 = s.y * 2;
      } else {
        this.shoot(s);
        if (k === "fang" || k === "duel" || (k === "hub" && !s.armor)) {
          this.shoot(s, 8);
          this.shoot(s, -8);
        }
      }
      s.attack =
        k === "bomber"
          ? 6
          : k === "hub" && !s.armor
            ? 1.35
            : k === "duel"
              ? 2.3
              : k === "mirror"
                ? 6
                : 3.4 + this.random() * 1.5;
    }
  }
  updateWeapons(dt: number) {
    this.missiles = this.missiles.filter((m) => {
      if ((m.age += dt) < 0) return true;
      const s = m.target;
      if (s.dead) return false;
      const d = Math.hypot(s.x - m.x, s.y - m.y, s.z - m.z);
      if (d < dt * 145 + 1) {
        if (m.damage > 900 && s.armor === 2) s.armor = 0;
        this.hit(s, m.damage);
        this.signal("break", s);
        return false;
      }
      m.x += ((s.x - m.x) * dt * 145) / d;
      m.y += ((s.y - m.y) * dt * 145) / d;
      m.z += ((s.z - m.z) * dt * 145) / d;
      return true;
    });
    this.shots = this.shots.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (this.roll > 0 && Math.hypot(d, p.z) < this.range) {
        this.signal("reflect", p);
        this.save.deflect++;
        this.charge(17);
        this.shield = Math.min(50, this.shield + 5);
        const s = this.visibleEnemies[0];
        if (s) {
          this.hit(s, 40);
          this.signal("bolt", p, s);
        }
        return false;
      }
      if (p.z <= 0) {
        if (d < 3.6)
          this.damage(
            p.damage,
            "Break their aim with a turn or roll to reflect incoming fire.",
          );
        return false;
      }
      return true;
    });
  }
  step(dt: number, i: Input) {
    if (this.status !== "live") return;
    this.fx.length = 0;
    this.t += dt;
    this.lineTime -= dt;
    this.toastTime -= dt;
    const l = this.leg;
    while (
      this.event < l.events.length &&
      l.events[this.event][0] <= this.clock
    ) {
      const [, k, a, b] = l.events[this.event++];
      if (typeof a === "string") this.radio([k as Voice, a]);
      else this.spawn(k as Kind, a, b);
    }
    this.controls(dt, i);
    this.updateBoss(dt);
    for (const s of this.actors) if (!s.dead) this.updateActor(s, dt);
    this.updateWeapons(dt);
    this.actors = this.actors.filter((s) => !s.dead);
    if (
      this.needsFuel &&
      !this.fuel &&
      !this.actors.some((s) => s.type === "ammo") &&
      !this.missiles.some((m) => m.damage > 900)
    ) {
      this.ammoCD += dt;
      if (this.ammoCD > 2.4) {
        this.spawn("ammo", this.random() * 20 - 10, this.random() * 14 - 7);
        this.ammoCD = 0;
      }
    }
    if (!this.ark)
      this.reason =
        "The convoy was lost. Prioritize torpedoes and the bombers launching them.";
    if (l.mode === "race" && this.timeLeft < 0 && this.goal > 0)
      this.reason =
        "The wave caught you. Hold boost and fly through blue gates to refill.";
    if (!this.reason && this.goal === 0 && this.raceGates < this.requiredGates)
      this.reason =
        "You cleared " +
        this.raceGates +
        " of " +
        this.requiredGates +
        " required gates. Steer through the blue rings to charge the engines.";
    if (this.reason) {
      this.status = "lost";
      return;
    }
    if (
      this.boss
        ? this.bossDead
        : this.progress >= 1 &&
          !this.actors.some(
            (s) => !obstacle(s) && !["mines", "pod", "ammo"].includes(s.type),
          )
    )
      this.status = "won";
  }
}
