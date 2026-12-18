import { ribbon } from "./art.ts";
import { numbers, type Card } from "./vocabulary.ts";

type Sheet = "classroom" | "commands" | "values" | "skills" | "practice" | "people" | "nature";
function scene(sheet: Sheet, index: number) {
  const cols = sheet === "nature" ? 4 : 3;
  const x = (100 * (index % cols)) / (cols - 1);
  const y = (100 * Math.floor(index / cols)) / (cols - 2);
  return `<span class="scene ${sheet} cell-${index}" style="background-position:${x}% ${y}%"></span>`;
}
function diagram(content: string, w = 100, h = 100) {
  return `<svg viewBox="0 0 ${w} ${h}" class="diagram" stroke-linejoin="round" stroke-linecap="round">${content}</svg>`;
}

// Front and back views use the same framing across cards. All callouts are in
// percentages of a single square cell, independent of how big the image is.
function target(x: number, y: number, r = 8) {
  const side = x < 50 ? -1 : 1;
  const left = x + side * (r + 1);
  const path = `M${left + side * 9} ${y - 18}l${-side * 9} 17m0-8v8l${side * 7} -4`;
  const focus = [x < 50 ? 0 : 83, y > 70 ? 100 : 53];
  const pointer = diagram(
    ["white", "#c02a37"]
      .map(
        (stroke, i) =>
          `<g stroke="${stroke}" stroke-width="${i ? 3 : 5}" fill="none"><circle cx="${x}" cy="${y}" r="${r}"/><path d="${path}"/></g>`,
      )
      .join(""),
  );
  return `<span class="body-detail" style="transform-origin:${focus[0]}% ${focus[1]}%">${scene("practice", 5)}${pointer}</span>`;
}
function zone(y: number, height: number) {
  return (
    scene("practice", 5) +
    diagram(
      `<rect x="9" y="${y}" width="82" height="${height}" rx="6" fill="#05aabb" fill-opacity=".23" stroke="#006075" stroke-width="3"/><path d="M3 ${y + height / 2 - 5}v10l8-5z M97 ${y + height / 2 - 5}v10l-8-5z" fill="#053848"/>`,
    )
  );
}
function direction(...angles: number[]) {
  return (
    `<span class="behind">${scene("practice", 4)}</span>` +
    diagram(
      angles
        .map(
          (angle) =>
            `<path d="M50 2 64 16H56V29H44V16H36Z" fill="#ffb22e" stroke="#152c43" stroke-width="2.6" transform="rotate(${angle} 50 50)"/>`,
        )
        .join(""),
    )
  );
}

