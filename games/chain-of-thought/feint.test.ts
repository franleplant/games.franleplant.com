import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, dist, pos, start, type Journey } from "./combat.ts";
import { duel } from "./ghost.ts";
import { duelHint, primaryCue } from "./rhythm.ts";
import { riposteBonus } from "./feint.ts";

const still = { x: 0, z: 0 };

function until(f: Fight, done: () => boolean, hz = 120) {
  for (let n = 0; n < 10 * hz && !done(); n++) f.tick(1 / hz, still);
  assert.ok(done(), "timed out before " + done);
}

function engage(run: Journey, hz = 120, portrait = false) {
  const f = new Fight(run, portrait ? { x: 4.1, z: 7 } : { x: 9, z: 5.5 });
  // The Moth starts with a double blade. The Warden's opening bell
  // always allows a follow-up swing if we wait out the trail.
  do {
    until(f, () => f.canParry || !!f.rival!.stun, hz);
    if (f.canParry) f.parry();
  } while (!f.rival!.stun);
  return f;
}

function setup(run: Journey, hz = 120, portrait = false) {
  const f = engage(run, hz, portrait);
  assert.ok(f.quick());
  assert.ok(!f.feint.start(f));
  until(f, () => !f.dash, hz);
  assert.ok(!f.feint.start(f), "hitstop is not an invitation to change buttons");
  until(f, () => f.feint.available(f), hz);
  return f;
}

test("one cut, neutral Feint and a second parry unlock a lethal crossing cut", () => {
  for (const hz of [30, 60, 120]) {
    for (const run of [start(false, false, 4623), duel(0, false), duel(3, false), duel(4, false)]) {
      const f = setup(run, hz, hz === 60);
      const u = f.rival!,
        from = pos(f.hero);
      const links = f.run.charge,
        before = u.hp;
      assert.ok(f.feint.start(f));
      assert.equal(f.run.charge, links - 1);
      assert.equal(u.stun, 0);
      assert.ok(u.wind > f.parryWindow);
      assert.equal(f.combo, 0);
      assert.ok(!f.feint.start(f));
      until(f, () => f.canParry, hz);
      assert.equal(primaryCue(f), "PARRY");
      assert.ok(dist(f.hero, u) > dist(from, u) + 0.2);
      assert.ok(f.parry());
      assert.equal(primaryCue(f), "RIPOSTE");
      assert.match(duelHint(f, true)!, /Tap Cut now/);
      assert.match(duelHint(f, false)!, /Tap Space now/);
      assert.ok(f.quick());
      assert.ok(f.dash?.riposte);
      assert.ok(f.crosscut);
      assert.ok(!f.feint.ready(f));
      assert.equal(f.feint.landed, 0);
      const score = f.run.score;
      until(f, () => !f.dash, hz);
      assert.equal(before - u.hp, 8);
      assert.equal(f.feint.landed, 1);
      assert.ok(f.run.score > score + riposteBonus);
      assert.equal(f.crosscuts, 0);
      assert.equal(f.damageTaken, run.stage === 9 ? 1 : 0);
      assert.equal(f.events.filter((e) => e.riposte).length, 1);
      assert.ok(dist(f.hero, from) > 1.8);
    }
  }
});

test("mistimed parries lose the opening, and the spent link stays spent", () => {
  for (const run of [start(false, false, 4623), duel(0, false), duel(3, false), duel(4, false)]) {
    for (const early of [true, false]) {
      const f = setup(run);
      const wounds = f.damageTaken,
        score = f.run.score,
        links = f.run.charge;
      assert.ok(f.feint.start(f));
      if (early) {
        until(f, () => !f.dash && f.parryCooldown === 0);
        assert.ok(!f.canParry);
        f.parry();
      }
      until(f, () => f.damageTaken > wounds);
      assert.equal(f.run.charge, links - 1);
      assert.equal(f.run.score, score);
      assert.ok(!f.feint.ready(f) && !f.feint.incoming);
    }
  }
});

