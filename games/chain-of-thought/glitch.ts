import { check, levels, pairs, phrases, type Level } from "./network.ts";

export type Glitch = Level & { draft: string[]; fault: number };
export type Challenge = {
  seed: number;
  round: number;
  score: number;
  best: number;
  lives: number;
  active: boolean;
  guess: string;
  checked: boolean;
};

export function newChallenge(best = 0): Challenge {
  return {
    seed: Math.floor(Math.random() * 0x100000000),
    round: 0,
    score: 0,
    best,
    lives: 3,
    active: false,
    guess: "",
    checked: false,
  };
}

// Shuffle independently per deck and per board so a reload reproduces the
// exact chain, including its single hallucination and the order of the tiles.
function shuffle<T>(items: T[], seed: number) {
  for (let i = items.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 0x100000000) * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const vocabulary = [...new Set([...phrases].flatMap((pair) => pair.split(" ")))];
const decks = new Map<number, string[][]>();

// Missing from a small phrase book does not necessarily mean wrong. Only use
// reviewed mismatches for the one broken link that players must spot.
const mismatches = new Set([
  "air worm",
  "air pot",
  "ball corn",
  "bed house",
  "bell worm",
  "bell club",
  "board watch",
  "board sky",
  "board horse",
  "boat pot",
  "book dog",
  "book man",
  "bow pocket",
  "bowl key",
  "bowl school",
  "bowl reaction",
  "bowl mail",
  "box cheese",
  "bulb boat",
  "bulb cat",
  "bulb key",
  "bus star",
  "bus moon",
  "bus worm",
  "cake star",
  "cat punch",
  "cat dust",
  "chain hat",
  "chain shoe",
  "chain ice",
  "clip bowl",
  "clip yard",
  "clip bed",
  "cloud pocket",
  "club hole",
  "coat night",
  "cream moon",
  "cut night",
  "dog pot",
  "dust tank",
  "fire yard",
  "fire bowl",
  "fish tree",
  "fish yard",
  "fish bed",
  "flower game",
  "fly pot",
  "fly ring",
  "fly chain",
  "food hole",
  "food key",
  "foot bowl",
  "foot car",
  "frog hat",
  "game moon",
  "game sun",
  "game bench",
  "hat race",
  "hat bed",
  "hole reaction",
  "hole mail",
  "hole walk",
  "hole dust",
  "horse ice",
  "horse mail",
  "house frog",
  "house clip",
  "house hat",
  "key fish",
  "key pot",
  "key yard",
  "light dog",
  "mail race",
  "mail hole",
  "man park",
  "moon fire",
  "night corn",
  "night worm",
  "pack snow",
  "park watch",
  "park sky",
  "plane hole",
  "plant ring",
  "plant port",
  "pocket corn",
  "pot chain",
  "punch yard",
  "reaction box",
  "ring room",
  "ring walk",
  "rock sun",
  "room clip",
  "room bench",
  "room walk",
  "sea snow",
  "shell shoe",
  "ship bowl",
  "shoe park",
  "sky dog",
  "sky bulb",
  "sky flower",
  "snow car",
  "snow yard",
  "star punch",
  "star shoe",
  "stop flower",
  "stop worm",
  "sun club",
  "tank sun",
  "tank cut",
  "top mail",
  "tree car",
  "walk key",
  "watch bulb",
  "watch club",
  "watch tree",
  "way press",
  "way hole",
  "worm house",
  "yard worm",
]);

function faults(route: string[]) {
  const candidates: { index: number; word: string }[] = [];
  for (let i = 1; i < route.length - 1; i++) {
    for (const word of vocabulary) {
      if (route.includes(word)) continue;
      // The wrong token must still make sense on one side.
      const left = route[i - 1] + " " + word;
      const right = word + " " + route[i + 1];
      const broken = phrases.has(left) ? right : phrases.has(right) ? left : undefined;
      if (broken && mismatches.has(broken) && !phrases.has(broken))
        candidates.push({ index: i, word });
    }
  }
  return candidates;
}

function deck(length: number) {
  const cached = decks.get(length);
  if (cached) return cached;
  // Recombine the campaign's answers at shared words. Keep unusual decoy
  // phrases out of the answer pool, but recognize them when checking edits.
  const next = new Map<string, string[]>();
  for (const pair of new Set(levels.flatMap((level) => pairs(level.route)))) {
    const [from, to] = pair.split(" ");
    if (!next.has(from)) next.set(from, []);
    next.get(from)!.push(to);
  }
  let routes = [...next.keys()].map((word) => [word]);
  for (let i = 1; i < length; i++) {
    routes = routes.flatMap((route) =>
      (next.get(route.at(-1)!) ?? [])
        .filter((word) => !route.includes(word))
        .map((word) => [...route, word]),
    );
  }
  const playable = routes.filter((route) => faults(route).length > 0);
  decks.set(length, playable);
  return playable;
}

export function challengeBoard({ seed, round }: Pick<Challenge, "seed" | "round">): Glitch {
  const length = round < 3 ? 5 : round < 6 ? 6 : 7;
  const pool = deck(length);
  const route = shuffle([...pool], seed)[round % pool.length];
  const salt = seed ^ Math.imul(round + 1, 0x9e3779b9);
  const { index, word } = shuffle(faults(route), salt)[0];
  const prediction = route.slice();
  prediction[index] = word;
  const used = new Set([...route, word]);
  const layers = route.slice(1, -1).map((answer, i) => {
    const options = i + 1 === index ? [answer, word] : [answer];
    // For each extra choice, prefer a word that fits one neighbor. Exclude
    // any second repair, including a way to fix the other end of the break.
    const choices = shuffle(vocabulary.slice(), salt + i);
    const plausible: string[] = [],
      fallback: string[] = [];
    for (const option of choices) {
      if (used.has(option)) continue;
      const [left, right] = check([prediction[i], option, prediction[i + 2]]);
      if (left && right) continue;
      (left || right ? plausible : fallback).push(option);
    }
    for (const option of [...plausible, ...fallback]) {
      if (options.length === 3) break;
      options.push(option);
      used.add(option);
    }
    return shuffle(options, salt ^ Math.imul(i + 1, 0x85ebca6b));
  });
  return {
    route,
    layers,
    input: route[0],
    output: route.at(-1)!,
    draft: prediction.slice(1, -1),
    fault: index - 1,
  };
}

export function correction(board: Glitch, guess: string) {
  return board.draft.map((word, i) => (board.layers[i].includes(guess) ? guess : word));
}

// Once scored, restore the original prediction on a miss. The proposed
// repair then applies to the words visible on the board, even after reload.
export function shownPicks(board: Glitch, state: Challenge) {
  if (state.checked && state.guess !== board.route[board.fault + 1]) return board.draft.slice();
  return correction(board, state.guess);
}

export function scoreFix(state: Challenge, board: Glitch): Challenge {
  if (
    state.checked ||
    !state.lives ||
    !state.guess ||
    board.draft.includes(state.guess) ||
    !board.layers.some((options) => options.includes(state.guess))
  )
    return state;
  const correct = board.route[board.fault + 1] === state.guess;
  const score = state.score + Number(correct);
  return {
    ...state,
    score,
    best: Math.max(state.best, score),
    lives: state.lives - Number(!correct),
    checked: true,
  };
}

export function restoreChallenge(raw?: string | null): Challenge {
  try {
    const value: Challenge = JSON.parse(raw ?? "null");
    if (
      value &&
      [value.seed, value.round, value.score, value.best, value.lives].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ) &&
      value.seed < 0x100000000 &&
      value.lives <= 3 &&
      value.score <= value.best &&
      typeof value.checked === "boolean" &&
      typeof value.active === "boolean" &&
      value.score + 3 - value.lives === value.round + Number(value.checked) &&
      (value.checked || value.lives > 0) &&
      typeof value.guess === "string"
    ) {
      if (!value.guess && !value.checked) return value;
      const board = challengeBoard(value);
      if (board.layers.flat().includes(value.guess) && !board.draft.includes(value.guess))
        return value;
    }
  } catch {
    /* Discard a damaged challenge independently of campaign progress. */
  }
  return newChallenge();
}
