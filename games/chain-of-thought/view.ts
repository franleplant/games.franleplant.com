import { Ink } from "./impact.ts";
import { Dragon } from "./dragon.ts";
import { armor } from "./armor.ts";
import { Crane, Phantom, turn } from "./spectral.ts";
import { Scarf, SwordTrail, Shards } from "./motion.ts";
import * as T from "three";
import { Fight, clamp, nearLine, type Point, type Unit, type Effect } from "./combat.ts";
import { glow, model, pose, type Model } from "./models.ts";
import { Roof } from "./rooftop.ts";
import { drawWarnings } from "./warnings.ts";

const PI = Math.PI;
const easeOut = (finish: number) => clamp((finish - 0.8) / 0.83, 0, 1);
const vec = new T.Vector3();
const plane = new T.Plane(new T.Vector3(0, 1, 0));
const ray = new T.Raycaster();
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const scale = (u: Unit) =>
  u.kind === "god" || u.kind === "coil"
    ? 1.72
    : u.kind === "duelist"
      ? 1.17
      : u.kind === "guard"
        ? 1.22
        : 1;
function actor(kind: Model["kind"], style = 0) {
  const rig = model(kind, style);
  const group = new T.Group();
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.25, 3.6),
    new T.MeshBasicMaterial({
      map: glow(0, 1).material.map,
      color: 0,
      transparent: true,
      depthWrite: false,
      opacity: 1,
    }),
  );
  shadow.rotation.x = -PI / 2;
  shadow.position.set(0.06, 0.024, 0.18);
  const light = glow(
    kind === "hero" ? armor[style].trim : kind === "guard" ? 0xff8a13 : 0x00bfff,
    2.1,
    0.6,
  );
  light.position.y = 0.12;
  group.add(rig.root, shadow, light);
  return { rig, group, light };
}
type Spark = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  c: T.Color;
};
type Slash = {
  mesh: T.Mesh<T.RingGeometry, T.MeshBasicMaterial>;
  time: number;
  life: number;
  size: number;
};
export class View {
  width = 0;
  height = 0;
  bounds = { x: 9, z: 5.6 };
  roof = new Roof();
  renderer: T.WebGLRenderer;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  camera = new T.PerspectiveCamera(35, 1, 0.15, 100);
  aim = new T.Vector3();
  hero = actor("hero");
  style = 0;
  suits = new Map([[0, this.hero]]);
  outfit(n: number) {
    this.style = n;
    if (!this.suits.has(n)) this.suits.set(n, actor("hero", n));
    this.roof.scene.remove(this.hero.group);
    this.hero = this.suits.get(n)!;
    for (const ghost of this.ghosts) ghost.wear(n);
    this.roof.scene.add(this.hero.group);
    this.trail.color.setHex(armor[n].trim);
    for (const [k, t] of this.scarf.tails.entries()) {
      const mat = t.mesh.material as T.MeshPhongMaterial;
      mat.color.setHex(armor[n].silk).multiplyScalar(k ? 0.65 : 1);
      mat.emissive.copy(mat.color).multiplyScalar(0.09);
    }
    this.scarf.clear();
  }
  exhibit(time: number, dt: number, yaw: number) {
    this.canvas.getContext("2d")!.clearRect(0, 0, this.width, this.height);
    if (this.crane) this.crane.root.visible = false;
    const wide = this.camera.aspect > 1.09;
    const compact = clamp((820 - this.height) / 250, 0, 1);
    const frameHeight = 5.85 + compact * 1.55;
    const distance = frameHeight / (2 * Math.tan((this.camera.fov * PI) / 360));
    this.aim.set(wide ? -1.22 : 0, wide ? 1.27 : 0.47 - compact * 0.34, 0);
    this.camera.position.set(
      this.aim.x,
      wide ? 1.92 : 1.28,
      wide ? 5.6 : Math.max(distance, 2.74 / this.camera.aspect),
    );
    this.camera.lookAt(this.aim);
    this.hero.group.position.set(0, 0, 0);
    this.hero.group.rotation.set(0, yaw, 0);
    this.hero.light.material.opacity = 0.6;
    pose(this.hero.rig, { step: 0, time, run: 0, wind: 0.17, victory: 1 });
    this.scarf.update(this.hero.rig, time, dt);
    this.trail.mesh.visible = false;
    this.fx(0);
    this.shards.update(0);
    this.roof.render(this.renderer, this.camera, this.aim, time);
  }
  ink = new Ink();
  close = 0;
  follow = new T.Vector3();
  dragon?: Dragon;
  crane?: Crane;
  ghosts: Phantom[] = [];
  previousCut = 0;
  falling: { actor: ReturnType<typeof actor>; age: number; dx: number; dz: number }[] = [];
  actors = new Map<number, ReturnType<typeof actor>>();
  pool: ReturnType<typeof actor>[] = [];
  scarf = new Scarf();
  trail = new SwordTrail();
  shards = new Shards();
  flash = glow(0xff4613, 5);
  arcs: Slash[] = [];
  points = new Float32Array(600 * 6);
  colors = new Float32Array(600 * 6);
  sparks: Spark[] = [];
  streak = new T.BufferGeometry();
  shake = 0;
  zoom = 0;
  angle = 0.705;
  distance = 23.4;
  impact = 0;
  lastStep = 0;
  walk = 0;
  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setClearColor(0x000000, 0);
    this.canvas = overlay;
    this.ctx = overlay.getContext("2d")!;
    this.streak.setAttribute("position", new T.BufferAttribute(this.points, 3));
    this.streak.setAttribute("color", new T.BufferAttribute(this.colors, 3));
    const shower = new T.LineSegments(
      this.streak,
      new T.LineBasicMaterial({
        vertexColors: true,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    shower.frustumCulled = false;
    this.roof.scene.add(
      shower,
      this.hero.group,
      ...this.scarf.tails.map((t) => t.mesh),
      this.trail.mesh,
      this.shards.mesh,
      this.flash,
    );
    this.resize();
  }
  resize() {
    this.width = innerWidth;
    this.height = innerHeight;
    const aspect = innerWidth / innerHeight,
      t = clamp((1.62 - aspect) / 1.1, 0, 1);
    this.camera.aspect = aspect;
    this.camera.fov = 35 + t * 14;
    this.angle = 0.69 + 0.41 * t;
    const z = 5.48 + 1.92 * t;
    const x = Math.min(
      12,
      (this.distance - z * Math.cos(this.angle)) *
        aspect *
        Math.tan((this.camera.fov * PI) / 360) *
        0.892,
    );
    this.bounds = { x: Math.max(2.9, x), z };
    this.camera.updateProjectionMatrix();
    const d = Math.min(2, devicePixelRatio, Math.sqrt(2300000 / (innerHeight * innerWidth)));
    this.renderer.setPixelRatio(d);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.canvas.width = Math.round(innerWidth * d);
    this.canvas.height = Math.round(innerHeight * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
    this.roof.resize(this.bounds, aspect);
    this.scarf.clear();
    this.trail.history = [];
  }
  reset(stage: number) {
    if (this.dragon) this.dragon.root.visible = false;
    this.ink.reset();
    this.close = 0;
    this.follow.set(0, 1.03, 0);
    this.shards.chips = [];
    this.previousCut = 0;
    this.walk = this.lastStep = 0;
    this.clearFallen(10);
    for (const ghost of this.ghosts) ghost.rig.root.visible = false;
    if (stage === -1 && !this.crane) {
      this.crane = new Crane();
      this.roof.scene.add(this.crane.root);
    }
    if (this.crane) this.crane.root.visible = stage === -1;
    this.roof.region(stage, this.bounds, this.camera.aspect);
    for (const [id, a] of this.actors) this.recycle(id, a);
    this.scarf.clear();
    this.trail.history = [];
    this.sparks = [];
    this.clearArcs(10);
    this.zoom = this.shake = this.impact = 0;
  }
  recycle(id: number, a: ReturnType<typeof actor>) {
    this.roof.scene.remove(a.group);
    this.pool.push(a);
    this.actors.delete(id);
  }
  clearFallen(dt: number) {
    this.falling = this.falling.filter((o) => {
      const a = o.actor;
      o.age += dt;
      const t = o.age / 0.245;
      if (t >= 1) {
        this.roof.scene.remove(a.group);
        a.group.rotation.set(0, 0, 0);
        this.pool.push(a);
        return false;
      }
      a.group.position.x += o.dx * dt * 2.95;
      a.group.position.z += o.dz * dt * 2.95;
      a.group.position.y = 0.23 * Math.sin(t * PI);
      a.group.rotation.x = -t * 1.3;
      a.group.rotation.z = t * 0.47;
      a.rig.root.scale.setScalar(1 - t * t);
      return true;
    });
  }
  screen(p: Point, y = 0) {
    vec.set(p.x, y, p.z).project(this.camera);
    return { x: ((1 + vec.x) * this.width) / 2, z: ((1 - vec.y) * this.height) / 2 };
  }
  ground(p: Point) {
    ray.setFromCamera(
      new T.Vector2((p.x / this.width) * 2 - 1, 1 - (p.z / this.height) * 2),
      this.camera,
    );
    const v = ray.ray.intersectPlane(plane, vec);
    if (v) return { x: v.x, z: v.z };
  }
  pixels(p: Point) {
    return this.screen({ x: p.x + 1, z: p.z }).x - this.screen(p).x;
  }
  center(u: Unit) {
    return this.screen(u, 1.16 * scale(u));
  }
  target(f: Fight, p: Point) {
    return f.units
      .filter(
        (u) => nearLine(this.center(u), p, p) < Math.max(31, this.pixels(u) * scale(u) * 1.18),
      )
      .sort((a, b) => nearLine(this.center(a), p, p) - nearLine(this.center(b), p, p))[0];
  }
  sweep(f: Fight, a: Point, b: Point) {
    const hits = [];
    for (const u of f.units) {
      const c = this.center(u);
      const d = nearLine(c, a, b);
      const r = Math.max(31, this.pixels(u) * scale(u) * 1.18);
      if (d < r)
        hits.push({
          id: u.id,
          order: (c.x - a.x) * (b.x - a.x) + (c.z - a.z) * (b.z - a.z) + d * 0.01,
        });
    }
    for (const hit of hits.sort((v, w) => v.order - w.order)) f.mark(hit.id);
  }
  emit(e: Effect) {
    const { kind, size, x, z } = e;
    if (kind === "mark") return;
    this.ink.hit(e);
    const attack = kind === "impact" || kind === "kill" || kind === "armor";
    const pulse =
      kind === "parry" ||
      kind === "finisher" ||
      kind === "thunder" ||
      kind === "pulse" ||
      kind === "shatter" ||
      kind === "reverse" ||
      kind === "breach" ||
      kind === "saved";
    if (kind === "kill" || kind === "armor" || kind === "shatter") this.shards.scatter(x, z, size);
    const spawn = kind === "spawn";
    const cyan = kind === "fire" || spawn;
    const col =
      kind === "parry" ||
      kind === "spark" ||
      kind === "guard" ||
      kind === "reverse" ||
      kind === "saved"
        ? 0xffe858
        : kind === "shatter"
          ? 0xff3050
          : kind === "thunder" || kind === "charge" || kind === "roar"
            ? 0x42ffff
            : kind === "echo"
              ? 0xbf3bff
              : cyan
                ? 0x36ebff
                : kind === "hurt"
                  ? 0xff1414
                  : 0xff5214;
    if (attack || pulse || kind === "hurt") {
      this.shake = reduce ? 0 : pulse ? 0.23 : kind === "hurt" ? 0.21 : 0.139;
      this.impact = pulse ? 1.5 : 1;
      this.flash.position.set(x, 1, z);
    }
    if (attack || pulse || spawn || kind === "dodge") {
      const ring = new T.Mesh(
        new T.RingGeometry(attack ? 0.84 : 0.96, 1, 52, 1, e.angle, attack ? PI * 1.57 : PI * 2),
        new T.MeshBasicMaterial({
          color: attack ? 0xffc090 : col,
          side: T.DoubleSide,
          blending: T.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      );
      ring.position.set(x, attack ? 1 : 0.12, z);
      ring.rotation.x = PI / 2 + (attack ? Math.sin(e.angle + 1) * 0.34 : 0);
      this.arcs.push({
        mesh: ring,
        time: 0,
        life: pulse ? 0.52 : spawn ? 0.46 : 0.26,
        size: pulse ? Math.min(19, size) : attack ? size * 2.9 : 2,
      });
      this.roof.scene.add(ring);
    }
    const n = attack ? 57 : pulse ? 123 : 22;
    for (let i = 0; i < n; i++) {
      const theta = Math.random() * PI * 2,
        v = (pulse ? 21 : spawn ? 1.6 : 10) * Math.random();
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 0.9,
        y: spawn ? 0.03 : 1,
        z: z + (Math.random() - 0.5) * 0.8,
        vx: Math.cos(theta) * v,
        vy: (Math.random() - 0.27) * 10,
        vz: Math.sin(theta) * v,
        life: 0.2 + Math.random() * 0.53,
        age: 0,
        c: new T.Color(i % 4 ? col : 0xfff5c5),
      });
    }
  }
  clearArcs(dt: number) {
    this.arcs = this.arcs.filter((a) => {
      a.time += dt;
      if (a.time >= a.life) {
        this.roof.scene.remove(a.mesh);
        a.mesh.material.dispose();
        a.mesh.geometry.dispose();
        return false;
      }
      const fade = 1 - a.time / a.life;
      a.mesh.scale.setScalar(a.size * (1 - 0.83 * fade * fade));
      a.mesh.material.opacity = fade;
      a.mesh.rotation.z += dt * 4;
      return true;
    });
  }
  fx(dt: number) {
    this.clearArcs(dt);
    this.sparks = this.sparks.filter((s) => s.age < s.life && s.y > 0).slice(-600);
    let j = 0;
    for (const s of this.sparks) {
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy -= 16 * dt;
      const k = 1 - s.age / s.life;
      this.points.set(
        [s.x, s.y, s.z, s.x - s.vx * 0.041, s.y - s.vy * 0.041, s.z - s.vz * 0.041],
        j,
      );
      this.colors.set([s.c.r * 3 * k, s.c.g * 3 * k, s.c.b * 3 * k, 0, 0, 0], j);
      j += 6;
    }
    this.streak.setDrawRange(0, j / 3);
    this.streak.attributes.position.needsUpdate = true;
    this.streak.attributes.color.needsUpdate = true;
    this.flash.material.opacity = this.impact;
    this.impact = Math.max(0, this.impact - dt * 6);
  }
  draw(f: Fight, real: number, pointer?: Point, finish = 0) {
    const h = f.hero;
    const dt = real * (f.hitstop > 0 ? 0.2 : f.focus ? 0.22 : 1);
    this.ink.tick(real);
    this.fx(dt);
    this.shards.update(dt);
    this.zoom += ((f.focus ? 0.34 : f.dash ? 0.82 : 0) - this.zoom) * Math.min(1, real * 11);
    this.shake *= Math.exp(-18 * real);
    // Close in on a duel as the fighters converge, with enough margin for both blades.
    // Freezing the tracking during aim keeps pointer targets stable.
    const rival = f.rival;
    const close = rival && !reduce && !f.memory && !f.boss && f.units.length <= 4;
    const speed = real ? 1 - Math.exp(-real * 5.6) : 1;
    if (!f.focus) {
      let cx = h.x * 0.046,
        cz = h.z * 0.055,
        weight = 0;
      if (close) {
        const others = [h, ...f.units];
        const x = others.map((a) => a.x),
          z = others.map((a) => a.z);
        const span = Math.max(
          (Math.max(...x) - Math.min(...x)) / f.bounds.x,
          (Math.max(...z) - Math.min(...z)) / f.bounds.z,
        );
        weight = clamp((1.7 - span) * 1.23, 0, 1);
        cx = (Math.max(...x) + Math.min(...x)) * 0.5 * weight;
        cz = (Math.max(...z) + Math.min(...z)) * 0.5 * weight;
      }
      this.close += (weight - this.close) * speed;
      this.follow.lerp(vec.set(cx, 1.03, cz), speed);
    }
    const distance =
      this.distance -
      (reduce ? 0 : this.zoom + this.close * 5.4 + Math.sin((this.ink.punch / 0.36) * PI) * 1.54);
    this.aim.copy(this.follow);
    const angle = this.angle - 0.084 * this.close;
    this.camera.position.set(
      this.aim.x + (Math.random() - 0.5) * this.shake,
      this.aim.y + distance * Math.sin(angle) + (Math.random() - 0.5) * this.shake,
      this.aim.z + distance * Math.cos(angle),
    );
    if (finish) {
      const t = 1 - Math.pow(1 - clamp(finish / 0.73, 0, 1), 4);
      const orbit = -0.38 + Math.min(1.7, finish) * 0.235;
      const radius = 5.3 + Math.max(0, 1.5 - this.camera.aspect) * 1.4;
      this.aim.lerp(
        vec.set(h.x - (this.camera.aspect > 1.2 ? 1.45 * easeOut(finish) : 0), 1.29, h.z),
        t,
      );
      this.camera.position.lerp(
        vec.set(h.x + Math.sin(orbit) * radius, 2.1, h.z + Math.cos(orbit) * radius),
        t,
      );
    }
    this.camera.lookAt(this.aim);
    this.camera.updateMatrixWorld();
    this.hero.group.position.set(h.x, 0, h.z);
    const to = -0.38 + Math.min(1.7, finish) * 0.235 - 0.54;
    const finishTurn = Math.atan2(Math.sin(to - h.face), Math.cos(to - h.face));
    this.hero.group.rotation.y =
      h.face + finishTurn * (1 - Math.pow(1 - clamp(finish / 0.83, 0, 1), 3));
    this.hero.light.material.opacity = h.inv > 0 ? 1.3 : 0.5;
    this.walk += ((this.lastStep === h.step ? 0 : 1) - this.walk) * Math.min(1, dt * 17);
    this.lastStep = h.step;
    const stroke = f.dash ? Math.max(0.001, f.dash.time / f.dash.length) : 0;
    if (f.dash?.vault) {
      this.hero.group.position.y = Math.sin(stroke * PI) * 1.45;
      this.hero.group.rotation.x = -stroke * 2 * PI;
    } else this.hero.group.rotation.x = 0;
    const hold = !!f.hitstop && !!h.cut && f.dash?.time === 0;
    const active = !!f.dash?.id && !hold;
    if (active && f.strikes > 0 && stroke < 0.48)
      this.hero.group.rotation.y = turn(f.impactHeading, h.face, stroke / 0.48);
    if (active && this.previousCut !== f.lastCut) {
      this.trail.history = [];
      this.previousCut = f.lastCut;
    }
    pose(this.hero.rig, {
      step: h.step,
      time: f.time + finish,
      run: this.walk,
      wind: f.focus ? 0.78 : 0,
      attack: active ? stroke : 0,
      recovery: active ? 0 : h.cut / 0.24,
      direction: (f.lastCut + Number(active)) % 2 === 0 ? -1 : 1,
      dodge: active ? 0 : stroke,
      victory: finish,
      hit: h.hurt / 0.36,
      blocking: Math.min(1, this.ink.block * 7),
    });
    this.scarf.update(this.hero.rig, f.time + finish, dt);
    this.trail.update(this.hero.rig, dt, !finish && (active || h.cut > 0.085));
    this.clearFallen(dt);
    for (const [id, a] of this.actors)
      if (!f.units.some((u) => u.id === id)) {
        if (reduce || finish) this.recycle(id, a);
        else {
          this.actors.delete(id);
          this.falling.push({ actor: a, age: 0, dx: Math.sin(h.face), dz: Math.cos(h.face) });
        }
      }
    let shown = 0;
    for (const e of f.echoes) {
      if (reduce || e.delay - e.time > 0.5 || finish) continue;
      if (!this.ghosts[shown]) {
        const ghost = new Phantom();
        ghost.wear(this.style);
        this.roof.scene.add(ghost.rig.root);
        this.ghosts.push(ghost);
      }
      this.ghosts[shown++].show(e);
    }
    for (let i = shown; i < this.ghosts.length; i++) this.ghosts[i].rig.root.visible = false;
    if (f.memory && this.crane)
      this.crane.update(f.time + finish, f.risking || !!f.threat, f.memory.damaged, finish);
    if (f.storm) {
      if (!this.dragon) {
        this.dragon = new Dragon();
        this.roof.scene.add(this.dragon.root);
      }
      this.dragon.root.visible = !finish;
      this.dragon.update(f.storm, f.bounds, reduce);
    }
    for (const u of f.units) {
      if (u.kind === "coil" || u.kind === "node") continue;
      let a = this.actors.get(u.id);
      if (!a) {
        const idx = this.pool.findIndex((item) => item.rig.kind === u.kind);
        a = idx < 0 ? actor(u.kind) : this.pool.splice(idx, 1)[0];
        this.actors.set(u.id, a);
        this.roof.scene.add(a.group);
      }
      const { group, rig, light } = a;
      group.position.set(u.x, 0, u.z);
      group.rotation.y = u.face;
      group.scale.setScalar(scale(u));
      rig.root.scale.setScalar(0.15 + 0.85 * (1 - Math.pow(1 - clamp(u.age * 4, 0, 1), 3)));
      rig.root.position.y = u.hit * 0.5 + 1.56 * Math.pow(1 - clamp(u.age * 4, 0, 1), 2);
      light.material.opacity = u.wind ? 1.4 : 0.44;
      pose(rig, {
        step: u.step,
        time: f.time,
        run: u.wind || u.swing || u.stun ? 0 : 0.78,
        stunned: Math.min(1, u.stun * 5),
        direction: u.kind === "duelist" && u.flurry % 2 ? -1 : 1,
        blocking: u.kind === "duelist" && !u.stun && !u.wind && !u.swing ? 0.67 : 0,
        wind: u.breach !== undefined ? clamp(1 - u.breach, 0, 1) : u.wind ? 1 - u.wind * 0.87 : 0,
        attack: u.swing > 0.147 ? 1 - (u.swing - 0.147) / 0.163 : 0,
        recovery: u.swing / 0.31,
        hit: u.hit / 0.32,
        broken: u.hp === 1,
        charged: f.secondPhase,
      });
    }
    this.roof.render(this.renderer, this.camera, this.aim, f.time);
    if (finish) this.ctx.clearRect(0, 0, this.width, this.height);
    else {
      drawWarnings(this, f, pointer);
      this.ink.draw(this, f, reduce);
    }
  }
}
