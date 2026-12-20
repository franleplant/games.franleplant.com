use super::kit::{material::*, *};
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;
pub const VERTEX: &str = r#"
    #include <skinning_pars_vertex>
    uniform float age, fan, lift;
    attribute vec4 dye;
    attribute float tuft, cover;
    varying vec4 tone;
    varying vec3 N;
    varying vec3 point;
    varying vec2 fibre;
    void main() {
      mat4 skin=getBoneMatrix(skinIndex.x);
      if(skinWeight.y>0.)skin=skin*skinWeight.x+getBoneMatrix(skinIndex.y)*skinWeight.y;
      mat4 bone=bindMatrixInverse*skin*bindMatrix;
      vec3 p=position;
      tone=dye;
      point=p;
      fibre=vec2(tuft,cover);
      if(dye.a>3.5){
        float i=floor(dye.a)-4.;
        vec3 attach=vec3(-.339,.043,0.);
        vec3 axis=p-attach;
        // Unfurl from a single brush to a crescent of spirit fire.
        float arc=age*.44-tuft*5.7+.69*i;
        float curl=sin(arc)*tuft*(.059+.047*tuft);
        if(abs(i-4.0)>.1){
          axis.xy*=fan;
          axis.x-=tuft*(1.-fan)*fan;
          axis.z*=fan;
        } else {
          axis.y-=.26*tuft*(1.-fan);
          axis.x-=.08*tuft;
          axis.y+=sin(tuft*5.5)*.15*(1.-fan);
        }
        // Collapse every secondary lock to its root when only the
        // central brush is summoned, including its independent motion.
        float spread=abs(i-4.0)>.1?fan:1.;
        p=attach+axis;
        p.y+=spread*(curl+tuft*lift);
        p.x+=spread*tuft*tuft*cos(arc-.48)*.095;
        p.z+=spread*tuft*sin(arc*1.13)*.058;
      } else if(dye.a>1.94 && dye.a<2.2 && skinIndex.x<1.5){
        float w=max(0.,.13-p.x);
        p.y+=sin(age*.64+p.x*10.+dye.a*20.)*w*.057;
        p.z+=cos(age*.49+p.x*9.)*w*.038;
      }
      gl_Position=projectionMatrix*modelViewMatrix*bone*vec4(p,1.);
      N=normalMatrix*mat3(bone)*normal;
    }
  "#;
pub const FRAGMENT: &str = r#"
    uniform float age, fire, fan;
    uniform vec3 light;
    varying vec4 tone;
    varying vec3 N;
    varying vec3 point;
    varying vec2 fibre;
    void main(){
      vec3 n=normalize(N);
      float facing=dot(n,vec3(.43,.785,.439));
      float rim=1.-abs(n.z);
      float foil=dot(n,vec3(.13,.478,.867));
      vec3 gold=vec3(1.,.72,.18);
      float glow=smoothstep(.3,.91,rim);
      float coat=.32+.25*smoothstep(-.4,.25,facing)+.4*smoothstep(.14,.82,facing);
      vec3 col=tone.rgb*coat + vec3(.076,.069,.158)*(1.-facing);
      col*=1.-fibre.y*.72;
      col+=light*(.058+glow*.28);
      if(tone.a>3.5){
        float tip=fibre.x;
        float guard=sin(point.z*89.-tip*9.+tone.a)*cos(point.z*139.+tip*13.2);
        float tuft=tip+.066*n.z+.019*guard+.045*fract(tone.a);
        float hue=.43*facing+.57*foil;
        vec3 dusk=mix(vec3(.153,.086,.28),light,.14);
        vec3 frost=vec3(1.,.988,.98);
        col=mix(dusk,frost,smoothstep(-.08,.91,hue+.108*guard));
        col+=light*(.119+.35*glow);
        float plume=smoothstep(.657,.68,tuft)-smoothstep(.709,.739,tuft);
        float band=smoothstep(.615,.622,tuft)-smoothstep(.638,.645,tuft);
        vec3 flame=mix(vec3(.47,.02,.092),vec3(1.,.24,.1),smoothstep(.31,.94,hue));
        col=mix(col,flame,plume);
        col=mix(col,gold*(.45+.72*coat),band);
        col=mix(col,light*(.44+.49*coat)+.19*coat,smoothstep(.755,.86,tuft));
        col+=vec3(1.,.85,.72)*smoothstep(.85,1.,tuft);
        col+=vec3(1.,.97,.88)*smoothstep(.825,.98,foil)*.18;
        col*=1.-.38*smoothstep(.69,.97,rim);
      }else if(tone.a>1.55){
        col=tone.rgb*mix(.55+.68*coat,1.04,step(1.6,tone.a)*step(tone.a,1.78))+glow*light*.13;
      }else{
        float strand=point.y*194.+point.z*93.+point.x*31.;
        float detail=1.-smoothstep(.6,2.6,fwidth(strand));
        col*=1.+.068*sin(strand)*sin(point.z*211.+point.x*39.)*detail;
        col+=vec3(1.,.88,.46)*tone.a*.7*smoothstep(.76,.99,foil);
        col+=vec3(1.,.9,.45)*.56*smoothstep(.8,1.,n.y);
        col*=1.-.58*smoothstep(.68,.95,rim);
      }
      // Evaporate into luminous splinters instead of fading the whole rig.
      float spark=fract(sin(dot(floor(point*53.),vec3(27.4,31.8,119.7)))*32.4);
      float f=smoothstep(.0,.65,fire*(1.-.31*point.x));
      if(f>spark)discard;
      col+=f*(light+vec3(.39));
      gl_FragColor=vec4(col,1.);
    }
  "#;
