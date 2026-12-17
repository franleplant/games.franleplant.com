import {
  type Mode,
  courses,
  Track,
  regions,
  taskText,
  daily,
} from "./courses.ts";
import {
  type Profile,
  total,
  lock,
  book,
  time,
  hullCost,
  skinCost,
  type complete,
} from "./profile.ts";
import { hulls, colors, Race, teams, playback, type Sample } from "./race.ts";

export type Page =
  | "home"
  | "guide"
  | "garage"
  | "select"
  | "run"
  | "pause"
  | "results"
  | "film";
export const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id)! as T;
export const title = (mode: Mode) =>
  mode === "tour"
    ? "World Tour"
    : mode === "ghost"
      ? "Time Trial"
      : "Daily Tide";
export const num = (n: number) => String(n).padStart(2, "0");
export const touch =
  matchMedia("(pointer:coarse)").matches || navigator.maxTouchPoints > 0;
const draw = (path: string) =>
  '<svg viewBox="0 0 24 24"><path d="' + path + '"/></svg>';
const chevron = draw("M8 5l7 7-7 7");
const raceIcon = draw("M4 21V4m0 1q4-3 8 0t8 0v9q-4 3-8 0t-8 0");
const rudder = draw(
  "M4 12h16M12 20v-8M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 9v2",
);
const info = draw("M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 11v5M12 8v.1");
const route = draw("M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16");
const close = draw("M5 5l14 14M5 19 19 5");
const star =
  '<svg class="star" viewBox="0 0 24 24"><path stroke="none" fill="currentColor" d="M12 0l3.6 7.9 8.4.6-6.4 5.9L19.6 23 12 18.5 4.4 23l2-8.6L0 8.5l8.4-.6z"/></svg>';
export function soundIcon(off: boolean) {
  el("mute").innerHTML = draw(
    "M3 9h4l6-5v16l-6-5H3z" +
      (off ? "M17 9l5 6m0-6-5 6" : "M17 8q4 4 0 8m3-11q6 7 0 14"),
  );
  el("mute").setAttribute("aria-pressed", String(!off));
}
export const btn = (id: string, text: string, style = "") =>
  '<button class="' +
  style +
  '" data-action="' +
  id +
  '">' +
  text +
  "</button>";
const starsRow = (flags: number, n = 4) =>
  '<span class="stars">' +
  Array.from(
    { length: n },
    (_, i) =>
      '<i class="' + (flags & (1 << i) ? "won" : "") + '">' + star + "</i>",
  ).join("") +
  "</span>";
const mini = (i: number, daily = false) => {
  const mirror = (i % 2 === 1) !== daily;
  const a = courses[i].points.map(([x, z]) => [mirror ? -x : x, z]);
  const d = a.map(([x, y], n) => {
    const [u, v] = a[(n + 1) % a.length];
    return "Q" + x + "," + y + " " + (x + u) / 2 + "," + (y + v) / 2;
  });
  return (
    '<svg class="outline" viewBox="-260 -255 540 530"><path stroke-width="28" d="M' +
    d.at(-1)!.split(" ")[1] +
    d.join("") +
    'Z"/></svg>'
  );
};
const light = ["Clear", "Sunset", "Trade winds", "Neon"];
export function home(p: Profile, r: Race, i: number, day: string) {
  const c = r.track.config,
    form = r.mode,
    medals = book(p, form, i, day);
  return `<div class="home">
 <div class="brand"><div class="overline"><i></i>OFFSHORE RACING</div>
 <h1>WAKE<br><span>RIOT</span><i></i></h1></div>
 <div class="launch">
 <div class="eyebrow">${title(form)} &nbsp; / &nbsp; ${form === "daily" ? day : num(i + 1) + " &nbsp; " + regions[c.region]}</div>
 <div class="course">${c.name}${starsRow(medals.flags, form === "tour" ? 4 : 3)}</div>
 ${btn("start", raceIcon + "Race" + chevron, "hot primary")}
 <nav>${btn("select", route + "Events")}${btn("garage", rudder + "Garage")}${btn("guide", info + "Guide")}</nav>
 </div></div>
 <aside class="spec"><b>${hulls[r.player.hull].name} <em>// 72</em></b><small>${hulls[r.player.hull].spec}</small></aside>`;
}
const panel = (heading: string, content: string, cls = "", back = "home") =>
  `<div class="shade"><section class="panel ${cls}"><div class="panelhead"><h2>${heading}</h2>${btn(back, close, "close")}</div>${content}</section></div>`;
