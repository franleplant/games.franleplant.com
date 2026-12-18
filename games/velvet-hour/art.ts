import { solid, type Scene, type Board } from "./engine.ts";

const tau = Math.PI * 2;
export const hues = ["#ff8794", "#51f0d4", "#deacff"];
export const gold = "#ffda8a";
const ink = "#081328";
export const half = 64,
  rise = 34;
type Paint = string | CanvasGradient;
export function project(s: Scene, i: number): [number, number] {
  const col = i % s.size,
    row = Math.floor(i / s.size);
  return [(col - row) * half, (col + row - s.size + 1) * rise];
}

export class Brush {
  c: CanvasRenderingContext2D;
  constructor(c: CanvasRenderingContext2D) {
    this.c = c;
    c.lineCap = "round";
    c.lineJoin = "round";
  }
  at(x: number, y: number, fn: () => void, scale = 1) {
    const c = this.c;
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    fn();
    c.restore();
  }
  poly(color: Paint, ...ps: number[]) {
    const c = this.c;
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < ps.length; i += 2) c.lineTo(ps[i], ps[i + 1]);
    c.closePath();
    c.fill();
  }
  line(color: Paint, width: number, ...ps: number[]) {
    const c = this.c;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (let i = 0; i < ps.length; i += 2) c.lineTo(ps[i], ps[i + 1]);
    c.stroke();
  }
  rect(fill: Paint, x: number, y: number, w: number, h: number) {
    this.c.fillStyle = fill;
    this.c.fillRect(x, y, w, h);
  }
  oval(fill: Paint, x: number, y: number, rx: number, ry = rx) {
    const c = this.c;
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, tau);
    c.fill();
  }
  ring(stroke: Paint, lw: number, x: number, y: number, r: number, h = r) {
    const c = this.c;
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.beginPath();
    c.ellipse(x, y, r, h, 0, 0, tau);
    c.stroke();
  }
  grad(y: number, y2: number, ...colors: string[]) {
    const g = this.c.createLinearGradient(0, y, 0, y2);
    colors.forEach((color, i) =>
      g.addColorStop(i / (colors.length - 1), color),
    );
    return g;
  }
  glow(x: number, y: number, r: number, hue: string) {
    const c = this.c,
      g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, hue);
    g.addColorStop(1, hue.slice(0, 7) + "00");
    this.oval(g, x, y, r);
  }
  gem(color: Paint, x: number, y: number, w: number, h = w) {
    this.poly(color, x, y - h, x + w, y, x, y + h, x - w, y);
  }
  diamond(color: Paint, lw: number, scale = 1) {
    const w = half * scale,
      h = rise * scale;
    this.line(color, lw, -w, 0, 0, -h, w, 0, 0, h, -w, 0);
  }
  star(color: Paint, x: number, y: number, r: number) {
    const points: number[] = [];
    for (let a = 0; a < 8; a++) {
      const b = a % 2 ? r * 0.34 : r;
      points.push(
        x + Math.sin((a * tau) / 8) * b,
        y + Math.cos((a * tau) / 8) * b,
      );
    }
    this.poly(color, ...points);
  }
  text(str: string, x: number, y: number, size: number, color = gold) {
    const c = this.c;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "700 " + size + "px system-ui";
    c.lineWidth = 4;
    c.strokeStyle = ink;
    c.strokeText(str, x, y);
    c.fillStyle = color;
    c.fillText(str, x, y);
  }
}
// Each mission uses its own marble, inlay and light direction.
const palettes = [
  ["#6c626a", "#403c4e", "#bca489"],
  ["#67517a", "#382b4d", "#d8ab94"],
  ["#4f6563", "#28394b", "#9ec3be"],
  ["#78514e", "#4a2f38", "#f89055"],
  ["#8d6b74", "#3e3050", "#dfbf94"],
  ["#46647b", "#273853", "#a7d5ea"],
  ["#505575", "#2b2e4a", "#e7b46d"],
];
export class Art extends Brush {
  private clock(k: number) {
    const c = this.c,
      r = (k - 0.6) * rise;
    c.save();
    c.scale(half / rise, 1);
    for (const radius of [r + 4, r, r - 5, r - 27, r - 30, 32, 27])
      this.ring("#ffcd798e", 1.2, 0, 0, radius);
    for (let q = 0; q < 60; q++) {
      c.rotate(tau / 60);
      this.line("#ffdc9488", q % 5 ? 1.2 : 3, 0, -r, 0, -r + (q % 5 ? 6 : 19));
      if (q % 5 === 0) {
        this.gem("#ffda90", 0, -r + 28, 4, 5);
        this.line("#f7ca8548", 1.5, 0, -36, 0, -r + 40);
        this.line(
          "#fee1ad5e",
          2,
          0,
          -39,
          25,
          -r + 38,
          0,
          -r + 53,
          -25,
          -r + 38,
          0,
          -39,
        );
      }
    }
    c.restore();
  }
  private side() {
    // Gilded fillets overlap rough cut stone on the canal edge.
    const c = this.c;
    c.save();
    c.transform(1, rise / half, 0, 1, 0, 0);
    this.rect(
      this.grad(0, 42, "#eaca8c", "#5c3834", "#372631", "#101723", "#060e19"),
      0,
      0,
      half,
      39,
    );
    for (const y of [1, 4, 8, 26, 29])
      this.line(
        y < 9 ? "#c8975b" : "#856243",
        y === 1 ? 2.5 : 0.9,
        0,
        y,
        half,
        y,
      );
    for (const x of [7, 22, 37, 52]) {
      this.gem("#201523", x, 17, 6, 8);
      this.gem("#f9b75e99", x, 17, 4, 6);
      this.gem("#382534", x, 17, 2, 4);
    }
    c.restore();
  }
  city(s: Scene) {
    let seed = s.index + 16729;
    const rand = () =>
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const c = this.c,
      n = s.size,
      palette = palettes[s.index];
    this.gem("#02071891", 0, 22, n * half + 14, n * rise + 21);
    for (let i = 0; i < s.tile.length; i++) {
      const code = s.tile[i];
      if (code === "~") continue;
      const col = i % n,
        row = Math.floor(i / n);
      this.at(...project(s, i), () => {
        for (const sign of [-1, 1]) {
          if (
            sign === -1
              ? col === n - 1 || s.tile[i + 1] === "~"
              : row === n - 1 || s.tile[i + n] === "~"
          ) {
            c.save();
            c.scale(sign, 1);
            c.translate(-half, 0);
            this.side();
            c.restore();
          }
        }
        const shade = (col + row) % 2,
          lit = palette[shade],
          light = palette[2];
        this.gem("#0e1320", 0, 0, half, rise);
        this.gem(
          this.grad(-34, 34, lit, lit, shade ? "#172533" : "#464557"),
          0,
          0,
          half - 1,
          rise - 1,
        );
        c.save();
        c.clip();
        for (let j = 0; j < 13; j++) {
          const x = rand() * 160 - 80,
            y = rand() * 68 - 34;
          this.line(
            j % 2 ? "#fff7cd11" : "#07071324",
            0.5 + rand(),
            x,
            y,
            x - 8,
            y - 3,
            x - 20,
            y - 1,
            x - 38,
            y - 8,
            x - 45,
            y - 8,
            x - 74,
            y - 18,
          );
        }
        for (let j = 0; j < 105; j++) {
          this.rect(
            rand() > 0.61 ? "#ffffdc1f" : "#0509181d",
            rand() * 128 - 64,
            rand() * 68 - 34,
            rand() * 3.8,
            0.3 + rand() * 0.8,
          );
        }
        if (s.index === 1 && Math.abs(col - 3) === 1) {
          this.gem("#780c26cb", 0, 0, 64, 34);
          for (const move of [-1, 1]) {
            c.save();
            c.scale(move, move);
            for (const inset of [5, 8])
              this.line(
                "#fbcd84c9",
                1.2,
                -64 + inset,
                inset / 2,
                -inset,
                34 - inset / 2,
              );
            c.restore();
          }
        }
        if (s.index === 2 || s.index === 5) {
          for (let j = 0; j < 10; j++) {
            this.at(j * 13 - 60, 0, () => {
              this.line("#14203170", 0.9, 0, -34, 0, 34);
              this.line("#ffe0b352", 0.9, 1, -34, 1, 34);
            });
          }
        }
        this.line(light + "9b", 1.2, -63, 0, 0, -33, 63, 0);
        this.line("#121428ad", 1.1, -63, 0, 0, 33, 63, 0);
        for (const r of [0.93, 0.87])
          this.diamond(light + (shade ? "50" : "7e"), 0.9, r);
        if (!shade || s.index === 4) {
          this.at(0, 0, () => {
            c.scale(1, rise / half);
            for (let j = 0; j < 8; j++) {
              c.rotate(Math.PI / 4);
              this.line("#ffdfaa52", 1, 0, -7, 7, -14, 0, -24, -7, -14, 0, -7);
              this.gem("#fdd2974a", 0, -28, 2, 4);
            }
            this.ring("#e1be8152", 1, 0, 0, 21);
          });
        }
        if (code === "-") {
          this.gem("#101d31", 0, 0, 61, 32);
          this.diamond("#84c2da", 1.2, 0.81);
          for (let j = 0; j < 18; j++)
            this.star(
              "#bfe5fa",
              rand() * 54 - 27,
              rand() * 30 - 15,
              rand() * 2,
            );
          this.oval("#9fcad7", 0, -1, 12);
          this.oval("#101d31", 5, -5, 11);
        }
        if (code === "!") {
          this.gem("#3a2331", 0, 0, 61, 32);
          this.diamond("#efa15b", 2, 0.81);
          for (let x = -2; x <= 2; x++)
            this.line("#c58155", 2, x * 8 - 8, -8, x * 8 + 8, 8);
        }
        for (let sign = -1; sign <= 1; sign += 2) {
          this.gem("#efbe7e", sign * 47, 0, 3.5, 2);
          this.gem("#efbe7e", 0, sign * 25, 3.5, 2);
        }
        c.restore();
        for (let sign = -1; sign <= 1; sign += 2) {
          for (let y = -1; y <= 1; y += 2) {
            if (
              (sign === -1 && y === -1 && col === 0) ||
              (sign === 1 && y === -1 && row === 0) ||
              (sign === -1 && y === 1 && row === n - 1) ||
              (sign === 1 && y === 1 && col === n - 1)
            ) {
              for (const [d, color] of [
                [1, "#936043"],
                [0.98, "#ffd881"],
                [0.93, "#482621"],
                [0.91, "#f3c46f"],
              ] as const)
                this.line(color, 2, sign * half * d, 0, 0, y * rise * d);
            }
          }
        }
      });
    }
    if (s.index === 6) this.clock(n);
    // Pools of light connect the platform with the lanterns on the buildings.
    for (let j = 0; j < n; j++) {
      for (const i of [j, j * n, j + n * (n - 1), n - 1 + j * n]) {
        if (s.tile[i] === "~" || j % 2 === 0) continue;
        this.at(...project(s, i), () =>
          this.glow(
            0,
            -24,
            147,
            (s.index === 5 ? "#79d7ff" : "#ff9c37") + "55",
          ),
        );
      }
    }
  }
  beacon(x: number, y: number, t: number) {
    this.at(x, y, () => {
      this.oval("#050d1cb8", 0, 3, 10, 5);
      this.line("#150f1b", 5, 0, 0, 0, -21);
      this.line("#af7043", 1.5, -2, -20, -2, 0);
      this.oval("#c08e4d", 0, -18, 6, 2);
      this.poly("#3b2523", -6, -16, 6, -16, 9, -39, -9, -39);
      this.poly("#ffd074", -4, -20, 4, -20, 6, -37, -6, -37);
      this.poly("#492930", -10, -39, 10, -39, 0, -49);
      this.gem(gold, 0, -49, 1.6, 4);
      this.glow(0, -29, 59 + 4 * Math.sin(t * 3 + x), "#ff982985");
      this.glow(0, -29, 22, "#ffdd96b0");
      this.oval("#fffce1", 0, -28, 2, 6 + Math.sin(t * 6 + y));
    });
  }
  prop(
    s: Scene,
    b: Board,
    i: number,
    t: number,
    draw: (index: number, height: number, y: number) => void,
  ) {
    const code = s.tile[i];
    if (code === "#") {
      this.oval("#06112277", 4, 3, 29, 11);
      this.oval("#090f1caf", 0, 0, 18, 7);
      draw(0, 75, 3);
    } else if (code === "|" && solid(s, b, i)) {
      this.oval("#08132980", 0, 0, 32, 9);
      draw(1, 69, 5);
    } else if (code === "*" && !b.taken.includes(i)) {
      this.glow(0, -16, 60, "#ffc13982");
      this.oval("#110a19aa", 0, 1, 27, 9);
      draw(2, 40, 5);
      const y = -50 + Math.sin(t * 3 + i) * 3;
      if (s.index === 6 && i === s.targets[0]) {
        this.at(
          0,
          y - 2,
          () => {
            this.oval("#ffe79e", -8, -5, 11);
            this.oval("#ffe79e", 8, -5, 11);
            this.poly("#ffe79e", -19, -4, 19, -4, 0, 19);
            this.poly(
              "#892841",
              -15,
              -5,
              -8,
              -13,
              0,
              -8,
              8,
              -13,
              15,
              -5,
              0,
              15,
            );
            this.ring("#e7a124", 3, 0, 0, 8);
            this.star("#fffcd6", 0, 0, 6);
            this.ring(gold, 1.8, 0, -19, 3);
          },
          1 + 0.075 * Math.sin(t * 5),
        );
      } else {
        this.star("#41290b", 0, y, 17);
        this.star("#ffc642", 0, y, 15);
        this.star("#fff4a8", 0, y, 10);
      }
      this.glow(0, y, 24, "#ffc02dc2");
      for (let j = 0; j < 7; j++) {
        const phase = (t * 0.66 + j * 0.14) % 1;
        this.star(
          "#fff4cf",
          Math.cos(j * 3.7) * 22,
          -56 * phase,
          Math.sin(phase * Math.PI) * 2.5,
        );
      }
    } else if (code === "$" && !b.letter) {
      this.oval("#06172caf", 0, 0, 20, 6);
      this.glow(0, -10, 33, "#fffbea89");
      draw(3, 29, -4 + Math.sin(t * 1.8) * 2);
    } else if (code === "+" && !b.door) {
      this.glow(0, -10, 34, "#ffba3977");
      this.ring(gold, 5, -8, -15, 8);
      this.line(gold, 5, -1, -9, 14, 5, 19, 0);
      this.line(gold, 5, 7, -2, 11, -7);
    } else if (code === ">") {
      const ready = b.taken.length === s.targets.length;
      const color = ready ? "#89ffdd" : "#c7f9ff";
      this.gem("#155476cd", 0, 0, 62, 32);
      this.diamond(color, 2, 0.89);
      this.glow(0, 0, 57, ready ? "#34ffacbd" : "#66e7ff64");
      draw(4, 60, 14 + Math.sin(t * 1.8) * 2);
      if (ready)
        for (let j = 0; j < 2; j++) {
          const offset = Math.sin(t * 4) * 2 - j * 9;
          this.line(
            color,
            3,
            -9,
            -44 + offset,
            0,
            -39 + offset,
            9,
            -44 + offset,
          );
        }
    }
  }
}
