import {
  BufferGeometry,
  Float32BufferAttribute,
  Uint8BufferAttribute,
} from "three";
import { defaultMotion } from "./rig-motion.ts";
import {
  appendWasmMesh,
  finishRig,
  makeRig,
  materials as mat,
  secondaryJoint,
  type Rig,
} from "./model-kit.ts";
import {
  bone as b,
  sdfOp,
  type Profile,
  type RigEngine,
  type Section,
  type Vec3,
} from "./wasm-rig.ts";

const soot = 0x171323,
  ivory = 0xffe2ae,
  gilt = 0xedaa4b,
  iron = 0x59677e,
  edge = 0xd5f6ff,
  blood = 0xaf1733,
  ember = 0xff5324,
  jade = 0x80ffe1;
const sides = [-1, 1];
const front: Vec3 = [1, 0, 0];
type Builder = ReturnType<RigEngine["beginMesh"]>;

// Profiles are in bind space. Keep the silhouettes on continuous surfaces,
// reserving sharp creases for the edges of metal, teeth and shell rims.
function sculpt(mesh: Builder, animal: boolean) {
  function form(
    bone: number,
    color: number,
    material: number,
    sections: Section[],
    options: Partial<Profile> = {},
  ) {
    mesh.addLoft({
      bone,
      color,
      material,
      sections,
      sides: 10,
      steps: 2,
      gloss: material === mat.steel || material === mat.brass ? 0.82 : 0.23,
      creaseDegrees: material === mat.skin || material === mat.fur ? 39 : 28,
      ...options,
    });
  }
  function spike(
    bone: number,
    color: number,
    material: number,
    base: Vec3,
    kink: Vec3,
    tip: Vec3,
    r: number,
  ) {
    form(
      bone,
      color,
      material,
      [
        [...base, r, r * 0.8],
        [...kink, r * 0.61, r * 0.45],
        [...tip, 0.001, 0.001],
      ],
      { sides: animal && r < 0.021 ? 5 : 6, steps: 1, creaseDegrees: 24 },
    );
  }
  function band(
    bone: number,
    color: number,
    material: number,
    from: Vec3,
    to: Vec3,
    r: number,
    d = r,
  ) {
    form(
      bone,
      color,
      material,
      [
        [...from, r, d],
        [...to, r, d],
      ],
      { bevel: 0.29, steps: 1 },
    );
  }
  return { mesh, form, spike, band };
}
type Sculpt = ReturnType<typeof sculpt>;

// Ribs and web share the same curved path down to each scallop. Outer
// fingers fan out from the wrist instead of hanging parallel to the arm.
function webPoint(
  ridge: Section[],
  widths: number[],
  i: number,
  u: number,
): Vec3 {
  const [x, y, z] = ridge[i];
  // A straight metacarpal, flexed middle joint and a short final
  // phalanx. The web samples these same hinges, including the thumb fan.
  const bend = Math.min(u * 2, (1 - u) * 2);
  const bow = (i % 2 ? 0.15 : 0.083) * bend;
  const fan = (z - ridge[5][2]) * Math.min(1, i / 2, widths[i] * 10);
  return [
    x - widths[i] * (0.91 * u + bow),
    y - widths[i] * 1.93 * u,
    z + fan * (0.36 * u - 0.064 * bend),
  ];
}

// A swept ribbon turns its cross-section at every valley. Pin the leading
// edge directly to the spar instead, and scallop only the trailing edge.
// Each row uses the same joint as the finger at that station.
function membrane(
  r: Rig,
  ridge: Section[],
  widths: number[],
  bones: number[],
  skin: number,
) {
  const pos: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    joints: number[] = [],
    weights: number[] = [],
    surface: number[] = [];
  const cols = 5;
  const scallop = [0.022, 0.036, 0.061, 0.045, 0.068, 0.054, 0.088, 0.073];
  for (const side of [-1, 1]) {
    // Between finger bones, bow the trailing edge up into a scallop.
    // Blend both adjacent weights to keep it stretched through wrist folds.
    const steps = 4;
    for (let row = 0; row <= (ridge.length - 1) * steps; row++) {
      const i = Math.min(Math.floor(row / steps), ridge.length - 2);
      // Cluster the two return rows near the supporting digits. This
      // leaves a broad, thin central plane between narrow tension folds.
      const t = [0, 0.14, 0.5, 0.86, 1][row - steps * i],
        arch = t * (1 - t) * 4;
      const z = ridge[i][2];
      for (let j = 0; j < cols; j++) {
        const u = j / (cols - 1);
        const k = pos.length / 3;
        const [x0, y0, z0] = webPoint(ridge, widths, i, u);
        const [x1, y1, z1] = webPoint(ridge, widths, i + 1, u);
        const billow = arch * u * (1 - u);
        const crease = 4 * arch * (1 - arch) * Math.sin(u * Math.PI);
        // Ease the web into the short inner fingers. The long outer
        // digits pull a deeper scallop and a taut leading plane.
        pos.push(
          x0 +
            (x1 - x0) * t +
            (i < 3 ? 0.047 : 0.077) * billow -
            widths[i] * 0.038 * crease +
            side * 0.001,
          y0 + (y1 - y0) * t + arch * u * u * scallop[i],
          z0 + (z1 - z0) * t,
        );
        joints.push(bones[i], bones[i + 1], 0, 0);
        weights.push(1 - t, t, 0, 0);
        // The spar and fingers cast a narrow contact shadow into the web.
        const light =
          (0.55 + 0.27 * u + 0.25 * arch + 0.48 * billow - 0.085 * crease) /
          255;
        colors.push(
          (skin >> 16) * light,
          ((skin >> 8) & 255) * light,
          (skin & 255) * light,
        );
        surface.push(
          0.45 + 0.37 * arch + 0.18 * u - 0.075 * crease,
          0.12,
          mat.membrane,
        );
        if (!row || !j) continue;
        const a = k - cols - 1,
          b = k - cols,
          c = k - 1;
        if (side * z < 0) indices.push(a, b, c, c, b, k);
        else indices.push(a, c, b, b, c, k);
      }
    }
  }
  const g = new BufferGeometry();
  g.setIndex(indices);
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setAttribute("ao_gloss_mat", new Float32BufferAttribute(surface, 3));
  g.setAttribute("skinIndex", new Uint8BufferAttribute(joints, 4));
  g.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  g.computeVertexNormals();
  appendWasmMesh(r, g);
}

// Both airborne species have a crooked leading edge, independent wrists
// and a scalloped trailing membrane stretched between the long phalanges.
function wings(r: Rig, { mesh, form, spike }: Sculpt, moth: boolean) {
  const y = moth ? 0.76 : 0.64,
    span = moth ? 0.77 : 0.92;
  for (const s of sides) {
    const arm = s > 0 ? b.arm : b.offArm,
      elbow = s > 0 ? b.elbow : b.offElbow;
    const upper = s > 0 ? r.arm : r.offArm,
      lower = s > 0 ? r.elbow : r.offElbow;

    // Weight the fan to the wrist as well as the elbow. Each membrane
    // valley sits between two long fingers along the leading spar.
    const skin = moth ? 0xa33782 : 0x8f294f;
    const joints: Vec3[] = [
      [0.14, 0.25, elbow],
      [0.5, 0.625, elbow + 1],
    ];
    const stations = moth
      ? [
          [-0.035, 0, 0.08, 0.052],
          [0.024, 0.065, 0.24, 0.135],
          [0.045, 0.19, 0.42, 0.243],
          [0.028, 0.272, 0.54, 0.22],
          [0.016, 0.339, 0.64, 0.205],
          [0.008, 0.37, 0.71, 0.192],
          [-0.036, 0.35, 0.81, 0.162],
          [-0.096, 0.308, 0.9, 0.1],
          [-0.22, 0.265, 1, 0.003],
        ]
      : [
          [-0.038, 0.008, 0.115, 0.024],
          [-0.085, 0.119, 0.218, 0.066],
          [-0.165, 0.036, 0.335, 0.104],
          [-0.104, 0.176, 0.416, 0.108],
          [-0.057, 0.295, 0.484, 0.202],
          [0.032, 0.437, 0.568, 0.156],
          [-0.036, 0.393, 0.665, 0.244],
          [-0.12, 0.35, 0.822, 0.136],
          [-0.287, 0.137, 1, 0.003],
        ];
    const ridge: Section[] = stations.map(([x, h, z], i) => [
      x,
      y + h,
      s * z * span,
      [0.053, 0.045, 0.035, 0.029, 0.021, 0.032, 0.021, 0.014, 0.002][i],
      [0.058, 0.048, 0.038, 0.026, 0.02, 0.031, 0.019, 0.011, 0.002][i],
    ]);
    const [root, , crook, , , wrist] = ridge;
    upper.position.set(root[0], root[1] - (moth ? 0.695 : 0.47), root[2]);
    lower.position.set(
      crook[0] - root[0],
      crook[1] - root[1],
      crook[2] - root[2],
    );
    (s > 0 ? r.hand : r.offHand).position.set(
      wrist[0] - crook[0],
      wrist[1] - crook[1],
      wrist[2] - crook[2],
    );
    if (!moth) {
      // The deltoid wraps the root and tapers into the raised humerus.
      // A light leading ridge carries the eye from shoulder to elbow.
      form(
        arm,
        0xf7ceb0,
        mat.fur,
        [
          [0.061, y - 0.033, 0.099 * s, 0.018, 0.022],
          [0.008, y + 0.036, 0.139 * s, 0.051, 0.048],
          [-0.043, y + 0.114, 0.192 * s, 0.037, 0.044],
          [-0.094, y + 0.112, 0.229 * s, 0.021, 0.022],
          [-0.132, y + 0.062, 0.283 * s, 0.006, 0.008],
        ],
        { axis: front, sides: 8, joints: [[0.65, 1, elbow]] },
      );
      spike(
        elbow,
        ivory,
        mat.bone,
        [crook[0], crook[1], crook[2]],
        [-0.183, y + 0.079, 0.331 * s],
        [-0.212, y + 0.158, 0.282 * s],
        0.028,
      );
    }
    form(arm, moth ? gilt : 0xb4647b, moth ? mat.brass : mat.fur, ridge, {
      axis: front,
      joints,
      sides: 8,
    });
    const bones = stations.map((_, i) =>
      i < 2 ? arm : i < 5 ? elbow : elbow + 1,
    );
    const widths = stations.map((station) => station[3]);
    membrane(r, ridge, widths, bones, skin);
    for (const i of moth ? [2, 4, 6] : [2, 4, 5, 6, 7]) {
      const tip = webPoint(ridge, widths, i, 1);
      const rib: Section[] = [0, 0.25, 0.5, 0.75, 1].map((u) => [
        ...webPoint(ridge, widths, i, u),
        [0.021, 0.012, 0.017, 0.008, 0.004][u * 4],
        [0.017, 0.01, 0.014, 0.007, 0.004][u * 4],
      ]);
      form(bones[i], moth ? 0xff98d2 : 0xd88676, mat.horn, rib, {
        axis: front,
        sides: 6,
        steps: 1,
        creaseDegrees: 23,
      });
      if (!moth) {
        // Pale dorsal knuckles break the long reddish finger bones.
        const [x, y, z] = rib[2];
        form(
          bones[i],
          ivory,
          mat.bone,
          [
            [x + 0.008, y + 0.016, z, 0.011, 0.013],
            [x, y, z, 0.02, 0.019],
            [x - 0.006, y - 0.013, z, 0.012, 0.014],
          ],
          { axis: front, steps: 1, sides: 5 },
        );
      }
      spike(
        bones[i],
        ivory,
        mat.bone,
        tip,
        [tip[0] - 0.02, tip[1] - 0.018, tip[2]],
        [tip[0] - 0.053, tip[1] - 0.036, tip[2] + s * 0.016],
        0.009,
      );
    }
    spike(
      elbow + 1,
      ivory,
      mat.bone,
      [wrist[0], wrist[1], wrist[2]],
      [wrist[0] + 0.047, wrist[1] + 0.064, wrist[2] + s * 0.019],
      [wrist[0] + 0.096, wrist[1] + 0.102, wrist[2] - s * 0.047],
      0.03,
    );
    if (moth) {
      mesh.addRibbon({
        bone: arm,
        color: 0x992e71,
        material: mat.membrane,
        axis: front,
        sections: [
          [-0.055, y, 0.09 * s, 0.06, 0.01],
          [-0.135, y - 0.06, 0.27 * s, 0.15, 0.036],
          [-0.18, y - 0.18, 0.44 * s, 0.089, 0.035],
          [-0.342, y - 0.56, 0.595 * s, 0.004, 0.003],
        ],
        sides: 7,
        steps: 3,
        pleats: 3,
        amplitude: 0.008,
      });
      spike(
        arm,
        0xff9fc1,
        mat.emissive,
        [-0.03, y - 0.07, 0.24 * s],
        [-0.047, y - 0.13, 0.36 * s],
        [-0.25, y - 0.41, 0.53 * s],
        0.019,
      );
    }
  }
}

