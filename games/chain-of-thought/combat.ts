import {
  core,
  packet,
  timers,
  strike,
  hurt,
  parryable,
  opponents,
  projectiles,
  Path,
  travel,
} from "./engine.ts";
import { Throne, type Sovereign } from "./throne.ts";
import { Storm, biteRadius } from "./storm.ts";
import { Fox, slamRadius } from "./fox.ts";
import { Sky } from "./sky.ts";
import { Judgement, contactRange, sweepRadius } from "./judgement.ts";
import { Memory, origin, radius } from "./memory.ts";
import { firstTrial, Merit } from "./merit.ts";
import { Formation } from "./formation.ts";
import { Feint, riposteBonus } from "./feint.ts";
import { Backcut, backcutBonus } from "./backcut.ts";
export type Point = { x: number; z: number };
export type Kind = "blade" | "eye" | "guard" | "mirror" | "god" | "node" | "coil" | "duelist";
export type Unit = Point & {
  id: number;
  kind: Kind;
  hp: number;
  max: number;
  face: number;
  age: number;
  hit: number;
  wind: number;
  delay: number;
  aim: Point;
  step: number;
  swing: number;
  stun: number;
  flurry: number;
  sovereign?: Sovereign;
  summoned?: boolean;
  breach?: number;
  launch: Point;
  plant?: Point;
  landed?: boolean;
  punished?: boolean;
  crossed?: boolean;
  pursuit?: 1 | 2;
};
export type Echo = {
  path: Point[];
  time: number;
  delay: number;
  fired: boolean;
  prediction?: Point;
  counter?: boolean;
  sealed?: boolean;
  harmless?: boolean;
  crossing?: boolean;
  reversed?: boolean;
  bell?: boolean;
  shadow?: boolean;
  earned?: boolean;
};
export type Bolt = Point & { vx: number; vz: number; life: number };
export type Effect = Point & {
  kind:
    | "mark"
    | "impact"
    | "kill"
    | "hurt"
    | "dodge"
    | "pulse"
    | "echo"
    | "spawn"
    | "fire"
    | "reverse"
    | "shatter"
    | "rift"
    | "breach"
    | "saved"
    | "armor"
    | "roar"
    | "charge"
    | "thunder"
    | "spark"
    | "guard"
    | "draw"
    | "clash"
    | "leap"
    | "slam"
    | "parry"
    | "finisher";
  size: number;
  angle: number;
  riposte?: boolean;
};
export type Bounds = { x: number; z: number };
export const chapters = [
  {
    name: "First breath",
    intro: "Parry on gold. Strike three times to finish the rival.",
    waves: ["r", "bbbb", "rbe|be"],
  },
  {
    name: "Watchers",
    intro: "Chain the two eyes to break their guard before they fire.",
    waves: ["bebeb", "rbgeb|eg", "W"],
  },
  {
    name: "Imitation",
    intro: "Leave the violet trail. Dash as it flashes to counter.",
    waves: ["gbeb", "bbegb|ebb", "reb", "mbeb|geb"],
  },
  {
    name: "Black rain",
    intro: "Vary your escape. The AI predicts repeated dodges.",
    waves: ["gbbeg|me", "rebeb", "ggebeb|beb", "mrb", "meggbb|meb"],
  },
  {
    name: "The Architect",
    intro: "Break the Mirrors before the Architect arrives.",
    waves: ["mreb|egb", "Dbeb"],
  },
  {
    name: "Lantern Court",
    intro: "Cut all gold eyes before the rings close to stop reinforcements.",
    waves: ["ebebe|ge", "eggge|gee", "egrbe|eg", "embbge|ege", "emggme|bgr"],
  },
  {
    name: "Veil Moth",
    intro: "Dash out of the dive. Parry both sickles.",
    waves: ["M"],
  },
  {
    name: "Silent Choir",
    intro: "Reverse a trail to silence the gold X, or leave both lines.",
    waves: ["ggbe|be", "gmgbe|bb", "egreb|eb", "ggmmb|eg", "mbbgb|eer"],
  },
  {
    name: "Broken Oath",
    intro: "The Fox returns. This time she knows your finish.",
    waves: ["rbge|gg", "memg|eg", "F"],
  },
  {
    name: "Bell Warden",
    intro: "Dash through the shockwave. Parry the returning blade.",
    waves: ["B"],
  },
];
export const skills = [
  { name: "Parallel blades", info: "Mark two more targets in one sweep." },
  {
    name: "Second skin",
    info: "Add two integrity segments and repair two extra.",
  },
  {
    name: "Time dilation",
    info: "Aim for 50% longer. The world slows even further.",
  },
  {
    name: "Aftershock",
    info: "Burst costs one fewer link and hits the entire arena at six links.",
  },
  {
    name: "Vampire code",
    info: "Repair a segment on every successful reversal.",
  },
  {
    name: "Fracture",
    info: "The last hit of a multi-target cut deals double damage.",
  },
  { name: "Ghost step", info: "Double the protection window after every cut." },
  {
    name: "Overclock",
    info: "Each kill adds an extra link to your burst meter.",
  },
  { name: "Phoenix ash", info: "Start each trial at full health." },
  { name: "Still water", info: "Catch an incoming blade a little earlier." },
  { name: "Sky hook", info: "Launch enemies without spending a link." },
  { name: "Tuning fork", info: "Every successful parry fills two links." },
  { name: "Thunderhead", info: "Burst grants a longer shield." },
  { name: "Silk sutures", info: "Your first parry in each wave heals one wound." },
  { name: "Long draw", info: "More time to release a charged Crosscut." },
  { name: "Wind sandals", info: "Dash again in half the time." },
  { name: "Last vow", info: "Survive one killing blow each trial." },
  { name: "Falling star", info: "The diving finisher deals two extra damage." },
] as const;
export const paths = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [8, 9],
  [10, 11],
  [12, 13],
  [14, 15],
  [16, 17],
];
export type Journey = {
  duel?: boolean;
  practice?: boolean;
  reward?: { time: number; hits: number; reversals: number; parries?: number };
  memory?: boolean;
  stage: number;
  life: number;
  max: number;
  charge: number;
  score: number;
  high: number;
  kills: number;
  mods: number[];
  endless: boolean;
  assist: boolean;
  seed: number;
};
export function start(
  assist = false,
  endless = false,
  seed = Math.floor(Math.random() * 4294967296),
): Journey {
  const max = assist ? 9 : 6;
  return {
    stage: 0,
    life: max,
    max,
    charge: 0,
    score: 0,
    high: 0,
    kills: 0,
    mods: [],
    endless,
    assist,
    seed,
  };
}
export function valid(data: Journey) {
  return (
    !!data &&
    !data.practice &&
    !data.duel &&
    !data.memory &&
    (data.reward === undefined ||
      (!!data.reward &&
        !data.endless &&
        data.stage < paths.length &&
        data.life > 0 &&
        [data.reward.time, data.reward.hits, data.reward.reversals].every(
          (n) => Number.isFinite(n) && n >= 0,
        ) &&
        (data.reward.parries === undefined ||
          (Number.isSafeInteger(data.reward.parries) && data.reward.parries >= 0)))) &&
    Array.isArray(data.mods) &&
    data.mods.length <= paths.length &&
    (data.endless || data.stage < 4 || data.mods.length === data.stage) &&
    data.mods.every((mod, i) => paths[i].includes(mod)) &&
    typeof data.endless === "boolean" &&
    typeof data.assist === "boolean" &&
    [
      data.stage,
      data.life,
      data.max,
      data.score,
      data.high,
      data.kills,
      data.charge,
      data.seed,
    ].every((n) => Number.isSafeInteger(n) && n >= 0) &&
    data.life > 0 &&
    data.life <= data.max &&
    data.max <= 11 &&
    data.charge <= 8 &&
    (data.endless || data.stage < chapters.length)
  );
}
export function advance(before: Journey, mod?: number): Journey {
  const j = { ...before, mods: before.mods.slice(), stage: before.stage + 1 };
  delete j.reward;
  if (mod !== undefined && paths[before.stage]?.includes(mod)) {
    j.mods.push(mod);
    if (mod === 1) {
      j.max += 2;
      j.life += 2;
    }
  }
  j.life = j.mods.includes(8) ? j.max : Math.min(j.max, j.life + (before.endless ? 1 : 2));
  return j;
}
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const slashTime = (a: Point, b: Point) => 0.068 + Math.min(0.11, dist(a, b) * 0.006);
export const pos = ({ x, z }: Point): Point => ({ x, z });
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export function nearLine(p: Point, a: Point, b: Point) {
  return core.line(p.x, p.z, a.x, a.z, b.x, b.z);
}
const angle = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
const shift = (p: Point, r: number, theta: number) => ({
  x: p.x + Math.sin(theta) * r,
  z: p.z + Math.cos(theta) * r,
});
const TAU = Math.PI * 2;

