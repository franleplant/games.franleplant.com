import test from "node:test";
import assert from "node:assert/strict";
import { Crossing, step } from "./engine.ts";
import { Design, awards, validDesign, merge, normalize } from "./logbook.ts";
import {
  bar,
  id,
  daily,
  problem,
  routes,
  total,
  workshop,
  type Site,
  type Bar,
} from "./routes.ts";

test("a stale tab cannot erase another tab's bridge or replace its best layout", () => {
  const disk = normalize(null);
  disk.sites[0] = { bars: routes[0].plan, winner: routes[0].plan, best: 16 };
  const stale = normalize(null);
  stale.mute = true;
  const muted = merge(stale, disk, "mute", "");
  assert.equal(muted.mute, true);
  assert.deepEqual(muted.sites[0], disk.sites[0]);
  stale.sites[0] = { bars: [], best: 20, freight: 20 };
  const crossed = merge(stale, muted, "crossing", "0");
  assert.deepEqual(crossed.sites[0], { ...disk.sites[0], freight: 20 });
  assert.deepEqual(merge(stale, crossed, "design", "0").sites[0].bars, []);
});
test("damaged entries are isolated from the other crossings", () => {
  const saved = normalize(
    JSON.parse('{"sites":{"0":{},"1":{"bars":[], "best":34}}}'),
  );
  assert.deepEqual(saved.sites[0].bars, []);
  assert.equal(saved.sites[1].best, 34);
  assert.equal(saved.last, 0);
});
function simulate(site: Site, bars: Bar[], freight = false) {
  const c = new Crossing(site, bars, freight);
  while (!c.finished && c.time < 14) c.tick();
  assert.ok(c.finished, site.name + " did not terminate");
  for (const p of c.points) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  }
  return c;
}
test("all blueprints can be built within budget and withstand both train loads", () => {
  for (const s of routes) {
    const d = new Design(s);
    for (const b of s.plan) {
      assert.deepEqual(d.hint, b);
      assert.equal(d.toggle(b), "", s.name);
    }
    assert.equal(d.hint, undefined);
    assert.ok(d.spent <= s.budget);
    for (const freight of [false, true]) {
      const c = simulate(s, d.bars, freight);
      assert.ok(c.won, s.name + " " + c.reason);
      assert.equal(c.progress, 1);
      assert.ok(c.peak > 0 && c.peakAt > 0);
      assert.ok(c.cars.at(-1)!.x > s.n + 0.5);
    }
    assert.ok(!simulate(s, []).won, s.name + " needs no construction");
  }
});
test("cost targets stay achievable independently of the freight blueprints", () => {
  // Verified lightweight designs. Each item gives endpoint IDs and material.
  const light = [
    "",
    "",
    "49-65p 48-65p 65-66p 49-66p 51-66p 51-67p 66-67p 52-67p",
    "33-48p 34-50p 33-34p 34-51p 52-68p 51-68p 68-69p 52-69p 54-69p",
    "37-52p 32-50s 37-51s 50-66p 51-66p 66-67p 51-67p 52-67p",
    "49-65p 48-65s 50-66p 66-67s 52-68p 53-68s 53-69p 68-69s 54-69s 65-66p 49-66p 50-67p 52-67p 67-68p",
    "34-49p 34-51p 36-51p 36-53p",
    "33-49p 52-68p 54-70p 33-48p 33-34p 34-51p 51-68p 68-69p 52-69p 54-69p 69-70p 55-70p",
    "49-80c 51-80c 52-86c 53-86c",
    "50-84c 51-84c 52-84c 53-84c 54-84c",
    "34-49p 34-51p 36-52p 38-54p 38-53p 38-55p 38-56c",
    "49-80c 50-80c 51-80c 53-88c 54-88c 55-88c",
    "33-49p 35-51p 53-69p 55-71p 33-48p 33-34p 34-35p 35-52p 52-69p 69-70p 53-70p 55-70p 70-71p 56-71p",
    "49-80c 50-80c 55-89c 56-89c",
    "34-49p 34-51p 36-52p 36-53p 38-54p 38-53p 40-58s 40-56p 40-55p 40-57p 38-40c",
    "49-80c 59-92c 50-80c 58-92c 36-52p 36-51p 38-54p 38-53p 38-55p 40-56p 40-57p 36-38s 38-40s",
  ];
  for (const [i, s] of routes.entries()) {
    const design = light[i]
      ? light[i].split(" ").map((str) => {
          const [a, b] = str.slice(0, -1).split("-").map(Number);
          return bar(
            a,
            b,
            str.endsWith("p") ? "pine" : str.endsWith("s") ? "steel" : "cable",
          );
        })
      : s.plan;
    assert.deepEqual(validDesign(s, design), design);
    assert.ok(total(design) <= s.par, s.name);
    assert.ok(simulate(s, design).won, s.name);
  }
});
test("daily seed is stable and reference designs work through a full dispatch cycle", () => {
  for (let i = 20720; i < 20768; i++) {
    const s = daily(i);
    assert.deepEqual(s, daily(i));
    assert.notEqual(s.seed, daily(i + 1).seed);
    assert.deepEqual(validDesign(s, s.plan), s.plan);
    assert.ok(simulate(s, s.plan, true).won, s.tip);
  }
});
test("an unsupported rail tears away and inspection can reproduce its peak force", () => {
  const c = simulate(routes[0], []);
  assert.match(c.reason, /snapped/);
  assert.ok(c.impacts.some((e) => e.kind === "break"));
  const replay = new Crossing(routes[0], []);
  while (replay.time < c.peakAt) replay.tick();
  assert.equal(c.peak, replay.peak);
  assert.ok(c.peak > 1);
  assert.ok(c.time - c.failAt >= 1.65 - step);
});
test("tension-only cables cannot push apart their endpoints", () => {
  const s = workshop(5, 0, 0, 1);
  const c = new Crossing(s, [bar(id(0, 2), id(1, 0), "cable")]);
  const cable = c.links.at(-1)!;
  c.byId[id(1, 0)].y = 0.2;
  c.tick();
  assert.equal(cable.force, 0);
  c.byId[id(1, 0)].y = -0.03;
  c.tick();
  assert.ok(cable.force > 0);
});
test("pontoons respond to the tide while fixed anchors stay put", () => {
  const s = routes[6],
    c = new Crossing(s, s.plan);
  for (let i = 0; i < 360; i++) c.tick();
  assert.notEqual(c.byId[s.floats[0]].y, -1);
  assert.equal(c.byId[id(0, 0)].y, 0);
  assert.equal(c.byId[id(s.n, 0)].x, s.n);
});
test("drawing is reversible, respects limits and keeps the old beam on a rejected upgrade", () => {
  const s = workshop(6, 0, 1, 0);
  const d = new Design({ ...s, budget: 9 });
  const a = id(0, -1),
    b = id(1, 0);
  assert.equal(d.toggle(bar(a, b)), "");
  assert.match(d.toggle(bar(b, a, "steel")), /budget/);
  assert.equal(d.spent, 8);
  assert.match(d.toggle(bar(a, id(2, 0))), /reaches/);
  d.back();
  assert.equal(d.spent, 0);
  d.forward();
  assert.equal(d.spent, 8);
  d.toggle(bar(b, a));
  assert.equal(d.spent, 0);
  d.back();
  assert.equal(d.spent, 8);
  assert.ok(problem(routes[5], bar(id(3, 0), id(3, -1)), []));
  assert.ok(problem(routes[0], bar(a, b, "steel"), []));
  assert.ok(problem(routes[0], bar(id(0, 0), id(1, 0)), []));
});
test("freight, crossing and frugality accumulate across attempts", () => {
  const s = routes[5];
  assert.deepEqual(awards(s), [false, false, false]);
  assert.deepEqual(
    awards(s, { bars: [], best: s.par + 1, freight: s.budget }),
    [true, false, true],
  );
  assert.deepEqual(awards(s, { bars: [], best: s.par, freight: s.budget }), [
    true,
    true,
    true,
  ]);
});

test("workshop designs have unlimited supply and every material available", () => {
  for (const support of [0, 1, 2, 3]) {
    const s = workshop(6, 0, 2, support);
    assert.equal(s.budget, Infinity);
    assert.equal(s.tier, 3);
    const beams = routes[5].plan.map((b) =>
      bar(b.a > 60 ? b.a - 32 : b.a, b.b > 60 ? b.b - 32 : b.b, b.mat),
    );
    assert.deepEqual(validDesign(s, beams), beams);
    assert.ok(simulate(s, beams).won);
  }
});
