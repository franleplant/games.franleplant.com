import * as T from "three";
import { line, sides, surface, tau, type P3, type Point } from "./forge.ts";
import type { Parts } from "./models.ts";

const { sin, cos, PI, abs } = Math;
const ink = 0x070f1d,
  deep = 0x103140,
  jade = 0x1c7970,
  sea = 0x136064,
  gilt = 0xecac52,
  cream = 0xf5dbaf;
const saturate = (v: number) => Math.max(0, Math.min(v, 1));

// Paint into the surface vertices during assembly. The finished plates,
// antlers and inlay all use the same material and draw as one skull.
function paint(p: Parts, brush: (color: T.Color, u: number, v: number) => void) {
  const { uv, color } = p.pieces.at(-1)!.attributes;
  const c = new T.Color();
  for (let i = 0; i < color.count; i++) {
    c.fromBufferAttribute(color, i);
    brush(c, uv.getX(i), uv.getY(i));
    color.setXYZ(i, c.r, c.g, c.b);
  }
}

// The skull and the shields on its surface share one contour. The
// depression behind the bridge leaves room for the orbit and tear duct.
const skull = [
  // Depth, vault, palate, half-width
  [-1.43, 0.15, 0.15, 0],
  [-1.13, 0.81, -0.49, 0.69],
  [-0.58, 1.05, -0.59, 1.04],
  [-0.07, 1.02, -0.53, 1.14],
  [0.32, 0.91, -0.48, 1.12],
  [0.64, 0.71, -0.4, 1.01],
  [0.86, 0.55, -0.35, 0.78],
  [1.04, 0.39, -0.32, 0.53],
  [1.26, 0.24, -0.3, 0.46],
  [1.53, 0.19, -0.32, 0.52],
  [1.71, 0.15, -0.36, 0.51],
  [1.84, 0.04, -0.36, 0.36],
  [1.9, -0.22, -0.22, 0],
];
function contour(row: number, angle: number, raise = 0): P3 {
  row = Math.max(0, Math.min(skull.length - 1.001, row));
  const i = Math.floor(row),
    w = row - i,
    a = skull[Math.max(i - 1, 0)],
    b = skull[i],
    c = skull[i + 1],
    d = skull[Math.min(i + 2, skull.length - 1)];
  function at(j: number) {
    const m = (c[j] - a[j]) * 0.5,
      n = (d[j] - b[j]) * 0.5;
    return (
      (1 - w) * b[j] +
      w * c[j] +
      w * (1 - w) * ((1 - w) * m - w * n + (2 * w - 1) * (c[j] - b[j]))
    );
  }
  const y = cos(angle),
    x = sin(angle),
    top = at(1),
    base = at(2);
  return [x * (at(3) + raise), 0.5 * (base + top) + y * ((top - base) * 0.5 + raise), at(0)];
}

