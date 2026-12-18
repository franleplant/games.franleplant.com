import type { View } from "./view.ts";
import { type Fight, type Point, clamp } from "./combat.ts";

const tau = Math.PI * 2;
export function drawWarnings(v: View, f: Fight, pointer?: Point) {
  const { width: w, height: h, ctx: c } = v;
  c.clearRect(0, 0, w, h);
  c.save();
  c.lineJoin = "round";
  c.lineCap = "round";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const ring = (p: Point, r: number, color: string, width: number, frac = 1) => {
    c.beginPath();
    c.arc(p.x, p.z, r, -tau / 4, tau * (frac - 0.25));
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  const line = (points: Point[], color: string, width: number) => {
    c.beginPath();
    for (const p of points) c.lineTo(p.x, p.z);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  const label = (s: string, p: Point, color: string, size: number) => {
    c.font = "800 " + size + "px Barlow,sans-serif";
    c.lineWidth = 3;
    c.strokeStyle = "#100c18";
    c.strokeText(s, p.x, p.z);
    c.fillStyle = color;
    c.fillText(s, p.x, p.z);
  };
  const hero = v.screen(f.hero, 1);
  const px = v.pixels(f.hero);
  if (f.focus) {
    c.fillStyle = "#000e205c";
    c.fillRect(0, 0, w, h);
    ring(hero, px * 1.42, "#150c12", 6);
    ring(hero, px * 1.42, "#fff4d8", 3, 1 - f.focus / f.focusTime);
  }
  if (f.hero.hurt > 0) {
    const vignette = c.createRadialGradient(
      w / 2,
      h / 2,
      h * 0.13,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.56,
    );
    vignette.addColorStop(0, "transparent");
    vignette.addColorStop(1, "rgba(255,0,0," + f.hero.hurt * 2.5 + ")");
    c.fillStyle = vignette;
    c.fillRect(0, 0, w, h);
  }
  for (const echo of f.echoes) {
    const t = clamp(echo.time / echo.delay, 0, 1);
    const path = echo.path.map((p) => v.screen(p, 0.12));
    const last = path.at(-1)!;
    c.globalAlpha = echo.fired ? clamp(1 - (echo.time - echo.delay) / 0.32, 0, 1) : 1;
    line(path, "#ab3eff4f", px * 1.36);
    line(path, echo.fired ? "white" : "#c578fa", echo.fired ? 7 : 2);
    c.setLineDash([8, 16]);
    c.lineDashOffset = -echo.time * 118;
    line(path, "#fff0ff", 2);
    c.setLineDash([]);
    if (echo.prediction) {
      const end = v.screen(echo.prediction, 0.12);
      line([last, end], "#f84dc652", px * 1.36);
      c.setLineDash([5, 6]);
      line([last, end], "#ff7ed5", 3);
      c.setLineDash([]);
      label("PREDICTED", end, "#ffaddf", 12);
    }
    if (!echo.fired) {
      const now = echo.delay - echo.time <= 0.27;
      ring(last, px * (1.74 - t), now ? "#fff7ce" : "#df91ff", now ? 6 : 3);
      if (f.inPath(echo, f.hero))
        label(
          now ? "DASH!" : "EVADE",
          { x: last.x, z: last.z + px + 12 },
          now ? "#fff6a6" : "#f5baff",
          14,
        );
    }
    c.globalAlpha = 1;
  }
  const point = v.screen(f.hero, 0.09);
  c.beginPath();
  c.ellipse(point.x, point.z, px * 0.92, px * 0.54, 0, 0, tau);
  c.strokeStyle = f.hero.inv > 0 ? "#ffe7a1" : "#ff4729";
  c.lineWidth = 2;
  c.stroke();
  for (const u of f.units) {
    const p = v.center(u),
      s = v.pixels(u);
    const r = s * (u.kind === "god" ? 1.67 : u.kind === "guard" ? 1.19 : 1);
    if (u.wind > 0) {
      const start = v.screen(u, 0.38);
      const length = u.kind === "guard" ? 5.5 : u.kind === "eye" ? 20 : 3.4;
      const end = v.screen(
        { x: u.x + Math.sin(u.face) * length, z: u.z + Math.cos(u.face) * length },
        0.38,
      );
      if (u.kind !== "god") {
        line([start, end], "#26e4ff42", u.kind === "eye" ? 9 : s * 1.2);
        line([start, end], "#8cffff", 1.4);
      } else ring(start, s * 2.4, "#ffb135", 4);
      ring(p, r, "#ff953a", 3, 1 - u.wind);
    }
    if (u.kind === "guard") {
      for (let i = 0; i < 2; i++)
        line(
          [
            { x: p.x - 14 + 15 * i, z: p.z - r },
            { x: p.x - 4 + 15 * i, z: p.z - r },
          ],
          u.hp > i ? "#ffbc56" : "#15171a",
          4,
        );
    }
    const mark = f.marks.indexOf(u.id);
    if (mark < 0 && (f.focus || (!f.run.stage && !f.run.kills))) {
      const a = Math.max(17, r * 0.92);
      for (let i = 0; i < 4; i++) {
        const x = i % 2 ? 1 : -1,
          y = i < 2 ? 1 : -1;
        line(
          [
            { x: p.x + a * x * 0.63, z: p.z + a * y },
            { x: p.x + a * x, z: p.z + a * y },
            { x: p.x + a * x, z: p.z + a * y * 0.63 },
          ],
          "#d4fcffcc",
          1.6,
        );
      }
    }
  }
  if (f.dash) {
    const path = [...f.trail.map((p) => v.screen(p, 0.95)), hero];
    line(path, "#ff120855", px * 0.64);
    line(path, "#ff4622", px * 0.22);
    line(path, "#fff4d5", px * 0.07);
  }
  const marks = f.marks.map((id) => f.units.find((u) => u.id === id)!).filter(Boolean);
  if (marks.length || f.focus) {
    const path = [hero, ...marks.map((u) => v.center(u))];
    if (f.focus && pointer) path.push(pointer);
    line(path, "#fc311693", 6);
    line(path, "#fff5e9", 1.65);
    marks.forEach((u, i) => {
      const p = v.center(u);
      const r = Math.max(20, v.pixels(u) * (u.kind === "god" ? 1.57 : 1));
      ring(p, r, "#e82b17", 4);
      ring(p, r + 4, "#fff1da", 1);
      c.beginPath();
      c.arc(p.x, p.z - r, 12, 0, tau);
      c.fillStyle = "#e32711";
      c.fill();
      if (i === marks.length - 1 && marks.length === Math.min(f.capacity, f.units.length))
        ring(p, r + 7, "#ffb441", 2);
      label(String(i + 1 + f.strikes * Number(!!f.dash)), { x: p.x, z: p.z - r }, "white", 15);
    });
  }
  c.globalCompositeOperation = "lighter";
  for (const b of f.bolts) {
    const p = v.screen(b, 0.94),
      r = v.pixels(b) * 0.205;
    const tail = v.screen({ x: b.x - b.vx * 0.09, z: b.z - b.vz * 0.09 }, 0.94);
    line([p, tail], "#008eff8a", r * 3.1);
    line([p, tail], "#09d9ff", r * 1.41);
    ring(p, r, "#b8ffff", r);
  }
  c.restore();
}
