// The only mutable game state lives in Rust. Keep a compact journal of taps for
// checkpoints. Restoring it also restores the RNG, telegraphs and delayed impacts.
export type Run = {
  version: 1;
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

export const fps = 30;
export const waveTicks = 660;
const capacity = 56;
const header = 31;
const stride = 9;
const eventOffset = header + stride * capacity;
export type Enemy = {
  id: number;
  kind: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  windup: number;
  ice: number;
  flash: number;
};
export type Effect = {
  kind: number;
  angle: number;
  radius: number;
  value: number;
  target: number;
};

const radians = Math.PI / 180;
export function battle(bytes: Uint8Array<ArrayBuffer>) {
  const engine = new WebAssembly.Instance(new WebAssembly.Module(bytes))
    .exports as unknown as Engine;
  let seed = 1;
  let data: Int32Array<ArrayBuffer>;
  let actions: number[];
  function reset(next: number) {
    seed = next >>> 0;
    actions = [];
    const address = engine.reset(seed);
    data = new Int32Array(
      engine.memory.buffer,
      address,
      eventOffset + 1 + 256 * 5,
    );
  }
  reset(seed);

  function advance(skill = -1) {
    if (!data[4] || data[19] >= 0) return;
    if (skill >= 0 && skill < 4) actions.push(data[0] * 10 + skill);
    engine.step(skill);
  }
  function choose(slot: number) {
    if (slot < 0 || slot > 2 || data[19] < 0) return;
    actions.push(data[0] * 10 + 4 + slot);
    engine.grant(slot);
  }
  function save(): Run {
    return { version: 1, seed, ticks: data[0], actions: actions.slice() };
  }
  function restore(run?: Run) {
    if (
      !run ||
      run.version !== 1 ||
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
    while (true) {
      const tick = data[0];
      const action = run.actions[i];
      if (
        i < run.actions.length &&
        (!Number.isInteger(action) || action < tick * 10 || action % 10 > 6)
      )
        return false;
      const due = Math.floor(action / 10) === tick;
      if (due && action % 10 >= 4) {
        if (data[19] < 0) return false;
        choose((action % 10) - 4);
        i++;
      } else if (tick === run.ticks) {
        return i === run.actions.length && data[4] > 0;
      } else {
        if (data[19] >= 0 || !data[4]) return false;
        advance(due ? action % 10 : -1);
        if (due) i++;
      }
    }
  }
  function read() {
    const enemies: Enemy[] = [];
    for (let i = header; i < eventOffset; i += stride) {
      if (data[i + 4] <= 0) continue;
      enemies.push({
        id: data[i],
        kind: data[i + 1],
        angle: data[i + 2] * radians,
        radius: data[i + 3] / 10,
        hp: data[i + 4],
        maxHp: data[i + 5],
        windup: data[i + 6],
        ice: data[i + 7],
        flash: data[i + 8],
      });
    }
    const effects: Effect[] = [];
    for (let n = 0; n < data[eventOffset]; n++) {
      const i = eventOffset + 1 + n * 5;
      effects.push({
        kind: data[i],
        angle: data[i + 1] * radians,
        radius: data[i + 2] / 10,
        value: data[i + 3],
        target: data[i + 4],
      });
    }
    return {
      tick: data[0],
      wave: data[1],
      waveTime: data[2],
      kills: data[3],
      hp: data[4],
      maxHp: data[5],
      level: data[6],
      xp: data[7],
      goal: data[8],
      ward: data[9],
      facing: data[10] * radians,
      cooldown: data.slice(11, 15),
      duration: data.slice(15, 19),
      choices: data.slice(19, 22),
      ranks: data.slice(22, 31),
      enemies,
      effects,
    };
  }
  return { reset, advance, choose, read, save, restore };
}

export type State = ReturnType<ReturnType<typeof battle>["read"]>;
