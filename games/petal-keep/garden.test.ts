import { strict as assert } from "node:assert";
import test from "node:test";
import {
  Garden,
  Trail,
  dist,
  stages,
  upgrade,
  nextPrice,
  refund,
  validPlan,
  sunThief,
  type Kind,
  type Shot,
} from "./garden.ts";

test("a mid-wave save keeps spawn timing, plant cooldowns, enemies and gusts", () => {
  const g = new Garden();
  assert.ok(g.buy(3, { kind: 0, tier: 0 }));
  assert.ok(g.start());
  for (let i = 0; i < 260; i++) g.step(1 / 60);
  assert.ok(g.enemies.length > 0);
  g.gust();
  const data = JSON.parse(JSON.stringify(g.snapshot()));
  const reloaded = Garden.resume(data);
  assert.ok(reloaded);
  for (let i = 0; i < 1900; i++) {
    g.step(1 / 60);
    reloaded.step(1 / 60);
  }
  assert.deepEqual(reloaded.snapshot(), g.snapshot());
  assert.equal(Garden.resume({ ...data, queue: "!" }), undefined);
});

function wave(game: Garden, gustAt = Infinity) {
  assert.ok(game.start());
  let steps = 0;
  while (game.phase === "battle") {
    game.step(1 / 60);
    assert.ok(steps++ < 60 * 120, "Wave should finish");
    if (game.ready && game.enemies.some((b) => b.distance / game.trail.length > gustAt))
      game.gust();
  }
}
test("Petal Keep trails stay continuous, clear of planting plots and reachable by flowers", () => {
  for (const map of stages) {
    const trail = new Trail(map.waypoints);
    assert.deepEqual(trail.point(0), map.waypoints[0]);
    assert.ok(dist(trail.point(trail.length), map.waypoints.at(-1)!) < 1e-9);
    const points = Array.from({ length: 1000 }, (_, i) => trail.point((i * trail.length) / 1000));
    assert.ok(points.every((p, i) => !i || dist(p, points[i - 1]) < 0.04));
    for (const plot of map.plots) {
      const nearest = Math.min(...points.map((p) => dist(p, plot)));
      assert.ok(nearest > 1.24 && nearest < 2.85);
    }
  }
});
test("Petal Keep validates saves and deep-copies state at the checkpoint", () => {
  const game = new Garden(1);
  game.buy(2, { kind: 0, tier: 0 });
  const state = game.state;
  assert.ok(validPlan(JSON.parse(JSON.stringify(state))));
  for (const bad of [
    null,
    "",
    {},
    { ...state, stage: -1 },
    { ...state, wave: 0 },
    { ...state, cash: NaN },
    { ...state, health: 0 },
    { ...state, beds: [] },
    { ...state, beds: state.beds.map(() => ({ kind: 0, tier: 5 })) },
  ])
    assert.ok(!validPlan(bad));
  const resumed = new Garden(1, state);
  wave(resumed);
  assert.equal(state.wave, 1);
  assert.equal(state.cash, 80);
  assert.equal(resumed.state.wave, 2);
});
test("Petal Keep rejects overspending, invalid upgrades and empty waves", () => {
  const g = new Garden();
  assert.equal(g.start(), false);
  assert.equal(g.buy(0, { kind: 1, tier: 2 }), false);
  assert.ok(g.buy(3, { kind: 0, tier: 0 }));
  assert.equal(g.buy(3, { kind: 2, tier: 1 }), false);
  assert.equal(g.buy(3, { kind: 0, tier: 2 }), false);
  assert.ok(g.buy(3, { kind: 0, tier: 1 }));
  assert.equal(g.state.cash, 10);
  assert.equal(g.buy(0, { kind: 0, tier: 0 }), false);
  assert.ok(g.sell(3));
  assert.equal(g.state.cash, 106);
  assert.equal(g.sell(3), false);
});
test("Selling the last flower cannot strand a garden without enough coins to play", () => {
  const game = new Garden();
  game.state.cash = 50;
  game.buy(0, { kind: 0, tier: 0 });
  assert.equal(game.sell(0), false);
  assert.ok(game.start());
});
test("Petal Keep pollination requires mixed neighbors and applies to each", () => {
  const g = new Garden();
  g.state.cash = 500;
  g.buy(3, { kind: 1, tier: 0 });
  g.buy(2, { kind: 1, tier: 0 });
  g.buy(6, { kind: 2, tier: 0 });
  assert.ok(!g.linked(3) && !g.linked(6));
  g.sell(2);
  g.buy(2, { kind: 0, tier: 0 });
  assert.ok(g.linked(3) && g.linked(2) && !g.linked(6));
});
test("Petal Keep gust pushes active enemies only once per wave", () => {
  const g = new Garden();
  g.buy(6, { kind: 0, tier: 0 });
  assert.ok(!g.gust());
  g.start();
  assert.ok(!g.gust());
  for (let i = 0; i < 90; i++) g.step(1 / 60);
  const b = g.enemies[0],
    from = b.distance;
  assert.ok(g.gust());
  g.step(1 / 60);
  assert.ok(b.distance < from);
  assert.ok(!g.gust());
  while (g.phase === "battle") g.step(1 / 60);
  assert.ok(g.ready);
});
test("all mixed opening pairs fit the budget and protect Clover Cove without Gust", () => {
  for (let i = 0; i < stages[0].plots.length; i++) {
    for (let j = 0; j < stages[0].plots.length; j++) {
      if (i === j) continue;
      for (const [a, b] of [
        [0, 1],
        [0, 2],
        [1, 2],
      ] as const) {
        const g = new Garden();
        assert.ok(g.buy(i, { kind: a, tier: 0 }));
        assert.ok(g.buy(j, { kind: b, tier: 0 }));
        wave(g);
        assert.equal(g.state.health, 10);
        if (g.linked(i)) {
          wave(g);
          wave(g);
          assert.ok(g.state.health >= 5);
        }
      }
    }
  }
});

