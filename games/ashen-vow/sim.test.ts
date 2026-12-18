import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { simulate } from "./balance.ts";
import {
  battle,
  canCast,
  canTarget,
  fps,
  fx,
  gate,
  move,
  type State,
} from "./sim.ts";

const bytes = readFileSync(new URL("engine.wasm", import.meta.url));
function create(seed = 1) {
  const game = battle(bytes);
  game.reset(seed);
  return game;
}
function until(
  game: ReturnType<typeof battle>,
  done: (s: State) => boolean,
  limit = 1800,
) {
  for (let i = 0; i < limit; i++) {
    const s = game.read();
    if (done(s)) return s;
    assert.ok(s.hp > 0, "the runner died before the expected encounter");
    game.advance();
  }
  assert.fail("expected encounter did not arrive");
}

test("the road advances, auto-attacks crit, and the third cut sweeps the pack", () => {
  const game = create();
  const first = until(game, (s) => s.combo === 1);
  assert.ok(first.distance > 0);
  assert.ok(first.effects.some((e) => e.kind === fx.cut));
  const third = until(game, (s) => s.combo === 3);
  assert.ok(third.effects.some((e) => e.kind === fx.finish));
  assert.ok(third.kills > 0);
  until(game, (s) => s.effects.some((e) => e.damage < 0));
  const up = until(game, (s) => s.bank === 1);
  assert.ok(up.tick < fps * 15);
  assert.equal(new Set(up.choices).size, 3);
  const later = until(game, (s) => s.bank === 2);
  assert.ok(later.distance > up.distance);
  assert.deepEqual(later.choices, up.choices);
  game.choose(2);
  game.choose(0);
  assert.equal(game.read().bank, 0);
  assert.ok(game.read().ranks[up.choices[2]] >= 1);
  assert.equal(
    game.read().ranks.reduce((a, b) => a + b),
    2,
  );
});
test("Dash carries the runner forward after a pack dies and observes its cooldown", () => {
  const game = create();
  game.advance(1);
  game.advance(2);
  assert.equal(game.read().enemies.length, 0);
  game.advance(0);
  const dash = game.read();
  assert.equal(dash.dash, fps / 2);
  assert.equal(dash.cooldown[0], 5 * fps);
  game.advance(0);
  assert.equal(game.read().distance - dash.distance, 20);
  assert.equal(game.read().cooldown[0], 5 * fps - 1);
});
test("Tide cancels an incoming strike and shortens the lightning cooldown", () => {
  const game = create();
  game.advance(2);
  const before = until(game, (s) => s.enemies.some((e) => e.tell > 0));
  assert.ok(before.cooldown[2] > 60);
  game.advance(1);
  const after = game.read();
  assert.ok(after.effects.some((e) => e.kind === fx.parry));
  assert.equal(after.hp, before.hp);
  assert.ok(after.cooldown[2] <= before.cooldown[2] - 61);
  assert.ok(after.enemies.every((e) => !e.tell));
});
test("Bolt doubles on its primary target and chains to the rest of a drenched pack", () => {
  const game = create(1);
  game.advance(1);
  const targets = game.read().enemies.filter((e) => e.soaked);
  assert.ok(targets.length > 1);
  const primary = targets.sort((a, b) => b.hp - a.hp)[0];
  game.advance(2);
  const strikes = game.read().effects.filter((e) => e.kind === fx.bolt);
  for (const t of targets) {
    const hit = strikes.find((e) => e.id === t.id)!;
    // Signed damage flags a critical. Compare the base roll with ±5% jitter.
    const expected = 29 * 6 * (primary.id === t.id ? 2 : 1);
    const amount = hit.damage < 0 ? -hit.damage / 2 : hit.damage;
    assert.ok(Math.abs(amount - expected) <= Math.ceil(expected * 0.05));
  }
});
test("a charged Bolt breaks one exposed seal and forces a new stance, never a whole boss", () => {
  const game = create();
  const start = until(game, (s) =>
    s.enemies.some((e) => e.kind === 6 && e.tell > 0),
  );
  assert.equal(start.travel, gate);
  const boss = start.enemies.find((e) => e.kind === 6)!;
  assert.equal(boss.move, move.slam);
  assert.ok(boss.x > 400 && boss.windup > fps);
  game.advance(1);
  assert.ok(game.read().effects.some((e) => e.kind === fx.parry));
  for (let i = 0; i < 14; i++) game.advance();
  game.advance(2);
  const result = game.read();
  assert.ok(result.effects.some((e) => e.kind === fx.break));
  const lord = result.enemies.find((e) => e.kind === 6)!;
  assert.equal(lord.hp, (lord.maxHp * 2) / 3);
  assert.ok(lord.retreat > 0);
  const next = until(game, (s) =>
    s.enemies.some((e) => e.kind === 6 && e.tell > 0),
  );
  assert.equal(next.enemies.find((e) => e.kind === 6)?.move, move.wave);
  assert.ok(next.tick > result.tick);
});
test("Dash intercepts the leaping slam, refunds half its cooldown and sends a riposte", () => {
  const game = create();
  const before = until(game, (s) =>
    s.enemies.some((e) => e.kind === 6 && e.tell === 8),
  );
  const lord = before.enemies.find((e) => e.kind === 6)!;
  assert.ok(lord.leap > 0 && lord.x > 250);
  game.advance(0);
  const after = until(
    game,
    (s) => s.effects.some((e) => e.kind === fx.evade),
    12,
  );
  assert.ok(after.effects.some((e) => e.kind === fx.riposte && e.target === 6));
  assert.equal(
    after.hp,
    Math.min(before.maxHp, before.hp + Math.floor(before.maxHp * 0.08)),
  );
  assert.ok(after.cooldown[0] <= after.duration[0] / 2);
});
test("Tide preserves its cooldown on a spent guard but can still interrupt the windup", () => {
  const game = create(1);
  until(game, (s) => s.enemies.some((e) => e.kind === 6 && e.x <= 665));
  game.advance(2);
  game.advance(0);
  const boss = game.read().enemies.find((e) => e.kind === 6)!;
  assert.equal(boss.hp, (boss.maxHp * 2) / 3 + 1);
  assert.equal(canCast(game.read(), 1), false);
  assert.equal(canTarget(boss, 2), false);
  game.advance(1);
  assert.equal(game.read().cooldown[1], 0);
  until(game, (s) => s.enemies.some((e) => e.kind === 6 && e.tell > 0));
  game.advance(1);
  assert.ok(game.read().effects.some((e) => e.kind === fx.break));
  assert.ok(game.read().cooldown[1] > 0);
});
test("Bloom reflects an advancing flame wave and protects its caster", () => {
  const game = create();
  const before = until(game, (s) =>
    s.enemies.some((e) => e.kind === 6 && e.shot > 0),
  );
  const bolt = before.enemies.find((e) => e.kind === 6)!;
  assert.equal(bolt.move, move.wave);
  game.advance(3);
  const after = game.read().enemies.find((e) => e.kind === 6)!;
  assert.ok(after.shot < bolt.shot);
  const reflected = until(
    game,
    (s) => s.effects.some((e) => e.kind === fx.reflect && e.target === 6),
    fps,
  );
  assert.ok(reflected.hp >= before.hp);
});
test("Bloom heals and guards against an incoming hit", () => {
  const game = create();
  const before = until(
    game,
    (s) => s.hp < s.maxHp && s.swing > 1 && s.enemies.some((e) => e.tell === 1),
  );
  game.advance(3);
  const after = game.read();
  assert.equal(after.shield, fps * 2);
  assert.equal(
    after.hp,
    Math.min(before.maxHp, before.hp + Math.floor(before.maxHp * 0.4)),
  );
  assert.ok(after.effects.some((e) => e.kind === fx.hit && e.damage === 0));
});
test("all three gates cycle into a harder run, with deterministic recovery and a clean end", () => {
  const game = create(4);
  let gates = 0;
  for (let i = 0; i < 6000; i++) {
    const s = game.read();
    if (s.bank) game.choose(0);
    if (s.effects.some((e) => e.kind === fx.gate)) gates++;
    if (gates === 3) break;
    game.advance(!s.cooldown[3] && s.hp < s.maxHp * 0.65 ? 3 : -1);
  }
  assert.equal(gates, 3);
  assert.equal(game.read().stage, 4);
  game.advance(0);
  game.advance(3);
  const other = create();
  const saved = game.save();
  assert.ok(other.restore(saved));
  assert.deepEqual(other.read(), game.read());
  assert.equal(
    other.restore({ ...saved, version: 1 } as unknown as typeof saved),
    false,
  );
  assert.equal(other.restore({ ...saved, actions: [-1] }), false);
  assert.equal(other.restore({ ...saved, ticks: Infinity }), false);
  const end = until(game, (s) => s.hp === 0, 10000);
  game.advance(3);
  assert.deepEqual(game.read(), end);
  assert.equal(other.restore(game.save()), false);
});
test("each keeper shows a distinct sequence with two seal breaks and a full KO interval", () => {
  const game = create(4);
  const patterns: number[][] = [[], [], []];
  const breaks = [0, 0, 0];
  let ko = 0;
  for (let i = 0; i < 6000; i++) {
    const s = game.read(),
      boss = s.enemies.find((e) => e.kind === 6);
    if (s.effects.some((e) => e.kind === fx.gate))
      assert.equal(s.tick - ko, fps);
    if (s.stage >= 4) break;
    if (s.bank) game.choose(0);
    if (boss) {
      assert.ok(boss.x >= 260);
      if (boss.tell === boss.windup - 1) patterns[s.stage - 1].push(boss.move);
    }
    if (s.effects.some((e) => e.kind === fx.break)) breaks[s.stage - 1]++;
    if (s.effects.some((e) => e.target === -6)) ko = s.tick;
    game.advance(!s.cooldown[3] && s.hp < s.maxHp * 0.65 ? 3 : -1);
  }
  assert.deepEqual(breaks, [2, 2, 2]);
  assert.deepEqual(
    patterns.map((row) => row.slice(0, 3)),
    [
      [move.slam, move.wave, move.rush],
      [move.orb, move.volley, move.rain],
      [move.rush, move.feint, move.wave],
    ],
  );
});

