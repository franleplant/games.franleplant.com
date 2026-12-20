import {
  Matrix4,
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
import {
  createGlbActor,
  getLoadedGlbRig,
  preloadGlbModels,
} from "./glb-rig.ts";
import { bladeStrike, clamp, ease, mix, type Mark } from "./combat-fx.ts";
import {
  applyStance,
  createCutPitch,
  clothBatch,
  soleHeight,
  roadGait,
  roadStride,
  batBeat,
  diveWings,
  heroStance,
  lordStance,
  lordCutAge,
  recoilDuration,
  lordSettleDuration,
  monsterStance,
  wolfGait,
  wolfStrideFor,
  defeatStance,
  type MonsterFrame,
  type HeroFrame,
} from "./rig-motion.ts";
import { fps, fx, move } from "./sim.ts";
import {
  checkedTime,
  cutFlightTime,
  dashCounterTime,
  dashPhase,
  duelDashOffset,
  finisherTime,
  impactDuration,
  impactTremor,
  reactionTime,
} from "./hero-motion.ts";
import { groundLane, waveStep } from "./foes.ts";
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
  syncPose?: () => void;
  id: number;
  seen: number;
  lastTime: number;
  blockStart?: number;
  lastRun?: number;
  stance?: Stance;
  fall?: { base: Stance; start: number };
  smear?: Smear;
  soles?: Plant[];
  combo?: number;
  tell?: number;
  slamChain?: boolean;
  gait?: {
    distance: number;
    phase: number;
    run: number;
    clock: number;
    spread: number;
    lane: number;
    howl?: { end: number; pose: MonsterFrame["p"] };
  };
};
type Plant = {
  t: number;
  height: number;
  clearance: number;
  x: number;
  burst?: Point & { start: number; direction: number; strength: number };
};
// Unprojected, post-IK positions. Own the vectors so sub-frame samples
// survive the next pose on the same rig, including mirrored keepers.
export type BladeSample = { base: Vector3; tip: Vector3; t: number };
export function sampleBlade(r: Rig, t: number): BladeSample {
  return {
    base: r.weapon.getWorldPosition(new Vector3()),
    tip: r.tip.getWorldPosition(new Vector3()),
    t,
  };
}
type Sample = {
  world: BladeSample;
  frame: number;
  x: number;
  y: number;
  u: number;
  v: number;
  t: number;
};
type Socket = Point & { depth: number };
type Point = { x: number; y: number };
type Sweep =
  | "kesa"
  | "rising"
  | "spin"
  | "dash"
  | "slam"
  | "odachi"
  | "sickle"
  | "salute";
type Smear = {
  path: Sample[];
  kind: Sweep;
  crimson: boolean;
  start: number;
  peak: number;
  exposure?: { at: number; frame: number };
};
function newSmear(): Smear {
  return { path: [], kind: "kesa", crimson: false, start: 0, peak: 0 };
}