function practice(kind: Kind, tier: Kind, count = 1) {
  const game = new Garden();
  game.state.beds[0] = { kind, tier };
  const shots: Shot[] = [];
  game.emit = (e) => {
    if (e.type === "shot") shots.push(e);
  };
  game.start();
  game.cooldown[0] = 10;
  game.step(1 / 60);
  const bug = game.enemies[0];
  Object.assign(bug, { distance: 1.5, speed: 0, hp: 1000, max: 1000 });
  for (let i = 1; i < count; i++)
    game.enemies.push({ ...bug, id: 100 + i, distance: 1.5 + 0.4 * i });
  const fire = () => {
    game.cooldown[0] = 0;
    game.step(1 / 60);
    return shots.at(-1)!;
  };
  return { game, bug, fire };
}

test("Sunbud charges, Twin sun splits or stacks, and the lance pierces aligned bugs", () => {
  const sun = practice(0, 0);
  assert.deepEqual(
    [sun.fire().damage, sun.fire().damage, sun.fire().damage, sun.fire().damage],
    [10, 10, 20, 10],
  );
  const twin = practice(0, 1, 2);
  assert.equal(twin.fire().hits, 2);
  assert.deepEqual(
    twin.game.enemies.map((e) => e.hp),
    [989, 989],
  );
  assert.equal(practice(0, 1).fire().damage, 22);
  const lance = practice(0, 2, 2);
  assert.equal(lance.fire().damage, 66);
  lance.bug.distance = 0;
  assert.equal(lance.fire().hits, 1);
});

test("ice shatters once without removing the slow and Deep freeze locks on every third cast", () => {
  const { game, bug, fire } = practice(1, 1);
  fire();
  fire();
  assert.equal(bug.frozen, 0);
  fire();
  assert.ok(bug.frozen > 0);
  game.state.beds[0] = { kind: 2, tier: 0 };
  const impact = fire();
  assert.equal(impact.shatters.length, 1);
  assert.equal(impact.damage, 38);
  assert.ok(bug.cold > 0);
  assert.equal(fire().damage, 28);
});

