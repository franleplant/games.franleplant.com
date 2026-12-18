import type { Forge } from "./forge.ts";
import { rng, type Route } from "./road.ts";

const iron = 0x373448,
  paint = 0xba4422,
  clay = 0xdaa871,
  glow = 0xffbc54;
const ice = 0xcce9ff,
  brass = 0xde9234,
  teal = 0x19696d;
const half = Math.PI / 2;

function waterStop(f: Forge, x: number, y: number, z: number, side: number) {
  // The twin bands on the reservoirs are the livery of Saint Agnes.
  for (const dz of [-5, 5]) {
    f.rod(x, y + 2, z + dz, 3.84, 12, clay, 0.38, 0, 0, 12);
    for (const h of [4, 5.25]) f.rod(x, y + h, z + dz, 3.9, 0.68, teal, 0.3, 0, 0, 12);
    f.rod(x, y + 8.1, z + dz, 4.01, 0.45, iron, 0.4, 0, 0, 12);
    f.rod(x, y + 8.7, z + dz, 0.8, 0.8, paint);
    for (let i = 0; i < 5; i++) f.box(x, y + 0.8 + i * 1.5, z + dz + 3.86, 1, 0.15, 0.2, iron);
  }
  f.box(x, y + 8.6, z, 1.1, 0.25, 10, iron);
  f.rod(x, y + 11, z, 0.12, 6.4, iron);
  f.box(x, y + 14.3, z, 0.45, 0.61, 0.45, 0xff4327, 2);
  f.quad(
    [x, y + 13.9, z],
    [x, y + 12, z],
    [x + side * 5, y + 13, z - 1],
    [x + side * 6, y + 14, z - 1],
    paint,
  );
  const j = x - side * 6;
  f.box(j, y + 1, z - 12, 6, 6, 10, paint, 0.25);
  f.box(j, y + 4.3, z - 12, 8, 0.4, 11, iron);
  f.box(j, y + 2, z - 6.98, 4.4, 1, 0.1, glow, 2);
  f.box(j, y + 3.7, z - 5.5, 6, 0.21, 3.6, teal, 0.25, 0.26);
  for (const a of [-2.7, 2.7]) f.box(j + a, y + 1, z - 4, 0.2, 5, 0.2, iron);
}

function freighter(f: Forge, x: number, y: number, z: number, side: number) {
  const base = y - 6;
  f.box(x, base + 1, z, 10, 9, 42, paint, 0.24);
  f.box(x, base + 7, z, 10.2, 5, 43, iron, 0.18);
  for (const a of [-1, 1]) {
    f.quad(
      [x + a * 5, base + 4, z + 21],
      [x, base + 4, z + 29],
      [x, base + 10, z + 33],
      [x + a * 5.2, base + 10, z + 21],
      iron,
    );
  }
  f.box(x, base + 10, z - 10, 11, 0.8, 23, clay);
  f.box(x, base + 13, z - 12, 8, 6, 11, 0xe1d2bc);
  f.box(x, base + 16, z - 12, 10, 1.2, 8, iron);
  for (let i = -3; i <= 3; i++) f.box(x + i * 1.26, base + 16, z - 7.9, 0.9, 0.59, 0.2, glow, 2);
  for (let i = 0; i < 6; i++)
    f.box(x - side * 5.14, base + 7.4, z - 14 + i * 6, 0.28, 0.64, 2.8, glow, 2);
  f.rod(x, base + 18, z - 16, 1.9, 7, paint);
  f.rod(x, base + 21, z - 16, 2, 1.6, iron);
  f.rod(x, base + 17, z + 10, 0.21, 16, clay);
  f.box(x, base + 22, z + 10, 8, 0.27, 0.3, clay);
  f.beam(x, base + 23, z + 10, x, base + 11, z + 26, 0.08, iron);
  f.box(x, base + 25, z + 10, 0.46, 0.42, 0.46, 0xff3c29, 2);
}

function fir(f: Forge, x: number, y: number, z: number, size: number) {
  f.box(x, y, z, 0.62, 9, 0.62, iron);
  for (let k = 0; k < 3; k++) {
    const top = y + size * (0.61 + k * 0.19);
    const w = size * (0.21 - 0.038 * k);
    const h = top - size * 0.44;
    for (let j = 0; j < 4; j++) {
      const a = j * half;
      const b = a + half;
      f.quad(
        [x + w * Math.cos(a), h, z + w * Math.sin(a)],
        [x + 0.05 * Math.cos(a), top, z + 0.05 * Math.sin(a)],
        [x + 0.05 * Math.cos(b), top, z + 0.05 * Math.sin(b)],
        [x + w * Math.cos(b), h, z + w * Math.sin(b)],
        k === 2 ? ice : j % 2 ? 0x164457 : 0x236174,
      );
    }
  }
}