function cuirass(p: Parts, lit: Parts) {
  surface(p, deep, 32, 36, (u, v) => contour(v * 12, u * tau));
  paint(p, (c, u, v) =>
    c.multiplyScalar(0.25 + 0.65 * saturate(0.8 + cos(u * tau)) + 0.15 * cos(8 * v)),
  );
  // The keel of each shield rises towards its free edge. Set back the
  // shoulders so that adjacent rows interlock, as on the tail.
  for (let row = 0; row < 8; row++) {
    const count = row < 2 ? 2 : row < 4 ? 3 : 4;
    for (let k = -count; k <= count; k++) {
      const step = 0.34,
        center = k * step,
        z = 9.64 - row * 0.94 - abs(k) * 0.44;
      surface(p, k === 0 ? 0x288475 : (row + k) % 2 ? sea : 0x18515b, 8, 6, (u, v) => {
        const a = 2 * u - 1,
          edge = abs(a),
          ridge = (1 - edge) ** 3;
        const t = z + 0.41 * edge - (1.48 - 0.24 * edge * edge) * v;
        const h = (0.018 + 0.034 * ridge + 0.069 * sin(v * 2.34)) * (1 - 0.72 * edge ** 3);
        return contour(t, center + step * (a * 0.539 + Math.sign(k) * 0.32 * (v - 0.5)), h);
      });
      paint(p, (c, u, v) => {
        if (v > 0.99 || u === 0 || u === 1) c.setHex(k === 0 ? 0xc58537 : 0x08262e);
        else c.multiplyScalar(0.47 + 0.87 * v + 0.23 * cos(4 * PI * u));
      });
    }
  }
  // A split crown frames a long turquoise lightning cut.
  for (const s of sides) {
    line(
      p,
      gilt,
      [
        [0.012, 0.365, 1.302, 0.022],
        [0.113, 0.638, 0.923, 0.044],
        [0.252, 0.947, 0.53, 0.063],
        [0.201, 1.18, -0.098, 0.068],
        [0.013, 1.26, -0.682, 0],
      ],
      s,
      8,
      4,
    );
    line(
      p,
      deep,
      [
        [0.023, 0.476, 1.161, 0.046],
        [0.14, 0.768, 0.798, 0.128],
        [0.156, 1.04, 0.379, 0.155],
        [0.07, 1.192, -0.332, 0.097],
        [0, 1.39, -1.18, 0],
      ],
      s,
      8,
      3,
    );
  }
  line(
    lit,
    0x71fbfa,
    [
      [0, 0.442, 1.249, 0],
      [0, 0.76, 0.854, 0.051, 0.042],
      [0, 0.925, 0.68, 0.116, 0.064],
      [0, 1.048, 0.464, 0.048, 0.042],
      [0, 1.255, -0.24, 0.024],
      [0, 1.37, -1.09, 0],
    ],
    1,
    6,
    3,
  );
}

// Parallel-transported flutes twist along the taper of each tine. The
// lacquer gives way to pale polished horn along the raised ridges.
function tine(p: Parts, s: number, path: Point[], main = false) {
  const spline = new T.CatmullRomCurve3(path.map(([x, y, z]) => new T.Vector3(s * x, y, z)));
  const across = new T.Vector3(1, 0, 0),
    n = main ? 6 : 3,
    steps = n * (path.length - 1);
  const rings = Array.from({ length: steps + 1 }, (_, j) => {
    const d = spline.getTangent(j / steps),
      i = Math.min(path.length - 2, Math.floor(j / n)),
      t = j / n - i;
    across.addScaledVector(d, -d.dot(across)).normalize();
    const r = path[i][3] * (1 - t) + path[i + 1][3] * t;
    return {
      center: spline.getPoint(j / steps),
      a: across.clone().multiplyScalar(r),
      b: d.cross(across).multiplyScalar(r),
    };
  });
  const grooves = main ? 6 : 4;
  surface(p, gilt, grooves * 3, steps, (u, v, _i, j) => {
    const { center, a, b } = rings[j],
      t = tau * u + 0.54 * sin(3 * v) + v;
    const r = 1 + 0.074 * cos(grooves * tau * u) + 0.032 * cos(v * tau * 12) * (1 - v);
    return center
      .clone()
      .addScaledVector(a, cos(t) * r)
      .addScaledVector(b, sin(t) * r * 0.94)
      .toArray();
  });
  const tip = new T.Color(cream),
    bronze = new T.Color(0x91501d);
  paint(p, (c, u, v) => {
    c.lerp(bronze, saturate(1 - 2.2 * v)).lerp(tip, saturate(2.6 * v - 1.33));
    c.multiplyScalar(0.84 + 0.22 * cos(grooves * tau * u) + 0.082 * cos(v * tau * 18));
  });
}

function antlers(p: Parts, s: number) {
  tine(
    p,
    s,
    [
      [0.61, 0.49, -0.24, 0.303],
      [0.89, 0.98, -0.52, 0.254],
      [1.23, 1.26, -0.83, 0.197],
      [1.28, 1.75, -1.04, 0.17],
      [1.53, 2.11, -1.33, 0.115],
      [1.99, 2.3, -1.71, 0.076],
      [2.24, 2.69, -1.95, 0],
    ],
    true,
  );
  tine(p, s, [
    [1.213, 1.403, -0.867, 0.161],
    [1.718, 1.63, -1.14, 0.113],
    [1.98, 2.038, -1.23, 0.072],
    [2.42, 2.25, -1.59, 0],
  ]);
  tine(p, s, [
    [0.907, 1.033, -0.615, 0.178],
    [0.826, 1.498, -0.67, 0.132],
    [0.988, 1.925, -0.856, 0.067],
    [0.923, 2.286, -0.932, 0],
  ]);
  tine(p, s, [
    [1.59, 2.13, -1.35, 0.08],
    [1.69, 2.445, -1.53, 0.062],
    [1.89, 2.707, -1.655, 0],
  ]);
  for (let i = 0; i < 3; i++)
    line(
      p,
      i === 2 ? gilt : sea,
      [
        [0.534 + i * 0.12, 0.47 + i * 0.174, -0.207 - i * 0.108, 0.31 - 0.027 * i],
        [0.745 + i * 0.123, 0.82 + i * 0.164, -0.3 - i * 0.118, 0.283 - 0.029 * i],
        [0.887 + i * 0.132, 0.989 + i * 0.154, -0.388 - i * 0.136, 0.123 - 0.016 * i],
      ],
      s,
      12,
    );
}

