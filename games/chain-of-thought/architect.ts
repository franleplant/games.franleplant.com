import * as T from "three";
import { form, line, loop, stud, surface, sides, tau, type P3 } from "./forge.ts";
import type { Parts } from "./models.ts";

const { PI, sin, cos, exp, abs } = Math;
const gold = 0xf0b353,
  light = 0xffdf89,
  bronze = 0xa45622,
  ink = 0x171322,
  indigo = 0x342843,
  wine = 0x861533,
  red = 0xd33127,
  fire = 0xff481d,
  pearl = 0xfff5b7;

// A front plate shaped around the cheekbones, eye sockets and muzzle.
// All the fine inlay uses the same relief, even at the turned-up temples.
function relief(x: number, y: number) {
  const ridge = (u: number, v: number) => exp(-u * u - v * v);
  const w = abs(x);
  return (
    0.254 -
    1.82 * x * x -
    0.97 * y * y +
    0.049 * ridge(x / 0.046, (y + 0.018) / 0.135) +
    0.049 * ridge(x / 0.042, (y + 0.073) / 0.036) +
    0.019 * ridge((w - 0.046) / 0.022, (y + 0.085) / 0.018) +
    0.029 * ridge((w - 0.141) / 0.063, (y + 0.045) / 0.044) -
    0.022 * ridge((w - 0.102) / 0.069, (y - 0.03) / 0.042) +
    0.023 * ridge((w - 0.096) / 0.078, (y - 0.081) / 0.034) +
    0.036 * ridge(x / 0.096, (y + 0.15) / 0.058) +
    0.023 * ridge(x / 0.075, (y + 0.219) / 0.035)
  );
}

