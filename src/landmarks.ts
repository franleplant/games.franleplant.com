import * as T from "three";
import { Batch, V, TAU, random, halo } from "./mesh.ts";

function arch(b: Batch) {
  for (let j = 0; j < 15; j++) {
    const t = (j * Math.PI) / 14;
    b.rock(j % 3 === 1 ? 0xbd6756 : 0xe78962, 54 * Math.cos(t), 60 * Math.sin(t), 0, 10, 12, 11, j);
    b.rock(0x4eae50, 54 * Math.cos(t), 60 * Math.sin(t) + 8, 0, 9, 4, 11, j);
  }
}
function mesa(b: Batch, h: number) {
  const bands = [0x973e2d, 0xa83b20, 0xf79d54, 0xde662f, 0xae4625, 0xf8b15b, 0x92261d, 0xffba65];
  for (let i = 0; i < 8; i++) {
    const r = 14 - i * 0.6;
    b.cyl(bands[i], 0, (h * (i + 0.5)) / 8, 0, r - 0.45, r, h / 8 + 0.1, 8);
  }
  b.cyl(0x852d1e, 0, h, 0, 11, 10, 2, 8);
}
function turbine(b: Batch, h: number) {
  b.cyl(0xfff4e9, 0, h / 2, 0, 0.82, 1.9, h);
  b.cyl(0xea4b23, 0, 3, 0, 1.87, 2, 5);
  const fan = new Batch();
  for (let i = 0; i < 3; i++) {
    const a = (TAU * i) / 3;
    const p = (r: number, s: number) =>
      V(r * Math.sin(a) + s * Math.cos(a), r * Math.cos(a) - s * Math.sin(a), 0);
    fan.faces(
      [p(0, -0.6), p(0, 0.75), p(16, 1.42), p(21, 0.49), p(21, -0.2), p(16, -0.36)],
      [0, 1, 2, 0, 2, 5, 5, 2, 3, 5, 3, 4],
      0xf4f5ff,
    );
    fan.faces([p(21, -0.2), p(21, 0.49), p(24, 0)], [0, 1, 2], 0xff3922);
  }
  fan.ball(0xe8eefa, 0, 0, 0, 1.8, 1.8, 2.2);
  const rotor = fan.mesh();
  rotor.position.set(0, h, 2.1);
  return rotor;
}
function glacier(b: Batch, h: number) {
  for (let i = 0; i < 5; i++) {
    const x = i * 5.5 - 11,
      top = h * (1 - Math.abs(x) / 23);
    b.cyl(i % 2 ? 0x8eeeee : 0x42b7e7, x, top / 2, i - 2, 4, 10, top, 6, 0, i, -x * 0.024);
    b.rock(0xe4f3ff, x + x * 0.012 * top, top, i - 2, 5, 7, 6, i);
  }
}
function volcano(b: Batch, h: number) {
  b.cyl(0x32233d, 0, h / 2, 0, 7, 25, h, 12);
  b.cyl(0x110d2e, 0, h * 0.27, 0, 16, 29, h * 0.54, 12);
  const lava = new Batch();
  lava.cyl(0xffac21, 0, h, 0, 7.1, 7.7, 2, 12);
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8;
    const p = (r: number, y: number) => V(r * Math.sin(a), y, r * Math.cos(a));
    lava.pole(0xff4300, p(7.6, h), p(24, h * 0.12), 0.88, 0.24);
  }
  const m = lava.mesh(new T.MeshBasicMaterial({ vertexColors: true }), false);
  const lamp = halo(0xff5914, 58, 1);
  lamp.position.y = h + 2;
  m.add(lamp);
  return m;
}
function shard(b: Batch, h: number) {
  b.cyl(0x18113f, 0, h * 0.48, 0, 10, 2, h * 0.59, 5);
  b.cyl(0x291647, 0, h * 0.93, 0, 0, 10, h * 0.29, 5);
  const bands = new Batch();
  for (let i = 0; i < 3; i++)
    bands.cyl(
      i === 0 ? 0x69fff8 : 0xf54ffe,
      0,
      h * 0.75 - i * 2,
      0,
      10.23 - i * 0.4,
      10.23 - i * 0.4,
      1,
      5,
    );
  return bands.mesh(new T.MeshBasicMaterial({ vertexColors: true }), false);
}
export function landmarks(root: T.Group, course: number, distance: number) {
  const builders: ((b: Batch, height: number) => T.Mesh | void)[] = [
    arch,
    mesa,
    turbine,
    glacier,
    volcano,
    shard,
  ];
  const build = builders[course - 3];
  const rotating: T.Mesh[] = [],
    floating: T.Mesh[] = [];
  if (build) {
    const rand = random(422 + course);
    for (let i = 0, z = -145; z > -distance - 160; i++, z -= build === arch ? 370 : 85 + rand() * 56) {
      const b = new Batch(),
        h = build === turbine ? 36 + rand() * 12 : 36 + rand() * 43;
      const detail = build(b, h);
      const m = b.mesh();
      m.position.set(build === arch ? 0 : (i % 2 ? -1 : 1) * (build === volcano ? 71 : 56), 0, z);
      if (detail) m.add(detail);
      if (detail && build === turbine) rotating.push(detail);
      if (build === shard) floating.push(m);
      root.add(m);
    }
  }
  return (t: number) => {
    rotating.forEach((m, i) => (m.rotation.z = t * 1.4 + i));
    floating.forEach((m, i) => {
      m.position.y = 2 + Math.sin(t + i) * 4;
      m.rotation.y = i + t * 0.22;
    });
  };
}
