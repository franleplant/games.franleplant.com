import * as T from "three";
export type V = [number, number, number];
type Paint = string | T.Color;
const palette = new Map<string, T.Color>();
function tint(s: Paint) {
  if (typeof s !== "string") return s;
  if (!palette.has(s)) palette.set(s, new T.Color(s));
  return palette.get(s)!;
}
export function lighter(s: Paint, n: number) {
  return tint(s).clone().multiplyScalar(n);
}
// Static scenery batches share a single vertex-colour draw call. All
// local models use +x to starboard and -z towards the bow.
export class MeshKit {
  coords: number[] = [];
  shades: number[] = [];
  x = 0;
  y = 0;
  z = 0;
  c = 1;
  s = 0;
  origin(x: number, y: number, z: number, a = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.c = Math.cos(a);
    this.s = Math.sin(a);
  }
  local(x: number, y: number, z: number): V {
    return [
      this.x + this.c * x - this.s * z,
      this.y + y,
      this.z + this.s * x + this.c * z,
    ];
  }
  triangle(a: V, b: V, c: V, color: Paint, light = 1) {
    const col = tint(color);
    for (const v of [a, b, c]) {
      this.coords.push(...this.local(...v));
      this.shades.push(col.r * light, col.g * light, col.b * light);
    }
  }
  quad(a: V, b: V, c: V, d: V, color: Paint, light = 1) {
    this.triangle(a, b, c, color, light);
    this.triangle(a, c, d, color, light);
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: Paint,
  ) {
    const l = x - w / 2,
      r = x + w / 2,
      t = y + h / 2,
      b = y - h / 2,
      n = z - d / 2,
      f = z + d / 2;
    this.quad([l, t, n], [l, t, f], [r, t, f], [r, t, n], color, 1.13);
    this.quad([l, b, n], [l, b, f], [r, b, f], [r, b, n], color, 0.36);
    this.quad([l, b, f], [r, b, f], [r, t, f], [l, t, f], color, 0.86);
    this.quad([l, b, n], [r, b, n], [r, t, n], [l, t, n], color, 0.66);
    this.quad([l, b, n], [l, b, f], [l, t, f], [l, t, n], color, 0.54);
    this.quad([r, b, n], [r, b, f], [r, t, f], [r, t, n], color, 0.98);
  }
  rod(a: V, b: V, r1: number, r2: number, color: Paint, n = 8) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize();
    const h = axis
      .clone()
      .cross(
        Math.abs(axis.y) > 0.9
          ? new T.Vector3(0, 0, 1)
          : new T.Vector3(0, 1, 0),
      )
      .normalize();
    const w = axis.clone().cross(h);
    const vertex = (p: V, r: number, i: number): V => {
      const ang = (i * 2 * Math.PI) / n;
      return new T.Vector3(...p)
        .addScaledVector(h, Math.cos(ang) * r)
        .addScaledVector(w, Math.sin(ang) * r)
        .toArray();
    };
    let prev = vertex(a, r1, 0),
      end = vertex(b, r2, 0);
    for (let i = 1; i <= n; i++) {
      const v = vertex(a, r1, i),
        u = vertex(b, r2, i);
      this.quad(
        prev,
        v,
        u,
        end,
        color,
        0.78 + 0.28 * Math.cos(((i - 0.5) * 6.283) / n),
      );
      this.triangle(end, u, b, color, 1.12);
      this.triangle(prev, v, a, color, 0.46);
      prev = v;
      end = u;
    }
  }
  post(
    x: number,
    z: number,
    base: number,
    h: number,
    r1: number,
    r2: number,
    col: Paint,
    n = 10,
  ) {
    this.rod([x, base, z], [x, base + h, z], r1, r2, col, n);
  }
  geo() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.coords, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.shades, 3));
    return g;
  }
  // Batches let both the main camera and its reflection cull whole blocks.
  blocks(color: string) {
    const group = new T.Group();
    const tiles = new Map<number, MeshKit>();
    for (let i = 0; i < this.coords.length; i += 9) {
      const key =
        Math.floor(this.coords[i] / 102) * 64 +
        Math.floor(this.coords[i + 2] / 102);
      let tile = tiles.get(key);
      if (!tile) {
        tile = new MeshKit();
        tiles.set(key, tile);
      }
      for (let j = i; j < i + 9; j++) {
        tile.coords.push(this.coords[j]);
        tile.shades.push(this.shades[j]);
      }
    }
    for (const tile of tiles.values()) group.add(tile.build(color));
    return group;
  }
  build(color = "#ffffff") {
    return new T.Mesh(
      this.geo(),
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        vertexColors: true,
        color,
      }),
    );
  }
}
export function lettering(
  str: string,
  fg: string,
  bg: string,
  w: number,
  h: number,
) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = 'italic 1000 210px "Barlow", Arial, sans-serif';
  ctx.fillStyle = fg;
  ctx.fillText(str, 512, 137, 950);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, side: T.DoubleSide }),
  );
}
export function dispose(node: T.Object3D) {
  node.traverse((obj) => {
    const mesh = obj as T.Mesh;
    mesh.geometry?.dispose();
    const mat = mesh.material as T.MeshBasicMaterial | undefined;
    mat?.map?.dispose();
    mat?.dispose();
  });
  node.removeFromParent();
}
