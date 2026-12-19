import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, dist, pos, start, type Point } from "./combat.ts";
import { FightClock, interval } from "./clock.ts";

const still = { x: 0, z: 0 };
const wide = { x: 9, z: 5.48 },
  tall = { x: 3.9, z: 7.4 };
function tick(f: Fight, n: number, dir: Point = still) {
  for (let i = 0; i < n; i++) f.tick(interval, dir);
}
function wait(f: Fight, predicate: () => boolean) {
  for (let i = 0; i < 480 && !predicate(); i++) tick(f, 1);
  assert.ok(predicate(), "expected combat state");
}
function opening(stage = 0, bounds = wide, assist = false) {
  const f = new Fight({ ...start(assist, false, 4223), stage, duel: true }, bounds);
  wait(f, () => f.canParry);
  f.parry();
  assert.ok(f.crossTarget);
  return f;
}
function draw(f: Fight, n: number, dir: Point = still) {
  f.begin();
  f.mark(f.crossTarget!.id);
  tick(f, n, dir);
}

test("a tap, a well-timed hold and an overdraw have distinct consequences", () => {
  for (const frames of [10, 38, 39, 64, 65]) {
    const f = opening();
    assert.ok(f.hitstop > 0);
    draw(f, frames);
    const charged = frames >= 39 && frames <= 64;
    assert.equal(f.drawReady, charged);
    f.release();
    assert.equal(f.crosscut, charged);
    if (frames > 64) {
      assert.ok(!f.focus && !f.buffered && f.fox!.retreat);
      assert.ok(f.lock > 0);
    }
    tick(f, 32);
    assert.equal(f.crosscuts, Number(charged));
    assert.equal(f.rival!.hp, charged ? 16 : frames > 64 ? 20 : 19);
    assert.equal(
      f.events.filter((e) => e.kind === "finisher" && e.size === 3).length,
      Number(charged),
    );
  }
  const story = opening(0, wide, true);
  draw(story, 81);
  assert.ok(story.drawReady);
});

test("a charged turn carries two preparations into one committed hit", () => {
  for (let lights = 0; lights <= 2; lights++) {
    const f = opening();
    for (let i = 0; i < lights; i++) {
      f.quick();
      wait(f, () => !f.dash && !f.buffered);
    }
    draw(f, 48);
    f.release();
    tick(f, 29);
    assert.equal(f.rival!.hp, 20 - lights);
    tick(f, 1);
    assert.equal(f.rival!.hp, 16 - 2 * lights);
    assert.equal(f.combo, 3);
    assert.ok(!f.crossTarget);
  }
});

test("a stroke accepts one held follow-up and pausing cannot corrupt the active cut", () => {
  for (const key of ["held", "tap", "cancel"]) {
    const f = opening();
    f.quick();
    tick(f, 16);
    assert.ok(f.holdNext());
    assert.ok(!f.holdNext() && !f.quick());
    if (key === "cancel") f.cancelInput();
    if (key === "tap") f.release();
    tick(f, 48);
    if (key === "held") {
      assert.ok(f.drawReady);
      f.release();
      assert.ok(f.crosscut);
    }
    tick(f, 45);
    assert.ok(!f.holdingNext && !f.dash && !f.focus);
    assert.equal(f.rival!.hp, key === "held" ? 14 : key === "tap" ? 18 : 19);
  }
});

test("a blind-side attack takes the initiative on both roofs before a single parry", () => {
  for (const bounds of [wide, tall]) {
    const f = new Fight({ ...start(), duel: true }, bounds);
    const u = f.rival!;
    wait(f, () => u.wind > 0);
    assert.ok(!f.canFlank);
    assert.ok(f.evade({ x: u.x + 2 * Math.sin(u.face + 2), z: u.z + 2 * Math.cos(u.face + 2) }));
    wait(f, () => f.ready);
    assert.ok(f.canFlank);
    f.quick();
    wait(f, () => !f.dash);
    assert.equal(f.parries, 0);
    assert.equal(u.hp, 19);
    assert.ok(!u.wind && u.stun > 0 && u.stun < 1.2);
    assert.equal(f.crossTarget, u);
  }
});

test("swiping and steering choose the same landing, opposite flanks exchange sides", () => {
  const exits: Point[] = [];
  for (const z of [-1, 1]) {
    for (const touch of [false, true]) {
      const f = opening(),
        u = f.rival!;
      draw(f, 48, touch ? still : { x: 0, z });
      const target = touch ? { x: u.x, z: u.z + z * 2 } : undefined;
      const preview = f.crossExit(target)!;
      f.release(target);
      while (f.dash) {
        const from = pos(f.hero);
        tick(f, 1);
        assert.ok(dist(f.hero, u) > 1.9);
        assert.ok(dist(f.hero, from) < 0.32);
      }
      assert.deepEqual(pos(f.hero), preview);
      if (touch) assert.deepEqual(preview, exits.at(-1));
      else exits.push(preview);
    }
  }
  assert.ok(dist(exits[0], exits[1]) > 3);
});

test("Crosscut preserves shield gates and grants a chosen-side Stormcoil vault", () => {
  const f = opening(1, tall);
  draw(f, 48, { x: -1, z: 0 });
  const exit = f.crossExit();
  f.release();
  wait(f, () => !!f.dash?.vault);
  assert.equal(f.storm!.head.hp, 27);
  assert.ok(f.dash!.to.x < 0);
  wait(f, () => !f.dash);
  assert.ok(dist(f.hero, exit!) < 1e-8);
  const g = opening(4);
  const boss = g.boss!;
  boss.hp = 15;
  draw(g, 48);
  g.release();
  tick(g, 30);
  assert.ok(g.shielded && g.secondPhase && !g.crossTarget);
  assert.equal(boss.hp, 14);
});

test("precision timing and the blade path stay identical at 30, 60, 120 and 144Hz", () => {
  const sample = (fps: number) => {
    const f = opening(),
      clock = new FightClock();
    f.begin();
    f.auto(still);
    for (let i = 0; i < fps / 2; i++) clock.advance(f, 1 / fps, still);
    f.release();
    for (let i = 0; i < fps / 2; i++) clock.advance(f, 1 / fps, still);
    assert.equal(f.crosscuts, 1);
    return [pos(f.hero), f.rival!.hp, f.run.score, f.events.map((e) => e.kind)];
  };
  for (const rate of [60, 120, 144]) assert.deepEqual(sample(rate), sample(30));
});