pub const PLUMES: [[f64; 6]; 9] = [
    [-0.163, 0.35, 0.085, 0.842, 0.503, 1.007],
    [-0.278, 0.397, -0.361, 1.012, 0.072, 1.336],
    [-0.531, 0.588, -0.208, 0.935, -0.374, 1.391],
    [-0.728, 0.348, -0.976, 0.824, -0.814, 1.228],
    [-0.609, 0.546, -1.353, 0.431, -1.238, 1.145],
    [-0.589, 0.318, -1.367, 0.162, -1.608, 0.748],
    [-0.524, -0.061, -1.217, 0.411, -1.766, 0.241],
    [-0.458, 0.128, -1.209, -0.389, -1.684, -0.125],
    [-0.518, -0.407, -0.881, 0.001, -1.247, -0.526],
];
pub const BRUSH: usize = 4;
pub const MAGIC: [u32; 4] = [0xff4419, 0x1ebeff, 0xb858ff, 0x24ff9c];
fn throat(m: &mut Model) {
    m.sweep(
        1,
        &flow(&[
            [-0.401, 0.019, 0., 0.053, 0.06],
            [-0.323, 0.043, 0., 0.124, 0.123],
            [-0.226, 0.048, 0., 0.119, 0.13],
            [-0.124, 0.073, 0., 0.068, 0.078],
            [-0.03, 0.061, 0., 0.1, 0.111],
            [0.081, 0.038, 0., 0.145, 0.139],
            [0.179, 0.026, 0., 0.168, 0.158],
            [0.268, 0.041, 0., 0.168, 0.155],
            [0.356, 0.082, 0., 0.126, 0.117],
            [0.437, 0.092, 0., 0.071, 0.075],
        ]),
        12,
        fur(0xfffcf2),
    );
    for side in [-1., 1.] {
        m.sweep(
            1,
            &flow(&[
                [0.094, -0.083, side * 0.101, 0.036, 0.036],
                [0.057, -0.024, side * 0.128, 0.047, 0.031],
                [-0.034, 0.037, side * 0.11, 0.042, 0.027],
                [-0.12, 0.066, side * 0.068, 0.021, 0.021],
                [-0.218, 0.017, side * 0.114, 0., 0.],
            ]),
            8,
            fur(0xffedce),
        );
        m.sweep(
            1,
            &flow(&[
                [0.332, 0.123, side * 0.076, 0.068, 0.068],
                [0.224, 0.169, side * 0.108, 0.093, 0.076],
                [0.115, 0.164, side * 0.119, 0.081, 0.057],
                [-0.007, 0.191, side * 0.117, 0.048, 0.031],
                [-0.141, 0.296, side * 0.093, 0., 0.],
            ]),
            8,
            fur(0xfffcf2),
        );
        m.sweep(
            1,
            &[
                [0.307, 0.119, side * 0.106, 0.044, 0.044],
                [0.163, 0.113, side * 0.162, 0.079, 0.052],
                [0.054, 0.121, side * 0.159, 0.047, 0.039],
                [-0.064, 0.148, side * 0.153, 0.021, 0.021],
                [-0.175, 0.222, side * 0.136, 0., 0.],
            ],
            8,
            fur(0xffedce),
        );
        m.sweep(
            1,
            &[
                [0.263, 0.084, side * 0.113, 0.042, 0.042],
                [0.139, 0.055, side * 0.171, 0.056, 0.043],
                [0.038, 0.066, side * 0.159, 0.039, 0.035],
                [-0.082, 0.116, side * 0.141, 0., 0.],
            ],
            8,
            fur(0xfffcf2),
        );
        m.sweep(
            1,
            &[
                [0.365, 0.069, side * 0.054, 0.049, 0.049],
                [0.322, -0.024, side * 0.08, 0.082, 0.068],
                [0.252, -0.133, side * 0.086, 0.072, 0.075],
                [0.192, -0.212, side * 0.047, 0.028, 0.028],
                [0.086, -0.26, side * 0.035, 0., 0.],
            ],
            8,
            fur(0xffedce),
        );
        m.sweep(
            1,
            &[
                [0.378, 0.048, side * 0.056, 0.048, 0.048],
                [0.368, -0.052, side * 0.074, 0.054, 0.054],
                [0.314, -0.142, side * 0.053, 0.042, 0.042],
                [0.23, -0.221, side * 0.041, 0., 0.],
            ],
            8,
            fur(0xfffcf2),
        );
        m.sweep(
            1,
            &[
                [0.227, 0.202, 0., 0.02, 0.02],
                [0.197, 0.152, side * 0.141, 0.023, 0.023],
                [0.164, 0.059, side * 0.203, 0.022, 0.022],
                [0.146, -0.026, side * 0.215, 0.026, 0.026],
                [0.135, -0.116, side * 0.166, 0.022, 0.022],
                [0.125, -0.178, 0., 0.017, 0.017],
            ],
            8,
            Paint {
                color: 0xffaa21,
                gloss: 0.86,
                material: Some(BRASS),
                ..Default::default()
            },
        );
        m.sweep(
            1,
            &[
                [0.265, 0.202, 0., 0.02, 0.02],
                [0.235, 0.152, side * 0.141, 0.023, 0.023],
                [0.202, 0.059, side * 0.203, 0.022, 0.022],
                [0.184, -0.026, side * 0.215, 0.026, 0.026],
                [0.173, -0.116, side * 0.166, 0.022, 0.022],
                [0.163, -0.178, 0., 0.017, 0.017],
            ],
            8,
            Paint {
                color: 0xa8092b,
                gloss: 0.11,
                material: Some(FUR),
                ..Default::default()
            },
        );
        m.sweep(
            1,
            &[
                [0.303, 0.202, 0., 0.02, 0.02],
                [0.273, 0.152, side * 0.141, 0.023, 0.023],
                [0.24, 0.059, side * 0.203, 0.022, 0.022],
                [0.222, -0.026, side * 0.215, 0.026, 0.026],
                [0.211, -0.116, side * 0.166, 0.022, 0.022],
                [0.201, -0.178, 0., 0.017, 0.017],
            ],
            8,
            Paint {
                color: 0xffaa21,
                gloss: 0.86,
                material: Some(BRASS),
                ..Default::default()
            },
        );
    }
    m.orb(
        1,
        [0.185, -0.018, 0.211],
        [0.072, 0.069, 0.058],
        Paint {
            color: 0xa8092b,
            gloss: 0.38,
            ..Default::default()
        },
    );
    m.orb(
        1,
        [0.189, -0.021, 0.245],
        [0.055, 0.051, 0.043],
        Paint {
            color: 0xffaa21,
            gloss: 0.94,
            ..Default::default()
        },
    );
    m.orb(
        1,
        [0.194, -0.018, 0.28],
        [0.023, 0.026, 0.016],
        Paint {
            color: 0xfff5b0,
            gloss: 1.7,
            ..Default::default()
        },
    );
    m.sweep(
        1,
        &flow(&flow(&[
            [0.157, -0.018, 0.206, 0.025, 0.014],
            [0.041, 0.009, 0.232, 0.027, 0.011],
            [-0.117, 0.073, 0.212, 0.021, 0.007],
            [-0.274, 0.103, 0.191, 0.026, 0.008],
            [-0.461, 0.085, 0.194, 0.016, 0.006],
            [-0.648, 0.16, 0.203, 0., 0.],
        ])),
        6,
        Paint {
            color: 0xef172d,
            gloss: 2.,
            material: Some(EMISSIVE),
            ..Default::default()
        },
    );
    m.sweep(
        1,
        &flow(&flow(&[
            [0.157, -0.018, 0.206, 0.025, 0.014],
            [0.041, 0.119, 0.232, 0.027, 0.011],
            [-0.117, 0.183, 0.212, 0.021, 0.007],
            [-0.274, 0.213, 0.191, 0.026, 0.008],
            [-0.461, 0.228, 0.194, 0.016, 0.006],
            [-0.498, 0.3261, 0.203, 0., 0.],
        ])),
        6,
        Paint {
            color: 0xa8092b,
            gloss: 2.1,
            material: Some(EMISSIVE),
            ..Default::default()
        },
    );
}
fn head(m: &mut Model) {
    m.sweep(
        2,
        &flow(&[
            [-0.149, 0.031, 0., 0.079, 0.082],
            [-0.089, 0.026, 0., 0.133, 0.126],
            [0.008, 0.022, 0., 0.139, 0.138],
            [0.089, 0.011, 0., 0.094, 0.103],
            [0.141, -0.013, 0., 0.061, 0.081],
        ]),
        11,
        fur(0xffedce),
    );
    for side in [-1., 1.] {
        m.sweep(
            2,
            &[
                [-0.052, 0.113, side * 0.074, 0.02, 0.02],
                [0.019, 0.091, side * 0.121, 0.032, 0.026],
                [0.091, 0.056, side * 0.119, 0.021, 0.019],
                [0.147, 0.001, side * 0.088, 0.009, 0.009],
            ],
            8,
            fur(0xfffcf2),
        );
        m.sweep(
            2,
            &[
                [0.086, -0.034, side * 0.072, 0.028, 0.028],
                [0.159, -0.027, side * 0.068, 0.039, 0.03],
                [0.228, -0.042, side * 0.041, 0.026, 0.024],
                [0.264, -0.029, side * 0.02, 0.008, 0.008],
            ],
            8,
            fur(0xfffcf2),
        );
    }
    m.sweep(
        2,
        &flow(&[
            [-0.072, 0.044, 0., 0.117, 0.125],
            [0.031, 0.056, 0., 0.108, 0.147],
            [0.099, 0.021, 0., 0.082, 0.124],
            [0.152, -0.006, 0., 0.059, 0.082],
            [0.232, -0.022, 0., 0.033, 0.047],
            [0.277, -0.016, 0., 0.009, 0.026],
        ]),
        11,
        fur(0xfffcf2),
    );
    m.sweep(
        2,
        &[
            [0.212, -0.006, 0., 0.022, 0.05],
            [0.254, -0.004, 0., 0.027, 0.038],
            [0.278, 0.007, 0., 0.014, 0.029],
        ],
        8,
        Paint {
            color: 0x221733,
            gloss: 0.42,
            material: Some(FUR),
            ..Default::default()
        },
    );
    m.sweep(
        2,
        &[
            [0.018, -0.058, 0., 0.045, 0.109],
            [0.097, -0.074, 0., 0.036, 0.087],
            [0.176, -0.071, 0., 0.014, 0.06],
            [0.234, -0.068, 0., 0.005, 0.027],
        ],
        8,
        fur(0x221733),
    );
    m.sweep(
        9,
        &[
            [0., -0.018, 0., 0.032, 0.091],
            [0.061, -0.043, 0., 0.034, 0.08],
            [0.146, -0.053, 0., 0.023, 0.055],
            [0.194, -0.037, 0., 0.017, 0.042],
            [0.212, -0.021, 0., 0.007, 0.031],
        ],
        8,
        fur(0xffedce),
    );
    m.sweep(
        9,
        &[
            [0.022, -0.006, 0., 0.018, 0.097],
            [0.069, -0.026, 0., 0.023, 0.09],
            [0.176, -0.042, 0., 0.009, 0.043],
        ],
        7,
        fur(0xa8092b),
    );
    for side in [-1., 1.] {
        m.sweep(
            if side > 0. { 3 } else { 4 },
            &[
                [0.011, 0., 0., 0.092, 0.05],
                [-0.023, 0.096, side * 0.028, 0.082, 0.049],
                [-0.072, 0.191, side * 0.033, 0.053, 0.029],
                [-0.135, 0.277, side * 0.032, 0.018, 0.01],
                [-0.146, 0.308, side * 0.033, 0., 0.],
            ],
            9,
            fur(0xfffcf2),
        );
        m.sweep(
            if side > 0. { 3 } else { 4 },
            &[
                [-0.014, 0.085, side * 0.036, 0.075, 0.022],
                [-0.075, 0.193, side * 0.044, 0.045, 0.022],
                [-0.144, 0.305, side * 0.039, 0.002, 0.002],
            ],
            8,
            fur(0x221733),
        );
        m.sweep(
            if side > 0. { 3 } else { 4 },
            &[
                [0.005, 0.101, side * 0.052, 0.057, 0.015],
                [-0.073, 0.19, side * 0.062, 0.035, 0.01],
                [-0.131, 0.285, side * 0.047, 0.002, 0.002],
            ],
            8,
            fur(0xa8092b),
        );
        m.sweep(
            if side > 0. { 3 } else { 4 },
            &[
                [0.019, 0.089, side * 0.071, 0.035, 0.005],
                [-0.018, 0.137, side * 0.073, 0.018, 0.006],
                [-0.079, 0.203, side * 0.075, 0., 0.],
            ],
            6,
            Paint {
                color: 0xef172d,
                gloss: 1.7,
                material: Some(EMISSIVE),
                ..Default::default()
            },
        );
        m.sweep(
            if side > 0. { 3 } else { 4 },
            &[
                [0.072, 0.049, side * 0.016, 0.013, 0.013],
                [0.029, 0.123, side * 0.054, 0.016, 0.016],
                [-0.043, 0.203, side * 0.054, 0.012, 0.012],
                [-0.141, 0.298, side * 0.036, 0., 0.],
            ],
            7,
            fur(0xffedce),
        );
        m.sweep(
            if side > 0. { 3 } else { 4 },
            &[
                [-0.022, 0.061, side * 0.056, 0.021, 0.021],
                [-0.064, 0.116, side * 0.071, 0.027, 0.027],
                [-0.096, 0.171, side * 0.07, 0., 0.],
            ],
            6,
            fur(0xfffcf2),
        );
        m.sweep(
            2,
            &[
                [0.055, 0.009, side * 0.083, 0.043, 0.049],
                [-0.021, -0.012, side * 0.126, 0.059, 0.045],
                [-0.097, -0.026, side * 0.151, 0.048, 0.034],
                [-0.15, -0.005, side * 0.161, 0.023, 0.017],
                [-0.19, 0.066, side * 0.182, 0., 0.],
            ],
            8,
            fur(0xfffcf2),
        );
        m.sweep(
            2,
            &[
                [0.123, -0.008, side * 0.121, 0., 0.],
                [0.034, -0.032, side * 0.162, 0.014, 0.009],
                [-0.047, -0.041, side * 0.17, 0.018, 0.011],
                [-0.116, -0.04, side * 0.183, 0., 0.],
            ],
            6,
            Paint {
                color: 0xef172d,
                gloss: 1.7,
                material: Some(EMISSIVE),
                ..Default::default()
            },
        );
        m.sweep(
            2,
            &[
                [0.055, -0.03, side * 0.083, 0.043, 0.049],
                [-0.021, -0.051, side * 0.126, 0.059, 0.045],
                [-0.097, -0.065, side * 0.151, 0.048, 0.034],
                [-0.178, -0.063, side * 0.161, 0.023, 0.017],
                [-0.237, -0.036, side * 0.166, 0., 0.],
            ],
            8,
            fur(0xffedce),
        );
        m.sweep(
            2,
            &[
                [0.055, -0.069, side * 0.083, 0.043, 0.049],
                [-0.021, -0.09, side * 0.126, 0.059, 0.045],
                [-0.097, -0.104, side * 0.151, 0.048, 0.034],
                [-0.206, -0.121, side * 0.161, 0.023, 0.017],
                [-0.284, -0.138, side * 0.15, 0., 0.],
            ],
            8,
            fur(0xfffcf2),
        );
        m.sweep(
            2,
            &[
                [0.123, -0.086, side * 0.121, 0., 0.],
                [0.034, -0.11, side * 0.162, 0.014, 0.009],
                [-0.047, -0.119, side * 0.17, 0.018, 0.011],
                [-0.116, -0.128, side * 0.183, 0., 0.],
            ],
            6,
            Paint {
                color: 0xef172d,
                gloss: 1.7,
                material: Some(EMISSIVE),
                ..Default::default()
            },
        );
        m.sweep(
            2,
            &flow(&[
                [-0.058, 0.123, side * 0.098, 0.009, 0.009],
                [0.003, 0.103, side * 0.139, 0.017, 0.012],
                [0.062, 0.07, side * 0.145, 0.02, 0.016],
                [0.117, 0.039, side * 0.113, 0.016, 0.013],
                [0.155, 0.005, side * 0.084, 0.007, 0.007],
            ]),
            8,
            fur(0xfffcf2),
        );
        m.sweep(
            2,
            &flow(&[
                [-0.029, 0.119, side * 0.127, 0., 0.],
                [0.011, 0.087, side * 0.153, 0.011, 0.006],
                [0.074, 0.054, side * 0.157, 0.012, 0.006],
                [0.124, 0.029, side * 0.121, 0., 0.],
            ]),
            6,
            Paint {
                color: 0xa8092b,
                gloss: 1.7,
                material: Some(EMISSIVE),
                ..Default::default()
            },
        );
        m.sweep(
            2,
            &[
                [0.108, -0.031, side * 0.114, 0., 0.],
                [0.137, -0.042, side * 0.104, 0.008, 0.008],
                [0.169, -0.057, side * 0.082, 0.006, 0.006],
                [0.211, -0.064, side * 0.062, 0., 0.],
            ],
            6,
            fur(0x221733),
        );
        m.sweep(
            2,
            &[
                [-0.077, 0.139, side * 0.085, 0., 0.],
                [-0.013, 0.087, side * 0.128, 0.045, 0.011],
                [0.055, 0.048, side * 0.142, 0.043, 0.015],
                [0.106, 0.023, side * 0.127, 0.03, 0.01],
                [0.156, -0.014, side * 0.092, 0., 0.],
            ],
            8,
            Paint {
                color: 0xef172d,
                gloss: 1.7,
                material: Some(EMISSIVE),
                ..Default::default()
            },
        );
        m.sweep(
            2,
            &[
                [-0.044, 0.109, side * 0.135, 0., 0.],
                [0.022, 0.05, side * 0.157, 0.034, 0.011],
                [0.078, 0.025, side * 0.155, 0.026, 0.012],
                [0.129, 0.005, side * 0.124, 0., 0.],
            ],
            7,
            Paint {
                color: 0x221733,
                gloss: 1.7,
                material: Some(EMISSIVE),
                ..Default::default()
            },
        );
        m.sweep(
            2,
            &[
                [-0.006, 0.075, side * 0.163, 0.001, 0.001],
                [0.053, 0.038, side * 0.175, 0.017, 0.008],
                [0.109, 0.01, side * 0.148, 0., 0.],
            ],
            6,
            Paint {
                color: 0xffc224,
                gloss: 1.7,
                material: Some(EMISSIVE),
                ..Default::default()
            },
        );
        m.orb(
            2,
            [0.067, 0.035, side * 0.179],
            [0.006, 0.012, 0.005],
            Paint {
                color: 0xfffeed,
                gloss: 2.,
                ..Default::default()
            },
        );
        m.sweep(
            9,
            &[
                [0.147, -0.039, side * 0.058, 0.013, 0.013],
                [0.164, -0.009, side * 0.053, 0.008, 0.008],
                [0.167, 0.001, side * 0.053, 0., 0.],
            ],
            6,
            fur(0xfffcf2),
        );
        m.sweep(
            2,
            &[
                [0.128, -0.055, side * 0.09512, 0.012, 0.012],
                [0.114, -0.093, side * 0.09512, 0., 0.],
            ],
            6,
            fur(0xfffcf2),
        );
        m.sweep(
            2,
            &[
                [0.199, -0.055, side * 0.06246, 0.012, 0.012],
                [0.185, -0.124, side * 0.06246, 0., 0.],
            ],
            6,
            fur(0xfffcf2),
        );
    }
    m.sweep(
        2,
        &[
            [0.008, 0.166, 0., 0.005, 0.013],
            [0.079, 0.149, 0., 0.021, 0.042],
            [0.137, 0.087, 0., 0.016, 0.021],
            [0.17, 0.041, 0., 0., 0.],
        ],
        7,
        Paint {
            color: 0xef172d,
            gloss: 1.7,
            material: Some(EMISSIVE),
            ..Default::default()
        },
    );
    m.sweep(
        2,
        &[
            [0.042, 0.171, 0., 0.004, 0.009],
            [0.09, 0.156, 0., 0.014, 0.027],
            [0.121, 0.124, 0., 0.002, 0.003],
        ],
        6,
        Paint {
            color: 0xffaa21,
            gloss: 0.9,
            material: Some(BRASS),
            ..Default::default()
        },
    );
}
fn legs(m: &mut Model) {
    // The jaw uses the sword socket. Forelegs and hind legs share the
    // same weight zones but have different hocks and pastern lengths.
    for (top, fore, near) in [
        (6, true, true),
        (13, false, true),
        (10, true, false),
        (16, false, false),
    ] {
        let side = if near { 1. } else { -1. };
        let mid = top + 1;
        let toe = top + 2;
        let coat = if near { 0xfffcf2 } else { 0xbbb9e6 };
        let sock = if near { 0x221733 } else { 0x302036 };
        let pale = if near { 0xffedce } else { 0xbbb9e6 };
        let upper = if fore {
            [
                [-0.085, 0.149, 0., 0.027, 0.034],
                [-0.037, 0.087, 0., 0.076, 0.069],
                [0., 0.012, 0., 0.104, 0.088],
                [-0.007, -0.063, 0., 0.093, 0.077],
                [-0.028, -0.132, 0., 0.059, 0.055],
                [0., -0.215, 0., 0.042, 0.044],
                [0., -0.256, 0., 0.033, 0.033],
            ]
        } else {
            [
                [-0.041, 0.137, 0., 0.041, 0.048],
                [-0.037, 0.081, 0., 0.098, 0.073],
                [-0.024, 0.009, 0., 0.122, 0.087],
                [0.018, -0.062, 0., 0.11, 0.08],
                [0.044, -0.129, 0., 0.089, 0.071],
                [0.009, -0.209, 0., 0.055, 0.052],
                [0., -0.248, 0., 0.036, 0.036],
            ]
        };
        m.sweep(
            top,
            &upper,
            10,
            Paint {
                color: coat,
                gloss: 0.06,
                blend: Some((mid, &[0., 0., 0., 0., 0.05, 0.32, 0.78])),
                ..Default::default()
            },
        );
        m.sweep(
            top,
            &[
                [0.026, 0.057, side * 0.051, 0.037, 0.037],
                [-0.038, 0.019, side * 0.07, 0.057, 0.033],
                [-0.112, 0.016, side * 0.056, 0.035, 0.035],
                [
                    -0.193,
                    if fore { 0.094 } else { 0.048 },
                    side * 0.04,
                    0.,
                    0.,
                ],
            ],
            8,
            fur(pale),
        );
        m.sweep(
            top,
            &[
                [-0.044, -0.031, side * 0.054, 0.045, 0.045],
                [-0.104, -0.065, side * 0.043, 0.04, 0.04],
                [-0.172, -0.064, side * 0.031, 0., 0.],
            ],
            7,
            fur(coat),
        );
        let h = if fore { 0.006 } else { -0.056 };
        let ankle = if fore { -0.201 } else { -0.184 };
        let joint = if fore { 0.048 } else { 0.059 };
        m.sweep(
            mid,
            &[
                [0., 0.039, 0., 0.033, 0.033],
                [0., -0.008, 0., joint, joint],
                [h * 0.52, -0.046, 0., 0.051, 0.051],
                [h, -0.089, 0., 0.041, 0.041],
                [h * 0.81, -0.123, 0., 0.024, 0.024],
            ],
            9,
            fur(coat),
        );
        if !fore {
            m.sweep(
                mid,
                &[
                    [-0.032, -0.048, 0., 0.032, 0.032],
                    [-0.059, -0.084, 0., 0.041, 0.041],
                    [-0.111, -0.089, 0., 0., 0.],
                ],
                7,
                fur(coat),
            );
        }
        m.sweep(
            mid,
            &[
                [h * 0.65, -0.07, 0., 0.032, 0.032],
                [h, -0.103, 0., 0.043, 0.043],
                [h * 0.69, -0.14, 0., 0.035, 0.035],
                [0., ankle + 0.014, 0., 0.033, 0.033],
                [0., ankle - 0.021, 0., 0.036, 0.036],
            ],
            9,
            Paint {
                color: sock,
                gloss: 0.12,
                blend: Some((toe, &[0., 0., 0., 0.24, 0.69])),
                ..Default::default()
            },
        );
        m.sweep(
            mid,
            &[
                [h * 0.91, -0.089, 0., 0.046, 0.046],
                [h, -0.106, 0., 0.049, 0.049],
                [h * 0.78, -0.128, 0., 0.043, 0.043],
            ],
            9,
            fur(if near { 0xef172d } else { 0xa8092b }),
        );
        m.sweep(
            mid,
            &[
                [h * 0.81, -0.123, 0., 0.046, 0.046],
                [h * 0.68, -0.137, 0., 0.044, 0.044],
            ],
            9,
            Paint {
                color: 0xffaa21,
                gloss: 0.86,
                material: Some(BRASS),
                ..Default::default()
            },
        );
        m.sweep(
            toe,
            &[
                [0., 0.026, 0., 0.026, 0.026],
                [-0.008, -0.009, 0., 0.039, 0.036],
                [0.001, -0.046, 0., 0.036, 0.043],
                [0.045, -0.064, 0., 0.036, 0.058],
                [0.076, -0.067, 0., 0.024, 0.059],
            ],
            9,
            fur(sock),
        );

        for j in -1..=1 {
            let z = j as f64 * 0.039;
            let x = if j == 0 { 0.105 } else { 0.092 };
            m.sweep(
                toe,
                &[
                    [0.045, -0.051, z * 0.8, 0.019, 0.019],
                    [0.072, -0.063, z, 0.03, 0.024],
                    [x, -0.071, z, 0.025, 0.022],
                    [x + 0.016, -0.072, z, 0.014, 0.014],
                ],
                7,
                fur(if near { 0x3c2841 } else { sock }),
            );
            m.sweep(
                toe,
                &[
                    [x, -0.065, z, 0.012, 0.012],
                    [x + 0.018, -0.069, z, 0.011, 0.011],
                    [x + 0.038, -0.089, z * 1.08, 0., 0.],
                ],
                6,
                fur(pale),
            );
        }
    }
}
fn fur(color: u32) -> Paint<'static> {
    Paint {
        color,
        material: Some(FUR),
        ..Default::default()
    }
}
#[wasm_bindgen(js_name=buildKitsune)]
pub fn build() -> Model {
    let mut m = Model::new(false);
    m.spirit = true;
    m.rig.bones[0].at = [0., 0., 0.]; // hips
    m.rig.bones[1].at = [0., 0., 0.]; // torso
    m.rig.bones[2].at = [0.392, 0.105, 0.]; // head
    m.rig.bones[3].parent = 2;
    m.rig.bones[3].at = [-0.068, 0.098, 0.082]; // hair
    m.rig.bones[4].parent = 2;
    m.rig.bones[4].at = [0.03, 0.098, -0.082]; // scarf
    m.rig.bones[5].at = [-0.339, 0.043, 0.]; // tail
    m.rig.bones[6].at = [0.228, 0.005, 0.103]; // arm
    m.rig.bones[7].at = [0., -0.229, 0.]; // elbow
    m.rig.bones[8].at = [0., -0.201, 0.]; // hand
    m.rig.bones[9].parent = 2;
    m.rig.bones[9].at = [0.025, -0.071, 0.]; // weapon
    m.rig.bones[10].at = [0.228, 0.005, -0.103]; // offArm
    m.rig.bones[11].at = [0., -0.229, 0.]; // offElbow
    m.rig.bones[12].at = [0., -0.201, 0.]; // offHand
    m.rig.bones[13].at = [-0.288, 0.005, 0.086]; // thigh
    m.rig.bones[14].at = [0., -0.22, 0.]; // knee
    m.rig.bones[15].at = [0., -0.184, 0.]; // foot
    m.rig.bones[16].at = [-0.288, 0.005, -0.086]; // offThigh
    m.rig.bones[17].at = [0., -0.22, 0.]; // offKnee
    m.rig.bones[18].at = [0., -0.184, 0.]; // offFoot
    throat(&mut m);
    head(&mut m);
    legs(&mut m);
    let arc = tails(&mut m);
    m.assemble(&[]);
    m.stations(&arc);
    m
}

