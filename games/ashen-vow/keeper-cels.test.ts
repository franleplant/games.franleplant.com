import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { bossNames, battle, canCast, type Enemy } from "./sim.ts";
import { encounter, promptFor } from "./prompts.ts";
import {
  keeperCells,
  keeperCel,
  keeperFrames,
  fallenKeeperCel,
} from "./keeper-cels.ts";

test("Each keeper has its own non-overlapping frames inside the transparent atlas", () => {
  const atlas = readFileSync(new URL("keeper-cels.webp", import.meta.url));
  assert.equal(atlas.toString("ascii", 8, 16), "WEBPVP8X");
  assert.ok(atlas[20] & 16, "alpha channel");
  const width = atlas.readUIntLE(24, 3) + 1;
  const height = atlas.readUIntLE(27, 3) + 1;
  assert.equal(keeperCells.length, bossNames.length * keeperFrames);
  for (const [index, [x, y, w, h]] of keeperCells.entries()) {
    assert.ok(
      x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height,
    );
    for (const [a, b, c, d] of keeperCells.slice(0, index)) {
      assert.ok(a + c <= x || b + d <= y || x + w <= a || y + h <= b);
    }
  }
});

test("Canvas keepers animate real trial windups, contact, openings and collapse", () => {
  const game = battle(readFileSync(new URL("engine.wasm", import.meta.url)));
  const all = new Set<number>();
  for (const [id, name] of bossNames.entries()) {
    game.startTrial(id);
    const frames = new Set<number>();
    let prev: Enemy | undefined;
    for (let tick = 0; tick < 720; tick++) {
      // A keeper only opens up to the right counter, and its blows only land
      // without one. Follow the cues first, then stand still.
      if (tick === 360) game.startTrial(id);
      const s = game.read();
      const { slot = -1 } = promptFor(s, encounter(s.enemies));
      game.advance(tick < 360 && canCast(s, slot) ? slot : -1);
      const e = game.read().enemies.find((e) => e.kind === 6);
      if (!e) continue;
      const walk = !prev || prev.x > e.x;
      const frame = keeperCel(e, tick / 30, 0.5, 1, 1, walk, false);
      frames.add(frame);
      all.add(frame);
      assert.equal(fallenKeeperCel(frame, 0.02), frame, "hold impact pose");
      if (e.open && !e.tell && !e.retreat) assert.equal(frame, 9, "exposed");
      if (e.shot >= 0 && !e.open && !e.stun)
        assert.equal(frame, 8, "cast release");
      prev = e;
    }
    assert.ok(frames.size >= 5, name);
  }
  all.add(fallenKeeperCel(0, 0.17));
  all.add(fallenKeeperCel(0, 0.47));
  assert.deepEqual(
    all,
    new Set(Array.from({ length: keeperFrames }, (_, i) => i)),
  );
});
