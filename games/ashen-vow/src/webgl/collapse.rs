//! Nine keepers, nine deaths. Each one is a short list of drawings: where the
//! hips, the trunk, the hands and the feet are. The body leaves the exact
//! joints of the killing blow, so nobody stands up to die.
use super::{contact::turn, rig::Rig, world, Mat, V};
use glam::DQuat as Quat;
use std::f64::consts::PI;

fn smooth(v: f64) -> f64 {
    let v = v.clamp(0., 1.);
    v * v * (3. - 2. * v)
}
type P = [f64; 2];
/// Lengths in body heights from the spot of the blow, x away from the hero.
#[derive(Clone, Copy)]
struct Key {
    t: f64,
    hips: P,
    /// Trunk from upright. Positive falls away from the hero.
    tilt: f64,
    /// Rounding of the back, towards the chest.
    curl: f64,
    nod: f64,
    hand: P,
    off_hand: P,
    foot: P,
    off_foot: P,
    /// The road stops it here: 1 is a knee, 2 the whole trunk.
    hit: u8,
}
#[allow(clippy::too_many_arguments)]
const fn k(t: f64, hit: u8, hips: P, tilt: f64, curl: f64, nod: f64, hand: P, off_hand: P, foot: P, off_foot: P) -> Key {
    Key { t, hips, tilt, curl, nod, hand, off_hand, foot, off_foot, hit }
}
struct Death {
    keys: &'static [Key],
    /// When the fist opens.
    drop: f64,
    /// Turn about the spine: start, end, angle.
    spin: [f64; 3],
    /// Roll onto the flank once down.
    side: [f64; 3],
}
// Both knees, a long sway, then the whole mountain on its face.
const ONI: Death = Death {
    drop: 0.1,
    spin: [0.; 3],
    side: [0.; 3],
    keys: &[
        k(0.12, 0, [0.12, 0.4], 0.4, -0.2, -0.3, [0.34, 0.62], [-0.2, 0.72], [0.34, 0.05], [-0.16, 0.06]),
        k(0.26, 0, [0.2, 0.37], 0.12, 0.1, 0.1, [0.3, 0.3], [0.06, 0.3], [0.42, 0.05], [-0.02, 0.05]),
        k(0.4, 1, [0.18, 0.2], -0.05, 0.25, 0.4, [0.22, 0.14], [0.04, 0.16], [0.42, 0.05], [0.4, 0.05]),
        k(0.56, 0, [0.18, 0.21], -0.2, 0.4, 0.5, [0.16, 0.12], [-0.02, 0.12], [0.42, 0.05], [0.4, 0.05]),
        k(0.8, 2, [0.1, 0.11], -1.5, 0., 0., [-0.4, 0.05], [-0.2, 0.05], [0.44, 0.06], [0.42, 0.05]),
        k(0.86, 0, [0.1, 0.13], -1.46, 0., -0.1, [-0.4, 0.08], [-0.2, 0.07], [0.44, 0.08], [0.42, 0.06]),
        k(0.93, 0, [0.1, 0.11], -1.52, 0., 0., [-0.4, 0.05], [-0.2, 0.05], [0.44, 0.05], [0.42, 0.05]),
    ],
};
// The float fails. She sinks, folds, and spreads out in a bow.
const RIVER: Death = Death {
    drop: 0.34,
    spin: [0.; 3],
    side: [0.; 3],
    keys: &[
        k(0.14, 0, [0.08, 0.66], 0.5, -0.3, -0.4, [-0.1, 1.05], [-0.18, 0.95], [-0.06, 0.24], [-0.02, 0.28]),
        k(0.32, 0, [0.14, 0.48], 0.2, 0., 0., [-0.1, 0.8], [-0.14, 0.7], [0.1, 0.1], [0.12, 0.12]),
        k(0.5, 1, [0.16, 0.16], 0., 0.2, 0.3, [-0.02, 0.4], [-0.06, 0.34], [0.36, 0.05], [0.34, 0.05]),
        k(0.62, 0, [0.16, 0.17], -0.25, 0.5, 0.6, [-0.1, 0.2], [-0.14, 0.16], [0.36, 0.05], [0.34, 0.05]),
        k(0.84, 2, [0.16, 0.15], -1.28, 0.3, 0.1, [-0.5, 0.04], [-0.46, 0.04], [0.36, 0.05], [0.34, 0.05]),
        k(0.93, 0, [0.16, 0.15], -1.32, 0.25, 0.1, [-0.52, 0.04], [-0.48, 0.04], [0.36, 0.05], [0.34, 0.05]),
    ],
};
// Down on one knee, held up by the odachi. The grip slips and he goes over.
const LORD: Death = Death {
    drop: 0.5,
    spin: [0.; 3],
    side: [0.6, 0.86, -0.5],
    keys: &[
        k(0.1, 0, [0.1, 0.37], 0.34, -0.2, -0.3, [0.06, 0.56], [-0.06, 0.5], [0.34, 0.05], [-0.2, 0.06]),
        k(0.28, 1, [0.12, 0.23], -0.2, 0.25, 0.3, [-0.16, 0.34], [0., 0.42], [0.38, 0.05], [-0.12, 0.05]),
        k(0.46, 0, [0.12, 0.24], -0.12, 0.34, 0.6, [-0.17, 0.32], [0.02, 0.4], [0.38, 0.05], [-0.12, 0.05]),
        k(0.6, 0, [0.18, 0.21], 0.4, 0., -0.1, [0., 0.3], [0.1, 0.5], [0.34, 0.05], [-0.14, 0.05]),
        k(0.82, 2, [0.24, 0.1], 1.5, 0., -0.1, [0.3, 0.05], [0.82, 0.05], [0.04, 0.05], [-0.16, 0.05]),
        k(0.88, 0, [0.24, 0.125], 1.45, 0., 0.05, [0.3, 0.07], [0.82, 0.09], [0.02, 0.06], [-0.18, 0.05]),
        k(0.95, 0, [0.24, 0.1], 1.52, 0., 0., [0.3, 0.05], [0.8, 0.05], [0., 0.05], [-0.2, 0.05]),
    ],
};
// Goes rigid with her arms up, stands a moment like a dead tree, and is felled.
const THORN: Death = Death {
    drop: 0.16,
    spin: [0.; 3],
    side: [0.; 3],
    keys: &[
        k(0.14, 0, [0.04, 0.56], 0.3, -0.3, -0.5, [0.24, 1.02], [-0.2, 1.05], [0., 0.12], [-0.04, 0.14]),
        k(0.28, 1, [0.06, 0.41], -0.14, -0.1, -0.2, [0.16, 0.96], [-0.24, 0.94], [0.1, 0.04], [0., 0.04]),
        k(0.42, 0, [0.06, 0.42], 0.08, -0.15, -0.3, [0.2, 0.98], [-0.14, 0.98], [0.1, 0.04], [0., 0.04]),
        k(0.76, 2, [0.32, 0.12], 1.54, -0.06, -0.1, [0.86, 0.05], [0.94, 0.05], [-0.06, 0.05], [-0.1, 0.06]),
        k(0.83, 0, [0.33, 0.17], 1.46, 0.1, 0.1, [0.86, 0.12], [0.94, 0.14], [-0.05, 0.05], [-0.09, 0.05]),
        k(0.92, 0, [0.34, 0.12], 1.55, 0., 0., [0.84, 0.05], [0.92, 0.05], [-0.05, 0.05], [-0.09, 0.05]),
    ],
};
// The sword goes first. Both knees, a hand put out too late, and he rolls onto
// his shoulder with his face to the player.
const RONIN: Death = Death {
    drop: 0.3,
    spin: [0.42, 0.8, 0.9],
    side: [0.46, 0.8, 0.3],
    keys: &[
        k(0.14, 0, [0.08, 0.38], 0.3, -0.1, -0.2, [0.2, 0.5], [-0.1, 0.6], [0.24, 0.05], [-0.14, 0.05]),
        k(0.36, 1, [0.14, 0.2], 0.12, 0.2, 0.4, [0.24, 0.24], [0.12, 0.34], [0.4, 0.05], [0.36, 0.05]),
        k(0.54, 0, [0.13, 0.21], -0.24, 0.3, 0.5, [-0.12, 0.2], [0.1, 0.34], [0.4, 0.05], [0.36, 0.05]),
        k(0.8, 2, [0.14, 0.11], -1.44, 0.2, 0.3, [-0.42, 0.05], [0.02, 0.1], [0.5, 0.05], [0.4, 0.1]),
        k(0.86, 0, [0.14, 0.13], -1.4, 0.2, 0.2, [-0.42, 0.07], [0.02, 0.12], [0.5, 0.07], [0.4, 0.12]),
        k(0.93, 0, [0.14, 0.11], -1.48, 0.2, 0.3, [-0.42, 0.05], [0., 0.06], [0.5, 0.05], [0.42, 0.05]),
    ],
};
// Sits down hard, rolls over on the round back, and the boots come down last.
const BELL: Death = Death {
    drop: 0.12,
    spin: [0.; 3],
    side: [0.; 3],
    keys: &[
        k(0.12, 0, [0.12, 0.38], 0.36, 0., -0.3, [0.2, 0.8], [-0.14, 0.78], [0.14, 0.05], [-0.2, 0.1]),
        k(0.3, 2, [0.26, 0.15], 0.12, 0.3, 0.4, [0.44, 0.2], [0.02, 0.3], [-0.1, 0.07], [-0.14, 0.06]),
        k(0.36, 0, [0.27, 0.18], 0.2, 0.1, 0., [0.46, 0.26], [0.04, 0.36], [-0.09, 0.1], [-0.13, 0.12]),
        k(0.44, 0, [0.28, 0.15], 0.1, 0.35, 0.5, [0.46, 0.16], [0.1, 0.2], [-0.08, 0.06], [-0.13, 0.05]),
        k(0.7, 2, [0.3, 0.16], 1.5, 0., 0., [0.64, 0.07], [0.7, 0.2], [0.12, 0.54], [0.02, 0.5]),
        k(0.78, 0, [0.3, 0.17], 1.4, 0., 0.1, [0.64, 0.06], [0.74, 0.08], [0.06, 0.5], [-0.02, 0.44]),
        k(0.9, 1, [0.3, 0.14], 1.52, 0., 0., [0.62, 0.05], [0.72, 0.05], [-0.1, 0.05], [-0.12, 0.05]),
        k(0.94, 0, [0.3, 0.14], 1.52, 0., 0., [0.62, 0.05], [0.72, 0.05], [-0.1, 0.05], [-0.12, 0.05]),
    ],
};
// Two blind steps at the hero, then the knees go and the body turns over.
const TWIN: Death = Death {
    drop: 0.42,
    spin: [0.6, 0.84, 0.7],
    side: [0.6, 0.84, 0.35],
    keys: &[
        k(0.12, 0, [0.08, 0.39], 0.34, 0., -0.2, [0.1, 0.72], [-0.16, 0.7], [0.24, 0.05], [-0.1, 0.05]),
        k(0.26, 0, [0., 0.38], -0.3, 0.1, 0.2, [-0.24, 0.42], [-0.2, 0.5], [0.22, 0.05], [-0.2, 0.05]),
        k(0.42, 0, [-0.1, 0.35], -0.36, 0.2, 0.3, [-0.34, 0.24], [-0.3, 0.3], [-0.26, 0.05], [0.06, 0.05]),
        k(0.54, 1, [-0.12, 0.2], -0.1, 0.3, 0.5, [-0.26, 0.14], [-0.22, 0.2], [0.1, 0.05], [0.12, 0.05]),
        k(0.64, 0, [-0.1, 0.21], 0.1, 0.2, 0.2, [-0.16, 0.16], [-0.04, 0.3], [0.08, 0.05], [0.1, 0.05]),
        k(0.86, 2, [0., 0.11], 1.44, 0.1, 0.2, [0.16, 0.05], [0.5, 0.05], [-0.26, 0.05], [-0.2, 0.05]),
        k(0.95, 0, [0., 0.11], 1.5, 0.1, 0.2, [0.16, 0.05], [0.5, 0.05], [-0.28, 0.05], [-0.22, 0.05]),
    ],
};
// Reaches for the disc, hangs, and falls out of the sky. The disc pulls him over.
const SUN: Death = Death {
    drop: 0.4,
    spin: [0.; 3],
    side: [0.62, 0.86, 1.2],
    keys: &[
        k(0.16, 0, [0.04, 0.54], -0.16, -0.2, -0.5, [0.14, 1.02], [-0.12, 1.04], [0.06, 0.12], [0., 0.16]),
        k(0.32, 0, [0.06, 0.55], 0.1, -0.1, -0.4, [0.12, 1.01], [-0.06, 1.05], [0.08, 0.13], [0.02, 0.17]),
        k(0.52, 1, [0.1, 0.2], -0.16, 0.3, 0.5, [0.14, 0.4], [-0.1, 0.4], [0.32, 0.05], [0.3, 0.05]),
        k(0.62, 0, [0.12, 0.22], 0.16, 0., 0., [0.2, 0.3], [0., 0.34], [0.3, 0.05], [0.28, 0.05]),
        k(0.84, 2, [0.2, 0.12], 1.46, 0., 0., [0.36, 0.05], [0.6, 0.05], [0.02, 0.05], [-0.04, 0.05]),
        k(0.94, 0, [0.2, 0.12], 1.5, 0., 0., [0.36, 0.05], [0.58, 0.05], [0., 0.05], [-0.06, 0.05]),
    ],
};
fn script(key: u32) -> Option<&'static Death> {
    Some(match key {
        100 => &ONI,
        101 => &RIVER,
        102 => &LORD,
        103 => &THORN,
        104 => &RONIN,
        105 => &BELL,
        107 => &TWIN,
        108 => &SUN,
        // The wyrm has no knees to give way. See `fall`.
        _ => return None,
    })
}
/// Seconds until the body lies still.
pub(super) fn settled(key: u32) -> Option<f64> {
    script(key).map(|d| d.keys[d.keys.len() - 1].t)
}
/// Every time the road stops it: when, where, and how hard.
pub(super) fn impacts(key: u32) -> Vec<(f64, f64, f64)> {
    let Some(d) = script(key) else {
        return if key == 106 { vec![(0.46, -0.1, 1.), (0.6, 0.3, 0.7)] } else { vec![] };
    };
    let mut all: Vec<_> = d
        .keys
        .iter()
        .filter(|k| k.hit > 0)
        .map(|k| (k.t, k.hips[0] + 0.35 * k.tilt.sin(), if k.hit == 2 { 1. } else { 0.55 }))
        .collect();
    all.push((d.drop + 0.24, -0.25, 0.4));
    all
}

