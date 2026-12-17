import {
  gameAudio,
  gameOutput,
  releaseGameAudio,
} from "../../src/audio-session.ts";

const motifs = {
  lift: [392, 523.25],
  arrive: [659.26, 784],
  paper: [440],
  hint: [392],
  album: [523.25, 659.26, 784, 1046.5],
};
export function chime(key: keyof typeof motifs) {
  const ctx = gameAudio();
  if (!ctx) return;
  const bus = gameOutput(ctx);
  for (const [i, hz] of motifs[key].entries()) {
    const time = ctx.currentTime + i * 0.135;
    const tone = ctx.createOscillator();
    tone.type = "sine";
    tone.frequency.value = hz;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.045, time + 0.026);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.48);
    tone.connect(gain).connect(bus);
    tone.start(time);
    tone.stop(time + 0.49);
  }
}
export { releaseGameAudio };