// Cubic plumes and the smaller locks growing along both edges share
// the same wave station. The central brush also works alone.
fn tails(m: &mut Model) -> Vec<f64> {
    let mut stations = vec![];
    for (i, [a, b, c, d, x, y]) in PLUMES.into_iter().enumerate() {
        let width = [
            0.111, 0.122, 0.108, 0.127, 0.108, 0.119, 0.107, 0.099, 0.104,
        ][i];
        let phase = i as f64;
        let angle = y.atan2(x);
        let profile: [Section; 21] = std::array::from_fn(|k| {
            let u = k as f64 / 20.;
            let w = 1. - u;
            let l = 3. * w * w * u;
            let n = 3. * w * u * u;
            let end = u * u * u;
            let wave = (PI * u).sin();
            let radius = 0.035 * w + width * wave.powf(1.08) * (0.5 + 0.97 * u);
            let bend = 0.076 * (2.6 * phase + u * PI * 2.3).sin() * wave.powi(2);
            stations.extend([u; 10]);
            [
                a * l + c * n + x * end - bend * angle.sin(),
                b * l + d * n + y * end + bend * angle.cos(),
                (0.143 * (phase * 2.4).sin() + 0.045 * phase.cos()) * wave
                    + 0.018 * (phase - 4.) * u,
                radius * if i == BRUSH { 1.31 } else { 1. },
                radius * (0.75 + 0.14 * wave) * if i == BRUSH { 1.19 } else { 1. },
            ]
        });
        let silk = |gloss| Paint {
            color: 0xfffcf2,
            gloss,
            material: Some(EMISSIVE),
            ..Default::default()
        };
        m.sweep(5, &profile, 10, silk(4. + phase));
        for side in [-1., 1.] {
            for j in 0..3 {
                let k = 3 + j * 4 + (i + j + usize::from(side > 0.)) % 3;
                let len = 0.92 + 0.16 * (2.53 * phase + 3.13 * j as f64 + side).sin();
                let locks: [Section; 8] = std::array::from_fn(|l| {
                    let [h, r] = [
                        [0.49, 0.019],
                        [0.71, 0.034],
                        [0.84, 0.041],
                        [0.91, 0.037],
                        [1., 0.027],
                        [1.11, 0.018],
                        [1.28, 0.008],
                        [1.46, 0.],
                    ][l];
                    let [x, y, z, w, _] = profile[k + l];
                    let prev = profile[k + l - 1];
                    let dx = x - prev[0];
                    let dy = y - prev[1];
                    let offset =
                        (w * h + 0.052 * (l as f64 / 7.).powi(2)) * side * len / dx.hypot(dy);
                    stations.extend([(k + l) as f64 / 20.; 5]);
                    [
                        x - dy * offset,
                        y + dx * offset,
                        z + 0.036 * (l as f64 * 0.46 + phase + j as f64).sin(),
                        r,
                        r * 0.85,
                    ]
                });
                m.sweep(5, &locks, 5, silk(4. + phase + 0.25));
            }
        }
    }
    stations
}

