import {
  Flight,
  bossNames,
  targetable,
  towable,
  obstacle,
  clamp,
  type Ship,
} from "./sim.ts";
import { cast } from "./story.ts";
import type { View } from "./view.ts";

const aqua = "#7ffaff",
  green = "#79ffb0",
  red = "#ff7056",
  amber = "#ffcd69",
  white = "#f6fbff",
  dark = "#03111edf";
const TAU = Math.PI * 2;
export function choose(
  f: Flight,
  v: View,
  x: number,
  y: number,
  tow: boolean,
  assist: number,
  auto: boolean,
) {
  let target: Ship | undefined,
    score = Infinity;
  for (const s of f.actors) {
    if (!targetable(s) || s.armor === 3) continue;
    const salvage = towable(s);
    if (
      (tow && !salvage) ||
      (!tow && auto && salvage) ||
      (s.type === "ammo" && f.fuel)
    )
      continue;
    const p = v.project(s),
      d = Math.hypot(x - p.x, y - p.y),
      r = v.radius(s, s.r);
    const weight = d / (r + assist * Math.min(45, Math.max(22, v.h * 0.042)));
    if (!auto && !tow && weight > 1.08) continue;
    let n = weight;
    if (auto || tow) {
      n -=
        s.type === "torpedo"
          ? 20
          : s.type === "bomber"
            ? 10
            : s.type === "pod"
              ? 7
              : s.type === "duel"
                ? 8
                : s.type === "mirror"
                  ? -8
                  : 0;
      if (tow && f.towID === s.id) n -= 100;
      if (!tow && s.armor === 2) n += f.fuel ? -100 : 90;
    }
    if (n < score) {
      target = s;
      score = n;
    }
  }
  return target;
}
export function guide(f: Flight, mobile: boolean) {
  const actors = f.actors,
    first = f.c === 0 && f.save.leg === 0;
  if (f.leg.mode === "race")
    return mobile
      ? "Hold BOOST  /  fly through blue gates"
      : "SHIFT   Boost   /   blue gates refill energy";
  if (first && f.t < 10)
    return mobile
      ? "Drag left side to fly  /  aim for blue rings"
      : "W A S D   Fly   /   line up with blue rings";
  if (first && f.t < 18)
    return mobile
      ? "Hold BOOST for speed"
      : "Hold SHIFT   Boost through debris";
  const pod = actors.find((s) => s.type === "pod");
  if (pod && !f.inRange(pod)) return "Fly closer to the green capsule";
  if (pod)
    return mobile
      ? "Hold TOW to save the green capsule"
      : "Hold E   Rescue green capsule";
  if (actors.some((s) => s.armor === 1))
    return mobile
      ? "Hold TOW to strip gold plates"
      : "Hold E   Strip gold armor";
  if (actors.some((s) => s.type === "box"))
    return mobile
      ? "Hold TOW to secure cargo"
      : "Hold E   Retrieve orange cargo";
  if (f.needsFuel)
    return f.fuel
      ? mobile
        ? "Tap SALVO to sling fuel"
        : "Right click   Sling fuel at a red gun"
      : mobile
        ? "Hold TOW for blue fuel"
        : "Hold E   Tow a blue fuel cell";
  if (actors.some((s) => s.lit < 0) && f.pingCD <= 0)
    return mobile ? "PING to reveal ghosts" : "Q   Sonar reveals cloaked ships";
  if (actors.some((s) => s.type === "spin" || s.type === "wall"))
    return mobile
      ? "ROLL to pass through beams"
      : "SPACE   Roll through beams just before impact";
  if (f.save.charge >= 100 && f.visibleEnemies.length && f.t % 14 < 8)
    return mobile
      ? "ECHO   Call wingmates + restore shield"
      : "X   Call echo wingmates + restore shield";
  if (f.c === 0 && f.save.leg === 1 && f.t > 7 && f.t < 15)
    return mobile
      ? "ROLL to reflect shots"
      : "SPACE   Roll to reflect red shots";
  if (f.c === 0 && f.save.leg === 1 && f.t > 18 && f.t < 32)
    return mobile
      ? "Tap SALVO to launch missiles"
      : "Hold RMB   Sweep targets, release to launch";
  if (f.c === 0 && f.save.leg < 2)
    return mobile
      ? "Aim from the right  /  hold FIRE for auto-aim"
      : "Mouse   Aim   /   hold left click to fire";
  if (f.leg.mode === "escort" && actors.some((s) => s.type === "torpedo"))
    return "Intercept red torpedoes";
  if (f.boss === "duel") return "Fire at the diamond marked 208";
  if (f.leg.mode === "tow" && f.progress === 1)
    return "Destroy remaining patrols";
  return "";
}
export class HUD {
  ctx: CanvasRenderingContext2D;
  scale = 1;
  w = 1;
  h = 1;
  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.resize();
  }
  resize() {
    const ratio = Math.min(2, devicePixelRatio);
    this.w = innerWidth;
    this.h = innerHeight;
    const c = this.ctx.canvas;
    c.width = this.w * ratio;
    c.height = this.h * ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.scale = clamp(Math.min(this.w / 1150, this.h / 720), 0.82, 1.42);
  }
  label(
    s: string,
    x: number,
    y: number,
    size = 14,
    color = white,
    align: CanvasTextAlign = "left",
    weight = 600,
    max = 2000,
  ) {
    const c = this.ctx;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.font =
      weight + " " + Math.round(this.scale * size) + "px Barlow, sans-serif";
    c.shadowColor = "#001021";
    c.shadowBlur = 4;
    c.strokeStyle = "#02091189";
    c.lineWidth = 2;
    c.strokeText(s, x, y, max);
    c.fillText(s, x, y, max);
    c.shadowBlur = 0;
  }
  rect(x: number, y: number, w: number, h: number, color = dark) {
    const c = this.ctx;
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  bar(x: number, y: number, w: number, h: number, p: number, color = white) {
    this.rect(x - 1, y - 1, w + 2, h + 2, "#03131eda");
    this.rect(x, y, w, h, "#bce5ff30");
    this.rect(x, y, w * clamp(p, 0, 1), h, color);
  }
  path(pts: number[][], color: string, width = 1.5) {
    const c = this.ctx;
    c.beginPath();
    for (const [x, y] of pts) c.lineTo(x, y);
    c.strokeStyle = "#00111daa";
    c.lineWidth = width + 2;
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  circle(x: number, y: number, r: number, col: string, width = 2, pct = 1) {
    const c = this.ctx;
    c.beginPath();
    c.arc(x, y, r, -Math.PI / 2, TAU * clamp(pct, 0, 1) - Math.PI / 2);
    c.strokeStyle = "#00111d90";
    c.lineWidth = width + 2;
    c.stroke();
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  }
  actor(f: Flight, v: View, s: Ship, focus: boolean) {
    if (s.z < 1) return;
    const { x, y } = v.project(s),
      sz = this.scale;
    if (s.type === "gate" || (s.type === "pod" && !f.inRange(s))) {
      const d = Math.hypot(s.x - f.x, s.y - f.y),
        p = v.project(f);
      if (d >= 8 && s.z > 5) {
        const a = Math.atan2(f.y - s.y, s.x - f.x);
        const u = Math.cos(a),
          b = Math.sin(a),
          xx = p.x + u * 57 * sz,
          yy = p.y + b * 57 * sz;
        this.path(
          [
            [xx - u * 9 - b * 7, yy - b * 9 + u * 7],
            [xx, yy],
            [xx - u * 9 + b * 7, yy - b * 9 - u * 7],
          ],
          aqua,
          3,
        );
      } else if (d < 8) this.circle(x, y, 5, aqua, 2);
      if (s.type === "gate") return;
    }
    if (obstacle(s)) return;
    const tow = towable(s),
      locked = f.locks.includes(s),
      stealth = s.lit < 0;
    const color = stealth
      ? "#e6baff"
      : s.type === "pod"
        ? green
        : s.type === "ammo"
          ? aqua
          : tow || locked
            ? amber
            : s.armor === 3
              ? "#73c3ec"
              : s.hit > 0
                ? white
                : red;
    const r = clamp(v.radius(s, s.r) + 5, 10 * sz, 90 * sz);
    if (stealth) {
      this.path(
        [
          [x - 9, y],
          [x - 4, y - 4],
          [x, y + 3],
          [x + 5, y - 3],
          [x + 9, y],
        ],
        color,
        1.25,
      );
      return;
    }
    if (s.type === "mines" && !focus) {
      this.circle(x, y, r, color, 1);
      return;
    }
    if (tow || s.armor === 2 || s.type === "duel" || locked) {
      this.path(
        [
          [x - r, y],
          [x, y - r],
          [x + r, y],
          [x, y + r],
          [x - r, y],
        ],
        color,
        focus ? 2.6 : 1.7,
      );
    } else {
      for (const u of [-1, 1])
        for (const b of [-1, 1]) {
          const k = Math.min(9, r * 0.47);
          this.path(
            [
              [x + u * (r - k), y + b * r],
              [x + u * r, y + b * r],
              [x + u * r, y + b * (r - k)],
            ],
            color,
            focus ? 2.7 : 1.45,
          );
        }
    }
    if (s.tow > 0) this.circle(x, y, r + 4, amber, 3, s.tow / 1.12);
    if (!tow && !s.armor && (s.hp < s.max || focus))
      this.bar(x - r, y + r + 5, r * 2, 3, s.hp / s.max, color);
    const title =
      s.armor === 1
        ? "STRIP"
        : s.armor === 2
          ? "FUEL"
          : s.armor === 3
            ? "SHIELDED"
            : (
                {
                  pod: "RESCUE",
                  ammo: "CELL",
                  box: "CARGO",
                  torpedo: "TORPEDO",
                  bomber: "BOMBER",
                  duel: "208",
                } as Partial<Record<string, string>>
              )[s.type];
    if (title)
      this.label(
        s.type === "pod" ? title + "  " + Math.ceil(18 - s.age) + "s" : title,
        x,
        y - r - 12,
        12,
        color,
        "center",
        800,
      );
    if (locked) this.label("◆", x, y, 16, amber, "center");
  }
  draw(
    f: Flight,
    v: View,
    mouse: { x: number; y: number },
    target: Ship | undefined,
    mobile: boolean,
  ) {
    const { w, h, ctx: c, scale: s } = this,
      m = 22 * s,
      half = w * 0.5,
      small = w < 760 || h < 525;
    c.clearRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#010610c9");
    g.addColorStop(0.21, "#01061000");
    g.addColorStop(0.73, "#01061000");
    g.addColorStop(1, "#010610d9");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (const e of f.actors) this.actor(f, v, e, target === e);
    const p = v.project(f);
    let danger = 2;
    for (const b of f.shots) {
      const t = -b.z / b.vz;
      if (Math.hypot(b.x + t * b.vx - f.x, b.y + t * b.vy - f.y) < 4.2)
        danger = Math.min(danger, t);
    }
    for (const b of f.actors) {
      if (
        (b.type === "wall" && Math.abs(f.y - b.y) < 4.7) ||
        (b.type === "spin" &&
          Math.abs(Math.cos(b.phase) * f.y - Math.sin(b.phase) * f.x) < 3.7)
      )
        if (b.z > 0) danger = Math.min(danger, b.z / f.speed);
    }
    if (danger < 1.2 && f.roll <= 0) {
      this.circle(p.x, p.y, (25 + danger * 42) * s, red, 2.5);
      this.label(
        f.rollCD <= 0 ? "ROLL" : "EVADE",
        p.x,
        p.y - 38 * s,
        14,
        white,
        "center",
        800,
      );
    }
    if (f.vent > 0)
      this.label("COOLING", p.x, p.y + 35 * s, 13, amber, "center", 800);
    const guideText = f.toastTime > 0 ? f.toast : guide(f, mobile);
    const low = mobile && h < 540;
    const lineBottom = low ? h - 22 : mobile ? h - 119 : h - 28 * s;
    if (guideText) {
      c.font = "600 " + Math.round(16 * s) + "px Barlow";
      const width = Math.min(
        c.measureText(guideText).width + 34 * s,
        small ? w * 0.83 : w * 0.53,
      );
      const y = mobile
        ? (f.boss || f.leg.mode === "race" || f.leg.mode === "escort"
            ? 143
            : 101) * s
        : h - 105 * s;
      this.rect(half - width * 0.5, y - 15 * s, width, 30 * s);
      this.label(
        guideText,
        half,
        y,
        16,
        f.toastTime > 0 ? green : amber,
        "center",
        600,
        width - 12,
      );
    }
    const span = small ? Math.min(w * 0.4, 210) : Math.min(w * 0.29, 398 * s);
    this.label(
      "0" + (f.c + 1) + "    /    " + f.leg.name.toUpperCase(),
      m,
      m + 3,
      14,
      aqua,
      "left",
      700,
      span,
    );
    this.label(
      f.order,
      m,
      m + 25 * s,
      18,
      white,
      "left",
      600,
      small ? w - 2 * m - 80 : span * 1.35,
    );
    if (f.leg.seconds) this.bar(m, m + 42 * s, span, 3, f.progress, aqua);
    if (f.leg.mode === "escort") {
      this.label("CONVOY    " + f.ark + "%", m, m + 60 * s, 13, amber);
      this.bar(m, m + 72 * s, span, 5, f.ark / 100, amber);
    }
    if (f.leg.mode === "race") {
      this.label(
        Math.ceil(f.goal) +
          " m   /   " +
          Math.ceil(f.timeLeft) +
          " s" +
          (f.requiredGates
            ? "   /   GATES " + f.raceGates + " of " + f.requiredGates
            : ""),
        m,
        m + 62 * s,
        f.requiredGates ? 16 : 19,
        amber,
        "left",
        700,
        small ? w - 2 * m : span * 1.42,
      );
    }
    if (f.boss) {
      const a = f.actors.filter((s) => s.boss && s.type !== "mirror");
      const sum = a.reduce((n, e) => n + e.hp, 0),
        bw = small ? span : 260 * s,
        bx = small ? w - m - bw : half - bw / 2,
        by = small ? m + 58 * s : m;
      this.label(
        bossNames[f.boss]!.toUpperCase(),
        bx + bw / 2,
        by,
        14,
        white,
        "center",
        700,
      );
      this.bar(bx, by + 15 * s, bw, 5, sum / f.bossHP, red);
    }
    const bw = Math.min(w * 0.211, 206 * s),
      by = mobile ? h - 119 - 18 * s : h - m;
    this.bar(m, by - 15 * s, bw, 4, f.shield / 50, aqua);
    this.bar(
      m,
      by - 6 * s,
      bw,
      6,
      f.hull / f.maxHull,
      f.hull < 35 ? red : white,
    );
    this.label(
      "HULL  " + Math.ceil(f.hull) + "     SHIELD  " + Math.ceil(f.shield),
      m,
      by - 31 * s,
      13,
      white,
      "left",
      700,
      bw,
    );
    this.bar(m, by + 6 * s, bw, 3, f.energy / 100, amber);
    if (!small && !mobile)
      this.label(
        (f.boost ? "BOOST   " : "CRUISE   ") + Math.round(f.speed) + " M/S",
        m,
        by - 54 * s,
        13,
        amber,
      );
    const echo = f.echo > 0,
      ready = f.save.charge >= 100;
    const rx = w - m - bw;
    const meter = echo ? f.echo / 8 : f.save.charge / 100;
    if (!mobile) {
      this.label(
        (ready ? "[ X ]  " : "") +
          "ECHO  " +
          (echo ? Math.ceil(f.echo) + " s" : f.save.charge + "%"),
        w - m,
        by - 90 * s,
        14,
        ready || echo ? green : white,
        "right",
        700,
      );
      this.bar(rx, by - 76 * s, bw, 3, meter, green);
    }
    this.bar(rx, by - 6 * s, bw, 6, f.heat / 100, f.heat > 75 ? red : amber);
    this.label(
      f.fuel
        ? "FUEL READY"
        : f.missileCD > 0
          ? "SALVO   " + f.missileCD.toFixed(1) + " s"
          : "SALVO    × " + f.tubes,
      rx,
      by - 31 * s,
      14,
      f.missileCD > 0 ? amber : aqua,
      "left",
      700,
      bw * 0.66,
    );
    this.label("HEAT", w - m, by - 31 * s, 13, white, "right", 700, bw * 0.3);
    this.bar(rx, by - 15 * s, bw, 4, 1 - f.missileCD / f.reload, aqua);
    this.label(
      "ROLL " +
        (f.rollCD > 0 ? f.rollCD.toFixed(1) : "✓") +
        "    PING " +
        (f.pingCD > 0 ? f.pingCD.toFixed(1) : "✓"),
      w - m,
      by - 54 * s,
      13,
      white,
      "right",
      700,
      bw,
    );
    if (f.line && f.lineTime > 0) {
      const [who, txt] = f.line;
      const cw = Math.min(w * 0.47, 570 * s);
      c.font = "500 " + Math.round(16 * s) + "px Barlow";
      const lines = [""];
      for (const word of txt.split(" ")) {
        const l = lines.length - 1;
        if (c.measureText(lines[l] + word).width > cw) lines.push(word + " ");
        else lines[l] += word + " ";
      }
      const y = lineBottom - (lines.length - 1) * 19 * s;
      this.rect(
        half - cw * 0.5 - 6,
        y - 33 * s,
        cw + 12,
        44 * s + (lines.length - 1) * 19 * s,
        "#02102168",
      );
      this.label(
        cast[who][0].toUpperCase(),
        half,
        y - 21 * s,
        13,
        aqua,
        "center",
        700,
      );
      lines.forEach((line, j) =>
        this.label(line, half, y + j * 19 * s, 16, white, "center", 500, cw),
      );
    }
    if (!mobile) {
      const { x, y } = mouse,
        col = target ? (towable(target) ? amber : red) : white;
      this.circle(x, y, 13, col, 1.5);
      for (const u of [-1, 1]) {
        this.path(
          [
            [x + u * 9, y],
            [x + u * 20, y],
          ],
          col,
        );
        this.path(
          [
            [x, y + u * 9],
            [x, y + u * 20],
          ],
          col,
        );
      }
      this.rect(x - 1, y - 1, 3, 3, col);
    }
  }
}