// Stone conduits span the highway in the final approach to the spring.
function aqueduct(f: Forge, x: number, y: number, z: number) {
  const arch = 0xd1a17a;
  for (const side of [-1, 1]) {
    f.box(x + side * 30, y + 4, z, 30, 19, 5, arch, 0.21);
    f.box(x + side * 14, y + 9, z, 3.66, 0.77, 5.78, clay, 0.22);
    f.box(x + side * 15.5, y + 6, z + 2.7, 1.6, 5, 0.12, teal);
    for (let j = 0; j < 6; j++) {
      const a = (half * j) / 6,
        b = (half * (j + 1)) / 6;
      const start = x + side * 12.6 * Math.cos(a),
        end = x + side * 12.6 * Math.cos(b);
      const low = y + 8.9 + 3 * Math.sin(a),
        high = y + 8.9 + 3 * Math.sin(b);
      f.quad(
        [start, low, z + 2.55],
        [end, high, z + 2.55],
        [end, y + 13.4, z + 2.55],
        [start, y + 13.4, z + 2.55],
        j % 2 ? arch : clay,
      );
      f.quad(
        [start, low, z + 2.55],
        [end, high, z + 2.55],
        [end, high, z - 2.55],
        [start, low, z - 2.55],
        0x694c4c,
      );
    }
    for (let j = 0; j < 3; j++) {
      const u = x + side * (19 + j * 7);
      f.box(u, y + 4, z + 2.76, 5, 17, 0.38, 0x258fa6, 0.71);
      f.box(u - 1.4, y + 4, z + 3, 0.31, 17, 0.07, ice, 0.38);
    }
  }
  f.box(x, y + 14, z, 90, 0.8, 5.6, 0xf2ce9e);
  f.box(x, y + 14.8, z, 90, 0.84, 4, teal, 0.54);
  f.box(x, y + 12, z + 2.68, 1.56, 3.6, 0.82, brass, 0.62);
}

// Bake props with the terrain so the extra detail adds no draw calls.
// This random stream is independent of encounter layout and pickups.
export function scenery(f: Forge, route: Route, s0: number, length: number, id: number) {
  const region = route.region;
  const roll = rng(17173 * id + 67);
  const mid = s0 + length / 2;
  const side = id % 2 ? 1 : -1;
  const x = route.x(mid),
    y = route.y(mid);
  if (region === 0 || region === 1 || region === 3) {
    const offset = region === 1 ? 25 : 19;
    const pole = (s: number) => route.x(s) - offset;
    const h = region === 1 ? 17 : 10;
    const base = route.y(s0);
    const k = pole(s0);
    f.box(k, base + h / 2, -s0, 0.52, h + 4, 0.52, iron, 0.19);
    f.box(k, base + h, -s0, 5, 0.42, 0.5, iron);
    for (const u of [-2, 2]) {
      f.box(k + u, base + h + 0.28, -s0, 0.44, 0.58, 0.41, region === 3 ? 0x18fbff : glow, 2);
      let last = k + u,
        high = base + h;
      for (let j = 1; j <= 4; j++) {
        const s = s0 + (j * length) / 4,
          next = pole(s) + u;
        const low = route.y(s) + h - 2.7 * Math.sin((j * Math.PI) / 4);
        f.beam(last, high, -s + length / 4, next, low, -s, 0.067, iron, 0, 4);
        high = low;
        last = next;
      }
    }
  }
  // A long hull or building can cut across a bend if placed using only its
  // centre. Keep the whole footprint beyond the furthest edge of this curve.
  function roadside(halfLength: number, offset: number) {
    let outer = side * x;
    for (let s = mid - halfLength; s <= mid + halfLength; s += 3) {
      outer = Math.max(outer, side * route.x(s));
    }
    return side * (outer + offset);
  }
  if (region === 0 && id % 3 !== 2) waterStop(f, roadside(18, 25), y, -mid, side);
  if (region === 1 || region === 3) {
    const metal = region === 1 ? paint : iron;
    for (const a of [-1, 1]) {
      const px = x + side * 20 + a * 2.2;
      f.box(px, y + 5, -mid, 0.62, 18, 0.72, metal, 0.28);
      f.box(px, y + 13, -mid, 0.94, 1.1, 0.86, region === 1 ? glow : 0x4afffc, 2);
      f.beam(px, y, -mid, x + side * 20 - a * 2.2, y + 10, -mid, 0.19, metal);
    }
    f.box(x + side * 20, y + 10, -mid, 8, 0.64, 0.8, metal);
    if (region === 3) {
      for (let j = 0; j < 4; j++)
        f.rod(x + side * 20, y + 10 + j * 1.5, -mid, 3.9 - j * 0.58, 0.28, 0x1fb9ef, 2);
    }
  }
  if (region === 2) freighter(f, roadside(33, 22), y, -mid, side);
  if (region === 4) {
    for (let j = 0; j < 11; j++) {
      const s = s0 + length * roll();
      fir(f, route.x(s) + (j % 2 ? 1 : -1) * (17 + roll() * 12), route.y(s), -s, 6 + roll() * 15);
    }
  }
  if (region === 5) aqueduct(f, route.x(s0 + 26), route.y(s0 + 26), -s0 - 26);
}
