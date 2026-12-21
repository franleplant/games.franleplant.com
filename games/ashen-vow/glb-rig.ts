import { Bone, Group, ShaderMaterial } from "three";
import type { Rig } from "./model-kit.ts";
import * as wasm from "./wasm.ts";

const names = new Map([
  [0, "hero"],
  [102, "lord"],
  [100, "oni"],
  [1, "imp"],
  [2, "wolf"],
  [3, "bat"],
  [4, "ogre"],
]);
// Loaded after the first seven are on stage, one at a time, so startup and
// the opening road are unaffected. The code-built model stands in until then.
const deferred = new Map<number, string>([
  [106, "wyrm"],
  [105, "bell"],
  [103, "thorn"],
  [101, "river"],
  [104, "ronin"],
  [107, "twin"],
  [108, "sun"],
  [5, "monk"],
  [7, "archer"],
  [8, "knight"],
  [9, "witch"],
]);
type Loaded = { model: wasm.GlbModel; images: ImageBitmap[]; rig?: Rig };
const loaded = new Map<string, Loaded>();
let preload: Promise<void> | undefined;
declare global {
  interface Window {
    __ashenGlbLoaded?: string[];
  }
}
export function posedRig(shader: ShaderMaterial): Rig | undefined {
  return (shader as ShaderMaterial & { rig?: Rig }).rig;
}

async function decode(key: number, url: string): Promise<Loaded | null> {
  if (typeof window === "undefined" || typeof fetch !== "function") return null;
  wasm.ensureWasm();
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const model = new wasm.GlbModel(
      key,
      new Uint8Array(await response.arrayBuffer()),
    );
    const images = await Promise.all(
      (model.images() as Uint8Array<ArrayBuffer>[]).map((bytes) =>
        createImageBitmap(new Blob([bytes]), {
          premultiplyAlpha: "none",
          colorSpaceConversion: "none",
        }),
      ),
    );
    return { model, images };
  } catch {
    return null;
  }
}

export function preloadGlbModels(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!preload) {
    const ready: string[] = [];
    window.__ashenGlbLoaded = ready;
    preload = Promise.all(
      [...names].map(async ([id, key]) => {
        const data = await decode(id, `./models/${key}.glb`);
        if (data) {
          loaded.set(key, data);
          ready.push(key);
        }
      }),
    ).then(() => {});
  }
  return preload;
}
export async function installModels(
  stage: wasm.ModelStage,
  current = () => true,
) {
  await preloadGlbModels();
  if (!current() || !stage.available()) return;
  for (const key of names.values()) {
    const data = loaded.get(key);
    if (data) stage.install(data.model, data.images);
  }
  for (const [id, key] of deferred) {
    const data = await loadDeferred(id, key);
    if (!current() || !stage.available()) return;
    if (data) stage.install(data.model, data.images);
  }
}
const pending = new Map<string, Promise<Loaded | null>>();
function loadDeferred(id: number, key: string) {
  let task = pending.get(key);
  if (!task) {
    task = decode(id, `./models/${key}.glb`).then((data) => {
      if (data) {
        loaded.set(key, data);
        window.__ashenGlbLoaded?.push(key);
      }
      return data;
    });
    pending.set(key, task);
  }
  return task;
}
const idOf = (name: string) =>
  [...names, ...deferred].find(([, n]) => n === name)?.[0];

// Keep the public Three.js control API available to tools. Gameplay consumes
// the native model directly and never instantiates a second scene graph.
type Control = {
  name: string;
  parent: number;
  position: Float64Array;
  rotation: Float64Array;
};
function controls(data: Loaded, id: number) {
  const root = new Group();
  if (id >= 100) root.userData.keeper = id - 100;
  else if (id) root.userData.enemy = id;
  const rows = data.model.controls() as Control[];
  const nodes = rows.map(({ name, position, rotation }) => {
    const bone = new Bone();
    bone.name = name;
    bone.position.fromArray(position);
    bone.quaternion.fromArray(rotation);
    if (name.startsWith("train"))
      bone.userData.flex = [Number(name.at(-1)), 0.93, 1];
    return bone;
  });
  rows.forEach(({ parent }, i) => (nodes[parent] ?? root).add(nodes[i]));
  return {
    root,
    height: 1,
    ...Object.fromEntries(nodes.map((b) => [b.name, b])),
  } as Rig;
}
export function getLoadedGlbRig(key: string | number): Rig | null {
  const name =
    typeof key === "number" ? (names.get(key) ?? deferred.get(key)) : key;
  const data = name && loaded.get(name);
  return data ? (data.rig ??= controls(data, idOf(name)!)) : null;
}
export async function loadGlbRig(
  url: string,
  opts: { outline?: number; hero?: boolean } = {},
): Promise<Rig | null> {
  const name = url
    .split(/[?#]/)[0]
    .split("/")
    .pop()
    ?.replace(/\.glb$/i, "");
  const id = opts.hero ? 0 : (idOf(name ?? "") ?? 0);
  const data = await decode(id, url);
  return data ? controls(data, id) : null;
}
export function createGlbActor(
  template: Rig,
  previous?: { rig: Rig; shader: ShaderMaterial },
) {
  const root = previous?.rig.root ?? new Group();
  if (previous) previous.rig.hips.removeFromParent();
  Object.assign(root.userData, template.root.userData);
  const rig = previous?.rig ?? ({ root, height: 1 } as Rig);
  for (const child of template.root.children) root.add(child.clone());
  root.traverse((b) => {
    if (b instanceof Bone) Object.assign(rig, { [b.name]: b });
  });
  const shader = previous?.shader ?? new ShaderMaterial();
  Object.assign(shader, { rig });
  return { rig, shader, syncPose: () => root.updateMatrixWorld(true) };
}
