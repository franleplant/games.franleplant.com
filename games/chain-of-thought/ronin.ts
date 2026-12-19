import { Color } from "three";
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

// The menpō is laid out in angular coordinates on an asymmetric depth
// profile. The two rims of each eye are physical edges of the porcelain.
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
      [0.289, 0.041, 0.058],
    ],
    24,
  );
  for (const side of sides) {
    const eye = (u: number) => 0.006 + 0.082 * u * u + 0.025 * u;
    const opening = (u: number) => arc((u - 0.058) / 0.56);
    const top = (u: number) => eye(u) + 0.025 * opening(u);
    const low = (u: number) => eye(u) - 0.031 * opening(u);
    const chin = (u: number) => -0.205 + 0.156 * u ** 1.4;
    const shell = (u: number, y: number, offset = 0): P3 => {
      const a = u * 1.69;
      const width = 0.194 - 0.101 * bell((y + 0.24) * 11) - 0.036 * bell((y - 0.282) * 12);
      const nose = 0.058 * bell(u * 6.6) * bell((y + 0.047) * 12);
      const cheek = 0.03 * bell((u - 0.45) * 5.6) * bell((y + 0.038) * 16);
      const z = 0.212 - 0.05 * bell((y + 0.227) * 11) - 0.052 * bell((y - 0.25) * 14);
      return [side * (width + offset) * sin(a), y, (z + offset) * cos(a) + nose + cheek + 0.009];
    };
    const run = (u: number, v: number) =>
      shell(u, top(u) + (0.224 - top(u)) * v, 0.006 + 0.013 * sin(PI * v));
    surface(p, enamel, 26, 7, run);
    surface(p, ink, 28, 3, (u, v) => shell(u, top(u), 0.008 - v * 0.029));
    surface(p, onyx, 24, 8, (u, v) =>
      shell(u, chin(u) + (low(u) - chin(u)) * v, 0.01 * sin(PI * v)),
    );
    surface(p, gilt, 26, 1, (u, v) => shell(u, low(u), 0.002 - v * 0.019));
    // A dark curved eye cup behind the open socket. Offset the highlights
    // slightly towards the bridge, leaving a visible black sclera.
    surface(p, ink, 17, 4, (u, v) => {
      const a = 0.047 + 0.587 * u;
      return shell(a, low(a) - 0.008 + (top(a) - low(a) + 0.016) * v, -0.014);
    });
    surface(l, suit.trim, 16, 3, (u, v) => {
      const a = 0.073 + 0.493 * u;
      return shell(
        a,
        eye(a) + 0.004 * (1 - u) + 0.024 * (v - 0.53) * arc(u) ** 0.8,
        -0.009 + 0.005 * arc(v),
      );
    });
    const iris = shell(0.278, eye(0.278), -0.003);
    l.orb(0xfff4d6, ...iris, 0.0085, 0.018, 0.008);
    surface(p, pigment, 22, 3, (u, v) => {
      const a = 0.042 + 0.792 * u;
      return shell(
        a,
        top(a) + 0.003 + (0.011 + 0.017 * arc(u)) * v + 0.052 * u ** 5,
        0.012 + 0.007 * arc(v),
      );
    });
    surface(p, ink, 24, 2, (u, v) => {
      const a = 0.047 + 0.665 * u;
      return shell(a, top(a) + 0.009 * v, 0.013);
    });
    // Nested blade shapes on the cheeks and brows follow the same curvature.
    for (let k = 0; k < 3; k++) {
      const feather = (u: number, v: number): P3 => {
        const a = 0.105 + 0.064 * k + u * (0.87 - 0.085 * k);
        const y =
          low(a) - 0.009 - k * 0.019 - 0.034 * arc(u) + 0.012 * u * u - 0.029 * v * arc(u);
        return shell(a, y, 0.014 + 0.005 * k + 0.014 * arc(v) * arc(u));
      };
      surface(p, k === 0 ? enamel : k === 1 ? pigment : gilt, 18, 3, feather);
      surface(p, k === 1 ? amber : pearl, 18, 1, (u, v) => feather(u, 0.07 * v));
    }
    surface(p, gilt, 24, 3, (u, v) => {
      const a = 0.019 + 0.88 * u;
      return shell(
        a,
        top(a) + 0.064 * arc(u * 0.88) + 0.021 * v * arc(u) + 0.022 * u,
        0.025 + 0.01 * arc(v) * arc(u),
      );
    });
    for (let k = 0; k < 2; k++) {
      surface(p, k ? gilt : pigment, 13, 3, (u, v) => {
        const a = 0.08 + 0.48 * u + 0.108 * k;
        return shell(
          a,
          0.088 + 0.072 * u + 0.05 * u * u + 0.023 * (v - 0.5) * arc(u),
          0.022 + 0.004 * arc(v),
        );
      });
    }
    for (let k = 0; k < 3; k++) {
      const slat = (u: number, v: number): P3 => {
        const a = 0.081 + u * (0.74 - k * 0.115);
        const y = -0.093 - 0.035 * k + 0.037 * u + 0.016 * u * u + 0.019 * arc(u) * (v - 0.5);
        return shell(a, y, 0.018 + 0.007 * arc(v));
      };
      surface(p, ink, 13, 3, slat);
      surface(p, k === 0 ? gilt : steel, 13, 2, (u, v) => slat(u, 0.08 + 0.173 * v));
    }
    surface(p, steel, 18, 3, (u, v) =>
      shell(u, chin(u) + 0.028 * arc(u) * v, 0.006 + 0.009 * arc(v)),
    );
    surface(p, gilt, 18, 1, (u, v) => shell(u, chin(u) + 0.006 * v, 0.011));
    // A gilded ridge ends in a recurved beak over the lacquered jaw.
    surface(p, onyx, 6, 14, (u, v) => {
      const a = u * (0.023 + 0.158 * arc(v));
      return shell(a, 0.101 - 0.233 * v + 0.056 * u * v, 0.021 + 0.025 * (1 - u) * arc(v));
    });
    line(
      p,
      gilt,
      [
        [0.007, 0.115, 0.227, 0.003],
        [0.009, 0.051, 0.263, 0.008],
        [0.015, -0.019, 0.309, 0.009],
        [0.012, -0.068, 0.314, 0.009],
        [0.001, -0.136, 0.27, 0.001],
      ],
      side,
      7,
    );
    line(
      p,
      gilt,
      [
        [0.06, -0.054, 0.258, 0.002],
        [0.093, -0.025, 0.217, 0.008],
        [0.152, -0.024, 0.164, 0.007],
        [0.185, 0.022, 0.06, 0.001],
      ],
      side,
      7,
    );
    // Small cord bosses and the tapered guards below the ears.
    loop(p, amber, side * 0.184, -0.034, 0.022, 0.048, 0.012, 0, PI / 2);
    stud(p, gilt, side * 0.197, -0.034, 0.022, 0.012, 0.028, 0.028);
    stud(p, pigment, side * 0.209, -0.034, 0.022, 0.005, 0.015, 0.015);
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
        [0.143, 0.187, 0.116, 0.029],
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
  const crest = (u: number, v: number): P3 => [
    (u - 0.5) * 0.074 * arc(v),
    0.191 - 0.143 * v,
    0.227 + 0.047 * v + 0.009 * arc(u),
  ];
  surface(p, gilt, 4, 9, crest);
  surface(p, pigment, 3, 8, (u, v) => crest(0.25 + 0.5 * u, 0.18 + 0.62 * v));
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
