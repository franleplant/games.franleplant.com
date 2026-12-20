import {
  clamp,
  ease,
  mix,
  type canvasArt,
  type Mark,
  type Pose,
} from "./combat-fx.ts";
import { dashPose, waveFront, type Cast } from "./hero-motion.ts";
import { fps, fx, move, type Enemy, type State } from "./sim.ts";

// Body-relative canvas coordinates, origin at the hero’s feet, y down.
export type OverlayFrame = {
  s: State;
  t: number;
  fraction: number;
  actors: { e: Enemy; p: Pose }[];
  marks: Mark[];
  ratio: number;
  scroll: number;
  edge: number;
  hero: { x: number; y: number };
  casts: Cast[];
  sockets?: Record<"tip" | "hand" | "palm", { x: number; y: number }>;
};
const { sin, cos, max, PI, atan2, floor } = Math;
const tau = 2 * PI;
const crimson = "#fa183e",
  frost = "#44dcff",
  ember = "#ff7828",
  gold = "#ffbe47",
  purple = "#a088ff",
  bloom = "#f63d97",
  pearl = "#fffade",
  shade = "#210d28";
const frac = (x: number) => x - floor(x);

export function moonRadius(age: number, clock: number) {
  return ease(age * 4) * (0.46 + 0.023 * sin(4 * clock));
}

// Run::trajectory and Run::lineup express the airborne portion of each
// attack in ticks. Projectiles approach the contact point until tell = 0.
export function spellFlight(kind: number, left: number) {
  let span: number;
  switch (kind) {
    case move.snipe:
    case move.brace:
      span = 13;
      break;
    case move.ritual:
      span = 17;
      break;
    case move.blink:
      span = 9;
      break;
    case move.crossfire:
      span = 24;
      break;
    case move.mirror:
      span = 20;
      break;
    case move.roots:
      span = 27;
      break;
    case move.toll:
    case move.hex:
      span = 23;
      break;
    default:
      span = 21;
  }
  return clamp(1 - left / span);
}

