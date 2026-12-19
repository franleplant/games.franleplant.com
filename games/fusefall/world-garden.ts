import * as T from "three";
import { Model, Batch, seed, tau, bright, stone, type Point } from "./world-mesh.ts";
import { haze } from "./world-props.ts";

// Paint a sunlit cloud deck once, using backlit layers of value noise.
function skydome() {
  const rand = seed(1432);
  const w = 768,
    h = 576;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const field = Float32Array.from({ length: 16384 }, rand);
  const at = (i: number, j: number) => field[(i & 127) + (j & 127) * 128];
  const smooth = (f: number) => f * f * (3 - 2 * f);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = smooth(x - i),
      v = smooth(y - j);
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
  }
  const clouds = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let f = 1; f <= 32; f *= 2) a += noise(x * f * 0.009, y * f * 0.013) / f;
      clouds[y * w + x] = a;
    }
  return [0, 1, 2].map((phase) => {
    const image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = x + y * w,
          a = clouds[i],
          b = clouds[Math.max(0, y - 7) * w + Math.max(0, x - 7)];
        const l = smooth(Math.max(0, Math.min(1, (a - 0.75) * 2)));
        const sun = Math.max(0, 1 - Math.hypot(x / w - 0.22, y / h - 0.1) * 1.4);
        const glint = Math.min(1, Math.max(0, (a - b) * 2 + sun * 0.58 + 0.22));
        const k = 4 * i;
        if (phase === 0) {
          image.data[k] = mix(42 + sun * 125, 174 + glint * 108, l);
          image.data[k + 1] = mix(166 + sun * 64, 205 + glint * 50, l);
          image.data[k + 2] = mix(231, 236 - glint * 5, l);
        } else if (phase === 1) {
          image.data[k] = mix(238 + sun * 70, 141 + glint * 167, l);
          image.data[k + 1] = mix(98 + sun * 143, 80 + glint * 136, l);
          image.data[k + 2] = mix(120 + sun * 38, 152 + glint * 24, l);
        } else {
          image.data[k] = mix(24 + sun * 27, 46 + glint * 77, l);
          image.data[k + 1] = mix(21 + sun * 56, 56 + glint * 96, l);
          image.data[k + 2] = mix(75 + sun * 83, 127 + glint * 97, l);
        }
        image.data[k + 3] = 255;
      }
    const sky = document.createElement("canvas");
    sky.width = w;
    sky.height = h;
    const c = sky.getContext("2d")!;
    c.putImageData(image, 0, 0);
    if (phase === 2) {
      c.fillStyle = "white";
      for (let i = 0; i < 460; i++) {
        c.globalAlpha = rand() * 0.67;
        c.beginPath();
        c.arc(rand() * w, rand() * h, 0.28 + rand() * 0.84, 0, tau);
        c.fill();
      }
    }
    const map = new T.CanvasTexture(sky);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  });
}

function distantIsles(scene: T.Scene) {
  const islands = new Model(),
    rand = seed(215);
  const locations = [
    [-9, -2.7, 1.05],
    [10, 2.82, 1.28],
    [12, -4.4, 1.18],
    [-11.3, 4.9, 0.78],
    [4.3, -8.4, 0.75],
    [-4, 10, 1.3],
    [17, 1, 1.55],
    [-16, -1, 0.75],
  ];
  for (const [offset, zOffset, r] of locations) {
    const x = 6 + offset,
      y = -9 - rand() * 4,
      z = 5 + (zOffset + y * 0.5) / 0.866;
    islands.rod([x, y - r * 3, z], [x, y, z], 0.04, 0x48648b, 1.28 * r, 9);
    islands.rod([x, y - 0.19, z], [x, y, z], 1.2 * r, 0x378468, 1.29 * r, 12);
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24,
        b = x + Math.cos(a) * r,
        c = z + Math.sin(a) * r;
      islands.oval([b, y - 0.47, c], [r * 0.36, 0.35 + rand() * 1.23, r * 0.4], i % 3 ? 0x486787 : 0x6c7996);
      islands.oval([b, y, c], [0.41, 0.08 + rand() * 0.29, 0.42], i % 3 ? 0x49a673 : 0x226b60);
      if (i % 4 === 0) islands.rod([b, y, c], [b, y + 0.4 + rand() * 0.91, c], 0.139, 0x296f68, 0.019);
    }
    for (let i = -1; i <= 1; i++) {
      const b = x + i * r * 0.53,
        h = y + r * (i === 0 ? 1.6 : 0.7),
        w = r * (i === 0 ? 0.45 : 0.24);
      islands.rod([b, y, z], [b, h, z], w, 0xffdcac, w * 0.8, 8);
      islands.rod([b, h, z], [b, h + w * 2.5, z], w, 0x297482, 0.001, 8);
      islands.oval([b, h + w * 2.5, z], [0.052, 0.13, 0.052], 0xffcf48);
    }
    for (let i = 0; i < 3; i++)
      islands.rod(
        [x + 0.37 + i * 0.1, y - 6, z + 1.67 * r],
        [x + 0.37 + i * 0.1, y + 0.13, z + r],
        0.02,
        i % 2 ? 0x6cdeff : 0xc2efff,
        0.084,
      );
  }
  islands.build(scene, stone, false);
}

