import * as T from "three";
import { blink, eye, expressionNormals, porcelain } from "./porcelain.ts";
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
function ear(p: Parts, s: number) {
  // Roll the outer rim forward while the inner cup recedes into shadow.
  function cup(u: number, t: number): P3 {
    const w = (0.081 + 0.04 * sin(PI * t)) * Math.pow(1 - t, 0.84);
    const a = 0.126 + 0.151 * t + 0.022 * sin(PI * t) - 0.046 * (1 - t) ** 5;
    const ridge = w * 0.51 * bell((abs(u) - 0.74) / 0.239);
    return [
      s * (a + w * u),
      0.074 + 0.398 * t - 0.032 * u * (1 - t),
      0.052 - 0.164 * t + 0.038 * t ** 4 - 0.026 * sin(t * PI) - 0.023 * u * (1 - t) + ridge,
    ];
  }
  // The ridge, lining, and double gold return share vertices all the way
  // into the moving ear tip. Keep the two faces sewn along the contour.
  const folds = [
    0, 0.045, 0.079, 0.122, 0.2, 0.3, 0.4, 0.5, 0.6, 0.67, 0.7, 0.727, 0.734, 0.751, 0.76, 0.774,
    0.782, 0.798, 0.808, 0.853, 0.912, 0.957, 1,
  ];
  const knots = [
    -1, -0.88, -0.77, -0.71, -0.674, -0.626, -0.61, -0.561, -0.52, -0.4, -0.24, 0, 0.24, 0.4, 0.52,
    0.561, 0.61, 0.626, 0.674, 0.71, 0.77, 0.88, 1,
  ];
  const endpoint = (v: number) => folds[Math.round(v * (folds.length - 1))];
  const pigment = new T.Color();
  const edge = new T.Color(0xff9751);
  const wine = new T.Color(0x350f22);
  const inlay = new T.Color(0xe12c36);
  for (const front of [true, false]) {
    const a = (u: number) => (front ? s : -s) * knots[Math.round(u * (knots.length - 1))];
    surface(p, ivory, knots.length - 1, folds.length - 1, (u, v) => {
      const x = a(u),
        t = endpoint(v);
      const [l, h, d] = cup(x, t);
      return [l, h, d - (front ? 0 : (1 - t) * 0.096 * sqrt(max(0, 1 - x * x)))];
    });
    const { uv, color } = p.pieces.at(-1)!.attributes;
    for (let i = 0; i < uv.count; i++) {
      const x = abs(a(uv.getX(i))),
        t = endpoint(uv.getY(i));
      if (t >= 0.798) pigment.setHex(ink);
      else if ((t >= 0.781 && t <= 0.798) || (t >= 0.733 && t <= 0.752)) pigment.setHex(gilt);
      else if (!front || x > 0.667) pigment.setHex(front ? ivory : pearl);
      else if (x > 0.62) pigment.setHex(ink);
      else if (x > 0.56) pigment.setHex(gilt);
      else {
        const fold = cos(PI * x);
        pigment.copy(inlay).lerp(wine, 0.35 + 0.56 * fold * (1 - t));
        pigment.lerp(edge, 0.36 * (1 - fold) * sin(PI * t));
      }
      color.setXYZ(i, pigment.r, pigment.g, pigment.b);
    }
  }
  for (let i = -3; i <= 3; i++) {
    // Start beneath the folded rim. As the ears pin back, the inner
    // tufts must clear the eye and never show a cut end at the brow.
    const x = i * 0.008 + 0.18;
    line(
      p,
      i % 2 ? ivory : pearl,
      [
        [x - 0.019, 0.066, 0.036, 0],
        [x - 0.009, 0.098, 0.081, 0.011, 0.007],
        [x, 0.132, 0.103, 0.014, 0.011],
        [x + 0.012 + i * 0.004, 0.166, 0.087, 0.009],
        [x + 0.026 + i * 0.006, 0.225 - 0.019 * abs(i) + 0.024 * sin(i * 5), 0.035, 0],
      ],
      s,
      5,
    );
  }
}

