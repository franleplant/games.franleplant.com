// Mutable vector interface shared by the canvas effects and stage lights.
// Matrix snapshots come from the Rust pose graph in column-major order.
import * as wasm from "./wasm.ts";
class ArtVector {
  x = 0;
  y = 0;
  z = 0;
  matrixWorld!: Float64Array;
  constructor(x = 0, y = 0, z = 0) {
    this.set(x, y, z);
  }
  set(x: number, y: number, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  copy(v: ArtVector) {
    return this.set(v.x, v.y, v.z);
  }
  clone() {
    return new ArtVector(this.x, this.y, this.z);
  }
  addScaledVector(v: ArtVector, s: number) {
    return this.set(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s);
  }
  add(v: ArtVector) {
    return this.addScaledVector(v, 1);
  }
  sub(v: ArtVector) {
    return this.addScaledVector(v, -1);
  }
  subVectors(a: ArtVector, b: ArtVector) {
    return this.set(a.x - b.x, a.y - b.y, a.z - b.z);
  }
  multiplyScalar(s: number) {
    return this.set(this.x * s, this.y * s, this.z * s);
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }
  length() {
    return Math.sqrt(this.lengthSq());
  }
  normalize() {
    return this.multiplyScalar(1 / (this.length() || 1));
  }
  lerp(v: ArtVector, t: number) {
    return this.set(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t, this.z + (v.z - this.z) * t);
  }
  applyMatrix4(m: Float64Array | { elements: number[] }) {
    const e = "elements" in m ? m.elements : m,
      { x, y, z } = this;
    return this.set(
      e[0] * x + e[4] * y + e[8] * z + e[12],
      e[1] * x + e[5] * y + e[9] * z + e[13],
      e[2] * x + e[6] * y + e[10] * z + e[14],
    );
  }
  getWorldPosition(out: ArtVector) {
    return out.copy(this);
  }
  updateWorldMatrix() {} // The stage publishes all sockets together before lighting.
}
wasm.ensureWasm();
wasm.bindArtVectors({ Vector3: ArtVector });
