// One WebAssembly instance per run. Rebuild a checkpoint from the seed and
// player input journal so the next encounter, upgrades and criticals agree.
export const fps = 30,
  gate = 8400,
  foxWindow = 75,
  // Ticks from the killing blow until the result panel may open.
  fallTicks = 48;
export const move = {
  slash: 1,
  pounce: 2,
  slam: 3,
  orb: 4,
  wave: 5,
  rush: 6,
  volley: 7,
  rain: 8,
  feint: 9,
  howl: 10,
  wall: 11,
  barrage: 12,
  snipe: 13,
  brace: 14,
  hex: 15,
  roots: 16,
  blink: 17,
  toll: 18,
  blizzard: 19,
  mirror: 20,
  eclipse: 21,
  crossfire: 22,
  ritual: 23,
} as const;
export const bossNames = [
  "Red Oni",
  "River Spirit",
  "Ashen Lord",
  "Thorn Matron",
  "Dusk Ronin",
  "Bell Keeper",
  "Frost Wyrm",
  "Twin Mask",
  "Sun Eater",
];
export const moveNames = [
  "",
  "Slash",
  "Pounce",
  "Slam",
  "Spirit orb",
  "Fire wave",
  "Rush",
  "Volley",
  "Skyfall",
  "Feint",
  "Pack leap",
  "Shield wall",
  "Lantern barrage",
  "Snipe",
  "Brace",
  "Hex",
  "Briar snare",
  "Blink strike",
  "Death knell",
  "Blizzard",
  "Mirror dance",
  "Eclipse",
  "Crossfire",
  "Dark ritual",
];
export const ruleNames = [
  "",
  "Revenants",
  "Blood Price",
  "Downpour",
  "Wild Hunt",
  "Iron Guard",
];
export const ruleDescriptions = [
  "",
  "Every sixth kill calls a hunting wolf.",
  "Half healing from Bloom. Double charge from kills.",
  "Rain soaks enemies every six seconds. Foes move faster.",
  "Shorter windups. A dodge fully restores Dash.",
  "Armored windups take half damage until soaked.",
];
export const signatureNames = ["Blood Moon", "Winter Seal", "Starfall"];
export const fx = {
  cut: 1,
  finish: 2,
  dash: 3,
  tide: 4,
  bolt: 5,
  bloom: 6,
  hit: 7,
  parry: 8,
  ember: 9,
  gate: 10,
  riposte: 11,
  evade: 12,
  reflect: 13,
  break: 14,
  banish: 15,
  rout: 16,
  fury: 17,
  frost: 18,
  storm: 19,
  shatter: 20,
  star: 21,
  // Launch has no target. x is the tail count and damage is the skill slot.
  fox: 22,
  fang: 23,
} as const;
export type Run = {
  version: 11;
  talents: number[];
  seed: number;
  ticks: number;
  actions: number[];
};
type Engine = {
  memory: WebAssembly.Memory;
  reset(seed: number, talents: number): number;
  trial(keeper: number): number;
  step(skill: number): void;
  grant(slot: number): void;
};
export type Enemy = {
  id: number;
  kind: number;
  x: number;
  hp: number;
  maxHp: number;
  tell: number;
  soaked: number;
  flash: number;
  stun: number;
  move: number;
  windup: number;
  open: number;
  retreat: number;
  leap: number;
  shot: number;
  // Best counter to cancel an entire two-hit combo (one-based skill slot).
  chain: number;
  // Linked enemies share their captain's id. Slot zero leads the attack.
  leader: number;
  slot: number;
};
// Match Run::targetable in engine.rs. These helpers evaluate the current
// frame. A queued input is resolved by the next fixed simulation step.
export function canTarget(e: Enemy, skill: number) {
  if (e.hp <= 0 || e.x > 665 || (e.leader > 0 && !e.tell)) return false;
  if (e.kind !== 6 || e.open || skill === 0) return true;
  return (
    e.hp % (e.maxHp / 3) !== 1 ||
    (skill === 1 && e.tell > 0) ||
    (skill === 2 && e.tell > 15 && e.soaked > 0)
  );
}
type FoxState = Pick<State, "hp"> &
  Partial<Pick<State, "foxSlot" | "foxTicks">>;
export function canFox(s: FoxState) {
  return s.hp > 0 && (s.foxTicks ?? 0) > 0 && (s.foxSlot ?? -1) >= 0;
}
export function canCast(
  s: Pick<State, "enemies" | "hp" | "cooldown"> &
    FoxState &
    Partial<Pick<State, "charge" | "fury" | "frost" | "storm" | "rattled">>,
  skill: number,
) {
  if (s.hp <= 0 || !Number.isInteger(skill)) return false;
  if (skill === 7) return canFox(s);
  if (skill >= 4)
    return skill <= 6 && s.charge === 100 && !s.fury && !s.frost && !s.storm;
  if (s.cooldown[skill] !== 0 || s.rattled) return false;
  return (
    skill === 0 || skill === 3 || s.enemies.some((e) => canTarget(e, skill))
  );
}

