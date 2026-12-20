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

// Keep Blender's pivot locations and joint weights. The native Y axes are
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
  const arms = [-1, 1].map((s) => ({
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
        row.bell.rotation.set(
          -0.06 + 0.54 * cast + 0.21 * clank - 0.57 * drag,
          0.13 * clank,
          -0.18 * s * lift + clank,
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
  return { root, id, animate, release };
}
