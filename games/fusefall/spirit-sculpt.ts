import * as T from "three";

type Vec = [number, number, number];
type Vertex = [number, number, number, number];
const cloth = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x222132, shininess: 22 });
const glow = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

// Rows are closed contours. Share the seam so the curved fabric shades continuously,
// and batch every rigid part of a joint into a single indexed mesh.
export class Sculpt {
  points: number[] = [];
  colors: number[] = [];
  triangles: number[] = [];

  surface(
    sides: number,
    rows: number,
    at: (angle: number, row: number, column: number) => Vertex,
    open = false,
  ) {
    const color = new T.Color();
    let previous = 0;
    for (let j = 0; j <= rows; j++) {
      // Closed forms end in poles, so emit triangle fans at either end.
      const first = this.points.length / 3;
      const count = !open && (j === 0 || j === rows) ? 1 : sides;
      for (let i = 0; i < count; i++) {
        const [x, y, z, c] = at((i * Math.PI * 2) / sides, j, i);
        this.points.push(x, y, z);
        color.setHex(c);
        this.colors.push(color.r, color.g, color.b);
      }
      if (j)
        for (let i = 0; i < sides; i++) {
          const k = (i + 1) % sides;
          if (!open && j === 1) this.triangles.push(previous, first + k, first + i);
          else if (!open && j === rows) this.triangles.push(previous + i, previous + k, first);
          else
            this.triangles.push(
              previous + i,
              previous + k,
              first + i,
              previous + k,
              first + k,
              first + i,
            );
        }
      previous = first;
    }
  }

  oval(c: number, [x, y, z]: Vec, [w, h, d]: Vec, rz = 0, ry = 0, sides = 8) {
    const cz = Math.cos(rz),
      sz = Math.sin(rz),
      cy = Math.cos(ry),
      sy = Math.sin(ry);
    const steps = Math.floor(sides / 2);
    this.surface(sides, steps, (a, j) => {
      const t = (Math.PI * j) / steps;
      const dx = w * Math.cos(a) * Math.sin(t),
        dy = h * Math.cos(t),
        dz = d * Math.sin(a) * Math.sin(t);
      const u = dx * cz - dy * sz;
      return [x + u * cy + dz * sy, y + dy * cz + dx * sz, z - u * sy + dz * cy, c];
    });
  }

  // Sweep an elliptical brush from the root through two control points to a tip.
  plume(c: number, tip: number, width: number, depth: number, ...path: [Vec, Vec, Vec, Vec]) {
    const curve = new T.CubicBezierCurve3(
      ...(path.map((p) => new T.Vector3(...p)) as [T.Vector3, T.Vector3, T.Vector3, T.Vector3]),
    );
    const axis = new T.Vector3(0, 0, 1);
    const steps = [0, 0.15, 0.32, 0.52, 0.76, 1];
    const sizes = [0, 0.9, 1, 0.89, 0.52, 0];
    let p: T.Vector3, side: T.Vector3, up: T.Vector3;
    this.surface(6, steps.length - 1, (a, j) => {
      if (!a) {
        p = curve.getPoint(steps[j]);
        const tangent = curve.getTangent(steps[j]);
        side = new T.Vector3().crossVectors(axis, tangent).normalize();
        up = new T.Vector3().crossVectors(tangent, side);
        axis.copy(up);
      }
      const v = p
        .clone()
        .addScaledVector(side, Math.cos(a) * width * sizes[j])
        .addScaledVector(up, Math.sin(a) * depth * sizes[j]);
      return [v.x, v.y, v.z, j < 3 ? c : tip];
    });
  }

  mesh(luminous = false) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.triangles);
    if (!luminous) {
      g.computeVertexNormals();
      const n = g.getAttribute("normal"),
        c = g.getAttribute("color");
      for (let i = 0; i < c.count; i++) {
        const light = 0.42 * n.getY(i) + 0.12 * n.getZ(i) - 0.08 * n.getX(i);
        c.setXYZ(
          i,
          c.getX(i) * (0.87 + light),
          c.getY(i) * (0.84 + light),
          c.getZ(i) * (0.93 + light * 0.81),
        );
      }
    }
    const m = new T.Mesh(g, luminous ? glow : cloth);

    return m;
  }
}
