import {
  BackSide,
  Bone,
  Box3,
  Float32BufferAttribute,
  Group,
  Mesh,
  Quaternion,
  ShaderMaterial,
  SkinnedMesh,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Rig } from "./model-kit.ts";

const models = new Map<number, string>([
  [0, "hero"],
  [102, "lord"],
  [100, "oni"],
  [1, "imp"],
  [2, "wolf"],
  [3, "bat"],
  [4, "ogre"],
]);
const loaded = new Map<string, Rig>();
let preload: Promise<void> | undefined;

declare global {
  interface Window {
    __ashenGlbLoaded?: string[];
  }
}

export function preloadGlbModels(): Promise<void> {
  if (typeof window === "undefined" || typeof fetch !== "function")
    return Promise.resolve();
  if (!preload) {
    const ready: string[] = [];
    window.__ashenGlbLoaded = ready;
    preload = Promise.all(
      [...models.values()].map(async (key) => {
        const rig = await loadGlbRig(`./models/${key}.glb`, {
          hero: key === "hero",
        });
        if (!rig) return;
        loaded.set(key, rig);
        ready.push(key);
      }),
    ).then(() => {});
  }
  return preload;
}

// Templates stay in bind pose. Every actor gets its own skeleton and stage
// uniforms, while the buffers and UV textures stay shared across the pack.
export function getLoadedGlbRig(key: string | number) {
  return (
    loaded.get(typeof key === "number" ? (models.get(key) ?? "") : key) ?? null
  );
}

const joints = [
  "hips",
  "lumbar",
  "torso",
  "neck",
  "head",
  "hair",
  "scarf",
  "tail",
  "arm",
  "elbow",
  "hand",
  "weapon",
  "tip",
  "offArm",
  "offElbow",
  "offHand",
  "thigh",
  "knee",
  "foot",
  "offThigh",
  "offKnee",
  "offFoot",
] as const;
const extras = ["train1", "train2", "train3"] as const;
type Armature = Record<(typeof joints)[number], Bone> &
  Partial<Record<(typeof extras)[number], Bone>>;
const jointNames = new Set<string>([...joints, ...extras]);

function mapBones(root: Group) {
  const bones: Partial<Armature> = {};
  root.traverse((node) => {
    if (node instanceof Bone && jointNames.has(node.name))
      bones[node.name as keyof Armature] = node;
  });
  if (joints.some((name) => !bones[name]))
    throw new Error("Incomplete armature");
  return { root, height: 1, ...(bones as Armature) };
}

function stageUniforms(enemy?: number) {
  return {
    clock: { value: 0 },
    pixel: { value: 1 / 160 },
    scarfPull: { value: new Vector2() },
    keyDir: { value: new Vector3(-0.46, 0.72, 0.52).normalize() },
    flash: { value: 0 },
    dissolve: { value: 0 },
    frost: { value: 0 },
    sky: { value: new Vector3(1, 1, 1) },
    sun: { value: new Vector3(1, 0.68, 0.36) },
    paving: { value: new Vector3(1, 0.73, 0.49) },
    bloodRim: { value: 0 },
    skinRim: {
      value:
        enemy === 1
          ? new Vector3(0.27, 0.67, 0.79)
          : enemy === 4
            ? new Vector3(0.21, 0.33, 0.45)
            : new Vector3(),
    },
    lampA: { value: new Vector3() },
    lampB: { value: new Vector3() },
    lightA: { value: new Vector3() },
    lightB: { value: new Vector3() },
    embers: { value: new Vector3(1, 0.46, 0.11) },
    fracture: { value: 0 },
    split: { value: 0 },
  };
}

