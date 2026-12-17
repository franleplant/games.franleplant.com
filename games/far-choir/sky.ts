import * as T from "three";
import { random } from "./art.ts";
export const palettes = [
  // Void, gas, hot clouds, surface, atmosphere, sunlight, haze
  [0x080f24, 0x315075, 0xff7943, 0x522a30, 0xff974b, 0xffd399, 0x653747],
  [0x030517, 0x584096, 0x6ccaff, 0x183455, 0x58c7ff, 0xbbdaff, 0x30395e],
  [0x164472, 0x4aada6, 0xffd690, 0x366074, 0xe4fff9, 0xffdfb4, 0x5197a3],
  [0x070518, 0x53234b, 0xef3243, 0x09051b, 0xff4e3e, 0xff7777, 0x4a1429],
  [0x100b26, 0x9a2a1b, 0xff942a, 0xa6200a, 0xff8921, 0xffb176, 0x853026],
  [0x171641, 0x4d67be, 0xfcc5a3, 0xe5965c, 0xffce74, 0xffd5ae, 0x735875],
];
const vertex = `
 varying vec2 uvScreen;
 void main(){uvScreen=position.xy;gl_Position=vec4(position.xy,1.,1.);}
`;
const fragment = `
 varying vec2 uvScreen;
 uniform sampler2D noiseTex;
 uniform vec3 dark, gas, hot, surface, air, lightColor;
 uniform vec3 planet;
 uniform float aspect, clock, zoom, chapter, ending;
 uniform vec2 drift;
 float noise(vec2 u){return texture2D(noiseTex,u/256.).r;}
 float fbm(vec2 u){
 float s=0.;mat2 m=mat2(1.76,1.12,-1.12,1.76);
 s+=.5*noise(u);u=m*u;s+=.25*noise(u);u=m*u;s+=.125*noise(u);u=m*u;s+=.0625*noise(u);u=m*u;s+=.03125*noise(u);u=m*u;s+=.015625*noise(u);
 return s;
 }
 float stars(vec2 p){
 vec2 id=floor(p);
 vec3 n=texture2D(noiseTex,(id+.5)/256.).rgb;
 vec2 r=fract(p)-n.xy*.8-.1;
 float d=dot(r,r);
 return step(.83,n.z)*(.19+.8*n.x)*(.21*exp(-100.*d)+1.9*exp(-1900.*d));
 }
 void main(){
 vec2 p=uvScreen*vec2(aspect,1.)*zoom+drift;
 vec2 q=p+vec2(clock*.0006,0.);
 float density=fbm(q*2.+7.);
 float dust=fbm(q*4.+vec2(3.*density,2.*density));
 float band=abs(q.y-q.x*.26+.08+density*.62-.31);
 float glow=exp(-band*2.8);
 float w=fbm(q*11.+dust*2.);
 vec3 col=dark+gas*(.08+smoothstep(.21,.8,dust)*(.49+glow));
 col+=hot*glow*(pow(w,3.)*1.8+pow(dust,5.)*1.45);
 col*=.55+smoothstep(.22,.64,w)*.9;
 float spark=stars(p*47.)+.54*stars(p*104.)+1.2*stars(p*17.);
 col+=vec3(.84,.94,1.)*spark;
 vec2 delta=p-planet.xy;
 float d=length(delta)/planet.z;
 vec2 sun=vec2(.98,.46);
 if(chapter==3.)sun=planet.xy+vec2(.78,.63)*planet.z;
 if(chapter==5.)sun=vec2(-.48,.38);
 vec2 toSun=p-sun;
 float sd=length(toSun);
 vec3 lit=normalize(vec3(sun-planet.xy,-.28));
 float edge=abs(d-1.);
 float limb=clamp(dot(delta/planet.z,lit.xy),0.,1.);
 col+=air*(.18*exp(-edge*4.)+.64*exp(-edge*38.))*(.22+limb);
 vec2 rp=mat2(.944,-.33,.33,.944)*delta/planet.z;
 float rad=length(rp*vec2(1.,5.6));
 if(d<1.){
 vec3 n=vec3(delta/planet.z,sqrt(1.-d*d));
 float diff=max(0.,dot(n,lit));
 vec2 g=n.xy*(1.+.28*d*d)+n.z*.07;
 float relief=fbm(g*9.+density*2.);
 float land=fbm(g*27.+relief*3.);
 float cloud=fbm(g*vec2(9.,29.)+land*1.6);
 vec3 terrain=surface*(.35+land*1.2)+air*(.26*relief+.72*smoothstep(.49,.84,cloud));
 if(chapter==3.)terrain*=.03;
 vec3 base=dark*.79+gas*.049+terrain*(.04+diff*1.2);
 base+=lightColor*step(.68,land)*stars(g*97.)*(1.-diff);
 if(chapter>3.5){
 base=surface*(.35+3.*pow(relief,3.))+air*pow(cloud,4.)*4.;
 base+=lightColor*smoothstep(.55,.76,land)*.67;
 }
 col=base+air*pow(1.-n.z,2.)*(.28+limb*1.92)+air*exp(-edge*175.)*(.6+limb*2.);
 }
 if(chapter!=3.&&chapter!=4.&&rad>1.21&&rad<1.96&&(d>1.||rp.y<0.)){
 float ring=noise(vec2(rad*400.,15.));
 float strength=(.08+.34*ring+.4*smoothstep(1.4,1.9,rad))*smoothstep(.02,.06,abs(rad-1.72));
 col=mix(col,air*(.38+ring)*(.53+.47*limb),strength);
 }
 col+=lightColor*(.015/(sd+.006)+.54*exp(-sd*8.)+2.2*exp(-sd*43.)+1.7*exp(-sd*sd*720.));
 col+=lightColor*exp(-abs(toSun.y)*240.-abs(toSun.x)*2.7)*.34;
 if(chapter==2.&&p.y<-.09){
 float h=-p.y-.09;vec2 ocean=vec2(p.x/h,(1./h+clock*.31));
 float waves=fbm(ocean*vec2(3.,6.));
 col=mix(vec3(.05,.24,.31)+waves*.16+lightColor*exp(-abs(p.x-.96)*4.)*waves,vec3(.62,.78,.84),exp(-h*12.));
 }
 if(ending>1.5){
 col=vec3(.004,.009,.025)+vec3(.13,.18,.39)*glow*dust*1.45+vec3(.76,.72,1.)*spark;
 col+=vec3(.45,.28,.76)*pow(dust,4.)*glow;
 float a=distance(p,vec2(.25,.22));
 col+=vec3(.94,.66,.42)*(.002/(a+.0001)+.35*exp(-a*42.));
 }else if(ending>.5){
 vec2 star=p-vec2(.25,.24);
 float a=length(star);
 col*=.42;
 col+=vec3(1.,.48,.14)*(.04/(.01+a)+.8*glow*glow)+vec3(.45,.21,.15)*.42;
 col+=vec3(1.,.73,.48)*(.18/(.05+a)+.95*exp(-abs(star.y)*38.)+.3*exp(-a*2.)+2.*(1.-smoothstep(.27,.31,a)));
 }
 gl_FragColor=vec4(col,1.);
 }
`;
export function sky() {
  const rng = random(8461),
    data = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < data.length; i++) data[i] = rng() * 256;
  const noise = new T.DataTexture(data, 256, 256);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.minFilter = noise.magFilter = T.LinearFilter;
  noise.needsUpdate = true;
  const u = {
    ending: { value: 0 },
    aspect: { value: 1 },
    zoom: { value: 1 },
    clock: { value: 0 },
    chapter: { value: 0 },
    drift: { value: new T.Vector2() },
    noiseTex: { value: noise },
    planet: { value: new T.Vector3() },
    dark: { value: new T.Color() },
    gas: { value: new T.Color() },
    hot: { value: new T.Color() },
    surface: { value: new T.Color() },
    air: { value: new T.Color() },
    lightColor: { value: new T.Color() },
  };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      depthTest: false,
      depthWrite: false,
      uniforms: u,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return {
    mesh,
    u,
    set(c: number) {
      const p = palettes[c];
      u.chapter.value = c;
      [u.dark, u.gas, u.hot, u.surface, u.air, u.lightColor].forEach((x, i) =>
        x.value.set(p[i]),
      );
      const [x, y, z] = [
        [-0.72, 0.62, 0.76],
        [0.8, 0.7, 0.91],
        [-0.6, 0.75, 0.42],
        [0.24, 0.39, 0.55],
        [-0.7, 0.91, 1.02],
        [0.66, 0.78, 0.62],
      ][c];
      u.planet.value.set(x, y, z);
    },
  };
}
const post = `
 varying vec2 uvScreen;
 uniform sampler2D frame,halo;
 uniform float hit,ping,boost,fade;
 void main(){
 vec2 p=uvScreen*.5+.5;
 float r=dot(uvScreen,uvScreen);
 vec2 d=uvScreen*r*(.00048+.0013*boost+.002*hit);
 vec3 col=texture2D(frame,p).rgb;
 col.r=texture2D(frame,p+d).r;
 col.b=texture2D(frame,p-d).b;
 col+=texture2D(halo,p).rgb*.43;
 col*=1.-.21*pow(.65*r,1.6);
 col+=vec3(.74,.022,.0)*hit*pow(.8*r,2.);
 col+=vec3(.18,.76,1.)*max(0.,ping)*exp(-abs(sqrt(r)-(1.15-ping)*1.7)*36.);
 col=col*(2.15*col+.06)/(col*(2.02*col+.72)+.19);
 col=mix(col,vec3(1.),fade);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }
`;
const blur = `
 varying vec2 uvScreen;
 uniform sampler2D image;
 uniform vec2 stepDir;
 uniform float cutoff;
 void main(){
 vec2 p=uvScreen*.5+.5;
 vec3 c=vec3(0.);
 for(int i=-5;i<=5;i++){
 float f=float(i);
 c+=max(texture2D(image,p+stepDir*f).rgb-cutoff,vec3(0.))*exp(-.102*f*f)*.184;
 }
 gl_FragColor=vec4(c,1.);
 }`;
