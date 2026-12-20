import { Matrix4, Skeleton, SkinnedMesh, Vector3, type Object3D } from "three";
import * as wasm from "./wasm.ts";
import type { Mark, Pose } from "./combat-fx.ts";
import type { Enemy } from "./sim.ts";
import type { Rig } from "./model-kit.ts";
import { createRigEngine, type Clip, type RigEngine } from "./wasm-rig.ts";
wasm.ensureWasm();
export { batBeat, wolfStrideFor } from "./wasm.ts";

export type HeroFrame = {
  x: number; y: number; stride: number; pace: number;
  cut: number; combo: number; reach: number; attackY: number; windup: number;
  threat?: number; road?: boolean; run: boolean; stopAge?: number; settle: boolean;
  victory?: number; stagger: number; hitMove?: number; riposte?: boolean;
  riposteTarget?: { x: number; y: number; impact: number; hold?: number };
  contact?: { x: number; y: number; weight: number; size: number; overhead?: boolean };
  block: boolean; blockAge?: number;
  dash: number; dashCut?: number; counterAge?: number; lowPass?: boolean; evadeAt?: number;
  spell: number; cast: number; fury: boolean;
};
export type MonsterFrame = {
  e: Enemy; p: Pose; prev?: Enemy; bossId: number;
  time: number; fraction: number; incoming: number; wound: number;
  approach?: number; // Fraction of the hero's approach remaining.
  hit?: Mark;
  landed?: number;
  clashAge?: number; // Unchecked time since the odachi met the hero.
  risingCut?: boolean;
  combo?: number;
  slamChain?: boolean;
  reduced: boolean;
  locked: boolean;
};

export function roadStride(kind: number) { return wasm.roadStride(kind) as 0.81 | 1.04 | 0.92; }
export function footPath(phase: number, distance: number, plant = 0.352) {
  const [x, y, pitch] = wasm.footPath(phase, distance, plant);
  return { x, y, pitch };
}
export function legAngles(x: number, drop: number, pitch: number, _engine?: RigEngine) {
  const [thigh, knee, foot] = wasm.legAngles(x, drop, pitch);
  return { thigh, knee, foot };
}
export function createCutPitch(bytes: Uint8Array<ArrayBuffer>) {
  const engine = createRigEngine(bytes);
  const rig = engine.alloc();
  let lastClip: Clip | undefined,
    lastPhase = 0;
  function sample(clip: Clip, phase: number) {
    if (clip === lastClip && phase === lastPhase) return rig;
    lastClip = clip;
    lastPhase = phase;
    rig.pose(clip, phase);
    rig.reset();
    return rig;
  }
  return Object.assign((combo: number, t: number) => wasm.cutPitch(combo, t), { engine, sample });
}
type CutPitch = ReturnType<typeof createCutPitch>;
let nodeSampler: CutPitch | undefined;
export function defaultMotion() {
  return (nodeSampler ??= createCutPitch(
    process.getBuiltinModule("node:fs").readFileSync(new URL("rig.wasm", import.meta.url)),
  ));
}

export const lordStride = 0.76,
  wolfStride = 1.68,
  recoilDuration = 0.432,
  lordSettleDuration = 0.298;
