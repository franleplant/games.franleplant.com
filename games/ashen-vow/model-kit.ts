import {
  Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Object3D,
  ShaderMaterial,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Uint8BufferAttribute,
  Vector3,
} from "three";

export type Point = [number, number, number];
export type Section = [number, number, number, number, number?];

function joint(parent: Object3D, x: number, y: number, z: number) {
  const node = new Bone();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// Rest pose is right-facing. The near arm and leg occupy positive Z.
// A rig stands one unit tall, with feet either side of its local origin.
export function makeRig() {
  const root = new Group();
  const hips = joint(root, 0, 0.47, 0);
  const torso = joint(hips, 0, 0.08, 0);
  const head = joint(torso, 0.015, 0.224, 0);
  const hair = joint(head, -0.045, 0.123, 0);
  const scarf = joint(torso, -0.036, 0.201, 0);
  const tail = joint(hips, -0.058, 0.035, 0);
  const arm = joint(torso, -0.026, 0.188, 0.092);
  const elbow = joint(arm, 0, -0.155, 0);
  const hand = joint(elbow, 0, -0.15, 0);
  const weapon = joint(hand, 0, 0, 0);
  const tip = new Object3D();
  tip.position.set(0.57, 0.025, 0);
  weapon.add(tip);
  const offArm = joint(torso, 0.026, 0.188, -0.092);
  const offElbow = joint(offArm, 0, -0.155, 0);
  const offHand = joint(offElbow, 0, -0.15, 0);
  const thigh = joint(hips, -0.02, 0, 0.064);
  const knee = joint(thigh, 0, -0.22, 0);
  const foot = joint(knee, 0, -0.18, 0);
  const offThigh = joint(hips, 0.02, 0, -0.064);
  const offKnee = joint(offThigh, 0, -0.22, 0);
  const offFoot = joint(offKnee, 0, -0.18, 0);
  const rig = {
    root,
    hips,
    torso,
    head,
    hair,
    scarf,
    tail,
    arm,
    elbow,
    hand,
    weapon,
    tip,
    offArm,
    offElbow,
    offHand,
    thigh,
    knee,
    foot,
    offThigh,
    offKnee,
    offFoot,
    height: 1,
  };
  const builder: Assembly = {
    bones: [],
    pos: [],
    tone: [],
    surface: [],
    bone: [],
    weight: [],
    axis: [],
    tri: [],
  };
  for (const [name, b] of Object.entries(rig)) {
    if (!(b instanceof Bone)) continue;
    b.name = name;
    builder.bones.push(b);
    skins.set(b, builder);
  }
  return rig;
}
export type Rig = ReturnType<typeof makeRig>;

type Assembly = {
  bones: Bone[];
  pos: number[];
  tone: number[];
  surface: number[];
  bone: number[];
  weight: number[];
  axis: number[];
  tri: number[];
};
const skins = new WeakMap<Bone, Assembly>();
// Add joints before finishRig. Their local transforms are part of the bind pose.
export function secondaryJoint(parent: Bone, name: string, at: Point) {
  const model = skins.get(parent);
  if (!model || model.bones.length >= 256)
    throw new Error("Invalid rig or bone count");
  const bone = joint(parent, ...at);
  bone.name = name;
  model.bones.push(bone);
  skins.set(bone, model);
  return bone;
}

// New pieces can set a surface independently of pigment or polish. Preserve
// dye.w for legacy animated flames and the spirit's separate shader.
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
} as const;
export type Material = keyof typeof materials;
function legacySurface(b: Bone, rgb: number, g: number): Material {
  const r = rgb >> 16,
    green = (rgb >> 8) & 255,
    blue = rgb & 255;
  if (g > 1.5) return "emissive";
  if (b.name === "hair") return "hair";
  if (b.name === "scarf" && g < 0.47) return "cloth";
  if (
    (b.name === "elbow" || b.name === "offElbow") &&
    blue > green * 1.38 &&
    r > green &&
    g < 0.3
  )
    return "membrane";
  if (g >= 0.47 && green > blue * 1.35 && r > green * 1.1)
    return b.name === "head" && g < 0.78 ? "horn" : "brass";
  if (g >= 0.8) return "steel";
  if (b.name === "head" && r > 210 && green > 190 && g < 0.45)
    return rgb === 0xfff5e3 || rgb === 0xffebca ? "mask" : "bone";
  if (r > 120 && r > green * 1.55 && r > blue * 1.6 && g < 0.31 && g > 0.07)
    return "skin";
  if (g >= 0.32) return "lacquer";
  if (
    g >= 0.075 &&
    g <= 0.165 &&
    (r > 200 || rgb === 0x29233a || b.name === "tail")
  )
    return "fur";
  return "cloth";
}
export type SweepOptions = {
  material?: Material;
  // Secondary influence per section, in [0,1]. Both bones share bind space.
  blend?: { bone: Bone; weights: readonly number[] };
  creaseCaps?: boolean;
};
type Fragment = Pick<Assembly, "pos" | "tone" | "surface" | "tri" | "axis"> & {
  blends: Map<number, [number, number]>;
};
const fragments = new WeakMap<Bone, Fragment>();
function piece(
  b: Bone,
  points: Vector3[],
  tri: number[],
  rgb: number,
  gloss: number,
  ink: boolean,
  axes?: Vector3[],
  blend?: SweepOptions["blend"],
  sides = 1,
  material = legacySurface(b, rgb, gloss),
) {
  let part = fragments.get(b);
  if (!part) {
    part = {
      pos: [],
      tone: [],
      surface: [],
      tri: [],
      axis: [],
      blends: new Map(),
    };
    fragments.set(b, part);
  }
  const offset = part.pos.length / 3;
  const r = ((rgb >> 16) & 255) / 255,
    g = ((rgb >> 8) & 255) / 255,
    blue = (rgb & 255) / 255;
  const secondary = blend ? (skins.get(b)?.bones.indexOf(blend.bone) ?? -1) : 0;
  if (secondary < 0) throw new Error("Blend bones must belong to the same rig");
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const axis = axes?.[Math.floor(i / sides)];
    part.axis.push(axis?.x ?? 1, axis?.y ?? 0, axis?.z ?? 0);
    if (blend) {
      const weight = Math.round(
        255 *
          Math.min(1, Math.max(0, blend.weights[Math.floor(i / sides)] ?? 0)),
      );
      if (weight) {
        part.blends.set(offset + i, [secondary, weight]);
        if (ink)
          part.blends.set(offset + points.length + i, [secondary, weight]);
      }
    }
    part.pos.push(p.x, p.y, p.z);
    part.tone.push(r, g, blue, gloss);
    part.surface.push(materials[material]);
  }
  for (const i of tri) part.tri.push(i + offset);
  if (!ink) return;
  // Back-facing expanded hull gives the ink edge even on a twisting limb.
  // Share the original bone and draw all contours in the same draw call.
  const normal = points.map(() => new Vector3());
  const n = new Vector3(),
    edge = new Vector3();
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i],
      b = tri[i + 1],
      c = tri[i + 2];
    n.subVectors(points[b], points[a]).cross(
      edge.subVectors(points[c], points[a]),
    );
    normal[a].add(n);
    normal[b].add(n);
    normal[c].add(n);
  }
  for (let i = 0; i < points.length; i++) {
    // A fine physical edge also serves rigs with their own vertex shader.
    const p = edge
      .copy(points[i])
      .addScaledVector(normal[i].normalize(), 0.0024);
    part.axis.push(0, 0, 0);
    part.pos.push(p.x, p.y, p.z);
    part.tone.push(0.064, 0.04, 0.105, 3);
    part.surface.push(materials[material]);
  }
  for (let i = tri.length - 1; i >= 0; i--)
    part.tri.push(offset + points.length + tri[i]);
}

