import type { Fight } from "./combat.ts";

// Taps are quick cuts. Do not cover the sword with a timing cue for a tap.
// The input and the audio and visual cues all sample the simulation clock.
export const chargeVisible = (f: Fight) => f.drawTime > 0.088 && !f.feint.ready(f);

// Use one priority order for the button lights, the brush cue and the
// instruction. During evade recovery the player can still walk out.
export function primaryCue(f: Fight) {
  if (f.dash?.sky) return;
  if (f.danger) return f.recovery > 0 && !f.echoes.some((e) => f.canReverse(e)) ? "MOVE" : "DASH";
  if (f.canFlank && !f.dash && !f.buffered && !f.focus) return "FLANK";
  if (f.canParry) return "PARRY";
  if (f.canThrust) return "THRUST";
  if (chargeVisible(f)) return f.drawReady ? "RELEASE" : "HOLD";
  if (f.echoes.some((e) => f.canReverse(e))) return "REVERSE";
  if (f.feint.ready(f)) return "RIPOSTE";
  if (f.canRise && f.prediction !== "Meteor") return "RISE";
}

// A missed block also puts the rival in a short stun. Only a real
// interruption cancels the swing. Keep the health bar and advice in sync.
export function recovering(f: Fight) {
  const u = f.rival;
  return !!(u?.stun && u.swing && !f.fox && !f.throne);
}

// The next cut may already be in flight, buffered behind a lock or
// queued behind the previous strike. Feedback should follow the press.
function accepted(f: Fight, id: number) {
  const committed = (f.dash || f.buffered) && f.marks.length === 1 && f.marks[0] === id;
  return f.combo + Number(!!committed) + Number(f.hasQueuedCut);
}

export function finishingCut(f: Fight) {
  const u = f.crossTarget;
  return !!(
    u &&
    u.kind !== "coil" &&
    !f.airInput &&
    !f.holdingNext &&
    (f.crosscut || ((f.dash || f.buffered || f.hasQueuedCut) && accepted(f, u.id) >= 3))
  );
}

