import { Bone, type BufferGeometry } from "three";
import type { RigEngine, Profile } from "./wasm-rig.ts";
import { defaultMotion } from "./rig-motion.ts";
import {
  appendWasmMesh,
  flow,
  makeRig,
  materials,
  secondaryJoint,
  finishRig,
  orb,
  sweep,
  plate,
  type Rig,
  type Point,
  type Section,
} from "./model-kit.ts";

const gold = 0xebb24e,
  bronze = 0xa66a32,
  midnight = 0x171526,
  steel = 0x38445b,
  ivory = 0xfff2d2,
  ash = 0x423243,
  scarlet = 0xe12e30,
  crimson = 0xa3132b,
  fire = 0xff680e,
  lilac = 0xbf9fe8,
  violet = 0x703b91,
  frost = 0x73eeff,
  white = 0xfffff4,
  teal = 0x116a72,
  emerald = 0x2affa5;
const { sin, cos, PI } = Math;
const both = (r: Rig) => [
  { a: r.arm, e: r.elbow, h: r.hand, t: r.thigh, k: r.knee, f: r.foot, s: 1 },
  {
    a: r.offArm,
    e: r.offElbow,
    h: r.offHand,
    t: r.offThigh,
    k: r.offKnee,
    f: r.offFoot,
    s: -1,
  },
];
function trim(
  b: Bone,
  y: number,
  radius: number,
  hue: number,
  width = 0.009,
  gloss = 0.85,
) {
  sweep(
    b,
    hue,
    [
      [0, y + width / 2, 0, radius],
      [0, y - width / 2, 0, radius],
    ],
    10,
    gloss,
    false,
  );
}
function line(
  b: Bone,
  hue: number,
  width: number,
  points: Point[],
  gloss = 0,
  sides = 6,
) {
  sweep(
    b,
    hue,
    points.map(([x, y, z]) => [x, y, z, width]),
    sides,
    gloss,
    false,
  );
}
function rosette(
  b: Bone,
  x: number,
  y: number,
  z: number,
  size: number,
  hue: number,
) {
  for (let i = 0; i < 7; i++) {
    const a = (i * PI * 2) / 7,
      dx = cos(a) * size,
      dy = sin(a) * size;
    sweep(
      b,
      hue,
      [
        [x, y, z, 0.004],
        [x + dx * 0.6, y + dy * 0.6, z + 0.005, size * 0.21, 0.006],
        [x + dx, y + dy, z, 0.003],
      ],
      5,
      0.78,
      false,
    );
  }
  orb(b, ivory, [x, y, z + 0.006], [size * 0.2, size * 0.2, 0.008], 0.9, false);
}
// The stage animates named Three bones and shares the geometry across pooled
// actors. Resolve the palette after all the secondary joints have been added.
type Surface = Omit<Profile, "bone" | "joints"> & {
  shape?: "addLoft" | "addRibbon" | "addShell" | "addBlade";
  bone?: Bone;
  joints?: [number, number, Bone][];
  // Additional joints for surfaces with varying weights across their width.
  crossJoints?: Bone[];
  sculpt?: (mesh: BufferGeometry) => void;
};
const parts = new WeakMap<Bone, Surface[]>();
function surface(origin: Bone, profile: Surface) {
  const list = parts.get(origin) ?? [];
  list.push(profile);
  parts.set(origin, list);
}

function assemble(r: Rig, engine: RigEngine) {
  r.root.updateMatrixWorld(true);
  r.root.traverse((origin) => {
    if (!(origin instanceof Bone)) return;
    for (const {
      shape = "addLoft",
      bone = origin,
      joints,
      crossJoints,
      sculpt,
      ...profile
    } of parts.get(origin) ?? []) {
      // Each local profile has its own palette. Slot zero is its anchor.
      const bindings: Record<number, Bone> = { 0: bone };
      const raw = engine
        .beginMesh()
        [shape]({
          ...profile,
          bone: 0,
          joints: joints?.map(([start, end, next], i) => {
            bindings[i + 1] = next;
            return [start, end, i + 1];
          }),
        })
        .finishMesh();
      crossJoints?.forEach((next, i) => {
        bindings[1 + (joints?.length ?? 0) + i] = next;
      });
      sculpt?.(raw);
      appendWasmMesh(r, raw.applyMatrix4(origin.matrixWorld), bindings);
    }
    parts.delete(origin);
  });
  return finishRig(r);
}

// A single skin follows the whole chain, even across a tight tail curl.
function stream(
  parent: Bone,
  name: string,
  path: Section[],
  hue: number,
  hem: number,
  gain: number,
  thorns = false,
) {
  let joint = parent;
  const joints: Surface["joints"] = [];
  for (let i = 0; i < 3; i++) {
    const [x, y, z] = path[2 * i + 2];
    const [ox, oy, oz] = i ? path[2 * i] : [0, 0, 0];
    if (thorns) {
      const [a, b, c, w] = path[2 * i + 1],
        d = i % 2 ? 1 : -1;
      sweep(
        joint,
        crimson,
        [
          [a - ox, b - oy, c - oz, w * 0.89],
          [a - ox - 0.016, b - oy + d * 0.046, c - oz, 0.015],
          [a - ox + 0.012, b - oy + d * 0.088, c - oz, 0],
        ],
        5,
        0.47,
        false,
      );
    }
    joint = secondaryJoint(joint, name + i, [x - ox, y - oy, z - oz]);
    joint.userData.flex = [i + 1, gain, Math.sign(z) || 1];
    joints.push([(i + 0.32) / 3, (i + 1) / 3, joint]);
  }
  surface(parent, {
    color: hue,
    joints,
    sides: 16,
    steps: 6,
    gloss: thorns ? 0.24 : 0.12,
    sections: path.map(([x, y, z, w, d]) => [x, y, z, w, d ?? w]),
  });
  surface(parent, {
    color: hem,
    joints,
    sides: 6,
    steps: 6,
    gloss: 0.59,
    sections: path.map(([x, y, z, w, d]) => [
      x,
      y - w * 0.63,
      z + (d ?? w) * 0.8,
      Math.min(0.004, w),
      0.004,
    ]),
  });
  return joint;
}

function crimsonMantle(r: Rig, hue: number, lining: number, span: number) {
  for (const s of [-1, 1]) {
    sweep(
      r.scarf,
      hue,
      [
        [0.062, 0.001, s * 0.087, 0.014],
        [0.007, 0.009, s * 0.104, 0.022],
        [-0.054, -0.033, s * 0.087, 0.019],
        [-0.094, -0.06, s * 0.044, 0.007],
      ],
      6,
      0.15,
      false,
      { material: "cloth" },
    );
  }

  // One continuous sheet. The two selvages follow the two simulated
  // strands, with a gradual transfer of weight across the cloth.
  const edges: Bone[] = [];
  for (const side of [1, -1]) {
    let parent = r.scarf;
    for (let i = 1; i <= 3; i++) {
      const joint = secondaryJoint(
        parent,
        (side > 0 ? "mantle" : "farMantle") + i,
        [-span * 0.22, -0.11, side * (i === 1 ? 0.145 : 0.037)],
      );
      joint.userData.flex = [i, (side > 0 ? 0.34 : 0.47) + 0.073 * i, side];
      edges.push(joint);
      parent = joint;
    }
  }
  surface(r.scarf, {
    shape: "addRibbon",
    color: hue,
    material: materials.cloth,
    gloss: 0.09,
    crossJoints: edges,
    sides: 64,
    steps: 6,
    creaseDegrees: 78,
    thickness: 0.004,
    // Use a rectangular pattern to recover cloth coordinates on both
    // faces, including the normal splits along the hem.
    sections: Array.from({ length: 7 }, (_, i) => [0, -i / 6, 0, 1, 0.0001]),
    sculpt(g) {
      const p = g.getAttribute("position"),
        c = g.getAttribute("color"),
        index = g.getAttribute("skinIndex"),
        weights = g.getAttribute("skinWeight");
      for (let i = 0; i < p.count; i++) {
        const u = p.getZ(i),
          v = Math.max(0, Math.min(1, -p.getY(i))),
          inside = p.getX(i) > 0.002;
        const bias = (u + 1) * 0.5,
          near = bias * bias * (3 - 2 * bias);
        const row = Math.min(2, Math.floor(v * 3)),
          t = v * 3 - row,
          a = row,
          b = row ? row + 3 : 0;
        index.setXYZW(i, a, row + 1, b, row + 4);
        weights.setXYZW(
          i,
          near * (1 - t),
          near * t,
          (1 - near) * (1 - t),
          (1 - near) * t,
        );
        const hem = v ** 7,
          fan = v * (1.42 - 0.42 * v),
          phase = 8.3 * u + 1.35 * v + 1.5 * sin(3 * u - v),
          fold = 0.032 * sin(phase) + 0.011 * cos(phase * 1.78 - 2 * v),
          scallop =
            hem *
            (0.036 * cos(6 * u + 0.5) +
              0.015 * sin(14 * u) +
              0.068 * Math.max(0, cos(17 * u + 1)) ** 10);
        const length = span * v - scallop;
        p.setXYZ(
          i,
          0.016 -
            length * (1.09 - 0.13 * v) -
            0.051 * (1 - u * u) +
            0.228 * fan * u +
            fold +
            (inside ? 0.004 : 0),
          0.013 -
            length * (0.49 + 0.215 * v) -
            0.221 * fan * u -
            0.031 * fan * cos(5 * u - v) -
            0.75 * fold,
          u * (0.116 + 0.158 * fan) - 0.025 * v + 0.035 * fan * sin(3 * u + v),
        );
        const dye = inside ? lining : hue,
          shade =
            0.89 +
            0.12 * sin(phase + 0.5) -
            0.13 * hem +
            0.07 * fan -
            0.13 * Math.abs(u) ** 12;
        c.setXYZ(
          i,
          ((dye >> 16) * shade) / 255,
          (((dye >> 8) & 255) * shade) / 255,
          ((dye & 255) * shade) / 255,
        );
      }
      // Inverted hulls would trace the return folds through the thin cloth.
      g.getAttribute("contourIndex")?.array.fill(0xffffffff);
      g.computeVertexNormals();
    },
  });
}

function cloak(r: Rig, hue: number, lining: number, span: number) {
  if (r.root.userData.keeper === 2) return crimsonMantle(r, hue, lining, span);
  const chain = [r.scarf];
  for (let i = 1; i <= 3; i++) {
    const b = secondaryJoint(chain[i - 1], "mantle" + i, [
      -span * 0.225,
      -0.103,
      0,
    ]);
    b.userData.flex = [i, 0.36 + 0.061 * i, 1];
    chain.push(b);
  }
  const fall = span * 0.76;
  surface(r.scarf, {
    shape: "addRibbon",
    color: hue,
    gloss: 0.08,
    material: materials.cloth,
    pleats: 4.35,
    amplitude: 0.016,
    thickness: 0.004,
    sides: 72,
    steps: 6,
    creaseDegrees: 85,
    joints: [
      [0.03, 0.35, chain[1]],
      [0.35, 0.67, chain[2]],
      [0.67, 1, chain[3]],
    ],
    sections: [
      [0.031, 0.012, 0, 0.115, 0.049, 0.2],
      [-0.025, -0.037, 0, 0.145, 0.046, -0.5],
      [-span * 0.22, -fall * 0.29, -0.01, 0.174, 0.043, 0.32],
      [-span * 0.47, -fall * 0.56, -0.035, 0.209, 0.065, 1.8],
      [-span * 0.73, -fall * 0.76, -0.046, 0.242, 0.079, 2.3],
      [-span, -fall, -0.028, 0.278, 0.066, 1.6],
    ],
    sculpt(g) {
      const p = g.getAttribute("position"),
        normal = g.getAttribute("normal"),
        c = g.getAttribute("color");
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        const v = Math.max(
          0,
          Math.min(1, (-x * span - y * fall) / (span * span + fall * fall)),
        );
        const u = (z + 0.035 * v) / (0.115 + 0.163 * v);
        const cut =
          Math.max(0, cos(21 * u + sin(8 * u))) ** 12 *
          (0.091 + 0.082 * sin(15 * u) ** 2);
        const hem = v ** 7,
          turn = Math.max(0, u - 0.76) ** 2;
        const wave = 0.036 * sin(6 * u + 4 * v) + 0.029 * cos(12 * u - v * 3);
        p.setXYZ(
          i,
          x + v * (0.174 * u + wave) + hem * cut,
          y +
            v * (-0.194 * u + wave + 0.71 * turn) +
            hem * (cut * 0.54 + 0.014 * sin(48 * u)),
          z + v * (wave * 0.35 + 0.36 * turn),
        );
        const inside = normal.getX(i) * fall - normal.getY(i) * span > 0;
        const dye = Math.abs(u) > 0.97 ? 0x762539 : inside ? lining : hue;
        const shade = 0.91 + 0.12 * sin(u * 13 + v * 3) - 0.23 * hem;
        c.setXYZ(
          i,
          ((dye >> 16) * shade) / 255,
          (((dye >> 8) & 255) * shade) / 255,
          ((dye & 255) * shade) / 255,
        );
      }
      g.computeVertexNormals();
    },
  });
}
const oniStride = 1.14;
function proportions(r: Rig, id: number) {
  const giant = id === 0 || id === 5;
  r.head.scale.setScalar(
    [0.505, 0.52, 0.45, 0.61, 0.54, 0.51, 0.73, 0.59, 0.54][id],
  );
  if (!r.lumbar || !r.neck) {
    r.head.position.set(0.098, 0.299, 0);
    return;
  }
  r.lumbar.position.y = 0.037;
  r.torso.position.y = 0.036;
  r.neck.position.set(0.009, 0.226, 0);
  r.scarf.position.set(-0.04, -0.032, 0);
  r.head.position.set(
    id === 0 ? 0.039 : 0.013,
    id === 1 || id === 0 ? 0.078 : 0.044,
    0,
  );
  // The planted foot solver reads these two lengths directly. Keep the
  // sole offset and the hip-to-ankle span consistent in the bind as well.
  if (id === 0)
    r.hips.position.y +=
      (oniStride - 1) * (-r.knee.position.y - r.foot.position.y);
  for (const { a, t, s, e, h, k, f } of both(r)) {
    if (id === 0) {
      k.position.y *= oniStride;
      f.position.y *= oniStride;
    }
    e.position.y = -0.155;
    h.position.y = -0.15;
    a.position.set(-s * 0.013, 0.178, s * (giant ? 0.154 : 0.117));
    t.position.set(-s * 0.018, 0, s * (giant ? 0.078 : 0.061));
    if ([0, 2, 4, 5].includes(id)) {
      e.position.y = giant ? -0.185 : -0.17;
      h.position.y = giant ? -0.17 : -0.154;
    }
  }
  if (id !== 0 && id !== 8) {
    surface(r.torso, {
      color: id === 5 ? bronze : midnight,
      material: materials.lacquer,
      gloss: 0.46,
      joints: [
        [0.1, 0.62, r.neck],
        [0.62, 1, r.head],
      ],
      sections: [
        [0, 0.155, 0, 0.08, 0.052],
        [0.003, 0.201, 0, 0.054, 0.049],
        [0.015, 0.235, 0, 0.04, 0.041],
        [0.023, 0.277, 0, 0.043, 0.042],
      ],
    });
    if (id === 2 || id === 4 || id === 7)
      for (let i = 0; i < 3; i++) {
        const y = 0.248 - 0.016 * i,
          w = 0.044 + 0.006 * i;
        surface(r.torso, {
          shape: "addShell",
          axis: [0, 0, -1],
          arc: 4.36,
          color: i === 2 ? bronze : steel,
          gloss: 0.74,
          material: materials.steel,
          sides: 18,
          steps: 2,
          bone: r.neck,
          joints: [[0, 1, r.head]],
          sections: [
            [0.012, y, 0, w, w],
            [0.011, y - 0.017, 0, w + 0.007, w + 0.006],
          ],
        });
      }
  }
}

function obi(r: Rig, hue: number) {
  surface(r.hips, {
    color: hue,
    gloss: 0.17,
    sides: 32,
    pleats: 9,
    amplitude: 0.024,
    sections: [
      [0, 0.01, 0, 0.09, 0.067],
      [0, 0.024, 0, 0.086, 0.064],
      [0, 0.043, 0, 0.082, 0.063],
      [0, 0.057, 0, 0.076, 0.059],
    ],
  });
  for (let i = 0; i < 2; i++) {
    const y = 0.023 + i * 0.018;
    surface(r.hips, {
      color: midnight,
      gloss: 0.26,
      sides: 24,
      steps: 1,
      sections: [
        [0, y, 0, 0.088 - i * 0.004, 0.068],
        [0, y + 0.005, 0, 0.087 - i * 0.004, 0.068],
      ],
    });
  }
  orb(r.hips, bronze, [0.067, 0.034, 0], [0.009, 0.019, 0.026], 0.8, false);
  for (const s of [-1, 1])
    surface(r.hips, {
      shape: "addRibbon",
      color: hue,
      pleats: 1.5,
      amplitude: 0.003,
      sides: 9,
      joints: [[0.13, 0.91, s > 0 ? r.thigh : r.offThigh]],
      sections: [
        [0.069, 0.029, 0, 0.011, 0.004],
        [0.082, 0.008, 0.016 * s, 0.014, 0.006],
        [0.091, -0.052, 0.034 * s, 0.013, 0.004],
        [0.104, -0.112, 0.04 * s, 0.018, 0.004],
      ],
    });
}

// The plate, rolled edge and stitches share one elliptical section. Keep
// the section horizontal even when the lower edge flares away from the leg.
type Lamella = [y: number, width: number, depth: number, offset: number];
function lamella(
  b: Bone,
  angle: number,
  arc: number,
  top: Lamella,
  bottom: Lamella,
  color: number,
  rim: number,
  stitches: number,
  cord = gold,
  point = 0.008,
) {
  const at = (u: number, v: number, raise = 0): Point => {
    const a = (u * arc) / 2,
      width = top[1] + (bottom[1] - top[1]) * v,
      depth = top[2] + (bottom[2] - top[2]) * v,
      x = top[3] + (bottom[3] - top[3]) * v + (depth + raise) * cos(a),
      z = (width + raise) * sin(a),
      y = top[0] + (bottom[0] - top[0]) * v - point * (1 - Math.abs(u)) * v;
    return [
      x * cos(angle) - z * sin(angle),
      y,
      z * cos(angle) + x * sin(angle),
    ];
  };
  const sides = arc < 2 ? 6 : arc < 3 ? 8 : 12;
  // Use the shell's inner and outer skins as a template for each row.
  surface(b, {
    shape: "addShell",
    axis: [0, 0, -1],
    arc,
    thickness: 0.005,
    color,
    material: materials.lacquer,
    gloss: 0.64,
    steps: 1,
    sides,
    sections: [
      [0, top[0], 0, top[1], top[2]],
      [0, bottom[0], 0, bottom[1], bottom[2]],
    ],
    sculpt(g) {
      const p = g.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        const v = (p.getY(i) - top[0]) / (bottom[0] - top[0]);
        const x = p.getX(i) / (top[2] + (bottom[2] - top[2]) * v),
          z = p.getZ(i) / (top[1] + (bottom[1] - top[1]) * v);
        const u = (2 * Math.atan2(z, x)) / arc;
        p.setXYZ(i, ...at(u, v, Math.hypot(x, z) < 0.98 ? -0.005 : 0));
      }
      g.computeVertexNormals();
    },
  });
  for (const [v, hue, width] of [
    [0.92, midnight, 0.0038],
    [1, rim, 0.0027],
  ])
    line(
      b,
      hue,
      width,
      Array.from({ length: sides + 1 }, (_, i) =>
        at((2 * i) / sides - 1, v, 0.001),
      ),
      0.82,
      4,
    );
  for (let i = 0; i < stitches; i++) {
    const u = (2 * i + 1) / stitches - 1,
      du = 0.54 / stitches;
    line(
      b,
      cord,
      0.0025,
      [
        at(u - du, 0.29),
        at(u - du * 0.5, 0.49, 0.003),
        at(u, 0.71, 0.002),
        at(u + du * 0.5, 0.49, 0.003),
        at(u + du, 0.29),
      ],
      0.33,
      4,
    );
  }
}
function warFoot(f: Bone, s: number, oni: boolean) {
  const size = oni ? 1.09 : 1,
    skin = oni ? 0x9e2e30 : 0x292339;
  // Flat tread, cut-back arch and rounded projecting forefoot.
  const sole = [
    [-0.049, 0.022],
    [-0.036, 0.038],
    [0.002, 0.04],
    [0.04, 0.034],
    [0.083, 0.048],
    [0.112, 0.048],
    [0.132, 0.033],
    [0.138, 0.012],
  ];
  for (const [y, hue, d] of [
    [-0.032, 0x180f21, 0.008],
    [-0.022, oni ? 0xbc8145 : bronze, 0.004],
  ]) {
    surface(f, {
      color: hue,
      axis: [0, 0, 1],
      bevel: 0.85,
      sides: 12,
      steps: 2,
      sections: sole.map(([x, w]) => [x * size, y, 0, w * size, d]),
    });
  }
  surface(f, {
    color: skin,
    material: oni ? materials.skin : materials.cloth,
    bevel: 0.38,
    steps: 2,
    sides: 12,
    sections: [
      [-0.04, 0, 0, 0.026 * size, 0.018],
      [-0.013, 0.008, 0, 0.035 * size, 0.031],
      [0.012, 0.01, 0, 0.035 * size, 0.033],
      [0.048 * size, 0, 0, 0.034 * size, 0.023],
      [0.075 * size, -0.003, 0, 0.043 * size, 0.018],
      [0.093 * size, -0.006, 0, 0.041 * size, 0.013],
    ],
  });
  if (oni) {
    // The heel cup rises behind the Achilles and ties into both straps.
    surface(f, {
      color: 0x492032,
      material: materials.cloth,
      axis: [0, 0, 1],
      bevel: 0.52,
      sides: 12,
      sections: [
        [-0.05, -0.009, 0, 0.027, 0.013],
        [-0.04, 0.006, 0, 0.038, 0.026],
        [-0.021, 0.017, 0, 0.039, 0.025],
        [-0.011, 0.022, 0, 0.034, 0.016],
      ],
    });
  }
  const toes = oni ? [0.014, 0.0097, 0.0085, 0.0076, 0.0067] : [0.016, 0.028];
  let edge = -0.046;
  for (const [i, w] of toes.entries()) {
    const z = (edge + w) * size * s,
      x = (0.128 - 0.002 * i - 0.001 * i * i) * size;
    edge += 2 * w;
    surface(f, {
      color: oni ? 0xb6392c : steel,
      material: oni ? materials.skin : materials.steel,
      bevel: 0.36,
      sides: 8,
      steps: 2,
      gloss: oni ? 0.14 : 0.71,
      sections: [
        [0.071 * size, -0.005, z, w * size, 0.012],
        [x - 0.022, -0.001 - i * 0.001, z, w * size, 0.015 - i * 0.001],
        [x - 0.007, -0.006, z, w * size, 0.011],
        [x, -0.009, z, w * 0.65, 0.006],
      ],
    });
    if (oni)
      sweep(
        f,
        0x522437,
        [
          [x - 0.015, 0.006 - i * 0.0009, z, 0.002, w * 0.74],
          [x - 0.006, 0.005 - i * 0.0009, z, 0.003, w * 0.77],
          [x + 0.002, -0.001, z, 0, w * 0.24],
        ],
        5,
        0.48,
        false,
      );
  }
  for (const dir of [-1, 1]) {
    const strap: Section[] = [
      [-0.019, 0.023, dir * 0.034 * size, 0.009],
      [0.024, 0.036, dir * 0.022 * size, 0.009],
      [0.052 * size, 0.029, 0, 0.01],
      [0.071 * size, 0.017, -dir * 0.032 * size, 0.009],
      [0.081 * size, -0.021, -dir * 0.044 * size, 0.01],
    ];
    sweep(f, oni ? 0x482438 : midnight, strap, 7, 0.24, false);
    line(
      f,
      oni ? 0xeab86f : bronze,
      0.0027,
      strap.map(([x, y, z]) => [x + 0.006, y + 0.005, z]),
      0.48,
    );
  }
  for (let i = 0; i < 3; i++)
    trim(
      f,
      0.026 + 0.009 * i,
      ((oni ? 0.034 : 0.039) - i * 0.002) * size,
      i === 1 ? bronze : midnight,
      0.01,
      0.43,
    );
}
function lordLeg(t: Bone, k: Bone, f: Bone, s: number) {
  surface(t, {
    color: 0x211831,
    material: materials.cloth,
    pleats: 8,
    amplitude: 0.057,
    sides: 40,
    steps: 3,
    bevel: 0.2,
    joints: [
      [4 / 11, 8 / 11, k],
      [0.93, 1, f],
    ],
    sections: [
      [0, 0.025, -0.014 * s, 0.047, 0.051],
      [0, -0.047, 0, 0.06, 0.065],
      [-0.005, -0.119, 0, 0.061, 0.062, 0.09 * s],
      [-0.004, -0.171, 0, 0.055, 0.054],
      [-0.013, -0.203, 0, 0.055, 0.056, -0.13 * s],
      [0, -0.223, 0, 0.043, 0.044],
      [0, -0.247, 0, 0.037, 0.038],
      [0, -0.272, 0, 0.034, 0.036],
      [-0.011, -0.324, 0.004 * s, 0.037, 0.042],
      [-0.008, -0.369, 0, 0.034, 0.038],
      [-0.003, -0.438, 0, 0.027, 0.029],
      [0, -0.496, 0, 0.029, 0.029],
    ],
  });
  // Separate thigh guards follow the femur beneath front and side tassets.
  for (let i = 0; i < 2; i++) {
    const y = -0.11 - i * 0.043,
      w = 0.07 - i * 0.006;
    lamella(
      t,
      s * 0.57,
      2.48,
      [y, w, w, 0],
      [y - 0.047, w + 0.002, w + 0.001, 0.005],
      i === 1 ? 0x302c44 : 0x253049,
      i ? bronze : midnight,
      0,
    );
  }
  for (const angle of [-0.03, 1.53, 3.08]) {
    for (let i = 0; i < 2; i++) {
      const y = 0.015 - i * 0.055,
        w = 0.069 + i * 0.007;
      lamella(
        t,
        s * angle,
        1.44,
        [y, w, w, 0.002],
        [y - 0.063, w + 0.011, w + 0.01, 0.007],
        i === 1 ? 0x282339 : steel,
        i ? gold : bronze,
        3,
        i === 0 ? scarlet : gold,
        0.012,
      );
    }
  }
  // Carry the floating knee cup over the top of a continuous greave.
  // Its upper rim follows the thigh while the tip slides onto the shin.
  surface(k, {
    color: 0x48536a,
    material: materials.steel,
    gloss: 0.69,
    steps: 3,
    sides: 16,
    bone: t,
    joints: [[0, 0.94, k]],
    bevel: 0.52,
    axis: [0, 0, -1],
    sections: [
      [0.015, 0.048, 0, 0.039, 0.026],
      [0.018, 0.029, 0, 0.046, 0.032],
      [0.022, 0.006, 0, 0.049, 0.038],
      [0.025, -0.016, 0, 0.044, 0.035],
      [0.037, -0.038, 0, 0.027, 0.02],
      [0.045, -0.059, 0, 0.007, 0.005],
    ],
  });
  surface(k, {
    shape: "addShell",
    axis: [0, 0, -1],
    arc: 4.75,
    thickness: 0.006,
    gloss: 0.74,
    color: 0x30394f,
    material: materials.lacquer,
    sides: 24,
    steps: 3,
    sections: [
      [0.001, -0.008, 0, 0.039, 0.038],
      [0.001, -0.033, 0, 0.044, 0.044],
      [-0.006, -0.067, 0.003 * s, 0.051, 0.052],
      [-0.01, -0.092, 0.003 * s, 0.05, 0.05],
      [-0.008, -0.121, 0.002 * s, 0.044, 0.045],
      [-0.004, -0.164, 0, 0.035, 0.037],
      [-0.002, -0.192, 0, 0.031, 0.032],
      [0, -0.216, 0, 0.033, 0.033],
    ],
    sculpt(g) {
      const p = g.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        const ridge =
          wedge((p.getZ(i) - s * 0.004) / 0.024) *
          Math.max(0, p.getX(i)) *
          0.19;
        p.setX(i, p.getX(i) + ridge);
      }
      g.computeVertexNormals();
    },
  });
  sweep(
    k,
    0xc69859,
    [
      [0.055, -0.048, 0.004 * s, 0.003],
      [0.055, -0.068, 0.004 * s, 0.0035],
      [0.046, -0.106, 0.004 * s, 0.003],
      [0.039, -0.164, 0.004 * s, 0.002],
      [0.035, -0.199, 0.003 * s, 0.001],
    ],
    5,
    0.78,
    false,
  );
  lamella(
    k,
    0,
    4.4,
    [-0.187, 0.033, 0.035, 0],
    [-0.214, 0.037, 0.036, 0.001],
    steel,
    bronze,
    0,
  );
  warFoot(f, s, false);
}

