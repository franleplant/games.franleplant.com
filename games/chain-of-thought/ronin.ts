import { Color, Mesh, type Group } from "three";
import { blink, eye, expressionNormals, porcelain } from "./porcelain.ts";
import type { Motion } from "./flow.ts";
import type { Parts } from "./models.ts";
import type { Suit } from "./lacquer.ts";
import { form, line, loop, sides, tau, stud, surface, type P3 } from "./forge.ts";

const { sin, cos, PI, exp, min, max } = Math;
const ink = 0x100d1b,
  onyx = 0x201e2d,
  steel = 0x413548,
  gilt = 0xedb354,
  amber = 0x985226,
  pearl = 0xffefcf;
const arc = (x: number) => sin(PI * min(1, max(0, x)));
const bell = (x: number) => exp(-x * x);

// The gilded edges follow the bill and brow of the exported menpō.
export function firebird(p: Parts, l: Parts, hair: Parts, suit: Suit) {
  const pigment = suit.silk;
  const enamel = suit.shell;
  form(
    hair,
    ink,
    [
      [-0.192, 0.075, 0.079, -0.019],
      [-0.135, 0.131, 0.144, -0.029],
      [-0.068, 0.156, 0.175, -0.024],
      [0.043, 0.176, 0.191, -0.021],
      [0.133, 0.189, 0.199, -0.011],
      [0.232, 0.14, 0.163],
      // The topknot passes through the opening at the crown of the
      // kasa. Keep the stem inside its binding as the brim tilts.
      [0.274, 0.084, 0.093],
      [0.301, 0.061, 0.062],
      [0.353, 0.059, 0.062, -0.007],
      [0.402, 0.055, 0.06, -0.014],
    ],
    24,
  );
  for (let i = 0; i < 3; i++)
    hair.ring(i === 1 ? amber : pigment, 0, 0.309 + 0.012 * i, -0.003, 0.063, 0.007, PI / 2);
  const { sample, paint, conform } = porcelain(p, false, enamel);
  for (const side of sides) {
    for (const g of eye(p, l, side, false, suit.trim))
      g.morphAttributes.position = [blink(g, false)];
    paint(side, ink, [0.019, 0.035, 0.142, 0.151, 0.187, 0.089], 0.024, 0.0048);
    paint(side, pigment, [0.018, 0.034, 0.128, 0.143, 0.192, 0.094], 0.016, 0.008, 0.008);
    paint(side, gilt, [0.028, 0.058, 0.123, 0.177, 0.189, 0.127], 0.0044, 0.008, 0.006);
    paint(side, pigment, [0.025, 0.082, 0.08, 0.122, 0.135, 0.177], 0.009);
    for (let i = 0; i < 3; i++) {
      const x = 0.07 + i * 0.023;
      paint(
        side,
        amber,
        [x, 0.133 + 0.009 * i, x + 0.012, 0.145 + 0.007 * i, x + 0.045, 0.18 + 0.006 * i],
        0.0025,
      );
    }
    paint(side, gilt, [0.026, 0.108, 0.054, 0.136, 0.065, 0.167], 0.0025);
    // White lacquer sweeps across the lower lid into the ear fittings.
    paint(side, ink, [0.057, -0.032, 0.131, -0.078, 0.186, 0.029], 0.018, 0.003, 0.005);
    paint(side, pigment, [0.053, -0.03, 0.139, -0.071, 0.186, 0.028], 0.015, 0.008, 0.005);
    paint(side, gilt, [0.057, -0.052, 0.136, -0.084, 0.186, 0.019], 0.003, 0.01);
    paint(side, pearl, [0.052, -0.025, 0.128, -0.067, 0.189, 0.034], 0.006, 0.012, 0.008);
    for (let k = 0; k < 3; k++) {
      const x = 0.072 + 0.015 * k;
      const [a, b, d] = sample(side * x, -0.032 - 0.003 * k, 0.018);
      stud(p, gilt, a, b, d, 0.005 - 0.0005 * k);
    }
    // Nested throat vanes. A narrow metallic leading edge is rolled over
    // the hollow just behind the jaw.
    for (let k = 0; k < 3; k++) {
      const y = -0.12 - 0.023 * k;
      paint(
        side,
        k === 0 ? amber : steel,
        [0.031, y, 0.114, y + 0.033, 0.16 - 0.016 * k, y + 0.081],
        0.007,
        0.004,
        0.007,
      );
      paint(
        side,
        k === 0 ? gilt : amber,
        [0.031, y + 0.002, 0.114, y + 0.038, 0.16 - 0.016 * k, y + 0.083],
        0.0019,
        0.01,
        0.005,
      );
    }
    // Fold the raised central keel and the edges of the nostrils into the bill.
    paint(side, gilt, [0.006, 0.107, 0.019, -0.058, 0.001, -0.136], 0.005, 0.005, 0.006);
    paint(side, gilt, [0.017, -0.014, 0.032, -0.048, 0.022, -0.082], 0.0021, 0.005);
    paint(side, ink, [0.02, -0.023, 0.04, -0.034, 0.029, -0.056], 0.007, 0.007, 0.003);
    paint(side, amber, [0.024, -0.024, 0.043, -0.03, 0.03, -0.055], 0.002, 0.012);
    // Dark angled cuts in the lower cheek have a golden foil return.
    for (let i = 0; i < 3; i++) {
      const x = 0.077 + i * 0.012,
        y = -0.075 + 0.002 * i;
      paint(side, gilt, [x, y, x + 0.004, y + 0.005, x + 0.006, y + 0.014], 0.002, 0.007);
    }
    // Overlapping primaries curve out of the ear mount and fold back
    // towards the hair line. The fluted ridges carry a warm rolled hem.
    for (let k = 0; k < 3; k++) {
      const vane = (u: number, v: number, d = 0): P3 => {
        const w =
          (v - 0.5) *
          (0.056 + 0.015 * sin(PI * u)) *
          (1 - u * u) *
          (0.18 + 0.82 * arc(0.5 * u) ** 0.58);
        const curve = sin(u * PI);
        return [
          side *
            (0.194 +
              0.018 * k * curve +
              0.047 * curve +
              0.013 * sin(v * PI) * (1 - u) +
              0.025 * u +
              0.014 * k * u +
              d),
          -0.043 - 0.009 * k + (0.203 - 0.035 * k) * u + 0.019 * curve + w * 0.85,
          0.018 - (0.148 + 0.03 * k) * u + w * 1.57 + 0.051 * curve,
        ];
      };
      surface(p, k === 0 ? gilt : k === 1 ? pigment : steel, 12, 5, (u, v) => vane(u, v));
      surface(p, k === 1 ? gilt : pearl, 12, 1, (u, v) => vane(u, v * 0.14, 0.003));
      surface(p, k === 2 ? gilt : pearl, 12, 1, (u, v) => vane(u, 0.88 + v * 0.12, 0.003));
      surface(p, ink, 12, 2, (u, v) => vane(u, 0.34 + 0.14 * v, 0.003));
    }
    // Small cord bosses and the tapered guards below the ears.
    loop(p, amber, side * 0.202, -0.034, 0.022, 0.042, 0.009, 0, PI / 2);
    stud(p, gilt, side * 0.21, -0.034, 0.022, 0.012, 0.03, 0.03);
    stud(p, pigment, side * 0.221, -0.034, 0.022, 0.005, 0.015, 0.015);
    for (let k = 0; k < 3; k++) {
      const plate = (u: number, v: number): P3 => {
        const x = 0.181 - 0.009 * k + 0.017 * arc(u) + 0.008 * v;
        return [
          side * x,
          -0.048 - 0.033 * k - 0.061 * v + 0.043 * u + 0.026 * sin(u * PI),
          0.064 - 0.166 * u - 0.016 * v,
        ];
      };
      surface(p, k === 0 ? amber : onyx, 11, 3, plate);
      surface(p, gilt, 11, 1, (u, v) => plate(u, 0.9 + 0.1 * v));
    }
    // The helmet liner is combed backwards. Taper individual locks into
    // the nape and bring only two wisps in front of the ear guards.
    for (let i = 0; i < 11; i++) {
      const t = i * 0.13 + 0.04,
        end = -0.124 - 0.093 * sin(i * 32) ** 2;
      const strand = (u: number, v: number): P3 => {
        const a =
          t + 0.52 * (1 - v) + 0.237 * v + 0.14 * sin(PI * v) + (u - 0.5) * 0.33 * (1 - v * v);
        const r = 0.101 + 0.11 * sin((0.04 + 0.924 * v) * PI) ** 0.68 + 0.009 * arc(u);
        return [
          side * (r * sin(a) + 0.036 * v),
          0.246 + (end - 0.246) * v + 0.01 * arc(u),
          -0.035 - r * cos(a) - 0.151 * v ** 2,
        ];
      };
      surface(hair, i % 2 ? 0x201e30 : 0x171525, 4, 8, strand);
      surface(hair, i % 3 ? 0x343145 : 0x4e4352, 1, 9, (u, v) => strand(0.4 + u * 0.034, v));
    }
    line(
      hair,
      ink,
      [
        [0.13, 0.212, 0.064, 0.013],
        [0.143, 0.185, 0.104, 0.022],
        [0.178, 0.087, 0.104, 0.02],
        [0.189, -0.008, 0.081, 0.013],
        [0.181, -0.1, 0.136, 0.007],
        [0.201, -0.222, 0.122, 0],
      ],
      side,
      7,
      3,
    );
  }
  const crest = (u: number, v: number, scale: number, pad: number): P3 => {
    const y = 0.13 + scale * (0.072 - 0.154 * v);
    return sample((u - 0.5) * 0.061 * scale * arc(v) ** 1.6, y, pad + 0.013 * arc(v) * arc(u));
  };
  surface(p, gilt, 7, 15, (u, v) => crest(u, v, 1, 0.005));
  surface(p, pigment, 6, 14, (u, v) => crest(u, v, 0.74, 0.014));
  surface(p, gilt, 4, 11, (u, v) => crest(u, v, 0.42, 0.02));
  for (const g of p.pieces) {
    g.morphAttributes.position = [conform(g)];
    expressionNormals(g, 0);
  }
}

