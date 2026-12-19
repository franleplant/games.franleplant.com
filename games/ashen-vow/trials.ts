import { bossNames, fps, fx, gate, type State } from "./sim.ts";
import { portrait } from "./herald.ts";

// Pars are in seconds of combat. The approach, hit stop and victory
// flourish never count. A faster wounded clear cannot erase a gold medal.
export const targets = [11, 11, 9, 11, 8, 11, 9, 8, 8] as const;
const hints = [
  "Freeze the first slam with Winter Seal. Cast Tide to shatter the guard.",
  "Freeze the first orb. Reflect the volley with Bloom and call the fox.",
  "Save Dash for the final lunge. A feint starts by stepping back.",
  "Parry the snare with Tide. Tap the fox to soak the wolf, then cast Bolt.",
  "Wait for the dive. A perfect Dash halves the wait for your next dodge.",
  "Reflect the first bell with Bloom. Save Winter Seal for the second seal.",
  "Parry Blizzard with Tide, strike with Bolt and reflect Skyfall with Bloom.",
  "Your last skill changes the mirror attack. Watch for the double counter.",
  "Reflect Eclipse with Bloom. Use the fox, then save Dash for the rush.",
];
export const medals = ["Unranked", "Bronze", "Silver", "Gold"];
export const goldGoal = (id: number) =>
  "No hits in " + targets[id] + "s or less";
export const seconds = (ticks: number) => (ticks / fps).toFixed(2) + "s";
export const award = (id: number, ticks: number, hits: number) =>
  1 + Number(ticks <= targets[id] * fps) + Number(hits === 0);

type Result = { time: number; medal: number };
export function trialRecords(storage?: Pick<Storage, "getItem" | "setItem">) {
  const cache = new Map<number, Result>();
  const key = (id: number) => "ash:trial:1:" + id;
  function get(id: number) {
    const current = cache.get(id);
    try {
      const item = storage?.getItem(key(id));
      if (!item) return current;
      const { time, medal } = JSON.parse(item);
      if (
        Number.isSafeInteger(time) &&
        time > 0 &&
        Number.isInteger(medal) &&
        medal >= 1 &&
        medal <= 3
      ) {
        cache.set(id, {
          time: Math.min(time, current?.time ?? Infinity),
          medal: Math.max(medal, current?.medal ?? 0),
        });
      }
    } catch {}
    return cache.get(id);
  }
  function record(id: number, result: Result) {
    const old = get(id);
    const best = {
      time: Math.min(result.time, old?.time ?? Infinity),
      medal: Math.max(result.medal, old?.medal ?? 0),
    };
    cache.set(id, best);
    try {
      storage?.setItem(key(id), JSON.stringify(best));
    } catch {}
    return best;
  }
  return { get, record };
}

export function attempt(id: number) {
  let start = -1;
  const run = {
    id,
    time: 0,
    hits: 0,
    victory: 0,
    medal: 0,
    step(s: Pick<State, "effects" | "travel" | "tick" | "hp">) {
      if (run.victory) return;
      if (s.travel < gate) return;
      if (start < 0) start = s.tick;
      run.time = s.tick - start;
      for (const e of s.effects) {
        if (e.kind === fx.hit && e.damage > 0) run.hits++;
        if (e.target === -6 && s.hp > 0) run.victory = s.tick;
      }
      if (run.victory) run.medal = award(id, run.time, run.hits);
    },
  };
  return run;
}
export type Trial = ReturnType<typeof attempt>;

function badge(medal: number) {
  return (
    '<span class="trialMedal m' +
    medal +
    '" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 1h5l2 5 2-5h5l-4 8H9z"/><circle cx="12" cy="15" r="7"/><path d="M12 11l3 4-3 4-3-4z" fill="#2d1612"/></svg></span>'
  );
}

export function trials(start: (run: Trial) => void) {
  let storage: Storage | undefined;
  try {
    storage = localStorage;
  } catch {}
  const records = trialRecords(storage);
  const box = document.getElementById("trials") as HTMLDialogElement;
  const roster = document.getElementById("trialRoster")!;
  const accept = document.getElementById("challenge") as HTMLButtonElement;
  const detail = document.getElementById("trialDetails")!;
  let selected = 0;
  const list = bossNames.map((_, id) => {
    const b = document.createElement("button");
    b.style.setProperty("--face", portrait(id));
    b.onclick = () => choose(id);
    roster.append(b);
    return b;
  });

  function choose(id: number) {
    selected = id;
    const best = records.get(id);
    list.forEach((b, i) => b.setAttribute("aria-pressed", String(i === id)));
    detail.style.setProperty("--face", portrait(id));
    detail.innerHTML =
      '<div class="trialIllustration"></div><h3>' +
      bossNames[id] +
      "</h3>" +
      '<p class="trialTip">' +
      hints[id] +
      "</p>" +
      '<p class="trialGoal">' +
      badge(3) +
      "Gold · " +
      goldGoal(id) +
      "</p>" +
      '<p class="trialBest">' +
      (best
        ? "Best " + seconds(best.time) + " · " + medals[best.medal]
        : "Fixed gear · Full charge") +
      "</p>";
  }

  function open() {
    let won = 0;
    list.forEach((b, id) => {
      const best = records.get(id);
      if (best) won++;
      b.innerHTML =
        '<span class="trialIcon"></span><span class="trialName">' +
        bossNames[id] +
        "</span>" +
        (best ? badge(best.medal) : "");
      b.setAttribute(
        "aria-label",
        bossNames[id] + (best ? " · " + medals[best.medal] : ""),
      );
    });
    document.getElementById("wonTrials")!.textContent = won + " / 9";
    choose(selected);
    box.showModal();
    list[selected].focus({ preventScroll: true });
  }
  box.onkeydown = (event) => {
    const moves: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: 3,
      ArrowUp: -3,
    };
    const shift = moves[event.key];
    if (shift) {
      event.preventDefault();
      choose((selected + shift + list.length) % list.length);
      list[selected].focus();
    } else if (
      event.key === "Enter" &&
      list[selected] === document.activeElement
    ) {
      event.preventDefault();
      accept.click();
    }
  };
  accept.onclick = () => {
    box.close();
    start(attempt(selected));
  };
  document.getElementById("trialClose")!.onclick = () => box.close();
  function summary(run: Trial) {
    const best = records.get(run.id);
    const clear = !!run.victory;
    const hits = run.hits + (run.hits === 1 ? " hit" : " hits");
    return (
      '<div class="trialResult" style="--face:' +
      portrait(run.id) +
      '">' +
      '<span class="trialIcon"></span><div><strong>' +
      bossNames[run.id] +
      "</strong>" +
      "<p>" +
      seconds(run.time) +
      " · " +
      hits +
      "</p>" +
      (best
        ? "<p>Best " + seconds(best.time) + " · " + medals[best.medal] + "</p>"
        : "") +
      "</div>" +
      (clear ? badge(run.medal) : "") +
      "</div>" +
      '<p class="trialTip">' +
      (clear
        ? run.medal === 3
          ? "Flawless · All three seals broken"
          : "Gold · " + goldGoal(run.id)
        : hints[run.id]) +
      "</p>"
    );
  }
  return { open, summary, record: records.record, isOpen: () => box.open };
}
