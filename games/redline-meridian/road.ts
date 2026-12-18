import { book, names, pilotSafe, type Bandit, type Line } from "./story.ts";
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
export const tunes = [
  ["Road", "Full grip and balanced cooling."],
  ["Pursuit", "+20 km/h and harder rams. Guns heat faster."],
  ["Rescue", "Pulses restore both cars. Boost burns faster."],
] as const;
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
// Tune is optional so campaigns saved before the garage refits still load.
export type Save = ReturnType<typeof fresh> & { tune?: number };
type Report = {
  money: number;
  time: number;
  kills: number;
  jumps: number;
  hp: number;
  chain: number;
  counters?: number;
  rams?: number;
  shots?: number;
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
    (d.tune === undefined || bounded(d.tune, tunes.length - 1)) &&
    ["intro", "drive", "garage", "choice", "end"].includes(d.phase) &&
    (d.phase === "end"
      ? d.index === 17 && bounded(d.ending, 2)
      : d.ending === -1) &&
    (d.phase !== "choice" || d.index % 3 === 2) &&
    d.report.length ===
      d.index + Number(!["intro", "drive"].includes(d.phase)) &&
    d.report.every(
      (r) =>
        fits(r, { money: 0, time: 0, kills: 0, jumps: 0, hp: 0, chain: 0 }) &&
        [r.shots, r.counters, r.rams].every(
          (n) => n === undefined || bounded(n, 10000),
        ),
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
function populate(index: number, length: number) {
  const roll = rng(745 + index * 7);
  const list: Obstacle[] = [];
  function spawn(kind: Prop, x: number, s: number) {
    list.push({ kind, x, s, hit: false });
  }
  function trail(s: number, x: number, end = x) {
    for (let j = 0; j < 3; j++)
      spawn("scrap", x + ((end - x) * j) / 2, s + j * 20);
  }
  function jump(s: number, x: number, barricade = false) {
    spawn("ramp", x, s);
    if (barricade) {
      for (const lane of [-9.6, -4.8, 0, 4.8, 9.6]) spawn("wall", lane, s + 29);
    } else spawn("wall", x, s + 29);
    trail(s + 14, x);
  }
  // The opening escape teaches a safe line, a shortcut and a split decision.
  if (index === 0) {
    trail(125, -2, -5);
    jump(224, -5, true);
    spawn("nitro", 5.7, 185);
    trail(379, -4, 1);
    spawn("mine", -5, 433);
    spawn("repair", -6, 543);
    spawn("tape", 6, 552);
    spawn("wall", 0, 629);
    trail(650, 5);
    jump(815, 5, true);
    spawn("nitro", -6, 767);
    spawn("wall", 4.7, 997);
    spawn("mine", -0.3, 997);
    trail(996, -5);
    spawn("repair", 0, 1135);
  } else if (stage(index).job === "link") {
    // Each relay route is a separate slalom. The spacing leaves time to
    // cross all three lanes, even on the fastest Pursuit build.
    const paths: Record<number, number[]> = {
      4: [-6, 0, 6, -6, 0, 6, 0, -6],
      7: [5, 7, -3, -7, 0, 6, -6, 5, 0],
      10: [0, -7, 6, 0, -6, 6, -6, 0, 7],
      15: [-7, 7, 2, -6, 6, 0, 7, -7, 0, 6],
    };
    const path = paths[index];
    path.forEach((x, j) => {
      const s = 175 + ((length - 290) * j) / (path.length - 1);
      spawn("arch", x, s);
      trail(s + 21, x, x * 0.56);
      if (j % 3 === 1) spawn("repair", x, s - 37);
      if (j % 3 === 0) spawn("ramp", x, s + 48);
      if (j !== 2) spawn(j % 2 ? "wall" : "mine", x <= 0 ? 6 : -6, s + 41);
      if (j === 2) spawn("tape", path[3] || -6, s + 107);
    });
  } else {
    // Every letter is one authored stretch of road. Lowercase means left.
    // J ramp, B barricade, S slalom, N nitro fork, P parts, H repair, T tape.
    const layouts: Record<number, string> = {
      1: "pJShtPNbSp",
      2: "PsjThSpBn",
      3: "NjBSTnJbSjN",
      5: "sPHNtSbJpHs",
      6: "jSPbThJsNhp",
      8: "PJhtSnPhJS",
      9: "nBshTpjSpHsn",
      11: "jNBSntJbNsbJH",
      12: "PsHbTjPhsNjs",
      13: "hNjSpTbsJPhSN",
      14: "SnJtpSHjNsP",
      16: "PsbJthNsPjHbsn",
      17: "NjsPhTbnSjHp",
    };
    const layout = layouts[index];
    [...layout].forEach((ch, j) => {
      const x = ch === ch.toLowerCase() ? -6 : 6;
      const s =
        167 +
        ((length - 295) * j) / (layout.length - 1) +
        Math.floor(roll() * 32);
      switch (ch.toUpperCase()) {
        case "J":
          jump(s, x);
          spawn("mine", 0, s + 26);
          break;
        case "B":
          jump(s, x, true);
          spawn("nitro", -x, s - 41);
          break;
        case "S":
          trail(s, x, 0);
          spawn("wall", 0, s - 9);
          spawn("wall", -x, s);
          if (index > 4) spawn("mine", x, s + 72);
          break;
        case "N":
          spawn("nitro", x, s);
          trail(s, -x);
          spawn("mine", 0, s);
          break;
        case "H":
          spawn("repair", x, s);
          trail(s, -x);
          break;
        case "P":
          trail(s, 0, x);
          spawn("mine", -x, s + 34);
          break;
        case "T":
          spawn("tape", x, s);
          spawn("repair", -x, s);
          break;
      }
    });
  }
  return list.sort((a, b) => a.s - b.s);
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
  | "pierce"
  | "counter"
  | "ram"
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
type Event = Spot & { action: FX; wreck?: Bandit };
const cars: Record<string, Bandit> = {
  B: "buggy",
  M: "miner",
  R: "sheriff",
  T: "torch",
};
const armor: Record<Bandit, number> = {
  buggy: 82,
  miner: 105,
  sheriff: 129,
  torch: 172,
  bailiff: 920,
  crawler: 1400,
  kite: 1460,
  marshal: 2140,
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
  draft = 0;
  deadeye = 0;
  focusTime = 0;
  counters = 0;
  rams = 0;
  shots = 0;
  parryCooldown = 0;
  draftLock = 0;
  impact = 0;
  steering = 0;
  engaged = false;
  stagePhase = 0;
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
    this.props = populate(save.index, this.length);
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
  get counter() {
    return !this.parryCooldown && this.actors.some((a) => this.counterable(a));
  }
  counterable(a: Rival) {
    return (
      a.hp > 0 &&
      !a.stun &&
      a.fire > 0 &&
      a.fire <= (this.save.story ? 0.57 : 0.41) &&
      a.type !== "miner" &&
      (a.type === "torch" || Math.abs(this.x - a.aim) < (a.boss ? 4.1 : 3.3))
    );
  }
  get pursuit() {
    return this.save.tune === 1;
  }
  get rescue() {
    return this.save.tune === 2;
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
        return this.kills >= this.goal
          ? "Reach Saint Agnes"
          : "Takedowns  " + this.kills + " / " + this.goal;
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
        Math.abs(a.x - this.x) * 7 -
        (a.type === "torch" ? 25 : 0) +
        (this.shield(a) ? 17 : 0);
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
      (a.type === "crawler" ||
        (a.type === "marshal" && this.stagePhase !== 1)) &&
      Math.abs(this.x - a.x) < 4.2
    );
  }
  effect(action: FX, at: Spot = this, wreck?: Bandit) {
    this.events.push({ action, x: at.x, y: at.y, s: at.s, wreck });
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
      this.effect("boom", a, a.type);
      this.kills++;
      if (a.type === "kite")
        this.say(pilotSafe);
      if (a.boss) {
        this.bossDown = true;
        this.focusTime = 0.27;
      } else if (this.kills === 1 || this.chain >= 3) this.focusTime = 0.119;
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
    const opener =
      this.save.index === 0 && this.wave === 1 && type === "buggy" && id <= 2;
    const laneX = opener ? (id === 1 ? -5.1 : 6.1) : lane;
    this.actors.push({
      ...sampleRival,
      type,
      id,
      s:
        this.s +
        (opener ? (id === 1 ? 6 : 14) : boss ? 106 : 86 + Math.abs(lane)),
      x: laneX,
      y: type === "kite" ? 5 : 0,
      lane: laneX,
      side: lane ? Math.sign(lane) : id % 2 ? 1 : -1,
      boss,
      hp: armor[type],
      max: armor[type],
      fire: opener
        ? 3.25 + id * 0.98
        : boss
          ? 4
          : type === "torch"
            ? 3.25 + (id % 2) * 0.51
            : 2.9 + (id % 3) * 0.54,
    });
  }
  pilot(dt: number, i: Input) {
    if (i.throttle || i.boost) this.engaged = true;
    const choices = this.save.choices,
      level = this.save.upgrades[2];
    if (i.brake) this.airBoost = 0;
    const flying = this.y > 0,
      ice = this.route.region === 4;
    const rolling = this.t < 1.95;
    const input = clamp(i.turn, -1, 1);
    const slide =
      i.brake && Math.abs(input) > 0.19 && !flying && this.speed > 16;
    this.steering = approach(this.steering, input, dt * (slide ? 9.5 : 15));
    if (slide && !this.sliding) this.effect("slip");
    if (slide) {
      this.drift += dt;
      this.nitro = Math.min(100, this.nitro + dt * 24);
      this.heat = Math.max(0, this.heat - dt * 28);
    } else if (!flying) {
      if (this.drift > 0.32 && !i.brake) {
        const sweet = this.drift >= 0.58 && this.drift <= 1.08;
        this.airBoost = Math.max(this.airBoost, sweet ? 1.15 : 0.46);
        this.draft = Math.min(1, this.draft + (sweet ? 0.7 : 0.25));
        this.message(sweet ? "Perfect drift" : "Drift turbo");
        if (sweet) this.combo();
      }
      this.drift = 0;
    }
    this.sliding = slide;
    const boost =
      this.airBoost > 0 ||
      (!i.brake && i.boost && this.nitro >= (this.boosted ? 0.1 : 10));
    if (boost && !this.boosted) this.effect("boost");
    this.boosted = boost;
    const recharge = (5.5 + 1.65 * level) * (choices[4] === 1 ? 1.75 : 1);
    this.nitro = clamp(
      this.nitro +
        dt *
          (boost
            ? this.airBoost > 0
              ? 0
              : this.rescue
                ? -40
                : -30
            : recharge * Math.min(1, this.speed / 30)),
      0,
      100,
    );
    // Keep both escape routes open while the camera settles and the driver
    // learns the steering. The first bend otherwise feeds straight into nitro.
    const grip =
      (this.save.story ? 0.55 : 1) *
      (this.save.index === 0 ? clamp((this.s - 200) / 130, 0.17, 1) : 1);
    const bend = this.route.bend(this.s);
    const steeringLoad = Math.min(1, Math.abs(this.steering));
    const drag =
      1 - Math.min(0.24, Math.abs(bend) * 6 + steeringLoad * 0.052) * grip;
    const max = (54 + level * 1.67 + (this.pursuit ? 5.56 : 0)) * drag;
    const throttle = i.brake
      ? 0
      : boost
        ? max + 22
        : rolling
          ? 42
          : i.throttle
            ? max
            : 0;
    // Distinct power, braking and coasting curves keep speed a meaningful input.
    const decel = slide ? 10 : i.brake ? 37 : !throttle ? 9 : 16;
    const power =
      (boost ? 49 : rolling ? 23 : 28) *
      Math.max(0.24, 1 - this.speed / (max + 27));
    if (!flying) {
      this.speed += clamp(throttle - this.speed, -decel * dt, power * dt);
    }
    this.speed = Math.max(0, this.speed);
    const motion = clamp(this.speed / 22, 0, 1);
    this.charge = Math.min(
      100,
      this.charge +
        dt *
          motion *
          ((choices[0] === 0 ? 9 : 5.5) +
            (slide ? 29 : steeringLoad * 4) * (choices[3] === 1 ? 2 : 1)),
    );
    // In a bend, the driver must steer into the apex. Entering on the brakes
    // cuts understeer but stores lateral velocity for a countersteer on exit.
    const camber =
      (slide ? 0.065 : 0.174) * grip * this.speed * this.speed * bend;
    const steeringSpeed = (slide ? 18 : 15.7) * motion;
    const desired = this.steering * steeringSpeed - clamp(camber, -10, 10);
    const traction = flying ? 1.42 : slide ? 3.96 : ice ? 5.1 : 10.8;
    this.vx = approach(this.vx, desired, dt * traction);
    if (!flying && this.speed < 0.25) this.vx = 0;
    this.x += this.vx * dt;
    if (Math.abs(this.x) > 11.5) {
      const side = Math.sign(this.x);
      this.x = side * 11.5;
      if (this.edge <= 0 && !flying) {
        const crash = Math.abs(this.vx) > 7;
        this.hurtCar(crash ? 11 : 5);
        this.edge = 1.15;
        this.speed *= crash ? 0.56 : 0.76;
        this.message("Guardrail");
        this.vx = -side * (crash ? 10 : 5);
        this.steering = 0;
        this.airBoost = 0;
      } else this.vx *= -0.31;
    }
    this.s += this.speed * dt;
    if (flying) {
      this.vy -= 27 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = this.vy = 0;
        this.effect("land");
        this.shake = 0.24;
        this.airBoost = 1.19;
        this.message("Landing turbo");
        this.combo();
        this.heat = 0;
        this.jam = 0;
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
        this.airBoost = 1.55;
        this.message("Full bottle");
        break;
      case "wall":
      case "mine":
        // A continuous barricade has several touching meshes, but the car
        // should only collide once, even when it hits a seam.
        if (p.kind === "wall")
          for (const part of this.props) {
            if (
              part.kind === "wall" &&
              part.s === p.s &&
              Math.abs(this.x - part.x) < sizes.wall
            )
              part.hit = true;
          }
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
  // A timed reversal works at zero charge. A regular pulse spends the full
  // capacitor to stun a group. A mistimed low-charge tap locks the switch.
  firePulse() {
    if (this.parryCooldown > 0) return;
    const counter = this.counter;
    if (!counter && this.charge < 100) {
      this.parryCooldown = 0.47;
      this.message("Pulse charging", 0.44);
      return;
    }
    this.pulse = 0.72;
    this.parryCooldown = counter ? 0.34 : 0.78;
    this.effect("shock");
    if (counter) {
      this.charge = Math.min(100, this.charge + 27);
      this.counters++;
      this.combo();
      this.focusTime = 0.215;
      this.heat = 0;
      this.jam = 0;
      this.nitro = Math.min(100, this.nitro + 28);
    } else this.charge = 0;
    const restore = 10 + 6 * this.save.upgrades[3];
    this.tank = Math.min(this.tankMax, this.tank + restore);
    if (this.rescue) this.hp = Math.min(this.max, this.hp + restore);
    for (const a of this.actors) {
      if (counter && !this.counterable(a)) continue;
      if (a.s - this.s > 100) continue;
      if (counter) this.effect("counter", a);
      a.stun = counter ? 1.88 : a.boss ? 1.72 : 3;
      a.fire = a.stun + 1.95;
      a.burst = 0;
      this.hit(a, (counter ? 170 : 54) + 30 * this.save.upgrades[3]);
    }
    for (const p of this.props)
      if (Math.abs(p.s - this.s) < 100 && p.kind === "mine") p.hit = true;
    this.message(
      counter
        ? "Perfect counter"
        : this.escort
          ? "Pulse  •  Tank patched"
          : "Pulse  •  Stun",
    );
  }
  weapons(dt: number, i: Input) {
    this.round -= dt;
    this.jam = Math.max(0, this.jam - dt);
    if (i.pulse) this.firePulse();
    const target = this.target;
    // Slipstream requires speed and alignment. It builds through a cooling
    // cycle. The driver can bank a full shot by lifting off the trigger.
    const aligned =
      target && Math.abs(target.x - this.x) < (this.save.story ? 3.65 : 2.63);
    const inWake =
      aligned && target.s - this.s < 56 && this.speed > 24 && !this.boosted;
    if (this.draftLock <= 0 && this.draft < 1) {
      this.draft = clamp(
        this.draft + dt * (inWake ? (this.save.story ? 1.61 : 1.22) : -0.48),
        0,
        1,
      );
    }
    if (!i.fire || !target || this.boosted || this.jam > 0) {
      this.heat = Math.max(
        0,
        this.heat - dt * (this.jam > 0 ? 62 : this.boosted ? 74 : 46),
      );
      return;
    }
    if (this.round > 0) return;
    if (this.draft >= 1 && aligned) {
      this.shots++;
      this.draft = 0;
      this.draftLock = 1.16;
      this.deadeye = 0.27;
      this.focusTime = 0.13;
      this.shake = 0.14;
      this.round = 0.29;
      this.heat = Math.max(0, this.heat - 22);
      this.effect("gun", target);
      this.effect("pierce", target);
      for (const a of this.actors) {
        if (a !== target && (Math.abs(a.x - target.x) > 2.9 || a.s < target.s))
          continue;
        this.hit(a, 113 + this.save.upgrades[0] * 16);
      }
      this.message("Deadeye  •  Pierce", 1.02);
      return;
    }
    this.round = 0.099;
    this.heat += this.pursuit ? 6.7 : 4.9;
    if (this.heat >= 100) {
      this.heat = 100;
      this.jam = 1.66;
      this.message("Cooling guns");
    }
    this.effect("gun", target);
    const spread = Math.abs(target.x - this.x);
    const focus =
      target.type === "torch" ? 0.09 : this.save.story ? 0.29 : 0.086;
    const flank =
      (target.type === "crawler" || target.type === "marshal") && spread < 8.6;
    const dmg =
      (5.6 + this.save.upgrades[0]) *
      (this.save.choices[1] === 1 ? 1.22 : 1) *
      (this.save.story ? 1.31 : 1);
    this.hit(
      target,
      dmg *
        (this.shield(target) ? 0.061 : aligned ? 1.25 : flank ? 1.16 : focus),
    );
  }
  advanceAI(dt: number, a: Rival) {
    const { type, boss } = a;
    const miner = type === "miner",
      torch = type === "torch",
      kite = type === "kite",
      marshal = type === "marshal",
      crawler = type === "crawler",
      bailiff = type === "bailiff";
    a.age += dt;
    a.stun = Math.max(0, a.stun - dt);
    a.hit = Math.max(0, a.hit - dt);
    a.ram = Math.max(0, a.ram - dt);
    const d = a.s - this.s;
    if (boss) {
      const phase = a.hp < a.max * 0.3 ? 2 : a.hp < a.max * 0.67 ? 1 : 0;
      if (this.stagePhase < phase) {
        this.stagePhase = phase;
        this.effect("warn", a);
        this.message(
          marshal
            ? phase === 1
              ? "Ash • Triple salvo"
              : "Ash • Last stand"
            : crawler
              ? "Mine barrage"
              : kite
                ? "Dive barrage"
                : "Brake check",
        );
      }
    }
    const phase = this.stagePhase;
    const check = bailiff && a.age > 3 && a.fire > 2.32 && !a.stun;
    const across = marshal && phase === 1;
    const lane = torch
      ? Math.sin(a.age * 0.68) + a.side * 6.3
      : check
        ? a.aim
        : bailiff
          ? Math.sin(a.age * 0.72) * 5.2
          : crawler
            ? Math.sin(a.age * 0.46) * 3
            : kite
              ? Math.sin(a.age * (a.y < 4 ? 0.44 : 1.04)) * 7
              : marshal
                ? Math.sin(a.age * (across ? 1.19 : 0.73)) * 7.72
                : type === "sheriff"
                  ? Math.sin(a.age * 0.99 + a.id) * 6.3
                  : a.lane + Math.sin(a.age * 1.67) * 1.78;
    const gap = check
      ? 3
      : torch
        ? 34
        : kite
          ? 38
          : crawler
            ? 42
            : marshal
              ? phase === 2
                ? 18
                : 35
              : bailiff
                ? 24
                : 15 + 4 * (a.id % 4);
    a.x = approach(
      a.x,
      clamp(lane, -9, 9),
      dt * (a.stun ? 0.44 : check ? 7 : 2.78),
    );
    // Boost closes the actual gap, even against a heavily armored truck.
    // A surviving target surges clear after contact, preventing ram loops.
    const closing = this.boosted && !kite && !a.ram && this.speed > 25;
    const offset = a.ram > 0.5 ? gap + 11 : closing ? 2 : gap;
    const chase = clamp(
      (offset - d) * (closing || check ? 3.5 : 1.53),
      closing ? -40 : -33,
      27,
    );
    a.s += dt * (this.speed + chase);
    if (!boss && a.age > (torch ? 11.8 : 10.1)) {
      a.s = this.s + 360;
      return;
    }
    if (a.s - this.s < 5.94 && !kite) {
      if (
        Math.abs(a.x - this.x) < (boss ? 3.36 : 2.96) &&
        a.ram === 0 &&
        this.y < 2
      ) {
        if (this.boosted) {
          this.hit(a, this.pursuit ? 264 : 193);
          this.rams++;
          this.combo();
          this.effect("ram", a);
          this.focusTime = 0.173;
          this.message("Ram  •  Breaker");
          this.impact = 0.24;
          this.airBoost = 0;
          this.speed *= 0.81;
        } else {
          this.hit(a, 33);
          this.hurtCar(check ? 28 : 15);
          this.speed *= 0.76;
          this.vx = (this.x > a.x ? 1 : -1) * 8;
        }
        a.ram = 1.58;
        this.shake = 0.29;
      }
      a.s = this.s + 6;
    }
    if (a.hp <= 0) return;
    const before = a.fire;
    a.fire -= dt;
    if (kite)
      a.y = approach(a.y, a.stun > 0 || a.fire > 2.1 ? 1.72 : 7.9, dt * 4.8);
    if (a.stun > 0) return;
    if (before > 1.42 && a.fire <= 1.42) {
      a.aim = torch ? this.truck.x : miner ? a.x : this.x;
      this.effect("warn", a);
    }
    if (a.fire > 0) return;
    if (miner || crawler) {
      const lanes = miner
        ? [a.x]
        : phase === 0
          ? [a.x - 3.4, a.x + 3.4]
          : [a.x - 6.1, a.x, a.x + 6.1];
      for (const x of lanes)
        this.props.push({ kind: "mine", s: a.s - 2, x, hit: false });
    }
    if (!miner) {
      this.effect("shot", a);
      if (torch) this.hurtCar(39, true);
      else if (this.y < 1.5 && Math.abs(a.aim - this.x) < (boss ? 3.4 : 2.6))
        this.hurtCar(boss ? 24 : 16);
    }
    const extraShots = marshal
      ? across
        ? 2
        : 1
      : type === "sheriff" || (kite && phase > 0)
        ? 1
        : 0;
    if (a.burst < extraShots) {
      a.burst++;
      a.fire = marshal ? 0.79 : 0.87;
      a.aim = this.x;
      this.effect("warn", a);
    } else {
      a.burst = 0;
      a.fire = boss
        ? (kite ? 4.14 : bailiff ? 3.97 : crawler ? 3.14 : 3.52) - phase * 0.26
        : 3.65;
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
      "pulse",
      "focusTime",
      "deadeye",
      "parryCooldown",
      "draftLock",
      "airBoost",
      "impact",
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
      else if (
        (this.leg.job === "hunt" || this.leg.job === "run") &&
        this.kills < this.goal
      )
        this.reason = "Only " + this.kills + " of " + this.goal + " takedowns";
      else if (this.leg.job !== "boss" || this.bossDown) this.result = "won";
    }
    if (this.reason) this.result = "lost";
  }
  settle() {
    if (this.result !== "won" || this.save.phase !== "drive") return;
    const d = this.save;
    const money =
      this.loot +
      3 +
      (d.choices[3] === 0 ? 4 : 0) +
      Math.floor(this.best / 5) +
      Math.min(3, this.rams + this.counters);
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
      counters: this.counters,
      shots: this.shots,
      rams: this.rams,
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
