// Combat runs at 60 fixed ticks per second in a fresh WASM instance per match.
// The browser and room Worker use exactly the same engine and snapshot layout.
export type Vec = { x: number; y: number };
export type Input = Vec & { dash: boolean; overload: boolean };
export type Pilot = Vec & {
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
export type State = {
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
  if (
    !status ||
    !Number.isInteger(count) ||
    count < 0 ||
    !Number.isInteger(shots) ||
    shots < 0 ||
    f.length !== 31 + count * 10 + shots * 6
  )
    throw new RangeError("Invalid Stormline snapshot");
  function pilot(): Pilot {
    return {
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
  return {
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
  difficulty = 0,
) {
  const module =
    wasm instanceof WebAssembly.Module ? wasm : new WebAssembly.Module(wasm);
  const { memory, reset, tick, snapshot, data } = new WebAssembly.Instance(
    module,
  ).exports as {
    memory: WebAssembly.Memory;
    reset(seed: number, difficulty: number): void;
    tick(
      x: number,
      y: number,
      buttons: number,
      bx: number,
      by: number,
      bButtons: number,
    ): void;
    snapshot(): number;
    data(): number;
  };
  reset(seed || 1, difficulty);
  const ptr = data();
  function bytes() {
    const length = snapshot() * 4;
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
    time: lerp(a.time, b.time),
    waveTime: lerp(a.waveTime, b.waveTime),
    pilots: [
      smooth(a.pilots[0], b.pilots[0]),
      smooth(a.pilots[1], b.pilots[1]),
    ],
    enemies: group(a.enemies, b.enemies),
    bullets: group(a.bullets, b.bullets),
  };
}
