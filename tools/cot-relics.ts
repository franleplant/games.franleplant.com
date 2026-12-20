// PLAYWRIGHT=/path/to/playwright-core/index.mjs node tools/cot-relics.ts
// Print ten individually engraved upgrade seals in campaign order.
import { writeFileSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright-core");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  const sheet = await page.evaluate(engrave);
  writeFileSync("games/chain-of-thought/talismans.jpg", Buffer.from(sheet.split(",")[1], "base64"));
} finally {
  await browser.close();
}

function engrave() {
  const tiles = [
    // Phoenix ash. Still water.
    [
      "#ff4613",
      "M0 -121C-8 -48 -77 -79 -85 9Q-52 -20 -36 -12Q-93 79 -1 99Q-28 54 0 22Q36 51 9 102Q99 84 67 -33Q66 6 38 11Q47 -73 0 -121Z",
    ],
    [
      "#31e5ec",
      "M0 -119C-19 -61 -69 -28 -69 17A69 69 0 1 0 69 17C69 -28 19 -61 0 -119ZM-43 14Q-29 58 21 57Q-57 80 -43 14Z",
    ],
    // Sky hook. Tuning fork.
    [
      "#39ffbe",
      "M-10 -74A24 24 0 1 1 14 -74L14 29C14 82 -54 93 -56 34L-35 38L-65 -22L-92 50L-76 43C-59 127 43 112 43 27L43 -2L18 6L14 -74ZM2 -88A11 11 0 1 0 2 -110A11 11 0 1 0 2 -88Z",
    ],
    [
      "#fb9722",
      "M-66 -89L-37 -112L-37 -23Q-37 8 0 11Q37 8 37 -23L37 -112L66 -89L66 -19Q65 24 16 38L12 89L20 95L0 117L-20 95L-12 89L-16 38Q-65 24 -66 -19ZM0 -90L13 -59L0 -20L-13 -59Z",
    ],
    // Thunderhead. Silk sutures.
    ["#9382ff", "M-51 -98L37 -98L-4 -22L71 -38L-40 118L-5 13L-84 27Z"],
    [
      "#ff6489",
      "M0 -119Q44 -72 16 -27L5 98L0 121L-5 98L-16 -27Q-44 -72 0 -119ZM0 -94Q-20 -65 0 -39Q20 -65 0 -94Z",
    ],
    // Long draw. Wind sandals.
    [
      "#ffaf31",
      "M-22 33L-13 -92L0 -129L14 -98L22 33L67 30L44 56L13 56L17 118L-17 118L-13 56L-44 56L-67 30ZM-7 -46L-7 20L2 20Z",
    ],
    [
      "#59d6ff",
      "M-97 -69L7 -43L-28 -1L-83 -24ZM-102 -7L-31 14L-55 43L-83 27ZM-50 67L13 -15L63 -31L70 -9L24 4L6 37L81 58L100 91L54 100Z",
    ],
    // Last vow. Falling star.
    [
      "#ff3758",
      "M0 -107Q27 -81 87 -77L82 -6Q79 67 0 112Q-75 66 -82 -6L-87 -77Q-27 -81 0 -107ZM0 -69L-29 -8L0 66L29 -8Z",
    ],
    [
      "#66ffe6",
      "M-26 -54L-4 -6L52 1L11 33L26 91L-24 59L-78 89L-63 35L-104 -4L-47 -7ZM-11 -54L49 -116L6 -33ZM28 -24L114 -99L61 -20ZM61 21L120 -36L90 21Z",
    ],
  ];
  let seed = 121;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const canvas = document.createElement("canvas");
  const side = 360;
  canvas.width = 5 * side;
  canvas.height = 2 * side;
  const c = canvas.getContext("2d")!;
  const tau = Math.PI * 2;
  for (const [i, [color, mark]] of tiles.entries()) {
    c.save();
    c.translate(((i % 5) + 0.5) * side, (Math.floor(i / 5) + 0.5) * side);
    c.beginPath();
    c.rect(-180, -180, 360, 360);
    c.clip();
    const metal = c.createLinearGradient(-36, -84, 36, 87);
    ["#f6ac54", "#fff2bd", "#bd6f33", "#ffe498", "#6c3526", "#efac50", "#ffe389"].forEach((h, k) =>
      metal.addColorStop(k / 6, h),
    );
    const wash = c.createRadialGradient(0, 0, 15, 0, 0, 190);
    wash.addColorStop(0, "#080615");
    wash.addColorStop(0.55, color + "8a");
    wash.addColorStop(1, "#080812");
    c.fillStyle = "#070913";
    c.fillRect(-180, -180, 360, 360);
    c.fillStyle = wash;
    c.fillRect(-180, -180, 360, 360);
    for (let j = 0; j < 260; j++) {
      c.save();
      c.rotate(rand() * tau);
      c.fillStyle = rand() > 0.85 ? metal : color;
      c.globalAlpha = rand() * 0.62;
      c.beginPath();
      c.moveTo(rand() * 97, -5);
      c.lineTo(112 + rand() ** 3 * 137, 0);
      c.lineTo(rand() * 92, 9 * rand() ** 3);
      c.fill();
      c.restore();
    }
    c.save();
    c.rotate(0.13 * (i % 2 ? 1 : -1));
    c.scale(0.93, 0.94);
    function edge(r: number, w: number, style: string | CanvasGradient, a = 0, b = tau) {
      c.beginPath();
      c.arc(0, 0, r, a, b);
      c.lineWidth = w;
      c.strokeStyle = style;
      c.stroke();
    }
    edge(71, 131, "#0a0c17");
    edge(123, 14, "#271e29");
    edge(133, 4, metal);
    edge(113, 3, metal);
    for (let j = 0; j < 40; j++) {
      c.rotate(tau / 40);
      edge(123, 4, j % 5 ? metal : color, 0.015, 0.109);
      if (j % 5 === 0) {
        const accent = new Path2D("M132 0L141 -6L164 0L141 6Z");
        c.fillStyle = metal;
        c.fill(accent);
      }
    }
    edge(92, 1.5, color);
    edge(98, 1, color + "7f");
    c.restore();
    c.save();
    c.scale(0.84, 0.84);
    c.rotate([0.18, 0, 0.48, 0.22, 0.085, 0.57, 0.66, -0.42, 0.085, 0][i]);
    if (i === 5) {
      c.strokeStyle = color;
      c.lineWidth = 9;
      c.stroke(new Path2D("M-117 -26C-82 -95 134 -61 88 10C61 88 -103 24 -96 74Q-73 114 -12 100"));
    }
    if (i === 1) {
      c.save();
      c.translate(0, 53);
      c.scale(1, 0.4);
      edge(95, 6, color);
      edge(116, 3, color);
      c.restore();
    }
    const path = new Path2D(mark);
    c.lineJoin = "round";
    c.shadowColor = color;
    c.shadowBlur = 24;
    c.strokeStyle = color;
    c.lineWidth = 9;
    c.stroke(path);
    c.shadowBlur = 0;
    c.strokeStyle = "#3a1813";
    c.lineWidth = 5;
    c.stroke(path);
    c.fillStyle = metal;
    c.fill(path, "evenodd");
    c.strokeStyle = "#fff0aa";
    c.lineWidth = 2;
    c.stroke(path);
    c.save();
    c.clip(path, "evenodd");
    c.strokeStyle = "#fffadf99";
    c.lineWidth = 11;
    c.stroke(path);
    for (let j = 0; j < 48; j++) {
      c.fillStyle = "#42260d42";
      c.fillRect(rand() * 176 - 88, rand() * 250 - 125, 0.75, rand() * 95);
    }
    c.restore();
    c.restore();
    for (let j = 0; j < 345; j++) {
      c.save();
      c.rotate(rand() * tau);
      c.globalAlpha = rand();
      c.fillStyle = j % 3 ? color : "#fffbdc";
      c.fillRect(rand() ** 0.4 * 175, 0, rand() ** 4 * 9 + 1, 1 + rand());
      c.restore();
    }
    c.restore();
  }
  const texture = c.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < texture.data.length; i += 4) {
    const grain = (rand() - 0.5) * 18;
    for (let k = 0; k < 3; k++) texture.data[i + k] += grain;
  }
  c.putImageData(texture, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.8);
}
