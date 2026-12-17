import { gameAudio, gameOutput } from "../../src/audio-session.ts";
import type { guides } from "./clips.ts";
import recording from "./voice.mp3";

type Clip = readonly [offset: number, duration: number];
export type Guide = keyof typeof guides;
let decoded: Promise<AudioBuffer> | undefined;
let decodeFailed = false;
let request = 0;
const playing = new Set<AudioBufferSourceNode>();

export function canPlayRecording() {
  return !decodeFailed && typeof AudioContext !== "undefined";
}

export function stopRecording() {
  ++request;
  for (const voice of playing) {
    voice.stop();
    voice.disconnect();
  }
  playing.clear();
}

function schedule(
  ctx: AudioContext,
  audio: AudioBuffer,
  clip: Clip,
  at: number,
) {
  const voice = ctx.createBufferSource();
  voice.buffer = audio;
  voice.connect(gameOutput(ctx));
  voice.onended = () => {
    playing.delete(voice);
    voice.disconnect();
  };
  const [offset, length] = clip;
  voice.start(at, offset / 1000, length / 1000);
  playing.add(voice);
  return at + length / 1000;
}

export async function playRecording(clips: Clip[], fallback: () => void) {
  const id = request;
  const ctx = canPlayRecording() && gameAudio();
  if (!ctx) return fallback();
  try {
    decoded ??= ctx.decodeAudioData(
      Uint8Array.from(atob(recording), (c) => c.charCodeAt(0)).buffer,
    );
    const audio = await decoded;
    // The child may have muted, picked a different word, or left this scene during decode.
    if (id !== request || document.hidden) return;
    let at = ctx.currentTime;
    for (const clip of clips) at = schedule(ctx, audio, clip, at) + 0.12;
  } catch {
    if (request !== id) return;
    stopRecording();
    decodeFailed = true;
    fallback();
  }
}