export function countenance(p: Parts, l: Parts, spirit = false) {
  // Sculpt the cranium in sections so the rim returns cleanly under the jaw.
  form(
    p,
    ink,
    [
      [-0.264, 0.016, 0.027, 0.159],
      [-0.205, 0.124, 0.153, 0.046],
      [-0.134, 0.187, 0.187, -0.012],
      [-0.043, 0.244, 0.232, -0.037],
      [0.062, 0.257, 0.251, -0.042],
      [0.181, 0.253, 0.223, -0.046],
      [0.256, 0.221, 0.196, -0.061],
      [0.323, 0.153, 0.14, -0.069],
      [0.382, 0.002, 0.002, -0.063],
    ],
    24,
    0.035,
  );

  const width = (v: number) =>
    0.247 * Math.pow(Math.max(0, sin(PI * v)), 0.36) * (0.83 + 0.28 * v);
  surface(p, spirit ? 0xb44025 : 0xe89b47, 36, 28, (u, v) => {
    const x = (2 * u - 1) * width(v),
      y = -0.266 + v * 0.579;
    return [x, y, relief(x, y)];
  });
  for (const s of sides) {
    const trace = (c: number, xy: number[][]) =>
      line(
        p,
        c,
        xy.map(([x, y, r]) => [x, y, relief(x, y) + 0.005, r]),
        s,
        5,
        3,
      );
    // Inlaid sun rays trace the tear ducts, jaw and bridge. Each curve
    // follows the underlying facial relief all the way to the temple.
    trace(ink, [
      [0.076, -0.213, 0.002],
      [0.154, -0.132, 0.009],
      [0.189, -0.089, 0.011],
      [0.213, -0.008, 0.002],
    ]);
    trace(spirit ? light : 0xad281c, [
      [0.158, 0.012, 0.002],
      [0.179, -0.033, 0.014],
      [0.172, -0.074, 0.007],
      [0.124, -0.118, 0],
    ]);
    trace(bronze, [
      [0.021, 0.055, 0.002],
      [0.044, 0.009, 0.008],
      [0.038, -0.039, 0.004],
      [0.052, -0.079, 0],
    ]);
    trace(light, [
      [0.008, 0.036, 0.002],
      [0.016, -0.025, 0.005],
      [0.017, -0.066, 0.003],
      [0.011, -0.073, 0],
    ]);
    trace(ink, [
      [0.083, -0.017, 0.002],
      [0.122, -0.008, 0.004],
      [0.184, 0.027, 0.005],
      [0.215, 0.086, 0],
    ]);
    trace(red, [
      [0.017, 0.205, 0.001],
      [0.043, 0.18, 0.006],
      [0.067, 0.148, 0.007],
      [0.142, 0.183, 0.003],
      [0.179, 0.184, 0],
    ]);
    trace(gold, [
      [0.013, 0.085, 0.002],
      [0.052, 0.124, 0.009],
      [0.054, 0.174, 0.005],
      [0.023, 0.211, 0.002],
    ]);
    trace(bronze, [
      [0.002, -0.264, 0.006],
      [0.113, -0.198, 0.009],
      [0.207, -0.082, 0.011],
      [0.242, 0.059, 0.012],
      [0.18, 0.21, 0],
    ]);
    trace(light, [
      [0.077, -0.191, 0],
      [0.148, -0.121, 0.008],
      [0.18, -0.092, 0.012],
      [0.202, -0.042, 0],
    ]);
    trace(ink, [
      [0.029, 0.065, 0.006],
      [0.092, 0.076, 0.021],
      [0.169, 0.118, 0.016],
      [0.246, 0.188, 0],
    ]);
    trace(light, [
      [0.012, 0.059, 0.003],
      [0.085, 0.097, 0.011],
      [0.154, 0.136, 0.008],
      [0.245, 0.194, 0],
    ]);
    trace(0x742322, [
      [0.012, -0.089, 0],
      [0.029, -0.095, 0.005],
      [0.046, -0.09, 0],
    ]);
    trace(0x872222, [
      [0, -0.142, 0.01],
      [0.028, -0.14, 0.012],
      [0.064, -0.146, 0.006],
      [0.085, -0.14, 0],
    ]);
    trace(0xb53425, [
      [0, -0.164, 0.011],
      [0.037, -0.16, 0.01],
      [0.071, -0.149, 0],
    ]);
    trace(ink, [
      [0, -0.153, 0.004],
      [0.032, -0.152, 0.004],
      [0.078, -0.145, 0],
    ]);
    for (const [j, col] of [ink, fire, pearl].entries()) {
      surface(j ? l : p, col, 12, 3, (u, v) => {
        const x = 0.035 + 0.17 * u + j * (0.009 - 0.022 * u),
          y =
            0.039 +
            0.045 * u * u -
            0.035 * sin(PI * u) +
            (v - 0.5) * (0.06 - j * 0.02) * sin(PI * u);
        return [s * x, y, relief(x, y) + 0.006 + 0.004 * j];
      });
    }
    trace(bronze, [
      [0.028, 0.021, 0.002],
      [0.083, -0.015, 0.007],
      [0.17, 0.019, 0.008],
      [0.233, 0.098, 0],
    ]);
    trace(red, [
      [0.142, 0.002, 0],
      [0.144, -0.04, 0.007],
      [0.139, -0.058, 0],
    ]);

    surface(p, bronze, 5, 22, (u, v) => {
      const x = width(v),
        y = -0.266 + 0.579 * v;
      return [
        s * x * (1 - 0.197 * u + 0.116 * sin(u * PI)),
        y,
        relief(x, y) * (1 - u) + (0.104 - 0.227 * sin(PI * v)) * u,
      ];
    });
    // Lamellae run under the tiara and overlap across the occiput.
    for (let i = 0; i < 3; i++) {
      const fillet = (u: number, v: number): P3 => {
        const a = -0.36 + 2.132 * u,
          r = 0.271 - 0.018 * i + 0.018 * sin(PI * v);
        return [
          s * r * cos(a),
          -0.081 + 0.338 * u + 0.067 * i + v * 0.086 + 0.036 * sin(u * PI),
          -0.041 - r * sin(a),
        ];
      };
      surface(p, i === 1 ? wine : indigo, 14, 2, fillet, true);
      surface(p, i === 1 ? light : bronze, 14, 1, (u, v) => fillet(u, v * 0.154));
    }
    line(
      p,
      light,
      [
        [0.067, 0.128, 0.211, 0.004],
        [0.098, 0.188, 0.199, 0.016],
        [0.163, 0.226, 0.156, 0.009],
        [0.243, 0.219, 0.084, 0],
      ],
      s,
    );
    if (spirit) {
      // Red lacquer deities emerge between the crown blades. Their swept
      // horns leave the middle face's white-gold ridge unbroken.
      line(
        p,
        gold,
        [
          [0.129, 0.199, 0.169, 0.031],
          [0.233, 0.276, 0.068, 0.081],
          [0.276, 0.374, -0.051, 0.053],
          [0.221, 0.543, -0.189, 0],
        ],
        s,
        8,
        3,
      );
      line(
        p,
        light,
        [
          [0.108, 0.169, 0.171, 0.001],
          [0.27, 0.247, 0.087, 0.014],
          [0.332, 0.368, -0.063, 0.011],
          [0.221, 0.543, -0.189, 0],
        ],
        s,
      );
      stud(p, gold, 0.233 * s, 0.017, 0.088, 0.039, 0.088, 0.036);
      loop(p, gold, s * 0.24, -0.105, 0.038, 0.068, 0.013);
      continue;
    }
    // Flaring temple blades, earrings and hair worn high.
    for (let j = 0; j < 3; j++) {
      const i = j * 0.072;
      line(
        p,
        j === 1 ? bronze : gold,
        [
          [0.192, 0.121 - i, 0.104, 0.027],
          [0.299, 0.176 - i, 0.044, 0.052],
          [0.39 + i, 0.299 - i * 1.51, -0.084, 0.033],
          [0.379 + 1.47 * i, 0.547 - 2 * i, -0.222, 0],
        ],
        s,
      );
      line(
        p,
        light,
        [
          [0.182, 0.132 - i, 0.147, 0.004],
          [0.308, 0.186 - i, 0.093, 0.01],
          [0.402 + i, 0.31 - i * 1.51, -0.059, 0],
        ],
        s,
      );
    }
    loop(p, gold, s * 0.26, -0.106, 0.04, 0.065, 0.012);
    stud(p, light, s * 0.257, -0.06, 0.075, 0.034);
    stud(l, fire, s * 0.26, -0.171, 0.042, 0.026, 0.052, 0.026);
    line(
      p,
      red,
      [
        [0.26, -0.195, 0.04, 0.014],
        [0.264, -0.306, 0.058, 0.026],
        [0.29, -0.388, 0.07, 0],
      ],
      s,
    );
  }
  stud(p, ink, 0, 0.151, 0.234, 0.051, 0.087, 0.026);
  stud(l, fire, 0, 0.151, 0.25, 0.032, 0.066, 0.021);
  stud(l, pearl, 0, 0.151, 0.268, 0.011, 0.043, 0.012);
  if (spirit) {
    form(
      p,
      indigo,
      [
        [0.173, 0.233, 0.23, -0.046],
        [0.276, 0.196, 0.181, -0.044],
        [0.363, 0.104, 0.101, -0.068],
        [0.445, 0.002, 0.002, -0.117],
      ],
      18,
      0.105,
    );
    stud(p, gold, 0, 0.278, 0.161, 0.052, 0.104, 0.064);
    return;
  }
  form(
    p,
    ink,
    [
      [0.171, 0.235, 0.207, -0.056],
      [0.335, 0.18, 0.18, -0.056],
      [0.41, 0.114, 0.1, -0.061],
      [0.505, 0.154, 0.133, -0.088],
      [0.589, 0.118, 0.115, -0.089],
      [0.63, 0.001, 0.001, -0.102],
    ],
    22,
    0.09,
  );
  for (const y of [0.379, 0.422, 0.585]) loop(p, gold, 0, y, -0.068, 0.131, 0.015, PI / 2);
  // The crown's leaves overlap and fold across a bright spine.
  for (let i = -2; i <= 2; i++) {
    const leaf = (u: number, v: number, depth = 0): P3 => {
      const a = (u - 0.5) * 2;
      return [
        i * (0.077 + 0.046 * v) + a * (0.051 + 0.028 * sin(v * PI)) * (1 - v ** 4),
        0.216 + v * (0.501 - abs(i) * 0.089) + 0.064 * sin(PI * v),
        0.237 - 0.103 * v - 0.096 * v * v - 0.024 * i * i - 0.042 * abs(a) * (1 - v ** 4) + depth,
      ];
    };
    surface(p, i % 2 ? bronze : gold, 6, 7, (u, v) => leaf(u, v));
    // Raised fillets frame a ruby set into each overlapping crown leaf.
    surface(p, ink, 4, 6, (u, v) => leaf(0.184 + 0.632 * u, 0.086 + 0.754 * v, 0.003));
    for (const edge of [0.19, 0.777])
      surface(p, light, 1, 6, (u, v) => leaf(edge + 0.033 * u, 0.119 + 0.623 * v, 0.006));
    const gem = leaf(0.5, 0.182, 0.012);
    stud(p, bronze, ...gem, 0.032, 0.05, 0.021);
    stud(p, red, gem[0], gem[1], gem[2] + 0.016, 0.019, 0.035, 0.017);
    stud(l, fire, gem[0], gem[1] + 0.009, gem[2] + 0.032, 0.007, 0.016, 0.004);
    surface(p, light, 2, 6, (u, v) => leaf(0.455 + 0.09 * u, 0.04 + 0.93 * v, 0.005));
  }
}

