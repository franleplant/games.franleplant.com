import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";
let enabled = true;

export function toggleSound(on: boolean) {
  enabled = on;
  if (!enabled) releaseGameAudio();
}

function note(from: number, to: number, time: number, delay = 0, volume = 0.12) {
  if (!enabled) return;
  const audio = gameAudio();
  if (!audio) return;
  const at = audio.currentTime + delay;
  const tone = audio.createOscillator();
  const envelope = audio.createGain();
  tone.type = "sine";
  tone.frequency.setValueAtTime(from, at);
  tone.frequency.exponentialRampToValueAtTime(to, at + time * 0.65);
  envelope.gain.setValueAtTime(0.0001, at);
  envelope.gain.exponentialRampToValueAtTime(volume, at + 0.01);
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + time);
  tone.connect(envelope).connect(gameOutput(audio));
  tone.start(at);
  tone.stop(at + time);
}

export function sound(event: "hop" | "land" | "blocked" | "undo" | "button" | "win") {
  switch (event) {
    case "hop":
      note(350, 953, 0.16);
      break;
    case "land":
      note(490, 180, 0.17);
      note(740, 1120, 0.09, 0.045, 0.035);
      break;
    case "blocked":
      note(155, 109, 0.16);
      break;
    case "undo":
      note(700, 345, 0.19);
      break;
    case "button":
      note(570, 740, 0.12);
      break;
    case "win":
      [523, 659, 784, 1047, 1319].forEach((n, i) => note(n, n, 0.53, i * 0.09));
      break;
  }
}
