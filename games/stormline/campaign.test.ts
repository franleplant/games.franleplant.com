import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  createSim,
  readState,
  type Input,
  type State,
  type Vec,
} from "./sim.ts";
import { bosses, chapters } from "./story.ts";

const wasm = new WebAssembly.Module(
  readFileSync(new URL("engine.wasm", import.meta.url)),
);
const idle: Input = { x: 0, y: 0, dash: false, overload: false };

test("classic clients can still read the snapshot prefix without the campaign trailer", () => {
  const sim = createSim(wasm, 2);
  const state = sim.step(idle, idle);
  const legacy = sim.bytes(true);
  const extended = sim.bytes();
  assert.ok(extended.length > legacy.length);
  assert.deepEqual(extended.slice(0, legacy.length), legacy);
  const old = readState(legacy.buffer);
  assert.deepEqual(old.pilots, state.pilots);
  assert.deepEqual(old.bullets, state.bullets);
  assert.deepEqual(old.enemies, state.enemies);
  assert.equal(old.objective, "classic");
  assert.throws(() => readState(extended.slice(0, -4).buffer), RangeError);
});

test("speed and dash upgrades apply independently to the pilot who equipped them", () => {
  const sim = createSim(wasm, 1, 0, 0, 1);
  const up = { ...idle, y: -1 };
  for (let i = 0; i < 30; i++) sim.advance(up, up);
  const [a, b] = sim.read().pilots;
  assert.ok(Math.abs(b.vy / a.vy - 1.15) < 0.01);
  const dash = { ...up, dash: true };
  const [first, second] = sim.step(dash, dash).pilots;
  assert.equal(first.cooldown, 2);
  assert.ok(Math.abs(second.cooldown - 1.1) < 0.001);
});

test("a spread volley diverges while a rail shot passes through its first target", () => {
  const sim = createSim(wasm, 2, 0, 2, 3);
  let state = sim.step(idle, idle);
  const spread = state.bullets.filter((b) => b.side === 0);
  assert.equal(spread.length, 3);
  assert.ok(spread.every((b) => b.r === 4));
  assert.equal(new Set(spread.map((b) => b.angle)).size, 3);
  const rail = state.bullets.find((b) => b.side === 1);
  assert.ok(rail);
  assert.equal(rail.r, 9);
  for (let i = 0; i < 30; i++) {
    const old = state;
    state = sim.step(idle, idle);
    const shot = state.bullets.find((b) => b.id === rail.id);
    if (!shot) break;
    const victim = old.enemies.find(
      (e) => Math.hypot(shot.x - e.x, shot.y - e.y) < e.r + shot.r,
    );
    if (
      victim &&
      (state.enemies.find((e) => e.id === victim.id)?.hp ?? 0) < victim.hp
    )
      return;
  }
  assert.fail("expected the fired rail bolt to survive an impact");
});

test("chain bolts jump twice and damage two different nearby targets", () => {
  const sim = createSim(wasm, 2, 0, 5, 0);
  for (let i = 0; i < 600; i++) {
    const old = sim.read();
    const state = sim.step(idle, idle);
    if (!state.arcs.length) continue;
    assert.equal(state.arcs.length, 2);
    const [first, second] = state.arcs;
    assert.ok(first.life > 0 && second.life > 0);
    assert.deepEqual([first.tx, first.ty], [second.x, second.y]);
    const targets = state.arcs.map((arc) => {
      const target = old.enemies.find(
        (e) => Math.hypot(arc.tx - e.x, arc.ty - e.y) < e.r,
      );
      assert.ok(target);
      assert.ok(
        (state.enemies.find((e) => e.id === target.id)?.hp ?? 0) < target.hp,
      );
      return target.id;
    });
    assert.equal(new Set(targets).size, 2);
    return;
  }
  assert.fail("expected an arc between targets");
});

test("a wingmate can trigger the medic's team heal once per overload", () => {
  const sim = createSim(wasm, 1, 0, 4, 0);
  for (let i = 0; i < 3000; i++) {
    const state = sim.step(idle, idle);
    if (state.charge < 100 || !state.pilots.every((p) => p.hp > 0 && p.hp < 5))
      continue;
    const fired = sim.step(idle, { ...idle, overload: true });
    assert.deepEqual(
      fired.pilots.map((p) => p.hp),
      state.pilots.map((p) => p.hp + 1),
    );
    assert.deepEqual(
      sim.step(idle, idle).pilots.map((p) => p.hp),
      fired.pilots.map((p) => p.hp),
    );
    return;
  }
  assert.fail("expected two damaged pilots with a full shared meter");
});

test("a medic halves rescue time without changing the restored hull", () => {
  function rescue(kit: number) {
    const sim = createSim(wasm, 1, 2, kit, kit);
    let s = sim.read();
    for (
      let frame = 0;
      frame < 1500 && s.pilots.every((p) => p.hp > 0);
      frame++
    )
      s = sim.step(idle, idle);
    const down = s.pilots.findIndex((p) => !p.hp);
    assert.ok(down >= 0);
    let close = 0;
    for (let i = 0; i < 200; i++) {
      const [a, b] = s.pilots;
      const x = Math.sign(b.x - a.x),
        y = Math.sign(b.y - a.y);
      s = sim.step({ ...idle, x, y }, { ...idle, x: -x, y: -y });
      if (s.pilots[down].hp) {
        assert.equal(s.pilots[down].hp, 4);
        return close + 1;
      }
      if (s.pilots[down].revive > 0) close++;
    }
    assert.fail("expected a rescue");
  }
  assert.equal(rescue(4) * 2, rescue(0));
});

