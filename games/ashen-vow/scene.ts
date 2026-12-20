import oniAtlas from "./oni.webp";
import { inkBackdrop, inkContact, sunSide } from "./stage-light.ts";
import { modelStage, roadShadow } from "./model-stage.ts";
import type { HeroFrame } from "./rig-motion.ts";
import { overlays } from "./overlays.ts";
import { spectral } from "./spectral.ts";
import { cameraMove, framing } from "./stage-camera.ts";
import { battleMist, terrain } from "./terrain.ts";
import keeperAtlas from "./keeper-cels.webp";
import { keeperCel, keeperSprites } from "./keeper-cels.ts";
import huntAtlas from "./hunt.webp";
import ritesAtlas from "./rites.webp";
import {
  enemyPose,
  recoverPose,
  visibleBoss,
  waveStep,
  impactAge,
} from "./foes.ts";
import stepAtlas from "./footwork.webp";
import { heroCels } from "./hero-cels.ts";
import {
  clipArc,
  cutFlightTime,
  cutTime,
  finisherTime,
  impactDuration,
  imminentSwing,
  tideTime,
  spellPose,
  dashPose,
  type Cast,
} from "./hero-motion.ts";
import cinderAtlas from "./cinders.webp";
import fallen from "./defeat.webp";
import cutAtlas from "./katana.webp";
import elementAtlas from "./elements.webp";
import hero from "./hero.webp";
import horde from "./horde.webp";
import attack from "./attack.webp";
import maple from "./maples.webp";
import pass from "./pass.webp";
import dusk from "./dusk.webp";
import snow from "./snow.webp";
import rain from "./rain.webp";
import fireflies from "./fireflies.webp";
import aurora from "./aurora.webp";
import rime from "./rime.webp";
import mirror from "./mirror.webp";
import eclipse from "./eclipse.webp";
import { landmark } from "./landmarks.ts";
import { breakSeal } from "./requiem.ts";
import {
  fps,
  fx,
  move,
  gate as gateDistance,
  type State,
  type Enemy,
} from "./sim.ts";

import {
  canvasArt,
  impactTrack,
  clamp,
  ease,
  mix,
  type Mark,
  type Pose,
  colors,
  gold,
  orange,
  aqua,
  jade,
} from "./combat-fx.ts";

const { cos, sin, PI, min, max, abs } = Math;
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const reduced = motionPreference.matches;
const tau = PI * 2;
const bladeContact = 0.036;
const touchdown = 0.255;
const groundStrike = (attack?: number) =>
  attack === move.slam || attack === move.wall;
type SceneMark = Mark & { chipTotal?: number; slamX?: number };
function load(url: string) {
  const img = new Image();
  img.src = url;
  return img;
}
function surface(w: number, h: number) {
  const node = document.createElement("canvas");
  node.width = w;
  node.height = h;
  return node.getContext("2d")!;
}
// Sprite rectangles use half-resolution atlas coordinates. Some capes, flames
// and sword tips extend past a cell, so clip along the gutter once at load.
function sprite(
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  outline?: number[],
) {
  const c = surface(w * 2, h * 2);
  if (outline) {
    c.beginPath();
    for (let i = 0; i < outline.length; i += 2)
      c.lineTo(2 * (outline[i] - x), 2 * (outline[i + 1] - y));
    c.closePath();
    c.clip();
  }
  c.drawImage(img, -2 * x, -2 * y);
  return c.canvas;
}
function white(sprite: HTMLCanvasElement) {
  const c = surface(sprite.width, sprite.height);
  c.drawImage(sprite, 0, 0);
  c.globalCompositeOperation = "source-in";
  c.fillStyle = "#fffada";
  c.fillRect(0, 0, sprite.width, sprite.height);
  return c.canvas;
}
// Registration and scale align the mask and grounded foot across the cels.
const cutSize = [0.726, 0.97, 0.808, 0.852, 0.86, 0.855];
const cutAnchor = [0.59, 0.452, 0.42, 0.602, 0.42, 0.65];
function sheet(
  atlas: HTMLImageElement,
  cells: [number, number, number, number][],
) {
  return cells.map((rect) => sprite(atlas, ...rect));
}

async function art() {
  const environment = terrain();
  const [props, effect, coals, ...skies] = [
    maple,
    elementAtlas,
    cinderAtlas,
    pass,
    dusk,
    snow,
    rain,
    fireflies,
    aurora,
    rime,
    mirror,
    eclipse,
  ].map(load);
  await Promise.all(
    [props, effect, coals, ...skies].map((img) => img.decode()),
  );
  const elements = sheet(effect, [
    [0, 4, 249, 245],
    [250, 21, 265, 211],
    [516, 0, 252, 254],
    [0, 275, 254, 213],
    [296, 256, 161, 234],
    [484, 280, 284, 205],
  ]);
  const cinders = sheet(coals, [
    [0, 0, 248, 250],
    [249, 0, 264, 250],
    [514, 0, 254, 250],
    [0, 296, 260, 172],
    [262, 256, 239, 241],
    [503, 253, 265, 245],
  ]);
  return {
    elements,
    cinders,
    landscape: await environment,
    skies,
    tree: sprite(
      props,
      0,
      0,
      640,
      504,
      [0, 0, 640, 0, 640, 196, 322, 202, 327, 504, 0, 504],
    ),
    gate: sprite(props, 322, 203, 291, 291),
    lamp: sprite(props, 619, 174, 148, 319),
  };
}

// Do not decode and retain hundreds of painted animation cels on devices
// with WebGL. The same fallback can be loaded on a lost graphics context.
async function painted(c: CanvasRenderingContext2D) {
  const heroArt = heroCels();
  const [fox, a, b, ko, stroke, demon, foot, keepers, hunt, rites] = [
    hero,
    horde,
    attack,
    fallen,
    cutAtlas,
    oniAtlas,
    stepAtlas,
    keeperAtlas,
    huntAtlas,
    ritesAtlas,
  ].map(load);
  await Promise.all(
    [fox, a, b, ko, stroke, demon, foot, keepers, hunt, rites].map((img) =>
      img.decode(),
    ),
  );
  const poses = [
    sprite(fox, 9, 266, 184, 227),
    sprite(fox, 231, 263, 196, 229),
    sprite(fox, 457, 321, 311, 169),
  ];
  const foes = [
    [sprite(a, 23, 51, 202, 152), sprite(b, 42, 0, 170, 225)],
    [sprite(a, 238, 20, 262, 180), sprite(b, 237, 41, 266, 166)],
    [
      sprite(a, 500, 12, 264, 190),
      sprite(
        b,
        527,
        28,
        222,
        203,
        [527, 28, 749, 28, 749, 231, 668, 231, 608, 210, 527, 213],
      ),
    ],
    [
      sprite(
        a,
        0,
        209,
        218,
        289,
        [0, 209, 218, 209, 213, 306, 205, 318, 217, 371, 218, 498, 0, 498],
      ),
      sprite(
        b,
        0,
        284,
        272,
        216,
        [0, 284, 214, 284, 218, 392, 272, 440, 272, 500, 0, 500],
      ),
    ],
    [
      sprite(
        a,
        211,
        242,
        248,
        244,
        [
          211, 242, 459, 242, 458, 435, 406, 469, 414, 486, 219, 486, 217, 371,
          207, 318, 214, 306,
        ],
      ),
      sprite(
        b,
        219,
        273,
        287,
        219,
        [219, 273, 506, 273, 506, 492, 284, 492, 219, 383],
      ),
    ],
  ];
  const cuts = sheet(stroke, [
    [15, 71, 191, 168],
    [249, 28, 260, 213],
    [515, 70, 249, 173],
    [15, 262, 188, 197],
    [239, 264, 268, 192],
    [508, 280, 226, 215],
  ]);
  const defeated = sheet(ko, [
    [29, 40, 210, 189],
    [261, 14, 248, 227],
    [540, 48, 205, 172],
    [0, 269, 254, 235],
    [255, 259, 230, 237],
  ]);
  foes.forEach((pair, i) => pair.push(defeated[i]));
  const steps = sheet(foot, [
    [9, 21, 211, 212],
    [255, 20, 212, 213],
    [512, 20, 218, 210],
    [4, 278, 216, 216],
    [254, 254, 209, 241],
    [506, 253, 181, 240],
  ]);
  foes[3].push(
    ...sheet(demon, [
      [23, 25, 214, 228],
      [297, 32, 194, 224],
      [561, 6, 188, 217],
      [3, 303, 237, 189],
      [241, 300, 269, 186],
      [536, 277, 232, 214],
    ]),
  );
  foes[1].push(
    ...sheet(hunt, [
      [16, 48, 220, 156],
      [256, 42, 244, 186],
      [516, 24, 252, 202],
    ]),
  );
  foes[0].push(
    ...sheet(hunt, [
      [36, 286, 195, 203],
      [251, 288, 233, 182],
      [493, 289, 269, 168],
    ]),
  );
  foes[4].push(
    ...sheet(rites, [
      [42, 54, 170, 192],
      [252, 0, 202, 247],
      [460, 55, 308, 166],
    ]),
  );
  foes[3].push(
    ...sheet(rites, [
      [15, 255, 211, 247],
      [238, 255, 232, 246],
      [538, 271, 212, 230],
    ]),
  );
  return {
    skills: await heroArt,
    keeper: keeperSprites(c, keepers),
    poses,
    steps,
    cuts,
    foes,
    flashes: foes.map((pair) => pair.map(white)),
  };
}

