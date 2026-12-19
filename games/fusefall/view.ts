import * as T from "three";
import { W, H, ROCK, CRATE, VOID, RIGHT, LEFT, UP, STAR, type Player, type Frame } from "./types.ts";
import { FIRE_TICKS, FUSE_TICKS, WARNING_TICKS } from "./engine.ts";
import { Batch, bright, stone, tau } from "./world-mesh.ts";
import { blastMark, bomb, charm, crate, floor, haze, pillar, weathered, flame } from "./world-props.ts";
import { replaySpirit, star } from "./world-rush.ts";
import { garden } from "./world-garden.ts";
import { victory } from "./world-victory.ts";
import { createSpirit, type SpiritPose } from "./spirits.ts";

const colors = [0x10e2f9, 0xff4049, 0xffb21b, 0xad63ff];
const sparkColors = [0xff6431, 0xe8baff, 0x4cffe0, 0x57bfff];
const count = W * H,
  basic = new T.MeshBasicMaterial();
const flat = new T.PlaneGeometry().rotateX(-tau / 4);
const plane = new T.PlaneGeometry().rotateX(-tau / 6);
const inlay = Array.from({ length: count }, (_, i) => {
  const x = i % W,
    z = Math.floor(i / W);
  const tint = new T.Color(i % 2 ? 0xa5d6ae : 0xf2ebc1);
  tint.multiplyScalar(1 + Math.sin(i * 342.51) * 0.063 - 0.12 * ((x - 6) ** 2 / 36 + (z - 5) ** 2 / 25));
  return tint.getHex();
});
function heading(dir: number) {
  return dir === UP ? tau / 2 : dir === LEFT ? -tau / 4 : dir === RIGHT ? tau / 4 : 0;
}

