import { Vector3 } from "three";
import { chargeVisible, primaryCue } from "./rhythm.ts";
import { origin, radius } from "./memory.ts";
import { large as enlarged, reduced } from "./accessibility.ts";

import type { View } from "./view.ts";
import { type Fight, type Point, type Unit, clamp } from "./combat.ts";

const tau = Math.PI * 2;
const head = new Vector3();
const socket = new Vector3();

// Use the same projected position for painting and direct swipes. Players
// can end a swipe on either the hanging chime or the knot underneath it.
export function chimeAnchor(v: View, { target, x: side }: { target: Unit; x: number }) {
  const p = v.center(target);
  const radius = v.pixels(target);
  const size = clamp(v.width / 810, 1, 1.35) * (enlarged ? 1.14 : 1);
  const x = clamp(p.x + side * (radius + 13), size * 20, v.width - size * 20);
  return { x, z: Math.max(size * 24, p.z - radius - size * 10), size, side };
}

function drawChime(v: View, spot: ReturnType<typeof chimeAnchor>, locked: boolean, time: number) {
  const c = v.ctx;
  const { x, z, size, side } = spot;
  c.save();
  c.translate(x, z);
  c.scale(size, size);
  if (!reduced) c.rotate(Math.sin(time * 8) * (locked ? 0.19 : 0.07));
  c.strokeStyle = "#281308";
  c.lineWidth = 3;
  c.fillStyle = locked ? "#92ffe2" : "#f74421";
  c.beginPath();
  c.moveTo(-2, 4);
  c.lineTo(3, 4);
  c.lineTo(-side * 5 + 3, 16);
  c.lineTo(-side * 9, 20);
  c.closePath();
  c.stroke();
  c.fill();
  const brass = c.createLinearGradient(-12, 0, 12, 0);
  brass.addColorStop(0, "#d37913");
  brass.addColorStop(0.34, "#fffec9");
  brass.addColorStop(0.57, "#ffe379");
  brass.addColorStop(1, "#fa9e19");
  c.fillStyle = brass;
  c.beginPath();
  c.arc(0, -11, 2.5, 0, tau);
  c.moveTo(-12, 6);
  c.bezierCurveTo(-6, 0, -12, -9, 0, -10);
  c.bezierCurveTo(12, -9, 6, 0, 12, 6);
  c.quadraticCurveTo(0, 9, -12, 6);
  c.stroke();
  c.fill();
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(-9, 3);
  c.quadraticCurveTo(0, 5, 9, 3);
  c.stroke();
  for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(0, -1, locked ? 18 : 15, s < 0 ? 2.74 : -0.8, s < 0 ? 3.94 : 0.4);
    c.lineWidth = 4;
    c.strokeStyle = "#281308";
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = locked ? "#faffeb" : "#ffe381";
    c.stroke();
  }
  c.restore();
}

