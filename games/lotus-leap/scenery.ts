import { svg } from "./art.ts";

// Draw the banks and the water only on resize. The fish and glints move independently.
export function paint(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const density = Math.min(devicePixelRatio, 2);
  canvas.width = w * density;
  canvas.height = h * density;
  ctx.scale(density, density);
  let seed = 421;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  function path(d: string, color: string) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(d));
  }
  function oval(x: number, y: number, rx: number, ry: number, color: string, angle = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    ctx.fill();
  }
  const unit = Math.min(w * 1.3, h, 1100) / 850;
  // Soft, fractured reflections of sunlight.
  for (let i = 0; i < Math.ceil((w * h) / (unit * unit * 1450)); i++) {
    const x = rand() * w,
      y = rand() * h;
    const size = (0.3 + rand() * 1.2) * unit;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    if (i % 4) {
      ctx.globalAlpha = 0.025 + rand() * 0.05;
      ctx.rotate(rand() * 0.32 - 0.16);
      path(
        "M-74 3 Q-30 -12 -10 -9 Q12 -6 61 -15 Q48 -4 24 -4 Q-12 1 -25 8 Q-41 2 -74 3",
        i % 3 ? "#b2fff1" : "#00537d",
      );
    } else {
      ctx.globalAlpha = rand() * 0.5 + 0.15;
      oval(0, 0, 1 + rand() * 2, 1 + rand(), "#cefff5");
      oval(10, -3, 1, 1, "#c7fff9");
    }
    ctx.restore();
  }
  for (let i = 0; i < 46; i++) {
    const x = rand() * w,
      y = rand() * h;
    const s = unit * (0.4 + rand());
    oval(x, y, 13 * s, 1.4 * s, "#bffff950");
    oval(x + 19 * s, y - 4 * s, 5 * s, 1.1 * s, "#c4fffd70");
  }

  function sprig(x: number, y: number, angle: number, size: number, light: boolean) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);
    const leafColors = light
      ? ["#48ab56", "#81d249", "#b9ed68"]
      : ["#09675c", "#0f9767", "#49c56e"];
    for (let i = -2; i <= 2; i++) {
      const l = 0.73 + rand() * 0.45;
      ctx.save();
      ctx.rotate(0.34 * i + 0.12 * rand());
      ctx.scale(1, l);
      path("M0 0Q-9 -68 58 -117 Q29 -78 12 4Z", "#00394342");
      path("M0 0Q-27 -70 48 -120 Q14 -76 6 0Z", leafColors[0]);
      path("M0 0Q-27 -70 48 -120 Q5 -75 0 0Z", leafColors[1]);
      path("M-4 -48Q2 -94 48 -120 Q8 -87 -4 -48Z", leafColors[2]);
      ctx.restore();
    }
    ctx.restore();
  }
  function stone(x: number, y: number, s: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.rotate(rand() * 6);
    oval(0, 0, 57, 45, "#022e4666");
    path(
      "M-44 -18Q-39 -38 -22 -40L25 -33 Q45 -22 48 10L33 33Q8 41 -23 34Q-52 17 -44 -18",
      "#11475a",
    );
    path("M-44 -18Q-39 -38 -22 -40L25 -33 Q40 -20 41 -2L17 18L-23 19Q-52 3 -44 -18", "#337779");
    path("M-44 -18Q-39 -38 -22 -40L25 -33L-7 -29L-38 -12Z", "#69a893");
    ctx.restore();
  }
  function blossom(x: number, y: number, s: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.rotate(rand() * 5);
    oval(3, 4, 13, 14, "#00384980");
    for (let i = 0; i < 5; i++) {
      ctx.rotate(Math.PI * 0.4);
      oval(0, -7, 5, 8, "#fffada");
    }
    oval(0, 0, 5, 5, "#ffae23");
    oval(-1, -1, 3, 3, "#ffe74b");
    ctx.restore();
  }
  function cattail(x: number, y: number, angle: number, s: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(s, s);
    path("M0 0 Q-16 -110 0 -204L4 -208Q-7 -120 7 0Z", "#3b7b40");
    path("M-1 0Q-13 -110 0 -190Q-7 -110 2 0Z", "#c1eb53");
    ctx.translate(-2, -161);
    ctx.rotate(0.09);
    path("M-12 13V-22A12 12 0 0 1 12 -22V13A12 12 0 0 1 -12 13Z", "#813e39");
    path("M-10 8V-24A9 9 0 0 1 8 -24V8A9 9 0 0 1 -10 8Z", "#d77130");
    oval(-5, -17, 3, 12, "#ffb544");
    ctx.restore();
  }
  for (const side of [0, 1]) {
    ctx.save();
    ctx.translate(w * side, 0);
    ctx.scale(side ? -unit : unit, unit);
    const bottom = h / unit;
    const wide = w / h > 1.2;
    const edge = wide ? 1 : w / h < 0.7 ? 0.48 : 0.68;
    ctx.scale(edge, 1);
    // Reflected banks under the overhanging reeds.
    for (let i = 0; i < 90; i++) {
      const top = i % 2 === 0;
      const depth = rand() ** 2;
      const x = rand() * (wide ? 320 : 155) * (1 - depth);
      const y = depth * (top ? 210 : 300);
      oval(x - 15, top ? y : bottom - y, 32 + rand() * 36, rand() * 28 + 10, "#01405b18");
    }
    for (let i = 0; i < 8; i++)
      stone(i * 31 - 15, bottom - 100 + i * 17 + rand() * 28, 1.35 - i * 0.06);
    for (let i = 0; i < 5; i++) stone(34 * i - 12, 35 - i * 15, 0.95);
    for (let i = 0; i < 6; i++) {
      sprig(45 * i - 55, -55, -3.55 + rand() * 0.45, 1.5 - i * 0.12, false);
      sprig(50 * i - 45, bottom + 38, rand() * 0.6, 1.7 - i * 0.13, false);
    }
    sprig(-34, bottom - 72, 0.25, 1.44, false);
    sprig(-12, bottom - 15, -0.27, 1.58, true);
    if (side === 1) {
      cattail(62, bottom - 18, -0.14, 1.2);
      cattail(65, bottom - 10, 0.31, 1.03);
    } else cattail(65, bottom - 8, 0.04, 1.16);
    sprig(18, bottom + 30, 0.37, 1.42, true);
    sprig(113, bottom + 32, 0.7, 1, true);
    sprig(-57, bottom - 6, 0.9, 1.22, false);
    sprig(-12, 15, 2.6, 1, true);
    sprig(33, -41, 2.03, 1.15, true);
    sprig(118, -43, 2.12, 0.89, true);
    if (side === 0) {
      blossom(133, bottom - 53, 1.04);
      blossom(111, bottom - 40, 0.76);
      blossom(167, bottom - 29, 0.69);
    } else {
      blossom(46, 109, 0.97);
      blossom(23, 130, 0.67);
    }
    ctx.restore();
  }
}