export async function scene(
  canvas: HTMLCanvasElement,
  rigBytes: Uint8Array<ArrayBuffer>,
) {
  const c = canvas.getContext("2d", { alpha: false })!;
  const v = canvasArt(c, reduced);
  const impacts = impactTrack(reduced);
  const mist = battleMist(c);
  const layers = overlays(c, v, reduced);
  const spirit = spectral(c, v, reduced);
  const models = modelStage(c, reduced, rigBytes);
  function rendererMode() {
    const active = models?.available() ?? false;
    const mode = active ? "webgl" : "canvas";
    if (canvas.dataset.renderer !== mode) {
      canvas.dataset.renderer = mode;
      (window as Window & { __ashenRenderer?: typeof mode }).__ashenRenderer =
        mode;
    }
    return active;
  }
  let skeletal = rendererMode();
  let bossId = 0,
    escort = false,
    frozenTicks = 0;
  const { glow, ellipse, ring, star } = v;
  const fallback = skeletal ? undefined : painted(c);
  const assets = art();
  if (skeletal) models!.warm();
  const { cinders, elements, landscape, skies, tree, gate, lamp } =
    await assets;
  let sprites = await fallback;
  let loadingSprites = false;
  function ready() {
    skeletal = rendererMode();
    if (skeletal || sprites) return true;
    if (!loadingSprites) {
      loadingSprites = true;
      void painted(c).then((art) => {
        sprites = art;
      });
    }
    return false;
  }
  let w = 1,
    h = 1,
    floor = 1,
    unit = 1,
    body = 1,
    ox = 1,
    portrait = true,
    minLabelSize = 0;
  let marks: SceneMark[] = [];
  let casts: Cast[] = [];
  let lastCut = -100,
    transition = -100,
    hurt = -100,
    heavyHit = -100,
    combo = 0,
    reach = 1,
    attackY = 0;
  let previousFrame: State | undefined;
  let roadStart = 0,
    roadDelta = 0,
    runGrip = 0,
    heroRunning = false;
  type Step = { x: number; lift: number };
  const planted: Step = { x: 0, lift: 0 };
  let approach:
    | {
        from: Step;
        to: Step;
        start: number;
        impact: number;
        preview: boolean;
      }
    | undefined;
  let departing: { image: HTMLCanvasElement; scroll: number } | undefined;
  function resize() {
    const dpr = min(
      2.75,
      devicePixelRatio,
      2160 / max(canvas.clientWidth, canvas.clientHeight),
    );
    w = canvas.width = Math.round(canvas.clientWidth * dpr);
    h = canvas.height = Math.round(canvas.clientHeight * dpr);
    portrait = h > w;
    const compact = !portrait && canvas.clientHeight <= 520;
    floor = h * (portrait ? 0.66 : compact ? 0.675 : 0.704);
    ox = w * (portrait ? 0.212 : 0.218);
    unit = (w * 0.782) / 685;
    body = compact
      ? min(h * 0.245, w * 0.145)
      : min(h * 0.21, w * (portrait ? 0.232 : 0.148));
    minLabelSize = (12 * dpr) / body;
  }
  resize();
  function reset() {
    models?.clear();
    bossId = frozenTicks = 0;
    lastCut = transition = -100;
    departing = undefined;

    marks = [];
    impacts.reset();
    casts = [];
    hurt = heavyHit = -100;
    combo = 0;
    reach = 1;
    attackY = 0;
    approach = undefined;
    previousFrame = undefined;
    roadStart = roadDelta = runGrip = 0;
    heroRunning = false;
  }
  function draw(
    img: CanvasImageSource & { width: number; height: number },
    x: number,
    y: number,
    size: number,
    dir = 1,
    anchor = 0.5,
  ) {
    const width = (size * img.width) / img.height;
    if (dir === 1) c.drawImage(img, x - anchor * width, y - size, width, size);
    else {
      c.save();
      c.translate(x, y);
      c.scale(-1, 1);
      c.drawImage(img, -anchor * width, -size, width, size);
      c.restore();
    }
  }
  const imprint = roadShadow(c);
  let direction = 1;
  function shadow(x: number, size: number, y = floor, height = 0) {
    const f = 1 / (1 + (height / size) * 2);
    imprint(
      { x, y },
      { x: x + direction * (size * 0.48 + height * 0.31), y: y - size * 0.102 },
      size * 0.105 + height * 0.04,
      f * 0.62,
    );
    if (height > size * 0.15) return;
    for (const side of [-1, 1]) {
      const foot = x + side * size * 0.115;
      imprint(
        { x: foot - size * 0.077, y },
        { x: foot + size * 0.086, y },
        size * 0.041,
        f * 0.72,
      );
    }
  }
  function scenery(
    stageIndex: number,
    scroll: number,
    t: number,
    menu: boolean,
  ) {
    // Each circuit changes the panorama and keeps the area's props and particles.
    const area = stageIndex % skies.length;
    direction = -sunSide(area);
    const index = stageIndex % 3;
    const bg = skies[area];
    if (area >= 6) {
      landmark(c, bg, area, w, h, scroll, reduced ? 0 : t, v);
    } else {
      const skyH = max(floor * 1.08, w * 0.5628);
      const skyW = (skyH * bg.width) / bg.height;
      const stretch = skyW - w;
      const drift = menu ? 0 : 0.19 * sin(scroll * 0.00048);
      const pan = portrait ? 0.37 + drift : 0.47 + drift;
      c.drawImage(bg, -stretch * pan, (floor - skyH) * 0.11, skyW, skyH);
    }
    // The procession of shrine gates, trees and lamps moves independently of
    // the distant panorama and the stone course under the runner's feet.
    const span = max(w * 1.16, h * 0.85);
    const treeH = min(w * 0.49, h * 0.58);
    if (menu) {
      draw(tree, w * 0.036, floor, treeH * 1.06, 1, 0.22);
      draw(tree, w * 0.967, floor, treeH * 0.74, -1, 0.22);
    } else if (area < 6) {
      const offset = scroll * unit * 0.41;
      const first = Math.floor(offset / span);
      for (let j = first - 1; j <= first + 1; j++) {
        const x = j * span - offset;
        const variation = 0.84 + 0.135 * sin(j * 43.13);
        if (index !== 2) {
          c.globalAlpha = index === 1 ? 0.45 : 0.77;
          draw(tree, x, floor, treeH * variation, j % 2 ? -1 : 1, 0.22);
        }
        if (j % 3 !== 1 || index === 2) {
          c.globalAlpha = 0.54;
          draw(gate, x + span * 0.56, floor, treeH * 0.75 * variation);
        }
        c.globalAlpha = 1;
      }
      const step = span * (index === 1 ? 0.45 : 0.84);
      for (let x = -(scroll * unit * 0.78) % step; x < w + step; x += step) {
        const lx = x + 0.08 * w;
        const base = floor - body * 0.3;
        draw(lamp, lx, base, treeH * 0.25);
        if (index === 1)
          glow(
            lx,
            base - treeH * 0.15,
            treeH * (0.106 + 0.012 * sin(t * 6)),
            orange,
          );
      }
    }
    landscape(c, {
      w,
      h,
      floor,
      body,
      scroll: scroll * unit,
      t,
      stageIndex,
      menu,
      reduced,
    });
    // Floating leaves in front and distant specks behind the combat plane.
    for (let j = 0; j < 32; j++) {
      const r = (j * 89.7) % 1;
      const k = reduced ? 0 : t;
      const x =
        ((((j * 0.618 -
          k * (0.032 + r * 0.049) -
          scroll * 0.00017 +
          sin(j + k) * 0.022) %
          1) +
          1) %
          1) *
        w;
      const f = (j * 0.373 + k * (0.046 + r * 0.064)) % 1;
      const y = (area === 8 ? 1 - f : f) * floor;
      c.save();
      c.translate(x, y);
      c.rotate(j + k * 2.6);
      const s = body * (0.008 + 0.019 * r);
      c.fillStyle =
        area === 7
          ? j % 2
            ? "#ffd2f8"
            : "#c3a0ff"
          : area === 8
            ? j % 3
              ? "#ff6322"
              : "#ffeca4"
            : index === 2 || area === 6
              ? "#fff"
              : index === 1
                ? "#ffdb75"
                : j % 2
                  ? "#fc4c20"
                  : "#af2614";
      c.globalAlpha = (0.32 + 0.47 * r) * sin(f * PI);
      c.beginPath();
      if (area === 6 && j % 4 === 1) {
        star(0, 0, s * 0.86, "#f6ffff", k * 0.68);
      } else {
        const flutter = s * (0.13 + 0.48 * abs(sin(k * 2.4 + j)));
        c.moveTo(-s, 0);
        c.quadraticCurveTo(0.39 * s, -1.35 * flutter, s, 0);
        c.quadraticCurveTo(0.67 * s, 1.28 * flutter, -s, 0);
        c.fill();
      }
      c.restore();
    }
  }
  function title(t: number) {
    if (!ready()) return;
    scenery(0, 0, t, true);
    const size = min(w * 0.293, h * 0.316);
    // Reserve the nameplate's lower edge at each CSS breakpoint, plus
    // the entire upstroke above the bat's pivot. The sword constrains its
    // horizontal span most on square screens.
    const logoBottom = portrait
      ? w / h < 0.75
        ? 0.15 * h + 0.304 * w
        : 0.1 * h + 0.214 * w
      : 0.05 * h + min(0.154 * w, 0.24 * h);
    const batSize = min(0.41 * size, w * (w / h < 1.2 ? 0.064 : 0.081));
    const foeSize = min(w * 0.37, h * 0.386);
    const batHeight =
      min(
        foeSize * (portrait ? 1.01 : 0.48),
        floor - logoBottom - 1.98 * batSize - 0.025 * h,
      ) + (reduced ? 0 : sin(t * 3) * 0.018 * foeSize);
    if (skeletal && models) {
      models.title(w, h, floor, size, foeSize, t, batHeight, batSize);
      return;
    }
    const { poses, foes, keeper } = sprites!;
    const x = w * 0.268;
    shadow(x, size);
    draw(poses[0], x, floor, size, 1, 0.65);
    const demon = min(w * 0.335, h * 0.383);
    shadow(w * 0.765, demon);
    keeper(2, 0, w * 0.765, floor, demon);
    const batY = floor - batHeight;
    draw(
      foes[2][reduced ? 0 : Math.floor(t * 5) % 2],
      w * (w / h < 1.3 ? 0.439 : 0.472),
      batY,
      batSize,
    );
  }
  function pain(e: Enemy, t: number) {
    const wound = marks.findLast(
      (m) =>
        m.id === e.id &&
        m.target > 0 &&
        m.damage &&
        m.kind !== fx.hit &&
        t >= m.start,
    );
    return wound ? t - wound.start : 1;
  }
  function pose(
    e: Enemy,
    stage: number,
    t: number,
    fraction: number,
    prev?: Enemy,
  ): Pose {
    const age = pain(e, t);
    const incoming = impactAge(e, marks, t),
      clock = t - frozenTicks / fps;
    const live = enemyPose({
      e,
      escort,
      stage,
      bossId,
      // Baked keeper frames have the foot registration of their rigs.
      skeletal: skeletal || e.kind === 6,
      time: clock,
      fraction,
      ratio: unit / body,
      prev,
      reduced,
      incoming,
      recoil: ease(age / 0.059) * (1 - ease((age - 0.063) / 0.21)),
    });
    if (!skeletal && e.kind === 6) {
      live.keeperCel = keeperCel(
        e,
        clock,
        fraction,
        incoming,
        age,
        !prev || prev.x > e.x,
        reduced,
      );
      // Plant the rear foot during the tell. Carry weight forward through
      // release even when the same silhouette spans several ticks.
      if (!reduced && e.tell && e.windup && live.sprite === 3) {
        const progress = clamp(1 - (e.tell - fraction) / e.windup);
        live.angle += 0.069 * sin(tau * progress);
        live.x += 0.09 * sin(PI * progress);
      }
    }
    if (e.kind !== 6 || e.tell) return live;
    const last = marks.findLast(
      (m) => m.id === e.id && m.held && m.before && m.start <= t,
    );
    return last?.before ? recoverPose(live, last.before, t - last.start) : live;
  }

  type Actor = { e: Enemy; p: Pose };
  function drawLinks(actors: Actor[], t: number) {
    for (const { e, p } of actors) {
      if (!e.leader || e.stun) continue;
      const color =
        e.move === move.howl ? orange : e.move === move.wall ? aqua : jade;
      if (!e.slot) {
        glow(p.x, p.y - p.size * 0.5, p.size * 0.81, color);
        continue;
      }
      const next = actors.find(
        (a) => a.e.leader === e.leader && a.e.slot === e.slot - 1,
      );
      if (!next) continue;
      const a = next.p;
      const link = new Path2D();
      const y = p.y - p.size * 0.69,
        end = a.y - a.size * 0.69;
      link.moveTo(p.x, y);
      link.quadraticCurveTo((p.x + a.x) / 2, min(y, end) - 0.41, a.x, end);
      v.line(link, "#160f2bba", 0.06);
      v.line(link, color, 0.036);
      v.line(link, "#ffffdb", 0.011);
      const f = reduced ? 0.5 : (t * 1.9 + e.slot * 0.17) % 1;
      star(
        mix(p.x, a.x, f),
        mix(y, end, f) - 4 * f * (1 - f) * (0.205 + abs(y - end) * 0.25),
        0.084,
        "white",
      );
    }
  }

  function actor(e: Enemy, p: Pose, t: number, fraction: number) {
    const { x, y, sprite, size, anchor, frame } = p;

    const boss = e.kind === 6;
    if (!skeletal) {
      const lane =
        p.depth ?? (sprite === 2 || sprite === 4 ? 0 : max(-0.14, y));
      shadow(x, size, lane, max(0, lane - y));
    }
    if (boss && sprite === 3 && !e.open) {
      const pulse = reduced ? 1 : 1 + 0.045 * sin(5 * t);
      const center = x + 0.13;
      c.save();
      c.globalAlpha = e.retreat ? 0.34 : 0.57;
      v.draw(cinders[0], center, y - 0.33, 1.24 * pulse);
      if (!reduced) v.draw(cinders[4], center, y, 1.78 * pulse);
      c.restore();
    }
    if (e.open && boss) {
      glow(x, y - size * 0.43, size * 0.69, gold);
      c.save();
      c.translate(x, 0);
      c.scale(1, 0.21);
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = 0.49;
      glow(0, 0, 0.73, gold);
      for (let i = 0; i < 6; i++) {
        const a = (i * PI) / 3 + (reduced ? 0 : t * 1.8);
        ring(0, 0, 0.59, "#ffc535", 0.044, a, 0.88);
        star(0.58 * cos(a), 0.58 * sin(a), 0.1, "#fff8c5", a);
      }
      c.restore();
    }
    const timing = e.tell - fraction;
    if (!skeletal) {
      const { foes, flashes, keeper } = sprites!;
      function render(px: number, py: number, flash = false) {
        if (boss) keeper(bossId, p.keeperCel ?? 0, px, py, size, flash);
        else
          v.draw((flash ? flashes : foes)[sprite][frame], px, py, size, anchor);
      }
      const rush = e.move === move.rush || e.move === move.feint;
      const backstep = boss ? waveStep(e, fraction) : 1;
      if (!reduced && backstep > 0 && backstep < 1) {
        c.save();
        const speed = sin(PI * backstep);
        for (let i = 3; i > 0; i--) {
          c.globalAlpha = (0.28 - i * 0.063) * speed;
          render(x - 0.13 * i * speed, y + 0.033 * i * speed);
        }
        c.restore();
      }
      if (!reduced && e.tell && rush && timing < 10) {
        for (let i = 3; i > 0; i--) {
          c.globalAlpha = (0.37 - i * 0.092) * clamp((10 - timing) * 0.7);
          render(x + i * 0.22, y);
        }
        c.globalAlpha = 1;
      }
      c.save();
      c.translate(x, y);
      c.rotate(p.angle);
      render(0, 0);
      const flash = clamp(1 - pain(e, t) * 10.5) ** 2;
      if (flash) {
        c.globalAlpha = flash * (reduced ? 0.32 : 0.68);
        render(0, 0, true);
      }
      c.restore();
      if (sprite === 5 && frame === 6 && (rush || backstep === 0)) {
        // Follow the katana from its high guard through the actual thrust.
        const f = clamp(1 - timing / 2.4);
        const tip = x - 1.11;
        c.save();
        c.translate(tip, y - 0.54);
        c.rotate(0.52);
        c.globalAlpha = 0.42 + 0.32 * f;
        v.draw(cinders[3], 0, 0.27, 0.49, 0.02);
        c.restore();
        glow(tip, y - 0.54, 0.17, orange);
      }
    }
    if (e.leader && !e.stun && e.move === move.wall && !e.slot && e.tell > 3) {
      // The ward travels with the captain until the club clears it.
      const strength = clamp((timing - 3) / 6);
      c.save();
      c.translate(x - 0.5, y - 0.6);
      c.scale(0.415 * strength, 1);
      c.globalAlpha = strength;
      const sheen = c.createLinearGradient(-0.59, 0, 0.59, 0);
      sheen.addColorStop(0, "#b9ffff");
      sheen.addColorStop(0.25, "#22dfffdc");
      sheen.addColorStop(0.71, "#0968de83");
      sheen.addColorStop(1, "#23169955");
      c.fillStyle = sheen;
      c.beginPath();
      c.arc(0, 0, 0.59, 0, tau);
      c.fill();
      ring(0, 0, 0.59, "#15275f", 0.075);
      ring(0, 0, 0.59, aqua, 0.042);
      ring(0, 0, 0.52, "#e5ffff", 0.016);
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2 + (reduced ? 0 : t * 1.9);
        ring(0, 0, 0.41, "#83f5ff", 0.062, a, 0.96);
        star(0.59 * cos(a), 0.59 * sin(a), 0.1, "white", a);
      }
      v.draw(elements[1], 0, 0.28, 0.56);
      c.restore();
    }
    if (e.soaked) {
      for (let i = 0; i < 6; i++) {
        const r = (t * 1.7 + i * 0.37) % 1;
        ellipse(
          x + sin(i * 52 + e.id) * size * 0.34,
          y - r * size,
          0.021,
          0.038 * (1 - r * 0.62),
          aqua,
        );
      }
    }

    if (e.open && boss) {
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * tau) / 3;
        star(x + cos(a) * 0.32, y - size + sin(a) * 0.073, 0.111, "#fff1bf", a);
      }
    }
  }
  function contactStep(targetDist: number, y: number, line: number): Step {
    // The painted point is shorter. Put the torso inside the cutting edge
    // and stop short of passing a foe already pressed against the guard.
    const air = y < -0.93;
    const gap = skeletal ? 0.86 : air || line === 3 ? 0.66 : 0.55;
    const x = min(1.48, max(0, targetDist - gap));
    // Even a ground cut needs a low skip. With both sandals planted the
    // rig cancels horizontal root travel to keep the soles fixed.
    const edgeHeight = skeletal ? [0, 0.66, 0.97, 0.5][line] : 0.61;
    const lift = air
      ? min(1.12, max(0.08, -y - edgeHeight))
      : line === 3
        ? 0.11
        : 0.028 * min(1, x / 0.17);
    return { x, lift };
  }
  function stepAt(t: number, s: State): Step {
    if (!approach) return planted;
    const { start, impact, from, to } = approach;
    const drive = clipArc(t, start, impact, 0, 1);
    let settle = clipArc(t - impact, 0.08, 0.244, 1, 0);
    // Yield the lane over the final two ticks of an incoming blow so
    // the reaction can start at the guard without snapping back to it.
    if (!s.frost && settle) {
      const fraction = t * fps - s.tick;
      for (const e of s.enemies) {
        if (e.tell && !(e.leader && e.slot))
          settle = min(settle, clipArc(e.tell - fraction, 0, 2, 0, 1));
      }
    }
    return {
      x: mix(from.x, to.x, drive) * settle,
      lift: mix(from.lift, to.lift, drive) * settle,
    };
  }
  function runner(s: State, t: number, visualScroll: number): HeroFrame {
    const stride = visualScroll / 111;
    const strideLength = (111 * unit) / body;
    const age = t - lastCut;
    const ready = approach?.preview ? approach : undefined;
    const settling =
      s.travel === gateDistance && !s.enemies.some((e) => e.kind === 6);
    const victory =
      !reduced && settling
        ? marks.findLast((m) => m.target === -6 && m.start <= t)
        : undefined;
    const sinceHit = t - hurt;
    const stagger = sinceHit < 0.135;
    const dash = casts.findLast((c) => c.kind === fx.dash && t - c.start < 0.5);
    const magic = casts.findLast((c) => spellPose(c.kind, t - c.start) >= 0);
    const blocked = marks.findLast(
      (m) => m.kind === fx.hit && !m.damage && t - m.start < 0.148,
    );
    const evade = marks.findLast(
      (m) => m.kind === fx.evade && t >= m.start && t - m.start < 0.19,
    );
    // A slam displaces the hero on contact, then settles into normal recovery.
    const kick = reduced ? 0 : 0.11 * (1 - ease((t - heavyHit) / 0.12));
    const recoil = ease(sinceHit / 0.04) * (1 - ease((sinceHit - 0.09) / 0.17));
    const follow = ease(age / bladeContact) * (1 - ease((age - 0.1) / 0.18));
    const leap = combo === 3 || attackY < -0.93;
    const step = stagger || dash || blocked || magic ? planted : stepAt(t, s);
    const jump = step.lift;
    let x = step.x - 0.17 * recoil - kick,
      turn = 0;
    let y = -jump;
    let img: HTMLCanvasElement | undefined,
      size = 1,
      anchor = 0.65;
    if (stagger) {
      img = sprites?.steps[3];
      size = 0.91;
      anchor = 0.54;
      y = 0;
    } else if (dash) {
      const phase = t - dash.start;
      const p = dashPose(dash, phase, reduced);
      ({ x, y, turn } = p);
      if (sprites) ({ img, size, anchor } = sprites.skills.dash[p.frame]);
      if (phase > 0.235 && phase < 0.364) glow(x, -0.36, 0.8, gold);
      if (!skeletal && !reduced && phase > 0.055 && phase < 0.47) {
        c.save();
        for (let i = 4; i >= 1; i--) {
          const tail = dashPose(dash, phase - i * 0.014, false);
          const cel = sprites!.skills.dash[tail.frame];
          c.globalAlpha = 0.37 - i * 0.069;
          v.draw(cel.img, tail.x, tail.y, cel.size, cel.anchor);
        }
        c.restore();
      }
    } else if (blocked || magic) {
      const frame = blocked ? 5 : spellPose(magic!.kind, t - magic!.start);
      if (sprites) ({ img, size, anchor } = sprites.skills.channeling[frame]);
      x = blocked ? -0.045 : 0;
      y = 0;
    } else if (age >= 0 && age < (leap ? 0.345 : 0.28)) {
      if (age < (leap ? touchdown : 0.15)) {
        const frame = leap ? 4 : combo === 1 ? 1 : 2;
        img = sprites?.cuts[frame];
        size = cutSize[frame];
        anchor = cutAnchor[frame];
      } else {
        const frame = leap ? 5 : combo === 1 ? 2 : 0;
        img = sprites?.cuts[frame];
        size = cutSize[frame];
        anchor = cutAnchor[frame];
      }
    } else if (settling) {
      img = sprites?.steps[5];
      anchor = 0.62;
      size = 1;
    } else if (ready) {
      const airborne = s.enemies.some(
        (e) => e.x < 240 && (e.kind === 5 || e.kind === 3),
      );
      if (airborne || s.combo === 2) {
        img = sprites?.cuts[3];
        size = cutSize[3];
        anchor = cutAnchor[3];
      } else {
        img = sprites?.poses[1];
        anchor = 0.56;
      }
    } else if (!heroRunning) {
      img = sprites?.steps[4];
      size = 0.978;
      anchor = 0.63;
      if (!reduced) turn = 0.026 * sin(t * 6.1);
    } else if (!skeletal) {
      const { skills } = sprites!;
      const beat = (stride * 2) % 1;
      const i = Math.floor((stride % 1) * skills.stride.length);
      ({ img, size, anchor } = skills.stride[i]);
      // Counter the road motion under the planted foot and release at toe-off.
      const phase = (stride * skills.stride.length) % 1;
      const airborne = sin(PI * clamp((beat - 0.45) / 0.55));
      y = reduced ? 0 : -airborne * 0.092;
      if (!reduced)
        x +=
          beat < 0.6
            ? (0.5 - phase) * (strideLength / skills.stride.length)
            : 0.017 * airborne;
    }
    if (!skeletal) shadow(x, 1, 0, max(0, -y));
    if (s.shield) {
      const r = 0.637;
      const guard = c.createRadialGradient(
        x,
        y - 0.48,
        r * 0.45,
        x,
        y - 0.48,
        r,
      );
      guard.addColorStop(0, "#0e876700");
      guard.addColorStop(0.82, "#23cf9b24");
      guard.addColorStop(1, "#94ffcc81");
      c.fillStyle = guard;
      c.beginPath();
      c.arc(x, y - 0.48, r, 0, tau);
      c.fill();
      v.crescent(x, y - 0.48, -0.45, r, 0.019, "#effff1");
      v.crescent(x, y - 0.48, 2.69, r, 0.012, "#ccffd5");
      ring(
        x,
        y - 0.48,
        r * 1.043,
        "#00a67dc4",
        0.012,
        reduced ? 0 : t,
        min(tau, (tau * s.shield) / 60),
      );
      for (let j = 0; j < 4; j++) {
        const a = (reduced ? 0 : t * 2) + j * PI * 0.5;
        star(x + r * cos(a), y - 0.48 + r * sin(a), 0.057, "#eaffdc", a);
      }
    }
    if (
      !skeletal &&
      !stagger &&
      !settling &&
      !magic &&
      !dash &&
      !blocked &&
      follow > 0.1
    ) {
      c.save();
      for (let i = 3; i > 0; i--) {
        c.globalAlpha = (0.35 - i * 0.09) * follow;
        v.draw(img!, x - i * 0.106, y + i * jump * 0.18, size, anchor);
      }
      c.restore();
    }
    if (evade) {
      const a = clamp((t - evade.start) / 0.19);
      c.save();
      c.globalAlpha = 0.57 * (1 - a);
      if (!skeletal) v.draw(sprites!.steps[4], -0.18 * a, 0, 0.95, 0.63);
      c.globalAlpha = 1 - a;
      ring(0, -0.45, 0.29 + 0.4 * ease(a), aqua, 0.043 * (1 - a));
      star(-0.08, -0.53, 0.316 * (1 - a), "#e0fffa", -PI / 4);
      c.restore();
    }
    if (s.ranks[8]) {
      const ex = x - 0.47,
        ey = y - (1.02 + 0.07 * cos(t * 4));
      glow(ex, ey, 0.19, orange);
      c.save();
      c.translate(ex, ey);
      c.rotate(PI);
      v.draw(elements[5], 0, 0.095, 0.19);
      c.restore();
    }
    if (!skeletal) {
      c.save();
      c.translate(x, y - size / 2);
      if (turn) c.rotate(turn);
      v.draw(img!, 0, size / 2, size, anchor);
      c.restore();
    }
    if (!skeletal && heroRunning && !reduced) {
      for (let j = 0; j < 6; j++) {
        const f = (stride * 2 + j * 0.16) % 1;
        c.globalAlpha = (1 - f) * 0.6;
        ellipse(
          -0.21 - f * strideLength * 0.5,
          -0.018 - f * 0.127,
          0.043 + f * 0.041,
          0.022 + f * 0.033,
          "#f9ca83",
        );
      }
      c.globalAlpha = 1;
    }
    // Sample the spin's lead-in directly. The stationary windup in the
    // model stage pins the driving toe, which would undo a travelling step.
    const spin = skeletal && ready && combo === 2 && age >= 0.345 && jump > 0;
    return {
      x,
      y,
      stride,
      pace: strideLength / 0.94,
      cut: spin ? max(-0.125, min(0, t - ready.impact + bladeContact)) : age,
      combo: spin ? 3 : combo,
      reach: (reach * unit) / body,
      attackY: spin ? -0.6 : attackY,
      windup: ready && !spin ? clamp((5 - s.swing) / 4) : 0,
      run: heroRunning,
      settle: settling,
      victory: victory ? t - victory.start : undefined,
      stagger: sinceHit,
      block: !!blocked,
      dash: dash ? t - dash.start : -1,
      spell: magic?.kind ?? 0,
      cast: magic ? t - magic.start : 0,
      fury: !!s.fury,
    };
  }

  // The stage retimes a half-sine jump during hit stop. Our step has
  // already reached its apex, so keep the blade level with the flyer.
  function rigFrame(hero: HeroFrame): HeroFrame {
    const age = hero.cut;
    if (!hero.y || hero.dash >= 0 || age <= bladeContact || age >= 0.24)
      return hero;
    const mark =
      !reduced &&
      marks.find(
        (m) =>
          (m.kind === fx.cut || m.kind === fx.finish) &&
          m.damage &&
          !m.order &&
          m.tick === lastCut,
      );
    const checked = mark
      ? finisherTime(
          age,
          mark.start - mark.tick,
          combo === 3,
          impactDuration(mark),
        )
      : age;
    const flight = cutFlightTime(checked, combo === 3);
    const scale = sin((PI * age) / touchdown) / sin((PI * flight) / touchdown);
    return { ...hero, y: hero.y * scale };
  }

  // Incoming hits land on the simulation tick. Outgoing wounds and their
  // labels follow the traveling blade or wave without pausing the simulation.
  function update(s: State, previous: State) {
    // Commit exactly once per simulation tick, even when several ticks
    // pass between paints. A repaint only samples the current interval.
    ({ visualScroll: roadStart, grip: runGrip } = sampleRoad(1));
    roadDelta =
      s.stage === previous.stage
        ? max(0, roadPosition(s) - roadPosition(previous))
        : 0;
    previousFrame = previous;
    escort = previous.travel === gateDistance;
    bossId = s.bossId;
    if (s.frost) frozenTicks++;
    const tick = s.tick / fps;
    if (s.effects.some((e) => e.kind === fx.hit && e.damage)) hurt = tick;
    const edge = (w - ox) / body;
    const kills = s.effects
      .filter((e) => e.target < 0 && e.kind !== fx.banish)
      .sort((a, b) => a.x - b.x);
    const swing = max(tick, hurt + 0.135);
    const spell = s.effects.find(
      (e) =>
        (e.kind >= fx.dash && e.kind <= fx.bloom) ||
        (e.kind >= fx.fury && e.kind <= fx.storm),
    );
    if (spell) {
      // Leave room for the extended front foot and the whole braking skid.
      const limit = edge - 0.77;
      let end = min(limit, 1.64),
        crest = 1,
        lift = 0;
      for (const e of s.effects) {
        if (e.kind !== spell.kind) continue;
        const source = previous.enemies.find((a) => a.id === e.id);
        const p = source ? pose(source, previous.stage, tick, 1) : undefined;
        const x = p?.x ?? (e.x * unit) / body;
        end = min(limit, max(end, x + 0.38));
        const altitude = p ? -p.y + p.size * 0.5 - 0.7 : 0;
        if (altitude > lift) {
          lift = altitude;
          crest = x;
        }
      }
      casts.push({
        kind: spell.kind,
        start: tick,
        end,
        crest,
        lift: min(0.87, lift),
      });
    }
    const dash = casts.findLast(
      (c) => c.kind === fx.dash && tick - c.start < 0.5,
    );
    const delays: number[] = [];
    const batchStart = marks.length;
    let impact: number | undefined;
    for (const e of s.effects) {
      const k = e.kind;
      const blade = k === fx.cut || k === fx.finish || k === fx.riposte;
      const order = e.target < 0 ? kills.indexOf(e) : 0;
      const source = previous.enemies.find((a) => a.id === e.id);
      if (k === fx.hit && e.damage && groundStrike(source?.move))
        heavyHit = tick;
      const shape = source ? pose(source, previous.stage, tick, 1) : undefined;
      const y = shape ? shape.y - shape.size * 0.54 : -0.5;
      const x = shape ? (shape.x * body) / unit : e.x;
      const distance = (x * unit) / body;
      const prior = marks.findLast(
        (m) =>
          m.id === e.id &&
          (m.damage || m.kind === fx.tide) &&
          m.kind !== fx.hit,
      );
      let start = blade ? swing : tick;
      let flight: number | undefined;
      if (k === fx.dash && dash) start += cutTime(distance, dash.end);
      else if (k === fx.shatter) start += 0.1;
      else if (k === fx.star) start += 0.082;
      else if (k === fx.tide || k === fx.parry)
        start += tideTime(distance, edge);
      else if (k === fx.bolt) start += 0.122 + min(0.078, distance * 0.015);
      else if (k === fx.reflect || k === fx.ember || k === fx.riposte) {
        flight = start;
        start += 0.046 + min(0.164, distance * 0.036);
      } else if (blade) start += bladeContact + min(0.146, 0.052 * order);
      else if (
        k === fx.evade &&
        !groundStrike(source?.move) &&
        prior?.kind === fx.dash &&
        prior.target < 0
      )
        start += 0.06;
      if (
        prior &&
        (k === fx.break ||
          k === fx.bolt ||
          blade ||
          k === fx.ember ||
          k === fx.reflect)
      )
        start = max(start, prior.start + (k === fx.break ? 0 : 0.033));
      // Use the same fixed tick for the boss HP, contact frame and sound.
      if (abs(e.target) === 6 && start > tick)
        start = Math.ceil(start * fps - 1e-8) / fps;
      if (blade && !dash) {
        // A surviving attacker keeps closing during the release. A kill
        // stays on its held pose. Aim both axes at the closest victim,
        // leaving the extended finisher and Fury hits to the trail.
        const live =
          e.target > 0 &&
          e.target !== 6 &&
          s.enemies.find((foe) => foe.id === e.id);
        const p = live && pose(live, s.stage, tick, 1);
        const aim = p ? (p.x * body) / unit : x;
        if (impact === undefined || aim < reach) {
          // A standing counter can start immediately after a stagger,
          // without a windup. Use the travel time of its returning edge.
          impact =
            k === fx.riposte ? min(start, swing + 0.1) : swing + bladeContact;
          lastCut = swing;
          combo = s.combo;
          reach = aim;
          attackY = p ? p.y - p.size * 0.54 : y;
        }
      }
      if (k === fx.gate) transition = tick;
      delays.push(start - tick);
      const cause =
        k === fx.fang
          ? fx.dash + max(0, s.foxForm, previous.foxForm)
          : s.fury && blade
            ? fx.fury
            : k === fx.rout
              ? casts.findLast((c) => tick - c.start <= 0.45)?.kind
              : k;
      marks.push({
        ...e,
        keeper: s.bossId,
        x: k === fx.fox ? e.x : x,
        start,
        y,
        scroll: roadStart,
        pose: e.target < 0 ? shape : undefined,
        attack: source?.move,
        tick,
        order,
        flight,
        cause,
        held:
          e.target !== 0 &&
          start > tick &&
          (e.target < 0 ||
            e.damage ||
            k === fx.tide ||
            k === fx.dash ||
            k === fx.bolt)
            ? source
            : undefined,
        before: shape,
      });
    }
    if (marks.length > batchStart)
      impacts.queue(marks.slice(batchStart), s.outcomes);
    const busy =
      dash ||
      casts.some((c) => spellPose(c.kind, tick - c.start) >= 0) ||
      marks.some(
        (m) => m.kind === fx.hit && !m.damage && tick - m.start < 0.148,
      );
    if (busy || tick === hurt) approach = undefined;
    if (!busy && impact !== undefined) {
      const targetDist = (reach * unit) / body;
      approach = {
        from: stepAt(swing, previous),
        to: contactStep(targetDist, attackY, combo),
        start: swing,
        impact,
        preview: false,
      };
    } else if (
      !busy &&
      tick >= hurt + 0.135 &&
      imminentSwing(s, previous.enemies)
    ) {
      // A ready sword can have zero cooldown for several approach ticks.
      // Estimate the crossing once, then carry the actual offset into release.
      if (!approach?.preview) {
        const foe = s.enemies.reduce((a, b) => (a.x < b.x ? a : b));
        const last = previous.enemies.find((e) => e.id === foe.id);
        const closing = max(1, (last?.x ?? foe.x) - foe.x);
        const ticks = max(
          1,
          s.swing,
          foe.open ? 0 : Math.ceil((foe.x - 215) / closing),
        );
        const predicted = {
          ...foe,
          tell: max(0, foe.tell - ticks + 1),
          x: foe.open ? foe.x : min(215, foe.x - (ticks - 1) * closing),
        };
        const p = pose(predicted, s.stage, tick, 1);
        approach = {
          from: stepAt(tick, previous),
          to: contactStep(p.x, p.y - p.size * 0.54, (s.combo % 3) + 1),
          start: tick,
          impact: tick + ticks / fps + bladeContact,
          preview: true,
        };
      }
    } else if (approach?.preview) {
      approach = {
        from: stepAt(tick, previous),
        to: planted,
        start: tick,
        impact: tick + 0.13,
        preview: false,
      };
    }
    // The pose and the road change modes together at the tick boundary.
    const guarding = s.enemies.some((e) => e.kind === 6 || e.x < 287 || e.open);
    heroRunning =
      !busy &&
      tick - hurt >= 0.135 &&
      tick - lastCut >= 0.368 &&
      s.travel < gateDistance &&
      !approach?.preview &&
      !guarding;
    return delays;
  }
  // Retain the frame-loop contract while all feedback runs on the scene clock.
  function contactStop(_s: State) {
    return 0;
  }

  function bossState(boss: Enemy | undefined, tick: number) {
    return visibleBoss(boss, marks, tick / fps);
  }

  // Register the three painted attack cels in the same hero-height units
  // as the rig sockets. Stop at the frame change into guard or recovery.
  function paintedTip(hero: HeroFrame) {
    const leap = hero.combo === 3 || hero.attackY < -0.93;
    if (
      hero.stagger < 0.135 ||
      hero.block ||
      hero.spell ||
      hero.dash >= 0 ||
      hero.cut < 0 ||
      hero.cut >= (leap ? 0.255 : 0.15)
    )
      return;
    if (leap) return { x: hero.x + 0.76, y: hero.y - 0.61 };
    return { x: hero.x + 0.63, y: hero.y - (hero.combo === 1 ? 0.93 : 0.05) };
  }

  // Displace the leader, then split off progressively smaller forks. Anchor
  // the roots as the ionized path flickers, keeping both endpoints fixed.
  function arc(
    x: number,
    y: number,
    tx: number,
    ty: number,
    seed: number,
    age: number,
  ) {
    const leader = new Path2D(),
      branches = new Path2D(),
      hairs = new Path2D();
    const shimmer = reduced ? 0 : age * 21;
    const scale = min(1, abs(y - ty) * 0.42);
    const direction = Math.sign(ty - y);
    function split(
      path: Path2D,
      sx: number,
      sy: number,
      ex: number,
      ey: number,
      spread: number,
      depth: number,
      id: number,
    ) {
      if (!depth) {
        path.lineTo(ex, ey);
        return;
      }
      const q = (seed * 6.18 + id * 2.3) * 9.31;
      const dx = sin(q * 14.7) + 0.28 * cos(shimmer + q);
      const dy = sin(q * 8.12 + shimmer * 0.6);
      const mx = 0.5 * (sx + ex) + dx * spread;
      const my = 0.5 * (sy + ey) + dy * spread * 0.55;
      split(path, sx, sy, mx, my, spread * 0.59, depth - 1, id * 2);
      if (path === leader && depth >= 3 && (depth !== 3 || dx < 0.51)) {
        const side = dx < 0 ? -1 : 1;
        const bx = mx + side * (0.27 + 0.17 * sin(q)) * scale;
        const by = my + direction * (0.49 + 0.32 * cos(q)) * scale;
        branches.moveTo(mx, my);
        split(branches, mx, my, bx, by, 0.094 * scale, 3, id + 47);
        hairs.moveTo(bx, by);
        split(
          hairs,
          bx,
          by,
          bx + side * 0.21 * scale,
          by + 0.19 * direction * scale,
          0.053 * scale,
          3,
          id + 151,
        );
      }
      split(path, mx, my, ex, ey, spread * 0.59, depth - 1, id * 2 + 1);
    }
    leader.moveTo(x, y);
    split(leader, x, y, tx, ty, 0.237 * scale, 5, 1);
    c.save();
    c.lineCap = c.lineJoin = "round";
    v.line(leader, "#250f42a1", 0.061);
    v.line(leader, "#9e23fc65", 0.124);
    v.line(branches, "#8f30ff65", 0.041);
    v.line(branches, "#dbadffde", 0.012);
    v.line(hairs, "#ffcfffaf", 0.008);
    v.line(leader, "#ad63ffdb", 0.036);
    v.line(leader, "#fffbff", 0.019);
    c.restore();
  }
  // Direct cuts light the live tip. Long-range ripostes leave it at release.
  const launches = new WeakMap<Mark, { x: number; y: number }>();
  function strike(
    m: SceneMark,
    t: number,
    unit: number,
    visualScroll: number,
    tip?: { x: number; y: number },
  ) {
    const age = t - m.start,
      k = m.kind;
    const x = m.x * unit,
      y = m.y;
    if (
      k >= fx.fury ||
      k === fx.gate ||
      k === fx.banish ||
      (!m.target && k === fx.dash)
    )
      return;
    if (m.flight !== undefined && t >= m.flight && age < 0.11) {
      const f = clamp((t - m.flight) / (m.start - m.flight));
      const active = casts.findLast(
        (a) =>
          a.kind === fx.dash &&
          m.flight! - a.start < 0.5 &&
          a.start <= m.flight!,
      );
      const origin = active
        ? dashPose(active, m.flight - active.start, reduced)
        : undefined;
      if (k === fx.riposte && tip && !launches.has(m)) launches.set(m, tip);
      const launch = launches.get(m);
      const sx =
        launch?.x ??
        (k === fx.ember
          ? -0.48
          : k === fx.reflect
            ? 0.62
            : (origin?.x ?? 0.32));
      const sy =
        launch?.y ??
        (k === fx.ember ? -1.04 : origin ? origin.y - 0.46 : -0.47);
      const tx = mix(sx, x, f),
        ty = mix(sy, y, f) - 0.11 * sin(PI * f);
      const color = colors[k] || gold;
      c.save();
      c.globalAlpha = clamp(1 - age * 9.1);
      const beam = new Path2D();
      beam.moveTo(mix(sx, tx, max(0, f - 0.42)), mix(sy, ty, max(0, f - 0.42)));
      beam.quadraticCurveTo(mix(sx, tx, 0.85), ty - 0.12, tx, ty);
      if (k === fx.riposte) {
        v.filament(sx, sy, tx, ty, -0.15, 0.056, gold + "96");
        v.filament(sx, sy, tx, ty, -0.15, 0.016, "#fffbd9");
        star(tx, ty, 0.115, "#fffbd9", -0.32);
      } else {
        v.line(beam, color, 0.047);
        v.line(beam, "#ffffdc", 0.015);
        glow(tx, ty, 0.18, color);
        star(tx, ty, 0.12, "white", f * PI);
      }
      c.restore();
    }
    if (age < 0) return;
    const incoming = k === fx.hit || k === fx.evade;
    if (
      tip &&
      (k === fx.cut || k === fx.finish || k === fx.dash) &&
      age < 0.086
    ) {
      // Use a short wash between blade and wound, fading before recovery.
      // Dash travels several bodies per frame, so end its bridge sooner.
      const strength = clamp(1 - age / (k === fx.dash ? 0.047 : 0.086));
      const reach = Math.hypot(x - tip.x, y - tip.y);
      const bend =
        (combo === 2 ? 1 : -1) * min(0.24, reach * (skeletal ? 0.24 : 0.54));
      c.save();
      c.globalAlpha = strength * (reduced ? 0.48 : 1);
      v.filament(
        tip.x,
        tip.y,
        x,
        y,
        bend,
        0.068,
        m.cause === fx.fury ? "#ea396876" : "#f8a94477",
      );
      v.filament(tip.x, tip.y, x, y, bend, 0.017, "#fffbd5");
      glow(tip.x, tip.y, 0.088, gold);
      c.restore();
    }
    if (incoming && age < 0.29 && groundStrike(m.attack)) {
      const f = age / 0.29;
      const source = {
        x: m.slamX ?? max(0.19, x - (m.before?.size ?? 1) * 0.69),
        y: m.slam?.y ?? 0,
      };
      const hue = k === fx.evade ? aqua : m.damage ? orange : jade;
      // The entire fault opens under the hero on the damage frame. Only
      // the ejected sparks and dust travel after the club hits the road.
      const front = -0.34;
      const ground = max(-0.06, min(0.04, source.y));
      const flash = 1 - ease(age / 0.11);
      c.save();
      c.translate((m.scroll - visualScroll) * unit, 0);
      c.globalAlpha = (1 - f) * (reduced ? 0.47 : 1);
      glow(source.x, ground, 0.33 + 0.21 * flash, hue);
      if (!reduced && f < 0.42) {
        const spread = 0.08 + 0.25 * ease(f * 2.4);
        for (let i = 0; i < 5; i++) {
          const dx = spread * sin(i * 12.13 + 3.1);
          v.filament(
            source.x,
            ground,
            source.x + dx,
            ground - 0.13 - 0.058 * cos(i * 8),
            dx * 0.26,
            0.014,
            "#ffce83",
          );
        }
      }
      const crack = new Path2D();
      // The Oni's club can land within a palm of the hero's foot.
      // Split the paving on both sides even at point-blank range.
      crack.moveTo(source.x + 0.46, ground + 0.045);
      crack.lineTo(source.x + 0.31, ground + 0.012);
      crack.lineTo(source.x + 0.25, ground + 0.041);
      crack.lineTo(source.x, ground);
      const segments = max(2, min(14, Math.ceil(abs(front - source.x) * 16)));
      for (let j = 1; j <= segments; j++) {
        const u = j / segments;
        crack.lineTo(
          mix(source.x, front, u),
          mix(ground, 0, u) + 0.031 * sin(j * 8.6) * sin(PI * u),
        );
      }
      v.line(crack, "#291627", 0.05 + 0.032 * flash);
      v.line(crack, hue, 0.025 + 0.025 * flash);
      v.line(crack, "#fff0af", 0.008 + 0.013 * flash);
      glow(0, -0.016, 0.21 + 0.12 * flash, hue);
      v.footDust(source.x, ground, f, true);
      v.footDust(0, 0, f, false);
      c.restore();
    }
    if (k === fx.hit && !m.damage) {
      const f = clamp(age / 0.302);
      if (f < 1) {
        c.save();
        c.globalAlpha = 1 - f;
        ring(0, -0.48, 0.63, jade, 0.092 * (1 - f), -0.96, 1.92);
        ring(0, -0.48, 0.65 + 0.21 * ease(f), "#ebfffe", 0.03, -0.51, 1.02);
        c.restore();
        v.burst(m, t, 0.62, -0.5);
      }
      return;
    }
    if (k === fx.evade) return;
    if (
      incoming &&
      age < 0.18 &&
      (m.attack === move.pounce ||
        m.attack === move.slash ||
        m.attack === move.rush ||
        m.attack === move.feint ||
        m.attack === move.howl)
    ) {
      const f = age / 0.18;
      c.save();
      c.translate(0.21, -0.566);
      c.rotate(m.attack === move.pounce ? -0.62 : 0.57);
      c.globalAlpha = clamp(1 - f);
      v.draw(cinders[3], -0.12 * f, 0.15, 0.31);
      c.restore();
    } else if (k === fx.bolt && age < 0.24) {
      c.save();
      c.globalAlpha = clamp(1.33 - age * 5.6);
      arc(x + 0.56 * sin(m.id * 41.3), y - 3.7, x, y, m.id, age);
      c.translate(x, y);
      c.rotate(1.57 * sin(m.id * 2.73) + age * 2);
      const flare =
        (m.target === -6 ? 0.88 : 0.43) * (0.4 + 0.6 * ease(age * 18));
      v.draw(elements[2], 0, flare * 0.5, flare);
      c.restore();
    } else if (k === fx.tide && age < 0.175) {
      const surge = ease(age / 0.175);
      c.save();
      c.globalAlpha = 1 - surge;
      v.filament(
        x - 0.23,
        y + 0.13,
        x + 0.17,
        y - 0.3 - surge * 0.18,
        0.23,
        0.053,
        "#b3fffc",
      );
      star(x, y, 0.14, "#ebfff9", -0.91);
      c.restore();
    } else if (k === fx.break && age < 0.58) {
      c.save();
      c.globalAlpha = clamp(1 - age * 1.69);
      const r = ease(age * 2.15);
      for (let j = 0; j < 9; j++) {
        const a = (j * tau) / 9 + age * 0.89;
        ring(x, y, r * 1.38, gold, 0.11 * (1 - r) + 0.024, a, 0.47 - 0.39 * r);
        star(x + r * 1.42 * cos(a), y + r * 1.42 * sin(a), 0.12, "#fff4ab", a);
      }
      c.restore();
    }
    if (k !== fx.bloom) v.burst(m, t, incoming ? 0 : x, incoming ? -0.53 : y);
  }

  type LabelBox = { x: number; y: number; half: number; size: number };
  const occupied: LabelBox[] = [];
  const defenses = new Set<number>();
  // Merge only landed chip damage. A delayed bolt can arrive after a newer
  // swing. Keep the underlying marks intact for wounds, HP and sound.
  function collectChip(m: SceneMark) {
    if (
      m.chipTotal !== undefined ||
      m.damage <= 0 ||
      m.damage > 12 ||
      m.target <= 0 ||
      m.kind === fx.reflect ||
      (m.kind === fx.hit && groundStrike(m.attack))
    )
      return;
    const incoming = m.kind === fx.hit;
    const previous = marks.findLast(
      (other) =>
        other.chipTotal &&
        abs(m.start - other.start) <= 0.28 &&
        (incoming
          ? other.kind === fx.hit
          : other.kind !== fx.hit && other.id === m.id),
    );
    m.chipTotal = m.damage + (previous?.chipTotal ?? 0);
    if (previous) previous.chipTotal = 0;
  }
  function label(
    m: SceneMark,
    t: number,
    visualScroll: number,
    unit: number,
    world: DOMMatrix,
    hudBottom: number,
  ) {
    const k = m.kind,
      age = t - m.start;
    const chip = m.chipTotal !== undefined;
    const life = chip ? 0.39 : 0.64;
    if (
      age < 0 ||
      age >= life ||
      m.chipTotal === 0 ||
      k === fx.fox ||
      m.target === -6
    )
      return;
    if (
      m.target === 6 &&
      (m.chipTotal ?? abs(m.damage)) === 1 &&
      marks.some(
        (other) =>
          other.id === m.id && other.tick === m.tick && other.kind === fx.break,
      )
    )
      return;
    const incoming = k === fx.hit || k === fx.evade;
    const text =
      k === fx.parry
        ? "PARRY"
        : k === fx.evade
          ? "DODGE"
          : incoming && !m.damage
            ? "BLOCK"
            : k === fx.bloom && !m.damage
              ? "GUARD"
              : "";
    if (!text && !m.damage) return;
    // A counter can intercept several enemies on a single simulation tick.
    // Only count contacts the wave has reached. Damage keeps its own label.
    let count = 1;
    if (!m.damage && (incoming || k === fx.parry)) {
      const key = m.tick * 32 + k;
      if (defenses.has(key)) return;
      defenses.add(key);
      for (const other of marks) {
        if (
          m !== other &&
          other.tick === m.tick &&
          other.kind === k &&
          !other.damage &&
          other.start <= t
        )
          count++;
      }
    }
    const crit = m.damage < 0;
    const value =
      (count > 1 ? text + " ×" + count : text) ||
      (incoming ? "−" : k === fx.bloom ? "+" : "") +
        (m.chipTotal ?? abs(m.damage)) +
        (crit ? "!" : "");
    const color = crit
      ? "#ffc328"
      : k === fx.hit && !m.damage
        ? jade
        : k === fx.parry || k === fx.evade
          ? "#57efff"
          : incoming
            ? "#ff7757"
            : k === fx.bloom || k === fx.reflect
              ? "#62ffb9"
              : "#fff7dd";
    const size = max(
      minLabelSize,
      (crit ? 0.193 : text ? 0.139 : 0.149) * (0.91 + 0.09 * ease(age * 18)),
    );
    const drift = (visualScroll - m.scroll) * 0.23;
    const hero = incoming || !m.target || k === fx.parry;
    const half = value.length * size * 0.34 + 0.024;
    const left = -world.e / world.a + half;
    const right = (w - world.e) / world.a - half;
    const ceiling = hudBottom + size;
    const top = hero ? -1 : m.y - (m.before?.size ?? 1) * 0.46;
    const lift = reduced ? 0 : (chip ? 0.11 : 0.23) * ease(age / life);
    // A leaping keeper can reach the HUD. Ease the number to the opposite
    // side of the diamond so the ceiling doesn't pin it over the face.
    const offset = min(0.55, 2 * max(0, ceiling - top + 0.16));
    const anchor = v.calloutAnchor(
      hero ? 0 : (m.x - drift) * unit + offset,
      top - (k === fx.bloom ? 0.4 : 0.16) - lift,
      hero ? "hero" : "foe",
    );
    const center = max(left, min(right, anchor.x));
    let x = center;
    let y = max(ceiling, anchor.y);
    // Step beside a warning instead of stacking numbers above its diamond.
    // Allow one more row near the hit, giving the newest contacts priority.
    const overlaps = (b: LabelBox) =>
      abs(b.x - x) < b.half + half && abs(b.y - y) < (b.size + size) * 0.61;
    const obstacle = occupied.find(overlaps);
    if (obstacle) {
      const gap = obstacle.half + half + 0.02;
      const side = center < obstacle.x ? -gap : gap;
      x = obstacle.x + side;
      if (x < left || x > right || occupied.some(overlaps))
        x = obstacle.x - side;
      if (x < left || x > right || occupied.some(overlaps)) {
        x = center;
        y -= size * 1.35;
        if (y < ceiling || occupied.some(overlaps)) return;
      }
    }
    occupied.push({ x, y, half, size });
    c.save();
    c.translate(x, y);
    // Keep a generous nominal font size for engines that round subpixel text.
    c.scale(0.01, 0.01);
    c.textAlign = "center";
    c.font = "italic 900 " + size * 100 + "px Barlow,sans-serif";
    c.globalAlpha = clamp((life - age) / (chip ? 0.13 : 0.2));
    c.lineWidth = size * 19;
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.strokeStyle = "#191626";
    c.strokeText(value, 0, 0);
    c.fillStyle = color;
    c.fillText(value, 0, 0);
    c.restore();
  }

  // Brake before the gate and leave it at the same road position after victory.
  // Travel holds while the duel plays out. The effects clock keeps running.
  function roadPosition({ travel, stage }: State) {
    const ramp = 70;
    const span = gateDistance - ramp;
    const origin = (stage - 1) * span;
    const remaining = gateDistance - travel;
    if (stage > 1 && travel < ramp)
      return origin + ramp / 2 + travel ** 2 / (2 * ramp);
    if (remaining < ramp)
      return origin + span + ramp / 2 - remaining ** 2 / (2 * ramp);
    return origin + travel;
  }

  // Integrate the linear grip ramp, including any part of this tick
  // spent at full speed or fully planted. Never repay skipped travel.
  function sampleRoad(fraction: number) {
    const target = Number(heroRunning);
    const ramp = 0.09 * fps;
    const changing = min(fraction, abs(target - runGrip) * ramp);
    const grip = clamp(runGrip + (heroRunning ? fraction : -fraction) / ramp);
    const distance =
      (changing * (runGrip + grip)) / 2 + (fraction - changing) * target;
    return { visualScroll: roadStart + roadDelta * distance, grip };
  }

  // Take one scenery-only exposure as the gate opens. The old sky and
  // causeway fade out behind the action, never over a fighter or its tell.
  function crossing(stage: number, scroll: number, t: number) {
    const f = clamp((t - transition) / (reduced ? 0.35 : 0.69));
    if (f < 1 && !departing && stage > 1) {
      c.save();
      c.resetTransform();
      scenery(stage - 2, scroll, t, false);
      c.restore();
      const scale = min(1, 1200 / max(w, h));
      const still = surface(Math.round(w * scale), Math.round(h * scale));
      still.drawImage(canvas, 0, 0, still.canvas.width, still.canvas.height);
      // Feather the edge exposed as the old paving travels out of view.
      const edge = still.createLinearGradient(
        still.canvas.width * 0.9,
        0,
        still.canvas.width,
        0,
      );
      edge.addColorStop(0, "transparent");
      edge.addColorStop(1, "black");
      still.globalCompositeOperation = "destination-out";
      still.fillStyle = edge;
      still.fillRect(0, 0, still.canvas.width, still.canvas.height);
      departing = { image: still.canvas, scroll };
    }
    scenery(stage - 1, scroll, t, false);
    if (!departing) return;
    if (f >= 1) {
      departing = undefined;
      return;
    }
    c.save();
    const progress = f * f * (3 - 2 * f);
    c.globalAlpha = 1 - progress;
    c.drawImage(departing.image, (departing.scroll - scroll) * unit, 0, w, h);
    if (!reduced) {
      // Trace the passing light with a few windborne flecks of gold leaf.
      c.globalCompositeOperation = "lighter";
      const strength = sin(PI * progress);
      const x = w * (1.5 - 2 * progress);
      const haze = c.createLinearGradient(
        x - 0.51 * w,
        0,
        x + 0.51 * w,
        -0.25 * w,
      );
      haze.addColorStop(0, "#ffc76100");
      haze.addColorStop(0.46, "#ffce78");
      haze.addColorStop(1, "#ffb33d00");
      c.globalAlpha = 0.24 * strength;
      c.fillStyle = haze;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) {
        const px = x + cos(i * 29.6) * w * 0.32;
        const py = floor * (0.68 + 0.34 * sin(i * 4.1) - f * 0.17);
        const r = body * (0.025 + 0.017 * cos(i));
        c.globalAlpha = strength * (0.68 + 0.3 * cos(i * 2 + f * 11));
        ellipse(
          px,
          py,
          r * 1.8,
          r * 0.22,
          "#ffd765",
          sin(i * 3 + f * 6) * 0.53,
        );
        if (i % 4 === 0) star(px, py, r * 2, "#fff7ac", f * 0.76);
      }
    }
    c.restore();
  }
  function paint(s: State, fraction: number, _dt: number) {
    if (!ready()) return;
    escort = s.travel === gateDistance;
    bossId = s.bossId;
    const t = (s.tick + fraction) / fps;
    const { visualScroll } = sampleRoad(fraction);
    marks = marks.filter((m) => t - m.start < 1);
    casts = casts.filter((a) => t - a.start < 0.8);
    const ratio = unit / body;
    const roadScroll = visualScroll * ratio;
    const motionFraction = s.frost ? 0 : fraction;
    const clock = (s.tick + motionFraction - frozenTicks) / fps;
    const visible = s.enemies
      .filter((e) => e.x * unit < w - ox + body)
      .sort((a, b) => b.x - a.x);
    const actors = visible.map((e) => {
      const held = marks.find((m) => m.id === e.id && m.held && m.start > t);
      if (held?.held && held.before && !e.leader && !e.tell)
        return {
          e: { ...held.held, tell: 0, shot: -1 },
          prev: held.held,
          p: held.before,
        };
      const prev = previousFrame?.enemies.find((p) => p.id === e.id);
      return {
        e,
        prev,
        p: pose(
          e,
          s.stage,
          t - (fraction - motionFraction) / fps,
          motionFraction,
          prev,
        ),
      };
    });
    const shot = cameraMove(t, s.travel, marks, casts, portrait, reduced);
    let right = 0.704;
    for (const { e, p } of actors) {
      if (!e.tell && e.kind !== 6) continue;
      right = max(
        right,
        min(0.978, (ox + body * (p.x + (e.kind === 6 ? 0.38 : 0.23))) / w),
      );
    }
    for (const m of marks)
      if (m.target === -6 && m.pose)
        right = max(right, (ox + body * (m.pose.x + 0.58)) / w);
    // One short directional impulse per contact group. Never accumulate
    // displacement across a Tide wave or a multi-target counter.
    let impulse = 0;
    if (!reduced)
      for (const m of marks) {
        const age = t - m.start;
        if (
          age < 0 ||
          age > 0.09 ||
          !m.damage ||
          !m.target ||
          m.kind === fx.hit ||
          m.kind === fx.banish
        )
          continue;
        impulse = max(
          impulse,
          (m.damage < 0 ? 0.017 : 0.009) * (1 - age / 0.09) ** 2,
        );
      }
    const shake = reduced
      ? 0
      : max(0.029 * clamp(1 - (t - hurt) * 8), shot.shake * 0.66);
    // Impacts move the whole contact plane, including the stone underfoot.
    shot.pan += (body / w) * (impulse + shake * sin(73 * t));
    shot.drop += (body / h) * (shake * cos(51 * t) - impulse * 0.37);
    const lens = framing(shot, ox / w, right, floor, body);
    c.save();
    c.translate(lens.shift * w, lens.lift);
    c.scale(lens.zoom, lens.zoom);
    crossing(s.stage, visualScroll, t);
    if (shot.shade > 0) {
      c.fillStyle = "#100d22";
      c.globalAlpha = shot.shade;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
    c.translate(ox, floor);
    c.scale(body, body);
    mist(s.stage - 1, 0, 0, 1.12);
    for (const { p } of actors) mist(s.stage - 1, p.x, p.y, p.size);
    const threats = actors
      .filter(({ e }) => e.tell && !(e.leader && e.slot))
      .sort(
        (a, b) =>
          Number(b.e.kind === 6) - Number(a.e.kind === 6) ||
          a.e.tell - b.e.tell ||
          a.p.x - b.p.x,
      );
    const first = threats[0];
    if (first) v.ground(first.e, motionFraction);
    if (skeletal)
      models!.begin(
        w,
        h,
        ox,
        floor,
        body,
        t,
        (s.stage - 1) % skies.length,
        roadScroll,
      );
    drawLinks(actors, t);
    // Track the current chest socket for reflected shots, chained attacks,
    // and the first sparks on moving targets. After the initial impact
    // let particles fly freely, even when the target changes direction.
    for (const m of marks) {
      if (m.start <= t) collectChip(m);
      // The terrace samples the socket after compression. Keep it over
      // the same stone as the fracture drawn on the impact frame.
      if (m.slam && m.slamX !== undefined)
        m.slam.x = m.slamX + (m.scroll - visualScroll) * ratio;
      if (
        m.target <= 0 ||
        t - m.start > (m.target === 6 ? 0.21 : 0.071) ||
        m.kind === fx.hit ||
        m.kind === fx.evade
      )
        continue;
      const actor = actors.find((a) => a.e.id === m.id);
      if (!actor) continue;
      m.x = actor.p.x / ratio;
      m.y = actor.p.y - actor.p.size * 0.54;
      m.scroll = visualScroll;
    }
    // Honor a switch to reduced motion even halfway through an exposure.
    const exposure = impacts.sample(t);
    const ink = exposure && !motionPreference.matches ? exposure : undefined;
    // Sprites draw here. The rig renderer lays down the same backdrop
    // inside flush, once the pose has resolved the physical contact.
    if (ink) {
      c.save();
      if (!skeletal) inkBackdrop(c, ink, ratio);
    }
    for (const { e, p, prev } of actors) {
      actor(e, p, t, motionFraction);
      if (skeletal) {
        const weapon = models!.foe({
          e,
          p,
          prev,
          bossId,
          time: clock,
          fraction: motionFraction,
          incoming: impactAge(e, marks, t),
          wound: pain(e, t),
          reduced,
          locked: !!s.frost,
        });
        // Follow the club through compression, then leave the fracture at
        // the lowest contact point as the weapon lifts into recovery.
        for (const mark of marks) {
          if (
            mark.id !== e.id ||
            t < mark.start ||
            t - mark.start > 0.085 ||
            (mark.kind !== fx.hit && mark.kind !== fx.evade) ||
            !groundStrike(mark.attack)
          )
            continue;
          if (!mark.slam || weapon.y > mark.slam.y) {
            mark.slam = weapon;
            mark.slamX = weapon.x;
            mark.scroll = visualScroll;
          }
        }
      }
    }
    for (const m of marks)
      if (m.pose) {
        if (skeletal) models!.defeated(m, clock, !!s.frost);
        v.defeat(
          m,
          t,
          sprites?.foes,
          sprites?.flashes,
          ratio,
          elements[4],
          cinders,
          skeletal,
          sprites?.keeper,
        );
      }
    const hero = runner(s, t, visualScroll);
    const sockets = skeletal ? models!.hero(rigFrame(hero)) : undefined;
    const overlay = {
      ink,
      s,
      t,
      fraction: motionFraction,
      actors,
      marks,
      ratio,
      scroll: roadScroll,
      edge: (w - ox) / body,
      hero,
      sockets,
      casts,
    };
    if (!ink) {
      layers.back(overlay);
      spirit.back(overlay);
    }
    if (skeletal) models!.flush(overlay);
    if (ink) {
      c.restore();
      inkContact(c, ink, ratio);
    } else {
      spirit.front(overlay, skeletal);
      const tip = skeletal ? sockets?.tip : paintedTip(hero);
      for (const m of marks) strike(m, t, ratio, visualScroll, tip);
      layers.front(overlay);
      for (const m of marks)
        if (m.pose && m.kind !== fx.banish && t >= m.start)
          breakSeal(c, v, m, t - m.start, reduced);
    }
    occupied.length = 0;
    defenses.clear();
    const world = c.getTransform();
    // Reserve the HUD in screen space, even during a camera push. Move a
    // high warning beside the attacker before it can disappear under the bar.
    const hudBottom =
      (h * (portrait ? 0.31 : s.rule ? 0.3 : 0.22) - world.f) / world.d;
    let warning: Pose | undefined;
    for (const threat of threats) {
      const { e, p } = threat;
      const boss = e.kind === 6;
      if (threat === first) {
        const offset = p.size + (boss ? 0.51 : 0.22);
        const drop = max(0, hudBottom + 0.31 + offset - p.y);
        if (drop)
          warning = { ...p, x: p.x - min(0.76, drop * 1.65), y: p.y + drop };
        occupied.push({
          x: (warning ?? p).x,
          y: (warning ?? p).y - offset,
          half: boss ? 0.39 : 0.31,
          size: boss ? 0.62 : 0.47,
        });
      }
      if (
        e.shot < 0 &&
        [move.rain, move.wave, move.orb, move.volley, move.barrage].some(
          (id) => id === e.move,
        )
      ) {
        occupied.push({
          x: p.x - 0.3 * p.size,
          y: p.y - 0.68 * p.size,
          half: 0.4 * p.size,
          size: 0.54 * p.size,
        });
        if (e.move === move.rain)
          occupied.push({ x: 0, y: -2.1, half: 0.66, size: 0.44 });
      }
    }
    for (const { e, p } of actors) {
      if (e.kind === 6 || e.hp === e.maxHp || e.tell || e.stun || e.leader)
        continue;
      const track = p.sprite >= 3 ? 0.58 : 0.45;
      const y = p.y - p.size - 0.071;
      if (
        occupied.some(
          (b) =>
            abs(b.x - p.x) < b.half + track / 2 && abs(b.y - y) < b.size + 0.08,
        )
      )
        continue;
      occupied.push({ x: p.x, y, half: track / 2, size: 0.074 });
      const left = p.x - track / 2,
        h = 0.064,
        pad = 0.011,
        fillW = Math.max(0, ((track - pad * 2) * e.hp) / e.maxHp);
      // Soft dark drop shadow beneath forged bar
      c.fillStyle = "rgba(8, 5, 10, 0.68)";
      c.fillRect(left - 0.014, y + 0.012, track + 0.028, h + 0.012);
      // Outer oxidized antique-bronze bevel plate
      c.fillStyle = "#7a5832";
      c.fillRect(left - 0.012, y - 0.01, track + 0.024, h + 0.02);
      c.fillStyle = "#c89d60";
      c.fillRect(left - 0.012, y - 0.01, track + 0.024, 0.011);
      // Recessed obsidian trough
      c.fillStyle = "#141018";
      c.fillRect(left, y, track, h);
      // Forged crimson (or soaked aqua) health fill with top sheen
      if (fillW > 0.002) {
        c.fillStyle = e.soaked ? "#1c9bc4" : "#9c1b22";
        c.fillRect(left + pad, y + pad, fillW, h - pad * 2);
        c.fillStyle = e.soaked ? aqua : "#ea4b33";
        c.fillRect(left + pad, y + pad, fillW, (h - pad * 2) * 0.55);
        c.fillStyle = "rgba(255, 240, 214, 0.45)";
        c.fillRect(left + pad, y + pad, fillW, 0.009);
      }
      // Bronze end-cap rivets
      c.fillStyle = "#dfbc82";
      c.fillRect(left - 0.008, y + h * 0.5 - 0.008, 0.014, 0.016);
      c.fillRect(left + track - 0.006, y + h * 0.5 - 0.008, 0.014, 0.016);
    }
    for (let i = marks.length - 1; i >= 0; i--)
      label(marks[i], t, visualScroll, ratio, world, hudBottom);
    // Moving threats and their clocks always have priority over labels.
    for (const { e, p } of actors)
      if (e.shot >= 0 && e.move < move.snipe)
        v.projectile(e, p, clock, motionFraction, cinders);
    layers.warnings(overlay);
    for (const a of actors) {
      if (!a.e.tell) continue;
      if (a === first && warning) {
        // Leave charging orbs on the real hand. Draw only the diamond at
        // the displaced pose, using the released-shot branch of telegraph.
        v.telegraph(a.e, a.p, t, motionFraction, false);
        v.telegraph({ ...a.e, shot: 0 }, warning, t, motionFraction, true);
      } else v.telegraph(a.e, a.p, t, motionFraction, a === first);
    }
    c.restore();
  }
  return { resize, reset, title, paint, update, contactStop, bossState };
}