export function firebirdEyes(head: Group, frame: Motion, focus: number, hurt: number) {
  const reflex = frame.reduced ? 0 : bell(((frame.time % 4.12) - 1.89) / 0.066);
  const close = min(1, max(reflex * (1 - focus), 0.31 * focus, 0.74 * hurt, frame.defeat ?? 0));
  // The lacquer shell and its lit eye cups are separate batches. Only the
  // aperture contracts on a blink. A full wind-up engages the frown.
  const tension = min(1, max(focus, 0.74 * hurt));
  for (const child of head.children) {
    if (child instanceof Mesh && child.morphTargetInfluences?.length === 1)
      child.morphTargetInfluences[0] = child.geometry.morphAttributes.normal ? tension : close;
  }
}

// Pressed cuirass with a recessed waist, arched breast, and nested
// gilt ribs. The spine remains bare under the feather saddle.
export function cuirass(p: Parts, l: Parts, c: Suit) {
  form(
    p,
    ink,
    [
      [-0.039, 0.223, 0.159],
      [0.103, 0.221, 0.15],
      [0.237, 0.239, 0.17],
      [0.368, 0.282, 0.184],
      [0.487, 0.347, 0.199],
      [0.554, 0.371, 0.171],
      [0.625, 0.254, 0.144],
      [0.704, 0.129, 0.127],
      [0.826, 0.113, 0.101],
    ],
    24,
    0.018,
    true,
  );
  for (let j = 0; j < 4; j++) {
    const rib = (u: number, v: number, pad = 0): P3 => {
      const a = u * tau + PI,
        height = j * 0.073 + 0.104 * v;
      const r = 0.026 * arc(v) + 0.083 * (height * 2.9) ** 2 - 0.013 * sin(a * 2) ** 2 + pad;
      return [
        (0.249 + r) * sin(a),
        0.019 + height + 0.044 * sin(a) ** 2 + 0.034 * cos(4 * a) * v - 0.021 * cos(a),
        (0.182 + 0.58 * r) * cos(a),
      ];
    };
    surface(p, j % 2 ? 0x36374a : 0x222737, 28, 4, (u, v) => rib(u, v));
    surface(p, j === 0 ? gilt : amber, 28, 1, (u, v) => rib(u, 0.075 * v, 0.004));
    surface(p, ink, 28, 1, (u, v) => rib(u, 0.012, -0.017 * v));
    for (const s of sides) {
      const t = 0.5 + 0.091 * s;
      const [x, y, z] = rib(t, 0.39, 0.011);
      stud(p, gilt, x, y, z, 0.011);
      surface(p, c.silk, 4, 4, (u, v) =>
        rib(t + 0.012 * (u - 0.5) + s * 0.011 * v, 0.29 + 0.71 * v, 0.011 + 0.011 * arc(u)),
      );
    }
  }
  const chest = (u: number, v: number, pad = 0): P3 => {
    const a = u * tau + PI,
      x = sin(a),
      z = cos(a);
    const volume = 0.046 * arc(v) - 0.011 * bell(x * 7);
    const width = 0.294 + 0.034 * v + volume - 0.05 * v ** 6;
    return [
      (width + pad) * x,
      0.264 + 0.082 * x * x + 0.051 * Math.abs(x) + v * (0.395 - 0.115 * x * x),
      (0.214 - 0.06 * v ** 3 + volume + pad) * z,
    ];
  };
  surface(p, 0x2e3444, 36, 10, (u, v) => chest(u, v), true);
  for (const s of sides) {
    // Overlapping, upturned pinions assembled along the sagittal ridge.
    for (let j = 0; j < 4; j++) {
      const pinion = (u: number, v: number, pad = 0): P3 => {
        const a = 0.009 + 0.24 * u - 0.015 * j * u;
        const v0 = 0.032 + 0.128 * j + 0.033 * j * u + 0.243 * u ** 2;
        return chest(
          0.5 + s * a,
          v0 + (0.22 - 0.026 * j) * v * (1 - u ** 2),
          0.006 + 0.019 * arc(v) + 0.015 * (1 - u) + pad,
        );
      };
      surface(p, j === 3 ? c.shell : j === 2 ? 0x716353 : 0x2e3646, 14, 5, (u, v) =>
        pinion(u, v),
      );
      surface(p, j === 3 ? pearl : gilt, 14, 1, (u, v) => pinion(u, 0.125 * v, 0.005));
      surface(p, amber, 14, 1, (u, v) => pinion(u, 0.02, -0.012 * v));
    }
    // Rolled leather harness, with pale piping continuing over the scapula.
    line(
      p,
      onyx,
      [
        [0.135, 0.438, 0.212, 0.032],
        [0.221, 0.526, 0.169, 0.053],
        [0.284, 0.61, 0.057, 0.057],
        [0.271, 0.603, -0.091, 0.045],
        [0.178, 0.439, -0.191, 0.04],
        [0.056, 0.327, -0.226, 0.025],
      ],
      s,
      8,
    );
    line(
      p,
      gilt,
      [
        [0.154, 0.439, 0.24, 0.005],
        [0.214, 0.526, 0.217, 0.01],
        [0.27, 0.66, 0.045, 0.009],
        [0.266, 0.639, -0.123, 0.008],
        [0.162, 0.433, -0.232, 0.008],
        [0.03, 0.302, -0.251, 0.003],
      ],
      s,
      5,
    );
    loop(p, amber, s * 0.221, 0.512, 0.2, 0.048, 0.011, 0, s * 0.61);
    stud(p, gilt, s * 0.223, 0.513, 0.209, 0.034, 0.034, 0.027);
    stud(p, c.silk, s * 0.234, 0.515, 0.229, 0.013, 0.017, 0.014);
    line(
      p,
      gilt,
      [
        [0.047, 0.223, -0.227, 0.007],
        [0.101, 0.282, -0.22, 0.016],
        [0.167, 0.339, -0.203, 0.017],
        [0.236, 0.425, -0.149, 0],
      ],
      s,
      7,
    );
  }
  for (const s of sides) {
    line(
      p,
      gilt,
      [
        [0.003, 0.326, 0.294, 0.004],
        [0.023, 0.396, 0.278, 0.009],
        [0.02, 0.473, 0.278, 0.008],
        [0.004, 0.493, 0.275, 0.001],
      ],
      s,
      5,
    );
    line(
      p,
      onyx,
      [
        [0.074, 0.351, 0.278, 0.01],
        [0.147, 0.367, 0.243, 0.028],
        [0.252, 0.41, 0.168, 0.021],
        [0.337, 0.466, 0.061, 0.003],
      ],
      s,
      6,
    );
  }
  for (const side of sides) {
    const h = side === 1 ? 0.327 : 0.318,
      z = side === 1 ? 0.257 : -0.223;
    loop(p, amber, 0, h, z, 0.081, 0.017);
    loop(p, gilt, 0, h, z + side * 0.012, 0.068, 0.009);
    stud(p, ink, 0, h, z, 0.072, 0.085, 0.024);
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3;
      surface(p, gilt, 4, 5, (u, v) => {
        const radius = 0.025 + 0.061 * v;
        const w = arc(v) * 0.027 * (u - 0.5);
        return [
          radius * sin(a) + w * cos(a),
          h + radius * cos(a) - w * sin(a),
          z + side * (0.021 + 0.014 * arc(u)),
        ];
      });
    }
    stud(l, c.trim, 0, h, z + side * 0.027, 0.025, 0.041, 0.014);
  }
  scarf(p, c);
}

