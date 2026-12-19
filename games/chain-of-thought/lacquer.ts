import type { Parts } from "./models.ts";
import { form, line, loop, stud, surface, tau, sides, type P3 } from "./forge.ts";

const { sin, cos, PI } = Math;
const ink = 0x101018,
  deep = 0x191927,
  slate = 0x373749,
  gold = 0xe2ae54,
  copper = 0x92612d,
  bone = 0xf9eac8;
export type Suit = {
  shell: number;
  trim: number;
  silk: number;
  hero: boolean;
  fox: boolean;
  god: boolean;
  guard: boolean;
  mirror: boolean;
};

export function sash(p: Parts, c: Suit) {
  form(
    p,
    ink,
    [
      [-0.166, 0.205, 0.147],
      [-0.097, 0.253, 0.186],
      [0.047, 0.238, 0.176],
      [0.114, 0.218, 0.17],
    ],
    16,
    0.038,
  );
  for (let i = 0; i < 4; i++) {
    surface(p, i === 2 ? copper : i === 1 ? 0x4b342e : deep, 24, 2, (u, v) => {
      const a = u * tau,
        r = 0.009 * sin(v * PI) + 0.005 * i;
      return [
        (r + 0.251) * sin(a),
        0.01 + 0.037 * i + 0.048 * v + 0.026 * sin(2 * a + i * 0.68),
        (0.186 + r) * cos(a),
      ];
    });
  }
  loop(p, gold, 0, 0.079, 0.203, 0.057, 0.011);
  stud(p, copper, 0, 0.079, 0.208, 0.041, 0.04, 0.012);
  for (const s of sides) {
    line(
      p,
      c.fox ? c.silk : gold,
      [
        [0.017, 0.093, 0.222, 0.012],
        [0.094, 0.082, 0.224, 0.013],
        [0.062, 0.005, 0.252, 0.011],
        [0.041, -0.163, 0.257, 0.009],
        [0.107, -0.256, 0.275, 0],
      ],
      s,
      5,
    );
    // Short asymmetric apron floating above the split skirt.
    for (let j = 0; j < 3; j++) {
      const plate = (u: number, v: number): P3 => {
        const a = 0.84 + 1.48 * u + 0.06 * j;
        return [
          s * (0.26 + 0.033 * j + 0.038 * v) * sin(a),
          0.04 - j * 0.079 - 0.099 * v - 0.031 * sin(PI * u),
          (0.196 + 0.022 * j + 0.019 * v) * cos(a),
        ];
      };
      surface(p, j === 0 ? c.shell : deep, 8, 2, plate, true);
      surface(p, gold, 9, 1, (u, v) => plate(u, 0.91 + v * 0.09));
    }
  }
  if (!c.hero) return;
  // Curved lacquer scabbard, tied on the hip behind the free hand.
  const sheath = (u: number, v: number, offset: number): P3 => [
    0.23 + 0.29 * v + (0.043 + offset) * sin(u * tau),
    0.144 - 0.435 * v + 0.127 * v * v + (0.057 + offset) * cos(u * tau),
    0.25 - 2.04 * v,
  ];
  surface(p, ink, 10, 14, (u, v) => sheath(u, v, 0));
  p.drum(ink, 0.231, 0.144, 0.249, 0.043, 0.048, 0.004, 12, PI / 2);
  p.drum(copper, 0.516, -0.163, -1.789, 0.053, 0.048, 0.04, 12, PI / 2, -0.12);
  for (const i of [0, 0.036, 0.086, 0.113, 0.142, 0.17, 0.917, 0.982]) {
    surface(p, i === 0 || i > 0.9 ? gold : copper, 10, 1, (u, v) =>
      sheath(u, i + 0.014 * v, 0.005),
    );
  }
}

