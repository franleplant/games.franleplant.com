import * as T from "three";
import type { Bounds, Unit } from "./combat.ts";
import { Parts, glow } from "./models.ts";
import type { Storm } from "./storm.ts";

const { sin, cos, PI } = Math,
  tau = PI * 2,
  sides = [-1, 1];
const ink = 0x09101e,
  petrol = 0x103246,
  scale = 0x11484a,
  jade = 0x16796d,
  patina = 0x77d2ba,
  bronze = 0x975324,
  gold = 0xf4a536,
  brass = 0xffdb82,
  ivory = 0xe1c599,
  ice = 0x75fff7,
  arc = 0x00efff;
const sat = (n: number) => Math.max(0, Math.min(n, 1));
const ease = (n: number) => sat(n) ** 2 * (3 - 2 * sat(n));
const xyz = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const up = xyz(0, 1, 0);

// Baked flecks and fine tool marks break up the lacquer on the large plates.
// Keep the texture local so the shared armor material stays unmodified.
function weatheredMetal() {
  const n = 128,
    bytes = new Uint8Array(n * n * 4);
  let seed = 2193;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const grain =
        rand() * 0.32 + 0.046 * sin(y * 0.52 + x * 0.1) + 0.055 * cos(y * 0.25 - x * 0.12);
      const i = (x + y * n) * 4,
        level = Math.min(255, 146 + grain * 183);
      bytes[i] = bytes[i + 1] = bytes[i + 2] = level;
      bytes[i + 3] = 255;
    }
  for (let i = 0; i < 176; i++) {
    const x = Math.floor(rand() * n),
      y = Math.floor(rand() * n),
      length = 1 + rand() ** 3 * 29;
    const slope = rand() - 0.5;
    for (let j = 0; j < length; j++) {
      const p = (((x + j) % n) + ((y + Math.floor(j * slope) + n) % n) * n) * 4;
      bytes[p] = 64;
      bytes[p + 1] = 51;
      bytes[p + 2] = 32;
    }
  }
  const map = new T.DataTexture(bytes, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipMapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new T.MeshPhongMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map,
    bumpMap: map,
    bumpScale: 0.023,
    specular: 0x7f705b,
    shininess: 32,
  });
}

function joint(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const group = new T.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

// Sweep lenticular cross sections along a brush stroke. A second radius gives
// each blade its sharp beveled edge, while round sections form the antlers.
type Knot = [number, number, number, number, number?];
function stroke(p: Parts, color: number, knots: Knot[], side = 1, facets = 7) {
  const path = new T.CatmullRomCurve3(knots.map(([x, y, z]) => xyz(x * side, y, z)));
  const steps = (knots.length - 1) * 3;
  const positions: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const dir = xyz(),
    right = xyz(),
    normal = xyz(),
    point = xyz();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    path.getPoint(t, point);
    path.getTangent(t, dir);
    right.crossVectors(up, dir);
    if (right.lengthSq() < 0.0001) right.set(1, 0, 0);
    right.normalize();
    normal.crossVectors(dir, right);
    const k = Math.min(knots.length - 2, Math.floor(i / 3)),
      a = knots[k],
      b = knots[k + 1],
      w = i / 3 - k;
    const width = a[3] * (1 - w) + b[3] * w,
      height = (a[4] ?? a[3]) * (1 - w) + (b[4] ?? b[3]) * w;
    for (let j = 0; j < facets; j++) {
      const theta = (j * tau) / facets,
        x = cos(theta) * width,
        y = sin(theta) * height;
      positions.push(
        point.x + right.x * x + normal.x * y,
        point.y + normal.y * y,
        point.z + right.z * x + normal.z * y,
      );
      uv.push(j / facets, t);
      if (!i) continue;
      const a = i * facets + j,
        b = i * facets + ((j + 1) % facets);
      indices.push(a - facets, b - facets, a, b - facets, b, a);
    }
  }
  const g = new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  p.add(g, color, 0, 0, 0);
}

function corona(parent: T.Object3D, x: number, y: number, z: number, color: number, size: number) {
  const sprite = glow(color, size);
  sprite.position.set(x, y, z);
  parent.add(sprite);
  return sprite;
}

