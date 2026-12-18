import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";
import { el, find } from "../../src/dom.ts";
import {
  chain,
  check,
  emptyRun,
  edit,
  evaluate,
  pairs,
  phrase,
  rating,
  stageLength,
  levels,
  nextHint,
  restore,
  stages,
  train,
} from "./network.ts";
import {
  challengeBoard,
  correction,
  newChallenge,
  restoreChallenge,
  scoreFix,
  shownPicks,
  type Glitch,
} from "./glitch.ts";
import { bot, expression, pixelArt, sprites } from "./sprites.ts";
import { logo, paintSky } from "./sky.ts";

const faces = {
  normal: pixelArt(bot),
  happy: expression("happy"),
  confused: expression("confused"),
  thinking: expression("thinking"),
};
const board = el("board");
const picker = find<HTMLDialogElement>("#picker");
const rules = find<HTMLDialogElement>("#rules");
const wires = find<SVGSVGElement>("#wires");
const portrait = matchMedia("(max-width:700px) and (min-height:501px), (max-width:559px)");
const reduced = matchMedia("(prefers-reduced-motion:reduce)");
const storageKey = "chain-of-thought-v1";
const two = (n: number) => String(n + 1).padStart(2, "0");
const button = (id: string) => find<HTMLButtonElement>("#" + id);

const challengeKey = "chain-of-thought-glitch-v1";
let challengeRaw: string | null = null;
let raw: string | null = null;
try {
  raw = localStorage.getItem(storageKey);
  challengeRaw = localStorage.getItem(challengeKey);
} catch {}
const progress = restore(raw);
let challenge = restoreChallenge(challengeRaw);
let glitch: Glitch | undefined;
let level = levels[progress.current];
let run = progress.runs[progress.current];
let predict = train(progress.best, progress.current);
let hint = -1;
let tested = 0;
let playing = false;
let tiles: HTMLElement[][];
let history: string[][] = [];

function save() {
  if (!glitch) progress.runs[progress.current] = run;
  try {
    localStorage.setItem(storageKey, JSON.stringify(progress));
    localStorage.setItem(challengeKey, JSON.stringify(challenge));
  } catch {}
}