export function mantle(p: Parts, l: Parts, c: Suit) {
  form(
    p,
    deep,
    [
      [-0.055, 0.218, 0.167],
      [0.048, 0.238, 0.176],
      [0.158, 0.23, 0.162],
      [0.321, 0.269, 0.181],
      [0.476, 0.335, 0.204],
      [0.553, 0.377, 0.176],
      [0.638, 0.258, 0.15],
      [0.7, 0.132, 0.134],
      [0.825, 0.125, 0.105],
    ],
    22,
    0.056,
  );
  for (let i = 0; i < 5; i++) {
    const plate = (u: number, v: number): P3 => {
      const a = u * tau,
        r = 0.236 + i * 0.015 + v * 0.012;
      return [
        r * sin(a),
        0.071 + 0.075 * i + 0.099 * v - 0.048 * cos(a * 2) + 0.017 * sin(PI * v),
        (0.18 + 0.011 * i + 0.011 * v) * cos(a),
      ];
    };
    surface(p, i % 2 ? 0x272436 : 0x1d202a, 18, 2, plate, i === 3);
    surface(p, i === 4 ? gold : 0x8b693c, 18, 1, (u, v) => plate(u, 0.935 + 0.065 * v));
    for (const s of sides)
      stud(p, gold, s * (0.14 + 0.009 * i), 0.132 + i * 0.074, 0.163 + i * 0.009, 0.011);
  }
  for (const s of sides) {
    // Crossover lapels and breastplate fitted over the rib cage.
    const lamina = (u: number, v: number): P3 => {
      const a = 0.07 + u * 2.99;
      return [
        s * (0.276 + 0.069 * v + 0.017 * sin(v * PI)) * sin(a),
        0.343 + 0.073 * sin(a) + v * (0.267 - 0.028 * cos(a)) + 0.017 * sin(PI * u),
        cos(a) * (0.231 + 0.026 * sin(PI * v) - 0.064 * v * v) + 0.005,
      ];
    };
    surface(p, c.hero ? 0x2a2834 : c.shell, 13, 5, lamina, true);
    surface(p, gold, 13, 1, (u, v) => lamina(u, 0.017 * v));
    line(
      p,
      ink,
      [
        [0.066, 0.359, 0.23, 0.027],
        [0.203, 0.493, 0.179, 0.051],
        [0.256, 0.588, 0.102, 0.066],
        [0.278, 0.564, -0.094, 0.052],
        [0.149, 0.408, -0.219, 0.028],
      ],
      s,
      7,
    );
    line(
      p,
      copper,
      [
        [0.066, 0.359, 0.261, 0.005],
        [0.199, 0.488, 0.229, 0.008],
        [0.239, 0.585, 0.157, 0.008],
        [0.269, 0.61, -0.103, 0.008],
        [0.149, 0.406, -0.252, 0.005],
      ],
      s,
      5,
    );
    loop(p, gold, 0.199 * s, 0.462, 0.215, 0.043, 0.008, 0, s * 0.61);
    stud(p, gold, 0.201 * s, 0.464, 0.222, 0.022, 0.024, 0.012);
  }
  if (c.god) {
    loop(p, gold, 0, 0.435, 0.255, 0.154, 0.029);
    l.orb(0xffefb4, 0, 0.435, 0.267, 0.113, 0.113, 0.089);
  } else {
    loop(p, copper, 0, 0.322, -0.239, 0.118, 0.014);
    for (const s of sides)
      line(
        p,
        c.hero ? gold : c.shell,
        [
          [0, 0.221, -0.248, 0.009],
          [0.066, 0.312, -0.251, 0.021],
          [0.099, 0.348, -0.253, 0.019],
          [0.164, 0.409, -0.216, 0],
        ],
        s,
        5,
      );
    stud(l, c.trim, 0, 0.326, -0.257, 0.025, 0.065, 0.015);
  }
  if (c.hero || c.fox) {
    // Lacquered ribs fitted over the cuirass, raised gold edging and a
    // steel gorget. Leave the shoulder socket open for the draw.
    for (const s of sides) {
      for (let i = 0; i < 4; i++) {
        const panel = (u: number, v: number): P3 => {
          const a = 1.5 * u;
          const r = 0.265 + 0.018 * i + 0.015 * sin(v * PI);
          return [
            s * (0.007 + r * sin(a)),
            0.042 + 0.073 * i + 0.091 * v + 0.054 * u + 0.039 * (1 - u) ** 5,
            (0.197 + 0.014 * i + 0.009 * sin(v * PI)) * cos(a) + 0.006,
          ];
        };
        surface(p, i % 2 ? 0x343341 : 0x292637, 12, 4, panel);
        surface(p, i === 3 ? gold : copper, 12, 1, (u, v) => panel(u, 0.062 * v));
        for (const t of [0.2, 0.69]) {
          const [x, y, z] = panel(t, 0.38);
          stud(p, gold, x, y, z, 0.011);
          line(
            p,
            c.silk,
            [
              [x * s, y - 0.008, z, 0.007],
              [x * s + 0.016, y + 0.012, z + 0.007, 0.01],
              [x * s + 0.02, y + 0.047, z + 0.008, 0.007],
            ],
            s,
            5,
            1,
          );
        }
      }
      for (let j = 0; j < 4; j++) {
        const vane = (u: number, v: number): P3 => {
          const x = 0.064 + 0.193 * v - 0.016 * j;
          const border = 0.048 * (u - 0.5) * sin(PI * v);
          return [
            s * x,
            0.257 + 0.045 * j + (0.015 + 0.036 * j) * v + 0.036 * v * v + border,
            -0.254 + 0.031 * v + 0.094 * v * v - 0.016 * sin(PI * u),
          ];
        };
        surface(p, j % 2 ? copper : gold, 4, 8, vane);
      }
    }
    for (const y of [0.106, 0.157]) {
      line(
        p,
        copper,
        [
          [-0.2, y + 0.041, -0.174, 0.011],
          [-0.13, y, -0.199, 0.012],
          [0, y - 0.011, -0.209, 0.013],
          [0.13, y, -0.199, 0.012],
          [0.2, y + 0.041, -0.174, 0.011],
        ],
        1,
        6,
      );
    }
    stud(p, c.shell, 0, 0.267, 0.262, 0.044, 0.069, 0.016);
    loop(p, gold, 0, 0.27, 0.264, 0.058, 0.008);
    stud(l, c.trim, 0, 0.267, 0.278, 0.017, 0.038, 0.006);
  }
  // Rolls of silk are pinched near the nape and overlap diagonally.
  const layers = c.hero || c.fox ? 5 : 3;
  for (let i = 0; i < layers; i++) {
    surface(p, i === 1 && c.hero && c.silk === 0xe11e1a ? 0x990e16 : c.silk, 20, 4, (u, v) => {
      const a = u * tau,
        r =
          0.243 -
          0.011 * i +
          0.014 * cos(a * 3 + i * 0.94) +
          0.023 * sin(PI * v) +
          0.011 * sin(a + i);
      return [
        r * sin(a),
        0.519 + i * 0.04 + 0.098 * v + 0.034 * sin(a * 2 + i * 1.27) - 0.033 * cos(a),
        r * cos(a) + 0.006,
      ];
    });
  }
}

