import flashstep from "./flashstep.webp";
import channel from "./channel.webp";
import sprint from "./sprint.webp";
import sprintback from "./sprintback.webp";
import type { Cel } from "./hero-motion.ts";

type Cut = [number, number, number, number, number, number];
// Atlas coordinates in source pixels. The hip pivot follows the body through
// changes in scarf and sword length. The last column is standing-height scale.
export async function heroCels() {
  async function atlas(url: string, cuts: Cut[]): Promise<Cel[]> {
    const sheet = new Image();
    sheet.src = url;
    await sheet.decode();
    return cuts.map(([x, y, w, h, pivot, size]) => {
      const img = document.createElement("canvas");
      img.width = w;
      img.height = h;
      img.getContext("2d")!.drawImage(sheet, -x, -y);
      return { img, anchor: (pivot - x) / w, size };
    });
  }
  const [dash, channeling, legs, reverse] = await Promise.all([
    atlas(flashstep, [
      [20, 165, 437, 269, 256, 0.612],
      [550, 120, 389, 303, 773, 0.742],
      [1045, 114, 480, 323, 1282, 0.818],
      [32, 550, 386, 376, 253, 0.955],
      [532, 575, 452, 369, 740, 0.832],
      [1030, 662, 492, 289, 1295, 0.695],
    ]),
    atlas(channel, [
      [45, 89, 394, 361, 262, 0.826],
      [529, 55, 448, 396, 776, 0.918],
      [1075, 110, 402, 346, 1271, 0.705],
      [23, 517, 379, 477, 277, 1.084],
      [520, 515, 365, 475, 750, 1.047],
      [1027, 549, 429, 440, 1278, 0.976],
    ]),
    atlas(sprint, [
      [22, 48, 463, 395, 294, 0.832],
      [527, 47, 408, 423, 782, 0.851],
      [1036, 47, 429, 427, 1296, 0.86],
      [14, 538, 456, 424, 279, 0.87],
      [520, 544, 392, 449, 762, 0.899],
      [1033, 544, 406, 452, 1287, 0.889],
    ]),
    atlas(sprintback, [
      [22, 47, 425, 432, 289, 0.889],
      [522, 49, 471, 390, 783, 0.813],
      [1033, 47, 432, 429, 1309, 0.856],
      [17, 535, 395, 460, 273, 0.864],
      [520, 539, 398, 452, 774, 0.912],
      [1028, 544, 416, 409, 1290, 0.815],
    ]),
  ]);
  // Leading foot contact, compression, passing, toe-off, extension.
  const stride = [
    reverse[2],
    reverse[3],
    legs[2],
    legs[5],
    legs[3],
    legs[1],
    legs[4],
    reverse[5],
    reverse[4],
    reverse[1],
  ];
  return { dash, channeling, stride };
}
