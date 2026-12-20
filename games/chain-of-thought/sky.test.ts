import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, dist, pos, start } from "./combat.ts";
import { FightClock, interval } from "./clock.ts";
import { duelHint } from "./rhythm.ts";

const still = { x: 0, z: 0 };
const wide = { x: 9, z: 5.48 };
const tall = { x: 3.9, z: 7.4 };

function wait(f: Fight, done: () => boolean) {
  for (let n = 0; n < 540 && !done(); n++) f.tick(interval, still);
  assert.ok(done(), "expected combat state");
}
function exchange(stage = 0, bounds = wide, assist = false) {
  const f = new Fight({ ...start(assist, false, 4223), stage, duel: true }, bounds);
  wait(f, () => {
    if (f.canParry) f.parry();
    return !!f.crossTarget;
  });
  const u = f.crossTarget!;
  for (let i = 0; i < 2; i++) {
    assert.ok(!f.canRise);
    assert.ok(f.quick(u.id));
    wait(f, () => !f.dash && !f.buffered);
  }
  return f;
}
function launch(f: Fight) {
  assert.ok(f.rise());
  assert.ok(!f.rise());
  assert.ok(f.dash?.sky);
  return f.dash.sky;
}

test("the launch hint counts a queued second tap and waits for Rise on touch", () => {
  const f = new Fight({ ...start(false, false, 4224), stage: 6, duel: true }, tall);
  wait(f, () => {
    if (f.canParry) f.parry();
    return !!f.crossTarget;
  });
  assert.match(duelHint(f, true)!, /twice.*Rise/);
  assert.ok(f.quick());
  assert.match(duelHint(f, false)!, /once more.*Shift/);
  assert.ok(f.quick());
  wait(f, () => {
    if (f.canRise) return true;
    assert.match(duelHint(f, true)!, /Wait for Rise/);
    assert.match(duelHint(f, false)!, /Shift after/);
    return false;
  });
  assert.match(duelHint(f, true)!, /^Rise to launch/);
});

