import * as T from "three";
import type { Parts } from "./models.ts";
import type { Suit } from "./lacquer.ts";
import type { Motion } from "./flow.ts";
import { lacquered, line, form, stud, surface, type P3, type Point } from "./forge.ts";
import { core, palette } from "./engine.ts";

const { sin, cos, PI, max, min } = Math;
const fade = T.MathUtils.smoothstep;
type Weight = [number, number, number, number];
const gold = 0xf4bb57,
  bronze = 0x9d6133;
const vector = new T.Vector3();

// Build one bind-pose mesh out of the pliable layers. Rivets, rigid lames,
// masks and weapons stay on their original rigid pivots. No vertex copies
// when posing or when equipping a previously forged armour set.
export class Tailor {
  private bones = 0;
  private indices: number[] = [];
  private weights: number[] = [];
  private cloth: T.BufferGeometry[] = [];
  private bone(parent: T.Object3D, y = 0, x = 0, z = 0) {
    const b = new T.Bone();
    b.position.set(x, y, z);
    b.name = "thread" + this.bones;
    parent.add(b);
    return this.bones++;
  }
  private sew(
    p: Parts,
    count: number,
    anchor: T.Object3D,
    ids: Weight,
    weight: (x: number, y: number, z: number) => Weight,
  ) {
    anchor.updateWorldMatrix(true, false);
    for (const g of p.pieces.splice(0, count)) {
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        this.indices.push(...ids);
        this.weights.push(...weight(pos.getX(i), pos.getY(i), pos.getZ(i)));
      }
      g.applyMatrix4(anchor.matrixWorld);
      this.cloth.push(g);
    }
  }
  attach(
    p: Parts,
    parent: T.Group,
    pivots: [P3, P3, P3, P3],
    weights: (x: number, y: number, z: number) => Weight,
  ) {
    const ids = pivots.map(([x, y, z]) => this.bone(parent, y, x, z)) as Weight;
    const label = parent.name === "head" ? "locket" : "plume";
    ids.forEach((id, i) => {
      parent.getObjectByName("thread" + id)!.userData.binding = label + i;
    });
    this.sew(p, p.pieces.length, parent, ids, weights);
  }
  sleeve(p: Parts, upper: T.Group, leg: boolean, dressed: boolean) {
    const base = this.bone(upper);
    const muscle = this.bone(upper, leg ? -0.29 : -0.23);
    const joint = this.bone(upper, leg ? -0.585 : -0.419);
    const parent = this.bone(upper.parent!);
    // Concentric cloth rings blend onto a half-angle pivot. Taper the
    // attachment into the pelvis or chest near the inseam / armpit.
    this.sew(p, leg ? 4 : dressed ? 2 : 1, upper, [base, muscle, joint, parent], (x, y, z) => {
      const d = -y / (leg ? 0.585 : 0.419);
      const soft = fade(d, 0.08, 0.48) * (1 - fade(d, 0.52, 0.88)) * (leg ? 0.67 : 0.82);
      const hinge = fade(d, 0.72, 1.05) * (0.91 - 0.41 * fade(Math.abs(z), 0.12, 0.21));
      const tie = fade(y, -0.12, 0.06) * (leg ? 0.42 : 0.26) * (1 - fade(Math.abs(x), 0.08, 0.15));
      return [1 - soft - hinge - tie, soft, hinge, tie];
    });
    return { base, muscle, joint };
  }
  cuff(p: Parts, lower: T.Group, leg: boolean, joint: number) {
    const base = this.bone(lower);
    const muscle = this.bone(lower, leg ? -0.21 : -0.15);
    this.sew(p, 1, lower, [base, muscle, joint, 0], (_x, y) => {
      const d = -y / (leg ? 0.555 : 0.391);
      const flex = 0.93 * fade(d, 0.08, 0.34) * (1 - fade(d, 0.49, 0.84));
      const fold = 0.86 * fade(y, -0.089, 0.02);
      return [1 - flex - fold, flex, fold, 0];
    });
    return muscle;
  }
  hand(p: Parts, wrist: T.Group, s: number, sword: boolean, hero: boolean) {
    const hand = new T.Group();
    hand.name = "glove";
    wrist.add(hand);
    const palm = this.bone(hand);
    const fingers: number[] = [];
    const hide = hero ? 0x47303a : 0x382938;
    // Offset the heel of the glove toward the knuckles. This leaves a
    // channel for the grip and keeps the lower wraps of each finger visible.
    form(
      p,
      hide,
      [
        [-0.043, 0, 0, 0, 0.052 * s],
        [-0.029, 0.019, 0.064, 0, 0.05 * s],
        [-0.005, 0.035, 0.086, 0, 0.039 * s],
        [0.024, 0.057, 0.091, 0, 0.016 * s],
        [0.053, 0.061, 0.081, -0.005],
        [0.074, 0.048, 0.061, -0.008],
        [0.086, 0.029, 0.037, -0.01],
        [0.091, 0, 0, -0.011],
      ],
      14,
    );
    {
      // A fitted copper-edged kote. The cuff rolls over the wrist
      // and the lower edge scallops between individual knuckles.
      const pad = (u: number, v: number, d = 0): P3 => {
        const a = (u - 0.5) * 2.55;
        const r = 0.074 + 0.009 * sin(PI * v) - 0.02 * v * v + d;
        return [
          s * r * cos(a),
          -0.018 + 0.086 * v + 0.006 * cos(PI * 8 * u) * (1 - v),
          0.093 * sin(a) * (1 - 0.32 * v * v),
        ];
      };
      surface(p, hero ? 0x212637 : 0x612c47, 19, 5, (u, v) => pad(u, v));
      for (const t of [0, 0.8]) surface(p, gold, 19, 1, (u, v) => pad(u, t + 0.079 * v, 0.003));
      for (let j = 0; j < 4; j++) {
        surface(p, hero ? (j % 2 ? 0x596179 : 0x838493) : bronze, 4, 5, (u, v) =>
          pad(
            0.192 + 0.206 * j + 0.062 * (u - 0.5) * sin(PI * v),
            0.04 + 0.718 * v,
            0.003 + 0.005 * sin(PI * u),
          ),
        );
      }
    }
    // The opposed thumb settles across the index finger.
    line(
      p,
      hide,
      [
        [-0.018, 0.053, -0.008, 0],
        [-0.046, 0.043, 0.02, 0.036],
        [-0.066, 0.016, 0.055, 0.03],
        [-0.064, -0.017, 0.074, 0.027],
        [-0.046, -0.044, 0.078, 0.024],
        [-0.016, -0.067, 0.057, 0.021],
        [-0.005, -0.071, 0.046, 0.014],
        [0.001, -0.071, 0.04, 0],
      ],
      s,
      9,
    );
    // Two scales cover the thumb. Tuck the edges beneath the leather
    // and leave a short contrasting welt at each joint.
    for (let i = 0; i < 2; i++) {
      const cap = (u: number, v: number, d = 0): P3 => {
        const t = 0.5 * (i + v);
        const a = (u - 0.5) * 2.19;
        const r = 0.029 + 0.008 * (1 - t) + 0.003 * sin(v * PI) + d;
        const x = 0.07 - 0.09 * (t - 0.48) ** 2;
        return [
          -s * (x + r * cos(a)),
          0.036 - 0.076 * t + 0.012 * sin(a),
          0.035 + 0.043 * t + 0.011 * sin(t * PI) + r * sin(a),
        ];
      };
      surface(p, hero ? 0x61637b : 0x89405c, 7, 5, (u, v) => cap(u, v));
      surface(p, i ? gold : bronze, 7, 1, (u, v) => cap(u, 0.79 + v * 0.12, 0.002));
    }
    stud(p, gold, -s * 0.104, 0.011, 0.059, 0.009, 0.009, 0.01);
    this.sew(p, p.pieces.length, hand, [palm, 0, 0, 0], () => [1, 0, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const z = 0.062 - i * 0.041;
      const k = this.bone(hand, -0.02, 0.06 * s, z);
      const length = [0.98, 1.04, 1, 0.9][i];
      const mid = this.bone(hand, -0.065 * length, 0.059 * s, z);
      fingers.push(k, mid);
      const knots: Point[] = [
        [0.041, 0.009, z, 0],
        [0.054, 0, z, 0.023],
        [0.063, -0.015, z, 0.025, 0.022],
        [sword ? 0.059 : 0.067, -0.037 * length, z, 0.028, 0.021],
        [sword ? 0.042 : 0.055, (sword ? -0.049 : -0.06) * length, z, 0.025, 0.02],
        [sword ? 0.021 : 0.042, (sword ? -0.057 : -0.094) * length, z, 0.023, 0.02],
        [sword ? -0.016 : 0.015, (sword ? -0.054 : -0.117) * length, z, 0.02, 0.019],
        [sword ? -0.04 : 0.002, (sword ? -0.031 : -0.123) * length, z, 0.017],
        [sword ? -0.043 : -0.003, (sword ? -0.017 : -0.124) * length, z, 0],
      ];
      line(p, hide, knots, s, 8);
      if (hero) {
        // Finger scales taper toward the interphalangeal knuckle.
        const plate = (u: number, v: number, d = 0): P3 => {
          const a = (u - 0.5) * 2.57;
          const r = (0.026 + 0.003 * sin(PI * v)) * (1 - 0.09 * v) + d;
          return [
            s * (0.066 + 0.006 * sin(PI * v) - (sword ? 0.016 * v ** 2 : 0) + r * cos(a)),
            -0.016 - (sword ? 0.034 : 0.043) * length * v - 0.006 * cos(a),
            z + r * sin(a) * 0.78,
          ];
        };
        surface(p, 0x636678, 6, 4, (u, v) => plate(u, v));
        surface(p, gold, 6, 1, (u, v) => plate(u, 0.78 + 0.12 * v, 0.002));
      }
      stud(p, i === 0 ? gold : bronze, 0.072 * s, -0.027, z, 0.012, 0.018, 0.016);
      this.sew(p, p.pieces.length, hand, [palm, k, mid, 0], (x, y) => {
        const base = fade(y, -0.033, 0.007);
        const tip = (1 - base) * max(fade(-y, 0.048, 0.081), fade(-x * s, -0.056, -0.01));
        return [base, 1 - base - tip, tip, 0];
      });
    }
    return fingers;
  }
  // The two skirts are cut on a bias. Multiple rails share one weight
  // field, including the return on the hem, threadwork and the lining.
  coat(p: Parts, hips: T.Group, s: number, c: Suit) {
    const waist = this.bone(hips);
    const panel = this.bone(hips, 0, s * 0.163, -0.135);
    const train = this.bone(hips, -0.27, s * 0.24, -0.25);
    const shape = (u: number, v: number, pad = 0): P3 => {
      const a = u * 1.92 + 0.031 + 0.109 * v;
      const pleat = 0.019 * sin(19 * u + 0.95 * v) + 0.009 * sin(35 * u - 1.6 * v);
      const radius = 0.286 + (0.14 + 0.096 * sin(u * PI)) * v + pleat + pad;
      const end = 0.82 - 0.36 * u + 0.092 * sin(u * PI * 1.3) + 0.022 * cos(u * 21);
      return [
        s * (sin(a) * radius + 0.037 * v * v),
        0.061 - v * end,
        -cos(a) * (0.227 + pleat + 0.204 * v + pad) - 0.135 * v * v,
      ];
    };
    surface(p, c.hero ? 0x252338 : 0x531e3e, 32, 12, shapeNoIndex, true);
    function shapeNoIndex(u: number, v: number) {
      return shape(u, v);
    }
    surface(p, c.silk, 32, 2, (u, v) => shape(u, 0.86 + v * 0.14, 0.002));
    for (const t of [0.843, 0.899, 0.98])
      surface(p, t === 0.899 ? bronze : gold, 32, 1, (u, v) => shape(u, t + v * 0.013, 0.006));
    for (const edge of [0, 0.978])
      surface(p, gold, 2, 12, (u, v) => shape(edge + u * 0.022, v, 0.005));
    surface(p, bronze, 32, 1, (u, v) => shape(u, 1, -v * 0.016));
    // Crane feathers, in paired arcs on the back of the split robe.
    for (let i = 0; i < 6; i++) {
      const start = 0.061 + 0.126 * i;
      const at = (t: number, w: number) =>
        shape(
          start + 0.222 * t - 0.043 * t * t + w,
          0.784 - 0.29 * t - 0.037 * i + 0.08 * sin(PI * t),
          0.009,
        );
      surface(p, i % 2 ? 0xb98144 : 0xecc888, 2, 9, (u, v) =>
        at(v, (u - 0.5) * 0.092 * sin(PI * v) ** 0.7),
      );
      surface(p, 0x2a2130, 1, 7, (u, v) => at(v, (u - 0.5) * 0.02));
    }
    for (let j = 0; j < 8; j++) {
      const [x, y, z] = shape(0.09 + 0.117 * j, 0.928, 0.009);
      stud(p, gold, x, y, z, 0.008);
    }
    this.sew(p, p.pieces.length, hips, [waist, panel, train, 0], (_x, y) => {
      const pin = fade(y, -0.135, 0.048),
        tail = fade(-y, 0.235, 0.72);
      return [pin, 1 - pin - tail, tail, 0];
    });
    return { panel, train };
  }
  finish(p: Parts, root: T.Group) {
    p.pieces = this.cloth;
    const cloth = lacquered(p);
    cloth.geometry.setAttribute("skinIndex", new T.Uint16BufferAttribute(this.indices, 4));
    cloth.geometry.setAttribute("skinWeight", new T.Float32BufferAttribute(this.weights, 4));
    cloth.name = "weave";
    root.add(cloth);
  }
}

