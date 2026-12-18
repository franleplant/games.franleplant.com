import type { View } from "./view.ts";
import { clamp, type Road, type Spot } from "./road.ts";
import { names } from "./story.ts";

type Flare = Spot & {
  life: number;
  hot: number;
  dx: number;
  dy: number;
  ds: number;
  color: string;
  size: number;
};
type Shot = { end: Spot; age: number; start?: Spot; special?: boolean };
const gold = "#ffdb54",
  cyan = "#7ffff3",
  red = "#ff643f",
  white = "#fffbec",
  ink = "#0a1021";
export class Hud {
  c: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  shots: Shot[] = [];
  sparks: Flare[] = [];
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.c = canvas.getContext("2d")!;
    this.resize();
  }
  resize() {
    const scale = Math.min(2, devicePixelRatio);
    this.canvas.width = innerWidth * scale;
    this.canvas.height = innerHeight * scale;
    this.c.setTransform(scale, 0, 0, scale, 0, 0);
  }
  clear() {
    this.sparks = [];
    this.shots = [];
  }
  effect(e: Road["events"][number], r: Road) {
    const rand = Math.random;
    if (e.action === "gun")
      this.shots.push({ end: { ...e, y: e.y + 1.21 }, age: 0.111 });
    const special = e.action === "counter" || e.action === "pierce";
    if (special)
      this.shots.push({
        end: { ...e, y: e.y + 1.3 },
        age: 0.234,
        special: true,
      });
    if (e.action === "shot") {
      const a = r.actors.find((a) => a.s === e.s);
      const end =
        a?.type === "torch"
          ? r.truck
          : { s: r.s - 3, y: 0.74, x: a?.aim ?? r.x };
      this.shots.push({ start: { ...e, y: e.y + 1.89 }, end, age: 0.17 });
    }
    const fire = e.action === "boom" || e.action === "ram";
    const pickup = ["fuel", "tape", "heal", "gate"].includes(e.action);
    const n = fire
      ? 42
      : special
        ? 24
        : pickup
          ? 7
          : e.action === "hit" || e.action === "land"
            ? 18
            : e.action === "gun"
              ? 4
              : 0;
    for (let j = 0; j < n; j++) {
      const life = (0.36 + rand() * 0.6) * (fire ? 1 : 0.47);
      this.sparks.push({
        ...e,
        life,
        hot: life,
        y: e.y + rand() * 2,
        dx: (rand() - 0.5) * 16,
        dy: rand() * 12 - 1,
        ds: (rand() - 0.5) * 19,
        color: special
          ? j % 2
            ? cyan
            : "#29caff"
          : pickup
            ? gold
            : j % 4 === 1
              ? white
              : j % 4 === 0
                ? red
                : "#ff9c32",
        size: fire ? 0.38 + rand() * 1.12 : 0.043 + rand() * 0.119,
      });
    }
  }
  glow(x: number, y: number, s: number, color: string) {
    const c = this.c;
    const g = c.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, color);
    g.addColorStop(0.32, color + "80");
    g.addColorStop(1, color + "00");
    c.fillStyle = g;
    c.fillRect(x - s, y - s, 2 * s, 2 * s);
  }
  text(
    s: string,
    x: number,
    y: number,
    px: number,
    color = white,
    align: CanvasTextAlign = "center",
    weight = 700,
  ) {
    const c = this.c;
    c.textBaseline = "middle";
    c.textAlign = align;
    c.font = weight + " " + px + "px Barlow, sans-serif";
    c.fillStyle = color;
    c.fillText(s, x, y);
  }
  box(x: number, y: number, w: number, h: number, color: string) {
    const c = this.c;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x + 5, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w - 5, y + h);
    c.lineTo(x, y + h);
    c.fill();
  }
  world(r: Road, v: View, dt: number) {
    const c = this.c,
      w = innerWidth,
      h = innerHeight;
    const mobile = w < 660 || h < 500;
    const pos = v.screen(r, 0.85);
    const sceneScale = h / (v.camera.fov > 65 ? 1.2 : 1);
    const m = sceneScale * 0.093;
    if (r.hurt > 0) {
      const g = c.createRadialGradient(
        w * 0.5,
        h * 0.56,
        h * 0.33,
        w * 0.5,
        h * 0.56,
        w * 0.64,
      );
      g.addColorStop(0, "#ff332200");
      g.addColorStop(1, "#ff211acc");
      c.globalAlpha = r.hurt;
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
    if (r.boosted || r.route.region === 4) {
      c.save();
      c.strokeStyle = r.boosted ? "#fffada7c" : "#ffffffaa";
      c.lineWidth = r.boosted ? 1.5 : 1;
      c.beginPath();
      for (let j = 0; j < (r.route.region === 4 ? 170 : 53); j++) {
        const p = (j * 3.87129 + r.t * 0.712) % 1;
        const a = j * 12.271;
        const k =
          r.boosted && r.route.region !== 4 ? 0.74 + 0.73 * p : 0.13 + 1.33 * p;
        const x = Math.cos(a) * w * 0.387,
          y = Math.sin(a) * h * 0.375;
        const d = r.route.region === 4 ? 0.021 : 0.179;
        c.moveTo(w * 0.5 + x * k, h * 0.381 + y * k);
        c.lineTo(w * 0.5 + x * (k + d), h * 0.381 + y * (k + d));
      }
      c.stroke();
      c.restore();
    }
    if (r.pulse > 0) {
      c.strokeStyle = cyan;
      c.lineWidth = 5;
      c.globalAlpha = r.pulse;
      c.beginPath();
      c.ellipse(
        pos.x,
        pos.y,
        w * (0.73 - r.pulse) * 1.7,
        h * (0.73 - r.pulse) * 0.771,
        0,
        0,
        Math.PI * 2,
      );
      c.stroke();
      c.globalAlpha = 1;
    }
    for (const a of r.actors) {
      if (a.fire > 1.42 || a.stun || a.type === "torch" || a.type === "miner")
        continue;
      const counter = r.counter && r.counterable(a);
      c.fillStyle = counter ? "#5ffff84a" : "#ff201f35";
      c.strokeStyle = counter ? cyan : "#ff593ae6";
      c.lineWidth = counter ? 3 : 1.5;
      c.beginPath();
      for (const side of [-1, 1]) {
        for (let j = 0; j <= 9; j++) {
          const t = side === 1 ? j / 9 : 1 - j / 9;
          const p = v.screen({
            x: a.aim + side * (a.boss ? 3.4 : 2.6),
            y: 0.19,
            s: r.s + 3 + t * (a.s - r.s - 3),
          });
          c.lineTo(p.x, p.y);
        }
      }
      c.closePath();
      c.fill();
      c.stroke();
      for (let j = 0; j < 4; j++) {
        const s = r.s + 3 + (a.s - r.s - 3) * ((j + 1 - ((r.t * 2) % 1)) / 4);
        const centre = v.screen({ x: a.aim, y: 0.2, s: s - 1.2 });
        c.beginPath();
        for (const side of [-1, 1]) {
          const tip = v.screen({ x: a.aim + side * 1.25, y: 0.2, s });
          c.moveTo(tip.x, tip.y);
          c.lineTo(centre.x, centre.y);
        }
        c.stroke();
      }
    }
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const a of [-1, 1]) {
      const p = v.carPoint(a * 0.79, 0.94, 2.53);
      this.glow(p.x, p.y, m * (r.sliding ? 0.67 : 0.28), "#fb1602");
      if ((r.sliding || Math.abs(r.x) > 10.1) && !r.y) {
        for (let k = 0; k < 10; k++) {
          const t = (r.t * 3.41 + k / 10) % 1;
          const dust = v.carPoint(
            a * (1.284 + t * 0.79),
            0.33 + 0.37 * t + 0.21 * Math.sin(k * 2.36),
            1.97 + 1.75 * t,
          );
          c.globalAlpha = 0.41 * (1 - t);
          this.glow(
            dust.x,
            dust.y,
            m * (0.58 + t),
            r.route.region === 4 ? "#e9f9ff" : "#eb9663",
          );
        }
        c.globalAlpha = 1;
      }
      if (r.boosted) {
        const q = v.carPoint(a * 0.79, 0.38, 2.73);
        const tip = v.carPoint(a * 0.83, 0.35, 3.84 + Math.random() * 0.64);
        const jet = c.createLinearGradient(q.x, q.y, tip.x, tip.y);
        jet.addColorStop(0, "#c1feff");
        jet.addColorStop(0.6, "#00b9ffdc");
        jet.addColorStop(1, "#184bff12");
        c.beginPath();
        c.moveTo(q.x - m * 0.15, q.y);
        c.lineTo(q.x + m * 0.15, q.y);
        c.lineTo(tip.x, tip.y);
        c.fillStyle = jet;
        c.fill();
        this.glow(q.x, q.y, m * 0.55, "#139cff");
        this.glow(
          q.x,
          q.y + m * 0.126,
          m * (0.231 + Math.random() * 0.137),
          cyan,
        );
      }
    }
    for (const t of this.shots) {
      const gun = t.start === undefined;
      const end = v.screen(t.end);
      const p = t.start
        ? v.screen(t.start)
        : v.carPoint((Math.random() > 0.5 ? 1 : -1) * 1.19, 1.247, -2.56);
      const color = t.special ? cyan : gun ? "#ffad44" : "#ff2d11";
      c.globalAlpha = Math.min(1, t.age * 10);
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(end.x, end.y);
      c.lineWidth = t.special ? 9 : gun ? 3 : 6;
      c.stroke();
      c.lineWidth = 1;
      c.strokeStyle = white;
      c.stroke();
      this.glow(p.x, p.y, m * (t.special ? 0.88 : 0.32), color);
      this.glow(end.x, end.y, m * (t.special ? 1.19 : 0.45), color);
      t.age -= dt;
    }
    this.shots = this.shots.filter((t) => t.age > 0);
    for (const p of this.sparks) {
      p.x += p.dx * dt;
      p.y += p.dy * dt;
      p.s += p.ds * dt;
      p.dy -= 19 * dt;
      p.life -= dt;
      const q = v.screen(p);
      if (q.z <= 0 || q.z >= 1 || p.s < r.s - 4) continue;
      c.globalAlpha = clamp(p.life / p.hot, 0, 1);
      const size = (p.size * sceneScale) / (p.s - r.s + 8);
      if (p.size > 0.24) this.glow(q.x, q.y, size * 1.64, p.color);
      else {
        c.fillStyle = p.color;
        c.fillRect(q.x, q.y, size, size);
      }
    }
    this.sparks = this.sparks.filter((p) => p.life > 0 && p.s > r.s - 7);
    c.restore();
    const target = r.target;
    for (const a of r.actors) {
      const large = a.boss;
      const point = v.screen(a, large ? 5.41 : 3.26),
        offset = a.s - r.s;
      const width = clamp(
        (large ? 6800 : 2600) / (offset + 9),
        mobile ? 40 : 58,
        mobile ? 88 : 156,
      );
      const x = point.x - width * 0.5,
        y = point.y;
      const counter = r.counter && r.counterable(a);
      const color =
        a.stun || counter
          ? cyan
          : r.shield(a)
            ? "#ad98ff"
            : a.hit
              ? white
              : red;
      if (point.z < 0 || point.z >= 1) continue;
      if (target === a) {
        const ret = v.screen(a, large ? 2.42 : 1.29);
        c.strokeStyle = counter || r.draft >= 1 ? cyan : gold;
        c.lineWidth = 2;
        const dim = clamp((2 * sceneScale) / (offset + 8), 14, 58);
        c.beginPath();
        for (let i = 0; i < 4; i++) {
          const theta = (i * Math.PI) / 2;
          c.moveTo(
            ret.x + Math.cos(theta + 0.28) * dim,
            ret.y + Math.sin(theta + 0.28) * dim,
          );
          c.arc(ret.x, ret.y, dim, theta + 0.28, theta + 1.27);
        }
        c.stroke();
        if (r.draft > 0) {
          c.lineWidth = 4;
          c.strokeStyle = ink + "c0";
          c.beginPath();
          c.arc(ret.x, ret.y, dim + 5, 0, Math.PI * 2);
          c.stroke();
          c.strokeStyle = cyan;
          c.beginPath();
          c.arc(
            ret.x,
            ret.y,
            dim + 5,
            -Math.PI / 2,
            Math.PI * (2 * r.draft - 0.5),
          );
          c.stroke();
          if (r.draft >= 1) {
            this.box(ret.x - 38, ret.y + dim + 6, 76, 19, ink + "e8");
            this.text(
              "DEADEYE",
              ret.x,
              ret.y + dim + 15,
              11,
              cyan,
              "center",
              800,
            );
          }
        }
      }
      if (large || a.type === "torch") {
        const name = a.stun
          ? "STUNNED"
          : r.shield(a)
            ? a.type === "kite"
              ? "HIGH • PULSE"
              : "FLANK • PULSE"
            : a.type === "torch"
              ? a.fire < 1.42
                ? "FIRING"
                : Math.abs(r.x - a.x) < 3.6
                  ? "IN SIGHTS"
                  : "LINE UP"
              : names[a.type].toUpperCase();
        this.box(point.x - 59, y - 21, 118, 21, ink + "de");
        this.text(name, point.x, y - 11, 11.7, color);
      }
      this.box(x - 3, y - 2, width + 7, 9, ink + "e7");
      this.box(x, y, Math.max(5, (width * a.hp) / a.max), 5, color);
    }
    if (r.escort) {
      const p = v.screen(r.truck, 5.7);
      this.box(clamp(p.x - 38, 5, w - 81), p.y - 40, 76, 21, ink + "e6");
      this.text(
        "AGNES",
        clamp(p.x, 43, w - 43),
        p.y - 30,
        12,
        r.tankHurt ? red : cyan,
      );
    }
    if (r.leg.job === "link") {
      const next = r.props.find((p) => p.kind === "arch" && p.s > r.s);
      if (next) {
        const p = v.screen({ ...next, y: 7.2 });
        this.box(clamp(p.x - 26, 5, w - 57), p.y - 12, 52, 22, ink + "db");
        this.text(
          Math.ceil(next.s - r.s) + " m",
          clamp(p.x, 31, w - 31),
          p.y,
          12,
          cyan,
        );
      }
    }
  }
  draw(r: Road, v: View, dt: number, touch: boolean, auto: boolean) {
    const c = this.c,
      w = innerWidth,
      h = innerHeight;
    c.clearRect(0, 0, w, h);
    this.world(r, v, dt);
    const compact = w < 760 || h < 550;
    const pad = compact ? 12 : 28;
    const bw = compact ? Math.min(w * 0.425, 180) : 247;
    const by = h - pad - (touch ? 75 : 0);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#080c20ce");
    g.addColorStop(compact ? 0.29 : 0.19, "#090c2100");
    g.addColorStop(0.68, "#090c2100");
    g.addColorStop(1, "#03071bd1");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    this.box(pad - 4, pad - 2, bw + 15, compact ? 49 : 71, ink + "cc");
    this.text(
      r.leg.name.toUpperCase(),
      pad + 9,
      pad + (compact ? 9 : 15),
      compact ? 11 : 14,
      gold,
      "left",
      800,
    );
    this.text(
      r.objective,
      pad + 9,
      pad + (compact ? 27 : 41),
      compact ? 14 : 20,
      white,
      "left",
    );
    const prog = Math.min(1, r.s / r.length);
    c.fillStyle = "#ffffff66";
    c.fillRect(pad, pad + (compact ? 43 : 65), bw, 3);
    c.fillStyle = gold;
    c.fillRect(pad, pad + (compact ? 43 : 65), bw * prog, 3);
    const tape = r.tapeSignal;
    if (tape) {
      c.save();
      c.translate(pad + bw * tape.progress, pad + (compact ? 44.5 : 66.5));
      c.rotate(Math.PI / 4);
      c.fillStyle = ink;
      c.fillRect(-5, -5, 10, 10);
      c.fillStyle = "#d099ff";
      c.fillRect(-3.5, -3.5, 7, 7);
      c.restore();
    }
    const remain =
      r.leg.job === "race"
        ? Math.max(0, r.limit - r.t).toFixed(1) + " s"
        : Math.max(0, Math.ceil(r.length - r.s)) + " m";
    this.box(pad - 4, pad + (compact ? 49 : 71), bw + 11, 25, ink + "c9");
    this.text(
      remain,
      pad + 7,
      pad + (compact ? 61 : 83),
      compact ? 13 : 16,
      r.leg.job === "race" ? gold : white,
      "left",
    );
    this.text(
      "◆  " + (r.save.money + r.loot),
      pad + bw - 9,
      pad + (compact ? 61 : 83),
      compact ? 13 : 16,
      gold,
      "right",
    );
    const meter = (
      x: number,
      y: number,
      width: number,
      name: string,
      pc: number,
      right: string,
      color: string,
    ) => {
      c.save();
      c.shadowColor = ink;
      c.shadowBlur = 4;
      this.text(name, x, y, compact ? 11 : 14, white, "left", 800);
      this.text(right, x + width, y, compact ? 11 : 14, color, "right", 800);
      this.box(x, y + 9, width, compact ? 6 : 9, ink);
      if (pc > 0)
        this.box(x, y + 9, Math.max(6, width * pc), compact ? 6 : 9, color);
      c.restore();
    };
    const tank = r.tank / r.tankMax;
    if (r.escort)
      meter(
        pad,
        pad + (compact ? 87 : 118),
        bw,
        "TANKER",
        tank,
        Math.ceil(100 * tank) + "%",
        tank < 0.38 ? red : cyan,
      );
    if (tape && tape.distance <= 160) {
      const y =
        pad + (compact ? 88 : 111) + (r.escort ? (compact ? 28 : 36) : 0);
      const color = tape.aligned ? cyan : "#e0bcff";
      this.box(pad - 4, y - 11, bw + 11, 22, ink + "eb");
      this.text(
        tape.aligned ? "TAPE  •  HOLD" : "TAPE  •  " + tape.direction,
        pad + 7,
        y,
        compact ? 11 : 14,
        color,
        "left",
        800,
      );
      this.text(
        tape.distance + " m",
        pad + bw - 9,
        y,
        compact ? 11 : 14,
        color,
        "right",
      );
    }
    const dy = compact ? 29 : 38;
    meter(
      pad,
      by - 18 - dy,
      bw,
      "JACKAL",
      r.hp / r.max,
      Math.ceil(r.hp) + " HP",
      r.hp / r.max < 0.34 ? red : white,
    );
    meter(
      pad,
      by - 18,
      bw,
      touch ? "PULSE" : "E   PULSE",
      r.charge / 100,
      r.charge >= 100 ? "READY" : Math.floor(r.charge) + "%",
      cyan,
    );
    meter(
      w - pad - bw,
      by - 18 - dy,
      bw,
      r.jam ? "COOLING" : "GUN HEAT",
      r.heat / 100,
      auto ? "AUTO" : touch ? "HOLD" : "SPACE",
      r.heat > 74 ? red : gold,
    );
    meter(
      w - pad - bw,
      by - 18,
      bw,
      touch ? "BOOST" : "SHIFT   BOOST",
      r.nitro / 100,
      Math.round(r.nitro) + "%",
      cyan,
    );
    if (!compact || h > 575) {
      c.save();
      c.shadowColor = ink;
      c.shadowBlur = 8;
      if (!compact) {
        const cx = w - pad - 90,
          cy = by - 2 * dy - 6;
        const gear = Math.min(6, 1 + Math.floor(r.speed / 13));
        const rev = Math.min(
          1,
          0.44 + (0.56 * (r.speed - 13 * (gear - 1))) / 13,
        );
        c.lineWidth = 5;
        for (let j = 0; j < 36; j++) {
          const angle = Math.PI * (1 + (0.99 * j) / 36);
          c.beginPath();
          c.arc(cx, cy, 89, angle, angle + 0.057);
          c.strokeStyle =
            j / 36 < rev
              ? j > 28
                ? red
                : r.boosted
                  ? cyan
                  : white
              : "#c1b9c052";
          c.stroke();
        }
        this.text("G" + gear, cx, cy - 56, 16, gold, "center", 800);
        this.text(
          String(Math.round(r.speed * 3.6)),
          cx,
          cy - 23,
          47,
          white,
          "center",
          800,
        );
        this.text("KM/H", cx, cy + 9, 12, white, "center", 800);
      } else {
        this.text(
          Math.round(r.speed * 3.6) + "",
          w - pad - 51,
          by - 2 * dy - 20,
          compact ? 33 : 48,
          white,
          "right",
          800,
        );
        this.text("KM/H", w - pad, by - 2 * dy - 13, 14, white, "right", 800);
      }
      c.restore();
    }
    const status =
      r.msgAge > 0
        ? r.msg
        : r.sliding
          ? "DRIFT  " + r.drift.toFixed(1)
          : r.chainAge > 0 && r.chain > 2
            ? "CHAIN  ×" + r.chain
            : "";
    if (status) {
      const y = h * (compact ? 0.536 : 0.557);
      const special = r.deadeye > 0 || r.focusTime > 0;
      const color = special ? cyan : gold;
      const width = Math.max(164, status.length * 9.2 + 22);
      this.box(w / 2 - width / 2, y - 15, width, 30, ink + "db");
      this.box(w / 2 - width / 2, y - 15, 7, 30, color);
      this.text(status.toUpperCase(), w / 2, y, 14, color);
    }
  }
}
