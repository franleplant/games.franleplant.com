import * as T from "three";
import { Run, clamp, ease, distance, wispPosition, type Step, type Input } from "./game.ts";
import { gardens } from "./gardens.ts";
import { v, halo, random, ripple, ringGeometry } from "./forms.ts";
import { bell, butterfly, rabbit, wisp } from "./characters.ts";
import { lake, platform, shadow, sky, valley } from "./landscape.ts";

function decorate(s: Step, level: number) {
  const base = platform(s, gardens[level]);
  const wake = ripple(0xd1ffff, 0.62);
  const shade = shadow();
  shade.material.opacity = 0.24;
  shade.scale.set(s.r * 1.27, 1, s.r * 1.09);
  base.add(shade);
  const edge = ripple(0xffffce);
  edge.position.y = 0.073;
  base.add(edge, wake);
  const prize = s.kind === "bell" ? bell() : s.kind === "wing" ? butterfly() : undefined;
  if (prize) base.add(prize);
  const ghost = s.wisp ? wisp() : undefined;
  if (ghost) base.add(ghost);
  const light = s.kind === "gate" || s.kind === "bell" ? halo(0xffcb4a, 4.8, 0.74) : undefined;
  if (light) {
    light.position.set(0, 1.69, s.kind === "bell" ? -1.15 : 0);
    base.add(light);
  }
  const portal =
    s.kind === "gate"
      ? new T.Mesh(
          new T.CircleGeometry(1.64, 32),
          new T.MeshBasicMaterial({ color: 0xffefa0, transparent: true, opacity: 0.72 }),
        )
      : undefined;
  if (portal) {
    portal.position.y = 1.72;
    base.add(portal);
  }
  const highlight = s.kind === "bell" || s.kind === "gate" ? ripple(0xffdb4f) : undefined;
  if (highlight) {
    highlight.position.y = 0.11;
    base.add(highlight);
  }
  return { base, wake, shade, edge, prize, ghost, light, portal, highlight };
}
function petals() {
  const rng = random(326);
  const attrs = new Float32Array(240 * 3);
  for (let i = 0; i < attrs.length; i++) attrs[i] = rng();
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(attrs, 3));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, scale: { value: 1 } },
    vertexShader: `
      uniform float time,scale;
      varying float angle;
      void main(){
        vec3 p=position;
        float t=time*.15;
        p.x=fract(p.x+t*.2);
        p.y=fract(p.y-t*.54);
        p.z=fract(p.z+t*.046);
        angle=position.x*37.+time*1.2;
        vec4 mv=modelViewMatrix*vec4((p-vec3(.5,.0,.62))*vec3(34.,12.,32.)+vec3(sin(angle),0.,0.),1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(scale*(.048+.067*position.y)/-mv.z,1.,26.);
      }`,
    fragmentShader: `
      varying float angle;
      void main(){
        vec2 p=gl_PointCoord-.5;
        vec2 r=vec2(p.x*cos(angle)+p.y*sin(angle),-p.x*sin(angle)+p.y*cos(angle));
        if(length(r*vec2(2.,3.5))>1.)discard;
        gl_FragColor=vec4(1.,.855+.14*cos(angle),.78+.18*sin(angle),.86);
      }`,
  });
  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

function burst() {
  const geom = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(40 * 3), 3);
  geom.setAttribute("position", pos);
  const mat = new T.PointsMaterial({
    color: 0xfff59c,
    size: 0.138,
    transparent: true,
    depthWrite: false,
  });
  const sparks = new T.Points(geom, mat);
  sparks.frustumCulled = false;
  sparks.visible = false;
  return { sparks, pos, time: 0 };
}