// All four edges of the opening follow the same orbital curve, so the
// dark recess and the wet lower lid continue around the side of the head.
function orbit(p: Parts, lit: Parts, brow: Parts, s: number) {
  function socket(u: number, v: number, lift: number): P3 {
    const h = sin(u * PI) ** 0.75,
      x = 0.335 + 0.876 * u;
    return [
      s * x,
      0.108 + 0.407 * u * u + 0.083 * u + 0.144 * h * v,
      1.058 + 0.069 * h - 0.578 * u ** 2.8 + lift - 0.046 * h * v * v,
    ];
  }
  surface(p, ink, 18, 8, (u, v) => socket(u, 3.85 * v - 1.925, -0.019));
  surface(lit, 0xff0000, 20, 10, (u, v) => socket(u, v * 2 - 1, 0.018));
  for (const k of sides) {
    const part = k > 0 ? brow : p;
    const rim: Point[] = [];
    for (let j = 0; j < 8; j++) {
      const u = j / 7,
        pos = socket(u, k * 1.02, 0.052);
      rim.push([...pos, 0.006 + 0.033 * sin(u * PI)]);
    }
    line(part, ink, rim, 1, 7, 2);
  }
  // The brow muscle rolls down with the lids, while its outer rakes
  // sweep back into the horn roots.
  line(
    brow,
    deep,
    [
      [0.191, 0.27, 0.969, 0.16],
      [0.435, 0.351, 1.022, 0.185],
      [0.796, 0.524, 0.886, 0.222],
      [1.077, 0.721, 0.465, 0.209],
      [1.288, 0.901, 0.118, 0.14],
      [1.629, 1.179, -0.502, 0],
    ],
    s,
    12,
    4,
  );
  line(
    brow,
    cream,
    [
      [0.274, 0.191, 1.175, 0.036],
      [0.482, 0.328, 1.18, 0.082],
      [0.738, 0.43, 1.186, 0.099],
      [1.064, 0.613, 0.943, 0.111],
      [1.355, 0.707, 0.45, 0.079],
      [1.614, 0.926, -0.05, 0],
    ],
    s,
    11,
    3,
  );
  for (let i = 0; i < 3; i++) {
    const y = i * 0.103,
      x = i * 0.141;
    line(
      brow,
      i === 1 ? gilt : 0xc6ad78,
      [
        [0.334 + x, 0.279 + y, 1.129 - 0.026 * i, 0.02],
        [0.573 + x, 0.441 + y, 1.174 - 0.093 * i, 0.06],
        [0.923 + x, 0.59 + y, 1.047 - 0.161 * i, 0.049],
        [1.267 + x, 0.649 + y, 0.594 - 0.143 * i, 0.041],
        [1.536 + x, 0.834 + y, 0.314 - 0.201 * i, 0],
      ],
      s,
      7,
      3,
    );
  }
  line(
    p,
    jade,
    [
      [0.311, 0.04, 1.04, 0.114],
      [0.614, -0.015, 1.023, 0.147],
      [1.001, 0.116, 0.811, 0.152],
      [1.329, 0.32, 0.375, 0.114],
      [1.677, 0.66, -0.233, 0],
    ],
    s,
    10,
    3,
  );
  line(
    p,
    gilt,
    [
      [0.374, 0.011, 1.103, 0.022],
      [0.668, 0.023, 1.137, 0.044],
      [0.94, 0.152, 0.996, 0.04],
      [1.224, 0.35, 0.649, 0.026],
      [1.483, 0.605, 0.28, 0],
    ],
    s,
    8,
    3,
  );
  for (let k = 0; k < 4; k++) {
    const dy = 0.155 * k,
      z = 0.116 * k;
    line(
      p,
      k % 2 ? sea : deep,
      [
        [0.417, -0.075 - dy * 0.48, 1.013 - z * 0.18, 0.132],
        [0.815, 0.027 - dy, 0.879 - z * 0.24, 0.151],
        [1.119, 0.126 - dy, 0.59, 0.183],
        [1.464, 0.301 - dy, 0.167, 0.125],
        [1.866 - 0.061 * k, 0.569 - 1.29 * dy, -0.319 + z, 0],
      ],
      s,
      10,
      3,
    );
    line(
      p,
      k % 2 ? 0x75bca7 : gilt,
      [
        [0.589, -0.091 - dy * 0.54, 1.062 - z * 0.19, 0],
        [0.896, 0.047 - dy, 0.946 - z * 0.17, 0.041],
        [1.299, 0.16 - dy, 0.64, 0.034],
        [1.689, 0.413 - 1.29 * dy, 0.082 + z * 0.37, 0],
      ],
      s,
      6,
      3,
    );
  }
}

