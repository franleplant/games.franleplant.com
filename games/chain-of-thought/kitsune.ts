import * as T from "three";
import { form, line, loop, surface, sides, type P3 } from "./forge.ts";
import type { Parts } from "./models.ts";

const { sin, cos, PI, max, sqrt, exp, abs } = Math;
const ivory = 0xfff8e6,
  pearl = 0xf0d7c9,
  gilt = 0xf5b663,
  cinnabar = 0xb11b35,
  ink = 0x160e1a,
  smoke = 0x321827;
const bell = (x: number) => exp(-x * x);
const width = (y: number) =>
  0.204 * sqrt(max(0.002, 1 - (y / 0.228) ** 2)) * (1 - 0.219 * max(0, -y / 0.19));

// The glaze, orbit, raised paint and gold leaf all follow the same carved
// shell. Coordinates are distances above the neck pivot and from the ridge.
function shell(x: number, y: number, relief = 0): P3 {
  const u = abs(x),
    eye = y - 0.012 - 0.43 * u;
  const skull = 0.164 * sqrt(max(0, 1 - (x / width(y)) ** 2)) * sqrt(max(0, 1 - (y / 0.23) ** 2));
  const bridge = 0.093 * bell((y + 0.077) / 0.078) * bell(x / 0.065);
  const snout = 0.038 * bell((y + 0.119) / 0.066) * bell(x / 0.113);
  const cheek = 0.027 * bell((y + 0.056) / 0.066) * bell((u - 0.124) / 0.053);
  const socket = 0.022 * bell(eye / 0.039) * bell((u - 0.081) / 0.088);
  return [x, y, 0.052 + skull + bridge + snout + cheek - socket + relief];
}

function ear(p: Parts, s: number) {
  // Roll the outer rim forward while the inner cup recedes into shadow.
  function cup(u: number, t: number, d = 0): P3 {
    const w = (0.081 + 0.04 * sin(PI * t)) * Math.pow(1 - t, 0.84);
    const a = 0.126 + 0.134 * t + 0.034 * sin(PI * t);
    const ridge = w * 0.51 * bell((abs(u) - 0.74) / 0.239);
    return [
      s * (a + w * u),
      0.074 + 0.385 * t - 0.032 * u * (1 - t),
      0.052 - 0.164 * t - 0.023 * u * (1 - t) + ridge + d * (1 - t),
    ];
  }
  surface(p, ivory, 18, 12, (u, t) => cup(s * (2 * u - 1), t));
  surface(p, ink, 12, 8, (u, t) => cup(s * (u * 1.26 - 0.63), 0.051 + t * 0.882, 0.003));
  surface(p, cinnabar, 10, 9, (u, t) => cup(s * (u * 1.12 - 0.56), 0.089 + t * 0.701, 0.005));
  for (const k of sides)
    surface(p, gilt, 1, 10, (u, t) => cup(k * (0.597 + 0.057 * u), 0.088 + t * 0.713, 0.006));
  surface(p, pearl, 12, 10, (u, t) => {
    const a = s * (1 - 2 * u);
    const [x, y, z] = cup(a, t);
    return [x, y, z - (1 - t) * 0.098 * sqrt(max(0, 1 - a * a))];
  });
  surface(p, ink, 10, 5, (u, t) => cup(s * (2 * u - 1), 0.816 + t * 0.184, 0.006));
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.019 + 0.17;
    line(
      p,
      i === 0 ? ivory : pearl,
      [
        [x - 0.015, 0.098, 0.115, 0.027],
        [x, 0.145, 0.106, 0.02],
        [x + 0.018 + i * 0.014, 0.196 - 0.019 * abs(i), 0.063, 0.012],
        [x + 0.03 + i * 0.023, 0.248 - 0.043 * abs(i), 0.024, 0],
      ],
      s,
      5,
    );
  }
}

