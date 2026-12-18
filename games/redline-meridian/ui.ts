import {
  book,
  crew,
  recall,
  resolutions,
  type Line,
  type Voice,
} from "./story.ts";
import {
  costs,
  stage,
  tunes,
  upgrades,
  votes,
  type Save,
  type Road,
} from "./road.ts";

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (n: number) =>
  Math.floor(n / 60) + "m " + pad(Math.floor(n % 60)) + "s";
const no = (d: Save) => Math.floor(d.index / 3);
export const chapter = (d: Save) => book[no(d)];
const kicker = (d: Save) =>
  `Chapter ${pad(no(d) + 1)} &nbsp; / &nbsp; ${chapter(d).region}`;
export function art(d: Save) {
  return `<div class="location" style="--row:${Math.floor(no(d) / 2)};--col:${no(d) % 2}"></div>`;
}
export const button = (id: string, label: string, hot = false, icon = "") =>
  `<button data-act="${id}" class="${hot ? "hot" : ""}"><span>${label}</span>${icon ? `<em>${icon}</em>` : hot ? "<em>→</em>" : ""}</button>`;
export const row = (...items: string[]) =>
  `<div class="row">${items.join("")}</div>`;
export const panel = (
  label: string,
  title: string,
  content: string,
  wide = false,
) =>
  `<div class="sheet${wide ? " wide" : ""}"><div class="kicker">${label}</div><h2>${title}</h2>${content}</div>`;
export const menu = (html: string, backdrop?: Save) =>
  (backdrop ? art(backdrop) : "") +
  `<div class="veil"></div><div class="scroll">${html}</div>`;
export function front(d?: Save) {
  return `<div class="poster"></div><div class="scroll left"><section class="lockup">
    <div class="kicker">A road combat saga</div>
    <h1>Redline<span>Meridian</span></h1>
    <p>Six districts. One tanker. Get the last water in the basin to Meridian Spring by dawn.</p>
    ${row(d ? button("continue", d.phase === "end" ? "View ending" : "Continue", true) : "", button("new", "New campaign", !d), button("manual", "Controls"))}
    ${d ? `<small>${d.phase === "end" ? "Campaign complete" : kicker(d)} &nbsp; · &nbsp; ${d.story ? "Story" : "Driver"}</small>` : ""}
    </section></div>`;
}
const option = (
  id: string,
  num: number,
  title: string,
  text: string,
  extra: string,
) =>
  button(
    id,
    `<b>${title}</b><small>${text}</small><strong>${extra}</strong>`,
    false,
    String(num),
  );
