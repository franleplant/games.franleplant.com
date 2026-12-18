import castPath from "./cast.png";
import propPath from "./props.png";
import { Art, gold, hues, project } from "./art.ts";
import { post, type Action, type Board, type Scene } from "./engine.ts";

// Atlas coordinates enclose the painted figure and leave its origin at the feet.
type Cut = [number, number, number, number];
class Atlas {
  image = new Image();
  cuts: Cut[];
  constructor(path: string, cuts: Cut[]) {
    this.image.src = path;
    this.cuts = cuts;
  }
  draw(c: CanvasRenderingContext2D, i: number, height: number, y: number) {
    const img = this.image;
    if (!img.naturalWidth) return;
    const [x, top, w, h] = this.cuts[i];
    const screenWidth = (height * w) / h;
    const sx = img.naturalWidth / 2172,
      sy = img.naturalHeight / 724;
    c.drawImage(
      img,
      x * sx,
      top * sy,
      w * sx,
      h * sy,
      -screenWidth / 2,
      y - height,
      screenWidth,
      height,
    );
  }
}
const figures = new Atlas(castPath, [
  [21, 28, 442, 688],
  [466, 28, 419, 687],
  [893, 6, 407, 708],
  [1307, 0, 414, 716],
  [1730, 0, 442, 721],
]);
const objects = new Atlas(propPath, [
  [67, 9, 263, 687],
  [379, 116, 483, 483],
  [864, 138, 433, 465],
  [1311, 181, 431, 370],
  [1743, 95, 427, 490],
]);
const night = "#091324";

