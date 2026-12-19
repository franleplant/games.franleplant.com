import * as T from "three";
import { form, line, loop, surface, sides, type P3 } from "./forge.ts";
import type { Motion } from "./flow.ts";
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
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.01 + 0.17;
    line(
      p,
      i % 2 ? ivory : pearl,
      [
        [x - 0.012, 0.081, 0.109, 0.016],
        [x, 0.131, 0.114, 0.015, 0.011],
        [x + 0.012 + i * 0.004, 0.166, 0.087, 0.009],
        [x + 0.026 + i * 0.006, 0.237 - 0.023 * abs(i) + 0.024 * sin(i * 5), 0.035, 0],
      ],
      s,
      5,
    );
  }
}

// Long cheek fins, lifted corners of the jaw and a narrow slit of light.
export function kitsune(p: Parts, l: Parts) {
  const moving = new Map<T.BufferGeometry, "eye" | "ear" | "tassel">();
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
    const pinna = p.pieces.length;
    ear(p, s);
    for (const g of p.pieces.slice(pinna)) moving.set(g, "ear");
    const trace = (
      color: number,
      x0: number,
      x1: number,
      curve: (t: number) => number,
      thickness: number,
      level: number,
      glow = false,
    ) => {
      surface(glow ? l : p, color, 18, thickness > 0.01 ? 4 : 2, (u, v) => {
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
    const orbit = p.pieces.length,
      light = l.pieces.length;
    trace(ink, 0.008, 0.178, eye, 0.035, 0.004);
    trace(0xf65915, 0.023, 0.146, (t) => eye(0.09 + 0.72 * t), 0.013, 0.009, true);
    trace(0xffdb8a, 0.039, 0.126, (t) => eye(0.18 + 0.51 * t), 0.006, 0.012, true);
    trace(0xfff0b1, 0.072, 0.091, (t) => 0.042 + 0.003 * t, 0.022, 0.013, true);
    trace(ink, 0.079, 0.085, (t) => 0.041 + 0.004 * t, 0.013, 0.016);
    trace(
      gilt,
      0.019,
      0.171,
      (t) => eye(0.063 + 0.89 * t) - 0.031 * sin(PI * t) ** 0.78,
      0.0022,
      0.008,
    );
    for (const g of [...p.pieces.slice(orbit), ...l.pieces.slice(light)]) moving.set(g, "eye");
    trace(ivory, 0.005, 0.166, (t) => eye(t) + 0.017 + 0.023 * sin(PI * t), 0.015, 0.009);
    trace(cinnabar, 0.027, 0.163, (t) => 0.061 + 0.074 * t, 0.009, 0.013);
    trace(cinnabar, 0.014, 0.098, (t) => 0.069 + 0.09 * t + 0.013 * sin(PI * t), 0.018, 0.006);
    trace(gilt, 0.008, 0.118, (t) => 0.098 + 0.084 * t, 0.003, 0.005);
    trace(cinnabar, 0.028, 0.184, (t) => -0.047 + 0.055 * t - 0.009 * sin(t * PI), 0.011, 0.008);
    trace(gilt, 0.043, 0.156, (t) => -0.068 + 0.055 * t, 0.004, 0.006);
    trace(ink, 0.002, 0.103, (t) => -0.135 + 0.025 * t - 0.016 * sin(t * PI), 0.005, 0.005);
    trace(cinnabar, 0.009, 0.08, (t) => -0.163 + 0.025 * t - 0.008 * sin(t * PI), 0.004, 0.006);
    for (let j = 0; j < 3; j++) {
      const [x, y, z] = shell(s * (0.107 + 0.026 * j), 0.011 + 0.014 * j, 0.004);
      const r = 0.0054 - 0.001 * j;
      p.add(new T.SphereGeometry(1, 7, 5).scale(r, r, 0.004), j === 1 ? cinnabar : gilt, x, y, z);
    }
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
    // Two layers of swept ruff overlap the join behind the porcelain.
    for (let j = 0; j < 14; j++) {
      const q = (j % 7) / 6,
        top = j < 7;
      const reach = (top ? 0.229 : 0.37) + 0.091 * q + 0.041 * cos(2.2 * j);
      const root = top ? 0.059 : 0.049;
      const w = top ? 0.034 : 0.026;
      line(
        p,
        top ? (j % 2 ? 0x362032 : 0x281525) : j % 2 ? 0xcd897a : pearl,
        [
          [0.12, 0.095, 0.029, w],
          [0.182, 0.084 - 0.079 * q, -0.01 - q * 0.087, w * 1.33, w * 0.64],
          [0.19 + root * q, 0.055 - 0.126 * q, -reach * 0.465, w, w * 0.57],
          [
            0.177 + root * 0.847 * q,
            0.068 - 0.164 * q - 0.032 * sin(1.57 * j),
            -reach * 0.762,
            w * 0.64,
            w * 0.39,
          ],
          [0.203 + 0.067 * sin(j * 2), 0.132 - 0.186 * q + 0.05 * sin(j * 1.44), -reach, 0],
        ],
        s,
        5,
        3,
      );
    }
    const pendant = p.pieces.length;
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
    for (let j = -2; j <= 2; j++) {
      line(
        p,
        j === 0 ? gilt : 0xe6312d,
        [
          [0.204, -0.138, 0.055, 0.004],
          [0.211 + 0.002 * j, -0.188, 0.056 + 0.004 * j, 0.006],
          [0.224 + 0.006 * j, -0.257, 0.056 + 0.01 * j, 0.006],
          [0.243 + 0.012 * j, -0.325 + 0.02 * abs(j), 0.051 + 0.014 * j, 0],
        ],
        s,
        4,
      );
    }
    for (const g of p.pieces.slice(pendant)) moving.set(g, "tassel");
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

  // Bake expression, pinna flex and pendant swing before batching. Each
  // clone can animate the sculpt without rewriting shared vertex data.
  for (const g of [...p.pieces, ...l.pieces]) {
    const part = moving.get(g);
    const base = g.attributes.position;
    const close = base.clone(),
      pin = base.clone(),
      sway = base.clone();
    g.morphAttributes.position = [close, pin, sway];
    for (let i = 0; i < base.count; i++) {
      const x = base.getX(i),
        y = base.getY(i),
        z = base.getZ(i);
      if (part === "eye") {
        const t = (abs(x) - 0.008) / 0.17;
        const lid = 0.006 + 0.074 * t + 0.013 * t * t;
        const relief = z - shell(x, y)[2];
        close.setXYZ(i, x, lid, shell(x, lid, relief)[2]);
      } else if (part === "ear") {
        const tip = T.MathUtils.smoothstep(y, 0.112, 0.46);
        pin.setXYZ(i, x + Math.sign(x) * 0.104 * tip, y - 0.083 * tip * tip, z - 0.132 * tip);
      } else if (part === "tassel") {
        const t = max(0, -y - 0.07);
        sway.setXYZ(i, x + 0.45 * t, y + 0.075 * t, z - 0.45 * t);
      } else if (z > 0.07 && y < 0) {
        // Pull the outer edges of the painted smile into a snarl. Apply
        // the same displacement to every layer of leaf, lacquer and shell.
        const snarl = 0.018 * bell((abs(x) - 0.093) / 0.053) * bell((y + 0.118) / 0.046);
        pin.setXYZ(i, x + Math.sign(x) * 0.29 * snarl, y + snarl, z + 0.24 * snarl);
      }
    }
  }
}

const rose = new T.Color(0xba5066),
  plum = new T.Color(0x611734),
  tip = new T.Color(0xdf6a66);

// A crest is parted into three independently animated fans. Each fan
// has a downy layer, a second row of split points and stray guard hairs.
// The section rolls from a convex ridge onto a thin, scooped underside.
export function crest(p: Parts, s: number) {
  const fiber = new T.Color();
  for (let i = 0; i < 35; i++) {
    const wisp = i >= 20,
      coat = i < 6;
    const lane = coat ? (i - 2.5) / 2.5 : wisp ? (i - 27) / 7 : (i - 12.5) / 6.5;
    const phase = i * 2.39996 + s * 2.22;
    const twist = sin(1.23 * phase);
    const reach =
      (s ? 0.942 : 1.16) *
      (1 + 0.196 * sin(phase) + 0.103 * cos(i * 8.9)) *
      (coat ? 0.98 : 0.87 + 0.21 * cos(phase * 1.67));
    const breadth = (coat ? 0.052 : wisp ? 0.0032 : 0.022) * (1 + 0.26 * cos(i * 6.89));
    const lift =
      0.049 - 0.066 * s * s + 0.032 * cos(lane * 2.25) + (coat ? 0 : 0.058 * cos(phase * 1.78));
    const part = s * 0.111 + lane * (coat ? 0.102 : 0.126);
    const bend = 0.076 * sin(phase * 2.171) + 0.039 * cos(i * 0.78);
    const shade = [pearl, ivory, 0xf8eddf, 0xebcec1][i % 4];
    surface(p, shade, coat ? 8 : wisp ? 3 : 5, coat ? 17 : wisp ? 12 : 15, (u, t) => {
      const a = 2 * PI * u;
      const swell = sin(t * PI);
      const hook = t ** 3;
      const root = 1 - t;
      const x =
        lane * 0.054 * root +
        part * (1.77 * t + 0.34 * swell) +
        0.032 * twist * sin(t * PI * 2) +
        bend * hook;
      const y =
        -0.07 * root +
        (lift + 0.061 * twist) * (0.39 + 0.61 * swell) +
        0.127 * sin(t * PI * 1.94) +
        0.047 * swell +
        0.087 * hook * sin(phase) +
        0.038 * cos(phase * 1.29) * sin(3 * t * PI);
      const z = 0.089 * root ** 3 - t * reach;
      const roll = -s * 0.62 - lane * 0.29 + twist * 0.72 * t + 0.35 * sin(phase + 4 * t);
      const r = breadth * root ** 0.85 * (0.77 + 1.04 * swell);
      const dx = r * cos(a),
        dy = r * (0.22 * cos(2 * a) - 0.69 * sin(a));
      return [x + dx * cos(roll) - dy * sin(roll), y + dx * sin(roll) + dy * cos(roll), z];
    });
    const { uv, color } = p.pieces.at(-1)!.attributes;
    for (let j = 0; j < color.count; j++) {
      const a = uv.getX(j) * 2 * PI,
        t = uv.getY(j);
      const v = t + 0.096 * cos(phase) + 0.048 * cos(3 * a + phase) + (wisp ? -0.082 : 0);
      fiber
        .fromBufferAttribute(color, j)
        .lerp(rose, T.MathUtils.smoothstep(v, 0.414, 0.668))
        .lerp(plum, T.MathUtils.smoothstep(v, 0.65, 0.811))
        .lerp(tip, T.MathUtils.smoothstep(v, 0.878, 1.101))
        .multiplyScalar(
          (0.87 - 0.165 * sin(a)) * (0.57 + 0.43 * T.MathUtils.smoothstep(t, 0, 0.26)),
        );
      color.setXYZ(j, fiber.r, fiber.g, fiber.b);
    }
  }
}

// Polished shell and soft silver hair have their own finishes.
export function glaze(mesh: T.Mesh) {
  const mat = (mesh.material as T.MeshPhongMaterial).clone();
  mat.map = null;
  mat.bumpMap = null;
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
      const tone = 216 + 29 * sin(6 * a) + 13 * cos(10 * u) + 22 * fibers;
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
  mat.bumpScale = 0.0021;
  mat.specular.setHex(0x554144);
  mat.shininess = 13;
  mesh.material = mat;
  const g = mesh.geometry;
  const base = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  // Expand the brass atlas band assigned by lacquered() back to each
  // lock's full length for root-to-tip fibres.
  for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) - 0.01) / 0.225);
  // Bow around the root. The tip has more freedom and trails the crown.
  g.morphAttributes.position = [0, 1].map((k) => {
    const shape = new T.BufferAttribute(new Float32Array(base.count * 3), 3);
    for (let i = 0; i < base.count; i++) {
      const t = Math.max(0, -base.getZ(i));
      const curl = 0.21 * sin(13 * t + base.getX(i) * 6);
      const r = 0.212 * t * t * (1 + curl);
      shape.setXYZ(i, k ? r : r * curl, k ? -r * curl : r, r * (0.09 - 0.31 * curl));
    }
    return shape;
  });
  g.morphTargetsRelative = true;
  mesh.updateMorphTargets();
}

