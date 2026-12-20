import { test } from "node:test";
import assert from "node:assert/strict";
import { Fight, start } from "./combat.ts";
import { interval } from "./clock.ts";
import { duelHint } from "./rhythm.ts";
import { obstruction } from "./dragon.ts";
import { Vector3 } from "three";

const views = [
    { x: 9, z: 5.48 },
    { x: 3.9, z: 7.4 },
  ],
  still = { x: 0, z: 0 };

function tempest(bounds = views[0], assist = false) {
  return new Fight({ ...start(assist, false, 35), stage: 1, duel: true }, bounds);
}

function until(f: Fight, condition: () => boolean) {
  for (let i = 0; i < 900 && !condition(); i++) f.tick(interval, still);
  assert.ok(condition());
}

function cut(f: Fight, side: number, links: number) {
  f.begin();
  for (let i = 0; i < links; i++) f.auto({ x: side, z: 0 });
  f.release();
  until(f, () => !f.dash && !f.buffered);
}

test("Stormcoil locks the spent conductor and rewards a directed switch on either screen", () => {
  for (const bounds of views) {
    const f = tempest(bounds),
      w = f.storm!;
    cut(f, 0, 2);
    assert.equal(w.head.hp, 33);
    assert.equal(w.side, "right");
    assert.match(duelHint(f, false)!, /right/);
    assert.match(duelHint(f, true)!, /slide right/);
    cut(f, 0, 3);
    assert.equal(w.head.hp, 33);
    cut(f, 1, 2);
    assert.equal(w.head.hp, 28);
    assert.equal(w.side, "left");
    const story = tempest(bounds, true);
    cut(story, 0, 2);
    cut(story, 0, 2);
    assert.equal(story.storm!.head.hp, 30);
  }
});

test("two blind hold/release cadences cannot race the dragon without responding to it", () => {
  for (const bounds of views)
    for (const held of [37, 57]) {
      const f = tempest(bounds);
      let down = false,
        next = 0;
      for (let i = 0; i < 60 * 40 && f.result === "fight"; i++) {
        const cycle = i % (held + 8);
        if (!cycle) {
          if (f.dash || f.buffered) f.quick();
          else {
            f.begin();
            f.auto(still);
            down = true;
            next = i + 13.5;
          }
        }
        if (cycle === held) {
          f.release();
          down = false;
        }
        if (down && f.focus && !f.drawTime && i > next) {
          f.auto(still);
          next += 13.5;
        }
        f.tick(interval, still);
        f.tick(interval, still);
        if (!f.focus) down = false;
      }
      assert.equal(f.run.life, 0);
      assert.equal(f.storm!.head.hp, 33);
    }
});

test("the second shield flips the required conductor and rejects a repeated entry", () => {
  for (const bounds of views)
    for (const repeat of [true, false]) {
      const f = tempest(bounds),
        w = f.storm!;
      w.rage = w.shielded = true;
      w.head.hp = 18;
      until(f, () => w.groundable);
      cut(f, 1, 3);
      assert.equal(w.circuits, 1);
      assert.equal(w.head.hp, 9);
      assert.equal(w.side, "left");
      until(f, () => f.danger);
      // Take the bite here. Dodging it would already expose the head.
      until(f, () => w.groundable);
      assert.ok(w.interceptTime(f) > 0);
      f.begin();
      for (let i = 0; i < 3; i++) f.auto({ x: repeat ? 1 : -1, z: 0 });
      assert.match(duelHint(f, true)!, repeat ? /Start left/ : /Lift now/);
      const score = f.run.score;
      f.release();
      until(f, () => !f.dash);
      assert.equal(w.circuits, repeat ? 1 : 2);
      assert.equal(w.head.hp, repeat ? 9 : 0);
      if (repeat) assert.equal(f.run.score, score);
    }
});

test("the overload prompt closes when the slash can no longer reach the second orb", () => {
  const f = tempest(),
    w = f.storm!;
  w.rage = w.shielded = true;
  w.head.hp = 18;
  until(f, () => w.charge > 0.91);
  f.begin();
  for (let i = 0; i < 3; i++) f.auto({ x: -1, z: 0 });
  assert.equal(w.interceptTime(f), 0);
  assert.doesNotMatch(duelHint(f, false) ?? "", /Release now/);
  f.release();
  until(f, () => !f.dash);
  assert.equal(w.circuits, 0);
  assert.equal(w.head.hp, 18);
});

test("a conductor fades along the actual camera ray, preserving off-axis and rear orbs", () => {
  const eye = new Vector3(0, 4, 6),
    spine = new Vector3(0, 1, 0);
  assert.equal(obstruction(eye, spine, new Vector3(0, 2, 2)), 1);
  assert.equal(obstruction(eye, spine, new Vector3(2, 2, 2)), 0);
  assert.equal(obstruction(eye, spine, new Vector3(0, 0, -2)), 0);
  const fade = obstruction(eye, spine, new Vector3(0.72, 2, 2));
  assert.ok(fade > 0 && fade < 1);
});

test("the Choir bell silences the cross once, only on an actual linked final hit", () => {
  for (const route of ["first", "last", "solo", "burst"]) {
    const f = new Fight({ ...start(false, false, 35), stage: 7 }, views[0]);
    assert.equal(f.formation.bell, undefined);
    f.units = [];
    f.spawn();
    const bell = f.formation.bell!;
    const other = f.formation.members.find((u) => u !== bell)!;
    f.crossfire();
    if (route === "burst") {
      f.run.charge = 8;
      f.burst();
      assert.ok(f.rifts.length);
      continue;
    }
    f.begin();
    if (route === "last") {
      f.mark(other.id);
      const x = bell.x - other.x,
        z = bell.z - other.z,
        d = Math.hypot(x, z);
      f.auto({ x: x / d, z: z / d });
      assert.equal(f.formation.rings(f), true);
      assert.match(f.groupHint(true)!, /Lift to silence/);
    } else {
      f.mark(bell.id);
      if (route === "first") f.mark(other.id);
      assert.equal(f.formation.rings(f), false);
    }
    f.release();
    until(f, () => !f.dash);
    if (route === "last") {
      assert.equal(f.rifts.length, 0);
      assert.ok(f.run.score >= 900);
      const before = f.run.score;
      f.formation.finish(f, bell);
      assert.equal(f.run.score, before);
    } else {
      assert.ok(f.rifts.length);
      assert.equal(f.formation.bell, bell);
    }
  }
});
