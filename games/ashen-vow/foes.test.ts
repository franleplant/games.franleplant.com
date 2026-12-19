import test from "node:test";
import assert from "node:assert/strict";
import { enemyPose, recoverPose, visibleBoss, impactAge } from "./foes.ts";
import { defeatStance, monsterStance } from "./rig-motion.ts";
import { fireWaveEdge, type Mark } from "./combat-fx.ts";
import { imminentSwing } from "./hero-motion.ts";
import { fx, move, type Enemy } from "./sim.ts";

const lord: Enemy = {
  id: 1,
  kind: 6,
  hp: 20,
  maxHp: 20,
  x: 260,
  move: move.rush,
  windup: 43,
  tell: 0,
  flash: 0,
  shot: -1,
  open: 17,
  retreat: 0,
  leap: 0,
  leader: 0,
  slot: 0,
  chain: 0,
  soaked: 0,
  stun: 0,
};
const options = {
  e: lord,
  stage: 3,
  time: 5,
  ratio: 0.00514,
  fraction: 0,
  incoming: 0,
  recoil: 0,
  reduced: false,
};
test("Projectile impacts never pull a follow-up melee windup into contact", () => {
  for (const [attack, next] of [
    [move.mirror, move.rush],
    [move.roots, move.slam],
    [move.eclipse, move.blink],
  ]) {
    const e = { ...lord, x: 490, move: next, open: 0, tell: 30 };
    const mark: Mark = {
      id: e.id,
      kind: fx.hit,
      target: e.kind,
      damage: 14,
      x: e.x,
      y: 0,
      attack,
      tick: 5,
      start: 5,
      scroll: 0,
      order: 0,
    };
    const incoming = impactAge(e, [mark], 5);
    assert.equal(incoming, 1);
    const p = enemyPose({ ...options, e, incoming, skeletal: true });
    assert.ok(p.x > 2.45);
    assert.equal(impactAge(e, [{ ...mark, attack: next }], 5), 0);
  }
});
test("Flying and grounded rigs do not begin defeat before a delayed strike", () => {
  for (const kind of [1, 3, 6, 9])
    for (const cause of [fx.dash, fx.star, fx.tide, fx.riposte]) {
      const e = { ...lord, kind, open: 0 };
      const p = enemyPose({ ...options, e, skeletal: true, incoming: 1 });
      const mark: Mark = {
        id: e.id,
        kind: cause,
        target: -kind,
        damage: 42,
        x: e.x,
        y: p.y,
        tick: 5,
        start: 5.2,
        scroll: 0,
        order: 0,
        pose: p,
        held: e,
      };
      const base = monsterStance({
        ...options,
        e,
        p,
        incoming: 1,
        bossId: 0,
        locked: false,
        wound: 1,
      });
      assert.equal(defeatStance(mark, base, 5.199), undefined);
      const hit = defeatStance(mark, base, 5.2)!;
      assert.equal(hit.flash, 1);
      assert.equal(hit.y, p.y);
      assert.equal(hit.dissolve, 0);
    }
});
test("At the gate, archers and moths leave a clear lane for the keeper", () => {
  const sample = (kind: number, x: number) =>
    enemyPose({
      ...options,
      escort: true,
      skeletal: true,
      bossId: 6,
      incoming: 1,
      e: { ...lord, kind, x, move: 0, open: 0 },
    });
  const boss = sample(6, 478),
    archer = sample(7, 508),
    moth = sample(9, 440);
  assert.ok(boss.x - archer.x > 0.75);
  assert.ok(boss.y - boss.size > moth.y);
  assert.ok(archer.depth! < -0.2 && moth.depth! < -0.2);
});
test("The Lord's blade reaches chest height on the damage tick on phones and desktop", () => {
  for (const ratio of [0.00514, 0.00895, 0.012]) {
    const p = enemyPose({ ...options, ratio });
    // Thrust cel is 285 x 170 at half resolution, tip 84 above the feet.
    const tip = p.x - (p.anchor * p.size * 285) / 170;
    assert.equal(p.frame, 6);
    assert.ok(Math.abs(tip) < 0.09);
    assert.ok(Math.abs(p.y - (p.size * 84) / 170 + 0.53) < 0.05);
    const recovered = enemyPose({ ...options, ratio, incoming: 0.28 });
    assert.ok(recovered.x > p.x);
    assert.notEqual(recovered.frame, p.frame);
  }
});
test("A feint stops short, then the true strike uses the same contact pose as Rush", () => {
  const e = { ...lord, open: 0, move: move.feint, x: 306, tell: 25 };
  const feint = enemyPose({ ...options, e, incoming: 1 });
  const strike = enemyPose({
    ...options,
    e: { ...e, x: 260, tell: 1 },
    fraction: 0.999,
    incoming: 1,
  });
  assert.ok(feint.x > 1.5);
  assert.notEqual(feint.frame, strike.frame);
  assert.equal(strike.frame, 6);
  assert.ok(Math.abs(strike.x - enemyPose(options).x) < 0.01);
});
test("A chained fire wave keeps clear of the hero until the final approach", () => {
  const e = {
    ...lord,
    move: move.wave,
    tell: 12,
    windup: 32,
    open: 0,
    shot: 148,
  };
  const p = enemyPose({ ...options, e, incoming: 1 });
  assert.ok(fireWaveEdge(p.x, 12 / 21) > 1.15);
  assert.ok(fireWaveEdge(p.x, 2 / 21) > 0.36);
  assert.ok(fireWaveEdge(p.x, 0) < 0.1);
});

