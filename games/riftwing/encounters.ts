import * as T from "three";
import { beamLane, dive, passage, targets, vulnerable, type Sortie } from "./campaign.ts";
import { F } from "./sim.ts";
import { glow } from "./effects.ts";
import { Hull } from "./models.ts";

function ring(color: number, width: number, radius = 1) {
  return new T.Mesh(new T.TorusGeometry(radius, width, 6, 64), new T.MeshBasicMaterial({ color }));
}

function relay(sky: T.Texture, gold: boolean) {
  const color = gold ? 0xffc02c : 0x24ffeb;
  const m = new Hull();
  m.ring(0x243643, 0, 0, -0.22, 1.15, 0.2, 1.12, 24);
  m.ring(0xacbcca, 0, 0, 0.2, 1.12, 0.24, 1.04, 24);
  m.ring(-color, 0, 0, 0.25, 1.035, 0.25, 1, 64);
  const model = m.mesh(sky);
  model.add(ring(color, 0.02, 0.945));
  for (let i = 0; i < 4; i++) {
    const lamp = glow(color, 0.62);
    lamp.position.set(Math.sin((i * Math.PI) / 2), Math.cos((i * Math.PI) / 2), 0.33);
    model.add(lamp);
  }
  return model;
}

function bomber(sky: T.Texture) {
  const m = new Hull();
  m.loft(0x131629, 0, [-3, 0.1, -0.2, 0.1], [-0.8, 1.1, -0.7, 0.9], [1.2, 0.9, -0.4, 0.5]);
  for (const sign of [-1, 1]) {
    m.plate(
      0x576581,
      0.37,
      [sign * 0.5, 0.35, -1.7],
      [sign * 3.7, -0.25, 1.8],
      [sign * 3.4, -0.35, 2.05],
      [sign * 0.5, 0.15, 0.71],
    );
    m.loft(
      0xb13d2f,
      sign * 1.8,
      [-1.3, 0.1, -0.15, 0.14],
      [0.1, 0.42, -0.39, 0.52],
      [1.65, 0.35, -0.27, 0.38],
    );
    m.box(-0xff4821, sign * 1.8, 0, 1.67, 0.45, 0.35, 0.12);
  }
  m.box(-0xffb426, 0, 0, 1.29, 1.2, 0.3, 0.18);
  return m.mesh(sky);
}

function supply(sky: T.Texture) {
  const m = new Hull();
  m.box(0x17384a, 0, 0, 0, 2.4, 2.4, 1.8);
  for (const sign of [-1, 1]) {
    m.box(0x90aeb4, sign * 1.14, 0, 0, 0.32, 2.6, 2.1);
    m.box(-0x64ffad, 0, sign * 1.14, 0, 2.2, 0.14, 2);
  }
  m.box(-0xffffff, 0, 0, 0.96, 1.55, 0.43, 0.1);
  m.box(-0xffffff, 0, 0, 0.96, 0.43, 1.55, 0.1);
  const part = m.mesh(sky);
  part.add(ring(0x55ffaa, 0.078, 3.65));
  return part;
}

function transport(sky: T.Texture) {
  const m = new Hull();
  m.loft(
    0x7b94a9,
    0,
    [-7, 0.25, 0, 0.35],
    [-3, 1.55, -0.65, 1.65],
    [4, 1.7, -0.55, 1.05],
    [6, 1.25, -0.45, 0.85],
  );
  for (const side of [-1, 1]) {
    m.box(0x344657, 2 * side, 0, 1, 1.3, 1.4, 10);
    m.box(-0x41ffd0, 2 * side, 0.15, 6.08, 1, 0.5, 0.2);
    for (let i = 0; i < 3; i++) m.box(0x138b95, side * 0.87, 1.2, 1.7 * i, 1.55, 1.2, 1.45);
  }
  return m.mesh(sky);
}

function mine(sky: T.Texture) {
  const m = new Hull();
  m.ring(0x182538, 0, 0, -1, 1.14, 0.83, 1.6, 8);
  m.ring(0xad3432, 0, 0, 0.83, 1.6, 1.4, 0.85, 8);
  m.ring(-0xff5632, 0, 0, 1.4, 0.86, 1.41, 0.68, 8);
  m.ring(0x1e2438, 0, 0, 1.42, 0.66, 1.42, 0, 8);
  for (const sign of [-1, 1]) {
    m.box(0x152138, sign * 1.72, 0, 0, 1.9, 0.54, 1.15);
    m.box(0x152138, 0, sign * 1.72, 0, 0.54, 1.9, 1.15);
    m.box(-0xff3322, 0, sign * 2.35, 0, 0.61, 0.25, 1.23);
    m.box(-0xff3322, sign * 2.35, 0, 0, 0.25, 0.61, 1.23);
  }
  const body = m.mesh(sky);
  const eye = glow(0xff3113, 4);
  eye.position.z = 1.58;
  body.add(eye);
  return body;
}

function gun(sky: T.Texture) {
  const m = new Hull();
  m.box(0x172338, 0, 0, 0, 2.8, 2.3, 2.2);
  for (const s of [-1, 1]) {
    m.box(0x865044, s * 0.69, 0, 1.55, 0.93, 1.3, 2.55);
    m.box(-0xff4b27, s * 0.69, 0, 2.86, 0.62, 0.75, 0.12);
  }
  return m.mesh(sky);
}

