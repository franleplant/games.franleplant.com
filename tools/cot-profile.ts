/**
 * Render a reproducible duel in Chrome. Use Node 24 from the arcade root.
 * PLAYWRIGHT may point at the absolute path of playwright-core/index.mjs.
 * node tools/cot-profile.ts fox before=/path/to/old/worktree frames=240
 * Replace fox with architect, tempest, or all. Add desktop or phone
 * to restrict capture to one viewport, or wall to
 * feed actual rAF spacing to the adaptive resolution controller.
 * Chrome's portrait layout here is a viewport test on the same host GPU.
 * By default advance the game 1/60 s per requestAnimationFrame callback.
 * Each row records the rAF timestamp interval and actual callback spacing.
 * Inspect spacing in the row after ghostVisible first becomes true. GPU timings
 * require EXT_disjoint_timer_query_webgl2 and are omitted if unavailable.
 * All durations are in milliseconds. "load" includes navigation to the
 * in-memory HTML fixture. "launch" runs from boss selection through the
 * first draw submission and is sensitive to shader cache state. Heap and
 * backing storage are V8 measurements after GC, excluding GPU memory.
 */
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Fight } from "../games/chain-of-thought/combat.ts";
import type { View } from "../games/chain-of-thought/view.ts";

const args = process.argv.slice(2);
const option = (key: string) =>
  args.find((a) => a.startsWith(key + "="))?.slice(key.length + 1);
const before = option("before");
const frames = Number(option("frames") ?? 240);
const names = ["fox", "architect", "tempest"];
const bosses = args.includes("all")
  ? names
  : [args.find((a) => names.includes(a)) ?? "fox"];
if (!Number.isInteger(frames) || frames < 30 || frames > 550)
  throw Error("Use 30–550 frames.");
const output = mkdtempSync(join(tmpdir(), "cot-profile-"));
console.log(output);
const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright-core");
const dir = "games/chain-of-thought/";
async function fixture(root: string) {
  const bundle = await build({
    absWorkingDir: resolve(root),
    nodePaths: [resolve("node_modules")],
    entryPoints: [dir + "main.ts", dir + "styles.css"],
    bundle: true,
    write: false,
    outdir: "dist",
    minify: true,
    target: "es2020",
    loader: {
      ".woff2": "dataurl",
      ".svg": "dataurl",
      ".png": "dataurl",
      ".webp": "dataurl",
      ".jpg": "dataurl",
      ".mp3": "base64",
      ".wasm": "binary",
    },
    logOverride: { "empty-import-meta": "silent" },
    plugins: [
      {
        name: "instrument",
        setup(plugin) {
          plugin.onLoad(
            { filter: /chain-of-thought[/\\](main|poses)\.ts$/ },
            ({ path }) => {
              let contents = readFileSync(path, "utf8");
              if (path.endsWith("main.ts")) {
                if (!contents.includes("requestAnimationFrame(frame);"))
                  throw Error("Game loop changed");
                contents =
                  contents.replaceAll("requestAnimationFrame(frame);", "") +
                  `
        window.bench = () => ({f,view,frame:dt=>frame(last+dt)})`;
              } else {
                contents =
                  contents.replace(
                    "export function pose(",
                    "function originalPose(",
                  ) +
                  `
        export function pose(m,frame,...rest) {
          const t=performance.now();
          originalPose(m,frame,...rest);
          window.poseTime+=performance.now()-t;
        }`;
              }
              return { loader: "ts", contents };
            },
          );
        },
      },
    ],
  });
  const asset = (ext: string) =>
    bundle.outputFiles.find((x) => x.path.endsWith(ext))!.text;
  return readFileSync(join(root, dir, "index.html"), "utf8")
    .replace("<!--style-->", () => "<style>" + asset(".css") + "</style>")
    .replace("<!--script-->", () => "<script>" + asset(".js") + "</script>");
}
declare global {
  interface Window {
    bench(): { f: Fight; view: View; frame(dt: number): void };
    poseTime: number;
  }
}

