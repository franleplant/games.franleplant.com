//! Puts the striking edge on the victim on the damage tick. The drawing
//! leads: this only closes the last few centimetres between the authored
//! blow and a body of a different size, and gives heavy clubs a road to
//! drag on between blows.
use super::{rig::Rig, world, Mat, V};
use crate::attack::*;
use crate::stage::{pitch, rise};
use glam::{DQuat as Quat, DVec2};
use std::f64::consts::{PI, TAU};

fn smooth(v: f64) -> f64 {
    let v = v.clamp(0., 1.);
    v * v * (3. - 2. * v)
}
pub(super) fn melee(attack: i32) -> bool {
    matches!(
        attack,
        SLASH | POUNCE | SLAM | RUSH | FEINT | HOWL | WALL | BRACE | BLINK
    )
}
/// Weight of the correction `t` seconds from the damage tick. A head driven
/// into the road stays there until the arms haul it back.
fn grip(attack: i32, t: f64) -> f64 {
    let (hold, out) = if attack == SLAM { (0.3, 0.2) } else { (0.075, 0.13) };
    // An overhead blow is seen coming down, three drawings long.
    let fall = if attack == SLAM { 0.72 * ((t + 0.11) / 0.11).clamp(0., 1.).powi(2) } else { 0. };
    smooth((t + 0.045) / 0.044).max(if t < 0. { fall } else { 0. }) * (1. - smooth((t - hold) / out))
}
/// Where the blow travels, in stage coordinates (y grows downwards).
pub(super) fn wound(attack: i32, t: f64, hero: f64) -> V {
    let u = (t / 0.09).clamp(0., 1.);
    let (x, y) = match attack {
        // An overhead blow meets the pauldron, slides off and hits the road.
        SLAM => (0.02 + 0.2 * u, -0.78 + 0.7 * u.powf(1.4)),
        // Cuts and thrusts pass through the belt line.
        SLASH | WALL => (0. - 0.05 * u, -0.62 + 0.12 * u),
        FEINT => (0.02, -0.7 + 0.22 * u),
        _ => (0.01, -0.6),
    };
    V::new(x * hero, y * hero, 0.42)
}

