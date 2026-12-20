/**
 * Run from the arcade root against a trusted pre-migration checkout.
 * Node 24, no browser required. An optional second argument limits seeds.
 * Add "full" after the seed count for two ten-trial versions. Without it the
 * original five-trial matrix can still compare against an Act I checkout.
 */
import * as live from "../games/chain-of-thought/combat.ts";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

if (!process.argv[2]) throw Error("Specify the path to an earlier checkout");
const old: typeof live = await import(
  pathToFileURL(resolve(process.argv[2], "games/chain-of-thought/combat.ts"))
    .href
);
const count = Number(process.argv[3] ?? 128);
const full = process.argv[4] === "full";
if (full && old.chapters.length !== live.chapters.length)
  throw Error(
    "Full comparison requires two releases with the same campaign length",
  );
if (!Number.isInteger(count) || count < 1)
  throw Error("Use a positive seed count");
const idle = { x: 0, z: 0 };
function run(c: number, type: string, stage: number) {
  const init = {
    ...live.start(c % 3 === 1, type === "endless", c * 12345678 + 1),
    stage,
    duel: type === "duel",
    memory: type === "memory",
    charge: c % 8,
  };
  const bounds = c % 2 ? { x: 3.9, z: 7.4 } : { x: 9, z: 5.48 };
  const a = new old.Fight(init, bounds),
    b = new live.Fight(init, bounds);
  let seed = init.seed,
    gold = 0,
    red = 0;
  const rnd = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  let move = idle,
    next = 20,
    release = 0;
  for (let i = 0; i < 3200; i++) {
    if (i % 49 === 0)
      move = rnd() < 0.25 ? idle : { x: rnd() - 0.5, z: rnd() - 0.5 };
    if (i > next) {
      next = i + Math.floor(12 + rnd() * 55);
      let k = rnd();
      if (k < 0.2) {
        a.quick();
        b.quick();
      } else if (k < 0.29) {
        a.burst();
        b.burst();
      } else if (k < 0.44) {
        const p = { x: rnd() * 16 - 8, z: rnd() * 10 - 5 };
        a.evade(p);
        b.evade(p);
      } else if (!release) {
        release = i + Math.floor(2 + rnd() * 32);
        a.begin();
        b.begin();
        for (let j = 0, n = 1 + rnd() * 4; j < n; j++) {
          a.auto(move);
          b.auto(move);
        }
      }
    }
    if (release && i === release) {
      a.release();
      b.release();
      release = 0;
    }
    gold = a.canParry ? gold + 1 : 0;
    red = a.danger ? red + 1 : 0;
    if (gold === 1 + (c % 22)) {
      a.parry();
      b.parry();
    }
    if (red === 5 + (c % 32)) {
      const p = { x: a.hero.x + (a.hero.x > 0 ? -4 : 4), z: a.hero.z };
      a.evade(p);
      b.evade(p);
    }
    if (i === 1233 && c % 3 === 0) {
      a.resize({ x: bounds.z, z: bounds.x });
      b.resize({ x: bounds.z, z: bounds.x });
    }
    a.tick(1 / 120, move);
    b.tick(1 / 120, move);
    const delta = (p: typeof idle, q: typeof idle) =>
      Math.abs(p.x - q.x) + Math.abs(p.z - q.z);
    if (
      a.run.score !== b.run.score ||
      a.run.life !== b.run.life ||
      a.result !== b.result ||
      a.canParry !== b.canParry ||
      a.units.length !== b.units.length ||
      a.bolts.length !== b.bolts.length ||
      a.events.length !== b.events.length ||
      a.events.some((e, j) => e.kind !== b.events[j].kind) ||
      a.run.charge !== b.run.charge ||
      a.combo !== b.combo ||
      a.chain !== b.chain ||
      a.parries !== b.parries ||
      a.bolts.some((v, j) => delta(v, b.bolts[j]) > 1e-6) ||
      delta(a.hero, b.hero) > 1e-6 ||
      a.units.some(
        (u, j) =>
          u.hp !== b.units[j].hp ||
          delta(u, b.units[j]) > 1e-6 ||
          Math.abs(u.wind - b.units[j].wind) > 1e-6,
      )
    ) {
      if (a.run.score !== b.run.score)
        console.log(
          a.events.map((e) => e.kind),
          b.events.map((e) => e.kind),
          a.units.map((u) => [u.id, u.kind, u.hp]),
          b.units.map((u) => [u.id, u.kind, u.hp]),
          a.chain,
          b.chain,
          a.strikes,
          b.strikes,
        );
      return [
        i,
        a.run.score,
        b.run.score,
        a.run.life,
        b.run.life,
        delta(a.hero, b.hero),
        a.units.flatMap((u, j) =>
          delta(u, b.units[j] ?? idle) > 1e-6
            ? [[u.kind, u.id, delta(u, b.units[j] ?? idle)]]
            : [],
        ),
      ];
    }
    a.events.length = b.events.length = 0;
    if (a.result !== "fight") return;
  }
}
let fail = 0,
  tests = 0;
for (const type of ["memory", "duel", "campaign", "endless"]) {
  const stages =
    type === "memory"
      ? [0]
      : type === "duel"
        ? full
          ? [0, 1, 4, 6, 9]
          : [0, 1, 4]
        : full && type === "campaign"
          ? live.chapters.map((_, i) => i)
          : [0, 1, 2, 3, 4];
  for (const stage of stages)
    for (let n = 0; n < count; n++) {
      let err = run(n, type, stage);
      tests++;
      if (err) {
        if (fail < 20) console.log(type, stage, n, err);
        fail++;
      }
    }
}
console.log({ tests, fail });
if (fail) process.exitCode = 1;
