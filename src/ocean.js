import * as T from "three";
import { V } from "./mesh.js";

const palette = [
  ["#0c78e5", "#39c0ff", "#c6f4ff", "#fff9dc", "#0170b4", "#15ccce", "#6ff6dc", "#edfeff"],
  ["#6443c0", "#fd8593", "#ffd696", "#ffffbc", "#2d4aa5", "#4a98cd", "#ffc69e", "#ffedcc"],
  ["#0d184c", "#3b4297", "#b5a0db", "#dcfbff", "#052766", "#026ca1", "#3bd0cb", "#98edff"],
];
export function makeOcean(course) {
  const root = new T.Group();
  const colors = palette[course].map((c) => new T.Color(c));
  const sky = new T.Mesh(
    new T.SphereGeometry(840, 40, 24),
    new T.ShaderMaterial({
      uniforms: {
        colors: { value: colors },
        sun: { value: V(0.32, [0.42, 0.155, 0.26][course], -1).normalize() },
        night: { value: course === 2 },
      },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
    void main(){
      dir=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `varying vec3 dir;
    uniform vec3 colors[8]; uniform vec3 sun;uniform bool night;
    void main(){
      vec3 n=normalize(dir);
      float y=max(n.y,0.);
      vec3 c=mix(colors[2],colors[1],smoothstep(-.03,.14,y));
      c=mix(c,colors[0],smoothstep(.01,.36,y));
      float d=distance(n,sun);
      c=mix(c,colors[3],.48*exp(-4.8*d)+.54*exp(-19.*d)+(1.-smoothstep(.059,.061,d)));
      if(night){
        vec2 p=n.xy*180.;
        float seed=fract(sin(dot(floor(p),vec2(41.3,73.5)))*1828.24);
        c+=.76*smoothstep(.955,1.,seed)*(1.-smoothstep(0.,.16,length(fract(p)-.5)));
      }
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.renderOrder = -2;
  const time = { value: 0 };
  const water = new T.Mesh(
    new T.PlaneGeometry(1400, 1400),
    new T.ShaderMaterial({
      uniforms: { colors: { value: colors }, time },
      vertexShader: `varying vec3 world;
    void main(){
      world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
      fragmentShader: `varying vec3 world;uniform vec3 colors[8];uniform float time;
    float hash(vec2 p){
      vec3 p3=fract(vec3(p.xyx)*.1031);
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise(vec2 p){
      vec2 f=fract(p);
      vec2 i=floor(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
    }
    void main(){
      vec2 p=world.xz;
      vec3 v=world-cameraPosition;
      float d=length(v);
      float t=time*.42;
      float shoal=noise(p*.021+4.)*.68+noise(p*.067)*.22+noise(.15*p+t*.1)*.1;
      float wave=noise(p*vec2(.48,2.5)+vec2(.0,t))*.68+noise(p*vec2(.97,4.)-vec2(t,.0))*.32;
      float reef=smoothstep(.38,.81,shoal)*.68+.34*(1.-smoothstep(0.,86.,d));
      vec3 c=mix(colors[4],colors[5],reef+.13*wave);
      c=mix(c,colors[6],.38*smoothstep(.61,.84,shoal));
      float shimmer=smoothstep(.744,.82,wave);
      float sunlight=exp(-12.*abs(normalize(v).x-.31));
      float sparkle=smoothstep(.83,.88,wave);
      c=mix(c,colors[7],(.065*wave+shimmer*(.24+sunlight*.65)+sparkle*.62)*(1.-smoothstep(43.,178.,d)));
      c+=colors[3]*sunlight*(.05+.38*shimmer)*smoothstep(15.,105.,d);
      c=mix(c,colors[2],smoothstep(50.,440.,d)*.84);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  root.add(sky, water);
  return {
    root,
    fog: colors[2],
    update(camera, t) {
      water.position.z = sky.position.z = camera.position.z;
      sky.position.y = camera.position.y;
      time.value = t;
    },
  };
}
