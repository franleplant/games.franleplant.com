// The asset binding may return the entire MP4 even for a browser's Range
// request. Stream only the requested bytes so the player can seek immediately.
declare const FixedLengthStream: new (length: number) => TransformStream<Uint8Array, Uint8Array>;

async function copyRange(
  body: ReadableStream<Uint8Array>,
  output: WritableStream<Uint8Array>,
  start: number,
  end: number,
) {
  const reader = body.getReader();
  const writer = output.getWriter();
  try {
    let offset = 0;
    while (offset <= end) {
      const { value, done } = await reader.read();
      if (done) throw new Error("Unexpected end of video");
      if (offset + value.length > start) {
        await writer.write(value.subarray(Math.max(0, start - offset), end + 1 - offset));
      }
      offset += value.length;
    }
    await writer.close();
  } catch (error) {
    await writer.abort(error);
  } finally {
    await reader.cancel();
  }
}

type FilmEdge = {
  cache: {
    match(request: Request): Promise<Response | undefined>;
    put(request: Request, response: Response): Promise<void>;
  };
  reload: () => Promise<Response>;
};

// The Workers Cache API can slice a complete object natively. A late seek must
// not pull megabytes of discarded prefix through JS before sending a byte.
async function cachedRange(
  cache: FilmEdge["cache"],
  key: URL,
  body: ReadableStream<Uint8Array>,
  headers: Headers,
  { length, start, end }: { length: number; start: number; end: number },
) {
  const lookup = new Request(key, { headers: { Range: `bytes=${start}-${end}` } });
  let hit = await cache.match(lookup);
  if (!hit) {
    // A cache fill needs a known length even when ASSETS omits it. pipeTo
    // lets workerd transfer the file directly without buffering it in JS.
    const stream = typeof FixedLengthStream === "undefined" ? null : new FixedLengthStream(length);
    const full = new Response(stream?.readable ?? body, {
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(length),
        "Cache-Control": "public, max-age=86400",
      },
    });
    try {
      await Promise.all([
        cache.put(new Request(key), full),
        stream && body.pipeTo(stream.writable),
      ]);
    } finally {
      if (stream && !stream.readable.locked) await stream.readable.cancel();
    }
    hit = await cache.match(lookup);
  }
  if (
    hit?.status === 206 &&
    hit.body &&
    !hit.headers.has("content-encoding") &&
    hit.headers.get("content-range") === headers.get("content-range") &&
    hit.headers.get("content-length") === headers.get("content-length")
  ) {
    return new Response(hit.body, { status: 206, headers });
  }
  await hit?.body?.cancel();
}

export async function videoResponse(
  request: Request,
  asset: Response,
  edge?: FilmEdge,
): Promise<Response> {
  const length = Number(asset.headers.get("content-length") ?? asset.headers.get("x-media-length"));
  if (
    asset.status !== 200 ||
    !Number.isSafeInteger(length) ||
    length <= 0 ||
    asset.headers.has("content-encoding")
  )
    return asset;
  const headers = new Headers(asset.headers);
  headers.delete("X-Media-Length");
  headers.set("Accept-Ranges", "bytes");
  const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get("range") ?? "");
  const validator = request.headers.get("if-range");
  if (
    request.method !== "GET" ||
    !asset.body ||
    !range ||
    (!range[1] && !range[2]) ||
    (validator && validator !== headers.get("etag") && validator !== headers.get("last-modified"))
  ) {
    return new Response(asset.body, { headers });
  }
  const start = range[1] ? Number(range[1]) : Math.max(0, length - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(length - 1, Number(range[2])) : length - 1;
  if (start > end) {
    void asset.body.cancel();
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + length } });
  }
  const size = end - start + 1;
  headers.set("Content-Range", `bytes ${start}-${end}/${length}`);
  headers.set("Content-Length", String(size));
  if (size === length) return new Response(asset.body, { headers, status: 206 });
  const tag = headers.get("etag");
  // Keep small probes on the streaming path. Only cache public static films
  // identified by a strong ETag. A cache failure can trigger one fresh fetch.
  if (
    edge &&
    end >= 1024 * 1024 &&
    tag &&
    /^"[^"]+"$/.test(tag) &&
    headers.get("content-type") === "video/mp4" &&
    !headers.has("set-cookie") &&
    !/private|no-store/i.test(headers.get("cache-control") ?? "")
  ) {
    // Key by path and current version, excluding the user's query and headers.
    const key = new URL(request.url);
    key.search = "";
    key.pathname = "/_film/" + encodeURIComponent(tag) + key.pathname;
    const hit = await cachedRange(edge.cache, key, asset.body, headers, {
      length,
      start,
      end,
    }).catch(() => undefined);
    if (hit) {
      if (!asset.bodyUsed) void asset.body.cancel();
      return hit;
    }
    if (asset.bodyUsed || asset.body.locked) return videoResponse(request, await edge.reload());
  }
  // Workers derive Content-Length from the stream. Node uses the header above.
  const stream =
    typeof FixedLengthStream === "undefined"
      ? new TransformStream<Uint8Array, Uint8Array>()
      : new FixedLengthStream(size);
  void copyRange(asset.body, stream.writable, start, end).catch(() => {
    // Client cancellation can close both streams during cleanup.
  });
  return new Response(stream.readable, { headers, status: 206 });
}
