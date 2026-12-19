// The approach begins after the last enemy has left the road. The clock is
// driven by combat ticks so pausing also holds the introduction in place.
import { gate, type State } from "./sim.ts";

export function portrait(id: number) {
  return (id % 3) * 50 + "% " + Math.floor(id / 3) * 50 + "%";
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
  if (!atRest) return;
  if (previous && previous.end > s.tick && (previous.victory || !defeated))
    return previous;
  if (defeated)
    return {
      stage: s.stage,
      keeper: s.bossId,
      victory: true,
      end: s.tick + 55,
    };
  if (s.travel >= gate - 328 && s.travel < gate)
    return {
      stage: s.stage,
      keeper: s.bossId,
      victory: false,
      end: s.tick + 51,
    };
}