export function shoulder(p: Parts, s: number, c: Suit) {
  const dressed = c.hero || c.fox,
    heavy = c.guard ? 1.2 : c.fox ? 0.89 : 1;
  form(
    p,
    dressed ? deep : ink,
    [
      [-0.463, 0.073, 0.078],
      [-0.391, 0.113, 0.109],
      [-0.33, 0.119, 0.111],
      [-0.229, 0.134, 0.124],
      [-0.122, 0.122, 0.126],
      [0, 0.126, 0.123],
      [0.074, 0.05, 0.06],
    ],
    12,
    0.067,
  );
  // Set-in sleeve with an extended hem and gathered under-arm.
  if (dressed) {
    surface(
      p,
      c.fox ? 0x521d50 : 0x212032,
      22,
      6,
      (u, v) => {
        const a = u * tau,
          r = 0.143 + 0.021 * v + 0.018 * sin(a * 7 + v * 1.5);
        return [
          r * sin(a),
          -0.066 - 0.346 * v + 0.048 * cos(a) * v,
          0.009 + r * cos(a) - 0.039 * v * v,
        ];
      },
      true,
    );
  }
  p.orb(deep, s * 0.015, 0.004, 0, 0.159, 0.139, 0.163);
  const layers = c.fox || !dressed ? 3 : 4;
  for (let i = 0; i < layers; i++) {
    const leaf = (u: number, v: number, pad = 0): P3 => {
      const a = (u - 0.5) * 3.79;
      const r = (0.164 + (c.hero ? 0.012 : 0.006) * i + 0.022 * sin(v * PI * 0.72) + pad) * heavy;
      return [
        s * (0.017 + cos(a) * r),
        0.116 -
          (c.hero ? 0.085 : 0.072) * i -
          0.098 * v -
          0.048 * sin(a) ** 2 +
          0.024 * cos(a * 2) +
          0.017 * sin(v * PI),
        sin(a) * r * (1.15 + 0.018 * i),
      ];
    };
    surface(
      p,
      i === layers - 1 ? (c.fox ? 0x951848 : 0x282634) : c.shell,
      14,
      3,
      (u, v) => leaf(u, v),
      dressed,
    );
    if (dressed) {
      surface(p, 0x160f1a, 18, 2, (u, v) => leaf(u, 0.81 + 0.167 * v, 0.007));
      surface(p, gold, 18, 1, (u, v) => leaf(u, 0.885 + 0.061 * v, 0.009));
      surface(p, c.silk, 18, 1, (u, v) => leaf(u, 0.971 + 0.024 * v, 0.007));
      for (const t of [0.272, 0.39, 0.61, 0.728]) {
        const [x, y, z] = leaf(t, 0.52, 0.007);
        stud(p, gold, x, y, z, 0.011);
        surface(p, c.silk, 2, 3, (u, v) =>
          leaf(t + 0.015 * (u - 0.5) + 0.016 * sin(PI * v), 0.11 + 0.52 * v, 0.008),
        );
      }
    }
    surface(p, gold, 14, 1, (u, v) => leaf(u, 0.899 + 0.082 * v, 0.003));
    surface(p, copper, 14, 1, (u, v) => leaf(u, 0.998, -0.016 * v));
    for (const a of [0.171, 0.829]) {
      const [x, y, z] = leaf(a, 0.51, 0.006);
      stud(p, dressed ? gold : copper, x, y, z, 0.017);
      if (dressed) stud(p, c.silk, x + 0.006 * s, y - 0.029, z + 0.003, 0.008, 0.026, 0.009);
    }
  }
  // Folded cap closes the gap above the shoulder when the arm is raised.
  surface(
    p,
    c.shell,
    16,
    6,
    (u, v) => {
      const a = (u - 0.5) * 3.79,
        r = 0.174 * heavy * sin(v * PI * 0.51);
      return [
        s * (0.018 + r * cos(a)),
        0.154 - 0.08 * v * v + 0.06 * cos(a * 2) * v,
        r * sin(a) * 1.17,
      ];
    },
    dressed,
  );
  if (dressed) {
    const x = 0.115 * heavy,
      z = 0.197 * heavy;
    line(
      p,
      gold,
      [
        [0.077, 0.043, 0.139, 0.011],
        [x, 0.009, z, 0.008],
        [x + 0.009, -0.062, z + 0.014, 0.008],
        [x + 0.027, -0.155, z + 0.022, 0.006],
        [x + 0.041, -0.211, z + 0.037, 0.01],
      ],
      s,
      5,
    );
    for (const i of sides) loop(p, gold, s * (x + i * 0.022), -0.018, z + 0.008, 0.024, 0.005);
    stud(p, gold, s * x, -0.014, z + 0.009, 0.019);
    stud(p, copper, s * (x + 0.041), -0.211, z + 0.037, 0.014);
    form(
      p,
      c.fox ? c.silk : gold,
      [
        [-0.332, 0.026, 0.025, z + 0.061, s * (x + 0.059)],
        [-0.305, 0.021, 0.021, z + 0.056, s * (x + 0.054)],
        [-0.252, 0.012, 0.012, z + 0.041, s * (x + 0.043)],
        [-0.212, 0.009, 0.009, z + 0.037, s * (x + 0.041)],
      ],
      12,
      0.122,
    );
    p.drum(gold, s * (x + 0.042), -0.226, z + 0.037, 0.011, 0.014, 0.012, 8);
  }
}

