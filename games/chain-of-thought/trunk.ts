import * as T from "three";
import { cuirasses } from "./torso-sculpt.ts";
import { sculpture } from "./sculpt.ts";
import type { Parts } from "./models.ts";
import type { Suit } from "./lacquer.ts";

const { smoothstep: smooth } = T.MathUtils;
type Layer = keyof typeof cuirasses.ronin;

// Both halves share the center sternum and spine. Split the artist's
// contraction there, with overlap to avoid a hard seam under a one-arm cut.
function loadKeys(g: T.BufferGeometry, data: string) {
  const delta = atob(data);
  const position = g.getAttribute("position") as T.BufferAttribute;
  if (delta.length !== position.array.length) throw Error("Torso morph size mismatch");
  const normal = g.getAttribute("normal") as T.BufferAttribute;
  const scratch = new T.BufferGeometry().setIndex(g.index);
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [];
  g.morphAttributes.normal = [];
  for (const side of [-1, 1]) {
    const flex = position.clone();
    for (let i = 0; i < flex.count; i++) {
      const blend = smooth(side * position.getX(i), -0.098, 0.098);
      for (let j = i * 3; j < i * 3 + 3; j++)
        flex.array[j] += (blend * ((delta.charCodeAt(j) << 24) >> 24)) / 2048;
    }
    scratch.setAttribute("position", flex);
    scratch.computeVertexNormals();
    const direction = scratch.getAttribute("normal").clone() as T.BufferAttribute;
    for (let j = 0; j < flex.array.length; j++) {
      flex.array[j] -= position.array[j];
      direction.array[j] -= normal.array[j];
    }
    g.morphAttributes.position.push(flex);
    g.morphAttributes.normal.push(direction);
  }
  scratch.dispose();
}

export function cuirass(p: Parts, c: Suit) {
  const panels = c.fox ? cuirasses.fox : cuirasses.ronin;
  const colors: Record<Layer, number> = {
    Fabric: c.fox ? 0x64213d : 0x232a44,
    Plate: c.fox ? 0x91264a : c.shell,
    Edge: 0xd89b56,
    Crest: c.fox ? 0xffead2 : 0xffefcb,
    Piping: c.silk,
    Lining: c.fox ? 0x251328 : 0x161b32,
    Gem: c.trim,
  };
  for (const layer of Object.keys(panels) as Layer[]) {
    const { rest, load } = panels[layer];
    const g = sculpture(rest);
    loadKeys(g, load);
    p.add(g, colors[layer], 0, 0, 0);
    g.userData.thorax = true;
    const { uv, position, color } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      const grain = layer === "Fabric" ? 0.135 * Math.cos(16 * y + 16 * Math.abs(x) + 10 * z) : 0;
      const sheen =
        layer === "Edge" ? 0.93 + 0.33 * smooth(y, 0.22, 0.38) : layer === "Plate" ? 1.16 : 1;
      const shade =
        layer === "Gem"
          ? 3.68
          : sheen *
            (0.65 + 0.31 * smooth(y, 0.16, 0.44) + grain) *
            (1 - 0.26 * smooth(Math.abs(x), 0.17, 0.34));
      // Tint the hammered plate where it rolls under the armpit and
      // brighten the upper facets of the exposed mother-of-pearl.
      const flank =
        layer === "Plate" ? smooth(Math.abs(x), 0.184, 0.362) * smooth(y, 0.082, 0.338) : 0;
      const pearl = layer === "Crest" ? smooth(y, 0.327, 0.58) : 0;
      color.setXYZ(
        i,
        color.getX(i) * shade * (1 - 0.56 * flank + 0.21 * pearl),
        color.getY(i) * shade * (1 - 0.48 * flank + 0.22 * pearl),
        color.getZ(i) * shade * (1 - 0.28 * flank + 0.42 * pearl),
      );
      uv.setXY(i, 0.5 + x * 0.82 + z * 0.36, 0.12 + y * 0.91 + 0.14 * x);
    }
    if (layer === "Fabric") g.userData.detail = true;
  }
}

