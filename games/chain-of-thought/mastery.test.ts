import { test } from "node:test";
import assert from "node:assert/strict";
import { Fight, advance, paths, pos, start } from "./combat.ts";
import { interval } from "./clock.ts";
import { sweepBonus } from "./merit.ts";
import { chimeBonus } from "./formation.ts";
import { Practice } from "./practice.ts";

const wide = { x: 9, z: 5.48 },
  phone = { x: 3.9, z: 7.4 },
  idle = { x: 0, z: 0 };

function trial(stage: number, seed = 35, bounds = wide, assist = false) {
  let j = start(assist, false, seed);
  for (let s = 0; s < stage; s++) j = advance(j, paths[s][0]);
  return new Fight(j, bounds);
}
function until(f: Fight, condition: () => boolean) {
  for (let i = 0; i < 600 && !condition(); i++) f.tick(interval, idle);
  assert.ok(condition());
}
function route(f: Fight, n: number) {
  f.begin();
  for (let i = 0; i < n; i++) f.auto(idle);
  f.release();
  until(f, () => !f.dash && !f.buffered);
}

// Same seed and 183 ms reaction as the independent stall test. Use a real
// parry window, clocks and move selection, including the Moth's follow-ups.
function defend(stage: number, seconds: number) {
  const f = trial(stage);
  let gold = 0,
    red = 0;
  for (let i = 0; i < seconds * 120; i++) {
    gold = f.canParry ? gold + 1 : 0;
    red = f.danger ? red + 1 : 0;
    if (gold === 22) f.parry();
    if (red === 22 || f.echoes.some((e) => f.canReverse(e) && e.delay - e.time < 0.125))
      f.evade({
        x: f.hero.x + (f.hero.x < 0 ? 4 : -4),
        z: f.hero.z + (f.hero.z < 0 ? 4 : -4),
      });
    f.tick(interval, idle);
    f.events.length = 0;
  }
  return f;
}

