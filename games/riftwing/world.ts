import * as T from "three";
import { Hull } from "./models.ts";
import { random, surfaces } from "./surfaces.ts";

export { random };

// Draw sky and sea in one pass, intersecting each camera ray with the ocean.
export function horizon(sky: T.Texture) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...surfaces(sky),
        sky: { value: sky },
        travel: { value: 0 },
        zoom: { value: 1 },
      },
      vertexShader: `
      varying vec3 ray;
      void main(){
        gl_Position=vec4(position.xy,1.,1.);
        vec3 v=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
        ray=v*mat3(viewMatrix);
      }`,
      fragmentShader: `
      uniform sampler2D sky, grain;
      uniform float travel,zoom,sector;
      varying vec3 ray;
      vec3 grade(vec3 rgb){
        if(sector==2.)
          return vec3(rgb.b*.7,rgb.g*.62+rgb.r*.35,.15+rgb.r*.75+rgb.b*.22);
        if(sector==3.)
          return vec3(rgb.r*.9+rgb.b*.32,rgb.g*.5+rgb.b*.15,rgb.b*.61);
        return rgb;
      }
      void main(){
        vec2 s=ray.xy/-ray.z;
        vec2 uv=vec2(.5,.15)+vec2(s.x,abs(s.y)*1.777)*zoom;
        vec3 col=grade(texture2D(sky,uv).rgb);
        if(sector==2. && s.y>.0){
          // Pale curtains of aurora over Glass Reach.
          vec4 band=texture2D(grain,vec2(uv.x*.38,.23+uv.y*.044+travel*.000014));
          float edge=uv.y-.30-.28*band.r;
          col+=vec3(.07,.71,.56)*smoothstep(-.035,.035,edge)
            *exp(-max(edge,0.)*8.)*(.28+.43*band.g+.29*band.a);
        }
        if(s.y<0.){
          vec2 p=cameraPosition.xz + ray.xz*(-18.-cameraPosition.y)/ray.y;
          p.y-=travel;
          vec4 wind=texture2D(grain,p*vec2(.014,.031)+travel*.00064,-.85);
          vec4 swell=texture2D(grain,p*vec2(.022,.058)+wind.rg*.014,-1.);
          float r=dot(swell-.5,vec4(.44,.31,.22,.13))+.47*(wind.r-.5);
          vec2 refl=vec2(uv.x+r*.05,.15+abs(s.y)*(.63+r*.54)+r*.08);
          vec3 water=grade(texture2D(sky,refl).rgb);
          float streak=exp(-abs(refl.x-.577)*max(12.,72.+s.y*61.));
          float horizon=exp(s.y*6.);
          col=mix(vec3(.02,.09,.15),water*vec3(.74,.73,.81),clamp(.21+horizon*.6+r*.74,.03,1.));
          col+=grade(vec3(1.,.65,.24))*streak*(.17+smoothstep(.032,.25,r)*1.76);
          float shore=smoothstep(13.,38.,abs(p.x)+r*7.);
          col=mix(col,vec3(.037,.065,.094),shore*.74);
          col+=vec3(.31,.45,.51)*smoothstep(.21,.53,r+shore*.13);
          if(sector==2.){
            vec4 ice=texture2D(grain,p*.013+wind.gb*.006);
            float frost=ice.r+.21*ice.g+.16*ice.b+r*.27;
            col+=vec3(.34,.51,.68)*smoothstep(.76,.81,frost)*(.49+.53*r);
          }
          if(sector==3.){
            vec4 crust=texture2D(grain,p*.007+wind.rg*.008);
            float seam=abs(dot(crust-.5,vec4(.78,.32,.13,.072)));
            vec3 lava=vec3(.09,.045,.071)+vec3(.86,.23,.035)*exp(-23.*seam);
            col=mix(col,lava,.86-.67*horizon);
          }
          col=mix(col,grade(texture2D(sky,vec2(uv.x,.15)).rgb),exp(s.y*37.));
        }
        gl_FragColor=vec4(col,1.);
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
    indices: number[] = [],
    base = new Hull();
  function height(x: number, z: number, octave: number) {
    const w = ((2 * Math.PI) / 640) * octave;
    return (
      Math.sin(x * w + Math.sin(w * z)) * 0.5 + Math.cos(z * w * 2 + Math.sin(x * w * 2)) * 0.5
    );
  }
  // Two continuous strips of broken basalt, periodic at the tile boundary.
  const bands = 192,
    stride = 30;
  for (const s of [-1, 1]) {
    for (let j = 0; j <= bands; j++) {
      const z = (-j * 640) / bands;
      for (let i = 0; i < stride; i++) {
        const w = i / (stride - 1);
        const x = s * (19 + w * w * 204);
        const n =
          height(x, z, 3) +
          0.5 * height(x, z, 8) +
          0.26 * height(x, z, 16) +
          0.13 * height(x, z, 46);
        const y = -28 + Math.min(1, w * 2.6) * (9 + 34 * w + 16 * n + 13 * height(x, z, 2));
        const c = verts.length / 3;
        verts.push(x, y, z);
        if (i > 0 && j > 0) {
          indices.push(c - stride - 1, c - stride, c, c, c - 1, c - stride - 1);
        }
      }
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
      // Cantilevered signal decks, alternate aerials and floodlit sea walls.
      const mast = 4 + ((i * 3 + s + 1) % 5);
      const deck = i % 3 === 1 ? 7.5 : 5.2;
      base.box(0x071329, x, h - 2, z, deck, 1.3, 6.4);
      base.box(0x55687b, x, h - 1.23, z, deck + 0.3, 0.27, 6.73);
      base.box(0x343d52, x, h + 0.16, z, 2.15, 2.1, 3.2);
      base.box(0x576377, x, h + 1, z, 1, 5, 1.5);
      base.box(0x273141, x, h + mast * 0.5, z, 0.31, mast, 0.31);
      base.box(-0xff6730, x, h + mast, z, 0.31, 0.48, 0.31);
      base.box(0x475465, x - s * (deck * 0.5 - 0.4), h + 0.14, z - 1, 0.23, 3.25, 0.27);
      base.box(-0xffb268, x, h - 1.93, z + 3.24, deck - 0.69, 0.18, 0.14);
      base.box(-0xff9750, x - s * deck * 0.497, h - 1.93, z, 0.12, 0.18, 5.4);
      base.box(0x263145, x, h * 0.35, z + 5.46, 6, 0.84, 2.4);
      base.box(0xd15222, x, h * 0.35 - 0.61, z + 5.46, 5.6, 0.42, 2.24);
      base.box(0x0c1523, x, -15, z, 11, 6.2, 16);
      base.box(0x384656, x, -12.1, z, 11.5, 0.65, 16.72);
      base.box(-0xf37129, x - s * 5.74, -12.84, z, 0.15, 0.21, 13);
      if (i % 3 === 0) {
        base.box(0x213549, x, h + 1.62, z, 9.2, 0.76, 1.6);
        base.box(0xa6381c, x, h + 1.13, z, 7.78, 0.37, 1.2);
      }
      for (let j = 0; j < 5; j++) {
        base.box(-0xff9b46, x - s * 2.05, h - 6 - j * 1.15, z + 3, 0.22, 0.56, 0.32);
        base.box(0x314354, x - s * 2.66, -10 + j * 2, z, 2, 1.43, 10);
        base.box(0x8093a0, x - s * 3.65, -9.41 + j * 2, z, 0.16, 0.26, 9.96);
        base.box(-0xefa571, x - s * 3.21, -9.78 + j * 2, z + 5.07, 0.49, 0.19, 0.18);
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
  terrain.setIndex(indices);
  terrain.computeVertexNormals();
  // The row at each end is shared by consecutive draws of the same tile.
  const normals = terrain.getAttribute("normal");
  const average = new T.Vector3();
  const end = new T.Vector3();
  for (const first of [0, (bands + 1) * stride]) {
    for (let i = first; i < first + stride; i++) {
      const j = i + bands * stride;
      average.fromBufferAttribute(normals, i).add(end.fromBufferAttribute(normals, j)).normalize();
      normals.setXYZ(i, average.x, average.y, average.z);
      normals.setXYZ(j, average.x, average.y, average.z);
    }
  }
  const land = new T.Mesh(
    terrain,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: surfaces(sky),
      vertexShader: `
      uniform float sector;
      varying vec3 rock,mist,point;
      varying float haze,slope;
      void main(){
        vec3 p=(modelMatrix*vec4(position,1.)).xyz;
        vec3 n=normal*sign(normal.y);
        point=position;
        slope=n.y;
        float sunlight=max(0.,dot(n,normalize(vec3(.43,.29,-1.))));
        rock=mix(vec3(.036,.061,.093),vec3(.22,.26,.29),n.y*n.y);
        rock+=vec3(.73,.45,.22)*pow(sunlight,3.);
        if(sector==2.)rock=rock.bgr*vec3(.82,.96,1.13);
        if(sector==3.)rock*=vec3(.71,.43,.46);
        float dist=length(p-cameraPosition);
        float sun=exp(-3.*abs(p.x/dist-.15));
        mist=mix(vec3(.32,.34,.43),vec3(.98,.54,.29),sun);
        if(sector==2.)mist=mix(vec3(.21,.31,.56),vec3(.34,.69,.79),sun);
        if(sector==3.)mist=mix(vec3(.29,.18,.26),vec3(.93,.37,.14),sun);
        haze=1.-exp(-dist*.0042);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      uniform float sector;
      uniform sampler2D grain;
      varying vec3 rock,mist,point;
      varying float haze,slope;
      void main(){
        if(point.y < -18.)discard;
        // Multiples of 1/640 on Z keep the strata continuous at tile seams.
        vec2 uv=vec2(point.z+.44*abs(point.x),point.y+.35*abs(point.x));
        vec4 wide=texture2D(grain,uv/80.);
        vec4 fine=texture2D(grain,uv*(28./640.)+wide.rg*.029);
        vec4 grainy=texture2D(grain,uv*vec2(.1453125,.32)+fine.rg*.05);
        float height=dot(wide-.5,vec4(.64,.39,.24,.19));
        float strata=abs(height+dot(fine-.5,vec4(.14,.08,.04,.02)));
        float sunlit=smoothstep(.04,.28,strata);
        float crags=smoothstep(.43,.58,grainy.r*.57+fine.g*.43+height*.33);
        vec3 face=rock*(.14+.28*sunlit+.61*fine.r+.31*grainy.b+.47*crags);
        float bank=point.y+height*16.+fine.g*4.;
        float snow=smoothstep(.39,.9,slope+height*.59+(grainy.r-.5)*.4);
        if(sector==2.)
          face+=vec3(.55,.67,.71)*snow*smoothstep(-19.,13.,bank);
        else if(sector==1.)
          face+=vec3(.57,.58,.58)*snow*smoothstep(18.,46.,bank);
        else
          face+=vec3(.92,.22,.07)*exp(-strata*66.)*smoothstep(.36,.9,wide.g);
        float surf=1.-smoothstep(-17.91,-17.56,point.y-grainy.r*.64-wide.g*.19);
        face+=(sector==3.?vec3(.76,.18,.03):vec3(.23,.32,.39))*surf;
        gl_FragColor=vec4(mix(face,mist,haze),1.);
      }`,
    }),
  );
  const tile = new T.Group();
  tile.add(land, base.mesh(sky, "tower"));
  const tiles = [tile, tile.clone()];
  return tiles;
}
