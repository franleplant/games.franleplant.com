export function find<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T {
  const node = root.querySelector<T>(selector);
  if (!node) throw new Error("Missing element " + selector);
  return node;
}

export const el = (id: string) => find("#" + id);
