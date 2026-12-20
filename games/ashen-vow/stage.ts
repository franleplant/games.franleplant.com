import type { Rig } from "./model-kit.ts";
import type { OverlayFrame } from "./overlays.ts";
import { fx } from "./sim.ts";

export function snowStage(area: number) {
  return area === 2 || area === 5 || area === 6;
}

// Match modelStage's orthographic view for both casts and sole contacts.
export const pitch = Math.sin((14 * Math.PI) / 180);
export const rise = Math.cos((14 * Math.PI) / 180);

// Paint only the scenery. Rig exposure is handled by the same envelope
// in stage-light, leaving the blade, warning marks and HUD at full value.
export function signatureShade(
  c: CanvasRenderingContext2D,
  tint: string,
  strength: number,
) {
  if (strength <= 0) return;
  c.save();
  c.resetTransform();
  c.fillStyle = tint;
  c.globalAlpha *= strength;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.restore();
}

export function dustBank() {
  return new Path2D(
    "M0 0Q.39 -.06 .6 -.49Q.65 -.63 .75 -.49C.86 -1.05 1.29 -.76 .97 -.37Q1.22 -.13 1.46 -.23Q1.14 .15 0 0",
  );
}

// Local road coordinates. The bank rolls out first, then caught leaves
// flutter down on different arcs as the pressure front loses speed.
export function roadDebris(c: CanvasRenderingContext2D) {
  const dust = dustBank();
  const maple = new Path2D(
    "M0 .51 L-.76 .64 -.6 .36 -1 -.04 -.59 -.03 -.64 -.46 -.26 -.23 " +
      "L-.32 -.82 -.13 -.67 0 -1.19 .17 -.66 .36 -.8 .25 -.22 " +
      "L.68 -.5 .57 -.05 1 -.1 .63 .34 .79 .63 .08 .51 .13 1.04 .04 1Z",
  );
  const vein = new Path2D(
    "M.03 .54 L-.06 .18 -.52 -.01 -.07 .08 0 -.81 .07 .14 .51 .01 .07 .27Z",
  );
  return (u: number, side: number, seed: number) => {
    const front = 1 - (1 - u) ** 3;
    for (let i = 0; i < 6; i++) {
      const j = seed + i;
      const dir = side && i % 3 ? side : i % 2 ? 1 : -1;
      const reach = 0.64 + 0.24 * Math.sin(j * 17);
      if (i < 4 && u < 0.68) {
        c.save();
        c.globalAlpha *= 0.61 * (1 - u / 0.68) ** 2;
        c.translate(dir * front * reach, 0.04 * Math.cos(j * 4));
        c.scale(dir * (0.13 + front * 0.39), 0.04 + front * 0.24 * reach);
        c.fillStyle = i % 2 ? "#ffe0b9" : "#c18d72";
        c.fill(dust);
        c.restore();
      }
      const flight = Math.sin(Math.PI * u);
      const turn = j * 3.1 + dir * u * 8;
      const x =
        dir * (0.09 + front * reach * 1.34) + 0.11 * flight * Math.sin(turn);
      const z = 0.08 * Math.cos(j * 7);
      const h =
        flight * (0.32 + 0.18 * Math.cos(5 * j) + 0.06 * Math.cos(turn));
      const r = 0.041 + 0.012 * Math.sin(j);
      c.save();
      c.translate(x, z);
      c.fillStyle = "#27152965";
      c.fillRect(-r, 0, 2 * r, 0.012);
      c.translate(0, -h);
      c.rotate(turn);
      c.scale(r, r * (0.58 + 0.42 * Math.sin(turn * 1.4)));
      c.fillStyle = i % 3 ? "#e34617" : "#ff991d";
      c.strokeStyle = "#6e1920";
      c.lineWidth = 0.17;
      c.stroke(maple);
      c.fill(maple);
      c.fillStyle = "#ffe39a";
      c.fill(vein);
      c.restore();
    }
  };
}

