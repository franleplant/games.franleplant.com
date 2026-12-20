import { start, type Fight } from "./combat.ts";
import { duel } from "./ghost.ts";
import { duelHint, finishingCut } from "./rhythm.ts";

export const drills = [
  {
    name: "First guard",
    route: ["Parry", "Cut", "Cut", "Cut"],
    goal: "Break her guard and land three quick cuts.",
  },
  {
    name: "Crosscut",
    route: ["Parry", "Hold", "Release"],
    goal: "Break her guard, then release a heavy cut as the blades meet.",
  },
  {
    name: "Meteor",
    route: ["Parry", "Cut", "Cut", "Rise", "Dive"],
    goal: "Launch after two cuts. Hold on the way up and release at the crest.",
  },
  {
    name: "Reversal",
    route: ["Cut", "Wait", "Reverse"],
    goal: "Turn a replay against your enemies by dashing as its ring closes.",
  },
] as const;
export const tempos = ["Guided", "70%", "Full speed"] as const;
export type Tempo = (typeof tempos)[number];
export type Result = { pass: boolean; title: string; advice: string };

// One key per lesson. An older tab cannot replace a faster run on another
// drill, and these marks never touch the campaign or competitive records.
export class PracticeRecord {
  private marks = new Map<number, Tempo>();
  private storage?: Pick<Storage, "getItem" | "setItem">;
  sessionOnly = false;
  constructor(open = (): Pick<Storage, "getItem" | "setItem"> => localStorage) {
    try {
      this.storage = open();
      for (const index of drills.keys()) this.read(index);
    } catch {
      this.sessionOnly = true;
    }
  }
  private key(index: number) {
    return "cot:practice:v1:" + index;
  }
  private read(index: number) {
    const value = this.storage?.getItem(this.key(index));
    const pace = tempos.find((choice) => choice === value);
    if (pace && this.faster(index, pace)) this.marks.set(index, pace);
  }
  private faster(index: number, pace: Tempo) {
    const best = this.best(index);
    return !best || tempos.indexOf(pace) > tempos.indexOf(best);
  }
  get size() {
    return this.marks.size;
  }
  best(index: number) {
    return this.marks.get(index);
  }
  record(drill: Practice) {
    if (!drill.outcome?.pass) return;
    const { index, pace } = drill;
    try {
      this.read(index);
      if (!this.faster(index, pace)) return;
      this.storage?.setItem(this.key(index), pace);
    } catch {
      this.sessionOnly = true;
    }
    if (this.faster(index, pace)) this.marks.set(index, pace);
  }
}

// Each drill gets a fresh, standard-health fight. Neither the campaign
// nor a ghost run is passed into this object, even to set up a retry.
export class Practice {
  index: number;
  tempo: Tempo;
  private slowest: Tempo = "Full speed";
  get pace() {
    return this.slowest;
  }
  outcome?: Result;
  private airborne = false;
  private early = false;
  private leftTrail = false;
  private jumped = false;
  private closed = false;
  private hold = 0;

