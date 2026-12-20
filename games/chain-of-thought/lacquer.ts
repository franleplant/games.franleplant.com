import { anatomy } from "./anatomy.ts";
import { scarf } from "./ronin.ts";
import { cuirass } from "./trunk.ts";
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
  if (c.hero || c.fox) {
    cuirass(p, c);
    if (c.hero) return scarf(p, c);
  } else basicCuirass(p, l, c);
  collar(p, c);
}
function basicCuirass(p: Parts, l: Parts, c: Suit) {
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
    surface(p, c.shell, 13, 5, lamina, true);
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
        c.shell,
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
}

function collar(p: Parts, c: Suit) {
  // Rolls of silk are pinched near the nape and overlap diagonally.
  const layers = c.fox ? 5 : 3;
  for (let i = 0; i < layers; i++) {
    surface(p, c.silk, 20, 4, (u, v) => {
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
    heavy = c.guard ? 1.2 : c.fox ? 0.961 : 1;
  if (dressed) anatomy(p, s, c, "arm");
  else {
    form(
      p,
      ink,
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
    p.orb(deep, s * 0.015, 0.004, 0, 0.159, 0.139, 0.163);
  }
  if (dressed) {
    // Tuck gathered leather between the inner rim and the moving
    // deltoid. A bias-cut welt rolls under the arm at either end.
    const pad = (u: number, v: number, d = 0): P3 => {
      const a = (u - 0.5) * 4.25;
      const span = c.hero && s < 0 ? 0.251 : c.fox ? 0.162 : 0.114;
      const padding = 0.5 + 0.5 * cos(11 * a + 1.13 * v);
      const r = 0.115 + (0.049 + 0.01 * padding) * sin(PI * v) ** 0.72 + d;
      return [
        s * (0.014 + cos(a) * r),
        -0.024 - span * v - (c.fox ? 0.095 : 0.052) * sin(a) ** 2 + 0.012 * sin(3 * a) * v,
        1.12 * r * sin(a),
      ];
    };
    surface(p, c.fox ? 0x5c2535 : 0x402732, 40, 9, (u, v) => pad(u, v));
    surface(p, c.fox ? 0x933f48 : 0x71463d, 40, 3, (u, v) =>
      pad(u, 0.743 + 0.095 * v, 0.004 + 0.003 * sin(PI * v)),
    );
  }
  if (c.hero) return shoulderWing(p, s, c);
  const layers = 3;
  for (let i = 0; i < layers; i++) {
    const leaf = (u: number, v: number, pad = 0): P3 => {
      const a = (u - 0.5) * 3.79;
      const r = (0.164 + 0.006 * i + 0.022 * sin(v * PI * 0.72) + pad) * heavy;
      return [
        s * (0.017 + cos(a) * r),
        0.116 -
          0.072 * i -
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
    if (c.fox) {
      for (const rim of [0, 1]) {
        surface(p, copper, 1, 4, (u, v) => leaf(rim, v, -0.046 * u));
        surface(p, gold, 1, 4, (u, v) => leaf(rim ? 1 - 0.018 * u : 0.018 * u, v, 0.003));
      }
      if (i === layers - 1)
        surface(p, 0x321528, 16, 3, (u, v) => leaf(u, 1 - v * 0.41, -0.013 - 0.068 * v));
    }
    for (const a of [0.171, 0.829]) {
      const [x, y, z] = leaf(a, 0.51, 0.006);
      stud(p, dressed ? gold : copper, x, y, z, 0.017);
      if (dressed) stud(p, c.silk, x + 0.006 * s, y - 0.029, z + 0.003, 0.008, 0.026, 0.009);
    }
  }
  // Folded cap closes the gap above the shoulder when the arm is raised.
  const cap = (u: number, v: number, d = 0): P3 => {
    const a = (u - 0.5) * 3.79,
      r = (0.174 * heavy + d) * sin(v * PI * 0.51);
    return [
      s * (0.018 + r * cos(a)),
      0.154 -
        0.08 * v * v +
        0.06 * cos(a * 2) * v +
        (c.fox ? 0.022 * (1 - v * v) : 0) +
        d * (1 - v),
      r * sin(a) * 1.17,
    ];
  };
  surface(p, c.shell, 16, 6, (u, v) => cap(u, v), dressed);
  if (c.fox) {
    // Fold the brocade over the medial rim. Return the cut edge to the
    // padded lining under the collar when the elbow crosses the chest.
    for (const j of [0, 1]) {
      surface(p, copper, 1, 7, (u, v) => cap(j ? 1 - 0.026 * u : 0.026 * u, v, 0.003));
      surface(p, deep, 3, 7, (u, v) => {
        const [x, y, z] = cap(j, v, -0.015 * u);
        return [x - s * 0.073 * u * v, y - 0.092 * u, z * (1 - 0.191 * u)];
      });
    }
    surface(p, deep, 18, 2, (u, v) => cap(u, 0.882 + 0.131 * v, 0.004));
    surface(p, gold, 18, 1, (u, v) => cap(u, 0.922 + 0.043 * v, 0.006));
  }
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
  if (c.hero || c.fox) anatomy(p, s, c, "forearm");
  else
    // Continue the underglove past the hard cuff to the wrist pivot. A
    // rounded end stays inside the palm as the sword hand pronates.
    form(
      p,
      ink,
      [
        // The Architect's hinged cuff covers the wrist. End the radius
        // inside it so the bone cannot emerge through the thumb web.
        [c.god ? -0.353 : -0.427, 0, 0],
        [c.god ? -0.338 : -0.414, 0.043, 0.047],
        [c.god ? -0.326 : -0.392, 0.058, 0.061],
        [c.god ? -0.31 : -0.361, 0.064, 0.064],
        [-0.289, 0.069, 0.071],
        [-0.19, 0.085, 0.087],
        [-0.104, 0.098, 0.091],
        [-0.038, 0.095, 0.092],
        [0.032, 0.093, 0.099],
        [0.067, 0.059, 0.06],
      ],
      12,
    );
  if (c.hero) return kote(p, s, c);
  if (c.fox) {
    // Scale the plates over the full flexed radius of the forearm. The
    // silk backing returns inside the cuff at both ends.
    const sleeve = (u: number, v: number, d = 0): P3 => {
      const a = tau * (u - 0.5);
      const r = 0.107 - 0.032 * v + 0.012 * sin(1.34 * PI * v) + d;
      const top = (0.019 * sin(a) + 0.023 * cos(2 * a + 0.22)) * (1 - v);
      return [
        s * (r * cos(a) + 0.005 * sin(PI * v)),
        -0.088 - 0.238 * v - top,
        (r + 0.01) * sin(a) - 0.006,
      ];
    };
    surface(p, deep, 24, 8, (u, v) => sleeve(u, v));
    for (const t of [0, 1]) {
      surface(p, 0x492232, 24, 4, (u, v) =>
        sleeve(u, t + (t ? 1 : -1) * 0.035 * sin(v * PI), -0.039 * v + 0.005 * sin(PI * v)),
      );
      surface(p, t ? gold : copper, 24, 2, (u, v) =>
        sleeve(u, 0.953 * t + 0.047 * v, 0.002 + 0.003 * sin(PI * v)),
      );
    }
    for (let j = 0; j < 3; j++) {
      const edge = (u: number, v: number, d = 0) =>
        sleeve(
          0.121 + 0.758 * u,
          0.063 + 0.256 * j + 0.265 * v + 0.081 * sin(PI * u),
          0.004 + 0.006 * v + d,
        );
      surface(p, j === 2 ? 0x492339 : c.shell, 14, 4, (u, v) => edge(u, v), true);
      surface(p, j === 2 ? gold : copper, 14, 1, (u, v) => edge(u, 0.92 + 0.08 * v, 0.002));
      surface(p, copper, 14, 1, (u, v) => edge(u, 1, -0.012 * v));
      for (const t of [0, 1]) {
        surface(p, copper, 1, 4, (u, v) => edge(t, v, -0.013 * u));
        stud(p, gold, ...edge(0.16 + 0.68 * t, 0.57), 0.011);
      }
    }
    return;
  }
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
  const fitted = c.hero || c.fox;
  if (fitted) {
    anatomy(p, s, c, "thigh");
  } else {
    form(
      p,
      0x171927,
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
  }
  if (fitted) {
    // A lined half skirt. The opening over the quadriceps exposes the
    // thigh bindings when the hip flexes without cutting through them.
    const flap = (u: number, v: number, d = 0): P3 => {
      const a = 0.48 + 3.36 * u + 0.44 * v;
      const r = 0.177 + 0.024 * v + 0.01 * sin(a * 7 + 2 * v) + d;
      const tip = 0.054 * cos(3 * a);
      return [
        s * (r * sin(a) + 0.011),
        -0.04 - v * (0.281 + 0.17 * u + tip),
        r * cos(a) * 1.13 - 0.025 * v,
      ];
    };
    surface(p, c.fox ? 0x44263b : 0x262b44, 28, 7, (u, v) => flap(u, v), true);
    surface(p, gold, 28, 1, (u, v) => flap(u, 0.933 + 0.021 * v, 0.002));
    surface(p, c.silk, 28, 1, (u, v) => flap(u, 0.966 + 0.034 * v, 0.001));
    surface(p, ink, 28, 1, (u, v) => flap(u, 1, -0.014 * v));
    surface(p, gold, 1, 7, (u, v) => flap(0.015 * u, v, 0.003));
    // Leather foundation pads the spaces between the three brass returns.
    surface(p, 0x302132, 18, 6, (u, v) => {
      const a = (u - 0.5) * 2.04,
        r = 0.164 + 0.031 * v;
      return [
        s * ((r + 0.012) * sin(a) + 0.019),
        -0.034 - 0.282 * v + 0.045 * sin(a) ** 2,
        (r + 0.032) * cos(a) - 0.008 * v,
      ];
    });
    for (let j = 0; j < 3; j++) {
      const plate = (u: number, v: number, d = 0): P3 => {
        const a = (u - 0.5) * (2.13 - 0.076 * j);
        const r = 0.169 + 0.017 * j + 0.029 * v + d;
        return [
          s * ((r + 0.013) * sin(a) + 0.021),
          -0.047 - j * 0.071 - v * 0.113 + 0.047 * sin(a) ** 2 - 0.018 * cos(4 * a) * v,
          (r + 0.039) * cos(a) + 0.009 - 0.011 * j - 0.012 * sin(a) ** 2,
        ];
      };
      surface(p, j === 0 ? 0x292735 : 0x333346, 14, 3, (u, v) => plate(u, v));
      surface(p, j === 2 ? gold : copper, 14, 1, (u, v) => plate(u, 0.92 + 0.08 * v, 0.003));
      surface(p, ink, 14, 1, (u, v) => plate(u, 0.779 + 0.135 * v, 0.002));
      // Nest one embossed feather into each lapped lamina.
      const feather = (u: number, v: number, d = 0) =>
        plate(
          0.453 + 0.109 * v + 0.38 * (u - 0.5) * sin(PI * v),
          0.27 + 0.51 * v - 0.41 * Math.abs(u - 0.5) * sin(PI * v),
          0.004 + 0.01 * sin(PI * u) * sin(PI * v) + d,
        );
      surface(p, j === 2 ? c.shell : 0x746157, 6, 6, (u, v) => feather(u, v));
      surface(p, gold, 1, 6, (u, v) => feather(0.461 + 0.083 * u, v, 0.002));
      surface(p, ink, 14, 1, (u, v) => plate(u, 1, -0.018 * v));
      for (const t of [0, 1]) surface(p, deep, 1, 3, (u, v) => plate(t, v, -0.021 * u));
      if (!j) surface(p, deep, 14, 1, (u, v) => plate(u, 0, -0.059 * v));
      for (const t of [0.13, 0.87]) {
        stud(p, gold, ...plate(t, 0.43, 0.004), 0.013);
        line(
          p,
          c.silk,
          [
            [...plate(t, 0.39, 0.005), 0.008],
            [...plate(t, 0.09, 0.01), 0.008],
            [...plate(t, -0.18, j ? 0.012 : -0.042), 0.007],
          ],
          1,
          5,
        );
      }
    }
  }
  if (!fitted)
    for (let i = 0; i < 2; i++)
      p.drum(i ? ink : copper, 0, -0.469 - 0.029 * i, 0, 0.119, 0.115, 0.032, 12, 0, 0, s * 0.09);
}

export function shin(p: Parts, c: Suit, s: number) {
  if (c.hero || c.fox) anatomy(p, s, c, "calf");
  else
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
  if (c.hero || c.fox) return greave(p, s, c);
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

export function boot(p: Parts, s: number, hero: boolean, armored: boolean, fox = false) {
  if (fox) return foxBoot(p, s);
  if (hero) return tabi(p, s);
  form(
    p,
    ink,
    [
      [-0.118, 0, 0, 0.064],
      [-0.118, 0.101, 0.186, 0.064],
      [-0.098, 0.103, 0.187, 0.064],
      [-0.081, 0.106, 0.191, 0.066],
      [-0.055, 0.098, 0.177, 0.059],
      [-0.018, 0.093, 0.141, 0.022],
      [0.024, 0.082, 0.111, -0.009],
      [0.074, 0.078, 0.078],
      [0.074, 0, 0],
    ],
    20,
  );
  // The toe box shares the elliptical footprint of the outsole. The
  // closure folds back underneath instead of poking through the instep.
  const vamp = (u: number, v: number): P3 => {
    const a = (u - 0.5) * PI;
    const rise = 0.099 - 0.061 * v - 0.042 * v ** 8;
    return [
      s * sin(a) * (0.105 - 0.006 * v),
      -0.08 + cos(a) * rise,
      0.083 + 0.174 * v * cos(a) + 0.033 * sin(a) ** 2,
    ];
  };
  surface(p, copper, 20, 1, (u, v) => [
    0.106 * sin(tau * u),
    -0.102 + 0.007 * v,
    0.065 + 0.19 * cos(tau * u),
  ]);
  if (armored) return;
  surface(p, slate, 16, 7, vamp);
  for (let i = 0; i < 2; i++) {
    const strap = (u: number, v: number, d = 0): P3 => {
      const a = (u - 0.5) * PI;
      const z = 0.065 + 0.054 * i + 0.024 * v + 0.021 * sin(a) * (i ? -1 : 1);
      const radius = 0.113 - 0.005 * i + 0.003 * sin(PI * v) + d;
      return [
        s * radius * sin(a),
        -0.076 + (radius + 0.009 - 0.028 * i) * cos(a),
        z - 0.017 * sin(a) ** 2,
      ];
    };
    surface(p, deep, 12, 3, (u, v) => strap(u, v));
    surface(p, copper, 12, 1, (u, v) => strap(u, 0.17 + 0.21 * v, 0.002));
    for (const t of [0, 1]) surface(p, ink, 12, 1, (u, v) => strap(u, t, -0.018 * v));
    stud(p, gold, ...strap(0.84, 0.58), 0.008, 0.012, 0.012);
  }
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
  if (c.hero || c.fox) return firesteel(p, l, c, length);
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

// A recurved leather fox slipper, with a narrow waist, full ball and
// raised point. The flat outsole rolls on the foot solver's exact pivots.
function foxBoot(p: Parts, s: number) {
  const sole = (u: number, v: number): P3 => {
    const a = tau * u,
      t = cos(a);
    const width =
      0.084 + 0.012 * t + 0.013 * t * t - 0.013 * Math.exp(-((t + 0.21) ** 2) / 0.086);
    return [
      s * (sin(a) * (width + 0.004 * sin(v * PI)) - 0.018 * t),
      -0.118 + 0.032 * v + 0.018 * (1 - t * t) * Math.exp(-((t + 0.29) ** 2) / 0.1),
      0.064 + 0.186 * t,
    ];
  };
  surface(p, ink, 36, 4, sole);
  surface(p, copper, 36, 1, (u, v) => sole(u, 0.56 + v * 0.147));
  surface(p, ink, 36, 2, (u, v) => {
    const [x, y, z] = sole(u, 0);
    return [x * v, y, 0.064 + (z - 0.064) * v];
  });
  // Cross-sections run from the shaped heel past the metatarsals
  // toward the swept tip. The collar narrows to nest in the shin.
  form(
    p,
    0x331e2e,
    [
      [-0.1, 0.082, 0.156, 0.046],
      [-0.085, 0.094, 0.182, 0.058],
      [-0.067, 0.096, 0.184, 0.061],
      [-0.031, 0.089, 0.154, 0.029],
      [0.001, 0.081, 0.123, 0.004],
      [0.038, 0.068, 0.099, -0.008],
      [0.071, 0.065, 0.088, -0.004],
      [0.111, 0.074, 0.081, -0.001],
      [0.121, 0.062, 0.065],
    ],
    24,
  );
  const vamp = (u: number, v: number, d = 0): P3 => {
    const a = (u - 0.5) * PI;
    const r = 0.091 + 0.014 * sin(v * PI) - 0.086 * v ** 3 + d;
    return [
      s * (r * sin(a) - 0.023 * v),
      -0.086 + (0.127 - 0.094 * v + 0.018 * v ** 7 + d) * cos(a) + 0.043 * v ** 6,
      0.083 + 0.19 * v - 0.046 * (1 - v) * sin(a) ** 2,
    ];
  };
  surface(p, 0x70233e, 24, 12, (u, v) => vamp(u, v));
  for (const t of [0, 1])
    surface(p, 0x45172e, 3, 12, (u, v) => {
      const [x, y, z] = vamp(t, v);
      return [x * (1 - u), y - 0.007 * sin(u * PI), z];
    });
  surface(p, 0x45172e, 24, 1, (u, v) => {
    const [x, y, z] = vamp(u, 1);
    return [x * (1 - v) - 0.023 * v, y - v * 0.008, z];
  });
  for (const j of sides) {
    const flame = (u: number, v: number, depth = 0) => {
      const center = 0.5 + j * (0.077 + 0.326 * v ** 1.2);
      return vamp(
        center + 0.176 * (u - 0.5) * sin(PI * v),
        0.988 - 0.899 * v,
        0.003 + 0.008 * sin(PI * u) * sin(PI * v) + depth,
      );
    };
    surface(p, 0xc49677, 6, 11, (u, v) => flame(u, v));
    surface(p, gold, 1, 11, (u, v) => flame(0.438 + u * 0.125, v, 0.002));
  }
  const backing = (u: number, v: number, d = 0): P3 => {
    const a = (u - 0.5) * 3.82;
    const r = 0.09 - 0.025 * v + 0.009 * sin(v * PI) + d;
    return [
      s * r * sin(a),
      -0.075 + 0.156 * v + 0.04 * v * cos(a),
      -0.024 - (r + 0.018) * cos(a),
    ];
  };
  surface(p, 0x58253c, 20, 8, (u, v) => backing(u, v));
  surface(p, copper, 20, 2, (u, v) => backing(u, 0.864 + 0.102 * v, 0.004));
  // Slope the top seam into the ankle so the heel counter remains
  // padded when the heel lifts and exposes its inside.
  surface(p, 0x351a2a, 20, 4, (u, v) => {
    const [x, y, z] = backing(u, 1, -0.032 * v);
    return [x, y + 0.006 * sin(PI * v) - 0.015 * v, z + 0.025 * v];
  });
  for (const side of sides) {
    line(
      p,
      0x8d3149,
      [
        [0.071, 0.051, -0.072, 0.009],
        [0.088, 0.023, -0.008, 0.012],
        [0.075, 0.012, 0.066, 0.012],
        [0.009, 0.039, 0.111, 0.013],
        [-0.054, -0.003, 0.129, 0.01],
        [-0.086, -0.057, 0.15, 0.005],
      ],
      s * side,
      7,
      3,
    );
  }
  stud(p, gold, 0, 0.041, 0.112, 0.016, 0.012, 0.018);
}

// Split-toed war tabi. The asymmetric sole rises gently at the toe.
function tabi(p: Parts, s: number) {
  const sole = (u: number, v: number): P3 => {
    const a = tau * u,
      z = cos(a);
    const r = 0.095 + 0.011 * sin(v * PI) + 0.006 * z;
    return [
      s * (r * sin(a) - 0.013 * z),
      -0.118 + 0.045 * v + 0.012 * Math.max(0, z) ** 14,
      0.072 + 0.194 * z,
    ];
  };
  surface(p, ink, 24, 4, sole);
  surface(p, copper, 24, 1, (u, v) => sole(u, 0.42 + v * 0.09));
  surface(p, ink, 24, 1, (u, v) => {
    const [x, y, z] = sole(u, 0);
    return [x * v, y, (z - 0.075) * v + 0.075];
  });
  for (const j of sides) {
    const d = j > 0 ? 0.063 : 0.043,
      x = j > 0 ? 0.029 : -0.075;
    form(
      p,
      j === 1 ? 0x303041 : 0x272432,
      [
        [-0.081, d * 0.92, 0.094, 0.162, s * x],
        [-0.055, d, 0.098, 0.166, s * x],
        [-0.031, d * 0.95, 0.089, 0.161, s * x],
        [-0.014, d * 0.81, 0.072, 0.131, s * x],
        [0.008, d * 0.4, 0.027, 0.119, s * x],
      ],
      14,
    );
  }
  form(
    p,
    deep,
    [
      [-0.088, 0.098, 0.142, 0.04],
      [-0.057, 0.098, 0.151, 0.044],
      [-0.019, 0.094, 0.141, 0.025],
      [0.011, 0.083, 0.129, 0.008],
      [0.041, 0.083, 0.097, -0.006],
      [0.099, 0.074, 0.074],
    ],
    18,
  );
  for (let j = 0; j < 3; j++) {
    const toe = (u: number, v: number): P3 => {
      const a = (u - 0.5) * 2.75;
      return [
        (0.1 - 0.008 * j + 0.003 * sin(PI * v)) * sin(a) * s,
        -0.052 + 0.048 * cos(a) + 0.017 * j + 0.019 * sin(PI * v),
        0.185 - j * 0.037 - 0.047 * v - 0.022 * sin(a) ** 2,
      ];
    };
    surface(p, j % 2 ? slate : ink, 12, 4, toe);
    surface(p, gold, 12, 1, (u, v) => toe(u, 0.11 * v));
  }
  for (const j of sides)
    line(
      p,
      0x753629,
      [
        [0.047, -0.056, -0.068, 0.011],
        [0.087, -0.009, -0.016, 0.012],
        [0.056, 0.024, 0.057, 0.012],
        [-0.018, 0.024, 0.101, 0.011],
        [-0.069, -0.026, 0.087, 0.01],
      ],
      s * j,
      6,
    );
  stud(p, gold, 0, 0.025, 0.101, 0.015, 0.013, 0.013);
}

// The knee floats inside a swept vamplate, with a point below the patella
// and a raised ridge that transitions to the tibia down the front.
function greave(p: Parts, s: number, c: Suit) {
  const wrap = (a: number, v: number, d = 0): P3 => {
    const back = Math.max(0, -cos(a) - 0.34);
    const r = 0.089 + 0.024 * sin(PI * (v + 0.136)) - 0.023 * back + d;
    return [
      s * (r * sin(a) + 0.011 * sin(v * PI)),
      0.002 - 0.431 * v + 0.027 * sin(2 * a) * (1 - v),
      (0.035 + r - 0.017 * back) * cos(a) - 0.009 - 0.015 * v,
    ];
  };
  surface(p, deep, 18, 5, (u, v) => wrap((u - 0.5) * tau, v, -0.007));
  const plate = (u: number, v: number, d = 0): P3 => {
    const a = (u - 0.5) * 4.19;
    const r = 0.09 + 0.024 * sin(PI * (v + 0.136)) + 0.004 * cos(5 * a) * sin(PI * v) + d;
    return [
      s * (r * sin(a) + 0.011 * sin(v * PI)),
      0.002 - 0.431 * v + 0.027 * sin(2 * a) * (1 - v),
      (0.035 + r) * cos(a) - 0.009 - 0.015 * v,
    ];
  };
  surface(p, c.fox ? 0x482338 : 0x2f3748, 24, 10, (u, v) => plate(u, v));
  surface(p, c.shell, 14, 8, (u, v) => plate(0.28 + 0.44 * u, v, 0.006), !c.fox);
  // Fold the steel lip into a russet leather well at either end.
  for (const t of [0, 1])
    surface(p, 0x402232, 24, 4, (u, v) =>
      plate(u, t + (t ? 1 : -1) * 0.026 * sin(PI * v), 0.004 - 0.044 * v),
    );
  for (const j of sides) {
    surface(p, copper, 1, 10, (u, v) => plate(0.5 + j * (0.213 + 0.02 * u), v, 0.008));
    surface(p, copper, 1, 10, (u, v) => plate(0.5 + j * (0.474 + 0.026 * u), v, 0.002));
  }
  for (let i = 0; i < 2; i++) {
    const v0 = i === 0 ? 0.35 : 0.724;
    const strap = (u: number, v: number): P3 => {
      const a = (u - 0.5) * tau;
      return wrap(a, v0 + 0.067 * v - 0.06 * sin(a) * (i ? -1 : 1), 0.008 + 0.004 * sin(v * PI));
    };
    surface(p, 0x512426, 22, 3, strap);
    surface(p, copper, 22, 1, (u, v) => strap(u, 0.78 + 0.14 * v));
    stud(p, gold, ...strap(0.73, 0.47), 0.014, 0.022, 0.021);
  }
  // Recess the ankle into a flared collar. Two laced half-lames cover
  // the Achilles with an opening for full plantar flexion at toe-off.
  const heel = (u: number, v: number, d = 0): P3 => {
    const a = (u - 0.5) * tau;
    const r = 0.075 + 0.01 * sin(v * PI) + 0.008 * v * v + d;
    return [
      s * r * sin(a),
      -0.388 - 0.109 * v - 0.017 * sin(2 * a) * v,
      (r + 0.018) * cos(a) - 0.01,
    ];
  };
  surface(p, deep, 24, 6, (u, v) => heel(u, v));
  for (const j of [0, 1]) {
    const lame = (u: number, v: number, d = 0) =>
      heel(
        u,
        0.14 + 0.325 * j + 0.322 * v + 0.064 * cos(tau * u),
        0.005 + 0.005 * sin(v * PI) + d,
      );
    surface(p, j === 1 ? 0x2f1c26 : c.fox ? 0x652237 : slate, 24, 4, (u, v) => lame(u, v));
    surface(p, j === 1 ? copper : ink, 24, 1, (u, v) => lame(u, 0.744 + 0.126 * v, 0.002));
  }
  // Starting at the flexible backing, the entire knee assembly slides
  // toward the thigh as the joint bends.
  const first = p.pieces.length;
  const cup = (u: number, v: number, d = 0): P3 => {
    const a = (u - 0.5) * 4.38,
      taper = 0.117 + 0.013 * sin(PI * v) - 0.044 * v ** 4 + d;
    return [
      s * taper * sin(a),
      0.103 -
        0.193 * v -
        0.064 * cos(a) * v -
        0.046 * sin(a) ** 2 * (1 - v) +
        (c.fox ? 0.018 : 0.006) * cos(3 * a) * (1 - v) ** 2,
      0.032 + taper * cos(a) - 0.019 * (1 - v) ** 3 + 0.027 * v,
    ];
  };
  surface(p, 0x35212a, 26, 7, (u, v) => cup(u, 1.04 * v - 0.062, -0.008));
  surface(p, c.fox ? 0x8a2844 : c.shell, 26, 11, (u, v) => cup(u, v));
  // A lower lip and an inward roll keep the cup closed as the knee folds.
  for (const t of [0, 1])
    surface(p, t ? deep : copper, 26, 4, (u, v) =>
      cup(u, t + (t ? 1 : -1) * 0.021 * sin(PI * v), -0.048 * v),
    );
  for (const edge of [0, 1]) {
    surface(p, ink, 2, 8, (u, v) => cup(edge, v, -0.037 * u));
    const [x, y, z] = cup(edge ? 0.847 : 0.153, 0.391);
    stud(p, 0x4b2933, x, y, z, 0.015, 0.039, 0.037);
    stud(p, copper, x + s * (edge ? 1 : -1) * 0.011, y, z, 0.014, 0.025, 0.025);
    stud(p, gold, x + s * (edge ? 1 : -1) * 0.021, y, z, 0.008, 0.011, 0.011);
  }
  for (const i of [0, 1]) {
    const wing = (u: number, v: number, d = 0) =>
      cup(
        0.5 + (2 * i - 1) * (0.235 * v + 0.087 * (u - 0.5) * sin(PI * v)),
        0.39 - 0.244 * v + 0.064 * sin(PI * v),
        0.007 + 0.006 * sin(PI * u) * sin(PI * v) + d,
      );
    surface(p, c.fox ? gold : slate, 4, 8, (u, v) => wing(u, v));
    surface(p, gold, 1, 8, (u, v) => wing(0.414 + 0.172 * u, v, 0.003));
  }
  for (let j = 0; j < 2; j++) {
    surface(p, j === 1 ? ink : c.fox ? 0x532338 : slate, 26, 2, (u, v) =>
      cup(u, 0.489 + 0.128 * j + 0.118 * v + 0.135 * cos(u * tau), 0.008 + 0.006 * sin(PI * v)),
    );
  }
  for (const v0 of [0, 0.946])
    surface(p, v0 ? copper : gold, 26, 1, (u, v) => cup(u, v0 + v * 0.054, 0.004));
  surface(p, copper, 4, 14, (u, v) =>
    cup(0.5 + 0.032 * (u - 0.5) * sin(PI * v), v, 0.004 + 0.014 * sin(PI * v) * sin(PI * u)),
  );
  for (let i = first; i < p.pieces.length; i++) p.pieces[i].userData.poleyn = true;
}

function firesteel(p: Parts, l: Parts, c: Suit, length: number) {
  // Thin coloured cords cross a pebbled grip, leaving diamond windows.
  p.drum(0xafa48a, 0, 0, 0, 0.035, 0.035, 0.62, 12, PI / 2);
  for (let j = 0; j < 9; j++)
    for (const s of sides) {
      surface(p, s > 0 ? 0x322338 : ink, 14, 2, (u, v) => {
        const a = tau * u;
        const r = 0.037 + 0.003 * sin(v * PI) + s * 0.002 * sin(2 * a);
        return [r * sin(a), r * cos(a), -0.283 + 0.064 * j + 0.024 * v + s * 0.026 * sin(a * 2)];
      });
    }
  for (const z of [-0.295, 0.265, 0.317]) p.drum(gold, 0, 0, z, 0.044, 0.047, 0.029, 14, PI / 2);
  // The pierced tsuba has a rolled rim and six comma-shaped petals.
  for (let j = 0; j < 6; j++) {
    const blade = (u: number, v: number): P3 => {
      const a = ((j + v * 0.74) * PI) / 3 + 0.29 * u;
      const d = 0.037 + 0.079 * v - 0.054 * u * sin(PI * v);
      return [d * sin(a), d * cos(a), 0.297 + 0.018 * sin(u * PI) + 0.004 * cos(v * PI)];
    };
    surface(p, j % 2 ? copper : gold, 4, 5, blade);
    surface(p, gold, 1, 6, (u, v) => blade(u * 0.12, v));
  }
  loop(p, gold, 0, 0, 0.297, 0.113, 0.009);
  loop(p, ink, 0, 0, 0.297, 0.098, 0.005);
  p.drum(gold, 0, 0, 0.368, 0.058, 0.064, 0.096, 12, PI / 2);
  for (let i = 0; i < 3; i++)
    p.drum(i === 1 ? deep : copper, 0, 0, 0.337 + 0.019 * i, 0.064, 0.063, 0.009, 12, PI / 2);
  // Shared section profile for both faces. The fuller sinks below the spine,
  // and the temper line undulates along the cutting edge, into the kissaki.
  for (const side of sides) {
    const steel = (u: number, v: number, depth: number): P3 => {
      const tip = Math.min(1, (1 - u) * 9.5);
      const span = 1 - 0.272 * u;
      const y =
        0.12 * u * u + (0.056 - 0.125 * v) * tip ** 0.78 * span + 0.052 * (1 - tip) * tip ** 0.45;
      return [side * depth * tip, y, 0.36 + length * u];
    };
    const strip = (part: Parts, color: number, a: number, b: number, x: number, y: number) =>
      surface(part, color, 28, 1, (u, v) => steel(u, a + v * (b - a), x + (y - x) * v));
    strip(p, 0xc7d0db, 0, 0.068, 0, 0.013);
    strip(p, 0x37354c, 0.068, 0.17, 0.013, 0.016);
    strip(p, 0x7f8caa, 0.17, 0.202, 0.016, 0.009);
    strip(p, 0x2b3143, 0.202, 0.253, 0.009, 0.014);
    strip(p, 0xe7edfb, 0.253, 0.335, 0.014, 0.023);
    strip(p, 0x9aaecb, 0.335, 0.598, 0.023, 0.014);
    const hamon = (u: number) =>
      0.718 + 0.045 * sin(89 * u) + 0.038 * cos(31 * u) + 0.018 * cos(125 * u);
    surface(p, 0xe6f6ff, 84, 1, (u, v) =>
      steel(u, 0.598 + (hamon(u) - 0.598) * v, 0.014 - 0.003 * v),
    );
    surface(l, c.trim, 84, 1, (u, v) =>
      steel(u, hamon(u) + (0.91 - hamon(u)) * v, 0.011 - 0.008 * v),
    );
    strip(l, bone, 0.909, 1, 0.003, 0);
  }
}

// A smaller saddle under the full feather cape leaves room to fold
// the unarmed elbow. The leading arm gets deeper sweeps and a sun boss.
function shoulderWing(p: Parts, s: number, c: Suit) {
  const scale = s < 0 ? 1 : 0.88;
  const cap = (u: number, v: number, d = 0): P3 => {
    const angle = (u - 0.5) * 4.75,
      r = (0.17 + d) * sin(0.5 * PI * v) * scale;
    return [
      s * (0.012 + r * cos(angle)),
      0.167 - 0.093 * v * v - 0.041 * sin(angle) ** 2 * v,
      1.18 * r * sin(angle),
    ];
  };
  surface(p, s === 1 ? slate : c.shell, 20, 6, (u, v) => cap(u, v));
  for (let i = 0; i < (s < 0 ? 4 : 2); i++) {
    const plate = (u: number, v: number, d = 0): P3 => {
      const angle = (u - 0.5) * 4.06;
      const r = (0.169 + 0.009 * i + 0.023 * sin(1.92 * v) + d) * scale;
      const line =
        0.096 - 0.069 * i - 0.091 * v - 0.047 * sin(angle) ** 2 + 0.011 * cos(angle * 3);
      const tip = (1 - u) ** 2 * (0.014 * i - 0.01);
      return [
        s * (0.016 + r * cos(angle)),
        line + tip,
        1.109 * r * sin(angle) - tip - 0.006 * i * v,
      ];
    };
    surface(p, i === 0 ? c.shell : i === 3 ? deep : slate, 22, 4, (u, v) => plate(u, v), i === 0);
    surface(p, ink, 22, 1, (u, v) => plate(u, 0.757 + 0.236 * v, 0.004));
    surface(p, gold, 22, 1, (u, v) => plate(u, 0.868 + 0.082 * v, 0.007));
    surface(p, copper, 22, 1, (u, v) => plate(u, 1, -0.014 * v));
    // Return each plate into the leather lining, so the inside remains
    // solid when an overhead cut exposes the underside of the pauldron.
    surface(p, ink, 16, 1, (u, v) => {
      const [x, y, z] = plate(u, 1 - v * 0.28, -0.014 - v * 0.067);
      return [x, y - 0.012 * v, z * (1 - 0.27 * v)];
    });
    for (const edge of [0, 1])
      surface(p, copper, 1, 4, (u, v) => {
        const [x, y, z] = plate(edge, v, -0.052 * u);
        return [x, y, z * (1 - 0.24 * u)];
      });
    for (const t of [0.21, 0.74, 0.87]) {
      const [x, y, z] = plate(t, 0.39, 0.006);
      stud(p, gold, x, y, z, 0.014);
      surface(p, c.silk, 3, 4, (u, v) =>
        plate(t + 0.015 * (u - 0.5) + 0.023 * v, 0.11 + 0.59 * v, 0.007 + 0.011 * sin(u * PI)),
      );
    }
  }
  // The two load-bearing underside straps bridge the flared lower edges
  // to the soft sleeve even when the arm reaches across the chest.
  for (const t of [-1, 1]) {
    surface(p, 0x533333, 3, 6, (u, v) => [
      s * (0.026 + 0.046 * u + 0.019 * sin(PI * v)),
      -0.037 - 0.146 * v,
      t * (0.121 + 0.093 * sin(v * 2.27) - 0.028 * u),
    ]);
  }
  if (s === 1) return;
  // Raised champagne-gold vanes sweep back over the lamellar plates.
  for (let i = 0; i < 5; i++) {
    const vane = (u: number, v: number, d = 0): P3 => {
      const start = 0.024 + 0.043 * i;
      const z = 0.032 - 0.259 * v + 0.042 * i * v - 0.017 * i - 0.046 * sin(PI * v);
      const r = 0.206 + 0.006 * i + 0.018 * sin(PI * v) + d;
      const w = 0.081 * (u - 0.5) * sin(PI * v) ** 0.71;
      return [
        s * (r - 0.117 * v ** 3 + 0.012 * sin(PI * u)),
        0.072 - start - 0.104 * v + 0.13 * v * v + w,
        z + 0.017 * w,
      ];
    };
    surface(p, i === 4 ? gold : c.shell, 5, 8, (u, v) => vane(u, v));
    surface(p, gold, 1, 8, (u, v) => vane(0.43 + 0.096 * u, v, 0.002));
  }
  loop(p, gold, -0.221, -0.029, 0.045, 0.071, 0.008, 0, PI / 2);
  p.drum(ink, -0.213, -0.029, 0.045, 0.068, 0.068, 0.022, 15, 0, 0, PI / 2);
  stud(p, c.silk, -0.236, -0.029, 0.045, 0.018, 0.056, 0.056);
  line(
    p,
    gold,
    [
      [0.232, -0.02, 0.012, 0.006],
      [0.249, 0.001, 0.048, 0.009],
      [0.25, -0.032, 0.063, 0.01],
      [0.251, -0.05, 0.045, 0.007],
      [0.255, -0.029, 0.029, 0.001],
    ],
    s,
    5,
    3,
  );
}

function kote(p: Parts, s: number, c: Suit) {
  const cuff = (u: number, v: number, d = 0): P3 => {
    const a = (u - 0.5) * tau,
      r = 0.109 - 0.033 * v + 0.012 * sin(1.1 * PI * v) + d;
    const bias = (0.025 * sin(a) - 0.014 * cos(2 * a)) * (1 - v);
    return [
      s * (r * cos(a) + 0.006 * sin(PI * v)),
      -0.093 - 0.231 * v - bias,
      (0.01 + r) * sin(a) - 0.008,
    ];
  };
  surface(p, slate, 28, 7, (u, v) => cuff(u, v));
  for (const t of [0, 1]) {
    surface(p, deep, 28, 4, (u, v) =>
      cuff(u, t + (t ? 1 : -1) * 0.046 * sin(PI * v), 0.005 - 0.039 * v + 0.005 * sin(PI * v)),
    );
    surface(p, 0x763739, 28, 2, (u, v) =>
      cuff(u, t ? 1 - 0.045 * v : 0.045 * v, 0.005 + 0.003 * sin(PI * v)),
    );
  }
  for (let j = 0; j < 3; j++) {
    const edge = (u: number, v: number, d = 0): P3 =>
      cuff(
        0.121 + 0.758 * u,
        0.023 + 0.258 * j + 0.296 * v + 0.084 * sin(PI * u),
        0.004 + 0.004 * sin(PI * v) + d,
      );
    surface(p, j === 2 ? deep : c.shell, 14, 4, (u, v) => edge(u, v), true);
    surface(p, j === 2 ? gold : copper, 14, 1, (u, v) => edge(u, 0.91 + 0.09 * v, 0.002));
  }
  surface(p, gold, 1, 8, (u, v) => cuff(0.617 + 0.019 * u, 0.021 + 0.922 * v, 0.011));
  for (let j = 0; j < 3; j++) {
    const strip = (u: number, v: number): P3 =>
      cuff(u, 0.38 + 0.139 * j + 0.044 * v + 0.071 * sin(tau * u), 0.013 + 0.002 * sin(PI * v));
    surface(p, j % 2 ? ink : c.silk, 18, 3, strip);
    stud(p, gold, ...strip(0.57, 0.47), 0.008, 0.008, 0.008);
  }
  for (let j = 0; j < 2; j++)
    surface(p, j ? gold : ink, 20, 2, (u, v) =>
      cuff(u, 0.852 + 0.071 * j + 0.068 * v, 0.004 + 0.004 * sin(PI * v)),
    );
}
