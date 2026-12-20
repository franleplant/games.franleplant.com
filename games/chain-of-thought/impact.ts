import { clamp, type Effect, type Fight } from "./combat.ts";
import { primaryCue } from "./rhythm.ts";
import { large } from "./accessibility.ts";
import type { View } from "./view.ts";

type Context = CanvasRenderingContext2D;
type Call =
  | "PARRY"
  | "PARRIED"
  | "FINISHER"
  | "DASH"
  | "MOVE"
  | "CROSSCUT"
  | "FLANK"
  | "HOLD"
  | "RELEASE"
  | "RISE"
  | "THRUST"
  | "RIPOSTE"
  | "PLUNGE"
  | "METEOR"
  | "WAIT"
  | "TAP";
const mint = "#85ffdc";
const gold = "#ffda64";
const scarlet = "#ff4932";

// Broken dry edges on a short ink wash. The center stays solid behind type.
function brush(c: Context, span: number, height: number, fill: string) {
  c.fillStyle = fill;
  const stroke = (x: number, y: number, w: number, h: number) => {
    c.beginPath();
    c.moveTo(x - w, y + h * 0.47);
    c.quadraticCurveTo(x - w * 0.29, y - h * 1.18, x + w, y - h * 0.41);
    c.quadraticCurveTo(x + w * 0.74, y - h * 0.27, x + w * 0.53, y + h * 0.34);
    c.quadraticCurveTo(x, y + h * 0.52, x - w, y + h * 0.47);
    c.fill();
  };
  stroke(0, 0, span, height);
  for (let i = 0; i < 11; i++)
    stroke(
      Math.cos(i * 135) * span * 0.28,
      Math.sin(i * 91) * height * 0.51,
      span * (0.63 + 0.39 * Math.abs(Math.cos(i))),
      height * (0.024 + 0.099 * Math.abs(Math.sin(i))),
    );
}

