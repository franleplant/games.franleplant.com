import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { simulate } from "./balance.ts";
import { encounter, promptFor } from "./prompts.ts";
import {
  battle,
  canCast,
  canFox,
  canTarget,
  fallTicks,
  foxWindow,
  fps,
  fx,
  gate,
  move,
  outcome,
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
// Press what the HUD names. Blind play no longer reaches the later roads.
function follow(game: ReturnType<typeof battle>) {
  const s = game.read();
  const { slot = -1 } = promptFor(s, encounter(s.enemies));
  game.advance(canCast(s, slot) ? slot : -1);
}
// Answer warnings only. The lulls between them stay quiet.
function answer(game: ReturnType<typeof battle>) {
  if (game.read().enemies.some((e) => e.kind === 6 && !e.tell)) game.advance();
  else follow(game);
}
const keeper = (s: State) => s.enemies.find((e) => e.kind === 6)!;
// A lone keeper with every skill ready, stopped at a chosen warning tick.
function duel(id: number, tell: number) {
  const game = create();
  game.startTrial(id);
  until(game, (s) => keeper(s)?.tell === tell);
  return game;
}

test("the road advances, auto-attacks crit, and the third cut sweeps the pack", () => {
  const game = create();
  const first = until(game, (s) => s.combo === 1);
  assert.ok(first.distance > 0);
  assert.ok(first.effects.some((e) => e.kind === fx.cut));
  const third = until(game, (s) => s.combo === 3);
  assert.ok(third.effects.some((e) => e.kind === fx.finish));
  assert.ok(third.kills > 0);
  const upTo = (done: (s: State) => boolean) => {
    for (let i = 0; i < 1800 && !done(game.read()); i++) follow(game);
    assert.ok(done(game.read()));
    return game.read();
  };
  upTo((s) => s.effects.some((e) => e.damage < 0));
  const up = upTo((s) => s.bank === 1);
  assert.ok(up.tick < fps * 15);
  assert.equal(new Set(up.choices).size, 3);
  const later = upTo((s) => s.bank === 2);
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
  assert.deepEqual([...dash.duration], [60, 90, 102, 135]);
  assert.equal(dash.cooldown[0], 2 * fps);
  game.advance(0);
  assert.equal(game.read().distance - dash.distance, 20);
  assert.equal(game.read().cooldown[0], 2 * fps - 1);
});
test("Tide cancels an incoming strike and shortens the lightning cooldown", () => {
  const game = create();
  game.advance(2);
  const before = until(game, (s) =>
    s.enemies.some((e) => e.tell > 0 && e.tell <= 15),
  );
  assert.ok(before.cooldown[2] > 40);
  game.advance(1);
  const after = game.read();
  assert.ok(after.effects.some((e) => e.kind === fx.parry));
  assert.equal(after.hp, before.hp);
  assert.equal(
    after.cooldown[2],
    before.cooldown[2] - 1 - before.duration[2] / 2,
  );
  assert.ok(after.enemies.every((e) => !e.tell));
});
test("Bolt doubles its primary strike and adds Overload damage across a drenched pack", () => {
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
    const expected = 29 * (6 * (primary.id === t.id ? 2 : 1) + 4);
    const amount = hit.damage < 0 ? -hit.damage / 2 : hit.damage;
    assert.ok(Math.abs(amount - expected) <= Math.ceil(expected * 0.05));
  }
});
test("a soaked Bolt offers one free fox that strikes on contact and resumes mid-flight", () => {
  const game = create();
  game.advance(7);
  assert.equal(canFox(game.read()), false);
  assert.equal(game.read().foxForm, -1);
  game.reset(1);
  game.advance(1);
  game.advance(2);
  const window = game.read();
  assert.equal(window.foxTicks, foxWindow);
  assert.equal(window.foxSlot, 2);
  assert.equal(canCast(window, 2), false);
  assert.equal(canCast(window, 7), true);
  assert.equal(canFox(window), true);
  // Let the next pack close, then release.
  for (let i = 0; i < 32; i++) game.advance();
  const before = game.read();
  game.advance(7);
  const launch = game.read();
  assert.equal(launch.foxSlot, -1);
  assert.equal(launch.foxTicks, 0);
  assert.equal(launch.foxCombo, 1);
  assert.equal(launch.foxForm, 2);
  assert.equal(launch.foxTails, 1);
  assert.equal(launch.foxAge, 0);
  assert.equal(launch.cooldown[2], before.cooldown[2] - 1);
  assert.deepEqual(launch.effects, [
    { kind: fx.fox, target: 0, id: 0, damage: 2, x: 1 },
  ]);
  const hit = new Set<number>();
  const copy = create();
  for (let age = 1; age <= 18; age++) {
    game.advance(age === 1 ? 7 : -1);
    const s = game.read();
    if (age === 10) assert.ok(copy.restore(game.save()));
    if (age > 10) copy.advance();
    if (age >= 10) assert.deepEqual(copy.read(), s);
    assert.ok(!s.effects.some((e) => e.kind === fx.fox));
    for (const e of s.effects.filter((e) => e.kind === fx.fang)) {
      assert.ok(e.x <= ((age - 4) * 700) / 13);
      assert.ok(!hit.has(e.id));
      hit.add(e.id);
    }
  }
  assert.equal(hit.size, 4);
  assert.equal(game.read().foxForm, -1);
  assert.equal(game.read().foxTails, 0);
});