/// A keeper's body language for one attack: where the weapon points and what
/// the trunk does, so the counter can be read without the label.
#[derive(Clone, Copy, Default)]
pub(super) struct Gesture {
    /// Weapon tip from the root in body heights, x away from the hero.
    pub tip: V,
    pub weight: f64,
    /// Trunk pitch. Positive bows towards the hero.
    pub bow: f64,
    pub lift: f64,
    pub spin: f64,
    /// The drawing keeps the arms. Only the trunk moves.
    pub limp: bool,
}
fn keys(t: f64, k: &[(f64, f64)]) -> f64 {
    let i = k.iter().position(|p| p.0 > t);
    match i {
        Some(0) => k[0].1,
        None => k[k.len() - 1].1,
        Some(i) => {
            let (a, b) = (k[i - 1], k[i]);
            a.1 + (b.1 - a.1) * smooth((t - a.0) / (b.0 - a.0))
        }
    }
}
/// `t` counts from the release of a cast, or from the damage tick of a blow.
/// `since` counts from the start of the warning.
pub(super) fn gesture(key: u32, attack: i32, t: f64, since: f64) -> Option<Gesture> {
    if key < 101 {
        return None;
    }
    let lord = key == 102;
    let path = |x: &[(f64, f64)], y: &[(f64, f64)], z: f64| V::new(keys(t, x), keys(t, y), z);
    let mut end = 0.42;
    let mut g = match attack {
        // Draws the charge back to the hip, then pushes it out level.
        ORB => Gesture {
            tip: path(&[(-0.5, 0.62), (-0.1, 0.7), (0.03, -1.05), (0.2, -0.95)], &[(-0.1, 0.36), (0.03, 0.62)], 0.3),
            bow: keys(t, &[(-0.5, -0.14), (-0.1, -0.26), (0.05, 0.34), (0.3, 0.1)]),
            ..Default::default()
        },
        // Takes aim down the shaft and holds dead still. Three hard kicks.
        VOLLEY => Gesture {
            tip: path(&[(-0.5, -0.5), (-0.03, -0.42), (0.03, -1.25), (0.1, -0.6), (0.15, -1.25), (0.22, -0.6), (0.27, -1.25), (0.4, -0.8)], &[(-0.6, 0.92), (0., 0.86), (0.4, 0.8)], 0.26),
            bow: keys(t, &[(-0.4, -0.2), (-0.03, -0.26), (0.04, 0.34), (0.1, 0.), (0.16, 0.34), (0.22, 0.), (0.28, 0.32), (0.42, 0.)]),
            ..Default::default()
        },
        // Points at the sky, chest open, and hauls it down.
        RAIN => Gesture {
            tip: path(&[(-0.5, 0.12), (0., 0.2), (0.1, -0.8)], &[(-0.7, 1.1), (-0.35, 1.72), (0., 1.78), (0.1, 0.4)], 0.2),
            bow: keys(t, &[(-0.5, -0.3), (0., -0.4), (0.1, 0.36), (0.4, 0.1)]),
            lift: keys(t, &[(-0.6, 0.), (-0.05, 0.2), (0.1, 0.)]),
            ..Default::default()
        },
        // Folds low with the edge behind on the stones, then rips it upwards.
        WAVE => Gesture {
            tip: path(&[(-0.4, 0.84), (-0.06, 0.9), (0.02, -0.7), (0.12, -0.72), (0.3, -0.3)], &[(-0.4, 0.07), (0.02, 0.07), (0.12, 1.1), (0.3, 1.45)], 0.42),
            bow: keys(t, &[(-0.4, 0.5), (-0.05, 0.58), (0.12, -0.24), (0.4, 0.)]),
            lift: keys(t, &[(-0.3, -0.08), (0., -0.1), (0.14, 0.12), (0.35, 0.)]),
            ..Default::default()
        },
        // Heaves the weapon right up over the crown and leans back under it.
        SLAM if !lord => Gesture {
            tip: path(&[(-1.1, -0.5), (-0.5, 0.34), (-0.12, 0.5)], &[(-1.1, 0.3), (-0.5, 1.7), (-0.12, 1.86)], 0.3),
            bow: keys(t, &[(-1.1, 0.4), (-0.5, -0.36), (-0.1, -0.56)]),
            lift: keys(t, &[(-0.6, 0.), (-0.1, 0.1)]),
            ..Default::default()
        },
        // Raises the haft upright in front and drives it into the ground.
        ROOTS => {
            end = 0.6;
            Gesture {
                tip: path(&[(-0.85, 0.7), (-0.35, -0.1), (-0.08, -0.16), (0.02, -0.52)], &[(-0.85, 0.16), (-0.35, 1.4), (-0.05, 1.72), (0.03, 0.02), (0.6, 0.02)], 0.34),
                bow: keys(t, &[(-0.85, 0.42), (-0.3, -0.24), (-0.05, -0.42), (0.04, 0.62), (0.45, 0.5)]),
                lift: keys(t, &[(-0.3, 0.), (-0.06, 0.16), (0.03, -0.12), (0.5, -0.06)]),
                ..Default::default()
            }
        }
        // Winds all the way round to the rear, swings through and overshoots.
        TOLL => Gesture {
            tip: path(&[(-0.6, 0.5), (-0.1, 1.), (0.04, -0.82), (0.3, -0.78)], &[(-0.6, 0.7), (-0.1, 1.35), (0.04, 0.1), (0.3, 0.12)], 0.5),
            bow: keys(t, &[(-0.4, -0.1), (-0.1, -0.3), (0.06, 0.4), (0.3, 0.)]),
            spin: keys(t, &[(-0.6, 0.), (-0.1, -0.75), (0.05, 0.5), (0.4, 0.)]),
            ..Default::default()
        },
        // Rears up to full height, wings or arms wide, and falls on the wind.
        BLIZZARD => Gesture {
            tip: path(&[(-0.6, 0.5), (-0.05, 0.72), (0.08, -0.95)], &[(-0.6, 0.8), (-0.05, 1.4), (0.08, 0.7)], 0.5),
            bow: keys(t, &[(-0.7, 0.), (-0.15, -0.62), (-0.04, -0.68), (0.1, 0.42), (0.4, 0.1)]),
            lift: keys(t, &[(-0.7, 0.), (-0.06, 0.34), (0.1, -0.05), (0.4, 0.)]),
            ..Default::default()
        },
        // Shows its back: one slow turn that snaps round at the end.
        MIRROR => Gesture {
            tip: path(&[(-0.5, -0.55), (0., -0.6), (0.08, -0.95)], &[(-0.5, 1.2), (0., 1.1), (0.08, 0.6)], 0.4),
            bow: keys(t, &[(-0.5, -0.1), (0., -0.16), (0.08, 0.3), (0.4, 0.)]),
            spin: keys(t, &[(-0.9, 0.), (-0.35, PI), (-0.14, PI), (0.03, TAU)]),
            ..Default::default()
        },
        // Climbs until the disc covers the sun, then drops out of it.
        ECLIPSE => Gesture {
            tip: path(&[(-0.6, 0.), (0., 0.05), (0.1, -0.85)], &[(-0.8, 1.1), (-0.3, 1.8), (0., 1.85), (0.1, 0.35)], 0.2),
            bow: keys(t, &[(-0.5, -0.1), (0., -0.22), (0.1, 0.3), (0.4, 0.)]),
            lift: keys(t, &[(-1., 0.), (-0.1, 0.17), (0., 0.17), (0.12, -0.12), (0.4, 0.)]),
            ..Default::default()
        },
        // Couched like a lance, weight over the front knee.
        RUSH if !lord => Gesture {
            tip: path(&[(-0.6, -0.42)], &[(-0.6, 0.62)], 0.34),
            bow: keys(t, &[(-0.6, 0.3), (-0.1, 0.42), (0., 0.1)]),
            ..Default::default()
        },
        // Hand on the hip, edge hidden behind the body.
        BLINK if !lord => Gesture {
            tip: path(&[(-0.6, 0.74)], &[(-0.6, 0.26)], 0.4),
            bow: keys(t, &[(-0.6, 0.34), (-0.1, 0.46), (0., 0.1)]),
            spin: keys(t, &[(-0.6, 0.), (-0.3, -0.5), (-0.06, -0.5), (0., 0.)]),
            ..Default::default()
        },
        // The tall lie: overhead and wide open, then it comes in low.
        FEINT if !lord => Gesture {
            tip: path(&[(-0.6, 0.3), (-0.2, 0.36), (-0.06, 0.7)], &[(-0.6, 1.62), (-0.2, 1.62), (-0.06, 0.5)], 0.3),
            bow: keys(t, &[(-0.6, -0.26), (-0.2, -0.3), (-0.05, 0.4), (0., 0.1)]),
            ..Default::default()
        },
        _ => Gesture { limp: true, ..Default::default() },
    };
    // A warning is a spring being wound, from its first tick to its last. The
    // trunk sinks and turns away, and the weapon is drawn back a little more
    // on every breath.
    let whole = (since - t).max(0.3);
    let coil = (since / whole).clamp(0., 1.).powf(0.8) * (1. - smooth((t + 0.17) / 0.1));
    // A drawing that already leans hard is wound up as far as it goes.
    // Only a blow with the weapon has to come back from there in time.
    let coil = if melee(attack) { coil * (1. - g.bow.abs() / 0.45).clamp(0., 1.) } else { coil };
    let breath = coil * (since * 7.5).sin();
    g.bow -= 0.3 * coil + 0.08 * breath;
    g.lift += 0.03 * breath - 0.07 * coil;
    if attack != MIRROR {
        // The disc on the Sun Eater's back swings wide.
        g.spin -= if key == 108 { 0.16 } else { 0.4 } * coil;
    }
    g.tip.x += 0.16 * coil;
    g.tip.y += 0.1 * coil + 0.03 * breath;
    if key == 106 && attack == RAIN {
        // The wyrm hangs above the road and spits downwards.
        g.bow = keys(t, &[(-0.6, 0.), (-0.2, 0.75), (0., 0.85), (0.1, 0.3), (0.4, 0.)]);
        g.lift = keys(t, &[(-0.7, 0.), (-0.15, 0.24), (0.05, 0.24), (0.35, 0.)]);
    }
    // Nobody holds a loaded pose dead still. The strain grows to the release.
    let strain = smooth(since / 0.5) * (1. - smooth((t + 0.12) / 0.1));
    let shake = (since * 21.).sin();
    g.bow += strain * (0.035 * shake - 0.09 * smooth((t + 0.7) / 0.6));
    g.tip.y += strain * 0.035 * (since * 21. + 0.9).sin();
    let fade = if melee(attack) {
        1. - smooth((t + 0.085) / 0.06)
    } else {
        1. - smooth((t - end) / 0.16)
    };
    g.weight = smooth(since / 0.22) * fade;
    // A short warning may begin part way round. The turn still starts at rest.
    g.spin *= smooth(since / 0.45);
    if melee(attack) {
        g.spin *= g.weight;
    }
    (g.weight > 0.).then_some(g)
}
/// How far a cut, `t` seconds old, throws a heavy head back. A blow that is
/// landing, `lands` seconds after its damage tick, is not thrown back by it.
pub(super) fn recoil(t: f64, lands: Option<f64>) -> f64 {
    if t <= 0. || t >= 0.34 {
        return 0.;
    }
    let spent = lands.map_or(1., |s| smooth((s - 0.14) / 0.12));
    1.15 * spent * (PI * (t / 0.34).sqrt()).sin()
}
/// The trunk folds away from a hit and whips back, on top of any stance.
/// `down` drives it into the ground instead.
pub(super) fn flinch(r: &mut Rig, t: f64, force: f64, down: bool) {
    // Without feet to catch it, a floating body swings back like a bell.
    let bow = if matches!(r.key, 101 | 103) {
        keys(t, &[(0., 0.), (0.035, -1.), (0.07, -0.5), (0.13, 0.7), (0.22, 0.45), (0.34, 0.)])
    } else {
        keys(t, &[(0., 0.), (0.035, -1.), (0.09, -0.8), (0.2, 0.3), (0.34, 0.)])
    };
    let turn = keys(t, &[(0., 0.), (0.05, 0.3), (0.12, 0.2), (0.32, 0.)]);
    if t <= 0. || t >= 0.34 {
        return;
    }
    let g = Gesture {
        bow: force * if down { -0.9 * bow } else { bow },
        spin: force * turn,
        weight: 1.,
        ..Default::default()
    };
    embody(r, &g);
}
/// A keeper between two moves is awake: it breathes, shifts its weight and
/// sizes the hero up. `calm` is 0 while it does anything else.
pub(super) fn rest(r: &mut Rig, time: f64, calm: f64) {
    if calm <= 0.01 {
        return;
    }
    let slow = (time * 1.9).sin();
    let g = Gesture {
        bow: calm * (0.09 * (time * 3.1).sin() - 0.05 * slow),
        spin: calm * 0.2 * slow,
        lift: calm * if r.key == 108 { 0.1 } else { 0.05 } * (time * 2.6).sin(),
        weight: 1.,
        ..Default::default()
    };
    embody(r, &g);
    if r.key == 108 {
        hover(r, time, calm);
    }
}
/// The Sun Eater treads the air: the near knee is drawn up, the far leg
/// trails with its toes down, and the spear rides the same slow swell.
fn hover(r: &mut Rig, time: f64, w: f64) {
    let swell = (time * 2.6 - 0.7).sin();
    let lean = |r: &mut Rig, name: &str, by: f64| {
        let i = r.index(name);
        let q = (Mat::from_quat(r.root.q) * world(&r.bones, i)).to_scale_rotation_translation().1;
        let step = Quat::from_axis_angle(q.inverse() * V::Z, by * w);
        let b = r.edit(name);
        b.q = (b.q * step).normalize();
    };
    lean(r, "thigh", -0.75 - 0.12 * swell);
    lean(r, "knee", 1.05 + 0.16 * swell);
    lean(r, "foot", 0.35);
    lean(r, "offThigh", 0.2 + 0.1 * swell);
    lean(r, "offKnee", 0.35 - 0.1 * swell);
    lean(r, "offFoot", 0.55);
    lean(r, "arm", 0.16 * (time * 1.9 + 0.8).sin());
}
/// Bend the trunk over the hips, or tip the whole body of a floating keeper.
fn embody(r: &mut Rig, g: &Gesture) {
    let size = r.root.scale.y;
    let float = matches!(r.key, 101 | 103 | 106 | 108);
    let w = g.weight;
    if float {
        let pivot = r.point("hips");
        let q = Quat::from_rotation_z(g.bow * 0.62 * w);
        r.root.pos = pivot + q * (r.root.pos - pivot);
        r.root.q = q * r.root.q;
        r.root.pos.y += g.lift * size * w;
    }
    if g.spin != 0. {
        r.root.q = Quat::from_rotation_y(g.spin) * r.root.q;
    }
    // The root is mirrored, so a bow towards the hero turns the other way
    // inside the rig.
    for (name, share) in [("lumbar", 0.4), ("torso", 0.35), ("neck", -0.3)] {
        if r.key == 106 || !r.has(name) {
            continue;
        }
        let i = r.index(name);
        let q = (Mat::from_quat(r.root.q) * world(&r.bones, i))
            .to_scale_rotation_translation()
            .1;
        let axis = V::Z;
        let step = Quat::from_axis_angle(q.inverse() * axis, -g.bow * share * w);
        let b = r.edit(name);
        b.q = (b.q * step).normalize();
    }
}

