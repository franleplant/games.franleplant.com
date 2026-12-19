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
  const builder: Assembly = { bones: [], pos: [], tone: [], bone: [], tri: [] };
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
  bone: number[];
  tri: number[];
};
const skins = new WeakMap<Bone, Assembly>();
const fragments = new WeakMap<
  Bone,
  { pos: number[]; tone: number[]; tri: number[] }
>();
function piece(
  b: Bone,
  points: Vector3[],
  tri: number[],
  rgb: number,
  gloss: number,
  ink: boolean,
) {
  let part = fragments.get(b);
  if (!part) {
    part = { pos: [], tone: [], tri: [] };
    fragments.set(b, part);
  }
  const offset = part.pos.length / 3;
  const r = ((rgb >> 16) & 255) / 255,
    g = ((rgb >> 8) & 255) / 255,
    blue = (rgb & 255) / 255;
  for (const p of points) {
    part.pos.push(p.x, p.y, p.z);
    part.tone.push(r, g, blue, gloss);
  }
  for (const i of tri) part.tri.push(i + offset);
  if (!ink) return;
  // Back-facing expanded hull gives the ink edge even on a twisting limb.
  // Share the original bone and draw all contours in the same draw call.
  const normal = points.map(() => new Vector3());
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i],
      b = tri[i + 1],
      c = tri[i + 2];
    const n = new Vector3()
      .subVectors(points[b], points[a])
      .cross(new Vector3().subVectors(points[c], points[a]));
    normal[a].add(n);
    normal[b].add(n);
    normal[c].add(n);
  }
  for (let i = 0; i < points.length; i++) {
    const p = points[i].clone().addScaledVector(normal[i].normalize(), 0.0046);
    part.pos.push(p.x, p.y, p.z);
    part.tone.push(0.064, 0.04, 0.105, 3);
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
) {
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
    if (Math.abs(depth.dot(tangent)) > 0.998) depth.set(0, 1, 0);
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
  const end = (sections.length - 1) * sides;
  for (let j = 1; j < sides - 1; j++)
    indices.push(0, j + 1, j, end, end + j, end + j + 1);
  piece(b, pos, indices, rgb, gloss, ink);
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
  sweep(b, rgb, sections, 10, gloss, ink);
}

export function plate(
  b: Bone,
  rgb: number,
  points: Point[],
  thickness = 0.003,
  gloss = 0,
  ink = false,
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
  const tri: number[] = [];
  for (let i = 1; i < n - 1; i++) tri.push(0, i, i + 1, n, n + i + 1, n + i);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tri.push(i, i + n, j + n, i, j + n, j);
  }
  piece(
    b,
    [...path, ...path.map((p) => new Vector3(p.x, p.y, p.z - thickness))],
    tri,
    rgb,
    gloss,
    ink,
  );
}