test("three defenses call Nine Tails, a missed window resets the streak", () => {
  const game = create();
  game.advance(1);
  game.advance(2);
  game.advance(7);
  formation(game, move.howl, 8);
  game.advance(0);
  assert.equal(game.read().foxSlot, 0);
  const second = game.save();
  const active = until(game, (s) => s.foxTicks === 1);
  assert.equal(active.foxCombo, 1);
  game.advance();
  assert.equal(game.read().foxCombo, 0);
  assert.ok(!canFox(game.read()));
  assert.ok(game.restore(second));
  game.advance(7);
  assert.equal(game.read().foxCombo, 2);
  formation(game, move.wall, 24);
  game.advance(1);
  assert.equal(game.read().foxSlot, 1);
  until(game, (s) => s.foxTicks === 1);
  game.advance(7);
  const third = game.read();
  assert.equal(third.foxTails, 9);
  assert.equal(third.foxCombo, 0);
  assert.equal(third.foxForm, 1);
  assert.ok(third.effects.some((e) => e.kind === fx.fox && e.x === 9));
});

test("a journal replays exactly, and one recorded under earlier combat rules is refused", () => {
  const g = create(26);
  g.advance(1);
  g.advance(2);
  until(g, (s) => s.bank === 1);
  g.choose(2);
  g.advance(3);
  const saved = g.save();
  assert.equal(saved.version, 11);
  const copy = create();
  assert.ok(copy.restore(saved));
  assert.deepEqual(copy.save(), saved);
  assert.deepEqual(copy.read(), g.read());
  // The same inputs would play out as a different fight.
  for (const version of [5, 6, 7, 8, 9, 10]) {
    const old = { ...saved, version } as unknown as typeof saved;
    assert.equal(create().restore(old), false);
  }
});

test("Wild Hunt refunds Dash immediately and leaves the button free", () => {
  // Isolate the rule on a known leaping formation.
  const g = create();
  formation(g, move.howl, 8);
  const engine = new WebAssembly.Instance(new WebAssembly.Module(bytes))
    .exports as unknown as {
    memory: WebAssembly.Memory;
    reset(seed: number, talents: number): number;
    step(skill: number): void;
  };
  const header = new Int32Array(engine.memory.buffer, engine.reset(1, 0), 48);
  for (let i = 0; i < g.read().tick; i++) engine.step(-1);
  header[36] = 4;
  engine.step(0);
  assert.equal(header[15], 0);
  assert.equal(header[42], -1);
  assert.equal(header[43], 0);
  engine.step(0);
  assert.equal(header[15], 60);
});

