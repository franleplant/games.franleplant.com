import { VoiceTrack } from "../../src/dialogue.ts";
import recording from "./radio.mp3";
import { cues } from "./cues.ts";
import { alerts, cast, chapters, type Line } from "./story.ts";
import type { State } from "./sim.ts";
import { chapterIndex } from "./missions.ts";
const track = new VoiceTrack(recording, cues);
let timer = 0,
  repeatAt = 0,
  busyUntil = 0,
  enabled = true;
const length = (line: Line) => Math.max(2100, cues[line[1]][1] / 6 + 350);
export function silence() {
  clearTimeout(timer);
  busyUntil = repeatAt = 0;
  track.stop();
}
export function voices(value: boolean) {
  enabled = value;
  if (!enabled) track.stop();
}
export function say(line: Line) {
  if (enabled) void track.play(line[1]);
}
export function portrait(node: HTMLElement, speaker: number) {
  node.style.backgroundPosition =
    (speaker % 2) * 100 + "% " + Math.floor(speaker / 2) * 100 + "%";
}
export function speak(node: HTMLElement, lines: Line[], start = 0) {
  silence();
  let index = start;
  function next() {
    const line = lines[index++];
    portrait(node.querySelector("i")!, line[0]);
    node.querySelector("b")!.textContent = cast[line[0]];
    node.querySelector("span")!.textContent = line[1];
    node.dataset.line = String(index);
    say(line);
    if (index < lines.length) timer = window.setTimeout(next, length(line));
  }
  next();
}
export function comms(s: State, prev: State | undefined) {
  const chapter = chapters[chapterIndex(s.mission)];
  if (!chapter || s.status !== "playing") return "";
  let line: Line | undefined;
  if (!prev || s.wave !== prev.wave) line = chapter.waves[s.wave - 1];
  else if (s.time >= busyUntil) {
    if (!s.pilots[0].hp && prev.pilots[0].hp) line = alerts.down;
    else if (!s.pilots[1].hp && prev.pilots[1].hp) line = alerts.other;
    else if (
      s.objective === "escort" &&
      s.integrity < 35 &&
      prev.integrity >= 35
    )
      line = alerts.critical;
    else if (
      (s.objective === "reflect" || s.objective === "light") &&
      s.remaining <= 10 &&
      prev.remaining > 10
    )
      line = alerts.time;
    else if (s.time >= repeatAt) {
      if (s.pilots.some((p, i) => p.hp && !prev.pilots[i].hp))
        line = alerts.saved;
      else if (s.charge >= 100 && prev.charge < 100) line = alerts.ready;
      if (line) repeatAt = s.time + 24;
    }
  }
  if (line) {
    busyUntil = s.time + length(line) / 1000;
    say(line);
    caption = cast[line[0]] + "  /  " + line[1];
  }
  return s.time < busyUntil ? caption : "";
}
let caption = "";