test("preloaded, held, late and cancelled attacks can never claim the return", () => {
  for (const kind of ["held", "buffer", "late", "dodge", "overdraw"]) {
    const f = setup(duel(0, false));
    f.feint.start(f);
    until(f, () => f.canParry);
    if (kind === "held") {
      f.begin();
      f.auto(still);
    } else if (kind === "buffer") {
      f.quick();
      f.quick();
    }
    f.parry();
    if (kind === "held" || kind === "buffer") {
      assert.ok(!f.feint.ready(f));
      if (kind === "held") f.release();
    } else if (kind === "overdraw") {
      f.begin();
      f.auto(still);
      until(f, () => f.drawReady);
      f.release();
      assert.ok(f.crosscut && !f.dash?.riposte);
    } else {
      until(f, () => !f.recovery);
      if (kind === "dodge") assert.ok(f.evade({ x: 4, z: 3 }));
      else until(f, () => !f.feint.ready(f));
      assert.ok(!f.feint.ready(f));
      f.quick();
    }
    until(f, () => !f.dash && !f.buffered && !f.hasQueuedCut);
    assert.equal(f.feint.landed, 0);
  }
});

test("a real solo opening lasts over half a second, with one use per rival phase", () => {
  const f = setup(duel(0, false));
  for (let n = 0; n < 67; n++) {
    f.tick(1 / 120, still);
    assert.ok(f.feint.available(f));
  }
  f.feint.start(f);
  until(f, () => f.canParry);
  f.parry();
  until(f, () => !f.feint.ready(f));
  f.quick();
  until(f, () => !f.dash && f.hitstop <= 0);
  assert.equal(f.combo, 1);
  assert.ok(!f.feint.start(f));
  // A later legitimate parry cannot loop bait against this phase.
  const u = f.rival!;
  f.fox!.disengage(f, u);
  until(f, () => !f.fox!.retreat);
  u.wind = 0.1;
  u.face = Math.atan2(f.hero.x - u.x, f.hero.z - u.z);
  assert.ok(f.canParry);
  f.parry();
  f.quick();
  until(f, () => !f.dash && f.hitstop <= 0);
  assert.ok(!f.feint.available(f));
  f.secondPhase = true;
  assert.ok(f.feint.available(f));
});

test("defensive hazards, assist, drills, queued hits and movement keep their existing controls", () => {
  for (const run of [start(true), { ...start(), practice: true }]) {
    const f = engage(run);
    f.quick();
    until(f, () => !f.dash && f.hitstop <= 0);
    assert.ok(!f.feint.start(f));
  }
  const f = setup(duel(0, false));
  f.run.charge = 0;
  assert.ok(!f.feint.start(f));
  f.run.charge = 1;
  f.bolts.push({ ...pos(f.hero), vx: 0, vz: 0, life: 1 });
  assert.ok(!f.feint.start(f));
  f.bolts = [];
  f.echoes.push({ path: [pos(f.hero), pos(f.rival!)], time: 0, delay: 1, fired: false });
  assert.ok(!f.feint.start(f));
  f.echoes = [];
  assert.ok(f.feint.available(f));
  assert.ok(f.evade({ x: 4, z: 3 }));
  assert.ok(!f.feint.start(f));
  assert.equal(f.run.charge, 1);
  const taps = engage(duel(0, false));
  taps.quick();
  taps.quick();
  until(taps, () => taps.combo === 2);
  assert.ok(!taps.feint.available(taps));
  assert.ok(taps.canRise);
});

test("the invitation precedes the first tap and a buffered Feint waits for real contact", () => {
  for (const duringStop of [false, true]) {
    const f = engage(start(false, false, 1));
    assert.ok(f.feint.preview(f));
    assert.match(duelHint(f, true)!, /once for Feint/);
    assert.match(duelHint(f, false)!, /once for Feint/);
    assert.ok(!f.feint.button(f));
    f.quick();
    if (duringStop) until(f, () => !f.dash);
    assert.ok(f.feint.button(f));
    assert.ok(f.feint.press(f));
    assert.equal(f.run.charge, 1);
    assert.equal(f.feint.incoming, false);
    until(f, () => f.feint.incoming);
    assert.equal(f.run.charge, 0);
    assert.equal(f.rival!.hp, 3);
  }
});