// Long cheek fins, lifted corners of the jaw and a narrow slit of light.
export function kitsune(p: Parts, l: Parts) {
  form(
    p,
    ink,
    [
      [-0.179, 0.109, 0.116, -0.037],
      [-0.071, 0.185, 0.168, -0.027],
      [0.018, 0.205, 0.191, -0.021],
      [0.114, 0.183, 0.165, -0.024],
      [0.191, 0.105, 0.102],
      [0.222, 0.03, 0.028],
    ],
    24,
  );
  surface(p, ivory, 44, 34, (u, v) => {
    const y = -0.228 * cos(PI * v);
    return shell(width(y) * sin((u - 0.5) * PI), y);
  });
  for (const s of sides) {
    ear(p, s);
    const trace = (
      color: number,
      x0: number,
      x1: number,
      curve: (t: number) => number,
      thickness: number,
      level: number,
      glow = false,
    ) => {
      surface(glow ? l : p, color, 18, 4, (u, v) => {
        const t = s > 0 ? u : 1 - u;
        const x = x0 + (x1 - x0) * t;
        const w = sin(PI * t) ** 0.78;
        return shell(
          s * x,
          curve(t) + thickness * (v * 2 - 1) * w,
          level + 0.002 * w * sin(PI * v),
        );
      });
    };
    const eye = (t: number) => 0.006 + 0.074 * t + 0.013 * t * t;
    trace(ink, 0.008, 0.178, eye, 0.035, 0.004);
    trace(0xf65915, 0.023, 0.146, (t) => eye(0.09 + 0.72 * t), 0.013, 0.009, true);
    trace(0xffdb8a, 0.039, 0.126, (t) => eye(0.18 + 0.51 * t), 0.006, 0.012, true);
    trace(0xfff0b1, 0.072, 0.091, (t) => 0.042 + 0.003 * t, 0.022, 0.013, true);
    trace(ink, 0.079, 0.085, (t) => 0.041 + 0.004 * t, 0.013, 0.016);
    trace(ivory, 0.005, 0.166, (t) => eye(t) + 0.017 + 0.023 * sin(PI * t), 0.015, 0.009);
    trace(cinnabar, 0.027, 0.163, (t) => 0.061 + 0.074 * t, 0.009, 0.013);
    trace(cinnabar, 0.014, 0.098, (t) => 0.069 + 0.09 * t + 0.013 * sin(PI * t), 0.018, 0.006);
    trace(gilt, 0.008, 0.118, (t) => 0.098 + 0.084 * t, 0.003, 0.005);
    trace(cinnabar, 0.028, 0.184, (t) => -0.047 + 0.055 * t - 0.009 * sin(t * PI), 0.011, 0.008);
    trace(gilt, 0.043, 0.156, (t) => -0.068 + 0.055 * t, 0.004, 0.006);
    trace(ink, 0.002, 0.103, (t) => -0.135 + 0.025 * t - 0.016 * sin(t * PI), 0.005, 0.005);
    trace(cinnabar, 0.009, 0.08, (t) => -0.163 + 0.025 * t - 0.008 * sin(t * PI), 0.004, 0.006);
    // Each swept edge emerges from the cheek before peeling back.
    for (let i = 0; i < 3; i++) {
      const y = -0.1 - i * 0.021;
      line(
        p,
        i === 1 ? pearl : ivory,
        [
          [0.052, y - 0.006, 0.151, 0],
          [0.115, y + 0.024, 0.176 - i * 0.017, 0.035, 0.028],
          [0.173, y + 0.049, 0.143 - i * 0.031, 0.032, 0.024],
          [0.227 - i * 0.013, y + 0.072, 0.079 - i * 0.039, 0.018, 0.013],
          [0.281 - i * 0.016, y + 0.128 - i * 0.012, -0.031 - i * 0.049, 0],
        ],
        s,
        7,
        3,
      );
    }
    line(
      p,
      cinnabar,
      [
        [0.085, -0.099, 0.207, 0],
        [0.144, -0.064, 0.191, 0.007],
        [0.182, -0.046, 0.158, 0.008],
        [0.234, -0.017, 0.079, 0],
      ],
      s,
      6,
    );
    line(
      p,
      gilt,
      [
        [0.089, -0.107, 0.207, 0],
        [0.155, -0.069, 0.181, 0.003],
        [0.19, -0.048, 0.147, 0.003],
        [0.217, -0.028, 0.107, 0],
      ],
      s,
      5,
    );
    for (let j = 0; j < 5; j++) {
      const q = j / 4;
      line(
        p,
        j % 2 ? ink : smoke,
        [
          [0.135, 0.109, 0.026, 0.036],
          [0.166, 0.065, -0.011 - q * 0.123, 0.049],
          [0.172 + 0.039 * q, -0.027, -0.079 - 0.179 * q, 0.036],
          [0.192, -0.092 - q * 0.047, -0.176 - 0.109 * q, 0.024],
          [0.218 + 0.085 * sin(2 * j), -0.133 + 0.086 * cos(1.8 * j), -0.249 - 0.193 * q, 0],
        ],
        s,
        6,
      );
    }
    loop(p, gilt, 0.204 * s, -0.093, 0.057, 0.031, 0.005);
    p.orb(gilt, 0.204 * s, -0.128, 0.057, 0.013, 0.017, 0.013);
    line(
      p,
      cinnabar,
      [
        [0.204, -0.137, 0.057, 0.009],
        [0.205, -0.174, 0.055, 0.014],
        [0.208, -0.24, 0.041, 0.021],
      ],
      s,
      8,
    );
  }
  form(
    p,
    ink,
    [
      [-0.113, 0.002, 0.005, 0.31],
      [-0.094, 0.023, 0.019, 0.32],
      [-0.077, 0.041, 0.021, 0.316],
      [-0.062, 0.043, 0.018, 0.313],
      [-0.052, 0.037, 0.014, 0.31],
      [-0.046, 0.014, 0.008, 0.304],
    ],
    16,
  );
  for (const s of sides) p.orb(smoke, s * 0.022, -0.079, 0.332, 0.011, 0.006, 0.005);
  for (const [color, r, d] of [
    [gilt, 0.022, 0.001],
    [cinnabar, 0.016, 0.004],
  ]) {
    surface(p, color, 8, 12, (u, v) =>
      shell(r * (2 * u - 1) * sin(PI * v) ** 1.5, 0.071 + v * 0.127, d),
    );
  }
  l.orb(0xffaa55, 0, 0.13, 0.198, 0.007, 0.019, 0.009);
}