function mask(skull: T.Group) {
  const p = new Parts(),
    lit = new Parts();
  // Lacquered skull and inset, swept cheek plates around the exposed sockets.
  p.orb(ink, 0, 0, -0.14, 1.02, 0.86, 1.04);
  stroke(p, petrol, [
    [0, 0.04, -1.31, 0.37],
    [0, 0.15, -0.61, 1.07, 0.8],
    [0, 0.22, 0.04, 0.99, 0.68],
    [0, 0.1, 0.84, 0.5, 0.22],
  ]);
  for (const s of sides) {
    p.orb(ink, 0.56 * s, 0.08, 0.48, 0.58, 0.43, 0.45);
    stroke(
      p,
      jade,
      [
        [0.45, 0.05, 0.69, 0.24, 0.16],
        [0.85, 0.25, 0.3, 0.38, 0.29],
        [1.02, 0.52, -0.37, 0.3, 0.28],
        [1.44, 0.96, -1.14, 0],
      ],
      s,
    );
    stroke(
      p,
      ivory,
      [
        [0.37, -0.23, 1.06, 0.12],
        [0.77, -0.26, 0.56, 0.27, 0.18],
        [1.06, -0.13, 0.17, 0.25, 0.22],
        [1.56, 0.19, -0.36, 0],
      ],
      s,
    );
    stroke(
      p,
      gold,
      [
        [0.51, -0.38, 0.87, 0.039],
        [0.95, -0.31, 0.48, 0.085],
        [1.16, -0.2, 0.13, 0.064],
        [1.55, 0.18, -0.35, 0],
      ],
      s,
    );
    // Black liner, glacial irises and glint beneath a hooked ivory brow.
    stroke(
      p,
      ink,
      [
        [0.21, 0.05, 0.91, 0.03],
        [0.56, 0.18, 0.89, 0.21, 0.23],
        [0.91, 0.32, 0.66, 0.18, 0.22],
        [1.23, 0.48, 0.41, 0],
      ],
      s,
    );
    stroke(
      lit,
      0x00fccf,
      [
        [0.22, 0.08, 0.97, 0.015],
        [0.58, 0.17, 1.01, 0.112, 0.151],
        [0.89, 0.32, 0.8, 0.096, 0.12],
        [1.13, 0.46, 0.6, 0],
      ],
      s,
    );
    stroke(
      lit,
      0xedffff,
      [
        [0.3, 0.085, 1.032, 0],
        [0.56, 0.17, 1.104, 0.065, 0.086],
        [0.84, 0.3, 0.913, 0.062, 0.061],
        [1.05, 0.415, 0.698, 0],
      ],
      s,
    );
    p.orb(ink, s * 0.632, 0.19, 1.13, 0.017, 0.081, 0.037);
    stroke(
      p,
      ivory,
      [
        [0.17, 0.135, 1.16, 0.056],
        [0.48, 0.34, 0.96, 0.235, 0.164],
        [0.95, 0.59, 0.53, 0.27, 0.17],
        [1.38, 0.79, 0.03, 0.16, 0.12],
        [1.87, 1.21, -0.65, 0],
      ],
      s,
    );
    stroke(
      p,
      gold,
      [
        [0.14, 0.22, 1.07, 0],
        [0.59, 0.323, 0.973, 0.073],
        [0.98, 0.5, 0.65, 0.079],
        [1.34, 0.73, 0.14, 0.049],
        [1.69, 1.06, -0.38, 0],
      ],
      s,
    );
    for (let i = 0; i < 4; i++) {
      const y = -0.48 + i * 0.131;
      stroke(
        lit,
        ice,
        [
          [0.88, y, 0.32, 0.014],
          [1.065, y + 0.016, 0.04, 0.034],
          [1.17, y + 0.073, -0.31, 0.015],
        ],
        s,
      );
      stroke(
        p,
        scale,
        [
          [0.78, y - 0.084, 0.44, 0.051],
          [1.042, y - 0.066, 0.03, 0.086],
          [1.45, y + 0.031, -0.73, 0],
        ],
        s,
      );
    }
    // Crown branches sweep back, then turn up like forked lightning.
    p.drum(bronze, s * 0.685, 0.75, -0.4, 0.26, 0.313, 0.34, 10, -0.45, 0, -s * 0.44);
    stroke(
      p,
      gold,
      [
        [0.62, 0.65, -0.26, 0.245],
        [0.973, 1.39, -0.69, 0.191],
        [1.42, 1.901, -1.089, 0.142],
        [1.83, 2.25, -1.8, 0.089],
        [2.32, 2.68, -2.03, 0],
      ],
      s,
    );
    stroke(
      p,
      brass,
      [
        [1.117, 1.547, -0.828, 0.137],
        [1.147, 2.089, -1.013, 0.098],
        [0.968, 2.464, -1.366, 0],
      ],
      s,
    );
    stroke(
      p,
      ivory,
      [
        [1.64, 2.103, -1.49, 0.08],
        [2.16, 2.09, -1.63, 0.061],
        [2.63, 2.42, -1.61, 0],
      ],
      s,
    );
    stroke(
      p,
      bronze,
      [
        [0.89, 1.04, -0.72, 0.12],
        [1.46, 1.29, -1, 0.082],
        [1.96, 1.69, -0.98, 0],
      ],
      s,
    );
    stroke(
      lit,
      ice,
      [
        [0.72, 0.87, -0.35, 0.03],
        [1.058, 1.4, -0.551, 0.048],
        [1.51, 1.946, -1.012, 0.033],
        [1.84, 2.24, -1.74, 0],
      ],
      s,
    );
    stroke(
      p,
      ivory,
      [
        [0.57, 0.49, 0.81, 0.108],
        [0.82, 0.86, 0.44, 0.131],
        [1.15, 1.34, 0.05, 0],
      ],
      s,
    );
    stroke(
      p,
      brass,
      [
        [0.61, 0.57, 0.68, 0.035],
        [0.73, 0.926, 0.36, 0.055],
        [0.74, 1.26, -0.01, 0],
      ],
      s,
    );
    // Tusk, fangs and cheek barbs.
    stroke(
      p,
      brass,
      [
        [0.46, -0.203, 1.48, 0.136],
        [0.48, -0.55, 1.59, 0.093],
        [0.41, -1.014, 1.396, 0],
      ],
      s,
    );
    for (let i = 0; i < 2; i++)
      p.drum(
        brass,
        s * (0.088 + i * 0.154),
        -0.4,
        1.636 - i * 0.054,
        0.073,
        0.001,
        0.31 - i * 0.08,
        7,
        0.19,
      );
    for (let i = 0; i < 4; i++)
      p.drum(
        ivory,
        s * (0.36 + i * 0.106),
        -0.393,
        1.45 - i * 0.267,
        0.083,
        0.004,
        0.29,
        6,
        0.05,
        0,
        -s * 0.137,
      );
  }
  // Central crown and the third eye are readable from the top-down phone camera.
  stroke(p, petrol, [
    [0, 0.26, 0.86, 0.143, 0.09],
    [0, 0.68, 0.56, 0.41, 0.16],
    [0, 0.97, -0.11, 0.54, 0.24],
    [0, 1.24, -0.86, 0.35, 0.11],
    [0, 1.59, -1.78, 0],
  ]);
  stroke(p, bronze, [
    [0, 0.39, 0.88, 0.008],
    [0, 0.83, 0.49, 0.213, 0.105],
    [0, 1.18, -0.13, 0.31, 0.105],
    [0, 1.51, -1.36, 0],
  ]);
  stroke(lit, ice, [
    [0, 0.446, 0.87, 0],
    [0, 0.875, 0.493, 0.115, 0.114],
    [0, 1.223, -0.087, 0.139, 0.122],
    [0, 1.46, -0.94, 0],
  ]);
  stroke(p, scale, [
    [0, 0.04, 0.35, 0.58, 0.42],
    [0, 0.045, 1.04, 0.447, 0.374],
    [0, -0.04, 1.49, 0.61, 0.283],
    [0, -0.11, 1.735, 0.4, 0.137],
  ]);
  p.orb(bronze, 0, -0.092, 1.545, 0.615, 0.19, 0.244);
  stroke(p, ivory, [
    [0, 0.338, 0.665, 0.134, 0.077],
    [0, 0.339, 1.015, 0.281, 0.063],
    [0, 0.202, 1.48, 0.336, 0.094],
    [0, 0.027, 1.826, 0.104, 0.037],
  ]);
  for (const s of sides) {
    stroke(
      p,
      ivory,
      [
        [0.03, -0.12, 1.87, 0.054],
        [0.189, 0.076, 1.78, 0.11],
        [0.45, 0.098, 1.53, 0.126],
        [0.57, 0.16, 1.245, 0],
      ],
      s,
    );
    stroke(
      p,
      ink,
      [
        [0.084, -0.084, 1.88, 0.021],
        [0.245, 0.053, 1.838, 0.073, 0.065],
        [0.408, 0.139, 1.642, 0.03],
      ],
      s,
    );
    stroke(
      p,
      brass,
      [
        [0.58, -0.223, 1.274, 0.065],
        [0.47, -0.234, 1.653, 0.084],
        [0.055, -0.24, 1.8, 0.054],
      ],
      s,
    );
  }
  skull.add(p.mesh(), lit.mesh(true));
  const jaw = joint(skull, 0, -0.39, 0.26);
  // Keep the throat in shadow under the blue rim light until the fire builds.
  stroke(lit, ink, [
    [0, 0.05, -0.257, 0.378, 0.26],
    [0, 0.109, 0.262, 0.611, 0.279],
    [0, 0.066, 0.893, 0.456, 0.157],
    [0, -0.02, 1.29, 0.358, 0.067],
  ]);
  jaw.add(lit.mesh(true));
  stroke(p, ink, [
    [0, -0.12, -0.48, 0.49, 0.33],
    [0, -0.148, 0.22, 0.845, 0.27],
    [0, -0.11, 1.074, 0.583, 0.17],
    [0, -0.087, 1.43, 0.397, 0.125],
  ]);
  stroke(p, jade, [
    [0, -0.26, -0.31, 0.36, 0.15],
    [0, -0.3, 0.4, 0.713, 0.243],
    [0, -0.242, 1.126, 0.581, 0.147],
    [0, -0.149, 1.444, 0.4, 0.1],
  ]);
  for (const s of sides) {
    stroke(
      p,
      gold,
      [
        [0.71, -0.185, 0.02, 0.104],
        [0.5, -0.261, 1.037, 0.09],
        [0.11, -0.18, 1.43, 0.06],
      ],
      s,
    );
    stroke(
      p,
      ivory,
      [
        [0.555, -0.13, 1.13, 0.112],
        [0.634, 0.04, 1.22, 0.083],
        [0.72, 0.33, 1.137, 0],
      ],
      s,
    );
    stroke(
      p,
      scale,
      [
        [0.26, -0.211, 1.17, 0.174],
        [0.35, -0.55, 0.77, 0.164],
        [0.54, -0.89, 0.6, 0],
      ],
      s,
    );
    for (let i = 0; i < 4; i++)
      p.drum(ivory, s * (0.27 + i * 0.098), 0.083, 1.236 - i * 0.293, 0.001, 0.076, 0.24, 6);
  }
  stroke(p, ivory, [
    [0, -0.178, 1.36, 0.311, 0.102],
    [0, -0.48, 1.21, 0.185, 0.062],
    [0, -0.845, 1.05, 0.126, 0.049],
    [0, -1.135, 1.144, 0],
  ]);
  jaw.add(p.mesh());
  return jaw;
}

