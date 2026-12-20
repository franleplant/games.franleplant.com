import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight } from "./combat.ts";
import { FightClock } from "./clock.ts";
import { Practice, drills, tempos } from "./practice.ts";

const still = { x: 0, z: 0 };

test("all four practice routes land on contact at each speed and aspect ratio", () => {
  for (const tempo of tempos)
    for (const bounds of [
      { x: 4, z: 7 },
      { x: 9, z: 5.48 },
    ])
      for (const [index, lesson] of drills.entries()) {
        const drill = new Practice(index, tempo);
        const f = new Fight(drill.setup(), bounds);
        const clock = new FightClock();
        const dt = bounds.x === 4 ? 1 / 30 : 1 / 60;
        let actions = 0;
        assert.equal(f.run.life, 6);
        assert.equal(drill.progress(f), 0);
        for (let frame = 0; frame < 900; frame++) {
          clock.advance(f, dt * drill.rate(f), still);
          if (drill.update(f, dt)) break;
          if (drill.outcome) continue;
          if (index === 3) {
            if (!frame) f.quick();
            if (f.echoes.some((echo) => f.canReverse(echo))) f.evade(still);
            continue;
          }
          if (f.canParry) f.parry();
          if (!f.parries) continue;
          if (index === 1) {
            if (!actions++) {
              f.begin();
              f.mark(f.rival!.id);
            }
            if (f.drawReady) f.release();
          } else if (!f.dash && !f.buffered && actions < (index === 2 ? 2 : 3)) {
            f.quick();
            actions++;
          }
          if (index === 2 && f.canRise) {
            f.rise();
            f.airInput!.press();
          }
          if (f.airInput?.ready) f.release();
        }
        assert.ok(
          drill.outcome?.pass,
          lesson.name + " at " + tempo + " / " + drill.outcome?.title,
        );
        assert.equal(drill.progress(f), lesson.route.length);
        assert.equal(f.damageTaken, 0);
      }
});

test("Guided widens the actual decision time and diagnoses an early parry separately", () => {
  const counts: number[] = [];
  for (const tempo of tempos)
    for (const early of [false, true]) {
      const drill = new Practice(0, tempo);
      const run = drill.setup();
      const f = new Fight(run, { x: 4, z: 7 });
      const clock = new FightClock();
      let frames = 0;
      if (early) f.parry();
      for (let step = 0; step < 600; step++) {
        clock.advance(f, drill.rate(f) / 60, still);
        if (f.canParry) {
          assert.match(drill.hint(f, true, false), /Tap Parry now!/);
          frames++;
        }
        if (drill.update(f, 1 / 60)) break;
      }
      assert.equal(drill.outcome?.title, early ? "Early parry" : "Missed parry");
      assert.equal(drill.outcome.pass, false);
      assert.notEqual(drill.setup(), run);
      assert.equal(drill.setup().life, 6);
      if (!early) counts.push(frames);
    }
  assert.ok(counts[0] > counts[1] && counts[1] > counts[2] && counts[2] > 0);
});