const vertexShader = `
  #include <common>
  #include <uv_pars_vertex>
  #include <color_pars_vertex>
  #include <normal_pars_vertex>
  #include <skinning_pars_vertex>
  uniform mat4 restFrame;
  uniform float pixel, outline, unitHeight;
  uniform vec2 scarfPull;
  varying vec3 vViewPosition, vRest;
  #ifdef USE_SKINNING
    attribute vec4 region;
  #endif
  #ifdef HULL
    attribute vec3 smoothNormal;
  #else
    uniform vec3 bladeAxis;
    varying vec3 vRegion;
    varying vec4 vBlade;
  #endif
  void main() {
    #include <uv_vertex>
    #include <color_vertex>
    #include <beginnormal_vertex>
    #ifdef HULL
      objectNormal = smoothNormal;
    #endif
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <defaultnormal_vertex>
    #include <normal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vRest = (restFrame * vec4(position, 1.)).xyz;
    vec4 eye = modelViewMatrix * vec4(transformed, 1.);
    #ifdef SCARF
      eye.xy += scarfPull * smoothstep(.12,.5,-vRest.x);
    #endif
    #ifdef HULL
      float size = length(modelViewMatrix[1].xyz) * unitHeight;
      // pixel is the stage's world units per pixel (at unit depth for perspective).
      float px = pixel * (isOrthographic ? 1. : -eye.z);
      float width = clamp(outline * size, px * .38, px * 1.45);
      // BackSide reverses the normal. Compensate foreshortening only
      // near the silhouette so frontal folds don't acquire a full stroke.
      vec3 outward = -normalize(transformedNormal);
      vec3 view = isOrthographic ? vec3(0.,0.,1.) : normalize(-eye.xyz);
      vec3 tangent = outward - view * dot(view,outward);
      eye.xyz += tangent / max(length(tangent), .72) * width * region.w;
      // Tuck ink behind overlapping plates, laces and individual fingers.
      eye.xyz -= view * max(2. * width, size * .026);
    #else
      // Both swords are authored edge down. Track the bevel in bind
      // space and the grinding direction in the animated view frame.
      vBlade.w = -normalize(mat3(restFrame) * normal).y;
      #ifdef USE_SKINNING
        vRegion = region.xyz;
        vBlade.xyz = mat3(modelViewMatrix) * mat3(skinMatrix) * bladeAxis;
      #else
        vRegion = vec3(0.);
        vBlade.xyz = mat3(modelViewMatrix) * bladeAxis;
      #endif
    #endif
    vViewPosition = -eye.xyz;
    gl_Position = projectionMatrix * eye;
  }
`;

