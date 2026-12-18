import * as T from "three";
import { F } from "./sim.ts";
import { carrier, fighter } from "./models.ts";
import { coast, horizon } from "./world.ts";
import { glow, sparks, streaks, swarm } from "./effects.ts";
import image from "./sky.jpg";
import { Encounters } from "./encounters.ts";
import { passage, targets, type Sortie } from "./campaign.ts";

const colors = [
  new T.Vector3(1, 1, 1),
  new T.Vector3(0.8, 0.85, 1.32),
  new T.Vector3(1.26, 0.71, 0.64),
];
export class View {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(50, 1, 0.18, 620);
  texture = new T.TextureLoader().load(image);
  sky = horizon(this.texture);
  cliffs = coast(this.texture);
  jet = fighter(this.texture);
  engines = [glow(0x18ceff, 2.75), glow(0x18ceff, 2.75)];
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
      this.shield,
      this.encounters.group,
      this.secondary,
    );
    this.beam.frustumCulled = false;
    this.engines.forEach((engine, i) => {
      const x = i ? -0.91 : 0.91;
      engine.position.set(x, 0, 3.03);
      const line = glow(0x12bdff, 0.6, 10);
      line.position.set(x, 0, 3.05);
      const plume = new T.Mesh(
        new T.ConeGeometry(0.31, 2.6, 16, 1, true),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          blending: T.AdditiveBlending,
          vertexShader: `varying float a;void main(){a=1.-uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
          fragmentShader: `varying float a;void main(){gl_FragColor=vec4(.1,.73,1.,a*a*.6);}`,
        }),
      );
      plume.rotation.x = Math.PI / 2;
      plume.position.set(x, 0, 4.24);
      this.jet.add(engine, line, plume);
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
    const travel = menu ? 80 + Math.sin(t * 0.073) * 12 : 80 + t * 52;
    sky.material.uniforms.travel.value = travel;
    sky.material.uniforms.tint.value = colors[menu ? 0 : stage - 1];
    this.cliffs[0].position.z = ((travel - 30) % 640) + 30;
    this.cliffs[1].position.z = this.cliffs[0].position.z - 640;
    this.streak.material.uniforms.travel.value = travel;
    this.streak.visible = !menu;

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
      camera.fov = portrait ? 68 : 51;
      camera.position.set(
        x * (portrait ? 0.81 : 0.59),
        y * 0.59 + (portrait ? 5.9 : 3.42),
        portrait ? 20 : 15,
      );
      camera.rotation.set(-0.053, 0, -f[F.vx] * 0.00096);
      jet.position.set(x, y, 0);
      jet.scale.setScalar(portrait ? 0.64 : 0.73);
      jet.rotation.set(f[F.vy] * 0.008, -f[F.vx] * 0.0055, -f[F.vx] * 0.016);
      if (mission?.roll) jet.rotation.z += ((mission.direction * mission.roll) / 28) * Math.PI * 2;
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
    this.engines.forEach((e) => {
      e.material.opacity = 0.92 + Math.sin(t * 43) * 0.079;
      e.material.color.set(mission?.wraith || (menu && this.wraith) ? 0xd572ff : 0x18ceff);
    });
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
    this.core.scale.setScalar(explosion ? 55 * (1 - progress) : 10 + Math.sin(t * 20) * 1.44);
    this.burst.visible = !menu && (explosion || !!mission?.blast);
    this.burst.position.copy(this.core.position);
    this.burst.material.uniforms.progress.value = progress;
    this.burst.scale.setScalar(1);
    if (mission?.blast && !explosion) {
      this.burst.position.set(mission.burst.x / 100, mission.burst.y / 100, -33);
      this.burst.material.uniforms.progress.value = 1 - mission.blast / 36;
      this.burst.scale.setScalar(0.38);
    }
    this.shield.position.copy(jet.position);
    this.shield.visible = !menu && f[F.shield] > 0;
    this.shield.material.uniforms.fade.value = Math.min(1, f[F.shield] / 24);
    this.shield.scale.setScalar(jet.scale.x * (1 + Math.pow(f[F.pulse] / 72, 8) * 4));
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
      jet.updateMatrixWorld();
      const m = new T.Object3D(),
        up = new T.Vector3(0, 1, 0);
      for (let i = 0; i < 8; i++) {
        const origin = new T.Vector3(i % 2 ? 1.92 : -1.92, 0, -1).applyMatrix4(jet.matrixWorld);
        const delta = (this.secondary.visible && i % 2 ? this.secondary.position : this.shotPoint)
          .clone()
          .sub(origin);
        m.position.copy(origin).addScaledVector(delta, ((i >> 1) + (tick % 5) / 5) / 4);
        const rail = mission?.kit.includes("focus") && mission.focus >= 60 ? 2.5 : 1;
        m.scale.set(rail, 4, rail);
        m.quaternion.setFromUnitVectors(up, delta.normalize());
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
