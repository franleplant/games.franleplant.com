import {
  OrthographicCamera,
  Scene,
  SkinnedMesh,
  Vector3,
  WebGLRenderer,
  type ShaderMaterial,
} from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { createHero } from "./hero-model.ts";
import { createEnemy } from "./enemy-models.ts";
import { createKeeper } from "./keeper-models.ts";
import type { Rig } from "./model-kit.ts";
import { clamp, mix, type Mark } from "./combat-fx.ts";
import {
  applyStance,
  heroStance,
  monsterStance,
  defeatStance,
  type MonsterFrame,
  type HeroFrame,
} from "./rig-motion.ts";
import { fx, move } from "./sim.ts";
import { groundLane } from "./foes.ts";
import { spiritRig } from "./spectral.ts";
import { impactHue, stageLight } from "./stage-light.ts";
import type { OverlayFrame } from "./overlays.ts";

const { min, max, exp, sin, cos, PI, abs } = Math;
const elevation = (14 * PI) / 180,
  pitch = sin(elevation),
  rise = cos(elevation);
type Stance = ReturnType<typeof heroStance>;
type Model = {
  rig: Rig;
  shader: ShaderMaterial;
  id: number;
  seen: number;
  lastTime: number;
  stance?: Stance;
  fall?: Stance;
};
type Sample = { x: number; y: number; u: number; v: number; t: number };
type Point = { x: number; y: number };

// A pack uses one set of vertex/index buffers. SkeletonUtils remaps the
// bones for each actor, whose shader uniforms and animation stay independent.
function copyRig(base: Rig) {
  base.tip.name = "tip";
  const root = clone(base.root) as Rig["root"];
  const rig = { ...base, root };
  root.traverse((node) => {
    if (node instanceof SkinnedMesh) node.material = node.material.clone();
    else if (node.name) Object.assign(rig, { [node.name]: node });
  });
  rig.tip = root.getObjectByName("tip")!;
  return rig;
}

