import * as kernel from "./engine.wasm";
import type { Fight, Kind, Point, Unit } from "./combat.ts";

// Synchronous, non-reentrant scratch buffers. Fight owns persistent state so
// saved games, HUD, photo mode and multiple simultaneous replays stay isolated.
type Core = {
  memory: WebAssembly.Memory;
  version(): number;
  palette(): number;
  limbs(n: number): void;
  deform(
    count: number,
    dt: number,
    weight: number,
    effort: number,
    speed: number,
    turn: number,
  ): void;
  packet(): number;
  rows(): number;
  timers(real: number, dt: number): void;
  line(x: number, z: number, ax: number, az: number, bx: number, bz: number): number;
  strike(
    kind: number,
    burst: boolean,
    single: boolean,
    assist: boolean,
    phase: boolean,
    refund: boolean,
    crosscut: boolean,
    predicted: boolean,
  ): number;
  hurt(piercing: boolean, dash: number, vault: boolean, soft: boolean): number;
  parry(
    kind: number,
    wind: number,
    swing: number,
    window: number,
    landed: boolean,
    face: number,
  ): number;
  enemies(n: number, x: number, z: number, bx: number, bz: number, dt: number): void;
  bolts(n: number, x: number, z: number, dt: number): void;
  fox_pattern(round: number, blocked: number, phase: boolean, assist: boolean): number;
  travel(kind: number, dt: number): number;
};
// esbuild's binary loader supplies bytes in the self-contained arcade page.
// Node 24.11+ natively instantiates the same module for tests and replays.
export const core = (kernel.default instanceof Uint8Array
  ? new WebAssembly.Instance(new WebAssembly.Module(kernel.default)).exports
  : kernel) as unknown as Core;
if (core.version() !== 1) throw Error("Incompatible CoT kernel");
export const palette = new Float64Array(core.memory.buffer, core.palette(), 18 * 8);
export const packet = new Float64Array(core.memory.buffer, core.packet(), 32);
const row = new Float64Array(core.memory.buffer, core.rows(), 64 * 22);
const kind: Record<Kind, number> = {
  blade: 0,
  guard: 1,
  eye: 2,
  mirror: 3,
  god: 4,
  duelist: 5,
  coil: 6,
  node: 7,
};
export function parryable(f: Fight, u: Unit) {
  const a = packet;
  a[0] = u.x;
  a[1] = u.z;
  a[2] = f.hero.x;
  a[3] = f.hero.z;
  a[4] = u.aim.x;
  a[5] = u.aim.z;
  a[6] = f.bounds.x;
  a[7] = f.bounds.z;
  return !!core.parry(kind[u.kind], u.wind, u.swing, f.parryWindow * f.speed, !!u.landed, u.face);
}
export function timers(f: Fight, real: number, dt: number) {
  const a = packet,
    h = f.hero;
  a[0] = f.messageTime;
  a[1] = f.lock;
  a[2] = f.parryTime;
  a[3] = f.parryCooldown;
  a[4] = f.recovery;
  a[5] = f.comboTime;
  a[6] = f.chainTime;
  a[7] = h.inv;
  a[8] = h.cut;
  a[9] = h.hurt;
  core.timers(real, dt);
  f.messageTime = a[0];
  f.lock = a[1];
  f.parryTime = a[2];
  f.parryCooldown = a[3];
  f.recovery = a[4];
  f.comboTime = a[5];
  f.chainTime = a[6];
  h.inv = a[7];
  h.cut = a[8];
  h.hurt = a[9];
}
export function strike(
  f: Fight,
  u: Unit,
  damage: number,
  burst: boolean,
  single: boolean,
  predicted: boolean,
) {
  const a = packet,
    r = f.run;
  a[0] = u.hp;
  a[1] = u.max;
  a[2] = damage;
  a[3] = f.combo;
  a[4] = f.comboTime;
  a[5] = r.charge;
  a[6] = r.score;
  a[7] = f.strikes;
  a[8] = f.chain;
  a[9] = r.high;
  a[10] = f.chainTime;
  const events = core.strike(
    kind[u.kind],
    burst,
    single,
    r.assist,
    f.secondPhase,
    !!f.mod(7),
    f.crosscut,
    predicted,
  );
  u.hp = a[0];
  f.combo = a[3];
  f.comboTime = a[4];
  r.charge = a[5];
  f.strikes = a[7];
  if (!u.summoned) {
    r.score = a[6];
    f.chain = a[8];
    r.high = a[9];
    f.chainTime = a[10];
  }
  return events;
}
export function hurt(f: Fight, piercing: boolean) {
  const a = packet;
  a[0] = f.hero.inv;
  a[1] = f.run.life;
  if (!core.hurt(piercing, f.dash?.id ?? -1, !!f.dash?.vault, f.run.assist || !!f.memory))
    return false;
  f.hero.inv = a[0];
  f.run.life = a[1];
  f.hero.hurt = a[2];
  return true;
}

