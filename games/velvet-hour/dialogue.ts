import { VoiceTrack } from "../../src/dialogue.ts";
import recording from "./voice.mp3";
import { cues } from "./cues.ts";

export class Dialogue extends VoiceTrack {
  constructor() {
    super(recording, cues);
  }
}
