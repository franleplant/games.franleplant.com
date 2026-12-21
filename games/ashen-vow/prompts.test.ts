import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { chainStopped, promptFor, moves, encounter } from "./prompts.ts";
import { battle, canCast, fx, move, type Enemy, type Effect } from "./sim.ts";

function boss(chain: number, tell = 12): Enemy {
  return {
    id: 1,
    kind: 6,
    hp: 90,
    maxHp: 90,
    x: 420,
    move: chain === 4 ? move.volley : move.rush,
    chain,
    leader: 0,
    slot: 0,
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
    charge: 0,
    fury: 0,
    frost: 0,
    storm: 0,
    swing: 12,
    combo: 0,
    level: 1,
    ranks: new Int32Array(9),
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
test("Only the matching guard counts, and it must outlast the impact tick", () => {
  const foe = boss(0, 10);
  const state = { ...combat(foe), guard: 0 };
  state.dash = foe.tell;
  assert.equal(promptFor(state, foe).slot, 0);
  state.dash++;
  assert.equal(promptFor(state, foe).message, "Dodging");
  foe.move = move.wave;
  assert.equal(promptFor(state, foe).slot, 3);
  state.shield = 60; // An old shield softens the wave without reflecting it.
  assert.equal(promptFor(state, foe).slot, 3);
  state.guard = foe.tell + 1;
  assert.equal(promptFor(state, foe).message, "Reflecting");
});
test("Dash cues wait for the dodge window, and unavailable counters offer a brace", () => {
  const foe = boss(1, 16);
  const state = { ...combat(foe), rattled: 0 };
  assert.equal(promptFor(state, foe).slot, undefined);
  foe.tell = 15;
  assert.equal(promptFor(state, foe).slot, 0);
  state.cooldown[0] = 30;
  assert.equal(promptFor(state, foe).message, "Bloom to brace");
  state.rattled = 20;
  assert.equal(promptFor(state, foe).message, "Off balance");
  state.rattled = 0;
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

test("Bolt follows the last highest-HP target and labels only a soaked boss as a combo", () => {
  const foe = { ...boss(0, 0), open: 30 };
  const escort = { ...foe, id: 2, kind: 1, hp: 91, soaked: 20 };
  const s = combat(foe, escort);
  assert.equal(promptFor(s, foe).slot, 0);
  foe.soaked = 20;
  assert.equal(promptFor(s, foe).action, "Combo");
  foe.soaked = 1; // Dries before the cast resolves.
  assert.equal(promptFor(s, foe).slot, 0);
  foe.soaked = 0;
  escort.hp = foe.hp;
  assert.equal(promptFor(s, foe).slot, 0);
  s.enemies.reverse();
  assert.deepEqual(promptFor(s, foe), {
    message: "Strike with Bolt",
    slot: 2,
    action: "Strike",
  });
  escort.hp++;
  escort.x = 666;
  assert.equal(promptFor(s, foe).slot, 2);
});
test("A potential critical seal break suppresses both casts but respects Dash and Tide delays", () => {
  const foe = { ...boss(0, 0), open: 50, maxHp: 300, hp: 136 };
  const s = combat(foe);
  s.swing = 1;
  assert.deepEqual(promptFor(s, foe), { message: "Riposte" });
  s.cooldown[2] = 15;
  assert.equal(promptFor(s, foe).slot, undefined);
  s.cooldown[2] = 0;
  s.swing = 8;
  assert.equal(promptFor(s, foe).slot, undefined);
  foe.hp++;
  assert.equal(promptFor(s, foe).slot, 2);
  foe.hp--;
  s.dash = 10;
  assert.equal(promptFor(s, foe).slot, 2);
  s.dash = 0;
  s.swing = 17;
  foe.soaked = 120;
  for (; s.swing > 8; s.swing--) {
    assert.equal(promptFor(s, foe).action, "Combo");
    foe.open--;
  }
});
test("An expiring opening needs six ticks even when a critical riposte cannot break the seal", () => {
  const foe = { ...boss(0, 0), open: 6, maxHp: 300, hp: 300 };
  const s = combat(foe);
  s.swing = 1;
  assert.equal(promptFor(s, foe).slot, 2);
  foe.open--;
  assert.equal(promptFor(s, foe).slot, undefined);
});
test("Finisher predictions use level, Edge and Echo, rounded down at every damage step", () => {
  const foe = { ...boss(0, 0), open: 30, maxHp: 600, hp: 298 };
  const s = combat(foe);
  s.swing = 3;
  s.level = 2;
  s.ranks[0] = s.ranks[3] = 1;
  assert.equal(promptFor(s, foe).slot, 2);
  s.combo = 2;
  assert.equal(promptFor(s, foe).slot, undefined);
  foe.hp++;
  assert.equal(promptFor(s, foe).slot, 2);
});

function captain(attack: number, tell: number) {
  return { ...boss(0, tell), kind: 2, move: attack, leader: 1 };
}
test("Crossfire waits for the last 24 ticks and never flashes a cooling Bolt", () => {
  const lead = captain(move.crossfire, 25),
    s = combat(lead);
  assert.equal(promptFor(s, lead).wait, true);
  lead.tell = 24;
  assert.equal(promptFor(s, lead).slot, 2);
  s.cooldown[2] = 30;
  assert.notEqual(promptFor(s, lead).slot, 2);
});
test("Dark ritual takes a soaked Dash even early, or a charged signature", () => {
  const lead = captain(move.ritual, 36),
    s = combat(lead);
  assert.equal(promptFor(s, lead).slot, 1);
  lead.soaked = 60;
  assert.equal(promptFor(s, lead).slot, 0);
  s.cooldown[0] = 60;
  s.charge = 100;
  assert.equal(promptFor(s, lead).message, "Any signature");
  s.charge = 0;
  assert.notEqual(promptFor(s, lead).message, "Any signature");
});
test("Borrowed attacks and every mirror variant follow the actual chain", () => {
  for (const [moveId, chain] of [
    [move.roots, 2],
    [move.blink, 1],
    [move.toll, 4],
    [move.blizzard, 2],
    [move.mirror, 1],
    [move.mirror, 2],
    [move.mirror, 4],
    [move.eclipse, 4],
  ]) {
    const foe = { ...boss(chain), move: moveId },
      s = combat(foe);
    assert.equal(promptFor(s, foe).slot, chain - 1);
    s.cooldown.fill(60);
    s.charge = 100;
    assert.equal(promptFor(s, foe).slot, 5);
  }
});
test("Road signatures need a live pack in range and a full, unused meter", () => {
  const s = combat();
  s.charge = 100;
  assert.equal(promptFor(s).slot, undefined);
  const foe = { ...boss(0, 0), kind: 2 };
  s.enemies.push(foe, { ...foe, id: 2, x: 666 }, { ...foe, id: 3, hp: 0 });
  s.hp = 150;
  assert.equal(promptFor(s).slot, undefined);
  s.enemies[1].x = 500;
  assert.equal(promptFor(s).slot, 4);
  s.charge = 99;
  assert.equal(promptFor(s).slot, undefined);
  s.charge = 100;
  s.frost = 2;
  assert.equal(promptFor(s).slot, undefined);
});
test("Starfall clears large or soaked packs after higher-priority counters, heals and combos", () => {
  const pack = Array.from({ length: 4 }, (_, i) => ({
    ...boss(0, 0),
    kind: 2,
    id: i + 2,
  }));
  const s = combat(...pack);
  s.charge = 100;
  assert.equal(promptFor(s).slot, 6);
  const wall = captain(move.wall, 24);
  s.enemies.push(wall);
  assert.equal(promptFor(s, encounter(s.enemies)).slot, 1);
  s.enemies.length = 2;
  assert.equal(promptFor(s).slot, undefined);
  for (const foe of s.enemies) foe.soaked = 65;
  assert.equal(promptFor(s).slot, 2);
  s.cooldown[2] = 45;
  assert.equal(promptFor(s).slot, 6);
  s.hp = 55;
  assert.equal(promptFor(s).slot, 3);
  s.cooldown[3] = 90;
  assert.equal(promptFor(s).slot, 4);
});
test("Only the captain signals a formation, and only while its line is attacking", () => {
  const lead = captain(move.wall, 24);
  const wing = { ...lead, id: 2, slot: 1 };
  const s = combat(wing, lead);
  assert.equal(encounter(s.enemies), lead);
  assert.equal(promptFor(s, lead).slot, 1);
  lead.tell = 0;
  wing.tell = 0;
  lead.soaked = 60;
  assert.equal(encounter(s.enemies), undefined);
  assert.equal(canCast(s, 1), false);
  assert.equal(canCast(s, 2), false);
  assert.equal(promptFor(s).slot, undefined);
});
test("The leap countdown only signals Dash once the dodge will last until impact", () => {
  const wolf = captain(move.howl, 43);
  const s = combat(wolf);
  const waiting = promptFor(s, wolf);
  assert.match(waiting.message, /Dash in 1.0s/);
  assert.equal(waiting.slot, undefined);
  wolf.tell = 15;
  assert.equal(promptFor(s, wolf).slot, 0);
  assert.equal(promptFor(s, wolf).message, "Dash now");
  s.dash = 16;
  assert.equal(promptFor(s, wolf).slot, undefined);
});
test("Barrage calls for Bloom, or Tide then Bolt while there is time to combine them", () => {
  const lantern = captain(move.barrage, 25);
  const s = combat(lantern);
  assert.equal(promptFor(s, lantern).slot, 3);
  s.shield = 26;
  assert.equal(promptFor(s, lantern).slot, undefined);
  s.shield = 0;
  s.cooldown[3] = 90;
  assert.equal(promptFor(s, lantern).slot, 1);
  lantern.soaked = 60;
  assert.equal(promptFor(s, lantern).slot, 2);
  s.cooldown[3] = 0;
  assert.equal(promptFor(s, lantern).slot, 2);
  lantern.tell = 1;
  s.cooldown[3] = 90;
  lantern.soaked = 0;
  assert.notEqual(promptFor(s, lantern).slot, 1);
});
test("Skyfall is dodged, feints require late Dash, and recharging Tide never lights up", () => {
  assert.ok(Object.values(move).every((m) => !!moves[m]));
  const foe = boss(0, 30);
  const s = combat(foe);
  foe.move = move.rain;
  assert.equal(promptFor(s, foe).message, "Dash in 0.5s");
  foe.tell = 15;
  assert.equal(promptFor(s, foe).slot, 0);
  foe.tell = 30;
  foe.move = move.feint;
  assert.equal(promptFor(s, foe).wait, true);
  foe.tell = 15;
  assert.equal(promptFor(s, foe).slot, 0);
  foe.chain = 2;
  s.cooldown[1] = 5;
  const cue = promptFor(s, foe);
  assert.equal(cue.slot, undefined);
  assert.equal(cue.message, "Tide in 0.2s");
  foe.x = 675;
  s.cooldown[1] = 0;
  assert.notEqual(promptFor(s, foe).slot, 1);
});
test("All three encounter prompts lead to the +4 XP formation event on real runs", () => {
  const game = battle(readFileSync(new URL("engine.wasm", import.meta.url)));
  game.reset(23);
  const scattered = new Set<number>();
  for (let i = 0; i < 1250; i++) {
    const s = game.read(),
      leader = encounter(s.enemies);
    const rout = s.effects.find((e) => e.kind === fx.rout && e.target > 0);
    if (rout) scattered.add(rout.id);
    if (scattered.size === 3) break;
    const cue = promptFor(s, leader);
    if (cue.slot !== undefined) assert.ok(canCast(s, cue.slot));
    game.advance(leader?.leader ? cue.slot : undefined);
  }
  assert.equal(scattered.size, 3);
});