export function stole(p: Parts, l: Parts) {
  for (const s of sides) {
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) * 1.74) / 12;
      stud(
        p,
        i % 3 === 1 ? gold : 0x631628,
        s * 0.332 * sin(a),
        0.213 + 0.44 * (1 - cos(a)),
        0.272 - 0.213 * (1 - cos(a)),
        0.043,
      );
    }
    line(
      p,
      gold,
      [
        [0.042, 0.13, 0.285, 0.009],
        [0.207, 0.185, 0.251, 0.012],
        [0.34, 0.416, 0.154, 0.011],
        [0.299, 0.601, -0.047, 0.012],
      ],
      s,
    );
  }
  for (const s of sides) {
    // Ribbed breastplate fans into the six separate shoulder sockets.
    for (let i = 0; i < 3; i++) {
      const rib = (u: number, v: number, z = 0): P3 => {
        const h = 0.127 * i;
        return [
          s * (0.083 + 0.309 * u + 0.084 * v * sin(PI * u)),
          0.132 + h + 0.176 * u * u + 0.153 * v - 0.041 * sin(2 * PI * u),
          0.256 + 0.074 * sin(PI * u) - 0.129 * u * u + 0.027 * sin(PI * v) + z,
        ];
      };
      surface(p, i === 1 ? wine : indigo, 8, 4, (u, v) => rib(u, v), true);
      surface(p, i === 1 ? gold : bronze, 8, 1, (u, v) => rib(u, 0.818 + 0.176 * v, 0.006));
      surface(p, light, 8, 1, (u, v) => rib(u, 0.78 + 0.042 * v, 0.011));
    }
  }
  // An eclipse mounted over the cuirass.
  p.orb(ink, 0, 0.435, 0.322, 0.169, 0.169, 0.07);
  loop(p, gold, 0, 0.435, 0.347, 0.166, 0.018);
  loop(l, fire, 0, 0.435, 0.384, 0.114, 0.016);
  stud(p, red, 0, 0.435, 0.397, 0.067, 0.126, 0.022);
  stud(l, pearl, 0, 0.435, 0.413, 0.026, 0.089, 0.017);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12,
      x = sin(a),
      y = cos(a);
    line(
      p,
      i % 3 ? bronze : gold,
      [
        [x * 0.118, 0.435 + y * 0.118, 0.375, 0.008],
        [x * 0.157, 0.435 + y * 0.157, 0.374, 0.026],
        [x * (i % 3 ? 0.193 : 0.24), 0.435 + y * (i % 3 ? 0.193 : 0.24), 0.292, 0],
      ],
      1,
      5,
    );
  }
}