function koi(flipped: boolean) {
  return `<svg viewBox="0 0 130 260" class="koi ${flipped ? "right" : "left"}">
    <g stroke="#ffd9a6" stroke-width="1.2" fill="#fff4cd">
      <g class="tail">
        <path d="M66 156Q81 193 48 241Q46 214 62 192Q48 207 23 206Q55 189 66 156"/>
        <path d="M70 178Q61 199 36 201Q51 192 70 178M68 178Q75 200 50 231Q52 207 68 178" fill="#ffc592" stroke="none"/>
      </g>
      <path d="M54 109Q31 111 36 137Q47 139 59 120M84 102Q103 104 109 125Q95 131 80 119"/>
      <path d="M36 54Q-4 71 6 104Q31 95 44 77 M79 42 Q118 45 121 77Q100 80 79 66" opacity=".88"/>
      <path d="M30 48 Q29 21 45 11 Q68 -4 86 38 Q97 70 84 113 Q76 145 70 182 L60 181 Q69 143 48 107 Q32 80 30 48Z"/>
    </g>
    <g fill="#ff6532">
      <path d="M38 35 Q32 21 49 14 Q67 10 76 32 Q71 42 59 40 Q47 46 38 35Z"/>
      <path d="M31 58 Q43 42 58 54 Q72 69 60 78 Q43 78 44 95 Q32 77 31 58Z M86 39 Q99 68 84 105 Q64 97 76 77 Q59 63 86 39"/>
      <path d="M51 112 Q68 96 81 116L73 148Q58 154 61 136Z"/>
      <ellipse cx="67" cy="163" rx="5" ry="8"/>
    </g>
    <path d="M55 60 Q84 96 67 136Q71 115 60 95Z" fill="#fff4cd" opacity=".7"/>
    <circle cx="34" cy="36" r="3.4" fill="#243849"/><circle cx="76" cy="23" r="3.4" fill="#243849"/>
  </svg>`;
}

export function scenery() {
  const points = [
    [21, 24],
    [82, 65],
    [12, 81],
    [73, 16],
    [88, 31],
    [32, 75],
    [7, 39],
    [65, 85],
    [53, 26],
    [29, 46],
    [76, 47],
    [42, 88],
  ];
  return (
    koi(false) +
    koi(true) +
    points
      .map(
        ([x, y], i) => `
    <div class="drift" style="left:${x}%;top:${y}%;animation-delay:-${i * 1.8}s">
    ${i % 3 === 0 ? `<i class="petal" style="transform:rotate(${i * 72}deg)"></i>` : svg("star")}</div>`,
      )
      .join("")
  );
}
