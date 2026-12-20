//! Road enemies. Sculpted skin and the wing membranes are separate fields.
//! The remaining profiles share one bind-space mesh and animation palette.
//! Profile coordinates and brush sizes are in thousandths of standing height.
use super::kit::{bone::*, material::*, Shape::*, *};
use crate::rig;
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

#[wasm_bindgen(js_name = bowDraw)]
pub fn bow_draw() -> f64 {
    0.25
}

#[wasm_bindgen(js_name = createEnemy)]
pub fn build(kind: u32) -> Model {
    let mut m = Model::new(!matches!(kind, 2 | 3));
    match kind {
        1 => imp(&mut m),
        2 => wolf(&mut m),
        3 => bat(&mut m),
        4 => ogre(&mut m),
        5 => caster(&mut m),
        7 => archer(&mut m),
        8 => guard(&mut m),
        9 => moth(&mut m),
        _ => panic!("unknown road enemy"),
    }
    m
}

fn append(m: &mut Model, p: Part) {
    m.mesh.part(p, &m.rig, &m.rig.palette, false, false);
}

fn form(bone: u8, color: u32, material: u8) -> Profile<'static> {
    Profile {
        sides: 10,
        steps: 2,
        gloss: if matches!(material, STEEL | BRASS) {
            0.82
        } else {
            0.23
        },
        crease: if matches!(material, SKIN | FUR) {
            39.
        } else {
            28.
        },
        ..Profile::new(bone, color, material)
    }
}

fn band(bone: u8, color: u32, material: u8, [x, y, z]: Point, [u, v, w]: Point, r: f64, d: f64) {
    profile(
        Loft,
        Profile {
            bevel: 0.29,
            steps: 1,
            ..form(bone, color, material)
        },
        &[[x, y, z, r, d, 0.], [u, v, w, r, d, 0.]],
    );
}
fn spike(
    bone: u8,
    color: u32,
    material: u8,
    [x, y, z]: Point,
    [u, v, w]: Point,
    [a, b, c]: Point,
    r: f64,
    sides: usize,
) {
    profile(
        Loft,
        Profile {
            sides,
            steps: 1,
            crease: 24.,
            ..form(bone, color, material)
        },
        &[
            [x, y, z, r, r * 0.8, 0.],
            [u, v, w, r * 0.61, r * 0.45, 0.],
            [a, b, c, 1., 1., 0.],
        ],
    );
}

fn demon_skin(mut skin: Part, width: f64) -> Part {
    for v in &mut skin.vertices {
        let [_, y, z] = wide(v.pos);
        let lateral = z.abs() / width;
        // Smooth the belly through the lumbar joint before blending the shoulders.
        if lateral < 0.65 && y < 0.735 {
            let waist = smooth((y - 0.525) / 0.117);
            let ribs = smooth((y - 0.594) / 0.141);
            v.joints = [HIPS, LUMBAR, CHEST, 0];
            v.weights = [1. - waist, waist * (1. - ribs), waist * ribs, 0.].map(|w| w as f32);
            continue;
        }
        if lateral < 0.56
            || !(0.48..=0.91).contains(&y)
            || matches!(v.joints[0], HIPS | LUMBAR | HEAD)
        {
            continue;
        }
        let arm = if z > 0. { ARM } else { OFF_ARM };
        let shoulder = smooth((lateral - 0.62) / 0.56);
        let flex = smooth((0.655 - y) / 0.11);
        let wrist = smooth((0.5 - y) / 0.06);
        let w = shoulder
            + (1. - shoulder) * smooth((0.756 - y) / 0.078) * smooth((lateral - 0.65) / 0.14);
        if w == 1. {
            if flex == 1. {
                v.hinge(arm + 1, arm + 2, wrist);
            } else {
                v.hinge(arm, arm + 1, flex);
            }
        } else {
            v.joints = [CHEST, arm, arm + 1, arm + 2];
            v.weights = [1. - w, w * (1. - flex), w * (flex - wrist), w * wrist].map(|n| n as f32);
        }
    }
    skin
}

fn leg(mut p: Part, thigh: u8) -> Part {
    for v in &mut p.vertices {
        let [x, y, _] = wide(v.pos);
        if (0.17..=0.375).contains(&y) {
            v.hinge(thigh, thigh + 1, smooth((0.332 + 0.13 * x - y) / 0.104));
        }
    }
    p
}

// Each web is pinned to the spar. Concentrate two rows beside each digit
// and leave a broad tension plane between them, with a scalloped free edge.
fn membrane(ridge: &[[f64; 4]; 9], arm: u8, skin: u32) -> Part {
    let mut p = Part::default();
    let joint = |i: usize| {
        arm + if i < 2 {
            0
        } else if i < 5 {
            1
        } else {
            2
        }
    };
    let point = |i: usize, u: f64| {
        let [x, y, z, w] = ridge[i];
        let bend = (u * 2.).min((1. - u) * 2.);
        let bow = if i % 2 == 1 { 0.15 } else { 0.083 } * bend;
        let fan = (z - ridge[5][2]) * 1_f64.min(i as f64 / 2.).min(w * 10.);
        [
            x - w * (0.91 * u + bow),
            y - w * 1.93 * u,
            z + fan * (0.36 * u - 0.064 * bend),
        ]
    };
    let scallop = [0.022, 0.036, 0.061, 0.045, 0.068, 0.054, 0.088, 0.073];
    for side in [-1., 1.] {
        for row in 0..=32 {
            let i = (row / 4).min(7);
            let t = [0., 0.14, 0.5, 0.86, 1.][row - i * 4];
            let arch = t * (1. - t) * 4.;
            for j in 0..5 {
                let u = j as f64 / 4.;
                let k = p.vertices.len() as u32;
                let a = point(i, u);
                let [x, y, z] = add(a, scale(sub(point(i + 1, u), a), t));
                let billow = arch * u * (1. - u);
                let crease = 4. * arch * (1. - arch) * (u * PI).sin();
                let light = (0.55 + 0.27 * u + 0.25 * arch + 0.48 * billow - 0.085 * crease) / 255.;
                p.vertices.push(Sample {
                    pos: f32s([
                        x + if i < 3 { 0.047 } else { 0.077 } * billow
                            - ridge[i][3] * 0.038 * crease
                            + side * 0.001,
                        y + arch * u * u * scallop[i],
                        z,
                    ]),
                    joints: [joint(i), joint(i + 1), 0, 0],
                    weights: [(1. - t) as f32, t as f32, 0., 0.],
                    color: [16, 8, 0].map(|s| (((skin >> s) & 255u32) as f64 * light) as f32),
                    surface: [
                        (0.45 + 0.37 * arch + 0.18 * u - 0.075 * crease) as f32,
                        0.12,
                        MEMBRANE as f32,
                    ],
                    ..Default::default()
                });
                if row > 0 && j > 0 {
                    let (a, b, c) = (k - 6, k - 5, k - 1);
                    p.triangles.extend(if side * ridge[i][2] < 0. {
                        [a, b, c, c, b, k]
                    } else {
                        [a, c, b, b, c, k]
                    });
                }
            }
        }
    }
    p.compute_normals();
    p
}

// Keep the numeric controls for each stroke and section together.
#[rustfmt::skip]
fn imp_skin() -> Part {
    sculpt([-0.176, 0.375, -0.224], [0.21, 1.04, 0.224], [20, 34, 24]);
    Brush::new(HIPS, 0xef354a, SKIN, 0.).oval([3., 542., 0.], [58., 55., 83.], [0., 0., 0.]);
    Brush::new(HIPS, 0xef354a, SKIN, 18.).to(CHEST).stroke([0., 540., 0.], [-47., 733., 0.], 38., 56.);
    Brush::new(CHEST, 0xef354a, SKIN, 38.).oval([-28., 746., 0.], [91., 127., 93.], [0., 0., -0.31]);
    Brush::new(CHEST, 0xef354a, SKIN, 32.).to(NECK).stroke([-43., 798., 0.], [34., 882., 0.], 71., 46.);
    Brush::new(HEAD, 0xef354a, SKIN, 33.).oval([45., 916., 0.], [77., 92., 78.], [0., 0., 0.]);
    Brush::new(HEAD, 0xef354a, SKIN, 18.).stroke([81., 892., 0.], [127., 850., 0.], 56., 29.);
    Brush::cut(6.).oval([143., 882., 0.], [42., 12., 71.], [0., 0., -0.26]);
    Brush::new(CHEST, 0xef354a, SKIN, 32.).stroke([-24., 782., -54.], [0., 775., -148.], 59., 41.);
    Brush::new(CHEST, 0xef354a, SKIN, 14.).oval([43., 744., -43.], [39., 41., 47.], [0., 0., 0.]);
    Brush::new(OFF_ARM, 0xef354a, SKIN, 23.).oval([2., 766., -148.], [65., 79., 59.], [0., 0., 0.]);
    Brush::new(OFF_ARM, 0xef354a, SKIN, 20.).stroke([0., 738., -148.], [-16., 612., -148.], 46., 33.);
    Brush::new(OFF_ARM, 0xff5751, SKIN, 13.).oval([22., 687., -148.], [32., 57., 39.], [0., 0., -0.25]);
    Brush::new(OFF_ARM, 0xef354a, SKIN, 15.).to(OFF_ELBOW).stroke([-27., 622., -148.], [-19., 581., -148.], 26., 33.);
    Brush::new(OFF_ELBOW, 0xef354a, SKIN, 16.).stroke([0., 564., -148.], [0., 458., -148.], 52., 26.);
    Brush::new(OFF_ELBOW, 0xff604f, SKIN, 9.).stroke([24., 593., -163.], [20., 498., -160.], 27., 13.);
    Brush::new(OFF_ELBOW, 0xef354a, SKIN, 12.).to(OFF_HAND).stroke([0., 467., -148.], [0., 428., -148.], 18., 26.);
    Brush::cut(6.).oval([114., 924., -46.], [40., 23., 33.], [0., 0., -0.49]);
    Brush::new(HEAD, 0xffe2ae, HORN, 14.).stroke([19., 966., -49.], [-21., 991., -77.], 37., 26.);
    Brush::cut(10.).stroke([0., 719., -96.], [0., 627., -86.], 16., 20.);
    Brush::cut(6.).oval([44., 733., -192.], [9., 36., 13.], [0., 0., -0.64]);
    Brush::cut(6.).oval([88., 699., -44.], [16., 7., 34.], [0., 0., 0.26]);
    Brush::new(CHEST, 0xef354a, SKIN, 32.).stroke([-24., 782., 54.], [0., 775., 148.], 59., 41.);
    Brush::new(CHEST, 0xef354a, SKIN, 14.).oval([43., 744., 43.], [39., 41., 47.], [0., 0., 0.]);
    Brush::new(ARM, 0xef354a, SKIN, 23.).oval([2., 766., 148.], [65., 79., 59.], [0., 0., 0.]);
    Brush::new(ARM, 0xef354a, SKIN, 20.).stroke([0., 738., 148.], [-16., 612., 148.], 46., 33.);
    Brush::new(ARM, 0xff5751, SKIN, 13.).oval([22., 687., 148.], [32., 57., 39.], [0., 0., -0.25]);
    Brush::new(ARM, 0xef354a, SKIN, 15.).to(ELBOW).stroke([-27., 622., 148.], [-19., 581., 148.], 26., 33.);
    Brush::new(ELBOW, 0xef354a, SKIN, 16.).stroke([0., 564., 148.], [0., 458., 148.], 52., 26.);
    Brush::new(ELBOW, 0xff604f, SKIN, 9.).stroke([24., 593., 163.], [20., 498., 160.], 27., 13.);
    Brush::new(ELBOW, 0xef354a, SKIN, 12.).to(HAND).stroke([0., 467., 148.], [0., 428., 148.], 18., 26.);
    Brush::cut(6.).oval([114., 924., 46.], [40., 23., 33.], [0., 0., -0.49]);
    Brush::new(HEAD, 0xffe2ae, HORN, 14.).stroke([19., 966., 49.], [-21., 991., 77.], 37., 26.);
    Brush::cut(10.).stroke([0., 719., 96.], [0., 627., 86.], 16., 20.);
    Brush::cut(6.).oval([44., 733., 192.], [9., 36., 13.], [0., 0., -0.64]);
    Brush::cut(6.).oval([88., 699., 44.], [16., 7., 34.], [0., 0., 0.26]);
    Brush::paint(0x211939, SKIN, 5.).oval([137., 879., 0.], [43., 18., 63.], [0., 0., 0.]);
    demon_skin(extract(), 0.148)
}

#[rustfmt::skip]
fn imp_far_leg() -> Part {
    sculpt([-0.112, -0.036, -0.148], [0.13, 0.64, 0.036], [11, 25, 9]);
    Brush::new(OFF_THIGH, 0x242147, CLOTH, 0.).stroke([0., 494., -56.], [16., 326., -56.], 60., 43.);
    Brush::new(OFF_THIGH, 0x242147, CLOTH, 27.).oval([32., 407., -68.], [51., 112., 49.], [0., 0., -0.1]);
    Brush::new(OFF_THIGH, 0x242147, CLOTH, 24.).to(OFF_KNEE).stroke([12., 323., -56.], [2., 241., -56.], 44., 35.);
    Brush::new(OFF_KNEE, 0x514465, CLOTH, 12.).to(OFF_THIGH).oval([43., 282., -56.], [29., 47., 39.], [0., 0., 0.]);
    Brush::new(OFF_KNEE, 0x373459, CLOTH, 19.).stroke([6., 238., -56.], [-6., 63., -56.], 40., 26.);
    Brush::new(OFF_KNEE, 0x373459, CLOTH, 20.).oval([-19., 199., -62.], [41., 76., 41.], [0., 0., 0.16]);
    Brush::new(OFF_KNEE, 0x373459, CLOTH, 14.).to(OFF_FOOT).stroke([-5., 91., -56.], [0., 49., -56.], 27., 29.);
    leg(extract(), OFF_THIGH)
}

#[rustfmt::skip]
fn imp_near_leg() -> Part {
    sculpt([-0.112, -0.036, -0.036], [0.13, 0.64, 0.148], [11, 25, 9]);
    Brush::new(THIGH, 0x242147, CLOTH, 0.).stroke([0., 494., 56.], [16., 326., 56.], 60., 43.);
    Brush::new(THIGH, 0x242147, CLOTH, 27.).oval([32., 407., 68.], [51., 112., 49.], [0., 0., -0.1]);
    Brush::new(THIGH, 0x242147, CLOTH, 24.).to(KNEE).stroke([12., 323., 56.], [2., 241., 56.], 44., 35.);
    Brush::new(KNEE, 0x514465, CLOTH, 12.).to(THIGH).oval([43., 282., 56.], [29., 47., 39.], [0., 0., 0.]);
    Brush::new(KNEE, 0x373459, CLOTH, 19.).stroke([6., 238., 56.], [-6., 63., 56.], 40., 26.);
    Brush::new(KNEE, 0x373459, CLOTH, 20.).oval([-19., 199., 62.], [41., 76., 41.], [0., 0., 0.16]);
    Brush::new(KNEE, 0x373459, CLOTH, 14.).to(FOOT).stroke([-5., 91., 56.], [0., 49., 56.], 27., 29.);
    leg(extract(), THIGH)
}

