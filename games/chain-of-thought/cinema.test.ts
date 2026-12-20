import { test } from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { BossCamera, DuelCamera, entrance, FinalCut } from "./cinema.ts";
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
test("Crosscut clears the Fox's mane without moving the shot during marking", () => {
  for (const aspect of [960 / 540, 390 / 844]) {
    const f = new Fight({ ...start(), duel: true }, roof);
    const r = f.rival!;
    r.stun = 1;
    r.x = r.z = 0;
    f.hero.x = 2.02;
    f.hero.z = 0.55;
    const lens = new DuelCamera();
    const camera = new PerspectiveCamera(aspect > 1 ? 35 : 49, aspect);
    const aim = new Vector3();
    const frame = () => {
      lens.frame(camera, aim, f, 1 / 60, 0, 0);
      return Math.asin((camera.position.y - aim.y) / camera.position.distanceTo(aim));
    };
    const low = frame();
    let pitch = low;
    const advance = () => {
      f.tick(1 / 60, { x: 0, z: 0 });
      const next = frame();
      assert.ok(Math.abs(next - pitch) < 0.03);
      pitch = next;
    };
    f.begin();
    f.mark(r.id);
    const locked = camera.position.clone();
    for (let i = 0; i < 8; i++) advance();
    assert.deepEqual(camera.position, locked);
    for (let i = 0; i < 12; i++) advance();
    assert.ok(f.drawReady);
    f.release();
    for (let i = 0; i < 10; i++) advance();
    assert.ok(f.crosscut);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    const hat = new Vector3(f.hero.x, 1.9, f.hero.z).project(camera);
    const mask = new Vector3(r.x, 2.05, r.z).project(camera);
    assert.ok(hat.y - mask.y > (aspect > 1 ? 0.25 : 0.13));
    for (let i = 0; i < 40; i++) advance();
    assert.ok(Math.abs(pitch - low) < 1e-6);
  }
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

test("a rear flank stays in front of the Architect's blades on a guard break", () => {
  const f = new Fight({ ...start(), stage: 4, duel: true }, roof);
  const boss = f.boss!;
  const lens = new BossCamera();
  const camera = new PerspectiveCamera(35, 16 / 9);
  const aim = new Vector3();
  const step = () => lens.frame(camera, aim, f, 1 / 60, 0, 0);
  step();
  f.units = [boss];
  f.bossTimer = 2;
  boss.z = -1.42;
  boss.stun = 0.9;
  f.hero.x = 2.23;
  f.hero.z = -2.79;
  for (let i = 0; i < 36; i++) step();
  camera.lookAt(aim);
  camera.updateMatrixWorld();
  const shoulder = new Vector3(f.hero.x, 1.65, f.hero.z).applyMatrix4(camera.matrixWorldInverse);
  const waist = new Vector3(boss.x, 1.65, boss.z).applyMatrix4(camera.matrixWorldInverse);
  assert.ok(shoulder.z - waist.z > 0.5);
  assert.ok(shoulder.x - waist.x > 2.2);
});

test("a close pass in a portrait duel changes shoulders before the next wind-up", () => {
  for (const stage of [6, 9]) {
    const f = new Fight({ ...start(), stage, duel: true }, { x: 3.9, z: 7.4 });
    const lens = new DuelCamera();
    const camera = new PerspectiveCamera(49, 390 / 844);
    const aim = new Vector3();
    const step = () => lens.frame(camera, aim, f, 1 / 60, 0, 0);
    const r = f.rival!;
    r.x = r.z = 0;
    f.hero.x = -1.7;
    f.hero.z = 2;
    step();
    f.begin();
    const held = camera.position.clone();
    f.hero.x = 0.8;
    f.hero.z = 1.04;
    step();
    assert.deepEqual(camera.position, held);
    f.cancelInput();
    for (let i = 0; i < 48; i++) step();
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    const hero = new Vector3(f.hero.x, 2, f.hero.z).project(camera);
    const mask = new Vector3(r.x, 2.12, r.z).project(camera);
    assert.ok(hero.x - mask.x > 0.38, "hat hides the mask");
  }
});

test("the portrait camera separates an aligned duel and holds still for marking", () => {
  const f = new Fight({ ...start(), stage: 4, duel: true }, { x: 3.9, z: 7.4 });
  const boss = f.boss!;
  const lens = new BossCamera();
  const camera = new PerspectiveCamera(49, 390 / 844);
  const aim = new Vector3();
  const frame = () => {
    lens.frame(camera, aim, f, 1 / 60, 0, 0);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
  };
  frame();
  for (const u of f.units) {
    const target = new Vector3(u.x, 1.16, u.z).project(camera);
    assert.ok(Math.abs(target.x) < 0.95 && Math.abs(target.y) < 0.7);
  }
  f.units = [boss];
  f.hero.x = boss.x;
  f.hero.z = boss.z + 2.6;
  for (let i = 0; i < 30; i++) frame();
  const hero = new Vector3(f.hero.x, 2, f.hero.z).project(camera);
  const mask = new Vector3(boss.x, 4.3, boss.z).project(camera);
  assert.ok(Math.abs(hero.x - mask.x) > 0.15);
  // On a flanking cut the Ronin already has a clear profile. Orbiting
  // behind the Architect here puts his backplate in front of the hat.
  f.hero.x = boss.x - 2.6;
  f.hero.z = boss.z;
  for (let i = 0; i < 30; i++) frame();
  assert.ok(Math.abs(camera.position.x - aim.x) < 1);
  // Both flank targets must already be reachable when the summon lands.
  for (let i = 40; i >= 0; i--) {
    f.bossTimer = i / 60;
    frame();
  }
  for (const side of [-1, 1]) {
    const flank = new Vector3(0.87 * f.bounds.x * side, 1.16, -0.45 * side);
    assert.ok(Math.abs(flank.project(camera).x) < 0.94);
  }
  const locked = camera.position.clone();
  const center = aim.clone();
  f.begin();
  f.hero.x += 2;
  frame();
  assert.deepEqual(camera.position, locked);
  assert.deepEqual(aim, center);
});
