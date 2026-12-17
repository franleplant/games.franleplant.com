import { prompt, type Word, type Language } from "./route.ts";
import {
  canPlayRecording,
  playRecording,
  stopRecording,
  type Guide,
} from "./recording.ts";
import { clips, guides } from "./clips.ts";

function engine() {
  try {
    if ("SpeechSynthesisUtterance" in window) return window.speechSynthesis;
  } catch {
    /* speech can be disabled by the device */
  }
}

function localVoice(synth: SpeechSynthesis, lang: Language) {
  const voices = synth
    .getVoices()
    .filter(
      (v) => v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === lang,
    );
  const preferred = lang === "en" ? "en-us" : "es-ar";
  return (
    voices.find((v) => v.lang.toLowerCase().replace("_", "-") === preferred) ??
    voices.find((v) => v.default) ??
    voices[0]
  );
}

let playing: SpeechSynthesisUtterance | undefined;
let timeout = 0;
export function stopSpeech() {
  stopRecording();
  if (!playing) return;
  clearTimeout(timeout);
  playing = undefined;
  try {
    engine()?.cancel();
  } catch {
    /* allow silent play */
  }
}
export function hasVoice(lang: Language) {
  if (canPlayRecording()) return true;
  try {
    const synth = engine();
    return !!synth && !!localVoice(synth, lang);
  } catch {
    return false;
  }
}

export function guide(key: Guide) {
  stopSpeech();
  void playRecording([guides[key]], () => {});
}

export function speak(
  word: Word,
  lang: Language,
  unavailable: () => void,
  intro?: Guide,
) {
  stopSpeech();
  const clip = clips[word][lang];
  void playRecording(intro ? [guides[intro], clip] : [clip], () =>
    synthesize(word, lang, unavailable),
  );
}

function synthesize(word: Word, lang: Language, unavailable: () => void) {
  try {
    const synth = engine();
    const voice = synth && localVoice(synth, lang);
    if (!synth || !voice) return unavailable();
    const line = new SpeechSynthesisUtterance(prompt(word, lang));
    playing = line;
    line.lang = voice.lang;
    line.voice = voice;
    line.volume = 0.9;
    line.rate = lang === "en" ? 0.8 : 0.91;
    const finish = (silent: boolean) => {
      if (playing !== line) return;
      clearTimeout(timeout);
      playing = undefined;
      if (silent) unavailable();
    };
    line.onstart = () => {
      if (playing === line) clearTimeout(timeout);
    };
    line.onerror = () => finish(true);
    line.onend = () => finish(false);
    timeout = window.setTimeout(() => finish(true), 2400);
    synth.speak(line);
  } catch {
    stopSpeech();
    unavailable();
  }
}