// Blend the shoulder blades into the forelegs and run the moving skin down
// through the wrists and hocks. The paw pads share the same zero surface.
function wolfSkin(engine: RigEngine, r: Rig) {
  const fur = { color: 0x292946, material: mat.fur, boneA: b.hips };
  const chest = { ...fur, boneA: b.chest, color: 0x504d75 };
  const skull = { ...fur, boneA: b.head, color: 0x57546c };
  const sdf = engine.sdf
    .begin([-0.53, -0.045, -0.27], [0.76, 0.9, 0.27], [43, 33, 19])
    .ellipsoid([-0.315, 0.554, 0], [0.146, 0.131, 0.137], fur)
    .capsule([-0.28, 0.602, 0], [0.09, 0.646, 0], 0.067, 0.105, {
      ...fur,
      boneB: b.chest,
      k: 0.049,
    })
    // The last rib slopes into a tucked flank ahead of the pelvis.
    .ellipsoid([-0.086, 0.577, 0], [0.178, 0.085, 0.081], {
      ...fur,
      boneB: b.chest,
      k: 0.046,
      rotation: [0, 0, -0.32],
    })
    .ellipsoid([0.129, 0.546, 0], [0.178, 0.226, 0.152], {
      ...chest,
      k: 0.032,
      rotation: [0, 0, -0.59],
    })
    .capsule([0.233, 0.622, 0], [0.432, 0.644, 0], 0.163, 0.109, {
      ...chest,
      k: 0.082,
    })
    .ellipsoid([0.46, 0.642, 0], [0.127, 0.111, 0.103], { ...skull, k: 0.07 })
    .capsule([0.529, 0.629, 0], [0.661, 0.597, 0], 0.074, 0.043, {
      ...skull,
      k: 0.036,
      color: 0xd7c7bb,
    })
    .ellipsoid([0.312, 0.431, 0], [0.141, 0.116, 0.13], {
      op: sdfOp.paint,
      material: mat.fur,
      color: 0xe3d6c7,
      k: 0.037,
    });
  for (const s of sides) {
    const arm = s > 0 ? b.arm : b.offArm,
      thigh = s > 0 ? b.thigh : b.offThigh;
    // Separate the limbs in depth even when the paws cross in profile.
    const fore = { ...fur, boneA: arm, color: s > 0 ? 0x9696b9 : 0x363151 },
      rear = { ...fur, boneA: thigh, color: s > 0 ? 0x767398 : 0x342943 };
    const f = 0.112 * s,
      h = 0.094 * s;
    sdf
      .capsule(
        [-0.079, 0.594, 0.067 * s],
        [0.066, 0.431, 0.105 * s],
        0.028,
        0.042,
        {
          ...chest,
          k: 0.024,
          color: s > 0 ? 0x635b89 : 0x373555,
        },
      )
      .ellipsoid([0.179, 0.586, 0.131 * s], [0.086, 0.195, 0.055], {
        ...chest,
        rotation: [0, 0, 0.55],
        color: s > 0 ? 0x8084b3 : 0x4a4363,
        k: 0.017,
      })
      // A mobile ridge runs from the withers to the point of the
      // shoulder. Only its lower attachment follows the reaching paw.
      .capsule(
        [0.096, 0.703, s * 0.16],
        [0.273, 0.497, s * 0.176],
        0.023,
        0.037,
        {
          ...chest,
          boneB: arm,
          k: 0.014,
          color: s > 0 ? 0xd2dbed : 0x797394,
        },
      )
      .capsule([0.268, 0.506, f], [0.236, 0.38, f], 0.079, 0.056, {
        ...fore,
        boneA: b.chest,
        boneB: arm,
        k: 0.036,
      })
      // Triceps descends behind the humerus to a pointed elbow.
      .capsule(
        [0.195, 0.462, 0.147 * s],
        [0.175, 0.315, 0.128 * s],
        0.053,
        0.029,
        {
          ...fore,
          k: 0.022,
          color: s > 0 ? 0x625982 : 0x302b4b,
        },
      )
      .capsule([0.236, 0.38, f], [0.212, 0.298, f], 0.056, 0.043, {
        ...fore,
        k: 0.032,
      })
      .capsule([0.212, 0.303, f], [0.251, 0.214, f], 0.045, 0.036, {
        ...fore,
        boneB: arm + 1,
        k: 0.026,
      })
      .capsule([0.251, 0.214, f], [0.255, 0.088, f], 0.036, 0.027, {
        ...fore,
        boneA: arm + 1,
        k: 0.021,
      })
      .capsule(
        [-0.378, 0.594, 0.101 * s],
        [-0.333, 0.412, 0.128 * s],
        0.079,
        0.061,
        {
          ...rear,
          k: 0.025,
          color: s > 0 ? 0x554e7a : 0x322a47,
        },
      )
      .ellipsoid([-0.297, 0.493, 0.11 * s], [0.119, 0.187, 0.092], {
        ...rear,
        rotation: [0, 0, 0.48],
        boneB: b.hips,
        k: 0.06,
      })
      .capsule(
        [-0.356, 0.522, 0.195 * s],
        [-0.302, 0.389, 0.178 * s],
        0.024,
        0.012,
        {
          op: sdfOp.paint,
          material: mat.fur,
          color: s > 0 ? 0x443e65 : 0x2f263d,
          k: 0.03,
        },
      )
      .capsule([-0.273, 0.444, h], [-0.226, 0.317, h], 0.081, 0.056, {
        ...rear,
        k: 0.045,
      })
      .capsule([-0.235, 0.31, h], [-0.328, 0.213, h], 0.062, 0.038, {
        ...rear,
        boneB: thigh + 1,
        k: 0.03,
      })
      .capsule([-0.328, 0.213, h], [-0.381, 0.178, h], 0.039, 0.041, {
        ...rear,
        boneA: thigh + 1,
        k: 0.018,
      })
      .capsule([-0.381, 0.178, h], [-0.298, 0.083, h], 0.031, 0.025, {
        ...rear,
        boneA: thigh + 1,
        k: 0.02,
      })
      // Follow the femur with a tapered guard-hair marking. Paint stays
      // on the same deforming surface when the hind leg gathers.
      .capsule(
        [-0.363, 0.613, 0.159 * s],
        [-0.246, 0.397, 0.174 * s],
        0.076,
        0.017,
        {
          op: sdfOp.paint,
          material: mat.fur,
          color: s > 0 ? 0xa7a6c6 : 0x655f82,
          k: 0.042,
        },
      );
    for (const [x, z, limb] of [
      [0.255, f, arm],
      [-0.292, h, thigh],
    ]) {
      sdf
        .capsule([x, 0.094, z], [x + 0.016, 0.046, z], 0.03, 0.035, {
          ...fur,
          boneA: limb + 1,
          boneB: limb + 2,
          k: 0.017,
        })
        .ellipsoid([x + 0.031, 0.041, z], [0.05, 0.038, 0.056], {
          ...fur,
          boneA: limb + 2,
          k: 0.023,
          color: s > 0 ? 0xb6b8d5 : 0x51496d,
        });
    }
    sdf.capsule(
      [0.193, 0.319, 0.058 * s],
      [0.186, 0.397, 0.085 * s],
      0.044,
      0.019,
      { op: sdfOp.subtract, k: 0.018 },
    );
    // Cut below the brow, leaving a narrow ink line along the orbital rim.
    sdf
      .ellipsoid([0.524, 0.65, 0.098 * s], [0.061, 0.026, 0.037], {
        op: sdfOp.subtract,
        rotation: [0, 0, -0.31],
        k: 0.008,
      })
      .capsule(
        [0.49, 0.615, 0.078 * s],
        [0.397, 0.59, 0.119 * s],
        0.035,
        0.047,
        { ...skull, boneB: b.chest, k: 0.04, color: 0xe7dacc },
      );
  }
  // Keep a gap between the stifles through the gathered stride.
  sdf.capsule([-0.292, 0.314, 0], [-0.304, 0.409, 0], 0.076, 0.037, {
    op: sdfOp.subtract,
    k: 0.024,
  });
  appendWasmMesh(r, sdf.extract());
}

function batSkin(engine: RigEngine, r: Rig) {
  const pelt = { color: 0x241934, material: mat.fur, boneA: b.hips };
  const mantle = { ...pelt, boneA: b.chest };
  const head = { ...pelt, boneA: b.head, color: 0x58243e };
  const sdf = engine.sdf
    .begin([-0.216, 0.264, -0.27], [0.32, 1.149, 0.27], [25, 40, 27])
    .capsule([-0.121, 0.35, 0], [0.004, 0.541, 0], 0.048, 0.114, {
      ...pelt,
      boneB: b.chest,
    })
    .capsule([0.065, 0.477, 0], [0.112, 0.654, 0], 0.033, 0.04, {
      ...mantle,
      k: 0.012,
      color: 0xec8c71,
    })
    .ellipsoid([0.012, 0.606, 0], [0.113, 0.17, 0.123], { ...mantle, k: 0.055 })
    .capsule([0.046, 0.665, 0], [0.126, 0.787, 0], 0.096, 0.107, {
      ...mantle,
      boneB: b.head,
      k: 0.054,
    })
    .ellipsoid([0.143, 0.814, 0], [0.103, 0.112, 0.116], { ...head, k: 0.035 })
    .capsule([0.168, 0.791, 0], [0.233, 0.765, 0], 0.079, 0.047, {
      ...head,
      k: 0.025,
    });
  for (const s of sides) {
    const z = s * 0.073;
    sdf
      .ellipsoid([0.094, 0.563, s * 0.057], [0.048, 0.109, 0.079], {
        ...mantle,
        k: 0.03,
        color: 0xd95957,
        rotation: [0, 0, -0.43],
      })
      .capsule(
        [0.028, 0.61, 0.139 * s],
        [-0.098, 0.746, 0.201 * s],
        0.053,
        0.035,
        {
          ...mantle,
          k: 0.016,
          boneB: s > 0 ? b.arm : b.offArm,
          color: 0x9b526b,
        },
      )
      .capsule([0.032, 0.601, z], [-0.059, 0.693, 0.152 * s], 0.071, 0.066, {
        ...mantle,
        color: 0x794069,
        k: 0.025,
        boneB: s > 0 ? b.arm : b.offArm,
      })
      .capsule([0.114, 0.526, z], [0.002, 0.675, 0.135 * s], 0.034, 0.043, {
        ...mantle,
        k: 0.019,
        color: 0xef9976,
        boneB: s > 0 ? b.arm : b.offArm,
      })
      // Deep concha opens forward. A high recurved outer rim catches the light.
      .capsule([0.092, 0.86, z], [0.051, 0.96, 0.115 * s], 0.061, 0.057, {
        ...head,
        k: 0.034,
      })
      .capsule(
        [0.051, 0.96, 0.115 * s],
        [-0.016, 1.092, 0.166 * s],
        0.056,
        0.009,
        { ...head, k: 0.019 },
      )
      .ellipsoid([0.095, 0.966, 0.125 * s], [0.04, 0.12, 0.035], {
        op: sdfOp.subtract,
        k: 0.009,
        rotation: [s * 0.34, 0, 0.42],
      })
      .ellipsoid([0.094, 0.963, 0.125 * s], [0.049, 0.12, 0.041], {
        op: sdfOp.paint,
        color: 0xf15a61,
        material: mat.skin,
        k: 0.009,
        rotation: [s * 0.34, 0, 0.42],
      })
      .ellipsoid([0.206, 0.834, 0.084 * s], [0.051, 0.029, 0.047], {
        op: sdfOp.subtract,
        k: 0.009,
        rotation: [0, 0, -0.39],
      });
  }
  appendWasmMesh(r, sdf.extract());
}

