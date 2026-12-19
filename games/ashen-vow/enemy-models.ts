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
function sculpt(mesh: Builder) {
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
      { sides: 6, steps: 1, creaseDegrees: 24 },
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
  const bow = (i % 2 ? 0.48 : 0.17) * u * (1 - u);
  return [
    x - widths[i] * (0.91 * u + bow),
    y - widths[i] * 1.93 * u,
    z + (z - ridge[5][2]) * 0.24 * u,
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
  for (const side of [-1, 1]) {
    for (let i = 0; i < ridge.length; i++) {
      const z = ridge[i][2];
      for (let j = 0; j < cols; j++) {
        const u = j / (cols - 1);
        const k = pos.length / 3;
        const [px, py, pz] = webPoint(ridge, widths, i, u);
        pos.push(px + side * 0.001, py, pz);
        joints.push(bones[i], 0, 0, 0);
        weights.push(1, 0, 0, 0);
        const light = (0.68 + 0.32 * u) / 255;
        colors.push(
          (skin >> 16) * light,
          ((skin >> 8) & 255) * light,
          (skin & 255) * light,
        );
        surface.push(1, 0.26, mat.membrane);
        if (!i || !j) continue;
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
    const skin = moth ? 0xa33782 : 0x932951;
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
          [-0.101, 0.066, 0.215, 0.091],
          [-0.153, 0.043, 0.335, 0.131],
          [-0.104, 0.176, 0.416, 0.108],
          [-0.057, 0.295, 0.484, 0.202],
          [0.009, 0.398, 0.568, 0.156],
          [-0.036, 0.393, 0.665, 0.244],
          [-0.12, 0.35, 0.822, 0.136],
          [-0.265, 0.192, 1, 0.003],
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
      // Shoulder mantle and the projecting elbow spur frame the face.
      form(
        b.chest,
        0x8f3548,
        mat.skin,
        [
          [0.004, y - 0.045, 0.058 * s, 0.048, 0.052],
          [-0.035, y + 0.009, 0.122 * s, 0.068, 0.065],
          [-0.092, y + 0.054, 0.187 * s, 0.041, 0.042],
          [-0.138, y + 0.05, 0.271 * s, 0.014, 0.019],
        ],
        { axis: front, joints: [[0.07, 0.58, arm]], sides: 8 },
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
    form(arm, moth ? gilt : 0x532844, moth ? mat.brass : mat.fur, ridge, {
      axis: front,
      joints,
      sides: 8,
    });
    const bones = stations.map((_, i) =>
      i < 2 ? arm : i < 5 ? elbow : elbow + 1,
    );
    const widths = stations.map((station) => station[3]);
    membrane(r, ridge, widths, bones, skin);
    for (const i of [2, 4, 6]) {
      const tip = webPoint(ridge, widths, i, 1);
      const rib: Section[] = [0, 0.25, 0.5, 0.75, 1].map((u) => [
        ...webPoint(ridge, widths, i, u),
        0.017 - 0.012 * u,
        0.014 - 0.009 * u,
      ]);
      form(bones[i], moth ? 0xff98d2 : 0xe08d77, mat.horn, rib, {
        axis: front,
        sides: 6,
        steps: 1,
      });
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
          [-0.28, y - 0.47, 0.54 * s, 0.004, 0.003],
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

const mandible = 23; // After the four train joints, shared with the caster hem.
function beast(r: Rig, a: Sculpt, wolf: boolean) {
  const { form, spike, band } = a;
  const fur = wolf ? 0x36384e : 0x30192f;
  r.torso.position.y = 0;
  if (wolf) {
    // Tucked flank between a high shoulder and an independently pitching rump.
    form(
      b.hips,
      fur,
      mat.fur,
      [
        [-0.448, 0.536, 0, 0.041, 0.059],
        [-0.352, 0.557, 0, 0.135, 0.142],
        [-0.263, 0.558, 0, 0.14, 0.144],
        [-0.154, 0.595, 0, 0.088, 0.086],
        [-0.073, 0.61, 0, 0.081, 0.084],
        [0.017, 0.566, 0, 0.117, 0.144],
        [0.123, 0.528, 0, 0.166, 0.223],
        [0.204, 0.533, 0, 0.17, 0.237],
        [0.286, 0.581, 0, 0.146, 0.212],
        [0.364, 0.633, 0, 0.128, 0.15],
        [0.478, 0.618, 0, 0.08, 0.089],
      ],
      {
        sides: 12,
        steps: 3,
        bevel: 0.19,
        creaseDegrees: 28,
        joints: [[0.24, 0.67, b.chest]],
      },
    );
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
        // Anchor the top of each mass to the spine. The leg swings
        // underneath it instead of carrying the withers through the stride.
        const upper: Section[] = fore
          ? [
              [x - 0.114, 0.753, z * 0.61, 0.035, 0.059],
              [x - 0.046, 0.665, z * 0.94, 0.066, 0.094],
              [x + 0.018, 0.553, z, 0.091, 0.113],
              [x + 0.028, 0.471, z, 0.081, 0.104],
              [x - 0.018, 0.373, z, 0.059, 0.074],
              [x - 0.036, 0.286, z, 0.039, 0.048],
              [x - 0.018, 0.25, z, 0.043, 0.054],
              [x + 0.001, 0.211, z, 0.038, 0.041],
              [x + 0.006, 0.162, z, 0.027, 0.032],
              [x + 0.003, 0.118, z, 0.024, 0.026],
            ]
          : [
              [x - 0.026, 0.672, z * 0.58, 0.042, 0.054],
              [x - 0.037, 0.606, z * 0.86, 0.084, 0.11],
              [x - 0.032, 0.535, z, 0.096, 0.143],
              [x + 0.005, 0.465, z, 0.099, 0.142],
              [x + 0.044, 0.372, z, 0.081, 0.108],
              [x + 0.041, 0.302, z, 0.056, 0.061],
              [x + 0.017, 0.259, z, 0.046, 0.052],
              [x - 0.031, 0.225, z, 0.048, 0.066],
              [x - 0.069, 0.174, z, 0.031, 0.046],
              [x - 0.046, 0.123, z, 0.022, 0.026],
            ];
        form(
          fore ? b.chest : b.hips,
          fore ? 0x49485d : 0x454056,
          mat.fur,
          [
            ...upper,
            [x, 0.071, z, 0.036, 0.037],
            [x + 0.037, 0.035, z, 0.058, 0.033],
            [x + 0.089, 0.031, z, 0.048, 0.026],
          ],
          {
            joints: [
              [0.06, 0.27, limb],
              [0.39, 0.57, limb + 1],
              [0.72, 0.84, limb + 2],
            ],
            sides: 10,
            steps: 3,
            bevel: 0.27,
            creaseDegrees: 38,
          },
        );
        if (fore) {
          // Scapular ridge rides the humerus at its insertion, sliding
          // under the pale ruff when the front paw gathers.
          form(
            b.chest,
            0x9895a3,
            mat.fur,
            [
              [x - 0.141, 0.755, z * 0.85, 0.029, 0.036],
              [x - 0.068, 0.658, z * 1.34, 0.037, 0.081],
              [x + 0.027, 0.543, z * 1.56, 0.048, 0.09],
              [x + 0.045, 0.461, z * 1.54, 0.036, 0.057],
              [x - 0.023, 0.36, z * 1.31, 0.007, 0.009],
            ],
            {
              axis: [0, 0, 1],
              joints: [[0.27, 0.71, limb]],
              sides: 8,
              bevel: 0.26,
            },
          );
        } else {
          // Broad outer thigh tapers into a forward knee. A hooked
          // Achilles silhouette breaks the line back to the planted pad.
          form(
            b.hips,
            0x655b71,
            mat.fur,
            [
              [x - 0.089, 0.621, z * 0.97, 0.022, 0.049],
              [x - 0.045, 0.537, z * 1.52, 0.061, 0.103],
              [x + 0.02, 0.446, z * 1.62, 0.054, 0.091],
              [x + 0.078, 0.342, z * 1.33, 0.029, 0.048],
              [x + 0.046, 0.287, z * 1.26, 0.009, 0.014],
            ],
            { joints: [[0.04, 0.52, limb]], sides: 8 },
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
          mat.brass,
          [x + (fore ? 0.003 : -0.047), 0.123, z],
          [x + (fore ? 0.004 : -0.062), 0.15, z],
          0.032,
          0.034,
        );
        for (const d of [-1, 0, 1]) {
          const toe = z + d * 0.031,
            reach = x + 0.111 - 0.012 * Math.abs(d);
          form(
            limb + 2,
            0x898397,
            mat.fur,
            [
              [x + 0.029, 0.033, toe, 0.014, 0.016],
              [reach - 0.031, 0.036, toe, 0.022, 0.033],
              [reach, 0.025, toe, 0.017, 0.024],
            ],
            { sides: 6, steps: 1, bevel: 0.32 },
          );
          spike(
            limb + 2,
            ivory,
            mat.bone,
            [reach - 0.013, 0.034, toe],
            [reach + 0.012, 0.029, toe],
            [reach + 0.039, 0.005, toe],
            0.014,
          );
        }
      }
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
      fur,
      mat.fur,
      [
        [-0.151, 0.314, 0, 0.018, 0.021],
        [-0.053, 0.398, 0, 0.091, 0.094],
        [-0.009, 0.475, 0, 0.085, 0.083],
        [0.004, 0.545, 0, 0.142, 0.125],
        [0.025, 0.623, 0, 0.156, 0.146],
        [0.054, 0.674, 0, 0.122, 0.108],
        [0.117, 0.708, 0, 0.073, 0.078],
      ],
      { sides: 12, steps: 3, bevel: 0.31, joints: [[0.26, 0.65, b.chest]] },
    );
    form(
      b.hips,
      0x80203c,
      mat.skin,
      [
        [0.021, 0.381, 0, 0.019, 0.019],
        [0.08, 0.465, 0, 0.071, 0.042],
        [0.097, 0.552, 0, 0.132, 0.057],
        [0.143, 0.642, 0, 0.062, 0.036],
      ],
      { sides: 8, bevel: 0.47, joints: [[0.25, 0.67, b.chest]] },
    );
    form(
      b.hips,
      ember,
      mat.emissive,
      [
        [0.042, 0.401, 0, 0.002, 0.002],
        [0.117, 0.483, 0, 0.025, 0.013],
        [0.155, 0.554, 0, 0.014, 0.011],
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
        soot,
        mat.skin,
        [
          [0, 0.47, 0.05 * s, 0.055, 0.053],
          [-0.02, 0.32, 0.073 * s, 0.034, 0.041],
          [0, 0.25, 0.064 * s, 0.024, 0.027],
          [0.012, 0.115, 0.064 * s, 0.021, 0.018],
        ],
        { joints: [[0.37, 0.73, leg + 1]] },
      );
      for (const d of [-1, 1])
        spike(
          leg + 1,
          ivory,
          mat.bone,
          [0.012, 0.126, 0.064 * s],
          [0.052, 0.09, 0.064 * s + 0.013 * d],
          [0.114, 0.145, 0.064 * s + 0.037 * d],
          0.019,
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
      spike(
        b.head,
        ivory,
        mat.horn,
        [x + 0.051, y + 0.09, s * 0.045],
        [x + 0.049, y + 0.169, s * 0.089],
        [x + 0.109, y + 0.222, s * 0.115],
        0.032,
      );
    }
  }
  r.tip.position.set(0, 0, 0);
  form(
    b.head,
    fur,
    mat.fur,
    [
      [x - 0.109, y, 0, 0.052, 0.073],
      [x - 0.026, y + 0.03, 0, 0.099, 0.11],
      [x + 0.045, y + 0.016, 0, 0.087, 0.085],
      [x + snout * 0.62, y - 0.005, 0, 0.059, 0.044],
      [x + snout, y - 0.027, 0, 0.041, 0.038],
    ],
    { sides: 10, steps: 2, bevel: 0.32, creaseDegrees: 26 },
  );
  band(
    b.head,
    soot,
    mat.lacquer,
    [x + snout - 0.022, y - 0.022, 0],
    [x + snout + 0.015, y - 0.016, 0],
    0.045,
    0.03,
  );
  form(mandible, blood, mat.skin, [
    [x, y - 0.039, 0, 0.066, 0.053],
    [x + 0.071, y - 0.079, 0, 0.064, 0.039],
    [x + snout * 0.91, y - (wolf ? 0.127 : 0.093), 0, 0.033, 0.014],
  ]);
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
    spike(
      b.head,
      fur,
      mat.fur,
      [x - 0.035, y + 0.068, z],
      [x - 0.077, y + 0.151, z * 1.37],
      [x - (wolf ? 0.119 : 0.16), y + (wolf ? 0.218 : 0.302), z * 1.82],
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
    spike(
      b.head,
      ember,
      mat.emissive,
      [x + 0.084, y + 0.018, z * 0.97],
      [x + 0.046, y + 0.04, z * 1.19],
      [x - 0.015, y + 0.062, z * 1.3],
      0.018,
    );
    for (const f of [0.54, 0.82]) {
      const v = x + snout * f;
      spike(
        b.head,
        ivory,
        mat.bone,
        [v, y - 0.023, 0.048 * s],
        [v + 0.003, y - 0.067, 0.049 * s],
        [v - 0.014, y - 0.111, 0.043 * s],
        0.017,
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
  1: [0.043, 0.074, 0.098, 0.079, 0.031],
  4: [0.147, 0.206, 0.225, 0.158, 0.097],
  5: [0.077, 0.104, 0.127, 0.076, 0.043],
  7: [0.05, 0.087, 0.096, 0.067, 0.034],
  8: [0.087, 0.149, 0.183, 0.121, 0.066],
  9: [0.042, 0.078, 0.105, 0.064, 0.033],
};
const palette: Record<number, [number, number, number]> = {
  1: [0xbe3846, 0x27192f, ember],
  4: [0xd45638, 0x391c30, gilt],
  5: [0x399597, 0x122442, jade],
  7: [0x894575, 0x201936, 0xffad48],
  8: [0x287e8c, 0x172439, 0x6bfcff],
  9: [0xa83776, 0x281734, 0xff9ae8],
};
function body(kind: number, r: Rig, a: Sculpt) {
  const { mesh, form, spike, band } = a;
  const [coat, shade, fire] = palette[kind];
  const ogre = kind === 4,
    imp = kind === 1,
    knight = kind === 8,
    caster = kind === 5 || kind === 9;
  const scale = ogre ? 1.58 : imp ? 0.8 : knight ? 1.28 : kind === 7 ? 0.89 : 1;
  const sternum = ogre ? 0.055 : imp ? 0.031 : knight ? 0.022 : 0.008;
  // Half-widths and depth are authored independently of the limb scale.
  // Keep the weapon and shoulder sockets on the same lateral plane.
  const [waist, ribs, width, depth, neck] = proportions[kind];
  const skin = ogre || imp ? mat.skin : knight ? mat.lacquer : mat.cloth;
  r.arm.position.z = width;
  r.offArm.position.z = -width;
  form(
    b.hips,
    coat,
    skin,
    [
      [0, 0.484, 0, 0.063 * scale, 0.048 * scale],
      [0, 0.526, 0, 0.088 * scale, 0.062 * scale],
      [ogre ? 0.029 : 0, 0.583, 0, waist, 0.82 * waist],
      [
        imp ? -0.023 : ogre ? 0.037 : -0.007,
        0.633,
        0,
        waist * 1.07,
        ogre ? 0.14 : depth * 0.76,
      ],
      [sternum * 0.29, 0.695, 0, ribs, depth * 0.94],
      [sternum, 0.752, 0, width * 0.96, depth],
      [sternum * 0.51, 0.783, 0, width * 1.04, depth * 0.84],
      [
        imp ? -0.032 : -0.008,
        ogre ? 0.841 : 0.817,
        0,
        width * (knight ? 0.9 : 0.72),
        depth * 0.68,
      ],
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
  band(
    b.hips,
    imp || knight ? blood : shade,
    mat.cloth,
    [0, 0.534, 0],
    [0, 0.582, 0],
    0.09 * scale,
    0.066 * scale,
  );
  band(
    b.hips,
    gilt,
    mat.brass,
    [0, 0.55, 0],
    [0, 0.559, 0],
    0.092 * scale,
    0.068 * scale,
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
    if (!caster) {
      const w = ogre ? 1.49 : imp ? 0.78 : knight ? 1.18 : kind === 7 ? 0.9 : 1;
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
          [-0.016, 0.195, z, 0.039 * w, 0.043 * w],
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
          [-0.047 * w, 0.026, z, 0.029 * w, 0.024],
          [0, 0.037, z, 0.038 * w, 0.038],
          [0.058 * w, 0.026, z, 0.042 * w, 0.024],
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
          [0.049 * w, 0.272, z, 0.042 * w, 0.023 * w],
          [0.046 * w, 0.31, z, 0.036 * w, 0.018 * w],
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
      for (const d of [-1, 0, 1])
        spike(
          b.chest,
          ivory,
          mat.bone,
          [0.229, 0.677, u * 1.23 + d * 0.015],
          [0.263, 0.697, u * 1.14 + d * 0.019],
          [0.273, 0.749 - 0.014 * Math.abs(d), u * 0.96 + d * 0.035],
          0.011,
        );
      continue;
    }
    const m = imp ? 0.92 : scale;
    const gauntlet = ogre ? 2.21 : knight ? 1.4 : m;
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
          [-0.172, 0.585, u * 1.45, 0.08, 0.032],
          [-0.287, 0.542, u * 1.52, 0.012, 0.012],
        ],
        sides: 7,
        steps: 2,
        pleats: 3,
        amplitude: 0.009,
      });
    }
    if (s < 0 && (imp || ogre)) {
      for (let j = 0; j < 3; j++) {
        const x = 0.005 + j * 0.009,
          v = u + s * (0.01 - j * 0.014);
        spike(
          arm + 2,
          ivory,
          mat.bone,
          [x, 0.447, v],
          [x + 0.022, 0.418, v],
          [x + 0.052, 0.408 + (imp ? -0.045 : 0.018), v],
          0.012 * m,
        );
      }
    }
    if (imp) {
      for (let i = 0; i < 3; i++) {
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
          { sides: 7 },
        );
      }
      spike(
        arm,
        ember,
        mat.emissive,
        [0, 0.765, u * 1.21],
        [-0.024, 0.813, u * 1.31],
        [-0.112, 0.862, u * 1.35],
        0.021,
      );
    }
    if (ogre && s > 0) {
      form(
        b.chest,
        coat,
        mat.skin,
        [
          [-0.017, 0.844, u * 0.45, 0.059, 0.071],
          [0.017, 0.802, u * 0.89, 0.093, 0.104],
          [0.007, 0.745, u * 1.08, 0.104, 0.113],
          [-0.006, 0.693, u * 1.04, 0.08, 0.083],
          [0.024, 0.641, u, 0.042, 0.048],
        ],
        { joints: [[0.06, 0.52, arm]], sides: 10, bevel: 0.35 },
      );
    } else if (ogre || knight) {
      form(
        arm,
        knight ? coat : iron,
        mat.lacquer,
        [
          [0, 0.686, u * 1.09, 0.067 * m, 0.076 * m],
          [0, 0.722, u * 1.06, 0.073 * m, 0.081 * m],
          [0, 0.742, u, 0.064 * m, 0.074 * m],
          [0, 0.774, u, 0.076 * m, 0.086 * m],
          [0, ogre ? 0.85 : 0.824, u * 0.91, 0.047 * m, 0.059 * m],
        ],
        { bevel: knight ? 0.67 : 0.28, sides: 8, steps: 1, creaseDegrees: 19 },
      );
      spike(
        arm,
        ogre ? ivory : gilt,
        mat.horn,
        [0, 0.78, u * 1.26],
        [-0.015, 0.824, u * 1.46],
        [-0.042, 0.88, u * 1.61],
        0.027,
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
          [-0.188, 0.026, s * 0.151, 0.018, 0.012],
          [-0.117, 0.147, s * 0.146, 0.098, 0.016],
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
        [0.103, 0.072, 0, 0.077, 0.017],
        [0.084, 0.233, 0, 0.062, 0.013],
        [0.089, 0.39, 0, 0.056, 0.021],
        [0.07, 0.544, 0, 0.048, 0.012],
      ],
      amplitude: 0.005,
      pleats: 3,
      sides: 7,
      steps: 3,
    });
  }
  // Crossed gorget and a bright throat stone frame the dark jaw.
  for (const s of sides)
    form(b.chest, ogre ? soot : shade, mat.cloth, [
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

function face(kind: number, { mesh, form, spike, band }: Sculpt) {
  const [coat, shade, fire] = palette[kind];
  const oni = kind === 1 || kind === 4,
    knight = kind === 8;
  form(
    b.head,
    oni ? coat : soot,
    oni ? mat.skin : mat.mask,
    [
      [kind === 4 ? 0.058 : 0.033, 0.849, 0, 0.024, 0.037],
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
    color: oni ? shade : knight ? iron : ivory,
    material: oni ? mat.skin : mat.mask,
    sections: [
      [kind === 4 ? 0.061 : 0.037, 0.843, 0, 0.021, 0.039],
      [0.032, 0.869, 0, 0.052, kind === 4 ? 0.082 : 0.061],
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
      oni ? coat : knight ? iron : ivory,
      oni ? mat.skin : mat.mask,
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
      oni ? soot : coat,
      mat.lacquer,
      [0.073, 0.931, 0.004 * s],
      [0.049, 0.944, 0.04 * s],
      [0.003, 0.963, 0.092 * s],
      0.013,
    );
    if (kind === 4) {
      spike(
        b.head,
        ember,
        mat.emissive,
        [-0.044, 0.94, 0.025 * s],
        [-0.11, 0.987, 0.042 * s],
        [-0.157, 0.972, 0.065 * s],
        0.037,
      );
      spike(
        b.head,
        0xffbe4c,
        mat.emissive,
        [-0.042, 0.957, 0.025 * s],
        [-0.082, 1.014, 0.025 * s],
        [-0.059, 1.079, 0.009 * s],
        0.029,
      );
    }
    if (oni) {
      if (kind === 1)
        spike(
          b.head,
          ivory,
          mat.bone,
          [0.059, 0.867, 0.037 * s],
          [0.09, 0.883, 0.045 * s],
          [0.099, 0.918, 0.045 * s],
          0.013,
        );
      spike(
        b.head,
        ivory,
        mat.horn,
        [0.006, 0.956, 0.044 * s],
        [-0.004, 1.027, 0.081 * s],
        [
          kind === 4 ? 0.114 : -0.178,
          kind === 4 ? 1.123 : 1.078,
          (kind === 4 ? 0.147 : 0.101) * s,
        ],
        kind === 4 ? 0.043 : 0.031,
      );
      spike(
        b.head,
        coat,
        mat.skin,
        [-0.026, 0.91, 0.037 * s],
        [-0.082, 0.923, 0.085 * s],
        [-0.151, 0.96, 0.112 * s],
        0.026,
      );
    }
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
  if (kind === 4) {
    // Heavy, forward-set mandible and an underslung pair of tusks.
    form(
      b.head,
      coat,
      mat.skin,
      [
        [0.045, 0.812, 0, 0.039, 0.028],
        [0.045, 0.842, 0, 0.076, 0.063],
        [0.045, 0.869, 0, 0.077, 0.079],
        [0.045, 0.877, 0, 0.067, 0.065],
      ],
      { sides: 10, bevel: 0.54 },
    );
    form(
      b.head,
      soot,
      mat.skin,
      [
        [0.049, 0.877, 0, 0.071, 0.066],
        [0.049, 0.892, 0, 0.064, 0.048],
      ],
      { sides: 8, steps: 1 },
    );
    for (const s of sides) {
      form(
        b.head,
        ivory,
        mat.bone,
        [
          [0.079, 0.85, 0.051 * s, 0.018, 0.021],
          [0.113, 0.878, 0.065 * s, 0.016, 0.017],
          [0.127, 0.91, 0.071 * s, 0.008, 0.011],
          [0.116, 0.933, 0.069 * s, 0.001, 0.001],
        ],
        { sides: 7 },
      );
    }
  } else if (kind === 1) {
    spike(
      b.head,
      shade,
      mat.skin,
      [0.044, 0.884, 0],
      [0.077, 0.836, 0],
      [0.123, 0.797, 0],
      0.036,
    );
    spike(
      b.head,
      coat,
      mat.skin,
      [0.062, 0.927, 0],
      [0.097, 0.907, 0],
      [0.12, 0.889, 0],
      0.022,
    );
  } else if (kind === 7) {
    // Hooked bird mask beneath the archer's hood.
    form(
      b.head,
      ivory,
      mat.mask,
      [
        [0.035, 0.889, 0, 0.046, 0.026],
        [0.075, 0.893, 0, 0.041, 0.031],
        [0.113, 0.88, 0, 0.021, 0.019],
        [0.131, 0.842, 0, 0.001, 0.001],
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
      [-0.038, 1.154, 0],
      0.027,
    );
  }
  if (kind === 5) {
    form(
      b.head,
      0xbc7543,
      mat.cloth,
      [
        [-0.031, 0.997, 0, 0.224, 0.202],
        [-0.031, 1.017, 0, 0.204, 0.183],
        [-0.031, 1.101, 0, 0.03, 0.034],
      ],
      { sides: 20, steps: 1, pleats: 10, amplitude: 0.037 },
    );
    band(
      b.head,
      gilt,
      mat.brass,
      [-0.031, 0.988, 0],
      [-0.031, 0.999, 0],
      0.225,
      0.203,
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
  } else if (!oni) {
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
          [-0.158, 1.144, 0, 0.029, 0.032],
          [-0.207, 1.213, 0, 0.002, 0.002],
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
        [-0.176, 1.049, 0.014],
        [-0.289, 1.016, 0.028],
        0.036,
      );
    }
  }
}

// Local coordinates along the shaft, around the palm, and across the
// knuckles. The bow grip runs vertically and the shield has a rear bar.
function grip(kind: number, z: number, { form, band }: Sculpt, shield = false) {
  const bow = kind === 7,
    vertical = bow || shield;
  const size = kind === 4 ? 1.7 : kind === 8 ? 1.23 : kind === 1 ? 0.93 : 1;
  const bone = shield ? b.offHand : b.hand;
  const dye =
    kind === 4
      ? 0xdf613a
      : kind === 1
        ? 0xcb4144
        : kind === 8
          ? iron
          : kind === 7
            ? 0xa76542
            : ivory;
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
  grip(kind, z, a);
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
    for (let i = 0; i < 3; i++) {
      const v = -z + (i - 1) * 0.019;
      form(
        b.offHand,
        ivory,
        mat.bone,
        [
          [0.002, 0.435, v, 0.012, 0.011],
          [0.016, 0.405, v, 0.011, 0.01],
          [
            i === 2 ? 0.049 : 0.022,
            i === 2 ? 0.398 : 0.351 + i * 0.009,
            v,
            0.007,
            0.006,
          ],
        ],
        { sides: 6 },
      );
    }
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
  if (kind === 4) {
    form(
      w,
      iron,
      mat.steel,
      [
        [0.065, h, z, 0.019, 0.019],
        [0.212, h, z, 0.025, 0.023],
        [0.326, h, z, 0.065, 0.066],
        [0.557, h, z, 0.092, 0.092],
        [0.614, h, z, 0.067, 0.068],
      ],
      { sides: 8, bevel: 0.49, creaseDegrees: 27 },
    );
    for (let i = 0; i < 3; i++) {
      const d = 0.351 + i * 0.105,
        radius = 0.067 + i * 0.011;
      band(w, i === 1 ? blood : gilt, mat.brass, x(d), x(d + 0.018), radius);
      for (let j = 0; j < 6; j++) {
        const t = (j * Math.PI) / 3 + i * 0.46;
        const point = (l: number): Vec3 => [
          d + 0.009,
          h + Math.cos(t) * l,
          z + Math.sin(t) * l,
        ];
        spike(
          w,
          ivory,
          mat.bone,
          point(radius * 0.91),
          point(radius + 0.021),
          point(radius + (i === 2 ? 0.085 : 0.049)),
          i === 2 ? 0.029 : 0.021,
        );
      }
    }
    r.tip.position.set(0.614, 0, 0);
  } else {
    const hook = kind === 1;
    const l = hook ? 0.426 : 0.658;
    const lift = hook ? 0.157 : 0.062;
    mesh.addBlade({
      bone: w,
      color: edge,
      steps: 4,
      sections: [
        [0.066, h, z, 0.024, 0.009],
        [l * 0.54, h + 0.008, z, hook ? 0.03 : 0.044, 0.011],
        [l * 0.79, h + 0.017, z, hook ? 0.068 : 0.038, 0.009],
        [l * 0.94, h + lift * 0.49, z, hook ? 0.038 : 0.021, 0.006],
        [l, h + lift, z, 0.001, 0.001],
      ],
    });
    spike(
      w,
      kind === 1 ? ember : jade,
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
          : [x, y + 0.034 * i, z, w * 0.77, d];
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
    color: wolf ? 0x636378 : bat ? 0x782847 : caster ? palette[kind][0] : blood,
    material: wolf ? mat.fur : mat.cloth,
    sections: points,
    sides: 10,
    steps: 3,
    joints: [
      [0.09, 0.29, 20],
      [0.3, 0.5, 21],
      [0.51, 0.71, 22],
    ],
  };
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
  const a = sculpt(engine.beginMesh());
  if (animal) beast(r, a, kind === 2);
  else {
    body(kind, r, a);
    face(kind, a);
    weapon(kind, r, a);
    if (kind === 9) wings(r, a, true);
  }
  const bindings = train(kind, r, a);
  if (animal)
    bindings[mandible] = secondaryJoint(r.head, "mandible", [0, -0.039, 0]);
  if (kind === 5 || kind === 9) bindings[23] = r.tail;
  appendWasmMesh(r, a.mesh.finishMesh(), bindings);
  return finishRig(r);
}