const fragmentShader = `
  #include <common>
  #include <uv_pars_fragment>
  #include <color_pars_fragment>
  #include <map_pars_fragment>
  #include <alphatest_pars_fragment>
  #include <normal_pars_fragment>
  #include <normalmap_pars_fragment>
  #include <roughnessmap_pars_fragment>
  #include <metalnessmap_pars_fragment>
  #include <emissivemap_pars_fragment>
  varying vec3 vViewPosition, vRest;
  #ifndef HULL
    varying vec3 vRegion;
    varying vec4 vBlade;
  #endif
  uniform vec3 diffuse, emissive, keyDir, sky, sun, paving, skinRim, embers;
  uniform vec3 lampA, lampB, lightA, lightB;
  uniform float roughness, metalness, opacity, organic;
  uniform float flash, frost, bloodRim, fracture, split, dissolve;
  float band(float v, float edge) {
    float w = clamp(.45*fwidth(v), .001, .025);
    return smoothstep(edge-w, edge+w, v);
  }
  vec3 lamp(vec3 pos, vec3 tint, vec3 n) {
    vec2 d = pos.xy + vViewPosition.xy;
    float gain = max(0., 1. - dot(d,d)*pos.z);
    return tint * gain * gain * (.055 + .32*band(dot(n, normalize(vec3(d,.225))),.3));
  }
  void main() {
    vec4 diffuseColor = vec4(diffuse, opacity);
    #include <map_fragment>
    #include <color_fragment>
    #include <alphatest_fragment>
    #ifdef HULL
      vec3 ink = vec3(.009,.006,.019);
    #else
      #include <normal_fragment_begin>
      #include <normal_fragment_maps>
      #include <roughnessmap_fragment>
      #include <metalnessmap_fragment>
      vec3 totalEmissiveRadiance = emissive;
      #include <emissivemap_fragment>
      // The atlas mixes surfaces within a draw. Resolve the finish after
      // sampling the packed roughness/metalness and linear albedo.
      vec3 base = diffuseColor.rgb;
      float rough = roughnessFactor;
      float metal = metalnessFactor;
      float warm = smoothstep(.02,.16,base.r-base.b);
      float hard = float(metal >= .28 || rough < .39);
      float gold = float(metal > .48 && base.r > base.g*1.22 && base.g > base.b*1.45);
      float steel = (1.-gold)*float(metal > .48 && vRegion.z > .5);
      float lacquer = hard-gold-steel;
      float hair = (1.-hard)*step(.5,vRegion.x);
      float soft = 1.-hard-hair;
      float drape = soft*step(.5,vRegion.y);
      float silk = drape*float(rough < .64);
      float skin = (soft-drape)*float(metal < .15 && (organic > .5 ||
        (rough < .76 && base.r > .13 && warm > .5 && base.g > .84*base.b)));
      float leather = (soft-silk-skin)*float(rough < .64);
      float cloth = soft-silk-skin-leather;

      vec3 n = normal;
      vec3 view = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
      vec3 halfDir = normalize(keyDir+view);
      float nh = dot(n,halfDir);
      float nv = abs(dot(n,view));
      float nl = dot(n,keyDir);
      float threshold = .15+.08*cloth+.05*skin-.08*hair;
      float day = band(nl,threshold);
      float rim = 1.-band(nv,.22);
      // A small additive floor in linear light keeps navy folds distinct
      // from ink even at night. Lift the lit side too for very dark dyes.
      vec3 cool = mix(vec3(.76,.79,1.),sky,.58);
      vec3 shade = mix(vec3(.31,.34,.57),vec3(.51,.235,.26),warm)*cool;
      vec3 floorTint = mix(vec3(.009,.010,.024),vec3(.024,.009,.012),warm);
      vec3 key = .70*vec3(1.) + .38*sun;
      vec3 ink = base*mix(shade,key,day) + floorTint*(1.+.5*day);
      ink += base*paving*.055*(1.-day)*band(-n.y,.36);

      // Matte folds only pick up skylight at grazing angles. Keep the
      // warm scattering strip on the shadow side of the skin terminator.
      ink += cloth*.028*cool*(1.-smoothstep(.04,.36,nv));
      float scatter = skin*(1.-day)*band(nl,threshold-.17);
      ink += scatter*vec3(.35,.085,.026)*sqrt(base.r);
      float ribbon = 1.-band(abs(n.y-.32+.18*n.x*n.x),.105);
      ink += hair*cool*(.16*ribbon*day+.055*rim);
      ink += silk*(.04*cool*rim+.075*base*band(nh,.84)*ribbon);
      ink += leather*vec3(.115,.074,.058)*band(nh,.94)*(.35+.65*rim);

      // A dark reflected horizon directly under a narrow bright band
      // breaks up the lacquer and gilt without rounding the plate faces.
      float horizon = reflect(-view,n).y;
      float trough = band(horizon,-.17)*(1.-band(horizon,.12));
      // Fade a subpixel reflection instead of flashing single white pixels.
      float stripe = (1.-band(abs(horizon-.16),.04))*min(1.,.12/max(fwidth(horizon),.001));
      float glint = max(stripe*band(nl,.04),band(nh,.976+.015*rough));
      ink = mix(ink,.30*ink+.48*floorTint,hard*trough);
      ink += glint*(lacquer*vec3(.62,.69,.83)+gold*vec3(1.,.83,.44));
      ink += rim*(.11*lacquer+.38*gold)*vec3(1.,.57,.15);

      // Stretch the specular lobe along the skinned grinding direction.
      // Keep the painted temper line bright even when turned from the key.
      vec3 axis = vBlade.xyz/max(length(vBlade.xyz),.0001);
      vec3 across = cross(n,axis);
      float crossGrain = dot(halfDir,across)/max(length(across),.0001);
      float along = dot(halfDir,axis);
      float streak = (1.-band(crossGrain*crossGrain+.035*along*along,.018))*band(nh,.54);
      float edgeLight = max(smoothstep(.62,.85,base.g),smoothstep(.13,.32,vBlade.w));
      ink += steel*vec3(.71,.86,1.)*(.76*streak+.18*stripe+.63*edgeLight+.15*rim);
      ink += rim*(skin*skinRim + bloodRim*vec3(.85,.018,.036));
      ink += (lamp(lampA,lightA,n)+lamp(lampB,lightB,n)) * (1.-.62*cloth-.35*skin);
      ink += totalEmissiveRadiance;
      ink = mix(ink,vec3(.17,.67,1.),frost*(.14+.52*rim));
      ink = mix(ink,vec3(1.,.86,.69),flash*(.53+.4*rim));
    #endif
    if (split > 0. || dissolve > 0.) {
      vec2 p = vRest.xy - vec2(0.,.48);
      vec2 chip = floor(mat2(14.,-7.,3.,15.)*p);
      float noise = fract(sin(dot(chip,vec2(12.9898,78.233)))*43758.5453);
      float edge = abs(p.y+p.x*fracture)+.053*noise-dissolve*(.89+.62*abs(fracture));
      if (edge < 0. || dissolve >= 1.) discard;
      ink = mix(ink,embers*1.3+.1,max(split,dissolve)*(1.-smoothstep(.025,.1,edge)));
    }
    gl_FragColor = vec4(ink,diffuseColor.a);
    #include <colorspace_fragment>
  }
`;

