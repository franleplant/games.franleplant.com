import { Art, project, half, rise, hues, gold } from "./art.ts";
import { Stage } from "./troupe.ts";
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
  private reveal = 0;
  private base = 1;
  private reduce = matchMedia("(prefers-reduced-motion: reduce)");
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.art = new Stage(canvas.getContext("2d")!);
  }
  centre() {
    this.zoom = 1;
    this.ox = this.oy = 0;
    this.reveal = 0;
  }
  enter() {
    this.centre();
    if (!this.reduce.matches) this.reveal = performance.now();
  }
  private layout(s: Scene) {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const key = [w, h, ratio, s.index].join(",");
    if (this.key === key) return;
    this.key = key;
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    // Raise the camera in portrait so each diamond has a larger touch target.
    this.tilt = Math.min(1.55, Math.max(1, (h / w) * 1.23));
    this.base = Math.min(
      w / (half * 2 * s.size + 24),
      h / (rise * 2 * s.size + 98) / this.tilt,
    );
    // A single supersampled platform supports both the establishing shot
    // and manual zoom. Dragging never rebuilds the static terrain.
    this.city.width = 2 * (s.size * half + 160) * 2;
    this.city.height = 2 * (s.size * rise + 165) * 2;
    const painter = this.city.getContext("2d")!;
    painter.setTransform(2, 0, 0, 2, this.city.width / 2, this.city.height / 2);
    new Art(painter).city(s);
  }
  private camera(s: Scene, b: Board, now: number) {
    const anim = this.animation;
    const progress = anim
      ? Math.max(0, Math.min(1, (now - anim.time) / anim.duration))
      : 1;
    const opening = this.reveal
      ? Math.max(0, Math.min(1, (now - this.reveal) / 1670))
      : 1;
    const first = 1 - ease(opening);
    const target = anim && "dest" in anim.action ? anim.action.dest : b.crew[0];
    const [u, v] = project(s, b.won ? s.boat : target);
    const [x, y] = project(s, s.targets[0]);
    let focus = 0;
    if (anim && !this.reduce.matches) {
      if (b.won) focus = ease(progress) * 0.84;
      else if (anim.action.kind === "skill")
        focus = 0.085 * Math.sin(progress * Math.PI);
    }
    const exit = b.won ? ease(progress) : 0;
    this.scale =
      this.base *
      (this.zoom + (1 - this.zoom) * exit) *
      (1 + first * 0.96 + focus);
    this.cx =
      this.canvas.clientWidth / 2 +
      this.ox * (1 - exit) -
      this.base * (first * 1.46 * x + focus * u * (b.won ? 2.18 : 1.35));
    this.cy =
      this.canvas.clientHeight / 2 +
      this.oy * (1 - exit) +
      this.tilt *
        (22 * this.scale -
          this.base * (first * 1.32 * y + focus * v * (b.won ? 2.18 : 1.35)));
  }
  toggleZoom(s: Scene, i: number) {
    this.reveal = 0;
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
    if (skill && this.active === 1) {
      for (const i of this.options.keys()) {
        const [gx, gy] = project(s, i);
        if (
          Math.abs(dx - gx) < 32 * Math.sqrt(this.tilt) &&
          dy > gy - 93 / Math.sqrt(this.tilt) &&
          dy < gy + 12
        )
          return i;
      }
    } else if (!skill) {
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
    this.reveal = 0;
    this.animation = {
      old,
      action,
      path,
      time: performance.now(),
      duration: this.reduce.matches
        ? 100
        : action.kind === "move"
          ? Math.max(335, path.length * 197)
          : 765,
    };
  }
  stop() {
    this.animation = undefined;
    this.reveal = 0;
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
    this.camera(s, b, now);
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
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const sc = this.canvas.width / this.canvas.clientWidth;
    c.setTransform(
      sc * this.scale,
      0,
      0,
      sc * this.scale * this.tilt,
      this.cx * sc,
      this.cy * sc,
    );
    c.drawImage(
      this.city,
      -this.city.width / 4,
      -this.city.height / 4,
      this.city.width / 2,
      this.city.height / 2,
    );
    const anim = this.animation;
    const progress = anim
      ? Math.max(0, Math.min(1, (now - anim.time) / anim.duration))
      : 1;
    if (anim && progress === 1 && !b.won) this.animation = undefined;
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
          a.gem(hot ? "#ff742396" : "#db173594", 0, 0, 62, 33);
          a.diamond(hot ? "#ffb462" : "#ff7763", 1.35, 0.965);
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
          a.gem(color + "31", 0, 0, 56, 29);
          a.diamond(color, 1.65, 0.9);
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
        a.at(x + dx * 33, y + dy * 19, () => {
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
    const offsets = cast.map(({ at }) => {
      // Offset figures in the same screen column so neither face hides the
      // other thief’s feet. Their tile centres and action pips stay aligned.
      const overlap = cast.find(
        (other) =>
          other.at !== at &&
          Math.abs(other.at.x - at.x) < 4 &&
          Math.abs(other.at.y - at.y) <= rise * 2,
      );
      return overlap ? (at.y < overlap.at.y ? -1 : 1) * 14 : 0;
    });
    cast.forEach(({ at }, i) => (at.x += offsets[i]));
    for (const { at, id } of cast) {
      a.oval("#06142a77", at.x + 4, at.y, 32, 14);
      a.oval("#040915a1", at.x, at.y, 24, 8);
      if (id < 3) a.ring(hues[id], 1.9, at.x, at.y, 26, 11);
    }
    const layer: { y: number; draw: () => void }[] = [];
    for (let i = 0; i < s.tile.length; i++) {
      const [x, y] = project(s, i);
      if ("#|$*>+".includes(s.tile[i]))
        layer.push({
          y,
          draw: () => a.at(x, y, () => a.object(s, b, i, t, this.tilt)),
        });
      if (
        s.tile[i] !== "~" &&
        (i % s.size === 0 || i < s.size) &&
        ((i % s.size) + Math.floor(i / s.size)) % 2 === 0
      )
        layer.push({
          y: y - 32,
          draw: () =>
            a.beacon(x + (i === 0 ? 0 : i < s.size ? 29 : -29), y - 26, t),
        });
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
              guard && this.highlight === index,
            );
            if (inactive)
              a.text("×" + shown.guards[index].stunned, 0, -65, 20, "#75f4ec");
            else if (guard && shown.guards[index].song)
              a.text("♪", 0, -74, 26, "#f1caff");
            else if (id === 0 && b.veiled) a.ring("#ffcfb9", 2, 0, -28, 28, 43);
          }),
      });
    }
    layer.sort((a, b) => a.y - b.y).forEach((layer) => layer.draw());
    if (skill && who === 1 && !look) {
      for (const target of this.options.keys()) {
        const [x, y] = project(s, target);
        a.at(x, y - 38, () => {
          c.scale(1, 1 / this.tilt);
          const radius = 34 + throb * 5;
          for (let i = 0; i < 4; i++) {
            c.rotate(Math.PI / 2);
            a.line(
              night,
              5,
              -radius,
              -radius + 15,
              -radius,
              -radius,
              -radius + 15,
              -radius,
            );
            a.line(
              "#99ffeb",
              3,
              -radius,
              -radius + 15,
              -radius,
              -radius,
              -radius + 15,
              -radius,
            );
            a.gem("#8affdd", 0, radius - 2, 3.5);
          }
        });
      }
    }
    if (anim) a.flourish(s, anim.old, b, anim.action, progress, t);
    if (b.mist)
      for (let i = 0; i < 12; i++) {
        a.glow(
          Math.cos(i + t * 0.42) * s.size * 36,
          Math.sin(i * 3 + t * 0.33) * s.size * 19,
          146,
          "#80b7e22a",
        );
      }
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