const mandible = 23; // After the four train joints, shared with the caster hem.
function beast(r: Rig, a: Sculpt, wolf: boolean) {
  const { form, spike, band } = a;

  r.torso.position.y = 0;
  if (wolf) {
    r.tail.position.set(-0.35, 0.055, 0);
    r.scarf.position.set(0.31, 0.186, 0);
    for (const s of sides) {
      for (const fore of [false, true]) {
        const limb = fore
          ? s > 0
            ? b.arm
            : b.offArm
          : s > 0
            ? b.thigh
            : b.offThigh;
        const top = fore
          ? s > 0
            ? r.arm
            : r.offArm
          : s > 0
            ? r.thigh
            : r.offThigh;
        const mid = fore
          ? s > 0
            ? r.elbow
            : r.offElbow
          : s > 0
            ? r.knee
            : r.offKnee;
        const paw = fore
          ? s > 0
            ? r.hand
            : r.offHand
          : s > 0
            ? r.foot
            : r.offFoot;
        const x = fore ? 0.255 : -0.292,
          z = s * (fore ? 0.112 : 0.094);
        top.position.set(x, 0, z);
        mid.position.set(0, -0.22, 0);
        paw.position.set(0, -0.18, 0);
        if (!fore) {
          // A narrow Achilles runs behind the folded leg to the hock.
          form(
            limb,
            s > 0 ? 0x928aa8 : 0x514563,
            mat.fur,
            [
              [-0.301, 0.357, z + s * 0.021, 0.014, 0.017],
              [-0.343, 0.264, z + s * 0.026, 0.011, 0.012],
              [-0.383, 0.18, z + s * 0.022, 0.016, 0.014],
            ],
            { sides: 5, steps: 1, joints: [[0, 0.8, limb + 1]] },
          );
          spike(
            limb + 1,
            0x93859a,
            mat.fur,
            [x - 0.035, 0.227, z],
            [x - 0.081, 0.181, z],
            [x - 0.137, 0.186, z],
            0.041,
          );
        }
        band(
          limb + 1,
          fore ? gilt : iron,
          fore ? mat.brass : mat.steel,
          [x + (fore ? 0.003 : -0.041), 0.123, z],
          [x + (fore ? 0.004 : -0.066), 0.15, z],
          0.032,
          0.034,
        );
        for (const d of [-1, 0, 1]) {
          // Spread the distal pads at ground contact. The middle digit
          // projects beyond the others, with the claw leaving its top.
          const toe = z + d * 0.039,
            reach = x + (fore ? 0.128 : 0.113) - 0.028 * Math.abs(d);
          form(
            limb + 2,
            s > 0 ? 0xa29ab2 : 0x58496c,
            mat.fur,
            [
              [x + 0.02, 0.041, z + d * 0.023, 0.017, 0.019],
              [reach - 0.041, 0.037, toe - d * 0.005, 0.023, 0.036],
              [reach - 0.012, 0.027, toe, 0.019, 0.026],
              [reach, 0.02, toe, 0.014, 0.016],
            ],
            { sides: 6, steps: 1, bevel: 0.42, creaseDegrees: 37 },
          );
          spike(
            limb + 2,
            ivory,
            mat.bone,
            [reach - 0.018, 0.036, toe],
            [reach + 0.012, 0.031, toe + d * 0.003],
            [reach + 0.034, 0.004, toe + d * 0.009],
            0.016,
          );
        }
      }
      // Break the ruff across the shoulder, with a second short plane
      // over the hip that travels with the haunch on the gathered stride.
      form(
        b.chest,
        0x76708b,
        mat.fur,
        [
          [0.304, 0.652, s * 0.112, 0.029, 0.034],
          [0.206, 0.674, s * 0.154, 0.034, 0.048],
          [0.111, 0.694, s * 0.177, 0.018, 0.029],
          [0.016, 0.664, s * 0.145, 0.001, 0.001],
        ],
        { sides: 6, steps: 1, axis: [0, 0, 1] },
      );
      spike(
        b.chest,
        0x534e69,
        mat.fur,
        [0.143, 0.601, s * 0.161],
        [0.067, 0.565, s * 0.168],
        [-0.024, 0.493, s * 0.14],
        0.033,
      );
      form(
        s > 0 ? b.thigh : b.offThigh,
        s > 0 ? 0x88829f : 0x686082,
        mat.fur,
        [
          [-0.251, 0.607, s * 0.134, 0.033, 0.043],
          [-0.356, 0.576, s * 0.172, 0.049, 0.043],
          [-0.417, 0.513, s * 0.16, 0.031, 0.029],
          [-0.477, 0.452, s * 0.148, 0.001, 0.001],
        ],
        { sides: 6, steps: 1 },
      );
      spike(
        b.chest,
        0xd8caba,
        mat.fur,
        [0.324, 0.564, s * 0.055],
        [0.352, 0.502, s * 0.074],
        [0.319, 0.398, s * 0.077],
        0.046,
      );
      for (let i = 0; i < 5; i++) {
        const x = 0.426 - i * 0.062,
          h = [0.701, 0.726, 0.741, 0.707, 0.684][i];
        spike(
          b.chest,
          i % 2 ? 0x838194 : 0x625971,
          mat.fur,
          [x, h, 0.058 * s],
          [x - 0.105, h + 0.068, 0.088 * s],
          [
            x - (i === 1 ? 0.283 : 0.195),
            h + [0.079, 0.145, 0.098, 0.069, 0.023][i],
            0.115 * s,
          ],
          0.059 - i * 0.005,
        );
      }
      spike(
        b.chest,
        ember,
        mat.emissive,
        [0.418, 0.602, 0.09 * s],
        [0.328, 0.552, 0.14 * s],
        [0.168, 0.58, 0.16 * s],
        0.021,
      );
    }
  } else {
    form(
      b.hips,
      ember,
      mat.emissive,
      [
        [0.042, 0.401, 0, 0.002, 0.002],
        [0.117, 0.483, 0, 0.033, 0.021],
        [0.155, 0.554, 0, 0.018, 0.019],
        [0.136, 0.665, 0, 0.004, 0.005],
      ],
      { joints: [[0.14, 0.96, b.chest]], sides: 6 },
    );
    for (const s of sides) {
      const leg = s > 0 ? b.thigh : b.offThigh;
      form(
        b.hips,
        0xe89e79,
        mat.horn,
        [
          [0.104, 0.466, 0.018 * s, 0.011, 0.012],
          [0.133, 0.528, 0.076 * s, 0.02, 0.023],
          [0.085, 0.59, 0.128 * s, 0.013, 0.018],
          [0.036, 0.643, 0.157 * s, 0.002, 0.002],
        ],
        { joints: [[0.05, 0.59, b.chest]], sides: 6 },
      );
      form(
        leg,
        0x693850,
        mat.skin,
        [
          [0, 0.47, 0.05 * s, 0.055, 0.053],
          [-0.057, 0.354, 0.097 * s, 0.045, 0.051],
          [0.006, 0.29, 0.119 * s, 0.026, 0.032],
          [0.023, 0.253, 0.122 * s, 0.03, 0.037],
          [-0.044, 0.178, 0.112 * s, 0.018, 0.023],
          [-0.016, 0.115, 0.103 * s, 0.025, 0.021],
        ],
        { joints: [[0.41, 0.72, leg + 1]], sides: 8, bevel: 0.21 },
      );
      form(
        leg + 1,
        0xc45751,
        mat.skin,
        [
          [-0.028, 0.139, 0.108 * s, 0.017, 0.018],
          [-0.012, 0.114, 0.103 * s, 0.032, 0.027],
          [0.019, 0.083, 0.105 * s, 0.044, 0.018],
          [0.042, 0.084, 0.109 * s, 0.032, 0.012],
        ],
        { sides: 7, steps: 1, bevel: 0.36 },
      );
      // Recurved talons fan out opposite a short grasping hind toe.
      for (const d of [-1, 0, 1]) {
        const v = 0.103 * s;
        form(
          leg + 1,
          ivory,
          mat.bone,
          [
            [0.008, 0.091, v + d * 0.023, 0.014, 0.016],
            [0.038, 0.066, v + d * 0.041, 0.016, 0.014],
            [0.082 - 0.017 * Math.abs(d), 0.095, v + d * 0.052, 0.011, 0.01],
            [0.069, 0.166 - Math.abs(d) * 0.035, v + d * 0.058, 0.001, 0.001],
          ],
          { sides: 6, steps: 1 },
        );
      }
      spike(
        leg + 1,
        ivory,
        mat.bone,
        [-0.016, 0.123, 0.103 * s],
        [-0.059, 0.107, 0.108 * s],
        [-0.081, 0.066, 0.118 * s],
        0.017,
      );
    }
    wings(r, a, false);
  }
  const x = wolf ? 0.472 : 0.142,
    y = wolf ? 0.614 : 0.788,
    snout = wolf ? 0.224 : 0.107;
  r.head.position.set(x, y - 0.47, 0);
  if (!wolf) {
    // Pale V-shaped brow and hooked nose above a dark, recessed muzzle.
    form(
      b.head,
      0xefad81,
      mat.bone,
      [
        [x + 0.105, y - 0.011, 0, 0.019, 0.016],
        [x + 0.089, y + 0.063, 0, 0.045, 0.03],
        [x + 0.039, y + 0.119, 0, 0.041, 0.023],
        [x - 0.008, y + 0.158, 0, 0.003, 0.005],
      ],
      { sides: 7, bevel: 0.53 },
    );
    for (const s of sides) {
      spike(
        b.head,
        0xffc454,
        mat.emissive,
        [x + 0.092, y + 0.034, s * 0.036],
        [x + 0.071, y + 0.05, s * 0.064],
        [x + 0.014, y + 0.077, s * 0.102],
        0.025,
      );
      form(
        b.head,
        ivory,
        mat.horn,
        [
          [x + 0.052, y + 0.075, s * 0.042, 0.043, 0.036],
          [x + 0.034, y + 0.126, s * 0.073, 0.034, 0.032],
          [x + 0.043, y + 0.199, s * 0.108, 0.02, 0.018],
          [x + 0.125, y + 0.259, s * 0.126, 0.001, 0.001],
        ],
        { sides: 7, steps: 1, bevel: 0.33, creaseDegrees: 28 },
      );
    }
  }
  r.tip.position.set(0, 0, 0);
  const nose = x + snout,
    scale = wolf ? 1 : 0.74;
  form(
    b.head,
    0x261c31,
    mat.leather,
    [
      [nose - 0.033, y - 0.018, 0, 0.033 * scale, 0.029 * scale],
      [nose - 0.007, y - 0.012, 0, 0.05 * scale, 0.037 * scale],
      [nose + 0.016, y - 0.008, 0, 0.045 * scale, 0.032 * scale],
      [nose + 0.032, y - 0.014, 0, 0.022 * scale, 0.017 * scale],
    ],
    { sides: 8, steps: 1, bevel: 0.29 },
  );
  // The jaw hinge carries the dark gum line, lower canines and chin.
  form(
    mandible,
    wolf ? 0x401127 : blood,
    mat.skin,
    [
      [x, y - 0.039, 0, 0.066, 0.053],
      [x + 0.071, y - 0.079, 0, 0.064, 0.039],
      [x + snout * 0.91, y - (wolf ? 0.114 : 0.093), 0, 0.033, 0.017],
    ],
    { sides: 8, steps: 1 },
  );
  if (wolf) {
    form(
      mandible,
      0xd9c7bb,
      mat.fur,
      [
        [0.451, 0.575, 0, 0.049, 0.019],
        [0.536, 0.501, 0, 0.063, 0.031],
        [0.628, 0.478, 0, 0.044, 0.021],
        [0.677, 0.493, 0, 0.028, 0.013],
      ],
      { sides: 7, steps: 1, bevel: 0.28 },
    );
    form(
      mandible,
      0xed4851,
      mat.skin,
      [
        [0.485, 0.564, 0, 0.019, 0.015],
        [0.558, 0.551, 0, 0.043, 0.018],
        [0.639, 0.518, 0, 0.024, 0.008],
      ],
      { sides: 6, steps: 1 },
    );
  }
  for (const s of sides) {
    const z = 0.074 * s;
    // A hard brow over a light cheek wedge separates the face from the wing.
    spike(
      b.head,
      wolf ? 0xb4adb1 : 0xf09881,
      mat.fur,
      [x + 0.054, y + 0.051, z * 0.86],
      [x - 0.024, y + 0.077, z * 1.26],
      [x - 0.118, y + 0.113, z * 1.73],
      0.027,
    );
    spike(
      b.head,
      wolf ? 0xd1c7bf : ivory,
      mat.fur,
      [x + 0.038, y - 0.014, z * 0.95],
      [x - 0.031, y - 0.038, z * 1.29],
      [x - 0.155, y - 0.092, z * 1.57],
      0.043,
    );
    if (wolf) {
      // Curl the lip up over the canine. Keep the gum attached to the
      // skull while the opposing tooth travels with the mandible.
      form(
        b.head,
        0x491c33,
        mat.skin,
        [
          [0.512, 0.567, 0.059 * s, 0.012, 0.011],
          [0.574, 0.565, 0.057 * s, 0.011, 0.009],
          [0.645, 0.586, 0.047 * s, 0.009, 0.012],
          [0.686, 0.567, 0.032 * s, 0.006, 0.005],
        ],
        { sides: 5, steps: 1 },
      );
      spike(
        b.head,
        soot,
        mat.fur,
        [0.563, 0.626, s * 0.065],
        [0.51, 0.65, s * 0.083],
        [0.413, 0.69, s * 0.113],
        0.026,
      );
      spike(
        b.head,
        ivory,
        mat.fur,
        [0.503, 0.602, s * 0.078],
        [0.409, 0.561, s * 0.143],
        [0.298, 0.501, s * 0.193],
        0.045,
      );
      spike(
        b.head,
        0x36384e,
        mat.fur,
        [x - 0.035, y + 0.068, z],
        [x - 0.077, y + 0.151, z * 1.37],
        [x - 0.119, y + 0.218, z * 1.82],
        0.055,
      );
      spike(
        b.head,
        0xd16272,
        mat.skin,
        [x - 0.003, y + 0.074, z],
        [x - 0.051, y + 0.146, z * 1.35],
        [x - 0.102, y + 0.206, z * 1.73],
        0.023,
      );
    }
    spike(
      b.head,
      ember,
      mat.emissive,
      [x + 0.084, y + 0.018, z * 1.04],
      [x + 0.046, y + 0.04, z * 1.32],
      [x - 0.015, y + 0.062, z * 1.5],
      0.018,
    );
    for (const f of wolf ? [0.4, 0.56, 0.81] : [0.54, 0.82]) {
      const v = x + snout * f;
      spike(
        b.head,
        ivory,
        mat.bone,
        [v, y - 0.023, 0.044 * s],
        [v + 0.003, y - (f < 0.6 ? 0.055 : 0.067), 0.049 * s],
        [v - 0.016, y - (f < 0.6 ? 0.077 : 0.116), 0.043 * s],
        f < 0.6 ? 0.014 : 0.02,
      );
    }
    spike(
      mandible,
      ivory,
      mat.bone,
      [x + snout * 0.72, y - 0.108, 0.04 * s],
      [x + snout * 0.78, y - 0.089, 0.046 * s],
      [x + snout * 0.81, y - 0.057, 0.048 * s],
      0.012,
    );
  }
}