export const Path = {
  Dash: 0,
  Leap: 1,
  Retreat: 2,
  Sweep: 3,
  Thrust: 4,
  Bite: 5,
  Walk: 6,
  Crosscut: 7,
};
export function travel(
  path: number,
  dt: number,
  actor: Point & { face: number },
  from: Point,
  to: Point,
  hero: Point,
  progress: number,
  length = 0,
  reach = 0,
) {
  const a = packet;
  a[0] = from.x;
  a[1] = from.z;
  a[2] = to.x;
  a[3] = to.z;
  a[4] = hero.x;
  a[5] = hero.z;
  a[6] = progress;
  a[7] = actor.face;
  a[8] = length;
  a[9] = reach;
  const events = core.travel(path, dt);
  actor.x = a[0];
  actor.z = a[1];
  actor.face = a[7];
  return events;
}
export function opponents(f: Fight, dt: number, clock: number, only?: Unit) {
  const a = row,
    units = f.units;
  if (units.length > 64) throw RangeError("CoT unit capacity exceeded");
  const flank = !f.run.endless && f.wave === 1 && f.run.stage === 0 && !!f.rival;
  for (let i = 0; i < units.length; i++) {
    const u = units[i],
      k = i * 22;
    const skip = (only && only !== u) || f.specialMove(u, dt, clock);
    a[k] = u.x;
    a[k + 1] = u.z;
    a[k + 2] = kind[u.kind];
    a[k + 19] = +skip;
    if (skip) continue;
    a[k + 3] = u.face;
    a[k + 4] = u.age;
    a[k + 5] = u.hit;
    a[k + 6] = u.swing;
    a[k + 7] = u.wind;
    a[k + 8] = u.delay;
    a[k + 9] = u.step;
    a[k + 10] = u.launch.x;
    a[k + 11] = u.launch.z;
    a[k + 12] = (u.plant ?? u.aim).x;
    a[k + 13] = (u.plant ?? u.aim).z;
    a[k + 14] = u.aim.x;
    a[k + 15] = u.aim.z;
    a[k + 16] = +!!u.landed;
    a[k + 17] = +(!!f.dash && f.marks.includes(u.id));
    a[k + 18] = +(
      flank &&
      (u.kind === "blade" || (u.kind === "duelist" && !f.run.duel && !f.memory))
    );
  }
  core.enemies(units.length, f.hero.x, f.hero.z, f.bounds.x, f.bounds.z, dt);
  for (let i = 0; i < units.length; i++) {
    const k = i * 22,
      u = units[i];
    if (a[k + 19]) continue;
    u.x = a[k];
    u.z = a[k + 1];
    u.face = a[k + 3];
    u.swing = a[k + 6];
    u.wind = a[k + 7];
    u.delay = a[k + 8];
    u.step = a[k + 9];
    const events = a[k + 20];
    if (events) f.resolveMove(u, events);
  }
}
export function projectiles(f: Fight, dt: number) {
  const a = row,
    shots = f.bolts;
  for (let start = 0; start < shots.length; start += 224) {
    const n = Math.min(shots.length - start, 224);
    for (let i = 0; i < n; i++) {
      const b = shots[start + i],
        k = i * 6;
      a[k] = b.x;
      a[k + 1] = b.z;
      a[k + 2] = b.vx;
      a[k + 3] = b.vz;
      a[k + 4] = b.life;
    }
    core.bolts(n, f.hero.x, f.hero.z, dt);
    for (let i = 0; i < n; i++) {
      const b = shots[start + i],
        k = i * 6;
      b.x = a[k];
      b.z = a[k + 1];
      b.life = a[k + 4];
      if (a[k + 5]) {
        f.projectileHit();
        b.life = 0;
      }
    }
  }
}