/// How a heavy club travels between blows.
#[derive(Clone, Copy, PartialEq, Debug)]
pub(super) enum Haul {
    /// The attack drawing owns the arms.
    Swing,
    /// Walking up: the iron head scrapes along behind the heel.
    Trail,
    /// Stunned, open or backing off: the head rests on the road in front.
    Rest,
}
/// Windups whose drawing carried the weapon across the face. Fist and tip in
/// body heights from the root, and how much of it applies.
fn carriage(key: u32, attack: i32, t: f64) -> Option<(V, V, f64)> {
    let (hand, tip, from) = match (key, attack) {
        // The odachi stands over the helmet, both fists above the horns.
        (102, RUSH) => (V::new(-0.1, 0.96, 0.24), V::new(0.3, 1.74, 0.3), -1.5),
        // The lie: the point low in front, and it leads the lunge.
        (102, FEINT) => (V::new(0.08, 0.4, 0.3), V::new(-0.84, 0.2, 0.42), -1.5),
        // Couched under the arm, below the mask.
        (108, RUSH) => (V::new(0.16, 0.44, 0.24), V::new(-0.56, 0.5, 0.34), -1.1),
        _ => return None,
    };
    // The low point goes straight in. It is not swung back first.
    let out = if key == 108 { 0.045 } else if attack == FEINT { 0.03 } else { 0.1 };
    let w = smooth((t - from) / 0.24) * (1. - smooth((t + out) / 0.05));
    (w > 0.).then_some((hand, tip, w))
}
/// A parry, `t` seconds after the steel met: the weapon stands still on the
/// hero's blade through the stop, then is thrown up and back over the
/// shoulder and drags the trunk after it.
#[derive(Clone, Copy)]
pub(super) struct Clash {
    pub t: f64,
    pub hold: f64,
    /// Where the hero's blade stands in the picture.
    pub guard: DVec2,
}
/// The point of the hero's blade that takes the blow. A blade that is not up
/// counts as standing where his guard has it.
pub(super) fn guard(sword: Option<(V, V)>, hero: f64) -> DVec2 {
    let y = -0.95 * hero;
    let x = sword
        .filter(|(hand, tip)| tip.y < y && hand.y > y)
        .map_or(0.56 * hero, |(hand, tip)| hand.x + (tip.x - hand.x) * (y - hand.y) / (tip.y - hand.y));
    DVec2::new(x.clamp(0.42 * hero, 0.8 * hero), y)
}
/// Air between the weapon and the guard. Negative when it is past it.
#[cfg(test)]
pub(super) fn reach_to(r: &Rig, guard: DVec2) -> DVec2 {
    foremost(r).map_or(DVec2::splat(9.), |q| q - guard)
}
/// The foremost point of the striking end. The haft does not count.
fn foremost(r: &Rig) -> Option<DVec2> {
    let root = r.root.local();
    let tip = r.point("tip");
    let near = 0.5 * (r.point("hand") - tip).length();
    r.edge
        .iter()
        .map(|&(i, p)| (root * world(&r.bones, i)).transform_point3(p))
        .filter(|p| (*p - tip).length() < near)
        .map(super::ink::projected)
        .min_by(|a, b| a.x.total_cmp(&b.x))
        .map(|q| q.truncate())
}
impl Clash {
    /// How long a parry owns the arms.
    pub const END: f64 = 0.62;
    fn age(&self) -> f64 {
        (self.t - self.hold).max(0.)
    }
    pub fn weight(&self) -> f64 {
        1. - smooth((self.age() - 0.34) / 0.24)
    }
    /// Weapon tip, from the root. `met` is where it was stopped.
    fn tip(&self, r: &Rig, met: V) -> V {
        let size = r.root.scale.y;
        let from = (met - r.root.pos) / size;
        let t = self.age();
        // Over the top in an arc, never back through the chest.
        let over = V::new(-0.34, 1.5, 0.4);
        let back = V::new(0.5, 1.36, 0.42);
        let sag = V::new(0.62, 0.7, 0.44);
        let a = 1. - (1. - (t / 0.09).clamp(0., 1.)).powi(2);
        let b = smooth((t - 0.06) / 0.13);
        let c = smooth((t - 0.24) / 0.3);
        from.lerp(over, a).lerp(back, b).lerp(sag, c)
    }
    /// The trunk is thrown back by the steel and catches itself on the heel.
    pub fn body(&self) -> Gesture {
        let t = self.age();
        Gesture {
            bow: keys(t, &[(0., 0.16), (0.08, -0.5), (0.2, -0.56), (0.42, 0.12), (0.6, 0.)]),
            spin: keys(t, &[(0., 0.), (0.1, 0.34), (0.24, 0.3), (0.5, 0.)]),
            lift: keys(t, &[(0., 0.), (0.1, 0.05), (0.24, 0.)]),
            weight: 1.,
            ..Default::default()
        }
    }
    /// Distance the keeper is driven back, in body heights.
    pub fn away(&self) -> f64 {
        0.2 * smooth(self.age() / 0.14) * (1. - smooth((self.age() - 0.3) / 0.3))
    }
}
/// The weapon correction, carried from frame to frame by one actor.
#[derive(Clone, Copy, Default)]
pub(super) struct Reach {
    weight: f64,
    /// Relative to the root, in body heights.
    goal: V,
    arm: Option<[Quat; 3]>,
    /// Angle of the club shaft from straight down, growing away from the
    /// hero, and its share towards the camera.
    shaft: Option<(f64, f64)>,
    /// The arms of the last picture in which the swing was still free.
    clear: Option<[Quat; 3]>,
    /// Turn that keeps the shaft off the bearer's own face, and its side.
    dodge: (f64, f64),
    /// How far the fist is lowered from in front of the face.
    sink: f64,
    /// How far a spent club is lowered to the hip.
    rest: f64,
    /// How far the ogre's fist is brought out of his belly.
    out: f64,
    /// How far short of its mark a dodged blow falls.
    miss: f64,
    /// How far a spent blow has been drawn back out of the hero.
    leave: f64,
    /// The arms of the last picture. A parry starts from them.
    pub shown: Option<[Quat; 3]>,
    /// A parry: the point on the hero's blade, where the weapon tip was held
    /// for it, how far the body moved to get there, and the spark.
    steel: Option<DVec2>,
    met: Option<V>,
    push: f64,
    pub spark: Option<DVec2>,
}
/// The front of the hero at height `y` (upwards, in his own heights). It
/// holds for his guard, his brace and his run.
fn front(y: f64) -> Option<f64> {
    const X: [f64; 7] = [0.25, 0.25, 0.27, 0.3, 0.25, 0.18, 0.15];
    if !(-0.05..1.16).contains(&y) {
        return None;
    }
    let u = (y / 0.2).clamp(0., 5.999);
    let i = u as usize;
    Some(X[i] + (X[i + 1] - X[i]) * u.fract())
}
/// How far the striking edge is inside the hero on the picture. Negative
/// while there is still air between them.
pub(super) fn bite(r: &Rig, hero: f64) -> f64 {
    bite_at(r, hero, 0.)
}
/// The same for a hero who stands at road position `at`.
fn bite_at(r: &Rig, hero: f64, at: f64) -> f64 {
    let root = r.root.local();
    let mut last = usize::MAX;
    let mut m = Mat::IDENTITY;
    let mut deep = -9_f64;
    for &(i, p) in &r.edge {
        if i != last {
            (last, m) = (i, root * world(&r.bones, i));
        }
        let q = super::ink::projected(m.transform_point3(p) - V::X * at) / hero;
        // What has already passed behind his back does not count.
        if let Some(x) = front(-q.y).filter(|_| q.x > -0.9) {
            deep = deep.max(x - q.x);
        }
    }
    deep * hero
}
impl Reach {
    /// `t` is the age of the damage tick, negative during the swing.
    #[allow(clippy::too_many_arguments)]
    pub fn apply(
        &mut self,
        r: &mut Rig,
        attack: i32,
        t: f64,
        hero: f64,
        haul: Haul,
        dt: f64,
        pose: Option<Gesture>,
        clash: Option<Clash>,
        guarded: bool,
    ) {
        let size = r.root.scale.y;
        let club = matches!(r.key, 4 | 100);
        let w = if melee(attack) { grip(attack, t) } else { 0. };
        if let Some(c) = &clash {
            embody(r, &c.body());
        } else if let Some(g) = &pose {
            embody(r, g);
        }
        if attack == SLAM && r.key > 100 && clash.is_none() && (-0.11..0.).contains(&t) {
            // The body sinks into the blow before it lands, not after it.
            let sink = smooth((t + 0.11) / 0.11);
            let lift = if guarded { 0. } else { -0.3 * sink };
            embody(r, &Gesture { lift, bow: 0.22 * sink, weight: 1., ..Default::default() });
            // However deep, the boots stay on the road.
            let road = pitch() * r.root.pos.z / rise() + 0.055 * size;
            let low = ["foot", "offFoot"].into_iter().filter(|n| r.has(n)).map(|n| r.point(n).y).fold(f64::INFINITY, f64::min);
            if low.is_finite() {
                r.root.pos.y += (road - low).max(0.);
            }
        }
        // Jaws, wings and the wyrm's skull strike with the whole body.
        if matches!(r.key, 2 | 3 | 106) || !r.has("tip") {
            return;
        }
        let ease = 1. - (-dt * 11.).exp();
        if let Some(c) = clash.filter(|c| c.weight() > 0.) {
            self.weight = c.weight();
            // The steel is met where the swing was, whatever is drawn next.
            let left = 1. - smooth(c.age() / 0.2);
            for (n, q) in ARM.iter().zip(self.shown.into_iter().flatten()) {
                let b = r.edit(n);
                b.q = b.q.slerp(q, left);
            }
            // Steel on steel. The head is moved until its own front edge, not
            // a joint, stands on the hero's blade. What the arm cannot reach,
            // the body does.
            let guard = *self.steel.get_or_insert(c.guard);
            let start = V::new(guard.x + 0.12 * hero, (pitch() * 0.42 - guard.y) / rise(), 0.42);
            let mut met = self.met.unwrap_or(start);
            if c.age() == 0. {
                for _ in 0..8 {
                    solve(r, met, 1.);
                    let Some(q) = foremost(r) else { break };
                    let off = (guard - q).clamp_length_max(0.4) * 0.8;
                    met += V::new(off.x, -off.y / rise(), 0.);
                }
                self.met = Some(met);
                solve(r, met, 1.);
                if let Some(q) = foremost(r) {
                    self.push = (guard.x - q.x).clamp(-0.7, 0.7);
                    self.spark = Some(DVec2::new(guard.x, q.y));
                }
                self.goal = (met - r.root.pos) / size;
            } else {
                self.goal = c.tip(r, met);
                self.push *= (-dt * 9.).exp();
                for _ in 0..3 {
                    solve(r, r.root.pos + self.goal * size, self.weight);
                }
            }
            r.root.pos.x += self.push;
            // Whatever comes next, the weapon leaves without crossing him.
            r.root.pos.x += (bite(r, hero) + 0.03).max(0.);
            self.arm = club.then(|| ARM.map(|n| r.bone(n).q));
            return;
        }
        (self.steel, self.met, self.spark, self.push) = (None, None, None, 0.);
        // Hand a spent slam over to the haul before its weight fades.
        if w > 0. && !(club && haul != Haul::Swing && t > 0.3) {
            let mut goal = wound(attack, t, hero);
            // The head scrapes back with the body, never through the knees.
            if attack == SLAM {
                goal.x = goal.x.max(r.root.pos.x - 0.98 * size);
            }
            goal.y = (pitch() * goal.z - goal.y) / rise();
            self.goal = (goal - r.root.pos) / size;
            // The guard is already up: the swing ends on the steel.
            if guarded && t < 0.05 {
                let at = guard(None, hero);
                let head = V::new(at.x + 0.12 * hero, (pitch() * 0.42 - at.y) / rise(), 0.42);
                self.goal = (head - r.root.pos) / size;
            }
            self.weight = w;
            // It comes down from where it was held, not from the drawing.
            if let Some(g) = pose.filter(|g| attack == SLAM && t < 0. && !g.limp) {
                solve(r, r.root.pos + g.tip * size, 1. - w);
            }
        } else if let Some(g) = pose.filter(|g| !g.limp) {
            self.goal = g.tip;
            self.weight = g.weight;
        } else if club && haul != Haul::Swing {
            let to = if haul == Haul::Trail {
                V::new(if r.key == 4 { 0.74 } else { 0.56 }, 0.05, 0.3)
            } else {
                V::new(-0.8, 0.05, 0.24)
            };
            if self.weight < 0.05 {
                self.goal = to;
            }
            // Carry the head round the near side, not through the legs.
            let side = 0.5 * (to.x - self.goal.x).abs().min(0.6);
            self.goal = self.goal.lerp(to + V::Z * side, ease);
            self.weight += (1. - self.weight) * ease;
        } else {
            // Iron swings up from the road, it does not jump there.
            self.weight *= (-dt * if club { 9. } else { 16. }).exp();
        }
        // The ogre's axe and the Lord's blade go over the shoulder and come
        // down from there, never in level, at the height of the hero's chest.
        if matches!(r.key, 4 | 102) && attack == SLAM && clash.is_none() && (-0.24..0.).contains(&t) {
            let up = smooth((t + 0.24) / 0.1) * (1. - self.weight.min(w));
            let u = ((t + 0.12) / 0.12).clamp(0., 1.);
            let high = V::new(0.15 - 0.6 * u, 1.62 - 0.1 * u, 0.34);
            solve(r, r.root.pos + high * size, up);
        }
        // A flinch may throw the arm up. A spent club is too heavy to follow
        // it in one frame, so the solve starts from the arm it had before.
        let spent = club && (t > 0. && w > 0. || haul != Haul::Swing || w == 0. && self.weight > 0.06);
        if let Some(last) = self.arm.filter(|_| spent) {
            let ease = 1. - (-dt * 7.).exp();
            for (n, q) in ARM.iter().zip(last) {
                let b = r.edit(n);
                b.q = q.slerp(b.q, ease);
            }
        }
        if self.weight > 0.004 {
            solve(r, r.root.pos + self.goal * size, self.weight);
        }
        if r.key == 100 {
            // The fist comes down with the spent iron, never past the face.
            let on = haul == Haul::Rest && !(melee(attack) && t < 0.16);
            self.rest += (f64::from(on) - self.rest) * (1. - (-dt * 10.).exp());
            if self.rest > 0.01 {
                let hand = r.root.pos + V::new(-0.12, 0.4, 0.3) * size;
                super::collapse::reach(r, ARM, hand, V::new(0.4, -0.5, 0.6), f64::NEG_INFINITY, self.rest);
            }
        }
        self.arm = club.then(|| ARM.map(|n| r.bone(n).q));
        if let Some((hand, tip, w)) = carriage(r.key, attack, t) {
            let hand = r.root.pos + hand * size;
            let held = grip_of(r);
            let up = V::new(0.3, -0.6, 0.6);
            super::collapse::reach(r, ARM, hand, up, f64::NEG_INFINITY, w);
            let goal = r.root.local().inverse().transform_point3(r.root.pos + tip * size);
            let end = r.index("tip");
            for _ in 0..3 {
                turn(r, "hand", end, goal, w);
            }
            support(r, held);
        }
    }