// The sides in this cue come from the actual entry point of the circuit.
// An early player can pre-aim, release on teal or switch to a gold parry.
function conductorHint(f: Fight, touch: boolean) {
  const w = f.storm;
  if (!w?.directed || !w.head.hp || w.exposed || f.dash || w.bite) return;
  const side = w.side;
  const hold = touch ? "Hold Cut" : "Hold Space";
  const aim = touch
    ? "slide " + (side ?? "to an orb")
    : side
      ? "aim " + side + (side === "left" ? " (A)" : " (D)")
      : "aim A or D";
  if (w.shielded) {
    // The bite locks on when the red circle appears. An earlier dodge
    // simply moves the circle and locks the button through most of it.
    if (w.anticipatingBite) return "Bite coming  ·  Wait for red";
    const left = w.interceptTime(f);
    if (w.groundable && !left)
      return f.recovery ? "Move clear!" : touch ? "Dash clear!" : "Shift to dash clear!";
    if (f.focus && f.marks.length) {
      if (w.lead && f.marks[0] !== w.lead.id) return "Wrong side  ·  Start " + side;
      if (!w.groundable) return "Keep holding for the beam";
      if (f.marks.length === 3 && f.marks[2] === w.head.id)
        return touch ? "Lift now for Overload!" : "Release now for Overload!";
      if (f.marks.includes(w.head.id)) return "Both orbs first  ·  Head last";
      return "Keep holding  ·  Link both to the head";
    }
    if (w.groundable && f.run.charge >= f.cost && !f.focus)
      return touch ? "Burst now or hold Cut and " + aim : "E to break or hold Space + " + aim;
    if (left > 0 && left < 0.52 && !f.marks.length)
      return touch ? "Parry on gold!" : "F on gold!";
    return hold + " + " + aim;
  }
  if (!side || f.marks.includes(w.head.id)) return;
  if (f.focus && f.marks.length && w.valid(f.marks.at(-1))) return "Keep holding for the head";
  return hold + " + " + aim;
}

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
    if (sky.held) return touch ? "Lift when the blades meet" : "Release when the blades meet";
    if (sky.slice) return "Tap " + cut + " on the flash or dash out";
    return "Hold " + cut + " for Meteor";
  }
  const rival = f.rival;
  const first = rival && !f.run.duel && !f.run.endless && !f.run.stage && f.wave === 1;
  const cue = primaryCue(f);
  if (cue === "MOVE") return touch ? "Slide out of red!" : "Move out of red!";
  if (cue === "DASH") return touch ? "Dash out of red!" : "Shift  /  Dash out of red!";
  if (cue === "FLANK")
    return f.backcut.side(f)
      ? "Tap " + cut + " to break her guard!"
      : "Open flank  ·  Tap " + cut + " now!";
  const dragon = f.storm;
  const blocked = rival && f.messageTime && f.message.startsWith("Blocked");
  if (cue === "PARRY" && f.pairedBlades && f.run.charge > 0 && !f.thrusting && !f.thrusts)
    return (touch ? "Parry" : "F") + " now, then " + cut + " to thrust";
  if (cue === "PARRY")
    return (blocked ? "Blocked  ·  " : "") + (touch ? "Parry now!" : "F  /  Parry now!");
  if (cue === "RIPOSTE") return "Tap " + cut + " now for Riposte!";
  if (f.dash?.backcut) return "";
  if (rival?.pursuit && rival.wind && !f.focus && !f.thrusting && !f.canThrust) {
    if (rival.pursuit === 2 && f.parryCooldown > 0.19) {
      if (f.parryTime) return "";
      return (f.parryAfterImpact ? "Missed" : "Early") + "  ·  Wait for the gold flash";
    }
    if (f.parryCooldown > rival.wind)
      return touch ? "Blade caught  ·  Slide aside!" : "Blade caught  ·  Move aside!";
    if (rival.pursuit === 2) return parry + " again on gold or step aside";
    return touch ? "Slide sideways or parry twice" : "Sidestep with WASD or parry twice";
  }
  if (rival?.crossed) {
    if (f.parryCooldown > rival.wind && f.parryCooldown > 0)
      return touch ? "Blade caught  ·  Slide aside!" : "Blade caught  ·  Move aside!";
    return "Stop cutting  ·  " + parry + " on gold";
  }
  if (f.feint.incoming && rival?.wind)
    return f.parryCooldown > 0.19 ? "Early  ·  Move off the line!" : "Feint  ·  " + parry + " on gold!";
  if (dragon && (f.dash || f.buffered)) return "";
  const circuit = conductorHint(f, touch);
  if (circuit) return circuit;
  if (cue === "THRUST") return "Tap " + cut + " to thrust  ·  2 links";
  if (f.thrusting) return "Thrust  ·  " + parry + " on gold to break guard";
  if (f.dash && f.canFlank && !f.holdingNext) return "";
  if (cue === "HOLD" || cue === "RELEASE") {
    if (f.drawReady) return touch ? "Lift now for Crosscut" : "Release Space for Crosscut";
    return touch
      ? "Slide to steer  ·  Lift on the flash"
      : "Steer with WASD  ·  Release on the flash";
  }
  // A timed reversal expires before the opening to punish a broken guard.
  if (cue === "REVERSE") return touch ? "Tap Reverse now!" : "Shift  ·  Reverse now!";
  if (f.crosscut || finishingCut(f)) return "";
  if (f.prediction === "Meteor" && f.combo === 2)
    return "Meteor guarded  ·  Hold " + cut + " for Crosscut";
  if (f.canRise) return (touch ? "Rise" : "Shift") + " to launch  ·  Hold " + cut + " in the air";
  if (f.messageTime && f.message === "Too late  ·  Recover!")
    return touch
      ? "Too late  ·  Lift when the blades meet"
      : "Too late  ·  Release when the blades meet";
  if (f.fox?.riposte && f.rival?.wind)
    return touch ? "Counter!  ·  Parry on gold" : "Counter!  ·  F on gold";
  if (recovering(f) && rival?.punished && !f.run.assist)
    return "Hit  ·  " + parry + " on the next gold flash";
  if (f.crossTarget && (!f.focus || f.drawTime)) {
    const taps = accepted(f, f.crossTarget.id);
    if (f.counterReady) {
      if (taps >= 2) return "Hold " + cut + " for a finishing Crosscut!";
      return "Tap " + cut + (taps === 1 ? " once" : " twice") + ", then hold for Crosscut";
    }
    if (dragon?.rage && !f.run.duel && !f.run.assist)
      return "Hold " + cut + " for a finishing Crosscut!";
    if (f.fox?.reading) return "She’ll counter  ·  Hold " + cut + " to Crosscut";
    if (f.prediction === "Meteor") return "Meteor guarded  ·  Finish with Crosscut";
    if (f.prediction === "Crosscut")
      return "Crosscut guarded  ·  Tap " + cut + (f.combo ? " again" : " twice");
    if (
      f.combo < 2 &&
      !f.meteors &&
      (f.fox || f.throne) &&
      rival &&
      rival.hp + f.combo > 4 &&
      (f.run.charge || f.mod(10))
    ) {
      if (taps > 2) return "";
      if (f.airInput)
        return f.airInput.held ? "Hold until the flash" : "Hold " + cut + " for Meteor";
      if (taps === 2) return touch ? "Wait for Rise, then tap it" : "Shift after the second hit";
      const launch = touch ? "Rise" : "Shift";
      return taps
        ? "Tap " + cut + " once more, then " + launch
        : "Tap " + cut + " twice, then " + launch + " to launch";
    }
    if (first) {
      if (f.focus || f.holdingNext || taps >= 3) return "";
      if (taps < 2 && rival.stun < (taps ? 0.44 : 0.75) * f.speed)
        return rival.stun > 0.14 * f.speed ? "Tap " + cut + " now!" : "";
      if (!taps)
        return f.feint.preview(f)
          ? "Tap " + cut + " once for Feint or three times"
          : "Tap " + cut + " three times!";
      if (taps === 1)
        return f.feint.preview(f) || f.feint.available(f)
          ? "Wait for Feint or tap " + cut + " twice more"
          : "Tap " + cut + " twice more";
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
  if (f.coveredSide) return "Flank on teal or " + parry + " on gold";
  if (blocked) return "Blocked  ·  " + parry + " on gold";
  // A pre-emptive guard can still catch an incoming blade. Don't call
  // a miss until its protection has actually expired.
  if (f.parryCooldown > 0.19 && !f.parryTime && !f.dash && !f.focus)
    return (rival.wind && !f.parryAfterImpact ? "Early" : "Missed") + "  ·  Wait for the gold flash";
  if (!f.fox && (f.focus || f.dash)) return;
  if (first && f.hero.hurt) return "Hit  ·  " + parry + " on the next gold flash";
  if (first && !f.damageTaken) return parry + " on gold, then tap " + cut + (f.run.assist ? " three times" : " once");
  if (!f.fox && !rival.wind) return parry + " on gold  ·  Tap " + cut + " to combo";
  if (f.fox?.retreat) return f.messageTime && f.crosscuts ? f.message : "";
  if (f.messageTime && f.message === "Parry again!") return "Watch for the next gold flash";
  if (rival.wind)
    return (touch ? "Tap beside her" : "Move with WASD") + " to flank  ·  " + parry + " on gold";
  return f.fox?.round
    ? "Draw her strike  ·  " + parry + " on gold"
    : cut + " to attack  ·  " + parry + " on gold";
}
