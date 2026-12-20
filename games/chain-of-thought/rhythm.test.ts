import { test } from "node:test";
import assert from "node:assert/strict";
import { Fight, start } from "./combat.ts";
import { chargeVisible, duelHint, primaryCue } from "./rhythm.ts";

function duel(assist: boolean) {
  return new Fight({ ...start(assist, false, 4223), duel: true }, { x: 9, z: 5.48 });
}

test("a committed circuit clears old rewards and a recovering dash asks for movement", () => {
  const f = new Fight({ ...start(false, false, 35), duel: true, stage: 1 }, { x: 4, z: 7 });
  f.say("Overload  +500");
  f.begin();
  f.auto({ x: -1, z: 0 });
  f.auto({ x: -1, z: 0 });
  f.release();
  assert.ok(f.dash);
  assert.equal(duelHint(f, true), "");
  const g = new Fight({ ...start(false, false, 35), duel: true, stage: 1 }, { x: 4, z: 7 });
  g.storm!.bite = { from: g.storm!.head, to: { ...g.hero }, progress: 0.1 };
  g.recovery = 0.23;
  assert.equal(primaryCue(g), "MOVE");
  assert.match(duelHint(g, true)!, /Slide out/);
  assert.match(duelHint(g, false)!, /Move out/);
  g.recovery = 0;
  assert.equal(primaryCue(g), "DASH");
  assert.match(duelHint(g, false)!, /Shift/);
  g.evade({ x: g.hero.x + 3, z: g.hero.z });
  assert.equal(primaryCue(g), undefined);
  assert.equal(duelHint(g, true), "");
});

test("the first guard explains a blocked cut, then teaches the correct controls at each hit", () => {
  const f = new Fight(start(false, false, 4223), { x: 4.3, z: 7 });
  const until = (ready: () => boolean) => {
    for (let n = 0; n < 360 && !ready(); n++) f.tick(1 / 120, { x: 0, z: 0 });
    assert.ok(ready());
  };
  assert.match(duelHint(f, true)!, /Parry on gold.*Cut/);
  assert.match(duelHint(f, false)!, /F on gold.*Space/);
  f.quick();
  until(() => !f.dash);
  assert.equal(f.run.score, 0);
  assert.match(duelHint(f, true)!, /Blocked/);
  until(() => f.canParry);
  assert.match(duelHint(f, true)!, /Parry now/);
  f.parry();
  for (const prompt of [/three times/, /twice more/, /finish/]) {
    assert.match(duelHint(f, true)!, prompt);
    assert.doesNotMatch(duelHint(f, true)!, /Space|WASD/);
    f.quick();
    until(() => !f.dash && !f.buffered);
  }
  assert.equal(f.rival, undefined);
  assert.equal(f.damageTaken, 0);
});

test("a premature parry gets feedback only after its protection expires", () => {
  const f = duel(false);
  f.parry();
  assert.doesNotMatch(duelHint(f, true)!, /Missed|Early/);
  for (let n = 0; n < 20; n++) f.tick(1 / 120, { x: 0, z: 0 });
  assert.match(duelHint(f, true)!, /Wait for the gold flash/);
});

test("a timed reversal outranks the Architect combo until a draw or gold cue takes over", () => {
  const f = new Fight({ ...start(false, false, 4221), stage: 4, duel: true }, { x: 4, z: 7 });
  f.boss!.stun = 1;
  const echo = {
    path: [
      { x: -1, z: f.hero.z },
      { x: 1, z: f.hero.z },
    ],
    time: 0.5,
    delay: 1,
    fired: false,
    counter: false,
  };
  f.echoes.push(echo);
  assert.match(duelHint(f, true)!, /combo/);
  echo.time = 0.8;
  assert.match(duelHint(f, true)!, /Tap Reverse/);
  f.begin();
  f.mark(f.boss!.id);
  assert.match(duelHint(f, false)!, /Shift.*Reverse/);
  f.drawTime = f.drawStart;
  assert.match(duelHint(f, true)!, /Lift now/);
  f.cancelInput();
  f.bolts.push({ x: f.hero.x, z: f.hero.z, vx: 1, vz: 0, life: 1 });
  assert.match(duelHint(f, false)!, /Parry now/);
  f.bolts = [];
  echo.counter = true;
  assert.match(duelHint(f, false)!, /combo/);
});

test("A tap stays quiet and the call to lift matches the live input window on both difficulties", () => {
  for (const assist of [false, true]) {
    const f = duel(assist);
    f.fox!.open(f, f.rival!);
    f.begin();
    f.mark(f.rival!.id);
    assert.equal(chargeVisible(f), false);
    let releaseFrames = 0;
    for (let i = 0; i < 90; i++) {
      f.tick(1 / 60, { x: 0, z: 0 });
      const release = f.drawTime >= f.drawStart && f.drawTime <= f.drawEnd;
      if (release) releaseFrames++;
      assert.equal(duelHint(f, true)?.startsWith("Lift now"), release);
      assert.equal(duelHint(f, false)?.startsWith("Release Space"), release);
      if (!f.drawTime) break;
    }
    assert.ok(releaseFrames >= (assist ? 26 : 12));
    assert.match(duelHint(f, true)!, /Too late/);
    assert.equal(chargeVisible(f), false);
  }
});

test("a predicted combo announces the trap before the first tap and yields to a real threat", () => {
  const f = duel(false),
    fox = f.fox!,
    rival = f.rival!;
  fox.open(f, rival);
  fox.reading = true;
  assert.match(duelHint(f, false)!, /counter/);
  assert.doesNotMatch(duelHint(f, true)!, /Space/);
  f.combo = 2;
  fox.answered(f, rival);
  assert.match(duelHint(f, true)!, /Parry on gold/);
  rival.wind = 0.1;
  assert.ok(f.canParry);
  assert.match(duelHint(f, false)!, /Parry now/);
});