test("Flying keepers retain valid poses through a chained wave, even on a fatal hit", () => {
  for (const bossId of [1, 3, 6, 8])
    for (const skeletal of [true, false])
      for (let half = 0; half <= 18; half++) {
        const e = {
          ...lord,
          open: 0,
          move: move.wave,
          windup: 31,
          tell: 31 - Math.floor(half / 2),
        };
        const p = enemyPose({
          ...options,
          e,
          bossId,
          skeletal,
          fraction: (half % 2) / 2,
        });
        assert.equal(p.sprite, 4);
        assert.ok(p.frame >= 0 && p.frame <= 5);
        assert.ok(Number.isFinite(p.anchor) && p.size > 0);
      }
});

test("Chained waves start at the preceding thrust and backstep before release", () => {
  for (const ratio of [0.00514, 0.00895, 0.012]) {
    const impact = enemyPose({ ...options, ratio });
    const e = { ...lord, open: 0, move: move.wave, windup: 30, tell: 30 };
    const start = enemyPose({ ...options, e, ratio });
    assert.equal(start.x, impact.x);
    assert.equal(start.frame, impact.frame);
    let last = start,
      recoiled = false;
    for (let i = 1; i <= 20; i++) {
      const step = enemyPose({
        ...options,
        ratio,
        e: { ...e, tell: 30 - Math.floor(i / 2) },
        fraction: (i % 2) * 0.5,
        incoming: i / 60,
      });
      if (step.frame === 8) recoiled = true;
      assert.ok(step.x >= last.x);
      assert.ok(step.x - last.x < 0.22);
      last = step;
    }
    assert.ok(recoiled);
    assert.ok(last.x >= 2.86);
  }
});

test("A pending counter holds HP and seals, while live attack warnings remain valid", () => {
  const held = { ...lord, hp: 165, maxHp: 435, x: 478, move: move.rain };
  const after = { ...held, hp: 145, open: 0, retreat: 7, x: 580 };
  const hit: Mark = {
    id: held.id,
    target: 6,
    kind: fx.riposte,
    damage: 20,
    x: 478,
    y: -0.5,
    scroll: 0,
    tick: 3.8,
    start: 4,
    order: 0,
    held,
  };
  const marks = [hit, { ...hit, kind: fx.break, damage: 0 }];
  const pending = visibleBoss(after, marks, 3.99);
  assert.equal(pending.boss?.hp, 165);
  assert.equal(pending.boss?.retreat, 0);
  assert.equal(pending.broken, false);
  assert.equal(
    visibleBoss({ ...after, retreat: 0, tell: 22 }, marks, 3.98).boss?.tell,
    22,
  );
  assert.equal(visibleBoss(after, marks, 4).boss?.hp, 145);
  assert.equal(visibleBoss(after, marks, 4).broken, true);
  assert.equal(visibleBoss(after, marks, 5).broken, false);
  assert.ok(visibleBoss(undefined, [{ ...hit, target: -6 }], 3.99).boss);
  assert.equal(
    visibleBoss(undefined, [{ ...hit, target: -6 }], 4).boss,
    undefined,
  );
  const start = enemyPose({ ...options, stage: 2, e: held });
  const end = enemyPose({ ...options, stage: 2, e: after });
  assert.equal(recoverPose(end, start, 0), start);
  const recoil = recoverPose(end, start, 0.15);
  assert.ok(start.x < recoil.x && recoil.x < end.x);
  assert.equal(recoverPose(end, start, 0.28), end);
});

test("Wall followers stay planted while the hero guards until sword range", () => {
  const captain = {
    ...lord,
    kind: 4,
    leader: 1,
    move: move.wall,
    windup: 39,
    tell: 38,
    open: 0,
    x: 270,
  };
  const game = { enemies: [captain], swing: 0, dash: 0 };
  assert.equal(imminentSwing(game, [captain]), false);
  const front = new Set<number>();
  for (let tell = captain.windup; tell >= 14; tell--) {
    const [near, far] = [1, 3].map((slot) =>
      enemyPose({
        ...options,
        e: { ...captain, kind: 1, slot, x: slot === 1 ? 425 : 604, tell },
        time: tell / 30,
        incoming: 1,
      }),
    );
    assert.equal(Math.abs(near.y) + Math.abs(far.y), 0);
    assert.notEqual(near.frame, far.frame);
    front.add(near.frame);
  }
  assert.ok(front.size > 1);
  assert.equal(
    imminentSwing({ ...game, enemies: [{ ...captain, x: 224, tell: 6 }] }, [
      { ...captain, x: 230 },
    ]),
    true,
  );
});

test("All keeper and horde variants have valid painted stand-ins and continuous rig scale", () => {
  for (const bossId of Array.from({ length: 9 }, (_, i) => i)) {
    for (const kind of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      const e = { ...lord, kind, tell: 4, open: 0, move: move.orb };
      const opts = { ...options, bossId, e, incoming: 1 };
      const cel = enemyPose(opts);
      assert.ok(cel.sprite >= 0 && cel.sprite < 6);
      assert.ok(cel.frame >= 0 && cel.frame < [6, 6, 3, 12, 6, 9][cel.sprite]);
      const moving = enemyPose({ ...opts, skeletal: true });
      const braced = enemyPose({
        ...opts,
        e: { ...e, tell: 30 },
        skeletal: true,
      });
      assert.ok(moving.size > 0);
      assert.equal(moving.size, braced.size);
    }
  }
});