function note(frequency: number, duration = 0.14, delay = 0) {
  if (!progress.sound) return;
  const audio = gameAudio();
  if (!audio) return;
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  const start = audio.currentTime + delay;
  tone.type = "triangle";
  tone.frequency.value = frequency;
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(0.145, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  tone.connect(gain).connect(gameOutput(audio));
  tone.start(start);
  tone.stop(start + duration);
}

function soundIcon() {
  button("sound").setAttribute("aria-pressed", String(progress.sound));
  find("#sound use").setAttribute("href", progress.sound ? "#loud" : "#quiet");
}

function stars(count: number) {
  return (
    '<span class="stars" aria-label="' +
    count +
    ' of 3 stars">' +
    [1, 2, 3]
      .map(
        (i) =>
          '<svg aria-hidden="true" class="' +
          (i <= count ? "earned" : "") +
          '"><use href="#star"/></svg>',
      )
      .join("") +
    "</span>"
  );
}

function won() {
  return run.checked && check(chain(level, run)).every(Boolean);
}

function say(title: string, message: string) {
  el("prompt").innerHTML = title;
  el("tip").textContent = message;
}

function glitchFeedback(board: Glitch) {
  const original = board.draft[board.fault].toUpperCase();
  const answer = board.route[board.fault + 1].toUpperCase();
  if (challenge.checked) {
    if (won())
      return say(
        '<span class="mint">Glitch fixed! +1</span>',
        "Replacing " + original + " with " + answer + " fixed the chain.",
      );
    return say(
      '<span class="wrong">' + (challenge.lives ? "Lost a heart" : "Game over") + "</span>",
      "Swap " +
        original +
        " for " +
        answer +
        ". " +
        (challenge.lives
          ? "Try the next chain."
          : "Score " + challenge.score + " · Best " + challenge.best),
    );
  }
  if (challenge.guess) {
    const changed = run.picks.indexOf(challenge.guess);
    return say(
      "Swap <b>" + board.draft[changed] + "</b> for <b class='peach'>" + challenge.guess + "</b>?",
      "Check your fix or try another swap.",
    );
  }
  say("One token is wrong!", "Pick its replacement. Check your fix to score a point.");
}

function feedback() {
  const words = chain(level, run);
  if (playing) return say("Running model…", "Checking each word pair.");
  if (glitch) return glitchFeedback(glitch);
  if (won()) {
    const complete = progress.best.every(Boolean);
    const recap = pairs(words).map(phrase).join(" · ");
    const score = progress.best.reduce((a, b) => a + b, 0);
    const message = complete
      ? "All " + levels.length + " solved! " + score + " of " + levels.length * 3 + " stars."
      : run.errors && run.hints
        ? "For three stars, solve on your first run without hints."
        : run.errors
          ? "Replay and pass on the first run for three stars."
          : run.hints
            ? "Replay without hints for three stars."
            : recap;
    return say(
      '<span class="mint">' +
        (complete ? "Training complete!" : "Chain learned!") +
        "</span> " +
        stars(rating(run)),
      message,
    );
  }
  if (hint !== -1) {
    const answer = level.route[hint + 1];
    return say(
      'Try <b class="peach">' + answer + "</b> in layer " + (hint + 1),
      run.checked && check(words).indexOf(false) > hint + 1
        ? "That earlier word leads to a dead end. Backtrack here."
        : "Follow the gold outline. " +
            (run.errors ? "One star is still in reach." : "Two stars are still in reach."),
    );
  }
  if (run.checked) {
    const results = check(words);
    const fail = results.indexOf(false);
    const count = results.filter(Boolean).length;
    return say(
      '<span class="wrong">' +
        count +
        "/" +
        results.length +
        " pairs</span> · <b>" +
        words[fail] +
        " + " +
        words[fail + 1] +
        "</b>",
      count === results.length - 1
        ? "One broken link. You may need to change an earlier word."
        : "I don’t recognize the red pairs. Swap a word and run again.",
    );
  }
  if (!run.picks.includes("")) {
    const results = check(words);
    const broken = run.testedPairs?.filter((pair, i) => pair && !results[i]).length;
    return broken
      ? say("Another link needs work", "Try a different word on a red link.")
      : say(
          "Ready to test your chain?",
          "Choose Run model to check all " + (words.length - 1) + " pairs.",
        );
  }
  const title =
    'Link <b class="mint">' + level.input + '</b> to <b class="peach">' + level.output + "</b>";
  const intro = progress.current === 0 && !run.picks.some(Boolean);
  const axis = portrait.matches ? "row" : "column";
  if (intro)
    return say(
      "Train me! " + title,
      "Pick one word per " + axis + ". Make pairs like STAR + FISH.",
    );
  for (const [i, options] of level.layers.entries()) {
    if (run.picks[i]) continue;
    const guesses = predict(words[i], options);
    if (guesses.length === 1) {
      const learned = (words[i] + " + " + guesses[0]).toUpperCase();
      return say(
        title,
        "✦ You taught me " + learned + ". Will it reach " + level.output.toUpperCase() + "?",
      );
    }
    if (guesses.length > 1)
      return say(
        title,
        "✦ Two predictions tied. Which one leads to " + level.output.toUpperCase() + "?",
      );
  }
  say(title, "Each neighboring pair must form a word or phrase.");
}

function buildBoard() {
  board.querySelectorAll(".layer").forEach((layer) => layer.remove());
  board.style.setProperty("--count", String(level.layers.length + 2));
  board.classList.toggle("long", level.layers.length > 3);
  const layers = [[level.input], ...level.layers, [level.output]];
  tiles = layers.map((options, index) => {
    const end = options.length === 1;
    const label = index ? "Output" : "Input";
    const group = document.createElement("div");
    group.className = end ? "layer end " + label.toLowerCase() : "layer";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", end ? label : "Layer " + index);
    board.append(group);
    return options.map((word) => {
      const tile = document.createElement(end ? "div" : "button");
      tile.className = "token";
      if (end) tile.innerHTML = '<span class="label">' + label + "</span>";
      else tile.onclick = () => select(index - 1, word);
      tile.append(pixelArt(sprites[word], 16), word);
      if (index > 0) tile.insertAdjacentHTML("beforeend", '<i class="port before"></i>');
      if (index < layers.length - 1)
        tile.insertAdjacentHTML("beforeend", '<i class="port after"></i>');
      group.append(tile);
      return tile;
    });
  });
}

function connect() {
  const vertical = portrait.matches;
  const words = chain(level, run);
  const answers = check(words);
  let background = "",
    active = "";
  for (let i = 0; i < tiles.length - 1; i++) {
    const next = tiles[i + 1];
    tiles[i].forEach((from, a) =>
      next.forEach((to, b) => {
        const start = i === 0 || level.layers[i - 1][a] === words[i];
        const end = next.length === 1 || level.layers[i][b] === words[i + 1];
        const chosen = start && end;
        const lead = start && !words[i + 1];
        const x = from.offsetLeft + from.offsetWidth * (vertical ? 0.5 : 1);
        const y = from.offsetTop + from.offsetHeight * (vertical ? 1 : 0.5);
        const u = to.offsetLeft + (vertical ? to.offsetWidth / 2 : 0);
        const v = to.offsetTop + (vertical ? 0 : to.offsetHeight / 2);
        const mid = vertical ? (y + v) / 2 : (x + u) / 2;
        const curve = vertical ? [x, mid, u, mid] : [mid, y, mid, v];
        const d = ' d="M' + x + " " + y + " C" + curve.join(" ") + " " + u + " " + v + '"/>';
        const verified = i < tested || run.testedPairs?.[i] === words[i] + " " + words[i + 1];
        const bad = verified && !answers[i];
        if (chosen) {
          active +=
            '<path class="wire active' + (bad ? " bad" : verified ? "" : " pending") + '"' + d;
          if (!bad) active += '<path class="spark"' + d;
          else {
            active +=
              '<g transform="translate(' +
              (x + u) / 2 +
              " " +
              (y + v) / 2 +
              ')"><circle r="9" fill="#ff769b"/><path d="M-3 -3L3 3M-3 3L3 -3" stroke="#240d30" stroke-width="2.5"/></g>';
          }
        } else {
          background += '<path class="wire' + (lead ? " predict" : "") + '"' + d;
          if (lead) background += '<path class="spark start"' + d;
        }
      }),
    );
  }
  wires.innerHTML = background + active;
}

function render() {
  const words = chain(level, run);
  const done = (glitch ? challenge.checked : won()) && !playing;
  const face = playing
    ? faces.thinking
    : run.checked
      ? won()
        ? faces.happy
        : faces.confused
      : faces.normal;
  if (el("byte").firstChild !== face) el("byte").replaceChildren(face);
  const links = check(words);
  const verified = pairs(words).map(
    (pair, i) => links[i] && (i < tested || run.testedPairs?.[i] === pair),
  );
  level.layers.forEach((options, i) => {
    const guesses = predict(words[i], options);
    tiles[i + 1].forEach((tile, j) => {
      const word = options[j];
      const chosen = run.picks[i] === word;
      const known = !glitch && !run.picks[i] && guesses.includes(word);
      const clue =
        (hint === i || (!!glitch && done && !won() && glitch.fault === i)) &&
        level.route[i + 1] === word;
      tile.classList.toggle("valid", chosen && verified[i] && verified[i + 1]);
      tile.classList.toggle("swap", !done && glitch?.draft[i] !== word && !!glitch && chosen);
      tile.classList.toggle("selected", chosen);
      tile.classList.toggle("known", known);
      tile.classList.toggle("hinted", clue);
      tile.setAttribute("aria-pressed", String(chosen));
      tile.setAttribute("aria-label", word + (clue ? ", hint" : known ? ", prediction" : ""));
      (tile as HTMLButtonElement).disabled = done || playing;
    });
  });
  button("hint").disabled = !!glitch || done || playing;
  button("hint").hidden = !!glitch || done;
  button("reset").disabled = playing || (!!glitch && !challenge.guess);
  button("reset").hidden = !!glitch && done;
  button("reset").setAttribute(
    "aria-label",
    glitch ? "Undo swap" : done ? "Replay level" : "Restart level",
  );
  button("reset").title = glitch ? "Undo swap (R)" : "Restart level (R)";
  find("#reset span").hidden = !!glitch || !done;
  button("choose").disabled = playing || !!glitch;
  button("mode").disabled = playing;
  button("choose").hidden = !!glitch;
  find("#mode use").setAttribute("href", glitch ? "#back" : "#bolt");
  find("#mode span").textContent = glitch ? "Campaign" : "Glitch Run";
  el("lives").hidden = el("score").hidden = !glitch;
  if (glitch) {
    el("lives").innerHTML =
      "Glitch Run " +
      [1, 2, 3]
        .map(
          (n) =>
            '<svg class="' + (n <= challenge.lives ? "full" : "") + '"><use href="#heart"/></svg>',
        )
        .join("");
    el("lives").setAttribute("aria-label", challenge.lives + " lives left");
    el("score").innerHTML =
      "Score <b>" + challenge.score + "</b><small>Best " + challenge.best + "</small>";
  }
  button("run").disabled = playing || (!!glitch && !challenge.guess && !done);
  button("run").classList.toggle(
    "ready",
    !playing && (done || (glitch ? !!challenge.guess : !run.picks.includes("") && !run.checked)),
  );
  const label = playing
    ? "Running…"
    : glitch
      ? !done
        ? "Check fix"
        : challenge.lives
          ? "Next glitch"
          : "New run"
      : done
        ? progress.current === levels.length - 1
          ? "Levels"
          : "Next level"
        : "Run model";
  find("#run span").textContent = label;
  button("run").title = label + " (Enter)";
  feedback();
  connect();
}

function load(index: number, reset = false) {
  glitch = undefined;
  challenge.active = false;
  predict = train(progress.best, index);
  progress.current = index;
  level = levels[index];
  run = reset ? emptyRun(level) : progress.runs[index];
  tested = run.checked ? level.route.length - 1 : 0;
  history = [];
  hint = -1;
  el("number").textContent = two(index);
  button("choose").setAttribute(
    "aria-label",
    "Level " + (index + 1) + " of " + levels.length + ", choose level",
  );
  buildBoard();
  render();
  save();
}

function change(picks: string[]) {
  hint = -1;
  tested = 0;
  run = edit(level, run, picks);
  render();
  save();
}
function loadChallenge() {
  challenge.active = true;
  glitch = challengeBoard(challenge);
  level = glitch;
  run = { ...emptyRun(level), picks: shownPicks(glitch, challenge), checked: challenge.checked };
  hint = -1;
  tested = challenge.checked ? level.route.length - 1 : 0;
  history = [];
  buildBoard();
  render();
  save();
}

function swap(word: string) {
  if (!glitch || challenge.checked || playing) return;
  challenge.guess = glitch.draft.includes(word) || challenge.guess === word ? "" : word;
  note(challenge.guess ? 523 : 220);
  run.picks = correction(glitch, challenge.guess);
  render();
  save();
}

function select(i: number, word: string) {
  if (glitch) return swap(word);
  if (playing || won()) return;
  history.push(run.picks);
  const picks = run.picks.slice();
  picks[i] = picks[i] === word ? "" : word;
  note(picks[i] ? [330, 392, 494, 587, 660][i] : 220);
  change(picks);
}

function animate(element: HTMLElement) {
  if (reduced.matches) return;
  element.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }],
    { duration: 300 },
  );
}

