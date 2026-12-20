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
    const res = await response(range, '"rev1"');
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
    const res = await response(range);
    assert.equal(res.status, 416);
    assert.equal(res.headers.get("content-range"), "bytes */12");
  }
  for await (const res of [response(), response("bytes=1-2,4-5"), response("bytes=1-2", '"old"')]) {
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("accept-ranges"), "bytes");
    assert.equal((await res.bytes()).length, 12);
  }
});

const filmUrl = "https://games.franleplant.com/chain-of-thought/films/motion.mp4?token=secret";
const filmTag = '"revision1"';
const filmLength = 23426751;
const filmHeaders = {
  "Content-Type": "video/mp4",
  "X-Media-Length": String(filmLength),
  "Cache-Control": "max-age=0",
  ETag: filmTag,
};

test("late film seeks slice a single cold fill, preserving exact bytes and client metadata", async () => {
  const source = new Uint8Array(filmLength);
  for (let i = 0; i < source.length; i++) source[i] = i % 251;
  let saved: Uint8Array<ArrayBuffer> | undefined;
  let fills = 0,
    reads = 0,
    cancellations = 0;
  let storedUrl = "";
  const edge = {
    cache: {
      async put(key: Request, full: Response) {
        fills++;
        storedUrl = key.url;
        assert.equal(new URL(storedUrl).search, "");
        assert.equal([...key.headers].length, 0);
        assert.equal(full.status, 200);
        assert.equal(full.headers.get("Content-Length"), String(filmLength));
        saved = await full.bytes();
      },
      async match(key: Request) {
        if (!saved || storedUrl !== key.url) return;
        assert.deepEqual([...key.headers.keys()], ["range"]);
        const [, a, b] = /^bytes=(\d+)-(\d+)$/.exec(key.headers.get("range")!)!;
        return new Response(saved.subarray(+a, +b + 1), {
          status: 206,
          headers: {
            "Content-Length": String(+b - +a + 1),
            "Content-Range": `bytes ${a}-${b}/${filmLength}`,
            "Cache-Control": "public, max-age=86400",
          },
        });
      },
    },
    async reload(): Promise<Response> {
      throw Error("unexpected second asset fetch");
    },
  };
  for (const [range, from, to, tag] of [
    ["13893632-13893695", 13893632, 13893696, filmTag],
    ["13893632-", 13893632, filmLength, filmTag],
    ["1700000-1900000", 1700000, 1900001, filmTag],
    ["-64", filmLength - 64, filmLength, '"revision2"'],
  ] as const) {
    const asset = new Response(
      new ReadableStream(
        {
          pull(controller) {
            reads++;
            controller.enqueue(source);
            controller.close();
          },
          cancel() {
            cancellations++;
          },
        },
        { highWaterMark: 0 },
      ),
      { headers: { ...filmHeaders, ETag: tag } },
    );
    const res = await videoResponse(
      new Request(filmUrl, {
        headers: {
          Range: "bytes=" + range,
          "If-Range": tag,
          Cookie: "secret",
          Authorization: "secret",
        },
      }),
      asset,
      edge,
    );
    assert.equal(res.status, 206);
    assert.equal(res.headers.get("Content-Range"), `bytes ${from}-${to - 1}/${filmLength}`);
    assert.equal(res.headers.get("Content-Length"), String(to - from));
    assert.equal(res.headers.get("Cache-Control"), "max-age=0");
    assert.equal(res.headers.get("ETag"), tag);
    assert.equal(Buffer.compare(await res.bytes(), source.subarray(from, to)), 0);
  }
  assert.equal(reads, 2);
  assert.equal(fills, 2);
  assert.equal(cancellations, 2);
});

test("failed cache fills and invalid cached ranges fall back once without serving stale bytes", async () => {
  const bytes = new Uint8Array(1200000);
  bytes.set([1, 2, 3], bytes.length - 3);
  const asset = () =>
    new Response(bytes, { headers: { ...filmHeaders, "Content-Length": String(bytes.length) } });
  const request = new Request(filmUrl, { headers: { Range: "bytes=-3" } });
  for (const failure of ["wrong-range", "cache-offline", "write-failed", "evicted"]) {
    let reloads = 0;
    const res = await videoResponse(request, asset(), {
      cache: {
        async match() {
          if (failure === "cache-offline") throw Error("offline");
          if (failure === "wrong-range")
            return new Response("bad", {
              status: 206,
              headers: {
                "Content-Range": "bytes 0-2/1200000",
                "Content-Length": "3",
              },
            });
        },
        async put(_key, full) {
          await full.bytes();
          if (failure === "write-failed") throw Error("write failed");
        },
      },
      async reload() {
        reloads++;
        return asset();
      },
    });
    assert.equal(res.status, 206);
    assert.deepEqual([...(await res.bytes())], [1, 2, 3]);
    assert.equal(reloads, Number(failure === "write-failed" || failure === "evicted"));
  }
});

test("HEAD, probes, invalid requests and unversioned films bypass the cache", async () => {
  let lookups = 0;
  const source = new Uint8Array(1200000);
  for (const [method, range, validator, tag, status] of [
    ["HEAD", "-2", "", filmTag, 200],
    ["GET", "0-1", "", filmTag, 206],
    ["GET", "0-", "", filmTag, 206],
    ["GET", "1200000-", "", filmTag, 416],
    ["GET", "-2", '"old"', filmTag, 200],
    ["GET", "-2", "", 'W/"weak"', 206],
    ["GET", "-2", "", "", 206],
  ] as const) {
    const headers = new Headers({ ...filmHeaders, "Content-Length": String(source.length) });
    if (tag) headers.set("ETag", tag);
    else headers.delete("ETag");
    const asset = new Response(method === "HEAD" ? null : source, { headers });
    const request = new Request(filmUrl, {
      method,
      headers: { Range: "bytes=" + range, "If-Range": validator },
    });
    const result = await videoResponse(request, asset, {
      cache: {
        async match() {
          lookups++;
          return undefined;
        },
        async put() {
          throw Error("unexpected cache fill");
        },
      },
      async reload(): Promise<Response> {
        throw Error("unexpected second fetch");
      },
    });
    assert.equal(result.status, status);
    if (method === "HEAD") assert.equal(result.body, null);
    await result.body?.cancel();
  }
  assert.equal(lookups, 0);
});
