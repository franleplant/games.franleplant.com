import { type Island, type Point } from "./game.ts";

// All art shares the chart's coordinate system. Island scenery is seeded
// separately so it stays in place when the flag above it changes.
function seed(id: number) {
  let x = 1297 + id * 17891;
  return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const ink = "#143854";
export const banner = (x: number, y: number, size: number) => `
<g transform="translate(${x} ${y}) scale(${size})" stroke-linejoin="round" stroke-width="2.8" stroke="${ink}">
  <path d="M0 0V-63" stroke-width="5" stroke-linecap="round"/>
  <path d="M-1 0V-63" stroke="#ffcb67" stroke-width="1.7"/>
  <circle cy="-67" r="4.3" fill="#ffcf57" stroke-width="2.3"/>
  <g class="flag">
    <path d="M1-61Q12-66 25-60T53-59L44-47 53-35Q41-31 24-36T1-36Z" fill="var(--shade)"/>
    <path d="M1-61Q12-66 25-60T53-59L44-47 50-39Q37-36 23-41T1-41Z" fill="var(--hue)" stroke="none"/>
    <path d="M4-58Q11-62 23-57T44-55" stroke="var(--light)" fill="none" stroke-width="3"/>
    <path d="M11-46V-54L16-50 20-55 23-49 29-51 27-43Z" fill="#fff9d6" stroke="none"/>
  </g>
</g>`;

const tree = (x: number, y: number, s: number) => `
<g transform="translate(${x} ${y}) scale(${s})" stroke-linejoin="round">
  <ellipse rx="13" ry="4.4" cy="1" cx="4" fill="#226459" opacity=".48"/>
  <path d="M0 1V-14" stroke="#6d4331" stroke-width="6"/>
  <path d="M-17-8-9-22H-13L-6-35H-9L0-56 11-34H7L15-20H11L17-9Q7-2-17-8Z" fill="#126360" stroke="#13474c" stroke-width="2.4"/>
  <path d="M-15-9-7-23H-11L-4-36H-7L0-54 6-36 1-37 8-25 2-27 7-14 0-18 -2-12 -7-13Z" fill="#21985d"/>
  <path d="M-10-24-3-36H-7L0-53 1-40-1-41-4-31 0-33Z M-14-9-7-21-5-17Z" fill="#8cd448"/>
</g>`;
const stone = (x: number, y: number, s = 1) => `
<g transform="translate(${x} ${y}) scale(${s})">
 <path d="M-15 1-8-14 3-18 10-12 16 1 5 5H-9Z" fill="#517182" stroke="#245168" stroke-width="2" stroke-linejoin="round"/>
 <path d="M-14 0-7-13 3-17 8-12 3-8 0-1 -5 2Z" fill="#a7b7b4"/>
 <path d="M-7-13 3-17 8-12-2-11-12-3Z" fill="#e5e4c9"/>
</g>`;

const peaks = `
<g stroke-linejoin="round" stroke="#20495c" stroke-width="2.7">
  <path d="M-53-7-19-71-11-75-2-58 6-54 27-6Z" fill="#648595"/>
  <path d="M-48-9-18-69-12-73-14-48-19-48-23-24Z" fill="#a8babb" stroke="none"/>
  <path d="M-35-41-19-71-11-75-2-58 6-54 10-42-6-52-12-44-18-51Z" fill="#fff9e5" stroke-width="1.7"/>
  <path d="M-17-6 12-49 21-59 26-57 53-6Z" fill="#547185"/>
  <path d="M-10-7 22-58 24-43 12-27 16-28 6-10Z" stroke="none" fill="#a9bfbd"/>
  <path d="M4-36 12-49 21-59 26-57 36-38 25-41 20-35 15-42Z" fill="#fffbea" stroke-width="1.7"/>
</g>`;

const house = (x: number, y: number, s: number, mirror = false) => `
<g transform="translate(${x} ${y}) scale(${mirror ? -s : s} ${s})" stroke="#374958" stroke-width="2.5" stroke-linejoin="round">
  <path d="M-25-2 8 4 38-1 7-8Z" fill="#246952" opacity=".56" stroke="none"/>
  <path d="M-22-1V-22L-10-39H16L23-19V-3L-2 1Z" fill="#fff1bc"/>
  <path d="M-2-18 23-20V-3L-2 1Z" fill="#dca473"/>
  <path d="M9-38V-48H17V-29" fill="#ffde96"/>
  <path d="M-28-19-12-42 15-44 30-21-1-17-12-34-23-18Z" fill="var(--roof)"/>
  <path d="M-25-20-12-40 14-42 16-39-11-37Z" fill="#ffdc86" stroke="none"/>
  <path d="M-16-1V-12Q-12-17-8-12V0ZM4-13V-7M14-14V-8" stroke-width="4"/>
  <path d="M-9-22H-14" stroke-width="4"/>
</g>`;

const turret = (x: number, y: number, scale: number) => `
<g transform="translate(${x} ${y}) scale(${scale})" stroke-width="2.9" stroke="${ink}" stroke-linejoin="round">
  <path d="M-15 0V-48H15V0Q1 6-15 0Z" fill="#fff4c9"/>
  <path d="M4 1V-47H13V-1Z" stroke="none" fill="#cb9c76"/>
  <path d="M-16-37H16" stroke="#d19a6c" stroke-width="3"/>
  <path d="M-20-44 0-78 21-44V-41Q0-36-20-41Z" fill="var(--shade)"/>
  <path d="M-18-44 0-75 8-43Z" fill="var(--hue)" stroke="none"/>
  <path d="M-13-47 0-75-6-47Z" fill="var(--light)" stroke="none"/>
  <path d="M-5-30V-21M7-30V-21" stroke-width="4.5" stroke-linecap="round"/>
  <circle cy="-78" r="3.8" fill="#ffcc50" stroke-width="2"/>
</g>`;
const castle = `
  <ellipse rx="62" ry="16" cx="5" cy="0" fill="#206557" opacity=".63"/>
  ${banner(-4, -63, 0.95)}
  ${turret(-2, -20, 1.04)}
  ${turret(-40, -5, 0.8)}
  ${turret(37, -6, 0.87)}
  <g stroke="${ink}" stroke-linejoin="round" stroke-width="3">
    <path d="M-39-34H-28V-26H-20V-36H-8V-28H2V-36H14V-27H23V-33H35V7L0 14-39 8Z" fill="#ffe7ac"/>
    <path d="M-37-17H33V-6L-3-10-37-7" fill="#edbc87" stroke="none"/>
    <path d="M-14 11V-5Q-3-23 9-5V12Z" fill="#594037"/>
    <path d="M-7 10V-6M2 10V-6" stroke="#a66942" stroke-width="3"/>
    <path d="M-37-23-3-20 33-23" stroke="#b67c5c" fill="none" stroke-width="2"/>
    <path d="M-31-11H-24M18-2H26" stroke="#9b634d"/>
  </g>
`;
const mill = `
  <ellipse rx="37" ry="10" cx="9" cy="-1" fill="#316853" opacity=".51"/>
  <g stroke="#513a35" stroke-width="2.7" stroke-linejoin="round">
    <path d="M-23 1-14-57H15L23 1Q0 8-23 1Z" fill="#fff1c0"/>
    <path d="M4-56H15L23 0 9 2Z" fill="#dca876" stroke="none"/>
    <path d="M-20-51-16-64 0-75 16-65 21-51Z" fill="#ea7240"/>
    <path d="M-5 3V-10Q0-17 5-10V3Z" fill="#88492b"/>
    <path d="M-18-18H18" stroke="#9c5b33" stroke-width="4"/>
  </g>
  <g transform="translate(0 -48)">
    <g class="rotor">
     ${[0, 90, 180, 270]
       .map(
         (
           r,
         ) => `<g transform="rotate(${r})" stroke="#67382b" stroke-width="2.8" stroke-linejoin="round">
       <path d="M0 0V-51H-14L-8-13H0" fill="#fffbda"/>
       <path d="M-10-45H-2M-8-37H-2M-7-29H-2" stroke="#e5b478" stroke-width="2"/>
     </g>`,
       )
       .join("")}
     <circle r="6" fill="#fec04b" stroke="#552f24" stroke-width="3"/>
    </g>
  </g>`;

// Smooth, irregular coastline through the midpoints of adjacent segments.
function shore(random: () => number) {
  const points = Array.from({ length: 22 }, (_, i) => {
    const a = (i * Math.PI) / 11;
    const radius = 0.9 + random() * 0.19;
    return [Math.round(85 * radius * Math.cos(a)), Math.round(43 * radius * Math.sin(a))];
  });
  const mid = (a: number[], b: number[]) => `${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}`;
  return (
    `M${mid(points.at(-1)!, points[0])}` +
    points.map((p, i) => `Q${p.join(" ")} ${mid(p, points[(i + 1) % points.length])}`).join("") +
    "Z"
  );
}
function land(id: number, big: boolean) {
  const random = seed(id);
  const d = shore(random);
  let detail = "";
  for (let n = 0; n < 27; n++) {
    const a = random() * Math.PI * 2;
    const x = Math.round(60 * Math.cos(a)),
      y = Math.round(Math.sin(a) * 28) - 7;
    detail += `<path d="M${x} ${y}l5 -1 -2 3h-7Z" fill="${n % 2 ? "#cbec65" : "#56a550"}"/>`;
  }
  return `
  <g transform="scale(${big ? 1.18 : 1})">
    <path d="${d}" fill="#66efc7" opacity=".32" transform="translate(0 5) scale(1.23 1.3)"/>
    <path d="${d}" fill="#13869a" transform="translate(1 10) scale(1.06 1.07)" stroke="#b3fff0" stroke-width="3"/>
    <path d="${d}" fill="#b87340" stroke="#21656a" stroke-width="3" transform="translate(0 7)"/>
    <path d="${d}" fill="#ffe6a1" stroke="#f3bc65" stroke-width="3" transform="translate(0 2)"/>
    <path d="${d}" fill="#459859" transform="translate(1 -3) scale(.89 .88)"/>
    <path d="${d}" fill="url(#grass)" transform="translate(0 -9) scale(.89 .86)" stroke="#cdf16e" stroke-width="2"/>
    <path d="${d}" fill="none" stroke="#eafff4" stroke-linecap="round" stroke-width="2" stroke-dasharray="19 14 9 40 6 20" transform="translate(1 7) scale(1.15 1.19)"/>
    ${detail}
  </g>`;
}

function dock(side: number) {
  return `<g transform="translate(${side * 56} 23) scale(${side} 1)">
    <path d="M-6 3 34 24 48 18 6-3Z" opacity=".46" fill="#147886"/>
    <path d="M-8-5 27 16 41 10 5-10Z" fill="#e9a45f" stroke="#6e4436" stroke-width="2.2"/>
    <path d="M1-1 12-6M8 4 20-2M16 8 27 2" stroke="#98603e" stroke-width="1.8"/>
    <path d="M26 7V18M39 2V11" stroke="#704236" stroke-width="4.4"/>
    <path d="M26 6V8M39 1V3" stroke="#ffe3a0" stroke-width="4"/>
  </g>`;
}

const palette = [
  "--hue:#ffcb56;--light:#ffe49c;--shade:#e2922e;--roof:#eb7843;--token:#365168",
  "--hue:#2386ff;--light:#68cdff;--shade:#184abe;--roof:#2584ed;--token:#1256cf",
  "--hue:#ff534a;--light:#ffaea0;--shade:#b8263e;--roof:#f24c39;--token:#d92f3b",
];

export function islandArt(island: Island, id: number) {
  const { kind, owner } = island;
  let top = "";
  switch (kind) {
    case "castle":
      top =
        tree(-63, 6, 0.86) + tree(62, 4, 0.73) + castle + tree(47, 18, 0.55) + stone(-48, 18, 0.51);
      break;
    case "port":
      top =
        tree(-33, -9, 0.89) +
        tree(36, -12, 0.74) +
        house(22, -3, 0.94) +
        house(-14, 11, 1.09, true) +
        tree(49, 10, 0.65);
      break;
    case "grove":
      top =
        tree(9, -14, 1.08) +
        tree(-25, -4, 1.27) +
        tree(37, 1, 0.93) +
        tree(3, 10, 0.93) +
        tree(-44, 10, 0.85) +
        stone(36, 13, 0.58);
      break;
    case "peak":
      top =
        peaks + tree(-39, 7, 0.81) + tree(-21, 12, 0.5) + tree(42, 9, 0.74) + stone(11, 10, 0.56);
      break;
    case "mill":
      top = tree(-41, 5, 0.73) + mill + tree(37, 6, 0.85) + tree(51, 12, 0.54);
      break;
  }
  if (owner && kind !== "castle") top += banner(kind === "mill" ? 38 : -43, 4, 0.98);
  const sign = id % 2 ? -1 : 1;
  return `<g style="${palette[owner]}">
    ${land(id, kind === "castle")}
    ${stone(-sign * 72, 24, 0.62)}${stone(-sign * 83, 29, 0.3)}
    ${kind === "port" || kind === "castle" ? dock(sign) : stone(sign * 65, 19, 0.46)}
    ${top}
  </g>`;
}

export function token(island: Island, phone: boolean) {
  const { owner, ships } = island;
  const width = ships < 10 ? 28 : 34;
  const edge = owner === 0 ? "#fffae1" : "#fffdf2";
  return `<g class="token" transform="translate(0 ${island.kind === "castle" ? 45 : 34}) scale(${phone ? 1.37 : 1})" style="${palette[owner]}">
    <rect x="${-width - 3}" y="-19" width="${width * 2 + 6}" height="46" rx="22" fill="#0e3858" opacity=".47"/>
    <rect x="${-width}" y="-20" width="${width * 2}" height="41" rx="19" fill="var(--token)" stroke="${ink}" stroke-width="6"/>
    <rect class="rim" x="${-width}" y="-20" width="${width * 2}" height="41" rx="19" fill="none" stroke="${edge}" stroke-width="3.4"/>
    <text y="10" text-anchor="middle" font-family="Changa,sans-serif" font-size="30" fill="#fffef4">${ships}</text>
  </g>`;
}

export function ship(side: number, scale: number) {
  return `<g transform="scale(${scale})" style="${palette[side]}" stroke="${ink}" stroke-width="3" stroke-linejoin="round">
    <ellipse rx="39" ry="6" cy="17" fill="#cafff5" stroke="none"/>
    <path d="M-29 1 32-2 23 13Q0 20-21 14Z" fill="#965332"/>
    <path d="M-33-4Q0-1 35-6L30 3Q2 8-30 4Z" fill="#ffda79"/>
    <path d="M-3 0V-55" stroke-width="4"/>
    <path d="M-2-55 18-50-2-45Z" fill="var(--hue)" stroke-width="2"/>
    <path d="M-8-45Q-28-29-26-8L-8-10Z" fill="#fff8ce"/>
    <path d="M1-42Q20-34 26-11L1-9Z" fill="#fff8ce"/>
    <path d="M3-31Q13-27 20-15L3-14Z" stroke="none" fill="var(--hue)"/>
  </g>`;
}

export function reef(point: Point, scale: number) {
  return `<g transform="translate(${point.x} ${point.y}) scale(${scale})">
    <ellipse rx="53" ry="19" fill="#80f6da" opacity=".32"/>
    <ellipse cy="2" rx="40" ry="12" fill="#d6fff6"/>
    ${stone(0, 0, 1.7)}${stone(-22, 7, 0.84)}${stone(21, 7, 0.66)}
  </g>`;
}
