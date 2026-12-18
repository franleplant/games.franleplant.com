import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { allLines, bosses, cast, chapters, endings, sectors } from "./story.ts";
import { cues } from "./cues.ts";
import { createSim } from "./sim.ts";
import {
  chapterIndex,
  grade,
  lastChapter,
  missions,
  record,
  save,
  unlocked,
  trails,
  medalCount,
  preference,
  remember,
  stormStart,
} from "./missions.ts";

const wasm = new WebAssembly.Module(
  readFileSync(new URL("./engine.wasm", import.meta.url)),
);

test("every subtitle has one complete, non-overlapping radio clip", () => {
  const audio = readFileSync(new URL("./radio.mp3", import.meta.url));
  assert.equal(allLines.length, 99);
  assert.equal(Object.keys(cues).length, allLines.length);
  let offset = 0;
  for (const [speaker, line] of allLines) {
    assert.ok(cast[speaker]);
    const [start, len] = cues[line];
    assert.equal(start, offset);
    assert.ok(len > 6000);
    assert.equal(audio.toString("ascii", start, start + 3), "ID3");
    offset += len;
  }
  assert.equal(offset, audio.length);
  assert.equal(endings.length, 2);
});

test("chapter menus, maps, guardians, thresholds and exits cover both tours", () => {
  assert.equal(chapters.length, sectors.length * 3);
  assert.equal(missions.length, 3 + chapters.length * 2);
  for (const [i, m] of missions.entries()) {
    const [b, a, s] = m.ranks;
    assert.ok(b > 0 && a > b && s > a);
    assert.deepEqual(
      [0, b, a, s].map((n) => grade(i, n)),
      ["C", "B", "A", "S"],
    );
    const ch = chapters[chapterIndex(i)];
    assert.equal(Boolean(ch), i >= 3);
    if (ch) {
      assert.equal(lastChapter(i), i === 14 || i === 26);
      assert.ok(bosses[ch.boss]);
      assert.ok(ch.sea >= 0 && ch.sea < 6);
      assert.equal(ch.waves.length, ch.tasks.length + 1);
      assert.equal(m.name, ch.name + (i >= stormStart ? " · Storm" : ""));
    }
  }
});
test("local records keep medals across different wins and retain classic scores", () => {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    },
  });
  try {
    data.set("stormline-0", "[268500,245000]");
    assert.equal(record(0).best, 268500);
    data.set("stormline-1", "garbage");
    assert.deepEqual(record(1), { best: 0, clear: 0, flags: 0 });
    const state = createSim(wasm, 1, 3).read();
    assert.equal(unlocked().length, 1);
    save(3, { ...state, status: "won", score: 1000 });
    assert.equal(record(3).flags, 3);
    state.pilots[1].hp = 1;
    save(3, { ...state, status: "lost", score: 500000 });
    assert.equal(record(3).flags, 3);
    save(3, { ...state, status: "won", score: missions[3].ranks[1] });
    assert.deepEqual(record(3), {
      best: 500000,
      clear: missions[3].ranks[1],
      flags: 7,
    });
    assert.equal(record(15).flags, 0);
    assert.equal(unlocked().length, 2);
    state.pilots[1].hp = 5;
    for (let i = 4; i < missions.length; i++)
      save(i, { ...state, status: "won", score: missions[i].ranks[2] });
    assert.equal(medalCount(), 72);
    assert.deepEqual(unlocked(), trails);
    remember("fighter", 5);
    assert.equal(preference("fighter", 0, 5), 5);
    remember("fighter", 6);
    assert.equal(preference("fighter", 0, 5), 0);
  } finally {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});
