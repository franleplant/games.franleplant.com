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
  ivory = 0xffebc8,
  steel = 0x7ca2b5,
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

// Burnished oxides around the sockets and chin cool the porcelain at
// grazing angles. Bake the glaze once into the plate's vertex colours.
function glaze(plate: T.BufferGeometry, spirit: boolean) {
  const { position, color } = plate.attributes;
  const clay = new T.Color(spirit ? 0xc62b22 : 0xfff4db);
  const blush = new T.Color(spirit ? 0xff8a34 : 0xf49c77);
  const rim = new T.Color(spirit ? 0x3e0e27 : 0x513653);
  const pigment = new T.Color();
  for (let i = 0; i < position.count; i++) {
    const x = abs(position.getX(i)),
      y = position.getY(i);
    const edge = x / Math.max(0.01, 0.251 - 1.21 * y * y + 0.084 * y);
    const eye = Math.hypot((x - 0.111) / 0.115, (y - 0.037) / 0.069);
    const cheek = Math.hypot((x - 0.139) / 0.079, (y + 0.053) / 0.045);
    pigment
      .copy(clay)
      .lerp(blush, 0.82 * exp(-cheek * cheek))
      .lerp(rim, Math.min(1, 0.77 * edge ** 4 + 1.18 * exp(-eye * eye)))
      .toArray(color.array, i * 3);
  }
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

  const width = (v: number) => 0.247 * Math.pow(Math.max(0, sin(PI * v)), 0.36) * (0.83 + 0.28 * v);
  surface(p, ivory, spirit ? 28 : 44, spirit ? 24 : 36, (u, v) => {
    const x = (2 * u - 1) * width(v),
      y = -0.266 + v * 0.579;
    return [x, y, relief(x, y)];
  });
  glaze(p.pieces[p.pieces.length - 1], spirit);
  for (const s of sides) {
    // Painted crescents sweep from the lids down beneath each cheekbone.
    // Evaluate both edges on the rounded mask to avoid floating linework.
    const sweep = (u: number, v: number, d: number): P3 => {
      const x = 0.077 + 0.136 * v + 0.052 * sin(v * PI) - u * (0.007 + 0.036 * sin(v * PI));
      const y = -0.159 + 0.245 * v + 0.019 * sin(v * tau) - 0.018 * u;
      return [s * x, y, relief(x, y) + d];
    };
    surface(p, spirit ? gold : 0xb6192a, 3, 12, (u, v) => sweep(u, v, 0.003));
    surface(p, spirit ? light : red, 2, 10, (u, v) => sweep(0.55 * u, 0.04 + 0.87 * v, 0.005));
    surface(p, light, 1, 10, (u, v) => sweep(0.19 * u, 0.04 + 0.87 * v, 0.007));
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
      [0.092, 0.076, 0.026],
      [0.169, 0.118, 0.022],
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
    for (const [j, col] of [ink, fire, pearl].entries()) {
      surface(j ? l : p, col, 12, 3, (u, v) => {
        const x = 0.035 + 0.17 * u + j * (0.009 - 0.022 * u),
          y =
            0.039 +
            0.045 * u * u -
            0.035 * sin(PI * u) +
            (v - 0.5) * (0.076 - j * 0.026) * sin(PI * u);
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

    // Draw the top lid to a point beyond the temple.
    trace(ink, [
      [0.024, 0.043, 0.002],
      [0.093, 0.045, 0.011],
      [0.164, 0.066, 0.009],
      [0.226, 0.122, 0],
    ]);
    if (!spirit) {
      stud(p, gold, s * 0.119, -0.046, relief(0.119, -0.046) + 0.002, 0.01, 0.016, 0.008);
      stud(p, ink, s * 0.119, -0.066, relief(0.119, -0.066) + 0.002, 0.004);
    }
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
    loop(p, gold, s * 0.276, -0.11, 0.099, 0.078, 0.012);
    stud(p, wine, s * 0.271, -0.008, 0.117, 0.043, 0.065, 0.045);
    stud(p, gold, s * 0.271, -0.008, 0.143, 0.034, 0.052, 0.025);
    stud(l, pearl, s * 0.271, -0.008, 0.169, 0.014, 0.022, 0.008);
    stud(p, light, s * 0.272, -0.068, 0.12, 0.034);
    stud(l, fire, s * 0.276, -0.187, 0.11, 0.026, 0.052, 0.026);
    line(
      p,
      red,
      [
        [0.276, -0.195, 0.11, 0.014],
        [0.264, -0.306, 0.058, 0.026],
        [0.29, -0.388, 0.07, 0],
      ],
      s,
    );
  }
  // A single sculpted vermilion lip across the centre seam.
  for (const [i, tint] of [0x79152a, 0xc02432, 0x310b26].entries()) {
    surface(p, tint, 18, 3, (u, v) => {
      const a = 2 * u - 1,
        x = 0.081 * a;
      const seam = -0.154 + 0.009 * a * a - 0.003 * cos(tau * a);
      const thickness =
        (1 - a * a) * (i === 0 ? 0.021 + 0.004 * sin(3 * PI * abs(a)) : i === 1 ? -0.021 : 0.005);
      const y = seam + thickness * (v - (i === 2 ? 0.5 : 0));
      return [
        x,
        y,
        relief(x, y) +
          0.003 +
          (1 - a * a) * (i === 2 ? 0.016 : 0.011 + 0.005 * sin(PI * (v + 0.18))),
      ];
    });
  }
  // Nest the third eye in the forehead instead of balancing a faceted
  // jewel on the skin. The pointed setting follows the central ridge.
  for (const [i, c] of [gold, ink, fire, pearl].entries()) {
    const w = [0.053, 0.046, 0.031, 0.009][i],
      h = [0.083, 0.076, 0.058, 0.041][i];
    surface(i > 1 ? l : p, c, 4, 10, (u, v) => {
      const b = 2 * u - 1;
      const x = w * b * sin(PI * v),
        y = 0.151 + (2 * v - 1) * h;
      return [
        x,
        y,
        relief(x, y) +
          0.007 +
          0.006 * i +
          0.024 * sin(PI * (0.5 + (y - 0.151) / 0.166)) -
          0.003 * b * b,
      ];
    });
  }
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
        i * (0.086 + 0.081 * v + 0.032 * sin(v * PI)) +
          a * (0.051 + 0.028 * sin(v * PI)) * (1 - v ** 4),
        0.208 + v * (0.553 - abs(i) * 0.102) + 0.064 * sin(PI * v),
        0.237 - 0.103 * v - 0.096 * v * v - 0.024 * i * i - 0.042 * abs(a) * (1 - v ** 4) + depth,
      ];
    };
    surface(p, i % 2 ? gold : ivory, 6, 7, (u, v) => leaf(u, v));
    // Raised fillets frame a ruby set into each overlapping crown leaf.
    surface(p, ink, 4, 6, (u, v) => leaf(0.184 + 0.632 * u, 0.086 + 0.754 * v, 0.003));
    for (const edge of [0.19, 0.777])
      surface(p, light, 1, 6, (u, v) => leaf(edge + 0.033 * u, 0.119 + 0.623 * v, 0.006));
    // The crown has a second keel like a folded feather.
    surface(p, i % 2 ? red : steel, 2, 6, (u, v) =>
      leaf(0.5 + (2 * u - 1) * 0.233 * sin(v * PI), 0.16 + 0.653 * v, 0.007),
    );
    const gem = leaf(0.5, 0.182, 0.012);
    stud(p, bronze, ...gem, 0.032, 0.05, 0.021);
    stud(p, red, gem[0], gem[1], gem[2] + 0.016, 0.019, 0.035, 0.017);
    stud(l, fire, gem[0], gem[1] + 0.009, gem[2] + 0.032, 0.007, 0.016, 0.004);
    surface(p, light, 2, 6, (u, v) => leaf(0.455 + 0.09 * u, 0.04 + 0.93 * v, 0.008));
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
  // Curved cuirass under the openwork ribs. Its upper arch meets the
  // gorget at the nape and fills the gap behind the heavy gold medallion.
  form(
    p,
    0x213048,
    [
      [0.024, 0.203, 0.161, 0.016],
      [0.132, 0.257, 0.216, 0.028],
      [0.319, 0.317, 0.263, 0.041],
      [0.411, 0.368, 0.27, 0.039],
      [0.538, 0.35, 0.23, 0.026],
      [0.675, 0.219, 0.189, -0.014],
    ],
    20,
    0.033,
    true,
  );
  for (const s of sides) {
    // Ribbed breastplate fans into the six separate shoulder sockets.
    for (let i = 0; i < 3; i++) {
      const rib = (u: number, v: number, z = 0): P3 => {
        const h = 0.127 * i;
        return [
          s * (0.065 + 0.337 * u + 0.064 * v * sin(PI * u)),
          0.109 + h + 0.222 * u * u + 0.162 * v - 0.041 * sin(2 * PI * u),
          0.309 + 0.048 * sin(PI * u) - 0.179 * u * u + 0.031 * sin(PI * v) + z,
        ];
      };
      surface(
        p,
        i === 2 ? ivory : i === 1 ? 0xa52137 : 0x597698,
        12,
        5,
        (u, v) => rib(u, v),
        i === 1,
      );
      surface(p, i === 2 ? gold : ink, 12, 1, (u, v) => rib(u, 0.127 + 0.074 * v, 0.004));
      surface(p, i === 1 ? gold : bronze, 12, 1, (u, v) => rib(u, 0.818 + 0.176 * v, 0.006));
      surface(p, light, 12, 1, (u, v) => rib(u, 0.78 + 0.042 * v, 0.011));
      if (i === 2) {
        surface(p, red, 10, 2, (u, v) =>
          rib(0.149 + 0.792 * u, 0.477 + 0.128 * (2 * v - 1) * sin(PI * u), 0.005),
        );
        for (const t of [0.33, 0.51, 0.69]) stud(p, gold, ...rib(t, 0.479, 0.012), 0.015);
      }
    }
  }
  // An eclipse mounted over the cuirass.
  p.orb(ink, 0, 0.435, 0.336, 0.184, 0.184, 0.071);
  loop(p, gold, 0, 0.435, 0.359, 0.166, 0.018);
  loop(p, light, 0, 0.435, 0.386, 0.136, 0.009);
  loop(l, fire, 0, 0.435, 0.404, 0.113, 0.008);
  // Carve the solar iris as a shallow red lens. A narrow ring of radial
  // facets gives the centre a sense of depth even when the blades overlap.
  surface(p, red, 36, 5, (u, v) => {
    const a = u * tau,
      r = 0.111 * v;
    return [r * cos(a), 0.435 + r * sin(a), 0.409 + 0.029 * (1 - v * v) + 0.005 * cos(18 * a) * v];
  });
  for (let i = 0; i < 18; i++) {
    surface(l, i % 3 ? fire : pearl, 2, 2, (u, v) => {
      const a = ((i + 0.38 * (u - 0.5) * (1 - v * v)) * tau) / 18,
        r = 0.059 + 0.05 * v;
      return [r * cos(a), 0.435 + r * sin(a), 0.448 - (0.041 * r) / 0.111 + 0.009];
    });
  }
  stud(p, ink, 0, 0.435, 0.439, 0.071, 0.105, 0.022);
  stud(l, pearl, 0, 0.435, 0.455, 0.026, 0.087, 0.017);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12,
      x = sin(a),
      y = cos(a);
    line(
      p,
      i % 3 ? gold : ivory,
      [
        [x * 0.116, 0.435 + y * 0.116, 0.405, 0.008],
        [x * 0.157, 0.435 + y * 0.157, 0.391, 0.026],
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

  // Short overlapping tassets flare out above the knees. Their scalloped
  // edges repeat the feather shapes on the diadem as the robe twists.
  // The left knee is held high in the levitating stance.
  const lift = s < 0 ? 1 : 0;
  for (let k = 0; k < 3; k++) {
    const scale = (u: number, v: number, h = 0): P3 => {
      const a = 0.101 + k * 0.513 + u * 0.661 + v * 0.217;
      const clear = lift * (1 - k * 0.5) * v;
      const r =
        0.291 + v * 0.209 + 0.039 * sin(u * PI) * sin(v * PI) + h - 0.013 * k + 0.062 * clear;
      return [
        s * r * sin(a),
        -0.076 -
          v * (0.242 + 0.088 * k + 0.078 * sin(u * PI)) -
          0.047 * sin(v * PI) +
          0.133 * clear,
        r * cos(a) * 0.934 -
          0.029 * v * v +
          0.112 * clear +
          (k === 0 ? 0.095 * lift * sin(PI * v) : 0),
      ];
    };
    surface(p, k === 1 ? wine : 0x2a3b57, 8, 5, (u, v) => scale(u, v), true);
    surface(p, k === 1 ? gold : ivory, 8, 1, (u, v) => scale(u, 0.743 + 0.179 * v, 0.005));
    surface(p, gold, 8, 1, (u, v) => scale(u, 0.949 + 0.05 * v, 0.005));
    surface(p, gold, 1, 5, (u, v) => scale(0.012 + 0.059 * u, v, 0.005));
    surface(p, k === 1 ? light : red, 4, 5, (u, v) =>
      scale(0.49 + (u - 0.5) * 0.32 * sin(v * PI), 0.081 + 0.694 * v, 0.009),
    );
    stud(p, gold, ...scale(0.49, 0.404, 0.011), 0.021, 0.031, 0.021);
  }
  // The long brocade panels part around the knees, then curl back with
  // the turn. Keep the edge piping on the same deforming grid.
  const mantle = (u: number, v: number, z = 0): P3 => {
    const d = sin(v * PI),
      fold = 1.31 * sin(6.27 * v);
    const w = (2 * u - 1) * (0.092 + 0.131 * d - 0.067 * v ** 3);
    return [
      s * (0.191 + 1.409 * v - 0.176 * sin(6.9 * v) + w * sin(fold)),
      -0.094 - 0.926 * v + 0.173 * sin(5.32 * v) + w * cos(fold) + 0.371 * v ** 4,
      -0.168 - 1.197 * v - 0.089 * sin(7 * v) + 0.04 * cos(u * PI * 3) + z,
    ];
  };
  surface(p, 0xe23a3a, 9, 22, (u, v) => mantle(u, v), true);
  for (const edge of [0.035, 0.918]) {
    surface(p, gold, 1, 22, (u, v) => mantle(edge + u * 0.047, v, 0.004));
  }
  surface(p, ivory, 2, 22, (u, v) => mantle(0.391 + u * 0.218, v, 0.008));
  surface(p, red, 2, 22, (u, v) => mantle(0.474 + u * 0.052, v, 0.013));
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
  surface(p, 0xcc3643, 6, 18, ribbon, true);
  for (const edge of [0.06, 0.894]) surface(p, gold, 1, 18, (u, v) => ribbon(edge + 0.046 * u, v));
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
    // A continuous openwork rim behind the outer flames. Each bay forms
    // a pointed arch, like a negative impression of a crown petal.
    const arch = (u: number, v: number): P3 => {
      const theta = a + (u * tau) / 16;
      const arc = r - 0.059 - 0.144 * (1 - abs(2 * u - 1)) ** 1.32 + 0.034 * v;
      return [sin(theta) * arc, cos(theta) * arc, -0.02 + 0.029 * sin(v * PI)];
    };
    surface(p, i % 2 ? gold : light, 8, 2, arch);
    const length = i % 2 ? 0.217 : 0.527;
    const quill = (u: number, v: number, h = 0): P3 => {
      const b = 2 * u - 1;
      return point(
        0.237 * v * v - 0.206 * v + b * (0.054 + 0.092 * sin(PI * v)) * (1 - v * v),
        0.046 + length * v,
        0.072 - 0.077 * abs(b) * (1 - v * v) - 0.112 * v * v + h,
      );
    };
    surface(p, i % 2 ? bronze : ivory, 4, 6, (u, v) => quill(u, v));
    const reverse = (u: number, v: number, h = 0) =>
      quill(u, v, -0.121 * (1 - abs(2 * u - 1)) * (1 - v * v) - h);
    surface(p, i % 2 ? bronze : gold, 2, 6, (u, v) => reverse(u, v));
    if (i % 2 === 0) {
      surface(p, wine, 2, 6, (u, v) => reverse(0.183 + 0.634 * u, 0.044 + 0.814 * v, 0.004));
      surface(l, fire, 2, 5, (u, v) => reverse(0.429 + 0.142 * u, 0.088 + 0.843 * v, 0.01));
    }
    surface(p, i % 2 ? wine : red, 4, 6, (u, v) =>
      quill(0.134 + 0.732 * u, 0.036 + 0.901 * v, 0.004),
    );
    surface(l, i % 2 ? fire : pearl, 2, 6, (u, v) =>
      quill(0.428 + 0.144 * u, 0.066 + 0.934 * v, 0.009),
    );
    if (i % 2 === 0) {
      // Flaring hooks cast real side profiles when the wheel turns.
      line(
        p,
        gold,
        [
          [...point(0.077, 0.063, -0.018), 0.012],
          [...point(0.166, 0.177, -0.068), 0.027],
          [...point(0.138, 0.309, -0.111), 0.023],
          [...point(0.169, 0.443, -0.185), 0],
        ],
        1,
        5,
      );
    }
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
    // Twin swept quillons cup the forte. Their recesses and jewels echo
    // the central eye, without extending the reach of the weapon.
    line(p, gold, [
      [0, 0.022 * s, 0.259, 0.045],
      [0, 0.137 * s, 0.304, 0.042],
      [0, 0.188 * s, 0.386, 0.028],
      [0, 0.178 * s, 0.537, 0],
    ]);
    line(p, light, [
      [0, 0.089 * s, 0.293, 0.014],
      [0, 0.149 * s, 0.239, 0.021],
      [0, 0.179 * s, 0.162, 0],
    ]);
    stud(p, gold, s * 0.079, 0, 0.321, 0.037, 0.092, 0.081);
    stud(p, wine, s * 0.103, 0, 0.321, 0.021, 0.059, 0.062);
    stud(l, fire, s * 0.119, 0, 0.321, 0.009, 0.018, 0.038);

    // A folded-steel cross-section with a genuine ridge above the fuller.
    // The glowing hamon scallops across the bevel, tapering into the tip.
    const blade = (u: number, v: number, h = 0): P3 => {
      const tip = Math.min(1, (1 - u) * 6);
      const spine = 0.17 * u ** 3 + 0.02 * (cos(tau * u) - 1);
      const w = 0.098 - 0.029 * u + 0.018 * cos(7 * u) + 0.015 * sin(PI * u);
      return [
        s * (0.046 * (1 - abs(2 * v - 1)) + h) * tip,
        spine + w * (2 * v - 1) * tip,
        0.317 + 1.303 * u,
      ];
    };
    const steps = [
      () => 0,
      () => 0.085,
      (u: number) => 0.191 + 0.031 * sin(36 * u) + 0.012 * sin(72 * u),
      () => 0.369,
      () => 0.5,
      (u: number) => 0.641 + 0.137 * u,
      () => 0.928,
      () => 1,
    ];
    for (const [i, c] of [pearl, fire, 0xcad6df, steel, ink, 0x315273, light].entries()) {
      surface(i < 2 ? l : p, c, 24, 1, (u, v) =>
        blade(u, (1 - v) * steps[i](u) + v * steps[i + 1](u)),
      );
    }
    surface(p, gold, 12, 2, (u, v) => blade(0.457 * u, 0.548 + (0.303 - 0.22 * u) * v, 0.005));
    surface(p, wine, 12, 2, (u, v) => blade(0.328 * u, 0.579 + (0.19 - 0.19 * u) * v, 0.007));
    // Three staggered embers run out from the gold collar.
    for (let j = 0; j < 3; j++) {
      const t = 0.087 + 0.076 * j;
      stud(
        l,
        j ? fire : pearl,
        ...blade(t, 0.642, 0.01),
        0.006,
        0.013 - 0.003 * j,
        0.033 - 0.004 * j,
      );
    }
  }
}

export function sleeve(p: Parts, s: number, tier: number) {
  for (const i of [0, 1]) {
    const turn = (u: number, v: number, bulge = 0): P3 => {
      const a = u * tau + v * 0.26;
      const r = 0.152 + 0.012 * sin(PI * v) + 0.008 * cos(a * 7) - 0.014 * i + bulge;
      return [s * r * sin(a), -0.161 - 0.115 * i - 0.126 * v - 0.024 * sin(a), r * cos(a)];
    };
    surface(p, i ? wine : tier === 0 ? ivory : steel, 20, 3, (u, v) => turn(u, v), !!i);
    if (!i) {
      surface(p, ink, 20, 1, (u, v) => turn(u, 0.156 + 0.137 * v, 0.004));
      for (const k of [-1, 0, 1]) stud(p, gold, ...turn(k * 0.116, 0.575, 0.006), 0.017);
    }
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
    surface(p, i ? gold : ivory, 4, 6, crest);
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
      [-0.047, 0, 0, 0, s * 0.054],
      [-0.03, 0.023, 0.068, 0, s * 0.047],
      [0.004, 0.044, 0.089, 0, s * 0.031],
      [0.033, 0.065, 0.086, 0, s * 0.008],
      [0.066, 0.055, 0.075],
      [0.087, 0.032, 0.044],
      [0.096, 0, 0],
    ],
    12,
  );
  line(
    p,
    indigo,
    [
      [-0.01, 0.052, -0.019, 0],
      [-0.044, 0.048, 0.011, 0.044],
      [-0.071, 0.016, 0.057, 0.037],
      [-0.069, -0.03, 0.074, 0.031],
      [-0.033, -0.069, 0.069, 0.027],
      [-0.008, -0.077, 0.056, 0.02],
      [0.005, -0.078, 0.049, 0],
    ],
    s,
    8,
  );
  line(
    p,
    gold,
    [
      [-0.048, 0.057, 0.034, 0],
      [-0.069, 0.029, 0.068, 0.024],
      [-0.077, -0.017, 0.091, 0.024],
      [-0.052, -0.056, 0.091, 0.018],
      [-0.018, -0.072, 0.071, 0],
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
        [0.009, 0.05, 0.88 * z, 0],
        [0.04, 0.036, z, 0.024],
        [0.059, 0.016, z, 0.027],
        [0.076, -0.041, z, 0.023],
        [0.023, -0.075, z, 0.022],
        [-0.04, -0.052 + spread, z, 0.019],
        [-0.054, -0.036 + spread, z, 0.016],
        [-0.057, -0.023 + spread, z, 0],
      ],
      s,
      7,
    );
    line(
      p,
      i === 0 ? light : gold,
      [
        [0.039, 0.042, z, 0],
        [0.061, 0.038, z, 0.02],
        [0.074, 0.013, z, 0.024],
        [0.086, -0.016, z, 0.021],
        [0.078, -0.034, z, 0],
      ],
      s,
      7,
    );
    line(
      p,
      i % 2 ? gold : bronze,
      [
        [0.073, -0.036, z, 0],
        [0.081, -0.046, z, 0.018],
        [0.061, -0.064, z, 0.021],
        [0.031, -0.079, z, 0.016],
        [0.009, -0.078, z, 0],
      ],
      s,
    );
    line(
      p,
      bronze,
      [
        [0.064, 0.014, z, 0],
        [0.061, 0.055, z * 0.94, 0.012],
        [0.032, 0.077, z * 0.74, 0],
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
  stud(p, red, -s * 0.099, 0.016, 0.058, 0.013, 0.018, 0.015);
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
      return [r * sin(a), -0.033 - i * 0.123 - 0.139 * v - 0.064 * v * cos(a), 0.019 + r * cos(a)];
    };
    surface(p, i === 1 ? wine : i === 0 ? ivory : 0x37516c, 10, 5, (u, v) => shape(u, v), i === 1);
    if (i === 0) {
      surface(p, red, 10, 1, (u, v) => shape(u, 0.568 + 0.111 * v, 0.004));
      surface(p, ink, 10, 1, (u, v) => shape(u, 0.106 + 0.071 * v, 0.004));
    }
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
  stud(p, light, 0, -0.048, 0.178, 0.043, 0.068, 0.027);
  stud(p, red, 0, -0.048, 0.198, 0.026, 0.046, 0.017);
  // A folded spur behind each knee carries the shoulder silhouette down.
  for (let i = 0; i < 2; i++) {
    line(
      p,
      i ? gold : ivory,
      [
        [0.102, -0.161, 0.013, 0.012],
        [0.153, -0.093, -0.029 - 0.04 * i, 0.031],
        [0.191, -0.036 - 0.044 * i, -0.11 - 0.058 * i, 0.022],
        [0.211, 0.055 - 0.069 * i, -0.183 - 0.087 * i, 0],
      ],
      s,
      5,
    );
  }
}

export function sabaton(p: Parts, s: number) {
  // Sweep the lames down the instep. The final one curves around the
  // rounded toe and closes against the sole even from underneath.
  for (let i = 0; i < 3; i++) {
    const rib = (u: number, v: number, d = 0): P3 => {
      const a = (u - 0.5) * PI,
        t = (i + 1.12 * v) / 3.12,
        width = 0.121 - 0.012 * t + d,
        rise = 0.136 - 0.079 * t - 0.062 * t ** 11 + d;
      return [
        width * sin(a),
        -0.084 + rise * cos(a),
        0.034 + 0.231 * t * cos(a) + 0.052 * t * sin(a) ** 2,
      ];
    };
    surface(p, i === 2 ? gold : i === 1 ? steel : indigo, 14, 5, (u, v) => rib(u, v));
    surface(p, gold, 14, 1, (u, v) => rib(u, 0.82 + v * 0.18, 0.003));
    surface(p, bronze, 14, 1, (u, v) => {
      const [x, y, z] = rib(u, 1);
      return [x * (1 - 0.17 * v), y - 0.01 * v, z - 0.018 * v];
    });
    for (const t of [0, 1]) surface(p, bronze, 1, 5, (u, v) => rib(t, v, -0.03 * u));
  }
  stud(p, gold, 0.115 * s, -0.052, 0.061, 0.013, 0.023, 0.023);
}
