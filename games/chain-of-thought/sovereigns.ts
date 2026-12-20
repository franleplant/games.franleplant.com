import * as T from "three";
import { grip } from "./grip.ts";
import { sculpts } from "./throne-sculpt.ts";
import { sculpture } from "./sculpt.ts";
import type { Motion } from "./flow.ts";
import type { Sovereign, Throne } from "./throne.ts";
type Surface = (typeof sculpts)["moth"]["coat"];
const cache = new Map<Surface, T.BufferGeometry>();
const lacquer = new T.MeshPhongMaterial({
  vertexColors: true,
  side: T.DoubleSide,
  shininess: 52,
});
const inlay = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });

// The three echoes originate under alternate bells, then on the centre
// line. A single toll also uses the two-handed downstroke.
export function bellSide(phrase?: Throne) {
  return phrase?.move === "quake" && phrase.peal ? (phrase.next === 2 ? -1 : 1) : 0;
}

// Blender exports a separate primitive per material. Restore continuity
// where the glazed stripe and its base meet on the same curved panel.
// Coincident hard bevels and the two sides of a membrane keep their normals.
function softenSeams(g: T.BufferGeometry) {
  const { position, normal } = g.attributes;
  const byPoint = new Map<number, number>();
  const a = new T.Vector3(),
    b = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const key =
      (position.getX(i) * 2 ** 34 + position.getY(i) * 2 ** 17 + position.getZ(i)) * 16384;
    const previous = byPoint.get(key);
    if (previous === undefined) {
      byPoint.set(key, i);
      continue;
    }
    a.fromBufferAttribute(normal, i);
    b.fromBufferAttribute(normal, previous);
    if (a.dot(b) < 0.69) continue;
    a.add(b).normalize();
    normal.setXYZ(i, a.x, a.y, a.z);
    normal.setXYZ(previous, a.x, a.y, a.z);
  }
}

function piece(data: Surface) {
  const cached = cache.get(data);
  if (cached) return cached;
  const g = sculpture(data.mesh),
    n = g.attributes.position.count;
  const palette = new Uint16Array(4 * n),
    weights = new Float32Array(4 * n);
  const map = atob(data.bones);
  let j = 0;
  for (let i = 0; i < map.length; i += 4) {
    const num = map.charCodeAt(i),
      first = map.charCodeAt(i + 1),
      second = map.charCodeAt(i + 2),
      t = map.charCodeAt(i + 3) / 255;
    for (let k = 0; k < num; k++, j += 4) {
      palette[j] = first;
      palette[j + 1] = second;
      weights[j] = t;
      weights[j + 1] = 1 - t;
    }
  }
  if (j !== 4 * n) throw Error("Skin does not cover the sculpt");
  const rgb = new Float32Array(n * 3),
    c = new T.Color(),
    recess = new Float32Array(n);
  softenSeams(g);
  const cavity = atob(data.cavity);
  if (cavity.length !== Math.ceil(n / 2)) throw Error("Missing sculpt occlusion");
  const finish = new Uint8Array(2 * n);
  let cursor = 0;
  for (let i = 0; i < data.colors.length; i += 4) {
    c.setHex(data.colors[i + 1]);
    for (; cursor < data.colors[i]; cursor++) {
      c.toArray(rgb, cursor * 3);
      finish[cursor * 2] = data.colors[i + 2];
      finish[cursor * 2 + 1] = data.colors[i + 3];
      const sample = (cavity.charCodeAt(cursor >> 1) >> ((cursor % 2) * 4)) & 15;
      recess[cursor] = Math.min(
        1,
        sample / 15 + 0.124 * Math.max(0, -g.attributes.normal.getY(cursor)),
      );
    }
  }
  g.setAttribute("color", new T.BufferAttribute(rgb, 3));
  g.setAttribute("finish", new T.BufferAttribute(finish, 2, true));
  g.setAttribute("recess", new T.BufferAttribute(recess, 1));
  g.setAttribute("skinIndex", new T.BufferAttribute(palette, 4));
  g.setAttribute("skinWeight", new T.BufferAttribute(weights, 4));
  cache.set(data, g);
  return g;
}

