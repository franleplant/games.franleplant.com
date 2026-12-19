import type { Scene } from "three";
import { clamp, ease, mix, type canvasArt } from "./combat-fx.ts";
import {
  createKitsune,
  flight,
  magic,
  plumes,
  brush,
  type SpiritMotion,
} from "./kitsune.ts";
import type { OverlayFrame } from "./overlays.ts";
import { fps, fx } from "./sim.ts";

const { sin, PI } = Math;
const palette = magic.map((h) => "#" + h.toString(16).padStart(6, "0"));
const gold = "#ffb829",
  hot = "#fffccd";
function spiritFrame(f: OverlayFrame, reduced: boolean) {
  const { s, ratio, t } = f;
  if (s.foxTails)
    return flight(
      s.foxAge + (t * fps - s.tick),
      ratio,
      s.foxForm,
      s.foxTails === 9,
      reduced,
    );
  // The brush sweeps out after the engine's final damage contact.
  const launch = f.marks.findLast((m) => m.kind === fx.fox);
  if (!launch) return;
  const age = (t - launch.start) * fps;
  if (age < 18 || age > 26) return;
  return flight(age, ratio, launch.damage, launch.x === 9, reduced);
}

export function spiritRig(
  scene: Scene,
  pitch: number,
  rise: number,
  reduced: boolean,
) {
  const model = createKitsune();
  return (frame?: OverlayFrame) => {
    if (!frame) return;
    const f = spiritFrame(frame, reduced);
    if (!f) return;
    const { root } = model;
    if (!root.parent) scene.add(root);
    root.visible = true;
    // Start just behind the summoner's shoulder, then cross the near lane.
    const z = mix(0.15, 0.83, clamp((f.age - 4) / 3));
    root.position.set(f.x, (-f.y + pitch * z) / rise, z);
    model.pose(f);
  };
}

