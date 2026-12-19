import * as T from "three";
import type { Bounds, Unit } from "./combat.ts";
import { Parts, glow } from "./models.ts";
import { Shadows } from "./lighting.ts";
import type { Storm } from "./storm.ts";
import { sinew } from "./sinew.ts";
import { Gale, Aura, WardingVeil } from "./wyrm.ts";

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
  const n = 256,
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
    bumpScale: 0.013,
    specular: 0x8d8975,
    shininess: 55,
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
  const span = knots.length >= 5 ? 5 : 3;
  const steps = (knots.length - 1) * span;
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
    // Transport the previous cross section through vertical tangencies.
    // Recomputing the cross product here twists the tips of curved teeth.
    if (!i) right.crossVectors(up, dir);
    else right.addScaledVector(dir, -dir.dot(right));
    if (right.lengthSq() < 0.0001) right.set(1, 0, 0).addScaledVector(dir, -dir.x);
    right.normalize();
    normal.crossVectors(dir, right);
    const k = Math.min(knots.length - 2, Math.floor(i / span)),
      a = knots[k],
      b = knots[k + 1],
      w = i / span - k;
    const width = a[3] * (1 - w) + b[3] * w,
      height = (a[4] ?? a[3]) * (1 - w) + (b[4] ?? b[3]) * w;
    for (let j = 0; j < facets; j++) {
      const theta = (j * tau) / facets,
        x = cos(theta) * width,
        y = sin(theta) * height;
      positions.push(
        point.x + right.x * x + normal.x * y,
        point.y + right.y * x + normal.y * y,
        point.z + right.z * x + normal.z * y,
      );
      uv.push(j / facets, t);
      if (!i) continue;
      const a = i * facets + j,
        b = i * facets + ((j + 1) % facets);
      indices.push(a - facets, b - facets, a, b - facets, b, a);
    }
  }
  // Closed surface at the ends of cast and gilded pieces. Several points
  // face the lens directly in the entrance and in the bite.
  for (let j = 1; j < facets - 1; j++) {
    if (knots[0][3]) indices.push(0, j + 1, j);
    const last = steps * facets;
    if (knots.at(-1)![3]) indices.push(last, last + j, last + j + 1);
  }
  const g = new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  p.add(g, color, 0, 0, 0);
}

function corona(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  color: number,
  size: number,
) {
  const sprite = glow(color, size);
  sprite.position.set(x, y, z);
  parent.add(sprite);
  return sprite;
}

