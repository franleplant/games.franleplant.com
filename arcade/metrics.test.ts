import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { milestone, sourceFor, validCounter } from "./metrics.ts";
import { trafficQuery, returnQuery } from "./report.ts";
import worker from "./worker.ts";

test("source labels keep share tags but drop custom strings and room details", () => {
  const root = "https://games.franleplant.com/";
  assert.equal(sourceFor(new URL(root + "daily/?utm_source=share"), ""), "share");
  assert.equal(sourceFor(new URL(root + "bump-bay/?room=SECRET"), ""), "share");
  assert.equal(
    sourceFor(new URL(root + "?utm_source=someone"), root + "daily/?day=secret"),
    "daily",
  );
  assert.equal(sourceFor(new URL(root), "https://dailygamesatlas.com/games"), "atlas");
  assert.equal(sourceFor(new URL(root), "https://dles.gg/"), "dles");
  assert.equal(sourceFor(new URL(root), "https://www.todaysdailies.com/"), "todaysdailies");
  assert.equal(sourceFor(new URL(root), "https://dlegameshub.com/"), "dlegameshub");
  assert.equal(sourceFor(new URL(root), "https://unknown.site/secret"), "other");
  assert.equal(validCounter("correo-de-nube", "direct", "view"), false);
  assert.equal(validCounter("daily", "secret", "view"), false);
});

test("first play and return milestones count once per UTC day, even across reloads", () => {
  let data = "";
  const store = {
    getItem: () => data,
    setItem: (_key: string, value: string) => {
      data = value;
    },
  };
  assert.equal(milestone(store, 10), "first");
  assert.equal(milestone(store, 10), undefined);
  assert.equal(milestone(store, 11), "d1");
  assert.equal(milestone(store, 11), undefined);
  assert.equal(milestone(store, 15), undefined);
  assert.equal(milestone(store, 17), "d7");
  assert.equal(milestone(store, 18), undefined);
  assert.equal(data, "10,18");
});

test("Worker aggregates allowed same-origin events, delegates other paths, and reports only mature cohorts", async () => {
  const db = new DatabaseSync(":memory:");
  type Query = { bind(...values: string[]): Query; run(): void };
  function prepare(sql: string, values: string[] = []): Query {
    return {
      bind: (...args: string[]) => prepare(sql, args),
      run: () => db.prepare(sql).run(...values),
    };
  }
  const env = {
    ASSETS: { fetch: async () => new Response("arcade") },
    COUNTS: { prepare, batch: async (items: Query[]) => items.map((item) => item.run()) },
  };
  const origin = "https://games.franleplant.com";
  const post = (path: string, from = origin, method = "POST") =>
    worker.fetch(new Request(origin + path, { method, headers: { origin: from } }), env);
  const event = "/count/daily/x/first";
  assert.equal((await post("/daily/")).status, 200);
  assert.equal((await post(event, origin, "GET")).status, 400);
  assert.equal((await post(event, "https://unknown.site")).status, 400);
  assert.equal((await post(event + "?id=1")).status, 400);
  assert.equal((await post("/count/daily/x/secret")).status, 400);
  assert.equal((await post(event)).status, 204);
  assert.equal((await post(event)).status, 204);
  assert.equal(db.prepare(trafficQuery).get()?.first_daily_starts, 2);
  db.exec(`INSERT INTO plays VALUES
    (date('now','-8 days'),'daily','x','first',10),
    (date('now','-7 days'),'daily','direct','d1',3),
    (date('now','-1 days'),'daily','arcade','d7',1)`);
  const [today, old] = db.prepare(returnQuery).all();
  assert.equal(today.day_1_pct, null);
  assert.equal(today.day_7_pct, null);
  assert.equal(old.day_1_pct, 30);
  assert.equal(old.day_7_pct, 10);
  db.close();
});
