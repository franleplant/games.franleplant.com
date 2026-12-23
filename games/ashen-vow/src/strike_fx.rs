//! One brush for every blow: weapon crescents, flying cuts and contact marks.
//! Each stroke has three flat passes, dark sumi ink, a pigment and a paper-white
//! core, so the effects sit in the same print as the painted backgrounds.
use crate::{
    flag,
    canvas::*,
    combat_fx::{clamp, ease, mix},
    fx,
};

pub(crate) type Point = (f64, f64);

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Dye {
    pub ink: &'static str,
    pub body: &'static str,
    pub hot: &'static str,
}
const fn dye(ink: &'static str, body: &'static str, hot: &'static str) -> Dye {
    Dye { ink, body, hot }
}
pub(crate) const STEEL: Dye = dye("#12142a", "#7fcfec", "#fffdf4");
pub(crate) const GOLD: Dye = dye("#34130c", "#ffb322", "#fff7cf");
pub(crate) const BLOOD: Dye = dye("#2a0615", "#e3213b", "#ffeedd");
pub(crate) const EMBER: Dye = dye("#2c0d12", "#ff6420", "#ffe7ab");
pub(crate) const WATER: Dye = dye("#0b1f42", "#2cb4dc", "#eaffff");
pub(crate) const STORM: Dye = dye("#1d0d3b", "#9a5bff", "#f7ecff");
pub(crate) const JADE: Dye = dye("#0a2b25", "#3ed79a", "#efffe8");

/// Seconds a finished stroke stays on screen.
pub(crate) const STROKE_LIFE: f64 = 0.085;
/// Seconds a contact mark needs to clear completely.
pub(crate) const IMPACT_LIFE: f64 = 0.42;

pub(crate) fn hash(seed: f64, i: f64) -> f64 {
    let v = (seed * 12.9898 + i * 78.233).sin() * 43758.5453;
    v - v.floor()
}

fn fill(c: &Context, color: &str, points: impl IntoIterator<Item = Point>) {
    c.begin_path();
    for (x, y) in points {
        c.line_to(x, y);
    }
    c.close_path();
    c.set_fill_style_str(color);
    c.fill();
}

/// A lens-shaped brush stroke. `belly` places the widest point along it.
pub(crate) fn stroke(c: &Context, a: Point, b: Point, width: f64, belly: f64, color: &str) {
    let (dx, dy) = (b.0 - a.0, b.1 - a.1);
    let length = dx.hypot(dy);
    if length < 0.003 || width <= 0. {
        return;
    }
    let (nx, ny) = (-dy / length * width, dx / length * width);
    let (mx, my) = (a.0 + dx * belly, a.1 + dy * belly);
    c.begin_path();
    c.move_to(a.0, a.1);
    c.quadratic_curve_to(mx + nx, my + ny, b.0, b.1);
    c.quadratic_curve_to(mx - nx, my - ny, a.0, a.1);
    c.set_fill_style_str(color);
    c.fill();
}

/// A tapered moon along the tip's path. Each entry is a point on the leading
/// edge and the unit direction toward the inside of the curve. `fade` is one
/// while the blade moves. The stroke then dries from its tail.
///
/// `blade` above zero opens the live end, so the stroke starts on the steel.
pub(crate) fn crescent(c: &Context, arc: &[(Point, Point)], width: f64, fade: f64, blade: f64, d: Dye) {
    let n = arc.len();
    if n < 8 || fade <= 0. || width <= 0. {
        return;
    }
    let from = ((1. - fade) * 0.6 * n as f64) as usize;
    let width = width * (0.3 + 0.7 * fade);
    // Both ends close to a point. The belly sits behind the live edge.
    let belly = |i: usize| {
        let u = (i - from) as f64 / (n - 1 - from) as f64;
        width * mix((PI * u.powf(1.7)).sin().max(0.).powf(0.8), u.powf(1.4), blade)
    };
    let band = |a: f64, b: f64, pad: f64, color: &str| {
        let at = |i: usize, s: f64, pad: f64| {
            let ((x, y), (nx, ny)) = arc[i];
            let w = belly(i);
            let r = s * w + pad * (w / width).min(1.);
            (x + nx * r, y + ny * r)
        };
        fill(
            c,
            color,
            (from..n)
                .map(|i| at(i, a, -pad))
                .chain((from..n).rev().map(|i| at(i, b, pad))),
        );
    };
    c.save();
    let alpha = c.global_alpha();
    c.set_global_alpha(alpha * fade.sqrt());
    band(0., 1., 0.02, d.ink);
    band(0.02, 0.78, 0., d.body);
    band(0.05, 0.4, 0., d.hot);
    // Dry hairs inside the belly.
    band(0.52, 0.57, 0., d.ink);
    band(0.86, 0.91, 0., d.body);
    c.restore();
}

/// The stroke a blade leaves behind it. Each entry is a point of the outer
/// edge and the point of the inner edge across from it. The last pair lies on
/// the steel, so the live end is the blade itself. It dries from the tail.
pub(crate) fn swath(c: &Context, fan: &[(Point, Point)], fade: f64, d: Dye) {
    let n = fan.len();
    if n < 8 || fade <= 0. {
        return;
    }
    let from = ((1. - fade) * 0.5 * n as f64) as usize;
    let thin = 0.4 + 0.6 * fade;
    let band = |a: f64, b: f64, pad: f64, color: &str| {
        let at = |i: usize, s: f64, pad: f64| {
            let ((x, y), (ix, iy)) = fan[i];
            // Drying narrows the stroke; its new tail is a point again.
            let u = ((i - from) as f64 / (n - 1 - from) as f64).min(1.);
            let k = s * thin * if from > 0 { u.sqrt() } else { 1. };
            let (dx, dy) = (ix - x, iy - y);
            let l = dx.hypot(dy).max(1e-6);
            let p = pad * (l / 0.12).min(1.);
            (x + dx * (k + p / l), y + dy * (k + p / l))
        };
        fill(
            c,
            color,
            (from..n)
                .map(|i| at(i, a, -pad))
                .chain((from..n).rev().map(|i| at(i, b, pad))),
        );
    };
    c.save();
    c.set_global_alpha(c.global_alpha() * fade.sqrt());
    band(0., 1., 0.016, d.ink);
    band(0.02, 0.8, 0., d.body);
    band(0.05, 0.42, 0., d.hot);
    // Dry hairs inside the belly.
    band(0.54, 0.585, 0., d.ink);
    band(0.87, 0.92, 0., d.body);
    c.restore();
}

