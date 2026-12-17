import assert from "node:assert/strict";
import { test } from "node:test";
import { blank, Voyage, loadSave, type Control } from "./game.ts";
import { p, buildIsland, contains, distance, type Prop } from "./world.ts";

function run(g: Voyage, duration: number, input: Partial<Control> = {}) {
  const ctrl = { ...blank(), ...input };
  while (duration > 1e-8) {
    const step = Math.min(1 / 120, duration);
    g.tick(step, ctrl);
    duration -= step;
    ctrl.jump = false;
  }
}
function stage(n: number) {
  const g = new Voyage();
  for (let i = 0; i < n; i++) g.nextChapter();
  return g;
}
function find(g: Voyage, id: string) {
  const q = g.island.props.find((q) => q.id === id);
  assert.ok(q, id);
  return q;
}
function fire(g: Voyage, q: Prop) {
  const a = g.camera;
  g.yaw = Math.atan2(a.x - q.x, a.z - q.z);
  g.pitch = Math.atan2(q.y - a.y, Math.hypot(a.x - q.x, a.z - q.z));
  assert.equal(g.target()?.id, q.id);
  g.use();
  run(g, 0.27);
}
function interact(g: Voyage, id: string) {
  const q = find(g, id);
  g.pos = p(q.x, q.y - 1.12, q.z + 1.98);
  fire(g, q);
}
function align(g: Voyage, id: string) {
  interact(g, id);
  const d = g.dial!;
  assert.ok(d);
  assert.equal(g.has(id), false);
  g.rotate((d.target - d.angle) / (d.prop.kind === "prism" ? 0.035 : 1));
  run(g, 0.41);
  assert.equal(g.has(id), false);
  run(g, 0.26);
  assert.ok(g.has(id));
}
function ring(g: Voyage, at: ReturnType<typeof p>) {
  g.pos = at;
  for (const note of g.songNotes) fire(g, find(g, "b" + note));
  assert.ok(g.has("song"));
}
test("walking accelerates, respects equipment colliders, brakes, jumps and lands", () => {
  const g = stage(0);
  run(g, 0.12, { forward: 1 });
  assert.ok(g.pos.z < 3.5 && g.pos.z > 3.05);
  run(g, 0.96, { forward: 1, run: true });
  run(g, 0.35);
  assert.ok(distance(g.pos, p(0.2, 0, -4)) > 0.74);
  run(g, 0.24, { jump: true });
  assert.ok(!g.grounded && g.pos.y > 0.85);
  run(g, 0.81);
  assert.equal(g.pos.y, 0);
  assert.ok(g.grounded);
});
test("drawbridge requires the cell and a stable regulator, then supports the entire crossing", () => {
  const g = stage(0);
  assert.equal(g.active(find(g, "tune")), false);
  assert.equal(g.active(find(g, "cell")), false);
  g.use(find(g, "radio"));
  assert.equal(g.equipped, false);
  interact(g, "radio");
  interact(g, "cell");
  interact(g, "socket");
  interact(g, "tune");
  g.rotate(58);
  run(g, 0.58);
  g.rotate(-8);
  run(g, 0.14);
  assert.equal(g.dial?.lock, 0);
  g.rotate(8);
  run(g, 0.8);
  assert.ok(g.bridge < 1);
  run(g, 2.22);
  assert.equal(g.bridge, 1);
  g.pos = p(0, 0, -9);
  g.yaw = 0;
  run(g, 3.5, { forward: 1 });
  assert.ok(g.pos.z < -24 && g.grounded);
});
test("score costs one note per wrong bell, locks on success and enables departure", () => {
  const g = stage(0);
  g.complete("tune");
  g.bridge = 1;
  g.pos = p(0, 0, -24);
  fire(g, find(g, "b1"));
  fire(g, find(g, "b0"));
  assert.equal(g.song, 2);
  fire(g, find(g, "b1"));
  assert.equal(g.song, 1);
  fire(g, find(g, "b0"));
  fire(g, find(g, "b2"));
  assert.equal(g.active(find(g, "b1")), false);
  interact(g, "exit");
  run(g, 4.8);
  assert.equal(g.chapter, 1);
  assert.equal(g.song, 0);
});
test("every line lands on solid ground and no two props share an identifier", () => {
  for (let ch = 0; ch < 5; ch++) {
    const { decks, props } = buildIsland(ch);
    assert.equal(new Set(props.map((p) => p.id)).size, props.length);
    for (const q of props.filter((q) => q.kind === "hook")) {
      assert.ok(decks.some((d) => contains(d, q.x, q.z, -1) && Math.abs(d.y + 3.7 - q.y) < 1e-6));
    }
  }
});
test("reel follows an arc, debounces input and saves the landing", () => {
  const g = stage(1),
    hook = g.island.props.find((q) => q.kind === "hook")!;
  fire(g, hook);
  run(g, 0.39);
  assert.ok(g.pos.y > 3);
  assert.ok(g.riding);
  g.use(hook);
  run(g, 1.1);
  assert.equal(g.riding, undefined);
  assert.deepEqual(g.pos, g.checkpoint);
  assert.equal(g.pos.x, -9);
  const saved = loadSave(JSON.stringify(g.snapshot()))!;
  const loaded = new Voyage(saved);
  assert.deepEqual(loaded.pos, g.pos);
  run(g, 2, { run: true, right: 1 });
  assert.ok(g.deaths > 0);
  assert.deepEqual(g.checkpoint, loaded.pos);
});
test("mirrors can be solved in any order and do not unlock the bells early", () => {
  const g = stage(1);
  align(g, "b");
  align(g, "a");
  assert.ok(!g.songReady);
  align(g, "c");
  assert.ok(g.songReady);
  ring(g, p(2, 7, -50));
});
test("exposed crossings reset to the last dry checkpoint, cover and grounding work", () => {
  const g = stage(2);
  run(g, 8.1);
  assert.equal(g.deaths, 0);
  g.pos = p(0, 0, -12);
  run(g, 8);
  assert.equal(g.deaths, 1);
  assert.deepEqual(g.pos, g.island.origin);
  interact(g, "west");
  assert.equal(g.active(find(g, "ground")), false);
  interact(g, "east");
  align(g, "ground");
  assert.equal(g.stormOn, false);
  g.pos = p(0, 0, -13);
  run(g, 10);
  assert.equal(g.deaths, 1);
});
test("mooring pins time out, can be retried and release August only after both sides", () => {
  const g = stage(3);
  interact(g, "r");
  fire(g, find(g, "r0"));
  run(g, 14);
  assert.equal(g.active(find(g, "r1")), false);
  for (const side of ["r", "l"]) {
    interact(g, side);
    assert.ok(!g.has("freed"));
    for (let i = 0; i < 3; i++) fire(g, find(g, side + i));
  }
  assert.ok(g.has("freed"));
  g.pos = p(0, 0, -31);
  fire(g, find(g, "eye"));
  ring(g, p(0, 0, -24));
});
test("third order needs all four recordings, ordinary orders always work, endings persist", () => {
  for (let i = 0; i < 3; i++) {
    const g = stage(4);
    align(g, "last");
    interact(g, "brake");
    ring(g, p(-3, 8, -64));
    interact(g, "end" + i);
    g.choose();
    if (i === 2) {
      assert.equal(g.end, -1);
      for (let j = 0; j < 4; j++) g.complete("r" + j);
      g.choose();
    }
    assert.equal(g.end, i);
    const restored = new Voyage(loadSave(JSON.stringify(g.snapshot())));
    assert.equal(restored.end, i);
  }
});
test("Rowan recognizes a complete set only after collecting all four soundings", () => {
  const partial = stage(3);
  interact(partial, "r3");
  assert.equal(partial.records, 1);
  assert.ok(partial.diary.some(([name]) => name.includes("sounding 04")));
  assert.ok(!partial.diary.some(([, line]) => line.startsWith("Four soundings.")));
  const full = stage(3);
  for (let i = 0; i < 3; i++) full.flags.add("r" + i);
  interact(full, "r3");
  assert.ok(full.diary.some(([, line]) => line.startsWith("Four soundings.")));
});
test("bad storage is ignored and soundings, dialogue and time cross chapter boundaries", () => {
  assert.equal(loadSave("{"), undefined);
  assert.equal(loadSave(null), undefined);
  const g = stage(0);
  assert.equal(loadSave(JSON.stringify({ ...g.snapshot(), chapter: 80 })), undefined);
  assert.equal(loadSave(JSON.stringify({ ...g.snapshot(), checkpoint: p(80, 0, 99) })), undefined);
  for (let i = 0; i < 4; i++) {
    run(g, 4);
    interact(g, "r" + i);
    g.nextChapter();
  }
  assert.equal(g.records, 4);
  assert.ok(g.diary.length > 20);
  assert.ok(g.seconds >= 16);
});
test("outdated objectives stay in the log, while the Nursery revelation follows a fast departure", () => {
  const g = stage(0);
  interact(g, "radio");
  interact(g, "cell");
  interact(g, "socket");
  align(g, "tune");
  assert.ok(g.diary.length > g.queue.length);
  assert.ok(g.queue.every((line) => !line[1].includes("sun cell")));
  g.nextChapter();
  assert.equal(g.queue[0][0], "Kit");
  g.nextChapter();
  g.nextChapter();
  g.complete("song");
  run(g, 4.7);
  g.nextChapter();
  assert.ok(g.queue.some((line) => line[1].includes("voice as I fell")));
  assert.equal(g.queue.filter((line) => line[1].includes("voice as I fell")).length, 1);
});
test("overwriting a checkpoint never mutates an earlier save or duplicates collected recordings", () => {
  const g = stage(0);
  const snaps: ReturnType<Voyage["snapshot"]>[] = [];
  g.save = (s) => snaps.push(s);
  interact(g, "radio");
  const old = JSON.stringify(snaps[0]);
  interact(g, "r0");
  g.complete("r0");
  assert.equal(snaps.length, 2);
  assert.equal(JSON.stringify(snaps[0]), old);
  assert.equal(g.records, 1);
  const resume = new Voyage(snaps[1]);
  assert.equal(resume.records, 1);
  assert.equal(resume.active(find(resume, "r0")), false);
  assert.equal(resume.active(find(resume, "cell")), true);
});
test("the crown locks each ascent until the preceding machine is ready", () => {
  const g = stage(4);
  const [first, second] = g.island.props.filter((q) => q.kind === "hook");
  assert.ok(!g.active(first) && !g.active(second));
  align(g, "last");
  assert.ok(g.active(first) && !g.active(second));
  interact(g, "brake");
  assert.ok(g.active(second));
  assert.ok(g.songReady && !g.stormOn);
});
test("a movement step over a gap can still jump in the grace period", () => {
  const g = stage(0);
  g.pos = p(0, 0, -10.9);
  run(g, 0.105, { forward: 1, run: true });
  assert.ok(!g.grounded);
  run(g, 0.11, { jump: true });
  assert.ok(g.pos.y > 0.25);
});
test("the key emits shot, bell, miss and success feedback at the proper moments", () => {
  const g = stage(0),
    heard: string[] = [];
  g.event = (s) => heard.push(s);
  g.use();
  assert.equal(heard.length, 0);
  interact(g, "radio");
  assert.ok(heard.includes("success"));
  g.pitch = 1.3;
  g.use();
  run(g, 0.33);
  assert.ok(heard.includes("shot"));
  g.complete("tune");
  g.bridge = 1;
  g.pos = p(0, 0, -25);
  fire(g, find(g, "b2"));
  assert.equal(g.song, 0);
  assert.ok(g.songError > 0 && heard.includes("bell") && g.ttl > 0);
});
