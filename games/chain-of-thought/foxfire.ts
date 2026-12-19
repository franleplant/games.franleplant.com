import * as T from "three";
import type { Fight, Unit } from "./combat.ts";

// Nine brushstrokes travel along separate curves in the Fox's local space.
// Expand each stroke in the view plane so it holds its shape at sword range.
function tails() {
  const path: number[] = [],
    indices: number[] = [];
  const steps = 32;
  for (const lock of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) {
    for (let j = 0; j <= steps; j++) {
      const k = path.length / 3;
      for (const side of [-1, 1]) path.push(lock, j / steps, side);
      if (j) indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(path, 3));
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      age: { value: 0 },
      time: { value: 0 },
      pulse: { value: 0 },
      air: { value: 0 },
      droop: { value: 0 },
      calm: { value: 0 },
    },
    vertexShader: `
      uniform float age,time,pulse,air,droop,calm;
      varying vec4 strand;
      vec3 path(float k,float t){
        float s = k*.25;
        float q = abs(s);
        float swing = t*t*(3.-2.*t);
        float wave = time*4.3-k*.82-6.4*t;
        float curl = sin(6.28*t + k*.23)*t;
        float reach = (.94+.115*pulse-.18*droop-.1*air);
        float x = s*(1.95*swing+.27*t+.32*sin(t*3.14)+.28*curl);
        float y = (2.14-2.55*pow(q,1.6))*t-.36*sin(3.14*t)+.17*curl;
        float z = -(1.95-.28*q)*t-.28*sin(3.14*t)+.31*t*sin(k*2.2);
        x += t*(.203*sin(wave)+.048*sin(2.1*wave));
        y += t*(.13*cos(wave)+.177*sin(k*1.9-2.9*t))+.24*pow(t,6.);
        y += .21*t*pulse-(.47*droop+.64*air)*swing;
        z -= (.29*sin(wave*.81)+.45*air)*t;
        return vec3(.029*k,1.12-.15*droop,-.195)+vec3(x,y,z)*reach;
      }
      void main(){
        float k = position.x;
        float growth = smoothstep(0.,.52,age-.057*abs(k));
        float t = position.y;
        float r = t*growth;
        vec4 base = modelViewMatrix*vec4(path(k,0.),1.);
        vec4 tip = modelViewMatrix*vec4(path(k,1.),1.);
        vec4 eye = modelViewMatrix*vec4(path(k,r),1.);
        // Use a common axis for the entire plume. A local tangent reverses
        // at a sharp curl viewed end-on and folds the strip through itself.
        vec2 axis = tip.xy-base.xy;
        vec2 side = normalize(vec2(axis.y,-axis.x)+.000001);
        float spread = smoothstep(.085,1.3,length(axis));
        vec2 mid = base.xy+axis*r;
        eye.xy = mid + side*dot(eye.xy-mid,side)*spread;
        float width = .048+.275*pow(max(0.,sin(3.14159*pow(t,1.39))),.93);
        width += .011*sin(17.*t-time*5.+k)*t;
        eye.xy += side*position.z*width*growth*(1.+.17*pulse)*(.5+.5*spread);
        // The reverse shot looks into the fan. Lower its opacity there so
        // the actor and the incoming blade stay readable through the tips.
        float nearSide = smoothstep(.1,1.45,eye.z-modelViewMatrix[3].z);
        float opacity = growth*spread*(1.-.64*nearSide)*(1.-.17*droop-.13*calm);
        strand = vec4(position.z,t,k,opacity);
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `
      uniform float time,pulse;
      varying vec4 strand;
      void main(){
        float t = strand.y, k = strand.z;
        float w = 8.*t+1.2*k-3.8*time;
        float n = sin(w)*.082+sin(1.93*w+1.5*k)*.056;
        float u = strand.x+n*t;
        float x = abs(u);
        float tuft = x + .047*sin(w+7.*x)+.021*sin(w*2.+12.*x);
        float edge = .56+.054*sin(16.*t+k)-.46*smoothstep(.81,1.,t);
        float body = 1.-smoothstep(edge-.106,edge,tuft);
        float penumbra = 1.-smoothstep(.22,1.,x);
        float fiber = .5+.5*sin(22.*u+3.*sin(5.*t-4.*u+k)+3.*n);
        float filament = 1.-smoothstep(.01,.047,abs(u-.71*cos(5.*t+k-1.88*time)));
        float flare = smoothstep(.56,.83,t+.086*sin(11.*u+k)+.044*fiber);
        float shine = smoothstep(.27,.9,t+.174*fiber-.42*x);
        vec3 root = mix(vec3(.092,.002,.103),vec3(.60,.005,.198),shine);
        vec3 fur = mix(root,vec3(1.,.136,.25),smoothstep(.13,.62,t)*(.46+.46*shine));
        fur = mix(fur,vec3(1.,.48,.14),flare);
        fur = mix(fur,vec3(1.,.92,.64),flare*(.41+.58*shine));
        vec3 col = mix(vec3(1.,.006,.21),fur,body);
        col += vec3(1.,.32,.095)*filament*(.31+.62*t);
        col += vec3(1.,.1,.19)*pulse*.28;
        float alpha = max(max(body*(.84+.14*fiber),penumbra*.47),filament*.87);
        alpha *= smoothstep(.018,.225,t)*(1.-smoothstep(.902,1.,t))*strand.w;
        gl_FragColor = vec4(col,alpha);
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
  // Fold the outer tails first, then extinguish the last one before the
  // fighter's dissolve finishes. Reuse the same geometry for the next duel.
  collapse(fraction: number) {
    if (!this.fan || !this.root.visible) return;
    const m = this.fan.material.uniforms;
    m.age.value = Math.min(m.age.value, Math.max(0, 0.76 - fraction));
    m.droop.value = Math.max(m.droop.value, Math.min(1, fraction * 1.8));
    if (!m.age.value) this.root.visible = false;
  }
  update(f: Fight, u: Unit, elapsed: number, reduce: boolean) {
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
    m.age.value = reduce ? 1 : Math.min(1, m.age.value + elapsed);
    m.time.value = reduce ? 0 : f.time;
    const pop = Math.sin(Math.min(1, m.age.value * 1.23) * Math.PI);
    m.pulse.value = reduce ? 0 : Math.max(pop, Math.min(1, u.wind * 1.25 + u.swing * 3));
    m.air.value = (f.fox?.height ?? 0) * 0.43;
    m.droop.value = Math.min(1, u.stun * 3);
    m.calm.value = Number(reduce);
  }
}
