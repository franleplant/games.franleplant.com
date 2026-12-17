import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";

let audio: AudioContext | undefined;
let enabled = true;
export function unlock() {
  if (enabled) audio = gameAudio();
}
export function sound(on: boolean) {
  enabled = on;
  if (!enabled) releaseGameAudio();
}
export function tone(
  hz: number,
  to = hz,
  duration = 0.13,
  volume = 0.095,
  delay = 0,
  type: OscillatorType = "sine",
) {
  if (!audio || !enabled) return;
  const time = audio.currentTime + delay;
  const gen = audio.createOscillator(),
    gain = audio.createGain();
  gen.type = type;
  gen.frequency.setValueAtTime(hz, time);
  gen.frequency.exponentialRampToValueAtTime(to, time + duration);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  gen.connect(gain).connect(gameOutput(audio));
  gen.start(time);
  gen.stop(time + duration + 0.02);
}
export function chime(notes: number[]) {
  notes.forEach((n, i) => tone(n, n, 0.36, 0.112, i * 0.09, "triangle"));
}