    /// Iron has weight: the shaft turns about the fist along one arc, at a
    /// limited speed, on the near side of the body. `t` is the age of the
    /// damage tick, `kick` throws the head back from a parry.
    pub fn carry(&mut self, r: &mut Rig, slam: bool, t: f64, dt: f64, kick: f64, floor: f64) {
        if slam && t < 0. {
            // The back bends further under the load until the blow lets go.
            let load = smooth((t + 1.2) / 0.8) * (1. - smooth((t + 0.2) / 0.1));
            let bow = -load * (0.1 + 0.26 * smooth((t + 0.9) / 0.7)) + 0.03 * load * (t * 23.).sin();
            embody(r, &Gesture { bow, weight: 1., ..Default::default() });
        }
        let hand = r.point("hand");
        let d = r.point("tip") - hand;
        let long = d.length();
        if long < 1e-6 {
            return;
        }
        let d = d / long;
        let blow = slam && (-0.2..0.14).contains(&t);
        let high = smooth((d.y - 0.2) / 0.5);
        let side = if blow { d.z } else { d.z.clamp(0.34 * (1. - high), 0.62) };
        let mut to = d.x.atan2(-d.y);
        if slam && t < -0.2 {
            // The windup goes up behind the back, never across the body.
            let up = to.rem_euclid(TAU);
            to = if up > 1.08 * PI { 1.08 * PI } else { up };
        }
        to += kick * if to.cos() > 0. { 1. } else { -1. };
        let (angle, side) = match self.shaft {
            Some((from, z)) => {
                let turn = if slam && t < -0.2 {
                    let from = from.rem_euclid(TAU);
                    to - if from > 1.7 * PI { from - TAU } else { from }
                } else {
                    (to - from + PI).rem_euclid(TAU) - PI
                };
                let limit = if blow { 75. } else { 8.5 } * dt;
                let ease = 1. - (-dt * if blow { 60. } else { 9. }).exp();
                // Nothing holds the iron back where it lands.
                let lands = slam && (-0.04..0.1).contains(&t);
                let limit = if lands { TAU } else { limit };
                let ease = if lands { 1. } else { ease };
                (from + turn.clamp(-limit, limit), z + (side - z) * ease)
            }
            None => (to, side),
        };
        self.shaft = Some((angle, side));
        let flat = (1. - side * side).max(0.).sqrt();
        let mut goal = hand + V::new(angle.sin() * flat, -angle.cos() * flat, side) * long;
        goal.y = goal.y.max(floor + 0.05 * r.root.scale.y);
        let goal = r.root.local().inverse().transform_point3(goal);
        let tip = r.index("tip");
        for _ in 0..4 {
            turn(r, "hand", tip, goal, 1.);
        }
    }

