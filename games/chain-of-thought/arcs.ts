import * as T from "three";
import type { Effect } from "./combat.ts";

// Share geometry, hue and phase are the only parameters that change between
// frames. The spine and two loose edge strands travel at different speeds.
const ribbon = new T.PlaneGeometry(1, 1, 88, 7);
function crescent() {
  const material = new T.ShaderMaterial({
    uniforms: { phase: { value: 0 }, hue: { value: new T.Color() }, slash: { value: 1 } },
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    vertexShader: `
      varying vec2 thread;
      uniform float phase,slash;
      void main(){
        thread=uv;
        float t=uv.x;
        float line=uv.y;
        float taper=sin(t*3.141593);
        float spin=6.283185-slash*(1.87+.92*phase);
        float a=t*spin+slash*(phase*1.7-1.16);
        float scale=mix(1.,taper,slash);
        float r=1.-(1.-line)*(.14+.21*slash)*scale;
        vec3 p=vec3(cos(a)*r,slash*(t-.5)*.295,sin(a)*r);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec2 thread;
      uniform float phase,slash;
      uniform vec3 hue;
      void main(){
        float s=thread.x,y=thread.y;
        float mask=mix(.53+.27*sin(s*18.85),smoothstep(0.,.19,s)*smoothstep(0.,.33,1.-s),slash);
        float edge=smoothstep(.78,.93,y);
        float sparks=pow(.5+.5*sin(y*52.+s*13.+phase*7.),6.);
        float silk=smoothstep(.18,.26,y)*(1.-smoothstep(.26,.32,y));
        float a=pow(y,2.8)+.21*sparks+.22*silk;
        gl_FragColor=vec4(mix(hue,vec3(1.,.91,.69),edge),a*mask*(1.-phase)*(1.-phase)*1.32);
      }`,
  });
  return new T.Mesh(ribbon, material);
}

export class Arcs {
  group = new T.Group();
  slots = Array.from({ length: 16 }, () => ({
    mesh: crescent(),
    age: 0,
    duration: 0,
    radius: 0,
    cut: false,
  }));
  next = 0;
  constructor() {
    for (const { mesh } of this.slots) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.group.add(mesh);
    }
  }
  add(e: Effect, attack: boolean, pulse: boolean, color: number) {
    const slot = this.slots[this.next++ % this.slots.length];
    const { mesh } = slot;
    slot.age = 0;
    slot.radius = pulse ? Math.min(19, e.size) : attack ? Math.min(e.size * 2.78, 4.6) : 1.38;
    slot.duration = pulse ? 0.51 : attack ? 0.245 : 0.35;
    slot.cut = attack;
    mesh.position.set(e.x, attack ? 1.31 : 0.098, e.z);
    mesh.rotation.set(
      attack ? 0.29 : 0,
      e.angle,
      attack ? (this.next % 2 ? 0.31 : -0.36) : 0,
      "YXZ",
    );
    mesh.material.uniforms.hue.value.setHex(color);
    mesh.material.uniforms.slash.value = Number(attack);
    mesh.visible = true;
  }
  update(dt: number) {
    for (const slot of this.slots) {
      const { mesh } = slot;
      if (!mesh.visible) continue;
      const t = (slot.age += dt) / slot.duration;
      if (t >= 1) {
        mesh.visible = false;
        continue;
      }
      mesh.scale.setScalar(slot.radius * (1 - (slot.cut ? 0.59 : 0.91) * (1 - t) ** 3));
      mesh.material.uniforms.phase.value = t;
    }
  }
}
