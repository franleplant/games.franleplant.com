import * as T from "three";
import { F } from "./sim.ts";
import { random } from "./world.ts";

let flare: T.CanvasTexture;
export function glow(color: number, size: number, stretch = 1) {
  if (!flare) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const g = canvas.getContext("2d")!;
    const fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [r, a] of [
      [0, 1],
      [0.09, 0.94],
      [0.21, 0.42],
      [0.45, 0.123],
      [1, 0],
    ])
      fill.addColorStop(r, `rgba(255,255,255,${a})`);
    g.fillStyle = fill;
    g.fillRect(0, 0, 128, 128);
    flare = new T.CanvasTexture(canvas);
  }
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: flare,
      color,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  sprite.scale.set(size * stretch, size, 1);
  return sprite;
}

export function swarm(data: Int32Array, count: number) {
  // A view directly onto the active engine, restricted to the selected load.
  const buffer = new T.InterleavedBuffer(data.subarray(F.swarm, F.swarm + 6 * count), 6);
  buffer.setUsage(T.DynamicDrawUsage);
  const geom = new T.BufferGeometry();
  geom.setAttribute("body", new T.InterleavedBufferAttribute(buffer, 3, 0));
  geom.setDrawRange(0, count);
  const points = new T.Points(
    geom,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { scale: { value: 1 }, density: { value: Math.pow(2048 / count, 0.42) } },
      vertexShader: `
      attribute ivec3 body; uniform float scale,density;
      varying float heat,alpha;
      void main(){
        vec3 p=vec3(body)*vec3(.01,.01,-.01);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        float seed=fract(float(gl_VertexID)*.61803);
        heat=smoothstep(.84,1.,seed);
        float size=scale*(.13+heat*.27)/max(-mv.z,1.);
        gl_PointSize=clamp(size*sqrt(density),1.,16.);
        alpha=smoothstep(4.,14.,-mv.z)*min(1.,density*size/gl_PointSize);
      }`,
      fragmentShader: `
      varying float heat,alpha;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float v=abs(p.x)+abs(p.y)*1.4;
        if(v>.52)discard;
        gl_FragColor=vec4(mix(vec3(.16,.045,.086),vec3(1.,.31,.085),heat),alpha);
      }`,
    }),
  );
  points.frustumCulled = false;
  return { points, buffer };
}

export function streaks() {
  const rand = random(633);
  const geom = new T.BufferGeometry(),
    p: number[] = [];
  for (let i = 0; i < 460; i++) {
    const x = rand() * 52 - 26,
      y = rand() * 28 - 14,
      z = -rand() * 72;
    if (Math.abs(x) < 4 && Math.abs(y) < 4) continue;
    p.push(x, y, z, x, y, z - 1.2);
  }
  geom.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  const lines = new T.LineSegments(
    geom,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { travel: { value: 0 }, energy: { value: 0 } },
      vertexShader: `
      uniform float travel,energy;
      varying float alpha;
      void main(){
        vec3 p=position;
        p.z+=travel-72.*floor((travel+position.z+float(gl_VertexID%2)*1.2)/72.)-54.;
        p.z-=float(gl_VertexID%2)*energy*2.3;
        alpha=gl_VertexID%2==0?.34+energy*.27:0.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `varying float alpha;void main(){gl_FragColor=vec4(.85,.88,1.,alpha);}`,
    }),
  );
  lines.frustumCulled = false;
  return lines;
}

export function sparks() {
  const rand = random(732);
  const geom = new T.BufferGeometry(),
    p: number[] = [];
  for (let i = 0; i < 1600; i++) {
    const vector = new T.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5)
      .normalize()
      .multiplyScalar(1 + rand() * 17);
    p.push(vector.x, vector.y, vector.z);
  }
  geom.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  const cloud = new T.Points(
    geom,
    new T.ShaderMaterial({
      uniforms: { progress: { value: 0 } },
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform float progress;
      varying float life;
      void main(){
        float seed=fract(float(gl_VertexID)*.1175);
        life=1.-progress*(1.+seed*.6);
        vec3 p=position*(.07+sqrt(progress));
        p.y-=progress*progress*6.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=1.+seed*7.;
      }`,
      fragmentShader: `
      varying float life;
      void main(){gl_FragColor=vec4(1.,.31+life*.48,.13,life*(1.-length(gl_PointCoord-.5)*2.));}`,
    }),
  );
  cloud.frustumCulled = false;
  return cloud;
}