const proportions: Record<number, [number, number, number, number, number]> = {
  1: [0.043, 0.074, 0.148, 0.079, 0.031],
  4: [0.147, 0.206, 0.287, 0.158, 0.097],
  5: [0.084, 0.11, 0.147, 0.083, 0.046],
  7: [0.049, 0.076, 0.116, 0.061, 0.036],
  8: [0.096, 0.152, 0.195, 0.127, 0.072],
  9: [0.039, 0.071, 0.098, 0.058, 0.031],
};
const palette: Record<number, [number, number, number]> = {
  1: [0xef354a, 0x211939, 0xffec9e],
  4: [0xcc5334, 0x292039, gilt],
  5: [0x49b4b0, 0x11263c, jade],
  7: [0x71458b, 0x191432, 0xffcd78],
  8: [0x298699, 0x121c36, 0x6bfcff],
  9: [0xb43a91, 0x221539, 0xffadef],
};
// The ogre carries his weight over the belly. The imp's spine hooks back
// above a pinched waist. Leave daylight under both armpits in the bind pose
// so independent arm rotations can't pull a web of skin out of the flank.
function demonSkin(engine: RigEngine, r: Rig, kind: number) {
  const heavy = kind === 4;
  const [coat, shade] = palette[kind];
  const skin = { color: coat, material: mat.skin, boneA: b.chest };
  const face = { ...skin, boneA: b.head };
  const cut = { op: sdfOp.subtract, k: 0.006 };
  const sdf = heavy
    ? engine.sdf
        .begin([-0.23, 0.34, -0.424], [0.301, 1.064, 0.424], [20, 26, 31])
        .ellipsoid([0.042, 0.607, 0], [0.159, 0.146, 0.162], {
          ...skin,
          boneA: b.hips,
          boneB: b.lumbar,
        })
        .ellipsoid([-0.034, 0.747, 0], [0.164, 0.169, 0.207], {
          ...skin,
          k: 0.053,
        })
        .capsule([-0.049, 0.791, 0], [0.073, 0.877, 0], 0.129, 0.086, {
          ...skin,
          boneB: b.neck,
          k: 0.061,
        })
        .ellipsoid([0.089, 0.915, 0], [0.099, 0.102, 0.093], {
          ...face,
          k: 0.04,
        })
        .box([0.147, 0.864, 0], [0.073, 0.048, 0.083], 0.036, {
          ...face,
          k: 0.033,
        })
        .ellipsoid([0.19, 0.883, 0], [0.059, 0.012, 0.095], cut)
    : engine.sdf
        .begin([-0.176, 0.375, -0.224], [0.21, 1.04, 0.224], [20, 34, 24])
        .ellipsoid([0.003, 0.542, 0], [0.058, 0.055, 0.083], {
          ...skin,
          boneA: b.hips,
        })
        .capsule([0, 0.54, 0], [-0.047, 0.733, 0], 0.038, 0.056, {
          ...skin,
          boneA: b.hips,
          boneB: b.chest,
          k: 0.018,
        })
        .ellipsoid([-0.028, 0.746, 0], [0.091, 0.127, 0.093], {
          ...skin,
          k: 0.038,
          rotation: [0, 0, -0.31],
        })
        .capsule([-0.043, 0.798, 0], [0.034, 0.882, 0], 0.071, 0.046, {
          ...skin,
          k: 0.032,
          boneB: b.neck,
        })
        .ellipsoid([0.045, 0.916, 0], [0.077, 0.092, 0.078], {
          ...face,
          k: 0.033,
        })
        .capsule([0.081, 0.892, 0], [0.127, 0.85, 0], 0.056, 0.029, {
          ...face,
          k: 0.018,
        })
        .ellipsoid([0.143, 0.882, 0], [0.042, 0.012, 0.071], {
          ...cut,
          rotation: [0, 0, -0.26],
        });
  for (const s of sides) {
    const arm = s > 0 ? b.arm : b.offArm,
      z = s * proportions[kind][2];
    const upper = { ...skin, boneA: arm },
      lower = { ...skin, boneA: arm + 1 };
    if (heavy) {
      sdf
        .capsule([-0.034, 0.835, s * 0.065], [0, 0.773, z], 0.096, 0.084, {
          ...skin,
          k: 0.052,
        })
        .ellipsoid([0.123, 0.756, s * 0.101], [0.082, 0.064, 0.105], {
          ...skin,
          color: 0xe76e40,
          k: 0.018,
          rotation: [-s * 0.24, 0, 0],
        })
        .capsule(
          [0.126, 0.793, 0.11 * s],
          [0.065, 0.816, 0.226 * s],
          0.043,
          0.027,
          { ...skin, k: 0.017 },
        )
        // The collar bone slopes out from the notch above the sternum.
        .capsule(
          [0.126, 0.815, 0.026 * s],
          [0.064, 0.844, 0.19 * s],
          0.021,
          0.029,
          { ...skin, k: 0.015, color: 0xfc9253 },
        )
        .ellipsoid([-0.022, 0.781, z], [0.111, 0.121, 0.1], {
          ...upper,
          k: 0.022,
          rotation: [s * 0.28, 0, -0.31],
        })
        .capsule(
          [0.046, 0.804, z],
          [0.042, 0.701, z + 0.028 * s],
          0.068,
          0.046,
          {
            ...upper,
            k: 0.018,
            color: 0xde6136,
          },
        )
        .capsule([-0.022, 0.729, z], [-0.018, 0.612, z], 0.085, 0.055, {
          ...upper,
          k: 0.033,
        })
        .ellipsoid([0.043, 0.692, z], [0.065, 0.094, 0.077], {
          ...upper,
          k: 0.022,
          rotation: [0, 0, 0.23],
        })
        .capsule([-0.052, 0.632, z], [-0.047, 0.596, z], 0.042, 0.053, {
          ...upper,
          boneB: arm + 1,
          k: 0.03,
        })
        .capsule([0.012, 0.558, z], [0, 0.456, z], 0.075, 0.043, {
          ...lower,
          k: 0.037,
        })
        .capsule(
          [0.039, 0.594, z + 0.029 * s],
          [0.026, 0.497, z + 0.026 * s],
          0.038,
          0.019,
          { ...lower, k: 0.02, color: 0xe37040 },
        )
        .capsule([0, 0.475, z], [0, 0.436, z], 0.039, 0.046, {
          ...lower,
          boneB: arm + 2,
          k: 0.023,
        })
        .ellipsoid([0.178, 0.93, s * 0.061], [0.047, 0.028, 0.042], {
          ...cut,
          rotation: [0, 0, -0.38],
        });
    } else {
      sdf
        .capsule([-0.024, 0.782, 0.054 * s], [0, 0.775, z], 0.059, 0.041, {
          ...skin,
          k: 0.032,
        })
        .ellipsoid([0.043, 0.744, s * 0.043], [0.039, 0.041, 0.047], {
          ...skin,
          k: 0.014,
        })
        .ellipsoid([0.002, 0.766, z], [0.065, 0.079, 0.059], {
          ...upper,
          k: 0.023,
        })
        .capsule([0, 0.738, z], [-0.016, 0.612, z], 0.046, 0.033, {
          ...upper,
          k: 0.02,
        })
        .ellipsoid([0.022, 0.687, z], [0.032, 0.057, 0.039], {
          ...upper,
          k: 0.013,
          color: 0xff5751,
          rotation: [0, 0, -0.25],
        })
        .capsule([-0.027, 0.622, z], [-0.019, 0.581, z], 0.026, 0.033, {
          ...upper,
          k: 0.015,
          boneB: arm + 1,
        })
        .capsule([0, 0.564, z], [0, 0.458, z], 0.052, 0.026, {
          ...lower,
          k: 0.016,
        })
        .capsule(
          [0.024, 0.593, z + 0.015 * s],
          [0.02, 0.498, z + 0.012 * s],
          0.027,
          0.013,
          { ...lower, k: 0.009, color: 0xff604f },
        )
        .capsule([0, 0.467, z], [0, 0.428, z], 0.018, 0.026, {
          ...lower,
          boneB: arm + 2,
          k: 0.012,
        })
        .ellipsoid([0.114, 0.924, s * 0.046], [0.04, 0.023, 0.033], {
          ...cut,
          rotation: [0, 0, -0.49],
        })
        .capsule(
          [0.019, 0.966, s * 0.049],
          [-0.021, 0.991, s * 0.077],
          0.037,
          0.026,
          { ...face, k: 0.014, color: ivory, material: mat.horn },
        );
    }
    if (heavy) {
      sdf.capsule([0, 0.677, 0.206 * s], [0, 0.55, 0.176 * s], 0.022, 0.032, {
        ...cut,
        k: 0.015,
      });
    } else {
      sdf.capsule([0, 0.719, 0.096 * s], [0, 0.627, 0.086 * s], 0.016, 0.02, {
        ...cut,
        k: 0.01,
      });
    }
    // Skim the outer edge of the deltoid. A deep vertical cut tunnels
    // through the upper arm on the coarse road mesh.
    const k = heavy ? 2.1 : 1;
    sdf
      .ellipsoid(
        [0.044 * k, 0.733, z + s * 0.044 * k],
        [0.009 * k, 0.036 * k, 0.013 * k],
        { ...cut, rotation: [0, 0, -0.64] },
      )
      .ellipsoid(
        [0.088 * k, 0.699, 0.044 * k * s],
        [0.016 * k, 0.007 * k, 0.034 * k],
        { ...cut, rotation: [0, 0, 0.26] },
      );
  }
  if (heavy) {
    sdf
      .capsule([0.199, 0.774, 0], [0.19, 0.714, 0], 0.019, 0.026, {
        ...cut,
        k: 0.011,
      })
      .capsule([0.194, 0.694, -0.115], [0.194, 0.694, 0.115], 0.024, 0.024, {
        ...cut,
        k: 0.009,
      });
    for (const s of sides) {
      sdf
        .capsule(
          [0.129, 0.832, 0.198 * s],
          [0.102, 0.736, 0.224 * s],
          0.032,
          0.023,
          { ...cut, k: 0.014 },
        )
        .capsule(
          [0.125, 0.714, 0.108 * s],
          [0.101, 0.595, 0.112 * s],
          0.039,
          0.037,
          { ...skin, boneB: b.lumbar, k: 0.029, color: 0xc54c32 },
        );
    }
  }
  sdf.ellipsoid(
    heavy ? [0.212, 0.88, 0] : [0.137, 0.879, 0],
    heavy ? [0.05, 0.021, 0.094] : [0.043, 0.018, 0.063],
    { op: sdfOp.paint, color: shade, material: mat.skin, k: 0.005 },
  );
  const body = sdf.extract();
  // A CSG seam can change brush ownership within a single cell. Blend
  // across the shoulder socket instead, keeping the clavicle on the rib
  // cage as the upper arm turns through the overhead swing.
  const pos = body.getAttribute("position"),
    joints = body.getAttribute("skinIndex"),
    weights = body.getAttribute("skinWeight");
  const smooth = (x: number) => {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      z = pos.getZ(i),
      lateral = Math.abs(z) / proportions[kind][2];
    // Carry the mass of the belly from the belt to the sternum across
    // a broad interval. A hard boundary here shears during a body twist.
    if (lateral < 0.65 && y < 0.735) {
      const waist = smooth((y - 0.525) / 0.117);
      const ribs = smooth((y - 0.594) / 0.141);
      joints.setXYZW(i, b.hips, b.lumbar, b.chest, 0);
      weights.setXYZW(i, 1 - waist, waist * (1 - ribs), waist * ribs, 0);
      continue;
    }
    if (lateral < 0.56 || y < 0.48 || y > 0.91) continue;
    // Preserve the hip/lumbar blend inside the armpit and the jaw above it.
    const owner = joints.getX(i);
    if (owner === b.hips || owner === b.lumbar || owner === b.head) continue;
    const arm = z > 0 ? b.arm : b.offArm;
    const shoulder = smooth((lateral - 0.62) / 0.56);
    const flex = smooth((0.655 - y) / 0.11);
    const wrist = smooth((0.5 - y) / 0.06);
    const armWeight =
      shoulder +
      (1 - shoulder) *
        smooth((0.756 - y) / 0.078) *
        smooth((lateral - 0.65) / 0.14);
    if (armWeight === 1) {
      if (flex === 1) {
        joints.setXYZW(i, arm + 1, arm + 2, 0, 0);
        weights.setXYZW(i, 1 - wrist, wrist, 0, 0);
      } else {
        joints.setXYZW(i, arm, arm + 1, 0, 0);
        weights.setXYZW(i, 1 - flex, flex, 0, 0);
      }
    } else {
      joints.setXYZW(i, b.chest, arm, arm + 1, arm + 2);
      weights.setXYZW(
        i,
        1 - armWeight,
        armWeight * (1 - flex),
        armWeight * (flex - wrist),
        armWeight * wrist,
      );
    }
  }
  appendWasmMesh(r, body);
}

// Separate fields allow the knees to gather independently without welding
// the inner thighs. The ankle ends inside the split-toe sock.
function demonLegs(engine: RigEngine, r: Rig, heavy: boolean) {
  const w = heavy ? 1.48 : 1;
  for (const s of sides) {
    const thigh = s > 0 ? b.thigh : b.offThigh;
    const z = s * (heavy ? 0.081 : 0.056);
    const cloth = {
      material: mat.cloth,
      color: heavy ? 0x392749 : 0x242147,
      boneA: thigh,
    };
    const shin = {
      ...cloth,
      boneA: thigh + 1,
      color: heavy ? 0x453356 : 0x373459,
    };
    const at = (x: number, y: number, side = 0): Vec3 => [
      x * w,
      y,
      z + side * w * s,
    ];
    const leg = engine.sdf.begin(
      [-0.112 * w, -0.036, z - 0.092 * w],
      [0.13 * w, 0.64, z + 0.092 * w],
      heavy ? [10, 20, 8] : [11, 25, 9],
    );
    // Quadriceps swell above the kneecap. Cut back the popliteal hollow
    // so the gastrocnemius has space behind the folded knee.
    leg
      .capsule(at(0, 0.494), at(0.016, 0.326), 0.06 * w, 0.043 * w, cloth)
      .ellipsoid(at(0.032, 0.407, 0.012), [0.051 * w, 0.112, 0.049 * w], {
        ...cloth,
        k: 0.027,
        rotation: [0, 0, -0.1],
      })
      .capsule(at(0.012, 0.323), at(0.002, 0.241), 0.044 * w, 0.035 * w, {
        ...cloth,
        boneB: thigh + 1,
        k: 0.024,
      })
      .ellipsoid(at(0.043, 0.282), [0.029 * w, 0.047 * w, 0.039 * w], {
        ...cloth,
        boneA: thigh + 1,
        boneB: thigh,
        k: 0.012,
        color: heavy ? 0x775076 : 0x514465,
      })
      .capsule(at(0.006, 0.238), at(-0.006, 0.063), 0.04 * w, 0.026 * w, {
        ...shin,
        k: 0.019,
      })
      .ellipsoid(at(-0.019, 0.199, 0.006), [0.041 * w, 0.076, 0.041 * w], {
        ...shin,
        k: 0.02,
        rotation: [0, 0, 0.16],
      })
      .capsule(at(-0.005, 0.091), at(0, 0.049), 0.027 * w, 0.029 * w, {
        ...shin,
        boneB: thigh + 2,
        k: 0.014,
      });
    const geometry = leg.extract();
    const pos = geometry.getAttribute("position");
    const joints = geometry.getAttribute("skinIndex"),
      weights = geometry.getAttribute("skinWeight");
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < 0.17 || y > 0.375) continue;
      // Shift the bend down on the front plane of the patella.
      const t = Math.min(
        1,
        Math.max(0, (0.332 + 0.13 * pos.getX(i) - y) / 0.104),
      );
      const flex = t * t * (3 - 2 * t);
      joints.setXYZW(i, thigh, thigh + 1, 0, 0);
      weights.setXYZW(i, 1 - flex, flex, 0, 0);
    }
    appendWasmMesh(r, geometry);
  }
}

function tabi(heavy: boolean, leg: number, z: number, { form }: Sculpt) {
  const w = heavy ? 1.48 : 1;
  const foot = leg + 2,
    inside = -Math.sign(z);
  // Bias-cut puttees narrow over the Achilles. The crossing ends of
  // each wrap follow the calf instead of floating outside a rigid cuff.
  for (const i of [0, 1, 2]) {
    const y = 0.092 + i * 0.035,
      radius = (0.033 + 0.007 * i) * w;
    const dx = (i % 2 ? -0.002 : 0.002) * w;
    const x = -0.006 * w * (1 + i * 0.4);
    form(
      leg + 1,
      i === 2 ? 0xc38c5d : 0x887180,
      mat.cloth,
      [
        [x - dx, y - 0.013, z, radius, radius * 1.06],
        [x + dx, y + 0.013, z, radius * 1.1, radius * 1.18],
      ],
      { sides: 9, steps: 1, creaseDegrees: 55 },
    );
  }
  form(
    foot,
    0x30243a,
    mat.leather,
    [
      [-0.046 * w, 0.027, z, 0.018 * w, 0.015],
      [-0.031 * w, 0.035, z, 0.037 * w, 0.033],
      [0, 0.043, z, 0.041 * w, 0.041],
      [0.034 * w, 0.034, z, 0.038 * w, 0.029],
      [0.067 * w, 0.025, z, 0.045 * w, 0.024],
      [0.082 * w, 0.023, z, 0.039 * w, 0.019],
    ],
    { sides: 9, steps: 1, creaseDegrees: 54 },
  );
  // The wider outer pocket and longer big toe share the ball.
  for (const big of [true, false]) {
    const side = inside * (big ? 0.027 : -0.015) * w,
      width = (big ? 0.016 : 0.029) * w;
    const end = (big ? 0.115 : 0.108) * w;
    form(
      foot,
      0x45364a,
      mat.cloth,
      [
        [0.054 * w, 0.025, z + side * 0.8, width * 0.86, 0.019],
        [0.083 * w, 0.025, z + side, width, 0.024],
        [end, 0.023, z + side * 1.07, width * 0.85, 0.019],
        [end + 0.008, 0.025, z + side, width * 0.49, 0.011],
      ],
      { sides: 8, steps: 1, creaseDegrees: 56 },
    );
  }
}

// Two panels hang over the outside of the thighs. The hip gathering
// stays pinned while the lower folds swing with the raised leg.
function warCloth(heavy: boolean, { mesh, form }: Sculpt) {
  const w = heavy ? 1.8 : 1;
  form(
    b.hips,
    heavy ? 0x782437 : 0x171736,
    mat.cloth,
    [
      [0.008 * w, 0.484, 0, 0.087 * w, 0.079 * w],
      [0.009 * w, 0.508, 0, 0.103 * w, 0.091 * w],
      [0.012 * w, 0.528, 0, 0.097 * w, 0.093 * w],
      [0.013 * w, 0.547, 0, 0.104 * w, 0.098 * w],
      [0.012 * w, 0.571, 0, 0.096 * w, 0.096 * w],
      [0.009 * w, 0.588, 0, 0.093 * w, 0.094 * w],
    ],
    { sides: 12, steps: 1, creaseDegrees: 48 },
  );
  for (const s of sides) {
    mesh.addRibbon({
      bone: b.hips,
      joints: [[0.1, 0.91, s > 0 ? b.thigh : b.offThigh]],
      color: heavy ? 0xe98d2b : 0x3a3158,
      material: mat.cloth,
      axis: [s, 0, 0],
      sides: 9,
      steps: 1,
      pleats: 2,
      amplitude: 0.01 * w,
      thickness: 0.004 * w,
      sections: [
        [0.009 * w, 0.54, 0.077 * w * s, 0.065 * w, 0.017 * w, 0],
        [0.001 * w, 0.487, 0.101 * w * s, 0.079 * w, 0.015 * w, 0.31],
        [-0.011 * w, 0.44, 0.107 * w * s, 0.086 * w, 0.022 * w, 0.56],
        [
          -0.025 * w,
          heavy ? 0.36 : 0.395,
          0.111 * w * s,
          0.078 * w,
          0.018 * w,
          1.25,
        ],
        [
          -0.046 * w,
          heavy ? 0.327 : 0.357,
          0.109 * w * s,
          0.061 * w,
          0.011 * w,
          1.67,
        ],
      ],
    });
  }
  mesh.addRibbon({
    bone: b.hips,
    color: heavy ? 0xffbb4b : 0xb12944,
    material: mat.cloth,
    axis: [0, 0, -1],
    sides: 10,
    steps: 1,
    pleats: 3,
    amplitude: 0.008 * w,
    thickness: 0.004 * w,
    sections: [
      [0.101 * w, 0.537, 0, 0.042 * w, 0.009 * w],
      [0.11 * w, 0.469, 0, 0.056 * w, 0.012 * w, 0.36],
      [0.112 * w, 0.391, 0.009 * w, 0.062 * w, 0.018 * w, 0.73],
      [0.123 * w, heavy ? 0.301 : 0.358, 0.013 * w, 0.053 * w, 0.012 * w, 1.29],
      [0.114 * w, heavy ? 0.284 : 0.339, 0.018 * w, 0.041 * w, 0.008 * w, 1.63],
    ],
  });
}

