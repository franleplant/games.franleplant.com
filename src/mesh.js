import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const TAU = 2 * Math.PI;
export const clamp = T.MathUtils.clamp;
export const lerp = T.MathUtils.lerp;
export const damp = T.MathUtils.damp;
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
const matte = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
const cube = new T.BoxGeometry();
const shapes = new Map();
function shape(id, make) {
  if (!shapes.has(id)) shapes.set(id, make());
  return shapes.get(id);
}
export class Batch {
  parts = [];
  add(source, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    let g = source.index ? source.toNonIndexed() : source.clone();
    g.deleteAttribute("uv");
    g.scale(sx, sy, sz);
    if (rx || ry || rz) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)));
    g.translate(x, y, z);
    if (!g.attributes.color) {
      const a = new Float32Array(g.attributes.position.count * 3);
      const color = new T.Color(c);
      for (let i = 0; i < a.length; i += 3) color.toArray(a, i);
      g.setAttribute("color", new T.BufferAttribute(a, 3));
    }
    this.parts.push(g);
  }
  box(c, x, y, z, w, h, d, ...rot) {
    this.add(cube, c, x, y, z, w, h, d, ...rot);
  }
  rock(c, x, y, z, w, h, d, ry = 0, detail = 0) {
    this.add(
      shape("r" + detail, () => new T.DodecahedronGeometry(1, detail)),
      c,
      x,
      y,
      z,
      w,
      h,
      d,
      0,
      ry,
    );
  }
  ball(c, x, y, z, w, h, d, ...rot) {
    this.add(
      shape("ball", () => new T.SphereGeometry(1, 24, 14)),
      c,
      x,
      y,
      z,
      w,
      h,
      d,
      ...rot,
    );
  }
  cyl(c, x, y, z, top, bottom, h, n = 12, ...rot) {
    this.add(
      shape([top, bottom, n].join("/"), () => new T.CylinderGeometry(top, bottom, 1, n)),
      c,
      x,
      y,
      z,
      1,
      h,
      1,
      ...rot,
    );
  }
  pole(c, a, b, r, rt = r, n = 7) {
    const up = V().subVectors(b, a),
      center = V().lerpVectors(a, b, 0.5);
    const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), up.clone().normalize());
    const rot = new T.Euler().setFromQuaternion(q);
    this.cyl(c, center.x, center.y, center.z, rt, r, up.length(), n, rot.x, rot.y, rot.z);
  }
  faces(points, indices, c, flat = true) {
    const source = new T.BufferGeometry().setFromPoints(points);
    source.setIndex(indices);
    if (!flat) source.computeVertexNormals();
    const g = source.toNonIndexed();
    if (flat) g.computeVertexNormals();
    this.add(g, c);
  }

  mesh(material = matte, shadows = true) {
    const mesh = new T.Mesh(mergeGeometries(this.parts), material);
    mesh.castShadow = mesh.receiveShadow = shadows;
    this.parts.length = 0;
    return mesh;
  }
}
export function spriteMap(draw, size = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
let glowMap;
function glowTexture() {
  return (glowMap ??= spriteMap((ctx, n) => {
    const g = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    for (const [p, a] of [
      [0, 1],
      [0.18, 0.65],
      [0.46, 0.19],
      [0.77, 0.035],
      [1, 0],
    ])
      g.addColorStop(p, "rgba(255,255,255," + a + ")");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
  }));
}
export function halo(c, size, opacity) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      color: c,
      map: glowTexture(),
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  sprite.scale.setScalar(size);
  return sprite;
}
