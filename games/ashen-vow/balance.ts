// Node 24: node games/ashen-vow/balance.ts [seed count] [minutes]. The policies read
// only HUD/visible combat information. No simulation state is overwritten.
// Idle banks all upgrades, auto selects the first and casual also taps every
// six seconds. Spam, timed and trained share upgrade priorities. Spam takes
// the next available skill, while timed waits for attack tells and openings.
// Trained uses the timed policy and a legal eight-point skill tree.
// Optimized prioritizes Flow and Iron Heart, uses Dash/Bloom talents and
// reacts to every imminent hit. Pair restricts the same build to Dash and
// Bloom. Counters reads formation and keeper telegraphs with that build.
// Patient uses the same cues without talents and saves skills for danger.
import { readFileSync } from "node:fs";
// Signature uses the counters build and spends charge selectively. Expert
// tests the same powers with the more aggressive optimized input policy.
// Hunter adds deliberate fox follow-ups to Expert. Mash spends every fox
// as soon as it lights up, using the same upgrades as Spam.
import {
  battle,
  canCast,
  canFox,
  canTarget,
  fps,
  fx,
  gate,
  move,
  outcome,
  type State,
} from "./sim.ts";

const bytes = readFileSync(new URL("engine.wasm", import.meta.url));
export const strategies = [
  "idle",
  "auto",
  "casual",
  "spam",
  "timed",
  "trained",
  "optimized",
  "pair",
  "patient",
  "counters",
  "signature",
  "expert",
  "hunter",
  "mash",
  "chain",
] as const;
type Strategy = (typeof strategies)[number];

function focused(policy: Strategy) {
  return [
    "optimized",
    "pair",
    "counters",
    "signature",
    "expert",
    "hunter",
  ].includes(policy);
}
function pick(s: State, policy: Strategy) {
  if (focused(policy)) {
    const order = [7, 5, 0, 3, 1, 2, 6, 4, 8];
    return s.choices.indexOf(order.find((n) => s.choices.includes(n))!);
  }
  // Prioritize sustain, then a balanced build with damage and haste.
  const weights = [12, 9, 10, 8, 13, 9, 11, 10, 11];
  const score = (n: number) => weights[n] - 2 * s.ranks[n];
  const best = Math.max(...s.choices.map(score));
  return s.choices.findIndex((n) => score(n) === best);
}

// Untalented active play. Read one telegraph at a time, set up a wet
// target before bursting and keep defensive casts for incoming hits.
function chain(s: State): number {
  const targets = s.enemies.filter((e) => canTarget(e, 0));
  if (!targets.length) return -1;
  const keeper = targets.find((e) => e.kind === 6);
  const captain = targets.find((e) => e.leader === e.id);
  const [dash, tide, bolt, bloom] = s.cooldown;
  if (canCast(s, 4)) {
    if (keeper?.tell) return 5;
    if (s.hp < s.maxHp * 0.7 || targets.length >= 5) return 4;
    if (targets.length >= 2 || keeper?.open) return 6;
  }
  if (captain) {
    if (captain.move === move.wall && !tide) return 1;
    if (captain.move === move.crossfire && !bolt && captain.tell <= 24)
      return 2;
    if (captain.move === move.ritual) {
      if (captain.soaked && !dash) return 0;
      if (!captain.soaked && !tide) return 1;
    }
    if (captain.move === move.howl && !dash && captain.tell <= 14) return 0;
    if (captain.move === move.barrage && !bloom && !s.shield) return 3;
  }
  if (keeper?.tell) {
    if (keeper.chain === 2 && !tide) return 1;
    if (keeper.chain === 4 && !bloom && s.shield <= keeper.tell) return 3;
    if (keeper.chain === 1 && !dash) return keeper.tell <= 14 ? 0 : -1;
  }
  const incoming = targets.some((e) => e.tell && e.tell <= 13);
  // Give an incoming block time to land instead of killing its source.
  if (incoming && s.shield && !s.dash && !captain) return -1;
  if (incoming && !s.shield && !s.dash) {
    if (!bloom) return 3;
    if (!dash) return 0;
  }
  if (!bolt && targets.some((e) => e.soaked > 1 && canTarget(e, 2))) return 2;
  if (
    !tide &&
    targets.some((e) => canTarget(e, 1)) &&
    (targets.length >= 2 || keeper?.tell || targets.some((e) => e.tell))
  )
    return 1;
  if (!bolt && keeper?.open) return 2;
  if (canFox(s)) return 7;
  if (
    !dash &&
    !captain &&
    !s.dash &&
    (keeper?.open || (!keeper && targets.length >= 2))
  )
    return 0;
  if (!bloom && !s.shield && targets.some((e) => e.tell)) return 3;
  return -1;
}