// Elliptical sections along a curved spine, suitable for anatomy, fur,
// lacquer, scarf folds, horns and blades. Radii are in the image and depth
// planes respectively. Parallel transport keeps deep curves from rolling.
export function sweep(
  b: Bone,
  rgb: number,
  sections: Section[],
  sides = 8,
  gloss = 0,
  ink = true,
  options?: SweepOptions,
) {
  // Narrow piping and small whiskers read better as the pigment itself.
  ink = ink && sections.some((s) => s[3] > 0.012);
  const axes: Vector3[] = [];
  const pos: Vector3[] = [],
    indices: number[] = [];
  const centers = sections.map(([x, y, z]) => new Vector3(x, y, z));
  let depth = new Vector3(0, 0, 1);
  for (let i = 0; i < sections.length; i++) {
    const tangent = new Vector3()
      .subVectors(
        centers[Math.min(i + 1, centers.length - 1)],
        centers[Math.max(i - 1, 0)],
      )
      .normalize();
    axes.push(tangent);
    if (Math.abs(depth.dot(tangent)) > 0.998)
      depth.set(
        0,
        Math.abs(tangent.y) < 0.9 ? 1 : 0,
        Math.abs(tangent.y) < 0.9 ? 0 : 1,
      );
    const radial = new Vector3().crossVectors(depth, tangent).normalize();
    depth = new Vector3().crossVectors(tangent, radial);
    const a = Math.max(0.0001, sections[i][3]),
      h = Math.max(0.0001, sections[i][4] ?? a);
    for (let j = 0; j < sides; j++) {
      const angle = (2 * Math.PI * j) / sides;
      pos.push(
        centers[i]
          .clone()
          .addScaledVector(radial, a * Math.cos(angle))
          .addScaledVector(depth, h * Math.sin(angle)),
      );
      if (i) {
        const l = (i - 1) * sides + j,
          r = (i - 1) * sides + ((j + 1) % sides);
        indices.push(l, r, r + sides, l, r + sides, l + sides);
      }
    }
  }
  let start = 0,
    end = (sections.length - 1) * sides;
  let blend = options?.blend;
  if (options?.creaseCaps) {
    start = pos.length;
    pos.push(...pos.slice(0, sides), ...pos.slice(end));
    end = start + sides;
    axes.push(axes[0], axes[axes.length - 1]);
    if (blend) {
      const { bone, weights } = blend;
      blend = {
        bone,
        weights: [
          ...sections.map((_, i) => weights[i] ?? 0),
          weights[0] ?? 0,
          weights[sections.length - 1] ?? 0,
        ],
      };
    }
  }
  for (let j = 1; j < sides - 1; j++)
    indices.push(start, start + j + 1, start + j, end, end + j, end + j + 1);
  piece(
    b,
    pos,
    indices,
    rgb,
    gloss,
    ink,
    axes,
    blend,
    sides,
    options?.material,
  );
}
// Insert a Catmull-Rom midpoint between each pair of cross sections for
// fabric folds and fur without changing the artist's original profile.
export function flow(sections: Section[]): Section[] {
  const keys = sections.map(([x, y, z, w, d]) => [x, y, z, w, d ?? w]);
  const path: Section[] = [];
  for (let i = 0; i < keys.length; i++) {
    path.push(sections[i]);
    if (i + 1 === keys.length) break;
    const before = keys[Math.max(0, i - 1)],
      after = keys[Math.min(keys.length - 1, i + 2)];
    path.push(
      keys[i].map(
        (p, j) => (9 * (p + keys[i + 1][j]) - before[j] - after[j]) / 16,
      ) as Section,
    );
  }
  return path;
}
export function orb(
  b: Bone,
  rgb: number,
  [x, y, z]: Point,
  [rx, ry, rz]: Point,
  gloss = 0,
  ink = true,
  material?: Material,
) {
  const sections: Section[] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i * Math.PI) / 6;
    sections.push([
      x,
      y - Math.cos(a) * ry,
      z,
      rx * Math.sin(a),
      rz * Math.sin(a),
    ]);
  }
  sweep(b, rgb, sections, 10, gloss, ink, { material });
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
  const path = points.map((p) => new Vector3(...p));
  let area = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p = path[i],
      q = path[(i + 1) % n];
    area += p.x * q.y - p.y * q.x;
  }
  if (area < 0) path.reverse();
  // With a bevel, the lip and sidewall get independent normals.
  const vertices = bevel > 0 ? path.map((p) => p.clone()) : path;
  const tri: number[] = [];
  function walls(front: number, back: number) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri.push(front + i, back + i, back + j, front + i, back + j, front + j);
    }
  }
  if (bevel > 0) {
    const center = path
      .reduce((sum, p) => sum.add(p), new Vector3())
      .multiplyScalar(1 / n);
    const lip = Math.min(thickness / 2, bevel);
    for (const p of vertices)
      p.lerp(
        center,
        Math.min(0.45, bevel / Math.max(0.0001, p.distanceTo(center))),
      );
    const rim = path.map((p) => new Vector3(p.x, p.y, p.z - lip));
    vertices.push(...rim, ...rim);
    walls(0, n);
  }
  const back = vertices.length;
  vertices.push(...path.map((p) => new Vector3(p.x, p.y, p.z - thickness)));
  walls(back - n, back);
  for (let i = 1; i < n - 1; i++)
    tri.push(0, i, i + 1, back, back + i + 1, back + i);
  piece(b, vertices, tri, rgb, gloss, ink, undefined, undefined, 1, material);
}