export function vestment(p: Parts, s: number) {
  const panel = (u: number, v: number, offset = 0): P3 => {
    const a = u * 3.47 - 0.052 + 0.39 * v,
      r = 0.291 + 0.099 * v + 0.184 * v * v + 0.027 * sin(29 * u + v * 5) + offset;
    return [
      s * r * sin(a),
      -0.085 - v * (1.04 + 0.131 * sin(PI * u * 3) + 0.061 * cos(18 * u)) + 0.105 * v * v,
      0.853 * r * cos(a) - 0.382 * v * v,
    ];
  };
  surface(p, wine, 30, 10, (u, v) => panel(u, v), true);
  for (const v of [0.882, 0.944, 0.984])
    surface(p, v > 0.9 ? gold : bronze, 30, 1, (u, k) => panel(u, v + k * 0.014, 0.002));
  surface(p, indigo, 6, 8, (u, v) => panel(u * 0.21, v, 0.012), true);
  surface(p, gold, 2, 8, (u, v) => panel(0.182 + 0.017 * u, v, 0.016));

  // The long brocade panels part around the knees, then curl back with
  // the turn. Keep the edge piping on the same deforming grid.
  const mantle = (u: number, v: number, z = 0): P3 => {
    const d = sin(v * PI),
      fold = 1.31 * sin(6.27 * v);
    const w = (2 * u - 1) * (0.092 + 0.131 * d - 0.067 * v ** 3);
    return [
      s * (0.191 + 1.339 * v - 0.176 * sin(6.9 * v) + w * sin(fold)),
      -0.094 - 0.764 * v + 0.19 * sin(5.32 * v) + w * cos(fold) + 0.339 * v ** 4,
      -0.168 - 1.197 * v - 0.089 * sin(7 * v) + 0.04 * cos(u * PI * 3) + z,
    ];
  };
  surface(p, 0xb52a39, 9, 22, (u, v) => mantle(u, v), true);
  for (const edge of [0.035, 0.918]) {
    surface(p, gold, 1, 22, (u, v) => mantle(edge + u * 0.047, v, 0.004));
  }
  surface(p, indigo, 2, 22, (u, v) => mantle(0.429 + u * 0.142, v, 0.008));
  // Pair of split silk streamers sewn into the rear of the belt.
  const ribbon = (u: number, v: number): P3 => {
    const across = (2 * u - 1) * (0.073 + 0.014 * sin(13 * v)),
      a = 0.76 * sin(8 * v);
    return [
      s * (0.172 + 0.683 * v + across * cos(a) + 0.127 * sin(v * 7.2)),
      -0.072 - 0.81 * v - 0.122 * sin(4.51 * v) - 0.46 * across + 0.198 * v ** 6,
      -0.245 - 0.946 * v - 0.147 * sin(PI * v) + across * sin(a),
    ];
  };
  surface(p, 0xb42531, 6, 18, ribbon, true);
  for (const edge of [0.06, 0.894])
    surface(p, gold, 1, 18, (u, v) => ribbon(edge + 0.046 * u, v));
}

