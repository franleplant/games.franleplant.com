import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Group,
  Object3D,
  ShaderMaterial,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector2,
  Vector3,
} from "three";
import { type Clip, type RigEngine } from "./wasm-rig.ts";
import { ensureWasm, Model, modelFlow } from "./wasm.ts";
// The Wasm pose buffer also accepts two looping distance clips beyond
// the combat Clip union. They supply their own sole targets. Translate
// the root 0.94 heights per sprint cycle or 1.04 per stomp cycle.
export function poseLocomotion(
  handle: ReturnType<RigEngine["alloc"]>,
  gait: "sprint" | "stomp",
  phase: number,
) {
  const clip: number = gait === "sprint" ? 9 : 10;
  handle.pose(clip as Clip, phase);
}

export type Point = [number, number, number];
export type Section = [number, number, number, number, number?];
export const materials = {
  cloth: 0,
  skin: 1,
  mask: 2,
  fur: 3,
  hair: 4,
  lacquer: 5,
  steel: 6,
  brass: 7,
  horn: 8,
  bone: 9,
  emissive: 10,
  membrane: 11,
  leather: 12,
} as const;
export type Material = keyof typeof materials;
export type SweepOptions = {
  material?: Material;
  // Secondary influence per section, in [0,1]. Both bones share bind space.
  blend?: { bone: Bone; weights: readonly number[] };
  creaseCaps?: boolean;
};

type Joint =
  | "hips"
  | "torso"
  | "head"
  | "hair"
  | "scarf"
  | "tail"
  | "arm"
  | "elbow"
  | "hand"
  | "weapon"
  | "offArm"
  | "offElbow"
  | "offHand"
  | "thigh"
  | "knee"
  | "foot"
  | "offThigh"
  | "offKnee"
  | "offFoot";
export type Rig = Record<Joint, Bone> & {
  root: Group;
  tip: Object3D;
  lumbar?: Bone;
  neck?: Bone;
  height: number;
};

function skeleton(model: Model) {
  const root = new Group();
  const controls = model.controls();
  const bones = model
    .names()
    .split("\n")
    .map((name) => Object.assign(new Bone(), { name }));
  const rig = { root, height: 1, ...Object.fromEntries(bones.map((b) => [b.name, b])) } as Rig;
  model.hierarchy().forEach((i) => {
    const b = bones[i];
    const k = i * 12,
      parent = controls[k],
      fold = controls[k + 7];
    (bones[parent] ?? root).add(b);
    b.position.fromArray(controls, k + 1);
    if (controls[k + 4]) b.userData.flex = Array.from(controls.subarray(k + 4, k + 7));
    if (fold >= 0)
      b.updateMatrix = function () {
        const q = bones[fold].quaternion;
        this.quaternion.identity().slerp(q, 0.5);
        this.scale.set(1, 1, 1 + 0.13 * (q.x * q.x + q.z * q.z));
        Bone.prototype.updateMatrix.call(this);
      };
  });
  if (!rig.tip) {
    rig.tip = new Object3D();
    rig.tip.position.fromArray(model.tip());
    rig.weapon.add(rig.tip);
  }
  return { rig, bones, controls, model };
}

function uniforms(model: Model, enemy?: number) {
  const lights = model.lighting(enemy);
  const color = (i: number) => new Vector3().fromArray(lights, 3 * i);
  return {
    clock: { value: 0 },
    pixel: { value: 1 / 160 },
    scarfPull: { value: new Vector2() },
    keyDir: { value: color(0) },
    flash: { value: 0 },
    dissolve: { value: 0 },
    frost: { value: 0 },
    sky: { value: color(1) },
    sun: { value: color(2) },
    paving: { value: color(3) },
    bloodRim: { value: 0 },
    skinRim: { value: color(4) },
    lampA: { value: new Vector3() },
    lampB: { value: new Vector3() },
    lightA: { value: new Vector3() },
    lightB: { value: new Vector3() },
    embers: { value: color(5) },
    fracture: { value: 0 },
    split: { value: 0 },
  };
}
type Assembly = ReturnType<typeof skeleton>;
function attach({ model, bones, rig, controls }: Assembly) {
  try {
    const geometry = new BufferGeometry();
    const put = (name: string, data: Float32Array | Uint8Array, n: number, normalized = false) =>
      geometry.setAttribute(name, new BufferAttribute(data, n, normalized));
    put("position", model.positions(), 3);
    put("normal", model.normals(), 3);
    put("dye", model.dye(), 4);
    put("cover", model.cover(), 1);
    put("fiber", model.fiber(), 3);
    put("surfaceId", model.surfaces(), 1);
    put("skinIndex", model.joints(), 4);
    put("skinWeight", model.weights(), 4, true);
    const radius = model.radius(),
      spirit = model.is_spirit(),
      enemy = rig.root.userData.enemy;
    if (model.has_uv()) put("uv", model.uv(), 2);
    if (spirit) put("tuft", model.tuft(), 1);
    const indices = model.indices();
    geometry.setIndex(
      new BufferAttribute(!model.wide_indices() ? new Uint16Array(indices) : indices, 1),
    );
    const shader = new ShaderMaterial({
      defines: Object.fromEntries(
        Object.entries(materials).map(([name, id]) => ["MAT_" + name, id + ".0"]),
      ),
      uniforms: spirit
        ? {
            age: { value: 0 },
            fan: { value: 0 },
            lift: { value: 0 },
            light: { value: [0, 0, 0] },
            fire: { value: 0 },
          }
        : uniforms(model, enemy),
      vertexShader: model.vertex_shader(),
      fragmentShader: model.fragment_shader(enemy !== undefined),
    });
    const actor = new SkinnedMesh(geometry, shader);
    actor.boundingSphere = new Sphere(new Vector3(0, 0.5, 0), radius);
    rig.root.updateMatrixWorld(true);
    rig.root.add(actor);
    actor.bind(new Skeleton(bones));
    // Apply attachment rotations about the tip only after the inverse bind.
    bones.forEach((b, i) => {
      const yaw = controls[12 * i + 8];
      if (!yaw) return;
      b.rotation.y = yaw;
      b.position.fromArray(controls, 12 * i + 9);
    });
    return { rig, shader };
  } finally {
    model.free();
  }
}
export function bindModel(model: Model) {
  return attach(skeleton(model));
}

