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

// Source pixels in terrain.paving's 1624px repeat, after the 40px crop.
// Each row records its back edge and the ends of the sloping joints.
const courses = [
  [160, [88, 229, 403, 619, 688, 864, 1040, 1195, 1350, 1552]],
  [178, [83, 215, 389, 564, 723, 861, 990, 1114, 1256, 1440]],
  [200, [47, 172, 263, 430, 645, 754, 923, 1066, 1175, 1327, 1561]],
  [226, [28, 211, 365, 522, 719, 867, 1121, 1271, 1489]],
  [259, [70, 292, 611, 912, 1081, 1420, 1610]],
  [301, [103, 389, 552, 715, 889, 954, 1223, 1433]],
  [348, [21, 251, 511, 843, 1098, 1344, 1568]],
] as const;

function pavingRows(x: number, y: number, radius: number) {
  const pixel = 5.84 / 1624;
  const center = (((x % 5.84) + 5.84) % 5.84) / pixel;
  const depth = (v: number) => (v * pixel - 0.89 - y) / (pitch * radius);
  return courses.map(([v, joints], i) => {
    const top = depth(v);
    const bottom = depth(courses[i + 1]?.[0] ?? 400);
    const seams = [];
    for (const repeat of [-1624, 0, 1624]) {
      for (const u of joints) {
        const start = ((repeat + u - center) * pixel) / radius;
        if (Math.abs(start) > 2.6) continue;
        const end = start + ((u - 812) / 1050) * (bottom - top) * pitch;
        seams.push({ start, end });
      }
    }
    return { top, bottom, seams };
  });
}

