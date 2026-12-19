import * as T from "three";
import type { Parts } from "./models.ts";
import { sculpture } from "./sculpt.ts";
import { clasp } from "./clasp.ts";

// All six arms use the same Blender grip study. Mirror only the glove,
// the solar blade has the same cutting edge in both hands.
const tint = {
  Nappa: 0x331c30,
  Gold: 0xeaab47,
  Bone: 0xfff2c8,
  Garnet: 0xf62e11,
  Vermilion: 0xa50f15,
  Heme: 0x79132c,
};
export function gauntlet(p: Parts, s: number) {
  const hand = sculpture(clasp.mesh);
  if (s < 0) {
    hand.scale(-1, 1, 1);
    const ix = hand.index!.array;
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i];
      ix[i] = ix[i + 1];
      ix[i + 1] = a;
    }
  }
  p.add(hand, 0, 0, 0, 0);
  const { color, position } = hand.attributes;
  const c = new T.Color();
  for (const name of Object.keys(tint) as Array<keyof typeof tint>) {
    const [start, count] = clasp.layers[name];
    for (let i = start; i < start + count; i++) {
      const x = position.getX(i);
      c.setHex(tint[name]);
      if (name === "Gold") c.multiplyScalar(0.67 + 0.4 * Math.abs(x) * 10);
      color.setXYZ(i, c.r, c.g, c.b);
    }
  }
  return s;
}

const shared = new Map<number, T.BufferGeometry>();
export function gripMorph(mesh: T.Mesh, s: number) {
  const cached = shared.get(s);
  if (cached) {
    mesh.geometry.dispose();
    mesh.geometry = cached;
    mesh.updateMorphTargets();
    return;
  }
  const g = mesh.geometry;
  const { position, normal } = g.attributes;
  const size = position.count;
  const field = () => new T.BufferAttribute(new Float32Array(size * 3), 3);
  const p = [field(), field(), field(), field(), field(), field()];
  const n = [field(), field(), field(), field(), field(), field()];
  const rest = sculpture(clasp.mesh);
  const count = rest.attributes.position.count;
  for (const [j, pose] of [clasp.hook, clasp.lock].entries()) {
    const delta = atob(pose.bytes);
    const target = rest.clone();
    const dst = target.attributes.position;
    for (let i = 0; i < delta.length; i++) {
      const step = ((delta.charCodeAt(i) << 24) >> 24) * pose.scale;
      dst.array[i] += step;
      p[j].array[i] = i % 3 === 0 ? s * step : step;
    }
    target.computeVertexNormals();
    const shade = target.attributes.normal;
    for (let i = 0; i < count; i++)
      n[j].setXYZ(
        i,
        s * shade.getX(i) - normal.getX(i),
        shade.getY(i) - normal.getY(i),
        shade.getZ(i) - normal.getZ(i),
      );
    target.dispose();
  }
  rest.dispose();
  // Where the blade and forearm approach parallel, tilt the flared cuff
  // over the bracer. Taper the influence through the heel of the palm
  // while keeping the leather in contact with the shaft.
  for (let i = 0; i < count; i++) {
    const y = position.getY(i),
      z = position.getZ(i);
    const weight = T.MathUtils.smoothstep(y, 0.034, 0.094);
    const a = normal.getY(i),
      b = normal.getZ(i);
    p[4].setXYZ(i, 0, weight * y, weight * z);
    p[5].setXYZ(i, 0, -weight * z, weight * y);
    n[4].setXYZ(i, 0, weight * a, weight * b);
    n[5].setXYZ(i, 0, -weight * b, weight * a);
  }
  // Rotate the glove around the handle, never the weapon. In the same
  // draw, counter-rotate rigid sword vertices AND their normals by -roll
  // using (cos roll - 1) and sin roll as relative blend coefficients.
  for (let i = count; i < size; i++) {
    const x = position.getX(i),
      y = position.getY(i);
    p[2].setXYZ(i, x, y, 0);
    p[3].setXYZ(i, y, -x, 0);
    const a = normal.getX(i),
      b = normal.getY(i);
    n[2].setXYZ(i, a, b, 0);
    n[3].setXYZ(i, b, -a, 0);
  }
  g.morphTargetsRelative = true;
  g.morphAttributes.position = p;
  g.morphAttributes.normal = n;
  mesh.updateMorphTargets();
  shared.set(s, g);
}

const inbound = new T.Vector3(),
  inverse = new T.Quaternion();
const rolling = new WeakMap<T.Group, { mesh: T.Mesh; load: number }>();

export function claspHilt(hand: T.Group, weights: number[], load: number, dt: number) {
  let grip = rolling.get(hand);
  const fresh = !grip;
  if (!grip) {
    const mesh = hand.getObjectByName("gauntlet") as T.Mesh;
    grip = { mesh, load };
    rolling.set(hand, grip);
  }
  const mesh = grip.mesh;
  // The arm solver points the end effector along the sword. Project the
  // incoming radius and ulna into its normal plane to find the wrist crease.
  inbound.set(0, 1, 0).applyQuaternion(inverse.copy(hand.quaternion).invert());
  const angle = Math.atan2(-inbound.x, inbound.y);
  if (fresh) mesh.rotation.z = angle;
  else if (dt > 0) {
    const residual = angle - mesh.rotation.z;
    const turn = Math.atan2(Math.sin(residual), Math.cos(residual));
    const bound = dt * 22 * Math.min(1, Math.hypot(inbound.x, inbound.y) * 4);
    mesh.rotation.z += T.MathUtils.clamp(turn, -bound, bound);
    grip.load += (load - grip.load) * (1 - Math.exp(-dt * (load > grip.load ? 36 : 17)));
  }
  // Grip closes from the little finger inward. The index and the thumb
  // oppose one another in the final pose and soften last after a parry.
  const lock = T.MathUtils.smoothstep(grip.load, 0.43, 1);
  weights[0] = T.MathUtils.smoothstep(grip.load, 0, 0.51) * (1 - lock);
  weights[1] = lock;
  weights[2] = Math.cos(mesh.rotation.z) - 1;
  weights[3] = Math.sin(mesh.rotation.z);
  const tilt = 0.83 * inbound.z;
  weights[4] = Math.cos(tilt) - 1;
  weights[5] = Math.sin(tilt);
}