export function bracer(p: Parts, c: Suit, s: number) {
  form(
    p,
    ink,
    [
      [-0.361, 0.064, 0.064],
      [-0.289, 0.069, 0.071],
      [-0.19, 0.085, 0.087],
      [-0.104, 0.098, 0.091],
      [-0.038, 0.095, 0.092],
      [0.032, 0.093, 0.099],
      [0.067, 0.059, 0.06],
    ],
    12,
  );
  for (let i = 0; i < 2; i++)
    p.drum(i ? slate : deep, 0, -0.006 - 0.036 * i, 0, 0.11, 0.111, 0.035, 10, -0.119);
  for (let i = 0; i < 3; i++) {
    const panel = (u: number, v: number): P3 => {
      const a = (u - 0.5) * 4.55,
        r = 0.112 - 0.014 * i - 0.008 * v;
      return [
        cos(a) * r * s,
        -0.04 - 0.08 * i - 0.105 * v + 0.025 * cos(a) * cos(a),
        sin(a) * (r + 0.014),
      ];
    };
    surface(p, i === 2 ? deep : c.shell, 12, 3, panel, c.hero || c.fox);
    surface(p, i === 2 ? gold : copper, 12, 1, (u, v) => panel(u, 0.93 + 0.07 * v));
  }
  for (let i = 0; i < 3; i++)
    p.drum(
      i === 1 ? gold : deep,
      0,
      -0.272 - i * 0.022,
      0,
      0.086,
      0.084,
      0.019,
      11,
      0,
      0,
      s * 0.128,
    );
}