test("the skill tree is frozen for a run and its journal restores active effects exactly", () => {
  const game = create();
  const talents = [1, 1, 1, 1, 0, 0, 0, 1, 1, 0, 0, 1];
  game.reset(27, talents);
  talents.fill(0);
  const s = game.read();
  assert.deepEqual([...s.duration], [120, 240, 240, 390]);
  game.advance(2);
  assert.equal(game.read().effects.filter((e) => e.kind === fx.bolt).length, 2);
  game.advance(1);
  assert.equal(game.read().cooldown[2], 240 - 1 - fps);
  game.advance(3);
  const active = game.read();
  assert.equal(active.shield, fps * 3);
  assert.equal(active.cooldown[2], 240 - 2 - fps * 3);
  const journal = game.save();
  const other = create();
  assert.ok(other.restore(journal));
  assert.deepEqual(other.read(), active);
  journal.talents.fill(0);
  assert.notDeepEqual(journal.talents, game.save().talents);
  assert.equal(other.restore({ ...journal, talents: [3] }), false);
});

test("a timed run can clear several loops while later packs increase pressure", () => {
  const idle = simulate(4, "idle", 900);
  const trained = simulate(4, "trained", 900);
  assert.ok(idle.gates >= 1);
  assert.ok(trained.gates >= 9 && trained.seconds >= 300);
  assert.ok(trained.seconds > idle.seconds);
  const early = trained.stages.slice(0, 3).reduce((d, g) => d + g.damage, 0);
  const late = trained.stages.slice(6, 9).reduce((d, g) => d + g.damage, 0);
  assert.ok(late > early * 2);
});

