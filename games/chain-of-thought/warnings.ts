import { origin, radius } from "./memory.ts";
import { slamRadius } from "./fox.ts";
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
          {
            x: clamp(hero.x, 65, w - 65),
            z: Math.min(h - 88, hero.z + px * 1.29 + 16),
          },
          now ? "#fff6a6" : echo.sealed ? "#ff8899" : "#f5baff",
          14,
        );
    }
    c.globalAlpha = 1;
  }
  if (f.storm?.head.hp) {
    const dragon = f.storm;
    const crown = v.center(dragon.head);
    if (dragon.shielded) {
      const r = v.pixels(dragon.head) * (1.82 + 0.07 * Math.sin(dragon.age * 9));
      c.save();
      ring(crown, r, "#138faaa8", 9);
      c.fillStyle = "#50edff2b";
      c.fill();
      c.setLineDash([r * 0.27, r * 0.06]);
      c.lineDashOffset = dragon.age * 48;
      ring(crown, r, "#aaffff", 2);
      c.setLineDash([1.5, 9]);
      c.lineDashOffset = -dragon.age * 62;
      ring(crown, r + 6, "#70faff", 4);
      c.restore();
    }
    for (const ray of dragon.shots) {
      const t = Math.min(1, ray.time / ray.delay);
      const gold = !ray.bolt && f.canParry;
      const tint = gold ? "#ffe977" : ray.bolt ? "#fc4e39" : "#67fafa";
      const start = v.screen(ray.from, 0.08),
        end = v.screen(ray.to, 0.08);
      const radius = v.pixels(ray.from) * ray.radius;
      const life = ray.time - ray.delay;
      c.globalAlpha = ray.fired ? Math.max(0, 1 - life / 0.32) : 1;
      if (ray.bolt) {
        const loop = Array.from({ length: 49 }, (_, i) => {
          const a = (i * tau) / 48;
          return v.screen(
            {
              x: ray.from.x + Math.sin(a) * ray.radius,
              z: ray.from.z + Math.cos(a) * ray.radius,
            },
            0.08,
          );
        });
        line(loop, tint + "6b", 7);
        c.fillStyle = tint + "4a";
        c.fill();
        line(loop.slice(0, Math.ceil(49 * t)), tint, 3);
        if (ray.fired) {
          const top = v.screen(ray.from, 22);
          const arc = Array.from({ length: 25 }, (_, i) => ({
            x:
              start.x +
              Math.sin(i * 24 + f.time * 40) * radius * 0.33 * Math.sin((Math.PI * i) / 24),
            z: start.z + ((top.z - start.z) * i) / 24,
          }));
          line(arc, tint, 11);
          line(arc, "white", 5);
        }
      } else {
        const x = ray.to.x - ray.from.x,
          z = ray.to.z - ray.from.z,
          d = Math.hypot(x, z);
        const edge = (s: number, p: Point) =>
          v.screen(
            {
              x: p.x + (s * ray.radius * z) / d,
              z: p.z - (s * ray.radius * x) / d,
            },
            0.08,
          );
        const ribbon = [edge(1, ray.from), edge(1, ray.to), edge(-1, ray.to), edge(-1, ray.from)];
        line(ribbon, tint + "a1", 2);
        c.fillStyle = tint + (gold ? "77" : "36");
        c.fill();
        if (ray.fired) {
          const arc = Array.from({ length: 49 }, (_, i) => {
            const a = i / 48,
              b = 0.21 * Math.sin(i * 34 + f.time * 51);
            return v.screen(
              { x: ray.from.x + x * a + b, z: ray.from.z + z * a },
              Math.max(0.07, 1.75 - 7 * a),
            );
          });
          c.shadowBlur = 22;
          c.shadowColor = "#18eeff";
          line(arc, tint, radius * 1.34);
          line(arc, "white", radius * 0.42);
          c.shadowBlur = 0;
        } else {
          c.setLineDash([10, 13]);
          c.lineDashOffset = -dragon.age * 68;
          line([start, end], tint, 1 + t * 4);
          c.setLineDash([]);
          ring(crown, v.pixels(dragon.head) * (1.99 - t * 0.57), gold ? "white" : tint, 3, t);
        }
      }
    }
    c.globalAlpha = 1;
    for (const u of dragon.nodes) {
      const p = v.center(u),
        s = v.pixels(u);
      if (u.id === dragon.guarded) {
        label("LOCKED", { x: p.x, z: p.z + s + 14 }, "#ffb9f2", 12);
      } else if (!dragon.shielded && !f.focus && !f.dash && !dragon.charge && !dragon.exposed) {
        const path = [p, crown];
        c.setLineDash([2, 11]);
        c.lineDashOffset = -dragon.age * 30;
        line(path, "#ffec9b97", 2);
        c.setLineDash([]);
      }
    }
  }
  // Brush the marker onto the plane of the floor. Keep the facing edge
  // bright, with a gap behind the ankles so it doesn't cover the costume.
  const groundArc = (
    unit: Point,
    radius: number,
    start: number,
    sweep: number,
    color: string,
    width: number,
  ) => {
    c.beginPath();
    for (let i = 0; i <= 34; i++) {
      const t = i / 34,
        a = start + t * sweep;
      const q = v.screen(
        { x: unit.x + Math.sin(a) * radius, z: unit.z + Math.cos(a) * radius },
        0.061,
      );
      c.lineTo(q.x, q.z);
    }
    for (let i = 34; i >= 0; i--) {
      const t = i / 34,
        a = start + t * sweep;
      const r = radius - width * (0.04 + Math.pow(Math.sin(Math.PI * t), 0.85));
      const q = v.screen({ x: unit.x + Math.sin(a) * r, z: unit.z + Math.cos(a) * r }, 0.061);
      c.lineTo(q.x, q.z);
    }
    c.fillStyle = color;
    c.fill();
  };
  const facing = Math.atan2(v.camera.position.x - v.aim.x, v.camera.position.z - v.aim.z);
  const leap = f.fox?.danger;
  const parry = f.canParry;
  if (leap) {
    const at = leap.to;
    const t = clamp(leap.progress / 0.89, 0, 1);
    // All rings share the actual, fixed hit radius. The ivory brush catches
    // the scarlet rim at the instant the descending blade touches down.
    const floor = (a: number, scale: number) =>
      v.screen(
        {
          x: at.x + Math.sin(a) * slamRadius * scale,
          z: at.z + Math.cos(a) * slamRadius * scale,
        },
        0.05,
      );
    const disc = (scale: number) => {
      c.beginPath();
      for (let i = 0; i <= 52; i++) {
        const p = floor((i * tau) / 52, scale);
        c.lineTo(p.x, p.z);
      }
      c.closePath();
    };
    c.save();
    if (t === 1) c.globalAlpha = clamp((1 - leap.progress) / 0.11, 0, 1);
    disc(1);
    c.fillStyle = "#df02273d";
    c.fill();
    c.strokeStyle = "#570116dc";
    c.lineWidth = 6.5;
    c.stroke();
    c.strokeStyle = "#ff1939";
    c.lineWidth = 3.4;
    c.stroke();
    for (let i = 0; i < 3; i++) {
      const a = (i * tau) / 3 + t * 1.07;
      groundArc(at, slamRadius, a, 2.12, "#ff132e99", 0.57);
      groundArc(at, slamRadius * 0.985, a, 1.7, "#ff9284", 0.056);
      groundArc(at, slamRadius * (0.24 + 0.76 * t), a + 0.22, 2.04, "#fff3d4", 0.078 + 0.044 * t);
    }
    // Staggered points of the crest lean inwards to frame the landing site.
    c.fillStyle = "#ffe0bd";
    c.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12 + facing;
      const k = i % 3 ? 0.028 : 0.058;
      const left = floor(a - k, 0.99),
        tip = floor(a + 0.07, 0.99 - k * 3.1),
        right = floor(a + k, 0.99);
      c.moveTo(left.x, left.z);
      c.lineTo(tip.x, tip.z);
      c.lineTo(right.x, right.z);
    }
    c.fill();
    c.restore();
  }
  if (!f.dash) {
    const hue = parry ? "#ffdf58" : f.hero.inv > 0 ? "#fff5ce" : "#ff4926";
    groundArc(f.hero, 0.93, facing - 1.81, 3.73, "#42120f9c", 0.135);
    groundArc(f.hero, 0.91, facing - 1.78, 3.78, hue, parry ? 0.15 : 0.091);
    groundArc(f.hero, 1.005, facing - 0.61, 2.44, parry ? "#fff8b8" : "#ffaf71cc", 0.032);
  }
  for (const u of f.units) {
    const p = v.center(u),
      s = v.pixels(u);
    const r = s * (u.kind === "god" ? 1.67 : u.kind === "guard" ? 1.19 : 1);
    if (u.breach !== undefined) {
      const q = v.screen(u, 0.06),
        core = v.screen(origin, 0.06);
      const tint = u.breach < 1.45 ? "#ff4552" : "#ffd675";
      const b = Math.min(0.93, radius / Math.max(0.001, Math.hypot(u.x, u.z)));
      const end = {
        x: q.x + (core.x - q.x) * (1 - b),
        z: q.z + (core.z - q.z) * (1 - b),
      };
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
            v.screen(
              {
                x: u.x + Math.sin(ray.angle) * d,
                z: u.z + Math.cos(ray.angle) * d,
              },
              0.94,
            );
          const boss = u.kind === "god",
            inner = boss ? 1.32 : 0.29;
          const end = boss ? (ray.speed < 4 ? 2.68 : 3.75) : 13;
          const path = [sample(inner), sample(end)];
          line(path, boss ? "#ffad3445" : "#14cffe40", boss ? 4 : 6);
          line(path, boss ? "#ffce74" : "#8fffff", 1.25);
          if (boss) line([sample(end - 0.21), sample(end)], "#fffabc", 3);
        }
      } else {
        // Project the full painted lane onto the roof. A screen-space stroke
        // would blanket the swords at a low angle and miss a foreshortened target.
        const length = f.reach(u);
        const end = f.limit({
          x: u.x + Math.sin(u.face) * length,
          z: u.z + Math.cos(u.face) * length,
        });
        const dx = end.x - u.x,
          dz = end.z - u.z;
        const scale = f.bladeRadius(u) / Math.max(0.001, Math.hypot(dx, dz));
        const point = (t: number, side = 0) =>
          v.screen(
            {
              x: u.x + dx * t + dz * scale * side,
              z: u.z + dz * t - dx * scale * side,
            },
            0.062,
          );
        const ready = f.parryCooldown <= 0 && f.parryable(u);
        const hue = ready ? "#ffcc36" : u.kind === "duelist" ? "#da91ff" : "#47dfff";
        const from = point(0);
        const to = point(1);
        const lane = c.createLinearGradient(from.x, from.z, to.x, to.z);
        lane.addColorStop(0, hue + "0b");
        lane.addColorStop(0.37, hue + (ready ? "73" : "55"));
        lane.addColorStop(1, hue + "13");
        c.fillStyle = lane;
        c.beginPath();
        const cap = (origin: number, sign: number) => {
          for (let i = 0; i <= 12; i++) {
            const a = (i * Math.PI) / 12;
            const p = point(origin + sign * scale * Math.sin(a), sign * Math.cos(a));
            c.lineTo(p.x, p.z);
          }
        };
        cap(1, 1);
        cap(0, -1);
        c.fill();
        const progress = clamp(1 - u.wind / 0.83, 0, 1);
        for (const side of [1, -1]) {
          line([point(0.05, side), point(1, side)], hue + "bd", 1.25);
          line([point(0.15, side * 0.87), point(0.75, side * 0.97)], hue + "80", 1);
          line(
            [point(progress * 0.49, side), point(progress, side)],
            ready ? "#ffef9d" : "#ffdad297",
            2,
          );
        }
        line([from, to], ready ? "#fff4c5" : hue + "e5", ready ? 2.7 : 1.6);
        for (let i = 0; i < 2; i++) {
          const front = 0.21 + progress * 0.72 - i * 0.113;
          line(
            [point(front - 0.082, 0.48), point(front), point(front - 0.082, -0.48)],
            ready ? "#fff5c4" : "#ffd4bdad",
            ready ? 2.6 : 1.7,
          );
        }
      }
      if (u.kind !== "god" && u.kind !== "duelist") ring(p, r, "#ff953a", 2, 1 - u.wind);
    }
    if (u.kind === "duelist" && u.stun) {
      const window = f.run.assist ? 2.35 : f.fox ? (f.secondPhase ? 1.32 : 1.6) : 1.8;
      groundArc(u, 1.16, facing - 1.17, 5.92 * Math.min(1, u.stun / window), "#ffd375", 0.102);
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
    if (mark < 0 && f.focus) {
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
  if (
    f.dash &&
    (f.trail.length > 1 ||
      Math.hypot(f.dash.to.x - f.dash.from.x, f.dash.to.z - f.dash.from.z) > 2.1)
  ) {
    const path = [...f.trail.map((p) => v.screen(p, 0.95)), hero];
    line(path, "#ff120844", px * 0.43);
    line(path, "#ff4622", px * 0.115);
    line(path, "#fff4d5", px * 0.07);
  }
  const marks = f.marks.map((id) => f.units.find((u) => u.id === id)!).filter(Boolean);
  if (f.focus || (marks.length && f.trail.length + marks.length > 2)) {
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
  if (!f.dash && !parry && (f.boss || f.bolts.length || w < h)) {
    const p = v.screen(f.hero, 2.91);
    const marker = [{ x: p.x - 7, z: p.z - 6 }, p, { x: p.x + 7, z: p.z - 6 }];
    line(marker, "#230e12", 6);
    line(marker, "#fff4cb", 2.9);
  }
  if (parry) {
    // Open at the sword hand and hat. The paired arcs are a readable cue
    // even on a small screen or when the gold lane points into the camera.
    const reach = clamp(Math.abs(px) * 0.94, 33, Math.min(w, h) * 0.152);
    c.save();
    c.translate(hero.x, hero.z);
    c.rotate(-0.19);
    const stroke = (a: number, sweep: number, radius: number, color: string, width: number) => {
      c.beginPath();
      c.arc(0, 0, radius, a, a + sweep);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    };
    for (let i = 0; i < 2; i++) {
      c.rotate(Math.PI);
      stroke(-0.99, 1.89, reach, "#8e4609b8", 6);
      stroke(-0.99, 1.89, reach, "#ffda3f", 4);
      stroke(-0.67, 1.59, reach * 1.105, "#fff3a9", 1.45);
      c.fillStyle = "#fff9c2";
      c.beginPath();
      c.moveTo(reach * 0.78, 0);
      c.lineTo(reach * 1.06, 5);
      c.lineTo(reach * 1.48, 0);
      c.lineTo(reach * 1.06, -5);
      c.fill();
    }
    c.restore();
  }
  c.restore();
}
