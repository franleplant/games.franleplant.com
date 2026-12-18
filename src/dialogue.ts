import { gameAudio, gameOutput } from "./audio-session.ts";

// Decode a single utterance at a time. A late decode must never speak over
// the next line when the player skips ahead, mutes or leaves the scene.
export class VoiceTrack {
  private bytes?: Uint8Array;
  private playing?: AudioBufferSourceNode;
  private sequence = 0;
  private recording: string;
  private cues: Record<string, [number, number]>;

  constructor(recording: string, cues: Record<string, [number, number]>) {
    this.recording = recording;
    this.cues = cues;
  }

  stop() {
    this.sequence++;
    if (this.playing) {
      this.playing.onended = null;
      this.playing.stop();
      this.playing.disconnect();
      this.playing = undefined;
    }
  }

  async play(line: string, done?: () => void) {
    this.stop();
    const id = this.sequence;
    const cue = this.cues[line];
    if (!cue || document.hidden) return;
    const ctx = gameAudio();
    if (!ctx) return;
    try {
      this.bytes ??= Uint8Array.from(atob(this.recording), (c) =>
        c.charCodeAt(0),
      );
      const [start, size] = cue;
      const sound = await ctx.decodeAudioData(
        this.bytes.slice(start, start + size).buffer,
      );
      if (id !== this.sequence || document.hidden) return;
      const source = ctx.createBufferSource();
      this.playing = source;
      source.buffer = sound;
      source.connect(gameOutput(ctx));
      source.onended = () => {
        source.disconnect();
        if (this.sequence !== id) return;
        this.playing = undefined;
        done?.();
      };
      source.start();
    } catch {
      // Subtitles and manual advancement remain available without audio.
    }
  }
}
