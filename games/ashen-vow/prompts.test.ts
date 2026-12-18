import test from "node:test";
import assert from "node:assert/strict";
import { chainStopped, promptFor } from "./prompts.ts";
import { fx, move, type Enemy, type Effect } from "./sim.ts";

function boss(chain: number, tell = 12): Enemy {
  return {
    id: 1,
    kind: 6,
    hp: 90,
    maxHp: 90,
    x: 420,
    move: chain === 4 ? move.volley : move.rush,
    chain,
    tell,
    windup: 36,
    open: 0,
    retreat: 0,
    soaked: 0,
    stun: 0,
    flash: 0,
    leap: 0,
    shot: -1,
  };
}
function combat(...enemies: Enemy[]) {
  return {
    hp: 240,
    maxHp: 240,
    dash: 0,
    shield: 0,
    cooldown: new Int32Array(4),
    enemies,
  };
}
function event(kind: number, target = 6): Effect {
  return { kind, target, x: 420, damage: 0, id: 1 };
}

test("Each double attack points to its counter and recognizes only a matching boss event", () => {
  for (const [chain, kind] of [
    [2, fx.parry],
    [4, fx.reflect],
    [1, fx.evade],
  ]) {
    const foe = boss(chain);
    const cue = promptFor(combat(foe), foe);
    assert.equal(cue.slot, chain - 1);
    assert.ok(cue.action?.endsWith("×2"));
    assert.ok(chainStopped(chain, [event(kind)]));
    assert.ok(chainStopped(chain, [event(kind, -6)]));
    assert.equal(chainStopped(chain, [event(kind, 3)]), false);
    assert.equal(
      chainStopped(chain, [event(kind === fx.parry ? fx.evade : fx.parry)]),
      false,
    );
  }
});
test("A single Dash can spend Evade on an escort and then counter the Ashen Lord", () => {
  const reward = event(fx.evade, 3);
  const counter = event(fx.riposte);
  assert.ok(chainStopped(1, [reward, counter], 8));
  assert.ok(chainStopped(1, [counter], 1));
  assert.equal(chainStopped(1, [counter], 0), false);
  assert.equal(chainStopped(1, [reward, event(fx.riposte, -3)], 8), false);
  assert.equal(chainStopped(2, [counter], 8), false);
});
test("Guard and dodge must outlast the impact tick", () => {
  const foe = boss(0, 10);
  for (const key of ["dash", "shield"] as const) {
    const state = combat(foe);
    state[key] = foe.tell;
    assert.equal(promptFor(state, foe).slot, 1);
    state[key]++;
    assert.equal(
      promptFor(state, foe).message,
      key === "shield" ? "Shielded" : "Dodging",
    );
  }
});
test("Dash cues wait for the dodge window, and unavailable counters offer a first-hit fallback", () => {
  const foe = boss(1, 16);
  const state = combat(foe);
  assert.equal(promptFor(state, foe).slot, undefined);
  foe.tell = 15;
  assert.equal(promptFor(state, foe).slot, 0);
  state.cooldown[0] = 30;
  assert.equal(promptFor(state, foe).message, "Tide for first hit");
  state.cooldown.fill(40);
  assert.equal(promptFor(state, foe).message, "No counter ready");
});
test("Outside a windup, openings, combos and low health highlight the appropriate ready skill", () => {
  const foe = boss(0, 0);
  const state = combat(foe);
  foe.open = 20;
  assert.equal(promptFor(state, foe).action, "Strike");
  foe.soaked = 90;
  assert.equal(promptFor(state, foe).action, "Combo");
  state.cooldown[2] = 60;
  assert.equal(promptFor(state, foe).slot, 0);
  state.hp = 50;
  assert.equal(promptFor(state).action, "Heal");
  state.cooldown[3] = 90;
  assert.equal(promptFor(state).slot, undefined);
});
