// From the repository root, run PLAYWRIGHT=/path/to/playwright-core/index.mjs
// node tools/cot-portraits.ts to render the two sovereigns from the game rigs.
import { writeFileSync } from "node:fs";
import { build } from "esbuild";

declare global {
  interface Window {
    printCards(): string;
  }
}

const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright-core");
const dir = "games/chain-of-thought/";
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import * as T from "three"
import {model} from "./games/chain-of-thought/models.ts"
import {pose} from "./games/chain-of-thought/poses.ts"
import {lightArmor} from "./games/chain-of-thought/lighting.ts"
import {Throne} from "./games/chain-of-thought/throne.ts"
window.printCards=()=> (${portraits.toString()})(T,model,pose,lightArmor,Throne)
`,
  },
  bundle: true,
  loader: { ".wasm": "binary" },
  write: false,
  platform: "browser",
});
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage();
  await p.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await p.evaluate(() => window.printCards());
  writeFileSync(dir + "sovereigns.jpg", Buffer.from(result.split(",")[1], "base64"));
} finally {
  await browser.close();
}

function portraits(
  T: typeof import("three"),
  model: typeof import("../games/chain-of-thought/models.ts").model,
  pose: typeof import("../games/chain-of-thought/poses.ts").pose,
  lightArmor: typeof import("../games/chain-of-thought/lighting.ts").lightArmor,
  Throne: typeof import("../games/chain-of-thought/throne.ts").Throne,
) {
  let seed = 7719;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const size = 800;
  function sheet(width = size) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = size;
    return c.getContext("2d")!;
  }
  const spread = sheet(2 * size);
  const r = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  r.setSize(size * 2, size * 2);
  for (const moth of [true, false]) {
    const id = moth ? "moth" : "warden";
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(32, 1, 0.01, 30);
    const rig = model("duelist", 0, id);
    lightArmor(rig.root).edge.value.setHex(moth ? 0x63ffff : 0xff661b);
    pose(rig, { step: 1, time: 1.9, wind: 0, run: 0, blocking: 0.67 }, new Throne(id));
    const target = rig.head.getWorldPosition(new T.Vector3());
    target.y -= moth ? 0.2 : 0.19;
    const angle = moth ? -0.38 : 0.26;
    camera.position
      .copy(target)
      .add(
        new T.Vector3(Math.sin(angle), moth ? 0.2 : 0.076, Math.cos(angle)).multiplyScalar(
          moth ? 2.46 : 2.83,
        ),
      );
    camera.lookAt(target);
    camera.rotateZ(moth ? -0.16 : 0.095);
    const key = new T.DirectionalLight(moth ? 0xffefd4 : 0xffbc82, moth ? 2.7 : 4.6);
    key.position.set(moth ? -4 : 4, 4, 1);
    const rim = new T.DirectionalLight(moth ? 0x73fffa : 0xff4a22, 7);
    rim.position.set(moth ? 2 : -2, 2, -4);
    scene.add(rig.root, key, rim, new T.HemisphereLight(0xafcefd, 0x9e4252, 0.49));
    r.render(scene, camera);

    // Lacquer sun, concentric ripples and split bristle strokes.
    const c = sheet();
    c.fillStyle = "#0b0c10";
    c.fillRect(0, 0, size, size);
    const accent = moth ? "#74f9e3" : "#ff4716",
      ochre = "#fac16b";
    function ring(radius: number, width: number, color: string, a: number, b: number) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.arc(400, 303, radius, a, b);
      c.stroke();
    }
    ring(159, 307, moth ? "#329692" : "#972817", 0, 7);
    for (let i = 0; i < 165; i++) {
      const a = rand() * 7;
      c.globalAlpha = rand() * 0.8;
      ring(
        rand() * 117 + 245,
        rand() ** 6 * 10 + 0.7,
        i % 3 ? accent : ochre,
        a,
        a + rand() ** 4 * 5,
      );
    }
    for (let j = 0; j < 190; j++) {
      c.save();
      c.translate(400, 303);
      c.rotate(rand() * 6.28);
      c.fillStyle = j % 4 ? ochre : accent;
      c.globalAlpha = 0.15 + 0.7 * rand();
      c.beginPath();
      c.moveTo(294, -2);
      c.lineTo(300 + rand() ** 4 * 290, 0);
      c.lineTo(294, rand() ** 5 * 18);
      c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
    c.drawImage(r.domElement, 0, 0, size, size);
    for (let k = 0; k < 9; k++) {
      const x = rand() * 130 - 120,
        y = rand() * 350 + 420,
        drift = rand() * 130;
      c.save();
      if (k % 2) {
        c.translate(size, 0);
        c.scale(-1, 1);
      }
      for (let j = 0; j < 65; j++) {
        const d = rand() ** 3 * 98,
          h = rand() * 14;
        c.globalAlpha = rand() * 0.85;
        c.strokeStyle = j % 7 === 0 ? ochre : j % 3 === 0 ? accent : "#080c11";
        c.lineWidth = rand() ** 3 * 9 + 0.9;
        c.beginPath();
        c.moveTo(-50, y - 180 + drift + d);
        c.bezierCurveTo(
          x + 110,
          y + 175 - h,
          x + 189,
          y - 50 + d,
          x + 290 + rand() * 202,
          y + 95 + h,
        );
        c.stroke();
      }
      c.restore();
    }
    for (let j = 0; j < 1900; j++) {
      const x = rand() * size,
        y = rand() * size;
      if (Math.hypot(x - 395, y - 310) < 199) continue;
      c.fillStyle = j % 4 ? ochre : accent;
      c.globalAlpha = rand() * 0.86;
      c.beginPath();
      c.ellipse(x, y, rand() ** 6 * 10 + 1, 0.6 + rand() * 1.2, (x - 400) * 0.001 - 1, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
    const ink = c.getImageData(0, 0, size, size);
    const raw = ink.data.slice();
    const stride = 4 * size;
    // Cut a broken ink contour into lit surfaces and let the paper show
    // through. Outermost pixels disappear into the deckle edge on each card.
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * stride + x * 4;
        const j = Math.min(raw.length - 4, Math.max(0, i + 4 * Math.round((rand() - 0.5) * 2.5)));
        let edge = 0;
        for (const k of [8, -8, stride * 2, -stride * 2])
          if (j + k >= 0 && j + k < raw.length)
            edge = Math.max(
              edge,
              Math.abs(raw[j + 1 + k] - raw[j + 1]),
              Math.abs(raw[j + k] - raw[j]),
            );
        const paper = (rand() - 0.5) * 31 + Math.sin(0.32 * x - 0.56 * y) * 4;
        const tint = Math.max(0, 1 - 0.53 * ((x - 400) / 400) ** 2 - 0.7 * (y / 800) ** 4);
        const inkEdge = Math.min(1, edge * 0.007);
        const v = 1.31 * tint * (1 - inkEdge * (0.42 + rand() * 0.47));
        for (let h = 0; h < 3; h++)
          ink.data[i + h] = Math.max(7 + h * 3, (raw[j + h] - 36) * v + paper + 8);
      }
    c.putImageData(ink, 0, 0);
    spread.drawImage(c.canvas, moth ? 0 : size, 0);
  }
  return spread.canvas.toDataURL("image/jpeg", 0.87);
}