function muzzle(p: Parts, lip: Parts, s: number) {
  // A rolled nostril with a recessed inner wall, cut diagonally through
  // the snout. The alar folds and whisker pad flare in the snarl.
  const rings = [
    [0, 0],
    [1.13, -0.116],
    [1.12, -0.011],
    [0.85, 0.024],
    [0.616, 0.06],
    [0.52, 0.048],
    [0.419, 0.042],
    [0, 0.045],
  ];
  surface(lip, 0x285b59, 20, rings.length - 1, (u, _v, _i, j) => {
    const [r, h] = rings[j],
      a = tau * u,
      x = cos(a) * 0.203 * r,
      y = sin(a) * 0.11 * r * (1 + 0.4 * cos(a));
    return [
      s * (0.261 + x * 0.84 - y * 0.49 + h * 0.31),
      0.014 + x * 0.504 + y * 0.91 + h * 0.42,
      1.848 + h - 0.344 * x - 0.285 * y,
    ];
  });
  paint(lip, (c, u, v) => {
    if (v > 0.68) c.setHex(0x000101);
    else if (v > 0.52) c.setHex(0x102630);
    else if (v > 0.3) c.setHex(0x4b907c);
    c.multiplyScalar(0.77 + 0.21 * sin(u * tau));
  });
  line(
    lip,
    0xa1a873,
    [
      [0.018, -0.063, 1.912, 0.012],
      [0.145, 0.083, 1.923, 0.019],
      [0.289, 0.149, 1.864, 0.024],
      [0.436, 0.152, 1.757, 0.016],
      [0.52, 0.119, 1.639, 0],
    ],
    s,
    7,
    3,
  );
  line(
    lip,
    deep,
    [
      [0, -0.149, 1.763, 0.132],
      [0.101, -0.044, 1.72, 0.146],
      [0.259, 0.04, 1.682, 0.143],
      [0.415, 0.081, 1.65, 0.089],
      [0.521, 0.079, 1.439, 0],
    ],
    s,
    10,
    3,
  );
  line(
    lip,
    jade,
    [
      [0.028, -0.143, 1.728, 0.124],
      [0.256, -0.121, 1.693, 0.181],
      [0.463, -0.084, 1.53, 0.179],
      [0.462, -0.132, 1.228, 0.135],
      [0.58, -0.176, 0.924, 0.099],
    ],
    s,
    12,
    4,
  );
  line(
    lip,
    gilt,
    [
      [-0.024, -0.222, 1.926, 0.043],
      [0.188, -0.207, 1.864, 0.045],
      [0.433, -0.184, 1.739, 0.053],
      [0.493, -0.178, 1.685, 0.036],
      [0.509, -0.181, 1.652, 0],
    ],
    s,
    9,
    4,
  );
  line(
    lip,
    deep,
    [
      [-0.045, -0.257, 1.795, 0.095],
      [0.292, -0.252, 1.713, 0.125],
      [0.474, -0.249, 1.525, 0.128],
      [0.474, -0.262, 1.182, 0.094],
      [0.685, -0.281, 0.804, 0.103],
      [0.83, -0.282, 0.435, 0.06],
    ],
    s,
    10,
    4,
  );
  for (let i = 0; i < 3; i++) {
    const x = 0.161 + i * 0.097,
      z = 1.866 - i * 0.052;
    line(
      lip,
      0x75bca7,
      [
        [x, -0.173, z, 0],
        [x + 0.039, -0.121, z, 0.023],
        [x + 0.101, -0.095, z - 0.052, 0],
      ],
      s,
      6,
      2,
    );
  }
  line(
    p,
    0x661f32,
    [
      [-0.037, -0.311, 1.697, 0.101],
      [0.292, -0.31, 1.635, 0.104],
      [0.447, -0.303, 1.481, 0.135],
      [0.402, -0.267, 1.264, 0.127],
      [0.62, -0.25, 0.74, 0.116],
      [0.743, -0.254, 0.422, 0.119],
    ],
    s,
    10,
    3,
  );
  // Recurved canines, enamel paling at their cutting edge.
  line(
    p,
    cream,
    [
      [0.437, -0.207, 1.525, 0.142],
      [0.482, -0.386, 1.55, 0.132],
      [0.502, -0.59, 1.547, 0.093],
      [0.481, -0.799, 1.491, 0.052],
      [0.422, -0.976, 1.364, 0],
    ],
    s,
    12,
    4,
  );
  paint(p, (c, u, v) => c.multiplyScalar(0.46 + 0.79 * v + 0.05 * cos(u * tau * 4)));
  for (const [x, z, reach, r] of [
    [0.089, 1.712, 0.22, 0.092],
    [0.245, 1.667, 0.181, 0.076],
    [0.386, 1.302, 0.215, 0.076],
    [0.446, 1.119, 0.34, 0.094],
    [0.526, 0.952, 0.214, 0.075],
    [0.598, 0.818, 0.163, 0.069],
    [0.632, 0.692, 0.16, 0.074],
  ]) {
    const y = z > 1.5 ? -0.354 : -0.292;
    line(
      p,
      cream,
      [
        [x, y + 0.087, z, r],
        [x, y - 0.043, z, r * 0.92],
        [x - 0.014, y - reach * 0.69, z - 0.031, r * 0.58],
        [x - 0.031, y - reach, z - 0.101, 0],
      ],
      s,
      8,
      2,
    );
    paint(p, (c, _u, v) => c.multiplyScalar(0.37 + 0.86 * v));
  }
}

