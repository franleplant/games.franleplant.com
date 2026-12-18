import { hues } from "./art.ts";
import {
  names,
  skills,
  kits,
  kitCost,
  exposure,
  pace,
  type Board,
  type Scene,
} from "./engine.ts";
import {
  acts,
  verdicts,
  support,
  coda,
  secret,
  favor,
  speakers,
} from "./story.ts";
import { jobs } from "./jobs.ts";
import type { Save } from "./progress.ts";
const icons = {
  sound: "M3 10v4h4l5 5V5L7 10z M15 8q4 4 0 8 M18 5q7 7 0 14",
  silent: "M3 10v4h4l5 5V5L7 10z M16 9l6 6 M16 15l6-6",
  letter: "M2 5h20v14H2z M2 5l10 8L22 5",
  star: "M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z",
  boat: "M2 15h20l-5 5H7z M11 2v10H3z M14 5v7h6z",
  undo: "M4 5v7h7 M4 12c5-10 20-8 16 3-1 3-4 5-8 5",
  eye: "M2 12q10-15 20 0-10 15-20 0 M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  lens: "M17 17l5 5 M2 10a8 8 0 1 0 16 0 8 8 0 1 0-16 0 M6 10h8 M10 6v8",
  veil: "M2 6l10 4 10-4-2 10-8 4-8-4z M6 12l3 1 M15 13l3-1",
  snare: "M9 13l-6 6 2 3 8-8a6 6 0 1 0-4-1 M14 7l2 2 M6 17l3 3",
  aria: "M8 16V6l12-3v11 M8 9l12-3 M8 16q-6-1-6 3t6-1z M20 13q-6-1-6 3t6-1z",
  end: "M6 3l9 9-9 9 M18 4v16",
  duet: "M5 15V6l8-2v8 M5 15q-4 0-4 2.5t4-.5z M13 12q-4 0-4 2.5t4-.5z M19 9v8 M15 13h8 M15 18v4 M13 20h4",
  kit: "M8 3h8 M10 3v6L4 19l2 2h12l2-2-6-10V3 M8 14h8",
  time: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0 M12 5v7l5 3",
};
export function icon(id: keyof typeof icons) {
  return (
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    icons[id] +
    '"/></svg>'
  );
}
export function button(
  id: string,
  label: string,
  style = "",
  disabled = false,
  title = "",
) {
  return (
    '<button data-act="' +
    id +
    '" class="' +
    style +
    '"' +
    (disabled ? " disabled" : "") +
    (title ? ' title="' + title + '" aria-label="' + title + '"' : "") +
    ">" +
    label +
    "</button>"
  );
}
export const portrait = (who: number) =>
  '<span class="face f' + who + '" aria-hidden="true"></span>';
export const small = (s: string) => '<span class="small">' + s + "</span>";
export const primary = (id: string, label: string) =>
  button(id, label + " " + icon("end"), "primary");
export function home(existing?: Save) {
  const chapter = existing?.jobs.length ?? 0;
  return (
    '<div class="hero"><div class="ornament">◆</div><h1><i>The</i> Velvet<br><em>Hour</em></h1>' +
    "<p>Every night, a city forgets an hour.<br>Tonight, you’re stealing it back.</p>" +
    '<div class="actions">' +
    primary("go", existing ? "Continue" : "Begin the heist") +
    (existing ? button("new", "New game") : button("mode", "Story mode")) +
    "</div>" +
    small(
      existing
        ? chapter === jobs.length
          ? "The last bell"
          : "Heist " + (chapter + 1) + " · " + jobs[chapter].title
        : "A turn-based heist in seven acts",
    ) +
    "</div>"
  );
}

