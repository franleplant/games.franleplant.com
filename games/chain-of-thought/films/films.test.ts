import assert from "node:assert/strict";
import { openSync, readFileSync, readSync, statSync, closeSync } from "node:fs";
import { test } from "node:test";
import worker from "../../../arcade/worker.ts";

const origin = "https://games.franleplant.com";
const page = readFileSync(new URL("index.html", import.meta.url), "utf8");
const titles = [
  "contact",
  "masks",
  "backcut",
  "motion",
  "armor",
  "duel",
  "riposte",
  "crossed",
  "bodies",
  "ghost-run",
  "chime",
  "practice",
  "act-ii",
  "meteor",
  "fox",
  "sculpt",
  "hands",
  "sovereigns",
];
const files = [
  ...new Set(
    [...page.matchAll(/href="([a-z-]+\.mp4)"/g)].map((match) => match[1]),
  ),
];
const headers = { "X-Media-Length": "6", "Content-Type": "video/mp4" };
function request(path: string, method = "GET") {
  const req = new Request(origin + path, {
    method,
    headers: { Range: "bytes=2-4" },
  });
  return worker.fetch(req, {
    ASSETS: {
      async fetch() {
        return new Response(
          method === "HEAD" ? null : Uint8Array.of(1, 2, 3, 4, 5, 6),
          {
            headers,
          },
        );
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

test("film links have matching posters and streamable MP4 assets", () => {
  assert.deepEqual(
    files,
    titles.map((title) => title + ".mp4"),
  );
  for (const title of titles) {
    assert.ok(page.includes(`data-film="${title}"`));
    assert.ok(page.includes(`src="${title}.jpg"`));
    assert.ok(statSync(new URL(title + ".jpg", import.meta.url)).size > 0);
    const movie = new URL(title + ".mp4", import.meta.url);
    assert.ok(statSync(movie).size < 25 * 1024 * 1024);
    const fd = openSync(movie, "r");
    try {
      // Put playback metadata before the movie data so seeking works on a cold start.
      const header = Buffer.alloc(128);
      readSync(fd, header);
      assert.equal(header.toString("ascii", 4, 8), "ftyp");
      assert.ok(header.includes("moov"), title);
    } finally {
      closeSync(fd);
    }
  }
});

test("each film supports seeking and header-only requests when the asset store ignores ranges", async () => {
  const routes = readFileSync(
    new URL("../../../wrangler.jsonc", import.meta.url),
    "utf8",
  ).match(/"run_worker_first"\s*:\s*\[([^\]]*)\]/)?.[1];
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