export function stormCrest(p: Parts, lit: Parts, brow: Parts, lip: Parts) {
  cuirass(p, lit);
  line(
    p,
    0x341023,
    [
      [0, -0.261, 0.169, 0.687, 0.153],
      [0, -0.251, 0.732, 0.57, 0.166],
      [0, -0.26, 1.267, 0.432, 0.114],
      [0, -0.32, 1.604, 0.392, 0.086],
      [0, -0.342, 1.734, 0.225, 0.03],
    ],
    1,
    14,
    4,
  );
  line(
    lip,
    sea,
    [
      [0, -0.211, 1.777, 0.154],
      [0, -0.048, 1.779, 0.138],
      [0, 0.096, 1.68, 0.143],
      [0, 0.24, 1.398, 0.089],
      [0, 0.324, 1.25, 0.046],
    ],
    1,
    12,
    4,
  );
  for (const s of sides) {
    antlers(p, s);
    orbit(p, lit, brow, s);
    muzzle(p, lip, s);
  }
}

// The lip, gum line and individual tooth sockets all follow one horseshoe.
function arch(a: number) {
  return { x: 0.584 * sin(a * PI * 0.5), y: 0.028 + 0.156 * a, z: 1.409 - 1.32 * a ** 1.92 };
}

export function mandible(p: Parts) {
  const section = [
    [0, -0.209, 0.367],
    [0.67, -0.18, 0.266],
    [0.93, -0.134, 0.206],
    [1.12, -0.109, 0.097],
    [1.2, -0.062, 0.041],
    [1.183, 0.016, 0.013],
    [1.104, 0.06, 0.016],
    [0.942, 0.072, 0.007],
    [0.58, 0.024, 0.017],
    [0, -0.066, 0],
  ];
  for (const s of sides) {
    surface(p, jade, 20, section.length - 1, (a, _v, _i, j) => {
      const { x, y, z } = arch(a),
        [r, lift, depth] = section[j];
      return [
        s * x * r,
        y + lift - 0.18 * a * (1 - j / 9),
        z + (1 - a) * (0.8 * depth + 0.163 * (r - 1)) - 0.026 * j,
      ];
    });
    paint(p, (c, u, v) => {
      c.setHex(
        v < 0.2
          ? 0x174552
          : v < 0.34
            ? 0xbd8238
            : v < 0.5
              ? sea
              : v < 0.61
                ? deep
                : v < 0.83
                  ? 0x762339
                  : 0x340e23,
      );
      c.multiplyScalar(0.89 + 0.06 * cos(20 * PI * u));
    });
    const gum: Point[] = [];
    for (let i = 0; i <= 7; i++) {
      const { x, y, z } = arch(i / 7);
      gum.push([x, y - 0.027, z - 0.095, 0.114, 0.113]);
    }
    gum[0][0] = -0.04;
    line(p, 0x661e34, gum, s, 9, 3);
    for (const [a, h, r] of [
      [0.093, 0.189, 0.081],
      [0.253, 0.18, 0.073],
      [0.408, 0.244, 0.081],
      [0.529, 0.174, 0.079],
      [0.632, 0.152, 0.08],
      [0.734, 0.17, 0.081],
    ]) {
      const { x, y, z } = arch(a);
      line(
        p,
        cream,
        [
          [x, y - 0.038, z - 0.085, r],
          [x, y + 0.073, z - 0.07, r * 0.94],
          [x - 0.01, y + 0.69 * h, z - 0.089, r * 0.63],
          [x - 0.028, y + h, z - 0.151, 0],
        ],
        s,
        8,
        2,
      );
      paint(p, (c, _u, v) => c.multiplyScalar(0.31 + 0.86 * v));
    }
    line(
      p,
      sea,
      [
        [-0.044, -0.012, 1.427, 0.105],
        [0.232, -0.002, 1.381, 0.124],
        [0.421, 0.005, 1.231, 0.109],
        [0.527, -0.067, 1.023, 0.128],
      ],
      s,
      11,
      3,
    );
    line(
      p,
      sea,
      [
        [0.271, -0.214, 1.12, 0.187],
        [0.498, -0.15, 1.058, 0.176],
        [0.635, -0.023, 1.007, 0.124],
        [0.678, 0.078, 0.998, 0.049],
      ],
      s,
      10,
      3,
    );
    line(
      p,
      cream,
      [
        [0.574, -0.092, 1.04, 0.11],
        [0.647, 0.048, 1.02, 0.106],
        [0.701, 0.224, 0.977, 0.053],
        [0.69, 0.35, 0.862, 0],
      ],
      s,
      10,
      3,
    );
    paint(p, (c, _u, v) => c.multiplyScalar(0.34 + 0.94 * v));
    line(
      p,
      gilt,
      [
        [-0.041, -0.129, 1.541, 0.026],
        [0.314, -0.122, 1.392, 0.029],
        [0.579, -0.141, 1.155, 0.042],
        [0.709, -0.082, 0.691, 0.03],
        [0.679, -0.104, 0.124, 0],
      ],
      s,
      7,
      3,
    );
  }
  surface(p, deep, 22, 15, (u, v) => {
    const a = u * tau,
      r = sin(PI * v) ** 0.5;
    return [0.689 * r * sin(a), -0.124 - 0.102 * v + 0.195 * cos(a) * r, 1.521 - 1.92 * v];
  });
  // The tongue has a depressed center and lifted sides. Its ridges are
  // part of the surface and follow the jaw back towards the throat.
  surface(p, 0x78253b, 24, 18, (u, v) => {
    const a = (u - 0.5) * tau,
      t = sin(v * PI) ** 0.37,
      r = t * (1 - 0.26 * v);
    return [
      0.477 * r * sin(a),
      0.018 +
        0.152 * (1 - v) +
        r * (0.16 * cos(a) - 0.054 * Math.exp(-26 * a * a) + 0.009 * sin(v * 44)),
      1.343 * v - 0.054,
    ];
  });
  paint(p, (c, u, v) =>
    c.multiplyScalar(
      0.21 + 0.96 * v + 0.37 * sin(u * tau) ** 2 - 0.22 * Math.exp(-240 * (u - 0.5) ** 2),
    ),
  );
}

