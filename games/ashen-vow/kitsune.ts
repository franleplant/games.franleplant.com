// The fox is built in profile, in the camera's body-height coordinate system.
// All of the fur, lacquer, ornaments and nine flowing plumes share one skin.
import {
  Float32BufferAttribute,
  SkinnedMesh,
  type Bone,
  type ShaderMaterial,
} from "three";
import {
  makeRig,
  finishRig,
  sweep,
  flow,
  orb,
  type Rig,
  type Section,
} from "./model-kit.ts";
import { clamp, mix } from "./combat-fx.ts";

const { PI, sin, cos, max } = Math;
const noseX = 0.278,
  noseY = 0.007,
  muzzleReach = 0.638;
const silk = 0xfffcf2,
  ivory = 0xffedce,
  mist = 0xbbb9e6,
  scarlet = 0xef172d,
  wine = 0xa8092b,
  ink = 0x221733,
  brass = 0xffaa21;

// Control points in side view from the base to the tip of each plume.
// Varied lengths and sweeps avoid evenly spaced, mechanical radial spikes.
// The central plume is the solitary fox's brush.
export const plumes = [
  // High crown, the longest central brushes, then three low streamers.
  [-0.163, 0.35, 0.085, 0.842, 0.503, 1.007],
  [-0.278, 0.397, -0.361, 1.012, 0.072, 1.336],
  [-0.531, 0.588, -0.208, 0.935, -0.374, 1.391],
  [-0.728, 0.348, -0.976, 0.824, -0.814, 1.228],
  [-0.609, 0.546, -1.353, 0.431, -1.238, 1.145],
  [-0.589, 0.318, -1.367, 0.162, -1.608, 0.748],
  [-0.524, -0.061, -1.217, 0.411, -1.766, 0.241],
  [-0.458, 0.128, -1.209, -0.389, -1.684, -0.125],
  [-0.518, -0.407, -0.881, 0.001, -1.247, -0.526],
];
export const brush = 4;

