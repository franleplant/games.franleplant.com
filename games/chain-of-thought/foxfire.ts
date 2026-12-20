import * as T from "three";
import type { Fight, Unit } from "./combat.ts";

// Each spine carries a full undercoat and two whorls of longer, swept-back
// tufts. All nine share one draw, including the strands at the silhouette.
function tails() {
  const path: number[] = [],
    mantle: number[] = [],
    indices: number[] = [];
  function lock(k: number, start: number, length: number, angle: number, size: number) {
    const steps = size ? 5 : 24,
      sides = size ? 5 : 11;
    for (let j = 0; j <= steps; j++)
      for (let i = 0; i <= sides; i++) {
        const n = path.length / 3,
          b = n - sides - 1;
        path.push(k, j / steps, i / sides);
        mantle.push(start, length, angle, size);
        if (i && j) indices.push(b - 1, b, n, b - 1, n, n - 1);
      }
  }
  for (let k = -4; k <= 4; k++) {
    lock(k, 0, 1, 0, 0);
    for (let j = 0; j < 14; j++) {
      const a = j * 2.39996 + k * 0.731;
      const end = 0.53 + (0.444 * j) / 13 + 0.021 * Math.sin(3 * a);
      const length = 0.27 + 0.075 * Math.sin(a * 1.9);
      lock(k, end - length, length, a, 0.44 + 0.072 * Math.cos(a * 3));
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(path, 3));
  geometry.setAttribute("mantle", new T.Float32BufferAttribute(mantle, 4));
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      sweep: { value: Array.from({ length: 9 }, () => new T.Vector3(0, 0, 1)) },
      age: { value: 0 },
      time: { value: 0 },
      pulse: { value: 0 },
      air: { value: 0 },
      droop: { value: 0 },
    },
    vertexShader: `
      uniform float age,time,pulse,air,droop;
      uniform vec3 sweep[9];
      attribute vec4 mantle;
      varying vec4 strand;
      varying vec3 lighting;
      vec3 path(float k,float t){
        float s = k*.25;
        float q = abs(s);
        float swing=t*t*(3.-2.*t);
        float wave=time*3.3-k*.82-5.7*t;
        float reach=.98+.061*pulse-.125*droop-.082*air;
        float arc=sin(t*3.141592);
        float hook=t*t*t*t;
        // Bend out from the hips. The outermost points return towards
        // the shoulders and the crown plumes sweep off the centreline.
        float x=s*(2.29*t+.09*swing-.292*hook+.191*arc);
        float y=(1.89-2.016*pow(q,1.46))*t-.278*arc;
        // Stagger the tips in depth so a side-on camera still sees
        // distinct swathes of colour, including in the charged vault.
        float z=-(1.98-.419*q)*t-.19*arc+.254*swing*sin(k*2.4+.34);
        z+=.151*sin(2.01*k+6.*t)*t-.133*hook*cos(2.4*k+time*2.03);
        vec3 drag=sweep[int(k+4.)];
        x+=t*(.147*sin(wave)+.51*drag.x*t)+.248*hook*cos(wave)+.105*sin(k+8.*t)*t;
        y+=t*(.168*cos(wave)+.121*sin(k*2.3-3.7*t))+.513*hook;
        y+=.24*t*pulse-(.32*droop+.64*air)*(1.-q*.79)*swing;
        z-=(.099*sin(wave*.74)+.46*air)*t;
        // Bend progressively so the roots stay seated in the belt.
        vec2 arcEnd = vec2(y*drag.z-z*drag.y, z*drag.z+y*drag.y);
        return vec3(.027*k,1.12,-.151)+vec3(x,mix(vec2(y,z),arcEnd,swing))*reach;
      }
      void main(){
        float k=position.x, f=position.y;
        float growth=smoothstep(0.,.52,age-.057*abs(k));
        float t=mantle.x+mantle.y*f;
        float r=t*growth;
        vec3 center=path(k,r);
        vec3 tangent=normalize(path(k,r+.005)-center);
        // Bias towards the mask to keep the local frame stable at vertical tips.
        vec3 right=normalize(cross(vec3(0.,1.,.82),tangent));
        vec3 up=cross(tangent,right);
        float curl=.64*sin(3.*t+k)+.34*t;
        float a=6.283185*position.z+curl;
        float width=.053*(1.-t)+.189*pow(max(.0,sin(3.141592*t*sqrt(t))),.96);
        width*=1.+.12*pulse;
        float ridge=.056*cos(5.*a+3.*t+2.*k);
        vec3 radial=cos(a)*right+sin(a)*up;
        vec3 offset=width*(1.+ridge)*radial;
        float shaft=0.;
        if(mantle.w>0.){
          // The ridge flares tangentially away from the core, with
          // a delayed roll at the tip that survives even at full draw.
          float roll=mantle.z+curl+f*(.34+.285*sin(2.*time+k+mantle.z-5.*t));
          vec3 outwards=cos(roll)*right+sin(roll)*up;
          vec3 comb=cross(tangent,outwards);
          float spread=f*f*(.095+.043*sin(mantle.z+5.*t+time*1.7));
          float h=width*mantle.w*sin(3.141592*f);
          offset=outwards*(width*(.52+.446*f)+spread+h*.67*cos(a))+comb*h*sin(a);
          radial=normalize(outwards*(cos(a)+.28)+comb*.69*sin(a));
          shaft=.49*f+.09*cos(mantle.z);
        }
        vec4 eye=modelViewMatrix*vec4(center+offset*growth,1.);
        vec3 normal=normalize(normalMatrix*radial);
        float nearSide=smoothstep(.15,1.56,eye.z-modelViewMatrix[3].z);
        float opacity=growth*(1.-.68*nearSide*smoothstep(-.2,.84,-modelViewMatrix[2].z))*(1.-.09*droop);
        strand=vec4(position.z,t,k+mantle.z,opacity);
        lighting=vec3(dot(normal,normalize(-eye.xyz)),normal.y*.5+.5,shaft);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      uniform float pulse;
      varying vec4 strand;
      varying vec3 lighting;
      void main(){
        float t=strand.y,k=strand.z;
        float a=6.283185*strand.x;
        float drift=a+.12*sin(8.*t+k)+.093*sin(3.*a+7.*t);
        float vein=cos(6.*drift+4.*t+k);
        float fur=.5+.5*sin(29.*drift+3.*sin(4.*a+3.*t+k));
        float light=.22+.45*lighting.y+.28*lighting.x+.111*vein+.21*fur+.65*lighting.z;
        float edge=t+.063*vein+.04*fur+.037*sin(4.*a+k)+.043*lighting.z;
        float trim=smoothstep(.595,.757,edge);
        float blaze=smoothstep(.746,.833,edge);
        float rim=pow(max(0.,1.-lighting.x),3.);
        vec3 coat=mix(vec3(.043,.002,.028),vec3(.621,.015,.112),smoothstep(.138,.58,t));
        coat=mix(coat,vec3(1.,.178,.066),trim);
        coat=mix(coat,vec3(1.,.838,.659),blaze);
        float gold=smoothstep(.726,.747,edge)*(1.-smoothstep(.747,.761,edge));
        vec3 col=coat*light*light+vec3(.203,.006,.051)*(.41+rim);
        col+=gold*vec3(1.,.493,.119)*.51;
        float run=smoothstep(.87,1.,cos(9.*drift+3.*t+k));
        col+=vec3(1.,.352,.126)*(.13*run+.32*rim*rim+.115*pulse);
        gl_FragColor=vec4(col,strand.w*(.91-.25*rim));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

export class SpiritFan {
  root = new T.Group();
  private fan?: ReturnType<typeof tails>;
  private previousYaw = 0;
  private heights = new Float32Array(9);
  // Fold the outer tails first, then extinguish the last one before the
  // fighter's dissolve finishes. Reuse the same geometry for the next duel.
  collapse(fraction: number) {
    if (!this.fan || !this.root.visible) return;
    const m = this.fan.material.uniforms;
    m.age.value = Math.min(m.age.value, Math.max(0, 0.76 - fraction));
    m.droop.value = Math.max(m.droop.value, Math.min(1, fraction * 1.8));
    if (!m.age.value) this.root.visible = false;
  }
  update(f: Fight, u: Unit, elapsed: number, reduce: boolean, pelvis?: T.Vector3) {
    this.root.visible = !!f.fox && f.secondPhase && u.hp > 0;
    if (!this.root.visible) {
      if (this.fan) this.fan.material.uniforms.age.value = 0;
      return;
    }
    if (!this.fan) {
      this.fan = tails();
      this.root.add(this.fan);
    }
    this.fan.visible = true;
    const m = this.fan.material.uniforms;
    if (pelvis) this.root.position.set(pelvis.x, pelvis.y - 1.12, pelvis.z);
    const yaw = this.root.parent?.rotation.y ?? 0;
    const arc = yaw - this.previousYaw;
    const velocity =
      reduce || !elapsed || !m.age.value
        ? 0
        : T.MathUtils.clamp(Math.atan2(Math.sin(arc), Math.cos(arc)) / (elapsed * 8), -1, 1);
    // A long central plume trails the pelvis through takeoff and keeps
    // rising as the body brakes. The shorter flanks catch up first.
    const height = this.root.position.y + (f.fox?.height ?? 0);
    for (const [i, drag] of m.sweep.value.entries()) {
      const flank = Math.abs(i - 4) / 4;
      const rate = 6.5 + 10 * flank + (i % 2) * 3;
      const decay = reduce || !m.age.value ? 0 : Math.exp(-rate * elapsed);
      this.heights[i] = height + (this.heights[i] - height) * decay;
      const pitch = reduce ? 0 : T.MathUtils.clamp(
        (this.heights[i] - height) * 0.36, -0.43, 0.39,
      );
      drag.set(
        velocity + (drag.x - velocity) * decay,
        Math.sin(pitch),
        Math.cos(pitch),
      );
    }
    this.previousYaw = yaw;
    m.age.value = reduce ? 1 : Math.min(1, m.age.value + elapsed);
    m.time.value = reduce ? 0 : f.time;
    const pop = Math.sin(Math.min(1, m.age.value * 1.23) * Math.PI);
    const load = Math.min(1, u.wind * 1.25 + u.swing * 3);
    m.pulse.value = reduce
      ? 0
      : Math.max(pop, T.MathUtils.lerp(m.pulse.value, load, 1 - Math.exp(-15 * elapsed)));
    m.air.value = (f.fox?.height ?? 0) * 0.43;
    m.droop.value = Math.min(1, u.stun * 3);
  }
}
