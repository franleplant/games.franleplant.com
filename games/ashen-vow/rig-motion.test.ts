import test from "node:test";
import assert from "node:assert/strict";
import { footPath, legAngles } from "./rig-motion.ts";

test("The planted toe stays fixed on the road until take-off", () => {
  for (const distance of [0.61, 0.89, 1.07]) {
    const start = footPath(0, distance);
    for (let i = 0; i <= 35; i++) {
      const phase = i / 100;
      const p = footPath(phase, distance);
      assert.equal(p.y, 0);
      assert.ok(Math.abs(p.x + distance * phase - start.x) < 1e-6);
    }
    assert.ok(footPath(0.69, distance).y > 0.1);
    assert.equal(footPath(1, distance).x, start.x);
  }
});
test("The knee bends behind the leading thigh while both feet keep their pitch", () => {
  for (const x of [-0.19, 0.02, 0.17]) {
    const { thigh, knee, foot } = legAngles(x, 0.31, 0.16);
    assert.ok(knee < 0);
    assert.ok(
      Math.abs(0.22 * Math.sin(thigh) + 0.18 * Math.sin(thigh + knee) - x) <
        1e-6,
    );
    assert.ok(
      Math.abs(0.22 * Math.cos(thigh) + 0.18 * Math.cos(thigh + knee) - 0.31) <
        1e-6,
    );
    assert.ok(Math.abs(thigh + knee + foot - 0.16) < 1e-6);
  }
});
