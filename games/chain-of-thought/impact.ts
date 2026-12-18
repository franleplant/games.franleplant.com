import { clamp, type Effect, type Fight } from "./combat.ts";
import type { View } from "./view.ts";

// A fast, tapered brush trace. Each bristle keeps its relative position as the tip pulls away.
function brush(c: CanvasRenderingContext2D, span: number, thickness: number, fill: string) {
  c.fillStyle = fill;
  const stroke = (x: number, y: number, w: number, h: number) => {
    c.beginPath();
    c.moveTo(x - w, y + h * 0.36);
    c.quadraticCurveTo(x + w * 0.11, y - h, x + w, y - h * 0.07);
    c.quadraticCurveTo(x + w * 0.26, y - h * 0.26, x - w * 0.31, y + h * 0.62);
    c.fill();
  };
  stroke(0, 0, span, thickness);
  for (let i = 0; i < 11; i++)
    stroke(
      Math.cos(i * 135) * span * 0.16,
      Math.sin(i * 91) * thickness * 0.54,
      span * (0.48 + 0.39 * Math.abs(Math.cos(i))),
      thickness * (0.026 + 0.082 * Math.abs(Math.sin(i))),
    );
}

export class Ink {
  cuts: { event: Effect; age: number }[] = [];
  block = 0;
  punch = 0;
  reset() {
    this.cuts = [];
    this.block = this.punch = 0;
  }
  hit(e: Effect) {
    if (e.kind === "guard" || e.kind === "parry") this.block = e.kind === "parry" ? 0.32 : 0.215;
    if (e.kind === "parry" || e.kind === "finisher" || e.kind === "shatter") {
      this.cuts.push({ event: e, age: 0 });
      this.punch = 0.36;
    }
  }
  tick(dt: number) {
    this.punch = Math.max(0, this.punch - dt);
    this.block = Math.max(0, this.block - dt);
    for (const s of this.cuts) s.age += dt;
    this.cuts = this.cuts.filter((s) => s.age < 0.61);
  }
  draw(v: View, f: Fight, still: boolean) {
    const c = v.ctx;
    const w = v.width,
      h = v.height;
    for (const { event, age } of this.cuts) {
      const { x, z } = v.screen(event, 1.3);
      const parry = event.kind === "parry";
      const finish = event.kind === "finisher";
      const tint = parry ? "#ffcb45" : "#ff3a16";
      const radius = Math.min(w, h) * 0.26;
      c.save();
      if (!still && age < 0.215) {
        c.save();
        c.translate(x, z);
        const t = Math.min(1, age / 0.215);
        c.globalAlpha = (1 - t) ** 1.25;
        c.rotate(parry ? 0.43 : -0.36);
        brush(c, w * (0.59 + t * 0.16), 26, tint);
        brush(c, w * 0.6, 8, "#ffffd9");
        for (let i = 0; i < 26; i++) {
          c.rotate(2.4);
          const a = (0.23 + Math.abs(Math.cos(i * 81)) * 0.56) * radius * (0.86 + t);
          c.fillStyle = i % 4 ? tint : "#fff6da";
          c.beginPath();
          c.moveTo(a, 0);
          c.lineTo(a * 2.1, 3);
          c.lineTo(a * 1.33, -2);
          c.closePath();
          c.fill();
        }
        c.restore();
      }
      if (parry || finish) {
        const size = clamp(w * 0.034, 22, 43) * (still ? 1 : 1 - 0.14 * clamp(age * 6, 0, 1));
        const expand = still ? 1 : 1 + 0.21 * Math.exp(-age * 14);
        c.globalAlpha = clamp((0.61 - age) * 5, 0, 1);
        c.translate(
          clamp(x + Math.sign(w * 0.5 - x) * size * 4.21, size * 3.1, w - size * 3.1),
          clamp(z - size * 2.65 - (still ? 0 : age * 41), h * 0.222, h * 0.69),
        );
        c.rotate(-0.116);
        c.scale(expand, expand);
        brush(c, size * 3, size * 1.34, "#130e14ea");
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = "italic 900 " + size + "px Barlow,sans-serif";
        c.fillStyle = parry ? "#ffdd77" : "#fff2cc";
        c.fillText(parry ? "PARRIED" : "FINISHER", 0, 0);
      }
      c.restore();
    }
    if (f.combo > 0 && f.combo < 3 && !f.dash) {
      const p = v.screen(f.hero, 0.02);
      c.save();
      c.translate(p.x, p.z + v.pixels(f.hero) * 0.74);
      c.transform(1, 0, -0.34, 1, 0, 0);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = i < f.combo ? "#ffe37a" : "#1e1623";
        c.strokeStyle = i < f.combo ? "#7a3218" : "#ffeed0";
        c.fillRect((i - 1) * 15 - 6, 0, 12, 5);
        c.strokeRect((i - 1) * 15 - 6, 0, 12, 5);
      }
      c.restore();
    }
  }
}
