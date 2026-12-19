import { test } from "node:test";
import assert from "node:assert/strict";
import { Group, Vector3 } from "three";
import { Parts } from "./models.ts";
import { sunblade } from "./architect.ts";
import { gauntlet, gripMorph, claspHilt } from "./mudra.ts";

function make(s: number) {
  const hand = new Group();
  const pack = new Parts();
  gauntlet(pack, s);
  const n = pack.pieces[0].attributes.position.count;
  sunblade(pack, new Parts());
  const glove = pack.mesh();
  glove.name = "gauntlet";
  hand.add(glove);
  gripMorph(glove, s);
  const weights = glove.morphTargetInfluences!;
  return { hand, glove, n, weights };
}

test("both grip studies turn and tighten around a stationary sunblade", () => {
  for (const side of [-1, 1]) {
    const { hand, glove, n, weights } = make(side);
    const pos = glove.geometry.attributes.position;
    const out = new Vector3(),
      ref = new Vector3();
    assert.equal(weights.length, 6);
    let excursion = 0;
    for (let step = 0; step < 16; step++) {
      hand.rotation.set(step * 0.07, 0, -step * 0.31);
      claspHilt(hand, weights, step / 15, 1 / 60);
      for (let i = 0; i < pos.count; i++) {
        glove.getVertexPosition(i, out);
        ref.fromBufferAttribute(pos, i);
        if (i < n) excursion = Math.max(excursion, out.distanceTo(ref));
        else
          assert.ok(
            out.applyQuaternion(glove.quaternion).distanceTo(ref) < 1e-6,
            "the blade moved under wrist roll",
          );
      }
    }
    assert.ok(excursion > 0.04 && excursion < 0.2);
    assert.ok(weights[1] > 0.75);
  }
});
test("shared sculpts retain independent grip pressure and hold their pose in hitstop", () => {
  const one = make(-1),
    two = make(-1);
  assert.equal(one.glove.geometry, two.glove.geometry);
  assert.notEqual(one.weights, two.weights);
  claspHilt(one.hand, one.weights, 1, 1 / 60);
  claspHilt(two.hand, two.weights, 0, 1 / 60);
  assert.equal(one.weights[1], 1);
  assert.equal(two.weights[1], 0);
  const snapshot = one.weights.slice();
  claspHilt(one.hand, one.weights, 0, 0);
  assert.deepEqual(one.weights, snapshot);
});
