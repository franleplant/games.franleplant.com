import {
  BackSide,
  Bone,
  Box3,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  Quaternion,
  ShaderMaterial,
  SkinnedMesh,
  Vector2,
  Vector3,
  Vector4,
  type BufferGeometry,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { ashHeight, project } from "./combat-fx.ts";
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
    lord: { value: Number(keeper === 2) },
    odachiStart: { value: new Vector3() },
    odachiSpan: { value: new Vector3() },
    odachiHeat: { value: 0 },
    steam: { value: new Vector3() },
    counter: { value: 0 },
    pixel: { value: 1 / 160 },
    screenPixel: { value: 0 },
    detailGain: { value: 1 },
    inkScale: { value: 1 },
    bounceTint: { value: new Vector3() },
    scarfPull: { value: new Vector2() },
    keyDir: { value: new Vector3(-0.46, 0.72, 0.52).normalize() },
    flash: { value: 0 },
    dissolve: { value: 0 },
    ashFrame: { value: new Vector4(0, 0, 1, 0) },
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
    tide: { value: new Vector3() },
    embers: { value: new Vector3(1, 0.46, 0.11) },
    fracture: { value: 0 },
    split: { value: 0 },
  };
}

// Both hull and paint sample the same view-space pool. Z holds inverse
// radius squared for the lamps, but power for the traveling Tide front.
const combatLights = `
  uniform vec3 lampA, lampB, lightA, lightB, tide;
  uniform float bloodRim;
  const vec3 tideHue = vec3(.022,.87,1.);
  const vec3 bloodHue = vec3(1.18,.009,.028);
  vec3 moonDirection() {
    return normalize(vec3(-keyDir.x,.81,-.53));
  }
  float poolGain(vec2 delta, float invRadius2) {
    float gain = max(0.,1.-dot(delta,delta)*invRadius2);
    return gain*gain;
  }
`;

