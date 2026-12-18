import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";
import { dive, type Sortie } from "./campaign.ts";
import { F } from "./sim.ts";

export class Sound {
  ctx?: AudioContext;
  hum?: OscillatorNode;
  muted = false;
  stop() {
    this.hum?.stop();
    this.hum = undefined;
    this.ctx = undefined;
    releaseGameAudio();
  }
  start() {
    if (this.muted || this.hum) return;
    const ctx = (this.ctx = gameAudio());
    if (!ctx) return;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 260;
    gain.gain.value = 0.071;
    this.hum = ctx.createOscillator();
    this.hum.type = "sawtooth";
    this.hum.frequency.value = 54;
    this.hum.connect(filter).connect(gain).connect(gameOutput(ctx));
    this.hum.start();
    this.tone(85, 355, 0.61, 0.12);
  }
  tone(hz: number, end: number, seconds: number, level: number) {
    const c = this.ctx;
    if (!c) return;
    const osc = c.createOscillator(),
      amp = c.createGain(),
      now = c.currentTime;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(hz, now);
    osc.frequency.exponentialRampToValueAtTime(end, now + seconds);
    amp.gain.setValueAtTime(0.001, now);
    amp.gain.exponentialRampToValueAtTime(level, now + 0.009);
    amp.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(amp).connect(gameOutput(c));
    osc.start();
    osc.stop(now + seconds);
  }
  update(f: Int32Array, s: Sortie) {
    if (!this.hum || !this.ctx) return;
    const t = f[F.tick];
    if (f[F.transition] > 0 && f[F.transition] < 112) return;
    if (s.ready) this.tone(615, 915, 0.21, 0.08);
    if (s.roll === 28) this.tone(480, 80, 0.4, 0.22);
    if (s.blast === 36) this.tone(310, 36, 0.64, 0.33);
    if (s.phase === "approach" && s.display === 54 && s.chain > 0)
      this.tone(493, 693 + 100 * s.chain, 0.28, 0.15);
    if (
      s.phase === "boss" &&
      f[F.stage] === 3 &&
      (f[F.age] % 230 === 24 || (s.dual && f[F.age] % 230 === 126))
    )
      this.tone(190, 620, 0.81, 0.12);
    const warning = dive(f);
    if (warning?.ticks === 46 || warning?.ticks === 28)
      this.tone(460, warning.ticks === 46 ? 530 : 845, 0.15, 0.095);
    if (t % 4 === 0)
      this.hum.frequency.setTargetAtTime(
        45 + Math.abs(f[F.vx]) * 0.41 + f[F.vy] * 0.24,
        this.ctx.currentTime,
        0.09,
      );
    if (t % 9 === 0 && f[F.locked]) this.tone(940, 140, 0.12, 0.08);
    if (t % 18 === 0)
      this.tone([82, 82, 123, 110, 73, 73, 110, 98][Math.floor(t / 36) % 8], 63, 0.29, 0.09);
    if (f[F.pulse] === 72) this.tone(90, 1490, 0.77, 0.27);
    if (f[F.shield] === 90) this.tone(243, 24, 0.57, 0.4);
    if (f[F.transition] === 112) {
      this.tone(182, 25, 1.59, 0.56);
      this.tone(630, 45, 0.95, 0.22);
    }
  }
}
