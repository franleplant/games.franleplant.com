//! How each body goes down. The stance drives the joints; this moves the
//! whole rig through the air and lays it on the road.
use super::{rig::Rig, V};
use crate::stage::{pitch, rise};
use glam::DQuat as Quat;
use std::f64::consts::PI;

fn unit(v: f64) -> f64 {
    v.clamp(0., 1.)
}
fn smooth(v: f64) -> f64 {
    let v = unit(v);
    v * v * (3. - 2. * v)
}
/// A body that tips slowly and lands fast, then rocks once.
fn tip(s: f64, start: f64, land: f64) -> f64 {
    let u = unit((s - start) / (land - start));
    let rock = if s > land {
        -0.07 * (PI * unit((s - land) / 0.13)).sin()
    } else {
        0.
    };
    u.powf(2.3) + rock
}
/// Height of a throw that lands at `end`, then one low bounce.
fn throw(s: f64, end: f64, height: f64) -> f64 {
    if s < end {
        4. * height * (s / end) * (1. - s / end)
    } else {
        let u = unit((s - end) / (0.4 * end));
        0.6 * height * u * (1. - u)
    }
}

/// Offsets in body heights, turns in radians. Negative `roll` falls away
/// from the hero.
#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub(super) struct Fall {
    pub away: f64,
    pub near: f64,
    pub up: f64,
    pub roll: f64,
    pub spin: f64,
    pub side: f64,
    /// Seconds from the blow until the body stops moving.
    pub settled: f64,
}
/// `s` is the time since the blow, `drop` the height it starts from.
/// The ash starts once the body lies still.
pub(super) fn ash(f: &Fall, boss: bool, s: f64) -> f64 {
    let start = f.settled + 0.05;
    smooth((s - start) / ((if boss { 0.97 } else { 0.86 }) - start))
}
pub(super) fn finish(key: u32, id: f64, s: f64, force: f64, drop: f64) -> Fall {
    let odd = if id.rem_euclid(2.) < 1. { 1. } else { -1. };
    let slide = |end: f64| 1. - (1. - unit(s / end)).powi(3);
    let sink = |start: f64, end: f64| drop * (1. - unit((s - start) / (end - start)).powi(2));
    let road = 0.42 * smooth(s / 0.3);
    match key {
        // Light: off its feet, one back flip, flat on its back.
        1 => Fall {
            away: 1.35 * force * slide(0.5),
            near: road,
            up: throw(s, 0.36, 0.62 * force) + sink(0., 0.3),
            roll: -(2.5 * PI) * smooth(s / 0.38).powf(0.85),
            settled: 0.5,
            ..Default::default()
        },
        // Bowled over the shoulder and left lying on its flank.
        2 => Fall {
            away: 1.15 * force * slide(0.52),
            near: road,
            up: throw(s, 0.3, 0.3 * force) + sink(0., 0.26),
            roll: -2. * PI * smooth(s / 0.42),
            side: 1.32 * smooth((s - 0.2) / 0.26),
            settled: 0.52,
            ..Default::default()
        },
        // A broken wing: a tightening spiral into the road.
        3 => Fall {
            away: 0.5 * slide(0.46) + 0.32 * (3.5 * PI * unit(s / 0.44)).sin() * (1. - unit(s / 0.44)),
            near: road,
            up: sink(0.04, 0.44) + throw((s - 0.44).max(0.), 0.12, 0.05),
            spin: odd * 5. * PI * unit(s / 0.44).powf(1.3),
            roll: 0.75 * (PI * unit(s / 0.44)).sin(),
            settled: 0.56,
            ..Default::default()
        },
        // A felled tree. The road shakes before it breaks up.
        4 => Fall {
            away: 0.16 * slide(0.2) + 0.42 * tip(s, 0.1, 0.52),
            near: 0.6 * road,
            up: sink(0., 0.2),
            roll: -0.5 * PI * tip(s, 0.1, 0.52),
            side: 0.16 * odd * smooth((s - 0.2) / 0.3),
            settled: 0.65,
            ..Default::default()
        },
        // Archer: spun round by the cut, then down on one side.
        7 => Fall {
            away: 0.62 * force * slide(0.4),
            near: road,
            up: sink(0., 0.2),
            spin: odd * 1.6 * PI * smooth(s / 0.4),
            roll: -0.48 * PI * tip(s, 0.12, 0.46),
            settled: 0.58,
            ..Default::default()
        },
        // Knight: driven back behind the shield, then onto his back.
        8 => Fall {
            away: 0.42 * force * slide(0.24) + 0.3 * tip(s, 0.18, 0.5),
            near: 0.7 * road,
            up: sink(0., 0.2),
            roll: -0.49 * PI * tip(s, 0.18, 0.5),
            settled: 0.62,
            ..Default::default()
        },
        // Monk and witch: the float fails and the robe folds under them.
        5 | 9 => Fall {
            away: 0.5 * force * slide(0.36),
            near: road,
            up: sink(0.05, 0.36),
            roll: -0.47 * PI * tip(s, 0.22, 0.5),
            spin: 0.7 * odd * smooth(s / 0.4),
            settled: 0.62,
            ..Default::default()
        },
        // Oni: staggers, then the mountain goes over backwards.
        100 => Fall {
            away: 0.1 * slide(0.2) + 0.36 * tip(s, 0.17, 0.6),
            up: sink(0., 0.2),
            roll: -0.49 * PI * tip(s, 0.17, 0.6),
            settled: 0.72,
            ..Default::default()
        },
        // River: lifted out of her robe, then sinks as water does.
        101 => Fall {
            away: 0.34 * slide(0.5),
            up: drop * (1. - smooth((s - 0.2) / 0.38)) + 0.2 * (PI * unit(s / 0.44)).sin(),
            roll: -0.52 * smooth(s / 0.25) - 0.92 * tip(s, 0.28, 0.58),
            spin: 0.5 * smooth((s - 0.12) / 0.45),
            settled: 0.7,
            ..Default::default()
        },
        // Lord: kneels on his planted odachi and never falls.
        102 => Fall {
            away: 0.13 * slide(0.26),
            up: sink(0., 0.2),
            settled: 0.58,
            ..Default::default()
        },
        // Thorn: wrung like a root, down on the flank.
        103 => Fall {
            away: 0.3 * slide(0.45),
            up: sink(0.05, 0.4),
            spin: -2. * PI * smooth(s / 0.46),
            roll: -0.44 * PI * tip(s, 0.24, 0.58),
            side: 0.5 * smooth((s - 0.3) / 0.3),
            settled: 0.7,
            ..Default::default()
        },
        // Ronin: a held breath, then straight down like a cut stalk.
        104 => Fall {
            away: 0.06 * slide(0.12) + 0.4 * tip(s, 0.3, 0.6),
            up: sink(0., 0.2),
            roll: -0.5 * PI * tip(s, 0.3, 0.6),
            side: -0.2 * smooth((s - 0.3) / 0.3),
            settled: 0.72,
            ..Default::default()
        },
        // Bell: sits down hard and rocks to a stop.
        105 => Fall {
            away: 0.2 * slide(0.3),
            up: sink(0., 0.3),
            roll: -0.3 * smooth((s - 0.12) / 0.22)
                - 0.24 * ((s - 0.34).max(0.) * 24.).sin() * (1. - unit((s - 0.34) / 0.32)),
            settled: 0.66,
            ..Default::default()
        },
        // Wyrm: rears against the blow, then ploughs in head first.
        106 => Fall {
            away: 0.36 * slide(0.3) - 0.3 * smooth((s - 0.3) / 0.3),
            up: sink(0.2, 0.52) + 0.24 * (PI * unit(s / 0.44)).sin(),
            roll: -0.75 * smooth(s / 0.2) * (1. - smooth((s - 0.24) / 0.24))
                + 0.42 * smooth((s - 0.26) / 0.28),
            side: 1.05 * smooth((s - 0.42) / 0.2),
            settled: 0.64,
            ..Default::default()
        },
        // Twin: turns twice between the faces, then drops.
        107 => Fall {
            away: 0.26 * slide(0.4),
            up: sink(0., 0.3),
            spin: 4. * PI * smooth(s / 0.48),
            roll: 0.2 * smooth((s - 0.46) / 0.16),
            settled: 0.63,
            ..Default::default()
        },
        // Sun: rises once more, hangs, and falls out of the sky.
        108 => Fall {
            away: 0.2 * slide(0.5),
            up: (drop + 0.5 * smooth(s / 0.26)) * (1. - unit((s - 0.34) / 0.24).powi(2)),
            roll: -0.42 * smooth(s / 0.26) - 0.95 * tip(s, 0.38, 0.6),
            settled: 0.72,
            ..Default::default()
        },
        _ => Fall::default(),
    }
}

