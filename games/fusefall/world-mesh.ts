import * as T from "three";

export type Point = [number, number, number];
export const tau = Math.PI * 2;
export function seed(n: number) {
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Profile a chamfered stone block. Separate normals on the rim catch the sun
// without tessellating the flat faces.
function block(w: number, h: number, d: number, r: number) {
  const v: number[] = [],
    idx: number[] = [];
  const b = Math.min(r * 0.55, h * 0.29);
  const ring = (y: number, i: number) => {
    for (let k = 0; k < 4; k++) {
      const x = (w * 0.5 - r) * (k === 0 || k === 3 ? 1 : -1),
        z = (d * 0.5 - r) * (k < 2 ? 1 : -1);
      for (let j = 0; j <= 1; j++) {
        const a = ((k + j) * tau) / 4;
        v.push(x + Math.cos(a) * (r - i), y, z + Math.sin(a) * (r - i));
      }
    }
  };
  for (let i = 0; i < 2; i++) {
    const n = v.length / 3;
    ring(i === 0 ? -h / 2 : h / 2 - b, 0);
    ring(i === 0 ? h / 2 - b : h / 2, i === 0 ? 0 : b);
    for (let j = 0; j < 8; j++) {
      const a = n + j,
        c = n + ((j + 1) % 8);
      idx.push(a, a + 8, c, c, a + 8, c + 8);
    }
  }
  const n = v.length / 3;
  ring(h / 2, b);
  for (let j = 1; j < 7; j++) idx.push(n, n + j + 1, n + j);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const colors = [0.5, 0.85, 1.21, 1.28, 1].flatMap((value) => Array(24).fill(value));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return g;
}

const up = new T.Vector3(0, 1, 0),
  vertex = new T.Vector3(),
  normal = new T.Vector3(),
  mat = new T.Matrix4(),
  nm = new T.Matrix3(),
  q = new T.Quaternion(),
  angles = new T.Euler(),
  cube = new T.BoxGeometry(),
  pebble = new T.OctahedronGeometry(1),
  fruit = new T.SphereGeometry(1, 8, 5);
type Rotation = Point | T.Quaternion;
export const stone = new T.MeshLambertMaterial({ vertexColors: true });
export const bright = new T.MeshBasicMaterial({ vertexColors: true });

// Bake the garden ornaments, plants and multi-part props into indexed meshes.
export class Model {
  private vertices: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  add(shape: T.BufferGeometry, p: Point, s: Point, c: number, r: Rotation = [0, 0, 0]) {
    mat.compose(
      new T.Vector3(...p),
      Array.isArray(r) ? q.setFromEuler(angles.set(...r, "YXZ")) : r,
      new T.Vector3(...s),
    );
    nm.getNormalMatrix(mat);
    const pos = shape.attributes.position,
      ns = shape.attributes.normal,
      colors = shape.attributes.color;
    const tint = new T.Color(c),
      base = this.vertices.length / 3;
    for (let i = 0; i < pos.count; i++) {
      vertex.fromBufferAttribute(pos, i).applyMatrix4(mat);
      normal.fromBufferAttribute(ns, i).applyNormalMatrix(nm);
      this.vertices.push(vertex.x, vertex.y, vertex.z);
      this.normals.push(normal.x, normal.y, normal.z);
      if (colors) this.colors.push(colors.getX(i) * tint.r, colors.getY(i) * tint.g, colors.getZ(i) * tint.b);
      else {
        const f = shape === pebble ? 0.86 + pos.getY(i) * 0.32 : 1;
        this.colors.push(tint.r * f, tint.g * f, tint.b * f);
      }
    }
    if (shape.index) for (const i of shape.index.array) this.indices.push(i + base);
    else for (let i = 0; i < pos.count; i++) this.indices.push(base + i);
  }

  box(p: Point, s: Point, c: number, b = 0, r?: Rotation) {
    if (b) this.add(block(...s, b), p, [1, 1, 1], c, r);
    else this.add(cube, p, s, c, r);
  }

  oval(p: Point, s: Point, c: number, r?: Rotation, round = false) {
    this.add(round ? fruit : pebble, p, s, c, r);
  }

  rod(a: Point, b: Point, r: number, c: number, top = r, n = 8) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      dir = end.clone().sub(start);
    this.add(
      new T.CylinderGeometry(top, r, dir.length(), n),
      start.lerp(end, 0.5).toArray(),
      [1, 1, 1],
      c,
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
    );
  }

  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.vertices, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.indices);
    return g;
  }

  build(scene: T.Object3D, material: T.Material = stone, shadow = true) {
    const mesh = new T.Mesh(this.geometry(), material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    scene.add(mesh);
    return mesh;
  }
}

const scratch = new T.Object3D(),
  tint = new T.Color();
export class Batch extends T.InstancedMesh {
  constructor(scene: T.Object3D, g: T.BufferGeometry, m: T.Material, max: number, shadow = false) {
    super(g, m, max);
    scene.add(this);
    this.castShadow = this.receiveShadow = shadow;
    this.frustumCulled = false;
    this.count = 0;
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  put(x: number, y: number, z: number, w = 1, h = w, d = w, color = 0xffffff, ry = 0, rx = 0, rz = 0) {
    if (this.count >= this.instanceMatrix.count) return;
    scratch.position.set(x, y, z);
    scratch.rotation.set(rx, ry, rz, "YXZ");
    scratch.scale.set(w, h, d);
    scratch.updateMatrix();
    this.setMatrixAt(this.count, scratch.matrix);
    this.setColorAt(this.count++, tint.setHex(color));
    this.instanceMatrix.needsUpdate = true;
    this.instanceColor!.needsUpdate = true;
  }
}