export function composite(renderer: T.WebGLRenderer) {
  const opt = {
    type: renderer.extensions.has("EXT_color_buffer_float")
      ? T.HalfFloatType
      : T.UnsignedByteType,
  };
  const frame = new T.WebGLRenderTarget(1, 1, opt),
    a = new T.WebGLRenderTarget(1, 1, opt),
    b = a.clone();
  const u = {
    frame: { value: frame.texture },
    halo: { value: b.texture },
    hit: { value: 0 },
    ping: { value: 0 },
    boost: { value: 0 },
    fade: { value: 0 },
  };
  const v = {
    image: { value: frame.texture },
    stepDir: { value: new T.Vector2() },
    cutoff: { value: 0.4 },
  };
  const plane = new T.PlaneGeometry(2, 2),
    camera = new T.Camera();
  const quad = new T.Mesh(
    plane,
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: vertex,
      fragmentShader: post,
    }),
  );
  const glow = new T.Mesh(
    plane,
    new T.ShaderMaterial({
      uniforms: v,
      vertexShader: vertex,
      fragmentShader: blur,
    }),
  );
  quad.frustumCulled = glow.frustumCulled = false;
  return {
    u,
    resize(w: number, h: number) {
      frame.setSize(w, h);
      a.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      b.setSize(a.width, a.height);
    },
    draw(scene: T.Scene, cam: T.Camera) {
      renderer.setRenderTarget(frame);
      renderer.render(scene, cam);
      v.image.value = frame.texture;
      v.cutoff.value = 0.47;
      v.stepDir.value.set(1 / a.width, 0);
      renderer.setRenderTarget(a);
      renderer.render(glow, camera);
      v.image.value = a.texture;
      v.cutoff.value = 0;
      v.stepDir.value.set(0, 1 / a.height);
      renderer.setRenderTarget(b);
      renderer.render(glow, camera);
      renderer.setRenderTarget(null);
      renderer.render(quad, camera);
    },
  };
}