function steer(p: Vec, goal: Vec, dash: boolean, overload: boolean): Input {
  const x = goal.x - p.x,
    y = goal.y - p.y,
    r = Math.max(42, Math.hypot(x, y));
  return { x: x / r, y: y / r, dash, overload };
}

// Fly two ordinary inputs, keeping the line across the objective. Away from
// buoys and runners, circle in opposite positions and alternate dash turns.
function fly(state: State, side: number, frame: number): Input {
  const p = state.pilots[side],
    mate = state.pilots[1 - side];
  const angle =
    state.waveTime * (state.objective === "escort" ? 1.23 : 0.91) +
    side * Math.PI;
  let goal: Vec = {
    x: 640 + 400 * Math.cos(angle),
    y: 360 + 265 * Math.sin(angle),
  };
  // In Storm, move the second launch into the 36-tick pairing window.
  let dash = (frame + side * (state.mission >= 15 ? 20 : 68)) % 136 === 0;
  if (state.beacon) {
    const b = state.beacon;
    goal =
      state.objective === "light"
        ? { x: b.x + (side === 0 ? -245 : 245), y: b.y }
        : { x: b.x + 215 * Math.cos(angle), y: b.y + 215 * Math.sin(angle) };
    dash = false;
  } else if (state.objective === "intercept" && state.mission >= 15) {
    // Stop runners near the middle of the arena with the paired dash.
    goal = {
      x: 680 + 195 * Math.sin(state.waveTime * 1.55),
      y: side ? 670 : 50,
    };
  } else if (state.objective === "intercept") {
    goal = {
      x: 880 + 155 * Math.sin(state.waveTime * 1.45),
      y: side ? 665 : 55,
    };
    dash = false;
  }
  if (!mate.hp || !p.hp) goal = mate;
  return steer(
    p,
    goal,
    dash,
    state.charge === 100 && state.objective !== "reflect",
  );
}

test("a solo pilot and the computer wingmate can light the buoys and finish chapter one", () => {
  const sim = createSim(wasm, 2, 3);
  let state = sim.read();
  let charging = false;
  for (let frame = 0; frame < 12000 && state.status === "playing"; frame++) {
    state = sim.step(fly(state, 0, frame));
    if (state.beacon && state.beacon.charge > 0 && state.beacon.charge < 1)
      charging = true;
  }
  assert.ok(charging);
  assert.equal(state.status, "won");
});

test("neglecting objectives costs the mission even when the pilots survive", () => {
  for (const mission of [3, 7, 10, 13]) {
    const sim = createSim(wasm, 2, mission, 3, 4);
    let state = sim.read();
    // Circle well away from the objective and never dash.
    function avoid(side: number, frame: number) {
      if (state.objective === "reflect")
        return { ...fly(state, side, frame), dash: false };
      const phase = state.waveTime * 1.5 + side * Math.PI;
      const goal =
        state.objective === "intercept"
          ? { x: 640 + 330 * Math.cos(phase), y: 550 + 120 * Math.sin(phase) }
          : { x: 155 + 105 * Math.cos(phase), y: 360 + 235 * Math.sin(phase) };
      return steer(state.pilots[side], goal, false, true);
    }
    for (let frame = 0; frame < 6000 && state.status === "playing"; frame++)
      state = sim.step(avoid(0, frame), avoid(1, frame));
    assert.equal(state.status, "lost");
    assert.equal(state.wave, 1);
    assert.ok(
      state.pilots.some((p) => p.hp > 0),
      state.objective,
    );
    if (state.objective === "light" || state.objective === "reflect") {
      assert.equal(state.progress, 0);
      assert.equal(state.remaining, 0);
    } else assert.equal(state.integrity, 0);
  }
});

test("the same opening buoy earns 50% more in Storm", () => {
  function light(mission: number) {
    const sim = createSim(wasm, 1, mission);
    for (let i = 0; i < 84; i++) sim.advance(idle, idle);
    const state = sim.read();
    assert.equal(state.progress, 1);
    assert.equal(state.kills, 0);
    assert.ok(state.score > 0);
    return state.score;
  }
  assert.equal(light(15), 1.5 * light(3));
});

