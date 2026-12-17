import * as T from "three";
import { buildCourse, marble, star, flag, caddy, vortex } from "./models.ts";
import { paintSky, random, canvas } from "./sky.ts";
import { preview, surface, radius } from "./physics.ts";
import type { Ball, Shot, Course, Hit } from "./physics.ts";

function dispose(root: T.Object3D) {
  root.removeFromParent();
  root.traverse((obj) => {
    if (obj instanceof T.Mesh || obj instanceof T.Sprite) {
      if (obj instanceof T.Mesh) obj.geometry.dispose();
      const mat = obj.material;
      mat.map?.dispose();
      mat.dispose();
    }
  });
}
function halo(color: number) {
  const p = canvas(128, 128);
  const g = p.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "white");
  g.addColorStop(0.35, "#ffffffa0");
  g.addColorStop(1, "#ffffff00");
  p.fillStyle = g;
  p.fillRect(0, 0, 128, 128);
  return new T.Sprite(
    new T.SpriteMaterial({
      color,
      map: new T.CanvasTexture(p.canvas),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
}
function ring(r: number, size: number, color: number) {
  const m = new T.Mesh(
    new T.RingGeometry(r - size, r, 48),
    new T.MeshBasicMaterial({ color, side: T.DoubleSide }),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}
function shadow(size: number) {
  const ctx = canvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, "#08224add");
  g.addColorStop(0.5, "#0b1b4788");
  g.addColorStop(1, "#0b234400");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const mesh = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(ctx.canvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

type Spark = { pos: T.Vector3; vel: T.Vector3; life: number; scale: number };
export class View {
  renderer: T.WebGLRenderer;
  sky: HTMLCanvasElement;
  scene = new T.Scene();
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180);
  course!: Course;
  stage = new T.Group();
  planet = marble(0);
  ballShadow = shadow(1.25);
  prize = star();
  glow = halo(0xffb820);
  starShadow = shadow(1.64);
  pin = flag();
  gates: T.Mesh[] = [];
  robot = caddy();
  rocks: T.Mesh[] = [];
  blink = ring(0.58, 0.065, 0xffffdb);
  dots = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 8),
    new T.MeshBasicMaterial(),
    64,
  );
  tail = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 8),
    new T.MeshBasicMaterial({
      color: 0xffffd5,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
    18,
  );
  trail: T.Vector3[] = [];
  dust = new T.InstancedMesh(
    new T.OctahedronGeometry(),
    new T.MeshBasicMaterial(),
    100,
  );
  sparkles: Spark[] = [];
  target = ring(0.35, 0.084, 0xffffff);
  landing = ring(0.46, 0.065, 0xffdd4b);
  home = false;
  sector = 0;
  w = 0;
  h = 0;
  unit = 1;
  yaw = 0;
  pitch = 1;
  clock = 0;
  flagTime = 0;
  constructor(el: HTMLCanvasElement, background: HTMLCanvasElement) {
    this.sky = background;
    this.renderer = new T.WebGLRenderer({
      canvas: el,
      antialias: true,
      alpha: true,
      powerPreference: "low-power",
    });
    const key = new T.DirectionalLight(0xfff2d7, 2.12);
    key.position.set(5, 10, -1.2);
    const fill = new T.DirectionalLight(0xe3deff, 1.02);
    fill.position.set(-4, 3, 6);
    const ambient = new T.HemisphereLight(0xf1f6ff, 0xc79cff, 1.62);
    this.glow.scale.setScalar(2.8);
    this.scene.add(
      ambient,
      key,
      fill,
      this.planet,
      this.ballShadow,
      this.prize,
      this.starShadow,
      this.glow,
      this.pin,
      this.blink,
      this.robot.group,
      this.dots,
      this.target,
      this.landing,
      this.dust,
      this.tail,
    );
    this.tail.frustumCulled =
      this.dots.frustumCulled =
      this.dust.frustumCulled =
        false;
    this.tail.count = this.dots.count = this.dust.count = 0;
    this.dots.material.depthTest = false;
    this.dots.material.transparent = true;
    this.dots.renderOrder = 5;
    this.planet.renderOrder = 1;
    this.camera.position.z = 45;
    this.scene.add(this.camera);
    const rnd = random(5007);
    for (let i = 0; i < 24; i++) {
      const m = new T.Mesh(
        new T.DodecahedronGeometry(1),
        new T.MeshPhongMaterial({
          color: [0x66519d, 0x65509b, 0x9558a1, 0xe9919d][i % 4],
          flatShading: true,
        }),
      );
      m.rotation.set(rnd() * 5, rnd() * 5, rnd() * 5);
      this.camera.add(m);
      this.rocks.push(m);
    }
    this.camera.add(this.robot.group);
  }
  ballStyle(i: number) {
    dispose(this.planet);
    this.planet = marble(i);
    this.scene.add(this.planet);
    this.planet.renderOrder = 1;
  }
  setHole(c: Course, index: number, home: boolean) {
    this.home = home;
    this.sector = Math.floor(index / 4);
    this.course = c;
    this.sparkles = [];
    this.trail = [];
    dispose(this.stage);
    this.stage = buildCourse(c, this.sector);
    this.scene.add(this.stage);
    const [x, z] = c.hole.cup;
    this.pin.position.set(x, c.goal, z);
    this.gates = (c.hole.portals ?? []).map(([x, z]) => {
      const gate = vortex();
      gate.position.set(x, surface(c.hole, x, z), z);
      this.stage.add(gate);
      return gate;
    });
    this.fit();
  }
  fit() {
    if (!this.course) return;
    const w = (this.w = innerWidth),
      h = (this.h = innerHeight);
    const tall = w < h * 0.95;
    const home = this.home;
    const short = h < 510;
    this.renderer.setPixelRatio(
      Math.min(2, devicePixelRatio, Math.sqrt(2250000 / (w * h))),
    );
    this.renderer.setSize(w, h, false);
    paintSky(this.sky, w, h, this.sector, home);
    const top = home
      ? tall
        ? h * 0.31
        : h * 0.09
      : document.querySelector("#hud")!.getBoundingClientRect().bottom + 8;
    const bottom = home
      ? tall
        ? h * 0.77
        : h * 0.92
      : document.querySelector("#dock")!.getBoundingClientRect().top - 6;
    const left = home && !tall ? w * 0.407 : w * 0.025;
    const right = home && !tall ? w * 0.985 : w * 0.975;
    this.pitch = home ? 0.79 : short ? 0.83 : tall ? 0.98 : 0.91;
    const cp = Math.cos(this.pitch),
      sp = Math.sin(this.pitch);
    let best = 0,
      dx = 0,
      dy = 0;
    for (let i = 0; i <= 30; i++) {
      const a = home
        ? tall
          ? 0.58
          : 0.57
        : tall
          ? -0.26 + i * 0.025
          : 0.34 + i * 0.033;
      const cos = Math.cos(a),
        sin = Math.sin(a);
      let l = Infinity,
        r = -Infinity,
        u = -Infinity,
        d = Infinity;
      const test = (x: number, z: number, y: number, pad: number) => {
        const X = x * cos - z * sin,
          Y = y * cp - (x * sin + z * cos) * sp;
        l = Math.min(l, X - pad);
        r = Math.max(r, X + pad);
        u = Math.max(u, Y + pad);
        d = Math.min(d, Y - pad);
      };
      const { hole, goal, prize } = this.course;
      for (const island of hole.islands)
        for (const p of island.shape) {
          test(...p, island.height + 0.32, 0.22);
          test(...p, island.height - 0.96, 0.2);
        }
      test(...hole.cup, goal + 2.45, 0.33);
      test(...hole.star, prize + 1, 0.71);
      const zoom = Math.min((right - left) / (r - l), (bottom - top) / (u - d));
      const score = zoom * (1 - 0.065 * Math.abs(a - (tall ? 0.19 : 1)));
      if (score > best) {
        best = score;
        this.yaw = a;
        this.unit = zoom;
        dx = (r + l) / 2 - ((right + left) / 2 - w / 2) / zoom;
        dy = (u + d) / 2 + ((bottom + top) / 2 - h / 2) / zoom;
      }
    }
    const cam = this.camera;
    const scale = this.unit;
    const width = w / scale,
      height = h / scale;
    cam.left = -width / 2;
    cam.right = width / 2;
    cam.top = height / 2;
    cam.bottom = -height / 2;
    cam.position
      .set(Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp)
      .multiplyScalar(52);
    cam.lookAt(0, 0, 0);
    cam.translateX(dx);
    cam.translateY(dy);
    cam.updateProjectionMatrix();
    this.pin.rotation.y = this.yaw;
    const rnd = random(75897);
    for (let i = 0; i < this.rocks.length; i++) {
      const rock = this.rocks[i];
      const f = i % 4;
      const size =
        (0.009 + Math.pow(rnd(), 3) * 0.061) * Math.min(width, height);
      rock.scale.set(size, size * (0.55 + 0.3 * rnd()), size * 0.8);
      rock.position.set(
        width *
          (f === 0
            ? -0.49 + rnd() * 0.15
            : f === 1
              ? 0.37 + rnd() * 0.15
              : rnd() - 0.5),
        height *
          (f === 2
            ? -0.47 + rnd() * 0.073
            : f === 3
              ? 0.41 + rnd() * 0.093
              : rnd() - 0.5),
        -78 - rnd() * 8,
      );
    }
  }
  direction(dx: number, dy: number) {
    return Math.atan2(dx, -dy / Math.sin(this.pitch)) - this.yaw;
  }
  guide(b: Ball, shot: Shot, visible: boolean) {
    this.dots.visible = visible;
    this.target.visible = this.landing.visible = false;
    if (!visible) return;
    const { dots, end, landing } = preview(this.course, b, shot);
    const matrix = new T.Matrix4();
    const count = Math.min(dots.length, this.dots.instanceMatrix.count);
    let i = 0;
    const col = new T.Color();
    for (const p of dots.slice(0, count)) {
      const size = Math.max(2.5 / this.unit, i === count - 1 ? 0.123 : 0.083);
      matrix.makeScale(size, size, size).setPosition(p.x, p.y + radius, p.z);
      this.dots.setMatrixAt(i, matrix);
      this.dots.setColorAt(i, col.setHex(shot.chip ? 0xffe737 : 0xffffff));
      i++;
    }
    this.dots.count = count;
    this.dots.instanceMatrix.needsUpdate = true;
    if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
    if (landing) {
      this.landing.position.set(landing.x, landing.y + 0.03, landing.z);
      this.landing.visible = true;
    }
    if (end.status === "ready" || end.status === "sunk") {
      this.target.visible = true;
      this.target.position.set(end.x, end.y + 0.09, end.z);
    }
  }
  effect(hit: Hit, b: Ball) {
    if (hit === "fast") return;
    const n =
      hit === "cup" ? 74 : hit === "rail" ? 5 : hit === "bounce" ? 7 : 19;
    const palette =
      hit === "warp"
        ? [0x64fffe, 0xe791ff]
        : hit === "cup"
          ? [0xffb612, 0xff425e, 0x87ffff, 0xfff5bf]
          : [0xffffd5, 0xffcd27];
    for (let i = 0; i < n && this.sparkles.length < 100; i++) {
      const a = Math.random() * Math.PI * 2,
        v = (1 + Math.random() * 4) * (n > 10 ? 1 : 0.52);
      this.dust.setColorAt(
        this.sparkles.length,
        new T.Color(palette[i % palette.length]),
      );
      this.sparkles.push({
        pos: new T.Vector3(b.x, b.y + 0.39, b.z),
        vel: new T.Vector3(
          Math.cos(a) * v,
          Math.random() * (n > 30 ? 8 : 4.3) + 1,
          Math.sin(a) * v,
        ),
        life: n > 30 ? 1.45 : n > 10 ? 0.67 : 0.34,
        scale: Math.random() * 0.104 + 0.05,
      });
    }
    if (this.dust.instanceColor) this.dust.instanceColor.needsUpdate = true;
  }
  draw(b: Ball, dt: number) {
    const time = (this.clock += dt);
    const { hole, goal, prize } = this.course;
    const { group, face, hand } = this.robot;
    const tall = this.w < this.h * 0.95;
    const f = this.home
      ? tall
        ? 1
        : Math.min(1, (this.w / this.h) * 0.55)
      : 0.57;
    const size = (Math.min(this.w, this.h) * f) / this.unit;
    const x = this.home ? (tall ? 0.145 : 0.896) : 0.903;
    const y = this.home ? (tall ? 0.415 : 0.776) : 0.798;
    group.visible = this.home || (this.h >= 400 && this.w / this.h > 1.55);
    group.position.set(
      (this.w * (x - 0.5)) / this.unit,
      (this.h * (0.5 - y)) / this.unit + Math.sin(time * 2) * size * 0.017,
      -64,
    );
    group.scale.setScalar(size * 0.078);
    group.rotation.set(
      0.075 * Math.sin(time * 2),
      x > 0.5 ? -0.48 : 0.43,
      -0.24 + 0.05 * Math.sin(time * 1.65),
    );
    face.scale.y = Math.cos(time * 2) > 0.992 ? 0.12 : 1;
    hand.rotation.z = 0.64 + 0.4 * Math.sin(time * 4);
    this.rocks.forEach(
      (m, i) => (m.rotation.z += dt * (i % 2 ? 0.11 : -0.096)),
    );
    this.pin.rotation.y = this.yaw + 0.12 * Math.cos(time * 2.4);
    for (const g of this.gates) g.rotation.y -= dt * 2;
    this.prize.visible = this.glow.visible = this.starShadow.visible = !b.token;
    this.prize.position.set(
      hole.star[0],
      prize + 0.95 + Math.sin(time * 3) * 0.11,
      hole.star[1],
    );
    this.prize.rotation.set(
      0,
      this.yaw + Math.sin(time * 2.3) * 0.68,
      0.12 * Math.sin(time * 2),
      "YXZ",
    );
    this.prize.rotateX(-this.pitch * 0.78);
    this.glow.position.copy(this.prize.position);
    this.starShadow.position.set(hole.star[0], prize + 0.018, hole.star[1]);
    const ground = surface(hole, b.x, b.z);
    this.ballShadow.visible =
      isFinite(ground) && b.y >= ground && b.status !== "sunk";
    this.ballShadow.position.set(
      b.x,
      (isFinite(ground) ? ground : 0) + 0.026,
      b.z + 0.046,
    );
    this.ballShadow.scale.setScalar(
      1 + Math.max(0, b.y - (isFinite(ground) ? ground : 0)) * 0.18,
    );
    this.blink.visible = b.status === "ready";
    this.blink.scale.setScalar(1.1 + 0.165 * Math.sin(time * 4));
    this.blink.position.set(b.x, b.y + 0.033, b.z);
    const m = this.planet;
    if (b.status === "rolling") {
      m.rotateOnWorldAxis(
        new T.Vector3(b.vz, 0, -b.vx).normalize(),
        (Math.hypot(b.vx, b.vz) * dt) / radius,
      );
    }
    this.flagTime = b.status === "sunk" ? this.flagTime + dt : 0;
    const t = Math.min(1, this.flagTime * 3);
    m.position.set(
      b.x + (hole.cup[0] - b.x) * t,
      b.y + radius - (b.y - goal + radius) * t,
      b.z + (hole.cup[1] - b.z) * t,
    );
    m.scale.setScalar((1 - t) * (this.home ? 1.35 : 1));
    const matrix = new T.Matrix4();
    const prev = this.trail[0];
    if (b.status === "rolling" && Math.hypot(b.vx, b.vz) > 2) {
      // Skip the discontinuity between the entrance and exit of a portal.
      if (prev && prev.distanceTo(m.position) > 1.6) this.trail.length = 0;
      if (!prev || prev.distanceTo(m.position) > 0.105)
        this.trail.unshift(m.position.clone());
      this.trail.length = Math.min(this.trail.length, 18);
    } else this.trail.length = 0;
    let count = 0;
    for (const p of this.trail) {
      const s = 0.185 * (1 - p.distanceTo(m.position) / 1.8);
      if (s > 0.015)
        this.tail.setMatrixAt(
          count++,
          matrix.makeScale(s, s, s).setPosition(p),
        );
    }
    this.tail.count = count;
    this.tail.instanceMatrix.needsUpdate = true;
    let live = false;
    this.sparkles.forEach(({ pos, vel, scale }, i) => {
      const life = (this.sparkles[i].life -= dt);
      if (life > 0) live = true;
      vel.y -= 12 * dt;
      pos.addScaledVector(vel, dt);
      const s = scale * Math.min(1, Math.max(0, life * 3.6));
      this.dust.setMatrixAt(
        i,
        matrix.makeScale(s, s * 1.6, s).setPosition(pos),
      );
    });
    if (!live) this.sparkles = [];
    this.dust.count = this.sparkles.length;
    this.dust.instanceMatrix.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}