function fur(b: Bone, color: number, points: Section[], sides = 7, shine = 0) {
  sweep(b, color, points, sides, shine, false, {
    material: shine > 1.5 ? "emissive" : color === brass ? "brass" : "fur",
  });
}
function head(r: Rig) {
  const h = r.head;
  h.position.set(0.392, 0.105, 0);
  fur(
    h,
    ivory,
    flow([
      [-0.149, 0.031, 0, 0.079, 0.082],
      [-0.089, 0.026, 0, 0.133, 0.126],
      [0.008, 0.022, 0, 0.139, 0.138],
      [0.089, 0.011, 0, 0.094, 0.103],
      [0.141, -0.013, 0, 0.061, 0.081],
    ]),
    11,
  );
  for (const s of [-1, 1]) {
    fur(
      h,
      silk,
      [
        [-0.052, 0.113, 0.074 * s, 0.02],
        [0.019, 0.091, 0.121 * s, 0.032, 0.026],
        [0.091, 0.056, 0.119 * s, 0.021, 0.019],
        [0.147, 0.001, 0.088 * s, 0.009],
      ],
      8,
    );
    fur(
      h,
      silk,
      [
        [0.086, -0.034, s * 0.072, 0.028],
        [0.159, -0.027, s * 0.068, 0.039, 0.03],
        [0.228, -0.042, s * 0.041, 0.026, 0.024],
        [0.264, -0.029, s * 0.02, 0.008],
      ],
      8,
    );
  }
  // Taper the bridge and lift just the nose. The dark mouth and fangs
  // remain visible against the mane even when the head rolls downward.
  fur(
    h,
    silk,
    flow([
      [-0.072, 0.044, 0, 0.117, 0.125],
      [0.031, 0.056, 0, 0.108, 0.147],
      [0.099, 0.021, 0, 0.082, 0.124],
      [0.152, -0.006, 0, 0.059, 0.082],
      [0.232, -0.022, 0, 0.033, 0.047],
      [0.277, -0.016, 0, 0.009, 0.026],
    ]),
    11,
  );
  fur(
    h,
    ink,
    [
      [0.212, -0.006, 0, 0.022, 0.05],
      [0.254, -0.004, 0, 0.027, 0.038],
      [noseX, noseY, 0, 0.014, 0.029],
    ],
    8,
    0.42,
  );
  fur(
    h,
    ink,
    [
      [0.018, -0.058, 0, 0.045, 0.109],
      [0.097, -0.074, 0, 0.036, 0.087],
      [0.176, -0.071, 0, 0.014, 0.06],
      [0.234, -0.068, 0, 0.005, 0.027],
    ],
    8,
  );
  // Hinged jaw on the unused blade socket.
  h.add(r.weapon);
  r.weapon.position.set(0.025, -0.071, 0);
  fur(
    r.weapon,
    ivory,
    [
      [0, -0.018, 0, 0.032, 0.091],
      [0.061, -0.043, 0, 0.034, 0.08],
      [0.146, -0.053, 0, 0.023, 0.055],
      [0.194, -0.037, 0, 0.017, 0.042],
      [0.212, -0.021, 0, 0.007, 0.031],
    ],
    8,
  );
  fur(
    r.weapon,
    wine,
    [
      [0.022, -0.006, 0, 0.018, 0.097],
      [0.069, -0.026, 0, 0.023, 0.09],
      [0.176, -0.042, 0, 0.009, 0.043],
    ],
    7,
  );
  for (const s of [-1, 1]) {
    // Deep, swept-back ears with a lacquer inner face.
    const ear = s === 1 ? r.hair : r.scarf;
    h.add(ear);
    ear.position.set(s === 1 ? -0.068 : 0.03, 0.098, s * 0.082);
    fur(
      ear,
      silk,
      [
        [0.011, 0, 0, 0.092, 0.05],
        [-0.023, 0.096, s * 0.028, 0.082, 0.049],
        [-0.072, 0.191, s * 0.033, 0.053, 0.029],
        [-0.135, 0.277, s * 0.032, 0.018, 0.01],
        [-0.146, 0.308, s * 0.033, 0],
      ],
      9,
    );
    fur(
      ear,
      ink,
      [
        [-0.014, 0.085, s * 0.036, 0.075, 0.022],
        [-0.075, 0.193, s * 0.044, 0.045, 0.022],
        [-0.144, 0.305, s * 0.039, 0.002],
      ],
      8,
    );
    fur(
      ear,
      wine,
      [
        [0.005, 0.101, s * 0.052, 0.057, 0.015],
        [-0.073, 0.19, s * 0.062, 0.035, 0.01],
        [-0.131, 0.285, s * 0.047, 0.002],
      ],
      8,
    );
    fur(
      ear,
      scarlet,
      [
        [0.019, 0.089, s * 0.071, 0.035, 0.005],
        [-0.018, 0.137, s * 0.073, 0.018, 0.006],
        [-0.079, 0.203, s * 0.075, 0],
      ],
      6,
      1.7,
    );
    // Soft fur follows the folded leading edge of the ear.
    fur(
      ear,
      ivory,
      [
        [0.072, 0.049, 0.016 * s, 0.013],
        [0.029, 0.123, 0.054 * s, 0.016],
        [-0.043, 0.203, 0.054 * s, 0.012],
        [-0.141, 0.298, 0.036 * s, 0],
      ],
      7,
    );
    fur(
      ear,
      silk,
      [
        [-0.022, 0.061, 0.056 * s, 0.021],
        [-0.064, 0.116, 0.071 * s, 0.027],
        [-0.096, 0.171, 0.07 * s, 0],
      ],
      6,
    );
    // Cheek ruffs and curved vermilion stripes.
    for (let j = 0; j < 3; j++) {
      const y = 0.009 - j * 0.039;
      fur(
        h,
        j % 2 ? ivory : silk,
        [
          [0.055, y, s * 0.083, 0.043, 0.049],
          [-0.021, y - 0.021, s * 0.126, 0.059, 0.045],
          [-0.097, y - 0.035, s * 0.151, 0.048, 0.034],
          [-0.15 - 0.028 * j, y - 0.014 - j * 0.019, s * 0.161, 0.023, 0.017],
          [
            -0.19 - 0.047 * j,
            y + 0.057 - j * 0.063,
            s * (0.182 - j * 0.016),
            0,
          ],
        ],
        8,
      );
      if (j !== 1)
        fur(
          h,
          scarlet,
          [
            [0.123, y - 0.017, s * 0.121, 0],
            [0.034, y - 0.041, s * 0.162, 0.014, 0.009],
            [-0.047, y - 0.05, s * 0.17, 0.018, 0.011],
            [-0.116, y - 0.049 - j * 0.005, s * 0.183, 0],
          ],
          6,
          1.7,
        );
    }
    // A raised lid overhangs the socket and descends onto the bridge.
    fur(
      h,
      silk,
      flow([
        [-0.058, 0.123, s * 0.098, 0.009],
        [0.003, 0.103, s * 0.139, 0.017, 0.012],
        [0.062, 0.07, s * 0.145, 0.02, 0.016],
        [0.117, 0.039, s * 0.113, 0.016, 0.013],
        [0.155, 0.005, s * 0.084, 0.007],
      ]),
      8,
    );
    fur(
      h,
      wine,
      flow([
        [-0.029, 0.119, s * 0.127, 0],
        [0.011, 0.087, s * 0.153, 0.011, 0.006],
        [0.074, 0.054, s * 0.157, 0.012, 0.006],
        [0.124, 0.029, s * 0.121, 0],
      ]),
      6,
      1.7,
    );
    fur(
      h,
      ink,
      [
        [0.108, -0.031, s * 0.114, 0],
        [0.137, -0.042, s * 0.104, 0.008],
        [0.169, -0.057, s * 0.082, 0.006],
        [0.211, -0.064, s * 0.062, 0],
      ],
      6,
    );
    // Upturned red mask, a narrow black lining and golden pupils.
    fur(
      h,
      scarlet,
      [
        [-0.077, 0.139, s * 0.085, 0],
        [-0.013, 0.087, s * 0.128, 0.045, 0.011],
        [0.055, 0.048, s * 0.142, 0.043, 0.015],
        [0.106, 0.023, s * 0.127, 0.03, 0.01],
        [0.156, -0.014, s * 0.092, 0],
      ],
      8,
      1.7,
    );
    fur(
      h,
      ink,
      [
        [-0.044, 0.109, s * 0.135, 0],
        [0.022, 0.05, s * 0.157, 0.034, 0.011],
        [0.078, 0.025, s * 0.155, 0.026, 0.012],
        [0.129, 0.005, s * 0.124, 0],
      ],
      7,
      1.7,
    );
    fur(
      h,
      0xffc224,
      [
        [-0.006, 0.075, s * 0.163, 0.001],
        [0.053, 0.038, s * 0.175, 0.017, 0.008],
        [0.109, 0.01, s * 0.148, 0],
      ],
      6,
      1.7,
    );
    orb(
      h,
      0xfffeed,
      [0.067, 0.035, s * 0.179],
      [0.006, 0.012, 0.005],
      2,
      false,
    );
    fur(
      r.weapon,
      silk,
      [
        [0.147, -0.039, 0.058 * s, 0.013],
        [0.164, -0.009, 0.053 * s, 0.008],
        [0.167, 0.001, 0.053 * s, 0],
      ],
      6,
    );
    for (const x of [0.128, 0.199])
      fur(
        h,
        silk,
        [
          [x, -0.055, s * (0.154 - x * 0.46), 0.012],
          [x - 0.014, x > 0.17 ? -0.124 : -0.093, s * (0.154 - x * 0.46), 0],
        ],
        6,
      );
  }
  // Inlaid ruby forehead crest.
  fur(
    h,
    scarlet,
    [
      [0.008, 0.166, 0, 0.005, 0.013],
      [0.079, 0.149, 0, 0.021, 0.042],
      [0.137, 0.087, 0, 0.016, 0.021],
      [0.17, 0.041, 0, 0],
    ],
    7,
    1.7,
  );
  fur(
    h,
    brass,
    [
      [0.042, 0.171, 0, 0.004, 0.009],
      [0.09, 0.156, 0, 0.014, 0.027],
      [0.121, 0.124, 0, 0.002, 0.003],
    ],
    6,
    0.9,
  );
}
function throat(r: Rig) {
  const t = r.torso;
  t.position.set(0, 0, 0);
  // Tuck the belly behind the last rib. The shoulder arch grows
  // forward into the scruff and carries the jaw through its full travel.
  fur(
    t,
    silk,
    flow([
      [-0.401, 0.019, 0, 0.053, 0.06],
      [-0.323, 0.043, 0, 0.124, 0.123],
      [-0.226, 0.048, 0, 0.119, 0.13],
      [-0.124, 0.073, 0, 0.068, 0.078],
      [-0.03, 0.061, 0, 0.1, 0.111],
      [0.081, 0.038, 0, 0.145, 0.139],
      [0.179, 0.026, 0, 0.168, 0.158],
      [0.268, 0.041, 0, 0.168, 0.155],
      [0.356, 0.082, 0, 0.126, 0.117],
      [0.437, 0.092, 0, 0.071, 0.075],
    ]),
    12,
  );
  for (const s of [-1, 1]) {
    fur(
      t,
      ivory,
      flow([
        [0.094, -0.083, s * 0.101, 0.036],
        [0.057, -0.024, s * 0.128, 0.047, 0.031],
        [-0.034, 0.037, s * 0.11, 0.042, 0.027],
        [-0.12, 0.066, s * 0.068, 0.021],
        [-0.218, 0.017, s * 0.114, 0],
      ]),
      8,
    );
    // Long scythe-shaped guard hairs over a fuller undercoat.
    fur(
      t,
      silk,
      flow([
        [0.332, 0.123, s * 0.076, 0.068],
        [0.224, 0.169, s * 0.108, 0.093, 0.076],
        [0.115, 0.164, s * 0.119, 0.081, 0.057],
        [-0.007, 0.191, s * 0.117, 0.048, 0.031],
        [-0.141, 0.296, s * 0.093, 0],
      ]),
      8,
    );
    fur(
      t,
      ivory,
      [
        [0.307, 0.119, s * 0.106, 0.044],
        [0.163, 0.113, s * 0.162, 0.079, 0.052],
        [0.054, 0.121, s * 0.159, 0.047, 0.039],
        [-0.064, 0.148, s * 0.153, 0.021],
        [-0.175, 0.222, s * 0.136, 0],
      ],
      8,
    );
    fur(
      t,
      silk,
      [
        [0.263, 0.084, s * 0.113, 0.042],
        [0.139, 0.055, s * 0.171, 0.056, 0.043],
        [0.038, 0.066, s * 0.159, 0.039, 0.035],
        [-0.082, 0.116, s * 0.141, 0],
      ],
      8,
    );
    fur(
      t,
      ivory,
      [
        [0.365, 0.069, s * 0.054, 0.049],
        [0.322, -0.024, s * 0.08, 0.082, 0.068],
        [0.252, -0.133, s * 0.086, 0.072, 0.075],
        [0.192, -0.212, s * 0.047, 0.028],
        [0.086, -0.26, s * 0.035, 0],
      ],
      8,
    );
    fur(
      t,
      silk,
      [
        [0.378, 0.048, s * 0.056, 0.048],
        [0.368, -0.052, s * 0.074, 0.054],
        [0.314, -0.142, s * 0.053, 0.042],
        [0.23, -0.221, s * 0.041, 0],
      ],
      8,
    );
    for (const shift of [-0.038, 0, 0.038]) {
      fur(
        t,
        shift ? brass : wine,
        [
          [0.265 + shift, 0.202, 0, 0.02],
          [0.235 + shift, 0.152, s * 0.141, 0.023],
          [0.202 + shift, 0.059, s * 0.203, 0.022],
          [0.184 + shift, -0.026, s * 0.215, 0.026],
          [0.173 + shift, -0.116, s * 0.166, 0.022],
          [0.163 + shift, -0.178, 0, 0.017],
        ],
        8,
        shift ? 0.86 : 0.11,
      );
    }
  }
  // Bell, knot and fluttering red ties at the near shoulder.
  orb(t, wine, [0.185, -0.018, 0.211], [0.072, 0.069, 0.058], 0.38, false);
  orb(t, brass, [0.189, -0.021, 0.245], [0.055, 0.051, 0.043], 0.94, false);
  orb(t, 0xfff5b0, [0.194, -0.018, 0.28], [0.023, 0.026, 0.016], 1.7, false);
  for (let i = 0; i < 2; i++) {
    const dy = i * 0.11;
    fur(
      t,
      i ? wine : scarlet,
      flow(
        flow([
          [0.157, -0.018, 0.206, 0.025, 0.014],
          [0.041, 0.009 + dy, 0.232, 0.027, 0.011],
          [-0.117, 0.073 + dy, 0.212, 0.021, 0.007],
          [-0.274, 0.103 + dy, 0.191, 0.026, 0.008],
          [-0.461, 0.085 + dy * 1.3, 0.194, 0.016, 0.006],
          [-0.648 + i * 0.15, 0.16 + dy * 1.51, 0.203, 0],
        ]),
      ),
      6,
      2 + i * 0.1,
    );
  }
}
function legs(r: Rig) {
  for (const near of [true, false]) {
    const side = near ? 1 : -1;
    for (const fore of [true, false]) {
      const [top, mid, toe] = fore
        ? near
          ? [r.arm, r.elbow, r.hand]
          : [r.offArm, r.offElbow, r.offHand]
        : near
          ? [r.thigh, r.knee, r.foot]
          : [r.offThigh, r.offKnee, r.offFoot];
      const coat = near ? silk : mist,
        sock = near ? ink : 0x302036;
      top.position.set(
        fore ? 0.228 : -0.288,
        0.005,
        side * (fore ? 0.103 : 0.086),
      );
      mid.position.y = fore ? -0.229 : -0.22;
      toe.position.y = fore ? -0.201 : -0.184;
      // The leading legs have a long scapula and a straight pastern.
      // Behind, the stifle turns forward and the hock folds back.
      const elbow = mid.position.y,
        ankle = toe.position.y;
      const upper: Section[] = fore
        ? [
            [-0.085, 0.149, 0, 0.027, 0.034],
            [-0.037, 0.087, 0, 0.076, 0.069],
            [0, 0.012, 0, 0.104, 0.088],
            [-0.007, -0.063, 0, 0.093, 0.077],
            [-0.028, -0.132, 0, 0.059, 0.055],
            [0, elbow + 0.014, 0, 0.042, 0.044],
            [0, elbow - 0.027, 0, 0.033],
          ]
        : [
            [-0.041, 0.137, 0, 0.041, 0.048],
            [-0.037, 0.081, 0, 0.098, 0.073],
            [-0.024, 0.009, 0, 0.122, 0.087],
            [0.018, -0.062, 0, 0.11, 0.08],
            [0.044, -0.129, 0, 0.089, 0.071],
            [0.009, elbow + 0.011, 0, 0.055, 0.052],
            [0, elbow - 0.028, 0, 0.036],
          ];
      sweep(top, coat, upper, 10, 0.06, false, {
        blend: { bone: mid, weights: [0, 0, 0, 0, 0.05, 0.32, 0.78] },
      });
      fur(
        top,
        near ? ivory : mist,
        [
          [0.026, 0.057, side * 0.051, 0.037],
          [-0.038, 0.019, side * 0.07, 0.057, 0.033],
          [-0.112, 0.016, side * 0.056, 0.035],
          [-0.193, fore ? 0.094 : 0.048, side * 0.04, 0],
        ],
        8,
      );
      fur(top, coat, [
        [-0.044, -0.031, side * 0.054, 0.045],
        [-0.104, -0.065, side * 0.043, 0.04],
        [-0.172, -0.064, side * 0.031, 0],
      ]);
      const hock = fore ? 0.006 : -0.056;
      fur(
        mid,
        coat,
        [
          [0, 0.039, 0, 0.033],
          [0, -0.008, 0, fore ? 0.048 : 0.059],
          [hock * 0.52, -0.046, 0, 0.051],
          [hock, -0.089, 0, 0.041],
          [hock * 0.81, -0.123, 0, 0.024],
        ],
        9,
      );
      if (!fore)
        fur(mid, coat, [
          [-0.032, -0.048, 0, 0.032],
          [-0.059, -0.084, 0, 0.041],
          [-0.111, -0.089, 0, 0],
        ]);
      sweep(
        mid,
        sock,
        [
          [hock * 0.65, -0.07, 0, 0.032],
          [hock, -0.103, 0, 0.043],
          [hock * 0.69, -0.14, 0, 0.035],
          [0, ankle + 0.014, 0, 0.033],
          [0, ankle - 0.021, 0, 0.036],
        ],
        9,
        0.12,
        false,
        { blend: { bone: toe, weights: [0, 0, 0, 0.24, 0.69] } },
      );
      fur(
        mid,
        near ? scarlet : wine,
        [
          [hock * 0.91, -0.089, 0, 0.046],
          [hock, -0.106, 0, 0.049],
          [hock * 0.78, -0.128, 0, 0.043],
        ],
        9,
      );
      fur(
        mid,
        brass,
        [
          [hock * 0.81, -0.123, 0, 0.046],
          [hock * 0.68, -0.137, 0, 0.044],
        ],
        9,
        0.86,
      );
      fur(
        toe,
        sock,
        [
          [0, 0.026, 0, 0.026],
          [-0.008, -0.009, 0, 0.039, 0.036],
          [0.001, -0.046, 0, 0.036, 0.043],
          [0.045, -0.064, 0, 0.036, 0.058],
          [0.076, -0.067, 0, 0.024, 0.059],
        ],
        9,
      );
      for (let j = -1; j <= 1; j++) {
        const z = j * 0.039,
          x = j ? 0.092 : 0.105;
        fur(
          toe,
          near ? 0x3c2841 : sock,
          [
            [0.045, -0.051, z * 0.8, 0.019],
            [0.072, -0.063, z, 0.03, 0.024],
            [x, -0.071, z, 0.025, 0.022],
            [x + 0.016, -0.072, z, 0.014],
          ],
          7,
        );
        fur(
          toe,
          near ? ivory : mist,
          [
            [x, -0.065, z, 0.012],
            [x + 0.018, -0.069, z, 0.011],
            [x + 0.038, -0.089, z * 1.08, 0],
          ],
          6,
        );
      }
    }
  }
}