// Pin calls below the HUD. Keep the wide-screen dash cue out of the
// airborne fighter's path across the center of the screen.
function callout(v: View, text: Call, age: number, still: boolean, boss: boolean, f?: Fight) {
  const { width: w, height: h, ctx: c } = v;
  const sky = f?.dash?.sky;
  const charging = text === "HOLD" || text === "RELEASE" || text === "WAIT" || text === "TAP";
  const follow = text === "THRUST" || text === "RISE" || (text === "RIPOSTE" && !!f);
  const escape = text === "DASH" || text === "MOVE";
  const prompt = text === "PARRY" || escape || charging || text === "FLANK" || follow;
  const base = clamp(Math.min(w * 0.069, h * 0.045), 17, 42);
  const size = (large ? Math.min(base * 1.26, w * 0.094) : base) * (prompt ? 1 : 0.77);
  // Keep the release cue in one place as the airborne camera tracks the hip.
  const bottom = sky || (boss && v.screen(v.hero.group.position, 1).z < h * 0.62);
  const y =
    w <= h && bottom
      ? Math.max(h * 0.685, Math.min(h * 0.734, h - 176))
      : w > h
        ? Math.max(large ? 72 : 64, h * 0.173)
        : Math.min(h * 0.305, Math.max(large ? 160 : 149, h * 0.226));
  const hot = escape || text === "FINISHER";
  const cross = text === "CROSSCUT" || text === "RIPOSTE" || text === "FLANK" || charging;
  const ink =
    sky || text === "METEOR" || text === "PLUNGE" || text === "RISE"
      ? "#b4daff"
      : cross
        ? mint
        : hot
          ? scarlet
          : gold;
  c.save();
  const flank = (boss || escape) && w > h;
  c.translate(w * (flank ? 0.218 : 0.5), flank ? Math.max(83, h * 0.227) : y);
  c.rotate(-0.055);
  if (!prompt) {
    c.globalAlpha = clamp((0.38 - age) * 7, 0, 1);
    const scale = still ? 1 : 1 + 0.18 * Math.exp(-age * 18);
    c.scale(scale, scale);
  }
  c.font = "italic 900 " + size + "px Barlow,sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const label = text === "FLANK" && f?.backcut.side(f) ? "BACKCUT" : text;
  const span = charging ? size * 3 : c.measureText(label).width * 0.5 + size * 0.87;
  if (prompt) brush(c, span * 1.08, size * 1.65, "#211117de");
  const lit = prompt && text !== "HOLD" && text !== "WAIT";
  brush(c, span, size * 1.56, lit ? (hot ? "#dc1935" : ink) : "#110c10f5");
  c.save();
  c.translate(0, size * 0.61);
  if (charging && f) {
    // Two approaching blades predict the leading edge of the release
    // window. During the window their bright tails recede toward the point.
    const ready = sky?.ready ?? f.drawReady;
    const fill = sky
      ? sky.cue
      : f.drawReady
        ? 1 - clamp((f.drawTime - f.drawStart) / (f.drawEnd - f.drawStart), 0, 1)
        : clamp(f.drawTime / f.drawStart, 0, 1);
    c.scale(size, size);
    c.strokeStyle = "#101420";
    c.lineWidth = 0.055;
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      const tip = ready ? -0.24 : 3.02 - 3.02 * fill;
      const end = ready ? 0.27 + 3.2 * fill : tip + 1.93;
      c.fillStyle = ready ? "#faffed" : ink;
      c.beginPath();
      c.moveTo(tip, -0.04);
      c.quadraticCurveTo(tip + 0.32, 0.17, end, 0.15);
      c.lineTo(end, 0.34);
      c.quadraticCurveTo(tip + 0.19, 0.31, tip, -0.04);
      c.stroke();
      c.fill();
      c.fillStyle = "#183735";
      c.strokeStyle = ready ? "#fffcdb" : ink;
      c.lineWidth = 0.055;
      c.fillRect(end, 0.17, 0.59, 0.15);
      c.strokeRect(end, 0.17, 0.59, 0.15);
      c.beginPath();
      c.ellipse(end, 0.245, 0.09, 0.24, 0, 0, Math.PI * 2);
      c.stroke();
      c.fill();
      c.restore();
    }
  } else brush(c, span * 0.81, size * 0.1, prompt ? "#fff3c6" : ink);
  c.restore();
  c.fillStyle = lit ? (hot ? "#fff5df" : "#1f1316") : cross ? ink : hot ? "#ffebd6" : "#ffe483";
  c.fillText(label, 0, -size * 0.05);
  c.restore();
}

// Allow the real sword crossing to show through the center. Flecks stretch
// out along the cutting plane and separate into two short fans as they cool.
type Cut = { event: Effect; age: number; contact?: { x: number; y: number; z: number } };
function spray(v: View, { event: e, age, contact }: Cut) {
  const { width: w, height: h, ctx: c } = v;
  const goldHit = e.kind === "parry" || e.kind === "clash";
  const t = age / (e.kind === "clash" ? 0.163 : 0.25);
  if (t >= 1) return;
  const p = v.screen(contact ?? e, contact?.y ?? (goldHit ? 1.5 : 1.23));
  const reach = Math.min(w * 0.47, h * 0.37);
  const base = clamp(Math.abs(v.pixels(e)), 21, reach * 0.53);
  c.save();
  c.translate(p.x, p.z);
  const cross = e.kind === "finisher" && e.size >= 3;
  c.rotate(goldHit ? 0.39 : -0.42);
  for (let i = 0; i < 2; i++) {
    c.rotate(Math.PI);
    if (cross) {
      c.save();
      c.rotate(0.95);
      c.globalAlpha = (1 - t) ** 2;
      c.fillStyle = "#94ffed";
      c.beginPath();
      c.moveTo(base * 0.23, -1);
      c.lineTo(reach * (0.66 + t), 0);
      c.lineTo(base * 0.73, 4);
      c.fill();
      c.restore();
    }
    for (let j = 0; j < 12; j++) {
      const k = i * 17 + j;
      const speed = 0.38 + 0.54 * Math.abs(Math.cos(k * 113));
      const heading = j ? Math.sin(k * 13) * (1.14 - 0.83 * speed) : 0;
      const r = (0.37 + j * 0.035) * base + t * (2 - t) * reach * speed;
      const length = reach * (j ? 0.24 * speed ** 2 : 0.73) * (1 - t);
      const d = heading * r;
      c.globalAlpha = (1 - t) * (j ? 0.96 : 0.65);
      c.fillStyle = j % 3 ? (goldHit ? gold : cross ? mint : scarlet) : "#fff4cc";
      c.beginPath();
      c.moveTo(r, d);
      c.lineTo(r + length, d + heading * length);
      c.lineTo(r + length * 0.2, d + heading * length * 0.2 + (j ? 1.7 : 3.5));
      c.fill();
    }
  }
  c.restore();
}

