import * as T from "three";

// The hide, luminous horns and whiskers share the timing of each discharge.
export class Aura {
  age = { value: 0 };
  surge = { value: 0 };
  charge = { value: 0 };
  impact = { value: 0 };
  death = { value: 0 };
  gaze = { value: 0 };
  blink = { value: 0 };

  coat(m: T.MeshPhongMaterial | T.MeshBasicMaterial, moving = false) {
    m.customProgramCacheKey = () => (moving ? "storm-ribbons" : "storm");
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        galeTime: this.age,
        storm: this.surge,
        energy: this.charge,
        collapse: this.death,
        contact: this.impact,
        gaze: this.gaze,
        blink: this.blink,
      });
      const vars = `
        varying vec3 localPoint;
        varying vec3 world;
        varying float strike;
        uniform float galeTime,storm,energy,collapse,contact,gaze,blink;
      `;
      shader.vertexShader =
        vars +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        localPoint = position;
        ${
          moving
            ? `
          float t=abs(position.x);
          float w=t*t*.082;
          transformed.y+=w*(sin(galeTime*3.+position.x*1.4)*.63+energy*.61-.51);
          transformed.z+=w*(cos(galeTime*4.-t*2.)*.42-energy*.92);
          transformed.x+=w*sign(position.x)*.43*storm;
        `
            : ""
        }
        vec4 p=vec4(transformed,1.);
        strike=contact;
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
          strike*=.68*(1.-smoothstep(0.,5.,float(gl_InstanceID)));
        #endif
        world=(modelMatrix*p).xyz;
      `,
        );
      shader.fragmentShader =
        vars +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
        ${
          m instanceof T.MeshPhongMaterial
            ? `
          vec3 ink=diffuseColor.rgb;
          float cavity=1.-smoothstep(.0005,.014,dot(ink,vec3(1.)));
          float cobalt=smoothstep(-.018,.14,ink.g-ink.r);
          float gilt=smoothstep(.16,.57,ink.r-ink.b);
          float edge=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.7);
          float streak=.5+.5*sin(22.*(localPoint.z+localPoint.x*.85)+3.*sin(16.*localPoint.y));
          vec3 cold=vec3(.12,.72,1.)*(.21+storm*.56+energy*.62);
          outgoingLight+=edge*(cold+gilt*vec3(1.,.38,.04))*(.54+.46*streak);
          outgoingLight+=cold*storm*cobalt*(.05+.086*streak);
          outgoingLight+=strike*vec3(1.,.279,.04)*(.041+.23*edge);
          outgoingLight+=vec3(.98,.39,.07)*gilt*streak*.127;
          outgoingLight*=1.-.96*cavity;
        `
            : `
          outgoingLight=mix(outgoingLight,vec3(1.,.89,.45),energy*.42*smoothstep(.3,.9,diffuseColor.g));
          if(diffuseColor.r > .96 && diffuseColor.g < .001){
            vec2 eye=vec2(abs(localPoint.x),localPoint.y);
            float s=sign(localPoint.x);
            float u=(eye.x-.335)/.876;
            float mid=.108+.407*u*u+.083*u;
            float lid=abs(eye.y-mid);
            vec2 q=vec2(eye.x-.73-s*gaze*.079,eye.y-.231);
            float r=length(q);
            float slit=length(q*vec2(2.35+energy, .85));
            float fiber=.5+.5*cos(47.*atan(q.y,q.x)+sin(r*94.));
            float iris=1.-smoothstep(.115,.16,r);
            float pupil=1.-smoothstep(.066,.081,slit);
            float reflection=1.-smoothstep(.017,.031,length(q-vec2(.042*s,.051)));
            vec3 base=mix(vec3(.002,.135,.215),vec3(.91,.26,.04),storm);
            vec3 arc=mix(vec3(.054,.91,.81),vec3(1.,.83,.12),storm);
            vec3 glass=mix(base,arc,iris);
            glass+=vec3(.69,1.,1.)*(.059+.61*iris)*(.52+fiber*.48);
            glass+=vec3(.84,.86,.7)*(1.-smoothstep(.012,.036,abs(slit-.087)));
            glass=mix(glass,vec3(.002,.012,.034),pupil);
            glass+=vec3(1.)*reflection;
            outgoingLight=mix(glass,vec3(.001,.014,.021),smoothstep(.098-blink*.124,.15-blink*.124,lid));
          }
        `
        }
        if(collapse>0.){
          vec3 q=floor(localPoint*11.);
          float noise=fract(sin(dot(q,vec3(71.4,81.77,38.217)))*38246.19);
          float crack=noise*.14+.078*sin(localPoint.x*28.+localPoint.y*19.+9.*localPoint.z);
          float front=collapse*1.34-.38-crack+.074*world.y-abs(world.x)*.022;
          if(front>.43)discard;
          outgoingLight+=vec3(.6,1.,1.)*smoothstep(.065,.43,front);
        }
        #include <opaque_fragment>
      `,
        );
    };
  }
}

