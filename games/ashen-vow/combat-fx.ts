import { fx, move, type Enemy, type Effect } from "./sim.ts";

const { sin, cos, max, min, PI } = Math;
const tau = PI * 2;
export const clamp = (n: number) => min(1, max(0, n));
export const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const jade = "#46ffac",
  orange = "#ff7b21",
  aqua = "#25dbff",
  violet = "#ae61ff",
  gold = "#ffbd37",
  red = "#ff3720";
export const colors = [
  "",
  gold,
  gold,
  orange,
  aqua,
  violet,
  jade,
  red,
  aqua,
  orange,
  "#fff3bc",
  gold,
  aqua,
  jade,
];

// Combat art uses a stage coordinate system with the hero's feet at the
// origin. One unit is the height of the standing swordsman on this device.
export type Pose = {
  sprite: number;
  frame: number;
  anchor: number;
  x: number;
  y: number;
  size: number;
  angle: number;
};
export type Mark = Effect & {
  start: number;
  y: number;
  scroll: number;
  pose?: Pose;
  attack?: number;
  before?: Pose;
  tick: number;
  order: number;
};
export type Sprite = HTMLCanvasElement;
type Gfx = CanvasRenderingContext2D;
type Source = HTMLCanvasElement | HTMLImageElement;
export function canvasArt(c: Gfx, reduced: boolean) {
  function draw(img: Source, x: number, y: number, size: number, anchor = 0.5) {
    const width = (size * img.width) / img.height;
    c.drawImage(img, x - anchor * width, y - size, width, size);
  }
  function line(p: Path2D, color: string, width: number) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(p);
  }
  function ring(
    x: number,
    y: number,
    r: number,
    color: string,
    width: number,
    start = 0,
    arc = tau,
  ) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.arc(x, y, r, start, start + arc);
    c.stroke();
  }
  function ellipse(
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    angle = 0,
  ) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, tau);
    c.fill();
  }
  const haloes = new Map<string, HTMLCanvasElement>();
  function glow(x: number, y: number, r: number, color: string) {
    let img = haloes.get(color);
    if (!img) {
      img = document.createElement("canvas");
      img.width = img.height = 128;
      const g = img.getContext("2d")!;
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, "#fffef3");
      grad.addColorStop(0.21, color + "e5");
      grad.addColorStop(0.58, color + "4d");
      grad.addColorStop(1, color + "00");
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      haloes.set(color, img);
    }
    c.drawImage(img, x - r, y - r, r * 2, r * 2);
  }
  function star(x: number, y: number, r: number, color: string, rotation = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(rotation);
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const len = i % 2 ? r * 0.15 : i % 4 ? r * 0.64 : r;
      c.lineTo(cos((i * PI) / 4) * len, sin((i * PI) / 4) * len);
    }
    c.closePath();
    c.fill();
    c.restore();
  }

  // Every shard is a wedge of the actual defeated sprite. Clip paths are
  // reused across kills, with a diagonal fracture across the point of impact.
  const fragments = Array.from({ length: 9 }, (_, i) => {
    const a = (i * tau) / 9 - 0.55,
      b = a + tau / 9;
    const path = new Path2D();
    path.moveTo(0, 0);
    for (const [angle, r] of [
      [a, 0.28],
      [a - 0.19, 0.45],
      [a, 2],
      [b, 2],
      [b - 0.19, 0.45],
      [b, 0.28],
    ])
      path.lineTo(r * cos(angle), r * sin(angle));
    path.closePath();
    return { path, x: cos((a + b) * 0.5), y: sin((a + b) * 0.5) };
  });

  function defeat(
    m: Mark,
    t: number,
    foes: Sprite[][],
    flashes: Sprite[][],
    unit: number,
    soul: Sprite,
    cinders: Sprite[],
  ) {
    const p = m.pose!;
    const boss = m.target === -6;
    if (t < m.start) {
      // Carry the previous recoil forward while the sword travels through
      // the pack. A diving bat springs back up into the counterattack.
      const lead = m.before ?? p;
      const progress = clamp((t - m.tick) / (m.start - m.tick));
      c.save();
      c.translate(mix(lead.x, p.x, progress), mix(lead.y, p.y, progress));
      c.rotate(mix(lead.angle, p.angle, progress));
      draw(foes[p.sprite][p.frame], 0, 0, p.size, p.anchor);
      c.restore();
      return;
    }
    const age = (t - m.start) / (boss ? 0.945 : 0.81 + 0.052 * (m.id % 3));
    if (age >= 1) return;
    const f = clamp(age),
      impact = clamp((f - 0.047) * 4);
    const color = colors[m.kind] || gold;
    const { sprite } = p;
    const fallen = f > 0.052;
    const frame = fallen ? 2 : p.frame;
    const size = fallen
      ? [0.73, 0.77, 0.53, boss ? 1.18 : 0.94, boss ? 1.38 : 0.88, 1.13][sprite]
      : p.size;
    const anchor = fallen
      ? [0.5, 0.46, 0.5, 0.55, 0.47, 0.47][sprite]
      : p.anchor;
    const img = foes[sprite][frame],
      mask = flashes[sprite][frame];
    // Pin the defeated body for a beat, then carry its momentum into a
    // knockback arc or collapse before the silhouette scatters into cinders.
    const lift =
      m.kind === fx.tide
        ? 0.59
        : sprite === 2
          ? 0.48
          : m.kind === fx.dash
            ? 0.34
            : 0.23;
    const shatter = clamp((f - (boss ? 0.46 : 0.357)) * (boss ? 2.77 : 2.46));
    const recoil = ease(impact);
    const spacing = clamp(m.order * 0.3) * 0.59;
    const x =
      max(p.x, m.x * unit) +
      spacing * recoil +
      size *
        recoil *
        (boss ? 0.04 : m.kind === fx.dash ? 0.53 : 0.31 + 0.082 * (m.id % 3));
    const y =
      p.y * (1 - (boss ? recoil : 0)) -
      (sprite === 2 ? 0.28 * recoil : 0) -
      size * (boss ? 0 : lift * sin(impact * PI * 0.88)) -
      size * 0.5;
    if (shatter < 1) {
      c.save();
      c.translate(x, y);
      c.scale(size, size);
      if (!reduced)
        c.rotate(
          mix(p.angle, boss ? -0.04 : 0.21 + (m.id % 4) * 0.097, recoil),
        );
      const a = 1 - shatter;
      c.globalAlpha = a;
      if (!shatter || reduced) {
        draw(img, 0, 0.5, 1, anchor);
        c.globalAlpha = a * (0.045 + 0.87 * clamp(1 - f * 13));
        draw(mask, 0, 0.5, 1, anchor);
      } else {
        for (const shard of fragments) {
          const drift = shatter * (0.715 + sin(m.id + shard.x * 73) * 0.32);
          c.save();
          c.translate(
            shard.x * drift + 0.32 * shatter,
            shard.y * drift - 0.86 * shatter + 0.54 * shatter ** 2,
          );
          c.rotate(shard.y * shatter * 1.93);
          c.scale(a, a);
          c.clip(shard.path);
          draw(img, 0, 0.5, 1, anchor);
          // Ember edges trace the moving fracture before it burns away.
          c.strokeStyle = color;
          c.lineWidth = 0.009;
          c.stroke(shard.path);
          c.restore();
        }
        c.globalAlpha = sin(shatter * PI);
        const debris = 1 + shatter * 0.92;
        draw(cinders[4], 0.09, 0.47, debris);
      }
      if (f < 0.214) {
        const sweep = ease(f * 5);
        c.rotate(
          m.kind === fx.bolt ? -1.34 : m.kind === fx.tide ? 0.63 : -0.82,
        );
        c.globalAlpha = clamp(1 - f * 4.76);
        ellipse(0, 0, sweep * 1.35, 0.091, color);
        ellipse(0, 0, sweep * 1.14, 0.035, "white");
      }
      c.restore();
    }
    if (f < 0.354 || reduced || m.kind === fx.banish) return;
    const pulse = clamp((f - 0.354) * 5);
    const travel = clamp((f - 0.51) / 0.49);
    // Return a single lit mote to the hero. A curved path makes its motion
    // distinct from incoming spells and gathers the visual noise quickly.
    c.save();
    c.globalAlpha = pulse * clamp((1 - f) * 14);
    for (let i = 4; i >= 0; i--) {
      const a = clamp(travel - i * 0.026),
        progress = a * a;
      const sx = mix(x, -0.08, progress),
        sy =
          mix(y, -0.56, progress) -
          sin(a * PI) * (0.44 + 0.06 * (m.id % 5)) -
          0.12 * (1 - progress);
      if (!i) {
        glow(sx, sy, boss ? 0.32 : 0.18, color);
        draw(boss ? cinders[5] : soul, sx, sy + 0.048, boss ? 0.51 : 0.242);
        star(sx, sy, boss ? 0.125 : 0.05, "#ffffe0", a * tau);
      } else ellipse(sx, sy, 0.045 - i * 0.008, 0.045 - i * 0.008, color);
    }
    c.restore();
  }

  function burst(m: Mark, t: number, x: number, y: number) {
    const f = (t - m.start) / (m.target < 0 ? 0.49 : 0.31);
    if (f >= 1) return;
    const k = m.kind;
    const heavy =
      m.damage < 0 || m.target === -6 || k === fx.riposte || k === fx.reflect;
    const color = colors[k] || gold;
    const count = reduced ? 0 : m.target === -6 ? 28 : heavy ? 14 : 7;
    c.save();
    c.translate(x, y);
    c.globalAlpha = clamp(1 - f * f);
    if (f < 0.46) {
      glow(0, 0, (heavy ? 0.47 : 0.28) * (1 - f * 1.2), color);
      star(
        0,
        0,
        (heavy ? 0.49 : 0.223) * (1 - f * 2),
        "#fffcec",
        (m.id % 3) - 0.71,
      );
    }
    if ((heavy || k === fx.parry) && !reduced)
      ring(0, 0, 0.58 * ease(f), color, 0.056 * (1 - f));
    for (let i = 0; i < count; i++) {
      const angle = i * 2.4 + m.id;
      const v = (1 + 0.41 * sin(i * 108)) * (heavy ? 1 : 0.65) * ease(f);
      const px = v * cos(angle),
        py = v * sin(angle) - f * 0.6 + f * f * 0.85;
      ellipse(px, py, (1 - f) * 0.085, 0.017, i % 3 ? color : "#fff5ce", angle);
    }
    c.restore();
  }

  function spellColor(e: Enemy) {
    return e.move === move.orb
      ? aqua
      : e.move === move.volley
        ? violet
        : orange;
  }
  function telegraph(e: Enemy, p: Pose, t: number, fraction: number) {
    const f = clamp(1 - (e.tell - fraction) / max(1, e.windup));
    const color = spellColor(e);
    const boss = e.kind === 6;
    const r = boss ? 0.168 : 0.119;
    const x = p.x,
      y = p.y - p.size - r * 1.52;
    c.save();
    if (
      e.shot < 0 &&
      (e.move === move.orb || e.move === move.volley || e.move === move.wave)
    ) {
      const r = 0.06 + 0.17 * f;
      const ox = x - p.size * 0.36,
        oy = p.y - p.size * 0.56;
      glow(ox, oy, r * 1.8, color);
      star(ox, oy, r, "white", t * 5);
      ring(ox, oy, r * 1.27, color, 0.018, -t * 5, PI * 1.5);
    }
    if (boss || e.move === move.slam) {
      const flash = clamp(f * 7);
      c.globalAlpha = flash * (0.54 + 0.09 * sin(t * 17));
      const width = min(1.56, x);
      ellipse(0, 0, width * 0.5, 0.07, red);
      ellipse(0, 0, width * f * 0.5, 0.032, "#fff0a0");
      c.globalAlpha = 1;
    }
    // Link the two warning rings on the opening beat of a chained attack.
    if (boss && e.chain) {
      const link = e.chain === 1 ? orange : e.chain === 2 ? aqua : jade;
      ring(x, y, r * 1.41, link, 0.03, -t * 3, PI * 0.79);
      ring(x, y, r * 1.41, link, 0.03, PI - t * 3, PI * 0.79);
      star(x - r * 1.47, y, 0.069, link);
      star(x + r * 1.47, y, 0.069, link);
    }
    // The shrinking perimeter shows exactly how long is left to counter.
    ellipse(x, y, r * 1.11, r * 1.11, "#35181e");
    ellipse(x, y, r * 0.82, r * 0.82, f > 0.78 ? "#ff3618" : "#bd2414");
    ring(x, y, r * 1.03, "#ffe095", r * 0.18, -PI / 2, (1 - f) * tau);
    c.fillStyle = "white";
    c.translate(x, y);
    c.scale(0.01, 0.01);
    c.font = "900 " + r * 151 + "px sans-serif";
    c.textAlign = "center";
    c.fillText("!", 0, r * 53.5);
    c.restore();
  }
  function projectile(
    e: Enemy,
    p: Pose,
    prev: Enemy | undefined,
    t: number,
    fraction: number,
    cinders: Sprite[],
  ) {
    const u =
      prev && prev.shot >= 0 ? mix(prev.shot, e.shot, fraction) : e.shot;
    const a = clamp(u / max(e.x, 1));
    const wave = e.move === move.wave;
    // Travel from the weapon's contact point, not the actor's center.
    const x = mix(0.09, p.x - p.size * (wave ? 0.615 : 0.41), a);
    const y = wave
      ? 0
      : mix(-0.47, p.y - p.size * 0.55, a) - 0.24 * sin(PI * a);
    const color = spellColor(e);
    c.save();
    c.translate(x, y);
    if (wave) {
      const rise = ease((1 - a) * 4);
      const size = 0.46 + 0.43 * rise + 0.056 * sin(t * 22);
      glow(0.19, -0.21, 0.51, orange);
      draw(cinders[1], 0, 0, size, 0.18);
      draw(cinders[4], 0.38, 0.05, size * 1.34);
      c.restore();
      return;
    } else {
      for (let i = 9; i > 0; i--) {
        const r = 0.18 - i * 0.017;
        ellipse(
          i * 0.075,
          0.038 * sin(i * 0.42 + 13 * t),
          r,
          r * 0.72,
          i > 2 ? color + "9c" : color,
        );
      }
    }
    glow(0, 0, 0.42, color);
    ring(0, 0, 0.17, "#401834", 0.034);
    ring(0, 0, 0.14, "#fffcdc", 0.025);
    star(0, 0, 0.19, "white", t * 4);
    c.restore();
  }
  return {
    draw,
    line,
    ring,
    ellipse,
    glow,
    star,
    defeat,
    burst,
    telegraph,
    projectile,
  };
}