// The same camera and height units drive both the 3D pass and all painted
// effects. Only the vertical strip containing combat is rasterized by WebGL.
export function modelStage(c: CanvasRenderingContext2D, reduced: boolean) {
  const layer = document.createElement("canvas");
  // High-density displays already sample several pixels per CSS pixel.
  // Multisampling there makes the resolve into the 2D canvas expensive.
  const antialias = devicePixelRatio < 1.75;
  const context = layer.getContext("webgl2", {
    alpha: true,
    depth: true,
    antialias,
    premultipliedAlpha: true,
  });
  if (!context) return;
  const renderer = new WebGLRenderer({
    canvas: layer,
    context,
    alpha: true,
    antialias,
  });
  renderer.setClearColor(0, 0);
  const scene = new Scene();
  const spirit = spiritRig(scene, pitch, rise, reduced);
  const lighting = stageLight(c, reduced);
  const active: { shader: ShaderMaterial; x: number; y: number }[] = [];
  const camera = new OrthographicCamera(-1, 4, 3, -0.5, 0.1, 45);
  camera.position.set(0, pitch * 20, rise * 20);
  camera.rotation.x = -elevation;
  const models = new Map<number, Model[]>();
  const point = new Vector3();
  const streak: Sample[] = [];
  let blood = false,
    frame = 0,
    time = 0;
  const shade = document.createElement("canvas");
  shade.width = 180;
  shade.height = 74;
  const brush = shade.getContext("2d")!;
  brush.translate(90, 37);
  brush.scale(90, 37);
  const ramp = brush.createRadialGradient(0, 0, 0, 0, 0, 1);
  ramp.addColorStop(0, "#100c23dc");
  ramp.addColorStop(0.57, "#15091d88");
  ramp.addColorStop(1, "#27192900");
  brush.fillStyle = ramp;
  brush.fillRect(-1, -1, 2, 2);
  function shadow(
    x: number,
    y: number,
    width: number,
    depth: number,
    alpha: number,
  ) {
    c.globalAlpha = alpha;
    c.drawImage(shade, x - width, y - depth, 2 * width, 2 * depth);
    c.globalAlpha = 1;
  }
  function begin(
    width: number,
    height: number,
    origin: number,
    floor: number,
    body: number,
    t: number,
  ) {
    frame++;
    time = t;
    active.length = 0;
    for (const actor of scene.children) actor.visible = false;
    const from = -origin / body;
    const distance = width / body;
    const top = min(floor / body, 3.28),
      bottom = -min((height - floor) / body, 0.47);
    const scale = min(1, 1640 / width);
    const w = Math.round(width * scale),
      h = Math.round((top - bottom) * body * scale);
    if (layer.width !== w || layer.height !== h) renderer.setSize(w, h, false);
    camera.left = from;
    camera.right = from + distance;
    camera.top = top;
    camera.bottom = bottom;
    camera.updateProjectionMatrix();
  }
  function acquire(kind: number, bossId: number, id: number) {
    const key = kind === 6 ? 100 + bossId : kind;
    let pool = models.get(key);
    if (!pool) {
      pool = [];
      models.set(key, pool);
    }
    let m =
      pool.find((a) => a.id === id) ?? pool.find((a) => a.seen < frame - 1);
    if (!m) {
      const rig: Rig = pool.length
        ? copyRig(pool[0].rig)
        : kind === 0
          ? createHero()
          : kind === 6
            ? createKeeper(bossId)
            : createEnemy(kind);
      const model = rig.root.children.find(
        (item) => item instanceof SkinnedMesh,
      ) as SkinnedMesh;
      m = {
        rig,
        shader: model.material as ShaderMaterial,
        id,
        seen: 0,
        lastTime: time,
      };
      pool.push(m);
    }
    if (m.id !== id || m.seen < frame - 1 || m.lastTime > time) {
      m.id = id;
      m.stance = undefined;
      m.fall = undefined;
    }
    m.seen = frame;
    return m;
  }
  // Blend only joint targets, never world position or a hit point. The time
  // constant stays unchanged at 30, 60 and 120 Hz.
  function damp(m: Model, p: Stance, rate: number) {
    const dt = max(0, time - m.lastTime);
    const prev = m.stance;
    if (prev && dt < 0.21 && rate) {
      const f = 1 - exp(-dt * rate);
      for (const key in p) {
        const k = key as keyof Stance;
        if (k === "roll" || abs(p[k] - prev[k]) > PI) continue;
        p[k] = mix(prev[k], p[k], f);
      }
    }
    m.lastTime = time;
    m.stance = p;
  }
  function socket(b: Rig["foot"] | Rig["tip"]): Point {
    b.getWorldPosition(point);
    return { x: point.x, y: point.z * pitch - point.y * rise };
  }
  function place(
    m: Model,
    p: Stance,
    x: number,
    y: number,
    z: number,
    size: number,
    flipped: boolean,
    clock: number,
    flash = 0,
    fade = 0,
    ice = false,
  ) {
    const r = m.rig;
    if (!r.root.parent) scene.add(r.root);
    r.root.visible = true;
    const dir = flipped ? -1 : 1;
    const scale = size / r.height;
    r.root.scale.set(dir * scale, scale, scale);
    r.root.rotation.y = p.yaw * dir;
    r.root.position.set(x, (-y + pitch * z) / rise, z);
    applyStance(r, p, clock);
    active.push({ shader: m.shader, x, y: y - size * 0.53 });
    const u = m.shader.uniforms;
    u.flash.value = flash;
    u.dissolve.value = fade;
    u.frost.value = ice ? 1 : 0;
    u.split.value = 0;
    if (u.clock) u.clock.value = clock;
  }
  function footing(
    r: Rig,
    x: number,
    y: number,
    size: number,
    air: boolean,
    depth: number,
    fade = 0,
  ) {
    const f = (1 - fade) / (1 + abs(y) * 0.86);
    const floor = air ? 0 : max(y, depth);
    shadow(
      x - size * 0.074,
      floor + 0.018,
      size * 0.62,
      size * 0.131,
      f * 0.78,
    );
    if (air || y < floor - 0.04) return;
    for (const ankle of [r.foot, r.offFoot]) {
      const a = socket(ankle);
      const h = max(0, (floor - a.y) / size - 0.07);
      shadow(
        a.x,
        a.y + 0.056 * size,
        0.172 * size,
        0.047 * size,
        f * 0.89 * clamp(1 - h * 8),
      );
    }
  }
  function hero(f: HeroFrame, size = 1, menu = false) {
    const m = acquire(0, 0, -1);
    const p = heroStance(f, reduced ? 0 : time, menu);
    const dash = f.dash >= 0,
      slash = f.cut >= -0.038 && f.cut < 0.27;
    damp(m, p, dash ? 107 : slash ? 77 : f.run ? 51 : 24);
    place(
      m,
      p,
      f.x,
      f.y,
      0.57,
      size,
      false,
      reduced ? 0 : time,
      clamp(1 - f.stagger * 15) * 0.27,
    );
    footing(m.rig, f.x, f.y, size, false, 0);
    blood = f.fury;
    const cutting =
      slash && !f.spell && !f.block && f.cut < (blood ? 0.116 : 0.16);
    const salute =
      f.victory !== undefined && f.victory > 0.521 && f.victory < 0.712;
    if (
      !reduced &&
      !menu &&
      (dash ? f.dash >= 0.055 && f.dash < 0.205 : cutting || salute)
    ) {
      const tip = socket(m.rig.tip),
        hand = socket(m.rig.hand);
      if (streak.length && time - streak.at(-1)!.t > 0.075) streak.length = 0;
      if (!streak.length || time > streak[streak.length - 1].t)
        streak.push({ ...tip, u: hand.x, v: hand.y, t: time });
    }
    while (streak.length && (streak[0].t < time - 0.137 || streak[0].t > time))
      streak.shift();
  }
  function foe(motion: MonsterFrame) {
    const { e, p, time: clock, bossId, wound, locked } = motion;
    const m = acquire(e.kind, bossId, e.id);
    const q = monsterStance(motion);
    const hit =
      (e.tell && e.tell - motion.fraction < 7) || motion.incoming < 0.15;
    damp(m, q, locked ? 0 : hit ? 88 : wound < 0.12 ? 63 : 27);
    const depth = p.depth ?? groundLane(e);
    const z = depth / pitch - (e.kind === 6 ? 0.02 : 0.06);
    place(
      m,
      q,
      p.x,
      p.y,
      z,
      p.size,
      true,
      clock,
      clamp(1 - wound * 7.5) * 0.66,
      0,
      locked,
    );
    creature(
      m.rig,
      e.kind,
      bossId,
      clock,
      e.tell - motion.fraction,
      !!e.tell,
      0,
    );
    footing(m.rig, p.x, p.y, p.size, p.sprite === 2 || p.sprite === 4, depth);
    if (
      !reduced &&
      (e.move === move.rush ||
        e.move === move.blink ||
        e.move === move.feint) &&
      hit
    ) {
      const tip = socket(m.rig.tip);
      shadow(tip.x, 0, 0.14, 0.028, 0.26);
    }
  }
  function defeated(mark: Mark, clock: number, locked: boolean) {
    const pose = mark.pose!;
    const m = acquire(-mark.target, mark.keeper ?? 0, mark.id);
    const rig = m.rig;
    const start = m.fall ?? m.stance ?? heroStance(idle, time);
    const impact = defeatStance(mark, start, time);
    if (!impact) {
      // Preserve the actor's layer, stance, moving wings and contact shadow
      // while the slash or spell is still crossing the road.
      if (mark.held)
        foe({
          e: mark.held,
          p: pose,
          bossId: mark.keeper ?? 0,
          time: clock,
          fraction: 1,
          incoming: 1,
          wound: 1,
          locked,
          reduced,
        });
      return;
    }
    m.fall = start;
    const { p, x, y, flash, dissolve } = impact;
    if (dissolve >= 1) return;
    place(m, p, x, y, -0.29, pose.size, true, time, flash * 0.88, dissolve);
    const u = m.shader.uniforms;
    const rgb = impactHue(mark);
    u.embers.value.set(
      (rgb >> 16) / 255,
      ((rgb >> 8) & 255) / 255,
      (rgb & 255) / 255,
    );
    const cause = mark.cause ?? mark.kind;
    u.fracture.value =
      cause === fx.shatter || cause === fx.bolt || cause === fx.star
        ? 1.79
        : cause === fx.dash
          ? 0.11
          : mark.id % 2
            ? -0.68
            : 0.68;
    u.split.value =
      mark.kind === fx.banish ? 0 : clamp((time - mark.start) * 8.6);
    creature(
      rig,
      -mark.target,
      mark.keeper ?? 0,
      time,
      0,
      false,
      clamp((time - mark.start) * 5),
    );
    footing(rig, x, y, pose.size, false, 0, dissolve);
  }
  // Brush filaments follow the projected cutting edge. Quadratic joins
  // keep the curve continuous even when frames are far apart.
  function bladeTrail() {
    const n = streak.length;
    if (n < 2) return;
    const head = streak[n - 1];
    const tail = streak[0];
    const gain = clamp(1 - (time - head.t) * 10);
    if (gain <= 0) return;
    c.save();
    c.globalAlpha = gain;
    const ink = c.createLinearGradient(tail.x, tail.y, head.x, head.y);
    ink.addColorStop(0, blood ? "#ff199500" : "#ff720000");
    ink.addColorStop(0.55, blood ? "#ed0039aa" : "#f34309a6");
    ink.addColorStop(1, blood ? "#ff5656ee" : "#ffb831ee");
    function stroke(
      width: number,
      offset: number,
      color: string | CanvasGradient,
      wisp: number,
    ) {
      c.beginPath();
      let px = tail.x,
        py = tail.y;
      c.moveTo(px, py);
      for (const side of [-1, 1]) {
        for (let i = 0; i < n; i++) {
          const p = streak[side < 0 ? i : n - 1 - i];
          const f = (p.t - tail.t) / (head.t - tail.t);
          const taper = Math.sqrt(f) * (1 - 0.32 * f);
          const bristle = wisp * sin(107 * p.t + offset * 19);
          const d = (offset + side * width + bristle) * taper;
          const x = mix(p.x, p.u, d),
            y = mix(p.y, p.v, d);
          c.quadraticCurveTo(px, py, (px + x) * 0.5, (py + y) * 0.5);
          px = x;
          py = y;
        }
        c.lineTo(px, py);
      }
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
    stroke(0.51, 0.3, ink, 0.064);
    stroke(0.22, 0.16, blood ? "#ff1440bc" : "#ff8d139a", 0.038);
    stroke(0.094, 0.047, blood ? "#ff967a" : "#ffed91", 0.029);
    stroke(0.034, 0, "#fffde6", 0.012);
    stroke(0.018, 0.29, "#ffdd73", 0.064);
    stroke(0.013, -0.18, "#ffeabdac", 0.046);
    c.restore();
  }
  function flush(overlay?: OverlayFrame) {
    spirit(overlay);
    const tip = streak.at(-1);
    lighting.gather(overlay, tip && time - tip.t < 0.051 ? tip : undefined);
    for (const a of active) lighting.apply(a.shader, a.x, a.y);
    lighting.reflect();
    // Drop inactive rigs from Three's matrix traversal. Active actors stay
    // attached between frames and geometry remains cached by species.
    for (let i = scene.children.length - 1; i >= 0; i--) {
      const actor = scene.children[i];
      if (!actor.visible) scene.remove(actor);
    }
    renderer.render(scene, camera);
    bladeTrail();
    c.drawImage(
      layer,
      camera.left,
      -camera.top,
      camera.right - camera.left,
      camera.top - camera.bottom,
    );
  }
  function title(
    width: number,
    height: number,
    floor: number,
    size: number,
    foeSize: number,
    t: number,
    batHeight: number,
  ) {
    const x = width * 0.273;
    begin(width, height, x, floor, size, t);
    c.save();
    c.translate(x, floor);
    c.scale(size, size);
    hero(idle, 1.04, true);
    const king = acquire(6, 2, -2),
      bat = acquire(3, 0, -3);
    const lord = heroStance(idle, reduced ? 0 : t);
    lord.lean = 0.147;
    lord.arm = 0.55;
    lord.yaw = -0.62;
    lord.blade = 0.51 + 0.061 * sin(t * 3);
    const kx = (0.759 * width - x) / size;
    place(king, lord, kx, 0, -0.14, foeSize / size, true, t);
    footing(king.rig, kx, 0, foeSize / size, false, 0);
    const bx = (width * 0.584 - x) / size;
    place(bat, lord, bx, -batHeight / size, -0.22, 0.59, true, t);
    creature(bat.rig, 3, 0, t, 0, false, 0);
    flush();
    c.restore();
  }
  function clear() {
    streak.length = 0;
    for (const list of models.values())
      for (const m of list) {
        m.stance = m.fall = undefined;
      }
  }
  return {
    available: () => !context.isContextLost(),
    begin,
    hero,
    foe,
    defeated,
    flush,
    title,
    clear,
  };
}
const idle: HeroFrame = {
  x: 0,
  y: 0,
  stride: 0,
  pace: 0,
  cut: 10,
  combo: 0,
  reach: 1,
  attackY: 0,
  windup: 0,
  run: false,
  settle: false,
  stagger: 10,
  block: false,
  dash: -1,
  spell: 0,
  cast: 0,
  fury: false,
};
function creature(
  r: Rig,
  kind: number,
  bossId: number,
  t: number,
  left: number,
  attack: boolean,
  fall: number,
) {
  if (kind === 8)
    r.offHand.rotation.z = -(
      r.offArm.rotation.z +
      r.offElbow.rotation.z +
      r.torso.rotation.z
    );
  if (kind === 2) {
    const phase = t * 2.55 * 2 * PI;
    const launch = attack ? clamp(1 - left / 12) : 0;
    const run = attack ? arcFold(launch) : 1;
    r.hips.position.y =
      0.41 -
      0.087 * (attack ? 1 - launch : 0) +
      0.035 * run * sin(phase * 2) -
      0.16 * fall;
    r.torso.rotation.set(0, 0, 0.053 * cos(phase) - 0.17 * launch);
    r.head.rotation.z = 0.063 * sin(phase) + 0.31 * launch;
    r.tail.rotation.z = 0.23 + 0.26 * cos(phase);
    for (let i = 0; i < 4; i++) {
      const fore = i >= 2;
      const limb =
        i === 0 ? r.thigh : i === 1 ? r.offThigh : i === 2 ? r.arm : r.offArm;
      const knee =
        i === 0 ? r.knee : i === 1 ? r.offKnee : i === 2 ? r.elbow : r.offElbow;
      const foot =
        i === 0 ? r.foot : i === 1 ? r.offFoot : i === 2 ? r.hand : r.offHand;
      const a = phase + (fore ? PI : 0) + (i % 2 ? 1.08 : 0);
      const step = run * 0.68 * sin(a);
      const bend =
        (fore ? 1 : -1) * (0.45 + run * 0.71 * max(0, cos(a)) + 0.76 * fall);
      limb.rotation.set(0, 0, -bend * 0.45 + step + (fore ? 1 : -1) * launch);
      knee.rotation.set(0, 0, bend);
      foot.rotation.z = -limb.rotation.z - bend;
    }
  }
  if (kind === 3 || kind === 9 || (kind === 6 && bossId === 6)) {
    const flap = sin(t * (kind === 3 ? 31 : kind === 9 ? 18 : 6)) * (1 - fall);
    const opening = attack ? smoothFold(left) : 0;
    r.arm.rotation.set(0.72 * flap - opening, 0, 0);
    r.offArm.rotation.set(-r.arm.rotation.x, 0, 0);
    r.elbow.rotation.z = r.offElbow.rotation.z = 0;
    r.tail.rotation.y = 0.41 * sin(t * 4);
  }
}
function smoothFold(left: number) {
  return clamp(1 - left / 6) * 0.69;
}
function arcFold(launch: number) {
  return sin(PI * launch);
}
