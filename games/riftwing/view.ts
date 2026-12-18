import * as T from "three";
import { F } from "./sim.ts";
import { carrier, fighter } from "./models.ts";
import { coast, horizon } from "./world.ts";
import { fireball, flakTrails, glow, shockwave, sparks, streaks, swarm } from "./effects.ts";
import { afterburner, Wake } from "./exhaust.ts";
import image from "./sky.jpg";
import { Encounters } from "./encounters.ts";
import { driveLength, passage, targets, type Sortie } from "./campaign.ts";

export class View {
  steady = false;
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(50, 1, 0.18, 620);
  texture = new T.TextureLoader().load(image);
  sky = horizon(this.texture);
  cliffs = coast(this.texture);
  jet = fighter(this.texture);
  engines = [glow(0x18ceff, 2.28), glow(0x18ceff, 2.28)];
  plumes = [afterburner(0.91), afterburner(-0.91)];
  wake = new Wake();
  fire = fireball();
  pressure = shockwave();
  ripple = shockwave();
  flak = flakTrails();
  flash = glow(0xffac55, 2, 10);
  tint = new T.Color();
  up = new T.Vector3(0, 1, 0);
  muzzle = new T.Vector3();
  direction = new T.Vector3();
  tracer = new T.Object3D();
  streak = streaks();
  ships = [1, 2, 3].map((i) => carrier(this.texture, i));
  encounters = new Encounters(this.texture);
  second = new T.Vector3();
  shotPoint = new T.Vector3();
  secondary = glow(0x7fffff, 3);
  wraith = false;
  drones?: ReturnType<typeof swarm>;
  selected?: Int32Array;
  count = 0;
  core = glow(0xff3311, 9);
  burst = sparks();
  shield = new T.Mesh(
    new T.SphereGeometry(4.6, 26, 14),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { fade: { value: 0 } },
      vertexShader: `varying float rim;void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      rim=pow(1.-clamp(dot(normalMatrix*normal,normalize(-p.xyz)),0.,1.),2.5);
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `uniform float fade;varying float rim;void main(){
      gl_FragColor=vec4(.06,.81,1.,fade*(.06+rim));
    }`,
    }),
  );
  bolts = Array.from({ length: 32 }, () => glow(0xff2a0c, 4.4));
  beam = new T.InstancedMesh(
    new T.CylinderGeometry(0.036, 0.064, 1, 6),
    new T.MeshBasicMaterial({ color: 0xafffff }),
    8,
  );
  aim = new T.Vector3();
  target = new T.Vector3();
  portrait = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.scene.add(
      this.sky,
      this.streak,
      ...this.cliffs,
      this.jet,
      ...this.ships,
      this.core,
      ...this.bolts,
      this.beam,
      this.burst,
      this.wake.mesh,
      this.fire,
      this.pressure,
      this.ripple,
      this.flak.mesh,
      this.flash,
      this.shield,
      this.encounters.group,
      this.secondary,
    );
    this.beam.frustumCulled = false;
    this.engines.forEach((engine, i) => {
      const x = i ? -0.91 : 0.91;
      engine.position.set(x, 0, 3.03);
      const line = glow(0x79dbff, 0.31, 17);
      line.position.set(x, 0, 3.05);
      line.material.opacity = 0.5;
      this.jet.add(engine, line, this.plumes[i]);
    });
    for (const bolt of this.bolts) {
      const center = glow(0xffde72, 1.74);
      bolt.add(center);
      center.scale.divideScalar(4.4);
    }
    this.resize(1);
  }
  resize(scale: number) {
    this.camera.aspect = innerWidth / innerHeight;
    this.portrait = this.camera.aspect < 0.94;
    const ratio =
      Math.min(devicePixelRatio, 2, Math.sqrt(2600000 / (innerWidth * innerHeight))) * scale;
    this.renderer.setSize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio), false);
  }
  render(f: Int32Array, count: number, menu: boolean, time: number, mission?: Sortie) {
    const { jet, scene, camera, sky, portrait } = this;
    const tick = f[F.tick],
      stage = f[F.stage] || 1;
    const playTime = tick / 60;
    const t = menu ? time : playTime;
    const drive = mission?.overdrive ?? 0;
    const boost = Math.min(1, drive / 26, (driveLength - drive) / 11);
    const turn = menu ? 0 : Math.min(1, Math.hypot(f[F.vx], f[F.vy]) / 32);
    const roll = mission?.roll ? Math.sin((Math.PI * mission.roll) / 28) : 0;
    const hit = Math.max(0, Math.min(1, (f[F.shield] - 75) / 15));
    const blast = f[F.transition] ? Math.max(0, (f[F.transition] - 82) / 30) : 0;
    const pulse = Math.max(0, (f[F.pulse] - 50) / 22);
    const kick = this.steady ? 0 : hit * 0.22 + blast * 0.25;
    const travel = menu ? 80 + Math.sin(t * 0.073) * 12 : 80 + t * 52;
    sky.material.uniforms.travel.value = travel;
    sky.material.uniforms.sector.value = menu ? 1 : stage;
    this.cliffs[0].position.z = ((travel - 30) % 640) + 30;
    this.cliffs[1].position.z = this.cliffs[0].position.z - 640;
    this.streak.material.uniforms.travel.value = travel;
    this.streak.visible = !menu && !this.steady;
    this.streak.material.uniforms.energy.value = boost + roll;

    const x = f[F.x] / 100,
      y = f[F.y] / 100;
    const aspect = camera.aspect;
    if (menu) {
      camera.fov = 40;
      camera.position.set(0, 0, 15);
      camera.rotation.set(0.098, 0, 0);
      const width = 2 * Math.tan(Math.PI / 9) * 15 * aspect;
      jet.scale.setScalar(Math.min(1.44, (portrait ? 0.096 : 0.052) * width));
      jet.position.set(
        portrait ? width * 0.07 : width * 0.198,
        portrait ? 3.6 : 0.47 + Math.sin(t * 0.94) * 0.095,
        0,
      );
      jet.rotation.set(
        0.29 + Math.sin(t * 0.52) * 0.032,
        -0.71 + Math.sin(t * 0.31) * 0.07,
        -0.22 + Math.cos(t * 0.36) * 0.062,
        "YXZ",
      );
    } else {
      camera.fov = (portrait ? 68 : 51) + (this.steady ? 0 : boost * 4 + roll * 3 + pulse * 3);
      camera.position.set(
        x * (portrait ? 0.81 : 0.59) + kick * Math.sin(tick * 2.1),
        y * 0.59 + (portrait ? 5.9 : 3.42) + kick * Math.cos(tick * 1.7),
        portrait ? 20 : 15,
      );
      camera.rotation.set(-0.053, 0, this.steady ? 0 : -f[F.vx] * 0.00135);
      jet.position.set(x, y, 0);
      jet.scale.setScalar(portrait ? 0.64 : 0.73);
      jet.rotation.set(f[F.vy] * 0.008, -f[F.vx] * 0.0055, -f[F.vx] * 0.016);
      if (mission?.roll) {
        const bank = mission.roll / 28;
        jet.rotation.z += mission.direction * bank * bank * (3 - 2 * bank) * Math.PI * 2;
      }
      if (this.selected !== f || count !== this.count) {
        if (this.drones) {
          scene.remove(this.drones.points);
          this.drones.points.geometry.dispose();
          this.drones.points.material.dispose();
        }
        this.drones = swarm(f, count);
        this.selected = f;
        this.count = count;
        scene.add(this.drones.points);
      }
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.material.uniforms.zoom.value =
      Math.min(0.94 / (2 * aspect), menu ? 0.342 : 0.483) / Math.tan((camera.fov * Math.PI) / 360);
    jet.material.uniforms.wraith.value = menu ? this.wraith : !!mission?.wraith;
    jet.material.uniforms.drive.value = !!drive;
    this.tint.set(
      drive ? 0xffb526 : mission?.wraith || (menu && this.wraith) ? 0xd572ff : 0x31caff,
    );
    this.engines.forEach((e, i) => {
      e.material.opacity = 0.73 + Math.sin(t * 43) * 0.07;
      e.material.color.copy(this.tint);
      const flame = this.plumes[i];
      flame.material.uniforms.time.value = t + i;
      flame.material.uniforms.tint.value.copy(this.tint);
      flame.scale.y =
        (menu ? 2.9 : 4.7) + turn * 1.5 + boost * 2 + roll * 1.9 + Math.sin(37 * t) * 0.22;
      flame.position.z = 2.94 + flame.scale.y * 0.5;
    });
    this.wake.mesh.visible = !menu;
    if (!menu) {
      jet.updateMatrixWorld();
      this.wake.update(jet, tick, this.tint, boost, Math.max(turn, roll));
    } else this.wake.last = -1;
    if (this.drones) {
      this.drones.points.visible = !menu;
      this.drones.points.material.uniforms.scale.value = this.renderer.domElement.height * 0.67;
      this.drones.buffer.needsUpdate = true;
    }
    const bx = (mission?.body.x ?? f[F.coreX]) / 100,
      by = (mission?.body.y ?? f[F.coreY]) / 100;
    const boss = !menu && (!mission || mission.phase === "boss" || mission.phase === "clear");
    const delay = Math.max(0, 1 - f[F.age] / 60);
    const z = -36 - delay * delay * 58;
    for (const [i, ship] of this.ships.entries()) {
      ship.visible = boss && stage === i + 1 && (mission ? mission.phase === "boss" : f[F.hp] > 0);
      if (ship.visible) {
        ship.position.set(bx, by, z);
        ship.rotation.z = Math.cos(t * 1.33) * 0.094;
      }
    }
    const explosion = f[F.transition] > 0;
    const progress = explosion ? 1 - f[F.transition] / 112 : 0;
    this.encounters.update(f, mission, z);
    this.core.visible = boss;
    this.core.position.set(bx, by, z + 1.82);
    this.core.material.color.set(
      explosion
        ? 0xff9e42
        : mission?.wing.some(Boolean)
          ? 0x514bc2
          : f[F.locked]
            ? 0x5bffff
            : 0xff4914,
    );
    this.core.scale.setScalar(explosion ? 47 * (1 - progress) ** 3 : 9 + Math.sin(t * 20) * 1.44);
    this.burst.visible = !menu && (explosion || !!mission?.blast);
    this.burst.position.copy(this.core.position);
    this.burst.material.uniforms.progress.value = progress;
    this.burst.scale.setScalar(1);
    if (mission?.blast && !explosion) {
      this.burst.position.set(mission.burst.x / 100, mission.burst.y / 100, -33);
      this.burst.material.uniforms.progress.value = 1 - mission.blast / 36;
      this.burst.scale.setScalar(0.38);
    }
    const size = this.burst.scale.x,
      burn = this.burst.material.uniforms.progress.value;
    this.fire.visible = this.burst.visible && burn < 0.88;
    this.pressure.visible = this.burst.visible && burn < 0.6;
    this.flash.visible = this.burst.visible && burn < 0.32;
    if (this.burst.visible) {
      this.fire.position.copy(this.burst.position);
      this.fire.scale.setScalar(size * 13);
      this.fire.material.uniforms.progress.value = burn;
      this.fire.material.uniforms.size.value = this.renderer.domElement.height * size * 0.26;
      this.flash.position.copy(this.burst.position);
      this.flash.scale.set(120 * size, 5 * size, 1);
      this.flash.material.opacity = Math.max(0, 1 - burn * 3.15);
      this.pressure.position.copy(this.burst.position);
      this.pressure.scale.setScalar(size * (4 + Math.sqrt(burn) * 53));
      this.pressure.material.uniforms.progress.value = burn / 0.6;
      this.pressure.material.uniforms.tint.value.set(0xff8041);
    }
    this.ripple.visible = !menu && pulse > 0;
    if (this.ripple.visible) {
      this.ripple.position.copy(jet.position);
      this.ripple.position.z -= 1;
      this.ripple.scale.setScalar(3 + (1 - pulse) * 22);
      this.ripple.material.uniforms.progress.value = 1 - pulse;
      this.ripple.material.uniforms.tint.value.set(0x55eaff);
    }
    this.shield.position.copy(jet.position);
    this.shield.visible = !menu && f[F.shield] > 0;
    this.shield.material.uniforms.fade.value = Math.min(0.66, f[F.shield] / 29);
    this.shield.scale.setScalar(jet.scale.x * (1 + roll * 0.08 + 0.12 * pulse));
    this.flak.mesh.visible = !menu;
    if (!menu) this.flak.update(f);
    this.bolts.forEach((bolt, i) => {
      const p = F.shots + i * 6;
      bolt.visible = !menu && f[p + 2] > 0;
      if (bolt.visible) bolt.position.set(f[p] / 100, f[p + 1] / 100, -f[p + 2] / 100);
    });
    this.shotPoint.copy(this.core.position);
    this.secondary.visible = false;
    if (mission?.selected !== undefined && mission.selected >= 0) {
      this.shotPoint.set(f[F.coreX] / 100, f[F.coreY] / 100, boss ? z + 3 : -32);
      const unit = targets(mission, f)[1 - mission.selected];
      if (unit?.hp) {
        this.secondary.position.set(unit.x / 100, unit.y / 100, boss ? z + 3 : -32);
        this.second.copy(this.secondary.position).project(camera);
        this.secondary.visible = mission.kit.includes("arc") && !!f[F.locked];
      }
    }
    this.beam.visible = !menu && !!f[F.locked];
    if (this.beam.visible) {
      const m = this.tracer;
      this.beam.material.color.set(drive ? 0xffdc65 : 0xafffff);
      for (let i = 0; i < 8; i++) {
        const origin = this.muzzle.set(i % 2 ? 1.92 : -1.92, 0, -1).applyMatrix4(jet.matrixWorld);
        const delta = this.direction
          .copy(this.secondary.visible && i % 2 ? this.secondary.position : this.shotPoint)
          .sub(origin);
        m.position.copy(origin).addScaledVector(delta, ((i >> 1) + (tick % 5) / 5) / 4);
        const rail = mission?.kit.includes("focus") && mission.focus >= 60 ? 2.5 : drive ? 1.9 : 1;
        m.scale.set(rail, drive ? 6 : 4, rail);
        m.quaternion.setFromUnitVectors(this.up, delta.normalize());
        m.updateMatrix();
        this.beam.setMatrixAt(i, m.matrix);
      }
      this.beam.instanceMatrix.needsUpdate = true;
    }
    this.aim.set(x, y, -36).project(camera);
    this.target.copy(this.shotPoint).project(camera);
    if (mission?.phase === "approach" && (stage !== 2 || mission.cache)) {
      const g = passage(f, mission);
      this.aim.set(x, y, g.z).project(camera);
      this.target.set(g.x / 100, g.y / 100, g.z).project(camera);
    }
    this.renderer.render(scene, camera);
  }
}
