import { islandArt, token, reef, ship } from "./art.ts";
import { canSail, type Position, type Chart, type Point, type Move } from "./game.ts";

const board = document.querySelector<SVGSVGElement>("#board")!;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const path = (a: Point, b: Point) => `M${a.x} ${a.y}L${b.x} ${b.y}`;
const at = (p: Point) => `translate(${p.x} ${p.y})`;

function lanes(map: Chart, points: Point[]) {
  return map.links
    .flatMap((dest, i) => dest.map((j) => (j > i ? path(points[i], points[j]) : "")))
    .join("");
}

export function preview(map: Chart) {
  document.querySelector("#preview")!.innerHTML = `
    <path d="${lanes(map, map.points)}" fill="none" stroke="#9cd4ce" stroke-width="12"/>
    ${map.points.map(({ x, y }, id) => `<circle cx="${x}" cy="${y}" r="${map.initial[id].kind === "castle" ? 66 : 44}" fill="${["#ffdf78", "#1971fb", "#f34f4f"][map.initial[id].owner]}" stroke="white" stroke-width="10"/>`).join("")}`;
}

export function ocean() {
  let waves = "",
    stars = "",
    pools = "";
  let n = 2451;
  const rand = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) {
    const x = Math.round(rand() * 800),
      y = Math.round(rand() * 600);
    if (i % 9 === 0)
      stars += `<path d="M${x} ${y}l1 4 5 1 -5 1 -1 4 -1-4 -5-1 5-1Z" fill="white"/>`;
    waves += `<path d="M${x} ${y}q5 3 11 0${i % 4 ? "" : "q5 3 11 0m-14 5h6"}" stroke="${i % 3 ? "#c4fff4" : "#04759c"}" opacity="${0.16 + rand() * 0.28}" stroke-linecap="round" stroke-width="${1 + rand() * 2}" fill="none"/>`;
  }
  for (let i = 0; i < 46; i++)
    pools += `<ellipse cx="${145 + rand() * 910}" cy="${50 + rand() * 700}" rx="${24 + rand() * 120}" ry="${10 + rand() * 36}" fill="${i % 2 ? "#1474a0" : "#94ffe4"}" opacity=".07"/>`;
  document.querySelector("#sea")!.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">
    <defs>
      <pattern id="eddy" patternUnits="userSpaceOnUse" width="1200" height="800" overflow="visible">${pools}</pattern>
      <pattern id="wave" patternUnits="userSpaceOnUse" width="800" height="600" overflow="visible">${waves}</pattern>
      <pattern id="glint" patternUnits="userSpaceOnUse" width="800" height="600" overflow="visible">${stars}</pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#eddy)"/>
    <rect id="ripples" x="-20" width="110%" height="100%" fill="url(#wave)"/>
    <rect id="sparkles" width="100%" height="100%" fill="url(#glint)"/>
  </svg>`;
}

export let points: Point[] = [];
export let nodes: SVGGElement[] = [];
let phone = false;
let displayed: Position | undefined;
const translateIsland = (i: number) => at(points[i]);

export function layout(map: Chart) {
  const ratio = board.clientWidth / board.clientHeight || 2.2;
  phone = ratio < 1;
  const width = phone ? Math.max(600, Math.min(1170, 1320 * ratio)) : 1320;
  const height = phone ? 1340 : Math.max(600, Math.min(1000, 1320 / ratio));
  board.setAttribute("viewBox", `0 0 ${width} ${height}`);
  points = map.points.map(({ x, y }) =>
    phone ? { x: (y * width) / 600, y: 1320 - x + 27 } : { x, y: (y * height) / 600 + 10 },
  );
  const routes = lanes(map, points);
  const scale = phone ? Math.min(1.02, width / 820) : Math.min(1.06, Math.max(1, height / 760));
  const decorations = phone
    ? ""
    : `
    ${reef({ x: 70, y: height * 0.77 }, 0.7)}
    ${reef({ x: width - 70, y: height * 0.23 }, 0.65)}
    <g transform="translate(74 ${height * 0.12})"><g class="bob">${ship(0, 0.73)}</g></g>
    <g transform="translate(1248 ${height * 0.9}) scale(-1 1)"><g class="bob">${ship(0, 0.77)}</g></g>`;
  board.innerHTML = `
    <defs>
      <linearGradient id="grass" x2=".25" y2="1">
        <stop stop-color="#b4e75c"/><stop offset="1" stop-color="#70bf45"/>
      </linearGradient>
    </defs>
    ${decorations}
    <g class="routes" stroke-linecap="round" fill="none" pointer-events="none">
      <path d="${routes}" stroke="#135e78" stroke-opacity=".46" stroke-width="6" stroke-dasharray="5 11"/>
      <path d="${routes}" stroke="#fffbd5" stroke-width="4.5" stroke-dasharray="5 11"/>
      <path id="targets" stroke="#ffcf3b" stroke-width="8" stroke-dasharray="8 12"/>
    </g>
    ${points
      .map(
        (
          _,
          id,
        ) => `<g class="island" data-id="${id}" transform="${translateIsland(id)}" role="button" tabindex="0">
      <ellipse class="ring" cy="3" rx="${map.initial[id].kind === "castle" ? (phone ? 124 : 107) : (phone ? 106 : 89)}" ry="${phone ? 72 : 61}"/>
      <g transform="scale(${phone ? Math.max(0.9, scale) : scale * (map.initial[id].kind === "castle" ? 0.88 : map.points.length > 16 ? 0.74 : 0.81)})"><g class="art"></g></g><g class="count"></g>
      <ellipse class="hit" rx="${phone ? 101 : 86}" ry="${phone ? 84 : 75}" cy="-3"/>
      ${map.initial[id].kind === "castle" ? '<rect class="hit" x="-42" y="-116" width="84" height="80"/>' : ""}
    </g>`,
      )
      .join("")}
    <g id="effects" pointer-events="none"></g>`;
  nodes = Array.from(board.querySelectorAll<SVGGElement>(".island"));
  displayed = undefined;
}
const names = {
  castle: "castle",
  port: "village",
  mill: "windmill",
  grove: "forest",
  peak: "mountains",
};
export function draw(map: Chart, state: Position, selected: number, busy: boolean) {
  let targets = "";
  board.classList.toggle("busy", busy);
  state.islands.forEach((island, id) => {
    const node = nodes[id],
      last = displayed?.islands[id];
    if (last?.owner !== island.owner) node.querySelector(".art")!.innerHTML = islandArt(island, id);
    if (last !== island) node.querySelector(".count")!.innerHTML = token(island, phone);
    const allowed = selected >= 0 && canSail(map, state, selected, id);
    const highlight = selected === id ? "source" : allowed ? "target" : "";
    if (highlight) node.dataset.state = highlight;
    else delete node.dataset.state;
    node.classList.toggle(
      "faded",
      selected >= 0 && !highlight && !map.links[selected].includes(id),
    );
    if (allowed) targets += path(points[selected], points[id]);
    node.setAttribute(
      "aria-label",
      `${["Neutral", "Blue", "Red"][island.owner]} ${names[island.kind]}, ${island.ships} ${island.ships === 1 ? "ship" : "ships"}${allowed ? ", destination" : ""}`,
    );
    node.setAttribute("aria-pressed", String(selected === id));
  });
  board.classList.toggle("selected", selected >= 0);
  board.querySelector("#targets")!.setAttribute("d", targets);
  displayed = state;
}

export function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}
export async function journey({ from, to }: Move, state: Position) {
  const fleet = document.createElementNS("http://www.w3.org/2000/svg", "g");
  const dir = points[to].x >= points[from].x ? 1 : -1;
  fleet.innerHTML = `<g transform="scale(${dir} 1)">${ship(state.side, 1)}</g>
    <text fill="white" stroke="#123955" stroke-width="6" paint-order="stroke fill" y="-68" font-size="26" font-family="Changa" text-anchor="middle">${state.islands[from].ships - 1}</text>`;
  fleet.classList.add("flight");
  board.querySelector("#effects")!.append(fleet);
  const duration = reduce.matches ? 70 : state.side === 1 ? 420 : 630;
  const start = performance.now();
  await new Promise<void>((resolve) => {
    function tick(now: number) {
      if (!fleet.isConnected) board.querySelector("#effects")!.append(fleet);
      const u = Math.min(1, Math.max(0, (now - start) / duration));
      const t = reduce.matches ? 1 : u * u * (3 - 2 * u);
      const a = points[from],
        b = points[to];
      fleet.setAttribute(
        "transform",
        at({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - 36 * Math.sin(t * Math.PI) }),
      );
      if (u < 1) requestAnimationFrame(tick);
      else resolve();
    }
    requestAnimationFrame(tick);
  });
  fleet.remove();
}
export function grow(before: Position, after: Position) {
  if (reduce.matches) return;
  const layer = board.querySelector("#effects")!;
  after.islands.forEach((island, id) => {
    const change = island.ships - before.islands[id].ships;
    if (change <= 0) return;
    const pop = document.createElementNS("http://www.w3.org/2000/svg", "g");
    pop.setAttribute("transform", translateIsland(id));
    pop.innerHTML = `<text x="45" y="0" font-size="${phone ? 42 : 32}" font-family="Changa" fill="#ffe161" stroke="#102c49" stroke-width="6" paint-order="stroke fill">+${change}</text>`;
    layer.append(pop);
    pop.firstElementChild!.animate(
      [
        { transform: "translateY(18px)" },
        { transform: "translateY(-8px)", opacity: 1, offset: 0.55 },
        { transform: "translateY(-40px)", opacity: 0 },
      ],
      { duration: 820, fill: "forwards" },
    );
    setTimeout(() => pop.remove(), 850);
  });
}
export function celebrate(id: number, color: string) {
  if (reduce.matches) return;
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  group.setAttribute("transform", translateIsland(id));
  board.querySelector("#effects")!.append(group);
  group.innerHTML = Array.from(
    { length: 20 },
    (_, i) => `<path d="M-3-5h6v10h-6Z" fill="${i % 2 ? color : "#fff698"}"/>`,
  ).join("");
  Array.from(group.children).forEach((p, n) => {
    const a = (n * Math.PI) / 10;
    const dx = (90 + Math.random() * 48) * Math.cos(a);
    const dy = Math.sin(a) * 96;
    p.animate(
      [
        { transform: "translateY(-30px)" },
        { transform: `translate(${dx}px,${dy - 65}px) rotate(140deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${dx * 1.1}px,${dy - 20}px) rotate(260deg)`, opacity: 0 },
      ],
      { duration: 650, easing: "ease-out", fill: "forwards" },
    );
  });
  setTimeout(() => group.remove(), 700);
}
