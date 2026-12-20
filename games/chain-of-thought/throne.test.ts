import { test } from "node:test";
import assert from "node:assert/strict";
import { Fight, start, advance, chapters, paths, valid } from "./combat.ts";
import { Armory, award } from "./armor.ts";

const roof = { x: 9, z: 5.48 },
  phone = { x: 3.9, z: 7.4 },
  idle = { x: 0, z: 0 };

test("all mod paths cross the old final checkpoint, reload and preserve the next reward", () => {
  assert.equal(chapters.length, 10);
  assert.equal(paths.length, 9);
  const reward = { time: 28, hits: 1, reversals: 1, parries: 2 };
  for (let bits = 0; bits < 1 << paths.length; bits++) {
    let j = start(!!(bits & 1), false, 1);
    for (const [i, path] of paths.entries()) {
      const won = { ...j, reward };
      assert.ok(valid(won));
      const mod = path[(bits >> i) & 1];
      j = advance(won, mod);
      assert.equal(j.mods[i], mod);
      assert.ok(valid(JSON.parse(JSON.stringify(j))));
      assert.equal(j.reward, undefined);
      if (i === 4) {
        assert.equal(award(won), 2);
        assert.ok(new Armory(j).unlocked.has(2));
      }
    }
    assert.ok(!valid({ ...j, reward }));
    assert.ok(!valid({ ...j, mods: [...j.mods, 18] }));
    assert.ok(!valid({ ...j, stage: 10 }));
    assert.equal(award(j), 8);
  }
});

test("Lantern Court rewards the gold eyes and lets reinforcements through on timeout", () => {
  for (const sever of [true, false]) {
    const f = new Fight({ ...start(false, false, 2), stage: 5 }, roof);
    const eyes = f.units.filter((u) => u.kind === "eye");
    assert.ok(f.lanterns && eyes.length >= 2);
    const count = f.units.length,
      reinforcements = f.arrivals.length;
    if (sever) for (const u of eyes) f.hit(u, 1);
    assert.equal(f.lanterns, !sever);
    for (let i = 0; i < 240; i++) f.tick(1 / 120, idle);
    assert.equal(f.arrivals, "");
    assert.equal(f.units.length, sever ? count : count + reinforcements);
  }
});

test("the last three tolls branch into a shorter answer for each reversal, or a clean break", () => {
  for (const bounds of [phone, roof])
    for (let turns = 0; turns <= 3; turns++) {
      const f = new Fight({ ...start(false, false, 5), stage: 9, duel: true }, bounds);
      const u = f.rival!,
        w = f.throne!;
      f.secondPhase = true;
      u.hp = 20;
      w.start(f, u);
      let n = 0;
      for (let i = 0; i < 600 && w.move === "quake"; i++) {
        if (n < turns && f.echoes.some((e) => f.canReverse(e))) {
          const x = f.hero.x + (f.hero.x > 0 ? -4 : 4);
          assert.ok(f.evade({ x, z: f.hero.z }));
          n++;
        }
        f.tick(1 / 120, idle);
      }
      assert.equal(f.reversals, turns);
      assert.equal(w.move, turns === 3 ? "stun" : "swing");
      assert.equal(u.flurry, 3 - turns);
      assert.equal(u.hp, turns === 3 ? 15 : 20);
      assert.equal(f.result, "fight");
    }
});

test("both sovereigns block mashing and fall to delayed parry, movement and charged finishes", () => {
  for (const bounds of [roof, phone])
    for (const stage of [6, 9])
      for (const assist of [false, true]) {
        const j = { ...start(assist, false, 2), stage, duel: true };
        const f = new Fight(j, bounds),
          u = f.rival!;
        f.hit(u, 100);
        assert.equal(u.hp, u.max);
        let red = 0,
          gold = 0,
          white = 0,
          ready = 0;
        const moves = new Set<string>();
        for (let i = 0; i < 120 * 70 && f.result === "fight"; i++) {
          moves.add(f.throne!.move);
          gold = f.canParry ? gold + 1 : 0;
          red = f.danger ? red + 1 : 0;
          white = f.echoes.some((e) => f.canReverse(e)) ? white + 1 : 0;
          if (gold === 20) f.parry();
          if (red === 20 || white === 20)
            f.evade({ x: f.hero.x + (f.hero.x > 0 ? -4 : 4), z: f.hero.z });
          if (f.drawReady) f.release();
          if (f.crossTarget && i >= ready && !f.dash && !f.buffered && !f.focus) {
            if (f.combo < 2) {
              f.quick();
              ready = i + 24;
            } else {
              f.begin();
              f.auto(idle);
            }
          }
          f.tick(1 / 120, idle);
        }
        assert.equal(f.result, "clear", f.throne!.title);
        assert.ok(f.secondPhase && f.crosscuts && f.parries);
        assert.ok(moves.has(stage === 9 ? "quake" : "leap"));
        assert.equal(award(j), stage === 9 ? 8 : 7);
        assert.ok(!valid(j));
      }
});

test("Phoenix ash, Still water, Thunderhead, Wind sandals and Last vow affect actual combat", () => {
  const before = { ...start(false, false, 1), life: 1, stage: 4, mods: [0, 3, 5, 6] };
  assert.equal(advance(before, 8).life, 6);
  assert.equal(advance(before, 9).life, 3);
  const f = new Fight(
    { ...before, stage: 9, charge: 6, mods: [0, 3, 5, 6, 9, 11, 12, 15, 16] },
    roof,
  );
  assert.equal(f.parryWindow, 0.32);
  f.burst();
  assert.ok(f.hero.inv > 1.3);
  f.evade(idle);
  assert.equal(f.recovery, 0.3);
  f.dash = undefined;
  f.hero.inv = 0;
  f.hurt();
  assert.equal(f.run.life, 1);
  f.hero.inv = 0;
  f.hurt();
  assert.equal(f.result, "lost");
});