const rose = new T.Color(0x93406b),
  plum = new T.Color(0x511837),
  tip = new T.Color(0xbd4571);
const fiber = new T.Color();

// Long continuous guard hairs. Stagger their partings, kinks and lengths
// to keep a readable crest from the back as well as in profile.
export function crest(p: Parts, s: number) {
  for (let i = 0; i < 15; i++) {
    const fine = i >= 6;
    const a = fine ? (i - 10) / 4 : (i - 2.5) / 2.5;
    const phase = i * 4.141 + s * 2.22;
    const reach = (s ? 1.03 : 1.205) * (1 + 0.183 * sin(phase) + 0.053 * cos(i * 8.9));
    const lane = s * (0.117 + 0.011 * a) + a * 0.116;
    const wave = 0.079 * sin(1.23 * phase);
    const y = 0.041 * cos(a * 2.25) + 0.022 * sin(i * 2.29) + (fine ? 0.034 : 0) - s * s * 0.026;
    const breadth = fine ? 0.006 + 0.0025 * sin(i * 1.99) : 0.065 + 0.009 * cos(i * 6.89);
    const lift = (fine ? 0.014 * s * s - 0.008 : 0) + 0.012 * cos(phase);
    const bend = 0.064 * sin(phase * 2.171) + 0.041 * cos(i * 0.78);
    // Pinch at the tie, then feather away from the neck. The shorter
    // locks curl up earlier while the longest strands trail the thrust.
    line(
      p,
      [pearl, ivory, 0xf8eddf, 0xe4cec5][i % 4],
      [
        [a * 0.061, -0.034, 0.035, breadth * 0.84],
        [lane * 0.39, 0.081 + y * 0.52 + lift, -0.134 * reach, breadth * 1.17, breadth * 0.76],
        [
          lane * 0.82,
          0.156 + y + wave * 0.22 + lift,
          -0.307 * reach,
          breadth * 1.07,
          breadth * 0.65,
        ],
        [
          lane * 1.19 + bend * 0.14,
          0.11 + y + wave * 0.54,
          -0.524 * reach,
          breadth * 0.91,
          breadth * 0.58,
        ],
        [
          lane * 1.48 + bend * 0.26,
          -0.04 + y + wave * 0.91,
          -0.706 * reach,
          breadth * 0.67,
          breadth * 0.424,
        ],
        [
          lane * 1.71 + bend * 0.55,
          -0.082 + y + wave + bend * 0.4,
          -0.843 * reach,
          breadth * 0.371,
          breadth * 0.256,
        ],
        [
          lane * 1.82 + bend * 0.86,
          -0.056 + y + wave + bend * 0.7,
          -0.927 * reach,
          breadth * 0.181,
          breadth * 0.103,
        ],
        [lane * 1.94 + bend, -0.002 + y + wave + bend, -reach, 0],
      ],
      1,
      fine ? 3 : 8,
      3,
    );
    const { position, color } = p.pieces.at(-1)!.attributes;
    for (let j = 0; j < position.count; j++) {
      const z = -position.getZ(j) / reach;
      const v = z + 0.032 * cos(i * 5.3) + 0.221 * (position.getY(j) - y);
      fiber
        .fromBufferAttribute(color, j)
        .lerp(rose, T.MathUtils.smoothstep(v, 0.426, 0.667))
        .lerp(plum, T.MathUtils.smoothstep(v, 0.667, 0.805))
        .lerp(tip, T.MathUtils.smoothstep(v, 0.84, 1.074));
      color.setXYZ(j, fiber.r, fiber.g, fiber.b);
    }
  }
}

