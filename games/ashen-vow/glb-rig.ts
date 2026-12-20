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
    varying float vKey, vMane, vHead;
  #else
    uniform vec3 bladeAxis, hairAxis, drapeAxis;
    varying vec3 vRegion;
    varying vec2 vSeam;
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
      float facing = dot(dir,normalize(keyDir.xy));
      vKey = smoothstep(.2,.85,facing);
      vMane = step(.5,region.x);
      vHead = step(region.x,-.5);
      float contour = mix(.52,1.,weight)*(1.-.22*vKey);
      float silhouette = clamp(1.28+.38*weight+outline*size/unit*.1-.19*vKey,1.15,1.83);
      // Let only broad, sun-facing profiles catch the key. The smoothed
      // normal moves with the skin, including through a mirrored lunge.
      float rake = smoothstep(.49,.89,facing)*(1.-smoothstep(.44,.94,abs(outward.z)));
      float rimWidth = rake*(.48+.75*detail+.36*vHead)*(1.-.38*vMane);
      #ifdef PORCELAIN
        silhouette = mix(silhouette,1.72,vHead);
        rimWidth *= 1.-vHead;
      #endif
      silhouette *= inkScale;
      rimWidth *= .8*inkScale;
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
        if (region.z > 1.5) pressure = 1.;
        eye.xy += dir * unit * max(.6,contour) * pressure * inkScale;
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
        vSeam = vec2(position.y,seam);
        vec3 axis = region.x > .5 ? hairAxis : region.z < -.5 ? drapeAxis : bladeAxis;
        vBlade.xyz = mat3(modelViewMatrix) * mat3(skinMatrix) * axis;
      #else
        vRegion = vec3(0.);
        vSeam = vec2(0.);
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
  #else
    varying vec3 vRegion;
    varying vec2 vSeam;
    varying vec4 vBlade;
    varying vec4 vForm;
  #endif
  uniform vec3 diffuse, emissive, keyDir, sky, sun, paving, skinRim, embers;
  uniform vec3 lampA, lampB, lightA, lightB, bounceTint, tide;
  uniform float roughness, metalness, opacity, organic, oni, lord, counter;
  #ifdef ODACHI
    uniform vec3 odachiStart, odachiSpan;
    uniform float odachiHeat;
    // Closest point on the burning length, in the same view frame as
    // the posed plate. Scale the falloff with the sword, even in close-up.
    vec3 fireSpill(vec3 n, float gold, float steel) {
      vec3 toGuard = (viewMatrix * vec4(odachiStart,1.)).xyz + vViewPosition;
      vec3 span = mat3(viewMatrix)*odachiSpan;
      float invLength2 = 1./max(dot(span,span),.0001);
      float along = clamp(-dot(toGuard,span)*invLength2,.1,.97);
      vec3 ray = toGuard + along*span;
      float dist2 = dot(ray,ray)*invLength2;
      float falloff = 1.-smoothstep(.015,.68,dist2);
      float facing = dot(n,ray)*inversesqrt(dot(ray,ray)+.0001);
      float wrap = smoothstep(-.54,.62,facing);
      // Keep the reflected flame narrow so the plate still has a black core.
      vec3 ember = vec3(.22,.034,.004)*wrap*wrap;
      vec3 hot = vec3(.76,.28,.038)*smoothstep(.59,.91,facing);
      return odachiHeat*falloff*(ember+hot*(.73+.42*gold+.18*steel));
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
  uniform float flash, frost, bloodRim, fracture, split, dissolve;
  float band(float v, float edge) {
    float w = clamp(.52*fwidth(v), .002, .095);
    return smoothstep(edge-w, edge+w, v);
  }
  // Coverage across a painted boundary only. No fixed midtone shelf
  // when a close-up spreads the same stroke over more pixels.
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
  float contactAO(vec2 seam, float hard, float up) {
    float y = seam.x;
    float chest = 1.-step(.5,abs(seam.y-1.));
    float arm = 1.-step(.5,abs(seam.y-2.));
    float leg = 1.-step(.5,abs(seam.y-3.));
    float collar = stripe(y-.842,.016);
    float obi = max(stripe(y-.525,.012),stripe(y-.594,.009));
    float joint = arm*(1.-smoothstep(.005,.032,abs(y-.60)))
      +leg*(1.-smoothstep(.006,.037,abs(y-.28)));
    // Offset the shadow under each overlap. A narrow core sits inside
    // the softer return so the upper edge stays available for the key.
    float d = chest*min(abs(y-.675),abs(y-.74))
      +arm*abs(y-.693)+leg*abs(y-.363);
    float plate = (chest+arm+leg)*(.64*stripe(d,.008)+.36*stripe(d,.019));
    float occlusion = max(chest*max(collar,obi),max(joint,hard*plate));
    // Leave the exposed tops of knees and elbows clear of the shadow.
    return 1.-occlusion*(.16+.42*(1.-up)+.18*hard*(1.-up))*(.61+.39*hard);
  }
  vec3 lamp(vec3 pos, vec3 tint, vec3 n) {
    vec2 d = pos.xy + vViewPosition.xy;
    float gain = max(0., 1. - dot(d,d)*pos.z);
    return tint * gain * gain * (.055 + .32*band(dot(n, normalize(vec3(d,.225))),.3));
  }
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
        rimColor = mix(rimColor,vec3(1.,.045,.04),bloodRim);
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
      float mask = 0.;
      #ifdef PORCELAIN
        mask = head*float(base.r >= base.b*.99 || rough < .616);
      #endif
      float pale = smoothstep(.06,.22,base.b)*step(base.r*.88,base.b);
      float hair = (1.-mask)*max(mane*step(metal,.2),
        pale*head*float(rough < .65 && metal < .2));
      float hard = (1.-mask-hair)*float(metal > .27 || rough < .39);
      float gold = hard*float(metal > .48 && base.r > base.g*1.18 && base.g > base.b*1.4);
      float steel = (hard-gold)*float(metal > .32 && (base.g > .19 ||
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
      float silk = cloth*float(vRegion.z < -.5 || (rough < .64 && base.r > base.b*2.));
      float cotton = cloth-silk;
      // Remove baked vertex cavities from the large painted masses.
      // Retain the atlas tattoos, gold inlay and facial modelling.
      float muscle = 0.;
      #ifdef FORM
        muscle = skin*(1.-head)*step(0.,vRegion.y)*max(oni,organic);
      #endif
      float group = lord*(1.-blade);
      float painted = max(muscle,group*hard);
      base = mix(base,pigment,painted);
      float cavity = 0.;
      #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
        cavity = 1.-vColor.r;
      #endif

      // Keep split normals for small features, rims and weapon bevels.
      // Use the posed volume for the broad lights, including spill.
      vec3 massNormal = vForm.xyz/max(length(vForm.xyz),.001);
      vec3 n = mix(normal,massNormal,painted);
      float small = vForm.w;
      float detail = 1.-small;
      vec3 view = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
      vec3 halfDir = normalize(keyDir+view);
      float nh = dot(n,halfDir);
      float nv = abs(dot(n,view));
      float nl = dot(n,keyDir);
      float rim = 1.-band(nv,.25);
      vec3 cool = mix(vec3(.39,.48,.96),sky,.42);
      vec3 key = mix(vec3(1.66,1.31,1.02),sun,.32);
      vec3 amber = mix(vec3(1.,.46,.12),sun,.33);
      float up = smoothstep(-.35,.68,n.y);
      float low = 1.-smoothstep(.07,.58,-vViewPosition.y);
      float road = low * (.19+.81*smoothstep(-.26,.67,-n.y));

      // Cut each rounded mass once. Bend the lower edge back into
      // shade at the flanks without consulting facet or cavity normals.
      float acrossKey = dot(vForm.xy,vec2(keyDir.y,-keyDir.x));
      float formCut = dot(vForm.xyz,keyDir)-.32*acrossKey*acrossKey-.11
        -muscle*(.042+.085*organic);
      float sunward = cutInk(formCut);
      float incidence = .89*nl + .11*n.y + .05*hair + .055;
      float terminator = .19+oni*skin*flesh*smoothstep(.76,.89,rough)*(.14+.34*cavity);
      float plateFinish = hard*(1.-blade);
      float w = clamp(.5*fwidth(incidence),.005,.095);
      float fill = mix(smoothstep(-.38-w,-.38+w,incidence),.58,painted);
      float mid = mix(smoothstep(terminator-w,terminator+w,incidence),sunward,painted);
      float lit = mix(smoothstep(.66-w,.66+w,incidence),.48*sunward,painted);
      vec3 shade = mix(vec3(.145,.135,.27),vec3(.39,.37,.56),fill)*cool;
      shade += .045*cool*up;
      vec3 light = mix(mix(shade,vec3(.91,.81,.78),mid),key,lit);
      vec3 lift = cool*(.005+.009*fill+.023*mid+.043*lit);
      vec3 ink = base*light + lift*.63*lacquer;
      // Confine warm transmission to a single narrow edge on the
      // shadow side. The belly and deltoids stay flat on either side.
      float cut = mix(incidence-terminator,formCut,muscle);
      float scatter = (1.-muscle)*(1.-mid)*smoothstep(-.26-w,-.04,cut);
      // Keep the Oni's warm return just inside the shadow. Give it a
      // pixel of coverage on small shoulders without widening close-ups.
      float rimHeat = .021+.006*small+oni*min(.022,.43*fwidth(cut))*small;
      float ember = stripe(cut+mix(.038,.021+.012*oni*small,muscle),
        mix(.048+.012*small,rimHeat,muscle));
      float ochre = smoothstep(.045,.27,base.g/max(.01,base.r));
      vec3 plum = mix(vec3(.041,.004,.042),vec3(.175,.012,.058),fill);
      plum = mix(plum,mix(vec3(.18,.038,.047),vec3(.061,.008,.082),oni),muscle);
      vec3 coral = mix(vec3(.72,.061,.037),vec3(1.09,.19,.083),lit);
      coral = mix(coral,mix(vec3(.68,.18,.069),vec3(1.1,.39,.15),lit),ochre);
      vec3 rouge = mix(plum,coral,mid)*(.38+.76*base.r)
        + base*vec3(.18,.45,.28)*(1.-.48*oni*muscle*(1.-mid))
        + vec3(.25,.028,.006)*scatter
        + (vec3(.31,.083,.012)+vec3(.34,.098,.015)*oni*muscle)*ember;
      // Keep the Oni's cheek and muzzle red under a backlight. The
      // dark painted sockets, fangs and emissive eyes retain their inks.
      rouge *= 1.-.23*oni*(1.-head);
      rouge += oni*head*flesh*vec3(.18,.021,.009)*(.32+.68*up)*(1.-lit);
      ink = mix(ink,rouge,skin);
      // The Oni's fangs share the rough atlas with the recessed mouth.
      // Keep the enamel cool and bright without lifting the sockets.
      float enamel = oni*head*soft*smoothstep(.29,.61,base.g);
      ink = mix(ink,base*mix(vec3(.48,.54,.72),vec3(1.1,1.,.89),mid),enamel);
      ink += oni*head*skin*bounceTint*(.24+.37*up);

      // Two broad dye values across the sleeves, pleats and train.
      float plane = band(.78*nl+.22*n.y,.08);
      vec3 dye = mix(vec3(.32,.34,.52),vec3(1.04,.96,.94),plane);
      ink = mix(ink,base*dye+.004*cool,cloth);
      float body = max(0.,vRegion.y)*(1.-mane)*(1.-blade);
      float matte = 0.;
      #ifdef LINEN
        // Both sleeves and pleats contain pale blue thread. Separate the
        // dyes by joint, keeping the scarlet sash and ivory bindings intact.
        float weave = cotton*(1.-blade)*step(.71,rough)
          *smoothstep(.002,.012,base.b-base.r);
        matte = weave*step(.5,vRegion.y);
        vec3 haori = bounceTint*(.19+.64*plane) + base*(.31+.56*plane);
        // Both legs share this linen island. Carry the inner fold
        // across the UV seam so it reads on the raised leg too.
        float openFold = plane;
        #ifdef USE_MAP
          float drop = clamp((vMapUv.y-.865)/.125,0.,1.);
          float u = vMapUv.x;
          // Fan from the hip and cut back towards the knee. Keep the
          // second ridge wide enough to survive minification at the cuff.
          float front = .025-.016*drop-abs(u-.842-.022*drop);
          float back = .014-.009*drop-abs(u-.914+.016*drop);
          float inner = .024-.014*drop-min(abs(u-.769),abs(u-1.0034));
          float tuck = vMapUv.y-.873-.24*min(abs(u-.862),.059);
          openFold = cutInk(min(tuck,max(max(front,back),inner)));
        #endif
        vec3 indigo = vec3(.006,.009,.039)+pigment*.09;
        vec3 blue = bounceTint*1.46+vec3(.056,.064,.12)+pigment*.32;
        ink = mix(ink,haori,weave);
        ink = mix(ink,mix(indigo,blue,openFold),matte);
        // Ivory wraps and dark gloves share the hand joints. Give the
        // knuckles a slate return and keep the bindings warm.
        float hand = step(vRegion.y,-.5)*cotton*(1.-mane);
        ink += hand*(bounceTint*(.32+.72*plane)+base*.19*(1.-plane));
      #endif

      // Satin reflects along turning folds. The normals follow the posed
      // train, while a wide, tinted highlight keeps its embroidery visible.
      vec3 reflected = reflect(-view,n);
      vec3 axis = vBlade.xyz/max(length(vBlade.xyz),.0001);
      vec3 across = cross(n,axis);
      float grain = dot(halfDir,across)/max(length(across),.0001);
      float fold = stripe(grain-.08,.205)*smoothstep(-.42,.51,nl);
      ink += silk*(base*.32+vec3(.074,.017,.014))*fold;
      float velvet = 1.-smoothstep(.03,.53,nv);
      ink += (cloth-matte)*velvet*smoothstep(-.08,.74,nl)
        *(.085*cool+.26*base+.046*sun);

      // A continuous ribbon in the common mane frame. Individual strand
      // normals shade the mass but cannot split or displace the ribbon.
      float along = dot(halfDir,axis);
      float halo = vRegion.x-1.41 + .105*along + .51*vRegion.y*vRegion.y;
      float taper = smoothstep(-.29,.14,vRegion.y+.11*lord);
      float ribbon = mix(.024,.074,taper)+.011*small;
      float sheen = stripe(halo,ribbon)*mane*(.25+.75*taper);
      float filament = stripe(halo+.37*ribbon,.34*ribbon)*mane*taper;
      float wedge = maneShadow(vRegion.xy,along)*mane;
      #ifdef ODACHI
        // Sweep the underside and pearl arc across the entire mane.
        float flow = vRegion.y+.12*(vRegion.x-1.5)+.026*along;
        float lightLock = cutInk(flow+.39)*(1.-wedge);
        vec3 ash = mix(vec3(.132,.129,.32),vec3(.74,.78,.96),lightLock);
        float pearl = sheen*.91*lightLock;
        ash = mix(ash,vec3(1.,.98,1.04),pearl);
        ash += filament*vec3(.39,.31,.21)*lightLock;
      #else
        vec3 pearl = mix(vec3(.93,.91,.89),sky,.16);
        vec3 ash = base*(vec3(.09,.12,.28)+.14*fill+.26*mid+.18*lit);
        ash += .018*up*cool;
        vec3 shadowDye = mix(vec3(.23,.32,.49),vec3(.32,.31,.46),oni);
        ash = mix(ash,ash*shadowDye+.012*cool,wedge);
        float under = mane*(1.-band(vRegion.y+.24*(vRegion.x-1.5),-.09));
        vec3 crown = base*vec3(.49,.53,.69);
        vec3 mass = mix(crown,crown*shadowDye+.014*cool,under);
        ash = mix(mass,ash,.66+.34*detail);
        float crest = (.56*sheen+.43*filament)*(1.-mix(under,.64*wedge,detail));
        ash = mix(ash,mix(vec3(.20,.27,.46),pearl,pale),crest);
      #endif
      ink = mix(ink,ash,hair);
      float ivory = smoothstep(.28,.70,base.g);
      // Keep a single cool cheek below a warm brow, even on snow. Give
      // the inset ivory a dark return where the mask crosses the mane.
      float faceLight = band(nl+.19*n.y,.11);
      vec3 glaze = base*mix(vec3(.35,.43,.66),vec3(1.07,1.,.89),faceLight);
      glaze += ivory*(.13*cool*(1.-nv)+.14*smoothstep(.84,.994,nh));
      // Recover vermilion coverage where the markings filter into ivory.
      float paint = smoothstep(.07,.39,base.r-max(base.g,base.b))*small*mask;
      glaze = mix(glaze,vec3(.74,.009,.018)*(.72+.28*faceLight),paint);
      ivory *= 1.-paint;
      glaze *= .67+.33*smoothstep(.04,.38,nv);
      // Keep filtered ink dark without outlining individual polygons.
      glaze *= mix(.30,1.,smoothstep(.014,.13,max(base.r,base.g)));
      ink = mix(ink,glaze,mask);

      // Broad sky and horizon reflections describe the plate curvature.
      float horizon = reflected.y+.19*keyDir.x*reflected.x;
      float trough = band(horizon,-.4)*(1.-band(horizon,.04));
      float panel = stripe(horizon-.39,.235)*smoothstep(-.43,.47,nl);
      // One slanted sky band per articulated mass, shared across bevels.
      float slope = dot(vForm.xyz,normalize(vec3(.44*keyDir.x,1.,.22)));
      float skyBand = stripe(slope-.17,.061+.022*small);
      float reflection = mix(panel,skyBand,group);
      // Flat tiny bevels can have zero normal derivative. Apply the
      // actor-scale budget even there, retaining the broad sky panels.
      float resolve = detail*(1.-small*smoothstep(.13,.66,length(fwidth(n))));
      float glint = band(nh,.994-.014*rough)*resolve*(1.-group);
      float shoulder = band(nh,.92-.08*rough)*(1.-group);
      // Budget a single reflection per plate. Keep the helmet legible
      // at play size without restoring every rivet in a close shot.
      // Bind-space seams distinguish the cuirass and limbs from the
      // crescent even when an arm passes in front of the helmet.
      float armor = group*(1.-head)*step(.5,vSeam.y);
      float greave = step(2.5,vSeam.y)*(1.-smoothstep(.29,.46,vSeam.x));
      float polish = mix(.56+.18*detail,1.,max(head,blade))
        *(1.-armor*(.12+.18*greave));
      vec3 obsidian = bounceTint*(.11+.67*mid) + base*(.16+.54*mid);
      ink = mix(ink,obsidian,group*lacquer);
      float plateMetal = (lacquer+steel)*(1.-blade);
      ink *= 1.-plateMetal*.56*trough*(1.-group);
      // Below the cut, replace the bright reflection with a slate return.
      // Keep the sky stripe and its narrow lip on the same side of the cut.
      vec3 returnLight = mix(vec3(.012,.022,.049),cool*(.012+.048*up),mid);
      ink += plateMetal*returnLight*(.46+.54*fill)*(1.-group);
      vec3 gloss = mix(cool,vec3(1.,.9,.72),.23);
      float shadowPlate = plateFinish*(1.-mid);
      float lip = mix(stripe(horizon-.24,.043),stripe(slope-.125,.014+.008*small),group)
        *mix(smoothstep(-.33,.51,nl),.08+.92*mid,plateFinish);
      float strip = max(.25*reflection*(1.-.83*shadowPlate),.84*lip)*(1.-.38*rough);
      ink += lacquer*gloss*polish*strip;
      // Separate bronze undersides from hot trim, even on the thin
      // tasset rails where a mirror glint alone disappears at play size.
      vec3 bronze = mix(vec3(.21,.066,.018),vec3(.62,.24,.036),fill);
      vec3 honey = mix(vec3(1.04,.81,.46),vec3(1.31,1.17,.83),lit);
      ink = mix(ink,base*mix(bronze,honey,mid),gold);
      // Reflect the paving after the lacquer trough so downward-facing
      // greaves retain its hue. Let the light fall off before the waist.
      vec3 bounce = mix(paving,vec3(dot(paving,vec3(.213,.715,.072))),.46);
      ink += road*bounce*(.003+.105*base+.003*cotton+.005*lacquer)*(1.-blade)*(1.-head);
      float gilt = max(lip,mix(max(glint,.71*reflection*band(nh,.83)),
        (.38+.44*group)*reflection,max(group,small)));
      ink += gold*polish*max(vec3(1.,.49,.078)*max(.16*shoulder,.19*reflection),
        vec3(1.,.94,.64)*gilt*(1.-.72*shadowPlate));
      ink += gold*(1.-blade)*vec3(.13,.056,.007)*(.36+.64*up);
      float streak = stripe(vRegion.y-.56-.13*grain,.085)*blade;
      // Keep a narrow white edge even when the ground bevel takes up
      // a third of the face of the cleaver.
      float bevel = max(smoothstep(.64,.88,base.g),smoothstep(.2,.31,vBlade.w));
      float razor = bevel*(1.-band(vRegion.y,.12))*blade;
      ink += steel*vec3(.66,.84,1.)*(.71*streak+.28*bevel*blade+.99*razor+
        .07*blade+polish*max(.61*glint,max(.12*shoulder,1.38*strip)));
      // Integrate the two polished rails over the pixel footprint. Leave
      // a blue temper line between them, even on the sunlit side.
      float spine = stripe(vRegion.y-.87,.105+.064*small);
      float edgeSheen = stripe(vRegion.y-.115,.13+.04*small);
      vec3 katana = vec3(.085,.19,.32) + .12*cool*mid;
      katana *= 1.-.38*small;
      katana += vec3(.85+.24*small,1.,1.2)*spine + vec3(1.24,1.19,1.05)*edgeSheen;
      katana += (.34-.23*small)*streak*vec3(.8,.94,1.);
      ink = mix(ink,katana,step(1.5,vRegion.z));

      // Trace only the sunward silhouette, including on mirrored actors.
      float edge = smoothstep(.38,.83,nl)*(1.-band(nv,.19));
      float hardRim = hard*polish*(.19+.31*resolve)*(1.-group)*(1.-reflection);
      float hairRim = hair*(1.-.82*lord)*detail;
      ink += edge*amber*(.24*hairRim+.68*hardRim+.08*mask*ivory);
      ink += rim*(.16*cool*smoothstep(.21,.82,-nl)*(hardRim+hairRim)
        + bloodRim*vec3(1.18,.009,.028));
      ink += .054*skin*skinRim*up*(1.-mid);
      vec3 spill = lamp(lampA,lightA,n)+lamp(lampB,lightB,n);
      ink += spill*(polish*(hard-.82*lacquer*group)+.34*silk+.13*hair+.06*mask*ivory
        + cotton*(base+.045) + skin*vec3(.45,.19,.12));
      ink *= 1.-lord*body*.14*cotton;
      #ifdef ODACHI
        // One shared sky stripe and its fine lip carry the gloss.
        ink *= 1.-group*gold*.1*(1.-mid);
        ink *= 1.-armor*.11*greave*hard;
        ink += fireSpill(n,gold,steel)*hard*(1.-.31*body)*.73
          *(1.-armor*(.44+.23*greave));
        float visor = head*(1.-smoothstep(.012,.024,abs(-vRegion.x-.905)));
        ink *= 1.-visor*(1.-.8*gold)*(.79+.16*small);
      #endif
      // The Lord already has a slate hull. Avoid a second hard shadow
      // cutting across the pale ribbon on grazing strands.
      ink = mix(ink,vec3(.024,.037,.094),hairRim*rim*(.92-.18*sheen)*(1.-lord));
      ink *= mix(contactAO(vSeam,hard,up),1.,max(matte,muscle));
      // Keep the tabi and metal fittings in the shadow of the greaves.
      float boot = step(2.5,vSeam.y)*(1.-smoothstep(.045,.145,vSeam.x));
      ink *= 1.-boot*(.47*hard+.54*cloth);
      // The moving lip is independent of hit flashes. Light only the
      // facing planes and grazing edges within reach of the water.
      if (tide.z > 0.) {
        vec2 d = tide.xy + vViewPosition.xy;
        float reach = max(0.,1.-dot(d,d)*.64);
        float facing = dot(n,normalize(vec3(d,.18)));
        float wash = smoothstep(.06,.77,facing)*reach*reach*tide.z;
        float response = .18*cloth+.14*hair+.12*skin+.08*mask*ivory
          + hard*(.23+.23*reflection);
        ink += vec3(.022,.87,1.)*wash*response*(.54+1.56*(1.-nv));
      }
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
      drapeAxis: { value: drapeAxis },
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
    if (!hero && !lord && key !== "oni") return 0;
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
      if (mesh instanceof SkinnedMesh)
        markRegions(mesh, opts.hero ? "hero" : key);
      const surface = materials(mesh, (source) =>
        cel(source, mesh, state, bladeAxis, drapeAxis),
      );
      if (mesh instanceof SkinnedMesh) {
        mesh.frustumCulled = false;
        if (width > 0) {
          smoothNormals(mesh.geometry);
          for (const pass of ["CONTOUR", "RIM", "SILHOUETTE"] as const) {
            const hull = new SkinnedMesh(
              mesh.geometry,
              materials(mesh, (source) =>
                cel(source, mesh, state, bladeAxis, drapeAxis, width, pass),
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
    },
  };
}
