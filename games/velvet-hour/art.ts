import { solid, type Scene, type Board } from "./engine.ts";

const tau = Math.PI * 2;
export const hues = ["#ff8794", "#51f0d4", "#deacff"];
export const gold = "#ffda8a";
const ink = "#081328";
export const half = 64,
  rise = 40;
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
export class Art extends Brush {
  private drapery(s: Scene) {
    const fold = s.index === 1 ? "#a12047" : "#703995";
    this.poly("#280e2d", -55, -144, 55, -144, 55, -90, 0, -77, -55, -90);
    for (let i = 0; i < 6; i++) {
      this.oval(
        i % 2 ? fold : "#491736",
        -45 + 18 * i,
        -132,
        25,
        40 + Math.sin(i * 0.55) * 12,
      );
    }
    this.line("#ffe2a2", 2, -55, -90, -28, -83, 0, -80, 28, -83, 55, -90);
    for (const side of [-1, 1]) {
      this.c.save();
      this.c.scale(side, 1);
      this.poly(
        fold,
        -55,
        -144,
        -3,
        -144,
        -19,
        -100,
        -42,
        -58,
        -23,
        -18,
        -55,
        -18,
      );
      for (const j of [0, 6, 11]) {
        this.line(
          "#f3759559",
          3,
          -22 - j,
          -139,
          -32 - j * 0.8,
          -100,
          -45 - j * 0.4,
          -58,
          -31 - j * 1.3,
          -22,
        );
      }
      this.line("#eaaf67", 4, -55, -60, -41, -54, -31, -37);
      this.gem(gold, -31, -34, 3, 6);
      this.c.restore();
    }
  }
  private clock(k: number) {
    const c = this.c,
      r = (k - 1) * rise * 0.78;
    c.save();
    c.scale(half / rise, 1);
    const brass = "#ffcc8759";
    for (const radius of [r + 11, r + 8, r, r - 27, r - 30, 32, 27])
      this.ring(brass, 1.9, 0, 0, radius);
    for (let q = 0; q < 60; q++) {
      c.rotate(tau / 60);
      this.line(brass, q % 5 ? 2 : 4, 0, -r, 0, -r + (q % 5 ? 5 : 19));
      if (q % 5 === 0) {
        this.gem(brass, 0, -r + 28, 4, 5);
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
  // Paint the city once per resize. Flowing water, lanterns and actors
  // are layered separately so we can keep the fine masonry work.
  city(s: Scene, w: number, h: number) {
    let seed = 48256 + s.index;
    function rand() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const k = s.size,
      sky = s.level.sky;
    this.rect(
      this.grad(-h / 2, h * 0.45, sky, "#123450", "#092844", "#05152b"),
      -w / 2,
      -h / 2,
      w,
      h,
    );
    for (let n = 0; n < (w * h) / 350; n++) {
      const x = w * (rand() - 0.5),
        y = h * (rand() - 0.5);
      this.line(
        rand() < 0.5 ? "#020e2660" : "#60c7d428",
        rand() * 2,
        x,
        y,
        x + rand() * 26,
        y - 0.6,
      );
    }
    // Salt-streaked arcade, arched windows, string lights and carnival silk.
    for (const sign of [-1, 1]) {
      this.c.save();
      this.c.scale(sign, 1);
      const start = -rise * k - 46;
      for (let j = Math.ceil(w / 220) + 1; j >= 0; j--) {
        const x = j * 110,
          y = start + x * 0.625;
        if (j % 3 === 0) {
          for (let r = 0; r < 36; r++) {
            const sy = y + rand() * 340;
            this.line(
              "#fcb96a48",
              rand() * 3,
              x - 10 - rand() * 28,
              sy,
              x + rand() * 16,
              sy,
            );
          }
        }
        this.at(x, y, () => {
          const c = this.c;
          c.transform(1, 0.625, 0, 1, 0, 0);
          const base = rand() > 0.5 ? "#252742" : "#1b243d";
          const floor = 190,
            height = 150 + rand() * 150;
          this.rect(
            this.grad(-height, 0, sky, base, ink),
            -55,
            -height,
            111,
            height + 2,
          );
          for (const yy of [0, -floor]) {
            const lit = rand() > 0.28;
            this.rect("#040f22", -52, yy - 143, 103, 151);
            this.rect("#485473", -51, yy - 135, 98, 135);
            this.rect(base, -48, yy - 130, 93, 127);
            this.at(0, yy, () => {
              const glass = this.grad(
                -127,
                -10,
                "#7a3848",
                lit ? "#ffb857" : "#1a2a44",
                lit ? "#783548" : "#082131",
              );
              this.oval(ink, 0, -95, 36, 45);
              this.rect(ink, -36, -95, 72, 78);
              this.oval(glass, 0, -95, 29, 38);
              this.rect(glass, -29, -95, 58, 76);
              this.ring("#130f26", 4, 0, -105, 13);
              this.line(base, 4, -30, -89, 30, -89);
              for (let l = -1; l <= 1; l++)
                this.rect(ink, l * 15 - 2, -90, 4, 74);
              this.line(base, 6, -31, -46, 31, -46);
              for (let l = -5; l <= 5; l++)
                this.rect("#151c34", l * 8 - 1.6, -43, 3, 26);
              this.line("#755775", 1.5, -42, -51, 42, -51);
              this.rect("#050d24", -55, -18, 110, 18);
              this.rect("#42517a", -53, -20, 108, 4);
              if (lit) this.glow(0, -85, 86, "#ff8e3438");
              if (s.index === 1 || s.index === 4) this.drapery(s);
              if (j % 3 === 2 && s.index !== 1 && s.index !== 4) {
                this.poly(
                  s.level.silk,
                  -21,
                  -144,
                  21,
                  -144,
                  21,
                  -34,
                  0,
                  -19,
                  -21,
                  -34,
                );
                this.line(
                  "#ffc36c92",
                  2,
                  -18,
                  -144,
                  -18,
                  -37,
                  0,
                  -24,
                  18,
                  -37,
                  18,
                  -144,
                );
                this.gem(gold, 0, -74, 10, 20);
                this.gem(s.level.silk, 0, -74, 7, 16);
              }
            });
          }
          if (s.index === 6 || s.index === 3) {
            for (let i = 0; i < 16; i++) {
              c.save();
              c.translate(0, -88);
              c.rotate((i * Math.PI) / 8);
              this.rect("#ac7644", -5, -53, 10, 16);
              c.restore();
            }
            this.ring("#6f4433", 12, 0, -88, 38);
            this.ring(gold, 2, 0, -88, 38);
            this.ring("#d98b50", 5, 0, -88, 10);
            if (s.index === 3) {
              this.glow(0, -45, 98, "#ff6c1da6");
              this.oval("#ff8e35", 0, -36, 19, 8);
              this.oval("#ffe388", 0, -37, 12, 5);
            }
          }
          if (s.index === 2) {
            for (let i = 0; i < (j % 3) + 1; i++) {
              const u = i * 30 - 36;
              this.rect("#291729", u - 1, -33, 31, 32);
              this.rect("#935337", u, -31, 28, 28);
              this.line("#d79959", 3, u + 3, -27, u + 25, -7);
              this.line("#c58347", 3, u + 25, -27, u + 3, -7);
              this.rect("#d49150", u, -31, 28, 3);
            }
          }
          this.rect("#07162c", -56, -4, 112, 15);
          this.rect("#684b5e", -56, -4, 112, 2);
        });
      }
      for (let i = 0; i < w / 2; i += 7) {
        const x = i,
          y =
            start +
            x * 0.625 -
            117 +
            30 * Math.sin((Math.PI * (x % 330)) / 330);
        this.oval("#050b21", x, y, 4, 1.7);
        if (i % 35 === 0) {
          this.glow(x, y, 16, "#ffbc63bf");
          this.oval("#fff3b9", x, y, 2.8, 4.2);
        }
      }
      this.c.restore();
    }
    // Shadows on the Grand Canal and a pair of moored gondolas.
    for (const side of [-1, 1]) {
      this.c.save();
      this.c.scale(side, 1);
      this.at(half * k * 0.86, rise * k * 0.52, () => {
        this.c.rotate(-0.49);
        this.oval("#051025", 0, 4, 126, 18);
        const c = this.c;
        c.beginPath();
        c.moveTo(-135, -38);
        c.bezierCurveTo(-75, -6, 94, -21, 137, -49);
        c.bezierCurveTo(105, 19, -100, 20, -135, -38);
        c.fillStyle = "#070d20";
        c.fill();
        this.line("#b26e43", 3, -120, -27, -44, -15, 55, -20, 112, -33);
        this.line("#beac8e", 5, 112, -31, 132, -53, 131, -75);
        for (let y = 0; y < 4; y++)
          this.line("#ecc68f", 3, 132, -57 - y * 5, 140, -56 - y * 5);
        this.poly(s.level.silk, -31, -17, -14, -44, 35, -45, 49, -21);
        this.line("#f2bb79", 2, -31, -17, -14, -44, 35, -45, 49, -21);
        this.line("#93644c", 5, -102, -51, -24, 31);
        this.glow(-78, -28, 56, "#ffa24583");
        this.oval("#ffcb6e", -78, -26, 6, 10);
      });
      this.c.restore();
    }
    // Stone quays, tile inlays and canals
    for (let i = 0; i < s.tile.length; i++) {
      if (s.tile[i] === "~") continue;
      this.at(...project(s, i), () => {
        this.poly(
          this.grad(8, 60, "#311f36", "#2b2442", "#101a32"),
          -64,
          0,
          64,
          0,
          64,
          29,
          0,
          69,
          -64,
          29,
        );
        this.poly("#080f2680", 0, 40, 64, 0, 64, 29, 0, 69);
        this.line("#d5a175", 1.5, -64, 7, 0, 47, 64, 7);
        this.line("#9e7265", 1, -64, 24, 0, 64, 64, 24);
        const col = i % k,
          row = Math.floor(i / k),
          side = (col + row) % 2;
        this.gem(s.level.stone, 0, 0, 64, 40);
        this.gem(side ? "#0f162336" : "#ffeedb14", 0, 0, 64, 40);
        this.diamond("#05142d87", 1.8, 0.987);
        this.diamond("#e3c4a839", 1, 0.916);
        if (s.index === 1 && Math.abs(col - 3) === 1 && row > 0) {
          this.gem("#960e346d", 0, 0, 62, 38);
          this.line("#ffd58bb3", 1.5, -57, 2, -4, 36);
          this.line("#ffd58bb3", 1.5, 4, -36, 57, -2);
        }
        if (s.index === 2 || s.index === 5) {
          for (let j = 1; j < 5; j++) {
            const x = j * 12,
              y = j * 7.5;
            this.line("#1628345c", 1.8, x - 62, y, x, y - 39);
            this.line("#1628345c", 1.8, -x, 39 - y, 62 - x, -y);
          }
        }
        if (s.index === 3) {
          this.diamond("#ecb184ab", 1.6, 0.8);
          this.diamond("#2d2037af", 1, 0.72);
          for (const sign of [-1, 1]) this.gem("#d3ac91", sign * 42, 0, 4, 2);
        }
        if (s.index === 4) {
          this.gem(side ? "#12112d55" : "#ffd9bb50", 0, 0, 62, 39);
          for (const r of [0.35, 0.48, 0.85]) this.diamond("#ffdcae5b", 1.7, r);
          this.star("#ffde988a", 0, 0, 11);
        }
        if (!side) {
          this.diamond("#ebbc7d36", 1, 0.68);
          this.star("#f5c48845", 0, 0, 7);
        }
        for (let l = 0; l < 18; l++) {
          const x = rand() * 104 - 52,
            y = (rand() - 0.5) * (70 - Math.abs(x) * 1.25);
          this.line(
            "#ecceba2d",
            rand() + 0.45,
            x,
            y,
            x + rand() * 5,
            y + rand() * 2,
          );
        }
        if (s.tile[i] === "-") {
          this.gem("#12233d", 0, 0, 60, 37);
          this.diamond("#80bac5", 1.3, 0.8);
          this.oval("#b8e4e4", 0, -1, 10);
          this.oval("#12233d", 4, -5, 9);
        }
        if (s.tile[i] === "!") {
          this.diamond("#efa15b", 2, 0.81);
          for (let x = -2; x <= 2; x++)
            this.line("#c58155", 2, x * 8 - 8, -8, x * 8 + 8, 8);
        }
        for (let j = -1; j <= 1; j += 2) {
          this.gem("#ccac7e", j * 53, 0, 3, 2);
          this.gem("#ccac7e", 0, j * 33, 3, 2);
        }
      });
    }
    if (s.index === 6) this.clock(k);
    // Glow pools spill onto the floor from sconces.
    for (let l = 0; l < k; l++) {
      for (const i of [l, l * k]) {
        if (s.tile[i] === "~" || l % 2) continue;
        this.at(...project(s, i), () => {
          this.glow(0, -30, 145, "#ffc97064");
        });
      }
    }
    for (let l = 0; l < k; l++)
      for (const i of [l + k * (k - 1), k - 1 + k * l]) {
        if (s.tile[i] === "~" || l % 3 !== 0) continue;
        this.at(...project(s, i), () => {
          this.at(
            i % k === k - 1 ? 45 : -45,
            46,
            () => {
              this.rect("#191528", -6, -50, 12, 61);
              this.oval("#b88457", 0, -50, 7, 4);
              this.gem("#ffd574", 0, -53, 7, 13);
              this.glow(0, -53, 53, "#ffb142a2");
              this.gem("#fff9d8", 0, -53, 4, 10);
            },
            0.86,
          );
        });
      }
  }
  // Carved potted cypress trees, open ticket boxes and ironwork.
  prop(s: Scene, b: Board, i: number, t: number) {
    const code = s.tile[i];
    if (code === "#") {
      this.oval("#0714248f", 4, 3, 31, 13);
      this.poly("#423247", -18, -19, 19, -19, 14, 1, 0, 7, -14, 1);
      this.poly("#836370", -18, -19, -1, -17, 0, 7, -14, 1);
      this.oval("#cea470", 0, -18, 19, 9);
      this.oval("#291d34", 0, -19, 16, 7);
      this.oval("#10303c", 0, -34, 23, 22);
      for (let q = 0; q < 16; q++) {
        const y = -22 - q * 1.97,
          x = Math.cos(q * 2.4) * (19 - q * 0.97);
        this.oval(q % 2 ? "#143749" : "#18514e", x, y, 8, 8);
        this.oval(x < 0 ? "#4a9480" : "#277c72", x - 2, y - 5, 4, 2);
        if (q % 4 === 0) this.oval("#f39890", x + 2, y - 2, 2.4);
      }
      this.gem(gold, 0, -63, 4, 7);
    } else if (code === "|" && solid(s, b, i)) {
      this.oval("#08132980", 0, 0, 30, 9);
      for (let j = -2; j <= 2; j++) {
        const x = j * 10,
          y = -42 + Math.abs(x) * 0.45;
        this.line(ink, 6, x, 0, x, y);
        this.line("#e8bd86", 1.5, x - 2, 0, x - 2, y);
        this.gem(gold, x, y, 4, 7);
      }
      this.line(ink, 7, -22, -14, 22, -14);
      this.oval(gold, 0, -15, 9);
      this.oval(ink, 0, -17, 3);
      this.rect(ink, -2, -16, 4, 7);
    } else if (code === "*" && !b.taken.includes(i)) {
      this.glow(0, -8, 54, "#ffbd3788");
      this.oval("#402037aa", 0, 2, 24, 10);
      this.oval(gold, 0, 0, 16, 7);
      this.rect("#864634", -16, -8, 32, 9);
      this.oval("#ffdf9b", 0, -8, 16, 7);
      const y = -26 + Math.sin(t * 3 + i) * 3;
      if (s.index === 6 && i === s.targets[0]) {
        this.at(
          0,
          y - 2,
          () => {
            const edge = "#ffe79e";
            this.oval(edge, -8, -5, 11);
            this.oval(edge, 8, -5, 11);
            this.poly(edge, -19, -4, 19, -4, 0, 19);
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
            this.ring("#ffe3ac", 1.6, 0, 0, 6);
            this.star("#fffcd6", 0, 0, 6);
            this.line(edge, 2, 0, -7, 0, -20);
            this.ring(edge, 1.8, 0, -20, 3);
          },
          1 + 0.075 * Math.sin(t * 5),
        );
      } else {
        this.star("#5c3010", 0, y, 21);
        this.star("#ffeb7f", 0, y, 18);
        this.star("#ffffff", 0, y, 10);
      }
      this.glow(0, y, 23, "#ffd8287d");
      for (let j = 0; j < 4; j++) {
        const phase = (t * 0.6 + j * 0.24) % 1;
        this.star(
          "#fff1ad",
          Math.cos(j * 3.7) * 24,
          -45 * phase,
          Math.sin(phase * Math.PI) * 3,
        );
      }
    } else if (code === "$" && !b.letter) {
      this.oval("#06172c72", 0, 0, 19, 6);
      this.glow(0, -10, 33, "#fffbea55");
      this.at(0, -12 + Math.sin(t * 2) * 2, () => {
        this.c.rotate(-0.19);
        this.rect("#312135", -17, -11, 34, 22);
        this.rect("#ffefd0", -15, -9, 30, 18);
        this.line("#bb8763", 2, -14, -8, 0, 2, 14, -8);
        this.oval("#b51f3c", 0, 1, 4);
      });
    } else if (code === "+" && !b.door) {
      this.glow(0, -10, 34, "#ffba3977");
      this.ring(gold, 5, -8, -15, 8);
      this.line(gold, 5, -1, -9, 14, 5, 19, 0);
      this.line(gold, 5, 7, -2, 11, -7);
    } else if (code === ">") {
      const ready = b.taken.length === s.targets.length;
      const color = ready ? "#89ffdd" : "#c7f9ff";
      this.gem(ready ? "#41eead94" : "#125776dc", 0, 0, 55, 33);
      this.diamond(color, 2, 0.86);
      this.poly(color, -21, -2, 21, -2, 12, 7, -12, 7);
      this.poly(color, -2, -24, -2, -5, -18, -5);
      this.poly(color, 1, -19, 1, -5, 14, -5);
      if (ready) this.glow(0, 0, 55, "#34ffac71");
    }
  }
}
