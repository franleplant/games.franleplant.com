import { randomBytes } from "node:crypto";
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { origin } from "./arcade/discovery.ts";

const mode = process.argv[2];
const file = globSync("site/????????????????????????????????.txt").find((path) =>
  /[a-f0-9]{32}\.txt$/.test(path),
);
if (mode === "prepare") {
  if (!file) {
    const key = randomBytes(16).toString("hex");
    writeFileSync(`site/${key}.txt`, key, { flag: "wx" });
  }
  console.log("IndexNow verification file ready.");
} else if (mode === "submit") {
  if (!file) throw new Error("Run node indexnow.ts prepare and deploy first.");
  const key = readFileSync(file, "utf8").trim();
  if (!/^[a-f0-9]{32}$/.test(key)) throw new Error("Invalid verification file");
  const get = async (path: string) => {
    const response = await fetch(origin + "/" + path, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("Live verification failed with HTTP " + response.status);
    return response.text();
  };
  if ((await get(key + ".txt")).trim() !== key)
    throw new Error("Deploy verification file before submission");
  const xml = readFileSync("site/sitemap.xml", "utf8");
  if ((await get("sitemap.xml")) !== xml)
    throw new Error("Deploy the latest sitemap before submission");
  const urlList = Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g), ([, url]) => url);
  if (!urlList.length || urlList.some((url) => new URL(url).origin !== origin))
    throw new Error("Invalid sitemap");
  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(origin).host, key, urlList }),
    signal: AbortSignal.timeout(20000),
  });
  console.log("IndexNow HTTP", response.status, "for", urlList.length, "URLs");
  if (!response.ok) process.exitCode = 1;
} else throw new Error("Use node indexnow.ts prepare or node indexnow.ts submit");