// A short, two-sided horizon query in the bind pose. Shadow concentrated in
// seams, under hems, inside jaws, and around interlocking armor plates.
function ambientOcclusion(positions: number[]) {
  const size = 72,
    n = positions.length / 3,
    occ = new Float32Array(n);
  const raster = new Float32Array(size * size);
  const cells = new Int32Array(n);
  const look = (a: number, b: number, c: number, dir: number) => {
    raster.fill(-10);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(positions[3 * i + a] * 42 + 36);
      const y = Math.floor(
        (positions[3 * i + b] - (b === 1 ? 0.5 : 0)) * 42 + 36,
      );
      if (x < 1 || y < 1 || x >= size - 1 || y >= size - 1) {
        cells[i] = -1;
        continue;
      }
      const j = x + size * y;
      const d = positions[3 * i + c] * dir;
      cells[i] = j;
      if (d > raster[j]) raster[j] = d;
    }
    for (let i = 0; i < n; i++) {
      const d = positions[3 * i + c] * dir;
      const j = cells[i];
      if (j < 0) continue;
      const gap =
        Math.max(
          raster[j],
          raster[j + 1],
          raster[j - 1],
          raster[j + size],
          raster[j - size],
        ) - d;
      if (gap > 0.016) occ[i] += Math.min(0.11, gap * 0.93);
    }
  };
  look(0, 2, 1, 1);
  look(0, 1, 2, 1);
  look(2, 1, 0, 1);
  look(2, 1, 0, -1);
  return new Float32BufferAttribute(occ, 1);
}