// WebGLPrograms derives USE_MAP, the UV channel and tangent-space defines
// from the material properties. The samplers and UV matrices are uniforms.
const maps = [
  "map",
  "roughnessMap",
  "metalnessMap",
  "normalMap",
  "emissiveMap",
] as const;
function cel(
  source: Material,
  mesh: Mesh,
  state: ReturnType<typeof stageUniforms>,
  bladeAxis: Vector3,
  outline = 0,
) {
  const pbr = source as MeshStandardMaterial;
  const title = source.name + " " + mesh.name;
  const restFrame = mesh.matrixWorld.clone();
  const shader = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    name: outline ? "Ink" : source.name,
    defines: {
      ...(outline ? { HULL: 1 } : {}),
      ...(/scarf|streamer/i.test(title) ? { SCARF: 1 } : {}),
    },
    side: outline ? BackSide : source.side,
    vertexColors: source.vertexColors,
    transparent: source.transparent,
    depthWrite: source.depthWrite,
    alphaTest: source.alphaTest,
    uniforms: {
      ...state,
      restFrame: { value: restFrame },
      unitHeight: {
        value: 1 / new Vector3().setFromMatrixColumn(restFrame, 1).length(),
      },
      outline: { value: outline },
      bladeAxis: { value: bladeAxis },
      organic: {
        value: Number(/skin|face|flesh|organic|muscle/i.test(title)),
      },
      diffuse: { value: pbr.color },
      roughness: { value: pbr.roughness ?? 1 },
      metalness: { value: pbr.metalness ?? 0 },
      normalScale: { value: pbr.normalScale },
      emissive: {
        value:
          pbr.emissive?.clone().multiplyScalar(pbr.emissiveIntensity) ??
          new Vector3(),
      },
      opacity: { value: source.opacity },
      alphaTest: { value: source.alphaTest },
    },
  });
  Object.assign(shader, { normalMapType: pbr.normalMapType });
  for (const key of maps) {
    const texture = pbr[key];
    if (!texture || (outline && key !== "map")) continue;
    texture.updateMatrix();
    Object.assign(shader, { [key]: texture });
    shader.uniforms[key] = { value: texture };
    shader.uniforms[key + "Transform"] = { value: texture.matrix };
  }
  return shader;
}

