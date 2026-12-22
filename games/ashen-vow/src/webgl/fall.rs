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
    let start = f.settled + if boss { 0.4 } else { 0. };
    smooth((s - start) / if boss { 0.42 } else { 0.34 })
}
pub(super) fn finish(key: u32, id: f64, s: f64, force: f64, drop: f64) -> Fall {
    let odd = if id.rem_euclid(2.) < 1. { 1. } else { -1. };
    let slide = |end: f64| 1. - (1. - unit(s / end)).powi(3);
    let sink = |start: f64, end: f64| drop * (1. - unit((s - start) / (end - start)).powi(2));
    let road = 0.9 * smooth(s / 0.3);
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
            // One in two is knocked off its feet and skids on its flank.
            roll: if odd > 0. { -2. * PI * smooth(s / 0.42) } else { 0. },
            spin: if odd > 0. { 0. } else { 0.35 * smooth(s / 0.3) },
            side: -1.35 * smooth((s - if odd > 0. { 0.2 } else { 0.03 }) / 0.26),
            settled: 0.52,
            ..Default::default()
        },
        // A broken wing: a tightening spiral into the road.
        3 => Fall {
            away: 0.5 * slide(0.46) + 0.32 * (3.5 * PI * unit(s / 0.44)).sin() * (1. - unit(s / 0.44)),
            near: road,
            up: sink(0.04, 0.44) + throw((s - 0.44).max(0.), 0.12, 0.05),
            spin: odd * 5. * PI * unit(s / 0.44).powf(1.3),
            roll: 0.75 * (PI * unit(s / 0.44)).sin() - 1.4 * smooth((s - 0.34) / 0.16),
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
            spin: -0.9 * smooth(s / 0.2) * (1. - smooth((s - 0.24) / 0.3)),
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
        // Bell: sits down hard, then keels over forward onto the bell.
        105 => Fall {
            away: 0.2 * slide(0.3),
            up: sink(0., 0.3),
            roll: -0.36 * smooth((s - 0.08) / 0.2) + 1.6 * tip(s, 0.34, 0.76),
            settled: 0.78,
            ..Default::default()
        },
        // Wyrm: rears against the blow, then ploughs in head first.
        106 => Fall {
            away: 0.36 * slide(0.3) + 0.1 * smooth((s - 0.3) / 0.3),
            up: sink(0.2, 0.52) + 0.24 * (PI * unit(s / 0.44)).sin(),
            roll: -0.75 * smooth(s / 0.2) * (1. - smooth((s - 0.24) / 0.24))
                + 1.2 * smooth((s - 0.26) / 0.28),
            side: 0.2 * smooth((s - 0.36) / 0.24),
            settled: 0.64,
            ..Default::default()
        },
        // Twin: turns between the faces, then drops on the flank.
        107 => Fall {
            away: 0.26 * slide(0.4),
            up: sink(0., 0.3),
            spin: 0.7 * smooth(s / 0.12) * (1. - smooth((s - 0.2) / 0.3)),
            roll: 0.22 * smooth(s / 0.16) * (1. - smooth((s - 0.2) / 0.2))
                - 0.48 * PI * tip(s, 0.24, 0.63),
            side: 0.4 * smooth((s - 0.36) / 0.3),
            settled: 0.76,
            ..Default::default()
        },
        // Sun: rises once more, hangs, and falls out of the sky.
        108 => Fall {
            away: 0.2 * slide(0.5),
            up: (drop + 0.14 * smooth(s / 0.26)) * (1. - unit((s - 0.34) / 0.24).powi(2)),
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
    let rest = smooth((s - 0.55 * f.settled) / (0.35 * f.settled));
    if matches!(r.key, 5 | 9) {
        // An empty robe has no trunk to hold it up.
        r.root.scale.x = r.root.scale.x.signum() * size * (1. - 0.38 * rest);
    }
    let pivot = r.point("hips");
    let mirror = r.root.scale.x.signum();
    let q = Quat::from_rotation_z(f.roll)
        * Quat::from_rotation_y(mirror * f.spin)
        * Quat::from_rotation_x(f.side);
    let rel = r.root.pos - pivot;
    r.root.q = q * r.root.q;
    r.root.pos = pivot + q * rel;
    let flat = !matches!(r.key, 3 | 102);
    if flat {
        // The spine comes to rest level, not propped on the shoulder.
        let wolf = r.key == 2;
        let trunk = r.point("hips") - r.point("torso");
        let slope =
            (trunk.y.atan2(trunk.x.abs()) + if wolf { -0.3 } else { 0. }) * trunk.x.signum();
        let pivot = r.point("torso");
        let f = if wolf { smooth((s - 0.26) / 0.24) } else { rest };
        let q = Quat::from_rotation_z(-slope * f);
        r.root.q = q * r.root.q;
        r.root.pos = pivot + q * (r.root.pos - pivot);
    }
    let lowest = |joints: &[(&str, f64)]| {
        joints
            .iter()
            .filter(|(n, _)| r.has(n))
            .map(|(n, pad)| r.point(n).y - pad * size)
            .fold(f64::INFINITY, f64::min)
    };
    let mut low = lowest(&BODY);
    // Hips and shoulders carry the weight. Loose limbs give way to them.
    if flat && r.key != 108 {
        low += (lowest(&BODY[..2]) - low) * rest;
    }
    let blend = smooth(s / 0.07);
    r.root.pos.y += (floor + f.up * size - low) * blend;
    // Bodies lie behind every live foe without leaving their own shadow.
    r.root.pos.y -= f.near * pitch() / rise();
    r.root.pos.z -= f.near;
}
/// A dead limb sinks to the road once the trunk lies still.
pub(super) fn relax(r: &mut Rig, f: &Fall, floor: f64, s: f64) {
    let w = smooth((s - 0.72 * f.settled) / 0.2);
    // Kneeling and seated bodies keep their pose.
    if w <= 0. || matches!(r.key, 2 | 3 | 102) {
        return;
    }
    let size = r.root.scale.y;
    // Legs lie out in line with the trunk.
    let mut along = r.point("hips") - r.point("torso");
    along.y = 0.;
    let along = along.normalize_or(-V::X);
    let inverse = r.root.local().inverse();
    for (joint, end) in [
        ("neck", "head"),
        // Wings and tail lie back along the body.
        ("arm", "wrist1"),
        ("tail", "spine0"),
        ("spine0", "spine1"),
        ("spine1", "spine2"),
        ("offArm", "wrist-1"),
        ("wrist1", "fan1"),
        ("wrist-1", "fan-1"),
        ("arm", "elbow"),
        ("elbow", "hand"),
        ("offArm", "offElbow"),
        ("offElbow", "offHand"),
        ("thigh", "knee"),
        ("knee", "foot"),
        ("offThigh", "offKnee"),
        ("offKnee", "offFoot"),
    ] {
        let wing = end.starts_with("wrist") || end.starts_with("fan") || end.starts_with("spine");
        if joint == "neck" && r.key != 106 {
            continue;
        }
        if !r.has(joint) || !r.has(end) || r.key == 106 && end.to_lowercase().ends_with("elbow") {
            continue;
        }
        let from = r.point(joint);
        let mut to = r.point(end);
        let reach = (to - from).length();
        let low = floor + 0.05 * size;
        if (to.y - low).abs() < 0.01 * size {
            continue;
        }
        // Swing down on the side the limb already points to.
        let drop = (from.y - low).clamp(-0.5 * reach, 0.5 * reach);
        let mut flat = to - from;
        flat.y = 0.;
        if wing || joint.ends_with("high") || joint.ends_with("nee") {
            flat = along * reach + flat * 0.3;
        }
        if joint == "neck" {
            flat = -along;
        }
        flat = flat.normalize_or(V::X) * (reach * reach - drop * drop).max(0.).sqrt();
        to = V::new(from.x + flat.x, from.y - drop, from.z + flat.z);
        let end = r.index(end);
        super::contact::turn(r, joint, end, inverse.transform_point3(to), w);
    }
}
