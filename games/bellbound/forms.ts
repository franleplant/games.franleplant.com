import * as T from "three";

export const tau = Math.PI * 2;
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function tint(c: number, n: number) {
  return new T.Color(c).multiplyScalar(n).getHex();
}
const cube = new T.BoxGeometry();
const low = new T.IcosahedronGeometry(1);
const bud = new T.IcosahedronGeometry(1, 1);
const orb = new T.SphereGeometry(1, 20, 14);
const shapes = new Map<string, T.BufferGeometry>();
function cached(id: string, make: () => T.BufferGeometry) {
  const existing = shapes.get(id);
  if (existing) return existing;
  const shape = make();
  shapes.set(id, shape);
  return shape;
}

// Pack a whole island or animated part into one draw call. The soft skylight and
// warm highlights are baked once, using the transformed normals of each shape.
export class Forms {
  pos: number[] = [];
  rgb: number[] = [];
  indices: number[] = [];
  put(
    geo: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    w = 1,
    h = 1,
    d = 1,
    rx = 0,
    ry = 0,
    rz = 0,
    light = true,
  ) {
    const start = this.pos.length / 3;
    const rot = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, "YXZ"));
    const coord = v();
    const normal = v();
    const color = new T.Color(c);
    const { position, normal: n } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      coord
        .set(position.getX(i) * w, position.getY(i) * h, position.getZ(i) * d)
        .applyQuaternion(rot);
      this.pos.push(x + coord.x, y + coord.y, z + coord.z);
      if (!light) {
        this.rgb.push(color.r, color.g, color.b);
        continue;
      }
      normal
        .set(n.getX(i) / w, n.getY(i) / h, n.getZ(i) / d)
        .applyQuaternion(rot)
        .normalize();
      const key = Math.max(0, -0.58 * normal.x + 0.77 * normal.y + 0.23 * normal.z);
      const rim = Math.pow(Math.max(0, -0.85 * normal.z + 0.5 * normal.y), 4);
      const sky = normal.y * 0.19;
      this.rgb.push(
        color.r * (0.55 + key * 0.82 + sky) + rim * 0.32,
        color.g * (0.55 + key * 0.72 + sky) + rim * 0.22,
        color.b * (0.71 + key * 0.43 + sky) + rim * 0.16,
      );
    }
    if (geo.index)
      for (let i = 0; i < geo.index.count; i++) this.indices.push(start + geo.index.getX(i));
    else for (let i = 0; i < position.count; i++) this.indices.push(start + i);
  }
  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.put(cube, c, x, y, z, w, h, d, rx, ry, rz);
  }
  ball(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.put(orb, c, x, y, z, w, h, d, rx, ry, rz);
  }
  leaf(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.put(low, c, x, y, z, w, h, d, rx, ry, rz);
  }
  bush(c: number, x: number, y: number, z: number, w: number, h = w, d = w) {
    this.put(bud, c, x, y, z, w, h, d);
  }
  post(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    base = r,
    sides = 12,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const ratio = base / r;
    const geo = cached("p" + sides + ":" + ratio, () =>
      new T.CylinderGeometry(1, ratio, 1, sides).toNonIndexed(),
    );
    this.put(geo, c, x, y, z, r, h, r, rx, ry, rz);
  }
  ring(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    tube: number,
    rx = Math.PI / 2,
    ry = 0,
    rz = 0,
  ) {
    const geo = cached("r" + tube / r, () => new T.TorusGeometry(1, tube / r, 6, 32));
    this.put(geo, c, x, y, z, r, r, r, rx, ry, rz, false);
  }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.rgb, 3));
    g.setIndex(this.indices);
    return new T.Mesh(g, paint);
  }
}
const paint = new T.MeshBasicMaterial({ vertexColors: true });
export const ringGeometry = new T.RingGeometry(0.95, 1, 48).rotateX(-Math.PI / 2);
export function ripple(color: number, alpha = 0.85) {
  return new T.Mesh(
    ringGeometry,
    new T.MeshBasicMaterial({ color, transparent: true, opacity: alpha, depthWrite: false }),
  );
}
let mask: T.Texture;
export function halo(color: number, size: number, opacity: number, add = true) {
  if (!mask) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    const radial = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    radial.addColorStop(0, "#fff");
    radial.addColorStop(0.38, "#ffffff77");
    radial.addColorStop(1, "#ffffff00");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 128, 128);
    mask = new T.CanvasTexture(canvas);
  }
  const mat = new T.SpriteMaterial({
    map: mask,
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    blending: add ? T.AdditiveBlending : T.NormalBlending,
  });
  const sprite = new T.Sprite(mat);
  sprite.scale.set(size, size, 1);
  return sprite;
}
