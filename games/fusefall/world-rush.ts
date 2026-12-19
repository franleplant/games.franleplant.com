import * as T from "three";
import { createSpirit } from "./spirits.ts";
import { tau } from "./world-mesh.ts";

// A copper rim, bright bevel and ten raised facets. The tips alternate
// with the valleys of the star, so each point has its own ridge.
export function star() {
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const tint = new T.Color();
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10;
    const x = -Math.sin(a),
      y = Math.cos(a);
    const ridge = i % 2 === 0;
    const vertex = (radius: number, depth: number, hex: number) => {
      const r = radius * (ridge ? 1 : 0.56);
      position.push(x * r, y * r, depth);
      tint.setHex(hex);
      color.push(tint.r, tint.g, tint.b);
    };
    const offset = position.length / 3;
    vertex(0.48, -0.07, 0x77251e);
    vertex(0.48, 0.012, 0x8e3516);
    vertex(0.414, 0.04, 0x8e3516);
    vertex(0.414, 0.04, y > 0 ? 0xfffee3 : 0xffb316);
    vertex(0.35, 0.079, y > 0 ? 0xfff394 : 0xffde37);
    const next = (offset + 5) % 50;
    for (const j of [0, 1, 3]) {
      const p = offset + j,
        q = next + j;
      index.push(p, q, p + 1, q, q + 1, p + 1);
    }
  }
  for (let i = 0; i < 10; i++) {
    const start = position.length / 3;
    for (const j of [i, (i + 1) % 10]) {
      const p = (j * 5 + 4) * 3;
      position.push(position[p], position[p + 1], position[p + 2]);
    }
    position.push(0, 0, 0.158);
    tint.setHex(
      [0xffd416, 0xffed4e, 0xffb10a, 0xffda15, 0xff9b0c, 0xffc310, 0xff9b0c, 0xffdc1b, 0xffbb0b, 0xffec46][i],
    );
    color.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b, 1, 0.91, 0.24);
    index.push(start, start + 1, start + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}

// Keep Kiri's animated silhouette and mask. Only the replay meshes get
// recolored, so the live spirit and its shadows are unaffected.
export function replaySpirit(scene: T.Scene) {
  const spirit = createSpirit(0);
  const tint = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const dark = new T.Color(0x075374),
    ice = new T.Color(0x8affff);
  const c = new T.Color();
  spirit.root.traverse((part) => {
    if (!(part instanceof T.Mesh)) return;
    const colors = part.geometry.getAttribute("color");
    for (let i = 0; i < colors.count; i++) {
      c.fromBufferAttribute(colors, i);
      const value = 0.3 * c.r + 0.5 * c.g + 0.2 * c.b;
      c.copy(dark).lerp(ice, T.MathUtils.smoothstep(value, 0, 0.72));
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    part.castShadow = false;
    part.material = tint;
  });
  scene.add(spirit.root);
  return { ...spirit, tint };
}