export function mandorla(p: Parts, l: Parts, outer: boolean) {
  const r = outer ? 1.056 : 0.734;
  if (!outer) {
    // A scalloped dark ground keeps the face legible against the shrine.
    surface(
      p,
      ink,
      64,
      5,
      (u, v) => {
        const a = tau * u,
          r = v * (0.761 + 0.054 * cos(16 * a));
        return [r * sin(a), r * cos(a), -0.105 * v * v];
      },
      true,
    );
    p.ring(bronze, 0, 0, -0.031, 0.578, 0.022);
    // A sunburst on the reverse catches the light over the shoulder.
    p.ring(gold, 0, 0, -0.116, 0.664, 0.021);
    p.orb(wine, 0, 0, -0.109, 0.298, 0.298, 0.082);
    p.ring(gold, 0, 0, -0.139, 0.247, 0.021);
    l.ring(fire, 0, 0, -0.173, 0.171, 0.018);
    stud(l, pearl, 0, 0, -0.188, 0.105, 0.105, 0.05);
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12;
      const flame = (u: number, v: number, offset = 0): P3 => {
        const r = 0.182 + (i % 2 ? 0.458 : 0.373) * v;
        const theta = a + 0.26 * sin(PI * v) * (2 * u - 1) + 0.51 * v * v;
        return [
          r * sin(theta),
          r * cos(theta),
          -0.116 - 0.077 * sin(PI * u) * sin(PI * v) - offset,
        ];
      };
      surface(p, i % 2 ? gold : bronze, 4, 8, (u, v) => flame(u, v));
      surface(p, indigo, 2, 7, (u, v) => flame(0.23 + 0.54 * u, 0.179 + 0.673 * v, 0.009));
    }
  }
  p.ring(ink, 0, 0, 0, r, 0.073);
  for (const delta of [-0.061, 0.061]) p.ring(gold, 0, 0, 0.039, r + delta, 0.014);
  l.ring(outer ? fire : pearl, 0, 0, 0.071, r, 0.011);
  if (outer) p.ring(gold, 0, 0, -0.067, r, 0.018);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16,
      x = sin(a),
      y = cos(a);
    const point = (u: number, v: number, z: number): P3 => [
      x * (r + v) + y * u,
      y * (r + v) - x * u,
      z,
    ];
    stud(p, gold, ...point(0, 0, 0.064), 0.058);
    stud(l, outer ? pearl : fire, ...point(0, 0, 0.096), 0.026);
    if (!outer) continue;
    const length = i % 2 ? 0.232 : 0.467;
    const quill = (u: number, v: number, h = 0): P3 => {
      const b = 2 * u - 1;
      return point(
        0.177 * v * v - 0.128 * v + b * (0.059 + 0.063 * sin(PI * v)) * (1 - v * v),
        0.046 + length * v,
        0.072 - 0.077 * abs(b) * (1 - v * v) - 0.112 * v * v + h,
      );
    };
    surface(p, i % 2 ? bronze : gold, 4, 6, (u, v) => quill(u, v));
    surface(p, bronze, 2, 6, (u, v) => quill(u, v, -0.121 * (1 - abs(2 * u - 1)) * (1 - v * v)));
    surface(p, wine, 4, 6, (u, v) => quill(0.164 + 0.672 * u, 0.036 + 0.857 * v, 0.004));
    surface(l, fire, 2, 4, (u, v) => quill(0.431 + 0.138 * u, 0.066 + 0.934 * v, 0.009));
    line(
      p,
      bronze,
      [
        [...point(-0.091, 0.05, 0), 0.013],
        [...point(-0.145, 0.164, -0.046), 0.021],
        [...point(-0.143, 0.236, -0.064), 0],
      ],
      1,
      4,
    );
  }
}