#[wasm_bindgen(js_name=foxPlumes)]
pub fn plumes() -> Vec<f64> {
    PLUMES.as_flattened().to_vec()
}
#[wasm_bindgen(js_name=foxMagic)]
pub fn magic() -> Vec<u32> {
    MAGIC.to_vec()
}

use crate::combat_fx::{clamp, mix};
const REACH: f64 = 0.638;
#[wasm_bindgen(js_name=foxFlight)]
pub fn flight(age: f64, ratio: f64, nine: bool, reduced: bool) -> Vec<f64> {
    trajectory(age, ratio, nine, reduced).to_vec()
}
pub(crate) fn trajectory(age: f64, ratio: f64, nine: bool, reduced: bool) -> [f64; 9] {
    let u = clamp((age - 4.) / 13.);
    let rise = (PI * u).sin();
    let charge = clamp(age / 4.);
    let release = clamp((age - 3.) / 4.);
    let size = (if nine { 1.06 } else { 0.925 }) * (0.58 + 0.42 * charge);
    let nose = if age < 4. {
        mix(-0.19, 0., charge)
    } else {
        (age - 4.) / 13. * 700. * ratio
    };
    let x = nose - REACH * size;
    let y = -0.47 - (if reduced { 0.13 } else { 0.42 }) * rise - 0.06 * charge;
    let fan = if nine { clamp((age - 3.) / 6.) } else { 0. };
    let fire = 0_f64.max(1. - age / 3.7).max((age - 19.) / 9.);
    [x, y, size, release, charge, u, rise, fan, fire]
}

