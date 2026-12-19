import { sunSide } from "./stage-light.ts";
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

// The light shafts and distant fog contain only broad gradients. Bake
// them together at low resolution once per area or camera change.
function air(index: number, menu: boolean) {
  const [beam, , mist] = atmospheres[index];
  const c = surface(512, 384);
  // A cool upper sky, then banks of sunlit mist between the mountain
  // ridges. Leave the foreground stones outside this pass.
  const sky = c.createLinearGradient(0, 0, 0, 384);
  sky.addColorStop(0, menu ? "#27213c0c" : "#19234262");
  sky.addColorStop(0.4, "#222b4800");
  sky.addColorStop(0.61, mist + "0b");
  sky.addColorStop(0.83, mist + (menu ? "1d" : "36"));
  sky.addColorStop(1, mist + "12");
  c.fillStyle = sky;
  c.fillRect(0, 0, 512, 384);
  for (const [x, y, rx, ry, opacity] of [
    [174, 247, 212, 42, 0.13],
    [379, 283, 241, 56, 0.14],
    [219, 352, 321, 86, 0.17],
  ]) {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const haze = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    haze.addColorStop(0, beam);
    haze.addColorStop(0.48, beam + "91");
    haze.addColorStop(1, mist + "00");
    c.globalAlpha = opacity * (menu ? 0.68 : 1);
    c.fillStyle = haze;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  // A soft mask confines the shaft fan to the gap in the high clouds.
  const shafts = surface(512, 384);
  shafts.save();
  if (sunSide(index) < 0) {
    shafts.translate(512, 0);
    shafts.scale(-1, 1);
  }
  shafts.transform(1, 0, -0.55, 1, 0, 0);
  for (const [x, width, opacity] of [
    [361, 34, 0.12],
    [396, 12, 0.16],
    [426, 19, 0.09],
    [456, 6, 0.11],
  ]) {
    const light = shafts.createLinearGradient(x - width, 0, x + width, 0);
    light.addColorStop(0, beam + "00");
    light.addColorStop(0.74, beam);
    light.addColorStop(1, beam + "00");
    shafts.globalAlpha = opacity * (index >= 6 ? 0.58 : 1);
    shafts.fillStyle = light;
    shafts.fillRect(x - width, 0, width * 2, 384);
  }
  shafts.restore();
  const falloff = shafts.createLinearGradient(0, 0, 0, 384);
  falloff.addColorStop(0, "#fff0");
  falloff.addColorStop(0.23, "#fff2");
  falloff.addColorStop(0.6, "#ffff");
  falloff.addColorStop(0.96, "#fff0");
  shafts.globalCompositeOperation = "destination-in";
  shafts.fillStyle = falloff;
  shafts.fillRect(0, 0, 512, 384);
  c.drawImage(shafts.canvas, 0, 0);
  return c.canvas;
}

// A low-contrast patch of valley air behind the combatants, drawn before
// shadows and spells. The feathered edge leaves the open landscape intact.
export function battleMist(c: Context) {
  // A broad, cooler pocket of mist subdues the bright canopy at mane
  // height. Keep its lower edge above the boots and contact shadows.
  const canopy = surface(192, 128);
  canopy.scale(1.5, 1);
  const bank = canopy.createRadialGradient(64, 64, 0, 64, 64, 64);
  bank.addColorStop(0, "#36415887");
  bank.addColorStop(0.36, "#47576b72");
  bank.addColorStop(0.72, "#68778526");
  bank.addColorStop(1, "#77869600");
  canopy.fillStyle = bank;
  canopy.fillRect(0, 0, 128, 128);
  const brushes = atmospheres.map(([, , haze], i) => {
    const g = surface(128, 128);
    const ramp = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    ramp.addColorStop(0, i === 0 ? "#efcfaa56" : haze + "58");
    ramp.addColorStop(0.51, i === 0 ? "#dfc1b333" : haze + "30");
    ramp.addColorStop(1, haze + "00");
    g.fillStyle = ramp;
    g.fillRect(0, 0, 128, 128);
    return g.canvas;
  });
  return (area: number, x: number, y: number, size: number) => {
    // The keeper rigs stand 1.28–1.52 hero heights. Feather in by size
    // so a large foreground fighter never crosses a hard opacity cutoff.
    if (size > 1.2) {
      c.save();
      c.globalAlpha *= Math.min(1, (size - 1.2) / 0.16);
      c.drawImage(
        canopy.canvas,
        x - size * 1.13,
        y - size * 1.66,
        size * 2.19,
        size * 1.6,
      );
      c.restore();
    }
    const w = size * 0.87,
      h = size * 0.81;
    c.drawImage(
      brushes[area % brushes.length],
      x - w,
      y - h - size * 0.6,
      2 * w,
      2 * h,
    );
  };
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
      glow(
        fog,
        x,
        -0.76 - 0.14 * sin(time * 0.5 + j),
        width * 0.36,
        0.62,
        0.14,
      );
    }

    // Five rows of flagstones span about three standing heights at a 14°
    // camera angle. Keep all rows locked to the actor's planted foot speed.
    const tile = 5.84;
    const top = -0.89;
    const tileH = (tile * road.height) / road.width;
    for (let x = -(scroll % tile); x < width; x += tile) {
      c.drawImage(road, x, top, tile + 1 / body, tileH);
    }
    // Veil the high-contrast props and back edge of the road while
    // keeping the contact plane clear of fog.
    const valley = c.createLinearGradient(0, -1.61, 0, -0.08);
    const mist = atmospheres[index][2];
    valley.addColorStop(0, mist + "00");
    valley.addColorStop(0.49, mist + (menu ? "19" : "31"));
    valley.addColorStop(0.77, mist + "19");
    valley.addColorStop(1, mist + "00");
    c.fillStyle = valley;
    c.fillRect(0, -1.61, width, 1.53);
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
      const drift = r * (0.61 + sin(i + time * 2.1));
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + r + drift, y + r, x + drift, y + r * 2.4);
      c.quadraticCurveTo(x - r, y + r, x, y);
      c.fill();
    }
    c.restore();
  };
}