export function overlays(
  c: CanvasRenderingContext2D,
  v: ReturnType<typeof canvasArt>,
  reduced: boolean,
) {
  const { line, glow, star, ellipse, ring, brush, crescent } = v;
  const shard = new Path2D("M0 0L-.48 .31L-.28 .93L0 1L.39 .88L.54 .32Z");
  const facet = new Path2D("M0 0L-.48 .31L-.28 .93L.12 .42Z");
  const glint = new Path2D("M0 0L.12 .42L0 1L.31 .4L.54 .32Z");
  // Freeze, shatter and Wyrm breath share a single translucent ice prism.
  // Bake the sharp internal reflection and refraction once, at full size.
  const ice = document.createElement("canvas");
  ice.width = 144;
  ice.height = 256;
  const g = ice.getContext("2d")!;
  g.translate(72, 5);
  g.scale(112, 246);
  const glass = g.createLinearGradient(-0.18, 0, 0.15, 1);
  glass.addColorStop(0, "#eaffff");
  glass.addColorStop(0.32, "#4bbcf4e0");
  glass.addColorStop(0.38, "#175899ea");
  glass.addColorStop(0.79, "#183d71c0");
  glass.addColorStop(1, "#81fff9aa");
  g.fillStyle = glass;
  g.fill(shard);
  const surface = g.createLinearGradient(-0.45, 0.1, 0.08, 0.73);
  surface.addColorStop(0, "#ffffff");
  surface.addColorStop(0.42, "#50ffffb3");
  surface.addColorStop(0.45, "#d4fdff");
  surface.addColorStop(0.51, "#39b1fcac");
  surface.addColorStop(1, "#165eab99");
  g.fillStyle = surface;
  g.fill(facet);
  g.fillStyle = "#d4fbffca";
  g.fill(glint);
  g.lineWidth = 0.026;
  g.strokeStyle = "#ebffffd0";
  g.stroke(shard);
  g.lineWidth = 0.015;
  g.stroke(glint);
  // Bake the eclipse, including the broken dry-brush halo. The dark disc
  // occludes the scenery while the open gaps between bristles let it show.
  const moon = document.createElement("canvas");
  moon.width = moon.height = 448;
  const lunar = moon.getContext("2d")!;
  lunar.translate(224, 224);
  lunar.scale(160, 160);
  for (let i = 0; i < 38; i++) {
    const start = tau * frac(i * 0.618);
    const radius = 1 + 0.2 * frac(i * 0.391);
    lunar.beginPath();
    lunar.arc(
      0.035 * cos(i),
      0.047 * sin(i),
      radius,
      start,
      start + 0.18 + 1.83 * frac(i * 0.73),
    );
    lunar.strokeStyle = i % 5 ? "#1c0c20da" : "#710920ba";
    lunar.lineWidth = i % 4 ? 0.012 + 0.024 * frac(i * 0.31) : 0.12;
    lunar.stroke();
    const r = radius + 0.16 * frac(i * 0.83);
    const drop = 0.011 + 0.019 * frac(i * 0.291);
    lunar.beginPath();
    lunar.ellipse(
      r * cos(start),
      r * sin(start),
      drop,
      drop * 1.73,
      start,
      0,
      tau,
    );
    lunar.fillStyle = i % 3 ? "#200d20bd" : "#bc0b33";
    lunar.fill();
  }
  const halo = lunar.createRadialGradient(0, 0, 0.94, 0, 0, 1.4);
  halo.addColorStop(0, "#ff1535ee");
  halo.addColorStop(0.33, "#ef002c4a");
  halo.addColorStop(1, "#ef002c00");
  lunar.fillStyle = halo;
  lunar.fillRect(-1.4, -1.4, 2.8, 2.8);
  const disc = new Path2D();
  disc.arc(0, 0, 1, 0, tau);
  lunar.clip(disc);
  const umbra = lunar.createRadialGradient(0.26, -0.21, 0, 0.26, -0.21, 1.34);
  umbra.addColorStop(0, "#160f20");
  umbra.addColorStop(0.57, "#370e25");
  umbra.addColorStop(0.72, "#7c0d29");
  umbra.addColorStop(0.743, "#a50c2a");
  umbra.addColorStop(0.75, "#ff3d32");
  umbra.addColorStop(0.83, "#ef0929");
  umbra.addColorStop(1, "#ff8752");
  lunar.fillStyle = umbra;
  lunar.fillRect(-1, -1, 2, 2);
  for (let i = 0; i < 24; i++) {
    const x = sin(i * 34.31) - 0.52,
      y = 1.74 * frac(i * 0.347) - 0.79,
      w = 0.35 + 0.91 * frac(i * 0.61);
    lunar.fillStyle = i % 3 ? "#ec425333" : "#18092165";
    lunar.beginPath();
    lunar.moveTo(x, y);
    lunar.bezierCurveTo(
      x + w * 0.6,
      y - 0.26,
      x + w * 0.34,
      y + 0.12,
      x + w,
      y - 0.19,
    );
    lunar.quadraticCurveTo(x + w * 0.58, y + 0.06, x, y);
    lunar.fill();
  }
  lunar.strokeStyle = "#ff5a48";
  lunar.lineWidth = 0.047;
  lunar.stroke(disc);
  const blade = new Path2D("M0 -1 Q1.18 0 -.25 1 Q.68 .05 0 -1");
  const arrow = new Path2D("M0 0L-.28 -.09L-.2 0L-.28 .09Z");
  const petal = new Path2D("M0 0Q-.76 -.48 .12 -1 Q.68 -.53 0 0");
  const seal = new Path2D();
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    seal.moveTo(0.9 * cos(a), 0.9 * sin(a));
    seal.lineTo(cos(a), sin(a));
    if (i % 2 === 0) {
      seal.moveTo(0.78 * cos(a), 0.78 * sin(a));
      seal.lineTo(0.6 * cos(a + 0.39), 0.6 * sin(a + 0.39));
      seal.lineTo(0.78 * cos(a + PI / 3), 0.78 * sin(a + PI / 3));
      seal.arc(0, 0, 0.9, a + 0.08, a + 0.77);
    }
  }

  function fill(p: Path2D, col: string) {
    c.fillStyle = col;
    c.fill(p);
  }
  function crystal(
    x: number,
    y: number,
    len: number,
    angle: number,
    wide = 0.29,
  ) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(len * wide, len);
    c.drawImage(ice, -72 / 112, -5 / 246, 144 / 112, 256 / 246);
    c.restore();
  }
  function stroke(p: Path2D, color: string, width: number) {
    line(p, shade + "98", width * 1.12);
    line(p, color, width);
    line(p, pearl, width * 0.28);
  }
  function rune(
    x: number,
    y: number,
    r: number,
    color: string,
    angle: number,
    flat = 0.24,
  ) {
    c.save();
    c.translate(x, y);
    c.scale(r, r * flat);
    c.rotate(angle);
    ring(0, 0, 0.83, shade + "a2", 0.095);
    ring(0, 0, 0.83, color, 0.056);
    line(seal, color, 0.038);
    ring(0, 0, 0.8, pearl, 0.015);
    c.restore();
  }
  function ray(
    x: number,
    y: number,
    dx: number,
    dy: number,
    w: number,
    color: string,
  ) {
    const p = new Path2D();
    p.moveTo(x, y);
    p.lineTo(x + dx, y + dy);
    line(p, color + "36", w * 2.35);
    stroke(p, color, w);
  }
  function split(
    x: number,
    y: number,
    r: number,
    angle: number,
    color: string,
  ) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(r, r);
    line(blade, shade + "ae", 0.065);
    fill(blade, color);
    line(blade, pearl, 0.014);
    c.restore();
  }

  // The leading lip stays at x=0 in wave space so it crosses each
  // target on tideTime, regardless of the height of the crest.
  const breaker = new Path2D(
    "M-1.54 0 Q-.84 -.03 -.57 -.68 Q-.38 -1.16 -.04 -.94 L0 -.8 Q-.2 -.94 -.19 -.71 Q-.17 -.54 -.04 -.53 Q-.4 -.31 -.03 0Z",
  );
  const foam = new Path2D(
    "M-1.26 -.04 Q-.86 -.16 -.58 -.73 Q-.38 -1.15 -.04 -.94 L0 -.8 Q-.08 -.91 -.16 -.86 L-.1 -.81 Q-.23 -.87 -.23 -.72 L-.28 -.81 Q-.35 -.71 -.3 -.63 L-.37 -.72 Q-.66 -.12 -1.26 -.04Z",
  );
  const curl = new Path2D(
    "M-1.02 -.03 Q-.5 -.27 -.38 -.66 Q-.46 -.13 -1.02 -.03 M-.72 -.04 Q-.36 -.12 -.31 -.43 Q-.29 -.11 -.72 -.04",
  );
  function cast(f: OverlayFrame, a: Cast) {
    const age = f.t - a.start;
    const k = a.kind;
    const u = age / (k === fx.bloom ? 0.72 : k === fx.bolt ? 0.31 : 0.49);
    if (u < 0 || u >= 1 || k < fx.dash || k > fx.bloom) return;
    c.save();
    c.globalAlpha *= clamp((1 - u) * 1.67);
    if (k === fx.dash) {
      const p = dashPose(a, age, reduced);
      const tip = f.sockets?.tip ?? { x: p.x + 0.34, y: p.y - 0.42 };
      if (age < 0.06) {
        glow(tip.x, tip.y, 0.25 * ease(age * 26), gold);
        brush(tip.x, tip.y, -0.4, 0.19, 0.042, gold);
      } else if (age < 0.27) {
        const past = dashPose(a, Math.max(0.056, age - 0.072), reduced);
        const dx = p.x - past.x,
          dy = p.y - past.y;
        const len = Math.hypot(dx, dy);
        const angle = atan2(dy, dx);
        if (!f.sockets)
          brush(
            tip.x - dx * 0.5,
            tip.y - dy * 0.5,
            angle,
            len * 0.57,
            0.082,
            ember,
          );
        if (!reduced && !f.sockets)
          v.filament(
            p.x - dx,
            p.y - 0.32 - dy,
            p.x,
            p.y - 0.32,
            0.07,
            0.029,
            "#fff5c5",
          );
        if (!f.sockets) split(tip.x, tip.y, 0.52, -1.04 + age * 6, ember);
      } else {
        const land = clamp((age - 0.27) / 0.22);
        reflect(a.end, 0.62, 0.36 * (1 - land), ember);
        v.footDust(a.end + 0.074, 0, land, false);
        brush(
          a.end - 0.14,
          0,
          -0.041,
          0.34 + 0.46 * land,
          0.06 * (1 - land),
          gold,
        );
      }
    } else if (k === fx.tide) {
      const x = max(0.05, waveFront(age, f.edge));
      const height = (1.1 + Math.min(0.6, a.lift)) * ease(age / 0.129);
      if (height > 0) {
        c.save();
        c.translate(x, 0.012);
        c.scale(height, height);
        line(breaker, "#101b398e", 0.022);
        const sea = c.createLinearGradient(0, -1, 0, 0);
        sea.addColorStop(0, "#78e0f6ed");
        sea.addColorStop(0.34, "#0e78a0b2");
        sea.addColorStop(0.68, "#183d6481");
        sea.addColorStop(0.9, "#101f4374");
        sea.addColorStop(1, "#117e9dd3");
        c.fillStyle = sea;
        c.fill(breaker);
        fill(curl, "#81edffca");
        fill(foam, "#c6fffc");
        for (let i = 0; i < 5; i++) {
          const d = frac(i * 0.217 + (reduced ? 0 : u) * 0.95);
          const x = -0.98 + 0.63 * d,
            y = -0.16 - 0.67 * d * d;
          brush(x, y, -0.33 - 0.9 * d, 0.082, 0.022, "#72eaff");
        }
        line(foam, "#f8ffff", 0.012);
        if (!reduced)
          for (let j = 0; j < 10; j++) {
            const phase = frac(j * 0.387 + u * 1.64);
            const dx = -0.17 - 0.91 * phase + 0.12 * sin(j);
            const dy =
              -0.91 + 0.67 * phase - 0.43 * sin(phase * PI) * frac(j * 0.61);
            brush(
              dx,
              dy,
              -0.52 + phase * 1.28,
              0.022 + 0.041 * phase,
              0.016,
              frost,
            );
          }
        c.restore();
        brush(x - 0.69, 0.018, 0, 0.83, 0.053, frost);
      }
    } else if (k === fx.bolt) {
      const p = f.sockets?.tip ?? { x: 0.16, y: -1.04 };
      if (age < 0.135) {
        glow(p.x, p.y, 0.32 * ease(age * 16), purple);
        bolt(p.x, p.y, p.x + 0.18, p.y - age * 24, 7, 0.021);
        star(p.x, p.y, 0.154, "#f6feff", -1.29);
      } else {
        reflect(f.hero.x, 0.62, 0.39, purple);
        c.translate(f.hero.x, 0);
        c.scale(1, 0.18);
        crescent(0, 0, -0.25, 0.59, 0.056, "#dbbaff");
        crescent(0, 0, 2.88, 0.49, 0.08, purple);
      }
    } else {
      const r = ease(u * 3);
      const origin = f.sockets?.palm ?? { x: 0, y: -0.58 };
      const x = mix(origin.x, f.hero.x, ease(u * 2));
      const y = mix(origin.y, f.hero.y - 1.13, ease(u * 1.63));
      glow(x, y, 0.27 * r, "#35f49d");
      reflect(f.hero.x, 0.56, 0.34 * r, "#48e9ae");
      c.translate(x, y);
      for (let i = 0; i < 8; i++) {
        c.save();
        c.rotate(i * PI * 0.25 + (reduced ? 0 : 0.67 * u));
        c.translate(0, -0.29 * u * u);
        const h = r * (i % 2 ? 0.24 : 0.41);
        c.scale(h * 0.61, h);
        line(petal, "#113234ae", 0.054);
        fill(petal, i % 2 ? "#dbfcb6c0" : "#15bb8694");
        line(petal, "#bcffda", 0.031);
        v.filament(0, -0.09, 0.1, -0.89, -0.14, 0.036, "#fffad9");
        c.restore();
      }
    }
    c.restore();
  }

  function blood(f: OverlayFrame, age: number, clock: number) {
    const pulse = reduced || age >= 0.37 ? 0 : sin((PI * age) / 0.37);
    const radius = moonRadius(age, clock) * (0.86 + 0.12 * pulse);
    if (radius <= 0) return;
    c.save();
    c.translate(f.hero.x - 0.36, f.hero.y - 1.24);
    c.scale(radius, radius);
    if (pulse > 0) {
      const front = 1.04 + ease(age / 0.37) * 0.86;
      crescent(0, 0, 2.47, front, 0.085 * pulse, crimson);
      crescent(0, 0, -0.73, front, 0.043 * pulse, "#ffd77d");
    }
    c.drawImage(moon, -1.4, -1.4, 2.8, 2.8);
    crescent(0, 0, 2.47, 1, 0.116, "#ffae70");
    crescent(0, 0, 2.53, 1, 0.041, pearl);
    star(-0.84, 0.53, 0.16 + 0.26 * pulse, pearl, -0.42);
    // Petals ride the perimeter, then spiral out on short ink trails.
    for (let i = 0; i < (reduced ? 5 : 13); i++) {
      const u = frac(i * 0.276 + clock * 0.54);
      const a = i * 2.4 + clock * 1.48 + u;
      const r = 1.06 + 0.65 * u * u;
      c.save();
      c.globalAlpha *= sin(PI * u);
      if (!(i % 3))
        v.filament(
          (r - 0.13) * cos(a - 0.83),
          (r - 0.13) * sin(a - 0.83),
          r * cos(a),
          r * sin(a),
          -0.23,
          0.054,
          crimson,
        );
      c.translate(r * cos(a), r * sin(a));
      c.rotate(a + PI + 0.54 * sin(i + clock * 5));
      c.scale(0.14, 0.21);
      line(petal, "#510b25", 0.18);
      fill(petal, i % 3 ? crimson : "#ff7742");
      c.restore();
    }
    c.restore();
  }
  function drain(f: OverlayFrame, m: Mark, age: number) {
    // Let the white blade contact finish first. Only the moving segment
    // of the return path is visible, never a persistent caster tether.
    if (reduced || age < 0.091) return;
    const a = clamp((age - 0.091) / 0.248);
    c.save();
    c.globalAlpha *= clamp(5 * a) * clamp(7 * (1 - a));
    v.returnLight(
      m.x * f.ratio,
      m.y,
      f.hero.x,
      f.hero.y - 0.58,
      a,
      0.26 + 0.035 * (m.id % 5),
      crimson,
      0.143,
    );
    c.restore();
  }

  // The seal forms around the feet and grows up from the ground. The
  // ice survives on every dry enemy until the simulation releases time.
  function winter(f: OverlayFrame, age: number, clock: number) {
    const r = ease(age * 3.6);
    if (!f.actors.some(({ e }) => e.tell))
      rune(f.hero.x, 0, 1.03 * r, frost, -clock);
    const front = (f.edge + 1) * r;
    if (!reduced && age < 0.41) {
      glow(front, -0.23, 0.72, frost);
      brush(front, -0.04, -0.08, 0.43, 0.059, frost);
    }
    for (const { p, e } of f.actors) {
      if (p.x > front || p.x > f.edge + 0.3) continue;
      const x = p.x,
        y = p.y,
        size = p.size;
      const rise = clamp(5 * age - p.x * 0.23);
      if (!rise) continue;
      brush(x, y, 0.04, size * 0.53, 0.057, "#2093d6");
      glow(x, y - size * 0.37, 0.42 * size, frost);
      const n = e.kind === 6 ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const spread = i / (n - 1) - 0.5;
        const len = (0.47 + 0.88 * Math.abs(spread)) * size * rise;
        const px = x + spread * size * 0.94;
        crystal(px, y - len, len, 0.43 * spread, 0.21);
        const gleam = max(0, sin(clock * 8 + i * 1.17 + e.id)) ** 12;
        if (gleam > 0.05) star(px, y - len, 0.115 * gleam, "#fff", PI * 0.25);
      }
    }
    if (reduced) return;
    for (let i = 0; i < 24; i++) {
      const a = frac(i * 0.618 + clock * 0.4);
      star(
        -0.8 + frac(i * 0.319) * (f.edge + 0.7) + 0.18 * sin(3 * clock + i),
        -2.64 * a,
        0.012 + 0.042 * sin(PI * a),
        "#baffff",
        i + clock,
      );
    }
  }
  function shatter(f: OverlayFrame, m: Mark, age: number) {
    const x = m.x * f.ratio,
      y = m.y;
    const a = clamp(age / 0.53);
    c.save();
    c.globalAlpha *= 1 - a * a;
    if (age < 0.13) {
      glow(x, y, 0.29, frost);
      star(x, y, 0.23, pearl, -0.77);
    }
    const n = reduced ? 3 : 9;
    for (let i = 0; i < n; i++) {
      const t = i * 2.399 + m.id;
      const r = (0.13 + 0.77 * ease(a)) * (0.72 + 0.25 * sin(i * 6.74));
      const px = x + r * cos(t),
        py = y + r * sin(t) + (reduced ? 0 : a * (a * 1.12 - 0.74));
      crystal(
        px,
        py,
        (0.12 + 0.21 * frac(i * 0.57)) * (1 - a),
        t + a * 3.2,
        0.53,
      );
    }
    c.restore();
  }

  // A jagged filament is built from a fixed event seed, so pausing mid-
  // pulse never redraws it with a different branch or destination.
  function bolt(
    x: number,
    y: number,
    tx: number,
    ty: number,
    seed: number,
    width: number,
  ) {
    const p = new Path2D();
    p.moveTo(x, y);
    for (let i = 1; i < 9; i++) {
      const a = i / 9;
      p.lineTo(
        mix(x, tx, a) + 0.084 * sin(seed + i * 13.8),
        mix(y, ty, a) + 0.118 * sin(seed + i * 22.7),
      );
    }
    p.lineTo(tx, ty);
    line(p, "#1a113c9b", width * 3.2);
    line(p, "#8a6aff", width * 2.24);
    line(p, "#d8fcff", width);
  }
  function comet(
    x: number,
    y: number,
    dir: number,
    r: number,
    length: number,
    phase: number,
  ) {
    const angle = -PI * 0.5 + 0.5 * dir;
    c.save();
    stream(stardust, x, y, length, r * 1.24, angle);
    stream(flame, x, y, length * 0.82, r * 0.87, angle);
    stream(light, x, y, length * 0.67, r * 0.56, angle);
    if (!reduced) {
      for (let i = 0; i < 10; i++) {
        const a = angle + (0.06 + 0.12 * (i % 2)) * sin(2.4 * i);
        const d = length * frac(i * 0.187 + phase);
        const dx = x + cos(a) * d,
          dy = y + sin(a) * d;
        stream(i % 3 ? light : stardust, dx, dy, length * 0.36, r * 0.072, a);
        star(dx, dy, r * 0.13, pearl, a);
      }
    }
    glow(x, y, r * 1.31, ember);
    brush(x, y, angle, r * 1.65, r * 0.72, gold);
    crescent(x, y, angle + PI, r * 0.83, r * 0.19, pearl);
    c.restore();
  }
  function sky(f: OverlayFrame, age: number, clock: number) {
    const r = ease(age * 3.3);
    const x = f.hero.x;
    reflect(x, 0.97, 0.36 * r, "#2382ff");
    if (!f.actors.some(({ e }) => e.tell))
      rune(x, 0, 0.75 * r, gold, -clock * 1.3);
    for (let i = 0; i < 3; i++) {
      const angle = clock * 1.8 + (i * tau) / 3;
      const px = x + 0.62 * cos(angle),
        y = -1.12 + 0.21 * sin(angle);
      glow(px, y, 0.22 * r, "#389aff");
      star(px, y, 0.106 * r, pearl, angle);
      star(px, y, 0.063 * r, gold, angle + 0.78);
    }
    if (!reduced)
      for (let i = 0; i < 6; i++) {
        const a = frac(i * 0.1618 + age * 1.39);
        const x2 = frac(i * 0.39) * f.edge + 1.23 * (1 - a);
        const y = -3.9 + 2.52 * a;
        c.save();
        c.globalAlpha *= sin(PI * a) * 0.85;
        stream(stardust, x2, y, 0.86, 0.082, -1.108);
        stream(light, x2, y, 0.62, 0.035, -1.108);
        star(x2, y, 0.07, pearl);
        c.restore();
      }
  }
  function thunder(
    f: OverlayFrame,
    m: Mark,
    age: number,
    previous: Mark | undefined,
  ) {
    const x = m.x * f.ratio,
      y = m.y;
    const a = clamp(age / 0.32);
    const field = clamp(-age / (m.start - m.tick));
    const dir = m.id % 2 === 0 ? 1 : -1;
    const ty = y - 2.4 * field * field;
    const tx = x + dir * 1.31 * field * field;
    c.save();
    c.globalAlpha *= 1 - a;
    if (!previous) {
      if (!reduced && age < 0.23) {
        const core = 1 - clamp(age / 0.23);
        comet(tx, ty, dir, 0.137 * core, 2.34 * core, m.id + age * 3);
      }
    } else if (age >= 0 && age < 0.22) {
      bolt(previous.x * f.ratio, previous.y, x, y, m.id, 0.016);
    }
    if (age >= 0) {
      reflect(x, 0.89, 0.45, gold);
      glow(x, y, 0.23, "#389aff");
      star(x, y, 0.31 * (1 - a), pearl, 0.16);
      if (!reduced) {
        for (let j = 0; j < 6; j++) {
          const phase = j * 2.4 + m.id;
          const dx = x + 0.71 * ease(a) * cos(phase);
          const dy = y + 0.67 * ease(a) * sin(phase);
          stream(j % 2 ? light : stardust, dx, dy, 0.37, 0.053, phase + PI);
          star(dx, dy, 0.083 * (1 - a), pearl, phase);
        }
      }
    }
    c.restore();
  }

  // An airborne point of a snipe or a sweeping line of four bodkin arrows.
  function shaft(x: number, y: number, progress: number, height: number) {
    const cy = mix(y, -0.51, progress) - height * sin(progress * PI);
    const cx = mix(x, 0.085, progress);
    const angle = atan2(
      -0.51 - y - height * PI * cos(progress * PI),
      0.085 - x,
    );
    c.save();
    c.translate(cx, cy);
    c.rotate(angle);
    ray(-0.68, 0, 0.49, 0, 0.036, ember);
    fill(arrow, shade);
    line(arrow, gold, 0.016);
    star(-0.055, 0, 0.092, pearl);
    c.restore();
  }
  function thorn(x: number, flight: number, age: number) {
    const tip = mix(x, 0.04, flight);
    const count = reduced ? 4 : 8;
    const root = new Path2D();
    root.moveTo(x, 0);
    for (let i = 1; i <= count; i++) {
      const a = i / count,
        px = mix(x, 0.04, a);
      const rise = clamp((flight - a + 0.12) * 5);
      if (!rise) break;
      root.lineTo(max(tip, px), 0.04 * sin(i * 8.95));
      const size = rise * (0.22 + 0.43 * frac(i * 0.578));
      c.save();
      c.translate(px, 0);
      c.scale(size, size);
      c.rotate(-0.41 + 0.21 * sin(i * 12.01 + age));
      line(petal, shade, 0.09);
      fill(petal, "#802547");
      line(petal, bloom, 0.035);
      ray(0, 0, 0.075, -0.8, 0.022, bloom);
      c.restore();
    }
    stroke(root, "#b5205d", 0.071);
    glow(tip, -0.09, 0.305, bloom);
    star(tip, -0.13, 0.125, pearl);
  }
  function rose(x: number, y: number, r: number, phase: number) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    c.rotate(phase);
    for (let k = 0; k < 5; k++) {
      fill(petal, bloom);
      line(petal, "#ffd4f0", 0.034);
      c.rotate(tau / 5);
    }
    star(0, 0, 0.59, pearl, phase);
    c.restore();
  }
  // Bake the carved faces, fluted bronze and incandescent gas once. Local
  // coordinates on each plate cover [-1.5, 1.5] on both axes.
  function plate(paint: (ctx: CanvasRenderingContext2D) => void) {
    const img = document.createElement("canvas");
    img.width = img.height = 216;
    const brush = img.getContext("2d")!;
    brush.translate(108, 108);
    brush.scale(72, 72);
    paint(brush);
    return img;
  }
  function lacquer(white: boolean) {
    return plate((b) => {
      function pigment(colors: string[], perSide = false) {
        const grad = b.createLinearGradient(
          perSide ? 0 : -0.75,
          -0.54,
          0.78,
          0.26,
        );
        colors.forEach((col, i) =>
          grad.addColorStop(i / (colors.length - 1), col),
        );
        return grad;
      }
      const body = pigment(
        white
          ? ["#442446", "#dfb294", "#fffbe7", "#dfdce0", "#383052"]
          : ["#281326", "#d92236", "#ff914a", "#9e0830", "#220e31"],
      );
      const bevel = pigment(
        ["#b75229", "#fffed1", "#e58e37", "#602437", "#ffd578"],
        true,
      );
      const cut = pigment(
        white
          ? ["#fffdee", "#e1ddd2", "#928394", "#37254a"]
          : ["#fd4e2e", "#9b0928", "#5a0732", "#230d2a"],
        true,
      );
      const eye = white ? "#ff2500" : "#ffb713";
      function paint(
        path: string,
        color: CanvasGradient | string,
        edge?: string,
      ) {
        const p = new Path2D(path);
        b.fillStyle = color;
        b.fill(p);
        if (edge) {
          b.strokeStyle = edge;
          b.lineWidth = 0.042;
          b.stroke(p);
        }
      }
      paint(
        "M-.8 -.28Q-.72 -.89 0 -.88Q.72 -.89 .8 -.28L.73 .27L.47 .59Q.27 .99 0 1.07Q-.27 .99 -.47 .59L-.73 .27Z",
        body,
        white ? "#312035" : "#ffe3be",
      );
      for (const d of [-1, 1]) {
        b.save();
        b.scale(d, 1);
        paint(
          "M.34 -.73Q.78 -.94 .98 -1.4Q.98 -.63 .72 -.24L.53 -.34Z",
          cut,
          "#ffdead",
        );
        paint("M.47 -.7L.88 -1.14L.69 -.51Z", white ? "#8c1234" : "#270825");
        paint(
          "M.03 .04Q.25 -.27 .93 -.48L.67 .02Q.55 .17 .23 .19L.36 .36Z",
          "#230d24",
        );
        paint("M.08 -.07Q.42 -.44 .8 -.44L.65 -.6Q.29 -.58 .08 -.07", bevel);
        b.shadowBlur = 10;
        b.shadowColor = eye;
        paint("M.11 .025L.65 -.235Q.47 .13 .11 .025", eye);
        paint("M.19 .015L.55 -.165Q.45 .035 .19 .015", pearl);
        b.shadowBlur = 0;
        paint("M.23 .15L.86 -.06L.68 .36L.19 .77L.44 .32Z", cut);
        paint(
          "M.32 .34L.8 .06L.6 .31L.23 .63L.48 .3Z",
          white ? "#a32039" : "#fdb548",
        );
        paint("M.02 .44L.39 .39L.15 .79L0 .83Z", "#3d102a");
        paint("M.05 .45L.28 .44L.12 .7Z", bevel);
        paint("M0 -.57L.18 -.45L0 -.14Z", white ? "#c8192b" : bevel);
        b.restore();
      }
      paint("M0 -.05L.21 .34L0 .44L-.21 .34Z", body);
      paint("M-.15 .34L.15 .34L0 .47Z", "#310f23");
    });
  }
  const ivory = lacquer(true),
    carmine = lacquer(false);
  const corona = plate((b) => {
    // Thin filaments and larger loops share an angular turbulence field.
    const grad = b.createRadialGradient(0, 0, 0.01, 0, 0, 1.46);
    for (const [p, col] of [
      [0, "#1c092686"],
      [0.35, "#340c24d1"],
      [0.49, "#871426"],
      [0.53, "#ff5100"],
      [0.55, pearl],
      [0.59, "#ffbd28"],
      [0.64, "#e13a00b6"],
      [1, "#f8002000"],
    ] as const)
      grad.addColorStop(p, col);
    b.fillStyle = grad;
    b.fillRect(-1.5, -1.5, 3, 3);
    b.globalCompositeOperation = "lighter";
    for (let i = 0; i < 420; i++) {
      const a = (i * tau) / 420;
      const h =
        0.07 +
        0.22 * frac(i * 3.731) +
        0.36 * (0.5 + 0.5 * sin(11 * a + cos(a * 21))) ** 3;
      b.rotate(tau / 420);
      b.beginPath();
      b.moveTo(0.73, 0);
      b.quadraticCurveTo(0.86 + h, -0.09, 0.83 + h, h * 0.37);
      b.quadraticCurveTo(0.78 + h * 0.5, -0.025, 0.8, 0.028);
      b.fillStyle = i % 5 ? "#ff3e082d" : "#ffb82465";
      b.fill();
    }
  });
  const knell = plate((b) => {
    // Side-on resonator. The interior falls away to patinated bronze.
    const metal = b.createLinearGradient(0, -1.14, 0, 1.14);
    const bands = [
      "#ffce66",
      "#854131",
      "#fff6ba",
      "#8a552f",
      "#321729",
      "#ffb032",
      "#fffddc",
      "#9d4315",
      "#360f22",
      "#ff9d23",
    ];
    bands.forEach((color, i) =>
      metal.addColorStop(i / (bands.length - 1), color),
    );
    for (let i = 0; i < 2; i++) {
      b.beginPath();
      b.ellipse(i ? 0.02 : 0.14, 0, 0.42, 1, 0, 0, tau);
      b.lineWidth = 0.17;
      b.strokeStyle = i ? metal : "#6c301a";
      b.stroke();
      b.lineWidth = 0.03;
      b.strokeStyle = pearl;
      b.stroke();
    }
    for (let j = 0; j < 24; j++) {
      const a = ((j + 0.5) * tau) / 24;
      const x = 0.42 * cos(a) + 0.02,
        y = sin(a);
      b.beginPath();
      b.ellipse(x, y, 0.044, 0.079, atan2(0.42 * sin(a), cos(a)), 0, tau);
      b.fillStyle = "#56222a";
      b.fill();
      b.strokeStyle = "#ffda81";
      b.lineWidth = 0.018;
      b.stroke();
    }
  });
  // Tapered streamers point back along their flight paths. Bake both the
  // soft penumbra and hot core to avoid per-particle gradients every frame.
  function wake(color: string) {
    const img = document.createElement("canvas");
    img.width = 384;
    img.height = 96;
    const b = img.getContext("2d")!;
    b.translate(0, 48);
    for (let i = 0; i < 12; i++) {
      const g = b.createLinearGradient(0, 0, 384, 0);
      g.addColorStop(0, i === 11 ? pearl : color + (i < 4 ? "25" : "5c"));
      g.addColorStop(1, color + "00");
      const h = 65 * 0.79 ** i;
      b.fillStyle = g;
      b.beginPath();
      b.moveTo(0, 0);
      b.bezierCurveTo(14, -h, 115, -h * 0.49, 384, 0);
      b.bezierCurveTo(115, h * 0.49, 14, h, 0, 0);
      b.fill();
    }
    return img;
  }
  const flame = wake(ember),
    stardust = wake("#459eff"),
    light = wake(gold),
    silk = wake("#f72263"),
    smoke = wake("#955cff");
  function stream(
    img: HTMLCanvasElement,
    x: number,
    y: number,
    length: number,
    r: number,
    angle: number,
  ) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.drawImage(img, 0, -r, length, 2 * r);
    c.restore();
  }
  function reflect(x: number, r: number, amount: number, color: string) {
    c.save();
    c.globalCompositeOperation = "screen";
    c.globalAlpha *= amount * 0.71;
    c.scale(1, 0.24);
    glow(x, 0.04, r, color);
    for (let j = 0; j < 8; j++)
      ellipse(
        x + r * 0.54 * sin(j * 18),
        0.04 + 0.47 * r * cos(j * 4.2),
        r * 0.13,
        0.019,
        color + "93",
      );
    c.restore();
  }
  function sparks(x: number, y: number, r: number, t: number, col: string) {
    if (reduced) return;
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const d = frac(t + i * 0.73);
      ellipse(
        x + r * d * cos(a),
        y + r * (d * sin(a) - 0.3 * d + 0.47 * d * d),
        r * 0.086 * (1 - d),
        r * 0.018 * (1 - d),
        i % 3 ? col : pearl,
        a,
      );
    }
  }
  function mask(
    x: number,
    y: number,
    angle: number,
    side: number,
    flight: number,
    spin: number,
    scale: number,
  ) {
    const color = side < 0 ? purple : crimson;
    const size = 0.19 * scale;
    const flow = side < 0 ? smoke : silk;
    const pitch = side * (0.04 + flight * 0.39);
    if (!reduced) {
      stream(flow, x, y, 0.44 + flight * 0.79, size, pitch);
      for (let i = -1; i <= 1; i++) {
        const a = pitch + i * 0.19 + 0.11 * sin(spin * 9 + i);
        stream(flow, x, y, 0.26 + 0.75 * flight, 0.04, a);
        star(x + 0.28 * cos(a), y + 0.28 * sin(a), 0.026, pearl, angle);
      }
      sparks(x, y, 0.37, spin * 2, color);
    }
    reflect(x, 0.64, 0.24, color);
    glow(x, y, size * 1.97, color);
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(size * (0.89 + 0.16 * sin(spin * 7 + side)), size);
    c.transform(1, 0, 0.16, 1, 0, 0);
    c.drawImage(side > 0 ? ivory : carmine, -1.5, -1.5, 3, 3);
    c.restore();
  }
  function eclipse(
    x: number,
    y: number,
    r: number,
    angle: number,
    flight: number,
  ) {
    reflect(x, 0.86, 0.28 + 0.49 * flight, ember);
    // The eclipse descends behind the hero. Front-layer embers, rather than
    // the body of the sun, pass across the face at the contact frame.
    if (!reduced && flight) {
      for (let i = -2; i <= 2; i++)
        stream(
          flame,
          x + i * 0.052,
          y,
          flight * (1.4 + 0.39 * cos(i * 3)),
          0.12,
          -PI * 0.5 + i * 0.1,
        );
    }
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(r, r);
    c.drawImage(corona, -1.5, -1.5, 3, 3);
    c.rotate(-2.34 * angle);
    glow(0.83, 0, 0.59, gold);
    star(0.83, 0, 0.41, pearl);
    sparks(0, 0, 1.72, angle, ember);
    c.restore();
  }
  // The source tracks the caster until release. Every projectile below is
  // driven by enemy.tell, which pauses under Winter Seal and never free-runs.
  function hostile(e: Enemy, p: Pose, fraction: number) {
    const left = e.tell - fraction;
    const flight = spellFlight(e.move, left);
    const u = clamp(1 - left / e.windup);
    const age = (e.windup - left) / fps;
    const spin = reduced ? 0 : age;
    const size = p.size;
    const x = max(0.61, p.x - size * 0.31),
      y = p.y - size * 0.56;
    const px = mix(x, 0.05, flight),
      py = mix(y, -0.48, flight);
    const swell = ease(u * 2.4);
    c.save();
    if (e.move === move.crossfire || e.move === move.snipe) {
      const lineUp = e.move === move.crossfire;
      const lift = lineUp ? 0.21 + 0.19 * e.slot : 0.075;
      if (flight === 0) {
        const sight = new Path2D();
        sight.moveTo(x, y);
        sight.quadraticCurveTo(
          (x + 0.085) / 2,
          (y - 0.51) / 2 - 2 * lift,
          0.085,
          -0.51,
        );
        line(sight, "#bc131583", 0.027);
        line(sight, "#ffddb4b7", 0.008);
        glow(x, y, 0.28 * swell, ember);
        if (!e.slot) {
          ring(
            0.11,
            -0.51,
            0.37 - 0.18 * swell,
            ember,
            0.026,
            spin * 3,
            PI * 1.66,
          );
          star(0.11, -0.51, 0.115, pearl);
        }
      }
      shaft(x, y, flight, lift);
    } else if (e.move === move.brace) {
      const radius = 0.36 * size * swell;
      const bx = flight ? mix(x, 0.22, flight) : x;
      c.translate(bx, y);
      c.scale(0.49, 1);
      rune(0, 0, radius * 1.37, gold, spin * 0.74, 1);
      ellipse(0, 0, radius * 0.98, radius * 0.98, "#ff952660");
      glow(0, 0, radius * 0.53, gold);
      if (flight && !reduced)
        for (let i = -1; i <= 1; i++)
          ray(0, i * 0.12, 0.5 * flight, 0, 0.03, gold);
    } else if (e.move === move.hex || e.move === move.ritual) {
      const rite = !!e.leader;
      const arch = rite ? 0.25 + 0.137 * e.slot : 0.43;
      const h = py - sin(flight * PI) * arch;
      const r = (rite ? 0.127 : 0.2) * swell;
      if (!e.slot) rune(px, h, r * 1.54, purple, -spin * 1.65, 1);
      glow(px, h, r * 2.1, purple);
      c.translate(px, h);
      c.rotate(spin * 2 + (rite ? e.slot : 0));
      c.scale(r, r);
      const gem = new Path2D("M0 -1L.85 0L0 1L-.85 0Z");
      fill(gem, "#321044");
      line(gem, "#bd88ff", 0.12);
      ellipse(0, 0, 0.59, 0.27, pearl);
      ellipse(0, 0, 0.13, 0.25, shade);
    } else if (e.move === move.roots) {
      if (flight) thorn(x, flight, spin);
      else {
        rune(x, 0, 0.47 * swell, bloom, spin);
        rose(x, -0.18, 0.213 * swell, spin);
      }
    } else if (e.move === move.blink) {
      const ax = max(px, 0.14),
        ay = py;
      if (!flight) rune(x, y, 0.4 * swell, purple, -spin, 1);
      const length = flight ? 0.93 : 0.37;
      const alpha = flight ? 1 : 0.53;
      c.globalAlpha *= alpha;
      for (let j = 0; j < 3; j++) {
        const lift = (j - 1) * 0.137;
        ray(ax + lift * 0.26, ay + lift, length, -length * 0.25, 0.023, purple);
      }
      glow(ax, ay, 0.26, purple);
      if (flight) split(ax - 0.17, ay, 0.69, 0.3, purple);
    } else if (e.move === move.toll) {
      const height = 0.12 + 0.5 * swell;
      reflect(px, 0.85, 0.48, gold);
      glow(px, py, height * 0.87, ember);
      if (!reduced && flight) {
        for (let j = -2; j <= 2; j++) {
          const shift = height * 0.44 * j;
          stream(
            light,
            px,
            py + shift,
            flight * (1.22 + 0.28 * sin(spin * 8 + j)),
            0.114,
            -shift * 0.56,
          );
        }
        sparks(px, py, height * 1.25, spin * 2, gold);
      }
      for (let i = 1; i >= 0; i--) {
        const r = height * (1 - i * 0.31);
        const tx = px + 0.32 * i * (0.5 + flight);
        c.save();
        c.translate(tx, py);
        c.scale(r * (0.8 + 0.15 * cos(spin * 8)), r);
        c.rotate(0.14 * sin(spin * 5));
        c.drawImage(knell, -1.5, -1.5, 3, 3);
        const a = spin * 7 + i * PI;
        glow(0.42 * cos(a), sin(a), 0.44, gold);
        star(0.42 * cos(a), sin(a), 0.25, pearl, a);
        c.restore();
      }
      star(px, py, 0.12 * swell, pearl, 0.37);
    } else if (e.move === move.blizzard) {
      if (!flight) rune(0.12, -2.24, 0.76 * swell, frost, -spin, 0.26);
      for (let i = -2; i <= 2; i++) {
        const dx = 0.083 + i * (0.095 + 0.21 * (1 - flight));
        const dy = -2.23 + 1.86 * flight ** 2 - 0.083 * Math.abs(i);
        const len = swell * (0.27 + 0.13 * (2 - Math.abs(i)));
        glow(dx, dy, 0.29 * swell, frost);
        crystal(dx, dy, len, PI - i * 0.11, 0.41);
        if (!reduced && flight)
          ellipse(dx, dy - 0.61, 0.013, 0.45, "#eafaffde", 0.03 * i);
      }
    } else if (e.move === move.mirror) {
      for (const d of [-1, 1]) {
        const shift = 0.43 * sin(PI * (0.5 + 0.5 * flight));
        const lane = py + d * shift;
        mask(
          px,
          lane,
          d * (0.24 * sin(spin * 5) + 0.27 * flight),
          d,
          flight,
          spin,
          swell,
        );
      }
    } else if (e.move === move.eclipse) {
      const center = 0.12;
      const height = -2.24 + 1.71 * flight ** 2;
      if (flight) {
        sparks(center, height, 0.59, spin, ember);
        c.globalAlpha *= flight * 0.27;
        glow(center, height, 0.61, ember);
      }
    }
    c.restore();
  }

  function tint(color: string, alpha: number) {
    c.save();
    c.resetTransform();
    c.globalAlpha *= alpha;
    c.fillStyle = color;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  }

  function back(f: OverlayFrame) {
    const { s, fraction, t } = f;
    for (const a of f.casts) cast(f, a);
    const eclipseCaster = f.actors.find(
      ({ e }) => e.move === move.eclipse && e.tell,
    );
    if (eclipseCaster) {
      const e = eclipseCaster.e;
      const strength = clamp(1 - (e.tell - fraction) / e.windup);
      tint("#1d071d", sin(PI * strength) * 0.41);
      const flight = spellFlight(e.move, e.tell - fraction);
      const spin = reduced ? 0 : (strength * e.windup) / fps;
      const swell = ease(strength * 2.4);
      if (!flight) rune(0.12, 0, 0.59 * swell, ember, spin);
      eclipse(
        0.12,
        -2.24 + 1.71 * flight ** 2,
        (0.48 - 0.21 * flight) * swell,
        spin * 1.35,
        flight,
      );
    }
    const left = s.fury || s.frost || s.storm;
    if (!left) return;
    // Tick progress survives checkpoint restore. No separate canvas timer.
    const duration = s.fury ? 150 : s.frost ? 90 : 120;
    const age = (duration - left + fraction) / fps;
    const clock = reduced ? 0 : t;
    const alpha = clamp((left - fraction) / 6);
    c.save();
    c.globalAlpha = alpha;
    if (s.fury) blood(f, age, clock);
    else {
      tint(
        s.frost ? "#003774" : "#001247",
        ease(age * 5) * (reduced ? 0.07 : 0.15),
      );
      if (s.frost) winter(f, age, clock);
      else sky(f, age, clock);
    }
    c.restore();
  }
  // Each linked enemy falls three ticks after the previous one. The
  // ruptured binding follows the actual order of hits, including a wall
  // whose captain is the last to fall.
  function sever(f: OverlayFrame, index: number, age: number) {
    const m = f.marks[index];
    for (let j = index - 1; j >= 0; j--) {
      const before = f.marks[j];
      if (m.tick - before.tick > 0.16) return;
      if (before.kind !== fx.rout) continue;
      if (before.id === m.id) return;
      const x = m.x * f.ratio,
        y = m.y;
      const dx = (before.x - m.x) * f.ratio,
        dy = before.y - y;
      const stretch = Math.hypot(dx, dy);
      if (stretch < 0.12 || stretch > 2.9) return;
      const progress = age / 0.236;
      const strength = 1 - progress;
      const col =
        m.attack === move.wall
          ? frost
          : m.attack === move.ritual
            ? purple
            : gold;
      c.save();
      c.translate(x, y);
      c.rotate(atan2(dy, dx));
      c.globalAlpha = strength;
      c.globalCompositeOperation = "screen";
      for (let side = -1; side <= 1; side += 2) {
        const p = new Path2D();
        p.moveTo(stretch * 0.11 * progress, 0);
        p.quadraticCurveTo(
          stretch * 0.38,
          side * (0.11 + 0.48 * progress),
          stretch * (1 - progress * 0.61),
          0,
        );
        line(p, col + "63", 0.089 * strength);
        line(p, pearl, 0.019 * strength);
        const delta = side * (0.071 + progress * 0.48);
        star(
          stretch * 0.47,
          delta,
          0.086 * strength,
          pearl,
          progress * side * 2,
        );
      }
      c.restore();
      return;
    }
  }
  function front(f: OverlayFrame) {
    const { s, t, marks, actors } = f;
    c.save();
    c.lineJoin = "round";
    c.lineCap = "round";
    if (s.frost) {
      const opacity = clamp(s.frost / 9) * clamp((90 - s.frost) / 7);
      c.save();
      c.globalAlpha *= opacity * 0.36;
      for (const { p, e } of actors) {
        if (e.x > 665) continue;
        crystal(
          p.x - 0.14 * p.size,
          p.y - 0.29 * p.size,
          p.size * 0.31,
          -0.22,
          0.52,
        );
        crystal(
          p.x + 0.19 * p.size,
          p.y - 0.21 * p.size,
          p.size * 0.24,
          0.24,
          0.57,
        );
        const shimmer = max(0, sin(t * 7 + e.id * 1.36)) ** 9;
        if (!reduced && shimmer > 0.01) {
          const gx = p.x - 0.116 * p.size,
            gy = p.y - 0.29 * p.size;
          star(gx, gy, 0.19 * shimmer, "#efffff", t);
          glow(gx, gy, 0.22 * shimmer, frost);
        }
      }
      c.restore();
    }
    let previous: Mark | undefined;
    let swing = -1;
    const furyStart = (s.tick + s.fury - 150) / fps;
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i];
      const age = t - m.start;
      if (t < m.tick || age > 0.54) continue;
      if (
        m.kind === fx.rout &&
        m.target < 0 &&
        !reduced &&
        age >= 0 &&
        age < 0.236
      )
        sever(f, i, age);
      if (m.kind === fx.star && age < 0.32) {
        thunder(f, m, age, previous?.tick === m.tick ? previous : undefined);
        previous = m;
      } else if (m.kind === fx.shatter) {
        if (age < 0) {
          const target = m.x * f.ratio;
          glow(target, m.y, 0.37, frost);
          star(target, m.y, 0.19, pearl, 0.27);
        } else shatter(f, m, age);
      } else if (
        s.fury &&
        m.tick >= furyStart &&
        age >= 0 &&
        age < 0.34 &&
        m.tick !== swing &&
        m.damage &&
        (m.kind === fx.cut || m.kind === fx.finish || m.kind === fx.riposte)
      ) {
        drain(f, m, age);
        swing = m.tick;
      }
      if (
        m.kind === fx.hit &&
        age >= 0 &&
        age < 0.23 &&
        m.attack &&
        m.attack >= move.snipe
      ) {
        const a = age / 0.23;
        c.save();
        c.globalAlpha *= 1 - a;
        if (
          m.attack === move.toll ||
          m.attack === move.eclipse ||
          m.attack === move.mirror
        ) {
          const color =
            m.attack === move.toll
              ? gold
              : m.attack === move.mirror
                ? crimson
                : ember;
          reflect(0, 1.1, 0.78, color);
          sparks(0, -0.42, 0.94, a, color);
          sparks(0, 0, 0.78, a + 0.31, color);
          glow(0.1, -0.45, 0.51, color);
          if (m.attack === move.toll)
            ring(0, -0.51, 0.27 + 0.64 * ease(a), pearl, 0.043 * (1 - a));
        } else if (m.attack === move.blink)
          split(0.02, -0.47, 0.61, a - 0.95, purple);
        else if (m.attack === move.roots)
          rose(0.04, -0.33, 0.31 * ease(a * 3), a);
        else if (m.attack === move.blizzard)
          shatter(f, { ...m, x: 0, y: -0.49 }, age);

        c.restore();
      }
    }
    c.restore();
  }
  function warnings(f: OverlayFrame) {
    c.save();
    c.lineJoin = c.lineCap = "round";
    for (const { e, p } of f.actors)
      if (e.move >= move.snipe && e.tell) hostile(e, p, f.fraction);
    c.restore();
  }
  return { back, front, warnings };
}
