import * as T from "three";
import {
  Garden,
  rank,
  nextPrice,
  dist,
  type Effect,
  type Point,
  type Plant,
  bugs,
  boss,
  sunThief,
} from "./garden.ts";
import { paintShot, paintStatus, bloom } from "./effects.ts";
import { island, bed, flower, enemy, themes, accent, type Sails } from "./models.ts";

const pi = Math.PI;
const sizes = [0.9, 0.78, 1.16, 1.57, 1.02, 1.07, 1.82, 1.38];
function dispose(root: T.Object3D) {
  root.traverse((m) => {
    if (m instanceof T.Mesh) m.geometry.dispose();
  });
  root.removeFromParent();
}
type PlantView = ReturnType<typeof flower> & { key: number; recoil: number; angle: number };
type BugView = ReturnType<typeof enemy> & { halo: T.Mesh };
type Fx = { age: number; duration: number; event: Effect };

export class View {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 145);
  private sky = new T.HemisphereLight(0xfffdf5, 0xffd9eb, 1.6);
  private sun = new T.DirectionalLight(0xfff5db, 2.1);
  private world?: ReturnType<typeof island>;
  private pads: ReturnType<typeof bed>[] = [];
  private plants: (PlantView | null)[] = [];
  private bugs = new Map<number, BugView>();
  private pool: BugView[][] = bugs.map(() => []);
  private halo = new T.RingGeometry(0.45, 0.57, 18);
  private frost = new T.MeshBasicMaterial({ color: 0xabffff, side: T.DoubleSide });
  private glow = new T.Mesh(
    new T.RingGeometry(0.93, 1.028, 48),
    new T.MeshBasicMaterial({ color: 0xfff684, side: T.DoubleSide }),
  );
  private range = new T.Mesh(
    new T.RingGeometry(0.985, 1, 90),
    new T.MeshBasicMaterial({
      color: 0xfff9da,
      transparent: true,
      opacity: 0.87,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  private field = new T.Mesh(
    new T.CircleGeometry(1, 90),
    new T.MeshBasicMaterial({
      color: 0xfffbaa,
      transparent: true,
      opacity: 0.16,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  private sea = new T.Mesh(new T.PlaneGeometry(180, 180), new T.MeshBasicMaterial());
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private area: HTMLElement;
  private effects: Fx[] = [];
  private time = 0;
  private width = 1;
  private height = 1;
  private portrait = false;
  private dpr = 1;
  private low = false;
  private stage = -1;
  private sails: Sails = "plain";
  private scratch = new T.Vector3();
  scale = 1;
  yaw = 0;
  pitch = 0;
  demo = true;
  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, area: HTMLElement) {
    this.area = area;
    this.canvas = overlay;
    this.ctx = overlay.getContext("2d")!;
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.sun.position.set(-7, 15, 6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536);
    Object.assign(this.sun.shadow.camera, {
      left: -13,
      right: 13,
      bottom: -13,
      top: 13,
      near: 1,
      far: 42,
    });
    this.sun.shadow.bias = -0.00055;
    this.sun.shadow.normalBias = 0.022;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sky);
    for (const part of [this.sea, this.field, this.glow, this.range]) {
      part.rotation.x = -pi / 2;
      this.scene.add(part);
    }
    this.sea.position.y = -1.9;
  }
  load(g: Garden, demo: boolean, sails: Sails) {
    this.clearFX();
    this.demo = demo;
    if (g.state.stage !== this.stage || sails !== this.sails) {
      this.sails = sails;
      if (this.world) dispose(this.world.group);
      this.stage = g.state.stage;
      this.world = island(g.map, g.trail, this.stage, sails);
      this.scene.add(this.world.group);
      this.renderer.shadowMap.needsUpdate = true;
      this.pads.forEach((p) => dispose(p.group));
      this.pads = g.map.plots.map(([x, z]) => {
        const b = bed();
        b.group.position.set(x, 0, z);
        this.scene.add(b.group);
        return b;
      });
    }
    const theme = themes[this.stage];
    const night = g.state.night;
    this.sea.material.color.setHex(night ? 0x242452 : theme.sea);
    this.sky.color.setHex(night ? 0x9bb4ff : 0xfffdf5);
    this.sky.groundColor.setHex(night ? 0xc696ff : 0xffd9eb);
    this.sun.color.setHex(night ? 0xb2dfff : theme.light);
    this.sun.intensity = night ? 1.37 : 2.1;
    this.plants.forEach((p) => {
      if (p) dispose(p.group);
    });
    this.plants = g.map.plots.map(() => null);
    this.resize(true);
  }
  clearFX() {
    this.effects = [];
    for (const v of this.bugs.values()) {
      v.group.visible = false;
      this.pool[v.group.userData.kind as number].push(v);
    }
    this.bugs.clear();
  }
  reset() {
    this.pitch = this.portrait ? 1.01 : this.demo ? 0.75 : 0.91;
    this.yaw = this.portrait ? -pi / 2 : this.demo ? -0.29 : -0.085;
    this.fit();
  }
  reduce() {
    if (this.low || this.dpr <= 1) return;
    this.low = true;
    this.resize();
  }
  resize(force = false) {
    const w = (this.width = window.innerWidth),
      h = (this.height = window.innerHeight);
    this.dpr = Math.min(this.low ? 1 : 2, window.devicePixelRatio, Math.sqrt(2400000 / (w * h)));
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const frame = this.area.getBoundingClientRect();
    const portrait = frame.width < frame.height * 0.94;
    const change = this.portrait !== portrait;
    this.portrait = portrait;
    if (this.world && (change || force)) {
      this.world.cave.rotation.y = portrait ? -1.37 : -0.18;
      this.world.windmill.rotation.y = portrait ? -1.47 : -0.24;
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (change || force) this.reset();
    else this.fit();
  }
  rotate(dx: number, dy: number) {
    this.yaw += dx;
    this.pitch = T.MathUtils.clamp(this.pitch + dy, 0.62, 1.29);
    this.fit();
  }
  private fit() {
    const { width: w, height: h, yaw: a, pitch: b, camera: c } = this;
    const sa = Math.sin(a),
      ca = Math.cos(a);
    const frame = this.area.getBoundingClientRect();
    const x = frame.x + frame.width * 0.5,
      y = frame.y + frame.height * 0.5;
    const sx = Math.abs(sa),
      cx = Math.abs(ca);
    const size = (u: number, v: number) => ((16.75 * u) ** 2.5 + (12.2 * v) ** 2.5) ** 0.4;
    this.scale = Math.min(
      frame.width / (size(cx, sx) + 0.55),
      frame.height / (size(sx, cx) * Math.sin(b) + 2.76 * Math.cos(b) + 0.45),
    );
    if (this.demo) this.scale *= 1.025;
    const r = this.scale;
    c.left = -x / r;
    c.right = (w - x) / r;
    c.top = y / r;
    c.bottom = (y - h) / r;
    c.position.set(sa * 35 * Math.cos(b), 0.87 + 35 * Math.sin(b), ca * 35 * Math.cos(b));
    c.lookAt(0, 0.87, 0);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }
  project([x, z]: Point, y: number): Point {
    const p = this.scratch.set(x, y, z).project(this.camera);
    return [(p.x + 1) * this.width * 0.5, (1 - p.y) * this.height * 0.5];
  }
  center(i: number) {
    const v = this.pads[i].group.position;
    return this.project([v.x, v.z], this.plants[i] ? 0.91 : 0.4);
  }
  hit(x: number, y: number) {
    let best = -1,
      minimum = Math.max(23, this.scale * 1.08);
    this.pads.forEach(({ group }, i) => {
      for (const h of this.plants[i] ? [0.39, 0.96, 1.51] : [0.4]) {
        const d = dist(this.project([group.position.x, group.position.z], h), [x, y]);
        if (d < minimum) {
          best = i;
          minimum = d;
        }
      }
    });
    return best;
  }
  effect(event: Effect) {
    if (event.type === "shot") {
      const p = this.plants[event.plot];
      if (p) {
        p.recoil = 1;
        p.angle = Math.atan2(
          event.target[0] - p.group.position.x,
          event.target[1] - p.group.position.z,
        );
      }
    }
    this.effects.push({
      age: 0,
      duration:
        event.type === "shot"
          ? event.kind === 2
            ? 0.55
            : 0.46
          : event.type === "gust"
            ? 0.63
            : 0.76,
      event,
    });
  }
  private sync(g: Garden, dt: number, selected: number, preview: Plant | null) {
    const { time: t, yaw: a } = this;
    this.world!.mill.rotation.z = t * 0.87 + 1.05;
    this.glow.visible = selected !== -1;
    const active = preview ?? g.state.beds[selected];
    this.field.visible = this.range.visible = !!active;
    if (selected !== -1) {
      const [x, z] = g.map.plots[selected];
      this.glow.position.set(x, 0.169, z);
      this.glow.scale.setScalar(1.047 + 0.041 * Math.sin(t * 6));
      if (active) {
        for (const obj of [this.field, this.range]) {
          obj.position.set(x, 0.108, z);
          obj.scale.setScalar(g.range(active, selected));
        }
        this.field.material.color.setHex(accent[active.kind]);
      }
    }
    const starter =
      !this.demo &&
      g.phase === "plan" &&
      g.state.wave === 1 &&
      g.state.beds.filter(Boolean).length === 1 &&
      g.state.cash >= 50;
    g.state.beds.forEach((plant, i) => {
      const { mark } = this.pads[i];
      mark.visible = !plant;
      mark.position.y = 0.054 * Math.sin(t * 3 + i);
      mark.rotation.y = a;
      const hint =
        starter &&
        !plant &&
        g.state.beds.some((other, j) => other && dist(g.map.plots[i], g.map.plots[j]) <= 4);
      mark.scale.setScalar(hint ? 1.23 + 0.17 * Math.sin(t * 5) : 1);
      mark.position.y += hint ? 0.14 + 0.105 * Math.sin(t * 5) : 0;
      let p = this.plants[i];
      const key = plant
        ? plant.kind * 3 +
          plant.tier +
          (plant.crown ? 9 : 0) +
          (plant.powerRank ? 18 : 0) +
          (plant.speedRank ? 36 : 0)
        : -1;
      if (p && p.key !== key) {
        dispose(p.group);
        p = this.plants[i] = null;
      }
      if (!plant) return;
      if (!p) {
        p = this.plants[i] = { ...flower(plant), key, recoil: 0, angle: a };
        p.group.position.copy(this.pads[i].group.position);
        this.scene.add(p.group);
      }
      p.recoil = Math.max(0, p.recoil - dt * 2.1);
      const angle = p.recoil > 0 ? p.angle : a + Math.sin(i + t * 1.7) * 0.29;
      const rot = p.face.rotation;
      if (!p.group.userData.oriented) {
        rot.y = a;
        p.group.userData.oriented = true;
      }
      rot.y += Math.atan2(Math.sin(angle - rot.y), Math.cos(angle - rot.y)) * Math.min(1, dt * 16);
      rot.x = -this.pitch * 0.67 + 0.19 * p.recoil;
      rot.z = Math.sin(i * 4 + t * 2) * 0.115;
      p.face.position.y = 1.48 + Math.sin(i + t * 3) * 0.064;
      p.face.scale.setScalar((plant.tier ? 1.13 : 1) - 0.118 * p.recoil ** 7);
    });
    const activeIds = new Set(g.enemies.map((b) => b.id));
    for (const [id, v] of this.bugs) {
      if (activeIds.has(id)) continue;
      this.bugs.delete(id);
      v.group.visible = false;
      this.pool[v.group.userData.kind as number].push(v);
    }
    for (const b of g.enemies) {
      let v = this.bugs.get(b.id);
      if (!v) {
        v = this.pool[b.kind].pop();
        if (!v) {
          v = { ...enemy(b.kind), halo: new T.Mesh(this.halo, this.frost) };
          v.halo.rotation.x = -pi / 2;
          v.halo.position.y = 0.115;
          v.group.add(v.halo);
          v.group.userData.kind = b.kind;
          this.scene.add(v.group);
        }
        this.bugs.set(b.id, v);
      }
      v.group.visible = true;
      v.halo.visible = b.cold > 0;
      const [x, z] = b.pos,
        [X, Z] = g.trail.point(b.distance + 0.13);
      v.group.position.set(x, 0.03, z);
      v.group.rotation.y = Math.atan2(X - x, Z - z);
      v.group.scale.setScalar(sizes[b.kind]);
      const recoil = (b.flash / 0.16) ** 2;
      v.body.scale.set(1 + 0.12 * recoil, 1 - 0.17 * recoil, 1 + 0.08 * recoil);
      v.body.rotation.z = 0.108 * Math.sin(b.distance * 11) + recoil * 0.17;
      v.body.position.y = 0.045 * Math.abs(Math.sin(b.distance * 7));
    }
  }
  draw(g: Garden, dt: number, selected: number, preview: Plant | null) {
    this.time += dt;
    this.sync(g, dt, selected, preview);
    this.renderer.render(this.scene, this.camera);
    const c = this.ctx,
      u = this.scale;
    c.clearRect(0, 0, this.width, this.height);
    c.lineCap = "round";
    if (g.state.night || this.stage >= 3) {
      const dots = [
        "",
        "",
        "",
        "#ffe6fa",
        "#fff492",
        "#fffaff",
        "#fffbd1",
        "#ffb55a",
        "#b8fff5",
        "#ffe25a",
        "#fff4da",
        "#9cfff7",
      ];
      const now = this.time;
      c.fillStyle = g.state.night ? "#ffee89" : dots[this.stage];
      const drifting = this.stage === 3 || this.stage === 5 || this.stage === 11;
      for (let i = 0; i < (g.state.night ? 46 : 28); i++) {
        const t = now * 0.36 + i * 5.77;
        const [x, y] = this.project(
          [
            Math.sin(i * 73) * 8.3 + Math.cos(t) * 0.43,
            Math.sin(i * 23.3) * 6.1 + Math.sin(t) * 0.46,
          ],
          g.state.night
            ? 1 + 0.65 * Math.sin(2 * t)
            : 0.2 + ((((i * 0.39 + (drifting ? -1 : 1) * now * 0.19) % 1) + 1) % 1) * 3.3,
        );
        const r = Math.max(1.1, u * 0.04) * (1 + Math.sin(4 * t) * 0.32);
        c.globalAlpha = 0.7 + 0.25 * Math.sin(t * 3);
        c.beginPath();
        c.ellipse(x, y, r * (this.stage === 3 ? 1.9 : 1), r, t, 0, 2 * pi);
        c.fill();
        if (g.state.night || this.stage >= 7) {
          c.globalAlpha = 0.18;
          c.beginPath();
          c.arc(x, y, r * 3, 0, pi * 2);
          c.fill();
        }
      }
      c.globalAlpha = 1;
    }
    const line = (from: Point, to: Point, width: number, color: string) => {
      c.beginPath();
      c.moveTo(...from);
      c.lineTo(...to);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    };
    if (selected >= 0) {
      const plant = preview ?? g.state.beds[selected];
      const coord = g.map.plots[selected];
      if (plant)
        g.state.beds.forEach((other, i) => {
          if (i !== selected && other && g.pair(selected, i, plant.kind)) {
            c.setLineDash([u * 0.07, u * 0.14]);
            line(
              this.project(coord, 0.55),
              this.project(g.map.plots[i], 0.55),
              Math.max(2, u * 0.057),
              "#fff579",
            );
            c.setLineDash([]);
          }
        });
    }
    if (g.bloomTime > 0) {
      g.state.beds.forEach((p, i) => {
        if (!p) return;
        const [x, y] = this.project(g.map.plots[i], 0.2);
        c.strokeStyle = "#ffea78";
        c.lineWidth = Math.max(1.8, 0.072 * u);
        for (let side = 0; side < 2; side++) {
          const a = this.time * 4 + i + side * pi;
          c.beginPath();
          c.ellipse(x, y, u * 0.95, u * 0.95 * Math.sin(this.pitch), 0, a, a + 2.3);
          c.stroke();
        }
      });
    }
    for (const b of g.enemies) {
      if (b.ice || b.burn || b.frozen)
        paintStatus(
          c,
          this.project(b.pos, 0.53 * sizes[b.kind]),
          u * sizes[b.kind],
          this.time,
          !!b.ice,
          !!b.frozen,
          !!b.burn,
        );
      if (b.kind === 5 && (b.pulse ?? 0) > 2.9) {
        const hot = b.pulse! >= 3.6;
        const [x, y] = this.project(b.pos, 0.1);
        c.beginPath();
        c.ellipse(x, y, u * 0.89, u * 0.89 * Math.sin(this.pitch), 0, 0, 2 * pi);
        c.lineWidth = hot ? 3 : 2;
        c.strokeStyle = hot ? "#fff0a3" : "#ff7635";
        c.stroke();
        if (hot)
          line(
            [x, y],
            this.project(g.trail.point(Math.max(0, b.distance - 1.1)), 0.17),
            Math.max(2, 0.09 * u),
            "#ff972b",
          );
      }
      if (b.kind === sunThief) {
        const sprinting = b.hp <= b.max / 2;
        const [x, y] = this.project(b.pos, 0.13);
        c.strokeStyle = sprinting ? "#ff9b23" : "#fff393";
        c.lineWidth = Math.max(2, u * 0.06);
        for (let k = 0; k < 3; k++) {
          const a = this.time * (sprinting ? 9 : 3) + (k * 2 * pi) / 3;
          c.beginPath();
          c.ellipse(x, y, u, u * Math.sin(this.pitch), 0, a, a + 1.48);
          c.stroke();
        }
        if (sprinting)
          line(
            [x, y],
            this.project(g.trail.point(Math.max(0, b.distance - 1.9)), 0.18),
            Math.max(2, 0.11 * u),
            "#ffe461",
          );
      }
      if (b.hp === b.max && !boss(b.kind)) continue;
      const [x, y] = this.project(b.pos, 1.16 * sizes[b.kind]);
      const w = Math.max(15, u * sizes[b.kind] * 0.78);
      const h = Math.max(3, u * 0.078);
      line([x - w / 2, y], [x + w / 2, y], h + 3, "#34203d");
      line(
        [x - w / 2, y],
        [x + w * (b.hp / b.max - 0.5), y],
        h,
        b.cold ? "#88faff" : b.hp < b.max * 0.25 ? "#ff665d" : "#b4ef52",
      );
    }
    const project = (pos: Point, h: number) => this.project(pos, h);
    if (!this.demo && g.endless && (g.phase === "plan" || preview)) {
      c.save();
      const font = Math.max(11, Math.min(16, u * 0.32));
      c.font = font + 'px "Changa One", sans-serif';
      c.textAlign = "center";
      c.textBaseline = "middle";
      g.state.beds.forEach((p, i) => {
        if (!p?.crown) return;
        const canBuy = g.state.cash >= nextPrice(p);
        const level = rank(p);
        if (!level && !canBuy) return;
        const [x, y] = project(g.map.plots[i], 0.16);
        const text = level ? "+" + level : "";
        const width = c.measureText(text).width + (canBuy ? font : 0) + font * 0.8;
        c.beginPath();
        c.roundRect(x - width / 2, y - font * 0.72, width, font * 1.44, font);
        c.fillStyle = "#153730";
        c.fill();
        c.strokeStyle = canBuy ? "#ffda50" : "#83c6b3";
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = "#fff2bc";
        c.fillText(text, x - (canBuy ? font * 0.48 : 0), y + 1);
        if (canBuy) {
          const a = x + width / 2 - font * 0.9;
          line([a - font * 0.29, y], [a, y - font * 0.32], 2, "#ffe755");
          line([a + font * 0.29, y], [a, y - font * 0.32], 2, "#ffe755");
          line([a, y - font * 0.29], [a, y + font * 0.3], 2, "#ffe755");
        }
      });
      c.restore();
    }
    const labels: Point[] = [];
    for (const fx of this.effects) {
      const e = fx.event,
        f = fx.age / fx.duration;
      fx.age += dt;
      c.globalAlpha = Math.min(1, 2 * (1 - f));
      if (e.type === "shot") {
        paintShot(c, e, project(g.map.plots[e.plot], 1.54), project, u, Math.sin(this.pitch), f);
        const shatter = e.shatters.length > 0;
        const big = e.burst || e.hits > 1 || shatter || (e.kind === 2 && e.tier === 2);
        if (this.demo || f < 0.28 || (!big && e.kind !== 2) || labels.length >= 4) continue;
        const [x, y] = project(e.target, 1.28);
        const size = Math.max(14, Math.min(26, u * 0.38));
        const tx = x + u * 0.53,
          ty = y - Math.max(u, 26) * f * 0.88;
        if (labels.some(([X, Y]) => Math.abs(tx - X) < size * 3 && Math.abs(ty - Y) < size * 1.3))
          continue;
        labels.push([tx, ty]);
        const label = (shatter ? "❄ " : "") + Math.round(e.damage) + (e.burst ? "!" : "");
        c.font = size + "px 'Changa One'";
        c.textAlign = "center";
        c.lineWidth = 3.5;
        c.strokeStyle = "#2a1931";
        c.fillStyle = shatter || e.kind === 1 ? "#aaffff" : e.kind === 2 ? "#ffb594" : "#fff8ba";
        c.strokeText(label, tx, ty);
        c.fillText(label, tx, ty);
      } else if (e.type === "bloom") {
        bloom(
          c,
          project(g.map.plots[e.plot], 1.32),
          e.links.map((i) => project(g.map.plots[i], 1.32)),
          u,
          f,
          e.kind,
        );
      } else if ("targets" in e) {
        const color = e.type === "heal" ? "#afff90" : e.type === "hatch" ? "#ffa3ef" : "#ffe79d";
        const pos = project(e.point, 0.73);
        c.strokeStyle = c.fillStyle = color;
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(
          ...pos,
          (0.36 + 1.9 * f) * u,
          (0.36 + 1.9 * f) * u * Math.sin(this.pitch),
          0,
          0,
          2 * pi,
        );
        c.stroke();
        for (const target of e.targets) {
          const p = project(target, 0.83 + f * 0.6);
          line(pos, p, 2.4, color);
          const r = Math.max(4, u * 0.135);
          line([p[0] - r, p[1]], [p[0] + r, p[1]], 3, color);
          line([p[0], p[1] - r], [p[0], p[1] + r], 3, color);
        }
      } else if (e.type === "gust") {
        for (let n = 0; n < 13; n++) {
          const [x, y] = this.project(
            g.trail.point(Math.max(0, g.trail.length * (n / 12) - f * 4)),
            1,
          );
          c.beginPath();
          c.arc(x, y, u * f * 1.74, -f * 10, -f * 10 + 4);
          c.strokeStyle = "#e9fffd";
          c.lineWidth = 3;
          c.stroke();
        }
      } else {
        const [x, y] = this.project(e.point, 0.77);
        const positive = e.type === "pop";
        const color = positive ? "#ffed5c" : "#ff7b76";
        c.fillStyle = color;
        for (let i = 0; i < 7; i++) {
          const a = i * tau7;
          c.beginPath();
          c.arc(
            x + Math.sin(a) * u * f,
            y + Math.cos(a) * u * f - u * 0.46 * f,
            0.098 * u * (1 - f),
            0,
            pi * 2,
          );
          c.fill();
        }
        c.textAlign = "center";
        c.font = Math.max(16, Math.min(27, u * 0.384)) + "px 'Changa One'";
        c.strokeStyle = "#432535";
        c.lineWidth = 3;
        const text = (positive ? "+" : "−") + e.count;
        c.strokeText(text, x, y - u * (f + 0.25));
        c.fillText(text, x, y - u * (f + 0.25));
      }
    }
    c.globalAlpha = 1;
    this.effects = this.effects.filter((f) => f.age < f.duration);
  }
}
const tau7 = (2 * Math.PI) / 7;
