// Combat runs at 60 fixed ticks per second in a fresh WASM instance per match.
// The browser and room Worker use exactly the same engine and snapshot layout.
export type Vec = { x: number; y: number };
export type Input = Vec & { dash: boolean; overload: boolean };
export type Pilot = Vec & {
  kit: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  shield: number;
  dash: number;
  cooldown: number;
  revive: number;
};
export type Enemy = Vec & {
  boss: number;
  mini: boolean;
  runner: boolean;
  id: number;
  kind: number;
  angle: number;
  hp: number;
  maxHp: number;
  r: number;
  flash: number;
  tell: number;
};
export type Bullet = Vec & {
  id: number;
  side: number;
  angle: number;
  r: number;
};
const objectives = [
  "classic",
  "light",
  "escort",
  "intercept",
  "survive",
  "reflect",
  "hunt",
  "boss",
] as const;
export type Objective = (typeof objectives)[number];
export type Hazard = Vec & {
  id: number;
  r: number;
  tell: number;
  active: boolean;
};
export type Arc = Vec & { tx: number; ty: number; life: number };
export type Beacon = Vec & { r: number; charge: number };
export type State = {
  paired: number;
  mission: number;
  objective: Objective;
  progress: number;
  goal: number;
  remaining: number;
  integrity: number;
  current: Vec;
  beacon: Beacon | null;
  hazards: Hazard[];
  arcs: Arc[];
  time: number;
  wave: number;
  waveTime: number;
  score: number;
  combo: number;
  charge: number;
  overload: number;
  kills: number;
  status: "playing" | "won" | "lost";
  pilots: [Pilot, Pilot];
  enemies: Enemy[];
  bullets: Bullet[];
};

const statuses = ["playing", "won", "lost"] as const;

// Packed floats, little endian on WASM and all supported browsers. Only send
// populated entities, never the RNG, internal timers or stale object slots.
export function readState(bytes: ArrayBuffer): State {
  const f = new Float32Array(bytes);
  let i = 0;
  const time = f[i++],
    wave = f[i++],
    waveTime = f[i++],
    score = f[i++],
    combo = f[i++],
    charge = f[i++],
    overload = f[i++],
    kills = f[i++],
    status = statuses[f[i++]],
    count = f[i++],
    shots = f[i++];
  const base = 31 + count * 10 + shots * 6;
  const legacy = f.length === base;
  const storm = !legacy && f[base] >= 15;
  const hazardCount = legacy ? 0 : f[base + 14],
    arcCount = legacy ? 0 : f[base + 15];
  if (
    !status ||
    !Number.isInteger(count) ||
    count < 0 ||
    !Number.isInteger(shots) ||
    shots < 0 ||
    !Number.isInteger(hazardCount) ||
    hazardCount < 0 ||
    !Number.isInteger(arcCount) ||
    arcCount < 0 ||
    (!legacy &&
      (!objectives[f[base + 1]] ||
        f.length !==
          base + 16 + count + hazardCount * 6 + arcCount * 5 + Number(storm)))
  )
    throw new RangeError("Invalid Stormline snapshot");
  function pilot(): Pilot {
    return {
      kit: 0,
      x: f[i++],
      y: f[i++],
      vx: f[i++],
      vy: f[i++],
      angle: f[i++],
      hp: f[i++],
      shield: f[i++],
      dash: f[i++],
      cooldown: f[i++],
      revive: f[i++],
    };
  }
  const pilots: [Pilot, Pilot] = [pilot(), pilot()];
  const enemies: Enemy[] = [];
  const bullets: Bullet[] = [];
  for (let j = 0; j < count; j++) {
    enemies.push({
      boss: 0,
      mini: false,
      runner: false,
      id: f[i++],
      kind: f[i++],
      x: f[i++],
      y: f[i++],
      angle: f[i++],
      hp: f[i++],
      maxHp: f[i++],
      r: f[i++],
      flash: f[i++],
      tell: f[i++],
    });
  }
  for (let j = 0; j < shots; j++) {
    bullets.push({
      id: f[i++],
      side: f[i++],
      x: f[i++],
      y: f[i++],
      angle: f[i++],
      r: f[i++],
    });
  }
  // Version 2 appends a compact trailer to the original wire format. Keep the
  // prefix unchanged so two older browsers can still play classic rooms.
  const mission = legacy ? 0 : f[i++],
    objective = legacy ? "classic" : objectives[f[i++]],
    progress = legacy ? 0 : f[i++],
    goal = legacy ? 0 : f[i++],
    remaining = legacy ? 0 : f[i++],
    integrity = legacy ? 100 : f[i++],
    current = legacy ? { x: 0, y: 0 } : { x: f[i++], y: f[i++] };
  const hazards: Hazard[] = [],
    arcs: Arc[] = [];
  let beacon: Beacon | null = null;
  if (!legacy) {
    const mark = { x: f[i++], y: f[i++], r: f[i++], charge: f[i++] };
    if (mark.r > 0) beacon = mark;
    pilots[0].kit = f[i++];
    pilots[1].kit = f[i++];
    i += 2;
    for (const enemy of enemies) {
      const packed = f[i++];
      enemy.boss = packed & 7;
      enemy.mini = !!(packed & 8);
      enemy.runner = !!(packed & 16);
    }
    for (let n = 0; n < hazardCount; n++)
      hazards.push({
        id: f[i++],
        x: f[i++],
        y: f[i++],
        r: f[i++],
        tell: f[i++],
        active: !!f[i++],
      });
    for (let n = 0; n < arcCount; n++)
      arcs.push({ x: f[i++], y: f[i++], tx: f[i++], ty: f[i++], life: f[i++] });
  }
  return {
    paired: storm ? f[i++] : 0,
    mission,
    objective,
    progress,
    goal,
    remaining,
    integrity,
    current,
    beacon,
    hazards,
    arcs,
    time,
    wave,
    waveTime,
    score,
    combo,
    charge,
    overload,
    kills,
    status,
    pilots,
    enemies,
    bullets,
  };
}