function demonFace(heavy: boolean, { form, spike }: Sculpt) {
  const x = heavy ? 0.093 : 0.041,
    k = heavy ? 1.31 : 1;
  for (const s of sides) {
    const at = (dx: number, y: number, z: number): Vec3 => [
      x + dx * k,
      y,
      z * s * k,
    ];
    // Turn the brow down into the nose, exposing the luminous inner slit.
    spike(
      b.head,
      0xffc632,
      mat.emissive,
      at(0.081, 0.914, 0.017),
      at(0.069, 0.927, 0.05),
      at(0.019, 0.945, 0.079),
      0.019 * k,
    );
    spike(
      b.head,
      heavy ? soot : ivory,
      heavy ? mat.horn : mat.bone,
      at(0.078, 0.935, 0.009),
      at(0.051, 0.967, 0.045),
      at(-0.031, 0.982, 0.086),
      0.017 * k,
    );
    spike(
      b.head,
      heavy ? 0xb83b27 : ivory,
      heavy ? mat.skin : mat.bone,
      at(0.075, 0.896, 0.019),
      at(0.046, 0.901, 0.061),
      at(-0.006, 0.92, 0.085),
      0.017 * k,
    );
    spike(
      b.head,
      heavy ? 0xad3723 : 0x99223d,
      mat.skin,
      at(-0.019, 0.913, 0.053),
      at(-0.067, 0.921, 0.095),
      at(-0.154, 0.976, 0.122),
      0.028 * k,
    );
    form(
      b.head,
      ivory,
      mat.horn,
      heavy
        ? [
            [0.081, 0.955, 0.056 * s, 0.042, 0.048],
            [0.065, 1.019, 0.098 * s, 0.034, 0.032],
            [0.104, 1.089, 0.136 * s, 0.021, 0.023],
            [0.19, 1.123, 0.147 * s, 0.001, 0.001],
          ]
        : [
            [0.016, 0.967, 0.055 * s, 0.033, 0.032],
            [-0.034, 1.004, 0.08 * s, 0.027, 0.026],
            [-0.125, 1.038, 0.114 * s, 0.021, 0.023],
            [-0.19, s > 0 ? 1.138 : 1.073, 0.144 * s, 0.001, 0.001],
          ],
      { sides: 7, steps: 2 },
    );
    form(
      b.head,
      ivory,
      mat.bone,
      [
        [...at(0.072, 0.846, 0.041), 0.014 * k, 0.015 * k],
        [...at(0.099, 0.873, 0.05), 0.013 * k, 0.012 * k],
        [...at(0.108, 0.91, 0.054), 0.007 * k, 0.009 * k],
        [...at(0.096, heavy ? 0.932 : 0.902, 0.05), 0.001, 0.001],
      ],
      { sides: 6, steps: 1 },
    );
    if (heavy)
      spike(
        b.head,
        ember,
        mat.emissive,
        at(-0.043, 0.961, 0.025),
        at(-0.095, 1.02, 0.039),
        at(-0.176, 1.055, 0.042),
        0.043,
      );
  }
  spike(
    b.head,
    heavy ? 0x802334 : ivory,
    heavy ? mat.skin : mat.bone,
    [x + 0.064 * k, 0.951, 0],
    [x + 0.087 * k, 0.913, 0],
    [x + 0.108 * k, 0.89, 0],
    0.025 * k,
  );
}