// Model each crossing of the wrap in cylindrical coordinates. Gathering
// along the upper lip gives the neck clear space behind the jaw.
function scarf(p: Parts, c: Suit) {
  const hue = new Color(c.silk);
  for (let j = 0; j < 4; j++) {
    const seam = (u: number, v: number, pad = 0): P3 => {
      const a = (u - 0.44) * tau;
      const bias = 0.077 * sin(a + j * 1.87) + 0.017 * cos(a * 3 - j);
      const pinch = 0.024 * bell((sin(a) + 0.59) * 4) * max(0, -cos(a));
      const roll = 0.027 * arc(v) ** 0.71 - 0.003 * arc(v * 2.1);
      const radius =
        0.272 -
        0.023 * j -
        0.011 * v +
        roll +
        0.016 * sin(a * 3 + j * 1.176) +
        0.014 * sin(a * 5 + 0.8 * v) +
        pad -
        pinch;
      return [
        radius * sin(a),
        0.542 +
          0.047 * j +
          0.127 * v +
          bias * (1 - 0.5 * v) -
          0.043 * cos(a) -
          0.018 * cos(2 * a) +
          0.012 * arc(v),
        radius * cos(a) + 0.009,
      ];
    };
    surface(p, c.silk, 40, 7, (u, v) => seam(u, v));
    const { uv, color } = p.pieces.at(-1)!.attributes;
    for (let i = 0; i < uv.count; i++) {
      const a = uv.getX(i),
        v = uv.getY(i);
      const value =
        (0.355 + 0.58 * arc(v) ** 0.68 + 0.089 * cos(tau * (a * 4 + 0.27 * j))) *
        (0.68 + 0.099 * j);
      color.setXYZ(i, hue.r * value, hue.g * value * 0.79, hue.b * value + 0.006);
    }
    if (!j || j === 3) {
      surface(p, amber, 40, 1, (u, v) => seam(u, 0.067 + v * 0.029, 0.003));
      for (let i = 0; i < 36; i++)
        surface(p, pearl, 1, 1, (u, v) => seam((i + 0.46 * u) / 36, 0.089 + v * 0.012, 0.004));
    }
  }
  line(
    p,
    c.silk,
    [
      [-0.102, 0.692, -0.146, 0.061],
      [-0.157, 0.664, -0.194, 0.074],
      [-0.168, 0.604, -0.224, 0.04],
      [-0.241, 0.616, -0.26, 0.028],
      [-0.296, 0.671, -0.261, 0],
    ],
    1,
    8,
    3,
  );
}