export class Stage extends Art {
  object(s: Scene, b: Board, i: number, t: number, tilt: number) {
    this.prop(s, b, i, t, (id, height, y) => {
      this.c.save();
      this.c.scale(Math.sqrt(tilt), 1 / Math.sqrt(tilt));
      objects.draw(this.c, id, height, y);
      this.c.restore();
    });
  }
  actor(
    id: number,
    t: number,
    walk: number,
    turn: number,
    active: boolean,
    energy: number,
    hidden: boolean,
    focus: boolean,
  ) {
    const c = this.c,
      guard = id >= 3;
    const motion = Math.abs(Math.sin(walk)) * 3.5;
    const signal = guard ? (id === 3 ? "#ff6651" : gold) : hues[id];
    const h = guard ? 90 : 94;
    c.save();
    if (active || focus) this.glow(0, -28, 53, signal + "68");
    if (hidden) c.globalAlpha = 0.61;
    if (turn > 0) c.scale(-1, 1);
    c.shadowColor = "#020515c4";
    c.shadowBlur = 6;
    c.shadowOffsetX = 1;
    c.shadowOffsetY = 2;
    figures.draw(c, id, h, 5 - motion);
    c.restore();
    if (active) {
      const dy = Math.sin(t * 3.4) * 2 - 96;
      this.gem(night, 0, dy, 7, 10);
      this.gem(gold, 0, dy, 5, 8);
      this.gem("#633915", 0, dy, 2.5, 4);
      this.line(gold, 1.25, -11, dy - 4, -7, dy, -11, dy + 4);
      this.line(gold, 1.25, 11, dy - 4, 7, dy, 11, dy + 4);
    }
    if (guard && !hidden) {
      this.gem(night, 0, 10, 7, 6);
      this.gem(signal, 0, 10, 4, 4);
    }
    if (!guard) {
      for (let j = 0; j < Math.max(2, energy); j++) {
        const x = (j - (Math.max(2, energy) - 1) / 2) * 11;
        this.gem(night, x, 10, 6.7);
        this.gem(j < energy ? signal : "#52495b", x, 10, 4.3);
      }
    }
  }
  // Paths and sparks originate at the thief.
  flourish(
    s: Scene,
    old: Board,
    b: Board,
    action: Action,
    p: number,
    t: number,
  ) {
    const c = this.c;
    if (action.kind === "skill") {
      const [x, y] = project(s, old.crew[action.who]),
        [u, v] = project(s, action.dest);
      c.save();
      c.globalCompositeOperation = "lighter";
      if (action.who === 1) {
        const q = Math.min(1, p * 2.15);
        const tx = x + (u - x) * q,
          ty = y - 40 + (v - y) * q - Math.sin(Math.PI * q) * 65;
        c.globalAlpha = (1 - p) ** 0.6;
        c.beginPath();
        c.moveTo(x, y - 40);
        c.quadraticCurveTo((x + tx) / 2, (y + ty) / 2 - 65 * q, tx, ty);
        c.strokeStyle = "#2ee7cf";
        c.lineWidth = 2.2;
        c.stroke();
        this.glow(tx, ty, 38, "#41ffc9e8");
        this.star("#bafffb", tx, ty, 11);
        if (q === 1) {
          this.at(u, v - 38, () => {
            for (let j = 0; j < 3; j++) {
              c.rotate(Math.PI / 3);
              this.ring("#5aeed3", 2.2, 0, 0, 48 - 27 * p, 18);
            }
          });
        }
      } else if (action.who === 0) {
        for (let j = 0; j < 50; j++) {
          const q = p - j * 0.009;
          if (q < 0) continue;
          const tx = x + (u - x) * q,
            ty = y + (v - y) * q - 61 * Math.sin(Math.PI * q) - 29;
          c.globalAlpha = Math.sin(Math.PI * q) * 0.8;
          this.oval(
            j % 2 ? "#bc2744" : "#fe9d36",
            tx + Math.sin(j * 54) * 17,
            ty + Math.cos(j * 26) * 18,
            4 - j * 0.055,
            1.8,
          );
          if (j % 4 === 0) this.glow(tx, ty, 29, "#cd30388b");
        }
      } else {
        c.globalAlpha = Math.sin(Math.PI * p);
        for (let j = 0; j < 4; j++) {
          const r = ((j * 0.25 + p) % 1) * 180;
          this.ring("#d380ff", 1.5, u, v, r, r * 0.55);
        }
        b.guards.forEach((g, j) => {
          if (!g.song) return;
          const [tx, ty] = project(s, post(s, b, j).at);
          this.line("#cc64de80", 1, u, v, tx, ty - 31);
          this.glow(tx, ty - 44, 46, "#df6fdf98");
        });
      }
      c.restore();
    }
    if (
      b.won ||
      b.taken.length > old.taken.length ||
      (!old.letter && b.letter)
    ) {
      const at = b.won
        ? s.boat
        : b.taken.length > old.taken.length
          ? b.taken.at(-1)!
          : s.tile.indexOf("$");
      this.at(...project(s, at), () => {
        c.globalCompositeOperation = "lighter";
        c.globalAlpha = 1 - p;
        this.glow(0, -30, 90, "#ffaf2ad1");
        for (let j = 0; j < 36; j++) {
          const r = p * (34 + ((j * 67) % 59));
          this.star(
            gold,
            r * Math.cos(j * 4.1),
            r * Math.sin(j * 4.1) - 84 * p,
            3.7,
          );
        }
      });
    }
    if (
      action.kind === "encore" ||
      action.kind === "smoke" ||
      (old.duet === "empty" && b.duet === "ready")
    ) {
      b.crew.forEach((pos, j) =>
        this.at(...project(s, pos), () => {
          c.globalAlpha = Math.sin(Math.PI * p);
          c.globalCompositeOperation = "lighter";
          this.glow(
            0,
            -18,
            82,
            action.kind === "smoke" ? "#6392eb8b" : "#ffca48ae",
          );
          for (let i = 0; i < 22; i++) {
            const theta = i * 0.73 + t * 6;
            this.star(
              i % 2 ? hues[j] : gold,
              34 * Math.cos(theta),
              18 * Math.sin(theta) - ((i * 0.08 + p) % 1) * 104,
              4,
            );
          }
        }),
      );
    }
  }
}