// The procedural club has a separate grip. The imported club is bound
// to the visual weapon bone, whose translation isn't driven by syncPose.
// Move just the iron after retargeting and restore it before pool reuse.
function dropKanabo(r: Rig, age: number, reduced: boolean) {
  const fall = clamp((age - 0.121) / 0.157);
  if (!fall) return;
  const club =
    r.root.getObjectsByProperty("name", "weapon").find((b) => b !== r.weapon) ??
    r.weapon.getObjectByName("kanaboGrip");
  if (!club?.parent) return;
  const parent = club.parent;
  const origin = club.position.clone();
  const rotation = club.quaternion.clone();
  const bounce = reduced ? 0 : sin(PI * clamp((age - 0.278) / 0.084));
  const target = new Vector3(-0.086, 0.094 + 0.045 * bounce, 0.26);
  // Cancel the mirrored stage transform before extracting a rotation.
  parent.updateWorldMatrix(true, false);
  const basis = new Matrix4()
    .copy(parent.matrixWorld)
    .invert()
    .multiply(r.root.matrixWorld);
  const aim = new Quaternion()
    .setFromRotationMatrix(new Matrix4().extractRotation(basis))
    .multiply(
      new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), PI - 0.28),
    )
    .multiply(
      new Quaternion().setFromAxisAngle(
        new Vector3(0, 0, 1),
        0.025 - 0.055 * bounce,
      ),
    );
  club.position.lerp(target.applyMatrix4(basis), fall * fall);
  club.quaternion.slerp(aim, fall);
  return () => {
    club.position.copy(origin);
    club.quaternion.copy(rotation);
  };
}
const exposureTime = 2 / 60;
// One release per action. Times are relative to the attack clock, speed
// is projected tip travel in hero heights per second.
const releases: Record<Sweep, [number, number, number]> = {
  kesa: [0.025, 0.042, 24],
  rising: [0.025, 0.042, 24],
  spin: [0.024, 0.042, 19],
  dash: [0.059, 0.13, 6],
  slam: [-0.024, 0, 20],
  odachi: [-0.016, 0.027, 18],
  sickle: [-0.05, 0.02, 6],
  salute: [0.548, 0.648, 3],
};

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
  void preloadGlbModels();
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
  const active: { model: Model; x: number; y: number }[] = [];
  const camera = new OrthographicCamera(-1, 4, 3, -0.5, 0.1, 45);
  camera.position.set(0, pitch * 20, rise * 20);
  camera.rotation.x = -elevation;
  const models = new Map<number, Model[]>();
  const point = new Vector3();
  const sword = newSmear();
  const enemyTrails: Smear[] = [];
  const arc: (Point & {
    u: number;
    v: number;
    distance: number;
    pressure: number;
    t: number;
  })[] = [];
  const contour = Array.from({ length: 65 }, () => ({
    x: 0,
    y: 0,
    u: 0,
    v: 0,
    pressure: 0,
  }));
  const pack: { model: Model; motion: MonsterFrame; tremor: number }[] = [];
  let marks: Mark[] = [];
  const risingCuts = new WeakMap<Mark, boolean>();
  const dashReturns = new WeakSet<Mark>();
  // Parry and seal break share the wound's socket. Resolve them here
  // before the lighting pass annotates the mark, including on a KO.
  function contactHold(mark?: Mark) {
    if (!mark || reduced) return 0;
    if (mark.kind === fx.hit) return impactDuration(mark);
    const paired = marks.findLast(
      (a) =>
        (a.kind === fx.break || a.kind === fx.parry) &&
        a.id === mark.id &&
        a.tick === mark.tick &&
        a.start === mark.start,
    );
    return max(
      impactDuration(mark, dashReturns.has(mark)),
      impactDuration(paired),
    );
  }
  function meleeContact(mark: Mark) {
    return (
      mark.target === 6 &&
      ((mark.keeper === 0 && mark.attack === move.slam) ||
        (mark.keeper === 2 &&
          (mark.attack === move.rush || mark.attack === move.feint)))
    );
  }
  const contactPoints = new WeakMap<Mark, Socket>();
  let roadRatio = 0;
  let boss: MonsterFrame | undefined;
  let drawing = false,
    frame = 0,
    time = 0;
  const shadow = roadShadow(c);
  // Enlarge only the two rigs. Keep the road, warning markers and the
  // full horizontal reaction distance in the original camera units.
  let duelScale = 1,
    duelWeight = 0,
    isolated = false;
  let direction = 1;
  // Keep the same road-space origin and reach markers through the KO.
  function keeperScale(id: number) {
    return duelScale * (id === 0 ? 1.11 : 1);
  }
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
    const dt = clamp((t - time) / 0.19);
    duelWeight = reduced
      ? Number(isolated)
      : clamp(duelWeight + (isolated ? dt : -dt));
    duelScale = 1 + 0.12 * duelWeight ** 2 * (3 - 2 * duelWeight);
    time = t;
    active.length = 0;
    boss = undefined;
    enemyTrails.length = 0;
    pack.length = 0;
    for (const actor of scene.children) actor.visible = false;
    // Switch an entire species between frames, before sampling a single
    // socket. The pool shares geometry but owns individual bone textures.
    for (const [key, pool] of models) {
      if (pool[0]?.syncPose) continue;
      const template = getLoadedGlbRig(key);
      if (!template) continue;
      const retired = new Set<SkinnedMesh["geometry"]>();
      for (const m of pool) {
        const mesh = m.rig.root.children.find(
          (node) => node instanceof SkinnedMesh,
        )!;
        mesh.removeFromParent();
        retired.add(mesh.geometry);
        mesh.skeleton.dispose();
        m.shader.dispose();
        Object.assign(m, createGlbActor(template, m));
        cloth.rebind(m.rig);
        // Different bind lengths must never bridge a single ribbon.
        if (key === 0) sword.path.length = 0;
        if (m.smear) m.smear.path.length = 0;
        m.lastTime = time;
      }
      for (const geometry of retired) geometry.dispose();
    }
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
  function procedural(pool: Model[], kind: number, bossId: number) {
    const rig = pool.length
      ? copyRig(pool[0].rig)
      : kind === 0
        ? createHero(cutPitch.engine)
        : kind === 6
          ? createKeeper(bossId, cutPitch.engine)
          : createEnemy(kind, cutPitch.engine);
    const mesh = rig.root.children.find((node) => node instanceof SkinnedMesh)!;
    return { rig, shader: mesh.material as ShaderMaterial };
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
      const template = getLoadedGlbRig(key);
      m = {
        ...(template
          ? createGlbActor(template)
          : procedural(pool, kind, bossId)),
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
      m.soles = undefined;
      if (m.smear) m.smear.path.length = 0;
      m.stance = undefined;
      m.blockStart = undefined;
      m.lastRun = undefined;
      m.fall = undefined;
      m.gait = undefined;
      m.combo = m.tell = undefined;
      m.slamChain = false;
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
        // Wing joints are sampled directly on the beat below.
        if (k === "lift" && m.rig.root.userData.enemy === 3) continue;
        if (plant && footChannels.has(k)) continue;
        p[k] = mix(prev[k], p[k], f);
      }
    }
    m.lastTime = time;
    m.stance = p;
  }
  function socket(b: Rig["foot"] | Rig["tip"]): Socket {
    return projectSocket(b.getWorldPosition(point));
  }
  function projectSocket(point: Vector3): Socket {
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
    tremor = 0,
  ) {
    const r = m.rig;
    if (!r.root.parent) scene.add(r.root);
    r.root.visible = true;
    const dir = flipped ? -1 : 1;
    const scale = size / r.height;
    r.root.scale.set(dir * scale, scale, scale);
    r.root.rotation.y = p.yaw * dir;
    r.root.position.set(x, (-y + pitch * z) / rise, z);
    applyStance(r, p, clock, cutPitch, tremor / scale);
    cloth.queue(r, p, clock);
    active.push({ model: m, x, y: y - size * 0.53 });
    const u = m.shader.uniforms;
    u.pixel.value = (camera.right - camera.left) / layer.width;
    u.flash.value = reduced ? 0.52 * flash : flash;
    u.embers.value.set(1, 0.54, 0.22);
    u.dissolve.value = fade;
    u.frost.value = ice ? 1 : 0;
    u.split.value = 0;
    if (u.clock) u.clock.value = clock;
  }
  // Measure the lowest point on the rolling sole after IK. A contact
  // needs a preceding swing, so a held squat cannot emit another puff.
  function footfall(
    model: Model,
    index: number,
    at: Point,
    height: number,
    size: number,
    clock: number,
    scroll: number,
  ) {
    const soles = (model.soles ??= []);
    const x = at.x + scroll;
    const last = soles[index];
    if (!last || clock < last.t || clock - last.t > 0.1) {
      soles[index] = { t: clock, height, clearance: height, x };
      return;
    }
    const heavy = model.rig.root.userData.keeper === 0;
    if (clock > last.t) {
      const dt = clock - last.t;
      const speed = (last.height - height) / dt;
      if (height <= 0.009) {
        if (last.clearance > 0.02 && speed > 0.08) {
          // Eject grit in the direction of the sweep. A vertical landing
          // splits outward from the two feet, including on mirrored rigs.
          const dx = (x - last.x) / (size * dt);
          const facing = Math.sign(model.rig.root.scale.x);
          const direction =
            abs(dx) > 0.48 ? Math.sign(dx) : index ? facing : -facing;
          last.burst = {
            x,
            y: at.y,
            start: clock,
            direction,
            strength:
              (heavy ? 1.15 : 0.84) *
              (0.45 + 0.55 * clamp(speed / 2.6 + last.clearance)),
          };
        }
        last.clearance = 0;
      } else last.clearance = max(last.clearance, height);
      last.t = clock;
      last.x = x;
      last.height = height;
    }
    const puff = last.burst;
    if (!puff) return;
    const u = (clock - puff.start) / (heavy ? 0.185 : 0.135);
    if (u >= 1) {
      last.burst = undefined;
      return;
    }
    const spread = 1 - (1 - u) ** 3;
    const scale = size * puff.strength;
    c.save();
    c.translate(puff.x - scroll, puff.y);
    c.scale(scale * puff.direction, scale);
    c.globalAlpha *= 0.84 * (1 - u * u);
    // A flat pressure stroke and two broken tufts. Leave negative space
    // between the clods and keep their ballistic arcs below the shin.
    for (let i = 0; i < 3; i++) {
      const dx = (0.18 + i * 0.076) * spread;
      const dy = i ? (i === 1 ? 0.098 : 0.057) * (1 - (1 - 1.45 * u) ** 2) : 0;
      const w = (i ? 0.041 : 0.102) * (1 - u);
      const h = (i ? 0.027 : 0.013) * (1 - u);
      c.beginPath();
      c.moveTo(dx - w, -dy);
      c.quadraticCurveTo(dx, -dy - h, dx + 0.6 * w, -dy - 1.6 * h);
      c.lineTo(dx + w, -dy);
      c.lineTo(dx + 0.14 * w, -dy + 0.35 * h);
      c.closePath();
      c.fillStyle = i === 1 ? "#efb477" : "#ffe4ad";
      c.fill();
    }
    c.restore();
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
    steps?: { model: Model; clock: number; scroll: number },
  ) {
    const floor = depth;
    const lift = max(0, floor - y);
    // Some jumps are animated in the pelvis instead of the stage root.
    const elevation =
      lift + max(0, r.hips.position.y - 0.48) * Math.abs(r.root.scale.y);
    const floating = air || lift > 0.001;
    const f =
      (1 - fade) / (1 + elevation * 1.32 + elevation * elevation * 0.68);
    // Keep the cast within the road lane. A high flyer retains a small
    // dense core beneath the chest and a longer, offset wing silhouette.
    const cast = (direction * 0.83) / (1 + 1.48 * elevation);
    const spread = 0.105 / (1 + 1.76 * elevation);
    // The camera's Z projection already accounts for each foot's lane.
    // Remove the root elevation (including jumps) before casting to stone.
    function project(b: Rig["foot"] | Rig["tip"]) {
      b.getWorldPosition(point);
      const h = max(0, (point.y - r.root.position.y) * rise + lift);
      return {
        x: point.x + cast * h,
        y: floor + (point.z - r.root.position.z) * pitch + h * spread,
      };
    }
    const pelvis = project(r.hips);
    const head = project(r.head);
    const penumbra = min(size * 0.047, elevation * 0.044);
    if (floating) {
      const chest = project(r.torso);
      const core = { x: mix(x, chest.x, 0.37), y: mix(floor, chest.y, 0.46) };
      shadow(core, chest, size * 0.066 + penumbra, f * 0.72);
      if (air) {
        for (const [shoulder, elbow, wrist] of [
          [r.arm, r.elbow, r.hand],
          [r.offArm, r.offElbow, r.offHand],
        ]) {
          const joint = project(elbow);
          shadow(project(shoulder), joint, size * 0.064 + penumbra, f * 0.63);
          shadow(joint, project(wrist), size * 0.033 + penumbra, f * 0.46);
        }
      }
    }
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
          x: point.x + cast * height,
          y: floor + (point.z - r.root.position.z) * pitch + height * spread,
          height: height / size,
          pressure: clamp(1 - height / (size * 0.048)),
        };
      }
      const heel = contact(-0.037),
        arch = contact(0.019),
        toe = contact(wolf ? 0.123 : 0.091);
      shadow(heel, toe, size * 0.041 + penumbra, f * 0.46);
      shadow(heel, arch, size * 0.024, f * 0.95 * heel.pressure);
      shadow(arch, toe, size * 0.02, f * 0.93 * toe.pressure);
      shadow(heel, toe, size * 0.011, f * 0.83 * arch.pressure);
      if (steps && !reduced) {
        const { model, clock, scroll } = steps;
        const low = heel.height < toe.height ? heel : toe;
        footfall(
          model,
          ankle === r.foot ? 0 : 1,
          arch,
          low.height,
          size,
          clock,
          scroll,
        );
      }
    }
    if (wolf) return;
    const grip = project(r.hand),
      tip = project(r.tip);
    if (Math.hypot(grip.x - tip.x, grip.y - tip.y) > 0.12 * size)
      shadow(grip, tip, size * 0.034, f * 0.28);
  }
  // Use the complete pack before solving the paws. Compare unshifted
  // positions so draw order cannot move a neighbour twice.
  function spaceWolf(motion: MonsterFrame, model: Model, blend: number) {
    const { p, e, fraction } = motion;
    const gait = model.gait!;
    let rear = p.x,
      crowd = 0,
      push = 0;
    for (const { motion: other } of pack) {
      if (other === motion || other.e.kind !== 2) continue;
      if (other.e.move === move.howl) rear = max(rear, other.p.x);
      const gap = p.x - other.p.x;
      const near = clamp((1.37 - abs(gap)) / 0.65);
      crowd = max(crowd, near);
      push += near * Math.sign(gap || e.id - other.e.id);
    }
    // The captain and escorts keep their order through the shared tell.
    // Loose pairs give each other room along their existing lanes.
    const escort =
      e.move === move.howl &&
      e.slot > 0 &&
      (e.leader || (e.open && motion.incoming < 0.4));
    const rank = escort || (e.leader && e.move === move.howl);
    // Leave room for the last mane at the right edge on portrait screens.
    const room = clamp((camera.right - rear) / 0.54);
    const spread = rank
      ? crowd * mix((e.slot - 2.5) * 0.085, (e.slot - 1) * 0.183, room)
      : 0.21 * max(-1, min(1, push));
    const depth = p.depth ?? groundLane(e);
    const lane =
      crowd * (rank ? (e.slot % 2 ? 0.126 : -0.098) : Math.sign(depth) * 0.094);
    gait.spread = mix(gait.spread, spread, blend);
    gait.lane = mix(gait.lane, lane, blend);
    const approach = clamp((p.x - 0.73) / (rank ? 0.51 : 0.82));
    // Hold the two ranks through takeoff. Converge on the captain's
    // contact first, then let the rear pair finish their longer bounds.
    const clear = escort
      ? 1
      : e.tell
        ? clamp((e.tell - fraction) / 10)
        : clamp((motion.incoming - 0.15) / 0.18);
    const weight = approach * clear * clear * (3 - 2 * clear);
    const dx = gait.spread * weight,
      dy = gait.lane * weight;
    if (!dx && !dy) return p;
    // A depth shift projects to the same vertical offset as the floor.
    model.rig.root.position.x += dx;
    model.rig.root.position.z += dy / pitch;
    const light = active.find((actor) => actor.model === model)!;
    light.x += dx;
    light.y += dy;
    return { ...p, x: p.x + dx, y: p.y + dy, depth: depth + dy };
  }
  // The runner supplies the interpolated road position after the foes
  // have been queued. Use that sample for both biped and wolf contacts.
  function plantFeet(f: HeroFrame) {
    const scroll = f.stride * f.pace * 0.94;
    for (const { model, motion, tremor } of pack) {
      const { e, prev, time: clock } = motion;
      const wolf = e.kind === 2;
      const moving =
        !e.tell && !e.stun && !e.retreat && !e.open && (!prev || prev.x > e.x);
      const fresh = !model.gait;
      const gait = (model.gait ??= {
        phase:
          wolf && e.leader
            ? (e.leader * 0.381966 + 0.25 * e.slot) % 1
            : (e.id * 0.381966) % 1,
        distance: -motion.p.x - scroll,
        clock,
        run: Number(moving),
        spread: 0,
        lane: 0,
      });
      const dt = max(0, clock - gait.clock);
      if (wolf && e.slot && e.leader && e.tell && e.move === move.howl)
        model.gait.howl = {
          end: clock + (e.tell - motion.fraction) / fps,
          pose: motion.p,
        };
      const p = wolf
        ? spaceWolf(motion, model, fresh ? 1 : 1 - exp(-dt * 16))
        : motion.p;
      const distance = -p.x - scroll;
      if (dt && moving) {
        const stride = wolf ? wolfStrideFor(e.id) : roadStride(e.kind);
        gait.phase += (distance - gait.distance) / (p.size * stride);
      }
      gait.distance = distance;
      gait.clock = clock;
      gait.run = mix(gait.run, Number(moving), 1 - exp(-dt * 24));
      if (!wolf) {
        roadGait(model.rig, model.stance!, gait.phase, cutPitch.engine);
        footing(
          model.rig,
          model.rig.root.position.x,
          p.y,
          p.size,
          false,
          p.depth ?? groundLane(e),
        );
        continue;
      }
      const launch = e.tell
        ? clamp(
            1 - (e.tell - motion.fraction) / (e.move === move.howl ? 15 : 10),
          )
        : 1 - clamp(motion.incoming / 0.19);
      wolfGait(
        model.rig,
        model.stance!,
        gait.phase,
        gait.run,
        launch,
        0,
        cutPitch.engine,
        e.id,
        tremor / model.rig.root.scale.y,
      );
      footing(
        model.rig,
        model.rig.root.position.x,
        p.y,
        p.size,
        false,
        p.depth ?? groundLane(e),
        0,
        true,
      );
    }
  }
  function between(a: Socket, b: Socket, t: number): Socket {
    return {
      x: mix(a.x, b.x, t),
      y: mix(a.y, b.y, t),
      depth: mix(a.depth, b.depth, t),
    };
  }
  // Both fighters are posed in separate render lanes. Close only the
  // depth gap along the orthographic view ray at the actual steel socket.
  // This leaves the projected feet, gameplay distances and shadows fixed.
  function meetBlade(hero: Rig, edge: Rig, target: Socket, weight: number) {
    const a = socket(edge.weapon),
      b = socket(edge.tip);
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const u = clamp(
      ((target.x - a.x) * dx + (target.y - a.y) * dy) /
        max(1e-6, dx * dx + dy * dy),
    );
    const point = between(a, b, u);
    const gap = Math.hypot(point.x - target.x, point.y - target.y);
    const amount = weight * (1 - ease((gap - 0.095) / 0.16));
    const shift =
      (target.depth - point.depth) * amount * (edge === hero ? 1 : -1);
    hero.root.position.y += pitch * shift;
    hero.root.position.z += rise * shift;
  }
  function hero(f: HeroFrame, size = duelScale, menu = false) {
    plantFeet(f);
    // All visible foes have been posed. Use the same fractional tell
    // for the live guard and every intermediate blade sample.
    if (!menu && !reduced) {
      const threat =
        boss && boss.e.tell && !boss.e.stun
          ? clamp(1 - (boss.e.tell - boss.fraction) / max(1, boss.e.windup))
          : 0;
      f = { ...f, threat, road: !boss };
    }
    const m = acquire(0, 0, -1);
    // Restore the road lane before interpolating sub-frame trail samples.
    m.rig.root.position.y += ((0.57 - m.rig.root.position.z) * pitch) / rise;
    m.rig.root.position.z = 0.57;
    // The simulation reports the next windup in four whole ticks.
    // Interpolate the coil on the stage clock before sampling its joints.
    if (f.windup) {
      const ticks = time * fps;
      const fraction = ticks - Math.floor(ticks + 1e-7);
      f = { ...f, windup: clamp(f.windup - (1 - fraction) / 4) };
      // The sprite lifts its whole cel for the turning windup. The rig
      // lifts just the free knee so the driving toe stays on the road.
      if (f.combo === 2 && f.cut >= 0.345 && f.dash < 0 && !f.spell && !f.block)
        f.y = 0;
    }
    const dash = f.dash >= 0,
      slash = f.cut >= -0.125 && f.cut < 0.35;
    if (dash && !reduced) {
      const start = time - f.dash;
      const evade = marks.findLast(
        (mark) =>
          mark.kind === fx.evade &&
          mark.tick >= start - 1e-6 &&
          mark.start <= time,
      );
      // Store the event on the dash clock so sub-frame blade samples
      // see the same tuck and release as the displayed skeleton.
      if (evade) f = { ...f, evadeAt: evade.start - start };
    }
    // The scene supplies the jump as a half sine. Retain its target
    // height, holding the travelling root together with the sword arm.
    // Keep the mark through recovery so the passing foot can finish
    // drawing back even after the extra contact hold has expired.
    const cutMark =
      !reduced &&
      !dash &&
      slash &&
      f.cut >= 0 &&
      marks.find(
        (mark) =>
          (mark.kind === fx.finish || mark.kind === fx.cut) &&
          !mark.order &&
          mark.damage &&
          mark.target &&
          abs(mark.tick - (time - f.cut)) < 1e-5,
      );
    const cutAge = cutMark
      ? finisherTime(
          f.cut,
          cutMark.start - cutMark.tick,
          f.combo === 3,
          contactHold(cutMark),
        )
      : f.cut;
    const flight = cutFlightTime(cutAge, f.combo === 3 || f.riposte);
    if (
      flight !== f.cut &&
      !dash &&
      !f.spell &&
      !f.block &&
      f.stagger >= 0.135
    ) {
      const height =
        f.y < 0 ? sin((PI * flight) / 0.255) / sin((PI * f.cut) / 0.255) : 1;
      const follow = (age: number) =>
        ease(age / 0.05) * (1 - ease((age - 0.1) / 0.18));
      f = {
        ...f,
        x: f.x + 0.17 * (follow(flight) - follow(f.cut)),
        y: f.y * height,
      };
    }
    // Let the knee finish unloading after the block indicator clears.
    const block =
      f.block &&
      marks.findLast(
        (mark) =>
          mark.kind === fx.hit &&
          !mark.damage &&
          time >= mark.start &&
          time - mark.start < 0.148,
      );
    if (f.block) {
      if (block) m.blockStart = block.start;
      else m.blockStart ??= time;
    } else if (m.blockStart !== undefined && time - m.blockStart >= 0.221)
      m.blockStart = undefined;
    if (f.run && !reduced) m.lastRun = time;
    else if (
      menu ||
      dash ||
      slash ||
      f.windup ||
      f.block ||
      f.spell ||
      f.stagger < 0.135 ||
      (m.lastRun !== undefined && time - m.lastRun >= 0.38)
    )
      m.lastRun = undefined;
    const stopAge =
      !f.run && m.lastRun !== undefined ? time - m.lastRun : undefined;
    const blockHold = block ? contactHold(block) : 0;
    const blockAge =
      m.blockStart === undefined
        ? undefined
        : reactionTime(time - m.blockStart, blockHold, 0.148);
    const struck =
      f.stagger < 0.27
        ? marks.findLast(
            (mark) =>
              mark.kind === fx.hit &&
              mark.damage &&
              abs(time - mark.start - f.stagger) < 1e-5,
          )
        : undefined;
    const hold = contactHold(struck);
    const stagger = reactionTime(f.stagger, hold, 0.135);
    // Dash can counter halfway across the road. Check the attack clip
    // on arrival of the return hit and leave travel and landing live.
    const counter =
      dash &&
      !reduced &&
      marks.findLast(
        (mark) =>
          mark.kind === fx.riposte &&
          mark.tick >= time - f.dash - 1e-6 &&
          mark.target &&
          mark.damage,
      );
    const at = counter ? counter.start - (time - f.dash) : 1;
    const counterHold = counter ? contactHold(counter) : 0;
    // A return arriving after the vault has already unfolded checks
    // only the target. Always finish the tuck before touchdown.
    const dashCut = (age: number) =>
      counter ? dashCounterTime(age, at, counterHold) : age;
    const duel =
      dash && !reduced
        ? models.get(102)?.find((actor) => actor.seen === frame)
        : undefined;
    const pass = duel ? duelDashOffset(f.dash, f.x, roadRatio) : 0;
    // Match the first victim of this swing, including a killing blow.
    // Aim Kesa through the belt, the rising cut through the upper ribs
    // and the airborne finisher through the lower trunk.
    const incoming = block || struck;
    const outgoing = dash
      ? counter
      : slash &&
        !f.spell &&
        !f.block &&
        (cutMark ||
          marks.find(
            (mark) =>
              mark.kind === fx.riposte &&
              mark.flight !== undefined &&
              abs(time - f.cut - mark.flight) < 1e-5,
          ));
    const hit = incoming ?? (outgoing || undefined);
    const other =
      hit && active.find(({ model }) => model.id === hit.id)?.model.rig;
    let target: Socket | undefined;
    let contactWeight = 0;
    if (hit && other && !menu) {
      const age = time - hit.start;
      if (incoming && meleeContact(hit)) {
        contactWeight = 1 - ease((age - contactHold(hit)) / 0.054);
        if (f.block) {
          const grip = socket(other.weapon);
          const tip = socket(other.tip);
          // At duel scale the Lord's hilt can already be over the lead
          // knee. Catch the strong of the blade in front of the mask.
          const cross = (grip.x - 0.24 * size) / max(0.01, grip.x - tip.x);
          target = between(
            grip,
            tip,
            hit.attack === move.slam ? 0.33 : max(0.082, min(0.19, cross)),
          );
          f = {
            ...f,
            contact: {
              ...target,
              size,
              weight: contactWeight,
              overhead: hit.attack === move.slam,
            },
          };
        }
      } else if (!incoming) {
        const returning = hit.kind === fx.riposte;
        const heavy = f.combo === 3;
        const end = contactHold(hit);
        const onset = dash ? age : cutAge - 0.036;
        contactWeight =
          clamp(1 + onset / (dash ? 0.026 : 0.011)) *
          (1 - ease((age - end) / 0.036));
        // Latch the first displayed contact, even when a display frame
        // straddles the tick. The edge should never chase a recoil.
        target = contactPoints.get(hit);
        if (!target) {
          target = between(
            socket(other.hips),
            socket(other.neck ?? other.head),
            returning ? 0.74 : heavy ? 0.16 : f.combo === 2 ? 0.85 : 0.42,
          );
          // At the end of the stride the point bites the facing plate.
          // Ease from a deep cut to the surface before either arm locks.
          if (
            !dash &&
            (hit.keeper === 0 || hit.keeper === 2) &&
            abs(hit.target) === 6
          )
            target.x -= min(0.105 * size, max(0, target.x - 1.28 * size));
          if (age >= 0) contactPoints.set(hit, target);
        }
        if (returning && !dash) {
          f = { ...f, riposte: true };
          if (!heavy && !f.y && target.x < 1.58 * size)
            f.riposteTarget = {
              ...target,
              impact: hit.start - hit.flight!,
              hold: end,
            };
        }
        // A late vault or a distant travelling return is a ranged hit.
        const distance = (target.x - f.x - pass) / size;
        contactWeight *=
          clamp((distance - 0.23) / 0.18) * clamp((1.66 - distance) / 0.12);
        if (
          !f.riposteTarget &&
          (dash ? contactWeight > 0 : target.x < 1.58 * size)
        )
          f = { ...f, contact: { ...target, size, weight: contactWeight } };
      }
    }
    const p = heroStance(
      {
        ...f,
        cut: cutAge,
        blockAge,
        stopAge,
        hitMove: struck?.attack,
        stagger,
        dashCut: dashCut(f.dash),
        counterAge: counter ? f.dash - at : undefined,
        lowPass: !!duel,
      },
      reduced
        ? 0
        : hold
          ? time + (stagger - f.stagger)
          : time + (cutAge - f.cut),
      menu,
      cutPitch,
    );
    if (duel) {
      // Clear the full armoured silhouette, including the scaled duel
      // close-up. The inverted mask hangs below the hips at mid-vault.
      const height = duel.rig.height * duel.rig.root.scale.y;
      f = {
        ...f,
        x: f.x + pass,
        y: f.y - (height - 1.07) * dashPhase(f.dash).vault,
      };
    }
    const cutting =
      slash &&
      !f.spell &&
      !f.block &&
      f.stagger >= 0.135 &&
      // Finish the ink before the blade doubles back towards the body.
      f.cut >= -0.018 &&
      f.cut <= 0.036 + exposureTime;
    const salute =
      f.victory !== undefined && f.victory > 0.521 && f.victory < 0.712;
    const kind = dash
      ? "dash"
      : salute
        ? "salute"
        : f.combo === 3
          ? "spin"
          : f.combo === 2
            ? "rising"
            : "kesa";
    drawing =
      !reduced &&
      !menu &&
      (dash
        ? f.dash >= 0.056 - exposureTime && f.dash <= 0.246
        : cutting || salute);
    // A two-frame cut can turn through its entire crest between displays.
    // Sample the actual joints before placing the live rig. Only
    // the final pose enters the scene, lighting, cloth and gameplay sockets.
    const dt = time - m.lastTime;
    if (
      drawing &&
      (dash || cutting) &&
      !salute &&
      m.stance &&
      dt > 0 &&
      dt <= 0.08
    ) {
      const r = m.rig;
      const x = r.root.position.x,
        y = r.root.position.y;
      // End the interval exactly on the apex even when a display step
      // straddles it. Never feed the return swing into the ribbon.
      const age = dash ? f.dash : f.cut;
      const start = max(age - dt, dash ? 0.056 - exposureTime : -0.018);
      const end = min(age, dash ? 0.246 : 0.036);
      // The final wrist turn covers most of the arc in 16 ms. Double
      // density there and keep the longer dash pass at 240 Hz.
      const hz = !dash && end > 0.02 ? 480 : 240;
      // Split the dash at launch so both the wrist release and the
      // travelling cut share the same exact steel position.
      const apex = dash && start < 0.056 ? min(end, 0.056) : end;
      const before = Math.ceil((apex - start) * hz - 1e-7);
      const after = Math.ceil((end - apex) * hz - 1e-7);
      const previousScale = r.root.scale.y;
      for (let i = 1; i <= before + after; i++) {
        if (i === before + after && end === age) break;
        const at =
          i <= before
            ? mix(start, apex, i / before)
            : mix(apex, end, (i - before) / after);
        const ago = age - at;
        const fwd = 1 - ago / dt;
        const cut = dash ? f.cut - ago : at;
        // On an airborne cut the root also stops at contact. Interpolate
        // up to that instant instead of spreading the jump over the hold.
        const travel =
          !dash && f.y < 0 ? (at - age + dt) / (end - age + dt) : fwd;
        r.root.scale.setScalar(mix(previousScale, size / r.height, fwd));
        if (dash && start < 0.056 && end >= 0.056) {
          const push = clamp((at - 0.056) / max(1e-7, end - 0.056));
          const load = clamp((at - start) / (0.056 - start));
          r.root.position.x = x * (1 - load) + f.x * push;
          r.root.position.y = (pitch * 0.57 - f.y * push) / rise;
        } else {
          r.root.position.x = mix(x, f.x, travel);
          r.root.position.y = mix(y, (-f.y + pitch * 0.57) / rise, travel);
        }
        const sample = heroStance(
          {
            ...f,
            cut,
            dash: dash ? at : -1,
            dashCut: dashCut(at),
            counterAge: counter ? time - ago - counter.start : undefined,
            contact: f.contact && {
              ...f.contact,
              weight: min(
                f.contact.weight,
                dash && counter
                  ? clamp(1 + (time - ago - counter.start) / 0.026)
                  : clamp((at - 0.025) / 0.011),
              ),
            },
            lowPass: !!duel,
            x: r.root.position.x,
            y: pitch * 0.57 - rise * r.root.position.y,
          },
          time - ago,
          false,
          cutPitch,
        );
        r.root.rotation.y = sample.yaw;
        applyStance(r, sample, time - ago, cutPitch);
        record(sword, kind, time - age, r, f.fury, time - ago);
      }
    }
    damp(
      m,
      p,
      f.stagger < 0.135 ||
        f.block ||
        f.spell ||
        dash ||
        (slash && f.cut <= 0.19)
        ? 0
        : slash
          ? 77
          : f.run || stopAge !== undefined
            ? 51
            : 24,
      f.run || dash || slash || (stopAge ?? 0) >= 0.055,
    );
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
      0,
      false,
      block
        ? impactTremor(time - block.start, blockHold)
        : impactTremor(f.stagger, hold),
    );
    if (other && contactWeight) {
      if (target) meetBlade(m.rig, m.rig, target, contactWeight);
      else if (incoming)
        meetBlade(
          m.rig,
          other,
          socket(incoming.attack === move.slam ? m.rig.offKnee : m.rig.torso),
          contactWeight,
        );
    }
    footing(
      m.rig,
      f.x,
      f.y,
      size,
      false,
      0,
      0,
      false,
      menu
        ? undefined
        : { model: m, clock: time, scroll: f.stride * f.pace * 0.94 },
    );
    const tip = socket(m.rig.tip);
    const hand = socket(m.rig.hand);
    if (drawing && (dash || salute || f.cut <= 0.036)) {
      record(
        sword,
        kind,
        time - (dash ? f.dash : salute ? f.victory! : f.cut),
        m.rig,
        f.fury,
      );
    } else if (menu || f.block || f.spell || f.stagger < 0.135)
      sword.path.length = 0;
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
    return {
      tip,
      hand,
      palm: socket(m.rig.offHand),
      bladeSamples: bladeSamples(),
    };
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
  // Sample the release on the same controls as the displayed keeper.
  // Interpolate only stage travel. Posing between ticks recovers the
  // wrist lever and the true tip path even across a 30 Hz contact frame.
  function sampleRelease(
    m: Model,
    motion: MonsterFrame,
    age: number,
    y: number,
    kind: "slam" | "odachi",
  ) {
    const dt = time - m.lastTime;
    if (!m.stance || dt <= 0 || dt > 0.08 || age < -0.085 || age >= dt) return;
    const { e, p, time: clock } = motion;
    const r = m.rig;
    const x0 = r.root.position.x;
    const y0 = r.root.position.y;
    const y1 = (-y + pitch * r.root.position.z) / rise;
    const source = kind === "slam" && e.move !== move.slam ? motion.prev : e;
    if (!source) return;
    const trail = (m.smear ??= newSmear());
    const start = max(age - dt, -0.085);
    const end = min(age, 0);
    const steps = Math.ceil((end - start) * 240 - 1e-7);
    for (let i = 1; i <= steps; i++) {
      if (i === steps && end === age) break;
      const t = i === steps ? end : mix(start, end, i / steps);
      const ago = age - t;
      const f = 1 - ago / dt;
      const x = mix(x0, p.x, f);
      const height = mix(y0, y1, f);
      const tell =
        source.move === move.wave
          ? source.tell - motion.fraction + ago * fps
          : -t * fps;
      const sample = monsterStance({
        ...motion,
        time: clock - ago,
        fraction: 0,
        incoming: t === 0 ? 0 : Infinity,
        e: { ...source, tell },
        p: { ...p, x, y: pitch * r.root.position.z - rise * height },
      });
      r.root.position.set(x, height, r.root.position.z);
      r.root.rotation.y = -sample.yaw;
      applyStance(r, sample, clock - ago, cutPitch);
      record(trail, kind, time - age, r, true, time - ago);
    }
  }
  function foe(motion: MonsterFrame) {
    if (motion.e.kind === 6) boss = motion;
    // Pass the displayed height into the stride and floor constraints too.
    if (motion.e.kind === 6)
      motion = {
        ...motion,
        p: { ...motion.p, size: motion.p.size * keeperScale(motion.bossId) },
      };
    // Stagger mixed ranks along the road, fading out before melee.
    // Feed the displayed position to the stride solver and shadow too.
    const kind = motion.e.kind;
    if (!motion.e.leader && (kind === 1 || kind === 2 || kind === 4)) {
      const p = motion.p;
      const spread = clamp((p.x - 0.88) / 0.86);
      const offset = kind === 4 ? 0.102 : kind === 2 ? -0.094 : -0.022;
      motion = {
        ...motion,
        p: { ...p, x: p.x + offset * spread * spread * (3 - 2 * spread) },
      };
    }
    const { e, time: clock, bossId, locked } = motion;
    const m = acquire(e.kind, bossId, e.id);
    // Only the captain receives a hit mark. Carry the shared tell into
    // each escort's landing after the simulation releases the formation.
    const howl = m.gait?.howl;
    if (
      kind === 2 &&
      e.slot &&
      e.move === move.howl &&
      !e.tell &&
      e.open &&
      howl &&
      clock >= howl.end &&
      clock - howl.end < 0.4
    ) {
      // Losing the leader also removes the escort's perspective scale
      // and road lane. Change both as the paws come down together.
      const incoming = clock - howl.end;
      const f = clamp(incoming / (0.16 + 0.03 * e.slot));
      const settle = f * f * (3 - 2 * f);
      const live = motion.p;
      const lane = live.depth ?? groundLane(e);
      const depth = mix(howl.pose.depth ?? lane, lane, settle);
      motion = {
        ...motion,
        incoming,
        p: {
          ...live,
          depth,
          x: mix(howl.pose.x, live.x, settle),
          y: live.y + depth - lane,
          size: mix(howl.pose.size, live.size, settle),
        },
      };
    }
    const p = motion.p;
    const lord = e.kind === 6 && bossId === 2;
    const reactionEnd = recoilDuration + (lord ? lordSettleDuration : 0);
    // The seal can absorb all damage from a cut or Tide. Animate the
    // contact without starting a damage flash.
    const guarded = marks.findLast(
      (a) =>
        a.id === e.id &&
        a.target > 0 &&
        (a.kind === fx.parry ||
          (lord && (a.kind === fx.tide || bladeStrike(a.kind)))) &&
        !a.damage &&
        time >= a.start &&
        time - a.start < min(motion.wound, reactionEnd),
    );
    const wound = guarded ? time - guarded.start : motion.wound;
    const lunge =
      lord && !locked
        ? marks.find(
            (a) =>
              a.id === e.id &&
              a.target === 6 &&
              bladeStrike(a.kind) &&
              a.start > time &&
              a.start - time < 0.14,
          )
        : undefined;
    // Wounds are scheduled ahead of their visual contact. Match by
    // timestamp so a later hit can never change the current reaction.
    const mark =
      guarded ??
      (wound < reactionEnd
        ? marks.findLast(
            (a) =>
              a.id === e.id &&
              a.target > 0 &&
              a.damage &&
              a.kind !== fx.hit &&
              abs(time - a.start - wound) < 1e-5,
          )
        : undefined);
    // A chain value belongs to the counter system and clears on impact.
    // Count visual windups per actor so the clip survives that transition.
    if (e.tell > (m.tell ?? 0)) m.combo = ((m.combo ?? 0) % 3) + 1;
    m.tell = e.tell;
    // The simulation keeps the preceding move for just one tick. Finish
    // the Oni's knee compression even if a wave starts on that very tick.
    m.slamChain =
      bossId === 0 &&
      e.kind === 6 &&
      waveStep(e, motion.fraction) < 1 &&
      (motion.prev?.move === move.slam || !!m.slamChain);
    const hold = contactHold(mark);
    const reaction = reactionTime(wound, hold, 0.29);
    const tremor = impactTremor(wound, hold);
    // A chained wave replaces the preceding melee move on the hit tick.
    // Match the attacker by id even when incoming now refers to the wave.
    const blow =
      !reduced && !locked && e.kind === 6
        ? marks.findLast(
            (a) =>
              a.id === e.id &&
              a.kind === fx.hit &&
              time >= a.start &&
              time - a.start < 0.31 &&
              meleeContact(a),
          )
        : undefined;
    const chainedBlow = blow && e.move === move.wave && e.tell;
    const elapsed = chainedBlow
      ? (e.windup - e.tell + motion.fraction) / fps
      : motion.incoming;
    // The pinned kanabo supplies its own hold. Let the knees keep
    // absorbing the landing during hit-stop, including a chained wave.
    const poseAge =
      blow && !(bossId === 0 && blow.attack === move.slam)
        ? checkedTime(
            elapsed,
            0,
            chainedBlow ? 0.15 : 0.29,
            impactDuration(blow),
          )
        : elapsed;
    const delay = elapsed - poseAge;
    // On a counter the interrupted attack still supplies the base of the
    // recoil. Hold that base with the wound until the armour starts moving.
    // Winter Seal has already stopped locomotion. Only the wound clock
    // advances there, so a shatter can check without rewinding the gait.
    const recoilDelay =
      !locked && hold && wound <= motion.incoming ? wound - reaction : 0;
    const poseMotion = {
      ...motion,
      time: locked ? clock : clock - (hold ? wound - reaction : delay),
      wound: reaction,
      // A short cut may have just two ticks of warning. Scale the
      // gather to that interval so it starts from the current pose.
      approach: lunge
        ? clamp((lunge.start - time) / min(0.14, lunge.start - lunge.tick))
        : undefined,
      landed: blow?.attack,
      clashAge: lord && blow ? elapsed : undefined,
      incoming: chainedBlow ? motion.incoming : max(0, poseAge - recoilDelay),
      fraction: chainedBlow
        ? poseAge * fps - (e.windup - e.tell)
        : motion.fraction,
      hit: mark,
      risingCut: mark && risingCuts.get(mark),
      combo: m.combo,
      slamChain: m.slamChain,
    };
    const q = monsterStance(poseMotion);
    // Apply Tide after sampling the road stride. Keep its displacement
    // out of the simulation and the next stride's distance clock.
    const x = p.x + q.knockback * p.size;
    const cutAge = lordCutAge(motion);
    const odachi = cutAge !== undefined;
    // The sprite's rush and wave arcs include a hop. The armoured rig
    // crosses on its soles and retains the simulation's actual leap.
    const grounded = odachi || (e.kind === 6 && bossId === 2 && e.retreat);
    const y = grounded && !e.leap ? 0 : p.y;
    const hit =
      (e.tell && e.tell - motion.fraction < 7) || motion.incoming < 0.15;
    const keeperStep = e.kind === 6 && (bossId === 0 || bossId === 2);
    const plant =
      (e.move === move.slam &&
        !e.tell &&
        motion.incoming <= (e.kind === 6 && bossId === 0 ? 0.45 : 0.15)) ||
      (keeperStep && !e.tell && !e.stun && !e.retreat && !e.open);
    const slam =
      (e.move === move.slam && e.kind === 6 && bossId === 0) || m.slamChain;
    const chained = e.move === move.wave && motion.prev?.move === move.slam;
    const cut = odachi && !chained;
    const age = chained
      ? (e.windup - e.tell + motion.fraction) / fps
      : (cutAge ??
        (e.tell ? (motion.fraction - e.tell) / fps : motion.incoming));
    if (!reduced && !locked && (cut || slam))
      sampleRelease(m, motion, age, y, cut ? "odachi" : "slam");
    damp(
      m,
      q,
      locked ||
        odachi ||
        slam ||
        lunge ||
        wound < 0.29 ||
        (lord && mark?.kind === fx.tide) ||
        mark?.breaksSeal ||
        mark?.kind === fx.riposte
        ? 0
        : hit
          ? 88
          : 27,
      plant,
    );
    const depth = p.depth ?? groundLane(e);
    const z = depth / pitch - (e.kind === 6 ? 0.02 : 0.06);
    place(
      m,
      q,
      x,
      y,
      z,
      p.size,
      true,
      clock,
      clamp(1 - motion.wound * 10.5) ** 2 * 0.88,
      0,
      locked,
      tremor,
    );
    if (e.kind === 2) {
      pack.push({ model: m, motion: poseMotion, tremor });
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
      poseMotion.time,
      e.tell - motion.fraction,
      !!e.tell,
      0,
      reduced ? 0 : e.id,
    );
    if (e.kind === 3) diveWings(m.rig, q);
    const air = p.sprite === 2 || p.sprite === 4;
    if (
      !air &&
      !keeperStep &&
      !e.tell &&
      !e.stun &&
      !e.retreat &&
      !e.open &&
      motion.incoming >= (odachi ? 0.52 : 0.31) &&
      (!motion.prev || motion.prev.x > e.x)
    ) {
      pack.push({ model: m, motion: poseMotion, tremor });
    } else {
      m.gait = undefined;
      footing(
        m.rig,
        x,
        y,
        p.size,
        air,
        depth,
        0,
        false,
        keeperStep ? { model: m, clock, scroll: 0 } : undefined,
      );
    }
    const tip = socket(m.rig.tip);
    const sickle =
      e.kind === 1 && e.move === move.slash && !(e.leader && e.slot);
    if (!reduced && !locked && (e.kind === 6 || e.kind === 4 || sickle)) {
      if (
        (cut || sickle || e.move === move.slam || chained) &&
        age >= (cut ? -0.08 : -0.085) &&
        age <= (cut || slam ? 0 : 1 / fps)
      ) {
        const trail = (m.smear ??= newSmear());
        record(
          trail,
          cut ? "odachi" : sickle ? "sickle" : "slam",
          time - age,
          m.rig,
          true,
        );
      }
      if (m.smear?.path.length) enemyTrails.push(m.smear);
    }
    return tip;
  }
  function defeated(mark: Mark, clock: number, locked: boolean) {
    const pose = mark.pose!;
    const m = acquire(-mark.target, mark.keeper ?? 0, mark.id);
    const rig = m.rig;
    const start = m.fall?.base ?? m.stance ?? heroStance(idle, time);
    const age = time - mark.start;
    const hold = contactHold(mark);
    const fallAge = checkedTime(age, 0, 0.36, hold);
    const impact = defeatStance(
      mark,
      start,
      hold ? mark.start + fallAge : time,
      risingCuts.get(mark),
      reduced,
    );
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
    m.fall ??= { base: start, start: mark.start };
    const { p, x, y, flash, dissolve } = impact;
    if (dissolve >= 1) return;
    const size =
      mark.target === -6
        ? pose.size * keeperScale(mark.keeper ?? 0)
        : pose.size;
    const depth = pose.depth ?? 0;
    const z = depth / pitch - (mark.target === -6 ? 0.02 : 0.06);
    place(
      m,
      p,
      x,
      y,
      z,
      size,
      true,
      time,
      (hold ? min(flash, clamp(1 - age * 12)) : flash) * 0.88,
      dissolve,
      false,
      impactTremor(age, hold),
    );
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
        (m.gait?.run ?? 0) * (1 - clamp((fallAge - 0.037) / 0.138)),
        0,
        clamp((fallAge - 0.074) / 0.223),
        cutPitch.engine,
        m.id,
        impactTremor(age, hold) / rig.root.scale.y,
      );
    else
      creature(
        rig,
        -mark.target,
        mark.keeper ?? 0,
        mark.start + fallAge,
        0,
        false,
        clamp(fallAge * 5),
        reduced ? 0 : mark.id,
      );
    footing(
      rig,
      x,
      y,
      size,
      pose.sprite === 2 || pose.sprite === 4,
      depth,
      dissolve,
      mark.target === -2,
    );
  }
  // Only samples emitted this frame are live. The fading projected ink
  // may outlast them for two frames, without re-exposing stale positions.
  function bladeSamples(id = -1): readonly BladeSample[] {
    let trail: Smear | undefined;
    if (id === -1) trail = sword;
    else {
      for (const pool of models.values()) {
        trail = pool.find((m) => m.id === id && m.seen === frame)?.smear;
        if (trail) break;
      }
    }
    return (
      trail?.path.filter((s) => s.frame === frame).map((s) => s.world) ?? []
    );
  }
  function record(
    smear: Smear,
    kind: Sweep,
    start: number,
    rig: Rig,
    crimson: boolean,
    at = time,
  ) {
    const world = sampleBlade(rig, at);
    const tip = projectSocket(world.tip);
    const hand = projectSocket(world.base);
    const path = smear.path;
    const last = path.at(-1);
    if (
      !last ||
      kind !== smear.kind ||
      at < last.t ||
      at - last.t > 0.08 ||
      abs(start - smear.start) > 0.018
    ) {
      path.length = 0;
      smear.peak = 0;
      smear.exposure = undefined;
    } else if (at === last.t) path.pop();
    smear.kind = kind;
    smear.start = start;
    smear.crimson = crimson;
    while (
      path.length > 1 &&
      (path[1].t <= at - exposureTime || path.length >= 24)
    )
      path.shift();
    const prev = path.at(-1);
    const step = prev ? Math.hypot(tip.x - prev.x, tip.y - prev.y) : 0;
    if (prev) {
      const speed = step / (at - prev.t);
      // Latch once, on the fast pass through contact. Earlier velocity
      // peaks on the pickup and a fast return must not flash a second edge.
      const age = at - start;
      const [open, close, speedGate] = releases[kind];
      if (age >= open && age <= close && speed >= speedGate)
        smear.exposure ??= { at: time, frame };
      // Keep velocity available for the scarf after the ink expires.
      const threshold = kind === "salute" ? 2 : kind === "rising" ? 3 : 5;
      smear.peak = max(
        clamp((speed - threshold) / (threshold * 1.7)),
        smear.peak * exp(-27 * (at - prev.t)),
      );
    }
    path.push({
      frame,
      world,
      ...tip,
      u: hand.x,
      v: hand.y,
      t: at,
    });
  }

  // Work entirely inside the recorded strip between the two sockets.
  function bladeTrail(smear: Smear) {
    const { path, kind, crimson, peak } = smear;
    if (path.length < 2) return;
    const head = path.at(-1)!;
    const spin = kind === "spin",
      slam = kind === "slam",
      dash = kind === "dash";
    // Cap both elapsed time and presented frames, including 120 Hz displays.
    const exposure = smear.exposure;
    const exposed =
      exposure &&
      frame - exposure.frame < 2 &&
      time >= exposure.at &&
      time - exposure.at < exposureTime - 1e-6;
    const decay = 1 - (time - head.t) / exposureTime;
    if (decay <= 0 || time < head.t) {
      path.length = 0;
      return;
    }
    // Gate the entire cut, including the ink outline. Keep collecting
    // samples for scarf inertia after the two presented frames expire.
    if (!exposed) return;
    if (peak < 0.045) return;

    let count = 0,
      travel = 0;
    // Measure speed on each short section of the tip path. The brush
    // thins as the edge stops even if an earlier sample was very fast.
    const fullSpeed = releases[kind][2] * 3;
    function sample(x: number, y: number, u: number, v: number, t: number) {
      let pressure = 0;
      if (count) {
        const last = arc[count - 1];
        const step = Math.hypot(x - last.x, y - last.y);
        const speed = step / max(1e-6, t - last.t);
        pressure = Math.sqrt(clamp((speed - fullSpeed * 0.065) / fullSpeed));
        last.pressure = count === 1 ? pressure : (last.pressure + pressure) / 2;
        travel += step;
      }
      const p = (arc[count++] ??= {
        x: 0,
        y: 0,
        u: 0,
        v: 0,
        distance: 0,
        pressure: 0,
        t: 0,
      });
      p.t = t;
      p.pressure = pressure;
      p.x = x;
      p.y = y;
      p.u = u - x;
      p.v = v - y;
      p.distance = travel;
    }
    // Confine the graphic silhouette to the fast part of the actual arc.
    // Keep the older pickup out of the rising cut's change of direction.
    const cutoff = max(
      time - exposureTime,
      smear.start + releases[kind][0] - 0.012,
    );
    if (cutoff >= head.t) return;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      // Clip the oldest arc continuously instead of shedding whole frames.
      const start = max(0, (cutoff - a.t) / (b.t - a.t));
      if (start >= 1) continue;
      if (!count)
        sample(
          mix(a.x, b.x, start),
          mix(a.y, b.y, start),
          mix(a.u, b.u, start),
          mix(a.v, b.v, start),
          mix(a.t, b.t, start),
        );
      sample(b.x, b.y, b.u, b.v, b.t);
    }
    if (travel < (slam || spin ? 0.28 : 0.075)) return;

    // Space the brush by distance, keeping its inner edge aimed at the
    // moving grip. A thrust needs a transverse wake.
    // Limit long sweeps to the final section of the tip path. This also
    // bounds the dash wake when a dropped frame spans half the arena.
    const span = min(travel, dash ? 0.45 : slam || spin ? 0.79 : 0.64);
    const n = contour.length - 1;
    let j = 1;
    for (let i = 0; i <= n; i++) {
      const d = travel - span * (1 - i / n);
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
      p.pressure = mix(a.pressure, b.pressure, f);
    }
    // The outer edge is the sampled point. Cut back along the projected
    // steel so a foreshortened blade also narrows the ink. Only the thrust
    // needs a wake transverse to the path of its point.
    for (let i = 0; i <= n; i++) {
      const p = contour[i];
      if (dash) {
        const a = contour[max(0, i - 1)],
          b = contour[min(n, i + 1)];
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const scale =
          min(0.034, travel * 0.09) / max(0.001, Math.hypot(dx, dy));
        p.u = -dy * scale;
        p.v = dx * scale;
      } else {
        const scale = min(
          slam || spin ? 0.126 : kind === "salute" ? 0.058 : 0.105,
          min(0.078, travel * 0.21) / max(0.001, Math.hypot(p.u, p.v)),
        );
        p.u *= scale;
        p.v *= scale;
      }
    }
    // Taper the inner edge to the measured tip at both ends.
    function stroke(
      from: number,
      to: number,
      outer: number,
      inner: number,
      color: string,
    ) {
      from = Math.round(from * n);
      to = Math.round(to * n);
      c.beginPath();
      for (let k = from; k <= 2 * to - from; k++) {
        const i = k <= to ? k : 2 * to - k;
        const f = (i - from) / (to - from);
        const p = contour[i];
        const u = i / n;
        const taper = p.pressure * 1.76 * u * (1 - u ** (slam ? 6 : 4));
        const edge = (outer + inner) / 2 - (dash ? 0.5 : 0);
        const half =
          (inner - outer) *
          0.5 *
          (from ? min(1, 6 * f) : 1) *
          (to === n ? 1 : min(1, 6 * (1 - f)));
        const d = taper * (edge + (k <= to ? -half : half));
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
    c.globalAlpha *=
      decay * decay * peak * (frame === exposure.frame ? 1 : 0.55);
    c.globalCompositeOperation = "source-over";
    const ink = crimson ? "#2a0619" : "#101328";
    // A split tail leaves a sliver of the road between the bristles.
    stroke(0, 1, 0, 0.83, ink);
    stroke(0.04, 0.57, 0.94, 1.08, ink);
    stroke(0.62, 0.88, 0.89, 0.97, ink);
    stroke(0.08, 1, 0.075, 0.69, crimson ? "#ef303b" : "#80dafa");
    stroke(0.23, 1, 0.11, 0.37, "#fffef0");
    c.restore();
  }
  function flush(overlay?: OverlayFrame, flame?: Point) {
    // The complete roster arrives after posing. Set the next frame's
    // scale here so hero, keeper and trail samples always agree.
    const enemies = overlay?.s.enemies;
    isolated =
      !!enemies &&
      (enemies.length === 1
        ? enemies[0].kind === 6
        : !enemies.length &&
          overlay.marks.some(
            (m) => m.target === -6 && m.pose && time - m.start < 0.92,
          ));
    cloth.flush(time);
    roadRatio = overlay?.ratio ?? 0;
    // Both regular sword lines emit fx.cut. Remember the hero's combo
    // on issue, before delayed contacts or another swing change it.
    if (overlay)
      for (const mark of overlay.marks) {
        if (mark.kind === fx.cut && !risingCuts.has(mark))
          risingCuts.set(mark, overlay.s.combo === 2);
        if (
          mark.kind === fx.riposte &&
          overlay.casts.some(
            (cast) =>
              cast.kind === fx.dash &&
              mark.tick >= cast.start &&
              mark.tick - cast.start < 15 / fps - 1e-6,
          )
        )
          dashReturns.add(mark);
      }
    marks = overlay?.marks ?? [];
    spirit(overlay);
    const tip = drawing ? sword.path.at(-1) : undefined;
    lighting.gather(overlay, flame ?? tip);
    const restore: (() => void)[] = [];
    for (const { model, x, y } of active) {
      model.syncPose?.();
      if (model.fall && model.rig.root.userData.keeper === 0) {
        const reset = dropKanabo(model.rig, time - model.fall.start, reduced);
        if (reset) restore.push(reset);
      }
      lighting.apply(model.shader, x, y);
    }
    lighting.reflect();
    // Drop inactive rigs from Three's matrix traversal. Active actors stay
    // attached between frames and geometry remains cached by species.
    for (let i = scene.children.length - 1; i >= 0; i--) {
      const actor = scene.children[i];
      if (!actor.visible) scene.remove(actor);
    }
    renderer.render(scene, camera);
    for (const reset of restore) reset();
    // Keep the actual hand, blade and face legible through the cleave.
    for (const smear of enemyTrails) bladeTrail(smear);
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
    m.syncPose?.();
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
    _batHeight: number,
    _batSize: number,
  ) {
    // Give the flaming point room past the lead boot on square and
    // portrait screens. Keep the wide composition on landscape.
    const narrow = clamp((1.64 - width / height) / 0.54);
    const x = width * (0.273 - 0.031 * narrow);
    begin(width, height, x, floor, size, t);
    c.save();
    c.translate(x, floor);
    c.scale(size, size);
    hero(idle, 1.04, true);
    const king = acquire(6, 2, -2);
    const clock = reduced ? 0 : t;
    const lord = lordStance(clock);
    const kx = ((0.759 + 0.023 * narrow) * width - x) / size;
    place(king, lord, kx, 0, -0.14, foeSize / size, true, clock);
    footing(king.rig, kx, 0, foeSize / size, false, 0);
    const tip = socket(king.rig.tip),
      hilt = socket(king.rig.hand);
    flush(undefined, {
      x: mix(hilt.x, tip.x, 0.47),
      y: mix(hilt.y, tip.y, 0.47),
    });
    c.restore();
  }
  function clear() {
    duelScale = 1;
    duelWeight = 0;
    isolated = false;
    drawing = false;
    marks = [];
    pack.length = 0;
    sword.path.length = enemyTrails.length = 0;
    for (const list of models.values())
      for (const m of list) {
        lighting.reset(m.shader);
        cloth.reset(m.rig);
        m.stance = m.fall = undefined;
        m.soles = undefined;
        m.blockStart = undefined;
        m.lastRun = undefined;
        if (m.smear) m.smear.path.length = 0;
        m.gait = undefined;
        m.combo = m.tell = undefined;
        m.slamChain = false;
      }
  }
  return {
    available: () => !context.isContextLost(),
    warm,
    begin,
    hero,
    foe,
    bladeSamples,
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
  id = 0,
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
    const beat = kind === 3 ? batBeat(t, id) : t * (kind === 9 ? 18 : 6);
    const flap = sin(beat) * (1 - fall);
    const opening = attack ? smoothFold(left) : 0;
    r.arm.rotation.set((kind === 3 ? 0.96 : 0.72) * flap - opening, 0, 0);
    r.offArm.rotation.set(-r.arm.rotation.x, 0, 0);
    const fold =
      kind === 6
        ? -0.34 * cos(t * 18)
        : (0.32 * sin(beat - 1.27) + 0.24 * max(0, flap)) * (1 - fall);
    r.elbow.rotation.set(fold, 0, 0);
    r.offElbow.rotation.set(-fold, 0, 0);
    if (kind !== 6) {
      const wrist =
        (kind === 3 ? 0.61 : 0.47) * sin(beat - 1.94) * (1 - fall) -
        0.31 * opening;
      r.hand.rotation.set(wrist, 0, 0);
      r.offHand.rotation.set(-wrist, 0, 0);
    }
    if (kind === 3 && fall) {
      // The outside wing resists for a beat, then both wrists tuck.
      for (const s of [1, -1]) {
        const shoulder = s > 0 ? r.arm : r.offArm;
        const elbow = s > 0 ? r.elbow : r.offElbow;
        const wrist = s > 0 ? r.hand : r.offHand;
        const tuck = clamp((fall - (s > 0 ? 0 : 0.18)) / 0.76);
        shoulder.rotateY(-s * 1.35 * tuck);
        shoulder.rotateX(s * 0.55 * tuck);
        elbow.rotateY(-s * 1.7 * tuck);
        wrist.rotateY(-s * 1.5 * tuck);
      }
    }
  }
}
function smoothFold(left: number) {
  return clamp(1 - left / 6) * 0.69;
}
