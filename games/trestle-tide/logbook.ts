import { type Bar, type Site, problem, total, same, routes } from "./routes.ts";

export type RecordBook = {
  bars: Bar[];
  winner?: Bar[];
  best?: number;
  freight?: number;
};
export type Book = {
  sites: Record<string, RecordBook>;
  paint: number;
  mute: boolean;
  last: number;
};
const storage = "trestle.tide.local.v1";
export function normalize(raw: Book | null): Book {
  const paint = raw?.paint ?? 0,
    last = raw?.last ?? 0;
  const book: Book = {
    sites: {},
    mute: raw?.mute === true,
    paint: Number.isInteger(paint) && paint >= 0 && paint < 5 ? paint : 0,
    last: Number.isInteger(last) && routes[last] ? last : 0,
  };
  if (!raw?.sites || typeof raw.sites !== "object") return book;
  const price = (n?: number) =>
    n != null && Number.isSafeInteger(n) && n >= 0 ? n : undefined;
  for (const [key, record] of Object.entries(raw.sites)) {
    if (!record || !/^(?:\d+|day[\d-]+|lab[\d_]+)$/.test(key)) continue;
    const bars = Array.isArray(record.bars) ? record.bars : [];
    const best = price(record.best);
    book.sites[key] = {
      bars,
      best,
      freight: best !== undefined ? price(record.freight) : undefined,
      winner: Array.isArray(record.winner) ? record.winner : undefined,
    };
  }
  return book;
}
export function load(): Book {
  try {
    return normalize(JSON.parse(localStorage.getItem(storage) ?? "null"));
  } catch {}
  return normalize(null);
}
export type Change = "mute" | "paint" | "last" | "design" | "crossing";

export function merge(book: Book, disk: Book, change: Change, key: string) {
  const sites = { ...disk.sites };
  if (change === "design" || change === "crossing") {
    const prior = sites[key];
    const current = book.sites[key];
    const best =
      (prior?.best ?? Infinity) < (current.best ?? Infinity) ? prior : current;
    const freight = Math.min(
      prior?.freight ?? Infinity,
      current.freight ?? Infinity,
    );
    sites[key] = {
      bars: change === "design" ? current.bars : (prior?.bars ?? current.bars),
      winner: best.winner,
      best: best.best,
      freight: Number.isFinite(freight) ? freight : undefined,
    };
  }
  return {
    sites,
    last: change === "last" ? book.last : disk.last,
    paint: change === "paint" ? book.paint : disk.paint,
    mute: change === "mute" ? book.mute : disk.mute,
  };
}
export function save(book: Book, change: Change, key: string) {
  try {
    const next = merge(book, load(), change, key);
    localStorage.setItem(storage, JSON.stringify(next));
    book.sites = next.sites;
    return true;
  } catch {
    return false;
  }
}
export function validDesign(site: Site, raw: Bar[] | undefined) {
  const next: Bar[] = [];
  if (Array.isArray(raw))
    for (const b of raw) if (b && !problem(site, b, next)) next.push(b);
  return next;
}
export function awards(s: Site, record?: RecordBook) {
  const ok = record?.best != null;
  return [ok, ok && record.best! <= s.par, record?.freight != null];
}
export class Design {
  bars: Bar[] = [];
  undo: Bar[][] = [];
  redo: Bar[][] = [];
  site: Site;
  constructor(site: Site, saved?: Bar[]) {
    this.site = site;
    this.bars = validDesign(site, saved);
  }
  get spent() {
    return total(this.bars);
  }
  get hint() {
    return this.site.plan.find(
      (b) => !this.bars.some((l) => same(b, l) && l.mat === b.mat),
    );
  }
  change(next: Bar[]) {
    this.undo.push(this.bars);
    if (this.undo.length > 160) this.undo.shift();
    this.bars = next;
    this.redo = [];
  }
  toggle(b: Bar) {
    const existing = this.bars.find((l) => same(l, b));
    if (existing?.mat === b.mat) {
      this.remove(existing);
      return "";
    }
    const rest = this.bars.filter((l) => l !== existing);
    const warning = problem(this.site, b, rest);
    if (warning) return warning;
    this.change([...rest, b]);
    return "";
  }
  remove(b: Bar) {
    this.change(this.bars.filter((l) => l !== b));
  }
  back() {
    if (!this.undo.length) return;
    this.redo.push(this.bars);
    this.bars = this.undo.pop()!;
  }
  forward() {
    if (!this.redo.length) return;
    this.undo.push(this.bars);
    this.bars = this.redo.pop()!;
  }
}