test("a parry and two quick cuts can branch into Meteor on both roofs", () => {
  for (const stage of [0, 6, 9])
    for (const bounds of [wide, tall]) {
      const f = exchange(stage, bounds),
        target = f.rival!;
      const links = f.run.charge;
      assert.match(duelHint(f, false)!, /Shift/);
      assert.match(duelHint(f, true)!, /Rise/);
      const sky = launch(f);
      assert.equal(f.run.charge, links - 1);
      assert.ok(sky.press() && !sky.press());
      wait(f, () => sky.ready);
      assert.ok(sky.sliced && sky.height > 0.95);
      assert.equal(sky.enemyHeight > 0.8, stage !== 9);
      assert.match(duelHint(f, true)!, /Lift/);
      assert.match(duelHint(f, false)!, /Release/);
      f.release();
      wait(f, () => !f.dash);
      assert.equal(target.hp, target.max - 10);
      assert.equal(f.meteors, 1);
      assert.equal(f.run.charge, links);
      assert.equal(f.chain, 5);
      assert.equal(f.combo, 3);
      assert.ok(!f.crossTarget);
      assert.equal(f.events.filter((e) => e.kind === "finisher" && e.size === 5).length, 1);
      assert.ok(Math.abs(f.hero.x) <= bounds.x && Math.abs(f.hero.z) <= bounds.z);
    }
});
test("early, on-time and missed dives reward distinct inputs", () => {
  for (const move of ["mash", "tap", "dive", "late", "cancel"]) {
    const f = exchange();
    const sky = launch(f);
    if (move === "mash") {
      assert.ok(f.quick());
      assert.ok(f.quick());
      assert.ok(!f.quick());
    } else if (move === "tap") {
      assert.ok(f.quick());
      wait(f, () => sky.ready);
      assert.ok(f.quick());
    } else if (move === "dive") {
      wait(f, () => sky.ready);
      assert.ok(f.quick());
    } else if (move === "cancel") {
      sky.press();
      f.cancelInput();
      assert.ok(!sky.held);
    }
    wait(f, () => !f.dash);
    const hp =
      move === "tap"
        ? 10
        : move === "late"
          ? 17
          : move === "cancel"
            ? 16
            : move === "dive"
              ? 15
              : 14;
    assert.equal(f.rival!.hp, hp, move);
    assert.equal(f.meteors, Number(move === "tap"));
    const missed = move === "late" || move === "cancel";
    assert.equal(f.run.charge, missed ? 0 : 1);
    assert.equal(f.lock > 0.3, missed);
  }
});
test("a reversal, armor, missing charge and the Architect's shield gate take priority", () => {
  const f = exchange();
  const u = f.rival!;
  f.run.charge = 0;
  assert.ok(!f.rise());
  f.run.mods = [10, 17];
  f.echoes.push({ path: [pos(f.hero), pos(u)], time: 0.84, delay: 1, fired: false });
  assert.ok(!f.rise());
  f.echoes = [];
  u.stun = 0;
  assert.ok(!f.rise());
  u.stun = 0.7;
  const sky = launch(f);
  sky.press();
  wait(f, () => sky.ready);
  f.release();
  wait(f, () => !f.dash);
  assert.equal(u.hp, 8);
  assert.equal(f.run.charge, 1);
  const g = exchange(4);
  const boss = g.boss!;
  // Isolate the shield gate from the sentry volley during the dive.
  g.units = [boss];
  const half = Math.ceil(boss.max / 2);
  boss.hp = half + 2;
  assert.ok(!g.rise());
  boss.hp = half + 3;
  const vault = launch(g);
  vault.press();
  wait(g, () => vault.ready);
  assert.equal(vault.enemyHeight, 0);
  g.release();
  wait(g, () => !g.dash);
  assert.ok(g.secondPhase && g.shielded && boss.hp === half);
});
test("breaking contact interrupts the hit, and an air step creates distance", () => {
  for (const reason of ["hit", "step", "armor"]) {
    const f = exchange();
    const sky = launch(f);
    sky.press();
    wait(f, () => sky.ready);
    const separation = dist(f.hero, f.rival!);
    if (reason === "hit") {
      f.hero.inv = 0;
      f.hurt(true);
    } else if (reason === "step") {
      assert.ok(sky.flee());
      f.tick(interval, still);
      f.hurt(true);
      assert.equal(f.damageTaken, 0);
    } else f.rival!.stun = 0;
    f.release();
    wait(f, () => !f.dash);
    if (reason === "step") assert.ok(dist(f.hero, f.rival!) > separation + 1);
    assert.equal(f.rival!.hp, 16);
    assert.equal(f.meteors, 0);
    assert.equal(f.run.charge, 0);
    assert.equal(f.combo, 0);
    assert.equal(sky.height, 0);
  }
});
test("the air route and hit timing survive 30, 60, 120 and 144 Hz", () => {
  const play = (fps: number) => {
    const f = exchange(),
      clock = new FightClock();
    const sky = launch(f);
    sky.press();
    for (let i = 0; i < (fps * 5) / 6; i++) clock.advance(f, 1 / fps, still);
    assert.ok(sky.ready);
    f.release();
    for (let i = 0; i < fps / 2; i++) clock.advance(f, 1 / fps, still);
    assert.equal(f.meteors, 1);
    return [pos(f.hero), f.run.score, f.rival!.hp, f.events.map((e) => e.kind)];
  };
  for (const fps of [60, 120, 144]) assert.deepEqual(play(fps), play(30));
});
test("preparing the next key during cut two waits for first contact and respects cancellation", () => {
  for (const phase of ["recovery", "swing", "cancel", "guard"]) {
    const f = new Fight({ ...start(false, false, 4223), duel: true }, wide);
    wait(f, () => f.canParry);
    f.parry();
    assert.ok(!f.bufferRise());
    f.quick();
    assert.ok(!f.bufferRise());
    wait(f, () => !f.dash);
    f.quick();
    if (phase !== "recovery") wait(f, () => !!f.dash);
    else {
      f.echoes.push({ path: [pos(f.hero), pos(f.rival!)], time: 0.84, delay: 1, fired: false });
      assert.ok(!f.bufferRise());
      f.echoes = [];
    }
    assert.ok(f.bufferRise());
    assert.ok(f.airInput!.press());
    assert.equal(f.run.charge, 1);
    if (phase === "cancel") f.cancelInput();
    if (phase === "guard") f.rival!.stun = 0;
    wait(f, () => (!f.dash && !f.buffered) || !!f.dash?.sky);
    if (phase === "cancel" || phase === "guard") {
      assert.ok(!f.airInput);
      assert.equal(f.run.charge, 1);
      continue;
    }
    assert.ok(f.dash!.sky!.held);
    assert.equal(f.run.charge, 0);
    wait(f, () => !!f.dash?.sky?.ready);
    f.release();
    wait(f, () => !f.dash);
    assert.equal(f.meteors, 1);
    assert.equal(f.rival!.hp, 10);
  }
});