function body(kind: number, r: Rig, a: Sculpt) {
  const { mesh, form, spike, band } = a;
  const [coat, shade, fire] = palette[kind];
  const ogre = kind === 4,
    imp = kind === 1,
    knight = kind === 8,
    caster = kind === 5 || kind === 9;
  const scale = ogre ? 1.58 : imp ? 0.8 : knight ? 1.28 : kind === 7 ? 0.89 : 1;
  const sternum = knight ? 0.022 : 0.008;
  // Half-widths and depth are authored independently of the limb scale.
  // Keep the weapon and shoulder sockets on the same lateral plane.
  const [waist, ribs, width, depth, neck] = proportions[kind];
  const skin = knight ? mat.lacquer : mat.cloth;
  r.arm.position.z = width;
  r.offArm.position.z = -width;
  if (imp) {
    // Continue the pennant around the throat. Its deep blue underside
    // keeps the jaw legible against the red chest in a low running pose.
    form(
      b.chest,
      0x182045,
      mat.cloth,
      [
        [-0.024, 0.775, 0, 0.097, 0.102],
        [-0.018, 0.803, 0, 0.124, 0.111],
        [-0.004, 0.833, 0, 0.105, 0.093],
        [0.018, 0.851, 0, 0.067, 0.061],
      ],
      { sides: 10, steps: 1, joints: [[0.4, 1, b.neck]] },
    );
    band(
      b.chest,
      0xa1e6ec,
      mat.cloth,
      [-0.018, 0.801, 0],
      [-0.009, 0.816, 0],
      0.126,
      0.113,
    );
  }
  if (ogre || imp) warCloth(ogre, a);
  else
    form(
      b.hips,
      coat,
      skin,
      [
        [0, 0.484, 0, 0.063 * scale, 0.048 * scale],
        [0, 0.526, 0, 0.088 * scale, 0.062 * scale],
        [0, 0.583, 0, waist, 0.82 * waist],
        [-0.007, 0.633, 0, waist * 1.07, depth * 0.76],
        [sternum * 0.29, 0.695, 0, ribs, depth * 0.94],
        [sternum, 0.752, 0, width * 0.96, depth],
        [sternum * 0.51, 0.783, 0, width * 1.04, depth * 0.84],
        [-0.008, 0.817, 0, width * (knight ? 0.9 : 0.72), depth * 0.68],
        [0.008, 0.853, 0, neck, neck * 0.9],
        [0.014, 0.884, 0, neck * 0.82, neck * 0.81],
      ],
      {
        sides: 12,
        steps: 2,
        bevel: knight ? 0.53 : 0.22,
        creaseDegrees: knight ? 18 : 29,
        joints: [
          [0.06, 0.32, b.lumbar],
          [0.34, 0.56, b.chest],
          [0.74, 0.95, b.neck],
        ],
      },
    );
  if (!imp && !ogre)
    band(
      b.hips,
      knight ? blood : shade,
      mat.cloth,
      [0, 0.534, 0],
      [0, 0.582, 0],
      ogre ? 0.18 : 0.09 * scale,
      ogre ? 0.17 : 0.066 * scale,
    );
  band(
    b.hips,
    gilt,
    mat.brass,
    [ogre ? 0.022 : imp ? 0.012 : 0, 0.55, 0],
    [ogre ? 0.022 : imp ? 0.012 : 0, 0.559, 0],
    ogre ? 0.19 : imp ? 0.106 : 0.092 * scale,
    ogre ? 0.181 : imp ? 0.101 : 0.068 * scale,
  );
  if (knight) {
    // Forward keel and broad upper plane read behind the raised shield.
    mesh.addShell({
      bone: b.chest,
      color: 0x297789,
      material: mat.lacquer,
      arc: 3.53,
      sides: 10,
      steps: 2,
      bevel: 0.56,
      thickness: 0.012,
      sections: [
        [0.023, 0.595, 0, 0.079, 0.078],
        [0.009, 0.685, 0, 0.157, 0.153],
        [0.013, 0.766, 0, 0.197, 0.144],
        [0.004, 0.81, 0, 0.168, 0.092],
      ],
    });
    spike(
      b.chest,
      gilt,
      mat.brass,
      [0.11, 0.797, 0],
      [0.176, 0.737, 0],
      [0.102, 0.59, 0],
      0.024,
    );
  }
  for (const s of sides) {
    const leg = s > 0 ? b.thigh : b.offThigh,
      arm = s > 0 ? b.arm : b.offArm;
    const z = (ogre ? 0.081 : knight ? 0.068 : 0.056) * s,
      u = s * width;
    (s > 0 ? r.thigh : r.offThigh).position.z = z;
    // Floating casters taper into an unbroken, wind-driven hem.
    if (ogre || imp) tabi(ogre, leg, z, a);
    else if (!caster) {
      const w = knight ? 1.18 : kind === 7 ? 0.9 : 1;
      form(
        b.hips,
        shade,
        mat.cloth,
        [
          [0, 0.542, z, 0.046 * w, 0.053 * w],
          [0.006, 0.481, z, 0.056 * w, 0.071 * w],
          [0.022, 0.401, z, 0.051 * w, 0.069 * w, 0.14 * s],
          [-0.002, 0.33, z, 0.04 * w, 0.05 * w],
          [0.016, 0.282, z, 0.037 * w, 0.049 * w],
          [-0.009, 0.238, z, 0.041 * w, 0.047 * w],
          [-0.016, 0.195, z, 0.039 * w, 0.047 * w],
          [0, 0.096, z, 0.024 * w, 0.027 * w],
          [0, 0.039, z, 0.025 * w, 0.025 * w],
        ],
        {
          joints: [
            [0, 0.185, leg],
            [0.375, 0.625, leg + 1],
            [0.85, 1, leg + 2],
          ],
          sides: 10,
          steps: 2,
          bevel: 0.22,
          pleats: 5,
          amplitude: 0.048,
        },
      );
      form(
        leg + 2,
        soot,
        mat.lacquer,
        [
          [-0.047 * w, 0.026, z, 0.033 * w, 0.024],
          [0, 0.037, z, 0.038 * w, 0.038],
          [0.043 * w, 0.033, z, 0.033 * w, 0.02],
          [0.078 * w, 0.026, z, 0.044 * w, 0.024],
          [0.094 * w, 0.017, z, 0.04 * w, 0.016],
          [0.12 * w, 0.018, z, 0.028 * w, 0.011],
        ],
        { bevel: 0.67, steps: 1, sides: 8 },
      );
      // Angular knee cap oversails the upper rim of the greave.
      form(
        leg + 1,
        knight ? gilt : iron,
        mat.steel,
        [
          [0.044 * w, 0.229, z, 0.008, 0.009],
          [0.049 * w, 0.272, z, (knight ? 0.061 : 0.042) * w, 0.023 * w],
          [0.046 * w, 0.31, z, (knight ? 0.054 : 0.036) * w, 0.018 * w],
          [0.061 * w, 0.327, z, 0.009, 0.007],
        ],
        { sides: 6, steps: 1, creaseDegrees: 19 },
      );
      mesh.addShell({
        bone: leg + 1,
        color: knight ? coat : iron,
        material: mat.steel,
        gloss: 0.77,
        arc: 3.9,
        sides: 8,
        steps: 2,
        sections: [
          [0, 0.073, z, 0.026 * w, 0.031 * w],
          [-0.01, 0.17, z, 0.039 * w, 0.048 * w],
          [-0.006, 0.24, z, 0.043 * w, 0.052 * w],
          [0.009, 0.298, z, 0.029 * w, 0.046 * w],
        ],
      });
      band(
        leg + 1,
        gilt,
        mat.brass,
        [-0.01, 0.211, z],
        [-0.009, 0.226, z],
        0.044 * w,
        0.054 * w,
      );
    }
    if (kind === 9) {
      // The primary arms drive the wings. The smaller casting hands
      // curl inward beneath the shoulders, clear of the wing membrane.
      form(
        b.chest,
        shade,
        mat.cloth,
        [
          [0.011, 0.761, u * 0.79, 0.043, 0.044],
          [0.06, 0.707, u * 1.4, 0.026, 0.034],
          [0.047, 0.618, u * 1.68, 0.022, 0.026],
          [0.134, 0.632, u * 1.57, 0.032, 0.029],
          [0.209, 0.666, u * 1.31, 0.016, 0.019],
          [0.238, 0.681, u * 1.21, 0.028, 0.021],
        ],
        { sides: 8, steps: 2 },
      );
      // The palms cup the space between the wings. Stagger the two
      // fans and turn the fingertips back toward the face.
      const palm = u * 1.21;
      form(
        b.chest,
        ivory,
        mat.bone,
        [
          [0.209, 0.667, u * 1.31, 0.015, 0.019],
          [0.244, 0.689, palm, 0.029, 0.018],
          [0.259, 0.701, palm, 0.032, 0.013],
        ],
        { sides: 8, steps: 1, bevel: 0.42 },
      );
      for (let i = 0; i < 4; i++) {
        const d = (i - 1.5) * s;
        const reach = [0.766, 0.781, 0.759, 0.734][i] + s * 0.011;
        form(
          b.chest,
          ivory,
          mat.bone,
          [
            [0.248, 0.694, palm + d * 0.015, 0.009, 0.01],
            [0.279, 0.715, palm + d * 0.024, 0.008, 0.009],
            [0.285 - 0.004 * i, reach, palm + d * 0.031, 0.006, 0.007],
            [0.253 - 0.006 * i, reach + 0.016, palm + d * 0.036, 0.001, 0.001],
          ],
          { sides: 6, steps: 1 },
        );
      }
      spike(
        b.chest,
        ivory,
        mat.bone,
        [0.233, 0.688, u],
        [0.228, 0.707, 0.77 * u],
        [0.247, 0.732, 0.62 * u],
        0.014,
      );
      continue;
    }
    const m = imp ? 1.09 : scale;
    const gauntlet = ogre ? 2.21 : knight ? 1.4 : imp ? 1.25 : m;
    if (!ogre && !imp)
      form(
        b.chest,
        coat,
        skin,
        [
          [0, 0.806, u * 0.86, 0.026 * m, 0.032 * m],
          [0, 0.773, u, 0.052 * m, 0.062 * m],
          [-0.008, 0.722, u, 0.039 * m, 0.051 * m],
          [0.012, 0.665, u, 0.034 * m, 0.046 * m],
          [-0.012, 0.602, u, 0.026 * m, 0.036 * m],
          [0.008, 0.563, u, 0.035 * gauntlet, 0.042 * gauntlet],
          [0.006, 0.511, u, 0.03 * gauntlet, 0.033 * gauntlet],
          [0, 0.465, u, 0.018 * gauntlet, 0.021 * gauntlet],
          [0, 0.438, u, 0.028 * gauntlet, 0.037 * gauntlet],
          [0.009, 0.41, u, 0.022 * gauntlet, 0.027 * gauntlet],
        ],
        {
          joints: [
            [0, 0.15, arm],
            [0.34, 0.555, arm + 1],
            [0.742, 0.91, arm + 2],
          ],
          sides: 9,
          steps: 2,
          bevel: 0.22,
        },
      );
    if (ogre || imp) {
      const cuff = ogre ? 0.061 : 0.035;
      band(
        arm + 1,
        shade,
        mat.leather,
        [0, 0.471, u],
        [0.005, 0.515, u],
        cuff,
        cuff * 1.13,
      );
    } else
      form(
        arm + 1,
        knight ? iron : shade,
        mat.lacquer,
        [
          [0, 0.469, u, 0.022 * gauntlet, 0.025 * gauntlet],
          [0.004, 0.525, u, 0.034 * gauntlet, 0.04 * gauntlet],
          [0.003, 0.57, u, 0.04 * gauntlet, 0.046 * gauntlet],
          [-0.016, 0.596, u, 0.029 * gauntlet, 0.037 * gauntlet],
        ],
        { bevel: 0.43, sides: 8, steps: 1 },
      );
    band(
      arm + 1,
      gilt,
      mat.brass,
      [0, 0.469, u],
      [0, 0.486, u],
      0.027 * gauntlet,
      0.031 * gauntlet,
    );
    if (kind === 5) {
      // Open bell sleeves fall from the elbows, leaving daylight at the waist.
      mesh.addRibbon({
        bone: arm + 1,
        color: coat,
        material: mat.cloth,
        axis: [0, 1, 0],
        sections: [
          [0, 0.547, u, 0.058, 0.033],
          [-0.073, 0.562, u * 1.24, 0.089, 0.042],
          [-0.182, 0.553, u * 1.45, 0.126, 0.041],
          [-0.305, 0.453 + s * 0.032, u * 1.52, 0.051, 0.012],
        ],
        sides: 7,
        steps: 2,
        pleats: 3,
        amplitude: 0.009,
      });
      // A deep return on the cuff shows the silk's darker underside.
      mesh.addRibbon({
        bone: arm + 1,
        color: shade,
        material: mat.cloth,
        axis: [0, 1, 0],
        sections: [
          [0.009, 0.515, u, 0.034, 0.015],
          [-0.071, 0.516, u * 1.32, 0.057, 0.026],
          [-0.167, 0.495, u * 1.52, 0.048, 0.022],
          [-0.305, 0.453 + s * 0.032, u * 1.52, 0.046, 0.009],
        ],
        sides: 6,
        steps: 2,
        pleats: 2,
        amplitude: 0.007,
      });
    }
    if (kind === 7) {
      // Full sleeve gathered over the string elbow, exposed upper arm
      // above a long, ridged bracer on the side carrying the bow.
      if (s < 0) {
        form(
          arm,
          coat,
          mat.cloth,
          [
            [0, 0.798, u * 0.8, 0.036, 0.051],
            [-0.008, 0.756, u, 0.063, 0.072],
            [-0.046, 0.681, u * 1.13, 0.077, 0.093, -0.23],
            [-0.011, 0.628, u, 0.036, 0.044],
          ],
          { sides: 12, pleats: 4, amplitude: 0.107 },
        );
      } else {
        form(
          arm,
          0xb86749,
          mat.skin,
          [
            [0.001, 0.751, u, 0.045, 0.054],
            [0.019, 0.689, u, 0.034, 0.045],
            [0.014, 0.653, u, 0.032, 0.041],
            [-0.019, 0.604, u, 0.028, 0.032],
          ],
          { sides: 9, joints: [[0.77, 1, arm + 1]] },
        );
        mesh.addShell({
          bone: arm + 1,
          color: 0x385873,
          material: mat.lacquer,
          axis: front,
          arc: 3.55,
          sides: 7,
          steps: 2,
          thickness: 0.007,
          sections: [
            [-0.034, 0.627, u, 0.016, 0.021],
            [-0.008, 0.587, u, 0.052, 0.042],
            [0.008, 0.531, u, 0.041, 0.036],
            [0.003, 0.477, u, 0.027, 0.028],
          ],
        });
      }
    }
    if (knight) {
      // Independent thigh lames and floating elbow cops. The undersuit
      // stays exposed behind the bend through the shield raise.
      const axis: Vec3 = [s, 0, 0];
      for (const tier of [0, 1]) {
        const y = 0.548 - 0.071 * tier;
        mesh.addShell({
          bone: leg,
          color: tier ? iron : coat,
          material: mat.lacquer,
          axis,
          arc: 3.32,
          sides: 8,
          steps: 2,
          thickness: 0.011,
          creaseDegrees: 17,
          sections: [
            [0, y, z, 0.075, 0.061],
            [0.007, y - 0.047, z * 1.16, 0.094, 0.084],
            [-0.011, y - 0.092, z * 1.34, 0.097, 0.096],
          ],
        });
      }
      mesh.addShell({
        bone: arm + 1,
        color: coat,
        material: mat.lacquer,
        axis,
        arc: 3.74,
        sides: 8,
        steps: 1,
        thickness: 0.012,
        creaseDegrees: 16,
        sections: [
          [-0.063, 0.66, u, 0.023, 0.035],
          [-0.036, 0.605, u, 0.074, 0.078],
          [-0.004, 0.568, u, 0.054, 0.067],
          [0.012, 0.534, u, 0.021, 0.053],
        ],
      });
    }
    if (s < 0 && (imp || ogre)) demonFist(ogre, u, a);
    if (imp) {
      for (let i = 0; i < 2; i++) {
        const y = 0.757 - i * 0.039;
        // A sweep of bone from sternum to spine above the narrow waist.
        form(
          b.chest,
          ivory,
          mat.bone,
          [
            [0.059, y - 0.029, 0.026 * s, 0.004, 0.004],
            [0.036, y - 0.012, (0.095 - i * 0.008) * s, 0.008, 0.006],
            [-0.031, y + 0.014, (0.099 - i * 0.008) * s, 0.012, 0.011],
            [-0.124, y + 0.051, 0.093 * s, 0.001, 0.001],
          ],
          { sides: 7, steps: 1 },
        );
      }
      spike(
        arm,
        ivory,
        mat.bone,
        [0, 0.765, u * 1.21],
        [-0.039, 0.824, u * 1.31],
        [-0.161, 0.874, u * 1.39],
        0.032,
      );
    }
    if (ogre && s > 0) {
      // Bind the exposed biceps below the heavier shoulder cap.
      band(
        arm,
        0x22324c,
        mat.lacquer,
        [0, 0.653, u],
        [0, 0.701, u],
        0.108,
        0.116,
      );
      band(arm, ivory, mat.bone, [0, 0.684, u], [0, 0.696, u], 0.111, 0.119);
    }
    if (knight) {
      form(
        arm,
        gilt,
        mat.brass,
        [
          [0, 0.706, u * 1.074, 0.097, 0.109],
          [0, 0.721, u * 1.061, 0.1, 0.112],
        ],
        { bevel: 0.67, sides: 8, steps: 1 },
      );
    }
    if ((ogre && s < 0) || knight) {
      form(
        arm,
        knight ? coat : iron,
        mat.lacquer,
        [
          [0, 0.686, u * 1.09, 0.067 * m, 0.076 * m],
          [0, 0.722, u * 1.06, 0.073 * m, 0.081 * m],
          [0, 0.742, u, 0.064 * m, 0.074 * m],
          [0, 0.774, u, 0.076 * m, 0.086 * m],
          [-0.023, ogre ? 0.909 : 0.866, u * 0.91, 0.06 * m, 0.068 * m],
        ],
        { bevel: knight ? 0.67 : 0.28, sides: 8, steps: 1, creaseDegrees: 19 },
      );
      spike(
        arm,
        ogre ? ivory : gilt,
        ogre ? mat.horn : mat.brass,
        [0, 0.78, u * 1.26],
        [-0.015, 0.824, u * 1.46],
        [-0.089, ogre ? 0.956 : 0.938, u * 1.67],
        ogre ? 0.047 : 0.034,
      );
    }
  }
  if (caster) {
    const witch = kind === 9;
    const hem = 23;
    const joints: Vec3[] = [[0.12, 0.78, b.hips]];
    form(
      hem,
      shade,
      mat.cloth,
      [
        [
          witch ? -0.154 : -0.047,
          0.053,
          0,
          witch ? 0.229 : 0.174,
          witch ? 0.172 : 0.136,
          0.22,
        ],
        [
          witch ? -0.093 : -0.056,
          0.14,
          0,
          witch ? 0.182 : 0.147,
          witch ? 0.126 : 0.109,
        ],
        [
          witch ? -0.012 : -0.033,
          0.342,
          0,
          witch ? 0.085 : 0.124,
          witch ? 0.067 : 0.106,
        ],
        [0, 0.491, 0, 0.101, 0.084],
        [0, 0.547, 0, 0.083, 0.066],
      ],
      { sides: 24, steps: 3, pleats: 8, amplitude: 0.102, joints },
    );
    form(
      hem,
      gilt,
      mat.brass,
      [
        [
          witch ? -0.154 : -0.047,
          0.052,
          0,
          witch ? 0.231 : 0.176,
          witch ? 0.174 : 0.138,
        ],
        [
          witch ? -0.147 : -0.048,
          0.067,
          0,
          witch ? 0.225 : 0.174,
          witch ? 0.168 : 0.134,
        ],
      ],
      { sides: 24, steps: 1, pleats: 8, amplitude: 0.102 },
    );
    for (const s of sides) {
      mesh.addRibbon({
        bone: hem,
        joints,
        axis: front,
        color: coat,
        material: mat.cloth,
        sides: 8,
        steps: 3,
        pleats: 3,
        amplitude: 0.006,
        sections: [
          [
            witch ? -0.383 : -0.171,
            s > 0 ? 0.019 : 0.094,
            s * 0.151,
            0.018,
            0.012,
          ],
          [-0.117 + 0.038 * s, 0.147, s * 0.146, 0.098, 0.016],
          [-0.034, 0.36, s * 0.105, 0.085, 0.013],
          [0, 0.538, s * 0.082, 0.044, 0.017],
        ],
      });
      spike(
        hem,
        fire,
        mat.emissive,
        [-0.034, 0.248, 0.146 * s],
        [-0.059, 0.168, 0.157 * s],
        [-0.127, 0.087, 0.157 * s],
        0.013,
      );
    }
    mesh.addRibbon({
      bone: hem,
      joints,
      color: coat,
      material: mat.cloth,
      sections: [
        [witch ? 0.062 : 0.103, 0.072, -0.043, 0.087, 0.017, -0.62],
        [0.084, 0.233, -0.019, 0.066, 0.013, -0.43],
        [0.089, 0.39, 0.012, 0.056, 0.021, 0.18],
        [0.07, 0.544, 0.021, 0.048, 0.012, 0.25],
      ],
      amplitude: 0.005,
      pleats: 3,
      sides: 7,
      steps: 3,
    });
  }
  if (ogre || imp) return;
  // Crossed gorget and a bright throat stone frame the dark jaw.
  for (const s of sides)
    form(b.chest, shade, mat.cloth, [
      [0, 0.795, 0.088 * s, 0.021, 0.016],
      [sternum + 0.079 * scale, 0.757, 0.071 * s, 0.02, 0.012],
      [sternum + 0.086 * scale, 0.725, 0.03 * s, 0.018, 0.011],
      [sternum * 0.3 + 0.079 * scale, 0.682, 0, 0.013, 0.009],
    ]);
  spike(
    b.chest,
    fire,
    mat.emissive,
    [sternum + 0.089 * scale, 0.726, 0],
    [sternum * 0.6 + 0.093 * scale, 0.701, 0],
    [0.077 * scale, 0.656, 0],
    0.018,
  );
}