function ruff(skull: T.Group, s: number) {
  const fan = joint(skull, 0.85 * s, 0, 0.064),
    p = new Parts(),
    l = new Parts();
  for (let k = 0; k < 8; k++) {
    const a = (k - 3.15) * 0.327,
      x = cos(a),
      y = sin(a),
      r = 1.51 + 0.32 * sin(k * 2.3);
    stroke(
      p,
      k % 2 ? petrol : scale,
      [
        [0, 0.17 * y, 0, 0.24],
        [x * 0.61, y * 0.74, -0.39, 0.373, 0.253],
        [x * 1.04, y * 1.19, -1.06, 0.3, 0.196],
        [x * r, y * r + 0.33, -2.08 - 0.2 * cos(k), 0],
      ],
      s,
    );
    stroke(
      p,
      k % 2 ? jade : patina,
      [
        [x * 0.18, y * 0.41, 0.085, 0.021],
        [x * 0.8, y * 0.93, -0.38, 0.14, 0.078],
        [x * 1.26, y * 1.31 + 0.11, -1.175, 0.091, 0.061],
        [x * r, y * r + 0.328, -2.08 - 0.2 * cos(k), 0],
      ],
      s,
    );
    stroke(
      l,
      arc,
      [
        [0.2 * x, 0.38 * y, 0.053, 0.015],
        [0.94 * x, 1.045 * y, -0.43, 0.045],
        [1.39 * x, 1.36 * y + 0.15, -1.38, 0],
      ],
      s,
    );
  }
  fan.scale.set(1.31, 1.14, 0.8);
  fan.add(p.mesh(), l.mesh(true));
  const whisker = joint(skull, 0.51 * s, -0.087, 1.551);
  stroke(
    p,
    gold,
    [
      [0, 0, 0, 0.09],
      [0.58, 0.05, 0.31, 0.073],
      [1.4, 0.46, 0.05, 0.048],
      [2.12, 0.52, -0.34, 0.041],
      [2.58, 0.13, -0.24, 0.028],
      [2.81, -0.19, 0.21, 0],
    ],
    s,
  );
  stroke(
    l,
    ice,
    [
      [0, 0.06, 0.03, 0.047],
      [0.58, 0.09, 0.35, 0.039],
      [1.4, 0.5, 0.085, 0.034],
      [2.12, 0.551, -0.31, 0.032],
      [2.58, 0.155, -0.21, 0.027],
      [2.81, -0.19, 0.21, 0],
    ],
    s,
  );
  stroke(
    p,
    petrol,
    [
      [0, 0, 0, 0.06],
      [0.91, -0.297, 0.01, 0.06],
      [1.67, -0.23, -0.264, 0.04],
      [2.34, 0.137, -0.94, 0],
    ],
    s,
  );
  whisker.add(p.mesh(), l.mesh(true));
  return { fan, whisker, s };
}