test("Wildfire burns twice, awards one bounty and Meteor hits hardest at the center", () => {
  const { game, bug, fire } = practice(2, 1);
  bug.hp = 46;
  fire();
  game.cooldown[0] = 5;
  for (let i = 0; i < 32; i++) game.step(1 / 60);
  assert.equal(bug.hp, 5);
  for (let i = 0; i < 35; i++) game.step(1 / 60);
  assert.ok(!game.enemies.includes(bug));
  assert.equal(game.state.cash, 135);
  const meteor = practice(2, 2, 2);
  meteor.fire();
  assert.deepEqual(
    meteor.game.enemies.map((e) => e.hp),
    [924, 886],
  );
});
test("Petal Keep defeat freezes play and permits a fresh attempt", () => {
  const g = new Garden();
  g.state.health = 1;
  g.buy(1, { kind: 0, tier: 0 });
  const retry = structuredClone(g.state);
  wave(g);
  assert.equal(g.phase, "lost");
  assert.equal(g.state.health, 0);
  assert.ok(!g.sell(1) && !g.start());
  const copy = new Garden(0, retry);
  copy.buy(3, { kind: 2, tier: 0 });
  wave(copy);
  assert.equal(copy.state.wave, 2);
});
test("The original three gardens retain their opening strategies and enter endless", () => {
  for (const [stage, map] of stages.slice(0, 3).entries()) {
    const game = new Garden(stage);
    // [plot, choice] pairs. Choices 0-2 plant and 3-4 specialize.
    const plan =
      stage < 2
        ? [
            [3, 2, 2, 0],
            [5, 1],
            [3, 4],
            [5, 4],
            [2, 3, 6, 2],
            [6, 4, 4, 0],
            [1, 0, 4, 3],
          ]
        : [
            [2, 1, 1, 0],
            [3, 0],
            [3, 4],
            [5, 2, 4, 1],
            [1, 3, 4, 3],
            [6, 1, 7, 2],
            [8, 2, 8, 3],
            [7, 3, 5, 4, 0, 0],
          ];
    let queue: number[] = [];
    for (let i = 0; i < map.waves; i++) {
      queue = queue.concat(plan[i]);
      while (queue.length) {
        const [plot, n] = queue;
        const kind = n < 3 ? (n as Kind) : game.state.beds[plot]!.kind;
        const tier = n < 3 ? 0 : ((n - 2) as Kind);
        if (!game.buy(plot, { kind, tier })) break;
        queue.splice(0, 2);
      }
      wave(game, stage === 2 ? 0.65 : 0.68);
    }
    assert.equal(game.phase, "won", map.name);
    assert.equal(game.stars, 3, map.name);
    game.continue();
    assert.equal(game.state.wave, map.waves + 1);
    assert.ok(game.endless);
    assert.equal(game.draft.length, 3);
    assert.ok(game.choose(game.draft[0]));
    wave(game);
    assert.ok(["lost", "plan"].includes(game.phase));
  }
});