/// Seconds from the struck pose to the script.
const BLEND: f64 = 0.27;

fn sample(d: &Death, s: f64) -> Key {
    let i = d.keys.iter().position(|k| k.t > s);
    let Some(i) = i else {
        return d.keys[d.keys.len() - 1];
    };
    if i == 0 {
        return d.keys[0];
    }
    let (a, b) = (d.keys[i - 1], d.keys[i]);
    let u = (s - a.t) / (b.t - a.t);
    // Weight speeds up until the road stops it dead.
    let u = match (a.hit > 0, b.hit > 0) {
        (_, true) => u.powf(if b.hit == 2 { 2.3 } else { 1.8 }),
        (true, _) => 1. - (1. - u) * (1. - u),
        _ => smooth(u),
    };
    let m = |a: f64, b: f64| a + (b - a) * u;
    let p = |a: P, b: P| [m(a[0], b[0]), m(a[1], b[1])];
    Key {
        t: s,
        hips: p(a.hips, b.hips),
        tilt: m(a.tilt, b.tilt),
        curl: m(a.curl, b.curl),
        nod: m(a.nod, b.nod),
        hand: p(a.hand, b.hand),
        off_hand: p(a.off_hand, b.off_hand),
        foot: p(a.foot, b.foot),
        off_foot: p(a.off_foot, b.off_foot),
        hit: 0,
    }
}

