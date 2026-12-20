//! Elemental seal fracture and the keeper’s final release.
#![allow(clippy::approx_constant, deprecated)]
use crate::canvas::*;

// The opening seam follows the elemental fracture on the model. The two
// halves flare, then fragments peel off once the body reaches the ground.
#[wasm_bindgen(js_name=breakSeal)]
pub fn break_seal(c: &Context, v: J, m: J, age: f64, reduced: bool) {
    let p = get(&m, "pose");
    let boss = scalar(&m, "target") == (-6.0);
    if (age > 0.91) || reduced {
        return;
    }
    let hue: J = concat(
        js("#"),
        js(format!(
            "{:06x}",
            crate::stage_light::impact_hue(m.clone(), J::UNDEFINED) as u32
        )),
    );
    let cause: f64 = {
        let lhs = get(&m, "cause");
        if lhs.is_undefined() || lhs.is_null() {
            scalar(&m, "kind")
        } else {
            num(&lhs)
        }
    };
    let vertical: bool = ((cause == (crate::fx::SHATTER as f64))
        || (cause == (crate::fx::STAR as f64)))
        || (cause == (crate::fx::BOLT as f64));
    let line: f64 = if vertical {
        -1.32
    } else if cause == (crate::fx::DASH as f64) {
        -0.13
    } else {
        if truth(scalar(&m, "id") % 2.0) {
            0.56
        } else {
            -0.56
        }
    };
    let x: f64 =
        scalar(&p, "x") + ((if boss { 0.055 } else { 0.19 }) * crate::combat_fx::ease(age * 3.7));
    let y = scalar(&p, "y") - (scalar(&p, "size") * 0.54);
    c.save();
    c.set_global_composite_operation("lighter").unwrap_throw();
    if boss && (age < 0.33) {
        let wind: f64 = crate::combat_fx::ease(age * 9.0);
        let release: f64 = crate::combat_fx::clamp((0.33 - age) * 5.0);
        c.save();
        c.translate(x, y).unwrap_throw();
        c.rotate(line).unwrap_throw();
        c.set_global_alpha(release);
        // Taper the flash to a needle at both ends of the cut.
        let length: f64 = (wind * 2.91) + 0.22;
        let cut = |width: f64, reach: f64, color: J| {
            c.set_fill_style(&color);
            c.begin_path();
            c.move_to(-reach, 0.0);
            c.quadratic_curve_to(0.0, -width, reach, 0.0);
            c.quadratic_curve_to(0.0, width, -reach, 0.0);
            c.fill();
        };
        cut(0.41 * release, length, concat(hue.clone(), js("39")));
        cut(0.142 * release, length, concat(hue.clone(), js("d1")));
        cut(0.048 * release, length * 0.91, js("#fffded"));
        method(
            &v,
            "star",
            &[
                js(0.0),
                js(0.0),
                js(0.43 * release),
                js("#fff2ac"),
                js(wind * 0.28),
            ],
        );
        for j in 0..7 {
            let j = f64::from(j);
            let r: f64 = (0.25 + (0.081 * j)) * length;
            let dir: f64 = if truth(j % 2.0) { -1.0 } else { 1.0 };
            let angle: f64 = 0.12 * sin(j * 5.0);
            method(
                &v,
                "ellipse",
                &[
                    js(dir * r),
                    js(angle),
                    js(0.29 * release),
                    js(0.009),
                    hue.clone(),
                    js(angle * 0.31),
                ],
            );
        }
        c.restore();
    }
    if boss && (age > 0.37) {
        // A second impulse as the keeper lands. Trace the seal across the deck
        // and release shafts from the fragmenting core before the soul returns.
        let f: f64 = crate::combat_fx::clamp((age - 0.37) / 0.54);
        let strength = sin(PI * f);
        c.save();
        c.translate(x, 0.0).unwrap_throw();
        c.set_global_alpha(0.61 * strength);
        c.save();
        c.scale(1.0, 0.17).unwrap_throw();
        let r: f64 = 0.18 + (1.59 * crate::combat_fx::ease(f));
        method(&v, "glow", &[js(0.0), js(0.0), js(r), hue.clone()]);
        for i in 0..8 {
            let i = f64::from(i);
            let theta: f64 = ((i * TAU) / 8.0) + (f * 0.72);
            method(
                &v,
                "ring",
                &[
                    js(0.0),
                    js(0.0),
                    js(r),
                    hue.clone(),
                    js(0.036),
                    js(theta),
                    js(0.68),
                ],
            );
            method(
                &v,
                "ring",
                &[
                    js(0.0),
                    js(0.0),
                    js(r * 0.97),
                    js("#fff5bd"),
                    js(0.018),
                    js(theta),
                    js(0.5),
                ],
            );
            method(
                &v,
                "star",
                &[
                    js(r * cos(theta)),
                    js(r * sin(theta)),
                    js(0.105),
                    js("#fff3bb"),
                ],
            );
        }
        c.restore();
        c.translate(0.0, (-scalar(&p, "size")) * (0.354 + (0.22 * f)))
            .unwrap_throw();
        c.set_global_alpha(0.69 * strength);
        method(
            &v,
            "glow",
            &[js(0.0), js(0.0), js(1.08 * strength), hue.clone()],
        );
        for j in 0..13 {
            let j = f64::from(j);
            let a: f64 = (j * 2.41) - (0.24 * f);
            let r: f64 =
                (0.43 + (0.91 * pow(sin(j * 83.0), 2.0))) * crate::combat_fx::ease(f * 1.64);
            let dx = cos(a) * r;
            let dy: f64 = -(sin(a) * r).abs();
            c.set_fill_style(
                &(if truth(j % 3.0) {
                    concat(hue.clone(), js("78"))
                } else {
                    js("#ffeed899")
                }),
            );
            c.begin_path();
            c.move_to(0.33 * dx, 0.33 * dy);
            c.line_to(dx, dy);
            c.line_to((0.53 * dx) + (0.086 * dy), (0.53 * dy) - (0.086 * dx));
            c.fill();
        }
        c.restore();
    }
    let flight: f64 = crate::combat_fx::clamp(
        (age - (if boss { 0.33 } else { 0.19 })) / (if boss { 0.58 } else { 0.43 }),
    );
    if (flight > 0.0) && (flight < 1.0) {
        let count: f64 = if boss {
            38.0
        } else if scalar(&m, "order") > 1.0 {
            5.0
        } else {
            9.0
        };
        let force: f64 = (if boss { 1.58 } else { 0.79 }) * crate::combat_fx::ease(flight);
        let release = sin(PI * flight);
        for j in steps_from(0.0, count, 1.0, false) {
            let theta: f64 = (j * 2.399) + (scalar(&m, "id") * 0.741);
            let radius: f64 = force * (0.54 + (0.4 * cos(j * 3.3)));
            let px: f64 = (x + (radius * cos(theta))) + (if boss { 0.0 } else { 0.16 * flight });
            let py: f64 = (((if boss { -0.47 } else { y }) + ((radius * 0.63) * sin(theta)))
                - (flight * (if boss { 1.27 } else { 0.51 })))
                + ((0.35 * flight) * flight);
            let size: f64 = (0.011 + (0.009 * cos(j * 5.0))) * f64::max(0.2, release);
            c.set_global_alpha(release);
            if !truth(j % 4.0) {
                method(&v, "glow", &[js(px), js(py), js(size * 5.0), hue.clone()]);
            }
            method(
                &v,
                "ellipse",
                &[
                    js(px),
                    js(py),
                    js(size * 1.73),
                    js(size * 0.52),
                    (if truth(j % 4.0) {
                        hue.clone()
                    } else {
                        js("#fff8ca")
                    }),
                    js(theta + (age * 3.7)),
                ],
            );
        }
    }
    c.restore();
}
