import * as wasm from "./wasm.ts";
import { bindModel } from "./model-kit.ts";

wasm.ensureWasm();
const paths = wasm.foxPlumes();
export const plumes = Array.from({ length: paths.length / 6 }, (_, i) =>
  Array.from(paths.subarray(i * 6, i * 6 + 6)),
);
export const magic = Array.from(wasm.foxMagic());
export const brush = 4;

export function flight(age: number, ratio: number, slot: number, nine: boolean, reduced: boolean) {
  const [x, y, size, release, charge, u, rise, fan, fire] = wasm.foxFlight(age, ratio, nine, reduced);
  return { age, x, y, slot, nine, size, release, charge, u, rise, fan, fire, reduced };
}
export type SpiritMotion = ReturnType<typeof flight>;

export function createKitsune() {
  const { rig: r, shader } = bindModel(wasm.buildKitsune());
  const joints = [
    r.hips,
    r.torso,
    r.head,
    r.weapon,
    r.hair,
    r.scarf,
    r.tail,
    r.arm,
    r.elbow,
    r.hand,
    r.thigh,
    r.knee,
    r.foot,
    r.offArm,
    r.offElbow,
    r.offHand,
    r.offThigh,
    r.offKnee,
    r.offFoot,
  ];
  function pose(f: SpiritMotion) {
    applyPose(
      f.size,
      f.fan,
      f.fire,
      wasm.foxPose(f.age, f.u, f.charge, f.release, f.rise, f.reduced, f.slot),
    );
  }
  function applyPose(size: number, fan: number, fire: number, values: Float64Array) {
    const [age, yaw, x, lift, red, green, blue] = values;
    r.root.scale.setScalar(size);
    r.root.rotation.y = yaw;
    r.head.position.x = x;
    joints.forEach((joint, i) => (joint.rotation.z = values[i + 7]));
    const v = shader.uniforms;
    v.age.value = age;
    v.fire.value = fire;
    v.fan.value = fan;
    v.lift.value = lift;
    v.light.value = [red, green, blue];
  }
  return { root: r.root, pose, applyPose };
}