  constructor(index: number, tempo: Tempo = "Guided") {
    this.index = index;
    this.tempo = tempo;
  }
  get lesson() {
    return drills[this.index];
  }
  setup() {
    if (this.index === 1 || this.index === 2) return duel(0, false);
    return { ...start(false, false, 4223), practice: true, stage: this.index === 3 ? 2 : 0 };
  }
  // A step is complete on contact. A buffered key can still be lost if
  // the opponent closes their guard before the blade reaches them.
  progress(f: Fight) {
    if (this.outcome?.pass) return this.lesson.route.length;
    if (this.index === 3) {
      const e = f.echoes[0];
      return !e ? 0 : e.counter ? 3 : f.canReverse(e) ? 2 : 1;
    }
    if (!f.parries) return 0;
    if (this.index === 1) return f.crosscut ? 3 : f.drawReady ? 2 : 1;
    if (this.index === 2 && f.dash?.sky) return 4;
    return 1 + Math.min(f.combo, 2);
  }
  // Scale the complete simulation clock only. Identical thresholds still
  // drive both contact and cues. Guided slows further at the decision point.
  rate(f: Fight) {
    if (this.outcome) return 0.34;
    // Changing speed in Pause cannot upgrade a partly guided attempt.
    if (tempos.indexOf(this.tempo) < tempos.indexOf(this.slowest)) this.slowest = this.tempo;
    if (this.tempo === "Full speed") return 1;
    if (this.tempo === "70%") return 0.7;
    const timed =
      this.index === 3
        ? f.echoes.some((e) => f.canReverse(e))
        : f.canParry || f.drawReady || f.airInput?.ready || (this.index === 2 && f.canRise);
    return timed ? 0.24 : 0.6;
  }
  hint(f: Fight, touch: boolean, moving: boolean) {
    if (this.outcome) return this.outcome.title;
    const cut = touch ? "Cut" : "Space";
    if (this.index === 3) {
      const e = f.echoes[0];
      if (!e) return f.dash ? "" : "Tap " + cut + " to draw a trail";
      if (e.counter) return "Reversal caught";
      if (f.canReverse(e)) return touch ? "Tap Reverse now!" : "Shift  ·  Reverse now!";
      if (!f.inPath(e, f.hero)) return "Step back onto the trail";
      return "Stay on the trail  ·  Wait for Reverse";
    }
    if (!f.parries) {
      if (f.canParry) return touch ? "Tap Parry now!" : "F  ·  Parry now!";
      if (f.parryCooldown && !f.parryTime) return "Early  ·  Wait for Parry";
      return touch ? "Wait for the Parry sign" : "Press F when Parry appears";
    }
    if (this.index === 1 && !f.crosscut && f.drawTime < 0.09)
      return f.drawTime ? "Keep holding for Crosscut" : "Hold " + cut + " for Crosscut";
    if (this.index === 2 && f.canRise && moving)
      return touch ? "Let go of the stick, then tap Rise" : "Stop moving, then Shift to launch";
    return duelHint(f, touch) ?? "";
  }
  private assess(f: Fight): Result | undefined {
    const win = (title: string, advice: string) => ({ pass: true, title, advice });
    const retry = (title: string, advice: string) => ({ pass: false, title, advice });
    if (this.index === 3) {
      if (f.reversals)
        return win("Reversed", "You turned the replay back on its path and earned two links.");
      const echo = f.echoes[0];
      if (echo && !echo.counter) {
        if (f.dash?.id === 0) this.jumped = true;
        if (!f.inPath(echo, f.hero)) this.leftTrail = true;
        if (echo.fired || f.damageTaken) {
          if (this.jumped)
            return retry("Early dash", "Wait on the trail until Reverse appears, then dash.");
          if (this.leftTrail)
            return retry(
              "Off the trail",
              "Stand on the path of your last cut until Reverse appears.",
            );
          return retry(
            "Missed replay",
            "After one cut, wait for Reverse. Dash while the ring is white.",
          );
        }
      }
    } else {
      if (!f.parries && f.parryCooldown && !f.parryTime) this.early = true;
      if (f.damageTaken) {
        if (this.early)
          return retry("Early parry", "Watch the incoming blade. Press once when Parry appears.");
        return retry(
          "Missed parry",
          "Stay where you start. Wait for the Parry sign before attacking.",
        );
      }
      if (f.parries) {
        if (this.index === 0 && !f.rival && !f.crosscuts && !f.meteors)
          return win(
            "Guard broken",
            "Your parry opened a window for three cuts. Try a held strike next.",
          );
        if (this.index === 1 && f.crosscuts)
          return win(
            "Crosscut landed",
            "You matched the blades. Tap once before holding to power up the strike.",
          );
        if (this.index === 2 && f.meteors)
          return win(
            "Meteor landed",
            "You sliced on the way up and timed the dive. The hit returned your link.",
          );
        if (f.dash?.sky) {
          this.airborne = true;
          if (f.dash.sky.falling) this.closed = true;
          return;
        }
        if (this.airborne)
          return this.closed
            ? retry("Missed dive", "Hold as you launch. Release before the two blades separate.")
            : retry(
                "Light plunge",
                "Start holding as soon as you rise. Release when the two blades meet.",
              );
        if (f.message.startsWith("Too late"))
          return retry(
            "Held too long",
            "Release when the blades meet. You can also listen for the high chime.",
          );
        if (this.index === 1 && f.combo > 0 && !f.drawTime && !f.crosscut)
          return retry(
            "Early release",
            "That was a quick cut. Hold until the two blades meet, then release.",
          );
        if (this.index === 2 && finishingCut(f) && !f.crosscut)
          return retry(
            "One cut too many",
            "After two cuts, stop moving and use Rise instead of attacking again.",
          );
        if (f.crosscuts)
          return retry(
            "Heavy strike",
            "That was a Crosscut. Use short, separate taps to build the combo.",
          );
        if (!f.crossTarget && !f.dash)
          return retry(
            "Guard closed",
            "Start cutting as soon as you parry. Try Guided pace for more time.",
          );
      }
    }
    if (f.result !== "fight" || f.damageTaken || f.time >= 8)
      return retry("Try again", this.lesson.goal);
  }
  // Let the player see the landing, even at the fastest training pace.
  update(f: Fight, realSeconds: number) {
    if (!this.outcome) this.outcome = this.assess(f);
    if (!this.outcome) return;
    this.hold += realSeconds;
    if (this.hold >= 0.53) return this.outcome;
  }
}