test("a charged Bolt breaks one exposed seal and forces a new stance, never a whole boss", () => {
  const game = duel(0, 15);
  const start = game.read();
  assert.equal(start.travel, gate);
  const boss = keeper(start);
  assert.equal(boss.move, move.slam);
  assert.ok(boss.x > 400 && boss.windup > fps);
  game.advance(1);
  // The blade waits. Nothing is parried until the club arrives.
  assert.ok(!game.read().effects.some((e) => e.kind === fx.parry));
  assert.ok(keeper(game.read()).tell > 0);
  const met = until(game, (s) => !!(s.outcomes & outcome.clean), 16);
  assert.ok(met.effects.some((e) => e.kind === fx.parry));
  assert.ok(keeper(met).x < 300);
  for (let i = 0; i < 14; i++) game.advance();
  game.advance(2);
  const result = game.read();
  assert.ok(result.effects.some((e) => e.kind === fx.break));
  const lord = keeper(result);
  assert.equal(lord.hp, (lord.maxHp * 2) / 3);
  assert.ok(lord.retreat > 0);
  const next = until(game, (s) => keeper(s).tell > 0);
  assert.equal(keeper(next).move, move.wave);
  assert.ok(next.tick > result.tick);
});
test("Dash slips the leaping rush, refunds 60% and sends a riposte", () => {
  const game = duel(2, 8);
  const before = game.read();
  const lord = keeper(before);
  assert.equal(lord.move, move.rush);
  assert.ok(lord.x > 250);
  game.advance(0);
  const after = until(
    game,
    (s) => s.effects.some((e) => e.kind === fx.evade),
    12,
  );
  assert.ok(after.effects.some((e) => e.kind === fx.riposte && e.target === 6));
  assert.equal(after.hp, before.hp);
  assert.ok(after.outcomes & outcome.clean);
  assert.equal(
    after.cooldown[0],
    after.duration[0] * 0.4 - (after.tick - before.tick - 1),
  );
});
test("an early or mismatched skill leaves the hero off balance and the blow still lands", () => {
  for (const [id, tell, slot] of [
    [0, 30, 1], // The right skill, thrown before the window opens.
    [0, 15, 0], // Dash into a slam.
    [2, 15, 1], // Tide against a rush.
    [1, 15, 2], // Bolt never answers a warning.
  ]) {
    const game = duel(id, tell);
    const before = game.read();
    game.advance(slot);
    const s = game.read();
    assert.ok(s.outcomes & outcome.misread);
    assert.ok(!(s.outcomes & outcome.clean));
    assert.ok(keeper(s).tell > 0);
    assert.equal(s.rattled, 28);
    for (let skill = 0; skill < 4; skill++) assert.ok(!canCast(s, skill));
    // A signature is the way out of a mistake.
    assert.ok(canCast(s, 5));
    const hit = until(
      game,
      (s) => s.effects.some((e) => e.kind === fx.hit && e.target === 6),
      40,
    );
    assert.ok(hit.hp < before.hp);
    assert.equal(keeper(hit).open, 0);
  }
});
test("the last seal answers a counter with one more strike that needs another skill", () => {
  const game = create();
  game.startTrial(0);
  const strikes: number[] = [];
  for (let i = 0; i < 700 && keeper(game.read())?.hp !== 0; i++) {
    const foe = keeper(game.read());
    if (foe?.tell && foe.tell === foe.windup - 1) strikes.push(foe.move);
    answer(game);
  }
  // The oni rallies with its own stance, never one with the same counter.
  assert.deepEqual(strikes.slice(0, 3), [move.slam, move.wave, move.rush]);
  assert.ok(strikes.length > 5, "one opening never takes more than its share");
});

