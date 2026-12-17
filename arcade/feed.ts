import { launch, utcDay } from "../games/lotus-leap/daily.ts";
import { gameUrl } from "./discovery.ts";

// Stable dated links let a subscriber catch up after missing a day.
export function dailyFeed(now = Date.now()) {
  const url = gameUrl("daily");
  const items = [];
  for (let i = 0; i < 7; i++) {
    const day = utcDay(now - i * 86_400_000);
    if (day < launch) break;
    items.push(`<item>
      <title>Lotus Leap Daily · ${day}</title>
      <link>${url}?day=${day}&amp;utm_source=rss</link>
      <guid>${url}?day=${day}</guid>
      <pubDate>${new Date(day).toUTCString()}</pubDate>
      <description>Find the only path across the sinking lily pads. Can you reach the lotus without a hint?</description>
    </item>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Lotus Leap Daily · Franleplant Arcade</title>
    <link>${url}</link>
    <atom:link href="${url}feed.xml" rel="self" type="application/rss+xml" />
    <description>A free frog puzzle every day at midnight UTC.</description>
    ${items.join("\n    ")}
  </channel>
</rss>`;
}
