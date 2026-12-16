import { burst, gradient, ink, lettering, oval, path, white } from "./paint.ts";
import type { Ctx } from "./paint.ts";
import { mascot } from "./mascots.ts";

// Layered scenery in a fixed-height world with an expanding horizon.
function palm(c: Ctx, x: number, y: number, scale: number, flip = 1) {
  c.save();
  c.translate(x, y);
  c.scale(scale * flip, scale);
  path(c, "M-10 0 Q-2 -62 35 -94 Q8 -48 11 0", "#965146", 3);
  c.translate(31, -87);
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate(0.1 + i * 0.78);
    path(
      c,
      "M0 0 Q39 -36 73 11 L61 8 L56 0 L55 9 L40 6 L36 -2 L35 5 Q12 -2 0 0",
      i % 2 ? "#0ca279" : "#0c7770",
      2,
    );
    c.restore();
  }
  c.restore();
}
function island(c: Ctx, x: number, y: number, s: number, flip: number) {
  c.save();
  c.translate(x, y);
  c.scale(s * flip, s);
  oval(c, 0, 15, 220, 13, "#f7ffff8a");
  path(
    c,
    "M-180 0 Q-143 -74 -98 -84 L-72 -145 Q-47 -178 -21 -167 L19 -112 L57 -118 Q80 -121 108 -52 L164 0Z",
    "#2d93b6",
  );
  path(
    c,
    "M-156 -16 L-97 -84 L-82 -56 L-43 -163 L-58 -30 L-2 -135 L18 -106 L34 -32 L59 -116 L78 -60 L103 -57 L145 -9",
    "#4ab3bb",
  );
  path(
    c,
    "M-96 -85 L-75 -149 Q-53 -183 -21 -168 L-2 -139 L-39 -146 L-57 -132 L-63 -110Z",
    "#73db9c",
  );
  palm(c, 132, -9, 0.96, -1);
  palm(c, 95, -16, 0.57, 1);
  for (let i = -5; i <= 5; i++) {
    const h = 28 + Math.cos(i * 4) * 6;
    oval(c, i * 27, -17, 33, h, "#127f79");
    oval(c, i * 27 - 5, -26, 29, h * 0.76, "#27bc73");
    oval(c, i * 27 - 4, -29 - h * 0.52, 18, h * 0.35, "#98df60");
  }
  path(c, "M-186 4 Q-152 -26 -66 -18 Q0 -26 77 -19 Q176 -18 191 6 Q41 21 -186 4", "#ffb14a");
  oval(c, 0, -4, 168, 11, "#fff298");
  c.restore();
}
function frond(c: Ctx, x: number, y: number, scale: number, a: number, flip: number) {
  c.save();
  c.translate(x, y);
  c.scale(flip * scale, scale);
  c.rotate(a);
  path(
    c,
    "M-30 -16 C42 -65 170 -91 275 23 Q248 6 219 4 L187 -24 L202 3 L166 3 L121 -28 L144 5 L107 14 L67 -10 L84 16 L48 26 L19 10 L28 34 L-19 56Z",
    "#005768",
    4,
  );
  path(c, "M-28 -17 C59 -70 176 -88 275 23 Q149 -63 -29 17", "#087d77");
  path(c, "M-19 -21 C73 -69 183 -73 275 23 Q181 -57 -19 -7", "#12b77d");
  path(c, "M-33 30 Q70 -56 224 -6 Q89 -41 -33 44", "#023f58");
  c.restore();
}
function flower(c: Ctx, x: number, y: number, r: number) {
  c.save();
  c.translate(x, y);
  c.scale(r / 40, r / 40);
  c.rotate(0.23);
  for (let j = 0; j < 5; j++) {
    c.rotate(1.2566);
    path(
      c,
      "M0 1 Q-30 -25 -14 -36 C-11 -45 16 -46 16 -33 Q24 -13 0 1",
      gradient(c, -42, -5, "#ff9385", "#ff4361", "#cc1a54"),
      2.5,
      "#77264d",
    );
    path(c, "M-4 0 L-8 -22 L-1 -12 L4 -23 L4 0", "#ff9632");
  }
  oval(c, 0, 0, 9, 9, "#ffeb48");
  c.restore();
}
export function backdrop(c: Ctx, w: number, h: number, playing: boolean) {
  c.save();
  const scale = h / 850;
  c.scale(scale, scale);
  const width = w / scale;
  const horizon = playing ? 156 : 425;
  const sun = width < 900 ? width * 0.54 : width * 0.32;
  c.fillStyle = gradient(c, 0, horizon, "#1ca8fa", "#5edafe", "#c4fafa");
  c.fillRect(0, 0, width, horizon + 1);
  c.save();
  c.translate(sun, horizon - 125);
  for (let i = 0; i < 28; i++) {
    c.rotate(Math.PI / 14);
    path(c, "M0 0 L-53 -1100 L54 -1100Z", "#fffbc922");
  }
  c.restore();
  for (let i = 0; i < 14; i++) {
    const x = width * ((0.19 + i * 0.3819) % 1);
    const y = horizon - 54 - ((i * 115) % 320);
    const size = 0.48 + ((i * 37) % 95) / 100;
    c.save();
    c.translate(x, y);
    c.scale(size, size * 0.84);
    path(
      c,
      "M-154 4 Q-133 -9 -104 -8 Q-93 -35 -62 -25 C-55 -88 27 -105 42 -42 Q87 -59 93 -19 Q132 -24 151 -3 Q182 -2 194 5Z",
      "#fffdf1b3",
    );
    path(
      c,
      "M-146 4 Q-124 -2 -70 -1 Q-59 -24 -20 -18 Q0 -54 50 -24 Q80 -25 92 -7 L194 5Z",
      "#b2f4ffb0",
    );
    c.restore();
  }
  for (const [x, y, s] of [
    [0.13, -245, 1],
    [0.17, -267, 0.65],
    [0.81, -135, 1],
    [0.86, -160, 0.6],
    [0.77, -160, 0.67],
  ]) {
    c.save();
    c.translate(width * x, horizon + y);
    c.scale(s, s);
    path(c, "M-22 -6 Q-9 -10 1 0 Q9 -12 23 -11 Q9 -7 1 6 Q-8 -3 -22 -6", "#1077a3");
    c.restore();
  }
  c.fillStyle = gradient(c, horizon, 850, "#23c1db", "#32e5dd", "#09aeda", "#0064ad");
  c.fillRect(0, horizon, width, 851 - horizon);
  c.fillStyle = "#eefff0";
  c.fillRect(0, horizon, width, 5);
  island(c, 0, horizon, Math.min(1.21, width / 920), 1);
  island(c, width, horizon - 3, Math.min(0.97, width / 1070), -1);
  for (let i = 0; i < 185; i++) {
    const t = (i * 0.12578435) % 1;
    const x = ((i * 0.618033) % 1) * width;
    const y = horizon + 11 + (836 - horizon) * t * t;
    c.save();
    c.translate(x, y);
    c.scale(0.28 + t + (i % 7) / 9, 0.24 + t);
    path(
      c,
      "M-34 0 Q-9 3 4 -4 Q21 -1 48 -1 Q8 4 -34 0",
      ["#e4ffff77", "#1378bf55", "#8dffff99", "#086ea933"][i % 4],
    );
    c.restore();
  }
  const s = Math.min(1.4, width / 1100, playing ? 0.83 : 1.4);
  for (const f of [-1, 1]) {
    const x = f === 1 ? 0 : width;
    frond(c, x, 0, s, 1.34, f);
    frond(c, x, -6, s * 1.04, 0.8, f);
    frond(c, x, -15, s * 1.2, 0.33, f);
    frond(c, x, 840, s, -1.14, f);
    frond(c, x, 888, s * 1.28, -0.72, f);
    frond(c, x - 20 * f, 880, s * 1.38, -0.29, f);
    flower(c, x + 55 * s * f, 808, 46 * s);
    flower(c, x + 113 * s * f, 841, 31 * s);
  }
  c.restore();
}
function splash(c: Ctx, x: number, y: number, s: number, flip: number) {
  c.save();
  c.translate(x, y);
  c.scale(flip * s, s);
  path(
    c,
    "M0 0 C-115 26 -140 -48 -192 -57 Q-145 -69 -108 -39 Q-136 -89 -177 -117 Q-119 -108 -72 -41 Q-82 -71 -72 -99 Q-45 -44 10 -27",
    "#efffff",
  );
  path(
    c,
    "M-4 -5 Q-77 5 -151 -46 Q-132 -45 -90 -24 Q-107 -70 -148 -98 Q-91 -62 -68 -23 L-69 -60 Q-28 -17 -4 -5",
    "#60edff",
  );
  for (const [u, v, r] of [
    [-186, -92, 8],
    [-129, -133, 6],
    [-89, -104, 4],
    [-163, -9, 5],
    [-202, -70, 3],
  ]) {
    oval(c, u, v, r * 1.6, r, white, 0, ink, 0.61);
  }
  c.restore();
}
export function duo(c: Ctx, x: number, y: number, s: number, t: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  oval(c, 0, 82, 321, 50, "#087bbe80");
  oval(c, 0, 81, 308, 39, "#ceffff");
  oval(c, 0, 81, 276, 34, "#13b8e7");
  const bounce = Math.sin(t * 2) * 4;
  burst(c, 0, -21, 164, 11, "#ff842e", 0.48, 12, ink);
  burst(c, 0, -21, 158, 11, "#ffe93f", 0.47);
  burst(c, 0, -21, 101, 11, "#fffce1", 0.5);
  splash(c, -156, 74, 1 + bounce * 0.01, 1);
  splash(c, 156, 74, 1 - bounce * 0.01, -1);
  mascot(c, 0, -134 + bounce, 6 + bounce, 136, 0.17, t % 4.5 > 4.37);
  mascot(c, 1, 134 + bounce, -6 - bounce, 136, -0.19, t % 5.1 > 4.94);
  path(
    c,
    "M-283 98 Q-226 130 -139 91 L-143 105 Q-34 75 9 115 Q-16 85 -56 82 Q5 67 91 97 Q170 122 236 86 L231 100 L284 88 Q200 142 84 119 Q-45 132 -77 116 Q-188 151 -283 98",
    white,
  );
  path(
    c,
    "M-220 124 Q-129 130 -78 96 Q-72 113 -18 118 Q-82 114 -112 122 L-104 115 Q-153 136 -220 124 M67 107 Q155 137 225 107 Q176 126 134 126 L160 130 Q115 136 67 107",
    "#5eeaff",
  );
  for (const [a, b, r] of [
    [-291, -84, 14],
    [288, -85, 19],
    [-246, -146, 22],
    [245, -170, 13],
    [48, 113, 14],
    [-229, 110, 10],
  ]) {
    burst(c, a, b, r + 3 * Math.sin(t * 3 + a), 4, "#ffef53", 0.35, 4, white);
  }
  c.restore();
}
export function logo(c: Ctx, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.rotate(-0.078);
  // Overlapping strokes join the letters into one die-cut wordmark.
  for (const [layer, offset] of [
    [38, 14],
    [30, 15],
    [35, 1],
    [25, 1],
    [0, 0],
  ]) {
    for (const [i, word] of ["BUMP", "BAY"].entries()) {
      const size = i ? 192 : 169;
      const step = 117;
      [...word].forEach((char, j) => {
        const k = j - (word.length - 1) / 2;
        c.save();
        c.translate(k * step, i * 116 + 7 * k * k + offset);
        c.rotate(k * 0.097 + (j === 1 ? -0.035 : 0.035));
        const color = i
          ? gradient(c, -49, 58, "#fff870", "#ffdc29", "#ff9e19")
          : gradient(c, -20, 60, "#fffefa", "#dbf9ff", "#8cdcf6");
        const stroke = layer === 38 || layer === 35 ? "#fffff4" : ink;
        if (layer) lettering(c, char, 0, 0, size, stroke, layer, stroke);
        else {
          lettering(c, char, 0, 7, size, i ? "#ed5929" : "#1496d9", 6);
          lettering(c, char, 0, 0, size, color);
        }
        c.restore();
      });
    }
  }
  for (const f of [-1, 1]) {
    c.save();
    c.scale(f, 1);
    path(
      c,
      "M205 94 Q249 29 275 56 Q290 83 205 94 M215 113 Q282 99 264 128 Q252 138 215 113",
      "#54effe",
      7,
      ink,
    );
    oval(c, 285, 24, 11, 11, "#84f2ff", 5);
    oval(c, 261, 60, 9, 5, white, 0, ink, -0.35);
    c.restore();
  }
  c.restore();
}