export function sunblade(p: Parts, l: Parts) {
  p.drum(wine, 0, 0, 0.019, 0.045, 0.041, 0.536, 10, PI / 2);
  for (const z of [-0.242, -0.15, 0.158, 0.279])
    p.drum(gold, 0, 0, z, 0.054, 0.053, 0.03, 10, PI / 2);
  p.orb(bronze, 0, 0, -0.295, 0.061, 0.061, 0.087);
  p.drum(gold, 0, 0, -0.301, 0.067, 0.069, 0.044, 10, PI / 2);
  p.orb(gold, 0, 0, -0.356, 0.039, 0.041, 0.054);
  for (const s of sides) {
    line(
      p,
      gold,
      [
        [0, 0.044 * s, -0.234, 0.012],
        [0.031, 0.054 * s, -0.293, 0.023],
        [0.021, 0.036 * s, -0.335, 0.017],
        [0, 0.011 * s, -0.389, 0.002],
      ],
      1,
      5,
    );
  }
  loop(p, gold, 0, 0, 0.272, 0.122, 0.021);
  p.drum(bronze, 0, 0, 0.304, 0.078, 0.098, 0.12, 10, PI / 2);
  for (const s of sides) {
    line(p, gold, [
      [0, 0.022 * s, 0.259, 0.045],
      [0, 0.148 * s, 0.321, 0.033],
      [0, 0.171 * s, 0.461, 0],
    ]);
    const bevel = (u: number, v: number): P3 => {
      const tip = Math.min(1, (1 - u) * 5),
        a = 2 * v - 1;
      return [
        s * 0.036 * (1 - abs(a)) * tip,
        0.17 * u * u * u + (0.094 - 0.026 * u + 0.018 * cos(7 * u)) * a * tip,
        0.317 + 1.303 * u,
      ];
    };
    for (const [i, color] of [pearl, fire, bronze, ink, gold].entries()) {
      const step = [0, 0.121, 0.283, 0.376, 0.779, 1];
      surface(i < 2 ? l : p, color, 14, 1, (u, v) =>
        bevel(u, step[i] + v * (step[i + 1] - step[i])),
      );
    }
  }
}

export function sleeve(p: Parts, s: number, tier: number) {
  for (const i of [0, 1]) {
    const turn = (u: number, v: number, bulge = 0): P3 => {
      const a = u * tau + v * 0.26;
      const r = 0.137 + 0.016 * sin(PI * v) + 0.011 * cos(a * 7) - 0.018 * i + bulge;
      return [s * r * sin(a), -0.161 - 0.115 * i - 0.126 * v - 0.024 * sin(a), r * cos(a)];
    };
    surface(p, i ? wine : indigo, 20, 3, (u, v) => turn(u, v), true);
    surface(p, gold, 20, 1, (u, v) => turn(u, 0.898 + v * 0.102, 0.003));
  }
  if (tier === 0) {
    for (let i = -1; i <= 1; i++) {
      const z = 0.093 * i;
      line(
        p,
        gold,
        [
          [0.155, -0.127, z, 0.028],
          [0.229, 0.018, z, 0.056],
          [0.234, 0.135, z, 0.041],
          [0.18, 0.26 - abs(z), z - 0.062, 0],
        ],
        s,
      );
    }
  }
}