test("five minutes of successful defence without damage cannot outscore the first counter", () => {
  for (const stage of [0, 6]) {
    const f = defend(stage, 300);
    assert.equal(f.damageTaken, 0);
    assert.ok(f.parries > 50);
    assert.equal(f.rival!.hp, f.rival!.max);
    assert.equal(f.run.score, 0);
    assert.equal(f.run.charge, 8);
  }
  const f = trial(0);
  until(f, () => f.canParry);
  f.parry();
  assert.equal(f.run.score, 0);
  route(f, 1);
  assert.ok(f.run.score > 350);
});
test("empty bursts and an Architect's renewable summons cannot farm score, routes or reversals", () => {
  for (const endless of [false, true]) {
    const f = new Fight(
      { ...start(false, endless, 12), stage: endless ? 2 : 4, score: 4321 },
      wide,
    );
    f.units = [];
    f.wave = f.waves.length - 1;
    f.spawn();
    const boss = f.boss!;
    f.units = [boss];
    boss.delay = 10;
    f.bossTimer = 0;
    f.tick(interval, idle);
    const summoned = f.units.filter((u) => u.summoned);
    assert.equal(summoned.length, 2);
    f.hero.x = -7;
    f.hero.z = 3;
    f.quick(summoned[0].id);
    until(f, () => !f.dash);
    assert.equal(f.run.score, 4321);
    assert.equal(f.chain + f.run.high, 0);
    const echo = f.echoes[0];
    assert.equal(echo.earned, false);
    echo.time = echo.delay - 0.2;
    assert.ok(f.evade({ x: -5, z: 2 }));
    until(f, () => echo.fired && !f.dash);
    assert.equal(f.reversals, 1);
    assert.equal(f.run.score, 4321);
    f.units = [summoned[1]];
    Object.assign(f.hero, pos(summoned[1]));
    for (let i = 0; i < 6; i++) {
      f.run.charge = 8;
      f.burst();
    }
    assert.equal(f.run.kills, 2);
    assert.equal(f.run.score, 4321);
  }
});
test("clean wave credit uses actual player time, including focus, and counts each wound once", () => {
  function finish(wait: boolean, wound: boolean) {
    const f = trial(0);
    f.units = [];
    f.waves = ["bbbb"];
    f.wave = 0;
    f.spawn();
    if (wound) f.hurt();
    if (wait) {
      f.begin();
      for (let i = 0; i < 200; i++) f.tick(interval, idle);
      f.cancelInput();
    }
    route(f, 4);
    until(f, () => f.result === "clear");
    const award = f.merit.waveBonus;
    f.tick(1, idle);
    assert.equal(f.merit.waveBonus, award);
    return award;
  }
  assert.ok(finish(false, false) > finish(true, false));
  assert.ok(finish(true, false) > finish(false, true));
});
test("the first shared guard teaches a held route on either roof while Story still accepts taps", () => {
  for (const bounds of [wide, phone]) {
    for (const assist of [true, false]) {
      const f = trial(0, 35, bounds, assist);
      f.units = [];
      f.spawn();
      if (!assist) {
        assert.match(f.groupHint(false)!, /Hold Space/);
        assert.match(f.groupHint(true)!, /Hold Cut/);
      }
      route(f, 1);
      assert.equal(f.run.kills, assist ? 1 : 0);
      route(f, 2);
      assert.equal(f.run.kills, assist ? 3 : 2);
      assert.equal(f.formation.members.length, 0);
    }
  }
});
test("the four-knot sweep is earned on the fourth contact and reports existing route points", () => {
  for (const bounds of [wide, phone]) {
    const trialTwo = () => {
      const f = trial(0, 35, bounds);
      f.units = [];
      f.spawn();
      return f;
    };
    const f = trialTwo();
    f.begin();
    for (const u of f.units) f.mark(u.id);
    f.release();
    until(f, () => f.strikes === 3);
    assert.equal(f.merit.swept, false);
    until(f, () => !f.dash);
    assert.ok(f.merit.swept);
    const split = trialTwo();
    route(split, 2);
    route(split, 2);
    assert.equal(split.run.kills, f.run.kills);
    assert.equal(split.merit.swept, false);
    assert.equal(sweepBonus, 900);
    assert.equal(f.run.score - split.run.score, sweepBonus - 2 * 200);
  }
});

function knots(bounds = wide) {
  const f = trial(0, 35, bounds);
  f.units = [];
  f.spawn();
  return f;
}

test("both diagonals reward the second hit once and leave the other pair alive", () => {
  for (const bounds of [wide, phone]) {
    const neutral = knots(bounds);
    route(neutral, 2);
    const sweep = knots(bounds);
    route(sweep, 4);
    for (const entry of [0, 1, 2, 3]) {
      for (const input of ["swipe", "keys", "stick"]) {
        const f = knots(bounds);
        const target = f.units[(entry + 2) % 4];
        f.begin();
        f.mark(f.units[entry].id);
        const chime = f.formation.chime(f)!;
        assert.equal(chime.target, target);
        if (input === "swipe") f.mark(target.id);
        else {
          // Give the player time to steer after the second automatic mark.
          f.auto(idle);
          assert.equal(f.formation.tuned, false);
          const gain = input === "keys" ? 1 : Math.SQRT1_2;
          assert.ok(f.steerChime({ x: chime.x * gain, z: chime.z * gain }));
        }
        assert.deepEqual(f.marks, [f.units[entry].id, target.id]);
        assert.equal(f.formation.tuned, true);
        f.release();
        until(f, () => f.strikes === 1);
        assert.equal(f.formation.chimed, false);
        until(f, () => !f.dash);
        assert.equal(f.units.length, 2);
        assert.ok(f.formation.chimed);
        assert.match(f.message, /chime.*650/);
        assert.equal(f.events.filter((e) => e.kind === "spark").length, 1);
        assert.equal(f.run.score, neutral.run.score + chimeBonus);
        f.formation.finish(f, target);
        assert.equal(f.run.score, neutral.run.score + chimeBonus);
        route(f, 2);
        assert.equal(f.run.score, sweep.run.score + 150);
        assert.equal(f.merit.swept, false);
      }
    }
  }
});