/// The joints on the last frame of the living body.
#[derive(Clone)]
pub(super) struct Frozen {
    joints: Vec<(V, Quat)>,
    pos: V,
    q: Quat,
    /// The weapon as the fist lets it go: when, and its place in the stage.
    loose: Option<(f64, Mat, V)>,
    /// How far the trunk has turned from the pose the cloth is made for.
    turned: f64,
    /// The folds of the cape as the body comes to rest.
    folds: Vec<Quat>,
}
impl Frozen {
    pub fn new(r: &Rig) -> Self {
        Self {
            joints: r.bones.iter().map(|b| (b.pos, b.q)).collect(),
            pos: r.root.pos,
            q: r.root.q,
            loose: None,
            turned: 0.,
            folds: vec![],
        }
    }
    /// Pose the rig `s` seconds after the blow. `at` is where the body stands,
    /// `floor` the road below it.
    pub fn pose(&mut self, r: &mut Rig, s: f64, at: V, floor: f64) {
        let Some(d) = script(r.key) else {
            return;
        };
        for (b, &(p, q)) in r.bones.iter_mut().zip(&self.joints) {
            // Cloth and hair keep swinging. Only the body is frozen.
            if b.flex[0] == 0. && !matches!(b.name.as_str(), "hair" | "scarf" | "tail") && b.ember == 0. {
                (b.pos, b.q) = (p, q);
            }
        }
        r.root.q = self.q;
        r.root.pos = V::new(at.x, self.pos.y, at.z);
        let size = r.root.scale.y;
        let mut key = sample(d, s);
        // The script takes over from the struck pose through several drawings.
        let w = smooth(s / BLEND);
        let from_hips = r.point("hips");
        let up = r.point("neck") - from_hips;
        let start = up.x.atan2(up.y);
        let limbs = ["hand", "offHand", "foot", "offFoot"].map(|n| r.point(n));
        // Nobody stands up to die: until the knees give, a joint rises no more
        // than the blow can lift it.
        let slack = 0.8 * smooth((s - 0.3) / 0.3);
        for (to, now, lift) in [
            (&mut key.hips, from_hips, 0.05),
            (&mut key.hand, limbs[0], 0.16),
            (&mut key.off_hand, limbs[1], 0.16),
            (&mut key.foot, limbs[2], 0.05),
            (&mut key.off_foot, limbs[3], 0.05),
        ] {
            to[1] = to[1].min((now.y - floor) / size + lift + slack);
        }
        let turn_in = |v: [f64; 3]| v[2] * smooth((s - v[0]) / (v[1] - v[0]).max(1e-6));
        // The trunk first, about the hips.
        let tilt = start + (key.tilt - start) * w;
        self.turned = tilt - start;
        let q = Quat::from_rotation_x(turn_in(d.side))
            * Quat::from_rotation_z(-tilt)
            * Quat::from_rotation_y(turn_in(d.spin))
            * Quat::from_rotation_z(start);
        r.root.q = q * r.root.q;
        r.root.pos = from_hips + q * (r.root.pos - from_hips);
        let place = |p: P, z: f64| V::new(at.x + p[0] * size, floor + p[1] * size, z);
        let hips = from_hips.lerp(place(key.hips, from_hips.z), w);
        r.root.pos += hips - from_hips;
        // Backs round towards the chest, whichever way it was spun.
        let facing = turn_in(d.spin).cos();
        for (name, a) in [("lumbar", 0.5 * key.curl), ("torso", 0.5 * key.curl), ("neck", key.nod)] {
            bend(r, name, facing * a * w);
        }
        // No part of the trunk goes into the road.
        let deep = [("hips", 0.1), ("torso", 0.1), ("neck", 0.06), ("head", 0.09)]
            .iter()
            .map(|(n, pad)| floor + pad * size - r.point(n).y)
            .fold(0., f64::max);
        r.root.pos.y += deep * w;
        let front = q * V::new(-1., 0.25, 0.);
        for (i, (names, to)) in [
            (["arm", "elbow", "hand"], key.hand),
            (["offArm", "offElbow", "offHand"], key.off_hand),
            (["thigh", "knee", "foot"], key.foot),
            (["offThigh", "offKnee", "offFoot"], key.off_foot),
        ]
        .into_iter()
        .enumerate()
        {
            let arm = i < 2;
            let to = limbs[i].lerp(place(to, limbs[i].z), w);
            let pole = if arm { -front + V::NEG_Y * 0.4 + V::Z * if i == 0 { 0.5 } else { -0.5 } } else { front };
            // Bodies that lie keep their joints on the road, not under it.
            reach(r, names, to, pole, floor + 0.05 * size, w);
        }
        if s < d.drop && r.has("tip") {
            // A planted blade props him up. Any other stays above the road.
            let tip = r.point("tip");
            let hand = r.point("hand");
            let long = (tip - hand).length();
            let low = floor + 0.04 * size;
            let drop = (hand.y - low).clamp(0., 0.98 * long);
            let ahead = V::new(hand.x - (long * long - drop * drop).sqrt(), low, hand.z + 0.1 * size);
            let to = if r.key == 102 { tip.lerp(ahead, w) } else { V::new(tip.x, tip.y.max(low), tip.z) };
            let goal = r.root.local().inverse().transform_point3(to);
            let tip = r.index("tip");
            for _ in 0..3 {
                turn(r, "hand", tip, goal, 1.);
            }
        }
        if s >= d.drop && r.has("weapon") && r.has("tip") {
            self.let_go(r, d.drop, s, floor);
        }
    }
    /// Hair hangs from the head whichever way the head lies. A cape stays on
    /// the back and only sags.
    pub fn drape(&mut self, r: &mut Rig, s: f64) {
        // The disc and the second mask are not hair.
        let hair = if matches!(r.key, 107 | 108) { 0. } else { 0.9 };
        for (name, share) in [("hair", hair), ("scarf", 0.8 * hair), ("mantle1", 0.4), ("train1", 0.4)] {
            bend(r, name, share * self.turned);
        }
        // Once he lies still, the cloth lies along the back and sinks.
        let w = smooth((s - 0.6) / 0.28);
        if w <= 0. || !r.has("neck") {
            return;
        }
        if self.folds.is_empty() {
            self.folds = r.bones.iter().map(|b| b.q).collect();
        }
        for (b, q) in r.bones.iter_mut().zip(&self.folds) {
            if b.name.starts_with("mantle") || b.name.starts_with("train") {
                b.q = b.q.slerp(*q, smooth((s - 0.6) / 0.1));
            }
        }
        let mut along = r.point("hips") - r.point("neck");
        along.y = 0.;
        let along = (along.normalize_or(-V::X) + V::NEG_Y * 0.12).normalize();
        for i in 0..r.bones.len() {
            let name = r.bones[i].name.clone();
            if !name.starts_with("mantle") && !name.starts_with("train") {
                continue;
            }
            // Swing the whole panel from its first joint. Its folds stay.
            let first = r.bones[i].parent.is_none_or(|j| {
                let up = &r.bones[j].name;
                !up.starts_with("mantle") && !up.starts_with("train")
            });
            let mut end = i;
            while let Some(next) = r.bones.iter().position(|b| b.parent == Some(end)) {
                end = next;
            }
            if !first || end == i {
                continue;
            }
            let from = r.point(&name);
            let child = r.bones[end].name.clone();
            let long = (r.point(&child) - from).length();
            let goal = r.root.local().inverse().transform_point3(from + along * long);
            turn(r, &name, end, goal, w);
        }
    }
    /// The weapon leaves the hand, falls on its own and rings once on the road.
    fn let_go(&mut self, r: &mut Rig, start: f64, s: f64, floor: f64) {
        let size = r.root.scale.y;
        let (start, from, tip) = *self.loose.get_or_insert_with(|| {
            (start, r.matrix("weapon"), r.point("tip") - r.point("weapon"))
        });
        let grip = from.w_axis.truncate();
        // The middle of the haft falls, the ends turn about it.
        let mid = grip + tip * 0.45;
        let rest = floor + 0.045 * size;
        let fall = (2. * (mid.y - rest).max(0.02 * size) / 24.).sqrt().max(0.12);
        let age = s - start;
        let u = (age / fall).min(1.);
        let b = ((age - fall) / 0.17).clamp(0., 1.);
        let hop = 4. * b * (1. - b);
        let flat = V::new(tip.x.signum() * tip.truncate().length().max(0.5 * tip.length()), 0., 0.35 * tip.z + 0.1 * size).normalize();
        let step = Quat::IDENTITY.slerp(Quat::from_rotation_arc(tip.normalize(), flat), smooth(u));
        let step = Quat::from_rotation_z(0.16 * hop * tip.x.signum()) * step;
        let to = V::new(
            mid.x + 0.1 * size * u * tip.x.signum() + 0.05 * size * b,
            mid.y + (rest - mid.y) * u * u + 0.07 * size * hop,
            mid.z + 0.12 * size * u,
        );
        let want = Mat::from_translation(to) * Mat::from_quat(step) * Mat::from_translation(-mid) * from;
        let i = r.index("weapon");
        let parent = r.bones[i].parent.map_or(Mat::IDENTITY, |j| world(&r.bones, j));
        let local = (r.root.local() * parent).inverse() * want;
        let (_, q, p) = local.to_scale_rotation_translation();
        (r.bones[i].q, r.bones[i].pos) = (q.normalize(), p);
    }
}
/// Turn one joint in the plane of the picture. Positive folds to the left.
pub(super) fn bend(r: &mut Rig, name: &str, a: f64) {
    if a == 0. || !r.has(name) {
        return;
    }
    let i = r.index(name);
    let m = r.matrix(name);
    let p = m.w_axis.truncate();
    let want = Mat::from_translation(p) * Mat::from_rotation_z(a) * Mat::from_translation(-p) * m;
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

/// How far the lying body reaches to each side, in body heights.
pub(super) fn span(key: u32) -> Option<[f64; 2]> {
    let k = script(key)?.keys.last()?;
    let head = k.hips[0] + 0.62 * k.tilt.sin();
    // Armour and the bulk of a round body reach past the joints.
    let bulk = match key {
        105 => 0.42,
        107 => 0.34,
        108 => 0.3,
        _ => 0.16,
    };
    let x = [k.hips[0], head, k.hand[0], k.off_hand[0], k.foot[0], k.off_foot[0]];
    Some([x.iter().fold(9., |a: f64, b| a.min(*b)) - 0.1, x.iter().fold(-9., |a: f64, b| a.max(*b)) + bulk])
}
/// Road dust under a falling weight: two low clouds roll outwards, with chips.
pub(super) fn dust(c: &crate::canvas::Context, x: f64, y: f64, age: f64, force: f64) {
    use wasm_bindgen::UnwrapThrowExt;
    let u = age / 0.55;
    if !(0. ..1.).contains(&u) {
        return;
    }
    let out = 1. - (1. - u).powi(3);
    c.save();
    c.set_global_alpha((2.2 * (1. - u)).min(1.) * 0.92);
    for side in [-1., 1.] {
        // One silhouette: the ink of every puff first, then the paper, then
        // the light on top of it.
        for (grow, lift, color) in [(0.014, 0., "#3d302c"), (0., 0., "#c9ae8b"), (-0.35, 0.3, "#f3e3c2")] {
            c.set_fill_style_str(color);
            for j in 0..7 {
                let j = j as f64;
                let rough = 0.5 + 0.5 * (j * 23. + side).sin();
                let r = force * (0.082 - 0.008 * j) * (0.6 + 0.5 * rough) * (0.55 + 0.75 * out) * (1. - u.powf(1.6 + 0.3 * j));
                let r = if grow < 0. { r * (1. + grow) } else { r + grow };
                if r <= 0.01 {
                    continue;
                }
                let px = x + side * force * (0.16 + 0.34 * out + j * (0.03 + 0.045 * out));
                let py = y - r * (0.5 + lift) - force * 0.07 * rough * out;
                c.begin_path();
                c.ellipse(px, py, r * 1.12, r * 0.86, 0., 0., 2. * PI).unwrap_throw();
                c.fill();
            }
        }
        c.set_fill_style_str("#3d302c");
        for j in 0..4 {
            let j = j as f64;
            let speed = 0.55 + 0.45 * (j * 5. + side).sin();
            let px = x + side * force * (0.12 + 0.75 * speed * u);
            let py = y - force * (1.1 + 0.3 * speed) * u * (0.62 - u).max(0.);
            let r = 0.017 * force * (1. - u);
            c.begin_path();
            c.move_to(px - r, py);
            c.line_to(px, py - r);
            c.line_to(px + 1.4 * r, py + 0.2 * r);
            c.line_to(px + 0.2 * r, py + r);
            c.fill();
        }
    }
    c.restore();
}