function tails(tail: Bone) {
  const widths = [
    0.111, 0.122, 0.108, 0.127, 0.108, 0.119, 0.107, 0.099, 0.104,
  ];
  const rows = 21,
    sides = 10;
  const arc: number[] = [];
  tail.position.set(-0.339, 0.043, 0);
  for (const [i, [a, b, c, d, x, y]] of plumes.entries()) {
    const profile: Section[] = [];
    for (let k = 0; k < rows; k++) {
      const u = k / (rows - 1),
        w = 1 - u;
      const m = 3 * w * w * u,
        n = 3 * w * u * u,
        end = u * u * u;
      // Each brush fills out past its midpoint and narrows to a hooked tip.
      const radius =
        0.035 * w + widths[i] * sin(PI * u) ** 1.08 * (0.5 + 0.97 * u);
      const bend = 0.076 * sin(2.6 * i + u * PI * 2.3) * sin(PI * u) ** 2;
      const tangent = Math.atan2(y, x);
      profile.push([
        a * m + c * n + x * end - bend * sin(tangent),
        b * m + d * n + y * end + bend * cos(tangent),
        (0.143 * sin(i * 2.4) + 0.045 * cos(i)) * sin(PI * u) +
          0.018 * (i - 4) * u,
        radius,
        radius * (0.75 + 0.14 * sin(PI * u)),
      ]);
      for (let j = 0; j < sides; j++) arc.push(u);
    }
    if (i === brush)
      for (const p of profile) {
        p[3] *= 1.31;
        p[4]! *= 1.19;
      }
    fur(tail, silk, profile, sides, 4 + i);
    // Short locks break up the edges and catch the light independently.
    // Each shares the underlying plume's wave coordinate at its root.
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const k = 3 + j * 4 + ((i + j + (side > 0 ? 1 : 0)) % 3);
        const locks: Section[] = [];
        const length = 0.92 + 0.16 * sin(2.53 * i + 3.13 * j + side);
        for (const [l, h, radius] of [
          [0, 0.49, 0.019],
          [1, 0.71, 0.034],
          [2, 0.84, 0.041],
          [3, 0.91, 0.037],
          [4, 1, 0.027],
          [5, 1.11, 0.018],
          [6, 1.28, 0.008],
          [7, 1.46, 0],
        ]) {
          const [x, y, z, w] = profile[k + l];
          const prev = profile[k + l - 1];
          const dx = x - prev[0],
            dy = y - prev[1];
          const offset =
            ((w * h + 0.052 * (l / 7) ** 2) * side * length) /
            Math.hypot(dx, dy);
          locks.push([
            x - dy * offset,
            y + dx * offset,
            z + 0.036 * sin(l * 0.46 + i + j),
            radius,
            radius * 0.85,
          ]);
          for (let b = 0; b < 5; b++) arc.push((k + l) / (rows - 1));
        }
        fur(tail, silk, locks, 5, 4 + i + 0.25);
      }
    }
  }
  return arc;
}

