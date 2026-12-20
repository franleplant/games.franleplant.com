import * as T from "three";
import { clamp, dist, type Echo } from "./combat.ts";
import { radius } from "./memory.ts";
import { glow, model } from "./models.ts";
import { pose } from "./poses.ts";

type Vertex = [number, number, number];
const gold = 0xffbb36,
  amber = 0xd9710c,
  white = 0xfff0ac;
// Each face of the folded paper has its own hard normal and a different gold finish.
function folds(faces: [number, Vertex, Vertex, Vertex][]) {
  const g = new T.BufferGeometry();
  const vertices: number[] = [],
    colors: number[] = [];
  for (const [hex, a, b, c] of faces) {
    const color = new T.Color(hex).toArray();
    vertices.push(...a, ...b, ...c);
    colors.push(...color, ...color, ...color);
  }
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return new T.Mesh(
    g,
    new T.MeshPhongMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      emissive: 0x4b2206,
      shininess: 32,
      specular: 0xfcdb8c,
    }),
  );
}
export class Crane {
  root = new T.Group();
  bird = new T.Group();
  pulse = glow(0xffa021, 3, 0.67);
  ring = new T.Mesh(
    new T.RingGeometry(radius - 0.04, radius + 0.015, 80),
    new T.MeshBasicMaterial({ color: gold, side: T.DoubleSide }),
  );
  wings: T.Mesh[] = [];
  motes = new T.Group();
  constructor() {
    const keel: Vertex = [0, -0.21, 0],
      back: Vertex = [0, 0, -0.42],
      front: Vertex = [0, 0.02, 0.36],
      ridge: Vertex = [0, 0.32, 0];
    const neck: Vertex = [0, 0.81, 0.63],
      beak: Vertex = [0, 0.62, 0.94],
      tail: Vertex = [0, 0.53, -1.01];
    for (const s of [-1, 1]) {
      const hip: Vertex = [s * 0.29, 0, 0.015],
        collar: Vertex = [s * 0.083, 0, 0.18];
      this.bird.add(
        folds([
          [white, hip, ridge, front],
          [gold, hip, ridge, back],
          [amber, hip, keel, front],
          [gold, hip, keel, back],
          [gold, collar, neck, front],
          [white, hip, collar, neck],
          [amber, neck, [s * 0.035, 0.67, 0.6], beak],
          [gold, back, hip, tail],
          [white, back, tail, keel],
        ]),
      );
      const tip: Vertex = [1.37 * s, 0.45, -0.53],
        joint: Vertex = [s * 0.49, 0.05, -0.46],
        edge: Vertex = [s * 0.72, 0.104, 0.19];
      const wing = folds([
        [gold, hip, tip, joint],
        [white, hip, tip, edge],
        [amber, hip, joint, back],
        [white, hip, front, edge],
        [gold, hip, ridge, edge],
      ]);
      this.wings.push(wing);
      this.bird.add(wing);
    }
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.043;
    const dial = new T.Mesh(
      new T.RingGeometry(radius - 0.18, radius - 0.165, 64),
      this.ring.material,
    );
    dial.rotation.copy(this.ring.rotation);
    dial.position.y = 0.044;
    const stone = new T.Mesh(
      new T.CylinderGeometry(0.6, 0.82, 0.19, 8),
      new T.MeshPhongMaterial({ color: 0x182634, shininess: 44 }),
    );
    const base = glow(0xffa41a, 2.94, 0.8);
    base.position.y = 0.23;
    const speck = new T.OctahedronGeometry(0.038);
    for (let i = 0; i < 12; i++) this.motes.add(new T.Mesh(speck, this.ring.material));
    this.root.add(this.bird, this.pulse, this.motes, this.ring, stone, base, dial);
  }
  update(time: number, risk: boolean, damage: number, finish: number) {
    const lift = Math.min(1, finish);
    this.bird.position.y = 1.08 + 0.112 * Math.sin(time * 2.26) + lift ** 2 * 4;
    this.bird.rotation.set(
      Math.sin(time * 1.81) * 0.104,
      0.73 + 0.38 * Math.sin(time * 0.76),
      Math.sin(time * 0.87) * 0.14,
    );
    for (const [i, w] of this.wings.entries())
      w.rotation.z = (i === 0 ? -1 : 1) * (0.15 + 0.42 * Math.sin(time * (finish ? 8 : 3.1)));
    const color = damage > 0 ? 0xff1528 : risk ? 0xff5030 : 0xffca62;
    this.ring.material.color.setHex(color);
    this.pulse.material.color.setHex(color);
    this.pulse.material.opacity = (risk ? 1.19 : 0.52) + 0.2 * Math.sin(time * 5);
    this.pulse.position.copy(this.bird.position);
    for (const [i, m] of this.motes.children.entries()) {
      const a = time * 1.38 + i * 2.4,
        height = (time * 0.7 + i * 0.38) % 2.4;
      m.position.set(Math.sin(a) * 1.05, height, Math.cos(a) * 1.05);
      m.scale.set(0.68, 1.98, 0.68).multiplyScalar(Math.sin((height / 2.4) * Math.PI));
    }
  }
}

