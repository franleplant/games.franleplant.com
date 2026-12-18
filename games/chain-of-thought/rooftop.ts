import * as T from "three";
import skyline from "./skyline.jpg";
import { Parts, glow } from "./models.ts";
import type { Bounds } from "./combat.ts";

// The floor samples the city and a reduced-resolution view from under the roof.
// Fine ripples break up reflections while the seams stay in world space.
const fragmentShader = `
uniform sampler2D mirror, sky;
uniform float time;
varying vec3 world;
varying vec4 clip;
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float band(float d,float w){return 1.-smoothstep(w,w+max(fwidth(d),.004),abs(d));}
void main(){
  vec2 p=world.xz;
  vec2 uv=clip.xy/clip.w*.5+.5;
  float rough=noise(p*vec2(2.,6.))*.3+noise(p*vec2(6.,30.))*.2+noise(p*1.5)*.5;
  float grain=hash(floor(p*170.));
  float wet=smoothstep(.32,.67,rough);
  vec2 ripple=vec2(noise(p*vec2(10.,39.)+time*.7),noise(p*vec2(3.,25.)-time*.75))-.5;
  vec2 bend=(ripple*.038+(rough-.5)*.047)*(1.25-wet*.97);
  vec2 r=vec2(uv.x,1.-uv.y)+bend;
  vec4 reflected=texture2D(mirror,r);
  vec3 env=texture2D(sky,vec2(.5+p.x*.038,.59+r.y*.36)+bend*1.9).rgb;
  vec2 tile=p/vec2(2.,1.)+.5;
  float surface=hash(floor(tile));
  vec2 edge=abs(fract(tile)-.5);
  float seam=min(1.-edge.x*2.,.5-edge.y);
  vec3 base=vec3(.029,.044,.059)*(.58+surface*.32+grain*.19+rough*.41);
  base+=env*(wet*.32+.08)+vec3(.017,.018,.021)*grain*rough;
  base+=vec3(.62,.046,.008)*exp(-abs(p.x)*1.88)*(wet*.66+.08)*(.38+ripple.y*.66);
  base*=.45+.55*smoothstep(.002,.024,seam);
  base+=vec3(.032,.043,.050)*band(seam-.03,.005)*rough;
  float d=length(p);
  float a=atan(p.y,p.x);
  float seal=band(d-3.15,.015)+band(d-3.28,.027)+band(d-2.38,.015)+band(d-1.08,.022);
  seal+=band(d-2.93,.09)*smoothstep(.94,.97,cos(a*64.));
  for(int i=0;i<3;i++){
    float t=float(i)*2.0944;
    seal+=band(length(p-vec2(cos(t),sin(t))*.91)-1.15,.055);
  }
  base+=vec3(.24,.114,.044)*seal*(.17+.64*rough);
  base=mix(base,reflected.rgb*.44,min(.91,reflected.a*(.3+wet*.62)));
  gl_FragColor=vec4(base,1.);
  #include <colorspace_fragment>
}`;
export class Roof {
  sky = new T.TextureLoader().load(skyline);
  mirror = new T.WebGLRenderTarget(600, 360);
  reflected = new T.PerspectiveCamera();
  scene = new T.Scene();
  frame = new T.Group();
  material = new T.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      mirror: { value: this.mirror.texture },
      sky: { value: this.sky },
    },
    vertexShader: `
    varying vec3 world;
    varying vec4 clip;
    void main(){
      world=(modelMatrix*vec4(position,1.)).xyz;
      clip=projectionMatrix*viewMatrix*vec4(world,1.);
      gl_Position=clip;
    }`,
    fragmentShader,
  });
  floor = new T.Mesh(new T.PlaneGeometry(1, 1), this.material);
  rim = new T.DirectionalLight(0xff8847, 3.3);
  constructor() {
    this.sky.colorSpace = T.SRGBColorSpace;
    this.floor.rotation.x = -Math.PI / 2;
    this.rim.position.set(1, 4, -5);
    const fill = new T.DirectionalLight(0xd1eeff, 2.15);
    fill.position.set(-4, 7, 3);
    this.scene.add(
      this.floor,
      this.frame,
      this.rim,
      fill,
      new T.HemisphereLight(0xb0d5fa, 0x8d6068, 1.61),
    );
  }
  resize(b: Bounds, aspect: number) {
    this.mirror.setSize(Math.min(900, Math.round(440 * aspect)), 440);
    // Sky stays centered on the eclipse in both orientations.
    this.sky.repeat.set(Math.min(1, (aspect * 9) / 16), Math.min(1, 16 / 9 / aspect));
    this.sky.offset.set((1 - this.sky.repeat.x) / 2, 1 - this.sky.repeat.y);
    for (const o of this.frame.children) {
      if (o instanceof T.Mesh) o.geometry.dispose();
      if (o instanceof T.Sprite) o.material.dispose();
    }
    this.frame.clear();
    const x = b.x + 0.97,
      z = b.z + 0.85,
      p = new Parts(),
      l = new Parts();
    this.floor.scale.set(x * 2, z * 2, 1);
    const black = 0x12151b,
      iron = 0x303a44,
      red = 0x852523,
      gold = 0xbd8050;
    function beam(x: number, y: number, z: number, w: number, h: number, d: number) {
      p.box(iron, x, y, z, w, h, d);
    }
    const lamp = (a: number, h: number, c: number, s: number) => {
      p.drum(black, a, h, c, 0.24 * s, 0.26 * s, 0.8 * s, 8);
      l.drum(0xff551b, a, h, c, 0.256 * s, 0.256 * s, 0.54 * s, 8);
      for (let i = -1; i <= 1; i++)
        p.drum(black, a, h + i * 0.155 * s, c, 0.263 * s, 0.263 * s, 0.024 * s, 8);
      p.drum(iron, a, h + 0.43 * s, c, 0.13 * s, 0.36 * s, 0.19 * s, 8);
      p.drum(gold, a, h + 0.58 * s, c, 0.02 * s, 0.09 * s, 0.15 * s, 8);
      p.drum(black, a, h - 0.47 * s, c, 0.11 * s, 0.08 * s, 0.28 * s, 8);
      const g = glow(0xff4210, 2.85 * s, 0.95);
      g.position.set(a, h, c + 0.25);
      this.frame.add(g);
    };
    for (const sign of [-1, 1]) {
      beam(sign * x, -0.24, 0, 0.53, 0.56, z * 2 + 0.43);
      beam(0, -0.24, sign * z, x * 2, 0.56, 0.48);
      for (const i of [0.36, 0.47]) {
        l.box(i > 0.4 ? 0x7b4530 : 0xff4818, sign * (x - i), 0.013, 0, 0.024, 0.024, 2 * (z - i));
        l.box(i > 0.4 ? 0x7b4530 : 0xff4818, 0, 0.013, sign * (z - i), 2 * (x - i), 0.024, 0.024);
      }
      for (let a = -z + 0.4; a < z; a += 0.42) p.box(black, sign * x, 0.043, a, 0.4, 0.038, 0.05);
      for (let a = -x + 0.4; a < x; a += 0.42) p.box(black, a, 0.043, sign * z, 0.05, 0.038, 0.4);
      for (let i = -2; i <= 2; i++) lamp(sign * (x + 0.19), 0.5, i * z * 0.47, 0.91);
      const gate = sign * (x * 0.81);
      for (const side of [-1, 1]) {
        const col = gate + side * 1.51;
        p.drum(red, col, 2.35, -z - 0.5, 0.155, 0.228, 5.08);
        p.drum(black, col, 0.65, -z - 0.5, 0.24, 0.31, 1.45);
        for (const a of [1.33, 1.48, 3.96, 4.63])
          p.drum(gold, col, a, -z - 0.5, 0.244, 0.245, 0.066);
        lamp(col - side * 0.47, 3.03, -z - 0.5, 0.92);
        p.box(black, col - side * 0.47, 3.63, -z - 0.5, 0.035, 0.82, 0.035);
        p.box(black, gate + side * 2.12, 4.99, -z - 0.5, 1.71, 0.29, 0.71, 0, 0, side * 0.16);
        p.box(red, gate + side * 2.12, 4.79, -z - 0.5, 1.68, 0.091, 0.42, 0, 0, side * 0.16);
      }
      p.box(black, gate, 4.85, -z - 0.5, 2.78, 0.29, 0.71);
      p.box(red, gate, 4.65, -z - 0.5, 2.75, 0.091, 0.42);
      p.box(red, gate, 4.03, -z - 0.5, 4.36, 0.19, 0.22);
      p.box(black, gate, 4.37, -z - 0.33, 0.42, 0.91, 0.12);
      l.box(0xf6802c, gate, 4.37, -z - 0.25, 0.071, 0.51, 0.064);
      for (let i = 0; i < 13; i++) {
        const q = i / 12;
        p.box(
          black,
          gate + (q - 0.5) * 3.04,
          3.8 - Math.sin(q * Math.PI) * 0.49,
          -z - 0.28,
          0.305,
          0.051,
          0.044,
          0,
          0,
          (q - 0.5) * 1.13,
        );
        if (i % 3 === 0)
          p.box(
            gold,
            gate + (q - 0.5) * 3.04,
            3.68 - Math.sin(q * Math.PI) * 0.49,
            -z - 0.28,
            0.061,
            0.24,
            0.026,
            0,
            0,
            -0.25,
          );
      }
      for (let i = 1; i < 4; i++) lamp(sign * i * x * 0.19, 0.5, -z, 0.82);
    }
    this.frame.add(p.mesh(), l.mesh(true));
  }
  render(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, aim: T.Vector3, time: number) {
    this.material.uniforms.time.value = time;
    const mirror = this.reflected;
    mirror.copy(camera);
    mirror.position.y *= -1;
    mirror.lookAt(aim.x, -aim.y, aim.z);
    this.floor.visible = false;
    this.scene.background = null;
    renderer.setRenderTarget(this.mirror);
    renderer.render(this.scene, mirror);
    renderer.setRenderTarget(null);
    this.floor.visible = true;
    this.scene.background = this.sky;
    renderer.render(this.scene, camera);
  }
}
