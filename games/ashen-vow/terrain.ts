import stone from "./causeway.webp";
import reeds from "./reeds.webp";
import relics from "./shrine.webp";

type Context = CanvasRenderingContext2D;
type LandscapeFrame = {
  w: number;
  h: number;
  floor: number;
  body: number;
  scroll: number;
  t: number;
  stageIndex: number;
  menu: boolean;
  reduced: boolean;
};
const { sin, ceil } = Math;
const atmospheres = [
  // shaft color, ground tint, valley haze
  ["#ffdb8d", "#71321621", "#ac7159"],
  ["#86edff", "#093f7169", "#1d8ca0"],
  ["#ffdbba", "#a6ccf74d", "#97a2cc"],
  ["#ffe59b", "#10494850", "#658e83"],
  ["#ffa3a4", "#5015504d", "#c26381"],
  ["#5fffd7", "#053e726b", "#477ba6"],
  ["#b6faff", "#359dc078", "#68acbc"],
  ["#ffe6b6", "#36156d69", "#845494"],
  ["#ff8f32", "#a52c135c", "#b94811"],
];

function surface(w: number, h: number) {
  const node = document.createElement("canvas");
  node.width = w;
  node.height = h;
  return node.getContext("2d")!;
}

async function texture(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

// Match the centers of the outer bronze fasteners and feather across the
// join. Both sides then share the same stone and the chain stays intact.
function paving(img: HTMLImageElement) {
  const c = surface(1624, 600);
  const edge = surface(80, 600);
  edge.drawImage(img, -1664, 0);
  const mask = edge.createLinearGradient(0, 0, 80, 0);
  mask.addColorStop(0, "#000");
  mask.addColorStop(1, "#0000");
  edge.globalCompositeOperation = "destination-in";
  edge.fillStyle = mask;
  edge.fillRect(0, 0, 80, 600);
  c.drawImage(img, -40, 0);
  c.drawImage(edge.canvas, 0, 0);
  return c.canvas;
}

function halo(tint: string) {
  const c = surface(120, 120);
  const fill = c.createRadialGradient(60, 60, 0, 60, 60, 60);
  fill.addColorStop(0, tint);
  fill.addColorStop(0.34, tint + "7d");
  fill.addColorStop(1, tint + "00");
  c.fillStyle = fill;
  c.fillRect(0, 0, 120, 120);
  return c.canvas;
}

// The light, distant fog and vignette contain only broad gradients. Bake
// them together at low resolution once per area or camera change.
function air(index: number, menu: boolean) {
  const [beam, , mist] = atmospheres[index];
  const c = surface(512, 384);
  const g = c.createLinearGradient(0, 0, 0, 384);
  g.addColorStop(0, menu ? "#62231400" : "#03091dc2");
  g.addColorStop(0.48, menu || index >= 6 ? "#24142800" : "#110e2b39");
  g.addColorStop(0.77, menu ? "#13213a0d" : "#0a0b2669");
  g.addColorStop(1, menu ? "#0b132c5e" : "#03091cca");
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 384);
  c.save();
  c.translate(256, 210);
  c.scale(256, 214);
  const edge = c.createRadialGradient(0, 0, 0.48, 0, 0, 1.36);
  edge.addColorStop(0, "#04091b00");
  edge.addColorStop(1, menu ? "#070c2354" : "#080b1ad8");
  c.fillStyle = edge;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
  // Splayed shafts, with the same direction as the light on the peaks.
  c.save();
  if (index === 0 || index === 2 || index === 4) {
    c.translate(512, 0);
    c.scale(-1, 1);
  }
  c.transform(1, 0, -0.48, 1, 0, 0);
  for (const [x, width, a] of [
    [354, 50, 0.11],
    [414, 25, 0.14],
    [490, 38, 0.075],
    [449, 9, 0.08],
  ]) {
    const light = c.createLinearGradient(x - width, 0, x + width, 0);
    light.addColorStop(0, beam + "00");
    light.addColorStop(0.6, beam);
    light.addColorStop(1, beam + "00");
    c.fillStyle = light;
    c.globalAlpha = index >= 6 ? 0.23 * a : a;
    c.fillRect(x - width, 0, width * 2, 384);
  }
  c.restore();
  const haze = c.createLinearGradient(0, 249, 0, 384);
  haze.addColorStop(0, mist + "00");
  haze.addColorStop(0.8, mist + "5a");
  haze.addColorStop(1, mist + "00");
  c.fillStyle = haze;
  c.fillRect(0, 249, 512, 135);
  return c.canvas;
}