export function createSim(
  wasm: BufferSource | WebAssembly.Module,
  seed = Math.random() * 0xffffffff,
  mission = 0,
  kitA = 0,
  kitB = 0,
) {
  const module =
    wasm instanceof WebAssembly.Module ? wasm : new WebAssembly.Module(wasm);
  const { memory, reset, tick, snapshot, data } = new WebAssembly.Instance(
    module,
  ).exports as {
    memory: WebAssembly.Memory;
    reset(seed: number, mission: number, kitA: number, kitB: number): void;
    tick(
      x: number,
      y: number,
      buttons: number,
      bx: number,
      by: number,
      bButtons: number,
    ): void;
    snapshot(legacy: number): number;
    data(): number;
  };
  reset(seed || 1, mission, kitA, kitB);
  const ptr = data();
  function bytes(legacy = false) {
    const length = snapshot(Number(legacy)) * 4;
    return new Uint8Array(memory.buffer.slice(ptr, ptr + length));
  }
  const read = () => readState(bytes().buffer);
  const buttons = (p: Input) => Number(p.dash) | (Number(p.overload) << 1);
  function advance(a: Input, b?: Input) {
    tick(a.x, a.y, buttons(a), b?.x ?? 0, b?.y ?? 0, b ? buttons(b) : -1);
  }
  return {
    bytes,
    read,
    advance,
    step(a: Input, b?: Input) {
      advance(a, b);
      return read();
    },
  };
}

export type Simulation = ReturnType<typeof createSim>;

// Only move entities with matching IDs. Interpolating by slot makes a dead
// enemy streak across the arena when a new one occupies the same slot.
export function interpolate(a: State, b: State, t: number): State {
  if (t >= 1 || a.wave !== b.wave || b.status !== "playing" || a.time >= b.time)
    return b;
  if (t <= 0) return a;
  const lerp = (x: number, y: number) => x + (y - x) * t;
  function smooth<T extends Vec & { angle: number }>(
    from: T | undefined,
    to: T,
  ): T {
    if (!from) return to;
    const delta = to.angle - from.angle;
    return {
      ...to,
      x: lerp(from.x, to.x),
      y: lerp(from.y, to.y),
      angle: from.angle + Math.atan2(Math.sin(delta), Math.cos(delta)) * t,
    };
  }
  function group<T extends Vec & { angle: number; id: number }>(
    from: T[],
    to: T[],
  ) {
    const byId = new Map(from.map((e) => [e.id, e]));
    return to.map((e) => smooth(byId.get(e.id), e));
  }
  return {
    ...b,
    beacon:
      a.beacon &&
      b.beacon &&
      (a.objective === "escort" || a.progress === b.progress)
        ? {
            ...b.beacon,
            x: lerp(a.beacon.x, b.beacon.x),
            y: lerp(a.beacon.y, b.beacon.y),
          }
        : b.beacon,
    time: lerp(a.time, b.time),
    paired: a.paired > b.paired ? lerp(a.paired, b.paired) : b.paired,
    waveTime: lerp(a.waveTime, b.waveTime),
    pilots: [
      smooth(a.pilots[0], b.pilots[0]),
      smooth(a.pilots[1], b.pilots[1]),
    ],
    enemies: group(a.enemies, b.enemies),
    bullets: group(a.bullets, b.bullets),
  };
}
