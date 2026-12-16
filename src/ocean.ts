import * as T from "three";
import { V } from "./mesh.ts";

import { skies } from "./skies.ts";
import { courses } from "./courses.ts";
export function makeOcean(course: number) {
  const root = new T.Group();
  const time = { value: 0 };
  const colors = skies[course].colors.map((c) => new T.Color(c));
  const sky = new T.Mesh(
    new T.SphereGeometry(840, 40, 24),
    new T.ShaderMaterial({
      uniforms: {
        colors: { value: colors },
        sun: { value: V(0.32, skies[course].altitude, -1).normalize() },
        night: { value: !!courses[course].night },
        aurora: { value: course === 6 },
        eclipse: { value: course === 8 },
        time,
      },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
    void main(){
      dir=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `varying vec3 dir;
    uniform vec3 colors[8]; uniform vec3 sun;uniform bool night, aurora, eclipse;uniform float time;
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
      if(aurora){
        float x=n.x*6.+time*.33;
        float curtain=.19+.056*sin(x)+.035*cos(x*2.3+time*.36);
        float shine=exp(-abs(y-curtain)*10.)*(.73+.16*sin(x*19.)+.08*cos(x*33.));
        c+=mix(vec3(.016,.97,.56),vec3(.48,.04,.86),smoothstep(curtain,curtain+.16,y))*shine;
      }
      if(eclipse){
        c+=vec3(1.,.56,.26)*exp(-abs(d-.071)*93.);
        c=mix(vec3(.007,.002,.019),c,smoothstep(.064,.071,d));
      }
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.renderOrder = -2;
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
    update(camera: T.PerspectiveCamera, t: number) {
      water.position.z = sky.position.z = camera.position.z;
      sky.position.y = camera.position.y;
      if (course === 8)
        sky.material.uniforms.sun.value
          .set(Math.min(0.32, camera.aspect * 0.36), skies[course].altitude, -1)
          .normalize();
      time.value = t;
    },
  };
}