// Slash-separated waves. Each pair is a plot index and a purchase
// (0-2 plant, 3-4 specialize, 5 crown). No free towers or extra income.
const dayRoutes = [
  "3150/11/33/5462/1320/6440/24/027044",
  "2011/42/24/1330/4401/3462/0380/7164",
  "5061/32/54/63/1234/7014/4074/0180/4404",
  "4052/31/44/5400/3320/04/7224/6111/746482",
  "1031/52/14/3360/5421/64/422390/8144/9402/8304",
  "1200/61/14/0450/6342/5431/4480/2233/8491/2493",
  "6051/64/53/3234/40/441113/657074/55/3545/000420",
  "5041/54/43/2224/1014/3133/556064/4580/8415/2535",
  "2071/24/73/6264/4044/1113/254502/0475/5054/6505/558084",
];
const moonRoutes = [
  "50613254632034/0124/720310/4174/14",
  "32206134245063/7254/0173/1042/0314",
  "4130114334221370/2400/7482/5004/836154",
  "3150213354122300/1460/04/428064/437184",
  "40312244331024/0114/620380/5164/8472",
  "5160315364123340/1370/44/028074/0321",
  "02403104442033/5224/7154/106273/1481",
  "20511224543013/4134/0243/608103/649283",
  "11004113046244/3064/5034/228054/2391",
  "60516453323440/4411/13/657074/55",
  "50415443222410/1431/33/5560/6445",
  "60116413707420/24525441/4365/75150004/2545",
];
function clear(stage: number, night: boolean, route: string) {
  const g = new Garden(stage, undefined, night);
  const rounds = route.split("/");
  assert.equal(rounds.length, g.goal);
  for (const orders of rounds) {
    for (let j = 0; j < orders.length; j += 2) {
      const pos = Number(orders[j]),
        item = Number(orders[j + 1]);
      const old = g.state.beds[pos];
      assert.ok(
        g.buy(
          pos,
          item < 3
            ? { kind: item as Kind, tier: 0 }
            : item === 5
              ? { ...old!, crown: true }
              : { kind: old!.kind, tier: item === 3 ? 1 : 2 },
        ),
        g.map.name + " wave " + g.state.wave,
      );
    }
    assert.ok(validPlan(g.state));
    wave(g, 0.72);
  }
  assert.equal(g.phase, "won", g.map.name);
  assert.equal(g.stars, 3, g.map.name);
  return g;
}
test("every later garden and Moonrise trial has a perfect clear from the opening budget", () => {
  assert.equal(dayRoutes.length + 3, stages.length);
  assert.equal(moonRoutes.length, stages.length);
  dayRoutes.forEach((route, i) => clear(i + 3, false, route));
  moonRoutes.forEach((route, i) => {
    const g = clear(i, true, route);
    g.continue();
    assert.equal(g.phase, "won");
  });
});
test("Gold hunt adds one Sun thief to the second pack and survives a mid-wave reload", () => {
  const g = new Garden();
  assert.ok(g.buy(0, { kind: 0, tier: 0 }));
  assert.ok(!g.start(true));
  g.state.wave = g.goal + 1;
  assert.ok(!g.start(true));
  assert.ok(g.choose(0));
  const normal = new Garden(0, g.state);
  assert.ok(normal.start());
  assert.ok(g.start(true));
  assert.equal(g.total, normal.total + 1);
  const resumed = Garden.resume(JSON.parse(JSON.stringify(g.snapshot())))!;
  assert.equal(resumed.snapshot().queue, normal.lineup.replace(" ", " 7"));
  for (let i = 0; i < 300 && !resumed.enemies.some((b) => b.kind === sunThief); i++)
    resumed.step(1 / 60);
  const thief = resumed.enemies.find((b) => b.kind === sunThief)!;
  assert.ok(thief);
  thief.hp = thief.max / 2;
  const start = thief.distance;
  resumed.step(1 / 60);
  assert.ok(Math.abs(thief.distance - start - (2 * thief.speed) / 60) < 1e-8);
  thief.distance = resumed.trail.length - 0.001;
  resumed.step(1 / 60);
  assert.equal(resumed.state.health, 7);
});

test("a slain Sun thief pays the bounty once", () => {
  const { game, bug, fire } = practice(0, 0);
  Object.assign(bug, { kind: sunThief, hp: 1 });
  const cash = game.state.cash;
  fire();
  game.step(1 / 60);
  assert.equal(game.state.cash, cash + 120);
  assert.ok(!game.enemies.includes(bug));
});

