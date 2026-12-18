import * as T from "three";

export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function repeat(data: Uint8Array<ArrayBuffer>, size: number) {
  const map = new T.DataTexture(data, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Lay out a sheet of armour once. Bake seams, fasteners, vents and the raised
// edges of access hatches into a filtered relief map shared by all the meshes.
function plating() {
  const size = 512;
  const rand = random(6716);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#242424";
  g.fillRect(0, 0, size, size);
  for (let x = 0; x < size; ) {
    const w = Math.min(size - x, (2 + Math.floor(3 * rand())) * 32);
    for (let y = 0; y < size; ) {
      const h = Math.min(size - y, (2 + Math.floor(4 * rand())) * 32);
      const paint = Math.round(158 + 55 * rand());
      const cut = rand() < 0.5 ? 2 : 12;
      g.beginPath();
      g.moveTo(x + 2, y + 2);
      g.lineTo(x + w - cut, y + 2);
      g.lineTo(x + w - 2, y + cut);
      g.lineTo(x + w - 2, y + h - 2);
      g.lineTo(x + cut, y + h - 2);
      g.lineTo(x + 2, y + h - cut);
      g.closePath();
      g.fillStyle = `rgb(${paint},${paint},${paint})`;
      g.fill();
      g.strokeStyle = "#eeeeee";
      g.lineWidth = 1.5;
      g.stroke();
      for (const u of [x + 10, x + w - 10]) {
        for (let v = y + 12; v < y + h - 8; v += 28) {
          g.fillStyle = "#f4f4f4";
          g.fillRect(u, v, 4, 5);
          g.fillStyle = "#444444";
          g.fillRect(u, v, 4, 3.5);
        }
      }
      if (w >= 64 && h >= 64 && rand() < 0.3) {
        g.fillStyle = "#686868";
        for (let i = 0; i < 4; i++) g.fillRect(x + 19, y + h - 36 + i * 6, w - 38, 4);
      } else if (w >= 96 && h >= 96) {
        g.strokeStyle = "#707070";
        g.lineWidth = 2;
        g.strokeRect(x + w - 62, y + 16, 38, 35);
        g.fillStyle = "#626262";
        g.fillRect(x + w - 55, y + 38, 15, 6);
      }
      y += h;
    }
    x += w;
  }

  // Anisotropic streaks in the direction of airflow, flecks of chipped paint.
  for (let i = 0; i < 5900; i++) {
    g.fillStyle = rand() > 0.5 ? "#ffffff39" : "#00000038";
    g.fillRect(rand() * size, rand() * size, 0.6 + rand() * 2, rand() ** 4 * 36 + 0.5);
  }
  const pixels = g.getImageData(0, 0, size, size).data;
  const data = new Uint8Array(size * size * 4);
  const mask = size - 1;
  const grey = (x: number, y: number) => pixels[4 * ((x & mask) + size * (y & mask))];
  for (let y = 0, k = 0; y < size; y++)
    for (let x = 0; x < size; x++, k += 4) {
      data[k] = Math.min(255, grey(x, y) + (rand() - 0.5) * 22);
      data[k + 1] = 128 + (grey(x - 1, y) - grey(x + 1, y)) * 0.49;
      data[k + 2] = 128 + (grey(x, y - 1) - grey(x, y + 1)) * 0.49;
      data[k + 3] = 255;
    }
  const sheet = repeat(data, size);
  sheet.anisotropy = 4;
  return sheet;
}

// Periodic noise fields at different frequencies. Sharing these mipmaps
// between rock, ocean and sky keeps the full-screen shader light on phones.
function noise() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const rand = random(9624);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const mix = (a: number, b: number, t: number) => a + t * (b - a);
  for (const [channel, cells] of [8, 16, 32, 64].entries()) {
    const values = Float32Array.from({ length: cells * cells }, rand);
    const field = (x: number, y: number) => values[(x % cells) + cells * (y % cells)];
    for (let i = 0; i < size * size; i++) {
      const u = ((i % size) * cells) / size;
      const v = (Math.floor(i / size) * cells) / size;
      const x = Math.floor(u),
        y = Math.floor(v);
      const t = smooth(u - x);
      data[4 * i + channel] =
        255 *
        mix(
          mix(field(x, y), field(x + 1, y), t),
          mix(field(x, y + 1), field(x + 1, y + 1), t),
          smooth(v - y),
        );
    }
  }
  return repeat(data, size);
}

function create() {
  return {
    sector: { value: 1 },
    grain: { value: noise() },
    plates: { value: plating() },
  };
}

const shared = new WeakMap<T.Texture, ReturnType<typeof create>>();

export function surfaces(sky: T.Texture) {
  let maps = shared.get(sky);
  if (!maps) {
    maps = create();
    shared.set(sky, maps);
  }
  return maps;
}
