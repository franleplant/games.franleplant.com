import fleetURL from "./fleet.png";
import huntersURL from "./hunters.png";
import leviathanURL from "./leviathan.png";
import oceanURL from "./ocean.jpg";
import tempestURL from "./tempest.jpg";
import abyssURL from "./abyss.jpg";
import ice from "./ice.webp";
import port from "./port.webp";
import ringURL from "./ring.webp";
import bosses from "./bosses.webp";
import eclipse from "./eclipse.webp";
import kitURL from "./kits.webp";
import { chapters } from "./story.ts";
import { chapterIndex, stormStart, trails as styles } from "./missions.ts";
import type { Enemy, Pilot, State, Vec } from "./sim.ts";

const tau = Math.PI * 2;
const colors = ["#47efff", "#ffb131", "#ff3257", "#be96ff", "#77ffbb"];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
function texture(url: string) {
  const img = new Image();
  img.src = url;
  return img;
}
const seas = [oceanURL, tempestURL, abyssURL, ice, port, ringURL].map(texture);
const giants = texture(bosses),
  fighters = texture(kitURL);
const fleet = texture(fleetURL),
  hunters = texture(huntersURL),
  leviathan = texture(leviathanURL);
// Source rectangles have their origins at the centers of the ships, excluding atlas padding.
const frames: [HTMLImageElement, number, number, number, number][] = [
  [fleet, 0, 9, 314, 268],
  [fleet, 314, 9, 310, 268],
  [fleet, 13, 345, 295, 234],
  [fleet, 319, 321, 298, 284],
  [hunters, 50, 0, 178, 280],
  [hunters, 241, 0, 296, 280],
  [leviathan, 0, 0, 460, 460],
  [giants, 0, 0, 498, 430],
  [giants, 501, 0, 499, 431],
  [giants, 54, 427, 395, 573],
  [giants, 508, 434, 488, 566],
  [texture(eclipse), 0, 0, 512, 512],
  [fighters, 0, 22, 385, 309],
  [fighters, 406, 0, 285, 350],
  [fighters, 725, 17, 350, 324],
  [fighters, 46, 348, 305, 370],
  [fighters, 354, 367, 372, 342],
  [fighters, 727, 361, 373, 352],
];
export function preview(canvas: HTMLCanvasElement, id: number) {
  const [img, x, y, w, h] = frames[id];
  const size = (canvas.width = canvas.height = 256);
  const ctx = canvas.getContext("2d")!;
  const k = 244 / Math.max(w, h);
  canvas.dataset.sprite = String(id);
  const paint = () => {
    if (canvas.dataset.sprite === String(id))
      ctx.drawImage(
        img,
        x,
        y,
        w,
        h,
        (size - w * k) / 2,
        (size - h * k) / 2,
        w * k,
        h * k,
      );
  };
  if (img.naturalWidth) paint();
  else img.addEventListener("load", paint, { once: true });
}

function halo(color: string) {
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = 96;
  const pen = sheet.getContext("2d")!;
  const g = pen.createRadialGradient(48, 48, 0, 48, 48, 48);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.14, color);
  g.addColorStop(0.42, color + "71");
  g.addColorStop(1, color + "00");
  pen.fillStyle = g;
  pen.fillRect(0, 0, 96, 96);
  return sheet;
}
const lights = colors.map(halo);
type Spark = Vec & {
  vx: number;
  vy: number;
  shade: number;
  life: number;
  max: number;
};
type Burst = Vec & { life: number; radius: number; shade: number };