    /// No weapon crosses the face of the one who carries it. The shaft turns
    /// about the fist to the side it is on. `on` fades it out for the blow.
    pub fn bare(&mut self, r: &mut Rig, dt: f64, on: f64) {
        if matches!(r.key, 2 | 3 | 106) || !r.has("tip") || !r.has("head") {
            return;
        }
        let size = r.root.scale.y;
        let club = matches!(r.key, 4 | 100);
        let flat = |p: V| {
            let q = super::ink::projected(p);
            glam::DVec2::new(q.x, q.y)
        };
        if r.key == 4 {
            // His belly is wide. The fist goes round it on the near side.
            let (fist, belt, nape) = (r.point("hand"), r.point("hips"), r.point("head"));
            let u = ((fist - belt).dot(nape - belt) / (nape - belt).length_squared()).clamp(0., 1.);
            let gap = fist - belt.lerp(nape, u);
            let wide = 0.4 * size;
            let want = if gap.x.abs() < wide && gap.y.abs() < wide {
                ((wide * wide - gap.x * gap.x).sqrt() - gap.z).clamp(0., 0.6 * size) * on
            } else {
                0.
            };
            self.out += (want / size - self.out) * (1. - (-dt * 14.).exp());
            if self.out > 1e-3 {
                let to = r.point("tip");
                let push = V::Z * self.out * size;
                super::collapse::reach(r, ARM, fist + push, V::new(0.3, -0.2, 1.2), f64::NEG_INFINITY, 1.);
                let goal = r.root.local().inverse().transform_point3(r.point("hand") + to - fist);
                let end = r.index("tip");
                for _ in 0..3 {
                    turn(r, "hand", end, goal, 1.);
                }
            }
        }
        // The joint sits at the nape. The face is above it.
        let face = r.point("head") + V::Y * 0.06 * size;
        let held = grip_of(r);
        let gap = flat(r.point("hand")) - flat(face);
        let clear = 0.26 * size;
        let low = if gap.x.abs() < clear {
            ((clear * clear - gap.x * gap.x).sqrt() - gap.y).clamp(0., 0.5 * size) * on
        } else {
            0.
        };
        // A fist held well above the crown stays there.
        let low = if gap.y < -0.2 * size { 0. } else { low };
        self.sink += (low / size - self.sink) * (1. - (-dt * if club { 11. } else { 18. }).exp());
        if self.sink > 1e-3 {
            let (from, to) = (r.point("hand"), r.point("tip"));
            let drop = V::Y * self.sink * size;
            super::collapse::reach(r, ARM, from - drop, V::new(0.3, -0.6, 0.6), f64::NEG_INFINITY, 1.);
            let goal = r.root.local().inverse().transform_point3(r.point("hand") + to - from);
            let end = r.index("tip");
            for _ in 0..3 {
                turn(r, "hand", end, goal, 1.);
            }
        }
        let fist = r.point("hand");
        let tip = r.point("tip");
        let (d, h) = (flat(tip) - flat(fist), flat(face) - flat(fist));
        let room = 0.17 * size;
        let near = h.length();
        let mut want = 0.;
        if on > 0. && near > 1.02 * room && near < d.length() + room && d.length() > 1e-6 {
            let off = d.angle_to(h);
            let need = (room / near).asin();
            if off.abs() < need {
                let side = if self.dodge.0.abs() > 0.02 { self.dodge.1 } else if off > 0. { -1. } else { 1. };
                self.dodge.1 = side;
                want = (off + side * need) * on;
            }
        }
        let turned = (want - self.dodge.0) * (1. - (-dt * 22.).exp());
        // Heavy iron gives way slowly.
        let fast = if club { 7. } else { 14. } * dt;
        self.dodge.0 += turned.clamp(-fast, fast);
        if self.dodge.0.abs() < 1e-3 {
            support(r, held);
            return;
        }
        // The picture looks along this line, so depth does not change.
        let eye = V::new(0., pitch(), rise()).normalize();
        let goal = fist + Quat::from_axis_angle(eye, -self.dodge.0) * (tip - fist);
        let goal = r.root.local().inverse().transform_point3(goal);
        let end = r.index("tip");
        for _ in 0..3 {
            turn(r, "hand", end, goal, 1.);
        }
        support(r, held);
    }

