import { clamp, ease, type canvasArt, type Mark } from "./combat-fx.ts";
import { impactHue } from "./stage-light.ts";
import { fx } from "./sim.ts";

const { sin, cos, PI, max } = Math;
const tau = 2 * PI;

// The opening seam follows the elemental fracture on the model. The two
// halves flare, then fragments peel off once the body reaches the ground.
export function breakSeal(
  c: CanvasRenderingContext2D,
  v: ReturnType<typeof canvasArt>,
  m: Mark,
  age: number,
  reduced: boolean,
) {
  const p = m.pose!;
  const boss = m.target === -6;
  if (age > 0.91 || reduced) return;
  const hue = "#" + impactHue(m).toString(16).padStart(6, "0");
  const cause = m.cause ?? m.kind;
  const vertical =
    cause === fx.shatter || cause === fx.star || cause === fx.bolt;
  const line = vertical
    ? -1.32
    : cause === fx.dash
      ? -0.13
      : m.id % 2
        ? 0.56
        : -0.56;
  const x = p.x + (boss ? 0.055 : 0.19) * ease(age * 3.7);
  const y = p.y - p.size * 0.54;
  c.save();
  c.globalCompositeOperation = "lighter";
  if (boss && age < 0.33) {
    const wind = ease(age * 9);
    const release = clamp((0.33 - age) * 5);
    c.save();
    c.translate(x, y);
    c.rotate(line);
    c.globalAlpha = release;
    // Taper the flash to a needle at both ends of the cut.
    const length = wind * 2.91 + 0.22;
    function cut(width: number, reach: number, color: string) {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(-reach, 0);
      c.quadraticCurveTo(0, -width, reach, 0);
      c.quadraticCurveTo(0, width, -reach, 0);
      c.fill();
    }
    cut(0.41 * release, length, hue + "39");
    cut(0.142 * release, length, hue + "d1");
    cut(0.048 * release, length * 0.91, "#fffded");
    v.star(0, 0, 0.43 * release, "#fff2ac", wind * 0.28);
    for (let j = 0; j < 7; j++) {
      const r = (0.25 + 0.081 * j) * length;
      const dir = j % 2 ? -1 : 1;
      const angle = 0.12 * sin(j * 5);
      v.ellipse(dir * r, angle, 0.29 * release, 0.009, hue, angle * 0.31);
    }
    c.restore();
  }
  if (boss && age > 0.37) {
    // A second impulse as the keeper lands. Trace the seal across the deck
    // and release shafts from the fragmenting core before the soul returns.
    const f = clamp((age - 0.37) / 0.54);
    const strength = sin(PI * f);
    c.save();
    c.translate(x, 0);
    c.globalAlpha = 0.61 * strength;
    c.save();
    c.scale(1, 0.17);
    const r = 0.18 + 1.59 * ease(f);
    v.glow(0, 0, r, hue);
    for (let i = 0; i < 8; i++) {
      const theta = (i * tau) / 8 + f * 0.72;
      v.ring(0, 0, r, hue, 0.036, theta, 0.68);
      v.ring(0, 0, r * 0.97, "#fff5bd", 0.018, theta, 0.5);
      v.star(r * cos(theta), r * sin(theta), 0.105, "#fff3bb");
    }
    c.restore();
    c.translate(0, -p.size * (0.354 + 0.22 * f));
    c.globalAlpha = 0.69 * strength;
    v.glow(0, 0, 1.08 * strength, hue);
    for (let j = 0; j < 13; j++) {
      const a = j * 2.41 - 0.24 * f;
      const r = (0.43 + 0.91 * sin(j * 83) ** 2) * ease(f * 1.64);
      const dx = cos(a) * r,
        dy = -Math.abs(sin(a) * r);
      c.fillStyle = j % 3 ? hue + "78" : "#ffeed899";
      c.beginPath();
      c.moveTo(0.33 * dx, 0.33 * dy);
      c.lineTo(dx, dy);
      c.lineTo(0.53 * dx + 0.086 * dy, 0.53 * dy - 0.086 * dx);
      c.fill();
    }
    c.restore();
  }
  const flight = clamp((age - (boss ? 0.33 : 0.19)) / (boss ? 0.58 : 0.43));
  if (flight > 0 && flight < 1) {
    const count = boss ? 38 : m.order > 1 ? 5 : 9;
    const force = (boss ? 1.58 : 0.79) * ease(flight);
    const release = sin(PI * flight);
    for (let j = 0; j < count; j++) {
      const theta = j * 2.399 + m.id * 0.741;
      const radius = force * (0.54 + 0.4 * cos(j * 3.3));
      const px = x + radius * cos(theta) + (boss ? 0 : 0.16 * flight);
      const py =
        (boss ? -0.47 : y) +
        radius * 0.63 * sin(theta) -
        flight * (boss ? 1.27 : 0.51) +
        0.35 * flight * flight;
      const size = (0.011 + 0.009 * cos(j * 5)) * max(0.2, release);
      c.globalAlpha = release;
      if (!(j % 4)) v.glow(px, py, size * 5, hue);
      v.ellipse(
        px,
        py,
        size * 1.73,
        size * 0.52,
        j % 4 ? hue : "#fff8ca",
        theta + age * 3.7,
      );
    }
  }
  c.restore();
}
