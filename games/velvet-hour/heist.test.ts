import test from "node:test";
import assert from "node:assert/strict";
import { jobs } from "./jobs.ts";
import { secret, support, acts, verdicts } from "./story.ts";
import { fresh, restore, rewind } from "./progress.ts";
import {
  affected,
  apply,
  begin,
  exposure,
  forecast,
  pace,
  plate,
  post,
  routes,
  scene,
  solid,
  threats,
  vision,
  type Action,
} from "./engine.ts";
import { journal, outlook, planLabel } from "./ui.ts";

// Concrete solutions from an independent playthrough. M = move, S = skill,
// K = lavender, E = end beat. Each pair gives a crew index and a tile index.
const plans = [
  "S0-29 M1-13 M1-1 E M1-3 M1-4",
  "S0-31 M0-26 E M0-13 M0-26 E M0-33 M0-48 M1-21 M1-14 E M1-0 M1-2",
  "M0-40 S0-17 M1-58 E M0-2 K M0-5 M1-60 M1-59 S2-28 E M0-22 M0-39 E S0-7",
  "M2-54 M2-63 M0-56 S0-24 E M0-0 M2-47 M2-63 K S1-10 M1-59 E M0-2 M1-58 M1-56 S2-0 E S0-6",
  "S0-39 M0-36 M2-59 M2-61 K E M2-53 S1-40 M0-9 M0-2 M2-71 E M2-80 S2-41 M0-13 M0-6 E M0-8",
  "M0-69 M0-62 M2-76 M1-65 S2-12 M1-47 E S0-26 M0-8 M1-29 K M1-11 E M1-1 M1-9 E S2-52 M1-27 M1-36 E S1-57 M2-78 M2-80",
  "S0-79 M0-62 E M0-35 M0-8 M1-73 M1-63 K M2-68 M2-78 E M1-45 M1-36 S2-4 E M1-18 S0-4 M0-15 E M0-8",
];
function action(token: string): Action {
  if (token === "E") return { kind: "end" };
  if (token === "K") return { kind: "kit", who: 0 };
  const [who, dest] = token.slice(1).split("-").map(Number);
  return { kind: token.startsWith("M") ? "move" : "skill", who, dest };
}
function before(index: number, side = 1) {
  const save = fresh();
  save.jobs = Array.from({ length: index }, () => ({
    side,
    letter: true,
    beat: 2,
    alarm: 0,
  }));
  return save;
}

test("Each heist has a Standard route at or below par with every optional letter and basic tools", () => {
  const save = fresh();
  assert.equal(jobs.length, plans.length);
  assert.equal(acts.length, jobs.length);
  jobs.forEach((job, i) => {
    const s = scene(save);
    save.brief = false;
    save.actions = [];
    let b = begin(s);
    for (const token of plans[i].split(" ")) {
      const a = action(token);
      const next = apply(s, b, a);
      assert.ok(next, job.title + " illegal move " + token);
      save.actions.push(a);
      const resumed = restore(structuredClone(save));
      assert.deepEqual(resumed?.history.at(-1), next);
      assert.deepEqual(resumed?.history.at(-2), b);
      b = next;
    }
    assert.equal(b.won, true, job.title);
    assert.ok(b.beat <= job.par);
    assert.ok(b.letter);
    assert.ok(b.crew.includes(s.boat));
    assert.deepEqual(b.taken.toSorted(), s.targets.toSorted());
    assert.equal(apply(s, b, { kind: "end" }), undefined);
    save.jobs.push({
      alarm: b.alarm,
      beat: b.beat,
      letter: b.letter,
      side: i === jobs.length - 1 ? 0 : (i % 2) + 1,
    });
  });
  save.actions = [];
  assert.deepEqual(support(save), { teo: 3, iva: 3, letters: 7 });
  assert.ok(secret(save));
  verdicts.forEach((_, ending) => assert.ok(restore({ ...save, ending })));
  save.jobs[0].letter = save.jobs[1].letter = save.jobs[2].letter = false;
  assert.equal(secret(save), false);
  assert.equal(restore({ ...save, ending: 2 }), undefined);
  assert.ok(restore({ ...save, ending: 1 }));
});