// Spine and hips rotate independently. Set a half-angle lumbar joint
// between them so the abdominal cloth cannot twist straight through the
// belt. At the ribs the two weight fields split again, front and back.
type Ribs = {
  pelvis: number;
  lumbar: number;
  rest: number;
  breath: number;
  left: number;
  right: number;
  rearLeft: number;
  rearRight: number;
  leftHip: number;
  rightHip: number;
  neck?: number;
};
type Weights = [number, number, number, number];
export function thoraxWeights(
  ribs: Ribs,
  x: number,
  y: number,
  z: number,
  ids: Weights,
): Weights {
  const { pelvis, lumbar, rest, breath } = ribs;
  if (ribs.neck !== undefined && y > 0.674) {
    ids[0] = rest;
    ids[1] = ribs.neck;
    const lift = smooth(y, 0.674, 0.893) * (1 - smooth(Math.hypot(x, z), 0.106, 0.247));
    return [1 - lift, lift, 0, 0];
  }
  if (y < 0.265) {
    ids[0] = pelvis;
    ids[1] = lumbar;
    ids[2] = rest;
    ids[3] = x > 0 ? ribs.rightHip : ribs.leftHip;
    const belt = 1 - smooth(y, 0.058, 0.167);
    const upper = smooth(y, 0.141, 0.265);
    const flank = smooth(Math.abs(x), 0.087, 0.246) * 0.87;
    return [belt, (1 - upper - belt) * (1 - flank), upper, (1 - upper - belt) * flank];
  }
  ids[0] = rest;
  ids[1] = breath;
  ids[2] = x > 0 ? ribs.right : ribs.left;
  ids[3] = x > 0 ? ribs.rearRight : ribs.rearLeft;
  const band = smooth(y, 0.265, 0.46) * (1 - smooth(y, 0.568, 0.724));
  const reach = band * smooth(Math.abs(x), 0.067, 0.32);
  const behind = smooth(-z, -0.082, 0.104);
  const rib = (band - reach) * 0.85;
  return [1 - reach - rib, rib, reach * (1 - behind), reach * behind];
}

const { sin, abs } = Math;
const { clamp } = T.MathUtils;
export class Trunk {
  private bones: T.Bone[];
  private spine: T.Object3D;
  private ribs: Ribs;
  private load: number[];
  private extension = [0, 0];
  private support = [0, 0];
  private inverse = new T.Quaternion();
  private breath = 0;
  private recoil = 0;
  private head?: T.Object3D;
  private cervical = new T.Quaternion();
  private target = new T.Quaternion();
  private drift = 0;

  constructor(spine: T.Object3D, bones: T.Bone[], load: number[]) {
    this.bones = bones;
    this.spine = spine;
    this.ribs = spine.userData.ribs;
    this.load = load;
    this.head = spine.getObjectByName("head");
  }

  update(
    time: number,
    effort: number,
    hit: number,
    dt: number,
    reset: boolean,
    reduced: boolean,
  ) {
    const lumbar = this.bones[this.ribs.lumbar];
    const turn = this.inverse.copy(this.spine.quaternion).invert();
    lumbar.quaternion.identity().slerp(turn, 0.5);
    // The girdle tightens on impact but takes longer to release.
    const rate = reset || reduced ? 1 : 1 - Math.exp(-dt * (hit > this.recoil ? 46 : 13));
    this.recoil += rate * (hit - this.recoil);
    const breathe = reduced ? 0 : sin(time * 3.6) * 0.022;
    this.breath = breathe * (1 - 0.64 * effort);
    const cage = this.bones[this.ribs.breath];
    const rise = this.breath + 0.013 * effort - 0.033 * this.recoil;
    cage.position.y = 0.34 + 0.36 * rise;
    cage.scale.set(1 + rise * 0.61, 1 - rise * 0.26, 1 + rise * 1.32);
    // Blending two rotations would otherwise narrow the waist on twists.
    const widening = 0.14 * turn.y ** 2;
    lumbar.scale.set(1 + widening - 0.24 * rise, 1, 1 + widening - 0.41 * rise);
    // Pivot from C7. The head keeps its solved gaze as the neck catches
    // the deceleration of the chest and the fibers wind into the collar.
    if (this.head && this.ribs.neck !== undefined) {
      const neck = this.bones[this.ribs.neck];
      const settle = reset || reduced ? 1 : 1 - Math.exp(-21 * dt);
      this.target.identity().slerp(this.head.quaternion, 0.52);
      this.cervical.slerp(this.target, settle);
      this.drift += (0.018 * effort - 0.044 * this.recoil - this.drift) * settle;
      neck.quaternion.copy(this.cervical);
      neck.position.set(0, 0.697 + rise * 0.61, this.drift * 0.44);
      this.head.position
        .set(0, 0.223, this.drift * 0.56)
        .applyQuaternion(this.cervical)
        .add(neck.position);
    }
  }