test("Lantern light rewards links, Riptide hits all bugs, and Midnight sun sends a thief every wave", () => {
  const lantern = new Garden(9, undefined, true);
  const plant = { kind: 0, tier: 0 } as const;
  lantern.buy(0, plant);
  const alone = lantern.range(plant, 0);
  lantern.buy(1, { kind: 1, tier: 0 });
  assert.ok(Math.abs(lantern.range(plant, 0) - alone - 1.7) < 1e-8);
  const reef = new Garden(10, undefined, true);
  reef.buy(7, plant);
  reef.start();
  for (let i = 0; i < 90; i++) reef.step(1 / 60);
  assert.ok(reef.enemies.length >= 2);
  reef.enemies[0].hp = 1;
  const count = reef.enemies.length;
  assert.ok(reef.gust());
  assert.equal(reef.enemies.length, count - 1);
  for (const b of reef.enemies) {
    assert.equal(b.push, 0);
    assert.ok(Math.abs(b.hp / b.max - 0.7) < 1e-8);
  }
  const aurora = new Garden(11, undefined, true);
  for (let wave = 1; wave <= aurora.goal; wave++) {
    aurora.state.wave = wave;
    assert.equal(aurora.lineup.split("7").length, 2);
  }
});
test("endless drafts persist exactly once, rotate waves and stack across milestones", () => {
  const g = clear(4, false, dayRoutes[1]);
  g.continue();
  const initial = g.lineup;
  assert.ok(!g.start());
  assert.ok(!g.choose(-1));
  assert.ok(g.choose(0));
  assert.ok(!g.choose(0));
  assert.equal(g.bonus(0), 1);
  const copy = Garden.resume(JSON.parse(JSON.stringify(g.snapshot())))!;
  assert.deepEqual(copy.draft, []);
  for (let i = 0; i < 3; i++) {
    wave(copy, 0.72);
    assert.equal(copy.phase, "plan");
    assert.notEqual(copy.lineup, initial);
  }
  assert.equal(copy.draft.length, 3);
  assert.ok(copy.choose(copy.draft[1]));
  assert.equal(copy.state.gifts?.length, 2);
  assert.ok(!copy.choose(0));
});
test("a Crown needs a specialization, adds half power, and can be sold only once", () => {
  const g = new Garden(0, undefined, true);
  const crowned = { kind: 0, tier: 1, crown: true } as const;
  assert.ok(!g.buy(1, crowned));
  assert.ok(g.buy(1, { kind: 0, tier: 0 }));
  assert.ok(!g.buy(1, crowned));
  assert.ok(g.buy(1, { kind: 0, tier: 1 }));
  assert.ok(g.buy(1, crowned));
  assert.ok(!g.buy(1, crowned));
  assert.equal(g.state.cash, 275);
  assert.ok(g.sell(1));
  assert.equal(g.state.cash, 471);
  assert.ok(!g.sell(1));
});
test("Endless crowns grow independently and return 80% of every purchase when sold", () => {
  const game = new Garden();
  game.state.wave = game.goal + 1;
  game.state.cash = 1000;
  const crown = { kind: 0, tier: 1, crown: true } as const;
  for (const i of [0, 1]) {
    assert.ok(game.buy(i, { kind: 0, tier: 0 }));
    assert.ok(game.buy(i, { kind: 0, tier: 1 }));
    assert.ok(game.buy(i, crown));
  }
  assert.equal(game.state.cash, 510);
  assert.ok(game.choose(2));
  const copy = Garden.resume(JSON.parse(JSON.stringify(game.snapshot())))!;
  const power = upgrade(crown, "powerRank");
  const both = upgrade(power, "speedRank");
  assert.equal(nextPrice(crown), 120);
  assert.ok(copy.buy(0, power));
  assert.equal(nextPrice(power), 150);
  assert.ok(copy.buy(0, both));
  assert.ok(copy.buy(0, upgrade(both, "powerRank")));
  const third = copy.state.beds[0]!;
  assert.equal(nextPrice(third), 210);
  assert.equal(nextPrice(copy.state.beds[1]!), 120);
  assert.equal(copy.state.cash, 60);
  assert.ok(!copy.buy(0, upgrade(third, "speedRank")));
  assert.equal(copy.state.cash, 60);
  assert.equal(refund(third), 556);
  assert.ok(copy.sell(0));
  assert.equal(copy.state.cash, 616);
});
test("crown ranks reject skipped levels, respecs, malformed saves and non-Endless purchases", () => {
  const crown = { kind: 0, tier: 2, crown: true } as const;
  for (const night of [false, true]) {
    const game = new Garden(4, undefined, night);
    game.state.wave = game.goal;
    game.state.beds[0] = crown;
    const power = upgrade(crown, "powerRank");
    assert.ok(!game.buy(0, power));
    game.state.beds[0] = power;
    assert.ok(!validPlan(game.state));
  }
  const game = new Garden();
  game.state.wave = game.goal + 1;
  game.state.cash = 4000;
  const power = upgrade(crown, "powerRank");
  assert.ok(!game.buy(0, power));
  game.state.beds[0] = { kind: 0, tier: 2 };
  assert.ok(!game.buy(0, power));
  assert.ok(game.buy(0, crown));
  assert.ok(!game.buy(0, upgrade(power, "powerRank")));
  assert.ok(game.buy(0, power));
  assert.ok(!game.buy(0, power));
  assert.ok(!game.buy(0, { ...crown, speedRank: 2 }));
  assert.ok(!game.buy(0, { ...power, tier: 1, speedRank: 1 }));
  assert.ok(!game.buy(0, { ...power, kind: 1, speedRank: 1 }));
  for (const speedRank of [-1, 0, 1.5, NaN, Number.MAX_SAFE_INTEGER]) {
    const bad = { ...power, speedRank };
    assert.ok(!game.buy(0, bad));
    assert.ok(!validPlan({ ...game.state, beds: game.state.beds.with(0, bad) }));
  }
  assert.ok(
    !validPlan({
      ...game.state,
      beds: game.state.beds.with(0, { kind: 0, tier: 0, powerRank: 1 }),
    }),
  );
});
test("Endless purchases improve actual damage and fire rate without resetting volleys or cooldown", () => {
  const { game, fire } = practice(0, 1);
  game.state.wave = game.goal + 1;
  game.state.cash = 1200;
  const crown = { kind: 0, tier: 1, crown: true } as const;
  assert.ok(game.buy(0, crown));
  assert.equal(fire().damage, 33);
  const power = upgrade(crown, "powerRank");
  assert.ok(game.buy(0, power));
  assert.ok(Math.abs(fire().damage - 42.9) < 1e-6);
  const cooldown = game.cooldown[0];
  const both = upgrade(power, "speedRank");
  assert.ok(game.buy(0, both));
  const copy = Garden.resume(JSON.parse(JSON.stringify(game.snapshot())))!;
  assert.deepEqual(copy.state.beds[0], both);
  assert.equal(copy.snapshot().volleys[0], 2);
  assert.ok(Math.abs(copy.cooldown[0] - cooldown / 1.2) < 1e-6);
  assert.ok(Math.abs(copy.period(both) - 0.44 / 1.2) < 1e-6);
});
test("rapid frost allows movement between freezes and rapid Wildfire still burns", () => {
  const frost = practice(1, 1);
  frost.game.state.wave = frost.game.goal + 1;
  frost.game.state.beds[0] = { kind: 1, tier: 1, crown: true, speedRank: 30 };
  frost.bug.speed = 1;
  for (let i = 0; i < 3; i++) frost.fire();
  assert.ok(frost.bug.frozen > 0);
  const copy = Garden.resume(JSON.parse(JSON.stringify(frost.game.snapshot())))!;
  for (let i = 0; i < 60; i++) copy.step(1 / 60);
  assert.ok(copy.enemies[0].distance > frost.bug.distance);
  const fire = practice(2, 1);
  fire.game.state.wave = fire.game.goal + 1;
  fire.game.state.beds[0] = { kind: 2, tier: 1, crown: true, powerRank: 1, speedRank: 12 };
  fire.fire();
  for (let i = 0; i < 31; i++) fire.game.step(1 / 60);
  assert.equal(fire.game.snapshot().volleys[0], 2);
  assert.ok(Math.abs(fire.bug.hp - (1000 - 2 * 54 * 1.3 - 5 * 1.3)) < 1e-6);
});
test("Speed stacked with blessings and Super Bloom can exceed one shot per tick", () => {
  const { game, bug } = practice(0, 1);
  game.state.wave = game.goal + 10;
  game.state.gifts = [3, 3, 3, 3];
  const twin = { kind: 0, tier: 1, crown: true, speedRank: 40 } as const;
  game.state.beds[0] = twin;
  game.bloomTime = 4;
  game.cooldown[0] = 0;
  bug.hp = 10000;
  for (let i = 0; i < 60; i++) game.step(1 / 60);
  assert.equal(game.snapshot().volleys[0], Math.ceil(2 / game.period(twin)));
});

