import { test } from "node:test";
import assert from "node:assert/strict";
import { shoulder } from "./lacquer.ts";
import { Parts } from "./models.ts";
import { pauldrons } from "./pauldrons.ts";
import { sculpture } from "./sculpt.ts";

test("both shoulder sculpts retain watertight surfaces and winding after packing", () => {
  for (const model of Object.values(pauldrons)) {
    for (const [name, data] of Object.entries(model)) {
      const g = sculpture(data);
      const n = g.attributes.position.count;
      assert.ok(n > 100, name);
      assert.ok(
        g.attributes.position.array.every((v) => Number.isFinite(v) && Math.abs(v) < 0.5),
        name,
      );
      const edges = new Set<number>();
      const ix = g.index!.array;
      for (let i = 0; i < ix.length; i++) {
        const a = ix[i],
          b = ix[i % 3 === 2 ? i - 2 : i + 1];
        assert.ok(a !== b && !edges.has(a * n + b), name);
        edges.add(a * n + b);
      }
      for (const edge of edges) {
        assert.ok(edges.has((edge % n) * n + Math.floor(edge / n)), name);
      }
    }
  }
});

test("both sides keep the soft welt and batting independent of the hard shell", () => {
  for (const fox of [true, false]) {
    for (const s of [-1, 1]) {
      const p = new Parts();
      shoulder(p, s, {
        hero: !fox,
        fox,
        guard: false,
        god: false,
        mirror: false,
        shell: 0x232737,
        silk: 0xbf3341,
        trim: 0xf52433,
      });
      const plates = p.pieces.filter((g) => !g.userData.tissue);
      assert.deepEqual(
        plates.map((g) => !!g.userData.padding),
        [true, true, false, false, false, false, false],
      );
    }
  }
});
