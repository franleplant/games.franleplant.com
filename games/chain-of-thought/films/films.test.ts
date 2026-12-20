import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import worker from "../../../arcade/worker.ts";

const origin = "https://games.franleplant.com";
const headers = { "X-Media-Length": "6", "Content-Type": "video/mp4" };
function request(path: string, method = "GET") {
  const req = new Request(origin + path, { method, headers: { Range: "bytes=2-4" } });
  return worker.fetch(req, {
    ASSETS: {
      async fetch() {
        return new Response(method === "HEAD" ? null : Uint8Array.of(1, 2, 3, 4, 5, 6), {
          headers,
        });
      },
    },
    COUNTS: {
      prepare() {
        throw Error("Films do not count as game sessions");
      },
      async batch() {
        throw Error("Unexpected database access");
      },
    },
  });
}

test("each film supports seeking and header-only requests when the asset store ignores ranges", async () => {
  const routes = readFileSync(new URL("../../../wrangler.jsonc", import.meta.url), "utf8").match(
    /"run_worker_first"\s*:\s*\[([^\]]*)\]/,
  )?.[1];
  const page = readFileSync(new URL("index.html", import.meta.url), "utf8");
  const files = [
    ...new Set([...page.matchAll(/href="([a-z-]+\.mp4)"/g)].map((match) => match[1])),
  ];
  assert.ok(files.length >= 2);
  for (const file of files) {
    const path = "/chain-of-thought/films/" + file;
    assert.ok(routes?.includes(JSON.stringify(path)), path);
    const partial = await request(path);
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get("content-range"), "bytes 2-4/6");
    assert.deepEqual([...(await partial.bytes())], [3, 4, 5]);
    const head = await request(path, "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.headers.get("accept-ranges"), "bytes");
    assert.equal(head.body, null);
  }
});

test("the film player page and other assets retain the asset store response", async () => {
  for (const path of [
    "/chain-of-thought/films/",
    "/chain-of-thought/films/meteor.jpg",
    "/x/films/test.mp4",
  ]) {
    const response = await request(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-range"), null);
  }
});