const BODY: [(&str, f64); 15] = [
    ("hips", 0.085),
    ("torso", 0.09),
    ("neck", 0.05),
    ("head", 0.085),
    ("elbow", 0.03),
    ("hand", 0.03),
    ("offElbow", 0.03),
    ("offHand", 0.03),
    ("knee", 0.045),
    ("foot", 0.05),
    ("offKnee", 0.045),
    ("offFoot", 0.05),
    ("arm", 0.05),
    ("offArm", 0.05),
    ("thigh", 0.05),
];
/// Turn the posed rig about its hips and rest its lowest joint on the road.
/// `floor` is the root height on the road at this depth.
pub(super) fn lay(r: &mut Rig, f: &Fall, floor: f64, s: f64) {
    let size = r.root.scale.y;
    let pivot = r.point("hips");
    let mirror = r.root.scale.x.signum();
    let q = Quat::from_rotation_z(f.roll)
        * Quat::from_rotation_y(mirror * f.spin)
        * Quat::from_rotation_x(f.side);
    let rel = r.root.pos - pivot;
    r.root.q = q * r.root.q;
    r.root.pos = pivot + q * rel;
    let low = BODY
        .iter()
        .filter(|(n, _)| r.has(n))
        .map(|(n, pad)| r.point(n).y - pad * size)
        .fold(f64::INFINITY, f64::min);
    let blend = smooth(s / 0.07);
    r.root.pos.y += (floor + f.up * size - low) * blend;
    let near = f.near;
    r.root.pos += V::new(0., pitch() / rise(), 1.) * near;
}
