import { FightClock } from "./clock.ts";
import { BossCamera, entrance, matte, FinalCut, DuelCamera } from "./cinema.ts";
import { Arcs } from "./arcs.ts";
import { SpiritFan } from "./foxfire.ts";
import { Shadows, lightArmor } from "./lighting.ts";
import { Ink } from "./impact.ts";
import { Discharge } from "./thunder.ts";
import { Dragon } from "./dragon.ts";
import { armor } from "./armor.ts";
import { Crane, Phantom, turn } from "./spectral.ts";
import { Scarf, SwordTrail, Shards } from "./motion.ts";
import * as T from "three";
import { Fight, clamp, nearLine, type Point, type Unit, type Effect } from "./combat.ts";
import { glow, model, type Model } from "./models.ts";
import { pose } from "./poses.ts";
import { cutPoint } from "./swordplay.ts";
import { Roof } from "./rooftop.ts";
import { drawWarnings } from "./warnings.ts";
import { reduced as reduce } from "./accessibility.ts";

const PI = Math.PI;
const easeOut = (finish: number) => clamp((finish - 0.8) / 0.83, 0, 1);
const vec = new T.Vector3();
const plane = new T.Plane(new T.Vector3(0, 1, 0));
const ray = new T.Raycaster();
// Pivot on the way out of a dodge or slam without snapping the cloth or
// turning the blade around in one frame. Combat always uses the actual aim.
function pivot(from: number, to: number, dt: number) {
  const arc = turn(from, to, 1) - from;
  return from + clamp(arc, -dt * 25, dt * 25);
}
const scale = (u: Unit) =>
  u.kind === "god" || u.kind === "coil"
    ? 1.72
    : u.kind === "duelist"
      ? 1.17
      : u.kind === "guard"
        ? 1.22
        : 1;