// One reusable print per material. Work in the plane of the flagstones,
// then foreshorten the whole drawing at the same angle as the road.
export function terracePrint(kind: number) {
  const tile = document.createElement("canvas");
  tile.width = 512;
  tile.height = 144;
  const g = tile.getContext("2d")!;
  g.translate(256, 72);
  g.scale(224, 224 * pitch);
  const { sin, cos, PI } = Math;
  const tau = 2 * PI;
  function stain(inner: string, rim: string) {
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1.1);
    glow.addColorStop(0, inner);
    glow.addColorStop(0.52, rim);
    glow.addColorStop(1, rim.slice(0, 7) + "00");
    g.fillStyle = glow;
    g.fillRect(-1.1, -1.1, 2.2, 2.2);
  }
  function edge(path: Path2D, color: string, size: number) {
    g.strokeStyle = color;
    g.lineWidth = size;
    g.stroke(path);
  }
  function pool(radius: number, roughness: number, steps: number) {
    const path = new Path2D();
    for (let i = 0; i < steps; i++) {
      const a = (tau * i) / steps;
      const r = radius + roughness * (sin(5 * a) + 0.6 * cos(13 * a));
      path.lineTo(cos(a) * r, sin(a) * r);
    }
    path.closePath();
    return path;
  }
  if (kind === fx.dash) {
    // A loaded heel cuts a wide trough. Loose grit briefly lifts the
    // sole, leaving gaps before the toe scores the last sliver of stone.
    const skid = new Path2D(
      "M-.99 .21L-.92 .06 -.72 .015 -.76 .042 -.39 -.12 -.5 -.041 " +
        "L-.35 -.071 -.81 .22 -.74 .152 -.94 .29Z " +
        "M-.31 -.11Q-.12 -.21 .16 -.214L.06 -.176 -.34 -.038Z " +
        "M.19 -.2L.34 -.244 .31 -.221Q.63 -.27 1 -.4Q.47 -.19 .19 -.2Z " +
        "M-.82 .34L-.57 .18 -.61 .24 -.15 .034 -.69 .35Z " +
        "M-.03 .004Q.21 -.1 .55 -.127L.17 -.031Z " +
        "M-.92 -.024L-.64 -.17 -.68 -.126 -.29 -.226 -.76 -.05Z",
    );
    g.translate(0, 0.035);
    g.fillStyle = "#ffc68c85";
    g.fill(skid);
    g.translate(0, -0.035);
    g.fillStyle = "#221221ed";
    g.fill(skid);
    const heat = g.createLinearGradient(-1, 0, 1, 0);
    heat.addColorStop(0, "#721833");
    heat.addColorStop(0.31, "#f03224");
    heat.addColorStop(0.73, "#ff8c49");
    heat.addColorStop(1, "#ff744400");
    g.fillStyle = heat;
    g.fill(
      new Path2D(
        "M-.92 .19L-.74 .083 -.71 .1 -.44 -.046 -.74 .14Z " +
          "M-.29 -.09L.12 -.205 -.21 -.09Z M.32 -.222L.88 -.353 .45 -.23Z " +
          "M-.69 .29L-.38 .16 -.64 .3Z",
      ),
    );
    for (let i = 0; i < 48; i++) {
      const u = (i * 0.618) % 1;
      const r = 0.009 + 0.025 * (1 - u);
      const x = -0.98 + 1.86 * u * u;
      const y = -0.28 * x + (0.37 - 0.24 * u) * sin(i * 13);
      g.fillStyle = i % 6 ? "#23182acf" : "#ffaf5c";
      g.fillRect(x, y, r * (1 + 0.6 * cos(i)), r * 1.6);
    }
  } else if (kind === fx.fury) {
    const cut = new Path2D("M-1 .1Q-.12 -.15 1 -.06Q-.16 -.04 -1 .1");
    stain("#ff0037dc", "#ff002646");
    for (let i = 0; i < 3; i++) {
      g.save();
      g.translate(0.06 * sin(4 * i), (i - 1) * 0.16);
      g.rotate([0.55, -0.39, -0.62][i]);
      g.scale(i === 1 ? 1 : 0.8, i === 1 ? 1 : 0.64);
      edge(cut, "#300921", 0.092);
      edge(cut, "#ff0039", 0.052);
      g.fillStyle = "#fff2ae";
      g.fill(cut);
      g.restore();
    }
    for (let i = 1; i <= 36; i++) {
      g.fillStyle = i % 4 ? "#920627" : "#ff6d52";
      g.fillRect(0.88 * sin(13 * i), 0.57 * cos(i), 0.04 * sin(i), 0.04);
    }
  } else if (kind === fx.bolt) {
    // The main split follows a slab joint. Shorter fractures step off
    // its corners, with a pale broken lip on the near side only.
    stain("#160e21ef", "#25152d63");
    const fissure = new Path2D(
      "M-1.07 .39L-.79 .18 -.73 .24 -.46 -.08 -.33 .01 -.16 -.23 " +
        "L-.22 -.56 -.06 -.36 .04 -.14 .24 -.29 .31 -.22 .52 -.45 " +
        "L.62 -.41 .95 -.76 .65 -.32 .56 -.34 .32 -.08 .22 -.13 " +
        "L.1 .03 .37 .2 .49 .12 .58 .34 .76 .51 .56 .42 .48 .25 " +
        "L.33 .34 .16 .21 .07 .44 -.02 .47 -.15 .92 -.13 .41 " +
        "L-.03 .31 -.13 .04 -.32 .17 -.45 .06 -.76 .32 -.8 .25Z",
    );
    const splinters = new Path2D(
      "M-.45 .01L-.58 -.17 -.55 -.36 -.74 -.67 -.69 -.8 M-.57 -.2L-.84 -.15 -.9 -.29 " +
        "M-.16 -.38L-.11 -.72 .09 -.95 M.56 -.38L.49 -.52 " +
        "M.35 .27L.32 .51 .54 .78 .51 .94 .79 .99 M-.09 .44L-.23 .54 " +
        "M-.73 .28L-.69 .53 -.82 .67 M.75 -.53L.94 -.42 1.11 -.56",
    );
    g.lineJoin = "bevel";
    g.translate(0, 0.032);
    edge(splinters, "#e4b6ae75", 0.031);
    edge(fissure, "#c799af96", 0.043);
    g.translate(0, -0.032);
    edge(splinters, "#19101fe6", 0.032);
    // Small chips collect beside the torn lip, away from the hot vein.
    for (let i = 1; i <= 39; i++) {
      const x = 0.82 * sin(7 * i);
      const y = -0.61 * x + 0.23 * sin(i * 17) + 0.08 * cos(i * 6);
      const r = 0.012 + 0.022 * cos(i * 3) ** 2;
      g.fillStyle = i % 5 ? "#110e1bbd" : "#ceaab49c";
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + r, y - 1.7 * r);
      g.lineTo(x + 1.6 * r, y + r);
      g.fill();
    }
    edge(fissure, "#342137", 0.046);
    g.fillStyle = "#0b0814";
    g.fill(fissure);
    g.clip(fissure);
    const veins = new Path2D(
      "M-.69 .23L-.46 -.015 -.36 .063 M-.27 .022L-.112 -.137 -.14 -.31 " +
        "M.018 -.04L.207 -.199 .29 -.156 .39 -.24 M.46 -.308L.54 -.39 " +
        "M-.064 .37L-.09 .55 M.14 .123L.34 .266 .4 .216",
    );
    edge(veins, "#7822ff85", 0.116);
    edge(veins, "#a33cff", 0.049);
    edge(
      new Path2D(
        "M-.57 .095L-.46 -.015 M-.196 -.054L-.112 -.137 M.083 -.092L.207 -.199 M.21 .173L.34 .266",
      ),
      "#f3caff",
      0.023,
    );
  } else if (kind === fx.tide) {
    const wet = new Path2D();
    const patch = pool(1, 0.115, 64);
    // Saturated mortar around disconnected patches of standing water.
    for (const [x, y, w, h] of [
      [-0.29, 0.08, 0.68, 0.59],
      [0.43, -0.27, 0.52, 0.44],
      [0.24, 0.31, 0.46, 0.33],
      [-0.61, -0.67, 0.24, 0.13],
      [0.83, 0.32, 0.17, 0.13],
      [-0.27, 0.78, 0.29, 0.09],
    ]) {
      const matrix = new DOMMatrix([w, 0, -0.12 * h, h, x, y]);
      wet.addPath(patch, matrix);
      g.save();
      g.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
      stain("#071727a8", "#09192784");
      g.restore();
    }
    g.clip(wet);
    const water = g.createLinearGradient(0, -0.66, 0.15, 0.71);
    water.addColorStop(0, "#06192b7d");
    water.addColorStop(0.45, "#28738b72");
    water.addColorStop(1, "#0615278c");
    g.fillStyle = water;
    g.fillRect(-1.1, -1, 2.2, 2);
    // Reflections stretch down the road in short, soft bands.
    for (let i = 0; i < 32; i++) {
      const warm = i % 3 === 0;
      g.save();
      g.translate(
        (warm ? 0.41 : -0.32) + 0.14 * cos(17 * i),
        0.63 * sin(i * 4),
      );
      g.scale((warm ? 0.14 : 0.27) + 0.09 * sin(i), 0.027 + 0.015 * cos(i));
      stain(warm ? "#ffd993ca" : "#bef3ffba", warm ? "#ffb55663" : "#79dafa61");
      g.restore();
    }
    g.fillStyle = "#b8f3fca6";
    g.fill(
      new Path2D(
        "M-.87 .24Q-.77 .42 -.57 .4Q-.78 .49 -.87 .24 M-.54 .41L-.37 .48 -.47 .47Z " +
          "M.4 -.56Q.76 -.63 .83 -.35Q.68 -.58 .4 -.56 M.82 -.33L.89 -.21 .83 -.24Z " +
          "M.16 .44Q.32 .55 .56 .39Q.4 .58 .16 .44",
      ),
    );
  } else if (kind === fx.bloom) {
    stain("#48ff9eb8", "#00c87e75");
    const petal = new Path2D(
      "M0 0C-.14 -.15 -.044 -.33 0 -.24C.07 -.32 .12 -.08 0 0",
    );
    for (let i = 0; i < 43; i++) {
      const a = i * 2.4;
      const r = 0.24 + 0.59 * ((i * 0.37) % 1);
      g.save();
      g.translate(cos(a) * r, sin(a) * r);
      g.rotate(i * 17);
      g.scale(0.48, 0.71 + 0.32 * cos(i));
      edge(petal, "#341236b0", 0.045);
      g.fillStyle = i % 4 === 0 ? "#5affa9" : i % 3 ? "#ff73ab" : "#ffe2ee";
      g.fill(petal);
      g.restore();
    }
  } else {
    const frost = kind === fx.frost,
      star = kind === fx.star;
    if (frost) stain("#a1feffbb", "#549fff82");
    else if (star) stain("#ffba22ec", "#ff41048c");
    else stain("#120e21ed", "#24112581");
    const rim = pool(frost ? 0.72 : star ? 0.48 : 0.33, 0.09, frost ? 12 : 32);
    g.fillStyle = frost ? "#65caff8f" : "#1e112bdd";
    g.fill(rim);
    if (frost) edge(rim, "#c8ffff", 0.04);
    // Alternating fault lengths and raised lips break up the radial pattern.
    const fault = new Path2D(
      "M0 0L.23 -.09 .35 -.03 .55 -.15 .51 -.09 .99 -.19 " +
        "M.35 -.03L.44 .09 .61 .12 .77 .24 M.55 -.15L.48 -.26 .55 -.42",
    );
    const spokes = frost ? 6 : star ? 9 : 11;
    for (let i = 0; i < spokes; i++) {
      g.save();
      g.rotate((i * tau) / spokes + (frost ? 0 : 0.13 * sin(i * 5)));
      const length = frost ? 1 : 0.88 + 0.16 * sin(4 * i);
      g.scale(length, i % 2 ? 1 : -1);
      if (frost) {
        edge(fault, "#407ec7", 0.058);
        edge(fault, "#edffff", 0.033);
      } else if (star) {
        edge(fault, "#8b1e08", 0.058);
        edge(fault, "#ff9f13", 0.031);
      } else {
        g.translate(0, 0.024);
        edge(fault, "#ffc78da3", 0.056);
        g.translate(0, -0.024);
        edge(fault, "#170f20", 0.062);
      }
      g.restore();
    }
    if (star) {
      const pit = g.createRadialGradient(0, -0.08, 0, 0, 0, 0.52);
      pit.addColorStop(0, "#220f22");
      pit.addColorStop(0.53, "#4b1120dc");
      pit.addColorStop(1, "#ff5f00");
      g.fillStyle = pit;
      g.fill(rim);
      edge(rim, "#fb4800", 0.12);
      edge(rim, "#ffda41", 0.071);
      edge(rim, "#ffffba", 0.026);
    }
  }
  return tile;
}