export function spectral(
  c: CanvasRenderingContext2D,
  v: ReturnType<typeof canvasArt>,
  reduced: boolean,
) {
  const { ellipse, glow, star } = v;
  const white = "#fff7db";
  function back(frame: OverlayFrame) {
    const f = spiritFrame(frame, reduced);
    if (!f) return;
    const { x, y, size, slot, nine, age, fire, rise } = f;
    const tone = palette[slot];
    c.save();
    c.globalAlpha = 0.63 * (1 - fire);
    ellipse(x, 0.038, 0.59 - 0.11 * rise, 0.074, "#291438a0");
    c.globalCompositeOperation = "lighter";
    glow(x + 0.14, y, 0.69 * size, tone);
    c.translate(x, 0);
    c.scale(1, 0.163);
    glow(0.15, 0.18, 1.04 * size, tone);
    c.restore();
    if (reduced) return;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.globalCompositeOperation = "lighter";
    // Cooler wake behind the animal. Short curls peel off each brush as
    // it opens. The moving tips cast light well beyond the solid contour.
    for (const [i, [, , , , dx, dy]] of plumes.entries()) {
      if (i !== brush && !nine) continue;
      const fan = i === brush ? 1 : f.fan;
      if (!fan) continue;
      const phase = age * 0.44 - 5.7 + 0.69 * i;
      const sx =
        -0.32 +
        dx * fan +
        0.095 * Math.cos(phase - 0.48) -
        (i === brush ? 0.083 : 0);
      const sy =
        -dy * fan * 0.962 -
        0.106 * sin(phase) -
        (1 - rise) * 0.065 +
        (nine ? 0 : 0.38) +
        0.054 * sx * rise +
        0.13 * Math.cos(f.u * PI);
      c.globalAlpha = (1 - fire) * 0.32 * fan;
      glow(sx, sy, 0.211, tone);
      const wisp = c.createLinearGradient(sx, sy, sx - 0.72, sy - 0.1);
      wisp.addColorStop(0, hot);
      wisp.addColorStop(0.31, tone);
      wisp.addColorStop(1, tone + "00");
      c.beginPath();
      c.moveTo(sx, sy);
      c.bezierCurveTo(
        sx - 0.04,
        sy - 0.058,
        sx - 0.54,
        sy + 0.29 * sin(phase),
        sx - 0.86,
        sy - 0.15,
      );
      c.bezierCurveTo(
        sx - 0.48,
        sy + 0.22 * sin(phase),
        sx + 0.02,
        sy + 0.044,
        sx,
        sy,
      );
      c.fillStyle = wisp;
      c.fill();
      for (let k = 0; k < 6; k++) {
        const u = (age * 0.058 + i * 0.147 + k * 0.173) % 1;
        const px = sx - 0.025 - 0.78 * u;
        const py = sy + 0.14 * sin(k * 1.4 + u * 3.7) - 0.11 * u;
        c.globalAlpha = (1 - fire) * fan * (1 - u) * 0.9;
        if (k % 4 === 0) star(px, py, 0.042 * (1 - u), gold, u);
        else
          ellipse(
            px,
            py,
            0.044 * (1 - u),
            0.009 * (1 - u),
            k % 2 ? hot : tone,
            0.32 * Math.cos(k),
          );
      }
    }
    const n = nine ? 38 : 32;
    for (let i = 0; i < n; i++) {
      const t = age / 22 + i * 0.618;
      const a = t - Math.floor(t);
      const z = sin(i * 3.3) * 0.57;
      const px = 0.06 - a * 2.21;
      const py = 0.04 + z * a - 0.38 * a * a - 0.12 * sin(a * 9 + i);
      const r = (0.028 + 0.039 * sin(i * 7) ** 2) * sin(PI * a);
      c.globalAlpha = (1 - fire) * sin(a * PI);
      if (i % 3 === 1) glow(px, py, 3 * r, tone);
      star(px, py, r, i % 2 ? gold : tone, age * 0.03 + i * 0.73);
    }
    c.restore();
  }
  function front(frame: OverlayFrame, skeletal = true) {
    const f = spiritFrame(frame, reduced);
    if (f && !skeletal) ghost(c, f);
    if (f && !reduced) {
      c.save();
      c.translate(f.x, f.y);
      c.scale(f.size, f.size);
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = (1 - f.fire) * 0.36;
      const hue = palette[f.slot];
      for (let i = 0; i < 3; i++) {
        const a = f.age * 0.29 + i * 1.73;
        const x = 0.09 + i * 0.069,
          y = 0.016 + i * 0.126;
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(
          -0.34,
          y - 0.26,
          -0.79,
          y + 0.4 * sin(a),
          -1.06 - 0.3 * i,
          y - 0.17,
        );
        c.bezierCurveTo(-0.56, y + 0.26 * sin(a), -0.26, y - 0.15, x, y + 0.03);
        c.fillStyle = i === 2 ? gold : hue;
        c.fill();
      }
      c.restore();
    }
    // Fangs leave a short, angular pair of cuts at each actual contact.
    for (const mark of frame.marks) {
      if (mark.kind !== fx.fang) continue;
      const duration = reduced ? 0.135 : 0.25;
      const a = (frame.t - mark.start) / duration;
      if (a < 0 || a >= 1) continue;
      const hue = palette[(mark.cause ?? fx.dash) - fx.dash] ?? gold;
      c.save();
      c.translate(mark.x * frame.ratio, mark.y);
      c.globalAlpha = (1 - a) ** 2 * (reduced ? 0.4 : 1);
      glow(0, 0, 0.38, hue);
      star(0, 0, 0.186, hot, 0.21);
      if (!reduced) {
        c.rotate(0.45);
        for (const offset of [-0.052, 0.052]) {
          c.translate(offset, 0);
          const b = ease(a) * 0.47;
          c.beginPath();
          c.moveTo(-0.096, -0.165 - b);
          c.quadraticCurveTo(0.085, 0.035, -0.079, 0.155 + b);
          c.quadraticCurveTo(0.011, 0.1, -0.096, -0.165 - b);
          c.fillStyle = hue;
          c.fill();
          c.strokeStyle = white;
          c.lineWidth = 0.009;
          c.stroke();
          c.translate(-offset, 0);
        }
      }
      c.restore();
    }
  }
  return { back, front };
}

