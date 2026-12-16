import type { Cue } from "./game.ts";

let ctx: AudioContext | undefined;
export function unlock() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    /* Sound is optional on browsers without Web Audio. */
  }
}
export function sound(c: Cue | "go" | "click", n = 0) {
  const ac = ctx;
  if (!ac) return;
  function note(
    f: number,
    end: number,
    duration: number,
    volume: number,
    wave: OscillatorType = "sine",
    delay = 0,
  ) {
    if (!ac) return;
    const now = ac.currentTime + delay,
      osc = ac.createOscillator(),
      amp = ac.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(end, now + duration);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(volume, now + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp).connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration);
  }
  function arp(notes: number[], base: number) {
    notes.forEach((n, i) => {
      const f = base * 2 ** (n / 12);
      note(f, f * 0.995, 0.48, 0.105, "triangle", i * 0.105);
      note(f * 2, f * 2, 0.29, 0.034, "sine", i * 0.105);
    });
  }
  switch (c) {
    case "go":
      arp([0, 7, 12, 14, 19], 220);
      break;
    case "click":
      note(580, 830, 0.12, 0.06);
      break;
    case "slash":
      note(950, 87, 0.155, 0.055, "sawtooth");
      note(2400, 380, 0.11, 0.03, "triangle");
      break;
    case "hit":
      arp([[0, 3, 5, 7, 10, 12, 15, 17, 19][n]], 330);
      note(169, 46, 0.2, 0.185, "triangle");
      break;
    case "heal":
      arp([12, 19, 24], 261);
      break;
    case "guard":
      note(286, 201, 0.13, 0.07, "square");
      break;
    case "break":
      note(400, 50, 0.21, 0.046, "square");
      note(1511, 1802, 0.35, 0.06);
      break;
    case "hurt":
      note(193, 39, 0.46, 0.14, "sawtooth");
      break;
    case "fire":
      note(470, 211, 0.15, 0.05);
      break;
    case "spawn":
      note(115, 214, 0.34, 0.069);
      break;
    case "wave":
      arp([0, 5, 7, 12], 294);
      break;
    case "win":
      arp([0, 4, 7, 12, 16, 19, 24, 19, 24], 247);
      break;
    case "lose":
      arp([12, 7, 3, 0, -5], 196);
      break;
  }
}
