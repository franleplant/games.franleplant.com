import type { Race } from "./race.ts";
import { gameAudio, releaseGameAudio } from "./audio-session.ts";
let ctx: AudioContext | undefined,
  master: GainNode,
  hum: GainNode,
  wind: BiquadFilterNode,
  engine: OscillatorNode,
  sequence = 0,
  step = 0;
export function readKey(key: string) {
  try {
    return localStorage.getItem("skyrush-" + key);
  } catch {
    return null;
  }
}
export function writeKey(key: string, value: number | boolean) {
  try {
    localStorage.setItem("skyrush-" + key, String(value));
  } catch {}
}
export let muted = readKey("muted") === "true";
export function unlock() {
  if (muted) return;
  const next = gameAudio();
  if (!next || next === ctx) return;
  ctx = next;
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.36;
  master.connect(ctx.destination);
  hum = ctx.createGain();
  hum.gain.value = 0;
  hum.connect(master);
  engine = ctx.createOscillator();
  engine.type = "triangle";
  engine.frequency.value = 60;
  engine.connect(hum);
  engine.start();
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  wind = ctx.createBiquadFilter();
  wind.type = "lowpass";
  wind.frequency.value = 480;
  noise.connect(wind);
  wind.connect(hum);
  noise.start();
}
export function toggle() {
  muted = !muted;
  if (muted) releaseGameAudio();
  else unlock();
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.36, ctx.currentTime, 0.02);
  writeKey("muted", muted);
  if (!muted) play("tick");
}
function note(
  hz: number,
  delay: number,
  duration: number,
  vol: number,
  type: OscillatorType = "sine",
  to = hz,
) {
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator(),
    gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(vol, start + 0.009);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.01);
}
const sounds = {
  tick: [620, 934],
  go: [392, 494, 587, 784],
  ring: [784, 1047],
  perfect: [988, 1319, 1568],
  miss: [235, 155],
  finished: [523, 659, 784, 1047, 988, 1319, 1568],
  boost: [165, 330],
};
export function play(cue: keyof typeof sounds) {
  if (!ctx || muted) return;
  const timing = cue === "finished" ? 0.122 : 0.067;
  sounds[cue].forEach((f, i) =>
    note(f, i * timing, cue === "finished" ? 0.74 : 0.35, 0.34, "sine", cue === "miss" ? f * 0.6 : f),
  );
}
export function audioUpdate(flying: boolean, race: Race) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rush = race.speed / race.course.base - 1;
  hum.gain.setTargetAtTime(flying ? 0.086 + rush * 0.087 : 0, t, 0.088);
  wind.frequency.setTargetAtTime(800 + 2400 * rush, t, 0.17);
  engine.frequency.setTargetAtTime(62 + 51 * rush + race.vy * 0.12 + Math.cos(24 * t) * 2, t, 0.045);
  if (!flying || muted) {
    sequence = 0;
    step = 0;
    return;
  }
  if (t < sequence) return;
  if (t - sequence > 0.15) sequence = t;
  const bass = [130.81, 98, 110, 87.31][Math.floor(step / 16) % 4];
  if (step % 4 === 0) note(132, 0, 0.23, 0.27, "sine", 39);
  if ([0, 3, 6].includes(step % 8)) note(bass, 0, 0.31, 0.19, "triangle");
  if ([2, 5, 7].includes(step % 8)) {
    const arp = [4, 6, 8, 9, 12, 8, 6, 4][Math.floor(step / 2) % 8];
    note(bass * arp, 0, 0.24, 0.071, "sine");
  }
  step++;
  sequence += 0.125;
}