test("Guards stay on walkable tiles without overlapping on every map", () => {
  jobs.forEach((job, k) => {
    const s = scene(before(k, 2));
    let b = begin(s);
    assert.equal(s.size ** 2, s.tile.length);
    assert.equal(
      job.rows.every((row) => row.length === s.size),
      true,
    );
    assert.ok(s.boat >= 0 && s.tile.includes("$") && s.targets.length);
    assert.ok(b.crew.every((c) => c >= 0));
    for (let i = 0; i < 24; i++) {
      const posts = b.guards.map((_, j) => post(s, b, j).at);
      assert.equal(new Set(posts).size, posts.length);
      assert.ok(
        posts.every(
          (p) => !solid(s, b, p) && s.tile[p] !== "~" && !b.crew.includes(p),
        ),
      );
      for (const c of threats(s, b))
        assert.ok(!solid(s, b, c) && !["-", "~"].includes(s.tile[c]));
      b = forecast(s, b).next;
    }
  });
});

test("move previews distinguish immediate alarms from the next patrol and preserve the board", () => {
  const s = scene(fresh()),
    b = begin(s);
  const watch = post(s, b, 0).at;
  const snare = apply(s, b, { kind: "skill", who: 1, dest: watch })!;
  assert.match(planLabel(b, snare, 1, true), /Disable watch/);
  assert.match(outlook(s, snare, true), /Safe next beat/);
  const approach = apply(s, b, action("M1-13"))!;
  const letter = apply(s, approach, action("M1-1"))!;
  assert.match(planLabel(approach, letter, 1, false), /Letter/);
  const danger = [...routes(s, b, 0, false)].find(
    ([, route]) => route.risk,
  )![0];
  const warned = apply(s, b, { kind: "move", who: 0, dest: danger })!;
  assert.match(planLabel(b, warned, 0, false), /\+1 alarm now/);
  assert.match(
    outlook(s, { ...warned, alarm: s.limit }, true),
    /Capture on this move/,
  );
  assert.match(
    outlook(s, { ...warned, won: true }, true),
    /Escape on this move/,
  );
  assert.deepEqual(b, begin(s));
});

test("Snare clears the opening cone for two beats and cooldowns tick on patrols", () => {
  const s = scene(fresh()),
    b = begin(s),
    at = post(s, b, 0).at;
  assert.ok(threats(s, b).has(b.crew[0]));
  const jam = apply(s, b, { kind: "skill", who: 1, dest: at })!;
  assert.equal(jam.energy[1], 1);
  assert.equal(b.energy[1], 2);
  assert.equal(vision(s, jam, 0).length, 0);
  const next = apply(s, jam, { kind: "end" })!;
  assert.equal(vision(s, next, 0).length, 0);
  assert.equal(routes(s, next, 1, true).size, 0);
  const back = apply(s, next, { kind: "end" })!;
  assert.ok(vision(s, back, 0).length);
  assert.ok(routes(s, apply(s, back, { kind: "end" })!, 1, true).has(at));
});

test("Teo unlocks shortcuts and Iva gains reach, but captains resist song", () => {
  const t = scene(before(4)),
    v = scene(before(4, 2));
  assert.equal(pace(t, 1), 3);
  assert.equal(pace(v, 2), 3);
  assert.equal(begin(t).door, true);
  assert.equal(begin(v).door, false);
  const a = begin(v),
    captain = v.level.guards.findIndex((g) => g.captain);
  const tile = [...routes(v, a, 2, true).keys()].find(
    (i) => affected(v, a, i).length > affected(t, begin(t), i).length,
  )!;
  assert.ok(tile >= 0);
  const song = apply(v, a, { kind: "skill", who: 2, dest: tile })!;
  assert.ok(song.guards.some((g) => g.song === 2));
  assert.equal(song.guards[captain].song, 0);
  const s = scene(before(6, 2)),
    b = begin(s);
  b.crew[1] = s.tile.indexOf("|") + s.size + 1;
  const unlocked = apply(s, b, {
    kind: "skill",
    who: 1,
    dest: s.tile.indexOf("|"),
  });
  assert.ok(unlocked?.door);
});

test("Exposure predicts the exact alarm increase, including pulse plates and occupied patrol tiles", () => {
  const s = scene(before(3)),
    b = begin(s);
  b.crew[0] = post(s, b, 2).next;
  b.crew[1] = s.tile.indexOf("!");
  const f = forecast(s, b);
  assert.ok(f.bump.includes(b.crew[0]));
  assert.notEqual(plate(s, b, b.crew[1]), plate(s, f.next, b.crew[1]));
  const next = apply(s, b, { kind: "end" })!;
  assert.equal(next.alarm, exposure(s, b).length);
  assert.equal(post(s, b, 2).at, post(s, next, 2).at);
  b.alarm = s.limit;
  assert.equal(apply(s, b, { kind: "end" }), undefined);
});