test("a clear stretch separates the final pack and the gatekeeper's entrance", () => {
  for (const seed of [1, 2, 3, 4]) {
    const game = create(seed);
    let lastFoe = 0;
    for (let t = 0; t < 1300; t++) {
      const s = game.read();
      if (s.enemies.some((e) => e.kind === 6)) {
        assert.equal(s.enemies.length, 1);
        assert.ok(s.tick - lastFoe >= 23);
        break;
      }
      if (s.enemies.length) lastFoe = s.tick;
      // A late Dash shortens the remaining road.
      game.advance(seed % 2 === 0 && s.travel > gate - 320 ? 0 : -1);
    }
    assert.equal(game.read().travel, gate);
  }
});

test("matching the returning Oni's counter skips its second attack", () => {
  const game = create(4);
  const lord = (s: State) => s.enemies.find((e) => e.kind === 6)!;
  for (let t = 0; t < 7000; t++) {
    const s = game.read();
    if (s.stage === 4 && lord(s)?.chain) break;
    if (s.bank) game.choose(0);
    game.advance(!s.cooldown[3] && s.hp < s.maxHp * 0.65 ? 3 : -1);
  }
  const start = game.read();
  assert.equal(start.stage, 4);
  assert.equal(lord(start).chain, 2);
  const replay = game.save();
  game.advance(1);
  assert.ok(lord(game.read()).open);
  assert.equal(lord(game.read()).tell, 0);
  assert.ok(game.restore(replay));
  until(game, (s) => lord(s).tell === 1);
  game.advance(0);
  const counter = game.read();
  assert.ok(counter.effects.some((e) => e.kind === fx.evade && e.target === 6));
  assert.equal(lord(counter).open, 0);
  assert.equal(lord(counter).chain, 0);
  assert.notEqual(lord(counter).move, lord(start).move);
  assert.ok(lord(counter).tell >= 25);
  game.advance(1);
  assert.equal(lord(game.read()).tell, 0);
  assert.ok(
    lord(game.read()).open ||
      game.read().effects.some((e) => e.kind === fx.break),
  );
});