function foot(x: number, y: number, angle: number, right: boolean, light = false) {
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${right ? -1 : 1} 1)" fill="${right ? "#ffae3f" : "#30c0c5"}" stroke="#152c43" stroke-width="1.6">
 <path d="M-8 -8Q-9 -14 0 -14Q10 -14 8 -6 Q5 0 5 3 ${light ? "Q-5 8 -8 -8Z" : "Q4 6 5 9 C8 21 -6 22 -6 12 Z"}"/>
 ${light ? '<path d="M5 4Q4 6 5 9 C8 21 -6 22 -6 12 L-7 0" fill="none" stroke-dasharray="2 3"/>' : ""}
 <circle cx="5" cy="-18" r="3"/><circle cx="-1.5" cy="-18" r="2.1"/><circle cx="-7" cy="-16" r="1.6"/></g>`;
}
function stance(x1: number, y1: number, x2: number, y2: number, angle = 0, heelUp = false) {
  return diagram(`<rect width="96" height="96" x="2" y="2" rx="14" fill="#f2f8f7"/>
 <path d="M50 14V6m-4 4 4-4 4 4" fill="none" stroke="#475670" stroke-width="3"/>
 ${foot(x1, y1, 0, false, heelUp)}${foot(x2, y2, angle, true)}`);
}
function steps(n: number) {
  return (
    `<span class="spar">${scene("commands", 5)}</span>` +
    diagram(
      Array.from({ length: n }, (_, i) =>
        foot(50 + (i - (n - 1) / 2) * 24, 79, i % 2 ? 10 : -10, i % 2 === 1),
      ).join(""),
    )
  );
}

const paw = diagram(
  `<g fill="currentColor"><ellipse cx="18" cy="40" rx="10" ry="14" transform="rotate(-20 18 40)"/><ellipse cx="38" cy="24" rx="10" ry="14"/><ellipse cx="63" cy="24" rx="10" ry="14"/><ellipse cx="82" cy="40" rx="10" ry="14" transform="rotate(20 82 40)"/><path d="M30 59Q50 24 70 59C97 95 66 88 50 84C34 88 3 95 30 59Z"/></g>`,
);

export function numeral(card: Card) {
  return numbers.findIndex((c) => c.ko === card.ko) + 1;
}
function paws(n: number, interactive: boolean) {
  return `<span class="paws">${numbers
    .map((c, i) => {
      if (i >= n) return '<span class="empty-space"></span>';
      if (!interactive) return `<span>${paw}</span>`;
      return `<button data-say="ko-${c.ko}" aria-label="${i + 1} · ${c.prompt[0]}">${paw}</button>`;
    })
    .join("")}</span>`;
}
// Tally longer sequences in rows of ten with a visible gap after five.
function tally(n: number) {
  const rows = Math.ceil(n / 10);
  return diagram(
    Array.from({ length: rows * 10 }, (_, i) => {
      const x = i % 10;
      return `<circle cx="${6 + x * 10 + Number(x >= 5) * 4}" cy="${7 + Math.floor(i / 10) * 12}" r="4" fill="${i < n ? (x < 5 ? "#02787a" : "#f39919") : "#e4e5df"}"/>`;
    }).join(""),
    106,
    2 + rows * 12,
  );
}
const pictures: Record<string, string> = {
  도장: scene("classroom", 0),
  도복: scene("classroom", 1),
  띠: scene("classroom", 2),
  차렷: scene("classroom", 3),
  경례: scene("classroom", 4),
  준비: scene("classroom", 5),
  시작: scene("commands", 0),
  그만: scene("commands", 1),
  바로: scene("commands", 2),
  사범님: scene("commands", 3),
  틀: scene("commands", 4),
  품새: scene("commands", 4),
  맞서기: scene("commands", 5),
  겨루기: scene("commands", 5),
  예의: scene("values", 0),
  염치: scene("values", 1),
  인내: scene("values", 2),
  극기: scene("values", 3),
  백절불굴: scene("values", 4),
  기합: scene("values", 5),
  앞차기: scene("skills", 0),
  옆차기: scene("skills", 1),
  돌려차기: scene("skills", 2),
  뒤차기: scene("skills", 3),
  막기: scene("skills", 4),
  지르기: scene("skills", 5),
  차기: `<span class="kicks">${[0, 1, 2, 3].map((i) => scene("skills", i)).join("")}</span>`,
  호신술: scene("practice", 0),
  격파: scene("practice", 1),
  시범: scene("practice", 2),
  심사: scene("practice", 3),
  안녕하세요: scene("people", 0),
  감사합니다: scene("people", 1),
  미안합니다: scene("people", 2),
  네: scene("people", 3),
  제자: scene("people", 4),
  관장님: scene("people", 5),
  앞: direction(0),
  뒤: direction(180),
  옆: direction(-90, 90),
  왼: direction(-90),
  오른: direction(90),
  손: target(19, 59, 8),
  발: target(67, 90, 8),
  주먹: target(75, 58, 7),
  팔목: target(28, 55, 5),
  무릎: target(62, 77, 6),
  팔굽: target(65, 50, 5),
  낮은데: zone(66, 29),
  가운데: zone(39, 26),
  높은데: zone(5, 33),
  아래: zone(66, 29),
  몸통: zone(39, 26),
  얼굴: zone(5, 33),
  서기: stance(32, 55, 68, 55),
  "걷는 서기": stance(30, 26, 70, 76, 23),
  "니은자 서기": stance(42, 26, 56, 74, 85),
  "앉는 서기": stance(18, 55, 82, 55),
  앞서기: stance(39, 37, 61, 65, 15),
  앞굽이: stance(32, 26, 68, 76, 30),
  뒷굽이: stance(42, 26, 56, 74, 90),
  범서기: stance(44, 39, 57, 69, 30, true),
  주춤서기: stance(18, 55, 82, 55),
  모아서기: stance(40, 55, 60, 55),
  "삼보 맞서기": steps(3),
  "이보 맞서기": steps(2),
  "일보 맞서기": steps(1),
  급: `<span class="colors">${[0, 2, 4, 6, 8].map((i) => ribbon(i)).join("")}</span>`,
  단: ribbon(10),
  path: scene("nature", 11),
  korea:
    diagram(`<rect width="92" height="63" x="4" y="18" rx="5" stroke="#183552" fill="white" stroke-width="2"/>
 <g transform="translate(50 49.5) rotate(33.69)">
 <circle r="16" fill="#cd2e3a"/><path d="M-16 0a8 8 0 0 0 16 0 8 8 0 0 1 16 0 16 16 0 0 1-32 0" fill="#0047a0"/>
 <path stroke="#111828" stroke-width="2.6" d="M-32-8v16m4-16v16m4-16v16 M24-8v16m4-16v16m4-16v16" />
 <path stroke="white" stroke-width="1.25" d="M22 0h12"/>
 <g transform="rotate(-67.38)"><path stroke="#111828" stroke-width="2.6" d="M-32-8v16m4-16v16m4-16v16 M24-8v16m4-16v16m4-16v16"/><path stroke="white" stroke-width="1.25" d="M-30 0h4 M22 0h4 M30 0h4"/></g>
 </g>`),
};
const hand = diagram(
  `<path d="M45 89Q32 81 25 62L16 47Q13 36 23 39L35 53 32 21Q32 12 40 15L44 36 44 11Q49 3 54 11L55 36 58 15Q65 8 68 18L66 40 72 24Q78 20 80 29L75 62Q73 79 65 88Z" fill="#ffb64e" stroke="#192e48" stroke-width="3"/><path d="M75 46Q76 71 66 81" stroke="#bb293b" stroke-width="6" fill="none"/><path d="M95 62H79m6-6-6 6 6 6" stroke="#bb293b" stroke-width="4" fill="none"/>`,
);
pictures.손칼 = hand;
pictures.손날 = hand;

