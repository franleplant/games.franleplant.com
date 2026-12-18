import { origin, radius } from "./memory.ts";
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
    const top = hero.z < h / 2 ? 0 : h;
    const edge = c.createLinearGradient(0, top, 0, top === 0 ? h * 0.26 : h * 0.74);
    edge.addColorStop(0, "rgba(255,39,10," + f.hero.hurt * 1.85 + ")");
    edge.addColorStop(1, "transparent");
    c.fillStyle = edge;
    c.fillRect(0, 0, w, h);
  }
  for (const r of f.rifts) {
    const path = [v.screen(r.a, 0.11), v.screen(r.b, 0.11)];
    const t = clamp(r.time / 1.15, 0, 1);
    c.globalAlpha = r.fired ? clamp(1 - (r.time - 1.15) / 0.29, 0, 1) : 1;
    line(path, "#ff642253", px * 1.45);
    line(path, r.fired ? "#fff3ae" : "#ff9628", r.fired ? px * 0.82 : 1 + t * 3);
    if (!r.fired) {
      c.setLineDash([13, 11]);
      c.lineDashOffset = -r.time * 85;
      line(path, "#fffabe", 1.5);
      c.setLineDash([]);
    }
  }
  c.globalAlpha = 1;
  const threat = f.threat;
  const cue =
    threat ?? f.echoes.find((e) => !e.harmless && !e.fired && !e.counter && f.inPath(e, f.hero));
  for (const echo of f.echoes) {
    const t = clamp(echo.time / echo.delay, 0, 1);
    const path = echo.path.map((p) => v.screen(p, 0.12));
    const last = path.at(-1)!;
    if (echo.harmless) {
      line(path, "#88ddff53", 2);
      continue;
    }
    c.globalAlpha = echo.fired ? clamp(1 - (echo.time - echo.delay) / 0.32, 0, 1) : 1;
    line(path, echo.counter ? "#ffb82780" : echo.sealed ? "#fc1e395a" : "#ab3eff4f", px * 1.36);
    line(
      path,
      echo.counter ? "#ffdf70" : echo.fired ? "white" : echo.sealed ? "#ff283f" : "#c578fa",
      echo.fired ? 7 : 2,
    );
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
    if (!echo.fired && !echo.counter) {
      const now = f.canReverse(echo);
      ring(
        last,
        px * (1.74 - t),
        now ? "#fff7ce" : echo.sealed ? "#ff3a50" : "#df91ff",
        now ? 6 : 3,
      );
      if (cue === echo)
        label(
          now
            ? "DASH NOW"
            : echo.crossing
              ? f.inPath(echo, f.hero)
                ? "WAIT FOR WHITE"
                : "RETURN TO RED"
              : "EVADE",
          { x: clamp(hero.x, 65, w - 65), z: Math.min(h - 88, hero.z + px * 1.29 + 16) },
          now ? "#fff6a6" : echo.sealed ? "#ff8899" : "#f5baff",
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
    if (u.breach !== undefined) {
      const q = v.screen(u, 0.06),
        core = v.screen(origin, 0.06);
      const tint = u.breach < 1.45 ? "#ff4552" : "#ffd675";
      const b = Math.min(0.93, radius / Math.max(0.001, Math.hypot(u.x, u.z)));
      const end = { x: q.x + (core.x - q.x) * (1 - b), z: q.z + (core.z - q.z) * (1 - b) };
      c.setLineDash([4, 9]);
      c.lineDashOffset = -f.time * 46;
      line([q, end], tint + "a8", 1.5);
      c.setLineDash([]);
      if (u.breach < 1.65) ring(p, r, tint, 2.5, 1 - u.breach / 1.65);
    }
    if (u.wind > 0) {
      if (u.kind === "god" || u.kind === "eye") {
        for (const ray of f.volley(u)) {
          const sample = (d: number) =>
            v.screen({ x: u.x + Math.sin(ray.angle) * d, z: u.z + Math.cos(ray.angle) * d }, 0.94);
          const boss = u.kind === "god",
            inner = boss ? 1.32 : 0.29;
          const end = boss ? (ray.speed < 4 ? 2.68 : 3.75) : 13;
          const path = [sample(inner), sample(end)];
          line(path, boss ? "#ffad3445" : "#14cffe40", boss ? 4 : 6);
          line(path, boss ? "#ffce74" : "#8fffff", 1.25);
          if (boss) line([sample(end - 0.21), sample(end)], "#fffabc", 3);
        }
      } else {
        const length = u.kind === "guard" ? 5.5 : 3.4;
        const p = [
          v.screen(u, 0.18),
          v.screen(
            { x: u.x + Math.sin(u.face) * length, z: u.z + Math.cos(u.face) * length },
            0.18,
          ),
        ];
        line(p, "#26e4ff39", s * (u.kind === "guard" ? 2.4 : 1.65));
        line(p, "#aafcff", 1.45);
      }
      if (u.kind !== "god") ring(p, r, "#ff953a", 2, 1 - u.wind);
    }
    if (u.kind === "god" && f.shielded) {
      ring(p, r * 1.28, "#ff487ec2", 3);
      ring(p, r * 1.33, "#ff7ebd94", 1);
      for (const other of f.units)
        if (other.kind === "mirror") {
          c.setLineDash([3, 8]);
          c.lineDashOffset = -f.time * 26;
          line([p, v.center(other)], "#ff69a9", 2);
          c.setLineDash([]);
        }
    }
    if (u.kind === "guard" || u.kind === "mirror") {
      for (let i = 0; i < u.max; i++)
        line(
          [
            { x: p.x - 14 + 15 * i, z: p.z - r },
            { x: p.x - 4 + 15 * i, z: p.z - r },
          ],
          u.hp > i ? (u.kind === "mirror" ? "#ff4484" : "#ffbc56") : "#15171a",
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
    line(path, "#ff120844", px * 0.43);
    line(path, "#ff4622", px * 0.115);
    line(path, "#fff4d5", px * 0.07);
  }
  const marks = f.marks.map((id) => f.units.find((u) => u.id === id)!).filter(Boolean);
  if (marks.length || f.focus) {
    const path = [hero, ...marks.map((u) => v.center(u))];
    if (f.focus && pointer) path.push(pointer);
    line(path, f.memory ? "#ffba337e" : "#fc311693", 6);
    line(path, "#fff5e9", 1.65);
    if (f.memory) {
      const chain = [f.hero, ...marks];
      for (let i = 1; i < chain.length; i++)
        if (f.crosses([chain[i - 1], chain[i]])) {
          const warning = path.slice(i - 1, i + 1);
          line(warning, "#ff1246bb", 8);
          c.setLineDash([4, 7]);
          line(warning, "#ffebbe", 2);
          c.setLineDash([]);
        }
    }
    marks.forEach((u, i) => {
      const p = v.center(u);
      const r = Math.max(20, v.pixels(u) * (u.kind === "god" ? 1.57 : 1));
      ring(p, r, "#311915d9", 5);
      ring(p, r, "#ff4927", 2.7);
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
  if (f.memory && (f.risking || threat)) {
    const p = v.screen(origin, 1.7);
    label("AT RISK", { x: p.x, z: p.z - 11 }, "#ffe3bd", 12);
  }
  c.globalCompositeOperation = "lighter";
  for (const b of f.bolts) {
    const p = v.screen(b, 0.94),
      r = v.pixels(b) * (w < h ? 0.155 : 0.19);
    const tail = v.screen({ x: b.x - b.vx * 0.09, z: b.z - b.vz * 0.09 }, 0.94);
    line([p, tail], "#008eff72", r * 2.47);
    line([p, tail], "#09d9ff", r * 1.41);
    ring(p, r, "#b8ffff", r);
  }
  c.globalCompositeOperation = "source-over";
  if (!f.dash && (f.boss || f.bolts.length || w < h)) {
    const p = v.screen(f.hero, 2.54);
    const marker = [{ x: p.x - 7, z: p.z - 6 }, p, { x: p.x + 7, z: p.z - 6 }];
    line(marker, "#230e12", 6);
    line(marker, "#fff4cb", 2.9);
  }
  c.restore();
}
