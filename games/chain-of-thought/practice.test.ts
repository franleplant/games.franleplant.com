import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight } from "./combat.ts";
import { FightClock } from "./clock.ts";
import { Practice, PracticeRecord, drills, tempos, type Tempo } from "./practice.ts";

const still = { x: 0, z: 0 };

function reversal(...speeds: Tempo[]) {
  const drill = new Practice(3);
  const fight = new Fight(drill.setup(), { x: 9, z: 5.48 });
  const clock = new FightClock();
  fight.quick();
  for (let tick = 0; tick < 900; tick++) {
    drill.tempo = speeds[Math.min(speeds.length - 1, Math.floor(tick / 5))];
    clock.advance(fight, drill.rate(fight) / 60, still);
    if (drill.update(fight, 1 / 60)) break;
    if (fight.echoes.some((e) => fight.canReverse(e))) fight.evade(still);
  }
  assert.ok(drill.outcome?.pass);
  return drill;
}

test("only successful practice runs persist, using the slowest pace played in each attempt", () => {
  const data = new Map([
    ["cot:practice:v1:0", "Unrecognised"],
    ["cot:arcadeRecord", "92"],
  ]);
  const open = () => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
  const first = new PracticeRecord(open);
  const otherTab = new PracticeRecord(open);
  first.record(new Practice(1, "Full speed"));
  assert.equal(first.size, 0);
  first.record(reversal("Guided", "Full speed"));
  assert.equal(new PracticeRecord(open).best(3), "Guided");
  first.record(reversal("Full speed", "70%", "Full speed"));
  assert.equal(new PracticeRecord(open).best(3), "70%");
  first.record(reversal("Full speed"));
  otherTab.record(reversal("Guided"));
  const reload = new PracticeRecord(open);
  assert.equal(reload.size, 1);
  assert.equal(reload.best(3), "Full speed");
  assert.equal(data.size, 3);
  assert.equal(data.get("cot:arcadeRecord"), "92");
});

test("blocked storage and quota failures keep the checklist in memory only", () => {
  const blocked = (): never => {
    throw Error("Storage disabled");
  };
  for (const open of [blocked, () => ({ getItem: () => null, setItem: blocked })]) {
    const marks = new PracticeRecord(open);
    marks.record(reversal("70%"));
    assert.ok(marks.sessionOnly);
    assert.equal(marks.best(3), "70%");
    assert.equal(new PracticeRecord(open).size, 0);
  }
});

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
      const marks = new PracticeRecord(() => ({ getItem: () => null, setItem: assert.fail }));
      marks.record(drill);
      assert.equal(marks.size, 0);
      assert.notEqual(drill.setup(), run);
      assert.equal(drill.setup().life, 6);
      if (!early) counts.push(frames);
    }
  assert.ok(counts[0] > counts[1] && counts[1] > counts[2] && counts[2] > 0);
});