function art(c: Card, interactive: boolean) {
  const n = numeral(c);
  if (n) return paws(n, interactive);
  if (c.ko) return pictures[c.ko];
  const cue = c.cue;
  if (typeof cue === "number") return cue <= 10 ? paws(cue, false) : tally(cue);
  if (cue && typeof cue === "object") {
    if ("rank" in cue) return ribbon(cue.rank);
    if ("belt" in cue)
      return `<span class="symbol">${cue.belt === 5 ? pictures.사범님 : scene("nature", [8, 7, 9, 0, 10][cue.belt])}</span>${ribbon(2 * cue.belt)}`;
    return scene("nature", cue.nature);
  }
  return cue ? pictures[cue] : "";
}

export function illustration(c: Card, interactive = false) {
  const content = art(c, interactive);
  if (!content) return "";
  return `<span class="illustration${numeral(c) || typeof c.cue === "number" ? " quantity" : ""}" ${interactive && numeral(c) ? "" : 'aria-hidden="true"'}>${content}</span>`;
}

const concrete = new Set([
  "도장",
  "도복",
  "띠",
  "차렷",
  "경례",
  "준비",
  "시작",
  "그만",
  "바로",
  "사범님",
  "겨루기",
  "맞서기",
  "틀",
  "품새",
  "앞",
  "뒤",
  "옆",
  "왼",
  "오른",
  "손",
  "발",
  "주먹",
  "무릎",
  "팔목",
  "팔굽",
  "아래",
  "몸통",
  "얼굴",
  "낮은데",
  "가운데",
  "높은데",
  "막기",
  "지르기",
]);
export function canGuessBySight(c: Card) {
  return numeral(c) > 0 || concrete.has(c.ko ?? "");
}
