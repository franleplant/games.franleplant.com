import { clamp, type Effect, type Fight } from "./combat.ts";
import type { View } from "./view.ts";

type Context = CanvasRenderingContext2D;
type Call = "PARRY" | "PARRIED" | "FINISHER" | "DASH";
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
function callout(v: View, text: Call, age: number, still: boolean, boss: boolean) {
  const { width: w, height: h, ctx: c } = v;
  const prompt = text === "PARRY" || text === "DASH";
  const size = clamp(Math.min(w * 0.069, h * 0.045), 17, 42);
  const bottom = boss && v.screen(v.hero.group.position, 1).z < h * 0.62;
  const y =
    w <= h && bottom
      ? 0.734 * h
      : w > h
        ? Math.max(64, h * 0.173)
        : Math.min(h * 0.305, Math.max(149, h * 0.226));
  const hot = text === "DASH" || text === "FINISHER";
  const ink = hot ? scarlet : gold;
  c.save();
  const flank = (boss || text === "DASH") && w > h;
  c.translate(w * (flank ? 0.218 : 0.5), flank ? Math.max(83, h * 0.227) : y);
  c.rotate(-0.055);
  if (!prompt) {
    c.globalAlpha = clamp((0.54 - age) * 6, 0, 1);
    const scale = still ? 1 : 1 + 0.18 * Math.exp(-age * 18);
    c.scale(scale, scale);
  }
  c.font = "italic 900 " + size + "px Barlow,sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const span = c.measureText(text).width * 0.5 + size * 0.87;
  if (prompt) brush(c, span * 1.08, size * 1.65, "#211117de");
  brush(c, span, size * 1.56, prompt ? (hot ? "#dc1935" : "#ffdb60") : "#110c10f5");
  c.save();
  c.translate(0, size * 0.61);
  brush(c, span * 0.81, size * 0.1, prompt ? "#fff3c6" : ink);
  c.restore();
  c.fillStyle = prompt ? (hot ? "#fff5df" : "#1f1316") : hot ? "#ffebd6" : "#ffe483";
  c.fillText(text, 0, -size * 0.05);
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
  c.rotate(goldHit ? 0.39 : -0.42);
  for (let i = 0; i < 2; i++) {
    c.rotate(Math.PI);
    for (let j = 0; j < 12; j++) {
      const k = i * 17 + j;
      const speed = 0.38 + 0.54 * Math.abs(Math.cos(k * 113));
      const heading = j ? Math.sin(k * 13) * (1.14 - 0.83 * speed) : 0;
      const r = (0.37 + j * 0.035) * base + t * (2 - t) * reach * speed;
      const length = reach * (j ? 0.24 * speed ** 2 : 0.73) * (1 - t);
      const d = heading * r;
      c.globalAlpha = (1 - t) * (j ? 0.96 : 0.65);
      c.fillStyle = j % 3 ? (goldHit ? gold : scarlet) : "#fff4cc";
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
    if (!still) for (const cut of this.cuts) spray(v, cut);
    const final = this.cuts.findLast(
      ({ event }) => event.kind === "parry" || event.kind === "finisher",
    );
    const boss = !!(f.boss || f.storm);
    // A fresh input always outranks the previous success.
    if (f.danger) callout(v, "DASH", 0, still, boss);
    else if (f.canParry) callout(v, "PARRY", 0, still, boss);
    else if (final && !f.focus && !f.warning)
      callout(v, final.event.kind === "parry" ? "PARRIED" : "FINISHER", final.age, still, boss);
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
