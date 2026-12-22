//! One brush for every blow: weapon crescents, flying cuts and contact marks.
//! Each stroke has three flat passes, dark sumi ink, a pigment and a paper-white
//! core, so the effects sit in the same print as the painted backgrounds.
use crate::{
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
pub(crate) const STROKE_LIFE: f64 = 0.115;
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

/// The surface swept by a whole blade. `sweep` runs from the tail to the
/// live edge as (tip, grip, pressure). `fade` is one while the blade moves.
pub(crate) fn crescent(c: &Context, sweep: &[(Point, Point, f64)], reach: f64, fade: f64, d: Dye) {
    let n = sweep.len();
    if n < 3 || fade <= 0. {
        return;
    }
    // What is left of a drying stroke thins with its length.
    let run: f64 = sweep.windows(2).map(|p| (p[1].0.0 - p[0].0.0).hypot(p[1].0.1 - p[0].0.1)).sum();
    let short = clamp(run / 0.95);
    let edge = |i: usize, s: f64| {
        let (tip, grip, _) = sweep[i];
        (mix(tip.0, grip.0, s), mix(tip.1, grip.1, s))
    };
    let width = |i: usize| {
        let u = i as f64 / (n - 1) as f64;
        let tip = 1. - (0.42 + 0.5 * (1. - fade)) * u.powi(7);
        reach * short * u.powf(0.82) * tip * sweep[i].2 * (0.35 + 0.65 * fade)
    };
    let band = |from: usize, outer: f64, inner: f64, lip: f64, color: &str| {
        let near = (from..n).map(|i| {
            let u = (i - from) as f64 / (n - 1 - from).max(1) as f64;
            edge(i, outer * width(i) - lip * u.min(1.))
        });
        let far = (from..n).rev().map(|i| edge(i, inner * width(i)));
        fill(c, color, near.chain(far));
    };
    c.save();
    c.set_line_join("round");
    let alpha = c.global_alpha();
    c.set_global_alpha(alpha * fade.sqrt() * 0.86);
    band(0, 0., 1., 0.045, d.ink);
    c.set_global_alpha(alpha * fade.sqrt());
    band(n / 12, 0.03, 0.74, 0., d.body);
    band(n / 4, 0.05, 0.4, 0., d.hot);
    // Dry bristles: the ink breaks into separate hairs toward the tail.
    for (from, s, w) in [(0.05, 0.83, 0.05), (0.22, 0.6, 0.035), (0.4, 0.93, 0.04)] {
        let from = (from * n as f64) as usize;
        band(from, s, s + w, 0., if s < 0.7 { d.ink } else { d.hot });
    }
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
    // The wake ties the crescent to the sword that threw it.
    let tail = (travel - 1.9).max(0.);
    let alpha = c.global_alpha();
    for (off, w, col) in [
        (0., 0.085, d.ink),
        (0., 0.05, d.body),
        (0., 0.018, d.hot),
        (-0.34, 0.02, d.body),
        (0.3, 0.026, d.ink),
    ] {
        c.set_global_alpha(alpha * if off == 0. { 0.9 } else { 0.7 });
        let lag = tail + 0.5 * f64::abs(off);
        stroke(c, (lag, off * r), (travel, off * r * 1.1), w * r * 2., 0.82, col);
    }
    c.set_global_alpha(alpha);
    c.translate(travel, 0.).unwrap_throw();
    for (outer, inner, col) in [(1.1, 0.42, d.ink), (1., 0.56, d.body), (0.95, 0.76, d.hot)] {
        c.begin_path();
        c.move_to(-0.62 * r, -0.98 * r * outer);
        c.quadratic_curve_to(0.92 * r * outer, 0., -0.62 * r, 0.98 * r * outer);
        c.quadratic_curve_to(0.92 * r * inner - 0.28 * r, 0., -0.62 * r, -0.98 * r * outer);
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
    let size = 0.5 + 0.5 * f.power;
    c.save();
    c.translate(at.0, at.1).unwrap_throw();
    c.rotate(axis).unwrap_throw();
    let alpha = c.global_alpha() * if reduced { 0.55 } else { 1. };
    c.set_global_alpha(alpha);
    if !reduced {
        spray(c, seed, age, size, f, d);
    }
    // The cut itself opens in one drawing and closes from the tail.
    // A wound on the hero stays small enough to leave the body readable.
    let size = if scalar(m, "kind") as i32 == fx::HIT { 0.68 * size } else { size };
    let cut = clamp(age / (0.1 + 0.08 * f.power));
    if cut < 1. {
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
    if age < flare && !reduced {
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
    if (f.critical || f.finisher) && age < 0.24 {
        enso(c, seed, age / 0.24, size, d);
    }
    c.restore();
}

/// A broken brush ring that opens from a decisive blow.
fn enso(c: &Context, seed: f64, u: f64, size: f64, d: Dye) {
    let r = size * (0.24 + 0.4 * ease(u));
    let turn = TAU * hash(seed, 5.);
    c.save();
    let alpha = c.global_alpha();
    for (width, col, from, span) in [
        (0.2, d.ink, 0., 4.7),
        (0.1, d.body, 0.16, 3.9),
        (0.03, d.hot, 0.5, 2.3),
    ] {
        let steps = 30;
        let ring = |i: usize, side: f64| {
            let q = i as f64 / steps as f64;
            let w = width * size * (1. - u).powf(1.4) * (PI * q.powf(0.6)).sin();
            let a = turn + from + span * q;
            ((r + side * w) * a.cos(), (r + side * w) * a.sin())
        };
        c.set_global_alpha(alpha * (1. - u * u));
        fill(
            c,
            col,
            (0..=steps)
                .map(|i| ring(i, 0.5))
                .chain((0..=steps).rev().map(|i| ring(i, -0.5))),
        );
    }
    c.restore();
}

/// Sparks along the cut, then ink drops that fall under gravity.
fn spray(c: &Context, seed: f64, age: f64, size: f64, f: Force, d: Dye) {
    let alpha = c.global_alpha();
    // Local axes are turned by the cut. Recover screen-down for gravity.
    let m = c.get_transform().unwrap_throw();
    let scale = m.a().hypot(m.b()).max(1e-6);
    let down = (m.b() / scale, m.d() / scale);
    let sparks = 7 + (13. * f.power) as i32;
    for i in 0..sparks {
        let h = |k: f64| hash(seed, i as f64 * 4.1 + k);
        let life = 0.13 + 0.17 * h(1.);
        let u = age / life;
        if u >= 1. {
            continue;
        }
        // Four in five follow the blade. The rest kick back off the bone.
        let back = i % 5 == 4;
        let a = (h(2.) - 0.5) * if back { 1.7 } else { 1.15 } + if back { PI } else { 0. };
        let speed = size * (0.55 + 1.05 * h(3.)) * if back { 0.55 } else { 1. };
        let head = 0.09 + speed * ease(u);
        let tail = 0.05 + speed * ease((u - 0.24).max(0.)) + 0.02;
        let fall = 0.32 * age * age * 10.;
        let p = |r: f64, g: f64| (r * a.cos() + g * down.0, r * a.sin() + g * down.1);
        let w = (0.02 + 0.018 * h(4.)) * size * (1. - u * u);
        stroke(c, p(tail, fall * 0.4), p(head, fall), w * 2.1, 0.7, d.ink);
        stroke(c, p(tail, fall * 0.4), p(head, fall), w * 1.3, 0.72, if i % 3 == 0 { d.hot } else { d.body });
    }
    let drops = 3 + (9. * f.power) as i32;
    for i in 0..drops {
        let h = |k: f64| hash(seed + 31., i as f64 * 3.3 + k);
        let life = 0.24 + 0.18 * h(1.);
        let u = age / life;
        if u >= 1. {
            continue;
        }
        let a = (h(2.) - 0.5) * 1.9;
        let r = size * (0.12 + (0.5 + 0.6 * h(3.)) * ease(u));
        let fall = 3.4 * age * age;
        let (x, y) = (r * a.cos() + fall * down.0, r * a.sin() + fall * down.1);
        let s = size * (0.02 + 0.032 * h(4.)) * (1. - u);
        c.set_global_alpha(alpha * 0.92);
        c.set_fill_style_str(if i % 3 == 0 { d.body } else { d.ink });
        c.begin_path();
        c.ellipse(x, y, s * (1.3 + h(5.)), s, a + u, 0., TAU).unwrap_throw();
        c.fill();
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

/// A running wall of fire. The front edge is at `x` and moves left.
pub(crate) fn blaze(c: &Context, x: f64, size: f64, t: f64) {
    // Each tongue is one stroke that rises, then streams back with the wind.
    // Foot, height, lean, weight.
    const TONGUES: [(f64, f64, f64, f64); 7] = [
        (1.42, 0.3, 0.42, 0.1),
        (1.16, 0.48, 0.5, 0.13),
        (0.9, 0.42, 0.62, 0.13),
        (0.72, 0.78, 0.55, 0.17),
        (0.44, 0.62, 0.66, 0.17),
        (0.3, 1.12, 0.42, 0.21),
        (0.12, 0.7, 0.5, 0.17),
    ];
    let layers = [(1.45, 0.055, EMBER.ink, 7), (1., 0., "#d8321c", 7), (0.66, -0.07, EMBER.body, 7), (0.3, -0.2, "#ffd27a", 4)];
    c.save();
    c.translate(x, 0.).unwrap_throw();
    for (weight, grow, color, count) in layers {
        for (i, &(foot, tall, lean, half)) in TONGUES.iter().enumerate().skip(7 - count) {
            let lick = f64::sin(t * 12. + i as f64 * 2.1);
            let h = size * tall * (1. + 0.09 * lick) + grow;
            let w = size * half * weight;
            let (l, r) = (size * foot - w, size * foot + w);
            let tip = size * (foot + lean + 0.05 * lick) + grow;
            c.begin_path();
            c.move_to(l, 0.03);
            c.bezier_curve_to(l - 0.9 * w, -0.62 * h, l + 0.2 * w, -0.95 * h, tip, -h);
            c.bezier_curve_to(r + 0.5 * w, -0.74 * h, r + 0.1 * w, -0.4 * h, r + 0.9 * w, 0.03);
            c.close_path();
            c.set_fill_style_str(color);
            c.fill();
        }
    }
    c.restore();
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

/// Maple leaves carried by the wind across `span` units.
pub(crate) fn leaves(c: &Context, t: f64, count: usize, span: f64, height: f64, size: f64) {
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