// Bake a long, diffuse wake and broken reflections of the white lip.
// The caller screens these onto the paving before the sole shadows.
export function tideReflection(c: CanvasRenderingContext2D) {
  const tile = document.createElement("canvas");
  tile.width = 384;
  tile.height = 96;
  const g = tile.getContext("2d")!;
  g.translate(240, 43);
  g.scale(144, 43);
  const pool = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  pool.addColorStop(0, "#60fffee6");
  pool.addColorStop(0.28, "#13e6ff86");
  pool.addColorStop(1, "#075aff00");
  g.fillStyle = pool;
  g.fillRect(-1, -1, 2, 2);
  g.save();
  g.scale(1.35, 0.31);
  g.translate(-0.3, 0);
  g.fillRect(-1, -1, 2, 2);
  g.restore();
  g.fillStyle = "#baffff";
  for (let i = 0; i < 17; i++) {
    const y = (i - 7) * 0.096;
    const x = 0.12 * Math.sin(i * 17) - 0.17 * y * y;
    g.globalAlpha = 0.91 * (1 - Math.abs(y)) ** 2;
    g.fillRect(x - 0.11, y, 0.17 + 0.12 * Math.cos(i * 7), 0.032);
    g.fillRect(x - 0.38, y, 0.15 + 0.12 * Math.sin(i * 4), 0.025);
  }
  return (x: number, power: number) => {
    c.save();
    c.globalAlpha = 0.62 * power;
    c.drawImage(tile, x - 1.25, -0.17, 2, 0.38);
    c.restore();
  };
}

