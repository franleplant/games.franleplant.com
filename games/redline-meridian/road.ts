import { book, names, type Bandit, type Line } from "./story.ts";
import { fits, indexIn } from "../../src/checkpoint.ts";

export const clamp = (x: number, a: number, b: number) =>
  Math.max(a, Math.min(b, x));
export const approach = (value: number, dest: number, k: number) =>
  value + (dest - value) * clamp(k, 0, 1);
export const rng = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
export const upgrades = [
  ["Twin cannon", "Increase cannon damage by 18%."],
  ["Roll cage", "Add 25 points of armor to the Jackal."],
  ["Ram intake", "Increase boost recharge by 30% and top speed by 6 km/h."],
  ["Capacitor", "Increase pulse damage by 30 and repair the tanker by 6 more."],
];
export const costs = [5, 10, 16];
export const stage = (n: number) => book[Math.floor(n / 3)].legs[n % 3];
export const votes = (a: Save) => a.choices.filter((i) => i === 0).length;
export function fresh(story = false) {
  return {
    story,
    index: 0,
    choices: [] as number[],
    upgrades: [0, 0, 0, 0],
    tapes: [] as number[],
    money: 0,
    kills: 0,
    jumps: 0,
    bestChain: 0,
    time: 0,
    report: [] as Report[],
    ending: -1,
    phase: "intro" as "intro" | "drive" | "garage" | "choice" | "end",
  };
}
export type Save = ReturnType<typeof fresh>;
type Report = {
  money: number;
  time: number;
  kills: number;
  jumps: number;
  hp: number;
  chain: number;
};
const bounded = (n: number, max: number) =>
  Number.isInteger(n) && n >= 0 && n <= max;
export function valid(raw: unknown): raw is Save {
  if (!fits(raw, fresh())) return false;
  const d = raw as Save;
  return (
    bounded(d.index, 17) &&
    d.choices.length === Math.floor(d.index / 3) &&
    d.choices.every((n) => bounded(n, 1)) &&
    d.upgrades.length === 4 &&
    d.upgrades.every((n) => bounded(n, 3)) &&
    d.tapes.every((n) => bounded(n, 17)) &&
    bounded(d.money, 10000) &&
    ["intro", "drive", "garage", "choice", "end"].includes(d.phase) &&
    (d.phase === "end"
      ? d.index === 17 && bounded(d.ending, 2)
      : d.ending === -1) &&
    (d.phase !== "choice" || d.index % 3 === 2) &&
    d.report.length ===
      d.index + Number(!["intro", "drive"].includes(d.phase)) &&
    d.report.every((r) =>
      fits(r, { money: 0, time: 0, kills: 0, jumps: 0, hp: 0, chain: 0 }),
    )
  );
}
export function upgrade(d: Save, i: number) {
  if (!indexIn(i, d.upgrades)) return;
  const cost = costs[d.upgrades[i]];
  if (cost !== undefined && d.money >= cost && d.phase === "garage") {
    d.money -= cost;
    d.upgrades[i]++;
  }
}
export function depart(d: Save) {
  if (d.phase !== "garage") return;
  if (d.index % 3 === 2) d.phase = "choice";
  else {
    d.index++;
    d.phase = "drive";
  }
}
export function decide(d: Save, value: number) {
  if (d.phase !== "choice" || !bounded(value, 1)) return;
  if (d.index === 17) {
    d.ending = value;
    d.phase = "end";
  } else {
    if (d.index === 2 && value === 1) d.money += 8;
    d.choices.push(value);
    d.phase = "intro";
    d.index++;
  }
}
export function coalition(d: Save) {
  if (d.phase === "choice" && d.index === 17 && votes(d) >= 4) {
    d.ending = 2;
    d.phase = "end";
  }
}