// The same paint and roughness occur on both the mane and costume.
// Tag the dominant joint once on the shared geometry. W controls ink
// pressure on densely layered details independently of their finish.
function markRegions(mesh: SkinnedMesh, hasBlade: boolean) {
  const { geometry, skeleton } = mesh;
  if (geometry.hasAttribute("region")) return;
  const regions = skeleton.bones.map(({ name }) => [
    Number(name === "hair"),
    Number(/^(scarf|train\d+)$/.test(name)),
    Number(hasBlade && (name === "weapon" || name === "tip")),
    /hand|grip|thumb|free/i.test(name)
      ? 0.42
      : /knee|elbow|thigh|hair|weapon/i.test(name)
        ? 0.69
        : 1,
  ]);
  const indices = geometry.getAttribute("skinIndex");
  const weights = geometry.getAttribute("skinWeight");
  const data = new Float32Array(indices.count * 4);
  for (let i = 0; i < indices.count; i++) {
    let joint = 0;
    for (let j = 1; j < 4; j++)
      if (weights.getComponent(i, j) > weights.getComponent(i, joint))
        joint = j;
    data.set(regions[indices.getComponent(i, joint)], i * 4);
  }
  geometry.setAttribute("region", new Float32BufferAttribute(data, 4));
}

// Weld coincident normals across UV islands and hard shading edges only
// for the hull. Keep the author's normals, weights and indices untouched.
function smoothNormals(geometry: BufferGeometry) {
  if (geometry.hasAttribute("smoothNormal")) return;
  const positions = geometry.getAttribute("position");
  const normals = geometry.getAttribute("normal");
  const groups = new Map<string, Vector3>();
  const sums: Vector3[] = [];
  const v = new Vector3();
  for (let i = 0; i < positions.count; i++) {
    v.fromBufferAttribute(positions, i);
    const key = v.x + "," + v.y + "," + v.z;
    let sum = groups.get(key);
    if (!sum) {
      sum = new Vector3();
      groups.set(key, sum);
    }
    sums.push(sum.add(v.fromBufferAttribute(normals, i)));
  }
  const data = new Float32Array(positions.count * 3);
  sums.forEach((sum, i) => {
    if (sum.lengthSq() < 1e-10) v.fromBufferAttribute(normals, i);
    else v.copy(sum).normalize();
    v.toArray(data, i * 3);
  });
  geometry.setAttribute("smoothNormal", new Float32BufferAttribute(data, 3));
}

function materials(mesh: Mesh, convert: (source: Material) => ShaderMaterial) {
  return Array.isArray(mesh.material)
    ? mesh.material.map(convert)
    : convert(mesh.material);
}