// Fill each feather of the cast as one silhouette so crossed limbs and
// the sword never double-darken a paving seam.
export function castShadow(
  c: CanvasRenderingContext2D,
  rig: Rig,
  floor: number,
  lift: number,
  cast: number,
  opacity: number,
  snow: boolean,
) {
  const { root, hips, head, foot, offFoot, hand, offHand } = rig;
  const size = root.scale.y;
  // Some jumps lift the pelvis while the stage root stays at lane depth.
  const height = lift / size + Math.max(0, hips.position.y - 0.48);
  const strength = opacity / (1 + 5 * height + 12 * height * height);
  const tightness = 1 / (1 + 1.9 * height);
  if (strength < 0.03) return;
  const wolf = root.userData.enemy === 2;
  // Only refresh the controls. The visual skeleton is a sibling.
  hips.updateWorldMatrix(true, true);
  function project(joint: Rig["tip"]) {
    const m = joint.matrixWorld.elements;
    const h = Math.max(0, (m[13] - root.position.y) * rise + lift);
    return {
      x: m[12] + cast * h * tightness,
      y: m[14] - root.position.z + (h * 0.105 * tightness) / pitch,
    };
  }
  type Point = ReturnType<typeof project>;
  function limb(a: Point, b: Point, r: number) {
    const angle = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2;
    const radius = size * r * tightness;
    c.moveTo(b.x + radius * Math.cos(angle), b.y + radius * Math.sin(angle));
    c.arc(b.x, b.y, radius, angle, angle + Math.PI);
    c.arc(a.x, a.y, radius, angle + Math.PI, angle + 2 * Math.PI);
    c.closePath();
  }
  const pelvis = project(hips),
    crown = project(head);
  const grip = project(hand),
    other = project(offHand);
  const ankle = project(foot),
    rear = project(offFoot);
  const tip = wolf ? undefined : project(rig.tip);
  c.save();
  c.translate(0, floor);
  c.scale(1, pitch);
  c.fillStyle = snow ? "#101a39" : "#190f29";
  const alpha = c.globalAlpha * strength * (snow ? 0.29 : 0.36);
  for (let i = 2; i >= 0; i--) {
    const feather = 0.031 * i;
    c.beginPath();
    limb(pelvis, crown, 0.096 + feather);
    limb(pelvis, ankle, 0.045 + feather);
    limb(pelvis, rear, 0.045 + feather);
    limb(crown, grip, 0.034 + feather);
    limb(crown, other, 0.034 + feather);
    if (tip)
      limb(
        grip,
        tip,
        (root.userData.keeper === 0 ? 0.046 : 0.012) + feather * 0.6,
      );
    c.globalAlpha = alpha * (0.59 - i * 0.2);
    c.fill();
  }
  c.restore();
}