function celebrate() {
  if (reduced.matches) return;
  const origin = tiles.at(-1)![0];
  const colors = ["#ffb276", "#7bffda", "#ff82bc", "#ffdf61", "#bc97ff"];
  for (let i = 0; i < 32; i++) {
    const pixel = document.createElement("i");
    const theta = (Math.PI * 2 * i) / 32;
    const speed = 55 + Math.random() * 95;
    const x = Math.round(speed * Math.cos(theta));
    const y = Math.round(speed * Math.sin(theta)) - 65;
    pixel.className = "confetti";
    pixel.style.background = colors[i % colors.length];
    origin.append(pixel);
    pixel.animate(
      [
        { transform: "translate(0,0)" },
        { transform: "translate(" + x + "px," + y + "px) rotate(180deg)", opacity: 1, offset: 0.6 },
        { transform: "translate(" + x * 1.3 + "px," + (y + 60) + "px) rotate(360deg)", opacity: 0 },
      ],
      { easing: "ease-out", duration: 700 + Math.random() * 500 },
    ).onfinish = () => pixel.remove();
  }
}
async function submit() {
  if (playing) return;
  if (glitch && challenge.checked) {
    challenge = challenge.lives
      ? { ...challenge, round: challenge.round + 1, guess: "", checked: false }
      : newChallenge(challenge.best);
    loadChallenge();
    return;
  }
  if (glitch && !challenge.guess) return;
  if (won()) {
    if (progress.current === levels.length - 1) showLevels();
    else load(progress.current + 1);
    return;
  }
  const result = evaluate(level, run);
  if (!result) {
    const missing = run.picks.indexOf("");
    if (missing !== -1) {
      say(
        "Pick a word in layer " + (missing + 1),
        "Choose one token from every layer before running.",
      );
      tiles[missing + 1].forEach(animate);
    } else feedback();
    note(196);
    return;
  }
  playing = true;
  run = result.run;
  hint = -1;
  if (glitch) challenge = scoreFix(challenge, glitch);
  else if (result.stars) {
    progress.best[progress.current] = Math.max(progress.best[progress.current], result.stars);
  }
  save();
  render();
  for (const [i, correct] of result.links.entries()) {
    if (!reduced.matches) await new Promise((resolve) => setTimeout(resolve, 180));
    tested = i + 1;
    connect();
    note(correct ? [392, 494, 587, 740, 784, 988][i] : 127);
    const tile = level.layers[i]?.indexOf(run.picks[i]) ?? 0;
    animate(tiles[i + 1][tile]);
  }
  if (result.stars) {
    [659, 784, 988, 1318].forEach((pitch, i) => note(pitch, 0.4, 0.12 + i * 0.08));
    animate(el("byte"));
    celebrate();
  }
  if (glitch) run.picks = shownPicks(glitch, challenge);
  playing = false;
  render();
}

