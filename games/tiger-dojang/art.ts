const paths = {
  next: '<path d="m9 5 7 7-7 7"/>',
  prev: '<path d="m15 5-7 7 7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  audio: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6m3-9q6 6 0 12"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3zM17 10l5 5m0-5-5 5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  book: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  star: '<path d="m12 1 3.5 7 7.5 1-5.5 5.5L19 22l-7-3.5L5 22l1.5-7.5L1 9l7.5-1z"/>',
  redo: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
};
export function icon(name: keyof typeof paths, cls = "") {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
}
const fill = ["#fffdf3", "#ffd425", "#54ca73", "#3b93ef", "#ff5848", "#314159"];
export function ribbon(i: number) {
  const base = fill[Math.floor(i / 2)];
  const tip = fill[Math.ceil(i / 2)];
  return `<svg aria-hidden="true" class="ribbon" viewBox="0 0 204 96" fill="${base}" stroke="#1b2c48" stroke-width="4" stroke-linejoin="round">
 <path d="M10 14Q102 3 194 14l4 33q-96-8-192 0Z"/>
 <path opacity=".16" stroke="none" fill="#10203c" d="M8 36q94-13 188 0l2 11q-96-8-192 0Z"/>
 <path stroke="white" opacity=".55" fill="none" d="M16 21q86-11 172 0"/>
 <path d="M11 29q91-9 182 0" opacity=".25" fill="none" stroke-width="2" stroke-dasharray="4 4"/>
 <path d="M102 39Q62 57 54 92L21 78q19-45 79-60ZM102 39q40 18 48 53l33-14q-19-45-79-60Z"/>
 <path fill="${tip}" d="m29 63 30 14-5 15-33-14zm146 0-30 14 5 15 33-14z" stroke-width="${i % 2 ? 2 : 0}"/>
 <path opacity=".22" stroke="none" fill="#0a2546" d="M104 44Q67 67 54 90l-6-3q12-34 37-47L71 28l27-9 32 9-7 15q21 10 30 33l-7 2q-22-25-42-34"/>
 <path fill="none" d="M102 39Q62 57 54 92L21 78q19-45 79-60ZM102 39q40 18 48 53l33-14q-19-45-79-60Z"/>
 <path d="M84 10q20-6 41-3l-4 39q-20 8-42 2Z"/>
 <path opacity=".18" stroke="none" fill="#0a2546" d="M81 36q29 8 42-23l-4 32q-20 6-38 1z"/>
 <path fill="none" stroke="white" opacity=".62" d="M90 16q13-5 25-3"/>
 </svg>`;
}
const badges = {
  learn: `<path fill="#39c5ce" d="M4 10q10-5 20 2 10-7 20-2v29q-12-4-20 1-9-5-20-1Z"/>
 <path fill="#fff8dc" d="M7 6q9-3 17 4 8-7 17-4v27q-9-2-17 4-8-6-17-4z"/>
 <path d="M24 11v25M12 15l6 2m-6 5 6 2m12-7 6-2m-6 9 6-2"/>`,
  match: `<g transform="rotate(-15 18 23)"><rect x="5" y="6" width="24" height="32" rx="4" fill="#57dcdb"/><path fill="#fff" d="m17 14 6 8-6 8-6-8Z"/></g>
 <g transform="rotate(13 30 25)"><rect x="18" y="10" width="24" height="32" rx="4" fill="#fff4d8"/><path fill="#ff7654" d="m30 18 6 8-6 8-6-8Z"/></g>`,
  exam: `<path fill="#ffbd24" d="M14 10H4q0 16 14 16m16-16h10q0 16-14 16M21 27h6v10H21z"/>
 <path fill="#ffdd49" d="M11 6h26q0 24-13 24T11 6Z"/>
 <path fill="#ec9051" d="M14 36h20l3 6H11Z"/>
 <path fill="#fff" stroke="none" d="m24 9 2 5 6 1-4 4 1 5-5-3-5 3 1-5-4-4 6-1Z"/>`,
};
export function badge(type: keyof typeof badges) {
  return `<svg aria-hidden="true" viewBox="0 0 48 48" class="badge ${type}">${badges[type]}</svg>`;
}
