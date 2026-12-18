import type { Course, Track } from "./curriculum.ts";
import type { Card, Pair } from "./vocabulary.ts";

export type Mode = "learn" | "match" | "exam";
export type RecordBook = Partial<
  Record<Track, Record<number, { learn?: boolean; match?: boolean; best?: number }>>
>;
export function stars(entry: NonNullable<RecordBook[Track]>[number] = {}) {
  return [!!entry.learn, !!entry.match, (entry.best ?? 0) >= 8];
}

export function shuffle<T>(items: T[], rand: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export type Question = { card: Card; reverse: boolean; options: Pair[]; correct: number };
export function question(
  card: Card,
  deck: Card[],
  rand: () => number,
  reverse = !!card.ko && rand() < 0.4,
): Question {
  // Keep the same three choices, even if the child changes language mid-answer.
  const key = reverse ? "prompt" : "answer";
  const alternatives =
    card.wrong ??
    shuffle(
      deck.filter((c) => c.ko && c !== card),
      rand,
    )
      .slice(0, 2)
      .map((c) => c[key]);
  const options = shuffle([card[key], ...alternatives], rand);
  return { card, reverse, options, correct: options.indexOf(card[key]) };
}
export function exam(course: Course, level: number, rand = Math.random): Question[] {
  const current = course[level].cards;
  const questions = shuffle(current, rand)
    .slice(0, level ? 8 : 10)
    .map((c) => question(c, current, rand));
  if (level) {
    const previous = course
      .slice(0, level)
      .flatMap((l) => l.cards.map((card) => ({ card, deck: l.cards })));
    const seen = new Set(current.map((c) => c.prompt[0]));
    for (const { card, deck } of shuffle(previous, rand)) {
      if (seen.has(card.prompt[0])) continue;
      seen.add(card.prompt[0]);
      questions.push(question(card, deck, rand));
      if (questions.length === 10) break;
    }
  }
  return shuffle(questions, rand);
}
export function matchRounds(deck: Card[], rand = Math.random) {
  const words = shuffle(
    deck.filter((c) => c.ko),
    rand,
  );
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half), words.slice(half)].map((cards) => {
    const ids = cards.map((_, i) => i);
    const order = shuffle(ids, rand);
    if (order.every((id, i) => id === i)) order.push(order.shift()!);
    return { cards, order };
  });
}
export function dictionary(course: Course) {
  const words = new Map<string, Card>();
  for (const { cards } of course) for (const c of cards) if (c.ko) words.set(c.ko, c);
  return [...words.values()].sort((a, b) => a.prompt[0].localeCompare(b.prompt[0], "en"));
}
function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f\s-]/g, "");
}
export function matches(card: Card, query: string) {
  return [card.prompt[0], ...card.answer, card.ko ?? ""].some((t) =>
    normalize(t).includes(normalize(query)),
  );
}

// A reload reproduces the same exam and pairs without saving any lesson text.
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function begin(mode: Mode) {
  return {
    mode,
    seed: Math.floor(Math.random() * 4294967296),
    page: 0,
    listen: false,
    pictures: undefined as boolean | undefined,
    shown: false,
    found: [] as number[],
    answers: [] as number[],
    retry: [] as number[],
    review: false,
    done: false,
  };
}
export type Run = ReturnType<typeof begin>;
export function missed(run: Run, questions: Question[]) {
  return questions.filter((q, i) => q.correct !== run.answers[i]);
}
export function score(run: Run, questions: Question[]) {
  return questions.length - missed(run, questions).length;
}
export function saveResult(
  book: RecordBook,
  track: Track,
  level: number,
  mode: Mode,
  points: number,
) {
  const entries = (book[track] ??= {});
  const entry = (entries[level] ??= {});
  if (mode === "exam") entry.best = Math.max(points, entry.best ?? 0);
  else entry[mode] = true;
}
