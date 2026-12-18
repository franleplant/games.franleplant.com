import assert from "node:assert/strict";
import { test } from "node:test";
import type { Shot } from "./garden.ts";
import { Sound, campaign, nights, moonOpen, sails } from "./progress.ts";

test("existing Starfall Peak clears and nine trial wins keep Moonrise and golden sails", () => {
  assert.equal(moonOpen(), false);
  assert.equal(sails(), "plain");
  for (let i = 0; i < 9; i++) {
    campaign[i].stars = 1;
    nights[i].stars = 1;
  }
  assert.ok(moonOpen());
  assert.equal(sails(), "gold");
  for (const trial of nights) trial.stars = 1;
  assert.equal(sails(), "prism");
});

test("Petal Keep plays again after leaving the page even if the original audio session cannot resume", () => {
  const events = new EventTarget();
  const page = Object.assign(new EventTarget(), { hidden: false });
  let played = 0;
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  class Audio {
    state = "suspended";
    currentTime = 0;
    async resume() {
      if (this.state === "suspended") this.state = "running";
    }
    async close() {
      this.state = "closed";
    }
    createGain() {
      return { context: this, gain: param, connect() {}, disconnect() {} };
    }
    createOscillator() {
      return {
        frequency: param,
        connect: (gain: GainNode) => gain,
        start: () => {
          if (this.state === "running") played++;
        },
        stop() {},
      };
    }
    constructor() {
      current = this;
    }
  }
  let current!: Audio;
  const globals = { window: events, document: page, AudioContext: Audio };
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  try {
    const sound = new Sound();
    sound.unlock();
    const shot: Shot = {
      type: "shot",
      kind: 0,
      tier: 0,
      plot: 0,
      area: 0,
      target: [0, 0],
      burst: false,
      damage: 10,
      hits: 1,
      shatters: [],
    };
    current.currentTime = 90;
    sound.attack(shot);
    assert.equal(played, 1);
    current.state = "interrupted";
    page.hidden = true;
    page.dispatchEvent(new Event("visibilitychange"));
    sound.unlock();
    assert.equal(current.state, "closed");
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    sound.unlock();
    sound.attack(shot);
    assert.equal(played, 2, "the first shot after resume should play on the new clock");
    events.dispatchEvent(new Event("blur"));
    sound.unlock();
    sound.attack(shot);
    assert.equal(played, 3, "switching apps can blur the window without hiding the tab");
    current.state = "interrupted";
    sound.toggle();
    events.dispatchEvent(new Event("pagehide"));
    events.dispatchEvent(new Event("pageshow"));
    sound.unlock();
    sound.tone(440);
    assert.equal(played, 3, "manual mute survives leaving and returning");
    sound.toggle();
    assert.equal(sound.muted, false);
    assert.equal(played, 4, "unmuting should play the confirmation chime");
  } finally {
    for (const name of Object.keys(globals)) Reflect.deleteProperty(globalThis, name);
  }
});