function mask(skull: T.Group) {
  const p = new Parts(),
    lit = new Parts();
  const brow = new Parts(),
    muzzle = new Parts();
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
    // The red channel identifies these corneas in the light material.
    // A bulge catches the moonlight over the irides and slit pupils.
    stroke(
      lit,
      0xff0000,
      [
        [0.21, 0.066, 1.014, 0.015],
        [0.4, 0.108, 1.08, 0.076, 0.084],
        [0.604, 0.173, 1.075, 0.129, 0.164],
        [0.84, 0.274, 0.922, 0.133, 0.148],
        [1.046, 0.39, 0.736, 0.083, 0.066],
        [1.21, 0.516, 0.472, 0],
      ],
      s,
      14,
    );
    stroke(
      brow,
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
      brow,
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
    stroke(
      p,
      bronze,
      [
        [0.42, 0.096, 0.85, 0.027],
        [0.69, 0.037, 1.042, 0.044],
        [1.061, 0.193, 0.742, 0.06],
        [1.38, 0.337, 0.218, 0],
      ],
      s,
    );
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
    // Sculpted sideburns and brow filigree. Each piece returns into
    // the socket instead of terminating in a hard edge.
    for (let i = 0; i < 3; i++) {
      const h = i * 0.081;
      stroke(
        p,
        i === 0 ? ivory : i === 1 ? gold : scale,
        [
          [0.31, -0.11 - h, 1.09, 0],
          [0.56, -0.045 - h, 0.994, 0.042],
          [0.954, 0.089 - h, 0.753, 0.067],
          [1.19, 0.287 - h, 0.505, 0.055],
          [1.43, 0.635 - h * 2, 0.19, 0],
        ],
        s,
      );
      stroke(
        brow,
        i === 1 ? bronze : brass,
        [
          [0.235 + i * 0.103, 0.225 + h, 1.113 - i * 0.04, 0],
          [0.36 + i * 0.212, 0.41 + i * 0.134, 1.075 - i * 0.18, 0.034],
          [0.965 + i * 0.202, 0.69 + i * 0.138, 0.66 - i * 0.265, 0.021],
          [1.62, 0.982, -0.072, 0],
        ],
        s,
      );
    }
    // Tusk, fangs and cheek barbs.
    stroke(
      p,
      brass,
      [
        [0.436, -0.196, 1.467, 0.132],
        [0.471, -0.353, 1.563, 0.147],
        [0.481, -0.55, 1.591, 0.109],
        [0.455, -0.817, 1.557, 0.063],
        [0.368, -1.083, 1.404, 0],
      ],
      s,
      12,
    );
    stroke(
      p,
      gold,
      [
        [0.414, -0.208, 1.508, 0.129],
        [0.469, -0.315, 1.552, 0.162],
        [0.477, -0.405, 1.566, 0.134],
      ],
      s,
      12,
    );
    stroke(
      p,
      ivory,
      [
        [0.509, -0.369, 1.691, 0.021],
        [0.511, -0.558, 1.686, 0.026],
        [0.482, -0.809, 1.611, 0.012],
        [0.368, -1.083, 1.404, 0],
      ],
      s,
    );
    stroke(
      p,
      0x501b26,
      [
        [0, -0.279, 1.659, 0.089],
        [0.191, -0.293, 1.662, 0.107],
        [0.375, -0.259, 1.583, 0.128],
        [0.508, -0.251, 1.269, 0.111],
      ],
      s,
      10,
    );
    for (let i = 0; i < 3; i++) {
      const x = 0.062 + i * 0.107,
        z = 1.688 - i * 0.033;
      stroke(
        p,
        ivory,
        [
          [x, -0.292, z, 0.062],
          [x, -0.359, z + 0.011, 0.055],
          [x, -0.451, z - 0.011, 0.042],
          [x - 0.025, -0.568 - 0.07 * (i % 2), z - 0.086, 0],
        ],
        s,
      );
    }
    stroke(
      p,
      0x451f2d,
      [
        [0.318, -0.257, 1.618, 0.117],
        [0.446, -0.263, 1.226, 0.128],
        [0.569, -0.237, 0.766, 0.119],
        [0.743, -0.321, 0.369, 0.144],
      ],
      s,
    );
    for (let i = 0; i < 5; i++) {
      const x = 0.355 + i * 0.072,
        z = 1.497 - i * 0.191;
      stroke(
        p,
        ivory,
        [
          [x, -0.226, z, 0.082],
          [x - 0.019, -0.434, z - 0.008, 0.073],
          [x - 0.019, -0.584 - 0.08 * (i % 2), z - 0.096, 0],
        ],
        s,
      );
    }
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
  muzzle.orb(bronze, 0, -0.092, 1.545, 0.615, 0.19, 0.244);
  muzzle.orb(ink, 0, -0.019, 1.714, 0.418, 0.18, 0.193);
  p.orb(ink, 0, -0.247, 1.557, 0.531, 0.148, 0.213);
  stroke(p, 0x32182a, [
    [0, -0.221, 0.367, 0.38, 0.28],
    [0, -0.22, 0.812, 0.458, 0.17],
    [0, -0.26, 1.388, 0.473, 0.123],
    [0, -0.305, 1.682, 0.379, 0.081],
  ]);
  stroke(p, ivory, [
    [0, 0.338, 0.665, 0.134, 0.077],
    [0, 0.339, 1.015, 0.281, 0.063],
    [0, 0.202, 1.48, 0.336, 0.094],
    [0, 0.027, 1.826, 0.104, 0.037],
  ]);
  for (const s of sides) {
    stroke(
      muzzle,
      ivory,
      [
        [0, -0.104, 1.891, 0.062],
        [0.189, 0.109, 1.809, 0.123],
        [0.45, 0.098, 1.53, 0.126],
        [0.57, 0.16, 1.245, 0],
      ],
      s,
    );
    stroke(
      muzzle,
      ink,
      [
        [0.084, -0.067, 1.92, 0],
        [0.245, 0.089, 1.868, 0.065, 0.059],
        [0.408, 0.139, 1.642, 0.03],
      ],
      s,
    );
    stroke(
      muzzle,
      brass,
      [
        [0.64, -0.223, 1.029, 0],
        [0.5, -0.213, 1.596, 0.114],
        [0.288, -0.204, 1.808, 0.092],
        [0, -0.257, 1.83, 0.068],
      ],
      s,
    );
  }
  const browPlate = brow.mesh(),
    lip = muzzle.mesh();
  skull.add(p.mesh(), lit.mesh(true), browPlate, lip);
  // The corrugator draws each brow towards the bridge while keeping
  // both horn roots attached to the crown. The muzzle curls at the lip.
  function muscle(mesh: T.Mesh, delta: (v: T.Vector3) => void) {
    const g = mesh.geometry;
    const rest = g.attributes.position;
    const offsets = new T.BufferAttribute(new Float32Array(rest.count * 3), 3);
    const v = xyz();
    for (let i = 0; i < rest.count; i++) {
      v.fromBufferAttribute(rest, i);
      delta(v);
      offsets.setXYZ(i, v.x, v.y, v.z);
    }
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [offsets];
    mesh.updateMorphTargets();
    return (amount: number) => {
      mesh.morphTargetInfluences![0] = amount;
    };
  }
  const scowl = muscle(browPlate, (v) => {
    const k = ease((v.z + 0.3) / 1.37);
    v.set(-0.038 * Math.sign(v.x) * k, -0.133 * k, 0.066 * k);
  });
  const snarl = muscle(lip, (v) => {
    const k = ease((v.z - 1.32) / 0.32);
    v.set(0.119 * v.x * k, (0.032 + 0.18 * Math.abs(v.x)) * k, 0.035 * k);
  });
  const jaw = joint(skull, 0, -0.39, 0.26);
  // Keep the throat in shadow under the blue rim light until the fire builds.
  stroke(lit, ink, [
    [0, 0.05, -0.257, 0.378, 0.26],
    [0, 0.109, 0.262, 0.611, 0.279],
    [0, 0.066, 0.893, 0.456, 0.157],
    [0, -0.02, 1.29, 0.358, 0.067],
  ]);
  jaw.add(lit.mesh(true));
  p.orb(0x291531, 0, 0.092, 0.531, 0.458, 0.178, 0.639);
  stroke(
    p,
    0x822241,
    [
      [0, 0.14, 0.107, 0.25, 0.09],
      [0, 0.173, 0.374, 0.38, 0.15],
      [0, 0.125, 0.798, 0.339, 0.132],
      [0, 0.073, 1.206, 0.206, 0.115],
      [0, 0.068, 1.32, 0.076, 0.024],
    ],
    1,
    12,
  );
  stroke(p, 0x3f0b22, [
    [0, 0.312, 0.272, 0.013],
    [0, 0.268, 0.714, 0.019],
    [0, 0.198, 1.121, 0.016],
    [0, 0.089, 1.322, 0],
  ]);
  for (const s of sides) {
    stroke(
      p,
      0x4d2030,
      [
        [0.543, 0.166, 0.246, 0.1],
        [0.397, 0.139, 0.847, 0.103],
        [0.236, 0.079, 1.212, 0.092],
        [0, 0.026, 1.38, 0.093],
      ],
      s,
    );
    stroke(
      p,
      0xa23350,
      [
        [0.037, 0.314, 0.363, 0.019],
        [0.094, 0.259, 0.818, 0.029],
        [0.053, 0.183, 1.193, 0.017],
        [0.018, 0.074, 1.31, 0],
      ],
      s,
    );
  }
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
        [0.11, -0.18, 1.43, 0.077],
        [0, -0.194, 1.422, 0.083],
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
    for (let i = 0; i < 5; i++) {
      const x = 0.086 + i * 0.095,
        z = 1.382 - i * 0.187;
      const h = 0.031 * i;
      stroke(
        p,
        ivory,
        [
          [x, 0.031 + h, z, 0.076],
          [x, 0.149 + h, z, 0.061],
          [x, 0.256 + h, z - 0.048, 0],
        ],
        s,
      );
    }
  }
  // The lower jaw terminates in a continuous lip under the lower fangs.
  stroke(
    p,
    jade,
    [
      [-0.55, -0.166, 1.115, 0.062],
      [-0.36, -0.112, 1.383, 0.097],
      [0, -0.109, 1.483, 0.115],
      [0.36, -0.112, 1.383, 0.097],
      [0.55, -0.166, 1.115, 0.062],
    ],
    1,
    10,
  );
  stroke(
    p,
    gold,
    [
      [-0.475, -0.133, 1.312, 0.034],
      [-0.31, -0.164, 1.446, 0.045],
      [0, -0.187, 1.555, 0.053],
      [0.31, -0.164, 1.446, 0.045],
      [0.475, -0.133, 1.312, 0.034],
    ],
    1,
    10,
  );
  jaw.add(p.mesh());
  const beard = joint(jaw, 0, -0.203, 1.342);
  // A layered beard following the chin's downward sweep.
  for (const s of sides) {
    stroke(
      p,
      petrol,
      [
        [0.026, -0.19, 1.258, 0.151],
        [0.15, -0.408, 1.151, 0.19],
        [0.263, -0.85, 0.969, 0.143],
        [0.37, -1.069, 0.61, 0],
      ],
      s,
    );
    for (let i = 0; i < 3; i++) {
      const a = i * 0.058;
      stroke(
        p,
        i === 1 ? gold : brass,
        [
          [0.216 + a, -0.187, 1.424 - 0.7 * a, 0.047],
          [0.137 + a, -0.367, 1.354 - a, 0.058],
          [0.072 + 1.29 * a, -0.71, 1.197 - 1.5 * a, 0.05],
          [0.022 + 1.12 * a, -1.02 + 1.1 * a, 1.266 - 2 * a, 0.024],
          [0.041 + 1.21 * a, -1.21 + 1.62 * a, 1.143 - 2.5 * a, 0],
        ],
        s,
      );
    }
    stroke(
      p,
      jade,
      [
        [0.38, -0.18, 1.36, 0.074],
        [0.459, -0.39, 1.144, 0.131],
        [0.668, -0.68, 0.71, 0.124],
        [0.74, -0.96, 0.29, 0],
      ],
      s,
    );
    stroke(
      p,
      brass,
      [
        [0.401, -0.22, 1.37, 0.021],
        [0.514, -0.41, 1.177, 0.056],
        [0.721, -0.69, 0.76, 0.043],
        [0.74, -0.96, 0.29, 0],
      ],
      s,
    );
  }
  const locks = p.mesh();
  locks.position.copy(beard.position).multiplyScalar(-1);
  beard.add(locks);
  // Keep the lower lip and beard above the deck when an interruption
  // blends a full gape with shoulder roll. Only project onto world Y.
  const surfaces: T.Mesh[] = [];
  jaw.traverse((node) => {
    if (node instanceof T.Mesh) surfaces.push(node);
  });
  function clearance() {
    jaw.updateWorldMatrix(true, true);
    let minimum = Infinity;
    for (const mesh of surfaces) {
      const e = mesh.matrixWorld.elements;
      const v = mesh.geometry.attributes.position.array;
      for (let i = 0; i < v.length; i += 3) {
        const y = e[1] * v[i] + e[5] * v[i + 1] + e[9] * v[i + 2] + e[13];
        if (y < minimum) minimum = y;
      }
    }
    const d = 0.07 - minimum;
    return d <= 0 ? 0 : d < 0.1 ? 5 * d * d : d - 0.05;
  }
  return { jaw, beard, scowl, snarl, clearance };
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
  // Rear-facing ossified guard feathers alternate with lighter vanes.
  for (let k = 0; k < 5; k++) {
    const a = (k - 1.37) * 0.619,
      x = cos(a),
      y = sin(a),
      r = k % 2 ? 1.54 : 1.875;
    stroke(
      p,
      k % 2 ? bronze : gold,
      [
        [0.24 * x, 0.17 * y, -0.04, 0.095],
        [0.73 * x, 0.72 * y, -0.11, 0.101, 0.064],
        [1.33 * x, 1.21 * y + 0.036, -0.49, 0.147, 0.056],
        [r * x, r * y + 0.185, -1.029, 0.072, 0.042],
        [(r + 0.22) * x, (r + 0.09) * y + 0.43, -1.504, 0],
      ],
      s,
    );
    stroke(
      p,
      k % 2 ? jade : ivory,
      [
        [0.41 * x, 0.398 * y, -0.011, 0.036],
        [0.83 * x, 0.786 * y + 0.026, -0.122, 0.051],
        [1.328 * x, 1.266 * y + 0.061, -0.492, 0.077],
        [(r + 0.14) * x, r * y + 0.281, -1.18, 0],
      ],
      s,
    );
  }
  fan.scale.set(1.31, 1.14, 0.8);
  fan.add(p.mesh(), l.mesh(true));
  const whisker = joint(skull, 0.51 * s, -0.146, 1.551);
  stroke(
    p,
    gold,
    [
      [0, 0, 0, 0.09],
      [0.58, -0.065, 0.31, 0.073],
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
      [0.58, -0.028, 0.35, 0.039],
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
function scales(compact: boolean) {
  const coords: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const tint = new T.Color();
  const angles = compact
      ? [-0.301, -0.27, 0, 0.27, 0.301]
      : [-0.301, -0.275, -0.145, 0, 0.145, 0.275, 0.301],
    layers = compact ? [0, 0.48, 0.925, 1] : [0, 0.25, 0.55, 0.82, 0.96, 1];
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
  const full = scales(false),
    compact = scales(true);
  p.add(new T.SphereGeometry(0.937, 9, 6), petrol, 0, 0, 0);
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
  const common = p.pieces.slice();
  p.pieces.push(full);
  // Reuse the same instance matrices, materials and draw calls in portrait.
  const cheap = new Parts();
  cheap.pieces = common.map((g) => g.clone());
  cheap.pieces.push(compact);
  const body = make(p.mesh()),
    lit = make(l.mesh(true));
  const detail = body.geometry,
    portrait = cheap.mesh().geometry;
  return { body, lit, detail, portrait, meshes: [body, lit] };
}

// Long swept vanes at the tip follow the direction of the last few
// vertebrae. Each section has a gold spine and translucent-looking keel.
function tailFin(parent: T.Group) {
  const fin = joint(parent),
    p = new Parts(),
    lit = new Parts();
  for (let k = -3; k <= 3; k++) {
    const a = k * 0.32,
      x = sin(a) * 0.47,
      y = sin(a) * 0.914;
    const l = 2.81 - 0.24 * Math.abs(k) + 0.38 * cos(k * 3);
    stroke(p, k % 2 ? scale : petrol, [
      [0, 0, 0, 0.091],
      [x * 0.41, y * 0.41, 0.49, 0.139, 0.166],
      [x, y, l * 0.61, 0.177, 0.145],
      [x * 1.21, y * 1.21 + 0.14, l * 0.83, 0.119, 0.087],
      [x * 1.34, y * 1.37 + 0.39, l, 0],
    ]);
    stroke(p, k % 2 ? patina : gold, [
      [-0.04, 0, 0.225, 0.028],
      [x * 0.5 - 0.129, y * 0.53, 0.598, 0.052],
      [x - 0.166, y, l * 0.61, 0.039],
      [x * 1.23 - 0.079, y * 1.27 + 0.21, l * 0.89, 0.017],
      [x * 1.34, y * 1.37 + 0.39, l, 0],
    ]);
    stroke(lit, ice, [
      [0.063, 0, 0.185, 0.017],
      [x * 0.59 + 0.153, y * 0.59, 0.749, 0.037],
      [x + 0.167, y, l * 0.61, 0.029],
      [x * 1.31, y * 1.32 + 0.24, l * 0.94, 0],
    ]);
  }
  fin.add(p.mesh(), lit.mesh(true));
  return fin;
}

function paw(parent: T.Group, s: number) {
  const shoulder = joint(parent),
    elbow = joint(parent),
    wrist = joint(parent),
    skin = sinew(parent),
    p = new Parts();
  // Overlapping spurs sit over the scapula, free of the wrist roll.
  for (let i = 0; i < 3; i++) {
    const x = i * 0.235;
    stroke(
      p,
      i === 1 ? scale : jade,
      [
        [x, 0.1, 0, 0.24, 0.27],
        [x + 0.27, 0.26, -0.25, 0.27, 0.24],
        [x + 0.57, 0.48, -0.62, 0.17, 0.135],
        [x + 0.81, 0.79 - i * 0.15, -1.18, 0],
      ],
      s,
    );
    stroke(
      p,
      i === 2 ? brass : gold,
      [
        [x, 0.26, 0.09, 0.043],
        [x + 0.25, 0.435, -0.21, 0.081],
        [x + 0.56, 0.598, -0.575, 0.075],
        [x + 0.81, 0.79 - i * 0.15, -1.18, 0],
      ],
      s,
    );
  }
  shoulder.add(p.mesh());
  p.orb(scale, 0, 0, 0, 0.32, 0.32, 0.33);
  stroke(
    p,
    bronze,
    [
      [0, 0.03, 0.11, 0.29],
      [0.15, 0.08, -0.19, 0.23],
      [0.34, 0.165, -0.51, 0.119],
      [0.41, 0.26, -0.78, 0],
    ],
    s,
  );
  stroke(
    p,
    gold,
    [
      [0.21, 0.05, 0.134, 0.042],
      [0.335, 0.07, -0.15, 0.083],
      [0.431, 0.17, -0.51, 0.039],
      [0.41, 0.26, -0.78, 0],
    ],
    s,
  );
  elbow.add(p.mesh());
  wrist.scale.setScalar(1.16);
  p.orb(petrol, 0, 0, 0.16, 0.41, 0.222, 0.45);
  // Gilt scutes hinge over the extensor tendons.
  for (let i = 0; i < 3; i++) {
    const z = 0.175 - i * 0.12,
      r = 0.29 - i * 0.036;
    stroke(p, i === 2 ? gold : jade, [
      [-r, 0.08, z, 0.024],
      [-r * 0.54, 0.195, z, 0.085],
      [0, 0.204, z + 0.076, 0.074],
      [r * 0.54, 0.195, z, 0.085],
      [r, 0.08, z, 0.024],
    ]);
  }
  p.orb(scale, 0, 0.076, 0.07, 0.33, 0.166, 0.29);
  const palmPieces = p.pieces;
  p.pieces = [];
  const digits = [] as { pivot: T.Group; tip: T.Vector3; i: number }[];
  for (const i of [-1, 0, 1]) {
    const x = i * 0.253 * s,
      dx = i * 0.121 * s,
      z = 0.313 - 0.113 * Math.abs(i);
    stroke(p, jade, [
      [x * 0.47, 0.15, -0.026, 0.126],
      [x, 0.122, z, 0.155],
      [x + dx, 0.045, z + 0.38, 0.14],
      [x + 1.39 * dx, -0.05, z + 0.53, 0.093],
    ]);
    stroke(p, gold, [
      [x * 0.47, 0.16, -0.076, 0.044],
      [x, 0.259, z, 0.068],
      [x + dx, 0.164, z + 0.385, 0.07],
      [x + 1.39 * dx, 0.014, z + 0.558, 0.031],
    ]);
    stroke(
      p,
      ivory,
      [
        [x + dx, 0.037, z + 0.34, 0.119],
        [x + dx * 1.4, -0.081, z + 0.59, 0.115],
        [x + dx * 1.6, -0.29, z + 0.69, 0.063],
        [x + dx * 1.38, -0.54, z + 0.59, 0],
      ],
      1,
      10,
    );
    const pivot = joint(wrist, x * 0.64, 0.08, 0.09),
      digit = p.mesh();
    digit.position.copy(pivot.position).negate();
    pivot.add(digit);
    digits.push({ pivot, tip: xyz(x + dx * 1.38, -0.54, z + 0.59).sub(pivot.position), i });
  }
  stroke(p, bronze, [
    [-s * 0.25, 0.01, 0.01, 0.148],
    [-s * 0.47, -0.06, 0.22, 0.119],
    [-s * 0.56, -0.21, 0.32, 0.11],
  ]);
  stroke(p, ivory, [
    [-s * 0.54, -0.16, 0.29, 0.112],
    [-s * 0.54, -0.31, 0.42, 0.073],
    [-s * 0.45, -0.43, 0.47, 0],
  ]);
  p.pieces.push(...palmPieces);
  wrist.add(p.mesh());
  const tip = xyz(),
    thumb = xyz(-s * 0.45, -0.43, 0.47),
    axis = xyz(),
    pole = xyz();
  function plant(
    t: number,
    home: number,
    phone: number,
    step: number,
    reach: number,
    raise: number,
    load: number,
    hit: number,
    stun: number,
    dead: number,
  ) {
    const center = parent.position;
    // Transfer weight across the chest before lifting the unloaded side.
    const air = sat(raise + step);
    wrist.rotation.set(
      0.32 * air - 0.47 * reach,
      0.195 * s + 0.32 * s * raise,
      s * (0.42 * air - 0.36 * reach),
      "YXZ",
    );
    let heel = tip.copy(thumb).applyQuaternion(wrist.quaternion).y;
    for (const { pivot, i, tip: point } of digits) {
      pivot.rotation.set(
        (0.4 + 0.14 * sin(t * 5 + i)) * air - 0.48 * reach,
        -s * i * (0.12 * air + 0.12 * reach),
        0,
      );
      tip
        .copy(point)
        .applyQuaternion(pivot.quaternion)
        .add(pivot.position)
        .applyQuaternion(wrist.quaternion);
      heel = Math.min(heel, tip.y);
    }
    wrist.position
      .set(
        s * (2.62 - phone * 0.58 + step * 0.23 + raise * 0.35 + reach * 0.26) +
          center.x * sat(raise + reach),
        0.043 - heel * wrist.scale.y + raise * 2.08 + step * 0.45 + reach * 0.57,
        home +
          1.33 +
          step * 0.38 -
          raise * 0.89 +
          (center.z - home) * sat(raise + reach) -
          reach * 1.33,
      )
      .sub(center);
    shoulder.position.set(
      s * (0.49 + 0.14 * load),
      -0.29 - 0.18 * load + 0.17 * raise + 0.42 * dead,
      -0.77 + 0.19 * load - 0.14 * reach,
    );
    shoulder.rotation.set(
      -0.37 * raise + 0.22 * load,
      0.23 * s * reach,
      s * (0.25 * raise - 0.29 * load + 0.1 * hit),
    );
    axis.subVectors(wrist.position, shoulder.position);
    const length = axis.length();
    axis.normalize();
    // Two bone reach. A slight bend at full extension keeps the
    // pole well defined when a long bite stretches the foreleg.
    const humerus = 1.91,
      forearm = 1.85;
    const along =
      (length * length + humerus * humerus - forearm * forearm) / (2 * Math.max(0.1, length));
    const bend = Math.sqrt(Math.max(0.025, humerus * humerus - along * along));
    pole.set(s * 1.24, 0.18 - 0.3 * stun + 0.21 * hit, -0.9 + 0.21 * reach);
    pole.addScaledVector(axis, -axis.dot(pole)).normalize();
    elbow.position
      .copy(shoulder.position)
      .addScaledVector(axis, along)
      .addScaledVector(pole, bend);
    elbow.position.y = Math.max(0.392 - center.y, elbow.position.y);
    elbow.rotation.set(-0.28 * raise, 0.31 * s * reach, s * (0.43 * raise - 0.19 * load));
    skin(shoulder.position, elbow.position, wrist.position, sat(0.58 * bend + 0.48 * load), 0);
  }
  return { s, shoulder, elbow, wrist, plant };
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
      colors.push(0, 1, 1, 0);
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
  geo.setAttribute("core", new T.Float32BufferAttribute(colors, 1));
  geo.setIndex(indices);
  const m = new T.ShaderMaterial({
    forceSinglePass: true,
    side: T.DoubleSide,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { power: { value: 0 } },
    vertexShader: `
      attribute float core;
      varying float spark;
      void main(){
        spark=core;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform float power;
      varying float spark;
      void main(){
        float heat=smoothstep(.8,1.,spark);
        vec3 hue=mix(vec3(.006,.51,1.),vec3(.88,1.,1.),heat);
        gl_FragColor=vec4(hue,power*(heat+.67*spark*spark));
      }
    `,
  });
  const current = new T.Mesh(geo, m);
  current.frustumCulled = false;
  skull.add(current);
  const point = xyz(),
    tangent = xyz();
  const widths = [-0.154, -0.007, 0.007, 0.154];
  return (t: number, energy: number, reduce: boolean) => {
    current.visible = energy > 0.03;
    if (!current.visible) return;
    m.uniforms.power.value = sat(energy * 1.38);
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
          const r = w * size * (0.64 + 0.36 * cos(n)) * (k < 2 ? ease(u / 0.35) : 1);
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
  private face = mask(this.skull);
  private jaw = this.face.jaw;
  private mane = sides.map((s) => ruff(this.skull, s));
  private throat = sinew(this.neck, true);
  private nape = xyz();
  private sternum = xyz();
  private throatEnd = xyz();
  private limbs = sides.map((s) => paw(this.neck, s));
  private nodes = sides.map(() => conductor(this.root));
  private body = spine(this.root);
  private fin = tailFin(this.root);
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
  readonly muzzle = xyz();
  private aura = new Aura();
  private wind = new Gale(this.aura);
  private shield = new WardingVeil(this.aura);
  private shadows = new Shadows();
  private handPoint = xyz();
  private lastAge = -1;
  private windup = 0;
  private shock = 0;
  private follow = new Float32Array(9);
  private heading = 0;
  private daze = 0;
  constructor() {
    this.root.add(this.shadows.mesh);
    this.skull.add(this.heart, this.wind.mesh, this.shield.mesh);
    this.heart.position.set(0, -0.54, 1.34);
    const lacquer = weatheredMetal();
    const flexible = lacquer.clone();
    const light = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
    const filament = light.clone();
    this.aura.coat(lacquer);
    this.aura.coat(flexible, true);
    this.aura.coat(light);
    this.aura.coat(filament, true);
    this.body.body.material = lacquer;
    this.body.lit.material = light;
    this.fin.children.forEach((o, i) => {
      if (o instanceof T.Mesh) o.material = i ? filament : flexible;
    });
    this.neck.traverse((o) => {
      if (!(o instanceof T.Mesh) || !o.material.vertexColors || o.material.transparent) return;
      const moving = this.mane.some(
        ({ whisker, fan }) => o.parent === whisker || o.parent === fan,
      );
      if (o.material instanceof T.MeshPhongMaterial) o.material = moving ? flexible : lacquer;
      if (o.material instanceof T.MeshBasicMaterial) o.material = moving ? filament : light;
    });
  }

  update(storm: Storm, bounds: Bounds, reduce: boolean, introTime = 0, finale = 0) {
    const { head: h, charge, beam, collapse, exposed } = storm;
    const t = storm.age + introTime;
    const dead = ease((collapse - 0.23) / 0.68),
      rage = storm.rage ? ease((1 - storm.surge) / 0.69) : 0;
    // Hold the last pose during hit stop. The simulation may clear an
    // attack instantly on a successful parry or an exposed countercut.
    const dt = storm.age < this.lastAge ? 1 : storm.age - this.lastAge;
    this.lastAge = storm.age;
    const stun = (this.daze = Math.max(
      this.daze - dt * 6.8,
      ease(exposed / 0.32) * ease((1.55 - exposed) / 0.29),
    ));
    const hitTime = 1 - sat(h.hit / 0.35);
    // A second cut can restart the hit timer during the previous recoil.
    // Bleed that impulse into the next one instead of resetting the pose.
    const hit = (this.shock = Math.max(
      this.shock - 6.1 * dt,
      ease(hitTime / 0.37) * (1 - ease((hitTime - 0.37) / 0.63)),
    ));
    const post = beam?.fired ? sat((beam.time - beam.delay) / 0.32) : 0;
    const coil = (this.windup = Math.max(
      this.windup - dt * 6.8,
      beam?.fired ? 1 - ease(post / 0.51) : charge,
    ));
    const flash = sin(PI * post ** 0.69);
    const power = sat(coil ** 2 + flash),
      amp = reduce ? 0.23 : 1;
    const surge = sin(PI * storm.surge);
    const phone = ease((7 - bounds.x) / 3);
    this.body.body.geometry = phone > 0.53 ? this.body.portrait : this.body.detail;
    const bite = storm.bite?.progress ?? 0;
    // Bunch the torso, throw both claws behind the head, then snap and brake.
    const rear = ease(bite / 0.46) * (1 - ease((bite - 0.55) / 0.2));
    const snap = ease((bite - 0.55) / 0.2) * (1 - ease((bite - 0.78) / 0.22));
    this.shield.update(storm.shielded && !collapse, dt, t * amp, snap);
    const gape = ease((bite - 0.19) / 0.35) * (1 - ease((bite - 0.68) / 0.08));
    const recoil = ease((bite - 0.76) / 0.07) * (1 - ease((bite - 0.85) / 0.15));
    const roar = ease(-introTime / 0.47) * (1 - ease((-introTime - 0.67) / 0.37));
    const cry = ease(collapse / 0.22) * (1 - ease((collapse - 0.23) / 0.36));
    const still = (1 - snap) * (1 - stun) * (1 - coil * 0.85) * (1 - dead);
    const sway = amp * still;
    const x = h.x + 0.44 * sin(t * 1.87) * sway + 0.68 * hit + 0.33 * rear - 0.81 * dead,
      y =
        2.12 +
        0.175 * sin(t * 2.7) * sway -
        0.322 * stun +
        0.44 * hit +
        0.53 * coil -
        0.28 * flash +
        1.24 * rear -
        0.079 * snap +
        0.69 * surge +
        0.86 * cry -
        1.64 * dead;
    const z =
      h.z +
      0.25 * cos(t * 1.63) * sway -
      0.59 * coil -
      0.54 * hit +
      0.41 * flash -
      0.84 * rear +
      0.32 * stun +
      0.27 * dead;
    this.neck.position.set(x, y, z);
    this.neck.visible = collapse < 1.06;
    const target = Math.atan2(sin(h.face), Math.max(0.15, cos(h.face)));
    const facing = (this.heading +=
      (target - this.heading) * (dt > 0.2 ? 1 : 1 - Math.exp(-16 * dt)));
    const yaw =
      facing * 0.71 * (1 - snap) +
      Math.atan2(sin(h.face), cos(h.face)) * snap +
      0.19 * sin(t * 1.43 + 0.5) * sway -
      0.34 * rear +
      0.51 * hit -
      0.45 * stun -
      0.31 * roar -
      0.62 * dead;
    const pitch =
      -0.43 -
      0.22 * phone * (1 - roar) +
      0.26 * coil +
      0.33 * flash -
      0.32 * hit +
      0.36 * stun -
      0.38 * surge -
      0.4 * rear -
      0.44 * cry +
      1.03 * dead;
    this.skull.scale.setScalar(1.265 - 0.107 * phone);
    this.skull.rotation.set(
      pitch + (0.1 - pitch) * snap + 0.054 * sin(t * 2.73) * sway - 0.18 * recoil,
      yaw,
      0.147 * sin(t * 2) * sway +
        0.31 * rear -
        0.24 * recoil +
        0.28 * stun -
        0.38 * hit +
        0.94 * dead,
      "YXZ",
    );
    this.jaw.rotation.x =
      0.045 +
      (1 - snap) *
        (0.19 +
          0.115 * sin(t * 4) * still +
          0.51 * coil +
          0.48 * flash +
          0.49 * hit +
          0.61 * surge -
          0.07 * stun +
          0.48 * roar +
          0.74 * cry) +
      0.92 * gape +
      0.32 * recoil;
    this.face.beard.rotation.x =
      0.069 * cos(t * 3.1) * sway +
      0.86 * stun +
      1.31 * snap +
      0.29 * flash +
      0.31 * hit +
      0.94 * dead;
    if (y < 2.8) this.neck.position.y += this.face.clearance();
    this.aura.age.value = t * amp;
    this.aura.charge.value = sat(power + 0.37 * gape + 0.6 * surge);
    this.aura.impact.value = hit;
    const blink = ease((sin(t * 1.76 - 1.16) - 0.986) / 0.014) * still;
    this.aura.blink.value = sat(0.68 * stun + 0.52 * hit + 0.9 * dead + blink);
    this.face.scowl(
      0.21 * rage +
        0.52 * rear +
        0.47 * coil +
        0.62 * hit +
        0.71 * this.aura.blink.value -
        0.41 * flash -
        0.24 * roar,
    );
    this.face.snarl(
      0.26 + 0.29 * sin(t * 3.71) * sway + 0.81 * gape + 0.87 * power + 0.57 * hit + 0.52 * cry,
    );
    this.aura.gaze.value = sin(facing - yaw);
    this.aura.surge.value = rage;
    this.aura.death.value = ease((collapse - 0.19) / 0.86);
    this.wind.kick.value = snap + flash + hit * 0.76;
    this.heart.scale.setScalar((power * 1.04 + 0.53 * surge) * (1 - dead));
    this.heart.visible = this.heart.scale.x > 0.08;
    this.breath.material.opacity =
      (0.046 + power * 1.72 + 0.81 * surge + 0.34 * gape) * (1 - dead);
    this.lightning(
      t,
      (power + surge + rage * 0.24 + gape * 0.42 + cry) * (1 - stun) * (1 - dead),
      reduce,
    );
    for (const eye of this.eyes)
      eye.material.opacity = (1 - stun) * (1 - dead) * (1 - blink) * (0.63 + rage * 0.32 + coil);
    for (const { s, fan, whisker } of this.mane) {
      fan.rotation.set(
        0.21 * cos(t * 3 + s) * sway + 0.28 * hit,
        -s * (0.18 + rage * 0.21 + power * 0.114 + surge * 0.21 + 0.32 * snap),
        s * (0.16 * sin(t * 4) * sway + 0.21 * rear),
      );
      whisker.rotation.set(
        0.32 * sin(t * 2.9 + s) * amp + 0.34 * hit - 0.26 * coil,
        0.19 * cos(t * 1.73) * amp + s * (0.4 * snap + 0.19 * flash),
        s * (0.123 * sin(t * 3.1 + s) * amp + 0.17 * coil - 0.22 * hit - 0.31 * stun),
      );
    }
    this.shadows.start();
    const shade = 1 - ease((collapse - 0.36) / 0.36);
    this.shadows.mesh.visible = shade > 0;
    if (shade) this.shadows.stamp(x, z + 0.31, 4.46 * shade, 3.21 * shade);
    const transfer = sin(t * 2.17);
    for (const { s, wrist, plant } of this.limbs) {
      const step =
        ease((s * transfer - 0.17) / 0.83) * sway * (1 - rear) * (1 - surge) * (1 - hit);
      const raise = rear * 0.99 + coil * (0.59 + s * 0.16) + surge * 0.76 + cry * 0.58;
      const load = sat(
        stun +
          0.42 * recoil +
          0.41 * flash +
          0.53 * hit +
          0.38 * (1 - step) * (1 - s * transfer) * still,
      );
      plant(t * amp, -bounds.z * 0.48, phone, step, snap, raise, load, hit, stun, dead);
      wrist.localToWorld(this.handPoint.set(0, 0, 0.55));
      const extent = shade * (1.24 + 0.29 * this.handPoint.y);
      if (shade) this.shadows.stamp(this.handPoint.x, this.handPoint.z, extent, extent * 1.24);
    }
    this.skull.localToWorld(this.muzzle.set(0, -0.51, 1.73));
    for (let i = 0; i < 2; i++) {
      const u = storm.nodes[i];
      const locked = storm.guarded === u.id;
      this.nodes[i](
        u,
        locked,
        t,
        Math.max(collapse, finale * 0.62),
        !locked && storm.lastNode === u.id ? storm.linkTime : 0,
      );
    }
    // The high loop to the left carries most of his weight. Running the
    // wave through to the tail lets it keep turning even as he settles.
    const w = Math.min(10.5, bounds.x * 0.88),
      b = bounds.z;
    const drift = amp * sin(t * 1.39),
      turn = amp * cos(t * 1.39);
    const lift = coil * 0.83 + surge * 0.71 + rear * 1.13 + cry - 0.49 * stun;
    const p = this.path.points;
    const follow = this.follow;
    follow[0] = lift + 0.54 * hit - 0.64 * flash - 0.78 * snap;
    // A traveling compression wave. Each joint integrates the preceding
    // joint's load with the distal tail taking longer to settle.
    for (let i = 8; i > 0; i--)
      follow[i] =
        dt > 0.2
          ? follow[0]
          : follow[i] + (follow[i - 1] - follow[i]) * (1 - Math.exp(-dt * (21 - i)));
    this.nape.set(0, -0.18, -0.32).applyQuaternion(this.skull.quaternion);
    this.sternum.set(-0.26 * sin(yaw), -0.32 - 0.21 * stun + 0.072 * transfer * sway, -1.1);
    this.throatEnd.set(
      -0.46 * sin(yaw) - 0.48,
      -0.64 - 0.31 * rear - 0.23 * snap,
      -1.84 - 0.59 * snap,
    );
    this.throat(
      this.nape,
      this.sternum,
      this.throatEnd,
      t * 5 * amp,
      0.28 * amp * sin(t * 2.93) + 0.81 * coil + 0.59 * cry + 0.59 * gape + 0.26 * hit,
    );
    p[0].copy(this.throatEnd).add(this.neck.position);
    p[1].set(
      -w * (0.39 + 0.07 * turn) + x * 0.38,
      1.04 + 0.21 * turn + lift * 0.42,
      -b * 0.71 + snap * 0.68,
    );
    p[2].set(
      -w * (0.81 + 0.094 * drift),
      1.38 + 0.43 * turn + lift * 0.58,
      -b * (0.39 + 0.124 * turn),
    );
    p[3].set(-w * (0.96 - 0.054 * turn), 2.14 + 0.52 * drift + lift, -b * (0.94 + 0.14 * drift));
    p[4].set(-w * (0.53 - 0.133 * drift), 2.57 + 0.62 * turn + lift, -b * 1.31);
    p[5].set(w * 0.11, 0.49 + 0.26 * drift, -b * 1.27);
    p[6].set(
      w * (0.79 + 0.1 * turn),
      1.14 - 0.39 * turn + lift * 0.51,
      -b * (1.14 - 0.13 * turn),
    );
    p[7].set(
      w * (0.93 + 0.081 * drift),
      1.19 + 0.36 * drift + lift * 0.81,
      -b * (0.51 + 0.15 * drift),
    );
    p[8].set(w * (0.57 + 0.144 * turn), 2.11 - 0.74 * turn + lift, -b * (0.597 - 0.135 * drift));
    for (let i = 1; i <= 8; i++) {
      const delay = follow[i] - lift;
      const strength =
        i === 1 ? 0.42 : i === 2 ? 0.58 : i === 6 ? 0.51 : i === 7 ? 0.81 : i === 5 ? 0.23 : 1;
      p[i].y += (i === 5 ? follow[i] : delay) * strength * amp;
      p[i].z += (follow[i - 1] - follow[i]) * (0.55 + i * 0.157) * amp;
    }
    this.path.updateArcLengths();
    for (let i = 0; i <= count; i++) {
      const q = i / count,
        point = this.path.getPointAt(q, this.centers[i]);
      const fall = ease((collapse - 0.14 - q * 0.59) / 0.54);
      const wave = amp * ease(q / 0.135);
      point.y += (0.24 * sin(t * 3 - q * 11) + 0.138 * sin(t * 6 - q * 16)) * wave - 2.41 * fall;
      point.z += (0.43 * cos(t * 2 - q * 14) + q * 0.42 * sin(t * 3 - q * 16)) * wave;
    }
    const bone = this.bone;
    const fin = this.fin;
    fin.position.copy(this.centers[count - 3]);
    fin.lookAt(this.centers[count]);
    fin.rotateZ((0.47 * sin(t * 2) + 0.58 * (follow[6] - follow[8])) * amp);
    fin.rotateY(0.28 * cos(t * 3.46) * amp);
    fin.rotateX(0.17 * sin(t * 2.15) * amp - 0.21);
    fin.scale.setScalar(1 - 0.26 * phone);
    fin.visible = collapse < 1.06;
    for (let i = 0; i < count; i++) {
      const q = i / count,
        from = this.centers[i],
        to = this.centers[i + 1];
      bone.position.copy(from);
      bone.lookAt(to);
      bone.rotateZ(0.36 * sin(q * 21 - t * 2.66) * amp + 0.27 * turn);
      const fall = ease((collapse - 0.14 - q * 0.59) / 0.54);
      const radius =
        (0.957 - 0.17 * q - 0.21 * phone) *
        (1 - 0.967 * ease((q - 0.72) / 0.3)) *
        (1 + 0.07 * sin(t * 4 - q * 15) * amp + 0.119 * coil + 0.073 * rage);
      const length = from.distanceTo(to);
      if (i % 3 === 0 && shade > 0) {
        const footprint = radius * shade;
        this.shadows.stamp(from.x, from.z, 3.28 * footprint, 3.07 * footprint);
      }
      bone.scale.set(radius, radius, length * 1.42);
      bone.updateMatrix();
      for (const mesh of this.body.meshes) mesh.setMatrixAt(i, bone.matrix);
      const crest = sat(1 - Math.abs(q + charge - 1) * 6) * charge;
      const energy = (0.36 + rage * 0.33 + crest * 2 + flash + surge) * (1 - fall);
      this.body.lit.setColorAt(i, this.pulse.setScalar(energy));
    }
    for (const mesh of this.body.meshes) mesh.instanceMatrix.needsUpdate = true;
    this.body.lit.instanceColor!.needsUpdate = true;
  }
}