/// A cut thrown off the blade. `f` runs from release to arrival.
pub(crate) fn flying_cut(c: &Context, from: Point, to: Point, f: f64, size: f64, d: Dye) {
    let f = clamp(f);
    let (dx, dy) = (to.0 - from.0, to.1 - from.1);
    let length = dx.hypot(dy);
    if length < 0.05 {
        return;
    }
    let angle = dy.atan2(dx);
    let r = size * mix(0.55, 1., ease(f));
    let travel = length * f;
    c.save();
    c.translate(from.0, from.1).unwrap_throw();
    c.rotate(angle).unwrap_throw();
    let alpha = c.global_alpha();
    // Hairs bend from the horns back toward the sword that threw them.
    let tail = travel.min(1.5);
    c.translate(travel, 0.).unwrap_throw();
    for (at, w, long, col) in [
        (-0.86, 0.05, 0.75, d.ink),
        (-0.7, 0.07, 1., d.body),
        (-0.36, 0.035, 0.62, d.ink),
        (0.1, 0.04, 0.5, d.body),
        (0.44, 0.05, 0.8, d.ink),
        (0.74, 0.075, 0.95, d.body),
        (0.9, 0.04, 0.6, d.hot),
    ] {
        let (x0, y0) = (r * (0.42 - 1.02 * at * at), at * r);
        let (x1, y1) = (x0 - tail * long, y0 * 0.45);
        let bend = (mix(x0, x1, 0.4), y0 * 1.12);
        c.set_global_alpha(alpha * 0.85);
        c.begin_path();
        c.move_to(x0, y0 - w * r);
        c.quadratic_curve_to(bend.0, bend.1 - w * r, x1, y1);
        c.quadratic_curve_to(bend.0, bend.1 + w * r * 0.5, x0, y0 + w * r);
        c.close_path();
        c.set_fill_style_str(col);
        c.fill();
    }
    c.set_global_alpha(alpha);
    // The upper horn runs long, as a wrist would pull it.
    for (outer, inner, col) in [(1.1, 0.34, d.ink), (1., 0.5, d.body), (0.95, 0.72, d.hot)] {
        c.begin_path();
        c.move_to(-0.95 * r, -1.14 * r);
        c.bezier_curve_to(0.2 * r * outer, -0.95 * r * outer, 0.75 * r * outer, 0.35 * r, -0.42 * r, 0.96 * r * outer);
        c.bezier_curve_to(0.75 * r * inner - 0.12 * r, 0.3 * r, 0.2 * r * inner, -0.72 * r, -0.95 * r, -1.14 * r);
        c.set_fill_style_str(col);
        c.fill();
    }
    c.restore();
}

/// How hard a contact reads, from a glancing cut to a killing blow.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Force {
    pub power: f64,
    pub critical: bool,
    pub finisher: bool,
}
pub(crate) fn force(m: &J) -> Force {
    let kind = scalar(m, "kind") as i32;
    let target = scalar(m, "target");
    let damage = scalar(m, "damage");
    let attack = scalar(m, "attack") as i32;
    let critical = damage < 0.;
    let finisher = target == -6. || kind == fx::BREAK;
    let slam = matches!(attack, crate::attack::SLAM | crate::attack::WALL);
    let power: f64 = if finisher {
        1.
    } else if kind == fx::HIT {
        if slam {
            0.9
        } else {
            0.55
        }
    } else if scalar(m, "cause") as i32 == fx::FURY {
        0.42
    } else if critical {
        0.8
    } else if matches!(kind, fx::RIPOSTE | fx::PARRY | fx::REFLECT) {
        0.72
    } else if matches!(kind, fx::FINISH | fx::DASH | fx::BOLT) {
        0.6
    } else {
        0.34
    };
    let kill: f64 = if target < 0. { 0.12 } else { 0. };
    // Large hits outweigh small ones of the same kind.
    let weight = 0.16 * clamp((damage.abs() - 24.) / 120.);
    Force {
        power: (power + kill + weight).min(1.),
        critical,
        finisher,
    }
}

/// Which of several blows on one body gets the full effect.
pub(crate) fn rank(m: &J) -> f64 {
    force(m).power
        + match scalar(m, "kind") as i32 {
            fx::BREAK => 2.,
            fx::SHATTER => 1.,
            _ => 0.,
        }
}

fn pigment(m: &J, power: Force) -> Dye {
    let kind = scalar(m, "kind") as i32;
    let cause = get(m, "cause").as_f64().map_or(kind, |v| v as i32);
    match cause {
        fx::TIDE | fx::SHATTER | fx::FROST => WATER,
        fx::BOLT => STORM,
        fx::FURY => BLOOD,
        fx::REFLECT | fx::BLOOM => JADE,
        _ if kind == fx::HIT => EMBER,
        _ if power.critical || power.finisher => GOLD,
        fx::RIPOSTE | fx::PARRY | fx::EMBER | fx::STAR | fx::STORM => GOLD,
        fx::DASH | fx::FANG => EMBER,
        _ => STEEL,
    }
}

/// A blow at the point where the edge met the body. `axis` is the direction
/// the blade was moving, so sparks and ink leave along the cut.
pub(crate) fn impact(c: &Context, m: &J, at: Point, axis: f64, age: f64, reduced: bool) {
    if !(0.0..IMPACT_LIFE).contains(&age) {
        return;
    }
    let f = force(m);
    let d = pigment(m, f);
    let seed = scalar(m, "id") * 3.7 + scalar(m, "tick") * 1.3;
    let size = (0.5 + 0.5 * f.power) * if f.finisher { 0.82 } else { 1. };
    c.save();
    c.translate(at.0, at.1).unwrap_throw();
    c.rotate(axis).unwrap_throw();
    let alpha = c.global_alpha() * if reduced { 0.55 } else { 1. };
    c.set_global_alpha(alpha);
    // A thrown cut lands as one slash in the color it flew in.
    let thrown = flag(m, "thrown");
    if thrown {
        let d = if d == BLOOD { BLOOD } else { STEEL };
        c.save();
        c.rotate(-axis).unwrap_throw();
        gash(c, age, size * if flag(m, "yields") { 0.75 } else { 1. }, d);
        c.restore();
    }
    // His own blows throw their sparks behind the bodies. In front stays a
    // small mark, so the blade and the wound can be read through it.
    let taken = scalar(m, "kind") as i32 == fx::HIT;
    if !reduced && taken {
        spray(c, seed, age, 0.8 * size, f, Matter::Flesh);
    }
    let size = if taken { size } else { 0.54 * size };
    // The cut itself opens in one drawing and closes from the tail.
    // A wound on the hero stays small enough to leave the body readable.
    let size = if scalar(m, "kind") as i32 == fx::HIT { 0.68 * size } else { size };
    let cut = clamp(age / (0.1 + 0.08 * f.power));
    if cut < 1. && !thrown {
        let open = 0.72 + 0.28 * ease(age / 0.034);
        let thin = (1. - cut * cut) * if reduced { 0.6 } else { 1. };
        let (back, front) = (-0.62 * size * open * (1. - cut), 0.98 * size * open);
        for (w, col, trim) in [(0.15, d.ink, 1.08), (0.094, d.body, 1.), (0.044, d.hot, 0.86)] {
            stroke(
                c,
                (back * trim, 0.),
                (front * trim, 0.),
                w * size * thin,
                0.42,
                col,
            );
        }
    }
    // A jagged flare for the hold. Heavier blows get more and longer points.
    let flare = 0.052 + 0.05 * f.power;
    // Steel rings on steel. Softer bodies open without a star.
    if age < flare && !reduced && !flag(m, "yields") && (taken || matter(m) == Matter::Steel || f.finisher) {
        let grow = 0.8 + 0.2 * ease(age / 0.02);
        let points = if f.finisher {
            11
        } else if f.critical {
            9
        } else {
            6
        };
        for (r, col) in [(0.36, d.ink), (0.29, d.body), (0.19, d.hot)] {
            let r = r * size * grow;
            fill(
                c,
                col,
                (0..points * 2).map(|i| {
                    let a = i as f64 * PI / points as f64;
                    let spike = if i % 2 == 0 {
                        // Stretch the points that lie along the cut.
                        (0.5 + 0.55 * hash(seed, i as f64)) * (0.42 + 1.15 * a.cos().powi(4))
                    } else {
                        0.27
                    };
                    (r * spike * a.cos(), r * spike * 0.86 * a.sin())
                }),
            );
        }
    }
    c.restore();
}

