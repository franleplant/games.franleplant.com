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
// Stage lighting receives the actor's primary shader after pose sync.
const posedRigs = new WeakMap<ShaderMaterial, Rig>();
export function posedRig(shader: ShaderMaterial) {
  return posedRigs.get(shader);
}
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

function stageUniforms(enemy?: number, keeper?: number) {
  return {
    clock: { value: 0 },
    oni: { value: Number(keeper === 0) },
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
  uniform vec3 keyDir;
  uniform vec2 scarfPull;
  varying vec3 vViewPosition, vRest;
  #ifdef USE_SKINNING
    attribute vec4 region;
  #endif
  #ifdef HULL
    attribute vec4 smoothNormal;
    varying float vKey;
  #else
    uniform vec3 bladeAxis, hairAxis, drapeAxis;
    varying vec3 vRegion;
    varying vec4 vBlade;
  #endif
  void main() {
    #include <uv_vertex>
    #include <color_vertex>
    #include <beginnormal_vertex>
    #ifdef HULL
      objectNormal = smoothNormal.xyz;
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
      float width = px * clamp(1.34 + .24 * outline * size / px, 1.34, 1.95);
      // BackSide reverses the normal. Expand along the screen tangent.
      vec3 outward = -normalize(transformedNormal);
      vec3 view = isOrthographic ? vec3(0.,0.,1.) : normalize(-eye.xyz);
      vec3 tangent = outward - view * dot(view,outward);
      // Local radius in pixels. Thin piping loses pressure before the
      // limb carrying it, even when both share one joint and material.
      float radius = smoothNormal.w * length(modelViewMatrix[1].xyz) / px;
      float detail = smoothstep(.55,3.6,radius);
      float profile = 1.-smoothstep(.18,.77,abs(dot(outward,view)));
      vKey = smoothstep(-.16,.68,dot(outward,keyDir));
      float pressure = mix(.11,1.,detail) * mix(.06,1.,profile);
      pressure *= 1.13 - .48*vKey;
      eye.xyz += tangent * width * pressure * region.w;
      // Put the inverted hull behind nearby surfaces while retaining its
      // full projected width against the background.
      float recess = float(region.x < -.5 || region.z < -.5);
      eye.xyz -= view * (max(2.5*width,size*.048) +
        size*(.062*(1.-detail*region.w) + .047*recess));
    #else
      // Both swords are authored edge down. Track the bevel in bind
      // space and the grinding direction in the animated view frame.
      vBlade.w = -normalize(mat3(restFrame) * normal).y;
      #ifdef USE_SKINNING
        vRegion = region.xyz;
        vec3 axis = region.x > .5 ? hairAxis : region.z < -.5 ? drapeAxis : bladeAxis;
        vBlade.xyz = mat3(modelViewMatrix) * mat3(skinMatrix) * axis;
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
  #ifdef HULL
    varying float vKey;
  #else
    varying vec3 vRegion;
    varying vec4 vBlade;
  #endif
  uniform vec3 diffuse, emissive, keyDir, sky, sun, paving, skinRim, embers;
  uniform vec3 lampA, lampB, lightA, lightB;
  uniform float roughness, metalness, opacity, organic, porcelain, oni;
  #ifdef FLAME
    uniform float uTime;
    // Rest coordinates keep the current attached to a swinging odachi.
    // The emissive atlas supplies the authored falloff across each tongue.
    vec3 flame(vec2 p, vec3 paint) {
      float drift = p.y*58. - uTime*16.;
      float wave = sin(p.x*37. + drift + .9*sin(p.x*21.-uTime*7.));
      float curl = sin(p.x*83. - uTime*22. + 1.85*wave + drift*.51);
      float crackle = sin(p.x*149.+drift*1.73+2.*curl);
      float fuel = sqrt(paint.g);
      float heat = fuel + (.17*wave + .105*curl)*(1.-.63*fuel);
      vec3 tip = vec3(.62+.37*wave,.003,.012) +
        vec3(.54,.095,0.)*smoothstep(.71,.96,crackle);
      vec3 fire = mix(tip,vec3(1.35,.115,.002),smoothstep(.04,.21,heat));
      fire = mix(fire,vec3(1.6,.64,.012),smoothstep(.29,.39,heat));
      return mix(fire,vec3(1.8,1.26,.88),smoothstep(.54,.74,heat));
    }
  #endif
  uniform float flash, frost, bloodRim, fracture, split, dissolve;
  float band(float v, float edge) {
    float w = clamp(.52*fwidth(v), .002, .095);
    return smoothstep(edge-w, edge+w, v);
  }
  // Integrate a thin reflection over its screen footprint as the plate turns.
  float stripe(float d, float radius) {
    float w = max(.002, .5*fwidth(d));
    return clamp((radius+w-abs(d))/(2.*w),0.,min(1.,radius/w));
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
      vec3 ink = mix(vec3(.006,.003,.016),sun*vec3(.19,.086,.08),vKey);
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
      float blade = step(.5,vRegion.z);
      float mane = step(.5,vRegion.x);
      float head = step(vRegion.x,-.5);
      // The hero's ivory and ash share a material. Preserve the painted
      // brow and muzzle even where the roughness atlas is minified.
      float mask = porcelain*head*float(base.r >= base.b*.99 || rough < .616);
      float pale = smoothstep(.06,.22,base.b)*step(base.r*.88,base.b);
      float hair = (1.-mask)*pale*max(mane,head*float(rough < .65 && metal < .2));
      float hard = (1.-mask-hair)*float(metal > .27 || rough < .39);
      float gold = hard*float(metal > .48 && base.r > base.g*1.18 && base.g > base.b*1.4);
      float steel = (hard-gold)*float(metal > .32 && (base.g > .19 ||
        (blade > .5 && metal > .48)));
      float lacquer = hard-gold-steel;
      float soft = 1.-hard-mask-hair;
      float flesh = float(base.r > .13 && base.g > base.b && base.r > base.g*1.3);
      float skin = soft*float(organic > .5 || (oni*flesh > .5 && rough > .62) ||
        (vRegion.y < -.5 && flesh > .5 && rough > .72));
      float cloth = soft-skin;
      // The Lord's embroidered train has higher roughness than his armor
      // ties. Use the drape joints as well as the hero's red silk swatch.
      float silk = cloth*float(vRegion.z < -.5 || (rough < .58 && base.r > base.b*2.));
      float cotton = cloth-silk;

      vec3 n = normal;
      vec3 view = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
      vec3 halfDir = normalize(keyDir+view);
      float nh = dot(n,halfDir);
      float nv = abs(dot(n,view));
      float nl = dot(n,keyDir);
      float rim = 1.-band(nv,.25);
      vec3 cool = mix(vec3(.43,.46,1.),sky,.34);
      vec3 key = mix(vec3(1.64,1.35,1.14),sun,.29);
      vec3 amber = mix(vec3(1.,.46,.12),sun,.33);
      float up = smoothstep(-.35,.68,n.y);
      float low = 1.-smoothstep(.05,.62,-vViewPosition.y);
      float road = low * smoothstep(-.16,.84,-n.y);

      // Four planes in linear light. Leave the midtone wide enough for
      // the front of a plate, with a narrow key across its turning edge.
      float incidence = nl + .05*hair + .12*mask;
      float terminator = .16;
      float w = clamp(.52*fwidth(incidence),.012,.10)+.032*cotton+.072*skin+.105*mask;
      float fill = smoothstep(-.38-w,-.38+w,incidence);
      float mid = smoothstep(terminator-w,terminator+w,incidence);
      float lit = smoothstep(.66-w,.66+w,incidence);
      vec3 shade = mix(vec3(.145,.135,.27),vec3(.39,.37,.56),fill)*cool;
      shade += .045*cool*up;
      shade = mix(shade,mix(vec3(.32,.13,.05),vec3(.67,.39,.13),fill),gold);
      vec3 light = mix(mix(shade,vec3(.83,.77,.86),mid),key,lit);
      // Lift dark dyes without turning the mask apertures or gold grey.
      vec3 lift = cool*(.005+.009*fill+.023*mid+.043*lit);
      vec3 ink = base*light + lift*(.12*cloth+.28*cotton+.63*lacquer);
      // Narrow transmitted light on the shadow side of the terminator.
      float scatter = 1.-smoothstep(.03,.29,abs(nl-terminator+.07));
      vec3 fleshShadow = mix(vec3(.27,.045,.095),vec3(.63,.19,.18),fill);
      vec3 fleshLight = mix(vec3(1.12,.67,.48),key,lit);
      vec3 rouge = base*mix(fleshShadow,fleshLight,mid) +
        vec3(.17,.025,.003)*scatter + vec3(.026,.001,.006)*(1.-mid);
      ink = mix(ink,rouge,skin);
      ink += road*paving*(.009+.17*base)*(1.+.4*skin);
      ink += cotton*cool*.013*smoothstep(.68,.99,nh);

      // Satin reflects along turning folds. The normals follow the posed
      // train, while a wide, tinted highlight keeps its embroidery visible.
      vec3 reflected = reflect(-view,n);
      vec3 axis = vBlade.xyz/max(length(vBlade.xyz),.0001);
      vec3 across = cross(n,axis);
      float grain = dot(halfDir,across)/max(length(across),.0001);
      float fold = stripe(grain-.08,.205)*smoothstep(-.42,.51,nl);
      ink += silk*(base*.67+vec3(.19,.056,.048))*(fold+.22*rim);

      // A continuous ribbon in the common mane frame. Individual strand
      // normals shade the mass but cannot split or displace the ribbon.
      float along = dot(halfDir,axis);
      float halo = vRegion.x-1.41 + .095*along + .46*vRegion.y*vRegion.y;
      float sheen = stripe(halo,.056)*mane;
      vec3 ash = base*(vec3(.14,.17,.36)+.16*fill+.29*mid+.23*lit);
      ash += .032*up*cool;
      ash = mix(ash,vec3(1.,.96,.84),sheen*(.42+.29*mid));
      ink = mix(ink,ash,hair);
      float ivory = smoothstep(.28,.70,base.g);
      vec3 glaze = base*mix(vec3(.42,.51,.79),vec3(1.03,.96,.87),.23*fill+.55*mid+.22*lit);
      glaze += ivory*(.19*band(nh,.86)+.035*up);
      ink = mix(ink,glaze,mask);

      // Broad sky and horizon reflections describe the plate curvature.
      float horizon = reflected.y+.19*keyDir.x*reflected.x;
      float trough = band(horizon,-.4)*(1.-band(horizon,.04));
      float panel = stripe(horizon-.39,.185)*smoothstep(-.43,.47,nl);
      float glint = band(nh,.995-.024*rough);
      float shoulder = band(nh,.92-.08*rough);
      ink *= 1.-lacquer*.54*trough;
      ink += lacquer*mix(cool,vec3(1.,.9,.72),.31)*.32*panel;
      ink += gold*(vec3(1.,.49,.078)*(.23*shoulder+.24*rim+.29*panel)
        + vec3(1.,.91,.48)*(glint+.63*stripe(horizon+.51,.058)+.43*rim));
      float streak = stripe(vRegion.y-.56-.13*grain,.085)*blade;
      // Keep a narrow white edge even when the ground bevel takes up
      // a third of the face of the cleaver.
      float bevel = max(smoothstep(.64,.88,base.g),smoothstep(.2,.31,vBlade.w));
      float razor = bevel*(1.-band(vRegion.y,.12))*blade;
      ink += steel*vec3(.66,.84,1.)*(.71*streak+.12*shoulder+.61*glint+
        .33*panel+.28*bevel*blade+.99*razor+.3*rim+.07*blade);

      // Trace only the sunward silhouette, including on mirrored actors.
      float edge = smoothstep(.12,.74,nl)*(1.-band(nv,.39));
      ink += edge*amber*(.55*skin+.43*hair+.75*hard+.21*mask*ivory+.44*cloth);
      ink += rim*(.16*cool*smoothstep(.21,.82,-nl)*(cloth+hard+hair)
        + .46*skin*skinRim + bloodRim*vec3(.85,.018,.036));
      vec3 spill = lamp(lampA,lightA,n)+lamp(lampB,lightB,n);
      ink += spill*(hard+.54*skin+.34*cloth+.49*hair+.26*mask*ivory);
      ink += totalEmissiveRadiance;
      #ifdef FLAME
        // The eyes share this emissive draw with the weapon.
        if (blade > .5) ink = flame(vRest.xy,base);
      #endif
      ink = mix(ink,vec3(.17,.67,1.),frost*(.14+.52*rim));
      ink = mix(ink,vec3(1.,.86,.69),flash*(.17+.67*rim));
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
  drapeAxis: Vector3,
  outline = 0,
) {
  const pbr = source as MeshStandardMaterial;
  const title = source.name + " " + mesh.name;
  const flame =
    /fire|flame/i.test(title) &&
    pbr.emissiveIntensity > 0 &&
    pbr.emissive.getHex() !== 0;
  const restFrame = mesh.matrixWorld.clone();
  const shader = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    name: outline ? "Ink" : source.name,
    defines: {
      ...(outline ? { HULL: 1 } : {}),
      ...(flame && !outline ? { FLAME: 1 } : {}),
      ...(/scarf|streamer/i.test(title) ? { SCARF: 1 } : {}),
    },
    side: outline ? BackSide : source.side,
    vertexColors: source.vertexColors,
    transparent: source.transparent,
    depthWrite: source.depthWrite,
    alphaTest: source.alphaTest,
    uniforms: {
      ...state,
      uTime: state.clock,
      restFrame: { value: restFrame },
      unitHeight: {
        value: 1 / new Vector3().setFromMatrixColumn(restFrame, 1).length(),
      },
      outline: { value: outline },
      bladeAxis: { value: bladeAxis },
      drapeAxis: { value: drapeAxis },
      hairAxis: {
        value: new Vector3(-1, 0, 0).transformDirection(
          restFrame.clone().invert(),
        ),
      },
      porcelain: { value: Number(/porcelain/i.test(title)) },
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
  const regions = skeleton.bones.map(({ name }) => {
    const hand = /hand|grip|thumb|free/i.test(name);
    const head = name === "head";
    const drape = /^(scarf|train)/.test(name);
    const blade = hasBlade && (name === "weapon" || name === "tip");
    return [
      head ? -1 : Number(name === "hair"),
      hand ? -1 : 0,
      drape ? -1 : Number(blade),
      hand ? 0.18 : head ? 0.68 : blade ? 0.48 : drape ? 0.76 : 1,
    ];
  });
  const indices = geometry.getAttribute("skinIndex");
  const weights = geometry.getAttribute("skinWeight");
  const data = new Float32Array(indices.count * 4);
  const position = geometry.getAttribute("position");
  const point = new Vector3();
  const mane = new Box3();
  // Blade cross sections share X in the bind mesh. Normalize the width
  // independently at each station so a glint follows the curved spine
  // and tapers to the point, even on the broad cleaver.
  const sections = new Map<number, { low: number; high: number }>();
  const station = (i: number) => Math.round(position.getX(i) * 1000);
  for (let i = 0; i < indices.count; i++) {
    let joint = 0;
    for (let j = 1; j < 4; j++)
      if (weights.getComponent(i, j) > weights.getComponent(i, joint))
        joint = j;
    data.set(regions[indices.getComponent(i, joint)], i * 4);
    if (data[i * 4 + 2] === 1) {
      const key = station(i);
      const y = position.getY(i);
      const span = sections.get(key);
      if (span) {
        span.low = Math.min(span.low, y);
        span.high = Math.max(span.high, y);
      } else sections.set(key, { low: y, high: y });
    }
    if (data[i * 4] === 1) {
      mane.expandByPoint(
        point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld),
      );
    }
  }
  if (sections.size) {
    for (let i = 0; i < indices.count; i++) {
      if (data[i * 4 + 2] !== 1) continue;
      const { low, high } = sections.get(station(i))!;
      data[i * 4 + 1] =
        high > low ? (position.getY(i) - low) / (high - low) : 0;
    }
  }
  // Cache a common root-to-tip coordinate across disconnected hair islands.
  if (!mane.isEmpty()) {
    const span = mane.getSize(new Vector3());
    const center = mane.getCenter(new Vector3());
    for (let i = 0; i < indices.count; i++) {
      if (data[i * 4] !== 1) continue;
      point
        .fromBufferAttribute(position, i)
        .applyMatrix4(mesh.matrixWorld)
        .sub(center);
      data[i * 4] = 1.5 - point.x / Math.max(span.x, 0.0001);
      data[i * 4 + 1] = point.y / Math.max(span.y, 0.0001);
      data[i * 4 + 3] = 0.77 - 0.42 * (data[i * 4] - 1);
    }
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
  const data = new Float32Array(positions.count * 4);
  sums.forEach((sum, i) => {
    if (sum.lengthSq() < 1e-10) v.fromBufferAttribute(normals, i);
    else v.copy(sum).normalize();
    v.toArray(data, i * 4);
    data[i * 4 + 3] = 1;
  });
  // Estimate the tightest local radius as chord length / normal change.
  // Cache it with the welded normal, then project to pixels per instance.
  const index = geometry.index;
  const count = index?.count ?? positions.count;
  const a = new Vector3(),
    b = new Vector3();
  for (let i = 0; i < count; i++) {
    const next = i % 3 === 2 ? i - 2 : i + 1;
    const j = index ? index.getX(i) : i;
    const k = index ? index.getX(next) : next;
    const turn = a.fromArray(data, j * 4).distanceTo(b.fromArray(data, k * 4));
    if (turn < 0.08) continue;
    const chord = a
      .fromBufferAttribute(positions, j)
      .distanceTo(b.fromBufferAttribute(positions, k));
    if (chord < 1e-6) continue;
    const radius = chord / turn;
    data[j * 4 + 3] = Math.min(data[j * 4 + 3], radius);
    data[k * 4 + 3] = Math.min(data[k * 4 + 3], radius);
  }
  geometry.setAttribute("smoothNormal", new Float32BufferAttribute(data, 4));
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

    const state = stageUniforms(root.userData.enemy, root.userData.keeper);
    const width = opts.outline ?? (opts.hero ? 0.0038 : 0.0035);
    const blade = rig.tip
      .getWorldPosition(new Vector3())
      .sub(rig.weapon.getWorldPosition(new Vector3()));
    const drape = rig.train2
      ? rig.train2
          .getWorldPosition(new Vector3())
          .sub(rig.scarf.getWorldPosition(new Vector3()))
      : new Vector3(-1, 0, 0);
    for (const mesh of meshes) {
      if (!mesh.geometry.hasAttribute("normal"))
        mesh.geometry.computeVertexNormals();
      const inverse = mesh.matrixWorld.clone().invert();
      const bladeAxis = blade.clone().transformDirection(inverse);
      const drapeAxis = drape.clone().transformDirection(inverse);
      const surface = materials(mesh, (source) =>
        cel(source, mesh, state, bladeAxis, drapeAxis),
      );
      if (mesh instanceof SkinnedMesh) {
        markRegions(
          mesh,
          opts.hero ||
            key === "hero" ||
            key === "lord" ||
            key === "imp" ||
            key === "ogre",
        );
        mesh.frustumCulled = false;
        if (width > 0) {
          smoothNormals(mesh.geometry);
          const hull = new SkinnedMesh(
            mesh.geometry,
            materials(mesh, (source) =>
              cel(source, mesh, state, bladeAxis, drapeAxis, width),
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
  const state =
    previous?.shader.uniforms ??
    stageUniforms(root.userData.enemy, root.userData.keeper);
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
        uniforms: { ...base.uniforms, ...state, uTime: state.clock },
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
  posedRigs.set(shader!, rig);
  return {
    rig,
    shader: shader!,
    syncPose: () => {
      for (const apply of updates) apply();
    },
  };
}