// A brush silhouette for browsers without WebGL 2. Keep the same pounce
// coordinates and plume controls, including the delay before the fan opens.
function ghost(c: CanvasRenderingContext2D, f: SpiritMotion) {
  c.save();
  c.translate(f.x, f.y);
  c.scale(f.size, -f.size);
  c.globalAlpha = 1 - f.fire;
  c.lineJoin = "round";
  const tone = palette[f.slot];
  const ink = "#271435";
  c.save();
  c.translate(-0.34, 0.02);
  for (const [i, [a, b, d, e, x, y]] of plumes.entries()) {
    const q = i === brush ? 1 : f.fan;
    if (q < 0.06) continue;
    const lift = f.reduced ? 0 : sin(f.age * 0.44 - 5.7 + i * 0.69) * 0.1;
    const angle = Math.atan2(y, x);
    const nx = -sin(angle) * q * (i === brush ? 0.177 : 0.115),
      ny = Math.cos(angle) * q * (i === brush ? 0.177 : 0.115);
    c.beginPath();
    c.moveTo(0, 0);
    const px = (x + (i === brush ? -0.08 : 0)) * q,
      py = y * q + lift - (f.nine ? 0 : 0.38);
    c.bezierCurveTo(
      a * q + nx,
      b * q + ny,
      d * q + 2 * nx,
      e * q + 2 * ny,
      px,
      py,
    );
    c.bezierCurveTo(
      d * q - 2 * nx,
      e * q - 2 * ny,
      a * q - nx,
      b * q - ny,
      0,
      0,
    );
    const plume = c.createLinearGradient(0, 0, px, py);
    for (const [u, color] of [
      [0, "#6760af"],
      [0.49, "#edefff"],
      [0.53, gold],
      [0.56, hot],
      [0.62, "#b9112b"],
      [0.69, "#ef3344"],
      [0.72, hot],
      [0.94, tone],
      [1, hot],
    ] as const)
      plume.addColorStop(u, color);
    c.fillStyle = plume;
    c.lineWidth = 0.016;
    c.strokeStyle = ink;
    c.stroke();
    c.fill();
  }
  c.restore();
  function piece(d: string, fill: string | CanvasGradient, stroke = 0.011) {
    const p = new Path2D(d);
    if (stroke) {
      c.strokeStyle = ink;
      c.lineWidth = stroke * 2;
      c.stroke(p);
    }
    c.fillStyle = fill;
    c.fill(p);
  }
  const coat = c.createLinearGradient(0, -0.17, 0, 0.21);
  coat.addColorStop(0, "#7569a4");
  coat.addColorStop(0.61, "#fbf2ec");
  coat.addColorStop(1, "#fbffff");
  c.rotate(0.17 * Math.cos(PI * f.u));
  piece(
    "M-.31 0 Q-.54 -.16 -.8 -.21 L-.88 -.22 L-.87 -.27 L-.65 -.31 L-.26 -.16 L0 .03 M.13 .06 L.3 -.13 L.58 -.17 L.66 -.22 L.72 -.19 L.69 -.12 L.47 -.06 L.32 .077",
    "#9187be",
  );
  piece(
    "M-.37 -.066 Q-.4 .14 -.25 .17 Q-.06 .11 .137 .2 L.36 .2 L.35 -.038 L.144 -.18 L.163 -.11 L.025 -.183 L.042 -.12 Q-.22 -.07 -.33 -.14Z",
    coat,
  );
  for (const near of [false, true]) {
    c.save();
    c.translate(near ? 0.19 : -0.237, -0.028);
    c.scale(near ? 1 : -1, 1);
    c.rotate(-0.37 * (1 - f.rise));
    piece(
      "M-.033 .068 Q-.14 -.105 .095 -.195 L.259 -.288 L.331 -.196 L.144 -.113 L.083 .031",
      coat,
    );
    piece("M.241 -.19 L.173 -.242 L.232 -.284 L.291 -.208Z", "#d41c38");
    piece(
      "M.247 -.296 L.351 -.368 L.422 -.326 L.446 -.286 L.39 -.27 L.309 -.207Z",
      ink,
    );
    piece("M.372 -.346 L.44 -.309 L.459 -.345 L.415 -.366Z", hot, 0);
    c.restore();
  }
  piece(
    "M-.625 .04 L-.33 .075 L-.12 .019 L.26 .09 L.2 -.044 L-.12 -.055 L-.38 .028Z",
    "#ed1633",
    0,
  );
  piece("M-.013 .256 Q.23 .173 .229 .007 L.33 .093 L.278 .234Z", coat);
  piece("M.26 .209 Q.18 .071 .19 -.081 L.272 -.097 L.321 .144Z", "#db1836");
  piece("M.25 .136 L.224 -.046 L.243 -.06 L.285 .116Z", gold, 0);
  piece("M.34 .15 L.4 .407 L.472 .231Z", coat);
  piece(
    "M.34 .121 L.148 .408 L.379 .285 Q.51 .283 .529 .163 L.685 .086 L.567 .03 L.432 .066 L.536 -.074 L.295 .007 L.207 -.015 L.3 .053 L.197 .114Z",
    coat,
  );
  piece(
    "M.32 .211 L.206 .336 L.346 .271ZM.216 .064 L.354 .037 L.46 .077 L.339 .071Z",
    "#ed1633",
    0,
  );
  piece("M.35 .218 L.445 .18 L.517 .096 L.398 .127Z", "#ce082b", 0);
  piece("M.363 .19 L.423 .12 L.5 .1Z", gold, 0.009);
  piece("M.603 .119 L.685 .086 L.662 .058 L.619 .057Z", ink, 0);
  c.restore();
}
