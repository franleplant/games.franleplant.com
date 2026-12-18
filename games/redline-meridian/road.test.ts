import { strict as assert } from "node:assert";
import test from "node:test";
import { book } from "./story.ts";
import {
  Road,
  clamp,
  coalition,
  decide,
  depart,
  fresh,
  idle,
  recover,
  upgrade,
  valid,
  votes,
} from "./road.ts";
import { conversation } from "./ui.ts";

const dt = 1 / 90;

function drive(r: Road) {
  let i = idle();
  for (let n = 0; n < dt ** -1 * 100 && r.result === "live"; n++) {
    if (n % 18 === 0) {
      i = {
        ...idle(),
        fire: true,
        throttle: true,
        boost: r.leg.job === "race",
        pulse: r.actors.length > 0,
      };
      const arch = r.props.find((p) => p.kind === "arch" && p.s > r.s + 1);
      const threat = r.actors.find(
        (a) =>
          a.fire < 0.65 &&
          !a.stun &&
          a.type !== "torch" &&
          Math.abs(a.aim - r.x) < 3.4,
      );
      const ramp = r.props.find((p) => p.kind === "ramp" && p.s > r.s + 2);
      const target = r.target;
      const dest =
        arch && arch.s - r.s < 142
          ? arch.x
          : threat
            ? threat.aim > 0
              ? -5
              : 5
            : target
              ? r.shield(target)
                ? target.x > 0
                  ? -7
                  : 7
                : target.x
              : ramp && ramp.s - r.s < 115
                ? ramp.x
                : 0;
      i.turn = clamp((dest - r.x) * 0.39, -1, 1);
    }
    r.step(dt, i);
    i.pulse = false;
  }
  assert.equal(r.result, "won", r.leg.name + " " + r.reason);
}

for (const story of [false, true]) {
  for (const pick of [0, 1]) {
    test(
      (story ? "Story" : "Driver") +
        " campaign, route " +
        pick +
        " from impound to the final vote",
      () => {
        const d = fresh(story);
        assert(valid(d));
        for (let j = 0; j < book.length * 3; j++) {
          assert.equal(d.index, j);
          if (j % 3 === 0) {
            assert.equal(d.phase, "intro");
            assert(conversation(d).length >= 3);
            d.phase = "drive";
          }
          assert.equal(d.phase, "drive");
          const road = new Road(d);
          drive(road);
          road.settle();
          road.settle();
          assert.equal(d.report.length, j + 1);
          for (const slot of [0, 3, 2, 1]) upgrade(d, slot);
          assert(valid(d));
          depart(d);
          assert(valid(d));
          if (j % 3 === 2) {
            assert.equal(d.phase, "choice");
            assert(conversation(d).length >= 3);
            const wallet: number = d.money;
            if (j === 17) {
              coalition(d);
              if (pick === 1) {
                assert.equal(d.ending, -1);
                decide(d, 1);
              }
            } else decide(d, pick);
            if (j === 2 && pick === 1) assert.equal(d.money, wallet + 8);
          }
          assert(valid(d));
        }
        assert.equal(votes(d), pick === 0 ? 5 : 0);
        assert.equal(d.ending, pick === 0 ? 2 : 1);
        assert.equal(d.phase, "end");
        assert(conversation(d).length > 3);
      },
    );
  }
}

test("each tape signal guides the car into the pickup zone and clears on a hit or miss", () => {
  for (let index = 0; index < book.length * 3; index++) {
    const r = new Road({ ...fresh(), index });
    const tape = r.props.find((p) => p.kind === "tape")!;
    assert.equal(r.tapeSignal?.progress, tape.s / r.length);
    r.s = tape.s - 159.5;
    assert.equal(r.tapeSignal?.distance, 160);
    assert.equal(r.tapeSignal?.aligned, false);
    assert.equal(r.tapeSignal?.direction, tape.x < 0 ? "LEFT" : "RIGHT");
    const miss = new Road(r.save);
    miss.s = tape.s + 1;
    assert.equal(miss.tapeSignal, undefined);
    r.s = tape.s - 0.01;
    r.x = tape.x;
    assert.ok(r.tapeSignal?.aligned);
    r.step(dt, idle());
    assert.ok(r.tape);
    assert.equal(r.tapeSignal, undefined);
  }
});

test("driving straight while firing loses tanker missions and misses relays", () => {
  for (const index of [1, 4, 5, 7, 9, 10, 13, 15, 16]) {
    const d = fresh();
    d.index = index;
    const r = new Road(d);
    for (let i = 0; i < 7000 && r.result === "live"; i++)
      r.step(dt, { ...idle(), fire: true, throttle: true });
    assert.equal(r.result, "lost", r.leg.name);
  }
});