function stripe() {
  return new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: { strength: { value: 0 }, time: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `varying vec2 v; void main(){ v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 v;uniform float strength,time;void main(){
      float d=min(v.x,1.-v.x);
      float edge=1.-smoothstep(.015,.025,d);
      float line=step(.64,fract(v.y*19.-v.x*2.+time));
      gl_FragColor=vec4(1.,.11+.42*edge+.48*strength,.09+strength*.43,.14+.17*line+.55*edge+strength*.48);
    }`,
    }),
  );
}

// The red warning geometry shares the same flight plane as the ship's hitbox.
export class Encounters {
  group = new T.Group();
  gate;
  gold;
  bombers;
  guns;
  mines;
  crate;
  convoy;
  circle = ring(0xff4728, 0.024);
  closing = ring(0xffb736, 0.022);
  walls = [stripe(), stripe()];
  bubble = new T.Mesh(
    new T.SphereGeometry(3, 20, 12),
    new T.MeshBasicMaterial({
      color: 0x9e83ff,
      wireframe: true,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  constructor(sky: T.Texture) {
    this.gate = relay(sky, false);
    this.gold = relay(sky, true);
    this.crate = supply(sky);
    const freighter = transport(sky);
    this.convoy = Array.from({ length: 6 }, () => freighter.clone());
    const ship = bomber(sky),
      battery = gun(sky),
      hazard = mine(sky);
    this.bombers = [ship, ship.clone()];
    this.guns = [battery, battery.clone()];
    this.mines = Array.from({ length: 5 }, () => hazard.clone());
    this.group.add(
      this.gate,
      this.gold,
      this.crate,
      ...this.convoy,
      ...this.guns,
      ...this.bombers,
      ...this.mines,
      this.circle,
      this.closing,
      ...this.walls,
      this.bubble,
    );
  }
  update(f: Int32Array, s: Sortie | undefined, z: number) {
    this.group.visible = !!s && (s.phase === "boss" || s.phase === "approach");
    if (!this.group.visible || !s) return;
    for (const child of this.group.children) child.visible = false;
    const level = f[F.stage],
      boss = s.phase === "boss";
    if (level === 2) {
      this.convoy.forEach((ship, i) => {
        ship.visible = i < (boss ? s.rescued : 6 - s.wave * 2 + s.rescued);
        ship.position.set(
          (i % 2 ? -1 : 1) * (9 + 4 * Math.floor(i / 2)),
          -12 + 0.4 * Math.sin(i + f[F.tick] * 0.03),
          -31 - Math.floor(i / 2) * 16,
        );
      });
    }
    if (s.cache) {
      const p = passage(f, s);
      this.crate.visible = true;
      this.crate.position.set(p.x / 100, p.y / 100, p.z);
      this.crate.rotation.z = Math.sin(f[F.tick] * 0.06) * 0.19;
    }
    if (!boss && level !== 2) {
      const g = passage(f, s),
        hoop = level === 1 ? this.gate : this.gold;
      hoop.visible = true;
      hoop.position.set(g.x / 100, g.y / 100, g.z);
      hoop.scale.setScalar(g.r / 100);
      hoop.rotation.z = f[F.tick] * 0.017;
      if (level === 3) {
        let n = 0;
        for (const x of [-750, 0, 750])
          for (const y of [-315, 315]) {
            if (x === g.x && y === g.y) continue;
            const hazard = this.mines[n++];
            hazard.visible = true;
            hazard.position.set(x / 100, y / 100, g.z);
            hazard.rotation.z = 0.026 * f[F.tick] + n;
          }
      }
    }
    targets(s, f).forEach((unit, i) => {
      const target = boss ? this.guns[i] : this.bombers[i];
      target.visible = unit.hp > 0;
      target.position.set(unit.x / 100, unit.y / 100, boss ? z : -34);
      if (!boss) target.rotation.z = 0.35 * Math.sin(f[F.age] * 0.028 + i);
    });
    if (boss && !vulnerable(s, f)) {
      this.bubble.visible = true;
      this.bubble.position.set(s.body.x / 100, s.body.y / 100, z + 1.5);
      this.bubble.rotation.y = f[F.age] * 0.018;
    }
    const attack = dive(f);
    if (attack) {
      for (const ring of [this.circle, this.closing]) {
        ring.visible = true;
        ring.position.set(attack.x / 100, attack.y / 100, 0.5);
      }
      this.circle.scale.setScalar(3.35);
      this.closing.scale.setScalar((3.35 * attack.ticks) / 48);
    }
    const lane = beamLane(s, f);
    if (lane)
      this.walls.forEach((wall, i) => {
        wall.visible = i === 0 ? lane.both || lane.vertical : lane.horizontal;
        wall.position.set(i ? 0 : lane.x / 100, i ? lane.y / 100 : 0, -0.8);
        wall.scale.set(i ? 4.2 : 5.8, 54, 1);
        wall.rotation.z = (i * Math.PI) / 2;
        wall.material.uniforms.strength.value = lane.ticks <= 0 ? 1 : 0;
        wall.material.uniforms.time.value = f[F.age] * 0.035;
      });
  }
}