// The rectangular section of the greave opens at the knee. Separate thigh
// lames progressively pick up the femur as they descend from the belt.
function legArmor(r: Rig, main: number, edging: number, muscle: boolean) {
  const skin = main === steel ? 0xc63132 : 0x476c69;
  for (const { t, k, f, s } of both(r)) {
    if (r.root.userData.keeper === 0) {
      oniLeg(r, t, k, f, s);
      continue;
    }
    if (r.root.userData.keeper === 2) {
      lordLeg(t, k, f, s);
      continue;
    }
    const size = muscle ? 1.23 : 1;
    surface(t, {
      color: muscle ? skin : ash,
      sculpt: muscle ? limbRelief(s, false) : undefined,
      material: muscle ? materials.skin : materials.cloth,
      bone: r.hips,
      joints: [
        [0, 0.21, t],
        [0.36, 0.62, k],
        [0.86, 1, f],
      ],
      bevel: 0.24,
      gloss: 0.14,
      steps: 4,
      sides: 24,
      sections: [
        [-0.006, 0.03, -s * 0.012, 0.05 * size, 0.052 * size],
        [-0.007, -0.025, 0, 0.057 * size, 0.061 * size],
        [0.003, -0.091, 0.004 * s, 0.059 * size, 0.066 * size, 0.09 * s],
        [0.014, -0.153, 0.002 * s, 0.05 * size, 0.056 * size, 0.15 * s],
        [0.012, -0.209, 0, 0.039 * size, 0.042 * size, -0.12 * s],
        [0.009, -0.246, 0, 0.034 * size, 0.038 * size],
        [0, -0.278, 0, 0.032 * size, 0.033 * size],
        [-0.012, -0.325, s * 0.004, 0.042 * size, 0.047 * size, 0.14 * s],
        [-0.012, -0.368, 0, 0.038 * size, 0.044 * size, -0.12 * s],
        [-0.006, -0.427, 0, 0.026 * size, 0.031 * size],
        [0, -0.484, 0, 0.023 * size, 0.025 * size],
        [0.004, -0.501, 0, 0.028 * size, 0.027 * size],
      ],
    });
    if (!muscle) {
      for (let i = 0; i < 3; i++) {
        const y = 0.012 - i * 0.046,
          w = 0.062 - i * 0.002;
        surface(t, {
          color: i === 1 ? steel : main,
          material: materials.lacquer,
          gloss: 0.59,
          shape: "addShell",
          axis: [0, 0, -1],
          arc: 3.92,
          thickness: 0.006,
          steps: 3,
          bone: i === 0 ? r.hips : t,
          joints: i === 0 ? [[0, 0.86, t]] : [],
          sections: [
            [0, y, 0, w, 0.062],
            [0.004, y - 0.029, 0, w + 0.004, 0.072],
            [0.007, y - 0.056, 0, w + 0.011, 0.078],
          ],
        });
        line(
          t,
          i === 2 ? edging : midnight,
          0.003,
          [
            [0.017, y - 0.056, 0.07 * s],
            [0.063, y - 0.056, 0.048 * s],
            [0.086, y - 0.056, 0],
          ],
          0.74,
        );
      }
      surface(k, {
        color: main,
        material: materials.steel,
        gloss: 0.76,
        shape: "addShell",
        arc: 3.94,
        axis: [0, 0, -1],
        sections: [
          [0.006, -0.025, 0, 0.039, 0.038],
          [0, -0.083, 0, 0.049, 0.046],
          [0, -0.165, 0, 0.035, 0.034],
          [0.005, -0.214, 0, 0.029, 0.027],
        ],
      });
      line(
        k,
        edging,
        0.003,
        [
          [0.043, -0.033, 0],
          [0.047, -0.082, 0],
          [0.031, -0.213, 0],
        ],
        0.85,
      );
    } else {
      for (let i = 0; i < 3; i++)
        trim(
          k,
          -0.159 - i * 0.023,
          0.045 - 0.005 * i,
          i === 1 ? bronze : midnight,
          0.017,
          0.38,
        );
    }
    surface(k, {
      color: muscle ? steel : main,
      material: materials.steel,
      gloss: 0.74,
      bevel: 0.56,
      sides: 10,
      steps: 3,
      sections: [
        [0.031, 0.034, 0, 0.029, 0.012],
        [0.038, 0.012, 0, 0.04, 0.021],
        [0.039, -0.009, 0, 0.033, 0.017],
        [0.032, -0.046, 0, 0.008, 0.006],
      ],
    });
    if (!muscle) {
      line(
        k,
        bronze,
        0.003,
        [
          [0.044, 0.021, 0.036 * s],
          [0.062, 0.009, 0],
          [0.045, 0.021, -0.036 * s],
        ],
        0.86,
      );
      trim(k, -0.198, 0.035, midnight, 0.014, 0.49);
      trim(k, -0.18, 0.036, main, 0.009, 0.73);
    }
    // Low heel, grounded sole, raised instep and split toes.
    surface(f, {
      color: midnight,
      bevel: 0.72,
      steps: 3,
      sides: 12,
      sections: [
        [-0.042, -0.027, 0, 0.03 * size, 0.011],
        [0.004, -0.027, 0, 0.033 * size, 0.012],
        [0.071, -0.027, 0, 0.041 * size, 0.013],
        [0.116, -0.023, 0, 0.033 * size, 0.01],
      ],
    });
    surface(f, {
      color: muscle ? skin : main,
      material: muscle ? materials.skin : materials.lacquer,
      bevel: 0.3,
      sections: [
        [-0.033, 0.004, 0, 0.027 * size, 0.021],
        [0.001, 0.011, 0, 0.033 * size, 0.034],
        [0.046, -0.001, 0, 0.035 * size, 0.023],
        [0.083, -0.007, 0, 0.038 * size, 0.014],
      ],
    });
    const count = muscle ? 4 : 2;
    for (let j = 0; j < count; j++) {
      const width = (0.04 * size) / count,
        z = s * (2 * j + 1 - count) * width,
        x = 0.122 - 0.006 * j;
      surface(f, {
        color: muscle ? skin : main,
        sides: 8,
        steps: 2,
        bevel: 0.5,
        material: muscle ? materials.skin : materials.lacquer,
        sections: [
          [0.061, -0.007, z, width, 0.014],
          [x - 0.013, -0.005, z, width, 0.014],
          [x, -0.009, z, width * 0.76, 0.009],
        ],
      });
    }
  }
}

// The unloaded hand closes toward the palm (+Z on the far arm).
// The middle metacarpal projects furthest and the little finger rolls in.
function oniFist(hand: Bone) {
  const palm = secondaryJoint(hand, "knuckles-1", [0, 0, 0]);
  surface(palm, {
    color: 0xad3028,
    material: materials.skin,
    gloss: 0.13,
    axis: [1, 0, 0],
    sides: 10,
    steps: 2,
    bevel: 0.76,
    sections: [
      [0, 0.017, 0, 0.023, 0.02],
      [0.001, 0.001, -0.002, 0.029, 0.025],
      [0.003, -0.021, -0.006, 0.04, 0.026],
      [0.004, -0.045, -0.009, 0.043, 0.023, 0.18],
      [0.006, -0.055, -0.01, 0.034, 0.015, 0.27],
    ],
  });
  for (const [i, [x, y, z, w]] of [
    [0.034, -0.045, -0.019, 0.0125],
    [0.011, -0.05, -0.022, 0.012],
    [-0.011, -0.046, -0.019, 0.011],
    [-0.031, -0.037, -0.012, 0.0095],
  ].entries()) {
    const knuckle = secondaryJoint(palm, "knuckle-1_" + i, [x, y, z]);
    const middle = secondaryJoint(knuckle, "middle-1_" + i, [0, -0.025, 0.03]);
    const tip = secondaryJoint(middle, "distal-1_" + i, [0, 0.015, 0.018]);
    surface(knuckle, {
      color: i < 2 ? 0xc94430 : 0xaa2d29,
      material: materials.skin,
      gloss: 0.12,
      axis: [1, 0, 0],
      bevel: 0.68,
      steps: 2,
      sides: 8,
      joints: [
        [0.19, 0.54, middle],
        [0.6, 0.94, tip],
      ],
      sections: [
        [-x * 0.22, 0.024, 0.001, w * 0.71, w * 0.74],
        [0, 0.001, -0.003, w, w * 1.16],
        [0, -0.012, 0.003, w, w],
        [0, -0.023, 0.026, w * 0.94, w],
        [-x * 0.05, -0.02, 0.041, w * 0.91, w * 0.95],
        [-x * 0.1, -0.004, 0.046, w * 0.9, w * 0.83],
        [-x * 0.16, 0.011, 0.035, w * 0.72, w * 0.67],
      ],
    });
  }
  // The thenar pad starts at the wrist. Carry the thumb diagonally over
  // the index and middle phalanges with the nail facing the viewer.
  const thumb = secondaryJoint(palm, "thumb-1", [0.019, -0.008, 0.011]);
  const tip = secondaryJoint(thumb, "thumbTip-1", [0.014, -0.034, 0.022]);
  surface(thumb, {
    color: 0xc23c2d,
    material: materials.skin,
    bevel: 0.51,
    steps: 3,
    sides: 10,
    joints: [[0.46, 0.81, tip]],
    sections: [
      [-0.015, 0.01, 0.001, 0.015, 0.012],
      [0.012, -0.003, 0.008, 0.019, 0.018],
      [0.025, -0.02, 0.012, 0.015, 0.016],
      [0.021, -0.034, 0.021, 0.014, 0.014],
      [0.002, -0.047, 0.026, 0.012, 0.012],
      [-0.012, -0.05, 0.024, 0.007, 0.008],
    ],
  });
  sweep(
    tip,
    0x682033,
    [
      [0.001, -0.007, 0.015, 0.006, 0.003],
      [-0.014, -0.015, 0.014, 0.008, 0.003],
      [-0.022, -0.016, 0.01, 0.003, 0.002],
    ],
    6,
    0.32,
    false,
  );
}

function weaponGrip(hand: Bone, s: number, club: boolean) {
  const palm = secondaryJoint(hand, "knuckles" + s, [0, 0, 0]);
  palm.scale.setScalar(club ? 1.12 : 0.93);
  const radius = club ? 0.023 : 0.018;
  const material = club ? materials.skin : materials.lacquer;
  // X is the shaft axis. The web spans the top of the grip and its heel
  // runs back into the wrist, leaving the underside for the fingertips.
  surface(palm, {
    color: club ? 0xa73129 : 0x382737,
    material,
    axis: [1, 0, 0],
    bevel: 0.71,
    sides: 10,
    steps: 2,
    sections: [
      [-0.019, 0.002, 0, 0.023, 0.018],
      [-0.012, 0.019, 0, 0.031, 0.022],
      [-0.003, radius + 0.005, 0.008 * s, 0.044, 0.019],
      [0.002, radius + 0.003, 0.022 * s, 0.042, 0.015],
      [0.005, 0.014, (radius + 0.007) * s, 0.036, 0.009],
    ],
  });
  if (!club) {
    surface(palm, {
      color: 0x535c76,
      material: materials.steel,
      gloss: 0.68,
      axis: [1, 0, 0],
      bevel: 0.68,
      sides: 10,
      steps: 2,
      sections: [
        [-0.017, 0.013, 0, 0.022, 0.015],
        [-0.013, 0.03, 0.004 * s, 0.031, 0.021],
        [0, 0.038, 0.014 * s, 0.041, 0.014],
        [0.003, 0.031, 0.026 * s, 0.037, 0.009],
      ],
    });
  }
  for (let i = 0; i < 4; i++) {
    const x = [0.031, 0.009, -0.012, -0.031][i],
      w = 0.0115 - 0.0008 * i;
    const knuckle = secondaryJoint(palm, "knuckle" + s + "_" + i, [x, 0, 0]);
    const middle = secondaryJoint(knuckle, "middle" + s + "_" + i, [
      0,
      -radius,
      radius * s,
    ]);
    const tip = secondaryJoint(middle, "distal" + s + "_" + i, [
      0,
      -w,
      -radius * s,
    ]);
    const d = radius + w * 0.84;
    const y = [0.019, 0.023, 0.02, 0.015][i];
    surface(knuckle, {
      color: club ? 0xb73628 : 0x36263a,
      material,
      axis: [1, 0, 0],
      sides: 8,
      bevel: 0.56,
      steps: 2,
      joints: [
        [0.23, 0.56, middle],
        [0.6, 0.93, tip],
      ],
      sections: [
        [-0.003, y + 0.013, 0.012 * s, w * 0.84, w * 0.78],
        [0, y, (d - 0.003) * s, w, w * 1.07],
        [0, -0.005, d * s, w * 0.93, w],
        [0, -radius, (d - 0.006) * s, w * 0.96, w * 0.94],
        [0, -d, 0.009 * s, w * 0.85, w * 0.9],
        [0.001, -d, -0.01 * s, w * 0.82, w * 0.85],
        [0.002, -0.015, -d * 0.88 * s, w * 0.63, w * 0.7],
      ],
    });
    // Stagger the knuckle faces and leave dark leather in the hinge gaps.
    surface(knuckle, {
      color: club
        ? i < 2
          ? 0xd24a32
          : vermilion
        : i < 2
          ? 0x8793a5
          : 0x667688,
      material: club ? materials.skin : materials.steel,
      gloss: club ? 0.14 : 0.7,
      axis: [1, 0, 0],
      sides: 8,
      steps: 2,
      bevel: 0.76,
      sections: [
        [-0.003, y + 0.013, (d - 0.015) * s, w * 0.76, w * 0.55],
        [0, y + 0.004, (d - 0.001) * s, w * 0.98, w * 0.94],
        [0, y - 0.005, (d + 0.004) * s, w * 0.92, w * 0.94],
        [0, 0.001, (d + 0.005) * s, w * 0.79, w * 0.61],
      ],
    });
  }
  const thumb = secondaryJoint(palm, "thumb" + s, [0.024, 0, 0]);
  const tip = secondaryJoint(thumb, "thumbTip" + s, [
    0.018,
    -0.013,
    -0.026 * s,
  ]);
  surface(thumb, {
    color: club ? 0xc54731 : 0x646678,
    material: club ? materials.skin : materials.steel,
    gloss: club ? 0.15 : 0.52,
    bevel: 0.57,
    sides: 9,
    steps: 3,
    joints: [[0.43, 0.83, tip]],
    sections: [
      [-0.025, radius + 0.002, 0, 0.018, 0.015],
      [0, radius + 0.003, -0.015 * s, 0.018, 0.018],
      [0.017, 0.012, -(radius + 0.008) * s, 0.014, 0.014],
      [0.02, -0.009, -(radius + 0.007) * s, 0.013, 0.013],
      [0.014, -(radius + 0.007), -0.019 * s, 0.012, 0.012],
      [-0.005, -(radius + 0.017), -0.002 * s, 0.008, 0.009],
    ],
  });
}

function fingers(
  palm: Bone,
  hue: number,
  s: number,
  heavy: boolean,
  grip?: "club" | "odachi",
) {
  if (grip === "club" && s < 0) return oniFist(palm);
  if (grip) return weaponGrip(palm, s, grip === "club");
  const mat = heavy ? materials.skin : materials.lacquer;
  const knuckles = secondaryJoint(palm, "knuckles" + s, [0, 0, 0]);
  knuckles.scale.setScalar(heavy ? 1 : 0.8);
  surface(knuckles, {
    color: hue,
    material: mat,
    bevel: 0.42,
    steps: 3,
    sides: 12,
    sections: [
      [-0.044, 0.014, 0.014 * s, 0.013, 0.016],
      [-0.019, 0.023, 0.019 * s, 0.021, 0.02],
      [0.023, 0.024, 0.019 * s, 0.023, 0.021],
      [0.044, 0.018, 0.019 * s, 0.013, 0.013],
    ],
  });
  // Finger chains live in grip space so the arc around the shaft survives
  // both forearm roll and the weapon's independent yaw.
  for (let i = 0; i < 4; i++) {
    const x = 0.031 - 0.021 * i,
      w = 0.0115 - 0.0008 * i;
    const mcp = secondaryJoint(knuckles, "knuckle" + s + "_" + i, [
      x,
      0.018,
      0.029 * s,
    ]);
    const pip = secondaryJoint(mcp, "middle" + s + "_" + i, [
      0,
      -0.033,
      0.002 * s,
    ]);
    const dip = secondaryJoint(pip, "distal" + s + "_" + i, [
      0,
      -0.016,
      -0.025 * s,
    ]);
    surface(mcp, {
      color: hue,
      material: mat,
      sides: 9,
      steps: 3,
      bevel: 0.32,
      joints: [
        [0.09, 0.47, pip],
        [0.5, 0.93, dip],
      ],
      sections: [
        [0, 0.011, -0.011 * s, w, w],
        [0, 0, 0.004 * s, w * 1.12, w],
        [0, -0.021, 0.007 * s, w, w],
        [0, -0.036, 0.001 * s, w, w],
        [0.001, -0.047, -0.017 * s, w, w * 0.93],
        [0.002, -0.046, -0.034 * s, w * 0.86, w * 0.76],
        [0.002, -0.038, -0.049 * s, w * 0.52, w * 0.58],
      ],
    });
  }
  const thumb = secondaryJoint(knuckles, "thumb" + s, [
    0.024,
    0.016,
    -0.014 * s,
  ]);
  const tip = secondaryJoint(thumb, "thumbTip" + s, [
    0.006,
    -0.022,
    -0.017 * s,
  ]);
  surface(thumb, {
    color: hue,
    material: mat,
    bevel: 0.3,
    joints: [[0.18, 0.9, tip]],
    sections: [
      [-0.027, 0.011, 0.018 * s, 0.019, 0.017],
      [0.002, 0.011, 0, 0.016, 0.018],
      [0.019, -0.004, -0.011 * s, 0.014, 0.015],
      [0.02, -0.021, -0.014 * s, 0.012, 0.013],
      [0.008, -0.035, -0.012 * s, 0.011, 0.01],
      [-0.002, -0.038, -0.01 * s, 0.007, 0.008],
    ],
  });
}

