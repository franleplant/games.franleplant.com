// Two rows of decoys flank each lesson. The final string places the answers
// from top to bottom (left to right on phones), independently in each layer.
const lessons = [
  ["star fish tank top hat", "ship bowl sun", "dust bell cat", "231"],
  ["moon light house boat yard", "rock shoe tree", "cake ball ship", "312"],
  ["rain coat pocket watch dog", "bow fish house", "cloud light star", "123"],
  ["fire fly paper clip board", "ball bell game", "house tree key", "321"],
  ["snow ball park bench press", "shoe box flower", "man light bell", "112"],
  ["key board game night light", "hole plant air", "ring fish sun", "233"],
  ["sea horse shoe box car", "star rock race", "shell moon boat", "131"],
  ["sun flower bed room key", "light ball board", "hat game house", "322"],

  ["book worm hole punch bowl cut", "club house plant pot", "light bulb flower paper", "1323"],
  ["moon light house cat fish bowl", "rock star ship yard", "cake pop corn punch", "2213"],
  ["dog house plant pot hole punch", "star fish bowl ball", "food light box key", "3122"],
  ["school bus stop light house key", "book worm game board", "yard sale fish room", "2321"],
  ["foot ball game board walk way", "print light house park", "bell room key air", "1332"],
  ["ice cream cheese cake pop corn", "box car park game", "light house fly star", "3211"],
  ["paper back pack horse shoe box", "clip board game light", "plane ball star fish", "2131"],
  ["night watch dog food chain mail", "light house boat air", "sky ball game board", "3132"],

  [
    "sun light house boat yard sale price",
    "flower pot hole punch bowl",
    "fish tank top hat game",
    "12321",
  ],
  [
    "snow ball game board room key ring",
    "man hole punch bowl cut",
    "shoe box car park bell",
    "23212",
  ],
  [
    "air port hole punch bowl game night",
    "ship yard sale price tag",
    "plane tree top hat school",
    "32131",
  ],
  [
    "tree top hat box car park bench",
    "house light bulb flower pot",
    "frog fish tank game board",
    "21233",
  ],
  [
    "water bed room key chain mail box",
    "park bench press sun hat",
    "plant food bowl game board",
    "13213",
  ],
  [
    "fire ball game night sky light bulb",
    "fly paper clip board walk",
    "house plant food chain flower",
    "31123",
  ],
  [
    "moon rock star fish bowl game board",
    "light house boat port sale",
    "cake pop corn dog key",
    "22312",
  ],
  [
    "night light house plant food chain reaction",
    "watch dog star fish tank",
    "sky rock ship yard gut",
    "13132",
  ],
];

export const stages = ["Pretraining", "Fine-tuning", "Evaluation"];

export const levels = lessons.map(([words, a, b, order]) => {
  const route = words.split(" ");
  const layers = route.slice(1, -1).map((word, index) => {
    const choices = [a.split(" ")[index], b.split(" ")[index]];
    choices.splice(Number(order[index]) - 1, 0, word);
    return choices;
  });
  return { route, layers, input: route[0], output: route.at(-1)! };
});
export type Level = (typeof levels)[number];

export function pairs(words: string[]) {
  return words.slice(1).map((word, i) => words[i] + " " + word);
}

// A shared phrase book also recognizes good links on paths that dead-end.
// Spaces between tokens stand for either a word boundary or a compound join.
const phrases = new Set([
  ...levels.flatMap(({ route }) => pairs(route)),
  "star dust",
  "star ship",
  "ship bell",
  "sun hat",
  "dust bowl",
  "ship yard",
  "moon cake",
  "tree house",
  "cake ball",
  "shoe tree",
  "rain bow",
  "rain cloud",
  "house dog",
  "fire house",
  "snow shoe",
  "snow man",
  "flower press",
  "key hole",
  "sea star",
  "sea shell",
  "race car",
  "ball room",
  "game room",
  "sun fish",
  "book club",
  "book light",
  "club house",
  "paper cut",
  "dog star",
  "school book",
  "school yard",
  "board game",
  "foot print",
  "air way",
  "park way",
  "ice box",
  "house fly",
  "paper plane",
  "back board",
  "air mail",
  "price tag",
  "air ship",
  "air plane",
  "tree frog",
  "frog fish",
  "water park",
  "water plant",
  "food bowl",
  "flower pot",
  "light box",
  "game park",
  "star light",
  "corn dog",
  "man hole",
  "bell ring",
  "school night",
  "yard game",
  "flower bulb",
  "gut reaction",
]);
export function check(words: string[]) {
  return pairs(words).map((pair) => phrases.has(pair));
}

export type Run = {
  picks: string[];
  errors: number;
  hints: number;
  checked: boolean;
};

export function emptyRun(level: Level): Run {
  return { picks: level.layers.map(() => ""), errors: 0, hints: 0, checked: false };
}

export function chain(level: Level, run: Run) {
  return [level.input, ...run.picks, level.output];
}

export function evaluate(level: Level, run: Run) {
  if (run.picks.includes("") || run.checked) return;
  const links = check(chain(level, run));
  const won = links.every(Boolean);
  const stars = won ? 1 + Number(!run.errors) + Number(!run.hints) : 0;
  return { links, stars, run: { ...run, checked: true, errors: run.errors + Number(!won) } };
}

export function nextHint(level: Level, run: Run) {
  return run.picks.findIndex((word, i) => word !== level.route[i + 1]);
}

// A tiny bigram model. Each solved example contributes once, even on replay.
// Show the most frequent previously learned successor among the available words.
export function train(best: number[]) {
  const weights = new Map<string, number>();
  levels.forEach(({ route }, i) => {
    if (!best[i]) return;
    for (const pair of pairs(route)) weights.set(pair, (weights.get(pair) ?? 0) + 1);
  });
  return (from: string, options: string[]) => {
    const counts = options.map((word) => weights.get(from + " " + word) ?? 0);
    const max = Math.max(...counts);
    return max ? options.filter((_, i) => counts[i] === max) : [];
  };
}

export type Progress = { current: number; best: number[]; runs: Run[]; sound: boolean };

function validRun(run: Run, level: Level) {
  return (
    Array.isArray(run?.picks) &&
    run.picks.length === level.layers.length &&
    level.layers.every((options, i) => run.picks[i] === "" || options.includes(run.picks[i])) &&
    [run.errors, run.hints].every((n) => Number.isSafeInteger(n) && n >= 0) &&
    typeof run.checked === "boolean" &&
    (!run.checked || !run.picks.includes(""))
  );
}

export function restore(raw?: string | null): Progress {
  let saved: Partial<Progress> | null = null;
  try {
    if (raw) saved = JSON.parse(raw);
  } catch {
    /* A broken save should never block play. */
  }
  const current = saved?.current;
  return {
    current: current !== undefined && Number.isInteger(current) && levels[current] ? current : 0,
    best: levels.map((_, i) => {
      const score = saved?.best?.[i];
      return score && [1, 2, 3].includes(score) ? score : 0;
    }),
    runs: levels.map((level, i) => {
      const run = saved?.runs?.[i];
      return run && validRun(run, level) ? run : emptyRun(level);
    }),
    sound: saved?.sound !== false,
  };
}