test("a beaten keeper stumbles onto the sword and nothing else can take it", () => {
  for (let id = 0; id < 9; id++) {
    const game = create();
    game.startTrial(id);
    let fall: State | undefined;
    for (let i = 0; i < 900 && !fall; i++) {
      follow(game);
      const s = game.read();
      assert.ok(s.hp, `keeper ${id} won`);
      if (s.doom) fall = s;
    }
    assert.ok(fall, `keeper ${id} never fell`);
    // Skills pressed now neither hasten the end nor delay it.
    for (let left = fall.doom - 1; left > 0; left--) {
      game.advance(left % 4);
      const s = game.read();
      assert.equal(s.doom, left);
      assert.ok(keeper(s).hp > 0 && !keeper(s).tell);
    }
    game.advance(-1);
    const end = game.read().effects.filter((e) => e.target === -6);
    assert.deepEqual(
      end.map((e) => e.kind),
      [fx.finish],
    );
    assert.ok(end[0].x <= 260);
  }
});
test("a lull foretells the next strike, and the first two skills set its terms", () => {
  // Ticks from the omen to the strike, and the opening it leaves.
  function play(slots: number[]) {
    const game = create();
    game.startTrial(0);
    const calm = until(game, (s) => keeper(s)?.x <= 665 && s.tick >= 30);
    assert.equal(calm.omen, move.slam);
    assert.equal(calm.omenAnswer, 2);
    for (const slot of slots) game.advance(slot);
    const edge = game.read().edge;
    const told = until(game, (s) => keeper(s).tell > 0);
    assert.equal(told.omen, 0);
    assert.equal(told.enemies[0].move, move.slam);
    const { windup } = keeper(told);
    until(game, (s) => keeper(s).tell === 15);
    game.advance(1);
    const open = until(
      game,
      (s) => keeper(s).open > 0 || s.effects.some((e) => e.kind === fx.break),
      16,
    );
    const riposte = open.effects
      .filter((e) => e.kind === fx.riposte)
      .reduce((sum, e) => sum + e.damage, 0);
    return { edge, windup, tick: told.tick, open: keeper(open).open, riposte };
  }
  const plain = play([]),
    hurried = play([0]),
    loaded = play([2]),
    both = play([2, 0, 3]);
  assert.deepEqual(
    [plain.edge, hurried.edge, loaded.edge, both.edge],
    [0, 1, 4, 5],
  );
  assert.equal(hurried.windup, plain.windup - 4);
  assert.ok(hurried.tick <= plain.tick);
  assert.equal(hurried.open, plain.open + 24);
  assert.ok(loaded.riposte > plain.riposte);
});
test("Tide in a lull slows the strike and lets Bolt break it, at the price of a parry", () => {
  const game = create();
  game.startTrial(1);
  until(game, (s) => s.tick >= 30);
  const quick = game.read().duration[1];
  game.advance(1);
  assert.equal(game.read().edge, 2);
  assert.ok(game.read().cooldown[1] > quick);
  until(game, (s) => keeper(s).tell === 20);
  assert.ok(canCast(game.read(), 2));
  game.advance(2);
  const broken = game.read();
  assert.equal(keeper(broken).tell, 0);
  assert.ok(broken.outcomes & outcome.stagger);
});
test("a guarded seal turns Bolt away, and Tide still parries the windup", () => {
  const game = create();
  game.startTrial(8);
  // The sun's seal is worn to its last point just before the hammer falls.
  for (let i = 0; i < 400; i++) {
    const foe = keeper(game.read());
    if (foe?.tell === 15 && foe.move === move.slam && !canTarget(foe, 2)) break;
    follow(game);
  }
  const worn = game.read();
  const boss = keeper(worn);
  assert.equal(boss.hp % (boss.maxHp / 3), 1);
  assert.equal(worn.cooldown[1], 0);
  assert.equal(canTarget(boss, 2), false);
  game.advance(1);
  until(game, (s) => s.effects.some((e) => e.kind === fx.break), 40);
  assert.ok(game.read().cooldown[1] > 0);
});
test("Bloom reflects an advancing flame wave and protects its caster", () => {
  const game = create();
  game.startTrial(0);
  for (let i = 0; i < 400 && keeper(game.read())?.move !== move.wave; i++)
    answer(game);
  const before = until(game, (s) => keeper(s).shot > 0 && keeper(s).tell <= 15);
  const bolt = keeper(before);
  game.advance(3);
  assert.ok(keeper(game.read()).shot < bolt.shot);
  const reflected = until(
    game,
    (s) => s.effects.some((e) => e.kind === fx.reflect && e.target === 6),
    fps,
  );
  assert.ok(reflected.hp >= before.hp);
  assert.ok(reflected.outcomes & outcome.clean);
  assert.equal(reflected.foxSlot, 3);
  game.advance(7);
  const guard = game.read();
  assert.equal(guard.foxForm, 3);
  assert.equal(guard.shield, Math.min(60, reflected.shield + 11));
  assert.equal(guard.cooldown[3], reflected.cooldown[3] - 1);
});
test("Bloom heals and guards against an incoming hit", () => {
  const game = create();
  const before = until(
    game,
    (s) =>
      s.hp < s.maxHp &&
      s.swing > 1 &&
      s.enemies.some((e) => e.tell === 1) &&
      s.enemies.every((e) => !e.leader),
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
    follow(game);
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
  // The fall plays out for 1.6 s. Inputs do nothing and nobody attacks.
  for (let i = 1; i <= fallTicks; i++) {
    game.advance(3);
    const s = game.read();
    assert.equal(s.fallen, i);
    assert.equal(s.tick, end.tick + i);
    assert.equal(s.distance, end.distance);
    assert.equal(s.hp + s.shield + s.effects.length, 0);
    assert.ok(s.enemies.every((e) => !e.tell && e.shot < 0));
  }
  const settled = game.read();
  game.advance(3);
  assert.deepEqual(game.read(), settled);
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
    follow(game);
  }
  assert.deepEqual(breaks, [2, 2, 2]);
  assert.deepEqual(
    patterns.map((row) => row.slice(0, 3)),
    [
      [move.slam, move.wave, move.rush],
      [move.orb, move.rain, move.volley],
      [move.rush, move.wave, move.feint],
    ],
  );
});