export class View {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(50, 1, 0.08, 185);
  water = lake(gardens[0]);
  actor = rabbit(0);
  foot = shadow();
  wave = ripple(0xfff99e);
  shield = ripple(0xffd430);
  pollen = petals();
  effect = burst();
  islands: ReturnType<typeof decorate>[] = [];
  time = 0;
  start = 0;
  follow = v();
  title = true;
  angle = 0;
  quality = 1;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.resize();
  }
  resize() {
    const w = window.innerWidth,
      h = window.innerHeight;
    this.camera.aspect = w / h;
    const pixelRatio = Math.min(devicePixelRatio, 2, Math.sqrt(2150000 / (w * h))) * this.quality;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    this.pollen.material.uniforms.scale.value = h * pixelRatio;
  }
  load(run: Run, costume: number) {
    this.scene.traverse((obj) => {
      if (obj instanceof T.Mesh && obj.geometry !== ringGeometry) obj.geometry.dispose();
      if (obj instanceof T.Sprite || (obj instanceof T.Mesh && !obj.material.vertexColors))
        obj.material.dispose();
    });
    this.scene.clear();
    const g = gardens[run.level];
    this.scene.background = new T.Color(g.sky);
    this.scene.fog = new T.FogExp2(g.mist, 0.017);
    this.water = lake(g);
    this.islands = run.steps.map((s) => decorate(s, run.level));
    this.actor = rabbit(costume);
    this.scene.add(
      sky(g),
      this.water,
      valley(g),
      ...this.islands.map((i) => i.base),
      this.actor.root,
      this.foot,
      this.wave,
      this.shield,
      this.pollen,
      this.effect.sparks,
    );
    this.effect.time = 0;
    this.wave.visible = false;
    this.angle = -0.41;
    this.follow.set(0, 1, 0);
  }
  enter(title: boolean, instant = false) {
    this.title = title;
    this.start = title ? 0 : instant ? 1 : 0.001;
  }
  pulse(run: Run) {
    const { x, y, z } = run.player;
    this.wave.position.set(x, y + 0.31, z);
    this.wave.visible = true;
  }
  sparkle(run: Run, cyan: boolean) {
    const { x, y, z } = run.player;
    this.effect.time = 0.9;
    this.effect.sparks.position.set(x, y + 0.65, z);
    this.effect.sparks.material.color.setHex(cyan ? 0x62ffff : 0xfff36a);
  }
  // Use screen-space circles as generous tap targets for tall shrines and small stones.
  pick(run: Run, x: number, y: number) {
    let found: Step | undefined;
    let best = 1;
    const screen = (x: number, y: number, z: number) => {
      const p = v(x, y, z).project(this.camera);
      return { x: ((p.x + 1) * innerWidth) / 2, z: ((1 - p.y) * innerHeight) / 2 };
    };
    for (const s of run.steps) {
      if (!run.available(s)) continue;
      const center = screen(s.x, s.y, s.z);
      const radius = Math.max(24, screen(s.x + s.r, s.y, s.z).x - center.x);
      let d = distance(center, { x, z: y }) / (radius * 1.2);
      if (s.kind === "bell" || s.kind === "gate") {
        d = Math.min(d, distance(screen(s.x, s.y + 1.95, s.z - 0.78), { x, z: y }) / radius);
      }
      if (d < best) {
        found = s;
        best = d;
      }
    }
    return found;
  }
  private cameraMotion(run: Run, dt: number) {
    const a = this.camera.aspect;
    const mobile = clamp((1.06 - a) / 0.38);
    if (!this.title) this.start = clamp(this.start + dt * 0.82);
    const k = ease(this.start);
    const s = run.ground,
      f = run.flight;
    const landY = f ? s.y + ((f.to.y - s.y) * f.elapsed) / f.duration : s.y;
    // Leave more room behind the player when a return path runs toward the camera.
    const south = run.steps.some((other) => run.canReach(other) && other.z > s.z + 5.4);
    const focus = v(run.player.x, landY + 0.36, run.player.z + (south ? 0.65 : -1.45));
    if (f) {
      focus.x += (f.to.x - run.player.x) * 0.18;
      focus.z += (f.to.z - run.player.z) * 0.18;
    }
    this.follow.lerp(focus, 1 - Math.exp(-dt * 7));
    if (run.stun > 0) this.follow.set(run.checkpoint.x, run.checkpoint.y, run.checkpoint.z);
    const az = 0.069 * Math.sin(this.time * 0.19);
    const offset = a > 1 ? -a * 1.087 : 0;
    const titleTarget = v(offset, 2.39 + mobile * 0.51, 0);
    const from = v(offset + 0.43 + az, 3.35 + mobile * 0.36, 5.47 + mobile * 0.61);
    const dist = Math.max(19.3, 12 / Math.max(0.43, a));
    const gameCam = v(0, 0.745, 0.667).multiplyScalar(dist).add(this.follow);
    this.camera.position.copy(from.lerp(gameCam, k));
    this.camera.lookAt(titleTarget.lerp(this.follow, k));
    this.camera.fov = 44 + mobile * 18 + k * 5;
    this.camera.updateProjectionMatrix();
  }
  draw(run: Run, dt: number, input: Input, hover?: number) {
    this.time += dt;
    const t = this.time;
    this.cameraMotion(run, dt);
    this.water.material.uniforms.time.value = t;
    const p = run.player,
      s = run.ground,
      f = run.flight;
    this.pollen.position.set(p.x, 0, p.z);
    this.pollen.material.uniforms.time.value = t;
    const target = run.aim(input);
    for (const step of run.steps) {
      const { base, edge, wake, shade, prize, light, ghost, portal, highlight } =
        this.islands[step.id];
      base.visible = !step.hidden && step.lift > 0;
      if (!base.visible) continue;
      const swell = step.sinking ? Math.sin(t * 37) * 0.068 - 0.19 * (1 - step.sinking / 2.25) : 0;
      base.position.set(step.x, step.y * step.lift + swell, step.z);
      shade.position.set(0.35, 0.031 - base.position.y, 0.15);
      wake.position.y = 0.047 - base.position.y;
      wake.scale.setScalar(step.r * (1.17 + 0.071 * Math.cos(t * 2.1 + step.id)));
      wake.visible = step.kind !== "crack";
      const aim = step === target || step === f?.to || step.id === hover;
      const reachable = run.canReach(step);
      edge.visible = this.start > 0.64 && (reachable || step === f?.to);
      edge.scale.setScalar(step.r * 0.992);
      edge.material.opacity = aim ? 0.98 : 0.81 + 0.16 * Math.cos(t * 4);
      edge.material.color.setHex(aim ? 0xffe244 : 0xfffedc);
      if (prize && step.kind === "bell") {
        prize.position.set(0, 1.962, -1.06);
        prize.rotation.z = (step.lit ? 0.24 : 0.056) * Math.sin(t * (step.lit ? 5 : 2));
        prize.visible = !step.lit;
      } else if (prize) {
        prize.visible = !step.lit;
        prize.position.set(0, 1.245 + 0.19 * Math.cos(t * 3.3), 0);
        prize.rotation.x = -0.49;
        prize.scale.x = 0.765 + Math.cos(t * 12) * 0.23;
      }
      if (light) light.visible = step.kind === "gate" ? run.bells === 3 : step.lit;
      if (portal) {
        portal.visible = run.bells === 3;
        portal.material.opacity = 0.66 + Math.sin(t * 3) * 0.16;
      }
      if (highlight) {
        highlight.visible = !!light?.visible;
        highlight.scale.setScalar(step.r * (0.74 + 0.22 * (t % 1)));
        highlight.material.opacity = 1 - (t % 1);
      }
      if (ghost) {
        const loc = wispPosition(step, run.time);
        ghost.position.set(loc.x - step.x, 0.77 + Math.sin(5 * t) * 0.11, loc.z - step.z);
        ghost.scale.setScalar(clamp(1 - step.disabled * 1.5));
        ghost.visible = step.disabled < 0.66;
      }
    }
    const jump = f ? Math.sin((Math.PI * f.elapsed) / f.duration) : 0;
    const walk = f ? 0 : run.move;
    const face = this.title ? -0.41 : run.facing;
    const diff = face - this.angle;
    this.angle += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * 18));
    const root = this.actor.root;
    root.rotation.y = this.angle;
    root.position.set(p.x, p.y + 0.06 + Math.abs(Math.cos(t * 19)) * 0.133 * walk, p.z);
    root.visible = !run.stun;
    this.actor.animate(t, walk, jump, run.landed / 0.16, this.title);
    const beneath = f && distance(p, f.to) < f.to.r ? f.to : s;
    const standing = distance(beneath, p) < beneath.r;
    this.foot.visible = !run.stun;
    this.foot.position.set(p.x, standing ? beneath.y + 0.083 : 0.064, p.z);
    this.foot.scale.set(0.68, 1, 0.42);
    this.shield.visible = !run.stun && run.shield > 0;
    this.shield.position.set(p.x, p.y + 0.24, p.z);
    this.shield.scale.setScalar(0.85);
    if (this.wave.visible) {
      const elapsed = 1.35 - run.charge;
      this.wave.scale.setScalar(0.62 + elapsed * 7.2);
      this.wave.material.opacity = clamp(1 - elapsed * 1.44);
      this.wave.visible = elapsed < 0.7;
    }
    const e = this.effect;
    e.sparks.visible = e.time > 0;
    if (e.time > 0) {
      e.time -= dt;
      const life = 1 - e.time / 0.9;
      for (let i = 0; i < e.pos.count; i++) {
        const d = life * (1.5 + (i % 5) * 0.65);
        e.pos.setXYZ(
          i,
          Math.sin(i * 2.4) * d,
          life * (5.4 + (i % 6)) - life * life * 7.2,
          Math.cos(i * 2.4) * d,
        );
      }
      e.pos.needsUpdate = true;
      e.sparks.material.opacity = clamp(e.time * 3);
    }
    this.renderer.render(this.scene, this.camera);
  }
}