// Bake ordinary prints once per material. Each scar and wet patch gets
// its own print, registered to the road under that specific hit.
export function terracePrint(
  kind: number,
  x = 0,
  y = 0,
  radius = 1,
  seed = 0,
  sky = "#bcf2ff",
  lantern = "#ffde98",
) {
  function layer() {
    const tile = document.createElement("canvas");
    tile.width = 512;
    tile.height = 144;
    const g = tile.getContext("2d")!;
    g.translate(256, 72);
    g.scale(224, 224 * pitch);
    return g;
  }
  const g = layer();
  let heat: HTMLCanvasElement | undefined;
  let fissure: Path2D | undefined;
  let reflection: HTMLCanvasElement | undefined;
  const { sin, cos, PI } = Math;
  const tau = 2 * PI;
  // Local to the bake, so skipped frames never change a fracture or
  // separate the incandescent centerline from the cooling stone.
  let state = Math.imul(seed + 1, 0x9e3779b1);
  function roll() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  }
  function stain(inner: string, rim: string, surface = g) {
    const glow = surface.createRadialGradient(0, 0, 0, 0, 0, 1.1);
    glow.addColorStop(0, inner);
    glow.addColorStop(0.52, rim);
    glow.addColorStop(1, rim.slice(0, 7) + "00");
    surface.fillStyle = glow;
    surface.fillRect(-1.1, -1.1, 2.2, 2.2);
  }
  function edge(path: Path2D, color: string, size: number) {
    g.strokeStyle = color;
    g.lineWidth = size;
    g.stroke(path);
  }
  function pool(radius: number, roughness: number, steps: number, phase = 0) {
    const path = new Path2D();
    for (let i = 0; i < steps; i++) {
      const a = (tau * i) / steps;
      const r =
        radius + roughness * (sin(5 * a + phase) + 0.6 * cos(13 * a - phase));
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
    g.lineJoin = "bevel";
    g.translate(0, 0.068);
    g.fillStyle = "#ffc68cc4";
    g.fill(skid);
    g.translate(0, -0.068);
    edge(skid, "#321725b0", 0.032);
    g.fillStyle = "#160f1b";
    g.fill(skid);
    const friction = layer();
    heat = friction.canvas;
    const streak = friction.createLinearGradient(-1, 0, 1, 0);
    streak.addColorStop(0, "#721833");
    streak.addColorStop(0.31, "#f03224");
    streak.addColorStop(0.73, "#ff8c49");
    streak.addColorStop(1, "#ff744400");
    friction.fillStyle = streak;
    friction.fill(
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
      g.fillStyle = i % 6 ? "#23182acf" : "#cb9871";
      g.fillRect(x, y, r * (1 + 0.6 * cos(i)), r * 1.6);
    }
  } else if (kind === fx.fury) {
    const wounds = new Path2D();
    const flip = roll() < 0.5 ? -1 : 1;
    const tilt = 44 * roll() - 22;
    // Two unequal blade bites. Split one edge into a trailing splinter.
    for (const side of [-1, 1]) {
      const length = 0.68 + 0.36 * roll();
      const heel = 0.37 + 0.62 * roll();
      const bend = side * (0.08 + 0.16 * roll());
      const cut = new Path2D();
      cut.moveTo(-heel, bend);
      cut.quadraticCurveTo(-0.17, -bend - 0.07, length, bend * 0.4);
      cut.quadraticCurveTo(0.13, -bend * 0.39 + 0.08, -heel, bend);
      if (side > 0) {
        cut.moveTo(0.19, 0);
        cut.lineTo(length * 0.78, -bend);
        cut.lineTo(0.33, 0);
      }
      wounds.addPath(
        cut,
        new DOMMatrix().scale(flip, 1).rotate(tilt + side * (20 + 35 * roll())),
      );
    }
    stain("#97001e98", "#6c002333");
    g.lineJoin = "bevel";
    edge(wounds, "#230a1e", 0.11);
    edge(wounds, "#ac002c", 0.063);
    g.fillStyle = "#f72b40";
    g.fill(wounds);
    const embers = layer();
    heat = embers.canvas;
    embers.lineJoin = "bevel";
    embers.strokeStyle = "#ff003f59";
    embers.lineWidth = 0.17;
    embers.stroke(wounds);
    embers.fillStyle = "#ff773c";
    embers.fill(wounds);
    for (let i = 1; i <= 18; i++) {
      g.fillStyle = i % 4 ? "#920627" : "#ff6d52";
      g.fillRect(
        0.88 * sin(13 * i + seed),
        0.57 * cos(i + seed),
        0.04 * sin(i),
        0.04,
      );
    }
  } else if (kind === fx.bolt || kind === fx.hit) {
    const bolt = kind === fx.bolt;
    const rows = pavingRows(x, y, radius);
    const row = rows.find((r) => r.top <= 0 && r.bottom > 0) ?? rows[3];
    const split = new Path2D();
    const branches = new Path2D();
    const hot = new Path2D();
    const tips = new Path2D();
    stain("#100b18f2", bolt ? "#29102978" : "#38192366");
    // A hooked break follows one bed joint, a staggered break crosses
    // to the opposite joint, and a forked break splits across both slabs.
    const variant = seed % 3;
    const longSide = roll() < 0.5 ? 1 : -1;
    const rearSide = roll() < 0.5 ? 1 : -1;
    for (const side of [-1, 1]) {
      const back = (variant === 0 ? longSide : side) === rearSide;
      const near = back ? row.top : row.bottom;
      const far = back ? row.bottom : row.top;
      const reach = side * ((side === longSide ? 0.55 : 0.23) + 0.24 * roll());
      const joint = row.seams.reduce((best, seam) =>
        Math.abs(seam.start - reach) < Math.abs(best.start - reach)
          ? seam
          : best,
      );
      const a = back ? joint.start : joint.end;
      const b = back ? joint.end : joint.start;
      const bend = side * (0.058 + 0.14 * roll());
      const knee = near * (0.19 + 0.34 * roll());
      split.moveTo(0, 0);
      split.lineTo(bend, knee);
      split.lineTo(bend * (0.35 + 0.46 * roll()), near * 0.59);
      split.lineTo(bend * 1.55, near);
      const step = 0.18 + 0.58 * roll();
      const u = a + (b - a) * step,
        v = near + (far - near) * step;
      const mid = bend * 1.55 + (a - bend * 1.55) * (0.24 + 0.42 * roll());
      split.lineTo(mid, near + side * 0.024);
      split.lineTo(mid + 0.046 * side, near - side * 0.037);
      split.lineTo(a, near);
      split.lineTo(u, v);
      split.lineTo(u + side * 0.072, v + (far - v) * 0.38);
      split.lineTo(u + side * 0.058, v + (far - v) * 0.54);
      const end = b + side * (0.025 + 0.087 * roll());
      const tip = side * Math.min(1.07, side * end + 0.14 + 0.25 * roll());
      split.lineTo(end, far);
      tips.moveTo(end - side * 0.012, far + 0.057);
      tips.lineTo(end + side * 0.12, far + side * 0.023);
      tips.lineTo(tip, far + 0.46 * roll() - 0.23);
      tips.lineTo(end + side * 0.11, far - 0.012);
      tips.lineTo(end - side * 0.012, far - 0.057);
      tips.closePath();
      branches.moveTo(u, v);
      branches.lineTo(b, far);
      branches.lineTo(b - side * 0.1, far);
      branches.moveTo(a, near);
      branches.lineTo(a + 0.09 * side, near);
      branches.lineTo(a + 0.15 * side, near - 0.12 * side);
      const shard = side * Math.min(1.06, side * a + 0.23 + 0.37 * roll());
      branches.lineTo(shard, near - 0.51 * roll() * side);
      // Tear diagonally across the slab opposite the long joint. Let
      // this fork carry current too, including both delayed re-strikes.
      const fork = side !== longSide || variant === 2 ? split : branches;
      const depth = (back ? 1 : -1) * (0.52 + 0.61 * roll());
      const span = side * (0.34 + 0.63 * roll());
      fork.moveTo(bend, knee);
      fork.lineTo(span * 0.48, depth * 0.32);
      fork.lineTo(span * 0.41, depth * 0.51);
      fork.lineTo(span * 0.82, depth * 0.67);
      fork.lineTo(span, depth);
      branches.moveTo(span * 0.41, depth * 0.51);
      branches.lineTo(span * 0.27, depth * 0.89);
      hot.moveTo(mid + 0.046 * side, near - side * 0.037);
      hot.lineTo(a, near);
      hot.lineTo(u, v);
    }
    if (bolt) {
      // Spall and soot spread beyond the narrow conducting joint.
      g.fillStyle = "#110d1db5";
      g.fill(pool(0.26 + 0.12 * roll(), 0.105, 42, seed));
    } else {
      const pit = pool(0.24 + 0.11 * roll(), 0.084, 29, seed);
      g.translate(0, 0.075);
      g.fillStyle = "#d397708f";
      g.fill(pit);
      g.translate(0, -0.075);
      g.fillStyle = "#160e1af2";
      g.fill(pit);
      const count = 5 + Math.floor(roll() * 5);
      for (let i = 0; i < count; i++) {
        const a = ((i + 0.54 * roll()) * tau) / count + seed;
        const kink = a + 0.72 * roll() - 0.36;
        const reach = 0.58 + 0.51 * roll();
        branches.moveTo(0, 0);
        branches.lineTo(0.35 * cos(a), 0.35 * sin(a));
        branches.lineTo(0.49 * cos(kink), 0.49 * sin(kink));
        branches.lineTo(reach * cos(a), reach * sin(a));
      }
    }
    // Project the centerlines before stroking. A joint running toward
    // the camera should not become four times as thick as a bed joint.
    const project = (path: Path2D) => {
      const projected = new Path2D();
      projected.addPath(path, new DOMMatrix().scale(1, pitch));
      return projected;
    };
    const vein = project(split),
      hairlines = project(branches);
    if (bolt) fissure = vein;
    g.save();
    g.scale(1, 1 / pitch);
    g.lineJoin = "bevel";
    edge(vein, bolt ? "#200e2478" : "#57211a5c", 0.112);
    edge(vein, "#210e1db0", 0.063);
    g.translate(0, 0.015);
    edge(hairlines, "#edc9b590", 0.013);
    edge(vein, bolt ? "#eacadbb3" : "#ffd2abd1", 0.031);
    g.translate(0, -0.015);
    edge(hairlines, "#140a18e3", 0.014);
    edge(vein, "#0c0912", bolt ? 0.032 : 0.039);
    g.restore();
    g.fillStyle = "#110c18";
    g.fill(tips);
    for (let i = 1; i <= 47; i++) {
      const a = 2.4 * i + seed;
      const d = 0.15 + 0.61 * sin(i * 13) ** 2;
      const r = 0.016 + 0.032 * cos(i * 3) ** 2;
      const u = d * cos(a),
        v = d * sin(a);
      g.fillStyle = i % 5 ? "#110e1bbd" : "#ceaab49c";
      g.beginPath();
      g.moveTo(u, v);
      g.lineTo(u + r, v - 1.7 * r);
      g.lineTo(u + 1.6 * r, v + r);
      g.fill();
    }
    // Cool the exposed interior sooner than the scorched lip.
    const lava = layer();
    heat = lava.canvas;
    lava.scale(1, 1 / pitch);
    lava.lineJoin = "bevel";
    lava.strokeStyle = bolt ? "#922bff52" : "#ff491348";
    lava.lineWidth = 0.059;
    lava.stroke(vein);
    lava.strokeStyle = bolt ? "#b568ff" : "#ff6929";
    lava.lineWidth = 0.017;
    lava.setLineDash([0.097, 0.017, 0.14, 0.031]);
    lava.stroke(vein);
    lava.strokeStyle = bolt ? "#f5dcff" : "#ffdc86";
    lava.lineWidth = 0.01;
    lava.setLineDash([]);
    lava.stroke(project(hot));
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
      // Let pigment wick beyond the standing water into the porous rim.
      g.scale(1.12, 1.12);
      stain("#052034a3", "#08203678");
      g.restore();
    }
    const water = layer();
    reflection = water.canvas;
    water.clip(wet);
    g.clip(wet);
    // Leave the real stone grain visible through the glaze. The bevels
    // interrupt the reflection and the recessed mortar stays dark.
    g.fillStyle = "#06182964";
    g.fillRect(-1.1, -1, 2.2, 2);
    for (const { top, bottom, seams } of pavingRows(x, y, radius)) {
      if (bottom < -1 || top > 1) continue;
      for (let i = 1; i < seams.length; i++) {
        const left = seams[i - 1],
          right = seams[i];
        if (right.start < -1.1 || left.start > 1.1) continue;
        const tilt = sin(19 * left.start + 7 * top);
        water.save();
        water.beginPath();
        water.moveTo(left.start + 0.012, top + 0.027);
        water.lineTo(right.start - 0.012, top + 0.027);
        water.lineTo(right.end - 0.012, bottom - 0.035);
        water.lineTo(left.end + 0.012, bottom - 0.035);
        water.clip();
        const wash = water.createLinearGradient(0, top, 0, bottom);
        wash.addColorStop(0, "#26638c26");
        wash.addColorStop(0.47 + 0.24 * tilt, sky + "87");
        wash.addColorStop(1, "#16456621");
        water.fillStyle = wash;
        water.globalAlpha = 0.82 + 0.17 * tilt;
        water.fillRect(-1.1, top, 2.2, bottom - top);
        for (const light of [-0.32, 0.41]) {
          const warm = light > 0;
          const v = top + (bottom - top) * (0.53 + 0.26 * tilt);
          water.save();
          water.translate(light + 0.074 * tilt, v);
          water.scale(warm ? 0.32 : 0.41, 0.19);
          stain(
            (warm ? lantern : sky) + "d9",
            warm ? "#ffac6423" : "#69e7ff39",
            water,
          );
          water.scale(0.26, 0.18);
          for (let j = -2; j <= 2; j++) {
            water.save();
            water.translate(j * 0.97, 1.81 * sin(11 * j + 13 * tilt));
            stain(warm ? "#ffe6be9a" : "#daffffa9", "#b6fcff42", water);
            water.restore();
          }
          water.restore();
        }
        water.restore();
      }
    }
    water.fillStyle = "#c7fcffb3";
    water.fill(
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
    else stain("#ffba22ec", "#ff41048c");
    const rim = pool(frost ? 0.72 : 0.48, 0.09, frost ? 12 : 32);
    g.fillStyle = frost ? "#65caff8f" : "#1e112bdd";
    g.fill(rim);
    if (frost) edge(rim, "#c8ffff", 0.04);
    // Alternating fault lengths and raised lips break up the radial pattern.
    const fault = new Path2D(
      "M0 0L.23 -.09 .35 -.03 .55 -.15 .51 -.09 .99 -.19 " +
        "M.35 -.03L.44 .09 .61 .12 .77 .24 M.55 -.15L.48 -.26 .55 -.42",
    );
    const spokes = frost ? 6 : 9;
    for (let i = 0; i < spokes; i++) {
      g.save();
      g.rotate((i * tau) / spokes + (frost ? 0 : 0.13 * sin(i * 5)));
      const length = frost ? 1 : 0.88 + 0.16 * sin(4 * i);
      g.scale(length, i % 2 ? 1 : -1);
      if (frost) {
        edge(fault, "#407ec7", 0.058);
        edge(fault, "#edffff", 0.033);
      } else {
        edge(fault, "#8b1e08", 0.058);
        edge(fault, "#ff9f13", 0.031);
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
  return { tile: g.canvas, heat, fissure, reflection };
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
  flash?: string,
  power = 1,
) {
  const view = c.getTransform();
  const { width, height } = c.canvas;
  const cx = view.e + x * view.a + y * view.c;
  const cy = view.f + x * view.b + y * view.d;
  const radius = Math.hypot(
    Math.max(cx, width - cx),
    Math.max(cy, height - cy),
  );
  c.save();
  c.resetTransform();
  c.globalAlpha *= power;
  const shade = c.createRadialGradient(cx, cy, 0, cx, cy, radius);
  shade.addColorStop(0, "#100b2000");
  if (flash) {
    shade.addColorStop(0.31 - 0.17 * power, "#10092100");
    shade.addColorStop(0.68 - 0.23 * power, "#10092145");
    shade.addColorStop(1, "#0c071e78");
  } else {
    shade.addColorStop(0.45, "#100b2026");
    shade.addColorStop(1, "#100b204d");
  }
  c.fillStyle = shade;
  c.fillRect(0, 0, width, height);
  if (flash) {
    // The aperture follows the lens, the hot core follows the model scale.
    const r = Math.hypot(view.a, view.b) * (1.32 - 0.29 * power);
    const exposure = c.createRadialGradient(cx, cy, 0, cx, cy, r);
    exposure.addColorStop(0, "#ffffff");
    exposure.addColorStop(0.12, "#fffdebea");
    exposure.addColorStop(0.29, flash + "b8");
    exposure.addColorStop(0.58, flash + "47");
    exposure.addColorStop(1, flash + "00");
    c.globalCompositeOperation = "screen";
    c.fillStyle = exposure;
    c.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  }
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
