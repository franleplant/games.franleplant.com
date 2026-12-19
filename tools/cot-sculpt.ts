import { Buffer } from "node:buffer";

// Keep sculpt data in the offline game bundle. Number vertices on first use
// so face indices remain local even when Blender emits subdivided face sets.
export function pack(vertices: number[], triangles: number[]) {
  if (!vertices.length || vertices.length % 3 || !triangles.length || triangles.length % 3)
    throw new Error("Invalid sculpt dimensions");
  const ids = new Map<number, number>(),
    points: number[] = [],
    faces: number[] = [];
  for (const id of triangles) {
    if (!Number.isInteger(id) || id < 0 || id * 3 >= vertices.length)
      throw new Error("Invalid sculpt index");
    if (!ids.has(id)) {
      ids.set(id, ids.size);
      for (let k = 0; k < 3; k++) {
        const x = vertices[id * 3 + k];
        if (!Number.isFinite(x) || Math.abs(x) > 8) throw new Error("Check sculpt scale");
        points.push(Math.round(x * 16384));
      }
    }
    faces.push(ids.get(id)!);
  }
  const bytes: number[] = [];
  function write(n: number) {
    while (n >= 128) {
      bytes.push(128 | (n & 127));
      n >>>= 7;
    }
    bytes.push(n);
  }
  function encode(data: number[], stride: number) {
    for (let i = 0; i < data.length; i++) {
      const delta = data[i] - (data[i - stride] ?? 0);
      write((delta << 1) ^ (delta >> 31));
    }
  }
  write(points.length / 3);
  write(faces.length);
  encode(points, 3);
  encode(faces, 1);
  return Buffer.from(bytes).toString("base64");
}
