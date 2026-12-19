import * as T from "three";

// Decode once at model construction. Coordinates are signed 1/16384 units
// stored as per-axis deltas, then triangle indices as an independent stream.
export function sculpture(data: string) {
  const raw = atob(data);
  let cursor = 0;
  function read() {
    let n = 0;
    for (let i = 0; i <= 28; i += 7) {
      const b = raw.charCodeAt(cursor++);
      n |= (b & 127) << i;
      if (b < 128) return n;
    }
    throw new Error("Invalid sculpt integer");
  }
  function delta() {
    const d = read();
    return (d >>> 1) ^ -(d & 1);
  }
  const n = read(),
    count = read();
  if (n <= 0 || count <= 0 || count % 3 || 3 * n + count > raw.length)
    throw new Error("Invalid sculpt length");
  const points = new Float32Array(n * 3),
    uv = new Float32Array(n * 2);
  const indices = n < 65536 ? new Uint16Array(count) : new Uint32Array(count);
  for (let i = 0; i < points.length; i++) points[i] = (points[i - 3] ?? 0) + delta() / 16384;
  for (let i = 0; i < n; i++) {
    uv[2 * i] = 0.5 + points[i * 3] * 2;
    uv[2 * i + 1] = 0.5 + points[i * 3 + 1] * 2;
  }
  let id = 0;
  for (let i = 0; i < count; i++) {
    id += delta();
    if (id < 0 || id >= n) throw new Error("Invalid sculpt index");
    indices[i] = id;
  }
  if (cursor !== raw.length) throw new Error("Unexpected sculpt bytes");
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(points, 3));
  geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}
