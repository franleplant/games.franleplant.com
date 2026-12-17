import * as T from "three";
import type { Camera } from "./replay.ts";
import { angle, clamp, mix, random, Track } from "./courses.ts";
import { Boat, Race, wave, playback, type Sample } from "./race.ts";
import { dispose, type V } from "./mesh.ts";
import { vessel } from "./hull.ts";
import { scenery } from "./world.ts";
import { ocean, sky, skies } from "./sea.ts";
const white = new T.Color("#f4ffff"),
  blue = new T.Color("#3affff"),
  orange = new T.Color("#ff831c"),
  dark = new T.Color("#031844");
class Spray {
  mesh: T.Mesh;
  vertices = new T.BufferAttribute(new Float32Array(6500 * 3), 3);
  colors = new T.BufferAttribute(new Float32Array(6500 * 4), 4);
  count = 0;
  constructor() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", this.vertices);
    g.setAttribute("color", this.colors);
    this.mesh = new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
  }
  tri(a: V, b: V, c: V, col: T.Color, alpha: number) {
    for (const v of [a, b, c]) {
      this.vertices.setXYZ(this.count, ...v);
      this.colors.setXYZW(this.count++, col.r, col.g, col.b, alpha);
    }
  }
  boat(b: Boat, t: Track, clock: number, group: T.Object3D, splash: number) {
    const { x, z } = group.position,
      a = -group.rotation.y,
      cs = Math.cos(a),
      sn = Math.sin(a);
    const rnd = random(b.id + 6);
    const sample = (x: number, z: number) => wave(x, z, clock, t.config.sea);
    function point(dx: number, dy: number, dz: number): V {
      return [
        x + cs * dx - sn * dz,
        group.position.y + dy,
        z + sn * dx + cs * dz,
      ];
    }
    const shadow = (dx: number, dz: number): V => {
      const v = point(dx, 0, dz);
      v[1] = sample(v[0], v[2]) + 0.08;
      return v;
    };
    const opacity = 0.31 - clamp(b.y / 12, 0, 0.27);
    this.tri(shadow(-1.4, 3), shadow(1.4, 3), shadow(-1, -2.8), dark, opacity);
    this.tri(shadow(1.4, 3), shadow(1, -2.8), shadow(-1, -2.8), dark, opacity);
    if (b.speed < 1) return;
    for (const d of [-1, 1]) {
      let u: V | undefined, v: V | undefined;
      for (const h of b.trail) {
        const dist = b.s - h.s;
        const mid = t.at(h.s, h.x + d * (1.25 + dist * 0.23));
        const w = 0.24 + rnd() * 0.55;
        const high = sample(mid.x, mid.z) + 0.12 + rnd() * 0.24;
        const f: V = [
            mid.x - Math.cos(mid.a) * w,
            high,
            mid.z - Math.sin(mid.a) * w,
          ],
          g: V = [
            mid.x + Math.cos(mid.a) * w,
            high - 0.11,
            mid.z + Math.sin(mid.a) * w,
          ];
        if (u && v) {
          const alpha = clamp(1 - dist / 55, 0.06, 0.88) * (b.id ? 0.98 : 0.62);
          this.tri(f, g, u, white, alpha);
          this.tri(u, v, g, b.turbo ? blue : white, alpha * 0.68);
        }
        u = f;
        v = g;
      }
      const spray = clamp(b.speed / 32, 0, 1) * (b.air ? 0.15 : 1);
      const num = b.id ? 32 : 80;
      for (let j = 0; j < num; j++) {
        const life = (clock * (1.7 + rnd()) + rnd()) % 1;
        const side = rnd(),
          r = 0.04 + rnd() * 0.22;
        const power = (spray + splash) * (0.52 + side);
        const dx = d * (1.14 + life * (1.4 + side * 2)) - b.side * 0.08 * life;
        const dy =
          -0.21 +
          Math.sin(life * Math.PI) * power * (0.15 + rnd() * 1.23) -
          b.y * 0.53 * life;
        const dz = 0.15 + life * (5 + 5 * rnd());
        if (power > 0.16)
          this.tri(
            point(dx, dy, dz),
            point(dx + d * r, dy + r * power, dz),
            point(dx + d * r * 1.85, dy + r * 0.7, dz + 0.8),
            b.turbo && j % 5 === 0 ? blue : white,
            (1 - life * 0.67) * 0.88,
          );
      }
      for (let j = 0; j < 14; j++) {
        const power = b.turbo ? 1 : b.air ? 0 : 0.32;
        const r = 0.1 + rnd() * 0.17,
          dx = d * (0.5 + rnd() * 0.17),
          dy = 0.29 + rnd() * 0.14;
        const dz = 3.1 + power * (2.2 + Math.sin(clock * 43 + j) + rnd() * 2);
        if (power)
          this.tri(
            point(dx - r, dy - r, 2.86),
            point(dx + r, dy + r, 2.86),
            point(dx + r * d, dy - 0.41, dz),
            b.turbo ? (j % 4 ? blue : orange) : white,
            0.6,
          );
      }
    }
  }
  finish() {
    this.mesh.geometry.setDrawRange(0, this.count);
    this.vertices.needsUpdate = this.colors.needsUpdate = true;
    this.count = 0;
  }
}
export class View {
  renderer: T.WebGLRenderer;
  camera = new T.PerspectiveCamera(61, 1, 0.15, 1100);
  scene = new T.Scene();
  mirror = new T.WebGLRenderTarget(480, 256);
  track?: Track;
  environment = new T.Group();
  water?: ReturnType<typeof ocean>;
  backdrop?: ReturnType<typeof sky>;
  town?: ReturnType<typeof scenery>;
  boats: T.Group[] = [];
  ghost?: T.Group;
  spray = new Spray();
  heading = 0;
  swing = 0;
  shake = 0;
  splash = 0;
  flash = 0;
  ratio = 1;
  cheap = false;
  size = 0;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.scene.add(this.environment, this.spray.mesh);
    this.resize();
  }
  resize() {
    const w = innerWidth,
      h = innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.ratio = Math.min(
      devicePixelRatio,
      2,
      Math.sqrt((this.cheap ? 416000 : 1840000) / (w * h)),
    );
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.mirror.setSize(
      Math.round(w * this.ratio * 0.43),
      Math.round(h * this.ratio * 0.43),
    );
  }
  load(race: Race, index: number, skin: number, ghost: boolean) {
    const t = race.track;
    if (this.track !== t) {
      this.track = t;
      this.backdrop?.map.dispose();
      this.water?.map.dispose();
      if (this.water) dispose(this.water.mesh);
      dispose(this.environment);
      this.environment = new T.Group();
      this.scene.add(this.environment);
      const theme = t.config.light;
      this.backdrop = sky(theme);
      this.water = ocean(theme, t.config.sea, this.mirror.texture, this.cheap);
      this.town = scenery(t, index);
      this.environment.add(this.backdrop.dome, this.town.group);
      this.scene.add(this.water.mesh);
      this.scene.fog = new T.Fog(skies[theme][4], 32, 335);
    }
    for (const model of this.boats) dispose(model);
    if (this.ghost) dispose(this.ghost);
    this.boats = race.boats.map((b) => {
      const model = vessel(
        b.id === 0 ? skin : b.id === skin ? 0 : b.id,
        b.hull,
        !b.id,
      );
      this.scene.add(model);
      return model;
    });
    this.ghost = ghost ? vessel(1, race.player.hull, false, true) : undefined;
    if (this.ghost) this.scene.add(this.ghost);
    this.heading = t.at(race.player.s).a;
    this.swing = this.shake = this.splash = this.flash = 0;
  }
  draw(
    race: Race,
    clock: number,
    dt: number,
    lobby: boolean,
    ghost: Sample[],
    shot: Camera = "Chase",
    garage = false,
    finish?: number,
  ) {
    const t = race.track,
      player = race.player,
      cam = this.camera,
      water = this.water!.mesh,
      sky = this.backdrop!.dome;
    const aspect = cam.aspect,
      portrait = aspect < 0.95;
    const f = 1 - Math.exp(-dt * 8);
    this.shake *= Math.exp(-dt * 10);
    this.splash *= Math.exp(-dt * 4);
    this.flash = mix(this.flash, player.turbo ? 1 : 0, f);
    this.town!.balloon.position.y = 32 + Math.sin(clock * 0.54) * 1.6;
    for (const b of race.boats) {
      const model = this.boats[b.id];
      model.visible =
        (!lobby || b.id === 0) &&
        (!b.id || (!b.finish && Math.abs(t.delta(player.s, b.s)) < 275));
      if (!model.visible) continue;
      const p = t.at(b.s, b.x);
      const height = race.time ? b.y : wave(p.x, p.z, clock, t.config.sea);
      model.position.set(p.x, height + 0.08, p.z);
      model.rotation.set(
        b.pitch + (race.time ? 0 : Math.sin(clock * 1.9) * 0.04),
        -p.a - b.yaw,
        b.roll,
        "YXZ",
      );
      if (Math.abs(t.delta(player.s, b.s)) < 116)
        this.spray.boat(b, t, clock, model, b.id ? 0 : this.splash);
    }
    this.spray.finish();
    if (this.ghost) {
      const snap = playback(ghost, race.time, finish);
      this.ghost.visible = !!snap && race.time > 0.25;
      if (snap) {
        const [s, x, y, yaw, roll, pitch] = snap,
          p = t.at(s, x);
        this.ghost.position.set(p.x, y + 0.1, p.z);
        this.ghost.rotation.set(pitch, -p.a - yaw, roll, "YXZ");
      }
    }
    const p = t.at(player.s, player.x),
      bend = angle(t.at(player.s + 22).a - p.a);
    const target = p.a + bend * 0.34 + player.yaw * 0.42;
    this.heading += angle(target - this.heading) * f;
    this.swing = mix(this.swing, player.roll * 0.23 - bend * 0.06, f);
    const a = lobby ? p.a + 0.83 + 0.19 * Math.sin(clock * 0.29) : this.heading;
    const distance = lobby
      ? portrait
        ? Math.max(14.5, 7.35 / aspect)
        : 10.8
      : (portrait ? 13.7 : 10.8) + this.flash * 0.86;
    const height = lobby
      ? 3.15
      : 4.6 +
        (portrait ? 1 : 0) +
        player.y * 0.47 +
        this.shake * Math.sin(clock * 83);
    cam.position.set(
      p.x - Math.sin(a) * distance,
      height,
      p.z + Math.cos(a) * distance,
    );
    if (lobby) {
      const shift = portrait ? 0 : 2.1;
      cam.lookAt(
        p.x - Math.cos(a) * shift,
        portrait ? (garage ? -0.18 * distance : 0.62) : 1.61,
        p.z - Math.sin(a) * shift,
      );
    } else {
      cam.lookAt(
        p.x + Math.sin(a) * 11,
        player.y * 0.49 + (portrait ? -0.85 : 0.16),
        p.z - Math.cos(a) * 11,
      );
      cam.rotateZ(this.swing);
    }
    cam.fov = lobby
      ? portrait
        ? 52
        : 43
      : (portrait ? 70 : 58) + this.flash * 9 + player.speed * 0.055;
    if (shot !== "Chase") {
      const bow = shot === "Bow";
      const sweep = Math.sin(clock * 0.61);
      const local = t.at(
        player.s + (bow ? 10 : sweep * 8),
        player.x + (bow ? 0 : 8.8 * clamp((t.width - 9 - player.x) / 5, -1, 1)),
      );
      const lateral = bow && Math.abs(player.x) < t.width - 1.5 ? 1.35 : 0;
      const rise = bow
        ? 0
        : Math.max(0, 10 - Math.hypot(local.x - p.x, local.z - p.z)) * 0.74;
      cam.position.set(
        local.x + Math.cos(p.a) * lateral,
        3.36 + rise + player.y * 0.65 + Math.cos(clock * 0.61) * 0.68,
        local.z + Math.sin(p.a) * lateral,
      );
      cam.lookAt(p.x, 0.96 + player.y * 0.91, p.z);
      cam.fov = portrait ? 70 : bow ? 41 : 49;
    }
    cam.updateProjectionMatrix();
    sky.position.copy(cam.position);
    water.position.set(Math.round(p.x), 0, Math.round(p.z));
    water.material.uniforms.clock.value = clock;
    // Reflect only the skyline. Boats have dynamic contact shadows.
    if (!this.cheap || this.size++ % 2 === 0) {
      water.visible = this.spray.mesh.visible = false;
      this.boats.forEach((m) => m.layers.set(1));
      if (this.ghost) this.ghost.layers.set(1);
      this.environment.scale.y = -1;
      this.renderer.setRenderTarget(this.mirror);
      this.renderer.render(this.scene, cam);
      this.renderer.setRenderTarget(null);
      this.environment.scale.y = 1;
      water.visible = this.spray.mesh.visible = true;
      this.boats.forEach((m) => m.layers.set(0));
      if (this.ghost) this.ghost.layers.set(0);
    }
    this.renderer.render(this.scene, cam);
  }
}
