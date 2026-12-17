let audio: AudioContext | undefined;
let enabled = true;
export function unlock() {
  if (!enabled || typeof AudioContext === "undefined") return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume().catch(() => {});
  } catch {
    /* Audio is optional. */
  }
}
export function sound(on: boolean) {
  enabled = on;
  if (!on && audio?.state === "running") void audio.suspend().catch(() => {});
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
  gen.connect(gain).connect(audio.destination);
  gen.start(time);
  gen.stop(time + duration + 0.02);
}
export function chime(notes: number[]) {
  notes.forEach((n, i) => tone(n, n, 0.36, 0.112, i * 0.09, "triangle"));
}
