import * as T from "three";
import type { Fight, Unit } from "./combat.ts";

// Nine closed, tapered volumes share one draw call. Build a circular
// parameter grid, then curve its local frame along each animated spine.
function tails() {
  const path: number[] = [],
    indices: number[] = [];
  const steps = 24,
    sides = 10;
  for (const lock of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) {
    for (let j = 0; j <= steps; j++)
      for (let i = 0; i <= sides; i++) {
        const k = path.length / 3,
          b = k - sides - 1;
        path.push(lock, j / steps, i / sides);
        if (i && j) indices.push(b - 1, b, k, b - 1, k, k - 1);
      }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(path, 3));
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      inertia: { value: 0 },
      age: { value: 0 },
      time: { value: 0 },
      pulse: { value: 0 },
      air: { value: 0 },
      droop: { value: 0 },
      calm: { value: 0 },
    },
    vertexShader: `
      uniform float age,time,pulse,air,droop,calm,inertia;
      varying vec4 strand;
      varying vec2 lighting;
      vec3 path(float k,float t){
        float s = k*.25;
        float q = abs(s);
        float swing = t*t*(3.-2.*t);
        float wave=time*3.8-k*.82-5.2*t;
        float reach=.96+.098*pulse-.125*droop-.082*air;
        float arc=sin(t*3.141592);
        float curl=sin(6.283*t+.36*k);
        float x=s*(2.15*t+.14*swing+.076*t*curl);
        float y=(2.02-1.93*pow(q,1.46))*t-.255*arc;
        float z=-(2.18-.649*q)*t-.225*arc+.173*t*sin(k*2.2);
        x += t*(.162*sin(wave)+.41*inertia*t);
        y += t*(.131*cos(wave)+.113*sin(k*1.91-2.9*t))+.22*t*t*t;
        y += .16*t*pulse-(.32*droop+.639*air)*(1.-q*.79)*swing;
        z -= (.114*sin(wave*.74)+.46*air)*t;
        return vec3(.027*k,1.12,-.151)+vec3(x,y,z)*reach;
      }
      void main(){
        float k = position.x;
        float growth = smoothstep(0.,.52,age-.057*abs(k));
        float t = position.y;
        float r = t*growth;
        vec3 center=path(k,r);
        vec3 tangent=normalize(path(k,r+.005)-center);
        vec3 right=normalize(cross(tangent,vec3(1.,0.,0.)));
        vec3 binormal=cross(tangent,right);
        float a=6.283185*position.z+.74*sin(3.*t+k)+.42*t;
        float ridge=sin(4.*a+7.*t+2.*k);
        float width=.057*(1.-t)+.178*pow(max(.0,sin(3.141592*t*sqrt(t))),.83);
        width *= .94+.08*ridge+.13*pulse;
        vec3 radial=cos(a)*right+sin(a)*binormal;
        vec4 eye=modelViewMatrix*vec4(center+radial*width*growth,1.);
        vec3 normal=normalize(normalMatrix*radial);
        float nearSide = smoothstep(.15,1.56,eye.z-modelViewMatrix[3].z);
        float opacity = growth*(1.-.47*nearSide)*(1.-.13*droop-.13*calm);
        strand = vec4(position.z,t,k,opacity);
        lighting=vec2(dot(normal,normalize(-eye.xyz)),normal.y*.5+.5);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      uniform float time,pulse;
      varying vec4 strand;
      varying vec2 lighting;
      void main(){
        float t=strand.y,k=strand.z;
        float a=6.283185*strand.x;
        float w=7.*t+1.2*k-3.8*time;
        float drift=a+.23*sin(w)+.1*sin(2.*w);
        float band=sin(4.*drift+4.*t);
        float fur=.5+.5*sin(25.*drift+3.*sin(4.*a+3.*t+k));
        float streak=smoothstep(.77,.98,cos(6.*drift+2.8*t+k));
        float light=.31*lighting.y+.48*lighting.x+.13*band+.08*fur;
        float flare=smoothstep(.526,.84,t+.082*band+.033*fur);
        vec3 base=mix(vec3(.093,.003,.117),vec3(.88,.012,.204),smoothstep(.07,.61,t));
        vec3 silk=mix(base,vec3(1.,.35,.145),flare);
        silk=mix(silk,vec3(1.,.908,.59),flare*(.33+.66*light));
        vec3 col=silk*(.54+.64*light)+vec3(.7,.13,.14)*streak*(.38+t);
        col+=vec3(1.,.31,.183)*(.16*fur*t+.21*pulse);
        float alpha=(.35+.49*smoothstep(.06,.72,lighting.x)+.155*streak)*strand.w;
        gl_FragColor=vec4(col,alpha);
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
    m.inertia.value = !m.age.value
      ? 0
      : T.MathUtils.lerp(m.inertia.value, velocity, 1 - Math.exp(-8 * elapsed));
    this.previousYaw = yaw;
    m.age.value = reduce ? 1 : Math.min(1, m.age.value + elapsed);
    m.time.value = reduce ? 0 : f.time;
    const pop = Math.sin(Math.min(1, m.age.value * 1.23) * Math.PI);
    m.pulse.value = reduce ? 0 : Math.max(pop, Math.min(1, u.wind * 1.25 + u.swing * 3));
    m.air.value = (f.fox?.height ?? 0) * 0.43;
    m.droop.value = Math.min(1, u.stun * 3);
    m.calm.value = Number(reduce);
  }
}
