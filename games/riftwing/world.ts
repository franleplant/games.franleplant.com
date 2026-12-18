import * as T from "three";
import { Hull } from "./models.ts";

export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Draw sky and sea in one pass, intersecting each camera ray with the ocean.
export function horizon(sky: T.Texture) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        sky: { value: sky },
        travel: { value: 0 },
        zoom: { value: 1 },
        tint: { value: new T.Vector3(1, 1, 1) },
      },
      vertexShader: `
      varying vec3 ray;
      void main(){
        gl_Position=vec4(position.xy,1.,1.);
        vec3 v=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
        ray=v*mat3(viewMatrix);
      }`,
      fragmentShader: `
      uniform sampler2D sky;
      uniform float travel,zoom;
      uniform vec3 tint;
      varying vec3 ray;
      float hash(vec2 p){
        vec3 p3=fract(vec3(p.xyx)*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float wave(vec2 p){
        vec2 i=floor(p),u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
            mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
      }
      void main(){
        vec2 s=ray.xy/-ray.z;
        vec2 uv=vec2(.5,.15)+vec2(s.x,abs(s.y)*1.777)*zoom;
        vec3 col=texture2D(sky,uv).rgb;
        if(s.y<0.){
          vec2 p=cameraPosition.xz + ray.xz*(-18.-cameraPosition.y)/ray.y;
          p.y-=travel;
          float n=wave(p*vec2(.24,1.6))*.64+wave(p*vec2(.77,4.2))*.24+wave(p*vec2(.07,.28))*.32;
          float r=(n-.58);
          vec2 refl=vec2(uv.x+r*.05,.15+abs(s.y)*(.63+r*.54)+r*.08);
          vec3 water=texture2D(sky,refl).rgb;
          float streak=exp(-abs(refl.x-.577)*max(10.,90.+s.y*72.));
          float horizon=exp(s.y*6.);
          col=mix(vec3(.02,.09,.15),water*vec3(.74,.73,.81),clamp(.21+horizon*.6+r*.74,.03,1.));
          col+=vec3(1.,.60,.17)*streak*(.15+smoothstep(.02,.29,r)*1.6);
          col+=vec3(.23,.4,.45)*smoothstep(.3,.56,r);
          col=mix(col,texture2D(sky,vec2(uv.x,.15)).rgb,exp(s.y*100.));
        }
        gl_FragColor=vec4(col*tint,1.);
      }`,
    }),
  );
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  return mesh;
}

export function coast(sky: T.Texture) {
  const rand = random(7122);
  const terrain = new T.BufferGeometry(),
    verts: number[] = [],
    base = new Hull();
  function height(x: number, z: number, octave: number) {
    const w = ((2 * Math.PI) / 640) * octave;
    return (
      Math.sin(x * w + Math.sin(w * z)) * 0.5 + Math.cos(z * w * 2 + Math.sin(x * w * 2)) * 0.5
    );
  }
  // Two continuous strips of broken basalt, periodic at the tile boundary.
  for (const s of [-1, 1]) {
    const rows: T.Vector3[][] = [];
    for (let j = 0; j <= 192; j++) {
      const z = (-j * 640) / 192;
      const row: T.Vector3[] = [];
      for (let i = 0; i <= 29; i++) {
        const w = i / 29;
        const x = s * (19 + w * w * 204);
        let n =
          height(x, z, 3) +
          0.5 * height(x, z, 8) +
          0.26 * height(x, z, 16) +
          0.13 * height(x, z, 46);
        const y = -28 + Math.min(1, w * 2.6) * (9 + 34 * w + 16 * n + 13 * height(x, z, 2));
        row.push(new T.Vector3(x, y, z));
        if (i > 0 && j > 0) {
          const a = rows[j - 1][i - 1],
            b = rows[j - 1][i],
            c = row[i],
            d = row[i - 1];
          for (const p of [a, b, c, c, d, a]) verts.push(p.x, p.y, p.z);
        }
      }
      rows.push(row);
    }
    for (let i = 0; i < 6; i++) {
      const x = s * (27 + rand() * 23),
        z = -55 - i * 103 + rand() * 22,
        h = 6 + rand() * 35;
      base.loft(
        0x222f41,
        x,
        [z - 6, 4, -20, h * 0.45],
        [z - 2, 2.2, -20, h],
        [z + 3, 2, -20, h - 4],
        [z + 6, 4, -20, h * 0.3],
      );
      base.box(0x071329, x, h - 2, z, 4.77, 1.3, 6.4);
      base.box(0x576377, x, h + 1, z, 1, 6, 1.5);
      base.box(-0xff6730, x, h + 4, z, 0.4, 1, 0.4);
      for (let j = 0; j < 5; j++) {
        base.box(-0xff9b46, x - s * 2.05, h - 6 - j * 1.15, z + 3, 0.22, 0.56, 0.32);
        base.box(0x314354, x - s * 2.66, -10 + j * 2, z, 2, 1.43, 10);
      }
      for (let j = 0; j < 7; j++) {
        const w = rand() * 4 + 0.6;
        base.box(
          0x1b2b3b,
          x + s * (rand() - 0.35) * 15,
          -16,
          z + rand() * 23,
          w,
          rand() * 25 + 8,
          w * 1.5,
        );
      }
    }
  }
  terrain.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  terrain.computeVertexNormals();
  const land = new T.Mesh(
    terrain,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexShader: `
      varying vec3 shade; varying float altitude;
      void main(){
        vec3 p=(modelMatrix*vec4(position,1.)).xyz;
        vec3 n=normal*sign(normal.y);
        altitude=p.y; float sunlight=max(0.,dot(n,normalize(vec3(.43,.29,-1.))));
        vec3 rock=mix(vec3(.025,.053,.082),vec3(.22,.28,.31),n.y*n.y);
        float detail=fract(sin(dot(position.xz,vec2(.12,.123)))*2345.);
        rock*=.65+.45*detail;
        rock+=vec3(.72,.39,.18)*pow(sunlight,4.);
        rock+=smoothstep(17.,44.,p.y+detail*9.)*smoothstep(.6,1.,n.y)*vec3(.62,.6,.57);
        float dist=length(p-cameraPosition);
        float sun=exp(-3.*abs(p.x/dist-.15));
        vec3 mist=mix(vec3(.37,.38,.48),vec3(1.,.59,.31),sun);
        shade=mix(rock,mist,1.-exp(-dist*.0048));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `varying vec3 shade; varying float altitude;void main(){if(altitude < -18.)discard;gl_FragColor=vec4(shade,1.);}`,
    }),
  );
  const tile = new T.Group();
  tile.add(land, base.mesh(sky));
  const tiles = [tile, tile.clone()];
  return tiles;
}
