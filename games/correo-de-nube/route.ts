export const spanish = {
  apple: "manzana",
  banana: "banana",
  cookie: "galleta",
  ball: "pelota",
  kite: "barrilete",
  drum: "tambor",
  flower: "flor",
  leaf: "hoja",
  carrot: "zanahoria",
  boat: "barco",
  duck: "pato",
  fish: "pez",
  hat: "gorro",
  scarf: "bufanda",
  sock: "media",
  moon: "luna",
  star: "estrella",
  cloud: "nube",
} as const;
export type Word = keyof typeof spanish;
export type Language = "en" | "es";
export function prompt(word: Word, lang: Language) {
  return lang === "en" ? word : spanish[word];
}

export const routes = [
  {
    title: "La merienda",
    friend: "Lila",
    animal: "rabbit",
    words: ["apple", "banana", "cookie"],
  },
  {
    title: "La plaza",
    friend: "Bruno",
    animal: "bear",
    words: ["ball", "kite", "drum"],
  },
  {
    title: "La huerta",
    friend: "Milo",
    animal: "fox",
    words: ["flower", "leaf", "carrot"],
  },
  {
    title: "La laguna",
    friend: "Rita",
    animal: "frog",
    words: ["boat", "duck", "fish"],
  },
  {
    title: "Día de frío",
    friend: "Mora",
    animal: "cat",
    words: ["hat", "scarf", "sock"],
  },
  {
    title: "Dulces sueños",
    friend: "Pipo",
    animal: "panda",
    words: ["moon", "star", "cloud"],
  },
] as const satisfies readonly {
  title: string;
  friend: string;
  animal: string;
  words: readonly Word[];
}[];

export type Route = (typeof routes)[number];
export type Round = { target: Word; choices: Word[]; flying: boolean };
export function shuffled<T>(items: readonly T[], random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function positionAfter(previous: number, random: () => number) {
  const position = Math.floor(random() * 3);
  return position === previous
    ? (position + 1 + Math.floor(random() * 2)) % 3
    : position;
}

// The bonus flight shows every picture once and asks for one word from each visit.
export function surpriseFlight(random = Math.random): Round[] {
  const sets = shuffled(routes, random).map((r) =>
    shuffled<Word>(r.words, random),
  );
  const others = shuffled(
    sets.flatMap((group) => group.slice(1)),
    random,
  );
  let position = -1;
  return sets.map(([target], i) => {
    position = positionAfter(position, random);
    const choices = others.slice(2 * i, 2 * i + 2);
    choices.splice(position, 0, target);
    return { target, choices, flying: true };
  });
}

// First meet each picture. On the return flight, recognise it by ear.
export function journey(
  index: number,
  learned: number[],
  random = Math.random,
): Round[] {
  const route = routes[index];
  const known = learned.includes(index);
  const arrivals = known ? shuffled(route.words, random) : [...route.words];
  const flight = shuffled(arrivals, random);
  if (flight[0] === arrivals[2]) flight.push(flight.shift()!);
  const familiar: Word[] = learned
    .filter((i) => i !== index)
    .flatMap((i) => routes[i].words);
  let previous = -1;
  return [...arrivals, ...flight].map((target, i) => {
    let others = shuffled<Word>(
      route.words.filter((w) => w !== target),
      random,
    );
    // On repeat visits, mix in a souvenir from another route.
    if (known && familiar.length && i < 3)
      others[1] = familiar[Math.floor(random() * familiar.length)];
    const position = positionAfter(previous, random);
    previous = position;
    others.splice(position, 0, target);
    return { target, choices: others, flying: i >= 3 };
  });
}

export type Progress = { index: number; stamps: number[]; muted: boolean };
export function readProgress(raw: string | null): Progress {
  const blank = { index: 0, stamps: [], muted: false };
  try {
    const data = JSON.parse(raw ?? "null");
    const valid = (n: unknown): n is number =>
      typeof n === "number" &&
      Number.isInteger(n) &&
      n >= 0 &&
      n < routes.length;
    if (!data || !valid(data.index) || !Array.isArray(data.stamps))
      return blank;
    return {
      index: data.index,
      stamps: [...new Set<number>(data.stamps.filter(valid))],
      muted: data.muted === true,
    };
  } catch {
    return blank;
  }
}
// Keep the active round intact when a different tab has earned new stamps.
export function mergeProgress(
  local: Progress,
  stored: Progress,
  soundOnly: boolean,
): Progress {
  return {
    index: soundOnly ? stored.index : local.index,
    muted: soundOnly ? local.muted : stored.muted,
    stamps: [...new Set([...stored.stamps, ...local.stamps])],
  };
}

export function award({ index, stamps, muted }: Progress): Progress {
  const earned = [...new Set([...stamps, index])];
  let next = (index + 1) % routes.length;
  if (earned.length < routes.length)
    while (earned.includes(next)) next = (next + 1) % routes.length;
  return { index: next, stamps: earned, muted };
}
