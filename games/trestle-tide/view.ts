import * as T from "three";
import { Crossing, sea } from "./engine.ts";
import { type Site, kit } from "./routes.ts";
import {
  Model,
  scenery,
  track,
  rollingStock,
  wheels,
  palettes,
  iron,
  ink,
  gold,
  cream,
} from "./models.ts";

const vert = `
varying vec2 pos;
void main(){
 pos=position.xy;
 gl_Position=vec4(pos,1.,1.);
}`;
const sky = `
varying vec2 pos;
uniform vec3 top, low, disc;
uniform float aspect,night;
float hash(vec2 p){ return fract(sin(dot(p,vec2(42.1,78.5)))*1751.3); }
void main(){
 vec2 sun=(pos-vec2(.29,.48))*vec2(aspect,1.);
 float d=length(sun);
 vec3 color=mix(low,top,smoothstep(-.15,1.14,pos.y));
 color+=disc*.38*exp(-d*4.);
 color=mix(color,disc,1.-smoothstep(.137,.143,d));
 vec2 p=pos*vec2(106.*aspect,106.);
 if(night>.5&&hash(floor(p))>.993)color+=.84*smoothstep(.36,0.,length(fract(p)-.5));
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
}`;
const seaVert = `
varying vec4 clip;
varying vec3 world;
void main(){
 world=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=clip=projectionMatrix*viewMatrix*vec4(world,1.);
}`;
const seaFrag = `
varying vec4 clip;
varying vec3 world;
uniform sampler2D refl;
uniform vec3 ocean;
uniform float tick;
float rand(vec2 a){return fract(sin(dot(a,vec2(41.21,37.5)))*2738.7);}
float noise(vec2 p){
 vec2 f=smoothstep(vec2(0.),vec2(1.),fract(p));vec2 a=floor(p);
 return mix(mix(rand(a),rand(a+vec2(1,0)),f.x),mix(rand(a+vec2(0,1)),rand(a+1.),f.x),f.y);
}
void main(){
 vec2 uv=clip.xy/clip.w*.5+.5;
 vec2 p=world.xz;
 float rip=noise(p*vec2(1.7,5.)+vec2(tick*.66,tick*.91))-.5;
 float foam=noise(p*vec2(2.3,8.1)+vec2(-tick*.72,tick*.66));
 vec2 offset=vec2(.006*rip,.052*rip+.016*foam);
 vec3 image=texture2D(refl,clamp(vec2(uv.x,1.-uv.y)+offset,.001,.999)).rgb;
 vec3 c=mix(ocean*(.9+foam*.32),image,.45);
 c+=vec3(.087,.24,.26)*smoothstep(.35,.52,rip);
 c+=vec3(.68,.76,.74)*smoothstep(.91,.98,foam);
 gl_FragColor=vec4(mix(c,ocean*.64,smoothstep(11.,46.,abs(p.y))),1.);
 #include <colorspace_fragment>
}`;
function carModel(i: number, heavy: boolean, paint: number) {
  const root = new T.Group(),
    body = rollingStock(i, heavy, paint);
  const left = wheels(),
    right = wheels();
  left.position.set(-0.26, 0.134, 0);
  right.position.set(0.26, 0.134, 0);
  const m = new Model();
  m.box(0xbdd5d5, 0, 0, 0.293, 0.594, 0.052, 0.022);
  for (const x of [-0.26, 0.26])
    m.tube(ink, x, 0, 0.31, 0.034, 0.023, 1, 10, Math.PI / 2);
  const rod = m.mesh();
  root.add(body, left, right, rod);
  return { root, left, right, rod };
}
function buoy() {
  const m = new Model();
  m.box(iron, 0, -0.04, 0, 0.69, 0.17, 0.9);
  for (const z of [-0.3, 0.3]) {
    m.tube(0xf35428, 0, -1.65, z, 0.264, 1.28, 1, 12, 0, 1.571);
    for (const a of [-1, 1]) {
      m.tube(cream, a * 0.42, -1.65, z, 0.273, 0.13, 1, 12, 0, 1.571);
      m.line(gold, a * 0.23, -0.1, z, a * 0.4, -1.55, z, 0.072);
      m.line(iron, a * 0.23, -0.1, z, -a * 0.4, -1.55, z, 0.054);
    }
  }
  return m.mesh();
}
function boat() {
  const m = new Model();
  m.box(0x9b4341, 0, 0.032, 0, 1.07, 0.25, 0.38);
  m.box(cream, 0, 0.163, 0, 1.093, 0.045, 0.41);
  m.box(ink, 0, 0.73, 0, 0.029, 1.281, 0.029);
  m.tri(cream, [-0.51, 0.29, 0], [-0.044, 0.29, 0], [-0.044, 1.28, 0]);
  m.tri(0xff922e, [0.467, 0.29, 0], [0.03, 1.11, 0], [0.03, 0.29, 0]);
  return m.mesh();
}
type Particle = {
  pos: T.Vector3;
  vel: T.Vector3;
  time: number;
  life: number;
  size: number;
  color: T.Color;
  kind: number;
};
const temp = new T.Object3D(),
  color = new T.Color(),
  vec = new T.Vector3();
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const limit = 240;
export class View {
  renderer: T.WebGLRenderer;
  cam = new T.OrthographicCamera(-6, 6, 4, -4, 0.1, 400);
  mirror = this.cam.clone();
  target = new T.WebGLRenderTarget(640, 384);
  scene = new T.Scene();
  world = new T.Group();
  bridge = new T.Group();
  static = new T.Group();
  cars: ReturnType<typeof carModel>[] = [];
  links: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>[] = [];
  floats: T.Mesh[] = [];
  sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: sky,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        top: { value: new T.Color() },
        low: { value: new T.Color() },
        disc: { value: new T.Color() },
        aspect: { value: 1 },
        night: { value: 0 },
      },
    }),
  );
  sea = new T.Mesh(
    new T.PlaneGeometry(520, 520),
    new T.ShaderMaterial({
      vertexShader: seaVert,
      fragmentShader: seaFrag,
      uniforms: {
        refl: { value: this.target.texture },
        ocean: { value: new T.Color() },
        tick: { value: 0 },
      },
    }),
  );
  pieces = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.58),
    new T.MeshLambertMaterial({ flatShading: true }),
    limit,
  );
  birds = new T.Group();
  drift = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.55),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.8 }),
    108,
  );
  ship = boat();
  sun = new T.DirectionalLight(0xffe0ab, 2.14);
  ambient = new T.HemisphereLight(0xfffcff, 0x918ebf, 2.06);
  parts: Particle[] = [];
  W = 0;
  H = 0;
  unit = 0;
  time = 0;
  zoom = 1;
  panX = 0;
  panY = 0;
  yaw = 0;
  tilt = 0;
  private phase = 0;
  private steam = 0;
  private shake = 0;
  private site!: Site;
  private last = 0;
  private low = false;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1024);
    Object.assign(this.sun.shadow.camera, {
      left: -10,
      right: 10,
      bottom: -6,
      top: 7,
      near: 0.1,
      far: 34,
    });
    this.sun.shadow.normalBias = 0.013;
    this.sun.shadow.bias = -0.00035;
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.set(0, sea, 251.1);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    this.pieces.frustumCulled = false;
    this.drift.frustumCulled = false;
    this.scene.add(
      this.drift,
      this.sky,
      this.sea,
      this.world,
      this.bridge,
      this.sun,
      this.sun.target,
      this.ambient,
      this.pieces,
      this.ship,
      this.birds,
    );
    for (let i = 0; i < 7; i++) {
      const m = new Model();
      for (const a of [-1, 1]) {
        m.line(ink, 0, 0, 0, a * 0.105, 0.081, 0, 0.024);
        m.line(ink, a * 0.105, 0.081, 0, a * 0.227, 0.055, 0, 0.018);
      }
      this.birds.add(m.mesh());
    }
    this.resize();
  }
  resize() {
    this.W = innerWidth;
    this.H = innerHeight;
    this.renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        this.low ? 1 : 2,
        Math.sqrt(3100000 / this.W / this.H),
      ),
    );
    this.renderer.setSize(this.W, this.H, false);
    this.sky.material.uniforms.aspect.value = this.W / this.H;
  }
  clear(g: T.Group) {
    g.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        if (o.material.userData.local) o.material.dispose();
      }
    });
    g.clear();
  }
  terrain(s: Site) {
    this.clear(this.world);
    this.site = s;
    this.parts = [];
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.sun.position.set(s.n / 2 + 6, 10, 5);
    this.sun.target.position.set(s.n / 2, 0, 0);
    const p = palettes[s.biome],
      u = this.sky.material.uniforms;
    u.low.value.set(p.haze);
    u.top.value.set(p.sky);
    u.disc.value.set(p.sun);
    u.night.value = +(s.biome === 3);
    this.sun.color.set([0xffe1b3, 0xffbf83, 0xfff0df, 0xffa487][s.biome]);
    this.ambient.color.set(s.biome === 3 ? 0xc2bcff : 0xf2f6ff);
    this.sea.material.uniforms.ocean.value.set(p.water);
    this.scene.fog = new T.Fog(p.fog, 182.4, 211);
    const { ground, far } = scenery(s);
    this.world.add(ground, far);
  }
  build(c: Crossing, paint: number) {
    this.clear(this.bridge);
    this.links = [];
    this.cars = [];
    this.floats = [];
    this.yaw = 0;
    this.tilt = 0;
    this.parts = this.parts.filter((p) => p.kind === 0);
    for (const l of c.links) {
      const m = new Model();
      const w = l.kind === "steel" ? 0.117 : l.kind === "cable" ? 0.034 : 0.091;
      if (l.kind !== "rail")
        for (const sign of [-1, 1]) {
          const z = 0.365 * sign;
          m.box(kit[l.kind].color, 0.5, 0, z, 1, w, w);
          if (l.kind !== "cable") {
            m.box(
              l.kind === "steel" ? 0x2564a2 : 0xbb602b,
              0.5,
              -w * 0.42,
              z,
              1,
              w * 0.21,
              w * 1.08,
            );
            m.box(
              l.kind === "steel" ? 0xb7faff : 0xffd68c,
              0.5,
              w * 0.43,
              z,
              1,
              w * 0.18,
              w * 1.06,
            );
          }
          for (const x of [0, 1]) {
            m.tube(ink, x, 0, z, 0.082, 0.125, 1, 10, Math.PI / 2);
            m.tube(cream, x, 0, z, 0.041, 0.145, 1, 8, Math.PI / 2);
          }
        }
      const mesh = l.kind === "rail" ? track() : m.mesh();
      mesh.material = mesh.material.clone();
      mesh.material.userData.local = true;
      this.links.push(mesh);
      this.bridge.add(mesh);
    }
    for (let i = 0; i < c.cars.length; i++) {
      const car = carModel(i, c.heavy, paint);
      this.bridge.add(car.root);
      this.cars.push(car);
    }
    for (const _ of c.site.floats) {
      const m = buoy();
      this.floats.push(m);
      this.bridge.add(m);
    }
  }
  burst(x: number, y: number, kind: number, col: number | string = gold) {
    const r = Math.random;
    if (kind === 2 && !reduce) this.shake = 0.074;
    for (let i = 0; i < (kind === 0 ? 1 : kind === 4 ? 48 : 14); i++) {
      const life = kind === 0 ? 1.34 : kind === 4 ? 2 : 0.51 + r() * 0.26;
      const vel =
        kind === 0
          ? new T.Vector3(-0.34 - r() * 0.31, 0.948 + r() * 0.32, r() * 0.11)
          : new T.Vector3(
              (r() - 0.5) * 4,
              (r() + 0.24) * (kind === 4 ? 5 : 2.81),
              r() - 0.5,
            );
      this.parts.push({
        pos: new T.Vector3(x, y, kind === 0 ? 0 : 0.5),
        vel,
        life,
        time: 0,
        color: new T.Color(
          kind === 4 ? [0xffbe16, 0xff482f, 0x00fae2, 0xffffff][i % 4] : col,
        ),
        size: 0.046 + r() * 0.063,
        kind,
      });
    }
    if (this.parts.length > limit)
      this.parts.splice(0, this.parts.length - limit);
  }
  project(x: number, y: number, z = 0.37) {
    vec.set(x, y, z).project(this.cam);
    return { x: (vec.x + 1) * 0.5 * this.W, y: (1 - vec.y) * 0.5 * this.H };
  }
  render(
    dt: number,
    c: Crossing,
    mode: "cover" | "build" | "run",
    stress: boolean,
    lock = false,
  ) {
    const title = mode === "cover",
      running = mode === "run",
      s = this.site;
    const { W, H } = this;
    const t = (this.time += dt);
    if (!lock)
      this.phase = T.MathUtils.damp(this.phase, running ? 1 : 0, 3.6, dt);
    if (!running) this.phase = 0;
    const f = this.phase,
      head = c.cars[0],
      aspect = W / H;
    const short = H < 520;
    const padTop = short ? 55 : W <= 700 ? 110 : 95,
      padBottom = short ? 88 : W <= 700 ? 174 : 130;
    const room = Math.max(140, H - padTop - padBottom);
    const mainWidth = Math.max(s.n + 2.46, 6.6);
    const base = Math.min(W / mainWidth, room / 5.54);
    const near = Math.min(W / Math.max(4.25, mainWidth * 0.8), H / 5.12);
    this.unit = title
      ? Math.min(W / (aspect < 0.84 ? 5.3 : 10.9), H / 5.97)
      : T.MathUtils.lerp(base * this.zoom, near, f);
    const wide = W / this.unit,
      high = H / this.unit;
    const x = title
      ? s.n / 2 - 0.18 + Math.sin(t * 0.23) * 0.38
      : T.MathUtils.lerp(
          s.n / 2 + this.panX,
          T.MathUtils.clamp(head.x - 0.6, -0.2, s.n + 0.5),
          f,
        );
    const y = title
      ? 0.29
      : T.MathUtils.lerp(
          ((padTop - padBottom) * 0.5) / this.unit + 0.43 + this.panY,
          0.02,
          f,
        );
    const yaw = title
      ? -0.41 + 0.106 * Math.sin(t * 0.194)
      : f * (this.yaw - 0.36 + Math.sin(c.progress * 3) * 0.2);
    const tilt = title
      ? 0.217
      : running
        ? T.MathUtils.clamp(0.14 + f * (0.12 + this.tilt), 0.09, 0.73)
        : 0.14;
    const r = Math.cos(tilt) * 182;
    this.shake *= Math.exp(-dt * 9);
    const sight = y + this.shake * Math.sin(t * 149);
    const camera = (cam: T.OrthographicCamera, reflection: boolean) => {
      cam.left = -wide / 2;
      cam.right = wide / 2;
      cam.top = high / 2;
      cam.bottom = -high / 2;
      const center = reflection ? sea * 2 - sight : sight;
      cam.position.set(
        x + Math.sin(yaw) * r,
        center + Math.sin(tilt) * 182 * (reflection ? -1 : 1),
        Math.cos(yaw) * r,
      );
      cam.lookAt(x, center, 0);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
    };
    camera(this.cam, false);
    c.links.forEach((l, i) => {
      const m = this.links[i],
        a = l.a,
        b = l.b;
      m.visible = !l.broken;
      m.position.set(a.x, a.y, 0);
      m.scale.x = Math.hypot(b.x - a.x, b.y - a.y);
      m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
      const heat = running && stress ? Math.min(1, l.heat) : 0;
      m.material.emissive
        .set(heat > 0.68 ? 0xff1005 : 0xff8b06)
        .multiplyScalar(heat * heat * 1.19);
      m.material.color.setRGB(1, 1 - heat * heat, 1 - heat * 0.96);
    });
    c.site.floats.forEach((i, j) => {
      const p = c.byId[i];
      this.floats[j].position.set(p.x, p.y, 0);
      this.floats[j].rotation.z = p.vx * 0.09;
    });
    c.cars.forEach((a, i) => {
      const { root, left, right, rod } = this.cars[i];
      root.position.set(a.x, a.y + 0.084, 0);
      root.rotation.z = a.pitch;
      const spin = -a.x / 0.14;
      left.rotation.z = right.rotation.z = spin;
      rod.position.set(
        0.074 * Math.cos(spin),
        0.133 + 0.074 * Math.sin(spin),
        0,
      );
    });
    if ((this.steam -= dt) < 0) {
      this.steam = running || title ? 0.087 : 0.21;
      if (head.y > sea) this.burst(head.x + 0.32, head.y + 1.042, 0, 0xf8efe3);
    }
    this.parts = this.parts.filter((a) => (a.time += dt) < a.life);
    this.pieces.count = this.parts.length;
    this.parts.forEach((a, i) => {
      if (a.kind) a.vel.y -= dt * 7;
      a.pos.addScaledVector(a.vel, dt);
      temp.position.copy(a.pos);
      temp.rotation.set(a.time * 3, i * 4, a.time * 5);
      const size = a.kind
        ? a.size * (1 - a.time / a.life)
        : (0.127 + 0.39 * a.time) * Math.min(1, (a.life - a.time) * 2);
      temp.scale.set(
        size,
        a.kind === 4 ? size * 1.87 : size,
        a.kind === 4 ? 0.018 : size,
      );
      temp.updateMatrix();
      this.pieces.setMatrixAt(i, temp.matrix);
      this.pieces.setColorAt(i, color.copy(a.color));
    });
    this.pieces.instanceMatrix.needsUpdate = true;
    if (this.pieces.instanceColor) this.pieces.instanceColor.needsUpdate = true;
    this.ship.position.set(
      s.n / 2 +
        Math.sin(t * 0.29) * (s.channel ? 0.5 : Math.max(0.48, s.n / 2 - 1)),
      sea + 0.027 * Math.sin(t * 1.87),
      s.channel ? Math.sin(t * 0.26) * 2 : -2.38,
    );
    this.ship.visible =
      !s.floats.length &&
      !s.anchors.some((i) => i % 16 === Math.floor(s.n / 2));
    this.ship.rotation.z = 0.053 * Math.sin(t * 1.88);
    this.birds.children.forEach((bird, i) => {
      bird.position.set(
        ((t * 0.69 + i * 0.86) % 26) - 13 + s.n / 2,
        1.94 + 0.36 * Math.sin(t * 0.84 + i * 18.28) + 0.46 * Math.abs(3 - i),
        -6 - i * 0.34,
      );
      bird.scale.y = Math.sin(t * 5.1 + i) * 0.79 + 0.25;
    });
    // Seeded paths keep wind, embers and snow coherent across camera moves.
    const snow = s.biome === 2,
      night = s.biome === 3;
    this.drift.count = reduce ? 0 : snow ? 108 : night ? 62 : s.wind ? 42 : 0;
    const blow =
      s.wind * (1.68 * t - 0.62 * Math.cos(t * 3.4) - 0.25 * Math.sin(t * 6));
    for (let j = 0; j < this.drift.count; j++) {
      const depth = (j * 2.728) % 8;
      const x =
        s.n / 2 - 9 + ((j * 7.705 + blow + (0.17 + depth * 0.05) * t + 2) % 18);
      const y =
        4.93 -
        ((j * 1.74 + (night ? 0.124 : snow ? 0.594 : 0.82) * t) % 8) +
        Math.sin(t * 1.92 + j) * 0.172;
      const size = night
        ? 0.036 + 0.025 * Math.sin(t * 2 + j)
        : snow
          ? 0.038
          : 0.064;
      temp.position.set(x, y, 2.2 - depth);
      temp.scale.set(size * (s.wind && !night ? 2.1 : 1), size * 0.81, size);
      temp.rotation.set(j + t, j * 2, 0.36 * Math.sin(j + t * 4));
      temp.updateMatrix();
      this.drift.setMatrixAt(j, temp.matrix);
    }
    this.drift.material.color.set(
      snow ? 0xfffaff : night ? 0xffe49d : 0xffb52d,
    );
    this.drift.instanceMatrix.needsUpdate = true;
    this.sea.material.uniforms.tick.value = t;
    // Render the reflected view below the waterline with the horizon inverted.
    const rdr = this.renderer;
    const waterOnScreen = this.project(x, sea, 1).y < H + 80;
    if (waterOnScreen && (!this.low || t - this.last > 0.087)) {
      this.last = t;
      camera(this.mirror, true);
      this.sea.visible = false;
      rdr.shadowMap.autoUpdate = false;
      rdr.setRenderTarget(this.target);
      rdr.render(this.scene, this.mirror);
      rdr.setRenderTarget(null);
      this.sea.visible = true;
    }
    rdr.shadowMap.autoUpdate = !this.low;
    rdr.render(this.scene, this.cam);
  }
  economize() {
    if (!this.low) {
      this.low = true;
      this.renderer.shadowMap.enabled = false;
      this.resize();
    }
  }
}
