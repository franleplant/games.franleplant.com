import type { Fight } from "./combat.ts";

// Taps are quick cuts. Do not cover the sword with a timing cue for a tap.
// The input and the audio and visual cues all sample the simulation clock.
export const chargeVisible = (f: Fight) => f.drawTime > 0.088;

// These are contextual choices. A current threat takes priority over any
// explanation of the previous hit. Returning undefined leaves chain, memory,
// survival and Burst prompts in control.
export function duelHint(f: Fight, touch: boolean): string | undefined {
  const parry = touch ? "Parry" : "F";
  const cut = touch ? "Cut" : "Space";
  const sky = f.dash?.sky;
  if (sky) {
    if (sky.diving) return "";
    if (sky.ready) {
      if (!sky.sliced) return sky.held ? "Release to plunge" : "Tap " + cut + " now to plunge";
      return sky.held
        ? touch
          ? "Lift now for Meteor"
          : "Release Space for Meteor"
        : "Tap " + cut + " now for Meteor";
    }
    if (sky.held) return touch ? "Lift at the high chime" : "Release at the high chime";
    if (sky.slice) return "Tap " + cut + " at the chime or dash out";
    return "Hold " + cut + " for Meteor";
  }
  const rival = f.rival;
  const first = rival && !f.run.duel && !f.run.endless && !f.run.stage && f.wave === 1;
  if (f.danger) return touch ? "Dash out of red!" : "Shift  /  Dash out of red!";
  if (f.canFlank && !f.dash && !f.buffered && !f.focus)
    return "Open flank  ·  Tap " + cut + " now!";
  const dragon = f.storm;
  if (dragon && f.dash && (dragon.exposed || dragon.groundable))
    return dragon.exposed ? "Shield broken" : "";
  const blocked = rival && f.messageTime && f.message.startsWith("Blocked");
  if (f.canParry)
    return (blocked ? "Blocked  ·  " : "") + (touch ? "Parry now!" : "F  /  Parry now!");
  if (f.dash && f.canFlank && !f.holdingNext) return "";
  if (chargeVisible(f)) {
    if (f.drawReady) return touch ? "Lift now for Crosscut" : "Release Space for Crosscut";
    return touch
      ? "Slide to steer  ·  Lift on the chime"
      : "Steer with WASD  ·  Release on the chime";
  }
  // A timed reversal expires before the opening to punish a broken guard.
  if (f.echoes.some((echo) => f.canReverse(echo)))
    return touch ? "Tap Reverse now!" : "Shift  ·  Reverse now!";
  if (f.crosscut) return "";
  if (f.canRise) return (touch ? "Rise" : "Shift") + " to launch  ·  Hold " + cut + " in the air";
  if (f.messageTime && f.message === "Too late  ·  Recover!")
    return touch
      ? "Too late  ·  Lift when the blades meet"
      : "Too late  ·  Release when the blades meet";
  if (f.fox?.riposte && f.rival?.wind)
    return touch ? "Counter!  ·  Parry on gold" : "Counter!  ·  F on gold";
  if (f.crossTarget && (!f.focus || f.drawTime)) {
    if (f.counterReady) {
      if (f.combo === 2) return "Hold " + cut + " for a finishing Crosscut!";
      return "Tap " + cut + (f.combo === 1 ? " once" : " twice") + ", then hold for Crosscut";
    }
    if (dragon?.rage && !f.run.duel && !f.run.assist)
      return "Hold " + cut + " for a finishing Crosscut!";
    if (f.fox?.reading) return "She’ll counter  ·  Hold " + cut + " to Crosscut";
    if (
      f.combo < 2 &&
      !f.meteors &&
      (f.fox || f.throne) &&
      rival &&
      rival.hp + f.combo > 4 &&
      (f.run.charge || f.mod(10))
    ) {
      // Count accepted taps as well as hits. A second tap can be waiting
      // behind the first cut while the blades are still locked.
      const cutting = (f.dash || f.buffered) && f.marks[0] === rival.id;
      const taps = f.combo + Number(!!cutting) + Number(f.hasQueuedCut);
      if (taps > 2) return "";
      if (f.airInput)
        return f.airInput.held ? "Hold until the high chime" : "Hold " + cut + " for Meteor";
      if (taps === 2) return touch ? "Wait for Rise, then tap it" : "Shift after the second hit";
      const launch = touch ? "Rise" : "Shift";
      return taps
        ? "Tap " + cut + " once more, then " + launch
        : "Tap " + cut + " twice, then " + launch + " to launch";
    }
    if (first) {
      if (!f.combo) return "Guard broken  ·  Tap " + cut + " three times!";
      if (f.combo === 1) return "Tap " + cut + " twice more or hold for Crosscut";
      return "Tap " + cut + " to finish!";
    }
    if (f.messageTime > 0.62 && f.message.startsWith("Flanked"))
      return "Side hit!  ·  Hold " + cut + " for Crosscut";
    if (f.storm) return "Tap " + cut + " or hold for Crosscut";
    if (f.combo === 2) return "Tap " + cut + " to finish or hold for Crosscut";
    if (f.crosscuts > 0 && f.combo === 0) return "Tap " + cut + " first to power up Crosscut";
    return "Tap " + cut + " to combo  ·  Hold for Crosscut";
  }
  if (dragon?.groundable) {
    if (!f.focus) {
      if (f.run.charge >= f.cost)
        return touch ? "Link both orbs or Burst" : "Link both orbs or press E";
      return "Hold " + cut + " to link both orbs  ·  " + parry + " on gold";
    }
    const route = f.marks;
    if (route.includes(dragon.head.id))
      return route.length === 3 ? "Overload  ·  Release!" : "Both orbs first  ·  Head last";
    return "Hold " + cut + "  ·  Both orbs, then head";
  }
  if (f.judgement && !f.judgement.red)
    return touch ? "Dodge the thrust or parry on gold" : "Sidestep with WASD or press F on gold";
  if (!rival || f.fox?.leap) return;
  if (blocked) return "Blocked  ·  " + parry + " on gold";
  // A pre-emptive guard can still catch an incoming blade. Don't call
  // a miss until its protection has actually expired.
  if (f.parryCooldown > 0.19 && !f.parryTime && !f.dash && !f.focus)
    return (rival.wind ? "Early" : "Missed") + "  ·  Wait for the gold flash";
  if (!f.fox && (f.focus || f.dash)) return;
  if (first && !f.damageTaken) return parry + " on gold, then tap " + cut + " three times";
  if (!f.fox && !rival.wind) return parry + " on gold  ·  Tap " + cut + " to combo";
  if (f.fox?.retreat) return f.messageTime && f.crosscuts ? f.message : "";
  if (f.messageTime && f.message === "Parry again!") return "Watch for the next gold flash";
  if (rival.wind)
    return (touch ? "Tap beside her" : "Move with WASD") + " to flank  ·  " + parry + " on gold";
  return f.fox?.round
    ? "Draw her strike  ·  " + parry + " on gold"
    : cut + " to attack  ·  " + parry + " on gold";
}