// The road is a smooth ribbon in world space. Distances and collisions use
// longitudinal s and lateral x so there's no loss of precision on long stages.
export class Route {
  region: number;
  seed: number;
  amp: number;
  hill: number;
  constructor(index: number) {
    this.region = Math.floor(index / 3);
    this.seed = index * 5.42;
    this.amp = [18, 12, 17, 23, 26, 21][this.region];
    this.hill = [1.4, 0.3, 1.2, 1.7, 3.3, 2.1][this.region];
  }
  x(s: number) {
    const k = this.seed;
    return (
      this.amp *
      (Math.sin(s * 0.015 + k) +
        0.43 * Math.sin(s * 0.024 - k) +
        1.8 * Math.sin(s * 0.007 + k))
    );
  }
  y(s: number) {
    const k = this.seed;
    return (
      this.hill *
      (Math.cos(s * 0.022 - k) * 0.6 + 1.8 * Math.sin(s * 0.012 + k))
    );
  }
  slope(s: number) {
    return (this.x(s + 1) - this.x(s - 1)) * 0.5;
  }
  grade(s: number) {
    return (this.y(s + 1) - this.y(s - 1)) * 0.5;
  }
  bend(s: number) {
    return (this.slope(s + 8) - this.slope(s - 8)) / 16;
  }
}
export type Prop =
  | "arch"
  | "scrap"
  | "repair"
  | "ramp"
  | "mine"
  | "wall"
  | "tape"
  | "nitro";
type Obstacle = { kind: Prop; x: number; s: number; hit: boolean };
function populate(index: number, length: number, links: boolean) {
  const roll = rng(745 + index * 7);
  const list: Obstacle[] = [];
  function spawn(kind: Prop, x: number, s: number) {
    list.push({ kind, x, s, hit: false });
  }
  const lane = () => (Math.floor(roll() * 3) - 1) * 6;
  const gap = links ? 219 : 152;
  let count = 0;
  for (let s = 135; s < length - 40; s += gap) {
    let x = lane();
    if (index === 0) x = [0, 6, 0, -6, 0, 6, 0][count] ?? 0;
    if (links) {
      x = ((count + Math.floor(index / 3)) % 2 === 0 ? 1 : -1) * 6;
      if (count % 4 === 2) x = 0;
      spawn("arch", x, s);
      if (count % 3 === 1) spawn("repair", x, s + 28);
      else spawn("scrap", x, s + 28);
      if (count % 2 === 1) spawn("mine", x === 6 ? -6 : 6, s + 66);
      if (count === 2) spawn("tape", -6, s + 90);
      if (count === 4) spawn("ramp", x, s + 67);
    } else if (count === 3) {
      spawn("tape", x || 6, s);
      spawn("repair", x === 6 ? 0 : -6, s + 40);
    } else if (count % 4 === 2) {
      spawn("ramp", x, s);
      spawn("wall", x, s + 30);
      spawn("scrap", x, s + 46);
      if (index > 1) spawn("nitro", x === 6 ? 0 : 6, s + 28);
    } else {
      for (let i = 0; i < 3; i++)
        spawn(
          count === 5 && i === 2
            ? "repair"
            : count === 7 && i === 1
              ? "nitro"
              : "scrap",
          x,
          s + i * 16,
        );
      if (index > 0 || count > 3) {
        const trap = x === 0 ? (roll() < 0.5 ? -6 : 6) : 0;
        spawn(roll() > 0.5 ? "mine" : "wall", trap, s + 12);
        if (index > 5 && roll() < 0.45) spawn("wall", -x - trap, s + 12);
      }
    }
    count++;
  }
  return list;
}
export const idle = () => ({
  turn: 0,
  throttle: false,
  brake: false,
  boost: false,
  fire: false,
  pulse: false,
});
export type Input = ReturnType<typeof idle>;
export type Spot = { x: number; s: number; y: number };
export type Rival = Spot & {
  type: Bandit;
  id: number;
  hp: number;
  max: number;
  age: number;
  lane: number;
  fire: number;
  aim: number;
  stun: number;
  hit: number;
  boss: boolean;
  ram: number;
  burst: number;
  side: number;
};
export type FX =
  | "gun"
  | "hit"
  | "shock"
  | "fuel"
  | "boost"
  | "jump"
  | "land"
  | "boom"
  | "shot"
  | "heal"
  | "radio"
  | "tape"
  | "warn"
  | "gate"
  | "slip";