// The cuff ends in a short, four-ring section of the Blender mesh. Linear
// interpolation between a rotating fist and the elbow can fold its walls
// together. Keep the two cuff rings on the sleeve and articulate the two
// distal rings along the carpus, independent of the sword's axial roll.
function carpus(bones: T.Bone[], elbow: T.Bone, hand: T.Bone, surfaces: T.BufferGeometry[]) {
  const proximal = bones.indexOf(elbow),
    distal = bones.indexOf(hand);
  function ring(y: number) {
    const bone = new T.Bone();
    bone.name = "carpus-" + hand.name + "-" + y;
    bone.position.y = hand.position.y + y;
    bones.push(bone);
    elbow.add(bone);
    return bone;
  }
  const mid = ring(0.05),
    end = ring(0);
  for (const {
    attributes: { skinIndex, skinWeight },
  } of surfaces) {
    for (let i = 0; i < skinIndex.count; i++) {
      const a = skinIndex.getX(i),
        b = skinIndex.getY(i);
      if (!((a === proximal && b === distal) || (a === distal && b === proximal))) continue;
      const w = a === distal ? skinWeight.getX(i) : skinWeight.getY(i);
      const joint = w < 0.2 ? elbow : w < 0.6 ? mid : end;
      skinIndex.setXY(i, bones.indexOf(joint), 0);
      skinWeight.setXY(i, 1, 0);
    }
  }
  const anchor = new T.Vector3(0, hand.position.y + 0.09, -0.003);
  const axis = new T.Vector3(0, -1, 0),
    span = new T.Vector3();
  const arc = new T.Quaternion();
  return () => {
    span.subVectors(hand.position, anchor);
    const length = span.length();
    const swell = T.MathUtils.smoothstep(length, 0.095, 0.175);
    arc.setFromUnitVectors(axis, span.normalize());
    end.position.copy(hand.position).addScaledVector(span, -0.024 * swell);
    end.quaternion.copy(arc);
    end.scale.set(1 + 0.33 * swell, 1, 1 + 0.33 * swell);
    mid.position.lerpVectors(anchor, end.position, 0.46);
    mid.quaternion.identity().slerp(arc, 0.73);
    mid.scale.set(1 + 0.17 * swell, 1, 1 + 0.17 * swell);
  };
}