/// Where a thrown cut lands: one steep slash that opens downwards across the
/// body on the damage frame, holds, and dries from its top.
fn gash(c: &Context, age: f64, size: f64, d: Dye) {
    let u = age / 0.24;
    if u >= 1. {
        return;
    }
    let half = 0.62 * size;
    let open = 0.7 + 0.3 * ease(age / 0.035);
    let dry = ease(((u - 0.4) / 0.6).max(0.));
    // The slash leans the way the crescent flew and bows with it.
    let point = |q: f64| {
        let s = 2. * q - 1.;
        (half * (0.3 * (1. - s * s) - 0.42 * s), half * s)
    };
    let from = 0.85 * dry;
    let to = open;
    for (w, col, trim) in [(0.2, d.ink, 0.), (0.125, d.body, 0.03), (0.06, d.hot, 0.08)] {
        let (a, b) = (from + trim, to - trim);
        if b <= a {
            continue;
        }
        let edge = |i: i32, side: f64| {
            let q = i as f64 / 16.;
            let (x, y) = point(mix(a, b, q));
            (x + side * 0.5 * w * size * (1. - 0.6 * dry) * (PI * q).sin().max(0.).powf(0.8), y)
        };
        fill(c, col, (0..=16).map(|i| edge(i, 1.)).chain((0..=16).rev().map(|i| edge(i, -1.))));
    }
}

/// The large part of a decisive blow. It belongs behind the bodies, so the
/// struck one stays readable in front of it.
pub(crate) fn backing(c: &Context, m: &J, at: Point, axis: f64, age: f64, reduced: bool) {
    let f = force(m);
    let kind = scalar(m, "kind") as i32;
    if !(0.0..IMPACT_LIFE).contains(&age) || flag(m, "yields") || kind == fx::HIT || !flag(m, "target") || kind == fx::EVADE {
        return;
    }
    let d = pigment(m, f);
    let seed = scalar(m, "id") * 3.7 + scalar(m, "tick") * 1.3;
    let u = age / 0.3;
    let size = if f.finisher { 1.55 } else { 1. };
    c.save();
    c.translate(at.0, at.1).unwrap_throw();
    let blade = crate::combat_fx::blade_strike(kind as f64) || matches!(kind, fx::BREAK | fx::PARRY | fx::EMBER);
    if !reduced && blade && !flag(m, "breaksSeal") && !flag(m, "parried") {
        c.save();
        c.rotate(axis).unwrap_throw();
        spray(c, seed, age, 1.15 * (0.5 + 0.5 * f.power), f, matter(m));
        c.restore();
    }
    // Only a broken seal opens a ring. A killing cut has the hero's own arc.
    if u >= 1. || kind != fx::BREAK {
        c.restore();
        return;
    }
    if reduced {
        c.set_global_alpha(0.4 * c.global_alpha());
    }
    sundered(c, seed, u, size, d);
    c.restore();
}

/// A keeper's seal breaks: the brush ring comes apart in five pieces.
fn sundered(c: &Context, seed: f64, u: f64, size: f64, d: Dye) {
    let alpha = c.global_alpha();
    c.set_global_alpha(alpha * (1. - u * u));
    for i in 0..5 {
        let h = |k: f64| hash(seed + 3., i as f64 * 2.3 + k);
        let a = (i as f64 + 0.5 * h(1.)) * TAU / 5.;
        let away = size * (0.1 + (0.3 + 0.3 * h(2.)) * ease(u));
        let turn = (h(3.) - 0.5) * 2.2 * ease(u);
        c.save();
        c.translate(away * a.cos(), away * a.sin() + 0.5 * u * u).unwrap_throw();
        c.rotate(turn).unwrap_throw();
        let r = 0.34 * size;
        for (w, col, trim) in [(0.11, d.ink, 1.), (0.06, d.body, 0.9), (0.018, d.hot, 0.6)] {
            // Each piece is one lens of ink with the bend of the old ring.
            let span = (0.75 + 0.3 * h(4.)) * trim;
            let half = 0.5 * w * size * (1. - 0.6 * u);
            let edge = |i: i32, side: f64| {
                let q = i as f64 / 12.;
                let b = a + span * (q - 0.5);
                let rr = r + side * half * (PI * q).sin().max(0.).powf(0.7);
                (rr * b.cos() - r * a.cos(), rr * b.sin() - r * a.sin())
            };
            fill(c, col, (0..=12).map(|i| edge(i, 1.)).chain((0..=12).rev().map(|i| edge(i, -1.))));
        }
        c.restore();
    }
    c.set_global_alpha(alpha);
}

/// Breath drawn into a grip before a strike: thin strokes run in from outside
/// and end at `at`. `f` is the progress of the wind-up.
pub(crate) fn gather(c: &Context, at: Point, r: f64, f: f64, t: f64, d: Dye) {
    let alpha = c.global_alpha();
    for i in 0..9 {
        let k = i as f64;
        let p = (t * 2.1 + hash(21., k)).fract();
        let a = TAU * (k + 0.6 * hash(22., k)) / 9. + 0.5 * p;
        let (far, near) = (r * (1.15 - 0.95 * p), r * (0.8 - 0.72 * p).max(0.04));
        let point = |r: f64, a: f64| (at.0 + r * a.cos(), at.1 + 0.8 * r * a.sin());
        c.set_global_alpha(alpha * (PI * p).sin() * clamp(f * 4.));
        for (w, col) in [(0.05, d.ink), (0.03, if i % 3 == 0 { d.hot } else { d.body })] {
            stroke(c, point(far, a), point(near, a + 0.35), w, 0.7, col);
        }
    }
    c.set_global_alpha(alpha * clamp(f * 3.));
    // A glint on the grip grows until the blade leaves.
    let s = 0.09 + 0.12 * f;
    for (grow, col) in [(1., d.body), (0.6, d.hot)] {
        for (dx, dy) in [(1., 0.), (0., 1.)] {
            let l = s * grow;
            stroke(c, (at.0 - dx * l, at.1 - dy * l), (at.0 + dx * l, at.1 + dy * l), 0.3 * l, 0.5, col);
        }
    }
    c.set_global_alpha(alpha);
}

