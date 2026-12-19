import { test } from "node:test";
import assert from "node:assert/strict";
import { Scene, SkinnedMesh } from "three";
import { createKitsune, flight, plumes } from "./kitsune.ts";
import { spiritRig } from "./spectral.ts";
import type { OverlayFrame } from "./overlays.ts";

test("guardian stays on the same damage front in landscape, portrait and reduced motion", () => {
  for (const ratio of [0.0049, 0.00966])
    for (const reduced of [true, false]) {
      for (let t = 4; t <= 17; t++) {
        const f = flight(t, ratio, 1, true, reduced);
        const muzzle = f.x + f.size * 0.638;
        const front = (((t - 4) * 700) / 13) * ratio;
        assert.ok(Math.abs(muzzle - front) < 1e-8);
      }
      assert.equal(flight(12, ratio, 1, true, reduced).fan, 1);
      assert.equal(flight(12, ratio, 1, false, reduced).fan, 0);
    }
});
test("nine individually tapered plumes belong to one rig and remain finite through launch and recovery", () => {
  const { root, pose } = createKitsune();
  const meshes: SkinnedMesh[] = [];
  root.traverse((n) => {
    if (n instanceof SkinnedMesh) meshes.push(n);
  });
  assert.equal(meshes.length, 1);
  const { geometry } = meshes[0];
  const dye = geometry.getAttribute("dye");
  const arc = geometry.getAttribute("tuft");
  const tips = new Set<number>();
  for (let i = 0; i < arc.count; i++) {
    assert.ok(arc.getX(i) >= 0 && arc.getX(i) <= 1);
    if (arc.getX(i) === 1) tips.add(Math.floor(dye.getW(i)) - 4);
  }
  assert.equal(tips.size, 9);
  assert.equal(plumes.length, 9);
  for (const k of ["position", "normal"])
    assert.ok(geometry.getAttribute(k).array.every(Number.isFinite));
  for (let t = 0; t < 26; t++) {
    pose(flight(t, 0.008, 2, true, false));
    root.updateMatrixWorld(true);
    root.traverse((n) =>
      assert.ok(n.matrixWorld.elements.every(Number.isFinite)),
    );
  }
});
test("the stage can retire the fox and summon the same object again", () => {
  const scene = new Scene();
  const draw = spiritRig(scene, 0.24, 0.97, false);
  draw();
  assert.equal(scene.children.length, 0);
  const frame = {
    s: { foxTails: 1, foxForm: 0, foxAge: 7, tick: 42 },
    ratio: 0.007,
    t: 42 / 30,
  } as OverlayFrame;
  draw(frame);
  const first = scene.children[0];
  scene.clear();
  draw(frame);
  assert.ok(first?.visible);
  assert.equal(scene.children[0], first);
});
