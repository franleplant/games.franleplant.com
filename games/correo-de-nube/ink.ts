// Little cut-paper shapes shared between scenery, stamps and toys.
export const ink = "#624039";
export const svg = (box: string, inside: string, attrs = "") =>
  `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="${box}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${attrs}>${inside}</svg>`;
export const paint = (fill: string, stroke?: string, width = 3) =>
  `fill="${fill}"${stroke ? ' stroke="' + stroke + '" stroke-width="' + width + '"' : ""}`;
export const p = (d: string, fill: string, stroke?: string, width = 3) =>
  `<path d="${d}" ${paint(fill, stroke, width)}/>`;
export const line = (d: string, stroke = ink, width = 3) =>
  p(d, "none", stroke, width);
export const e = (
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  stroke?: string,
  width = 3,
) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" ${paint(fill, stroke, width)}/>`;
export const c = (
  x: number,
  y: number,
  r: number,
  fill: string,
  stroke?: string,
  width = 3,
) => e(x, y, r, r, fill, stroke, width);
export const g = (transform: string, body: string, attrs = "") =>
  `<g transform="${transform}" ${attrs}>${body}</g>`;
export const at = (x: number, y: number, body: string, s = 1, r = 0) =>
  g(`translate(${x} ${y}) rotate(${r}) scale(${s})`, body);
export const repeat = (n: number, fn: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => fn(i)).join("");
export function petals(
  n: number,
  rx: number,
  ry: number,
  color: string,
  center: string,
) {
  return (
    repeat(n, (i) =>
      g("rotate(" + (i * 360) / n + ")", e(0, -ry, rx, ry, color)),
    ) + c(0, 0, ry * 0.67, center)
  );
}
export function seeded(seed: number) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export const heart = p(
  "M0 12C-4 8 -15 1 -11 -6Q-6 -14 0 -6Q7 -14 11 -6C15 1 5 8 0 12",
  "#d77369",
  "#954a42",
  1.6,
);
export const glint = p(
  "M0 -10Q2 -1 8 0Q1 2 0 10Q-2 1 -8 0Q-2 -1 0 -10",
  "#fff7c6",
);
export const letter =
  p("M-32 -20H32V20H-32Z", "#fff6d7", "#8d5443") +
  line("M-30 19L-7 -2M30 19L7 -2", "#dbaf7d", 2) +
  p("M-31 -19L-4 2Q0 5 4 2L31 -19Z", "#fffce5", "#ad6f4e", 2) +
  at(0, 3, heart, 0.73);