#[rustfmt::skip]
fn imp(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[6].at = [0., 0.08499997854232788, 0.148];
    r.bones[10].at = [0.191, 0.249, 0.];
    r.bones[11].at = [0., 0.08499997854232788, -0.148];
    r.bones[14].at = [0., 0., 0.056];
    r.bones[17].at = [0., 0., -0.056];
    r.joint("train1", 4, [-0.098, 0.03300000000000003, 0.]);
    r.bones[22].flex = Some([1., 0.93, 1.]);
    r.joint("train2", 22, [-0.092, -0.02400000000000002, 0.028]);
    r.bones[23].flex = Some([2., 0.93, 1.]);
    r.joint("train3", 23, [-0.10200000000000001, -0.012000000000000122, -0.009000000000000001]);
    r.bones[24].flex = Some([3., 0.93, 1.]);
    append(m, imp_skin());
    append(m, imp_far_leg());
    append(m, imp_near_leg());
    m.rig.palette.extend([4, 22, 23, 24]);
    rig::begin_mesh();

    // Body
    profile(
        Loft,
        Profile { steps: 1, joints: &[[0.4, 1., 3.]], ..form(CHEST, 0x182045, CLOTH) },
        &[
            [-24., 775., 0., 97., 102., 0.],
            [-18., 803., 0., 124., 111., 0.],
            [-4., 833., 0., 105., 93., 0.],
            [18., 851., 0., 67., 61., 0.],
        ],
    );
    band(CHEST, 0xa1e6ec, CLOTH, [-18., 801., 0.], [-9., 816., 0.], 126., 113.);

    // War Cloth
    profile(
        Loft,
        Profile { sides: 12, steps: 1, crease: 48., ..form(HIPS, 0x171736, CLOTH) },
        &[
            [8., 484., 0., 87., 79., 0.],
            [9., 508., 0., 103., 91., 0.],
            [12., 528., 0., 97., 93., 0.],
            [13., 547., 0., 104., 98., 0.],
            [12., 571., 0., 96., 96., 0.],
            [9., 588., 0., 93., 94., 0.],
        ],
    );
    profile(
        Ribbon,
        Profile {
            sides: 9,
            steps: 1,
            gloss: 0.24,
            crease: 37.,
            axis: [-1., 0., 0.],
            joints: &[[0.1, 0.91, 8.]],
            thickness: 0.004,
            pleats: 2.,
            amplitude: 0.01,
            ..form(HIPS, 0x3a3158, CLOTH)
        },
        &[
            [9., 540., -77., 65., 17., 0.],
            [1., 487., -101., 79., 15., 0.31],
            [-11., 440., -107., 86., 22., 0.56],
            [-25., 395., -111., 78., 18., 1.25],
            [-46., 357., -109., 61., 11., 1.67],
        ],
    );
    profile(
        Ribbon,
        Profile {
            sides: 9,
            steps: 1,
            gloss: 0.24,
            crease: 37.,
            axis: [1., 0., 0.],
            joints: &[[0.1, 0.91, 5.]],
            thickness: 0.004,
            pleats: 2.,
            amplitude: 0.01,
            ..form(HIPS, 0x3a3158, CLOTH)
        },
        &[
            [9., 540., 77., 65., 17., 0.],
            [1., 487., 101., 79., 15., 0.31],
            [-11., 440., 107., 86., 22., 0.56],
            [-25., 395., 111., 78., 18., 1.25],
            [-46., 357., 109., 61., 11., 1.67],
        ],
    );
    profile(
        Ribbon,
        Profile {
            steps: 1,
            gloss: 0.24,
            crease: 37.,
            axis: [0., 0., -1.],
            thickness: 0.004,
            pleats: 3.,
            amplitude: 0.008,
            ..form(HIPS, 0xb12944, CLOTH)
        },
        &[
            [101., 537., 0., 42., 9., 0.],
            [110., 469., 0., 56., 12., 0.36],
            [112., 391., 9., 62., 18., 0.73],
            [123., 358., 13., 53., 12., 1.29],
            [114., 339., 18., 41., 8., 1.63],
        ],
    );

    // Body
    band(HIPS, 0xedaa4b, BRASS, [12., 550., 0.], [12., 559., 0.], 106., 101.);

    // Tabi
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(OFF_KNEE, 0x887180, CLOTH) },
        &[[-8., 79., -56., 33., 34.98, 0.], [-4., 105., -56., 36.3, 38.94, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(OFF_KNEE, 0x887180, CLOTH) },
        &[[-6.4, 114., -56., 40., 42.4, 0.], [-10.4, 140., -56., 44., 47.2, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(OFF_KNEE, 0xc38c5d, CLOTH) },
        &[[-12.8, 149., -56., 47., 49.82, 0.], [-8.8, 175., -56., 51.7, 55.46, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 54., ..form(OFF_FOOT, 0x30243a, LEATHER) },
        &[
            [-46., 27., -56., 18., 15., 0.],
            [-31., 35., -56., 37., 33., 0.],
            [0., 43., -56., 41., 41., 0.],
            [34., 34., -56., 38., 29., 0.],
            [67., 25., -56., 45., 24., 0.],
            [82., 23., -56., 39., 19., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 56., ..form(OFF_FOOT, 0x45364a, CLOTH) },
        &[
            [54., 25., -34.4, 13.76, 19., 0.],
            [83., 25., -29., 16., 24., 0.],
            [115., 23., -27.11, 13.6, 19., 0.],
            [123., 25., -29., 7.84, 11., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 56., ..form(OFF_FOOT, 0x45364a, CLOTH) },
        &[
            [54., 25., -68., 24.94, 19., 0.],
            [83., 25., -71., 29., 24., 0.],
            [108., 23., -72.05, 24.65, 19., 0.],
            [116., 25., -71., 14.21, 11., 0.],
        ],
    );

    // Body
    band(OFF_ELBOW, 0x211939, LEATHER, [0., 471., -148.], [5., 515., -148.], 35., 39.55);
    band(OFF_ELBOW, 0xedaa4b, BRASS, [0., 469., -148.], [0., 486., -148.], 33.75, 38.75);

    // Demon Fist
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 58., ..form(OFF_HAND, 0xe7444c, SKIN) },
        &[
            [-38.08, 454.56, -153.6, 16.8, 20.16, 0.],
            [-20.16, 457.92, -158.08, 26.88, 24.64, 0.],
            [13.44, 457.92, -158.08, 29.12, 25.76, 0.],
            [36.96, 455.68, -155.84, 21.28, 21.28, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(OFF_HAND, 0xe7444c, SKIN) },
        &[
            [32.48, 460.16, -171.52, 13.104, 14.67648, 0.],
            [32.48, 441.12, -168.16, 13.104, 14.93856, 0.],
            [31.36, 427.7696, -159.3568, 12.71088, 12.71088, 0.],
            [29.12, 424.32, -144.64, 11.7936, 11.7936, 0.],
            [28., 429.92, -135.4784, 9.56592, 9.56592, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(OFF_HAND, 0xe7444c, SKIN) },
        &[
            [11.2, 460.16, -171.52, 12.32, 13.7984, 0.],
            [11.2, 441.12, -169.28, 12.32, 14.0448, 0.],
            [10.08, 426.8288, -160.2304, 11.9504, 11.9504, 0.],
            [7.84, 423.2, -144.64, 11.088, 11.088, 0.],
            [6.72, 429.92, -134.5152, 8.9936, 8.9936, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(OFF_HAND, 0xe7444c, SKIN) },
        &[
            [-10.08, 460.16, -171.52, 11.536, 12.92032, 0.],
            [-10.08, 441.12, -168.16, 11.536, 13.15104, 0.],
            [-11.2, 427.7696, -159.3568, 11.18992, 11.18992, 0.],
            [-13.44, 424.32, -144.64, 10.3824, 10.3824, 0.],
            [-14.56, 429.92, -135.4784, 8.42128, 8.42128, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(OFF_HAND, 0xc73348, SKIN) },
        &[
            [-31.36, 460.16, -171.52, 10.752, 12.04224, 0.],
            [-31.36, 441.12, -167.04, 10.752, 12.25728, 0.],
            [-32.48, 428.7104, -158.4832, 10.42944, 10.42944, 0.],
            [-34.72, 425.44, -144.64, 9.6768, 9.6768, 0.],
            [-35.84, 429.92, -136.4416, 7.84896, 7.84896, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, crease: 58., ..form(OFF_HAND, 0xff6260, SKIN) },
        &[
            [2.24, 466.88, -137.92, 20.16, 20.16, 0.],
            [29.12, 457.92, -123.36, 17.92, 17.92, 0.],
            [40.32, 435.52, -123.36, 15.68, 15.68, 0.],
            [30.24, 417.6, -133.44, 14.56, 14.56, 0.],
            [13.44, 409.76, -158.08, 10.08, 10.08, 0.],
        ],
    );

    // Body
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[
            [59., 728., -26., 4., 4., 0.],
            [36., 745., -95., 8., 6., 0.],
            [-31., 771., -99., 12., 11., 0.],
            [-124., 808., -93., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[
            [59., 689., -26., 4., 4., 0.],
            [36., 706., -87., 8., 6., 0.],
            [-31., 732., -91., 12., 11., 0.],
            [-124., 769., -93., 1., 1., 0.],
        ],
    );
    spike(OFF_ARM, 0xffe2ae, BONE, [0., 765., -179.08], [-39., 824., -193.88], [-161., 874., -205.72], 32., 6);

    // Tabi
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(KNEE, 0x887180, CLOTH) },
        &[[-8., 79., 56., 33., 34.98, 0.], [-4., 105., 56., 36.3, 38.94, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(KNEE, 0x887180, CLOTH) },
        &[[-6.4, 114., 56., 40., 42.4, 0.], [-10.4, 140., 56., 44., 47.2, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(KNEE, 0xc38c5d, CLOTH) },
        &[[-12.8, 149., 56., 47., 49.82, 0.], [-8.8, 175., 56., 51.7, 55.46, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 54., ..form(FOOT, 0x30243a, LEATHER) },
        &[
            [-46., 27., 56., 18., 15., 0.],
            [-31., 35., 56., 37., 33., 0.],
            [0., 43., 56., 41., 41., 0.],
            [34., 34., 56., 38., 29., 0.],
            [67., 25., 56., 45., 24., 0.],
            [82., 23., 56., 39., 19., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 56., ..form(FOOT, 0x45364a, CLOTH) },
        &[
            [54., 25., 34.4, 13.76, 19., 0.],
            [83., 25., 29., 16., 24., 0.],
            [115., 23., 27.11, 13.6, 19., 0.],
            [123., 25., 29., 7.84, 11., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 56., ..form(FOOT, 0x45364a, CLOTH) },
        &[
            [54., 25., 68., 24.94, 19., 0.],
            [83., 25., 71., 29., 24., 0.],
            [108., 23., 72.05, 24.65, 19., 0.],
            [116., 25., 71., 14.21, 11., 0.],
        ],
    );

    // Body
    band(ELBOW, 0x211939, LEATHER, [0., 471., 148.], [5., 515., 148.], 35., 39.55);
    band(ELBOW, 0xedaa4b, BRASS, [0., 469., 148.], [0., 486., 148.], 33.75, 38.75);
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[[59., 728., 26., 4., 4., 0.], [36., 745., 95., 8., 6., 0.], [-31., 771., 99., 12., 11., 0.], [-124., 808., 93., 1., 1., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[[59., 689., 26., 4., 4., 0.], [36., 706., 87., 8., 6., 0.], [-31., 732., 91., 12., 11., 0.], [-124., 769., 93., 1., 1., 0.]],
    );
    spike(ARM, 0xffe2ae, BONE, [0., 765., 179.08], [-39., 824., 193.88], [-161., 874., 205.72], 32., 6);

    // Demon Face
    spike(HEAD, 0xffc632, EMISSIVE, [122., 914., -17.], [110., 927., -50.], [60., 945., -79.], 19., 6);
    spike(HEAD, 0xffe2ae, BONE, [119., 935., -9.], [92., 967., -45.], [10., 982., -86.], 17., 6);
    spike(HEAD, 0xffe2ae, BONE, [116., 896., -19.], [87., 901., -61.], [35., 920., -85.], 17., 6);
    spike(HEAD, 0x99223d, SKIN, [22., 913., -53.], [-26., 921., -95.], [-113., 976., -122.], 28., 6);
    profile(
        Loft,
        Profile { sides: 7, ..form(HEAD, 0xffe2ae, HORN) },
        &[
            [16., 967., -55., 33., 32., 0.],
            [-34., 1004., -80., 27., 26., 0.],
            [-125., 1038., -114., 21., 23., 0.],
            [-190., 1073., -144., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(HEAD, 0xffe2ae, BONE) },
        &[
            [113., 846., -41., 14., 15., 0.],
            [140., 873., -50., 13., 12., 0.],
            [149., 910., -54., 7., 9., 0.],
            [137., 902., -50., 1., 1., 0.],
        ],
    );
    spike(HEAD, 0xffc632, EMISSIVE, [122., 914., 17.], [110., 927., 50.], [60., 945., 79.], 19., 6);
    spike(HEAD, 0xffe2ae, BONE, [119., 935., 9.], [92., 967., 45.], [10., 982., 86.], 17., 6);
    spike(HEAD, 0xffe2ae, BONE, [116., 896., 19.], [87., 901., 61.], [35., 920., 85.], 17., 6);
    spike(HEAD, 0x99223d, SKIN, [22., 913., 53.], [-26., 921., 95.], [-113., 976., 122.], 28., 6);
    profile(
        Loft,
        Profile { sides: 7, ..form(HEAD, 0xffe2ae, HORN) },
        &[
            [16., 967., 55., 33., 32., 0.],
            [-34., 1004., 80., 27., 26., 0.],
            [-125., 1038., 114., 21., 23., 0.],
            [-190., 1138., 144., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(HEAD, 0xffe2ae, BONE) },
        &[
            [113., 846., 41., 14., 15., 0.],
            [140., 873., 50., 13., 12., 0.],
            [149., 910., 54., 7., 9., 0.],
            [137., 902., 50., 1., 1., 0.],
        ],
    );
    spike(HEAD, 0xffe2ae, BONE, [105., 951., 0.], [128., 913., 0.], [149., 890., 0.], 25., 6);

    // Demon Fist
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 58., ..form(HAND, 0xe7444c, SKIN) },
        &[
            [-38.08, 454.56, 153.6, 16.8, 20.16, 0.],
            [-20.16, 457.92, 158.08, 26.88, 24.64, 0.],
            [13.44, 457.92, 158.08, 29.12, 25.76, 0.],
            [36.96, 455.68, 155.84, 21.28, 21.28, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(HAND, 0xe7444c, SKIN) },
        &[
            [32.48, 460.16, 171.52, 13.104, 14.67648, 0.],
            [32.48, 441.12, 177.56, 13.104, 14.93856, 0.],
            [31.36, 419.8736, 166.6888, 12.71088, 12.71088, 0.],
            [29.12, 414.92, 144.64, 11.7936, 11.7936, 0.],
            [28., 429.92, 127.3944, 9.56592, 9.56592, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(HAND, 0xe7444c, SKIN) },
        &[
            [11.2, 460.16, 171.52, 12.32, 13.7984, 0.],
            [11.2, 441.12, 178.68, 12.32, 14.0448, 0.],
            [10.08, 418.9328, 167.5624, 11.9504, 11.9504, 0.],
            [7.84, 413.8, 144.64, 11.088, 11.088, 0.],
            [6.72, 429.92, 126.4312, 8.9936, 8.9936, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(HAND, 0xe7444c, SKIN) },
        &[
            [-10.08, 460.16, 171.52, 11.536, 12.92032, 0.],
            [-10.08, 441.12, 177.56, 11.536, 13.15104, 0.],
            [-11.2, 419.8736, 166.6888, 11.18992, 11.18992, 0.],
            [-13.44, 414.92, 144.64, 10.3824, 10.3824, 0.],
            [-14.56, 429.92, 127.3944, 8.42128, 8.42128, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(HAND, 0xc73348, SKIN) },
        &[
            [-31.36, 460.16, 171.52, 10.752, 12.04224, 0.],
            [-31.36, 441.12, 176.44, 10.752, 12.25728, 0.],
            [-32.48, 420.8144, 165.8152, 10.42944, 10.42944, 0.],
            [-34.72, 416.04, 144.64, 9.6768, 9.6768, 0.],
            [-35.84, 429.92, 128.3576, 7.84896, 7.84896, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, crease: 58., ..form(HAND, 0xff6260, SKIN) },
        &[
            [2.24, 466.88, 137.92, 20.16, 20.16, 0.],
            [29.12, 457.92, 123.36, 17.92, 17.92, 0.],
            [40.32, 435.52, 123.36, 15.68, 15.68, 0.],
            [30.24, 408.2, 133.44, 14.56, 14.56, 0.],
            [13.44, 400.36, 158.08, 10.08, 10.08, 0.],
        ],
    );

    // Weapon
    band(WEAPON, 0x171323, LACQUER, [-120., 440., 148.], [105., 440., 148.], 15., 15.);
    band(WEAPON, 0xedaa4b, BRASS, [-125., 440., 148.], [-96., 440., 148.], 22., 22.);
    band(WEAPON, 0xedaa4b, BRASS, [55., 440., 148.], [68., 440., 148.], 46., 46.);
    band(WEAPON, 0x171323, LACQUER, [67., 440., 148.], [290., 440., 148.], 21., 21.);
    band(WEAPON, 0xedaa4b, BRASS, [248., 440., 148.], [299., 440., 148.], 25., 25.);
    profile(
        Blade,
        Profile { sides: 20, steps: 3, gloss: 0.94, crease: 12., axis: [0., -1., 0.], ..form(WEAPON, 0xd5f6ff, STEEL) },
        &[
            [270., 440., 148., 21., 15., 0.],
            [367., 454., 148., 54., 21., 0.],
            [423., 527., 148., 61., 18., 0.],
            [403., 619., 148., 47., 13., 0.],
            [317., 676., 148., 25., 8., 0.],
            [191., 689., 148., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, ..form(WEAPON, 0xaf1733, LACQUER) },
        &[
            [284., 440., 133., 5., 5., 0.],
            [378., 451., 133., 8., 13., 0.],
            [438., 531., 133., 6., 12., 0.],
            [412., 627., 138., 5., 7., 0.],
            [317., 689., 142., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, ..form(WEAPON, 0xaf1733, LACQUER) },
        &[
            [284., 440., 163., 5., 5., 0.],
            [378., 451., 163., 8., 13., 0.],
            [438., 531., 163., 6., 12., 0.],
            [412., 627., 158., 5., 7., 0.],
            [317., 689., 154., 1., 1., 0.],
        ],
    );

    // Train
    profile(
        Ribbon,
        Profile {
            sides: 6,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.09, 0.29, 20.], [0.3, 0.5, 21.], [0.51, 0.71, 22.]],
            pleats: 3.,
            amplitude: 0.006,
            ..form(19, 0xa1e6ec, CLOTH)
        },
        &[
            [-36., 807., 0., 47., 20., 0.],
            [-134., 840., 0., 52.92, 21., 0.],
            [-226., 816., 28., 62.64, 25., 0.],
            [-328., 804., 19., 55.08, 23., 0.],
            [-439., 832., -14., 43.2, 15., 0.],
            [-524., 910., -43., 24., 5., 0.],
        ],
    );
    append(m, finish());
}

#[rustfmt::skip]
fn wolf_skin() -> Part {
    sculpt([-0.53, -0.045, -0.27], [0.76, 0.9, 0.27], [43, 33, 19]);
    Brush::new(HIPS, 0x292946, FUR, 0.).oval([-315., 554., 0.], [146., 131., 137.], [0., 0., 0.]);
    Brush::new(HIPS, 0x292946, FUR, 49.).to(CHEST).stroke([-280., 602., 0.], [90., 646., 0.], 67., 105.);
    Brush::new(HIPS, 0x292946, FUR, 46.).to(CHEST).oval([-86., 577., 0.], [178., 85., 81.], [0., 0., -0.32]);
    Brush::new(CHEST, 0x504d75, FUR, 32.).oval([129., 546., 0.], [178., 226., 152.], [0., 0., -0.59]);
    Brush::new(CHEST, 0x504d75, FUR, 82.).stroke([233., 622., 0.], [432., 644., 0.], 163., 109.);
    Brush::new(HEAD, 0x57546c, FUR, 70.).oval([460., 642., 0.], [127., 111., 103.], [0., 0., 0.]);
    Brush::new(HEAD, 0xd7c7bb, FUR, 36.).stroke([529., 629., 0.], [661., 597., 0.], 74., 43.);
    Brush::paint(0xe3d6c7, FUR, 37.).oval([312., 431., 0.], [141., 116., 130.], [0., 0., 0.]);
    Brush::new(CHEST, 0x373555, FUR, 24.).stroke([-79., 594., -67.], [66., 431., -105.], 28., 42.);
    Brush::new(CHEST, 0x4a4363, FUR, 17.).oval([179., 586., -131.], [86., 195., 55.], [0., 0., 0.55]);
    Brush::new(CHEST, 0x797394, FUR, 14.).to(OFF_ARM).stroke([96., 703., -160.], [273., 497., -176.], 23., 37.);
    Brush::new(CHEST, 0x363151, FUR, 36.).to(OFF_ARM).stroke([268., 506., -112.], [236., 380., -112.], 79., 56.);
    Brush::new(OFF_ARM, 0x302b4b, FUR, 22.).stroke([195., 462., -147.], [175., 315., -128.], 53., 29.);
    Brush::new(OFF_ARM, 0x363151, FUR, 32.).stroke([236., 380., -112.], [212., 298., -112.], 56., 43.);
    Brush::new(OFF_ARM, 0x363151, FUR, 26.).to(OFF_ELBOW).stroke([212., 303., -112.], [251., 214., -112.], 45., 36.);
    Brush::new(OFF_ELBOW, 0x363151, FUR, 21.).stroke([251., 214., -112.], [255., 88., -112.], 36., 27.);
    Brush::new(OFF_THIGH, 0x322a47, FUR, 25.).stroke([-378., 594., -101.], [-333., 412., -128.], 79., 61.);
    Brush::new(OFF_THIGH, 0x342943, FUR, 60.).to(HIPS).oval([-297., 493., -110.], [119., 187., 92.], [0., 0., 0.48]);
    Brush::paint(0x2f263d, FUR, 30.).stroke([-356., 522., -195.], [-302., 389., -178.], 24., 12.);
    Brush::new(OFF_THIGH, 0x342943, FUR, 45.).stroke([-273., 444., -94.], [-226., 317., -94.], 81., 56.);
    Brush::new(OFF_THIGH, 0x342943, FUR, 30.).to(OFF_KNEE).stroke([-235., 310., -94.], [-328., 213., -94.], 62., 38.);
    Brush::new(OFF_KNEE, 0x342943, FUR, 18.).stroke([-328., 213., -94.], [-381., 178., -94.], 39., 41.);
    Brush::new(OFF_KNEE, 0x342943, FUR, 20.).stroke([-381., 178., -94.], [-298., 83., -94.], 31., 25.);
    Brush::paint(0x655f82, FUR, 42.).stroke([-363., 613., -159.], [-246., 397., -174.], 76., 17.);
    Brush::new(OFF_ELBOW, 0x292946, FUR, 17.).to(OFF_HAND).stroke([255., 94., -112.], [271., 46., -112.], 30., 35.);
    Brush::new(OFF_HAND, 0x51496d, FUR, 23.).oval([286., 41., -112.], [50., 38., 56.], [0., 0., 0.]);
    Brush::new(OFF_KNEE, 0x292946, FUR, 17.).to(OFF_FOOT).stroke([-292., 94., -94.], [-276., 46., -94.], 30., 35.);
    Brush::new(OFF_FOOT, 0x51496d, FUR, 23.).oval([-261., 41., -94.], [50., 38., 56.], [0., 0., 0.]);
    Brush::cut(18.).stroke([193., 319., -58.], [186., 397., -85.], 44., 19.);
    Brush::cut(8.).oval([524., 650., -98.], [61., 26., 37.], [0., 0., -0.31]);
    Brush::new(HEAD, 0xe7dacc, FUR, 40.).to(CHEST).stroke([490., 615., -78.], [397., 590., -119.], 35., 47.);
    Brush::new(CHEST, 0x635b89, FUR, 24.).stroke([-79., 594., 67.], [66., 431., 105.], 28., 42.);
    Brush::new(CHEST, 0x8084b3, FUR, 17.).oval([179., 586., 131.], [86., 195., 55.], [0., 0., 0.55]);
    Brush::new(CHEST, 0xd2dbed, FUR, 14.).to(ARM).stroke([96., 703., 160.], [273., 497., 176.], 23., 37.);
    Brush::new(CHEST, 0x9696b9, FUR, 36.).to(ARM).stroke([268., 506., 112.], [236., 380., 112.], 79., 56.);
    Brush::new(ARM, 0x625982, FUR, 22.).stroke([195., 462., 147.], [175., 315., 128.], 53., 29.);
    Brush::new(ARM, 0x9696b9, FUR, 32.).stroke([236., 380., 112.], [212., 298., 112.], 56., 43.);
    Brush::new(ARM, 0x9696b9, FUR, 26.).to(ELBOW).stroke([212., 303., 112.], [251., 214., 112.], 45., 36.);
    Brush::new(ELBOW, 0x9696b9, FUR, 21.).stroke([251., 214., 112.], [255., 88., 112.], 36., 27.);
    Brush::new(THIGH, 0x554e7a, FUR, 25.).stroke([-378., 594., 101.], [-333., 412., 128.], 79., 61.);
    Brush::new(THIGH, 0x767398, FUR, 60.).to(HIPS).oval([-297., 493., 110.], [119., 187., 92.], [0., 0., 0.48]);
    Brush::paint(0x443e65, FUR, 30.).stroke([-356., 522., 195.], [-302., 389., 178.], 24., 12.);
    Brush::new(THIGH, 0x767398, FUR, 45.).stroke([-273., 444., 94.], [-226., 317., 94.], 81., 56.);
    Brush::new(THIGH, 0x767398, FUR, 30.).to(KNEE).stroke([-235., 310., 94.], [-328., 213., 94.], 62., 38.);
    Brush::new(KNEE, 0x767398, FUR, 18.).stroke([-328., 213., 94.], [-381., 178., 94.], 39., 41.);
    Brush::new(KNEE, 0x767398, FUR, 20.).stroke([-381., 178., 94.], [-298., 83., 94.], 31., 25.);
    Brush::paint(0xa7a6c6, FUR, 42.).stroke([-363., 613., 159.], [-246., 397., 174.], 76., 17.);
    Brush::new(ELBOW, 0x292946, FUR, 17.).to(HAND).stroke([255., 94., 112.], [271., 46., 112.], 30., 35.);
    Brush::new(HAND, 0xb6b8d5, FUR, 23.).oval([286., 41., 112.], [50., 38., 56.], [0., 0., 0.]);
    Brush::new(KNEE, 0x292946, FUR, 17.).to(FOOT).stroke([-292., 94., 94.], [-276., 46., 94.], 30., 35.);
    Brush::new(FOOT, 0xb6b8d5, FUR, 23.).oval([-261., 41., 94.], [50., 38., 56.], [0., 0., 0.]);
    Brush::cut(18.).stroke([193., 319., 58.], [186., 397., 85.], 44., 19.);
    Brush::cut(8.).oval([524., 650., 98.], [61., 26., 37.], [0., 0., -0.31]);
    Brush::new(HEAD, 0xe7dacc, FUR, 40.).to(CHEST).stroke([490., 615., 78.], [397., 590., 119.], 35., 47.);
    Brush::cut(24.).stroke([-292., 314., 0.], [-304., 409., 0.], 76., 37.);
    extract()
}

#[rustfmt::skip]
fn wolf(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[1].at = [0., 0., 0.];
    r.bones[2].at = [0.472, 0.14400000000000002, 0.];
    r.bones[4].at = [0.31, 0.186, 0.];
    r.bones[5].at = [-0.35, 0.055, 0.];
    r.bones[6].at = [0.255, 0., 0.112];
    r.bones[7].at = [0., -0.22, 0.];
    r.bones[8].at = [0., -0.18, 0.];
    r.bones[10].at = [0.255, 0., -0.112];
    r.bones[11].at = [0., -0.22, 0.];
    r.bones[12].at = [0., -0.18, 0.];
    r.bones[13].at = [-0.292, 0., 0.094];
    r.bones[16].at = [-0.292, 0., -0.094];
    r.joint("train1", 5, [-0.15000000000000002, 0.031000000000000028, 0.]);
    r.bones[19].flex = Some([1., 0.93, 1.]);
    r.joint("train2", 19, [-0.14900000000000002, 0.08299999999999996, 0.024]);
    r.bones[20].flex = Some([2., 0.93, 1.]);
    r.joint("train3", 20, [-0.138, 0.006000000000000005, 0.015]);
    r.bones[21].flex = Some([3., 0.93, 1.]);
    r.joint("wisp0", 1, [0.303, 0.28600000000000003, 0.]);
    r.bones[22].ember = 1;
    r.joint("wisp1", 1, [0.256, 0.22599999999999998, 0.144]);
    r.bones[23].ember = 2;
    r.joint("wisp2", 1, [0.209, 0.243, -0.144]);
    r.bones[24].ember = 3;
    r.joint("mandible", 2, [0., -0.039, 0.]);
    r.tip = [0., 0., 0.];
    append(m, wolf_skin());
    m.rig.palette.extend([5, 19, 20, 21, 25, 22, 23, 24]);
    rig::begin_mesh();

    // Beast
    profile(
        Loft,
        Profile { sides: 5, steps: 1, joints: &[[0., 0.8, 9.]], ..form(OFF_THIGH, 0x514563, FUR) },
        &[[-301., 357., -115., 14., 17., 0.], [-343., 264., -120., 11., 12., 0.], [-383., 180., -116., 16., 14., 0.]],
    );
    spike(OFF_KNEE, 0x93859a, FUR, [-327., 227., -94.], [-373., 181., -94.], [-429., 186., -94.], 41., 6);
    band(OFF_KNEE, 0x59677e, STEEL, [-333., 123., -94.], [-358., 150., -94.], 32., 34.);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(OFF_FOOT, 0x58496c, FUR) },
        &[
            [-272., 41., -117., 17., 19., 0.],
            [-248., 37., -128., 23., 36., 0.],
            [-219., 27., -133., 19., 26., 0.],
            [-207., 20., -133., 14., 16., 0.],
        ],
    );
    spike(OFF_FOOT, 0xffe2ae, BONE, [-225., 36., -133.], [-195., 31., -136.], [-173., 4., -142.], 16., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(OFF_FOOT, 0x58496c, FUR) },
        &[
            [-272., 41., -94., 17., 19., 0.],
            [-220., 37., -94., 23., 36., 0.],
            [-191., 27., -94., 19., 26., 0.],
            [-179., 20., -94., 14., 16., 0.],
        ],
    );
    spike(OFF_FOOT, 0xffe2ae, BONE, [-197., 36., -94.], [-167., 31., -94.], [-145., 4., -94.], 16., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(OFF_FOOT, 0x58496c, FUR) },
        &[
            [-272., 41., -71., 17., 19., 0.],
            [-248., 37., -60., 23., 36., 0.],
            [-219., 27., -55., 19., 26., 0.],
            [-207., 20., -55., 14., 16., 0.],
        ],
    );
    spike(OFF_FOOT, 0xffe2ae, BONE, [-225., 36., -55.], [-195., 31., -52.], [-173., 4., -46.], 16., 5);
    band(OFF_ELBOW, 0xedaa4b, BRASS, [258., 123., -112.], [259., 150., -112.], 32., 34.);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(OFF_HAND, 0x58496c, FUR) },
        &[
            [275., 41., -135., 17., 19., 0.],
            [314., 37., -146., 23., 36., 0.],
            [343., 27., -151., 19., 26., 0.],
            [355., 20., -151., 14., 16., 0.],
        ],
    );
    spike(OFF_HAND, 0xffe2ae, BONE, [337., 36., -151.], [367., 31., -154.], [389., 4., -160.], 16., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(OFF_HAND, 0x58496c, FUR) },
        &[
            [275., 41., -112., 17., 19., 0.],
            [342., 37., -112., 23., 36., 0.],
            [371., 27., -112., 19., 26., 0.],
            [383., 20., -112., 14., 16., 0.],
        ],
    );
    spike(OFF_HAND, 0xffe2ae, BONE, [365., 36., -112.], [395., 31., -112.], [417., 4., -112.], 16., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(OFF_HAND, 0x58496c, FUR) },
        &[
            [275., 41., -89., 17., 19., 0.],
            [314., 37., -78., 23., 36., 0.],
            [343., 27., -73., 19., 26., 0.],
            [355., 20., -73., 14., 16., 0.],
        ],
    );
    spike(OFF_HAND, 0xffe2ae, BONE, [337., 36., -73.], [367., 31., -70.], [389., 4., -64.], 16., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(CHEST, 0x76708b, FUR) },
        &[
            [304., 652., -112., 29., 34., 0.],
            [206., 674., -154., 34., 48., 0.],
            [111., 694., -177., 18., 29., 0.],
            [16., 664., -145., 1., 1., 0.],
        ],
    );
    spike(CHEST, 0x534e69, FUR, [143., 601., -161.], [67., 565., -168.], [-24., 493., -140.], 33., 6);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(OFF_THIGH, 0x686082, FUR) },
        &[
            [-251., 607., -134., 33., 43., 0.],
            [-356., 576., -172., 49., 43., 0.],
            [-417., 513., -160., 31., 29., 0.],
            [-477., 452., -148., 1., 1., 0.],
        ],
    );
    spike(CHEST, 0xd8caba, FUR, [324., 564., -55.], [352., 502., -74.], [319., 398., -77.], 46., 6);
    spike(CHEST, 0x625971, FUR, [426., 701., -58.], [321., 769., -88.], [231., 780., -115.], 59., 6);
    spike(CHEST, 0x838194, FUR, [364., 726., -58.], [259., 794., -88.], [81., 871., -115.], 54., 6);
    spike(CHEST, 0x625971, FUR, [302., 741., -58.], [197., 809., -88.], [107., 839., -115.], 49., 6);
    spike(CHEST, 0x838194, FUR, [240., 707., -58.], [135., 775., -88.], [45., 776., -115.], 44., 6);
    spike(CHEST, 0x625971, FUR, [178., 684., -58.], [73., 752., -88.], [-17., 707., -115.], 39., 6);
    spike(CHEST, 0xff5324, EMISSIVE, [418., 602., -90.], [328., 552., -140.], [168., 580., -160.], 21., 6);
    profile(
        Loft,
        Profile { sides: 5, steps: 1, joints: &[[0., 0.8, 6.]], ..form(THIGH, 0x928aa8, FUR) },
        &[[-301., 357., 115., 14., 17., 0.], [-343., 264., 120., 11., 12., 0.], [-383., 180., 116., 16., 14., 0.]],
    );
    spike(KNEE, 0x93859a, FUR, [-327., 227., 94.], [-373., 181., 94.], [-429., 186., 94.], 41., 6);
    band(KNEE, 0x59677e, STEEL, [-333., 123., 94.], [-358., 150., 94.], 32., 34.);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(FOOT, 0xa29ab2, FUR) },
        &[
            [-272., 41., 71., 17., 19., 0.],
            [-248., 37., 60., 23., 36., 0.],
            [-219., 27., 55., 19., 26., 0.],
            [-207., 20., 55., 14., 16., 0.],
        ],
    );
    spike(FOOT, 0xffe2ae, BONE, [-225., 36., 55.], [-195., 31., 52.], [-173., 4., 46.], 16., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(FOOT, 0xa29ab2, FUR) },
        &[
            [-272., 41., 94., 17., 19., 0.],
            [-220., 37., 94., 23., 36., 0.],
            [-191., 27., 94., 19., 26., 0.],
            [-179., 20., 94., 14., 16., 0.],
        ],
    );
    spike(FOOT, 0xffe2ae, BONE, [-197., 36., 94.], [-167., 31., 94.], [-145., 4., 94.], 16., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(FOOT, 0xa29ab2, FUR) },
        &[
            [-272., 41., 117., 17., 19., 0.],
            [-248., 37., 128., 23., 36., 0.],
            [-219., 27., 133., 19., 26., 0.],
            [-207., 20., 133., 14., 16., 0.],
        ],
    );
    spike(FOOT, 0xffe2ae, BONE, [-225., 36., 133.], [-195., 31., 136.], [-173., 4., 142.], 16., 5);
    band(ELBOW, 0xedaa4b, BRASS, [258., 123., 112.], [259., 150., 112.], 32., 34.);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(HAND, 0xa29ab2, FUR) },
        &[
            [275., 41., 89., 17., 19., 0.],
            [314., 37., 78., 23., 36., 0.],
            [343., 27., 73., 19., 26., 0.],
            [355., 20., 73., 14., 16., 0.],
        ],
    );
    spike(HAND, 0xffe2ae, BONE, [337., 36., 73.], [367., 31., 70.], [389., 4., 64.], 16., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(HAND, 0xa29ab2, FUR) },
        &[
            [275., 41., 112., 17., 19., 0.],
            [342., 37., 112., 23., 36., 0.],
            [371., 27., 112., 19., 26., 0.],
            [383., 20., 112., 14., 16., 0.],
        ],
    );
    spike(HAND, 0xffe2ae, BONE, [365., 36., 112.], [395., 31., 112.], [417., 4., 112.], 16., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 37., bevel: 0.42, ..form(HAND, 0xa29ab2, FUR) },
        &[
            [275., 41., 135., 17., 19., 0.],
            [314., 37., 146., 23., 36., 0.],
            [343., 27., 151., 19., 26., 0.],
            [355., 20., 151., 14., 16., 0.],
        ],
    );
    spike(HAND, 0xffe2ae, BONE, [337., 36., 151.], [367., 31., 154.], [389., 4., 160.], 16., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(CHEST, 0x76708b, FUR) },
        &[
            [304., 652., 112., 29., 34., 0.],
            [206., 674., 154., 34., 48., 0.],
            [111., 694., 177., 18., 29., 0.],
            [16., 664., 145., 1., 1., 0.],
        ],
    );
    spike(CHEST, 0x534e69, FUR, [143., 601., 161.], [67., 565., 168.], [-24., 493., 140.], 33., 6);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(THIGH, 0x88829f, FUR) },
        &[
            [-251., 607., 134., 33., 43., 0.],
            [-356., 576., 172., 49., 43., 0.],
            [-417., 513., 160., 31., 29., 0.],
            [-477., 452., 148., 1., 1., 0.],
        ],
    );
    spike(CHEST, 0xd8caba, FUR, [324., 564., 55.], [352., 502., 74.], [319., 398., 77.], 46., 6);
    spike(CHEST, 0x625971, FUR, [426., 701., 58.], [321., 769., 88.], [231., 780., 115.], 59., 6);
    spike(CHEST, 0x838194, FUR, [364., 726., 58.], [259., 794., 88.], [81., 871., 115.], 54., 6);
    spike(CHEST, 0x625971, FUR, [302., 741., 58.], [197., 809., 88.], [107., 839., 115.], 49., 6);
    spike(CHEST, 0x838194, FUR, [240., 707., 58.], [135., 775., 88.], [45., 776., 115.], 44., 6);
    spike(CHEST, 0x625971, FUR, [178., 684., 58.], [73., 752., 88.], [-17., 707., 115.], 39., 6);
    spike(CHEST, 0xff5324, EMISSIVE, [418., 602., 90.], [328., 552., 140.], [168., 580., 160.], 21., 6);
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.29, ..form(HEAD, 0x261c31, LEATHER) },
        &[
            [663., 596., 0., 33., 29., 0.],
            [689., 602., 0., 50., 37., 0.],
            [712., 606., 0., 45., 32., 0.],
            [728., 600., 0., 22., 17., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, ..form(23, 0x401127, SKIN) },
        &[[472., 575., 0., 66., 53., 0.], [543., 535., 0., 64., 39., 0.], [675.84, 500., 0., 33., 17., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, bevel: 0.28, ..form(23, 0xd9c7bb, FUR) },
        &[
            [451., 575., 0., 49., 19., 0.],
            [536., 501., 0., 63., 31., 0.],
            [628., 478., 0., 44., 21., 0.],
            [677., 493., 0., 28., 13., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(23, 0xed4851, SKIN) },
        &[[485., 564., 0., 19., 15., 0.], [558., 551., 0., 43., 18., 0.], [639., 518., 0., 24., 8., 0.]],
    );
    spike(HEAD, 0xb4adb1, FUR, [526., 665., -63.64], [448., 691., -93.24], [354., 727., -128.02], 27., 6);
    spike(HEAD, 0xd1c7bf, FUR, [510., 600., -70.3], [441., 576., -95.46], [317., 522., -116.18], 43., 6);
    profile(
        Loft,
        Profile { sides: 5, steps: 1, ..form(HEAD, 0x491c33, SKIN) },
        &[
            [512., 567., -59., 12., 11., 0.],
            [574., 565., -57., 11., 9., 0.],
            [645., 586., -47., 9., 12., 0.],
            [686., 567., -32., 6., 5., 0.],
        ],
    );
    spike(HEAD, 0x171323, FUR, [563., 626., -65.], [510., 650., -83.], [413., 690., -113.], 26., 6);
    spike(HEAD, 0xffe2ae, FUR, [503., 602., -78.], [409., 561., -143.], [298., 501., -193.], 45., 6);
    spike(HEAD, 0x36384e, FUR, [437., 682., -74.], [395., 765., -101.38], [353., 832., -134.68], 55., 6);
    spike(HEAD, 0xd16272, SKIN, [469., 688., -74.], [421., 760., -99.9], [370., 820., -128.02], 23., 6);
    spike(HEAD, 0xff5324, EMISSIVE, [556., 632., -76.96], [518., 654., -97.68], [457., 676., -111.], 18., 5);
    spike(HEAD, 0xffe2ae, BONE, [561.6, 591., -44.], [564.6, 559., -49.], [545.6, 537., -43.], 14., 5);
    spike(HEAD, 0xffe2ae, BONE, [597.44, 591., -44.], [600.44, 559., -49.], [581.44, 537., -43.], 14., 5);
    spike(HEAD, 0xffe2ae, BONE, [653.44, 591., -44.], [656.44, 547., -49.], [637.44, 498., -43.], 20., 5);
    spike(23, 0xffe2ae, BONE, [633.28, 506., -40.], [646.72, 525., -46.], [653.44, 557., -48.], 12., 5);
    spike(HEAD, 0xb4adb1, FUR, [526., 665., 63.64], [448., 691., 93.24], [354., 727., 128.02], 27., 6);
    spike(HEAD, 0xd1c7bf, FUR, [510., 600., 70.3], [441., 576., 95.46], [317., 522., 116.18], 43., 6);
    profile(
        Loft,
        Profile { sides: 5, steps: 1, ..form(HEAD, 0x491c33, SKIN) },
        &[
            [512., 567., 59., 12., 11., 0.],
            [574., 565., 57., 11., 9., 0.],
            [645., 586., 47., 9., 12., 0.],
            [686., 567., 32., 6., 5., 0.],
        ],
    );
    spike(HEAD, 0x171323, FUR, [563., 626., 65.], [510., 650., 83.], [413., 690., 113.], 26., 6);
    spike(HEAD, 0xffe2ae, FUR, [503., 602., 78.], [409., 561., 143.], [298., 501., 193.], 45., 6);
    spike(HEAD, 0x36384e, FUR, [437., 682., 74.], [395., 765., 101.38], [353., 832., 134.68], 55., 6);
    spike(HEAD, 0xd16272, SKIN, [469., 688., 74.], [421., 760., 99.9], [370., 820., 128.02], 23., 6);
    spike(HEAD, 0xff5324, EMISSIVE, [556., 632., 76.96], [518., 654., 97.68], [457., 676., 111.], 18., 5);
    spike(HEAD, 0xffe2ae, BONE, [561.6, 591., 44.], [564.6, 559., 49.], [545.6, 537., 43.], 14., 5);
    spike(HEAD, 0xffe2ae, BONE, [597.44, 591., 44.], [600.44, 559., 49.], [581.44, 537., 43.], 14., 5);
    spike(HEAD, 0xffe2ae, BONE, [653.44, 591., 44.], [656.44, 547., 49.], [637.44, 498., 43.], 20., 5);
    spike(23, 0xffe2ae, BONE, [633.28, 506., 40.], [646.72, 525., 46.], [653.44, 557., 48.], 12., 5);

    //  Object.form
    profile(
        Loft,
        Profile { sides: 6, steps: 3, joints: &[[0., 0.37, 22.]], ..form(21, 0xff5324, EMISSIVE) },
        &[
            [-630., 660., 55., 16., 26., 0.],
            [-765., 704., 77., 29., 34., 0.],
            [-878., 671., 89., 18., 21., 0.],
            [-981., 708., 86., 1., 1., 0.],
        ],
    );

    // Train
    profile(
        Loft,
        Profile {
            sides: 8,
            gloss: 0.24,
            crease: 46.,
            joints: &[[0.09, 0.29, 20.], [0.3, 0.5, 21.], [0.51, 0.71, 22.]],
            ..form(19, 0x636378, FUR)
        },
        &[
            [-350., 525., 0., 47., 51., 0.],
            [-500., 556., 0., 60., 62., 0.],
            [-649., 639., 24., 74., 79., 0.],
            [-787., 645., 39., 68., 72., 0.],
            [-897., 590., 52., 37., 40., 0.],
            [-985., 580., 63., 1., 1., 0.],
        ],
    );

    //  Object.form
    profile(
        Loft,
        Profile { sides: 6, ..form(24, 0xff5324, EMISSIVE) },
        &[
            [303., 756., 0., 19., 18., 0.],
            [209.9, 812.44, 0., 33., 47., 0.],
            [111.9, 827.38, 0., 28., 38., 0.],
            [18.8, 907.06, 0., 19., 21., 0.],
            [-79.2, 903.74, 0., 11., 16., 0.],
            [-187., 941.92, 0., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, ..form(24, 0xffc442, EMISSIVE) },
        &[
            [303., 756., 22., 19., 18., 0.],
            [239.692, 812.44, 22., 33., 23., 0.],
            [173.052, 827.38, 22., 28., 15., 0.],
            [109.744, 860.58, 22., 19., 10., 0.],
            [43.104, 895.44, 22., 11., 6., 0.],
            [-30.2, 910.38, 22., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, ..form(25, 0xff5324, EMISSIVE) },
        &[
            [256., 696., 144., 19., 18., 0.],
            [187.22, 723.54, 144., 33., 47., 0.],
            [114.82, 730.83, 157., 28., 38., 0.],
            [46.04, 769.71, 144., 19., 21., 0.],
            [-26.36, 768.09, 144., 11., 16., 0.],
            [-106., 832.89, 144., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, ..form(25, 0xffc442, EMISSIVE) },
        &[
            [256., 696., 166., 19., 18., 0.],
            [209.2296, 723.54, 166., 33., 23., 0.],
            [159.9976, 730.83, 179., 28., 15., 0.],
            [113.2272, 747.03, 166., 19., 10., 0.],
            [63.9952, 764.04, 166., 11., 6., 0.],
            [9.84, 771.33, 166., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, ..form(26, 0xff5324, EMISSIVE) },
        &[
            [209., 713., -144., 19., 18., 0.],
            [129.2, 755.84, -144., 33., 47., 0.],
            [45.2, 767.18, -157., 28., 38., 0.],
            [-34.6, 827.66, -144., 19., 21., 0.],
            [-118.6, 825.14, -144., 11., 16., 0.],
            [-211., 854.12, -144., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, ..form(26, 0xffc442, EMISSIVE) },
        &[
            [209., 713., -166., 19., 18., 0.],
            [154.736, 755.84, -166., 33., 23., 0.],
            [97.616, 767.18, -179., 28., 15., 0.],
            [43.352, 792.38, -166., 19., 10., 0.],
            [-13.768, 818.84, -166., 11., 6., 0.],
            [-76.6, 830.18, -166., 1., 1., 0.],
        ],
    );
    append(m, finish());
}

#[rustfmt::skip]
fn bat_skin() -> Part {
    sculpt([-0.216, 0.264, -0.27], [0.32, 1.149, 0.27], [25, 40, 27]);
    Brush::new(HIPS, 0x241934, FUR, 0.).to(CHEST).stroke([-121., 350., 0.], [4., 541., 0.], 48., 114.);
    Brush::new(CHEST, 0xec8c71, FUR, 12.).stroke([65., 477., 0.], [112., 654., 0.], 33., 40.);
    Brush::new(CHEST, 0x241934, FUR, 55.).oval([12., 606., 0.], [113., 170., 123.], [0., 0., 0.]);
    Brush::new(CHEST, 0x241934, FUR, 54.).to(HEAD).stroke([46., 665., 0.], [126., 787., 0.], 96., 107.);
    Brush::new(HEAD, 0x58243e, FUR, 35.).oval([143., 814., 0.], [103., 112., 116.], [0., 0., 0.]);
    Brush::new(HEAD, 0x58243e, FUR, 25.).stroke([168., 791., 0.], [233., 765., 0.], 79., 47.);
    Brush::new(CHEST, 0xd95957, FUR, 30.).oval([94., 563., -57.], [48., 109., 79.], [0., 0., -0.43]);
    Brush::new(CHEST, 0x9b526b, FUR, 16.).to(OFF_ARM).stroke([28., 610., -139.], [-98., 746., -201.], 53., 35.);
    Brush::new(CHEST, 0x794069, FUR, 25.).to(OFF_ARM).stroke([32., 601., -73.], [-59., 693., -152.], 71., 66.);
    Brush::new(CHEST, 0xef9976, FUR, 19.).to(OFF_ARM).stroke([114., 526., -73.], [2., 675., -135.], 34., 43.);
    Brush::new(HEAD, 0x58243e, FUR, 34.).stroke([92., 860., -73.], [51., 960., -115.], 61., 57.);
    Brush::new(HEAD, 0x58243e, FUR, 19.).stroke([51., 960., -115.], [-16., 1092., -166.], 56., 9.);
    Brush::cut(9.).oval([95., 966., -125.], [40., 120., 35.], [-0.34, 0., 0.42]);
    Brush::paint(0xf15a61, SKIN, 9.).oval([94., 963., -125.], [49., 120., 41.], [-0.34, 0., 0.42]);
    Brush::cut(9.).oval([206., 834., -84.], [51., 29., 47.], [0., 0., -0.39]);
    Brush::new(CHEST, 0xd95957, FUR, 30.).oval([94., 563., 57.], [48., 109., 79.], [0., 0., -0.43]);
    Brush::new(CHEST, 0x9b526b, FUR, 16.).to(ARM).stroke([28., 610., 139.], [-98., 746., 201.], 53., 35.);
    Brush::new(CHEST, 0x794069, FUR, 25.).to(ARM).stroke([32., 601., 73.], [-59., 693., 152.], 71., 66.);
    Brush::new(CHEST, 0xef9976, FUR, 19.).to(ARM).stroke([114., 526., 73.], [2., 675., 135.], 34., 43.);
    Brush::new(HEAD, 0x58243e, FUR, 34.).stroke([92., 860., 73.], [51., 960., 115.], 61., 57.);
    Brush::new(HEAD, 0x58243e, FUR, 19.).stroke([51., 960., 115.], [-16., 1092., 166.], 56., 9.);
    Brush::cut(9.).oval([95., 966., 125.], [40., 120., 35.], [0.34, 0., 0.42]);
    Brush::paint(0xf15a61, SKIN, 9.).oval([94., 963., 125.], [49., 120., 41.], [0.34, 0., 0.42]);
    Brush::cut(9.).oval([206., 834., 84.], [51., 29., 47.], [0., 0., -0.39]);
    extract()
}

#[rustfmt::skip]
fn bat(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[1].at = [0., 0., 0.];
    r.bones[2].at = [0.142, 0.31800000000000006, 0.];
    r.bones[6].at = [-0.038, 0.17800000000000005, 0.1058];
    r.bones[7].at = [-0.127, 0.028000000000000025, 0.20240000000000002];
    r.bones[8].at = [0.197, 0.4009999999999999, 0.21436];
    r.bones[10].at = [-0.038, 0.17800000000000005, -0.1058];
    r.bones[11].at = [-0.127, 0.028000000000000025, -0.20240000000000002];
    r.bones[12].at = [0.197, 0.4009999999999999, -0.21436];
    r.joint("train1", 5, [-0.08399999999999999, -0.09800000000000003, 0.]);
    r.bones[19].flex = Some([1., 0.93, 1.]);
    r.joint("train2", 19, [-0.065, -0.11099999999999999, 0.]);
    r.bones[20].flex = Some([2., 0.93, 1.]);
    r.joint("train3", 20, [-0.04300000000000001, -0.04199999999999998, 0.]);
    r.bones[21].flex = Some([3., 0.93, 1.]);
    r.joint("mandible", 2, [0., -0.039, 0.]);
    r.tip = [0., 0., 0.];
    append(m, bat_skin());
    append(
        m,
        membrane(
            &[
                [-0.038, 0.648, -0.1058, 0.024],
                [-0.085, 0.759, -0.20056, 0.066],
                [-0.165, 0.676, -0.3082, 0.104],
                [-0.104, 0.816, -0.38272, 0.108],
                [-0.057, 0.935, -0.44528, 0.202],
                [0.032, 1.077, -0.52256, 0.156],
                [-0.036, 1.033, -0.6118, 0.244],
                [-0.12, 0.99, -0.75624, 0.136],
                [-0.287, 0.777, -0.92, 0.003],
            ],
            OFF_ARM,
            0x8f294f,
        ),
    );
    append(
        m,
        membrane(
            &[
                [-0.038, 0.648, 0.1058, 0.024],
                [-0.085, 0.759, 0.20056, 0.066],
                [-0.165, 0.676, 0.3082, 0.104],
                [-0.104, 0.816, 0.38272, 0.108],
                [-0.057, 0.935, 0.44528, 0.202],
                [0.032, 1.077, 0.52256, 0.156],
                [-0.036, 1.033, 0.6118, 0.244],
                [-0.12, 0.99, 0.75624, 0.136],
                [-0.287, 0.777, 0.92, 0.003],
            ],
            ARM,
            0x8f294f,
        ),
    );
    m.rig.palette.extend([5, 19, 20, 21, 22]);
    rig::begin_mesh();

    // Beast
    profile(
        Loft,
        Profile { sides: 6, joints: &[[0.14, 0.96, 2.]], ..form(HIPS, 0xff5324, EMISSIVE) },
        &[[42., 401., 0., 2., 2., 0.], [117., 483., 0., 33., 21., 0.], [155., 554., 0., 18., 19., 0.], [136., 665., 0., 4., 5., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 6, joints: &[[0.05, 0.59, 2.]], ..form(HIPS, 0xe89e79, HORN) },
        &[
            [104., 466., -18., 11., 12., 0.],
            [133., 528., -76., 20., 23., 0.],
            [85., 590., -128., 13., 18., 0.],
            [36., 643., -157., 2., 2., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, joints: &[[0.41, 0.72, 9.]], bevel: 0.21, ..form(OFF_THIGH, 0x693850, SKIN) },
        &[
            [0., 470., -50., 55., 53., 0.],
            [-57., 354., -97., 45., 51., 0.],
            [6., 290., -119., 26., 32., 0.],
            [23., 253., -122., 30., 37., 0.],
            [-44., 178., -112., 18., 23., 0.],
            [-16., 115., -103., 25., 21., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, bevel: 0.36, ..form(OFF_KNEE, 0xc45751, SKIN) },
        &[
            [-28., 139., -108., 17., 18., 0.],
            [-12., 114., -103., 32., 27., 0.],
            [19., 83., -105., 44., 18., 0.],
            [42., 84., -109., 32., 12., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(OFF_KNEE, 0xffe2ae, BONE) },
        &[
            [8., 91., -126., 14., 16., 0.],
            [38., 66., -144., 16., 14., 0.],
            [65., 95., -155., 11., 10., 0.],
            [69., 131., -161., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(OFF_KNEE, 0xffe2ae, BONE) },
        &[
            [8., 91., -103., 14., 16., 0.],
            [38., 66., -103., 16., 14., 0.],
            [82., 95., -103., 11., 10., 0.],
            [69., 166., -103., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(OFF_KNEE, 0xffe2ae, BONE) },
        &[[8., 91., -80., 14., 16., 0.], [38., 66., -62., 16., 14., 0.], [65., 95., -51., 11., 10., 0.], [69., 131., -45., 1., 1., 0.]],
    );
    spike(OFF_KNEE, 0xffe2ae, BONE, [-16., 123., -103.], [-59., 107., -108.], [-81., 66., -118.], 17., 5);
    profile(
        Loft,
        Profile { sides: 6, joints: &[[0.05, 0.59, 2.]], ..form(HIPS, 0xe89e79, HORN) },
        &[
            [104., 466., 18., 11., 12., 0.],
            [133., 528., 76., 20., 23., 0.],
            [85., 590., 128., 13., 18., 0.],
            [36., 643., 157., 2., 2., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, joints: &[[0.41, 0.72, 6.]], bevel: 0.21, ..form(THIGH, 0x693850, SKIN) },
        &[
            [0., 470., 50., 55., 53., 0.],
            [-57., 354., 97., 45., 51., 0.],
            [6., 290., 119., 26., 32., 0.],
            [23., 253., 122., 30., 37., 0.],
            [-44., 178., 112., 18., 23., 0.],
            [-16., 115., 103., 25., 21., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, bevel: 0.36, ..form(KNEE, 0xc45751, SKIN) },
        &[
            [-28., 139., 108., 17., 18., 0.],
            [-12., 114., 103., 32., 27., 0.],
            [19., 83., 105., 44., 18., 0.],
            [42., 84., 109., 32., 12., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(KNEE, 0xffe2ae, BONE) },
        &[[8., 91., 80., 14., 16., 0.], [38., 66., 62., 16., 14., 0.], [65., 95., 51., 11., 10., 0.], [69., 131., 45., 1., 1., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(KNEE, 0xffe2ae, BONE) },
        &[[8., 91., 103., 14., 16., 0.], [38., 66., 103., 16., 14., 0.], [82., 95., 103., 11., 10., 0.], [69., 166., 103., 1., 1., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(KNEE, 0xffe2ae, BONE) },
        &[[8., 91., 126., 14., 16., 0.], [38., 66., 144., 16., 14., 0.], [65., 95., 155., 11., 10., 0.], [69., 131., 161., 1., 1., 0.]],
    );
    spike(KNEE, 0xffe2ae, BONE, [-16., 123., 103.], [-59., 107., 108.], [-81., 66., 118.], 17., 5);

    // Wings
    profile(
        Loft,
        Profile { sides: 8, axis: [1., 0., 0.], joints: &[[0.65, 1., 15.]], ..form(OFF_ARM, 0xf7ceb0, FUR) },
        &[
            [61., 607., -99., 18., 22., 0.],
            [8., 676., -139., 51., 48., 0.],
            [-43., 754., -192., 37., 44., 0.],
            [-94., 752., -229., 21., 22., 0.],
            [-132., 702., -283., 6., 8., 0.],
        ],
    );
    spike(OFF_ELBOW, 0xffe2ae, BONE, [-165., 676., -308.2], [-183., 719., -331.], [-212., 798., -282.], 28., 6);
    profile(
        Loft,
        Profile { sides: 8, axis: [1., 0., 0.], joints: &[[0.14, 0.25, 15.], [0.5, 0.625, 16.]], ..form(OFF_ARM, 0xb4647b, FUR) },
        &[
            [-38., 648., -105.8, 53., 58., 0.],
            [-85., 759., -200.56, 45., 48., 0.],
            [-165., 676., -308.2, 35., 38., 0.],
            [-104., 816., -382.72, 29., 26., 0.],
            [-57., 935., -445.28, 21., 20., 0.],
            [32., 1077., -522.56, 32., 31., 0.],
            [-36., 1033., -611.8, 21., 19., 0.],
            [-120., 990., -756.24, 14., 11., 0.],
            [-287., 777., -920., 2., 2., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(OFF_ELBOW, 0xd88676, HORN) },
        &[
            [-165., 676., -308.2, 21., 17., 0.],
            [-192.976, 625.82, -295.76712, 12., 10., 0.],
            [-220.952, 575.64, -283.33424, 17., 14., 0.],
            [-240.296, 525.46, -257.18232, 8., 7., 0.],
            [-259.64, 475.28, -231.0304, 4., 4., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, axis: [1., 0., 0.], ..form(OFF_ELBOW, 0xffe2ae, BONE) },
        &[
            [-212.952, 591.64, -283.33424, 11., 13., 0.],
            [-220.952, 575.64, -283.33424, 20., 19., 0.],
            [-226.952, 562.64, -283.33424, 12., 14., 0.],
        ],
    );
    spike(OFF_ELBOW, 0xffe2ae, BONE, [-259.64, 475.28, -231.0304], [-279.64, 457.28, -231.0304], [-312.64, 439.28, -247.0304], 9., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(OFF_ELBOW, 0xd88676, HORN) },
        &[
            [-57., 935., -445.28, 21., 17., 0.],
            [-111.338, 837.535, -440.79776, 12., 10., 0.],
            [-165.676, 740.07, -436.31552, 17., 14., 0.],
            [-203.248, 642.605, -426.88736, 8., 7., 0.],
            [-240.82, 545.14, -417.4592, 4., 4., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, axis: [1., 0., 0.], ..form(OFF_ELBOW, 0xffe2ae, BONE) },
        &[
            [-157.676, 756.07, -436.31552, 11., 13., 0.],
            [-165.676, 740.07, -436.31552, 20., 19., 0.],
            [-171.676, 727.07, -436.31552, 12., 14., 0.],
        ],
    );
    spike(OFF_ELBOW, 0xffe2ae, BONE, [-240.82, 545.14, -417.4592], [-260.82, 527.14, -417.4592], [-293.82, 509.14, -433.4592], 9., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(OFF_HAND, 0xd88676, HORN) },
        &[
            [32., 1077., -522.56, 21., 17., 0.],
            [-15.19, 1001.73, -522.56, 12., 10., 0.],
            [-62.38, 926.46, -522.56, 17., 14., 0.],
            [-86.17, 851.19, -522.56, 8., 7., 0.],
            [-109.96, 775.92, -522.56, 4., 4., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, axis: [1., 0., 0.], ..form(OFF_HAND, 0xffe2ae, BONE) },
        &[[-54.38, 942.46, -522.56, 11., 13., 0.], [-62.38, 926.46, -522.56, 20., 19., 0.], [-68.38, 913.46, -522.56, 12., 14., 0.]],
    );
    spike(OFF_HAND, 0xffe2ae, BONE, [-109.96, 775.92, -522.56], [-129.96, 757.92, -522.56], [-162.96, 739.92, -538.56], 9., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(OFF_HAND, 0xd88676, HORN) },
        &[
            [-36., 1033., -611.8, 21., 17., 0.],
            [-101.636, 915.27, -616.97592, 12., 10., 0.],
            [-167.272, 797.54, -622.15184, 17., 14., 0.],
            [-212.656, 679.81, -633.03912, 8., 7., 0.],
            [-258.04, 562.08, -643.9264, 4., 4., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, axis: [1., 0., 0.], ..form(OFF_HAND, 0xffe2ae, BONE) },
        &[
            [-159.272, 813.54, -622.15184, 11., 13., 0.],
            [-167.272, 797.54, -622.15184, 20., 19., 0.],
            [-173.272, 784.54, -622.15184, 12., 14., 0.],
        ],
    );
    spike(OFF_HAND, 0xffe2ae, BONE, [-258.04, 562.08, -643.9264], [-278.04, 544.08, -643.9264], [-311.04, 526.08, -659.9264], 9., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(OFF_HAND, 0xd88676, HORN) },
        &[
            [-120., 990., -756.24, 21., 17., 0.],
            [-161.14, 924.38, -769.79344, 12., 10., 0.],
            [-202.28, 858.76, -783.34688, 17., 14., 0.],
            [-223.02, 793.14, -811.85584, 8., 7., 0.],
            [-243.76, 727.52, -840.3648, 4., 4., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, axis: [1., 0., 0.], ..form(OFF_HAND, 0xffe2ae, BONE) },
        &[
            [-194.28, 874.76, -783.34688, 11., 13., 0.],
            [-202.28, 858.76, -783.34688, 20., 19., 0.],
            [-208.28, 845.76, -783.34688, 12., 14., 0.],
        ],
    );
    spike(OFF_HAND, 0xffe2ae, BONE, [-243.76, 727.52, -840.3648], [-263.76, 709.52, -840.3648], [-296.76, 691.52, -856.3648], 9., 5);
    spike(OFF_HAND, 0xffe2ae, BONE, [32., 1077., -522.56], [79., 1141., -541.56], [128., 1179., -475.56], 30., 6);
    profile(
        Loft,
        Profile { sides: 8, axis: [1., 0., 0.], joints: &[[0.65, 1., 12.]], ..form(ARM, 0xf7ceb0, FUR) },
        &[
            [61., 607., 99., 18., 22., 0.],
            [8., 676., 139., 51., 48., 0.],
            [-43., 754., 192., 37., 44., 0.],
            [-94., 752., 229., 21., 22., 0.],
            [-132., 702., 283., 6., 8., 0.],
        ],
    );
    spike(ELBOW, 0xffe2ae, BONE, [-165., 676., 308.2], [-183., 719., 331.], [-212., 798., 282.], 28., 6);
    profile(
        Loft,
        Profile { sides: 8, axis: [1., 0., 0.], joints: &[[0.14, 0.25, 12.], [0.5, 0.625, 13.]], ..form(ARM, 0xb4647b, FUR) },
        &[
            [-38., 648., 105.8, 53., 58., 0.],
            [-85., 759., 200.56, 45., 48., 0.],
            [-165., 676., 308.2, 35., 38., 0.],
            [-104., 816., 382.72, 29., 26., 0.],
            [-57., 935., 445.28, 21., 20., 0.],
            [32., 1077., 522.56, 32., 31., 0.],
            [-36., 1033., 611.8, 21., 19., 0.],
            [-120., 990., 756.24, 14., 11., 0.],
            [-287., 777., 920., 2., 2., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(ELBOW, 0xd88676, HORN) },
        &[
            [-165., 676., 308.2, 21., 17., 0.],
            [-192.976, 625.82, 295.76712, 12., 10., 0.],
            [-220.952, 575.64, 283.33424, 17., 14., 0.],
            [-240.296, 525.46, 257.18232, 8., 7., 0.],
            [-259.64, 475.28, 231.0304, 4., 4., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, axis: [1., 0., 0.], ..form(ELBOW, 0xffe2ae, BONE) },
        &[
            [-212.952, 591.64, 283.33424, 11., 13., 0.],
            [-220.952, 575.64, 283.33424, 20., 19., 0.],
            [-226.952, 562.64, 283.33424, 12., 14., 0.],
        ],
    );
    spike(ELBOW, 0xffe2ae, BONE, [-259.64, 475.28, 231.0304], [-279.64, 457.28, 231.0304], [-312.64, 439.28, 247.0304], 9., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(ELBOW, 0xd88676, HORN) },
        &[
            [-57., 935., 445.28, 21., 17., 0.],
            [-111.338, 837.535, 440.79776, 12., 10., 0.],
            [-165.676, 740.07, 436.31552, 17., 14., 0.],
            [-203.248, 642.605, 426.88736, 8., 7., 0.],
            [-240.82, 545.14, 417.4592, 4., 4., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, axis: [1., 0., 0.], ..form(ELBOW, 0xffe2ae, BONE) },
        &[
            [-157.676, 756.07, 436.31552, 11., 13., 0.],
            [-165.676, 740.07, 436.31552, 20., 19., 0.],
            [-171.676, 727.07, 436.31552, 12., 14., 0.],
        ],
    );
    spike(ELBOW, 0xffe2ae, BONE, [-240.82, 545.14, 417.4592], [-260.82, 527.14, 417.4592], [-293.82, 509.14, 433.4592], 9., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(HAND, 0xd88676, HORN) },
        &[
            [32., 1077., 522.56, 21., 17., 0.],
            [-15.19, 1001.73, 522.56, 12., 10., 0.],
            [-62.38, 926.46, 522.56, 17., 14., 0.],
            [-86.17, 851.19, 522.56, 8., 7., 0.],
            [-109.96, 775.92, 522.56, 4., 4., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, axis: [1., 0., 0.], ..form(HAND, 0xffe2ae, BONE) },
        &[[-54.38, 942.46, 522.56, 11., 13., 0.], [-62.38, 926.46, 522.56, 20., 19., 0.], [-68.38, 913.46, 522.56, 12., 14., 0.]],
    );
    spike(HAND, 0xffe2ae, BONE, [-109.96, 775.92, 522.56], [-129.96, 757.92, 522.56], [-162.96, 739.92, 538.56], 9., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(HAND, 0xd88676, HORN) },
        &[
            [-36., 1033., 611.8, 21., 17., 0.],
            [-101.636, 915.27, 616.97592, 12., 10., 0.],
            [-167.272, 797.54, 622.15184, 17., 14., 0.],
            [-212.656, 679.81, 633.03912, 8., 7., 0.],
            [-258.04, 562.08, 643.9264, 4., 4., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, axis: [1., 0., 0.], ..form(HAND, 0xffe2ae, BONE) },
        &[
            [-159.272, 813.54, 622.15184, 11., 13., 0.],
            [-167.272, 797.54, 622.15184, 20., 19., 0.],
            [-173.272, 784.54, 622.15184, 12., 14., 0.],
        ],
    );
    spike(HAND, 0xffe2ae, BONE, [-258.04, 562.08, 643.9264], [-278.04, 544.08, 643.9264], [-311.04, 526.08, 659.9264], 9., 5);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(HAND, 0xd88676, HORN) },
        &[
            [-120., 990., 756.24, 21., 17., 0.],
            [-161.14, 924.38, 769.79344, 12., 10., 0.],
            [-202.28, 858.76, 783.34688, 17., 14., 0.],
            [-223.02, 793.14, 811.85584, 8., 7., 0.],
            [-243.76, 727.52, 840.3648, 4., 4., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, axis: [1., 0., 0.], ..form(HAND, 0xffe2ae, BONE) },
        &[
            [-194.28, 874.76, 783.34688, 11., 13., 0.],
            [-202.28, 858.76, 783.34688, 20., 19., 0.],
            [-208.28, 845.76, 783.34688, 12., 14., 0.],
        ],
    );
    spike(HAND, 0xffe2ae, BONE, [-243.76, 727.52, 840.3648], [-263.76, 709.52, 840.3648], [-296.76, 691.52, 856.3648], 9., 5);
    spike(HAND, 0xffe2ae, BONE, [32., 1077., 522.56], [79., 1141., 541.56], [128., 1179., 475.56], 30., 6);

    // Beast
    profile(
        Loft,
        Profile { sides: 7, bevel: 0.53, ..form(HEAD, 0xefad81, BONE) },
        &[[247., 777., 0., 19., 16., 0.], [231., 851., 0., 45., 30., 0.], [181., 907., 0., 41., 23., 0.], [134., 946., 0., 3., 5., 0.]],
    );
    spike(HEAD, 0xffc454, EMISSIVE, [234., 822., -36.], [213., 838., -64.], [156., 865., -102.], 25., 6);
    profile(
        Loft,
        Profile { sides: 7, steps: 1, bevel: 0.33, ..form(HEAD, 0xffe2ae, HORN) },
        &[
            [194., 863., -42., 43., 36., 0.],
            [176., 914., -73., 34., 32., 0.],
            [185., 987., -108., 20., 18., 0.],
            [267., 1047., -126., 1., 1., 0.],
        ],
    );
    spike(HEAD, 0xffc454, EMISSIVE, [234., 822., 36.], [213., 838., 64.], [156., 865., 102.], 25., 6);
    profile(
        Loft,
        Profile { sides: 7, steps: 1, bevel: 0.33, ..form(HEAD, 0xffe2ae, HORN) },
        &[
            [194., 863., 42., 43., 36., 0.],
            [176., 914., 73., 34., 32., 0.],
            [185., 987., 108., 20., 18., 0.],
            [267., 1047., 126., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.29, ..form(HEAD, 0x261c31, LEATHER) },
        &[
            [216., 770., 0., 24.42, 21.46, 0.],
            [242., 776., 0., 37., 27.38, 0.],
            [265., 780., 0., 33.3, 23.68, 0.],
            [281., 774., 0., 16.28, 12.58, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, ..form(23, 0xaf1733, SKIN) },
        &[[142., 749., 0., 66., 53., 0.], [213., 709., 0., 64., 39., 0.], [239.37, 695., 0., 33., 17., 0.]],
    );
    spike(HEAD, 0xf09881, FUR, [196., 839., -63.64], [118., 865., -93.24], [24., 901., -128.02], 27., 6);
    spike(HEAD, 0xffe2ae, FUR, [180., 774., -70.3], [111., 750., -95.46], [-13., 696., -116.18], 43., 6);
    spike(HEAD, 0xff5324, EMISSIVE, [226., 806., -76.96], [188., 828., -97.68], [127., 850., -111.], 18., 5);
    spike(HEAD, 0xffe2ae, BONE, [199.78, 765., -44.], [202.78, 733., -49.], [183.78, 711., -43.], 14., 5);
    spike(HEAD, 0xffe2ae, BONE, [229.74, 765., -44.], [232.74, 721., -49.], [213.74, 672., -43.], 20., 5);
    spike(23, 0xffe2ae, BONE, [219.04, 680., -40.], [225.46, 699., -46.], [228.67, 731., -48.], 12., 5);
    spike(HEAD, 0xf09881, FUR, [196., 839., 63.64], [118., 865., 93.24], [24., 901., 128.02], 27., 6);
    spike(HEAD, 0xffe2ae, FUR, [180., 774., 70.3], [111., 750., 95.46], [-13., 696., 116.18], 43., 6);
    spike(HEAD, 0xff5324, EMISSIVE, [226., 806., 76.96], [188., 828., 97.68], [127., 850., 111.], 18., 5);
    spike(HEAD, 0xffe2ae, BONE, [199.78, 765., 44.], [202.78, 733., 49.], [183.78, 711., 43.], 14., 5);
    spike(HEAD, 0xffe2ae, BONE, [229.74, 765., 44.], [232.74, 721., 49.], [213.74, 672., 43.], 20., 5);
    spike(23, 0xffe2ae, BONE, [219.04, 680., 40.], [225.46, 699., 46.], [228.67, 731., 48.], 12., 5);

    // Train
    profile(
        Loft,
        Profile {
            sides: 8,
            gloss: 0.24,
            crease: 46.,
            joints: &[[0.09, 0.29, 20.], [0.3, 0.5, 21.], [0.51, 0.71, 22.]],
            ..form(19, 0x782847, CLOTH)
        },
        &[
            [-58., 505., 0., 34., 27., 0.],
            [-142., 407., 0., 27., 21., 0.],
            [-207., 296., 0., 18., 14., 0.],
            [-250., 254., 0., 11., 14., 0.],
            [-315., 237., 0., 29., 22., 0.],
            [-401., 262., 0., 1., 1., 0.],
        ],
    );
    append(m, finish());
}

#[rustfmt::skip]
fn ogre_skin() -> Part {
    sculpt([-0.23, 0.34, -0.424], [0.301, 1.064, 0.424], [20, 26, 31]);
    Brush::new(HIPS, 0xcc5334, SKIN, 0.).to(LUMBAR).oval([42., 607., 0.], [159., 146., 162.], [0., 0., 0.]);
    Brush::new(CHEST, 0xcc5334, SKIN, 53.).oval([-34., 747., 0.], [164., 169., 207.], [0., 0., 0.]);
    Brush::new(CHEST, 0xcc5334, SKIN, 61.).to(NECK).stroke([-49., 791., 0.], [73., 877., 0.], 129., 86.);
    Brush::new(HEAD, 0xcc5334, SKIN, 40.).oval([89., 915., 0.], [99., 102., 93.], [0., 0., 0.]);
    Brush::new(HEAD, 0xcc5334, SKIN, 33.).block([147., 864., 0.], [73., 48., 83.], 36., [0., 0., 0.]);
    Brush::cut(6.).oval([190., 883., 0.], [59., 12., 95.], [0., 0., 0.]);
    Brush::new(CHEST, 0xcc5334, SKIN, 52.).stroke([-34., 835., -65.], [0., 773., -287.], 96., 84.);
    Brush::new(CHEST, 0xe76e40, SKIN, 18.).oval([123., 756., -101.], [82., 64., 105.], [0.24, 0., 0.]);
    Brush::new(CHEST, 0xcc5334, SKIN, 17.).stroke([126., 793., -110.], [65., 816., -226.], 43., 27.);
    Brush::new(CHEST, 0xfc9253, SKIN, 15.).stroke([126., 815., -26.], [64., 844., -190.], 21., 29.);
    Brush::new(OFF_ARM, 0xcc5334, SKIN, 22.).oval([-22., 781., -287.], [111., 121., 100.], [-0.28, 0., -0.31]);
    Brush::new(OFF_ARM, 0xde6136, SKIN, 18.).stroke([46., 804., -287.], [42., 701., -315.], 68., 46.);
    Brush::new(OFF_ARM, 0xcc5334, SKIN, 33.).stroke([-22., 729., -287.], [-18., 612., -287.], 85., 55.);
    Brush::new(OFF_ARM, 0xcc5334, SKIN, 22.).oval([43., 692., -287.], [65., 94., 77.], [0., 0., 0.23]);
    Brush::new(OFF_ARM, 0xcc5334, SKIN, 30.).to(OFF_ELBOW).stroke([-52., 632., -287.], [-47., 596., -287.], 42., 53.);
    Brush::new(OFF_ELBOW, 0xcc5334, SKIN, 37.).stroke([12., 558., -287.], [0., 456., -287.], 75., 43.);
    Brush::new(OFF_ELBOW, 0xe37040, SKIN, 20.).stroke([39., 594., -316.], [26., 497., -313.], 38., 19.);
    Brush::new(OFF_ELBOW, 0xcc5334, SKIN, 23.).to(OFF_HAND).stroke([0., 475., -287.], [0., 436., -287.], 39., 46.);
    Brush::cut(6.).oval([178., 930., -61.], [47., 28., 42.], [0., 0., -0.38]);
    Brush::cut(15.).stroke([0., 677., -206.], [0., 550., -176.], 22., 32.);
    Brush::cut(6.).oval([92.4, 733., -379.4], [18.9, 75.6, 27.3], [0., 0., -0.64]);
    Brush::cut(6.).oval([184.8, 699., -92.4], [33.6, 14.7, 71.4], [0., 0., 0.26]);
    Brush::new(CHEST, 0xcc5334, SKIN, 52.).stroke([-34., 835., 65.], [0., 773., 287.], 96., 84.);
    Brush::new(CHEST, 0xe76e40, SKIN, 18.).oval([123., 756., 101.], [82., 64., 105.], [-0.24, 0., 0.]);
    Brush::new(CHEST, 0xcc5334, SKIN, 17.).stroke([126., 793., 110.], [65., 816., 226.], 43., 27.);
    Brush::new(CHEST, 0xfc9253, SKIN, 15.).stroke([126., 815., 26.], [64., 844., 190.], 21., 29.);
    Brush::new(ARM, 0xcc5334, SKIN, 22.).oval([-22., 781., 287.], [111., 121., 100.], [0.28, 0., -0.31]);
    Brush::new(ARM, 0xde6136, SKIN, 18.).stroke([46., 804., 287.], [42., 701., 315.], 68., 46.);
    Brush::new(ARM, 0xcc5334, SKIN, 33.).stroke([-22., 729., 287.], [-18., 612., 287.], 85., 55.);
    Brush::new(ARM, 0xcc5334, SKIN, 22.).oval([43., 692., 287.], [65., 94., 77.], [0., 0., 0.23]);
    Brush::new(ARM, 0xcc5334, SKIN, 30.).to(ELBOW).stroke([-52., 632., 287.], [-47., 596., 287.], 42., 53.);
    Brush::new(ELBOW, 0xcc5334, SKIN, 37.).stroke([12., 558., 287.], [0., 456., 287.], 75., 43.);
    Brush::new(ELBOW, 0xe37040, SKIN, 20.).stroke([39., 594., 316.], [26., 497., 313.], 38., 19.);
    Brush::new(ELBOW, 0xcc5334, SKIN, 23.).to(HAND).stroke([0., 475., 287.], [0., 436., 287.], 39., 46.);
    Brush::cut(6.).oval([178., 930., 61.], [47., 28., 42.], [0., 0., -0.38]);
    Brush::cut(15.).stroke([0., 677., 206.], [0., 550., 176.], 22., 32.);
    Brush::cut(6.).oval([92.4, 733., 379.4], [18.9, 75.6, 27.3], [0., 0., -0.64]);
    Brush::cut(6.).oval([184.8, 699., 92.4], [33.6, 14.7, 71.4], [0., 0., 0.26]);
    Brush::cut(11.).stroke([199., 774., 0.], [190., 714., 0.], 19., 26.);
    Brush::cut(9.).stroke([194., 694., -115.], [194., 694., 115.], 24., 24.);
    Brush::cut(14.).stroke([129., 832., -198.], [102., 736., -224.], 32., 23.);
    Brush::new(CHEST, 0xc54c32, SKIN, 29.).to(LUMBAR).stroke([125., 714., -108.], [101., 595., -112.], 39., 37.);
    Brush::cut(14.).stroke([129., 832., 198.], [102., 736., 224.], 32., 23.);
    Brush::new(CHEST, 0xc54c32, SKIN, 29.).to(LUMBAR).stroke([125., 714., 108.], [101., 595., 112.], 39., 37.);
    Brush::paint(0x292039, SKIN, 5.).oval([212., 880., 0.], [50., 21., 94.], [0., 0., 0.]);
    demon_skin(extract(), 0.287)
}

#[rustfmt::skip]
fn ogre_far_leg() -> Part {
    sculpt([-0.16576, -0.036, -0.21716000000000002], [0.19240000000000002, 0.64, 0.05516], [10, 20, 8]);
    Brush::new(OFF_THIGH, 0x392749, CLOTH, 0.).stroke([0., 494., -81.], [23.68, 326., -81.], 88.8, 63.64);
    Brush::new(OFF_THIGH, 0x392749, CLOTH, 27.).oval([47.36, 407., -98.76], [75.48, 112., 72.52], [0., 0., -0.1]);
    Brush::new(OFF_THIGH, 0x392749, CLOTH, 24.).to(OFF_KNEE).stroke([17.76, 323., -81.], [2.96, 241., -81.], 65.12, 51.8);
    Brush::new(OFF_KNEE, 0x775076, CLOTH, 12.).to(OFF_THIGH).oval([63.64, 282., -81.], [42.92, 69.56, 57.72], [0., 0., 0.]);
    Brush::new(OFF_KNEE, 0x453356, CLOTH, 19.).stroke([8.88, 238., -81.], [-8.88, 63., -81.], 59.2, 38.48);
    Brush::new(OFF_KNEE, 0x453356, CLOTH, 20.).oval([-28.12, 199., -89.88], [60.68, 76., 60.68], [0., 0., 0.16]);
    Brush::new(OFF_KNEE, 0x453356, CLOTH, 14.).to(OFF_FOOT).stroke([-7.4, 91., -81.], [0., 49., -81.], 39.96, 42.92);
    leg(extract(), OFF_THIGH)
}

#[rustfmt::skip]
fn ogre_near_leg() -> Part {
    sculpt([-0.16576, -0.036, -0.05516], [0.19240000000000002, 0.64, 0.21716000000000002], [10, 20, 8]);
    Brush::new(THIGH, 0x392749, CLOTH, 0.).stroke([0., 494., 81.], [23.68, 326., 81.], 88.8, 63.64);
    Brush::new(THIGH, 0x392749, CLOTH, 27.).oval([47.36, 407., 98.76], [75.48, 112., 72.52], [0., 0., -0.1]);
    Brush::new(THIGH, 0x392749, CLOTH, 24.).to(KNEE).stroke([17.76, 323., 81.], [2.96, 241., 81.], 65.12, 51.8);
    Brush::new(KNEE, 0x775076, CLOTH, 12.).to(THIGH).oval([63.64, 282., 81.], [42.92, 69.56, 57.72], [0., 0., 0.]);
    Brush::new(KNEE, 0x453356, CLOTH, 19.).stroke([8.88, 238., 81.], [-8.88, 63., 81.], 59.2, 38.48);
    Brush::new(KNEE, 0x453356, CLOTH, 20.).oval([-28.12, 199., 89.88], [60.68, 76., 60.68], [0., 0., 0.16]);
    Brush::new(KNEE, 0x453356, CLOTH, 14.).to(FOOT).stroke([-7.4, 91., 81.], [0., 49., 81.], 39.96, 42.92);
    leg(extract(), THIGH)
}

#[rustfmt::skip]
fn ogre(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[6].at = [0., 0.08499997854232788, 0.287];
    r.bones[10].at = [0.5453600000000001, -0.27452, 0.];
    r.bones[11].at = [0., 0.08499997854232788, -0.287];
    r.bones[14].at = [0., 0., 0.081];
    r.bones[17].at = [0., 0., -0.081];
    r.joint("train1", 4, [-0.098, -0.0010000000000000009, 0.]);
    r.bones[22].flex = Some([1., 0.93, 1.]);
    r.joint("train2", 22, [-0.092, -0.05800000000000005, 0.028]);
    r.bones[23].flex = Some([2., 0.93, 1.]);
    r.joint("train3", 23, [-0.10200000000000001, -0.04600000000000004, -0.009000000000000001]);
    r.bones[24].flex = Some([3., 0.93, 1.]);
    append(m, ogre_skin());
    append(m, ogre_far_leg());
    append(m, ogre_near_leg());
    m.rig.palette.extend([4, 22, 23, 24]);
    rig::begin_mesh();

    // War Cloth
    profile(
        Loft,
        Profile { sides: 12, steps: 1, crease: 48., ..form(HIPS, 0x782437, CLOTH) },
        &[
            [14.4, 484., 0., 156.6, 142.2, 0.],
            [16.2, 508., 0., 185.4, 163.8, 0.],
            [21.6, 528., 0., 174.6, 167.4, 0.],
            [23.4, 547., 0., 187.2, 176.4, 0.],
            [21.6, 571., 0., 172.8, 172.8, 0.],
            [16.2, 588., 0., 167.4, 169.2, 0.],
        ],
    );
    profile(
        Ribbon,
        Profile {
            sides: 9,
            steps: 1,
            gloss: 0.24,
            crease: 37.,
            axis: [-1., 0., 0.],
            joints: &[[0.1, 0.91, 8.]],
            thickness: 0.007200000000000001,
            pleats: 2.,
            amplitude: 0.018000000000000002,
            ..form(HIPS, 0xe98d2b, CLOTH)
        },
        &[
            [16.2, 540., -138.6, 117., 30.6, 0.],
            [1.8, 487., -181.8, 142.2, 27., 0.31],
            [-19.8, 440., -192.6, 154.8, 39.6, 0.56],
            [-45., 360., -199.8, 140.4, 32.4, 1.25],
            [-82.8, 327., -196.2, 109.8, 19.8, 1.67],
        ],
    );
    profile(
        Ribbon,
        Profile {
            sides: 9,
            steps: 1,
            gloss: 0.24,
            crease: 37.,
            axis: [1., 0., 0.],
            joints: &[[0.1, 0.91, 5.]],
            thickness: 0.007200000000000001,
            pleats: 2.,
            amplitude: 0.018000000000000002,
            ..form(HIPS, 0xe98d2b, CLOTH)
        },
        &[
            [16.2, 540., 138.6, 117., 30.6, 0.],
            [1.8, 487., 181.8, 142.2, 27., 0.31],
            [-19.8, 440., 192.6, 154.8, 39.6, 0.56],
            [-45., 360., 199.8, 140.4, 32.4, 1.25],
            [-82.8, 327., 196.2, 109.8, 19.8, 1.67],
        ],
    );
    profile(
        Ribbon,
        Profile {
            steps: 1,
            gloss: 0.24,
            crease: 37.,
            axis: [0., 0., -1.],
            thickness: 0.007200000000000001,
            pleats: 3.,
            amplitude: 0.014400000000000001,
            ..form(HIPS, 0xffbb4b, CLOTH)
        },
        &[
            [181.8, 537., 0., 75.6, 16.2, 0.],
            [198., 469., 0., 100.8, 21.6, 0.36],
            [201.6, 391., 16.2, 111.6, 32.4, 0.73],
            [221.4, 301., 23.4, 95.4, 21.6, 1.29],
            [205.2, 284., 32.4, 73.8, 14.4, 1.63],
        ],
    );

    // Body
    band(HIPS, 0xedaa4b, BRASS, [22., 550., 0.], [22., 559., 0.], 190., 181.);

    // Tabi
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(OFF_KNEE, 0x887180, CLOTH) },
        &[[-11.84, 79., -81., 48.84, 51.7704, 0.], [-5.92, 105., -81., 53.724, 57.6312, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(OFF_KNEE, 0x887180, CLOTH) },
        &[[-9.472, 114., -81., 59.2, 62.752, 0.], [-15.392, 140., -81., 65.12, 69.856, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(OFF_KNEE, 0xc38c5d, CLOTH) },
        &[[-18.944, 149., -81., 69.56, 73.7336, 0.], [-13.024, 175., -81., 76.516, 82.0808, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 54., ..form(OFF_FOOT, 0x30243a, LEATHER) },
        &[
            [-68.08, 27., -81., 26.64, 15., 0.],
            [-45.88, 35., -81., 54.76, 33., 0.],
            [0., 43., -81., 60.68, 41., 0.],
            [50.32, 34., -81., 56.24, 29., 0.],
            [99.16, 25., -81., 66.6, 24., 0.],
            [121.36, 23., -81., 57.72, 19., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 56., ..form(OFF_FOOT, 0x45364a, CLOTH) },
        &[
            [79.92, 25., -49.032, 20.3648, 19., 0.],
            [122.84, 25., -41.04, 23.68, 24., 0.],
            [170.2, 23., -38.2428, 20.128, 19., 0.],
            [178.2, 25., -41.04, 11.6032, 11., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 56., ..form(OFF_FOOT, 0x45364a, CLOTH) },
        &[
            [79.92, 25., -98.76, 36.9112, 19., 0.],
            [122.84, 25., -103.2, 42.92, 24., 0.],
            [159.84, 23., -104.754, 36.482, 19., 0.],
            [167.84, 25., -103.2, 21.0308, 11., 0.],
        ],
    );

    // Body
    band(OFF_ELBOW, 0x292039, LEATHER, [0., 471., -287.], [5., 515., -287.], 61., 68.93);
    band(OFF_ELBOW, 0xedaa4b, BRASS, [0., 469., -287.], [0., 486., -287.], 59.67, 68.51);

    // Demon Fist
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 58., ..form(OFF_HAND, 0xe2693e, SKIN) },
        &[
            [-59.84, 462.88, -295.8, 26.4, 31.68, 0.],
            [-31.68, 468.16, -302.84, 42.24, 38.72, 0.],
            [21.12, 468.16, -302.84, 45.76, 40.48, 0.],
            [58.08, 464.64, -299.32, 33.44, 33.44, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(OFF_HAND, 0xe2693e, SKIN) },
        &[
            [51.04, 471.68, -323.96, 20.592, 23.06304, 0.],
            [51.04, 441.76, -318.68, 20.592, 23.47488, 0.],
            [49.28, 420.7808, -304.8464, 19.97424, 19.97424, 0.],
            [45.76, 415.36, -281.72, 18.5328, 18.5328, 0.],
            [44., 424.16, -267.3232, 15.03216, 15.03216, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(OFF_HAND, 0xe2693e, SKIN) },
        &[
            [17.6, 471.68, -323.96, 19.36, 21.6832, 0.],
            [17.6, 441.76, -320.44, 19.36, 22.0704, 0.],
            [15.84, 419.3024, -306.2192, 18.7792, 18.7792, 0.],
            [12.32, 413.6, -281.72, 17.424, 17.424, 0.],
            [10.56, 424.16, -265.8096, 14.1328, 14.1328, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(OFF_HAND, 0xe2693e, SKIN) },
        &[
            [-15.84, 471.68, -323.96, 18.128, 20.30336, 0.],
            [-15.84, 441.76, -318.68, 18.128, 20.66592, 0.],
            [-17.6, 420.7808, -304.8464, 17.58416, 17.58416, 0.],
            [-21.12, 415.36, -281.72, 16.3152, 16.3152, 0.],
            [-22.88, 424.16, -267.3232, 13.23344, 13.23344, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(OFF_HAND, 0xc65333, SKIN) },
        &[
            [-49.28, 471.68, -323.96, 16.896, 18.92352, 0.],
            [-49.28, 441.76, -316.92, 16.896, 19.26144, 0.],
            [-51.04, 422.2592, -303.4736, 16.38912, 16.38912, 0.],
            [-54.56, 417.12, -281.72, 15.2064, 15.2064, 0.],
            [-56.32, 424.16, -268.8368, 12.33408, 12.33408, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, crease: 58., ..form(OFF_HAND, 0xfc8850, SKIN) },
        &[
            [3.52, 482.24, -271.16, 31.68, 31.68, 0.],
            [45.76, 468.16, -248.28, 28.16, 28.16, 0.],
            [63.36, 432.96, -248.28, 24.64, 24.64, 0.],
            [47.52, 404.8, -264.12, 22.88, 22.88, 0.],
            [21.12, 392.48, -302.84, 15.84, 15.84, 0.],
        ],
    );

    // Body
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 19., bevel: 0.28, ..form(OFF_ARM, 0x59677e, LACQUER) },
        &[
            [0., 686., -312.83, 105.86, 120.08, 0.],
            [0., 722., -304.22, 115.34, 127.98, 0.],
            [0., 742., -287., 101.12, 116.92, 0.],
            [0., 774., -287., 120.08, 135.88, 0.],
            [-23., 909., -261.17, 94.8, 107.44, 0.],
        ],
    );
    spike(OFF_ARM, 0xffe2ae, HORN, [0., 780., -361.62], [-15., 824., -419.02], [-89., 956., -479.29], 47., 6);

    // Tabi
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(KNEE, 0x887180, CLOTH) },
        &[[-11.84, 79., 81., 48.84, 51.7704, 0.], [-5.92, 105., 81., 53.724, 57.6312, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(KNEE, 0x887180, CLOTH) },
        &[[-9.472, 114., 81., 59.2, 62.752, 0.], [-15.392, 140., 81., 65.12, 69.856, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 55., ..form(KNEE, 0xc38c5d, CLOTH) },
        &[[-18.944, 149., 81., 69.56, 73.7336, 0.], [-13.024, 175., 81., 76.516, 82.0808, 0.]],
    );
    profile(
        Loft,
        Profile { sides: 9, steps: 1, crease: 54., ..form(FOOT, 0x30243a, LEATHER) },
        &[
            [-68.08, 27., 81., 26.64, 15., 0.],
            [-45.88, 35., 81., 54.76, 33., 0.],
            [0., 43., 81., 60.68, 41., 0.],
            [50.32, 34., 81., 56.24, 29., 0.],
            [99.16, 25., 81., 66.6, 24., 0.],
            [121.36, 23., 81., 57.72, 19., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 56., ..form(FOOT, 0x45364a, CLOTH) },
        &[
            [79.92, 25., 49.032, 20.3648, 19., 0.],
            [122.84, 25., 41.04, 23.68, 24., 0.],
            [170.2, 23., 38.2428, 20.128, 19., 0.],
            [178.2, 25., 41.04, 11.6032, 11., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 56., ..form(FOOT, 0x45364a, CLOTH) },
        &[
            [79.92, 25., 98.76, 36.9112, 19., 0.],
            [122.84, 25., 103.2, 42.92, 24., 0.],
            [159.84, 23., 104.754, 36.482, 19., 0.],
            [167.84, 25., 103.2, 21.0308, 11., 0.],
        ],
    );

    // Body
    band(ELBOW, 0x292039, LEATHER, [0., 471., 287.], [5., 515., 287.], 61., 68.93);
    band(ELBOW, 0xedaa4b, BRASS, [0., 469., 287.], [0., 486., 287.], 59.67, 68.51);
    band(ARM, 0x22324c, LACQUER, [0., 653., 287.], [0., 701., 287.], 108., 116.);
    band(ARM, 0xffe2ae, BONE, [0., 684., 287.], [0., 696., 287.], 111., 119.);

    // Demon Face
    spike(HEAD, 0xffc632, EMISSIVE, [199.11, 914., -22.27], [183.39, 927., -65.5], [117.89, 945., -103.49], 24.89, 6);
    spike(HEAD, 0x171323, HORN, [195.18, 935., -11.79], [159.81, 967., -58.95], [52.39, 982., -112.66], 22.27, 6);
    spike(HEAD, 0xb83b27, SKIN, [191.25, 896., -24.89], [153.26, 901., -79.91], [85.14, 920., -111.35], 22.27, 6);
    spike(HEAD, 0xad3723, SKIN, [68.11, 913., -69.43], [5.23, 921., -124.45], [-108.74, 976., -159.82], 36.68, 6);
    profile(
        Loft,
        Profile { sides: 7, ..form(HEAD, 0xffe2ae, HORN) },
        &[
            [81., 955., -56., 42., 48., 0.],
            [65., 1019., -98., 34., 32., 0.],
            [104., 1089., -136., 21., 23., 0.],
            [190., 1123., -147., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(HEAD, 0xffe2ae, BONE) },
        &[
            [187.32, 846., -53.71, 18.34, 19.65, 0.],
            [222.69, 873., -65.5, 17.03, 15.72, 0.],
            [234.48, 910., -70.74, 9.17, 11.79, 0.],
            [218.76, 932., -65.5, 1., 1., 0.],
        ],
    );
    spike(HEAD, 0xff5324, EMISSIVE, [36.67, 961., -32.75], [-31.45, 1020., -51.09], [-137.56, 1055., -55.02], 43., 6);
    spike(HEAD, 0xffc632, EMISSIVE, [199.11, 914., 22.27], [183.39, 927., 65.5], [117.89, 945., 103.49], 24.89, 6);
    spike(HEAD, 0x171323, HORN, [195.18, 935., 11.79], [159.81, 967., 58.95], [52.39, 982., 112.66], 22.27, 6);
    spike(HEAD, 0xb83b27, SKIN, [191.25, 896., 24.89], [153.26, 901., 79.91], [85.14, 920., 111.35], 22.27, 6);
    spike(HEAD, 0xad3723, SKIN, [68.11, 913., 69.43], [5.23, 921., 124.45], [-108.74, 976., 159.82], 36.68, 6);
    profile(
        Loft,
        Profile { sides: 7, ..form(HEAD, 0xffe2ae, HORN) },
        &[
            [81., 955., 56., 42., 48., 0.],
            [65., 1019., 98., 34., 32., 0.],
            [104., 1089., 136., 21., 23., 0.],
            [190., 1123., 147., 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(HEAD, 0xffe2ae, BONE) },
        &[
            [187.32, 846., 53.71, 18.34, 19.65, 0.],
            [222.69, 873., 65.5, 17.03, 15.72, 0.],
            [234.48, 910., 70.74, 9.17, 11.79, 0.],
            [218.76, 932., 65.5, 1., 1., 0.],
        ],
    );
    spike(HEAD, 0xff5324, EMISSIVE, [36.67, 961., 32.75], [-31.45, 1020., 51.09], [-137.56, 1055., 55.02], 43., 6);
    spike(HEAD, 0x802334, SKIN, [176.84, 951., 0.], [206.97, 913., 0.], [234.48, 890., 0.], 32.75, 6);

    // Demon Fist
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 58., ..form(HAND, 0xe2693e, SKIN) },
        &[
            [-59.84, 462.88, 295.8, 26.4, 31.68, 0.],
            [-31.68, 468.16, 302.84, 42.24, 38.72, 0.],
            [21.12, 468.16, 302.84, 45.76, 40.48, 0.],
            [58.08, 464.64, 299.32, 33.44, 33.44, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(HAND, 0xe2693e, SKIN) },
        &[
            [51.04, 471.68, 323.96, 20.592, 23.06304, 0.],
            [51.04, 441.76, 332.88, 20.592, 23.47488, 0.],
            [49.28, 408.8528, 315.9224, 19.97424, 19.97424, 0.],
            [45.76, 401.16, 281.72, 18.5328, 18.5328, 0.],
            [44., 424.16, 255.1112, 15.03216, 15.03216, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(HAND, 0xe2693e, SKIN) },
        &[
            [17.6, 471.68, 323.96, 19.36, 21.6832, 0.],
            [17.6, 441.76, 334.64, 19.36, 22.0704, 0.],
            [15.84, 407.3744, 317.2952, 18.7792, 18.7792, 0.],
            [12.32, 399.4, 281.72, 17.424, 17.424, 0.],
            [10.56, 424.16, 253.5976, 14.1328, 14.1328, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(HAND, 0xe2693e, SKIN) },
        &[
            [-15.84, 471.68, 323.96, 18.128, 20.30336, 0.],
            [-15.84, 441.76, 332.88, 18.128, 20.66592, 0.],
            [-17.6, 408.8528, 315.9224, 17.58416, 17.58416, 0.],
            [-21.12, 401.16, 281.72, 16.3152, 16.3152, 0.],
            [-22.88, 424.16, 255.1112, 13.23344, 13.23344, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 58., axis: [1., 0., 0.], ..form(HAND, 0xc65333, SKIN) },
        &[
            [-49.28, 471.68, 323.96, 16.896, 18.92352, 0.],
            [-49.28, 441.76, 331.12, 16.896, 19.26144, 0.],
            [-51.04, 410.3312, 314.5496, 16.38912, 16.38912, 0.],
            [-54.56, 402.92, 281.72, 15.2064, 15.2064, 0.],
            [-56.32, 424.16, 256.6248, 12.33408, 12.33408, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, crease: 58., ..form(HAND, 0xfc8850, SKIN) },
        &[
            [3.52, 482.24, 271.16, 31.68, 31.68, 0.],
            [45.76, 468.16, 248.28, 28.16, 28.16, 0.],
            [63.36, 432.96, 248.28, 24.64, 24.64, 0.],
            [47.52, 390.6, 264.12, 22.88, 22.88, 0.],
            [21.12, 378.28, 302.84, 15.84, 15.84, 0.],
        ],
    );

    // Weapon
    band(WEAPON, 0x79252a, LACQUER, [-196., 440., 287.], [105., 440., 287.], 23., 23.);
    band(WEAPON, 0xedaa4b, BRASS, [-201., 440., 287.], [-172., 440., 287.], 36., 36.);
    band(WEAPON, 0xedaa4b, BRASS, [90., 440., 287.], [120., 440., 287.], 59., 59.);
    profile(
        Blade,
        Profile { sides: 20, gloss: 0.94, crease: 12., axis: [0.352, 0.936, 0.], ..form(WEAPON, 0x65728a, STEEL) },
        &[
            [106.128, 440.704, 287., 36., 19., 0.],
            [145.44, 425.92, 287., 57., 29., 0.],
            [188.496, 409.728, 287., 94., 36., 0.],
            [244.656, 388.608, 287., 103., 39., 0.],
            [392.544, 332.992, 287., 111., 40., 0.],
            [526.392, 282.656, 287., 120., 38., 0.],
            [563.832, 268.576, 287., 117., 35., 0.],
            [581.616, 261.888, 287., 103., 31., 0.],
            [587.232, 259.776, 287., 89., 20., 0.],
        ],
    );
    profile(
        Loft,
        Profile { crease: 22., axis: [0.352, 0.936, 0.], bevel: 0.65, ..form(WEAPON, 0x27293e, STEEL) },
        &[
            [140.448, 469.464, 287., 14., 24., 0.],
            [229.064, 486.352, 287., 23., 38., 0.],
            [433.248, 429.864, 287., 22., 43., 0.],
            [572.952, 383.736, 287., 21., 41., 0.],
            [605., 361., 287., 14., 31., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, crease: 25., axis: [0.352, 0.936, 0.], ..form(WEAPON, 0xd5f6ff, STEEL) },
        &[
            [94.59648, 410.04064, 284.986, 3.276, 3., 0.],
            [127.18176, 377.36968, 283.926, 5.187, 3., 0.],
            [158.38592, 329.66256, 283.184, 8.554, 3., 0.],
            [211.66304, 300.87672, 282.866, 9.373, 3., 0.],
            [356.98848, 238.44664, 282.76, 10.101, 3., 0.],
            [487.9536, 180.4448, 282.972, 10.92, 3., 0.],
            [526.35456, 168.92008, 283.29, 10.647, 3., 0.],
            [548.62304, 174.15672, 283.714, 9.373, 3., 0.],
            [558.72352, 183.96936, 284.88, 8.099, 3., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 5, crease: 25., axis: [0.352, 0.936, 0.], ..form(WEAPON, 0xd5f6ff, STEEL) },
        &[
            [94.59648, 410.04064, 289.014, 3.276, 3., 0.],
            [127.18176, 377.36968, 290.074, 5.187, 3., 0.],
            [158.38592, 329.66256, 290.816, 8.554, 3., 0.],
            [211.66304, 300.87672, 291.134, 9.373, 3., 0.],
            [356.98848, 238.44664, 291.24, 10.101, 3., 0.],
            [487.9536, 180.4448, 291.028, 10.92, 3., 0.],
            [526.35456, 168.92008, 290.71, 10.647, 3., 0.],
            [548.62304, 174.15672, 290.286, 9.373, 3., 0.],
            [558.72352, 183.96936, 289.12, 8.099, 3., 0.],
        ],
    );
    band(WEAPON, 0xedaa4b, BRASS, [244.63776, 476.62768, 242.], [244.63776, 476.62768, 332.], 13., 13.);
    band(WEAPON, 0xedaa4b, BRASS, [404.4768, 427.2224, 242.], [404.4768, 427.2224, 332.], 13., 13.);
    band(WEAPON, 0xedaa4b, BRASS, [562.4016, 378.4088, 242.], [562.4016, 378.4088, 332.], 13., 13.);

    // Train
    profile(
        Ribbon,
        Profile {
            sides: 6,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.09, 0.29, 20.], [0.3, 0.5, 21.], [0.51, 0.71, 22.]],
            pleats: 3.,
            amplitude: 0.006,
            ..form(19, 0xaf1733, CLOTH)
        },
        &[
            [-36., 807., 0., 47., 20., 0.],
            [-134., 806., 0., 49., 21., 0.],
            [-226., 748., 28., 58., 25., 0.],
            [-328., 702., 19., 51., 23., 0.],
            [-439., 696., -14., 40., 15., 0.],
            [-524., 740., -43., 7., 5., 0.],
        ],
    );
    append(m, finish());
}

#[rustfmt::skip]
fn caster(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[6].at = [0., 0.08499997854232788, 0.147];
    r.bones[10].at = [0.58, 0., 0.];
    r.bones[11].at = [0., 0.08499997854232788, -0.147];
    r.bones[14].at = [0., 0., 0.056];
    r.bones[17].at = [0., 0., -0.056];
    r.joint("train1", 4, [-0.091, -0.08200000000000007, 0.]);
    r.bones[22].flex = Some([1., 0.93, 1.]);
    r.joint("train2", 22, [-0.026999999999999996, -0.17399999999999993, 0.]);
    r.bones[23].flex = Some([2., 0.93, 1.]);
    r.joint("train3", 23, [-0.04200000000000001, -0.18700000000000006, 0.006]);
    r.bones[24].flex = Some([3., 0.93, 1.]);
    m.rig.palette.extend([4, 22, 23, 24, 5]);
    rig::begin_mesh();

    // Body
    profile(
        Loft,
        Profile {
            sides: 12,
            crease: 29.,
            joints: &[[0.06, 0.32, 1.], [0.34, 0.56, 2.], [0.74, 0.95, 3.]],
            bevel: 0.22,
            ..form(HIPS, 0x49b4b0, CLOTH)
        },
        &[
            [0., 484., 0., 63., 48., 0.],
            [0., 526., 0., 88., 62., 0.],
            [0., 583., 0., 84., 68.88, 0.],
            [-7., 633., 0., 89.88, 63.08, 0.],
            [2.32, 695., 0., 110., 78.02, 0.],
            [8., 752., 0., 141.12, 83., 0.],
            [4.08, 783., 0., 152.88, 69.72, 0.],
            [-8., 817., 0., 105.84, 56.44, 0.],
            [8., 853., 0., 46., 41.4, 0.],
            [14., 884., 0., 37.72, 37.26, 0.],
        ],
    );
    band(HIPS, 0x11263c, CLOTH, [0., 534., 0.], [0., 582., 0.], 90., 66.);
    band(HIPS, 0xedaa4b, BRASS, [0., 550., 0.], [0., 559., 0.], 92., 68.);
    profile(
        Loft,
        Profile {
            sides: 9,
            joints: &[[0., 0.15, 14.], [0.34, 0.555, 15.], [0.742, 0.91, 16.]],
            bevel: 0.22,
            ..form(CHEST, 0x49b4b0, CLOTH)
        },
        &[
            [0., 806., -126.42, 26., 32., 0.],
            [0., 773., -147., 52., 62., 0.],
            [-8., 722., -147., 39., 51., 0.],
            [12., 665., -147., 34., 46., 0.],
            [-12., 602., -147., 26., 36., 0.],
            [8., 563., -147., 35., 42., 0.],
            [6., 511., -147., 30., 33., 0.],
            [0., 465., -147., 18., 21., 0.],
            [0., 438., -147., 28., 37., 0.],
            [9., 410., -147., 22., 27., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.43, ..form(OFF_ELBOW, 0x11263c, LACQUER) },
        &[
            [0., 469., -147., 22., 25., 0.],
            [4., 525., -147., 34., 40., 0.],
            [3., 570., -147., 40., 46., 0.],
            [-16., 596., -147., 29., 37., 0.],
        ],
    );
    band(OFF_ELBOW, 0xedaa4b, BRASS, [0., 469., -147.], [0., 486., -147.], 27., 31.);
    profile(
        Ribbon,
        Profile {
            sides: 7,
            gloss: 0.24,
            crease: 37.,
            axis: [0., 1., 0.],
            pleats: 3.,
            amplitude: 0.009,
            ..form(OFF_ELBOW, 0x49b4b0, CLOTH)
        },
        &[
            [0., 547., -147., 58., 33., 0.],
            [-73., 562., -182.28, 89., 42., 0.],
            [-182., 553., -213.15, 126., 41., 0.],
            [-305., 421., -223.44, 51., 12., 0.],
        ],
    );
    profile(
        Ribbon,
        Profile {
            sides: 6,
            gloss: 0.24,
            crease: 37.,
            axis: [0., 1., 0.],
            pleats: 2.,
            amplitude: 0.007,
            ..form(OFF_ELBOW, 0x11263c, CLOTH)
        },
        &[
            [9., 515., -147., 34., 15., 0.],
            [-71., 516., -194.04, 57., 26., 0.],
            [-167., 495., -223.44, 48., 22., 0.],
            [-305., 421., -223.44, 46., 9., 0.],
        ],
    );
    profile(
        Loft,
        Profile {
            sides: 9,
            joints: &[[0., 0.15, 11.], [0.34, 0.555, 12.], [0.742, 0.91, 13.]],
            bevel: 0.22,
            ..form(CHEST, 0x49b4b0, CLOTH)
        },
        &[
            [0., 806., 126.42, 26., 32., 0.],
            [0., 773., 147., 52., 62., 0.],
            [-8., 722., 147., 39., 51., 0.],
            [12., 665., 147., 34., 46., 0.],
            [-12., 602., 147., 26., 36., 0.],
            [8., 563., 147., 35., 42., 0.],
            [6., 511., 147., 30., 33., 0.],
            [0., 465., 147., 18., 21., 0.],
            [0., 438., 147., 28., 37., 0.],
            [9., 410., 147., 22., 27., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.43, ..form(ELBOW, 0x11263c, LACQUER) },
        &[
            [0., 469., 147., 22., 25., 0.],
            [4., 525., 147., 34., 40., 0.],
            [3., 570., 147., 40., 46., 0.],
            [-16., 596., 147., 29., 37., 0.],
        ],
    );
    band(ELBOW, 0xedaa4b, BRASS, [0., 469., 147.], [0., 486., 147.], 27., 31.);
    profile(
        Ribbon,
        Profile {
            sides: 7,
            gloss: 0.24,
            crease: 37.,
            axis: [0., 1., 0.],
            pleats: 3.,
            amplitude: 0.009,
            ..form(ELBOW, 0x49b4b0, CLOTH)
        },
        &[
            [0., 547., 147., 58., 33., 0.],
            [-73., 562., 182.28, 89., 42., 0.],
            [-182., 553., 213.15, 126., 41., 0.],
            [-305., 485., 223.44, 51., 12., 0.],
        ],
    );
    profile(
        Ribbon,
        Profile {
            sides: 6,
            gloss: 0.24,
            crease: 37.,
            axis: [0., 1., 0.],
            pleats: 2.,
            amplitude: 0.007,
            ..form(ELBOW, 0x11263c, CLOTH)
        },
        &[
            [9., 515., 147., 34., 15., 0.],
            [-71., 516., 194.04, 57., 26., 0.],
            [-167., 495., 223.44, 48., 22., 0.],
            [-305., 485., 223.44, 46., 9., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 24, steps: 3, joints: &[[0.12, 0.78, 0.]], pleats: 8., amplitude: 0.102, ..form(23, 0x11263c, CLOTH) },
        &[
            [-47., 53., 0., 174., 136., 0.22],
            [-56., 140., 0., 147., 109., 0.],
            [-33., 342., 0., 124., 106., 0.],
            [0., 491., 0., 101., 84., 0.],
            [0., 547., 0., 83., 66., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 24, steps: 1, pleats: 8., amplitude: 0.102, ..form(23, 0xedaa4b, BRASS) },
        &[[-47., 52., 0., 176., 138., 0.], [-48., 67., 0., 174., 134., 0.]],
    );
    profile(
        Ribbon,
        Profile {
            sides: 8,
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            axis: [1., 0., 0.],
            joints: &[[0.12, 0.78, 0.]],
            pleats: 3.,
            amplitude: 0.006,
            ..form(23, 0x49b4b0, CLOTH)
        },
        &[
            [-171., 94., -151., 18., 12., 0.],
            [-155., 147., -146., 98., 16., 0.],
            [-34., 360., -105., 85., 13., 0.],
            [0., 538., -82., 44., 17., 0.],
        ],
    );
    spike(23, 0x80ffe1, EMISSIVE, [-34., 248., -146.], [-59., 168., -157.], [-127., 87., -157.], 13., 6);
    profile(
        Ribbon,
        Profile {
            sides: 8,
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            axis: [1., 0., 0.],
            joints: &[[0.12, 0.78, 0.]],
            pleats: 3.,
            amplitude: 0.006,
            ..form(23, 0x49b4b0, CLOTH)
        },
        &[
            [-171., 19., 151., 18., 12., 0.],
            [-79., 147., 146., 98., 16., 0.],
            [-34., 360., 105., 85., 13., 0.],
            [0., 538., 82., 44., 17., 0.],
        ],
    );
    spike(23, 0x80ffe1, EMISSIVE, [-34., 248., 146.], [-59., 168., 157.], [-127., 87., 157.], 13., 6);
    profile(
        Ribbon,
        Profile {
            sides: 7,
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.12, 0.78, 0.]],
            pleats: 3.,
            amplitude: 0.005,
            ..form(23, 0x49b4b0, CLOTH)
        },
        &[
            [103., 72., -43., 87., 17., -0.62],
            [84., 233., -19., 66., 13., -0.43],
            [89., 390., 12., 56., 21., 0.18],
            [70., 544., 21., 48., 12., 0.25],
        ],
    );
    profile(
        Loft,
        form(CHEST, 0x11263c, CLOTH),
        &[
            [0., 795., -88., 21., 16., 0.],
            [87., 757., -71., 20., 12., 0.],
            [94., 725., -30., 18., 11., 0.],
            [81.4, 682., 0., 13., 9., 0.],
        ],
    );
    profile(
        Loft,
        form(CHEST, 0x11263c, CLOTH),
        &[[0., 795., 88., 21., 16., 0.], [87., 757., 71., 20., 12., 0.], [94., 725., 30., 18., 11., 0.], [81.4, 682., 0., 13., 9., 0.]],
    );
    spike(CHEST, 0x80ffe1, EMISSIVE, [97., 726., 0.], [97.8, 701., 0.], [77., 656., 0.], 18., 6);

    // Face
    profile(
        Loft,
        Profile { crease: 24., bevel: 0.36, ..form(HEAD, 0x171323, MASK) },
        &[
            [33., 849., 0., 24., 37., 0.],
            [21., 875., 0., 45., 52., 0.],
            [9., 908., 0., 58., 62., 0.],
            [0., 936., 0., 62., 66., 0.],
            [-9., 975., 0., 54., 54., 0.],
            [-10., 997., 0., 17., 24., 0.],
        ],
    );
    profile(
        Shell,
        Profile { sides: 8, steps: 1, gloss: 0.24, crease: 18., thickness: 0.007, arc: 2.85, ..form(HEAD, 0xffe2ae, MASK) },
        &[[37., 843., 0., 21., 39., 0.], [32., 869., 0., 52., 61., 0.], [22., 887., 0., 60., 66., 0.], [10., 901., 0., 61., 63., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, crease: 17., axis: [0., 1., 0.], ..form(HEAD, 0xffe2ae, MASK) },
        &[
            [73., 901., -9., 8., 7., 0.],
            [59., 894., -43., 14., 18., 0.],
            [23., 906., -64., 13., 21., 0.],
            [-12., 929., -79., 3., 3., 0.],
        ],
    );
    spike(HEAD, 0x80ffe1, EMISSIVE, [85., 913., -8.], [72., 920., -41.], [23., 938., -72.], 18., 6);
    spike(HEAD, 0x49b4b0, LACQUER, [73., 931., -4.], [49., 944., -40.], [3., 963., -92.], 13., 6);
    profile(
        Loft,
        Profile { sides: 5, steps: 1, crease: 17., axis: [0., 1., 0.], ..form(HEAD, 0xffe2ae, MASK) },
        &[[73., 901., 9., 8., 7., 0.], [59., 894., 43., 14., 18., 0.], [23., 906., 64., 13., 21., 0.], [-12., 929., 79., 3., 3., 0.]],
    );
    spike(HEAD, 0x80ffe1, EMISSIVE, [85., 913., 8.], [72., 920., 41.], [23., 938., 72.], 18., 6);
    spike(HEAD, 0x49b4b0, LACQUER, [73., 931., 4.], [49., 944., 40.], [3., 963., 92.], 13., 6);
    profile(
        Loft,
        Profile { sides: 20, steps: 1, pleats: 10., amplitude: 0.037, ..form(HEAD, 0xe3af60, CLOTH) },
        &[[-31., 997., 0., 266., 236., 0.], [-31., 1024., 0., 233., 199., 0.], [-46., 1131., 0., 28., 31., 0.]],
    );
    band(HEAD, 0xedaa4b, BRASS, [-31., 988., 0.], [-31., 999., 0.], 268., 238.);
    band(HEAD, 0xaf1733, CLOTH, [40., 998., -123.], [23., 816., -120.], 7., 7.);
    band(HEAD, 0xaf1733, CLOTH, [40., 998., 123.], [23., 816., 120.], 7., 7.);

    // Grip
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.47, ..form(HAND, 0xffe2ae, BONE) },
        &[
            [-32., 445., 149., 22., 19.36, 0.],
            [-15., 442., 159., 32., 28.16, 0.],
            [21., 437., 156., 31., 27.28, 0.],
            [35., 431., 150., 19., 16.72, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [1., 0., 0.], bevel: 0.38, ..form(HAND, 0xffe2ae, BONE) },
        &[
            [28., 449., 170., 11., 9.68, 0.],
            [28., 422., 174., 11., 9.68, 0.],
            [24., 411., 151., 10.23, 9.0024, 0.],
            [22., 424., 133., 8.14, 7.1632, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [1., 0., 0.], bevel: 0.38, ..form(HAND, 0xffe2ae, BONE) },
        &[
            [10., 449., 170., 10.3, 9.064, 0.],
            [10., 422., 172., 10.3, 9.064, 0.],
            [6., 411., 151., 9.579, 8.42952, 0.],
            [4., 424., 133., 7.622, 6.70736, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [1., 0., 0.], bevel: 0.38, ..form(HAND, 0xffe2ae, BONE) },
        &[
            [-8., 449., 170., 9.6, 8.448, 0.],
            [-8., 422., 170., 9.6, 8.448, 0.],
            [-12., 411., 151., 8.928, 7.85664, 0.],
            [-14., 424., 133., 7.104, 6.25152, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [1., 0., 0.], bevel: 0.38, ..form(HAND, 0xffe2ae, BONE) },
        &[
            [-26., 449., 170., 8.9, 7.832, 0.],
            [-26., 422., 168., 8.9, 7.832, 0.],
            [-30., 411., 151., 8.277, 7.28376, 0.],
            [-32., 424., 133., 6.586, 5.79568, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(HAND, 0xffe2ae, BONE) },
        &[
            [-9., 464., 141., 16., 14.08, 0.],
            [19., 469., 135., 15., 13.2, 0.],
            [35., 448., 129., 14., 12.32, 0.],
            [24., 426., 129., 10., 8.8, 0.],
        ],
    );

    // Weapon
    band(WEAPON, 0x171323, LACQUER, [-397., 440., 147.], [421., 440., 147.], 16., 16.);
    band(WEAPON, 0xedaa4b, BRASS, [-46., 440., 147.], [-78., 440., 147.], 21., 21.);
    profile(
        Loft,
        Profile { sides: 6, ..form(WEAPON, 0xedaa4b, BRASS) },
        &[[438., 353., 147., 7., 7., 0.], [408., 312., 115., 10., 9., 0.], [452., 271., 147., 9., 8., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 6, ..form(WEAPON, 0xedaa4b, BRASS) },
        &[[438., 353., 147., 7., 7., 0.], [408., 312., 179., 10., 9., 0.], [452., 271., 147., 9., 8., 0.]],
    );
    band(WEAPON, 0xedaa4b, BRASS, [46., 440., 147.], [78., 440., 147.], 21., 21.);
    profile(
        Loft,
        Profile { sides: 6, ..form(WEAPON, 0xedaa4b, BRASS) },
        &[[438., 527., 147., 7., 7., 0.], [408., 568., 115., 10., 9., 0.], [452., 609., 147., 9., 8., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 6, ..form(WEAPON, 0xedaa4b, BRASS) },
        &[[438., 527., 147., 7., 7., 0.], [408., 568., 179., 10., 9., 0.], [452., 609., 147., 9., 8., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.51, ..form(OFF_HAND, 0xffe2ae, BONE) },
        &[[0., 454., -147., 19., 18., 0.], [6., 427., -147., 36., 22., 0.], [12., 405., -147., 33., 15., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 6, ..form(OFF_HAND, 0xffe2ae, BONE) },
        &[
            [11., 419., -171., 10., 11., 0.],
            [19., 389., -171., 9., 10., 0.],
            [24., 356., -171., 8., 9., 0.],
            [19., 333., -171., 5., 6., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, ..form(OFF_HAND, 0xffe2ae, BONE) },
        &[
            [11., 419., -155., 10., 11., 0.],
            [19., 392., -155., 9., 10., 0.],
            [24., 356., -155., 8., 9., 0.],
            [19., 327., -155., 5., 6., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, ..form(OFF_HAND, 0xffe2ae, BONE) },
        &[
            [11., 419., -139., 10., 11., 0.],
            [19., 395., -139., 9., 10., 0.],
            [41., 386., -139., 8., 9., 0.],
            [46., 415., -139., 5., 6., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, ..form(OFF_HAND, 0xffe2ae, BONE) },
        &[
            [11., 419., -123., 10., 11., 0.],
            [19., 398., -123., 9., 10., 0.],
            [41., 386., -123., 8., 9., 0.],
            [46., 415., -123., 5., 6., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, ..form(OFF_HAND, 0xffe2ae, BONE) },
        &[[12., 441., -163., 15., 16., 0.], [38., 431., -160., 12., 14., 0.], [52., 409., -135., 8., 8., 0.]],
    );
    band(WEAPON, 0xedaa4b, BRASS, [343., 440., 147.], [438., 440., 147.], 18., 18.);
    profile(
        Loft,
        form(WEAPON, 0xedaa4b, BRASS),
        &[
            [412., 440., 147., 12., 18., 0.],
            [448., 342., 147., 16., 18., 0.],
            [542., 357., 147., 11., 10., 0.],
            [579., 440., 147., 8., 8., 0.],
        ],
    );
    profile(
        Loft,
        form(WEAPON, 0xedaa4b, BRASS),
        &[
            [412., 440., 147., 12., 18., 0.],
            [448., 538., 147., 16., 18., 0.],
            [542., 523., 147., 11., 10., 0.],
            [579., 440., 147., 8., 8., 0.],
        ],
    );
    spike(WEAPON, 0x80ffe1, EMISSIVE, [444., 440., 147.], [496., 440., 147.], [557., 440., 147.], 31., 6);
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0x822732, LACQUER) },
        &[
            [11.809271398, 765.3736572484, -114.1619939693, 6., 6., 0.],
            [11.809271398, 784.3736572484, -114.1619939693, 18., 18., 0.],
            [11.809271398, 803.3736572484, -114.1619939693, 5., 5., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0x822732, LACQUER) },
        &[
            [39.13527388181, 749.1391293084, -105.4323575088, 6., 6., 0.],
            [39.13527388181, 768.1391293084, -105.4323575088, 18., 18., 0.],
            [39.13527388181, 787.1391293084, -105.4323575088, 5., 5., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0xedaa4b, LACQUER) },
        &[
            [63.19300162952, 720.4302570851, -87.89782775793, 6., 6., 0.],
            [63.19300162952, 739.4302570851, -87.89782775793, 18., 18., 0.],
            [63.19300162952, 758.4302570851, -87.89782775793, 5., 5., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0x822732, LACQUER) },
        &[
            [81.97333969169, 688.6369863532, -63.02275273107, 6., 6., 0.],
            [81.97333969169, 707.6369863532, -63.02275273107, 18., 18., 0.],
            [81.97333969169, 726.6369863532, -63.02275273107, 5., 5., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0x822732, LACQUER) },
        &[
            [93.90789980024, 664.1580916047, -32.88450588706, 6., 6., 0.],
            [93.90789980024, 683.1580916047, -32.88450588706, 18., 18., 0.],
            [93.90789980024, 702.1580916047, -32.88450588706, 5., 5., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0xedaa4b, LACQUER) },
        &[[98., 655., 0., 6., 6., 0.], [98., 674., 0., 18., 18., 0.], [98., 693., 0., 5., 5., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0x822732, LACQUER) },
        &[
            [93.90789980024, 664.1580916047, 32.88450588706, 6., 6., 0.],
            [93.90789980024, 683.1580916047, 32.88450588706, 18., 18., 0.],
            [93.90789980024, 702.1580916047, 32.88450588706, 5., 5., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0x822732, LACQUER) },
        &[
            [81.97333969169, 688.6369863532, 63.02275273107, 6., 6., 0.],
            [81.97333969169, 707.6369863532, 63.02275273107, 18., 18., 0.],
            [81.97333969169, 726.6369863532, 63.02275273107, 5., 5., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0xedaa4b, LACQUER) },
        &[
            [63.19300162952, 720.4302570851, 87.89782775793, 6., 6., 0.],
            [63.19300162952, 739.4302570851, 87.89782775793, 18., 18., 0.],
            [63.19300162952, 758.4302570851, 87.89782775793, 5., 5., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0x822732, LACQUER) },
        &[
            [39.13527388181, 749.1391293084, 105.4323575088, 6., 6., 0.],
            [39.13527388181, 768.1391293084, 105.4323575088, 18., 18., 0.],
            [39.13527388181, 787.1391293084, 105.4323575088, 5., 5., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(CHEST, 0x822732, LACQUER) },
        &[
            [11.809271398, 765.3736572484, 114.1619939693, 6., 6., 0.],
            [11.809271398, 784.3736572484, 114.1619939693, 18., 18., 0.],
            [11.809271398, 803.3736572484, 114.1619939693, 5., 5., 0.],
        ],
    );

    // Train
    profile(
        Ribbon,
        Profile {
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.09, 0.29, 20.], [0.3, 0.5, 21.], [0.51, 0.71, 22.]],
            pleats: 3.,
            amplitude: 0.006,
            ..form(19, 0x49b4b0, CLOTH)
        },
        &[
            [-36., 807., 0., 72., 21., 0.],
            [-127., 725., 0., 103., 40., 0.],
            [-154., 551., 0., 135., 42., 0.],
            [-196., 364., 6., 154., 51., 0.],
            [-252., 199., 19., 142., 49., 0.],
            [-368., 85., 63., 71., 16., 0.],
        ],
    );
    append(m, finish());
}

#[rustfmt::skip]
fn archer(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[6].at = [0., 0.08499997854232788, 0.116];
    r.bones[10].at = [0.378, 0.037, -0.017];
    r.bones[11].at = [0., 0.08499997854232788, -0.116];
    r.bones[14].at = [0., 0., 0.056];
    r.bones[17].at = [0., 0., -0.056];
    r.joint("train1", 4, [-0.098, -0.0010000000000000009, 0.]);
    r.bones[22].flex = Some([1., 0.93, 1.]);
    r.joint("train2", 22, [-0.092, -0.05800000000000005, 0.028]);
    r.bones[23].flex = Some([2., 0.93, 1.]);
    r.joint("train3", 23, [-0.10200000000000001, -0.04600000000000004, -0.009000000000000001]);
    r.bones[24].flex = Some([3., 0.93, 1.]);
    m.rig.palette.extend([4, 22, 23, 24]);
    rig::begin_mesh();

    // Body
    profile(
        Loft,
        Profile {
            sides: 12,
            crease: 29.,
            joints: &[[0.06, 0.32, 1.], [0.34, 0.56, 2.], [0.74, 0.95, 3.]],
            bevel: 0.22,
            ..form(HIPS, 0x71458b, CLOTH)
        },
        &[
            [0., 484., 0., 56.07, 42.72, 0.],
            [0., 526., 0., 78.32, 55.18, 0.],
            [0., 583., 0., 49., 40.18, 0.],
            [-7., 633., 0., 52.43, 46.36, 0.],
            [2.32, 695., 0., 76., 57.34, 0.],
            [8., 752., 0., 111.36, 61., 0.],
            [4.08, 783., 0., 120.64, 51.24, 0.],
            [-8., 817., 0., 83.52, 41.48, 0.],
            [8., 853., 0., 36., 32.4, 0.],
            [14., 884., 0., 29.52, 29.16, 0.],
        ],
    );
    band(HIPS, 0x191432, CLOTH, [0., 534., 0.], [0., 582., 0.], 80.1, 58.74);
    band(HIPS, 0xedaa4b, BRASS, [0., 550., 0.], [0., 559., 0.], 81.88, 60.52);
    profile(
        Loft,
        Profile {
            joints: &[[0., 0.185, 8.], [0.375, 0.625, 9.], [0.85, 1., 10.]],
            bevel: 0.22,
            pleats: 5.,
            amplitude: 0.048,
            ..form(HIPS, 0x191432, CLOTH)
        },
        &[
            [0., 542., -56., 41.4, 47.7, 0.],
            [6., 481., -56., 50.4, 63.9, 0.],
            [22., 401., -56., 45.9, 62.1, -0.14],
            [-2., 330., -56., 36., 45., 0.],
            [16., 282., -56., 33.3, 44.1, 0.],
            [-9., 238., -56., 36.9, 42.3, 0.],
            [-16., 195., -56., 35.1, 42.3, 0.],
            [0., 96., -56., 21.6, 24.3, 0.],
            [0., 39., -56., 22.5, 22.5, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.67, ..form(OFF_FOOT, 0x171323, LACQUER) },
        &[
            [-42.3, 26., -56., 29.7, 24., 0.],
            [0., 37., -56., 34.2, 38., 0.],
            [38.7, 33., -56., 29.7, 20., 0.],
            [70.2, 26., -56., 39.6, 24., 0.],
            [84.6, 17., -56., 36., 16., 0.],
            [108., 18., -56., 25.2, 11., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 19., ..form(OFF_KNEE, 0x59677e, STEEL) },
        &[
            [39.6, 229., -56., 8., 9., 0.],
            [44.1, 272., -56., 37.8, 20.7, 0.],
            [41.4, 310., -56., 32.4, 16.2, 0.],
            [54.9, 327., -56., 9., 7., 0.],
        ],
    );
    profile(
        Shell,
        Profile { sides: 8, gloss: 0.77, crease: 32., arc: 3.9, ..form(OFF_KNEE, 0x59677e, STEEL) },
        &[
            [0., 73., -56., 23.4, 27.9, 0.],
            [-10., 170., -56., 35.1, 43.2, 0.],
            [-6., 240., -56., 38.7, 46.8, 0.],
            [9., 298., -56., 26.1, 41.4, 0.],
        ],
    );
    band(OFF_KNEE, 0xedaa4b, BRASS, [-10., 211., -56.], [-9., 226., -56.], 39.6, 48.6);
    profile(
        Loft,
        Profile {
            sides: 9,
            joints: &[[0., 0.15, 14.], [0.34, 0.555, 15.], [0.742, 0.91, 16.]],
            bevel: 0.22,
            ..form(CHEST, 0x71458b, CLOTH)
        },
        &[
            [0., 806., -99.76, 23.14, 28.48, 0.],
            [0., 773., -116., 46.28, 55.18, 0.],
            [-8., 722., -116., 34.71, 45.39, 0.],
            [12., 665., -116., 30.26, 40.94, 0.],
            [-12., 602., -116., 23.14, 32.04, 0.],
            [8., 563., -116., 31.15, 37.38, 0.],
            [6., 511., -116., 26.7, 29.37, 0.],
            [0., 465., -116., 16.02, 18.69, 0.],
            [0., 438., -116., 24.92, 32.93, 0.],
            [9., 410., -116., 19.58, 24.03, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.43, ..form(OFF_ELBOW, 0x191432, LACQUER) },
        &[
            [0., 469., -116., 19.58, 22.25, 0.],
            [4., 525., -116., 30.26, 35.6, 0.],
            [3., 570., -116., 35.6, 40.94, 0.],
            [-16., 596., -116., 25.81, 32.93, 0.],
        ],
    );
    band(OFF_ELBOW, 0xedaa4b, BRASS, [0., 469., -116.], [0., 486., -116.], 24.03, 27.59);
    profile(
        Loft,
        Profile { sides: 12, pleats: 4., amplitude: 0.107, ..form(OFF_ARM, 0x71458b, CLOTH) },
        &[
            [0., 798., -92.8, 36., 51., 0.],
            [-8., 756., -116., 63., 72., 0.],
            [-46., 681., -131.08, 77., 93., -0.23],
            [-11., 628., -116., 36., 44., 0.],
        ],
    );
    profile(
        Loft,
        Profile {
            joints: &[[0., 0.185, 5.], [0.375, 0.625, 6.], [0.85, 1., 7.]],
            bevel: 0.22,
            pleats: 5.,
            amplitude: 0.048,
            ..form(HIPS, 0x191432, CLOTH)
        },
        &[
            [0., 542., 56., 41.4, 47.7, 0.],
            [6., 481., 56., 50.4, 63.9, 0.],
            [22., 401., 56., 45.9, 62.1, 0.14],
            [-2., 330., 56., 36., 45., 0.],
            [16., 282., 56., 33.3, 44.1, 0.],
            [-9., 238., 56., 36.9, 42.3, 0.],
            [-16., 195., 56., 35.1, 42.3, 0.],
            [0., 96., 56., 21.6, 24.3, 0.],
            [0., 39., 56., 22.5, 22.5, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.67, ..form(FOOT, 0x171323, LACQUER) },
        &[
            [-42.3, 26., 56., 29.7, 24., 0.],
            [0., 37., 56., 34.2, 38., 0.],
            [38.7, 33., 56., 29.7, 20., 0.],
            [70.2, 26., 56., 39.6, 24., 0.],
            [84.6, 17., 56., 36., 16., 0.],
            [108., 18., 56., 25.2, 11., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 19., ..form(KNEE, 0x59677e, STEEL) },
        &[
            [39.6, 229., 56., 8., 9., 0.],
            [44.1, 272., 56., 37.8, 20.7, 0.],
            [41.4, 310., 56., 32.4, 16.2, 0.],
            [54.9, 327., 56., 9., 7., 0.],
        ],
    );
    profile(
        Shell,
        Profile { sides: 8, gloss: 0.77, crease: 32., arc: 3.9, ..form(KNEE, 0x59677e, STEEL) },
        &[
            [0., 73., 56., 23.4, 27.9, 0.],
            [-10., 170., 56., 35.1, 43.2, 0.],
            [-6., 240., 56., 38.7, 46.8, 0.],
            [9., 298., 56., 26.1, 41.4, 0.],
        ],
    );
    band(KNEE, 0xedaa4b, BRASS, [-10., 211., 56.], [-9., 226., 56.], 39.6, 48.6);
    profile(
        Loft,
        Profile {
            sides: 9,
            joints: &[[0., 0.15, 11.], [0.34, 0.555, 12.], [0.742, 0.91, 13.]],
            bevel: 0.22,
            ..form(CHEST, 0x71458b, CLOTH)
        },
        &[
            [0., 806., 99.76, 23.14, 28.48, 0.],
            [0., 773., 116., 46.28, 55.18, 0.],
            [-8., 722., 116., 34.71, 45.39, 0.],
            [12., 665., 116., 30.26, 40.94, 0.],
            [-12., 602., 116., 23.14, 32.04, 0.],
            [8., 563., 116., 31.15, 37.38, 0.],
            [6., 511., 116., 26.7, 29.37, 0.],
            [0., 465., 116., 16.02, 18.69, 0.],
            [0., 438., 116., 24.92, 32.93, 0.],
            [9., 410., 116., 19.58, 24.03, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.43, ..form(ELBOW, 0x191432, LACQUER) },
        &[
            [0., 469., 116., 19.58, 22.25, 0.],
            [4., 525., 116., 30.26, 35.6, 0.],
            [3., 570., 116., 35.6, 40.94, 0.],
            [-16., 596., 116., 25.81, 32.93, 0.],
        ],
    );
    band(ELBOW, 0xedaa4b, BRASS, [0., 469., 116.], [0., 486., 116.], 24.03, 27.59);
    profile(
        Loft,
        Profile { sides: 9, joints: &[[0.77, 1., 12.]], ..form(ARM, 0xb86749, SKIN) },
        &[
            [1., 751., 116., 45., 54., 0.],
            [19., 689., 116., 34., 45., 0.],
            [14., 653., 116., 32., 41., 0.],
            [-19., 604., 116., 28., 32., 0.],
        ],
    );
    profile(
        Shell,
        Profile {
            sides: 7,
            gloss: 0.24,
            crease: 32.,
            axis: [1., 0., 0.],
            thickness: 0.007,
            arc: 3.55,
            ..form(ELBOW, 0x385873, LACQUER)
        },
        &[
            [-34., 627., 116., 16., 21., 0.],
            [-8., 587., 116., 52., 42., 0.],
            [8., 531., 116., 41., 36., 0.],
            [3., 477., 116., 27., 28., 0.],
        ],
    );
    profile(
        Loft,
        form(CHEST, 0x191432, CLOTH),
        &[
            [0., 795., -88., 21., 16., 0.],
            [78.31, 757., -71., 20., 12., 0.],
            [84.54, 725., -30., 18., 11., 0.],
            [72.71, 682., 0., 13., 9., 0.],
        ],
    );
    profile(
        Loft,
        form(CHEST, 0x191432, CLOTH),
        &[
            [0., 795., 88., 21., 16., 0.],
            [78.31, 757., 71., 20., 12., 0.],
            [84.54, 725., 30., 18., 11., 0.],
            [72.71, 682., 0., 13., 9., 0.],
        ],
    );
    spike(CHEST, 0xffcd78, EMISSIVE, [87.21, 726., 0.], [87.57, 701., 0.], [68.53, 656., 0.], 18., 6);

    // Face
    profile(
        Loft,
        Profile { crease: 24., bevel: 0.36, ..form(HEAD, 0x171323, MASK) },
        &[
            [33., 849., 0., 24., 37., 0.],
            [21., 875., 0., 45., 52., 0.],
            [9., 908., 0., 58., 62., 0.],
            [0., 936., 0., 62., 66., 0.],
            [-9., 975., 0., 54., 54., 0.],
            [-10., 997., 0., 17., 24., 0.],
        ],
    );
    profile(
        Shell,
        Profile { sides: 8, steps: 1, gloss: 0.24, crease: 18., thickness: 0.007, arc: 2.85, ..form(HEAD, 0xffe2ae, MASK) },
        &[[37., 843., 0., 21., 39., 0.], [32., 869., 0., 52., 61., 0.], [22., 887., 0., 60., 66., 0.], [10., 901., 0., 61., 63., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, crease: 17., axis: [0., 1., 0.], ..form(HEAD, 0xffe2ae, MASK) },
        &[
            [73., 901., -9., 8., 7., 0.],
            [59., 894., -43., 14., 18., 0.],
            [23., 906., -64., 13., 21., 0.],
            [-12., 929., -79., 3., 3., 0.],
        ],
    );
    spike(HEAD, 0xffcd78, EMISSIVE, [85., 913., -8.], [72., 920., -41.], [23., 938., -72.], 18., 6);
    spike(HEAD, 0x71458b, LACQUER, [73., 931., -4.], [49., 944., -40.], [3., 963., -92.], 13., 6);
    profile(
        Loft,
        Profile { sides: 5, steps: 1, crease: 17., axis: [0., 1., 0.], ..form(HEAD, 0xffe2ae, MASK) },
        &[[73., 901., 9., 8., 7., 0.], [59., 894., 43., 14., 18., 0.], [23., 906., 64., 13., 21., 0.], [-12., 929., 79., 3., 3., 0.]],
    );
    spike(HEAD, 0xffcd78, EMISSIVE, [85., 913., 8.], [72., 920., 41.], [23., 938., 72.], 18., 6);
    spike(HEAD, 0x71458b, LACQUER, [73., 931., 4.], [49., 944., 40.], [3., 963., 92.], 13., 6);
    profile(
        Loft,
        Profile { sides: 7, bevel: 0.46, ..form(HEAD, 0xffe2ae, MASK) },
        &[[35., 889., 0., 46., 26., 0.], [75., 893., 0., 41., 31., 0.], [132., 883., 0., 26., 24., 0.], [157., 837., 0., 1., 1., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 12, steps: 3, ..form(HEAD, 0x71458b, CLOTH) },
        &[
            [-58., 854., 0., 82., 43., 0.],
            [-60., 916., 0., 83., 60., 0.],
            [-29., 963., 0., 81., 83., 0.],
            [-18., 993., 0., 71., 77., 0.],
            [-53., 1028., 0., 35., 40., 0.],
            [-92., 1042., 0., 8., 10., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, bevel: 0.18, ..form(HEAD, 0x71458b, CLOTH) },
        &[
            [-25., 954., 0., 88., 75., 0.],
            [-92., 1017., 0., 66., 64., 0.],
            [-171., 1032., 0., 41., 46., 0.],
            [-228., 980., 0., 9., 12., 0.],
        ],
    );
    spike(HEAD, 0xffcd78, HAIR, [-57., 999., 0.], [-164., 1112., 14.], [-297., 1155., 28.], 36., 6);

    // Grip
    band(HAND, 0x171323, LACQUER, [0., 371., 116.], [0., 509., 116.], 17., 17.);
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.47, ..form(HAND, 0xa76542, CLOTH) },
        &[
            [5., 408., 118., 22., 19.36, 0.],
            [2., 425., 128., 32., 28.16, 0.],
            [-3., 461., 125., 31., 27.28, 0.],
            [-9., 475., 119., 19., 16.72, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [0., 1., 0.], bevel: 0.38, ..form(HAND, 0xa76542, CLOTH) },
        &[
            [9., 468., 139., 11., 9.68, 0.],
            [-18., 468., 143., 11., 9.68, 0.],
            [-29., 464., 120., 10.23, 9.0024, 0.],
            [-16., 462., 102., 8.14, 7.1632, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [0., 1., 0.], bevel: 0.38, ..form(HAND, 0xa76542, CLOTH) },
        &[
            [9., 450., 139., 10.3, 9.064, 0.],
            [-18., 450., 141., 10.3, 9.064, 0.],
            [-29., 446., 120., 9.579, 8.42952, 0.],
            [-16., 444., 102., 7.622, 6.70736, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [0., 1., 0.], bevel: 0.38, ..form(HAND, 0xa76542, CLOTH) },
        &[
            [9., 432., 139., 9.6, 8.448, 0.],
            [-18., 432., 139., 9.6, 8.448, 0.],
            [-29., 428., 120., 8.928, 7.85664, 0.],
            [-16., 426., 102., 7.104, 6.25152, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [0., 1., 0.], bevel: 0.38, ..form(HAND, 0xa76542, CLOTH) },
        &[
            [9., 414., 139., 8.9, 7.832, 0.],
            [-18., 414., 137., 8.9, 7.832, 0.],
            [-29., 410., 120., 8.277, 7.28376, 0.],
            [-16., 408., 102., 6.586, 5.79568, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(HAND, 0xa76542, CLOTH) },
        &[
            [24., 431., 110., 16., 14.08, 0.],
            [29., 459., 104., 15., 13.2, 0.],
            [8., 475., 98., 14., 12.32, 0.],
            [-14., 464., 98., 10., 8.8, 0.],
        ],
    );

    // Weapon
    profile(
        Loft,
        Profile { sides: 6, axis: [0., 1., 0.], ..form(OFF_HAND, 0xad6743, CLOTH) },
        &[
            [0., 428., -116., 12., 11., 0.],
            [16., 424., -94., 11., 10., 0.],
            [43., 427., -83., 9., 9., 0.],
            [47., 432., -100., 7., 6., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, axis: [0., 1., 0.], ..form(OFF_HAND, 0xad6743, CLOTH) },
        &[
            [0., 452., -116., 12., 11., 0.],
            [16., 456., -94., 11., 10., 0.],
            [43., 453., -83., 9., 9., 0.],
            [47., 448., -100., 7., 6., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, ..form(OFF_HAND, 0xc78359, CLOTH) },
        &[[-14., 454., -116., 17., 15., 0.], [7., 473., -102., 14., 11., 0.], [35., 464., -96., 9., 10., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 6, ..form(OFF_HAND, 0x95523b, CLOTH) },
        &[[5., 426., -116., 11., 12., 0.], [20., 401., -116., 10., 10., 0.], [32., 415., -123., 8., 8., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 6, ..form(OFF_HAND, 0x95523b, CLOTH) },
        &[[5., 426., -99., 11., 12., 0.], [20., 401., -99., 10., 10., 0.], [32., 415., -106., 8., 8., 0.]],
    );
    profile(
        Loft,
        form(WEAPON, 0xb85029, LACQUER),
        &[
            [0., 440., 116., 13., 16., 0.],
            [54., 337., 116., 12., 23., 0.],
            [23., 222., 116., 16., 19., 0.],
            [-103., 108., 116., 11., 15., 0.],
            [-81., 33., 116., 5., 6., 0.],
        ],
    );
    band(WEAPON, 0xffe2ae, BONE, [-101., 93., 116.], [-1000. * bow_draw(), 440., 116.], 3., 3.);
    spike(WEAPON, 0xedaa4b, BRASS, [-103., 108., 116.], [-84., 38., 116.], [-16., -4., 116.], 16., 6);
    profile(
        Loft,
        form(WEAPON, 0xb85029, LACQUER),
        &[
            [0., 440., 116., 13., 16., 0.],
            [54., 543., 116., 12., 23., 0.],
            [23., 658., 116., 16., 19., 0.],
            [-103., 772., 116., 11., 15., 0.],
            [-81., 847., 116., 5., 6., 0.],
        ],
    );
    band(WEAPON, 0xffe2ae, BONE, [-101., 787., 116.], [-1000. * bow_draw(), 440., 116.], 3., 3.);
    spike(WEAPON, 0xedaa4b, BRASS, [-103., 772., 116.], [-84., 842., 116.], [-16., 884., 116.], 16., 6);
    band(WEAPON, 0xffe2ae, BONE, [-1000. * bow_draw(), 440., 116.], [281., 477., 99.], 6., 6.);
    spike(WEAPON, 0xff5324, EMISSIVE, [235., 477., 99.], [286., 477., 99.], [378., 477., 99.], 28., 6);
    spike(WEAPON, 0xaf1733, CLOTH, [-243., 440., 116.], [-190., 429., 116.], [-138., 449., 116.], 12., 6);
    band(WEAPON, 0xedaa4b, BRASS, [18., 400., 116.], [36., 366., 116.], 20., 20.);
    spike(WEAPON, 0xaf1733, CLOTH, [-243., 440., 116.], [-190., 471., 116.], [-138., 449., 116.], 12., 6);
    band(WEAPON, 0xedaa4b, BRASS, [18., 480., 116.], [36., 514., 116.], 20., 20.);
    profile(Loft, form(CHEST, 0x171323, LACQUER), &[[-75., 589., -47., 32., 22., 0.], [-123., 792., -71., 47., 36., 0.]]);
    band(CHEST, 0xedaa4b, BRASS, [-110., 762., -94.], [-267., 909., -94.], 6., 6.);
    spike(CHEST, 0xaf1733, CLOTH, [-227., 836., -94.], [-267., 909., -94.], [-299., 952., -94.], 21., 6);
    band(CHEST, 0xedaa4b, BRASS, [-110., 762., -70.], [-219., 943., -70.], 6., 6.);
    spike(CHEST, 0xaf1733, CLOTH, [-179., 870., -70.], [-219., 943., -70.], [-251., 986., -70.], 21., 6);
    band(CHEST, 0xedaa4b, BRASS, [-110., 762., -46.], [-171., 977., -46.], 6., 6.);
    spike(CHEST, 0xaf1733, CLOTH, [-131., 904., -46.], [-171., 977., -46.], [-203., 1020., -46.], 21., 6);

    // Train
    profile(
        Ribbon,
        Profile {
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.09, 0.29, 20.], [0.3, 0.5, 21.], [0.51, 0.71, 22.]],
            pleats: 3.,
            amplitude: 0.006,
            ..form(19, 0xaf1733, CLOTH)
        },
        &[
            [-36., 807., 0., 47., 20., 0.],
            [-134., 806., 0., 49., 21., 0.],
            [-226., 748., 28., 58., 25., 0.],
            [-328., 702., 19., 51., 23., 0.],
            [-439., 696., -14., 40., 15., 0.],
            [-524., 740., -43., 7., 5., 0.],
        ],
    );
    append(m, finish());
}

#[rustfmt::skip]
fn guard(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[6].at = [0., 0.08499997854232788, 0.195];
    r.bones[10].at = [0.658, 0.062, 0.];
    r.bones[11].at = [0., 0.08499997854232788, -0.195];
    r.bones[14].at = [0., 0., 0.068];
    r.bones[17].at = [0., 0., -0.068];
    r.joint("train1", 4, [-0.05110000000000001, -0.07299999999999995, 0.]);
    r.bones[22].flex = Some([1., 0.93, 1.]);
    r.joint("train2", 22, [-0.05979999999999999, -0.13000000000000012, 0.028]);
    r.bones[23].flex = Some([2., 0.93, 1.]);
    r.joint("train3", 23, [-0.06630000000000003, -0.118, -0.009000000000000001]);
    r.bones[24].flex = Some([3., 0.93, 1.]);
    m.rig.palette.extend([4, 22, 23, 24]);
    rig::begin_mesh();

    // Body
    profile(
        Loft,
        Profile {
            sides: 12,
            crease: 18.,
            joints: &[[0.06, 0.32, 1.], [0.34, 0.56, 2.], [0.74, 0.95, 3.]],
            bevel: 0.53,
            ..form(HIPS, 0x298699, LACQUER)
        },
        &[
            [0., 484., 0., 80.64, 61.44, 0.],
            [0., 526., 0., 112.64, 79.36, 0.],
            [0., 583., 0., 96., 78.72, 0.],
            [-7., 633., 0., 102.72, 96.52, 0.],
            [6.38, 695., 0., 152., 119.38, 0.],
            [22., 752., 0., 187.2, 127., 0.],
            [11.22, 783., 0., 202.8, 106.68, 0.],
            [-8., 817., 0., 175.5, 86.36, 0.],
            [8., 853., 0., 72., 64.8, 0.],
            [14., 884., 0., 59.04, 58.32, 0.],
        ],
    );
    band(HIPS, 0xaf1733, CLOTH, [0., 534., 0.], [0., 582., 0.], 115.2, 84.48);
    band(HIPS, 0xedaa4b, BRASS, [0., 550., 0.], [0., 559., 0.], 117.76, 87.04);
    profile(
        Shell,
        Profile { gloss: 0.24, crease: 32., thickness: 0.012, bevel: 0.56, arc: 3.53, ..form(CHEST, 0x297789, LACQUER) },
        &[
            [23., 595., 0., 79., 78., 0.],
            [9., 685., 0., 157., 153., 0.],
            [13., 766., 0., 197., 144., 0.],
            [4., 810., 0., 168., 92., 0.],
        ],
    );
    spike(CHEST, 0xedaa4b, BRASS, [110., 797., 0.], [176., 737., 0.], [102., 590., 0.], 24., 6);
    profile(
        Loft,
        Profile {
            joints: &[[0., 0.185, 8.], [0.375, 0.625, 9.], [0.85, 1., 10.]],
            bevel: 0.22,
            pleats: 5.,
            amplitude: 0.048,
            ..form(HIPS, 0x121c36, CLOTH)
        },
        &[
            [0., 542., -68., 54.28, 62.54, 0.],
            [6., 481., -68., 66.08, 83.78, 0.],
            [22., 401., -68., 60.18, 81.42, -0.14],
            [-2., 330., -68., 47.2, 59., 0.],
            [16., 282., -68., 43.66, 57.82, 0.],
            [-9., 238., -68., 48.38, 55.46, 0.],
            [-16., 195., -68., 46.02, 55.46, 0.],
            [0., 96., -68., 28.32, 31.86, 0.],
            [0., 39., -68., 29.5, 29.5, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.67, ..form(OFF_FOOT, 0x171323, LACQUER) },
        &[
            [-55.46, 26., -68., 38.94, 24., 0.],
            [0., 37., -68., 44.84, 38., 0.],
            [50.74, 33., -68., 38.94, 20., 0.],
            [92.04, 26., -68., 51.92, 24., 0.],
            [110.92, 17., -68., 47.2, 16., 0.],
            [141.6, 18., -68., 33.04, 11., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 19., ..form(OFF_KNEE, 0xedaa4b, STEEL) },
        &[
            [51.92, 229., -68., 8., 9., 0.],
            [57.82, 272., -68., 71.98, 27.14, 0.],
            [54.28, 310., -68., 63.72, 21.24, 0.],
            [71.98, 327., -68., 9., 7., 0.],
        ],
    );
    profile(
        Shell,
        Profile { sides: 8, gloss: 0.77, crease: 32., arc: 3.9, ..form(OFF_KNEE, 0x298699, STEEL) },
        &[
            [0., 73., -68., 30.68, 36.58, 0.],
            [-10., 170., -68., 46.02, 56.64, 0.],
            [-6., 240., -68., 50.74, 61.36, 0.],
            [9., 298., -68., 34.22, 54.28, 0.],
        ],
    );
    band(OFF_KNEE, 0xedaa4b, BRASS, [-10., 211., -68.], [-9., 226., -68.], 51.92, 63.72);
    profile(
        Loft,
        Profile {
            sides: 9,
            joints: &[[0., 0.15, 14.], [0.34, 0.555, 15.], [0.742, 0.91, 16.]],
            bevel: 0.22,
            ..form(CHEST, 0x298699, LACQUER)
        },
        &[
            [0., 806., -167.7, 33.28, 40.96, 0.],
            [0., 773., -195., 66.56, 79.36, 0.],
            [-8., 722., -195., 49.92, 65.28, 0.],
            [12., 665., -195., 43.52, 58.88, 0.],
            [-12., 602., -195., 33.28, 46.08, 0.],
            [8., 563., -195., 49., 58.8, 0.],
            [6., 511., -195., 42., 46.2, 0.],
            [0., 465., -195., 25.2, 29.4, 0.],
            [0., 438., -195., 39.2, 51.8, 0.],
            [9., 410., -195., 30.8, 37.8, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.43, ..form(OFF_ELBOW, 0x59677e, LACQUER) },
        &[
            [0., 469., -195., 30.8, 35., 0.],
            [4., 525., -195., 47.6, 56., 0.],
            [3., 570., -195., 56., 64.4, 0.],
            [-16., 596., -195., 40.6, 51.8, 0.],
        ],
    );
    band(OFF_ELBOW, 0xedaa4b, BRASS, [0., 469., -195.], [0., 486., -195.], 37.8, 43.4);
    profile(
        Shell,
        Profile {
            sides: 8,
            gloss: 0.24,
            crease: 17.,
            axis: [-1., 0., 0.],
            thickness: 0.011,
            arc: 3.32,
            ..form(OFF_THIGH, 0x298699, LACQUER)
        },
        &[[0., 548., -68., 75., 61., 0.], [7., 501., -78.88, 94., 84., 0.], [-11., 456., -91.12, 97., 96., 0.]],
    );
    profile(
        Shell,
        Profile {
            sides: 8,
            gloss: 0.24,
            crease: 17.,
            axis: [-1., 0., 0.],
            thickness: 0.011,
            arc: 3.32,
            ..form(OFF_THIGH, 0x59677e, LACQUER)
        },
        &[[0., 477., -68., 75., 61., 0.], [7., 430., -78.88, 94., 84., 0.], [-11., 385., -91.12, 97., 96., 0.]],
    );
    profile(
        Shell,
        Profile {
            sides: 8,
            steps: 1,
            gloss: 0.24,
            crease: 16.,
            axis: [-1., 0., 0.],
            thickness: 0.012,
            arc: 3.74,
            ..form(OFF_ELBOW, 0x298699, LACQUER)
        },
        &[
            [-63., 660., -195., 23., 35., 0.],
            [-36., 605., -195., 74., 78., 0.],
            [-4., 568., -195., 54., 67., 0.],
            [12., 534., -195., 21., 53., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.67, ..form(OFF_ARM, 0xedaa4b, BRASS) },
        &[[0., 706., -209.43, 97., 109., 0.], [0., 721., -206.895, 100., 112., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 19., bevel: 0.67, ..form(OFF_ARM, 0x298699, LACQUER) },
        &[
            [0., 686., -212.55, 85.76, 97.28, 0.],
            [0., 722., -206.7, 93.44, 103.68, 0.],
            [0., 742., -195., 81.92, 94.72, 0.],
            [0., 774., -195., 97.28, 110.08, 0.],
            [-23., 866., -177.45, 76.8, 87.04, 0.],
        ],
    );
    spike(OFF_ARM, 0xedaa4b, BRASS, [0., 780., -245.7], [-15., 824., -284.7], [-89., 938., -325.65], 34., 6);
    profile(
        Loft,
        Profile {
            joints: &[[0., 0.185, 5.], [0.375, 0.625, 6.], [0.85, 1., 7.]],
            bevel: 0.22,
            pleats: 5.,
            amplitude: 0.048,
            ..form(HIPS, 0x121c36, CLOTH)
        },
        &[
            [0., 542., 68., 54.28, 62.54, 0.],
            [6., 481., 68., 66.08, 83.78, 0.],
            [22., 401., 68., 60.18, 81.42, 0.14],
            [-2., 330., 68., 47.2, 59., 0.],
            [16., 282., 68., 43.66, 57.82, 0.],
            [-9., 238., 68., 48.38, 55.46, 0.],
            [-16., 195., 68., 46.02, 55.46, 0.],
            [0., 96., 68., 28.32, 31.86, 0.],
            [0., 39., 68., 29.5, 29.5, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.67, ..form(FOOT, 0x171323, LACQUER) },
        &[
            [-55.46, 26., 68., 38.94, 24., 0.],
            [0., 37., 68., 44.84, 38., 0.],
            [50.74, 33., 68., 38.94, 20., 0.],
            [92.04, 26., 68., 51.92, 24., 0.],
            [110.92, 17., 68., 47.2, 16., 0.],
            [141.6, 18., 68., 33.04, 11., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 19., ..form(KNEE, 0xedaa4b, STEEL) },
        &[
            [51.92, 229., 68., 8., 9., 0.],
            [57.82, 272., 68., 71.98, 27.14, 0.],
            [54.28, 310., 68., 63.72, 21.24, 0.],
            [71.98, 327., 68., 9., 7., 0.],
        ],
    );
    profile(
        Shell,
        Profile { sides: 8, gloss: 0.77, crease: 32., arc: 3.9, ..form(KNEE, 0x298699, STEEL) },
        &[
            [0., 73., 68., 30.68, 36.58, 0.],
            [-10., 170., 68., 46.02, 56.64, 0.],
            [-6., 240., 68., 50.74, 61.36, 0.],
            [9., 298., 68., 34.22, 54.28, 0.],
        ],
    );
    band(KNEE, 0xedaa4b, BRASS, [-10., 211., 68.], [-9., 226., 68.], 51.92, 63.72);
    profile(
        Loft,
        Profile {
            sides: 9,
            joints: &[[0., 0.15, 11.], [0.34, 0.555, 12.], [0.742, 0.91, 13.]],
            bevel: 0.22,
            ..form(CHEST, 0x298699, LACQUER)
        },
        &[
            [0., 806., 167.7, 33.28, 40.96, 0.],
            [0., 773., 195., 66.56, 79.36, 0.],
            [-8., 722., 195., 49.92, 65.28, 0.],
            [12., 665., 195., 43.52, 58.88, 0.],
            [-12., 602., 195., 33.28, 46.08, 0.],
            [8., 563., 195., 49., 58.8, 0.],
            [6., 511., 195., 42., 46.2, 0.],
            [0., 465., 195., 25.2, 29.4, 0.],
            [0., 438., 195., 39.2, 51.8, 0.],
            [9., 410., 195., 30.8, 37.8, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.43, ..form(ELBOW, 0x59677e, LACQUER) },
        &[
            [0., 469., 195., 30.8, 35., 0.],
            [4., 525., 195., 47.6, 56., 0.],
            [3., 570., 195., 56., 64.4, 0.],
            [-16., 596., 195., 40.6, 51.8, 0.],
        ],
    );
    band(ELBOW, 0xedaa4b, BRASS, [0., 469., 195.], [0., 486., 195.], 37.8, 43.4);
    profile(
        Shell,
        Profile {
            sides: 8,
            gloss: 0.24,
            crease: 17.,
            axis: [1., 0., 0.],
            thickness: 0.011,
            arc: 3.32,
            ..form(THIGH, 0x298699, LACQUER)
        },
        &[[0., 548., 68., 75., 61., 0.], [7., 501., 78.88, 94., 84., 0.], [-11., 456., 91.12, 97., 96., 0.]],
    );
    profile(
        Shell,
        Profile {
            sides: 8,
            gloss: 0.24,
            crease: 17.,
            axis: [1., 0., 0.],
            thickness: 0.011,
            arc: 3.32,
            ..form(THIGH, 0x59677e, LACQUER)
        },
        &[[0., 477., 68., 75., 61., 0.], [7., 430., 78.88, 94., 84., 0.], [-11., 385., 91.12, 97., 96., 0.]],
    );
    profile(
        Shell,
        Profile {
            sides: 8,
            steps: 1,
            gloss: 0.24,
            crease: 16.,
            axis: [1., 0., 0.],
            thickness: 0.012,
            arc: 3.74,
            ..form(ELBOW, 0x298699, LACQUER)
        },
        &[
            [-63., 660., 195., 23., 35., 0.],
            [-36., 605., 195., 74., 78., 0.],
            [-4., 568., 195., 54., 67., 0.],
            [12., 534., 195., 21., 53., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.67, ..form(ARM, 0xedaa4b, BRASS) },
        &[[0., 706., 209.43, 97., 109., 0.], [0., 721., 206.895, 100., 112., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, crease: 19., bevel: 0.67, ..form(ARM, 0x298699, LACQUER) },
        &[
            [0., 686., 212.55, 85.76, 97.28, 0.],
            [0., 722., 206.7, 93.44, 103.68, 0.],
            [0., 742., 195., 81.92, 94.72, 0.],
            [0., 774., 195., 97.28, 110.08, 0.],
            [-23., 866., 177.45, 76.8, 87.04, 0.],
        ],
    );
    spike(ARM, 0xedaa4b, BRASS, [0., 780., 245.7], [-15., 824., 284.7], [-89., 938., 325.65], 34., 6);
    profile(
        Loft,
        form(CHEST, 0x121c36, CLOTH),
        &[
            [0., 795., -88., 21., 16., 0.],
            [123.12, 757., -71., 20., 12., 0.],
            [132.08, 725., -30., 18., 11., 0.],
            [107.72, 682., 0., 13., 9., 0.],
        ],
    );
    profile(
        Loft,
        form(CHEST, 0x121c36, CLOTH),
        &[
            [0., 795., 88., 21., 16., 0.],
            [123.12, 757., 71., 20., 12., 0.],
            [132.08, 725., 30., 18., 11., 0.],
            [107.72, 682., 0., 13., 9., 0.],
        ],
    );
    spike(CHEST, 0x6bfcff, EMISSIVE, [135.92, 726., 0.], [132.24, 701., 0.], [98.56, 656., 0.], 18., 6);

    // Face
    profile(
        Loft,
        Profile { crease: 24., bevel: 0.36, ..form(HEAD, 0x171323, MASK) },
        &[
            [33., 849., 0., 24., 37., 0.],
            [21., 875., 0., 45., 52., 0.],
            [9., 908., 0., 58., 62., 0.],
            [0., 936., 0., 62., 66., 0.],
            [-9., 975., 0., 54., 54., 0.],
            [-10., 997., 0., 17., 24., 0.],
        ],
    );
    profile(
        Shell,
        Profile { sides: 8, steps: 1, gloss: 0.24, crease: 18., thickness: 0.007, arc: 2.85, ..form(HEAD, 0x59677e, MASK) },
        &[[37., 843., 0., 21., 39., 0.], [32., 869., 0., 52., 61., 0.], [22., 887., 0., 60., 66., 0.], [10., 901., 0., 61., 63., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, crease: 17., axis: [0., 1., 0.], ..form(HEAD, 0x59677e, MASK) },
        &[
            [73., 901., -9., 8., 7., 0.],
            [59., 894., -43., 14., 18., 0.],
            [23., 906., -64., 13., 21., 0.],
            [-12., 929., -79., 3., 3., 0.],
        ],
    );
    spike(HEAD, 0x6bfcff, EMISSIVE, [85., 913., -8.], [72., 920., -41.], [23., 938., -72.], 18., 6);
    spike(HEAD, 0x298699, LACQUER, [73., 931., -4.], [49., 944., -40.], [3., 963., -92.], 13., 6);
    spike(HEAD, 0xedaa4b, BRASS, [44., 969., -12.], [48., 1010., -107.], [73., 1126., -184.], 28., 6);
    profile(
        Loft,
        Profile { sides: 5, steps: 1, crease: 17., axis: [0., 1., 0.], ..form(HEAD, 0x59677e, MASK) },
        &[[73., 901., 9., 8., 7., 0.], [59., 894., 43., 14., 18., 0.], [23., 906., 64., 13., 21., 0.], [-12., 929., 79., 3., 3., 0.]],
    );
    spike(HEAD, 0x6bfcff, EMISSIVE, [85., 913., 8.], [72., 920., 41.], [23., 938., 72.], 18., 6);
    spike(HEAD, 0x298699, LACQUER, [73., 931., 4.], [49., 944., 40.], [3., 963., 92.], 13., 6);
    spike(HEAD, 0xedaa4b, BRASS, [44., 969., 12.], [48., 1010., 107.], [73., 1126., 184.], 28., 6);
    profile(
        Loft,
        Profile { sides: 8, bevel: 0.66, ..form(HEAD, 0x59677e, STEEL) },
        &[[83., 837., 0., 15., 18., 0.], [67., 866., 0., 62., 44., 0.], [44., 899., 0., 67., 52., 0.]],
    );
    spike(HEAD, 0xedaa4b, BRASS, [58., 949., 0.], [96., 1023., 0.], [-56., 1184., 0.], 38., 6);
    profile(
        Loft,
        Profile { sides: 12, steps: 3, bevel: 0.37, ..form(HEAD, 0x298699, LACQUER) },
        &[
            [-58., 854., 0., 82., 43., 0.],
            [-60., 916., 0., 83., 60., 0.],
            [-29., 963., 0., 81., 83., 0.],
            [-18., 993., 0., 71., 77., 0.],
            [-53., 1028., 0., 35., 40., 0.],
            [-92., 1042., 0., 8., 10., 0.],
        ],
    );

    // Grip
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.47, ..form(HAND, 0x59677e, STEEL) },
        &[
            [-39.36, 446.15, 197.46, 27.06, 23.8128, 0.],
            [-18.45, 442.46, 209.76, 39.36, 34.6368, 0.],
            [25.83, 436.31, 206.07, 38.13, 33.5544, 0.],
            [43.05, 428.93, 198.69, 23.37, 20.5656, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [1., 0., 0.], bevel: 0.38, ..form(HAND, 0x59677e, STEEL) },
        &[
            [34.44, 451.07, 223.29, 13.53, 11.9064, 0.],
            [34.44, 417.86, 228.21, 13.53, 11.9064, 0.],
            [29.52, 404.33, 199.92, 12.5829, 11.072952, 0.],
            [27.06, 420.32, 177.78, 10.0122, 8.810736, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [1., 0., 0.], bevel: 0.38, ..form(HAND, 0x59677e, STEEL) },
        &[
            [12.3, 451.07, 223.29, 12.669, 11.14872, 0.],
            [12.3, 417.86, 225.75, 12.669, 11.14872, 0.],
            [7.38, 404.33, 199.92, 11.78217, 10.3683096, 0.],
            [4.92, 420.32, 177.78, 9.37506, 8.2500528, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [1., 0., 0.], bevel: 0.38, ..form(HAND, 0x59677e, STEEL) },
        &[
            [-9.84, 451.07, 223.29, 11.808, 10.39104, 0.],
            [-9.84, 417.86, 223.29, 11.808, 10.39104, 0.],
            [-14.76, 404.33, 199.92, 10.98144, 9.6636672, 0.],
            [-17.22, 420.32, 177.78, 8.73792, 7.6893696, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [1., 0., 0.], bevel: 0.38, ..form(HAND, 0x59677e, STEEL) },
        &[
            [-31.98, 451.07, 223.29, 10.947, 9.63336, 0.],
            [-31.98, 417.86, 220.83, 10.947, 9.63336, 0.],
            [-36.9, 404.33, 199.92, 10.18071, 8.9590248, 0.],
            [-39.36, 420.32, 177.78, 8.10078, 7.1286864, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(HAND, 0x59677e, STEEL) },
        &[
            [-11.07, 469.52, 187.62, 19.68, 17.3184, 0.],
            [23.37, 475.67, 180.24, 18.45, 16.236, 0.],
            [43.05, 449.84, 172.86, 17.22, 15.1536, 0.],
            [29.52, 422.78, 172.86, 12.3, 10.824, 0.],
        ],
    );
    band(OFF_HAND, 0x171323, LACQUER, [0., 355.13, -195.], [0., 524.87, -195.], 17., 17.);
    band(OFF_HAND, 0x59677e, STEEL, [0., 364.97, -195.], [97.17, 364.97, -195.], 12., 12.);
    band(OFF_HAND, 0x59677e, STEEL, [0., 515.03, -195.], [97.17, 515.03, -195.], 12., 12.);
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.47, ..form(OFF_HAND, 0x59677e, STEEL) },
        &[
            [6.15, 400.64, -197.46, 27.06, 23.8128, 0.],
            [2.46, 421.55, -209.76, 39.36, 34.6368, 0.],
            [-3.69, 465.83, -206.07, 38.13, 33.5544, 0.],
            [-11.07, 483.05, -198.69, 23.37, 20.5656, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [0., 1., 0.], bevel: 0.38, ..form(OFF_HAND, 0x59677e, STEEL) },
        &[
            [11.07, 474.44, -223.29, 13.53, 11.9064, 0.],
            [-22.14, 474.44, -228.21, 13.53, 11.9064, 0.],
            [-35.67, 469.52, -199.92, 12.5829, 11.072952, 0.],
            [-19.68, 467.06, -177.78, 10.0122, 8.810736, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [0., 1., 0.], bevel: 0.38, ..form(OFF_HAND, 0x59677e, STEEL) },
        &[
            [11.07, 452.3, -223.29, 12.669, 11.14872, 0.],
            [-22.14, 452.3, -225.75, 12.669, 11.14872, 0.],
            [-35.67, 447.38, -199.92, 11.78217, 10.3683096, 0.],
            [-19.68, 444.92, -177.78, 9.37506, 8.2500528, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [0., 1., 0.], bevel: 0.38, ..form(OFF_HAND, 0x59677e, STEEL) },
        &[
            [11.07, 430.16, -223.29, 11.808, 10.39104, 0.],
            [-22.14, 430.16, -223.29, 11.808, 10.39104, 0.],
            [-35.67, 425.24, -199.92, 10.98144, 9.6636672, 0.],
            [-19.68, 422.78, -177.78, 8.73792, 7.6893696, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, axis: [0., 1., 0.], bevel: 0.38, ..form(OFF_HAND, 0x59677e, STEEL) },
        &[
            [11.07, 408.02, -223.29, 10.947, 9.63336, 0.],
            [-22.14, 408.02, -220.83, 10.947, 9.63336, 0.],
            [-35.67, 403.1, -199.92, 10.18071, 8.9590248, 0.],
            [-19.68, 400.64, -177.78, 8.10078, 7.1286864, 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 7, steps: 1, ..form(OFF_HAND, 0x59677e, STEEL) },
        &[
            [29.52, 428.93, -187.62, 19.68, 17.3184, 0.],
            [35.67, 463.37, -180.24, 18.45, 16.236, 0.],
            [9.84, 483.05, -172.86, 17.22, 15.1536, 0.],
            [-17.22, 469.52, -172.86, 12.3, 10.824, 0.],
        ],
    );

    // Weapon
    band(WEAPON, 0x171323, LACQUER, [-120., 440., 195.], [105., 440., 195.], 15., 15.);
    band(WEAPON, 0xedaa4b, BRASS, [-125., 440., 195.], [-96., 440., 195.], 22., 22.);
    band(WEAPON, 0xedaa4b, BRASS, [55., 440., 195.], [68., 440., 195.], 46., 46.);
    spike(WEAPON, 0xedaa4b, BRASS, [64., 440., 195.], [62., 356., 195.], [126., 301., 195.], 28., 6);
    spike(WEAPON, 0xedaa4b, BRASS, [64., 440., 195.], [62., 524., 195.], [126., 579., 195.], 28., 6);
    profile(
        Blade,
        Profile { sides: 20, steps: 4, gloss: 0.94, crease: 12., axis: [0., 1., 0.], ..form(WEAPON, 0xd5f6ff, STEEL) },
        &[
            [66., 440., 195., 24., 9., 0.],
            [355.32, 448., 195., 44., 11., 0.],
            [519.82, 457., 195., 38., 9., 0.],
            [618.52, 470.38, 195., 21., 6., 0.],
            [658., 502., 195., 1., 1., 0.],
        ],
    );
    spike(WEAPON, 0x80ffe1, EMISSIVE, [68., 451., 195.], [401.38, 467., 195.], [636.944, 484.02, 195.], 9., 6);
    profile(
        Shell,
        Profile { sides: 8, gloss: 0.24, crease: 16., thickness: 0.016, ..form(OFF_HAND, 0x185567, LACQUER) },
        &[
            [33., 159., -195., 9., 40., 0.],
            [23., 326., -195., 132., 77., 0.],
            [23., 564., -195., 156., 86., 0.],
            [27., 655., -195., 134., 62., 0.],
        ],
    );
    spike(OFF_HAND, 0xedaa4b, BRASS, [76., 199., -195.], [116., 504., -195.], [82., 718., -195.], 27., 6);
    spike(OFF_HAND, 0xedaa4b, BRASS, [40., 572., -344.], [40., 650., -327.], [78., 748., -363.], 24., 6);
    spike(OFF_HAND, 0x80ffe1, EMISSIVE, [116., 417., -195.], [112., 470., -242.], [65., 583., -312.], 10., 6);
    spike(OFF_HAND, 0xedaa4b, BRASS, [40., 572., -46.], [40., 650., -63.], [78., 748., -27.], 24., 6);
    spike(OFF_HAND, 0x80ffe1, EMISSIVE, [116., 417., -195.], [112., 470., -148.], [65., 583., -78.], 10., 6);

    // Train
    profile(
        Ribbon,
        Profile {
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.09, 0.29, 20.], [0.3, 0.5, 21.], [0.51, 0.71, 22.]],
            pleats: 3.,
            amplitude: 0.006,
            ..form(19, 0xaf1733, CLOTH)
        },
        &[
            [-36., 807., 0., 47., 20., 0.],
            [-87.1, 734., 0., 80.85, 21., 0.],
            [-146.9, 604., 28., 95.7, 25., 0.],
            [-213.2, 486., 19., 84.15, 23., 0.],
            [-285.35, 408., -14., 66., 15., 0.],
            [-340.6, 380., -43., 11.55, 5., 0.],
        ],
    );
    append(m, finish());
}

#[rustfmt::skip]
fn moth(m: &mut Model) {
    let r = &mut m.rig;
    r.bones[6].at = [-0.035, 0.06500000000000006, 0.0616];
    r.bones[7].at = [0.08, 0.18999999999999995, 0.26180000000000003];
    r.bones[8].at = [-0.037, 0.17999999999999994, 0.22329999999999994];
    r.bones[10].at = [0., 0., 0.];
    r.bones[11].at = [-0.035, 0.06500000000000006, -0.0616];
    r.bones[12].at = [0.08, 0.18999999999999995, -0.26180000000000003];
    r.bones[13].at = [-0.037, 0.17999999999999994, -0.22329999999999994];
    r.bones[14].at = [0., 0., 0.056];
    r.bones[17].at = [0., 0., -0.056];
    r.joint("train1", 4, [-0.091, -0.08200000000000007, 0.]);
    r.bones[22].flex = Some([1., 0.93, 1.]);
    r.joint("train2", 22, [-0.026999999999999996, -0.17399999999999993, 0.]);
    r.bones[23].flex = Some([2., 0.93, 1.]);
    r.joint("train3", 23, [-0.04200000000000001, -0.18700000000000006, 0.006]);
    r.bones[24].flex = Some([3., 0.93, 1.]);
    append(
        m,
        membrane(
            &[
                [-0.035, 0.76, -0.0616, 0.052],
                [0.024, 0.825, -0.1848, 0.135],
                [0.045, 0.95, -0.3234, 0.243],
                [0.028, 1.032, -0.4158, 0.22],
                [0.016, 1.099, -0.4928, 0.205],
                [0.008, 1.13, -0.5467, 0.192],
                [-0.036, 1.11, -0.6237, 0.162],
                [-0.096, 1.068, -0.693, 0.1],
                [-0.22, 1.025, -0.77, 0.003],
            ],
            OFF_ARM,
            0xa33782,
        ),
    );
    append(
        m,
        membrane(
            &[
                [-0.035, 0.76, 0.0616, 0.052],
                [0.024, 0.825, 0.1848, 0.135],
                [0.045, 0.95, 0.3234, 0.243],
                [0.028, 1.032, 0.4158, 0.22],
                [0.016, 1.099, 0.4928, 0.205],
                [0.008, 1.13, 0.5467, 0.192],
                [-0.036, 1.11, 0.6237, 0.162],
                [-0.096, 1.068, 0.693, 0.1],
                [-0.22, 1.025, 0.77, 0.003],
            ],
            ARM,
            0xa33782,
        ),
    );
    m.rig.palette.extend([4, 22, 23, 24, 5]);
    rig::begin_mesh();

    // Body
    profile(
        Loft,
        Profile {
            sides: 12,
            crease: 29.,
            joints: &[[0.06, 0.32, 1.], [0.34, 0.56, 2.], [0.74, 0.95, 3.]],
            bevel: 0.22,
            ..form(HIPS, 0xb43a91, CLOTH)
        },
        &[
            [0., 484., 0., 63., 48., 0.],
            [0., 526., 0., 88., 62., 0.],
            [0., 583., 0., 39., 31.98, 0.],
            [-7., 633., 0., 41.73, 44.08, 0.],
            [2.32, 695., 0., 71., 54.52, 0.],
            [8., 752., 0., 94.08, 58., 0.],
            [4.08, 783., 0., 101.92, 48.72, 0.],
            [-8., 817., 0., 70.56, 39.44, 0.],
            [8., 853., 0., 31., 27.9, 0.],
            [14., 884., 0., 25.42, 25.11, 0.],
        ],
    );
    band(HIPS, 0x221539, CLOTH, [0., 534., 0.], [0., 582., 0.], 90., 66.);
    band(HIPS, 0xedaa4b, BRASS, [0., 550., 0.], [0., 559., 0.], 92., 68.);
    profile(
        Loft,
        Profile { sides: 8, ..form(CHEST, 0x221539, CLOTH) },
        &[
            [11., 761., -77.42, 43., 44., 0.],
            [60., 707., -137.2, 26., 34., 0.],
            [47., 618., -164.64, 22., 26., 0.],
            [134., 632., -153.86, 32., 29., 0.],
            [209., 666., -128.38, 16., 19., 0.],
            [238., 681., -118.58, 28., 21., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.42, ..form(CHEST, 0xffe2ae, BONE) },
        &[[209., 667., -128.38, 15., 19., 0.], [244., 689., -118.58, 29., 18., 0.], [259., 701., -118.58, 32., 13., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[
            [248., 694., -96.08, 9., 10., 0.],
            [279., 715., -82.58, 8., 9., 0.],
            [285., 755., -72.08, 6., 7., 0.],
            [253., 771., -64.58, 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[
            [248., 694., -111.08, 9., 10., 0.],
            [279., 715., -106.58, 8., 9., 0.],
            [281., 770., -103.08, 6., 7., 0.],
            [247., 786., -100.58, 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[
            [248., 694., -126.08, 9., 10., 0.],
            [279., 715., -130.58, 8., 9., 0.],
            [277., 748., -134.08, 6., 7., 0.],
            [241., 764., -136.58, 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[
            [248., 694., -141.08, 9., 10., 0.],
            [279., 715., -154.58, 8., 9., 0.],
            [273., 723., -165.08, 6., 7., 0.],
            [235., 739., -172.58, 1., 1., 0.],
        ],
    );
    spike(CHEST, 0xffe2ae, BONE, [233., 688., -98.], [228., 707., -75.46], [247., 732., -60.76], 14., 6);
    profile(
        Loft,
        Profile { sides: 8, ..form(CHEST, 0x221539, CLOTH) },
        &[
            [11., 761., 77.42, 43., 44., 0.],
            [60., 707., 137.2, 26., 34., 0.],
            [47., 618., 164.64, 22., 26., 0.],
            [134., 632., 153.86, 32., 29., 0.],
            [209., 666., 128.38, 16., 19., 0.],
            [238., 681., 118.58, 28., 21., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, steps: 1, bevel: 0.42, ..form(CHEST, 0xffe2ae, BONE) },
        &[[209., 667., 128.38, 15., 19., 0.], [244., 689., 118.58, 29., 18., 0.], [259., 701., 118.58, 32., 13., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[
            [248., 694., 96.08, 9., 10., 0.],
            [279., 715., 82.58, 8., 9., 0.],
            [285., 777., 72.08, 6., 7., 0.],
            [253., 793., 64.58, 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[
            [248., 694., 111.08, 9., 10., 0.],
            [279., 715., 106.58, 8., 9., 0.],
            [281., 792., 103.08, 6., 7., 0.],
            [247., 808., 100.58, 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[
            [248., 694., 126.08, 9., 10., 0.],
            [279., 715., 130.58, 8., 9., 0.],
            [277., 770., 134.08, 6., 7., 0.],
            [241., 786., 136.58, 1., 1., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, ..form(CHEST, 0xffe2ae, BONE) },
        &[
            [248., 694., 141.08, 9., 10., 0.],
            [279., 715., 154.58, 8., 9., 0.],
            [273., 745., 165.08, 6., 7., 0.],
            [235., 761., 172.58, 1., 1., 0.],
        ],
    );
    spike(CHEST, 0xffe2ae, BONE, [233., 688., 98.], [228., 707., 75.46], [247., 732., 60.76], 14., 6);
    profile(
        Loft,
        Profile { sides: 24, steps: 3, joints: &[[0.12, 0.78, 0.]], pleats: 8., amplitude: 0.102, ..form(23, 0x221539, CLOTH) },
        &[
            [-154., 53., 0., 229., 172., 0.22],
            [-93., 140., 0., 182., 126., 0.],
            [-12., 342., 0., 85., 67., 0.],
            [0., 491., 0., 101., 84., 0.],
            [0., 547., 0., 83., 66., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 24, steps: 1, pleats: 8., amplitude: 0.102, ..form(23, 0xedaa4b, BRASS) },
        &[[-154., 52., 0., 231., 174., 0.], [-147., 67., 0., 225., 168., 0.]],
    );
    profile(
        Ribbon,
        Profile {
            sides: 8,
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            axis: [1., 0., 0.],
            joints: &[[0.12, 0.78, 0.]],
            pleats: 3.,
            amplitude: 0.006,
            ..form(23, 0xb43a91, CLOTH)
        },
        &[
            [-383., 94., -151., 18., 12., 0.],
            [-155., 147., -146., 98., 16., 0.],
            [-34., 360., -105., 85., 13., 0.],
            [0., 538., -82., 44., 17., 0.],
        ],
    );
    spike(23, 0xffadef, EMISSIVE, [-34., 248., -146.], [-59., 168., -157.], [-127., 87., -157.], 13., 6);
    profile(
        Ribbon,
        Profile {
            sides: 8,
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            axis: [1., 0., 0.],
            joints: &[[0.12, 0.78, 0.]],
            pleats: 3.,
            amplitude: 0.006,
            ..form(23, 0xb43a91, CLOTH)
        },
        &[
            [-383., 19., 151., 18., 12., 0.],
            [-79., 147., 146., 98., 16., 0.],
            [-34., 360., 105., 85., 13., 0.],
            [0., 538., 82., 44., 17., 0.],
        ],
    );
    spike(23, 0xffadef, EMISSIVE, [-34., 248., 146.], [-59., 168., 157.], [-127., 87., 157.], 13., 6);
    profile(
        Ribbon,
        Profile {
            sides: 7,
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.12, 0.78, 0.]],
            pleats: 3.,
            amplitude: 0.005,
            ..form(23, 0xb43a91, CLOTH)
        },
        &[
            [62., 72., -43., 87., 17., -0.62],
            [84., 233., -19., 66., 13., -0.43],
            [89., 390., 12., 56., 21., 0.18],
            [70., 544., 21., 48., 12., 0.25],
        ],
    );
    profile(
        Loft,
        form(CHEST, 0x221539, CLOTH),
        &[
            [0., 795., -88., 21., 16., 0.],
            [87., 757., -71., 20., 12., 0.],
            [94., 725., -30., 18., 11., 0.],
            [81.4, 682., 0., 13., 9., 0.],
        ],
    );
    profile(
        Loft,
        form(CHEST, 0x221539, CLOTH),
        &[[0., 795., 88., 21., 16., 0.], [87., 757., 71., 20., 12., 0.], [94., 725., 30., 18., 11., 0.], [81.4, 682., 0., 13., 9., 0.]],
    );
    spike(CHEST, 0xffadef, EMISSIVE, [97., 726., 0.], [97.8, 701., 0.], [77., 656., 0.], 18., 6);

    // Face
    profile(
        Loft,
        Profile { crease: 24., bevel: 0.36, ..form(HEAD, 0x171323, MASK) },
        &[
            [33., 849., 0., 24., 37., 0.],
            [21., 875., 0., 45., 52., 0.],
            [9., 908., 0., 58., 62., 0.],
            [0., 936., 0., 62., 66., 0.],
            [-9., 975., 0., 54., 54., 0.],
            [-10., 997., 0., 17., 24., 0.],
        ],
    );
    profile(
        Shell,
        Profile { sides: 8, steps: 1, gloss: 0.24, crease: 18., thickness: 0.007, arc: 2.85, ..form(HEAD, 0xffe2ae, MASK) },
        &[[37., 843., 0., 21., 39., 0.], [32., 869., 0., 52., 61., 0.], [22., 887., 0., 60., 66., 0.], [10., 901., 0., 61., 63., 0.]],
    );
    profile(
        Loft,
        Profile { sides: 5, steps: 1, crease: 17., axis: [0., 1., 0.], ..form(HEAD, 0xffe2ae, MASK) },
        &[
            [73., 901., -9., 8., 7., 0.],
            [59., 894., -43., 14., 18., 0.],
            [23., 906., -64., 13., 21., 0.],
            [-12., 929., -79., 3., 3., 0.],
        ],
    );
    spike(HEAD, 0xffadef, EMISSIVE, [85., 913., -8.], [72., 920., -41.], [23., 938., -72.], 18., 6);
    spike(HEAD, 0xb43a91, LACQUER, [73., 931., -4.], [49., 944., -40.], [3., 963., -92.], 13., 6);
    spike(HEAD, 0xffadef, EMISSIVE, [44., 969., -12.], [48., 1010., -107.], [-102., 1184., -221.], 23., 6);
    profile(
        Loft,
        Profile { sides: 5, steps: 1, crease: 17., axis: [0., 1., 0.], ..form(HEAD, 0xffe2ae, MASK) },
        &[[73., 901., 9., 8., 7., 0.], [59., 894., 43., 14., 18., 0.], [23., 906., 64., 13., 21., 0.], [-12., 929., 79., 3., 3., 0.]],
    );
    spike(HEAD, 0xffadef, EMISSIVE, [85., 913., 8.], [72., 920., 41.], [23., 938., 72.], 18., 6);
    spike(HEAD, 0xb43a91, LACQUER, [73., 931., 4.], [49., 944., 40.], [3., 963., 92.], 13., 6);
    spike(HEAD, 0xffadef, EMISSIVE, [44., 969., 12.], [48., 1010., 107.], [-102., 1184., 221.], 23., 6);
    profile(
        Loft,
        Profile { sides: 12, steps: 3, ..form(HEAD, 0x221539, CLOTH) },
        &[
            [-58., 854., 0., 82., 43., 0.],
            [-60., 916., 0., 83., 60., 0.],
            [-29., 963., 0., 81., 83., 0.],
            [-18., 993., 0., 71., 77., 0.],
            [-53., 1028., 0., 35., 40., 0.],
            [-92., 1042., 0., 8., 10., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 8, pleats: 4., amplitude: 0.14, ..form(HEAD, 0x3d193f, LACQUER) },
        &[
            [-21., 947., 0., 83., 84., 0.],
            [-29., 1031., 0., 71., 65., 0.],
            [-64., 1112., 0., 46., 49., 0.],
            [-169., 1153., 0., 38., 38., 0.],
            [-274., 1226., 0., 2., 2., 0.],
        ],
    );
    spike(HEAD, 0xffadef, EMISSIVE, [59., 958., 0.], [52., 1014., 0.], [-33., 1121., 0.], 18., 6);

    // Wings
    profile(
        Loft,
        Profile { sides: 8, axis: [1., 0., 0.], joints: &[[0.14, 0.25, 15.], [0.5, 0.625, 16.]], ..form(OFF_ARM, 0xedaa4b, BRASS) },
        &[
            [-35., 760., -61.6, 53., 58., 0.],
            [24., 825., -184.8, 45., 48., 0.],
            [45., 950., -323.4, 35., 38., 0.],
            [28., 1032., -415.8, 29., 26., 0.],
            [16., 1099., -492.8, 21., 20., 0.],
            [8., 1130., -546.7, 32., 31., 0.],
            [-36., 1110., -623.7, 21., 19., 0.],
            [-96., 1068., -693., 14., 11., 0.],
            [-220., 1025., -770., 2., 2., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(OFF_ELBOW, 0xff98d2, HORN) },
        &[
            [45., 950., -323.4, 21., 17., 0.],
            [-20.367, 832.7525, -310.4486, 12., 10., 0.],
            [-85.734, 715.505, -297.4972, 17., 14., 0.],
            [-130.932, 598.2575, -270.2546, 8., 7., 0.],
            [-176.13, 481.01, -243.012, 4., 4., 0.],
        ],
    );
    spike(OFF_ELBOW, 0xffe2ae, BONE, [-176.13, 481.01, -243.012], [-196.13, 463.01, -243.012], [-229.13, 445.01, -259.012], 9., 6);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(OFF_ELBOW, 0xff98d2, HORN) },
        &[
            [16., 1099., -492.8, 21., 17., 0.],
            [-39.145, 1000.0875, -489.6738, 12., 10., 0.],
            [-94.29, 901.175, -486.5476, 17., 14., 0.],
            [-132.42, 802.2625, -479.9718, 8., 7., 0.],
            [-170.55, 703.35, -473.396, 4., 4., 0.],
        ],
    );
    spike(OFF_ELBOW, 0xffe2ae, BONE, [-170.55, 703.35, -473.396], [-190.55, 685.35, -473.396], [-223.55, 667.35, -489.396], 9., 6);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(OFF_HAND, 0xff98d2, HORN) },
        &[
            [-36., 1110., -623.7, 21., 17., 0.],
            [-79.578, 1031.835, -628.166, 12., 10., 0.],
            [-123.156, 953.67, -632.632, 17., 14., 0.],
            [-153.288, 875.505, -642.026, 8., 7., 0.],
            [-183.42, 797.34, -651.42, 4., 4., 0.],
        ],
    );
    spike(OFF_HAND, 0xffe2ae, BONE, [-183.42, 797.34, -651.42], [-203.42, 779.34, -651.42], [-236.42, 761.34, -667.42], 9., 6);
    spike(OFF_HAND, 0xffe2ae, BONE, [8., 1130., -546.7], [55., 1194., -565.7], [104., 1232., -499.7], 30., 6);
    profile(
        Ribbon,
        Profile {
            sides: 7,
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            axis: [1., 0., 0.],
            pleats: 3.,
            amplitude: 0.008,
            ..form(OFF_ARM, 0x992e71, MEMBRANE)
        },
        &[
            [-55., 760., -90., 60., 10., 0.],
            [-135., 700., -270., 150., 36., 0.],
            [-180., 580., -440., 89., 35., 0.],
            [-342., 200., -595., 4., 3., 0.],
        ],
    );
    spike(OFF_ARM, 0xff9fc1, EMISSIVE, [-30., 690., -240.], [-47., 630., -360.], [-250., 350., -530.], 19., 6);
    profile(
        Loft,
        Profile { sides: 8, axis: [1., 0., 0.], joints: &[[0.14, 0.25, 12.], [0.5, 0.625, 13.]], ..form(ARM, 0xedaa4b, BRASS) },
        &[
            [-35., 760., 61.6, 53., 58., 0.],
            [24., 825., 184.8, 45., 48., 0.],
            [45., 950., 323.4, 35., 38., 0.],
            [28., 1032., 415.8, 29., 26., 0.],
            [16., 1099., 492.8, 21., 20., 0.],
            [8., 1130., 546.7, 32., 31., 0.],
            [-36., 1110., 623.7, 21., 19., 0.],
            [-96., 1068., 693., 14., 11., 0.],
            [-220., 1025., 770., 2., 2., 0.],
        ],
    );
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(ELBOW, 0xff98d2, HORN) },
        &[
            [45., 950., 323.4, 21., 17., 0.],
            [-20.367, 832.7525, 310.4486, 12., 10., 0.],
            [-85.734, 715.505, 297.4972, 17., 14., 0.],
            [-130.932, 598.2575, 270.2546, 8., 7., 0.],
            [-176.13, 481.01, 243.012, 4., 4., 0.],
        ],
    );
    spike(ELBOW, 0xffe2ae, BONE, [-176.13, 481.01, 243.012], [-196.13, 463.01, 243.012], [-229.13, 445.01, 259.012], 9., 6);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(ELBOW, 0xff98d2, HORN) },
        &[
            [16., 1099., 492.8, 21., 17., 0.],
            [-39.145, 1000.0875, 489.6738, 12., 10., 0.],
            [-94.29, 901.175, 486.5476, 17., 14., 0.],
            [-132.42, 802.2625, 479.9718, 8., 7., 0.],
            [-170.55, 703.35, 473.396, 4., 4., 0.],
        ],
    );
    spike(ELBOW, 0xffe2ae, BONE, [-170.55, 703.35, 473.396], [-190.55, 685.35, 473.396], [-223.55, 667.35, 489.396], 9., 6);
    profile(
        Loft,
        Profile { sides: 6, steps: 1, crease: 23., axis: [1., 0., 0.], ..form(HAND, 0xff98d2, HORN) },
        &[
            [-36., 1110., 623.7, 21., 17., 0.],
            [-79.578, 1031.835, 628.166, 12., 10., 0.],
            [-123.156, 953.67, 632.632, 17., 14., 0.],
            [-153.288, 875.505, 642.026, 8., 7., 0.],
            [-183.42, 797.34, 651.42, 4., 4., 0.],
        ],
    );
    spike(HAND, 0xffe2ae, BONE, [-183.42, 797.34, 651.42], [-203.42, 779.34, 651.42], [-236.42, 761.34, 667.42], 9., 6);
    spike(HAND, 0xffe2ae, BONE, [8., 1130., 546.7], [55., 1194., 565.7], [104., 1232., 499.7], 30., 6);
    profile(
        Ribbon,
        Profile {
            sides: 7,
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            axis: [1., 0., 0.],
            pleats: 3.,
            amplitude: 0.008,
            ..form(ARM, 0x992e71, MEMBRANE)
        },
        &[
            [-55., 760., 90., 60., 10., 0.],
            [-135., 700., 270., 150., 36., 0.],
            [-180., 580., 440., 89., 35., 0.],
            [-342., 200., 595., 4., 3., 0.],
        ],
    );
    spike(ARM, 0xff9fc1, EMISSIVE, [-30., 690., 240.], [-47., 630., 360.], [-250., 350., 530.], 19., 6);

    // Train
    profile(
        Ribbon,
        Profile {
            steps: 3,
            gloss: 0.24,
            crease: 37.,
            joints: &[[0.09, 0.29, 20.], [0.3, 0.5, 21.], [0.51, 0.71, 22.]],
            pleats: 3.,
            amplitude: 0.006,
            ..form(19, 0xb43a91, CLOTH)
        },
        &[
            [-36., 807., 0., 72., 21., 0.],
            [-127., 725., 0., 103., 40., 0.],
            [-154., 551., 0., 135., 42., 0.],
            [-196., 364., 6., 154., 51., 0.],
            [-252., 199., 19., 142., 49., 0.],
            [-368., 85., 63., 71., 16., 0.],
        ],
    );
    append(m, finish());
}
