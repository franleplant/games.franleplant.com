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
      uniforms: { travel: { value: 0 } },
      vertexShader: `
      uniform float travel;
      varying float alpha;
      void main(){
        vec3 p=position;
        p.z+=travel-72.*floor((travel+position.z+float(gl_VertexID%2)*1.2)/72.)-54.;
        alpha=gl_VertexID%2==0?.34:0.;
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