export async function terrain() {
  const [stoneArt, bank, props] = await Promise.all(
    [stone, reeds, relics].map(texture),
  );
  const road = paving(stoneArt);
  const fire = halo("#ff821c"),
    ember = halo("#ffbf4e"),
    corruption = halo("#cb2057");
  let lastArea = -1,
    veil: HTMLCanvasElement,
    fog: HTMLCanvasElement;
  return function landscape(c: Context, frame: LandscapeFrame) {
    const { w, h, floor, body, stageIndex, menu, reduced } = frame;
    const index = stageIndex % atmospheres.length;
    const area = menu ? -2 : index;
    const [beam, tint] = atmospheres[index];
    if (area !== lastArea) {
      veil = air(index, menu);
      fog = halo(beam);
      lastArea = area;
    }
    c.drawImage(veil, 0, 0, w, floor);
    // Work in the orthographic camera's units, one player height at a time.
    c.save();
    c.translate(0, floor);
    c.scale(body, body);
    const width = w / body,
      bottom = (h - floor) / body,
      scroll = frame.scroll / body;
    const time = reduced ? 0 : frame.t;
    const taint = Math.min(1, stageIndex / 8);
    const souls = index >= 6 ? fog : corruption;
    c.fillStyle = "#040a18";
    c.fillRect(0, -0.05, width, bottom + 0.06);

    function glow(
      img: HTMLCanvasElement,
      x: number,
      y: number,
      rx: number,
      ry: number,
      a: number,
    ) {
      c.globalAlpha = a;
      c.drawImage(img, x - rx, y - ry, 2 * rx, 2 * ry);
      c.globalAlpha = 1;
    }
    function prop(n: number, x: number, y: number, size: number, flip = false) {
      const sx = [0, 305, 615, 880][n],
        sw = [300, 295, 262, 320][n];
      const pw = (size * sw) / 400;
      c.save();
      c.translate(x, y);
      if (flip) c.scale(-1, 1);
      c.drawImage(props, sx, 0, sw, 400, -pw / 2, -size, pw, size);
      c.restore();
    }

    const spacing = index >= 6 ? 3.87 : 2.74;
    const offset = scroll * 0.87;
    const first = Math.floor(offset / spacing);
    function fixture(x: number, n: number, flip: boolean) {
      if (n === 3) {
        prop(3, x, -0.29, 1.16, flip);
        return;
      }
      const height = n === 2 ? 0.64 : 0.55;
      prop(n, x, -0.31, height, flip);
      if (n < 2) {
        const pulse = 0.93 + 0.05 * sin(12 * time + x) + 0.02 * sin(22 * time);
        glow(
          fire,
          x,
          -0.31 - height * (n === 1 ? 0.71 : 0.55),
          0.56,
          0.58,
          0.56 * pulse,
        );
        glow(
          ember,
          x,
          -0.31 - height * (n === 1 ? 0.71 : 0.55),
          0.2,
          0.15,
          0.43 * pulse,
        );
      }
    }
    if (menu) {
      fixture(0.22, 2, true);
      fixture(width - 0.22, 2, false);
    } else {
      for (let i = first - 1; i <= first + ceil(width / spacing); i++) {
        const x = 0.68 + i * spacing - offset;
        const kind =
          index === 6
            ? 2
            : index === 7
              ? i % 2
              : index === 8
                ? 0
                : (i + stageIndex) % 4;
        fixture(x, kind, i % 2 === 1);
      }
    }
    for (let j = 0; j < 3; j++) {
      const x = (0.1 + j * 0.36 + 0.06 * sin(time * 0.27 + j * 6.1)) * width;
      glow(fog, x, -0.48 - 0.12 * sin(time * 0.5 + j), width * 0.4, 0.52, 0.21);
    }

    // Five rows of flagstones span about three standing heights at a 14°
    // camera angle. Keep all rows locked to the actor's planted foot speed.
    const tile = 5.84;
    const top = -0.89;
    const tileH = (tile * road.height) / road.width;
    for (let x = -(scroll % tile); x < width; x += tile) {
      c.drawImage(road, x, top, tile + 1 / body, tileH);
    }
    const tone = c.createLinearGradient(0, -0.35, 0, 1.24);
    tone.addColorStop(0, tint);
    tone.addColorStop(0.36, tint);
    tone.addColorStop(0.47, "#070a2321");
    tone.addColorStop(0.72, "#04091b86");
    tone.addColorStop(1, "#040a18");
    c.fillStyle = tone;
    c.fillRect(0, -0.35, width, bottom + 0.36);
    if (!menu) {
      for (let i = first - 1; i <= first + ceil(width / spacing); i++) {
        if (index === 6 || (index < 6 && (i + stageIndex) % 4 >= 2)) continue;
        const x = 0.68 + i * spacing - offset;
        glow(fire, x, -0.22, 0.55, 0.16, 0.35);
        glow(ember, x, 0.01, 0.15, 0.39, 0.19);
      }
    }

    // Reeds and rocks on the near bank move faster than the playable deck.
    const step = menu ? width : 3.62;
    const drift = scroll * 1.28;
    for (
      let i = Math.floor(drift / step) - 1;
      i <= (width + drift + 2) / step;
      i++
    ) {
      const x = i * step - drift;
      const low = !menu && i % 2 !== 0;
      const y = 0.36 + 0.06 * sin(i * 3.7);
      c.drawImage(
        bank,
        0,
        low ? 210 : 0,
        1200,
        low ? 190 : 208,
        x - 1.82,
        y,
        3.63,
        0.61,
      );
      if (!low) {
        const center = x + (menu ? (i === 0 ? 0.34 : -0.34) : 0.09);
        prop(1, center, 0.95, 0.67);
        glow(fire, center, 0.48, 0.56, 0.45, 0.52 + 0.07 * sin(time * 15));
      }
      // A sickly underglow spreads beneath the roots in later circuits.
      if (taint > 0)
        glow(
          souls,
          x + 1.3,
          0.52,
          1.7,
          0.59,
          taint * (0.31 + 0.06 * sin(time * 2 + i)),
        );
    }
    const dark = c.createLinearGradient(0, 0.32, 0, 1.04);
    dark.addColorStop(0, "#03081900");
    dark.addColorStop(0.51, "#0509194f");
    dark.addColorStop(1, "#040a18");
    c.fillStyle = dark;
    c.fillRect(0, 0.32, width, bottom);
    // Sparse live coals above the stone lip.
    const count = 12 + Math.min(10, stageIndex * 2);
    for (let i = 0; i < count; i++) {
      const phase = (i * 0.395 + time * (0.21 + 0.024 * (i % 5))) % 1;
      const x =
        ((((i * 0.618 - scroll * 0.092 + 0.028 * sin(phase * 6 + i)) % 1) + 1) %
          1) *
        width;
      const y = 0.85 - phase * (0.58 + 0.28 * (i % 3));
      const r = 0.009 + 0.005 * (i % 3);
      const a = sin(phase * Math.PI);
      const cursed = i % 5 < 3 * taint;
      glow(cursed ? souls : ember, x, y, r * 4, r * 4, 0.34 * a);
      c.globalAlpha = a;
      c.fillStyle =
        index >= 6 ? beam : cursed ? "#ff556a" : i % 3 ? "#ff9835" : "#fff9bc";
      c.fillRect(x, y, r, r * 1.9);
    }
    c.restore();
  };
}
