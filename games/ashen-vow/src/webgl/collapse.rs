//! Nine keepers, nine deaths. Each is a short list of drawings on the keeper's
//! own joints. The body leaves the exact pose of the killing blow and only ever
//! sinks from there: hips and head never rise again. One joint
//! stays on its spot of the road through every phase, and whatever is lowest
//! carries the weight. Hair, cloth and weapon come to rest after the body.
use super::{contact::turn, rig::Rig, world, Mat, V};
use glam::DQuat as Quat;

fn smooth(v: f64) -> f64 {
    let v = v.clamp(0., 1.);
    v * v * (3. - 2. * v)
}
/// One drawing. Angles are degrees in the picture, seen with the keeper
/// facing right: a trunk leans forward, a limb swings forward from hanging.
#[derive(Clone, Copy)]
struct Key {
    t: f64,
    /// The road stops it here: 1 is a knee, 2 the whole trunk.
    hit: u8,
    /// The joint that keeps its spot on the road on the way to this drawing.
    pin: &'static str,
    /// Travel away from the hero on the way.
    slide: f64,
    /// Turn towards the camera, and roll about the spine the same way.
    yaw: f64,
    roll: f64,
    /// Lean of the hips, chest and head, and the head's turn to the camera.
    trunk: [f64; 4],
    /// Upper bone, lower bone, hand or sole, spread to the side.
    arm: [f64; 4],
    off_arm: [f64; 4],
    leg: [f64; 4],
    off_leg: [f64; 4],
    /// Height left in the skirt of a robe, and its swing.
    robe: [f64; 2],
}
const STAND: Key = Key {
    t: 0.,
    hit: 0,
    pin: "foot",
    slide: 0.,
    yaw: 12.,
    roll: 0.,
    trunk: [0.; 4],
    arm: [0., 10., 0., 12.],
    off_arm: [0., 10., 0., 12.],
    leg: [0., 0., 0., 4.],
    off_leg: [0., 0., 0., 4.],
    robe: [1., 0.],
};
const HEELS: [f64; 4] = [62., -86., -160., 12.];
/// Where the weapon ends up, in body heights from the spot of the blow.
struct Drop {
    /// When the fist opens and how long the weapon falls.
    at: f64,
    fall: f64,
    /// Rest of its middle: along the road and towards the camera.
    to: [f64; 2],
    /// Its tip points to the hero or away from him. Zero keeps it upright.
    tip: f64,
    /// Half its thickness as it lies.
    lie: f64,
}
/// How the loose parts follow: joint name, share of the turn they refuse, and
/// how far they sink to the road once the body is down.
type Hang = (&'static str, f64, f64);
struct Death {
    /// The weapon arm once he is beaten: his guard is knocked wide open, away
    /// from the hero. Upper arm, forearm, the way the point looks and spread,
    /// each from hanging straight down, forwards and up.
    open: [f64; 4],
    /// The drawing the last cut drives him into, before he starts to fall, and
    /// how far it pushes him back.
    recoil: Key,
    shove: f64,
    keys: &'static [Key],
    drop: Option<Drop>,
    /// A part that breaks off the back.
    part: Option<(&'static str, Drop)>,
    hang: &'static [Hang],
    /// Reach of body and weapon through the whole fall, in body heights.
    span: [f64; 2],
}
// Both knees, a long sway, then the mountain folds over its own fists.
const ONI: Death = Death {
    open: [-70., -60., 262., 34.],
    recoil: Key { yaw: 34., trunk: [-8., -24., -44., 34.], arm: [-84., -70., 262., 40.], off_arm: [80., 120., 0., 60.], leg: [56., -30., -50., 16.], off_leg: [30., -70., -90., 16.], ..STAND },
    shove: 0.00,
    drop: Some(Drop { at: 0.03, fall: 0.3, to: [0.54, 0.28], tip: 1., lie: 0.12 }),
    part: None,
    span: [-1.1, 0.95],
    hang: &[("mane", 0.7, 0.2), ("hair", 0.7, 0.2)],
    keys: &[
        Key { t: 0.16, trunk: [10., 18., 20., 0.], arm: [0., 30., 0., 34.], off_arm: [-10., 14., 0., 34.], leg: [48., -66., -90., 12.], off_leg: [34., -80., -120., 12.], ..STAND },
        Key { t: 0.36, hit: 1, trunk: [18., 32., 50., 0.], arm: [16., 30., 0., 24.], off_arm: [6., 30., 0., 24.], leg: [40., -84., -150., 12.], off_leg: [36., -84., -150., 12.], ..STAND },
        Key { t: 0.54, pin: "knee", trunk: [20., 34., 54., 8.], arm: [-2., 14., 0., 24.], off_arm: [-8., 10., 0., 24.], leg: [50., -88., -160., 12.], off_leg: [48., -88., -160., 12.], ..STAND },
        Key { t: 0.84, hit: 2, pin: "knee", trunk: [52., 82., 96., 20.], arm: [38., 80., 0., 30.], off_arm: [46., 86., 0., 30.], leg: HEELS, off_leg: HEELS, ..STAND },
        Key { t: 1.02, pin: "knee", trunk: [53., 85., 100., 24.], arm: [38., 82., 0., 32.], off_arm: [46., 87., 0., 32.], leg: HEELS, off_leg: HEELS, ..STAND },
    ],
};
// The burning sword slips from his fist. He hangs on his knees for a breath,
// then folds over his shoulder onto the road and lies under his cape.
const LORD: Death = Death {
    open: [-120., -150., 232., 30.],
    recoil: Key { yaw: -14., trunk: [16., -14., -46., -30.], arm: [-140., -160., 244., 36.], off_arm: [-50., -20., 0., 50.], leg: [70., -40., -20., 14.], off_leg: [20., -80., -100., 14.], ..STAND },
    shove: 0.00,
    drop: Some(Drop { at: 0.03, fall: 0.3, to: [0.52, 0.3], tip: 1., lie: 0.05 }),
    part: None,
    span: [-1.2, 1.],
    hang: &[("hair", 0.12, 0.3), ("train", 0.12, 0.), ("scarf", 0.05, 0.)],
    keys: &[
        Key { t: 0.16, trunk: [12., 24., 22., 0.], arm: [20., 50., 0., 16.], off_arm: [0., 40., 0., 20.], leg: [60., -50., -30., 10.], off_leg: [10., -84., -110., 10.], ..STAND },
        Key { t: 0.38, hit: 1, trunk: [14., 26., 42., 6.], arm: [0., 24., 0., 18.], off_arm: [6., 60., 0., 14.], leg: [44., -84., -150., 10.], off_leg: [38., -86., -150., 10.], ..STAND },
        Key { t: 0.58, pin: "knee", trunk: [16., 28., 46., 14.], arm: [-4., 14., 0., 20.], off_arm: [10., 70., 0., 12.], leg: [54., -88., -160., 12.], off_leg: [50., -88., -160., 12.], ..STAND },
        Key { t: 0.88, hit: 2, pin: "knee", yaw: 8., roll: 0., trunk: [84., 87., 80., 50.], arm: [110., 60., 0., 34.], off_arm: [20., 80., 0., 20.], leg: [-70., -90., -170., 14.], off_leg: [-78., -92., -170., 8.], ..STAND },
        Key { t: 1.04, pin: "knee", yaw: 8., roll: 0., trunk: [86., 90., 86., 58.], arm: [112., 64., 0., 36.], off_arm: [16., 80., 0., 22.], leg: [-73., -90., -170., 16.], off_leg: [-81., -91., -170., 8.], ..STAND },
    ],
};
// The wings stop. It drops on its chest, and neck and wings lie out last.
const WYRM: Death = Death {
    open: [0.; 4],
    recoil: Key { yaw: 20., trunk: [-24., -44., -84., 30.], arm: [30., 0., 0., 76.], off_arm: [40., 0., 0., 84.], leg: [70., -10., 0., 20.], off_leg: [50., -20., 0., 24.], ..STAND },
    shove: 0.10,
    drop: None,
    part: None,
    span: [-0.75, 1.75],
    hang: &[("tail", 0.4, 0.8), ("spine", 0.1, 1.), ("wrist", 0., 1.), ("hair", 0.2, 0.)],
    keys: &[
        Key { t: 0.25, pin: "hips", yaw: 14., trunk: [22., 22., -8., 0.], arm: [0., 0., 0., 56.], off_arm: [0., 0., 0., 60.], leg: [20., -40., -30., 12.], off_leg: [4., -50., -40., 12.], ..STAND },
        Key { t: 0.45, hit: 2, pin: "hips", yaw: 14., trunk: [52., 58., 14., 0.], arm: [0., 0., 0., 30.], off_arm: [0., 0., 0., 40.], leg: [20., -76., -70., 20.], off_leg: [0., -84., -80., 20.], ..STAND },
        Key { t: 0.57, pin: "hips", yaw: 14., trunk: [58., 64., 10., 6.], arm: [0., 0., 0., 24.], off_arm: [0., 0., 0., 34.], leg: [10., -80., -80., 24.], off_leg: [-10., -88., -90., 24.], ..STAND },
        Key { t: 0.78, hit: 1, pin: "hips", yaw: 14., trunk: [80., 92., 4., 14.], arm: [0., 0., 0., -26.], off_arm: [40., 0., 0., -66.], leg: [-30., -94., -150., 30.], off_leg: [-44., -98., -150., 30.], ..STAND },
        Key { t: 0.96, pin: "hips", yaw: 14., trunk: [82., 95., 8., 18.], arm: [0., 0., 0., -30.], off_arm: [45., 0., 0., -75.], leg: [-34., -94., -150., 32.], off_leg: [-48., -98., -150., 32.], ..STAND },
    ],
};
// The float fails. The robe sinks into itself and she folds into a last bow.
const RIVER: Death = Death {
    open: [-60., -90., 236., 30.],
    recoil: Key { yaw: 24., trunk: [-10., -30., -56., 20.], arm: [-80., -110., 250., 40.], off_arm: [70., 110., 0., 60.], robe: [0.9, 26.], ..STAND },
    shove: 0.05,
    drop: Some(Drop { at: 0.03, fall: 0.3, to: [0.46, 0.24], tip: 1., lie: 0.04 }),
    part: None,
    span: [-1.08, 0.9],
    hang: &[("scarf", 0.2, 0.), ("tide", 0.5, 0.9), ("ofuda", 0.95, 0.), ("lantern", 0., 0.)],
    keys: &[
        Key { t: 0.18, pin: "hips", trunk: [-12., -26., -40., 10.], arm: [36., 56., 0., 24.], off_arm: [-6., 30., 0., 30.], robe: [0.76, 16.], ..STAND },
        Key { t: 0.46, hit: 1, pin: "hips", trunk: [6., 12., 22., 0.], arm: [24., 50., 0., 16.], off_arm: [16., 50., 0., 16.], robe: [0.54, 0.], ..STAND },
        Key { t: 0.6, pin: "hips", trunk: [8., 16., 28., 10.], arm: [18., 60., 0., 12.], off_arm: [14., 60., 0., 12.], robe: [0.48, 0.], ..STAND },
        Key { t: 0.9, hit: 2, pin: "hips", trunk: [30., 62., 62., 16.], arm: [48., 82., 0., 18.], off_arm: [56., 86., 0., 18.], robe: [0.34, 0.], ..STAND },
        Key { t: 1.03, pin: "hips", trunk: [32., 66., 68., 16.], arm: [48., 84., 0., 18.], off_arm: [56., 87., 0., 18.], robe: [0.32, 0.], ..STAND },
    ],
};
// The roots give and she sinks into her robe like a dead tree, then hangs back
// over her vines.
const THORN: Death = Death {
    open: [-80., -110., 228., 34.],
    recoil: Key { yaw: 48., trunk: [-4., -18., -26., 50.], arm: [-100., -130., 246., 46.], off_arm: [60., 30., 0., 60.], robe: [0.86, -18.], ..STAND },
    shove: 0.04,
    drop: Some(Drop { at: 0.03, fall: 0.32, to: [0.48, 0.24], tip: 1., lie: 0.05 }),
    part: None,
    span: [-1.12, 1.2],
    hang: &[("scarf", 0.6, 0.6), ("hair", 0.5, 0.), ("vine", 0.2, 0.95)],
    keys: &[
        Key { t: 0.18, pin: "hips", yaw: 30., trunk: [-8., -22., -30., 34.], arm: [40., 70., 0., 34.], off_arm: [-50., -60., 0., 40.], robe: [0.74, -10.], ..STAND },
        Key { t: 0.4, hit: 1, pin: "hips", trunk: [4., 8., 14., 4.], arm: [20., 40., 0., 38.], off_arm: [-50., -50., 0., 42.], robe: [0.58, 0.], ..STAND },
        Key { t: 0.56, pin: "hips", trunk: [-4., -8., -10., 10.], arm: [6., 20., 0., 40.], off_arm: [-50., -40., 0., 44.], robe: [0.46, 2.], ..STAND },
        Key { t: 0.86, hit: 2, pin: "hips", trunk: [-26., -52., -70., 24.], arm: [-20., -10., 0., 40.], off_arm: [-50., -30., 0., 50.], robe: [0.34, 6.], ..STAND },
        Key { t: 1.03, pin: "hips", trunk: [-27., -55., -76., 28.], arm: [-26., -12., 0., 42.], off_arm: [-50., -30., 0., 50.], robe: [0.33, 6.], ..STAND },
    ],
};
// The sword goes first. Both knees, and he pitches onto his chest with his
// face turned to the player.
const RONIN: Death = Death {
    open: [-50., -70., 254., 26.],
    recoil: Key { yaw: 60., trunk: [-8., -28., -20., 60.], arm: [-90., -110., 268., 40.], off_arm: [40., 90., 0., 50.], leg: [50., -30., -20., 14.], off_leg: [-10., -60., -90., 10.], ..STAND },
    shove: 0.03,
    drop: Some(Drop { at: 0.03, fall: 0.28, to: [0.5, 0.24], tip: 1., lie: 0.04 }),
    part: None,
    span: [-1.17, 1.],
    hang: &[("scarf", 0.2, 0.), ("mantle", 0.12, 0.), ("hair", 0.4, 0.9), ("scabbard", 0.9, 0.9)],
    keys: &[
        Key { t: 0.16, trunk: [10., 18., 20., 0.], arm: [-10., 24., 0., 22.], off_arm: [-10., 30., 0., 20.], leg: [50., -64., -90., 8.], off_leg: [30., -80., -110., 8.], ..STAND },
        Key { t: 0.36, hit: 1, trunk: [14., 26., 42., 0.], arm: [0., 20., 0., 14.], off_arm: [20., 70., 0., 10.], leg: [40., -84., -150., 8.], off_leg: [36., -84., -150., 8.], ..STAND },
        Key { t: 0.54, pin: "knee", trunk: [18., 30., 46., 14.], arm: [-6., 10., 0., 14.], off_arm: [16., 80., 0., 8.], leg: [46., -88., -160., 8.], off_leg: [44., -88., -160., 8.], ..STAND },
        Key { t: 0.84, hit: 2, pin: "knee", trunk: [84., 86., 78., 50.], arm: [70., 84., 0., 40.], off_arm: [-60., -84., 0., 30.], leg: [-78., -88., -170., 8.], off_leg: [-80., -90., -170., 8.], ..STAND },
        Key { t: 1.03, pin: "knee", trunk: [85., 89., 84., 60.], arm: [72., 85., 0., 42.], off_arm: [-62., -86., 0., 34.], leg: [-80., -88., -170., 8.], off_leg: [-82., -89., -170., 8.], ..STAND },
    ],
};
// Sits down so hard that the road rings, and rolls onto his back like a bell
// off its beam.
const BELL: Death = Death {
    open: [-130., -160., 214., 30.],
    recoil: Key { yaw: 16., trunk: [18., 34., 58., 0.], arm: [-90., -110., 262., 40.], off_arm: [-60., -30., 0., 50.], leg: [40., -40., -20., 12.], off_leg: [20., -50., -50., 12.], ..STAND },
    shove: 0.10,
    drop: Some(Drop { at: 0.03, fall: 0.32, to: [0.56, 0.28], tip: 1., lie: 0.13 }),
    part: None,
    span: [-1.13, 1.3],
    hang: &[("scarf", 0.3, 0.), ("mantle", 0.3, 0.6)],
    keys: &[
        Key { t: 0.16, trunk: [0., 0., 4., 0.], arm: [0., 30., 0., 34.], off_arm: [-10., 24., 0., 34.], leg: [80., -40., 0., 12.], off_leg: [60., -60., -20., 12.], ..STAND },
        Key { t: 0.42, hit: 2, pin: "hips", slide: 0.14, trunk: [-16., -14., -6., 0.], arm: [-10., 30., 0., 30.], off_arm: [-10., 30., 0., 30.], leg: [84., 54., 60., 16.], off_leg: [80., 46., 56., 16.], robe: [0.62, 34.], ..STAND },
        Key { t: 0.58, pin: "hips", trunk: [-28., -28., -18., 6.], arm: [0., 40., 0., 40.], off_arm: [0., 40., 0., 40.], leg: [86., 60., 70., 18.], off_leg: [82., 54., 66., 18.], robe: [0.6, 30.], ..STAND },
        Key { t: 0.88, hit: 2, pin: "hips", trunk: [-80., -84., -76., 20.], arm: [-70., -60., 0., 50.], off_arm: [-60., -40., 0., 60.], leg: [98., 40., 60., 20.], off_leg: [94., 30., 56., 24.], robe: [0.6, 10.], ..STAND },
        Key { t: 1.04, pin: "hips", trunk: [-82., -87., -80., 26.], arm: [-74., -66., 0., 54.], off_arm: [-64., -44., 0., 64.], leg: [94., 70., 74., 22.], off_leg: [92., 62., 70., 26.], robe: [0.58, 8.], ..STAND },
    ],
};
// Turns on his heel to show the other face, and goes over backwards.
const TWIN: Death = Death {
    open: [-60., -80., 244., 30.],
    recoil: Key { yaw: 80., trunk: [-14., -30., -10., 70.], arm: [-90., -120., 262., 46.], off_arm: [-70., -90., 0., 60.], leg: [40., -20., 0., 12.], off_leg: [-10., -50., -70., 10.], ..STAND },
    shove: 0.06,
    drop: Some(Drop { at: 0.03, fall: 0.3, to: [0.44, 0.26], tip: 1., lie: 0.04 }),
    part: Some(("offWeapon", Drop { at: 0.1, fall: 0.32, to: [0.3, -0.24], tip: 1., lie: 0.04 })),
    span: [-0.9, 1.15],
    hang: &[("scarf", 0.1, 0.), ("mantle", 0.3, 0.6)],
    keys: &[
        Key { t: 0.16, yaw: 50., trunk: [-12., -24., -20., 40.], arm: [-6., 22., 0., 28.], off_arm: [-10., 20., 0., 32.], leg: [52., -64., -90., 8.], off_leg: [30., -80., -110., 8.], ..STAND },
        Key { t: 0.38, hit: 1, yaw: 24., trunk: [-2., -2., 2., 10.], arm: [0., 26., 0., 20.], off_arm: [0., 26., 0., 30.], leg: [44., -84., -150., 8.], off_leg: [40., -84., -150., 8.], ..STAND },
        Key { t: 0.56, pin: "knee", yaw: 28., trunk: [-12., -16., -14., 16.], arm: [-10., 16., 0., 26.], off_arm: [-14., 14., 0., 40.], leg: [58., -88., -160., 12.], off_leg: [56., -88., -160., 12.], ..STAND },
        Key { t: 0.86, hit: 2, pin: "hips", yaw: 28., trunk: [-82., -84., -80., 30.], arm: [60., 80., 0., 46.], off_arm: [70., 84., 0., 60.], leg: [98., -74., -150., 14.], off_leg: [92., -78., -155., 22.], ..STAND },
        Key { t: 1.03, pin: "hips", yaw: 28., trunk: [-85., -88., -85., 34.], arm: [66., 84., 0., 50.], off_arm: [74., 86., 0., 64.], leg: [98., -74., -150., 16.], off_leg: [92., -78., -155., 24.], ..STAND },
    ],
};
// Sinks to his knees. The disc sets behind him, stands for a moment on its rim,
// and falls over.
const SUN: Death = Death {
    open: [-90., -120., 226., 34.],
    recoil: Key { yaw: 14., trunk: [-18., -44., -70., 10.], arm: [-110., -140., 246., 60.], off_arm: [-90., -120., 0., 70.], robe: [0.9, 20.], ..STAND },
    shove: 0.05,
    drop: Some(Drop { at: 0.03, fall: 0.3, to: [0.44, 0.24], tip: 1., lie: 0.04 }),
    part: Some(("disc", Drop { at: 0.34, fall: 0.28, to: [0.5, -0.2], tip: 0., lie: 0.27 })),
    span: [-1., 0.9],
    hang: &[],
    keys: &[
        Key { t: 0.18, pin: "hips", trunk: [-10., -28., -44., 6.], arm: [50., 80., 0., 40.], off_arm: [40., 80., 0., 40.], robe: [0.76, 14.], ..STAND },
        Key { t: 0.42, hit: 1, pin: "hips", trunk: [6., 12., 22., 0.], arm: [26., 56., 0., 36.], off_arm: [26., 56., 0., 36.], robe: [0.54, 0.], ..STAND },
        Key { t: 0.58, pin: "hips", trunk: [8., 16., 26., 10.], arm: [6., 20., 0., 30.], off_arm: [6., 20., 0., 30.], robe: [0.48, 0.], ..STAND },
        Key { t: 0.88, hit: 2, pin: "hips", trunk: [30., 60., 74., 18.], arm: [20., 60., 0., 30.], off_arm: [30., 76., 0., 26.], robe: [0.34, 0.], ..STAND },
        Key { t: 1.04, pin: "hips", trunk: [31., 62., 78., 20.], arm: [18., 58., 0., 32.], off_arm: [30., 78., 0., 28.], robe: [0.33, 0.], ..STAND },
    ],
};
/// How long the blow takes to drive the body into its recoil.
const RECOIL: f64 = 0.07;
fn script(key: u32) -> Option<&'static Death> {
    Some(match key {
        100 => &ONI,
        101 => &RIVER,
        102 => &LORD,
        103 => &THORN,
        104 => &RONIN,
        105 => &BELL,
        106 => &WYRM,
        107 => &TWIN,
        108 => &SUN,
        _ => return None,
    })
}
/// Seconds until body and weapon lie still.
pub(super) fn settled(key: u32) -> Option<f64> {
    script(key).map(|d| d.keys[d.keys.len() - 1].t)
}
/// Every time the road stops it: when, where, and how hard.
pub(super) fn impacts(key: u32) -> Vec<(f64, f64, f64)> {
    let Some(d) = script(key) else {
        return vec![];
    };
    let mut x = 0.;
    let mut all = vec![];
    for k in d.keys {
        x += k.slide;
        if k.hit > 0 {
            let reach = 0.3 * k.trunk[1].to_radians().sin();
            all.push((k.t, x - reach, if k.hit == 2 { 1. } else { 0.55 }));
        }
    }
    if let Some(w) = &d.drop {
        all.push((w.at + w.fall, w.to[0], 0.4));
    }
    all
}
/// How far the body and its weapon reach to each side while it falls and when
/// it lies, in body heights.
pub(super) fn span(key: u32) -> Option<[f64; 2]> {
    script(key).map(|d| d.span)
}

const BODY: [&str; 17] = [
    "hips", "lumbar", "torso", "neck", "head", "arm", "elbow", "hand", "offArm", "offElbow", "offHand",
    "thigh", "knee", "foot", "offThigh", "offKnee", "offFoot",
];
/// What can touch the road, and how far the flesh reaches below the joint.
const TOUCH: [(&str, f64); 13] = [
    ("hips", 0.09),
    ("torso", 0.1),
    ("neck", 0.07),
    ("head", 0.09),
    ("elbow", 0.035),
    ("offElbow", 0.035),
    ("hand", 0.035),
    ("offHand", 0.035),
    ("knee", 0.05),
    ("offKnee", 0.05),
    ("foot", 0.045),
    ("offFoot", 0.045),
    ("arm", 0.06),
];
/// How far a robe hangs below its joint. Under it, nothing else stands.
fn hem(key: u32) -> f64 {
    match key {
        101 => 0.53,
        103 => 0.51,
        108 => 0.37,
        _ => 0.,
    }
}
fn z(a: f64) -> Quat {
    Quat::from_rotation_z(a.to_radians())
}
fn y(a: f64) -> Quat {
    Quat::from_rotation_y(-a.to_radians())
}
/// Turns of the root and of every joint of BODY, each relative to its parent.
fn turns(k: &Key, wings: bool) -> (Quat, [Quat; 17]) {
    let [h, c, n, face] = k.trunk;
    let limb = |v: [f64; 4], near: f64, sole: bool| {
        let out = |a: f64| Quat::from_rotation_x(-near * a.to_radians());
        if wings && !sole {
            // A wing beats about the spine.
            let up = z(v[0]) * out(v[3]);
            return [up, up * out(v[1]), up * out(v[1])];
        }
        let up = z(v[0]) * out(v[3]);
        let low = z(v[1]) * out(0.4 * v[3]);
        [up, low, if sole { z(v[2]) } else { low * z(v[2]) }]
    };
    let hips = z(-h);
    let chest = z(-c);
    let (a, b) = (limb(k.arm, 1., false), limb(k.off_arm, -1., false));
    let (l, m) = (limb(k.leg, 1., true), limb(k.off_leg, -1., true));
    let whole = [
        hips, z(-0.5 * (h + c)), chest, if wings { chest } else { z(-0.5 * (c + n)) }, z(-n) * y(face), a[0], a[1], a[2], b[0], b[1], b[2], l[0], l[1], l[2], m[0], m[1], m[2],
    ];
    const FROM: [usize; 17] = [0, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
    let mut local = whole;
    for i in 1..17 {
        local[i] = whole[FROM[i]].inverse() * whole[i];
    }
    (y(k.yaw) * z(-h) * y(k.roll) * z(h), local)
}
fn between(a: &Key, b: &Key, u: f64) -> Key {
    let m = |a: f64, b: f64| a + (b - a) * u;
    let v = |a: [f64; 4], b: [f64; 4]| std::array::from_fn(|i| m(a[i], b[i]));
    Key {
        yaw: m(a.yaw, b.yaw),
        roll: m(a.roll, b.roll),
        trunk: v(a.trunk, b.trunk),
        arm: v(a.arm, b.arm),
        off_arm: v(a.off_arm, b.off_arm),
        leg: v(a.leg, b.leg),
        off_leg: v(a.off_leg, b.off_leg),
        robe: [m(a.robe[0], b.robe[0]), m(a.robe[1], b.robe[1])],
        ..*b
    }
}
/// Weight speeds up until the road stops it dead.
fn pace(a: u8, b: u8, u: f64) -> f64 {
    match (a > 0, b > 0) {
        (_, true) => u.powf(if b == 2 { 2. } else { 1.7 }),
        (true, _) => 1. - (1. - u) * (1. - u),
        _ => smooth(u),
    }
}

/// The joints on the last frame of the living body.
#[derive(Clone)]
pub(super) struct Frozen {
    joints: Vec<(V, Quat)>,
    scales: Vec<V>,
    pos: V,
    q: Quat,
    /// Root and pinned joint at the start of every phase, from the blow.
    pins: Vec<f64>,
    clear: f64,
    /// Lowest that hips and head have been. They never rise above it.
    cap: [f64; 2],
    /// The side the head already hangs to: 1 is towards the camera.
    side: f64,
    /// The weapon as the fist lets it go, from the spot of the blow.
    loose: [Option<Mat>; 2],
    /// The joints and the root at the far end of the recoil.
    driven: Vec<Quat>,
    /// Which way each thigh was drawn last, and when.
    thighs: [Option<V>; 2],
    drawn: f64,
    thrown: Quat,
    /// Loose parts on the last drawing, as they hang in the picture.
    hung: Vec<Option<Quat>>,
    wrist: Quat,
    at: f64,
    floor: f64,
}
impl Frozen {
    pub fn new(r: &Rig) -> Self {
        Self {
            joints: r.bones.iter().map(|b| (b.pos, b.q)).collect(),
            scales: r.bones.iter().map(|b| b.scale).collect(),
            pos: r.root.pos,
            q: r.root.q,
            pins: vec![],
            clear: 0.,
            cap: [f64::INFINITY; 2],
            side: 1.,
            loose: [None; 2],
            driven: vec![],
            thighs: [None; 2],
            drawn: 0.,
            thrown: r.root.q,
            hung: vec![None; r.bones.len()],
            wrist: Quat::IDENTITY,
            at: 0.,
            floor: 0.,
        }
    }
    /// Hand the joints back as they were for the next fight.
    pub fn restore(&self, r: &mut Rig) {
        for ((b, &(p, q)), &s) in r.bones.iter_mut().zip(&self.joints).zip(&self.scales) {
            (b.pos, b.q, b.scale) = (p, q, s);
        }
    }
    /// The root's turn as if the keeper faced right.
    fn unmirror(r: &Rig, q: Quat) -> Quat {
        if r.root.scale.x < 0. { Quat::from_xyzw(q.x, -q.y, -q.z, q.w) } else { q }
    }
    /// Joints and root turn of phase `i`, `u` of the way through.
    fn set(&self, r: &mut Rig, d: &Death, i: usize, u: f64, hit: f64) {
        let wings = r.key == 106;
        let (root, local, w) = if i == 0 {
            let (root, local) = turns(&d.keys[0], wings);
            (root, local, u)
        } else {
            let (root, local) = turns(&between(&d.keys[i - 1], &d.keys[i], u), wings);
            (root, local, 1.)
        };
        r.root.q = Self::unmirror(r, Self::unmirror(r, self.q).slerp(Self::unmirror(r, self.thrown), hit).slerp(root, w));
        if r.has("skirt") {
            let start = i.checked_sub(1).map_or([1. + (d.recoil.robe[0] - 1.) * hit, d.recoil.robe[1] * hit], |j| d.keys[j].robe);
            let [k, swing] = [0, 1].map(|n| start[n] + (d.keys[i].robe[n] - start[n]) * u);
            r.edit("skirt").q = z(swing);
            self.sink(r, k);
        }
        for (name, q) in BODY.iter().zip(local) {
            if r.has(name) {
                let j = r.index(name);
                r.bones[j].q = self.joints[j].1.slerp(self.driven[j], hit).slerp(q, w);
            }
        }
    }
    /// Find the far end of the recoil, and hand the struck pose back.
    fn drive(&mut self, r: &mut Rig, d: &Death) {
        let (root, local) = turns(&Key { arm: [d.recoil.arm[0], d.recoil.arm[1], 0., d.recoil.arm[3]], ..d.recoil }, r.key == 106);
        r.root.q = Self::unmirror(r, root);
        for (name, q) in BODY.iter().zip(local) {
            if r.has(name) {
                r.edit(name).q = q;
            }
        }
        if d.drop.is_some() {
            point(r, d.recoil.arm[2], f64::NEG_INFINITY, 1.);
        }
        self.thrown = r.root.q;
        self.driven = r.bones.iter().map(|b| b.q).collect();
        r.root.q = self.q;
        for (b, &(_, q)) in r.bones.iter_mut().zip(&self.joints) {
            b.q = q;
        }
    }
    fn heights(r: &Rig, floor: f64) -> [f64; 2] {
        ["hips", "head"].map(|n| r.point(n).y - floor)
    }
    /// Pose a moment of the fall and stand it on the road. Where hips or head
    /// would rise, the knees give way and the back bends until they do not.
    fn settle(&self, r: &mut Rig, d: &Death, (i, u, hit): (usize, f64, f64), floor: f64, air: f64) {
        self.set(r, d, i, u, hit);
        let size = r.root.scale.y;
        r.root.pos = V::ZERO;
        r.root.pos.y = floor - Self::lowest(r) + air;
        let [hips, head] = Self::heights(r, floor);
        let over = (hips - self.cap[0]).max((head - self.cap[1]).min(hips - 0.16 * size)).max(0.);
        r.root.pos.y -= over;
        let robe = hem(r.key);
        if robe > 0. {
            let k = r.bone("skirt").scale.y - (over - air).max(0.) / (robe * size);
            self.sink(r, k.max(0.3));
        } else {
            // Knees and shins the road holds up splay out to their own side.
            for (joint, end, pad, out) in [("thigh", "knee", 0.05, 1.), ("knee", "foot", 0.045, 1.), ("offThigh", "offKnee", 0.05, -1.), ("offKnee", "offFoot", 0.045, -1.)] {
                if !r.has(end) {
                    continue;
                }
                let (from, to) = (r.point(joint), r.point(end));
                let low = floor + pad * size;
                let (v, long) = (to - from, (to - from).length());
                if to.y >= low {
                    continue;
                }
                let dy = (low - from.y).clamp(-long, long);
                let flat = (long * long - dy * dy).max(0.).sqrt();
                let x = v.x.clamp(-flat, flat);
                let side = out * (flat * flat - x * x).max(0.).sqrt();
                let goal = r.root.local().inverse().transform_point3(from + V::new(x, dy, side));
                let tip = r.index(end);
                turn(r, joint, tip, goal, 1.);
            }
        }
        if Self::heights(r, floor)[1] > self.cap[1] {
            let ahead = r.root.scale.x.signum();
            // Whoever goes over backwards, or is still driven back, bends to the
            // side, so that the head can pass over the hips without a jump.
            let axis = if i == 0 || d.keys[d.keys.len() - 1].trunk[1] < 0. { self.side * V::X } else { -ahead * V::Z };
            let spine: Vec<(usize, Quat)> = ["lumbar", "torso", "neck"].iter().filter(|n| r.has(n)).map(|n| (r.index(n), r.bone(n).q)).collect();
            let (mut lo, mut hi) = (0., 1.5);
            for _ in 0..12 {
                let a = 0.5 * (lo + hi);
                for &(j, q) in &spine {
                    r.bones[j].q = q;
                }
                for n in ["lumbar", "torso", "neck"] {
                    bend(r, n, axis, a / 3.);
                }
                if Self::heights(r, floor)[1] > self.cap[1] { lo = a } else { hi = a }
            }
            // What the back cannot give, the knees do.
            r.root.pos.y -= (Self::heights(r, floor)[1] - self.cap[1]).max(0.);
        }
    }
    /// A knee that meets the road splays to its own side. It swings there
    /// instead of appearing there.
    fn steady(&mut self, r: &mut Rig, age: f64) {
        const FASTEST: f64 = 34.;
        let most = FASTEST * (age - self.drawn).max(0.);
        self.drawn = age;
        for (n, (joint, end)) in [("thigh", "knee"), ("offThigh", "offKnee")].into_iter().enumerate() {
            if !r.has(end) {
                continue;
            }
            let from = r.point(joint);
            let leg = r.point(end) - from;
            let mut now = leg.normalize_or(-V::Y);
            if let Some(old) = self.thighs[n] {
                let angle = old.angle_between(now);
                if angle > most {
                    now = Quat::IDENTITY.slerp(Quat::from_rotation_arc(old, now), most / angle) * old;
                    let goal = r.root.local().inverse().transform_point3(from + now * leg.length());
                    let tip = r.index(end);
                    turn(r, joint, tip, goal, 1.);
                }
            }
            self.thighs[n] = Some(now);
        }
    }
    /// Cloth that sinks spreads out.
    fn sink(&self, r: &mut Rig, k: f64) {
        let wide = 1. + 0.3 * (1. - k);
        r.edit("skirt").scale = V::new(wide, k, wide);
        if r.key != 105 {
            for leg in ["thigh", "offThigh"] {
                r.edit(leg).scale = V::new(1., k, 1.);
            }
        }
    }
    fn lowest(r: &Rig) -> f64 {
        let size = r.root.scale.y;
        // A robe stands on its hem. What is under it does not hold it up.
        let hem = hem(r.key);
        let robe = hem > 0.;
        let joints = TOUCH
            .iter()
            .filter(|(n, _)| r.has(n) && !(r.key == 106 && matches!(*n, "arm" | "elbow" | "offElbow" | "hand" | "offHand" | "foot" | "offFoot")) && !(robe && !matches!(*n, "torso" | "neck" | "head")))
            .map(|(n, pad)| r.point(n).y - pad * size);
        let toes = ["foot", "offFoot"]
            .into_iter()
            .filter(|n| r.has(n) && !robe)
            .map(|n| r.matrix(n).transform_point3(V::new(0.11, -0.02, 0.)).y - 0.02 * size);
        let hem = robe.then(|| r.matrix("skirt").transform_point3(V::new(-0.04, -hem, 0.)).y);
        joints.chain(toes).chain(hem).fold(f64::INFINITY, f64::min)
    }
    /// Pose the rig `s` seconds into the fall and `age` seconds after the blow.
    /// The hit stop holds the fall, not the recoil. `at` is where the body stands,
    /// `floor` the road below it.
    pub fn pose(&mut self, r: &mut Rig, s: f64, age: f64, at: V, floor: f64) {
        let Some(d) = script(r.key) else {
            return;
        };
        for (b, &(p, q)) in r.bones.iter_mut().zip(&self.joints) {
            // Cloth and hair keep swinging. Only the body is frozen.
            if b.flex[0] == 0. && !matches!(b.name.as_str(), "hair" | "scarf" | "tail") && b.ember == 0. {
                (b.pos, b.q) = (p, q);
            }
        }
        let size = r.root.scale.y;
        self.floor = floor;
        if self.pins.is_empty() {
            r.root.q = self.q;
            r.root.pos = V::new(0., self.pos.y, 0.);
            self.clear = ((Self::lowest(r) - floor) / size).max(0.);
            self.cap = Self::heights(r, floor);
            self.drive(r, d);
            self.side = if r.point("head").z < r.point("hips").z { -1. } else { 1. };
            let mut x = 0.;
            for (i, k) in d.keys.iter().enumerate() {
                // Where the pinned joint stands as the phase begins.
                r.root.pos.x = x;
                self.pins.push(r.point(k.pin).x);
                self.set(r, d, i, 1., 1.);
                r.root.pos.x = 0.;
                x = self.pins[i] - r.point(k.pin).x + k.slide * size;
            }
        }
        let last = d.keys.len() - 1;
        let i = d.keys.iter().position(|k| k.t > s).unwrap_or(last);
        let (k, before) = (&d.keys[i], i.checked_sub(1).map(|j| &d.keys[j]));
        let from = before.map_or(0., |b| b.t);
        let u = ((s - from) / (k.t - from)).clamp(0., 1.);
        let u = pace(before.map_or(0, |b| b.hit), k.hit, u);
        // Struck in the air, it drops like a stone until the first thud.
        let land = d.keys.iter().find(|k| k.hit > 0).map_or(0.4, |k| k.t);
        let air = self.clear * (1. - (s / land).powi(2)).max(0.) * size;
        let hit = 1. - (1. - (age / RECOIL).clamp(0., 1.)).powf(1.2);
        self.settle(r, d, (i, u, hit), floor, air);
        self.steady(r, age);
        let now = Self::heights(r, floor);
        self.cap = [0, 1].map(|n| self.cap[n].min(now[n]));
        r.root.pos.z = at.z;
        r.root.pos.x = at.x + self.pins[i] - r.point(k.pin).x + (k.slide * u + d.shove * hit) * size;
        r.root.pos.z += at.z - r.point("hips").z;
        if r.key == 107 {
            self.wrist = r.bone("offHand").q;
        }
        halo(r);
        if let Some(w) = &d.drop {
            if s >= w.at && r.has("weapon") {
                self.let_go(r, 0, "weapon", w, s - w.at, at, floor);
            }
        }
        if let Some((name, w)) = &d.part {
            if s >= w.at && r.has(name) {
                self.let_go(r, 1, name, w, s - w.at, at, floor);
            }
        }
    }
    /// Loose parts keep hanging as gravity had them, whichever way the body
    /// below them turns, and come to rest on the road.
    pub fn drape(&mut self, r: &mut Rig, s: f64) {
        let Some(d) = script(r.key) else {
            return;
        };
        let size = r.root.scale.y;
        let dt = (s - self.at).max(0.);
        self.at = s;
        let root = Self::unmirror(r, r.root.q);
        let was = Self::unmirror(r, self.q);
        let end = d.keys[d.keys.len() - 1].t;
        // What has come to rest stays as it lies.
        let follow = (1. - (-dt * 16.).exp()) * (1. - smooth((s - end + 0.12) / 0.16));
        if r.key == 107 {
            // The second blade follows the hair in life, and the arm in death.
            let j = r.index("offHand");
            r.bones[j].q = self.wrist;
        }
        if matches!(r.key, 102 | 104) {
            // The cape loses its last swing and lies along the back.
            let calm = smooth(s / 0.6);
            for b in r.bones.iter_mut().filter(|b| ["train", "mantle", "scarf"].iter().any(|n| b.name.starts_with(n))) {
                b.q = b.q.slerp(Quat::IDENTITY, calm);
            }
        }
        let base: Vec<Quat> = r.bones.iter().map(|b| b.q).collect();
        for i in 0..r.bones.len() {
            let name = r.bones[i].name.clone();
            let Some(&(_, share, sink)) = d.hang.iter().find(|h| name.starts_with(h.0)) else {
                continue;
            };
            let (mut now, mut alive) = (Quat::IDENTITY, Quat::IDENTITY);
            let mut j = r.bones[i].parent;
            while let Some(k) = j {
                now = r.bones[k].q * now;
                let loose = d.hang.iter().any(|h| r.bones[k].name.starts_with(h.0));
                alive = if loose { base[k] } else { self.joints[k].1 } * alive;
                j = r.bones[k].parent;
            }
            let (parent, alive) = ((root * now).normalize(), (was * alive * base[i]).normalize());
            let goal = (parent * base[i]).slerp(alive, share);
            // The Twin comes down on his cape and pins it.
            let pinned = matches!(r.key, 105 | 107) && name.starts_with("mantle");
            let follow = if pinned { follow * (1. - smooth((s - 0.6) / 0.14)) } else { follow };
            let mut q = self.hung[i].map_or(goal, |old| old.slerp(goal, follow));
            // Its far end lands on the road, never under it.
            r.bones[i].q = (parent.inverse() * q).normalize();
            let far = tail(r, i);
            let m = r.root.local() * world(&r.bones, i);
            let (a, b) = (m.w_axis.truncate(), m.transform_point3(far));
            let cape = name.starts_with("mantle");
            let pad = if name.starts_with("train") { 0.06 } else if cape { 0.1 } else if name.starts_with("wrist") { 0.26 } else { 0.03 };
            let low = self.floor + pad * size;
            let down = b.y + (low - b.y) * sink * smooth((s - 0.45 * end) / (0.55 * end));
            let to = down.max(low);
            let long = (b - a).length();
            // On the ones who go over backwards the cape spreads out past the head.
            let back = -r.root.scale.x.signum();
            let lag = (b.x - a.x) * back;
            let over = matches!(r.key, 105 | 107) && name.starts_with("mantle") && s > 0.5;
                        let (behind, steep) = if over {
                (lag.max(0.92 * long), 0.35)
            } else {
                (lag, 0.98)
            };
            if ((to - b.y).abs() > 1e-4 || over) && long > 1e-3 {
                let dy = (to - a.y).clamp(-steep * long, steep * long);
                let flat = V::new(behind * back, 0., b.z - a.z);
                let side = flat.normalize_or(V::X) * (long * long - dy * dy).sqrt();
                let turn = Quat::from_rotation_arc((b - a) / long, (side + V::Y * dy) / long);
                q = (Self::unmirror(r, turn) * q).normalize();
                r.bones[i].q = (parent.inverse() * q).normalize();
            }
            self.hung[i] = Some(q);
        }
    }
    /// The weapon leaves the hand, falls on its own and rings once on the road.
    #[allow(clippy::too_many_arguments)]
    fn let_go(&mut self, r: &mut Rig, slot: usize, name: &str, w: &Drop, age: f64, at: V, floor: f64) {
        let size = r.root.scale.y;
        let home = V::new(at.x, 0., at.z);
        let from = *self.loose[slot].get_or_insert_with(|| Mat::from_translation(-home) * r.matrix(name));
        let from = Mat::from_translation(home) * from;
        let long = if w.tip == 0. { V::ZERO } else { r.bone("tip").pos };
        let tip = from.transform_vector3(long);
        let mid = from.w_axis.truncate() + tip * 0.45;
        let u = (age / w.fall).min(1.);
        let b = ((age - w.fall) / 0.16).clamp(0., 1.);
        let hop = 4. * b * (1. - b);
        let flat = V::new(w.tip, 0., 0.12).normalize();
        let turn = if w.tip == 0. {
            // What stands upright leans back as it settles.
            Quat::from_rotation_z(-0.16) } else { Quat::from_rotation_arc(tip.normalize(), flat) };
        // It stands on its rim for a moment, then falls over.
        let topple = if w.tip == 0. { ((age - w.fall - 0.02) / 0.26).clamp(0., 1.).powi(2) } else { 0. };
        let turn = Quat::from_rotation_x(-1.45 * topple) * turn;
        let step = Quat::from_rotation_z(0.12 * hop * w.tip) * Quat::IDENTITY.slerp(turn, smooth(u));
        let rest = V::new(at.x + w.to[0] * size, floor + (w.lie * (1. - topple * topple) + 0.03 * topple) * size, at.z + w.to[1] * size);
        let near = 1. - (1. - u) * (1. - u);
        let to = V::new(
            mid.x + (rest.x - mid.x) * u,
            mid.y + (rest.y - mid.y) * u * u + 0.05 * size * hop,
            mid.z + (rest.z - mid.z) * near,
        );
        let want = Mat::from_translation(to) * Mat::from_quat(step) * Mat::from_translation(-mid) * from;
        let i = r.index(name);
        let parent = r.bones[i].parent.map_or(Mat::IDENTITY, |j| world(&r.bones, j));
        let local = (r.root.local() * parent).inverse() * want;
        let (_, q, p) = local.to_scale_rotation_translation();
        (r.bones[i].q, r.bones[i].pos) = (q.normalize(), p);
    }
}
/// Turn the fist until the weapon looks `a` degrees from straight down, forwards
/// and up, by `w` of the way. It goes over the top, never through the road.
fn point(r: &mut Rig, a: f64, floor: f64, w: f64) {
    let ahead = r.root.scale.x.signum();
    let from = r.matrix("weapon").transform_vector3(r.bone("tip").pos);
    let long = from.length();
    if long < 1e-6 {
        return;
    }
    let now = (from.x * ahead).atan2(-from.y).to_degrees();
    let now = if now < a - 300. { now + 360. } else { now };
    let b = (now + (a - now) * w).to_radians();
    let side = 0.12 * w + from.z / long * (1. - w);
    let flat = (1. - side * side).sqrt();
    let mut to = V::new(ahead * b.sin() * flat, -b.cos() * flat, side);
    let low = (floor + 0.05 * r.root.scale.y - r.point("weapon").y) / long;
    if to.y < low {
        to = V::new(to.x, low.min(0.9), to.z).normalize();
    }
    let i = r.index("hand");
    let m = r.matrix("hand");
    let p = m.w_axis.truncate();
    let want = Mat::from_translation(p) * Mat::from_quat(Quat::from_rotation_arc(from / long, to)) * Mat::from_translation(-p) * m;
    let parent = r.bones[i].parent.map_or(Mat::IDENTITY, |j| world(&r.bones, j));
    r.bones[i].q = ((r.root.local() * parent).inverse() * want).to_scale_rotation_translation().1.normalize();
}
/// A beaten keeper's guard is knocked open before the last cut arrives: the
/// weapon goes up and over behind him. `w` runs from 0 to 1.
pub(super) fn open(r: &mut Rig, w: f64, floor: f64) {
    let Some(d) = script(r.key).filter(|d| d.drop.is_some() && w > 0.) else {
        return;
    };
    let up = |mut j: Option<usize>, r: &Rig| {
        let mut q = Quat::IDENTITY;
        while let Some(i) = j {
            q = r.bones[i].q * q;
            j = r.bones[i].parent;
        }
        q
    };
    let pair = r.key == 107;
    for (names, near) in [(["arm", "elbow"], 1.), (["offArm", "offElbow"], -1.)] {
        if near < 0. && !pair {
            continue;
        }
        for (k, name) in names.iter().enumerate() {
            let i = r.index(name);
            let parent = up(r.bones[i].parent, r);
            let to = z(d.open[k]) * Quat::from_rotation_x(-near * d.open[3].to_radians() * if k == 0 { 1. } else { 0.4 });
            r.bones[i].q = r.bones[i].q.slerp((parent.inverse() * to).normalize(), w);
        }
    }
    point(r, d.open[2], floor, w);
}
/// The Sun Eater's disc hangs in the air behind his shoulders. It takes a third
/// of his lean and none of his twist, so it never cuts into him.
pub(super) fn halo(r: &mut Rig) {
    if r.key != 108 || !r.has("disc") {
        return;
    }
    let size = r.root.scale.y;
    let ahead = r.root.scale.x.signum();
    let up = r.matrix("torso").transform_vector3(V::Y);
    let lean = 0.35 * (up.x * ahead).atan2(up.y).clamp(-1.2, 1.2);
    let (s, c) = lean.sin_cos();
    let (x, y) = (-0.2, 0.19);
    let to = r.point("neck") + V::new(ahead * (x * c + y * s), y * c - x * s, -0.2) * size;
    let want = Mat::from_translation(to) * Mat::from_scale(r.root.scale) * Mat::from_rotation_z(-lean);
    let i = r.index("disc");
    let parent = r.bones[i].parent.map_or(Mat::IDENTITY, |j| world(&r.bones, j));
    let (_, q, p) = ((r.root.local() * parent).inverse() * want).to_scale_rotation_translation();
    (r.bones[i].q, r.bones[i].pos) = (q.normalize(), p);
}
/// The far end of a loose part, in its own frame.
fn tail(r: &Rig, i: usize) -> V {
    if let Some(b) = r.bones.iter().find(|b| b.parent == Some(i) && b.flex[0] != 0. && b.pos != V::ZERO) {
        return b.pos;
    }
    match r.bones[i].name.as_str() {
        "mantle3" => V::new(-0.17, -0.12, 0.),
        "train3" => V::new(-0.22, -0.1, 0.),
        "spine2" => V::new(-0.2, 0.2, 0.),
        "vine02" => V::new(-0.08, 0.12, 0.03),
        "vine12" => V::new(-0.08, 0.09, 0.03),
        "vine22" => V::new(-0.08, 0.05, 0.03),
        "hair" | "mane" => V::new(-0.35, -0.1, 0.),
        "lantern" => V::new(0., -0.24, 0.),
        "scabbard" => V::new(-0.56, 0.03, 0.),
        n if n.starts_with("tide") => V::new(-0.45, -0.1, 0.),
        n if n.starts_with("ofuda") => V::new(0., -0.13, 0.),
        n if n.starts_with("wrist") => V::new(-0.7, 0., 0.45 * r.bones[i].wing),
        _ => V::ZERO,
    }
}
/// Turn one joint about an axis of the picture.
fn bend(r: &mut Rig, name: &str, axis: V, a: f64) {
    if a == 0. || !r.has(name) {
        return;
    }
    let i = r.index(name);
    let m = r.matrix(name);
    let p = m.w_axis.truncate();
    let want = Mat::from_translation(p) * Mat::from_axis_angle(axis, a) * Mat::from_translation(-p) * m;
    let parent = r.bones[i].parent.map_or(Mat::IDENTITY, |j| world(&r.bones, j));
    let local = (r.root.local() * parent).inverse() * want;
    r.bones[i].q = local.to_scale_rotation_translation().1.normalize();
}
/// Two bones to a point, the joint between them on the side of `pole`.
pub(super) fn reach(r: &mut Rig, names: [&str; 3], to: V, pole: V, low: f64, w: f64) {
    if names.iter().any(|n| !r.has(n)) {
        return;
    }
    let [a, m, e] = names.map(|n| r.point(n));
    let (upper, lower) = ((m - a).length(), (e - m).length());
    let d = to - a;
    let long = d.length().clamp((upper - lower).abs() + 1e-3, (upper + lower) * 0.995);
    let dir = d.normalize_or(V::NEG_Y);
    let along = (long * long + upper * upper - lower * lower) / (2. * long);
    let out = (upper * upper - along * along).max(0.).sqrt();
    let side = (pole - dir * pole.dot(dir)).normalize_or(V::Z);
    let mut mid = a + dir * along + side * out;
    mid.y = mid.y.max(low);
    let end = a + dir * long;
    let inverse = r.root.local().inverse();
    for (joint, tip, goal) in [(names[0], names[1], mid), (names[1], names[2], end)] {
        let tip = r.index(tip);
        turn(r, joint, tip, inverse.transform_point3(goal), w);
    }
}

/// What a falling weight drives off the road. The ground answers in its own
/// colour and the size follows the body: low sheets of grit, no clouds.
pub(super) fn dust(c: &crate::canvas::Context, key: u32, x: f64, y: f64, age: f64, force: f64, front: bool) {
    use crate::strike_fx::{hash, stroke};
    let (shade, body, light, mass) = match key {
        100 => ("#6d4a3c", "#b48a68", "#e2bf95", 1.25),
        101 => ("#1f4c63", "#6fc0c8", "#dcfbf4", 1.),
        102 => ("#4a4a68", "#8f8ba8", "#cfc6d8", 1.1),
        103 => ("#4a5138", "#a9ad78", "#e8e8b8", 0.95),
        104 => ("#3d2747", "#a4738f", "#efc0c4", 1.),
        105 => ("#27506c", "#5f93ad", "#b4d8e4", 1.2),
        106 => ("#2b5c78", "#6ba3b8", "#bfe3ea", 1.2),
        107 => ("#33224f", "#9379b4", "#dcc6ea", 1.),
        _ => ("#3a1a16", "#c8622c", "#ffc25a", 1.1),
    };
    let force = force * mass;
    let life = 0.3 + 0.16 * mass;
    let u = age / life;
    if !(0. ..1.).contains(&u) {
        return;
    }
    let out = 1. - (1. - u).powi(3);
    let seed = key as f64 + (force * 10.).round();
    c.save();
    let alpha = c.global_alpha();
    for side in [-1., 1.] {
        if front {
            for j in 0..8 {
                let k = j as f64 + side * 7.;
                let speed = 0.5 + 0.6 * hash(seed, k);
                let px = x + side * force * (0.2 + 0.85 * speed * out);
                let py = y + 0.03 - force * 2.2 * speed * u * (0.75 - u).max(0.);
                let r = force * (0.006 + 0.01 * hash(seed, k + 3.)) * (1. - u * u);
                c.set_global_alpha(alpha);
                stroke(c, (px - 1.4 * r, py + r), (px + 1.6 * r, py - r), r, 0.4, if j % 2 == 0 { shade } else { light });
            }
            continue;
        }
        // Low curls of dust roll out over the stones and thin as they go.
        for n in 0..5 {
            let k = n as f64;
            let h = |i: f64| hash(seed + 1.3 * k, i + side * 5.);
            let away = force * (0.1 + (0.2 + 0.17 * k) * out * (0.8 + 0.4 * h(1.)));
            let r = force * (0.05 + 0.075 * out) * (1.15 - 0.13 * k) * (0.8 + 0.4 * h(2.));
            let at = (x + side * away, y + 0.03 * (h(3.) - 0.3) - 0.42 * r - 0.1 * force * u * h(4.));
            let roll = side * (1.2 * out + 2. * h(5.));
            // Eaten away from inside, so no large flat shape is left to fade.
            let fade = (1. - u).powf(1.3);
            for (grow, dx, dy, color, strength) in [
                (1.1, 0., 0.1, shade, 0.34),
                (0.94, 0., 0., body, 0.42),
                (0.52, -0.22 * side, -0.24, light, 0.4),
            ] {
                c.set_global_alpha(alpha * fade * strength);
                c.set_fill_style_str(color);
                c.begin_path();
                for i in 0..=22 {
                    let a = i as f64 * std::f64::consts::TAU / 22.;
                    let lobe = 0.8 + 0.2 * (2.5 * (a + roll)).sin().abs() + 0.08 * (7. * a + 3. * roll).sin();
                    // Flat underneath, where it lies on the road.
                    let flat = if a.sin() > 0. { 0.36 } else { 0.74 };
                    c.line_to(at.0 + r * (dx + 1.45 * grow * lobe * a.cos()), at.1 + r * (dy + grow * lobe * flat * a.sin()));
                }
                c.close_path();
                c.fill();
            }
            c.set_global_alpha(alpha * fade * 0.7);
            // One dry stroke draws the curl.
            let (sx, sy) = (at.0 - 0.9 * side * r, at.1 - 0.1 * r);
            stroke(c, (sx, sy), (at.0 + 1.1 * side * r, at.1 - 0.62 * r), 0.09 * r, 0.6, shade);
        }
    }
    c.restore();
}
