import assert from "node:assert/strict";
import { test } from "node:test";
import { clips, guides } from "./clips.ts";
import { spanish } from "./route.ts";

test("Each picture has separate English and Spanish audio, with space between cues", () => {
  assert.deepEqual(Object.keys(clips).sort(), Object.keys(spanish).sort());
  const cues = [
    ...Object.values(clips).flatMap((clip) => [clip.en, clip.es]),
    ...Object.values(guides),
  ];
  let end = 0;
  for (const [start, duration] of cues.sort((a, b) => a[0] - b[0])) {
    assert.ok(start >= end + 40);
    assert.ok(duration >= 450 && duration < 4000);
    end = start + duration;
  }
});