type Event = Spot & { action: FX };
const cars: Record<string, Bandit> = {
  B: "buggy",
  M: "miner",
  R: "sheriff",
  T: "torch",
};
const armor: Record<Bandit, number> = {
  buggy: 38,
  miner: 53,
  sheriff: 66,
  torch: 119,
  bailiff: 405,
  crawler: 540,
  kite: 560,
  marshal: 840,
};
export const sizes: Record<Prop, number> = {
  arch: 3.9,
  scrap: 2.4,
  repair: 2.6,
  nitro: 2.6,
  ramp: 3,
  wall: 2.65,
  mine: 1.95,
  tape: 2.65,
};
const sampleRival: Rival = {
  type: "buggy",
  id: 0,
  hp: 0,
  max: 0,
  x: 0,
  y: 0,
  s: 0,
  lane: 0,
  age: 0,
  fire: 0,
  aim: 0,
  stun: 0,
  hit: 0,
  boss: false,
  ram: 0,
  burst: 0,
  side: 0,
};
export class Road {
  save: Save;
  route: Route;
  length: number;
  limit: number;
  hp: number;
  max: number;
  tank: number;
  tankMax: number;
  x = 0;
  s = 0;
  y = 0;
  vx = 0;
  vy = 0;
  speed = 26;
  heat = 0;
  jam = 0;
  round = 0;
  nitro = 85;
  charge = 75;
  pulse = 0;
  drift = 0;
  boosted = false;
  airBoost = 0;
  sliding = false;
  t = 0;
  kills = 0;
  links = 0;
  loot = 0;
  jumps = 0;
  chain = 0;
  chainAge = 0;
  best = 0;
  wave = 0;
  comms = 0;
  enemyId = 0;
  bossDown = false;
  tape = false;
  repair = false;
  actors: Rival[] = [];
  props: Obstacle[] = [];
  events: Event[] = [];
  hurt = 0;
  tankHurt = 0;
  shake = 0;
  edge = 0;
  msg = "";
  msgAge = 0;
  lineAge = 0;
  speaker: Line[0] = "sol";
  line = "";
  result: "live" | "won" | "lost" = "live";
  reason = "";
  constructor(save: Save) {
    this.save = save;
    this.route = new Route(save.index);
    this.length =
      this.leg.length - (save.index === 12 && save.choices[3] === 1 ? 340 : 0);
    this.limit =
      (this.leg.target ?? 0) +
      (save.story ? 5 : 0) +
      (save.index === 3 && save.choices[0] === 1 ? 6 : 0);
    this.max = this.hp =
      (save.story ? 190 : 125) +
      save.upgrades[1] * 25 +
      (save.choices[2] === 1 ? 50 : 0);
    this.tankMax = this.tank =
      (save.story ? 174 : 112) + (save.choices[2] === 0 ? 50 : 0);
    this.props = populate(save.index, this.length, this.leg.job === "link");
  }
  get leg() {
    return stage(this.save.index);
  }
  get goal() {
    return Math.max(1, (this.leg.target ?? 0) - (this.save.story ? 1 : 0));
  }
  get escort() {
    return this.leg.job === "guard";
  }
  get truck() {
    return { x: 4 * Math.sin(this.s * 0.006 + 1), s: this.s + 45, y: 0 };
  }
  get boss() {
    return this.actors.find((a) => a.boss);
  }
  get tapeSignal() {
    const tape = this.props.find(
      (p) => p.kind === "tape" && !p.hit && p.s > this.s,
    );
    if (!tape) return;
    const offset = tape.x - this.x;
    return {
      progress: tape.s / this.length,
      distance: Math.ceil(tape.s - this.s),
      aligned: Math.abs(offset) < sizes.tape,
      direction: offset < 0 ? "LEFT" : "RIGHT",
    };
  }
  get objective() {
    const left = Math.max(0, Math.ceil(this.length - this.s));
    switch (this.leg.job) {
      case "guard":
        return "Protect Saint Agnes";
      case "race":
        return "Beat the clock";
      case "link":
        return "Relay arches  " + this.links + " / " + this.goal;
      case "hunt":
        return "Patrols down  " + this.kills + " / " + this.goal;
      case "run":
        return "Reach the tanker";
      case "boss":
        return this.bossDown
          ? "Reach the exit"
          : !left
            ? "Finish the fight"
            : "Stop " + names[this.leg.boss!];
    }
  }
  get target() {
    let target: Rival | undefined,
      closest = Infinity;
    for (const a of this.actors) {
      const d = a.s - this.s;
      if (d > 92 || d < 0 || a.hp <= 0) continue;
      const rank =
        d +
        Math.abs(a.x - this.x) * 4 -
        (a.type === "torch" ? 15 : 0) +
        (this.shield(a) ? 42 : 0);
      if (rank < closest) {
        target = a;
        closest = rank;
      }
    }
    return target;
  }
  shield(a: Rival) {
    if (a.stun > 0) return false;
    if (a.type === "kite") return a.y > 4;
    return (
      (a.type === "crawler" || (a.type === "marshal" && a.hp > a.max * 0.32)) &&
      Math.abs(this.x - a.x) < 4.2
    );
  }
  effect(action: FX, at: Spot = this) {
    this.events.push({ action, x: at.x, y: at.y, s: at.s });
  }
  message(text: string, age = 1.25) {
    this.msg = text;
    this.msgAge = age;
  }
  say([voice, text]: Line) {
    this.speaker = voice;
    this.line = text;
    this.lineAge = 4.35;
    this.effect("radio");
  }
  hurtCar(damage: number, tank = false) {
    const n = damage * (this.save.story ? 0.65 : 1);
    if (tank) {
      this.tank = Math.max(0, this.tank - n);
      this.tankHurt = 0.7;
      this.effect("hit", this.truck);
    } else {
      if (this.hurt > 0.35 || this.pulse > 0.38) return;
      this.hp = Math.max(0, this.hp - n);
      this.hurt = 0.62;
      this.shake = 0.42;
      this.chainAge = 0;
      this.effect("hit");
    }
  }
  hit(a: Rival, damage: number) {
    if (a.hp <= 0) return;
    a.hp = Math.max(0, a.hp - damage);
    a.hit = 0.095;
    if (!a.hp) {
      this.effect("boom", a);
      this.kills++;
      if (a.type === "kite")
        this.say(["inez", "Pilot’s out. I see his chute."]);
      if (a.boss) this.bossDown = true;
      this.charge = Math.min(100, this.charge + 10);
      this.nitro = Math.min(100, this.nitro + 12);
      this.combo();
      this.message(
        a.boss
          ? names[a.type] + " down"
          : this.chain > 1
            ? "Wreck ×" + this.chain
            : "Wreck  +12 nitro",
      );
    }
  }
  combo() {
    this.chain = this.chainAge > 0 ? this.chain + 1 : 1;
    this.chainAge = 3.8;
    this.best = Math.max(this.chain, this.best);
  }
  spawn(type: Bandit, lane: number, boss: boolean) {
    const id = ++this.enemyId;
    this.actors.push({
      ...sampleRival,
      type,
      id,
      s: this.s + (boss ? 104 : 93) + Math.abs(lane),
      x: lane,
      y: type === "kite" ? 5 : 0,
      lane,
      side: lane ? Math.sign(lane) : id % 2 ? 1 : -1,
      boss,
      hp: armor[type],
      max: armor[type],
      fire: boss ? 4 : type === "torch" ? 3.35 : 3.1 + (id % 3) * 0.46,
    });
  }
  pilot(dt: number, i: Input) {
    const choices = this.save.choices,
      level = this.save.upgrades[2];
    this.pulse = Math.max(0, this.pulse - dt);
    this.airBoost = Math.max(0, this.airBoost - dt);
    const onRoad = Math.abs(this.x) < 10.35;
    const flying = this.y > 0;
    const boost =
      this.airBoost > 0 ||
      (!i.brake && i.boost && this.nitro >= (this.boosted ? 0.1 : 9));
    if (boost && !this.boosted) this.effect("boost");
    this.boosted = boost;
    this.nitro = clamp(
      this.nitro +
        dt *
          (boost
            ? this.airBoost > 0
              ? 0
              : -29
            : (7 + 2.1 * level) * (choices[4] === 1 ? 1.75 : 1)),
      0,
      100,
    );
    const speed = boost ? 68 : i.brake ? 24 : i.throttle ? 52 : 41;
    this.speed = approach(
      this.speed,
      (onRoad || flying ? 1 : 0.62) * (speed + level * 1.67),
      dt * (boost ? 4 : 2.3),
    );
    const curve = this.route.bend(this.s),
      ice = this.route.region === 4;
    const slide = i.brake && Math.abs(i.turn) > 0.22 && !flying;
    if (slide && !this.sliding) this.effect("slip");
    this.sliding = slide;
    if (slide) {
      this.drift += dt;
      this.nitro = Math.min(100, this.nitro + dt * 19);
    } else if (!flying) {
      if (this.drift > 0.35) {
        this.airBoost = Math.max(this.airBoost, Math.min(0.95, this.drift));
        this.message("Drift turbo");
      }
      this.drift = 0;
    }
    this.charge = Math.min(
      100,
      this.charge +
        dt *
          ((choices[0] === 0 ? 12 : 7.7) +
            (slide ? 27 : Math.abs(i.turn) * 3) * (choices[3] === 1 ? 2 : 1)),
    );
    const steer = slide ? 13 : boost ? 14 : 12;
    const force =
      (this.save.story ? 0.035 : 0.095) * this.speed * this.speed * curve;
    this.vx = approach(
      this.vx,
      i.turn * steer - force,
      dt * (flying ? 2.5 : slide ? 4.1 : ice ? 5.6 : 9),
    );
    this.x += this.vx * dt;
    if (Math.abs(this.x) > 11.6) {
      this.x = 11.6 * Math.sign(this.x);
      this.vx *= -0.35;
      if (this.edge <= 0 && !flying) {
        this.hurtCar(6);
        this.edge = 1.6;
        this.speed *= 0.78;
        this.message("Guardrail");
      }
    }
    this.s += this.speed * dt;
    if (flying) {
      this.vy -= 27 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = this.vy = 0;
        this.effect("land");
        this.shake = 0.23;
        this.airBoost = 1.15;
        this.message("Landing turbo");
        this.combo();
      }
    }
  }
  collect(p: Obstacle) {
    p.hit = true;
    const airborne = this.y > 1;
    switch (p.kind) {
      case "arch":
        this.effect("gate");
        this.links++;
        this.combo();
        this.message("Linked  " + this.links + " / " + this.goal);
        break;
      case "scrap":
        this.effect("fuel");
        this.loot++;
        this.nitro = Math.min(100, this.nitro + 7);
        this.combo();
        break;
      case "repair":
        this.hp = Math.min(this.max, this.hp + 36);
        this.effect("heal");
        this.message("Field repair");
        break;
      case "ramp":
        if (this.y <= 0) {
          this.y = 0.12;
          this.vy = 14.2;
          this.jumps++;
          this.effect("jump");
          this.nitro = Math.min(100, this.nitro + 28);
        }
        break;
      case "tape":
        this.effect("tape");
        this.tape = true;
        this.message("Archive recovered", 1.8);
        break;
      case "nitro":
        this.effect("boost");
        this.nitro = 100;
        this.airBoost = 0.85;
        this.message("Full bottle");
        break;
      case "wall":
      case "mine":
        if (airborne) break;
        this.effect("boom", p.kind === "mine" ? { ...p, y: 0 } : this);
        if (this.boosted || this.pulse > 0) {
          this.message("Breakthrough");
          this.combo();
        } else {
          this.hurtCar(p.kind === "mine" ? 21 : 14);
          this.speed *= 0.55;
        }
    }
  }
  weapons(dt: number, i: Input) {
    this.round -= dt;
    this.jam = Math.max(0, this.jam - dt);
    if (i.pulse && this.charge >= 100) {
      this.charge = 0;
      this.pulse = 0.72;
      this.effect("shock");
      this.tank = Math.min(
        this.tankMax,
        this.tank + 10 + 6 * this.save.upgrades[3],
      );
      for (const a of this.actors) {
        if (a.s - this.s > 100) continue;
        a.fire = 4.95;
        a.stun = 3;
        a.burst = 0;
        this.hit(a, 54 + 30 * this.save.upgrades[3]);
      }
      for (const p of this.props)
        if (Math.abs(p.s - this.s) < 100 && p.kind === "mine") p.hit = true;
      this.message(
        this.escort ? "Pulse  •  Tank patched" : "Pulse  •  Weapons stunned",
      );
    }
    const target = this.target;
    if (i.fire && target && this.jam <= 0) {
      if (this.round <= 0) {
        this.round = 0.105;
        this.heat += 4.35;
        if (this.heat >= 100) {
          this.heat = 100;
          this.jam = 1.65;
          this.message("Cooling guns");
        }
        this.effect("gun", target);
        const spread = Math.abs(target.x - this.x);
        const centered = spread < 3.6;
        const focus =
          target.type === "torch"
            ? this.save.story
              ? 0.32
              : 0.16
            : this.save.story
              ? 0.61
              : 0.26;
        const dmg =
          (5.6 + this.save.upgrades[0]) *
          (this.save.choices[1] === 1 ? 1.22 : 1) *
          (this.save.story ? 1.24 : 1);
        this.hit(
          target,
          dmg *
            (this.shield(target)
              ? 0.21
              : centered
                ? 1.22
                : target.boss
                  ? 1.04
                  : focus),
        );
      }
    } else this.heat = Math.max(0, this.heat - dt * (this.jam > 0 ? 65 : 44));
  }
  advanceAI(dt: number, a: Rival) {
    const { type, boss } = a;
    const miner = type === "miner",
      torch = type === "torch",
      kite = type === "kite",
      marshal = type === "marshal";
    a.age += dt;
    a.stun = Math.max(0, a.stun - dt);
    a.hit = Math.max(0, a.hit - dt);
    a.ram = Math.max(0, a.ram - dt);
    const d = a.s - this.s;
    const lane = torch
      ? Math.sin(a.age * 0.68) + a.side * 6.3
      : boss
        ? Math.sin(a.age * (marshal ? 1.18 : 0.62)) * (marshal ? 7 : 4.7)
        : a.lane + Math.sin(a.age * 1.67) * 1.4;
    const offset = torch ? 36 : boss ? 29 : 18 + 4 * (a.id % 4);
    a.x = approach(a.x, clamp(lane, -9, 9), dt * 2.5);
    a.s +=
      dt *
      (this.speed +
        clamp((offset - d) * 1.35, -33, 20) -
        (this.boosted && !kite && !torch ? 28 : 0));
    if (!boss && a.age > (torch ? 11.3 : 9.2)) {
      a.s = this.s + 360;
      return;
    }
    if (a.s - this.s < 5.5 && !kite) {
      if (Math.abs(a.x - this.x) < 3.1 && a.ram === 0 && this.y < 2) {
        this.hit(a, this.boosted ? 125 : 38);
        if (!this.boosted) this.hurtCar(12);
        else this.message("Ram  •  125");
        a.ram = 1.2;
        this.shake = 0.23;
      }
      a.s = this.s + 6;
    }
    const before = a.fire;
    a.fire -= dt;
    if (kite)
      a.y = approach(a.y, a.stun > 0 || a.fire > 2.25 ? 2.35 : 6.5, dt * 4);
    if (a.stun > 0) return;
    if (before > 1.42 && a.fire <= 1.42) {
      a.aim = torch ? this.truck.x : miner ? a.x : this.x;
      this.effect("warn", a);
    }
    if (a.fire <= 0) {
      if (miner || type === "crawler") {
        for (const x of miner ? [a.x] : [a.x - 3.3, a.x + 3.3])
          this.props.push({ kind: "mine", s: a.s - 2, x, hit: false });
      }
      if (!miner) {
        this.effect("shot", a);
        if (torch) this.hurtCar(37, true);
        else if (this.y < 1.5 && Math.abs(a.aim - this.x) < (boss ? 3.4 : 2.6))
          this.hurtCar(boss ? 22 : 14);
      }
      if ((type === "sheriff" || marshal) && !a.burst) {
        a.burst = 1;
        a.fire = 0.68;
        a.aim = this.x;
      } else {
        a.burst = 0;
        a.fire = boss ? 3.45 : 3.6;
      }
    }
  }
  step(dt: number, i: Input) {
    this.events = [];
    if (this.result !== "live") return;
    this.t += dt;
    for (const key of [
      "msgAge",
      "lineAge",
      "hurt",
      "tankHurt",
      "shake",
      "edge",
      "chainAge",
    ] as const)
      this[key] = Math.max(0, this[key] - dt);
    const old = this.s;
    this.pilot(dt, i);
    const radio = this.leg.comms[this.comms];
    if (radio && this.s >= radio[0]) {
      this.say([radio[1], radio[2]]);
      this.comms++;
    }
    const wave = this.leg.waves[this.wave];
    if (wave && this.s >= wave[0]) {
      this.wave++;
      if (
        !(
          this.save.index === 16 &&
          this.save.choices[4] === 0 &&
          [2, 5].includes(this.wave)
        )
      ) {
        [...wave[1]].forEach((letter, j) => {
          const boss = letter === "X";
          this.spawn(
            boss ? this.leg.boss! : cars[letter],
            wave[1].length > 1
              ? j
                ? 5
                : -5
              : boss
                ? 0
                : ((this.wave % 3) - 1) * 5,
            boss,
          );
        });
      }
    }
    if (
      this.save.choices[1] === 0 &&
      !this.repair &&
      this.s > this.length / 2
    ) {
      this.hp = Math.min(this.max, this.hp + 33);
      this.repair = true;
      this.effect("heal");
      this.message("Survey crew  •  Repair");
    }
    for (const p of this.props) {
      if (
        !p.hit &&
        old <= p.s &&
        this.s >= p.s &&
        Math.abs(p.x - this.x) < sizes[p.kind]
      )
        this.collect(p);
    }
    this.weapons(dt, i);
    for (const a of this.actors) if (a.hp > 0) this.advanceAI(dt, a);
    this.actors = this.actors.filter((a) => a.hp > 0 && a.s - this.s < 330);
    this.props = this.props.filter((p) => !p.hit && p.s > this.s - 30);
    if (!this.hp) this.reason = "Jackal wrecked";
    else if (!this.tank) this.reason = "Saint Agnes lost";
    else if (this.leg.job === "race" && this.t > this.limit)
      this.reason = "Out of time";
    else if (this.s >= this.length) {
      if (this.leg.job === "link" && this.links < this.goal)
        this.reason = "Only " + this.links + " of " + this.goal + " relays";
      else if (this.leg.job === "hunt" && this.kills < this.goal)
        this.reason = "Only " + this.kills + " of " + this.goal + " patrols";
      else if (this.leg.job !== "boss" || this.bossDown) this.result = "won";
    }
    if (this.reason) this.result = "lost";
  }
  settle() {
    if (this.result !== "won" || this.save.phase !== "drive") return;
    const d = this.save;
    const money =
      this.loot + 3 + (d.choices[3] === 0 ? 4 : 0) + Math.floor(this.best / 5);
    d.money += money;
    d.kills += this.kills;
    d.jumps += this.jumps;
    d.time += this.t;
    d.bestChain = Math.max(d.bestChain, this.best);
    if (this.tape) d.tapes.push(d.index);
    d.report.push({
      money,
      kills: this.kills,
      jumps: this.jumps,
      hp: this.hp / this.max,
      chain: this.best,
      time: this.t,
    });
    d.phase = "garage";
  }
  snapshot() {
    const { save, route, events, ...data } = this;
    return data;
  }
}
export function recover(d: ReturnType<Road["snapshot"]>, save: Save) {
  if (save.phase !== "drive") return;
  const r = new Road(save);
  if (
    !fits(d, r.snapshot()) ||
    d.result !== "live" ||
    !bounded(d.wave, r.leg.waves.length) ||
    !bounded(d.comms, r.leg.comms.length) ||
    d.length !== r.length ||
    d.s < 0 ||
    d.s > 1e6 ||
    !d.actors.every(
      (a) => fits(a, sampleRival) && Object.hasOwn(armor, a.type),
    ) ||
    !d.props.every(
      (p) =>
        fits(p, { kind: "", s: 0, x: 0, hit: false }) &&
        Object.hasOwn(sizes, p.kind),
    ) ||
    !["ash", "sol", "kit", "inez"].includes(d.speaker)
  )
    return;
  for (const key of Object.keys(r.snapshot()))
    Object.assign(r, { [key]: d[key as keyof typeof d] });
  return r;
}
