// Layout of the repr(C) Flight in engine.rs. All bodies use x,y,z,vx,vy,vz.
export const F = {
  tick: 0,
  x: 1,
  y: 2,
  vx: 3,
  vy: 4,
  hull: 5,
  cooldown: 6,
  shield: 7,
  score: 8,
  coreX: 9,
  coreY: 10,
  hp: 11,
  stage: 12,
  locked: 13,
  pulse: 14,
  age: 15,
  transition: 16,
  won: 17,
  shots: 18,
  leaders: 210,
  swarm: 234,
} as const;
export const loads = [2048, 16384, 65536, 262144, 1048576];
export const capacity = 1048576;
export const health = (stage: number) => 420 + stage * 160;
export const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

export interface Engine {
  name: "Rust / Wasm" | "JavaScript";
  data: Int32Array;
  step: (count: number, dx: number, dy: number, pulse: number, radius?: number) => void;
}

export function reset(data: Int32Array, count: number) {
  if (!loads.includes(count)) throw new RangeError("Unknown swarm size");
  data.fill(0, 0, F.swarm);
  data[F.hull] = 6;
  data[F.hp] = health(1);
  data[F.stage] = 1;
  for (let i = 0; i < count; i++) {
    const p = F.swarm + i * 6;
    const seed = Math.imul(i, 0x5f356495);
    data[p] = (i < count / 2 ? 1 : -1) * (1500 + (seed & 1023));
    data[p + 1] = ((seed >> 10) & 2047) - 1024;
    data[p + 2] = 3600 + ((seed >> 20) & 2047);
    data[p + 3] = data[p + 4] = data[p + 5] = 0;
  }
}

export async function rust(bytes: Uint8Array<ArrayBuffer>): Promise<Engine> {
  const { instance } = await WebAssembly.instantiate(bytes);
  const { memory, state, step } = instance.exports as {
    memory: WebAssembly.Memory;
    state: () => number;
    step: Engine["step"];
  };
  return {
    name: "Rust / Wasm",
    data: new Int32Array(memory.buffer, state(), F.swarm + capacity * 6),
    step,
  };
}

function wave(time: number) {
  const t = (Math.trunc(time) % 256) - 128;
  return (t * (128 - Math.abs(t))) >> 2;
}

