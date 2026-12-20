import { validCounter } from "./metrics.ts";
import { dailyFeed } from "./feed.ts";
import { videoResponse } from "./video.ts";

type Statement = { bind(...values: string[]): Statement };
type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  COUNTS: { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<unknown> };
};

const schema = `CREATE TABLE IF NOT EXISTS plays (
  day TEXT, page TEXT, source TEXT, event TEXT, total INTEGER NOT NULL,
  PRIMARY KEY (day, page, source, event)
) WITHOUT ROWID`;

const increment = `INSERT INTO plays VALUES (date('now'), ?, ?, ?, 1)
  ON CONFLICT (day, page, source, event) DO UPDATE SET total = total + 1`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/fusefall/how-to-play.mp4") {
      return videoResponse(request, await env.ASSETS.fetch(request));
    }
    if (url.pathname.startsWith("/chain-of-thought/films/") && url.pathname.endsWith(".mp4")) {
      const cache = (globalThis.caches as CacheStorage & { default?: Cache })?.default;
      const reload = () => env.ASSETS.fetch(request);
      return videoResponse(request, await reload(), cache && { cache, reload });
    }
    if (url.pathname === "/daily/feed.xml" && ["GET", "HEAD"].includes(request.method)) {
      return new Response(request.method === "HEAD" ? null : dailyFeed(), {
        headers: {
          "Content-Type": "application/rss+xml; charset=utf-8",
          "Cache-Control": "public, max-age=900",
        },
      });
    }
    if (!url.pathname.startsWith("/count/")) return env.ASSETS.fetch(request);
    const parts = url.pathname.split("/");
    const [, , page, source, event] = parts;
    if (
      request.method !== "POST" ||
      request.headers.get("Origin") !== url.origin ||
      parts.length !== 5 ||
      url.search ||
      !validCounter(page, source, event)
    ) {
      return new Response(null, { status: 400 });
    }
    const db = env.COUNTS;
    await db.batch([db.prepare(schema), db.prepare(increment).bind(page, source, event)]);
    return new Response(null, { status: 204 });
  },
};