test("drifting stores a free turbo and keeping the brakes down cancels it", () => {
  const r = new Road(fresh());
  for (let n = 0; n < 41; n++) r.step(dt, { ...idle(), turn: 1, brake: true });
  r.step(dt, idle());
  assert(r.airBoost > 0);
  for (let n = 0; n < 400; n++) {
    r.step(dt, { ...idle(), turn: 1, brake: true });
    assert(!r.boosted);
  }
  assert.equal(r.speed, 0);
});
test("a ramp launches the car and gives turbo on landing", () => {
  const r = new Road(fresh());
  r.collect(r.props.find((p) => p.kind === "ramp")!);
  for (let n = 0; n < 40; n++) r.step(dt, idle());
  assert(r.y > 3);
  for (let n = 0; n < 65; n++) r.step(dt, idle());
  assert.equal(r.y, 0);
  assert(r.airBoost > 0.8);
});

test("a pulse restores tank armor and a stunned gun gives a fresh warning", () => {
  const r = new Road(fresh());
  r.spawn("bailiff", 0, true);
  const a = r.actors[0];
  r.charge = 100;
  r.tank = 20;
  a.s = 55;
  r.weapons(dt, { ...idle(), pulse: true });
  assert(a.stun > 0 && r.tank > 20);
  assert.equal(r.charge, 0);
  let warned = false;
  for (let i = 0; i < 540; i++) {
    r.events = [];
    r.advanceAI(dt, a);
    if (r.events.some((e) => e.action === "warn")) warned = true;
    if (r.events.some((e) => e.action === "shot")) {
      assert(warned);
      return;
    }
  }
  assert.fail("No return shot");
});

test("reload preserves the road exactly and rejects broken snapshots", () => {
  const d = fresh();
  d.phase = "drive";
  const r = new Road(d);
  for (let j = 0; j < 825; j++) r.step(dt, idle());
  const snapshot = JSON.parse(JSON.stringify(r.snapshot()));
  assert(snapshot.actors.length > 0);
  const copy = recover(snapshot, d);
  assert(copy);
  for (let j = 0; j < 125; j++) {
    const i = { ...idle(), fire: true, turn: 1 };
    r.step(dt, i);
    copy.step(dt, i);
  }
  assert.deepEqual(copy.snapshot(), r.snapshot());
  snapshot.actors[0].type = "broken";
  assert(!recover(snapshot, d));
  assert(!valid({ ...d, phase: "end" }));
  assert(!valid({ ...d, index: 8 }));
  assert(!valid({ ...d, upgrades: [-1, 0, 0, 0] }));
});

test("the coalition needs four votes and both ordinary endings remain available", () => {
  const d = fresh();
  d.phase = "choice";
  d.index = 17;
  d.choices = [0, 1, 1, 0, 0];
  coalition(d);
  assert.equal(d.ending, -1);
  for (const value of [0, 1]) {
    const copy = structuredClone(d);
    decide(copy, value);
    assert.equal(copy.ending, value);
    assert(conversation(copy).length >= 4);
  }
  d.choices[1] = 0;
  coalition(d);
  assert.equal(d.ending, 2);
});

