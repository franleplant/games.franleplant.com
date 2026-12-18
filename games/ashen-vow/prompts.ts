import {
  fx,
  move,
  canCast,
  canTarget,
  fps,
  type Enemy,
  type Effect,
  type State,
} from "./sim.ts";

// The banner and spell bar share one suggestion. The first blow of a double
// attack can be cancelled with a specific skill, even if guard is already up.
export type Cue = {
  message: string;
  action?: string;
  slot?: number;
  wait?: boolean;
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
  "Skyfall",
  "Feint",
  "Pack leap",
  "Shield wall",
  "Lantern barrage",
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
export function encounter(enemies: Enemy[]) {
  return enemies.find((e) => e.kind === 6 || (e.leader === e.id && e.tell > 0));
}
const dashTicks = 15;
function waitFor(name: string, ticks: number): Cue {
  const seconds = (Math.ceil((ticks * 10) / fps) / 10).toFixed(1);
  return { message: name + " in " + seconds + "s", wait: true };
}
// Only light a counter that the next input can perform. Leave time to react
// when waiting for a cooldown, otherwise prefer a ready fallback instead.
function counter(
  s: Combat,
  lead: Enemy,
  slot: number,
  message: string,
  action: string,
): Cue | undefined {
  if ((slot === 1 || slot === 2) && !canTarget(lead, slot)) return;
  const delay = Math.max(
    s.cooldown[slot],
    slot === 0 ? lead.tell - dashTicks : 0,
  );
  if (delay > 0) {
    if (delay + 5 <= lead.tell)
      return waitFor(["Dash", "Tide", "Bolt", "Bloom"][slot], delay);
    return;
  }
  if (canCast(s, slot)) return { message, action, slot };
}
function formationCue(s: Combat, lead: Enemy): Cue {
  const blocks = s.shield > lead.tell,
    dodges = s.dash > lead.tell;
  let best: Cue | undefined;
  if (lead.move === move.howl) {
    if (dodges) return { message: "Dodging" };
    best = counter(s, lead, 0, "Dash now", "Dodge");
  } else if (lead.move === move.wall) {
    best = counter(s, lead, 1, "Break with Tide", "Break");
  } else if (lead.move === move.barrage) {
    if (blocks) return { message: "Reflecting" };
    if (lead.soaked && canCast(s, 2))
      best = counter(s, lead, 2, "Bolt now", "Combo");
    if (!best && canCast(s, 3))
      best = counter(s, lead, 3, "Bloom to reflect", "Reflect");
    if (!best && lead.soaked) best = counter(s, lead, 2, "Bolt now", "Combo");
    if (
      !best &&
      !lead.soaked &&
      lead.tell >= 2 &&
      s.cooldown[2] <= Math.max(1, lead.tell - 5) &&
      canTarget(lead, 2)
    ) {
      best = counter(s, lead, 1, "Tide then Bolt", "Soak");
    }
    best ??= counter(s, lead, 3, "Bloom to reflect", "Reflect");
  }
  if (best) return best;
  if (blocks || dodges) return { message: blocks ? "Shielded" : "Dodging" };
  return (
    counter(s, lead, 3, "Bloom to guard", "Block") ??
    counter(s, lead, 0, "Dash now", "Dodge") ?? { message: "No counter ready" }
  );
}
function bossWindup(s: Combat, boss: Enemy): Cue {
  const blocks = s.shield > boss.tell,
    dodges = s.dash > boss.tell;
  const shot =
    boss.move === move.wave ||
    boss.move === move.orb ||
    boss.move === move.volley ||
    boss.move === move.rain;
  let best: Cue | undefined;
  if (boss.chain === 2)
    best = counter(s, boss, 1, "Tide stops both", "Parry ×2");
  if (boss.chain === 4 && !dodges) {
    if (blocks) return { message: "Reflecting both" };
    best = counter(s, boss, 3, "Bloom stops both", "Reflect ×2");
  }
  if (boss.chain === 1) {
    if (dodges) return { message: "Dodging both" };
    best = counter(s, boss, 0, "Dash now", "Dodge ×2");
  }
  if (best) return best;
  if (blocks || dodges)
    return {
      message: boss.chain
        ? "First hit blocked"
        : dodges
          ? "Dodging"
          : "Shielded",
    };
  const tide = counter(
    s,
    boss,
    1,
    boss.chain ? "Tide for first hit" : "Tide to interrupt",
    "Parry",
  );
  const dash = counter(s, boss, 0, "Dash now", "Dodge");
  const bloom = counter(
    s,
    boss,
    3,
    boss.chain
      ? "Bloom for first hit"
      : shot
        ? "Bloom to reflect"
        : "Bloom to guard",
    shot ? "Reflect" : "Block",
  );
  if (!boss.chain && boss.move === move.feint && dash) return dash;
  if (!boss.chain && boss.move === move.rain && bloom) return bloom;
  // A fallback on a two-hit attack stops only the first blow.
  const options = shot ? [tide, bloom, dash] : [tide, dash, bloom];
  return (
    options.find((cue) => cue && !cue.wait) ??
    options.find(Boolean) ?? { message: "No counter ready" }
  );
}
// Run::cast uses max_by_key, so the last eligible enemy wins an HP tie.
function boltPrimary(enemies: Enemy[]) {
  let target: Enemy | undefined;
  for (const e of enemies)
    if (canTarget(e, 2) && (!target || e.hp >= target.hp)) target = e;
  return target;
}

// Mirror Run::sword and Run::hit at the highest critical damage roll.
// Don't flash an input for a seal the next automatic riposte could break
// before the player can react. A Tide parry delays that swing for 17 ticks.
function imminentBreak(s: Combat, boss: Enemy) {
  const ticks = Math.max(1, s.swing, s.dash);
  if (ticks > 8 || ticks >= boss.open) return false;
  const power = 29 + 3 * (s.level - 1);
  const base = Math.floor((power * (100 + 28 * s.ranks[0])) / 100);
  const cut =
    s.combo === 2 ? Math.floor((base * (155 + 37 * s.ranks[3])) / 100) : base;
  const damage = Math.floor((Math.floor((cut * 5) / 4) * 105) / 100) * 2;
  return damage >= ((boss.hp - 1) % (boss.maxHp / 3)) + 1;
}

export function promptFor(s: Combat, boss?: Enemy): Cue {
  if (!s.hp) return { message: "" };
  if (boss?.leader && boss.tell) return formationCue(s, boss);
  if (boss?.tell) return bossWindup(s, boss);
  if (boss?.open) {
    if (boss.open < 6 || imminentBreak(s, boss)) return { message: "Riposte" };
    const wet = boss.soaked > 1;
    if (
      canCast(s, 2) &&
      canTarget(boss, 2) &&
      (wet || boltPrimary(s.enemies)?.id === boss.id)
    )
      return {
        message: "Strike with Bolt",
        action: wet ? "Combo" : "Strike",
        slot: 2,
      };
    if (canCast(s, 0) && canTarget(boss, 0))
      return { message: "Dash to strike", action: "Strike", slot: 0 };
    return { message: "Riposte" };
  }
  const seals = boss ? Math.ceil((3 * boss.hp) / boss.maxHp) : 0;
  const message = seals + (seals === 1 ? " seal left" : " seals left");
  if (s.hp < s.maxHp * 0.42 && canCast(s, 3))
    return { message, action: "Heal", slot: 3 };
  if (
    !boss &&
    canCast(s, 2) &&
    s.enemies.some((e) => e.soaked > 1 && canTarget(e, 2))
  )
    return { message, action: "Combo", slot: 2 };
  return { message };
}
