import { test } from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { entrance, FinalCut } from "./cinema.ts";
import { dist, Fight, start } from "./combat.ts";

const roof = { x: 9, z: 5.6 };

test("entrances hand the same camera back to combat on tall and wide screens", () => {
  for (const aspect of [0.46, 1.78]) {
    for (const stage of [0, 1, 4]) {
      const fight = new Fight({ ...start(), stage, duel: stage !== 0 }, roof);
      const camera = new PerspectiveCamera(35, aspect);
      const aim = new Vector3();
      for (let i = 0; i <= 100; i++) {
        camera.position.set(0, 12, 14);
        aim.set(0, 1, 0);
        entrance(camera, aim, fight, i / 100);
        assert.ok(camera.position.distanceTo(aim) > 1.3);
        assert.ok(camera.position.y > 0.6);
      }
      assert.deepEqual(camera.position.toArray(), [0, 12, 14]);
      assert.deepEqual(aim.toArray(), [0, 1, 0]);
      assert.equal(fight.time, 0);
      assert.equal(fight.damageTaken, 0);
    }
  }
});

test("a committed third strike against a stunned Fox can push the camera in only once", () => {
  const f = new Fight(start(), roof);
  const r = f.rival!;
  const cut = new FinalCut();
  const frame = 1 / 60;
  r.stun = 1;
  r.hp = 2;
  f.hero.x = r.x - 2;
  f.hero.z = r.z;
  f.combo = 2;
  f.comboTime = 0.71;
  assert.equal(cut.step(f, frame), frame);
  assert.ok(f.quick(r.id));
  for (let i = 0; i < 14; i++) {
    const dt = cut.step(f, frame);
    assert.ok(dt > 0 && dt < frame);
    f.tick(dt, { x: 0, z: 0 });
  }
  assert.equal(cut.weight, 1);
  assert.ok(f.dash);
  cut.time = 1;
  assert.equal(cut.step(f, frame), frame);
  assert.equal(cut.weight, 0);
});
test("the Architect's opening formation leaves room for the six blades", () => {
  for (const bounds of [roof, { x: 3.9, z: 8 }]) {
    const f = new Fight({ ...start(), stage: 4, duel: true }, bounds);
    const boss = f.boss!;
    const minions = f.units.filter((u) => u !== boss);
    assert.equal(minions.length, 3);
    assert.ok(minions.every((u) => dist(u, boss) > 3));
    assert.ok(minions.some((u) => u.x < 0) && minions.some((u) => u.x > 0));
  }
});
