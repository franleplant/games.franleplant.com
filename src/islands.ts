import { skies } from "./skies.ts";
import { courses } from "./courses.ts";
import { landmarks } from "./landmarks.ts";
import * as T from "three";
import { Batch, TAU, V, random, halo } from "./mesh.ts";

const white = 0xfff9e7,
  navy = 0x203854,
  coral = 0xf33628;
const leaves = [0x449738, 0x72be31, 0x2a9a50, 0x9bca36, 0x147a43];
const rocks = [0x95684e, 0x765650, 0xba835c, 0xb88764, 0x6d5858];
type Random = () => number;
const pick = (rng: Random, opts: number[]) => opts[Math.floor(rng() * opts.length)];
const at = (x: number, y: number, z: number, a: number, r: number) =>
  V(x + Math.sin(a) * r, y, z + Math.cos(a) * r);
const shoreMaterial = new T.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
});

function shore(
  root: T.Group,
  x: number,
  z: number,
  r: number,
  depth: number,
  night: boolean,
  rand: Random,
) {
  const points = [],
    colors = [],
    triangles = [],
    N = 64;
  const bands = [
    [0.79, 0x007889, 0.7],
    [1.015, 0xb7ffff, 0.8],
    [1.045, 0xffffff, 0.97],
    [1.09, 0x73fff0, 0.42],
    [1.18, 0xb4ffff, 0.52],
    [1.21, 0x7ffff6, 0.4],
    [1.51, 0x16eacc, 0.0],
  ];
  for (let i = 0; i < N; i++) {
    const a = (TAU * i) / N;
    const wobble = 1 + rand() * 0.036 + Math.sin(a * 5) * 0.035;
    for (const [scale, c, alpha] of bands) {
      const s = scale * wobble;
      points.push(V(Math.sin(a) * s * r, 0.055, Math.cos(a) * s * depth));
      colors.push(...new T.Color(c).toArray(), alpha * (night ? 0.5 : 1));
      if (scale !== bands[0][0]) {
        const j = points.length - 1,
          k = (j + bands.length) % (N * bands.length);
        triangles.push(j - 1, j, k, k, k - 1, j - 1);
      }
    }
  }
  const g = new T.BufferGeometry().setFromPoints(points);
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 4));
  g.setIndex(triangles);
  const surf = new T.Mesh(g, shoreMaterial);
  surf.position.set(x, 0, z);
  surf.renderOrder = -1;
  root.add(surf);
}
function palm(b: Batch, x: number, y: number, z: number, h: number, rand: Random) {
  const a = rand() * TAU;
  let p = V(x, y - 0.24, z);
  for (let j = 1; j <= 5; j++) {
    const f = j / 5;
    const next = at(x, y + h * f, z, a, h * (0.31 * f - 0.15 * f * f));
    b.pole(j % 2 ? 0x885031 : 0xa26435, p, next, h * (0.052 - 0.021 * f), h * (0.047 - 0.023 * f));
    p = next;
  }
  for (let j = 0; j < 10; j++) {
    const angle = a + j * 2.4;
    const size = (0.55 + 0.23 * rand()) * h;
    const height = (j % 2 ? 0.25 : 0.04) + rand() * 0.16;
    const vec = V(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(size);
    const side = V(Math.cos(angle), 0, -Math.sin(angle)).multiplyScalar(size * 0.119);
    const center = p.clone().addScaledVector(vec, 0.48);
    center.y += height * size;
    const tip = p.clone().add(vec);
    tip.y += (height - 0.36) * size;
    const edge = center.clone();
    edge.y -= size * 0.092;
    const mid = edge.clone().addScaledVector(vec, 0.28);
    mid.y -= size * 0.106;
    const col = pick(rand, leaves);
    for (const f of [-1, 1]) {
      b.faces(
        [
          p,
          edge.clone().addScaledVector(side, f),
          center,
          mid.clone().addScaledVector(side, f * 0.54),
          tip,
        ],
        [0, 1, 2, 2, 1, 3, 2, 3, 4],
        col,
      );
    }
  }
  b.rock(0x754831, p.x, p.y - 0.13, p.z, 0.32, 0.24, 0.32);
}
function lighthouse(root: T.Group, b: Batch, x: number, y: number, z: number, night: boolean) {
  b.cyl(0x63535b, x, y + 0.35, z, 3.93, 4, 0.85, 16);
  b.cyl(white, x, y + 1, z, 3.64, 3.64, 0.65, 16);
  for (let i = 0; i < 5; i++) {
    const r = 3.18 - 0.268 * i;
    b.cyl(i % 2 === 0 ? white : coral, x, y + 2.95 + i * 3.4, z, r - 0.268, r, 3.41, 20);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i % 2) * 0.94;
    const p = at(x, y + 3 + i * 4, z, a, 3.12 - i * 0.309);
    b.box(navy, p.x, p.y, p.z, 0.62, 1.19, 0.28, 0, a, 0);
  }
  b.cyl(navy, x, y + 18.45, z, 2.88, 2.11, 0.67, 24);
  b.cyl(white, x, y + 18.96, z, 2.99, 2.99, 0.39, 24);
  b.cyl(navy, x, y + 19.4, z, 1.83, 1.83, 0.5, 16);
  b.cyl(night ? 0xffdd84 : 0xffebac, x, y + 20.9, z, 1.52, 1.52, 2.8, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const p = at(x, y + 19, z, a, 2.77);
    b.pole(navy, p, at(x, y + 20.21, z, a, 2.77), 0.066);
    b.pole(navy, at(x, y + 20.21, z, a, 2.77), at(x, y + 20.21, z, a + TAU / 12, 2.77), 0.074);
    if (i % 2 === 0) b.pole(navy, at(x, y + 19, z, a, 1.54), at(x, y + 22.31, z, a, 1.54), 0.105);
  }
  b.cyl(navy, x, y + 22.43, z, 2.16, 2.16, 0.28, 16);
  b.cyl(coral, x, y + 23.36, z, 0.24, 2.32, 1.72, 16);
  b.pole(navy, V(x, y + 23.6, z), V(x, y + 25.9, z), 0.087);
  const light = halo(0xffcf61, night ? 17 : 9, night ? 1 : 0.45);
  light.position.set(x - 1, y + 20.9, z + 1.25);
  root.add(light);
  b.box(white, x + 4.36, y + 1.74, z, 4.8, 3.76, 5.33);
  b.box(navy, x + 4.35, y + 1.32, z + 2.7, 1.21, 2.64, 0.15);
  for (const sign of [-1, 1])
    b.box(coral, x + 4.36 + sign * 1.33, y + 4, z, 3.36, 0.52, 6.21, 0, 0, -sign * 0.43);
}
function peak(b: Batch, x: number, y: number, z: number, r: number, h: number, rand: Random) {
  const col = pick(rand, rocks);
  b.rock(col, x, y, z, r, h, r * 0.89, rand() * TAU);
  b.rock(pick(rand, leaves), x, y + 0.77 * h, z, r * 0.78, h * 0.31, r * 0.73, rand() * TAU);
  for (let i = 0; i < 9; i++) {
    const p = at(x, y + h * (0.52 + rand() * 0.32), z, (i * TAU) / 9, r * 0.62);
    b.rock(pick(rand, leaves), p.x, p.y, p.z, 0.36 * r, 0.21 * h, 0.34 * r, i);
  }
}
function island(
  root: T.Group,
  rand: Random,
  x: number,
  z: number,
  r: number,
  h: number,
  type: string,
  night: boolean,
) {
  const b = new Batch(),
    depth = r * 0.87;
  shore(root, x, z, r, depth, night, rand);
  for (const [y, radius, top, bottom, c] of [
    [-0.54, r, 0.89, 1.1, 0xf6cf86],
    [0.85, r, 0.72, 0.94, 0xffe09a],
    [1.63, r, 0.64, 0.75, 0x82c536],
  ]) {
    b.cyl(c, 0, y, 0, radius * top, radius * bottom, y === 1.63 ? 0.69 : 1.42, 19);
    b.parts[b.parts.length - 1].scale(1, 1, 0.87);
  }
  for (let j = 0; j < 14; j++) {
    const a = rand() * TAU,
      scale = rand() * 0.12 + 0.038;
    const p = at(0, 0.49, 0, a, r * (0.82 + rand() * 0.17));
    b.rock(
      pick(rand, rocks),
      p.x,
      0.1,
      p.z * 0.88,
      r * scale,
      r * scale * (0.3 + rand()),
      r * scale,
      rand() * TAU,
    );
  }
  if (type === "beacon") {
    peak(b, 3, 1.3, -1, r * 0.58, 7.8, rand);
    lighthouse(root, b, 3, 9, -1, night);
    for (let j = 0; j < 14; j++) {
      const z = depth * 0.85 + j * 0.69;
      b.box(0xbd7740, -r * 0.35, 0.93, z, 2.94, 0.24, 0.64);
      if (j % 4 === 0)
        for (const dir of [-1, 1]) b.cyl(0x714631, -r * 0.35 + dir * 1.25, 0.67, z, 0.14, 0.14, 2.15);
    }
  } else if (h > 0) {
    for (let i = 0; i < 5; i++) {
      const a = (TAU * i) / 5;
      peak(
        b,
        Math.cos(a) * r * 0.35,
        0,
        Math.sin(a) * r * 0.28,
        r * (0.31 + rand() * 0.22),
        h * (i === 0 ? 1 : 0.3 + rand() * 0.62),
        rand,
      );
    }
  }
  for (let i = 0; i < Math.min(13, r * 0.49); i++) {
    const a = i * 2.4 + rand() * 0.51,
      d = r * (0.54 + rand() * 0.22);
    const p = at(0, d > r * 0.68 ? 1 : 1.75, 0, a, d);
    palm(b, p.x, p.y, p.z * 0.87, 3 + rand() * Math.min(6, r * 0.33), rand);
    for (let j = 0; j < 3; j++) {
      let s = rand() * 1.1 + 0.6;
      b.rock(
        pick(rand, leaves),
        p.x + rand() * 3 - 1.5,
        p.y,
        p.z * 0.87 + rand() * 3 - 1.5,
        s,
        s * 0.86,
        s,
        j,
      );
    }
  }
  const obj = b.mesh();
  obj.position.set(x, 0, z);
  root.add(obj);
}
function boat(root: T.Group, x: number, z: number, rand: Random, c: number) {
  const b = new Batch();
  b.box(navy, 0, 0.42, 0, 1.83, 0.91, 5.43);
  b.box(white, 0, 0.83, 0, 1.92, 0.58, 5.52);
  b.box(0xb4763a, 0, 1.15, 0, 1.71, 0.08, 5.11);
  b.cyl(navy, 0, 5.3, 0, 0.045, 0.091, 9.1);
  const top = V(0, 9.69, 0),
    base = V(0, 2, 0);
  for (const s of [-1, 1]) {
    const tip = V(0, 2, s * 3.31);
    const mid = V(0.48, 2, s * 1.44);
    b.faces([top, base, mid, tip], [0, 1, 2, 0, 2, 3], s < 0 ? white : c);
  }
  b.faces([V(0, 9.68, 0), V(0, 9.1, 0), V(0, 9.3, 1.54)], [0, 1, 2], coral);
  const obj = b.mesh();
  obj.position.set(x, 0, z);
  obj.rotation.y = -0.58 - rand() * 1.2;
  root.add(obj);
}
function balloon(root: T.Group, x: number, y: number, z: number, c: number) {
  const b = new Batch();
  for (let j = 0; j < 12; j++) {
    const geom = new T.SphereGeometry(1, 3, 15, (j * TAU) / 12, TAU / 12);
    b.add(geom, j % 2 ? white : c, 0, 0, 0, 6.83, 7.78, 6.83);
  }
  b.cyl(c, 0, -7.26, 0, 4.43, 1.42, 2.84, 12);
  b.box(0x995029, 0, -11.77, 0, 2.22, 1.65, 2.22);
  b.box(0x633c38, 0, -11, 0, 2.47, 0.35, 2.47);
  for (const i of [-1, 1])
    for (const j of [-1, 1]) b.pole(navy, V(i, -11, j), V(1.56 * i, -7.4, j * 1.56), 0.079);
  const obj = b.mesh();
  obj.position.set(x, y, z);
  root.add(obj);
  return obj;
}
function clouds(rand: Random, course: number) {
  const b = new Batch();
  const c = skies[course].cloud;
  for (let i = 0; i < (course >= 6 ? 17 : 54); i++) {
    const a = rand() * TAU,
      d = 230 + rand() * 253;
    const p = at(0, 25 + rand() * 65, 0, a, d);
    const r = 10 + rand() * 19;
    if (course === 8 && p.z < 0 && Math.abs(p.x / -p.z - 0.32) < 0.28) continue;
    for (let j = -3; j <= 3; j++) {
      let size = r * (0.32 + rand() * 0.45 + 0.38 * (1 - Math.abs(j) / 3));
      b.rock(
        c,
        p.x + j * r * 0.6,
        p.y + size * 0.31,
        p.z + rand() * 10,
        size,
        size * 0.74,
        size * 0.87,
        rand() * TAU,
        1,
      );
    }
    b.rock(c, p.x, p.y - r * 0.16, p.z, r * 2.5, r * 0.26, r, 0, 1);
  }
  const cloudMaterial = new T.MeshLambertMaterial({
    vertexColors: true,
    fog: false,
    emissive: skies[course].glow,
  });
  return b.mesh(cloudMaterial, false);
}
export function makeWorld(course: number, distance: number) {
  const root = new T.Group(),
    rand = random(83 + course * 16);
  const night = courses[course].night ?? false;
  const animate = landmarks(root, course, distance);
  const skyClouds = clouds(rand, course);
  root.add(skyClouds);
  const balloons: T.Mesh[] = [];
  const isle = (x: number, z: number, r: number, h: number, type = "") =>
    island(root, rand, x, z, r, h, type, night);
  if (course <= 3) {
    isle(36, -95, 23, 0, "beacon");
    isle(-58, -35, 19, 5);
    isle(13, -135, 13, 0);
    isle(-64, -173, 32, 40);
    isle(123, -221, 51, 48);
    boat(root, -24, -41, rand, 0xff5d26);
    boat(root, 13, -68, rand, 0xffc710);
    boat(root, -37, -116, rand, 0xea3129);
    balloons.push(
      balloon(root, -1, course === 3 ? 36 : 47, -150, coral),
      balloon(root, 52, 56, -241, 0xff981f),
    );
  } else {
    if (course === 5) boat(root, -26, -50, rand, 0xff4931);
    if (course === 4) balloons.push(balloon(root, -8, 45, -156, coral));
  }
  for (let i = 0; i < 44; i++) {
    const b = new Batch(),
      h = 24 + rand() * (course >= 6 ? 51 : 97),
      r = 38 + rand() * 49;
    const x = (i % 2 === 0 ? -1 : 1) * (150 + rand() * 174);
    b.rock(course >= 7 ? 0x241636 : 0x446e7c, 0, -5, 0, r, h, r, rand() * TAU);
    b.rock(
      course === 6 ? 0xc4f6ff : course >= 7 ? 0x443562 : 0x548359,
      0,
      h * 0.65,
      0,
      r * 0.77,
      h * 0.33,
      r * 0.69,
      rand() * TAU,
    );
    const m = b.mesh(undefined, false);
    m.position.set(x, 0, 150 - i * 62);
    root.add(m);
  }
  for (let d = 285; course <= 5 && d < distance + 350; d += 83 + rand() * 34) {
    for (const sign of [-1, 1]) {
      const r = 19 + rand() * 27;
      isle(
        sign * (50 + r + rand() * 22),
        -d + rand() * 41,
        r,
        16 + rand() * 61,
        rand() > 0.81 ? "beacon" : "",
      );
    }
    if (rand() > 0.49) {
      const sign = rand() > 0.5 ? -1 : 1;
      isle(sign * (44 + rand() * 10), -d - 23, 10 + rand() * 6, 0);
    }
    boat(
      root,
      (rand() > 0.5 ? 1 : -1) * (15 + rand() * 26),
      -d,
      rand,
      pick(rand, [0xed3623, 0xffbb11, 0x239bea]),
    );
    if (course !== 5 && rand() < 0.43)
      balloons.push(
        balloon(
          root,
          (rand() > 0.5 ? 1 : -1) * (45 + rand() * 61),
          54 + rand() * 38,
          -d,
          pick(rand, [coral, 0xff9d15, 0x2477e7]),
        ),
      );
  }
  const birds: T.Object3D[] = [];
  for (let i = 0; course < 6 && i < 8; i++) {
    const bird = new T.Group();
    for (const s of [-1, 1]) {
      const b = new Batch();
      b.faces(
        [
          V(0, 0, 0.4),
          V(0, 0.05, -0.08),
          V(s * 0.87, 0.31, 0.01),
          V(s * 1.69, 0.12, 0.57),
          V(s * 0.86, 0.26, 0.43),
        ],
        [0, 1, 2, 0, 2, 4, 4, 2, 3],
        white,
      );
      bird.add(b.mesh(undefined, false));
    }
    birds.push(bird);
    root.add(bird);
  }
  const fixed = root.children.filter((obj) => obj !== skyClouds && !birds.includes(obj));
  return {
    root,
    update(camera: T.Camera, t: number) {
      animate(t);
      for (const obj of fixed) {
        const d = camera.position.z - obj.position.z;
        obj.visible = d > -90 && d < 525;
      }
      skyClouds.position.z = camera.position.z;
      balloons.forEach((obj, i) => (obj.rotation.z = 0.048 * Math.sin(t * 0.48 + i)));
      birds.forEach((obj, i) => {
        obj.position.set(
          -46 + i * 5 + Math.sin(0.14 * t) * 15,
          22 + (i % 3) * 2 + Math.sin(0.7 * t + i),
          camera.position.z - 50 - i * 4 + 8 * Math.cos(t * 0.5 + i),
        );
        obj.children[0].rotation.z = 0.32 * Math.sin(t * 5 + i);
        obj.children[1].rotation.z = -obj.children[0].rotation.z;
      });
    },
  };
}