function kote(torso: Bone, a: Bone, e: Bone, s: number) {
  // The collar bridges the torso and upper arm. The lames pivot with the arm.
  surface(a, {
    color: 0x242039,
    material: materials.lacquer,
    gloss: 0.59,
    bone: torso,
    joints: [[0, 0.85, a]],
    bevel: 0.5,
    sides: 12,
    steps: 3,
    sections: [
      [0, 0.051, -s * 0.031, 0.022, 0.038],
      [0, 0.038, 0, 0.052, 0.059],
      [0, 0.007, 0, 0.058, 0.064],
      [0, -0.034, 0, 0.041, 0.049],
    ],
  });
  // Rolled leather straps pin the sode to the clavicle. Their lower
  // ends follow the shoulder, keeping the hinge seated as the arm lifts.
  for (const d of [-1, 1]) {
    sweep(
      a,
      0x802132,
      [
        [0.046 * d, 0.016, -0.061 * s, 0.009],
        [0.043 * d, 0.044, -0.031 * s, 0.011],
        [0.036 * d, 0.052, 0.006 * s, 0.01],
        [0.039 * d, 0.041, 0.043 * s, 0.008],
      ],
      8,
      0.24,
      false,
      {
        material: "cloth",
        blend: { bone: torso, weights: [1, 0.82, 0.31, 0] },
      },
    );
    orb(
      a,
      bronze,
      [0.039 * d, 0.041, 0.043 * s],
      [0.009, 0.008, 0.009],
      0.73,
      false,
    );
  }
  for (let i = 0; i < 2; i++) {
    const y = 0.043 - i * 0.044,
      w = 0.058 + i * 0.009;
    lamella(
      a,
      1.43 * s,
      3.13,
      [y, w, 0.038 + 0.015 * i, 0.009 + 0.012 * i],
      [y - 0.056, w + 0.013, 0.057 + 0.015 * i, 0.016 + 0.009 * i],
      i ? 0x31374d : 0x25263c,
      i ? gold : bronze,
      i ? 3 : 0,
      crimson,
      0.011,
    );
  }
  lamella(
    a,
    1.02 * s,
    4.1,
    [-0.067, 0.049, 0.054, 0],
    [-0.136, 0.042, 0.044, 0],
    0x302b41,
    bronze,
    0,
  );
  trim(a, -0.147, 0.039, midnight, 0.017);
  lamella(
    e,
    2 * s,
    3.85,
    [0.022, 0.038, 0.036, 0],
    [-0.021, 0.044, 0.046, 0],
    steel,
    gold,
    0,
    gold,
    0.016,
  );
  // One vambrace with a leather cuff leaves room for wrist rotation.
  surface(e, {
    color: 0x2b2b42,
    material: materials.lacquer,
    bevel: 0.45,
    sides: 12,
    gloss: 0.57,
    sections: [
      [0, -0.016, 0, 0.041, 0.043],
      [0.004, -0.042, 0, 0.045, 0.047],
      [0.005, -0.08, 0, 0.041, 0.043],
      [0, -0.12, 0, 0.032, 0.034],
      [0, -0.135, 0, 0.029, 0.029],
    ],
  });
  for (let j = -1; j <= 1; j++) {
    const angle = s * (1.16 + j * 0.56);
    sweep(
      e,
      j ? 0x5e667c : bronze,
      [
        [0.018, 0.039],
        [0.044, 0.052],
        [0.094, 0.045],
        [0.125, 0.031],
      ].map(([v, d], i) => [
        d * cos(angle),
        -v,
        d * sin(angle),
        i === 0 || i === 3 ? 0.002 : 0.004,
      ]),
      5,
      0.86,
      false,
    );
  }
}

function arms(
  r: Rig,
  skin: number,
  main: number,
  edging: number,
  heavy: boolean,
) {
  for (const { a, e, h, s } of both(r)) {
    const palm = s === 1 ? r.weapon : h;
    const d = heavy ? 1 : 0.71;
    const l = -e.position.y,
      f = -h.position.y;
    const demon = r.root.userData.keeper === 0;
    if (demon) oniArm(r, a, e, h, s);
    else
      surface(a, {
        color: skin,
        material: heavy ? materials.skin : materials.cloth,
        sculpt: heavy ? limbRelief(s, true) : undefined,
        gloss: 0.16,
        bone: r.torso,
        joints: [
          [0, 0.245, a],
          [0.37, 0.62, e],
          [0.79, 0.94, h],
          [0.94, 1, palm],
        ],
        bevel: 0.16,
        sides: 24,
        steps: 4,
        sections: [
          [0, 0.033, -0.066 * s, 0.026 * d, 0.036 * d],
          [-0.006, 0.027, -0.029 * s, 0.047 * d, 0.063 * d],
          [-0.008, 0.006, 0, 0.062 * d, 0.068 * d, 0.1 * s],
          [-0.002, -0.038, 0.006 * s, 0.059 * d, 0.068 * d, 0.12 * s],
          [0.004, -l * 0.45, 0.003 * s, 0.051 * d, 0.061 * d, 0.07 * s],
          [0.009, -l * 0.63, 0, 0.05 * d, 0.068 * d, -0.13 * s],
          [0.001, -l * 0.85, 0, 0.041 * d, 0.048 * d],
          [-0.004, -l, 0, 0.039 * d, 0.038 * d],
          [0.003, -l - f * 0.17, 0.005 * s, 0.046 * d, 0.05 * d, 0.13 * s],
          [0.01, -l - f * 0.34, 0.006 * s, 0.047 * d, 0.053 * d, 0.12 * s],
          [0.009, -l - f * 0.54, 0, 0.044 * d, 0.048 * d, 0.08 * s],
          [0.002, -l - f * 0.8, 0, 0.031 * d, 0.034 * d],
          [0, -l - f, 0, 0.028 * d, 0.029 * d],
          [0, -l - f - 0.012, 0, 0.025 * d, 0.023 * d],
        ],
      });
    const lord = r.root.userData.keeper === 2;
    if (lord) kote(r.torso, a, e, s);
    else if (demon) {
      if (s === 1) oniShoulder(a);
    } else if (!heavy || s === 1) {
      // Sode hang from the chest at the top and travel with the upper arm below.
      for (let i = 0; i < 3; i++) {
        const y = (heavy ? 0.078 : 0.063) - 0.036 * i,
          z = (0.022 + 0.009 * i) * s;
        const w = (heavy ? 0.095 : 0.077) - i * 0.003;
        const panel: Surface = {
          shape: "addShell",
          axis: [s, 0, 0],
          arc: 3.5,
          bone: i === 0 ? r.torso : a,
          joints: i === 0 ? [[0, 0.92, a]] : [],
          color: main,
          material: materials.lacquer,
          gloss: 0.63,
          sides: 15,
          steps: 3,
          thickness: 0.006,
          sections: [
            [0, y, z, w * 0.76, w * 0.45],
            [0, y - 0.024, z, w, w * 0.81],
            [0, y - 0.057, z, w * 1.1, w * 0.96],
          ],
        };
        surface(a, panel);
        if (i === 0) {
          surface(a, {
            color: main,
            material: materials.lacquer,
            gloss: 0.56,
            bevel: 0.34,
            sides: 16,
            steps: 3,
            bone: r.torso,
            joints: [[0.1, 0.91, a]],
            sections: [
              [0, y + 0.012, 0, w * 0.27, w * 0.38],
              [0, y - 0.004, 0, w * 0.55, w * 0.75],
              [0, y - 0.028, 0, w * 0.65, w * 0.9],
              [0, y - 0.049, 0, w * 0.57, w * 0.84],
            ],
          });
        }
        if (s === 1 && i > 0) {
          // Thread the lower pair of plates, keeping the cords on the same pivot.
          for (const u of [-0.62, -0.31, 0, 0.31, 0.62]) {
            const at = (dx: number, drop: number): Point => [
              w * u + dx,
              y - drop,
              z +
                w *
                  (0.76 + drop * 4.1) *
                  Math.sqrt(1 - (u + dx / w) ** 2 * 0.84),
            ];
            line(
              a,
              i === 1 ? crimson : bronze,
              0.0027,
              [at(-0.006, 0.025), at(0, 0.045), at(0.006, 0.025)],
              0.32,
            );
          }
        }
        surface(a, {
          ...panel,
          color: i === 2 ? edging : bronze,
          gloss: 0.87,
          material: materials.brass,
          steps: 1,
          bone: a,
          joints: [],
          sections: [
            [0, y - 0.052, z, w * 1.1, w * 0.97],
            [0, y - 0.058, z, w * 1.1, w * 0.99],
          ],
        });
      }
    }
    if (!heavy && !lord) {
      surface(e, {
        color: main,
        gloss: 0.74,
        material: materials.steel,
        bevel: 0.38,
        sides: 12,
        sections: [
          [0, -0.018, 0, 0.039, 0.045],
          [0.005, -0.049, 0, 0.044, 0.048],
          [0, -0.119, 0, 0.032, 0.035],
          [0, -0.134, 0, 0.029, 0.032],
        ],
      });
    }
    if (lord) trim(e, -f + 0.02, 0.032, 0x854930, 0.012, 0.6);
    else if (!demon) {
      trim(e, -f + 0.027, heavy ? 0.038 : 0.031, edging, 0.01);
      trim(e, -f + 0.043, heavy ? 0.042 : 0.035, midnight, 0.014, 0.47);
    }
    fingers(palm, skin, s, heavy, demon ? "club" : lord ? "odachi" : undefined);
  }
}
function pauldron(b: Bone, s: number, hue: number, rim: number, span: number) {
  // Angular ridges sit proud of the underarm so the shoulder can roll.
  for (let i = 0; i < 3; i++) {
    const y = 0.046 - i * 0.042,
      w = span * (1 - i * 0.084),
      z = s * (0.093 + i * 0.012);
    const ridge: Point[] = [
      [-w * 1.13, y + 0.051, z * 0.7],
      [-w * 0.18, y + 0.037, z],
      [w * 0.86, y + 0.008, z * 0.71],
      [w, y - 0.054, z * 0.73],
      [-w * 0.29, y - 0.043, z * 1.18],
      [-w, y - 0.009, z],
    ];
    plate(b, hue, ridge, 0.036, 0.6, true, 0.009, "lacquer");
    for (const u of [-0.58, -0.25, 0.08, 0.41]) {
      const v = z * (1.12 - Math.abs(u + 0.22) * 0.36) + 0.009;
      const h = y - 0.012 - 0.02 * u;
      line(
        b,
        i === 1 ? rim : crimson,
        0.004,
        [
          [w * u - 0.008, h + 0.016, v - 0.007],
          [w * u, h, v],
          [w * u + 0.009, h + 0.017, v - 0.009],
        ],
        0.27,
      );
      orb(b, bronze, [w * u, h - 0.006, v], [0.005, 0.006, 0.006], 0.86, false);
    }
    if (i === 0) rosette(b, -w * 0.2, y + 0.008, z * 1.12 + 0.006, 0.029, rim);
    line(
      b,
      rim,
      i === 2 ? 0.006 : 0.003,
      ridge.slice(3).map(([x, y, z]) => [x, y, z + 0.005 * s]),
      0.94,
    );
  }
}
// Crown, temple, cheek and nape locks have distinct partings and breaks.
// Each crest and its torn tip follow the very same moving joint as the mass.
function ashMane(r: Rig, oni = false) {
  const b = r.hair;
  const locks = [
    // root height, spread, arch, reach, tip height, tip spread, width, hook
    [71, 19, 149, 232, 179, 54, 38, 38],
    [64, 48, 123, 319, 107, 112, 53, -23],
    [53, 79, 91, 255, 49, 185, 46, 39],
    [24, 96, 47, 359, 13, 132, 57, -53],
    [1, 101, 17, 297, -92, 208, 51, 32],
    [-28, 83, -44, 318, -144, 122, 48, -49],
    [-38, 74, -87, 206, -223, 171, 40, 25],
    [0, 33, 14, 265, -174, 27, 71, -26],
  ];
  for (const s of [-1, 1])
    for (const [
      i,
      [root, spread, arch, reach, tip, flare, w, hook],
    ] of locks.entries()) {
      const curl = secondaryJoint(b, "lock" + s + "_" + i, [0, 0, 0]);
      curl.userData.flex = [1 + (i % 3), 0.55 + 0.19 * sin(i), s];
      const scale = (oni ? 1.16 : 1.02) * (1 + 0.14 * sin(i * 4.3 + s)),
        length = reach * scale,
        end = tip + 32 * cos(i * 3 + s) + (oni ? (i < 3 ? 38 : -21) : 0),
        width = w * (oni ? 1.13 : 1),
        rise = arch + (oni ? 19 : 0),
        turn = hook * (s > 0 ? 1 : -0.61);
      const path = flow(
        [
          [12, root, spread * 0.83, width * 0.64],
          [-58, root * 0.52 + rise * 0.48, spread * 1.16, width],
          [-length * 0.46, rise, flare * 0.83, width * 0.94],
          [
            -length * 0.68,
            0.55 * rise + 0.45 * end + turn,
            flare * 1.08,
            width * 0.64,
          ],
          [
            -length * 0.86,
            0.21 * rise + end * 0.79 + turn * 0.72,
            flare,
            width * 0.29,
          ],
          [-length, end, flare * 0.88, 0.2],
        ].map(([x, y, z, radius]) => [
          x / 1000,
          y / 1000,
          (s * z) / 1000,
          radius / 1000,
          radius * 0.00071,
        ]),
      );
      const blend = {
        bone: curl,
        weights: path.map((_, j) => j / (path.length - 1)),
      };
      sweep(
        b,
        [
          0xfff2df, 0xd8ccdb, 0xfff4df, 0xcabcce, 0xeee2dc, 0xb19eb6, 0xddd0db,
          0xa18ca9,
        ][i],
        path,
        6,
        0.13,
        false,
        { material: "hair", blend },
      );
      sweep(
        b,
        ivory,
        path.map(([x, y, z, radius], j) => {
          const t = j / (path.length - 1);
          return [
            x + 0.018 * t * t,
            y + radius * 0.33 + turn * 0.0013 * t ** 4,
            z + s * (radius * 0.52 + 0.014 * t ** 3),
            radius * 0.24,
            radius * 0.18,
          ];
        }),
        5,
        0.11,
        false,
        { material: "hair", blend },
      );
    }
}

function oniFace(r: Rig, skin: number, eye: number, outward = false) {
  const b = r.head;
  const red = skin === vermilion;
  const cheek = red ? 0x9f2729 : skin;
  surface(b, {
    color: skin,
    gloss: 0.18,
    material: red ? materials.skin : materials.lacquer,
    bevel: 0.36,
    sides: 20,
    sections: [
      [-0.019, 0.003, 0, 0.061, 0.053],
      [0.001, 0.048, 0, 0.087, 0.082],
      [0.016, 0.092, 0, 0.104, 0.098],
      [0.004, 0.127, 0, 0.098, 0.107],
      [-0.006, 0.164, 0, 0.093, 0.1],
      [-0.015, 0.201, 0, 0.073, 0.066],
      [-0.019, 0.218, 0, 0.038, 0.039],
    ],
  });
  const jaw = red ? secondaryJoint(b, "mandible", [0.031, 0.049, 0]) : b;
  const chin = red ? secondaryJoint(jaw, "chin", [-0.031, -0.049, 0]) : b;
  surface(chin, {
    color: cheek,
    material: red ? materials.skin : materials.lacquer,
    gloss: 0.19,
    bevel: red ? 0.65 : 0.49,
    sides: red ? 9 : 14,
    sections: [
      [0.022, 0.055, 0, 0.082, 0.024],
      [0.058, 0.006, 0, 0.085, 0.032],
      [0.103, -0.021, 0, 0.077, 0.025],
      [0.146, -0.035, 0, 0.061, 0.02],
      [0.177, -0.026, 0, 0.042, 0.014],
    ],
  });
  surface(b, {
    color: 0x180b18,
    gloss: 0.03,
    joints: red ? [[0.42, 1, chin]] : [],
    bevel: 0.32,
    sections: [
      [0.13, 0.066, 0, 0.077, 0.036],
      [0.141, 0.04, 0, 0.085, 0.038],
      [0.138, 0.011, 0, 0.076, 0.033],
      [0.128, -0.024, 0, 0.062, 0.03],
    ],
  });
  surface(b, {
    color: skin,
    bevel: 0.53,
    sides: 10,
    material: red ? materials.skin : materials.lacquer,
    sections: [
      [0.073, 0.163, 0, 0.043, 0.021],
      [0.116, 0.12, 0, 0.029, 0.021],
      [0.158, 0.089, 0, 0.032, 0.02],
      [0.184, 0.073, 0, 0.023, 0.013],
    ],
  });
  if (red) {
    surface(chin, {
      color: 0x932329,
      material: materials.skin,
      gloss: 0.13,
      bevel: 0.54,
      sides: 8,
      steps: 2,
      sections: [
        [0.133, 0.002, 0, 0.069, 0.043],
        [0.141, -0.022, 0, 0.081, 0.052],
        [0.136, -0.049, 0, 0.061, 0.042],
        [0.118, -0.065, 0, 0.038, 0.024],
      ],
    });
    for (const s of [-1, 1]) {
      sweep(
        b,
        0x8b1625,
        [
          [0.02, 0.152, 0.097 * s, 0.021],
          [0.057, 0.157, s * 0.121, 0.035, 0.023],
          [0.124, 0.139, s * 0.088, 0.029, 0.026],
          [0.154, 0.117, s * 0.038, 0.014],
        ],
        5,
        0.18,
        false,
        { material: "skin" },
      );
      sweep(
        b,
        0xe05a39,
        [
          [0.016, 0.103, s * 0.102, 0.009],
          [0.053, 0.078, s * 0.121, 0.028, 0.022],
          [0.117, 0.068, s * 0.103, 0.015, 0.02],
          [0.147, 0.082, s * 0.074, 0.007],
        ],
        5,
        0.18,
        false,
        { material: "skin" },
      );
      sweep(
        b,
        ink,
        [
          [0.012, 0.105, s * 0.113, 0.001],
          [0.057, 0.081, s * 0.141, 0.009],
          [0.097, 0.062, s * 0.126, 0.005],
          [0.069, 0.04, s * 0.114, 0.001],
        ],
        5,
        0.06,
        false,
      );
      sweep(
        chin,
        0xa1312c,
        [
          [0.009, 0.067, s * 0.08, 0.016],
          [0.045, 0.024, s * 0.106, 0.031, 0.019],
          [0.098, -0.015, s * 0.091, 0.037, 0.021],
          [0.157, -0.031, s * 0.056, 0.018],
        ],
        5,
        0.2,
        false,
        { material: "skin" },
      );
      line(chin, ink, 0.004, [
        [0.056, 0.024, s * 0.123],
        [0.096, -0.023, s * 0.111],
        [0.161, -0.047, s * 0.057],
      ]);
      for (const j of [0, 1])
        sweep(
          chin,
          ivory,
          [
            [0.178, -0.012, s * (0.016 + j * 0.025), 0.011],
            [0.186, 0.006, s * (0.016 + j * 0.025), 0.008],
            [0.185, 0.017 - j * 0.005, s * (0.015 + j * 0.025), 0.001],
          ],
          5,
          0.31,
          false,
          { material: "bone" },
        );
    }
  }
  for (const s of [-1, 1]) {
    sweep(
      b,
      cheek,
      [
        [0.014, 0.085, s * 0.08, 0.037],
        [-0.05, 0.121, s * 0.139, 0.023],
        [-0.108, 0.189, s * 0.177, 0.001],
      ],
      6,
      0.26,
    );
    sweep(
      b,
      midnight,
      [
        [0.048, 0.147, s * 0.096, 0.013],
        [0.103, 0.113, s * 0.099, 0.028],
        [0.157, 0.095, s * 0.037, 0.017],
      ],
      7,
      0.09,
      false,
    );
    sweep(
      b,
      eye,
      flow([
        [0.06, 0.136, s * 0.116, 0.001],
        [0.108, 0.111, s * 0.119, 0.013],
        [0.145, 0.102, s * 0.084, 0.011],
        [0.162, 0.099, s * 0.042, 0.002],
      ]),
      7,
      2,
      false,
    );
    sweep(
      b,
      0xffffad,
      [
        [0.089, 0.118, s * 0.127, 0],
        [0.12, 0.109, s * 0.122, 0.006],
        [0.153, 0.102, s * 0.075, 0.001],
      ],
      6,
      2,
      false,
    );
    sweep(
      b,
      cheek,
      flow([
        [0.014, 0.142, s * 0.101, 0.014],
        [0.066, 0.155, s * 0.106, 0.027],
        [0.11, 0.137, s * 0.093, 0.022],
        [0.149, 0.117, s * 0.04, 0.014],
      ]),
      8,
      0.19,
      false,
    );
    sweep(
      b,
      skin,
      [
        [0.038, 0.084, s * 0.085, 0.039],
        [0.091, 0.075, s * 0.106, 0.022],
        [0.149, 0.079, s * 0.073, 0.011],
      ],
      7,
      0.19,
      false,
    );
    line(b, 0x35142a, 0.005, [
      [0.082, 0.068, s * 0.117],
      [0.119, 0.049, s * 0.096],
      [0.153, 0.038, s * 0.088],
    ]);
    if (!red)
      for (let j = 0; j < 2; j++)
        sweep(
          b,
          cheek,
          [
            [0.053, 0.197, s * (0.072 - j * 0.03), 0.011],
            [0.104, 0.16, s * (0.048 - j * 0.022), 0.015],
            [0.136, 0.126, s * (0.024 - j * 0.019), 0.008],
          ],
          6,
          0.22,
          false,
        );
    sweep(
      b,
      skin,
      [
        [0.113, 0.083, s * 0.044, 0.023],
        [0.157, 0.067, s * 0.051, 0.019],
        [0.183, 0.065, s * 0.029, 0.012],
      ],
      7,
      0.19,
      false,
    );
    orb(
      b,
      midnight,
      [0.172, 0.067, s * 0.044],
      [0.013, 0.005, 0.009],
      0.15,
      false,
    );
    for (let i = 0; i < 5; i++) {
      const x = 0.107 + i * 0.018,
        z = s * (0.094 - i * i * 0.0038),
        y = 0.06 - i * 0.002;
      sweep(
        b,
        ivory,
        [
          [x, y, z, 0.011],
          [x + 0.008, y - 0.014, z, 0.009],
          [x + 0.014, y - (i === 2 ? 0.049 : 0.022), z, 0.001],
        ],
        6,
        0.32,
        false,
        { material: "bone" },
      );
    }
    if (red)
      sweep(
        chin,
        ivory,
        flow([
          [0.126, -0.024, s * 0.078, 0.023],
          [0.158, -0.009, s * 0.099, 0.02],
          [0.195, 0.022, s * 0.11, 0.014],
          [0.206, 0.067, s * 0.092, 0],
        ]),
        8,
        0.38,
        true,
        { material: "bone" },
      );
    if (outward) {
      const horn = flow([
        [0.042, 0.156, s * 0.071, 0.046],
        [0.069, 0.213, s * 0.095, 0.037],
        [0.081, 0.272, s * 0.132, 0.028],
        [0.069, 0.324, s * 0.157, 0.017],
        [0.03, 0.384, s * 0.163, 0],
      ]);
      sweep(b, 0xbb7838, horn, 9, 0.63, true, { material: "horn" });
      sweep(
        b,
        0xf6cf84,
        horn.map(([x, y, z, w]) => [
          x + w * 0.55,
          y,
          z + s * w * 0.57,
          w * 0.24,
        ]),
        5,
        0.58,
        false,
        { material: "horn" },
      );
      for (const j of [1, 2, 3])
        sweep(
          b,
          0x74402a,
          horn
            .slice(j, j + 2)
            .map(([x, y, z, w], i) => [x, y, z, w * (i ? 1 : 1.1)]),
          9,
          0.51,
          false,
          { material: "horn" },
        );
    }
  }
}
// Dimensions in thousandths of standing height. Each ring specifies four
// independent extents. The front seam is angle zero, the outer seam pi/2.
// Preserve the Wasm ring weights while cutting the planes in bind space.
type FleshRing = [
  y: number,
  x: number,
  z: number,
  front: number,
  back: number,
  outer: number,
  inner: number,
];
const vermilion = 0xbc382c,
  ink = 0x5f1b2a;