// Project the landing the simulation would choose for a release right now.
// A brushstroke at boot height keeps the path off the fighter's face.
function drawLanding(v: View, f: Fight, pointer?: Point) {
  const rival = f.crossTarget;
  const exit = f.crossExit(pointer && v.ground(pointer));
  if (!exit || !rival) return;
  const c = v.ctx;
  const to = v.screen(exit, 0.08);
  const bearing = Math.atan2(f.hero.x - rival.x, f.hero.z - rival.z);
  const angle = Math.atan2(exit.x - rival.x, exit.z - rival.z) - bearing;
  const arc = Math.atan2(Math.sin(angle), Math.cos(angle));
  const begin = Math.hypot(f.hero.x - rival.x, f.hero.z - rival.z);
  const endRadius = Math.hypot(exit.x - rival.x, exit.z - rival.z);
  const point = (u: number) => {
    // Stormcoil's head hit launches a straight vault. Other attacks
    // sweep around the defender's center, interpolating the radius.
    if (f.storm)
      return v.screen(
        {
          x: rival.x + (exit.x - rival.x) * u,
          z: rival.z + (exit.z - rival.z) * u,
        },
        0.08,
      );
    const radius = begin + (endRadius - begin) * u;
    const a = bearing + arc * u;
    return v.screen(
      { x: rival.x + Math.sin(a) * radius, z: rival.z + Math.cos(a) * radius },
      0.08,
    );
  };
  const r = Math.min(18, Math.max(10, v.pixels(exit) * 0.23));
  const color = f.drawReady ? "#aeffdf" : "#7bffeb";
  c.save();
  c.beginPath();
  for (let i = 3; i <= 22; i++) {
    const p = point(i / 23);
    c.lineTo(p.x, p.z);
  }
  c.setLineDash([8, 3]);
  c.strokeStyle = "#10202693";
  c.lineWidth = 4;
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth = f.drawReady ? 2.1 : 1.4;
  c.stroke();
  c.setLineDash([]);
  const from = point(0.94);
  c.translate(to.x, to.z);
  c.rotate(Math.atan2(to.z - from.z, to.x - from.x));
  c.strokeStyle = "#102026";
  c.fillStyle = color;
  c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(-r, -r * 0.51);
  c.lineTo(2, 0);
  c.lineTo(-r, r * 0.51);
  c.lineTo(-r * 0.64, 0);
  c.closePath();
  c.stroke();
  c.fill();
  c.restore();

  // The glint moves along the actual deformed weapon and reaches the tip
  // on the release cue. No marker tracking a fixed hero-space offset.
  const pos = (joint: typeof v.hero.rig.tip) => {
    joint.getWorldPosition(socket);
    return v.screen(socket, socket.y);
  };
  const h = pos(v.hero.rig.hilt),
    tip = pos(v.hero.rig.tip);
  const t = clamp(f.drawTime / f.drawStart, 0, 1);
  c.save();
  c.translate(h.x, h.z);
  c.rotate(Math.atan2(tip.z - h.z, tip.x - h.x));
  const end = t * Math.hypot(tip.z - h.z, tip.x - h.x);
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 2; i++) {
    c.strokeStyle = i ? "#baffeb" : "#47fadb55";
    c.lineWidth = i ? 2.2 : 6;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(end, 0);
    c.stroke();
  }
  c.translate(end, 0);
  c.fillStyle = f.drawReady ? "#e7fffa" : "#7efada";
  const s = (f.drawReady ? 1.2 : 0.69) * r;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(-s * 0.14, 0);
    c.lineTo(0, s * (i % 2 ? 2.1 : 1.06));
    c.lineTo(s * 0.14, 0);
    c.fill();
    c.rotate(Math.PI / 2);
  }
  c.restore();
}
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
  const aiming = f.focus && !f.drawTime && !(f.clash && f.hitstop > 0);
  const quickAim = aiming && f.run.duel && f.marks.length <= 1 && f.focus < 0.14;
  const crowded = !!(f.boss && f.units.length > 1 && (f.focus || f.dash));
  const action = primaryCue(f);
  const chime = !action && (!pointer || f.marks.length === 1 || f.formation.tuned)
    ? f.formation.chime(f)
    : undefined;
  const hero = v.screen(v.hero.group.position, 1);
  const px = v.pixels(f.hero);
  v.hero.rig.head.getWorldPosition(head);
  const hat = v.screen(head, head.y);
  if (aiming && !quickAim) {
    c.fillStyle = "#000e205c";
    c.fillRect(0, 0, w, h);
    if (crowded) {
      const y = hero.z + px * 1.42;
      const left = { x: hero.x - 19, z: y };
      line([left, { x: hero.x + 19, z: y }], "#150c12", 5);
      line([left, { x: hero.x + 19 - (38 * f.focus) / f.focusTime, z: y }], "#fff4d8", 2.4);
    } else {
      ring(hero, px * 1.42, "#150c12", 6);
      ring(hero, px * 1.42, "#fff4d8", 3, 1 - f.focus / f.focusTime);
    }
  }
  if (f.hero.hurt > 0) {
    const top = hero.z < h / 2 ? 0 : h;
    const edge = c.createLinearGradient(0, top, 0, top === 0 ? h * 0.26 : h * 0.74);
    edge.addColorStop(0, "rgba(255,39,10," + f.hero.hurt * 1.85 + ")");
    edge.addColorStop(1, "transparent");
    c.fillStyle = edge;
    c.fillRect(0, 0, w, h);
  }
  if (f.formation.members.length) {
    // Keep the shared guard low on the roof, below the numbered cut path.
    // Each travelling light runs from one live knot to the next.
    const knots = f.formation.members.map((u) => v.screen(u, u.kind === "eye" ? 0.68 : 0.17));
    const open = f.formation.linked(f);
    const tint = open ? "#83ffca" : "#69cfff";
    c.save();
    for (let i = 1; i < knots.length; i++) {
      const a = knots[i - 1],
        b = knots[i];
      const t = (f.time * 0.82 + i * 0.23) % 1;
      const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      line([a, b], "#071d389c", 3.8);
      line([a, b], tint + "bd", 1.6);
      ring(p, 2.4, tint, 2);
      ring(p, 1, "#e9ffff", 1.7);
    }
    for (const [i, p] of knots.entries()) {
      const free = f.formation.members[i].stun;
      c.save();
      c.translate(p.x, p.z);
      c.rotate(Math.PI / 4);
      const r = free ? 9 : open ? 5 : 6.5;
      c.fillStyle = free ? "#26c696" : "#052840";
      c.fillRect(-r, -r, r * 2, r * 2);
      c.strokeStyle = free ? "#d6ffdd" : tint;
      c.lineWidth = 1.9;
      c.strokeRect(-r, -r, r * 2, r * 2);
      c.fillStyle = open ? "#b5ffdd" : "#e2f8ff";
      c.fillRect(-2, -2, 4, 4);
      c.restore();
    }
    c.restore();
  }
  if (f.lanterns) {
    for (const u of f.units) {
      if (u.kind !== "eye" || u.hp <= 0) continue;
      const p = v.screen(u, 1.28);
      const radius = Math.max(17, v.pixels(u) * 0.78);
      ring(p, radius, "#130b2550", 5);
      ring(p, radius, "#ffcf58", 2.8, f.reinforcement / f.gateTime);
      const a = tau * (f.reinforcement / f.gateTime - 0.25);
      const spark = {
        x: p.x + radius * Math.cos(a),
        z: p.z + radius * Math.sin(a),
      };
      ring(spark, 2, "#fff9dc", 3.5);
    }
  }
  for (const r of f.rifts) {
    const path = [v.screen(r.a, 0.11), v.screen(r.b, 0.11)];
    const t = clamp(r.time / 1.15, 0, 1);
    // The floor keeps a brief afterglow once the damaging area is gone.
    c.globalAlpha = r.fired ? clamp(1 - (r.time - 1.15) / 0.15, 0, 1) : 1;
    const clear = !r.fired && !f.onLine(r.a, r.b, 0.74);
    if (clear) c.globalAlpha = crowded ? 0.48 : 0.7;
    line(path, clear ? "#ffaf281e" : "#ff642253", px * (r.fired ? 0.32 : 1.45));
    line(
      path,
      r.fired ? "#fff3ae" : clear ? "#ffc457" : "#ff9628",
      r.fired ? px * 0.095 : clear ? 1.8 : 1 + t * 3,
    );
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
    f.echoes.find((e) => f.canReverse(e)) ??
    threat ??
    f.echoes.find((e) => !e.harmless && !e.fired && !e.counter && f.inPath(e, f.hero));
  for (const echo of f.echoes) {
    if (f.boss?.stun && !echo.fired && echo.delay - echo.time > 0.46) continue;
    const t = clamp(echo.time / echo.delay, 0, 1);
    const path = echo.path.map((p) => v.screen(p, 0.12));
    const last = path.at(-1)!;
    if (echo.harmless) {
      line(path, "#88ddff53", 2);
      continue;
    }
    c.globalAlpha = echo.fired ? clamp(1 - (echo.time - echo.delay) / 0.32, 0, 1) : 1;
    // A previous cut can pass directly through every numbered mark.
    // Keep its floor path, reserving a full ring for the next reversal.
    const secondary =
      (crowded || (f.boss && action)) &&
      !echo.crossing &&
      !echo.prediction &&
      !f.canReverse(echo) &&
      (echo.fired || echo.counter || cue !== echo || echo.delay - echo.time > 0.33);
    if (secondary) {
      c.globalAlpha *= echo.fired ? 0.32 : 0.62;
      line(path, echo.sealed ? "#fa12502e" : "#c777f82e", px * 1.36);
      c.setLineDash([6, 6]);
      line(path, echo.counter ? "#ffde6d" : echo.sealed ? "#ff558f" : "#d798ff", 2);
      c.setLineDash([]);
      c.globalAlpha = 1;
      continue;
    }
    if (f.boss && (f.focus || f.dash) && !f.canReverse(echo)) c.globalAlpha *= 0.54;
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
      const now = action === "REVERSE" && f.canReverse(echo);
      ring(
        last,
        px * (1.74 - t),
        now ? "#fff7ce" : echo.sealed ? "#ff3a50" : "#df91ff",
        now ? 6 : 3,
      );
      if (cue === echo && (now || (!action && !f.focus && !f.dash))) {
        c.globalAlpha = 1;
        label(
          now
            ? "REVERSE NOW"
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
    }
    c.globalAlpha = 1;
  }
  if (f.storm?.head.hp) {
    const dragon = f.storm;
    const crown = v.center(dragon.head);
    for (const ray of dragon.shots) {
      const t = Math.min(1, ray.time / ray.delay);
      const gold = !ray.bolt && action === "PARRY";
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
        c.fillStyle = tint + "2a";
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
        const ribbon = [
          edge(1, ray.from),
          edge(1, ray.to),
          edge(-1, ray.to),
          edge(-1, ray.from),
        ];
        line(ribbon, tint + "a1", 2);
        c.fillStyle = tint + (gold ? "46" : "26");
        c.fill();
        if (!ray.fired) {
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
      if (dragon.directed && (dragon.shielded || dragon.lead) && !dragon.anticipatingBite) {
        const first = !dragon.lead || u === dragon.lead;
        const tint = first ? "#ffe390" : dragon.shielded ? "#83eee9" : "#ffadf2";
        const marked = f.marks.includes(u.id);
        const caption = !first ? dragon.shielded ? "SECOND" : "LOCKED"
          : dragon.shielded && dragon.lead ? "FIRST" : u.x < 0 ? "← LEFT" : "RIGHT →";
        if (!f.dash && !marked) {
          const r = Math.max(20, s * 0.81);
          const time = dragon.beam?.delay ?? 1;
          const fraction = dragon.groundable ? clamp(dragon.interceptTime(f) / (time - 0.25), 0, 1) : 1;
          ring(p, r, "#102635cc", 4);
          ring(p, r, tint, 2.25, fraction);
          label(caption, { x: clamp(p.x, 33, w - 33), z: p.z + r + 13 }, tint, 12);
        }
      } else if (dragon.groundable) {
        ring(p, s * 0.77, "#ffd673", 2.4);
        if (f.focus && !f.marks.includes(u.id)) ring(p, s * 0.81, "#fff8d8", 1.5);
      } else if (u.id === dragon.guarded) {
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
  const leap = f.warning;
  const parry = action === "PARRY";
  const cut = f.judgement;
  if (cut && !cut.red && cut.progress < 0.8) {
    const a = Math.atan2(cut.to.x - cut.from.x, cut.to.z - cut.from.z);
    const edge = (p: Point, side: number) =>
      v.screen(
        {
          x: p.x + Math.cos(a) * 1.32 * side,
          z: p.z - Math.sin(a) * 1.32 * side,
        },
        0.045,
      );
    const tint = parry ? "#ffed89" : "#ff7e39";
    for (const s of [-1, 1]) {
      line([edge(cut.from, s), edge(cut.to, s)], tint + "8a", 2);
      groundArc(cut.to, 1.32, a + (s === 1 ? 0 : Math.PI), Math.PI, tint, 0.08);
      groundArc(
        cut.to,
        1.32 * (1.93 - cut.progress / 0.86),
        a + (s === 1 ? 0 : Math.PI),
        2.68,
        tint + "af",
        0.044,
      );
    }
  }
  if (leap) {
    const slamRadius = leap.radius;
    const at = leap.to;
    const t = clamp(leap.progress / leap.impact, 0, 1);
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
    const fade = c.createLinearGradient(0, floor(facing + Math.PI, 1).z, 0, floor(facing, 1).z);
    fade.addColorStop(0, "#df02270e");
    fade.addColorStop(1, "#df022763");
    c.fillStyle = fade;
    c.fill();
    c.strokeStyle = "#57011688";
    c.lineWidth = 6.5;
    c.stroke();
    c.strokeStyle = "#ff1939ac";
    c.lineWidth = 3.4;
    c.stroke();
    for (let i = 0; i < 3; i++) {
      const a = (i * tau) / 3 + t * 1.07;
      groundArc(at, slamRadius, a, 2.12, "#ff132e62", 0.36);
      groundArc(at, slamRadius * 0.985, a, 1.7, "#ff9284", 0.056);
      groundArc(
        at,
        slamRadius * (0.24 + 0.76 * t),
        a + 0.22,
        2.04,
        "#fff3d4",
        0.078 + 0.044 * t,
      );
    }
    // Point through the rim toward the side a neutral dash will take.
    // Once the hero is safe the closing ring remains, without a new order.
    if (action === "DASH" || action === "MOVE") {
      const side = f.hero.x > 0 ? -1 : 1;
      const exit = v.screen({ x: f.hero.x + side * 4, z: f.hero.z }, 0.08);
      const feet = v.screen(f.hero, 0.08);
      const a = Math.atan2(exit.z - feet.z, exit.x - feet.x);
      c.translate(feet.x, feet.z);
      c.rotate(a);
      const start = clamp(px * 0.98, 22, 49);
      for (const x of [start, start + 10]) {
        const arrow = [{ x, z: -9 }, { x: x + 7, z: 0 }, { x, z: 9 }];
        line(arrow, "#310d1c", 6);
        line(arrow, "#fff2bc", 3);
      }
    }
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
          // Nine simultaneous eye rays can obscure a phone-sized route.
          // Keep every trajectory visible, then bring the volleys up to
          // full strength just before launch.
          c.save();
          if (!boss && f.formation.members.length) {
            const ready = clamp((0.38 - u.wind) / 0.2, 0, 1);
            const base = aiming ? 0.3 : 0.55;
            c.globalAlpha *= base + (1 - base) * ready;
            if (ready < 1 && ray.angle !== u.face) {
              c.setLineDash([7, 6]);
              c.lineDashOffset = -f.time * 46;
            }
          }
          line(path, boss ? "#ffad3445" : "#14cffe40", boss ? 4 : 6);
          line(path, boss ? "#ffce74" : "#8fffff", 1.25);
          if (boss) line([sample(end - 0.21), sample(end)], "#fffabc", 3);
          c.restore();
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
        const hue = ready ? "#ffcc36" : u.pursuit ? "#ff4769" : u.kind === "duelist" ? "#da91ff" : "#47dfff";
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
        const progress = clamp(1 - u.wind / (u.pursuit && !u.crossed ? 1.03 : 0.83), 0, 1);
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
        if (u.pursuit && !f.dash && !ready && !f.focus) {
          // Project the two escape directions onto the roof. Show only
          // shoulders with space to keep both feet inside the boundary.
          const open = f.backcut.side(f);
          const at = f.backcut.offset(u, f.hero);
          for (const side of [-1, 1]) {
            if (side === f.coveredSide || (open && open !== side)) continue;
            const tip = (out: number, along: number) => {
              const offset = open ? out * side : (1.94 + out) * side - at;
              return {
                x: f.hero.x + offset * Math.cos(u.face) + along * Math.sin(u.face),
                z: f.hero.z - offset * Math.sin(u.face) + along * Math.cos(u.face),
              };
            };
            if (open) {
              groundArc(u, 1.27, u.face + side * 1.23 - 0.94, 1.88, "#55ffdb", 0.18);
              groundArc(f.hero, 1.04, u.face + Math.PI - 1.39, 2.78, "#a2fff3", 0.13);
              continue;
            }
            const p = tip(0, 0);
            if (Math.abs(p.x) > f.bounds.x || Math.abs(p.z) > f.bounds.z) continue;
            for (const offset of [-0.36, 0]) {
              const arrow = [tip(offset - 0.28, -0.38), tip(offset, 0), tip(offset - 0.28, 0.38)]
                .map(q => v.screen(q, 0.08));
              line(arrow, "#093735ce", 6);
              line(arrow, "#70ffe3", 2.9);
            }
          }
        }
      }
      if (u.kind !== "god" && u.kind !== "duelist") ring(p, r, "#ff953a", 2, 1 - u.wind);
    }
    if (u.kind === "duelist" && f.canThrust) {
      const span = clamp((u.wind - f.parryWindow * f.speed) / 0.25, 0, 1) * 2.91;
      for (const offset of [0, Math.PI]) {
        groundArc(u, 1.15, u.face + offset - span / 2, span, "#46ffda", 0.149);
        groundArc(u, 1.18, u.face + offset - span / 2, span, "#e9fff4", 0.043);
      }
    } else if (u.crossed && u.wind && !u.pursuit) {
      // Her locked shoulder and the actual side-cut sector use the
      // same 60-degree boundary as the combat test.
      const half = Math.PI / 3;
      groundArc(u, 1.18, u.face - half, 2 * half, parry ? "#ffdb63" : "#ff6784", 0.16);
      groundArc(u, 1.18, u.face + half, 4 * half, "#74ffe0", f.canFlank ? 0.19 : 0.084);
    } else if (u.kind === "duelist" && f.coveredSide && !f.dash) {
      // The gap in the crossed guard is the exact sector accepted for a
      // flank strike. The red back arc covers a dash straight through.
      const half = Math.PI / 3;
      const span = 2 * half - Math.asin(0.46);
      const start = u.face + (f.coveredSide < 0 ? half : -half - span);
      groundArc(u, 1.14, start, span, "#6ffff0", f.canFlank ? 0.173 : 0.091);
      groundArc(
        u,
        1.14,
        f.coveredSide < 0 ? start + span : u.face + half,
        4 * half - span,
        "#ff6793",
        0.087,
      );
    } else if (u.kind === "duelist" && u.wind && f.canFlank && !f.dash) {
      groundArc(u, 1.1, u.face + Math.PI / 3, (tau * 2) / 3, "#6ffff0", 0.13);
      groundArc(u, 1.2, u.face + Math.PI / 3, (tau * 2) / 3, "#e1fff3", 0.038);
    }
    if (u.kind === "duelist" && u.stun) {
      const window = f.run.assist ? 2.35 : f.fox ? (f.secondPhase ? 1.32 : 1.6) : 1.8;
      groundArc(
        u,
        1.16,
        facing - 1.17,
        5.92 * Math.min(1, u.stun / window),
        f.fox?.reading || f.prediction ? "#ff77ae" : "#ffd375",
        0.102,
      );
    }
    if (u.kind === "god" && f.shielded && !crowded) {
      groundArc(u, 1.84, f.time, tau, "#ff629ca1", 0.097);
      for (const other of f.units)
        if (other.kind === "mirror") {
          c.setLineDash([3, 8]);
          c.lineDashOffset = -f.time * 26;
          line([v.screen(u, 0.07), v.screen(other, 0.07)], "#ff69a9", 2);
          c.setLineDash([]);
        }
    }
    if (u.kind === "guard" || u.kind === "mirror") {
      // Keep the mirror's remaining health clear of the player's hat
      // during the crossing, then settle back above the mirror.
      const gap = Math.hypot(p.x - hat.x, p.z - r - hat.z);
      const lift = clamp((px * 1.4 - gap) / Math.max(12, px * 0.6), 0, 1);
      const y = p.z - r - clamp(p.z - r - hat.z + Math.max(25, px * 0.66), 0, 42) * lift;
      for (let i = 0; i < u.max; i++)
        line(
          [
            { x: p.x - 14 + 15 * i, z: y },
            { x: p.x - 4 + 15 * i, z: y },
          ],
          u.hp > i ? (u.kind === "mirror" ? "#ff4484" : "#ffbc56") : "#15171a",
          4,
        );
    }
    const mark = f.marks.indexOf(u.id);
    if (mark < 0 && aiming && !quickAim && !crowded) {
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
          u === chime?.target ? "#ffde70" : "#d4fcffcc",
          u === chime?.target ? 2.8 : 1.6,
        );
      }
    }
  }
  if (
    f.dash &&
    !action &&
    !f.storm &&
    !f.crosscut &&
    (f.trail.length > 1 ||
      Math.hypot(f.dash.to.x - f.dash.from.x, f.dash.to.z - f.dash.from.z) > 2.1)
  ) {
    const path = [...f.trail.map((p) => v.screen(p, 0.95)), hero];
    if (crowded) {
      const last = path.at(-2)!;
      const dx = last.x - hero.x, dz = last.z - hero.z;
      const gap = Math.min(1, (px * 0.7) / Math.max(1, Math.hypot(dx, dz)));
      path[path.length - 1] = { x: hero.x + dx * gap, z: hero.z + dz * gap };
    }
    line(path, "#ff120844", px * 0.43);
    line(path, "#ff4622", px * 0.115);
    line(path, "#fff4d5", px * 0.07);
  }
  if (chargeVisible(f)) drawLanding(v, f, pointer);
  const grounding = (f.formation.linked(f) || (f.storm?.groundable &&
    (!f.storm.directed || (f.storm.interceptTime(f) && (!f.storm.lead || f.storm.lead.id === f.marks[0]))))) && f.focus;
  const marks = f.marks.map((id) => f.units.find((u) => u.id === id)!).filter(Boolean);
  if (aiming || (!action && !f.storm && !f.focus && marks.length && f.trail.length + marks.length > 2)) {
    const path = [hero, ...marks.map((u) => v.center(u))];
    if (f.focus && pointer) path.push(pointer);
    if (crowded && f.focus && !quickAim) {
      line(path, "#0b1a28dd", 4.8);
      line(path, "#84ffe3", 2.2);
    } else if (chime && f.formation.tuned) {
      // The returning diagonal often passes over the ronin. Break the
      // stroke at the focus ring so the player can see the release pose.
      c.save();
      c.beginPath();
      c.rect(0, 0, w, h);
      c.arc(hero.x, hero.z, Math.max(18, px * 1.35), 0, tau);
      c.clip("evenodd");
      line(path.slice(0, 2), "#fff4c4b0", 2);
      line(path.slice(1, 3), "#2c1209", 6);
      line(path.slice(1, 3), "#ffaf24", 4);
      line(path.slice(1, 3), "#fff8ba", 1.5);
      c.restore();
    } else if (!crowded && (!quickAim || pointer)) {
      line(
        path,
        grounding ? "#25f5c6db" : f.memory ? "#ffba337e" : f.dash ? "#fc31164b" : "#fc311693",
        f.dash ? 3 : 6,
      );
      line(path, f.dash ? "#fff5e980" : "#fff5e9", f.dash ? 1 : 1.65);
    }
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
      const large = u.kind === "god" || u.kind === "coil";
      const r = Math.max(20, v.pixels(u) * (large ? 1.67 : 1));
      if (crowded) {
        if (f.dash && i > 0) return;
        // Dock one number outside each silhouette. Small ticks point back
        // to their targets without stacking a second set of attack rings.
        const side = p.x < w / 2 ? -1 : 1;
        const badge = { x: clamp(p.x + side * r, 15, w - 15), z: p.z };
        const color = f.dash ? "#ffe7b8" : "#95ffe9";
        line([badge, { x: badge.x - side * 18, z: p.z }], "#08171e", 5);
        line([badge, { x: badge.x - side * 18, z: p.z }], color, 2);
        c.beginPath();
        c.arc(badge.x, badge.z, 11.5, 0, tau);
        c.fillStyle = "#052029";
        c.fill();
        c.strokeStyle = color;
        c.lineWidth = 2;
        c.stroke();
        label(String(i + 1 + (f.dash ? f.strikes : 0)), badge, "#f6ffec", 15);
        return;
      }
      if (large || u.kind === "duelist" || (f.run.duel && f.boss)) {
        // Dock the route number on a side bracket. A ring above the
        // target crosses the mask as the boss raises its head to attack.
        const held = !quickAim && !!f.focus;
        const full =
          i === marks.length - 1 && marks.length === Math.min(f.capacity, f.units.length);
        const span = held ? 0.92 : clamp(19 / r, 0.28, 0.7);
        const tint = grounding ? "#87ffdc" : held ? (full ? "#ffb441" : "#ff4927") : "#ffde99";
        for (const a of [0, Math.PI]) {
          c.beginPath();
          c.arc(p.x, p.z, r, a - span, a + span);
          c.strokeStyle = "#201017";
          c.lineWidth = 5;
          c.stroke();
          c.strokeStyle = tint;
          c.lineWidth = 2.5;
          c.stroke();
        }
        const guardLeft = hat.x < p.x && Math.abs(hat.z - p.z) < r;
        const side = p.x < r + 19 || (p.x + r + 19 < w && guardLeft) ? 1 : -1;
        const badge = { x: clamp(p.x + side * r, 14, w - 14), z: p.z };
        c.beginPath();
        c.arc(badge.x, badge.z, held ? 12 : 10, 0, tau);
        c.fillStyle = grounding ? "#00493f" : held ? "#bf2215" : "#24131a";
        c.fill();
        c.strokeStyle = tint;
        c.lineWidth = 1.6;
        c.stroke();
        label(String(i + 1 + (f.dash ? f.strikes : 0)), badge, "#fff6dd", held ? 15 : 14);
        return;
      }
      if (quickAim || (f.dash && !f.focus)) {
        for (const s of [-1, 1]) {
          const x = p.x + s * r;
          const points = [
            { x: x - 5 * s, z: p.z - 10 },
            { x, z: p.z },
            { x: x - 5 * s, z: p.z + 10 },
          ];
          line(points, "#2f1011c9", 5);
          line(points, "#ffde99", 2);
        }
        const q = v.screen(u, 2.52);
        label(
          String(i + 1 + (f.dash ? f.strikes : 0)),
          { x: q.x, z: Math.max(56, q.z) },
          "#ffe4ac",
          14,
        );
        return;
      }
      ring(p, r, "#311915d9", 5);
      ring(p, r, u === chime?.target ? "#ffcf50" : grounding ? "#87ffdc" : "#ff4927", 2.7);
      ring(p, r + 4, "#fff1da", 1);
      c.beginPath();
      c.arc(p.x, p.z - r, 12, 0, tau);
      c.fillStyle = grounding ? "#00493f" : "#e32711";
      c.fill();
      if (i === marks.length - 1 && marks.length === Math.min(f.capacity, f.units.length))
        ring(p, r + 7, "#ffb441", 2);
      label(String(i + 1 + f.strikes * Number(!!f.dash)), { x: p.x, z: p.z - r }, "white", 15);
    });
  }
  if (chime) {
    drawChime(v, chimeAnchor(v, chime), f.formation.tuned, f.time);
  }
  const bell = f.formation.bell;
  if (bell) {
    // The bell sits beside the numbered marker so the cut order stays legible.
    const p = v.screen(bell, 2.1);
    const ready = f.formation.rings(f);
    const side = p.x < w / 2 ? 1 : -1;
    c.save();
    c.translate(clamp(p.x + side * 25, 15, w - 15), clamp(p.z, 50, h - 18));
    c.rotate(Math.sin(f.time * (ready ? 16 : 3)) * (ready ? 0.28 : 0.09));
    c.fillStyle = ready ? "#89ffdf" : "#ffdf89";
    c.strokeStyle = "#221220";
    c.lineWidth = 2.1;
    c.beginPath();
    c.arc(0, -8, 2, Math.PI, tau);
    c.bezierCurveTo(9, -5, 4, 0, 9, 5);
    c.lineTo(-9, 5);
    c.bezierCurveTo(-4, 0, -9, -5, -2, -8);
    c.closePath();
    c.moveTo(2.7, 7);
    c.arc(0, 7, 2.7, 0, Math.PI);
    c.stroke();
    c.fill();
    c.restore();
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
  if ((!parry || f.dash) && (f.boss || f.bolts.length || w < h || (f.storm && f.dash))) {
    const p = { x: hat.x, z: hat.z - Math.max(17, px * 0.82) };
    const marker = [{ x: p.x - 7, z: p.z - 6 }, p, { x: p.x + 7, z: p.z - 6 }];
    line(marker, "#230e12", 6);
    line(marker, "#fff4cb", 2.9);
  }
  if (parry && !f.canFlank) {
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