// Camera facing ribbons sweep back from the cheek fins and crown.
// A lock has a curved core, veins and a second glowing wispy edge. Its
// bending wave arrives at the root first, with lag towards the tip.
export class Gale {
  mesh: T.Mesh;
  kick = { value: 0 };
  constructor(a: Aura) {
    const geom = new T.BufferGeometry();
    const p: number[] = [],
      indices: number[] = [];
    const total = 14;
    for (const s of [-1, 1])
      for (let i = 0; i < total; i++)
        for (let n = 0; n <= 31; n++) {
          const k = p.length / 3;
          for (const side of [-1, 1]) p.push((i + 1) * s, n / 31, side);
          if (n > 0) indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
        }
    geom.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    geom.setIndex(indices);
    this.mesh = new T.Mesh(
      geom,
      new T.ShaderMaterial({
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        forceSinglePass: true,
        uniforms: {
          age: a.age,
          rage: a.surge,
          energy: a.charge,
          wind: this.kick,
          death: a.death,
        },
        vertexShader: `
        uniform float age,rage,wind,energy,death;
        varying vec4 strand;
        vec3 mane(float k,float s,float t){
          float a=k*.213-1.16;
          float wave=age*4.6-3.72*t+2.*k+s;
          float flare=.52*rage+.32*wind+.18*energy;
          float distance=(2.24+flare+.46*sin(k*9.132))*t;
          float curl=.24*sin(4.5*t+age*2.2+k*.81)+.178*sin(wave);
          float spread=distance*(1.+curl*.68);
          float x=.69+.18*cos(a)+spread*cos(a);
          float y=.41*sin(a)+spread*sin(a)+t*(.56+(.38+.5*rage)*t+curl);
          float z=-.031-t*(1.12+1.4*t+1.86*wind+.42*cos(k*3.82));
          return vec3(x*s,y,z);
        }
        void main(){
          float k=abs(position.x)-1.,s=sign(position.x),t=position.y;
          vec3 point=mane(k,s,t);
          vec4 eye=modelViewMatrix*vec4(point,1.);
          vec3 tangent=mat3(modelViewMatrix)*(mane(k,s,t+.01)-point);
          vec2 normal=normalize(vec2(tangent.y,-tangent.x)+.0000001);
          float thickness=(.17+.078*cos(k*7.)+.076*rage)*pow(max(0.,sin(t*3.14159)),.63);
          eye.xy+=normal*thickness*position.z;
          gl_Position=projectionMatrix*eye;
          strand=vec4(position.z,t,k,(1.-smoothstep(.04,.52,death))*(.87+.13*sin(k*2.31+age*3.)));
        }
      `,
        fragmentShader: `
        uniform float age,rage,wind,energy;
        varying vec4 strand;
        void main(){
          float t=strand.y,k=strand.z;
          float w=strand.x+.147*sin(t*16.-age*5.1+k)*t;
          float x=abs(w);
          float comb=.5+.5*cos(w*21.+sin(t*7.+4.*w)*1.83+k);
          float plume=1.-smoothstep(.36,.68,x+comb*.18);
          float barb=1.-smoothstep(0.,.047,abs(w-.748*sin(t*4.+k+age*1.61)));
          float edge=.16*(1.-smoothstep(.2,1.,x));
          float pulse=.5+.5*sin(k+t*7.-6.*age);
          float light=.25+rage*.27+energy*.41;
          vec3 base=mix(vec3(.004,.065,.082),vec3(.066,.84,.83),t);
          vec3 shade=base*(.59+.41*comb);
          vec3 c=mix(shade,vec3(.61,1.,1.),light*(.25+.75*pulse)+.4*barb);
          float fade=smoothstep(.015,.26,t)*(1.-smoothstep(.84,1.,t));
          float opacity=fade*max((plume+edge)*(.43+light*.51),barb*(.56+.17*light))*strand.w;
          gl_FragColor=vec4(c,opacity);
          #include <colorspace_fragment>
        }
      `,
      }),
    );
    this.mesh.frustumCulled = false;
  }
}