function showLevels() {
  const scores = progress.best;
  el("progress").textContent =
    scores.filter(Boolean).length +
    " of " +
    levels.length +
    " solved · " +
    scores.reduce((a, b) => a + b, 0) +
    " / " +
    scores.length * 3 +
    " stars";
  const list = el("levels");
  list.replaceChildren();
  stages.forEach((stage, j) => {
    const title = document.createElement("h3");
    title.textContent = stage;
    const group = document.createElement("div");
    group.className = "lessons";
    list.append(title, group);
    scores.slice(j * stageLength, (j + 1) * stageLength).forEach((score, k) => {
      const i = j * stageLength + k;
      const tile = document.createElement("button");
      tile.innerHTML = two(i) + stars(score);
      tile.setAttribute("aria-label", "Level " + (i + 1) + ", " + score + " stars");
      if (i === progress.current) tile.setAttribute("aria-current", "true");
      tile.onclick = () => {
        picker.close();
        const saved = progress.runs[i];
        load(i, saved.checked && check(chain(levels[i], saved)).every(Boolean));
        note(440);
      };
      group.append(tile);
    });
  });
  picker.showModal();
}

button("mode").onclick = () => {
  note(493);
  if (glitch) load(progress.current);
  else loadChallenge();
};
button("run").onclick = submit;
button("choose").onclick = showLevels;
button("reset").onclick = () => {
  if (glitch) return swap("");
  note(220);
  load(progress.current, true);
};
button("help").onclick = () => rules.showModal();
button("hint").onclick = () => {
  const index = nextHint(level, run);
  if (index === -1) {
    say("Ready to run!", "Your chain is complete. Choose Run model.");
    return;
  }
  if (hint !== index) run.hints++;
  hint = index;
  note(659);
  note(880, 0.18, 0.08);
  render();
  save();
};
button("sound").onclick = () => {
  progress.sound = !progress.sound;
  soundIcon();
  if (progress.sound) note(660);
  else releaseGameAudio();
  save();
};