export class Ink {
  cuts: Cut[] = [];
  block = 0;
  punch = 0;
  reset() {
    this.cuts = [];
    this.block = this.punch = 0;
  }
  hit(e: Effect) {
    if (e.kind === "guard" || e.kind === "parry" || e.kind === "clash")
      this.block = e.kind === "parry" ? 0.32 : 0.215;
    if (
      e.kind === "parry" ||
      e.kind === "finisher" ||
      e.kind === "shatter" ||
      e.kind === "clash"
    ) {
      if (e.kind !== "shatter" || this.cuts.at(-1)?.age !== 0)
        this.cuts.push({ event: e, age: 0 });
      if (e.kind !== "clash") this.punch = 0.36;
    }
  }
  tick(dt: number) {
    this.punch = Math.max(0, this.punch - dt);
    this.block = Math.max(0, this.block - dt);
    for (const s of this.cuts) s.age += dt;
    this.cuts = this.cuts.filter((s) => s.age < 0.54);
  }
  draw(v: View, f: Fight, still: boolean) {
    const c = v.ctx;
    const action = primaryCue(f);
    if (!still) {
      const fresh = this.cuts.at(-1);
      if (fresh && (!action || fresh.age < 0.085)) spray(v, fresh);
    }
    const final = this.cuts.findLast(
      ({ event }) => event.kind === "parry" || event.kind === "finisher",
    );
    const boss = !!(f.boss || f.storm);
    // A fresh input always outranks the previous success.
    const sky = f.dash?.sky;
    if (sky && !sky.diving) {
      const cue = sky.held
        ? sky.ready
          ? "RELEASE"
          : "HOLD"
        : sky.ready
          ? "TAP"
          : sky.slice
            ? "WAIT"
            : "RISE";
      callout(v, cue, 0, still, true, f);
    } else if (action && action !== "REVERSE") {
      callout(v, action, 0, still, boss, f);
    } else if (
      final &&
      !action &&
      !f.focus &&
      !f.dash &&
      !f.warning &&
      !f.buffered &&
      !f.crossTarget
    )
      callout(
        v,
        final.event.kind === "parry"
          ? "PARRIED"
          : final.event.riposte
            ? "RIPOSTE"
          : final.event.size >= 5
            ? "METEOR"
            : final.event.size >= 4
              ? "PLUNGE"
              : final.event.size >= 3
                ? "CROSSCUT"
                : "FINISHER",
        final.age,
        still,
        boss,
      );
    if (f.combo > 0 && f.combo < 3 && !f.dash) {
      const p = v.screen(f.hero, 0.02);
      const scale = clamp(Math.abs(v.pixels(f.hero)) / 64, 1, 1.42);
      c.save();
      c.translate(clamp(p.x, 36, v.width - 36), p.z + Math.abs(v.pixels(f.hero)) * 0.72);
      c.transform(scale, 0, -0.4 * scale, scale, 0, 0);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = i < f.combo ? "#ffdb66" : "#140e12d4";
        c.strokeStyle = i < f.combo ? "#9e4411" : "#ffedd3bf";
        c.fillRect((i - 1) * 15 - 6, 0, 12, 5);
        c.strokeRect((i - 1) * 15 - 6, 0, 12, 5);
        if (i < f.combo) {
          c.fillStyle = "#fff1ba";
          c.fillRect((i - 1) * 15 - 6, 0, 12, 1.35);
        }
      }
      c.restore();
    }
  }
}