#[wasm_bindgen(js_name=foxPose)]
pub fn pose(
    age: f64,
    u: f64,
    charge: f64,
    release: f64,
    rise: f64,
    reduced: bool,
    slot: usize,
) -> Vec<f64> {
    let [t, thrust, spring, arc, hip, yaw] = body(age, u, charge, release, rise, reduced);
    let torso = 0.047 * arc - 0.089 * spring;
    let head = -thrust * 0.84 - 0.21 * rise + 0.062 * (t * 0.55).sin();
    let chest = hip + torso;
    let brow = chest + head;
    let x = (REACH / yaw.cos() + 0.105 * chest.sin() - 0.278 * brow.cos() + 0.007 * brow.sin())
        / chest.cos();
    let [r, g, b] = rgb(MAGIC.get(slot).copied().unwrap_or_default());
    let mut out = vec![
        t,
        yaw,
        x,
        (1. - rise) * 0.065,
        r,
        g,
        b,
        hip,
        torso,
        head,
        -0.24 * rise + 0.034 * (t * 0.91).cos(),
        -0.17 + 0.43 * rise + 0.047 * t.sin(),
        -0.057 + 0.31 * rise + 0.066 * (t * 0.71).sin(),
        -thrust * 0.84,
    ];
    for near in [true, false] {
        let reach = (PI * clamp(u + if near { -0.087 } else { 0.145 })).sin();
        let kick = (PI * clamp(u + if near { 0.085 } else { 0.215 })).sin();
        out.extend([
            mix(-0.74, if near { -0.038 } else { 0.17 }, release)
                + reach * if near { 0.32 } else { 0.82 },
            1.29 - 0.53 * reach + 0.12 * arc,
            -0.69 - 0.56 * reach - 0.34 * arc,
            0.88 - 0.54 * release - (if near { 0.38 } else { 1.01 }) * kick,
            -1.34 - 0.47 * spring + (if near { 0.18 } else { 0.65 }) * kick,
            1.12 - 0.98 * kick - 0.26 * arc,
        ]);
    }
    out
}

pub(crate) fn body(
    age: f64,
    u: f64,
    charge: f64,
    release: f64,
    rise: f64,
    reduced: bool,
) -> [f64; 6] {
    let t = if reduced { 11. } else { age };
    let thrust = if reduced { 0. } else { 0.25 * (PI * u).cos() };
    let spring = (PI * charge).sin();
    let arc = if reduced { 0. } else { (PI * u * 2.).sin() };
    let yaw = -0.21 + 0.14 * release - 0.19 * rise;
    let hip = thrust - 0.12 * spring + 0.041 * arc;
    [t, thrust, spring, arc, hip, yaw]
}