function cast(s: State, policy: Strategy): number {
  if (policy === "chain") return chain(s);
  if (policy === "idle" || policy === "auto") return -1;
  if (policy === "mash") return canFox(s) ? 7 : cast(s, "spam");
  if (policy === "hunter") {
    const skill = cast(s, "expert");
    if (!canFox(s)) return skill;
    // Prioritize a live defense. Save a spirit for an approaching crowd or
    // a keeper's opening. Spend the last half second to keep the streak.
    const nearby = s.enemies.filter((e) => !e.leader && e.x <= 700);
    const threats = s.enemies.some((e) => e.tell && e.tell <= 16);
    if (skill >= 0 && (threats || skill === 3 || skill >= 4)) return skill;
    if (
      nearby.some((e) => e.kind === 6 && e.open > 10) ||
      nearby.length >= 3 ||
      (s.foxSlot === 3 && s.shield < 12) ||
      s.foxTicks <= 15
    )
      return 7;
    return skill;
  }
  const [dash, tide, bolt, bloom] = s.cooldown;
  if ((policy === "signature" || policy === "expert") && canCast(s, 4)) {
    const nearby = s.enemies.filter((e) => e.x <= 665);
    const keeper = nearby.find((e) => e.kind === 6);
    const ritual = nearby.some((e) => e.move === move.ritual && e.tell > 0);
    if (keeper?.tell && keeper.windup - keeper.tell >= 8 && keeper.tell > 4)
      return 5;
    if (ritual || (!keeper && nearby.length >= 3)) {
      if (s.hp < s.maxHp * 0.78 || (!ritual && nearby.length >= 6)) return 4;
      if (
        !s.shield &&
        !s.dash &&
        nearby.some((e) => e.tell > 0 && e.tell <= 10)
      )
        return 5;
      return 6;
    }
  }
  if (
    policy === "counters" ||
    policy === "patient" ||
    policy === "signature" ||
    policy === "expert"
  ) {
    const captain = s.enemies.find((e) => e.leader === e.id && e.tell);
    if (captain && captain.windup - captain.tell >= 8) {
      if (captain.move === move.crossfire && captain.tell <= 24 && !bolt)
        return 2;
      if (captain.move === move.ritual) {
        if (captain.soaked && !dash) return 0;
        if (!tide && !dash && captain.tell > 15) return 1;
      }
      if (captain.kind === 2 && captain.tell <= 14 && !dash) return 0;
      if (captain.kind === 4 && !tide) return 1;
      if (captain.kind === 5) {
        if (captain.soaked && !bolt) return 2;
        if (!tide && !bolt && captain.tell > 15) return 1;
        if (!bloom && s.shield <= captain.tell) return 3;
      }
    }
    if (policy === "expert") return cast(s, "optimized");
    const keeper = s.enemies.find((e) => e.kind === 6);
    if (keeper?.tell && keeper.windup - keeper.tell >= 8) {
      const { chain, tell } = keeper;
      if (chain === 4 && !bloom && s.shield <= tell) return 3;
      if (chain === 2 && !tide) return 1;
      if (chain === 1 && dash <= tell) return tell <= 14 && !dash ? 0 : -1;
    }
    if (keeper?.open && !bolt) return 2;
    if (!bloom && s.hp < s.maxHp * 0.52) return 3;
    if (captain) return -1;
    if (policy === "patient" && !keeper) {
      if (
        !dash &&
        s.enemies.some((e) => e.tell > 0 && e.tell < 15 && e.kind > 3)
      )
        return 0;
      if (!tide && s.enemies.filter((e) => e.tell > 0).length >= 2) return 1;
      return -1;
    }
    const threats = s.enemies.filter(
      (e) => e.tell > 0 && e.windup - e.tell >= 8,
    );
    if (!s.shield && !dash && threats.some((e) => e.tell <= 14)) return 0;
    if (!tide && !s.shield && !s.dash && threats.length) return 1;
    if (!bolt && s.enemies.filter((e) => e.soaked).length >= 2) return 2;
    return -1;
  }
  if (policy === "optimized" || policy === "pair") {
    const lord = s.enemies.some((e) => e.kind === 6);
    if (
      !dash &&
      s.shield <= 12 &&
      s.enemies.some((e) => e.tell > 0 && e.tell <= 15)
    )
      return 0;
    if (!bloom && s.hp < s.maxHp * 0.58) return 3;
    if (policy === "pair") return -1;
    if (!bolt && s.enemies.some((e) => e.soaked || (e.kind === 6 && e.open)))
      return 2;
    if (!tide && !s.shield && !s.dash && s.enemies.some((e) => e.tell > 0))
      return 1;
    if (
      !bolt &&
      !lord &&
      tide > 55 &&
      s.enemies.filter((e) => e.x <= 665).length >= 4
    )
      return 2;
    return -1;
  }
  if (policy === "spam") {
    if (!bloom && s.hp < s.maxHp) return 3;
    return [0, 1, 2].find((i) => !s.cooldown[i] && s.enemies.length > 0) ?? -1;
  }
  if (!bloom && s.hp <= s.maxHp * 0.63) return 3;
  const foes = s.enemies.filter((e) => e.x <= 665);
  if (!foes.length) return -1;
  if (policy === "casual") {
    if (!tide) return 1;
    if (!bolt) return 2;
    return dash ? -1 : 0;
  }
  const lord = foes.find((e) => e.kind === 6);
  if (lord) {
    if (lord.tell > 0 && lord.windup - lord.tell >= 8) {
      if (!tide) return 1;
      if (lord.tell <= 13 && !dash) return 0;
      if (lord.tell <= 11 && !bloom) return 3;
    }
    if (lord.open && !bolt) return 2;
    if (lord.open && !dash && lord.open > 14) return 0;
    return -1;
  }
  // Hold burst for the gatekeeper for the last few seconds.
  if (s.travel > gate - 840) return -1;
  if (!bolt && foes.some((e) => e.soaked)) return 2;
  const threatening = foes.filter((e) => e.tell > 0 && e.windup - e.tell >= 8);
  if (!s.shield && !dash && threatening.some((e) => e.tell <= 14)) return 0;
  if (!tide && (threatening.length >= 1 || foes.length >= 5)) return 1;
  if (!dash && foes.length >= 4) return 0;
  if (!bolt && foes.some((e) => e.kind === 4 || e.kind === 5)) return 2;
  return -1;
}

