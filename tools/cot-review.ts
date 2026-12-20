/**
 * Compare 60 Hz duels from the repository root with Node 24 and Chrome.
 * Point PLAYWRIGHT at a local playwright-core/index.mjs if not installed.
 *
 *   node tools/cot-review.ts tempest
 *   node tools/cot-review.ts tempest counter
 *   node tools/cot-review.ts warden frames=115,360,570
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
import type { Model } from "../games/chain-of-thought/models.ts";
import type { View } from "../games/chain-of-thought/view.ts";

const args = process.argv.slice(2);
const boss =
  args.find((x) =>
    ["architect", "tempest", "fox", "moth", "warden"].includes(x),
  ) ?? "tempest";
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
    ".wasm": "binary",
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
              '\nimport {Box3, Line3, Ray} from "three"; window.observe = () => ({f,view, Box3, Line3, Ray})',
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
    observe(): { f: Fight; view: View } & Pick<
      typeof import("three"),
      "Box3" | "Line3" | "Ray"
    >;
    stepDuel(): void;
    runDuel: ReturnType<typeof startDuel>;
  }
}
function clock() {
  let seed = 1234,
    id = 0,
    now = 0;
  // The game also reads performance.now() when entering a duel. Using
  // wall time for that one frame changes the outcome of later parries.
  performance.now = () => now;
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
    now += 1000 / 60;
    for (const cb of calls) cb(now);
  };
}

function startDuel({
  boss,
  delay,
  counter,
}: {
  boss: string;
  delay: number;
  counter: boolean;
}) {
  document.getElementById("duel")!.click();
  document.getElementById(boss)!.click();
  const { f, view: v, Box3, Line3, Ray } = window.observe();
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
  v.emit = (e, binding) => {
    if (!binding || (e.kind !== "clash" && e.kind !== "parry"))
      effects.push(e.kind);
    emit(e, binding);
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
        const charge =
          (f.throne && f.combo === 2) || (counter && f.storm?.exposed);
        release = frame + (charge ? 24 : 5) + 14 * (marks - 1);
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
  // Use the rendered joints, including procedural offsets and hitstop poses.
  // Shoulder and wrist steps exclude the entire actor's translation and yaw.
  const orientation = (node: Object3D) =>
    node.getWorldQuaternion(node.quaternion.clone());
  const ground = (node: Object3D) => new Box3().setFromObject(node, true).min.y;
  const snapshot = (rig: Model) => ({
    root: orientation(rig.root.parent!),
    body: orientation(rig.body),
    origin: position(rig.root),
    wrists: rig.arms.map((a) => rig.root.worldToLocal(position(a.hand))),
    shoulders: rig.arms.map((a) => rig.root.worldToLocal(position(a.arm))),
    feet: rig.legs.map(({ foot }) => ({
      sole: foot.localToWorld(floor.clone().set(0, -0.118, 0.064)),
      height: ground(foot),
    })),
  });
  const previous = new WeakMap<Model, ReturnType<typeof snapshot>>();
  const fixed = (n: number) => +n.toFixed(4);
  const degrees = 180 / Math.PI;
  function motion(rig: Model) {
    const prev = previous.get(rig),
      now = snapshot(rig);
    previous.set(rig, now);
    if (!prev) return;
    const limb = (key: "wrists" | "shoulders") =>
      fixed(Math.max(...now[key].map((p, i) => p.distanceTo(prev[key][i]))));
    // Conservative support slip proxy. Ignore fast travel, airborne feet
    // and the stepping foot if the other boot stays planted.
    const slips = now.feet.flatMap(({ sole, height }, i) => {
      const old = prev.feet[i];
      return Math.max(height, old.height) < 0.025
        ? [Math.hypot(sole.x - old.sole.x, sole.z - old.sole.z)]
        : [];
    });
    return {
      turn: fixed(now.root.angleTo(prev.root) * degrees),
      spine: fixed(now.body.angleTo(prev.body) * degrees),
      shoulder: limb("shoulders"),
      wrist: limb("wrists"),
      floor: fixed(Math.min(...now.feet.map((a) => a.height))),
      slip:
        slips.length && now.origin.distanceTo(prev.origin) < 0.06
          ? fixed(Math.min(...slips))
          : undefined,
    };
  }

  // Distance between finite straight blade centerlines. Clamp the ray
  // at the tip so crossing the extension never counts as a successful bind.
  function contact(hero: Model, rival: Model) {
    const hilt = position(hero.hilt),
      tip = position(hero.tip);
    const edge = new Ray(hilt, tip.clone().sub(hilt).normalize());
    const closest = hilt.clone();
    function gap(a: Vector3, b: Vector3) {
      const sq = edge.distanceSqToSegment(a, b, closest);
      return closest.distanceToSquared(hilt) <= tip.distanceToSquared(hilt)
        ? Math.sqrt(sq)
        : new Line3(a, b)
            .closestPointToPoint(tip, true, closest)
            .distanceTo(tip);
    }
    return {
      bind: f.clash
        ? fixed(
            Math.min(
              ...rival.arms.map(({ hand }) =>
                gap(
                  hand.localToWorld(rival.hilt.position.clone()),
                  hand.localToWorld(rival.tip.position.clone()),
                ),
              ),
            ),
          )
        : undefined,
      // A skeleton clearance for inspecting near misses, not mesh collision.
      clearance: fixed(
        Math.min(
          gap(position(rival.hips), position(rival.head)),
          ...rival.legs.flatMap(({ thigh, knee, foot }) => [
            gap(position(thigh), position(knee)),
            gap(position(knee), position(foot)),
          ]),
        ),
      ),
    };
  }
  let muzzle: Vector3 | undefined,
    hp: number | undefined,
    lastCut = 0;
  function sample() {
    const target = f.storm?.head || f.boss || f.rival;
    const actor = target && v.actors.get(target.id);
    const dragon = v.dragon as unknown as
      | {
          skull: Object3D;
          jaw: Object3D;
          muzzle: Vector3;
          limbs: { wrist: Object3D }[];
        }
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
    const strike =
      f.lastCut !== lastCut && hp !== undefined && target && target.hp < hp;
    hp = target?.hp;
    lastCut = f.lastCut;
    const bite =
      dragon && target?.hp
        ? {
            travel: muzzle && fixed(dragon.muzzle.distanceTo(muzzle)),
            floor: fixed(
              Math.min(
                ground(dragon.jaw),
                ...dragon.limbs.map((l) => ground(l.wrist)),
              ),
            ),
          }
        : undefined;
    muzzle = dragon?.muzzle.clone();
    return {
      frame,
      player: motion(hero),
      rival: actor && motion(actor.rig),
      bite,
      strike: !!strike,
      ...(actor && contact(hero, actor.rig)),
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
            : f.throne?.move,
      progress:
        f.storm?.bite?.progress ?? f.judgement?.progress ?? f.throne?.progress,
      reversals: f.reversals,
      secondPhase: f.secondPhase,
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
  // Thresholds select frames for visual inspection, not pass/fail criteria.
  // Distances are world units, angles are degrees per 60 Hz sample.
  function inspect(
    name: string,
    read: (r: Frame) => number | undefined,
    limit: number,
  ) {
    const samples = frames
      .flatMap((r) => {
        const value = read(r);
        return value === undefined ? [] : [{ frame: r.frame, value }];
      })
      .sort((a, b) => b.value - a.value);
    if (!samples.length) return;
    const worst = samples[0];
    console.log(
      name,
      "p95",
      samples[Math.floor(samples.length * 0.05)].value,
      "worst",
      worst.value,
      "@",
      worst.frame,
      "over",
      limit,
      samples.filter((s) => s.value > limit).length + "/" + samples.length,
    );
  }
  const penetration = (height?: number) =>
    height === undefined ? undefined : Math.max(0, -height);
  for (const actor of ["player", "rival"] as const) {
    for (const [key, limit] of [
      ["turn", 45],
      ["spine", 45],
      ["wrist", 0.5],
      ["shoulder", 0.25],
      ["slip", 0.04],
    ] as const)
      inspect(actor + " " + key, (r) => r[actor]?.[key], limit);
    inspect(
      actor + " boot penetration",
      (r) => penetration(r[actor]?.floor),
      0.03,
    );
  }
  inspect("muzzle travel", (r) => r.bite?.travel, 0.5);
  inspect("jaw or paw penetration", (r) => penetration(r.bite?.floor), 0.03);
  // A bind ramps in and out. Score its closest frame, not the start pose.
  inspect(
    "blade bind gap",
    (r) => {
      if (r.bind === undefined || frames[r.frame - 2]?.bind !== undefined)
        return;
      let gap = r.bind;
      for (let i = r.frame; frames[i]?.bind !== undefined; i++)
        gap = Math.min(gap, frames[i].bind!);
      return gap;
    },
    0.07,
  );
  inspect(
    "hit to body axis",
    (r) => {
      if (!r.strike || r.clearance === undefined) return;
      return Math.min(
        ...frames
          .slice(Math.max(0, r.frame - 4), r.frame + 3)
          .map((o) => o.clearance ?? Infinity),
      );
    },
    0.5,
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
    counter: args.includes("counter"),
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