export class Fight {
  readonly merit = new Merit();
  readonly formation = new Formation();
  readonly feint = new Feint();
  readonly backcut = new Backcut();
  groupHint(touch: boolean) {
    return this.formation.hint(this, touch);
  }
  run: Journey;
  bounds: Bounds;
  waves: string[];
  hero = { x: 0, z: 2.5, face: Math.PI, step: 0, inv: 0, hurt: 0, cut: 0 };
  units: Unit[] = [];
  echoes: Echo[] = [];
  bolts: Bolt[] = [];
  events: Effect[] = [];
  marks: number[] = [];
  dash?: {
    vault?: boolean;
    from: Point;
    to: Point;
    time: number;
    length: number;
    id: number;
    cross?: { turn: number; exit: Point };
    flank?: boolean;
    backcut?: { turn: number };
    directed?: boolean;
    thrust?: boolean;
    riposte?: boolean;
    sky?: Sky;
  };
  trail: Point[] = [];
  focus = 0;
  buffered = false;
  lock = 0;
  hitstop = 0;
  chain = 0;
  chainTime = 0;
  strikes = 0;
  linked = false;
  time = 0;
  wave = 0;
  gap = 0;
  serial = 0;
  bossTimer = 0;
  cast = 0;
  secondPhase = false;
  arrivals = "";
  reinforcement = 0;
  reversals = 0;
  parries = 0;
  parryTime = 0;
  parryCooldown = 0;
  parryAfterImpact = false;
  combo = 0;
  comboTime = 0;
  crosscuts = 0;
  meteors = 0;
  thrusts = 0;
  private opening?: { rival: Unit; committed: boolean };
  private previousHeavy?: "Meteor" | "Crosscut";
  private flankSide = 0;
  private flankUntil = 0;
  private openingHit = 0;
  private linkedHit = 0;
  counterBonus = 0;
  drawTime = 0;
  holdingNext = false;
  readonly drawStart = 0.32;
  private aim = { x: 0, z: 0 };
  private queued?: number;
  recovery = 0;
  damageTaken = 0;
  lastCut = 0;
  memory?: Memory;
  storm?: Storm;
  fox?: Fox;
  throne?: Throne;
  private healedWave = 0;
  private survived = false;
  get sovereign() {
    return this.throne?.name;
  }
  judgement?: Judgement;
  private nextExchange = true;
  private mirrorsBroken = false;
  private counter = false;
  get warning() {
    if (this.throne?.warning) return this.throne.warning;
    const bite = this.storm?.bite;
    if (bite && bite.progress < 0.76) return { ...bite, radius: biteRadius, impact: 0.76 };
    const cut = this.judgement;
    if (cut?.red && cut.progress < 0.8) return { ...cut, radius: sweepRadius, impact: 0.8 };
    const leap = this.fox?.danger;
    if (leap) return { ...leap, radius: slamRadius, impact: 0.89 };
  }
  get danger() {
    const w = this.warning;
    return !!w && dist(this.hero, w.to) < w.radius && this.dash?.id !== 0;
  }
  clash?: { id: number; from: Point; time: number };
  walkFrom?: Point;
  impactHeading = 0;
  rifts: { a: Point; b: Point; time: number; fired: boolean }[] = [];
  riftTimer = 0;
  get shielded() {
    return this.secondPhase && this.units.some((u) => u.kind === "mirror" && u.hp > 0);
  }
  // Story keeps its ranged final fight. In Standard the last mirror
  // releases the same six-blade attack available in the timed duel.
  get swordExchange() {
    return !!this.run.duel || (this.secondPhase && !this.run.endless && !this.run.assist);
  }
  get guarding() {
    const u = this.boss;
    return !!(
      this.judgement ||
      (this.swordExchange && !this.run.assist && u && !u.stun && (this.secondPhase || u.wind))
    );
  }
  get counterReady() {
    return this.counter && !!this.boss?.stun;
  }
  breakBlades(u: Unit, clean: boolean, duration: number) {
    this.counter = !this.run.duel && clean;
    this.combo = this.comboTime = 0;
    u.stun = duration;
  }
  // Credit the first hit on the opening, whether a quick cut, a chain
  // or a heavy finisher. Waiting for another exchange cannot farm points.
  rewardCounter() {
    if (this.counterBonus || this.run.duel || this.run.assist) return;
    this.counterBonus = 2500;
    this.run.score += this.counterBonus;
    this.say("Clean counter  +2,500");
  }
  escape?: Point;
  repetitions = 0;
  watching = false;
  message = "";
  messageTime = 0;
  result: "fight" | "clear" | "lost" = "fight";
  random: number;
  constructor(j: Journey, bounds: Bounds) {
    this.run = { ...j, mods: j.mods.slice() };
    this.random = j.seed ^ ((j.stage + 1) * 9337);
    this.bounds = bounds;
    if (j.stage === 7 && !j.endless) this.riftTimer = 3.1;
    this.hero.z = bounds.z * 0.42;
    if (!j.stage && !j.endless && !j.memory) {
      // Face the Fox in profile, with both sword hands visible from above.
      this.hero.x = -Math.min(1.86, bounds.x * 0.22);
      this.hero.z = bounds.z * 0.28;
      if (j.duel) this.fox = new Fox();
    }
    if (j.memory) {
      this.memory = new Memory(j.assist);
      this.hero.z = bounds.z * 0.64;
      this.waves = [];
      this.invade();
      return;
    }
    this.waves = j.duel
      ? [
          this.fox
            ? "r"
            : j.stage === 1
              ? "W"
              : j.stage === 6
                ? "M"
                : j.stage === 9
                  ? "B"
                  : "Dbeb",
        ]
      : j.endless
        ? Array.from({ length: 3 }, (_, i) => {
            if ((j.stage + 1) % 3 === 0 && i === 2) return "Dbeb";
            return (
              "be" +
              Array.from({ length: Math.min(6, j.stage + 2) }, () =>
                this.rand() > 0.68 ? "g" : this.rand() < 0.32 ? "e" : "b",
              ).join("") +
              (j.stage > 0 && i === 1 ? "|mr" : "")
            );
          })
        : chapters[j.stage].waves;
    this.spawn();
  }
  invade() {
    const core = this.memory!;
    for (const e of core.incursion(this.bounds, this.rand())) {
      if (this.units.length >= 11) break;
      this.add(e.kind, e.point);
      const u = this.units.at(-1)!;
      if (u.kind !== "eye") {
        u.face = angle(u, origin);
        u.breach = e.seconds * (this.run.assist ? 1.25 : 1);
      }
    }
  }
  get threat() {
    return this.echoes.find((e) => e.crossing && !e.counter && !e.fired);
  }
  get risking() {
    if (!this.memory || !this.marks.length) return false;
    const route = [
      this.hero,
      ...this.marks.flatMap((id) => this.units.filter((u) => u.id === id)),
    ];
    return this.crosses(route);
  }
  crosses(path: Point[]) {
    return path.some((p, i) => i > 0 && nearLine(origin, path[i - 1], p) < radius);
  }
  breach() {
    const core = this.memory!;
    if (!core.integrity) return;
    core.integrity--;
    core.damaged = 0.46;
    core.breaches++;
    this.effect("breach", origin);
    this.say("Memory damaged");
    if (!core.integrity) {
      this.result = "lost";
      this.focus = 0;
      this.marks = [];
    }
  }
  rand() {
    this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
    return this.random / 4294967296;
  }
  mod(n: number) {
    return this.run.mods.includes(n);
  }
  get capacity() {
    return this.mod(0) ? 6 : 4;
  }
  get focusTime() {
    return this.mod(2) ? 3.4 : 2.2;
  }
  get cost() {
    return this.mod(3) ? 3 : 4;
  }
  get copy() {
    return (
      !this.throne &&
      (!this.fox || !this.run.stage) &&
      (!!this.memory || this.run.endless || this.run.stage >= 2)
    );
  }
  get ready() {
    return this.result === "fight" && !this.dash && this.lock <= 0;
  }
  get decided() {
    return !!this.run.duel && !this.units.length && !this.echoes.some((e) => !e.fired);
  }
  get speed() {
    if (this.throne || this.fox) return this.run.assist ? 0.73 : 1;
    return (this.run.assist ? 0.73 : 1) * (1 + Math.min(0.68, this.run.stage * 0.065));
  }
  get boss() {
    return this.units.find((u) => u.kind === "god");
  }
  get rival() {
    return this.units.find((u) => u.kind === "duelist");
  }
  get crossTarget() {
    if (this.memory || this.result !== "fight" || this.decided) return;
    if (this.storm?.exposed && this.storm.head.hp > 0) return this.storm.head;
    const rival = this.rival;
    if (rival?.stun) return rival;
    const boss = this.boss;
    if (boss?.stun && !this.shielded && !this.judgement) return boss;
  }
  get drawEnd() {
    return (this.run.assist ? 0.78 : 0.54) + (this.mod(14) ? 0.18 : 0);
  }
  get drawReady() {
    return this.drawTime >= this.drawStart && this.drawTime <= this.drawEnd;
  }
  get crosscut() {
    return !!this.dash?.cross;
  }
  get prediction() {
    if (this.feint.ready(this) || this.dash?.riposte) return;
    if (!this.previousHeavy || this.run.assist || this.fox?.reading || !this.rival?.stun) return;
    // As soon as the player commits to a different line the blades part.
    // Don't keep announcing a ground attack after a successful launch.
    if (this.previousHeavy === "Crosscut" ? this.dash?.sky : this.crosscut) return;
    return this.previousHeavy;
  }
  get thrusting() {
    return !!this.opening?.committed;
  }
  get canThrust() {
    const u = this.opening?.rival;
    return !!(
      u &&
      !this.thrusting &&
      this.run.charge >= 2 &&
      !this.dash &&
      !this.buffered &&
      this.result === "fight" &&
      u.wind > this.parryWindow * this.speed &&
      !this.canFlank &&
      !this.echoes.some((e) => this.canReverse(e))
    );
  }
  get pairedBlades() {
    return !!(this.rival?.wind && (this.throne?.paired || this.fox?.remaining[0] === "cut"));
  }
  // Close the shoulder last attacked until the first sword commits. Even a
  // perfectly straight dash through the centre must exit on the open side.
  get coveredSide() {
    return this.rival?.wind ? this.flankSide : 0;
  }
  get canFlank() {
    const u = this.rival;
    return !!(this.backcut.side(this) || (u && this.flanking(u, this.hero, this.time < this.flankUntil ? 5.8 : 4.5)));
  }
  private flanking(u: Unit, at: Point, range = 4.5) {
    if (!u.wind || u.kind !== "duelist" || this.memory) return false;
    const separation = dist(at, u);
    const turn = angle(u, at) - u.face;
    if (this.flankSide && Math.sin(turn) * this.flankSide >= -0.46) return false;
    return separation >= 0.85 && separation <= range && Math.cos(turn) < 0.5;
  }
  limit(p: Point) {
    p.x = clamp(p.x, -this.bounds.x, this.bounds.x);
    p.z = clamp(p.z, -this.bounds.z, this.bounds.z);
    return p;
  }
  resize(b: Bounds) {
    this.backcut.reset();
    const sx = b.x / this.bounds.x,
      sz = b.z / this.bounds.z;
    this.fox?.resize(sx, sz);
    this.throne?.resize(sx, sz);
    const points: Point[] = [
      ...(this.clash ? [this.clash.from] : []),
      this.hero,
      ...this.units,
      ...this.units.map((u) => u.aim),
      ...this.units.map((u) => u.launch),
      ...this.units.flatMap((u) => (u.plant ? [u.plant] : [])),
      ...(this.storm?.shots.flatMap((s) => [s.from, s.to]) ?? []),
      ...(this.storm?.bite ? [this.storm.bite.from, this.storm.bite.to] : []),
      ...(this.judgement ? [this.judgement.from, this.judgement.to] : []),
      ...(this.walkFrom ? [this.walkFrom] : []),
      ...this.rifts.flatMap((r) => [r.a, r.b]),
      ...this.bolts,
      ...this.trail,
      ...this.echoes.flatMap((e) => (e.prediction ? [...e.path, e.prediction] : e.path)),
    ];
    if (this.dash) points.push(this.dash.from, this.dash.to);
    if (this.dash?.cross) points.push(this.dash.cross.exit);
    for (const p of new Set(points)) {
      p.x *= sx;
      p.z *= sz;
    }
    this.bounds = b;
  }
  effect(kind: Effect["kind"], p: Point, size = 1, angle = 0) {
    const event: Effect = { ...pos(p), kind, size, angle };
    if (kind === "finisher" && this.dash?.riposte) event.riposte = true;
    this.events.push(event);
  }
  add(kind: Kind, point: Point) {
    const hp =
      kind === "duelist"
        ? this.fox
          ? 20
          : 4
        : kind === "god"
          ? this.run.endless
            ? 28 + this.run.stage
            : 28
          : kind === "mirror"
            ? 3
            : kind === "guard"
              ? 2
              : 1;
    this.units.push({
      ...pos(point),
      kind,
      id: ++this.serial,
      age: 0,
      face: angle(point, this.hero),
      hp,
      max: hp,
      wind: 0,
      delay: 0.65 + this.rand() * 0.85,
      hit: 0,
      aim: pos(this.hero),
      launch: pos(point),
      swing: 0,
      stun: 0,
      flurry: 0,
      step: 0,
    });
    if (this.copy && (kind === "eye" || kind === "god")) this.units.at(-1)!.delay = 0;
    if (kind === "duelist") this.units.at(-1)!.delay = this.run.stage === 0 ? 0.47 : 0.21;
    this.effect("spawn", point, kind === "god" ? 2 : 1);
  }
  get lanterns() {
    return !!this.arrivals && this.run.stage === 5 && !this.run.endless && !this.run.duel;
  }
  get gateTime() {
    return this.run.assist ? 3.6 : 2.55;
  }
  spawn() {
    const [line, later = ""] = this.waves[this.wave++].split("|");
    this.arrivals = later;
    this.reinforcement = this.lanterns ? this.gateTime : this.run.assist ? 2.45 : 1.85;
    this.pack(line);
    this.formation.begin(this);
    this.merit.begin(this);
  }
  pack(line: string) {
    if (line === "M" || line === "B" || line === "F") {
      // Clear only traces from completed waves before the second-act duel.
      this.echoes = [];
      this.bolts = [];
      if (line === "F") {
        this.fox = new Fox();
        this.fox.round = 2;
      } else this.throne = new Throne(line === "M" ? "moth" : "warden");
      const b = this.bounds;
      const sign = this.hero.x > 0 ? -1 : 1;
      this.add("duelist", { x: sign * b.x * 0.16, z: (this.hero.z < 0 ? 1 : -1) * b.z * 0.34 });
      const u = this.rival!;
      u.sovereign = this.sovereign;
      u.max = u.hp = line === "M" ? 30 : line === "B" ? 42 : 24;
      u.delay = 0.4;
      this.hero.face = angle(this.hero, u);
      return;
    }
    if (line === "W") {
      this.storm = new Storm(this);
      return;
    }
    const rot = this.rand() * TAU;
    [...line].forEach((char, i) => {
      const a = (i * TAU) / line.length + rot;
      const p = {
        x: Math.sin(a) * this.bounds.x * 0.86,
        z: Math.cos(a) * this.bounds.z * 0.84,
      };
      if (dist(p, this.hero) < 3) {
        p.x *= -0.67;
        p.z *= -0.67;
      }
      // Give the first route enough room to read from either camera.
      // Preserve the seeded formation for all subsequent encounters.
      if (!this.run.duel && !this.run.endless) {
        if (this.run.stage === 0 && this.wave === 2 && line === "bbbb") {
          p.x = this.bounds.x * [-0.65, -0.56, 0.56, 0.65][i];
          p.z = this.bounds.z * [0.57, -0.6, -0.6, 0.57][i];
        }
        // The relief pair advances in front of the returning Fox. A cut
        // into them still leaves us facing her blades instead of landing
        // behind her by accident. Flanking the formation is an active move.
        if (firstTrial(this) && this.wave === 3 && line === "be" && this.rival?.wind) {
          const u = this.rival;
          const side = i ? 1 : -1;
          const flank = this.limit(shift(u, 5.4, u.face + side * 0.63));
          if (dist(u, flank) >= 2.5 && dist(this.hero, flank) >= 2)
            Object.assign(p, flank);
        }
        if (this.wave === 1 && (line === "bebeb" || line === "ebebe")) {
          p.x = this.bounds.x * [-0.7, -0.6, 0, 0.6, 0.7][i];
          p.z =
            this.bounds.z * (char === "e" ? (i === 2 ? -0.64 : -0.34) : i === 2 ? -0.72 : 0.34);
        }
      }
      if (this.wave === 1 && this.run.stage === 0 && !this.run.endless) {
        p.x =
          char === "r" ? Math.min(2.31, this.bounds.x * 0.34) : (i - 1) * this.bounds.x * 0.635;
        p.z = this.bounds.z * (this.fox ? -0.08 : char === "r" ? -0.31 : i === 0 ? -0.48 : -0.08);
        if (char === "r") this.hero.face = angle(this.hero, p);
      }
      if (this.run.duel && line === "Dbeb" && i > 0) {
        // Keep the six-sword silhouette clear and spread the first targets.
        p.x = this.bounds.x * [0, -0.66, 0.78, 0.56][i];
        p.z = this.bounds.z * [0, -0.13, -0.37, 0.28][i];
      }
      if (char === "D") {
        p.x = 0;
        p.z = -this.bounds.z * 0.64;
        this.bossTimer = 3;
      }
      this.add(
        char === "r"
          ? "duelist"
          : char === "D"
            ? "god"
            : char === "m"
              ? "mirror"
              : char === "e"
                ? "eye"
                : char === "g"
                  ? "guard"
                  : "blade",
        p,
      );
      if (char === "m") this.say("Mirror  ·  Red trails resist Burst");
      if (char === "D" && !this.run.duel) {
        this.boss!.delay = 1.58;
        this.say("Architect  ·  Mark two, then the boss");
        this.messageTime = 2;
      }
    });
  }
  private stagedSky?: Sky;
  get hasQueuedCut() {
    return this.queued !== undefined;
  }
  get airInput() {
    return this.dash?.sky ?? this.stagedSky;
  }
  // Keyboard players can enter Shift and hold Space as cut two travels.
  // The link is spent only on confirmed contact. Touch waits for Rise to
  // replace Dash, so an old evade button press can never become a launch.
  bufferRise() {
    if (
      (!this.dash && !this.buffered) ||
      this.combo !== 1 ||
      this.strikes ||
      this.marks.length !== 1 ||
      this.marks[0] !== this.openingHit ||
      this.queued !== undefined ||
      this.focus ||
      this.crosscut ||
      this.canParry ||
      this.danger ||
      this.fox?.reading ||
      this.echoes.some((e) => this.canReverse(e)) ||
      (!this.run.charge && !this.mod(10))
    )
      return false;
    const u = this.crossTarget;
    if (!u || u.kind === "coil" || u.id !== this.openingHit || u.hp < 4) return false;
    if (u.kind === "god" && !this.secondPhase && u.hp <= Math.ceil(u.max / 2) + 3) return false;
    this.stagedSky ??= new Sky(this, u);
    return true;
  }
  // A neutral Dash after two direct cuts spends a link to go airborne.
  // A directional evade, a reversal or a red warning always keeps priority.
  get canRise() {
    if (
      this.combo !== 2 ||
      !this.comboTime ||
      this.dash ||
      this.buffered ||
      this.focus ||
      this.queued !== undefined ||
      this.danger ||
      this.canParry ||
      (!this.run.charge && !this.mod(10)) ||
      this.echoes.some((e) => this.canReverse(e))
    )
      return false;
    const u = this.crossTarget;
    if (!u || u.id !== this.linkedHit || u.hp <= 2 || u.kind === "coil") return false;
    return u.kind !== "god" || this.secondPhase || u.hp > Math.ceil(u.max / 2) + 2;
  }
  rise() {
    const staged = this.stagedSky;
    this.stagedSky = undefined;
    if (!this.canRise) return false;
    const u = this.crossTarget!;
    if (!this.mod(10)) this.run.charge--;
    this.combo = this.comboTime = this.lock = this.strikes = 0;
    this.clash = undefined;
    this.hero.face = angle(this.hero, u);
    this.trail = [pos(this.hero)];
    const sky = staged ?? new Sky(this, u);
    this.dash = {
      id: u.id,
      from: pos(this.hero),
      to: pos(this.hero),
      time: 0,
      length: sky.end + 0.225,
      sky,
    };
    this.effect("spark", this.hero, 1, this.hero.face);
    this.say("Rising cut");
    return true;
  }
  cancelInput() {
    this.feint.cancel();
    this.stagedSky = undefined;
    this.dash?.sky?.cancel();
    this.drawTime = 0;
    this.holdingNext = false;
    this.queued = undefined;
    // Keep the path of a cut that is already in flight.
    if (this.focus || this.buffered) {
      this.focus = 0;
      this.buffered = false;
      this.marks = [];
    }
  }
  begin() {
    if (this.result !== "fight" || this.decided || this.dash || this.focus || this.buffered)
      return;
    this.queued = undefined;
    this.focus = 0.0001;
    this.marks = [];
  }
  // Keep the active mark until contact. Releasing before that contact
  // leaves a normal buffered tap. Continuing to hold inherits the time
  // already spent drawing, even during the first cut's impact stop.
  holdNext(id?: number) {
    if (this.airInput) return false;
    const u = this.crossTarget;
    if (
      !u ||
      !this.dash ||
      this.crosscut ||
      this.queued !== undefined ||
      this.marks.length !== 1 ||
      this.dash.id !== u.id ||
      u.kind === "coil" ||
      (id !== undefined && id !== u.id)
    )
      return false;
    this.queued = u.id;
    this.holdingNext = true;
    this.drawTime = 0.0001;
    return true;
  }
  // Remember just the next tap. Holding or mashing never queues a whole combo.
  quick(id?: number) {
    if (this.airInput) {
      if (!this.airInput.press()) return false;
      this.airInput.release();
      return true;
    }
    if (this.result !== "fight" || this.focus || !this.units.length) return false;
    if (id !== undefined && !this.units.some((u) => u.id === id)) return false;
    if (this.dash || this.buffered) {
      if (this.queued !== undefined) return false;
      this.queued = id ?? 0;
      return true;
    }
    this.begin();
    if (id) this.mark(id);
    else this.auto({ x: 0, z: 0 });
    this.release();
    return true;
  }
  mark(id: number, directed = true) {
    const unit = this.units.find((u) => u.id === id);
    if (!unit || !this.focus || this.marks.length >= this.capacity || this.marks.includes(id))
      return;
    if (this.storm && this.marks.includes(this.storm.head.id)) return;
    if (this.judgement?.red && unit.kind === "god") return;
    this.formation.preview(this, unit, directed);
    this.marks.push(id);
    this.drawTime = this.marks.length === 1 && this.crossTarget === unit ? 0.0001 : 0;
    this.effect(
      "mark",
      unit,
      this.marks.length,
      Number(this.marks.length === Math.min(this.capacity, this.units.length)),
    );
  }
  // Until lock three, the stick or keys can correct the automatic second
  // choice. A swipe across the roof instead picks the two units directly.
  steerChime(dir: Point) {
    if (!dir.x || !dir.z || !this.focus || this.formation.tuned) return false;
    const chime = this.formation.chime(this);
    if (!chime) return false;
    const { x, z } = chime;
    const min = Math.hypot(dir.x, dir.z) * 0.26;
    if (x * dir.x < min || z * dir.z < min) return false;
    this.marks.length = 1;
    this.mark(chime.target.id);
    return true;
  }
  auto(dir: Point) {
    if (!this.focus || this.drawTime >= 0.14) return;
    if (!this.marks.length && this.backcut.side(this)) {
      this.mark(this.rival!.id);
      return;
    }
    if (this.steerChime(dir)) return;
    if (this.storm) {
      this.storm.auto(this, dir);
      return;
    }
    if (
      this.swordExchange &&
      this.boss?.stun &&
      !this.marks.length &&
      !this.shielded &&
      !dir.x &&
      !dir.z
    ) {
      this.mark(this.boss.id);
      return;
    }
    const from = this.units.find((u) => u.id === this.marks.at(-1)) ?? this.hero;
    const cost = (u: Unit) => {
      const d = dist(u, from);
      const aim = ((u.x - from.x) * dir.x + (u.z - from.z) * dir.z) / (d || 1);
      if (u === this.formation.bell && this.marks.length && aim > 0.76) return -40;
      return (
        d -
        (!dir.x && !dir.z && this.formation.members.includes(u) ? (u.stun ? 43 : 22) : 0) -
        aim * 12 +
        (u.kind === "duelist"
          ? u.stun
            ? -35
            : 14
          : u.kind === "god"
            ? 30
            : u.kind === "mirror"
              ? 12
              : 0)
      );
    };
    const next = this.units
      .filter((u) => !this.marks.includes(u.id))
      .sort((a, b) => cost(a) - cost(b))[0];
    if (next) this.mark(next.id, false);
  }
  private crossPath(u: Unit, target?: Point) {
    const dx = target ? target.x - u.x : this.aim.x;
    const dz = target ? target.z - u.z : this.aim.z;
    if (u.kind === "coil") {
      const side = Math.abs(dx) > 0.38 ? Math.sign(dx) : this.hero.x > 0 ? -1 : 1;
      return {
        turn: 0,
        exit: { x: this.bounds.x * side * 0.58, z: this.bounds.z * 0.41 },
      };
    }
    const yaw = angle(u, this.hero);
    // A stick direction or a swipe chooses the outgoing flank. With no aim,
    // take the side with room on the roof. Avoid scraping the perimeter on
    // the way round, even if the selected landing itself would be clear.
    const reach = u.kind === "god" ? 2.62 : 2.05;
    let best = -Infinity,
      turn = 0,
      exit = pos(this.hero);
    const directed = Math.hypot(dx, dz) > 0.38;
    for (const side of [1, -1]) {
      for (const span of [2.42, 1.88, 1.27, 0.69, 0]) {
        const arc = side * span;
        const end = shift(u, reach, yaw + arc);
        let score = span * 0.6;
        for (const portion of [0.33, 0.66, 1]) {
          const r = dist(this.hero, u) * (1 - portion) + reach * portion;
          const p = shift(u, r, yaw + arc * portion);
          const margin = Math.min(this.bounds.x - Math.abs(p.x), this.bounds.z - Math.abs(p.z));
          score += margin < 0 ? margin * 12 : Math.min(margin, 2) * 0.08;
        }
        if (directed) score += 2.3 * Math.cos(yaw + arc - Math.atan2(dx, dz));
        if (score > best) {
          best = score;
          turn = arc;
          exit = end;
        }
      }
    }
    return { turn, exit: this.limit(exit) };
  }
  crossExit(target?: Point) {
    const u = this.crossTarget;
    return u ? this.crossPath(u, target).exit : undefined;
  }
  private overdraw(u?: Unit) {
    this.cancelInput();
    this.combo = this.comboTime = 0;
    this.lock = 0.26;
    this.effect("guard", this.hero);
    if (u?.kind === "duelist" && this.fox) this.fox.disengage(this, u);
    else if (u?.kind === "coil" && this.storm) this.storm.exposed = 0;
    else if (u) u.stun = 0;
    this.say("Too late  ·  Recover!");
  }
  release(target?: Point) {
    if (this.airInput) {
      this.airInput.release();
      return;
    }
    if (this.holdingNext) {
      this.holdingNext = false;
      this.drawTime = 0;
      return;
    }
    if (!this.focus) return;
    const u = this.drawTime ? this.crossTarget : undefined;
    if (this.drawTime >= this.drawStart && (!u || !this.drawReady)) {
      this.overdraw(u);
      return;
    }
    const riposte = this.feint.take(this, u);
    const cross = u && (this.drawReady || riposte) ? this.crossPath(u, target) : undefined;
    this.drawTime = 0;
    this.focus = 0;
    this.strikes = 0;
    this.merit.earned = false;
    this.trail = [pos(this.hero)];
    // Require a fresh press after the bind, so a held cut, an old queue
    // or a tap on empty ground never spends links. Accept on release while
    // the next sword is still drawn back. Leave its gold interval intact.
    if (this.opening && this.canThrust && this.marks[0] === this.opening.rival.id) {
      const u = this.opening.rival;
      this.opening.committed = true;
      this.run.charge -= 2;
      this.next();
      this.dash!.thrust = true;
      this.dash!.length = 0.162;
      u.wind = (this.parryWindow + 0.26) * this.speed;
      this.say("Thrust  ·  Parry on gold");
      return;
    }
    if (cross && u && u.id === this.marks[0]) {
      this.next();
      const d = this.dash!;
      d.cross = cross;
      if (riposte) d.riposte = true;
      d.length = riposte ? 0.22 : 0.246;
      if (u.kind !== "coil") {
        d.to = cross.exit;
        u.stun = Math.max(u.stun, d.length * this.speed + 0.04);
      } else if (this.storm) this.storm.exposed = Math.max(this.storm.exposed, d.length + 0.04);
      return;
    }
    if (this.marks.length && this.lock > 0) {
      this.buffered = true;
      return;
    }
    if (this.marks.length) this.next();
    else if (target && dist(target, this.hero) > 0.4) {
      this.evade(target);
    }
  }
  say(text: string) {
    this.message = text;
    this.messageTime = 1.05;
  }
  get parryWindow() {
    // Give a new player one generous flash before the regular tempo.
    const opening =
      !this.run.stage &&
      !this.run.duel &&
      !this.run.endless &&
      !this.memory &&
      this.wave === 1 &&
      !this.damageTaken &&
      !this.parries;
    return (this.run.assist ? 0.36 : opening ? 0.34 : 0.25) + (this.mod(9) ? 0.07 : 0);
  }
  get guardRecovery() {
    return this.run.assist ? 0.52 : this.run.duel || this.throne || this.fox ? 0.94 : 0.68;
  }
  get focusRate() {
    if (this.drawReady && !this.run.assist) return 0.82;
    if (this.memory || this.run.assist) return this.mod(2) ? 0.055 : 0.13;
    return this.mod(2) ? 0.2 : 0.43;
  }
  get enemyRate() {
    return this.speed * (this.focus ? this.focusRate : 1) * (this.memory && this.dash ? 0.68 : 1);
  }
  get stormRate() {
    return (this.focus ? 0.62 : 1) * (this.run.assist ? 0.72 : 1);
  }
  reach(u: Unit) {
    return u.kind === "duelist" ? 5.8 : u.kind === "guard" ? 5.5 : 3.4;
  }
  bladeRadius(u: Unit) {
    return u.kind === "duelist" ? 1.12 : u.kind === "guard" ? 1.35 : 0.9;
  }
  parryable(u: Unit) {
    if (u.sovereign && this.throne?.move !== "swing" && this.throne?.move !== "rush")
      return false;
    if (this.judgement) return u.kind === "god" && this.judgement.parryable(this);
    return parryable(this, u);
  }
  private incoming(b: Bolt) {
    const time = Math.min(b.life, this.parryWindow * this.speed);
    return this.onLine(b, { x: b.x + b.vx * time, z: b.z + b.vz * time }, 0.58);
  }
  get canParry() {
    return (
      this.result === "fight" &&
      this.parryCooldown <= 0 &&
      (!!this.storm?.canCounter(this) ||
        this.units.some((u) => this.parryable(u)) ||
        this.bolts.some((b) => this.incoming(b)))
    );
  }
  parry() {
    if (this.dash?.sky) return false;
    if (this.result !== "fight" || this.decided || this.parryCooldown > 0) return false;
    this.stagedSky = undefined;
    this.parryTime = this.run.assist ? this.parryWindow : 0.1;
    this.parryCooldown = this.guardRecovery;
    // Resolve a lit cue immediately. Releasing focus or moving during a cut
    // on the following frame must not turn a successful parry into a miss.
    const rival = this.rival;
    // The next blade can start winding up before this guard expires.
    this.parryAfterImpact = !!(rival?.swing && rival.landed && !rival.wind);
    const source =
      rival && this.parryable(rival) ? rival : this.units.find((u) => this.parryable(u));
    if (source) this.perfect(source, true);
    else if (this.storm?.canCounter(this)) {
      this.storm.interrupt(this);
      this.perfect();
    } else if (this.bolts.some((b) => this.incoming(b))) {
      this.bolts = this.bolts.filter((b) => !this.incoming(b));
      this.perfect();
    } else {
      // A whiff commits the ronin to the guard pose in a duel.
      // Keep the next tap buffered and allow a dodge to cancel it.
      this.opening = undefined;
      if ((this.run.duel || this.throne || this.fox) && !this.run.assist && !this.dash)
        this.lock = Math.max(0.245, this.lock);
      this.effect("guard", this.hero);
    }
    return true;
  }
  private perfect(source?: Unit, onGold = false) {
    const broken = this.thrusting && source === this.opening?.rival;
    this.opening = undefined;
    this.flankSide = 0;
    this.parryTime = 0;
    this.parryCooldown = 0.19;
    this.lock = 0;
    this.parries++;
    if (this.mod(13) && this.healedWave !== this.wave) {
      this.healedWave = this.wave;
      this.run.life = Math.min(this.run.max, this.run.life + 1);
    }
    this.hero.inv = Math.max(this.hero.inv, 0.32);
    this.merit.defend(this);
    if (!source) this.formation.deflect(this);
    this.run.charge = Math.min(8, this.run.charge + (this.mod(11) ? 2 : 1));
    let follow = false;
    if (source) {
      source.wind = source.swing = source.flurry = 0;
      source.stun = this.run.assist ? 2.35 : 1.8;
      source.hit = 0.34;
      source.delay = 0.28;
      if (!this.dash) this.hero.face = angle(this.hero, source);
      if (source.kind === "god") {
        if (this.judgement) {
          // A sweep that found its mark leaves fewer blades committed.
          // There is still time to counter with a quick combo.
          const clean = this.judgement.clean;
          this.breakBlades(source, clean, clean || this.run.duel ? 1.82 : 0.92);
          this.judgement = undefined;
          this.bindBlades(source, contactRange);
        } else source.stun = 0.88;
      }
      if (source.kind === "duelist") {
        this.backcut.reset();
        const secondSword = source.pursuit === 1 && !this.fox;
        source.pursuit = undefined;
        source.crossed = false;
        this.combo = this.comboTime = 0;
        this.bindBlades(source, source.sovereign === "warden" ? 2.45 : 2.05);
        if (broken) {
          this.throne?.open(this, source);
          this.fox?.open(this, source);
          this.effect("shatter", source, 1.45);
        } else if (this.throne) follow = this.throne.deflect(this, source);
        else if (this.fox) {
          follow = this.fox.next(this, source);
          if (!follow) this.fox.open(this, source);
        }
        if (secondSword) {
          // The first bind turns the leading sword aside. The other
          // shoulder is still loaded and locks its own line from here.
          source.pursuit = 2;
          source.stun = 0;
          source.flurry = 1;
          source.wind = 0.74;
          source.aim = this.limit(shift(source, this.reach(source), source.face));
          follow = true;
        } else if (follow && source.wind && !this.dash && !this.buffered && !this.focus)
          this.opening = { rival: source, committed: false };
        if (!follow) this.feint.parried(this, source, onGold);
      }
    }
    const point = source
      ? shift(this.hero, Math.min(1.12, dist(this.hero, source) * 0.55), this.hero.face)
      : this.hero;
    this.effect(follow ? "clash" : "parry", point, 2, this.hero.face);
    this.hitstop = 0.115;
    if (this.focus && this.marks.length === 1 && this.marks[0] === this.crossTarget?.id)
      this.drawTime = 0.0001;
    if (follow) {
      this.say(
        this.fox?.leap || this.throne?.warning
          ? "Dash away!"
          : this.throne?.move === "quake"
            ? "Reverse on white"
            : "Parry again!",
      );
      return;
    }
    this.say(
      source?.kind === "duelist"
        ? "Guard broken  ·  Strike three times"
        : this.storm
          ? "Perfect parry  ·  Hit the head"
          : "Perfect parry  ·  Strike back!",
    );
  }
  private bindBlades(u: Unit, reach = 2.05) {
    const h = this.hero;
    if (this.dash && this.dash.id !== u.id) return;
    const face = dist(u, h) > 0.1 ? angle(h, u) : h.face;
    const from = pos(u);
    const plant = this.limit(shift(h, reach, face));
    const to =
      dist(plant, h) > reach - 0.25 ? plant : this.limit(shift(h, reach, angle(h, origin)));
    Object.assign(u, to);
    u.face = angle(u, h);
    h.face = angle(h, u);
    this.clash = { id: u.id, from, time: 0 };
    // Rebase an in-flight counter on the actual crossing of the blades.
    if (this.dash) {
      this.dash.from = pos(h);
      this.dash.time = 0;
    }
  }
  canReverse(e: Echo) {
    return (
      !this.dash &&
      !e.harmless &&
      !e.fired &&
      !e.counter &&
      e.delay - e.time <= 0.27 &&
      this.inPath(e, this.hero)
    );
  }
  evade(target: Point, directed = true) {
    if ((this.dash && !this.danger) || this.result !== "fight" || this.decided) return false;
    if (this.recovery > 0 && !this.echoes.some((e) => this.canReverse(e))) return false;
    const dest = this.limit(pos(target));
    if (dist(dest, this.hero) < 0.28) return false;
    this.feint.reset();
    this.opening = undefined;
    this.stagedSky = undefined;
    this.focus = 0;
    this.drawTime = 0;
    this.holdingNext = false;
    this.marks = [];
    this.buffered = false;
    this.queued = undefined;
    this.trail = [pos(this.hero)];
    this.strikes = 0;
    this.learn(dest);
    this.effect("dodge", this.hero);
    for (const echo of this.echoes) {
      // Commit the reversal on input. Its outcome must survive the next render frame.
      if (this.canReverse(echo)) echo.counter = true;
    }
    this.go(dest, 0);
    this.dash!.directed = directed;
    this.recovery = this.memory || this.run.assist ? 0 : this.mod(15) ? 0.3 : 0.6;
    return true;
  }
  learn(dest: Point) {
    if (!this.watching) return;
    this.walkFrom = undefined;
    const d = dist(this.hero, dest);
    if (!d) return;
    const dir = {
      x: (dest.x - this.hero.x) / d,
      z: (dest.z - this.hero.z) / d,
    };
    this.repetitions =
      this.escape && this.escape.x * dir.x + this.escape.z * dir.z > 0.73
        ? this.repetitions + 1
        : 1;
    this.escape = dir;
    this.watching = false;
  }
  onLine(a: Point, b: Point, r: number) {
    return nearLine(this.hero, a, b) < r;
  }
  inPath(e: Echo, p: Point) {
    return (
      e.path.some((b, i) => i > 0 && nearLine(p, e.path[i - 1], b) < 0.87) ||
      !!(e.prediction && nearLine(p, e.path.at(-1)!, e.prediction) < 0.87)
    );
  }
  go(to: Point, id: number) {
    const h = this.hero;
    if (!this.hitstop || !id) h.face = angle(h, to);
    this.dash = {
      id,
      from: pos(h),
      to,
      time: 0,
      length:
        id && !this.memory
          ? slashTime(h, to)
          : 0.09 + Math.min(0.15, dist(h, to) * 0.009),
    };
  }
  next() {
    this.marks = this.marks.filter((id) => this.units.some((u) => u.id === id));
    const target = this.units.find((u) => u.id === this.marks[0]);
    if (!target) {
      this.finish();
      return;
    }
    const side = !this.strikes && this.marks.length === 1 && target === this.rival
      ? this.backcut.side(this) : 0;
    this.go(pos(target), target.id);
    if (target.kind === "coil") this.dash!.length = 0.206;
    if (target.kind === "duelist" && this.marks.length === 1) {
      const finisher = !this.strikes && this.combo === 2;
      this.dash!.length = finisher ? 0.152 : 0.115;
      if (side) {
        const { turn, exit } = this.backcut.arc(this, target, side);
        this.dash!.backcut = { turn };
        this.dash!.to = exit;
        this.dash!.length = 0.215;
      }
      if (side || (this.canFlank && target === this.rival)) {
        // Honour the opening on input. A committed flank intercepts this
        // windup even if fewer than 115 ms remain before the swing.
        this.dash!.flank = true;
        target.wind = Math.max(target.wind, this.dash!.length * this.speed);
      }
    }
  }
  finish() {
    this.dash = undefined;
    this.marks = [];
    const dodge = this.trail.length === 1;
    const shield = dodge
      ? this.run.assist || this.memory
        ? 0.27
        : 0.12
      : this.memory || this.run.assist
        ? 0.08
        : 0.04;
    if (dodge || this.strikes)
      this.hero.inv = Math.max(this.hero.inv, shield * (this.mod(6) ? 2 : 1));
    this.lock = dodge
      ? 0.1
      : this.memory
        ? this.strikes === 1
          ? 0.55
          : 0.29
        : this.strikes <= 1
          ? 0.18
          : 0.21;
    if (!this.strikes) return;
    this.formation.learn(this);
    if (this.strikes >= 2) this.linked = true;
    if (!this.copy && this.trail.length > 2 && !this.units.length && !this.arrivals) {
      this.echoes.push({
        path: this.trail.map(pos),
        time: 0,
        delay: 0.51,
        fired: false,
        harmless: true,
      });
    }
    if (this.swordExchange && !this.units.length) return;
    if (
      this.copy &&
      this.trail.length > 1 &&
      !this.judgement &&
      !(this.swordExchange && this.boss?.stun && this.trail.length === 2)
    ) {
      const delay = this.run.assist ? 1.9 : this.run.stage >= 4 ? 1.1 : 1.42;
      const sealed =
        this.units.some((u) => u.kind === "mirror") || !!(this.boss && this.secondPhase);
      const e: Echo = {
        path: this.trail.map(pos),
        time: 0,
        delay,
        fired: false,
        sealed,
        earned: this.merit.earned,
      };
      if (this.memory) {
        e.crossing = this.crosses(e.path);
        e.sealed = e.crossing;
      }
      if (!this.memory && this.escape && this.repetitions >= 2) {
        const predicted = this.limit({
          x: this.hero.x + this.escape.x * 5,
          z: this.hero.z + this.escape.z * 5,
        });
        if (dist(this.hero, predicted) > 1) e.prediction = predicted;
      }
      this.echoes.push(e);
      this.watching = true;
      this.walkFrom = undefined;
    }
  }
  hit(u: Unit, amount: number, burst = false) {
    if (u.hp <= 0 || u.kind === "coil" || u.kind === "node") return;
    const boss = u.kind === "god";
    if (boss && this.judgement) {
      this.effect("armor", u, 1.3, this.hero.face);
      return;
    }
    if (u.kind === "duelist" && !u.stun && !this.dash?.thrust) {
      this.effect("armor", u, 1.45, this.hero.face);
      // Guarding never resets an incoming swing, even on a six-target sweep.
      if (!burst) {
        if (this.throne) {
          this.throne.provoke(this, u);
        } else if (this.fox) this.fox.provoke(this, u);
        else if (!u.wind && u.swing <= 0.147) this.challenge(u, true);
        // The returning Fox catches a direct frontal cut between both
        // blades. She holds her reply once, never on each blocked attempt.
        // A glance at the end of a group sweep carries through her guard.
        if (
          firstTrial(this) && this.wave === 3 &&
          (u.pursuit !== 2 || u.crossed || (u.punished && this.hasQueuedCut)) &&
          this.dash?.id === u.id && !this.strikes && !this.marks.length &&
          (u.wind || u.crossed)
        ) {
          if (!u.crossed) {
            u.crossed = true;
            u.wind = 0.86;
            if (!u.pursuit) u.face = angle(u, this.hero);
            u.aim = this.limit(shift(u, this.reach(u), u.face));
            this.clash = { id: u.id, from: pos(u), time: 0 };
            this.effect("clash", shift(this.hero, 0.94, this.hero.face), 1, this.hero.face);
          }
          // A single cut can be withdrawn. Chaining the next cut before
          // contact leaves our blade trapped through the recovery.
          if (this.hasQueuedCut) {
            this.parryTime = 0;
            this.parryCooldown = Math.max(this.parryCooldown, 0.46);
          }
        }
        if (!this.fox?.leap && (!this.throne || u.wind)) this.say("Blocked  ·  Parry on gold");
        this.combo = this.comboTime = 0;
      }
      return;
    }
    if (boss && this.shielded) {
      this.say("Shielded  ·  Kill the mirrors");
      this.effect("armor", u);
      return;
    }
    // The Architect catches a lone blade in its off hands. Chains,
    // reversals, and parrying the cast all bypass this guard.
    if (boss && this.guarding && this.dash && !burst && !this.strikes) {
      this.effect("armor", u, 1.45, this.hero.face);
      this.say("Blocked  ·  Parry or chain");
      this.combo = this.comboTime = 0;
      return;
    }
    const single =
      !burst && !this.memory && !this.strikes && !this.marks.length && !this.dash?.thrust;
    if (this.crosscut && u.kind === "duelist" && this.fox?.reading) amount++;
    // Dodge the sweep and catch the thrust to turn all six blades back.
    // Two setup cuts and the heavy counter can take the entire last half.
    if (boss && !burst && this.counterReady) {
      this.rewardCounter();
      if (single && this.crosscut) {
        amount += 6;
        this.counter = false;
        this.effect("shatter", u, 1.4);
      }
    }
    const finish = this.crosscut
      ? "Crosscut"
      : this.combo === 2 && this.dash?.sky?.perfect
        ? "Meteor"
        : undefined;
    const predicted = !!(single && finish && finish === this.prediction);
    const before = u.hp;
    const events = strike(this, u, amount, burst, single, predicted);
    this.merit.contact(this, u, before, burst, !!(events & 1) && !predicted);
    if (u.sovereign && this.throne?.cleanOpening && u.hp < before) this.rewardCounter();
    if (single) {
      if (this.combo === 1) this.openingHit = u.id;
      this.linkedHit = this.combo === 2 && u.id === this.openingHit ? u.id : 0;
    }
    if (events & 1) {
      if (u.kind === "duelist" && (this.fox || this.throne))
        this.previousHeavy = this.dash?.riposte ? undefined : finish;
      if (predicted) this.effect("armor", u, 1.72, this.hero.face);
      if (this.dash?.riposte && u.hp < before) {
        this.feint.landed++;
        this.run.score += riposteBonus;
      } else if (this.crosscut) this.crosscuts++;
      this.effect(
        "finisher",
        u,
        this.dash?.sky ? (this.dash.sky.perfect ? 5 : 4) : this.crosscut ? 3 : 2,
        this.hero.face,
      );
      if (this.dash?.riposte) this.say("Riposte  +" + riposteBonus);
      else if (!u.summoned) this.say(this.crosscut ? "Crosscut  +250" : "Finisher  +250");
    }
    if ((this.fox || this.throne) && u.kind === "duelist" && events & 2) {
      this.secondPhase = true;
      this.effect("shatter", u, 1.45);
    }
    if (boss && events & 2) {
      this.secondPhase = true;
      this.cast = 0;
      this.bolts = [];
      this.riftTimer = this.run.duel && !this.run.assist ? 0.02 : 0.6;
      u.wind = 0;
      u.delay = this.run.duel && !this.run.assist ? 0.41 : 1.6;
      this.bossTimer = 3;
      for (const side of [-1, 1])
        this.add("mirror", {
          x: this.bounds.x * 0.71 * side,
          z: -this.bounds.z * 0.6,
        });
      this.effect("shatter", u, 3);
      this.say("Phase II  ·  Break both mirrors");
    }
    u.hit = 0.32;
    // A thrust wounds through the opening between blades. It must not
    // cancel the committed return swing or reset the opponent to idle.
    if (!boss && !this.dash?.thrust) {
      if (u.crossed) u.crossed = false;
      u.pursuit = undefined;
      u.wind = 0;
      u.delay = 0.8;
    } else if (!burst && this.strikes >= 3 && !this.marks.length && u.wind > 0) {
      u.wind = 0;
      u.delay = 1.25;
      this.say("Cast broken");
      this.run.score += 400;
    }
    const dead = u.hp <= 0;
    if (dead && this.opening?.rival === u) this.opening = undefined;
    if (!dead && this.fox && u.kind === "duelist" && !burst)
      this.fox.answered(this, u, predicted);
    if (!dead && u.sovereign && !burst) this.throne?.answered(this, u, predicted);
    this.effect(
      dead ? "kill" : u.kind === "guard" ? "armor" : "impact",
      u,
      u.kind === "god" ? 2.4 : 1,
      this.hero.face,
    );
    if (dead) {
      this.run.kills++;
      this.formation.release(u);
      if (
        u.kind === "eye" &&
        this.lanterns &&
        !this.units.some((a) => a.kind === "eye" && a.hp > 0)
      ) {
        this.arrivals = "";
        this.run.score += 1500;
        this.effect("saved", u);
        this.say("Gate sealed  ·  No reinforcements  +1,500");
      }
      // The recording stops with the Architect. The final blow should
      // never replay over the victory pose and take the last heart.
      if ((boss && this.swordExchange) || u.sovereign || this.fox) this.echoes = [];
      if (u.sovereign) this.run.score += 3000;
    }
  }
  sweep() {
    const d = this.dash!;
    const u = this.units.find((a) => a.id === d.id);
    // A reflected echo can eliminate the next target during a cut.
    if (!u && d.id) {
      this.next();
      return;
    }
    if (u !== undefined) {
      this.lastCut++;
      this.impactHeading = this.hero.face;
      this.trail.push(pos(u));
      this.marks.shift();
      const last = !this.marks.length;
      if (this.storm) {
        const before = u.hp;
        this.storm.strike(this, u);
        this.merit.contact(this, u, before, false, !!d.cross);
        if (d.cross && u.hp < before) {
          this.crosscuts++;
          this.effect("finisher", u, 3, this.hero.face);
          this.say("Crosscut  +250");
          this.run.score += 250;
        }
        this.strikes++;
        this.hero.cut = 0.24;
        this.hitstop = u.kind === "node" ? 0.035 : u.hp ? 0.08 : 0.14;
        if (!last) {
          this.next();
          return;
        }
        if (u.kind === "coil" && u.hp) {
          // Spring back clear of the jaw so the ronin stays visible between cuts.
          this.dash = {
            id: 0,
            from: pos(this.hero),
            to: d.cross?.exit ?? { x: 0, z: this.bounds.z * 0.51 },
            time: 0,
            length: 0.41,
            vault: true,
          };
          return;
        }
        this.finish();
        return;
      }
      const damage =
        (u.kind === "god" && last ? 1 + this.strikes : 1) *
        (last && this.strikes > 0 && this.mod(5) ? 2 : 1);
      if (u.wind && (d.flank ?? this.flanking(u, d.from))) {
        if ((this.throne || this.fox) && !this.run.assist)
          this.flankSide = Math.sign(Math.sin(angle(u, d.from) - u.face)) || 1;
        this.opening = undefined;
        this.fox?.open(this, u, true);
        this.throne?.open(this, u, true);
        this.combo = this.comboTime = 0;
        u.wind = u.flurry = u.swing = 0;
        u.stun = this.run.assist ? 1.65 : 1.06;
        if (d.backcut) {
          this.backcut.landed++;
          this.effect("shatter", u, 1.5, this.hero.face);
          this.say("Backcut  +" + backcutBonus);
          this.run.score += backcutBonus;
        } else {
          this.say("Flanked  ·  Guard broken");
          this.run.score += 175;
        }
      }
      if (d.thrust) this.thrusts++;
      if (!this.formation.blocks(this, u)) {
        const before = u.hp;
        // Riposte adds four to the normal four-damage crossing cut.
        this.hit(u, d.riposte ? 5 : d.backcut && d.flank ? 3 : d.thrust ? 2 : damage);
        if (last && u.hp < before) this.formation.finish(this, u);
      }
      this.hero.cut = 0.24;
      this.hitstop = this.combo === 3 ? 0.09 : u.hp > 0 ? 0.028 : last ? 0.06 : 0.035;
      if (last && u.kind === "duelist" && u.hp > 0) {
        this.hitstop = d.cross || d.backcut ? 0.115 : 0.05;
        this.hero.face = angle(this.hero, u);
        if (u.wind > 0.27 && !u.pursuit) {
          u.face = angle(u, this.hero);
          u.aim = this.limit(shift(u, this.reach(u), u.face));
        }
      }
      const bossDead = u.kind === "god" && u.hp <= 0;
      this.units = this.units.filter((a) => a.hp > 0 && !bossDead);
      if (!bossDead && this.marks.length) {
        this.next();
        return;
      }
    }
    this.finish();
  }
  burst() {
    if (this.dash || this.decided || this.run.charge < this.cost || this.result !== "fight")
      return;
    const n = this.run.charge;
    this.feint.reset();
    this.opening = undefined;
    this.stagedSky = undefined;
    this.drawTime = 0;
    this.holdingNext = false;
    this.focus = 0;
    this.marks = [];
    this.buffered = false;
    this.queued = undefined;
    this.run.charge = 0;
    const radius = this.mod(3) && n >= 6 ? 40 : 3 + n * 1.08;
    this.effect("pulse", this.hero, radius);
    if (n === 8) this.formation.shatter(this);
    if (this.storm?.head.hp) this.storm.burst(this);
    for (const u of this.units.slice()) {
      if (dist(u, this.hero) >= radius) continue;
      if (this.formation.protects(u)) this.effect("armor", u);
      else this.hit(u, 1 + Math.floor(n / 3), true);
    }
    const dead = this.boss && this.boss.hp <= 0;
    this.units = this.units.filter((a) => a.hp > 0 && !dead);
    this.bolts = [];
    this.echoes = this.echoes.filter((e) => e.sealed || e.counter);
    this.hero.inv = Math.max(this.hero.inv, this.mod(12) ? 1.32 : 0.32);
    this.hitstop = 0.09;
  }
  hurt(piercing = false) {
    if (!hurt(this, piercing)) return;
    this.feint.reset();
    this.flankUntil = 0;
    this.backcut.reset();
    if (this.dash) this.dash.flank = false;
    this.damageTaken++;
    this.opening = undefined;
    if (!this.run.life && this.mod(16) && !this.survived) {
      this.survived = true;
      this.run.life = 1;
      this.hero.inv = 1.5;
      this.effect("saved", this.hero);
      this.say("Last vow  ·  One more breath");
    }
    this.stagedSky = undefined;
    this.dash?.sky?.interrupt();
    if (this.drawReady) this.cancelInput();
    else {
      // A wound interrupts a charge, never a quick tap that was already
      // on the way when a bolt arrived.
      this.drawTime = 0;
      this.holdingNext = false;
    }
    this.chain = this.chainTime = 0;
    this.combo = this.comboTime = 0;
    this.effect("hurt", this.hero);
    if (!this.run.life) {
      this.result = "lost";
      this.marks = [];
      this.focus = 0;
    }
  }
  shoot(u: Unit, theta: number, speed: number) {
    const v = shift({ x: 0, z: 0 }, speed, theta);
    this.bolts.push({ ...pos(u), vx: v.x, vz: v.z, life: 4.4 });
  }
  // These same angles drive both the warning fan and the actual shot pattern.
  volley(u: Unit) {
    const boss = u.kind === "god",
      count = boss ? (this.secondPhase ? 16 : 12) : this.run.stage > 2 ? 3 : 1;
    const rays = Array.from({ length: count }, (_, i) => ({
      angle: u.face + (boss ? (TAU * i) / count : (i - (count - 1) / 2) * 0.24),
      speed: boss ? 5.2 : 7.6,
    }));
    if (boss && this.cast % 2 === 1)
      for (let i = 0; i < count; i++)
        rays.push({ angle: u.face + (TAU * (i + 0.5)) / count, speed: 3.35 });
    return rays;
  }
  crossfire() {
    const { hero: h, bounds: b } = this;
    for (const k of [-1, 1]) {
      const slope = k * 0.68;
      const a = Math.max(-b.x - h.x, (-k * b.z - h.z) / slope);
      const end = Math.min(b.x - h.x, (k * b.z - h.z) / slope);
      this.rifts.push({
        a: { x: h.x + a, z: h.z + a * slope },
        b: { x: h.x + end, z: h.z + end * slope },
        time: 0,
        fired: false,
      });
    }
    this.riftTimer = this.run.assist ? 3.65 : 2.85;
    this.effect("rift", h);
  }
  private challenge(u: Unit, counter = false) {
    if (this.throne) {
      this.throne.start(this, u);
      return;
    }
    if (this.fox) {
      this.fox.start(this, u);
      return;
    }
    const follow = u.flurry > 0;
    if (!follow) {
      u.punished = false;
      u.flurry = this.run.assist ? 2 : 3;
    }
    u.wind = follow ? 0.37 : counter ? 0.48 : this.run.stage === 0 ? 0.79 : 0.61;
    // The returning Fox leads with both blades on approach. A close
    // counter from rest has room for only her usual quick response.
    if (u.kind === "duelist" && firstTrial(this) && this.wave === 3 && !follow &&
        (!counter || this.strikes || dist(this.dash?.from ?? this.hero, u) > 2.5)) {
      u.pursuit = 1;
      u.flurry = 2;
      u.wind = 1.03;
    }
    u.face = angle(u, this.hero);
    u.aim = this.limit(shift(u, this.reach(u), u.face));
  }
  attack(u: Unit) {
    if (u.kind === "duelist") this.flankSide = 0;
    const boss = u.kind === "god",
      eye = u.kind === "eye";
    this.effect("fire", u, boss ? 3 : 1, u.face);
    if (eye || boss) {
      for (const ray of this.volley(u)) this.shoot(u, ray.angle, ray.speed);
      if (boss) this.cast++;
    } else {
      u.launch = pos(u);
      u.aim = this.limit(shift(u, this.reach(u), u.face));
      u.landed = false;
      const reach = u.kind === "duelist" ? 2.05 : u.kind === "guard" ? 1.86 : 1.57;
      // The blade travels the warned path. Plant the attacker's feet a
      // sword length short of the opponent instead of crossing bodies.
      u.plant = this.onLine(u, u.aim, this.bladeRadius(u))
        ? this.limit(shift(u, Math.max(0, dist(u, this.hero) - reach), u.face))
        : pos(u.aim);
      if (u.kind === "duelist") u.flurry = Math.max(0, u.flurry - 1);
      // Contact is resolved as the blade travels during the next 163 ms.
    }
    u.swing = 0.31;
    u.delay = boss ? (this.run.assist ? 1 : 0.62) : eye ? 1.3 : 0.63;
  }
  enemy(u: Unit, dt: number, clock = dt) {
    opponents(this, dt, clock, u);
  }
  specialMove(u: Unit, dt: number, clock: number) {
    u.age += dt;
    u.hit = Math.max(0, u.hit - dt);

    if (u.sovereign && this.throne) return this.throne.tick(this, u, dt);
    if (this.fox?.move(this, u, dt)) return true;
    if (u.kind === "god" && this.swordExchange && !this.shielded) {
      const broken = this.secondPhase && !this.mirrorsBroken;
      if (broken || (this.nextExchange && !u.stun && !u.wind && u.age >= 0.23 && u.delay <= dt)) {
        this.mirrorsBroken = this.secondPhase;
        this.nextExchange = false;
        this.judgement = new Judgement(this, u, this.secondPhase);
      }
      if (this.judgement) {
        this.judgement.tick(this, u, clock);
        return true;
      }
    }
    if (this.judgement) return true;
    if (u.stun > 0) {
      u.stun = Math.max(0, u.stun - dt);
      if (!u.stun && u.kind === "god") this.counter = false;
      if (!u.stun && this.fox) this.fox.disengage(this, u);
      return true;
    }
    if (u.breach !== undefined) {
      // A committed cut interrupts the advance and keeps its previewed route.
      if (this.dash && this.marks.includes(u.id)) return true;
      const t = u.breach;
      u.breach = Math.max(0, t - clock);
      if (u.breach === 0) {
        u.hp = 0;
        this.breach();
        return true;
      }
      const d = dist(u, origin);
      const edge = radius + 0.16;
      if (d > edge) {
        const move = (d - edge) * Math.min(1, clock / Math.max(clock, t - 0.56));
        u.x *= 1 - move / d;
        u.z *= 1 - move / d;
        u.step += move * 3.4;
      }
      u.face = angle(u, origin);
      return true;
    }
    return false;
  }
  resolveMove(u: Unit, events: number) {
    if (events & 1) this.challenge(u);
    if (events & 2) this.attack(u);
    if (events & 4) {
      u.landed = true;
      if (this.parryTime > 0) {
        this.perfect(u);
        return;
      }
      const life = this.run.life;
      this.hurt(u.kind === "duelist");
      if (this.run.life < life) u.punished = true;
    }
    if (events & 8) {
      this.opening = undefined;
      const follows = u.pursuit === 1;
      u.pursuit = undefined;
      if (u.crossed) u.crossed = false;
      if (this.throne) this.throne.miss(this, u);
      else if (this.fox) {
        if (!this.fox.next(this, u)) this.fox.recover(this, u);
      } else if (u.flurry) {
        this.challenge(u);
        // After a hit she can catch another committed chain. Against a
        // lone cut the second sword continues on its original line.
        if (follows) u.pursuit = 2;
      }
      else {
        u.stun = this.run.assist ? 1.6 : u.punished ? 0.16 : 0.92;
        u.delay = 0.18;
      }
    }
    if (events & 16) {
      if (u.kind === "god") this.nextExchange = true;
      u.aim = pos(this.hero);
    }
  }
  projectileHit() {
    if (this.parryTime > 0) this.perfect();
    else this.hurt(!!this.boss);
  }
  tick(real: number, dir: Point) {
    if (this.result !== "fight") return;
    this.merit.tick(real);
    this.feint.tick(real);
    this.feint.resolve(this, dir);
    if (this.clash && (this.clash.time += real) >= 0.235) this.clash = undefined;
    // Charge on the player's clock. A hold started inside a 115 ms parry
    // freeze must take exactly as long as one started in open play.
    if (this.focus || this.holdingNext) {
      this.aim.x = dir.x;
      this.aim.z = dir.z;
      if (this.drawTime) {
        this.drawTime += real;
        if (this.holdingNext && this.crossTarget?.id !== this.queued) this.cancelInput();
        else if (this.drawTime > this.drawEnd || (this.drawReady && !this.crossTarget))
          this.overdraw(this.crossTarget);
      }
    }
    if (this.hitstop > 0) {
      this.hitstop -= real;
      return;
    }
    if (this.focus) {
      this.focus += real;
      if (this.focus >= this.focusTime) this.release();
    }
    const dt = real * (this.focus ? this.focusRate : 1);
    const clock = this.memory && this.focus ? real * 0.4 : dt;
    if (this.memory) {
      const core = this.memory;
      if (core.time < 19 && core.time + clock >= 19) this.say("Ranged sentries incoming");
      if (core.time < 40 && core.time + clock >= 40) this.say("Final stand  ·  Watch the flanks");
      if (core.time < 55 && core.time + clock >= 55) this.say("Five seconds left");
      core.time += clock;
      if (core.flank && core.time >= core.flank.at) {
        if (this.units.length < 11) {
          this.add("blade", core.position(this.bounds, core.flank.angle));
          this.units.at(-1)!.breach = this.run.assist ? 4.48 : 3.58;
        }
        core.flank = undefined;
      }
      this.memory.damaged = Math.max(0, this.memory.damaged - clock);
      if (this.memory.time >= this.memory.next && this.memory.remaining > 2) this.invade();
    }
    this.time += dt;
    const h = this.hero;
    timers(this, real, dt);
    if (!this.comboTime) this.combo = 0;
    if (!this.lock && this.buffered) {
      this.buffered = false;
      this.trail = [pos(h)];
      this.next();
      // A reflected strike can remove the target before the next tap starts.
      if (!this.dash) this.stagedSky = undefined;
    }
    if (!this.dash && !this.buffered && !this.focus && this.queued !== undefined) {
      const id = this.queued;
      this.queued = undefined;
      if (this.holdingNext) {
        const elapsed = this.drawTime;
        this.holdingNext = false;
        this.begin();
        this.mark(id);
        this.drawTime = elapsed;
      } else this.quick(id || undefined);
    }
    if (!this.chainTime) this.chain = 0;
    this.backcut.start(this, dir);
    if (this.dash?.sky) {
      this.dash.sky.advance(this, dt);
    } else if (this.dash) {
      const d = this.dash;
      if (!d.time && d.id && !d.backcut && (!d.cross || this.storm)) {
        const target = this.units.find((u) => u.id === d.id);
        if (target) {
          d.to = pos(target);
          h.face = angle(h, target);
          if (target.kind === "coil") {
            const head = this.storm?.bite?.from ?? target;
            const linked = this.storm?.valid(undefined) && !this.storm.shielded;
            const side = linked ? Math.sign(h.x - head.x) || (this.lastCut % 2 ? -1 : 1) : 0;
            d.to = this.limit({ x: head.x + 1.78 * side, z: head.z + 2.44 });
            h.face = angle(d.to, head);
          }
          if (
            (target.kind === "duelist" ||
              target.kind === "god" ||
              target.kind === "guard" ||
              this.formation.protects(target)) &&
            this.marks.length === 1 &&
            !this.memory
          ) {
            // Plant in sword range before the edge makes contact. Never
            // teleport back after an impact, even on a cornered enemy.
            const side = dist(h, target) > 0.2 ? angle(target, h) : target.face;
            const reach =
              target.kind === "god"
                ? 2.62
                : target.sovereign === "warden"
                  ? 2.45
                  : this.fox || this.throne
                    ? 2.09
                    : 1.84;
            const back = this.limit(shift(target, reach, side));
            d.to =
              dist(back, target) > 1.14
                ? back
                : this.limit(shift(target, reach, angle(target, origin)));
            h.face = angle(d.to, target);
          }
        }
      }
      const arc = d.backcut ?? d.cross;
      const pivot = arc && !this.storm ? this.units.find((u) => u.id === d.id) : undefined;
      const done = pivot
        ? travel(Path.Crosscut, dt, h, d.from, d.to, pivot, d.time, d.length, arc!.turn)
        : travel(Path.Dash, dt, h, d.from, d.to, h, d.time, d.length);
      if (pivot) {
        this.limit(h);
        h.face = angle(h, pivot);
      }
      d.time = packet[6];
      if (done) {
        this.sweep();
        if (this.stagedSky) this.rise();
      }
    } else if (!this.focus && !this.decided && Math.hypot(dir.x, dir.z) > 0) {
      if (this.watching) this.walkFrom ??= pos(h);
      travel(Path.Walk, dt, h, h, dir, h, h.step);
      h.step = packet[6];
      this.limit(h);
      if (this.walkFrom && dist(h, this.walkFrom) >= 0.65) {
        this.learn({
          x: 2 * h.x - this.walkFrom.x,
          z: 2 * h.z - this.walkFrom.z,
        });
      }
    }
    const world = real * this.enemyRate;
    this.backcut.finish(this, world);
    if ((this.fox || this.throne) && this.rival && !this.dash && !h.cut)
      h.face = angle(h, this.rival);
    if (this.arrivals) {
      if (!this.units.length) this.reinforcement = Math.min(0.62, this.reinforcement);
      this.reinforcement -= world;
      if (this.reinforcement <= 0) {
        this.pack(this.arrivals);
        this.arrivals = "";
      }
    }
    if (this.storm) this.storm.tick(this, real * this.stormRate);
    else opponents(this, world, clock);
    // At running speed the narrow approach can leave sword range in a
    // few frames. Keep the earned reach for 200 ms on the same open side.
    const rival = this.rival;
    if (!rival?.wind || h.hurt || this.dash || !this.flanking(rival, h, 5.8)) this.flankUntil = 0;
    else if (dist(rival, h) <= 4.5) this.flankUntil = this.time + 0.2;
    if (this.memory) {
      this.units = this.units.filter((u) => u.hp > 0);
      if (this.focus || this.buffered)
        this.marks = this.marks.filter((id) => this.units.some((u) => u.id === id));
    }
    if (this.bolts.length) projectiles(this, world);
    this.bolts = this.bolts.filter((b) => b.life > 0);
    for (const echo of this.echoes) {
      echo.time += this.memory ? clock : this.focus ? real * 0.53 : dt;
      if (!echo.fired && echo.time >= echo.delay) {
        echo.fired = true;
        if (echo.harmless) continue;
        if (echo.counter) {
          echo.reversed = true;
          this.reversals++;
          this.effect("reverse", h, 2);
          this.formation.shatter(this);
          if (this.mod(4)) this.run.life = Math.min(this.run.max, this.run.life + 1);
          if (echo.earned) {
            this.say(echo.crossing ? "Memory saved  +1,000" : "Reversal  +500");
            this.run.score += echo.crossing ? 1000 : 500;
          } else {
            this.merit.defend(this, 500);
            this.say("Reversal  ·  Strike back!");
          }
          if (echo.crossing) this.effect("saved", origin);
          if (!this.run.endless && this.run.stage === 7 && this.rifts.some((r) => !r.fired)) {
            this.rifts = [];
            this.effect("shatter", h, 1.7);
            this.say("Choir silenced  ·  Reversal  +500");
          }
          this.run.charge = Math.min(8, this.run.charge + 2);
          if (echo.bell && this.throne && this.rival) this.throne.reverse(this, this.rival);
          else if (echo.shadow && this.fox && this.rival) this.fox.reveal(this, this.rival);
          else
            for (const u of this.units.slice()) {
              if (u.kind === "mirror" && this.inPath(echo, u)) u.hp = 1;
              if (this.inPath(echo, u)) this.hit(u, 2, true);
            }
          const dead = this.boss && this.boss.hp <= 0;
          this.units = this.units.filter((u) => u.hp > 0 && !dead);
        } else {
          if (echo.crossing) this.breach();
          if (this.inPath(echo, h)) this.hurt();
        }
        for (let i = 1; i < echo.path.length; i++) {
          const a = echo.path[i - 1],
            b = echo.path[i];
          this.effect("echo", b, 1, angle(a, b));
        }
      }
    }
    this.echoes = this.echoes.filter((e) => e.time < e.delay + 0.32);
    if (!this.run.life || this.result !== "fight") return;
    if (this.memory) {
      if (!this.memory.remaining && this.memory.integrity) {
        this.result = "clear";
        this.run.score += this.memory.integrity * 750;
        this.units = [];
        this.bolts = [];
        this.echoes = [];
        this.dash = undefined;
      }
      return;
    }
    const choir =
      !this.run.endless && !this.run.duel && this.run.stage === 7 && this.units.length > 0;
    if ((this.boss && !this.judgement) || choir) {
      if ((this.secondPhase || choir) && (this.riftTimer -= world) <= 0) {
        this.crossfire();
        if (choir) this.riftTimer = this.run.assist ? 5.8 : 4.7;
      }
      for (const r of this.rifts) {
        r.time += dt;
        if (!r.fired && r.time >= 1.15) {
          r.fired = true;
          if (this.onLine(r.a, r.b, 0.74)) this.hurt(true);
          this.effect("fire", r.b, 2);
        }
      }
      this.rifts = this.rifts.filter((r) => r.time < 1.44);
      this.bossTimer -= world;
      if (!choir && this.bossTimer <= 0 && this.units.length < 6) {
        this.bossTimer = 2.8;
        this.add("blade", { x: -this.bounds.x * 0.87, z: 0.4 });
        this.units.at(-1)!.summoned = true;
        this.add("eye", { x: this.bounds.x * 0.87, z: -0.5 });
        this.units.at(-1)!.summoned = true;
      }
    } else if (this.rifts.length) this.rifts = [];
    if (!this.units.length && !this.arrivals) {
      if (!this.gap) {
        this.bolts = [];
        this.gap = this.storm ? 1.45 : this.copy ? 1.02 : 0.68;
      }
      this.gap -= dt;
      if (this.gap <= 0) {
        this.gap = 0;
        if (this.wave === this.waves.length) {
          if (!this.echoes.some((e) => !e.fired)) {
            this.merit.clear(this);
            this.result = "clear";
          } else this.gap = 0.05;
        } else {
          this.merit.clear(this);
          this.spawn();
        }
      }
    }
  }
}