export function simulate(
  seed: number,
  policy: Strategy,
  seconds = 1800,
  observe?: (frame: State) => void,
) {
  const game = battle(bytes);
  game.reset(
    seed,
    policy === "trained"
      ? [1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0]
      : focused(policy)
        ? [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1]
        : [],
  );
  let next = 10,
    damage = 0,
    first = 0,
    taps = 0,
    gates = 0,
    bossHits = 0,
    bossDamage = 0,
    earlyHits = 0,
    formationCount = 0,
    lastCaptain = 0,
    routs = 0,
    surges = 0,
    torment = 0,
    road = 0,
    empty = 0,
    peak = 0;
  const signatures = [0, 0, 0];
  const foxes = [0, 0, 0, 0];
  let nineTails = 0,
    fangHits = 0,
    firstFox = 0;
  const recent = new Int32Array(16);
  const stages: {
    damage: number;
    stage: number;
    bossId: number;
    rule: number;
    secondRule: number;
    cleared: boolean;
    seconds: number;
    hits: number;
  }[] = [];
  let hits = 0;
  let route = { bossId: 0, rule: 0, secondRule: 0 };
  for (;;) {
    const s = game.read();
    observe?.(s);
    if (s.outcomes & outcome.resonance) surges++;
    if (s.outcomes & outcome.torment) torment++;
    for (const e of s.effects) {
      if (e.kind >= fx.fury && e.kind <= fx.storm)
        signatures[e.kind - fx.fury]++;
      if (e.kind === fx.fox) {
        foxes[e.damage]++;
        if (e.x === 9) nineTails++;
        if (!firstFox) firstFox = s.tick / fps;
      }
      if (e.kind === fx.fang && e.damage) fangHits++;
    }
    if (s.travel < gate) {
      road++;
      if (!s.enemies.some((e) => e.x <= 665)) empty++;
    }
    // Winter Seal can hold the first frame of a windup for three seconds.
    // Count that captain once, including an instant rout on its first tick.
    const rout = s.effects.find((e) => e.kind === fx.rout && e.target > 0);
    const captain =
      rout?.id ?? s.enemies.find((e) => e.leader === e.id && e.tell)?.id;
    if (captain && captain !== lastCaptain) {
      lastCaptain = captain;
      formationCount++;
    }
    if (rout) routs++;
    recent[s.tick % 16] = 0;
    for (const e of s.effects)
      if (e.kind === fx.hit && e.damage) {
        damage += e.damage;
        recent[s.tick % 16] += e.damage;
        peak = Math.max(peak, recent.reduce((a, b) => a + b) / s.maxHp);
        if (e.target === 6) {
          bossHits++;
          if (s.stage <= 6) earlyHits++;
          bossDamage += e.damage;
        }
        hits++;
      }
    const cleared = s.effects.some((e) => e.kind === fx.gate);
    if (cleared || s.hp === 0 || s.tick >= seconds * fps) {
      stages.push({
        stage: gates + 1,
        ...route,
        damage,
        hits,
        cleared,
        seconds: Math.round(s.tick / fps),
      });
      route = { bossId: s.bossId, rule: s.rule, secondRule: s.secondRule };
      damage = hits = 0;
      if (cleared) gates++;
    }
    if (!s.hp || s.tick >= seconds * fps)
      return {
        stages,
        signatures,
        foxes,
        firstFox,
        nineTails,
        fangHits,
        bossHits,
        bossDamage,
        earlyHits,
        formationCount,
        routs,
        surges,
        torment,
        empty: empty / road,
        peak,
        gates,
        seconds: Math.round(s.tick / fps),
        alive: s.hp > 0,
        level: s.level,
        taps,
        kills: s.kills,
        first,
      };
    if (s.bank) {
      if (!first) first = s.tick / fps;
      if (policy !== "idle")
        game.choose(
          policy === "auto" || policy === "casual" ? 0 : pick(s, policy),
        );
    }
    let skill = -1;
    if (s.tick >= next) {
      skill = cast(s, policy);
      if (skill >= 0) taps++;
      next =
        s.tick +
        (policy === "casual"
          ? fps * 6
          : skill < 0
            ? 5
            : policy === "chain"
              ? 12
              : policy === "hunter"
                ? 9
                : policy === "patient"
                  ? 35
                  : 15);
    }
    game.advance(skill);
  }
}