type Burst = {
  x: number;
  z: number;
  time: number;
  kind: "wood" | "pickup" | "fall" | "ko" | "smoke" | "boom" | "star";
  color: number;
  icon?: number;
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
  private hazards = new Batch(this.scene, bomb(0xb31939), this.bombs.material as T.Material, 12, true);
  private stars = new Batch(this.scene, star(), bright, count);
  private replay?: ReturnType<typeof replaySpirit>;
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
  private reach = new Batch(this.scene, flat, blastMark(false), count);
  private urgent = new Batch(this.scene, flat, blastMark(true), count);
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
    this.movingShadows.push(this.bombs, this.hazards, this.tiles);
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
    if (
      !prev ||
      prev.rush !== frame.rush ||
      prev.tick > frame.tick ||
      (prev.winner !== -2 && frame.winner === -2)
    ) {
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
    const add = (x: number, z: number, kind: Burst["kind"], color = 0xffffff, icon?: number) =>
      this.bursts.push({ x, z, time: this.time, kind, color, icon });
    for (let i = 0; i < count; i++) {
      const x = i % W,
        z = Math.floor(i / W);
      if (frame.tiles[i] === VOID && prev.tiles[i] !== VOID) add(x, z, "fall", i % 2 ? 0xade1b6 : 0xf3edbf);
      else if (prev.tiles[i] === CRATE && frame.tiles[i] !== CRATE) add(x, z, "wood");
      else if (prev.items[i] === STAR && !frame.items[i]) add(x, z, "star", 0xffce1e);
      else if (prev.items[i] && !frame.items[i])
        add(x, z, "pickup", sparkColors[prev.items[i] - 1], prev.items[i] - 1);
      if (prev.fire[i] && !frame.fire[i]) add(x, z, "smoke");
    }
    for (const b of frame.bombs) {
      const spirit = this.spirits[b.owner];
      if (spirit && !prev.bombs.some((old) => old.cell === b.cell)) spirit.plant = this.time;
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
    const { eta, direction } = f.forecast;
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
      if (direction[i] && !f.fire[i]) {
        const step = direction[i];
        const yaw = step === W ? 0 : step === -W ? tau / 2 : (Math.sign(step) * tau) / 4;
        const hot = eta[i] <= 24;
        const beat = this.reduced ? 0 : Math.cos((eta[i] * tau) / 10);
        const width = hot ? 0.91 + beat * 0.07 : 0.62;
        (hot ? this.urgent : this.reach).put(
          x,
          kind === CRATE ? 0.7 : 0.015,
          z,
          width,
          1,
          0.95,
          0xffffff,
          yaw,
        );
      }
      if (f.fire[i]) this.fire(f, i, x, z);
      else if (f.items[i] === STAR) this.collectible(x, z, i);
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
      const ownerColor = colors[b.owner] ?? 0xff485e;
      const fuse = eta[b.cell] || b.fuse;
      const r = 1 - fuse / FUSE_TICKS;
      const hot = fuse <= 24 && !!eta[b.cell];
      const age = FUSE_TICKS - b.fuse;
      if (age < 9 && !this.reduced) {
        const radius = 1 + 0.67 * Math.sin(((age / 9) * tau) / 4);
        this.rim.put(x, 0.031, z, radius, 1, radius, ownerColor);
      }
      const pulse = 0.5 + 0.5 * Math.cos((fuse * tau) / (hot ? 10 : 20));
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
      (colors[b.owner] === undefined ? this.hazards : cover ? this.heldBombs : this.bombs).put(
        bx,
        by,
        bz,
        s,
        s,
        s,
      );
      const radius = 1 + 0.14 * cover;
      this.rim.put(x, 0.024, z, 0.92 * radius, 1, 0.92 * radius, hot ? 0xff391a : 0x412938);
      const remaining = Math.ceil((24 * fuse) / FUSE_TICKS);
      for (let j = 0; j < remaining; j++)
        this.fuses.put(x, 0.052, z, radius, 1, radius, hot ? 0xffdf41 : ownerColor, tau * (0.625 + j / 24));
      if (hot) {
        const size = s * (0.6 + pulse * 0.36);
        this.glow.put(bx, by + 0.5 * s, bz + 0.22 * s, size, size, size, 0xff2715);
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

  private collectible(x: number, z: number, cell: number) {
    const phase = this.reduced ? 0 : this.time * 3.7 + cell * 2.4;
    const y = 0.49 + 0.073 * Math.sin(phase);
    this.shade.put(x, 0.01, z, 0.84, 1, 0.61, 0x642321);
    this.glow.put(x, y - 0.08, z - 0.12, 1.58, 1.58, 1, 0xffb519);
    this.stars.put(x, y, z, 1, 1, 1, 0xffffff, 0.41 * Math.sin(phase), -tau / 6, 0.11 * Math.cos(phase));
    for (const side of [-1, 1]) {
      const size = 0.034 + 0.025 * Math.sin(phase * 2) * side;
      const sx = x + 0.32 * side,
        sz = z + 0.27 * side;
      this.sparks.put(sx, y, sz, size * 0.75, size * 2.5, size, 0xfff8af, 0, -tau / 6);
      this.sparks.put(sx, y, sz, size * 2, size * 0.66, size, 0xffffff, 0, -tau / 6);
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
      if (f.rush && i !== 0) {
        s.root.visible = false;
        return;
      }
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
      const yaw = action === "win" || !f.tick ? 0 : heading(p.dir);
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
      if (p.dashing && !this.reduced) {
        const dx = Math.sin(yaw),
          dz = Math.cos(yaw);
        for (let j = -2; j <= 2; j++) {
          const l = 0.72 + 0.14 * Math.cos(j * 3 + t * 26);
          const side = j * 0.156;
          const x = p.x - dx * l + dz * side,
            z = p.z - dz * l - dx * side;
          this.sparks.put(x, 0.31, z, 0.074, 0.061, l, colors[i], yaw);
          this.sparks.put(x, 0.35, z, 0.031, 0.029, l * 0.84, 0xfffce0, yaw);
        }
      }
    });
  }

  private ghost(frame: Frame, dt: number, player?: Player) {
    const live = frame.players[0];
    const alpha =
      frame.rush && frame.winner === -2 && live.alive && player?.alive
        ? T.MathUtils.smoothstep(Math.hypot(player.x - live.x, player.z - live.z), 0.62, 1.45)
        : 0;
    if (!player || !alpha) {
      if (this.replay) this.replay.root.visible = false;
      return;
    }
    const { root, tint, update } = (this.replay ??= replaySpirit(this.scene));
    const yaw = heading(player.dir);
    const angle = yaw - root.rotation.y;
    root.rotation.y +=
      Math.atan2(Math.sin(angle), Math.cos(angle)) * (root.visible ? 1 - Math.exp(-dt * 21) : 1);
    root.visible = true;
    root.position.set(player.x, 0.055, player.z);
    tint.opacity = 0.49 * alpha;
    update({
      time: this.time,
      dt,
      moving: player.moving,
      action: player.dashing ? "dash" : "idle",
      elapsed: 0,
    });
  }

  private effects() {
    this.bursts = this.bursts.filter(({ x, z, kind, color, icon, time }) => {
      const u = (this.time - time) / (kind === "fall" ? 0.84 : kind === "smoke" ? 0.34 : 0.62),
        k = 1 - u;
      if (u >= 1) return false;
      if (kind === "fall") {
        this.tiles.put(x, -u * u * 12, z, k, 1, k, color, 0, u * 2, u * 0.33);
        return true;
      }
      if (kind === "star" && !this.reduced) {
        const rise = 1 - k * k;
        // Scatter a star from each point, staying clear of the upper HUD.
        const s = Math.min(1, k * 2) * 0.34;
        for (let i = 0; i < 5; i++) {
          const a = (i * tau) / 5 + 0.77 * rise;
          const r = 0.39 + 0.74 * rise;
          const sx = x + r * Math.sin(a);
          const sz = z - r * Math.cos(a) * 0.85 + (z === 0 ? 0.44 * rise : 0);
          this.stars.put(sx, 0.64 + u * 0.5, sz, s, s, s, 0xffffff, 0, -tau / 6, a);
        }
        this.glow.put(x, 0.64, z, 2 * k, 2 * k, 1, color);
        this.rim.put(x, 0.06, z, 1.68 * rise, 1, 1.68 * rise, 0xffec68);
      }
      if (icon !== undefined && !this.reduced) {
        const size = Math.min(1, k * 3) * 0.64;
        const y = 1.05 + 1.1 * (1 - k * k);
        this.badges[icon].put(x, y, z - 0.25, size, size, size);
        this.glow.put(x, y, z - 0.32, size * 2.2, size * 2.2, 1, color);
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

  draw(frame: Frame, localSeat: number, dt: number, round = 1, ghost?: Player) {
    this.adapt(dt);
    this.time += dt;
    for (const batch of this.batches) batch.count = 0;
    this.shake *= Math.exp(-12 * dt);
    this.impact.intensity *= Math.exp(-10 * dt);
    this.changes(frame);
    this.celebrationTime =
      frame.winner >= 0 && frame.winner === this.last?.winner ? this.celebrationTime + dt : 0;
    if (!this.reduced) this.camera.position.x = 6 + this.shake * Math.sin(this.time * 87);
    const phase = Math.max(0, (frame.rush || round) - 1) % 3;
    if (!this.renderer.shadowMap.autoUpdate) {
      this.renderer.shadowMap.needsUpdate ||=
        phase !== this.palette || frame.tiles.some((tile, i) => tile !== this.last?.tiles[i]);
    }
    if (phase !== this.palette) this.light(phase);
    this.garden(this.time, phase, this.width / this.height);
    this.board(frame);
    this.players(frame, localSeat, dt);
    this.ghost(frame, dt, ghost);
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