function actor(kind: Model["kind"], style = 0, sovereign?: Unit["sovereign"]) {
  const rig = model(kind, style, sovereign);
  const group = new T.Group();
  const surface = lightArmor(rig.root);
  const spirit = kind === "duelist" && !sovereign ? new SpiritFan() : undefined;
  if (spirit) group.add(spirit.root);
  const trail = kind === "duelist" ? new SwordTrail() : undefined;
  if (trail)
    trail.color.setHex(
      sovereign === "moth" ? 0x66ffe9 : sovereign === "warden" ? 0xff5426 : 0xbc3aff,
    );
  const blades = kind === "god" ? rig.arms.map(() => new SwordTrail()) : [];
  const light = glow(
    kind === "hero" ? armor[style].trim : kind === "guard" ? 0xff8a13 : 0x00bfff,
    2.1,
    0.6,
  );
  light.position.y = 0.12;
  group.add(rig.root, light);
  return { rig, group, light, surface, trail, blades, spirit, walk: 0, step: 0, landing: 0 };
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
  flashAge?: number;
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
  clock = new FightClock();
  private armed = false;
  private pass = new T.Vector3();
  private spark?: Effect;
  private cuts: { event: Effect; arc: T.Mesh; start: number; end: number }[] = [];
  private seenCut = 0;
  private seenBackcuts = 0;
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
    const frameHeight = 6.25 + compact * 1.55;
    const distance = frameHeight / (2 * Math.tan((this.camera.fov * PI) / 360));
    this.aim.set(wide ? -1.39 : 0, wide ? 1.38 : 0.52 - compact * 0.36, 0);
    this.camera.position.set(
      this.aim.x,
      wide ? 1.92 : 1.28,
      wide ? 6.08 : Math.max(distance, 2.74 / this.camera.aspect),
    );
    this.camera.lookAt(this.aim);
    this.hero.group.visible = true;
    this.hero.group.position.set(0, 0, 0);
    this.hero.surface.edge.value.copy(this.roof.rim.color);
    this.hero.group.rotation.set(0, yaw, 0);
    this.hero.light.material.opacity = 0.6;
    pose(this.hero.rig, { step: 0, time, run: 0, wind: 0.17, victory: 1 });
    this.scarf.update(this.hero.rig, time, dt, reduce);
    for (const t of this.scarf.tails) t.mesh.visible = true;
    this.shadows.start();
    this.shadows.cast(this.hero.rig);
    this.trail.mesh.visible = false;
    this.flash.material.opacity = 0;
    this.fx(0);
    this.shards.update(0);
    this.roof.render(this.renderer, this.camera, this.aim, time);
  }
  ink = new Ink();
  finalCut = new FinalCut();
  duel = new DuelCamera();
  bosses = new BossCamera();
  private architectPrepared = false;
  opening = 1;
  close = 0;
  private shoulder = 0;
  private front = 0;
  private solo = 0;
  private facingFlank = false;
  follow = new T.Vector3();
  dragon?: Dragon;
  lightning?: Discharge;
  crane?: Crane;
  ghosts: Phantom[] = [];
  startCount = 0;
  previousCut = 0;
  falling: { actor: ReturnType<typeof actor>; age: number; dx: number; dz: number }[] = [];
  actors = new Map<number, ReturnType<typeof actor>>();
  pool: ReturnType<typeof actor>[] = [];
  scarf = new Scarf();
  trail = new SwordTrail();
  shards = new Shards();
  flash = glow(0xff561b, 4.4);
  arcs = new Arcs();
  shadows = new Shadows();
  wind = 0;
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
      this.arcs.group,
      this.shadows.mesh,
      shower,
      this.hero.group,
      ...this.scarf.tails.map((t) => t.mesh),
      this.trail.mesh,
      this.shards.mesh,
      this.flash,
    );
    this.resize();
  }
  private ratio = 1;
  private strain = 0;
  private performanceMode = false;
  // If the device is missing frame deadlines for a sustained period,
  // spend the available pixels on the game. UI and aiming remain native.
  budget(dt: number) {
    this.strain = clamp(this.strain + (dt > 0.037 ? 1 : dt < 0.023 ? -0.36 : 0), 0, 30);
    if (this.performanceMode ? this.strain > 0 : this.strain < 30) return;
    this.performanceMode = !this.performanceMode;
    this.renderer.setPixelRatio(this.performanceMode ? this.ratio * 0.8 : this.ratio);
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
    this.ratio = d;
    this.renderer.setPixelRatio(this.performanceMode ? d * 0.8 : d);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.canvas.width = Math.round(innerWidth * d);
    this.canvas.height = Math.round(innerHeight * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
    this.roof.resize(this.bounds, aspect);
    this.scarf.clear();
    this.trail.history = [];
  }
  private newGhost() {
    const ghost = new Phantom();
    ghost.wear(this.style);
    this.roof.scene.add(ghost.rig.root);
    this.ghosts.push(ghost);
    return ghost;
  }
  reset(stage: number) {
    if (this.dragon) this.dragon.root.visible = false;
    this.ink.reset();
    this.spark = undefined;
    this.cuts.length = 0;
    this.seenCut = this.seenBackcuts = 0;
    this.clock = new FightClock();
    this.opening = 1;
    this.finalCut.time = 1;
    this.finalCut.played = false;
    this.duel = new DuelCamera();
    this.bosses = new BossCamera();
    this.architectPrepared = false;
    this.close = 0;
    this.shoulder = this.front = this.solo = 0;
    this.hero.group.visible = true;
    this.follow.set(0, 1.03, 0);
    this.shards.chips = [];
    this.armed = false;
    this.pass.set(0, 0, 0);
    this.previousCut = 0;
    this.startCount = 0;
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
    this.arcs.update(10);
    this.wind = 0;
    this.hero.surface.damage.value = 0;
    this.hero.surface.edgeBoost.value = 0;
    this.zoom = this.shake = this.impact = 0;
  }
  recycle(id: number, a: ReturnType<typeof actor>) {
    this.actors.delete(id);
    this.retire(a);
  }
  retire(a: ReturnType<typeof actor>) {
    this.roof.scene.remove(a.group);
    if (a.trail) {
      this.roof.scene.remove(a.trail.mesh);
      a.trail.history = [];
    }
    for (const trail of a.blades) {
      this.roof.scene.remove(trail.mesh);
      trail.history.length = 0;
    }
    a.group.rotation.set(0, 0, 0);
    a.rig.root.rotation.set(0, 0, 0);
    a.surface.burn.value = 0;
    a.surface.damage.value = 0;
    a.walk = a.step = 0;
    for (const glow of a.surface.flares) glow.visible = true;
    this.pool.push(a);
  }
  clearFallen(dt: number) {
    this.falling = this.falling.filter((o) => {
      const a = o.actor;
      o.age += dt;
      const t = o.age / (a.rig.kind === "god" ? 0.61 : 0.43);
      if (t >= 1) {
        this.retire(a);
        return false;
      }
      const travel = dt * 5.7 * (1 - t);
      a.spirit?.collapse(t);
      a.group.position.x += o.dx * travel;
      a.group.position.z += o.dz * travel;
      a.group.position.y = a.rig.kind === "god" ? 0 : Math.sin(t * PI) * 0.31;
      if (a.rig.kind === "eye") {
        a.rig.root.rotation.x = -0.97 * t;
        a.rig.root.rotation.z = t * 0.6;
      } else if (o.age > 0) {
        pose(a.rig, {
          step: 0,
          time: o.age,
          elapsed: dt,
          wind: 0,
          run: 0,
          reduced: reduce,
          defeat: a.rig.kind === "god" ? t : clamp(o.age / 0.29, 0, 1),
        });
      }
      a.light.material.opacity = 0.46 * (1 - t);
      a.surface.damage.value = Math.max(0, 1 - t * 3);
      a.surface.burn.value = t ** 1.34;
      if (t > 0.32) for (const glow of a.surface.flares) glow.visible = false;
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
  // Bind effects follow the edge, which takes three presentation frames
  // to reach the lock even while the duel clock is frozen.
  emit(e: Effect, binding = false) {
    if (binding && (e.kind === "clash" || e.kind === "parry")) {
      this.spark = e;
      return;
    }
    const { kind, size, x, z } = e;
    if (kind === "mark" || kind === "leap" || (kind === "spawn" && this.startCount === 0)) return;
    this.ink.hit(e);
    const attack = kind === "impact" || kind === "kill" || kind === "armor";
    const pulse =
      kind === "parry" ||
      kind === "clash" ||
      kind === "slam" ||
      kind === "finisher" ||
      kind === "thunder" ||
      kind === "pulse" ||
      kind === "shatter" ||
      kind === "reverse" ||
      kind === "breach" ||
      kind === "saved";
    if (!reduce && (kind === "kill" || kind === "armor" || kind === "shatter" || kind === "slam"))
      this.shards.scatter(x, z, size);
    const spawn = kind === "spawn";
    const cyan = kind === "fire" || spawn;
    const col =
      kind === "finisher" && size >= 3
        ? 0x71ffe1
        : kind === "parry" ||
            kind === "clash" ||
            kind === "spark" ||
            kind === "draw" ||
            kind === "guard" ||
            kind === "reverse" ||
            kind === "saved"
          ? 0xffe858
          : kind === "shatter" || kind === "slam"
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
    // Keep the initial spark fan on the blade. When a pulse and a new
    // cut coincide, let the old embers die before they veil the hands.
    if (attack || pulse) {
      for (const s of this.sparks)
        if (s.age > 0.06) s.life = Math.min(s.life, s.age + 0.09);
    }
    const n = reduce ? 0 : attack ? 42 : pulse ? 97 : 22;
    if (attack || pulse || kind === "dodge") {
      const arc = this.arcs.add(e, attack, pulse, attack ? armor[this.style].trim : col);
      if (kind === "impact" || kind === "kill" || kind === "finisher" || kind === "shatter") {
        const start = this.sparks.length;
        this.cuts.push({ event: e, arc, start, end: start + n });
      }
    }
    if (attack || pulse || kind === "hurt") {
      this.flash.material.color.setHex(col);
      this.flash.position.y = kind === "parry" || kind === "clash" ? 1.5 : 1.24;
    }
    const clash = kind === "clash" || kind === "parry";
    for (let i = 0; i < n; i++) {
      const theta = Math.random() * PI * 2,
        v = (pulse ? 21 : spawn ? 1.6 : 10) * Math.random();
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 0.9,
        y: spawn || kind === "slam" ? 0.03 : clash ? 1.5 : 1,
        z: z + (Math.random() - 0.5) * 0.8,
        vx: Math.cos(theta) * v,
        vy: (Math.random() - 0.27) * 10,
        vz: Math.sin(theta) * v,
        life: 0.2 + Math.random() * (attack || pulse ? 0.25 : 0.53),
        age: 0,
        c: new T.Color(i % 4 ? col : 0xfff5c5),
        flashAge: clash || attack || kind === "shatter" || kind === "finisher" ? 0 : undefined,
      });
    }
  }
  // Events arrive before posing. Wait for this frame's wrist, then place
  // only the sparks from the confirmed sweep. Bursts, echoes and guarded
  // strikes share the same effect pool. Never move an earlier impact.
  private placeCut(f: Fight) {
    if (f.lastCut === this.seenCut) return;
    this.seenCut = f.lastCut;
    const flank = f.backcut.landed > this.seenBackcuts;
    this.seenBackcuts = f.backcut.landed;
    const mark = f.dash?.sky ? f.units.find((u) => u.id === f.dash?.id) : f.trail.at(-1);
    const blade = this.trail.history[0];
    if (!mark || !blade || f.storm || !this.cuts.length) return;
    let point = cutPoint(blade, mark);
    // Only a confirmed Backcut can move the flash up to the pauldron.
    // Use the actual posed shoulder closest to the edge, on either side.
    const rival = flank && f.rival;
    if (rival && rival.x === mark.x && rival.z === mark.z) {
      const edge = new T.Line3(blade.a, blade.b);
      let best = 0.25 ** 2;
      for (const { arm } of this.actors.get(rival.id)?.rig.arms ?? []) {
        const shoulder = arm.getWorldPosition(vec);
        const at = edge.closestPointToPoint(shoulder, true, new T.Vector3());
        const gap = at.distanceToSquared(shoulder);
        if (gap < best) {
          point = at;
          best = gap;
        }
      }
    }
    if (!point) return;
    for (const { event, arc, start, end } of this.cuts) {
      if (event.x !== mark.x || event.z !== mark.z) continue;
      if (event.kind === "impact" || event.kind === "kill") {
        arc.position.y = point.y;
        this.flash.position.copy(point);
      }
      const cut = this.ink.cuts.find((c) => c.event === event);
      if (cut) cut.contact = point;
      for (let i = start; i < end; i++) {
        const s = this.sparks[i];
        s.x = point.x + (s.x - event.x) * 0.32;
        s.z = point.z + (s.z - event.z) * 0.32;
        s.y = point.y;
      }
    }
  }
  fx(dt: number, real = dt) {
    this.cuts.length = 0;
    this.arcs.update(dt);
    this.sparks = this.sparks.filter((s) => s.age < s.life && s.y > 0).slice(-600);
    let j = 0;
    for (const s of this.sparks) {
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy -= 16 * dt;
      // Keep the initial white accent. During hitstop hot metal still
      // cools in real time so the next blade clears the previous glint.
      let k = 1 - s.age / s.life;
      if (s.flashAge !== undefined) {
        s.flashAge += real;
        k *= (1 - T.MathUtils.smoothstep(s.flashAge, 0.036, 0.121)) ** 2;
      }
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
  }
  draw(f: Fight, real: number, pointer?: Point, finish = 0) {
    const h = f.hero;
    const sky = f.dash?.sky;
    const clash = f.clash;
    const contact = clash ? Math.min(1, clash.time / 0.052, (0.235 - clash.time) / 0.12) : 0;
    const dt = real * (f.hitstop > 0 ? 0.2 : f.focus ? 0.22 : 1);
    this.shadows.start();
    if (f.time === 0) this.startCount = f.serial;
    if (f.fox && f.secondPhase) this.roof.eclipse(real, reduce);
    this.roof.material.uniforms.toll.value =
      !reduce && f.throne?.move === "quake" ? f.throne.progress ** 3 : 0;
    if (this.spark && (!clash || clash.time >= 0.046)) {
      this.emit(this.spark);
      this.spark = undefined;
    }
    this.ink.tick(real);
    this.flash.material.opacity = reduce ? 0 : Math.min(0.62, this.impact * 0.57);
    this.impact = Math.max(0, this.impact - dt * 6);
    this.shards.update(dt);
    this.zoom += ((f.focus ? 0.34 : f.dash ? 0.82 : 0) - this.zoom) * Math.min(1, real * 11);
    this.shake = reduce ? 0 : this.shake * Math.exp(-18 * real);
    if (reduce) this.finalCut.time = 1;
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
        weight = clamp((1.78 - span) * 1.16, 0, 1);
        cx = (Math.max(...x) + Math.min(...x)) * 0.5 * weight;
        cz = (Math.max(...z) + Math.min(...z)) * 0.5 * weight;
      }
      // Ease the return to the wider formation as reinforcements arrive.
      const pan = speed * (weight < this.close ? 1 - 0.36 * this.solo : 1);
      this.close += (weight - this.close) * pan;
      // In First Breath a rear approach lines both masks up on a wide
      // screen. Ease to the other shoulder as the Ronin runs past.
      const rear =
        close && !f.run.duel && !f.run.endless && f.run.stage === 0 && f.wave === 1
          ? T.MathUtils.smoothstep(rival.z - h.z, 0.12, 1.57) *
            T.MathUtils.smoothstep(rival.x - h.x, -0.24, 0.46)
          : 0;
      // When the last duelist approaches head-on, see both masks from
      // the open shoulder. Return with the step out of the attack lane.
      const solo = close && !f.run.duel && f.units.length === 1;
      this.solo += ((solo ? 1 : 0) - this.solo) * speed;
      const front = solo
        ? T.MathUtils.smoothstep(h.z - rival.z, 1.3, 1.79) *
          T.MathUtils.smoothstep(h.x - rival.x, -0.6, 0.25) *
          (1 - T.MathUtils.smoothstep(h.x - rival.x, 1.37, 2.7))
        : 0;
      this.front += (front - this.front) * (1 - Math.exp(-8 * real));
      this.shoulder += (rear + this.front * 1.48 - this.shoulder) * speed;
      this.follow.lerp(vec.set(cx, 1.03, cz), pan);
    }
    const wide = clamp((this.camera.aspect - 0.62) / 0.85, 0, 1);
    // Leave room for the sword at both edges during a portrait chain.
    // On a wide screen use the space for a close view of the last duel.
    const space = 5.88 * (1 - wide) * (1 - this.solo ** 2);
    const approach = 2.52 * wide * this.solo * Math.max(0, 1 - 2 * this.finalCut.weight);
    const distance =
      this.distance -
      (reduce
        ? 0
        : this.zoom +
          this.close * (5.34 + wide * 2.1 + approach - space) +
          Math.sin((this.ink.punch / 0.36) * PI) * (1.05 + this.close * wide * 1.07));
    this.aim.copy(this.follow);
    const angle = this.angle - (0.067 + 0.137 * wide) * this.close;
    const offset = this.close * wide * (0.21 - this.shoulder * 0.53);
    this.camera.position.set(
      this.aim.x + distance * offset + (Math.random() - 0.5) * this.shake,
      this.aim.y + distance * Math.sin(angle) + (Math.random() - 0.5) * this.shake,
      this.aim.z + distance * Math.cos(angle) * Math.sqrt(1 - offset ** 2),
    );
    if (!reduce && f.run.duel && !f.fox && !f.throne)
      this.bosses.frame(this.camera, this.aim, f, real, contact, this.impact);
    if ((f.fox || f.throne) && !reduce)
      this.duel.frame(this.camera, this.aim, f, real, contact, this.impact);
    if (sky && !reduce) {
      const up = sky.height * (sky.lifted ? 1 : 0.82);
      this.aim.y += up * 0.76;
      this.camera.position.y += up * 0.49;
    }
    if (finish) {
      const t = 1 - Math.pow(1 - clamp(finish / 0.73, 0, 1), 4);
      const orbit = -0.38 + Math.min(1.7, finish) * 0.235;
      const radius = 5.78 + Math.max(0, 1.5 - this.camera.aspect) * 1.4;
      this.aim.lerp(
        vec.set(h.x - (this.camera.aspect > 1.2 ? 1.52 * easeOut(finish) : 0), 1.36, h.z),
        t,
      );
      this.camera.position.lerp(
        vec.set(h.x + Math.sin(orbit) * radius, 2.1, h.z + Math.cos(orbit) * radius),
        t,
      );
    }
    if (!finish) this.finalCut.frame(this.camera, this.aim);
    if (this.opening < 1) entrance(this.camera, this.aim, f, this.opening);
    this.camera.lookAt(this.aim);
    this.camera.updateMatrixWorld();
    const clock = f.time + finish + (this.opening - 1) * 1.58;
    // Match the opposing angles without letting a sword or shoulder pass
    // through the lens at the edit.
    this.hero.group.visible = this.opening < 0.49 || this.opening > 0.71;
    this.hero.group.position.set(h.x, sky ? sky.height * (sky.lifted ? 1.66 : 1.35) : 0, h.z);
    const interpolate =
      f.result === "fight" && !clash && f.hitstop <= 0 && !(f.dash && !f.dash.time);
    if (interpolate) this.clock.interpolate(this.hero.group.position, 0);
    const previousYaw = this.hero.group.rotation.y;
    const to = -0.38 + Math.min(1.7, finish) * 0.235 - 0.54;
    const finishTurn = Math.atan2(Math.sin(to - h.face), Math.cos(to - h.face));
    const pivoting =
      f.run.duel && (!clash || f.dash?.id === 0) && !f.dash?.id && !finish && real && f.time > 0;
    this.hero.group.rotation.y = pivoting
      ? pivot(this.hero.group.rotation.y, h.face, real)
      : h.face + finishTurn * (1 - Math.pow(1 - clamp(finish / 0.83, 0, 1), 3));
    this.hero.light.material.opacity = h.inv > 0 ? 0.86 : 0.25;
    this.hero.surface.damage.value = clamp(h.hurt / 0.35, 0, 1);
    this.hero.surface.edge.value.copy(this.roof.rim.color);
    this.walk += ((this.lastStep === h.step ? 0 : 1) - this.walk) * Math.min(1, dt * 17);
    this.lastStep = h.step;
    const stroke = f.dash ? Math.max(0.001, f.dash.time / f.dash.length) : 0;
    if (f.dash?.vault) {
      // Tuck around the centre of mass. The old pivot swept the feet
      // along the floor while the head passed below the roof.
      const roll = -stroke * 2 * PI;
      const waist = 1.06;
      const lift = 4 * stroke * (1 - stroke) * 1.42 + 0.62 * (1 - stroke);
      this.hero.group.rotation.order = "YXZ";
      this.hero.group.rotation.x = roll;
      this.hero.group.position.y = lift + waist * (1 - Math.cos(roll));
      this.hero.group.position.x -= Math.sin(h.face) * waist * Math.sin(roll);
      this.hero.group.position.z -= Math.cos(h.face) * waist * Math.sin(roll);
    } else this.hero.group.rotation.x = 0;
    const hold = f.hitstop > 0 && !!h.cut && f.dash?.time === 0;
    const active = !!f.dash?.id && !hold;
    const edge = this.hero.surface.edgeBoost;
    const crowded =
      (f.storm || f.boss || f.units.length > 1) && (active || (f.strikes > 0 && h.cut > 0.11));
    edge.value += ((crowded && !reduce ? 1 : 0) - edge.value) * (1 - Math.exp(-real * 41));
    if (f.storm && !f.storm.head.hp && !reduce)
      this.hero.group.position.y = 0.62 * clamp(h.cut / 0.24, 0, 1);
    if (active && f.storm && f.dash!.id === f.storm.head.id) {
      this.hero.group.position.y = 0.62 * stroke + Math.sin(stroke * PI) * 0.55;
    }
    // Chain paths run through the centre of a mark. Bank around a large
    // target on the camera side, so the hilt clears the body on the way
    // through. The weapon still crosses the marked path at impact.
    const boss = f.boss;
    if (boss && !clash && !finish) {
      vec.subVectors(this.camera.position, this.aim).setY(0).normalize();
      const dx = h.x - boss.x,
        dz = h.z - boss.z;
      const separation = Math.hypot(dx, dz);
      const near = 1 - T.MathUtils.smoothstep(separation, 0.45, 2.14);
      vec.multiplyScalar(near * (1.43 - 0.4 * clamp(dx * vec.x + dz * vec.z, -1, 1)));
      this.pass.lerp(vec, real ? 1 - Math.exp(-(near > 0.5 ? 62 : 32) * real) : 1);
      this.hero.group.position.add(this.pass);
    } else this.pass.set(0, 0, 0);
    if (active && stroke > 0.4) this.ink.block = 0;
    this.wind += ((f.focus ? 0.93 : 0) - this.wind) * (1 - Math.exp(-real * 24));
    if (active && !f.crosscut && f.run.duel && !f.fox && !f.throne && !clash && stroke < 0.83)
      this.hero.group.rotation.y = turn(
        previousYaw,
        h.face,
        Math.min(1, real / Math.max(0.001, real, (0.83 - stroke) * f.dash!.length)),
      );
    else if (active && f.strikes > 0 && stroke < 0.48)
      this.hero.group.rotation.y = turn(f.impactHeading, h.face, stroke / 0.48);
    if (f.run.duel && real && f.time > 0 && !finish && !clash)
      this.hero.group.rotation.y = pivot(previousYaw, this.hero.group.rotation.y, real * 1.18);
    // While the flank is open, turn back toward the exposed shoulder
    // independently of the movement stick. An immediate Backcut carries
    // that turn into the arc. Ease back as well if the opening expires.
    const watching = rival?.pursuit && (rival.wind || rival.swing) && !f.dash && !finish;
    const flank = watching && !clash && f.backcut.side(f);
    if (real && f.time > 0 && !finish &&
      (watching || f.dash?.backcut || (this.facingFlank && !active && !clash))) {
      const aim = watching ? Math.atan2(rival.x - h.x, rival.z - h.z) : this.hero.group.rotation.y;
      const next = pivot(previousYaw, aim, real * (active ? 0.94 : 0.49));
      this.hero.group.rotation.y = next;
      this.facingFlank = !!watching || (!active && Math.abs(turn(next, aim, 1) - next) > 0.001);
    } else this.facingFlank = false;
    if (active && this.previousCut !== f.lastCut) {
      this.trail.history = [];
      this.previousCut = f.lastCut;
    }
    if (active)
      this.armed = sky
        ? sky.diving && !sky.falling
        : f.crosscut || (f.combo === 2 && !f.strikes && f.marks.length === 1);
    const landing = active && (f.dash?.backcut || f.dash?.riposte) ? f.dash.to : undefined;
    pose(this.hero.rig, {
      sky,
      landingMark: landing && rival ? {
        x: landing.x, z: landing.z,
        yaw: Math.atan2(rival.x - landing.x, rival.z - landing.z),
      } : undefined,
      step: h.step,
      elapsed: real,
      combo: f.combo,
      reduced: reduce,
      incoming: h.hurt
        ? (f.judgement?.direction ?? ((f.rival?.flurry ?? f.lastCut) % 2 ? 1 : -1))
        : undefined,
      queued: f.buffered,
      clash: contact,
      vault: !!f.dash?.vault,
      flyingCut: f.storm
        ? active && f.dash!.id === f.storm.head.id
          ? stroke
          : f.dash?.vault
            ? 0.46 * (1 - clamp(stroke / 0.31, 0, 1))
            : !f.storm.head.hp
              ? (0.46 * h.cut) / 0.24
              : 0
        : 0,
      time: clock,
      draw: Math.min(1, this.opening * 1.44),
      // A tightening stance telegraphs the threat. Only input drives guard and bind.
      threat: rival?.wind ? 1 - T.MathUtils.smoothstep(rival.wind, 0.11, 0.56) : 0,
      run: this.walk,
      wind: active ? 0 : this.wind,
      finisher: this.armed && (active || (f.combo === 3 && h.cut > 0)),
      thrust: active ? !!f.dash?.thrust : f.thrusting && h.cut > 0,
      drawLoad: T.MathUtils.smoothstep(f.drawTime, 0.09, f.drawStart),
      traverse: f.dash?.cross?.turn ?? 0,
      feint: f.feint.incoming,
      riposte: f.dash?.riposte,
      backcut: f.dash?.backcut?.turn,
      flank: flank || 0,
      sidestep: !!watching,
      swingDuration: active ? f.dash?.length : undefined,
      // The Architect hovers. His last rendered waist is a stable sight
      // line for the cut, including while the spell is breaking.
      targetHeight:
        active && boss && boss.id === f.dash?.id
          ? (this.actors.get(boss.id)?.rig.hips.position.y ?? 1.32) * scale(boss)
          : undefined,
      attack: active
        ? sky
          ? sky.diving
            ? Math.max(0.001, sky.dive)
            : sky.sweep
              ? sky.sweep
              : sky.lift
          : stroke
        : 0,
      recovery: active ? 0 : h.cut / 0.24,
      direction:
        (f.lastCut + Number(active || (f.focus && !hold && h.cut <= 0))) % 2 === 0 ? -1 : 1,
      // A queued dash can be paused at time zero by the previous impact.
      // Its first nonzero sample belongs to the next cut, never a dodge.
      dodge: active || hold ? 0 : stroke,
      victory: finish,
      hit: h.hurt / 0.36,
      blocking: Math.min(1, this.ink.block * 7),
    });
    this.scarf.update(this.hero.rig, clock, dt, reduce);
    if (this.hero.group.visible) this.shadows.cast(this.hero.rig);
    for (const tail of this.scarf.tails) tail.mesh.visible = this.hero.group.visible;
    const drawing = (f.dash?.riposte && stroke < 0.27) || (f.dash?.backcut && stroke < 0.23);
    this.trail.update(
      this.hero.rig,
      dt,
      !finish && !drawing && (active || h.cut > 0.085 || (this.opening > 0.36 && this.opening < 0.54)),
    );
    if (!this.hero.group.visible) this.trail.mesh.visible = false;
    this.clearFallen(dt);
    for (const [id, a] of this.actors)
      if (!f.units.some((u) => u.id === id)) {
        if (reduce || finish) this.recycle(id, a);
        else {
          this.actors.delete(id);
          if (a.trail) a.trail.mesh.visible = false;
          for (const trail of a.blades) trail.mesh.visible = false;
          this.falling.push({ actor: a, age: 0, dx: Math.sin(h.face), dz: Math.cos(h.face) });
        }
      }
    let shown = 0;
    for (const e of f.echoes) {
      // A bell is cast by the Warden's visible hand. A second Ronin on
      // the same line obscures the cleaver during the reverse window.
      if (reduce || e.bell || e.delay - e.time > 0.5 || finish) continue;
      if (!this.ghosts[shown]) this.newGhost();
      this.ghosts[shown++].show(e);
    }
    for (let i = shown; i < this.ghosts.length; i++) this.ghosts[i].rig.root.visible = false;
    if (f.memory && this.crane)
      this.crane.update(f.time + finish, f.risking || !!f.threat, f.memory.damaged, finish);
    if (f.storm) {
      if (!this.dragon) {
        this.dragon = new Dragon();
        this.lightning = new Discharge();
        this.dragon.root.add(this.lightning.mesh);
        this.roof.scene.add(this.dragon.root);
      }
      this.dragon.root.visible = !finish && this.opening >= 0.49;
      this.dragon.update(
        f.storm, f.bounds, reduce, clock - f.time, this.finalCut.weight,
        this.camera.position,
        this.hero.group.visible ? this.hero.rig.body.getWorldPosition(vec) : undefined,
      );
      this.lightning!.update(f.storm, this.dragon.muzzle, reduce);
    }
    for (const u of f.units) {
      if (u.kind === "coil" || u.kind === "node") continue;
      let a = this.actors.get(u.id);
      if (!a) {
        const idx = this.pool.findIndex(
          (item) => item.rig.kind === u.kind && item.rig.boss?.id === u.sovereign,
        );
        a = idx < 0 ? actor(u.kind, 0, u.sovereign) : this.pool.splice(idx, 1)[0];
        this.actors.set(u.id, a);
        this.roof.scene.add(a.group);
        if (a.trail) this.roof.scene.add(a.trail.mesh);
        for (const trail of a.blades) this.roof.scene.add(trail.mesh);
      }
      const { group, rig, light } = a;
      group.visible =
        this.opening > 0.695 || (this.opening >= 0.49 && (u === f.boss || u === f.rival));
      // Let the first draw settle, then compile the Architect's two canvas
      // programs while the camera still faces the Ronin.
      if (
        u.kind === "god" && !group.visible && !reduce &&
        !this.architectPrepared && this.opening > 0.06
      ) {
        this.renderer.compile(group, this.camera, this.roof.scene);
        this.architectPrepared = true;
      }
      const bound = clash?.id === u.id;
      const prediction = u === f.rival ? f.prediction : undefined;
      const lifted = f.dash?.id === u.id ? (sky?.enemyHeight ?? 0) : 0;
      const phrase = u.sovereign ? f.throne : undefined;
      const toll = phrase?.move === "quake" ? phrase.progress : 0;
      const dive = phrase?.move === "leap" ? phrase.progress : 0;
      const flight = (phrase?.air ?? 0) * (dive ? 2.35 : 1.65);
      group.position.set(u.x, lifted + (f.fox?.height ?? flight), u.z);
      if (interpolate) this.clock.interpolate(group.position, u.id);
      if (bound && clash.time < 0.052) {
        const weight =
          u.kind === "god" ? 1 - contact * contact * (3 - 2 * contact) : (1 - contact) ** 2;
        group.position.x += (clash.from.x - u.x) * weight;
        group.position.z += (clash.from.z - u.z) * weight;
      }
      // Hold the landing line through compression. Reacquiring a target
      // behind the leap otherwise spins both planted feet on the same tick.
      const jump = f.fox?.leap?.progress ?? dive;
      if (jump > 0.78) a.landing = 0.133;
      else a.landing = u.age ? Math.max(0, a.landing - real) : 0;
      const retreat = f.fox?.retreat;
      const turnRate = u.kind === "god" ? 0.46
        : retreat?.struck ? 0.52 * T.MathUtils.smoothstep(retreat.progress, 0.035, 0.19)
        : 1 - 0.93 * T.MathUtils.smoothstep(a.landing, 0, 0.132);
      group.rotation.y =
        (f.fox || phrase || u.kind === "god") && (!bound || u.kind === "god") && real && u.age > 0
          ? pivot(
              group.rotation.y,
              prediction ? Math.atan2(h.x - u.x, h.z - u.z) : u.face,
              real * turnRate,
            )
          : u.face;
      group.scale.setScalar(scale(u));
      // Land at full size. The same fracture front used for a defeated
      // fighter runs in reverse as the next opponent materialises.
      const appear = reduce || u.id <= this.startCount ? 0 : Math.max(0, 1 - u.age * 4);
      a.surface.burn.value = appear;
      a.surface.damage.value =
        clamp(u.hit / 0.32, 0, 1) * (bound ? 0.23 : u.kind === "god" ? 0.47 : 0.71);
      a.surface.edge.value.copy(this.roof.rim.color);
      rig.root.position.y = 0.87 * appear * appear;
      light.material.opacity = u.wind ? 0.94 : 0.15;
      a.walk +=
        ((u.wind || u.swing || u.stun || u.step === a.step ? 0 : 0.91) - a.walk) *
        Math.min(1, dt * 21);
      a.step = u.step;
      pose(
        rig,
        {
          step: u.step,
          age: u.age,
          lifted,
          opponentGap: phrase ? Math.hypot(h.x - u.x, h.z - u.z) : undefined,
          elapsed: real,
          clash: bound ? contact : 0,
          leap: jump,
          retreat: f.fox?.retreat?.progress,
          pushOff: !!(f.fox && u.landed && u.swing && !retreat),
          time: clock,
          run: a.walk,
          stunned: f.fox?.reading || prediction ? 0 : Math.min(1, u.stun * 5),
          highGuard: u.crossed || prediction === "Meteor",
          coveredSide: u === f.rival ? f.coveredSide : 0,
          reduced: reduce,
          judgement: u.kind === "god" ? f.judgement?.progress : undefined,
          direction:
            u.kind === "god"
              ? f.judgement?.direction
              : u.kind === "duelist" && (u.flurry + Number(u.wind > 0)) % 2
                ? -1
                : 1,
          blocking:
            f.fox?.reading || prediction
              ? 1
              : u.crossed
                // Catch above the player's hat, then open both arms before gold.
                ? T.MathUtils.smoothstep(u.wind, 0.3, 0.47)
                : u.kind === "duelist" && !u.stun && !u.wind && !u.swing && !toll && !dive
                  ? 0.67
                  : 0,
          wind:
            u.breach !== undefined
              ? clamp(1 - u.breach, 0, 1)
              : u.wind
                ? 1 - u.wind * 0.87
                : toll
                  ? Math.sin(toll * PI)
                  : 0,
          attack: u.swing > 0.147 ? Math.max(0.001, 1 - (u.swing - 0.147) / 0.163) : 0,
          recovery: clamp(u.swing / 0.147, 0, 1),
          hit: u.hit / 0.32,
          incoming: f.lastCut % 2 ? 1 : -1,
          powerful: f.combo === 3,
          broken: u.hp === 1,
          charged: f.secondPhase,
        },
        phrase,
      );
      a.spirit?.update(f, u, real, reduce, rig.hips.position);
      if (a.trail && rig.hilt && rig.tip)
        a.trail.update(
          rig,
          dt,
          (u.swing > 0.091 ||
            (toll > 0.691 && toll < 0.941) ||
            (f.fox?.leap?.progress ?? dive) > 0.42 ||
            (bound && contact < 0.95)) &&
            !u.stun,
        );
      if (a.blades.length) {
        const cut = f.judgement;
        const strike = cut ? cut.progress > 0.56 && cut.progress < 0.88 : u.swing > 0.13;
        for (const [i, trail] of a.blades.entries()) {
          trail.color.setHex(cut?.red ? 0xff0923 : i % 3 === 1 ? 0xffac2b : 0xff5719);
          trail.update(rig, dt, !reduce && (strike || (bound && clash.time < 0.063)), rig.arms[i].hand);
        }
      }
      if (group.visible && appear < 0.32) this.shadows.cast(rig, scale(u));
    }
    this.placeCut(f);
    this.fx(dt, real);
    // Warm the screen and linear reflection shaders in the first stage
    // draw, before combat starts even when the entrance is skipped.
    const hideGhost =
      f.time === 0 && !reduce && !finish && !this.ghosts.length &&
      !f.throne && (f.run.stage >= 2 || f.memory)
        ? this.newGhost().prime()
        : undefined;
    this.roof.render(
      this.renderer,
      this.camera,
      this.aim,
      clock,
      (this.performanceMode || (this.width < 650 && !active && !clash)) &&
        this.opening === 1 &&
        !finish &&
        !this.finalCut.weight,
    );
    hideGhost?.();
    if (this.opening < 1) matte(this.ctx, this.width, this.height, this.opening);
    else if (this.finalCut.weight > 0.47) {
      // Leave the actor silhouettes and the travelling blade unobstructed.
      this.ctx.clearRect(0, 0, this.width, this.height);
    } else if (finish || f.decided) this.ctx.clearRect(0, 0, this.width, this.height);
    else {
      drawWarnings(this, f, pointer);
      this.ink.draw(this, f, reduce);
    }
  }
}
