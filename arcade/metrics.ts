// The same small vocabulary is enforced in the browser and in the Worker.
export const pages = [
  "arcade",
  "daily",
  "lotus-leap",
  "sky-rush",
  "bump-bay",
  "wake-riot",
] as const;
export const events = ["view", "start", "finish", "share", "first", "d1", "d7"] as const;
const sources = [
  "direct",
  "other",
  "arcade",
  "daily",
  "share",
  "search",
  "profile",
  "blog",
  "github",
  "x",
  "linkedin",
  "reddit",
  "shorts",
  "itch",
  "atlas",
  "toplay",
  "directory",
  "dles",
  "todaysdailies",
  "dlegameshub",
  "rss",
  "youtube",
  "bluesky",
] as const;

type Source = (typeof sources)[number];
type Page = (typeof pages)[number];
type Event = (typeof events)[number];

export function sourceFor(url: URL, referrer: string): Source {
  const tag = url.searchParams.get("utm_source");
  if (tag && sources.some((s) => s === tag)) return tag as Source;
  if (url.pathname === "/bump-bay/" && url.searchParams.has("room")) return "share";
  if (!referrer) return "direct";
  try {
    const ref = new URL(referrer);
    if (ref.origin === url.origin) return ref.pathname === "/daily/" ? "daily" : "arcade";
    const host = ref.hostname.replace(/^www\./, "");
    if (["google.com", "bing.com", "duckduckgo.com"].includes(host)) return "search";
    if (host === "franleplant.com") return "profile";
    if (host === "nosleepjavascript.com") return "blog";
    if (host === "dailygamesatlas.com") return "atlas";
    if (host === "dailygamestoplay.com") return "toplay";
    if (host === "dles.gg") return "dles";
    if (host === "todaysdailies.com") return "todaysdailies";
    if (host === "dlegameshub.com") return "dlegameshub";
    if (host === "youtube.com" || host === "m.youtube.com") return "youtube";
    if (host === "bsky.app") return "bluesky";
    if (host === "github.com") return "github";
    if (host === "reddit.com") return "reddit";
    if (host === "itch.io" || host.endsWith(".itch.io")) return "itch";
    if (host === "t.co" || host === "x.com") return "x";
    if (host === "linkedin.com") return "linkedin";
  } catch {}
  return "other";
}

export function validCounter(page: string, source: string, event: string) {
  return (
    pages.some((p) => p === page) &&
    sources.some((s) => s === source) &&
    events.some((e) => e === event) &&
    (page === "daily" || !["first", "d1", "d7"].includes(event))
  );
}

// Only two UTC day numbers stay on this device. Compare the first daily
// start with today's date locally, so each cohort can be counted in aggregate.
export function milestone(storage: Pick<Storage, "getItem" | "setItem">, today: number) {
  const key = "lotus-play-days";
  try {
    const [first, last] = (storage.getItem(key) ?? "").split(",").map(Number);
    if (last === today) return;
    const start = Number.isSafeInteger(first) && first > 0 && first <= today ? first : today;
    storage.setItem(key, `${start},${today}`);
    switch (today - start) {
      case 0:
        return "first";
      case 1:
        return "d1";
      case 7:
        return "d7";
    }
  } catch {}
}

// No visit ID, room code, raw URL, referrer, cookie or arbitrary campaign text.
export function measure(page: Page) {
  const sent = new Set<Event>();
  const source = sourceFor(new URL(location.href), document.referrer);
  function count(event: Event, dailyDate?: string) {
    if (
      sent.has(event) ||
      location.origin !== "https://games.franleplant.com" ||
      navigator.doNotTrack === "1" ||
      ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)
    )
      return;
    sent.add(event);
    void fetch(`/count/${page}/${source}/${event}`, {
      method: "POST",
      keepalive: true,
      credentials: "omit",
      referrerPolicy: "origin",
    }).catch(() => {});
    if (
      event === "start" &&
      page === "daily" &&
      dailyDate === new Date().toISOString().slice(0, 10)
    ) {
      try {
        const mark = milestone(localStorage, Math.floor(Date.now() / 86_400_000));
        if (mark) count(mark);
      } catch {}
    }
  }
  count("view");
  return count;
}
