import assert from "node:assert/strict";
import test from "node:test";
import { Track, courses, daily, angle } from "./courses.ts";
import {
  Race,
  hulls,
  neutral,
  playback,
  snapshot,
  step,
  wave,
  type Input,
} from "./race.ts";
import { book, complete, fresh, merge, total, lock, time } from "./profile.ts";

test("stale tabs keep the fastest tape and all stars when changing settings", () => {
  const disk = fresh(),
    older = fresh();
  disk.ghost[0] = { time: 42, flags: 3, ghost: [[0, 1, 0, 0, 0, 0, 0]] };
  disk.tour[0] = { time: 61, flags: 7 };
  disk.day = "2026-06-26";
  disk.daily = { time: 115, flags: 1 };
  disk.skin = 1;
  older.ghost[0] = { time: 62, flags: 1 };
  older.tour[0] = { time: 84, flags: 9 };
  older.mute = true;
  const result = merge(older, disk, "mute");
  assert.deepEqual(result.ghost[0], disk.ghost[0]);
  assert.deepEqual(result.tour[0], { time: 61, flags: 15 });
  assert.equal(result.mute, true);
  assert.equal(result.skin, 1);
  assert.equal(result.day, disk.day);
  assert.deepEqual(result.daily, disk.daily);
});

const tracks = courses.map((_, i) => new Track(i));
function run(r: Race, policy: (race: Race) => Input = () => neutral) {
  while (!r.player.finish && r.time < 210) r.tick(policy(r));
  assert.ok(r.player.finish, "must finish");
  return r;
}
test("all racing lines close smoothly and contain every ramp and mooring", () => {
  for (const t of tracks) {
    const p = t.at(0),
      q = t.at(t.length);
    assert.deepEqual(p, q);
    assert.equal(t.delta(t.length - 4, 8), 12);
    for (let i = 0; i < t.length; i++) {
      const v = t.line[i],
        u = t.line[(i + 1) % t.length];
      assert.ok(Number.isFinite(v.k) && Math.abs(v.k) * t.width < 0.62);
      assert.ok(Math.abs(angle(v.a - u.a)) < 0.045);
      assert.ok(Math.hypot(v.x - u.x, v.z - u.z) < 1.6);
    }
    for (const r of t.jumps) assert.ok(Math.abs(r.x) + 5.2 < t.width);
    for (const h of t.hazards) assert.ok(Math.abs(h.x) + 3.9 < t.width);
  }
});
test("a rudder tap has inertia, brake cuts speed and release settles the bow", () => {
  const r = new Race(tracks[0], "ghost", 0),
    p = r.player;
  p.speed = 34;
  for (let i = 0; i < 20; i++) r.tick({ ...neutral, steer: 1 });
  assert.ok(p.side > 2 && p.yaw > 0.1);
  const x = p.x;
  for (let i = 0; i < 50; i++) r.tick({ ...neutral, brake: true });
  assert.ok(p.speed < 26 && p.x > x && p.yaw < 0.09);
});
test("ramp launch, wait through apex, fire and link a perfect landing", () => {
  const t = tracks[0],
    r = new Race(t, "ghost", 0),
    p = r.player;
  p.s = t.jumps[0].s - 11;
  p.speed = 32;
  let max = 0,
    used = false,
    land = false;
  for (let i = 0; i < 180; i++) {
    const fire: boolean = p.air > 0 && p.vy < 0 && !used;
    used ||= fire;
    r.tick({ ...neutral, turbo: fire });
    max = Math.max(max, p.y);
    if (r.events.includes("land")) {
      land = true;
      assert.ok(r.events.includes("perfect"));
      assert.ok(p.turbo > hulls[0].burst);
      break;
    }
  }
  assert.ok(used && land && max > 3);
  assert.equal(p.air, 0);
  assert.equal(p.ramps, 1);
  assert.equal(p.links, 1);
  assert.equal(p.perfects, 1);
  assert.ok(p.charge > 1.2 && p.charge <= 2);
});
test("only the actual rival trail produces a wake jump, while its center drafts", () => {
  function enter(x: number) {
    const r = new Race(tracks[0], "tour", 0);
    const [p, b] = r.boats;
    r.boats.length = 2;
    p.speed = 31;
    p.x = x;
    b.x = 0;
    b.s = p.s + 15;
    b.trail = [{ s: p.s - 1, x: 0 }];
    r.tick(neutral);
    return p;
  }
  assert.equal(enter(0).draft, true);
  assert.equal(enter(0).jump, null);
  assert.equal(enter(4.7).jump, "wake");
  assert.equal(enter(9).jump, null);
});
test("mooring and boundary impacts cancel turbo, with a grace period", () => {
  const r = new Race(tracks[1], "ghost", 1),
    p = r.player,
    h = r.track.hazards[0];
  p.s = h.s - 3;
  p.x = h.x;
  p.speed = 35;
  r.tick({ ...neutral, turbo: true });
  assert.equal(p.hits, 1);
  assert.equal(p.turbo, 0);
  assert.ok(p.speed < 26);
  p.x = r.track.width + 1;
  r.tick(neutral);
  assert.equal(p.hits, 1);
  assert.ok(p.side < 0);
});
test("contact resolves by impulse and airborne boats can clear a rival", () => {
  const r = new Race(tracks[0], "tour", 0),
    [p, b] = r.boats;
  b.s = p.s - 0.4;
  b.x = p.x + 1.85;
  p.speed = 32;
  b.speed = 18;
  p.y = 4;
  r.contact(p, b);
  assert.equal(p.bumps, 0);
  p.y = b.y;
  r.contact(p, b);
  assert.equal(p.bumps, 1);
  assert.ok(p.side < 0 && b.side > 0);
  assert.equal(p.speed + b.speed, 50);
});
test("holding a fixed rudder and turbo cannot unlock Sunspire", () => {
  for (const drift of [-4, -2, 0, 2, 4]) {
    const p = fresh();
    for (const [index, t] of tracks.slice(0, 6).entries()) {
      const r = run(new Race(t, "tour", 0), () => ({
        steer: drift / 106,
        brake: false,
        turbo: true,
      }));
      complete(p, r, index, "");
    }
    assert.ok(lock(p, 6));
  }
});
test("pilot can win all nine events without catch-up rules, and resting loses the opener", () => {
  const p = fresh();
  assert.ok(lock(p, 1));
  for (const [index, track] of tracks.entries()) {
    const r = run(new Race(track, "tour", 0), (r) => r.pilot(r.player));
    assert.equal(lock(p, index), "");
    assert.equal(r.rank, 1, track.config.name);
    assert.equal(r.player.lap, track.config.laps);
    assert.ok(
      Math.abs(r.player.splits.reduce((a, b) => a + b) - r.time) < 0.001,
    );
    assert.ok(r.player.boosts >= 4);
    assert.ok(r.player.s >= r.distance);
    assert.equal(r.time, r.frame * step);
    for (const b of r.boats) {
      assert.ok(b.s > 0 && Number.isFinite(b.speed));
      assert.ok(b.charge >= 0 && b.charge <= 2);
      assert.ok(Math.abs(b.x) <= track.width + 0.8);
    }
    complete(p, r, index, "");
  }
  assert.ok(total(p) >= 27);
  const idle = run(new Race(tracks[0], "tour", 0));
  assert.ok(idle.rank > 3);
});
test("replays preserve both best times and previously earned challenge stars", () => {
  const p = fresh(),
    r = run(new Race(tracks[0], "tour", 0), (r) => r.pilot(r.player));
  const first = complete(p, r, 0, "");
  assert.equal(first.delta, 4);
  const slow = run(new Race(tracks[0], "tour", 0));
  const second = complete(p, slow, 0, "");
  assert.equal(second.delta, 0);
  assert.equal(second.best, false);
  assert.equal(total(p), 4);
  assert.equal(p.tour[0].time, r.time);
  assert.equal(p.index, 1);
  assert.equal(time(62.495), "1:02.50");
});
test("finishes matching displayed medal targets earn the medal on every course", () => {
  for (const track of tracks) {
    for (const mode of ["ghost", "daily"] as const) {
      const r = new Race(track, mode, 0);
      for (const [target, medals] of [
        [r.gold, 3],
        [r.silver, 2],
      ]) {
        r.time = r.player.finish = Math.round(target * 100) * step;
        assert.equal(r.medals, medals);
        r.time += step;
        assert.equal(r.medals, medals - 1);
      }
    }
  }
});
test("ghost samples at 10 Hz interpolate and run independently of the race", () => {
  const r = new Race(tracks[0], "ghost", 2);
  for (let i = 0; i < 10; i++) r.tick(neutral);
  assert.deepEqual(r.record[1], snapshot(r.player));
  const s = playback(r.record, 0.05)!;
  assert.equal(s[0], (r.record[0][0] + r.record[1][0]) / 2);
  run(r);
  const t = run(new Race(tracks[0], "ghost", 2));
  assert.deepEqual(t.record, r.record);
  const p = fresh();
  complete(p, r, 0, "");
  assert.equal(p.ghost[0].ghost, r.record);
  assert.equal(total(p), 0);
});
test("daily tide uses UTC seed, mirrored geometry, new rival-free record and daily reset", () => {
  const day = "2026-12-17",
    day2 = "2026-12-18",
    info = daily(day);
  assert.notEqual(info.index, daily(day2).index);
  const t = new Track(info.index, day);
  assert.deepEqual(t.jumps, new Track(info.index, day).jumps);
  assert.equal(t.length, tracks[info.index].length);
  assert.equal(t.at(43).x, -tracks[info.index].at(43).x);
  const p = fresh(),
    r = run(new Race(t, "daily", info.boat));
  assert.equal(r.laps, 2);
  assert.equal(r.boats.length, 1);
  complete(p, r, info.index, day);
  complete(p, r, info.index, day);
  assert.equal(p.days, 1);
  assert.equal(book(p, "daily", info.index, day2).time, 0);
  assert.ok(Number.isFinite(wave(40, -12, r.time, t.config.sea)));
});
test("replays can be scrubbed and rewound without moving the finish order", async () => {
  const { Replay } = await import("./replay.ts");
  const r = run(new Race(tracks[0], "tour", 0), (r) => r.pilot(r.player));
  const end = r.boats.map(snapshot),
    film = new Replay(r);
  film.seek(9.5);
  const first = film.film.boats.map(snapshot);
  assert.deepEqual(
    first,
    r.tapes.map((t) => t[95]),
  );
  film.seek(999);
  assert.equal(film.time, r.time);
  assert.deepEqual(film.film.boats.map(snapshot), end);
  film.seek(9.5);
  assert.deepEqual(film.film.boats.map(snapshot), first);
  assert.deepEqual(r.boats.map(snapshot), end);
  assert.ok(film.film.player.trail.length > 3);
});
test("all 36 stars can be collected by choosing when to fire and when to draft", () => {
  const p = fresh();
  for (const [index, track] of tracks.entries()) {
    for (let strategy = 0; strategy < 4; strategy++) {
      const r = run(new Race(track, "tour", 0), (r) => {
        const input = r.pilot(r.player);
        if (strategy === 0) return input;
        if (strategy === 1)
          return { steer: Math.round(input.steer), turbo: true, brake: false };
        if (strategy === 2) return neutral;
        return { ...input, turbo: r.player.air > 0 && r.player.vy < 0 };
      });
      complete(p, r, index, "");
      if (p.tour[index].flags === 15) break;
    }
    assert.equal(p.tour[index].flags, 15, track.config.name);
  }
  assert.equal(total(p), 36);
});
test("invalid saves and non-finite ghost coordinates are rejected", async () => {
  const { valid } = await import("./profile.ts");
  const p = fresh();
  assert.ok(valid(p));
  assert.ok(!valid({ ...p, index: -1 }));
  p.daily.ghost = [[1, 2, 3, 4, 5, 6, Infinity]];
  assert.ok(!valid(p));
});
