import { arrows } from "./puzzle.ts";

export const svg = (id: string, cls = "") =>
  `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;

const leaf =
  "M47 -21 Q54 -4 49 13 Q45 31 31 40 L26 37 L27 43 Q14 51 -3 50 Q-33 50 -46 23 Q-52 14 -51 4 L-45 1 L-51 0 Q-52 -20 -37 -35 Q-23 -49 -5 -50 Q17 -52 32 -40 L9 -8 Z";

const pair = (piece: string) => `${piece}<g transform="translate(120 0) scale(-1 1)">${piece}</g>`;

export const artwork = `
<svg aria-hidden="true" style="position:absolute;width:0;height:0" xmlns="http://www.w3.org/2000/svg">
<defs>
  <path id="leaf" d="${leaf}"/>
  <linearGradient id="shine" x2=".35" y2="1">
    <stop stop-color="#ffffcd" stop-opacity=".43"/>
    <stop offset=".65" stop-color="white" stop-opacity="0"/>
    <stop offset="1" stop-color="#003d38" stop-opacity=".18"/>
  </linearGradient>
  <g id="dew">
    <ellipse cy="1.6" rx="4.5" ry="4" fill="#08564c" opacity=".35"/>
    <circle r="4" fill="#79e7c0"/>
    <path d="M-4 1a4 4 0 0 1 8 0Q0 -2 -4 1" fill="#33b5a0"/>
    <circle cx="-1.2" cy="-1.9" r="1.65" fill="white"/>
    <path d="M0 3Q2 3 3 1" fill="none" stroke="#eeffff" stroke-width="1.3"/>
  </g>
  <symbol id="frog" viewBox="0 0 120 112">
    <g stroke="#103c39" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
      ${pair(`<path fill="#61bc44" d="M49 96 Q34 102 19 96 C-4 88 13 60 30 69 Q47 75 49 96Z"/>
      <path fill="#9ce048" d="M34 92 Q19 86 13 94 Q6 105 39 100Z"/>`)}
      <path fill="#76ce36" d="M38 55Q24 74 32 90 Q38 103 60 102 Q82 103 88 90 Q96 74 82 55Z"/>
      <ellipse cx="60" cy="85" rx="23" ry="16" fill="#fff5b1" stroke="none"/>
      ${pair(`<path fill="#8ada3d" d="M32 77Q31 87 35 96 C27 100 33 107 39 103 Q44 109 48 104 C57 106 58 97 51 95 L47 82"/>
      <path d="M39 103v-3m9 4-1-4" fill="none" stroke-width="2"/>`)}
      <path d="M84 72Q100 65 112 75L103 78L107 85Q94 85 84 72Z" fill="#ff7254"/>
      <path d="M30 64Q60 73 90 64L90 75Q60 92 30 75Z" fill="#e74d44"/>
      <path d="M34 73Q55 82 73 76" stroke="#ff9173" fill="none" stroke-width="3"/>
      <path d="M12 52Q12 44 19 37 C13 8 44 -1 53 18 Q60 16 67 18 C76 -1 107 8 101 37 Q108 44 108 52 Q108 76 60 76 Q12 76 12 52Z" fill="#a7e742"/>
      <path d="M14 51Q25 64 60 62Q94 64 106 51 Q107 74 60 74 Q13 74 14 51" fill="#70cb3a" stroke="none"/>
      <path d="M22 62Q60 43 98 62 Q89 74 60 74 Q31 74 22 62" fill="#fff6b8" stroke="none"/>
      ${pair(`<path d="M24 23Q28 14 37 15" fill="none" stroke="#eaff8d" stroke-width="4.5"/>
      <g class="eye">
        <ellipse cx="37" cy="33" rx="13" ry="15" fill="#fffde8" stroke-width="2.7"/>
        <ellipse cx="39" cy="34" rx="8.4" ry="11.6" fill="#113237" stroke="none"/>
        <circle cx="36" cy="29" r="3.85" fill="white" stroke="none"/>
        <circle cx="42" cy="38" r="1.65" fill="white" stroke="none"/>
      </g>
      <ellipse cx="29" cy="55" rx="8" ry="4.8" fill="#fc9281" stroke="none"/>
      <path d="M54 46l.25 1.3" stroke-width="2.5"/>`)}
      <path d="M47 55Q60 67 73 55" fill="none" stroke-width="3"/>
      <path d="M55 25Q60 24 63 25" stroke="#e7fe8d" stroke-width="3"/>
    </g>
  </symbol>
  <linearGradient id="petal" x2="0" y2="1">
    <stop stop-color="#fff7e1"/>
    <stop offset=".32" stop-color="#ffafca"/>
    <stop offset=".8" stop-color="#ff5089"/>
    <stop offset="1" stop-color="#dd3169"/>
  </linearGradient>
  <symbol id="lotus" viewBox="0 0 120 112">
    <g stroke-linejoin="round" stroke-width="3" stroke="#8c3159">
      ${pair(`<path fill="#ef4474" d="M61 77 Q13 87 2 43 Q39 36 61 77Z"/>
        <path fill="url(#petal)" d="M60 70 Q18 66 23 18 Q63 33 60 70Z"/>`)}
      <path fill="url(#petal)" d="M60 4 Q98 44 60 74 Q22 44 60 4Z"/>
      <path d="M60 19 Q66 33 61 47 Q56 35 60 19" fill="#fff" stroke="none" opacity=".6"/>
      ${pair(`<path fill="url(#petal)" d="M61 78Q28 71 17 38Q56 38 61 78Z"/>
      <path fill="#ff5a91" d="M59 74 Q29 58 5 75 Q27 96 59 74Z"/>`)}
      <ellipse cx="60" cy="69" rx="23" ry="15" fill="#ffb423"/>
      <ellipse cx="60" cy="66" rx="20" ry="11" fill="#ffe645" stroke="none"/>
      <path d="M48 64 Q55 58 63 60" fill="none" stroke="#ffffb4" stroke-linecap="round" stroke-width="5"/>
      <path d="M56 69l1 1m10 -5 1 1m-1 5 1 1" stroke="#ec8d1c" stroke-linecap="round"/>
      ${pair(`<path fill="url(#petal)" d="M60 82Q45 63 13 66Q26 105 60 82Z"/>`)}
      <path fill="url(#petal)" d="M60 78Q82 78 88 91Q59 111 32 91Q38 78 60 78Z"/>
    </g>
  </symbol>
  <symbol id="star" viewBox="0 0 28 32">
    <path fill="currentColor" d="M14 0Q17 14 28 16Q17 18 14 32Q11 18 0 16Q11 14 14 0"/>
  </symbol>
  <symbol id="travel" viewBox="0 0 48 48">
    <path d="M24 7 41 25H31V39H17V25H7Z" stroke-width="5" stroke-linejoin="round" fill="#fffce3" stroke="#523268"/>
  </symbol>
  <symbol id="twice" viewBox="0 0 48 48">
    <g stroke="#994817" fill="#fff9dd" stroke-width="3"><circle cx="14" cy="24" r="7"/><circle cx="34" cy="24" r="7"/></g>
  </symbol>
  <symbol id="hop" viewBox="0 0 48 48">
    <path d="M10 29L24 15L38 29" stroke="#145843" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M10 28L24 14L38 28" stroke="#fffce1" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
