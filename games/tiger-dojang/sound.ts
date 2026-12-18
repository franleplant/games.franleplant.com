import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";
import { clips } from "./clips.ts";
import recording from "./voice.mp3";

let bytes: Uint8Array | undefined;
let token = 0;
let speech: AudioBufferSourceNode | undefined;
export function stop() {
  token++;
  speech?.stop();
  speech = undefined;
}
export function silence() {
  stop();
  releaseGameAudio();
}
export async function say(key: string, unavailable: () => void) {
  stop();
  const id = token;
  const ctx = gameAudio();
  if (!ctx) return unavailable();
  try {
    bytes ??= Uint8Array.from(atob(recording), (c) => c.charCodeAt(0));
    const [start, size] = clips[key];
    const voice = ctx.createBufferSource();
    voice.buffer = await ctx.decodeAudioData(bytes.slice(start, start + size).buffer);
    if (id !== token || document.hidden) return;
    speech = voice;
    voice.connect(gameOutput(ctx));
    voice.start();
  } catch {
    if (id === token) unavailable();
  }
}
const tones = {
  select: [480],
  good: [587, 880],
  again: [370, 294],
  win: [523, 659, 784, 1047],
};
export function ring(sound: keyof typeof tones) {
  const ctx = gameAudio();
  if (!ctx) return;
  tones[sound].forEach((freq, i) => {
    const at = ctx.currentTime + i * 0.105;
    const node = ctx.createOscillator();
    node.type = "sine";
    node.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.095, at + 0.013);
    const duration = sound === "select" ? 0.11 : 0.36;
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    node.connect(gain).connect(gameOutput(ctx));
    node.start(at);
    node.stop(at + duration);
  });
}