// Long cheek fins, lifted corners of the jaw and a narrow slit of light.
export function kitsune(p: Parts, l: Parts) {
  const moving = new Map<T.BufferGeometry, "eye" | "ear" | "tassel" | "mouth" | "floor">();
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
  const { sample, paint, conform } = porcelain(p, true, ivory);
  // The dark palate returns around both cheeks to sit behind the fangs.
  // Span the tongue in one sweep so there is no lighting split mid-grin.
  surface(p, ink, 32, 6, (u, v) => {
    const q = 2 * u - 1;
    return [
      0.075 * q,
      -0.179 + 0.097 * v + 0.011 * q * q,
      0.173 + 0.031 * q ** 4 + 0.021 * v - 0.013 * sin(PI * v),
    ];
  });
  moving.set(p.pieces.at(-1)!, "mouth");
  surface(p, 0x58192b, 24, 6, (u, v) => {
    const q = 1 - 2 * u;
    return [
      0.071 * q,
      -0.165 + 0.01 * q * q + 0.012 * sin(PI * v) * sin(PI * q) ** 2,
      0.124 + (0.116 - 0.04 * q * q) * v,
    ];
  });
  moving.set(p.pieces.at(-1)!, "floor");
  for (const s of sides) {
    const pinna = p.pieces.length;
    ear(p, s);
    for (const g of p.pieces.slice(pinna)) moving.set(g, "ear");
    for (const g of eye(p, l, s, true, 0xf65915)) moving.set(g, "eye");
    // Raised red lacquer leaves run outward along the ridge above each orbit.
    paint(s, ink, [0.019, 0.04, 0.112, 0.147, 0.174, 0.11], 0.016, 0.004);
    paint(s, cinnabar, [0.017, 0.047, 0.096, 0.155, 0.176, 0.112], 0.011, 0.008, 0.006);
    paint(s, cinnabar, [0.016, 0.058, 0.056, 0.154, 0.112, 0.179], 0.012, 0.004);
    paint(s, gilt, [0.019, 0.071, 0.046, 0.163, 0.088, 0.193], 0.003, 0.005);
    paint(s, gilt, [0.02, 0.06, 0.107, 0.17, 0.166, 0.132], 0.002, 0.009);
    paint(s, cinnabar, [0.025, -0.019, 0.115, -0.081, 0.19, 0.009], 0.013, 0.003, 0.006);
    paint(s, gilt, [0.04, -0.038, 0.118, -0.086, 0.168, -0.027], 0.0028, 0.007);
    paint(s, cinnabar, [0.044, -0.055, 0.113, -0.1, 0.179, -0.049], 0.006);
    paint(s, gilt, [0.029, -0.018, 0.112, -0.044, 0.172, 0.044], 0.002, 0.005);
    for (let j = 0; j < 3; j++) {
      const [x, y, z] = sample(s * (0.109 + 0.021 * j), -0.013 + 0.011 * j, 0.005);
      const r = 0.005 - 0.0008 * j;
      p.orb(j === 1 ? cinnabar : gilt, x, y, z, r, r, 0.005);
    }
    // The ceramic canines taper from deep inside the curled upper lip.
    const throat = p.pieces.length;
    for (let j = 0; j < 2; j++) {
      const x = 0.045 + j * 0.021,
        z = 0.276 - j * 0.032;
      line(
        p,
        j ? pearl : ivory,
        [
          [x - 0.002, -0.087, z - 0.006, 0.006],
          [x - 0.001, -0.11, z, 0.014],
          [x, -0.129 + j * 0.008, z - 0.001, 0.011],
          [x + 0.003, -0.146 + j * 0.008, z - 0.006, 0.005],
          [x + 0.005, -0.156 + j * 0.015, z - 0.012, 0],
        ],
        s,
        9,
        3,
      );
    }
    for (const g of p.pieces.slice(throat)) moving.set(g, "mouth");
    paint(s, cinnabar, [0.002, -0.182, 0.075, -0.179, 0.094, -0.161], 0.004, 0.006);
    // Turn the glaze over the lifted upper lip and into the cheek.
    paint(s, cinnabar, [0.027, -0.128, 0.072, -0.118, 0.099, -0.085], 0.004, 0.003, 0.002);
    paint(s, gilt, [0.026, -0.126, 0.068, -0.117, 0.082, -0.103], 0.0015, 0.006);
    paint(s, cinnabar, [0.057, 0.146, 0.102, 0.206, 0.144, 0.151], 0.0075, 0.004);
    paint(s, gilt, [0.094, 0.136, 0.162, 0.173, 0.183, 0.086], 0.004, 0.007);

    // Each swept edge emerges from the cheek before peeling back.
    for (let i = 0; i < 3; i++) {
      const y = -0.1 - i * 0.021;
      line(
        p,
        i === 1 ? pearl : ivory,
        [
          [0.052, y - 0.006, 0.151, 0],
          [0.115, y + 0.03, 0.148 - i * 0.017, 0.031, 0.023],
          [0.173, y + 0.046, 0.134 - i * 0.031, 0.034, 0.022],
          [0.227 - i * 0.013, y + 0.072, 0.079 - i * 0.039, 0.018, 0.013],
          [0.286 - i * 0.019, y + 0.144 - i * 0.015, -0.053 - i * 0.043, 0],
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
        [0.085, -0.099, 0.194, 0],
        [0.151, -0.068, 0.172, 0.007],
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
  // Nose leather folds down into the philtrum. Twin nostrils return
  // inward below the upper rim of the muzzle.
  form(
    p,
    ink,
    [
      [-0.129, 0.002, 0.005, 0.33],
      [-0.118, 0.014, 0.013, 0.352],
      [-0.1, 0.032, 0.021, 0.357],
      [-0.088, 0.039, 0.021, 0.357],
      [-0.078, 0.041, 0.019, 0.353],
      [-0.07, 0.036, 0.018, 0.346],
      [-0.064, 0.021, 0.012, 0.342],
      [-0.061, 0.002, 0.005, 0.338],
    ],
    24,
  );
  for (const s of sides) {
    p.orb(smoke, s * 0.022, -0.097, 0.372, 0.014, 0.008, 0.006);
    p.orb(0x060512, s * 0.024, -0.1, 0.375, 0.009, 0.006, 0.004);
    line(
      p,
      0x483042,
      [
        [0.009, -0.106, 0.375, 0.001],
        [0.018, -0.093, 0.377, 0.0026],
        [0.031, -0.09, 0.373, 0.002],
        [0.036, -0.099, 0.362, 0],
      ],
      s,
      6,
      3,
    );
    for (let j = 0; j < 4; j++) {
      const [x, y, z] = sample(s * (0.035 + j * 0.012), -0.098 + 0.009 * sin(j * 5), 0.002);
      p.orb(0xb05f54, x, y, z, 0.0024, 0.0025, 0.003);
    }
  }
  // A six-petal crest of fired enamel ripples around an amber cabochon.
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3,
      len = i % 3 === 0 ? 0.066 : 0.038;
    for (const k of [1, 0.72]) {
      surface(p, k === 1 ? gilt : cinnabar, 8, 9, (u, v) => {
        const w = k * 0.023 * (u - 0.5) * sin(PI * v) ** 0.72;
        const r = 0.012 + v * len * k;
        return sample(
          r * sin(a) + w * cos(a),
          0.136 + r * cos(a) - w * sin(a),
          0.005 + 0.01 * (1 - k) + 0.004 * sin(PI * u),
        );
      });
    }
  }
  p.orb(ink, ...sample(0, 0.136, 0.013), 0.018, 0.02, 0.009);
  loop(p, gilt, 0, 0.136, sample(0, 0.136, 0.017)[2], 0.018, 0.003);
  p.orb(0xff962f, ...sample(0, 0.136, 0.022), 0.011, 0.014, 0.008);

  // Bake expression, pinna flex and pendant swing before batching. Each
  // clone can animate the sculpt without rewriting shared vertex data.
  for (const g of [...p.pieces, ...l.pieces]) {
    const part = moving.get(g);
    const base = g.attributes.position;
    const close = part === "eye" ? blink(g, true) : base.clone(),
      pin = part ? base.clone() : conform(g),
      sway = base.clone();
    g.morphAttributes.position = [close, pin, sway];
    for (let i = 0; i < base.count; i++) {
      const x = base.getX(i),
        y = base.getY(i),
        z = base.getZ(i);
      if (part === "eye") continue;
      if (part === "ear") {
        const tip = T.MathUtils.smoothstep(y, 0.112, 0.46);
        pin.setXYZ(i, x + Math.sign(x) * 0.104 * tip, y - 0.083 * tip * tip, z - 0.132 * tip);
      } else if (part === "tassel") {
        const t = max(0, -y - 0.07);
        sway.setXYZ(i, x + 0.45 * t, y + 0.075 * t, z - 0.45 * t);
      } else if (part === "floor") {
        pin.setY(i, y - 0.014);
        pin.setZ(i, z - 0.01);
      } else if (part !== "mouth" && z > 0.07 && y < 0) {
        // At rest the carved lower lip covers the canines. On attack it
        // rolls down from a hinge at each cheek while the muzzle curls.
        const q = abs(x);
        const hinge =
          (1 - T.MathUtils.smoothstep(q, 0.026, 0.116)) * T.MathUtils.smoothstep(z, 0.095, 0.218);
        const open =
          hinge * (1 - T.MathUtils.smoothstep(y + 0.152 - 0.026 * (q / 0.102) ** 2, -0.005, 0.004));
        const yy = y + 0.011 * open,
          zz = z + 0.018 * open;
        base.setXYZ(i, x, yy, zz);
        close.setXYZ(i, x, yy, zz);
        sway.setXYZ(i, x, yy, zz);
        pin.setY(i, pin.getY(i) - 0.013 * open);
        pin.setZ(i, pin.getZ(i) - 0.005 * open);
      }
    }
  }
  for (const g of p.pieces) expressionNormals(g, 1);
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
      const d = (0.111 + 0.048 * focus) * (1 - close * 0.84);
      child.scale.set(d, d * (1 - 0.42 * close), 1);
    }
  }
}