function carve(
  b: Bone,
  s: number,
  rings: FleshRing[],
  bone: Bone,
  joints: Surface["joints"],
  form: (
    angle: number,
    y: number,
  ) => [relief: number, shade: number, drop?: number],
  sides = 40,
  lengthScale = 1,
) {
  function sample(a: number, y: number, out = 0) {
    let i = 0;
    while (i < rings.length - 2 && rings[i + 1][0] > y) i++;
    const lo = rings[i],
      hi = rings[i + 1],
      t = (y - lo[0]) / (hi[0] - lo[0]);
    const axis = (j: number) => lo[j] + (hi[j] - lo[j]) * t;
    const [raise, shade, drop = 0] = form(a, y);
    const x = cos(a),
      z = sin(a);
    const point: Point = [
      (axis(1) + x * (axis(x >= 0 ? 3 : 4) + raise + out)) / 1000,
      (y * lengthScale + drop) / 1000,
      (s * (axis(2) + z * (axis(z >= 0 ? 5 : 6) + raise + out))) / 1000,
    ];
    return { point, shade };
  }
  surface(b, {
    color: vermilion,
    material: materials.skin,
    gloss: 0.12,
    steps: 2,
    sides,
    bone,
    joints,
    axis: [0, 0, -1],
    sections: rings.map(([y]) => [0, y / 1000, 0, 0.05, 0.05]),
    sculpt(g) {
      const p = g.getAttribute("position"),
        c = g.getAttribute("color");
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i) * s,
          y = p.getY(i) * 1000;
        if (Math.hypot(x, z) < 0.001) {
          const [, cx, cz] = y > rings[1][0] ? rings[0] : rings.at(-1)!;
          p.setXYZ(i, cx / 1000, (y * lengthScale) / 1000, (s * cz) / 1000);
          continue;
        }
        const { point, shade } = sample(Math.atan2(z, x), y);
        p.setXYZ(i, ...point);
        // Warm the upper planes and carry cooler reflected light into the flanks.
        const light = Math.max(0, shade - 0.7),
          side = Math.max(0, -x * 20);
        c.setXYZ(
          i,
          0.789 * shade - 0.059 * side,
          0.055 + 0.276 * light,
          0.115 + 0.079 * light + 0.044 * side,
        );
      }
      g.computeVertexNormals();
    },
  });
  // Paint on the same section map as the muscle planes. Subdivide the
  // brush path where it turns around a silhouette.
  return (anchor: Bone, hue: number, path: Point[]) => {
    const stroke: Section[] = [];
    for (let i = 1; i < path.length; i++) {
      const [a, y, w] = path[i - 1],
        [end, h, r] = path[i],
        n = Math.ceil(Math.max(1, Math.abs(end - a) * 9, Math.abs(h - y) / 6));
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        const t = j / n,
          width = w + (r - w) * t;
        const { point } = sample(a + (end - a) * t, y + (h - y) * t, 0.4);
        stroke.push([...point, width / 1550]);
      }
    }
    sweep(b, hue, stroke, 5, 0.05, false, {
      material: "cloth",
      blend: { bone: anchor, weights: stroke.map(() => 1) },
    });
  };
}
const wedge = (x: number) => Math.max(0, 1 - Math.abs(x));
function anatomy(r: Rig) {
  const paint = carve(
    r.hips,
    1,
    [
      [393, 39, 0, 36, 41, 43, 43],
      [362, 32, 0, 42, 51, 47, 47],
      [337, 17, 0, 44, 57, 52, 52],
      [315, 6, 0, 47, 65, 65, 65],
      [293, -4, 0, 54, 74, 93, 93],
      [269, -6, 0, 71, 85, 143, 143],
      [251, -6, 0, 84, 94, 158, 158],
      [231, -4, 0, 93, 97, 155, 155],
      [210, -4, 0, 99, 99, 150, 150],
      [187, -5, 0, 97, 96, 143, 143],
      [170, -6, 0, 88, 90, 132, 132],
      [157, -5, 0, 83, 85, 121, 121],
      [136, -4, 0, 81, 79, 105, 105],
      [111, -3, 0, 76, 74, 91, 91],
      [86, -1, 0, 71, 68, 80, 80],
      [64, 0, 0, 68, 66, 76, 76],
      [44, 0, 0, 65, 68, 81, 81],
      [10, 0, 0, 67, 77, 99, 99],
      [-31, -6, 0, 60, 79, 97, 97],
    ],
    r.head,
    [
      [0, 0.13, r.neck!],
      [0.13, 0.3, r.torso],
      [0.69, 0.85, r.lumbar!],
      [0.85, 1, r.hips],
    ],
    (a, y) => {
      const u = Math.abs(a),
        front = wedge(u / 1.57);
      // Fan the fibres upward to the humerus. The costal margin rises
      // laterally and the medial groove fades out above the manubrium.
      const rise = 26 * Math.min(1, u * u),
        sternum = wedge(u / 0.15) * wedge((y - 203) / 66),
        pec = wedge((y - 204 - rise * 0.65) / 53) * wedge((u - 0.54) / 0.92),
        fold = wedge((y - 169 - rise) / 13) * wedge((u - 0.45) / 0.72),
        clavicle = wedge((y - 243 - 14 * u) / 18) * wedge((u - 0.77) / 0.88),
        neck =
          wedge((y - 302) / 62) * wedge((u - 0.28 - (y - 263) * 0.012) / 0.35),
        hollow = wedge((y - 268) / 45) * wedge(u / 0.46),
        trap = wedge((y - 325 + 33 * u) / 48) * wedge((u - 1.93) / 1.1),
        waist = wedge((y - 109) / 65),
        seam = wedge((u - 0.58 - (y - 103) * 0.004) / 0.16) * waist,
        oblique = wedge((u - 1.04 + (y - 104) * 0.006) / 0.52) * waist,
        serratus =
          wedge((u - 1.07) / 0.48) *
          wedge((y - 148) / 36) *
          wedge((y - 128 - u * 21) / 16),
        abdomen =
          wedge((u - 0.31) / 0.34) *
          (wedge((y - 137 - 9 * a) / 25) +
            0.76 * wedge((y - 101 + 5 * a) / 23) +
            0.48 * wedge((y - 69) / 29)),
        back = wedge((u - 2.42) / 0.73) * wedge((y - 207) / 90);
      return [
        pec * 14 +
          clavicle * 11 +
          neck * 12 +
          trap * 10 -
          hollow * 6 -
          4 * fold -
          5 * sternum +
          8 * abdomen -
          3 * seam +
          oblique * 8 +
          serratus * 6 +
          back * 12,
        0.91 +
          pec * 0.17 +
          clavicle * 0.25 +
          neck * 0.21 +
          trap * 0.12 -
          hollow * 0.16 -
          fold * 0.24 -
          0.18 * sternum +
          0.12 * abdomen -
          0.13 * seam +
          0.13 * serratus,
        wedge((y - 190) / 78) * rise * 0.46 -
          5 * wedge((y - 246) / 32) * front +
          waist * (4 * sin(a * 3) - 5 * u) * front,
      ];
    },
    64,
  );
  for (const s of [-1, 1]) {
    paint(r.torso, ink, [
      [0.12 * s, 234, 0],
      [0.53 * s, 222, 5],
      [1.08 * s, 231, 8],
      [1.39 * s, 243, 1],
    ]);
    paint(r.torso, ink, [
      [0.48 * s, 222, 4],
      [0.78 * s, 207, 5],
      [1.05 * s, 219, 4],
      [0.77 * s, 187, 0],
    ]);
  }
}

function oniLeg(r: Rig, t: Bone, k: Bone, f: Bone, s: number) {
  const paint = carve(
    t,
    s,
    [
      [32, -4, -17, 51, 58, 49, 52],
      [-7, -5, -6, 66, 77, 65, 60],
      [-54, -5, 0, 71, 81, 71, 64],
      [-98, 0, 3, 73, 76, 69, 61],
      [-137, 5, 3, 71, 66, 64, 55],
      [-169, 8, 0, 62, 55, 54, 50],
      [-201, 9, 0, 51, 45, 44, 48],
      [-226, 6, 0, 45, 39, 41, 43],
      [-248, 3, 0, 46, 33, 41, 40],
      [-266, 0, 0, 41, 32, 37, 36],
      [-286, -5, 0, 38, 42, 39, 41],
      [-314, -9, 2, 39, 56, 48, 47],
      [-341, -11, 2, 41, 60, 50, 46],
      [-372, -10, 0, 39, 47, 41, 39],
      [-409, -7, 0, 34, 36, 32, 31],
      [-444, -5, 0, 29, 30, 25, 26],
      [-469, -2, 0, 28, 28, 29, 30],
      [-496, 0, 0, 28, 27, 30, 31],
    ],
    r.hips,
    [
      [0, 0.11, t],
      [6 / 17, 10 / 17, k],
      [0.9, 1, f],
    ],
    (a, y) => {
      const d = -y,
        u = Math.abs(a),
        quad = wedge((d - 133) / 90),
        split = wedge((a - 0.69 + (d - 135) * 0.004) / 0.18) * quad,
        outer = wedge((a - 1.15) / 0.67) * quad,
        inner = wedge((a + 0.63) / 0.45) * wedge((d - 193) / 50),
        rectus = wedge((a - 0.05) / 0.49) * quad,
        hamstring = wedge((u - 2.5) / 0.76) * wedge((d - 113) / 102),
        knee = wedge(a / 0.76) * wedge((d - 247) / 31),
        calf = wedge((d - 332 - 9 * sin(a)) / 70),
        belly = calf * wedge((u - 2.14) / 0.81),
        tendon = wedge((PI - u) / 0.48) * wedge((d - 414) / 68),
        tibia = wedge((a - 0.13) / 0.38) * wedge((d - 339) / 86);
      return [
        outer * 10 +
          inner * 12 +
          rectus * 10 +
          hamstring * 11 -
          split * 8 +
          knee * 10 +
          belly * 11 +
          tendon * 7 +
          tibia * 6,
        0.88 +
          outer * 0.18 +
          inner * 0.24 +
          rectus * 0.19 -
          split * 0.24 +
          knee * 0.19 +
          belly * 0.16 +
          tibia * 0.18,
        -6 * knee + 5 * inner - 6 * outer,
      ];
    },
    40,
    oniStride,
  );
  paint(t, ink, [
    [2.59, -104, 1],
    [1.51, -106, 7],
    [0.93, -127, 6],
    [0.66, -108, 4],
    [0.09, -145, 0],
  ]);
  paint(t, ink, [
    [2.1, -115, 1],
    [1.41, -129, 5],
    [1.19, -158, 5],
    [0.88, -134, 3],
    [0.69, -191, 0],
  ]);
  paint(k, ink, [
    [2.65, -314, 0],
    [1.63, -340, 6],
    [0.89, -322, 4],
    [1.2, -374, 0],
  ]);
  paint(k, ink, [
    [-2.38, -310, 0],
    [-1.54, -336, 4.5],
    [-1.08, -317, 4],
    [-0.75, -358, 0],
  ]);
  // Catch the patella between the condyles, with the top lip following
  // the femur and the point rolling onto the tibial crest in a crouch.
  surface(k, {
    color: 0x512334,
    material: materials.lacquer,
    gloss: 0.35,
    axis: [0, 0, -1],
    sides: 10,
    bevel: 0.6,
    steps: 3,
    bone: t,
    joints: [[0, 1, k]],
    sections: [
      [0.042, 0.029, 0, 0.018, 0.009],
      [0.05, 0.012, 0, 0.034, 0.012],
      [0.054, -0.006, 0, 0.033, 0.012],
      [0.046, -0.024, 0, 0.022, 0.009],
      [0.038, -0.042, 0, 0.006, 0.004],
    ],
  });
  // A fitted wrap leaves the Achilles exposed above the sandal.
  surface(k, {
    color: midnight,
    material: materials.cloth,
    axis: [0, 0, -1],
    sides: 16,
    sections: [
      [-0.008, -0.174, 0, 0.04, 0.043],
      [-0.006, -0.199, 0, 0.034, 0.037],
      [-0.004, -0.222, 0, 0.03, 0.032],
      [-0.003, -0.237, 0, 0.031, 0.031],
    ],
  });
  for (const [y, w, x] of [
    [-0.18, 0.042, -0.007],
    [-0.223, 0.033, -0.004],
  ]) {
    sweep(
      k,
      bronze,
      [
        [x, y + 0.004, 0, w],
        [x, y - 0.004, 0, w],
      ],
      14,
      0.59,
      false,
    );
  }
  warFoot(f, s, true);
}
function oniShoulder(arm: Bone) {
  const a = secondaryJoint(arm, "oniSode", [0, 0, -0.004]);
  a.scale.setScalar(0.85);
  surface(a, {
    color: 0x312b41,
    material: materials.steel,
    sides: 10,
    steps: 2,
    bevel: 0.4,
    gloss: 0.73,
    sections: [
      [0, 0.068, 0.011, 0.026, 0.035],
      [0, 0.055, 0.013, 0.057, 0.068],
      [0, 0.026, 0.011, 0.079, 0.084],
      [0, 0.006, 0.009, 0.079, 0.089],
    ],
  });
  for (let i = 0; i < 2; i++) {
    const y = 0.047 - i * 0.041;
    lamella(
      a,
      1.52,
      3.14,
      [y, 0.08 + i * 0.01, 0.064 + i * 0.02, 0.019],
      [y - 0.05, 0.096 + i * 0.005, 0.087 + i * 0.01, 0.022],
      i ? 0x3a3a4c : 0x202237,
      i ? bronze : steel,
      3,
      i ? 0xc33c30 : bronze,
      0.013,
    );
  }
  for (const x of [-0.056, -0.014, 0.031]) {
    const y = 0.047 - 0.27 * Math.abs(x);
    sweep(
      a,
      bronze,
      [
        [x, y, 0.04, 0.02],
        [x, y + 0.011, 0.058, 0.017],
      ],
      7,
      0.89,
      false,
    );
    sweep(
      a,
      0x8b8993,
      [
        [x, y + 0.006, 0.047, 0.018],
        [x, y + 0.021, 0.063, 0.014],
        [x - 0.014, y + 0.048, 0.087 - 0.4 * x, 0.002],
      ],
      5,
      0.86,
      false,
      { material: "steel", creaseCaps: true },
    );
  }
}
function oniArm(r: Rig, a: Bone, e: Bone, h: Bone, s: number) {
  const paint = carve(
    a,
    s,
    [
      [47, -6, -47, 28, 37, 28, 26],
      [37, -8, -24, 44, 50, 52, 42],
      [19, -7, -4, 56, 61, 63, 51],
      [-9, -4, 3, 60, 65, 65, 53],
      [-36, -2, 5, 56, 66, 59, 50],
      [-62, 1, 3, 53, 64, 52, 49],
      [-89, 5, 1, 54, 65, 48, 47],
      [-109, 6, 0, 55, 61, 45, 46],
      [-135, 4, 0, 49, 54, 41, 43],
      [-160, -3, 0, 38, 44, 37, 36],
      [-184, -5, 0, 34, 43, 36, 36],
      [-200, -2, 2, 41, 38, 42, 37],
      [-221, 5, 4, 49, 47, 51, 44],
      [-242, 8, 4, 49, 46, 49, 42],
      [-264, 6, 3, 45, 42, 43, 39],
      [-293, 3, 0, 37, 35, 36, 32],
      [-323, 0, 0, 30, 27, 28, 29],
      [-348, 0, 0, 27, 25, 28, 26],
      [-362, 0, 0, 24, 24, 26, 24],
    ],
    r.torso,
    [
      [0, 0.2, a],
      [8 / 18, 12 / 18, e],
      [0.88, 1, h],
    ],
    (u, y) => {
      const d = -y,
        v = Math.abs(u),
        cap = wedge((d - 11) / 72),
        deltoid =
          cap *
          (wedge((u - 1.4) / 0.63) +
            0.91 * wedge((u - 0.34) / 0.59) +
            0.88 * wedge((u - 2.47) / 0.62)),
        insert =
          wedge((d - 82 + 36 * Math.abs(u - 1.34)) / 13) *
          wedge((u - 1.34) / 1.32),
        biceps = wedge((d - 104) / 72) * wedge((u - 0.03) / 1.02),
        split =
          wedge((u - 1.01 + (d - 113) * 0.005) / 0.23) * wedge((d - 109) / 52),
        triceps = wedge((d - 94) / 81) * wedge((v - 2.32) / 0.97),
        elbow = wedge((d - 181) / 26) * wedge((PI - v) / 0.65),
        forearm = wedge((d - 232) / 90),
        extensor = wedge((u - 1.41 - (d - 234) * 0.008) / 0.55) * forearm,
        groove = wedge((u - 0.87 - (d - 234) * 0.008) / 0.21) * forearm,
        flexor = wedge((u - 0.28 - (d - 230) * 0.008) / 0.58) * forearm;
      return [
        13 * deltoid -
          4 * insert +
          8 * biceps -
          7 * split +
          11 * triceps +
          10 * elbow +
          12 * extensor -
          7 * groove +
          11 * flexor,
        0.91 +
          0.21 * deltoid -
          0.19 * insert +
          0.18 * biceps -
          0.21 * split +
          0.14 * triceps +
          0.21 * extensor -
          0.29 * groove +
          0.18 * flexor,
        -10 * deltoid + 7 * triceps - 6 * elbow,
      ];
    },
  );
  for (const i of [0, 1]) {
    paint(a, ink, [
      [-0.71, -35 - i * 19, 0],
      [0.42, -24 - i * 19, 5],
      [1.31, -55 - i * 17, 7],
      [2.17, -21 - i * 22, 5],
      [2.86, -33 - i * 21, 0],
    ]);
  }
  paint(a, ink, [
    [0.46, -43, 3],
    [0.82, -89, 6],
    [0.25, -67, 4],
    [0.68, -127, 0],
  ]);
  paint(a, ink, [
    [2.14, -47, 2],
    [1.67, -91, 6],
    [1.34, -78, 4],
    [1.48, -139, 0],
  ]);
  paint(e, ink, [
    [2.48, -229, 0],
    [1.91, -248, 5],
    [1.42, -266, 3],
    [1.26, -238, 4],
    [0.49, -274, 0],
  ]);
  for (const [y, radius, hue] of [
    [-0.115, 0.041, midnight],
    [-0.125, 0.038, bronze],
    [-0.141, 0.033, 0x302133],
    [-0.156, 0.031, gold],
  ])
    trim(e, y, radius, hue, 0.015, 0.48);
}

// Roll the outer deltoid into the triceps, and split the front of each
// thigh along the oblique seam between the two heads of the quadriceps.
// Work in limb-local coordinates so the same cuts follow both sides.
function limbRelief(side: number, arm: boolean) {
  return (g: BufferGeometry) => {
    const p = g.getAttribute("position"),
      c = g.getAttribute("color");
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        d = -p.getY(i),
        z = p.getZ(i) * side;
      const ridge = (
        center: number,
        width: number,
        along: number,
        length: number,
      ) =>
        Math.exp(-(((center - x) / width) ** 2 + ((d - along) / length) ** 2));
      const outer = Math.min(1, Math.max(0, z / 0.032));
      const front = Math.min(1, Math.max(0, x / 0.032));
      const seam = arm
        ? ridge(0.03 - 0.29 * d, 0.011, 0.106, 0.052) +
          ridge(0.042 - 0.26 * (d - 0.21), 0.009, 0.246, 0.056)
        : ridge(0.036 + 0.15 * (d - 0.132), 0.012, 0.163, 0.069) +
          ridge(0.002, 0.008, 0.342, 0.053);
      const muscle = arm
        ? ridge(-0.017, 0.029, 0.041, 0.047) +
          ridge(0.029, 0.031, 0.121, 0.045) +
          ridge(0.016, 0.024, 0.248, 0.05)
        : ridge(0.007, 0.044, 0.131, 0.079) +
          ridge(-0.022, 0.029, 0.325, 0.056);
      const tendon = arm
        ? ridge(0.048, 0.04, 0.121, 0.041) *
          Math.exp(-((z + 0.012) ** 2) / 0.00069)
        : ridge(0.052, 0.05, 0.192, 0.046) *
          Math.exp(-((z + 0.021) ** 2) / 0.00081);
      p.setZ(i, side * (z + outer * (0.007 * muscle - 0.006 * seam)));
      p.setX(i, x + 0.008 * front * tendon);
      const shade =
        1 + outer * (0.06 * muscle - 0.16 * seam) + front * 0.09 * tendon;
      c.setXYZ(i, c.getX(i) * shade, c.getY(i) * shade, c.getZ(i) * shade);
    }
    g.computeVertexNormals();
  };
}

function shimenawa(r: Rig) {
  surface(r.hips, {
    color: midnight,
    gloss: 0.21,
    sides: 48,
    pleats: 12,
    amplitude: 0.065,
    sections: [
      [0, 0.052, 0, 0.08, 0.069],
      [0, 0.006, 0, 0.099, 0.079],
      [0, -0.04, 0, 0.108, 0.085],
    ],
  });
  for (const { t, s } of both(r)) {
    surface(t, {
      color: 0x452337,
      material: materials.cloth,
      pleats: 8,
      amplitude: 0.048,
      sides: 40,
      bone: r.hips,
      joints: [[0.01, 0.57, t]],
      sections: [
        [0, 0.028, -s * 0.027, 0.055, 0.068],
        [0, -0.008, -s * 0.012, 0.075, 0.086],
        [0, -0.036, 0, 0.083, 0.092],
        [0, -0.059, s * 0.003, 0.082, 0.092],
      ],
    });
    for (const [y, hue, d] of [
      [-0.057, midnight, 0.005],
      [-0.049, bronze, 0.0025],
    ]) {
      sweep(
        t,
        hue,
        [
          [0, y + d, 0.003 * s, 0.097, 0.086],
          [0, y - d, 0.003 * s, 0.097, 0.086],
        ],
        20,
        0.49,
        false,
        { creaseCaps: true },
      );
    }
  }
  // Three twisted strands wind continuously round the sash. Use equal
  // pitch at the four quadrant joins so the braid closes at the back.
  for (let j = 0; j < 3; j++)
    for (let q = 0; q < 4; q++) {
      surface(r.hips, {
        color: [0xd39144, 0xffd584, 0xaa622f][j],
        gloss: 0.14,
        steps: 2,
        sides: 7,
        sections: Array.from({ length: 31 }, (_, i) => {
          const a = PI * (q + i / 30) * 0.5,
            phase = 16 * a + (j * 2 * PI) / 3;
          return [
            (0.076 + 0.008 * cos(phase)) * cos(a),
            0.034 + 0.009 * sin(phase) - 0.009 * cos(a),
            (0.098 + 0.008 * cos(phase)) * sin(a),
            0.007,
            0.007,
          ];
        }),
      });
    }
  for (const s of [-1, 1]) {
    surface(r.hips, {
      color: bronze,
      pleats: 5,
      amplitude: 0.095,
      sides: 16,
      joints: [[0.2, 0.94, s === 1 ? r.thigh : r.offThigh]],
      sections: [
        [0.084, 0.027, 0, 0.012, 0.013],
        [0.094, 0.011, 0.015 * s, 0.015, 0.013],
        [0.106, -0.037, 0.028 * s, 0.008, 0.009],
        [0.104, -0.079, 0.046 * s, 0.016, 0.013],
      ],
    });
  }
}

