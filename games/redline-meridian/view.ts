import * as T from "three";
import { materials, segment, length } from "./desert.ts";
import { finishLine, item, jackal, outlaw, tanker, wheel } from "./forge.ts";
import {
  approach,
  type Input,
  type Road,
  type Route,
  type Spot,
} from "./road.ts";
import type { Bandit } from "./story.ts";

function shadowMaterial() {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const x = c.getContext("2d")!;
  const fill = x.createRadialGradient(48, 48, 0, 48, 48, 48);
  fill.addColorStop(0, "#070516fa");
  fill.addColorStop(0.51, "#080412cc");
  fill.addColorStop(1, "#00000000");
  x.fillStyle = fill;
  x.fillRect(0, 0, 96, 96);
  return new T.MeshBasicMaterial({
    map: new T.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
  });
}
const temp = new T.Vector3();
const axis = new T.Vector3();
const horizon = new T.Vector3();
const wheelSigns = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
export class View {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(60, 1, 0.14, 1050);
  m = materials();
  body = new T.Mesh(jackal(), this.m.painted);
  rubber = wheel();
  wheels = wheelSigns.map(() => new T.Mesh(this.rubber, this.m.painted));
  truck = new T.Mesh(tanker(), this.m.painted);
  shade = new T.PlaneGeometry(1, 1);
  shadeMaterial = shadowMaterial();
  shadowPool: T.Mesh[] = [];
  shadowN = 0;
  assets = new Map<string, T.BufferGeometry>();
  pool: T.Mesh[] = [];
  count = 0;
  chunks = new Map<number, T.Group>();
  route?: Route;
  yaw = 0;
  lateral = 0;
  height = 0;
  cameraRoll = 0;
  spin = 0;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.scene.add(this.body, this.truck, ...this.wheels, this.m.sky);
    this.resize();
  }
  resize() {
    this.renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        1.55,
        Math.sqrt(2200000 / (innerWidth * innerHeight)),
      ),
    );
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }
  mesh(key: string, make: () => T.BufferGeometry) {
    if (!this.assets.has(key)) this.assets.set(key, make());
    const g = this.assets.get(key)!;
    if (!this.pool[this.count]) {
      const m = new T.Mesh(g, this.m.painted);
      this.scene.add(m);
      this.pool.push(m);
    }
    const mesh = this.pool[this.count++];
    mesh.visible = true;
    mesh.geometry = g;
    return mesh;
  }
  surface(a: Spot, height = 0) {
    return temp.set(
      this.route!.x(a.s) + a.x,
      this.route!.y(a.s) + a.y + height,
      -a.s,
    );
  }
  screen(a: Spot, height = 0) {
    const p = this.surface(a, height).project(this.camera);
    return {
      x: (1 + p.x) * 0.5 * innerWidth,
      y: (1 - p.y) * 0.5 * innerHeight,
      z: p.z,
    };
  }
  carPoint(x: number, y: number, z: number) {
    const p = temp
      .set(x, y, z)
      .applyMatrix4(this.body.matrixWorld)
      .project(this.camera);
    return {
      x: (1 + p.x) * 0.5 * innerWidth,
      y: (1 - p.y) * 0.5 * innerHeight,
    };
  }
  place(mesh: T.Mesh, a: Spot, k = 1, angle = 0, lean = 0) {
    const yaw = -Math.atan(this.route!.slope(a.s));
    const pitch = Math.atan(this.route!.grade(a.s)) * Math.cos(yaw);
    mesh.position.copy(this.surface(a));
    mesh.rotation.set(pitch, yaw + angle, lean, "YXZ");
    mesh.scale.setScalar(k);
  }
  shadow(a: Spot, w: number, d: number) {
    if (!this.shadowPool[this.shadowN]) {
      const shade = new T.Mesh(this.shade, this.shadeMaterial);
      this.scene.add(shade);
      this.shadowPool.push(shade);
    }
    const mesh = this.shadowPool[this.shadowN++];
    mesh.visible = true;
    mesh.position.copy(this.surface(a, 0.062 - a.y));
    mesh.rotation.set(Math.atan(this.route!.grade(a.s)), 0, 0);
    mesh.rotateY(-Math.atan(this.route!.slope(a.s)));
    mesh.rotateX(-Math.PI / 2);
    mesh.scale.set(w, d, 1);
  }
  drop(id: number) {
    const group = this.chunks.get(id)!;
    this.scene.remove(group);
    group.traverse((m) => {
      if (m instanceof T.Mesh) m.geometry.dispose();
    });
    this.chunks.delete(id);
  }
  landscape(r: Road) {
    const route = r.route;
    const id = Math.floor(r.s / length);
    if (route !== this.route) {
      for (const k of this.chunks.keys()) this.drop(k);
      this.route = route;
      this.m.set(route.region);
      this.yaw = Math.atan(route.slope(r.s));
      this.lateral = r.x;
      this.height = r.y;
      this.cameraRoll = 0;
    }
    for (const k of this.chunks.keys())
      if (k < id - 1 || k > id + 6) this.drop(k);
    for (let i = id - 1; i <= id + 6; i++) {
      if (this.chunks.has(i)) continue;
      const group = segment(route, i, this.m);
      this.scene.add(group);
      this.chunks.set(i, group);
    }
  }
  draw(r: Road, i: Input, dt: number, cinema = 0) {
    this.landscape(r);
    const c = this.camera,
      q = r.route;
    this.m.u.clock.value = r.t;
    this.m.u.eye.value.copy(this.surface(r));
    this.count = this.shadowN = 0;
    const yaw = -(r.sliding ? 0.043 : 0.013) * r.vx;
    const lean = r.vx * 0.006 + q.bend(r.s) * 1.23;
    this.place(this.body, r, 1, yaw, lean);
    this.body.rotation.x +=
      r.vy * 0.013 + (i.brake ? -0.047 : r.boosted ? 0.033 : 0);
    this.body.position.y += 0.023 * Math.sin(r.s * 0.54);
    this.spin -= dt * r.speed * 2;
    this.wheels.forEach((m, j) => {
      const [sx, sz] = wheelSigns[j];
      axis.set(sx * 1.107, 0.513, sz * 1.525);
      axis.applyEuler(this.body.rotation);
      m.position.copy(this.body.position).add(axis);
      m.rotation.copy(this.body.rotation);
      if (sz < 0) m.rotateY(-0.197 * i.turn);
      m.rotateX(this.spin);
    });
    this.shadow(r, 5, 8.9);
    if (
      r.s < r.length + 13 &&
      r.s > r.length - 222 &&
      (!r.leg.boss || r.bossDown)
    ) {
      const gate = this.mesh("finish", () => finishLine());
      gate.position.copy(this.surface({ s: r.length, x: 0, y: 0 }));
      gate.rotation.set(0, 0, 0);
      gate.scale.setScalar(1);
    }
    this.truck.visible = r.escort;
    if (r.escort) {
      this.place(this.truck, r.truck);
      this.shadow(r.truck, 7.8, 22);
    }
    for (const p of r.props) {
      if (p.s - r.s > 235 || p.s - r.s < -13) continue;
      const m = this.mesh(p.kind, () => item(p.kind));
      const floats = ["tape", "repair", "nitro", "scrap"].includes(p.kind);
      this.place(
        m,
        { ...p, y: floats ? 0.12 + 0.11 * Math.sin(r.t * 5 + p.s) : 0 },
        1,
        floats ? 0.33 * Math.cos(r.t * 3) : 0,
      );
      if (p.kind === "wall") this.shadow({ ...p, y: 0 }, 7.5, 2.1);
    }
    for (const a of r.actors) {
      const kind: Bandit = a.type;
      const m = this.mesh(kind, () => outlaw(kind));
      const k = !a.boss
        ? 1.03
        : kind === "kite"
          ? 1.25
          : kind === "marshal"
            ? 1.47
            : 1.87;
      this.place(
        m,
        a,
        k,
        0,
        a.hit * 0.61 + Math.sin(a.age * 3.1) * (kind === "kite" ? 0.12 : 0.017),
      );
      this.shadow(a, k * 5.4, k * 8.1);
    }
    for (let j = this.count; j < this.pool.length; j++)
      this.pool[j].visible = false;
    for (let j = this.shadowN; j < this.shadowPool.length; j++)
      this.shadowPool[j].visible = false;
    // Aim a little into the bend. Follow the car softly so a drift has weight.
    const narrow = c.aspect < 0.94;
    const turn = Math.atan(q.slope(r.s + 6));
    this.yaw = approach(this.yaw, turn, dt * 9.6);
    this.lateral = approach(this.lateral, r.x, dt * 9.8);
    this.height = approach(this.height, r.y, dt * 4.2);
    this.cameraRoll = approach(
      this.cameraRoll,
      -r.vx * 0.0025 + q.bend(r.s) * 1.75,
      dt * 6.3,
    );
    const trail = (narrow ? 10.6 : 8.8) + cinema * 1.1;
    const jolt = () => r.shake * (Math.random() - 0.5) * 0.48;
    const side = cinema * 1.42;
    c.position.set(
      q.x(r.s) +
        this.lateral * 0.935 -
        Math.sin(this.yaw - side) * trail +
        jolt(),
      q.y(r.s) +
        (narrow ? 5.15 : 3.91) +
        this.height * 0.61 +
        cinema * 1.85 +
        jolt() -
        q.grade(r.s) * 6,
      -r.s + Math.cos(this.yaw - side) * trail,
    );
    const look = cinema ? Math.max(0, 14 * (1 - cinema * 2)) : 14;
    horizon.set(
      q.x(r.s + look) + r.x * 0.85,
      q.y(r.s + look) + (cinema ? 0.76 : 0.33) + this.height * 0.3,
      -r.s - look,
    );
    c.lookAt(horizon);
    c.rotateZ(this.cameraRoll);
    c.fov = approach(
      c.fov,
      (narrow ? 72 : 56) + (r.boosted ? 9 : 0) - cinema * 11,
      dt * 4,
    );
    c.updateProjectionMatrix();
    this.m.sky.position.copy(c.position);
    this.renderer.render(this.scene, c);
  }
}
