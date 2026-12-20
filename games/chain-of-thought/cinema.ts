import * as T from "three";
import { clamp, type Fight } from "./combat.ts";

const pos = new T.Vector3();
const smooth = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

// A cut on the rising blade avoids whipping the controls around by 180°.
// The simulation stays paused throughout the introduction.
export function entrance(
  camera: T.PerspectiveCamera,
  aim: T.Vector3,
  f: Fight,
  progress: number,
) {
  const portrait = camera.aspect < 0.89;
  const h = f.hero;
  const t = progress;
  if (t < 0.49) {
    const s = t / 0.49;
    const yaw = h.face + 0.73 - s * 0.66;
    const radius = portrait ? 4.27 - 0.95 * s : 3.33 - 1.06 * s;
    const rise = smooth(s * 1.32);
    const offset = portrait ? -0.12 - 0.19 * rise : -0.31;
    aim.set(
      h.x + Math.cos(h.face) * offset,
      1.84 + 0.178 * rise,
      h.z - Math.sin(h.face) * offset,
    );
    camera.position.set(
      h.x + Math.sin(yaw) * radius,
      1.22 + 0.55 * rise,
      h.z + Math.cos(yaw) * radius,
    );
  } else {
    const boss = f.storm?.head ?? f.boss ?? f.rival;
    if (!boss) return;
    const k = (t - 0.49) / 0.51;
    const pan = smooth((k - 0.35) / 0.65);
    const coil = !!f.storm;
    const height = coil ? 2.36 : boss.kind === "god" ? 4.29 : boss.sovereign ? 2.51 : 2.29;
    const radius =
      (coil ? 10.2 : boss.kind === "god" ? 5.74 : boss.sovereign ? 4.72 : 3.35) +
      (portrait ? (coil || boss.sovereign ? 2.2 : 0.9) : 0);
    const distance = radius + k * 0.93;
    const yaw = boss.face + (coil ? -0.12 : 0.41) * (1 - k * 1.35);
    const weight = 1 - pan;
    aim.lerp(pos.set(boss.x + (coil ? -0.55 : portrait ? 0 : 0.19), height, boss.z), weight);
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
  private ending = false;
  private last = new T.Vector3();
  private size = 0;
  center = new T.Vector3();
  yaw = 0;
  get weight() {
    return smooth(this.time / 0.19) * (1 - smooth((this.time - 0.39) / 0.31));
  }
  step(f: Fight, real: number) {
    const r = f.rival,
      h = f.hero;
    // Remember the last position before a lethal cut removes the model.
    if ((f.run.duel && !f.fox) || f.throne) {
      const boss = f.storm?.head ?? f.boss ?? f.rival;
      if (boss?.hp) {
        this.last.set(boss.x, 0, boss.z);
        this.ending = false;
        this.size = f.storm ? 1 : 2;
      } else if (
        (f.decided || (f.throne && !f.rival)) &&
        !this.ending &&
        this.size &&
        !f.dash &&
        f.gap > 0.56
      ) {
        this.ending = true;
        this.time = 0;
        this.center.set(
          (this.last.x + h.x) * 0.5,
          this.size === 1 ? 1.83 : 2.03,
          (this.last.z + h.z) * 0.5,
        );
        const side = this.last.x < h.x ? -1 : 1;
        this.yaw = clamp(
          Math.atan2(this.last.x - h.x, this.last.z - h.z) - side * Math.PI * 0.5,
          -0.82,
          0.82,
        );
      }
      if (this.ending && this.time < 0.7) {
        this.time += real;
        return real * (0.51 + 0.49 * smooth((this.time - 0.29) / 0.29));
      }
      return real;
    }
    this.ending = false;
    if (
      (!this.played || !!f.fox) &&
      this.time >= 0.7 &&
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
    const d =
      (this.ending
        ? (this.size === 1 ? 10.17 : 9.57) + Math.min(6, this.center.distanceTo(this.last) * 0.57)
        : 5.99) +
      Math.max(0, 1.15 - camera.aspect) * (this.ending ? 9.26 : 6.2);
    const center = this.center;
    const x = center.x + Math.sin(yaw) * d,
      z = center.z + Math.cos(yaw) * d;
    aim.lerp(center, this.weight);
    camera.position.lerp(pos.set(x, (this.ending ? 4.08 : 2.61) + this.time, z), this.weight);
  }
}

// A low tracking shot for the single opponent. Pull back with separation
// and bias to one shoulder when the two fighters are directly in line.
export class DuelCamera {
  private center = new T.Vector3();
  private range = 0;
  private yaw = 0;
  private direction = 1;
  private rise = 0;
  frame(
    camera: T.PerspectiveCamera,
    aim: T.Vector3,
    f: Fight,
    dt: number,
    lock: number,
    hit: number,
  ) {
    const h = f.hero,
      r = f.rival;
    const a = camera.aspect;
    const narrow = 1 - smooth((a - 0.45) / 0.78);
    const t = this.range ? 1 - Math.exp(-dt * 10.5) : 1;
    if (r && !f.focus) {
      const x = r.x - h.x,
        z = r.z - h.z;
      const gap = Math.hypot(x, z);
      const throne = !!f.throne;
      // Start framing the exit on commitment. Waiting until the end of a
      // Crosscut can put the hero directly behind a wing through hitstop.
      const exit = throne && f.dash?.cross?.exit;
      if (!f.fox?.leap && (!f.dash || exit || (throne && f.dash.sky)) && !f.clash) {
        const dx = exit ? r.x - exit.x : x;
        const dz = exit ? r.z - exit.z : z;
        // The next attack can start from inside 1.4 m. A wide hysteresis
        // here preserves the wrong shoulder after crossing at close range.
        if (Math.abs(dx) > (throne ? 0.41 : 1.48) && !f.fox?.retreat)
          this.direction = Math.sign(dx);
        else if (throne && Math.abs(this.yaw) > 0.3 && dz)
          this.direction = -Math.sign(this.yaw * dz);
        const bearing = Math.atan2(Math.abs(dz), Math.abs(dx));
        const target =
          -this.direction *
          Math.sign(dz) *
          (throne
            ? Math.min(0.77 + 0.15 * narrow, bearing * 0.81)
            : Math.min(0.63, bearing * 0.57));
        const limit = dt * (exit ? 2.42 : 1.72);
        this.yaw += this.range ? clamp((target - this.yaw) * t, -limit, limit) : target;
      }
      // Reserve the full wingspan at range. In a bind the blades cross
      // inside that span, so give the masks more of a portrait screen.
      const span = throne
        ? (f.sovereign === "moth" ? 3.54 : 3.12) + 0.76 * smooth((gap - 2.4) / 2.4)
        : 3.13;
      const width = Math.abs(x * Math.cos(this.yaw) - z * Math.sin(this.yaw)) + span;
      const depth = Math.abs(x * Math.sin(this.yaw) + z * Math.cos(this.yaw));
      const fit = (width * 0.56) / (a * Math.tan((camera.fov * Math.PI) / 360)) + depth * 0.49;
      const arc = f.fox?.leap ?? f.throne?.warning;
      const space = arc
        ? (1 - narrow * 0.69) * 5.72 * Math.sin(Math.PI * arc.progress) ** 0.54
        : 0;
      const range =
        Math.max(fit, (throne ? 10.81 + narrow * 0.56 : 8.62 + narrow * 2.25) + gap * 0.74) +
        space;
      this.range += (range - this.range) * (range > this.range ? Math.max(t, 0.34) : t * 0.7);
      const lift = f.throne ? 0.38 + f.throne.air * 0.82 : (f.fox?.height ?? 0) * 0.68;
      this.center.lerp(pos.set((h.x + r.x) * 0.5, 1.26 + lift, (h.z + r.z) * 0.5), t);
    }
    if (!this.range) return;
    aim.copy(this.center);
    // Once the mark locks, crane up to see the Ronin pass behind the Fox.
    // Portrait already looks down onto the duel. Leave quick taps alone.
    const finisher = r && r.hp <= 2 && f.combo === 2;
    const drawing = !finisher && (f.drawTime >= 0.14 || f.crosscut);
    this.rise = clamp(this.rise + dt * (drawing ? 1 / 0.38 : -1 / 0.48), 0, 1);
    const lift = smooth(this.rise);
    const pitch = 0.312 + narrow * 0.28 + (0.41 - 0.24 * narrow) * lift;
    const d = this.range + lift * (1 - narrow) - (0.77 * lock + 0.26 * hit) * (1 - narrow * 0.77);
    const flat = d * Math.cos(pitch);
    camera.position.set(
      aim.x + Math.sin(this.yaw) * flat,
      aim.y + Math.sin(pitch) * d,
      aim.z + Math.cos(this.yaw) * flat,
    );
  }
}

// Hold the floor mark fixed while aiming. During a committed attack track
// the point of contact, leaving room for the full crown and both flanks.
export class BossCamera {
  private center = new T.Vector3();
  private distance = 0;
  private yaw = 0;
  private pitch = 0;
  frame(
    camera: T.PerspectiveCamera,
    aim: T.Vector3,
    f: Fight,
    dt: number,
    lock: number,
    hit: number,
  ) {
    const dragon = f.storm;
    const h = f.hero;
    const boss = dragon?.head ?? f.boss;
    const width = smooth((camera.aspect - 0.53) / 1.04);
    if (boss && boss.hp && (!f.focus || !this.distance)) {
      const t = this.distance ? 1 - Math.exp(-dt * 6.9) : 1;
      const pull = Math.max(Math.abs(h.x) / f.bounds.x, Math.abs(h.z) / f.bounds.z);
      const edge = smooth((pull - 0.58) / 0.42);
      const close = dragon
        ? dragon.exposed > 0 || f.dash?.id === boss.id || f.dash?.vault
          ? 0.45
          : 0
        : f.judgement
          ? smooth(f.judgement.progress / 0.65) * 0.62
          : boss.stun
            ? 1
            : 0;
      // The next flank pair materialises at opposite edges of the roof.
      // Start widening before they arrive, while the clock is running.
      const portrait = 1 - width;
      const spread = dragon
        ? 0
        : f.units.length > 1
          ? 1
          : 1 - smooth(f.bossTimer / (0.42 + portrait * 0.22));
      const focus = (1 - edge * 0.44) * close * width * (1 - spread * 0.78);
      // Step to one shoulder on a narrow roof when the pair is in line.
      // Ease back to a straight view once a flank attack separates them.
      // Otherwise the Architect's wheel can hide the Ronin from the lens.
      const flank =
        smooth((1 - camera.aspect) / 0.3) * smooth((Math.abs(h.x - boss.x) - 0.5) / 1.5);
      const shoulder =
        dragon || f.judgement?.red
          ? 0
          : portrait *
            (1 - spread) *
            (1 - flank) *
            (1 - smooth((Math.hypot(h.x - boss.x, h.z - boss.z) - 3.5) / 3));
      const framing = 0.13 + 0.72 * focus;
      // Lead the turn a little so the far hand's extended sword stays in view.
      const lead = dragon ? 0 : portrait * clamp(boss.x * 0.57, -0.6, 0.6);
      const x = (h.x + boss.x) * 0.5 * framing + h.x * edge * 0.2 + lead + shoulder * 0.56;
      const z =
        (h.z + boss.z) * 0.5 * framing +
        h.z * edge * 0.16 +
        Math.min(0, (h.z + boss.z) * 0.27 - 0.84) * portrait +
        shoulder * (h.z + boss.z) * 0.16;
      // Give the raised upper swords the unused floor below the fighters.
      const reach = !dragon && !boss.stun && !f.judgement?.red ? width * (1 - edge) : 0;
      const distance =
        22.65 -
        width * (dragon ? 4.68 : 3.49) +
        edge * 1.82 +
        spread * (2.6 - portrait * 0.8) -
        focus * (dragon ? 4.01 : 4.51) +
        portrait * (dragon ? 1.47 : 3.48) -
        (boss.stun ? shoulder * 2.58 : 0) +
        reach * 0.85;
      const y = 1.11 + width * (dragon ? 0.62 : 1.25) + reach * 1.12 + shoulder * 0.86;
      this.center.lerp(pos.set(x, y, z), t);
      this.distance += (distance - this.distance) * t;
      // When the wheel buckles, put the attacking shoulder slightly
      // nearer the lens than the Architect's trailing blades. Preserve
      // the existing side on a crossing and hold still while targeting.
      const dx = h.x - boss.x,
        dz = h.z - boss.z;
      const breakView = !dragon && boss.stun ? (1 - spread) * (1 - edge) : 0;
      const pitch =
        0.77 -
        width * (dragon ? 0.31 : 0.26) -
        focus * 0.16 -
        shoulder * 0.22 -
        0.11 * breakView * width;
      this.pitch += (pitch - this.pitch) * t;
      const yaw = width * (dragon ? 0.11 : 0.21) * (1 - edge) + 0.31 * focus + shoulder * 0.62;
      const lateral = Math.sign(dx) * clamp(Math.atan2(-dz, Math.abs(dx)) + 0.33, -0.84, 0.94);
      const flanking = smooth((Math.abs(dx) - 0.54) / 1.17);
      const target =
        yaw + (lateral - yaw) * breakView * flanking * width + 0.34 * shoulder * breakView;
      this.yaw +=
        t === 1 ? target - this.yaw : clamp((target - this.yaw) * t, -dt * 1.93, dt * 1.93);
    }
    if (!this.distance) return;
    const d = this.distance - width * (lock * 0.82 + hit * 0.29);
    const flat = d * Math.cos(this.pitch);
    aim.copy(this.center);
    camera.position.set(
      aim.x + flat * Math.sin(this.yaw),
      aim.y + d * Math.sin(this.pitch),
      aim.z + flat * Math.cos(this.yaw),
    );
  }
}