// Keep Blender's pivot locations and joint weights elsewhere. The native Y axes are
// rebased at export so that the sword IK can drive either imported skeleton.
export function sovereign(id: Sovereign) {
  const root = new T.Group(),
    data = sculpts[id],
    joints = new Map<string, T.Bone>();
  const bones = data.bones.map(([name, , x, y, z]) => {
    const b = new T.Bone();
    b.name = String(name);
    b.position.set(+x, +y, +z);
    joints.set(b.name, b);
    return b;
  });
  data.bones.forEach(([, parent], i) => (bones[+parent] ?? root).add(bones[i]));
  const bone = (name: string) => joints.get(name)!;
  function marker(name: string, z: number, y = 0) {
    const g = new T.Group();
    g.name = name;
    g.position.set(0, y, z);
    bone("hand-1_0").add(g);
  }
  marker("hilt", 0.35);
  marker("tip", 2.09, 0.12);
  const surfaces = [piece(data.coat), piece(data.fire)];
  const wrists = [-1, 1].map((s) =>
    carpus(bones, bone("elbow" + s + "_0"), bone("hand" + s + "_0"), surfaces),
  );
  root.updateMatrixWorld(true);
  const skin = new T.Skeleton(bones);
  for (const lit of [false, true]) {
    const g = new T.SkinnedMesh(piece(lit ? data.fire : data.coat), lit ? inlay : lacquer);
    g.name = id + (lit ? "-inlay" : "-sculpt");
    g.frustumCulled = false;
    g.bind(skin);
    root.add(g);
  }
  const moth = id === "moth";
  const rootPelvis = bone("pelvis");
  const axis = new T.Vector3(),
    base = new T.Vector3(),
    q = new T.Quaternion();
  function train(s: number) {
    const hem = bone("hem" + s),
      silk = bone("silk" + s);
    const rest = hem.position.clone();
    const center = hem.getWorldPosition(new T.Vector3());
    const cloud: T.Vector3[] = [];
    const geom = piece(data.coat),
      pos = geom.attributes.position,
      groups = geom.attributes.skinIndex;
    // Sample the lower edging in joint coordinates once. All vertices below
    // the bend zone are rigidly attached to this last weight guide.
    for (let i = 0; i < pos.count; i++)
      if (bones[groups.getX(i)] === hem && pos.getY(i) < 0.49) {
        cloud.push(new T.Vector3().fromBufferAttribute(pos, i).sub(center));
      }
    return () => {
      hem.position.copy(rest);
      q.multiplyQuaternions(rootPelvis.quaternion, silk.quaternion);
      base.copy(silk.position).applyQuaternion(rootPelvis.quaternion).add(rootPelvis.position);
      const height = base.y + axis.copy(rest).applyQuaternion(q).y;
      axis.set(0, 1, 0).applyQuaternion(q.invert());
      base.copy(axis).applyQuaternion(q.copy(hem.quaternion).invert());
      let min = Infinity;
      for (const point of cloud) min = Math.min(min, height + base.dot(point));
      if (min < 0.036) hem.position.addScaledVector(axis, 0.036 - min);
    };
  }
  const arms = [-1, 1].map((s, i) => ({
    wrist: wrists[i],
    hemContact: train(s),
    grip: grip(bone("arm" + s + "_0"), bone("elbow" + s + "_0"), bone("hand" + s + "_0"), moth),
    s,
    sail: bone("sail" + s),
    tip: bone("tipwing" + s),
    fin: bone("fin" + s),
    feelers: bone("plume" + s),
    bell: bone("chime" + s),
    tongue: bone("clapper" + s),
    mane: bone("mane" + s),
    lock: bone("lock" + s),
    lid: bone("lid" + s),
    shoulder: bone("shoulder" + s),
    silk: bone("silk" + s),
    hem: bone("hem" + s),
    upper: bone("arm" + s + "_0"),
    hand: bone("hand" + s + "_0"),
    leg: bone("leg" + s),
  }));
  const jaw = bone("jaw");
  const spine = bone("spine");
  let sweep = 0,
    speed = 0,
    prev = 0,
    old = 0,
    mane = 0,
    tassel = 0,
    mantle = 0;
  const animate = (f: Motion, phrase?: Throne) => {
    const time = f.time,
      dt = Math.min(0.05, f.elapsed ?? 0),
      air = phrase?.air ?? 0;
    const t = phrase?.progress ?? 0,
      bell = phrase?.move === "quake" ? Math.sin(Math.PI * t) : 0,
      side = bellSide(phrase);
    const feint = phrase?.move === "feint" ? Math.sin(Math.PI * t) : 0;
    const dive = phrase?.move === "leap" ? t : 0;
    const force = f.reduced ? 0.24 : 1;
    const tension = Math.max(f.wind, air, bell);
    const strike = f.attack ? f.attack : (f.recovery ?? 0) * 0.63;
    const recoil = Math.max(f.hit ?? 0, f.stunned ?? 0),
      fold = Math.max(recoil * 0.75, f.defeat ?? 0);
    const turn = spine.rotation.y;
    // Measure the actual torso pitch. The mane frees first, then the silk,
    // with the heavy bell tongue carrying the downswing longest.
    const bend = spine.rotation.x;
    // A single angular impulse excites the pairs of bells, the locks and the
    // swept hems at different delays. The released arm never drags a blade.
    if (dt && time !== old) {
      if (time < old || time - old > 0.25) {
        speed = sweep = 0;
        prev = turn;
        mane = tassel = mantle = bend;
      }
      mane += (bend - mane) * (1 - Math.exp(-dt * 17));
      mantle += (bend - mantle) * (1 - Math.exp(-dt * 10));
      tassel += (bend - tassel) * (1 - Math.exp(-dt * 6));
      speed += T.MathUtils.clamp(turn - prev, -0.34, 0.34) * 5.3;
      speed -= (sweep * 88 + speed * 7.4) * dt;
      sweep = T.MathUtils.clamp(sweep + speed * dt, -0.75, 0.75);
      old = time;
      prev = turn;
    }
    // Lids pinch into the follow-through. The jaw opens past the hit as
    // the neck recovers. Moth mandibles have a much shorter range.
    const breath = 0.5 + 0.5 * Math.sin(time * 3.2);
    const drag = force * (bend - mantle);
    const lag = force * (bend - mane);
    const swing = force * (bend - tassel);
    const bellow = Math.min(1, 0.38 * tension + 0.94 * strike + 0.82 * recoil + 0.75 * bell);
    jaw.rotation.x = 0.024 + force * (0.044 * breath + (moth ? 0.11 : 0.38) * bellow);
    for (const row of arms) {
      const { s, lock, shoulder, hem, silk, leg } = row;
      const wave = Math.sin(time * 3.7 + s * 0.86);
      row.lid.rotation.x =
        force * (0.012 * breath + 0.073 * tension + 0.11 * strike + (0.12 + 0.04 * s) * recoil);
      const lift = T.MathUtils.clamp(Math.abs(row.upper.rotation.z), 0, 1.22);
      shoulder.rotation.set(-0.1 * lift, 0.094 * s * sweep, s * (0.24 * lift - 0.2 * fold));
      lock.rotation.set(
        0.09 + force * (wave * 0.068 + 0.32 * strike) - 0.38 * drag,
        0.31 * sweep * force,
        0.26 * sweep * force,
      );
      silk.rotation.set(
        0.26 +
          0.27 * Math.max(0, leg.rotation.x) +
          force * (0.09 * wave + 0.22 * tension + 0.39 * strike),
        -0.19 * s - 0.24 * sweep * force,
        s * (0.057 + 0.12 * strike),
      );
      hem.rotation.set(
        force * (0.16 * wave + 0.36 * air + 0.31 * strike) + 0.51 * swing,
        0.33 * sweep * force,
        0.29 * sweep * force,
      );
      row.hemContact();
      row.grip.adjust(time, dt);
      row.wrist();
      if (moth) {
        const beat = time * (f.reduced ? 2.04 : 5.1) + s * 0.14;
        // Bank on one sail in the feint. Tuck on the way down, then snap
        // both sails open to arrest the dive just before the blades land.
        const tuck =
          T.MathUtils.smoothstep(dive, 0.38, 0.64) *
          (1 - T.MathUtils.smoothstep(dive, 0.66, 0.83));
        const flare =
          T.MathUtils.smoothstep(dive, 0.69, 0.83) * (1 - T.MathUtils.smoothstep(dive, 0.85, 1));
        // Draw the sail roots in on landing. The flexible tips continue
        // flaring as the forearms finish their crossing stroke.
        const close =
          T.MathUtils.smoothstep(dive, 0.78, 0.934) *
          (1 - T.MathUtils.smoothstep(dive, 0.939, 1));
        const stroke = Math.sin(beat) * (0.27 + 0.32 * air) * (1 - 0.85 * (tuck + flare));
        const bank = feint * (0.3 + 0.45 * s);
        row.sail.rotation.set(
          -0.083 + force * (0.13 * stroke + 0.21 * tuck - 0.23 * flare) - 0.47 * lag,
          s *
            (0.261 +
              force * (stroke + bank + 1.02 * tuck - 0.32 * flare + 0.74 * close) +
              0.51 * fold -
              0.31 * tension +
              0.53 * strike),
          s *
            (-0.08 +
              force * (0.16 * stroke - 0.33 * tuck + 0.22 * flare) -
              0.31 * fold +
              0.126 * tension),
        );
        row.tip.rotation.y =
          s *
          (0.086 +
            force * (0.21 * Math.sin(beat - 0.82) + 0.31 * tuck + 0.26 * bank - 0.34 * flare) +
            0.16 * strike -
            0.36 * swing);
        row.fin.rotation.set(
          0.02 + 0.19 * air,
          s * (0.23 + 0.261 * force * Math.sin(beat - 0.42) + 0.34 * fold),
          s * (0.05 + air * 0.25 + force * wave * 0.082),
        );
        row.feelers.rotation.set(
          0.12 * wave * force + 0.22 * strike,
          0.24 * sweep,
          0.195 * s * recoil,
        );
      } else {
        // Unload the striking bell first. Its tongue keeps swinging as
        // the shoulder brakes and the opposite hand takes up the weight.
        const pull = side && side !== s ? 0.12 : 1;
        const cast = bell * pull;
        const clank = force * (0.11 * wave + 0.86 * sweep + s * 0.53 * cast) + s * 0.29 * strike;
        // The bell slings away from the returning hilt. Work in the
        // shoulder frame so its suspension stays attached as the pad lifts.
        const wrist = row.hand,
          elbow = wrist.parent!;
        axis
          .set(0, 0, -0.24)
          .applyQuaternion(wrist.quaternion)
          .add(wrist.position)
          .applyQuaternion(elbow.quaternion)
          .add(elbow.position)
          .applyQuaternion(row.upper.quaternion)
          .add(row.upper.position)
          .sub(shoulder.position)
          .applyQuaternion(q.copy(shoulder.quaternion).invert())
          .sub(row.bell.position);
        const pressure = force * (1 - T.MathUtils.smoothstep(axis.length(), 0.255, 0.46));
        const deflect = pressure * (2 * T.MathUtils.smoothstep(axis.z, -0.15, 0.15) - 1);
        row.bell.rotation.set(
          -0.06 + 0.54 * cast + 0.21 * clank - 0.57 * drag + deflect * 0.95,
          0.13 * clank,
          -0.18 * s * lift + clank + s * pressure * T.MathUtils.clamp(-s * axis.x * 3.0, 0, 0.45),
        );
        row.tongue.rotation.set(
          force * (0.15 * wave - 0.48 * cast) - 0.63 * swing,
          0.07,
          clank + speed * 0.056 * force,
        );
        row.mane.rotation.set(
          0.15 * strike + 0.08 * wave * force - 0.61 * lag,
          0.14 * s * (1 - 0.38 * recoil),
          0.13 * s * bell + 0.097 * wave * force,
        );
      }
    }
  };
  const release = () => {
    for (const row of arms) row.grip.release();
  };
  // Reserve the volume of the cuirass under the returning pommel.
  // The Moth sweeps forward. The Warden also moves around the bells
  // on the backstroke. The authored bind stays fixed on the other blade.
  const pommel = new T.Vector3(),
    shift = new T.Vector3(),
    forward = new T.Vector3(),
    aim = new T.Vector3();
  function clearance(target: T.Vector3, facing: T.Quaternion, chest: T.Quaternion, bind: number) {
    if (bind >= 1) return;
    q.copy(chest).invert();
    pommel.set(0, 0, -0.26).applyQuaternion(facing).add(target).applyQuaternion(q);
    const side = Math.abs(pommel.x);
    const breadth = moth ? 0.67 : 0.728;
    const height = 1 - T.MathUtils.smoothstep(Math.abs(pommel.y - 0.48), 0.32, 0.51);
    const shell =
      (moth ? 0.46 - 0.105 * T.MathUtils.smoothstep(side, 0.365, 0.531) : 0.45) *
      (1 - T.MathUtils.smoothstep(side, breadth - (moth ? 0.11 : 0.127), breadth));
    const reach = Math.max(0, shell - pommel.z);
    if (moth) {
      shift.set(0, 0, reach * T.MathUtils.smoothstep(pommel.z, -0.23, -0.04));
    } else {
      const outside =
        T.MathUtils.smoothstep(side, 0.37, 0.569) *
        (1 - T.MathUtils.smoothstep(pommel.z, -0.15, 0.102));
      const ahead = T.MathUtils.smoothstep(aim.copy(target).applyQuaternion(q).z, 0.035, 0.102);
      shift.set(
        Math.sign(pommel.x) *
          Math.max(outside, (1 - ahead) * T.MathUtils.smoothstep(side, 0.25, 0.44)) *
          Math.max(0, breadth - side),
        0,
        reach * T.MathUtils.smoothstep(pommel.z, -0.46, -0.15) * (1 - outside) * ahead,
      );
    }
    shift
      .clampLength(0, moth ? 0.284 : 0.29)
      .multiplyScalar(height * (1 - bind))
      .applyQuaternion(chest);
    if (shift.lengthSq() < 1e-10) return;
    // Aim the edge back at the authored point to absorb the lateral
    // part of the offset in a small wrist rotation.
    forward.set(0, 0, 2.09).applyQuaternion(facing);
    aim.copy(forward).sub(shift).normalize();
    facing.premultiply(q.setFromUnitVectors(forward.normalize(), aim));
    target.add(shift);
  }
  return { root, id, animate, release, clearance };
}