export function leg(p: Parts, s: number, c: Suit) {
  const cloth = c.fox ? 0x271831 : 0x171927;
  form(
    p,
    cloth,
    [
      [-0.628, 0.078, 0.084],
      [-0.549, 0.103, 0.116],
      [-0.499, 0.112, 0.111],
      [-0.418, 0.116, 0.133],
      [-0.277, 0.131, 0.148],
      [-0.149, 0.134, 0.151],
      [0.036, 0.109, 0.128],
    ],
    14,
    0.049,
  );
  // The overlapping folds are cut shorter in front to clear a bent knee.
  const hem = (u: number, v: number, pad = 0): P3 => {
    const a = u * tau;
    const r = 0.136 + 0.057 * v + 0.019 * v * v + 0.013 * cos(a * 9 + v * 1.4) + pad;
    return [
      r * sin(a) + s * 0.023 * v,
      -0.03 - v * (0.463 - 0.112 * cos(a) + 0.035 * sin(3 * a) + 0.064 * (s > 0 ? 0 : 1)),
      r * 1.17 * cos(a) - 0.076 * v * v,
    ];
  };
  surface(p, c.fox ? 0x402035 : 0x212332, 32, 4, (u, v) => hem(u, v), true);
  surface(p, c.hero || c.fox ? gold : slate, 32, 1, (u, v) => hem(u, 0.934 + 0.016 * v, 0.002));
  surface(p, c.silk, 32, 1, (u, v) => hem(u, 0.983 + 0.017 * v, 0.001));
  if (c.hero || c.fox) {
    for (let j = 0; j < 3; j++) {
      const plate = (u: number, v: number): P3 => {
        const a = (u - 0.5) * 1.84;
        const r = 0.154 + 0.014 * j + 0.024 * v;
        return [
          s * ((r + 0.013) * sin(a) + 0.021),
          -0.077 - j * 0.077 - v * 0.105 + 0.047 * sin(a) ** 2,
          (r + 0.045) * cos(a) + 0.024 - 0.011 * j,
        ];
      };
      surface(p, j === 0 ? 0x292735 : 0x333346, 14, 3, plate);
      surface(p, j === 2 ? gold : copper, 14, 1, (u, v) => plate(u, 0.902 + 0.098 * v));
      for (const t of [0.13, 0.87]) {
        const [x, y, z] = plate(t, 0.43);
        stud(p, gold, x, y, z + 0.004, 0.013);
      }
    }
  }
  for (let i = 0; i < 2; i++)
    p.drum(i ? ink : copper, 0, -0.469 - 0.029 * i, 0, 0.119, 0.115, 0.032, 12, 0, 0, s * 0.09);
}

