import { fx, move, type Enemy, type Effect } from "./sim.ts";

const { sin, cos, max, min, PI } = Math;
const tau = PI * 2;
export const clamp = (n: number) => min(1, max(0, n));
export const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// Measure to the leading tongue of flame so a close-range cast still has
// a visible approach. Remaining runs from one at release to zero at impact.
export function fireWaveEdge(caster: number, remaining: number) {
  return mix(0.078, max(1.81, caster - 0.84), remaining ** 0.76);
}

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
  gold,
  gold,
  gold,
  "#fa183e",
  "#44dcff",
  "#e7a0ff",
  "#44dcff",
  "#e7a0ff",
];

// Combat art uses a stage coordinate system with the hero's feet at the
// origin. One unit is the height of the standing swordsman on this device.
export type Pose = {
  depth?: number;
  sprite: number;
  frame: number;
  anchor: number;
  x: number;
  y: number;
  size: number;
  angle: number;
};
export type Mark = Effect & {
  keeper?: number;
  start: number;
  y: number;
  scroll: number;
  pose?: Pose;
  attack?: number;
  before?: Pose;
  held?: Enemy;
  flight?: number;
  cause?: number;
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
    foes: Sprite[][] | undefined,
    flashes: Sprite[][] | undefined,
    unit: number,
    soul: Sprite,
    cinders: Sprite[],
    skeletal = false,
  ) {
    const p = m.pose!;
    const boss = m.target === -6;
    if (t < m.start) {
      if (skeletal) return;
      // Carry the previous recoil forward while the sword travels through
      // the pack. A diving bat springs back up into the counterattack.
      const lead = m.before ?? p;
      const progress = clamp((t - m.tick) / (m.start - m.tick));
      c.save();
      c.translate(mix(lead.x, p.x, progress), mix(lead.y, p.y, progress));
      c.rotate(mix(lead.angle, p.angle, progress));
      draw(foes![p.sprite][p.frame], 0, 0, p.size, p.anchor);
      c.restore();
      return;
    }
    const age = (t - m.start) / (boss ? 0.945 : 0.81 + 0.052 * (m.id % 3));
    if (age >= 1) return;
    const f = clamp(age),
      impact = clamp((f - 0.047) * 4);
    const cause = m.cause ?? m.kind;
    const color = colors[cause] || gold;
    const { sprite } = p;
    const fallen = f > 0.052;
    const frame = fallen ? 2 : p.frame;
    const size = fallen
      ? [0.73, 0.77, 0.53, boss ? 1.18 : 0.94, boss ? 1.38 : 0.88, 1.13][sprite]
      : p.size;
    const anchor = fallen
      ? [0.5, 0.46, 0.5, 0.55, 0.47, 0.47][sprite]
      : p.anchor;

    // Pin the defeated body for a beat, then carry its momentum into a
    // knockback arc or collapse before the silhouette scatters into cinders.
    const swept = !boss && cause === fx.tide;
    const crumple = !boss && cause === fx.bolt;
    const skid = !boss && cause === fx.dash && p.y > -0.2;
    const shatter = clamp(
      (f - (boss ? 0.46 : swept ? 0.41 : 0.357)) * (boss ? 2.77 : 2.46),
    );
    const recoil = ease(impact);
    const spacing = clamp(m.order * 0.3) * (crumple ? 0.12 : 0.48);
    const x =
      max(p.x, m.x * unit) +
      spacing * recoil +
      size *
        recoil *
        (boss ? 0.04 : crumple ? 0.024 : skid ? 0.78 : swept ? 0.64 : 0.35);
    const lift = skid
      ? 0.064
      : crumple
        ? 0
        : swept
          ? 0.94
          : sprite === 2
            ? 0.38
            : 0.23;
    const ground = crumple ? 1 - impact ** 2 : boss ? 1 - recoil : 1;
    const squash = crumple ? 1 - recoil * 0.42 : 1;
    const y =
      p.y * ground -
      size * lift * sin(impact * PI * (swept ? 0.73 : 1)) -
      size * squash * 0.5;
    if (skid && f < 0.37 && !reduced) {
      c.save();
      c.globalAlpha = 1 - f / 0.37;
      draw(cinders[4], x - size * 0.43, 0.14, 0.64);
      for (let i = 1; i < 6; i++)
        ellipse(
          x - i * 0.132 * recoil,
          -0.026 * i * recoil,
          0.079,
          0.017,
          gold,
        );
      c.restore();
    }
    if (shatter < 1) {
      c.save();
      c.translate(x, y);
      c.scale(size, size * squash);
      const fall = boss
        ? -0.04
        : skid
          ? -0.18
          : crumple
            ? 0.09
            : swept
              ? 1.39
              : 0.21 + (m.id % 4) * 0.097;
      if (!reduced) c.rotate(mix(p.angle, fall, swept ? impact : recoil));
      const a = 1 - shatter;
      c.globalAlpha = a;
      if (skeletal) {
        c.globalAlpha = sin(shatter * PI);
        if (shatter && !reduced)
          draw(cinders[4], 0.09, 0.47, 1 + shatter * 0.92);
      } else if (!shatter || reduced) {
        draw(foes![sprite][frame], 0, 0.5, 1, anchor);
        c.globalAlpha = a * (0.045 + 0.87 * clamp(1 - f * 13));
        draw(flashes![sprite][frame], 0, 0.5, 1, anchor);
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
          draw(foes![sprite][frame], 0, 0.5, 1, anchor);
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
    const color =
      k === fx.hit && !m.damage ? jade : colors[m.cause ?? k] || gold;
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
    if (e.move === move.orb || e.move === move.rain || e.move === move.wall)
      return aqua;
    if (e.move === move.barrage) return jade;
    return e.move === move.volley ? violet : orange;
  }
  function telegraph(
    e: Enemy,
    p: Pose,
    t: number,
    fraction: number,
    primary: boolean,
  ) {
    const left = e.tell - fraction;
    const f = clamp(1 - left / max(1, e.windup));
    const color = spellColor(e);
    const boss = e.kind === 6;
    const rain = e.move === move.rain;
    const feint = e.move === move.feint && left > 15;
    const wave = e.move === move.wave;
    const shot =
      wave ||
      rain ||
      e.move === move.orb ||
      e.move === move.volley ||
      e.move === move.barrage;
    c.save();
    if (shot && e.shot < 0) {
      const charge = clamp(f * 2);
      const radius = (e.leader ? 0.12 : 0.2) * charge + 0.034;
      const x =
        p.x - (rain ? 0 : wave ? 0.24 : p.frame === 1 ? 0.52 : 0.29) * p.size;
      const y = p.y - p.size * (rain ? 0.86 : wave ? 0.72 : 0.57);
      glow(x, y, radius * 1.85, color);
      star(x, y, radius, "#fffdf0", t * 4);
      if (!reduced) {
        for (let j = 0; j < 8; j++) {
          const a = (j * 0.37 + t * 1.45) % 1;
          const r = radius * (1 + 2.85 * a),
            angle = t * 3 + j * 2.4;
          ellipse(
            x + r * cos(angle),
            y + r * sin(angle),
            0.045,
            0.016,
            j % 2 ? color : "#fff5bf",
            angle,
          );
        }
      }
    }
    if (rain && e.shot < 0) {
      const charge = ease(f * 2);
      const y = -2.11;
      c.globalAlpha = charge;
      for (let i = -1; i <= 1; i++) {
        const x = i * 0.41;
        glow(x, y - i * i * 0.09, 0.25, aqua);
        star(x, y - i * i * 0.09, 0.12, "#fff", PI / 2);
        ellipse(x, y + 0.23, 0.012, 0.21, "#b3fdffa3");
      }
    }
    if (!primary) {
      c.restore();
      return;
    }
    if (boss || e.leader || e.move === move.slam) {
      c.globalAlpha = clamp(f * 6) * (0.67 + 0.093 * sin(t * 17));
      const width = feint ? 0.42 : 0.73;
      ellipse(0, 0, width, 0.066, feint ? violet : red);
      ellipse(0, 0, width * f, 0.031, "#fff0a0");
      c.globalAlpha = 1;
    }
    const r = boss ? 0.165 : e.leader ? 0.151 : 0.121;
    const x = p.x,
      y = p.y - p.size - r * (e.chain ? 1.83 : 1.43) - (boss ? 0.28 : 0);
    if (boss && e.chain) {
      const link = e.chain === 1 ? orange : e.chain === 2 ? aqua : jade;
      ring(x, y, r * 1.41, link, 0.03, -t * 3, PI * 0.79);
      ring(x, y, r * 1.41, link, 0.03, PI - t * 3, PI * 0.79);
      star(x - r * 1.47, y, 0.069, link);
      star(x + r * 1.47, y, 0.069, link);
    }
    if (e.leader) {
      for (const side of [-1, 1]) {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(x + side * r * 0.8, y);
        c.lineTo(x + side * r * 2.05, y - r * 0.78);
        c.lineTo(x + side * r * 1.45, y + r * 0.16);
        c.lineTo(x + side * r * 0.74, y + r * 0.49);
        c.fill();
      }
    }
    ellipse(x, y, r * 1.13, r * 1.13, "#35181e");
    ellipse(
      x,
      y,
      r * 0.82,
      r * 0.82,
      feint ? "#7a389d" : f > 0.78 ? "#ff3618" : "#bd2414",
    );
    ring(x, y, r * 1.03, "#ffe095", r * 0.17, -PI / 2, (1 - f) * tau);
    c.fillStyle = "white";
    c.translate(x, y);
    c.scale(0.01, 0.01);
    c.font = "900 " + r * 151 + "px sans-serif";
    c.textAlign = "center";
    c.fillText(feint ? "?" : "!", 0, r * 53.5);
    c.restore();
  }

  function projectile(
    e: Enemy,
    p: Pose,
    t: number,
    fraction: number,
    cinders: Sprite[],
  ) {
    // The windup clock already includes this tick's movement. Interpolate
    // toward the next position so the leading edge arrives on the hit tick.
    const rain = e.move === move.rain,
      wave = e.move === move.wave,
      barrage = e.move === move.barrage;
    const frames = rain || wave ? 21 : e.move === move.volley ? 16 : 22;
    const a = clamp((e.tell - fraction) / frames);
    const color = spellColor(e);
    c.save();
    if (rain) {
      for (let i = -1; i <= 1; i++) {
        const x = i * (0.1 + 0.31 * a);
        const y = mix(-0.49, -2.11 - i * i * 0.09, 1 - (1 - a) ** 2);
        const size = i ? 0.32 : 0.5;
        glow(x, y, size * 0.88, aqua);
        draw(cinders[5], x, y + 0.043, size);
        star(x, y, size * 0.22, "#fff8da", PI / 2);
      }
      c.restore();
      return;
    }
    if (wave) {
      const x = fireWaveEdge(p.x, a);
      const rise = ease((1 - a) * 4);
      const size = 0.41 + 0.47 * rise + 0.044 * sin(t * 22);
      glow(x + 0.31, -0.21, 0.5, orange);
      draw(cinders[1], x, 0, size, 0);
      draw(cinders[4], x + 0.49, 0.05, size * 1.19);
      c.restore();
      return;
    }
    const x = mix(0.09, max(0.85, p.x - p.size * 0.5), a ** 0.82);
    const height = barrage ? 0.19 + 0.11 * e.slot : 0.24;
    const y = mix(-0.5, p.y - p.size * 0.55, a) - height * sin(PI * a);
    c.translate(x, y);
    if (barrage) c.scale(0.71, 0.71);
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