test("the skill tree is frozen for a run and its journal restores active effects exactly", () => {
  const game = create();
  const talents = [1, 1, 1, 1, 0, 0, 0, 1, 1, 0, 0, 1];
  game.reset(27, talents);
  talents.fill(0);
  const s = game.read();
  assert.deepEqual([...s.duration], [30, 90, 72, 135]);
  game.advance(2);
  assert.equal(game.read().effects.filter((e) => e.kind === fx.bolt).length, 2);
  game.advance(1);
  assert.equal(game.read().cooldown[2], 72 - 1 - fps - 36);
  game.advance(3);
  const active = game.read();
  assert.equal(active.shield, fps * 3);
  assert.equal(active.cooldown[2], 0);
  assert.equal(active.cooldown[1], 90 - 1 - fps * 2);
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
  // Standing still no longer carries anyone through a gate.
  assert.equal(idle.gates, 0);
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
        assert.ok(s.tick - lastFoe >= 15);
        break;
      }
      if (s.enemies.length) lastFoe = s.tick;
      // A late Dash shortens the remaining road.
      if (seed % 2 === 0 && s.travel > gate - 320) game.advance(0);
      else follow(game);
    }
    assert.equal(game.read().travel, gate);
  }
});

test("matching the Thorn Matron's counter skips its second attack, any other guard only softens the first", () => {
  const game = create(4);
  const lord = (s: State) => s.enemies.find((e) => e.kind === 6)!;
  for (let t = 0; t < 7000; t++) {
    const s = game.read();
    if (s.stage === 4 && lord(s)?.chain) break;
    if (s.bank) game.choose(0);
    // Skills spent in the lull before the strike could not answer it.
    if (s.stage === 4) answer(game);
    else follow(game);
  }
  const start = game.read();
  assert.equal(start.stage, 4);
  assert.equal(lord(start).chain, 2);
  const replay = game.save();
  until(game, (s) => lord(s).tell === 15);
  game.advance(1);
  // A worn seal breaks outright instead of opening.
  until(
    game,
    (s) => lord(s).open > 0 || s.effects.some((e) => e.kind === fx.break),
    16,
  );
  assert.equal(lord(game.read()).tell, 0);
  assert.ok(game.restore(replay));
  until(game, (s) => lord(s).tell === 12);
  game.advance(0);
  assert.ok(game.read().outcomes & outcome.misread);
  const counter = until(game, (s) => s.hp < start.hp, 14);
  assert.ok(counter.hp < start.hp);
  assert.equal(lord(counter).open, 0);
  assert.equal(lord(counter).chain, 0);
  assert.notEqual(lord(counter).move, lord(start).move);
  assert.ok(lord(counter).tell >= 25);
  // The follow-up is a volley. Its own counter still ends the exchange.
  assert.equal(lord(counter).move, move.volley);
  until(game, (s) => canCast(s, 3) && lord(s).tell <= 10);
  game.advance(3);
  const end = until(game, (s) => lord(s).tell === 0, 12);
  assert.ok(end.outcomes & outcome.clean);
  assert.ok(lord(end).open || end.effects.some((e) => e.kind === fx.break));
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
  // Arrive with both skills ready.
  const ready = (s: State) =>
    canCast(s, 1) &&
    canCast(s, 2) &&
    s.enemies.some((e) => e.move === move.wall && e.tell > 30);
  for (let i = 0; i < 3000 && !ready(game.read()); i++) follow(game);
  // Tide only breaks the wall once it is close to charging.
  const early = formation(game, move.wall);
  const before = game.save();
  game.advance(1);
  assert.ok(!game.read().effects.some((e) => e.kind === fx.rout));
  assert.ok(game.restore(before));
  const lead = formation(game, move.wall, 24);
  assert.equal(lead.id, early.id);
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
  const armed = (s: State) =>
    canCast(s, 1) &&
    canCast(s, 2) &&
    s.enemies.some((e) => e.move === move.barrage && e.tell > 30);
  for (let i = 0; i < 3000 && !armed(game.read()); i++) follow(game);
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
  while (!game.read().enemies.some((e) => e.move === move.howl && e.tell))
    follow(game);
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
    // The faster rotation lets the optimized build avoid every early hit.
    assert.ok(result.peak > 0);
    // Steady guarding can now see an early road through as well.
    if (policy === "spam") assert.ok(result.earlyHits > 0);
    if (policy === "optimized") {
      assert.equal(result.earlyHits, 0);
      assert.ok(result.gates >= 9);
    }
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
      follow(game);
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

test("a full charge buys one signature and restores its exact activation on replay", () => {
  const g = create();
  for (const slot of [4, 5, 6]) {
    assert.equal(canCast(g.read(), slot), false);
    g.advance(slot);
    assert.equal(
      g.read().effects.some((e) => e.kind >= fx.fury),
      false,
    );
  }
  const ready = (s: State) =>
    s.charge === 100 &&
    s.swing <= 1 &&
    s.dash <= 1 &&
    s.enemies.some((e) => e.leader === 0 && e.x <= 500);
  while (!ready(g.read())) follow(g);
  const charged = g.read();
  assert.equal(charged.stage, 1);
  const replay = g.save();
  for (const [slot, fxType] of [
    [4, fx.fury],
    [5, fx.frost],
    [6, fx.storm],
  ]) {
    assert.ok(g.restore(replay));
    assert.ok(canCast(g.read(), slot));
    g.advance(slot);
    const s = g.read();
    assert.ok(s.effects.some((e) => e.kind === fxType));
    assert.equal(s.charge, 0);
    assert.equal(canCast(s, 4), false);
    if (slot === 4) {
      assert.equal(s.fury, 5 * fps);
      assert.ok(s.swing <= 7);
      assert.ok(
        s.effects.some(
          (e) =>
            e.kind === fx.cut || e.kind === fx.finish || e.kind === fx.riposte,
        ),
      );
    }
    if (slot === 5) assert.equal(s.frost, 3 * fps);
    if (slot === 6) {
      assert.equal(s.storm, 4 * fps);
      assert.ok(s.effects.some((e) => e.kind === fx.star));
    }
    for (let i = 0; i < 10; i++) g.advance();
    const next = g.read();
    assert.equal(next.charge, 0);
    const restored = create();
    assert.ok(restored.restore(g.save()));
    assert.deepEqual(restored.read(), next);
  }
});

test("Winter Seal interrupts a keeper, freezes the opening and shatters Tide's soak", () => {
  const g = create();
  g.startTrial(0);
  const lord = (s: State) => s.enemies.find((e) => e.kind === 6)!;
  const start = until(g, (s) => !!lord(s)?.tell);
  assert.ok(canCast(start, 5));
  g.advance(5);
  const frozen = lord(g.read());
  assert.equal(frozen.tell, 0);
  assert.ok(frozen.open);
  for (let i = 0; i < 5; i++) g.advance();
  assert.equal(lord(g.read()).open, frozen.open);
  g.advance(1);
  const shattered = g.read();
  assert.ok(
    shattered.effects.some((e) => e.kind === fx.shatter && e.target === 6),
  );
  assert.equal(lord(shattered).soaked, 0);
  assert.equal(lord(shattered).hp, (2 * frozen.maxHp) / 3);
  assert.ok(lord(shattered).retreat);
});

test("Crossfire rewards Bolt after launch, Dark ritual accepts a signature or Tide and Dash", () => {
  const g = create();
  g.reset(22, [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1]);
  let crossfire = false,
    signature = false,
    combo = false;
  for (let i = 0; i < 30000; i++) {
    const s = g.read();
    assert.ok(s.hp);
    if (s.bank) g.choose(0);
    const lead = s.enemies.find((e) => e.id === e.leader && e.tell);
    if (
      lead?.move === move.crossfire &&
      lead.tell > 24 &&
      !crossfire &&
      canCast(s, 2)
    ) {
      const journal = g.save();
      g.advance(2);
      assert.ok(!g.read().effects.some((e) => e.kind === fx.rout));
      assert.ok(g.restore(journal));
      until(
        g,
        (s) => s.enemies.some((e) => e.id === lead.id && e.tell === 24),
        30,
      );
      g.advance(2);
      checkRout(g, lead.id);
      crossfire = true;
      assert.ok(g.restore(journal));
    }
    if (lead?.move === move.ritual) {
      if (!crossfire) {
        follow(g);
        continue;
      }
      const journal = g.save();
      if (canCast(s, 6)) {
        g.advance(6);
        checkRout(g, lead.id);
        signature = true;
        assert.ok(g.restore(journal));
      }
      if (canCast(s, 0) && canCast(s, 1)) {
        g.advance(1);
        g.advance(0);
        checkRout(g, lead.id);
        combo = true;
        assert.ok(g.restore(journal));
      }
      if (signature && combo) return;
    }
    follow(g);
  }
  assert.fail("missing late formation");
});

test("the seeded nine-keeper deck, layered rules and all three powers sustain long runs", () => {
  const a = simulate(27, "expert", 2700);
  const b = simulate(1, "expert", 1500);
  assert.ok(a.gates >= 46);
  assert.ok(a.peak <= 0.48);
  assert.ok(a.signatures.every((n) => n > 0));
  const order = (r: typeof a) => r.stages.map((e) => e.bossId);
  const bosses = order(a);
  const deck = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(bosses.slice(0, 9), deck);
  assert.notDeepEqual(bosses.slice(9, 18), order(b).slice(9, 18));
  for (let i = 9; i + 9 <= bosses.length; i += 9) {
    assert.notEqual(bosses[i - 1], bosses[i]);
    assert.deepEqual(bosses.slice(i, i + 9).sort(), deck);
  }
  assert.equal(new Set(a.stages.slice(9).map((e) => e.rule)).size, 5);
  for (const [i, s] of a.stages.entries()) {
    assert.equal(!!s.rule, s.stage >= 10);
    if (s.rule) assert.notEqual(s.rule, a.stages[i - 1].rule);
    assert.equal(!!s.secondRule, s.stage >= 37);
    if (s.secondRule) assert.notEqual(s.rule, s.secondRule);
  }
});

test("timed spirit calls reward all four counters without defeating late pressure", () => {
  const hunter = simulate(27, "hunter", 4 * 60 * 60);
  const mash = simulate(27, "mash", 4 * 60 * 60);
  assert.ok(hunter.firstFox < 3);
  assert.ok(hunter.foxes.every((n) => n > 0));
  assert.ok(hunter.nineTails > 0);
  assert.ok(hunter.fangHits > hunter.nineTails);
  assert.ok(!hunter.alive);
  assert.ok(hunter.gates > mash.gates && hunter.gates >= 46);
  assert.ok(hunter.peak <= 0.48);
});

test("formerly runaway expert routes end naturally within the replay window", () => {
  for (const seed of [20, 51, 69]) {
    const run = simulate(seed, "expert", 4 * 60 * 60);
    assert.ok(run.gates >= 72);
    assert.equal(run.alive, false, "seed " + seed);
    assert.ok(run.peak <= 0.48);
  }
});

test("oversized or invalid journals fail before replacing a live run", () => {
  const game = create(88);
  game.advance(0);
  const live = game.save();
  const ticks = 24 * 60 * 60 * fps;
  assert.equal(game.restore({ ...live, ticks: ticks + 1 }), false);
  assert.equal(game.restore({ ...live, ticks, actions: [ticks * 11] }), false);
  assert.equal(game.restore({ ...live, ticks, actions: [1, 2] }), false);
  assert.deepEqual(game.save(), live);
});

test("the last two upgrades exhaust the pool while levels keep advancing", () => {
  // Seed an extreme rank layout directly in the C header. Normal runs
  // finish long before a player can spend all 324 upgrade points.
  const engine = new WebAssembly.Instance(new WebAssembly.Module(bytes))
    .exports as unknown as {
    memory: WebAssembly.Memory;
    reset(seed: number, talents: number): number;
    step(skill: number): void;
    grant(slot: number): void;
  };
  const header = new Int32Array(engine.memory.buffer, engine.reset(73, 0), 35);
  const choices = () => [...header.subarray(23, 26)];
  const levelUp = () => {
    header[8] = header[9];
    engine.step(-1);
  };
  header.set([100, 5, 6, 4, 3, 3, 99, 3, 99], 26);
  header[7] = 323;
  levelUp();
  levelUp();
  levelUp();
  assert.equal(header[14], 2);
  assert.deepEqual(choices(), [6, 8, -1]);
  engine.grant(2);
  assert.equal(header[14], 2);
  engine.grant(1);
  assert.deepEqual(choices(), [6, -1, -1]);
  engine.grant(0);
  assert.deepEqual(choices(), [-1, -1, -1]);
  const maxHp = header[6];
  levelUp();
  assert.equal(header[14], 0);
  assert.equal(header[7], 327);
  assert.equal(header[6], maxHp + 12);
});

test("a last-moment Dash slips any strike and cuts straight through the seal", () => {
  const game = duel(0, 8);
  assert.equal(keeper(game.read()).move, move.slam);
  game.advance(0);
  const met = until(game, (s) => !!(s.outcomes & outcome.nerve), 12);
  assert.ok(met.effects.some((e) => e.kind === fx.evade));
  assert.ok(met.effects.some((e) => e.kind === fx.break));
  assert.ok(met.foxTicks > 0);
  // The safe Tide only opens the wound and returns half its cooldown.
  const safe = duel(0, 15);
  safe.advance(1);
  const parried = until(safe, (s) => keeper(s).open > 0, 16);
  assert.ok(!(parried.outcomes & outcome.nerve));
  assert.ok(!parried.effects.some((e) => e.kind === fx.break));
  // Pressed any earlier, the same Dash is a misread.
  const early = duel(0, 14);
  early.advance(0);
  assert.ok(early.read().outcomes & outcome.misread);
});

test("a last-moment Tide stands firm against a lunge and cuts deep", () => {
  const game = duel(2, 8);
  assert.equal(keeper(game.read()).move, move.rush);
  game.advance(1);
  const met = until(game, (s) => !!(s.outcomes & outcome.nerve), 12);
  assert.ok(met.effects.some((e) => e.kind === fx.riposte));
  // Either the cut takes the seal or the longest opening follows.
  assert.ok(
    met.effects.some((e) => e.kind === fx.break) || keeper(met).open >= 60,
  );
  assert.equal(met.hp, met.maxHp);
  const early = duel(2, 14);
  early.advance(1);
  assert.ok(early.read().outcomes & outcome.misread);
});

test("bold answers need a calm hand: a skill pressed since the warning spoils them", () => {
  const game = duel(0, 30);
  game.advance(3);
  until(game, (s) => keeper(s).tell === 8);
  game.advance(0);
  for (let i = 0; i < 12; i++) {
    game.advance();
    assert.ok(!(game.read().outcomes & outcome.nerve));
  }
});

test("a right answer on the road quickens the run and a blow makes the runner stumble", () => {
  const game = create(3);
  const seen = { stride: 0, plain: 0 };
  for (let i = 0; i < 900 && !(seen.stride && seen.plain); i++) {
    const before = game.read();
    follow(game);
    const s = game.read();
    if (s.stage !== 1 || s.travel >= gate - 300) break;
    if (before.stride > 1 && s.stride > 0)
      seen.stride = s.travel - before.travel;
    if (before.stride === 0 && s.stride === 0)
      seen.plain = s.travel - before.travel;
  }
  assert.ok(seen.plain > 0);
  assert.ok(seen.stride > seen.plain * 1.5);
  const hurt = create(3);
  const hit = until(hurt, (s) => s.stride < 0, 1200);
  hurt.advance();
  assert.ok(hurt.read().travel - hit.travel < seen.plain);
});