const vertexShader = `
  #include <common>
  #include <uv_pars_vertex>
  #include <color_pars_vertex>
  #include <normal_pars_vertex>
  #include <skinning_pars_vertex>
  uniform mat4 restFrame;
  uniform float pixel, screenPixel, outline, unitHeight, detailGain, inkScale;
  uniform vec3 keyDir;
  #ifdef FLAME
    uniform float lord, oni, uTime;
    uniform vec3 steam;
    varying vec2 vFire;
  #endif
  uniform vec2 scarfPull;
  varying vec3 vViewPosition, vRest;
  #ifdef USE_SKINNING
    attribute vec4 region;
    attribute float seam;
    #ifdef FORM
      attribute vec3 form;
    #endif
    #ifdef HULL
      attribute vec4 smoothNormal;
    #endif
  #endif
  #ifdef HULL
    ${combatLights}
    varying float vKey, vMane, vHead;
    varying vec3 vSpill;
    vec3 edgeLight(vec3 pos, vec3 tint, vec2 eye, vec2 outward) {
      vec2 d = pos.xy-eye;
      float facing = dot(outward,d)*inversesqrt(dot(d,d)+.0324);
      return tint*poolGain(d,pos.z)*smoothstep(-.18,.74,facing);
    }
  #else
    uniform vec3 bladeAxis, hairAxis;
    varying vec3 vRegion;
    varying vec3 vSeam;
    varying vec4 vBlade;
    varying vec4 vForm;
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
    float size = length(modelViewMatrix[1].xyz) * unitHeight;
    float px = pixel * (isOrthographic ? 1. : -eye.z);
    #if defined(FLAME) && !defined(HULL)
      // Bind-space distance above the curved cutting edge. The first
      // .06 units contain the rigid hot steel. Bend only the free tongues.
      float h = position.y - (.41 + .10*position.x*position.x);
      vFire = vec2(position.x,h);
      if (region.z > .5 && lord > .5) {
        float freeTip = smoothstep(.058,.245,h);
        float phase = position.x*16. + h*17. - uTime*12.;
        float eddy = sin(phase + .46*sin(position.x*11. - uTime*7.));
        float gust = sin(position.x*23. - h*8. + uTime*16. + .41*eddy);
        vec3 bend = vec3(.029*eddy+.006*gust,.026*gust+.009*eddy,.014*gust);
        eye.xyz += mat3(modelViewMatrix)*mat3(skinMatrix)*bend*freeTip;
        if (steam.z > 0.) {
          // Measure at the foot of each tongue before pushing its tip.
          // Tide travels right in view space even when the weapon rolls.
          vec3 stem = vec3(0.,h-.058,0.);
          vec2 root = eye.xy - (mat3(modelViewMatrix)*mat3(skinMatrix)*stem).xy;
          vec2 d = root-steam.xy;
          float gustFront = steam.z*(1.-smoothstep(.035,.36,dot(d,d)));
          eye.xy += vec2(.22+.026*eddy,.082+.032*gust)*freeTip*gustFront;
        }
      }
    #endif
    #ifdef FLAME
      // Thicken the two eye slits around their sloping bind-space axes
      // at play size. Leave the brow jewel and blade at authored scale.
      if (region.x < -.5 && position.y < .93 && lord+oni > .5) {
        float center = mix(.9,.902,oni)+.19*abs(position.z);
        vec3 offset = vec3(.002, .56*(position.y-center), 0.);
        eye.xyz += mat3(modelViewMatrix)*mat3(skinMatrix)*offset*(1.-detailGain);
      }
    #endif
    #ifdef FORM
      mat3 pose = mat3(modelViewMatrix) * mat3(skinMatrix);
      // Expand the actual cross section about its curved centerline in
      // both passes. Preserve foreshortening along the blade and its taper.
      if (region.z > 1.5) {
        vec2 side = vec2(-pose[0].y,pose[0].x);
        side /= max(length(side),.0001);
        vec2 section = vec2(dot(side,pose[1].xy),dot(side,pose[2].xy));
        float span = length(section * vec2(1.,.36)) * form.z;
        float floorPx = 3.25 * smoothstep(0.,.014,form.z);
        float expand = max(0.,floorPx*px/max(span,.00001)-1.);
        eye.xy += side * dot(section,form.xy) * expand;
      }
    #endif
    #ifdef SCARF
      eye.xy += scarfPull * smoothstep(.12,.5,-vRest.x);
    #endif
    #ifdef HULL
      // The layer can be supersampled, capped or enlarged by the lens.
      // Extrude in final canvas pixels, including during the duel push.
      float unit = screenPixel > 0. ? screenPixel : px;
      vec3 outward = -normalize(transformedNormal);
      vec2 dir = outward.xy / max(length(outward.xy),.25);
      float radius = smoothNormal.w * length(modelViewMatrix[1].xyz) / unit;
      float detail = smoothstep(.55,3.6,radius);
      float weight = clamp(region.w * (.65+.35*detail),0.,1.);
      float facing = dot(dir,keyDir.xy)/max(length(keyDir.xy),.001);
      vKey = smoothstep(.2,.85,facing);
      vMane = step(.5,region.x);
      vHead = step(region.x,-.5);
      // Evaluate before extrusion so the rim and ink share a boundary.
      float moon = smoothstep(-.45,.58,dot(dir,moonDirection().xy));
      vSpill = bloodHue*bloodRim*(.22+.78*moon);
      if (any(greaterThan(lightA,vec3(0.)))) vSpill += edgeLight(lampA,lightA,eye.xy,dir);
      if (any(greaterThan(lightB,vec3(0.)))) vSpill += edgeLight(lampB,lightB,eye.xy,dir);
      if (tide.z > 0.) vSpill += edgeLight(vec3(tide.xy,.64),tideHue*tide.z,eye.xy,dir);
      float bright = smoothstep(.015,1.,max(vSpill.r,max(vSpill.g,vSpill.b)));
      // Budget line weight in displayed pixels. The stage's inkScale
      // already tracks the lens, so saturate the model-space term here.
      float stroke = min(outline*size/unit,1.5);
      // At distance, thin the interior ink before it closes the gaps
      // between trim and plate. Keep the outer line at least a pixel.
      float readable = smoothstep(85.,205.,size/max(unit,px));
      float contour = mix(.46,.92,weight);
      float silhouette = (1.04+.43*weight+.20*stroke)*inkScale;
      // Let only broad, sun-facing profiles catch the key. The smoothed
      // normal moves with the skin, including through a mirrored lunge.
      float rake = smoothstep(.49,.89,facing)*(1.-smoothstep(.44,.94,abs(outward.z)));
      float rimWidth = max(rake,.83*bright)*(.48+.75*detail+.36*vHead)*(1.-.38*vMane);
      // The train and scarf keep their ink silhouette without a hot outline.
      if (region.z < -.5) rimWidth = 0.;
      #ifdef PORCELAIN
        silhouette = mix(silhouette,1.64*inkScale,vHead);
        rimWidth *= 1.-vHead;
      #endif
      // Keep the lee side bold. Limit thinning where sun and spell coincide
      // and preserve a legible silhouette on the capped gameplay layer.
      float pressureDrop = min(.62,.42*vKey+.52*bright);
      float shadow = (1.-vKey)*(1.-bright);
      silhouette *= 1.+.19*shadow-pressureDrop;
      silhouette = clamp(silhouette*(.82+.18*readable),
        max(1.-readable,min((.74-.23*vKey)*px/unit,1.05)),1.94);
      rimWidth *= (.64+.14*detail)*inkScale*(.65+.35*readable);
      // Tighten internal lines on rivets, fingers and steeply turning faces.
      #ifdef CONTOUR
        float profile = 1.-smoothstep(.3,.86,abs(outward.z));
        float pressure = detail*profile;
        // Let the independent silhouette and sun rim carry the shape.
        // Keep a little joint separation, losing the fine locks first.
        float jointInk = .28*weight*detail*(1.-vMane);
        pressure *= mix(jointInk,.76*weight,detailGain);
        #ifdef PORCELAIN
          pressure = mix(pressure,profile*detail*.89,vHead);
        #endif
        pressure *= .48+.52*readable;
        if (region.z > 1.5) pressure = 1.;
        eye.xy += dir * unit * max(.6,contour) * (1.-pressureDrop) * pressure * inkScale;
        eye.z -= max(1.5*unit,size*(.018+.04*(1.-weight)));
      #else
        // Both outer passes sit behind all painted surfaces. Only their
        // difference remains dark on the lit side of the silhouette.
        #ifdef RIM
          eye.xy += dir * unit * rimWidth;
        #else
          eye.xy += dir * unit * (rimWidth+silhouette);
        #endif
      #endif
    #else
      // Both swords are authored edge down. Track the bevel in bind
      // space and the grinding direction in the animated view frame.
      vBlade.w = -normalize(mat3(restFrame) * normal).y;
      vForm = vec4(0.,0.,0.,1.-detailGain);
      #ifdef FORM
        if (region.z < 1.5) vForm.xyz = pose * form / max(size,.0001);
      #endif
      #ifdef USE_SKINNING
        vRegion = region.xyz;
        // Keep creases in bind space, but measure sole lift after skinning.
        vSeam = vec3(position.y,seam,(restFrame*vec4(transformed,1.)).y);
        vec3 axis = abs(region.x) > .5 ? hairAxis : bladeAxis;
        vBlade.xyz = mat3(modelViewMatrix) * mat3(skinMatrix) * axis;
      #else
        vRegion = vec3(0.);
        vSeam = vec3(0.);
        vBlade.xyz = mat3(modelViewMatrix) * bladeAxis;
      #endif
    #endif
    vViewPosition = -eye.xyz;
    gl_Position = projectionMatrix * eye;
    #ifdef SILHOUETTE
      gl_Position.z = .99 * gl_Position.w;
    #elif defined(RIM)
      gl_Position.z = .98 * gl_Position.w;
    #endif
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
    varying float vKey, vMane, vHead;
    varying vec3 vSpill;
  #else
    varying vec3 vRegion;
    varying vec3 vSeam;
    varying vec4 vBlade;
    varying vec4 vForm;
  #endif
  uniform vec3 diffuse, emissive, keyDir, sky, sun, paving, skinRim, embers;
  ${combatLights}
  uniform vec3 bounceTint;
  uniform float roughness, metalness, opacity, organic, oni, lord, counter;
  #ifdef ODACHI
    uniform vec3 odachiStart, odachiSpan;
    uniform float odachiHeat;
    // Closest point on the burning length, in the same view frame as
    // the posed plate. Scale the falloff with the sword, even in close-up.
    vec4 odachiLight() {
      vec3 toGuard = (viewMatrix * vec4(odachiStart,1.)).xyz + vViewPosition;
      vec3 span = mat3(viewMatrix)*odachiSpan;
      float invLength2 = 1./max(dot(span,span),.0001);
      float along = clamp(-dot(toGuard,span)*invLength2,.1,.97);
      vec3 ray = toGuard + along*span;
      float dist2 = dot(ray,ray)*invLength2;
      float falloff = 1.-smoothstep(.015,.68,dist2);
      return vec4(ray*inversesqrt(dot(ray,ray)+.0001),odachiHeat*falloff);
    }
  #endif
  #ifdef FLAME
    uniform float uTime;
    uniform vec3 steam;
    varying vec2 vFire;
    // Rest coordinates keep the current attached to a swinging odachi.
    // The emissive atlas supplies the authored falloff across each tongue.
    vec3 flame(vec2 p, vec3 paint) {
      float drift = p.y*58. - uTime*16.;
      float wave = sin(p.x*37. + drift + .9*sin(p.x*21.-uTime*7.));
      float curl = sin(p.x*83. - uTime*22. + 1.85*wave + drift*.51);
      float root = 1.-smoothstep(.05,.29,p.y);
      float heat = .62*sqrt(paint.g) + .38*root + .16*wave + .09*curl;
      vec3 fire = mix(vec3(.47,.002,.018),vec3(1.,.077,.003),smoothstep(.06,.42,heat));
      fire = mix(fire,vec3(1.,.53,.013),smoothstep(.38,.74,heat));
      return mix(fire,vec3(1.,.98,.78),smoothstep(.72,1.05,heat));
    }
  #endif
  uniform float flash, frost, fracture, split, dissolve;
  uniform vec4 ashFrame;
  uniform float pixel;
  float band(float v, float edge) {
    float w = clamp(.52*fwidth(v), .002, .095);
    return smoothstep(edge-w, edge+w, v);
  }
  // Coverage of the three boundaries, from the occluded core out to
  // the highlight. Only the edge of each painted shape is filtered.
  vec3 celRamp(vec3 core, vec3 middle, vec3 key, vec3 highlight, vec3 coverage) {
    vec3 paint = mix(core,middle,coverage.x);
    paint = mix(paint,key,coverage.y);
    return mix(paint,highlight,coverage.z);
  }
  float cutInk(float distanceToEdge) {
    float aa = max(.0001, .42*fwidth(distanceToEdge));
    return smoothstep(-aa,aa,distanceToEdge);
  }
  // Integrate a thin reflection over its screen footprint as the plate turns.
  float stripe(float d, float radius) {
    float w = max(.002, .5*fwidth(d));
    return clamp((radius+w-abs(d))/(2.*w),0.,min(1.,radius/w));
  }
  // Keep shadow tips registered to the locks as the mane bends.
  float maneShadow(vec2 uv, float along) {
    float x = uv.x-1.;
    #ifdef ODACHI
      // Three pointed cuts separate the crown, two swept locks and nape.
      // Stagger their roots to keep the ivory planes connected at the skull.
      float y = uv.y;
      float crown = min(.52*(x-.08),.104-.132*x)-abs(y+.18*x-.226);
      float sweep = .086-.125*x-abs(y+.31*x-.042);
      float nape = min(.45*(x-.18),.109-.12*x)-abs(y+.24*x+.151);
      return cutInk(max(crown,max(sweep,nape)));
    #else
      float y = uv.y+.048*along;
      float wedge = .17-.22*x-abs(y+.34*x-.092);
      float notch = .24*(x-.31)-abs(y-.38*x+.34);
      float under = -.26+.16*x-y;
      return cutInk(max(max(wedge,notch),under));
    #endif
  }
  float plateShadow(float d) {
    return .57*stripe(d,.007)+.43*stripe(d+.006,.019);
  }
  float contactAO(vec2 seam, float hard, float up) {
    float y = seam.x;
    float chest = 1.-step(.5,abs(seam.y-1.));
    float arm = 1.-step(.5,abs(seam.y-2.));
    float leg = 1.-step(.5,abs(seam.y-3.));
    float collar = max(stripe(y-.842,.016),.66*stripe(y-.826,.021));
    float obi = max(stripe(y-.525,.012),stripe(y-.594,.009));
    float joint = arm*(1.-smoothstep(.005,.032,abs(y-.60)))
      +leg*(1.-smoothstep(.006,.037,abs(y-.28)));
    // Offset the shadow under each overlap. A narrow core sits inside
    // the softer return so the upper edge stays available for the key.
    float plate = (chest+arm+leg)*plateShadow(y-chest*.675-arm*.693-leg*.363);
    plate = max(plate,chest*plateShadow(y-.74));
    float shoulder = arm*max(stripe(y-.767,.009),.56*stripe(y-.756,.019));
    float occlusion = max(chest*max(collar,obi),max(joint,hard*max(plate,shoulder)));
    // Leave the exposed tops of knees and elbows clear of the shadow.
    float depth = mix(.67*(.64-.46*up),.93-.62*up,hard);
    return 1.-depth*occlusion;
  }
  #ifndef HULL
  // Resolve the finish once per fragment. Each source gets its own
  // reflection angle, strand half-vector and source-facing edge.
  struct Finish {
    vec3 normal, view, reflected, strand;
    float fresnel, grazing, gold, lacquer, steel, skyLine, edge, hair, fibers, cloth, skin;
  };
  vec3 response(Finish f, vec3 dir, vec3 tint) {
    float facing = dot(f.normal,dir);
    float wrap = smoothstep(-.54,.76,facing);
    float rim = f.fresnel*wrap;
    float mirror = dot(f.reflected,dir);
    float power = max(tint.r,max(tint.g,tint.b));
    // Cyan lacks red, violet lacks green. Separate both from the warm
    // blade and key, then spread their reflection over the facing planes.
    float chroma = max(tint.r-4.*tint.g,tint.b-min(tint.r,tint.g))/max(power,.0001);
    float spell = smoothstep(.29,.76,chroma);
    float arc = smoothstep(-.16,.53,facing)*f.grazing;
    float coat = smoothstep(.62,.985,mirror);
    float flare = spell*(.24*wrap+1.86*arc+.72*coat);
    // A small incandescent core keeps gold readable even in blue light.
    float pin = stripe(1.-mirror,.005);
    vec3 gilt = tint*vec3(1.,.74,.34)*(.025*wrap+1.23*rim+.57*smoothstep(.94,.997,mirror));
    gilt += (2.32*tint+power*vec3(1.,.78,.38))*pin+tint*flare;
    float gloss = .022*wrap+.51*rim+flare+coat*(.39+.47*coat);
    float steel = .04*wrap+.86*band(mirror,.976)+.69*rim+1.19*flare+
      (.08+.92*wrap)*(.58*f.skyLine+1.38*f.edge);
    vec3 metal = steel*mix(tint,power*vec3(.57,.8,1.),.18);
    // Tangent lobes share the same breaks as the sunlit bands.
    vec3 halfRay = dir+f.view;
    float tilt = dot(f.strand,halfRay)*inversesqrt(dot(halfRay,halfRay)+.0001);
    float sheen = (1.-smoothstep(.045,.23,abs(tilt-.12)))*f.fibers;
    float scatter = smoothstep(.02,.82,-facing)*(.19+.81*sqrt(f.fresnel));
    float mane = .13*wrap+.48*scatter+.68*sheen*(.25+.75*wrap);
    float scatterEdge = 1.-smoothstep(.0,.42,abs(facing+.075));
    vec3 flesh = tint*(.28*wrap+.42*rim)+power*vec3(.087,.018,.009)*scatterEdge;
    float fabric = .11*wrap+.27*spell*rim;
    return f.gold*gilt+f.steel*metal+f.skin*flesh+
      tint*(f.lacquer*gloss+f.hair*mane+f.cloth*fabric);
  }
  vec3 lamp(vec3 pos, vec3 tint, Finish f, inout vec3 pool) {
    vec2 d = pos.xy + vViewPosition.xy;
    float gain = poolGain(d,pos.z);
    pool += tint*gain;
    // The stage supplies swatches as RGB fractions. Restore saturation
    // before the final sRGB conversion without squaring light intensity.
    float peak = max(max(tint.r,tint.g),max(tint.b,.0001));
    tint *= mix(vec3(1.),tint/peak,.68);
    return gain*response(f,normalize(vec3(d,.18)),tint);
  }
  #endif
  void main() {
    vec4 diffuseColor = vec4(diffuse, opacity);
    #include <map_fragment>
    vec3 pigment = diffuseColor.rgb;
    #include <color_fragment>
    #include <alphatest_fragment>
    #ifdef HULL
      #ifdef FLAME
        // Keep the eye sockets inked. Fire has no opaque black border.
        if (vHead < .5) discard;
      #endif
      vec3 ink = mix(vec3(.004,.002,.012),vec3(.042,.017,.031),vKey);
      ink = mix(ink,vec3(.014,.022,.064),vMane);
      #if defined(RIM) || defined(CONTOUR)
        vec3 rimColor = mix(vec3(1.,.96,.83),sun,.57);
        float power = max(vSpill.r,max(vSpill.g,vSpill.b));
        rimColor = mix(rimColor,vSpill/max(.001,power),smoothstep(.01,.59,power));
        #ifdef RIM
          ink = rimColor*(.48+.22*vKey+.26*vHead-.12*vMane);
        #else
          // Internal contours separate plates. Reserve the bright rim
          // for the independent outer hull and the crown of the head.
          ink = mix(ink,rimColor,.09*vHead*smoothstep(.73,.98,vKey));
        #endif
      #endif
      #ifdef PORCELAIN
        ink = mix(ink,vec3(.005,.003,.017),vHead);
      #endif
    #else
      #include <normal_fragment_begin>
      #include <normal_fragment_maps>
      #include <roughnessmap_fragment>
      #include <metalnessmap_fragment>
      vec3 totalEmissiveRadiance = emissive;
      #include <emissivemap_fragment>
      // Resolve the atlas finish from roughness, metalness and unoccluded
      // albedo. A baked crevice must never change the material.
      vec3 base = pigment;
      float rough = roughnessFactor;
      float metal = metalnessFactor;
      float blade = step(.5,vRegion.z);
      float mane = step(.5,vRegion.x);
      float head = step(vRegion.x,-.5);
      // The hero's ivory and ash share a material. Preserve the painted
      // brow and muzzle even where the roughness atlas is minified.
      float mask = 0.;
      #ifdef PORCELAIN
        mask = head*float(base.r >= base.b*.99 || rough < .616);
      #endif
      float pale = smoothstep(.06,.22,base.b)*step(base.r*.88,base.b);
      float hair = (1.-mask)*max(mane*step(metal,.2),
        pale*head*float(rough < .65 && metal < .2));
      // Metallic flecks in the train atlas are woven into the fabric.
      float drape = step(vRegion.z,-.5);
      float hard = (1.-mask-hair)*(1.-drape)*float(metal > .27 || rough < .39);
      // The brightest tips of the crest and horns have near-equal red
      // and green. Their low blue still distinguishes them from steel.
      float gold = hard*float(metal > .48 && base.r >= base.g && base.g > base.b*1.4);
      bool silverPaint = base.g > .19 && base.b >= .82*base.r;
      float steel = (hard-gold)*float(metal > .32 && (silverPaint ||
        (blade > .5 && metal > .48)));
      float lacquer = hard-gold-steel;
      float soft = 1.-hard-mask-hair;
      // Vermilion on the Oni's shared atlas crosses from orange into
      // crimson. The blue channel overtakes green in the darker swatches.
      float flesh = float(base.r > .13 && base.r > max(base.g,base.b)*1.65);
      float skin = soft*float(organic > .5 || (oni*flesh > .5 && rough > .62) ||
        (vRegion.y < -.5 && flesh > .5 && base.g > base.b && rough > .72));
      float cloth = soft-skin;
      // The Lord's embroidered train has higher roughness than his armor
      // ties. Use the drape joints as well as the hero's red silk swatch.
      float silk = cloth*max(drape,float(rough < .64 && base.r > base.b*2.));
      float cotton = cloth-silk;
      // The red channel stores baked visibility. Retain the cooler RGB
      // variation on the yokai, spending most of the AO on band placement
      // instead of multiplying a second black gradient over the paint.
      float cavity = 0.;
      #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
        cavity = clamp(1.-vColor.r,0.,.7);
        base = diffuseColor.rgb / (1.-.72*cavity);
      #endif
      float recess = smoothstep(.09,.49,cavity);
      float exposed = 1.-.88*recess;
      float small = vForm.w;
      float detail = 1.-small;
      float group = lord*(1.-blade);
      float body = max(0.,vRegion.y)*(1.-mane)*(1.-blade);
      float muscle = skin*(1.-head)*step(0.,vRegion.y)*max(oni,organic);
      // Only the hull welds normals. Bias the *threshold* across a posed
      // deltoid or plate, keeping every split and bevel in the light field.
      vec3 n = normal;
      vec3 view = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
      vec3 halfDir = normalize(keyDir+view);
      float nh = dot(n,halfDir);
      float nv = abs(dot(n,view));
      float nl = dot(n,keyDir);
      float rim = 1.-band(nv,.25);
      float fresnel = pow(clamp(1.-nv,0.,1.),3.);
      // Three supplies the skinned, normal-mapped surface and the stage
      // key in view space. Undo camera pitch for the terrace and sky.
      vec3 worldN = n*mat3(viewMatrix);
      vec3 worldHalf = halfDir*mat3(viewMatrix);
      float up = smoothstep(-.35,.68,worldN.y);
      float low = 1.-smoothstep(.07,.58,vSeam.z);
      float down = max(0.,-worldN.y);
      vec3 cool = mix(vec3(.32,.44,1.04),sky,.78);
      vec3 warm = mix(vec3(1.23,1.06,.95),sun,.61);
      vec3 ambient = mix(paving,sky,.31+.69*up);
      vec3 fill = (.019+.024*up)*ambient+.27*bounceTint;
      float mass = dot(vForm.xyz,keyDir);
      float incidence = .88*nl+.12*n.y+.38*mass*max(muscle,group*hard);
      incidence -= (.53+.14*hard)*recess;
      float middle = band(incidence,-.19+.18*lacquer);
      float lit = band(incidence,.33+.16*lacquer);
      float edge = rim*band(nl,.29);
      float glint = band(nh,.981+.012*hard);

      // Vermilion sits just inside the terminator. Its width follows
      // incidence, so it stays attached to the cheek and flexing limbs.
      float ochre = smoothstep(.045,.32,base.g/max(.01,base.r));
      vec3 plum = mix(vec3(.085,.008,.061),vec3(.16,.037,.068),ochre);
      vec3 vermilion = mix(vec3(.59,.039,.019),vec3(.83,.135,.036),ochre);
      vec3 coral = mix(vec3(.94,.126,.076),vec3(1.08,.37,.13),ochre);
      float terminator = .09+.18*muscle;
      float cheek = smoothstep(terminator-.14,terminator+.11,incidence);
      float warmth = 1.-smoothstep(.035,.26,abs(incidence-terminator+.075));
      float skinEdge = smoothstep(.52,.91,1.-nv)*smoothstep(.06,.61,nl);
      vec3 rouge = celRamp(plum,vermilion,coral,vec3(1.27,.66,.35),
        vec3(cheek,band(incidence,terminator+.24),skinEdge*exposed*(.71-.29*head)));
      vec3 ink = rouge*(.25+.73*base.r)+base*vec3(.14,.42,.32);
      ink += mix(vec3(.21,.031,.014),vec3(.26,.065,.019),ochre)*warmth*exposed;
      ink += (skinRim*.065+cool*.029)*up*(1.-lit)*exposed;

      // Wrap the key into turning cloth, withdrawing it inside baked folds.
      float wrap = (incidence+.36*exposed)/1.36;
      float fold = smoothstep(.67,.98,wrap)*exposed;
      vec3 dye = celRamp(base*vec3(.078,.065,.19)+.12*fill,
        base*vec3(.36,.34,.55)+.36*fill,base*warm*.83+.38*fill,
        base*warm+.42*fill,
        vec3(smoothstep(-.17,.13,wrap),smoothstep(.34,.61,wrap),fold));
      ink = mix(ink,dye,cloth);
      float matte = 0.;
      #ifdef LINEN
        // Both sleeves and pleats contain pale blue thread. Separate the
        // dyes by joint, keeping the scarlet sash and ivory bindings intact.
        float weave = cotton*(1.-blade)*step(.71,rough)
          *smoothstep(.002,.012,pigment.b-pigment.r);
        matte = weave*step(.5,vRegion.y);
        ink += weave*bounceTint*(.16+.53*lit);
        float openFold = lit;
        #ifdef USE_MAP
          // Carry the same ridges across the UV seam on both raised legs.
          float drop = clamp((vMapUv.y-.865)/.125,0.,1.);
          float u = vMapUv.x;
          float front = .025-.016*drop-abs(u-.842-.022*drop);
          float back = .014-.009*drop-abs(u-.914+.016*drop);
          float inner = .024-.014*drop-min(abs(u-.769),abs(u-1.0034));
          float tuck = vMapUv.y-.873-.24*min(abs(u-.862),.059);
          openFold = cutInk(min(tuck,max(max(front,back),inner)));
        #endif
        vec3 indigo = vec3(.006,.009,.033)+base*.09;
        vec3 blue = bounceTint*1.18+vec3(.054,.065,.12)+base*.32;
        float pleat = wrap+.52*(openFold-.66);
        vec3 hakama = celRamp(indigo,indigo+fill*.94,blue,blue+.045*cool,
          vec3(band(pleat,-.02),band(pleat,.57),fold*openFold));
        ink = mix(ink,hakama,matte);
        float hand = step(vRegion.y,-.5)*cotton*(1.-mane);
        ink += hand*(bounceTint*(.32+.72*lit)+base*.19*(1.-lit));
      #endif
      // Measure inward turns per unit of bind-space surface. The cape and
      // mane have little baked occlusion away from their attachment points.
      float footprint = max(.0001,length(dFdx(vRest))+length(dFdy(vRest)));
      float inward = -(dFdx(n.x)+dFdy(n.y))/footprint;
      float crease = cloth*smoothstep(2.,19.,inward)*(1.-.46*lit);
      float valley = max(recess,smoothstep(8.,46.,inward));

      // Lock a pearl arc to the common root-to-tip frame. Local normals
      // carve cool planes beneath it while the large cuts read at play size.
      vec3 axis = vBlade.xyz/max(length(vBlade.xyz),.0001);
      float along = dot(halfDir,axis);
      float halo = vRegion.x-1.41 + .105*along + .51*vRegion.y*vRegion.y;
      float taper = smoothstep(-.29,.14,vRegion.y+.11*lord);
      float ribbon = mix(.016,.044,taper)+.019*small;
      float wedge = maneShadow(vRegion.xy,along)*mane;
      float sweep = vRegion.y+.12*(vRegion.x-1.5);
      // Project the posed sweep onto each lock. A shifted second lobe
      // catches light on the far side of the main pearl band.
      vec3 strand = axis-n*dot(axis,n);
      float tilt = dot(halfDir,strand)/max(length(strand),.12);
      // Anchor the gaps in bind space. Filter each frequency separately
      // so distant locks keep their larger breaks as fine strands disappear.
      float strandUV = mix(5.*vRest.y-.64*vRest.x,sweep,mane)+.42*vRest.z;
      float phase = 63.*strandUV;
      float fine = 217.*strandUV+1.7*sin(phase*.37);
      float tufts = sin(phase)*(1.-smoothstep(1.35,3.14,fwidth(phase)));
      float threads = sin(fine)*(1.-smoothstep(1.35,3.14,fwidth(fine)));
      float fibers = smoothstep(-.46,.22,tufts+.77*threads);
      halo += .043*tilt+.026*tufts+.013*threads;
      float sheen = stripe(halo,ribbon)*fibers
        *(1.-.64*smoothstep(.16,.58,abs(tilt-.12)));
      float secondary = stripe(halo-.084-.047*tilt,.42*ribbon)
        *(1.-smoothstep(.15,.61,abs(tilt+.24)));
      sheen = max(sheen,.77*secondary*(1.-.84*fibers))*mane*band(taper,.19);
      // Short locks under the mask share the head joint and have no mane UVs.
      sheen += head*fibers*stripe(tilt-.12,.081+.034*small)*smoothstep(-.2,.55,nl);
      float under = mane*(1.-band(sweep+.026*along,-.32));
      float lock = incidence+.25*mane-.41*under-.29*valley;
      float pearl = max(min(1.,1.55*sheen),.7*fibers*edge)*exposed;
      vec3 ash = celRamp(vec3(.074,.064,.19),vec3(.34,.355,.62),
        vec3(.71,.76,.96),vec3(1.18,1.09,.97),
        vec3(band(lock,-.27)*(1.-wedge),band(lock,.24)*(1.-wedge),
          pearl*(1.-wedge)));
      float backlight = smoothstep(.14,.94,-nl)*smoothstep(.35,.94,1.-nv);
      float breaks = stripe(halo,1.45*ribbon)*mane*(1.-fibers);
      vec3 locks = ash*mix(base,vec3(1.),.74*lord)*(1.-.43*breaks);
      locks += exposed*(1.-.89*wedge)*(.26*cool*backlight+.19*warm*sheen);
      ink = mix(ink,locks,hair);
      float ivory = smoothstep(.28,.70,base.g);
      float porcelain = max(stripe(1.-nh,.008+.004*small),.68*edge)*exposed;
      vec3 glaze = base*celRamp(vec3(.14,.17,.35),vec3(.51,.59,.82),
        vec3(.88,.85,.81),vec3(1.18,1.17,1.14),vec3(middle,lit,porcelain));
      glaze += ivory*.37*porcelain;
      // Recover vermilion coverage where the markings filter into ivory.
      float paint = smoothstep(.07,.39,base.r-max(base.g,base.b))*small*mask;
      glaze = mix(glaze,vec3(.74,.009,.018)*(.72+.28*lit),paint);
      ivory *= 1.-paint;
      glaze *= mix(.30,1.,smoothstep(.014,.13,max(base.r,base.g)));
      ink = mix(ink,glaze,mask);

      // Keep the long sky reflection coherent across the Lord's lamellae.
      // The local horizon bends the cut on bevels and smaller fittings.
      vec3 reflected = reflect(-view,n);
      float reflectedUp = dot(reflected,viewMatrix[1].xyz);
      float horizon = reflectedUp+.19*keyDir.x*reflected.x;
      float slope = dot(vForm.xyz,normalize(vec3(.44*keyDir.x,1.,.22)));
      float mirror = mix(horizon-.29,slope-.14,.48*group);
      float lip = stripe(mirror,mix(.038,.027,group)*(1.+.65*small));
      float reflection = lip*band(nl,.02)*exposed;
      float armor = group*(1.-head)*step(.5,vSeam.y);
      float greave = step(2.5,vSeam.y)*(1.-smoothstep(.29,.46,vSeam.x));
      float polish = mix(.64+.21*detail,1.,max(head,blade))
        *(1.-armor*(.12+.18*greave));
      // A tall solar reflection sweeps sideways as the joint turns.
      // Curve it over the posed plate so even flat facets catch a moving
      // sliver. Integrate the hot center over the pixel at gameplay size.
      vec3 lateral = cross(vec3(0.,1.,0.),worldHalf);
      lateral /= max(.001,length(lateral));
      float curvature = dot(vForm.xyz,mat3(viewMatrix)*lateral);
      float delta = dot(worldN,lateral)+.31*group*curvature;
      float ribbonLight = stripe(delta,.047+.028*small);
      float flare = smoothstep(.73,.975,nh)*(.65*ribbonLight+
        .35*(1.-smoothstep(.05,.22,abs(delta))));
      // The clearcoat reflects across several plates while the pigment
      // underneath stays dark and picks up warm light from the terrace.
      float bevel = (1.-band(nv,.16))*band(nl,.27);
      float gloss = max(.55*smoothstep(.92,.997,nh),flare);
      float skyCoat = 1.-smoothstep(.018,mix(.29,.17,group),abs(mirror));
      float canopy = (.34*skyCoat+.33*lip)*smoothstep(-.29,.43,nl);
      float coat = max(canopy,max(gloss,.71*bevel))
        *exposed*polish;
      // A violet return just below the key separates the lacquer pigment
      // from the cool reflected sky, including on the near-black plates.
      float violet = stripe(incidence-.39,.105)*exposed;
      vec3 plate = celRamp(base*vec3(.066,.045,.146)+.14*fill,
        base*vec3(.41,.25,.61)+.49*fill+vec3(.042,.009,.078)*violet,
        base*warm*.91+.82*fill,
        mix(.72*cool+vec3(.067,.05,.16),.64*sun+.49,gloss),
        vec3(middle,lit,coat));
      ink = mix(ink,plate,lacquer);

      // Bare metal turns from dark slate to silver at the reflected
      // horizon. Preserve a thin bright sky line as the weapon rolls.
      float skySide = band(horizon,.075);
      vec3 slate = vec3(.028,.057,.117)+.051*cool*up;
      vec3 silver = vec3(.26,.33,.42)+cool*(.19+.26*max(0.,horizon));
      vec3 metalSky = mix(slate,silver,skySide);
      float skyLine = stripe(horizon-.12,.034+.017*small);
      vec3 bare = mix(.24*base,metalSky,.76)*(.27+.73*exposed);
      bare += vec3(.71,.91,1.09)*max(skyLine,max(bevel,glint))*exposed*polish;
      ink = mix(ink,bare,steel);
      // Some inlay has painted bronze grooves but no baked AO. Preserve
      // both kinds of recess through the glint and the combat spill.
      float bronze = max(smoothstep(.065,.39,cavity),1.-smoothstep(.16,.46,pigment.r));
      // Integrate the narrow solar pin over a pixel. Its amber shoulder
      // stays visible as a thin fitting rolls away from the half-vector.
      float hotspot = stripe(2.-2.*nh,mix(.0026,.0076,small));
      float shoulder = max(.64*smoothstep(.967,.998,nh),flare);
      float gilt = max(max(.93*bevel,shoulder),.77*reflection);
      vec3 trim = celRamp(base*vec3(.045,.017,.008)+vec3(.006,.002,.001),
        base*vec3(.44,.19,.063)+vec3(.043,.01,.002),
        base*vec3(1.05,.84,.48)+vec3(.16,.072,.009),
        vec3(1.68,1.16,.48),vec3(middle,lit,gilt));
      trim += vec3(1.23,.98,.75)*hotspot+vec3(.41,.25,.082)*fresnel*band(nl,.15);
      trim = mix(trim,vec3(.022,.006,.004),.98*bronze);
      ink = mix(ink,trim,gold);

      // The edge stays continuous as the blade rolls. Only the narrower
      // reflection travels across the grind, leaving a dark temper line.
      vec3 across = cross(n,axis);
      float grain = dot(halfDir,across)/max(length(across),.0001);
      float streak = stripe(vRegion.y-.53-.19*grain,.049+.014*small);
      float spine = stripe(vRegion.y-.9,.084+.058*small);
      float razor = stripe(vRegion.y-.067,.074+.09*small);
      float honed = max(razor,smoothstep(.20,.34,vBlade.w)*(1.-band(vRegion.y,.17)));
      float temper = stripe(vRegion.y-.284,.049+.023*small);
      float rake = smoothstep(-.19,.81,nl)*(.58+.42*abs(grain));
      float edgeFlash = honed*(.36+.91*rake+.68*fresnel);
      vec3 bladePaint = metalSky*(.86-.29*small)*(1.-.79*temper);
      bladePaint += vec3(.47,.72,1.)*(.56*spine+.32*skyLine);
      bladePaint += vec3(.79,.96,1.21)*edgeFlash;
      bladePaint += vec3(.63,.84,1.)*(.62-.26*small)*streak;
      float sword = step(1.5,vRegion.z);
      #ifdef ODACHI
        sword = steel*blade;
        bladePaint += odachiHeat*vec3(.65,.124,.012)*(.14+.86*spine);
      #else
        // Keep the original painted faces of the smaller enemies' weapons.
        ink += steel*blade*vec3(.66,.84,1.)*(.71*streak+edgeFlash+.07);
      #endif
      ink = mix(ink,bladePaint,sword);
      ink += max(steel,sword)*mix(sky,sun,.53)*flare*exposed*(1.-sword*temper);

      float contactLight = mix(contactAO(vSeam.xy,hard,up),1.,max(matte,muscle));
      float occlusion = max(.57*crease,cloth*recess*(.62+.15*(1.-up)));
      occlusion += .23*hard*recess+hair*max(.51*valley,.27*wedge);
      float ao = contactLight*(1.-occlusion);
      float visibility = (.15+.85*exposed)*(1.-.91*gold*bronze);
      // Let the stage dye the dark and middle bands across all finishes.
      // Keep hot reflections and the deepest ink cuts clear.
      vec3 indirect = mix(ambient,sun,.27*middle);
      ink *= mix(vec3(1.),indirect+.23,(.38-.23*lit)*visibility*(1.-gloss*hard));

      float metalEdge = max(sword,steel*blade)*honed;
      float clothGain = (.58*cotton+.46*silk)*(1.-sword);
      Finish finish = Finish(n,view,reflected,strand/max(length(strand),.12),
        fresnel,smoothstep(.16,.68,1.-nv),gold*polish,
        lacquer*polish+.54*mask*ivory,max(steel*polish,sword),
        skyLine,metalEdge,hair*(1.-.74*wedge)*(.78+.22*taper),fibers,clothGain,skin);
      vec3 pool = vec3(0.);
      vec3 spill = vec3(0.);
      if (any(greaterThan(lightA,vec3(0.)))) spill += lamp(lampA,lightA,finish,pool);
      if (any(greaterThan(lightB,vec3(0.)))) spill += lamp(lampB,lightB,finish,pool);
      if (tide.z > 0.) spill += lamp(vec3(tide.xy,.64),tideHue*tide.z,finish,pool);
      #ifdef ODACHI
        vec4 fire = odachiLight();
        spill += response(finish,fire.xyz,vec3(.84,.18,.025))*fire.w*(1.-.19*body)*(.91-.23*armor);
      #endif
      // The moon is a high backlight. Keep its diffuse contribution on
      // upward folds and let each finish shape the red silhouette.
      if (bloodRim > 0.)
        spill += bloodRim*response(finish,moonDirection(),bloodHue);
      // Dyed cloth and skin absorb part of the complementary hue.
      spill *= mix(vec3(1.),.31+.69*sqrt(clamp(base,0.,1.)),soft*(1.-sword));

      // Paving already carries the stage's reflected spell hue. Add a
      // small local return even when the lamp faces away from the plane.
      vec3 bounce = paving+(.24+.32*low)*pool;
      vec3 reflectance = .011+.081*base+.061*hard+.016*skin;
      float terrace = down*(.71+1.41*low)+.36*low*(1.-up);
      terrace += hard*.58*smoothstep(.35,.94,-reflectedUp);
      ink += bounce*reflectance*terrace*visibility;
      ink += bounceTint*(1.-lit)*(.21*skin+.15*hair+.11*mask*ivory);
      ink *= 1.-lord*(body*.14*cotton+armor*.11*greave*hard);

      // Leave room for the hue on bright ivory and polished edges.
      // Roll off overlapping lamps together to keep their color ratios.
      spill *= visibility;
      float peak = max(spill.r,max(spill.g,spill.b));
      spill /= 1.+.36*peak;
      ink = (ink*(1.-min(.59,.49*peak))+spill)*ao;
      #ifdef ODACHI
        float visor = head*(1.-smoothstep(.012,.024,abs(-vRegion.x-.905)));
        ink *= 1.-visor*(1.-.8*gold)*(.79+.16*small);
      #endif
      // A loaded sole occludes reflected light too. Let the extra shadow
      // release as each foot rolls up, independent of the camera pitch.
      float boot = step(2.5,vSeam.y)*(1.-smoothstep(.045,.145,vSeam.x));
      float foot = max(boot,step(vSeam.y,-.5));
      float contact = 1.-smoothstep(.006,.067,vSeam.z);
      float sole = 1.-smoothstep(.003,.024,vSeam.z);
      ink *= 1.-boot*(.38*hard+.43*cloth);
      ink *= 1.-foot*(contact*(.46+.18*(1.-up))+.33*sole);
      ink += totalEmissiveRadiance;
      #ifdef FLAME
        // The eyes share this emissive draw with the weapon and brow jewel.
        if (blade > .5) {
          ink = flame(vFire,base)*(1.-.52*counter);
          // Reserve white for the hiss. Keep the distant tip orange.
          vec2 d = steam.xy + vViewPosition.xy;
          float wet = steam.z*(1.-smoothstep(.04,.46,dot(d,d)));
          ink = mix(ink,ink*vec3(.18,.15,.22)+vec3(.016,.048,.095),wet);
        } else if (head > .5 && (oni > .5 || -vRegion.x < .93))
          ink = vec3(1.5,.58,.035) + vec3(.0,.51,.46)*smoothstep(.1,.72,nv);
      #endif
      ink = mix(ink,vec3(.17,.67,1.),frost*(.14+.52*rim));
      // Let the gold lamp define contact. Keep dark lacquer between the
      // lit planes instead of bleaching the entire body on a riposte.
      float hit = mix(.17+.67*rim,.018+.23*rim,counter);
      // Preserve the dark plate under the flare, especially on greaves
      // far below the wound. Let the local lamp supply the bright accent.
      hit *= 1.-armor*(.58+.21*greave);
      ink = mix(ink,vec3(1.,.86,.69),flash*hit*(1.-.72*head));
    #endif
    if (dissolve > 0.) {
      // Compress even emissive paint and white hair into the same range
      // of charcoal values while retaining the underlying cel shading.
      float burn = smoothstep(0.,.42,dissolve);
      float light = max(0.,dot(ink,vec3(.213,.715,.072)));
      ink = mix(ink,vec3(light),burn);
      vec3 coal = vec3(.006,.005,.009)+vec3(.029,.032,.041)*light/(.23+light);
      #ifdef HULL
        const float gone = .83;
      #else
        const float gone = 1.;
        // Warp the seams in bind space so they bend with the skin. The
        // hottest points sit in occluded folds and on grazing facets.
        vec3 rock = vRest*32.;
        vec3 fault = sin(rock + 1.8*sin(rock.yzx*1.73+rock.zxy*.64));
        float vein = stripe(dot(fault,vec3(.78,.68,.57)),.094);
        float fold = max(recess,1.-ao);
        float heat = vein*(.35+.65*fold)+.48*fresnel+.12*fold;
        float glow = smoothstep(0.,.24,dissolve)*(1.-smoothstep(.48,.95,dissolve));
        coal += glow*heat*mix(vec3(.83,.051,.006),vec3(1.45,.57,.065),
                              smoothstep(.29,.86,heat));
      #endif
      ink = mix(ink,coal,burn);

      // Hash the pixel once per pass, independent of depth and material.
      // A hull can only survive where paint would too.
      if (dissolve > .42) {
        vec3 seed = fract(floor(gl_FragCoord.xyx)*vec3(.1031,.1030,.0973));
        seed += dot(seed,seed.yzx+33.33);
        float grain = fract((seed.x+seed.y)*seed.z);
        if (grain < smoothstep(.42,gone,dissolve)) discard;
      }
    } else if (split > 0. && split < 1.) {
      // The strike glints briefly, without cutting through the model.
      vec2 p = vRest.xy - vec2(0.,.48);
      float glint = 4.*split*(1.-split)*(1.-smoothstep(.004,.034,abs(p.y+p.x*fracture)));
      ink = mix(ink,embers*1.3+.1,glint);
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
  pass: "CONTOUR" | "SILHOUETTE" | "RIM" = "CONTOUR",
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
      ...(outline ? { HULL: 1, [pass]: 1 } : {}),
      ...(mesh.geometry.hasAttribute("form") ? { FORM: 1 } : {}),
      ...(/porcelain/i.test(title) ? { PORCELAIN: 1 } : {}),
      ...(/linen/i.test(title) && !outline ? { LINEN: 1 } : {}),
      ...(flame ? { FLAME: 1 } : {}),
      ...(state.lord.value && !outline && !flame ? { ODACHI: 1 } : {}),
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
      hairAxis: {
        value: new Vector3(-1, 0, 0).transformDirection(
          restFrame.clone().invert(),
        ),
      },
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
    // Opaque hulls need no atlas samples across their three passes.
    if (
      !texture ||
      (outline && (key !== "map" || (!source.alphaTest && !source.transparent)))
    )
      continue;
    texture.updateMatrix();
    Object.assign(shader, { [key]: texture });
    shader.uniforms[key] = { value: texture };
    shader.uniforms[key + "Transform"] = { value: texture.matrix };
  }
  return shader;
}

// Bake soft masks in the authored bind frame, before the Lord's height
// normalization. They follow the skin even when the arms cross the chest.
function bodyWeight(joint: string, y: number, lord: boolean) {
  const { smoothstep } = MathUtils;
  // The hero uses this channel for the hakama, including its waistband.
  // Bind it to the legs so a low sleeve never picks up the trouser dye.
  if (!lord) return Number(/^(hips|thigh|offThigh|knee|offKnee)$/.test(joint));
  switch (joint) {
    case "head":
      return 1 - smoothstep(y, 0.84, 0.87);
    case "neck":
      return 1;
    case "torso":
      return smoothstep(y, 0.766, 0.805);
    case "arm":
    case "offArm":
      return 1 - smoothstep(Math.abs(y - 0.696), 0.012, 0.055);
    case "lumbar":
      return 1 - smoothstep(y, 0.59, 0.622);
    case "hips":
      return 1 - smoothstep(Math.abs(y - 0.526), 0.012, 0.042);
    default:
      return 0;
  }
}

// The same paint and roughness occur on both the mane and costume.
// Tag the dominant joint once on the shared geometry. W controls ink
// pressure on densely layered details independently of their finish.
function markRegions(mesh: SkinnedMesh, key?: string) {
  const { geometry, skeleton } = mesh;
  if (geometry.hasAttribute("region")) return;
  const hero = key === "hero";
  const lord = key === "lord";
  const hasBlade = hero || lord || key === "imp" || key === "ogre";
  const regions = skeleton.bones.map(({ name }) => {
    const hand = /hand|grip|thumb|free/i.test(name);
    const head = name === "head";
    const drape = /^(scarf|train)/.test(name);
    const blade = hasBlade && (name === "weapon" || name === "tip");
    let pressure = 1;
    if (hand) pressure = 0.16;
    else if (head) pressure = hero ? 0.44 : 0.62;
    else if (blade) pressure = 0.48;
    else if (drape) pressure = 0.52;
    return [
      head ? -1 : Number(name === "hair"),
      hand ? -1 : 0,
      drape ? -1 : Number(blade),
      pressure,
    ];
  });
  // The three humanoid exports share the same unscaled bind joints.
  // Classify by bone so crossed arms and trailing silk never pick up an obi.
  const seams = skeleton.bones.map(({ name }) => {
    if (!hero && !lord && key !== "oni") {
      // Negative tags receive sole contact without humanoid armor seams.
      if (key === "wolf" && /^(hand|offHand)$/.test(name)) return -1;
      return key !== "bat" && /^(foot|offFoot)$/.test(name) ? -1 : 0;
    }
    if (/^(neck|torso|lumbar|hips|head)$/.test(name)) return 1;
    if (/^(arm|elbow|offArm|offElbow)$/.test(name)) return 2;
    if (/^(thigh|knee|foot|offThigh|offKnee|offFoot)$/.test(name)) return 3;
    return 0;
  });
  const indices = geometry.getAttribute("skinIndex");
  const weights = geometry.getAttribute("skinWeight");
  const data = new Float32Array(indices.count * 4);
  const seam = new Float32Array(indices.count);
  const position = geometry.getAttribute("position");
  const point = new Vector3();
  const mane = new Box3();
  const volumes = lord || key === "oni" || key === "ogre";
  const form =
    hero || volumes ? new Float32Array(indices.count * 3) : undefined;
  const joints = volumes ? new Uint16Array(indices.count) : undefined;
  const bounds = volumes ? skeleton.bones.map(() => new Box3()) : [];
  // Blade cross sections share X in the bind mesh. Normalize the width
  // independently at each station so a glint follows the curved spine
  // and tapers to the point, even on the broad cleaver.
  const sections = new Map<number, Box3>();
  const station = (i: number) => Math.round(position.getX(i) * 1000);
  for (let i = 0; i < indices.count; i++) {
    let joint = 0;
    for (let j = 1; j < 4; j++)
      if (weights.getComponent(i, j) > weights.getComponent(i, joint))
        joint = j;
    const bone = indices.getComponent(i, joint);
    data.set(regions[bone], i * 4);
    seam[i] = seams[bone];
    point.fromBufferAttribute(position, i);
    // Hands retain their negative tag. Hair and blades get UVs below.
    if ((hero || lord) && regions[bone][1] === 0)
      data[i * 4 + 1] = bodyWeight(skeleton.bones[bone].name, point.y, lord);
    if (joints) {
      joints[i] = bone;
      bounds[bone].expandByPoint(point);
      // Negative X identifies the helmet. Store bind height in its
      // magnitude so the visor and eyes follow even a deeply bowed head.
      if (lord && regions[bone][0] === -1) data[i * 4] = -point.y;
    }
    if (data[i * 4 + 2] === 1) {
      const x = station(i);
      let span = sections.get(x);
      if (!span) {
        span = new Box3();
        sections.set(x, span);
      }
      span.expandByPoint(point);
    }
    if (data[i * 4] === 1) {
      mane.expandByPoint(point.applyMatrix4(mesh.matrixWorld));
    }
  }
  if (joints && form) {
    // Each muscle or plate gets one continuous light field across
    // disconnected islands, split normals and overlapping details.
    const frames = bounds.map((box) => ({
      center: box.getCenter(new Vector3()),
      size: box.getSize(new Vector3()).clampScalar(0.025, Infinity),
    }));
    for (let i = 0; i < joints.length; i++) {
      const { center, size } = frames[joints[i]];
      point
        .fromBufferAttribute(position, i)
        .sub(center)
        .divide(size)
        .toArray(form, i * 3);
    }
  }
  if (sections.size) {
    for (let i = 0; i < indices.count; i++) {
      if (data[i * 4 + 2] !== 1) continue;
      const x = station(i);
      const span = sections.get(x)!;
      const low = span.min.y,
        high = span.max.y;
      data[i * 4 + 1] =
        high > low ? (position.getY(i) - low) / (high - low) : 0;
      // The hero's collar ends at x=.066 in bind space. Leave its gold
      // and the wrapped hilt at their authored width.
      if (hero && form && x > 66) {
        data[i * 4 + 2] = 2;
        span.getCenter(point);
        form.set(
          [position.getY(i) - point.y, position.getZ(i) - point.z, high - low],
          i * 3,
        );
      }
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
  geometry.setAttribute("seam", new Float32BufferAttribute(seam, 1));
  geometry.setAttribute("region", new Float32BufferAttribute(data, 4));
  if (form) geometry.setAttribute("form", new Float32BufferAttribute(form, 3));
}

// Weld only the extruded ink hull across UV islands. The surface shader
// reads the original normal attribute, including coincident split vertices.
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
    for (const mesh of meshes) {
      if (!mesh.geometry.hasAttribute("normal"))
        mesh.geometry.computeVertexNormals();
      const inverse = mesh.matrixWorld.clone().invert();
      const bladeAxis = blade.clone().transformDirection(inverse);
      if (mesh instanceof SkinnedMesh)
        markRegions(mesh, opts.hero ? "hero" : key);
      const surface = materials(mesh, (source) =>
        cel(source, mesh, state, bladeAxis),
      );
      if (mesh instanceof SkinnedMesh) {
        mesh.frustumCulled = false;
        if (width > 0) {
          smoothNormals(mesh.geometry);
          for (const pass of ["CONTOUR", "RIM", "SILHOUETTE"] as const) {
            const hull = new SkinnedMesh(
              mesh.geometry,
              materials(mesh, (source) =>
                cel(source, mesh, state, bladeAxis, width, pass),
              ),
            );
            hull.name = "Ink";
            hull.frustumCulled = false;
            hull.bindMode = mesh.bindMode;
            hull.bind(mesh.skeleton, mesh.bindMatrix);
            mesh.add(hull);
          }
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
  const state = {
    ...stageUniforms(root.userData.enemy, root.userData.keeper),
    ...previous?.shader.uniforms,
  };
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
      if (state.dissolve.value > 0) {
        const { x, y } = project(root.position);
        const { enemy, keeper } = root.userData;
        state.ashFrame.value.set(
          x,
          -y,
          1 / root.scale.y,
          ashHeight(enemy ?? 6, keeper, state.dissolve.value),
        );
      }
    },
  };
}
