import {
  glow,
  line,
  oval,
  poly,
  rect,
  sheet,
  spark,
  type Pen,
} from "./pixels.ts";
import type { Kind } from "./game.ts";

type Palette = Record<string, string>;
const ink = "#110d29";
function bitmap(rows: string[], colors: Palette) {
  const p = sheet(rows[0].length, rows.length);
  for (let y = 0; y < rows.length; y++)
    for (let x = 0; x < rows[y].length; x++) {
      const c = colors[rows[y][x]];
      if (c) rect(p, c, x, y);
    }
  return p.canvas;
}

const fox = bitmap(
  [
    "..k...........k......",
    "..kwk.......kwk......",
    "..krwk..kkkkrwk.kkk..",
    "..krrwwwwwkrrwkkbkk..",
    "..kwwwwwwwrrwkbkkk...",
    "..kwwrwwwwwwkkkkkbkk.",
    "..krwrrwrrrwwkkbbkk..",
    "..kwwwwwwwwwkbbkkk...",
    "..kkwwwkkkkwwkkkbkk..",
    "..krkwkggkrwwwkkk....",
    "...kywwwkwwrrrkk.....",
    "...kwwkwwrrwykrrkk...",
    "....kywwwwyykrrrkk...",
    "....krrrrrrrrdkk.....",
    "...krffrrrrddkkk.....",
    "...kbkdddkkkbbbk.....",
    "..klbbkbbkbbkbbbk....",
    "..kbbkkkbkkkklbbbk...",
    "..kkgkbbkkbbkkkgkk...",
    ".kmkkkrrrrddk.kkbk...",
    "..kk.kkggkkkk..kkk...",
    "....kbbkkbbbbkk......",
    "...kbbkk..kkbbk......",
    "..kgbk.....kkgk......",
    "..kkk.......kkbk.....",
    ".klbk.......kbkkk....",
    ".kkkk.......kkkkk....",
  ],
  {
    k: ink,
    w: "#fffef0",
    y: "#ffcb98",
    r: "#fa253c",
    f: "#ff744b",
    d: "#981739",
    b: "#30315c",
    l: "#788ab3",
    g: "#ffce59",
    m: "#dbe2da",
  },
);

export function fighter(
  p: Pen,
  x: number,
  y: number,
  t: number,
  face: number,
  air: boolean,
) {
  p.save();
  p.translate(Math.round(x), Math.round(y));
  p.scale(-face, 1);
  for (let j = 0; j < 31; j++) {
    const y = -2 - j * (air ? 0.27 : 0.17) + Math.sin(t * 8 - j * 0.29) * 2;
    rect(p, "#93183b", 4 + j, y, 1, Math.ceil(5 - j * 0.15));
    rect(p, "#ff3049", 4 + j, y, 1, Math.ceil(3.6 - j * 0.11));
    rect(p, "#ff6542", 4 + j, y);
  }
  p.drawImage(fox, -9, -14);
  line(p, ink, -7, 5, -25, 11, 3);
  line(p, "#54cbff", -7, 5, -25, 11, 2);
  line(p, "#f6ffff", -7, 6, -25, 12);
  line(p, "#ffa435", -10, 4, -8, 9);
  if (Math.cos(t * 4) > 0.87) spark(p, -21, 11, 2);
  p.restore();
}

