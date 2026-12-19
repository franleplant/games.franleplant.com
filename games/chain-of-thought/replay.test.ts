import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Fight, start } from "./combat.ts";
import { FightClock, interval } from "./clock.ts";

const still = { x: 0, z: 0 };
function replay(stage: number, mode: string) {
  const f = new Fight(
    {
      ...start(false, mode === "endless", 4223),
      stage,
      duel: mode === "duel",
      memory: mode === "memory",
    },
    { x: 9, z: 5.48 },
  );
  const trace = createHash("sha256");
  let red = 0,
    gold = 0;
  for (let tick = 0; tick < 3600 && f.result === "fight"; tick++) {
    gold = f.canParry ? gold + 1 : 0;
    red = f.danger ? red + 1 : 0;
    if (gold === 18) f.parry();
    if (red === 20) f.evade({ x: f.hero.x + (f.hero.x > 0 ? -4 : 4), z: f.hero.z });
    const move =
      mode === "endless"
        ? { x: tick % 900 < 450 ? 0.3 : -0.41, z: tick % 480 < 240 ? 0.84 : -0.92 }
        : still;
    if (tick % 41 === 0 && !f.dash && !f.buffered && (!f.rival || f.rival.stun) && !f.danger) {
      if (f.run.charge >= f.cost && (!f.storm || f.storm.charge > 0)) f.burst();
      else {
        f.begin();
        const n = f.storm ? (f.storm.exposed ? 1 : 2) : f.rival || f.boss?.stun ? 1 : 4;
        for (let i = 0; i < n; i++) f.auto(move);
        f.release();
      }
    }
    f.tick(interval, move);
    // Quantize below a tenth of a millimetre. Rust and JS libm may
    // differ in the last few bits of a bearing or square root.
    const xy = (p: typeof still) => [Math.round(p.x * 10000), Math.round(p.z * 10000)];
    trace.update(
      JSON.stringify([
        tick,
        xy(f.hero),
        f.result,
        f.run.life,
        f.run.score,
        f.run.charge,
        f.combo,
        f.chain,
        f.parries,
        f.damageTaken,
        f.wave,
        f.secondPhase,
        f.marks,
        f.events.map((e) => e.kind),
        f.units.map((u) => [u.id, u.hp, xy(u)]),
        f.bolts.map(xy),
      ]),
    );
    f.events.length = 0;
  }
  return trace.digest("hex");
}

const cases: [number, string, string][] = [
  [0, "duel", "cfc62f6a76f1b43c677edb4461213e4b9c0e971080f4264b55ac70e217a0f4a9"],
  [1, "duel", "83d51bdb6849474308afda62643517626c4a7925f220af2f3ed5569c7f5795a9"],
  [4, "duel", "ed0c18d6f9895cd84d93f3c1e1750d58cd595153692b2caa1990091517027d34"],
  [0, "campaign", "7e60233a0f77fe0fc710b0395ee6896d6e3e3ed57a670a7bd1a95acd780ea304"],
  [2, "campaign", "c010ee248efbb05ed87c1215a8022948e2e26adb3648cc804499b6cfb6110920"],
  [5, "endless", "84d583c0b963e77eb31bbf1292f7b85fe45924cc393201bbb666af4e5beeca69"],
  [0, "memory", "d60d7c0becbcd56da3d0512c82c4d35576e44beb4c9db077e2adab9c416f93b9"],
];
for (const [stage, mode, digest] of cases)
  test(`120 Hz replay of ${mode} stage ${stage} matches pre-migration combat`, () => {
    const hash = replay(stage, mode);

    assert.equal(hash, digest);
  });

test("display cadence leaves fixed-tick movement and timer expiry unchanged", () => {
  const run = (fps: number) => {
    const f = new Fight(start(false, false, 112), { x: 9, z: 5.48 });
    const clock = new FightClock();
    for (let i = 0; i < fps * 3; i++) {
      clock.advance(f, 1 / fps, { x: i < fps ? 1 : -1, z: i < fps * 2 ? -0.28 : 0.18 });
      const sample = { ...f.hero };
      clock.interpolate(sample, 0);
    }
    return [f.time, f.hero, f.units, f.run, f.events];
  };
  const reference = run(60);
  for (const fps of [30, 90, 120, 144]) assert.deepEqual(run(fps), reference);
});