/// What the struck body is made of. It decides what flies off it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Matter {
    Flesh,
    Steel,
    Water,
    Wood,
    Shell,
    Ice,
    Fire,
}
fn matter(m: &J) -> Matter {
    material(scalar(m, "target").abs() as i32, scalar(m, "keeper") as i32)
}
fn material(target: i32, keeper: i32) -> Matter {
    match target {
        6 => match keeper {
            0 => Matter::Flesh,
            1 => Matter::Water,
            3 => Matter::Wood,
            6 => Matter::Ice,
            7 => Matter::Shell,
            8 => Matter::Fire,
            _ => Matter::Steel,
        },
        2 => Matter::Fire,
        5 | 9 => Matter::Shell,
        7 | 8 => Matter::Steel,
        _ => Matter::Flesh,
    }
}
impl Matter {
    /// Dark, middle and light pigment of the pieces.
    fn dye(self) -> Dye {
        match self {
            Matter::Flesh => dye("#2a0510", "#a8152b", "#ff6a4d"),
            Matter::Steel => dye("#34130c", "#ffb322", "#fff7cf"),
            Matter::Water => dye("#0b2c4e", "#46b7d3", "#e9ffff"),
            Matter::Wood => dye("#22130f", "#8a5a34", "#e8c98c"),
            Matter::Shell => dye("#2b1030", "#d9c3d4", "#fffaf2"),
            Matter::Ice => dye("#16315e", "#86c9ee", "#f6ffff"),
            Matter::Fire => dye("#4a0f08", "#ff6a1c", "#ffe08a"),
        }
    }
}

/// What the blow throws off the body: sparks from armor, ink from flesh,
/// drops, splinters, porcelain, ice or embers.
fn spray(c: &Context, seed: f64, age: f64, size: f64, f: Force, what: Matter) {
    let d = what.dye();
    let alpha = c.global_alpha();
    // Local axes are turned by the cut. Recover screen-down for gravity.
    let m = c.get_transform().unwrap_throw();
    let scale = m.a().hypot(m.b()).max(1e-6);
    let down = (m.b() / scale, m.d() / scale);
    // Count, half-angle of the cone, speed, seconds, gravity.
    let (count, cone, speed, time, weight) = match what {
        Matter::Steel => (13., 0.42, 1.25, 0.24, 1.2),
        Matter::Flesh => (11., 0.6, 0.72, 0.34, 4.6),
        Matter::Water => (13., 0.95, 0.74, 0.36, 5.4),
        Matter::Wood => (10., 0.8, 0.85, 0.36, 3.4),
        Matter::Shell => (9., 0.75, 0.8, 0.36, 3.8),
        Matter::Ice => (10., 0.7, 0.95, 0.34, 3.6),
        Matter::Fire => (14., 0.9, 0.62, 0.4, -2.2),
    };
    if what == Matter::Flesh {
        // One wet lash of the brush carries the drops.
        let u = age / 0.17;
        if u < 1. {
            let long = size * (0.35 + 0.65 * ease(u));
            for (w, col) in [(0.13, d.ink), (0.075, d.body)] {
                for (bend, share) in [(-0.2, 1.), (0.12, 0.72)] {
                    let tail = long * 0.75 * u * u;
                    stroke(c, (tail, bend * tail * 0.5), (long * share, bend * long), w * size * (1. - u), 0.72, col);
                }
            }
        }
    }
    for i in 0..(count * (0.45 + 0.75 * f.power)) as i32 {
        let h = |k: f64| hash(seed, i as f64 * 4.1 + k);
        let life = time * (0.6 + 0.4 * h(1.));
        let u = age / life;
        if u >= 1. {
            continue;
        }
        // One in five kicks back off the bone.
        let back = i % 5 == 4;
        let a = (h(2.) - 0.5) * 2. * cone + if back { PI } else { 0. };
        let r = 0.06 + size * speed * (0.35 + 0.75 * h(3.)) * ease(u) * if back { 0.5 } else { 1. };
        let fall = weight * age * age * (0.7 + 0.6 * h(6.));
        let (x, y) = (r * a.cos() + fall * down.0, r * a.sin() + fall * down.1);
        let s = size * (0.026 + 0.03 * h(4.)) * (1. - 0.75 * u * u);
        let turn = TAU * h(5.) + (h(7.) - 0.5) * 18. * age;
        let tone = if i % 3 == 0 { d.hot } else { d.body };
        // A piece is a small polygon in its own frame, printed over its ink.
        let piece = |points: &[Point], turn: f64, color: &str, grow: f64| {
            let (sin, cos) = turn.sin_cos();
            fill(c, color, points.iter().map(|&(px, py)| {
                let (px, py) = (px * s * grow, py * s * grow);
                (x + px * cos - py * sin, y + px * sin + py * cos)
            }));
        };
        match what {
            Matter::Steel => {
                let tail = 0.05 + (r - 0.06) * (0.55 + 0.35 * u);
                let from = (tail * a.cos() + 0.4 * fall * down.0, tail * a.sin() + 0.4 * fall * down.1);
                stroke(c, from, (x, y), 0.8 * s, 0.7, d.ink);
                stroke(c, from, (x, y), 0.5 * s, 0.72, tone);
            }
            Matter::Flesh | Matter::Water => {
                // Drops lean along their path and round off as they fall.
                let long = 1.1 + 1.5 * (1. - u);
                let path = (fall * down.1 * 2. + (y - fall * down.1)).atan2(x);
                c.set_fill_style_str(if what == Matter::Water || i % 4 == 0 { d.body } else { d.ink });
                c.begin_path();
                c.ellipse(x, y, s * long, 0.85 * s, path, 0., TAU).unwrap_throw();
                c.fill();
                if what == Matter::Water {
                    piece(&[(-0.6, -0.4), (0.5, -0.5), (0.1, 0.)], path, d.hot, 1.);
                }
            }
            Matter::Wood => {
                if i % 3 == 0 {
                    // A torn petal or leaf among the splinters.
                    let leaf = [(-1.4, 0.), (-0.3, -0.75), (1.3, -0.1), (0., 0.7)];
                    piece(&leaf, turn, d.ink, 1.3);
                    piece(&leaf, turn, if i % 2 == 0 { "#e4588f" } else { "#7fae4c" }, 1.);
                } else {
                    let chip = [(-2.2, -0.15), (1.6, -0.5), (2.4, 0.1), (-1.5, 0.45)];
                    piece(&chip, turn, d.ink, 1.25);
                    piece(&chip, turn, tone, 0.85);
                }
            }
            Matter::Shell | Matter::Ice => {
                let shard = if what == Matter::Ice {
                    [(-1.9, 0.1), (0.2, -0.75), (2.1, -0.1), (0., 0.6)]
                } else {
                    [(-1.1, -0.8), (0.9, -1.), (1.2, 0.5), (-0.5, 1.)]
                };
                piece(&shard, turn, d.ink, 1.3);
                piece(&shard, turn, d.body, 1.);
                piece(&shard[..3], turn, d.hot, 0.8);
            }
            Matter::Fire => {
                // Embers curl upwards and cool.
                let sway = 0.05 * f64::sin(9. * age + 6. * h(8.));
                let tip = (x + sway * down.1 - 2.4 * s * down.0, y - 2.4 * s * down.1);
                stroke(c, (x, y), tip, 1.5 * s, 0.3, if u > 0.6 { d.ink } else { d.body });
                stroke(c, (x, y), tip, 0.7 * s, 0.3, if u > 0.6 { d.body } else { d.hot });
            }
        }
    }
    c.set_global_alpha(alpha);
}