export const magic = [0xff4419, 0x1ebeff, 0xb858ff, 0x24ff9c];
function spiritMaterial(mesh: SkinnedMesh, stations: number[]) {
  const shader = mesh.material as ShaderMaterial;
  // Each plume has one longitudinal station attribute. The roots stay
  // attached to the pelvis while the last few inches curl independently.
  const dye = mesh.geometry.getAttribute("dye");
  const arc = new Float32Array(dye.count);
  let j = 0;
  for (let k = 0; k < dye.count; k++)
    if (dye.getW(k) > 3.5) arc[k] = stations[j++];
  mesh.geometry.setAttribute("tuft", new Float32BufferAttribute(arc, 1));
  shader.uniforms = {
    age: { value: 0 },
    fan: { value: 0 },
    lift: { value: 0 },
    light: { value: [0, 0, 0] },
    fire: { value: 0 },
  };
  shader.vertexShader = `
    #include <skinning_pars_vertex>
    uniform float age, fan, lift;
    attribute vec4 dye;
    attribute float tuft, cover;
    varying vec4 tone;
    varying vec3 N;
    varying vec3 point;
    varying vec2 fibre;
    void main() {
      mat4 skin=getBoneMatrix(skinIndex.x);
      if(skinWeight.y>0.)skin=skin*skinWeight.x+getBoneMatrix(skinIndex.y)*skinWeight.y;
      mat4 bone=bindMatrixInverse*skin*bindMatrix;
      vec3 p=position;
      tone=dye;
      point=p;
      fibre=vec2(tuft,cover);
      if(dye.a>3.5){
        float i=floor(dye.a)-4.;
        vec3 attach=vec3(-.339,.043,0.);
        vec3 axis=p-attach;
        // Unfurl from a single brush to a crescent of spirit fire.
        float arc=age*.44-tuft*5.7+.69*i;
        float curl=sin(arc)*tuft*(.059+.047*tuft);
        if(abs(i-${brush.toFixed(1)})>.1){
          axis.xy*=fan;
          axis.x-=tuft*(1.-fan)*fan;
          axis.z*=fan;
        } else {
          axis.y-=.26*tuft*(1.-fan);
          axis.x-=.08*tuft;
          axis.y+=sin(tuft*5.5)*.15*(1.-fan);
        }
        // Collapse every secondary lock to its root when only the
        // central brush is summoned, including its independent motion.
        float spread=abs(i-${brush.toFixed(1)})>.1?fan:1.;
        p=attach+axis;
        p.y+=spread*(curl+tuft*lift);
        p.x+=spread*tuft*tuft*cos(arc-.48)*.095;
        p.z+=spread*tuft*sin(arc*1.13)*.058;
      } else if(dye.a>1.94 && dye.a<2.2 && skinIndex.x<1.5){
        float w=max(0.,.13-p.x);
        p.y+=sin(age*.64+p.x*10.+dye.a*20.)*w*.057;
        p.z+=cos(age*.49+p.x*9.)*w*.038;
      }
      gl_Position=projectionMatrix*modelViewMatrix*bone*vec4(p,1.);
      N=normalMatrix*mat3(bone)*normal;
    }
  `;
  shader.fragmentShader = `
    uniform float age, fire, fan;
    uniform vec3 light;
    varying vec4 tone;
    varying vec3 N;
    varying vec3 point;
    varying vec2 fibre;
    void main(){
      vec3 n=normalize(N);
      float facing=dot(n,vec3(.43,.785,.439));
      float rim=1.-abs(n.z);
      float foil=dot(n,vec3(.13,.478,.867));
      vec3 gold=vec3(1.,.72,.18);
      float glow=smoothstep(.3,.91,rim);
      float coat=.32+.25*smoothstep(-.4,.25,facing)+.4*smoothstep(.14,.82,facing);
      vec3 col=tone.rgb*coat + vec3(.076,.069,.158)*(1.-facing);
      col*=1.-fibre.y*.72;
      col+=light*(.058+glow*.28);
      if(tone.a>3.5){
        float tip=fibre.x;
        float guard=sin(point.z*89.-tip*9.+tone.a)*cos(point.z*139.+tip*13.2);
        float tuft=tip+.066*n.z+.019*guard+.045*fract(tone.a);
        float hue=.43*facing+.57*foil;
        vec3 dusk=mix(vec3(.153,.086,.28),light,.14);
        vec3 frost=vec3(1.,.988,.98);
        col=mix(dusk,frost,smoothstep(-.08,.91,hue+.108*guard));
        col+=light*(.119+.35*glow);
        float plume=smoothstep(.657,.68,tuft)-smoothstep(.709,.739,tuft);
        float band=smoothstep(.615,.622,tuft)-smoothstep(.638,.645,tuft);
        vec3 flame=mix(vec3(.47,.02,.092),vec3(1.,.24,.1),smoothstep(.31,.94,hue));
        col=mix(col,flame,plume);
        col=mix(col,gold*(.45+.72*coat),band);
        col=mix(col,light*(.44+.49*coat)+.19*coat,smoothstep(.755,.86,tuft));
        col+=vec3(1.,.85,.72)*smoothstep(.85,1.,tuft);
        col+=vec3(1.,.97,.88)*smoothstep(.825,.98,foil)*.18;
        col*=1.-.38*smoothstep(.69,.97,rim);
      }else if(tone.a>1.55){
        col=tone.rgb*mix(.55+.68*coat,1.04,step(1.6,tone.a)*step(tone.a,1.78))+glow*light*.13;
      }else{
        float strand=point.y*194.+point.z*93.+point.x*31.;
        float detail=1.-smoothstep(.6,2.6,fwidth(strand));
        col*=1.+.068*sin(strand)*sin(point.z*211.+point.x*39.)*detail;
        col+=vec3(1.,.88,.46)*tone.a*.7*smoothstep(.76,.99,foil);
        col+=vec3(1.,.9,.45)*.56*smoothstep(.8,1.,n.y);
        col*=1.-.58*smoothstep(.68,.95,rim);
      }
      // Evaporate into luminous splinters instead of fading the whole rig.
      float spark=fract(sin(dot(floor(point*53.),vec3(27.4,31.8,119.7)))*32.4);
      float f=smoothstep(.0,.65,fire*(1.-.31*point.x));
      if(f>spark)discard;
      col+=f*(light+vec3(.39));
      gl_FragColor=vec4(col,1.);
    }
  `;
  return shader;
}

