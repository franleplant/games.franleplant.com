import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const trafficQuery = `SELECT page, source,
  SUM(total * (event='view')) AS views,
  SUM(total * (event='start')) AS starts,
  SUM(total * (event='finish')) AS finishes,
  SUM(total * (event='share')) AS shares,
  SUM(total * (event='first')) AS first_daily_starts
FROM plays WHERE day >= date('now','-29 days')
GROUP BY page, source ORDER BY starts DESC, views DESC`;

// Only show percentages for cohorts whose full return day has elapsed.
export const returnQuery = `WITH activity AS (
  SELECT day, SUM(total * (event='first')) AS starters,
    SUM(total * (event='d1')) AS d1, SUM(total * (event='d7')) AS d7
  FROM plays WHERE page='daily' AND day >= date('now','-29 days') GROUP BY day
)
SELECT a.day AS cohort, a.starters,
  CASE WHEN date(a.day,'+1 day') < date('now')
    THEN round(100.0 * coalesce(b.d1,0) / a.starters,1) END AS day_1_pct,
  CASE WHEN date(a.day,'+7 days') < date('now')
    THEN round(100.0 * coalesce(c.d7,0) / a.starters,1) END AS day_7_pct
FROM activity a LEFT JOIN activity b ON b.day=date(a.day,'+1 day')
  LEFT JOIN activity c ON c.day=date(a.day,'+7 days')
WHERE a.starters > 0 ORDER BY a.day DESC`;

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? "--local";
  if (mode !== "--local" && mode !== "--remote") throw new Error("Use --local or --remote");
  const output = execFileSync(
    "wrangler",
    ["d1", "execute", "COUNTS", mode, "--json", "--command", trafficQuery + ";\n" + returnQuery],
    { encoding: "utf8" },
  );
  const [traffic, retention] = JSON.parse(output);
  console.log("Last 30 UTC dates including today · " + mode.slice(2));
  console.table(traffic.results);
  console.log("Lotus Leap Daily · Return play by first start date · null means pending");
  console.table(retention.results);
}
