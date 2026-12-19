import * as T from "three";
import { W, H, ROCK, CRATE, VOID, RIGHT, LEFT, UP, type Frame } from "./types.ts";
import { FIRE_TICKS, FUSE_TICKS, WARNING_TICKS } from "./engine.ts";
import { Batch, seed, stone, tau } from "./world-mesh.ts";
import { bomb, charm, crate, floor, haze, pillar, weathered, flame } from "./world-props.ts";
import { garden } from "./world-garden.ts";
import { victory } from "./world-victory.ts";
import { createSpirit, type SpiritPose } from "./spirits.ts";

const colors = [0x10e2f9, 0xff4049, 0xffb21b, 0xad63ff];
const sparkColors = [0xff6431, 0xe8baff, 0x4cffe0, 0x57bfff];
const count = W * H,
  basic = new T.MeshBasicMaterial();
const flat = new T.PlaneGeometry().rotateX(-tau / 4);
const plane = new T.PlaneGeometry().rotateX(-tau / 6);
const rand = seed(32018);
const inlay = Array.from({ length: count }, (_, i) => {
  const x = i % W,
    z = Math.floor(i / W);
  const tint = new T.Color(i % 2 ? 0xa5d6ae : 0xf2ebc1);
  tint.multiplyScalar(1 + Math.sin(i * 342.51) * 0.063 - 0.12 * ((x - 6) ** 2 / 36 + (z - 5) ** 2 / 25));
  return tint.getHex();
});
type Burst = {
  x: number;
  z: number;
  time: number;
  kind: "wood" | "pickup" | "fall" | "ko" | "smoke" | "boom";
  color: number;
};