export type Effect = {
  kind: number;
  x: number;
  target: number;
  damage: number;
  id: number;
};
// The engine records accepted core inputs and per-cast outcomes separately
// from damage effects, which can fan out to a whole formation.
export const outcome = {
  dashReset: 1,
  conduit: 2,
  overload: 4,
  blossom: 8,
  resonance: 16,
  torment: 32,
  // A keeper's strike met its own counter, or an early or wrong skill.
  clean: 64,
  misread: 128,
  // A Dash pressed in the last quarter second.
  perfect: 256,
  // The bold second answer, and a windup broken by Bolt.
  nerve: 512,
  stagger: 1024,
} as const;
const header = 48,
  stride = 19,
  eventOffset = header + 20 * stride,
  outcomeOffset = eventOffset + 1 + 128 * 5;
const maxReplayTicks = 24 * 60 * 60 * fps;
// The free follow-up is a distinct input. A queued core cast remains a core
// cast even if the fox lights up in the meantime. Version 8 changed the combat
// rules, so older journals would replay into a different fight.
const version = 11,
  casts = 8,
  width = casts + 3;
export function battle(bytes: Uint8Array<ArrayBuffer>) {
  const engine = new WebAssembly.Instance(new WebAssembly.Module(bytes))
    .exports as unknown as Engine;
  let data: Int32Array<ArrayBuffer>,
    seed: number,
    actions: number[],
    talents: number[];
  let trial = false;
  function frame(address: number) {
    return new Int32Array(engine.memory.buffer, address, outcomeOffset + 14);
  }
  function startTrial(keeper: number) {
    if (!Number.isInteger(keeper) || keeper < 0 || keeper >= bossNames.length)
      throw new RangeError("Unknown gatekeeper");
    trial = true;
    actions = [];
    data = frame(engine.trial(keeper));
  }
  function reset(next: number, ranks: readonly number[] = []) {
    trial = false;
    talents = Array.from({ length: 12 }, (_, i) => Number(ranks[i] === 1));
    const mask = talents.reduce((bits, v, i) => bits | (v << i), 0);
    seed = next >>> 0;
    actions = [];
    data = frame(engine.reset(seed, mask));
  }
  reset(1);
  function advance(skill = -1) {
    // The defeat plays out for a moment with every input ignored.
    if (!data[5]) {
      if (data[outcomeOffset + 6] < fallTicks) engine.step(-1);
      return;
    }
    if (!Number.isInteger(skill) || skill < 0 || skill >= casts) skill = -1;
    if (trial && data[2] < gate) skill = -1;
    if (!trial && skill >= 0) actions.push(data[0] * width + skill);
    engine.step(skill);
  }
  function choose(i: number) {
    if (
      !data[5] ||
      !data[14] ||
      !Number.isInteger(i) ||
      i < 0 ||
      i > 2 ||
      data[23 + i] < 0
    )
      return false;
    actions.push(data[0] * width + casts + i);
    engine.grant(i);
    return true;
  }
  function save(): Run {
    if (trial) throw new Error("Gate Trials have no road checkpoint");
    return {
      version,
      talents: talents.slice(),
      seed,
      ticks: data[0],
      actions: actions.slice(),
    };
  }
  function restore(run?: Run) {
    if (
      !run ||
      run.version !== version ||
      !Array.isArray(run.talents) ||
      run.talents.length !== 12 ||
      run.talents.some((v) => v !== 0 && v !== 1) ||
      !Number.isInteger(run.seed) ||
      run.seed < 0 ||
      run.seed > 0xffffffff ||
      !Number.isInteger(run.ticks) ||
      run.ticks < 0 ||
      run.ticks > maxReplayTicks ||
      !Array.isArray(run.actions) ||
      run.actions.length > run.ticks * 2
    )
      return false;
    // Reject malformed journals before paying for a long simulation.
    // A tick can contain several upgrades followed by at most one cast.
    let earliest = 0;
    for (const action of run.actions) {
      if (!Number.isSafeInteger(action) || action < earliest) return false;
      const tick = Math.floor(action / width);
      earliest = (tick + Number(action % width < casts)) * width;
      if (earliest > run.ticks * width) return false;
    }
    reset(run.seed, run.talents);
    let i = 0;
    while (data[5]) {
      const tick = data[0],
        a = run.actions[i];
      const due = Math.floor(a / width) === tick;
      if (due && a % width >= casts) {
        if (!choose((a % width) - casts)) return false;
        i++;
      } else if (tick === run.ticks) return i === run.actions.length;
      else {
        advance(due ? a % width : -1);
        if (due) i++;
      }
    }
    return false;
  }
  function read() {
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
  return { reset, startTrial, advance, choose, read, save, restore };
}
export type State = ReturnType<ReturnType<typeof battle>["read"]>;
