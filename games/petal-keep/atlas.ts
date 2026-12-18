import { stages } from "./garden.ts";
import { themes } from "./models.ts";
import { campaign, nights, moonOpen } from "./progress.ts";
const color = (value: number) => "#" + value.toString(16).padStart(6, "0");
function thumbnail(index: number, night: boolean) {
  const map = stages[index],
    theme = themes[index];
  const points = map.waypoints.map(([x, z]) => [
    +(x * 5 + 50).toFixed(1),
    +(z * 4 + 27).toFixed(1),
  ]);
  const [x, y] = points.at(-1)!;
  const path = points.map((p) => p.join(",")).join(" ");
  const plants = map.plots
    .map(
      ([x, z], i) =>
        `<circle cx="${x * 5 + 50}" cy="${z * 4 + 27}" r="2.7" fill="${color(i % 2 ? theme.leaf : theme.tip)}" stroke="#14382f" stroke-width=".75"/>`,
    )
    .join("");
  return `<svg viewBox="0 0 100 54" class="mini" aria-hidden="true" stroke="none" fill="none">
 <rect width="100" height="54" rx="10" fill="${night ? "#272754" : color(theme.sea)}"/>
 <rect x="5" y="5" width="90" height="45" rx="14" fill="${color(theme.deep)}"/>
 <rect x="5" y="3" width="90" height="45" rx="14" fill="${color(theme.grass)}"/>
 ${plants}
 <polyline points="${path}" stroke="#925743" stroke-linejoin="round" stroke-width="6"/>
 <polyline points="${path}" stroke="#ffe7b3" stroke-linejoin="round" stroke-width="3.7"/>
 <circle cx="${points[0][0]}" cy="${points[0][1]}" r="4" fill="#342939"/>
 ${night ? '<rect x="5" y="3" width="90" height="45" rx="14" fill="#191454" opacity=".32"/>' : ""}
 <g transform="translate(${x} ${y})"><path fill="#fff7da" stroke="#573a47" d="M-4 3 -3 -5 3 -5 4 3Z"/><path d="M-5 -4 0 -9 5 -4Z" fill="#eb414b"/><path d="M-5 -7 5 1M-5 1 5 -7" stroke="#633c40" stroke-width="1.6"/><circle cy="-3" r="1.4" fill="#ffc73f"/></g>
 </svg>`;
}
export function atlas(
  stage: number,
  night: boolean,
  previewNight: boolean,
  stars: (count: number) => string,
) {
  const records = previewNight ? nights : campaign;
  const grid = stages
    .map((m, i) => {
      const locked = previewNight ? !moonOpen() : i > 0 && !campaign[i - 1].stars;
      const current = i === stage && night === previewNight;
      const record = records[i];
      return `<button class="tile" data-action="map-${i}" ${current ? 'aria-current="true"' : ""}>
   ${thumbnail(i, previewNight)}<b>${m.name}</b>
   ${locked ? '<span class="locked"><svg><use href="#lock"/></svg> Locked</span>' : record.stars ? stars(record.stars) : "<small>" + (record.save ? "Wave " + record.save.wave : "Play") + "</small>"}</button>`;
    })
    .join("");
  const total = records.reduce((sum, r) => sum + r.stars, 0);
  const cleared = records.filter((r) => r.stars).length;
  const caption = previewNight
    ? moonOpen()
      ? cleared === stages.length
        ? "All trials won! Your mills now fly prism sails."
        : "Win nine trials for golden sails. Win them all for prism sails."
      : "Defend Starfall Peak to open all Moonrise trials."
    : "Clear a garden to open the next. Keep every heart for three stars.";
  return `<div class="atlasHead"><h2 id="modal-title">Gardens</h2><span><svg><use href="#star"/></svg>${total} / ${3 * records.length}</span><button class="round" data-action="dismiss" aria-label="Close gardens"><svg><use href="#close"/></svg></button></div>
 <div class="switch"><button data-action="day" aria-pressed="${!previewNight}"><svg><use href="#sun"/></svg>Campaign</button><button data-action="night" aria-pressed="${previewNight}"><svg><use href="#moon"/></svg>Moonrise</button></div>
 <div class="tiles">${grid}</div><p>${caption}</p>`;
}
