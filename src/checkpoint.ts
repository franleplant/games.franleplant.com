// undefined leaves the last safe point alone (e.g. during a transition).
// null retires the checkpoint. Permanent progress always lives under a separate key.
export function checkpoint<T>(slug: string, capture: () => T | null | undefined) {
  const key = "arcade:resume:1:" + slug;
  let last: string | null = null;
  function load(): T | undefined {
    try {
      last = localStorage.getItem(key);
      if (last)
        return (
          JSON.parse(last, (name, x) => {
            if (
              name === "__proto__" ||
              name === "constructor" ||
              name === "prototype" ||
              (typeof x === "number" && !Number.isFinite(x))
            )
              throw Error("Invalid save");
            return x;
          }) ?? undefined
        );
    } catch {}
  }
  const initial = load();
  function save() {
    try {
      const value = capture();
      if (value === undefined) return;
      const encoded = value === null ? null : JSON.stringify(value);
      // Do not let an older, background tab erase a more recent game.
      if (encoded === last || localStorage.getItem(key) !== last) return;
      if (encoded === null) localStorage.removeItem(key);
      else localStorage.setItem(key, encoded);
      last = encoded;
    } catch {
      /* Storage can be unavailable or full. Play continues in memory. */
    }
  }
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) save();
  });
  window.setInterval(() => {
    if (!document.hidden) save();
  }, 4000);
  return { initial, save };
}

export function indexIn(value: unknown, items: readonly unknown[]): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < items.length;
}

// Validate the required fields of a plain simulation snapshot against a fresh game.
export function fits(data: unknown, model: unknown): boolean {
  if (model === null || model === undefined) return true;
  if (Array.isArray(model)) return Array.isArray(data);
  if (typeof model !== "object") return typeof data === typeof model;
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  return Object.entries(model).every(([k, v]) => fits((data as Record<string, unknown>)[k], v));
}
