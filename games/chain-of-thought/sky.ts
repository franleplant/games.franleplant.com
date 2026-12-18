// A low-resolution sky, with a repeatable landscape on each side of the pass.
export function paintSky(canvas: HTMLCanvasElement) {
  const scale = Math.max(2, Math.round(innerWidth / 520));
  const w = (canvas.width = Math.ceil(innerWidth / scale));
  const h = (canvas.height = Math.ceil(innerHeight / scale));
  const ctx = canvas.getContext("2d")!;
  let seed = 42;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  }
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  for (const [stop, color] of [
    [0, "#0d0a26"],
    [0.5, "#181342"],
    [0.76, "#312261"],
    [0.92, "#754185"],
    [1, "#e37aa1"],
  ] as const)
    sky.addColorStop(stop, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  function box(x: number, y: number, width: number, height: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
  }
  function glow(x: number, y: number, size: number, color: string) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color.slice(0, 7) + "00");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }
  glow(0, h * 0.7, h * 0.52, "#5933a266");
  glow(w, h * 0.56, h * 0.52, "#3443bf44");
  for (let i = 0; i < (w * h) / 135; i++) {
    const x = random() * w;
    const y = random() * h;
    const color = ["#8975ff", "#b3deff", "#ffbeed"][Math.floor(random() * 3)];
    ctx.globalAlpha = 0.15 + random() ** 4 * 0.8;
    box(x, y, 1, 1, color);
    if (i % 31 === 0) {
      glow(x, y, 6, color + "55");
      box(x - 1, y, 3, 1, color);
      box(x, y - 1, 1, 3, color);
      box(x, y, 1, 1, "#ffffff");
    }
  }
  ctx.globalAlpha = 1;
  function planet(cx: number, cy: number, r: number, ring: boolean) {
    cx = Math.round(cx);
    cy = Math.round(cy);
    const palette = ring
      ? ["#342463", "#473185", "#5b41a9", "#7853c9", "#ae7de8", "#f8bcff"]
      : ["#312e77", "#4148a0", "#4e64c3", "#5c8bdf", "#83caff", "#d7ffff"];
    glow(cx, cy, r * 2.4, palette[3] + "4a");
    function belt(front: boolean) {
      if (!ring) return;
      for (let y = -r; y <= r; y++) {
        for (let x = -2 * r; x <= 2 * r; x++) {
          const v = y + x * 0.34;
          if (v > 0 !== front) continue;
          const t = Math.hypot(x - v * 0.3, v * 4.5) / r;
          if (t > 1.24 && t < 1.91 && (t < 1.61 || t > 1.76)) {
            box(
              cx + x,
              cy + y,
              1,
              1,
              front && x < r ? (t < 1.36 ? "#ecc0ff" : "#b58aff") : "#8052ce",
            );
          }
        }
      }
    }
    belt(false);
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y);
        if (d > r) continue;
        const latitude = Math.round(y + x * 0.34 - (x * x * 0.12) / r);
        const bands = Math.sin(latitude * 0.57) + Math.cos(latitude * 1.1);
        const shift = Math.hypot(x + r * 0.57, y + r * 0.74) / r;
        let tone = Math.floor(4.5 - shift * 2.4 + bands * 0.46);
        if (d > r - 1 && shift < 1.4) tone = 5;
        box(cx + x, cy + y, 1, 1, palette[Math.min(5, Math.max(0, tone))]);
      }
    }
    belt(true);
  }
  const narrow = innerWidth <= 700;
  if (!narrow) planet(w * 0.105, h * 0.23, Math.round(Math.min(w * 0.038, h * 0.066)), true);
  planet(w * 0.905, h * (narrow ? 0.28 : 0.25), Math.max(4, Math.round(w * 0.016)), false);
  for (const [sx, sy, length] of [
    [0.23, 0.32, 14],
    [0.8, 0.16, 22],
    [0.72, 0.78, 12],
    [0.045, 0.63, 11],
  ]) {
    for (let i = 0; i < length; i++) {
      ctx.globalAlpha = 1 - i / length;
      box(sx * w + i, sy * h - i * 0.44, 1, 1, i ? "#938bfc" : "#ffffff");
    }
  }
  ctx.globalAlpha = 1;

  // Angular peaks with a lit rim, shaded rock faces and foreground pines.
  const bands = [
    ["#543683", "#8c52af", "#ce79cf"],
    ["#30235f", "#4c3486", "#7553ae"],
    ["#1b1944", "#302664", "#463881"],
    ["#100f30", "#1a1741", "#282055"],
  ];
  bands.forEach(([shadow, stone, rim], layer) => {
    let roughness = 0;
    for (let x = 0; x < w; x++) {
      const side = Math.abs((2 * x) / w - 1);
      roughness = 0.82 * roughness + random() * 2.4 - 1.2;
      const distance = Math.abs(Math.sin(x / (w * 0.054) + layer * 7.4));
      const height = (0.073 + side ** 2 * 0.16 + distance * 0.05) * (1 - 0.23 * layer);
      const y = Math.round(h - height * h + roughness - 2);
      box(x, y, 1, h - y, shadow);
      const face = Math.sin(x * 0.18 + layer) * 3 + random() * 4;
      box(x, y, 1, Math.max(0, Math.floor(height * h * 0.21 + face)), stone);
      box(x, y, 1, random() * 2, rim);
      if (layer < 2) {
        for (let i = 0; i < 3; i++)
          box(x, y + Math.floor(random() * 0.15 * h), 1 + random() * 4, 1, shadow);
      }
      if (layer > 1 && random() < 0.16 && side > 0.38) {
        const size = Math.round((0.018 + side ** 3 * 0.12 * random()) * h);
        for (let j = 0; j < size; j++) {
          const radius = Math.round(j * 0.145 * (1 + (j % 4) * 0.26));
          box(x - radius, y - size + j, 1 + radius * 2, 1, shadow);
        }
        box(x - 1, y - 2, 3, 6, shadow);
      }
    }
  });
}

// Chunky bitmap lettering for the marquee.
const letters: Record<string, string[]> = {
  C: ["01110", "11011", "11000", "11000", "11000", "11011", "01110"],
  H: ["11011", "11011", "11011", "11111", "11011", "11011", "11011"],
  A: ["01110", "11011", "11011", "11111", "11011", "11011", "11011"],
  I: ["1111", "0110", "0110", "0110", "0110", "0110", "1111"],
  N: ["110011", "111011", "111011", "111111", "110111", "110111", "110011"],
  O: ["01110", "11011", "11011", "11011", "11011", "11011", "01110"],
  F: ["11111", "11000", "11000", "11110", "11000", "11000", "11000"],
  T: ["111111", "111111", "001100", "001100", "001100", "001100", "001100"],
  U: ["11011", "11011", "11011", "11011", "11011", "11011", "01110"],
  G: ["011110", "110011", "110000", "110111", "110011", "110011", "011110"],
};

export function logo(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  let x = 0;
  for (const char of "CHAIN OF THOUGHT") {
    if (char === " ") {
      x += 3;
      continue;
    }
    const mint = x > 31 && x < 45;
    const rows = letters[char];
    for (const offset of [2, 1, 0]) {
      rows.forEach((row, y) => {
        ctx.fillStyle = mint
          ? ["#68ffda", "#26a99d", "#145c7f"][offset]
          : [y < 4 ? "#f9f6ff" : "#e3dfff", "#9783ef", "#5f45b8"][offset];
        for (let i = 0; i < row.length; i++)
          if (row[i] === "1") ctx.fillRect(x + i, y + offset, 1, 1);
      });
    }
    x += rows[0].length + 1;
  }
}
