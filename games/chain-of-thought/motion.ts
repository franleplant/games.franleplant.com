import * as T from "three";
import type { Model } from "./models.ts";
import { bladeHand } from "./poses.ts";

const links = 26;
const folds = 6;
const { sin, cos, min, max } = Math;
const anchor = new T.Vector3(),
  root = new T.Vector3(),
  back = new T.Vector3();
const normal = new T.Vector3(),
  tangent = new T.Vector3(),
  across = new T.Vector3();
const next = new T.Vector3(),
  projected = new T.Vector3(),
  airflow = new T.Vector3();

function silk(short: boolean) {
  const geometry = new T.PlaneGeometry(1, 1, folds, links - 1);
  const colors = [];
  for (let i = 0; i < links; i++) {
    for (let j = 0; j <= folds; j++) {
      const edge = j === 0 || j === folds;
      const sheen = (edge ? 0.63 : j % 2 === 0 ? 0.9 : 1.13) * (1 - (0.16 * i) / links);
      colors.push(sheen, sheen, sheen);
    }
  }
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  (geometry.attributes.position as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
  const mesh = new T.Mesh(
    geometry,
    new T.MeshPhongMaterial({
      color: short ? 0xb21519 : 0xee2017,
      side: T.DoubleSide,
      vertexColors: true,
      shininess: 23,
      specular: 0xa6453a,
      emissive: 0x300000,
    }),
  );
  mesh.frustumCulled = false;
  return { mesh, nodes: [] as T.Vector3[], previous: [] as T.Vector3[] };
}

// Advect two silk tails through the wind. Only the first point is pinned.
// Inertial motion carries a turn down the cloth after a dash has stopped.
export class Scarf {
  tails = [silk(false), silk(true)];
  clear() {
    this.lag = 0;
    for (const tail of this.tails) {
      tail.nodes.length = 0;
      tail.previous.length = 0;
    }
  }
  update(rig: Model, time: number, dt: number) {
    rig.knot.getWorldPosition(anchor);
    back.set(0, 0, -1).transformDirection(rig.knot.matrixWorld);
    // Keep inertial displacements on a fixed clock even at 120 Hz.
    const h = 1 / 100;
    this.lag += min(0.09, dt);
    const steps = Math.floor(this.lag / h);
    this.lag -= steps * h;
    for (const [k, { mesh, nodes, previous }] of this.tails.entries()) {
      const spacing = k ? 0.094 : 0.136;
      if (!nodes.length) {
        for (let i = 0; i < links; i++) {
          const p = anchor.clone().addScaledVector(back, min(i, 3) * spacing * 0.62);
          p.x -= i * spacing * 0.92;
          p.y += sin(i * 0.23) * 0.116 - k * i * 0.007;
          p.z -= i * spacing * (k ? 0.52 : 0.17);
          nodes.push(p);
          previous.push(p.clone());
        }
      }
      root.copy(nodes[0]);
      const breeze = 0.215 / (1 + (8 * root.distanceTo(anchor)) / max(1, steps));
      for (let n = 0; n < steps; n++) {
        const t = time - (steps - n - 1) * h;
        nodes[0].lerpVectors(root, anchor, (n + 1) / steps);
        // Damped Verlet integration followed by length and bend constraints.
        for (let i = 1; i < links; i++) {
          const p = nodes[i],
            a = nodes[i - 1],
            old = previous[i];
          const q = i / (links - 1),
            phase = t * 6.5 - q * 7.4 + k * 0.75;
          next.subVectors(p, old).multiplyScalar(0.688).clampLength(0, 0.125);
          old.copy(p);
          p.add(next);
          p.x -= h * h * (49 + 8 * sin(t * 1.7));
          p.z += h * h * (22 * sin(phase) - k * 24 + 6);
          p.y +=
            h *
            h *
            ((nodes[0].y - p.y) * 43 - 11 - k * 8 + 28 * sin(phase + 0.49) + 9 * sin(phase * 2.7));
          if (i <= 4) {
            // Lead away from the neck before the crosswind catches the tip.
            p.addScaledVector(back, 0.009 * (5 - i));
          }
          airflow.set(
            -1,
            0.39 * sin(phase) - 0.137 * k + 0.144 * cos(phase * 1.48),
            0.28 * sin(phase + 0.74) - k * 0.44 - 0.082,
          );
          p.sub(a).normalize();
          if (i >= 2) p.lerp(projected.subVectors(a, nodes[i - 2]).normalize(), 0.215);
          p.lerp(airflow, breeze).setLength(spacing).add(a);
          p.y = max(0.045, p.y);
        }
      }
      if (!steps) {
        // During hit stop and at high refresh rates the anchor can move
        // between physics samples. Keep every link attached on these frames.
        nodes[0].copy(anchor);
        for (let i = 1; i < links; i++) {
          const p = nodes[i],
            a = nodes[i - 1];
          projected.copy(p);
          p.sub(a).setLength(spacing).add(a);
          previous[i].add(next.subVectors(p, projected));
        }
      }
      const attr = mesh.geometry.attributes.position;
      for (let i = 0; i < links; i++) {
        const p = nodes[i],
          q = i / (links - 1),
          phase = time * 7.7 - 8 * q + k;
        tangent.subVectors(nodes[min(i + 1, links - 1)], nodes[max(0, i - 1)]).normalize();
        across.set(0, 1, 0);
        if (Math.abs(tangent.y) > 0.97) across.set(0, 0, 1);
        across.addScaledVector(tangent, -across.dot(tangent)).normalize();
        normal.crossVectors(tangent, across);
        const roll = sin(phase * 0.73) * 0.7 + cos(phase * 1.37) * 0.22 + k * 0.32;
        const width = (k ? 0.087 : 0.147) * (1 - 0.34 * q) * (i === links - 1 ? 0.48 : 1);
        for (let j = 0; j <= folds; j++) {
          const x = (2 * j) / folds - 1;
          const pleat =
            (1 - x * x) * (0.28 * sin(phase + x * 4.6) + 0.16 * cos(phase * 1.46 + x * 2.7));
          next
            .copy(p)
            .addScaledVector(across, width * (x * cos(roll) - pleat * sin(roll)))
            .addScaledVector(normal, width * (x * sin(roll) + pleat * cos(roll)));
          if (i === links - 1) next.addScaledVector(tangent, width * (k ? -x : x) * 0.92);
          attr.setXYZ(i * (folds + 1) + j, next.x, next.y, next.z);
        }
      }
      attr.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
  }
  private lag = 0;
}

// Sample the swept blade at subframe intervals. Interpolating a unit
// direction keeps the tip at sword length around a fast change of heading.
const samples = 37;
const lifetime = 0.173;
const handle = new T.Vector3(),
  edge = new T.Vector3(),
  socket = new T.Vector3();
const shape = new T.Vector3();
type RecordFrame = { a: T.Vector3; b: T.Vector3; age: number };
function sample(out: T.Vector3, a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3, t: number) {
  const t2 = t * t,
    t3 = t2 * t;
  return out
    .copy(b)
    .multiplyScalar(1 - 2.5 * t2 + 1.5 * t3)
    .addScaledVector(a, -0.5 * t + t2 - 0.5 * t3)
    .addScaledVector(c, 0.5 * t + 2 * t2 - 1.5 * t3)
    .addScaledVector(d, 0.5 * (t3 - t2));
}
const vertexShader = `varying vec2 v;
void main(){ v=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
function ribbon(hue: T.Color) {
  const g = new T.PlaneGeometry(1, 1, 1, samples - 1);
  (g.attributes.position as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
  (g.attributes.uv as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { hue: { value: hue } },
      side: T.DoubleSide,
      vertexShader,
      fragmentShader: `
      varying vec2 v;uniform vec3 hue;
      void main(){
        float width=v.x, age=1.-v.y;
        float ink=sin(width*78. + 8.*age) + sin(width*187. - 13.*age);
        float bristle=smoothstep(.91,1.84,ink);
        float outer=smoothstep(.83,.94,width) * (1.-smoothstep(.95,1.,width));
        float opacity=smoothstep(.035,.92,v.y + .12*bristle);
        float grain=.049+.21*bristle;
        float edge=exp(-abs(width-.924)*105.);
        vec3 color=mix(.035*hue,hue,smoothstep(.23,.94,width));
        color=mix(color,vec3(1.,.965,.827),edge+.22*outer);
        gl_FragColor=vec4(color,opacity*(.29*width+grain*width+.47*outer+.49*edge));
      }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const bloom = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { hue: { value: hue } },
      vertexShader,
      fragmentShader: `
      varying vec2 v;uniform vec3 hue;
      void main(){
        float edge=abs(v.x-.925);
        float shine=exp(-edge*21.)+.38*exp(-abs(v.x-.784)*130.);
        float frame=sin(v.x*144.+v.y*9.);
        float motes=pow(max(0.,frame),8.);
        gl_FragColor=vec4(hue+vec3(.46,.33,.21)*shine,
          v.y*v.y*(shine+.13*motes)*smoothstep(0.,.34,v.x));
      }`,
    }),
  );
  bloom.frustumCulled = false;
  bloom.renderOrder = 2;
  mesh.add(bloom);
  return mesh;
}