// Only these channels participate in stage damping. Clip state stays in Rust.
const keys = [
  "crouch", "lean", "yaw", "twist", "bank", "look", "headTurn",
  "right", "left", "heel", "toe", "rightPitch", "leftPitch", "rightZ", "leftZ",
  "arm", "elbow", "blade", "sweep", "off", "bend", "roll", "lift", "knockback",
  "wind", "spread", "shift", "sway", "shoulder", "open", "tilt", "counter",
  "guard", "guardLift", "link", "impact", "pelvis", "stream", "brake", "whip",
] as const;
type Stance = Record<(typeof keys)[number], number>;
const poses = new WeakMap<Stance, wasm.MotionPose>();
const vaults = new WeakMap<CutPitch, number>();
function unpack(pose: wasm.MotionPose) {
  const data = pose.channels();
  const p = {} as Stance;
  keys.forEach((k, i) => (p[k] = data[i]));
  poses.set(p, pose);
  return p;
}
function native(p: Stance) {
  let pose = poses.get(p);
  if (!pose) {
    pose = wasm.neutralPose();
    poses.set(p, pose);
  }
  return pose;
}
function channels(p: Stance) {
  return Float64Array.from(keys, (k) => p[k]);
}
export function heroStance(f: HeroFrame, time: number, menu = false, cutPitch?: CutPitch) {
  const pose = wasm.heroStance(f, time, menu, !!cutPitch, cutPitch ? (vaults.get(cutPitch) ?? NaN) : NaN);
  if (cutPitch) vaults.set(cutPitch, pose.vaultStart);
  return unpack(pose);
}
export function lordStance(time: number) { return unpack(wasm.lordStance(time)); }
export function lordCutAge(m: MonsterFrame) { return wasm.lordCutAge(m); }
export function monsterStance(m: MonsterFrame) { return unpack(wasm.monsterStance(m)); }
export function defeatStance(m: Mark, base: Stance, t: number, rising = false, reduced = false) {
  const result = wasm.defeatStance(m, native(base), channels(base), t, rising, reduced);
  if (!result) return;
  const [x, y, flash, dissolve] = result.fall();
  return { p: t === m.start ? base : unpack(result), x, y, flash, dissolve };
}
const joints = [
  "hips", "lumbar", "torso", "neck", "head",
  "thigh", "knee", "foot", "offThigh", "offKnee", "offFoot",
  "arm", "elbow", "hand", "offArm", "offElbow", "offHand", "weapon", "tip", "root",
] as const;
function bind(r: Rig) {
  const skin = r.root.children.at(-1);
  const source = skin?.getObjectByName("free0-0") ? skin : r.hips;
  const fingers = ["free0-", "free1-", "free2-", "free3-", "grip0-", "grip1-", "grip2-", "grip3-", "freeThumb"].flatMap(
    (prefix) => [0, 1, 2].map((i) => source.getObjectByName(prefix + i)),
  );
  const nodes = [
    ...joints.map((k) => r[k]),
    r.weapon.getObjectByName("primaryGrip"),
    r.weapon.getObjectByName("supportGrip"),
  ];
  return {
    skin, sculpt: source !== r.hips, fingers, nodes,
    jaw: r.head.getObjectByName("mandible"), data: new Float64Array(244),
  };
}
const bindings = new WeakMap<Rig, ReturnType<typeof bind>>();
// Header, then XYZ and XYZW per joint. A NaN X marks a missing socket.
function pack(r: Rig) {
  let entry = bindings.get(r);
  if (!entry || entry.skin !== r.root.children.at(-1)) {
    entry = bind(r);
    bindings.set(r, entry);
  }
  const { nodes, data, sculpt } = entry;
  const root = r.root;
  root.scale.toArray(data);
  data[3] = r.height;
  data[4] = root.userData.enemy ?? NaN;
  data[5] = root.userData.keeper ?? NaN;
  data[6] = root.rotation.y;
  data[7] = +sculpt;
  nodes.forEach((node, i) => {
    const at = 8 + i * 7;
    if (!node) {
      data[at] = NaN;
      return;
    }
    node.position.toArray(data, at);
    node.quaternion.toArray(data, at + 3);
  });
  return entry;
}
function display({ data, nodes, jaw, fingers }: ReturnType<typeof bind>, full = false) {
  for (let i = 0; i < 18; i++) {
    const node = nodes[i];
    if (!node) continue;
    if (i === 0 || i === 2) node.position.fromArray(data, 8 + i * 7);
    node.quaternion.fromArray(data, 11 + i * 7);
  }
  if (!full) return;
  if (jaw) jaw.rotation.z = data[162];
  fingers.forEach((node, i) => {
    if (!node) return;
    const at = 163 + i * 3;
    if (i === 26) node.rotation.z = data[at + 2];
    else if ((i < 12 && i % 3 === 0) || i === 24 || i === 25) node.rotation.set(data[at], data[at + 1], data[at + 2]);
    else if (i < 12 || i % 3 !== 2) node.rotation.x = data[at];
  });
}
export function applyStance(r: Rig, p: Stance, time: number, _sampler?: CutPitch, tremor = 0) {
  const out = pack(r);
  native(p).applyStance(channels(p), out.data, time, tremor);
  display(out, true);
}
export function roadGait(r: Rig, p: Stance, phase: number, _engine: RigEngine) {
  const out = pack(r);
  native(p).roadGait(channels(p), out.data, phase);
  display(out);
}
export function wolfGait(
  r: Rig, p: Stance, phase: number, run: number, launch: number, fall: number,
  _engine?: RigEngine, id = 0, tremor = 0,
) {
  const out = pack(r);
  native(p).wolfGait(channels(p), out.data, phase, run, launch, fall, id, tremor);
  display(out);
}
export function diveWings(r: Rig, p: Stance) {
  const out = pack(r);
  native(p).diveWings(channels(p), out.data);
  display(out);
}
export function soleHeight(r: Rig) { return wasm.soleHeight(!!r.lumbar) as 0.04 | 0.067; }