/// Lightning cut with a brush: a bent stroke that swells between its kinks.
pub(crate) fn bolt(c: &Context, from: Point, to: Point, seed: f64, width: f64, d: Dye) {
    let (dx, dy) = (to.0 - from.0, to.1 - from.1);
    let length = dx.hypot(dy);
    if length < 0.08 {
        return;
    }
    let (nx, ny) = (-dy / length, dx / length);
    let n = (length * 2.5).ceil().clamp(3., 13.) as usize;
    let sway = (length * 0.09).min(0.17);
    let points: Vec<_> = (0..=n)
        .map(|i| {
            let q = i as f64 / n as f64;
            let off = if i == 0 || i == n {
                0.
            } else {
                // Mostly alternate, with the odd run in one direction.
                let side = if i % 2 == 0 { 1. } else { -1. };
                sway * (0.55 * side + 2.4 * (hash(seed, 7. + i as f64) - 0.5))
            };
            let slip = if i == 0 || i == n { 0. } else { 0.5 * (hash(seed, 40. + i as f64) - 0.5) };
            let u = q + slip / n as f64;
            (from.0 + dx * u + nx * off, from.1 + dy * u + ny * off)
        })
        .collect();
    let swell = |i: usize| {
        let q = i as f64 / n as f64;
        (0.22 + 1.25 * hash(seed, 70. + i as f64)) * (0.12 + 1.05 * (PI * (0.03 + 0.94 * q)).sin())
    };
    let twigs: Vec<_> = (1..n)
        .filter(|&i| hash(seed, 90. + i as f64) > 0.6)
        .map(|i| {
            let (a, b) = (points[i], points[i + 1]);
            let turn = 0.75 * if i % 2 == 0 { 1. } else { -1. };
            let (vx, vy) = (b.0 - a.0, b.1 - a.1);
            let r = 0.75 + 0.6 * hash(seed, 110. + i as f64);
            (
                a,
                (
                    a.0 + r * (vx * f64::cos(turn) - vy * f64::sin(turn)),
                    a.1 + r * (vx * f64::sin(turn) + vy * f64::cos(turn)),
                ),
            )
        })
        .collect();
    for (scale, color) in [(1., d.ink), (0.62, d.body), (0.26, d.hot)] {
        for &(a, b) in &twigs {
            stroke(c, a, b, width * scale * 0.42, 0.12, color);
        }
        let rail = |s: f64| points.iter().enumerate().map(move |(i, p)| (i, p, s));
        let place = |(i, p, s): (usize, &Point, f64)| {
            let w = s * 0.5 * width * scale * swell(i);
            // Offset along the miter so the stroke keeps its weight through
            // each kink.
            let unit = |a: Point, b: Point| {
                let (x, y) = (b.0 - a.0, b.1 - a.1);
                let l = x.hypot(y).max(1e-6);
                (-y / l, x / l)
            };
            let a = unit(points[i.saturating_sub(1).min(n - 1)], points[i.max(1)]);
            let b = unit(points[i.min(n - 1)], points[(i + 1).min(n)]);
            let (mx, my) = (a.0 + b.0, a.1 + b.1);
            let k = 2. / (mx * mx + my * my).max(0.8);
            (p.0 + mx * k * w, p.1 + my * k * w)
        };
        fill(
            c,
            color,
            rail(1.).map(place).chain(rail(-1.).map(place).collect::<Vec<_>>().into_iter().rev()),
        );
    }
}