export function vambrace(p: Parts, s: number) {
  for (let i = -1; i <= 1; i++) {
    const crest = (u: number, v: number): P3 => {
      const a = 0.82 * i + (u - 0.5) * 1.11 * sin(PI * v) ** 0.5;
      const r = 0.126 - 0.035 * v + 0.031 * sin(PI * u) * sin(PI * v);
      return [s * r * cos(a), 0.023 - 0.301 * v, r * sin(a)];
    };
    surface(p, i ? bronze : gold, 4, 6, crest);
    surface(p, ink, 2, 4, (u, v) => {
      const [x, y, z] = crest(0.293 + 0.414 * u, 0.147 + 0.635 * v);
      return [x * 1.034, y, z * 1.034];
    });
  }
}

// Two quarter-cycle displacements make one travelling wave. Vertices on
// the same seam get identical motion, including the embroidered piping.
export function drape(mesh: T.Mesh, s: number) {
  const g = mesh.geometry;
  const { position, normal } = g.attributes;
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [];
  g.morphAttributes.normal = [];
  for (const offset of [0, PI / 2]) {
    const bend = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
    const shade = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      const length = Math.max(0, -y - 0.394 * z - 0.116);
      const phase = 6.74 * length + 2.27 * s * x + offset;
      const weight = length * length * 0.059;
      bend.setXYZ(
        i,
        s * weight * sin(phase),
        weight * 0.647 * cos(phase),
        weight * 0.86 * sin(phase),
      );
      const facet = -(normal.getX(i) * s + 0.86 * normal.getZ(i)) * weight * 6.74 * cos(phase);
      shade.setXYZ(i, 0.334 * s * facet, -facet, -0.394 * facet);
    }
    g.morphAttributes.position.push(bend);
    g.morphAttributes.normal.push(shade);
  }
  mesh.updateMorphTargets();
}

// Each blade has a left or right gauntlet with four overlapping scales and
// an opposed thumb. Record the boundary between fingers and rigid fittings
// before they are combined into one draw call.
export function gauntlet(p: Parts, s: number) {
  const hand = p.pieces.length;
  form(
    p,
    ink,
    [
      [-0.064, 0.043, 0.061],
      [-0.039, 0.074, 0.073],
      [0.013, 0.068, 0.083],
      [0.069, 0.055, 0.075],
      [0.101, 0.048, 0.058],
    ],
    12,
  );
  line(
    p,
    indigo,
    [
      [-0.039, 0.091, -0.026, 0.053],
      [-0.053, 0.034, 0.039, 0.067],
      [-0.047, -0.03, 0.054, 0.047],
      [0.021, -0.078, 0.044, 0.029],
    ],
    s,
    8,
  );
  line(
    p,
    gold,
    [
      [-0.046, 0.069, 0.083, 0.036],
      [-0.063, 0.003, 0.09, 0.034],
      [-0.029, -0.046, 0.098, 0.032],
      [0.015, -0.065, 0.061, 0.011],
    ],
    s,
    7,
  );
  for (let i = 0; i < 4; i++) {
    const z = 0.068 - 0.045 * i,
      spread = 0.005 * i;
    line(
      p,
      0x351f32,
      [
        [0.009, 0.063, z, 0.024],
        [0.059, 0.016, z, 0.027],
        [0.076, -0.041, z, 0.023],
        [0.023, -0.075, z, 0.022],
        [-0.038, -0.047 + spread, z, 0.018],
      ],
      s,
      7,
    );
    line(
      p,
      i === 0 ? light : gold,
      [
        [0.049, 0.045, z, 0.021],
        [0.074, 0.013, z, 0.024],
        [0.086, -0.016, z, 0.021],
        [0.082, -0.033, z, 0.013],
      ],
      s,
      7,
    );
    line(
      p,
      i % 2 ? gold : bronze,
      [
        [0.079, -0.042, z, 0.019],
        [0.061, -0.064, z, 0.021],
        [0.031, -0.079, z, 0.016],
        [0.009, -0.078, z, 0.011],
      ],
      s,
    );
    line(
      p,
      bronze,
      [
        [0.064, 0.014, z, 0.016],
        [0.061, 0.055, z * 0.94, 0.012],
        [0.044, 0.083, z * 0.74, 0.002],
      ],
      s,
      5,
    );
  }
  // Layered plates curve over the back of the hand. Their seams remain
  // visible from the front when the edge of the blade faces the camera.
  for (let i = 0; i < 3; i++) {
    const plate = (u: number, v: number, h = 0): P3 => {
      const a = 3.98 * (u - 0.5) + 0.59;
      const r = 0.077 + 0.011 * sin(PI * v) - 0.006 * i + h;
      return [s * r * cos(a), -0.06 + 0.047 * i + 0.057 * v + 0.017 * sin(a), r * sin(a)];
    };
    surface(p, i === 1 ? wine : bronze, 8, 3, (u, v) => plate(u, v));
    surface(p, gold, 8, 1, (u, v) => plate(u, 0.693 + 0.282 * v, 0.003));
  }
  for (let i = 0; i < 3; i++) {
    const z = 0.044 - 0.038 * i;
    line(
      p,
      i === 1 ? light : gold,
      [
        [-0.039, 0.079, z, 0.009],
        [-0.079, 0.031, z, 0.014],
        [-0.083, -0.011, z, 0.014],
        [-0.064, -0.048, z, 0.007],
      ],
      s,
      5,
    );
  }
  let count = 0;
  for (let i = hand; i < p.pieces.length; i++) count += p.pieces[i].attributes.position.count;
  return count;
}