  // The external oblique on the driving side connects a loaded hip to
  // the opposite shoulder. The raised thigh shortens the abdomen above it.
  hip(s: number, thigh: T.Object3D, support: number, bend: number) {
    const n = s > 0 ? 1 : 0;
    const { x, y, z, w } = thigh.quaternion;
    const swing = -2 * (y * z + x * w);
    const lift = smooth(swing, 0.19, 0.94);
    const push = support * (0.45 + 0.55 * bend);
    this.support[n] = push;
    const flank = this.bones[s > 0 ? this.ribs.rightHip : this.ribs.leftHip];
    const lumbar = this.bones[this.ribs.lumbar];
    flank.quaternion.copy(lumbar.quaternion);
    flank.position.set(s * 0.008 * push, 0.012 * lift, -0.009 * lift);
    flank.scale.set(
      lumbar.scale.x + 0.037 * lift,
      1 - 0.081 * lift,
      lumbar.scale.z + 0.046 * push,
    );
  }

  shoulder(
    s: number,
    arm: T.Object3D,
    shield: T.Bone,
    effort: number,
    dt: number,
    reset: boolean,
  ) {
    const n = s > 0 ? 1 : 0;
    const chest = this.bones[s > 0 ? this.ribs.right : this.ribs.left];
    const back = this.bones[s > 0 ? this.ribs.rearRight : this.ribs.rearLeft];
    const d = arm.position,
      protract = clamp(d.z, -0.085, 0.098),
      shrug = clamp(d.y - 0.539, -0.09, 0.11),
      inward = clamp(s * d.x - 0.341, -0.085, 0.048);
    const { x, y, z, w } = arm.quaternion;
    const reach = -2 * (x * w + y * z);
    const elevation = smooth(2 * (x * x + z * z), 0.48, 1.66);
    // Pectoral loading depends on the solved reach, even for the unarmed
    // support hand. The opposite shoulder draws its scapula back on guard.
    const drive = smooth(protract * 6.7 + reach * 0.41 - inward * 4, -0.046, 0.87);
    const pressure = clamp(
      0.21 * drive +
        0.12 * elevation +
        effort * (0.19 + 0.58 * drive + 0.17 * this.support[1 - n]) +
        0.31 * this.recoil,
      0,
      1,
    );
    const speed = pressure > this.load[n] ? 45 : 18;
    this.load[n] += (pressure - this.load[n]) * (reset ? 1 : 1 - Math.exp(-speed * dt));
    const follow = reset ? 1 : 1 - Math.exp(-28 * dt);
    this.extension[n] += (protract - this.extension[n]) * follow;
    const glide = this.extension[n];
    // The pauldron hinge eases outward over a rising deltoid. Keep the
    // attack side of the rim delayed on a quick change of direction.
    const cap = shield.rotation;
    const catchUp = reset ? 1 : 1 - Math.exp(-32 * dt);
    const open = 0.113 * elevation + 0.052 * drive;
    cap.set(
      cap.x + (0.09 * reach - cap.x) * catchUp,
      cap.y + (-s * glide * 1.03 - cap.y) * catchUp,
      cap.z + (s * open - cap.z) * catchUp,
    );
    shield.position.y = 0.055 + 0.065 * abs(cap.z);
    shield.position.x = 0.054 * cap.z;
    chest.position.set(s * (0.229 + 0.68 * inward), 0.49 + 0.69 * shrug, protract * 0.54);
    chest.rotation.set(
      -0.073 * elevation,
      -s * protract * 2.14,
      s * (0.46 * shrug + 0.064 * elevation),
    );
    chest.scale.set(1 - 0.034 * drive, 1 + this.breath * 0.5, 1 + this.breath + 0.032 * drive);
    back.position.set(
      s * (0.229 + 0.52 * inward + 0.37 * glide),
      0.45 + 0.58 * shrug + 0.019 * elevation,
      -0.125 + glide * 0.39,
    );
    back.rotation.set(
      0.06 * elevation,
      -s * glide * 3.22,
      s * (0.78 * shrug + 0.128 * elevation),
    );
    const squeeze = smooth(-glide, -0.018, 0.056);
    back.scale.set(
      1 - 0.054 * squeeze,
      1 + 0.06 * elevation,
      1 + this.breath + 0.14 * squeeze + 0.054 * abs(reach),
    );
  }
}
