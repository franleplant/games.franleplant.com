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

export function videoResponse(request: Request, asset: Response) {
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
