// Short synthesized cues, unlocked by a user gesture.
let audio: AudioContext | undefined;
let quiet = false;
export function enable() {
  if (quiet || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume();
}
export function toggle() {
  quiet = !quiet;
  enable();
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
  osc.connect(volume).connect(audio.destination);
  osc.start(start);
  osc.stop(start + duration);
}