const oni = [
  ".k.................k.",
  ".kk...............kk.",
  ".kgk.....kkk.....kgk.",
  ".kgwkkkkkrrrkkkkkwgk.",
  ".kgwwkrrrwwwrrrkwwgk.",
  ".kdggdrrwwwwwrrdggdk.",
  "..kddrrrrwwrrrrrddk..",
  ".kkrrrkkrrrrrkkrrrkk.",
  "kdrkkrrkkrrrkkrrkkrdk",
  "kdrrkkkrrrrrrrkkkrrdk",
  "kkdkgggkkrrrkkgggkdkk",
  ".kdkwwwggkkkggwwwkdk.",
  ".krrkkkwgkrkgwkkkrrk.",
  "..krrrdkkrrrkkdrrrk..",
  "..kkdrdrdkkkdrdrdkk..",
  "...krkkkdddddkkkrk...",
  "...kdkwwkxxxkwwkdk...",
  "....kkwwxkkkxwwkk....",
  ".....kkwkgggkwkk.....",
  ".......kdddddkk......",
  "........kkkkk........",
];
const faces = {
  wisp: bitmap(oni, {
    k: ink,
    g: "#ffad28",
    w: "#fff1b9",
    d: "#b91749",
    r: "#ff3a55",
    x: "#4b1640",
  }),
  mage: bitmap(oni, {
    k: ink,
    g: "#38eaff",
    w: "#efffff",
    d: "#7415b8",
    r: "#dc55ff",
    x: "#591489",
  }),
  guard: bitmap(oni, {
    k: ink,
    g: "#ffe68c",
    w: "#fff9d4",
    d: "#bf4325",
    r: "#ff8e23",
    x: "#742137",
  }),
  lord: bitmap(oni, {
    k: ink,
    g: "#ffd54a",
    w: "#fffae5",
    d: "#471368",
    r: "#9e35e0",
    x: "#961573",
  }),
};
export function spirit(
  p: Pen,
  x: number,
  y: number,
  t: number,
  kind: Kind,
  armored: boolean,
  flash = 0,
) {
  p.save();
  p.translate(Math.round(x), Math.round(y));
  const purple = kind === "mage" || kind === "lord",
    boss = kind === "lord";
  const aura = purple ? "#c539ff" : "#ff3560";
  const core = purple ? "#691fb0" : "#ab1748";
  const scale = boss ? 2 : kind === "guard" ? 1.23 : 1;
  p.scale(scale, scale);
  glow(p, aura + "b0", 0, 0, 27);
  for (let i = -11; i <= 11; i++) {
    const v = Math.sin(i * 1.2 + t * 8) * 2 + Math.sin(i * 0.43 - t * 6) * 3;
    const height = Math.round(13 + v + Math.abs(i) * 0.13);
    rect(p, aura, i, -height, 1, height + 8 - Math.abs(i) * 0.35);
    rect(p, core, i, 3 - height, 1, height + 3 - Math.abs(i) * 0.35);
    if (i % 5 === 0) rect(p, "#ffb699", i, -height - 2, 1, 2);
  }
  p.drawImage(faces[kind], -10, -10);
  if (kind === "mage") {
    for (const s of [-1, 1]) {
      poly(
        p,
        "#421450",
        s * 8,
        1,
        s * 14,
        -2,
        s * 17,
        -7,
        s * 15,
        3,
        s * 11,
        7,
        s * 14,
        9,
        s * 7,
        13,
      );
      line(p, "#ff98ff", s * 17, -7, s * 14, 2);
      line(p, "#e465ff", s * 14, 2, s * 9, 7);
    }
  }
  if (armored || boss) {
    const frame = boss ? "#ffab1c" : "#cf5918";
    poly(
      p,
      ink,
      -14,
      -6,
      -11,
      -6,
      -9,
      -14,
      0,
      -17,
      9,
      -14,
      11,
      -6,
      14,
      -6,
      14,
      5,
      8,
      8,
      9,
      -4,
      0,
      -2,
      -9,
      -4,
      -8,
      8,
      -14,
      5,
    );
    for (const d of [-1, 1]) {
      poly(p, frame, 0, -15, d * 8, -13, d * 10, -5, 0, -4);
      line(p, "#ffe591", 0, -15, d * 8, -13);
      line(p, "#ffdb5f", 0, -4, d * 9, -5);
      for (let j = 0; j < 3; j++) {
        rect(p, frame, d * 11 - 1, -4 + j * 4, 3, 3);
        rect(p, "#ffdf8d", d * 11 - 1, -4 + j * 4, 3);
      }
      poly(p, "#fff4ad", 0, -8, d * 11, -18, d * 6, -9, 0, -5);
    }
    rect(p, ink, -2, -12, 5, 6);
    rect(p, "#ff4150", -1, -11, 3, 4);
  }
  if (flash > 0.08) spark(p, 0, 0, 12, "#fffde5");
  p.restore();
}

export function thorn(p: Pen, x: number, y: number, t: number) {
  p.save();
  p.translate(Math.round(x), Math.round(y));
  glow(p, "#ff5709a0", 0, 0, 29);
  oval(p, ink, 0, 0, 11);
  for (let i = 0; i < 8; i++) {
    const angle = t + (i * Math.PI) / 4;
    const a = Math.cos(angle),
      b = Math.sin(angle);
    poly(
      p,
      "#ffe379",
      8 * a - 5 * b,
      8 * b + 5 * a,
      17 * a,
      17 * b,
      8 * a + 5 * b,
      8 * b - 5 * a,
    );
    poly(
      p,
      "#ff6b11",
      8 * a - 4 * b,
      8 * b + 4 * a,
      15 * a,
      15 * b,
      8 * a + 4 * b,
      8 * b - 4 * a,
    );
  }
  oval(p, "#ff9323", 0, 0, 10);
  oval(p, ink, 0, 0, 8);
  line(p, "#ffcc42", -4, -4, 2, 2, 3);
  line(p, "#ffcc42", 2, -4, -4, 2, 3);
  p.restore();
}