export function events(p: Profile, mode: Mode, selected: number, day: string) {
  const tab = (m: Mode) =>
    btn("mode-" + m, title(m), mode === m ? "chosen" : "");
  const d = daily(day);
  const list = courses
    .map((c, i) => {
      const result = book(p, mode, i, day);
      const blocked = mode === "tour" ? lock(p, i) : "";
      const label =
        blocked ||
        regions[c.region] +
          " · " +
          (result.time ? time(result.time) : light[c.light]);
      return btn(
        "select-" + i,
        mini(i) +
          "<div><small>" +
          num(i + 1) +
          " / " +
          label +
          "</small><strong>" +
          c.name +
          "</strong>" +
          (!blocked
            ? starsRow(result.flags, mode === "tour" ? 4 : 3)
            : "<small>Locked</small>") +
          "</div>",
        (blocked ? "locked" : i === selected ? "active" : "") + " tile",
      );
    })
    .join("");
  const summary =
    mode === "tour"
      ? "Finish · Podium · Win · Course challenge"
      : "One lap · Race your best ghost";
  const target = mode === "daily" ? d.index : selected;
  const focus = courses[target];
  const run = new Race(new Track(target), mode, 0);
  const note =
    mode === "tour"
      ? focus.laps + " laps · " + taskText(focus)
      : "Silver " + time(run.silver) + " · Gold " + time(run.gold);
  return panel(
    "Events <small>" + star + total(p) + " / 36</small>",
    `
 <nav class="tabs">${tab("tour") + tab("ghost") + tab("daily")}</nav>
 ${
   mode === "daily"
     ? `<div class="daily">${mini(target, true)}<div><small>${day} · ${light[d.light]}</small><h2>${focus.name}</h2><b>Mirrored course · 2 laps · ${hulls[d.boat].name}</b>
 <p>New conditions at midnight UTC. Beat your best ghost. Today’s best ${time(book(p, mode, target, day).time)}.</p>
 <small>Days completed &nbsp; ${p.days}</small></div></div>`
     : `<p class="summary">${summary}</p><div class="grid">${list}</div>`
 }
 <div class="foot"><div><strong>${focus.name}</strong><small>${note}</small></div>${btn("choose", "Race " + chevron, "hot primary")}</div>`,
    "wide",
  );
}
export function garage(p: Profile, mode: Mode) {
  const funds = total(p);
  return `<div class="dock"><h2>Garage <small>${star}${funds}</small></h2>
 ${mode === "daily" ? "<p>Daily Tide sets its own hull. Your choice applies to Tour and Trial.</p>" : ""}
 <div class="hulls">${hulls.map((h, i) => btn("hull-" + i, "<b>" + h.name + "</b><small>" + (funds >= hullCost[i] ? h.spec : "Unlock at " + hullCost[i] + " stars") + "</small>", p.hull === i ? "chosen" : funds < hullCost[i] ? "locked" : "")).join("")}</div>
 <h3>Team paint</h3><nav class="colors">${colors.map((s, i) => btn("skin-" + i, '<span style="background:' + s + '">' + (funds < skinCost[i] ? skinCost[i] + star : p.skin === i ? "✓" : "") + "</span>", funds < skinCost[i] ? "locked" : "")).join("")}</nav>
 ${btn("home", "Done " + chevron, "hot primary")}</div>`;
}
export function guide(back: string) {
  return panel(
    "Race guide",
    `<div class="guide">
 <b>Steer the bow</b><p>Auto throttle and steering assist are on. Tap A/D or ←/→, or drag sideways anywhere. Release to straighten. Steer into bends early and aim inside the buoy line.</p>
 <b>Ride a wake</b><p>Slip in behind a rival for charge. Cross a white wake at speed or launch off an orange ramp. Land to bank turbo. Hold up to two bursts.</p>
 <b>Fire turbo</b><p>Press Space, tap Turbo or swipe up during a drag. Fire in midair to land a link and earn extra charge. Hold to chain bursts. For a perfect landing, fire as the bow drops for 0.7 s more turbo.</p>
 <b>Cut a tight turn</b><p>Hold S or ↓, or drag down to brake and turn harder. Avoid striped mines and boundary buoys. A hit cancels turbo.</p>
 <b>Race weekends</b><p>Finish to open the next event. Earn 6 tour stars for Iron Harbor and 14 for Sunspire. Replay courses to win missing stars.</p>
 </div><small>P / Esc &nbsp; Pause &nbsp; · &nbsp; R &nbsp; Restart &nbsp; · &nbsp; M &nbsp; Sound &nbsp; · &nbsp; F &nbsp; Full screen</small>
 ${btn(back, "Got it " + chevron, "primary hot")}`,
    "",
    back,
  );
}
export function pause(p: Profile, r: Race, i: number) {
  const c = r.track.config;
  return panel(
    "Paused",
    `<div class="pausecopy"><strong>${num(i + 1)} / ${c.name}</strong><p>${r.mode === "tour" ? taskText(c) + " · " + r.challenge + " so far" : title(r.mode) + " · " + r.laps + " lap" + (r.laps === 1 ? "" : "s")}</p>
 <p>Steer with A/D, arrows or drag. Space or swipe up for turbo. S or drag down to brake.</p></div>
 ${btn("resume", "Resume " + chevron, "primary hot")}
 <nav class="twos">${btn("restart", "Restart") + btn("guide", "Guide") + btn("mute", "Sound " + (p.mute ? "off" : "on")) + btn("music", "Music " + (p.music ? "on" : "off")) + btn("home", "Exit race")}</nav>`,
    "",
    "resume",
  );
}
const amount = (n: number, name: string) =>
  n + " " + name + (n === 1 ? "" : "s");