function face(kind: number, a: Sculpt) {
  if (kind === 1 || kind === 4) return demonFace(kind === 4, a);
  const { mesh, form, spike, band } = a;
  const [coat, shade, fire] = palette[kind];
  const knight = kind === 8;
  form(
    b.head,
    soot,
    mat.mask,
    [
      [0.033, 0.849, 0, 0.024, 0.037],
      [0.021, 0.875, 0, 0.045, 0.052],
      [0.009, 0.908, 0, 0.058, 0.062],
      [0, 0.936, 0, 0.062, 0.066],
      [-0.009, 0.975, 0, 0.054, 0.054],
      [-0.01, 0.997, 0, 0.017, 0.024],
    ],
    { sides: 10, steps: 2, bevel: 0.36, creaseDegrees: 24 },
  );
  mesh.addShell({
    bone: b.head,
    color: knight ? iron : ivory,
    material: mat.mask,
    sections: [
      [0.037, 0.843, 0, 0.021, 0.039],
      [0.032, 0.869, 0, 0.052, 0.061],
      [0.022, 0.887, 0, 0.06, 0.066],
      [0.01, 0.901, 0, 0.061, 0.063],
    ],
    arc: 2.85,
    sides: 8,
    steps: 1,
    creaseDegrees: 18,
    thickness: 0.007,
  });
  for (const s of sides) {
    // Flared zygomatic plane beneath the inset eye slit.
    form(
      b.head,
      knight ? iron : ivory,
      mat.mask,
      [
        [0.073, 0.901, 0.009 * s, 0.008, 0.007],
        [0.059, 0.894, 0.043 * s, 0.014, 0.018],
        [0.023, 0.906, 0.064 * s, 0.013, 0.021],
        [-0.012, 0.929, 0.079 * s, 0.003, 0.003],
      ],
      { axis: [0, 1, 0], sides: 5, steps: 1, creaseDegrees: 17 },
    );
    spike(
      b.head,
      fire,
      mat.emissive,
      [0.085, 0.913, 0.008 * s],
      [0.072, 0.92, 0.041 * s],
      [0.023, 0.938, 0.072 * s],
      0.018,
    );
    spike(
      b.head,
      coat,
      mat.lacquer,
      [0.073, 0.931, 0.004 * s],
      [0.049, 0.944, 0.04 * s],
      [0.003, 0.963, 0.092 * s],
      0.013,
    );
    if (knight || kind === 9)
      spike(
        b.head,
        knight ? gilt : fire,
        knight ? mat.brass : mat.emissive,
        [0.044, 0.969, 0.012 * s],
        [0.048, 1.01, 0.107 * s],
        knight ? [0.073, 1.126, 0.184 * s] : [-0.102, 1.184, 0.221 * s],
        knight ? 0.028 : 0.023,
      );
  }
  if (kind === 7) {
    // Hooked bird mask beneath the archer's hood.
    form(
      b.head,
      ivory,
      mat.mask,
      [
        [0.035, 0.889, 0, 0.046, 0.026],
        [0.075, 0.893, 0, 0.041, 0.031],
        [0.132, 0.883, 0, 0.026, 0.024],
        [0.157, 0.837, 0, 0.001, 0.001],
      ],
      { sides: 7, bevel: 0.46 },
    );
  } else if (knight) {
    form(
      b.head,
      iron,
      mat.steel,
      [
        [0.083, 0.837, 0, 0.015, 0.018],
        [0.067, 0.866, 0, 0.062, 0.044],
        [0.044, 0.899, 0, 0.067, 0.052],
      ],
      { bevel: 0.66, sides: 8 },
    );
    spike(
      b.head,
      gilt,
      mat.brass,
      [0.058, 0.949, 0],
      [0.096, 1.023, 0],
      [-0.056, 1.184, 0],
      0.038,
    );
  }
  if (kind === 5) {
    form(
      b.head,
      0xe3af60,
      mat.cloth,
      [
        [-0.031, 0.997, 0, 0.266, 0.236],
        [-0.031, 1.024, 0, 0.233, 0.199],
        [-0.046, 1.131, 0, 0.028, 0.031],
      ],
      { sides: 20, steps: 1, pleats: 10, amplitude: 0.037 },
    );
    band(
      b.head,
      gilt,
      mat.brass,
      [-0.031, 0.988, 0],
      [-0.031, 0.999, 0],
      0.268,
      0.238,
    );
    for (const s of sides)
      band(
        b.head,
        blood,
        mat.cloth,
        [0.04, 0.998, 0.123 * s],
        [0.023, 0.816, 0.12 * s],
        0.007,
      );
  } else {
    form(
      b.head,
      kind === 9 ? shade : coat,
      knight ? mat.lacquer : mat.cloth,
      [
        [-0.058, 0.854, 0, 0.082, 0.043],
        [-0.06, 0.916, 0, 0.083, 0.06],
        [-0.029, 0.963, 0, 0.081, 0.083],
        [-0.018, 0.993, 0, 0.071, 0.077],
        [-0.053, 1.028, 0, 0.035, 0.04],
        [-0.092, 1.042, 0, 0.008, 0.01],
      ],
      { sides: 12, steps: 3, bevel: knight ? 0.37 : 0 },
    );
    if (kind === 9) {
      // An elongated, swept-back crown above the moth's pale face.
      form(
        b.head,
        0x3d193f,
        mat.lacquer,
        [
          [-0.021, 0.947, 0, 0.083, 0.084],
          [-0.029, 1.031, 0, 0.071, 0.065],
          [-0.064, 1.112, 0, 0.046, 0.049],
          [-0.169, 1.153, 0, 0.038, 0.038],
          [-0.274, 1.226, 0, 0.002, 0.002],
        ],
        { sides: 8, pleats: 4, amplitude: 0.14 },
      );
      spike(
        b.head,
        fire,
        mat.emissive,
        [0.059, 0.958, 0],
        [0.052, 1.014, 0],
        [-0.033, 1.121, 0],
        0.018,
      );
    }
    if (kind === 7) {
      // Broken hood point over a long, swept plume.
      form(
        b.head,
        coat,
        mat.cloth,
        [
          [-0.025, 0.954, 0, 0.088, 0.075],
          [-0.092, 1.017, 0, 0.066, 0.064],
          [-0.171, 1.032, 0, 0.041, 0.046],
          [-0.228, 0.98, 0, 0.009, 0.012],
        ],
        { sides: 8, bevel: 0.18 },
      );
      spike(
        b.head,
        fire,
        mat.hair,
        [-0.057, 0.999, 0],
        [-0.164, 1.112, 0.014],
        [-0.297, 1.155, 0.028],
        0.036,
      );
    }
  }
}

// Both fists close in the hand frame. The metacarpals arch over the
// handle and the fingers roll under it, tightening further on the empty
// side. Keeping the pads inside the palm silhouette avoids open claws.
function demonFist(heavy: boolean, z: number, { form }: Sculpt) {
  const holding = z > 0;
  const joint = holding ? b.hand : b.offHand;
  const scale = heavy ? 1.76 : 1.12;
  const color = heavy ? 0xe2693e : 0xe7444c;
  const radius = holding ? (heavy ? 0.023 : 0.015) / scale : 0.005;
  const ring = (x: number, y: number, d: number, w: number, h = w): Section => [
    x * scale,
    0.44 + y * scale,
    z + Math.sign(z) * d * scale,
    w * scale,
    h * scale,
  ];
  const smooth = { sides: 6, steps: 1, creaseDegrees: 58 };
  form(
    joint,
    color,
    mat.skin,
    [
      ring(-0.034, 0.013, 0.005, 0.015, 0.018),
      ring(-0.018, 0.016, 0.009, 0.024, 0.022),
      ring(0.012, 0.016, 0.009, 0.026, 0.023),
      ring(0.033, 0.014, 0.007, 0.019, 0.019),
    ],
    { ...smooth, sides: 8 },
  );
  for (let i = 0; i < 4; i++) {
    const x = 0.029 - i * 0.019;
    const r = 0.0117 - i * 0.0007;
    const bend = radius + 0.009 - 0.001 * Math.abs(1 - i);
    form(
      joint,
      i === 3 ? (heavy ? 0xc65333 : 0xc73348) : color,
      mat.skin,
      [
        ring(x, 0.018, 0.021, r, r * 1.12),
        ring(x, 0.001, bend + 0.005, r, r * 1.14),
        ring(x - 0.001, -bend * 0.84, bend * 0.78, r * 0.97),
        ring(x - 0.003, -bend - 0.001, -0.003, r * 0.9),
        ring(x - 0.004, -0.009, -bend * 0.86, r * 0.73),
      ],
      { ...smooth, axis: front },
    );
  }
  // The thumb crosses the first two fingers from the opposite side.
  form(
    joint,
    heavy ? 0xfc8850 : 0xff6260,
    mat.skin,
    [
      ring(0.002, 0.024, -0.009, 0.018),
      ring(0.026, 0.016, -0.022, 0.016),
      ring(0.036, -0.004, -0.022, 0.014),
      ring(0.027, -radius - 0.015, -0.013, 0.013),
      ring(0.012, -radius - 0.022, 0.009, 0.009),
    ],
    { ...smooth, sides: 7 },
  );
}

// Local coordinates along the shaft, around the palm, and across the
// knuckles. The bow grip runs vertically and the shield has a rear bar.
function grip(kind: number, z: number, { form, band }: Sculpt, shield = false) {
  const bow = kind === 7,
    vertical = bow || shield;
  const size = kind === 8 ? 1.23 : 1;
  const bone = shield ? b.offHand : b.hand;
  const dye = kind === 8 ? iron : kind === 7 ? 0xa76542 : ivory;
  const surface =
    kind === 8
      ? mat.steel
      : kind === 5
        ? mat.bone
        : kind === 7
          ? mat.cloth
          : mat.skin;
  const local = (along: number, around: number, across: number): Vec3 => [
    (vertical ? around : along) * size,
    0.44 + (vertical ? along : around) * size,
    z + across * size * (shield ? -1 : 1),
  ];
  const ring = (a: number, h: number, v: number, r: number): Section => [
    ...local(a, h, v),
    r * size,
    r * size * 0.88,
  ];
  if (shield || bow) {
    band(
      bone,
      soot,
      mat.lacquer,
      local(-0.069, 0, 0),
      local(0.069, 0, 0),
      0.017,
    );
    if (shield)
      for (const s of sides)
        band(
          bone,
          iron,
          mat.steel,
          local(0.061 * s, 0, 0),
          local(0.061 * s, 0.079, 0),
          0.012,
        );
  }
  form(
    bone,
    dye,
    surface,
    [
      ring(-0.032, 0.005, 0.002, 0.022),
      ring(-0.015, 0.002, 0.012, 0.032),
      ring(0.021, -0.003, 0.009, 0.031),
      ring(0.035, -0.009, 0.003, 0.019),
    ],
    { sides: 8, steps: 1, bevel: 0.47 },
  );
  for (let i = 0; i < 4; i++) {
    const along = 0.028 - i * 0.018,
      r = 0.011 - i * 0.0007;
    form(
      bone,
      dye,
      surface,
      [
        ring(along, 0.009, 0.023, r),
        ring(along, -0.018, 0.027 - i * 0.002, r),
        ring(along - 0.004, -0.029, 0.004, r * 0.93),
        ring(along - 0.006, -0.016, -0.014, r * 0.74),
      ],
      { axis: vertical ? [0, 1, 0] : front, sides: 6, steps: 1, bevel: 0.38 },
    );
  }
  form(
    bone,
    dye,
    surface,
    [
      ring(-0.009, 0.024, -0.006, 0.016),
      ring(0.019, 0.029, -0.012, 0.015),
      ring(0.035, 0.008, -0.018, 0.014),
      ring(0.024, -0.014, -0.018, 0.01),
    ],
    { sides: 7, steps: 1 },
  );
}

export const bowDraw = 0.25;