    /// One rule for every blow: air before the damage tick, contact on it.
    /// `t` is the age of the damage tick. The swing is stopped on its own arc
    /// at the last pose that leaves the hero clear, so it lands in one picture.
    pub fn land(&mut self, r: &mut Rig, attack: i32, t: f64, hero: f64, guarded: bool) {
        const AIR: f64 = 0.05;
        if !melee(attack) || !(-0.6..0.1).contains(&t) || r.edge.is_empty() {
            self.clear = None;
            return;
        }
        let armed = r.has("tip") && !matches!(r.key, 2 | 3 | 106);
        if t >= 0. {
            self.clear = None;
            // Jaws and skulls have no arm to close the last hand's width.
            if !armed {
                let short = (0.22 - bite(r, hero)).clamp(0., 0.5);
                r.root.pos.x -= short * (1. - smooth((t - 0.04) / 0.06));
            }
            return;
        }
        // A raised guard stands further out than the body behind it.
        // An overhead blow swings on, down to the blade that waits for it.
        let meets = guarded && attack == SLAM;
        let air = if meets { 0.12 } else if guarded { 0.3 } else { AIR } * hero;
        let now = ARM.map(|n| r.bone(n).q);
        let stopped = bite(r, hero) > -air;
        if armed && stopped && !meets {
            let held = grip_of(r);
            if let Some(from) = self.clear {
                let mut swing = |f: f64| {
                    for ((n, a), b) in ARM.iter().zip(from).zip(now) {
                        r.edit(n).q = a.slerp(b, f);
                    }
                    bite(r, hero)
                };
                let mut at = 0.;
                while at < 0.95 && swing(at + 0.05) <= -air {
                    at += 0.05;
                }
                swing(at);
            }
            // The back bows under an overhead blow. The head stays up there.
            let high = V::new(0.42 * hero, 1.2 * hero, 0.42);
            let tip = super::ink::projected(r.point("tip")).y / hero;
            // An axe waits above his head, not against his chest.
            if attack == SLAM && tip > if r.key == 4 { -1.1 } else { -0.7 } {
                let y = (pitch() * high.z + high.y) / rise();
                solve(r, V::new(high.x + air, y, high.z), 1.);
            }
            // A level blow waits at the height where it lands. Between two
            // poses of the arm the head may sink to the shins.
            let level = wound(attack, 0., hero);
            if attack != SLAM && tip > level.y / hero + 0.2 {
                let y = (pitch() * level.z - level.y) / rise();
                solve(r, V::new(0.3 * hero + air, y, level.z), 1.);
            }
            support(r, held);
        }
        // The trunk itself may carry the edge in.
        r.root.pos.x += (bite(r, hero) + air).max(0.);
        if armed && !stopped {
            self.clear = Some(now);
        }
    }

