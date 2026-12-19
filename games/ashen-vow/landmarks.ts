import { type canvasArt } from "./combat-fx.ts";

const { min, max, sin, cos, PI } = Math;
const tau = PI * 2;

// The dragon's eye, the pair of masks and the eclipse each have a different
// vanishing point. Pan around those points, keeping the landmarks below the
// phone's boss gauge and above the moving silhouettes.
export function landmark(
  c: CanvasRenderingContext2D,
  bg: HTMLImageElement,
  area: number,
  w: number,
  h: number,
  scroll: number,
  t: number,
  { glow, star }: ReturnType<typeof canvasArt>,
) {
  const portrait = w < h;
  const anchor = area === 6 ? 0.535 : area === 7 ? 0.356 : 0.641;
  const skyH = max(h * (portrait ? 0.542 : 0.674), (w * bg.height) / bg.width);
  const skyW = (skyH * bg.width) / bg.height;
  const drift = 0.047 * sin(scroll * 0.00072);
  const left = -max(0, min(skyW - w, skyW * anchor - w * (0.5 + drift)));
  const top =
    (portrait
      ? area === 7
        ? 0.161
        : area === 8 && w / h > 0.53
          ? 0.238
          : 0.202
      : area === 7
        ? 0.035
        : 0.113) * h;
  // Hide the top edge under a soft falloff behind the status panel.
  c.fillStyle = "#090b1a";
  c.fillRect(0, 0, w, top + 1);
  c.drawImage(bg, left, top, skyW, skyH);
  const shadow = c.createLinearGradient(0, top, 0, top + 0.118 * h);
  shadow.addColorStop(0, "#090b1a");
  shadow.addColorStop(1, "#090b1a00");
  c.fillStyle = shadow;
  c.fillRect(0, top, w, 0.12 * h);
  c.save();
  c.globalCompositeOperation = "lighter";
  c.translate(left, top);
  c.scale(skyW, skyW);
  if (area === 6) {
    // Eye and shrine lamps flicker out of sync through blowing ice.
    const breath = 0.5 + 0.5 * cos(t * 1.5);
    c.globalAlpha = 0.7 + breath * 0.28;
    glow(0.606, 0.144, 0.017 + breath * 0.005, "#ff9c21");
    star(0.606, 0.144, 0.0073 + breath * 0.004, "#ffffba");
    for (let j = 0; j < 9; j++) {
      const phase = 0.5 + 0.5 * sin(j * 83 + t * 4);
      c.globalAlpha = 0.29 + 0.41 * phase;
      glow(
        0.349 + 0.011 * j,
        0.21 + 0.005 * sin(1.46 * j) + 0.003 * j,
        0.006 + 0.004 * phase,
        "#ffaf4b",
      );
    }
  } else if (area === 7) {
    // Floating lanterns and broken specular streaks below them.
    for (let i = 0; i < 11; i++) {
      const x = 0.365 + 0.059 * (i - 5) + 0.011 * cos(i + t * 0.19);
      const y = 0.35 - 0.023 * cos(5 * i + t * 0.39) - 0.047 * (i % 3);
      const r = 0.0032 + 0.0014 * sin(i * 56);
      c.globalAlpha = 0.78 + 0.12 * cos(i + t * 3.2);
      c.fillStyle = "#ff8d36";
      c.fillRect(x - r, y - r * 1.4, r * 2, r * 2.9);
      glow(x, y, r * 4, "#ff6a35");
      c.globalAlpha = 0.57;
      for (let j = 0; j < 6; j++) {
        const z = t * 0.63 + j * 0.78;
        c.fillRect(
          x - r + r * cos(z),
          0.376 + j * 0.004 + r * sin(z),
          r * (2 + cos(3 * z)),
          0.0015,
        );
      }
    }
  } else {
    // The black disk stays opaque. The arcs follow its painted hot edge.
    c.translate(0.639, 0.112);
    for (let i = 0; i < 12; i++) {
      const theta = i * 2.391 + t * 0.065;
      const radius = 0.064 + 0.0015 * sin(theta * 8 + t * 0.8);
      const intensity = 0.55 + 0.45 * sin(i * 2.37 + t * 0.83);
      const x = radius * cos(theta),
        y = radius * sin(theta);
      c.globalAlpha = 0.33 + 0.58 * intensity;
      glow(x, y, 0.014 + 0.009 * intensity, "#ff4511");
      c.lineWidth = 0.0007 + intensity * 0.001;
      c.strokeStyle = "#ffc238";
      c.beginPath();
      c.arc(0, 0, radius, theta, theta + tau * 0.033);
      c.stroke();
    }
  }
  c.restore();
}
