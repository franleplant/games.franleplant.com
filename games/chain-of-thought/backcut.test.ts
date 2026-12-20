import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, start, dist, type Point } from "./combat.ts";
import { duel } from "./ghost.ts";
import { duelHint } from "./rhythm.ts";

const still = { x: 0, z: 0 };
const right = { x: 1, z: 0 };
const left = { x: -1, z: 0 };
const roof = { x: 9, z: 5.48 };

function until(f: Fight, test: () => boolean, dir = still, hz = 120) {
  for (let n = 0; n < 3 * hz && !test(); n++) f.tick(1 / hz, dir);
  assert.ok(test(), "timed out waiting for " + test);
}

function draw(bounds = roof, story = false) {
  const f = new Fight(start(story, false, 252), bounds);
  f.wave = 3;
  Object.assign(f.rival!, { age: 1, delay: 0, x: 0, z: -2 });
  Object.assign(f.hero, { x: 0, z: 1.5 });
  until(f, () => f.rival!.wind > 0);
  return f;
}

function step(f: Fight, dir: Point, hz: number, seconds = 0.26) {
  for (let i = 0; i < Math.round(seconds * hz); i++) f.tick(1 / hz, dir);
}

test("crossing either shoulder on foot opens one heavy strike, including narrow roofs", () => {
  for (const b of [roof, { x: 3.35, z: 8 }])
    for (const hz of [30, 60, 120, 144])
      for (const dir of [left, right]) {
        const f = draw(b);
        const u = f.rival!;
        assert.equal(u.pursuit, 1);
        step(f, still, hz, 0.22);
        step(f, dir, hz);
        assert.equal(f.backcut.side(f), dir.x);
        assert.match(duelHint(f, true)!, /Cut to break/);
        assert.match(duelHint(f, false)!, /Space to break/);
        step(f, still, hz, 0.19);
        f.quick();
        assert.equal(Math.sign(f.dash!.backcut!.turn), dir.x);
        let moved = false;
        while (f.dash) {
          f.tick(1 / hz, still);
          if (f.dash && dist(f.hero, u) < 3.4) moved = true;
          assert.ok(dist(f.hero, u) > 1.7 && Math.abs(f.hero.x) <= b.x);
        }
        assert.ok(moved && u.stun && !u.wind && !u.pursuit);
        assert.equal(f.backcut.landed, 1);
        assert.equal(u.hp, 1);
        assert.equal(f.run.charge, 0);
        f.quick();
        until(f, () => !f.rival);
        assert.equal(f.damageTaken, 0);
        assert.equal(f.backcut.landed, 1);
      }
});

test("the second shoulder can be earned by changing direction but the line stays dangerous", () => {
  for (const back of [true, false]) {
    const f = draw();
    step(f, right, 120);
    assert.equal(f.backcut.side(f), 1);
    step(f, left, 120);
    assert.equal(f.backcut.side(f), 0);
    if (back) {
      step(f, left, 120);
      assert.equal(f.backcut.side(f), -1);
      f.quick();
      until(f, () => !f.dash);
      assert.equal(f.backcut.landed, 1);
    } else {
      until(f, () => !!f.damageTaken);
      assert.equal(f.backcut.landed, 0);
    }
  }
});

test("a full bind requires both gold flashes, a single parry still leaves a real second cut", () => {
  for (const twice of [true, false]) {
    const f = draw();
    const u = f.rival!;
    until(f, () => f.canParry);
    f.parry();
    assert.equal(u.pursuit, 2);
    assert.equal(u.stun, 0);
    assert.match(duelHint(f, false)!, /again/);
    until(f, () => f.canParry);
    if (twice) {
      f.parry();
      assert.ok(u.stun && !u.pursuit);
      assert.equal(f.run.charge, 2);
      assert.equal(f.damageTaken, 0);
    } else {
      until(f, () => !!f.damageTaken);
      assert.equal(f.parries, 1);
    }
  }
});

test("an automatic lunge and a neutral evade can flank but cannot claim Backcut", () => {
  for (const input of ["lunge", "neutral", "aimed"]) {
    const f = draw();
    const u = f.rival!;
    const to = { x: 3.1, z: -1 };
    if (input === "lunge") {
      f.add("blade", to);
      f.quick(f.units.at(-1)!.id);
    } else f.evade(to, input === "aimed");
    until(f, () => !f.dash);
    assert.ok(f.canFlank);
    assert.equal(!!f.backcut.side(f), input === "aimed");
    f.quick();
    until(f, () => u.hp < 4);
    assert.equal(u.hp, input === "aimed" ? 1 : 3);
  }
});

