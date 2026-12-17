import { Track, clamp, mix, type Mode } from "./courses.ts";
export const step = 1 / 100;
export const hulls = [
  {
    name: "Kestrel",
    spec: "Agile · tight turns",
    speed: 36,
    grip: 5.8,
    steer: 0.68,
    burst: 1.65,
  },
  {
    name: "Mako",
    spec: "Turbo · longer bursts",
    speed: 35,
    grip: 4.6,
    steer: 0.63,
    burst: 2.25,
  },
  {
    name: "Hammer",
    spec: "Fast · wide drift",
    speed: 38,
    grip: 3.9,
    steer: 0.58,
    burst: 1.55,
  },
];
export const teams = ["You", "Kiko", "Blaze", "Nox", "Mina", "Vega", "Jet"];
export const colors = [
  "#ff3b21",
  "#ffbc14",
  "#29ecba",
  "#c260ff",
  "#28baff",
  "#ff428f",
  "#bafd34",
];
export const wave = (x: number, z: number, t: number, sea: number) =>
  sea *
  (0.19 * Math.sin(0.225 * x + 0.106 * z + 1.72 * t) +
    0.12 * Math.sin(0.295 * z - 0.115 * x - 1.93 * t) +
    0.06 * Math.sin(0.56 * x + 0.28 * z - 2.7 * t));
export type Input = { steer: number; brake: boolean; turbo: boolean };
export const neutral: Input = { steer: 0, brake: false, turbo: false };
export type Signal =
  | "turbo"
  | "jump"
  | "wake"
  | "land"
  | "link"
  | "hit"
  | "lap"
  | "finish"
  | "ready"
  | "pass"
  | "bump"
  | "perfect";