export function modes(saved: boolean) {
  return menu(
    panel(
      "Redline Meridian",
      "Take the wheel",
      `<p>${saved ? "Starting over will replace your saved campaign. " : ""}Hold W or drag to drive. Two raiders will box you in. Take the left ramp or boost through the barricade.</p>
    <div class="choices">${option("driver", 1, "Driver", "Counter incoming fire, ram hunters and manage gun heat.", "Standard campaign")}${option("story", 2, "Story", "Extra armor, easier cornering and longer counter windows.", "Automatic fire starts on")}</div>` +
        row(button("home", "Back")),
    ),
  );
}
export function guide(touch: boolean) {
  return menu(
    panel(
      "Driver’s handbook",
      "Controls",
      row(button("back", "Back", true)) +
        `<div class="cols">
    <div><h3>Take the corner</h3><p>${touch ? "Hold to drive and fire. Drag sideways to steer. Pull down to brake." : "Hold W or ↑ for gas. A / D or arrows steer. S or ↓ brakes. You can also hold and drag to drive and fire, then pull down to brake."} Brake while turning for a drift. Release after about a second for a perfect turbo.</p><p>${touch ? "Hold Boost" : "Hold Shift or right-click"} to ram enemies and smash barriers. Boost cuts the guns and cools them. Blue ramps launch the car and give landing turbo.</p></div>
    <div><h3>Deadeye</h3><p>${touch ? "Tap Auto to toggle automatic fire." : "Hold Space to shoot. F toggles automatic fire."} Trail an enemy closely at speed to charge Deadeye. Line up and fire to pierce every car in that lane.</p><h3>Pulse and counter</h3><p>Drift to recharge. ${touch ? "Tap Pulse" : "Press E or middle-click"} with a full charge to stun, clear mines and repair the tanker. Trigger it just before a hit for a free counter, even with an empty charge.</p></div>
    <div><h3>Salvage</h3><p>Gold brings scrap for the garage. Green repairs the car and cyan refills boost. Link pickups, landings and wrecks to earn extra scrap.</p><p>The purple diamond marks a tape on each leg. Follow the lane cue and hold your line when it turns cyan. Finish the leg to read the tape in the Archive.</p></div>
    <div><h3>Controller</h3><p>Use the D-pad and A in menus. Left stick steers, RT accelerates, LT brakes. X fires, A boosts, Y pulses and Start pauses.</p><h3>Campaign</h3><p>Each leg starts with a full repair. P pauses, M mutes. Switch to Story after a loss. Earn four town votes for a shared spring.</p></div></div>` +
        row(button("back", "Back")),
      true,
    ),
  );
}
const portrait = (voice: Voice) => `<span class="portrait ${voice}"></span>`;
export function comms(voice: Voice, line: string) {
  return `${portrait(voice)}<div><b style="color:${crew[voice][2]}">${crew[voice][0]}</b> <span>${line.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</span></div>`;
}
export function conversation(d: Save): Line[] {
  const c = chapter(d);
  if (d.phase === "intro") {
    if (!no(d)) return c.intro;
    const previous = no(d) - 1,
      pick = d.choices[previous];
    return [
      book[previous].picks![pick].line,
      recall[previous][pick],
      ...c.intro,
    ];
  }
  if (d.phase === "end") return resolutions[d.ending].lines;
  return c.out;
}
export function scene(d: Save, j: number, tracking: boolean) {
  const c = chapter(d),
    lines = conversation(d),
    [voice, line] = lines[j];
  const label =
    d.phase === "end" ? "Epilogue" : kicker(d) + " &nbsp; / &nbsp; " + c.hour;
  const title = d.phase === "end" ? resolutions[d.ending].name : c.title;
  const next =
    j < lines.length - 1
      ? "Next"
      : d.phase === "intro"
        ? "Drive"
        : d.phase === "end"
          ? "Finish"
          : "Choose";
  return `${tracking ? "" : art(d)}<div class="cinema"></div><div class="screen">
    <header><div class="kicker">${label}</div><h2>${title}</h2></header>
    <section class="dialog">
      ${portrait(voice)}
      <div class="speech"><h3 style="color:${crew[voice][2]}">${crew[voice][0]} <small>${crew[voice][1]}</small></h3>
      <p>${line}</p>
      <footer><span>${pad(j + 1)} / ${pad(lines.length)}</span>${button("skip", "Skip scene")}${button("next", next, true)}</footer></div>
    </section>
  </div>`;
}
export function choice(d: Save) {
  const picks = chapter(d).picks;
  return menu(
    panel(
      kicker(d),
      picks ? "Your call" : "Who holds the keys?",
      `<p>${votes(d)} of 5 town votes &nbsp; · &nbsp; ${picks ? "This changes the rest of your journey." : "Choose the fate of the spring."}</p>
    <div class="choices">${
      picks
        ? picks
            .map((p, i) => option("pick" + i, i + 1, p.name, p.text, p.effect))
            .join("")
        : resolutions
            .map((p, i) =>
              i === 2 && votes(d) < 4
                ? `<div class="locked"><b>${p.name}</b><small>Coalition needs at least 4 town votes.</small></div>`
                : option(
                    "pick" + i,
                    i + 1,
                    p.name,
                    p.text,
                    i === 2 ? "Coalition motion" : "",
                  ),
            )
            .join("")
    }</div>` + row(button("replay", "Replay scene")),
    ),
    d,
  );
}
function route(d: Save) {
  return `<div class="track">${book.map((c, i) => `<div class="${i === no(d) ? "here" : i < no(d) ? "passed" : ""}"><span>${pad(i + 1)}</span>${c.region}</div>`).join("")}</div>`;
}
export function garage(d: Save) {
  const report = d.report[d.index],
    next = stage(d.index + 1 < 18 ? d.index + 1 : 17);
  const end = d.index % 3 === 2;
  const item = (title: string, i: number) => {
    const n = d.upgrades[i],
      cost = costs[n];
    return `<button class="upgrade" data-act="mod${i}" ${cost === undefined || d.money < cost ? "disabled" : ""}>
      <span><b>${title} <i>${"▰".repeat(n)}${"▱".repeat(3 - n)}</i></b>
      <small>${upgrades[i][1]}</small></span>
      <strong>${cost === undefined ? "MAX" : "◆ " + cost}</strong></button>`;
  };
  return menu(
    panel(
      kicker(d) + " &nbsp; / &nbsp; Leg " + ((d.index % 3) + 1) + " complete",
      stage(d.index).name,
      `<div class="stats">${clock(report.time)} &nbsp; · &nbsp; ${report.kills} wrecks &nbsp; · &nbsp; ${report.rams ?? 0} rams &nbsp; · &nbsp; ${report.counters ?? 0} counters &nbsp; · &nbsp; ${report.shots ?? 0} Deadeye &nbsp; · &nbsp; +${report.money} scrap</div>
    ${route(d)}
    ${
      d.index < 17
        ? `<div class="money"><h3>Garage</h3><strong>◆ ${d.money} scrap</strong></div>
    <div class="mods">${upgrades.map(([title], i) => item(title, i)).join("")}</div>
    <div class="tuning">${tunes.map(([name, description], i) => `<button data-act="tune${i}" aria-pressed="${(d.tune ?? 0) === i}"><b>${name}</b><small>${description}</small></button>`).join("")}</div>`
        : ""
    }
    ${end ? "" : `<p class="next"><b>Next &nbsp; / &nbsp; ${next.name}</b> &nbsp; ${next.tip}</p>`}
    ${row(button("go", end ? "Meet the crew" : "Drive", true), button("journal", d.tapes.includes(d.index) ? "Archive  •  New tape" : "Archive"), button("home", "Title screen"))}
    `,
      true,
    ),
    d,
  );
}
export function journal(d: Save) {
  const tape = (i: number) =>
    `<h3>${pad(i + 1)} &nbsp; ${stage(i).name}</h3><p>${stage(i).tape}</p>`;
  return menu(
    panel(
      "Road archive",
      "Convoy log",
      row(button("back", "Back", true)) +
        route(d) +
        `<h3>Town votes &nbsp; / &nbsp; ${votes(d)} of 5</h3>
    ${d.choices.map((j, i) => `<p><b>${book[i].region}</b> &nbsp; ${book[i].picks![j].name} &nbsp; · &nbsp; ${book[i].picks![j].effect}</p>`).join("")}
    <h3>Tapes &nbsp; / &nbsp; ${d.tapes.length} of 18</h3>
    ${d.tapes.length ? [...d.tapes].reverse().map(tape).join("") : "<p>Drive over the purple tape on each leg to collect a piece of the basin’s history.</p>"}` +
        row(button("back", "Back")),
      true,
    ),
    d,
  );
}
export function ending(d: Save) {
  return menu(
    panel(
      "Redline Meridian &nbsp; / &nbsp; Campaign complete",
      resolutions[d.ending].name,
      `<p>${d.story ? "Story" : "Driver"} &nbsp; · &nbsp; ${clock(d.time)} on the road</p>
    <p>${d.kills} wrecks &nbsp; · &nbsp; ${d.jumps} jumps &nbsp; · &nbsp; Best chain ×${d.bestChain}</p>
    <p>${votes(d)} of 5 votes &nbsp; · &nbsp; ${d.tapes.length} of 18 tapes</p>
    ${row(button("home", "Title screen", true), button("replay", "Replay ending"), button("journal", "Archive"))}`,
    ),
    d,
  );
}
export function stopped(r: Road, lost: boolean, safe: boolean, auto: boolean) {
  const d = r.save;
  return menu(
    panel(
      kicker(d),
      lost ? r.reason : "Paused",
      `
    <h3>${r.leg.name} &nbsp; · &nbsp; ${r.objective}</h3>
    <p class="tune-label">Jackal / ${tunes[d.tune ?? 0][0]} &nbsp; · &nbsp; ${tunes[d.tune ?? 0][1]}</p>
    <p>${r.leg.tip}</p>
    ${!safe ? "<p>Storage unavailable. Progress lasts until this page closes.</p>" : ""}
    ${row(lost ? button("restart", "Retry leg", true) : button("resume", "Resume", true), lost && !d.story ? button("ease", "Switch to Story") : button("auto", auto ? "Auto-fire on" : "Auto-fire off"), button("manual", "Controls"))}
    ${row(lost ? "" : button("restart", "Restart leg"), button("journal", "Archive"), button("home", "Title screen"))}
    `,
    ),
  );
}
