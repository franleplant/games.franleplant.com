import * as T from "three";
import {
  actor,
  matte,
  spirit,
  bridge,
  gate,
  island,
  lantern,
  maple,
  Model,
  rock,
  shrine,
  palette,
  light,
  type Actor,
} from "./art.ts";
import {
  bearing,
  clamp,
  dice,
  dist,
  offset,
  pi,
  point,
  tau,
  type Vec,
  type World,
} from "./world.ts";
import {
  drawReady,
  drawReach,
  seals,
  type Run,
  type Enemy,
  type FX,
} from "./engine.ts";

import { anticipation, Motion, strikePose } from "./motion.ts";
const down = new T.Vector3(0, -1, 0),
  delta = new T.Vector3();
function bone(mesh: T.Mesh, start: T.Vector3, end: T.Vector3) {
  delta.subVectors(end, start);
  mesh.position.copy(start);
  mesh.scale.y = delta.length();
  mesh.quaternion.setFromUnitVectors(down, delta.normalize());
}
const hipJoint = new T.Vector3(),
  knee = new T.Vector3();
const white = "#fff9c3",
  red = "#ff2340",
  gold = "#ffbc32";
const vec = (p: Vec, y = 0) => new T.Vector3(p.x, y, p.z);
const material = (color: string, opacity = 1) =>
  new T.MeshBasicMaterial({
    color,
    opacity,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
  });
const disk = new T.CircleGeometry(1, 48),
  ring = new T.RingGeometry(0.948, 1, 64),
  ball = new T.IcosahedronGeometry(0.15),
  square = new T.PlaneGeometry(1, 1);
