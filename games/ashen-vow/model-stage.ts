import {
  OrthographicCamera,
  Quaternion,
  Scene,
  SkinnedMesh,
  Vector3,
  WebGLRenderer,
  type ShaderMaterial,
} from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { createHero } from "./hero-model.ts";
import { bowDraw, createEnemy } from "./enemy-models.ts";
import { createKeeper } from "./keeper-models.ts";
import type { Rig } from "./model-kit.ts";
import { clamp, mix, type Mark } from "./combat-fx.ts";
import {
  applyStance,
  createCutPitch,
  clothBatch,
  soleHeight,
  roadGait,
  heroStance,
  lordStance,
  monsterStance,
  wolfGait,
  wolfStride,
  defeatStance,
  type MonsterFrame,
  type HeroFrame,
} from "./rig-motion.ts";
import { fps, fx, move } from "./sim.ts";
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
  smear?: Smear;
  combo?: number;
  tell?: number;
  gait?: { distance: number; phase: number; run: number; clock: number };
};
type Sample = {
  x: number;
  y: number;
  u: number;
  v: number;
  t: number;
  depth: number;
};
type Socket = Point & { depth: number };
type Point = { x: number; y: number };
type Sweep = "kesa" | "rising" | "spin" | "dash" | "slam" | "salute";
type Smear = {
  path: Sample[];
  kind: Sweep;
  crimson: boolean;
  start: number;
  peak: number;
};
function newSmear(): Smear {
  return { path: [], kind: "kesa", crimson: false, start: 0, peak: 0 };
}
function trailLifetime(kind: Sweep) {
  return kind === "dash" ? 0.046 : kind === "slam" ? 0.093 : 0.072;
}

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
export function modelStage(
  c: CanvasRenderingContext2D,
  reduced: boolean,
  rigBytes: Uint8Array<ArrayBuffer>,
) {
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
  const cutPitch = createCutPitch(rigBytes);
  const cloth = clothBatch(cutPitch.engine);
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
  const sword = newSmear();
  const slams: Smear[] = [];
  const arc: (Point & { u: number; v: number; distance: number })[] = [];
  const fromBlade = new Vector3(),
    toBlade = new Vector3(),
    blade = new Vector3();
  const turn = new Quaternion(),
    rotation = new Quaternion();
  const contour = Array.from({ length: 41 }, () => ({
    x: 0,
    y: 0,
    u: 0,
    v: 0,
  }));
  const pack: { model: Model; motion: MonsterFrame }[] = [];
  let marks: Mark[] = [];
  let drawing = false,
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
    slams.length = 0;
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
          ? createHero(cutPitch.engine)
          : kind === 6
            ? createKeeper(bossId, cutPitch.engine)
            : createEnemy(kind, cutPitch.engine);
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
      cloth.reset(m.rig);
      m.id = id;
      if (m.smear) m.smear.path.length = 0;
      m.stance = undefined;
      m.fall = undefined;
      m.gait = undefined;
      m.combo = m.tell = undefined;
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
  function socket(b: Rig["foot"] | Rig["tip"]): Socket {
    b.getWorldPosition(point);
    return {
      x: point.x,
      y: point.z * pitch - point.y * rise,
      depth: point.y * pitch + point.z * rise,
    };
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
    applyStance(r, p, clock, cutPitch);
    cloth.queue(r, p, clock);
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
        point.set(offset, -soleHeight(r), 0).applyMatrix4(ankle.matrixWorld);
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
  // have been queued. Use that sample for both biped and wolf contacts.
  function plantFeet(f: HeroFrame) {
    const scroll = f.stride * f.pace * 0.94;
    for (const { model, motion } of pack) {
      const { p, e, prev, time: clock, fraction } = motion;
      const distance = -p.x - scroll;
      const moving =
        !e.tell && !e.stun && !e.retreat && !e.open && (!prev || prev.x > e.x);
      const gait = (model.gait ??= {
        phase: (e.id * 0.381966) % 1,
        distance,
        clock,
        run: Number(moving),
      });
      const dt = max(0, clock - gait.clock);
      const wolf = e.kind === 2;
      if (dt && moving)
        gait.phase +=
          (distance - gait.distance) / (p.size * (wolf ? wolfStride : 0.92));
      gait.distance = distance;
      gait.clock = clock;
      gait.run = mix(gait.run, Number(moving), 1 - exp(-dt * 24));
      if (!wolf) {
        roadGait(model.rig, model.stance!, gait.phase, cutPitch.engine);
        footing(model.rig, p.x, p.y, p.size, false, p.depth ?? groundLane(e));
        continue;
      }
      const launch = e.tell
        ? clamp(1 - (e.tell - fraction) / 10)
        : 1 - clamp(motion.incoming / 0.19);
      wolfGait(
        model.rig,
        model.stance!,
        gait.phase,
        gait.run,
        launch,
        0,
        cutPitch.engine,
      );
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
    plantFeet(f);
    const m = acquire(0, 0, -1);
    const p = heroStance(f, reduced ? 0 : time, menu, cutPitch);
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
      // Finish the ink before the blade doubles back towards the body.
      f.cut >= -0.018 &&
      f.cut < (f.combo === 2 ? 0.091 : 0.068);
    const salute =
      f.victory !== undefined && f.victory > 0.521 && f.victory < 0.712;
    const tip = socket(m.rig.tip);
    const hand = socket(m.rig.hand);
    drawing =
      !reduced &&
      !menu &&
      (dash ? f.dash >= 0.031 && f.dash <= 0.246 : cutting || salute);
    if (drawing) {
      const kind = dash
        ? "dash"
        : salute
          ? "salute"
          : f.combo === 3
            ? "spin"
            : f.combo === 2
              ? "rising"
              : "kesa";
      record(
        sword,
        kind,
        time - (dash ? f.dash : salute ? f.victory! : f.cut),
        tip,
        hand,
        f.fury,
      );
    } else if (menu || f.block || f.stagger < 0.135) sword.path.length = 0;
    const pull = m.shader.uniforms.scarfPull.value;
    const prev = sword.path.at(-2),
      head = sword.path.at(-1);
    if (prev && head && head.t <= time) {
      const dt = head.t - prev.t;
      // Convert screen Y to eye Y and let the silk settle through recovery.
      pull
        .set(prev.x - head.x, head.y - prev.y)
        .multiplyScalar(0.002 / dt)
        .clampLength(0, 0.059 * size)
        .multiplyScalar(sword.peak * exp(-42 * (time - head.t)));
    } else pull.set(0, 0);
    return { tip, hand, palm: socket(m.rig.offHand) };
  }
  // Solve in chest space after the final bow rotation. Leave space for
  // the curled fingertips between the wrist and the nock.
  const down = new Vector3(0, -1, 0),
    wrist = new Vector3(),
    elbow = new Vector3();
  const bow = new Quaternion(),
    upper = new Quaternion(),
    lower = new Quaternion();
  function drawString(r: Rig, weight: number) {
    bow
      .copy(r.arm.quaternion)
      .multiply(r.elbow.quaternion)
      .multiply(r.hand.quaternion)
      .multiply(r.weapon.quaternion);
    wrist.set(-bowDraw - 0.033, 0, -0.026);
    r.torso.worldToLocal(r.weapon.localToWorld(wrist));
    const origin = r.offArm.position;
    const solve = cutPitch.engine.solveIK(
      origin.toArray(),
      wrist.toArray(),
      [-0.36, 0.12, -0.32],
      r.offElbow.position.length(),
      r.offHand.position.length(),
    );
    elbow.fromArray(solve.mid);
    lower.setFromUnitVectors(
      down,
      wrist.fromArray(solve.end).sub(elbow).normalize(),
    );
    upper.setFromUnitVectors(down, elbow.sub(origin).normalize());
    r.offArm.quaternion.slerp(upper, weight);
    r.offElbow.quaternion.slerp(upper.invert().multiply(lower), weight);
    r.offHand.quaternion.slerp(lower.invert().multiply(bow), weight);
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
    // A chain value belongs to the counter system and clears on impact.
    // Count visual windups per actor so the clip survives that transition.
    if (e.tell > (m.tell ?? 0)) m.combo = ((m.combo ?? 0) % 3) + 1;
    m.tell = e.tell;
    const q = monsterStance({ ...motion, hit: mark, combo: m.combo });
    const hit =
      (e.tell && e.tell - motion.fraction < 7) || motion.incoming < 0.15;
    const plant = e.move === move.slam && !e.tell && motion.incoming <= 0.15;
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
    if (e.kind === 7 && !e.stun && !e.retreat) {
      const grip = e.tell
        ? clamp((e.tell - motion.fraction) / 2)
        : clamp((motion.incoming - 0.15) / 0.18);
      if (grip > 0) drawString(m.rig, grip);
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
    const air = p.sprite === 2 || p.sprite === 4;
    if (
      !air &&
      !e.tell &&
      !e.stun &&
      !e.retreat &&
      !e.open &&
      motion.incoming >= 0.31 &&
      (!motion.prev || motion.prev.x > e.x)
    ) {
      pack.push({ model: m, motion });
    } else {
      m.gait = undefined;
      footing(m.rig, p.x, p.y, p.size, air, depth);
    }
    const tip = socket(m.rig.tip);
    if (!reduced && !locked && (e.kind === 6 || e.kind === 4)) {
      // A chained wave replaces the slam on the impact tick.
      const chained = e.move === move.wave && motion.prev?.move === move.slam;
      const age = chained
        ? (e.windup - e.tell + motion.fraction) / fps
        : e.tell
          ? (motion.fraction - e.tell) / fps
          : motion.incoming;
      if (
        (e.move === move.slam || chained) &&
        age >= -0.138 &&
        age <= 1 / fps
      ) {
        const trail = (m.smear ??= newSmear());
        record(trail, "slam", time - age, tip, socket(m.rig.hand), true);
      }
      if (m.smear?.path.length) slams.push(m.smear);
    }
    return tip;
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
        m.gait?.phase ?? 0,
        (m.gait?.run ?? 0) * (1 - dissolve),
        0,
        clamp((time - mark.start) * 5),
        cutPitch.engine,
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
  function record(
    smear: Smear,
    kind: Sweep,
    start: number,
    tip: Socket,
    hand: Socket,
    crimson: boolean,
  ) {
    const path = smear.path;
    const last = path.at(-1);
    const span = trailLifetime(kind);
    if (
      !last ||
      kind !== smear.kind ||
      time < last.t ||
      time - last.t > 0.08 ||
      abs(start - smear.start) > 0.018
    ) {
      path.length = 0;
      smear.peak = 0;
    } else if (time === last.t) path.pop();
    smear.kind = kind;
    smear.start = start;
    smear.crimson = crimson;
    while (path.length > 1 && (path[1].t <= time - span || path.length >= 24))
      path.shift();
    const prev = path.at(-1);
    const step = prev ? Math.hypot(tip.x - prev.x, tip.y - prev.y) : 0;
    if (prev) {
      const speed = step / (time - prev.t);
      // Hold the ink through hit stop, then peel it off as the wrist slows.
      const threshold = kind === "salute" ? 2 : kind === "rising" ? 3 : 5;
      const braking =
        (kind === "spin" || kind === "kesa") &&
        prev.t - start >= 0.036 &&
        tip.x < prev.x;
      smear.peak = max(
        braking ? 0 : clamp((speed - threshold) / (threshold * 1.7)),
        smear.peak * exp((braking ? -80 : -27) * (time - prev.t)),
      );
    }
    path.push({
      ...tip,
      u: hand.x,
      v: hand.y,
      t: time,
      depth: tip.depth - hand.depth,
    });
  }

  // Resample the projected blade, including its foreshortening as the
  // wrist turns. A rotating edge sweeps an arc even between two slow frames.
  function bladeTrail(smear: Smear) {
    const { path, kind, crimson, peak } = smear;
    if (path.length < 2) return;
    const head = path.at(-1)!;
    const spin = kind === "spin",
      slam = kind === "slam",
      dash = kind === "dash";
    const decay = 1 - (time - head.t) / (slam || spin ? 0.088 : 0.064);
    if (decay <= 0 || time < head.t) {
      path.length = 0;
      return;
    }
    if (peak < 0.045) return;

    // Subdivide in camera space before projecting. Even a blade pointing
    // straight at the lens retains its full length during the turn.
    let count = 0,
      travel = 0;
    function sample(x: number, y: number, u: number, v: number) {
      if (count) {
        const last = arc[count - 1];
        travel += Math.hypot(x - last.x, y - last.y);
      }
      const p = (arc[count++] ??= { x: 0, y: 0, u: 0, v: 0, distance: 0 });
      p.x = x;
      p.y = y;
      p.u = u - x;
      p.v = v - y;
      p.distance = travel;
    }
    // Start the spin at the crest of the windup. Its upward pickup
    // otherwise folds into the descending slash when viewed edge-on.
    let first = 0;
    if (spin)
      for (let i = 1; i < path.length - 1; i++)
        if (path[i].y < path[first].y) first = i;
    const cutoff = head.t - trailLifetime(kind);
    for (let i = first + 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      // Clip the oldest arc continuously instead of shedding whole frames.
      const start = max(0, (cutoff - a.t) / (b.t - a.t));
      if (i === first + 1 && start === 0) sample(a.x, a.y, a.u, a.v);
      fromBlade.set(a.x - a.u, a.y - a.v, a.depth);
      toBlade.set(b.x - b.u, b.y - b.v, b.depth);
      const startLength = fromBlade.length(),
        endLength = toBlade.length();
      if (startLength > 0.001 && endLength > 0.001) {
        turn.setFromUnitVectors(fromBlade.normalize(), toBlade.normalize());
        // At most 7.5 degrees per step, bounded at 24 for a half turn.
        const angle = 2 * Math.acos(min(1, turn.w));
        const steps = max(1, Math.ceil(((1 - start) * angle) / (PI / 24)));
        for (let j = start > 0 ? 0 : 1; j < steps; j++) {
          const f = mix(start, 1, j / steps);
          rotation.identity().slerp(turn, f);
          blade
            .copy(fromBlade)
            .applyQuaternion(rotation)
            .multiplyScalar(mix(startLength, endLength, f));
          const u = mix(a.u, b.u, f),
            v = mix(a.v, b.v, f);
          sample(u + blade.x, v + blade.y, u, v);
        }
      }
      sample(b.x, b.y, b.u, b.v);
    }
    if (travel < 0.04) return;

    // Space the brush by distance, keeping its inner edge aimed at the
    // moving grip. A thrust needs a transverse wake.
    const n = contour.length - 1;
    let j = 1;
    for (let i = 0; i <= n; i++) {
      const d = (travel * i) / n;
      while (j < count - 1 && arc[j].distance < d) j++;
      const a = arc[j - 1],
        b = arc[j];
      const f =
        i === n
          ? 1
          : clamp((d - a.distance) / max(1e-6, b.distance - a.distance));
      const p = contour[i];
      p.x = mix(a.x, b.x, f);
      p.y = mix(a.y, b.y, f);
      p.u = mix(a.u, b.u, f);
      p.v = mix(a.v, b.v, f);
    }
    // Round joins between measured poses without moving the live blade tip.
    for (let pass = 0; pass < 5; pass++) {
      let x = contour[0].x,
        y = contour[0].y;
      for (let i = 1; i < n; i++) {
        const p = contour[i],
          next = contour[i + 1];
        const px = p.x,
          py = p.y;
        p.x = (x + 2 * px + next.x) * 0.25;
        p.y = (y + 2 * py + next.y) * 0.25;
        x = px;
        y = py;
      }
    }
    const sign = slam || kind === "rising" ? -1 : 1;
    for (let i = 0; i <= n; i++) {
      const a = contour[max(0, i - 2)],
        b = contour[min(n, i + 2)],
        p = contour[i];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const inv = sign / max(0.001, Math.hypot(dx, dy));
      const radius = max(0.001, Math.hypot(p.u, p.v));
      const width = min(
        dash ? 1 : min(radius, slam ? 0.95 : 0.66),
        travel * 0.82,
      );
      // Ease into the perpendicular at the tail, where the wrist can
      // reverse direction and otherwise fold the first stroke over itself.
      const cross = dash ? 1 : 0.68 * (1 - clamp(i / (n * 0.32)));
      p.u = width * mix(p.u / radius, -dy * inv, cross);
      p.v = width * mix(p.v / radius, dx * inv, cross);
    }
    const width = dash
      ? 0.126
      : spin
        ? 0.37
        : slam
          ? 0.33
          : kind === "rising"
            ? 0.29
            : kind === "salute"
              ? 0.16
              : 0.31;
    // Each closed stroke has a needle tail, a forward-weighted belly and
    // a short chisel point. Offsetting the ends leaves slits of negative space.
    function stroke(
      from: number,
      to: number,
      center: number,
      half: number,
      color: string,
    ) {
      from = Math.round(from * n);
      to = Math.round(to * n);
      c.beginPath();
      for (let k = from; k <= 2 * to - from; k++) {
        const i = k <= to ? k : 2 * to - k;
        const f = (i - from) / (to - from);
        const p = contour[i];
        const taper = Math.sqrt(f) * (1 - f ** (slam ? 6 : 4));
        const d =
          width *
          taper *
          ((dash ? center - 0.44 : center) + (k <= to ? half : -half));
        const x = p.x + p.u * d,
          y = p.y + p.v * d;
        if (k === from) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
    c.save();
    c.globalAlpha *= decay * decay * peak;
    c.globalCompositeOperation = "source-over";
    const ink = crimson ? "#2a0619" : "#101328";
    stroke(0, 1, 0.42, 0.93, ink);
    stroke(0.1, 1, 0.42, 0.78, crimson ? "#df103b" : "#80dafa");
    stroke(0.2, 1, 0.31, 0.48, crimson ? "#ff5960" : "#d4f6ff");
    stroke(0.3, 1, 0.24, 0.32, "#fffef0");
    stroke(0, 0.7, -0.41, 0.092, ink);
    stroke(0.25, 0.9, 1.19, 0.095, ink);
    if (spin || slam) {
      stroke(0.05, 0.85, 1.57, 0.16, ink);
      stroke(0.2, 0.85, 1.55, 0.074, crimson ? "#ff5e53" : "#ebffff");
    }
    c.restore();
  }
  function flush(overlay?: OverlayFrame, flame?: Point) {
    cloth.flush(time);
    marks = overlay?.marks ?? [];
    spirit(overlay);
    const tip = drawing ? sword.path.at(-1) : undefined;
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
    // Keep the actual hand, blade and face legible through the cleave.
    for (const smear of slams) bladeTrail(smear);
    bladeTrail(sword);
    c.drawImage(
      layer,
      camera.left,
      -camera.top,
      camera.right - camera.left,
      camera.top - camera.bottom,
    );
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
    const lord = lordStance(clock);
    const kx = (0.759 * width - x) / size;
    place(king, lord, kx, 0, -0.14, foeSize / size, true, clock);
    footing(king.rig, kx, 0, foeSize / size, false, 0);
    // Keep the full wing span in the negative space between the fighters.
    const narrow = clamp((1.76 - width / height) / 0.44);
    const bx = (width * (0.486 + 0.083 * narrow) - x) / size;
    const span = (batSize / size) * (1 - 0.26 * narrow);
    // Where the blades cross, pass above the flames. The scene already
    // raises the bat on portrait screens to clear both weapons.
    const by = -batHeight / size - (width >= height ? 0.37 * narrow : 0);
    const flight = heroStance(idle, clock);
    flight.yaw = -1.06;
    place(bat, flight, bx, by, -0.22, span, true, clock);
    creature(bat.rig, 3, 0, clock, 0, false, 0);
    footing(bat.rig, bx, by, span, true, 0);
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
    sword.path.length = slams.length = 0;
    for (const list of models.values())
      for (const m of list) {
        lighting.reset(m.shader);
        cloth.reset(m.rig);
        m.stance = m.fall = undefined;
        if (m.smear) m.smear.path.length = 0;
        m.gait = undefined;
        m.combo = m.tell = undefined;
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
    r.offHand.quaternion
      .copy(r.hips.quaternion)
      .multiply(r.lumbar!.quaternion)
      .multiply(r.torso.quaternion)
      .multiply(r.offArm.quaternion)
      .multiply(r.offElbow.quaternion)
      .invert();
  if (kind === 3 || kind === 9 || (kind === 6 && bossId === 6)) {
    const beat = t * (kind === 3 ? 23 : kind === 9 ? 18 : 6);
    const flap = sin(beat) * (1 - fall);
    const opening = attack ? smoothFold(left) : 0;
    r.arm.rotation.set(0.72 * flap - opening, 0, 0);
    r.offArm.rotation.set(-r.arm.rotation.x, 0, 0);
    const fold =
      kind === 6
        ? -0.34 * cos(t * 18)
        : (0.32 * sin(beat - 1.27) + 0.24 * max(0, flap)) * (1 - fall);
    r.elbow.rotation.set(fold, 0, 0);
    r.offElbow.rotation.set(-fold, 0, 0);
    if (kind !== 6) {
      const wrist = 0.47 * sin(beat - 1.94) * (1 - fall) - 0.31 * opening;
      r.hand.rotation.set(wrist, 0, 0);
      r.offHand.rotation.set(-wrist, 0, 0);
    }
  }
}
function smoothFold(left: number) {
  return clamp(1 - left / 6) * 0.69;
}