    /// Lift the weapon's head by `up`, so it stays on the road.
    pub fn raise(r: &mut Rig, up: f64) {
        let tip = r.point("tip");
        solve(r, V::new(tip.x, tip.y + up / rise(), tip.z), 1.);
    }

    /// A dodged blow cuts the place he left. The bearer stops short of where
    /// the hero stands now, `at`, for as long as the edge is out.
    pub fn spare(&mut self, r: &mut Rig, attack: i32, t: f64, hero: f64, at: Option<f64>, dt: f64) {
        const AIR: f64 = 0.1;
        self.miss *= (-dt * 7.).exp();
        if let Some(x) = at.filter(|_| melee(attack) && (0. ..0.36).contains(&t)) {
            let deep = bite_at(r, hero, x) + AIR * hero;
            self.miss = self.miss.max(deep.clamp(0., 0.9 * hero));
        }
        r.root.pos.x += self.miss;
    }

    /// A spent blow is drawn back out of the hero, wherever he is drawn, and
    /// stays out until the next one. `t` is the age of the damage tick.
    pub fn part(&mut self, r: &mut Rig, attack: i32, t: f64, hero: f64, at: f64, dt: f64) {
        let spent = melee(attack) && (0.12..1.2).contains(&t);
        let want = if spent {
            (bite_at(r, hero, at) + 0.04 * hero).clamp(0., 0.8 * hero)
        } else {
            0.
        };
        let rate = if want > self.leave { 32. } else { 5. };
        self.leave += (want - self.leave) * (1. - (-dt * rate).exp());
        r.root.pos.x += self.leave;
    }

