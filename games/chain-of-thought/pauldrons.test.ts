import { test } from "node:test";
import assert from "node:assert/strict";
import { kote } from "./kote.ts";
import { shoulder, bracer } from "./lacquer.ts";
import { Parts } from "./models.ts";
import { pauldrons } from "./pauldrons.ts";
import { sculpture } from "./sculpt.ts";

test("shoulder and forearm sculpts retain watertight surfaces and winding after packing", () => {
  for (const model of [...Object.values(pauldrons), ...Object.values(kote)]) {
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

test("the elbow tip moves under the outer guard while the inner edge clears the crook", () => {
  for (const fox of [false, true]) {
    const suit = {
      fox,
      hero: !fox,
      guard: false,
      god: false,
      mirror: false,
      trim: 0xdbc04d,
      shell: 0x331524,
      silk: 0xb52132,
    };
    const halves = [-1, 1].map((s) => {
      const p = new Parts();
      bracer(p, suit, s);
      assert.equal(p.pieces[0].userData.tissue, "lower");
      const guards = p.pieces.slice(1);
      assert.equal(guards.length, 7);
      let inner = Infinity,
        outer = Infinity,
        wrist = 0;
      for (const g of guards) {
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const z = pos.getZ(i),
            distance = -pos.getY(i);
          if (z > 0.07) inner = Math.min(inner, distance);
          if (s * pos.getX(i) > 0.08) outer = Math.min(outer, distance);
          wrist = Math.max(wrist, distance);
        }
      }
      assert.ok(outer > 0.04 && inner > outer + 0.055, "leave the flexor side free");
      assert.ok(wrist > 0.3 && wrist < 0.36, "leave room for wrist roll");
      return guards;
    });
    for (const [k, left] of halves[0].entries()) {
      const a = left.attributes.position,
        b = halves[1][k].attributes.position;
      for (let i = 0; i < a.count; i++) {
        assert.ok(a.getX(i) === -b.getX(i) && a.getY(i) === b.getY(i) && a.getZ(i) === b.getZ(i));
      }
    }
  }
});
