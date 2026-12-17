import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { checkpoint, fits, indexIn } from "./checkpoint.ts";

function browser(t: TestContext, initial: string | null = null) {
  const document = Object.assign(new EventTarget(), { hidden: false });
  let tick = () => {};
  const window = Object.assign(new EventTarget(), {
    setInterval(callback: () => void) {
      tick = callback;
    },
  });
  const values = new Map<string, string>();
  let writes = 0;
  if (initial) values.set("arcade:resume:1:test", initial);
  const localStorage = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem(k: string, s: string) {
      values.set(k, s);
      writes++;
    },
    removeItem(k: string) {
      values.delete(k);
      writes++;
    },
  };
  for (const [name, value] of Object.entries({ window, document, localStorage })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (before) Object.defineProperty(globalThis, name, before);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  return {
    document,
    window,
    localStorage,
    tick: () => tick(),
    value: () => localStorage.getItem("arcade:resume:1:test"),
    writes: () => writes,
  };
}

test("resume saves on the timer, app switch and page exit and preserves safe points", (t) => {
  const b = browser(t, '{"stage":2}');
  let state: { stage: number } | null | undefined = { stage: 2 };
  const session = checkpoint("test", () => state);
  assert.deepEqual(session.initial, state);
  b.tick();
  assert.equal(b.writes(), 0);
  state = { stage: 3 };
  b.tick();
  assert.equal(b.value(), '{"stage":3}');
  state = { stage: 4 };
  b.document.hidden = true;
  b.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(b.value(), '{"stage":4}');
  state = undefined;
  session.save();
  assert.equal(b.writes(), 2);
  state = { stage: 5 };
  b.tick();
  assert.equal(b.writes(), 2);
  b.window.dispatchEvent(new Event("pagehide"));
  assert.equal(b.value(), '{"stage":5}');
  state = null;
  session.save();
  assert.equal(b.value(), null);
});

test("an older tab cannot replace another tab's progress", (t) => {
  const b = browser(t);
  let stage: number | null = 2;
  const older = checkpoint("test", () => stage);
  checkpoint("test", () => 4).save();
  older.save();
  stage = null;
  older.save();
  assert.equal(b.value(), "4");
});

test("invalid snapshots are ignored, and quota errors do not lose the last good save", (t) => {
  const b = browser(t, '{"__proto__":{"polluted":true}}');
  const session = checkpoint("test", () => 1);
  assert.equal(session.initial, undefined);
  session.save();
  assert.equal(b.value(), "1");
  b.localStorage.setItem = () => {
    throw new Error("full");
  };
  checkpoint("test", () => 2).save();
  assert.equal(b.value(), "1");
  b.localStorage.getItem = () => {
    throw new Error("blocked");
  };
  const blocked = checkpoint("test", () => 3);
  assert.equal(blocked.initial, undefined);
  blocked.save();
});
test("reject invalid indices and missing or mistyped simulation fields", () => {
  const model = { p: { x: 0, y: 0 }, waves: [] };
  assert.ok(fits({ p: { x: 4, y: 2 }, waves: [1] }, model));
  assert.ok(!fits({ p: { x: 0 }, waves: [] }, model));
  assert.ok(!fits({ p: { x: 0, y: "two" }, waves: [] }, model));
  for (const index of [-1, 2, 0.5, "0", null]) assert.ok(!indexIn(index, [1, 2]));
  assert.ok(indexIn(0, [1, 2]));
});