function weapon(kind: number, r: Rig, a: Sculpt) {
  const { mesh, form, spike, band } = a;
  const z = r.arm.position.z,
    h = 0.44,
    w = b.weapon;
  const x = (d: number): Vec3 => [d, h, z];
  if (kind === 9) {
    r.tip.position.set(0, 0, 0);
    return;
  }
  if (kind === 1 || kind === 4) demonFist(kind === 4, z, a);
  else grip(kind, z, a);
  if (kind === 8) grip(kind, -z, a, true);
  if (kind === 7) {
    // Two bent fingers straddle the shaft and curl around the string.
    for (const s of sides) {
      form(
        b.offHand,
        0xad6743,
        mat.cloth,
        [
          [0, h + s * 0.012, -z, 0.012, 0.011],
          [0.016, h + s * 0.016, -z + 0.022, 0.011, 0.01],
          [0.043, h + s * 0.013, -z + 0.033, 0.009, 0.009],
          [0.047, h + s * 0.008, -z + 0.016, 0.007, 0.006],
        ],
        { axis: [0, 1, 0], steps: 2, sides: 6 },
      );
    }
    // Lock the draw with the thumb. Keep the last two fingers curled
    // against the heel of the glove below the nock.
    form(
      b.offHand,
      0xc78359,
      mat.cloth,
      [
        [-0.014, h + 0.014, -z, 0.017, 0.015],
        [0.007, h + 0.033, -z + 0.014, 0.014, 0.011],
        [0.035, h + 0.024, -z + 0.02, 0.009, 0.01],
      ],
      { sides: 7 },
    );
    for (let i = 0; i < 2; i++) {
      const v = -z + i * 0.017;
      form(
        b.offHand,
        0x95523b,
        mat.cloth,
        [
          [0.005, h - 0.014, v, 0.011, 0.012],
          [0.02, h - 0.039, v, 0.01, 0.01],
          [0.032, h - 0.025, v - 0.007, 0.008, 0.008],
        ],
        { sides: 6 },
      );
    }
    // Reflex bow with a nocked ember arrow and recurved gold tips.
    for (const s of sides) {
      form(w, 0xb85029, mat.lacquer, [
        [0, h, z, 0.013, 0.016],
        [0.054, h + s * 0.103, z, 0.012, 0.023],
        [0.023, h + s * 0.218, z, 0.016, 0.019],
        [-0.103, h + s * 0.332, z, 0.011, 0.015],
        [-0.081, h + s * 0.407, z, 0.005, 0.006],
      ]);
      band(w, ivory, mat.bone, [-0.101, h + s * 0.347, z], x(-bowDraw), 0.003);
      spike(
        w,
        gilt,
        mat.brass,
        [-0.103, h + s * 0.332, z],
        [-0.084, h + s * 0.402, z],
        [-0.016, h + s * 0.444, z],
        0.016,
      );
    }
    // Offset the shaft onto the arrow rest above the index finger.
    const arrow = (d: number): Vec3 => [d, h + 0.037, z - 0.017];
    band(w, ivory, mat.bone, x(-bowDraw), arrow(0.281), 0.006);
    spike(
      w,
      ember,
      mat.emissive,
      arrow(0.235),
      arrow(0.286),
      arrow(0.378),
      0.028,
    );
    for (const s of sides) {
      spike(
        w,
        blood,
        mat.cloth,
        x(-0.243),
        [-0.19, h + 0.01 + s * 0.021, z],
        [-0.138, h + 0.009, z],
        0.012,
      );
      // Gold wrapping breaks at the fingers, keeping the riser readable.
      band(
        w,
        gilt,
        mat.brass,
        [0.018, h + s * 0.04, z],
        [0.036, h + s * 0.074, z],
        0.02,
      );
    }
    form(b.chest, soot, mat.lacquer, [
      [-0.075, 0.589, -0.047, 0.032, 0.022],
      [-0.123, 0.792, -0.071, 0.047, 0.036],
    ]);
    for (let i = -1; i <= 1; i++) {
      const v = -0.07 + i * 0.024;
      const reach = -0.219 + i * 0.048;
      const height = 0.943 + i * 0.034;
      band(
        b.chest,
        gilt,
        mat.brass,
        [-0.11, 0.762, v],
        [reach, height, v],
        0.006,
      );
      spike(
        b.chest,
        blood,
        mat.cloth,
        [reach + 0.04, height - 0.073, v],
        [reach, height, v],
        [reach - 0.032, height + 0.043, v],
        0.021,
      );
    }
    r.tip.position.set(0.378, 0.037, -0.017);
    return;
  }
  if (kind === 5) {
    band(w, soot, mat.lacquer, x(-0.397), x(0.421), 0.016);
    for (const s of sides) {
      band(w, gilt, mat.brass, x(0.046 * s), x(0.078 * s), 0.021);
      // Suspended rings on the monk's staff.
      for (const side of sides)
        form(
          w,
          gilt,
          mat.brass,
          [
            [0.438, h + s * 0.087, z, 0.007, 0.007],
            [0.408, h + s * 0.128, z + side * 0.032, 0.01, 0.009],
            [0.452, h + s * 0.169, z, 0.009, 0.008],
          ],
          { steps: 2, sides: 6 },
        );
    }
    // Two upright fingers form the seal. Fold the ring and little
    // fingers under the crossing thumb on the staff's opposite side.
    form(
      b.offHand,
      ivory,
      mat.bone,
      [
        [0, 0.454, -z, 0.019, 0.018],
        [0.006, 0.427, -z, 0.036, 0.022],
        [0.012, 0.405, -z, 0.033, 0.015],
      ],
      { sides: 8, steps: 1, bevel: 0.51 },
    );
    for (let i = 0; i < 4; i++) {
      const v = -z + (i - 1.5) * 0.016;
      const folded = i > 1;
      form(
        b.offHand,
        ivory,
        mat.bone,
        [
          [0.011, 0.419, v, 0.01, 0.011],
          [0.019, 0.389 + i * 0.003, v, 0.009, 0.01],
          [folded ? 0.041 : 0.024, folded ? 0.386 : 0.356, v, 0.008, 0.009],
          [
            folded ? 0.046 : 0.019,
            folded ? 0.415 : 0.333 - i * 0.006,
            v,
            0.005,
            0.006,
          ],
        ],
        { sides: 6, steps: 2 },
      );
    }
    form(
      b.offHand,
      ivory,
      mat.bone,
      [
        [0.012, 0.441, -z - 0.016, 0.015, 0.016],
        [0.038, 0.431, -z - 0.013, 0.012, 0.014],
        [0.052, 0.409, -z + 0.012, 0.008, 0.008],
      ],
      { sides: 7 },
    );
    band(w, gilt, mat.brass, x(0.343), x(0.438), 0.018);
    for (const s of sides)
      form(w, gilt, mat.brass, [
        [0.412, h, z, 0.012, 0.018],
        [0.448, h + 0.098 * s, z, 0.016, 0.018],
        [0.542, h + 0.083 * s, z, 0.011, 0.01],
        [0.579, h, z, 0.008, 0.008],
      ]);
    spike(w, jade, mat.emissive, x(0.444), x(0.496), x(0.557), 0.031);
    for (let i = -5; i <= 5; i++) {
      const t = i * 0.29,
        px = 0.098 * Math.cos(t),
        py = 0.674 + 0.112 * Math.sin(t) ** 2,
        pz = 0.115 * Math.sin(t);
      form(
        b.chest,
        i % 3 ? 0x822732 : gilt,
        mat.lacquer,
        [
          [px, py - 0.019, pz, 0.006, 0.006],
          [px, py, pz, 0.018, 0.018],
          [px, py + 0.019, pz, 0.005, 0.005],
        ],
        { sides: 7, steps: 1 },
      );
    }
    r.tip.position.set(0.58, 0, 0);
    return;
  }
  const heavy = kind === 4;
  const butt = heavy ? -0.196 : -0.12;
  band(
    w,
    heavy ? 0x79252a : soot,
    mat.lacquer,
    x(butt),
    x(0.105),
    heavy ? 0.023 : 0.015,
  );
  band(
    w,
    gilt,
    mat.brass,
    x(butt - 0.005),
    x(butt + 0.024),
    heavy ? 0.036 : 0.022,
  );
  band(
    w,
    gilt,
    mat.brass,
    x(heavy ? 0.09 : 0.055),
    x(heavy ? 0.12 : 0.068),
    heavy ? 0.059 : 0.046,
  );
  if (kind === 8)
    for (const s of sides)
      spike(
        w,
        gilt,
        mat.brass,
        x(0.064),
        [0.062, h + s * 0.084, z],
        [0.126, h + s * 0.139, z],
        0.028,
      );
  if (heavy) {
    // Drop the blade below the haft to keep the face visible in guard.
    const blade = (d: number, offset: number, side = z): Vec3 => [
      0.108 + (d - 0.108) * 0.936 + offset * 0.352,
      h - (d - 0.108) * 0.352 + offset * 0.936,
      side,
    ];
    // A continuous ground edge, heavy spine and cropped nose. The
    // polishing line follows the bevel, including the upturn at the toe.
    const stations = [
      [0.106, 0.036, 0.019],
      [0.148, 0.057, 0.029],
      [0.194, 0.094, 0.036],
      [0.254, 0.103, 0.039],
      [0.412, 0.111, 0.04],
      [0.555, 0.12, 0.038],
      [0.595, 0.117, 0.035],
      [0.614, 0.103, 0.031],
      [0.62, 0.089, 0.02],
    ];
    const axis: Vec3 = [0.352, 0.936, 0];
    mesh.addBlade({
      bone: w,
      axis,
      color: 0x65728a,
      steps: 2,
      sections: stations.map(([d, width, depth]) => [
        ...blade(d, 0),
        width,
        depth,
      ]),
    });
    form(
      w,
      0x27293e,
      mat.steel,
      [
        [...blade(0.128, 0.039), 0.014, 0.024],
        [...blade(0.205, 0.086), 0.023, 0.038],
        [...blade(0.416, 0.105), 0.022, 0.043],
        [...blade(0.563, 0.111), 0.021, 0.041],
        [...blade(0.601, 0.101), 0.014, 0.031],
      ],
      { axis, sides: 10, steps: 2, bevel: 0.65, creaseDegrees: 22 },
    );
    for (const s of sides) {
      form(
        w,
        edge,
        mat.steel,
        stations.map(([d, width, depth]) => [
          ...blade(d, -0.91 * width, z + s * depth * 0.106),
          width * 0.091,
          0.003,
        ]),
        { axis, sides: 5, steps: 2, creaseDegrees: 25 },
      );
    }
    for (const d of [0.223, 0.39, 0.555]) {
      const y = 0.069 + 0.06 * d;
      band(
        w,
        gilt,
        mat.brass,
        blade(d, y, z - 0.045),
        blade(d, y, z + 0.045),
        0.013,
      );
    }
    const [tx, ty] = blade(0.614, -0.103);
    r.tip.position.set(tx, ty - h, 0);
  } else if (kind === 1) {
    band(w, soot, mat.lacquer, x(0.067), x(0.29), 0.021);
    band(w, gilt, mat.brass, x(0.248), x(0.299), 0.025);
    // Return the point over the haft. Face the sharpened bevel inward.
    mesh.addBlade({
      bone: w,
      axis: [0, -1, 0],
      color: edge,
      steps: 3,
      sections: [
        [0.27, h, z, 0.021, 0.015],
        [0.367, h + 0.014, z, 0.054, 0.021],
        [0.423, h + 0.087, z, 0.061, 0.018],
        [0.403, h + 0.179, z, 0.047, 0.013],
        [0.317, h + 0.236, z, 0.025, 0.008],
        [0.191, h + 0.249, z, 0.001, 0.001],
      ],
    });
    for (const s of sides) {
      const v = z + s * 0.015;
      form(
        w,
        blood,
        mat.lacquer,
        [
          [0.284, h, v, 0.005, 0.005],
          [0.378, h + 0.011, v, 0.008, 0.013],
          [0.438, h + 0.091, v, 0.006, 0.012],
          [0.412, h + 0.187, z + s * 0.01, 0.005, 0.007],
          [0.317, h + 0.249, z + s * 0.006, 0.001, 0.001],
        ],
        { sides: 5 },
      );
    }
    r.tip.position.set(0.191, 0.249, 0);
  } else {
    const l = 0.658,
      lift = 0.062;
    mesh.addBlade({
      bone: w,
      color: edge,
      steps: 4,
      sections: [
        [0.066, h, z, 0.024, 0.009],
        [l * 0.54, h + 0.008, z, 0.044, 0.011],
        [l * 0.79, h + 0.017, z, 0.038, 0.009],
        [l * 0.94, h + lift * 0.49, z, 0.021, 0.006],
        [l, h + lift, z, 0.001, 0.001],
      ],
    });
    spike(
      w,
      jade,
      mat.emissive,
      [0.068, h + 0.011, z],
      [l * 0.61, h + 0.027, z],
      [l * 0.968, h + lift * 0.71, z],
      0.009,
    );
    r.tip.position.set(l, lift, 0);
    if (kind === 8) {
      mesh.addShell({
        bone: b.offHand,
        color: 0x185567,
        material: mat.lacquer,
        sides: 8,
        steps: 2,
        creaseDegrees: 16,
        thickness: 0.016,
        sections: [
          [0.033, 0.159, -z, 0.009, 0.04],
          [0.023, 0.326, -z, 0.132, 0.077],
          [0.023, 0.564, -z, 0.156, 0.086],
          [0.027, 0.655, -z, 0.134, 0.062],
        ],
      });
      spike(
        b.offHand,
        gilt,
        mat.brass,
        [0.076, 0.199, -z],
        [0.116, 0.504, -z],
        [0.082, 0.718, -z],
        0.027,
      );
      for (const s of sides) {
        spike(
          b.offHand,
          gilt,
          mat.brass,
          [0.04, 0.572, -z + s * 0.149],
          [0.04, 0.65, -z + s * 0.132],
          [0.078, 0.748, -z + s * 0.168],
          0.024,
        );
        spike(
          b.offHand,
          jade,
          mat.emissive,
          [0.116, 0.417, -z],
          [0.112, 0.47, -z + 0.047 * s],
          [0.065, 0.583, -z + 0.117 * s],
          0.01,
        );
      }
    }
  }
}

// One continuous weighted train per silhouette, including the wolf's brush.
// Joint indices past the Wasm body palette are mapped by appendWasmMesh.
function train(kind: number, r: Rig, a: Sculpt) {
  const wolf = kind === 2,
    bat = kind === 3,
    caster = kind === 5 || kind === 9;
  const base = wolf || bat ? r.tail : r.scarf;
  const points: Section[] = wolf
    ? [
        [-0.35, 0.525, 0, 0.047, 0.051],
        [-0.5, 0.556, 0, 0.06, 0.062],
        [-0.649, 0.639, 0.024, 0.074, 0.079],
        [-0.787, 0.645, 0.039, 0.068, 0.072],
        [-0.897, 0.59, 0.052, 0.037, 0.04],
        [-0.985, 0.58, 0.063, 0.001, 0.001],
      ]
    : bat
      ? [
          [-0.058, 0.505, 0, 0.034, 0.027],
          [-0.142, 0.407, 0, 0.027, 0.021],
          [-0.207, 0.296, 0, 0.018, 0.014],
          [-0.25, 0.254, 0, 0.011, 0.014],
          [-0.315, 0.237, 0, 0.029, 0.022],
          [-0.401, 0.262, 0, 0.001, 0.001],
        ]
      : caster
        ? [
            [-0.036, 0.807, 0, 0.072, 0.021],
            [-0.127, 0.725, 0, 0.103, 0.04],
            [-0.154, 0.551, 0, 0.135, 0.042],
            [-0.196, 0.364, 0.006, 0.154, 0.051],
            [-0.252, 0.199, 0.019, 0.142, 0.049],
            [-0.368, 0.085, 0.063, 0.071, 0.016],
          ]
        : [
            [-0.036, 0.807, 0, 0.047, 0.02],
            [-0.134, 0.806, 0, 0.049, 0.021],
            [-0.226, 0.748, 0.028, 0.058, 0.025],
            [-0.328, 0.702, 0.019, 0.051, 0.023],
            [-0.439, 0.696, -0.014, 0.04, 0.015],
            [-0.524, 0.74, -0.043, 0.007, 0.005],
          ];
  // Keep the knight's raised sword clear of the short mantle. The
  // assassin's pennant follows the line of his extended free arm.
  if (kind === 8 || kind === 1) {
    for (let i = 1; i < points.length; i++) {
      const [x, y, z, w, d] = points[i];
      points[i] =
        kind === 8
          ? [x * 0.65, y - 0.072 * i, z, w * 1.65, d]
          : [x, y + 0.034 * i, z, Math.max(0.024, w * 1.08), d];
    }
  }
  const bindings: Record<number, Rig["tail"]> = { 19: base };
  for (let i = 1; i <= 3; i++) {
    const cur = points[i],
      prev = points[i - 1];
    const joint = secondaryJoint(bindings[18 + i], "train" + i, [
      cur[0] - prev[0],
      cur[1] - prev[1],
      cur[2] - prev[2],
    ]);
    joint.userData.flex = [i, 0.93, 1];
    bindings[19 + i] = joint;
  }
  const profile: Profile = {
    bone: 19,
    color: wolf
      ? 0x636378
      : bat
        ? 0x782847
        : caster
          ? palette[kind][0]
          : kind === 1
            ? 0xa1e6ec
            : blood,
    material: wolf ? mat.fur : mat.cloth,
    sections: points,
    sides: kind === 1 || kind === 4 ? 6 : wolf || bat ? 8 : 10,
    steps: wolf || bat || kind === 4 || kind === 1 ? 2 : 3,
    joints: [
      [0.09, 0.29, 20],
      [0.3, 0.5, 21],
      [0.51, 0.71, 22],
    ],
  };
  if (wolf) {
    a.form(
      21,
      ember,
      mat.emissive,
      [
        [-0.63, 0.66, 0.055, 0.016, 0.026],
        [-0.765, 0.704, 0.077, 0.029, 0.034],
        [-0.878, 0.671, 0.089, 0.018, 0.021],
        [-0.981, 0.708, 0.086, 0.001, 0.001],
      ],
      { joints: [[0, 0.37, 22]], sides: 6, steps: 3 },
    );
  }
  if (wolf || bat) a.mesh.addLoft(profile);
  else
    a.mesh.addRibbon({
      ...profile,
      pleats: 3,
      amplitude: 0.006,
      thickness: 0.003,
    });
  return bindings;
}

export function createEnemy(
  kind: number,
  engine: RigEngine = defaultMotion().engine,
) {
  const animal = kind === 2 || kind === 3;
  const r = makeRig(animal ? undefined : { heroic: engine.bind });
  r.root.userData.enemy = kind;
  // Both builders share Wasm storage. Append the skin before starting the details.
  if (kind === 1 || kind === 4) {
    demonSkin(engine, r, kind);
    demonLegs(engine, r, kind === 4);
  }
  if (kind === 2) wolfSkin(engine, r);
  if (kind === 3) batSkin(engine, r);
  const a = sculpt(engine.beginMesh(), animal);
  if (animal) beast(r, a, kind === 2);
  else {
    body(kind, r, a);
    face(kind, a);
    weapon(kind, r, a);
    if (kind === 9) wings(r, a, true);
  }
  const bindings = train(kind, r, a);
  if (kind === 2) {
    // Each flame rides a different phase of the rig's ember motion.
    for (const [i, s] of [0, 1, -1].entries()) {
      const x = 0.303 - 0.047 * i,
        y = [0.756, 0.696, 0.713][i],
        z = 0.144 * s;
      const flame = secondaryJoint(r.torso, "wisp" + i, [x, y - 0.47, z]);
      flame.userData.ember = i + 1;
      bindings[24 + i] = flame;
      const length = [0.49, 0.362, 0.42][i];
      for (const hot of [false, true]) {
        const d = hot ? length * 0.68 : length;
        const v = z + (hot ? 0.022 : 0) * (s || 1);
        const rise = [0.166, 0.081, 0.126][i];
        a.form(
          24 + i,
          hot ? 0xffc442 : ember,
          mat.emissive,
          [
            [x, y, v, 0.019, 0.018],
            [x - d * 0.19, y + rise * 0.34, v, 0.033, hot ? 0.023 : 0.047],
            [
              x - d * 0.39,
              y + rise * 0.43,
              v + 0.013 * s,
              0.028,
              hot ? 0.015 : 0.038,
            ],
            [
              x - d * 0.58,
              y + rise * (hot ? 0.63 : 0.91),
              v,
              0.019,
              hot ? 0.01 : 0.021,
            ],
            [
              x - d * 0.78,
              y + rise * (hot ? 0.84 : 0.89),
              v,
              0.011,
              hot ? 0.006 : 0.016,
            ],
            [
              x - d,
              y + rise * (hot ? 0.93 : i === 1 ? 1.69 : 1.12),
              v,
              0.001,
              0.001,
            ],
          ],
          { sides: hot ? 5 : 6, steps: 2 },
        );
      }
    }
  }
  if (animal)
    bindings[mandible] = secondaryJoint(r.head, "mandible", [0, -0.039, 0]);
  if (kind === 5 || kind === 9) bindings[23] = r.tail;
  appendWasmMesh(r, a.mesh.finishMesh(), bindings);
  return finishRig(r);
}