test("menders heal neighbors but never revive a fallen beetle, Gust cancels a stag charge", () => {
  const { game, bug } = practice(0, 0, 4);
  const [, ally, fallen, stag] = game.enemies;
  Object.assign(bug, { kind: 4, pulse: 2.799 });
  ally.hp = 240;
  fallen.hp = 0;
  Object.assign(stag, { kind: 5, pulse: 3.59, speed: 1 });
  game.step(1 / 60);
  assert.ok(ally.hp > 240);
  assert.equal(fallen.hp, 0);
  assert.ok(stag.pulse! > 3.6);
  assert.ok(game.gust());
  assert.equal(stag.pulse, 0);
});
test("the Empress hatches two broods and preserves their count through a reload", () => {
  const { game, bug } = practice(0, 0);
  Object.assign(bug, { kind: 6, hp: 650 });
  game.step(1 / 60);
  assert.equal(game.enemies.length, 4);
  const g = Garden.resume(JSON.parse(JSON.stringify(game.snapshot())))!;
  g.step(1 / 60);
  assert.equal(g.enemies.length, 4);
  g.enemies[0].hp = 250;
  g.step(1 / 60);
  assert.equal(g.enemies.length, 7);
  assert.equal(g.sent, 7);
});

test("Super Bloom costs coins, doubles firing speed and cannot be retriggered after a refresh", () => {
  const g = clear(5, false, dayRoutes[2]);
  g.continue();
  g.choose(g.draft[0]);
  assert.ok(g.start());
  g.step(1 / 60);
  assert.ok(!g.bloom());
  assert.ok(g.gust());
  g.state.cash = 159;
  assert.ok(!g.bloom());
  g.state.cash++;
  assert.ok(g.bloom());
  assert.equal(g.state.cash, 0);
  g.cooldown[0] = 1;
  g.step(1 / 60);
  assert.ok(Math.abs(g.cooldown[0] - (1 - 2 / 60)) < 0.00001);
  const restored = Garden.resume(JSON.parse(JSON.stringify(g.snapshot())))!;
  assert.equal(restored.bloomTime, g.bloomTime);
  restored.state.cash = 1000;
  assert.ok(!restored.bloom());
  for (let i = 0; i < 240; i++) restored.step(1 / 60);
  assert.equal(restored.bloomTime, 0);
  assert.ok(!restored.bloom());
});
test("old wave saves keep the original stars, beds and cash and get a free first draft", () => {
  const g = new Garden(2);
  g.state.wave = 10;
  g.state.beds[0] = { kind: 2, tier: 1 };
  const old = JSON.parse(JSON.stringify(g.snapshot()));
  delete old.bloomTime;
  const restored = Garden.resume(old)!;
  assert.deepEqual(restored.state, g.state);
  assert.equal(restored.stars, 3);
  assert.ok(restored.choose(restored.draft[1]));
  assert.ok(restored.start());
  assert.equal(restored.bloomTime, -1);
  assert.ok(!validPlan({ ...old.state, night: true }));
  assert.ok(!validPlan({ ...old.state, gifts: [9999] }));
});
