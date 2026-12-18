// One WebAssembly instance per run. Rebuild a checkpoint from the seed and
// player input journal so the next encounter, upgrades and criticals agree.
export const fps = 30,
  gate = 8400;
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
} as const;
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
} as const;
export type Run = {
  version: 4;
  talents: number[];
  seed: number;
  ticks: number;
  actions: number[];
};
type Engine = {
  memory: WebAssembly.Memory;
  reset(seed: number, talents: number): number;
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
  return e.hp % (e.maxHp / 3) !== 1 || (skill === 1 && e.tell > 0);
}
export function canCast(
  s: Pick<State, "enemies" | "hp" | "cooldown">,
  skill: number,
) {
  if (s.hp <= 0 || s.cooldown[skill] !== 0) return false;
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
const header = 35,
  stride = 19,
  eventOffset = header + 20 * stride;
export function battle(bytes: Uint8Array<ArrayBuffer>) {
  const engine = new WebAssembly.Instance(new WebAssembly.Module(bytes))
    .exports as unknown as Engine;
  let data: Int32Array<ArrayBuffer>,
    seed: number,
    actions: number[],
    talents: number[];
  function reset(next: number, ranks: readonly number[] = []) {
    talents = Array.from({ length: 12 }, (_, i) => Number(ranks[i] === 1));
    const mask = talents.reduce((bits, v, i) => bits | (v << i), 0);
    seed = next >>> 0;
    actions = [];
    data = new Int32Array(
      engine.memory.buffer,
      engine.reset(seed, mask),
      eventOffset + 1 + 128 * 5,
    );
  }
  reset(1);
  function advance(skill = -1) {
    if (!data[5]) return;
    if (!Number.isInteger(skill) || skill < 0 || skill > 3) skill = -1;
    if (skill >= 0) actions.push(data[0] * 10 + skill);
    engine.step(skill);
  }
  function choose(i: number) {
    if (!data[5] || !data[14] || !Number.isInteger(i) || i < 0 || i > 2) return;
    actions.push(data[0] * 10 + 4 + i);
    engine.grant(i);
  }
  function save(): Run {
    return {
      version: 4,
      talents: talents.slice(),
      seed,
      ticks: data[0],
      actions: actions.slice(),
    };
  }
  function restore(run?: Run) {
    if (
      !run ||
      run.version !== 4 ||
      !Array.isArray(run.talents) ||
      run.talents.length !== 12 ||
      run.talents.some((v) => v !== 0 && v !== 1) ||
      !Number.isInteger(run.seed) ||
      !Number.isInteger(run.ticks) ||
      run.ticks < 0 ||
      run.ticks > 108000 ||
      !Array.isArray(run.actions) ||
      run.actions.length > run.ticks * 2
    )
      return false;
    reset(run.seed, run.talents);
    let i = 0;
    while (data[5]) {
      const tick = data[0],
        a = run.actions[i];
      if (
        i < run.actions.length &&
        (!Number.isInteger(a) || a < tick * 10 || a % 10 > 6)
      )
        return false;
      const due = Math.floor(a / 10) === tick;
      if (due && a % 10 >= 4) {
        if (!data[14]) return false;
        choose((a % 10) - 4);
        i++;
      } else if (tick === run.ticks) return i === run.actions.length;
      else {
        advance(due ? a % 10 : -1);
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
      choices: data.slice(23, 26),
      ranks: data.slice(26, 35),
      enemies,
      effects,
    };
  }
  return { reset, advance, choose, read, save, restore };
}
export type State = ReturnType<ReturnType<typeof battle>["read"]>;
