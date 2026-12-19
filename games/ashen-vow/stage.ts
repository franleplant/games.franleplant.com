import type { OverlayFrame } from "./overlays.ts";

// A single bank across the lane avoids stacking a wash for every member
// of a pack. Its upper edge cools the sky at mane height. Lower down,
// bounce from the road lifts dark foliage behind the indigo cloth.
function bank(warm: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 96;
  const c = canvas.getContext("2d")!;
  const depth = c.createLinearGradient(0, 0, 0, canvas.height);
  depth.addColorStop(0, "#63557800");
  depth.addColorStop(0.29, warm ? "#68546a33" : "#42496933");
  depth.addColorStop(0.62, warm ? "#e9ad7f40" : "#9bbbd738");
  depth.addColorStop(0.81, warm ? "#f2bd9031" : "#aac8de29");
  depth.addColorStop(1, "#c19d8c00");
  c.fillStyle = depth;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const edges = c.createLinearGradient(0, 0, canvas.width, 0);
  edges.addColorStop(0, "#0000");
  edges.addColorStop(0.2, "#000");
  edges.addColorStop(0.77, "#000");
  edges.addColorStop(1, "#0000");
  c.globalCompositeOperation = "destination-in";
  c.fillStyle = edges;
  c.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

export function combatAtmosphere(c: CanvasRenderingContext2D) {
  const amber = bank(true);
  const blue = bank(false);
  return (frame: OverlayFrame, area: number) => {
    const warm = area === 0 || area === 3 || area === 4 || area === 8;
    const mist = warm ? amber : blue;
    // edge is the distance from the hero's origin to the right of the stage.
    const width = frame.edge / 0.782;
    c.drawImage(mist, frame.edge - width, -1.83, width, 1.73);
    for (const { e, p } of frame.actors) {
      if (e.kind !== 3) continue;
      const opacity = Math.min(1, Math.max(0, -p.y - 0.64));
      if (!opacity) continue;
      c.save();
      c.globalAlpha *= opacity;
      c.drawImage(
        mist,
        p.x - 1.5 * p.size,
        p.y - 1.55 * p.size,
        3 * p.size,
        1.92 * p.size,
      );
      c.restore();
    }
  };
}
