import * as T from "three";
import { tailorCoat, Train, LoomLeg } from "./haori.ts";
import type { Parts } from "./models.ts";
import type { Suit } from "./lacquer.ts";
import type { Motion } from "./flow.ts";
import { digits, fitGlove, closeGlove, followGrip } from "./tenouchi.ts";
import { lacquered, type P3 } from "./forge.ts";
import { core, palette } from "./engine.ts";
import { Antagonists, tension, weldHinge } from "./anatomy.ts";
import { thoraxWeights, Trunk } from "./trunk.ts";

const { sin, cos, PI, max, min } = Math;
const fade = T.MathUtils.smoothstep;
type Weight = [number, number, number, number];

const vector = new T.Vector3();

// One skin palette drives the cloth and five local pairs of shape keys.
// Packing by limb avoids allocating eight mostly-empty morph textures
// across the entire garment. All actors reuse the immutable geometry.
export class Tailor {
  private bones = 0;
  private batches = new Map<
    string,
    { indices: number[]; weights: number[]; cloth: T.BufferGeometry[] }
  >();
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
    weight: (x: number, y: number, z: number, ids: Weight) => Weight,
  ) {
    anchor.updateWorldMatrix(true, false);
    for (const g of p.pieces.splice(0, count)) {
      const tissue = g.userData.tissue;
      const key = g.userData.thorax
        ? "thorax"
        : tissue
          ? "fibers-" + (tissue === "upper" ? anchor : anchor.parent!).name
          : "weave";
      let batch = this.batches.get(key);
      if (!batch) {
        batch = { indices: [], weights: [], cloth: [] };
        this.batches.set(key, batch);
      }
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        batch.weights.push(...weight(pos.getX(i), pos.getY(i), pos.getZ(i), ids));
        batch.indices.push(...ids);
      }
      g.applyMatrix4(anchor.matrixWorld);
      batch.cloth.push(g);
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
  chest(p: Parts, body: T.Group) {
    // Keep the sternum and collar pinned. The shoulder straps and adjacent
    // ribs travel around the thorax as the clavicle protracts on a reach.
    const rest = this.bone(body);
    const breath = this.bone(body, 0.34);
    const left = this.bone(body, 0.49, -0.229),
      right = this.bone(body, 0.49, 0.229);
    const rearLeft = this.bone(body, 0.45, -0.229, -0.125),
      rearRight = this.bone(body, 0.45, 0.229, -0.125);
    const ribs = {
      rest,
      breath,
      left,
      right,
      rearLeft,
      rearRight,
      pelvis: this.bone(body.parent!),
      lumbar: this.bone(body),
      leftHip: this.bone(body),
      rightHip: this.bone(body),
      neck: this.bone(body, 0.697),
    };
    body.userData.ribs = ribs;
    this.sew(p, p.pieces.length, body, [rest, breath, left, rearLeft], (x, y, z, ids) =>
      thoraxWeights(ribs, x, y, z, ids),
    );
  }
  sleeve(p: Parts, upper: T.Group, leg: boolean) {
    const base = this.bone(upper);
    const muscle = this.bone(upper, leg ? -0.29 : -0.23);
    const joint = this.bone(upper, leg ? -0.585 : -0.419);
    const parent = this.bone(upper.parent!);
    if (p.pieces[0].userData.tissue) {
      // The outer elbow follows a rounded arc. Split the turn on either
      // side of the half-angle pivot instead of stretching a sharp corner.
      const approach = this.bone(upper, leg ? -0.585 : -0.419);
      const antagonist = this.bone(upper, leg ? -0.312 : -0.19);
      const socket = this.bone(upper, leg ? -0.096 : -0.027);
      const n = p.pieces.filter((g) => g.userData.tissue).length;
      this.sew(p, n, upper, [base, muscle, antagonist, joint], (x, y, z, ids) => {
        const d = -y / (leg ? 0.585 : 0.419);
        const forward = fade(z, -0.073, 0.08);
        const outside = leg ? forward : 1 - forward;
        const zone = fade(d, leg ? 0.68 : 0.642 + 0.062 * outside, 1);
        if (zone > 0) {
          const arc = 4 * zone * (1 - zone) * (0.16 + outside * 0.76);
          ids[0] = base;
          ids[1] = approach;
          ids[2] = joint;
          ids[3] = z > 0 ? muscle : antagonist;
          const pull = (1 - arc) * (1 - zone);
          const flex = pull * (1 - fade(d, 0.62, 0.85)) * 0.92;
          return [pull - flex, arc, (1 - arc) * zone, flex];
        }
        ids[1] = muscle;
        // Regions overlap along front/back and meet at the tendons.
        // Reuse distal channels at the deltoid and gluteal attachments.
        if (d < 0.33) {
          ids[3] = socket;
          const tie =
            fade(y, -0.105, 0.087) * (leg ? 0.35 : 0.62) * (1 - fade(Math.abs(x), 0.07, 0.139));
          const cap = (1 - tie) * 0.88 * (1 - fade(d, 0.102, 0.33));
          if (d < 0.26) {
            ids[2] = parent;
            return [1 - tie - cap, 0, tie, cap];
          }
        }
        const contract = fade(d, 0.26, 0.51) * (1 - fade(d, 0.62, 0.824)) * 0.92;
        const deltoid = 0.88 * (1 - fade(d, 0.102, 0.33));
        ids[2] = antagonist;
        ids[3] = socket;
        return [1 - contract - deltoid, contract * forward, contract * (1 - forward), deltoid];
      });
      // Pin the crown of each pauldron. Its lames open away from
      // the deltoid as the arm rises but never stretch across the elbow.
      if (!leg) {
        const shield = this.bone(upper, 0.055);
        // Compress the leather facing against the deltoid, then transfer
        // the rolled edge onto the rigid outer lames.
        const lining = p.pieces.filter((g) => g.userData.padding).length;
        this.sew(p, lining, upper, [shield, base, socket, muscle], (_x, y) => {
          const hard = 0.82 * fade(y, -0.194, -0.009);
          const flex = 0.55 * (1 - fade(y, -0.212, -0.126));
          return [hard, (1 - hard) * 0.33, (1 - hard) * (0.67 - flex), (1 - hard) * flex];
        });
        this.sew(p, p.pieces.length, upper, [shield, base, 0, 0], () => [1, 0, 0, 0]);
        return { base, muscle, joint, antagonist, socket, shield, approach };
      }
      // The top of a split skirt is sewn to the belt. Only the hem
      // follows a raised knee, so the lining cannot flip above the hip.
      this.sew(p, p.pieces.length, upper, [base, parent, 0, 0], (_x, y) => {
        const belt = fade(y, -0.285, -0.044);
        return [1 - belt, belt, 0, 0];
      });
      return { base, muscle, joint, antagonist, socket, approach };
    }
    // Concentric cloth rings blend onto a half-angle pivot. Taper the
    // attachment into the pelvis or chest near the inseam / armpit.
    this.sew(p, leg ? 4 : 1, upper, [base, muscle, joint, parent], (x, y, z) => {
      const d = -y / (leg ? 0.585 : 0.419);
      const soft = fade(d, 0.08, 0.48) * (1 - fade(d, 0.52, 0.88)) * (leg ? 0.67 : 0.82);
      const hinge = fade(d, 0.72, 1.05) * (0.91 - 0.41 * fade(Math.abs(z), 0.12, 0.21));
      const tie =
        fade(y, -0.12, 0.06) * (leg ? 0.42 : 0.26) * (1 - fade(Math.abs(x), 0.08, 0.15));
      return [1 - soft - hinge - tie, soft, hinge, tie];
    });
    return { base, muscle, joint };
  }
  cuff(p: Parts, lower: T.Group, leg: boolean, joint: number, _upper: number) {
    const base = this.bone(lower);
    const muscle = this.bone(lower, leg ? -0.21 : -0.15);
    if (p.pieces[0].userData.tissue) {
      const twist = this.bone(lower, leg ? -0.472 : -0.343);
      const depart = this.bone(lower);
      const sleeve = [base, muscle, joint, twist] as Weight;
      this.sew(p, 1, lower, [...sleeve], (_x, y, z, ids) => {
        const d = -y / (leg ? 0.555 : 0.391);
        const fold = fade(y, leg ? -0.179 : -0.139 + 0.018 * fade(-z, -0.053, 0.072), 0);
        if (fold > 0) {
          const outside = fade(leg ? z : -z, -0.073, 0.08);
          const arc = 4 * fold * (1 - fold) * (0.16 + outside * 0.76);
          const pull = (1 - arc) * (1 - fold);
          const flex = pull * 0.89 * fade(d, 0.043, 0.248);
          ids[3] = depart;
          return [pull - flex, flex, (1 - arc) * fold, arc];
        }
        ids[3] = twist;
        const rotate = fade(d, 0.256, 0.944) * (1 - fold);
        const flesh =
          (1 - fold - rotate) * 0.89 * fade(d, 0.043, 0.248) * (1 - fade(d, 0.436, 0.78));
        return [1 - fold - rotate - flesh, flesh, fold, rotate];
      });
      // Pronators turn the vambrace and its cords together. The riveted
      // knee wings turn with the shin while their padded seat follows
      // the kneecap upward when the knee is folded deeply.
      const armor = p.pieces.findIndex((g) => g.userData.poleyn);
      this.sew(p, armor < 0 ? p.pieces.length : armor, lower, sleeve, (_x, y) => {
        // The projecting plate follows the point of the bending elbow.
        // The inside lip is cut shorter so the crook can close freely.
        const seat = leg ? 0 : 0.54 * fade(y, -0.129, -0.025);
        const d = -y / (leg ? 0.555 : 0.391);
        const rotate = fade(d, 0.256, 0.944);
        const wrap =
          (1 - rotate - seat) *
          (leg ? 0.234 : 0.43) *
          fade(d, 0.018, 0.224) *
          (1 - fade(d, 0.49, 0.78));
        return [1 - wrap - rotate - seat, wrap, seat, rotate];
      });
      if (armor >= 0)
        this.sew(p, p.pieces.length, lower, [base, joint, 0, 0], (_x, y) => {
          const slide = 0.54 * fade(y, -0.157, 0.078);
          return [1 - slide, slide, 0, 0];
        });
      return { calf: muscle, twist, depart };
    }
    this.sew(p, 1, lower, [base, muscle, joint, 0], (_x, y) => {
      const d = -y / (leg ? 0.555 : 0.391);
      const flex = 0.93 * fade(d, 0.08, 0.34) * (1 - fade(d, 0.49, 0.84));
      const fold = 0.86 * fade(y, -0.089, 0.02);
      return [1 - flex - fold, flex, fold, 0];
    });
    return { calf: muscle };
  }
  hand(p: Parts, wrist: T.Group, s: number, c: Suit) {
    const hand = new T.Group();
    hand.name = "glove";
    wrist.add(hand);
    const fingers: number[] = [];
    const links: T.Object3D[] = [];
    for (const {
      parent,
      pivot: [x, y, z],
    } of digits) {
      const anchor = links[parent] ?? hand;
      const id = this.bone(anchor, y, s * x, z);
      links.push(anchor.getObjectByName("thread" + id)!);
      fingers.push(id);
    }
    const heel = this.bone(hand);
    this.sew(p, 1, hand, [0, 0, 0, 0], fitGlove(p, s, c, fingers, heel));
    fingers.push(heel);
    return fingers;
  }
  coat(p: Parts, hips: T.Group, s: number, c: Suit) {
    const { guides, weights } = tailorCoat(p, c, s, ([x, y, z]) => this.bone(hips, y, x, z));
    this.sew(p, p.pieces.length, hips, [0, 0, 0, 0], weights);
    return { guides, splitTail: c.fox };
  }
  finish(p: Parts, root: T.Group) {
    let silk: T.MeshPhongMaterial | undefined;
    for (const [name, batch] of this.batches) {
      p.pieces = batch.cloth;
      const cloth = lacquered(p);
      // The sculpted sleeves and breeches use plain weave. Give their
      // folds the broad cloth lobe without affecting the armor atlas.
      if (name.startsWith("fibers-")) {
        weldHinge(cloth.geometry, batch.cloth);
        silk ??= (cloth.material as T.MeshPhongMaterial).clone();
        silk.shininess = 12;
        cloth.material = silk;
      }
      cloth.geometry.setAttribute("skinIndex", new T.Uint16BufferAttribute(batch.indices, 4));
      cloth.geometry.setAttribute("skinWeight", new T.Float32BufferAttribute(batch.weights, 4));
      cloth.name = name;
      root.add(cloth);
    }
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
  antagonist?: number;
  socket?: number;
  shield?: number;
  twist?: number;
  approach?: number;
  depart?: number;
  guides?: number[];
  splitTail?: boolean;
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
  root.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  const bind = (source: T.Mesh) => {
    const result = new T.SkinnedMesh(source.geometry, source.material);
    result.name = source.name;
    result.frustumCulled = false;
    root.remove(source);
    root.add(result);
    result.bind(skeleton, root.matrixWorld);
    return result;
  };
  const mesh = bind(cloth);
  const records = (root.userData.bindings as Binding[]).map((b) => ({
    shapes:
      b.socket !== undefined
        ? bind(root.getObjectByName("fibers-" + b.upper) as T.Mesh).morphTargetInfluences
        : undefined,
    ...b,
    top: root.getObjectByName(b.upper)!,
    hinge: root.getObjectByName(b.lower)!,
    glove: b.fingers && bones[b.fingers[0]].parent!,
    end: root.getObjectByName((b.leg ? "foot" : "hand") + b.lower.replace(/^(elbow|knee)/, ""))!,
    activation: new Antagonists(),
  }));

  const swordHand = records.find((b) => b.fingers && !b.open)?.end;
  const spine = root.getObjectByName("spine");
  const trunk = spine?.userData.ribs
    ? new Trunk(
        spine,
        bones,
        bind(root.getObjectByName("thorax") as T.Mesh).morphTargetInfluences!,
      )
    : undefined;
  const legs = records.filter((b) => b.guides).map((b) => new LoomLeg(b.top, b.hinge, b.end));
  const trains = records.map(
    (b, i) =>
      b.guides &&
      new Train(
        b.guides.map((idx) => bones[idx]),
        b.s,
        legs[i],
        legs[1 - i],
        b.splitTail,
      ),
  );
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
      trunk?.update(frame.time, effort, frame.hit || 0, dt, reset, !!frame.reduced);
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
        const swell = a[j + 9];
        if (b.antagonist !== undefined && b.socket !== undefined && b.twist !== undefined) {
          const bend = sin(Math.abs(a[j + 5]));
          if (b.approach !== undefined && b.depart !== undefined) {
            const side = 0.49 * a[j + 5];
            bones[b.approach].rotation.x = side;
            bones[b.depart].rotation.x = -side;
            const squeeze = bend * bend;
            hinge.scale.set(
              1 + (b.leg ? 0.074 : 0.026) * squeeze,
              1,
              1 + (b.leg ? 0.052 : -0.038) * squeeze,
            );
          }
          const weight = b.leg
            ? T.MathUtils.clamp(-a[j + 17] / 1.14, 0, 1) * (1 - (frame.leap || 0))
            : effort;
          const pair = b.activation;
          pair.update(
            b.leg,
            bend,
            weight,
            a[j + 7] - 1,
            b.end.quaternion,
            dt,
            reset || !!frame.reduced,
          );
          const belly = bones[b.muscle],
            opposite = bones[b.antagonist],
            cap = bones[b.socket];
          // Blender carries the local tendon relief. Keep a smaller
          // volume-preserving shortening to supplement its shape keys.
          if (b.shapes) {
            b.shapes[0] = fade(pair.front, 0.018, b.leg ? 0.161 : 0.228);
            b.shapes[1] = pair.distal;
          }
          tension(belly.scale, pair.front * (b.leg ? 0.54 : 0.31), b.leg ? 1.07 : 1.08);
          tension(opposite.scale, pair.rear, 0.94);
          belly.position.z = (b.leg ? 0.046 : 0.012) * pair.front;
          opposite.position.z = -0.074 * pair.rear;
          const lift = 1 - b.top.quaternion.x ** 2 * 2 - b.top.quaternion.z ** 2 * 2;
          tension(
            cap.scale,
            b.leg ? 0.069 * weight : 0.106 * fade(1 - lift, 0.22, 1.6) + 0.052 * effort,
            1.23,
          );
          bones[b.twist].rotation.y = pair.twist;
          const radius = bones[b.calf];
          radius.rotation.y = pair.twist * 0.291;
          tension(radius.scale, (swell - 1) * 0.36 + 0.016 * Math.abs(pair.twist), 1.053);
          if (b.leg) trunk?.hip(b.s, b.top, weight, bend);
          else if (b.shield !== undefined)
            trunk?.shoulder(b.s, b.top, bones[b.shield], effort, dt, reset || !!frame.reduced);
        } else {
          bones[b.muscle].scale.set(a[j + 7], a[j + 8], a[j + 7]);
          bones[b.calf].scale.set(swell, 1 / (swell * swell), swell);
        }
        const train = trains[i];
        if (train) {
          state[2 * i] = a[j + 11];
          state[2 * i + 1] = a[j + 12];
          train.update(dt, frame.time, reset, !!frame.reduced, a[j + 11], a[j + 14]);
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
          if (b.open && swordHand) followGrip(b.glove, swordHand, this.clasp);
          const reach = b.open ? fade(this.clasp, 0.23, 0.992) : 1;
          const opposition = b.open
            ? reach + (1 - reach) * (0.06 + 0.225 * effort)
            : 0.837 + 0.163 * effort;
          closeGlove(bones, b.fingers, b.s, opposition, 2 * (y * z - x * w));
        }
      }
    },
  };
}
