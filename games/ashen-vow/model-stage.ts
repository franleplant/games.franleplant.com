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
  resetMotion,
  heroStance,
  monsterStance,
  wolfGait,
  wolfStride,
  defeatStance,
  type MonsterFrame,
  type HeroFrame,
} from "./rig-motion.ts";
import { fx, move } from "./sim.ts";
import { groundLane } from "./foes.ts";
import { spiritRig } from "./spectral.ts";
import { impactHue, stageLight, sunSide } from "./stage-light.ts";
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
  wolf?: { distance: number; phase: number; run: number; clock: number };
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

// A soft brush for projected limb shadows and the narrow contact under a
// sole. Bake once, then stretch between projected joints in road space.
export function roadShadow(c: CanvasRenderingContext2D) {
  const brush = document.createElement("canvas");
  brush.width = 128;
  brush.height = 48;
  const g = brush.getContext("2d")!;
  g.translate(64, 24);
  g.scale(64, 24);
  const ramp = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  ramp.addColorStop(0, "#100e22f7");
  ramp.addColorStop(0.45, "#160e24bc");
  ramp.addColorStop(1, "#261b3900");
  g.fillStyle = ramp;
  g.fillRect(-1, -1, 2, 2);
  return (a: Point, b: Point, r: number, opacity: number) => {
    if (opacity < 0.01) return;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const w = Math.hypot(dx, dy) * 0.5 + r * 1.32;
    c.save();
    c.globalAlpha *= opacity;
    c.translate((a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
    c.rotate(Math.atan2(dy, dx));
    c.drawImage(brush, -w, -r, w * 2, r * 2);
    c.restore();
  };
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
  const pack: { model: Model; motion: MonsterFrame }[] = [];
  let marks: Mark[] = [];
  let blood = false,
    finisher = false,
    drawing = false,
    trailStart = 0,
    frame = 0,
    time = 0;
  const shadow = roadShadow(c);
  let direction = 1;
  function begin(
    width: number,
    height: number,
    origin: number,
    floor: number,
    body: number,
    t: number,
    area = 0,
  ) {
    direction = -sunSide(area);
    frame++;
    time = t;
    active.length = 0;
    pack.length = 0;
    for (const actor of scene.children) actor.visible = false;
    const from = -origin / body;
    const distance = width / body;
    const top = min(floor / body, 3.28),
      bottom = -min((height - floor) / body, 0.47);
    const scale = min(antialias ? 1.25 : 1, 2160 / width);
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
      lighting.reset(m.shader);
      resetMotion(m.rig);
      m.id = id;
      m.stance = undefined;
      m.fall = undefined;
      m.wolf = undefined;
    }
    m.seen = frame;
    return m;
  }
  // Blend only joint targets, never world position or a hit point. The time
  // constant stays unchanged at 30, 60 and 120 Hz.
  function damp(m: Model, p: Stance, rate: number, plant = false) {
    const dt = max(0, time - m.lastTime);
    const prev = m.stance;
    if (prev && dt < 0.21 && rate) {
      const f = 1 - exp(-dt * rate);
      for (const key in p) {
        const k = key as keyof Stance;
        if (k === "roll" || abs(p[k] - prev[k]) > PI) continue;
        if (plant && footChannels.has(k)) continue;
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
    u.pixel.value = (camera.right - camera.left) / layer.width;
    u.flash.value = reduced ? 0.52 * flash : flash;
    u.embers.value.set(1, 0.54, 0.22);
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
    wolf = false,
  ) {
    const floor = air ? depth : max(y, depth);
    const lift = max(0, floor - y);
    // Some jumps are animated in the pelvis instead of the stage root.
    const elevation =
      lift + max(0, r.hips.position.y - 0.48) * Math.abs(r.root.scale.y);
    const f = (1 - fade) / (1 + elevation * 2.2 + elevation * elevation * 2.6);
    // The camera's Z projection already accounts for each foot's lane.
    // Remove the root elevation (including jumps) before casting to stone.
    function project(b: Rig["foot"] | Rig["tip"]) {
      b.getWorldPosition(point);
      const h = max(0, (point.y - r.root.position.y) * rise + lift);
      return {
        x: point.x + direction * h * 0.83,
        y: floor + (point.z - r.root.position.z) * pitch + h * 0.105,
      };
    }
    const pelvis = project(r.hips);
    const head = project(r.head);
    const penumbra = elevation * 0.105;
    shadow(pelvis, head, size * 0.12 + penumbra, f * 0.55);
    shadow({ x, y: floor }, pelvis, size * 0.077 + penumbra, f * 0.27);
    if (air) return;
    const feet = wolf
      ? [r.foot, r.offFoot, r.hand, r.offHand]
      : [r.foot, r.offFoot];
    for (const ankle of feet) {
      const sole = project(ankle);
      shadow(
        sole,
        wolf && (ankle === r.hand || ankle === r.offHand) ? head : pelvis,
        size * 0.058 + penumbra,
        f * 0.41,
      );
      // Transform the sole in ankle space so rolling onto the toe releases
      // the heel independently, including on mirrored and turning rigs.
      function contact(offset: number) {
        point.set(offset, -0.067, 0).applyMatrix4(ankle.matrixWorld);
        const height = max(0, (point.y - r.root.position.y) * rise + lift);
        return {
          x: point.x + direction * height * 0.83,
          y: floor + (point.z - r.root.position.z) * pitch + height * 0.105,
          pressure: clamp(1 - height / (size * 0.086)),
        };
      }
      const heel = contact(-0.037),
        arch = contact(0.019),
        toe = contact(wolf ? 0.123 : 0.091);
      shadow(heel, toe, size * 0.041 + penumbra, f * 0.46);
      shadow(heel, arch, size * 0.021, f * 0.92 * heel.pressure);
      shadow(arch, toe, size * 0.018, f * 0.88 * toe.pressure);
    }
    if (wolf) return;
    const grip = project(r.hand),
      tip = project(r.tip);
    if (Math.hypot(grip.x - tip.x, grip.y - tip.y) > 0.12 * size)
      shadow(grip, tip, size * 0.034, f * 0.28);
  }
  // The runner supplies the interpolated road position after the foes
  // have been queued. Use that same sample for all four paw contacts.
  function gallop(f: HeroFrame) {
    const scroll = f.stride * f.pace * 0.94;
    for (const { model, motion } of pack) {
      const { p, e, prev, time: clock, fraction } = motion;
      const distance = -p.x - scroll;
      const moving =
        !e.tell && !e.stun && !e.retreat && !e.open && (!prev || prev.x > e.x);
      const gait = (model.wolf ??= {
        phase: (e.id * 0.381966) % 1,
        distance,
        clock,
        run: Number(moving),
      });
      const dt = max(0, clock - gait.clock);
      if (dt && moving)
        gait.phase += (distance - gait.distance) / (p.size * wolfStride);
      gait.distance = distance;
      gait.clock = clock;
      gait.run = mix(gait.run, Number(moving), 1 - exp(-dt * 24));
      const launch = e.tell
        ? clamp(1 - (e.tell - fraction) / 10)
        : 1 - clamp(motion.incoming / 0.19);
      wolfGait(model.rig, model.stance!, gait.phase, gait.run, launch, 0);
      footing(
        model.rig,
        p.x,
        p.y,
        p.size,
        false,
        p.depth ?? groundLane(e),
        0,
        true,
      );
    }
  }
  function hero(f: HeroFrame, size = 1, menu = false) {
    gallop(f);
    const m = acquire(0, 0, -1);
    const p = heroStance(f, reduced ? 0 : time, menu);
    const dash = f.dash >= 0,
      slash = f.cut >= -0.038 && f.cut < 0.27;
    damp(m, p, dash ? 107 : slash ? 77 : f.run ? 51 : 24, f.run || dash);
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
    const cutting =
      slash &&
      !f.spell &&
      !f.block &&
      f.stagger >= 0.135 &&
      f.cut < (f.fury ? 0.116 : 0.16);
    const salute =
      f.victory !== undefined && f.victory > 0.521 && f.victory < 0.712;
    const tip = socket(m.rig.tip);
    const hand = socket(m.rig.hand);
    const sweeping = dash
      ? f.dash >= 0.055 && f.dash < 0.248
      : cutting || salute;
    const wasDrawing = drawing;
    drawing = !reduced && !menu && sweeping;
    if (drawing) {
      const start = time - (dash ? f.dash : salute ? f.victory! : f.cut);
      if (!wasDrawing || abs(start - trailStart) > 0.001) streak.length = 0;
      trailStart = start;
      blood = f.fury;
      finisher = cutting && !dash && f.combo === 3;
      const last = streak.at(-1);
      if (last && (time < last.t || time - last.t > 0.075)) streak.length = 0;
      if (last?.t === time) streak.pop();
      while (streak.length > 1 && streak[0].t < time - (dash ? 0.06 : 0.102))
        streak.shift();
      // A thrust can travel parallel to the blade. Keep a small normal
      // component in that case so the two edges don't collapse to a line.
      const prev = streak.at(-1);
      let u = hand.x,
        v = hand.y;
      if (prev) {
        const dx = tip.x - prev.x,
          dy = tip.y - prev.y;
        const length = Math.hypot(dx, dy);
        if (length > 0.001) {
          const normal = ((v - tip.y) * dx - (u - tip.x) * dy) / length;
          const side = dash || normal >= 0 ? 1 : -1;
          const spread = side * max(0, 0.31 - side * normal);
          u -= (dy * spread) / length;
          v += (dx * spread) / length;
        }
      }
      const sample = { ...tip, u, v, t: time };
      streak.push(sample);
    } else if (
      menu ||
      time < (streak.at(-1)?.t ?? 0) ||
      time - (streak.at(-1)?.t ?? 0) >= 0.105
    )
      streak.length = 0;
    return { tip, hand, palm: socket(m.rig.offHand) };
  }
  function foe(motion: MonsterFrame) {
    const { e, p, time: clock, bossId, wound, locked } = motion;
    const m = acquire(e.kind, bossId, e.id);
    // Wounds are scheduled ahead of their visual contact. Match by
    // timestamp so a later hit can never change the current reaction.
    const mark =
      wound < 0.29
        ? marks.findLast(
            (a) =>
              a.id === e.id &&
              a.target > 0 &&
              a.damage &&
              a.kind !== fx.hit &&
              abs(time - a.start - wound) < 1e-5,
          )
        : undefined;
    const q = monsterStance(mark ? { ...motion, hit: mark } : motion);
    const hit =
      (e.tell && e.tell - motion.fraction < 7) || motion.incoming < 0.15;
    const plant =
      e.kind === 6 && e.move === move.slam && !e.tell && motion.incoming < 0.12;
    damp(m, q, locked ? 0 : hit ? 88 : wound < 0.12 ? 63 : 27, plant);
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
      clamp(1 - wound * 10.5) ** 2 * 0.88,
      0,
      locked,
    );
    if (e.kind === 2) {
      pack.push({ model: m, motion });
      return socket(m.rig.head);
    }
    creature(
      m.rig,
      e.kind,
      bossId,
      e.kind === 3 && !reduced ? clock + (e.id % 13) * 0.087 : clock,
      e.tell - motion.fraction,
      !!e.tell,
      0,
    );
    footing(m.rig, p.x, p.y, p.size, p.sprite === 2 || p.sprite === 4, depth);
    return socket(m.rig.tip);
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
    if (mark.target === -2)
      wolfGait(
        rig,
        p,
        m.wolf?.phase ?? 0,
        (m.wolf?.run ?? 0) * (1 - dissolve),
        0,
        clamp((time - mark.start) * 5),
      );
    else
      creature(
        rig,
        -mark.target,
        mark.keeper ?? 0,
        time,
        0,
        false,
        clamp((time - mark.start) * 5),
      );
    footing(rig, x, y, pose.size, false, 0, dissolve, mark.target === -2);
  }
  // Brush filaments follow the projected cutting edge. Quadratic joins
  // keep the curve continuous even when frames are far apart.
  function bladeTrail(hand?: Point) {
    if (streak.length < 2) return;
    const head = streak.at(-1)!;
    const tail = streak[0];
    const decay = clamp(1 - (time - head.t) / (finisher ? 0.105 : 0.091));
    const gain =
      decay ** 2 * clamp(Math.hypot(head.x - tail.x, head.y - tail.y) * 4.4);
    if (gain <= 0) return;
    // A two-frame sweep needs an interior station for the brush belly.
    // Interpolate between real sockets only, including on slow frames.
    const path =
      streak.length === 2
        ? [
            tail,
            {
              x: (tail.x + head.x) / 2,
              y: (tail.y + head.y) / 2,
              u: (tail.u + head.u) / 2,
              v: (tail.v + head.v) / 2,
              t: (tail.t + head.t) / 2,
            },
            head,
          ]
        : streak;
    const n = path.length;
    c.save();
    c.globalAlpha *= gain;
    c.globalCompositeOperation = "source-over";
    const ink = c.createLinearGradient(tail.x, tail.y, head.x, head.y);
    ink.addColorStop(0, blood ? "#a4073200" : "#ffbc6000");
    ink.addColorStop(0.46, blood ? "#bd003b9e" : "#f07c2866");
    ink.addColorStop(0.82, blood ? "#fa123ec7" : "#ffb83f98");
    ink.addColorStop(1, blood ? "#ff697de6" : "#ffe6a6ce");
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
          const p = path[side < 0 ? i : n - 1 - i];
          const f = (p.t - tail.t) / (head.t - tail.t);
          const taper = Math.sqrt(f) * (1 - 0.83 * f ** 4);
          const bristle =
            wisp *
            (sin(107 * p.t + offset * 19) +
              0.48 * sin(173 * p.t - offset * 83)) *
            (1 - f);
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
    const belly = finisher ? 0.213 : 0.167;
    stroke(belly, belly - 0.012, ink, 0.023);
    stroke(0.011, 2 * belly + 0.019, blood ? "#cf003dba" : "#ffbf629a", 0.052);
    stroke(0.017, belly, blood ? "#8d082da3" : "#78304968", 0.026);
    // Dark hairline keeps the hot edge visible over pale sky and armor.
    stroke(0.035, 0.001, blood ? "#8f0423d9" : "#672441b0", 0);
    c.globalCompositeOperation = "screen";
    stroke(0.055, 0.043, blood ? "#ff3854d9" : "#ffbc54c4", 0.005);
    stroke(0.017, 0.004, "#fffef3", 0);
    stroke(0.007, 0.117, blood ? "#ff9aabca" : "#fff1c5bd", 0.019);
    if (finisher) stroke(0.009, 0.269, "#fff0d6cf", 0.022);
    if (!drawing) {
      c.restore();
      return;
    }
    // The live blade closes the sweep. Light its length from the guard
    // to the exact last sample, leaving the steel visible over the glow.
    c.beginPath();
    c.moveTo(
      mix(hand?.x ?? head.u, head.x, 0.16),
      mix(hand?.y ?? head.v, head.y, 0.16),
    );
    c.lineTo(head.x, head.y);
    c.strokeStyle = blood ? "#ff557e88" : "#ffe29e98";
    c.lineWidth = finisher ? 0.053 : 0.036;
    c.stroke();
    if (finisher) {
      const flash = clamp(1 - abs(time - trailStart - 0.044) / 0.047);
      const radius = 0.135 * flash;
      if (radius > 0) {
        const flare = c.createRadialGradient(
          head.x,
          head.y,
          0,
          head.x,
          head.y,
          radius,
        );
        flare.addColorStop(0, "#fffdf4");
        flare.addColorStop(0.32, blood ? "#ff254dbb" : "#ffb635bb");
        flare.addColorStop(1, "#ff6a2200");
        c.fillStyle = flare;
        c.fillRect(head.x - radius, head.y - radius, 2 * radius, 2 * radius);
      }
    }
    c.restore();
  }
  function flush(overlay?: OverlayFrame, flame?: Point) {
    marks = overlay?.marks ?? [];
    spirit(overlay);
    const tip = drawing ? streak.at(-1) : undefined;
    lighting.gather(overlay, flame ?? tip);
    for (const a of active) lighting.apply(a.shader, a.x, a.y);
    lighting.reflect();
    // Drop inactive rigs from Three's matrix traversal. Active actors stay
    // attached between frames and geometry remains cached by species.
    for (let i = scene.children.length - 1; i >= 0; i--) {
      const actor = scene.children[i];
      if (!actor.visible) scene.remove(actor);
    }
    renderer.render(scene, camera);
    c.drawImage(
      layer,
      camera.left,
      -camera.top,
      camera.right - camera.left,
      camera.top - camera.bottom,
    );
    // Composite the tapered stroke over crowded silhouettes.
    bladeTrail(overlay?.sockets?.hand);
  }
  // Queue shader compilation and the first skinned draw while the painted
  // landscape decodes. No transfer or readback on the loading path.
  function warm() {
    begin(48, 48, 24, 38, 32, 0);
    const m = acquire(0, 0, -1);
    place(m, heroStance(idle, 0, true), 0, 0, 0, 1, false, 0);
    renderer.render(scene, camera);
    clear();
  }
  function title(
    width: number,
    height: number,
    floor: number,
    size: number,
    foeSize: number,
    t: number,
    batHeight: number,
    batSize: number,
  ) {
    const x = width * 0.273;
    begin(width, height, x, floor, size, t);
    c.save();
    c.translate(x, floor);
    c.scale(size, size);
    hero(idle, 1.04, true);
    const king = acquire(6, 2, -2),
      bat = acquire(3, 0, -3);
    const clock = reduced ? 0 : t;
    const lord = heroStance(idle, clock);
    lord.lean = 0.147;
    lord.arm = 0.55;
    lord.yaw = -0.62;
    lord.blade = 0.51 + 0.061 * sin(clock * 3);
    const kx = (0.759 * width - x) / size;
    place(king, lord, kx, 0, -0.14, foeSize / size, true, clock);
    footing(king.rig, kx, 0, foeSize / size, false, 0);
    // Keep the full wing span in the negative space between the fighters.
    const bx = (width * (width / height < 1.3 ? 0.439 : 0.472) - x) / size;
    const span = batSize / size;
    const flight = heroStance(idle, clock);
    flight.yaw = -0.85;
    place(bat, flight, bx, -batHeight / size, -0.22, span, true, clock);
    creature(bat.rig, 3, 0, clock, 0, false, 0);
    footing(bat.rig, bx, -batHeight / size, span, true, 0);
    const tip = socket(king.rig.tip),
      hilt = socket(king.rig.hand);
    flush(undefined, {
      x: mix(hilt.x, tip.x, 0.47),
      y: mix(hilt.y, tip.y, 0.47),
    });
    c.restore();
  }
  function clear() {
    drawing = false;
    marks = [];
    pack.length = 0;
    streak.length = 0;
    for (const list of models.values())
      for (const m of list) {
        lighting.reset(m.shader);
        resetMotion(m.rig);
        m.stance = m.fall = undefined;
        m.wolf = undefined;
      }
  }
  return {
    available: () => !context.isContextLost(),
    warm,
    begin,
    hero,
    foe,
    defeated,
    flush,
    title,
    clear,
  };
}
const footChannels = new Set<keyof Stance>([
  "right",
  "left",
  "heel",
  "toe",
  "rightPitch",
  "leftPitch",
  "rightZ",
  "leftZ",
  "yaw",
]);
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
  if (kind === 3 || kind === 9 || (kind === 6 && bossId === 6)) {
    const flap = sin(t * (kind === 3 ? 23 : kind === 9 ? 18 : 6)) * (1 - fall);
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