// All passes share one actor-local skin. Bind each extra joint once,
// then use the contiguous follower palette from the actor's cloth solver.
function followers(r: Rig, hero: boolean, lord: boolean) {
  const tips: Rig["hair"][] = [];
  if (!hero && !lord) return tips;
  const fork = hero && !r.root.getObjectByName("farTrain1");
  function visit(mode: "stream" | "hair" | "tips") {
    r.root.traverse((mesh) => {
      if (!(mesh instanceof SkinnedMesh) || mesh.parent instanceof SkinnedMesh) return;
      const { bones, boneInverses } = mesh.skeleton;
      const { position, skinIndex, skinWeight, region } = mesh.geometry.attributes;
      const fire = !!mesh.material.defines?.FLAME;
      const hair = mode === "hair",
        stream = mode === "stream";
      const train = [1, 2, 3].map((i) => bones.findIndex((b) => b.name === "train" + i));
      const driver = stream
        ? train[0]
        : hair
          ? bones.findIndex((b) => b === r.hair || b.name === "hair")
          : bones.findIndex((b) => b.name === (fire ? "weapon" : "train3"));
      if (driver < 0 || (stream && train.some((i) => i < 0))) return;
      if (hair && (bones.some((b) => b.userData.hairLink) || (lord && !region))) return;
      const name = fire ? "flameTip" : "hemCorner";
      if (mode === "tips") {
        if (!region) return;
        const existing = bones.filter((b) => b.name.startsWith(name));
        if (existing.length) {
          tips.push(...existing);
          return;
        }
      }
      const transform = hair ? new Matrix4().multiplyMatrices(boneInverses[driver], mesh.bindMatrix) : undefined;
      const point = new Vector3(),
        vertices = new Float64Array(position.count * 11);
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i);
        if (transform) point.applyMatrix4(transform);
        point.toArray(vertices, i * 11);
        for (let j = 0; j < 4; j++) {
          vertices[i * 11 + 3 + j] = skinIndex.getComponent(i, j);
          vertices[i * 11 + 7 + j] = skinWeight.getComponent(i, j);
        }
      }
      const F = wasm.Follower;
      const kind = stream ? F.Streamer : hair ? (lord ? F.Mane : F.Ponytail) : fire ? F.Flame : F.Hem;
      const changes = wasm.bindFollowers(kind, driver, bones.length, Float64Array.from(train), vertices);
      if (!changes.length && mode !== "tips") return;
      const indices = skinIndex.clone(),
        weights = stream ? skinWeight : skinWeight.clone();
      for (let at = hair ? 3 : 0; at < changes.length; at += 9) {
        const i = changes[at];
        for (let j = 0; j < 4; j++) {
          indices.setComponent(i, j, changes[at + 1 + j]);
          if (!stream) weights.setComponent(i, j, changes[at + 5 + j]);
        }
      }
      const chain = [...bones],
        inverses = [...boneInverses];
      let parent: Object3D = stream ? bones[driver].parent! : bones[driver];
      for (let i = 0; i < (mode === "tips" ? 2 : 3); i++) {
        const src = stream ? train[i] : driver;
        const node = bones[src].clone(false);
        if (stream) {
          node.name = "farTrain" + (i + 1);
          node.userData.flex = [i + 1, 0.93, -1];
        } else if (hair) {
          node.name = (lord ? "mane" : "ponytail") + (i + 1);
          node.userData.hairLink = true;
          node.userData.flex = [i + 1, 0.56, 1];
          node.position.set((changes[i - 1] ?? 0) - changes[i], 0, 0);
          node.quaternion.identity();
        } else {
          node.name = name + i;
          node.position.set(0, 0, 0);
          node.quaternion.identity();
          tips.push(node);
        }
        parent.add(node);
        if (mode !== "tips") parent = node;
        chain.push(node);
        inverses.push(
          hair ? new Matrix4().makeTranslation(changes[i], 0, 0).multiply(boneInverses[src]) : boneInverses[src],
        );
      }
      if (hair && lord) {
        const middle = chain.at(-2)!,
          far = middle.clone(false),
          end = chain.at(-1)!.clone(false);
        far.name = "maneFarBend";
        far.userData.flex = [2, 0.51, -1];
        middle.parent!.add(far);
        end.name = "maneFarTip";
        end.userData.flex = [3, 0.48, -1];
        far.add(end);
        chain.push(far, end);
        inverses.push(...inverses.slice(-2));
      }
      const owned = bones.some((b) => b.userData.hairLink || b.name === "farTrain1");
      const g = owned ? mesh.geometry : mesh.geometry.clone();
      g.setAttribute("skinIndex", indices);
      g.setAttribute("skinWeight", weights);
      const skin = new Skeleton(chain, inverses);
      mesh.traverse((pass) => {
        if (pass instanceof SkinnedMesh) {
          pass.geometry = g;
          pass.skeleton = skin;
        }
      });
    });
  }
  if (fork) visit("stream");
  visit("hair");
  if (lord) visit("tips");
  return tips;
}
// Bind the optional skin followers once. Each flush sends one pose and
// receives a contiguous block of rotations, translations and ember angles.
function bindDrape(r: Rig, existing?: wasm.Drape) {
  const { enemy, keeper } = r.root.userData;
  const hero = enemy === undefined && keeper === undefined,
    lord = keeper === 2;
  const tips = followers(r, hero, lord);
  const links = [r.scarf, r.hair, r.tail],
    embers: Rig["hair"][] = [];
  r.root.traverse((node) => {
    if (node.userData.flex) links.push(node as Rig["hair"]);
    if (node.userData.ember) embers.push(node as Rig["hair"]);
  });
  const nodes = [...links, ...tips, ...embers];
  const spec = nodes.flatMap((node, i) => {
    const [level, gain, side] = node.userData.flex ?? [0, 1, 1];
    let root = node;
    while (root.userData.flex) root = root.parent as Rig["hair"];
    const strand = root === r.hair || node.userData.hairLink ? 2 : root === r.tail ? 3 : side < 0 ? 1 : 0;
    const kind =
      i < links.length
        ? +node.name.startsWith("train")
        : i >= links.length + tips.length
          ? 4
          : node.name.startsWith("hemCorner")
            ? 2
            : 3;
    const bias = kind === 4 ? node.userData.ember : kind >= 2 ? (node.name.endsWith("0") ? 1 : -1) : side;
    return [
      strand, level, gain, bias, node.parent?.userData.flex?.[0] ?? 0, node.userData.wing ?? 0,
      kind, links.indexOf(node.parent as Rig["hair"]), ...node.position.toArray(),
    ];
  });
  const rows = Float64Array.from(spec);
  const actor = existing ?? new wasm.Drape(enemy ?? NaN, keeper ?? NaN, rows);
  existing?.rebind(enemy ?? NaN, keeper ?? NaN, rows);
  const out = new Float64Array(nodes.length * 4);
  const lantern = r.weapon.getObjectByName("lantern");
  return {
    actor,
    step(p: Stance, time: number, y: number, dt: number) {
      const rig = pack(r);
      const changed = actor.update(native(p), channels(p), rig.data, out, time, y, dt);
      display(rig);
      if (!changed) return;
      nodes.forEach((node, i) => {
        const kind = spec[i * 11 + 6];
        if (kind === 4) node.rotation.z = out[4 * i];
        else if (kind === 3) node.position.fromArray(out, 4 * i);
        else node.quaternion.fromArray(out, 4 * i);
      });
      if (lantern) lantern.rotation.z = -p.blade + r.tail.rotation.z;
      if (keeper === 7) r.offHand.rotation.z = -2.79 + 2.68 * p.counter + r.hair.rotation.z * 0.52;
    },
  };
}
export function clothBatch(_engine: RigEngine) {
  const live = new Map<Rig, ReturnType<typeof bindDrape>>();
  const pending = new Map<Rig, { p: Stance; t: number; y: number }>();
  let last = NaN;
  function reset(r: Rig) {
    live.get(r)?.actor.free();
    live.delete(r);
    pending.delete(r);
  }
  function rebind(r: Rig) {
    bindings.delete(r);
    const state = live.get(r);
    if (state) live.set(r, bindDrape(r, state.actor));
  }
  function queue(r: Rig, p: Stance, t: number) {
    pending.set(r, { p, t, y: r.root.position.y });
  }
  function flush(time: number) {
    const dt = time > last ? time - last : 0;
    last = time;
    for (const r of live.keys()) if (!pending.has(r)) reset(r);
    for (const [r, { p, t, y }] of pending) {
      let state = live.get(r);
      if (!state) {
        state = bindDrape(r);
        live.set(r, state);
      }
      state.step(p, t, y, dt);
    }
    pending.clear();
  }
  return { queue, flush, reset, rebind };
}
