// Mastery persists across runs. The engine freezes a copy of the allocation
// when the run begins, so refunds never change the replay of an existing save.
const thresholds = [0, 30, 100, 260, 680, 1580, 3400, 6000];
const key = "ashen-vow:mastery:1";
const count = 12;
const maximumRuns = 32;
type Ledger = [seed: number, earned: number][];
type Profile = { xp: number; ranks: number[]; ledger: Ledger };
type StoragePort = Pick<Storage, "getItem" | "setItem">;
type Progress = { kills: number; stage: number };

export const rootOf = (id: number) => (id < 4 ? id : Math.floor((id - 4) / 2));
function atLevel(xp: number) {
  return thresholds.filter((t) => t <= xp).length;
}
function decode(entry: string | null): Profile {
  const empty = { xp: 0, ranks: Array<number>(count).fill(0), ledger: [] };
  if (!entry) return empty;
  let data: Profile;
  try {
    data = JSON.parse(entry);
  } catch {
    return empty;
  }
  if (!data || !Number.isSafeInteger(data.xp) || data.xp < 0) return empty;
  const { xp, ranks, ledger } = data;
  const valid =
    Array.isArray(ranks) &&
    ranks.length === count &&
    ranks.every(
      (rank, id) => rank === 0 || (rank === 1 && ranks[rootOf(id)] === 1),
    ) &&
    ranks.filter(Boolean).length <= atLevel(xp);
  const runs = Array.isArray(ledger)
    ? ledger
        .filter(
          (pair) =>
            Array.isArray(pair) &&
            pair.length === 2 &&
            Number.isInteger(pair[0]) &&
            pair[0] >= 0 &&
            pair[0] <= 0xffffffff &&
            Number.isSafeInteger(pair[1]) &&
            pair[1] >= 0 &&
            pair[1] <= xp,
        )
        .slice(0, maximumRuns)
    : [];
  return { xp, ranks: valid ? ranks : empty.ranks, ledger: runs };
}
export function mastery(storage?: StoragePort) {
  let profile = decode(null);
  function sync() {
    try {
      if (storage) profile = decode(storage.getItem(key));
    } catch {
      storage = undefined;
    }
  }
  function save() {
    // Keep the in-memory profile if the browser denies writes or runs out of room.
    try {
      storage?.setItem(key, JSON.stringify(profile));
    } catch {
      storage = undefined;
    }
  }
  sync();

  function stats() {
    const { xp, ranks } = profile;
    const level = atLevel(xp),
      base = thresholds[level - 1];
    return {
      xp,
      level,
      progress: xp - base,
      goal: (thresholds[level] ?? base) - base,
      points: level - ranks.filter(Boolean).length,
      ranks: ranks.slice(),
    };
  }
  function runXP({ kills, stage }: Progress) {
    return kills + 30 * (stage - 1);
  }
  function earn(s: Progress, seed: number) {
    const earned = runXP(s);
    if (
      !Number.isSafeInteger(earned) ||
      earned <= 0 ||
      !Number.isInteger(seed) ||
      seed < 0 ||
      seed > 0xffffffff
    )
      return 0;
    // The checkpoint and the profile are written independently. Replaying the
    // last few seconds or opening the same checkpoint twice must pay only once.
    const latest = profile.ledger[0];
    if (latest?.[0] === seed && latest[1] >= earned) return 0;
    sync();
    const prior = profile.ledger.find((pair) => pair[0] === seed)?.[1] ?? 0;
    if (prior >= earned) return 0;
    const previous = atLevel(profile.xp);
    profile.xp += earned - prior;
    profile.ledger = profile.ledger.filter((pair) => pair[0] !== seed);
    profile.ledger.unshift([seed, earned]);
    if (profile.ledger.length > maximumRuns)
      profile.ledger.length = maximumRuns;
    save();
    return atLevel(profile.xp) - previous;
  }
  function learn(id: number) {
    sync();
    const { ranks } = profile;
    if (ranks[id] !== 0 || !stats().points || (id >= 4 && !ranks[rootOf(id)]))
      return false;
    ranks[id] = 1;
    save();
    return true;
  }
  function refund(id: number) {
    sync();
    const { ranks } = profile;
    if (ranks[id] !== 1) return false;
    ranks[id] = 0;
    if (id < 4) ranks.fill(0, 4 + 2 * id, 6 + 2 * id);
    save();
    return true;
  }
  return { stats, earn, runXP, learn, refund, sync };
}
