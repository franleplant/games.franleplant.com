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

const { sin, cos, PI } = Math;
const palette = magic.map((h) => "#" + h.toString(16).padStart(6, "0"));
const gold = "#ffb829",
  hot = "#fffccd";
// Keep the registered horizontal front while the shoulders sink at
// takeoff and landing. The rig, fallback, bite and wake share this path.
function pounce(
  age: number,
  ratio: number,
  slot: number,
  nine: boolean,
  reduced: boolean,
) {
  const f = flight(age, ratio, slot, nine, reduced);
  const gather = sin(PI * clamp(age / 4)) ** 2;
  const land = sin(PI * clamp((age - 15.6) / 3.8)) ** 2;
  const spring = sin(PI * clamp((age - 18.2) / 4.6)) ** 2;
  const weight = (nine ? 1 : 0.78) * (reduced ? 0.24 : 1);
  f.y += weight * (0.089 * gather + 0.104 * land - 0.042 * spring);
  return f;
}
function spiritFrame(f: OverlayFrame, reduced: boolean) {
  const { s, ratio, t } = f;
  if (s.foxTails)
    return pounce(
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
  return pounce(age, ratio, launch.damage, launch.x === 9, reduced);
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
    const lane = clamp((f.age - 4) / 3);
    const z = mix(0.15, 0.83, lane * lane * (3 - 2 * lane));
    root.position.set(f.x, (-f.y + pitch * z) / rise, z);
    model.pose(f);
  };
}