function oni(r: Rig) {
  anatomy(r);
  legArmor(r, steel, gold, true);
  arms(r, vermilion, steel, gold, true);
  shimenawa(r);
  oniFace(r, vermilion, 0xffbd35, true);
  ashMane(r, true);
  const k = r.weapon;
  surface(k, {
    color: 0x572b25,
    gloss: 0.29,
    sides: 12,
    sections: [
      [-0.182, 0, 0, 0.025, 0.025],
      [0.02, 0, 0, 0.025, 0.025],
      [0.214, 0, 0, 0.027, 0.027],
      [0.276, 0, 0, 0.041, 0.041],
    ],
  });
  // Frayed grip wraps stop short of the iron socket.
  for (let i = 0; i < 15; i++) {
    const x = -0.145 + i * 0.022;
    if (Math.abs(x) < 0.05) continue;
    sweep(
      k,
      i % 3 ? 0x9b5032 : bronze,
      [
        [x - 0.008, 0, 0, 0.027],
        [x + 0.006, 0, 0, 0.028],
      ],
      9,
      0.44,
      false,
      { creaseCaps: true },
    );
  }
  surface(k, {
    color: 0x242437,
    material: materials.steel,
    gloss: 0.54,
    creaseDegrees: 28,
    sides: 10,
    steps: 3,
    sections: [
      [0.237, 0, 0, 0.034, 0.034],
      [0.284, 0, 0, 0.048, 0.048],
      [0.473, 0, 0, 0.059, 0.059],
      [0.72, 0, 0, 0.076, 0.076],
      [0.773, 0, 0, 0.077, 0.077],
      [0.801, 0, 0, 0.063, 0.063],
    ],
  });
  for (const [x, w] of [
    [-0.172, 0.036],
    [0.205, 0.032],
    [0.267, 0.05],
    [0.511, 0.066],
    [0.747, 0.084],
    [0.783, 0.078],
  ]) {
    sweep(
      k,
      x > 0.3 ? steel : bronze,
      [
        [x - 0.017, 0, 0, w * 0.86],
        [x - 0.011, 0, 0, w],
        [x + 0.011, 0, 0, w],
        [x + 0.017, 0, 0, w * 0.88],
      ],
      10,
      0.61,
      false,
      { creaseCaps: true },
    );
    sweep(
      k,
      x > 0.3 ? 0xa49b94 : gold,
      [
        [x - 0.011, 0, 0, w + 0.001],
        [x - 0.006, 0, 0, w + 0.001],
      ],
      10,
      0.68,
      false,
    );
  }
  for (let j = 0; j < 10; j++) {
    const a = (j * PI) / 5,
      y = cos(a),
      z = sin(a);
    line(
      k,
      j % 2 ? 0x494856 : steel,
      0.003,
      [
        [0.285, 0.048 * y, 0.048 * z],
        [0.51, 0.062 * y, 0.062 * z],
        [0.752, 0.077 * y, 0.077 * z],
      ],
      0.9,
    );
  }

  for (const [i, x] of [0.312, 0.39, 0.465, 0.574, 0.65, 0.712].entries()) {
    const d = 0.048 + 0.063 * (x - 0.285);
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3 + [0, 0.41, 0.14, 0.59, 0.23, 0.58][i];
      const h =
        [0.022, 0.032, 0.026, 0.036, 0.029, 0.025][i] +
        0.006 * sin(i * 3 + j * 5);
      const stud = (r: number, w: number): Section => [
        x + (r - d) * 0.18 + 0.005 * cos(4 * j + i),
        r * cos(a),
        r * sin(a),
        w,
      ];
      sweep(
        k,
        0x0e1220,
        [stud(d - 0.009, 0.029), stud(d + 0.008, 0.026)],
        6,
        0.56,
        false,
      );
      sweep(
        k,
        i === 3 ? 0x82746a : 0x58566a,
        [
          stud(d, 0.023),
          stud(d + 0.011, 0.024),
          stud(d + h, i % 2 ? 0.007 : 0.015),
          stud(d + h + 0.005, i % 2 ? 0.002 : 0.01),
        ],
        5,
        0.52,
        false,
        { creaseCaps: true, material: "steel" },
      );
    }
  }
  for (const [x, radius, hue] of [
    [0.799, 0.058, 0x131322],
    [0.803, 0.043, bronze],
    [0.808, 0.036, steel],
  ]) {
    sweep(
      k,
      hue,
      [
        [x - 0.006, 0, 0, radius],
        [x + 0.003, 0, 0, radius * 0.87],
      ],
      8,
      0.87,
      false,
      { creaseCaps: true },
    );
  }
  r.tip.position.set(0.747, -0.084, 0);
}
function kabuto(r: Rig, main: number, edging: number) {
  const b = r.head;
  surface(b, {
    color: main,
    gloss: 0.68,
    material: materials.lacquer,
    sides: 32,
    steps: 4,
    pleats: 12,
    amplitude: 0.021,
    sections: [
      [0, 0.128, 0, 0.129, 0.133],
      [0, 0.164, 0, 0.127, 0.126],
      [-0.006, 0.2, 0, 0.102, 0.101],
      [-0.008, 0.229, 0, 0.066, 0.068],
      [-0.007, 0.239, 0, 0.032, 0.034],
    ],
  });
  for (let j = 0; j < 4; j++) {
    const a = j * 1.6;
    line(
      b,
      edging,
      0.007,
      [
        [0.129 * cos(a), 0.132, 0.131 * sin(a)],
        [0.109 * cos(a), 0.187, 0.112 * sin(a)],
        [0, 0.24, 0],
      ],
      0.79,
    );
  }
  for (let i = 0; i < 3; i++) {
    const y = 0.141 - i * 0.043;
    sweep(
      b,
      main,
      [
        [-0.051, y, 0, 0.092, 0.128],
        [-0.078, y - 0.054, 0, 0.107, 0.149],
      ],
      9,
      0.51,
    );
    sweep(
      b,
      edging,
      [
        [-0.069, y - 0.042, 0, 0.11, 0.15],
        [-0.076, y - 0.053, 0, 0.111, 0.153],
      ],
      9,
      0.89,
      false,
    );
  }
  // A single arched brow under the crest, with a raised gold edge.
  const visor: Section[] = [
    [0.018, 0.134, -0.139, 0.006],
    [0.108, 0.14, -0.132, 0.011],
    [0.182, 0.13, -0.079, 0.01],
    [0.207, 0.125, 0, 0.009],
    [0.182, 0.13, 0.079, 0.01],
    [0.108, 0.14, 0.132, 0.011],
    [0.018, 0.134, 0.139, 0.006],
  ];
  sweep(b, main, flow(visor), 7, 0.68, false);
  line(
    b,
    edging,
    0.0048,
    flow(visor).map(([x, y, z]) => [x + 0.004, y - 0.005, z * 1.042]),
    0.91,
  );
  for (const s of [-1, 1]) {
    sweep(
      b,
      main,
      [
        [0.005, 0.151, 0.123 * s, 0.024],
        [0.109, 0.158, 0.108 * s, 0.024],
        [0.187, 0.151, 0.047 * s, 0.015, 0.052],
      ],
      8,
      0.54,
      true,
    );
    // Raised centre ridge, antiqued inside edge and bright outside bevel.
    const arc: Section[] = flow([
      [0.17, 0.175, 0, 0.033, 0.025],
      [0.17, 0.184, s * 0.096, 0.043, 0.026],
      [0.145, 0.214, s * 0.184, 0.042, 0.021],
      [0.096, 0.273, s * 0.254, 0.034, 0.014],
      [0.058, 0.353, s * 0.297, 0.018, 0.008],
      [0.049, 0.417, s * 0.32, 0.001],
    ]);
    sweep(b, 0xbf7834, arc, 6, 0.85, true, { material: "brass" });
    sweep(
      b,
      edging,
      arc.map(([x, y, z, w]) => [
        x + w * 0.52,
        y + w * 0.28,
        z,
        w * 0.54,
        w * 0.49,
      ]),
      5,
      0.94,
      false,
      { material: "brass" },
    );
    sweep(
      b,
      0xffdda0,
      arc.map(([x, y, z, w]) => [x + w * 0.85, y + w * 0.4, z, w * 0.091]),
      5,
      0.91,
      false,
    );
    for (let j = 0; j < 3; j++) {
      const y = 0.117 - 0.041 * j,
        z = s * (0.13 + 0.008 * j);
      plate(
        b,
        j % 2 ? 0x302738 : main,
        [
          [0.036, y, z],
          [-0.112, y + 0.025, z * 0.92],
          [-0.184, y - 0.03, z * 0.88],
          [-0.022, y - 0.063, z],
          [0.034, y - 0.044, z],
        ],
        0.018,
        0.57,
        false,
        0.007,
      );
      line(
        b,
        bronze,
        0.005,
        [
          [-0.166, y - 0.03, z + 0.005],
          [-0.019, y - 0.058, z + 0.005],
          [0.03, y - 0.042, z + 0.005],
        ],
        0.86,
      );
      for (const x of [-0.083, -0.031, 0.009])
        orb(
          b,
          edging,
          [x, y - 0.023, z + 0.004],
          [0.005, 0.006, 0.006],
          0.92,
          false,
        );
    }
  }
  sweep(
    b,
    bronze,
    [
      [0.193, 0.139, 0, 0.006],
      [0.192, 0.177, 0, 0.026, 0.044],
      [0.173, 0.218, 0, 0.009],
    ],
    5,
    0.85,
    false,
  );
  orb(b, bronze, [0.21, 0.178, 0], [0.008, 0.014, 0.012], 0.8, false);
}

function menpo(b: Bone) {
  // A dark continuous recess separates the visor and cheek bevel. Keep the
  // incandescent slit inside the rim even from the three-quarter view.
  surface(b, {
    color: 0x0c0816,
    material: materials.cloth,
    bevel: 0.54,
    sides: 14,
    steps: 2,
    sections: [
      [0, 0.165, 0, 0.115, 0.112],
      [0.018, 0.124, 0, 0.127, 0.135],
      [0.036, 0.069, 0, 0.119, 0.126],
      [0.062, 0.032, 0, 0.105, 0.109],
      [0.088, -0.016, 0, 0.084, 0.086],
    ],
  });
  for (const s of [-1, 1]) {
    const eye: Section[] = [
      [0.041, 0.12, s * 0.129, 0],
      [0.091, 0.111, s * 0.124, 0.014],
      [0.132, 0.101, s * 0.095, 0.014],
      [0.158, 0.092, s * 0.031, 0.002],
    ];
    sweep(b, 0xff8309, eye, 7, 2, false);
    sweep(
      b,
      0xfff794,
      eye.map(([x, y, z, w]) => [
        x + w * 0.54,
        y + 0.002,
        z + w * 0.66 * s,
        w * 0.58,
      ]),
      6,
      2,
      false,
    );
    sweep(
      b,
      0xb6ac96,
      [
        [0.002, 0.092, s * 0.109, 0.012],
        [0.055, 0.067, s * 0.126, 0.029, 0.022],
        [0.106, 0.053, s * 0.111, 0.027, 0.027],
        [0.161, 0.065, s * 0.065, 0.012],
      ],
      5,
      0.85,
      false,
    );
    sweep(
      b,
      0x778397,
      [
        [0.01, 0.075, s * 0.114, 0.012],
        [0.06, 0.02, s * 0.113, 0.039, 0.024],
        [0.115, -0.019, s * 0.092, 0.035, 0.027],
        [0.175, -0.038, s * 0.057, 0.026],
        [0.193, -0.03, 0, 0.024],
      ],
      6,
      0.83,
      false,
    );
    sweep(
      b,
      0xf2ce8e,
      [
        [0.136, 0.064, s * 0.096, 0.014],
        [0.16, 0.043, s * 0.094, 0.011],
        [0.173, 0.009, s * 0.085, 0],
      ],
      6,
      0.41,
      false,
      { material: "bone" },
    );
  }
  sweep(
    b,
    0x897c76,
    [
      [0.126, 0.123, 0, 0.013],
      [0.167, 0.089, 0, 0.021, 0.027],
      [0.195, 0.058, 0, 0.013, 0.045],
      [0.187, 0.047, 0, 0.006, 0.031],
    ],
    5,
    0.74,
    false,
  );
  surface(b, {
    color: 0x8b9097,
    bevel: 0.58,
    material: materials.steel,
    gloss: 0.81,
    sides: 10,
    steps: 2,
    sections: [
      [0.159, 0.005, 0, 0.064, 0.043],
      [0.161, -0.027, 0, 0.086, 0.057],
      [0.152, -0.052, 0, 0.066, 0.052],
      [0.139, -0.067, 0, 0.034, 0.031],
    ],
  });
  for (const i of [-1, 0, 1])
    line(b, 0x25182b, 0.004, [
      [0.202, 0.001, i * 0.026],
      [0.219, -0.024, i * 0.03],
      [0.206, -0.049, i * 0.019],
    ]);
}

function breastplate(b: Bone) {
  // Hammer the sternum and both chest planes from one lacquered shell.
  surface(b, {
    color: 0x33354c,
    material: materials.lacquer,
    axis: [0, 0, -1],
    bevel: 0.32,
    gloss: 0.65,
    sides: 40,
    steps: 3,
    sections: [
      [0, 0.207, 0, 0.063, 0.052],
      [0, 0.193, 0, 0.112, 0.07],
      [0.003, 0.17, 0, 0.131, 0.084],
      [0.006, 0.14, 0, 0.129, 0.09],
      [0.007, 0.111, 0, 0.116, 0.087],
      [0.007, 0.091, 0, 0.102, 0.081],
      [0.003, 0.084, 0, 0.096, 0.079],
    ],
    sculpt(g) {
      const p = g.getAttribute("position"),
        c = g.getAttribute("color");
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = Math.abs(p.getZ(i));
        const front = Math.max(0, x / 0.09),
          crest = wedge(z / 0.023),
          pec = wedge((z - 0.053) / 0.055) * wedge((y - 0.149) / 0.052);
        p.setX(i, x + front * (crest * 0.016 + pec * 0.018));
        p.setY(
          i,
          y - front * wedge((y - 0.084) / 0.073) * 0.018 * wedge(z / 0.09),
        );
        const shade = 0.84 + pec * 0.25 + crest * 0.21 + z * 0.64;
        c.setXYZ(i, 0.186 * shade, 0.208 * shade, 0.298 * shade);
      }
      g.computeVertexNormals();
    },
  });
  // One gilt collar line frames the seal. A single cord secures the cape.
  for (const s of [-1, 1]) {
    line(
      b,
      bronze,
      0.004,
      [
        [0.048, 0.203, s * 0.079],
        [0.077, 0.187, s * 0.054],
        [0.097, 0.171, s * 0.022],
        [0.112, 0.157, 0],
      ],
      0.84,
    );
  }
  line(
    b,
    crimson,
    0.007,
    [
      [-0.034, 0.204, 0.079],
      [0.026, 0.208, 0.085],
      [0.069, 0.183, 0.085],
      [0.089, 0.161, 0.078],
    ],
    0.21,
  );
  orb(b, gold, [0.089, 0.16, 0.078], [0.009, 0.012, 0.012], 0.82, false);
}
function cuirass(r: Rig, main: number, edging: number, gem: number) {
  const b = r.torso,
    lord = r.root.userData.keeper === 2;
  surface(b, {
    color: midnight,
    material: materials.cloth,
    bone: r.hips,
    joints: [
      [0.01, 0.26, r.lumbar!],
      [0.26, 0.62, b],
    ],
    bevel: 0.21,
    sections: [
      [0, -0.087, 0, 0.089, 0.066],
      [0, -0.025, 0, 0.078, 0.058],
      [0, 0.035, 0, 0.071, 0.055],
      [0, 0.103, 0, 0.096, 0.064],
      [0, 0.162, 0, 0.126, 0.072],
      [0, 0.191, 0, 0.112, 0.065],
      [0, 0.211, 0, 0.046, 0.04],
    ],
  });
  for (let i = 0; i < (lord ? 3 : 4); i++) {
    const y = 0.018 + i * 0.03,
      w = 0.08 + 0.009 * i,
      d = 0.061 + i * 0.006;
    surface(b, {
      color: main,
      material: materials.lacquer,
      gloss: 0.57,
      bevel: 0.35,
      sides: 20,
      steps: 3,
      sections: [
        [0, y + 0.026, 0, w, d],
        [0.002, y, 0, w + 0.004, d + 0.004],
        [0, y - 0.024, 0, w + 0.001, d + 0.003],
      ],
    });
    if (lord) continue;
    for (const s of [-1, 1]) {
      const z = s * w * 0.57;
      line(
        b,
        i === 3 ? edging : crimson,
        0.0035,
        [
          [d * 0.94, y + 0.013, z],
          [d * 0.94, y - 0.012, z + s * 0.009],
          [d * 0.91, y + 0.011, z + s * 0.017],
        ],
        0.41,
      );
    }
  }
  if (lord) {
    breastplate(b);
    orb(b, gem, [0.113, 0.153, 0], [0.009, 0.013, 0.01], 2, false);
    return;
  }
  // Broad breastplate above the overlapping waist lames.
  surface(b, {
    color: main,
    gloss: 0.71,
    material: materials.lacquer,
    sides: 28,
    bevel: 0.38,
    sections: [
      [0.004, 0.092, 0, 0.097, 0.078],
      [0.006, 0.121, 0, 0.118, 0.088],
      [0.005, 0.158, 0, 0.132, 0.083],
      [0, 0.187, 0, 0.119, 0.069],
      [0, 0.204, 0, 0.062, 0.052],
    ],
  });
  for (const s of [-1, 1]) {
    line(
      b,
      edging,
      0.005,
      [
        [0.004, 0.204, 0.073 * s],
        [0.069, 0.179, 0.086 * s],
        [0.092, 0.151, 0.052 * s],
        [0.098, 0.131, 0],
      ],
      0.93,
    );
    line(
      b,
      crimson,
      0.006,
      [
        [0.008, 0.205, 0.079 * s],
        [0.064, 0.19, 0.078 * s],
        [0.088, 0.168, 0.066 * s],
      ],
      0.3,
    );
  }
  orb(b, gem, [0.097, 0.133, 0], [0.009, 0.016, 0.012], 2, false);
}
function lord(r: Rig) {
  legArmor(r, steel, bronze, false);
  arms(r, midnight, steel, gold, false);
  cuirass(r, 0x211e34, bronze, fire);

  kabuto(r, midnight, 0xe5a54d);
  menpo(r.head);
  ashMane(r);
  obi(r, crimson);
  const k = r.weapon;
  // Both wrists have the same orientation as the odachi in supportOdachi.
  // Expose the contact points in shaft space for pose and socket checks.
  secondaryJoint(k, "primaryGrip", [0, 0, 0]);
  secondaryJoint(k, "supportGrip", [-0.148, 0, 0]);
  surface(k, {
    color: midnight,
    gloss: 0.28,
    bevel: 0.21,
    sides: 10,
    sections: [
      [-0.215, 0, 0, 0.014, 0.014],
      [-0.178, 0, 0, 0.017, 0.017],
      [0.086, 0, 0, 0.017, 0.017],
    ],
  });
  for (let i = 0; i < 14; i++) {
    const x = -0.198 + i * 0.02;
    if (Math.abs(x) < 0.041 || Math.abs(x + 0.148) < 0.039) continue;
    line(
      k,
      crimson,
      0.0035,
      [
        [x, -0.016, 0],
        [x + 0.012, 0, 0.017],
        [x, 0.016, 0],
      ],
      0.26,
    );
  }
  for (const [x, d] of [
    [-0.208, 0.023],
    [0.078, 0.034],
    [0.101, 0.032],
  ]) {
    surface(k, {
      color: x === 0.078 ? gold : bronze,
      gloss: 0.88,
      material: materials.brass,
      sides: 10,
      steps: 2,
      sections: [
        [x - 0.009, 0, 0, d * 0.8, d * 0.8],
        [x - 0.006, 0, 0, d, d],
        [x + 0.006, 0, 0, d, d],
        [x + 0.009, 0, 0, d * 0.8, d * 0.8],
      ],
    });
  }
  // Pierced four-lobed tsuba. Separate the bright rim from the dark
  // tsuka with daylight through the guard and a broad gilt blade collar.
  const petal = (a: number, radial: number, x: number): Point => {
    const radius = radial * (1 + 0.114 * cos(4 * a));
    return [x, 0.073 * radius * cos(a), 0.056 * radius * sin(a)];
  };
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    sweep(
      k,
      0xffbf4b,
      [
        [0.079, 0.019 * cos(a), 0.019 * sin(a), 0.012],
        [...petal(a, 0.68, 0.081), 0.008],
        [...petal(a, 0.99, 0.082), 0.013],
      ],
      8,
      0.75,
      false,
      { material: "brass" },
    );
    const rim = Array.from({ length: 13 }, (_, j) =>
      petal(a + (PI * j) / 24, 1, 0.082),
    );
    line(k, 0xf9b342, 0.009, rim, 0.81, 8);
    // The raised gold wire catches light around the entire perimeter.
    line(
      k,
      0xf3aa3d,
      0.0022,
      rim.map(([x, y, z]) => [x - 0.004, y * 1.116, z * 1.148]),
      2,
    );
  }

  // A single forged wedge with a bright cutting bevel and a hot spine.
  const blade: Surface["sections"] = [
    [0.091, 0, 0, 0.031, 0.009],
    [0.16, 0.001, 0, 0.03, 0.008],
    [0.4, 0.009, 0, 0.028, 0.0075],
    [0.644, 0.028, 0, 0.025, 0.006],
    [0.818, 0.054, 0, 0.021, 0.005],
    [0.894, 0.073, 0, 0.015, 0.004],
    [0.955, 0.105, 0, 0.0004, 0.0003],
  ];
  surface(k, {
    shape: "addBlade",
    color: 0x373649,
    creaseDegrees: 8,
    sections: blade,
    steps: 7,
    sculpt(g) {
      const n = g.getAttribute("normal"),
        p = g.getAttribute("position"),
        color = g.getAttribute("color");
      for (let i = 0; i < n.count; i++) {
        const edge = -n.getY(i),
          x = p.getX(i);
        const glint =
          0.32 * wedge((x - 0.34) / 0.14) + 0.37 * wedge((x - 0.785) / 0.085);
        if (edge > 0.184) color.setXYZ(i, 1 + glint, 1 + glint, 1);
        else if (edge > 0.028)
          color.setXYZ(i, 0.46 + glint, 0.55 + glint, 0.66 + glint);
        else color.setXYZ(i, 0.18 + glint, 0.21 + glint, 0.32 + glint);
      }
    },
  });
  // Offset perpendicular to the local tangent. A vertical offset buries
  // the edge light in the blade at the steep turn into the kissaki.
  const curve = flow(flow(blade.map(([x, y, z, w, d]) => [x, y, z, w, d])));
  const bevel = curve.map(([x, y, , w, d], i) => {
    const a = curve[Math.max(0, i - 1)],
      b = curve[Math.min(curve.length - 1, i + 1)];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return { x, y, w, d: d ?? w, dx: -sin(angle) * w, dy: cos(angle) * w };
  });
  // The wavy temper line follows the cutting bevel on both faces.
  for (const s of [-1, 1]) {
    sweep(
      k,
      0xb3c2cd,
      bevel.map(({ x, y, dx, dy, w, d }) => {
        const offset = 0.67 + 0.062 * sin(x * 61) + 0.04 * sin(x * 34);
        return [
          x - dx * offset,
          y - dy * offset,
          s * d * 1.19 * (1 - offset),
          w * 0.052,
          d * 0.087,
        ];
      }),
      5,
      0.72,
      false,
      { material: "steel" },
    );
  }
  // White-hot cutting edge and three temperatures across the spine.
  for (const [hue, offset, width, depth] of [
    [0xfff9dc, -1, 0.053, 0.25],
    [0xb72515, 0.89, 0.28, 1.2],
    [0xff6010, 1, 0.2, 1.32],
    [0xffed86, 1.12, 0.092, 1.28],
  ]) {
    sweep(
      k,
      hue,
      bevel.map(({ x, y, dx, dy, w, d }) => [
        x + dx * offset,
        y + dy * offset,
        0,
        w * width,
        d * depth,
      ]),
      6,
      2,
      false,
    );
  }
  const spine = (x: number) => {
    const i = bevel.findIndex((p) => p.x + p.dx >= x);
    if (i <= 0) {
      const p = i < 0 ? bevel.at(-1)! : bevel[0];
      return p.y + p.dy;
    }
    const a = bevel[i - 1],
      b = bevel[i],
      t = (x - a.x - a.dx) / (b.x + b.dx - a.x - a.dx);
    return (1 - t) * (a.y + a.dy) + t * (b.y + b.dy);
  };
  for (const [i, [x, len, h, bend]] of [
    [0.101, 0.148, 0.024, 0.6],
    [0.149, 0.217, 0.042, 1.1],
    [0.269, 0.126, 0.023, 0.8],
    [0.304, 0.245, 0.067, 1.33],
    [0.371, 0.145, 0.029, 0.63],
    [0.475, 0.196, 0.042, 0.63],
    [0.584, 0.224, 0.053, 1.24],
    [0.708, 0.134, 0.027, 1],
    [0.767, 0.171, 0.037, 0.72],
  ].entries()) {
    const root = secondaryJoint(k, "ember" + i, [x, spine(x), 0]);
    root.userData.ember = i + 1;
    const path: Section[] = flow(
      flow(
        [
          [0, -0.09, 0.37],
          [0.21, 0.06, 1],
          [0.46, 0.48 * bend, 0.78],
          [0.69, 0.41 * bend, 0.42],
          [0.84, 0.74, 0.23],
          [1, 1, 0],
        ].map(([u, v, t]) => {
          const w = t * (0.004 + 0.15 * h);
          return [
            len * u,
            spine(x + len * u) - spine(x) + v * h,
            0.006 * sin(u * 5 + i) * u,
            w,
            0.81 * w,
          ];
        }),
      ),
    );
    for (const [hue, shift, radius] of [
      [0xe9380e, 0.08, 1],
      [0xff9618, -0.24, 0.85],
      [0xffde64, -0.49, 0.42],
    ]) {
      sweep(
        root,
        hue,
        path.map(([a, b, z, w]) => [
          a,
          b + w * shift,
          z,
          w * radius,
          w * (1 - shift),
        ]),
        5,
        2,
        false,
      );
    }
  }
  r.tip.position.set(0.955, 0.105, 0);
}

