import { fx, move, type Enemy, type Effect, type State } from "./sim.ts";

// The banner and spell bar share one suggestion. The first blow of a double
// attack can be cancelled with a specific skill, even if guard is already up.
type Cue = { message: string; action?: string; slot?: number };
type Combat = Pick<
  State,
  "hp" | "maxHp" | "cooldown" | "enemies" | "shield" | "dash"
>;
export const moves = [
  "",
  "Slash",
  "Pounce",
  "Slam",
  "Spirit orb",
  "Fire wave",
  "Rush",
  "Volley",
];
export function chainStopped(chain: number, effects: Effect[], dash = 0) {
  return effects.some((e) => {
    if (Math.abs(e.target) !== 6) return false;
    if (chain === 2) return e.kind === fx.parry;
    if (chain === 4) return e.kind === fx.reflect;
    // Evade is awarded only once per Dash. An escort can use that reward
    // first, but every dodged hit still triggers a riposte against its attacker.
    return (
      chain === 1 &&
      (e.kind === fx.evade || (dash > 0 && e.kind === fx.riposte))
    );
  });
}
export function promptFor(s: Combat, boss?: Enemy): Cue {
  const [dash, tide, bolt, bloom] = s.cooldown;
  const wet = s.enemies.some((e) => e.soaked && e.x <= 665);
  if (boss?.tell) {
    const blocks = s.shield > boss.tell,
      dodges = s.dash > boss.tell;
    const shot =
      boss.move === move.wave ||
      boss.move === move.orb ||
      boss.move === move.volley;
    if (boss.chain === 2 && tide <= boss.tell)
      return tide
        ? { message: "Ready Tide" }
        : { message: "Tide stops both", action: "Parry ×2", slot: 1 };
    if (boss.chain === 4 && !dodges) {
      if (blocks) return { message: "Reflecting both" };
      if (bloom <= boss.tell)
        return bloom
          ? { message: "Ready Bloom" }
          : { message: "Bloom stops both", action: "Reflect ×2", slot: 3 };
    }
    if (boss.chain === 1) {
      if (dodges) return { message: "Dodging both" };
      if (dash <= boss.tell)
        return !dash && boss.tell <= 15
          ? { message: "Dash now", action: "Dodge ×2", slot: 0 }
          : { message: "Time Dash for both" };
    }
    // When the ideal counter is unavailable, teach the fallback for hit one.
    if (blocks || dodges)
      return {
        message: boss.chain
          ? "First hit blocked"
          : dodges
            ? "Dodging"
            : "Shielded",
      };
    if (!tide)
      return {
        message: boss.chain ? "Tide for first hit" : "Tide to interrupt",
        action: "Parry",
        slot: 1,
      };
    if (shot && !bloom)
      return {
        message: boss.chain ? "Bloom for first hit" : "Bloom to reflect",
        action: "Reflect",
        slot: 3,
      };
    if (!dash && boss.tell <= 15)
      return { message: "Dash now", action: "Dodge", slot: 0 };
    if (dash <= boss.tell) return { message: "Time your dash" };
    if (!bloom)
      return {
        message: boss.chain ? "Bloom for first hit" : "Bloom to guard",
        action: "Block",
        slot: 3,
      };
    return { message: "No counter ready" };
  }
  if (boss?.open) {
    if (!bolt)
      return {
        message: "Strike with Bolt",
        action: wet ? "Combo" : "Strike",
        slot: 2,
      };
    if (!dash) return { message: "Dash to strike", action: "Strike", slot: 0 };
    return { message: "Riposte" };
  }
  const seals = boss ? Math.ceil((3 * boss.hp) / boss.maxHp) : 0;
  const message = seals + (seals === 1 ? " seal left" : " seals left");
  if (s.hp < s.maxHp * 0.42 && !bloom)
    return { message, action: "Heal", slot: 3 };
  if (!boss && wet && !bolt) return { message, action: "Combo", slot: 2 };
  return { message };
}
