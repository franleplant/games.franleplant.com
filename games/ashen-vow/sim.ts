// One WebAssembly instance per run. Rebuild a checkpoint from the seed and
// player input journal so the next encounter, upgrades and criticals agree.
export const fps = 30,
  gate = 4320;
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
} as const;
export type Run = {
  version: 2;
  seed: number;
  ticks: number;
  actions: number[];
};
type Engine = {
  memory: WebAssembly.Memory;
  reset(seed: number): number;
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
};
export type Effect = {
  kind: number;
  x: number;
  target: number;
  damage: number;
  id: number;
};
const header = 35,
  stride = 9,
  eventOffset = header + 20 * stride;
export function battle(bytes: Uint8Array<ArrayBuffer>) {
  const engine = new WebAssembly.Instance(new WebAssembly.Module(bytes))
    .exports as unknown as Engine;
  let data: Int32Array<ArrayBuffer>, seed: number, actions: number[];
  function reset(next: number) {
    seed = next >>> 0;
    actions = [];
    data = new Int32Array(
      engine.memory.buffer,
      engine.reset(seed),
      eventOffset + 1 + 128 * 5,
    );
  }
  reset(1);
  function advance(skill = -1) {
    if (!data[5]) return;
    if (skill >= 0 && skill < 4) actions.push(data[0] * 10 + skill);
    engine.step(skill);
  }
  function choose(i: number) {
    if (!data[5] || !data[14] || !Number.isInteger(i) || i < 0 || i > 2) return;
    actions.push(data[0] * 10 + 4 + i);
    engine.grant(i);
  }
  function save(): Run {
    return { version: 2, seed, ticks: data[0], actions: actions.slice() };
  }
  function restore(run?: Run) {
    if (
      !run ||
      run.version !== 2 ||
      !Number.isInteger(run.seed) ||
      !Number.isInteger(run.ticks) ||
      run.ticks < 0 ||
      run.ticks > 108000 ||
      !Array.isArray(run.actions) ||
      run.actions.length > run.ticks * 2
    )
      return false;
    reset(run.seed);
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
