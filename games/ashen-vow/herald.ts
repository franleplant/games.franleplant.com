import type { State } from "./sim.ts";
import * as wasm from "./wasm.ts";

export function portrait(id: number) {
  wasm.ensureWasm();
  return wasm.portrait(id);
}

type Road = Pick<State, "stage" | "tick" | "travel" | "bossId">;
export type Entrance = {
  stage: number;
  keeper: number;
  victory: boolean;
  end: number;
};

export function herald(
  s: Road,
  previous: Entrance | undefined,
  atRest: boolean,
  defeated: boolean,
): Entrance | undefined {
  // Callers retain the previous snapshot and use identity to detect a change.
  if (
    atRest &&
    previous &&
    previous.end > s.tick &&
    (previous.victory || !defeated)
  )
    return previous;
  wasm.ensureWasm();
  const herald = new wasm.Herald();
  const next = herald.update(
    s.stage,
    s.tick,
    s.travel,
    s.bossId,
    atRest,
    defeated,
  );
  herald.free();
  if (!next) return;
  const { stage, keeper, victory, end } = next;
  next.free();
  return { stage, keeper, victory, end };
}
