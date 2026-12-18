import test from "node:test";
import assert from "node:assert/strict";
import { patrol, finishPatrol } from "./patrol.ts";

test("patrol victories count once each UTC day and late results cannot rewind progress", () => {
  let stored: string | null = null;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: (_: string, value: string) => {
        stored = value;
      },
    },
  });
  try {
    const day = 86400000,
      midnight = Date.UTC(2026, 10, 16);
    assert.equal(patrol(midnight - 1).streak, 0);
    finishPatrol(midnight - 1, 90000);
    assert.equal(patrol(midnight).streak, 1);
    assert.equal(patrol(midnight).best, 0);
    finishPatrol(midnight, 99000);
    finishPatrol(midnight + 1, 88000);
    finishPatrol(midnight - 1, 100000);
    assert.equal(patrol(midnight).streak, 2);
    assert.equal(patrol(midnight).best, 99000);
    assert.equal(patrol(midnight + 2 * day).streak, 0);
    assert.equal(finishPatrol(midnight + 2 * day, 196000).streak, 1);
  } finally {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});