test("a wound, roof resize or forward walk never earns a free crossing", () => {
  for (const action of ["wound", "resize", "forward"]) {
    const f = draw();
    if (action === "forward") step(f, { x: 0, z: -1 }, 120);
    else {
      step(f, right, 120);
      assert.ok(f.backcut.side(f));
      if (action === "wound") f.hurt(true);
      else f.resize({ x: 4, z: 7.6 });
    }
    assert.equal(f.backcut.side(f), 0);
  }
});

test("Story retains a single parry and Fox duels teach the pair after the opening", () => {
  const story = draw(roof, true);
  until(story, () => story.canParry);
  story.parry();
  assert.ok(story.rival!.stun && !story.rival!.pursuit);
  for (const assist of [true, false]) {
    const f = new Fight(duel(0, assist), roof);
    const u = f.rival!;
    f.fox!.start(f, u);
    assert.ok(!u.pursuit);
    f.fox!.start(f, u);
    assert.equal(!!u.pursuit, !assist);
    assert.equal(u.wind, assist ? 0.74 : 0.91);
  }
});

test("Ghost's first duel allows a moving counter after a full opening combo", () => {
  for (const bounds of [roof, { x: 3.43, z: 7.6 }]) {
    const f = new Fight(duel(0, false), bounds);
    const u = f.rival!;
    until(f, () => f.canParry);
    f.parry();
    for (let i = 0; i < 3; i++) {
      f.quick();
      until(f, () => !f.dash && !f.buffered && !f.hasQueuedCut);
    }
    until(f, () => !!u.pursuit);
    assert.equal(u.hp, 16);
    assert.deepEqual(f.fox!.remaining, ["cut"]);
    step(f, { x: Math.cos(u.face), z: -Math.sin(u.face) }, 120, 0.3);
    assert.equal(f.backcut.side(f), 1);
    f.quick();
    until(f, () => !f.dash);
    assert.equal(f.damageTaken, 0);
    assert.equal(f.backcut.landed, 1);
    assert.equal(u.hp, 13);
    assert.deepEqual(f.fox!.remaining, []);
  }
});

test("a late Backcut stays available through finger release, input and contact on either blade", () => {
  for (const hz of [30, 60, 120, 144]) {
    for (const dir of [left, right]) {
      for (const second of [false, true]) {
        const f = draw({ x: 3.35, z: 8 });
        const u = f.rival!;
        if (second) {
          until(f, () => f.canParry, still, hz);
          f.parry();
        }
        until(f, () => u.wind <= 0.235, still, hz);
        until(f, () => !!f.backcut.side(f), dir, hz);
        assert.ok(u.wind > 0 && u.wind < 0.07);
        const at = u.wind;
        // The rendered prompt can follow the first simulation sample.
        // Leave one extra display frame on top of a 300 ms reaction.
        step(f, still, hz, 0.3 + 1 / hz);
        assert.ok(u.wind > 0 && u.wind <= at, "the sampled draw must never rewind");
        assert.equal(f.backcut.side(f), dir.x);
        assert.match(duelHint(f, true)!, /Cut to break/);
        f.begin();
        f.auto(still);
        step(f, still, hz, 0.04);
        f.release();
        assert.ok(f.dash?.backcut);
        until(f, () => !f.dash, still, hz);
        assert.equal(f.backcut.landed, 1);
        assert.equal(f.damageTaken, 0);
        assert.ok(u.stun && !u.pursuit);
      }
    }
  }
});

test("leaving the offered shoulder releases the attack and the same swing cannot renew it", () => {
  for (const action of ["wait", "reverse", "reenter", "hurt"]) {
    const f = draw();
    const u = f.rival!;
    until(f, () => u.wind <= 0.32);
    until(f, () => !!f.backcut.side(f), right);
    if (action === "wait") {
      step(f, still, 120, 0.44);
      assert.equal(u.wind, 0);
    } else {
      if (action === "hurt") f.hurt(true);
      else step(f, left, 120, 0.04);
      assert.equal(f.backcut.side(f), 0);
      if (action === "reenter") {
        step(f, right, 120, 0.04);
        assert.equal(f.backcut.side(f), 0, "must not light another short-lived offer");
      }
      step(f, still, 120, 0.18);
      assert.equal(u.wind, 0, action);
      if (action === "reverse") until(f, () => f.damageTaken > 0);
    }
    assert.equal(f.backcut.landed, 0);
  }
});