/// What a keeper's wave is made of: the outline color, three pigments from
/// dark to light, the hottest streak and the shape of its tongues.
struct Wave {
    dyes: [&'static str; 5],
    tall: f64,
    lean: f64,
    thin: f64,
}
fn wave(keeper: i32) -> Wave {
    let w = |dyes, tall, lean, thin| Wave { dyes, tall, lean, thin };
    match keeper {
        // The Lord's black blade throws upright crimson sheets.
        2 => w(["#4a0814", "#b3141f", "#ee3d1c", "#ff9a2e", "#fff0b4"], 1.2, 0.6, 1.),
        // The Ronin cuts low violet reeds of dusk.
        4 => w(["#160a35", "#3d1d86", "#7c45e0", "#c08bff", "#f6e9ff"], 0.74, 1.65, 0.66),
        // The Bell Keeper rolls bronze sound along the stones.
        5 => w(["#2c1508", "#7c430f", "#d48a1c", "#ffd05a", "#fff6cf"], 0.24, 0.7, 1.),
        // Foxfire for the Twin Mask.
        7 => w(["#0b1640", "#1d4a9e", "#2f9be0", "#ff7fc0", "#ffe9f6"], 0.86, 1.25, 0.9),
        _ => w(["#3a0f14", "#c22a1a", "#ff6420", "#ffb43c", "#ffe7ab"], 1., 1., 1.),
    }
}

/// One tongue of flame: a bent spine whose width swells and thins, so the
/// edge flickers like a loaded brush. `grow` pads it for the outline.
#[derive(Clone, Copy)]
struct Tongue {
    foot: Point,
    tall: f64,
    wide: f64,
    lean: f64,
    phase: f64,
}
impl Tongue {
    fn trace(&self, c: &Context, tall: f64, wide: f64, grow: f64) {
        const N: usize = 14;
        let h = self.tall * tall;
        let p = self.phase;
        let edge = |i: usize, side: f64| {
            let q = i as f64 / N as f64;
            let sway = 0.11 * h * f64::sin(4.6 * q - p) * q;
            let body = (1. - q).powf(0.85) * (0.72 + 0.3 * f64::sin(8.5 * q - 1.6 * p + 0.8 * side));
            let w = self.wide * wide * body * (0.55 + 5. * q).min(1.) + grow * (1. - q * q);
            (
                self.foot.0 + self.lean * h * q.powf(1.7) + sway + side * w,
                self.foot.1 - (h + grow) * q + if i == 0 { grow } else { 0. },
            )
        };
        let (x, y) = edge(0, -1.);
        c.move_to(x, y);
        for (x, y) in (1..=N).map(|i| edge(i, -1.)).chain((0..N).rev().map(|i| edge(i, 1.))) {
            c.line_to(x, y);
        }
        c.close_path();
    }
}

/// A running wall of fire. The front edge is at `x` and moves left.
/// `spent` runs from 0 to 1 as the wall breaks apart.
pub(crate) fn blaze(c: &Context, x: f64, size: f64, t: f64, spent: f64, keeper: i32) {
    let style = wave(keeper);
    let dyes = style.dyes;
    let left = 1. - spent;
    let alpha = c.global_alpha();
    c.save();
    c.translate(x, 0.).unwrap_throw();
    // Light on the wet stones.
    c.save();
    c.scale(1., 0.2).unwrap_throw();
    c.translate(0.7 * size, 0.1).unwrap_throw();
    let g = c.create_radial_gradient(0., 0., 0., 0., 0., 1.7 * size).unwrap_throw();
    g.add_color_stop(0., &format!("{}cc", dyes[2])).unwrap_throw();
    g.add_color_stop(1., &format!("{}00", dyes[2])).unwrap_throw();
    c.set_fill_style_canvas_gradient(&g);
    c.set_global_alpha(alpha * left * 0.7);
    c.fill_rect(-2. * size, -2. * size, 4. * size, 4. * size);
    c.restore();
    c.set_global_alpha(alpha * left.sqrt());
    // Tall in front and torn off by the wind behind. Every third tongue forks
    // from the side of the one before it.
    const COUNT: usize = 17;
    let tongues: Vec<_> = (0..COUNT)
        .map(|i| {
            let k = i as f64;
            let h = |n: f64| hash(k * 1.3 + 2., n);
            let q = (k + 0.7 * h(1.)) / COUNT as f64;
            let lick = 0.6 * f64::sin(t * 9. + k * 2.4) + 0.4 * f64::sin(t * 17. + k * 4.1);
            let crest = (0.45 + 2.6 * q).min(1.) * (1. - 0.82 * q);
            let tall = size * style.tall * 1.25 * crest * (0.5 + 0.6 * h(2.)) * (1. + 0.22 * lick) * (0.35 + 0.65 * left);
            let fork = i % 3 == 2;
            let drift = 0.5 * spent * size * (h(3.) - 0.3);
            Tongue {
                foot: (
                    size * (0.08 + 1.6 * q) + drift,
                    if fork { -0.34 * tall } else { 0.05 * (h(4.) - 0.3) } - 0.3 * spent * h(5.),
                ),
                tall: if fork { 0.8 * tall } else { tall },
                wide: size * style.thin * (0.115 + 0.07 * h(6.)) * if fork { 0.62 } else { 1. } * left,
                lean: style.lean * (0.42 + 0.25 * h(7.) + 0.08 * lick),
                phase: t * 11. + 6. * h(8.),
            }
        })
        .collect();
    // The fire is hot at the stones and cools towards its tips.
    let top = -1.15 * size * style.tall;
    let ramp = |stops: [&str; 3]| {
        let g = c.create_linear_gradient(0., 0.04, 0., top);
        for (at, col) in [0.04, 0.42, 0.95].into_iter().zip(stops) {
            g.add_color_stop(at, col).unwrap_throw();
        }
        g
    };
    let outer = ramp([dyes[3], dyes[2], dyes[1]]);
    let inner = ramp([dyes[4], dyes[3], dyes[2]]);
    for (tall, wide, grow, paint) in [(1., 1.05, 0.013, None), (1., 1., 0., Some(&outer)), (0.72, 0.56, 0., Some(&inner))] {
        c.begin_path();
        for tongue in &tongues {
            tongue.trace(c, tall, wide, grow * size.min(1.));
        }
        match paint {
            Some(g) => c.set_fill_style_canvas_gradient(g),
            None => c.set_fill_style_str(dyes[0]),
        }
        c.fill();
    }
    // Bright threads in the heart of the larger tongues.
    c.set_fill_style_str(dyes[4]);
    c.begin_path();
    for tongue in tongues.iter().step_by(2) {
        tongue.trace(c, 0.46, 0.2, 0.);
    }
    c.fill();
    if keeper == 5 {
        // Upright rings of struck bronze, the nearest one largest.
        for i in (0..3).rev() {
            let k = i as f64;
            let r = size * (0.8 - 0.17 * k) * (0.94 + 0.06 * f64::sin(t * 21. + k * 2.)) * (0.5 + 0.5 * left);
            let arc: Vec<_> = (0..=30)
                .map(|j| {
                    let a = -PI * (0.04 + 0.92 * j as f64 / 30.) - PI * 0.5;
                    let (s, q) = (a.cos(), a.sin());
                    ((size * (0.36 + 0.5 * k) + 0.5 * r * s, -0.9 * r + r * q), (-s, -q))
                })
                .collect();
            crescent(c, &arc, 0.24 * r, 1., 0., Dye { ink: dyes[0], body: dyes[2], hot: dyes[4] });
        }
    }
    // Torn licks lift off the tips and curl away on the wind.
    for i in 0..12 {
        let k = i as f64;
        let p = (t * 1.9 + hash(1., k)).fract();
        let (sx, sy) = (size * (0.2 + 1.5 * hash(2., k) + 0.6 * p), -size * (0.35 + 0.95 * p * (0.6 + hash(4., k))));
        let s = size * 0.13 * (1. - p);
        let bend = s * (0.5 + hash(6., k));
        stroke(c, (sx, sy), (sx + 1.3 * s, sy - bend), 0.42 * s, 0.35, if i % 3 == 0 { dyes[1] } else { dyes[2] });
        stroke(c, (sx + 0.2 * s, sy), (sx + s, sy - 0.8 * bend), 0.18 * s, 0.35, dyes[3]);
    }
    c.restore();
}

/// A hostile shot with a wet brush tail. `dir` is the heading.
/// The Thorn Matron throws a barbed bud, the Bell Keeper a small bronze bell
/// and the Twin Mask a whorl of foxfire.
pub(crate) fn hex(c: &Context, at: Point, dir: f64, r: f64, spin: f64, keeper: i32) {
    let thorn = keeper == 3;
    let d = if thorn {
        dye("#0d2417", "#3f9a45", "#e9ff9a")
    } else if keeper == 5 {
        dye("#2c1508", "#d48a1c", "#fff6cf")
    } else { dye("#1b0a33", "#e0356f", "#ffe3ee")
    };
    c.save();
    c.translate(at.0, at.1).unwrap_throw();
    c.rotate(dir).unwrap_throw();
    for (k, w, long, col) in [(0., 1.5, 3.6, d.ink), (0., 1.05, 3.1, d.body), (0.35, 0.3, 2.4, d.hot), (-0.6, 0.35, 2.8, d.body)] {
        let sway = 0.3 * r * f64::sin(spin * 9. + 3. * k);
        let w = if thorn { 0.55 * w } else { w };
        stroke(c, (r * 0.4, k * r), (-long * r, k * r * 1.4 + sway), w * r, 0.16, col);
    }
    c.rotate(spin * if thorn { 5. } else { 9. }).unwrap_throw();
    if thorn {
        // Hooked thorns stand out from under an opening bloom.
        for (s, col) in [(1.18, d.ink), (1., d.body)] {
            for i in 0..5 {
                let a = 0.4 + i as f64 * TAU / 5.;
                let (x, y) = (1.55 * s * r * f64::cos(a + 0.3), 1.55 * s * r * f64::sin(a + 0.3));
                stroke(c, (0.4 * r * a.cos(), 0.4 * r * a.sin()), (x, y), 0.42 * s * r, 0.3, col);
            }
        }
        rose(c, (0., 0.), 1.05 * r, 0.);
    } else if keeper == 5 {
        // A small bronze bell, mouth first, rocking on its crown.
        c.rotate(-spin * 9. + 0.35 * f64::sin(spin * 12.)).unwrap_throw();
        let half = [(-1.25, 0.), (-1.2, 0.3), (-0.85, 0.62), (0.45, 0.78), (0.95, 1.12), (1.15, 1.1)];
        for (s, col) in [(1.22, d.ink), (1., d.body)] {
            let low = half.iter().rev().map(|p| (s * r * p.0, -s * r * p.1));
            fill(c, col, half.iter().map(|p| (s * r * p.0, s * r * p.1)).chain(low));
        }
        stroke(c, (-0.8 * r, -0.36 * r), (0.85 * r, -0.66 * r), 0.26 * r, 0.5, d.hot);
        stroke(c, (0.5 * r, 0.85 * r), (0.5 * r, -0.85 * r), 0.16 * r, 0.5, d.ink);
        stroke(c, (1.1 * r, 1.05 * r), (1.1 * r, -1.05 * r), 0.3 * r, 0.5, d.ink);
    } else {
        // Three curls of foxfire chase one another round the middle.
        for (s, col) in [(1.3, d.ink), (1., d.body), (0.5, d.hot)] {
            for i in 0..3 {
                let turn = i as f64 * TAU / 3.;
                let edge = |side: f64| {
                    (0..=10).map(move |j| {
                        let u = if side > 0. { j as f64 / 10. } else { 1. - j as f64 / 10. };
                        let q = r * (0.3 + 1.15 * u);
                        let wide = s * r * 0.5 * (1. - u).powf(0.7) * side;
                        let at = turn + 1.7 * u;
                        (q * at.cos() - wide * at.sin(), q * at.sin() + wide * at.cos())
                    })
                };
                fill(c, col, edge(1.).chain(edge(-1.)));
            }
        }
    }
    c.restore();
}

/// An opening blossom printed in three passes.
pub(crate) fn rose(c: &Context, at: Point, r: f64, phase: f64) {
    c.save();
    c.translate(at.0, at.1).unwrap_throw();
    c.rotate(phase).unwrap_throw();
    for (ring, scale, base) in [(0., 1., "#a81d58"), (0.63, 0.62, "#ea4d8b")] {
        for (grow, color) in [(1.12, "#2a0819"), (1., base)] {
            for i in 0..5 {
                let a = ring + i as f64 * TAU / 5.;
                let (r, w) = (r * scale * grow, 0.42 * r * scale * grow);
                let p = |along: f64, side: f64| {
                    (along * a.cos() - side * a.sin(), along * a.sin() + side * a.cos())
                };
                let (tl, tr, notch) = (p(r, -0.6 * w), p(r * 0.94, 0.7 * w), p(0.84 * r, 0.));
                let (l, m) = (p(0.5 * r, -1.25 * w), p(0.45 * r, 1.25 * w));
                c.begin_path();
                c.move_to(0., 0.);
                c.quadratic_curve_to(l.0, l.1, tl.0, tl.1);
                c.line_to(notch.0, notch.1);
                c.line_to(tr.0, tr.1);
                c.quadratic_curve_to(m.0, m.1, 0., 0.);
                c.set_fill_style_str(color);
                c.fill();
                if grow == 1. {
                    stroke(c, p(0.16 * r, 0.), p(0.74 * r, -0.12 * w), 0.16 * w, 0.4, "#ffc3da");
                }
            }
        }
    }
    for i in 0..5 {
        let a = 0.3 + i as f64 * TAU / 5.;
        stroke(c, (0., 0.), (0.3 * r * a.cos(), 0.3 * r * a.sin()), 0.05 * r, 0.8, "#ffe48a");
    }
    c.restore();
}

/// A dart of ink with loose petals: a spell going back to its caster.
/// It is no sword cut, so it never takes the shape of a crescent.
pub(crate) fn returned(c: &Context, from: Point, to: Point, f: f64, size: f64, d: Dye) {
    let f = clamp(f);
    let (dx, dy) = (to.0 - from.0, to.1 - from.1);
    let length = dx.hypot(dy);
    if length < 0.05 {
        return;
    }
    let long = (length * f).min(1.3);
    c.save();
    c.translate(from.0 + dx * f, from.1 + dy * f).unwrap_throw();
    c.rotate(dy.atan2(dx)).unwrap_throw();
    for (w, col, trim, y) in [(0.17, d.ink, 1., 0.), (0.11, d.body, 0.93, 0.), (0.05, d.hot, 0.6, 0.), (0.035, d.body, 1.15, 0.1), (0.03, d.ink, 0.9, -0.09)] {
        stroke(c, (-long * trim, 1.6 * y * size), (0.1 * size * trim, 0.4 * y * size), w * size, 0.86, col);
    }
    for i in 0..5 {
        let k = i as f64;
        let x = -long * (0.18 + 0.17 * k);
        let y = 0.3 * size * f64::sin(k * 2.3 + f * 7.);
        for (s, col) in [(1.35, d.ink), (1., if i % 2 == 0 { d.body } else { d.hot })] {
            let q = 0.075 * size * s;
            stroke(c, (x - q, y + 0.5 * q), (x + q, y - 0.5 * q), 0.5 * q, 0.5, col);
        }
    }
    c.restore();
}

/// Briars that split the paving from `from` toward `to`, grown by `f`.
pub(crate) fn briar(c: &Context, from: f64, to: f64, f: f64) {
    c.save();
    for i in 0..13 {
        let k = i as f64;
        let q = (k + 0.4) / 13.;
        let rise = ease(clamp((f - q + 0.1) * 6.));
        if rise <= 0. {
            continue;
        }
        let x = mix(from, to, q);
        let y = 0.09 * (hash(11., k) - 0.4);
        // A dark split in the stone, then one hooked thorn.
        let half = 0.12 + 0.08 * hash(12., k);
        stroke(c, (x - half, y + 0.02 * (hash(13., k) - 0.5)), (x + half, y), 0.05, 0.5, "#120b16");
        let h = rise * (0.2 + 0.42 * hash(14., k));
        let w = 0.055 + 0.03 * hash(15., k);
        let hook = -(0.12 + 0.2 * hash(16., k)) * rise;
        for (s, grow, color) in [(1.35, 0.03, "#1b0a18"), (1., 0., "#7a1f43"), (0.36, -0.06, "#e58aa4")] {
            let (w, h) = (w * s, h + grow);
            if h <= 0. {
                continue;
            }
            c.begin_path();
            c.move_to(x - w, y);
            c.quadratic_curve_to(x - w * 0.5, y - 0.75 * h, x + hook, y - h);
            c.quadratic_curve_to(x + w * 1.5, y - 0.6 * h, x + w * 1.2, y);
            c.close_path();
            c.set_fill_style_str(color);
            c.fill();
        }
    }
    c.restore();
}

/// An arc laid down with one loaded brush. It swells where the brush lands,
/// frays towards the end and is never a perfect circle.
pub(crate) fn brushed(c: &Context, at: Point, r: f64, width: f64, start: f64, arc: f64) {
    if r <= 0. || width <= 0. || arc == 0. {
        return;
    }
    let steps = 12 + (arc.abs() * 9.) as i32;
    let edge = |i: i32, side: f64| {
        let q = i as f64 / steps as f64;
        let a = start + arc * q;
        let bristle = 1. + (0.2 + 0.45 * q) * f64::sin(q * 47. + side * 5.) * f64::cos(q * 19. + r * 9.);
        // The ends taper. A full turn overlaps its own tail.
        let press = (q * 7.).min(1.).sqrt() * (1.12 - 0.72 * q) * bristle;
        let rr = r + (0.012 * r).min(0.6 * width) * f64::sin(2. * a + 0.7) + side * width * press.max(0.08);
        (at.0 + rr * a.cos(), at.1 + rr * a.sin())
    };
    c.begin_path();
    let (x, y) = edge(0, 0.56);
    c.move_to(x, y);
    for (x, y) in (1..=steps).map(|i| edge(i, 0.56)).chain((0..=steps).rev().map(|i| edge(i, -0.56))) {
        c.line_to(x, y);
    }
    c.close_path();
    c.fill();
}

/// A brush circle drawn by hand. `drawn` opens it, `fade` dries it.
pub(crate) fn seal(c: &Context, at: Point, r: f64, drawn: f64, fade: f64, d: Dye) {
    if drawn <= 0. || fade <= 0. {
        return;
    }
    c.save();
    let alpha = c.global_alpha() * fade;
    c.translate(at.0, at.1).unwrap_throw();
    c.rotate(-2.1).unwrap_throw();
    for (w, off, span, col) in [(0.15, 0., 5.75, d.ink), (0.085, -0.008, 5.55, d.body), (0.014, 0.05, 4.4, d.hot)] {
        let ring = |i: usize, side: f64| {
            let q = i as f64 / 56.;
            let a = span * drawn * q;
            // Heavy where the brush lands, dry where it lifts.
            let bristle = 1. + 0.22 * f64::sin(q * 61.) * q;
            let press = (q * 9.).min(1.) * (1. - 0.78 * q) * bristle;
            let rr = r * (1. + off + 0.03 * f64::sin(a * 2. + 0.6) + side * w * press);
            (rr * a.cos(), rr * a.sin())
        };
        c.set_global_alpha(alpha * if w > 0.1 { 0.86 } else { 1. });
        fill(
            c,
            col,
            (0..=56).map(|i| ring(i, 0.5)).chain((0..=56).rev().map(|i| ring(i, -0.5))),
        );
    }
    c.restore();
}

/// What the wind carries across `span` units once a keeper is gone: snow in
/// the cold arenas, sparks under the eclipse, maple leaves elsewhere.
pub(crate) fn leaves(c: &Context, t: f64, count: usize, span: f64, height: f64, size: f64, keeper: i32) {
    for i in 0..count {
        let h = |k: f64| hash(i as f64 * 1.7 + 3., k);
        let speed = 0.09 + 0.1 * h(1.);
        let u = (h(2.) + t * speed).fract();
        let x = span * (1.12 - 1.24 * u);
        let y = -height * (h(3.) - 0.45 * u) + 0.05 * height * (t * (1.1 + h(4.)) + 6. * h(5.)).sin();
        let turn = t * (0.8 + 1.4 * h(6.)) + 6. * h(7.);
        let s = size * (0.6 + 0.8 * h(8.));
        c.save();
        c.translate(x, y).unwrap_throw();
        c.rotate(0.6 * turn.sin() - 0.4).unwrap_throw();
        if matches!(keeper, 2 | 5 | 6 | 8) {
            let (long, wide, col) = if keeper == 8 {
                (1.1 * s, 0.24 * s, if i % 3 == 0 { "#ffe08a" } else { "#ff8a2b" })
            } else {
                (0.42 * s, 0.4 * s, if i % 3 == 0 { "#ffffff" } else { "#cfe9f7" })
            };
            stroke(c, (-long, 0.), (long, 0.), wide, 0.5, col);
            c.restore();
            continue;
        }
        c.scale(s, s * (0.35 + 0.65 * turn.cos().abs())).unwrap_throw();
        for (k, col) in [(1.18, "#3a0d18"), (1., if i % 3 == 0 { "#f0802d" } else { "#d92f2c" })] {
            fill(
                c,
                col,
                // Five pointed lobes over a short stem.
                [
                    (0., -1.), (0.2, -0.45), (0.78, -0.62), (0.5, -0.12), (0.95, 0.12), (0.3, 0.3),
                    (0.07, 0.34), (0.1, 0.95), (-0.02, 0.95), (-0.06, 0.34), (-0.3, 0.3), (-0.95, 0.12),
                    (-0.5, -0.12), (-0.78, -0.62), (-0.2, -0.45),
                ]
                .map(|(x, y)| (k * x, k * y)),
            );
        }
        c.restore();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keepers_do_not_all_burst_alike() {
        let kinds: Vec<_> = (0..9).map(|k| material(6, k)).collect();
        // The Lord, the Ronin and the Bell wear plate. The others are unique.
        for (i, a) in kinds.iter().enumerate() {
            for (j, b) in kinds.iter().enumerate().skip(i + 1) {
                let plate = [2, 4, 5].contains(&i) && [2, 4, 5].contains(&j);
                assert_eq!(a == b, plate, "keepers {i} and {j}");
            }
        }
    }
}