</defs></svg>`;

export function pad(tile: string, index: number, count: number) {
  const dir = arrows.indexOf(tile);
  const kind = count === 2 ? "gold" : dir >= 0 ? "violet" : "green";
  const angle = [-8, 130, -96, 72, 183, 17, 116, -86, 63, 198, -61, 16][index % 12];
  return (
    `<svg aria-hidden="true" class="pad ${kind}" viewBox="-65 -53 130 106">
  <g fill="none" stroke="#a6fff8" stroke-linecap="round">
    <ellipse cy="6" rx="57" ry="42" stroke-width="1.4" opacity=".45"/>
    <ellipse cy="6" rx="62" ry="46" stroke-width="1.8" stroke-dasharray="46 82 17 194" stroke-dashoffset="${index * 57}" opacity=".72"/>
  </g>
  <ellipse cy="10" rx="53" ry="38" fill="#025466" opacity=".52"/>
  <g transform="scale(1 .73)" stroke-linejoin="round">
    <use href="#leaf" transform="translate(0 8) rotate(${angle})" fill="var(--edge)" stroke="#0c4840" stroke-width="3.2"/>
    <g transform="rotate(${angle})">
      <use href="#leaf" fill="var(--top)" stroke="#124d3a" stroke-width="3.2"/>
      <g stroke="var(--vein)" fill="none" stroke-linecap="round" stroke-width="1.8">
        <path d="M-3 -3Q-11 -22 -4 -44M-7 -21Q-13 -31 -24 -36 M-10 -3Q-22 -12 -43 -13 M-5 6Q-25 10 -37 25 M-24 13L-41 10 M-1 8Q-7 25 0 43M-4 28L-14 37M6 7Q14 22 26 27 M9 1Q26 2 43 12 M28 4L38 -4"/>
      </g>
      <circle r="5" fill="var(--vein)"/>
      <use href="#leaf" transform="scale(.94)" fill="none" stroke="var(--rim)" stroke-width="3"/>
      <path d="M-36 -23Q-23 -41 -5 -41 M4 -41L10 -40" fill="none" stroke="var(--rim)" stroke-width="4" stroke-linecap="round"/>
    </g>
    <use href="#leaf" transform="rotate(${angle})" fill="url(#shine)"/>
  </g>
  <g transform="translate(${index % 2 ? -29 : 28} ${index % 3 ? -15 : 14})">
    <use href="#dew"/><use href="#dew" transform="translate(6 5) scale(.56)"/>
  </g>
  </svg>` +
    (count === 2
      ? svg("twice", "mark")
      : dir >= 0
        ? `<div class="mark" style="transform:rotate(${dir * 90}deg)">${svg("travel")}</div>`
        : "")
  );
}