function blossom(color: number) {
  const m = new Model();
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5;
    m.oval([Math.sin(a) * 0.057, 0.038, Math.cos(a) * 0.057], [0.047, 0.022, 0.061], color, [-0.39, a, 0]);
  }
  m.oval([0, 0.049, 0], [0.043, 0.04, 0.043], 0xffb912);
  return m.geometry();
}

function terrace(scene: T.Scene) {
  const rand = seed(748);
  const wall = new Model(),
    leaves = new Model(),
    lights = new Model();
  const flowers = [0xfffbeb, 0xffbe35, 0xff6483, 0xc398fb].map(blossom);
  const glow = new Batch(scene, new T.PlaneGeometry(), haze(), 12);
  Object.assign(glow.material, { blending: T.AdditiveBlending, opacity: 0.55 });
  function fern(x: number, y: number, z: number, w: number) {
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9,
        l = w * (0.6 + rand() * 0.6);
      leaves.oval(
        [x + Math.sin(a) * l * 0.55, y + l * 0.36, z + Math.cos(a) * l * 0.55],
        [l * 0.25, l * 0.102, l * 0.76],
        [0x2d7847, 0x469745, 0x77b933, 0x9ac747][i % 4],
        [-rand() - 0.15, a, 0],
      );
    }
  }
  function hedge(x: number, y: number, z: number, w: number) {
    leaves.oval([x, y - 0.08, z], [w * 1.2, w * 0.59, w], 0x206849);
    for (let j = 0; j < 14; j++) {
      const a = rand() * tau,
        r = rand(),
        h = w * (1 - r * r) * 0.42;
      leaves.oval(
        [x + w * r * Math.cos(a), y + h, z + w * r * Math.sin(a)],
        [w * 0.49, w * 0.36, w * 0.41],
        [0x388d41, 0x72b532, 0x589e41, 0x439740][j % 4],
      );
    }
    for (let j = 0; j < 13; j++) {
      const a = rand() * tau,
        r = rand(),
        h = w * ((1 - r * r) * 0.37 + 0.26),
        s = 0.071 + w * 0.14;
      leaves.oval(
        [x + w * r * Math.cos(a), y + h, z + w * r * Math.sin(a)],
        [s, s * 0.54, s * 0.73],
        j % 2 ? 0xa9d631 : 0x86c12f,
        [0, a, rand()],
      );
    }
  }
  function lantern(x: number, z: number, h: number) {
    wall.box([x, 0.11, z], [0.69, 0.4, 0.69], 0x477977, 0.07);
    wall.box([x, 0.35, z], [0.56, 0.096, 0.56], 0xffc457, 0.035);
    wall.rod([x, 0.39, z], [x, h, z], 0.26, 0xe5ca94, 0.21, 8);
    wall.rod([x, h, z], [x, h + 0.09, z], 0.28, 0x254757, 0.28, 8);
    lights.rod([x, h + 0.09, z], [x, h + 0.38, z], 0.18, 0xffed8a, 0.18, 8);
    for (let i = 0; i < 4; i++) {
      const a = (tau * i) / 4 + tau / 8;
      wall.rod(
        [x + Math.cos(a) * 0.19, h, z + Math.sin(a) * 0.19],
        [x + Math.cos(a) * 0.19, h + 0.4, z + Math.sin(a) * 0.19],
        0.023,
        0xbb7023,
      );
    }
    wall.rod([x, h + 0.38, z], [x, h + 0.42, z], 0.32, 0xffc944, 0.32);
    wall.rod([x, h + 0.42, z], [x, h + 0.66, z], 0.305, 0x13787e, 0.05);
    wall.oval([x, h + 0.687, z], [0.069, 0.107, 0.069], 0xffb624);
    glow.put(x, h + 0.46, z + 0.22, 1.28, 1.28, 1.28, 0xffa025, 0, -tau / 6);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 13; i++) {
      const x = i - 0.5,
        z = 5 + s * 5.81;
      wall.box([x, -0.48, z], [0.992, 1.22, 0.596], 0x788e86, 0.076);
      wall.box([x, 0.093, z], [0.992, 0.214, 0.581], 0xe4d39a, 0.06);
      wall.box([x, 0.201, z], [0.957, 0.012, 0.35], 0x52867b, 0.037);
      wall.box([x, 0.21, z], [0.95, 0.009, 0.19], 0x386265);
      wall.box([x, 0.22, z], [0.187, 0.024, 0.187], 0xffcf62, 0.028, [0, tau / 8, 0]);
      if (s < 0 || i % 3 === 0) hedge(x, -0.12, z + s * 0.55, 0.4 + rand() * 0.23);
      if (i % 3 === 1) fern(x, 0.12, z + s * 0.26, 0.42);
    }
    for (let i = 0; i <= 11; i++) {
      const x = 6 + s * 6.83,
        z = i - 0.5;
      wall.box([x, -0.72, z], [0.672, 1.74, 0.992], 0x527975, 0.094);
      wall.box([x, 0.15, z], [0.69, 0.18, 0.996], 0xe4cd95, 0.068);
      wall.box([x, 0.24, z], [0.35, 0.019, 0.941], 0x488f80, 0.042);
      wall.box([x, 0.25, z], [0.18, 0.019, 0.94], 0x315b5c);
      wall.box([x, 0.27, z], [0.189, 0.025, 0.189], 0xffce61, 0.025, [0, tau / 8, 0]);
      if (i === 3 || i === 8) continue;
      const b = x + s * 0.57;
      wall.oval([b, -0.86, z], [0.83, 1.2, 0.85], 0x42645f);
      hedge(b, 0.105, z, 0.46 + rand() * 0.31);
      fern(x + s * 0.26, 0.318, z - 0.23, 0.36 + rand() * 0.265);
      const flower = flowers[(i + 1) % 4];
      for (let j = 0; j < 8; j++) {
        const r = 0.54 + rand() * 0.67;
        leaves.add(
          j % 3 ? flower : flowers[0],
          [b + (rand() - 0.5) * 0.64, 0.52 + rand() * 0.14, z + (rand() - 0.5) * 0.86],
          [r, r, r],
          0xffffff,
          [rand() * 0.59, rand() * 6, 0],
        );
      }
      for (let j = 0; j < 2; j++) {
        const a = b + s * (0.5 + rand() * 0.203),
          c = z + rand() * 0.46;
        const n = 4 + rand() * 14;
        for (let k = 0; k < n; k++) {
          const r = 0.157 * (1 - k / n) + 0.03;
          leaves.oval(
            [a + rand() * 0.091, 0.23 - k * 0.118, c + rand() * 0.1],
            [r, 0.14, r],
            j === 0 ? (k % 2 ? 0x507941 : 0x4d962d) : k % 3 ? 0xad68bc : 0x834ca3,
          );
        }
      }
    }
    for (const z of [-0.77, 5, 10.74]) {
      const x = 6 + s * 7.18;
      lantern(x, z, z < 1 ? 1.12 : 0.67);
    }
    for (const z of [-1, 5, 11]) {
      const x = 6 + s * 7.96;
      wall.rod([x, -1, z], [x + s * 0.25, 0.85, z], 0.18, 0x734630, 0.074);
      for (let i = 0; i < 5; i++) {
        const a = (tau * i) / 5;
        const b = x + s * 0.25 + Math.cos(a) * 0.44,
          c = z + Math.sin(a) * 0.44;
        wall.rod([x + s * 0.14, 0.31, z], [b, 0.84, c], 0.085, 0x854037, 0.045);
        hedge(b, 0.74 + rand() * 0.26, c, 0.45 + rand() * 0.32);
      }
      hedge(x + s * 0.25, 1.25, z, 0.71);
    }
  }
  wall.build(scene);
  leaves.build(scene, stone, false);
  lights.build(scene, bright, false);
  return glow;
}

