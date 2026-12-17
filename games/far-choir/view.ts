import * as T from "three";
import { model, random } from "./art.ts";
import { sky, palettes, composite } from "./sky.ts";
import {
  Flight,
  type Ship,
  type Vec,
  type FX,
  approach,
  clamp,
} from "./sim.ts";

const V = T.Vector3;
const world = (p: Vec) => new V(p.x, p.y, -p.z);
const forward = new V(0, 0, 1);
const orb = new T.SphereGeometry(1, 10, 8),
  orbMat = new T.MeshBasicMaterial({ color: new T.Color(3, 0.32, 0.08) });
const cageMat = new T.MeshBasicMaterial({
  color: 0x70eaff,
  transparent: true,
  opacity: 0.28,
  wireframe: true,
});
const cage = new T.IcosahedronGeometry(1, 1);
type Particle = {
  pos: T.Vector3;
  v: T.Vector3;
  life: number;
  age: number;
  color: number;
  width: number;
};
type Line = { p: T.Vector3; q: T.Vector3; life: number };
type Decoration = {
  group: T.Group;
  spin: number;
  rate: number;
  offset: number;
};
const sparkShape = new T.PlaneGeometry(2, 2);
function makeFlare() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!,
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.08, "#ffffffe0");
  g.addColorStop(0.24, "#ffffff68");
  g.addColorStop(0.56, "#ffffff1a");
  g.addColorStop(1, "#ffffff00");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