// Draw into the scenery before the WebGL layer. Keep the contact clear
// and feather the value drop out toward the corners of the current lens.
export function impactVignette(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
) {
  const view = c.getTransform();
  const { width, height } = c.canvas;
  const cx = view.e + x * view.a;
  const cy = view.f + y * view.d;
  const radius = Math.hypot(
    Math.max(cx, width - cx),
    Math.max(cy, height - cy),
  );
  c.save();
  c.resetTransform();
  const shade = c.createRadialGradient(cx, cy, 0, cx, cy, radius);
  shade.addColorStop(0, "#100b2000");
  shade.addColorStop(0.45, "#100b2026");
  shade.addColorStop(1, "#100b204d");
  c.fillStyle = shade;
  c.fillRect(0, 0, width, height);
  c.restore();
}

// Bring bright sky and dark foliage toward a shared, low-chroma midtone.
// The cool shoulder gives way to reflected road light below the waist.
function halo(shoulder: string, road: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const c = canvas.getContext("2d")!;
  const depth = c.createLinearGradient(0, 0, 0, canvas.height);
  depth.addColorStop(0.15, shoulder);
  depth.addColorStop(0.72, road);
  c.fillStyle = depth;
  c.fillRect(0, 0, 96, 96);
  const falloff = c.createRadialGradient(48, 48, 0, 48, 48, 48);
  falloff.addColorStop(0.45, "#000");
  falloff.addColorStop(0.69, "#0009");
  falloff.addColorStop(0.87, "#0002");
  falloff.addColorStop(1, "#0000");
  c.globalCompositeOperation = "destination-in";
  c.fillStyle = falloff;
  c.fillRect(0, 0, 96, 96);
  return canvas;
}