test("a chime rejects incidental marks, interruption, Burst, extending or losing a target", () => {
  for (const fault of ["adjacent", "automatic", "cancel", "hurt", "extend", "miss", "burst"]) {
    const f = knots();
    const [from, other, to, fourth] = f.units;
    f.begin();
    f.mark(from.id);
    f.mark(fault === "adjacent" ? other.id : to.id, fault !== "automatic");
    if (fault === "cancel") f.cancelInput();
    else if (fault === "burst") {
      f.run.charge = 8;
      f.burst();
    } else {
      if (fault === "extend") {
        f.mark(other.id);
        f.mark(fourth.id);
      }
      f.release();
      until(f, () => f.strikes === 1);
      if (fault === "hurt") f.hurt(true);
      if (fault === "miss") f.units = f.units.filter((u) => u !== to);
      // Losing subsequent targets cannot turn a four-lock sweep into a pair.
      if (fault === "extend") f.units = [to];
      until(f, () => !f.dash);
    }
    assert.equal(f.formation.chimed, false, fault);
    assert.equal(f.merit.swept, false, fault);
    assert.equal(
      f.events.some((e) => e.kind === "spark"),
      false,
      fault,
    );
  }
});

test("the diagonal route stays out of Story, training, later waves and the Choir bell", () => {
  for (const f of [
    trial(0, 35, wide, true),
    new Fight(new Practice(0).setup(), phone),
    trial(7),
    knots(),
  ]) {
    f.units = [];
    f.spawn();
    f.begin();
    f.mark(f.units[0].id);
    assert.equal(f.formation.chime(f), undefined);
    assert.equal(f.steerChime({ x: 1, z: -1 }), false);
    if (f.run.stage === 7) assert.ok(f.formation.bell);
    f.mark(f.units[2].id);
    f.release();
    until(f, () => !f.dash);
    assert.equal(f.formation.chimed, false);
  }
});

test("a narrow stick deflection or unrelated formation cannot arm a chime", () => {
  const f = knots();
  f.begin();
  f.mark(f.units[0].id);
  for (const dir of [idle, { x: 1, z: -0.12 }, { x: 0, z: -1 }, { x: -1, z: 1 }])
    assert.equal(f.steerChime(dir), false);
  f.units[2].kind = "eye";
  assert.equal(f.formation.chime(f), undefined);
  f.mark(f.units[2].id);
  assert.equal(f.formation.tuned, false);
});
test("a timed eye deflection opens a knot, a full Burst shatters the pair, and a linked route seals the gate", () => {
  for (const action of ["deflect", "burst", "chain"]) {
    const f = trial(5);
    if (action === "chain") route(f, 3);
    else if (action === "burst") {
      f.run.charge = 7;
      f.burst();
      assert.equal(f.formation.members.length, 3);
      f.run.charge = 8;
      f.burst();
    } else {
      f.bolts.push({ ...pos(f.hero), vx: 0, vz: 2, life: 1 });
      f.parry();
      assert.match(f.groupHint(false)!, /exposed/);
      route(f, 1);
      assert.equal(f.run.kills, 1);
      assert.equal(f.formation.members.length, 2);
      continue;
    }
    assert.equal(f.formation.members.length, 0);
    if (action === "chain") assert.equal(f.arrivals, "");
  }
});
test("an isolated hit teaches Imitation a guard, and reversing the copied path breaks it", () => {
  const f = trial(2);
  route(f, 1);
  assert.ok(f.formation.members.length >= 2);
  const e = f.echoes[0];
  e.time = e.delay - 0.2;
  assert.ok(f.evade(idle));
  until(f, () => e.fired);
  assert.equal(f.formation.members.length, 0);
});
test("the Silent Choir's gold cross can be silenced with the same reversal", () => {
  const f = trial(7);
  route(f, 2);
  const e = f.echoes[0];
  f.crossfire();
  e.time = e.delay - 0.2;
  assert.ok(f.evade(idle));
  until(f, () => e.fired);
  assert.equal(f.rifts.length, 0);
});
test("a quick cut leaves Stormcoil a second crown, and the next beam can be parried", () => {
  const f = trial(1);
  f.units = [];
  f.wave = f.waves.length - 1;
  f.spawn();
  const w = f.storm!;
  w.head.hp = 10;
  w.rage = true;
  w.interrupt(f);
  route(f, 1);
  assert.equal(w.head.hp, 4);
  assert.ok(w.shielded);
  until(f, () => f.canParry);
  f.parry();
  assert.ok(w.exposed);
  route(f, 1);
  assert.equal(w.head.hp, 0);
});