const flareTex = makeFlare();
function flare(color: number, size: number) {
  const m = new T.SpriteMaterial({
    map: flareTex,
    color,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const s = new T.Sprite(m);
  s.scale.setScalar(size);
  return s;
}
// Triangles in one dynamic buffer keep hundreds of luminous streaks to a single draw.
class Streaks {
  positions = new Float32Array(18 * 1800);
  colors = new Float32Array(this.positions.length);
  n = 0;
  geo = new T.BufferGeometry();
  mesh = new T.Mesh(
    this.geo,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  constructor() {
    for (const [name, array] of [
      ["position", this.positions],
      ["color", this.colors],
    ] as const)
      this.geo.setAttribute(
        name,
        new T.BufferAttribute(array, 3).setUsage(T.DynamicDrawUsage),
      );
    this.mesh.frustumCulled = false;
  }
  add(p: T.Vector3, q: T.Vector3, w: number, c: number, strength = 2) {
    if (this.n >= this.positions.length) return;
    const v = new V().subVectors(q, p),
      a = new V(-v.y, v.x, 0);
    if (a.length() < 0.001) a.set(0, 1, 0);
    a.setLength(w * 0.5);
    const col = new T.Color(c).multiplyScalar(strength);
    for (const i of [1, -1, 2, -1, -2, 2]) {
      const pt = Math.abs(i) === 1 ? p : q,
        dir = Math.sign(i);
      this.positions[this.n] = pt.x + a.x * dir;
      this.positions[this.n + 1] = pt.y + a.y * dir;
      this.positions[this.n + 2] = pt.z;
      col.toArray(this.colors, this.n);
      this.n += 3;
    }
  }
  flush() {
    this.geo.setDrawRange(0, this.n / 3);
    this.geo.attributes.position.needsUpdate =
      this.geo.attributes.color.needsUpdate = true;
    this.n = 0;
  }
}
const cone = new T.CylinderGeometry(0.33, 0.02, 1, 9, 1, true);
const jet = new T.MeshBasicMaterial({
  color: new T.Color(0.12, 2, 3),
  transparent: true,
  blending: T.AdditiveBlending,
  opacity: 0.65,
  side: T.DoubleSide,
  depthWrite: false,
});
const wallMesh = new T.Mesh(
  sparkShape,
  new T.MeshBasicMaterial({
    color: 0xff3b10,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: T.DoubleSide,
  }),
);
export class View {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  cam = new T.PerspectiveCamera(55, 1, 0.2, 1600);
  sky = sky();
  post: ReturnType<typeof composite>;
  light = new T.DirectionalLight(0xffeecc, 3.6);
  rim = new T.DirectionalLight(0xabdcff, 2);
  decor = new T.Group();
  structures: Decoration[] = [];
  ship = model("ship");
  jets: T.Mesh[] = [];
  flares: T.Sprite[] = [];
  trails: T.Vector3[][] = [[], []];
  sphere = new T.Mesh(cage, cageMat);
  partners = [model("ship"), model("ship")];
  convoy = Array.from({ length: 13 }, () => model("ark"));
  objs = new Map<Ship, T.Group>();
  armor = new Map<Ship, T.Group>();
  ark = model("ark");
  freight = model("ammo");
  lines = new Streaks();
  particles: Particle[] = [];
  lasers: Line[] = [];
  balls: T.Mesh[] = [];
  splashes: { s: T.Sprite; t: number; r: number }[] = [];
  dust: T.Vector3[] = [];
  x = 0;
  y = 0;
  w = 1;
  h = 1;
  boost = 0;
  shake = 0;
  elapsed = 0;
  region = -1;
  rng = random(777);
  quality = 1;
  slow = 0;
  frames = 0;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: false,
      powerPreference: "high-performance",
    });
    this.post = composite(this.renderer);
    this.scene.add(
      this.sky.mesh,
      this.ship,
      this.light,
      this.rim,
      this.decor,
      this.ark,
      this.lines.mesh,
      this.sphere,
      this.freight,
      new T.HemisphereLight(0xc2ddff, 0xa09bcf, 1.42),
    );
    this.scene.add(...this.convoy, ...this.partners);
    const ghost = new T.MeshBasicMaterial({
      color: new T.Color(0.14, 0.52, 0.78),
      transparent: true,
      opacity: 0.25,
      blending: T.AdditiveBlending,
      depthWrite: false,
      wireframe: true,
    });
    for (const g of this.partners) {
      (g.children[0] as T.Mesh).material = ghost;
      for (const side of [-1, 1]) {
        const tail = flare(0x22ffff, 3);
        g.add(tail);
        tail.position.set(1.36 * side, 0, 2.53);
      }
    }
    this.light.position.set(58, 61, -37);
    this.rim.position.set(-55, 15, 39);
    for (const i of [-1, 1]) {
      const f = flare(0x39dfff, 3.9);
      f.position.set(i * 1.36, 0, 2.59);
      this.ship.add(f);
      this.flares.push(f);
      const j = new T.Mesh(cone, jet);
      j.position.set(i * 1.36, 0, 2.6);
      j.rotation.x = -Math.PI / 2;
      this.jets.push(j);
      this.ship.add(j);
    }
    for (let i = 0; i < 230; i++)
      this.dust.push(
        new V(
          this.rng() * 112 - 56,
          this.rng() * 66 - 33,
          this.rng() * 155 - 140,
        ),
      );
    this.resize();
  }
  resize() {
    this.w = innerWidth;
    this.h = innerHeight;
    const factor =
      Math.min(devicePixelRatio, Math.sqrt(2050000 / (this.w * this.h))) *
      this.quality;
    const w = Math.ceil(this.w * factor),
      h = Math.ceil(this.h * factor);
    this.renderer.setSize(w, h, false);
    this.post.resize(w, h);
    this.cam.aspect = this.sky.u.aspect.value = this.w / this.h;
    this.cam.updateProjectionMatrix();
  }
  setRegion(c: number) {
    if (c === this.region) return;
    this.region = c;
    this.sky.set(c);
    this.light.color.set(palettes[c][5]);
    this.scene.fog = new T.FogExp2(palettes[c][6], 0.00365);
    this.decor.clear();
    this.structures = [];
    const rng = random(221 + c);
    const field = (
      k: string,
      x: number,
      y: number,
      z: number,
      scale: number,
      spin: number,
      rate = 1,
      rot = 0,
    ) => {
      const g = model(k, c);
      g.scale.setScalar(scale);
      g.position.set(x, y, z);
      g.rotation.z = rot;
      this.decor.add(g);
      this.structures.push({ group: g, spin, rate, offset: z });
      return g;
    };
    if (c === 0 || c === 2 || c === 4 || c === 5) {
      for (let j = 0; j < 10; j++) {
        const side = j % 2 ? 1 : -1;
        const g = field(
          "tower",
          side * (64 + rng() * 49),
          c === 2 ? -56 : -22 - rng() * 40,
          -j * 57,
          0.91 + rng() * 0.73,
          0,
          1,
          c === 4 ? side * 0.37 : 0,
        );
        g.rotation.y = rng() * 1.3;
        if (c === 4 && j % 2) g.rotation.z += Math.PI;
      }
    }
    if (c !== 2 && c !== 3) {
      for (let j = 0; j < (c === 4 ? 6 : c === 5 ? 4 : c === 1 ? 2 : 3); j++) {
        const g = field(
          "arch",
          0,
          0,
          -(j + 0.25) * (c === 4 ? 100 : 200),
          c === 1 ? 1.75 : 1.05 + (j % 2) * 0.52,
          j % 2 ? 0.09 : -0.13,
        );
        if (c === 1) g.rotation.y = 0.57;
        if (c === 5) {
          g.scale.multiplyScalar(1.6);
          g.rotation.x = j % 2 ? 0.57 : -0.57;
        }
      }
    }
    if (c === 3) {
      for (let j = 0; j < 4; j++) {
        const side = j % 2 ? 1 : -1;
        const g = field(
          "hub",
          side * 117,
          10 - 28 * j,
          -j * 138,
          1.23,
          -0.056,
          0.6,
        );
        g.rotation.y = -side * 0.84;
      }
    }
    if (c === 2 || c === 3 || c === 0) {
      for (let j = 0; j < 5; j++) {
        const side = j % 2 ? 1 : -1;
        const g = field(
          "ark",
          side * (88 + rng() * 103),
          rng() * 60 - 25,
          -j * 115,
          1.1 + rng() * 0.91,
          0.01,
          0.26,
        );
        g.rotation.y = side * (0.3 + rng());
        g.rotation.z = side * 0.14;
      }
    }
    const big = field(
      "arch",
      c === 3 ? -296 : 316,
      c === 2 ? 147 : 71,
      -467,
      3.34,
      0.024,
      0,
    );
    big.rotation.y = 0.84;
    big.rotation.x = -0.29;
    for (let i = 0; i < (c === 1 || c === 3 ? 78 : 21); i++) {
      const a = rng() * 6.28,
        r = 53 + rng() * 95;
      const g = field(
        "rock",
        Math.cos(a) * r,
        Math.sin(a) * r,
        -rng() * 590,
        1 + rng() * (c === 1 ? 22 : 7),
        rng() * 0.32 - 0.16,
      );
      g.rotation.y = rng() * 4;
    }
  }
  clear() {
    for (const o of this.objs.values()) this.scene.remove(o);
    for (const o of this.armor.values()) this.scene.remove(o);
    this.objs.clear();
    this.armor.clear();
    this.particles = [];
    this.lasers = [];
    this.trails = [[], []];
    this.x = this.y = this.boost = this.shake = 0;
  }
  effect(fx: FX) {
    const { action: k, pos, to } = fx,
      p = world(pos);
    if (k === "bolt" && to) {
      this.lasers.push({ p, q: world(to), life: 0.086 });
      return;
    }
    if (k === "spark") {
      for (let j = 0; j < 6; j++)
        this.particles.push({
          pos: p.clone(),
          v: new V(
            this.rng() - 0.5,
            this.rng() - 0.5,
            this.rng(),
          ).multiplyScalar(48),
          life: 0.16 + this.rng() * 0.18,
          age: 0,
          color: 0xffcb59,
          width: 0.36,
        });
    }
    if (["hurt", "burst", "reflect", "ring", "break", "pickup"].includes(k)) {
      const boom = k === "burst",
        blue = k === "ring" || k === "reflect" || k === "pickup";
      if (k === "hurt" || boom)
        this.shake = Math.max(this.shake, k === "hurt" ? 0.36 : 0.11);
      const splash = this.splashes.find((x) => x.t <= 0);
      const f = splash || { s: flare(0xff6c27, 10), t: 0, r: 0 };
      if (!splash) {
        this.scene.add(f.s);
        this.splashes.push(f);
      }
      f.s.position.copy(p);
      f.t = 1;
      f.r = boom ? 29 : 10;
      f.s.material.color.set(blue ? 0x40ffee : 0xff6a19);
      for (let j = 0; j < (boom ? 62 : 16); j++) {
        const v = new V(
          this.rng() - 0.5,
          this.rng() - 0.5,
          this.rng() - 0.39,
        ).multiplyScalar(boom ? 47 : 24);
        this.particles.push({
          pos: p.clone(),
          v,
          life: 0.22 + this.rng() * 0.93,
          age: 0,
          color: blue ? 0x69ffff : j % 3 ? 0xff671c : 0xffec9e,
          width: 0.08 + this.rng() * 0.25,
        });
      }
    }
  }
  project(p: Vec) {
    const a = world(p).project(this.cam);
    return {
      x: (a.x + 1) * 0.5 * this.w,
      y: (1 - a.y) * 0.5 * this.h,
      behind: a.z > 1 || a.z < -1,
    };
  }
  ray(x: number, y: number) {
    const v = new V((x / this.w) * 2 - 1, 1 - (y / this.h) * 2, 0)
      .unproject(this.cam)
      .sub(this.cam.position)
      .normalize();
    v.multiplyScalar((125 + this.cam.position.z) / -v.z).add(this.cam.position);
    return { x: v.x, y: v.y, z: -v.z };
  }
  radius(s: Vec, r: number) {
    return (
      (this.h * 0.5 * r) /
      Math.tan((this.cam.fov * Math.PI) / 360) /
      Math.max(1, s.z + this.cam.position.z)
    );
  }
  actors(f: Flight) {
    for (const [s, g] of this.objs) {
      if (!f.actors.includes(s)) {
        this.scene.remove(g);
        this.objs.delete(s);
      }
    }
    for (const [s, g] of this.armor) {
      if (!f.actors.includes(s) || !s.armor) {
        this.scene.remove(g);
        this.armor.delete(s);
      }
    }
    for (const s of f.actors) {
      let g = this.objs.get(s);
      const k = s.type;
      if (!g) {
        g = model(k, f.c);
        this.objs.set(s, g);
        this.scene.add(g);
        if (k === "rock") g.scale.setScalar(s.r);
        if (k === "spin" || k === "wall") {
          const m = wallMesh.clone();
          m.scale.set(43, 3.4, 1);
          g.add(m);
        }
        if (k === "hub") g.scale.setScalar(0.95);
        if (k === "mirror" || k === "duel") g.rotation.y = Math.PI;
      }
      g.position.copy(world(s));
      g.visible = s.lit >= 0;
      if (k === "spin") g.rotation.z = s.phase;
      else if (
        k === "gate" ||
        k === "rock" ||
        k === "hub" ||
        k === "gun" ||
        k === "mines" ||
        k === "ammo" ||
        k === "box" ||
        k === "pod"
      ) {
        g.rotation.z = (k === "hub" || k === "gun" ? 0.29 : 0.68) * s.age;
        if (k === "rock" || k === "box" || k === "pod")
          g.rotation.y = s.age * 0.46;
      } else if (k !== "wall") {
        g.rotation.z = Math.sin(s.age * 1.3 + s.phase) * 0.4;
        g.rotation.x = 0.1 * Math.sin(s.age * 1.9);
        g.rotation.y =
          (k === "duel" || k === "mirror" ? Math.PI : 0) +
          Math.sin(s.age + s.phase) * 0.18;
      }
      if (s.armor) {
        let a = this.armor.get(s);
        if (!a) {
          a = model(
            s.armor === 1 ? "plate" : s.armor === 2 ? "fuel" : "sealed",
          );
          if (s.armor === 3) a.scale.setScalar(1.85);
          this.scene.add(a);
          this.armor.set(s, a);
        }
        a.position.copy(g.position);
        a.rotation.z = -s.age * 0.5;
      }
      if (s.id === f.towID) {
        for (let i = -1; i <= 1; i++)
          this.lines.add(
            new V(f.x + 1.4 * i, f.y, 0),
            g.position,
            0.079,
            0xffbc44,
            2.5,
          );
      }
    }
    this.ark.visible = f.leg.mode === "escort";
    this.ark.position.set(
      -36,
      -12 + Math.sin(f.t * 0.7),
      -41 + Math.sin(f.t * 0.3) * 8,
    );
    this.ark.rotation.y = -0.13;
    this.freight.visible = f.fuel;
    this.freight.position.set(f.x, f.y - 1.54, 0.4);
    this.freight.scale.setScalar(0.44);
  }

  flightFX(f: Flight, dt: number) {
    let j = 0;
    for (const p of f.shots) {
      let m = this.balls[j++];
      if (!m) {
        m = new T.Mesh(orb, orbMat);
        m.add(flare(0xff3519, 6));
        this.scene.add(m);
        this.balls.push(m);
      }
      m.position.copy(world(p));
      m.visible = true;
      this.lines.add(
        m.position,
        new V(p.x - p.vx * 0.14, p.y - p.vy * 0.14, -p.z + p.vz * 0.14),
        0.45,
        0xff300e,
        3,
      );
    }
    for (; j < this.balls.length; j++) this.balls[j].visible = false;
    for (const m of f.missiles)
      if (m.age >= 0) {
        const p = world(m),
          q = world(m.target).sub(p).setLength(4);
        this.lines.add(
          p,
          p.clone().sub(q),
          m.damage > 900 ? 1.8 : 0.39,
          0xffcc77,
          4,
        );
        this.particles.push({
          pos: p,
          v: new V(0, 0, 3),
          life: 0.3,
          age: 0,
          width: 0.23,
          color: 0xff9239,
        });
      }
    this.sphere.visible = f.roll > 0;
    this.sphere.position.copy(world(f));
    this.sphere.scale.setScalar(3.7);
    this.sphere.rotation.z = f.t * 3;
    for (const l of this.lasers) {
      this.lines.add(l.p, l.q, l.life * 2.1, 0x55faff, 4);
      l.life -= dt;
    }
    this.lasers = this.lasers.filter((l) => l.life > 0);
    this.particles = this.particles.slice(-1000).filter((p) => {
      p.age += dt;
      p.pos.addScaledVector(p.v, dt);
      p.pos.z += dt * f.speed * 0.16;
      const strength = 1 - p.age / p.life;
      if (strength <= 0) return false;
      this.lines.add(
        p.pos,
        p.pos
          .clone()
          .addScaledVector(p.v, -0.073)
          .addScaledVector(forward, -0.48),
        p.width * strength,
        p.color,
        strength * 3,
      );
      return true;
    });
    for (const x of this.splashes) {
      x.s.visible = x.t > 0;
      if (!x.s.visible) continue;
      x.s.material.opacity = x.t * x.t;
      x.s.scale.setScalar(x.r * (1.35 - x.t * 0.45));
      x.t -= dt * 1.75;
    }
  }
  render(
    f: Flight,
    dt: number,
    mode: "play" | "menu" | "film",
    phase = 0,
    fade = 0,
  ) {
    this.elapsed += dt;
    const t = this.elapsed;
    // Reduce pixel load on slower devices without changing the 90 Hz flight step or HUD resolution.
    if (dt > 0 && dt < 0.1 && mode === "play") {
      this.slow += dt;
      this.frames++;
      if (this.frames >= 90) {
        if (this.slow > 2.55 && this.quality > 0.66) {
          this.quality -= 0.18;
          this.resize();
        }
        this.slow = 0;
        this.frames = 0;
      }
    }
    const menu = mode === "menu",
      play = mode === "play";
    this.setRegion(f.c);
    const ending = f.save.done;
    this.sky.u.ending.value = ending === "sun" ? 1 : ending === "void" ? 2 : 0;
    const aspect = this.w / this.h,
      portrait = aspect < 1,
      relax = Math.min(1, dt * 7);
    this.x = approach(this.x, f.x, relax);
    this.y = approach(this.y, f.y, relax);
    this.boost = approach(this.boost, play && f.boost ? 1 : 0, relax);
    this.shake = Math.max(0, this.shake - dt * 0.92);
    this.cam.fov = play ? 55 + this.boost * 11 : 47;
    const limit = Math.max(
      0.8,
      Math.min(6.8, aspect * (portrait ? 16 : 8.5) - 4.25),
    );
    this.cam.position.set(
      f.x -
        clamp(f.x * 0.205 + (f.x - this.x) * 0.34, -limit, limit) +
        (this.rng() - 0.5) * this.shake,
      f.y -
        clamp(f.y * 0.108 + (f.y - this.y) * 0.18, -1.55, 1.55) +
        4.02 +
        (this.rng() - 0.5) * this.shake,
      portrait ? 35 : 17,
    );
    this.cam.rotation.set(-0.064, 0, (f.vx / 32) * 0.043, "YXZ");
    this.ship.position.set(f.x, f.y + Math.sin(t * 3.1) * 0.077, 0);
    this.ship.rotation.set(
      f.vy * 0.008 + 0.096,
      -f.vx * 0.006,
      -f.vx * 0.016 +
        (f.roll > 0
          ? -f.side *
            Math.PI *
            2 *
            (1 - Math.cos((f.roll / 0.56) * Math.PI)) *
            0.5
          : 0),
      "YXZ",
    );
    if (!play) {
      const shot = Math.floor(phase) % 4,
        cut = phase % 1;
      this.cam.position.set(0, 1.2, portrait ? 14 : 10);
      this.cam.rotation.set(0, 0, 0);
      const angle = menu
        ? 0.35 + Math.sin(t * 0.17) * 0.14
        : [-0.64, 2.45, 0.7, 0.08][shot] + cut * 0.39;
      this.ship.rotation.set(
        menu ? 0.54 : 0.17 + cut * 0.21,
        angle,
        menu ? -0.58 + Math.sin(t * 0.55) * 0.075 : 0.31 * Math.cos(t * 0.53),
        "YXZ",
      );
      this.ship.position.set(
        menu ? (portrait ? 0 : aspect * 1.66) : Math.sin(t * 0.32) * 2,
        menu ? (portrait ? 3.1 : 1.05) + Math.sin(t * 0.76) * 0.22 : 1.73,
        menu ? -1.36 : portrait ? -5 : [-7, 1, -4, -15][shot] + cut * 3,
      );
    }
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    const u = this.sky.u;
    u.clock.value = t;
    u.zoom.value = this.cam.fov / 55;
    u.drift.value.set(
      play
        ? f.x * 0.004 + Math.sin(f.dist * 0.0026 + f.c) * 0.13
        : Math.sin(t * 0.1) * 0.12,
      play ? f.y * 0.004 : 0,
    );
    if (menu) u.planet.value.set(portrait ? 0.58 : 1.1, 0.81, 0.72);
    else if (f.c === 0) u.planet.value.set(-0.72, 0.62, 0.76);
    this.jets.forEach((m, j) => {
      const length = 1.44 + this.boost * 3.1 + this.rng() * 0.49;
      m.scale.y = length;
      m.position.z = 2.44 + length * 0.5;
      this.flares[j].scale.setScalar(
        3.25 + this.rng() * 0.68 + this.boost * 1.5,
      );
      const trail = this.trails[j];
      if (!play) return;
      if (dt > 0)
        trail.unshift(this.ship.localToWorld(new V(j ? 1.36 : -1.36, 0, 2.51)));
      if (trail.length > 22) trail.pop();
      for (let k = 0; k < trail.length; k++) {
        const point = trail[k];
        point.z += dt * 27;
        if (k > 0)
          this.lines.add(
            trail[k - 1],
            point,
            0.21 * (1 - k / 23),
            0x259cef,
            1.3 * (1 - k / 23),
          );
      }
    });
    for (const o of this.structures) {
      const d = play ? f.dist : t * (menu ? 3 : 13);
      o.group.position.z = o.rate
        ? 50 - ((((50 - o.offset - d * o.rate) % 600) + 600) % 600)
        : o.offset;
      o.group.rotation.z += dt * o.spin;
    }
    for (const p of this.dust) {
      p.z += dt * (play ? f.speed : 11);
      if (p.z > 15) p.z -= 155;
      this.lines.add(
        p,
        p.clone().addScaledVector(forward, -0.55 - 5 * this.boost),
        0.028,
        0xbddffd,
        0.59 + this.boost * 0.86,
      );
    }
    // Banking changes the distant vanishing point while nearby hazards stay true to the lane.
    this.decor.rotation.y = play
      ? 0.115 * Math.sin(f.dist * 0.0026 + f.c)
      : 0.06 * Math.cos(t * 0.2);
    this.decor.rotation.z = play
      ? 0.11 * Math.sin(f.dist * 0.0019 + f.c * 0.35)
      : 0.07 * Math.sin(t * 0.15);
    this.decor.visible = !ending;
    for (const o of this.structures) {
      const distant =
        o.offset < -120 && o.rate !== 0 && Math.abs(o.group.position.x) > 42;
      o.group.visible = !menu || distant;
      if (menu && distant)
        o.group.position.z = -220 + o.offset * 0.5 + 24 * Math.sin(t * 0.063);
    }
    const finale = !!ending || (f.c === 5 && f.save.leg === 3);
    const parade = finale || (!play && !menu && [0, 2, 5].includes(f.c));
    for (const [j, g] of this.convoy.entries()) {
      g.visible = parade;
      if (!parade) continue;
      const side = j % 2 ? 1 : -1;
      const row = Math.floor(j / 2);
      g.scale.setScalar(0.45 + row * 0.087);
      g.position.set(
        side * (26 + row * 12 + Math.sin(t * 0.15 + j) * 7),
        Math.sin(j * 12.3 + t * 0.2) * 17 - 9,
        -57 - row * 38 - Math.sin(t * 0.34 + j) * 8,
      );
      g.rotation.set(0.02, -side * (ending ? 0.53 : 0.24), side * 0.17);
      if (ending === "void") g.position.y += 11;
      if (ending === "sun") g.position.y -= 5;
    }
    if (ending) {
      this.ship.position.set(
        -1 + Math.sin(t * 0.2),
        1.12,
        -12 - Math.sin(t * 0.12) * 5,
      );
      this.ship.rotation.set(0.18, -0.27, -0.098 + Math.cos(t * 0.29) * 0.15);
    }
    for (const [j, g] of this.partners.entries()) {
      const side = j ? 1 : -1;
      g.visible = play
        ? f.echo > 0
        : !menu && !ending && (f.c === 3 || f.c === 5);
      if (g.visible) {
        const p = f.wingman(side);
        g.position.set(p.x, p.y, -p.z);
        g.rotation.set(0.08, side * -0.11, -f.vx * 0.013 + side * 0.26);
        if (!play) g.position.set(side * 6, 2, -15 - Math.sin(t * 0.6) * 5);
      }
    }
    if (play) {
      this.actors(f);
      this.flightFX(f, dt);
    } else {
      this.ark.visible = this.sphere.visible = this.freight.visible = false;
      for (const b of this.balls) b.visible = false;
      for (const x of this.splashes) x.s.visible = false;
    }
    this.lines.flush();
    const v = this.post.u;
    v.fade.value = fade;
    v.ping.value = play ? f.pulse : 0;
    v.boost.value = this.boost;
    v.hit.value = play ? f.flash : 0;
    this.post.draw(this.scene, this.cam);
  }
}