function formation(
  game: ReturnType<typeof create>,
  attack: number,
  remaining = 48,
) {
  const state = until(game, (s) =>
    s.enemies.some(
      (e) =>
        e.leader === e.id &&
        e.move === attack &&
        e.tell > 0 &&
        e.tell <= remaining,
    ),
  );
  const group = state.enemies.filter((e) => e.leader !== 0);
  assert.equal(group.length, 4);
  const lead = group.find((e) => e.leader === e.id)!;
  assert.ok(lead.windup >= 39 && lead.windup <= 48);
  for (const e of group) {
    assert.equal(e.leader, lead.id);
    assert.equal(e.tell, lead.tell);
    assert.equal(e.move, lead.move);
  }
  return lead;
}
function checkRout(game: ReturnType<typeof create>, leader: number) {
  const moment = game.read();
  assert.ok(
    moment.effects.some(
      (e) => e.kind === fx.rout && e.id === leader && e.target > 0,
    ),
  );
  const falls: number[] = [];
  for (let t = 0; t < 12; t++) {
    game.advance();
    const s = game.read();
    for (const e of s.effects) {
      if (e.kind === fx.rout && e.target < 0) falls.push(e.id);
      assert.ok(e.kind !== fx.hit || e.id !== leader);
    }
  }
  assert.deepEqual(
    falls.sort((a, b) => a - b),
    [leader, leader + 1, leader + 2, leader + 3],
  );
  assert.ok(game.read().enemies.every((e) => e.leader !== leader));
}
test("wolf line holds until the leap, then the right Dash sweeps every slot", () => {
  const game = create(23);
  const lead = formation(game, move.howl);
  assert.ok(game.read().tick < 12 * fps);
  assert.equal(lead.kind, 2);
  const initial = game.save();
  game.advance(0);
  assert.ok(!game.read().effects.some((e) => e.kind === fx.rout));
  assert.ok(game.restore(initial));
  formation(game, move.howl, 8);
  assert.ok(
    game
      .read()
      .enemies.filter((e) => e.leader === lead.id)
      .every((e) => e.leap > 0),
  );
  game.advance(0);
  checkRout(game, lead.id);
});
test("Tide knocks the ogre through its sheltered followers", () => {
  const game = create(17);
  const lead = formation(game, move.wall);
  assert.equal(lead.kind, 4);
  game.advance(2);
  assert.ok(
    game.read().enemies.filter((e) => e.leader === lead.id).length === 4,
  );
  game.advance(1);
  const checkpoint = game.save();
  checkRout(game, lead.id);
  assert.ok(game.restore(checkpoint));
  game.advance();
  assert.ok(game.read().enemies.find((e) => e.id === lead.id)!.x > lead.x);
});
test("barrage can be reflected with Bloom or overloaded with a Tide and Bolt combo", () => {
  const game = create(1);
  const lead = formation(game, move.barrage);
  assert.equal(lead.kind, 5);
  const ready = game.save();
  game.advance(1);
  assert.ok(
    game
      .read()
      .enemies.filter((e) => e.leader === lead.id)
      .every((e) => e.soaked && e.tell),
  );
  game.advance(2);
  checkRout(game, lead.id);
  assert.ok(game.restore(ready));
  formation(game, move.barrage, 13);
  assert.ok(
    game
      .read()
      .enemies.filter((e) => e.leader === lead.id)
      .every((e) => e.shot >= 0),
  );
  game.advance(3);
  until(game, (s) => s.effects.some((e) => e.kind === fx.rout), 16);
  checkRout(game, lead.id);
});
test("missing a formation exposes the entire line for automatic ripostes", () => {
  const game = create(16);
  const lead = formation(game, move.howl, 1);
  game.advance();
  const state = game.read();
  assert.ok(state.effects.some((e) => e.kind === fx.hit && e.id === lead.id));
  assert.ok(
    state.enemies
      .filter((e) => e.id >= lead.id && e.id < lead.id + 4)
      .every((e) => e.leader === 0 && e.open > 0),
  );
  until(
    game,
    (s) =>
      s.effects.some(
        (e) => e.kind === fx.riposte && e.id >= lead.id && e.id < lead.id + 4,
      ),
    20,
  );
});
test("overlapping high-level attacks leave at least half of full health over half a second", () => {
  for (const policy of ["spam", "optimized", "patient"] as const) {
    const result = simulate(17, policy, 1200);
    assert.ok(result.peak <= 0.48);
    assert.ok(result.earlyHits > 0);
  }
});