function flat(g: T.BufferGeometry, c: string, o: number) {
  const a = new T.Mesh(g, material(c, o));
  a.rotation.x = -pi / 2;
  return a;
}
const ghost = matte.clone();
ghost.transparent = true;
ghost.opacity = 0.21;
ghost.depthWrite = true;
ghost.side = T.FrontSide;
const actorCache = new Map<string, Actor[]>();
type Tag = {
  root: T.Group;
  parts: Actor;
  shadow: T.Mesh;
  halo: T.Mesh;
  key: string;
  motion: Motion;
};
type Spark = { m: T.Mesh; age: number; life: number; velocity: T.Vector3 };
type Flash = {
  m: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  age: number;
  life: number;
  expand: number;
  fade: boolean;
};
function skyDome() {
  const uniforms = {
    top: { value: new T.Color() },
    horizon: { value: new T.Color() },
    sun: { value: new T.Color() },
    night: { value: 0 },
  };
  const mat = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
 varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,
    fragmentShader: `
 varying vec3 dir;
 uniform vec3 top,horizon,sun;
 uniform float night;
 void main(){
 vec3 v=normalize(dir);
 vec3 col=mix(horizon,top,smoothstep(-.07,.63,v.y));
 float d=length(v-normalize(vec3(-.16,.182,-1.)));
 col+=sun*(.12*exp(-d*3.)+.57*exp(-d*12.));
 col=mix(col,sun*1.55,1.-smoothstep(.106,.108,d));
 float streak=smoothstep(.988,.998,sin(v.y*112.+sin(v.x*8.)*.25))*smoothstep(.13,.6,v.y)*.072;
 gl_FragColor=vec4(col+streak,1.);
 #include <colorspace_fragment>
 }
 `,
  });
  return new T.Mesh(new T.SphereGeometry(167, 48, 24), mat);
}
function sea() {
  const uniforms = {
    t: { value: 0 },
    shade: { value: new T.Color() },
    light: { value: new T.Color() },
  };
  const mat = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    vertexShader: `
 varying vec3 pos;
 void main(){vec4 v=modelMatrix*vec4(position,1.);pos=v.xyz;gl_Position=projectionMatrix*viewMatrix*v;}
 `,
    fragmentShader: `
 varying vec3 pos;
 uniform float t;
 uniform vec3 shade,light;
 float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 float noise(vec2 p){vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){
 vec2 p=pos.xz*vec2(.091,.15)+vec2(-.02*t,0.);
 float v=noise(p)+.38*noise(p*2.6)+.15*noise(p*6.);
 float band=smoothstep(.6,.66,v)*.32+smoothstep(.81,.86,v)*.31+smoothstep(.98,1.,v)*.15;
 vec3 c=mix(shade,light,(band+.15*v));
 gl_FragColor=vec4(mix(c,light,smoothstep(30.,105.,distance(pos,cameraPosition))),1.);
 #include <colorspace_fragment>
 }`,
  });
  const m = new T.Mesh(new T.PlaneGeometry(280, 280), mat);
  m.rotation.x = -pi / 2;
  m.position.y = -11;
  m.renderOrder = -2;
  return m;
}
function skyline(act: number) {
  const rnd = dice(1739),
    m = new Model(),
    c = palette[act];
  for (let j = 0; j < 84; j++) {
    const x = rnd() * 180 - 90,
      z = -43 - rnd() * 58,
      h = 9 + rnd() * 23,
      w = 6 + rnd() * 29;
    m.cyl(
      [x, -13 + h * 0.5, z],
      [w, h, w * 0.74],
      j % 2 ? c.dark : c.peak,
      0.09 + rnd() * 0.31,
      6,
      [0, rnd() * pi, rnd() * 0.38 - 0.19],
    );
  }
  return m.mesh(light, false);
}
const sparkShape = new T.OctahedronGeometry(0.108);
const sparkMaterials = new Map<string, T.MeshBasicMaterial>();
function paint(c: string) {
  if (!sparkMaterials.has(c))
    sparkMaterials.set(c, new T.MeshBasicMaterial({ color: c }));
  return sparkMaterials.get(c)!;
}
function glint() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!,
    g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.24, "#ffffff66");
  g.addColorStop(1, "#ffffff00");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(canvas);
}
export class Scene {
  r: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(43, 1, 0.14, 205);
  sun = new T.DirectionalLight(0xffecc4, 2.13);
  fill = new T.HemisphereLight("#fff1df", "#bfadc1", 1.91);
  sky = skyDome();
  sea = sea();
  peaks = skyline(0);
  world = new T.Group();
  markers = new T.Group();
  fox = spirit();
  den: T.Object3D[] = [];
  dynamic = new T.Group();
  petals = new T.InstancedMesh(new T.OctahedronGeometry(1), paint(gold), 230);
  islands?: World;
  focus: Vec = { x: 0, z: 3 };
  zoom = 1;
  time = 0;
  shake = 0;
  actors = new Map<number, Tag>();
  cover: T.Object3D[] = [];
  sparks: Spark[] = [];
  flashes: Flash[] = [];
  labels: {
    p: Vec;
    y: number;
    text: string;
    color: string;
    age: number;
    big: boolean;
  }[] = [];
  ray = new T.Raycaster();
  floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
  ctx: CanvasRenderingContext2D;
  width = 1;
  height = 1;
  glow = glint();
  photo = false;
  yaw = 0;
  pitch = 0.38;
  distance = 10;
  reduced = false;
  first = true;
  lastMarker = "";
  pixelRatio = 1;
  low = false;
  constructor(canvas: HTMLCanvasElement, hud: HTMLCanvasElement) {
    this.r = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = T.PCFShadowMap;
    this.ctx = hud.getContext("2d")!;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, {
      left: -18,
      right: 18,
      top: 18,
      bottom: -18,
      near: 1,
      far: 85,
    });
    this.sun.shadow.normalBias = 0.043;
    this.sun.shadow.bias = -0.00032;
    this.sky.renderOrder = -5;
    this.scene.add(
      this.sky,
      this.sea,
      this.peaks,
      this.fill,
      this.sun,
      this.sun.target,
      this.world,
      this.fox,
      this.dynamic,
      this.markers,
      this.petals,
    );
    this.petals.frustumCulled = false;
    this.resize();
  }
  resize() {
    const w = (this.width = innerWidth),
      h = (this.height = innerHeight);
    this.pixelRatio = Math.min(
      devicePixelRatio,
      Math.sqrt((this.low ? 555000 : 1800000) / (w * h)),
      this.low ? 1.25 : 2,
    );
    this.r.setPixelRatio(this.pixelRatio);
    this.r.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const s = Math.min(2, devicePixelRatio);
    this.ctx.canvas.width = w * s;
    this.ctx.canvas.height = h * s;
    this.ctx.setTransform(s, 0, 0, s, 0, 0);
  }
  screen(p: Vec, y = 0) {
    const v = vec(p, y).project(this.camera);
    return {
      x: (v.x + 1) * this.width * 0.5,
      y: (1 - v.y) * this.height * 0.5,
    };
  }
  ground(x: number, y: number) {
    this.ray.setFromCamera(
      new T.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2),
      this.camera,
    );
    return (
      this.ray.ray.intersectPlane(this.floor, new T.Vector3()) ||
      new T.Vector3()
    );
  }
  put(m: T.Object3D, p: Vec, angle = 0, y = 0, parent = this.world) {
    m.position.set(p.x, y, p.z);
    m.rotation.y = angle;
    parent.add(m);
    return m;
  }
  lamp(p: Vec, y: number, s: number, c: string, parent = this.world) {
    const m = new T.Sprite(
      new T.SpriteMaterial({
        map: this.glow,
        color: c,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    m.position.set(p.x, y, p.z);
    m.scale.setScalar(s);
    parent.add(m);
    return m;
  }
  clearGroup(group: T.Group) {
    group.traverse((m) => {
      if (m instanceof T.Mesh) {
        if (![ball, disk, ring, square].includes(m.geometry))
          m.geometry.dispose();
        if (m.material !== light && m.material.transparent)
          m.material.dispose();
      } else if (m instanceof T.Sprite) m.material.dispose();
    });
    group.clear();
  }
  build(s: Run) {
    this.clearGroup(this.world);
    this.cover = [];
    this.first = true;
    this.lastMarker = "";
    this.reset();
    const act = s.act,
      c = palette[act],
      w = (this.islands = s.world);
    this.den = [];
    this.scene.fog = new T.Fog(c.fog, 23, act === 1 ? 62 : 72);
    this.sun.color.set(c.sun);
    this.fill.color.set(c.ambient);
    this.sun.intensity = act === 1 ? 1.41 : 2.05;
    this.sky.material.uniforms.top.value.set(c.sky);
    this.sky.material.uniforms.horizon.value.set(c.horizon);
    this.sky.material.uniforms.sun.value.set(c.sun);
    this.sea.material.uniforms.light.value.set(c.fog);
    this.sea.material.uniforms.shade.value.set(c.water);
    this.petals.material = paint(
      act === 1 ? "#ffeaff" : act === 2 ? "#ffac47" : "#ff5321",
    );
    this.peaks.geometry.dispose();
    this.scene.remove(this.peaks);
    this.peaks = skyline(act);
    this.scene.add(this.peaks);
    for (const f of w.foxes) {
      const group = new T.Group();
      group.add(spirit());
      this.lamp({ x: 0, z: 0 }, 0.61, 2.51, "#ffc57b", group);
      this.put(group, f, bearing(f, w.isles[f.home]), 0.06);
      this.den.push(group);
    }
    for (const i of w.isles) {
      this.put(island(i, w, act, s.seed), i);
      if (i.kind === "seal" || i.id === 6 || i.id === 0) {
        const p = offset(i, pi, i.r * 0.86);
        const torii = this.put(gate(), p);
        this.cover.push(torii);
        if (i.id === 6) torii.scale.setScalar(1.5);
      }
      if (
        i.kind === "forge" ||
        i.kind === "spring" ||
        i.kind === "seal" ||
        i.id === 6
      ) {
        const p = offset(i, pi, i.r + 1.3);
        const pagoda = this.put(
          shrine(i.id === 6 ? 5 : i.kind === "forge" ? 3 : 1),
          p,
          0,
          -0.3,
        );
        this.cover.push(pagoda);
        const a = new Model();
        a.cyl([0, -3.9, 0], [1.65, 7.5, 1.65], c.rock, 2.46);
        this.put(a.mesh(), p);
      }
      for (const sign of [1, -1]) {
        const q = { x: i.x + sign * i.r * 0.76, z: i.z - 1.8 };
        if (w.rocks.some((r) => dist(q, r) < 1.55)) continue;
        this.put(lantern(), q);
        this.lamp(q, 1.55, 2.2, "#ff6b0e");
      }
    }
    for (const b of w.bridges) {
      const a = w.isles[b.a],
        e = w.isles[b.b],
        t = bearing(a, e);
      this.put(bridge(a, e, b.width), offset(a, t, a.r - 0.71), t);
    }
    w.rocks.forEach((r, j) => {
      const m = r.tree ? maple(71 * j + s.seed, act) : rock(99 * j, act);
      this.put(m, r, j * 2.4);
      if (r.tree) {
        const stump = rock(913 + j, act);
        stump.scale.setScalar(0.7);
        this.put(stump, r);
      }
      if (r.tree) {
        this.cover.push(m);
        m.scale.setScalar(0.81);
      }
    });
    const rnd = dice(s.seed);
    for (let j = 0; j < 67; j++) {
      const p = { x: rnd() * 105 - 52, z: 9 - rnd() * 122 };
      if (w.isles.some((i) => dist(p, i) < i.r + 6)) continue;
      const m = new Model(),
        h = 7 + rnd() * 9;
      m.cyl([0, -11, 0], [2, h, 2], c.rock, 2, 6);
      m.cyl([0, -11 + h * 0.5, 0], [4.16, 0.64, 4.16], c.top, 0.94, 6);
      this.put(m.mesh(light, false), p);
      if (j % 4 === 0) this.put(shrine(2), p, 0, -11 + h * 0.5);
    }
  }
  decorate(s: Run) {
    const w = s.world,
      key =
        w.isles.map((i) => +i.clear).join("") +
        ":" +
        s.encounter +
        ":" +
        s.visited;
    if (key === this.lastMarker) return;
    this.lastMarker = key;
    this.clearGroup(this.markers);
    for (const i of w.isles) {
      if (
        ((!i.clear && i.id !== s.encounter && i.id !== 0) ||
          i.kind === "forge") &&
        i.id !== s.visited
      ) {
        const m = new Model(),
          c = i.kind === "trial" ? red : i.kind === "spring" ? "#66ffed" : gold;
        m.ring(0, 0.1, 0, 1.65, 0.075, c);
        m.ball([0, 1.6, 0], [0.49, 0.91, 0.49], c);
        m.ball([0, 1.6, 0], [0.59, 0.45, 0.59], white);
        this.put(m.mesh(light, false), i, 0, 0, this.markers);
        this.lamp(i, 1.56, 4, c, this.markers);
      }
      if (i.clear && i.kind === "seal")
        this.lamp(i, 2.66, 7, "#ff8e1f", this.markers);
    }
    if (seals(w) < 2) {
      const a = w.isles[5],
        b = w.isles[6],
        t = bearing(a, b);
      const p = offset(a, t, dist(a, b) * 0.269),
        m = new Model();
      for (let j = -4; j <= 4; j++)
        m.box([j * 0.56, 1.6, 0], [0.09, 3.15, 0.1], red);
      this.put(m.mesh(light, false), p, t, 0, this.markers);
    }
  }
  reset() {
    this.sparks.forEach((o) => this.scene.remove(o.m));
    this.sparks = [];
    this.flashes.forEach((o) => {
      o.m.material.dispose();
      if (o.m.geometry !== disk && o.m.geometry !== ring)
        o.m.geometry.dispose();
      this.scene.remove(o.m);
    });
    this.flashes = [];
    this.labels = [];
    for (const [id, tag] of this.actors) this.retire(id, tag);
  }
  retire(id: number, tag: Tag) {
    this.scene.remove(tag.root);
    this.actors.delete(id);
    if (!actorCache.has(tag.key)) actorCache.set(tag.key, []);
    actorCache.get(tag.key)!.push(tag.parts);
    for (const m of [tag.shadow, tag.halo])
      (m.material as T.Material).dispose();
  }
  animate(s: Run, e: Enemy | null, dt: number, title: boolean) {
    const p = e || s.p,
      k = e?.kind ?? -1,
      id = e?.id ?? 0,
      t = this.time;
    let tag = this.actors.get(id);
    if (!tag) {
      const key = k + ":" + (e ? 0 : s.weapon),
        parts = actorCache.get(key)?.pop() ?? actor(k, s.weapon);
      const root = new T.Group();
      const shadow = flat(disk, "#231936", 0.32),
        halo = flat(ring, e ? (e.elite ? gold : red) : "#ffdf82", 0.88);
      shadow.position.y = 0.102;
      halo.position.y = 0.108;
      root.add(parts.g, shadow, halo);
      this.scene.add(root);
      tag = {
        root,
        parts,
        shadow,
        halo,
        key,
        motion: new Motion(p, title ? -0.36 : p.angle),
      };
      this.actors.set(id, tag);
    }
    const { root, parts: m, shadow, halo } = tag;
    const size = e
      ? k >= 5
        ? 1.77
        : e.elite
          ? 1.32
          : k === 3
            ? 1.23
            : 0.89
      : 1.06;
    if (e) {
      const hide =
        !this.photo &&
        Math.abs(p.x - s.p.x) < size * 0.56 + 0.33 &&
        p.z >= s.p.z - 0.21 &&
        p.z - s.p.z < size * 1.86;
      m.g.traverse((part) => {
        if (
          part instanceof T.Mesh &&
          (part.material === matte || part.material === ghost)
        )
          part.material = hide ? ghost : matte;
      });
    }
    const a = tag.motion;
    root.position.copy(vec(p));
    shadow.scale.setScalar(size * 0.74);
    halo.visible = !title && (!e || e.elite || k >= 5);
    halo.scale.setScalar(size * 0.82);
    const prepare = !e && !title ? anticipation(s) : undefined;
    const angle = title ? -0.36 : (prepare?.angle ?? p.angle);
    const wind = prepare?.lift ?? 0;
    a.advance(p, angle, size, dt);
    m.g.rotation.y = a.yaw;
    m.g.scale.setScalar(size);
    const stride = Math.hypot(a.forward, a.across);
    const cycle = a.travel * tau;
    const swing = Math.cos(cycle) * stride;
    const back = !e && s.p.combo === 2 ? -1 : 1;
    const { extension: cut, arc } = strikePose(p.anim, e ? 0.31 : 0.27, back);
    const dash = a.dash;
    const breath = Math.sin(t * 3.55 + id);
    const lean =
      0.17 * a.forward +
      0.49 * dash +
      0.15 * cut +
      0.44 * a.slump -
      0.16 * a.recoil;
    const bob =
      -0.024 * stride * Math.cos(2 * cycle - 1.2) +
      0.014 * breath * (1 - stride);
    const height = m.hip + bob - 0.083 * a.pull - 0.038 * cut + 0.038 * dash;
    m.body.position.set(0, height, 0);
    m.body.rotation.set(
      lean,
      0.14 * swing + 0.71 * arc + 0.64 * a.pull + 0.27 * wind,
      -0.12 * a.across - 0.105 * a.twist + 0.056 * swing,
      "YXZ",
    );
    m.head.rotation.set(
      0.036 * breath - lean * 0.68,
      -m.body.rotation.y * 0.69 + 0.21 * a.twist,
      -0.64 * m.body.rotation.z,
    );
    for (const [i, leg] of m.legs.entries()) {
      const foot = a.step(i),
        side = i ? 1 : -1;
      leg.foot.position.set(foot.x, 0.088 + 0.092 / size + foot.y, foot.z);
      leg.foot.rotation.set(foot.pitch, side * 0.1, 0);
      hipJoint.set(0.198 * side, height, 0);
      knee.lerpVectors(hipJoint, leg.foot.position, 0.49);
      const bend = Math.sqrt(
        Math.max(
          0.002,
          0.31 ** 2 - hipJoint.distanceToSquared(leg.foot.position) / 4,
        ),
      );
      delta.subVectors(leg.foot.position, hipJoint);
      knee.addScaledVector(delta.set(0, delta.z, -delta.y).normalize(), bend);
      bone(leg.thigh, hipJoint, knee);
      bone(leg.shin, knee, leg.foot.position);
    }
    // The grip rides the animated wrist even through a reverse cut.
    m.hands[0].rotation.set(
      -0.22 - 0.75 * swing - 0.58 * cut + 0.58 * dash,
      0,
      -0.22,
    );
    const hand = m.hands[1];
    hand.rotation.set(
      -0.08 + 0.39 * swing - 0.89 * a.pull - 0.47 * cut + 0.56 * dash,
      0.62 * arc - 0.67 * cut + 0.32 * wind,
      0.065 + 0.29 * dash,
    );
    m.arm.position
      .set(0.14, -0.31, 0.26)
      .applyQuaternion(hand.quaternion)
      .add(hand.position);
    m.arm.rotation.set(
      -0.24 -
        0.92 * a.pull -
        0.24 * Math.abs(wind) +
        0.145 * swing +
        0.19 * cut -
        0.09 * dash,
      (title ? 1.3 : 0.77 + 0.05 * breath + 0.33 * stride) * (1 - cut) +
        arc * 1.19 -
        0.37 * cut +
        0.75 * a.pull +
        0.86 * dash,
      -0.32 * cut,
      "YXZ",
    );
    for (const [j, f] of m.scarf.entries()) {
      f.rotation.x =
        j === 0
          ? 0.095 - lean * 0.72 + stride * 0.24 + dash * 0.22
          : 0.081 * Math.cos(t * (4 + stride * 2) - j * 0.94) -
            0.062 * (1 - stride);
      f.rotation.y =
        j === 0
          ? -0.41 - m.body.rotation.y * 0.65 - a.twist * 0.72 - a.across * 0.44
          : 0.125 * Math.sin(t * 4.7 - j * 0.76) - 0.074 * a.twist;
    }
  }
  warningCache = new Map<string, T.BufferGeometry>();
  pool: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = [];
  used = 0;
  shape(g: T.BufferGeometry, p: Vec, y: number, c: string, o = 1) {
    if (this.used === this.pool.length) {
      const m = new T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>(
        g,
        material(c),
      );
      this.pool.push(m);
      this.dynamic.add(m);
    }
    const m = this.pool[this.used++];
    m.visible = true;
    m.geometry = g;
    m.material.color.set(c);
    m.material.opacity = o;
    m.position.copy(vec(p, y));
    m.scale.setScalar(1);
    m.rotation.set(-pi / 2, 0, 0);
    return m;
  }
  area(p: Vec, r: number, progress: number, angle = 0, arc = pi, lane = 0) {
    const col = progress > 0.73 ? "#ff581f" : red;
    if (lane) {
      for (const [x, width, length] of [
        [0, lane * 2, r],
        [-lane, 0.055, r],
        [lane, 0.055, r],
        [0, lane * 2, progress * r],
      ]) {
        const end = offset(offset(p, angle, length * 0.5), angle + pi / 2, x);
        const m = this.shape(square, end, 0.146, col, x === 0 ? 0.32 : 1);
        m.rotation.set(-pi / 2, angle, 0, "YXZ");
        m.scale.set(width, length, 1);
      }
    } else {
      const get = (edge: boolean) => {
        if (arc === pi) return edge ? ring : disk;
        const key = arc + "-" + edge;
        if (!this.warningCache.has(key))
          this.warningCache.set(
            key,
            new T.RingGeometry(
              edge ? 0.966 : 0,
              1,
              48,
              1,
              -pi / 2 - arc,
              arc * 2,
            ),
          );
        return this.warningCache.get(key)!;
      };
      for (const [g, o, scale] of [
        [get(false), 0.33, r],
        [get(true), 1, r],
        [get(true), 0.84, r * progress],
      ] as const) {
        const m = this.shape(g, p, 0.143, col, o);
        m.rotation.set(-pi / 2, angle, 0, "YXZ");
        m.scale.setScalar(scale);
      }
    }
  }
  danger(s: Run) {
    this.used = 0;
    for (const e of s.enemies) {
      const a = e.attack;
      if (a) {
        const fill = 1 - a.time / a.duration;
        if (a.kind === "rush" || a.kind === "volley")
          this.area(
            a,
            a.r,
            fill,
            a.angle,
            pi,
            a.kind === "rush" ? a.arc : 0.23,
          );
        else if (a.kind === "sweep" || a.kind === "slam")
          this.area(a, a.r, fill, a.angle, a.arc);
        else this.area(a, e.r + 1, fill);
        this.shape(
          ball,
          e,
          e.r * 2 + 1,
          fill > 0.7 ? white : red,
        ).scale.setScalar(1 + fill);
      }
      if (e.phase >= 2 && e.stun <= 0) {
        this.shape(ball, e, 1.8, "#98e5ff", 0.135).scale.setScalar(12.2);
        const rune = this.shape(ring, e, 0.34, "#87fff9", 0.74);
        rune.scale.setScalar(1.69);
      }
      if (e.burn > 0)
        this.shape(ring, e, 0.19, "#ff6e09").scale.setScalar(
          e.r + Math.sin(this.time * 13) * 0.14,
        );
      if (e.rush > 0)
        this.shape(ring, e, 0.18, red).scale.setScalar(e.r + 0.38);
      if (e.blink > 0)
        this.shape(ball, e, 1.11, white, 0.52).scale.setScalar(e.r * 7);
    }
    for (const h of s.hazards) this.area(h, h.r, 1 - h.time / h.duration);
    const p = s.p;
    if (p.draw > 0) {
      const reach = drawReach(s),
        ready = p.draw >= drawReady;
      this.shape(
        ring,
        p,
        0.16,
        ready ? white : gold,
        ready ? 0.84 : 0.22 + 0.33 * p.draw,
      ).scale.setScalar(reach);
      for (const e of s.enemies) {
        if (e.hp > 0 && dist(p, e) <= reach + e.r)
          this.shape(
            ring,
            e,
            0.245,
            ready ? white : gold,
            ready ? 0.98 : 0.55,
          ).scale.setScalar(e.r + 0.08);
      }
    }
    if (p.draw > 0 || p.parry > 0 || p.shield) {
      const c =
        p.parry > 0
          ? "#79ffff"
          : p.shield
            ? "#78ffbc"
            : p.draw >= drawReady
              ? white
              : gold;
      this.shape(ring, p, 0.17, c).scale.setScalar(1 + p.draw * 0.55);
      this.shape(ball, p, 1, c, 0.23).scale.setScalar(6.9);
    }
    for (const q of s.shots) {
      this.shape(ball, q, 1, q.own ? white : "#ff3046").scale.setScalar(2.1);
      this.shape(ball, q, 1, q.own ? gold : red, 0.42).scale.setScalar(3.15);
      const tail = this.shape(
        ball,
        offset(q, q.angle, -0.51),
        1,
        q.own ? gold : red,
        0.74,
      );
      tail.rotation.set(0, q.angle, 0);
      tail.scale.set(1.35, 1.35, 5.3);
    }
    for (let j = this.used; j < this.pool.length; j++)
      this.pool[j].visible = false;
  }
  flash(
    m: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>,
    life: number,
    expand = 0,
    fade = true,
  ) {
    this.scene.add(m);
    this.flashes.push({ m, life, age: 0, expand, fade });
  }
  fx(f: FX) {
    const k = f.kind,
      hostile = f.value === "foe",
      n = f.n;
    const text = [
      "number",
      "break",
      "counter",
      "level",
      "heal",
      "hurt",
    ].includes(k);
    if (text) {
      this.labels.push({
        p: { x: f.x + (Math.random() - 0.5) * 0.48, z: f.z },
        y: k === "number" ? 2.33 : 3,
        text: f.value,
        color:
          k === "hurt"
            ? "#ff7560"
            : k === "heal"
              ? "#9affba"
              : k === "counter"
                ? "#8fffe9"
                : k === "number" && !n
                  ? "#fffcec"
                  : "#ffdf75",
        age: 0,
        big: k !== "number" || !!n,
      });
    }
    const loud =
      k === "counter" || k === "hurt" || k === "boom" || k === "wave";
    if (!this.reduced && (loud || (k === "spark" && n > 8)))
      this.shake = Math.max(this.shake, loud ? 0.124 : 0.052);
    if (k === "cut") {
      const full = f.value === "draw",
        back = f.value === "back",
        heavy = full || f.value === "end",
        span = full ? tau : heavy ? 4.05 : 2.97;
      for (let j = 0; j < 3; j++) {
        const g = new T.RingGeometry(
          n * (j === 0 ? 0.45 : j === 1 ? 0.87 : 0.98),
          n * (j === 0 ? 0.97 : j === 1 ? 1 : 1.04),
          56,
          1,
          -pi / 2 - span * 0.5,
          span,
        );
        const m = new T.Mesh(
          g,
          material(
            hostile
              ? j === 2
                ? "#ff8a65"
                : red
              : j === 0
                ? "#ff660e"
                : j === 1
                  ? gold
                  : white,
            j === 0 ? 0.42 : 0.93,
          ),
        );
        m.position.copy(vec(f, 1.07));
        m.rotation.set(-pi / 2 + (back ? -0.16 : 0.16), f.angle, 0, "YXZ");
        this.flash(m, heavy ? 0.25 : 0.162, 0.16);
      }
    }
    if (
      ["wave", "boom", "counter", "step", "level", "break", "ready"].includes(k)
    ) {
      const radius = n || 1.82,
        col =
          k === "counter" ? "#87ffff" : hostile || k === "boom" ? red : gold;
      for (let j = 0; j < 2; j++) {
        const m = flat(j ? disk : ring, col, j ? 0.27 : 0.92);
        m.position.copy(vec(f, 0.22));
        m.scale.setScalar(radius / 1.76);
        this.flash(m, k === "wave" ? 0.6 : 0.29, 0.76);
      }
    }
    if (
      [
        "spark",
        "flame",
        "counter",
        "hurt",
        "break",
        "boom",
        "step",
        "wave",
        "fall",
        "win",
        "bell",
      ].includes(k)
    ) {
      const count = this.reduced ? 4 : loud ? 32 : k === "spark" ? 11 : 19;
      for (let j = 0; j < count; j++) {
        const c =
          k === "hurt" || hostile
            ? red
            : k === "counter"
              ? "#62ffff"
              : k === "flame"
                ? "#483155"
                : gold;
        const m = new T.Mesh(sparkShape, paint(j % 3 === 0 ? white : c)),
          a = Math.random() * tau;
        const speed = 2 + Math.random() * (loud ? 11 : 5),
          v = point(
            k === "spark" ? f.angle + (Math.random() - 0.5) * 1.7 : a,
            speed,
          );
        m.position.copy(vec(f, 0.89));
        if (k === "fall") m.position.add(vec(point(f.angle, 1.1)));
        this.sparks.push({
          m,
          age: 0,
          life: k === "fall" ? 0.89 : 0.21 + Math.random() * 0.39,
          velocity: new T.Vector3(
            v.x,
            k === "fall" ? -2 : Math.random() * 7,
            v.z,
          ),
        });
        this.scene.add(m);
      }
    }
  }
  particles(dt: number) {
    this.sparks = this.sparks.filter((o) => {
      o.age += dt;
      o.velocity.y -= dt * 17;
      o.m.position.addScaledVector(o.velocity, dt);
      o.m.lookAt(o.m.position.clone().add(o.velocity));
      o.m.scale.set(0.58, 0.58, 2.4).multiplyScalar(1 - o.age / o.life);
      if (o.age >= o.life) {
        this.scene.remove(o.m);
        return false;
      }
      return true;
    });
    this.flashes = this.flashes.filter((o) => {
      o.age += dt;
      const u = clamp(o.age / o.life, 0, 1);
      o.m.material.opacity *= Math.max(0, 1 - dt / (o.life - o.age + dt));
      if (o.expand)
        o.m.scale.multiplyScalar(
          (1 + u * o.expand) / (1 + Math.max(0, u - dt / o.life) * o.expand),
        );
      if (u >= 1) {
        this.scene.remove(o.m);
        o.m.material.dispose();
        if (o.m.geometry !== disk && o.m.geometry !== ring)
          o.m.geometry.dispose();
        return false;
      }
      return true;
    });
    const temp = new T.Object3D(),
      t = this.time;
    for (let j = 0; j < this.petals.count; j++) {
      temp.position.set(
        this.focus.x + ((j * 17.67 + t * 1.65) % 35) - 17.5,
        this.reduced ? -5 : 10 - ((t * 1.3 + j * 2.322) % 12),
        this.focus.z + ((j * 7.453 + t * 0.68) % 30) - 16,
      );
      temp.rotation.set(j + t * 2.42, j * 1.444 + t, t + j);
      temp.scale
        .set(0.114, 0.023, 0.071)
        .multiplyScalar(
          Math.min(1, temp.position.distanceTo(this.camera.position) / 5),
        );
      temp.updateMatrix();
      this.petals.setMatrixAt(j, temp.matrix);
    }
    this.petals.instanceMatrix.needsUpdate = true;
  }
  drawText(s: Run, dt: number) {
    const c = this.ctx;
    for (const e of s.enemies) {
      if (e.kind >= 5) continue;
      const p = this.screen(e, e.elite ? 3.93 : e.kind === 3 ? 3.37 : 2.75);
      const w = e.kind >= 5 ? 86 : e.elite ? 53 : 36;
      const x = p.x - w / 2,
        y = p.y;
      c.fillStyle = "#1c1724e0";
      c.fillRect(x - 2, y - 2, w + 4, 10);
      c.fillStyle = e.elite ? "#ffc14d" : "#ff5e4d";
      c.fillRect(x, y, (w * e.hp) / e.max, 3.5);
      c.fillStyle = e.stun > 0 ? "#76ffee" : "#ffdc8e";
      c.fillRect(
        x,
        y + 5,
        w * (e.stun > 0 ? Math.min(1, e.stun) : e.poise / e.armor),
        1.5,
      );
    }
    c.textAlign = "center";
    c.lineWidth = 3;
    c.lineJoin = "round";
    this.labels = this.labels.filter((l) => {
      l.age += dt;
      if (l.age > 0.82) return false;
      const p = this.screen(l.p, l.y);
      c.globalAlpha = clamp((0.82 - l.age) * 4, 0, 1);
      c.font =
        "800 " +
        ((l.big ? 20 : 15) + Math.max(0, 6 - l.age * 39)) +
        "px Barlow, sans-serif";
      c.strokeStyle = "#241826";
      c.fillStyle = l.color;
      c.strokeText(l.text, p.x, p.y - l.age * 48);
      c.fillText(l.text, p.x, p.y - l.age * 48);
      return true;
    });
    c.globalAlpha = 1;
  }
  draw(s: Run, dt: number, title = false, paused = false, effects: FX[] = []) {
    if (this.islands !== s.world) this.build(s);
    // A fresh cut gets a full first frame even after a slow render.
    this.particles(paused ? 0 : dt);
    if (!title) for (const effect of effects) this.fx(effect);
    if (!paused) this.time += dt;
    const p = s.p,
      t = this.time,
      a = this.width / this.height,
      cam = this.camera;
    const target = { x: p.x, z: p.z - 1.02 };
    if (s.encounter >= 0) {
      const i = s.world.isles[s.encounter];
      target.x += (i.x - p.x) * 0.22;
      target.z += (i.z - p.z) * 0.22;
    }
    const k = this.first ? 1 : 1 - Math.exp(-9.2 * dt);
    this.focus.x += (target.x - this.focus.x) * k;
    this.focus.z += (target.z - this.focus.z) * k;
    const base = Math.max(1, Math.min(1.87, 0.895 / a));
    const zoom = base * (s.encounter === 6 ? 1.16 : 1);
    this.zoom = this.first ? zoom : this.zoom + (zoom - this.zoom) * dt * 2;
    if (this.photo) {
      const q = offset(p, this.yaw, Math.cos(this.pitch) * this.distance);
      cam.position.copy(vec(q, 1.36 + Math.sin(this.pitch) * this.distance));
      cam.lookAt(p.x, 1.36, p.z);
      const target = s.enemies.find((e) => e.kind >= 5);
      if (target && dist(target, p) < 9)
        cam.lookAt(
          p.x * 0.68 + target.x * 0.32,
          1.72,
          p.z * 0.68 + target.z * 0.32,
        );
    } else if (title) {
      cam.position.set(
        p.x + 1.7 + Math.sin(t * 0.17) * 0.47,
        2.08,
        p.z + (a < 1 ? 8.9 : 6.42),
      );
      cam.lookAt(p.x - (a < 1 ? 0.16 : 2.46), a < 1 ? 1.87 : 1.54, p.z);
    } else {
      const f = this.focus;
      cam.position.set(f.x, 13.5 * this.zoom, f.z + 11.65 * this.zoom);
      cam.lookAt(f.x, 0, f.z);
      if (!paused) this.shake *= Math.exp(-dt * 15);
      cam.position.x += Math.sin(t * 68) * this.shake;
      cam.position.y += Math.sin(t * 89 + 0.6) * this.shake * 0.56;
    }
    this.first = false;
    const fog = this.scene.fog as T.Fog;
    fog.near = this.photo
      ? this.distance + 1
      : title
        ? 8
        : Math.hypot(cam.position.y, this.zoom * 11.65) + 3;
    fog.far = fog.near + (title || this.photo ? 61 : 39);
    this.sky.position.copy(cam.position);
    this.sea.position.x = cam.position.x;
    this.sea.position.z = cam.position.z;
    this.sea.material.uniforms.t.value = t;
    this.peaks.position.set(cam.position.x * 0.94, 0, cam.position.z * 0.96);
    this.sun.target.position.set(Math.round(p.x), 0, Math.round(p.z));
    this.sun.position
      .copy(this.sun.target.position)
      .add(new T.Vector3(17, 26, -12));
    for (const m of this.cover) {
      const dx = m.position.x - p.x,
        dz = m.position.z - p.z;
      if (this.photo) {
        const along = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw);
        m.visible =
          along < 0.7 ||
          along > this.distance ||
          Math.abs(dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) > 3.8;
        continue;
      }
      m.visible = title
        ? !(dz > 0 && Math.abs(dx) < 3.3)
        : !(
            dz > -0.8 &&
            dz < 7.6 &&
            Math.abs(dx) < (m.scale.x > 1 ? 7.7 : 4.32)
          ) &&
          !s.enemies.some(
            (e) =>
              m.position.z > e.z - 0.74 &&
              m.position.z < e.z + 6.6 &&
              Math.abs(e.x - m.position.x) < (m.scale.x > 1 ? 7.7 : 3.7),
          );
    }
    for (const [j, f] of s.world.foxes.entries()) {
      const animal = this.den[j];
      animal.visible = !f.found && s.world.isles[f.home].clear;
      animal.position.y = 0.15 + 0.12 * Math.sin(t * 4 + j);
      animal.rotation.y = bearing(f, p);
    }
    this.fox.visible = s.foxes > 0;
    if (s.foxes) {
      const q = offset(p, s.clock * 2.1, 1.39);
      this.fox.position.set(q.x, 1.14 + 0.22 * Math.sin(t * 4), q.z);
      this.fox.rotation.y = s.enemies.length
        ? bearing(q, s.enemies[0])
        : s.clock * 2.1 + pi / 2;
      this.fox.scale.setScalar(0.71);
    }
    this.decorate(s);
    this.animate(s, null, paused ? 0 : dt, title);
    for (const [id, tag] of this.actors)
      if (id && !s.enemies.some((e) => e.id === id)) this.retire(id, tag);
    for (const e of s.enemies) this.animate(s, e, paused ? 0 : dt, title);
    this.danger(s);
    this.r.render(this.scene, cam);
    this.ctx.clearRect(0, 0, this.width, this.height);
    if (!title && !this.photo) this.drawText(s, paused ? 0 : dt);
  }
}
