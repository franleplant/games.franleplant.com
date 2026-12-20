import { Bone, MathUtils, Quaternion, Vector3 } from "three";

// The arm solver targets the grip centre. The carpus is behind the grip,
// outside the rod and brass ferrule. Re-seat the forearm on that surface
// while keeping the solved hand (and both contact markers) fixed in space.
export function grip(upper: Bone, elbow: Bone, hand: Bone, moth: boolean) {
  const h0 = hand.position.clone(),
    e0 = elbow.position.clone();
  const solved = new Quaternion(),
    palm = new Quaternion(),
    hinge = new Quaternion();
  const prior = new Quaternion(),
    arc = new Quaternion(),
    rotation = new Quaternion();
  const e = new Vector3(),
    next = new Vector3(),
    tangent = new Vector3(),
    seat = new Vector3(),
    delta = new Vector3();
  const gripPoint = new Vector3(),
    dir = new Vector3(),
    from = new Vector3();
  const palmRadius = moth ? 0.151 : 0.166;
  let adjusted = false,
    last = -1;
  const path = new Vector3();
  function release() {
    if (!adjusted) return;
    upper.quaternion.copy(prior);
    elbow.quaternion.copy(hinge);
    elbow.position.copy(e0);
    hand.position.copy(h0);
    hand.quaternion.copy(palm);
    adjusted = false;
  }
  function adjust(time: number, dt: number) {
    prior.copy(upper.quaternion);
    hinge.copy(elbow.quaternion);
    palm.copy(hand.quaternion);
    adjusted = true;
    // Work relative to the sword. +Z is the blade, -Z the pommel.
    solved.copy(prior).multiply(hinge).multiply(palm);
    e.copy(h0).negate().applyQuaternion(arc.copy(palm).invert());
    gripPoint.copy(e0).applyQuaternion(prior).sub(delta.copy(e).applyQuaternion(solved));
    const radius = Math.hypot(e.x, e.y);
    const azimuth = Math.atan2(e.y, e.x);
    // Transport the previous radial direction in torso space. Near a
    // fully extended thrust its projection would otherwise flip sign.
    tangent.copy(path).applyQuaternion(arc.copy(solved).invert());
    let pole = Math.atan2(tangent.y, tangent.x);
    const diff = azimuth - pole,
      gap = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (!dt || last < 0 || time < last || time - last > 0.25) pole = azimuth;
    else {
      const limit = dt * 21;
      const turn = MathUtils.clamp(gap, -limit, limit);
      pole += turn + (gap - turn) * MathUtils.smoothstep(radius, 0.032, 0.236);
    }
    last = time;
    tangent.set(Math.cos(pole), Math.sin(pole), 0);
    path.copy(tangent).applyQuaternion(solved);
    // A shallow conical clearance zone accommodates the widening cuff.
    // Outside that zone the authored elbow follows the original arc.
    const min = moth ? 0.256 : 0.28;
    const extent = Math.max(min, radius);
    next.copy(tangent).multiplyScalar(extent);
    next.z = Math.sign(e.z) * Math.sqrt(Math.max(0, h0.y * h0.y - extent * extent));

    // Only change the upper arm's swing. Retain the authored twist on
    // both limb segments so the raised outside guard keeps facing out.
    delta.copy(next).applyQuaternion(solved).add(gripPoint);
    delta.clampLength(-e0.y - 0.027, -e0.y + 0.029);
    next.copy(delta).sub(gripPoint).applyQuaternion(arc.copy(solved).invert());
    // At the reach limit the arm-length clamp also changes the projected
    // wrist direction. Recompute it before placing the asymmetric cuff.
    tangent.set(next.x, next.y, 0);
    const radial = tangent.length();
    const support = 1 - MathUtils.smoothstep(radial, min - 0.094, min + 0.017);
    seat
      .copy(tangent)
      .normalize()
      .multiplyScalar(palmRadius + (moth ? 0.065 : 0.052) * support);
    seat.z = (0.024 * next.z) / -h0.y;
    dir.subVectors(next, seat).normalize();
    from.copy(e0).applyQuaternion(prior).normalize();
    elbow.position.set(0, -delta.length(), 0);
    upper.quaternion.premultiply(arc.setFromUnitVectors(from, delta.normalize()));
    rotation.copy(prior).multiply(hinge);
    from.set(0, 1, 0).applyQuaternion(rotation);
    dir.applyQuaternion(solved).normalize();
    rotation.premultiply(arc.setFromUnitVectors(from, dir));
    elbow.quaternion.copy(upper.quaternion).invert().multiply(rotation);
    hand.quaternion.copy(rotation).invert().multiply(solved);
    hand.position.copy(next).negate().applyQuaternion(hand.quaternion);
  }
  return { release, adjust };
}