// A short, two-sided horizon query in the bind pose. Shadow concentrated in
// seams, under hems, inside jaws, and around interlocking armor plates.
function ambientOcclusion(positions: number[]) {
  const size = 72,
    n = positions.length / 3,
    occ = new Float32Array(n);
  const raster = new Float32Array(size * size);
  const look = (a: number, b: number, c: number, dir: number) => {
    raster.fill(-10);
    const cells = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(positions[3 * i + a] * 42 + 36);
      const y = Math.floor(
        (positions[3 * i + b] - (b === 1 ? 0.5 : 0)) * 42 + 36,
      );
      const j = x + size * y;
      const d = positions[3 * i + c] * dir;
      cells[i] = j;
      if (d > raster[j]) raster[j] = d;
    }
    for (let i = 0; i < n; i++) {
      const d = positions[3 * i + c] * dir;
      const j = cells[i];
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

// Bone-indexed rigid pieces need just one transform lookup per vertex. The
// palette is in sRGB so that the shade bands match the painted landscape.
function lacquer() {
  return new ShaderMaterial({
    uniforms: {
      clock: { value: 0 },
      flash: { value: 0 },
      dissolve: { value: 0 },
      frost: { value: 0 },
      sky: { value: new Vector3(1, 1, 1) },
      sun: { value: new Vector3(1, 0.68, 0.36) },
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
      uniform float clock;
      attribute float cover;
      varying vec4 tone;
      varying vec3 N;
      varying vec3 point;
      varying vec2 stage;
      varying float cavity;
      void main(){
        mat4 skin=bindMatrixInverse*getBoneMatrix(skinIndex.x)*bindMatrix;
        vec3 posed=position;
        if(skinIndex.x>=3. && skinIndex.x<=5.){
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
        gl_Position=projectionMatrix*eye;
        stage=eye.xy;
        N=normalMatrix*mat3(skin)*normal;
        tone=dye;
        if(tone.a>3.9)tone.a-=4.;
        point=position;
        cavity=cover;
      }
    `,
    fragmentShader: `
      uniform float flash,dissolve,frost,fracture,split;
      uniform vec3 sky,sun,embers;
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
      void main(){
        vec3 n=normalize(N);
        float light=dot(n,vec3(.435,.752,.495));
        float gleam=dot(n,vec3(.251,.47,.846));
        float grain=salt(floor(point*210.));
        float silk=.38+.25*smoothstep(-.22,.01,light)+.34*smoothstep(.09,.69,light)+.15*smoothstep(.68,.92,light);
        vec3 ink=tone.rgb*silk+vec3(.01,.005,.037)*(1.-light);
        float metal=min(tone.a,1.);
        float thread=sin(point.x*591.+point.y*813.+point.z*117.)*sin(point.z*490.-point.y*706.);
        float wear=salt(floor(point*77.))*.07+grain*.11;
        ink*=.90+wear+(1.-metal)*thread*.056;
        ink*=vec3(1.)-cavity*vec3(1.42,1.52,1.14);
        ink+=vec3(1.,.89,.7)*metal*(.34*smoothstep(.81,.9,gleam)+.34*smoothstep(.945,.995,gleam))*(.87+.2*grain);
        ink+=vec3(.36,.5,.81)*metal*.66*smoothstep(.68,.83,dot(n,vec3(-.96,-.1,.21)));
        ink+=vec3(.76,.54,.28)*metal*smoothstep(.78,1.,grain)*.21;
        ink+=vec3(.66,.89,1.)*pow(max(0.,dot(n,vec3(-.63,.65,.42))),11.)*(.14+metal*.44);
        float rim=smoothstep(.55,.94,1.-abs(n.z));
        ink*=mix(sky,vec3(1.),.28*max(light,0.));
        ink+=sun*rim*.59*smoothstep(-.52,.64,n.y-n.x);
        ink+=sun*vec3(.23,.205,.18)*smoothstep(.66,1.,n.y)*(1.-cavity);
        ink+=sky*vec3(.052,.069,.12)*rim*max(0.,n.x);
        if(tone.a>1.5)ink=tone.rgb;
        if(tone.a<2.5)ink+=vec3(.13,.16,.22)*smoothstep(.48,.95,-n.x)*max(n.y,0.);
        if(tone.a<1.5){
          vec3 light=illuminate(lampA,lightA,n,metal)+illuminate(lampB,lightB,n,metal);
          ink+=light*(1.-cavity)*(.82+rim*.52);
        }
        ink=mix(ink,vec3(.34,.82,1.),frost*(.33+.62*rim));
        ink=mix(ink,mix(vec3(1.,.95,.89),embers,.24),flash);
        if(dissolve>0. || split>0.){
          vec2 loc=point.xy-vec2(0.,.48);
          float cut=loc.y+loc.x*fracture;
          // Break the moving armor along an elemental cleave. A coarse
          // fractured mosaic lets the hot edges crumble into smaller chips.
          vec2 q=mat2(14.,-7.,3.,15.)*loc;
          float chip=salt(vec3(floor(q),step(1.,fract(q.x)+fract(q.y))));
          float jagged=chip*.049+grain*.013;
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
      model.bone.push(i, 0, 0, 0);
    }
    for (const c of piece.tone) model.tone.push(c);
    for (const j of piece.tri) model.tri.push(j + offset);
  });
  const mesh = new BufferGeometry();
  mesh.setAttribute("position", new Float32BufferAttribute(model.pos, 3));
  mesh.setAttribute("dye", new Float32BufferAttribute(model.tone, 4));
  mesh.setAttribute("skinIndex", new Uint8BufferAttribute(model.bone, 4));
  mesh.setAttribute(
    "skinWeight",
    new Uint8BufferAttribute(
      model.bone.map((_, i) => (i % 4 ? 0 : 255)),
      4,
      true,
    ),
  );
  mesh.setAttribute("cover", ambientOcclusion(model.pos));
  mesh.setIndex(model.tri);
  mesh.computeVertexNormals();
  const actor = new SkinnedMesh(mesh, lacquer());
  actor.boundingSphere = new Sphere(new Vector3(0, 0.5, 0), 2);
  r.root.add(actor);
  actor.bind(new Skeleton(model.bones));
  return r;
}