export function gripMorph(mesh: T.Mesh, count: number) {
  const g = mesh.geometry,
    p = g.attributes.position;
  const flex = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    // Curl the knuckles in against the shaft. The translating tendon
    // makes a smaller bulge above the index finger. The hilt never moves.
    const w = Math.min(1, Math.max(0, (0.064 - y) / 0.116));
    flex.setXYZ(i, -0.17 * w * x, (0.013 - 0.067 * y) * w, -0.082 * w * z);
  }
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [flex];
  mesh.updateMorphTargets();
}

// Three overlapping shin plates with raised ridges over the tibia.
export function greave(p: Parts, s: number) {
  for (let i = 0; i < 3; i++) {
    const shape = (u: number, v: number, d = 0): P3 => {
      const a = (u - 0.5) * (2.46 - 0.51 * v) + s * 0.047;
      const r = 0.142 + 0.018 * sin(v * PI) - i * 0.017 + d;
      return [
        r * sin(a),
        -0.033 - i * 0.123 - 0.139 * v - 0.064 * v * cos(a),
        0.019 + r * cos(a),
      ];
    };
    surface(p, i === 1 ? wine : indigo, 10, 5, (u, v) => shape(u, v), true);
    surface(p, gold, 10, 1, (u, v) => shape(u, 0.86 + 0.135 * v, 0.004));
    surface(p, bronze, 3, 5, (u, v) => shape(0.46 + 0.08 * u, v, 0.004));
  }
  line(
    p,
    gold,
    [
      [0, -0.047, 0.182, 0.011],
      [0.056, 0.009, 0.134, 0.025],
      [0.118, 0.044, 0.032, 0.018],
      [0.125, 0.042, -0.093, 0],
    ],
    s,
  );
  stud(p, light, 0, -0.048, 0.178, 0.035, 0.049, 0.023);
}

export function sabaton(p: Parts, s: number) {
  for (let i = 0; i < 3; i++) {
    const rib = (u: number, v: number, d = 0): P3 => {
      const a = (u - 0.5) * 2.85,
        r = 0.116 - 0.017 * i + d;
      return [
        r * sin(a),
        -0.077 + r * cos(a) - 0.014 * i,
        0.068 + i * 0.058 + v * 0.066 - 0.026 * sin(a) ** 2,
      ];
    };
    surface(p, i === 2 ? bronze : indigo, 10, 2, (u, v) => rib(u, v));
    surface(p, gold, 10, 1, (u, v) => rib(u, 0.77 + v * 0.22, 0.002));
  }
  line(
    p,
    gold,
    [
      [0, -0.047, 0.245, 0.016],
      [0.052, -0.048, 0.19, 0.015],
      [0.089, -0.049, 0.073, 0.019],
      [0.088, 0.066, -0.026, 0.012],
      [0.076, 0.125, -0.041, 0],
    ],
    s,
  );
}