export type SpiritMotion = ReturnType<typeof flight>;
export function flight(
  age: number,
  ratio: number,
  slot: number,
  nine: boolean,
  reduced: boolean,
) {
  const u = clamp((age - 4) / 13);
  const rise = sin(PI * u);
  const charge = clamp(age / 4);
  const release = clamp((age - 3) / 4);
  const size = (nine ? 1.06 : 0.925) * (0.58 + 0.42 * charge);
  const nose = age < 4 ? mix(-0.19, 0, charge) : ((age - 4) / 13) * 700 * ratio;
  const x = nose - muzzleReach * size;
  const y = -0.47 - (reduced ? 0.13 : 0.42) * rise - 0.06 * charge;
  const fan = nine ? clamp((age - 3) / 6) : 0;
  const fire = max(0, 1 - age / 3.7, (age - 19) / 9);
  return {
    age,
    x,
    y,
    slot,
    nine,
    size,
    release,
    charge,
    u,
    rise,
    fan,
    fire,
    reduced,
  };
}
export function createKitsune() {
  const r = makeRig();
  r.hips.position.y = 0;
  throat(r);
  head(r);
  legs(r);
  const stations = tails(r.tail);
  finishRig(r);
  const mesh = r.root.children.find(
    (k) => k instanceof SkinnedMesh,
  )! as SkinnedMesh;
  const shader = spiritMaterial(mesh, stations);
  // The skinned tail tips extend far beyond the torso's bind sphere.
  mesh.boundingSphere!.radius = 3;
  function pose(f: SpiritMotion) {
    const { reduced, size, u, rise, age, fan, charge, release } = f;
    const t = reduced ? 11 : age;
    const thrust = reduced ? 0 : 0.25 * cos(PI * u);
    const spring = sin(PI * charge);
    const arc = reduced ? 0 : sin(PI * u * 2);
    r.root.scale.setScalar(size);
    r.root.rotation.y = -0.21 + 0.14 * release - 0.19 * rise;
    r.hips.rotation.z = thrust - 0.12 * spring + 0.041 * arc;
    r.torso.rotation.z = 0.047 * arc - 0.089 * spring;
    r.head.rotation.z = -thrust * 0.84 - 0.21 * rise + 0.062 * sin(t * 0.55);
    // Keep the end of the black nose on the damage front even as
    // the chest pitches and the head counter-rotates in the leap.
    const chest = r.hips.rotation.z + r.torso.rotation.z;
    const brow = chest + r.head.rotation.z;
    r.head.position.x =
      (muzzleReach / cos(r.root.rotation.y) +
        r.head.position.y * sin(chest) -
        noseX * cos(brow) +
        noseY * sin(brow)) /
      cos(chest);
    r.weapon.rotation.z = -0.24 * rise + 0.034 * cos(t * 0.91);
    r.hair.rotation.z = -0.17 + 0.43 * rise + 0.047 * sin(t);
    r.scarf.rotation.z = -0.057 + 0.31 * rise + 0.066 * sin(t * 0.71);
    r.tail.rotation.z = -thrust * 0.84;
    for (const near of [true, false]) {
      // Front paws reach out in sequence. The trailing rear legs first
      // extend at the hip, then fold at the hock under the landing body.
      const arm = near ? r.arm : r.offArm;
      const elbow = near ? r.elbow : r.offElbow;
      const wrist = near ? r.hand : r.offHand;
      const thigh = near ? r.thigh : r.offThigh;
      const knee = near ? r.knee : r.offKnee;
      const ankle = near ? r.foot : r.offFoot;
      const reach = sin(PI * clamp(u + (near ? -0.087 : 0.145)));
      arm.rotation.z =
        mix(-0.74, near ? -0.038 : 0.17, release) +
        reach * (near ? 0.32 : 0.82);
      elbow.rotation.z = 1.29 - 0.53 * reach + 0.12 * arc;
      wrist.rotation.z = -0.69 - 0.56 * reach - 0.34 * arc;
      const kick = sin(PI * clamp(u + (near ? 0.085 : 0.215)));
      thigh.rotation.z = 0.88 - 0.54 * release - (near ? 0.38 : 1.01) * kick;
      knee.rotation.z = -1.34 - 0.47 * spring + (near ? 0.18 : 0.65) * kick;
      ankle.rotation.z = 1.12 - 0.98 * kick - 0.26 * arc;
    }
    const rgb = magic[f.slot];
    const v = shader.uniforms;
    v.age.value = t;
    v.fire.value = f.fire;
    v.fan.value = fan;
    v.lift.value = (1 - rise) * 0.065;
    const color = v.light.value;
    color[0] = ((rgb >> 16) & 255) / 255;
    color[1] = ((rgb >> 8) & 255) / 255;
    color[2] = (rgb & 255) / 255;
  }
  return { root: r.root, pose };
}