export function shin(p: Parts, c: Suit, s: number) {
  form(
    p,
    ink,
    [
      [-0.58, 0.058, 0.07],
      [-0.459, 0.063, 0.073],
      [-0.327, 0.072, 0.093, -0.009],
      [-0.224, 0.091, 0.114, -0.017],
      [-0.124, 0.093, 0.103],
      [-0.022, 0.082, 0.085],
      [0.038, 0.069, 0.071],
    ],
    14,
    0.035,
  );
  const shin = (u: number, v: number, pad = 0): P3 => {
    const a = (u - 0.5) * 3.64,
      r = 0.083 + 0.036 * sin(v * PI * 0.95) + pad;
    return [
      sin(a) * r,
      -0.044 - 0.386 * v - 0.058 * cos(a) * (1 - v),
      cos(a) * (r + 0.036) - 0.027 * v,
    ];
  };
  surface(p, c.shell, 14, 6, (u, v) => shin(u, v), true);
  for (const i of sides)
    surface(p, copper, 1, 7, (u, v) => shin((i < 0 ? 0 : 0.964) + u * 0.035, v, 0.002));
  form(
    p,
    c.shell,
    [
      [-0.132, 0.027, 0.03, 0.098],
      [-0.049, 0.097, 0.064, 0.083],
      [0.019, 0.102, 0.065, 0.084],
      [0.074, 0.075, 0.044, 0.063],
      [0.098, 0.021, 0.029, 0.046],
    ],
    10,
  );
  line(p, copper, [
    [0, 0.056, 0.141, 0.006],
    [0, -0.067, 0.151, 0.008],
    [0, -0.165, 0.14, 0.006],
    [0, -0.255, 0.142, 0.007],
    [0, -0.38, 0.101, 0],
  ]);
  if (c.hero || c.fox) {
    for (const y of [-0.11, -0.327]) {
      const strap = (u: number, v: number): P3 => {
        const a = tau * u,
          r = (y < -0.2 ? 0.103 : 0.123) + 0.005 * sin(PI * v);
        return [r * sin(a), y - 0.029 * v + 0.024 * s * sin(a), (r + 0.036) * cos(a) - 0.008];
      };
      surface(p, 0x3a2022, 24, 3, strap);
      for (const t of [0.04, 0.88]) surface(p, copper, 24, 1, (u, v) => strap(u, t + v * 0.08));
      stud(p, gold, s * (y < -0.2 ? 0.107 : 0.123), y + 0.01, 0.025, 0.013, 0.023, 0.023);
    }
  }
  p.drum(deep, 0, 0.029, 0, 0.107, 0.106, 0.084, 11);
  for (let i = 0; i < 4; i++)
    p.drum(
      i === 1 ? gold : deep,
      0,
      -0.401 - 0.032 * i,
      0,
      0.088,
      0.083,
      0.029,
      12,
      0.096,
      0,
      s * 0.131,
    );
}

