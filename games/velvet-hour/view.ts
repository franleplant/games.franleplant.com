import { Art, project, half, rise, hues, gold } from "./art.ts";
import {
  post,
  plate,
  routes,
  threats,
  vision,
  forecast,
  type Board,
  type Scene,
  type Route,
  type Action,
} from "./engine.ts";

type Actor = { x: number; y: number; jump: number; walk: number };
type Transition = {
  action: Action;
  old: Board;
  path: number[];
  time: number;
  duration: number;
};
const ease = (v: number) => v * v * (3 - 2 * v);
const night = "#091324";

class Stage extends Art {
  actor(
    id: number,
    t: number,
    walk: number,
    turn: number,
    active: boolean,
    energy: number,
    hidden: boolean,
  ) {
    const c = this.c;
    const guard = id > 2;
    const primary = ["#ce2851", "#119991", "#9355c8", "#574962", "#bc7338"][id];
    const silk = ["#750f39", "#055759", "#55257e", "#221e38", "#7a4026"][id];
    const trim = id === 3 ? "#aabbcf" : gold;
    const skin = id === 2 ? "#995139" : "#ffbe8d";
    const sway = Math.sin(t * 2.7 + id) * 1.8,
      step = Math.sin(walk);
    const scale = guard ? 0.88 : 1;
    c.save();
    if (hidden) c.globalAlpha = 0.66;
    c.scale(scale, scale);
    if (turn > 0) c.scale(-1, 1);
    const cape = sway + step * 3;
    // Two boots, split doublet, embroidered capes.
    for (let sign = -1; sign <= 1; sign += 2) {
      this.line(
        night,
        7,
        sign * 5,
        -20,
        sign * 7 + step * sign * 4,
        -2 - Math.abs(step) * (sign === Math.sign(step) ? 5 : 0),
      );
      this.line("#906860", 2, sign * 7, -5, sign * 7 + 2, -6);
    }
    c.translate(0, sway * 0.4 - Math.abs(step) * 3);
    this.poly(night, -14, -37, 11, -38, 24 + cape, -9, 1, -4, -21, -8);
    this.poly(silk, -13, -37, 10, -37, 22 + cape, -10, 1, -6, -20, -9);
    this.poly(primary, 0, -38, 11, -36, 22 + cape, -10, 6, -8);
    this.line(trim, 1.6, 7, -10, 21 + cape, -12);
    this.poly(
      this.grad(-34, -6, primary, silk, night),
      -10,
      -37,
      10,
      -37,
      9,
      -21,
      15,
      -10,
      1,
      -6,
      -15,
      -10,
      -8,
      -23,
    );
    this.poly("#fff0d5", -8, -36, 6, -36, -2, -22);
    this.line(trim, 1.5, -10, -35, -1, -23, -1, -11);
    this.rect(night, -10, -22, 19, 5);
    this.gem(trim, -2, -20, 3);
    this.line(primary, 8, -10, -34, -14, -25, -12 - step * 4, -22);
    this.line(primary, 8, 10, -34, 16, -24, 12 + step * 4, -20);
    this.oval(night, 12 + step * 4, -20, 4);
    this.oval(night, -12 - step * 4, -21, 4);
    this.line(trim, 2, 10, -37, 14, -35, 17, -31);
    if (guard) {
      this.line("#754634", 4, 16, -5, 22, -52);
      this.line(trim, 1.2, 14, -7, 20, -50);
      this.gem(trim, 22, -52, 4, 10);
      this.gem("#ff4b48", 22, -52, 2, 6);
    }
    const hair = ["#161324", "#ae4826", "#efe3df", night, night][id];
    this.oval(night, 0, -49, 16, 16);
    this.oval(hair, 1, -49, 15, 15);
    this.oval(guard ? trim : skin, -3, -46, 12, 12);
    if (guard) {
      this.poly(night, -16, -46, -13, -54, 14, -54, 8, -45, -3, -49);
      this.line("#ff452e", 3, -11, -46, -7, -45);
      this.line("#ff452e", 3, 2, -45, 6, -47);
      this.poly(trim, -8, -44, 3, -44, -6, -35);
      this.poly(primary, -22, -51, 0, -55, 18, -53, 12, -63, -8, -67);
      this.line(trim, 1.8, -22, -51, -6, -55, 18, -53);
      this.poly("#e94448", 3, -57, 5, -72, 20 + sway, -77, 9, -67);
    } else {
      if (id !== 1) {
        this.poly(
          id === 0 ? "#fff7df" : "#632b79",
          -17,
          -54,
          -6,
          -49,
          12,
          -54,
          6,
          -42,
          -4,
          -39,
          -13,
          -43,
        );
        this.line(trim, 1.4, -17, -54, -5, -50, 12, -54, 8, -45);
      }
      for (const x of [-10, 1]) {
        this.line(night, 3.6, x, -46, x + 3, -45.5);
        this.oval("#fff6db", x + 1, -46, 1);
      }
      this.line("#ae3b3c", 1.2, -6, -39, -3, -39);
      if (id === 0) {
        this.oval(hair, 4, -66, 9, 10);
        this.ring(trim, 1, 5, -66, 9, 5);
        this.poly(hair, -14, -56, 1, -63, 13, -53, 10, -35, 5, -54);
        this.gem(trim, 6, -62, 3);
      } else if (id === 1) {
        for (let j = 0; j < 8; j++) {
          this.oval(
            j % 2 ? "#a84927" : "#e37436",
            Math.cos(j * 0.43) * 13,
            -59 - Math.sin(j * 0.43) * 4,
            5,
          );
        }
        for (const x of [-9, 4]) {
          this.oval(night, x, -56, 6);
          this.ring(gold, 2, x, -56, 5);
          this.line("#8ee7e7", 1.7, x - 2, -56, x, -58);
        }
      } else {
        for (let j = 0; j < 7; j++)
          this.oval(
            hair,
            Math.cos(j * 0.49) * 13,
            -56 - Math.sin(j * 0.48) * 6,
            6,
          );
        this.poly(primary, 6, -51, 11, -72, 20 + sway, -77, 18, -62);
        this.line(trim, 1.5, 7, -52, 15 + sway, -70);
        this.gem(trim, 8, -53, 4);
      }
    }
    c.restore();
    if (!guard) {
      for (let j = 0; j < Math.max(2, energy); j++) {
        const x = (j - (Math.max(2, energy) - 1) / 2) * 12;
        this.gem(night, x, 7, 7);
        this.gem(j < energy ? hues[id] : "#52495b", x, 7, 4.7);
      }
      if (active) {
        this.poly(hues[id], -9, -88 + sway, 9, -88 + sway, 0, -77 + sway);
        this.line("#fffbec", 2, -9, -91 + sway, 0, -87 + sway, 9, -91 + sway);
      }
    }
  }
}
export class View {
  canvas: HTMLCanvasElement;
  city = document.createElement("canvas");
  art: Stage;
  cx = 0;
  cy = 0;
  zoom = 1;
  scale = 1;
  tilt = 1;
  ox = 0;
  oy = 0;
  private key = "";
  private animation?: Transition;
  private state?: Board;
  private active = -1;
  private skill = false;
  private hover = -1;
  private danger = new Set<number>();
  private future = new Set<number>();
  private risks: number[] = [];
  private highlight = -1;
  private options = new Map<number, Route>();
  private next?: Board;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.art = new Stage(canvas.getContext("2d")!);
  }
  centre() {
    this.zoom = 1;
    this.ox = this.oy = 0;
  }
  private layout(s: Scene) {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const key = [w, h, ratio, s.index, this.zoom, this.ox, this.oy].join(",");
    if (this.key === key) return;
    this.key = key;
    this.canvas.width = this.city.width = Math.round(w * ratio);
    this.canvas.height = this.city.height = Math.round(h * ratio);
    // Raise the camera in portrait so each diamond has a larger touch target.
    this.tilt = Math.min(1.38, Math.max(1, h / w));
    this.scale =
      Math.min(
        w / (half * 2 * s.size + 26),
        h / (rise * 2 * s.size + 120) / this.tilt,
      ) * this.zoom;
    this.cx = w / 2 + this.ox;
    this.cy = h / 2 + this.scale * 21 * this.tilt + this.oy;
    const painter = this.city.getContext("2d")!;
    painter.setTransform(
      this.scale * ratio,
      0,
      0,
      this.scale * this.tilt * ratio,
      this.cx * ratio,
      this.cy * ratio,
    );
    new Art(painter).city(
      s,
      (w + Math.abs(this.ox) * 2) / this.scale,
      (h + Math.abs(this.oy) * 2) / this.scale + 120,
    );
  }
  toggleZoom(s: Scene, i: number) {
    if (this.zoom !== 1) {
      this.centre();
      return;
    }
    const [x, y] = project(s, i);
    this.zoom = 1.75;
    this.pan(-x * this.scale, -y * this.scale * this.tilt);
  }
  pan(dx: number, dy: number) {
    if (this.zoom === 1) return;
    const mx = this.canvas.clientWidth * 0.48,
      my = this.canvas.clientHeight * 0.48;
    this.ox = Math.min(mx, Math.max(-mx, this.ox + dx));
    this.oy = Math.min(my, Math.max(-my, this.oy + dy));
  }
  hit(s: Scene, b: Board, x: number, y: number, skill: boolean) {
    const rect = this.canvas.getBoundingClientRect();
    const dx = (x - rect.left - this.cx) / this.scale,
      dy = (y - rect.top - this.cy) / (this.scale * this.tilt);
    const col = Math.round((dx / half + dy / rise + s.size - 1) / 2);
    const row = Math.round((-dx / half + dy / rise + s.size - 1) / 2);
    // Heads extend into the tile behind. Keep its centre reachable.
    const index =
      col >= 0 && col < s.size && row >= 0 && row < s.size
        ? row * s.size + col
        : -1;
    if (!skill || this.active === 1) {
      for (const i of [
        ...b.crew,
        ...b.guards.map((_, g) => post(s, b, g).at),
      ]) {
        const [gx, gy] = project(s, i);
        if (Math.abs(dx - gx) < 15 && dy > gy - 60 && dy < gy - 2) return i;
      }
    }
    return index;
  }
  animate(old: Board, action: Action, path: number[]) {
    this.animation = {
      old,
      action,
      path,
      time: performance.now(),
      duration: action.kind === "move" ? Math.max(210, path.length * 155) : 540,
    };
  }
  stop() {
    this.animation = undefined;
  }
  draw(
    s: Scene,
    b: Board,
    who: number,
    skill: boolean,
    hover: number,
    look: boolean,
    now: number,
    plan?: Board,
  ) {
    this.layout(s);
    if (!this.canvas.width || !this.canvas.height) return;
    if (
      this.state !== b ||
      who !== this.active ||
      this.skill !== skill ||
      hover !== this.hover
    ) {
      this.options = routes(s, b, who, skill);
      const shown = plan ?? b;
      this.danger = threats(s, shown);
      const next = forecast(s, shown);
      this.next = next.next;
      this.future = next.danger;
      this.risks = next.bump;
      this.highlight = shown.guards.findIndex(
        (_, j) => post(s, shown, j).at === hover,
      );
      if (this.highlight >= 0 && !skill)
        this.danger = new Set(vision(s, shown, this.highlight));
      this.state = b;
      this.active = who;
      this.skill = skill;
      this.hover = hover;
    }
    const a = this.art,
      c = a.c;
    const t = now / 1000,
      throb = 0.5 + Math.sin(t * 4) * 0.5;
    c.resetTransform();
    c.drawImage(this.city, 0, 0);
    const sc = this.canvas.width / this.canvas.clientWidth;
    c.setTransform(
      sc * this.scale,
      0,
      0,
      sc * this.scale * this.tilt,
      this.cx * sc,
      this.cy * sc,
    );
    const anim = this.animation;
    const progress = anim
      ? Math.max(0, Math.min(1, (now - anim.time) / anim.duration))
      : 1;
    if (progress === 1) this.stop();
    const selected = this.options.get(hover);
    const danger = look ? this.future : this.danger;
    for (let i = 0; i < s.tile.length; i++) {
      if (s.tile[i] === "~") {
        a.at(...project(s, i), () => {
          for (let p = 0; p < 6; p++) {
            const x = Math.sin(t * 0.8 + p * 16 + i) * 30,
              y = Math.sin(i + p * 9) * 14;
            a.line("#6bede97a", 1.6, x, y, x + 8 + Math.sin(t + p) * 5, y);
          }
        });
        // Iva can sing across a canal. Her targeting preview includes the water.
        if (!this.options.has(i)) continue;
      }
      a.at(...project(s, i), () => {
        const option = this.options.get(i);
        const hot = plate(s, b, i) !== (look && s.tile[i] === "!");
        const protectedMove =
          who === 0 && !look && !hot && (b.veiled || (skill && option));
        const red =
          (!protectedMove && danger.has(i)) ||
          hot ||
          (look && this.risks.includes(i));
        if (red) {
          a.gem(hot ? "#ff742396" : "#f220438a", 0, 0, 62, 39);
          a.diamond(hot ? "#ffb462" : "#ff6b66", 1.7, 0.965);
          if (hot) a.line("#fff470", 4, -13, -10, 3, -5, -7, 2, 18, 10);
          else a.line("#ff9893", 2.5, -7, 19, 0, 13, 7, 19);
        }
        if (
          !look &&
          (this.risks.includes(i) ||
            this.future.has(i) ||
            (s.tile[i] === "!" && !plate(s, b, i)))
        ) {
          a.gem(night, 0, 27, 6, 5);
          a.gem("#ffb752", 0, 27, 4, 3.5);
        }
        if (option && !look) {
          const color = option.risk
            ? "#ff9680"
            : skill
              ? who === 0
                ? gold
                : hues[who]
              : "#83efdf";
          a.gem(color + "36", 0, 0, 56, 35);
          a.diamond(color, 2.1, 0.88);
          if (!red) a.oval(color, 0, 0, 4, 2.5);
        }
        if (i === hover) a.diamond("#fffce5", 3.7, 0.95);
        if (i === b.crew[who]) {
          a.glow(0, -19, 68, hues[who] + "71");
          a.diamond(hues[who], 3 + throb, 0.86);
        }
      });
    }
    if (selected && !look) {
      const points = [b.crew[who], ...selected.path].flatMap((i) =>
        project(s, i),
      );
      c.setLineDash(skill ? [8, 8] : [4, 8]);
      c.lineDashOffset = -t * 23;
      a.line(selected.risk ? "#ff9d7a" : "#fff5de", 4, ...points);
      c.setLineDash([]);
    }
    const cast: { at: Actor; id: number; index: number }[] = [];
    function place(idx: number, from: number[], jump: boolean): Actor {
      if (!anim || !from.length) {
        const [x, y] = project(s, idx);
        return { x, y, jump: 0, walk: 0 };
      }
      const path = from.concat(idx);
      const time = progress * from.length;
      const segment = Math.min(from.length - 1, Math.floor(time)),
        f = ease(time - segment);
      const [x, y] = project(s, path[segment]),
        [u, v] = project(s, path[segment + 1]);
      return {
        x: x + (u - x) * f,
        y: y + (v - y) * f,
        jump: jump ? Math.sin(Math.PI * progress) * 50 : 0,
        walk: time * Math.PI * 2,
      };
    }
    b.crew.forEach((i, j) => {
      const moving =
        anim &&
        (anim.action.kind === "move" || anim.action.kind === "skill") &&
        anim.action.who === j &&
        anim.old.crew[j] !== i;
      const start = moving ? [anim.old.crew[j], ...anim.path.slice(0, -1)] : [];
      cast.push({
        at: place(i, start, !!moving && anim.action.kind === "skill"),
        id: j,
        index: j,
      });
    });
    const shown = look ? this.next! : (plan ?? b);
    b.guards.forEach((_, j) => {
      const { at, face, inactive } = post(s, shown, j);
      const [x, y] = project(s, at);
      if (!inactive) {
        const dx = [1, -1, -1, 1][face],
          dy = [1, 1, -1, -1][face];
        a.at(x + dx * 35, y + dy * 21, () => {
          c.rotate(Math.atan2(dy * rise, dx * half));
          a.poly(night, -8, -11, 14, 0, -8, 11);
          a.poly(
            shown.guards[j].song ? "#eba0ff" : "#ff705e",
            -5,
            -7,
            9,
            0,
            -5,
            7,
          );
        });
      }
      const from = anim?.action.kind === "end" ? post(s, anim.old, j).at : at;
      cast.push({
        at: place(at, from === at ? [] : [from], false),
        id: s.level.guards[j].captain ? 4 : 3,
        index: j,
      });
    });
    for (const { at, id } of cast) {
      a.oval("#06142a66", at.x + 4, at.y, 25, 11);
      if (id < 3) a.ring(hues[id], 2.5, at.x, at.y, 24, 12);
    }
    const layer: { y: number; draw: () => void }[] = [];
    for (let i = 0; i < s.tile.length; i++) {
      const [x, y] = project(s, i);
      if ("#|$*>+".includes(s.tile[i]))
        layer.push({ y, draw: () => a.at(x, y, () => a.prop(s, b, i, t)) });
    }
    for (const { at, id, index } of cast) {
      layer.push({
        y: at.y + 1,
        draw: () =>
          a.at(at.x, at.y - at.jump, () => {
            const guard = id >= 3,
              info = guard ? post(s, shown, index) : undefined;
            const inactive = !!info?.inactive;
            const mirror = info
              ? info.face === 0 || info.face === 3
              : at.x <= 0;
            c.scale(Math.sqrt(this.tilt), 1 / Math.sqrt(this.tilt));
            a.actor(
              id,
              t + index * 0.6,
              at.walk,
              mirror ? 1 : -1,
              id === who,
              guard ? 0 : b.energy[id],
              inactive || (id === 0 && b.veiled),
            );
            if (inactive)
              a.text("×" + shown.guards[index].stunned, 0, -69, 19, "#75f4ec");
            else if (guard && shown.guards[index].song)
              a.text("♪", 0, -74, 26, "#f1caff");
            else if (id === 0 && b.veiled) a.ring("#ffcfb9", 2, 0, -28, 28, 43);
          }),
      });
    }
    layer.sort((a, b) => a.y - b.y).forEach((layer) => layer.draw());
    if (anim && "dest" in anim.action) {
      a.at(...project(s, anim.action.dest), () => {
        const color = "who" in anim.action ? hues[anim.action.who] : gold;
        c.globalAlpha = 1 - progress;
        const radius = 16 + progress * 44;
        a.ring(color, 3, 0, 0, radius, radius * 0.58);
        for (let i = 0; i < 10; i++)
          a.star(
            color,
            Math.cos(i * 5) * radius,
            Math.sin(i * 5) * radius * 0.6 - progress * 36,
            4,
          );
      });
    }
    const rain = s.index === 5,
      furnace = s.index === 3,
      ball = s.index === 4;
    for (let j = 0; j < (rain ? 144 : furnace ? 80 : 36); j++) {
      const x = Math.sin(t * 0.16 + j * 5.82) * half * (s.size + 2);
      const y =
        rise *
        (s.size + 4) *
        (1 - ((j * 0.381 + t * (rain ? 0.95 : furnace ? 0.16 : 0.045)) % 2));
      if (rain) a.line("#90deff57", 1.35, x, -y, x - 6, -y + 16);
      else if (ball)
        a.at(x, -y, () => {
          c.rotate(t + j * 0.7);
          a.oval(
            j % 2 ? "#f69babba" : "#ffdc92ca",
            0,
            0,
            4,
            1 + Math.abs(Math.sin(t * 2 + j)),
          );
        });
      else
        a.oval(
          furnace ? "#ff953ec9" : "#ffdb8aa3",
          x,
          y,
          1.2 + Math.sin(t * 2 + j),
        );
    }
  }
}
