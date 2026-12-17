import { test } from "node:test";
import assert from "node:assert/strict";
import { Game, idle, journey, drawReach, drawReady } from "./engine.ts";
import { Sound } from "./audio.ts";
import { anticipation, Frames, strikePose } from "./motion.ts";

test("the ready cue and range preview match the sweep for each blade", () => {
  for (const weapon of [0, 1, 2]) {
    const g = new Game(journey(122));
    g.s.weapon = weapon;
    g.s.bag[12] = 1;
    g.s.p.draw = drawReady - 0.01;
    g.player({ ...idle, draw: true }, 1 / 60);
    assert.equal(g.fx.at(-1)?.kind, "ready");
    g.player(idle, 1 / 60);
    assert.equal(g.fx.find((f) => f.kind === "cut")?.n, drawReach(g.s));
  }
});

test("the fox lines up an approaching cut without changing movement or striking early", () => {
  const g = new Game(journey(11));
  const p = g.s.p;
  Object.assign(p, { x: 0, z: 0, angle: 0, swing: 0 });
  g.spawn(3, { x: 3.6, z: 0 });
  const before = { ...p };
  const wind = anticipation(g.s)!;
  assert.ok(wind.lift > 0 && wind.angle > 0);
  assert.deepEqual(p, before);
  p.chain = 0.9;
  p.combo = 1;
  assert.ok(anticipation(g.s)!.lift < 0);
  p.roll = 0.1;
  assert.equal(anticipation(g.s), undefined);
});

function strike(draw: number) {
  const g = new Game(journey(894)),
    frames = new Frames();
  g.s.world.rocks = [];
  g.s.encounter = 0;
  Object.assign(g.s.p, { x: 0, z: 0, draw });
  for (const x of [-0.6, 0.6]) g.spawn(3, { x, z: 1.6 });
  frames.capture(g.s);
  g.tick(idle);
  const p = frames.sample(g.s, 0).p;
  return { fx: g.fx, pose: strikePose(p.anim, 0.27, 1) };
}
test("contact pose coincides with sparks for a normal and a drawn cut", () => {
  for (const draw of [0, 1]) {
    const { fx, pose } = strike(draw);
    assert.equal(fx.filter((f) => f.kind === "spark").length, 2);
    assert.ok(pose.extension >= 0.8);
  }
  assert.equal(strikePose(0, 0.27, 1).extension, 0);
  assert.ok(strikePose(0.2, 0.27, 1).arc * strikePose(0.2, 0.27, -1).arc < 0);
});
test("a cleave sounds like one contact even with multiple victims", () => {
  const { fx } = strike(1);
  const sound = new Sound(),
    cues: string[] = [];
  sound.fx = (f) => {
    cues.push(f.kind);
  };
  sound.playFrame(fx);
  assert.deepEqual(cues, ["cut", "spark"]);
});
test("holding a draw gives a single ready cue before release", () => {
  const g = new Game(journey(42));
  for (let i = 0; i < 120; i++) g.player({ ...idle, draw: true }, 1 / 60);
  assert.equal(g.fx.filter((f) => f.kind === "ready").length, 1);
  g.player(idle, 1 / 60);
  assert.ok(g.fx.some((f) => f.kind === "cut" && f.value === "draw"));
});