export function trace(e: Echo, progress: number) {
  const route = e.prediction ? [...e.path, e.prediction] : e.path;
  const path = e.reversed ? route.slice().reverse() : route;
  let total = 0;
  for (let i = 1; i < path.length; i++) total += dist(path[i - 1], path[i]);
  let left = clamp(progress, 0, 1) * total;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      length = dist(a, b);
    if (left <= length || i === path.length - 1) {
      const t = clamp(left / (length || 1), 0, 1);
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        face: Math.atan2(b.x - a.x, b.z - a.z),
      };
    }
    left -= length;
  }
  return { ...path[0], face: 0 };
}

// Replay the exact stored polyline at constant speed. The damage cue stays on the floor.
export class Phantom {
  rig = model("hero");
  style = 0;
  material = new T.ShaderMaterial({
    vertexShader: `varying vec3 n; varying float h;
    #include <morphtarget_pars_vertex>
    #include <skinning_pars_vertex>
    void main(){
      #include <beginnormal_vertex>
      #include <morphinstance_vertex>
      #include <morphnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <morphtarget_vertex>
      #include <skinning_vertex>
      vec4 p=modelMatrix*vec4(transformed,1.);
      h=p.y;n=normalMatrix*objectNormal;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
    fragmentShader: `uniform vec3 hue; uniform float age; uniform float strength;
    varying vec3 n; varying float h;
    void main(){
      float rim=pow(1.-abs(normalize(n).z),2.);
      float band=.5+.5*sin(h*109.-age*55.);
      gl_FragColor=vec4(hue*(.56+rim*.6+band*.23)+vec3(.47*rim),strength*(.42+rim*.46+band*.24));
    }`,
    uniforms: { hue: { value: new T.Color() }, age: { value: 0 }, strength: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
  });
  constructor() {
    this.coat();
  }
  wear(n: number) {
    if (this.style === n) return;
    const old = this.rig.root;
    this.rig.weave?.mesh.skeleton.dispose();
    this.rig = model("hero", n);
    this.style = n;
    this.coat();
    if (old.parent) old.parent.add(this.rig.root);
    old.removeFromParent();
  }
  private coat() {
    this.rig.root.traverse((o) => {
      if (o instanceof T.Mesh) o.material = this.material;
      else if (o instanceof T.Sprite) o.visible = false;
      // These skins bypass culling, but Three still needs a center for
      // transparency sorting. Reuse the shared bind geometry's bounds so
      // each new echo avoids CPU skinning every vertex on its first draw.
      if (o instanceof T.SkinnedMesh && !o.frustumCulled) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        o.boundingSphere = o.geometry.boundingSphere!.clone();
      }
    });
  }
  prime() {
    // The entrance camera can crop different limbs out of each pass.
    const culled = this.rig.root.getObjectsByProperty("frustumCulled", true);
    for (const o of culled) o.frustumCulled = false;
    this.material.uniforms.strength.value = 0;
    this.rig.root.visible = true;
    return () => {
      this.rig.root.visible = false;
      for (const o of culled) o.frustumCulled = true;
    };
  }
  show(e: Echo) {
    const t = e.time - e.delay,
      progress = clamp(t / 0.26, 0, 1);
    const p = trace(e, progress);
    this.rig.root.visible = true;
    this.rig.root.position.set(p.x, 0.09, p.z);
    this.rig.root.rotation.y = p.face;
    const u = this.material.uniforms;
    u.age.value = e.time;
    u.hue.value.setHex(
      e.counter ? 0xffcc48 : e.harmless ? 0x83cde0 : e.sealed ? 0xff335e : 0xdc87ff,
    );
    u.strength.value = clamp((t + 0.5) * 3, 0, 0.77) * clamp((0.32 - t) * 10, 0, 1);
    pose(this.rig, {
      step: 0,
      time: e.time,
      run: 0,
      wind: progress ? 0 : 0.9,
      attack: progress,
      direction: e.reversed ? -1 : 1,
    });
  }
}

export function turn(from: number, to: number, t: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * clamp(t, 0, 1);
}