export function weather(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!;
  const rain = Array.from({ length: 180 }, () => [
    Math.random(),
    Math.random(),
    0.3 + Math.random(),
  ]);
  return (time: number) => {
    if (reduced.matches) return;
    if (canvas.width !== innerWidth || canvas.height !== innerHeight) {
      canvas.width = innerWidth;
      canvas.height = innerHeight;
    }
    const w = canvas.width,
      h = canvas.height;
    c.clearRect(0, 0, w, h);
    const t = time * 0.001;
    c.strokeStyle = "#bbeaff5a";
    c.lineWidth = 0.7;
    c.beginPath();
    for (const [u, v, z] of rain) {
      const x = (u * w - ((t * 170 * z) % w) + w) % w,
        y = (v * h + t * 460 * z) % h;
      c.moveTo(x, y);
      c.lineTo(x - 5 * z, y + 13 * z);
    }
    c.stroke();
    const beat = (t + 3) % 12;
    if (beat < 0.55) {
      c.globalAlpha =
        Math.max(0, 0.18 - beat * 0.34) * (0.6 + 0.4 * Math.sin(beat * 39));
      c.fillStyle = "#93dcff";
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
  };
}

export function scene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d", { alpha: false })!;
  const flecks = Array.from({ length: 230 }, () => [
    Math.random() * 1280,
    Math.random() * 720,
    Math.random() * 6,
  ]);
  let sparks: Spark[] = [],
    bursts: Burst[] = [];
  let trauma = 0,
    hit = 0;
  let portrait = false;
  const trails: (Vec & { age: number; angle: number })[][] = [[], []];
  let trailStyle = 0;
  function reset(style = 0) {
    trailStyle = style;
    sparks = [];
    bursts = [];
    trails.forEach((t) => (t.length = 0));
    trauma = hit = 0;
  }
  function resize(w: number, h: number, vertical: boolean) {
    portrait = vertical;
    const scale = Math.min(devicePixelRatio, 2, 1920 / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
  }
  function glow(x: number, y: number, r: number, shade: number, alpha = 1) {
    c.globalAlpha = alpha;
    c.drawImage(lights[shade], x - r, y - r, 2 * r, 2 * r);
    c.globalAlpha = 1;
  }
  function ring(
    x: number,
    y: number,
    r: number,
    color: string,
    width: number,
    part = 1,
  ) {
    c.beginPath();
    c.arc(x, y, r, -Math.PI / 2, tau * part - Math.PI / 2);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function line(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    color: string | CanvasGradient,
    width: number,
  ) {
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(bx, by);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  function blast(p: Vec, radius: number, shade: number) {
    bursts.push({ x: p.x, y: p.y, life: 1, radius, shade });
    const count = reduced.matches ? 3 : Math.min(38, Math.ceil(radius * 0.25));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * tau,
        v = radius * (1 + Math.random() * 3);
      const max = 0.22 + Math.random() * 0.4;
      sparks.push({
        x: p.x,
        y: p.y,
        vx: v * Math.cos(a),
        vy: v * Math.sin(a),
        life: max,
        max,
        shade,
      });
    }
  }
  function water(time: number, mission: number) {
    const img = seas[mission];
    c.fillStyle = "#041526";
    c.fillRect(-10, -10, 1300, 740);
    if (img.naturalWidth) {
      const tide = reduced.matches ? 0 : Math.sin(time * 0.35) * 6;
      c.drawImage(img, -16 + tide, -16 - tide, 1312, 752);
    }
    c.globalCompositeOperation = "lighter";
    if (!reduced.matches) {
      for (const [x, y, f] of flecks) {
        const phase = time * (1 + f * 0.2) + f * 7;
        const k = Math.sin(phase);
        if (k < 0.62) continue;
        const u = x + 12 * Math.cos(phase),
          v = y + 4 * Math.sin(phase);
        line(
          u,
          v,
          u + f * 2,
          v - f * 0.7,
          mission === 1 ? "#ffb17332" : "#91eaff34",
          k,
        );
      }
    }
    c.globalCompositeOperation = "source-over";
  }
  function sprite(id: number, p: Vec, angle: number, size: number, flash = 0) {
    const [img, sx, sy, sw, sh] = frames[id];
    if (!img.naturalWidth) return;
    const k = size / Math.max(sw, sh);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(angle + Math.PI / 2);
    c.scale(k, k);
    c.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    if (flash > 0) {
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = Math.min(1, flash * 10);
      c.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    }
    c.restore();
  }
  function wake(
    p: Pilot,
    side: number,
    dt: number,
    local: boolean,
    time: number,
  ) {
    const trail = trails[side];
    if (!p.hp) {
      trail.length = 0;
      return;
    }
    if (dt > 0) {
      for (const sample of trail) sample.age += dt;
      while (trail.length && trail[trail.length - 1].age > 0.44) trail.pop();
      if (!trail[0] || Math.hypot(p.x - trail[0].x, p.y - trail[0].y) > 3)
        trail.unshift({ x: p.x, y: p.y, angle: p.angle, age: 0 });
    }
    const color = colors[side];
    c.globalCompositeOperation = "lighter";
    for (let i = trail.length - 1; i > 0; i--) {
      const a = trail[i - 1],
        b = trail[i],
        strength = 1 - b.age / 0.44;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 0.5) continue;
      c.globalAlpha = strength;
      if (local && trailStyle) {
        const shades = styles[trailStyle].colors;
        const wave = (time - b.age) * 17;
        const offset = Math.cos(wave) * 13;
        const strand =
          trailStyle === 6
            ? "hsl(" + Math.floor((120 * wave) % 360) + " 96% 62%)"
            : shades[0];
        line(a.x, a.y, b.x, b.y, strand, 6 * strength);
        for (const sign of [-1, 1]) {
          const dx = Math.sin(b.angle) * sign,
            dy = -Math.cos(b.angle) * sign;
          const k = trailStyle === 5 ? 20 : offset;
          line(
            a.x + dx * k,
            a.y + dy * k,
            b.x + dx * k,
            b.y + dy * k,
            shades[1],
            4 * strength,
          );
          if (!reduced.matches && i % 4 === 1) {
            const r = trailStyle === 3 ? 3 : 1.8;
            ring(
              b.x + dx * (k + b.age * 26),
              b.y + dy * (k + b.age * 26),
              r,
              shades[0],
              1.5,
            );
          }
        }
      }
      line(a.x, a.y, b.x, b.y, color + "32", strength * (p.dash ? 38 : 20));
      for (const sign of [-1, 1]) {
        const x = Math.sin(b.angle) * sign,
          y = -Math.cos(b.angle) * sign;
        line(
          a.x + x * 5,
          a.y + y * 5,
          b.x + x * 5,
          b.y + y * 5,
          color + "a0",
          3 * strength,
        );
        const span = 32 + b.age * 88;
        if (!reduced.matches)
          line(
            a.x + x * span,
            a.y + y * span,
            b.x + x * (span + 2),
            b.y + y * (span + 2),
            "#bfeffff0",
            1.3,
          );
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }
  function wire(s: State) {
    const [a, b] = s.pilots;
    if (!a.hp || !b.hp) return;
    const hot = s.overload > 0;
    const surge = s.paired > 0;
    const width = hot ? 68 : a.dash || b.dash ? 44 : 12;
    const gradient = c.createLinearGradient(a.x, a.y, b.x, b.y);
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(0.45, surge ? "#ff4dcd" : "#75ffff");
    gradient.addColorStop(0.58, surge ? "#c079ff" : "#fff3ad");
    gradient.addColorStop(1, colors[1]);
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const [w, alpha] of [
      [width * 1.7, 0.09],
      [width, 0.21],
      [width * 0.42, 0.33],
      [3, 1],
    ]) {
      c.globalAlpha = alpha;
      line(a.x, a.y, b.x, b.y, gradient, w);
    }
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    const steps = Math.ceil(length / 17);
    if (surge) {
      const u = 1 - s.paired / 0.6;
      for (const k of [u, 1 - u]) {
        glow(a.x + dx * k, a.y + dy * k, 79, 3, 0.88);
        ring(a.x + dx * k, a.y + dy * k, 19, "#ffacf2", 3);
      }
    }
    c.globalAlpha = 0.86;
    c.lineWidth = hot ? 3 : 1.5;
    c.strokeStyle = "white";
    for (let j = 0; j < (width > 12 ? 3 : 1); j++) {
      c.beginPath();
      c.moveTo(a.x, a.y);
      for (let i = 1; i < steps; i++) {
        const d = Math.sin(
          i * 65.1 +
            Math.floor(s.time * (reduced.matches ? 4 : 25)) * 11.3 +
            j * 4.12,
        );
        const r =
          (d * 0.26 + j * 0.25) * width * Math.sin((i / steps) * Math.PI);
        c.lineTo(
          a.x + (dx * i) / steps + (r * dy) / length,
          a.y + (dy * i) / steps - (r * dx) / length,
        );
      }
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    for (const side of [0, 1]) {
      const t = (s.time * 1.5) % 1;
      const u = side ? 1 - t : t;
      glow(a.x + dx * u, a.y + dy * u, width > 12 ? 32 : 15, side, 0.85);
    }
    c.restore();
  }
  function warning(e: Enemy) {
    if (!e.tell) return;
    c.save();
    c.translate(e.x, e.y);
    c.rotate(e.angle);
    c.globalAlpha = 0.3 + 0.7 * e.tell;
    if (e.kind === 2 || (e.kind === 4 && (e.boss === 3 || e.boss === 5))) {
      c.fillStyle = "#ff17483b";
      c.fillRect(0, -22, 410, 44);
      for (const y of [-22, 22]) line(0, y, 410, y, "#ff5567", 2);
      for (let i = 0; i < 4; i++) {
        const x = 36 + 86 * i + e.tell * 42;
        line(x - 10, -12, x, 0, "#ff8978", 3);
        line(x - 10, 12, x, 0, "#ff8978", 3);
      }
    } else if (e.kind === 1) {
      for (const i of [-1, 0, 1])
        line(
          0,
          0,
          190 * Math.cos(i * 0.27),
          190 * Math.sin(i * 0.27),
          "#ff547b99",
          2,
        );
    } else {
      ring(0, 0, e.r + 12 + (1 - e.tell) * 58, "#ff506caa", 3);
    }
    ring(0, 0, e.r + 7, "#ffd49e", 4, e.tell);
    c.restore();
  }
  function enemy(e: Enemy) {
    const size = e.r * (e.kind === 4 ? 2.82 : 2.65);
    glow(e.x + 3, e.y + 9, e.r * 1.9, e.kind === 1 ? 3 : 2, 0.39);
    sprite(e.kind === 4 ? 6 + e.boss : e.kind + 2, e, e.angle, size, e.flash);
    if (e.runner) {
      c.save();
      c.translate(e.x, e.y);
      c.rotate(Math.PI / 4);
      c.strokeStyle = "#ffcc44";
      c.lineWidth = 3;
      c.setLineDash([14, e.r * 2 - 16, 14, 2]);
      c.strokeRect(-e.r - 3, -e.r - 3, e.r * 2 + 6, e.r * 2 + 6);
      c.restore();
    }
    if (e.kind === 4 && e.boss === 1 && !e.tell) {
      ring(e.x, e.y, e.r + 3, "#ffd26b8c", 3);
    }
    if (e.tell > 0.45 || e.kind === 4)
      glow(e.x, e.y, e.r * 0.67, 2, 0.36 + e.tell * 0.5);
    if (e.kind > 0 && e.kind < 4 && e.hp < e.maxHp) {
      c.fillStyle = "#070d1d";
      c.fillRect(e.x - e.r, e.y - e.r - 14, 2 * e.r, 5);
      c.fillStyle = "#ff657a";
      c.fillRect(e.x - e.r, e.y - e.r - 14, (2 * e.r * e.hp) / e.maxHp, 4);
    }
  }
  function pilot(p: Pilot, side: number, local: boolean, time: number) {
    const color = colors[side];
    if (!p.hp) {
      c.fillStyle = "#4cfebd10";
      c.beginPath();
      c.arc(p.x, p.y, 105, 0, tau);
      c.fill();
      ring(p.x, p.y, 105, "#6effbd8c", 2);
      ring(p.x, p.y, 37, "#041625dc", 8);
      ring(p.x, p.y, 37, "#67ffb7", 6, p.revive);
      c.globalAlpha = 0.35;
      sprite(p.kit ? 12 + p.kit : side, p, p.angle, 64);
      c.globalAlpha = 1;
      line(p.x - 12, p.y, p.x + 12, p.y, "#74ffbc", 7);
      line(p.x, p.y - 12, p.x, p.y + 12, "#74ffbc", 7);
      return;
    }
    if (p.shield > 0) {
      ring(p.x, p.y, 39, color + "50", 7);
      ring(p.x, p.y, 39, color, 2);
    }
    glow(p.x, p.y, 56, side, 0.48);
    if (p.kit) ring(p.x, p.y, 34, color + "a6", 2);
    sprite(p.kit ? 12 + p.kit : side, p, p.angle, local ? 76 : 66);
    for (const offset of [-5, 5]) {
      const x = p.x - Math.cos(p.angle) * 25 - Math.sin(p.angle) * offset;
      const y = p.y - Math.sin(p.angle) * 25 + Math.cos(p.angle) * offset;
      glow(x, y, (p.dash ? 27 : 13) + Math.sin(time * 45) * 2, side);
    }
    if (local) {
      c.save();
      c.translate(p.x, p.y);
      if (portrait) c.rotate(-Math.PI / 2);
      const sign = (portrait ? p.x : p.y) < 75 ? -1 : 1;
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(-9, -51 * sign);
      c.lineTo(9, -51 * sign);
      c.lineTo(0, -41 * sign);
      c.fill();
      if (time < 3) {
        c.font = "bold 18px Barlow,sans-serif";
        c.textAlign = "center";
        c.fillText("YOU", 0, -62 * sign + 5);
      }
      c.restore();
    }
  }
  function effects(dt: number) {
    c.globalCompositeOperation = "lighter";
    for (const b of bursts) {
      const k = b.life;
      glow(b.x, b.y, b.radius * k, b.shade, k);
      c.globalAlpha = k;
      ring(
        b.x,
        b.y,
        Math.max(0.1, b.radius * (1 - k)),
        colors[b.shade] ?? "#84faff",
        4 * k,
      );
      b.life -= dt * 2.6;
    }
    c.globalAlpha = 1;
    bursts = bursts.filter((b) => b.life > 0);
    for (const s of sparks) {
      c.globalAlpha = s.life / s.max;
      line(
        s.x,
        s.y,
        s.x + s.vx * 0.03,
        s.y + s.vy * 0.03,
        colors[s.shade] ?? "#aefbff",
        2.3,
      );
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-4 * dt);
      s.vy *= Math.exp(-4 * dt);
      s.life -= dt;
    }
    sparks = sparks.filter((s) => s.life > 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }
  function battlefield(s: State, dt: number) {
    const { x: cx, y: cy } = s.current;
    if (!reduced.matches && (cx || cy)) {
      for (const point of flecks) {
        const d = (point[2] + 1) * 0.45;
        const x = (point[0] = (point[0] + cx * dt * d + 1280) % 1280);
        const y = (point[1] = (point[1] + cy * dt * d + 720) % 720);
        line(x, y, x + cx * 0.13 * d, y + cy * 0.13 * d, "#b4eaff36", 0.65 * d);
      }
    }
    for (const { x, y, r, tell, active } of s.hazards) {
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.fillStyle = active ? "#fa2e4570" : "#ff16331f";
      c.fill();
      ring(x, y, r, active ? "#ffb789" : "#ff445e", active ? 5 : 2);
      if (active) {
        glow(x, y, r * 1.35, 2, 0.95);
        for (let i = 0; i < 12; i++) {
          const a = (i * tau) / 12 + s.time * 2;
          glow(
            x + r * 0.75 * Math.sin(a),
            y + r * 0.75 * Math.cos(a),
            r * 0.35,
            1,
            0.7,
          );
        }
      } else {
        ring(x, y, Math.max(1, r * (1 - tell)), "#ff696b", 3);
        for (const sign of [-1, 1])
          line(x - 8, y + 8 * sign, x + 8, y - 8 * sign, "#ff997e", 4);
      }
    }
    if (s.beacon) {
      const { x, y, r, charge } = s.beacon;
      const size = r + (reduced.matches ? 3 : 4 * Math.sin(s.time * 5));
      glow(x, y, r * 2.6, 4, 0.68);
      ring(x, y, size + 12, "#8dffd772", 2);
      ring(x, y, r, "#061d2ce0", 10);
      ring(x, y, r, "#66ffbb59", 6);
      ring(
        x,
        y,
        r,
        "#77ffbb",
        7,
        s.objective === "escort" ? s.integrity / 100 : charge,
      );
      c.save();
      c.translate(x, y);
      c.rotate(Math.PI / 4);
      c.fillStyle = "#052932";
      c.fillRect(-14, -14, 28, 28);
      c.strokeStyle = "#72ffbd";
      c.lineWidth = 3;
      c.strokeRect(-14, -14, 28, 28);
      c.restore();
      glow(x, y, 14, 4);
    }
  }
  function chain(s: State) {
    for (const a of s.arcs) {
      const dx = a.tx - a.x,
        dy = a.ty - a.y;
      const strength = Math.min(1, a.life * 7);
      c.globalAlpha = strength;
      line(a.x, a.y, a.tx, a.ty, "#aa55ff59", 16);
      let x = a.x,
        y = a.y;
      for (let j = 1; j <= 10; j++) {
        const offset =
          j === 10 || reduced.matches
            ? 0
            : Math.sin(j * 543 + s.time * 91) * 0.06;
        const x1 = a.x + (dx * j) / 10 - dy * offset,
          y1 = a.y + (dy * j) / 10 + dx * offset;
        line(x, y, x1, y1, "#c385ff", 5);
        line(x, y, x1, y1, "#fff", 2);
        x = x1;
        y = y1;
      }
      glow(a.tx, a.ty, 40, 3, strength);
    }
  }
  function paint(
    s: State,
    prev: State | undefined,
    side: number,
    mission: number,
    elapsed: number,
  ) {
    const dt = Math.min(0.08, elapsed);
    if (prev && prev !== s) {
      if (prev.wave === s.wave) {
        if (
          s.objective === "light" &&
          prev.beacon &&
          prev.progress < s.progress
        )
          blast(prev.beacon, 138, 4);
        for (const zone of s.hazards)
          if (
            zone.active &&
            !prev.hazards.some((h) => h.id === zone.id && h.active)
          )
            blast(zone, zone.r, 2);
        const current = new Set(s.enemies.map((e) => e.id));
        for (const e of prev.enemies) {
          if (!current.has(e.id)) {
            blast(e, e.r * 2.7, e.kind === 1 ? 3 : 1);
            trauma = Math.max(trauma, e.kind === 4 ? 9 : 1.7);
          }
        }
        for (const shot of s.bullets) {
          if (
            shot.side === 3 &&
            !prev.bullets.some((old) => old.id === shot.id && old.side === 3)
          )
            blast(shot, 46, 3);
        }
      }
      for (const [i, p] of s.pilots.entries()) {
        const last = prev.pilots[i];
        if (p.hp < last.hp) {
          blast(p, 84, 2);
          if (i === side) {
            trauma = 7;
            hit = 0.45;
          }
        }
        if (p.hp && !last.hp) blast(p, 120, 4);
        if (p.dash > last.dash) blast(last, 65, i);
        if (s.overload > prev.overload) {
          blast(p, 190, i);
          trauma = 6;
        }
      }
    }
    if (portrait)
      c.setTransform(
        0,
        canvas.height / 1280,
        -canvas.width / 720,
        0,
        canvas.width,
        0,
      );
    else c.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0);
    if (!reduced.matches)
      c.translate(
        trauma * (Math.random() * 2 - 1),
        trauma * (Math.random() * 2 - 1),
      );
    trauma *= Math.exp(-15 * dt);
    c.lineCap = "round";
    water(s.time, chapters[chapterIndex(mission)]?.sea ?? mission);
    if (mission >= stormStart && !reduced.matches) {
      c.fillStyle = "#42286326";
      c.fillRect(-12, -12, 1304, 744);
      const t = s.time;
      for (let i = 0; i < 116; i++) {
        const x = (((i * 9711 - 580 * t) % 1350) + 1350) % 1350,
          y = (i * 637 + 1110 * t) % 750;
        line(x, y, x - 9, y + 18, "#c5caf744", 1);
      }
    }
    battlefield(s, dt);
    s.enemies.forEach(warning);
    s.pilots.forEach((p, i) => wake(p, i, dt, i === side, s.time));
    s.enemies.forEach(enemy);
    wire(s);
    chain(s);
    effects(dt);
    for (const b of s.bullets) {
      if (b.side === 2) {
        glow(b.x, b.y, b.r * 2.7, 2);
        ring(b.x, b.y, b.r * 0.84, "#ff2040", 4);
        ring(b.x, b.y, b.r * 0.47, "#fff2dc", b.r * 0.76);
      } else {
        const dx = Math.cos(b.angle),
          dy = Math.sin(b.angle);
        if (b.side === 3) {
          line(b.x - 46 * dx, b.y - 46 * dy, b.x, b.y, colors[3] + "9a", 12);
          glow(b.x, b.y, 24, 3);
        } else if (b.r === 9) {
          line(
            b.x - 85 * dx,
            b.y - 85 * dy,
            b.x,
            b.y,
            colors[b.side] + "88",
            13,
          );
          line(b.x - 60 * dx, b.y - 60 * dy, b.x, b.y, "#ffffffcc", 4);
          glow(b.x, b.y, 28, b.side);
        }
        line(b.x - 24 * dx, b.y - 24 * dy, b.x, b.y, colors[b.side] + "88", 6);
        line(b.x - 14 * dx, b.y - 14 * dy, b.x, b.y, "#feffff", 3);
        glow(b.x, b.y, 10, b.side);
      }
    }
    for (const i of [1 - side, side]) pilot(s.pilots[i], i, i === side, s.time);
    if (hit > 0) {
      c.strokeStyle = "rgba(255,53,75," + hit + ")";
      c.lineWidth = 32;
      c.strokeRect(0, 0, 1280, 720);
      hit = Math.max(0, hit - dt * 1.8);
    }
  }
  return { paint, reset, resize };
}