test("A tool can be spent once and remains fixed in the Casebook until the next job", () => {
  for (const kit of [0, 1, 2]) {
    const save = before(4);
    save.kit = kit;
    save.brief = false;
    const s = scene(save),
      b = begin(s);
    b.alarm = 2;
    const a: Action = { kind: "kit", who: 0 };
    const used = apply(s, b, a)!;
    assert.equal(apply(s, used, a), undefined);
    if (kit === 0) assert.equal(used.alarm, 0);
    if (kit === 1) assert.equal(used.energy[0], 4);
    if (kit === 2) assert.equal(threats(s, used).size, 0);
    save.actions.push(a);
    assert.equal(
      journal(save).match(/data-act="kit\d"[^>]*disabled/g)?.length,
      3,
    );
    if (kit !== 0) assert.ok(restore(save));
  }
});

test("Replaying from the archive keeps earlier choices and re-locks later tools", () => {
  const save = before(6);
  save.kit = 2;
  save.gentle = true;
  const earlier = rewind(save, 2)!;
  assert.equal(earlier.gentle, true);
  assert.equal(earlier.kit, 0);
  assert.equal(support(earlier).teo, 2);
  assert.equal(rewind(save, 4)?.kit, 2);
  assert.equal(rewind(save, 6), undefined);
  assert.equal(save.jobs.length, 6);
  assert.ok(restore(earlier));
});

test("Malformed checkpoints cannot manufacture a tool, forged ending or illegal move", () => {
  const base = fresh();
  const bad: unknown[] = [
    undefined,
    null,
    {},
    1,
    { ...base, who: 2 },
    { ...base, kit: 2 },
    { ...base, jobs: [null] },
    { ...base, ending: 1 },
    { ...base, actions: [{}] },
    { ...base, brief: false, actions: [{ kind: "move", who: 0, dest: 100 }] },
    { ...base, brief: false, actions: [{ kind: "kit", who: 0 }] },
    { ...base, brief: false, actions: [{ kind: "foo", who: 0 }] },
  ];
  bad.forEach((v) => assert.equal(restore(v), undefined));
  assert.deepEqual(restore(base)?.history, [begin(scene(base))]);
});

test("A Duet needs two different skills in a single beat and survives undo and reload", () => {
  const save = fresh();
  save.brief = false;
  const s = scene(save),
    opening = begin(s);
  const snare = action("S1-15"),
    veil = action("S0-22");
  const first = apply(s, opening, snare)!;
  assert.equal(first.lead, 1);
  assert.equal(first.duet, "empty");
  assert.equal(apply(s, first, { kind: "encore", who: 0 }), undefined);
  const waited = apply(s, first, { kind: "end" })!;
  assert.equal(apply(s, waited, veil)!.duet, "empty");
  const ready = apply(s, first, veil)!;
  assert.equal(ready.duet, "ready");
  assert.match(planLabel(first, ready, 0, true), /Unlock Duet/);
  for (const kind of ["encore", "smoke"] as const) {
    const a = { kind, who: 0 };
    const spent = apply(s, ready, a)!;
    assert.equal(spent.duet, "spent");
    assert.equal(apply(s, spent, a), undefined);
    save.actions = [snare, veil, a];
    const reloaded = restore(save);
    assert.deepEqual(reloaded?.history.at(-2), ready);
    assert.deepEqual(reloaded?.history.at(-1), spent);
    if (kind === "encore") {
      assert.equal(spent.energy[0], 2);
      assert.equal(spent.cooldown[0], 0);
      assert.ok(routes(s, spent, 0, true).size);
      assert.equal(apply(s, spent, action("S0-4"))!.duet, "spent");
    } else {
      assert.equal(spent.mist, true);
      assert.equal(apply(s, spent, action("E"))!.mist, false);
    }
  }
});
test("Smoke protects through the patrol while copper plates and collisions still count", () => {
  const s = scene(before(3)),
    b = begin(s);
  b.duet = "ready";
  assert.ok(threats(s, b).size);
  const mist = apply(s, b, { kind: "smoke", who: 2 })!;
  assert.equal(threats(s, mist).size, 0);
  assert.equal(forecast(s, mist).danger.size, 0);
  mist.crew[0] = post(s, mist, 2).next;
  mist.crew[1] = s.tile.indexOf("!");
  const next = apply(s, mist, action("E"))!;
  assert.equal(next.alarm, 1 + Number(plate(s, next, mist.crew[1])));
  assert.ok(threats(s, next).size);
});