export function combatAtmosphere(c: CanvasRenderingContext2D) {
  const amber = halo("#695e73", "#b38b6e");
  const blue = halo("#5b6781", "#8793ad");
  const snow = halo("#405478", "#80a3c5");
  // Darken the snow behind the mane, then lift the value behind the
  // cuirass. A cooler pocket separates the Oni from the red maples.
  const lord = halo("#303955", "#95aec7");
  const oni = halo("#46536c", "#9b97a0");
  // Lay a thin bank across the lane to quiet fine branches between actors.
  // The denser pockets share its buffer so clustered enemies can't stack fog.
  const layer = document.createElement("canvas");
  layer.width = 320;
  layer.height = 144;
  const mist = layer.getContext("2d")!;
  return (frame: OverlayFrame, area: number) => {
    const warm = area === 0 || area === 3 || area === 4 || area === 8;
    const brush = snowStage(area) ? snow : warm ? amber : blue;
    const view = c.getTransform();
    const left = -view.e / view.a,
      top = -view.f / view.d;
    const width = c.canvas.width / view.a,
      height = c.canvas.height / view.d;
    const sx = layer.width / width,
      sy = layer.height / height;
    mist.resetTransform();
    mist.clearRect(0, 0, layer.width, layer.height);
    mist.setTransform(sx, 0, 0, sy, -left * sx, -top * sy);
    const bank = mist.createLinearGradient(0, -1.47, 0, -0.03);
    const dye = snowStage(area) ? "#52698a" : warm ? "#977882" : "#7583a2";
    bank.addColorStop(0, dye + "00");
    bank.addColorStop(0.39, dye + "44");
    bank.addColorStop(0.67, dye + "36");
    bank.addColorStop(1, dye + "00");
    mist.fillStyle = bank;
    mist.fillRect(left, -1.47, width, 1.44);
    function behind(x: number, y: number, size: number, kind = 0) {
      const bat = kind === 3;
      const keeper = kind === 6 ? frame.s.bossId : -1;
      const tint = keeper === 2 ? lord : keeper === 0 ? oni : brush;
      const w = size * (bat ? 1.06 : 0.78);
      const h = size * (bat ? 0.62 : 0.83);
      // Let sky show through above a leaping fighter. Keep the bank
      // grounded as the pocket follows the pose.
      mist.globalAlpha = 1 - 0.42 * Math.min(1, Math.max(0, -y / size));
      mist.drawImage(tint, x - w, y - size * 0.58 - h, 2 * w, 2 * h);
    }
    for (const { e, p } of frame.actors) behind(p.x, p.y, p.size, e.kind);
    behind(frame.hero.x, frame.hero.y, 1);
    mist.globalAlpha = 1;
    // Mix a low-resolution copy into the feathered mask. The neutral
    // underpaint quiets saturated leaves while the downsample suppresses
    // branches and roof lines. Preserve the original mask alpha.
    mist.save();
    mist.resetTransform();
    mist.globalCompositeOperation = "source-atop";
    mist.globalAlpha = 0.26;
    mist.imageSmoothingQuality = "medium";
    mist.drawImage(c.canvas, 0, 0, layer.width, layer.height);
    mist.restore();
    c.save();
    c.globalAlpha *= warm ? 0.59 : 0.56;
    c.drawImage(layer, left, top, width, height);
    c.restore();
  };
}