export class View {
  private scene = new T.Scene();
  private celebrate = victory(this.scene);
  private celebrationTime = 0;
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 65);
  private renderer: T.WebGLRenderer;
  private garden: ReturnType<typeof garden>;
  private sky = new T.HemisphereLight();
  private sun = new T.DirectionalLight();
  private fill = new T.DirectionalLight();
  private palette = -1;
  private tiles = new Batch(this.scene, ...weathered(floor()), count * 2, true);
  private crates = new Batch(this.scene, ...weathered(crate(), true), count, true);
  private pillars = new Batch(this.scene, pillar(), stone, count, true);
  private contact = new Batch(this.scene, flat, haze(true), count);
  private shade = new Batch(this.scene, flat, haze(), count);
  private bombs = new Batch(
    this.scene,
    bomb(),
    new T.MeshPhongMaterial({ vertexColors: true, specular: 0xb0eaff, shininess: 17 }),
    16,
    true,
  );
  private heldBombs = new Batch(this.scene, this.bombs.geometry, this.bombs.material as T.Material, 12);
  private fuses = new Batch(
    this.scene,
    new T.RingGeometry(0.346, 0.429, 3, 1, 0, tau / 24).rotateX(-tau / 4),
    basic,
    12 * 24,
  );
  private badges = [1, 2, 3, 4].map((i) => new Batch(this.scene, plane, charm(i), count));
  private danger = new Batch(
    this.scene,
    flat,
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.65, depthWrite: false }),
    160,
  );
  private rim = new Batch(this.scene, new T.RingGeometry(0.42, 0.48, 48).rotateX(-tau / 4), basic, 64);
  private glow = new Batch(this.scene, plane, haze(), count * 3);
  private flames = new Batch(this.scene, ...flame(), count * 7);
  private sparks = new Batch(this.scene, new T.OctahedronGeometry(), basic, 620);
  private chips = new Batch(this.scene, new T.BoxGeometry(), new T.MeshLambertMaterial(), 260);
  private smoke = new Batch(
    this.scene,
    new T.IcosahedronGeometry(1),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.38, depthWrite: false }),
    128,
  );
  private shields = new Batch(
    this.scene,
    new T.SphereGeometry(0.595, 24, 16),
    new T.MeshPhongMaterial({
      color: 0x32d9ff,
      transparent: true,
      opacity: 0.21,
      specular: 0xffffff,
      shininess: 8,
      depthWrite: false,
    }),
    4,
  );
  private bubbleEdge = new Batch(
    this.scene,
    new T.RingGeometry(0.568, 0.592, 48).rotateX(-tau / 6),
    basic,
    4,
  );
  private spirits = colors.map((_, i) => ({
    ...createSpirit(i),
    state: "idle" as SpiritPose["action"],
    start: 0,
    plant: -1,
  }));
  private batches: Batch[] = [];
  private time = 0;
  private last?: Frame;
  private bursts: Burst[] = [];
  private width = 1;
  private height = 1;
  private mobile = matchMedia("(pointer:coarse)").matches;
  private movingShadows: T.Object3D[] = [];
  private qualityStep = 0;
  private sampleTime = 0;
  private sampleFrames = 0;
  private fastSamples = 0;
  private shake = 0;
  private reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private impact = new T.PointLight(0xff7621, 0, 4);

  constructor(canvas: HTMLCanvasElement) {
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    }));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    Object.assign(this.contact.material, { opacity: 0.65 });
    Object.assign(this.shade.material, { opacity: 0.85 });
    Object.assign(this.glow.material, { blending: T.AdditiveBlending });
    this.batches = this.scene.children.filter((mesh): mesh is Batch => mesh instanceof Batch);
    this.garden = garden(this.scene);
    this.camera.position.set(6, 21.65, 17.5);
    this.camera.lookAt(6, 0, 5);
    const sun = this.sun;
    sun.target.position.set(6, 0, 5);
    sun.position.set(-1, 12, 1);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(this.mobile ? 1024 : 1536);
    this.movingShadows.push(this.bombs, this.tiles);
    this.spirits.forEach((s) =>
      s.root.traverse((o) => {
        if (o.castShadow) this.movingShadows.push(o);
      }),
    );
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 29 });
    sun.shadow.normalBias = 0.018;
    sun.shadow.bias = -0.00034;
    const fill = this.fill;
    fill.position.set(6, 2, 7);
    this.scene.add(this.sky, sun, sun.target, fill, this.impact);
    this.spirits.forEach((s) => this.scene.add(s.root));
  }

  private quality() {
    // Keep projected HUD positions in CSS pixels at every resolution. Give
    // touch devices more pixels per tile for small pickup icons and fuses.
    const pixels = (this.mobile ? [2300000, 1350000, 840000] : [2300000, 1100000, 580000])[this.qualityStep];
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(pixels / (this.width * this.height)));
    this.renderer.setDrawingBufferSize(this.width, this.height, dpr);
    // Reuse sunlight shadows until the terrain changes. Characters and
    // bombs still have individual contact shadows in cached mode.
    const dynamic = !this.mobile && this.qualityStep === 0;
    this.renderer.shadowMap.autoUpdate = dynamic;
    this.renderer.shadowMap.needsUpdate = true;
    for (const object of this.movingShadows) object.castShadow = dynamic;
  }

  private adapt(dt: number) {
    if (dt <= 0 || document.hidden) return;
    this.sampleFrames++;
    this.sampleTime += dt;
    if (this.sampleTime < 2.5) return;
    const fps = this.sampleFrames / this.sampleTime;
    this.sampleTime = this.sampleFrames = 0;
    this.fastSamples = fps > 52 ? this.fastSamples + 1 : 0;
    let next = this.qualityStep;
    if (fps < 37) next = Math.min(2, next + (fps < 22 ? 2 : 1));
    else if (this.fastSamples >= 2) next = Math.max(0, next - 1);
    if (next !== this.qualityStep) {
      this.fastSamples = 0;
      this.qualityStep = next;
      this.quality();
    }
  }

  resize(width: number, height: number, topInset: number, bottomInset: number) {
    this.width = width;
    this.height = height;
    this.quality();
    const zoom = Math.min(width / 13.75, Math.max(height * 0.38, height - topInset - bottomInset) / 10.52);
    const y = (topInset - bottomInset) / 2 / zoom + 0.17;
    Object.assign(this.camera, {
      left: (-width / zoom) * 0.5,
      right: (width / zoom) * 0.5,
      top: (height / zoom) * 0.5 + y,
      bottom: (-height / zoom) * 0.5 + y,
    });
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  project(x: number, z: number, y = 0) {
    const p = new T.Vector3(x, y, z).project(this.camera);
    return { x: (1 + p.x) * this.width * 0.5, y: (1 - p.y) * this.height * 0.5 };
  }

  private changes(frame: Frame) {
    const prev = this.last;
    if (!prev || prev.tick > frame.tick || (prev.winner !== -2 && frame.winner === -2)) {
      this.bursts.length = 0;
      this.impact.intensity = this.shake = 0;
      this.spirits.forEach((s) => {
        s.plant = -1;
        s.start = this.time;
        s.state = "idle";
      });
      return;
    }
    if (prev.tick === frame.tick) return;
    const add = (x: number, z: number, kind: Burst["kind"], color = 0xffffff) =>
      this.bursts.push({ x, z, time: this.time, kind, color });
    for (let i = 0; i < count; i++) {
      const x = i % W,
        z = Math.floor(i / W);
      if (frame.tiles[i] === VOID && prev.tiles[i] !== VOID) add(x, z, "fall", i % 2 ? 0xade1b6 : 0xf3edbf);
      else if (prev.tiles[i] === CRATE && frame.tiles[i] !== CRATE) add(x, z, "wood");
      else if (prev.items[i] && !frame.items[i]) add(x, z, "pickup", sparkColors[prev.items[i] - 1]);
      if (prev.fire[i] && !frame.fire[i]) add(x, z, "smoke");
    }
    for (const b of frame.bombs) {
      if (!prev.bombs.some((old) => old.cell === b.cell)) this.spirits[b.owner].plant = this.time;
    }
    for (const b of prev.bombs) {
      if (!frame.fire[b.cell]) continue;
      const x = b.cell % W,
        z = Math.floor(b.cell / W);
      add(x, z, "boom");
      this.shake = Math.min(0.095, this.shake + 0.044);
      this.impact.position.set(x, 1.2, z);
      this.impact.intensity = 17;
    }
    frame.players.forEach((p, i) => {
      if (!p.alive && prev.players[i].alive) add(p.x, p.z, "ko", colors[i]);
    });
  }

  private board(f: Frame) {
    const t = this.time;
    for (let i = 0; i < count; i++) {
      const x = i % W,
        z = Math.floor(i / W),
        kind = f.tiles[i];
      if (kind === VOID) continue;
      const warning = f.warning[i];
      const color = warning ? (Math.sin(t * 13) > 0.3 ? 0xff6345 : 0xff9260) : inlay[i];
      const variation = Math.sin(i * 342.51);
      this.tiles.put(x, 0, z, 1, 1, 1, color, (Math.floor(i * 4.57) * tau) / 4);
      if (warning) {
        const s = 0.96 * (1 - warning / WARNING_TICKS);
        for (const d of [-1, 1]) this.danger.put(x, 0.013, z, 0.14, 1, s, 0xa41830, (d * tau) / 8);
      }
      if (kind === ROCK || kind === CRATE) {
        const fixed = kind === ROCK;
        const yaw = fixed ? (Math.floor(i * 3.245) * tau) / 2 : variation * 0.032;
        (fixed ? this.pillars : this.crates).put(
          x,
          0,
          z,
          1,
          1,
          1,
          warning ? 0xff916a : variation > 0.44 ? 0xffeed9 : variation < -0.46 ? 0xf2f5ff : 0xffffff,
          yaw,
        );
        this.contact.put(x, 0.004, z + 0.03, 2, 1, 2, 0x132b36);
      }
      if (this.celebrationTime > 0.6) continue;
      if (f.fire[i]) this.fire(f, i, x, z);
      else if (f.items[i]) {
        const index = f.items[i] - 1;
        const y = 0.4 + 0.112 * Math.sin(t * 4.6 + i);
        this.shade.put(x, 0.01, z, 0.8, 1, 0.6, 0x1e3b46);
        this.glow.put(x, y, z - 0.14, 1.39, 1.39, 1, sparkColors[index]);
        this.badges[index].put(x, y, z, 0.727, 0.727, 0.727, 0xffffff, 0, 0, Math.sin(t * 3 + i) * 0.089);
        for (let j = 0; j < 3; j++) {
          const a = t * 2.7 + (j * tau) / 3;
          this.sparks.put(
            x + 0.37 * Math.cos(a),
            y + 0.12 * Math.sin(a * 3),
            z + 0.37 * Math.sin(a),
            0.045,
            0.096,
            0.045,
            0xfffce6,
          );
        }
      }
    }
    if (this.celebrationTime > 0.6) return;
    for (const b of f.bombs) {
      const x = b.cell % W,
        z = Math.floor(b.cell / W);
      const r = 1 - b.fuse / FUSE_TICKS;
      const pulse = 0.5 + 0.5 * Math.sin(t * (r > 0.72 ? 31 : 14));
      // Project a covered bomb toward the camera so its silhouette and fuse
      // stay visible at the spirit's feet. The clock stays on the actual cell.
      let cover = 0;
      for (const p of f.players)
        if (p.alive)
          cover = Math.max(cover, 1 - T.MathUtils.smoothstep(Math.hypot(p.x - x, p.z - z), 0.22, 0.77));
      const s = (0.97 + 0.175 * pulse * r) * (1 - 0.35 * cover);
      const bx = x + 0.12 * cover,
        by = 1.02 * cover,
        bz = z + 0.88 * cover;
      this.shade.put(x, 0.018, z, 1.19, 1, 1, 0x312132);
      (cover ? this.heldBombs : this.bombs).put(bx, by, bz, s, s, s);
      const radius = 1 + 0.14 * cover;
      this.rim.put(x, 0.024, z, 0.92 * radius, 1, 0.92 * radius, r > 0.72 ? 0xff391a : 0x412938);
      const remaining = Math.ceil((24 * b.fuse) / FUSE_TICKS);
      for (let j = 0; j < remaining; j++)
        this.fuses.put(
          x,
          0.052,
          z,
          radius,
          1,
          radius,
          r > 0.72 ? 0xffdf41 : colors[b.owner],
          tau * (0.625 + j / 24),
        );
      if (r > 0.68) {
        const size = s * (0.6 + pulse * 0.36);
        this.glow.put(bx, by + 0.5 * s, bz + 0.22 * s, size, size, size, 0xff2715);
        for (const d of [1, -1, W, -W])
          for (let j = 1; j <= b.range; j++) {
            const k = b.cell + d * j;
            if (
              k < 0 ||
              k >= count ||
              (Math.abs(d) === 1 && Math.floor(k / W) !== z) ||
              f.tiles[k] === ROCK ||
              f.tiles[k] === VOID
            )
              break;
            if (f.tiles[k] === CRATE) break;
            this.danger.put(
              k % W,
              0.019,
              Math.floor(k / W),
              0.13 + 0.11 * pulse,
              1,
              0.76,
              0xff5429,
              Math.abs(d) === 1 ? tau / 4 : 0,
            );
          }
      }
      const fx = bx + s * 0.365,
        fy = by + s,
        fz = bz - 0.08 * s;
      this.glow.put(fx, fy, fz, 0.81 * s, 0.81 * s, 0.81 * s, 0xff7c19);
      this.sparks.put(fx, fy, fz, 0.09, 0.15, 0.09, 0xfff4af);
      for (let j = 0; j < 10; j++) {
        const l = (t * 5 + j * 0.171) % 1;
        this.sparks.put(
          fx + 0.24 * l * Math.cos(j * 27),
          fy + l * Math.sin(j * 4) * 0.19,
          fz + 0.24 * l * Math.sin(j * 27),
          0.026 * (1 - l),
          0.042 * (1 - l),
          0.026,
          j % 2 ? 0xffb421 : 0xff7514,
          0,
          t,
          j,
        );
      }
    }
  }

  private fire(f: Frame, i: number, x: number, z: number) {
    const p = f.fire[i] / FIRE_TICKS,
      t = this.time;
    const gust = Math.sin(33 * t + i * 8.31);
    const s = 0.63 + 0.39 * p + 0.064 * gust;
    const height = s * (0.88 + 0.21 * gust);
    for (const alongX of [true, false]) {
      if (alongX ? x === W - 1 || !f.fire[i + 1] : !f.fire[i + W]) continue;
      const cx = x + (alongX ? 0.5 : 0),
        cz = z + (alongX ? 0 : 0.5);
      for (let k = 0; k < 2; k++)
        this.flames.put(
          cx,
          0.24 + k * 0.143,
          cz,
          0.82,
          0.32 - k * 0.04,
          s * (0.46 - k * 0.19),
          k ? 0xffd22b : 0xff3810,
          alongX ? 0 : tau / 4,
        );
    }
    this.flames.put(x, 0.273, z, s * 0.52, 0.5 * height, s * 0.52, 0xff530c, t + i);
    this.flames.put(x + 0.058 * gust, 0.46, z, s * 0.398, height * 0.49, s * 0.39, 0xffa305, t * 4 + i);
    this.flames.put(
      x - 0.06 * gust,
      0.546,
      z + 0.038,
      s * 0.26,
      height * 0.48,
      s * 0.238,
      0xfff483,
      -t * 3 + i,
    );
    this.glow.put(x, 0.81, z + 0.13, 2.22 * s, 2.22 * s, 1, 0xff931b);
    for (let j = 0; j < 4; j++) {
      const a = j * 15.4 + i,
        h = (t * 3 + j * 0.25 + i * 0.12) % 1;
      this.sparks.put(
        x + 0.34 * Math.cos(a),
        0.48 + h * 0.87,
        z + 0.34 * Math.sin(a),
        0.12 * (1 - h),
        0.3 * (1 - h),
        0.12 * (1 - h),
        j % 2 ? 0xff6711 : 0xffdf43,
        0,
        h,
        0.14 * Math.sin(j * 16 + t * 6),
      );
    }
  }

  private players(f: Frame, local: number, dt: number) {
    const t = this.time;
    f.players.forEach((p, i) => {
      const s = this.spirits[i];
      const action = !p.alive
        ? "ko"
        : f.winner === i
          ? "win"
          : p.dashing
            ? "dash"
            : t - s.plant < 0.28
              ? "plant"
              : "idle";
      if (action !== s.state) {
        s.state = action;
        s.start = t;
      }
      const elapsed = this.reduced && action === "win" ? 0 : t - s.start;
      s.root.visible = p.alive || elapsed < 0.65;
      if (!s.root.visible) return;
      const yaw =
        action === "win" || !f.tick
          ? 0
          : p.dir === UP
            ? tau / 2
            : p.dir === LEFT
              ? -tau / 4
              : p.dir === RIGHT
                ? tau / 4
                : 0;
      const angle = yaw - s.root.rotation.y;
      s.root.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 21));
      s.root.position.set(p.x, 0.035, p.z);
      s.update({ time: t, dt, moving: p.moving, action, elapsed });
      if (!p.alive) return;
      if (this.celebrationTime > 0.6) return;
      this.shade.put(p.x, 0.026, p.z, 1.08, 1, 0.83, 0x281933);
      if (i === local) {
        this.rim.put(p.x, 0.036, p.z, 1.1, 1, 1.1, 0x134361);
        this.rim.put(p.x, 0.04, p.z, 1.025, 1, 1.025, 0xffffff);
        this.rim.put(p.x, 0.044, p.z, 0.938, 1, 0.938, colors[i]);
      }
      if (p.shield || p.invulnerable || p.dashing) {
        this.shields.put(p.x, 0.493, p.z);
        this.bubbleEdge.put(p.x, 0.493, p.z, 1, 1, 1, p.shield ? 0xa3fcff : colors[i]);
      }
      if (p.dashing) {
        for (let j = 0; j < 8; j++) {
          const a = rand();
          this.sparks.put(
            p.x - Math.sin(yaw) * a + (rand() - 0.5) * 0.63,
            0.23 + rand() * 0.32,
            p.z - Math.cos(yaw) * a + (rand() - 0.5) * 0.54,
            0.043,
            0.043,
            0.48,
            colors[i],
            yaw,
          );
        }
      }
    });
  }

  private effects() {
    this.bursts = this.bursts.filter(({ x, z, kind, color, time }) => {
      const u = (this.time - time) / (kind === "fall" ? 0.84 : kind === "smoke" ? 0.34 : 0.62),
        k = 1 - u;
      if (u >= 1) return false;
      if (kind === "fall") {
        this.tiles.put(x, -u * u * 12, z, k, 1, k, color, 0, u * 2, u * 0.33);
        return true;
      }
      if (kind === "boom") {
        this.rim.put(x, 0.23, z, 4 * u, 1, 4 * u, 0xffdf73);
        this.glow.put(x, 0.833, z, 4 * k, 4 * k, 1, 0xffac28);
      }
      const n = kind === "smoke" ? 4 : kind === "wood" ? 10 : 16;
      for (let j = 0; j < n; j++) {
        const a = j * 2.395 + x + z,
          d = (0.47 + 0.41 * Math.sin(7.2 * j)) * (0.18 + u);
        const cx = x + Math.cos(a) * d,
          cz = z + Math.sin(a) * d;
        if (kind === "smoke") {
          this.smoke.put(cx, 0.29 + u * 0.43, cz, k * 0.333, k * 0.28, k * 0.34, j % 2 ? 0x9f7877 : 0xffd69a);
        } else if (kind === "wood") {
          this.chips.put(
            cx,
            0.41 + u * (4.2 + Math.sin(j)) - 5.4 * u * u,
            cz,
            k * 0.102,
            k * 0.068,
            k * 0.35,
            j % 2 ? 0xfb9837 : 0xac4211,
            a,
            u * 9,
            u * 11,
          );
        } else {
          const s = k * 0.079;
          this.sparks.put(
            cx,
            0.25 + u * (1.1 + Math.cos(j) * 0.39),
            cz,
            s,
            s * 2.5,
            s,
            j % 3 ? color : 0xffe169,
            a,
            u * 2,
            j,
          );
        }
      }
      return true;
    });
  }

  private light(phase: number) {
    const { sky, sun, fill } = this;
    sky.color.setHex([0xf6ffff, 0xffd6e0, 0x9cb7ff][phase]);
    sky.groundColor.setHex([0xffb6bb, 0xf9a496, 0xeb85eb][phase]);
    sky.intensity = [1.48, 1.45, 1.94][phase];
    sun.color.setHex([0xffefce, 0xffb34d, 0x9caaff][phase]);
    sun.intensity = [2.22, 3.26, 1.46][phase];
    sun.position.set(phase === 1 ? 17 : -1, phase === 1 ? 10 : 12, 1);
    fill.color.setHex([0xa8ddff, 0x859dff, 0x7bfffd][phase]);
    fill.intensity = [0.69, 0.94, 0.97][phase];
    this.palette = phase;
  }

  draw(frame: Frame, localSeat: number, dt: number, round = 1) {
    this.adapt(dt);
    this.time += dt;
    for (const batch of this.batches) batch.count = 0;
    this.shake *= Math.exp(-12 * dt);
    this.impact.intensity *= Math.exp(-10 * dt);
    this.changes(frame);
    this.celebrationTime =
      frame.winner >= 0 && frame.winner === this.last?.winner ? this.celebrationTime + dt : 0;
    if (!this.reduced) this.camera.position.x = 6 + this.shake * Math.sin(this.time * 87);
    const phase = Math.max(0, round - 1) % 3;
    if (!this.renderer.shadowMap.autoUpdate) {
      this.renderer.shadowMap.needsUpdate ||=
        phase !== this.palette || frame.tiles.some((tile, i) => tile !== this.last?.tiles[i]);
    }
    if (phase !== this.palette) this.light(phase);
    this.garden(this.time, phase, this.width / this.height);
    this.board(frame);
    this.players(frame, localSeat, dt);
    this.effects();
    const winner = this.spirits[frame.winner]?.root;
    const camera = this.celebrate(
      this.camera,
      winner,
      this.celebrationTime,
      this.reduced,
      frame.winner === 2,
    );
    this.renderer.render(this.scene, camera);
    this.last = frame;
  }
}