test("moving, another cut or losing focus cancels an unspent Feint", () => {
  for (const command of ["move", "combo", "cancel"]) {
    const f = engage(duel(0, false));
    f.quick();
    assert.ok(f.feint.press(f));
    if (command === "move") f.tick(1 / 60, { x: 1, z: 0 });
    if (command === "combo") f.quick();
    if (command === "cancel") f.cancelInput();
    until(f, () => f.time > 1.6);
    assert.ok(!f.feint.incoming);
    assert.equal(f.run.charge, 1);
  }
});

function returningFox(assist = false) {
  const f = new Fight(start(assist, false, 1), { x: 9, z: 5.5 });
  f.wave = 3;
  f.rival!.age = 1;
  f.rival!.x = 0;
  f.rival!.z = -1;
  Object.assign(f.hero, { x: 0, z: 1.15 });
  f.quick();
  return f;
}

test("her delayed return stays on schedule, and a single cut leaves a clean parry", () => {
  const f = returningFox(),
    u = f.rival!;
  until(f, () => !f.dash);
  assert.ok(u.crossed);
  assert.ok(u.wind > 0.8);
  assert.match(duelHint(f, true)!, /Stop cutting/);
  until(f, () => f.canParry);
  assert.match(duelHint(f, true)!, /Parry now/);
  f.parry();
  assert.ok(!u.crossed && u.stun);
  assert.equal(f.damageTaken, 0);
  const rushed = returningFox();
  rushed.quick();
  until(rushed, () => !rushed.dash);
  const first = rushed.rival!.wind;
  assert.ok(rushed.parryCooldown > 0);
  until(rushed, () => rushed.lastCut === 2);
  assert.ok(rushed.rival!.wind < first - 0.2);
  until(rushed, () => rushed.canParry);
  assert.ok(rushed.parry());
  assert.equal(rushed.damageTaken, 0);
  const story = returningFox(true);
  story.quick();
  until(story, () => !story.dash);
  assert.ok(!story.rival!.crossed);
  assert.equal(story.parryCooldown, 0);
});

test("sidestepping the crossed blades gives a real flank strike", () => {
  const f = returningFox(),
    u = f.rival!;
  until(f, () => !f.dash);
  for (let n = 0; n < 100 && !f.canFlank; n++) f.tick(1 / 120, { x: 1, z: -0.45 });
  assert.ok(f.canFlank);
  f.quick();
  until(f, () => !f.dash);
  assert.equal(u.hp, 3);
  assert.ok(u.stun && !u.crossed);
  assert.equal(f.damageTaken, 0);
  assert.equal(f.parries, 0);
});

test("persistently attacking into crossed blades leaves no hand free to parry", () => {
  const f = returningFox();
  for (let t = 0; t < 320 && !f.damageTaken; t++) {
    if (t % 12 === 0) {
      f.quick();
      if (f.rival?.crossed) f.parry();
    }
    f.tick(1 / 120, still);
  }
  assert.equal(f.rival!.hp, 4);
  assert.equal(f.damageTaken, 1);
  assert.equal(f.parries, 0);
});

test("a missed return stays missed when the next blade winds up", () => {
  for (const hz of [30, 60, 120]) {
    for (const late of [true, false]) {
      const f = returningFox();
      until(f, () => f.damageTaken > 0, hz);
      if (!late) until(f, () => f.rival!.wind > 0, hz);
      assert.ok(f.parry());
      until(f, () => !f.parryTime && !f.messageTime && f.rival!.wind > 0, hz);
      for (const touch of [true, false])
        assert.match(duelHint(f, touch)!, late ? /Missed/ : /Early/);
    }
  }
});