async function profile({
  boss,
  frames,
  wall,
}: {
  boss: string;
  frames: number;
  wall: boolean;
}) {
  const now = performance.now.bind(performance);
  document.getElementById("duel")!.click();
  const start = now();
  window.poseTime = 0;
  document.getElementById(boss)!.click();
  const launch = now() - start;
  const { f, view, frame } = window.bench();
  const draw = view.renderer;
  view.opening = 1;
  document.getElementById("hud")!.hidden = false;
  document.getElementById("pause")!.hidden = false;
  const gl = draw.getContext() as WebGL2RenderingContext;
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = debug
    ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
    : "unknown";
  const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const queue: { q: WebGLQuery; target: string }[] = [];
  const gpuTimes: Record<string, number[]> = { mirror: [], world: [] };
  let disjoint = 0;
  function poll() {
    if (!timer) return;
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      disjoint++;
      for (const { q } of queue) gl.deleteQuery(q);
      queue.length = 0;
    }
    while (
      queue.length &&
      gl.getQueryParameter(queue[0].q, gl.QUERY_RESULT_AVAILABLE)
    ) {
      const { q, target } = queue.shift()!;
      gpuTimes[target].push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q);
    }
  }
  let sim = 0,
    render = 0,
    calls = 0,
    triangles = 0,
    reflectionCalls = 0;
  const tick = f.tick.bind(f);
  f.tick = (...args) => {
    const t = now();
    tick(...args);
    sim += now() - t;
  };
  if (view.dragon) {
    const update = view.dragon.update.bind(view.dragon);
    view.dragon.update = (...args) => {
      const t = now();
      update(...args);
      window.poseTime += now() - t;
    };
  }
  const renderScene = draw.render.bind(draw);
  const warmup = 60;
  let i = 0;
  draw.render = (...args) => {
    const reflected = !!draw.getRenderTarget();
    const q = timer && i >= warmup ? gl.createQuery() : null;
    if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    const t = now();
    renderScene(...args);
    render += now() - t;
    if (q) {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      queue.push({ q, target: reflected ? "mirror" : "world" });
    }
    calls += draw.info.render.calls;
    if (reflected) reflectionCalls += draw.info.render.calls;
    triangles += draw.info.render.triangles;
  };
  const press = (code: string, down: boolean) =>
    window.dispatchEvent(
      new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true }),
    );
  const tap = (code: string) => {
    press(code, true);
    press(code, false);
  };
  const raf = () =>
    new Promise<number>((resolve) => requestAnimationFrame(resolve));
  let previous = 0,
    lastBegin = 0,
    gold = 0,
    red = 0,
    release = 0,
    next = 8;
  const rows = [];
  for (; i < frames + warmup; i++) {
    const stamp = await raf();
    const begin = now();
    const spacing = begin - lastBegin;
    lastBegin = begin;
    const interval = stamp - previous;
    previous = stamp;
    poll();
    sim = render = calls = triangles = reflectionCalls = window.poseTime = 0;
    gold = f.canParry ? gold + 1 : 0;
    red = f.danger ? red + 1 : 0;
    if (gold === 11) tap("KeyF");
    if (red === 11) {
      const code = f.hero.x < 0 ? "ArrowRight" : "ArrowLeft";
      press(code, true);
      tap("ShiftLeft");
      press(code, false);
    }
    if (
      i >= next &&
      !release &&
      !f.dash &&
      !f.buffered &&
      (!f.rival || f.rival.stun) &&
      !f.warning
    ) {
      press("Space", true);
      release = i + (f.storm && !f.storm.exposed ? 19 : 5);
      next = i + 12;
    }
    if (release && (i >= release || !f.focus)) {
      press("Space", false);
      release = 0;
    }
    const t = now();
    frame(wall && i ? interval : 1000 / 60);
    const cpu = now() - t;
    if (i >= warmup)
      rows.push({
        frame: i + 1,
        programs: draw.info.programs?.length,
        ghosts: view.ghosts.length,
        ghostVisible: !!view.ghosts[0]?.rig.root.visible,
        spacing,
        interval,
        cpu,
        sim,
        pose: window.poseTime,
        render,
        calls,
        reflectionCalls,
        triangles,
      });
    if (!calls || gl.isContextLost() || f.result !== "fight")
      throw Error("Incomplete draw @" + i);
  }
  for (let n = 0; n < 12 && queue.length; n++) {
    await raf();
    poll();
  }
  const { geometries, textures } = draw.info.memory;
  return {
    wall,
    frames,
    rows,
    gpuTimes,
    disjoint,
    gpu,
    launch,
    geometries,
    textures,
    canvas: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    hp: f.run.life,
    parries: f.parries,
  };
}
function stats(a: number[]) {
  if (!a.length) return undefined;
  a = a.toSorted((a, b) => a - b);
  const round = (x: number) => +x.toFixed(3);
  return {
    count: a.length,
    mean: round(a.reduce((sum, x) => sum + x, 0) / a.length),
    p50: round(a[Math.ceil(0.5 * a.length) - 1]),
    p95: round(a[Math.ceil(0.95 * a.length) - 1]),
  };
}