export function boot(p: Parts, s: number) {
  form(
    p,
    ink,
    [
      [-0.118, 0.101, 0.186, 0.064],
      [-0.098, 0.103, 0.187, 0.064],
      [-0.081, 0.106, 0.191, 0.066],
      [-0.055, 0.098, 0.177, 0.059],
      [-0.018, 0.093, 0.141, 0.022],
      [0.024, 0.082, 0.111, -0.009],
      [0.074, 0.078, 0.078],
    ],
    16,
  );
  form(
    p,
    slate,
    [
      [-0.091, 0.091, 0.104, 0.151],
      [-0.064, 0.095, 0.099, 0.147],
      [-0.049, 0.081, 0.083, 0.144],
      [-0.021, 0.044, 0.043, 0.125],
    ],
    13,
  );
  for (let i = 0; i < 2; i++)
    line(
      p,
      i === 0 ? copper : ink,
      [
        [0.091, -0.064, 0.047 + i * 0.047, 0.014],
        [0.041, -0.004, 0.073 + i * 0.033, 0.017],
        [-0.04, -0.007, 0.05 + i * 0.052, 0.019],
        [-0.094, -0.066, 0.043 + i * 0.056, 0.012],
      ],
      s,
      5,
    );
}

export function glove(p: Parts, s: number, grip: boolean) {
  form(
    p,
    ink,
    [
      [-0.077, 0.051, 0.064],
      [-0.051, 0.073, 0.09],
      [-0.011, 0.078, 0.096],
      [0.064, 0.058, 0.067],
      [0.094, 0.048, 0.057],
    ],
    10,
  );
  for (let i = 0; i < 4; i++) {
    const z = 0.064 - i * 0.041,
      tip = grip ? -0.031 : -0.126 + 0.014 * i;
    line(
      p,
      slate,
      [
        [0.029, 0.019, z, 0.024],
        [0.071, -0.025, z, 0.024],
        [0.048, -0.072, z, 0.021],
        [-0.018, tip, z, 0.018],
      ],
      s,
      5,
    );
    stud(p, i === 0 ? copper : deep, 0.066 * s, -0.047, z, 0.019, 0.019, 0.018);
  }
  line(
    p,
    ink,
    [
      [-0.046, 0.055, 0.038, 0.029],
      [-0.07, 0.001, 0.065, 0.029],
      [-0.04, -0.035, 0.066, 0.024],
      [0.011, -0.048, 0.044, 0.009],
    ],
    s,
  );
}

export function katana(p: Parts, l: Parts, c: Suit, length: number) {
  p.drum(ink, 0, 0, 0, 0.039, 0.039, 0.63, 10, PI / 2);
  for (let i = 0; i < 9; i++)
    for (const s of sides)
      surface(p, i % 3 ? 0x51433a : gold, 8, 1, (u, v) => [
        sin(u * tau) * 0.043,
        cos(u * tau) * 0.043,
        -0.27 + i * 0.063 + 0.009 * v + 0.023 * sin(u * tau) * s,
      ]);
  for (const z of [-0.306, 0.271, 0.323]) p.drum(gold, 0, 0, z, 0.049, 0.05, 0.031, 12, PI / 2);
  loop(p, gold, 0, 0, 0.305, 0.113, 0.015);
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5;
    loop(p, copper, 0.069 * cos(a), 0.069 * sin(a), 0.305, 0.045, 0.009);
  }
  p.drum(gold, 0, 0, 0.374, 0.059, 0.069, 0.102, 8, PI / 2);
  // Continuous shinogi bevel. The kissaki tapers over the final 9% of the blade.
  for (const s of sides) {
    const blade = (u: number, v: number): P3 => {
      const tip = Math.min(1, (1 - u) * 12);
      return [
        s * (0.008 + 0.017 * sin(v * PI)) * tip,
        0.12 * u * u + (0.062 - 0.129 * v) * tip * (1 - 0.23 * u),
        0.36 + length * u,
      ];
    };
    surface(p, 0xc2cdde, 17, 3, (u, v) => blade(u, 0.656 * v));
    surface(l, c.trim, 17, 2, (u, v) => blade(u, 0.656 + 0.344 * v));
    surface(l, bone, 17, 1, (u, v) => blade(u, 0.906 + 0.094 * v));
  }
}
