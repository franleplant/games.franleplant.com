import * as T from "three";
import { sky } from "./sky.ts";
import { architecture } from "./architecture.ts";
import { machines, key } from "./machines.ts";
import { v, release, PI } from "./craft.ts";
import { Voyage, clamp, lerp, travelTime } from "./game.ts";
import type { Prop } from "./world.ts";

export function renderer(canvas: HTMLCanvasElement, game: Voyage) {
  const gl = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
  });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFShadowMap;
  gl.shadowMap.autoUpdate = false;
  gl.autoClear = false;
  const camera = new T.PerspectiveCamera(68, 1, 0.052, 440);
  const scene = new T.Scene(),
    handScene = new T.Scene(),
    handCam = new T.PerspectiveCamera(53, 1, 0.01, 3);
  const hand = key(handScene);
  handScene.add(new T.HemisphereLight(0xfffeed, 0x967764, 2.14));
  const shine = new T.DirectionalLight(0xffe1aa, 2.31);
  shine.position.set(-3, 5, 1);
  handScene.add(shine);
  const sun = new T.DirectionalLight(0xffefba, 2.35),
    hemi = new T.HemisphereLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00026;
  const world = new T.Scene();
  const waves = [0, 1, 2].map(() => {
    const m = new T.Mesh(
      new T.TorusGeometry(1, 0.016, 6, 54),
      new T.MeshBasicMaterial({ color: 0x9efffa, transparent: true, depthWrite: false }),
    );
    scene.add(m);
    return m;
  });
  const trace = new T.Line(
    new T.BufferGeometry().setFromPoints([v(), v()]),
    new T.LineBasicMaterial({ color: 0x9dffff, transparent: true }),
  );
  trace.frustumCulled = false;
  scene.add(sun, hemi, sun.target, world, trace);
  let chapter = -1,
    wind: (t: number, c: T.Camera, menu: boolean) => void,
    land: (t: number) => void,
    things: (t: number, c: T.Camera) => void;
  let speed = 0,
    roll = 0,
    look = 0,
    lift = 0,
    pop = 0,
    eq = false;
  function rebuild() {
    release(world);
    chapter = game.chapter;
    const reach = [26, 41, 37, 41, 55][chapter],
      z = 6 - reach * 0.81;
    sun.target.position.set(0, 0, z);
    sun.position.set(31, 47, z - 25);
    Object.assign(sun.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: 0.1,
      far: 160,
    });
    sun.shadow.camera.updateProjectionMatrix();
    wind = sky(world, game, sun, hemi);
    scene.fog = world.fog;
    land = architecture(world, game);
    things = machines(world, game);
    gl.shadowMap.needsUpdate = true;
  }
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    gl.setPixelRatio(Math.min(1.7, devicePixelRatio, Math.sqrt(2200000 / (w * h))));
    gl.setSize(w, h);
    camera.aspect = handCam.aspect = w / h;
    camera.updateProjectionMatrix();
    handCam.updateProjectionMatrix();
  }
  resize();
  addEventListener("resize", resize);
  const position = v();
  function project(q: Prop) {
    position.set(q.x, q.y, q.z).project(camera);
    return {
      x: (position.x + 1) * 0.5 * innerWidth,
      y: (1 - position.y) * 0.5 * innerHeight,
      front: position.z < 1 && position.z > 0,
    };
  }
  function draw(dt: number, t: number, menu: boolean, sway: number, reduced = false) {
    if (chapter !== game.chapter) rebuild();
    const u = game.pos,
      vel = game.velocity;
    const moving = Math.min(1, Math.hypot(vel.x, vel.z) * 0.14);
    speed = lerp(speed, moving * (game.grounded ? 1 : 0), 1 - Math.exp(-dt * 12));
    roll = lerp(roll, clamp(sway, -1, 1), 1 - Math.exp(-dt * 9));
    look = lerp(look, game.riding ? 1 : 0, 1 - Math.exp(-dt * 7));
    if (eq !== game.equipped) {
      pop = 1;
      eq = game.equipped;
    }
    pop = Math.max(0, pop - dt * 1.48);
    lift = lerp(lift, game.dial || game.decision || game.resonance > 0.14 ? 1 : 0, 1 - Math.exp(-dt * 8));
    const bob = reduced ? 0 : Math.sin(game.gait * 2) * 0.035 * speed + 0.006 * Math.sin(t * 2);
    camera.position.set(u.x, u.y + 1.62 + bob - (reduced ? 0 : game.landing), u.z);
    const fov =
      clamp(67 + Math.max(0, 1 - camera.aspect) * 25, 67, 81) + (reduced ? 0 : speed * 3 + look * 10);
    camera.fov = fov;
    camera.rotation.set(
      game.pitch,
      game.yaw,
      reduced ? 0 : roll * -0.018 + Math.sin(game.gait) * 0.006 * speed,
      "YXZ",
    );
    if (menu) {
      camera.position.set(0, 11 + 0.14 * Math.cos(t * 0.4), 0);
      camera.rotation.set(0.014, -0.09, 0, "YXZ");
    } else if (game.end >= 0) {
      const f = Math.min(game.endingTime, 16),
        e = game.end;
      camera.position.set(-5, 23 + (e === 1 ? -1 : 1) * f * 0.52, -48 - f * 0.62);
      camera.lookAt(3, e === 1 ? 18 : 23, -83);
    } else if (game.transit > 0) {
      const progress = reduced ? 0.5 : 1 - game.transit / travelTime;
      const lift = progress * progress * 18;
      if (chapter === 0) {
        camera.position.set(7 + lift * 1.4, 8 + lift * 0.61, -38 - lift * 0.4);
        camera.lookAt(1, 3, -13);
      } else if (chapter === 1) {
        camera.position.set(-21 - lift * 0.42, 22 - lift, -54);
        camera.lookAt(1, 5, -24);
      } else if (chapter === 2) {
        camera.position.set(-6, 22 - lift, 4 - lift * 0.54);
        camera.lookAt(0, 1, -32);
      } else {
        camera.position.set(13 + lift * 0.4, 5 + lift, -6);
        camera.lookAt(4, 7 + lift * 0.52, -37);
      }
      camera.fov = 59;
    } else if (game.dial?.prop.kind === "prism") {
      const q = game.dial.prop;
      camera.position.set(q.x, q.y + 12, q.z + 0.02);
      camera.rotation.set(-PI / 2, game.dial.target - PI, 0, "YXZ");
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    wind(t, camera, menu);
    land(t);
    things(t, camera);
    waves.forEach((w, i) => {
      const q = game.strike;
      const age = game.resonance > 0 ? 1 - game.resonance : 1 - game.fire;
      w.visible = !!((game.fire > 0 && q) || game.resonance > 0) && age > i * 0.14;
      if (!w.visible) return;
      if (game.resonance > 0) w.position.set(0, 2, -34);
      else w.position.copy(q!);
      w.quaternion.copy(camera.quaternion);
      w.scale.setScalar(0.24 + (age - i * 0.14) * (game.resonance > 0 ? 12 : 2.3));
      w.material.opacity = 1 - age;
    });
    trace.visible = !!game.riding || game.fire > 0;
    if (trace.visible) {
      const end = game.riding
        ? v(game.riding.end.x, game.riding.end.y + 3.7, game.riding.end.z)
        : game.strike
          ? v().copy(game.strike)
          : v(0, 0, -15).applyMatrix4(camera.matrixWorld);
      const start = v(0.21, -0.17, -0.68).applyMatrix4(camera.matrixWorld);
      trace.geometry.setFromPoints([start, end]);
      trace.material.opacity = game.riding ? 1 : game.fire;
    }
    gl.clear();
    gl.render(scene, camera);
    if (game.equipped && !menu && !game.transit && game.end < 0 && lift < 0.95) {
      const sine = Math.sin(game.gait) * speed,
        fire = game.fire ** 2;
      const scale = Math.min(1, camera.aspect * 1.14);
      hand.root.scale.setScalar(scale);
      hand.root.position.set(
        Math.min(0.39, camera.aspect * 0.25) + 0.012 * sine - roll * 0.013,
        -0.285 + bob * 0.33 - pop * 0.46 + fire * 0.041 - lift * 0.53,
        -0.822 + fire * 0.13 + look * 0.083,
      );
      hand.root.rotation.set(
        -0.12 + 0.13 * fire + 0.04 * Math.sin(t * 2) - lift,
        0.32,
        roll * 0.04 - 0.105 + sine * 0.034,
        "YXZ",
      );
      hand.compass.rotation.z = game.yaw;
      hand.l.material.opacity = 0.5 + game.fire;
      gl.clearDepth();
      gl.render(handScene, handCam);
    }
  }
  return { draw, project };
}