test("the roll-in stops without throttle and straight-line firing cannot clear Driver", () => {
  for (const story of [false, true]) {
    const r = new Road(fresh(story));
    for (let n = 0; n < 900; n++) r.step(dt, idle());
    assert.equal(r.engaged, false);
    assert.equal(r.speed, 0);
    assert(r.s < 260);
  }
  const r = new Road(fresh());
  for (let n = 0; n < 3600 && r.result === "live"; n++)
    r.step(dt, { ...idle(), throttle: r.t > 1.7, fire: r.t > 1.7 });
  assert.equal(r.result, "lost");
});
test("both opening routes beat the roadblock and charge a Deadeye in the first six seconds", () => {
  for (const lane of [-5, 5]) {
    const r = new Road(fresh());
    for (let n = 0; n < 600 && r.s < 258; n++) {
      r.step(
        dt,
        r.t < 1.7
          ? idle()
          : {
              ...idle(),
              turn: clamp((lane - r.x) * 0.42, -1, 1),
              fire: true,
              throttle: true,
            },
      );
    }
    assert(r.s >= 258 && r.speed > 50);
    assert.equal(r.shots, 1);
    assert.equal(r.jumps, lane === -5 ? 1 : 0);
    assert.equal(r.boosted, lane === 5);
  }
});
test("a hit on a barricade seam slows the car only once", () => {
  const r = new Road(fresh());
  r.x = 2.4;
  r.s = 252.92;
  r.speed = 50;
  r.t = 6;
  r.step(dt, { ...idle(), throttle: true });
  assert(r.speed > 26 && r.speed < 28);
  assert.equal(r.events.filter((e) => e.action === "boom").length, 1);
});
test("a last-second pulse reverses a shot without charge, but premature taps lock the counter", () => {
  const r = new Road(fresh());
  r.spawn("bailiff", 0, true);
  const a = r.actors[0];
  a.s = 31;
  r.charge = 0;
  a.fire = 0.51;
  assert(!r.counter);
  r.firePulse();
  assert.equal(a.hp, a.max);
  a.fire = 0.32;
  assert(!r.counter);
  r.parryCooldown = 0;
  assert(r.counter);
  r.firePulse();
  assert.equal(r.counters, 1);
  assert(a.stun > 0 && a.hp < a.max);
  assert(r.charge > 0 && r.focusTime > 0);
});
test("drafting stores a piercing shot that hits every car in the lane", () => {
  const r = new Road(fresh());
  for (const [x, s] of [
    [0, 26],
    [0.6, 42],
    [6, 31],
  ]) {
    r.spawn("miner", x, false);
    r.actors.at(-1)!.s = s;
  }
  r.speed = 44;
  for (let n = 0; n < 100; n++) r.weapons(dt, idle());
  assert.equal(r.draft, 1);
  r.weapons(dt, { ...idle(), fire: true });
  assert.equal(r.kills, 2);
  assert.equal(r.draft, 0);
  assert.equal(r.actors.at(-1)!.hp, r.actors.at(-1)!.max);
  assert(r.events.some((e) => e.action === "pierce"));
});
test("boost cuts the guns, closes the gap and rams a hunter", () => {
  const r = new Road({ ...fresh(), index: 1 });
  r.x = 6;
  r.speed = 47;
  r.t = 4;
  r.spawn("torch", 6, false);
  r.wave = 1;
  const a = r.actors[0];
  a.s = 24;
  for (let n = 0; n < 90 && a.hp > 0; n++) {
    r.step(dt, {
      ...idle(),
      boost: true,
      fire: true,
      turn: clamp((a.x - r.x) * 0.44, -1, 1),
    });
    assert.equal(r.heat, 0);
  }
  assert.equal(r.rams, 1);
  assert.equal(a.hp, 0);
});
test("Rescue patches both cars and the Pursuit tune boosts top speed at the cost of heat", () => {
  const kit = new Road({ ...fresh(), tune: 2 });
  kit.charge = 100;
  kit.hp = kit.tank = 16;
  kit.firePulse();
  assert(kit.hp > 16 && kit.tank > 16);
  const [stock, pursuit] = [0, 1].map((tune) => {
    const r = new Road({ ...fresh(), tune });
    r.t = 3;
    r.speed = 54;
    r.spawn("bailiff", 0, true);
    r.actors[0].s = 32;
    for (let n = 0; n < 31; n++) {
      r.pilot(dt, { ...idle(), throttle: true });
      r.weapons(dt, { ...idle(), fire: true });
    }
    return r;
  });
  assert(pursuit.speed > stock.speed);
  assert(pursuit.heat > stock.heat);
  assert(!valid({ ...fresh(), tune: 27 }));
});

test("each boss changes the rules of engagement", () => {
  const patrol = (index: number) => {
    const r = new Road({ ...fresh(), index });
    r.spawn(r.leg.boss!, 0, true);
    const a = r.actors[0];
    a.s = 28;
    a.age = 4;
    a.fire = 0.001;
    return { r, a };
  };
  const bailiff = patrol(2);
  for (let n = 0; n < 104; n++) {
    bailiff.r.s += dt * bailiff.r.speed;
    bailiff.r.advanceAI(dt, bailiff.a);
  }
  assert(bailiff.a.ram > 0, "Bailiff closes for a brake check after firing");
  const crawler = patrol(8);
  crawler.r.props = [];
  assert(crawler.r.shield(crawler.a));
  crawler.r.x = 5;
  assert(!crawler.r.shield(crawler.a));
  crawler.a.hp = crawler.a.max * 0.54;
  crawler.r.advanceAI(dt, crawler.a);
  assert.equal(crawler.r.props.filter((p) => p.kind === "mine").length, 3);
  const kite = patrol(14);
  assert(kite.r.shield(kite.a));
  for (let n = 0; n < 32; n++) kite.r.advanceAI(dt, kite.a);
  assert(!kite.r.shield(kite.a), "High Kite comes down after its attack");
  const ash = patrol(17);
  assert(ash.r.shield(ash.a));
  ash.a.hp = ash.a.max * 0.48;
  ash.r.events = [];
  for (let n = 0; n < 165; n++) ash.r.advanceAI(dt, ash.a);
  assert(!ash.r.shield(ash.a));
  assert.equal(ash.r.events.filter((e) => e.action === "shot").length, 3);
  ash.a.hp = ash.a.max * 0.2;
  ash.r.advanceAI(dt, ash.a);
  assert.equal(ash.r.stagePhase, 2);
});