export function results(
  p: Profile,
  r: Race,
  i: number,
  result: ReturnType<typeof complete>,
) {
  const c = r.track.config,
    b = r.player,
    tour = r.mode === "tour",
    daily = r.mode === "daily";
  const next = tour && i + 1 < courses.length && !lock(p, i + 1);
  const standing = [...r.boats]
    .sort((a, b) => b.s - a.s)
    .sort((a, b) => (a.finish || Infinity) - (b.finish || Infinity));
  const victory = i === 8 && tour && r.rank === 1;
  const labels = tour
    ? ["Finish", "Podium", "Win", taskText(c)]
    : ["Finish", "Silver " + time(r.silver), "Gold " + time(r.gold)];
  const unlock =
    result.hull >= 0
      ? hulls[result.hull].name + " unlocked"
      : result.paint
        ? "New paint unlocked"
        : tour && i < 8 && !next
          ? lock(p, i + 1)
          : "";
  return panel(
    victory
      ? "Tour champion"
      : tour
        ? r.rank === 1
          ? "Victory"
          : "Place " + r.rank + " / 7"
        : daily
          ? "Daily Tide"
          : "Time Trial",
    `
 <div class="finish"><div class="stamp"><div class="eyebrow">${c.name} · ${result.best ? "Personal best" : "Best " + time(result.old)}</div>
 <div class="time">${time(r.time)}</div>
 <div class="awards">${labels.map((l, j) => '<div class="' + (result.flags & (1 << j) ? "won" : "") + '">' + star + l + "</div>").join("")}</div>
 <small>${tour ? "+" + amount(result.delta, "star") + " · " + total(p) + " / 36 tour stars" : result.best ? "New ghost saved" : "Keep chasing your ghost"}</small>
 </div><div class="order">${tour ? standing.map((q, j) => '<div class="' + (q === b ? "won" : "") + '"><b>' + num(j + 1) + " &nbsp; " + teams[q.id] + "</b><b>" + (q.finish ? time(q.finish) : Math.ceil(r.distance - q.s) + " m back") + "</b></div>").join("") : b.splits.map((v, j) => "<div>Lap " + (j + 1) + "<b>" + time(v) + "</b></div>").join("")}
 <small>${amount(b.ramps, "ramp")} · ${amount(b.wakes, "wake")} · ${amount(b.links, "link")} · ${b.perfects} perfect · ${amount(b.hits, "hit")}</small></div></div>
 ${unlock ? '<p class="reward">' + unlock + "</p>" : ""}
 <nav>${btn("select", "Events") + btn("film", "Replay") + btn("restart", "Retry", next ? "" : "hot primary") + (next ? btn("next", "Next " + chevron, "hot primary") : "")}</nav>`,
    "podium",
  );
}
export function player(end: number) {
  return (
    '<div id="review"><div class="stamp-live">◉ &nbsp; REPLAY</div>' +
    btn("results", "Results " + close) +
    '<div class="review-foot"><input type="range" min="0" max="' +
    end +
    '" step="0.01" id="seek" aria-label="Replay time"><nav>' +
    btn("play", "Pause") +
    btn("rate", "0.5×") +
    btn("camera", "Sweep") +
    '<small id="replayTime"></small></nav></div></div>'
  );
}
export function map(r: Race) {
  const canvas = el<HTMLCanvasElement>("map"),
    ctx = canvas.getContext("2d")!,
    t = r.track;
  ctx.clearRect(0, 0, 288, 260);
  ctx.save();
  ctx.translate(144, 130);
  const scale =
    106 /
    Math.max(
      ...t.line
        .filter((_, i) => i % 19 === 0)
        .map((p) => Math.max(Math.abs(p.x), Math.abs(p.z))),
    );
  ctx.scale(scale, scale);
  ctx.beginPath();
  for (let i = 0; i < t.length; i += 7) {
    const p = t.line[i];
    ctx.lineTo(p.x, p.z);
  }
  ctx.closePath();
  ctx.strokeStyle = "#071833cc";
  ctx.lineWidth = 21 / scale;
  ctx.stroke();
  ctx.strokeStyle = "#ffffffdd";
  ctx.lineWidth = 9 / scale;
  ctx.stroke();
  for (const g of t.jumps) {
    const p = t.at(g.s);
    ctx.fillStyle = "#ff9845";
    ctx.fillRect(p.x - 5 / scale, p.z - 5 / scale, 10 / scale, 10 / scale);
  }
  for (let i = r.boats.length - 1; i >= 0; i--) {
    const b = r.boats[i],
      p = t.at(b.s, b.x);
    ctx.fillStyle = i ? "#ffffff" : "#ffda23";
    ctx.strokeStyle = "#09244a";
    ctx.lineWidth = 3 / scale;
    ctx.beginPath();
    ctx.arc(p.x, p.z, (i ? 7 : 13) / scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
export function hud(
  r: Race,
  record: number,
  count: number,
  ghost: Sample[] = [],
) {
  const b = r.player,
    solo = r.mode !== "tour";
  el("rank").innerHTML = solo
    ? '<small>BEST</small><b class="best">' + time(record) + "</b>"
    : "<strong>" + r.rank + "</strong><b> / 7</b>";
  el("laps").innerHTML =
    "<b>LAP " +
    Math.min(r.laps, b.lap + 1) +
    " / " +
    r.laps +
    "</b><small>" +
    time(r.time || 0.001) +
    "</small>";
  el("speed").innerHTML =
    "<b>" + Math.round(b.speed * 3.6) + "</b><small>km/h</small>";
  el("turbo").className = b.turbo ? "burn" : b.charge >= 1 ? "ready" : "";
  el("turbo").querySelector("em")!.textContent = b.turbo
    ? "LIVE"
    : touch
      ? "TAP"
      : "SPACE";
  el("cells")
    .querySelectorAll("i")
    .forEach((v, i) =>
      v.style.setProperty(
        "--fuel",
        Math.min(100, Math.max(0, (b.charge - i) * 100)) + "%",
      ),
    );
  map(r);
  const cfg = r.track.config;
  const ahead = r.boats
    .filter((q) => q.s > b.s && !q.finish)
    .sort((a, b) => a.s - b.s)[0];
  let challenge = "";
  if (!solo) {
    const met =
      cfg.task === "clean"
        ? r.challenge <= cfg.target
        : r.challenge >= cfg.target;
    const goal =
      cfg.task === "clean"
        ? "Impacts"
        : cfg.task === "perfects"
          ? "Perfect"
          : cfg.task;
    challenge =
      '<span class="' +
      (met ? "won" : "") +
      '">' +
      star +
      " " +
      goal +
      " " +
      r.challenge +
      " / " +
      cfg.target +
      "</span>";
    if (r.time > 4 && ahead)
      challenge +=
        " <span>" +
        teams[ahead.id] +
        " +" +
        Math.ceil(ahead.s - b.s) +
        " m</span>";
  } else {
    const other = playback(ghost, r.time, record);
    const gap = other ? Math.round(b.s - other[0]) : 0;
    challenge =
      '<span class="won">' + star + " Gold " + time(r.gold) + "</span>";
    if (other)
      challenge += "<span>Ghost " + (gap > 0 ? "+" : "") + gap + " m</span>";
  }
  el("telemetry").innerHTML = challenge;
  el("prompt").textContent =
    count > 0 ? String(Math.ceil(count)) : r.time < 0.72 ? "GO!" : "";
}
