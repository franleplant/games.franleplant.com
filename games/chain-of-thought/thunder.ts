import * as T from "three";
import type { Storm } from "./storm.ts";

// A hot core and three orbiting filaments share a single dynamic mesh.
// Each curve is expanded in view space so even a bolt fired straight down
// the lens keeps its outline. The reflection uses the same world path.
const steps = 48;
const strands = 4;
const along = new T.Vector3(),
  side = new T.Vector3(),
  center = new T.Vector3();

export class Discharge {
  private geometry = new T.BufferGeometry();
  private position = new T.BufferAttribute(
    new Float32Array(2 * (steps + 1) * strands * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  private shader = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { power: { value: 1 }, axis: { value: new T.Vector3() } },
    vertexShader: `
    attribute vec3 offset;
    varying vec2 ray;
    uniform float power;
    uniform vec3 axis;
    void main(){
      ray=offset.xy;
      vec4 p=viewMatrix*vec4(position,1.);
      vec3 dir=mat3(viewMatrix)*axis;
      vec2 d=dir.xy*p.z-p.xy*dir.z;
      p.xy+=normalize(vec2(-d.y,d.x)+vec2(1e-6))*offset.z*power;
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader: `
    varying vec2 ray;
    uniform float power;
    const vec3 hue=vec3(.02,.72,1.);
    void main(){
      float d=abs(ray.x);
      float core=1.-smoothstep(.04,.22,d);
      float blaze=exp(-d*3.8);
      float thread=exp(-abs(d-.31-.088*sin(ray.y*71.))*57.);
      vec3 rgb=mix(hue,vec3(.93,1.,1.),core);
      gl_FragColor=vec4(rgb,power*(blaze+core+.4*thread)*(1.-smoothstep(.71,1.,d)));
    }`,
  });
  readonly mesh = new T.Mesh(this.geometry, this.shader);
  constructor() {
    const index: number[] = [],
      offsets: number[] = [];
    for (let k = 0; k < strands; ++k) {
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const radius = k ? 0.132 : 0.57 + 0.17 * Math.sin(t * Math.PI);
        for (const s of [-1, 1]) offsets.push(s, t, radius * s);
        const n = 2 * (k * (steps + 1) + i);
        if (i) index.push(n - 2, n - 1, n, n - 1, n + 1, n);
      }
    }
    this.geometry.setIndex(index);
    this.geometry.setAttribute("offset", new T.Float32BufferAttribute(offsets, 3));
    this.geometry.setAttribute("position", this.position);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }
  update(s: Storm, mouth: T.Vector3, reduced: boolean) {
    const beam = s.beam;
    this.mesh.visible = !!beam?.fired;
    if (!beam?.fired) return;
    const age = (beam.time - beam.delay) / 0.32;
    this.shader.uniforms.power.value = 1 - age * age;

    const phase = reduced ? 0 : Math.floor(age * 8);
    along.set(beam.to.x - mouth.x, 0.23 - mouth.y, beam.to.z - mouth.z);
    side.set(along.z, 0, -along.x).normalize();
    this.shader.uniforms.axis.value.copy(along);
    let n = 0;
    for (let k = 0; k < strands; ++k) {
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const curl = 2.094 * k + 16 * t - age * 9;
        const hash = i * 49.421 + phase * 74 + k * 16;
        const j = (reduced ? 0.042 : k ? 0.214 : 0.082) * Math.sin(hash);
        const w = Math.min(1, t * 10);
        const r = k ? (0.33 + 0.19 * Math.sin(t * 13 + phase)) * w : 0;
        center
          .copy(mouth)
          .addScaledVector(along, t)
          .addScaledVector(side, Math.sin(curl) * r + w * j);
        center.y = Math.max(
          0.07,
          center.y + Math.cos(curl) * r + j * w - Math.sin(t * Math.PI) * 0.47,
        );
        this.position.setXYZ(n++, center.x, center.y, center.z);
        this.position.setXYZ(n++, center.x, center.y, center.z);
      }
    }
    this.position.needsUpdate = true;
  }
}