// Polished shell and soft silver hair have their own finishes.
export function glaze(mesh: T.Mesh) {
  const mat = (mesh.material as T.MeshPhongMaterial).clone();
  mat.map = null;
  mat.bumpScale = 0.00047;
  mat.shininess = 64;
  mat.specular.setHex(0x493236);
  mesh.material = mat;
}

let fur: T.DataTexture | undefined;
function guardHair() {
  if (fur) return fur;
  // Each sweep is unwrapped root-to-tip. Comb narrow silver filaments
  // along that axis while retaining mipmaps on the distant silhouette.
  const w = 128,
    h = 64;
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = (i * 2 * PI) / w,
        v = (j * 2 * PI) / h;
      const a = u + 0.046 * sin(3 * u + v) + 0.022 * cos(4 * u - 2 * v);
      const fibers = sin(17 * a) + cos(43 * a + 0.24 * sin(v)) + 0.68 * cos(52 * a);
      const tone = 208 + 19 * sin(6 * a) + 11 * cos(10 * u) + 15 * fibers;
      const id = 4 * (j * w + i);
      data[id] = data[id + 1] = data[id + 2] = Math.min(255, tone);
      data[id + 3] = 255;
    }
  fur = new T.DataTexture(data, w, h);
  fur.wrapS = fur.wrapT = T.RepeatWrapping;
  fur.magFilter = T.LinearFilter;
  fur.minFilter = T.LinearMipmapLinearFilter;
  fur.generateMipmaps = true;
  fur.needsUpdate = true;
  return fur;
}

export function bindCrest(mesh: T.Mesh) {
  const mat = (mesh.material as T.MeshPhongMaterial).clone();
  mat.map = mat.bumpMap = guardHair();
  mat.bumpScale = 0.0038;
  mat.specular.setHex(0x554144);
  mat.shininess = 13;
  mesh.material = mat;
  const g = mesh.geometry;
  const base = g.getAttribute("position");
  // Bow around the root. The tip has more freedom and trails the crown.
  g.morphAttributes.position = [0, 1].map((k) => {
    const shape = new T.BufferAttribute(new Float32Array(base.count * 3), 3);
    for (let i = 0; i < base.count; i++) {
      const t = Math.max(0, -base.getZ(i));
      const r = 0.196 * t * t;
      shape.setXYZ(i, k ? r : 0, k ? 0 : r, r * 0.082);
    }
    return shape;
  });
  g.morphTargetsRelative = true;
  mesh.updateMorphTargets();
}
