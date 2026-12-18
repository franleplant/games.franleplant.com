import * as T from "three";
import { materials, segment, length } from "./desert.ts";
import { Lens, Sunlight } from "./cinema.ts";
import skyImage from "./vista.jpg";
import tarImage from "./tar.jpg";
import rockImage from "./stones.jpg";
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
type Crash = Spot & {
  kind: Bandit;
  roll: number;
  side: number;
  speed: number;
  vy: number;
  age: number;
};
const vehicleScale = (kind: Bandit) =>
  kind === "kite"
    ? 1.25
    : kind === "marshal"
      ? 1.47
      : kind === "crawler" || kind === "bailiff"
        ? 1.87
        : 1.03;
const wheelSigns = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
function texture(src: string, sky = false) {
  const map = new T.TextureLoader().load(src);
  if (sky) {
    map.wrapS = T.MirroredRepeatWrapping;
    map.colorSpace = T.SRGBColorSpace;
  } else {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
  }
  return map;
}
export class View {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(60, 1, 0.14, 1050);
  light = new Sunlight();
  lens = new Lens();
  m = materials(
    texture(skyImage, true),
    texture(tarImage),
    texture(rockImage),
    this.light.matrix,
    this.light.map,
  );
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
  wrecks: Crash[] = [];
  route?: Route;
  yaw = 0;
  lateral = 0;
  height = 0;
  cameraRoll = 0;
  spin = 0;
  private scale = 1;
  private slowFrames = 0;
  private fastFrames = 0;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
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
      ) * this.scale,
    );
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }
  // React to sustained GPU pressure, leaving the HUD at native resolution.
  adapt(dt: number) {
    this.slowFrames =
      dt > 0.027 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1);
    this.fastFrames = dt < 0.019 ? this.fastFrames + 1 : 0;
    if (this.slowFrames >= 25 && this.scale > 0.65) {
      this.scale = Math.max(0.65, this.scale - 0.18);
    } else if (this.fastFrames >= 300 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.09);
    } else return;
    this.slowFrames = this.fastFrames = 0;
    this.resize();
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
  crash(kind: Bandit, at: Spot, r: Road) {
    this.wrecks.push({
      ...at,
      kind,
      age: 0,
      side: at.x >= r.x ? 1 : -1,
      roll: 0,
      speed: r.speed * 0.78,
      vy: kind === "kite" ? -3 : 9,
    });
  }
  private debris(r: Road, dt: number) {
    for (const part of this.wrecks) {
      part.age += dt;
      part.x += dt * part.side * 8.3;
      part.s += dt * part.speed;
      part.speed *= Math.exp(-0.82 * dt);
      part.vy -= dt * 23;
      part.y += part.vy * dt;
      if (part.y < 0) {
        part.y = 0;
        part.vy = Math.abs(part.vy) * 0.32;
      }
      part.roll += part.side * dt * 5.3;
      const m = this.mesh(part.kind, () => outlaw(part.kind));
      this.place(
        m,
        { ...part, y: part.y + 0.91 * Math.abs(Math.sin(part.roll * 0.5)) },
        vehicleScale(part.kind),
        part.roll * 0.31,
        -part.roll,
      );
      m.rotateX(part.age * 2.4);
      this.shadow(part, 5.6, 7.8);
    }
    this.wrecks = this.wrecks.filter(
      (p) => p.age < 1.6 && p.s > r.s - 6 && Math.abs(p.x) < 15,
    );
  }
  landscape(r: Road) {
    const route = r.route;
    const id = Math.floor(r.s / length);
    if (route !== this.route) {
      this.wrecks = [];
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
  // Camera coordinates are relative to the road, so a bend or grade
  // can't take the camera behind the curb or under the asphalt.
  track(r: Road, shot: number) {
    const c = this.camera;
    const narrow = c.aspect < 0.94;
    const glide = Math.sin(r.t * 0.49);
    const frame = (x: number, y: number, ahead: number) =>
      this.surface({ x, y, s: r.s + ahead });
    switch (shot % 4) {
      case 0:
        c.position.copy(
          frame(-6.8 - glide, 1.87 + glide * 0.54, narrow ? -11 : -6.7),
        );
        c.lookAt(frame(-1.38, narrow ? -0.93 : 0.01, 4.2));
        break;
      case 1:
        c.position.copy(frame(-6.7 + glide, 1.04, narrow ? 9 : 5.2));
        c.lookAt(frame(r.x, narrow ? -0.58 : 0.24, 0));
        c.rotateZ(-0.04);
        break;
      case 2:
        c.position.copy(frame(8.9, 11 + 4 * glide, narrow ? -18 : -11));
        c.lookAt(frame(0, narrow ? -4.4 : -2.5, 2.3));
        break;
      default:
        c.position.copy(frame(-4.2, 2.3 + glide, 18 + 2 * glide));
        c.lookAt(frame(2.4, narrow ? -0.85 : 0.36, 10));
    }
    c.fov = narrow ? 69 : 47;
  }
  draw(r: Road, i: Input, dt: number, cinema = 0, shot?: number) {
    this.landscape(r);
    const tracking = shot !== undefined;
    const c = this.camera,
      q = r.route;
    this.m.u.clock.value = r.t;
    this.m.u.heading.value = r.route.slope(r.s);
    this.m.u.throttle.value = Number(r.boosted);
    this.m.u.pulse.value = Math.min(1, r.pulse * 1.6 + r.deadeye * 3);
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
    this.debris(r, dt);
    if (
      !tracking &&
      r.s < r.length + 13 &&
      r.s > r.length - 222 &&
      (!r.leg.boss || r.bossDown)
    ) {
      const gate = this.mesh("finish", () => finishLine());
      gate.position.copy(this.surface({ s: r.length, x: 0, y: 0 }));
      gate.rotation.set(0, 0, 0);
      gate.scale.setScalar(1);
    }
    this.truck.visible = tracking || r.escort;
    if (this.truck.visible) {
      const truck = tracking
        ? { x: 3.3, y: 0, s: r.s + 9 + Math.sin(r.t * 0.65) * 2 }
        : r.truck;
      this.place(this.truck, truck);
      this.shadow(truck, 7.8, 22);
    }
    for (const p of tracking ? [] : r.props) {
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
      const k = vehicleScale(kind);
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
    if (tracking) this.track(r, shot);
    else this.chase(r, dt, cinema);
    c.updateProjectionMatrix();
    this.m.sky.position.copy(c.position);
    this.light.draw(
      this.renderer,
      this.scene,
      this.m.sky,
      this.m.u.illumination.value,
      this.body.position,
      this.shadowPool,
    );
    this.lens.draw(this.renderer, this.scene, c, r);
  }
  chase(r: Road, dt: number, cinema: number) {
    const c = this.camera,
      q = r.route;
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
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fraction = Math.min(1, r.t / 1.7);
    const intro = reduced ? 0 : 1 - fraction * fraction * (3 - 2 * fraction);
    const focus = reduced ? 0 : Math.min(1, r.focusTime * 4);
    const trail =
      (narrow ? 10.4 : 8.43) +
      cinema * 1.1 -
      intro * (narrow ? 1.2 : 2.77) -
      focus * 0.45;
    const jolt = () => r.shake * (Math.random() - 0.5) * 0.48;
    const side = cinema * 1.42 + intro * 2.68 + focus * 0.127;
    c.position.set(
      q.x(r.s) +
        this.lateral * 0.935 -
        Math.sin(this.yaw - side) * trail +
        jolt(),
      q.y(r.s) +
        (narrow ? 4.52 : 3.48) * (1 - intro) +
        intro * 1.18 +
        this.height * 0.61 +
        cinema * 1.85 +
        jolt() -
        q.grade(r.s) * 6,
      -r.s + Math.cos(this.yaw - side) * trail,
    );
    const look = cinema
      ? Math.max(0, 14 * (1 - cinema * 2))
      : 14 * Math.pow(1 - intro, 5);
    horizon.set(
      q.x(r.s + look) + r.x * 0.85,
      q.y(r.s + look) +
        (cinema ? 0.76 : 0.33 + intro * 0.6) +
        this.height * 0.3,
      -r.s - look,
    );
    c.lookAt(horizon);
    c.rotateZ(this.cameraRoll + intro * 0.054);
    c.fov = approach(
      c.fov,
      (narrow ? 70 : 54) +
        (r.boosted ? 9 : 0) -
        cinema * 11 -
        intro * (narrow ? 0 : 9) -
        focus * 7,
      dt * 4,
    );
  }
}
