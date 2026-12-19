import assert from "node:assert/strict";
import { test } from "node:test";
import { videoResponse } from "./video.ts";

const url = "https://games.franleplant.com/fusefall/how-to-play.mp4";
function response(range = "", validator = "") {
  const request = new Request(url, { headers: { Range: range, "If-Range": validator } });
  const stream = new ReadableStream({
    start(controller) {
      for (let n = 0; n < 12; n += 3) controller.enqueue(Uint8Array.of(n, n + 1, n + 2));
      controller.close();
    },
  });
  const asset = new Response(stream, {
    headers: { "Content-Type": "video/mp4", "X-Media-Length": "12", ETag: '"rev1"' },
  });
  return videoResponse(request, asset);
}

test("the tutorial can seek into a chunk, across chunks and from the end", async () => {
  for (const [range, start, end] of [
    ["bytes=0-1", 0, 1],
    ["bytes=0-", 0, 11],
    ["bytes=4-9", 4, 9],
    ["bytes=7-", 7, 11],
    ["bytes=10-99", 10, 11],
    ["bytes=-4", 8, 11],
  ] as const) {
    const res = response(range, '"rev1"');
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("content-type"), "video/mp4");
    assert.equal(res.headers.get("content-range"), `bytes ${start}-${end}/12`);
    assert.equal(Number(res.headers.get("content-length")), end - start + 1);
    assert.deepEqual(
      [...(await res.bytes())],
      Array.from({ length: end - start + 1 }, (_, i) => start + i),
    );
  }
});

test("unsatisfiable ranges return the length and stale or multipart requests get a full video", async () => {
  for (const range of ["bytes=16-", "bytes=-0", "bytes=5-4"]) {
    const res = response(range);
    assert.equal(res.status, 416);
    assert.equal(res.headers.get("content-range"), "bytes */12");
  }
  for (const res of [response(), response("bytes=1-2,4-5"), response("bytes=1-2", '"old"')]) {
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("accept-ranges"), "bytes");
    assert.equal((await res.bytes()).length, 12);
  }
});