function shred(
  b: Bone,
  hue: number,
  x: number,
  y: number,
  z: number,
  len: number,
  width: number,
  side: number,
) {
  sweep(
    b,
    hue,
    flow([
      [x, y, z, width * 0.75],
      [x + side * 0.053, y - len * 0.24, z + 0.01, width],
      [x - side * 0.047, y - len * 0.52, z - 0.028, width * 0.96],
      [x - 0.037, y - len * 0.77, z, width * 0.71],
      [x + side * 0.039, y - len * 0.88, z + 0.04, width * 0.5],
      [x + side * 0.03 - 0.06, y - len, z, 0.001],
    ]),
    7,
    0.17,
  );
}
function robe(r: Rig, hue: number, edging: number) {
  surface(r.torso, {
    color: hue,
    material: materials.cloth,
    bone: r.hips,
    joints: [[0, 0.51, r.torso]],
    sides: 40,
    pleats: 8,
    amplitude: 0.039,
    sections: [
      [0, -0.065, 0, 0.097, 0.069],
      [0, 0.019, 0, 0.065, 0.051],
      [0, 0.081, 0, 0.074, 0.062],
      [0.005, 0.145, 0, 0.105, 0.078],
      [0, 0.179, 0, 0.114, 0.066],
      [0, 0.206, 0, 0.057, 0.044],
    ],
  });
  for (const s of [-1, 1])
    line(
      r.torso,
      edging,
      0.004,
      [
        [0, 0.201, 0.064 * s],
        [0.062, 0.158, 0.07 * s],
        [0.076, 0.122, 0.032 * s],
        [0.066, 0.075, -0.011 * s],
        [0.052, 0.024, -0.033 * s],
      ],
      0.6,
    );
  surface(r.hips, {
    color: hue,
    gloss: 0.09,
    material: materials.cloth,
    sides: 64,
    steps: 6,
    pleats: 11,
    amplitude: 0.099,
    joints: [[0.12, 1, r.tail]],
    sections: [
      [0, 0.047, 0, 0.082, 0.062],
      [0, -0.049, 0, 0.094, 0.076],
      [-0.008, -0.154, 0, 0.108, 0.094],
      [-0.058, -0.299, 0, 0.134, 0.124],
      [-0.13, -0.417, 0, 0.168, 0.151],
    ],
    sculpt(g) {
      const p = g.getAttribute("position"),
        c = g.getAttribute("color");
      for (let i = 0; i < p.count; i++) {
        const u = Math.max(0, -p.getY(i) / 0.49),
          a = Math.atan2(p.getZ(i), p.getX(i) + 0.13 * u);
        p.setY(i, p.getY(i) - u ** 5 * (0.021 + 0.034 * sin(7 * a)));
        if (u > 0.78)
          c.setXYZ(
            i,
            (edging >> 16) / 255,
            ((edging >> 8) & 255) / 255,
            (edging & 255) / 255,
          );
      }
      g.computeVertexNormals();
    },
  });
  for (const { a, e, h, s } of both(r)) {
    surface(a, {
      color: hue,
      bone: r.torso,
      joints: [
        [0, 0.45, a],
        [0.72, 1, e],
      ],
      pleats: 7,
      amplitude: 0.08,
      sides: 32,
      sections: [
        [0, 0.032, -s * 0.038, 0.031, 0.031],
        [0, 0.009, 0, 0.051, 0.054],
        [0, -0.061, 0, 0.053, 0.059],
        [-0.014, -0.118, 0, 0.066, 0.075],
        [-0.018, -0.162, 0, 0.081, 0.084],
      ],
    });
    trim(e, -0.004, 0.085, edging, 0.009, 0.5);
    shred(a, hue, 0, -0.102, 0.049 * s, 0.18, 0.042, s);
    surface(e, {
      color: midnight,
      joints: [[0.53, 1, h]],
      sections: [
        [0, 0.029, 0, 0.032, 0.033],
        [0, -0.046, 0, 0.03, 0.03],
        [0, -0.14, 0, 0.017, 0.017],
      ],
    });
    fingers(s === 1 ? r.weapon : h, ivory, s, false);
  }
}
function spirit(r: Rig) {
  robe(r, teal, 0x89e3bc);
  obi(r, crimson);
  const b = r.head;
  sweep(
    b,
    midnight,
    [
      [0, -0.161, 0, 0.05],
      [0, -0.114, 0, 0.08],
      [0.028, -0.019, 0, 0.119],
      [0, 0.082, 0, 0.115],
    ],
    10,
    0.06,
  );
  for (const s of [-1, 1]) {
    sweep(
      b,
      frost,
      [
        [0.074, -0.004, s * 0.091, 0.003],
        [0.114, -0.026, s * 0.088, 0.017],
        [0.148, -0.041, s * 0.024, 0.008],
      ],
      7,
      2,
      false,
    );
    sweep(
      b,
      teal,
      [
        [0.095, -0.04, s * 0.087, 0.009],
        [0.116, -0.082, s * 0.047, 0.013],
        [0.114, -0.124, s * 0.028, 0.003],
      ],
      5,
      0.31,
      false,
    );
    for (let i = 0; i < 3; i++)
      shred(
        r.scarf,
        teal,
        -0.1 * i,
        0.003,
        s * 0.067,
        0.18 + i * 0.036,
        0.043,
        s,
      );
  }
  sweep(
    b,
    0xa27142,
    [
      [0, 0.085, 0, 0.283],
      [0, 0.122, 0, 0.233],
      [0, 0.203, 0, 0.107],
      [0, 0.235, 0, 0.023],
    ],
    22,
    0.29,
  );
  trim(b, 0.091, 0.286, bronze, 0.014);
  // Concentric reed weft beneath the radial bamboo ribs.
  for (let i = 0; i < 9; i++) {
    const d = 0.066 + i * 0.025;
    trim(
      b,
      0.254 - d * 0.59,
      d,
      i % 3 === 0 ? 0x40262c : 0xcc9259,
      0.004,
      0.11,
    );
  }
  for (const s of [-1, 1]) {
    sweep(
      b,
      0x124356,
      flow([
        [-0.104, 0.068, s * 0.072, 0.049],
        [-0.046, 0.02, s * 0.11, 0.045],
        [0.029, -0.041, s * 0.118, 0.038],
        [0.101, -0.095, s * 0.067, 0.024],
        [0.123, -0.119, 0, 0.014],
      ]),
      8,
      0.05,
      false,
      { material: "cloth" },
    );
    line(b, 0x62bdad, 0.005, [
      [-0.075, 0.04, s * 0.134],
      [0.023, -0.026, s * 0.149],
      [0.109, -0.073, s * 0.091],
      [0.135, -0.102, 0],
    ]);
    sweep(
      b,
      white,
      [
        [0.092, -0.014, s * 0.105, 0],
        [0.116, -0.025, s * 0.102, 0.006],
        [0.151, -0.04, s * 0.035, 0.001],
      ],
      6,
      2,
      false,
    );
    for (let i = 0; i < 2; i++) {
      const wisp = secondaryJoint(r.scarf, "tide" + i + s, [
        0,
        0.024,
        s * 0.099,
      ]);
      wisp.userData.flex = [i + 2, 0.64, s];
      const length = 0.29 + 0.137 * i;
      const trail = flow([
        [-0.046, 0, 0, 0.023],
        [-0.142, 0.066, s * 0.07, 0.04],
        [-length * 0.72, 0.048, s * 0.099, 0.028],
        [-length, 0.113 + i * 0.087, s * 0.11, 0.014],
        [-length + 0.028, 0.222 + i * 0.107, s * 0.117, 0],
      ]);
      sweep(wisp, teal, trail, 7, 0.2, false);
      sweep(
        wisp,
        emerald,
        trail.map(([x, y, z, w]) => [x, y + w * 0.32, z + w * 0.89, w * 0.19]),
        5,
        2,
        false,
      );
    }
  }
  for (let i = 0; i < 18; i++) {
    const a = (i * PI) / 9;
    line(
      b,
      i % 2 ? bronze : midnight,
      0.003,
      [
        [0, 0.233, 0],
        [0.103 * cos(a), 0.206, 0.103 * sin(a)],
        [0.281 * cos(a), 0.091, 0.281 * sin(a)],
      ],
      0.07,
    );
    if (i % 3 === 1 && i !== 1) {
      const x = 0.226 * cos(a),
        z = 0.226 * sin(a);
      const paper = secondaryJoint(b, "ofuda" + i, [x, 0.097, z]);
      paper.userData.flex = [
        1 + (Math.floor(i / 3) % 3),
        0.97 + 0.23 * cos(a),
        Math.sign(z),
      ];
      const ink = secondaryJoint(paper, "seal" + i, [-x, -0.097, -z]);
      plate(
        ink,
        ivory,
        [
          [x - 0.033, 0.097, z],
          [x + 0.022, 0.097, z],
          [x - 0.004, -0.058, z + 0.028],
          [x - 0.054, -0.048, z + 0.025],
        ],
        0.009,
        0.13,
        true,
      );
      line(
        ink,
        scarlet,
        0.005,
        [
          [x - 0.008, 0.054, z + 0.012],
          [x + 0.006, 0.029, z + 0.021],
          [x - 0.03, 0.018, z + 0.022],
          [x - 0.009, -0.009, z + 0.028],
          [x - 0.026, -0.025, z + 0.029],
        ],
        0.24,
      );
    }
  }
  {
    const h = r.offHand;
    orb(h, emerald, [0.043, 0.091, 0], [0.053, 0.058, 0.053], 0.75, false);
    orb(h, white, [0.052, 0.102, 0.036], [0.024, 0.029, 0.025], 2, false);
    for (let i = 0; i < 3; i++)
      sweep(
        h,
        i ? emerald : white,
        [
          [0.052, 0.103, 0, 0.039],
          [0.016 + i * 0.022, 0.153, i * 0.012, 0.024],
          [0.041, 0.186 + i * 0.023, 0.016, 0.012],
          [0.023, 0.237 + i * 0.032, 0.012, 0.001],
        ],
        6,
        i ? 0.46 : 2,
        false,
      );
  }
  const k = r.weapon;
  sweep(
    k,
    midnight,
    [
      [-0.44, 0, 0, 0.008],
      [-0.404, 0, 0, 0.02],
      [0.38, 0, 0, 0.016],
      [0.424, 0, 0, 0.032],
    ],
    8,
    0.58,
  );
  for (const x of [-0.39, 0.121, 0.33, 0.422])
    sweep(
      k,
      gold,
      [
        [x - 0.013, 0, 0, 0.029],
        [x + 0.012, 0, 0, 0.028],
      ],
      8,
      0.94,
      false,
    );
  sweep(
    k,
    0x508998,
    [
      [0.412, 0, 0, 0.023],
      [0.515, 0.009, 0, 0.042, 0.016],
      [0.652, 0.03, 0, 0.053, 0.012],
      [0.749, 0.089, 0, 0.001],
    ],
    5,
    0.97,
  );
  line(
    k,
    frost,
    0.007,
    [
      [0.43, -0.02, 0],
      [0.531, -0.031, 0],
      [0.649, -0.018, 0],
      [0.749, 0.089, 0],
    ],
    2,
  );
  const lamp = secondaryJoint(k, "lantern", [0.329, 0, 0]);
  line(lamp, gold, 0.005, [
    [0, 0, 0],
    [0, -0.074, 0],
  ]);
  sweep(
    lamp,
    frost,
    [
      [0, -0.069, 0, 0.021],
      [0, -0.098, 0, 0.046],
      [0, -0.155, 0, 0.041],
      [0, -0.181, 0, 0.024],
    ],
    6,
    2,
  );
  for (const y of [-0.074, -0.177]) trim(lamp, y, 0.04, bronze, 0.013);
  for (const s of [-1, 1])
    line(lamp, teal, 0.004, [
      [0, -0.072, 0],
      [0.037 * s, -0.098, 0.024],
      [0.036 * s, -0.155, 0.023],
      [0, -0.183, 0],
    ]);
  r.tip.position.set(0.749, 0.089, 0);
}
// Blackwood and vermilion blossoms crown the mountain's old shrine maiden.
function thorn(r: Rig) {
  const wood = 0x57372e,
    moss = 0x326847,
    petal = 0xeb1644;
  robe(r, moss, gold);
  for (let i = 0; i < 9; i++) {
    const a = (i * 2 * PI) / 9;
    sweep(
      r.torso,
      i % 2 ? wood : 0x381f2a,
      [
        [0.141 * cos(a), -0.143, 0.136 * sin(a), 0.009],
        [0.113 * cos(a + 0.2), -0.014, 0.119 * sin(a + 0.2), 0.036],
        [0.086 * cos(a + 0.45), 0.07, 0.105 * sin(a + 0.45), 0.041],
        [0.122 * cos(a + 0.76), 0.161, 0.136 * sin(a + 0.76), 0.052],
        [
          0.116 * cos(a + 0.91),
          0.242 + 0.058 * sin(a),
          0.16 * sin(a + 0.91),
          0.003,
        ],
      ],
      5,
      0.18,
      false,
    );
  }
  for (let i = 0; i < 3; i++) {
    const y = 0.088 - i * 0.101,
      z = 0.107 - i * 0.09;
    stream(
      r.tail,
      "vine" + i,
      [
        [0, 0, z, 0.043],
        [-0.107, y, z, 0.041],
        [-0.236, y * 1.57, z + 0.028, 0.035],
        [-0.32, y * 1.99 - 0.052, z, 0.027],
        [-0.404, y * 2.35 - 0.07, z, 0.019],
        [-0.515, y * 2.51 - 0.051, z + 0.037, 0.011],
        [-0.61, y * 2.95 + 0.031, z, 0.001],
      ],
      wood,
      moss,
      0.82 + i * 0.29,
      true,
    );
  }
  const b = r.head;
  sweep(
    b,
    ivory,
    [
      [0.076, -0.016, 0, 0.041, 0.026],
      [0.053, 0.051, 0, 0.069, 0.059],
      [0.027, 0.128, 0, 0.096, 0.088],
      [-0.009, 0.211, 0, 0.066, 0.081],
    ],
    8,
    0.39,
  );
  for (const s of [-1, 1]) {
    sweep(
      b,
      0x30122f,
      [
        [0.044, 0.132, s * 0.086, 0.002],
        [0.092, 0.1, s * 0.068, 0.018],
        [0.127, 0.085, s * 0.023, 0.008],
      ],
      6,
      0.19,
      false,
    );
    sweep(
      b,
      0xff2b6a,
      [
        [0.063, 0.117, s * 0.088, 0.001],
        [0.102, 0.099, s * 0.074, 0.009],
        [0.13, 0.088, s * 0.029, 0.003],
      ],
      6,
      2,
      false,
    );
    sweep(
      b,
      0xffebca,
      [
        [0.102, 0.105, 0, 0.011],
        [0.127, 0.07, 0, 0.012],
        [0.14, 0.064, 0, 0.006],
      ],
      6,
      0.27,
      false,
      { material: "mask" },
    );
    line(b, 0x721634, 0.004, [
      [0.102, 0.04, s * 0.039],
      [0.119, 0.035, s * 0.019],
      [0.124, 0.036, 0],
    ]);
    line(b, 0x773754, 0.0025, [
      [0.086, 0.113, s * 0.078],
      [0.072, 0.149, s * 0.084],
      [0.077, 0.161, s * 0.073],
      [0.039, 0.19, s * 0.075],
    ]);
    for (let i = 0; i < 3; i++) {
      const x = -0.016 - i * 0.047;
      sweep(
        b,
        i === 0 ? 0x522744 : 0x25132e,
        flow([
          [x + 0.059, 0.209, s * 0.043, 0.032],
          [x + 0.049, 0.167, s * 0.086, 0.029],
          [x + 0.004, 0.112, s * 0.1, 0.019],
          [x - 0.028, 0.008, s * 0.101, 0.014],
          [x + 0.017, -0.112, s * 0.136, 0],
        ]),
        7,
        0.14,
        false,
        { material: "hair" },
      );
    }
    line(b, crimson, 0.005, [
      [0.099, 0.082, s * 0.061],
      [0.095, 0.048, s * 0.046],
      [0.084, 0.038, s * 0.036],
    ]);
    line(b, crimson, 0.004, [
      [0.074, 0.059, s * 0.058],
      [0.082, 0.039, s * 0.04],
    ]);
    for (let i = 0; i < 4; i++) {
      const z = (0.01 + 0.028 * i) * s,
        x = -0.155 + i * 0.04;
      shred(
        r.hair,
        i % 2 ? 0x5f254b : 0x251a32,
        x,
        0.062,
        z,
        0.419 - i * 0.035,
        0.054,
        s,
      );
    }
    for (let i = 0; i < 2; i++) {
      const x = i * 0.141 + (s < 0 ? -0.087 : 0);
      if (s < 0 && i === 1) continue;
      sweep(
        b,
        wood,
        [
          [0.004, 0.178, 0.043 * s, 0.036],
          [-0.017 + x, 0.24, 0.136 * s, 0.036],
          [-0.051 + x, 0.289, 0.166 * s, 0.026],
          [-0.103 + x, 0.321, 0.18 * s, 0.023],
          [-0.122 + x, 0.41, 0.202 * s, 0.017],
          [-0.084 + x, 0.472, 0.241 * s, 0.002],
        ],
        8,
        0.19,
      );
      sweep(
        b,
        wood,
        [
          [-0.032 + x, 0.302, 0.166 * s, 0.024],
          [-0.008 + x, 0.367, 0.204 * s, 0.018],
          [-0.03 + x, 0.422, 0.207 * s, 0],
        ],
        6,
      );
      sweep(
        b,
        wood,
        [
          [-0.09 + x, 0.318, 0.184 * s, 0.024],
          [-0.184 + x, 0.37, 0.185 * s, 0.018],
          [-0.24 + x, 0.447, 0.178 * s, 0.001],
        ],
        6,
      );
      if (s === 1) {
        rosette(b, -0.162 + x, 0.365, 0.226, 0.047, petal);
        rosette(b, -0.221 + x, 0.428, 0.209, 0.028, 0xff7399);
        rosette(b, -0.043 + x, 0.225, 0.181, 0.031, 0xf75384);
        line(
          b,
          bronze,
          0.006,
          [
            [0.036 + x, 0.237, 0.168],
            [-0.051 + x, 0.301, 0.193],
            [-0.088 + x, 0.371, 0.208],
            [-0.143 + x, 0.387, 0.191],
          ],
          0.71,
        );
        rosette(b, -0.056 + x, 0.289, 0.21, 0.032, ivory);
        rosette(b, -0.092 + x, 0.403, 0.239, 0.03, petal);
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.38;
      const x = -0.37 * cos(a),
        y = 0.12 + 0.4 * sin(a);
      sweep(
        r.scarf,
        moss,
        [
          [-0.014, 0.016, s * 0.071, 0.051],
          [x * 0.57, y * 0.43, s * 0.16, 0.042],
          [x, y, s * 0.194, 0.001],
        ],
        7,
        0.33,
      );
      line(
        r.scarf,
        gold,
        0.005,
        [
          [-0.014, 0.016, s * 0.071],
          [x * 0.57, y * 0.43, s * 0.209],
          [x, y, s * 0.195],
        ],
        0.62,
      );
    }
  }
  const k = r.weapon;
  sweep(
    k,
    wood,
    [
      [-0.184, 0, 0, 0.008],
      [0.021, 0, 0, 0.021],
      [0.24, -0.022, 0, 0.02],
      [0.467, 0.003, 0, 0.05],
      [0.521, 0.058, 0, 0.018],
    ],
    7,
    0.32,
  );
  sweep(
    k,
    moss,
    [
      [0.349, 0, 0, 0.033],
      [0.47, -0.025, 0, 0.059],
      [0.46, -0.145, 0, 0.041],
      [0.39, -0.246, 0, 0.025],
      [0.284, -0.298, 0, 0.001],
    ],
    7,
    0.6,
  );
  sweep(
    k,
    petal,
    [
      [0.33, 0.018, 0.034, 0.014],
      [0.409, -0.05, 0.054, 0.013],
      [0.404, -0.136, 0.034, 0.009],
      [0.361, -0.222, 0.022, 0.006],
      [0.284, -0.298, 0, 0.001],
    ],
    6,
    2,
    false,
  );
  for (let i = 0; i < 5; i++) {
    const x = 0.129 + i * 0.07;
    sweep(
      k,
      gold,
      [
        [x, -0.014, 0, 0.016],
        [x + 0.021, 0.044, 0, 0.01],
        [x + 0.01, 0.068, 0, 0.001],
      ],
      6,
      0.52,
    );
  }
  rosette(k, 0.456, -0.044, 0.05, 0.059, petal);
  sweep(
    k,
    wood,
    [
      [0.431, 0, 0, 0.039],
      [0.507, 0.046, 0, 0.042],
      [0.594, 0.041, 0, 0.031],
      [0.684, -0.026, 0, 0.001],
    ],
    5,
    0.54,
  );
  line(
    k,
    petal,
    0.006,
    [
      [0.507, 0.013, 0.018],
      [0.59, 0.014, 0.016],
      [0.684, -0.026, 0],
    ],
    2,
  );
  r.tip.position.set(0.684, -0.026, 0);
}
function ronin(r: Rig) {
  const blue = 0x1a2045,
    silver = 0xb5bada;
  legArmor(r, blue, silver, false);
  arms(r, midnight, blue, silver, false);
  cuirass(r, blue, silver, lilac);
  obi(r, 0x5048aa);
  const b = r.head;
  sweep(
    b,
    midnight,
    [
      [0.021, -0.032, 0, 0.049],
      [0.016, 0.09, 0, 0.096, 0.092],
      [0, 0.173, 0, 0.082],
    ],
    8,
  );
  // Steep ridged kabuto above a narrow slit and high indigo cowl.
  sweep(
    b,
    blue,
    [
      [0, 0.127, 0, 0.189, 0.172],
      [-0.027, 0.172, 0, 0.164, 0.157],
      [-0.054, 0.226, 0, 0.105, 0.107],
      [-0.096, 0.351, 0, 0.027, 0.032],
      [-0.126, 0.397, 0, 0],
    ],
    10,
    0.66,
    true,
    { creaseCaps: true },
  );
  for (const s of [-1, 1]) {
    const brow: Point[] = [
      [0.202, 0.106, 0],
      [0.073, 0.177, s * 0.161],
      [-0.096, 0.169, s * 0.175],
      [-0.204, 0.083, s * 0.135],
      [-0.094, 0.116, s * 0.16],
      [0.043, 0.134, s * 0.154],
    ];
    plate(b, blue, brow, 0.019, 0.69, false, 0.007);
    line(b, silver, 0.006, brow.slice(3).concat([brow[0]]), 0.93);
    line(
      b,
      steel,
      0.012,
      [
        [0.187, 0.115, 0],
        [0.097, 0.189, s * 0.061],
        [-0.038, 0.284, s * 0.046],
        [-0.123, 0.39, 0],
      ],
      0.84,
    );
    sweep(
      b,
      midnight,
      [
        [0.021, 0.088, s * 0.083, 0.041],
        [0.052, 0.041, s * 0.104, 0.046],
        [0.087, -0.043, s * 0.074, 0.029],
      ],
      6,
      0.76,
    );
    sweep(
      b,
      0xd599ff,
      [
        [0.069, 0.116, s * 0.126, 0],
        [0.111, 0.094, s * 0.101, 0.013],
        [0.153, 0.079, s * 0.038, 0.003],
      ],
      6,
      2,
      false,
    );
    line(
      b,
      silver,
      0.005,
      [
        [0.063, 0.081, s * 0.141],
        [0.098, 0.016, s * 0.108],
        [0.103, -0.027, s * 0.081],
      ],
      0.78,
    );
    for (let i = 0; i < 3; i++) {
      const d = 0.025 * i;
      sweep(
        b,
        i === 1 ? 0x57346e : blue,
        [
          [0.142, 0.019 - d, 0, 0.019],
          [0.068, 0.024 - d, s * 0.101, 0.023],
          [-0.022, 0.051 - d, s * 0.149, 0.029],
          [-0.175, 0.069 - d, s * 0.119, 0.031],
        ],
        9,
        0.05,
        false,
      );
    }
    if (s === 1)
      for (let i = 0; i < 2; i++)
        rosette(
          r.arm,
          -0.031 + i * 0.039,
          -0.012 - i * 0.042,
          0.109 - i * 0.009,
          0.023,
          silver,
        );
  }
  const k = r.weapon;

  surface(k, {
    color: midnight,
    sections: [
      [-0.133, 0, 0, 0.015, 0.015],
      [0.083, 0, 0, 0.016, 0.016],
    ],
  });
  surface(k, {
    color: silver,
    material: materials.steel,
    gloss: 0.9,
    steps: 1,
    sections: [
      [0.068, 0, 0, 0.043, 0.043],
      [0.078, 0, 0, 0.043, 0.043],
    ],
  });
  surface(k, {
    shape: "addBlade",
    color: silver,
    sections: [
      [0.077, 0, 0, 0.019, 0.006],
      [0.34, -0.002, 0, 0.018, 0.005],
      [0.64, 0.014, 0, 0.016, 0.005],
      [0.766, 0.028, 0, 0.013, 0.004],
      [0.835, 0.057, 0, 0.0004, 0.0003],
    ],
  });
  sweep(
    k,
    violet,
    [
      [0.084, 0.018, 0, 0.019],
      [0.34, 0.01, 0, 0.024],
      [0.64, 0.025, 0, 0.018],
      [0.766, 0.036, 0, 0.017],
      [0.83, 0.061, 0, 0.002],
    ],
    6,
    0.6,
  );
  line(
    k,
    lilac,
    0.007,
    [
      [0.096, 0.014, 0.017],
      [0.34, 0.008, 0.022],
      [0.64, 0.022, 0.018],
      [0.77, 0.031, 0.018],
      [0.835, 0.054, 0.002],
    ],
    2,
  );
  r.tip.position.set(0.835, 0.057, 0);
  sweep(
    r.hips,
    blue,
    [
      [-0.538, 0.033, -0.094, 0.012],
      [-0.39, 0, -0.134, 0.022],
      [0.084, 0.015, -0.126, 0.021],
      [0.196, 0.057, -0.126, 0.011],
    ],
    6,
    0.68,
  );
}
function bell(r: Rig) {
  const copper = 0xb2632b,
    skin = 0x476c69;
  const b = r.head;
  legArmor(r, copper, bronze, true);
  arms(r, skin, copper, gold, true);
  const core = r.torso;
  for (const s of [-1, 1])
    line(
      core,
      fire,
      0.009,
      [
        [0.119, 0.176, s * 0.129],
        [0.166, 0.125, s * 0.113],
        [0.179, 0.067, s * 0.119],
        [0.136, 0.043, s * 0.173],
        [0.154, -0.011, s * 0.168],
        [0.171, -0.06, s * 0.198],
      ],
      2,
    );
  sweep(
    core,
    0xff8c18,
    [
      [0, -0.045, 0, 0.13],
      [0, 0.034, 0, 0.18],
      [0, 0.182, 0, 0.151],
      [0, 0.229, 0, 0.098],
    ],
    12,
    2,
    false,
  );
  // Bell segments are split at the lip, revealing a recessed furnace.
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    const shell: Section[] = [];
    for (const [y, radius, offset] of [
      [-0.066, 0.195, 0],
      [-0.014, 0.184, 0.042],
      [0.061, 0.174, -0.014],
      [0.104, 0.15, 0.043],
      [0.207, 0.137, 0],
    ]) {
      shell.push([
        radius * cos(a + offset),
        y,
        radius * sin(a + offset),
        radius * 0.272,
        radius * 0.274,
      ]);
    }
    sweep(core, i % 3 ? copper : 0x73503b, shell, 6, 0.79, false, {
      creaseCaps: true,
    });
  }
  for (const [y, d] of [
    [-0.059, 0.26],
    [-0.031, 0.243],
    [0.113, 0.196],
    [0.186, 0.181],
  ])
    trim(core, y, d, bronze, 0.021);
  for (const { e, s } of both(r)) {
    sweep(
      e,
      steel,
      [
        [0, 0.039, 0, 0.059],
        [0, -0.019, 0, 0.103],
        [0, -0.09, 0, 0.093],
        [0, -0.151, 0, 0.063],
      ],
      8,
      0.85,
    );
    for (let i = 0; i < 5; i++) {
      const y = -0.004 - 0.031 * i;
      const path: Point[] = [];
      for (let j = 0; j <= 10; j++) {
        const a = (j * PI) / 5;
        path.push([
          0.022 * cos(a) * (i % 2 ? 0.45 : 1),
          y + 0.031 * sin(a),
          s * (0.099 - i * 0.006 + (i % 2 ? 0.018 * cos(a) : 0)),
        ]);
      }
      line(e, i % 2 ? 0x898383 : bronze, 0.009, path, 0.94);
    }
  }
  sweep(
    b,
    copper,
    [
      [0, -0.039, 0, 0.177],
      [0, 0.029, 0, 0.131],
      [0, 0.148, 0, 0.123],
      [0, 0.211, 0, 0.1],
      [0, 0.257, 0, 0.046],
    ],
    12,
    0.6,
  );
  for (const [y, w] of [
    [-0.021, 0.178],
    [0.02, 0.145],
    [0.125, 0.136],
    [0.163, 0.129],
    [0.21, 0.111],
  ])
    trim(b, y, w, gold, 0.014);
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    const d = i % 2 ? 0xe34d14 : midnight;
    const px = cos(a),
      pz = sin(a);
    sweep(
      b,
      d,
      [
        [0.133 * px, 0.028, 0.133 * pz, 0.007],
        [0.13 * px, 0.073, 0.13 * pz, 0.017],
        [0.127 * px, 0.113, 0.127 * pz, 0.008],
      ],
      6,
      i % 2 ? 2 : 0.36,
      false,
    );
  }
  line(
    b,
    bronze,
    0.022,
    [
      [-0.052, 0.221, 0],
      [-0.057, 0.291, 0],
      [0, 0.327, 0],
      [0.056, 0.297, 0],
      [0.047, 0.227, 0],
    ],
    0.89,
  );
  line(
    b,
    fire,
    0.006,
    [
      [0.034, 0.21, 0.099],
      [0.059, 0.146, 0.118],
      [0.017, 0.123, 0.14],
      [0.046, 0.062, 0.126],
      [0.016, 0.021, 0.142],
      [0.026, -0.029, 0.179],
    ],
    2,
  );
  // Recessed furnace slits between cast ribs, engraved cap and prayer rope.
  for (let i = 0; i < 14; i++) {
    const a = (i * PI) / 7,
      x = cos(a),
      z = sin(a);
    sweep(
      b,
      0x643226,
      [
        [x * 0.143, 0.022, z * 0.143, 0.021],
        [x * 0.134, 0.082, z * 0.134, 0.021],
        [x * 0.136, 0.13, z * 0.136, 0.017],
      ],
      6,
      0.69,
      false,
    );
    sweep(
      b,
      0xff8a19,
      [
        [x * 0.161, 0.029, z * 0.161, 0.009],
        [x * 0.154, 0.069, z * 0.154, 0.012],
        [x * 0.152, 0.118, z * 0.152, 0.001],
      ],
      6,
      2,
      false,
    );
    orb(
      b,
      gold,
      [x * 0.13, 0.163, z * 0.13],
      [0.006, 0.007, 0.006],
      0.86,
      false,
    );
    orb(
      core,
      i % 2 ? bronze : 0x915126,
      [x * 0.184, 0.16 - 0.038 * x, z * 0.19],
      [0.034, 0.035, 0.034],
      0.73,
      false,
    );
  }
  for (const s of [-1, 1]) {
    line(
      core,
      gold,
      0.017,
      [
        [0.084, 0.219, s * 0.147],
        [0.174, 0.146, s * 0.122],
        [0.208, 0.093, s * 0.061],
        [0.209, 0.067, 0],
      ],
      0.48,
    );
    line(
      core,
      bronze,
      0.013,
      [
        [0.071, 0.21, s * 0.153],
        [0.18, 0.128, s * 0.129],
        [0.2, 0.095, s * 0.053],
        [0.221, 0.048, 0],
      ],
      0.34,
    );
  }
  const k = r.weapon;
  sweep(
    k,
    bronze,
    [
      [-0.14, 0, 0, 0.033],
      [0.28, 0, 0, 0.026],
      [0.36, 0, 0, 0.07],
    ],
    9,
    0.4,
  );
  sweep(
    k,
    copper,
    [
      [0.309, 0, 0, 0.046],
      [0.367, 0, 0, 0.119],
      [0.538, 0, 0, 0.13],
      [0.607, 0, 0, 0.169],
      [0.63, 0, 0, 0.171],
    ],
    14,
    0.8,
  );
  sweep(
    k,
    midnight,
    [
      [0.631, 0, 0, 0.16],
      [0.633, 0, 0, 0.153],
    ],
    12,
    0.44,
    false,
  );
  sweep(
    k,
    gold,
    [
      [0.634, 0, 0, 0.121],
      [0.658, 0, 0, 0.092],
      [0.667, 0, 0, 0.076],
    ],
    8,
    0.94,
    false,
    { creaseCaps: true },
  );
  for (const [x, w] of [
    [0.337, 0.095],
    [0.412, 0.132],
    [0.539, 0.145],
    [0.611, 0.175],
  ])
    sweep(
      k,
      gold,
      [
        [x - 0.012, 0, 0, w],
        [x + 0.008, 0, 0, w],
      ],
      12,
      1,
      false,
    );
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    const y = 0.13 * cos(a),
      z = 0.13 * sin(a);
    sweep(
      k,
      i % 2 ? midnight : fire,
      [
        [0.429, y, z, 0.012],
        [0.472, y, z, 0.021],
        [0.517, y, z, 0.009],
      ],
      7,
      i % 2 ? 0.6 : 2,
      false,
    );
  }
  r.tip.position.set(0.667, 0, 0);
}
// Ice plates follow the entire spine. The great leading wing claw and all
// fingers are on a separate socket from the neck and the coiling tail.
function wyrm(r: Rig) {
  const scale = 0x1d586e,
    ice = 0xa8ebff,
    deep = 0x223451;
  const body = r.torso;

  surface(body, {
    color: scale,
    material: materials.lacquer,
    gloss: 0.44,
    bevel: 0.25,
    bone: r.hips,
    joints: [
      [0.02, 0.42, body],
      [0.6, 0.97, r.head],
    ],
    sides: 24,
    steps: 5,
    sections: [
      [-0.169, -0.113, 0, 0.105, 0.099],
      [-0.077, -0.074, 0, 0.138, 0.13],
      [0.022, -0.019, 0, 0.166, 0.147],
      [0.064, 0.081, 0, 0.14, 0.131],
      [0.053, 0.168, 0, 0.111, 0.113],
      [0.049, 0.222, 0, 0.096, 0.103],
      [0.07, 0.279, 0, 0.084, 0.083],
      [0.117, 0.359, 0, 0.065, 0.057],
    ],
  });
  sweep(
    body,
    ice,
    [
      [0.008, -0.082, 0, 0.053, 0.103],
      [0.146, -0.014, 0, 0.059, 0.113],
      [0.196, 0.114, 0, 0.043, 0.099],
      [0.147, 0.187, 0, 0.044, 0.087],
      [0.125, 0.253, 0, 0.041, 0.076],
    ],
    10,
    0.6,
  );
  for (let i = 0; i < 7; i++) {
    const t = i / 6,
      x = 0.192 - 0.074 * cos(PI * 2 * t);
    sweep(
      body,
      deep,
      [
        [x - 0.021, t * 0.264 - 0.018, 0.083, 0.006],
        [x + 0.015, t * 0.264 - 0.022, 0, 0.011],
        [x - 0.021, t * 0.264 - 0.018, -0.083, 0.006],
      ],
      5,
      0.53,
      false,
    );
    sweep(
      body,
      ice,
      [
        [-0.094, 0.018 + i * 0.032, 0, 0.047],
        [-0.154, 0.021 + i * 0.04, 0, 0.033],
        [-0.201, 0.058 + i * 0.045, 0, 0.001],
      ],
      5,
      0.69,
    );
  }
  sweep(
    r.hips,
    scale,
    [
      [0.05, 0.07, 0, 0.122],
      [-0.035, -0.022, 0, 0.161],
      [-0.134, -0.047, 0, 0.14],
      [-0.217, 0.009, 0, 0.074],
    ],
    10,
    0.46,
  );
  r.tail.position.set(-0.117, -0.043, 0);
  const spine: Section[] = [
    [0, 0, 0, 0.156],
    [-0.12, -0.094, 0, 0.132],
    [-0.256, -0.139, 0.017, 0.112],
    [-0.39, -0.104, 0.053, 0.094],
    [-0.5, -0.018, 0.072, 0.071],
    [-0.608, 0.125, 0.02, 0.054],
    [-0.726, 0.156, 0.01, 0.037],
  ];
  const end = stream(r.tail, "spine", spine, scale, frost, 0.69);
  let joint = r.tail;
  for (let i = 0; i < 6; i++) {
    const [x, y, z, w] = spine[i],
      [ox, oy, oz] = spine[i - (i % 2)];
    const a = x - ox,
      b = y - oy,
      c = z - oz;
    for (const s of [-1, 1]) {
      sweep(
        joint,
        ice,
        [
          [a + 0.027, b, c + s * w * 0.47, w * 0.46],
          [a - 0.031, b + 0.039, c + s * w * 0.84, w * 0.39],
          [a - 0.127, b + w * 1.32, c + s * w * 1.09, 0.001],
        ],
        5,
        0.89,
      );
      sweep(
        joint,
        deep,
        [
          [a + 0.044, b - 0.019, c + s * w * 0.81, w * 0.38],
          [a, b - 0.036, c + s * w, w * 0.35],
          [a - 0.104, b + 0.009, c + s * w, 0.001],
        ],
        5,
        0.64,
        false,
      );
    }
    if (i % 2) joint = joint.children[0] as Bone;
  }
  sweep(
    end,
    ice,
    [
      [0.021, 0, 0, 0.032],
      [-0.059, 0.026, 0, 0.079, 0.028],
      [-0.114, 0.018, 0, 0.051, 0.022],
      [-0.209, -0.014, 0, 0.001],
    ],
    5,
    0.97,
  );
  line(
    end,
    frost,
    0.006,
    [
      [0, 0, 0.032],
      [-0.081, 0.021, 0.034],
      [-0.204, -0.013, 0],
    ],
    2,
  );
  const b = r.head;
  sweep(
    b,
    deep,
    [
      [-0.063, 0.121, 0, 0.101],
      [0.033, 0.108, 0, 0.143],
      [0.146, 0.081, 0, 0.111],
      [0.266, 0.034, 0, 0.043, 0.063],
      [0.34, 0.041, 0, 0.025, 0.053],
    ],
    10,
    0.47,
  );
  const jaw = secondaryJoint(b, "mandible", [0, 0, 0]);
  sweep(
    jaw,
    0x19304c,
    [
      [0.076, 0.03, 0, 0.033, 0.084],
      [0.18, -0.042, 0, 0.038, 0.084],
      [0.294, -0.109, 0, 0.018, 0.052],
    ],
    9,
    0.32,
    false,
  );
  sweep(
    jaw,
    frost,
    [
      [0.089, 0.023, 0, 0.022],
      [0.166, -0.009, 0, 0.009, 0.056],
      [0.27, -0.089, 0, 0.003, 0.029],
    ],
    7,
    2,
    false,
  );
  sweep(
    jaw,
    scale,
    [
      [0.027, 0.013, 0, 0.08],
      [0.159, -0.036, 0, 0.046, 0.081],
      [0.247, -0.107, 0, 0.035, 0.054],
      [0.297, -0.13, 0, 0.014, 0.04],
    ],
    8,
    0.46,
  );
  sweep(
    b,
    ice,
    [
      [0.034, 0.149, 0, 0.07],
      [0.158, 0.106, 0, 0.08],
      [0.288, 0.059, 0, 0.035, 0.068],
      [0.336, 0.082, 0, 0.014, 0.036],
    ],
    7,
    0.6,
  );
  for (const { a, s, t, k, f } of both(r)) {
    // Interleaved cheek scales and a hard orbital shelf.
    for (let i = 0; i < 4; i++) {
      const x = 0.18 - 0.048 * i,
        y = 0.06 + 0.024 * i,
        z = s * (0.11 + 0.014 * i);
      const tip: Point = [
        x - 0.19 - 0.026 * i,
        y + 0.086 + 0.037 * i,
        z + s * 0.028,
      ];
      plate(
        b,
        i % 2 ? 0x447dac : ice,
        [
          [x, y, z],
          [x - 0.071, y + 0.017, z + s * 0.036],
          tip,
          [x - 0.038, y + 0.055, z + s * 0.017],
        ],
        0.022,
        0.74,
        false,
        0.007,
      );
      line(
        b,
        white,
        0.003,
        [[x, y, z], [x - 0.08, y + 0.038, z + s * 0.039], tip],
        0.9,
      );
    }
    sweep(
      b,
      deep,
      [
        [0.047, 0.153, s * 0.16, 0.012],
        [0.123, 0.102, s * 0.15, 0.029],
        [0.19, 0.064, s * 0.103, 0.009],
      ],
      7,
      0.72,
      false,
    );
    sweep(
      b,
      frost,
      [
        [0.061, 0.136, s * 0.177, 0],
        [0.124, 0.103, s * 0.175, 0.014],
        [0.181, 0.077, s * 0.126, 0.002],
      ],
      6,
      2,
      false,
    );
    sweep(
      b,
      white,
      [
        [0.096, 0.117, s * 0.179, 0],
        [0.123, 0.103, s * 0.185, 0.007],
        [0.164, 0.088, s * 0.152, 0],
      ],
      5,
      2,
      false,
    );
    for (let j = 0; j < 4; j++) {
      const x = 0.177 + 0.034 * j,
        y = -0.034 - 0.024 * j,
        z = s * (0.078 - j * 0.007);
      sweep(
        jaw,
        white,
        flow([
          [x, y, z, 0.012],
          [x + 0.017, y + 0.019, z, 0.009],
          [x + 0.015, y + 0.046 + 0.009 * cos(j * 3), z, 0],
        ]),
        6,
        0.48,
        false,
        { material: "bone" },
      );
    }
    orb(b, deep, [0.314, 0.068, s * 0.054], [0.018, 0.008, 0.006], 0.42, false);

    for (let i = 0; i < 6; i++) {
      const x = i * 0.025 + 0.16,
        y = 0.033 - 0.008 * i;
      sweep(
        b,
        white,
        [
          [x, y, s * (0.08 - 0.007 * i), 0.017],
          [
            x + 0.003,
            y - (i % 2 ? 0.035 : 0.068),
            s * (0.077 - 0.007 * i),
            0.001,
          ],
        ],
        6,
        0.7,
        false,
      );
      if (i % 2)
        sweep(
          jaw,
          white,
          [
            [x, -0.048 - 0.012 * i, 0.068 * s, 0.012],
            [x + 0.02, -0.017 - 0.01 * i, 0.068 * s, 0],
          ],
          5,
          0.73,
          false,
        );
    }
    sweep(
      b,
      frost,
      [
        [0.051, 0.124, 0.146 * s, 0.005],
        [0.109, 0.096, 0.133 * s, 0.023],
        [0.172, 0.066, 0.088 * s, 0.006],
      ],
      6,
      2,
      false,
    );
    sweep(
      b,
      ice,
      [
        [0.156, 0.104, 0.086 * s, 0.029],
        [0.05, 0.165, 0.129 * s, 0.047],
        [-0.088, 0.228, 0.13 * s, 0.041],
        [-0.206, 0.305, 0.191 * s, 0.024],
        [-0.244, 0.411, 0.213 * s, 0.002],
      ],
      6,
      0.9,
    );
    for (let i = 0; i < 4; i++) {
      const h = 0.012 + i * 0.038;
      sweep(
        b,
        i % 2 ? 0x5fb9d6 : ice,
        [
          [0.072, h, 0.09 * s, 0.048],
          [-0.057, h + 0.012, 0.144 * s, 0.046],
          [-0.196, h * 1.78 - 0.051, 0.143 * s, 0.001],
        ],
        5,
        0.51,
      );
    }
    line(
      b,
      frost,
      0.006,
      [
        [0.291, 0.042, 0.052 * s],
        [0.289, -0.091, 0.079 * s],
        [0.198, -0.201, 0.123 * s],
        [0.06, -0.215, 0.154 * s],
        [-0.077, -0.146, 0.137 * s],
      ],
      2,
    );
    for (let i = 0; i < 4; i++) {
      const x = 0.046 - 0.031 * i,
        y = 0.061 - 0.066 * i;
      sweep(
        body,
        deep,
        [
          [x + 0.035, y + 0.049, 0.119 * s, 0.031],
          [x, y + 0.016, 0.171 * s, 0.044],
          [x - 0.055, y - 0.009, 0.18 * s, 0.037],
          [x - 0.096, y + 0.021, 0.17 * s, 0.001],
        ],
        6,
        0.64,
      );
      line(
        body,
        ice,
        0.006,
        [
          [x + 0.016, y + 0.047, 0.153 * s],
          [x + 0.003, y + 0.014, 0.215 * s],
          [x - 0.032, y, 0.216 * s],
          [x - 0.081, y + 0.017, 0.183 * s],
        ],
        0.86,
      );
    }
    // Cut scallops between the wing fingers, then place an icy ridge on
    // each rib to catch the key light under the overhand flap.
    const thumb: Point = [-0.199, 0.203, s * 0.286];
    const hinge = secondaryJoint(a, "wrist" + s, thumb);
    hinge.userData.flex = [2, 0.54, s];
    hinge.userData.wing = s;
    const wing = secondaryJoint(hinge, "fan" + s, [
      -thumb[0],
      -thumb[1],
      -thumb[2],
    ]);
    const fan: Point[] = [
      [-0.374, 0.332, 0.443 * s],
      [-0.624, 0.247, 0.631 * s],
      [-0.721, 0.045, 0.769 * s],
      [-0.611, -0.153, 0.604 * s],
      [-0.422, -0.264, 0.382 * s],
      [-0.101, -0.179, 0.114 * s],
    ];
    const socket: Point = [0.031, -0.03, 0];
    for (let i = 0; i < fan.length; i++) {
      const end = fan[i];
      if (i) {
        const start = fan[i - 1];
        const middle: Point = [
          (start[0] + end[0]) * 0.43,
          (start[1] + end[1]) * 0.37 + 0.046,
          (start[2] + end[2]) * 0.478,
        ];
        plate(
          wing,
          i % 2 ? 0x407891 : 0x488ea5,
          [thumb, start, middle],
          0.009,
          0.29,
        );
        plate(
          wing,
          i % 2 ? 0x306179 : 0x38628b,
          [thumb, middle, end],
          0.009,
          0.31,
        );
        line(wing, frost, 0.004, [start, middle, end], 2);
      }
      sweep(
        wing,
        deep,
        [
          [...thumb, 0.033],
          [
            (thumb[0] + end[0]) * 0.5,
            (thumb[1] + end[1]) * 0.5 + 0.036,
            (thumb[2] + end[2]) * 0.5,
            0.02,
          ],
          [...end, 0.004],
        ],
        7,
        0.69,
      );
      if (i < 4)
        sweep(
          wing,
          ice,
          [
            [...end, 0.018],
            [end[0] - 0.033, end[1] + 0.089, end[2] + 0.037 * s, 0.001],
          ],
          6,
          0.7,
        );
    }
    plate(wing, 0x28657c, [socket, thumb, fan[5]], 0.012, 0.19);
    sweep(
      a,
      scale,
      [
        [...socket, 0.07],
        [-0.129, 0.031, s * 0.092, 0.05],
        [...thumb, 0.043],
        [-0.126, 0.303, s * 0.329, 0.012],
      ],
      7,
      0.52,
    );
    sweep(
      a,
      ice,
      [
        [...thumb, 0.038],
        [-0.162, 0.316, s * 0.29, 0.017],
        [-0.067, 0.353, s * 0.29, 0.001],
      ],
      6,
      0.58,
    );
    sweep(
      t,
      scale,
      [
        [0, 0.017, 0, 0.084],
        [0.069, -0.086, 0.067 * s, 0.074],
        [0, -0.229, 0.012 * s, 0.048],
      ],
      9,
      0.31,
    );
    sweep(
      k,
      deep,
      [
        [0, 0.029, 0, 0.053],
        [-0.02, -0.053, 0, 0.048],
        [0, -0.159, 0, 0.029],
        [0.023, -0.185, 0, 0.047],
      ],
      8,
      0.29,
    );
    for (let j = -1; j <= 1; j++) {
      sweep(
        f,
        ice,
        [
          [0, 0, 0, 0.039],
          [0.062, -0.009, j * 0.032, 0.022],
          [0.087, -0.069, j * 0.04, 0.001],
        ],
        6,
        0.82,
      );
    }
  }
  // The breath effect begins at the open maw rather than either wing.
  b.add(r.tip);
  r.tip.position.set(0.31, -0.046, 0);
}
function twins(r: Rig) {
  const pale = 0xc6b3a0,
    black = 0x241a35;
  legArmor(r, black, pale, false);
  cuirass(r, black, gold, scarlet);
  for (const { a, e, h, s } of both(r)) {
    a.position.z = 0.126 * s;
    const hue = s === 1 ? 0x382783 : scarlet;
    surface(a, {
      color: hue,
      gloss: 0.16,
      material: materials.cloth,
      sides: 40,
      steps: 4,
      pleats: 9,
      amplitude: 0.075,
      bone: r.torso,
      joints: [
        [0, 0.31, a],
        [0.38, 0.77, e],
      ],
      sections: [
        [0, 0.037, -0.037 * s, 0.035, 0.031],
        [0, 0.012, 0, 0.058, 0.064],
        [0.006, -0.073, 0, 0.067, 0.069],
        [0.003, -0.131, 0, 0.056, 0.064],
        [0, -0.162, 0, 0.052, 0.058],
        [-0.01, -0.194, 0, 0.066, 0.076],
        [-0.03, -0.256, 0, 0.074, 0.088],
        [-0.046, -0.295, 0, 0.083, 0.096],
      ],
    });
    for (let i = 0; i < 3; i++) {
      const x = -0.049 - i * 0.042;
      plate(
        e,
        i === 1 ? black : hue,
        [
          [x + 0.033, -0.022, 0.043],
          [x - 0.021, -0.056, 0.029],
          [x - 0.119, -0.307 + s * 0.079 + i * 0.024, 0.041],
          [x - 0.043, -0.211, 0.062],
        ],
        0.052,
        0.24,
      );
      line(
        e,
        gold,
        0.005,
        [
          [x - 0.04, -0.116, 0.053],
          [x - 0.113, -0.299 + s * 0.079 + i * 0.024, 0.046],
        ],
        0.89,
      );
    }
    trim(e, -0.127, 0.061, gold, 0.009);
    fingers(s === 1 ? r.weapon : h, ivory, s, false);
  }
  obi(r, crimson);

  const b = r.head;
  sweep(
    b,
    black,
    [
      [0, -0.01, 0, 0.084],
      [-0.042, 0.135, 0, 0.122],
      [-0.048, 0.218, 0, 0.081],
      [-0.119, 0.277, 0, 0.062],
      [-0.084, 0.353, 0, 0.021],
      [-0.157, 0.409, 0, 0.001],
    ],
    9,
    0.28,
  );
  // Pivot the rear mask at its temple independently of the front mask.
  r.hair.position.set(-0.089, 0.118, 0.058);
  const rear = secondaryJoint(r.hair, "rearMask", [0.089, -0.118, -0.058]);
  for (const s of [-1, 1]) {
    const b = s === 1 ? r.head : rear;
    const tint = s === 1 ? ivory : scarlet;
    const px = s === 1 ? 0.07 : -0.127,
      y = s === 1 ? 0 : 0.057;
    sweep(
      b,
      tint,
      [
        [px + 0.018 * s, y + 0.003, 0.061, 0.026, 0.043],
        [px, y + 0.057, 0.061, 0.071, 0.081],
        [px, y + 0.127, 0.052, 0.077, 0.091],
        [px - 0.014 * s, y + 0.185, 0.044, 0.061, 0.069],
        [px - 0.044 * s, y + 0.217, 0.04, 0.037, 0.041],
      ],
      11,
      0.32,
    );
    for (let i = 0; i < 2; i++) {
      const x = px + 0.044 * i * s - 0.039 * s;
      sweep(
        b,
        gold,
        [
          [x, y + 0.144, 0.107, 0.021],
          [x - 0.012 * s, y + 0.226, 0.119, 0.016],
          [x + 0.02 * s, y + 0.277, 0.137, 0.001],
        ],
        7,
        0.84,
      );
    }
    if (s === 1) {
      plate(
        b,
        ivory,
        [
          [px - 0.073, 0.147, 0.099],
          [px - 0.113, 0.309, 0.138],
          [px + 0.014, 0.209, 0.105],
        ],
        0.053,
        0.31,
        true,
      );
      plate(b, crimson, [
        [px - 0.059, 0.163, 0.117],
        [px - 0.097, 0.271, 0.142],
        [px - 0.014, 0.206, 0.122],
      ]);
      sweep(
        b,
        ivory,
        [
          [px + 0.023, 0.074, 0.094, 0.036],
          [px + 0.071, 0.051, 0.092, 0.033],
          [px + 0.119, 0.045, 0.097, 0.009],
        ],
        6,
        0.34,
        false,
      );
    } else {
      for (const dx of [-0.046, 0.015])
        sweep(
          b,
          ivory,
          [
            [px + dx, y + 0.031, 0.134, 0.011],
            [px + dx - 0.01, y + 0.083, 0.155, 0.001],
          ],
          5,
          0.44,
          false,
        );
    }
    // Porcelain rims, a gold brow fitting and asymmetrical lacquer cracks.
    line(
      b,
      bronze,
      0.006,
      [
        [px - 0.048 * s, y + 0.147, 0.116],
        [px - 0.011 * s, y + 0.193, 0.107],
        [px + 0.031 * s, y + 0.167, 0.099],
        [px + 0.061 * s, y + 0.103, 0.1],
      ],
      0.89,
    );
    line(b, 0x682b40, 0.0025, [
      [px + 0.031 * s, y + 0.152, 0.124],
      [px + 0.016 * s, y + 0.128, 0.145],
      [px + 0.034 * s, y + 0.114, 0.141],
      [px + 0.025 * s, y + 0.084, 0.141],
      [px + 0.042 * s, y + 0.065, 0.131],
    ]);
    sweep(
      b,
      gold,
      [
        [px - 0.046 * s, y + 0.149, 0.128, 0.006],
        [px - 0.019 * s, y + 0.191, 0.133, 0.015],
        [px + 0.003 * s, y + 0.249, 0.105, 0],
      ],
      5,
      0.91,
      false,
    );
    sweep(
      b,
      s === 1 ? crimson : midnight,
      [
        [px - 0.043 * s, y + 0.154, 0.132, 0.008],
        [px - 0.021 * s, y + 0.139, 0.149, 0.011],
        [px + 0.05 * s, y + 0.094, 0.127, 0],
      ],
      6,
      0.51,
      false,
    );
    const eye = s === 1 ? 0xff3821 : frost;
    sweep(
      b,
      black,
      [
        [px - 0.047 * s, 0.139 + y, 0.132, 0.009],
        [px + 0.009 * s, 0.106 + y, 0.149, 0.02],
        [px + 0.058 * s, 0.086 + y, 0.117, 0.008],
      ],
      7,
      0.1,
      false,
    );
    line(
      b,
      eye,
      0.006,
      [
        [px - 0.03 * s, 0.129 + y, 0.145],
        [px + 0.022 * s, 0.104 + y, 0.162],
        [px + 0.05 * s, 0.091 + y, 0.138],
      ],
      2,
    );
    line(b, black, 0.006, [
      [px - 0.021 * s, y + 0.057, 0.136],
      [px + 0.027 * s, y + 0.041, 0.139],
      [px + 0.062 * s, y + 0.051, 0.118],
    ]);
    line(b, crimson, 0.006, [
      [px - 0.045 * s, y + 0.107, 0.138],
      [px - 0.001 * s, y + 0.085, 0.15],
      [px + 0.011 * s, y + 0.066, 0.142],
    ]);
  }
  for (const s of [-1, 1]) {
    const k = s === 1 ? r.weapon : r.offHand;
    sweep(
      k,
      midnight,
      [
        [-0.121, 0, 0, 0.014],
        [0.181, 0, 0, 0.021],
      ],
      7,
      0.39,
    );
    sweep(
      k,
      gold,
      [
        [0.092, 0, 0, 0.065],
        [0.116, 0, 0, 0.056],
      ],
      8,
      0.91,
    );
    const blade: Section[] = [
      [0.036, -0.149 * s, 0, 0.001],
      [0.166, -0.091 * s, 0, 0.039, 0.013],
      [0.287, -0.027 * s, 0, 0.068, 0.018],
      [0.39, 0.094 * s, 0, 0.049, 0.014],
      [0.419, 0.273 * s, 0, 0.001],
    ];
    sweep(k, s > 0 ? steel : crimson, flow(blade), 6, 0.88);
    sweep(
      k,
      s > 0 ? frost : 0xff9633,
      flow(
        blade.map(([x, y, z, w]) => [
          x + w * 0.62,
          y - w * 0.58 * s,
          z,
          w * 0.23,
          0.014,
        ]),
      ),
      5,
      2,
      false,
    );
  }
  r.tip.position.set(0.419, 0.273, 0);
}
function claw(b: Bone, z: number, hue: number) {
  for (let i = 0; i < 4; i++) {
    const x = i * 0.032;
    sweep(
      b,
      hue,
      [
        [x - 0.046, 0.008, z, 0.015],
        [x - 0.026, -0.072, z, 0.016],
        [x + 0.019, -0.112, z, 0.002],
      ],
      6,
      0.63,
    );
  }
}
function eclipse(r: Rig) {
  const obsidian = 0x271835,
    ember = 0xef3210;
  const b = r.head;

  surface(r.torso, {
    color: obsidian,
    material: materials.lacquer,
    gloss: 0.72,
    bevel: 0.4,
    bone: r.hips,
    joints: [
      [0, 0.48, r.torso],
      [0.78, 1, r.head],
    ],
    sides: 24,
    sections: [
      [0, -0.066, 0, 0.098, 0.082],
      [0, 0.008, 0, 0.106, 0.091],
      [0.018, 0.082, 0, 0.155, 0.114],
      [0, 0.165, 0, 0.202, 0.127],
      [0, 0.199, 0, 0.182, 0.102],
      [0.008, 0.226, 0, 0.081, 0.063],
      [0.02, 0.266, 0, 0.054, 0.05],
    ],
  });
  oniFace(r, obsidian, fire);
  for (const s of [-1, 1]) {
    // The beak and flared cheek guards frame a single burning slit.
    plate(
      b,
      0x281d36,
      [
        [0.22, 0.051, 0.016],
        [0.163, 0.092, s * 0.087],
        [0.061, 0.079, s * 0.139],
        [0.025, 0.012, s * 0.151],
        [0.157, -0.043, s * 0.089],
        [0.192, -0.094, s * 0.043],
      ],
      0.052,
      0.75,
      false,
      0.011,
    );
    line(
      b,
      bronze,
      0.008,
      [
        [0.221, 0.051, 0.017],
        [0.154, 0.075, s * 0.103],
        [0.061, 0.067, s * 0.151],
        [-0.038, 0.102, s * 0.132],
      ],
      0.88,
    );
    sweep(
      b,
      obsidian,
      [
        [0.179, 0.124, 0.023 * s, 0.025],
        [0.078, 0.17, 0.112 * s, 0.042],
        [-0.042, 0.229, 0.158 * s, 0.046],
        [-0.141, 0.311, 0.213 * s, 0],
      ],
      6,
      0.83,
    );
    sweep(
      b,
      gold,
      [
        [0.073, 0.168, 0.138 * s, 0.025],
        [0.019, 0.264, 0.162 * s, 0.036],
        [-0.012, 0.364, 0.192 * s, 0.018],
        [0.021, 0.458, 0.224 * s, 0],
      ],
      5,
      0.88,
      false,
    );
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const y = i * 0.044;
      sweep(
        r.torso,
        bronze,
        [
          [0.14, y, 0, 0.012],
          [0.109, y + 0.014, s * 0.14, 0.02],
          [0.021, y + 0.041, s * 0.167, 0.018],
          [0.006, y + 0.089, s * 0.206, 0.005],
        ],
        6,
        0.89,
      );
      line(
        r.torso,
        fire,
        0.007,
        [
          [0.147, y - 0.014, 0],
          [0.139, y, s * 0.079],
          [0.049, y + 0.034, s * 0.151],
        ],
        2,
      );
    }
    for (let i = 0; i < 3; i++) {
      const x = 0.046 - i * 0.059;
      shred(
        r.hips,
        i % 2 ? obsidian : midnight,
        x,
        0.065,
        s * 0.087,
        0.376 - 0.035 * i,
        0.114,
        s,
      );
      shred(
        r.tail,
        i % 2 ? crimson : 0x8f370b,
        x,
        0.042,
        s * 0.116,
        0.323 - 0.049 * i,
        0.053,
        s,
      );
    }
  }
  const halo = r.torso;
  // The corona stays behind the brows when the chest turns into the cut.
  for (const s of [-1, 1]) {
    sweep(
      b,
      obsidian,
      [
        [0.037, 0.157, s * 0.081, 0.049],
        [0.009, 0.231, s * 0.128, 0.039],
        [-0.039, 0.297, s * 0.147, 0.021],
        [-0.011, 0.396, s * 0.167, 0.001],
      ],
      5,
      0.84,
    );
    line(
      b,
      fire,
      0.005,
      [
        [0.046, 0.172, s * 0.124],
        [0.013, 0.235, s * 0.166],
        [-0.037, 0.297, s * 0.163],
        [-0.011, 0.394, s * 0.167],
      ],
      2,
    );
  }
  const center: Point = [-0.172, 0.354, -0.19];
  orb(halo, 0x121020, center, [0.303, 0.307, 0.051], 0.28);
  for (let i = 0; i < 22; i++) {
    const a = (2 * PI * i) / 22,
      d = PI / 11;
    const ray = (t: number, w: number, z = 0): Point => [
      center[0] + cos(t) * w,
      center[1] + sin(t) * w,
      center[2] + z,
    ];
    const h = 0.069 + 0.036 * sin(i * 7.34) + 0.019 * cos(3 * i);
    line(halo, ember, 0.027, [ray(a, 0.314), ray(a + d, 0.314)], 2);
    line(
      halo,
      0xffce63,
      0.009,
      [ray(a, 0.306, 0.027), ray(a + d, 0.306, 0.027)],
      2,
    );
    const flame: Section[] = flow([
      [...ray(a, 0.317), 0.019],
      [...ray(a + d * 0.32, 0.342), 0.026],
      [...ray(a + d * 0.94, 0.337 + h * 0.53), 0.015],
      [...ray(a + d * 1.22, 0.339 + h), 0],
    ]);
    sweep(halo, i % 3 ? 0xcd2912 : 0xf36c0c, flame, 7, 0.43, false);
    sweep(
      halo,
      0xff9217,
      flame.map(([x, y, z, w]) => [x, y, z + w * 0.79, w * 0.47]),
      6,
      2,
      false,
    );
    if (i % 2 === 0)
      line(
        halo,
        bronze,
        0.012,
        [
          ray(a, 0.246, 0.056),
          ray(a + d, 0.267, 0.057),
          ray(a + 2 * d, 0.246, 0.056),
        ],
        0.83,
      );
  }
  for (const { a, e, h, s } of both(r)) {
    a.position.z = s * 0.178;
    surface(a, {
      color: obsidian,
      material: materials.lacquer,
      bevel: 0.42,
      gloss: 0.58,
      bone: r.torso,
      joints: [
        [0, 0.29, a],
        [0.32, 0.67, e],
        [0.79, 1, h],
      ],
      sections: [
        [0, 0.038, -0.052 * s, 0.044, 0.057],
        [0, 0.014, 0, 0.077, 0.088],
        [0.006, -0.069, 0, 0.081, 0.085],
        [0, -0.131, 0, 0.051, 0.061],
        [0, -0.155, 0, 0.047, 0.055],
        [0, -0.208, 0, 0.091, 0.098],
        [0, -0.254, 0, 0.08, 0.083],
        [0, -0.315, 0, 0.042, 0.047],
      ],
    });
    pauldron(a, s, 0xc47a22, 0xffd76b, 0.152);
    trim(a, -0.06, 0.088, bronze, 0.015);
    trim(e, -0.048, 0.099, gold, 0.017);
    trim(e, -0.092, 0.092, fire, 0.016, 2);
    orb(h, obsidian, [0, 0, 0], [0.081, 0.057, 0.067], 0.54);
    claw(h, 0.009, gold);
    for (let i = 0; i < 3; i++) {
      const y = 0.047 - i * 0.065;
      sweep(
        a,
        fire,
        [
          [-0.069, y, 0, 0.026],
          [-0.155, y + 0.08, s * 0.043, 0.021],
          [-0.21, y + 0.122, s * 0.048, 0.001],
        ],
        6,
        2,
        false,
      );
    }
    sweep(
      b,
      ember,
      [
        [0.061, 0.133, 0.084 * s, 0.004],
        [0.016, 0.18, 0.101 * s, 0.031],
        [-0.017, 0.223, 0.072 * s, 0.013],
        [-0.044, 0.32, 0.091 * s, 0.001],
      ],
      7,
      2,
      false,
    );
  }
  const k = r.weapon;
  sweep(
    k,
    obsidian,
    [
      [-0.333, 0, 0, 0.001],
      [-0.214, 0, 0, 0.042],
      [0.377, 0, 0, 0.022],
      [0.531, 0, 0, 0.049],
      [0.608, 0, 0, 0.089, 0.041],
      [0.836, 0, 0, 0.001],
    ],
    7,
    0.86,
  );
  for (const s of [-1, 1]) {
    sweep(
      k,
      gold,
      [
        [0.298, 0.272 * s, 0, 0.001],
        [0.466, 0.184 * s, 0, 0.043, 0.016],
        [0.56, 0.067 * s, 0, 0.076, 0.034],
        [0.567, 0, 0, 0.061],
      ],
      6,
      0.96,
    );
    sweep(
      k,
      fire,
      [
        [0.298, 0.272 * s, 0, 0.001],
        [0.489, 0.213 * s, 0, 0.014],
        [0.606, 0.105 * s, 0, 0.026],
        [0.836, 0, 0, 0.001],
      ],
      5,
      2,
      false,
    );
  }
  for (const x of [-0.165, 0.161, 0.357, 0.408])
    sweep(
      k,
      gold,
      [
        [x - 0.016, 0, 0, 0.037],
        [x + 0.01, 0, 0, 0.04],
      ],
      8,
      0.94,
      false,
    );
  const ring: Point[] = [];
  for (let i = 0; i <= 16; i++)
    ring.push([
      0.492 + 0.095 * cos((i * PI) / 8),
      0.095 * sin((i * PI) / 8),
      0.056,
    ]);
  line(k, 0xffcf45, 0.013, ring, 2);
  r.tip.position.set(0.836, 0, 0);
}
const keepers = [oni, spirit, lord, thorn, ronin, bell, wyrm, twins, eclipse];
export function createKeeper(
  id: number,
  engine: RigEngine = defaultMotion().engine,
) {
  const keeper = keepers[id] ? id : 0;
  const r = makeRig(keeper === 6 ? undefined : { heroic: engine.bind });
  r.root.userData.keeper = keeper;
  proportions(r, keeper);
  keepers[keeper](r);
  if (keeper === 2) cloak(r, 0xe12638, 0x981a34, 0.63);
  if (keeper === 7) cloak(r, 0x6e4299, 0x271a39, 0.42);
  if (keeper === 4) cloak(r, 0x473c73, 0x15112b, 0.5);
  return assemble(r, engine);
}