// Skin the two corners of the mouth to both bones. A sine and cosine basis
// rotates the lower edge rigidly with the mandible, including at full gape.
export function cheeks(p: Parts, pivot: T.Vector3) {
  for (const s of sides) {
    surface(p, 0x671935, 10, 8, (u, v) => {
      const r = sin(v * PI),
        x = 0.492 + 0.186 * u - 0.069 * r + 0.025 * cos(5 * PI * u) * r;
      return [x * s, -0.216 - v * 0.157, 0.36 + 0.52 * u - 0.066 * r];
    });
    paint(p, (c, u, v) => c.multiplyScalar(0.29 + 0.66 * u + 0.3 * v + 0.22 * cos(PI * 5 * u)));
  }
  surface(p, 0x350f27, 18, 10, (u, v) => {
    const x = u * 2 - 1;
    return [0.64 * x, -0.181 - 0.257 * v, 0.211 + 0.324 * x * x + 0.063 * cos(v * tau)];
  });
  const web = p.mesh(),
    g = web.geometry,
    { position, uv } = g.attributes;
  const a = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
  const b = a.clone();
  for (let i = 0; i < position.count; i++) {
    const weight = uv.getY(i),
      y = (position.getY(i) - pivot.y) * weight,
      z = (position.getZ(i) - pivot.z) * weight;
    a.setXYZ(i, 0, -z, y);
    b.setXYZ(i, 0, -y, -z);
  }
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [a, b];
  web.updateMorphTargets();
  return {
    web,
    stretch(angle: number) {
      web.morphTargetInfluences![0] = sin(angle);
      web.morphTargetInfluences![1] = 1 - cos(angle);
    },
  };
}

