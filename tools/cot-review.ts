/**
 * Compare 60 Hz duels from the repository root with Node 24 and Chrome.
 * Point PLAYWRIGHT at a local playwright-core/index.mjs if not installed.
 *
 *   node tools/cot-review.ts tempest
 *   node tools/cot-review.ts architect phone slow frames=400,410,420
 *
 * A fresh temp folder holds the trace and any requested screenshots.
 * Frames without screenshots skip GPU work, so use this only for choreography.
 */
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Object3D, Vector3 } from "three";
import type { Fight } from "../games/chain-of-thought/combat.ts";
import type { View } from "../games/chain-of-thought/view.ts";

const args = process.argv.slice(2);
const boss =
  args.find((x) => ["architect", "tempest", "fox"].includes(x)) ?? "tempest";
const viewport = args.includes("phone")
  ? { width: 390, height: 844 }
  : { width: 960, height: 540 };
const snaps =
  args
    .find((x) => x.startsWith("frames="))
    ?.slice(7)
    .split(",")
    .map(Number) ?? [];
if (snaps.some((i) => !Number.isInteger(i) || i < 1 || i > 2400))
  throw Error("Choose frame numbers from 1 to 2400");
const output = mkdtempSync(join(tmpdir(), "cot-" + boss + "-"));
const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright-core");

// Append one accessor in a private bundle so no test API ships to players.
const dir = "games/chain-of-thought/";
const bundle = await build({
  entryPoints: [dir + "main.ts", dir + "styles.css"],
  bundle: true,
  write: false,
  outdir: "dist",
  target: "es2020",
  loader: {
    ".woff2": "dataurl",
    ".svg": "dataurl",
    ".png": "dataurl",
    ".webp": "dataurl",
    ".jpg": "dataurl",
    ".mp3": "base64",
  },
  plugins: [
    {
      name: "observe-duel",
      setup(plugin) {
        plugin.onLoad(
          { filter: /chain-of-thought[/\\]main\.ts$/ },
          ({ path }) => ({
            loader: "ts",
            contents:
              readFileSync(path, "utf8") +
              "\nwindow.observe = () => ({f,view})",
          }),
        );
      },
    },
  ],
});
const asset = (ext: string) =>
  bundle.outputFiles.find((x) => x.path.endsWith(ext))!.text;
const html = readFileSync(dir + "index.html", "utf8")
  .replace("<!--style-->", () => "<style>" + asset(".css") + "</style>")
  .replace("<!--script-->", () => "<script>" + asset(".js") + "</script>");
const entry = join(output, "index.html");
writeFileSync(entry, html);

declare global {
  interface Window {
    observe(): { f: Fight; view: View };
    stepDuel(): void;
    runDuel: ReturnType<typeof startDuel>;
  }
}
function clock() {
  let seed = 1234,
    id = 0,
    now = 0;
  Math.random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const queued = new Map<number, FrameRequestCallback>();
  window.requestAnimationFrame = (cb) => {
    queued.set(++id, cb);
    return id;
  };
  window.cancelAnimationFrame = (i) => {
    queued.delete(i);
  };
  window.stepDuel = () => {
    const calls = [...queued.values()];
    queued.clear();
    if (!now) now = performance.now();
    now += 1000 / 60;
    for (const cb of calls) cb(now);
  };
}

function startDuel({ boss, delay }: { boss: string; delay: number }) {
  document.getElementById("duel")!.click();
  document.getElementById(boss)!.click();
  const { f, view: v } = window.observe();
  v.opening = 1;
  document.getElementById("hud")!.hidden = false;
  document.getElementById("pause")!.hidden = false;
  const draw = v.renderer.render.bind(v.renderer),
    emit = v.emit.bind(v);
  const skip: typeof draw = (scene, camera) => {
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
  };
  let effects: string[] = [];
  v.emit = (e) => {
    effects.push(e.kind);
    emit(e);
  };

  // Dispatch real controls. React to gold and red after 183 ms or 300 ms.
  let frame = 0,
    release = 0,
    ready = 8,
    gold = 0,
    red = 0;
  const key = (code: string, down = true) =>
    window.dispatchEvent(
      new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true }),
    );
  const tap = (code: string) => {
    key(code);
    key(code, false);
  };
  function play() {
    red = f.danger ? red + 1 : 0;
    gold = f.canParry ? gold + 1 : 0;
    if (gold === delay) tap("KeyF");
    if (
      red === delay ||
      f.echoes.some((e) => f.canReverse(e) && e.delay - e.time <= 0.125)
    ) {
      const x = f.hero.x < 0 ? "ArrowRight" : "ArrowLeft",
        z = f.hero.z < 0 ? "ArrowDown" : "ArrowUp";
      key(x);
      key(z);
      tap("ShiftLeft");
      key(x, false);
      key(z, false);
    }
    if (
      frame >= ready &&
      !release &&
      !f.dash &&
      !f.buffered &&
      (!f.rival || f.rival.stun) &&
      !f.warning
    ) {
      if (f.run.charge >= f.cost && (!f.storm || f.storm.charge > 0))
        tap("KeyE");
      else if (f.units.length) {
        const marks = f.storm
          ? f.storm.exposed
            ? 1
            : 2
          : f.rival
            ? 1
            : Math.min(f.units.length, f.capacity);
        key("Space");
        release = frame + 5 + 14 * (marks - 1);
      }
      ready = frame + 12;
    }
    if (release && (frame >= release || !f.focus)) {
      key("Space", false);
      release = 0;
    }
  }
  const position = (bone: Object3D) => bone.getWorldPosition(v.aim.clone());
  const project = (p: Vector3) => {
    const { x, z } = v.screen(p, p.y);
    return [x, z].map(Math.round);
  };
  const floor = v.aim.clone().set(0, 0, 0);
  function sample() {
    const target = f.storm?.head || f.boss || f.rival;
    const actor = target && v.actors.get(target.id);
    const dragon = v.dragon as unknown as
      | { skull: Object3D; jaw: Object3D }
      | undefined;
    const head = dragon?.skull ?? actor?.rig.head;
    const hero = v.hero.rig;
    const center = position(hero.hips);
    // Closest approach to the torso along any of the six sword edges.
    const reaches =
      actor?.rig.kind === "god"
        ? actor.rig.arms.map(({ hand }) => {
            const a = position(hand),
              edge = hand.localToWorld(actor.rig.tip.position.clone()).sub(a);
            const t = Math.max(
              0,
              Math.min(1, center.clone().sub(a).dot(edge) / edge.lengthSq()),
            );
            return a.addScaledVector(edge, t).distanceTo(center);
          })
        : [];
    return {
      frame,
      life: f.run.life,
      hp: target?.hp,
      result: f.result,
      red: f.danger,
      gold: f.canParry,
      move: f.storm?.bite
        ? "bite"
        : f.judgement?.red
          ? "sweep"
          : f.judgement
            ? "thrust"
            : undefined,
      progress: f.storm?.bite?.progress ?? f.judgement?.progress,
      anchor: project(floor),
      hero: project(position(hero.head)),
      boss: head && project(position(head)),
      yaw: (dragon?.skull ?? actor?.group)?.rotation.y,
      blade: project(position(hero.tip)),
      swordGap: reaches.length ? +Math.min(...reaches).toFixed(2) : undefined,
      effects,
    };
  }
  const run = ({ until, render }: { until: number; render: boolean }) => {
    const frames: ReturnType<typeof sample>[] = [];
    while (frame < until && f.result === "fight") {
      frame++;
      v.renderer.render = render && frame === until ? draw : skip;
      effects = [];
      play();
      window.stepDuel();
      frames.push(sample());
    }
    return frames;
  };
  window.runDuel = run;
  return run;
}

