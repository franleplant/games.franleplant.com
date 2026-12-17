import type { Cue } from "./game.ts";
import { gameAudio, releaseGameAudio } from "../../src/audio-session.ts";

export class Sound {
  muted = false;
  private ctx?: AudioContext;
  private mix?: GainNode;
  private next = 0;
  private beat = 0;
  enable() {
    if (this.muted) {
      if (this.mix) this.mix.gain.value = 0;
      releaseGameAudio();
      return;
    }
    const next = gameAudio();
    if (!next) return;
    if (this.ctx !== next || !this.mix) {
      this.ctx = next;
      this.mix = next.createGain();
      this.mix.connect(next.destination);
    }
    this.mix.gain.value = 0.48;
  }
  private note(
    hz: number,
    volume: number,
    delay: number,
    decay: number,
    end = hz,
    type: OscillatorType = "sine",
  ) {
    if (!this.ctx || !this.mix || this.muted) return;
    const c = this.ctx,
      o = c.createOscillator(),
      g = c.createGain();
    const t = c.currentTime + delay;
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(end, t + decay);
    o.type = type;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g);
    g.connect(this.mix);
    o.start(t);
    o.stop(t + decay + 0.01);
  }
  play(cue: Cue | "menu") {
    if (cue === "jump") this.note(292, 0.14, 0, 0.23, 611);
    if (cue === "land") this.note(132, 0.16, 0, 0.19, 50);
    if (cue === "lost") this.note(413, 0.17, 0, 0.68, 78, "triangle");
    if (cue === "scatter") this.note(822, 0.12, 0, 0.41, 112);
    if (cue === "crack") this.note(180, 0.08, 0.03, 0.31, 70, "triangle");
    const tunes: Partial<Record<typeof cue, number[]>> = {
      chime: [587, 1174],
      menu: [440, 659],
      bell: [294, 440, 587, 880],
      open: [294, 440, 587, 880, 1174, 1479],
      wing: [987, 1318, 1760],
      finish: [392, 494, 587, 784, 988, 1174, 1568],
    };
    const motif = tunes[cue];
    motif?.forEach((n, i) => {
      const delay = i * (cue === "wing" ? 0.067 : 0.129);
      this.note(n, 0.235, delay, 1.7);
      this.note(n * 2.014, 0.053, delay, 0.86);
    });
  }
  music(level: number) {
    const c = this.ctx;
    if (!c || this.muted || c.currentTime < this.next) return;
    const n = [220, 247, 196, 262, 220, 165][level];
    const tune = [1, 1.5, 2, 2.25, 2.5, 3, 4, 4.5, 5];
    const phrase = [0, 2, 4, 3, 5, 4, 3, 1, 1, 2, 3, 5, 6, 5, 3, 2];
    const index = this.beat % 16;
    this.note(n * tune[phrase[index]], 0.048, 0, 1.6);
    if (index % 4 === 0)
      this.note(n * [0.5, 0.375, 0.333, 0.375][index / 4], 0.09, 0, 2.9, undefined, "triangle");
    this.next = c.currentTime + [0.58, 0.38, 0.38, 1.24][this.beat % 4];
    this.beat++;
  }
}
