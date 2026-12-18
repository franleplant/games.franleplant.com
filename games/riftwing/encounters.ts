import * as T from "three";
import {
  beamLane,
  centerRadius,
  dive,
  passage,
  targets,
  vulnerable,
  type Sortie,
} from "./campaign.ts";
import { F } from "./sim.ts";
import { glow, shockwave } from "./effects.ts";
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
  for (let i = 0; i < 24; i++) {
    const angle = (Math.PI * i) / 12;
    const p = (a: number, r: number, z: number): [number, number, number] => [
      r * Math.cos(a),
      r * Math.sin(a),
      z,
    ];
    m.plate(
      -color,
      0.008,
      p(angle - 0.063, 1.078, 0.25),
      p(angle + 0.055, 1.078, 0.25),
      p(angle + 0.045, 1.099, 0.25),
      p(angle - 0.075, 1.099, 0.25),
    );
    if (i % 6 === 0) {
      m.face(
        0x394552,
        p(angle - 0.12, 1.034, 0.28),
        p(angle - 0.047, 1.22, 0.32),
        p(angle + 0.047, 1.22, 0.32),
        p(angle + 0.12, 1.034, 0.28),
      );
      m.face(
        -color,
        p(angle - 0.051, 1.135, 0.34),
        p(angle, 1.18, 0.34),
        p(angle + 0.051, 1.135, 0.34),
        p(angle, 1.075, 0.34),
      );
    }
  }
  const model = m.mesh(sky);
  model.add(ring(color, 0.02, 0.945));
  for (let i = 0; i < 4; i++) {
    const lamp = glow(color, 0.62);
    lamp.position.set(Math.sin((i * Math.PI) / 2), Math.cos((i * Math.PI) / 2), 0.33);
    model.add(lamp);
  }
  return model;
}

function precisionGate() {
  const gate = new T.Mesh(
    new T.PlaneGeometry(2.5, 2.5),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { aligned: { value: 0 } },
      vertexShader: `varying vec2 p;void main(){
      p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `varying vec2 p;uniform float aligned;
    void main(){
      float r=length(p),d=abs(r-1.);
      float aa=max(.014,fwidth(r));
      float arc=fract(atan(p.y,p.x)*1.27324+.41);
      float line=1.-smoothstep(.019,.019+aa,d);
      float glow=exp(-d*10.);
      float alpha=(.94*line+.29*glow)*step(.18,arc);
      vec3 tint=mix(vec3(1.,.69,.11),vec3(1.,.95,.52),aligned);
      gl_FragColor=vec4(mix(vec3(.18,.083,.02),tint,line),alpha+.09*aligned*step(r,1.));
    }`,
    }),
  );
  gate.scale.setScalar(centerRadius / 100);
  return gate;
}

function diveMarker() {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(7.6, 7.6),
    new T.ShaderMaterial({
      uniforms: { left: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 p; void main(){
      p=position.xy/3.35;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `varying vec2 p;uniform float left;void main(){
      float r=length(p), aa=fwidth(r);
      float angle=atan(p.y,p.x);
      float dash=step(.25,fract(angle*3.81972));
      float boundary=1.-smoothstep(.011,.011+aa,abs(1.-r));
      float close=1.-smoothstep(.008,.008+aa,abs(r-left));
      float danger=.36+.64*(1.-left);
      float halo=exp(-abs(1.-r)*17.);
      float stripe=step(.6,fract(angle*6.3662+r*.6-left*1.8));
      float fill=step(r,1.)*danger*(.095+.22*stripe*smoothstep(.78,.97,r));
      vec3 c=mix(vec3(1.,.19,.09),vec3(1.,.83,.3),close*.83);
      gl_FragColor=vec4(c,fill+.32*halo+boundary*(.5+.5*dash)+close*.96);
    }`,
    }),
  );
  return mesh;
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
  center = precisionGate();
  exit = shockwave();
  gold;
  bombers;
  guns;
  mines;
  crate;
  convoy;
  circle = diveMarker();
  walls = [stripe(), stripe()];
  bubble = new T.Mesh(
    new T.SphereGeometry(3, 20, 12),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 n,p; void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        p=normalize(-mv.xyz);n=normalMatrix*normal;
        gl_Position=projectionMatrix*mv;
      }`,
      fragmentShader: `varying vec3 n,p;void main(){
        vec2 q=n.xy*4.5;
        vec2 stepSize=vec2(1.,1.73205);
        vec2 a=mod(q,stepSize)-stepSize*.5,b=mod(q-stepSize*.5,stepSize)-stepSize*.5;
        vec2 h=abs(dot(a,a)<dot(b,b)?a:b);
        float edge=max(h.x,dot(h,vec2(.5,.866)));
        float rim=pow(1.-max(0.,dot(normalize(n),normalize(p))),1.4);
        float grid=smoothstep(.43,.51,edge);
        gl_FragColor=vec4(.44+rim,.24+grid*.38,1.,.18+grid*.26+rim*.81);
      }`,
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
      this.center,
      this.exit,
      this.gold,
      this.crate,
      ...this.convoy,
      ...this.guns,
      ...this.bombers,
      ...this.mines,
      this.circle,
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
      this.center.visible = true;
      this.center.position.copy(hoop.position);
      this.center.rotation.z = -f[F.tick] * 0.011;
      this.center.material.uniforms.aligned.value = Number(
        (f[F.x] - g.x) ** 2 + (f[F.y] - g.y) ** 2 <= centerRadius ** 2,
      );
      // Leave a brief energy wake where the last gate crossed the plane.
      const since = g.duration - g.left;
      if (s.wave > 0 && since < 20) {
        const last = passage(f, { ...s, wave: s.wave - 1 });
        this.exit.visible = true;
        this.exit.position.set(last.x / 100, last.y / 100, since * 0.39);
        this.exit.scale.setScalar(last.r / 84 + since * 0.12);
        this.exit.material.uniforms.progress.value = since / 20;
        this.exit.material.uniforms.tint.value.set(level === 1 ? 0x24ffeb : 0xffc02c);
      }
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
      this.circle.visible = true;
      this.circle.position.set(attack.x / 100, attack.y / 100, 0.5);
      this.circle.material.uniforms.left.value = attack.ticks / 48;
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