if (import.meta.main) {
  const count = Number(process.argv[2] ?? 24);
  const minutes = Number(process.argv[3] ?? 60);
  if (!Number.isInteger(minutes) || minutes < 1)
    throw Error("Expected positive duration in minutes");
  if (!Number.isInteger(count) || count < 1)
    throw Error("Expected positive seed count");
  const average = (values: number[]) =>
    Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  const rows = [],
    checkpoints = [];
  for (const policy of strategies) {
    const runs = Array.from({ length: count }, (_, i) =>
      simulate(i + 1, policy, minutes * 60),
    );
    const seconds = runs.map((r) => r.seconds).sort((a, b) => a - b);
    rows.push({
      policy,
      seeds: count,
      shortest: seconds[0],
      median:
        (seconds[Math.floor(count / 2)] +
          seconds[Math.floor((count - 1) / 2)]) /
        2,
      longest: seconds[count - 1],
      gates: average(runs.map((r) => r.gates)),
      best: Math.max(...runs.map((r) => r.gates)),
      kills: average(runs.map((r) => r.kills)),
      bossHits: runs.reduce((a, r) => a + r.bossHits, 0),
      bossPct: Math.round(
        (100 * runs.reduce((a, r) => a + r.bossDamage, 0)) /
          runs.flatMap((r) => r.stages).reduce((a, e) => a + e.damage, 0),
      ),
      earlyHits: runs.reduce((a, r) => a + r.earlyHits, 0),
      routPct: Math.round(
        (100 * runs.reduce((a, r) => a + r.routs, 0)) /
          runs.reduce((a, r) => a + r.formationCount, 0),
      ),
      emptyPct: average(runs.map((r) => r.empty * 100)),
      peakPct: Math.round(100 * Math.max(...runs.map((r) => r.peak))),
      firstLevelSec: average(runs.map((r) => r.first)),
      tapsPerMin: average(runs.map((r) => (r.taps * 60) / r.seconds)),
      surgesPerMin: average(runs.map((r) => (r.surges * 60) / r.seconds)),
      torment: average(runs.map((r) => r.torment)),
      powers: average(runs.map((r) => r.signatures.reduce((a, b) => a + b))),
      foxes: average(runs.map((r) => r.foxes.reduce((a, b) => a + b))),
      nineTails: average(runs.map((r) => r.nineTails)),
      [`aliveAt${minutes}min`]: runs.filter((r) => r.alive).length,
    });
    if (
      policy === "timed" ||
      policy === "trained" ||
      policy === "spam" ||
      policy === "optimized" ||
      policy === "counters" ||
      policy === "signature" ||
      policy === "expert" ||
      policy === "hunter"
    ) {
      for (const stage of [
        1, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 37, 46, 55, 64, 73, 82, 91,
      ]) {
        const samples = runs.flatMap((r) =>
          r.stages.filter((x) => x.stage === stage),
        );
        if (samples.length)
          checkpoints.push({
            policy,
            stage,
            reached: samples.length,
            cleared: samples.filter((x) => x.cleared).length,
            avgHits: average(samples.map((x) => x.hits)),
            avgDmg: average(samples.map((x) => x.damage)),
            elapsedSec: average(samples.map((x) => x.seconds)),
          });
      }
    }
  }
  console.table(rows);
  console.table(checkpoints);
}
