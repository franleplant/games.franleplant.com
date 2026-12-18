import * as T from "three";
import type { Model } from "./models.ts";

const N = 22;
const v = new T.Vector3();
function strip(material: T.Material) {
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1, 1, N - 1), material);
  mesh.frustumCulled = false;
  return mesh;
}
// Fixed-length links keep both scarf tails tied to the knot as the body twists.
export class Scarf {
  tails = [0, 1].map((i) => {
    const mesh = strip(
      new T.MeshPhongMaterial({
        color: i ? 0xb21519 : 0xee2017,
        side: T.DoubleSide,
        shininess: 17,
        specular: 0x711010,
        emissive: 0x380000,
      }),
    );
    return { mesh, nodes: [] as T.Vector3[] };
  });
  clear() {
    for (const tail of this.tails) tail.nodes = [];
  }
  update(rig: Model, time: number, dt: number) {
    rig.knot.getWorldPosition(v);
    this.tails.forEach(({ mesh, nodes }, k) => {
      const pos = mesh.geometry.attributes.position;
      const spacing = k ? 0.107 : 0.145;
      if (!nodes.length)
        for (let i = 0; i < N; i++)
          nodes.push(v.clone().add(new T.Vector3(-spacing * i, 0, -i * 0.045)));
      nodes[0].copy(v);
      for (let i = 0; i < N; i++) {
        const p = nodes[i],
          t = i / N,
          phase = time * 6 - t * 6 + k;
        if (i) {
          p.x -= dt * (3.7 + Math.sin(time));
          p.z += dt * (0.34 + Math.sin(phase) * 1.35 - k * 1.4);
          p.y += dt * (v.y - p.y + 0.38 * Math.sin(phase) - k * 0.34) * 6;
          const a = nodes[i - 1];
          p.sub(a).setLength(spacing).add(a);
        }
        const w = (k ? 0.076 : 0.138) * (1 - t * 0.51) * (i === N - 1 ? 0.24 : 1);
        const b = Math.cos(phase) * 0.86;
        pos.setXYZ(2 * i, p.x, p.y + w, p.z + w * (b - 0.27));
        pos.setXYZ(2 * i + 1, p.x, p.y - w, p.z - w * (b - 0.27));
      }
      pos.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    });
  }
}

// A history of two blade sockets forms a continuous, tapering sheet in world space.
export class SwordTrail {
  color = new T.Color(0xff3316);
  mesh = strip(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { hue: { value: this.color } },
      side: T.DoubleSide,
      vertexShader: `varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0);}`,
      fragmentShader: `varying vec2 v; uniform vec3 hue;
    void main(){
      float rim=smoothstep(.87,.984,v.x);
      float streak=.42+.15*cos(v.x*48.0)+.07*sin(v.x*149.);
      gl_FragColor=vec4(mix(hue,vec3(1.,.9,.67),rim),v.y*v.y*(rim+streak*v.x));}`,
    }),
  );
  history: { a: T.Vector3; b: T.Vector3; age: number }[] = [];
  update(rig: Model, dt: number, active: boolean) {
    for (const p of this.history) p.age += dt;
    this.history = this.history.filter((p) => p.age < 0.165);
    if (active) {
      this.history.unshift({
        a: rig.hilt.getWorldPosition(new T.Vector3()),
        b: rig.tip.getWorldPosition(new T.Vector3()),
        age: 0,
      });
    }
    const n = Math.min(this.history.length, N);
    this.mesh.visible = n >= 2;
    if (n < 2) return;
    const pos = this.mesh.geometry.attributes.position;
    for (let i = 0; i < N; i++) {
      const { a, b, age } = this.history[Math.round((i * (n - 1)) / (N - 1))];
      this.mesh.geometry.attributes.uv.setY(2 * i, 1 - age / 0.165);
      this.mesh.geometry.attributes.uv.setY(2 * i + 1, 1 - age / 0.165);
      v.lerpVectors(a, b, 0.04 + (0.96 * age) / 0.165);
      pos.setXYZ(i * 2, v.x, v.y, v.z);
      pos.setXYZ(i * 2 + 1, b.x, b.y, b.z);
    }
    pos.needsUpdate = true;
    this.mesh.geometry.attributes.uv.needsUpdate = true;
  }
}

export class Shards {
  mesh = new T.InstancedMesh(
    new T.OctahedronGeometry(0.09),
    new T.MeshPhongMaterial({
      color: 0xc2b5a1,
      emissive: 0x421300,
      specular: 0xf9ddb4,
      shininess: 15,
    }),
    180,
  );
  dummy = new T.Object3D();
  chips: { p: T.Vector3; v: T.Vector3; age: number; spin: number }[] = [];
  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  scatter(x: number, z: number, size: number) {
    for (let i = 0; i < 15 * size; i++) {
      const a = i * 2.4,
        speed = 1 + Math.random() * 5;
      this.chips.push({
        p: new T.Vector3(x, Math.random() * 1.8, z),
        v: new T.Vector3(Math.cos(a) * speed, Math.random() * 8, Math.sin(a) * speed),
        age: 0,
        spin: a,
      });
    }
    this.chips = this.chips.slice(-180);
  }
  update(dt: number) {
    this.chips = this.chips.filter((p) => p.age < 0.94);
    this.mesh.count = this.chips.length;
    for (const [i, o] of this.chips.entries()) {
      o.age += dt;
      o.v.y -= 21 * dt;
      o.p.addScaledVector(o.v, dt);
      if (o.p.y < 0.06) {
        o.p.y = 0.06;
        o.v.y = Math.abs(o.v.y) * 0.41;
        o.v.x *= 0.56;
        o.v.z *= 0.56;
      }
      this.dummy.position.copy(o.p);
      this.dummy.rotation.set(o.spin * o.age, o.spin + o.age * 21, 18 * o.age);
      this.dummy.scale.set(1, 0.5, 2.4).multiplyScalar(1 - o.age);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