// Rigid vertices need one bone lookup. Only blended seams need a second. The
// palette is in sRGB so that the shade bands match the painted landscape.
function lacquer() {
  return new ShaderMaterial({
    defines: Object.fromEntries(
      Object.entries(materials).map(([name, id]) => ["MAT_" + name, id + ".0"]),
    ),
    uniforms: {
      clock: { value: 0 },
      pixel: { value: 1 / 160 },
      keyDir: { value: new Vector3(-0.46, 0.72, 0.52).normalize() },
      flash: { value: 0 },
      dissolve: { value: 0 },
      frost: { value: 0 },
      sky: { value: new Vector3(1, 1, 1) },
      sun: { value: new Vector3(1, 0.68, 0.36) },
      paving: { value: new Vector3(1, 0.73, 0.49) },
      bloodRim: { value: 0 },
      lampA: { value: new Vector3() },
      lampB: { value: new Vector3() },
      lightA: { value: new Vector3() },
      lightB: { value: new Vector3() },
      embers: { value: new Vector3(1, 0.46, 0.11) },
      fracture: { value: 0 },
      split: { value: 0 },
    },
    vertexShader: `
      #include <skinning_pars_vertex>
      attribute vec4 dye;
      attribute float surfaceId;
      uniform vec3 keyDir;
      flat varying float surface;
      attribute vec3 fiber;
      varying vec3 strand;
      uniform float pixel;
      uniform float clock;
      attribute float cover;
      varying vec4 tone;
      varying vec3 N;
      varying vec3 point;
      varying vec2 stage;
      varying float cavity;
      void main(){
        surface=surfaceId;
        mat4 bone=getBoneMatrix(skinIndex.x);
        if(skinWeight.y>0.) bone=bone*skinWeight.x+getBoneMatrix(skinIndex.y)*skinWeight.y;
        mat4 skin=bindMatrixInverse*bone*bindMatrix;
        vec3 posed=position;
        if(skinIndex.x==3. || skinIndex.x==5.){
          // Waves grow away from the anchor. Neighboring strands oscillate
          // out of phase, while their extruded contours travel with them.
          float w=max(0.,-position.x-.076);
          float phase=position.x*12.+position.z*8.+clock*12.;
          posed.y+=sin(phase)*w*.082;
          posed.z+=cos(phase*1.11)*w*.073;
        }
        if(dye.w>3.9){
          float t=clock*19.+position.x*31.;
          float heat=max(position.y-.478,0.);
          posed.y+=heat*sin(t)*.39;
          posed.x+=heat*cos(t*1.44)*.16;
        }
        vec4 eye=modelViewMatrix*skin*vec4(posed,1.);
        mat3 poseNormal=normalMatrix*mat3(skin);
        N=poseNormal*normal;
        strand=poseNormal*fiber;
        // Hull triangles have reversed winding. Press harder on the shadow
        // edge and keep the line legible on distant faces and small screens.
        if(dye.w==3.){
          vec2 outward=-N.xy/max(length(N),.0001);
          float size=length(modelViewMatrix[0].xyz);
          float width=clamp(.0043*size,pixel*.64,pixel*1.76);
          float lit=smoothstep(-.5,.65,dot(outward,keyDir.xy));
          float pressure=mix(1.22,.19,lit)*(.96-.17*outward.y-.36*cover);
          if(surface==MAT_membrane || surface==MAT_brass || surface==MAT_hair)pressure*=.61;
          eye.xy+=outward*(width*pressure-.0024*size);
        }
        gl_Position=projectionMatrix*eye;
        stage=eye.xy;
        tone=dye;
        if(tone.a>3.9)tone.a-=4.;
        point=position;
        cavity=cover;
      }
    `,
    fragmentShader: `
      flat varying float surface;
      uniform float flash,dissolve,frost,fracture,split;
      uniform vec3 sky,sun,embers,keyDir,paving;
      uniform float bloodRim;
      varying vec3 strand;
      uniform vec3 lampA,lightA,lampB,lightB;
      float salt(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      varying vec4 tone;
      varying vec3 N;
      varying vec3 point;
      varying vec2 stage;
      varying float cavity;
      // Each light's XY and the fragment are in the same camera plane.
      // Z stores the inverse squared falloff radius in hero heights.
      vec3 illuminate(vec3 lamp,vec3 color,vec3 n,float metal){
        vec2 d=lamp.xy-stage;
        float w=max(0.,1.-dot(d,d)*lamp.z);
        vec3 beam=normalize(vec3(d,.225));
        float facing=max(0.,dot(n,beam));
        float spec=dot(n,normalize(beam+vec3(0.,0.,1.)));
        return color*w*w*(.087+facing*.35+metal*.34*smoothstep(.8,1.,spec));
      }
      // Anti-aliased paint boundaries, even on a subpixel blade bevel.
      float band(float x,float edge,float feather){
        float w=max(feather,min(.11,.42*fwidth(x)));
        return smoothstep(edge-w,edge+w,x);
      }
      // Continuous bind-space pigment. Filter out details smaller than two
      // pixels to keep the nap and folded steel still on moving silhouettes.
      float detail(vec2 p){
        vec2 span=fwidth(p);
        return 1.-smoothstep(.32,.86,max(span.x,span.y));
      }
      float wash(vec2 p){
        vec2 cell=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        vec3 q=vec3(cell,1.);
        return (mix(mix(salt(q),salt(q+vec3(1,0,0)),f.x),
                    mix(salt(q+vec3(0,1,0)),salt(q+vec3(1,1,0)),f.x),f.y)-.5)*detail(p);
      }
      void main(){
        vec3 n=N/max(length(N),.0001);
        vec3 T=strand/max(length(strand),.0001);
        vec3 base=tone.rgb;
        float cloth=float(surface==MAT_cloth), skin=float(surface==MAT_skin);
        float coat=float(surface==MAT_lacquer), mask=float(surface==MAT_mask);
        float hair=float(surface==MAT_hair), fur=float(surface==MAT_fur);
        float horn=float(surface==MAT_horn), bone=float(surface==MAT_bone);
        float brass=float(surface==MAT_brass), steel=float(surface==MAT_steel);
        float web=float(surface==MAT_membrane), metal=brass+steel;
        float pile=hair+fur;
        vec2 uv=vec2(point.x+.47*point.z,point.y-.63*point.z);
        float hammer=wash(uv*37.);
        float daub=wash(uv*vec2(14.,24.)+hammer*.31);
        vec2 dragged=vec2(uv.x+.26*uv.y,uv.y-.24*uv.x);
        // At 150 px per body these tilted strokes span roughly 24 x 9 px.
        // Keep the paint in bind space and let finer daubs nick its edges.
        float stroke=wash(dragged*vec2(6.,16.)+.24*daub);
        float paint=stroke+.24*(band(stroke+.19*daub,.075,.071)-.4);
        float bristle=wash(dragged*vec2(19.,92.)+daub*.65);
        vec2 loom=dragged*vec2(34.,43.);
        float thread=sin(loom.x*6.283)*sin(loom.y*6.283)*detail(loom);
        vec2 fold=vec2(uv.x,uv.y+.008*sin(uv.x*56.)+.011*daub)*vec2(9.,32.);
        float layers=sin(fold.y*6.283)*detail(fold);
        float tooth=bristle+thread*cloth*.34+layers*(.33*steel+.21*horn);
        float grain=daub*.63+tooth*.42+hammer*(.19+.64*metal);
        vec3 bump=vec3(tooth,hammer+daub*.6,0.);
        n+=bump*(.092+.16*metal+.067*cloth+.08*horn);
        n/=max(length(n),.0001);
        // Umber tarnish, iron oxide reds and warm ivory on bone.
        base=mix(base,vec3(.83,.605,.323)+daub*.13,brass*.66);
        base=mix(base,vec3(.82,.635,.429),horn*.68+bone*.18);
        float red=smoothstep(.21,.61,base.r-max(base.g,base.b));
        base=mix(base,base*vec3(.81,.87,.89)+vec3(.02,.026,.033),red);
        base*=1.+grain*(.19+.11*metal+.08*cloth)+.082*thread*cloth;
        float pigment=paint*(.19*coat+.39*skin+.31*cloth+.29*pile+.13*metal);
        base+=pigment*(base*vec3(.91,.78,.62)+vec3(.19,.13,.074));
        float nl=dot(n,keyDir)+.17*grain+.38*pigment;
        float nv=clamp(abs(n.z),0.,1.);
        float grazing=1.-nv;
        float rim=smoothstep(.54,.96,grazing);
        float wrap=.16*cloth+.21*skin+.13*pile+.27*web+.09*bone;
        float diffuse=nl+wrap*(1.-nl);
        float shade=band(diffuse,-.11,.079+wrap*.44);
        float day=band(diffuse,.34,.094+wrap*.36);
        float peak=band(diffuse,.77,.102);
        float ao=clamp(1.-1.49*cavity-.12*max(0.,-n.y),.38,1.);
        vec3 cool=mix(vec3(.76,.78,.88),sky,.52);
        vec3 key=mix(vec3(1.,.953,.916),sun,.19);
        vec3 umbra=mix(vec3(.48,.48,.57),vec3(.55,.36,.38),red);
        umbra=mix(umbra,vec3(.51,.34,.36),brass+horn*.56);
        vec3 ramp=mix(umbra,cool*.82,shade);
        ramp=mix(ramp,key,day)+key*.084*peak;
        // The road is at eye-space y=0. Its soft return reaches upright
        // hems near the ground and favors downward bevels higher up.
        float low=1.-smoothstep(.02,.91,stage.y);
        float road=(.064*low+(.115+.104*low)*max(0.,-n.y))*(1.-.53*day);
        vec3 ink=base*(ramp+.11*nl)*ao;
        ink+=cool*(.036+.048*max(n.y,0.)+.054*(1.-day))*ao;
        ink+=paving*road*ao*(1.+.26*metal);
        ink+=vec3(.052,.035,.041)*(1.-ao);
        vec3 H=normalize(keyDir+vec3(0.,0.,1.));
        float nh=max(0.,dot(n,H));
        vec3 along=T-n*dot(T,n);
        float ht=dot(H,along)/max(length(along),.001);
        float back=smoothstep(-.41,.62,dot(n.xy,keyDir.xy));
        // Break reflections into a cool horizon, a narrow warm return
        // and a directional glint whose width follows the worked surface.
        float rough=clamp(.43-.15*metal-.091*coat+.08*brass+.19*grain-.11*tone.a,.12,.53);
        float a2=rough*rough;
        float denom=max(a2,1.-nh*nh*(1.-a2)-steel*ht*ht*.76);
        float lobe=a2*a2/(denom*denom);
        float spec=.19*band(lobe,.12,.059)+.45*band(lobe,.58,.11);
        vec3 alloy=mix(vec3(.65,.81,.94),vec3(1.,.76,.45),brass);
        float horizon=2.*nv*n.y+grain*.26;
        float fresnel=grazing*grazing*grazing;
        ink+=ao*metal*alloy*(spec+.105*band(horizon,.22,.08)+.32*fresnel);
        ink+=ao*steel*cool*(.16+.066*layers)*(1.-band(abs(horizon-.14),.16,.047));
        ink+=ao*(coat*(key*spec*.54+cool*.19*fresnel)
               +mask*(vec3(.055,.04,.025)*day+key*.12*spec)
               +(horn+bone)*cool*(.066*peak+.072*fresnel));
        float sheen=1.-smoothstep(.036,.29,abs(dot(H,T)-.13+.18*tooth+.23*stroke));
        ink+=pile*(key*sheen*(.085+.113*hair+.041*day)+sun*back*sqrt(grazing)*.22);
        ink+=cloth*cool*.107*grazing*grazing;
        ink+=skin*vec3(.11,.034,.014)*(1.-day)*(.65+.65*shade+.42*grazing);
        ink+=web*mix(vec3(.052,.015,.066),sun*.23,back*(1.-nv*.61));
        ink+=sun*rim*back*(.23+.09*coat+.14*metal);
        vec3 spell=illuminate(lampA,lightA,n,metal)+illuminate(lampB,lightB,n,metal);
        ink+=spell*ao*(.52+rim*.45);
        // Crimson in the forged facets leaves the emissive cutting edge white.
        ink=mix(ink,vec3(.98,.065,.12),bloodRim*steel*.42);
        ink+=bloodRim*vec3(1.,.076,.115)*(.48*rim+.19*steel*peak+.14*coat*fresnel);
        ink*=1.-.23*smoothstep(.87,.995,grazing);
        if(surface==MAT_emissive)ink=tone.rgb*(1.+.14*grain)+.09*sun;
        if(tone.a>2.5){
          ink=mix(vec3(.083,.057,.121),sun*.32+base*.12,back*.68);
        }else{
          ink=mix(ink,vec3(.34,.82,1.),frost*(.14+.54*rim));
          ink=mix(ink,vec3(1.,.92,.79),flash*(.38+.36*rim));
          ink+=flash*(.11+rim*.41)*mix(key,embers,.46);
        }
        if(dissolve>0. || split>0.){
          vec2 loc=point.xy-vec2(0.,.48);
          float cut=loc.y+loc.x*fracture;
          // Break the moving armor along an elemental cleave. A coarse
          // fractured mosaic lets the hot edges crumble into smaller chips.
          vec2 q=mat2(14.,-7.,3.,15.)*loc;
          float chip=salt(vec3(floor(q),step(1.,fract(q.x)+fract(q.y))));
          float jagged=chip*.049+salt(floor(point*210.))*.013;
          float heat=abs(cut)+jagged-dissolve*(.89+abs(fracture)*.62);
          if(heat<0.)discard;
          float fire=max(split,dissolve);
          ink+=embers*fire*(.93-smoothstep(.05,.27,heat))*.66;
          ink=mix(ink,embers*1.17+.09,fire*(1.-smoothstep(.037,.091,heat)));
          ink+=vec3(.86,.83,.77)*fire*(1.-smoothstep(.028,.047,heat));
        }
        gl_FragColor=vec4(pow(max(ink,vec3(0.)),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }
    `,
  });
}
export function finishRig(r: Rig) {
  const model = skins.get(r.hips)!;
  r.root.updateMatrixWorld(true);
  model.bones.forEach((b, i) => {
    const piece = fragments.get(b);
    fragments.delete(b);
    skins.delete(b);
    if (!piece) return;
    const offset = model.pos.length / 3;
    const p = new Vector3();
    for (let n = 0; n < piece.pos.length; n += 3) {
      p.fromArray(piece.pos, n).applyMatrix4(b.matrixWorld);
      model.pos.push(p.x, p.y, p.z);
      const blend = piece.blends.get(n / 3);
      const weight = blend?.[1] ?? 0;
      model.bone.push(i, blend?.[0] ?? 0, 0, 0);
      model.weight.push(255 - weight, weight, 0, 0);
      p.fromArray(piece.axis, n).transformDirection(b.matrixWorld);
      model.axis.push(p.x, p.y, p.z);
    }
    for (const surface of piece.surface) model.surface.push(surface);
    for (const c of piece.tone) model.tone.push(c);
    for (const j of piece.tri) model.tri.push(j + offset);
  });
  const mesh = new BufferGeometry();
  mesh.setAttribute("position", new Float32BufferAttribute(model.pos, 3));
  mesh.setAttribute("surfaceId", new Uint8BufferAttribute(model.surface, 1));
  mesh.setAttribute("dye", new Float32BufferAttribute(model.tone, 4));
  mesh.setAttribute("skinIndex", new Uint8BufferAttribute(model.bone, 4));
  mesh.setAttribute(
    "skinWeight",
    new Uint8BufferAttribute(model.weight, 4, true),
  );
  mesh.setAttribute("fiber", new Float32BufferAttribute(model.axis, 3));
  mesh.setAttribute("cover", ambientOcclusion(model.pos));
  mesh.setIndex(model.tri);
  mesh.computeVertexNormals();
  const actor = new SkinnedMesh(mesh, lacquer());
  actor.boundingSphere = new Sphere(new Vector3(0, 0.5, 0), 2);
  r.root.add(actor);
  actor.bind(new Skeleton(model.bones));
  return r;
}