// Compare known input schedules on the same seed. The blind player keeps
// the exact 200 ms alternating parry/cut, 1 s Burst and 1.2 s dash cadence.
function run(stage: number, read: boolean, seed = 35) {
  const f = trial(stage, seed);
  let red = 0,
    gold = 0,
    held = 0,
    release = 0,
    next = 0;
  const dodge = () =>
    f.evade({ x: f.hero.x + (f.hero.x < 0 ? 4 : -4), z: f.hero.z + (f.hero.z < 0 ? 4 : -4) });
  for (let tick = 0; tick < 48 * 120 && f.result === "fight"; tick++) {
    if (!read) {
      if (tick % 24 === 0) f.parry();
      if (tick % 24 === 12) f.quick();
      if (tick % 120 === 0) f.burst();
      if (tick % 144 === 13) dodge();
    } else {
      gold = f.canParry ? gold + 1 : 0;
      red = f.danger ? red + 1 : 0;
      if (gold === 22) f.parry();
      if (red === 22 || f.echoes.some((e) => f.canReverse(e) && e.delay - e.time < 0.125))
        dodge();
      if (
        tick >= next &&
        !held &&
        !f.dash &&
        !f.buffered &&
        (!f.rival || f.rival.stun) &&
        !f.warning
      ) {
        if (f.run.charge >= f.cost && (!f.storm || f.storm.charge > 0)) f.burst();
        else if (f.units.length) {
          const n = f.storm
            ? f.storm.exposed
              ? 1
              : 2
            : f.rival
              ? 1
              : Math.min(f.capacity, f.units.length);
          f.begin();
          f.auto(idle);
          held = 1;
          release =
            tick + ((f.throne && f.combo === 2) || f.storm?.exposed ? 48 : 10) + 28 * (n - 1);
        }
        next = tick + 24;
      }
      if (held && held % 27 === 0 && !f.drawTime) f.auto(idle);
      if (held && (tick >= release || !f.focus)) {
        f.release();
        held = 0;
      }
      if (held) held++;
    }
    f.tick(interval, idle);
    f.events.length = 0;
  }
  return f;
}
test("a deliberate opening beats a blind clear, and the same reads outscore blind input on Warden", () => {
  for (const stage of [0, 9]) {
    const blind = run(stage, false),
      read = run(stage, true);
    assert.equal(read.result, "clear");
    assert.equal(read.damageTaken, 0);
    if (stage === 0) assert.equal(blind.result, "clear");
    assert.ok(read.run.score > blind.run.score);
  }
});
test("chains and cue timing reliably clear groups where repeating every action struggles", () => {
  for (const stage of [1, 2, 3, 5, 7]) {
    let blindWins = 0;
    for (let seed = 1; seed <= 6; seed++) {
      if (run(stage, false, seed).result === "clear") blindWins++;
      assert.equal(run(stage, true, seed).result, "clear", "trial " + (stage + 1));
    }
    assert.ok(blindWins < 4, "trial " + (stage + 1));
  }
});