type Binding = {
  upper: string;
  lower: string;
  leg: boolean;
  s: number;
  base: number;
  muscle: number;
  joint: number;
  calf: number;
  panel?: number;
  train?: number;
  fingers?: number[];
  open?: boolean;
};
export function bindWeave(root: T.Group) {
  const cloth = root.getObjectByName("weave") as T.Mesh | undefined;
  if (!cloth) return;
  const bones: T.Bone[] = [];
  root.traverse((o) => {
    if (o instanceof T.Bone && o.name.startsWith("thread")) bones[Number(o.name.slice(6))] = o;
  });
  const records = (root.userData.bindings as Binding[]).map((b) => ({
    ...b,
    top: root.getObjectByName(b.upper)!,
    hinge: root.getObjectByName(b.lower)!,
    glove: b.fingers && bones[b.fingers[0]].parent!,
  }));
  const mesh = new T.SkinnedMesh(cloth.geometry, cloth.material);
  mesh.name = "weave";
  mesh.frustumCulled = false;
  root.remove(cloth);
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(bones));
  const state = new Float64Array(records.length * 2);
  let last = NaN;
  const previous = new T.Vector3();
  let facing = 0;
  return {
    mesh,
    clasp: 0,
    update(frame: Motion) {
      const reset = Number.isNaN(last) || frame.time < last || frame.time - last > 0.16;
      const dt = reset ? 0 : Math.min(0.068, frame.elapsed ?? frame.time - last);
      const parent = root.parent ?? root;
      const speed = dt
        ? min(1, vector.subVectors(parent.position, previous).length() / dt / 16)
        : 0;
      previous.copy(parent.position);
      const arc = parent.rotation.y - facing;
      const turn = dt ? T.MathUtils.clamp(Math.atan2(sin(arc), cos(arc)) / (dt * 16), -1, 1) : 0;
      facing = parent.rotation.y;
      last = frame.time;
      const a = palette;
      for (let i = 0; i < records.length; i++) {
        const b = records[i],
          j = i * 18;
        b.top.quaternion.toArray(a, j);
        a[j + 4] = b.hinge.rotation.x;
        a[j + 10] = b.s;
        a[j + 11] = state[2 * i];
        a[j + 12] = state[2 * i + 1];
      }
      const effort = max(
        frame.wind || 0,
        frame.blocking || 0,
        frame.clash || 0,
        sin((frame.attack || 0) * PI),
        frame.hit || 0,
      );
      core.deform(
        records.length,
        dt,
        1 - (frame.leap || 0),
        effort,
        frame.reduced ? 0 : speed,
        turn,
      );
      for (let i = 0; i < records.length; i++) {
        const b = records[i],
          j = i * 18;
        const hinge = bones[b.joint];
        hinge.rotation.x = a[j + 5];
        hinge.scale.set(1, 1, a[j + 6]);
        bones[b.muscle].scale.set(a[j + 7], a[j + 8], a[j + 7]);
        const swell = a[j + 9];
        bones[b.calf].scale.set(swell, 1 / (swell * swell), swell);
        if (b.panel !== undefined && b.train !== undefined) {
          state[2 * i] = a[j + 11];
          state[2 * i + 1] = a[j + 12];
          bones[b.panel].rotation.set(a[j + 11] * 0.6, -a[j + 14], 0.6 * a[j + 14]);
          bones[b.train].rotation.set(a[j + 13], -a[j + 14] * 1.5, a[j + 14]);
        }
        if (b.fingers && b.glove) {
          // The weapon fixes the hilt axis, but the glove must meet the
          // arriving forearm. Project elbow +Y onto the plane normal to
          // the grip and roll only the skin around it. Hold the previous
          // angle when the forearm is nearly parallel to the blade.
          const { x, y, z, w } = b.glove.parent!.quaternion;
          const px = 2 * (x * y + z * w);
          const py = 1 - 2 * (x * x + z * z);
          const roll = b.glove.rotation.z;
          const delta = Math.atan2(-px, py) - roll;
          const limit = reset ? PI : 20 * dt * fade(px * px + py * py, 0.016, 0.17);
          b.glove.rotation.z += T.MathUtils.clamp(
            Math.atan2(sin(delta), cos(delta)),
            -limit,
            limit,
          );
          // The support hand gathers from the little finger to the
          // forefinger and lets go in the opposite order. Use exactly
          // the same reach as the wrist solver so a cancelled overhead
          // strike cannot close a glove in empty space.
          for (let n = 0; n < 8; n++) {
            const digit = n >> 1;
            const curl = b.open ? fade(this.clasp, 0.56 - 0.098 * digit, 0.998 - 0.043 * digit) : 0;
            const loose = b.open ? (0.075 + effort * 0.2) * (1 + digit * 0.12) : a[j + 15] * 0.34;
            const angle = n % 2 === 1 ? 0.993 + 0.034 * digit : 0.328 + 0.043 * digit;
            const flex = loose * (n % 2 === 1 ? 1.75 : 1);
            bones[b.fingers[n]].rotation.z = -b.s * (flex + (angle - flex) * curl);
          }
        }
      }
    },
  };
}