// A textured expanding front. Banded highlights along the outer edge let the
// player read which direction the energy is travelling in a single frame.
export function shockwave() {
  return new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { progress: { value: 0 }, tint: { value: new T.Color() } },
      vertexShader: `varying vec2 pt; void main(){
      pt=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `varying vec2 pt; uniform vec3 tint;uniform float progress;
      void main(){
        float r=length(pt);
        float d=r-.84;
        float rays=sin(atan(pt.y,pt.x)*61.+progress*5.);
        float edge=exp(-abs(d)*71.);
        float glow=exp(-abs(d)*18.);
        float a=(edge+.48*glow+.28*exp(-abs(d+.055)*100.)+.18*max(0.,rays)*glow);
        gl_FragColor=vec4(tint+edge*.4,a*(1.-progress));
      }`,
    }),
  );
}

export function fireball() {
  const rand = random(3726);
  const v = [];
  for (let i = 0; i < 110; i++) {
    const a = rand() * 2 * Math.PI,
      r = rand() ** 0.7;
    v.push(Math.cos(a) * r, Math.sin(a) * r, rand());
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  const cloud = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { progress: { value: 0 }, size: { value: 1 } },
      vertexShader: `
      varying float heat,opacity;
      uniform float progress,size;
      void main(){
        float seed=fract(float(gl_VertexID)*.31755);
        float t=clamp((progress-.19*seed)*1.48,0.,1.);
        heat=max(0.,1.-t*1.58-.22*position.z);
        opacity=(1.-t)*smoothstep(0.,.065,t);
        vec3 p=position*vec3(1.,.79,.5)*(.05+sqrt(t));
        p.y+=t*t*(.2+seed*.5);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=size*(.16+.75*position.z)*(.45+t);
      }`,
      fragmentShader: `
      varying float heat,opacity;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float h=heat*(1.-r*r*.62);
        vec3 col=mix(vec3(.15,.096,.11),vec3(1.,.26,.04),smoothstep(.05,.64,h));
        col+=vec3(.16,.69,.43)*smoothstep(.48,.95,h);
        gl_FragColor=vec4(col,opacity*.85*(1.-smoothstep(.16,1.,r)));
      }`,
    }),
  );
  cloud.frustumCulled = false;
  return cloud;
}

// One draw for all incoming flak. Trail length follows each projectile's
// velocity, giving the player a cue to the spread and time until impact.
export function flakTrails() {
  const mesh = new T.InstancedMesh(
    new T.CylinderGeometry(0.014, 0.145, 1, 6),
    new T.MeshBasicMaterial({
      color: 0xff4c17,
      transparent: true,
      opacity: 0.82,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    32,
  );
  mesh.frustumCulled = false;
  const m = new T.Object3D(),
    v = new T.Vector3(),
    up = new T.Vector3(0, 1, 0);
  return {
    mesh,
    update(f: Int32Array) {
      mesh.count = 0;
      for (let p = F.shots; p < F.leaders; p += 6) {
        if (f[p + 2] <= 0) continue;
        v.set(-f[p + 3] / 100, -f[p + 4] / 100, -0.6);
        const len = Math.min(7, (3600 - f[p + 2]) / 60);
        m.position.set(f[p] / 100, f[p + 1] / 100, -f[p + 2] / 100).addScaledVector(v, len * 0.5);
        m.scale.y = len * v.length();
        m.quaternion.setFromUnitVectors(up, v.normalize());
        m.updateMatrix();
        mesh.setMatrixAt(mesh.count++, m.matrix);
      }
      if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
