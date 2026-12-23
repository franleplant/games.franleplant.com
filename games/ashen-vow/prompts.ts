import {
  canTarget,
  moveNames,
  type Enemy,
  type Effect,
  type State,
} from "./sim.ts";
import * as wasm from "./wasm.ts";

// The banner and spell bar share one suggestion. The first blow of a double
// attack can be cancelled with a specific skill, even if guard is already up.
export type Cue = {
  message: string;
  action?: string;
  slot?: number;
  wait?: boolean;
  foe?: number;
};
type Combat = Pick<
  State,
  | "hp"
  | "maxHp"
  | "cooldown"
  | "enemies"
  | "shield"
  | "dash"
  | "swing"
  | "combo"
  | "level"
  | "ranks"
  | "charge"
  | "fury"
  | "storm"
  | "frost"
> &
  Partial<
    Pick<
      State,
      | "rattled"
      | "guard"
      | "brace"
      | "omen"
      | "omenAnswer"
      | "edge"
      | "rest"
      | "calls"
      | "doom"
      | "foxSlot"
      | "foxTicks"
    >
  >;

wasm.ensureWasm();
export const moves = moveNames.map((_, id) => wasm.moveName(id)!);
export const reactions = {
  resonance: wasm.reaction("resonance")!,
  blink: wasm.reaction("blink")!,
  overload: wasm.reaction("overload")!,
  blossom: wasm.reaction("blossom")!,
  seal: wasm.reaction("seal")!,
  early: wasm.reaction("early")!,
  late: wasm.reaction("late")!,
  slip: wasm.reaction("slip")!,
  stand: wasm.reaction("stand")!,
  stagger: wasm.reaction("stagger")!,
  wrong: wasm.reaction("wrong")!,
};

export function chainStopped(chain: number, effects: Effect[], dash = 0) {
  wasm.snapshot(effects)[11] = dash;
  return wasm.chainStopped(chain);
}

// Rust finds the encounter in the frame. For an explicit prompt, only
// expose the selected keeper or captain as a lead, preserving Bolt tie order.
function enemiesFrame(enemies: Enemy[], lead?: Enemy | null) {
  const data = wasm.snapshot();
  data.fill(0, wasm.header, wasm.eventOffset);
  let i = wasm.header;
  function write(e: Enemy) {
    if (i >= wasm.eventOffset) throw new RangeError("Too many enemies");
    const other = lead !== undefined && lead !== e;
    // A keeper omitted by the caller must still be targetable by Bolt
    // without counting toward pack size. Encode it as a non-leading escort.
    const escort = other && e.kind === 6;
    data.set(
      [
        e.id,
        escort ? 0 : e.kind,
        e.x,
        e.hp,
        e.maxHp,
        escort ? Number(canTarget(e, 2)) : e.tell,
        e.soaked,
        e.flash,
        e.stun,
        e.move,
        e.windup,
        e.open,
        e.retreat,
        e.leap,
        e.shot,
        e.chain,
        escort || (other && e.leader === e.id) ? -1 : e.leader,
        e.slot,
      ],
      i,
    );
    i += wasm.stride;
  }
  let found = false;
  for (const enemy of enemies) {
    if (lead && enemy.id === lead.id) {
      write(lead);
      found = true;
    } else write(enemy);
  }
  if (lead && !found) write(lead);
  return data;
}

export function encounter(enemies: Enemy[]) {
  enemiesFrame(enemies);
  const id = wasm.encounterId();
  return enemies.find((e) => e.id === id);
}

export function promptFor(s: Combat, boss?: Enemy): Cue {
  const data = enemiesFrame(s.enemies, boss ?? null);
  data.set([s.hp, s.maxHp, s.level], 5);
  data.set([s.shield, s.dash, s.swing, s.combo], 10);
  data.set(s.cooldown.subarray(0, 4), 15);
  data.set(s.ranks.subarray(0, 9), 26);
  data.set([s.charge, s.fury, s.frost, s.storm], 38);
  data[wasm.outcomeOffset + 2] = s.rattled ?? 0;
  data[wasm.outcomeOffset + 4] = s.guard ?? 0;
  data[wasm.outcomeOffset + 5] = s.brace ?? 0;
  data.set(
    [
      s.omen ?? 0,
      s.omenAnswer ?? 0,
      s.edge ?? 0,
      s.rest ?? 0,
      s.calls ?? 0,
      s.doom ?? 0,
    ],
    wasm.outcomeOffset + 8,
  );
  data.set([s.foxSlot ?? -1, s.foxTicks ?? 0], 42);
  const cue = wasm.promptFor();
  const { message, action, slot, wait, foe } = cue;
  cue.free();
  const result: Cue = { message };
  if (action !== undefined) result.action = action;
  if (slot !== undefined) result.slot = slot;
  if (wait !== undefined) result.wait = wait;
  if (foe !== undefined) result.foe = foe;
  return result;
}