// Share the same anticipation, contact and recovery curves as the spine.
// In particular the ears should not spring open for one frame between
// a held strike and its release.
export function emote(
  head: T.Group,
  frame: Motion,
  dt: number,
  focus: number,
  hurt: number,
  roll: number,
) {
  const { time, reduced } = frame;
  const blink = reduced ? 0 : bell(((time % 3.97) - 2.39) / 0.065);
  const close = max(0.98 * blink * (1 - focus), 0.655 * hurt, 0.28 * focus, frame.defeat ?? 0);
  const flick = reduced ? 0 : bell(((time % 2.83) - 1.24) / 0.085);
  const pin = Math.min(1, 0.27 * flick + 0.94 * focus + 0.72 * hurt);
  const sway = reduced ? 0 : 0.22 * sin(time * 4.85) + 0.58 * focus - 0.51 * hurt + roll;
  for (const child of head.children) {
    if (child instanceof T.Mesh && child.morphTargetInfluences) {
      const weights = child.morphTargetInfluences;
      weights[0] = close;
      weights[1] = dt ? T.MathUtils.lerp(weights[1], pin, 1 - exp(-32 * dt)) : pin;
      weights[2] = dt ? T.MathUtils.lerp(weights[2], sway, 1 - exp(-16 * dt)) : sway;
    } else if (child instanceof T.Sprite) {
      const d = (0.193 + 0.069 * focus) * (1 - close * 0.84);
      child.scale.set(d, d * (1 - 0.42 * close), 1);
    }
  }
}
