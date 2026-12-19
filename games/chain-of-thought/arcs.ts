import * as T from "three";
import type { Effect } from "./combat.ts";

// One shared strip. A cut sweeps around one side of the target, a shockwave
// unfurls in three curling crests over the floor. The blade trail is separate.
const ribbon = new T.PlaneGeometry(1, 1, 88, 7);
function crescent() {
  const material = new T.ShaderMaterial({
    uniforms: {
      phase: { value: 0 },
      hue: { value: new T.Color() },
      slash: { value: 1 },
    },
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
        float spin=mix(6.283185,3.68-1.23*phase,slash);
        float a=t*spin+phase*(.31+1.38*slash)-1.09*slash;
        float scale=mix(1.,taper,slash);
        float lift=.5+.5*sin(18.84956*t-phase*2.1);
        float crest=(1.-slash)*lift*lift;
        float r=1.-(1.-line)*(.23+.12*crest+.14*slash)*scale;
        r+=.024*crest*(1.-phase);
        float rise=crest*(1.-line)*line*(1.-phase)*.31;
        vec3 p=vec3(cos(a)*r,slash*(t-.5)*.32+rise,sin(a)*r);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec2 thread;
      uniform float phase,slash;
      uniform vec3 hue;
      void main(){
        float s=thread.x,y=thread.y;
        float lift=.5+.5*sin(s*18.84956-phase*2.1);
        float mask=mix(.28+.72*lift,smoothstep(0.,.27,s)*smoothstep(0.,.24,1.-s),slash);
        float core=abs(y-.875);
        float line=1.-smoothstep(.016,.059+.32*fwidth(y),core);
        float feather=exp(-core*5.2);
        float curl=s*18.84956-phase*2.1;
        float tress=abs(y-.57+.153*sin(curl));
        float hair=exp(-tress*57.)+.53*exp(-abs(y-.24+.11*cos(curl))*89.);
        float ink=sin(81.*y+curl)+sin(134.*y-curl*2.);
        float flecks=smoothstep(.92,1.8,ink)*smoothstep(.17,.8,y);
        float power=1.-phase;
        float alpha=(.58*feather+.79*line+.59*hair+.31*flecks)*mask*power*power;
        vec3 color=mix(hue,vec3(1.,.94,.75),.65*line+.23*hair);
        gl_FragColor=vec4(color,alpha*(1.12-.21*slash));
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
    const short = e.kind === "armor" || e.kind === "clash";
    slot.radius = short
      ? 1.53
      : pulse
        ? Math.min(19, e.size)
        : attack
          ? Math.min(e.size * 2.32, 3.9)
          : 1.38;
    slot.duration = short ? 0.21 : pulse ? 0.53 : attack ? 0.228 : 0.35;
    slot.cut = attack;
    mesh.position.set(e.x, attack ? 1.31 : 0.098, e.z);
    mesh.rotation.set(
      attack ? 0.29 : 0,
      e.angle,
      attack ? (this.next % 2 ? 0.31 : -0.36) : 0,
      "YXZ",
    );
    mesh.material.uniforms.hue.value.setHex(e.kind === "armor" ? 0xffad59 : color);
    mesh.material.uniforms.slash.value = Number(attack);
    mesh.visible = true;
    return mesh;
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
      mesh.scale.setScalar(slot.radius * (1 - (slot.cut ? 0.57 : 0.75) * (1 - t) ** 3));
      mesh.material.uniforms.phase.value = t;
    }
  }
}