export function brief(save: Save) {
  const index = save.jobs.length,
    job = jobs[index],
    previous = favor(save);
  return (
    '<article class="screenplay">' +
    '<div class="caption">' +
    small(
      "Act " +
        String(index + 1).padStart(2, "0") +
        " &nbsp; / &nbsp; " +
        job.time +
        " &nbsp; / &nbsp; " +
        job.place,
    ) +
    "<h1>" +
    job.title +
    "</h1>" +
    (previous ? '<p class="after">' + previous + "</p>" : "") +
    "</div>" +
    '<div class="conversation"><div id="speech"></div>' +
    '<div class="brief"><b>' +
    icon("star") +
    " " +
    job.loot +
    "</b>" +
    job.rule +
    "</div>" +
    '<div class="actions">' +
    (support(save).letters >= 2
      ? button("journal", icon("kit") + kits[save.kit].name)
      : "") +
    primary("start", index ? "Enter the heist" : "Enter the quay") +
    "</div></div></article>"
  );
}
export function speech(index: number, line: number) {
  const { lines } = acts[index];
  const [id, words] = lines[line];
  const controls = lines
    .map((_, i) =>
      button(
        "line" + i,
        "",
        "dot " + (line === i ? "live" : ""),
        false,
        "Dialogue " + (i + 1),
      ),
    )
    .join("");
  return (
    '<div class="voice" style="--tone:' +
    (hues[id] ?? "#ffdb9c") +
    '">' +
    portrait(id) +
    '<div><div class="speaker">' +
    speakers[id] +
    " <span>" +
    (line + 1) +
    " / " +
    lines.length +
    "</span>" +
    '<div class="rail">' +
    controls +
    "</div></div><p>" +
    words +
    "</p></div>" +
    (line < lines.length - 1
      ? button("line" + (line + 1), icon("end"), "next", false, "Next line")
      : button("line0", icon("undo"), "next", false, "Replay scene")) +
    "</div>"
  );
}
function bond(level: number, who: number) {
  return level >= 4
    ? "+1 stride & " + (who === 1 ? "all gates open" : "long Aria")
    : level >= 2
      ? (who === 1 ? "Gates open" : "Aria reaches 5") + " · stride at 4"
      : who === 1
        ? "Open all gates at 2"
        : "Extend Aria at 2";
}
export function result(s: Scene, b: Board) {
  const story = acts[s.index];
  return (
    '<article class="paper">' +
    small("Heist " + (s.index + 1) + " &nbsp; · &nbsp; Complete") +
    "<h1>" +
    (b.alarm ? "Clean getaway" : "Unseen") +
    "</h1>" +
    '<div class="rating">' +
    icon("time") +
    b.beat +
    " beats · Par " +
    s.level.par +
    " &nbsp; " +
    icon("eye") +
    b.alarm +
    " alarm &nbsp; " +
    icon("letter") +
    (b.letter ? "Found" : "Missed") +
    "</div>" +
    "<p>" +
    story.find +
    "</p>" +
    (b.letter
      ? "<details><summary>" +
        icon("letter") +
        " " +
        story.letter[0] +
        "</summary><p>" +
        story.letter[1] +
        "</p></details>"
      : "") +
    (story.issue
      ? '<p class="ask">' +
        story.issue +
        "</p>" +
        story.choices
          .map((label, i) =>
            button(
              "side" + (i + 1),
              portrait(i + 1) +
                "<div>" +
                label +
                small(
                  "+1 " +
                    names[i + 1] +
                    " trust · " +
                    bond((i ? s.iva : s.teo) + 1, i + 1),
                ) +
                "</div>",
              "choice",
            ),
          )
          .join("")
      : primary("side0", "Hear the last bell")) +
    '<div class="actions">' +
    button("undo", icon("undo") + " Go back", "text") +
    button("retry", "Retry heist", "text") +
    "</div></article>"
  );
}
export function finale(save: Save) {
  if (save.ending >= 0) {
    const v = verdicts[save.ending];
    return (
      '<article class="paper">' +
      small("Dawn &nbsp; · &nbsp; Ending " + (save.ending + 1) + " of 3") +
      "<h1>" +
      v.end +
      "</h1><p>" +
      v.text +
      "</p>" +
      coda(save)
        .map((line) => "<p>" + line + "</p>")
        .join("") +
      '<div class="ornament">◆</div>' +
      small(
        save.jobs.filter((j) => j.alarm === 0).length +
          " unseen &nbsp; · &nbsp; " +
          support(save).letters +
          " letters &nbsp; · &nbsp; " +
          save.jobs.reduce((n, j) => n + j.beat, 0) +
          " beats",
      ) +
      '<div class="actions">' +
      primary("again", "Another ending") +
      button("new", "New game") +
      "</div></article>"
    );
  }
  return (
    '<article class="paper">' +
    small("23:59 &nbsp; · &nbsp; The verdict") +
    "<h1>One last turn</h1><p>The heart is warm in your hands. Your mother lets go of the winding key.</p>" +
    verdicts
      .map((v, i) => {
        const locked = i === 2 && !secret(save);
        return button(
          "verdict" + i,
          "<div><b>" +
            v.name +
            "</b>" +
            (locked
              ? "Needs five letters and two trust with each friend."
              : v.action) +
            "</div>",
          "choice",
          locked,
        );
      })
      .join("") +
    "</article>"
  );
}
export function ability(s: Scene, who: number) {
  return [
    "Leap up to 4 tiles. Stay unseen through the next patrol.",
    "Open gates or disable a guard for 2 beats. Reach 5.",
    "Pick a tile. Guards within " +
      (s.iva >= 2 ? 5 : 3) +
      " turn to face it for two beats.",
  ][who];
}
export function outlook(s: Scene, b: Board, planning = false) {
  if (b.alarm >= s.limit) return "<b>Capture on this move</b>";
  if (b.won) return "Escape on this move";
  const risk = exposure(s, b);
  const prefix = planning ? "After move · " : "";
  if (!risk.length) return prefix + "Safe next beat";
  const cost =
    b.alarm + risk.length >= s.limit ? "Capture" : "+" + risk.length + " alarm";
  return (
    prefix +
    "<b>" +
    risk.map((j) => names[j]).join(", ") +
    " · " +
    cost +
    " next beat</b>"
  );
}
export function planLabel(b: Board, plan: Board, who: number, skill: boolean) {
  const notes = [skill ? skills[who] : "Move", "1 action"];
  if (b.duet !== "ready" && plan.duet === "ready") notes.push("Unlock Duet");
  if (plan.guards.some((guard, i) => guard.stunned > b.guards[i].stunned))
    notes.push("Disable watch");
  if (plan.door && !b.door) notes.push("Open gates");
  if (plan.letter && !b.letter) notes.push("Letter");
  const prizes = plan.taken.length - b.taken.length;
  if (prizes) notes.push(prizes === 1 ? "Prize" : prizes + " prizes");
  if (plan.alarm > b.alarm) notes.push("+1 alarm now");
  return notes.join(" · ");
}
export function panel(
  s: Scene,
  b: Board,
  who: number,
  skill: boolean,
  undo: boolean,
) {
  const risk = exposure(s, b),
    ready = b.taken.length === s.targets.length;
  const cd = b.cooldown[who],
    tired = !b.energy[who],
    kit = kits[s.kit];
  const dials = Array.from(
    { length: s.limit },
    (_, i) => '<i class="' + (b.alarm > i ? "red" : "") + '"></i>',
  ).join("");
  const info = ready ? "Reach the boat" : s.level.loot;
  return (
    '<div class="mission">' +
    small("Act " + (s.index + 1) + " &nbsp; · &nbsp; " + s.level.time) +
    "<h2>" +
    s.level.title +
    "</h2>" +
    '<div class="goal">' +
    icon(ready ? "boat" : "star") +
    info +
    "<strong>" +
    b.taken.length +
    "/" +
    s.targets.length +
    "</strong>" +
    '<span class="' +
    (b.letter ? "found" : "") +
    '">' +
    icon("letter") +
    "</span></div></div>" +
    '<div class="timing"><b>Beat ' +
    b.beat +
    '</b> <span>Alarm</span><span class="dial">' +
    dials +
    "</span></div>" +
    '<div class="dock"><div class="crew">' +
    b.crew
      .map((_, j) =>
        button(
          "crew" + j,
          portrait(j) +
            "<kbd>" +
            (j + 1) +
            "</kbd><span>" +
            names[j] +
            "<em>" +
            ("◆".repeat(b.energy[j]) +
              "◇".repeat(Math.max(0, 2 - b.energy[j]))) +
            "</em></span>",
          (j === who ? "active " : "") + (b.energy[j] ? "" : "spent"),
          false,
          names[j] + " · " + b.energy[j] + " actions left (" + (j + 1) + ")",
        ),
      )
      .join("") +
    "</div>" +
    '<div class="ability"><div class="detail">' +
    small(names[who] + " &nbsp; / &nbsp; Move " + pace(s, who)) +
    "<p>" +
    ability(s, who) +
    "</p></div>" +
    button(
      "skill",
      icon((["veil", "snare", "aria"] as const)[who]) +
        (skill ? "Cancel" : skills[who]) +
        (cd ? " · " + cd : "<kbd>Q</kbd>"),
      "skill " + (skill ? "selected" : ""),
      tired || cd > 0,
      skills[who] + ". " + ability(s, who),
    ) +
    button(
      "kit",
      icon("kit") + kit.name,
      "item",
      b.used || (s.kit === 0 && !b.alarm),
      kit.name + " · " + kit.rule,
    ) +
    "</div>" +
    button(
      "duet",
      icon("duet") + "Duet<kbd>X</kbd>",
      "duet " + (b.duet === "ready" ? "lit" : ""),
      b.duet === "spent",
      "Use two skills in one beat to unlock Duet",
    ) +
    '<div class="turn">' +
    button("undo", icon("undo") + "Undo<kbd>Z</kbd>", "undo", !undo) +
    button(
      "end",
      icon("end") + "End beat<kbd>E</kbd>",
      "primary " + (risk.length ? "warn" : ""),
    ) +
    "</div></div>" +
    '<div class="forecast"></div>'
  );
}
export function tools(look: boolean, zoom: boolean) {
  return (
    button(
      "look",
      icon("eye") + (look ? "Now" : "Next"),
      look ? "selected" : "",
      false,
      "Preview the next patrol (F)",
    ) +
    button(
      "zoom",
      icon("lens"),
      zoom ? "selected" : "",
      false,
      "Zoom and drag the board",
    )
  );
}
export function journal(save: Save) {
  const { letters, teo, iva } = support(save),
    job = jobs[save.jobs.length];
  const used = save.actions.some((a) => a.kind === "kit");
  return (
    "<h2>Casebook</h2>" +
    (job ? "<p><b>" + job.place + "</b><br>" + job.rule + "</p>" : "") +
    '<div class="bonds">' +
    [teo, iva]
      .map(
        (v, i) =>
          "<div>" +
          portrait(i + 1) +
          "<span><b>" +
          names[i + 1] +
          " · " +
          v +
          "</b>" +
          bond(v, i + 1) +
          "</span></div>",
      )
      .join("") +
    "</div>" +
    small(used ? "Tools · Spent this heist" : "Tools · Choose one per heist") +
    kits
      .map((kit, i) =>
        button(
          "kit" + i,
          "<div><b>" +
            kit.name +
            (save.kit === i ? " · Equipped" : "") +
            "</b>" +
            kit.rule +
            (letters < kitCost[i] ? " Find " + kitCost[i] + " letters." : "") +
            "</div>",
          "choice compact",
          used || letters < kitCost[i],
        ),
      )
      .join("") +
    small("The archive · " + letters + " / 7 letters") +
    "<p>Find five letters and earn two trust with both friends for a third ending.</p>" +
    (save.jobs.length
      ? "<p>Open a heist to read its record or replay from that point.</p>"
      : "") +
    save.jobs
      .map(
        (j, i) =>
          "<details><summary>" +
          jobs[i].title +
          " &nbsp; · &nbsp; " +
          j.beat +
          " beats" +
          (!j.alarm ? " · Unseen" : "") +
          (j.letter ? " " + icon("letter") : "") +
          "</summary><p>" +
          acts[i].find +
          "</p>" +
          (j.side ? "<p>" + acts[i].choices[j.side - 1] + "</p>" : "") +
          (j.letter
            ? "<b>" + acts[i].letter[0] + "</b><p>" + acts[i].letter[1] + "</p>"
            : "") +
          button("revisit" + i, "Replay from here") +
          "</details>",
      )
      .join("")
  );
}
export function help() {
  return (
    "<h2>How to play</h2><p>Take every gold star, then get any thief to the blue boat. A thief can wait there while the others collect the last prize.</p>" +
    "<p><b>Two actions per thief</b> · Pick a portrait, then tap a lit tile to move. Use a skill, then tap its target. A skill returns after three beats. End beat to refresh everyone and move the watch. Undo any move, even a patrol.</p>" +
    "<p><b>Plan a move</b> · Hover over a lit tile or hold it on touch to preview loot and the next patrol’s alarm cost. Tap to commit. Select Next to inspect the patrol from your current positions.</p>" +
    "<p><b>Red tiles</b> · Crossing a watched tile costs one alarm per move. The orange dots show the next patrol. At the change of beat, each exposed thief costs one alarm. A full meter means capture.</p>" +
    "<p><b>Cover</b> · Trees and locked gates block sight. Moon tiles hide you. Flashing copper plates still trigger alarms through Veil. The gold captains ignore Aria.</p>" +
    "<p><b>Duet</b> · Use two thieves’ skills during the same beat. Spend the Duet once per heist to refresh a thief’s skill and add an action, or hide the crew through the next patrol. Smoke cannot stop a collision or a copper plate.</p>" +
    "<p><b>Tools</b> · Use one item for free per heist. Collect letters to unlock tools in the Casebook. Build trust to start with gates open, extend Aria or move farther. Letters count on escape.</p>" +
    "<p><b>Keyboard</b> · 1–3 pick thieves. Arrows or WASD move the cursor along the grid. Enter confirms. Q skill, X duet, R tool, F forecast, E end beat, Z undo, J casebook, M sound, Esc menu. Zoom in and drag to inspect a tile.</p>"
  );
}