// A plated root narrows into a single trailing whisker. Transport a frame
// down the curve so the luminous stripe lies flush even at the curling tip.
export function vibrissa(p: Parts, lit: Parts, s: number) {
  const curve = new T.CatmullRomCurve3(
    [
      [-0.04, -0.004, 0.022],
      [0.064, 0.008, -0.054],
      [0.246, -0.019, -0.098],
      [0.647, -0.105, -0.087],
      [1.11, -0.04, -0.155],
      [1.67, 0.286, -0.327],
      [2.18, 0.418, -0.566],
      [2.68, 0.272, -0.67],
      [2.992, 0.084, -0.561],
      [3.115, -0.071, -0.395],
    ].map(([x, y, z]) => new T.Vector3(x, y, z)),
  );
  const count = 44,
    up = new T.Vector3(0, 1, 0);
  const rings = Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count,
      center = curve.getPoint(t),
      tangent = curve.getTangent(t);
    up.addScaledVector(tangent, -up.dot(tangent)).normalize();
    const r = (0.036 + 0.014 * Math.exp(-8 * t)) * (1 - t ** 2) ** 0.78;
    return { center, a: up.clone().multiplyScalar(r), b: tangent.cross(up).multiplyScalar(r) };
  });
  function point(i: number, angle: number, mul: number): P3 {
    const { center, a, b } = rings[i],
      c = mul * cos(angle),
      d = mul * sin(angle);
    return [
      s * (center.x + a.x * c + b.x * d),
      center.y + a.y * c + b.y * d,
      center.z + a.z * c + b.z * d,
    ];
  }
  surface(p, gilt, 8, count, (u, _v, _i, j) => point(j, u * tau, 1));
  surface(lit, 0x75fff7, 2, count, (u, v, _i, j) => {
    const span = 0.57 * saturate((v - 0.173) * 6);
    return point(j, 0.883 + (2 * u - 1) * span, 1.04);
  });
  line(
    p,
    deep,
    [
      [0.068, 0.011, -0.134, 0.039],
      [0.499, -0.152, -0.215, 0.033],
      [0.98, -0.26, -0.391, 0.027],
      [1.56, -0.219, -0.555, 0.021],
      [2.14, 0.025, -0.979, 0],
    ],
    s,
    6,
    4,
  );
}