// The shield conforms to the head. The rotating bands live on the outside
// of an ellipsoid and vanish almost entirely when seen face on.
export class WardingVeil {
  private amount = { value: 0 };
  private strength = 0;
  mesh: T.Mesh;
  constructor(aura: Aura) {
    this.mesh = new T.Mesh(
      new T.SphereGeometry(1, 64, 44),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { t: aura.age, charge: aura.charge, amount: this.amount },
        vertexShader: `
        varying vec3 eye,localPoint,vNormal;
        void main(){
          localPoint=position;
          vNormal=normalMatrix*normal;
          vec4 p=modelViewMatrix*vec4(position,1.);
          eye=-p.xyz;
          gl_Position=projectionMatrix*p;
        }
      `,
        fragmentShader: `
        varying vec3 eye,localPoint,vNormal;
        uniform float t,charge,amount;
        void main(){
          vec3 view=normalize(eye),n=normalize(vNormal);
          float facing=abs(dot(view,n));
          float edge=1.-smoothstep(.016,.774,facing);
          float rim=1.-smoothstep(.012,.238,facing);
          vec3 p=normalize(localPoint);
          float a=atan(p.y,p.x);
          float b=a+t*.61;
          float barrier=.515+.064*cos(6.*b);
          float flare=.5+.5*sin(3.*a+3.6*t);
          float crackle=.5+.5*sin(27.*a+15.*t+3.*cos(t*7.2-12.*a));
          float ring=1.-smoothstep(.004,.021,abs(p.z-barrier));
          float band=1.-smoothstep(.004,.013,abs(p.z-barrier+.13));
          float crest=abs(p.z-barrier+.065)+.05*abs(sin(18.*b));
          float gilt=1.-smoothstep(.008,.026,abs(crest-.041));
          float sweep=.5+.5*cos(p.z*17.-5.*t+.6*sin(6.*a+t));
          vec3 cold=vec3(.204,.133,.94);
          vec3 plasma=vec3(.15,.84,1.);
          vec3 light=mix(cold,plasma,flare);
          float pattern=ring+band*.76+gilt*.95;
          vec3 color=light*(edge*(.19+.36*sweep+charge*.19)+.49*rim);
          color+=vec3(1.,.8,.36)*pattern*smoothstep(.22,.8,edge);
          color+=vec3(.57,1.,1.)*(rim*(.14+.87*flare+.22*crackle)+.08*sweep*edge);
          gl_FragColor=vec4(color,amount);
          #include <colorspace_fragment>
        }
      `,
      }),
    );
    this.mesh.position.set(0, -0.084, 0.31);
  }
  update(guard: boolean, dt: number, t: number, snap: number) {
    this.strength = Math.max(
      0,
      Math.min(guard ? 1 : 0.42, this.strength + dt * (guard ? 5.7 : -4.7)),
    );
    this.amount.value = this.strength * (1 - 0.71 * snap);
    this.mesh.visible = this.amount.value > 0;
    const scale = 1 + 0.023 * Math.sin(t * 4) + (guard ? -0.21 : 0.47) * (1 - this.strength);
    this.mesh.scale.set(2.22 * scale, 2.07 * scale, 2.216 * scale);
  }
}