const versions = before
  ? { before: await fixture(before), after: await fixture(".") }
  : { after: await fixture(".") };
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const boss of bosses)
    for (const phone of [false, true]) {
      if (args.includes(phone ? "desktop" : "phone")) continue;
      for (const [name, html] of Object.entries(versions)) {
        const id = [boss, phone ? "phone" : "desktop", name].join("-");
        const page = await browser.newPage({
          viewport: phone
            ? { width: 390, height: 844 }
            : { width: 960, height: 540 },
          deviceScaleFactor: 1,
          hasTouch: phone,
        });
        page.on("pageerror", (e: Error) => console.error(e.message));
        await page.addInitScript(() => {
          let seed = 1234;
          Math.random = () =>
            (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
        });
        // In-memory origin enables high-resolution timers, no asset downloads.
        await page.route(
          "http://localhost/**",
          (route: { fulfill(x: unknown): Promise<void> }) =>
            route.fulfill({
              contentType: "text/html",
              body: html,
              headers: {
                "Cross-Origin-Opener-Policy": "same-origin",
                "Cross-Origin-Embedder-Policy": "require-corp",
              },
            }),
        );
        const cdp = await page.context().newCDPSession(page);
        await page.goto("http://localhost/");
        const load = await page.evaluate(() => performance.now());
        const capture: Awaited<ReturnType<typeof profile>> =
          await page.evaluate(profile, {
            boss,
            frames,
            wall: args.includes("wall"),
          });
        await page.screenshot({ path: join(output, id + ".jpg"), quality: 94 });
        await cdp.send("HeapProfiler.collectGarbage");
        const heap = await cdp.send("Runtime.getHeapUsage");
        const { rows, gpuTimes, ...info } = capture;
        const allQueries =
          gpuTimes.world.length === frames &&
          gpuTimes.mirror.length ===
            rows.filter((r) => r.reflectionCalls).length;
        const summary = {
          id,
          chrome: browser.version(),
          load,
          ...info,
          heapMiB: heap.usedSize / 1048576,
          backingMiB: heap.backingStorageSize / 1048576,
          cpu: stats(rows.map((r) => r.cpu)),
          interval: stats(rows.map((r) => r.interval)),
          spacing: stats(rows.map((r) => r.spacing)),
          sim: stats(rows.map((r) => r.sim)),
          pose: stats(rows.map((r) => r.pose)),
          render: stats(rows.map((r) => r.render)),
          calls: stats(rows.map((r) => r.calls)),
          reflections: stats(rows.map((r) => r.reflectionCalls)),
          triangles: stats(rows.map((r) => r.triangles)),
          gpuMirror: stats(gpuTimes.mirror),
          gpuWorld: stats(gpuTimes.world),
          // Count zero mirror cost when the floor reuses a reflection.
          gpuMsPerFrame: allQueries
            ? [...gpuTimes.world, ...gpuTimes.mirror].reduce(
                (sum, t) => sum + t,
                0,
              ) / frames
            : undefined,
          over20: rows.filter((r) => r.interval > 20).length,
          slowest: rows.reduce((slow, r) => (r.cpu > slow.cpu ? r : slow)),
        };
        console.log(JSON.stringify(summary));
        writeFileSync(
          join(output, id + ".json"),
          JSON.stringify({ summary, rows, gpuTimes }),
        );
        await page.close();
      }
    }
} finally {
  await browser.close();
}
