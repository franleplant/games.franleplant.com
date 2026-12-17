import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";
let audio: AudioContext | undefined;
let quiet = false;
export function enable() {
  if (!quiet) audio = gameAudio();
}
export function toggle() {
  quiet = !quiet;
  if (quiet) releaseGameAudio();
  else enable();
  tone(620, 0.12);
  return quiet;
}
export function tone(hz: number, duration = 0.09, delay = 0, to = hz) {
  if (!audio || quiet) return;
  const start = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const volume = audio.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(hz, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + duration);
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(0.15, start + 0.008);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(volume).connect(gameOutput(audio));
  osc.start(start);
  osc.stop(start + duration);
}