// Evaluate the end station of the plume shader in bind space, then rotate
// around the tail and pelvis pivots. The canvas uses the stage's 14° pitch.
const pitch = (14 * PI) / 180;
function bodyFrame(f: SpiritMotion) {
  const t = f.reduced ? 11 : f.age;
  const thrust = f.reduced ? 0 : 0.25 * cos(PI * f.u);
  const spring = sin(PI * f.charge),
    arc = f.reduced ? 0 : sin(2 * PI * f.u);
  const hip = thrust - 0.12 * spring + 0.041 * arc;
  const yaw = -0.21 + 0.14 * f.release - 0.19 * f.rise;
  return { t, thrust, spring, arc, hip, yaw };
}
// Reconstruct the registered nose at a past impact, even after the rig has
// travelled beyond the victim. The head compensates for body yaw in pose().
function muzzle(f: SpiritMotion) {
  const { t, thrust, spring, arc, hip, yaw } = bodyFrame(f);
  const chest = hip + 0.047 * arc - 0.089 * spring;
  const brow = chest - 0.84 * thrust - 0.21 * f.rise + 0.062 * sin(t * 0.55);
  const reach = 0.638 / cos(yaw);
  const headX =
    (reach + 0.105 * sin(chest) - 0.278 * cos(brow) + 0.007 * sin(brow)) /
    cos(chest);
  const h =
    headX * sin(chest) +
    0.105 * cos(chest) +
    0.278 * sin(brow) +
    0.007 * cos(brow);
  return {
    x: f.x + 0.638 * f.size,
    y: f.y - f.size * (h * cos(pitch) + reach * sin(yaw) * sin(pitch)),
  };
}
function plumeTip(f: SpiritMotion, i: number) {
  const { t, hip, thrust, yaw } = bodyFrame(f);
  const [, , , , dx, dy] = plumes[i];
  const fan = i === brush ? 1 : f.fan;
  const phase = t * 0.44 - 5.7 + i * 0.69;
  const x =
    dx * fan -
    (i === brush ? 0.08 : (1 - fan) * fan) +
    0.095 * cos(phase - 0.48);
  const y =
    dy * fan +
    (i === brush ? (-0.26 + 0.15 * sin(5.5)) * (1 - f.fan) : 0) +
    0.106 * sin(phase) +
    (1 - f.rise) * 0.065;
  const z = 0.018 * (i - 4) * fan + sin(phase * 1.13) * 0.058;
  const bend = hip - 0.84 * thrust;
  const px =
    -0.339 * cos(hip) - 0.043 * sin(hip) + x * cos(bend) - y * sin(bend);
  const py =
    -0.339 * sin(hip) + 0.043 * cos(hip) + x * sin(bend) + y * cos(bend);
  return {
    x: f.x + f.size * (px * cos(yaw) + z * sin(yaw)),
    y:
      f.y +
      f.size * ((z * cos(yaw) - px * sin(yaw)) * sin(pitch) - py * cos(pitch)),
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
    const compression = clamp((y + 0.53) / 0.12);
    ellipse(
      x,
      0.038,
      0.59 - 0.11 * rise + 0.12 * compression,
      0.074 + 0.022 * compression,
      "#291438a0",
    );
    c.globalCompositeOperation = "lighter";
    glow(x + 0.14, y, 0.69 * size, tone);
    c.translate(x, 0);
    c.scale(1, 0.163);
    glow(0.15, 0.18, 1.04 * size, tone);
    c.restore();
    if (reduced) return;
    c.save();
    c.globalCompositeOperation = "lighter";
    // Sample the flight itself so the wake retraces takeoff, the apex and
    // landing even on the first frame after a pause or a dropped frame.
    const history = Array.from({ length: 7 }, (_, j) =>
      pounce(Math.max(0, age - j * 0.61), frame.ratio, slot, nine, false),
    );
    const launch = clamp((age - 2.6) / 3);
    for (let i = 0; i < plumes.length; i++) {
      if (!nine && i !== brush) continue;
      const fan = i === brush ? 1 : f.fan;
      if (!fan) continue;
      const points = history.map((p) => plumeTip(p, i));
      const tip = points[0],
        end = points.at(-1)!;
      c.globalAlpha = (1 - fire) * fan * 0.46;
      glow(tip.x, tip.y, size * (i === brush ? 0.24 : 0.124), tone);
      const wisp = c.createLinearGradient(tip.x, tip.y, end.x, end.y);
      wisp.addColorStop(0, hot);
      wisp.addColorStop(0.19, tone);
      wisp.addColorStop(1, tone + "00");
      c.beginPath();
      c.moveTo(tip.x, tip.y);
      for (const side of [1, -1]) {
        for (let k = 1; k < points.length; k++) {
          const j = side === 1 ? k : points.length - 1 - k;
          const u = j / (points.length - 1),
            a = points[j];
          const width =
            sin(PI * u) * size * launch * (i === brush ? 0.039 : 0.019);
          c.lineTo(a.x, a.y + side * width);
        }
      }
      c.fillStyle = wisp;
      c.fill();
      const count = nine ? 2 : 7;
      for (let k = 0; k < count; k++) {
        const u = (age * 0.115 + i * 0.619 + k / count) % 1;
        const j = Math.floor(u * 6),
          a = points[j],
          b = points[j + 1];
        const px = mix(a.x, b.x, u * 6 - j);
        const py =
          mix(a.y, b.y, u * 6 - j) - u * u * (0.13 + 0.19 * sin(i + k * 3));
        const radius = size * sin(PI * u) * 0.032;
        c.globalAlpha = (1 - fire) * fan * launch * sin(PI * u);
        ellipse(
          px,
          py,
          radius,
          radius * 0.22,
          k % 2 ? hot : gold,
          Math.atan2(b.y - a.y, b.x - a.x),
        );
      }
    }
    c.restore();
  }
  function front(frame: OverlayFrame, skeletal = true) {
    const f = spiritFrame(frame, reduced);
    if (f && !skeletal) ghost(c, f);
    if (f && !reduced) {
      // Concentrate the leading light at the registered muzzle.
      c.save();
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = (1 - f.fire) * f.release * 0.39;
      const nose = muzzle(f);
      glow(nose.x, nose.y, 0.23 * f.size, palette[f.slot]);
      c.restore();
    }
    for (const mark of frame.marks) {
      // The weapon ribbon ends at the blade. Carry its edge across the
      // wound even when Blood Moon reaches an enemy beyond sword range.
      if (mark.cause === fx.fury && mark.damage) {
        const finish = mark.kind === fx.finish;
        const u = (frame.t - mark.start) / (finish ? 0.19 : 0.137);
        if (u < 0 || u >= 1) continue;
        const reach = (finish ? 0.61 : 0.42) * (0.73 + 0.27 * ease(u * 3));
        const fade = 1 - u;
        c.save();
        c.translate(mark.x * frame.ratio, mark.y);
        c.rotate(finish ? 0.84 : -0.53);
        c.globalAlpha *= fade * (reduced ? 0.49 : 1);
        const start = reach * (u * u - 1);
        v.filament(start, 0.09, reach, 0.09, -0.18, 0.118, "#960d32");
        v.filament(start, 0.075, reach, 0.075, -0.18, 0.081, "#ff1831");
        v.filament(start, 0.054, reach, 0.054, -0.18, 0.025, "#ffdb79");
        if (!reduced) {
          v.filament(
            start * 0.68,
            0.12,
            reach * 1.16,
            0.16,
            -0.11,
            0.021,
            "#ed1934",
          );
          star(reach * ease(u), 0.06, 0.092 * fade, hot, 0.13);
        }
        c.restore();
        continue;
      }
      // Fangs leave a short, angular pair of cuts at each actual contact.
      if (mark.kind !== fx.fang) continue;
      const duration = reduced ? 0.135 : 0.25;
      const a = (frame.t - mark.start) / duration;
      if (a < 0 || a >= 1) continue;
      const hue = palette[(mark.cause ?? fx.dash) - fx.dash] ?? gold;
      const launch = frame.marks.findLast(
        (m) => m.kind === fx.fox && m.start <= mark.start,
      );
      const nine = launch ? launch.x === 9 : f?.nine;
      const age = (mark.start - (launch?.start ?? mark.start)) * fps;
      const hit = pounce(age, frame.ratio, 0, !!nine, reduced);
      const x = mark.x * frame.ratio;
      c.save();
      c.translate(x, mark.y);
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = (1 - a) ** 2 * (reduced ? 0.4 : 1);
      glow(0, 0, nine ? 0.39 : 0.24, hue);
      if (!reduced) {
        if (launch) {
          // Connect the actual bite tick to the victim, including high fliers.
          const nose = muzzle(hit);
          const dx = nose.x - x,
            dy = nose.y - mark.y;
          c.beginPath();
          c.moveTo(dx * (1 - a), dy * (1 - a));
          c.lineTo(-0.031, 0.034);
          c.lineTo(0.048, -0.039);
          c.fillStyle = hue;
          c.fill();
        }
        c.rotate(0.58 - 0.31 * cos(hit.u * PI));
        const extent = (nine ? 0.64 : 0.39) * (0.26 + 0.74 * ease(a * 2));
        for (const side of nine ? [-1, 0, 1] : [0]) {
          const offset = side * 0.088;
          const len = extent * (side === 0 ? 1 : 0.76);
          c.beginPath();
          c.moveTo(offset - 0.106, -len);
          c.quadraticCurveTo(offset + 0.16, 0, offset - 0.03, len * 0.67);
          c.quadraticCurveTo(offset + 0.044, 0.029, offset - 0.106, -len);
          c.fillStyle = side === 0 ? hot : hue;
          c.fill();
          c.strokeStyle = white;
          c.lineWidth = 0.005;
          c.stroke();
        }
        star(0, 0, 0.128 * (1 - a), hot, 0.24);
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
    const tip = plumeTip(f, i);
    const angle = Math.atan2(y, x);
    const nx = -sin(angle) * q * (i === brush ? 0.177 : 0.115),
      ny = Math.cos(angle) * q * (i === brush ? 0.177 : 0.115);
    c.beginPath();
    c.moveTo(0, 0);
    const px = (tip.x - f.x) / f.size + 0.34,
      py = (f.y - tip.y) / f.size - 0.02;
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
