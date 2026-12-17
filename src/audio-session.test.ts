import assert from "node:assert/strict";
import { test } from "node:test";
import { gameAudio, gameOutput, releaseGameAudio } from "./audio-session.ts";

test("Safari playback starts on demand, recovers after interruption, and respects mute", () => {
  const events = new EventTarget();
  const page = Object.assign(new EventTarget(), { hidden: false });
  const session = { type: "auto" };
  let resumes = 0;
  let outputs = 0;
  class Audio {
    createGain() {
      return {
        context: this,
        connect() {
          outputs++;
        },
        disconnect() {
          outputs--;
        },
      };
    }
    state = "suspended";
    async resume() {
      resumes++;
      this.state = "running";
    }
  }
  const globals = { window: events, document: page, AudioContext: Audio };
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  Object.defineProperty(navigator, "audioSession", { configurable: true, value: session });
  try {
    assert.equal(resumes, 0);
    const ctx = gameAudio() as unknown as Audio;
    assert.equal(ctx.state, "running");
    assert.equal(session.type, "playback");
    events.dispatchEvent(new Event("click"));
    assert.equal(resumes, 1);
    ctx.state = "interrupted";
    events.dispatchEvent(new Event("touchend"));
    assert.equal(ctx.state, "running");
    page.hidden = true;
    page.dispatchEvent(new Event("visibilitychange"));
    assert.equal(session.type, "auto");
    ctx.state = "interrupted";
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    assert.equal(ctx.state, "running");
    assert.equal(session.type, "playback");
    const bus = gameOutput(gameAudio()!);
    assert.equal(gameOutput(gameAudio()!), bus);
    assert.equal(outputs, 1);
    releaseGameAudio();
    assert.equal(outputs, 0);
    ctx.state = "suspended";
    events.dispatchEvent(new Event("keydown"));
    assert.equal(ctx.state, "suspended");
    assert.equal(session.type, "auto");
    assert.equal(gameAudio(), ctx);
    assert.notEqual(gameOutput(gameAudio()!), bus);
    assert.equal(ctx.state, "running");
  } finally {
    Reflect.deleteProperty(navigator, "audioSession");
    for (const name of Object.keys(globals)) Reflect.deleteProperty(globalThis, name);
  }
});