type Frame = ReturnType<Window["runDuel"]>[number];
function report(frames: Frame[]) {
  const dist = (a: number[], b: number[]) =>
    Math.hypot(a[0] - b[0], a[1] - b[1]);
  const actors = frames.filter((r) => r.boss);
  const peak = (metric: (a: Frame, b: Frame) => number) => {
    const [max, frame] = actors
      .slice(1)
      .map((r, i) => [metric(r, actors[i]), r.frame])
      .sort((a, b) => b[0] - a[0])[0];
    return Math.round(max) + " @ " + frame;
  };
  const close = actors.filter(
    (r) => dist(r.hero, r.boss!) < viewport.height * 0.1,
  );
  const top = actors.filter((r) => r.boss![1] < viewport.height * 0.12);
  const clipped = frames.filter(
    ({ hero: [x, y] }) =>
      x < 0 || x >= viewport.width || y < 0 || y >= viewport.height,
  );
  console.log(
    "Hero offscreen",
    clipped.length,
    "frames",
    clipped.slice(0, 8).map((r) => r.frame),
  );
  console.log(
    output,
    frames.length,
    "frames",
    frames.at(-1)?.result,
    frames.at(-1)?.life,
    "HP",
  );
  console.log(
    "Heads within 10% of screen height",
    close.length,
    "frames. Boss in top 12%",
    top.length,
    "frames.",
  );
  console.log(
    "Max px/frame (camera anchor)",
    peak((a, b) => dist(a.anchor, b.anchor)),
    "(head)",
    peak((a, b) => dist(a.boss!, b.boss!)),
    "Max yaw in degrees",
    peak((a, b) => {
      const d = a.yaw! - b.yaw!;
      return (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180) / Math.PI;
    }),
  );
  for (const [i, r] of frames.entries()) {
    const previous = frames[i - 1];
    if (
      r.move !== previous?.move ||
      r.red !== !!previous?.red ||
      r.gold !== !!previous?.gold ||
      r.effects.some((e) =>
        [
          "parry",
          "hurt",
          "slam",
          "impact",
          "shatter",
          "roar",
          "dodge",
        ].includes(e),
      )
    )
      console.log(
        r.frame,
        r.move ?? "-",
        r.red ? "red" : r.gold ? "gold" : "-",
        r.effects.join(","),
        r.move ? (r.swordGap ?? "") : "",
      );
  }
}

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
try {
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (e: Error) => {
    throw e;
  });
  await page.addInitScript(clock);
  await page.goto(pathToFileURL(entry).href);
  await page.evaluate(startDuel, {
    boss,
    delay: args.includes("slow") ? 18 : 11,
  });
  const frames: Frame[] = [];
  for (const until of new Set([...snaps.sort((a, b) => a - b), 2400])) {
    const render = snaps.includes(until);
    frames.push(
      ...(await page.evaluate(
        (data: Parameters<Window["runDuel"]>[0]) => window.runDuel(data),
        { until, render },
      )),
    );
    if (render && frames.length === until)
      await page.screenshot({
        path: join(output, until + ".jpg"),
        type: "jpeg",
        quality: 93,
      });
    if (frames.at(-1)?.result !== "fight") break;
  }
  writeFileSync(join(output, "trace.json"), JSON.stringify(frames));
  report(frames);
} finally {
  await browser.close();
}
