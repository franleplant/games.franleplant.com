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
  pale = new T.Color("#aaefff"),
  dark = new T.Color("#031844");
// Cross-sections of aerated water. Repeating the texture along course distance
// keeps the foam in the same place as old samples roll off a boat's trail.
function foamMap() {
  const n = 128,
    data = new Uint8Array(n * n * 4);
  const rnd = random(347);
  for (let y = 0; y < n; y++) {
    const a = (y / n) * Math.PI * 2;
    for (let x = 0; x < n; x++) {
      const u = (x / n) * 2 - 1;
      const ripples =
        Math.sin(17 * u + 3 * a) +
        0.65 * Math.cos(28 * u - 5 * a) +
        0.4 * Math.sin(52 * u + 9 * a);
      const d = Math.abs(u) + 0.08 * ripples;
      const froth = clamp(1 - d, 0, 1) * (0.83 + 0.37 * ripples + 0.39 * rnd());
      const value = clamp(
        froth + Math.max(0, 1 - 6 * Math.abs(d - 0.48)) * 0.36,
        0,
        1,
      );
      data.fill(
        Math.abs(u) < 0.04 ? 255 : 255 * value,
        (x + y * n) * 4,
        (x + y * n + 1) * 4,
      );
    }
  }
  const texture = new T.DataTexture(data, n, n);
  texture.wrapT = T.RepeatWrapping;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
class Spray {
  mesh: T.Mesh;
  vertices = new T.BufferAttribute(new Float32Array(8192 * 3), 3);
  colors = new T.BufferAttribute(new Float32Array(8192 * 4), 4);
  uv = new T.BufferAttribute(new Float32Array(8192 * 2), 2);
  count = 0;
  constructor() {
    const g = new T.BufferGeometry();
    g.setAttribute("uv", this.uv);
    g.setAttribute("position", this.vertices);
    g.setAttribute("color", this.colors);
    this.mesh = new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        vertexColors: true,
        alphaMap: foamMap(),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
  }
  vertex(v: V, col: T.Color, alpha: number, u = 0.5, along = 0) {
    this.vertices.setXYZ(this.count, ...v);
    this.uv.setXY(this.count, u, along);
    this.colors.setXYZW(this.count++, col.r, col.g, col.b, alpha);
  }
  tri(a: V, b: V, c: V, col: T.Color, alpha: number) {
    for (const v of [a, b, c]) this.vertex(v, col, alpha);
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
      let previous:
        | { inner: V; outer: V; along: number; alpha: number }
        | undefined;
      const color = b.id ? white : b.turbo ? blue : pale;
      for (const h of b.trail) {
        const dist = b.s - h.s;
        const mid = t.at(h.s, h.x + d * (1.25 + dist * 0.23));
        const w =
          0.48 + Math.min(0.85, dist * 0.041) + 0.12 * Math.sin(h.s * 1.71);
        const high = sample(mid.x, mid.z) + 0.15;
        const along = h.s / 10,
          alpha =
            clamp(1 - dist / 54, 0, 1) *
            (b.id ? 0.99 : 0.71) *
            clamp(b.speed / 11, 0, 1);
        const edge = (sign: number): V => [
          mid.x + Math.cos(mid.a) * w * sign,
          high + sign * d * 0.074,
          mid.z + Math.sin(mid.a) * w * sign,
        ];
        const inner = edge(-1),
          outer = edge(1);
        if (previous) {
          const old = previous;
          this.vertex(inner, color, alpha, 0, along);
          this.vertex(outer, color, alpha, 1, along);
          this.vertex(old.inner, color, old.alpha, 0, old.along);
          this.vertex(old.inner, color, old.alpha, 0, old.along);
          this.vertex(old.outer, color, old.alpha, 1, old.along);
          this.vertex(outer, color, alpha, 1, along);
        }
        previous = { inner, outer, alpha, along };
      }
      const spray = clamp(b.speed / 32, 0, 1) * (b.air ? 0.15 : 1);
      const num = b.id ? 32 : 80;
      for (let j = 0; j < num; j++) {
        const life = (clock * (1.7 + rnd()) + rnd()) % 1;
        const side = rnd(),
          r = (0.026 + rnd() ** 2 * 0.155) * (1 - life * 0.64);
        const power =
          (spray + splash) *
          (0.62 + side) *
          clamp(1 - d * b.side * 0.039, 0.77, 1.54);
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
            point(dx + d * r * 1.4, dy + r * 0.52, dz + r * 3.4),
            b.turbo && j % 5 === 0 ? blue : white,
            (1 - life * 0.67) * 0.88,
          );
      }
      if (b.turbo || !b.air) {
        const nozzle = (x: number, y: number, z: number): V =>
          new T.Vector3(d * 0.488 + x, 0.36 + y, z)
            .applyQuaternion(group.quaternion)
            .add(group.position)
            .toArray();
        const extent = b.turbo
          ? 3.3 + 0.25 * Math.sin(clock * 37)
          : 1.4 * spray;
        for (let j = 0; j < 8; j++) {
          const rim = (i: number, r: number) =>
            nozzle(
              Math.sin((i * Math.PI) / 4) * r,
              Math.cos((i * Math.PI) / 4) * r,
              3.015,
            );
          const tip = nozzle(0, -0.06, 3.04 + extent);
          this.vertex(rim(j, 0.19), b.turbo ? blue : white, 0.68);
          this.vertex(rim(j + 1, 0.19), b.turbo ? blue : white, 0.68);
          this.vertex(tip, b.turbo ? blue : white, 0.09);
          if (b.turbo)
            this.tri(
              rim(j, 0.13),
              rim(j + 1, 0.13),
              nozzle(0, 0, 3.04 + extent * 0.6),
              white,
              0.94,
            );
        }
        if (b.turbo)
          for (let i = 0; i < 12; i++) {
            const t = (clock * (1.8 + rnd()) + rnd()) % 1;
            const x = (rnd() - 0.5) * t,
              y = (rnd() - 0.5) * t - 0.11 * t,
              z = 3.1 + t * 4.2;
            this.tri(
              nozzle(x, y, z),
              nozzle(x + 0.052, y + 0.052, z),
              nozzle(x, y, z + 0.51),
              i % 4 ? blue : orange,
              1 - t,
            );
          }
      }
    }
  }
  finish() {
    this.mesh.geometry.setDrawRange(0, this.count);
    this.vertices.needsUpdate =
      this.colors.needsUpdate =
      this.uv.needsUpdate =
        true;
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
