import * as T from "three";
import { clamp, type Fight } from "./combat.ts";

const pos = new T.Vector3();
const smooth = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

// A cut on the rising blade avoids whipping the controls around by 180°.
// The simulation stays paused throughout the introduction.
export function entrance(camera: T.PerspectiveCamera, aim: T.Vector3, f: Fight, progress: number) {
  const portrait = camera.aspect < 0.89;
  const h = f.hero;
  const t = progress;
  if (t < 0.49) {
    const s = t / 0.49;
    const yaw = h.face + 0.73 - s * 0.66;
    const radius = portrait ? 4.27 - 0.95 * s : 3.33 - 1.06 * s;
    const rise = smooth(s * 1.32);
    const offset = portrait ? -0.12 - 0.19 * rise : -0.31;
    aim.set(h.x + Math.cos(h.face) * offset, 1.84 + 0.178 * rise, h.z - Math.sin(h.face) * offset);
    camera.position.set(
      h.x + Math.sin(yaw) * radius,
      1.22 + 0.55 * rise,
      h.z + Math.cos(yaw) * radius,
    );
  } else {
    const boss = f.storm?.head ?? f.boss ?? f.rival;
    if (!boss) return;
    const k = (t - 0.49) / 0.51;
    const pan = smooth((k - 0.21) / 0.79);
    const coil = !!f.storm;
    const height = coil ? 2.54 : boss.kind === "god" ? 3.72 : 2.29;
    const radius = (coil ? 8.9 : boss.kind === "god" ? 6.36 : 3.35) + (portrait ? 0.9 : 0);
    const distance = radius + k * 0.93;
    const yaw = boss.face + (coil ? 0.1 : 0.41) * (1 - k);
    const weight = 1 - pan;
    aim.lerp(pos.set(boss.x + (portrait ? 0 : 0.32), height, boss.z), weight);
    camera.position.lerp(
      pos.set(
        boss.x + Math.sin(yaw) * distance,
        height + (coil ? 3.02 : -0.22) + k * 0.48,
        boss.z + Math.cos(yaw) * distance,
      ),
      weight,
    );
  }
}

export function matte(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const bar = 0.084 * h * (1 - smooth((t - 0.69) / 0.31));
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.fillStyle = "#09090b";
  ctx.fillRect(0, 0, w, bar);
  ctx.fillRect(0, h - bar, w, bar);
  const gleam = Math.max(0, 1 - Math.abs(t - 0.49) * 17);
  if (gleam) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0.1, "#ffe7a700");
    g.addColorStop(0.51, "#fff4da");
    g.addColorStop(0.56, "#ffeecf33");
    g.addColorStop(0.98, "#ffe7a700");
    ctx.globalAlpha = 0.39 * gleam;
    ctx.fillStyle = g;
    ctx.fillRect(0, bar, w, h - 2 * bar);
  }
  ctx.restore();
}

// The first decisive cut has a short speed ramp. Ease out immediately on
// aim or a new threat so a follow-up attack always has priority.
export class FinalCut {
  time = 1;
  played = false;
  center = new T.Vector3();
  yaw = 0;
  get weight() {
    return smooth(this.time / 0.19) * (1 - smooth((this.time - 0.39) / 0.31));
  }
  step(f: Fight, real: number) {
    const r = f.rival,
      h = f.hero;
    if (
      !this.played &&
      r &&
      !f.run.endless &&
      !f.run.stage &&
      f.wave === 1 &&
      f.dash?.id === r.id &&
      f.marks.length === 1 &&
      !f.strikes &&
      f.combo === 2 &&
      r.hp <= 2 &&
      r.stun > 0.25 &&
      Math.hypot(h.x - r.x, h.z - r.z) < 3.3
    ) {
      this.time = 0;
      this.played = true;
      this.center.set((h.x + r.x) * 0.5, 1.39, (h.z + r.z) * 0.5);
      this.yaw = Math.atan2(r.x - h.x, r.z - h.z) - Math.PI * 0.5;
      if (Math.cos(this.yaw) < 0) this.yaw += Math.PI;
    }
    if (this.time >= 0.7) return real;
    if (f.focus || f.canParry || f.result !== "fight" || (f.dash && f.dash.id !== r?.id)) {
      this.time = 1;
      return real;
    }
    this.time += real;
    return real * (0.35 + 0.65 * smooth((this.time - 0.37) / 0.27));
  }
  frame(camera: T.PerspectiveCamera, aim: T.Vector3) {
    if (!this.weight) return;
    const yaw = this.yaw - 0.25 + this.time * 0.53;
    const d = 5.99 + Math.max(0, 1.15 - camera.aspect) * 6.2;
    const center = this.center;
    const x = center.x + Math.sin(yaw) * d,
      z = center.z + Math.cos(yaw) * d;
    aim.lerp(center, this.weight);
    camera.position.lerp(pos.set(x, 2.61 + this.time, z), this.weight);
  }
}