test("Storm grants one charge bonus for launches at most 0.6 seconds apart", () => {
  function paired(mission: number, delay: number) {
    // Use the opening of a hunt before anything crosses the line.
    const sim = createSim(wasm, 2, mission);
    for (let t = 0; t <= delay; t++)
      sim.advance({ ...idle, dash: t === 0 }, { ...idle, dash: t === delay });
    const earned = sim.read().charge;
    // A second press while cooling down cannot trigger another pair.
    sim.advance({ ...idle, dash: true }, { ...idle, dash: true });
    assert.equal(sim.read().charge, earned);
    return earned;
  }
  assert.equal(paired(14, 0), 0);
  assert.equal(paired(26, 0), 20);
  assert.equal(paired(26, 36), 20);
  assert.equal(paired(26, 37), 0);
  const solo = createSim(wasm, 2, 26);
  const mirrored = solo.step({ ...idle, dash: true });
  assert.ok(mirrored.pilots.every((p) => p.dash > 0));
  assert.equal(mirrored.charge, 20);
  assert.equal(mirrored.paired, Math.fround(0.6));
  for (let t = 1; t < 36; t++) solo.advance(idle);
  assert.ok(solo.read().paired > 0);
  assert.equal(solo.step(idle).paired, 0);
});

test("Storm adds mines, reinforcements and heavier guardian salvos", () => {
  function pressure(mission: number) {
    const sim = createSim(wasm, 2, mission, 3, 4);
    const mines = new Set<number>(),
      foes = new Set<number>();
    let state = sim.read();
    for (let frame = 0; frame < 600; frame++) {
      state = sim.step(fly(state, 0, frame), fly(state, 1, frame));
      for (const h of state.hazards) mines.add(h.id);
      for (const e of state.enemies) foes.add(e.id);
    }
    return { mines: mines.size, foes: foes.size };
  }
  function firstSalvo(mission: number) {
    const sim = createSim(wasm, 2, mission);
    for (let frame = 0; frame < 160; frame++) {
      const shots = sim.step(idle, idle).bullets.filter((b) => b.side === 2);
      if (shots.length) return shots.length;
    }
    assert.fail("missing Bastion salvo");
  }
  const normal = pressure(6),
    storm = pressure(18);
  assert.ok(storm.foes > normal.foes);
  assert.ok(storm.mines > normal.mines);
  assert.ok(firstSalvo(26) > firstSalvo(14));
});

// The Rust wave schedule and the briefings read by the pilots must agree.
const replays = [
  { mode: "Campaign co-op", start: 3, seed: 2, kits: [3, 4], solo: false },
  { mode: "Storm co-op", start: 15, seed: 1, kits: [2, 4], solo: false },
  { mode: "Storm solo", start: 15, seed: 4, kits: [4, 0], solo: true },
];
for (const { mode, start, seed, kits, solo } of replays) {
  for (const [index, chapter] of chapters.entries()) {
    const mission = index + start;
    test(`${mode} can clear ${chapter.name} and defeat ${bosses[chapter.boss]}`, () => {
      const sim = createSim(wasm, seed, mission, kits[0], kits[1]);
      let state = sim.read();
      const seen = new Map<number, string>();
      const guardians = new Set<number>();
      const warned = new Set<number>();
      let mine = false,
        flow = false,
        runner = false,
        windup = false;
      for (
        let frame = 0;
        frame < 24000 && state.status === "playing";
        frame++
      ) {
        const old = state;
        state = sim.step(
          fly(state, 0, frame),
          solo ? undefined : fly(state, 1, frame),
        );
        assert.equal(state.mission, mission);
        assert.ok(state.integrity >= 0 && state.integrity <= 100);
        assert.ok(state.progress <= state.goal);
        seen.set(state.wave, state.objective);
        if (old.wave === state.wave) assert.ok(state.progress >= old.progress);
        if (state.objective === "survive") {
          if (Math.hypot(state.current.x, state.current.y) > 0) flow = true;
          for (const hazard of state.hazards) {
            if (hazard.active) {
              mine = true;
              assert.ok(warned.has(hazard.id));
            } else warned.add(hazard.id);
          }
        }
        if (
          state.objective === "intercept" &&
          state.enemies.some((e) => e.runner)
        )
          runner = true;
        const boss = state.enemies.find((e) => e.kind === 4);
        if (boss) {
          assert.equal(boss.mini, state.wave < 4);
          assert.equal(state.objective, boss.mini ? "hunt" : "boss");
          guardians.add(state.wave);
          if (!boss.mini) assert.equal(boss.boss, chapter.boss);
          if (!boss.mini && boss.tell > 0) {
            const previous = old.enemies.find((e) => e.id === boss.id);
            if (previous && previous.tell > 0) {
              windup = true;
              assert.equal(boss.angle, previous.angle);
            }
          }
        }
      }
      assert.equal(
        state.status,
        "won",
        `wave ${state.wave} ${state.objective} ${state.progress}/${state.goal}`,
      );
      assert.deepEqual([...seen.values()], [...chapter.tasks, "boss"]);
      assert.equal(state.progress, state.goal);
      assert.ok(state.pilots.some((p) => p.hp > 0));
      assert.equal(
        guardians.size,
        chapter.tasks.filter((t) => t === "hunt").length + 1,
      );
      assert.ok(windup);
      if (chapter.tasks.includes("survive")) assert.ok(mine && flow);
      if (chapter.tasks.includes("intercept")) assert.ok(runner);
      assert.ok(!state.enemies.some((e) => e.kind === 4));
    });
  }
}