test("later roads shuffle captains by seed without a repeat at the gate", () => {
  function route(seed: number) {
    const game = create(seed);
    const roads: number[][] = [[], [], [], []];
    for (let i = 0; i < 7000; i++) {
      const s = game.read();
      if (!s.hp || s.stage > roads.length) break;
      const lead = s.enemies.find(
        (e) => e.leader === e.id && e.tell === e.windup - 1,
      );
      if (lead) roads[s.stage - 1].push(lead.move);
      if (s.bank) game.choose(0);
      game.advance(!s.cooldown[3] && s.hp < s.maxHp * 0.65 ? 3 : -1);
    }
    return roads;
  }
  const tutorial = [move.howl, move.wall, move.barrage];
  const routes = [1, 2, 3, 4].map(route);
  for (const roads of routes) {
    assert.deepEqual(roads[0].slice(0, 3), tutorial);
    for (let i = 1; i < roads.length; i++) {
      const order = roads[i].slice(0, 3);
      assert.deepEqual(
        [...order].sort((a, b) => a - b),
        tutorial,
      );
      assert.notEqual(order[0], roads[i - 1].at(-1));
      assert.notDeepEqual(order, roads[i - 1].slice(0, 3));
    }
  }
  assert.equal(
    new Set(routes.map((roads) => JSON.stringify(roads))).size,
    routes.length,
  );
  assert.deepEqual(route(1), routes[0]);
});