    pub fn keep(&mut self, r: &Rig) {
        self.shown = r.has("tip").then(|| ARM.map(|n| r.bone(n).q));
    }

    /// The dead hand keeps the club. Its head falls to the road beside him.
    pub fn drop(&mut self, r: &mut Rig, floor: f64, s: f64) {
        let size = r.root.scale.y;
        let hand = r.point("hand");
        let to = V::new(hand.x - 0.6 * size, floor + 0.06 * size, hand.z + 0.18 * size);
        let from = r.root.pos + self.goal * size;
        let f = smooth(s / 0.34);
        let goal = if self.weight > 0.05 { from.lerp(to, f) } else { to };
        solve(r, goal, self.weight.max(f));
    }
}

pub(super) fn turn(r: &mut Rig, name: &str, end: usize, goal: V, weight: f64) {
    let i = r.index(name);
    let m = world(&r.bones, i);
    let pivot = m.w_axis.truncate();
    let from = world(&r.bones, end).w_axis.truncate() - pivot;
    let to = goal - pivot;
    if from.length_squared() < 1e-8 || to.length_squared() < 1e-8 {
        return;
    }
    let step = Quat::IDENTITY.slerp(
        Quat::from_rotation_arc(from.normalize(), to.normalize()),
        weight,
    );
    let q = m.to_scale_rotation_translation().1;
    let local = r.bones[i].q;
    r.bones[i].q = (local * q.inverse() * step * q).normalize();
}

const ARM: [&str; 3] = ["arm", "elbow", "hand"];
fn solve(r: &mut Rig, goal: V, w: f64) {
    let goal = r.root.local().inverse().transform_point3(goal);
    let tip = r.index("tip");
    let held = grip_of(r);
    let arm = ARM;
    let old = arm.map(|n| r.bone(n).q);
    for _ in 0..14 {
        turn(r, arm[2], tip, goal, 0.22);
        turn(r, arm[1], tip, goal, 0.6);
        turn(r, arm[0], tip, goal, 1.);
    }
    for (n, q) in arm.iter().zip(old) {
        let b = r.edit(n);
        b.q = q.slerp(b.q, w);
    }
    support(r, held);
}
/// Where a second hand holds the haft, if it does.
fn grip_of(r: &Rig) -> Option<V> {
    let weapon = r.index("weapon");
    let tip = r.index("tip");
    if r.has("offHand") && r.has("offElbow") {
        let m = world(&r.bones, weapon).inverse();
        let p = m.transform_point3(world(&r.bones, r.index("offHand")).w_axis.truncate());
        let axis = m
            .transform_point3(world(&r.bones, tip).w_axis.truncate())
            .normalize_or_zero();
        ((p - axis * p.dot(axis)).length() < 0.12 && p.dot(axis).abs() < 0.6).then_some(p)
    } else {
        None
    }
}
/// A second hand on the haft stays on the haft.
fn support(r: &mut Rig, held: Option<V>) {
    if let Some(p) = held {
        let weapon = r.index("weapon");
        let goal = world(&r.bones, weapon).transform_point3(p);
        let end = r.index("offHand");
        for _ in 0..10 {
            turn(r, "offElbow", end, goal, 0.6);
            turn(r, "offArm", end, goal, 1.);
        }
    }
}