// Same fixed-point arithmetic, clock and memory traffic as the Rust tick.
export function javascript(): Engine {
  const f = new Int32Array(F.swarm + capacity * 6);
  function hit(x: number, y: number, z: number, radius: number) {
    if (!f[F.shield] && Math.abs(z) < 90 && x * x + y * y < radius * radius) {
      f[F.hull]--;
      f[F.shield] = 90;
    }
  }
  function step(count: number, dx: number, dy: number, pulse: number, radius = 0) {
    if (f[F.hull] <= 0 || f[F.won]) return;
    f[F.tick]++;
    f[F.age]++;
    f[F.vx] = (Math.trunc((dx * 38) / 100) + f[F.vx] * 3) / 4;
    f[F.vy] = (Math.trunc((dy * 28) / 100) + f[F.vy] * 3) / 4;
    f[F.x] = clamp(f[F.x] + f[F.vx], 1160);
    f[F.y] = clamp(f[F.y] + f[F.vy], 600);
    f[F.shield] = Math.max(0, f[F.shield] - 1);
    f[F.cooldown] = Math.max(0, f[F.cooldown] - 1);
    f[F.pulse] = Math.max(0, f[F.pulse] - 1);
    if (pulse && !f[F.cooldown] && !f[F.transition]) {
      f[F.pulse] = f[F.shield] = 72;
      f[F.cooldown] = 360;
    }
    if (f[F.transition] > 0 && --f[F.transition] === 0) {
      if (f[F.stage] === 3) {
        f[F.won] = 1;
        f[F.score] += f[F.hull] * 500;
        return;
      }
      f[F.stage]++;
      f[F.age] = 0;
      f[F.hp] = health(f[F.stage]);
      f[F.hull] = Math.min(6, f[F.hull] + 2);
      f[F.cooldown] = 0;
    }
    const t = f[F.age],
      level = f[F.stage];
    const reference = radius === 0;
    if (reference) {
      f[F.coreX] = wave((t * (level + 2)) / 6 + 128);
      f[F.coreY] = (wave((t * level) / 3 + 90) * 7) / 16;
    }
    const reach = reference ? (t >= 60 ? 395 : -1) : radius;
    const x = f[F.x] - f[F.coreX],
      y = f[F.y] - f[F.coreY];
    f[F.locked] = Number(reach > 0 && f[F.hp] > 0 && x * x + y * y < reach * reach);
    if (f[F.locked]) {
      const damage = Math.min(f[F.hp], f[F.pulse] === 72 ? 75 : 1);
      f[F.hp] -= damage;
      f[F.score] += damage * 10;
      if (reference && !f[F.hp]) {
        f[F.transition] = 112;
        f[F.score] += 2000;
        for (let p = F.shots; p < F.leaders; p += 6) f[p + 2] = 0;
      }
    }
    const period = 104 - level * 16;
    if (reference && t >= 100 && t % period === 0 && f[F.hp] > 0) {
      for (let i = -level; i <= level; i++) {
        const p = F.shots + (((t / period) * 7 + i) & 31) * 6;
        f[p] = f[F.coreX];
        f[p + 1] = f[F.coreY];
        f[p + 2] = 3600;
        f[p + 3] = Math.trunc(x / 60) + i * 5;
        f[p + 4] = Math.trunc(y / 60) + i * (((t / period) % 3) - 1) * 3;
      }
    }
    for (let p = F.shots; p < F.leaders; p += 6) {
      if (f[p + 2] > 0) {
        f[p] += f[p + 3];
        f[p + 1] += f[p + 4];
        f[p + 2] -= 60;
        if (f[F.pulse]) f[p + 2] = 0;
        else hit(f[p] - f[F.x], f[p + 1] - f[F.y], f[p + 2], 155);
      }
    }
    const cycle = 580 - level * 60;
    for (let g = 0; g < 4; g++) {
      const lead = F.leaders + g * 6,
        a = (t + (g * cycle) / 4) % cycle;
      if (a < cycle - 110 || t < 140 || f[F.transition]) {
        f[lead] = (g & 1 ? -1 : 1) * (1400 + Math.trunc((wave(t / 2 + g * 73) * 3) / 4));
        f[lead + 1] = (wave(t / 2 + g * 91) * 3) / 4;
        f[lead + 2] = 3200 + wave(t / 3 + g * 57);
        f[lead + 3] = f[F.x];
        f[lead + 4] = f[F.y];
      } else {
        f[lead] += Math.trunc((f[lead + 3] - f[lead]) / 9);
        f[lead + 1] += Math.trunc((f[lead + 4] - f[lead + 1]) / 9);
        f[lead + 2] = (cycle - a) * 45 - 1350;
      }
      if (!reference && f[lead + 2] === 0) hit(f[lead + 3] - f[F.x], f[lead + 4] - f[F.y], 0, 335);
      const dive = reference && f[lead + 2] < 1500 && !f[F.transition];
      const scatter = f[F.pulse] === 72 || f[F.transition] === 112;
      const cx = f[lead],
        cy = f[lead + 1],
        cz = f[lead + 2];
      for (let i = 0, p = F.swarm + ((g * count) / 4) * 6; i < count / 4; i++, p += 6) {
        const seed = Math.imul(i, 0x5f356495);
        const rx = (seed & 1023) - 512,
          ry = ((seed >> 10) & 1023) - 512,
          rz = ((seed >> 20) & 1023) - 512;
        const u = f[p] - cx,
          v = f[p + 1] - cy;
        f[p + 3] = (f[p + 3] * 28 + rx - u - (v >> 2)) >> 5;
        f[p + 4] = (f[p + 4] * 28 + ry - v + (u >> 2)) >> 5;
        f[p + 5] = (f[p + 5] * 26 + rz - (f[p + 2] - cz)) >> 5;
        if (scatter) {
          f[p + 3] += rx >> 1;
          f[p + 4] += ry >> 1;
          f[p + 5] += rz >> 1;
        }
        f[p] += f[p + 3];
        f[p + 1] += f[p + 4];
        f[p + 2] += f[p + 5];
        if (dive) hit(f[p] - f[F.x], f[p + 1] - f[F.y], f[p + 2], 84);
      }
    }
  }
  return { name: "JavaScript", data: f, step };
}