export class SwordTrail {
  color = new T.Color(0xff3316);
  mesh = ribbon(this.color);
  history: RecordFrame[] = [];
  private previousHand?: T.Group;
  update(rig: Model, dt: number, active: boolean) {
    const frames = this.history;
    for (const f of frames) f.age += dt;
    while (frames.length && frames.at(-1)!.age >= lifetime) frames.pop();
    if (active) {
      const hand = bladeHand(rig);
      if (hand !== this.previousHand) frames.length = 0;
      this.previousHand = hand;
      // Both blades have identical fittings. Transform those socket offsets
      // through the current wrist so a backhand never spans the two swords.
      hand.updateWorldMatrix(true, false);
      handle.copy(rig.hilt.position).applyMatrix4(hand.matrixWorld);
      edge.copy(rig.tip.position).applyMatrix4(hand.matrixWorld);
      if (
        !frames.length ||
        handle.distanceToSquared(frames[0].a) + edge.distanceToSquared(frames[0].b) > 0.0002
      ) {
        frames.unshift({ a: handle.clone(), b: edge.clone(), age: 0 });
      }
    }
    const n = min(samples, frames.length);
    this.mesh.visible = n >= 2;
    if (n < 2) return;
    const { position, uv } = this.mesh.geometry.attributes;
    for (let i = 0; i < samples; i++) {
      const index = ((n - 1) * i) / (samples - 1),
        k = min(n - 2, Math.floor(index)),
        t = index - k;
      const a = frames[max(0, k - 1)],
        b = frames[k],
        c = frames[k + 1],
        d = frames[min(n - 1, k + 2)];
      const age = (b.age + (c.age - b.age) * t) / lifetime;
      sample(handle, a.a, b.a, c.a, d.a, t);
      sample(edge, a.b, b.b, c.b, d.b, t);
      const length = b.b.distanceTo(b.a);
      shape.subVectors(edge, handle).setLength(length);
      socket.copy(handle).addScaledVector(shape, 0.1 + 0.81 * age);
      edge.copy(handle).addScaledVector(shape, 1.07);
      uv.setY(2 * i, 1 - age);
      uv.setY(2 * i + 1, 1 - age);
      position.setXYZ(2 * i, socket.x, socket.y, socket.z);
      position.setXYZ(2 * i + 1, edge.x, edge.y, edge.z);
    }
    position.needsUpdate = true;
    uv.needsUpdate = true;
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