export async function loadGlbRig(
  url: string,
  opts: { outline?: number; hero?: boolean } = {},
): Promise<Rig | null> {
  if (typeof window === "undefined" || typeof fetch !== "function") return null;
  try {
    const { scene } = await new GLTFLoader().loadAsync(url);
    const root = new Group(),
      frame = new Group();
    root.add(frame);
    frame.add(scene);
    const rig = mapBones(root);
    const key = url
      .split(/[?#]/)[0]
      .split("/")
      .pop()
      ?.replace(/\.glb$/i, "");
    const id = [...models].find(([, name]) => key === name)?.[0];
    if (!opts.hero && id) {
      if (id >= 100) root.userData.keeper = id - 100;
      else root.userData.enemy = id;
    }
    const meshes: Mesh[] = [];
    scene.traverse((node) => {
      if (node instanceof Mesh) meshes.push(node);
    });
    if (!meshes.some((mesh) => mesh instanceof SkinnedMesh)) return null;

    // GLTFLoader has already converted Blender's up axis. Average the two
    // lateral axes so a staggered hip and shoulder cancel each other out.
    root.updateMatrixWorld(true);
    const hip = rig.hips.getWorldPosition(new Vector3());
    function lateral(near: Bone, far: Bone) {
      return near
        .getWorldPosition(new Vector3())
        .sub(far.getWorldPosition(new Vector3()))
        .setY(0)
        .normalize();
    }
    const side = lateral(rig.thigh, rig.offThigh).add(
      lateral(rig.arm, rig.offArm),
    );
    frame.rotation.y = -Math.atan2(side.x, side.z);
    root.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(root, true);
    const height = bounds.max.y - bounds.min.y;
    if (!(height > 0 && Number.isFinite(height))) return null;
    frame.scale.setScalar(1 / height);
    frame.position
      .set(-hip.x, -bounds.min.y, -hip.z)
      .applyQuaternion(frame.quaternion)
      .divideScalar(height);
    root.updateMatrixWorld(true);

    const state = stageUniforms(root.userData.enemy);
    const width = opts.outline ?? (opts.hero ? 0.0038 : 0.0035);
    const blade = rig.tip
      .getWorldPosition(new Vector3())
      .sub(rig.weapon.getWorldPosition(new Vector3()));
    for (const mesh of meshes) {
      if (!mesh.geometry.hasAttribute("normal"))
        mesh.geometry.computeVertexNormals();
      const bladeAxis = blade
        .clone()
        .transformDirection(mesh.matrixWorld.clone().invert());
      const surface = materials(mesh, (source) =>
        cel(source, mesh, state, bladeAxis),
      );
      if (mesh instanceof SkinnedMesh) {
        markRegions(
          mesh,
          opts.hero || key === "hero" || key === "lord" || key === "imp",
        );
        mesh.frustumCulled = false;
        if (width > 0) {
          smoothNormals(mesh.geometry);
          const hull = new SkinnedMesh(
            mesh.geometry,
            materials(mesh, (source) =>
              cel(source, mesh, state, bladeAxis, width),
            ),
          );
          hull.name = "Ink";
          hull.frustumCulled = false;
          hull.bindMode = mesh.bindMode;
          hull.bind(mesh.skeleton, mesh.bindMatrix);
          mesh.add(hull);
        }
      }
      mesh.material = surface;
    }
    root.updateMatrixWorld(true);
    return rig;
  } catch {
    return null;
  }
}

// IK operates on unrotated, unit-height controls with -Y limb segments.
// Drive the original armature through its bind axes instead of rewriting
// Blender's bone rolls, local offsets or inverse bind matrices.
export function createGlbActor(
  template: Rig,
  previous?: { rig: Rig; shader: ShaderMaterial },
) {
  const visual = clone(template.root) as Group;
  const bones = mapBones(visual);
  const root = previous?.rig.root ?? new Group();
  Object.assign(root.userData, visual.userData);
  const state = previous?.shader.uniforms ?? stageUniforms(root.userData.enemy);
  let shader: ShaderMaterial | undefined;
  visual.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (
      node instanceof SkinnedMesh &&
      node.parent instanceof SkinnedMesh &&
      node.name === "Ink"
    )
      node.skeleton = node.parent.skeleton;
    node.material = materials(node, (source) => {
      const base = source as ShaderMaterial & MeshStandardMaterial;
      const material = new ShaderMaterial({
        vertexShader,
        fragmentShader,
        name: base.name,
        defines: base.defines,
        uniforms: { ...base.uniforms, ...state },
        side: base.side,
        transparent: base.transparent,
        depthWrite: base.depthWrite,
        vertexColors: base.vertexColors,
        alphaTest: base.alphaTest,
      });
      Object.assign(material, { normalMapType: base.normalMapType });
      for (const key of maps) Object.assign(material, { [key]: base[key] });
      shader ??= material;
      return material;
    });
  });
  visual.updateMatrixWorld(true);
  const links = new Map<Object3D, { control: Object3D; axis: Quaternion }>();
  const down = new Vector3(0, -1, 0);
  const ends = new Map<Bone, Bone>([
    [bones.arm, bones.elbow],
    [bones.elbow, bones.hand],
    [bones.offArm, bones.offElbow],
    [bones.offElbow, bones.offHand],
    [bones.thigh, bones.knee],
    [bones.knee, bones.foot],
    [bones.offThigh, bones.offKnee],
    [bones.offKnee, bones.offFoot],
  ]);
  const rig = previous?.rig ?? ({ root, height: 1 } as Rig);
  for (const name of [...joints, ...extras]) {
    const bone = bones[name];
    if (!bone) continue;
    const control =
      root.getObjectByName(name) ??
      (name === "tip" ? previous?.rig.tip : undefined) ??
      new Bone();
    control.name = name;
    if (name.startsWith("train"))
      control.userData.flex = [Number(name.at(-1)), 0.93, 1];
    Object.assign(rig, { [name]: control });
    const axis = new Quaternion();
    const end = ends.get(bone);
    if (end && root.userData.enemy !== 3) {
      const offset = end
        .getWorldPosition(new Vector3())
        .sub(bone.getWorldPosition(new Vector3()));
      if (offset.lengthSq()) axis.setFromUnitVectors(offset.normalize(), down);
    }
    links.set(bone, { control, axis });
  }
  const updates: (() => void)[] = [];
  for (const [bone, { control, axis }] of links) {
    const parent = bone.parent!;
    let ancestor: Object3D = parent;
    while (ancestor !== visual && !links.has(ancestor))
      ancestor = ancestor.parent!;
    const link = links.get(ancestor);
    const host = link?.control ?? root;
    if (control.parent !== host) host.add(control);
    // Cancel the parent's bind rotation, apply the solver's local pose,
    // then restore the child's bind rotation. Cache both sides once.
    const pre = parent.getWorldQuaternion(new Quaternion());
    control.position
      .setFromMatrixPosition(bone.matrixWorld)
      .sub(new Vector3().setFromMatrixPosition(ancestor.matrixWorld));
    if (link) {
      control.position.applyQuaternion(link.axis);
      pre.premultiply(link.axis);
    }
    pre.invert();
    const post = axis
      .clone()
      .multiply(bone.getWorldQuaternion(new Quaternion()));
    updates.push(() =>
      bone.quaternion.copy(pre).multiply(control.quaternion).multiply(post),
    );
    if (bone === bones.hips || bone === bones.torso) {
      const origin = control.position.clone();
      const rest = bone.position.clone();
      const scale = new Vector3().setFromMatrixScale(parent.matrixWorld);
      updates.push(() =>
        bone.position
          .copy(control.position)
          .sub(origin)
          .applyQuaternion(pre)
          .divide(scale)
          .add(rest),
      );
    }
  }
  // Blender empties are not skin joints. The weapon control has identity
  // bind axes, so express both sockets in the normalized rest frame before
  // parenting the visual to a potentially posed, scaled or mirrored actor.
  const origin = bones.weapon.getWorldPosition(new Vector3());
  for (const name of ["primaryGrip", "supportGrip"]) {
    const socket = bones.weapon.getObjectByName(name);
    if (!socket) continue;
    const control = rig.weapon.getObjectByName(name) ?? new Bone();
    control.name = name;
    socket.matrixWorld.decompose(
      control.position,
      control.quaternion,
      control.scale,
    );
    control.position.sub(origin);
    if (control.parent !== rig.weapon) rig.weapon.add(control);
  }
  root.add(visual);
  return {
    rig,
    shader: shader!,
    syncPose: () => {
      for (const apply of updates) apply();
    },
  };
}