function cataracts(scene: T.Scene) {
  const falls = new Model(),
    rand = seed(2441);
  const foam = new Batch(scene, new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 120);
  const streams: { x: number; z: number; side: number; shift: number }[] = [];
  for (const side of [-1, 1])
    for (const base of [2.5, 7.5]) {
      for (let i = 0; i < 10; i++) {
        const x = 6 + side * 7.12,
          z = base + i * 0.108 - 0.48,
          shift = rand() * 0.146;
        streams.push({ x, z, side, shift });
        for (let j = 0; j < 8; j++) {
          const p = (t: number): Point => [x + side * (shift + 0.37 * Math.sqrt(t)), 0.19 - t * t * 0.087, z];
          falls.rod(p(j), p(j + 1), 0.089, [0x33c1cf, 0x77e3e0, 0x24a1cf, 0x38c9d7][i % 4], 0.086, 4);
        }
        for (let j = 0; j < 3; j++)
          falls.oval(
            [x + side * rand() * 0.44, 0.147 + rand() * 0.064, z],
            [0.086, 0.092, 0.147],
            j === 0 ? 0xffffff : 0x7cedf7,
          );
      }
    }
  falls.build(scene, stone, false);
  return (time: number) => {
    foam.count = 0;
    for (const [i, { x, z, side, shift }] of streams.entries())
      for (let j = 0; j < 3; j++) {
        const t = (time * (0.67 + shift) + i * 0.329 + j * 0.33) % 1;
        foam.put(
          x + side * (shift + 0.43 * Math.sqrt(t * 8)),
          0.225 - 5.56 * t * t,
          z,
          0.021,
          0.033 + t * 0.187,
          0.032,
          i % 3 ? 0xe8fffa : 0x6cffff,
        );
      }
  };
}

