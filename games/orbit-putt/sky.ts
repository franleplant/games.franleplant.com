export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function canvas(w: number, h: number) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el.getContext("2d")!;
}

const palettes = [
  {
    sky: ["#161440", "#30256d", "#86459e"],
    glow: "#f365a7",
    planet: ["#fff5a8", "#ffb15d", "#fb6272", "#ac3178", "#4c246b"],
    ring: "#ffbc76",
  },
  {
    sky: ["#071e4a", "#15447f", "#3676ae"],
    glow: "#26cdc8",
    planet: ["#c6fff2", "#63edf2", "#4296ea", "#484dc4", "#242865"],
    ring: "#8bfffc",
  },
  {
    sky: ["#271335", "#681955", "#bf486d"],
    glow: "#ff995f",
    planet: ["#fffec3", "#ffd255", "#ff8b35", "#ff4251", "#982052"],
    ring: "#fff9ac",
  },
];
export function paintSky(
  el: HTMLCanvasElement,
  w: number,
  h: number,
  sector: number,
  home: boolean,
) {
  const ctx = el.getContext("2d")!;
  const scale = Math.min(2, 1900 / Math.max(w, h), devicePixelRatio);
  el.width = Math.ceil(w * scale);
  el.height = Math.ceil(h * scale);
  ctx.scale(scale, scale);
  const rnd = random(3349),
    theme = palettes[sector];
  const grad = ctx.createLinearGradient(0, 0, 0.35 * w, h);
  theme.sky.forEach((c, i) => grad.addColorStop(i / 2, c));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  function haze(x: number, y: number, r: number, tint: string, alpha: number) {
    const halo = ctx.createRadialGradient(x, y, 0, x, y, r);
    halo.addColorStop(0, tint);
    halo.addColorStop(1, tint + "00");
    ctx.globalAlpha = alpha;
    ctx.fillStyle = halo;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.globalAlpha = 1;
  }
  const unit = Math.min(w, h);
  const tall = w < h * 0.95;
  haze(w * 0.95, h * 0.85, w * 0.64, theme.glow, 0.42);
  haze(0, h * 0.6, unit * 0.86, "#3a70ff", 0.35);
  for (let i = 0; i < 88; i++) {
    const x = rnd() * w;
    const y = h * (1 - (x / w) * 0.69 + (rnd() - 0.5) * 0.34);
    haze(
      x,
      y,
      (0.04 + rnd() * 0.24) * unit,
      i % 2 ? theme.glow : "#806dff",
      0.045 + rnd() * 0.085,
    );
  }
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = ["#b7b5ff2f", "#ffbce32a", "#b7b5ff1d"][i];
    ctx.beginPath();
    ctx.ellipse(
      w * 0.45,
      h * 0.58,
      w * (0.76 + i * 0.1),
      h * (0.22 + i * 0.21),
      -0.39,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }
  function spark(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        d = i % 2 ? r * 0.24 : r;
      ctx.lineTo(x + d * Math.cos(a) * 0.76, y + d * Math.sin(a));
    }
    ctx.fill();
  }
  for (let i = 0; i < Math.max(300, (w * h) / 1300); i++) {
    const x = rnd() * w,
      y = rnd() * h,
      r = 0.35 + Math.pow(rnd(), 5) * 1.55;
    ctx.globalAlpha = 0.25 + rnd() * 0.65;
    const color = i % 4 ? "#ffe7ff" : "#8ffaff";
    if (i % 26 === 0) spark(x, y, r * 3 + 2, color);
    else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function planet(x: number, y: number, r: number, ring: boolean) {
    haze(x, y, r * 1.65, theme.glow, 0.42);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.32);
    ctx.scale(r, r);
    function rings(start: number) {
      for (const [size, thickness, color] of [
        [1.31, 0.025, theme.ring],
        [1.61, 0.137, theme.ring],
        [1.85, 0.045, "#fff3cc"],
        [2.01, 0.012, theme.ring],
      ] as const) {
        ctx.save();
        ctx.globalAlpha = 0.82;
        ctx.scale(1, 0.225);
        ctx.beginPath();
        ctx.arc(0, 0, size, start, start + Math.PI);
        ctx.strokeStyle = color;
        ctx.lineWidth = thickness;
        ctx.stroke();
        ctx.restore();
      }
    }
    if (ring) rings(Math.PI);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.clip();
    const body = ctx.createLinearGradient(0, -1, -0.4, 1);
    const colors = ring
      ? theme.planet
      : ["#caeaff", "#949aff", "#7857dc", "#562795", "#2c1a73"];
    colors.forEach((c, i) => body.addColorStop(i / 4, c));
    ctx.fillStyle = body;
    ctx.fillRect(-1, -1, 2, 2);
    for (let i = 0; i < 28; i++) {
      const y = rnd() * 1.98 - 0.99;
      ctx.strokeStyle = i % 3 ? "#fff9d32b" : "#8d19582e";
      ctx.lineWidth = rnd() * 0.1 + 0.007;
      ctx.beginPath();
      ctx.moveTo(-1.2, y);
      ctx.quadraticCurveTo(-0.2, y + 0.18, 0.95, y - 0.01);
      ctx.stroke();
    }
    const shade = ctx.createRadialGradient(0.4, -0.54, 0.35, 0.5, -0.6, 1.63);
    shade.addColorStop(0, "#ffda7400");
    shade.addColorStop(0.53, "#4b056918");
    shade.addColorStop(0.55, "#4c106957");
    shade.addColorStop(0.91, "#280854a8");
    shade.addColorStop(1, "#ff9efa4a");
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.strokeStyle = "#fff0dd82";
    ctx.lineWidth = 0.036;
    ctx.beginPath();
    ctx.arc(0, 0, 0.99, Math.PI * 1.15, Math.PI * 2.1);
    ctx.stroke();
    ctx.restore();
    if (ring) rings(0);
    ctx.restore();
  }
  if (tall) {
    planet(w * 0.92, h * (home ? 0.34 : 0.18), w * 0.205, true);
    planet(w * 0.07, h * 0.74, w * 0.08, false);
  } else {
    planet(
      home ? w * 0.51 : w * 0.125,
      h * 0.19,
      unit * (home ? 0.125 : 0.18),
      true,
    );
    planet(w * 0.956, h * (home ? 0.52 : 0.57), unit * 0.062, false);
  }
  for (let i = 0; i < 5; i++) {
    const x = w * rnd(),
      y = h * rnd(),
      size = unit * (0.06 + 0.15 * rnd());
    const g = ctx.createLinearGradient(x, y, x + size, y - size * 0.45);
    g.addColorStop(0, "#fffbc1a1");
    g.addColorStop(1, "#fffbc100");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + size, y - size * 0.45);
    ctx.lineTo(x, y + 1.8);
    ctx.fill();
  }
}
