import oniAtlas from "./oni.webp";
import stepAtlas from "./footwork.webp";
import cinderAtlas from "./cinders.webp";
import fallen from "./defeat.webp";
import strideAtlas from "./stride.webp";
import cutAtlas from "./katana.webp";
import elementAtlas from "./elements.webp";
import hero from "./hero.webp";
import horde from "./horde.webp";
import attack from "./attack.webp";
import road from "./road.webp";
import maple from "./maples.webp";
import pass from "./pass.webp";
import dusk from "./dusk.webp";
import snow from "./snow.webp";
import rain from "./rain.webp";
import fireflies from "./fireflies.webp";
import aurora from "./aurora.webp";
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
  clamp,
  ease,
  mix,
  type Mark,
  type Pose,
  colors,
  gold,
  orange,
  aqua,
  violet,
  jade,
  red,
} from "./combat-fx.ts";

const { cos, sin, PI, min, max, abs } = Math;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const tau = PI * 2;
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
const strideSize = [0.872, 0.86, 0.914, 0.879, 0.872, 0.925];
const strideAnchor = [0.574, 0.636, 0.636, 0.586, 0.613, 0.608];
const oniSize = [1.478, 1.372, 1.516, 1.176, 1.218, 1.354];
const oniAnchor = [0.56, 0.53, 0.48, 0.58, 0.596, 0.453];
const cutSize = [0.726, 0.97, 0.808, 0.852, 0.86, 0.855];
const cutAnchor = [0.59, 0.452, 0.42, 0.602, 0.42, 0.65];
async function art() {
  const [
    fox,
    a,
    b,
    land,
    props,
    ko,
    run,
    stroke,
    effect,
    demon,
    foot,
    coals,
    ...skies
  ] = [
    hero,
    horde,
    attack,
    road,
    maple,
    fallen,
    strideAtlas,
    cutAtlas,
    elementAtlas,
    oniAtlas,
    stepAtlas,
    cinderAtlas,
    pass,
    dusk,
    snow,
    rain,
    fireflies,
    aurora,
  ].map(load);
  await Promise.all(
    [
      fox,
      a,
      b,
      land,
      props,
      ko,
      run,
      stroke,
      effect,
      demon,
      foot,
      coals,
      ...skies,
    ].map((img) => img.decode()),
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
    [
      sprite(
        a,
        412,
        207,
        356,
        294,
        [
          477, 207, 768, 207, 768, 501, 412, 501, 412, 467, 456, 433, 460, 385,
          488, 355,
        ],
      ),
      sprite(
        b,
        508,
        214,
        255,
        284,
        [508, 214, 548, 214, 651, 221, 693, 242, 763, 242, 763, 498, 508, 498],
      ),
    ],
  ];
  function sheet(
    atlas: HTMLImageElement,
    cells: [number, number, number, number][],
  ) {
    return cells.map((rect) => sprite(atlas, ...rect));
  }
  const strides = sheet(run, [
    [9, 21, 240, 205],
    [257, 19, 218, 215],
    [519, 19, 220, 218],
    [8, 276, 238, 214],
    [257, 274, 210, 225],
    [516, 274, 213, 225],
  ]);
  const cuts = sheet(stroke, [
    [15, 71, 191, 168],
    [249, 28, 260, 213],
    [515, 70, 249, 173],
    [15, 262, 188, 197],
    [239, 264, 268, 192],
    [508, 280, 226, 215],
  ]);
  const elements = sheet(effect, [
    [0, 4, 249, 245],
    [250, 21, 265, 211],
    [516, 0, 252, 254],
    [0, 275, 254, 213],
    [296, 256, 161, 234],
    [484, 280, 284, 205],
  ]);
  const defeated = sheet(ko, [
    [29, 40, 210, 189],
    [261, 14, 248, 227],
    [540, 48, 205, 172],
    [0, 269, 254, 235],
    [255, 259, 230, 237],
    [486, 257, 282, 251],
  ]);
  foes.forEach((pair, i) => pair.push(defeated[i]));
  const cinders = sheet(coals, [
    [0, 0, 248, 250],
    [249, 0, 264, 250],
    [514, 0, 254, 250],
    [0, 296, 260, 172],
    [262, 256, 239, 241],
    [503, 253, 265, 245],
  ]);
  const steps = sheet(foot, [
    [9, 21, 211, 212],
    [255, 20, 212, 213],
    [512, 20, 218, 210],
    [4, 278, 216, 216],
    [254, 254, 209, 241],
    [506, 253, 181, 240],
  ]);
  const stride = strides.map((img, i) => ({
    img,
    size: strideSize[i],
    anchor: strideAnchor[i],
  }));
  const contact = {
    img: sprite(fox, 513, 27, 210, 206),
    size: 0.874,
    anchor: 0.615,
  };
  const footwork = [
    stride[0],
    contact,
    { img: steps[0], size: 0.862, anchor: 0.61 },
    stride[1],
    stride[2],
    { img: steps[2], size: 0.91, anchor: 0.616 },
    stride[3],
    contact,
    { img: steps[1], size: 0.861, anchor: 0.623 },
    stride[4],
    stride[5],
    { img: steps[2], size: 0.91, anchor: 0.616 },
  ];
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
  return {
    poses,
    footwork,
    steps,
    cinders,
    cuts,
    elements,
    foes,
    flashes: foes.map((pair) => pair.map(white)),
    land,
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

export async function scene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d", { alpha: false })!;
  const v = canvasArt(c, reduced);
  const { glow, ellipse, ring, star } = v;
  const {
    poses,
    footwork,
    steps,
    cinders,
    cuts,
    elements,
    foes,
    flashes,
    land,
    skies,
    tree,
    gate,
    lamp,
  } = await art();
  let w = 1,
    h = 1,
    floor = 1,
    unit = 1,
    body = 1,
    ox = 1,
    portrait = true;
  let marks: Mark[] = [];
  let lastCut = -100,
    transition = -100,
    hurt = -100,
    combo = 0,
    reach = 1,
    attackY = 0;
  let previousFrame: State | undefined;
  function resize() {
    const dpr = min(
      2.75,
      devicePixelRatio,
      2160 / max(canvas.clientWidth, canvas.clientHeight),
    );
    w = canvas.width = Math.round(canvas.clientWidth * dpr);
    h = canvas.height = Math.round(canvas.clientHeight * dpr);
    portrait = h > w;
    floor = h * (portrait ? 0.66 : 0.704);
    ox = w * (portrait ? 0.212 : 0.218);
    unit = (w * 0.782) / 685;
    body = min(h * 0.204, w * (portrait ? 0.222 : 0.137));
  }
  resize();
  function reset() {
    lastCut = transition = -100;

    marks = [];
    hurt = -100;
    combo = 0;
    reach = 1;
    attackY = 0;
    previousFrame = undefined;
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
  function shadow(x: number, size: number) {
    c.fillStyle = "#26172ba3";
    c.beginPath();
    c.ellipse(x, floor + size * 0.005, size * 0.39, size * 0.052, 0, 0, tau);
    c.fill();
  }
  function scenery(
    stageIndex: number,
    scroll: number,
    t: number,
    menu: boolean,
  ) {
    // Each circuit changes the panorama and keeps the area's props and particles.
    const index = stageIndex % 3;
    const bg = skies[stageIndex % skies.length];
    const skyH = max(floor * 1.08, w * 0.5628);
    const skyW = (skyH * bg.width) / bg.height;
    const stretch = skyW - w;
    const drift = menu ? 0 : 0.19 * sin(scroll * 0.00048);
    const pan = portrait ? 0.37 + drift : 0.47 + drift;
    c.drawImage(bg, -stretch * pan, (floor - skyH) * 0.11, skyW, skyH);
    // The procession of shrine gates, trees and lamps moves independently of
    // the distant panorama and the stone course under the runner's feet.
    const span = max(w * 1.16, h * 0.85);
    const treeH = min(w * 0.49, h * 0.58);
    if (menu) {
      draw(tree, w * 0.036, floor, treeH * 1.06, 1, 0.22);
      draw(tree, w * 0.967, floor, treeH * 0.74, -1, 0.22);
      draw(lamp, w * 0.087, floor, treeH * 0.26);
      draw(lamp, w * 0.92, floor, treeH * 0.24);
    } else {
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
      const step = span * (index === 1 ? 0.31 : 0.48);
      for (let x = -(scroll * unit * 0.78) % step; x < w + step; x += step) {
        const lx = x + 0.08 * w;
        draw(lamp, lx, floor, treeH * 0.31);
        if (index === 1)
          glow(
            lx,
            floor - treeH * 0.185,
            treeH * (0.106 + 0.012 * sin(t * 6)),
            orange,
          );
      }
    }
    const tile = max(w * 0.88, h * 0.89);
    const start = -(scroll * unit) % tile;
    const y = floor - (tile * 498) / 1672;
    c.fillStyle = "#031122";
    c.fillRect(0, floor, w, h - floor);
    for (let x = start; x < w; x += tile)
      c.drawImage(land, x, y, tile + 1, (tile * 941) / 1672);
    const g = c.createLinearGradient(0, floor + tile * 0.01, 0, h);
    g.addColorStop(0, "#06112200");
    g.addColorStop(0.48, "#071220c5");
    g.addColorStop(1, "#05101df0");
    c.fillStyle = g;
    c.fillRect(0, floor, w, h - floor);
    // Floating leaves in front and distant specks behind the combat plane.
    for (let j = 0; j < 48; j++) {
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
      const y = ((j * 0.373 + k * (0.046 + r * 0.064)) % 1) * floor;
      c.save();
      c.translate(x, y);
      c.rotate(j + k * 2.6);
      const s = body * (0.012 + 0.026 * r);
      c.fillStyle =
        index === 2
          ? "#fff"
          : index === 1
            ? "#ffdb75"
            : j % 2
              ? "#fc4c20"
              : "#af2614";
      c.globalAlpha = 0.45 + 0.48 * r;
      c.beginPath();
      c.ellipse(0, 0, s, s * (0.1 + 0.33 * abs(sin(k * 3 + j))), 0, 0, tau);
      c.fill();
      c.restore();
    }
  }
  function title(t: number) {
    scenery(0, 0, t, true);
    const size = min(w * 0.293, h * 0.316);
    const x = w * 0.268;
    shadow(x, size);
    draw(poses[0], x, floor, size, 1, 0.65);
    const demon = min(w * 0.335, h * 0.383);
    shadow(w * 0.765, demon);
    draw(foes[5][0], w * 0.765, floor, demon, 1, 0.58);
    const batY =
      floor -
      demon * (portrait && w / h < 0.75 ? 0.94 : 0.58) +
      sin(t * 3) * demon * 0.044;
    draw(
      foes[2][reduced ? 0 : Math.floor(t * 5) % 2],
      w * (portrait && w / h < 0.75 ? 0.614 : 0.539),
      batY,
      size * 0.47,
    );
  }
  // All effect coordinates share a continuous clock even between combat ticks.
  // A bigger enemy is kept clear of the hero's body on very narrow screens.
  const heights = [0.68, 0.56, 0.54, 1.16, 0.9, 1.46];
  const baseAnchors = [0.45, 0.5, 0.53, 0.5, 0.55, 0.58];
  const attackAnchors = [0.42, 0.56, 0.5, 0.59, 0.61, 0.5];
  const heightsAttacking = [1.24, 0.95, 1, 0.8, 0.76, 1.24];
  function pose(
    e: Enemy,
    stage: number,
    t: number,
    fraction: number,
    prev?: Enemy,
  ): Pose {
    const k = e.kind;
    const sprite = k === 6 ? 3 + ((stage - 1) % 3) : k - 1;
    const phase = t * (k === 2 ? 16 : 12) + e.id * 1.8;
    const tell = e.tell > 0,
      airborne = sprite === 2 || sprite === 4;
    const leap = mix(prev?.leap ?? e.leap, e.leap, fraction) / 100;
    const step =
      reduced || airborne || tell || e.open || e.stun ? 0 : max(0, sin(phase));
    const lift = airborne
      ? (sprite === 2 ? 1.04 : k === 6 ? 0.32 : 0.79) +
        (reduced ? 0 : sin(t * 4 + e.id) * 0.091)
      : 0;
    // Different enemies hold their silhouette through the windup, then
    // commit to the strike on different beats.
    let attack = false;
    switch (sprite) {
      case 0:
        attack = tell && e.tell > 3;
        break;
      case 1:
        attack = tell ? e.tell > 9 : step > 0.34;
        break;
      case 2:
        attack = sin(phase) > 0;
        break;
      case 3:
        attack = !!e.open || (tell && e.tell < 4);
        break;
      case 4:
        attack = tell && e.tell < e.windup * 0.75;
        break;
      case 5:
        attack = tell && e.tell > 7;
        break;
    }
    let frame = Number(attack);
    const height = heights[k - 1];
    let size = height * (attack ? heightsAttacking[sprite] : 1);
    let anchor = (attack ? attackAnchors : baseAnchors)[sprite];
    const left = mix(prev?.x ?? e.x, e.x, fraction);
    const rest = max(
      airborne ? 0.74 : k === 6 ? 1.45 : 0.88,
      (left * unit) / body,
    );

    // Stage distance controls the approach. At contact use a body-relative
    // socket so a claw reaches the fox's mask at any screen aspect ratio.
    const timing = e.tell - fraction;
    const landed = marks.findLast(
      (m) => m.id === e.id && (m.kind === fx.hit || m.kind === fx.evade),
    );
    const incoming = landed ? t - landed.start : 1;
    const target =
      k === 3 ? 0.283 : k === 2 ? 0.51 : k === 1 ? 0.54 : k === 4 ? 1.06 : 1.27;
    const windup = e.move === move.pounce ? 8 : e.move === move.slam ? 9 : 6;
    const melee =
      e.move === move.pounce ||
      e.move === move.rush ||
      e.move === move.slam ||
      e.move === move.slash;
    const forward = tell
      ? clamp(1 - timing / windup) ** 1.6
      : 1 - ease((incoming - 0.04) / 0.28);
    const contact = melee ? forward : 0;
    const wound = marks.findLast(
      (m) => m.id === e.id && m.damage && m.kind !== fx.hit,
    );
    const pain = wound ? t - wound.start : 1;
    const recoil =
      ease(pain / 0.059) * (1 - ease((pain - 0.063) / 0.21)) * (1 - contact);
    const x = mix(rest, target, contact) + recoil * (k === 6 ? 0.08 : 0.17);
    let y = -lift - leap - step * 0.056;
    if (k === 3) {
      y = mix(y, -0.392, contact);
      if (contact > 0.31) frame = 0;
    }
    if (k === 2 && contact > 0.04) y -= 0.087 * contact;
    if (k === 1 && contact > 0.16) {
      frame = 1;
      size = 0.8;
      anchor = 0.44;
      y -= 0.039 * contact;
    }
    if (k === 6 && sprite === 3) {
      // The Oni has a separate, heavier set of cels for jumping, charging
      // and the planted release of the flame wave.
      const stance =
        e.retreat || recoil > 0.45
          ? 5
          : e.open ||
              e.shot >= 0 ||
              (tell && e.move === move.slam && timing < 2)
            ? 3
            : !tell
              ? 0
              : e.move === move.rush && timing < 12
                ? 4
                : (e.move === move.slam && timing < 18) ||
                    (e.move === move.wave && timing < 30)
                  ? 2
                  : 1;
      frame = 3 + stance;
      size = oniSize[stance];
      anchor = oniAnchor[stance];
      if (e.retreat > 0)
        y -= sin(PI * clamp((e.retreat - fraction) / 18)) * 0.22;
    } else if (k === 6 && sprite === 5 && e.shot >= 0) {
      frame = 0;
      size = height;
      anchor = 0.58;
    }
    // A countered leap can return to the ground at a different time than
    // an unopposed lunge. Keep the stun and landing planted in either case.
    const angle = reduced
      ? 0
      : k === 3
        ? -0.49 * contact + 0.4 * recoil
        : (k === 6 ? 0.085 : 0.29) * recoil -
          (k === 1 ? 0.66 : k === 2 ? 0.19 : 0) * contact;
    return { x, y, sprite, size, anchor, frame, angle };
  }
  function actor(e: Enemy, p: Pose, t: number, fraction: number) {
    const { x, y, sprite, size, anchor, frame } = p;
    const img = foes[sprite][frame];
    const boss = e.kind === 6;
    if (sprite !== 2 && sprite !== 4)
      ellipse(x, 0, (size * 0.39) / (1 - y * 0.42), size * 0.048, "#26172b99");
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
      ellipse(x, 0, 0.6, 0.082, "#ffb300aa");
      ellipse(x, 0, 0.59, 0.05, "#fff1a0");
    }
    if (!reduced && e.tell > 0 && e.move === move.rush && e.tell < 11) {
      for (let i = 3; i > 0; i--) {
        c.globalAlpha = 0.37 - i * 0.092;
        v.draw(img, x + i * 0.22, y, size, anchor);
      }
      c.globalAlpha = 1;
    }
    c.save();
    c.translate(x, y);
    c.rotate(p.angle);
    v.draw(img, 0, 0, size, anchor);
    if (e.flash) {
      c.globalAlpha = max(0, e.flash - fraction) * 0.088;
      v.draw(flashes[sprite][frame], 0, 0, size, anchor);
    }
    c.restore();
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
    if (e.hp < e.maxHp && !boss) {
      const track = sprite >= 3 ? 0.71 : 0.51,
        top = y - size - 0.056;
      c.fillStyle = "#201b24";
      c.fillRect(x - track / 2, top, track, 0.049);
      c.fillStyle = e.soaked ? aqua : "#ff572f";
      c.fillRect(x - track / 2, top, (track * e.hp) / e.maxHp, 0.034);
    }
    if (e.open && boss) {
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * tau) / 3;
        star(x + cos(a) * 0.32, y - size + sin(a) * 0.073, 0.111, "#fff1bf", a);
      }
    }
  }
  function runner(s: State, t: number, scroll: number, fraction: number) {
    const advance = scroll / 141 + t * 0.48;
    const age = t - lastCut;
    const ready = s.swing <= 4 && s.enemies.some((e) => e.x < 274 || e.open);
    const settling =
      s.travel === gateDistance && !s.enemies.some((e) => e.kind === 6);
    const guarding = s.enemies.some((e) => e.kind === 6 || e.x < 287 || e.open);
    const sinceHit = t - hurt;
    const stagger = sinceHit < 0.135;
    const dash = clamp((s.dash - fraction) / 15);
    const recoil = ease(sinceHit / 0.04) * (1 - ease((sinceHit - 0.09) / 0.17));
    const follow = ease(age / 0.05) * (1 - ease((age - 0.1) / 0.18));
    const leap = combo === 3 || attackY < -0.93;
    const touchdown = 0.255;
    const jump = leap
      ? sin(PI * clamp(age / touchdown)) * (attackY < -0.93 ? 0.49 : 0.22)
      : 0;
    let x = dash ? sin(dash * PI) * 0.44 : 0.17 * follow - 0.17 * recoil;
    let y = -jump;
    let img = poses[0],
      size = 1,
      anchor = 0.65;
    let running = false;
    if (stagger) {
      img = steps[3];
      size = 0.91;
      anchor = 0.54;
      y = 0;
    } else if (dash && !settling) {
      img = poses[2];
      size = 0.74;
      anchor = 0.45;
      y = -0.046;
    } else if (age >= 0 && age < (leap ? 0.345 : 0.28)) {
      if (age < (leap ? touchdown : 0.15)) {
        const frame = leap ? 4 : combo === 1 ? 1 : 2;
        img = cuts[frame];
        size = cutSize[frame];
        anchor = cutAnchor[frame];
      } else {
        const frame = leap ? 5 : combo === 1 ? 2 : 0;
        img = cuts[frame];
        size = cutSize[frame];
        anchor = cutAnchor[frame];
      }
    } else if (settling) {
      img = steps[5];
      anchor = 0.62;
      size = 1;
    } else if (ready) {
      const airborne = s.enemies.some(
        (e) => e.x < 240 && (e.kind === 5 || e.kind === 3),
      );
      if (airborne || s.combo === 2) {
        img = cuts[3];
        size = cutSize[3];
        anchor = cutAnchor[3];
        y = -0.053 * (1 - s.swing / 5);
      } else {
        img = poses[1];
        anchor = 0.56;
      }
    } else if (guarding || age < 0.368) {
      img = steps[4];
      size = 0.978;
      anchor = 0.63;
    } else {
      running = true;
      const beat = advance % 1;
      const i = Math.floor(beat * footwork.length);
      const cel = footwork[i];
      img = cel.img;
      anchor = cel.anchor;
      size = cel.size;
      const cycle = (beat * 2 + 0.898) % 1;
      const air = sin(PI * clamp((cycle - 0.5) * 2));
      y = reduced ? 0 : -air * 0.08;
      x += 0.024 * sin(cycle * tau);
    }
    ellipse(x, 0, 0.39 / (1 - y), 0.055, "#26172baa");
    if (s.shield) {
      const r = 0.637;
      ellipse(x, y - 0.48, r, r, "#04ebae39");
      ring(x, y - 0.48, r, "#e1fff3", 0.022);
      ring(
        x,
        y - 0.48,
        r * 1.043,
        "#00b779",
        0.02,
        t,
        min(tau, (tau * s.shield) / 60),
      );
      for (let j = 0; j < 4; j++) {
        const a = t * 2 + j * PI * 0.5;
        star(x + r * cos(a), y - 0.48 + r * sin(a), 0.057, "#eaffdc", a);
      }
    }
    if (!stagger && !settling && (dash || follow > 0.1)) {
      c.save();
      for (let i = 3; i > 0; i--) {
        c.globalAlpha = (0.35 - i * 0.09) * (dash ? 1 : follow);
        v.draw(
          img,
          x - i * (dash ? 0.22 : 0.106),
          y + i * jump * 0.18,
          size,
          anchor,
        );
      }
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
    v.draw(img, x, y, size, anchor);
    if (running && !reduced) {
      for (let j = 0; j < 6; j++) {
        const f = (advance * 2 + j * 0.16) % 1;
        c.globalAlpha = (1 - f) * 0.6;
        ellipse(
          x - 0.21 - f * 0.94,
          -0.018 - f * 0.127,
          0.043 + f * 0.041,
          0.022 + f * 0.033,
          "#f9ca83",
        );
      }
      c.globalAlpha = 1;
    }
  }

  function update(s: State, previous: State) {
    previousFrame = previous;
    const tick = s.tick / fps;
    if (s.effects.some((e) => e.kind === fx.hit && e.damage)) hurt = tick;
    // Resolve all game events on their actual tick. Only the presentation
    // follows the blade from the closest victim to the furthest victim.
    const kills = s.effects
      .filter((e) => e.target < 0 && e.kind !== fx.banish)
      .sort((a, b) => a.x - b.x);
    const swing = max(tick, hurt + 0.135);
    for (const e of s.effects) {
      const k = e.kind;
      const blade = k === fx.cut || k === fx.finish || k === fx.riposte;
      const order = e.target < 0 ? kills.indexOf(e) : 0;
      const delay = order > 0 ? min(0.18, order * 0.062) : 0;
      const start = (blade ? swing : tick) + delay;
      const source = previous.enemies.find((a) => a.id === e.id);
      const shape = source ? pose(source, previous.stage, start, 1) : undefined;
      const before =
        source && e.target < 0 && start > tick
          ? pose(source, previous.stage, tick, 1)
          : undefined;
      const y = shape ? shape.y - shape.size * 0.54 : -0.5;
      const x = shape ? (shape.x * body) / unit : e.x;
      if (blade) {
        if (swing !== lastCut) {
          reach = 0;
          attackY = 0;
        }
        lastCut = swing;
        combo = s.combo;
        reach = max(reach, x);
        attackY = min(attackY, y);
      }
      if (k === fx.gate) transition = tick;
      marks.push({
        ...e,
        x,
        start,
        y,
        scroll: s.distance,
        pose: e.target < 0 ? shape : undefined,
        attack: source?.move,
        tick,
        before,
        order,
      });
    }
  }

  function slash(t: number) {
    const f = (t - lastCut) / 0.274;
    if (f >= 1 || f < 0) return;
    c.save();
    const high = attackY < -0.93;
    const swing = combo === 2 ? -1 : 1;
    const w = ease(f * 2);
    const distance = max(1.02, (reach * unit) / body);
    const x = 0.38 + distance * (0.26 + 0.47 * w);
    const y = mix(-0.46, attackY, 0.72);
    const rotation =
      (high ? -0.45 : 0.08) + swing * (-1.22 + 1.58 * ease(f * 1.15));
    c.translate(x, y);
    c.rotate(rotation);
    c.scale(1, swing);
    c.globalAlpha = clamp((1 - f) * 1.67);
    const size = combo === 3 ? 1.75 : 1.29;
    v.draw(elements[0], 0, size * 0.48, size);
    if (combo === 3) {
      c.rotate(-0.29);
      c.globalAlpha *= 0.65;
      v.draw(elements[0], -0.24, 0.49, 1.09);
    }
    c.restore();
  }

  function cast(k: number, f: number) {
    if (f >= 1) return;
    c.save();
    c.globalAlpha = clamp(1.7 * (1 - f));
    const edge = (w - ox) / body;
    if (k === fx.dash) {
      const x = mix(0.07, edge + 0.62, ease(f));
      for (let i = 0; i < 10; i++) {
        const y = -0.73 + i * 0.06;
        const tip = x + sin(i * 72) * 0.31,
          end = tip - (0.3 + i * 0.07) * edge;
        c.fillStyle = [red, orange, gold, "#fff9d8"][i % 4];
        c.beginPath();
        c.moveTo(end, y + 0.18);
        c.lineTo(tip, y - 0.1);
        c.lineTo(tip + 0.38, y - 0.18);
        c.lineTo(tip, y);
        c.fill();
      }
      v.draw(elements[5], x, 0.031, 1.04, 0.83);
    } else if (k === fx.tide) {
      const x = mix(0.12, edge + 1.8, 1 - (1 - f) ** 2);
      for (let j = 3; j >= 0; j--) {
        const r = 1.18 - j * 0.231;
        v.draw(elements[1], x - j * 0.57, 0.011, r);
      }
      if (!reduced) {
        for (let j = 0; j < 14; j++) {
          const age = (j * 0.41 + f * 1.65) % 1;
          const drift = 0.13 + sin(j * 57) * 0.49;
          ellipse(
            x + drift - 0.78 * age,
            -0.76 - sin(age * PI) * (0.4 + 0.4 * drift),
            0.022,
            0.053,
            j % 3 ? aqua : "white",
            age - 0.6,
          );
        }
      }
    } else if (k === fx.bloom) {
      const bloom = ease(f * 3);
      const size = 0.94 * bloom;
      c.translate(0, -0.58 - 0.54 * ease(f));
      glow(0, 0, size * 0.84, jade);
      v.draw(elements[3], 0, 0.5 * size, size);
      for (let i = 0; i < 9; i++) {
        const a = (tau * i) / 9;
        const r = 0.29 + ease(f) * 0.76;
        ellipse(
          cos(a) * r,
          sin(a) * r,
          0.032,
          0.11,
          i % 2 ? jade : "#fffce6",
          a + f * PI,
        );
      }
    }
    c.restore();
  }

  function arc(x: number, y: number, tx: number, ty: number, seed: number) {
    const path = new Path2D();
    path.moveTo(x, y);
    for (let j = 1; j <= 19; j++) {
      const f = j / 19;
      const u = mix(x, tx, f),
        v = mix(y, ty, f);
      const offset = sin(f * PI);
      const dx = sin(seed + j * j * 31) * 0.134 * offset,
        dy = sin(j * j * 99.1) * 0.123 * offset;
      path.lineTo(u + dx, v + dy);
      if (j % 7 === 0) {
        path.lineTo(u + 0.15, v - 0.09);
        path.lineTo(u + 0.28, v - 0.31);
        path.moveTo(u + dx, v + dy);
      }
    }
    v.line(path, "#59159678", 0.16);
    v.line(path, violet, 0.079);
    v.line(path, "#fffaff", 0.027);
  }

  function strike(m: Mark, t: number, unit: number) {
    const age = t - m.start,
      k = m.kind;
    const x = m.x * unit,
      y = m.y;
    if (
      age < 0 ||
      k === fx.gate ||
      k === fx.banish ||
      (!m.target && k === fx.dash)
    )
      return;
    const incoming = k === fx.hit || k === fx.evade;
    const color = colors[k] || gold;
    if (incoming && age < 0.28 && m.attack === move.slam) {
      const f = age / 0.28;
      c.save();
      c.globalAlpha = 1 - f;
      const slam = k === fx.evade ? aqua : m.damage ? orange : jade;
      glow(0.13, -0.13, 0.61, slam);
      v.draw(cinders[2], 0.27, 0.055, 0.51 + ease(f * 3) * 0.55);
      v.draw(cinders[4], 0.35, -0.1, 1.42 * ease(f * 2));
      c.restore();
    } else if (
      incoming &&
      age < 0.18 &&
      (m.attack === move.pounce ||
        m.attack === move.slash ||
        m.attack === move.rush)
    ) {
      const f = age / 0.18;
      c.save();
      c.translate(0.21, -0.566);
      c.rotate(m.attack === move.pounce ? -0.62 : 0.57);
      c.globalAlpha = clamp(1 - f);
      v.draw(cinders[3], -0.12 * f, 0.15, 0.31);
      c.restore();
    } else if (k === fx.bolt && age < 0.35) {
      c.save();
      c.globalAlpha = clamp(1.6 - age * 4.5);
      arc(x + 0.4, y - 3.7, x, y, m.id + Math.floor(age * 12));
      v.draw(elements[2], x, y + 0.71, 1.42);
      c.restore();
    } else if (
      (k === fx.ember || k === fx.reflect || k === fx.riposte) &&
      age < 0.247
    ) {
      const f = ease(age * 5.8);
      c.save();
      c.globalAlpha = clamp(2 - age * 8);
      const sourceX = k === fx.ember ? -0.48 : 0.31,
        sourceY = k === fx.ember ? -1.04 : -0.47;
      const beam = new Path2D();
      beam.moveTo(sourceX, sourceY);
      beam.quadraticCurveTo(
        x * 0.6,
        y - 0.1,
        mix(sourceX, x, f),
        mix(sourceY, y, f),
      );
      v.line(beam, color, 0.083);
      v.line(beam, "#fff8dd", 0.023);
      glow(mix(sourceX, x, f), mix(sourceY, y, f), 0.28, color);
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
  function label(m: Mark, t: number, s: State, unit: number) {
    const k = m.kind,
      age = t - m.start;
    if (age < 0 || age > 0.78) return;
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
    const crit = m.damage < 0;
    const value =
      text ||
      (incoming ? "−" : k === fx.bloom ? "+" : "") +
        abs(m.damage) +
        (crit ? "!" : "");
    const color = crit
      ? "#ffc328"
      : k === fx.parry || k === fx.evade
        ? "#57efff"
        : incoming
          ? "#ff7757"
          : k === fx.bloom || k === fx.reflect
            ? "#62ffb9"
            : "#fff7dd";
    const size =
      (crit ? 0.286 : text ? 0.18 : 0.192) * (0.83 + 0.17 * ease(age * 14));
    const drift = (s.distance - m.scroll) * 0.23;
    const x =
      incoming || !m.target
        ? 0
        : min((w - ox) / body - 0.28, (m.x - drift) * unit);
    let y =
      (incoming || !m.target ? -0.69 : m.y) -
      0.245 -
      age * 0.84 -
      0.19 * ease(age * 6);
    const half = value.length * size * 0.315;
    // Draw new labels nearest the impact and push older, fading numbers
    // upward when several elemental hits share the same target.
    for (const box of occupied) {
      if (
        abs(box.x - x) < box.half + half &&
        abs(box.y - y) < max(size, box.size) * 1.15
      )
        y = box.y - box.size * 1.21;
    }
    occupied.push({ x, y, half, size });
    c.save();
    c.translate(x, y);
    // Keep a generous nominal font size for engines that round subpixel text.
    c.scale(0.01, 0.01);
    c.textAlign = "center";
    c.font = "italic 900 " + size * 100 + "px Barlow,sans-serif";
    c.globalAlpha = clamp((0.78 - age) * 4);
    c.lineWidth = size * 18;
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

  function paint(s: State, fraction: number, _dt: number) {
    const t = (s.tick + fraction) / fps;
    const scroll = mix(
      roadPosition(previousFrame ?? s),
      roadPosition(s),
      fraction,
    );
    scenery(s.stage - 1, scroll, t, false);
    marks = marks.filter((m) => t - m.start < 1);
    const bossDown = marks.find((m) => m.target === -6);
    const age = bossDown ? t - bossDown.start : 1;
    if (bossDown && !reduced) {
      c.fillStyle = "#150f22";
      c.globalAlpha = clamp(1 - age * 1.45) * 0.48;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
    const hit = clamp(1 - (t - hurt) * 6);
    const shake = reduced ? 0 : max(0.057 * hit, 0.077 * clamp(1 - age * 4));
    const ratio = unit / body;
    c.save();
    c.translate(
      ox + body * shake * sin(83 * t),
      floor + body * shake * cos(71 * t),
    );
    c.scale(body, body);
    const visible = s.enemies
      .filter((e) => e.x * unit < w - ox + body)
      .sort((a, b) => b.x - a.x);
    const actors = visible.map((e) => {
      const prev = previousFrame?.enemies.find((p) => p.id === e.id);
      return { e, prev, p: pose(e, s.stage, t, fraction, prev) };
    });
    for (const { e, p } of actors) actor(e, p, t, fraction);
    for (const m of marks)
      if (m.pose) v.defeat(m, t, foes, flashes, ratio, elements[4], cinders);
    for (const { e, p, prev } of actors)
      if (e.shot >= 0) v.projectile(e, p, prev, t, fraction, cinders);
    let mask = 0;
    for (const m of marks) {
      if (t < m.start) continue;
      if (m.kind === fx.dash || m.kind === fx.tide || m.kind === fx.bloom) {
        const flag = 1 << m.kind;
        if (!(mask & flag))
          cast(m.kind, (t - m.start) / (m.kind === fx.bloom ? 0.77 : 0.46));
        mask |= flag;
      }
    }
    runner(s, t, scroll, fraction);
    slash(t);
    for (const m of marks) strike(m, t, ratio);
    occupied.length = 0;
    for (const { e, p } of actors)
      if (e.tell > 0) {
        const r = e.kind === 6 ? 0.168 : 0.119;
        occupied.push({
          x: p.x,
          y: p.y - p.size - r * 0.91,
          half: r,
          size: r * 2.2,
        });
      }
    for (let i = marks.length - 1; i >= 0; i--) label(marks[i], t, s, ratio);
    for (const { e, p } of actors)
      if (e.tell > 0) v.telegraph(e, p, t, fraction);
    c.restore();
    if (t - transition < 0.65 && !reduced) {
      c.fillStyle = "#ffedd1";
      c.globalAlpha = clamp(1 - (t - transition) / 0.65) * 0.72;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
  }
  return { resize, reset, title, paint, update };
}