export function garden(scene: T.Scene) {
  const skies = skydome();
  scene.fog = new T.Fog(0xb5e1ff, 27, 47);
  distantIsles(scene);
  const lanterns = terrace(scene);
  const flow = cataracts(scene);
  const motes = new Batch(scene, new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 68);
  const wing = new Batch(scene, new T.ConeGeometry(0.08, 1, 4), new T.MeshBasicMaterial(), 28);
  return (time: number, phase: number, aspect: number) => {
    const sky = skies[phase];
    sky.repeat.x = Math.min(1, aspect * 0.75);
    sky.repeat.y = Math.min(1, 4 / (aspect * 3));
    sky.offset.set(0.5 - 0.5 * sky.repeat.x, 0.5 - 0.5 * sky.repeat.y);
    scene.background = sky;
    scene.fog!.color.setHex([0xb5e1ff, 0xffb09e, 0x232464][phase]);
    Object.assign(lanterns.material, { opacity: 0.46 + phase * 0.27 + Math.sin(time * 9) * 0.061 });
    flow(time);
    wing.count = motes.count = 0;
    for (let i = 0; i < 68; i++) {
      const x = ((time * 0.55 + i * 3.1257) % 23) - 5.5,
        z = 5 + Math.sin(time * 0.414 + i * 1.512) * 7.5;
      const s = 0.012 + 0.022 * (0.5 + 0.5 * Math.sin(i * 3 + time * 4));
      motes.put(
        x,
        1.76 + Math.cos(i + time) * 0.64,
        z,
        s,
        s * 1.34,
        s * 0.35,
        i % 2 ? 0xffe493 : 0xfff7d6,
        0,
        time + i,
        time * 0.6,
      );
    }
    for (let i = 0; i < 7; i++) {
      const a = time * 0.214 + i * 0.11;
      const x = 6 + Math.cos(a) * (10.9 + Math.cos(i * 2) * 1.4),
        z = 2 + Math.sin(a) * 7;
      for (const s of [-1, 1]) {
        const b = 0.37 * Math.sin(i * 2 + time * 4) + 0.42;
        wing.put(
          x + Math.cos(a) * s * 0.22 * Math.cos(b),
          -4 + Math.sin(b) * 0.22,
          z + Math.sin(a) * s * 0.22 * Math.cos(b),
          0.65,
          0.445,
          0.55,
          0x294875,
          -a,
          0,
          -s * (tau / 4 - b),
        );
      }
    }
  };
}