export type Wake = { s: number; x: number };
export class Boat {
  id: number;
  hull: number;
  s: number;
  x: number;
  speed = 0;
  side = 0;
  yaw = 0;
  rudder = 0;
  roll = 0;
  pitch = 0;
  y = 0;
  vy = 0;
  air = 0;
  timed = false;
  perfects = 0;
  jump: "ramp" | "wake" | null = null;
  charge = 1;
  turbo = 0;
  cd = 0;
  immune = 0;
  collision = 0;
  wakeDelay = 0;
  lastRamp = -500;
  hits = 0;
  bumps = 0;
  draft = false;
  ramps = 0;
  wakes = 0;
  links = 0;
  boosts = 0;
  lap = 0;
  lapStart = 0;
  splits: number[] = [];
  finish = 0;
  trail: Wake[] = [];
  constructor(id: number, hull: number) {
    this.id = id;
    this.hull = hull;
    this.s = id === 0 ? -12 : -Math.floor((id - 1) / 3) * 6;
    this.x = id === 0 ? 0 : (((id - 1) % 3) - 1) * 9 + (id > 3 ? 4 : -4);
  }
}
export type Sample = [number, number, number, number, number, number, number];
export function snapshot(b: Boat): Sample {
  return [b.s, b.x, b.y, b.yaw, b.roll, b.pitch, b.turbo].map(
    (v) => Math.round(v * 100) / 100,
  ) as Sample;
}
export function playback(
  ghost: Sample[],
  time: number,
  finish?: number,
): Sample | undefined {
  if (finish != null && time >= finish)
    return time === finish ? ghost.at(-1) : undefined;
  const i = Math.floor(time * 10),
    p = ghost[i],
    q = ghost[i + 1];
  if (!p || !q) return;
  const span = finish && i === ghost.length - 2 ? finish * 10 - i : 1;
  return p.map((a, n) => mix(a, q[n], (time * 10 - i) / span)) as Sample;
}
export class Race {
  track: Track;
  laps: number;
  boats: Boat[];
  mode: Mode;
  time = 0;
  frame = 0;
  events: Signal[] = [];
  tapes: Sample[][];
  highlight = 0;
  get record() {
    return this.tapes[0];
  }
  player: Boat;
  bestRank = 7;
  constructor(track: Track, mode: Mode, hull: number) {
    this.track = track;
    this.mode = mode;
    this.laps = mode === "tour" ? track.config.laps : mode === "ghost" ? 1 : 2;
    this.boats = Array.from(
      { length: mode === "tour" ? 7 : 1 },
      (_, i) => new Boat(i, i === 0 ? hull : i % 3),
    );
    this.player = this.boats[0];
    this.boats.forEach((b) => {
      const p = track.at(b.s, b.x);
      b.y = wave(p.x, p.z, 0, track.config.sea);
    });
    this.tapes = this.boats.map((b) => [snapshot(b)]);
  }
  get distance() {
    return this.track.length * this.laps;
  }
  get rank() {
    const p = this.player;
    return (
      1 +
      this.boats.filter(
        (b) =>
          b !== p && (b.finish ? !p.finish || b.finish < p.finish : b.s > p.s),
      ).length
    );
  }
  get challenge() {
    const p = this.player,
      c = this.track.config;
    return c.task === "clean" ? p.hits : p[c.task];
  }
  get gold() {
    return this.distance / (this.mode === "daily" ? 36 : 37);
  }
  get silver() {
    return this.distance / 34;
  }
  get medals() {
    if (!this.player.finish) return 0;
    const c = this.track.config;
    if (this.mode !== "tour") {
      const time = Math.round(this.time * 100);
      return (
        1 +
        Number(time <= Math.round(this.silver * 100)) +
        Number(time <= Math.round(this.gold * 100))
      );
    }
    return (
      1 +
      Number(this.rank <= 3) +
      Number(this.rank === 1) +
      Number(
        c.task === "clean"
          ? this.challenge <= c.target
          : this.challenge >= c.target,
      )
    );
  }
  // Each rival chooses a line from the next few seconds of racing.
  // No changes to their engine speed based on the player's position.
  pilot(b: Boat): Input {
    const t = this.track,
      id = b.id;
    const look = 10 + b.speed * 0.58;
    const turn = t.at(b.s + look).k;
    const lane = (id - 3.5) * 2 + Math.sin(b.s * 0.018 + id * 2) * 3;
    let target = clamp(turn * 330 + lane, -t.width + 4, t.width - 4);
    const ramp = t.jumps.find((g) => {
      const d = t.delta(b.s, g.s);
      return d > 0 && d < 62 && Math.sin(id * 5 + g.s + b.lap) > -0.23;
    });
    if (ramp) target = ramp.x;
    for (const rival of this.boats) {
      const gap = t.delta(b.s, rival.s);
      if (gap > 0 && gap < 13 && Math.abs(target - rival.x) < 3.4)
        target = rival.x + (b.x < rival.x ? -4 : 4);
    }
    for (const h of t.hazards) {
      const gap = t.delta(b.s, h.s);
      if (gap > -1 && gap < 38 && Math.abs(target - h.x) < 6)
        target = h.x + (b.x < h.x ? -6 : 6);
    }
    const desired =
      (clamp(target, -t.width + 2, t.width - 2) - b.x) * 0.076 -
      b.side * 0.026 +
      turn * b.speed * 0.103;
    return {
      steer: clamp(desired, -1, 1),
      brake: false,
      turbo:
        Math.abs(turn) < 0.013 &&
        b.cd === 0 &&
        b.charge >= 1 &&
        this.time > 3 + id * 1.84 &&
        b.speed > 24,
    };
  }
  tick(input: Input) {
    this.events.length = 0;
    if (this.player.finish) return;
    this.frame++;
    this.time = this.frame * step;
    for (const b of this.boats)
      if (!b.finish) this.drive(b, b.id ? this.pilot(b) : input);
    for (const a of this.boats)
      for (const b of this.boats)
        if (a.id < b.id && !a.finish && !b.finish) this.contact(a, b);
    if (this.frame % 10 === 0 || this.player.finish)
      for (const boat of this.boats) this.tapes[boat.id].push(snapshot(boat));
    if (
      this.events.includes("perfect") ||
      (!this.highlight && this.events.includes("jump"))
    )
      this.highlight = this.time;
    if (this.rank < this.bestRank && this.time > 2) {
      this.bestRank = this.rank;
      this.events.push("pass");
    }
  }
  contact(a: Boat, b: Boat) {
    const dx = b.x - a.x,
      ds = this.track.delta(a.s, b.s);
    if (
      Math.abs(dx) >= 2.5 ||
      Math.abs(ds) >= 5.4 ||
      Math.abs(a.y - b.y) > 1.45
    )
      return;
    const distance = Math.hypot(dx / 2.5, ds / 5.4);
    if (distance >= 1) return;
    const dir = dx >= 0 ? 1 : -1;
    const push = dir * (1 - distance) * 0.85;
    a.x -= push;
    b.x += push;
    if (!a.collision && !b.collision) {
      a.bumps++;
      b.bumps++;
      a.collision = b.collision = 0.36;
      const force = dir * clamp((a.side - b.side) * dir * 0.6 + 3, 3, 10);
      a.side -= force;
      b.side += force;
      const impulse = clamp((b.speed - a.speed) * 0.24, -3, 3);
      a.speed += impulse;
      b.speed -= impulse;
      if (!a.id) this.events.push("bump");
    }
  }
  drive(b: Boat, input: Input) {
    const t = this.track,
      dt = step,
      p = t.at(b.s, b.x),
      c = t.config,
      h = hulls[b.hull];
    const signal = (s: Signal) => {
      if (!b.id) this.events.push(s);
    };
    const decay = (n: number) => Math.max(n - dt, 0);
    b.immune = decay(b.immune);
    b.wakeDelay = decay(b.wakeDelay);
    b.turbo = decay(b.turbo);
    b.collision = decay(b.collision);
    b.cd = decay(b.cd);
    if (input.turbo && b.charge >= 1 && !b.turbo) {
      b.timed = !!b.air && b.vy <= 0;
      b.charge -= 1;
      b.turbo = h.burst;
      b.boosts++;
      b.cd = b.id ? 4.9 + (1 - c.pace) * 14 : 0;
      signal("turbo");
    }
    const gain = (amount: number) => {
      if (b.charge < 1 && b.charge + amount >= 1) signal("ready");
      b.charge = Math.min(2, b.charge + amount);
    };
    const launch = (kind: "ramp" | "wake") => {
      b.jump = kind;
      b.air = 0.001;
      b.vy = (kind === "ramp" ? 10.6 : 5.8) + b.speed * 0.063;
      b.timed = false;
      if (kind === "ramp") {
        b.lastRamp = b.s;
        signal("jump");
      } else {
        b.wakeDelay = 2.1;
        signal("wake");
      }
    };
    b.draft = false;
    for (const boat of this.boats) {
      if (b === boat || boat.finish) continue;
      const gap = t.delta(b.s, boat.s);
      if (gap < 5 || gap > 46) continue;
      const segment = boat.trail.find((pt) => t.delta(b.s, pt.s) <= 0);
      if (!segment) continue;
      const distance = Math.abs(segment.x - b.x),
        edge = 1.25 + 0.23 * gap;
      if (distance < edge) b.draft = true;
      if (
        !b.air &&
        b.speed > 18 &&
        gap > 8 &&
        !b.wakeDelay &&
        Math.abs(distance - edge) < 0.64
      )
        launch("wake");
    }
    gain(dt * (0.045 + (b.draft ? 0.17 : 0)));
    // Rudder angle controls hull heading. Lateral water resistance aligns
    // velocity with the keel, while a turn pulls the boat to the outside.
    const brake = input.brake && !b.air;
    b.rudder = mix(
      b.rudder,
      clamp(input.steer, -1, 1),
      dt * (input.steer ? 9 : 14),
    );
    const wanted =
      b.rudder * h.steer * (brake ? 1.38 : 1) * (b.turbo ? 0.88 : 1);
    b.yaw = mix(b.yaw, wanted, dt * (b.air ? 3.2 : 8));
    const pace = b.id
      ? ((c.pace + 0.012) * (0.99 - (b.id - 1) * 0.027) * 36) / h.speed
      : 1;
    const maximum = (brake ? 16 : h.speed * pace) + (b.turbo ? 15 : 0);
    const accel = b.turbo ? 14 : 9;
    const thrust = b.speed > maximum ? (brake ? -24 : -8) : accel;
    b.speed +=
      dt *
      (clamp(
        (maximum - b.speed) * 2,
        Math.min(thrust, 0),
        Math.max(thrust, 0),
      ) -
        b.yaw * b.yaw * 5 +
        (b.draft ? 1.8 : 0));
    const drift = b.speed * Math.sin(b.yaw);
    const grip = (brake ? 9 : h.grip) * (b.air ? 0.25 : 1);
    const slide = (b.id ? 0.28 : 0.36) * p.k * b.speed * b.speed;
    b.side += dt * ((drift - b.side) * grip - slide);
    const oldS = b.s;
    b.x += dt * b.side;
    b.s +=
      (dt *
        Math.sqrt(
          Math.max(
            0.4 * b.speed * b.speed,
            b.speed * b.speed - b.side * b.side,
          ),
        )) /
      clamp(1 - p.k * b.x, 0.81, 1.22);
    const hit = () => {
      if (!b.immune) {
        b.hits++;
        b.speed *= 0.67;
        b.turbo = 0;
        b.immune = 0.7;
        signal("hit");
      }
    };
    if (Math.abs(b.x) > t.width) {
      const dir = Math.sign(b.x);
      b.x = t.width * dir;
      b.side = -dir * Math.max(7, Math.abs(b.side) * 0.52);
      b.yaw = -dir * 0.26;
      hit();
    }
    const ground = wave(p.x, p.z, this.time, c.sea);
    let rampHeight = 0;
    for (const r of t.jumps) {
      const d = t.delta(b.s, r.s);
      if (
        Math.abs(b.x - r.x) < 5.2 &&
        d < 10 &&
        d >= -0.7 &&
        b.s - b.lastRamp > 18 &&
        !b.air
      ) {
        rampHeight = (10 - d) * 0.14;
        if (d <= 0 && b.speed > 12) launch("ramp");
      }
    }
    for (const hazard of t.hazards) {
      const d = t.delta(b.s, hazard.s);
      if (Math.abs(d) < 3.45 && Math.abs(b.x - hazard.x) < 3.9 && b.y < 2.2) {
        const dir = b.x > hazard.x ? 1 : -1;
        b.side = dir * 10;
        b.yaw = dir * 0.18;
        b.x = hazard.x + dir * 3.94;
        hit();
      }
    }
    if (b.air) {
      b.air += dt;
      b.vy -= 24 * dt;
      b.y += b.vy * dt;
      if (b.vy < 0 && b.y <= ground) {
        b.y = ground;
        if (b.jump === "ramp") b.ramps++;
        if (b.jump === "wake") b.wakes++;
        if (b.turbo) {
          b.links++;
          gain(0.3);
          if (b.timed) {
            b.perfects++;
            b.turbo += 0.7;
            b.speed += 3;
            signal("perfect");
          } else signal("link");
        }
        gain(b.jump === "ramp" ? 1 : 0.68);
        b.air = 0;
        b.vy = -2;
        b.jump = null;
        signal("land");
      }
    } else {
      b.vy += dt * ((ground + rampHeight - b.y) * 290 - b.vy * 22);
      b.y += dt * b.vy;
    }
    const pitch = b.air
      ? clamp(b.vy * 0.022, -0.23, 0.33)
      : clamp(
          b.vy * 0.026 + rampHeight * 0.12 + (b.turbo ? 0.06 : 0),
          -0.12,
          0.21,
        );
    b.pitch = mix(b.pitch, pitch, dt * 9);
    b.roll = mix(
      b.roll,
      -b.yaw * 0.46 + b.side * 0.003 + Math.sin(this.time * 6 + b.id) * 0.013,
      dt * 7,
    );
    if (!b.trail.length || b.s - b.trail[0].s > 1.3) {
      b.trail.unshift({ s: b.s, x: b.x });
      if (b.trail.length > 42) b.trail.pop();
    }
    if (oldS < (b.lap + 1) * t.length && b.s >= (b.lap + 1) * t.length) {
      b.lap++;
      b.splits.push(this.time - b.lapStart);
      b.lapStart = this.time;
      if (b.lap === this.laps) {
        b.finish = this.time;
        signal("finish");
      } else signal("lap");
    }
  }
}