// Overlapping, gilt-edged rows of scales. The pale undersides are exposed when
// the tail rolls. Vertex color runs from dark roots to polished tips.
function scales() {
  const coords: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const tint = new T.Color();
  const angles = [-0.301, -0.275, -0.145, 0, 0.145, 0.275, 0.301],
    layers = [0, 0.25, 0.55, 0.82, 0.96, 1];
  for (let k = 0; k < 12; k++) {
    const a = (k * PI) / 6;
    const base = cos(a) < -0.58 ? 0xb39668 : k % 2 ? 0x145356 : 0x15434a;
    for (const t of layers) {
      for (const offset of angles) {
        const edge = Math.abs(offset / 0.301),
          theta = a + offset;
        const z = -0.65 + t * (1.24 - 0.316 * edge * edge) + (k % 2) * 0.17;
        const r = 0.9 + 0.12 * t + 0.076 * sin(t * 2.73) * (1 - edge ** 2);
        const i = coords.length / 3;
        coords.push(sin(theta) * r, cos(theta) * r, z);
        uv.push(t, edge);
        tint.setHex(t === 1 || edge === 1 ? 0xba7d38 : base).multiplyScalar(0.46 + 0.69 * t);
        colors.push(tint.r, tint.g, tint.b);
        if (t && offset !== angles[0]) {
          const n = angles.length;
          indices.push(i - n - 1, i - 1, i, i - n - 1, i, i - n);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g.toNonIndexed();
}

const count = 48;
function spine(root: T.Group) {
  const p = new Parts(),
    l = new Parts();
  p.orb(ink, 0, 0, 0, 0.87, 0.84, 0.98);
  p.pieces.push(scales());
  for (const s of sides)
    stroke(
      l,
      arc,
      [
        [0.32, 0.921, -0.32, 0.002],
        [0.372, 0.996, -0.01, 0.026],
        [0.487, 0.943, 0.143, 0.009],
      ],
      s,
      5,
    );
  stroke(p, bronze, [
    [0, 0.89, 0.16, 0.214],
    [0, 1.22, -0.22, 0.135],
    [0, 1.33, -0.76, 0.064],
    [0, 1.39, -1.13, 0],
  ]);
  stroke(p, brass, [
    [0, 1.094, 0.166, 0.07],
    [0, 1.32, -0.2, 0.064],
    [0, 1.355, -0.76, 0.045],
    [0, 1.39, -1.13, 0],
  ]);
  const make = (m: T.Mesh) => {
    const mesh = new T.InstancedMesh(m.geometry, m.material, count);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  return [make(p.mesh()), make(l.mesh(true))];
}

function paw(parent: T.Group, s: number) {
  const shoulder = joint(parent, s * 0.72, -0.13, -0.28),
    p = new Parts();
  stroke(p, petrol, [
    [0, 0, 0, 0.42],
    [s * 0.69, 0.04, -0.19, 0.48],
    [1.37 * s, -0.34, 0.01, 0.3],
  ]);
  for (let i = 0; i < 3; i++)
    stroke(p, i === 2 ? gold : jade, [
      [s * (0.34 + i * 0.33), 0.1, 0, 0.25],
      [s * (0.68 + i * 0.32), 0.23, -0.31, 0.264],
      [s * (1.05 + i * 0.31), 0.36, -0.89, 0],
    ]);
  p.orb(bronze, s * 1.37, -0.34, 0.01, 0.33, 0.32, 0.32);
  shoulder.scale.set(1.22, 1.07, 1.26);
  shoulder.add(p.mesh());
  const elbow = joint(shoulder, 1.37 * s, -0.34, 0.01);
  stroke(p, scale, [
    [0, 0, 0, 0.29],
    [0.26 * s, -0.22, 0.45, 0.376],
    [0.34 * s, -0.49, 1.053, 0.197],
  ]);
  p.drum(gold, s * 0.314, -0.433, 0.904, 0.261, 0.301, 0.19, 10, PI / 2 + 0.47);
  p.orb(petrol, s * 0.32, -0.56, 1.268, 0.429, 0.203, 0.414);
  for (const i of [-1, 0, 1]) {
    const x = (0.34 + i * 0.26) * s,
      z = 1.344 - 0.126 * Math.abs(i);
    stroke(p, gold, [
      [x, -0.565, z, 0.144],
      [x + i * s * 0.07, -0.543, z + 0.31, 0.123],
      [x + i * s * 0.095, -0.668, z + 0.488, 0.106],
    ]);
    stroke(p, ivory, [
      [x + i * s * 0.092, -0.617, z + 0.465, 0.119],
      [x + i * s * 0.128, -0.773, z + 0.599, 0.077],
      [x + i * s * 0.13, -1.092, z + 0.55, 0],
    ]);
  }
  elbow.add(p.mesh());
  return { s, shoulder, elbow };
}

function conductor(root: T.Group) {
  const pivot = joint(root),
    cage = joint(pivot),
    seal = joint(pivot),
    p = new Parts();
  const sun = new T.Mesh(
    new T.IcosahedronGeometry(0.475, 2),
    new T.MeshBasicMaterial({ color: 0xffda56 }),
  );
  const halo = corona(pivot, 0, 0.22, 0.24, 0xffad16, 3.62);
  pivot.add(sun);
  p.ring(bronze, 0, 0, 0, 0.718, 0.068, PI * 0.5);
  p.ring(brass, 0, 0, 0, 0.778, 0.024, PI * 0.5);
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8,
      x = cos(a),
      z = sin(a);
    stroke(p, gold, [
      [x * 0.621, -0.29, z * 0.621, 0.08],
      [x * 0.695, 0, z * 0.695, 0.115],
      [x * 0.79, 0.21, z * 0.79, 0.04],
      [x * 0.887, 0.385, z * 0.887, 0],
    ]);
    p.orb(ivory, x * 0.704, 0.056, z * 0.704, 0.069, 0.069, 0.069);
  }
  cage.add(p.mesh());
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6,
      x = cos(a),
      z = sin(a);
    stroke(p, 0x6943a9, [
      [x * 0.56, -0.43, z * 0.56, 0.084],
      [x * 0.671, 0.164, z * 0.671, 0.187],
      [x * 0.34, 0.615, z * 0.34, 0.13],
      [0, 0.771, 0, 0],
    ]);
  }
  seal.add(p.mesh());
  const orbit = new T.Mesh(new T.TorusGeometry(0.624, 0.034, 5, 36), sun.material);
  pivot.add(orbit);
  return (u: Unit, locked: boolean, t: number, death: number, linked: number) => {
    const hit = u.hit / 0.26;
    pivot.position.set(u.x, 1.16 + 0.078 * sin(t * 3 + u.x), u.z);
    pivot.visible = death < 0.58;
    pivot.scale.setScalar((1 + 0.104 * hit + 0.12 * linked) * (1 - ease(death / 0.58)));
    halo.material.color.setHex(locked ? 0xa43aff : 0xffb117);
    halo.material.opacity = (locked ? 0.82 : 1.36) + hit + 0.58 * linked;
    sun.material.color.setHex(
      hit > 0.52 ? 0xffffff : locked ? 0xbd74ff : linked > 0 ? 0xfffbce : 0xffe87c,
    );
    seal.visible = locked;
    seal.rotation.y = -t * 0.81;
    cage.rotation.set(0.48 + 0.32 * sin(t + u.x), t * 1.4, cos(t * 1.8) * 0.37);
    orbit.rotation.set(t * 1.75 + linked * PI, t * 0.78, 0.51);
  };
}

// The horn tips arc into the whiskers. A second pair converges on the throat
// as the beam charges. Thin bright cores and a broad cyan fringe share a draw.
function staticArcs(skull: T.Group) {
  const paths = [
    [xyz(2.31, 2.66, -2.04), xyz(3.66, 1.13, -0.91), xyz(3.13, 0.19, 1.32)],
    [xyz(2.07, 1.99, -1.53), xyz(1.86, -0.29, 1.54), xyz(0, -0.61, 1.6)],
  ];
  const steps = 22,
    points = new Float32Array(4 * (steps + 1) * 4 * 3),
    colors: number[] = [],
    indices: number[] = [];
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i <= steps; i++) {
      colors.push(0, 0, 0, 0.73, 1.1, 1.17, 0.73, 1.1, 1.17, 0, 0, 0);
      if (!i) continue;
      for (let j = 0; j < 3; j++) {
        const off = (k * (steps + 1) + i) * 4 + j;
        indices.push(off - 4, off, off + 1, off - 4, off + 1, off - 3);
      }
    }
  }
  const geo = new T.BufferGeometry();
  const position = new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute("position", position);
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const m = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const current = new T.Mesh(geo, m);
  current.frustumCulled = false;
  skull.add(current);
  const point = xyz(),
    tangent = xyz();
  const widths = [-0.108, -0.013, 0.013, 0.108];
  return (t: number, energy: number, reduce: boolean) => {
    current.visible = energy > 0.03;
    if (!current.visible) return;
    m.opacity = sat(energy * 1.38);
    const phase = reduce ? 0 : Math.floor(t * 16);
    let at = 0;
    for (let k = 0; k < 4; k++) {
      const s = k % 2 ? 1 : -1,
        [a, b, c] = paths[k >> 1];
      const size = k < 2 ? 0.6 + 0.45 * energy : sat((energy - 0.41) * 2);
      for (let i = 0; i <= steps; i++) {
        const v = i / steps,
          u = 1 - v,
          n = phase * 61 + k * 17 + i * 53;
        const j = sin(v * PI) * (reduce ? 0.047 : 0.184);
        point
          .copy(a)
          .multiplyScalar(u * u)
          .addScaledVector(b, 2 * u * v)
          .addScaledVector(c, v * v);
        point.x = (point.x + j * (sin(n * 18.414) + 0.31 * cos(n))) * s;
        point.y += j * sin(n * 3.1283);
        tangent
          .set(-((b.y - a.y) * u + (c.y - b.y) * v), s * ((b.x - a.x) * u + (c.x - b.x) * v), 0)
          .normalize();
        for (const w of widths) {
          const r = w * size * (0.77 + 0.23 * cos(n));
          points[at++] = point.x + tangent.x * r;
          points[at++] = point.y + tangent.y * r;
          points[at++] = point.z;
        }
      }
    }
    position.needsUpdate = true;
  };
}

export class Dragon {
  root = new T.Group();
  private neck = joint(this.root);
  private skull = joint(this.neck);
  private jaw = mask(this.skull);
  private mane = sides.map((s) => ruff(this.skull, s));
  private limbs = sides.map((s) => paw(this.neck, s));
  private nodes = sides.map(() => conductor(this.root));
  private body = spine(this.root);
  private lightning = staticArcs(this.skull);
  private pulse = new T.Color();
  private path = new T.CatmullRomCurve3(Array.from({ length: 9 }, () => xyz()));
  private centers = Array.from({ length: count + 1 }, () => xyz());
  private bone = new T.Object3D();
  private breath = corona(this.skull, 0, -0.53, 1.63, arc, 4.6);
  private eyes = sides.map((s) => corona(this.skull, s * 0.628, 0.19, 1.116, arc, 1.13));
  private heart = new T.Mesh(
    new T.SphereGeometry(0.42, 14, 10),
    new T.MeshBasicMaterial({ color: 0xd9ffff }),
  );
  constructor() {
    this.skull.add(this.heart);
    this.heart.position.set(0, -0.54, 1.34);
    const lacquer = weatheredMetal();
    this.root.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshPhongMaterial) o.material = lacquer;
    });
  }

  update(storm: Storm, bounds: Bounds, reduce: boolean, introTime = 0) {
    const { head: h, charge, beam, collapse, exposed } = storm;
    const t = storm.age + introTime;
    const dead = ease(collapse / 1.03),
      rage = Number(storm.rage);
    const stun = ease(exposed / 0.32),
      hit = h.hit / 0.35;
    const flash = beam?.fired ? 1 - ease((beam.time - beam.delay) / 0.32) : 0;
    const power = charge ** 2 + flash,
      amp = reduce ? 0.23 : 1;
    const surge = sin(PI * storm.surge);
    const phone = ease((7 - bounds.x) / 3);
    const x = h.x + 0.38 * sin(t * 1.87) * amp,
      y = 2.08 + 0.137 * sin(t * 2.7) * amp - 0.54 * stun;
    const z = h.z + (0.25 * cos(t * 1.63) - 0.31 * charge - 0.38 * hit + 0.47 * flash) * amp;
    this.neck.position.set(x, y - dead * 4, z);
    this.neck.scale.setScalar(1 - 0.97 * ease((collapse - 0.44) / 0.58));
    const yaw = Math.atan2(sin(h.face), Math.max(0.14, cos(h.face)));
    this.skull.scale.setScalar(1.265 - 0.107 * phone);
    this.skull.rotation.set(
      -0.493 -
        0.246 * phone +
        0.12 * charge -
        0.174 * flash -
        0.24 * hit +
        0.47 * stun -
        0.319 * surge +
        dead * 1.08,
      yaw * 0.68,
      0.11 * sin(t * 2) * amp + 0.41 * dead,
      "YXZ",
    );
    this.jaw.rotation.x =
      0.31 +
      0.085 * sin(t * 4) +
      0.43 * charge +
      0.61 * flash +
      0.3 * hit +
      0.45 * surge +
      0.15 * stun;
    this.heart.scale.setScalar(0.075 + power * 0.99 + 0.5 * surge);
    this.breath.material.opacity = 0.055 + power * 1.82 + 0.81 * surge;
    this.lightning(t, (power + surge + rage * 0.24) * (1 - stun) * (1 - dead), reduce);
    for (const eye of this.eyes) eye.material.opacity = (1 - stun) * (0.86 + rage * 0.55 + charge);
    for (const { s, fan, whisker } of this.mane) {
      fan.rotation.set(
        0.14 * cos(t * 3 + s) * amp,
        -s * (0.26 + rage * 0.18 + power * 0.114 + surge * 0.21),
        s * 0.107 * sin(t * 4),
      );
      whisker.rotation.set(
        0.41 * sin(t * 2.9 + s) * amp,
        0.24 * cos(t * 1.73) * amp,
        s * (0.123 * sin(t * 3.1 + s) * amp + 0.17 * charge - 0.12 * hit),
      );
    }
    for (const { s, shoulder, elbow } of this.limbs) {
      shoulder.rotation.z =
        s * (0.154 * sin(t * 2.51 + s) * amp + 0.31 * charge - 0.146 * flash - 0.25 * stun);
      elbow.rotation.x = 0.13 * sin(t * 2.53 + s) * amp - 0.34 * charge + 0.45 * flash;
      elbow.rotation.y = s * (0.21 * sin(t * 2.01) * amp - 0.16 * flash);
    }
    for (let i = 0; i < 2; i++) {
      const u = storm.nodes[i];
      const locked = storm.guarded === u.id;
      this.nodes[i](
        u,
        locked,
        t,
        collapse,
        !locked && storm.lastNode === u.id ? storm.linkTime : 0,
      );
    }
    const w = Math.min(10.5, bounds.x * 0.87),
      b = bounds.z,
      a = sin(t * 1.63) * amp;
    const p = this.path.points;
    p[0].set(x, y - 0.73, z - 1.18);
    p[1].set(-w * 0.44, 1.15 + a * 0.38, -b * 0.65);
    p[2].set(-w * 0.84, 1.17 - a * 0.2, -b * 0.48);
    p[3].set(-w, 1.27 + a * 0.45, -b * 0.9);
    p[4].set(-w * 0.49, 1.82 + a * 0.69, -b * 1.19);
    p[5].set(w * 0.08, -0.49 - a * 0.61, -b * 1.15);
    p[6].set(w * 0.81, 2.14 + a * 0.6, -b * 0.98);
    p[7].set(w, 1.05 - a * 0.38, -b * 0.48);
    p[8].set(w * (0.57 + 0.157 * a), 1.42 + a * 0.66, -b * (0.455 + 0.116 * a));
    this.path.updateArcLengths();
    for (let i = 0; i <= count; i++) {
      const q = i / count,
        point = this.path.getPointAt(q, this.centers[i]);
      const fall = ease((collapse - q * 0.4) / 0.645);
      point.y += (0.24 * sin(t * 3 - q * 11) + 0.14 * sin(t * 6 - q * 16)) * amp - 5 * fall;
      point.z += q * 0.46 * cos(t * 2 - q * 14) * amp;
    }
    const bone = this.bone;
    for (let i = 0; i < count; i++) {
      const q = i / count,
        from = this.centers[i],
        to = this.centers[i + 1];
      bone.position.copy(from);
      bone.lookAt(to);
      bone.rotateZ(0.18 * sin(q * 21 - t * 2.66));
      const fall = ease((collapse - q * 0.4) / 0.645);
      const radius =
        (0.957 - 0.17 * q - 0.21 * phone) *
        (1 - 0.967 * ease((q - 0.72) / 0.3)) *
        (1 + 0.09 * sin(t * 4 - q * 15)) *
        (1 - 0.98 * fall);
      const length = from.distanceTo(to);
      bone.scale.set(radius, radius, length * 1.31);
      bone.updateMatrix();
      for (const mesh of this.body) mesh.setMatrixAt(i, bone.matrix);
      const crest = sat(1 - Math.abs(q + charge - 1) * 6) * charge;
      const energy = (0.36 + rage * 0.33 + crest * 2 + flash + surge) * (1 - fall);
      this.body[1].setColorAt(i, this.pulse.setScalar(energy));
    }
    for (const mesh of this.body) mesh.instanceMatrix.needsUpdate = true;
    this.body[1].instanceColor!.needsUpdate = true;
  }
}
