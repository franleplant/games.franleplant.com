import { bossNames, type State } from "./sim.ts";
import { portrait } from "./herald.ts";
import * as wasm from "./wasm.ts";

wasm.ensureWasm();
export const targets = bossNames.map(
  (_, id) => wasm.trialTarget(id)!,
) as unknown as readonly [11, 11, 10, 12, 11, 12, 13, 12, 12];
export const medals = Array.from({ length: 4 }, (_, id) => wasm.medalName(id)!);
export const goldGoal = (id: number) => wasm.goldGoal(id)!;
export const seconds = wasm.seconds;
export const award = wasm.award;

type Result = { time: number; medal: number };
function result(record: wasm.Record): Result {
  const { time, medal } = record;
  record.free();
  return { time, medal };
}

export function trialRecords(storage?: Pick<Storage, "getItem" | "setItem">) {
  const records = new wasm.TrialRecords(storage as Storage | undefined);
  function get(id: number) {
    const record = records.get(id);
    return record && result(record);
  }
  function record(id: number, { time, medal }: Result) {
    const best = records.record(id, time, medal);
    if (!best) throw new RangeError("Invalid trial result");
    return result(best);
  }
  return { get, record };
}

export function attempt(id: number) {
  const attempt = wasm.attempt(id);
  if (!attempt) throw new RangeError("Unknown gatekeeper");
  const run = {
    id,
    time: 0,
    hits: 0,
    victory: 0,
    medal: 0,
    step(s: Pick<State, "effects" | "travel" | "tick" | "hp">) {
      const data = wasm.snapshot(s.effects);
      data[0] = s.tick;
      data[2] = s.travel;
      data[5] = s.hp;
      attempt.step();
      run.time = attempt.time;
      run.hits = attempt.hits;
      run.victory = attempt.victory;
      run.medal = attempt.medal;
    },
  };
  attempts.set(run, attempt);
  return run;
}
export type Trial = ReturnType<typeof attempt>;
const attempts = new WeakMap<Trial, wasm.Attempt>();

function badge(medal: number) {
  return `<span class="trialMedal m${medal}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 1h5l2 5 2-5h5l-4 8H9z"/><circle cx="12" cy="15" r="7"/><path d="M12 11l3 4-3 4-3-4z" fill="#2d1612"/></svg></span>`;
}

function personalBest(best: Result) {
  return "Best " + seconds(best.time) + " · " + medals[best.medal];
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
    detail.innerHTML = `
      <div class="trialIllustration"></div><h3>${bossNames[id]}</h3>
      <p class="trialTip">${wasm.trialHint(id)}</p>
      <p class="trialGoal">${badge(3)}Gold · ${goldGoal(id)}</p>
      <p class="trialBest">${best ? personalBest(best) : "Fixed gear · Full charge"}</p>`;
  }

  function open() {
    let won = 0;
    list.forEach((b, id) => {
      const best = records.get(id);
      if (best) won++;
      b.innerHTML = `<span class="trialIcon"></span><span class="trialName">${bossNames[id]}</span>${best ? badge(best.medal) : ""}`;
      b.setAttribute(
        "aria-label",
        bossNames[id] + (best ? " · " + medals[best.medal] : ""),
      );
    });
    document.getElementById("wonTrials")!.textContent =
      won + " / " + list.length;
    choose(selected);
    box.showModal();
    list[selected].focus({ preventScroll: true });
  }
  box.onkeydown = (event) => {
    const next = wasm.trialSelection(selected, event.key);
    if (next !== undefined) {
      event.preventDefault();
      choose(next);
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
    return `<div class="trialResult" style="--face:${portrait(run.id)}">
      <span class="trialIcon"></span><div><strong>${bossNames[run.id]}</strong>
      <p>${seconds(run.time)} · ${hits}</p>
      ${best ? "<p>" + personalBest(best) + "</p>" : ""}
      </div>${clear ? badge(run.medal) : ""}
    </div><p class="trialTip">${attempts.get(run)!.tip()}</p>`;
  }
  return { open, summary, record: records.record, isOpen: () => box.open };
}
