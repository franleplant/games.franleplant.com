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
// Signature uses the counters build and spends charge selectively. Expert
// tests the same powers with the more aggressive optimized input policy.
// Hunter adds deliberate fox follow-ups to Expert. Mash spends every fox
// as soon as it lights up, using the same upgrades as Spam.
import type { Enemy, Effect, State } from "./sim.ts";
import {
  ensureWasm,
  header,
  stride,
  eventOffset,
  outcomeOffset,
  strategies as policies,
  simulate as run,
  type Strategy,
} from "./wasm.ts";

ensureWasm();
export const strategies = policies() as unknown as readonly [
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
];

// The optional observer receives a copied frame in the same layout as
// battle.read(). Keep the observer's typed arrays independent of Wasm.
function read(data: Int32Array<ArrayBuffer>): State {
  const enemies: Enemy[] = [],
    effects: Effect[] = [];
  for (let i = header; i < eventOffset; i += stride) {
    if (data[i + 3] <= 0) continue;
    enemies.push({
      id: data[i],
      kind: data[i + 1],
      x: data[i + 2],
      hp: data[i + 3],
      maxHp: data[i + 4],
      tell: data[i + 5],
      soaked: data[i + 6],
      flash: data[i + 7],
      stun: data[i + 8],
      move: data[i + 9],
      windup: data[i + 10],
      open: data[i + 11],
      retreat: data[i + 12],
      leap: data[i + 13],
      shot: data[i + 14],
      chain: data[i + 15],
      leader: data[i + 16],
      slot: data[i + 17],
    });
  }
  for (let n = 0; n < data[eventOffset]; n++) {
    const i = eventOffset + 1 + n * 5;
    effects.push({
      kind: data[i],
      x: data[i + 1],
      target: data[i + 2],
      damage: data[i + 3],
      id: data[i + 4],
    });
  }
  // A depleted pool may have fewer than three upgrades left.
  let end = 26;
  while (end > 23 && data[end - 1] < 0) end--;
  return {
    tick: data[0],
    stage: data[1],
    travel: data[2],
    distance: data[3],
    kills: data[4],
    hp: data[5],
    maxHp: data[6],
    level: data[7],
    xp: data[8],
    goal: data[9],
    shield: data[10],
    dash: data[11],
    swing: data[12],
    combo: data[13],
    bank: data[14],
    cooldown: data.slice(15, 19),
    duration: data.slice(19, 23),
    choices: data.slice(23, end),
    ranks: data.slice(26, 35),
    bossId: data[35],
    rule: data[36],
    secondRule: data[37],
    charge: data[38],
    fury: data[39],
    frost: data[40],
    storm: data[41],
    foxSlot: data[42],
    foxTicks: data[43],
    foxCombo: data[44],
    foxForm: data[45],
    foxAge: data[46],
    foxTails: data[47],
    outcomes: data[outcomeOffset],
    coreCast: data[outcomeOffset + 1],
    rattled: data[outcomeOffset + 2],
    lastSkill: data[outcomeOffset + 3],
    guard: data[outcomeOffset + 4],
    brace: data[outcomeOffset + 5],
    fallen: data[outcomeOffset + 6],
    stride: data[outcomeOffset + 7],
    omen: data[outcomeOffset + 8],
    omenAnswer: data[outcomeOffset + 9],
    edge: data[outcomeOffset + 10],
    rest: data[outcomeOffset + 11],
    calls: data[outcomeOffset + 12],
    doom: data[outcomeOffset + 13],
    enemies,
    effects,
  };
}

export function simulate(
  seed: number,
  policy: Strategy,
  seconds = 1800,
  observe?: (frame: State) => void,
) {
  const report = run(
    seed,
    policy,
    seconds,
    observe
      ? (frame: Int32Array<ArrayBuffer>) => observe(read(frame))
      : undefined,
  );
  const stages = report.stages.map((entry) => {
    const { stage, bossId, rule, secondRule, damage, hits, cleared, seconds } =
      entry;
    entry.free();
    return { stage, bossId, rule, secondRule, damage, hits, cleared, seconds };
  });
  const result = {
    stages,
    signatures: Array.from(report.signatures),
    foxes: Array.from(report.foxes),
    firstFox: report.firstFox,
    nineTails: report.nineTails,
    fangHits: report.fangHits,
    bossHits: report.bossHits,
    bossDamage: report.bossDamage,
    earlyHits: report.earlyHits,
    formationCount: report.formationCount,
    routs: report.routs,
    surges: report.surges,
    torment: report.torment,
    empty: report.empty,
    peak: report.peak,
    gates: report.gates,
    seconds: report.seconds,
    alive: report.alive,
    level: report.level,
    taps: report.taps,
    kills: report.kills,
    first: report.first,
  };
  report.free();
  return result;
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