// Compatibility API for the remaining TypeScript enemy and keeper recipes.
const skins = new WeakMap<Bone, Assembly>();
export function makeRig(proportions?: { heroic: RigEngine["bind"] }) {
  ensureWasm();
  const bind = proportions?.heroic;
  if (bind && (bind.length !== 57 || !bind.every(Number.isFinite)))
    throw new RangeError("Invalid heroic bind pose");
  const a = skeleton(Model.legacy(bind ?? new Float32Array()));
  for (const b of a.bones) skins.set(b, a);
  return a.rig;
}
export function secondaryJoint(parent: Bone, name: string, at: Point) {
  const a = skins.get(parent);
  if (!a || a.bones.length >= 256) throw new Error("Invalid rig or bone count");
  const b = new Bone();
  b.name = name;
  b.position.set(...at);
  parent.add(b);
  a.model.secondary(name, a.bones.indexOf(parent));
  a.bones.push(b);
  skins.set(b, a);
  return b;
}
export function appendWasmMesh(
  r: Rig,
  g: BufferGeometry,
  bindings: Readonly<Record<number, Bone>> = {},
) {
  const a = skins.get(r.hips);
  if (!a) throw new Error("Expected an unfinished rig");
  const palette = Array.from(a.model.palette());
  for (const [id, node] of Object.entries(bindings)) palette[Number(id)] = a.bones.indexOf(node);
  const attr = (key: string) => g.getAttribute(key).array;
  const floats = (key: string) => attr(key) as Float32Array;
  const index = g.index!.array;
  const skin = attr("skinIndex");
  a.model.append_part(
    floats("position"),
    floats("normal"),
    floats("color"),
    floats("ao_gloss_mat"),
    skin instanceof Uint8Array ? skin : new Uint8Array(skin),
    floats("skinWeight"),
    index instanceof Uint32Array ? index : new Uint32Array(index),
    (g.getAttribute("contourIndex")?.array as Uint32Array) ?? new Uint32Array(),
    Uint8Array.from(palette),
    r.root.userData.enemy === undefined,
    bindings[0] === r.scarf && r.root.userData.keeper !== undefined,
  );
  return r;
}

export function flow(sections: Section[]): Section[] {
  ensureWasm();
  const data = modelFlow(new Float64Array(sections.flatMap(([x, y, z, w, h = w]) => [x, y, z, w, h])));
  return Array.from({ length: data.length / 5 }, (_, i) =>
    i % 2 ? (Array.from(data.subarray(i * 5, i * 5 + 5)) as Section) : sections[i / 2],
  );
}
export function sweep(
  b: Bone,
  rgb: number,
  sections: Section[],
  sides = 8,
  gloss = 0,
  ink = true,
  options?: SweepOptions,
) {
  const { model, bones } = skins.get(b)!;
  const path = new Float64Array(sections.flatMap(([x, y, z, w, h = NaN]) => [x, y, z, w, h]));
  const blend = options?.blend;
  if (blend && !bones.includes(blend.bone)) throw new Error("Blend bones must belong to the same rig");
  model.piece_sweep(
    bones.indexOf(b),
    rgb,
    path,
    sides,
    gloss,
    ink,
    options?.material && materials[options.material],
    !!options?.creaseCaps,
    blend && bones.indexOf(blend.bone),
    new Float64Array(blend?.weights ?? []),
  );
}
export function orb(
  b: Bone,
  rgb: number,
  at: Point,
  radii: Point,
  gloss = 0,
  ink = true,
  material?: Material,
) {
  const { model, bones } = skins.get(b)!;
  model.piece_orb(
    bones.indexOf(b),
    rgb,
    new Float64Array(at),
    new Float64Array(radii),
    gloss,
    ink,
    material && materials[material],
  );
}
export function plate(
  b: Bone,
  rgb: number,
  points: Point[],
  thickness = 0.003,
  gloss = 0,
  ink = false,
  bevel = 0,
  material?: Material,
) {
  const { model, bones } = skins.get(b)!;
  model.piece_plate(
    bones.indexOf(b),
    rgb,
    new Float64Array(points.flat()),
    thickness,
    gloss,
    ink,
    bevel,
    material && materials[material],
  );
}
export function finishRig(r: Rig) {
  const a = skins.get(r.hips)!;
  r.root.updateMatrixWorld(true);
  a.model.finish_pieces(new Float64Array(a.bones.flatMap((b) => b.matrixWorld.elements)));
  for (const b of a.bones) skins.delete(b);
  return attach(a).rig;
}