function moveFocus(key: string) {
  const delta = ["ArrowRight", "ArrowDown"].includes(key) ? 1 : -1;
  const along = ["ArrowUp", "ArrowDown"].includes(key) === portrait.matches;
  let col = tiles.findIndex((layer) => layer.some((tile) => tile === document.activeElement));
  let row = tiles[col]?.findIndex((tile) => tile === document.activeElement) ?? 0;
  if (col < 1) col = Math.max(1, run.picks.indexOf("") + 1);
  else if (along) col = Math.min(tiles.length - 2, Math.max(1, col + delta));
  else row = (row + delta + 3) % 3;
  tiles[col][row].focus();
}

window.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.altKey || event.metaKey || rules.open || picker.open || playing)
    return;
  const key = event.key.toLowerCase();
  const active = document.activeElement;
  if (key.startsWith("arrow")) moveFocus(event.key);
  else if (event.repeat) return;
  else if (key === "enter" && (!active?.matches("a,button") || board.contains(active)))
    void submit();
  else if (key === "r") button("reset").click();
  else if (key === "h") button("hint").click();
  else if (key === "m") button("sound").click();
  else if (key === "?") button("help").click();
  else if ((key === "z" || key === "backspace") && !won()) {
    if (glitch) {
      event.preventDefault();
      swap("");
      return;
    }
    const prior = history.pop();
    if (prior) change(prior);
    else {
      const last = run.picks.findLastIndex(Boolean);
      if (last >= 0) change(run.picks.map((pick, i) => (i === last ? "" : pick)));
    }
  } else if (glitch && /^[123]$/.test(key)) {
    const col = tiles.findIndex((layer) => layer.some((tile) => tile === active));
    if (col > 0 && col <= level.layers.length)
      select(col - 1, level.layers[col - 1][Number(key) - 1]);
  } else if (/^[123]$/.test(key)) {
    const i = run.picks.indexOf("");
    if (i >= 0) {
      select(i, level.layers[i][Number(key) - 1]);
      if (!run.picks.includes("")) button("run").focus({ preventScroll: true });
    }
  } else return;
  event.preventDefault();
});

const sky = find<HTMLCanvasElement>("#sky");
logo(find<HTMLCanvasElement>("#logo"));
el("total").textContent = "/ " + levels.length;
soundIcon();
paintSky(sky);
if (challenge.active) loadChallenge();
else load(progress.current);
new ResizeObserver(connect).observe(board);
portrait.addEventListener("change", feedback);
window.addEventListener("resize", () => paintSky(sky));
