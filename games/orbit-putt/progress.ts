import { holes } from "./courses.ts";
export type RecordBook = {
  bests: number[];
  tokens: boolean[];
  style: number;
  muted: boolean;
};
export function load(json: string | null): RecordBook {
  let data;
  try {
    data = JSON.parse(json ?? "null");
  } catch {
    data = null;
  }
  return {
    bests: holes.map((_, i) => {
      const n = data?.bests?.[i];
      return Number.isSafeInteger(n) && n > 0 ? n : 0;
    }),
    tokens: holes.map((_, i) => !!data?.tokens?.[i]),
    style: Number.isSafeInteger(data?.style) ? data.style : 0,
    muted: !!data?.muted,
  };
}
export function merge(
  book: RecordBook,
  stored: RecordBook,
  changed?: "muted" | "style",
) {
  for (const [i, shots] of stored.bests.entries()) {
    if (shots) finish(book, i, shots, stored.tokens[i]);
  }
  return {
    ...book,
    muted: changed === "muted" ? book.muted : stored.muted,
    style: changed === "style" ? book.style : stored.style,
  };
}
export function stars(book: RecordBook, i: number) {
  const best = book.bests[i];
  return !best ? 0 : 1 + Number(best <= holes[i].par) + Number(book.tokens[i]);
}
export function total(book: RecordBook) {
  return holes.reduce((n, _, i) => n + stars(book, i), 0);
}
export function finish(
  book: RecordBook,
  i: number,
  shots: number,
  token: boolean,
) {
  const previous = book.bests[i];
  book.bests[i] = Math.min(previous || Infinity, shots);
  book.tokens[i] ||= token;
  return previous > shots;
}
