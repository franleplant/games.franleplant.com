import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cues as radio } from "./games/redline-meridian/cues.ts";
import {
  book,
  pilotSafe,
  recall,
  resolutions,
} from "./games/redline-meridian/story.ts";
import { cues as crew } from "./games/velvet-hour/cues.ts";
import { acts } from "./games/velvet-hour/story.ts";

function checkDialogue(slug: string, cues: typeof radio, lines: string[]) {
  assert.deepEqual(new Set(Object.keys(cues)), new Set(lines));
  const audio = readFileSync(
    new URL(`./games/${slug}/voice.mp3`, import.meta.url),
  );
  let end = 0;
  for (const [line, [start, size]] of Object.entries(cues)) {
    assert.equal(start, end, line);
    assert.ok(size > 0, line);
    assert.equal(audio.toString("ascii", start, start + 3), "ID3", line);
    end = start + size;
  }
  assert.equal(audio.length, end);
}

test("Redline radio, branching conversations and endings have matching audio clips", () => {
  checkDialogue("redline-meridian", radio, [
    ...book.flatMap((c) => [
      ...c.intro.map(([, line]) => line),
      ...c.legs.flatMap((leg) => leg.comms.map(([, , line]) => line)),
      ...c.out.map(([, line]) => line),
      ...(c.picks ?? []).map((p) => p.line[1]),
    ]),
    pilotSafe[1],
    ...recall.flat().map(([, line]) => line),
    ...resolutions.flatMap((r) => r.lines.map(([, line]) => line)),
  ]);
});

test("each Velvet Hour introduction has a clip for every spoken line", () => {
  checkDialogue(
    "velvet-hour",
    crew,
    acts.flatMap((a) => a.lines.map(([, line]) => line)),
  );
});
