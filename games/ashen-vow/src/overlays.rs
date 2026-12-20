//! Layered spell plates, signatures and enemy projectiles.
#![allow(clippy::approx_constant, deprecated)]
use crate::canvas::*;

pub(crate) fn crimson() -> J {
    thread_local! { static VALUE: J = js("#fa183e"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn frost() -> J {
    thread_local! { static VALUE: J = js("#44dcff"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn ember() -> J {
    thread_local! { static VALUE: J = js("#ff7828"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn gold() -> J {
    thread_local! { static VALUE: J = js("#ffbe47"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn purple() -> J {
    thread_local! { static VALUE: J = js("#a088ff"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn bloom() -> J {
    thread_local! { static VALUE: J = js("#f63d97"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn pearl() -> J {
    thread_local! { static VALUE: J = js("#fffade"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn shade() -> J {
    thread_local! { static VALUE: J = js("#210d28"); }
    VALUE.with(Clone::clone)
}

fn frac(x: f64) -> f64 {
    x - x.floor()
}

#[wasm_bindgen(js_name=moonRadius)]
pub fn moon_radius(age: f64, clock: f64) -> f64 {
    crate::combat_fx::ease(age * 4.0) * (0.46 + (0.023 * sin(4.0 * clock)))
}

// Run::trajectory and Run::lineup express the airborne portion of each
// attack in ticks. Projectiles approach the contact point until tell = 0.
#[wasm_bindgen(js_name=spellFlight)]
pub fn spell_flight(kind: f64, left: f64) -> f64 {
    use crate::attack::*;
    let span = match kind as i32 {
        SNIPE | BRACE => 13.0,
        RITUAL => 17.0,
        BLINK => 9.0,
        CROSSFIRE => 24.0,
        MIRROR => 20.0,
        ROOTS => 27.0,
        TOLL | HEX => 23.0,
        _ => 21.0,
    };
    crate::combat_fx::clamp(1.0 - left / span)
}

#[derive(Default)]
struct Overlays {
    c: J,
    v: J,
    reduced: bool,
    line: J,
    glow: J,
    star: J,
    ellipse: J,
    ring: J,
    brush: J,
    crescent: J,
    shard: J,
    facet: J,
    glint: J,
    ice: J,
    g: J,
    glass: J,
    surface: J,
    moon: J,
    lunar: J,
    halo: J,
    disc: J,
    umbra: J,
    blade: J,
    arrow: J,
    petal: J,
    seal: J,
    breaker: J,
    foam: J,
    curl: J,
    ivory: J,
    carmine: J,
    corona: J,
    knell: J,
    flame: J,
    stardust: J,
    light: J,
    silk: J,
    smoke: J,
}

impl Overlays {
    fn fill(&self, p: J, col: J) {
        ctx(&self.c).set_fill_style(&col);
        ctx(&self.c).fill_with_path_2d(as_path(&p));
    }
    fn crystal(&self, x: f64, y: f64, len: f64, angle: f64, wide: J) {
        let wide = if wide.is_undefined() {
            0.29
        } else {
            num(&wide)
        };
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).rotate(angle).unwrap_throw();
        ctx(&self.c).scale(len * wide, len).unwrap_throw();
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                self.ice.unchecked_ref(),
                (-72.0) / 112.0,
                (-5.0) / 246.0,
                144.0 / 112.0,
                256.0 / 246.0,
            )
            .unwrap_throw();
        ctx(&self.c).restore();
    }
    fn stroke(&self, p: J, color: J, width: f64) {
        invoke(
            &self.line,
            &[p.clone(), concat(shade(), js("98")), js(width * 1.12)],
        );
        invoke(&self.line, &[p.clone(), color.clone(), js(width)]);
        invoke(&self.line, &[p.clone(), pearl(), js(width * 0.28)]);
    }
    fn rune(&self, x: f64, y: f64, r: f64, color: J, angle: f64, flat: J) {
        let flat = if flat.is_undefined() {
            0.24
        } else {
            num(&flat)
        };
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).scale(r, r * flat).unwrap_throw();
        ctx(&self.c).rotate(angle).unwrap_throw();
        invoke(
            &self.ring,
            &[
                js(0.0),
                js(0.0),
                js(0.83),
                concat(shade(), js("a2")),
                js(0.095),
            ],
        );
        invoke(
            &self.ring,
            &[js(0.0), js(0.0), js(0.83), color.clone(), js(0.056)],
        );
        invoke(&self.line, &[self.seal.clone(), color.clone(), js(0.038)]);
        invoke(&self.ring, &[js(0.0), js(0.0), js(0.8), pearl(), js(0.015)]);
        ctx(&self.c).restore();
    }
    fn ray(&self, x: f64, y: f64, dx: f64, dy: f64, w: f64, color: J) {
        let p = js(Path2d::new().unwrap_throw());
        as_path(&p).move_to(x, y);
        as_path(&p).line_to(x + dx, y + dy);
        invoke(
            &self.line,
            &[p.clone(), concat(color.clone(), js("36")), js(w * 2.35)],
        );
        self.stroke(p.clone(), color.clone(), w);
    }
    fn split(&self, x: f64, y: f64, r: f64, angle: f64, color: J) {
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).rotate(angle).unwrap_throw();
        ctx(&self.c).scale(r, r).unwrap_throw();
        invoke(
            &self.line,
            &[self.blade.clone(), concat(shade(), js("ae")), js(0.065)],
        );
        self.fill(self.blade.clone(), color.clone());
        invoke(&self.line, &[self.blade.clone(), pearl(), js(0.014)]);
        ctx(&self.c).restore();
    }
    fn cast(&self, f: J, a: J) {
        let age = scalar(&f, "t") - scalar(&a, "start");
        let k = scalar(&a, "kind");
        let u: f64 = age
            / (if k == (crate::fx::BLOOM as f64) {
                0.72
            } else if k == (crate::fx::BOLT as f64) {
                0.31
            } else {
                0.49
            });
        if (((u < 0.0) || (u >= 1.0)) || (k < (crate::fx::DASH as f64)))
            || (k > (crate::fx::BLOOM as f64))
        {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(
            ctx(&self.c).global_alpha() * crate::combat_fx::clamp((1.0 - u) * 1.67),
        );
        if k == (crate::fx::DASH as f64) {
            let p: J = dash_pose(a.clone(), age, self.reduced);
            let tip: J = {
                let lhs = get(&get(&f, "sockets"), "tip");
                if lhs.is_undefined() || lhs.is_null() {
                    {
                        let record = object();
                        put(&record, "x", js(scalar(&p, "x") + 0.34));
                        put(&record, "y", js(scalar(&p, "y") - 0.42));
                        record
                    }
                } else {
                    lhs
                }
            };
            if age < 0.06 {
                invoke(
                    &self.glow,
                    &[
                        get(&tip, "x"),
                        get(&tip, "y"),
                        js(0.25 * crate::combat_fx::ease(age * 26.0)),
                        gold(),
                    ],
                );
                invoke(
                    &self.brush,
                    &[
                        get(&tip, "x"),
                        get(&tip, "y"),
                        js(-0.4),
                        js(0.19),
                        js(0.042),
                        gold(),
                    ],
                );
            } else if age < 0.27 {
                let past: J = dash_pose(a.clone(), f64::max(0.056, age - 0.072), self.reduced);
                let dx = scalar(&p, "x") - scalar(&past, "x");
                let dy = scalar(&p, "y") - scalar(&past, "y");
                let len: f64 = hypot(dx, dy);
                let angle: f64 = atan2(dy, dx);
                if !crate::flag(&f, "sockets") {
                    invoke(
                        &self.brush,
                        &[
                            js(scalar(&tip, "x") - (dx * 0.5)),
                            js(scalar(&tip, "y") - (dy * 0.5)),
                            js(angle),
                            js(len * 0.57),
                            js(0.082),
                            ember(),
                        ],
                    );
                }
                if (!self.reduced) && (!crate::flag(&f, "sockets")) {
                    method(
                        &self.v,
                        "filament",
                        &[
                            js(scalar(&p, "x") - dx),
                            js((scalar(&p, "y") - 0.32) - dy),
                            get(&p, "x"),
                            js(scalar(&p, "y") - 0.32),
                            js(0.07),
                            js(0.029),
                            js("#fff5c5"),
                        ],
                    );
                }
                if !crate::flag(&f, "sockets") {
                    self.split(
                        scalar(&tip, "x"),
                        scalar(&tip, "y"),
                        0.52,
                        (-1.04) + (age * 6.0),
                        ember(),
                    );
                }
            } else {
                let land: f64 = crate::combat_fx::clamp((age - 0.27) / 0.22);
                self.reflect(scalar(&a, "end"), 0.62, 0.36 * (1.0 - land), ember());
                method(
                    &self.v,
                    "footDust",
                    &[js(scalar(&a, "end") + 0.074), js(0.0), js(land), js(false)],
                );
                invoke(
                    &self.brush,
                    &[
                        js(scalar(&a, "end") - 0.14),
                        js(0.0),
                        js(-0.041),
                        js(0.34 + (0.46 * land)),
                        js(0.06 * (1.0 - land)),
                        gold(),
                    ],
                );
            }
        } else if k == (crate::fx::TIDE as f64) {
            let x: f64 = f64::max(0.05, wave_front(age, scalar(&f, "edge")));
            let height: f64 =
                (1.1 + f64::min(0.6, scalar(&a, "lift"))) * crate::combat_fx::ease(age / 0.129);
            if height > 0.0 {
                ctx(&self.c).save();
                ctx(&self.c).translate(x, 0.012).unwrap_throw();
                ctx(&self.c).scale(height, height).unwrap_throw();
                invoke(
                    &self.line,
                    &[self.breaker.clone(), js("#101b398e"), js(0.022)],
                );
                let sea = js(ctx(&self.c).create_linear_gradient(0.0, -1.0, 0.0, 0.0));
                gradient(&sea)
                    .add_color_stop(0.0_f32, "#78e0f6ed")
                    .unwrap_throw();
                gradient(&sea)
                    .add_color_stop(0.34_f32, "#0e78a0b2")
                    .unwrap_throw();
                gradient(&sea)
                    .add_color_stop(0.68_f32, "#183d6481")
                    .unwrap_throw();
                gradient(&sea)
                    .add_color_stop(0.9_f32, "#101f4374")
                    .unwrap_throw();
                gradient(&sea)
                    .add_color_stop(1.0_f32, "#117e9dd3")
                    .unwrap_throw();
                ctx(&self.c).set_fill_style(&sea);
                ctx(&self.c).fill_with_path_2d(as_path(&self.breaker));
                self.fill(self.curl.clone(), js("#81edffca"));
                self.fill(self.foam.clone(), js("#c6fffc"));
                for i in 0..5 {
                    let i = f64::from(i);
                    let d: f64 = frac((i * 0.217) + ((if self.reduced { 0.0 } else { u }) * 0.95));
                    let x: f64 = (-0.98) + (0.63 * d);
                    let y: f64 = (-0.16) - ((0.67 * d) * d);
                    invoke(
                        &self.brush,
                        &[
                            js(x),
                            js(y),
                            js((-0.33) - (0.9 * d)),
                            js(0.082),
                            js(0.022),
                            js("#72eaff"),
                        ],
                    );
                }
                invoke(&self.line, &[self.foam.clone(), js("#f8ffff"), js(0.012)]);
                if !self.reduced {
                    for j in 0..10 {
                        let j = f64::from(j);
                        let phase: f64 = frac((j * 0.387) + (u * 1.64));
                        let dx: f64 = ((-0.17) - (0.91 * phase)) + (0.12 * sin(j));
                        let dy: f64 = ((-0.91) + (0.67 * phase))
                            - ((0.43 * sin(phase * PI)) * frac(j * 0.61));
                        invoke(
                            &self.brush,
                            &[
                                js(dx),
                                js(dy),
                                js((-0.52) + (phase * 1.28)),
                                js(0.022 + (0.041 * phase)),
                                js(0.016),
                                frost(),
                            ],
                        );
                    }
                }
                ctx(&self.c).restore();
                invoke(
                    &self.brush,
                    &[
                        js(x - 0.69),
                        js(0.018),
                        js(0.0),
                        js(0.83),
                        js(0.053),
                        frost(),
                    ],
                );
            }
        } else {
            if k == (crate::fx::BOLT as f64) {
                let p: J = {
                    let lhs = get(&get(&f, "sockets"), "tip");
                    if lhs.is_undefined() || lhs.is_null() {
                        {
                            let record = object();
                            put(&record, "x", js(0.16));
                            put(&record, "y", js(-1.04));
                            record
                        }
                    } else {
                        lhs
                    }
                };
                if age < 0.135 {
                    invoke(
                        &self.glow,
                        &[
                            get(&p, "x"),
                            get(&p, "y"),
                            js(0.32 * crate::combat_fx::ease(age * 16.0)),
                            purple(),
                        ],
                    );
                    self.bolt(
                        scalar(&p, "x"),
                        scalar(&p, "y"),
                        scalar(&p, "x") + 0.18,
                        scalar(&p, "y") - (age * 24.0),
                        7.0,
                        0.021,
                    );
                    invoke(
                        &self.star,
                        &[
                            get(&p, "x"),
                            get(&p, "y"),
                            js(0.154),
                            js("#f6feff"),
                            js(-1.29),
                        ],
                    );
                } else {
                    self.reflect(scalar(&get(&f, "hero"), "x"), 0.62, 0.39, purple());
                    ctx(&self.c)
                        .translate(scalar(&get(&f, "hero"), "x"), 0.0)
                        .unwrap_throw();
                    ctx(&self.c).scale(1.0, 0.18).unwrap_throw();
                    invoke(
                        &self.crescent,
                        &[
                            js(0.0),
                            js(0.0),
                            js(-0.25),
                            js(0.59),
                            js(0.056),
                            js("#dbbaff"),
                        ],
                    );
                    invoke(
                        &self.crescent,
                        &[js(0.0), js(0.0), js(2.88), js(0.49), js(0.08), purple()],
                    );
                }
            } else {
                let r: f64 = crate::combat_fx::ease(u * 3.0);
                let origin: J = {
                    let lhs = get(&get(&f, "sockets"), "palm");
                    if lhs.is_undefined() || lhs.is_null() {
                        {
                            let record = object();
                            put(&record, "x", js(0.0));
                            put(&record, "y", js(-0.58));
                            record
                        }
                    } else {
                        lhs
                    }
                };
                let x: f64 = crate::combat_fx::mix(
                    scalar(&origin, "x"),
                    scalar(&get(&f, "hero"), "x"),
                    crate::combat_fx::ease(u * 2.0),
                );
                let y: f64 = crate::combat_fx::mix(
                    scalar(&origin, "y"),
                    scalar(&get(&f, "hero"), "y") - 1.13,
                    crate::combat_fx::ease(u * 1.63),
                );
                invoke(&self.glow, &[js(x), js(y), js(0.27 * r), js("#35f49d")]);
                self.reflect(scalar(&get(&f, "hero"), "x"), 0.56, 0.34 * r, js("#48e9ae"));
                ctx(&self.c).translate(x, y).unwrap_throw();
                for i in 0..8 {
                    let i = f64::from(i);
                    ctx(&self.c).save();
                    ctx(&self.c)
                        .rotate(((i * PI) * 0.25) + (if self.reduced { 0.0 } else { 0.67 * u }))
                        .unwrap_throw();
                    ctx(&self.c)
                        .translate(0.0, ((-0.29) * u) * u)
                        .unwrap_throw();
                    let h: f64 = r * (if truth(i % 2.0) { 0.24 } else { 0.41 });
                    ctx(&self.c).scale(h * 0.61, h).unwrap_throw();
                    invoke(
                        &self.line,
                        &[self.petal.clone(), js("#113234ae"), js(0.054)],
                    );
                    self.fill(
                        self.petal.clone(),
                        if truth(i % 2.0) {
                            js("#dbfcb6c0")
                        } else {
                            js("#15bb8694")
                        },
                    );
                    invoke(&self.line, &[self.petal.clone(), js("#bcffda"), js(0.031)]);
                    method(
                        &self.v,
                        "filament",
                        &[
                            js(0.0),
                            js(-0.09),
                            js(0.1),
                            js(-0.89),
                            js(-0.14),
                            js(0.036),
                            js("#fffad9"),
                        ],
                    );
                    ctx(&self.c).restore();
                }
            }
        }
        ctx(&self.c).restore();
    }
    fn blood(&self, f: J, age: f64, clock: f64) {
        let pulse: f64 = if self.reduced || (age >= 0.37) {
            0.0
        } else {
            sin((PI * age) / 0.37)
        };
        let radius: f64 = moon_radius(age, clock) * (0.86 + (0.12 * pulse));
        if radius <= 0.0 {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c)
            .translate(
                scalar(&get(&f, "hero"), "x") - 0.36,
                scalar(&get(&f, "hero"), "y") - 1.24,
            )
            .unwrap_throw();
        ctx(&self.c).scale(radius, radius).unwrap_throw();
        if pulse > 0.0 {
            let front: f64 = 1.04 + (crate::combat_fx::ease(age / 0.37) * 0.86);
            invoke(
                &self.crescent,
                &[
                    js(0.0),
                    js(0.0),
                    js(2.47),
                    js(front),
                    js(0.085 * pulse),
                    crimson(),
                ],
            );
            invoke(
                &self.crescent,
                &[
                    js(0.0),
                    js(0.0),
                    js(-0.73),
                    js(front),
                    js(0.043 * pulse),
                    js("#ffd77d"),
                ],
            );
        }
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                self.moon.unchecked_ref(),
                -1.4,
                -1.4,
                2.8,
                2.8,
            )
            .unwrap_throw();
        invoke(
            &self.crescent,
            &[
                js(0.0),
                js(0.0),
                js(2.47),
                js(1.0),
                js(0.116),
                js("#ffae70"),
            ],
        );
        invoke(
            &self.crescent,
            &[js(0.0), js(0.0), js(2.53), js(1.0), js(0.041), pearl()],
        );
        invoke(
            &self.star,
            &[
                js(-0.84),
                js(0.53),
                js(0.16 + (0.26 * pulse)),
                pearl(),
                js(-0.42),
            ],
        );
        // Petals ride the perimeter, then spiral out on short ink trails.
        for i in steps_from(0.0, if self.reduced { 5.0 } else { 13.0 }, 1.0, false) {
            let u: f64 = frac((i * 0.276) + (clock * 0.54));
            let a: f64 = ((i * 2.4) + (clock * 1.48)) + u;
            let r: f64 = 1.06 + ((0.65 * u) * u);
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * sin(PI * u));
            if !truth(i % 3.0) {
                method(
                    &self.v,
                    "filament",
                    &[
                        js((r - 0.13) * cos(a - 0.83)),
                        js((r - 0.13) * sin(a - 0.83)),
                        js(r * cos(a)),
                        js(r * sin(a)),
                        js(-0.23),
                        js(0.054),
                        crimson(),
                    ],
                );
            }
            ctx(&self.c)
                .translate(r * cos(a), r * sin(a))
                .unwrap_throw();
            ctx(&self.c)
                .rotate((a + PI) + (0.54 * sin(i + (clock * 5.0))))
                .unwrap_throw();
            ctx(&self.c).scale(0.14, 0.21).unwrap_throw();
            invoke(&self.line, &[self.petal.clone(), js("#510b25"), js(0.18)]);
            self.fill(
                self.petal.clone(),
                if truth(i % 3.0) {
                    crimson()
                } else {
                    js("#ff7742")
                },
            );
            ctx(&self.c).restore();
        }
        ctx(&self.c).restore();
    }
    fn drain(&self, f: J, m: J, age: f64) {
        // Let the white blade contact finish first. Only the moving segment
        // of the return path is visible, never a persistent caster tether.
        if self.reduced || (age < 0.091) {
            return;
        }
        let a: f64 = crate::combat_fx::clamp((age - 0.091) / 0.248);
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(
            ctx(&self.c).global_alpha()
                * (crate::combat_fx::clamp(5.0 * a) * crate::combat_fx::clamp(7.0 * (1.0 - a))),
        );
        method(
            &self.v,
            "returnLight",
            &[
                js(scalar(&m, "x") * scalar(&f, "ratio")),
                get(&m, "y"),
                get(&get(&f, "hero"), "x"),
                js(scalar(&get(&f, "hero"), "y") - 0.58),
                js(a),
                js(0.26 + (0.035 * (scalar(&m, "id") % 5.0))),
                crimson(),
                js(0.143),
            ],
        );
        ctx(&self.c).restore();
    }
    // The seal forms around the feet and grows up from the ground. The
    // ice survives on every dry enemy until the simulation releases time.
    fn winter(&self, f: J, age: f64, clock: f64) {
        let r: f64 = crate::combat_fx::ease(age * 3.6);
        if !items(&get(&f, "actors")).any(|item| {
            let source = item;
            let e = get(&source, "e");
            crate::flag(&e, "tell")
        }) {
            self.rune(
                scalar(&get(&f, "hero"), "x"),
                0.0,
                1.03 * r,
                frost(),
                -clock,
                J::UNDEFINED,
            );
        }
        let front: f64 = (scalar(&f, "edge") + 1.0) * r;
        if (!self.reduced) && (age < 0.41) {
            invoke(&self.glow, &[js(front), js(-0.23), js(0.72), frost()]);
            invoke(
                &self.brush,
                &[
                    js(front),
                    js(-0.04),
                    js(-0.08),
                    js(0.43),
                    js(0.059),
                    frost(),
                ],
            );
        }
        for entry in items(&get(&f, "actors")) {
            let source = entry;
            let p = get(&source, "p");
            let e = get(&source, "e");
            if (scalar(&p, "x") > front) || (scalar(&p, "x") > (scalar(&f, "edge") + 0.3)) {
                continue;
            }
            let x = scalar(&p, "x");
            let y = scalar(&p, "y");
            let size = scalar(&p, "size");
            let rise: f64 = crate::combat_fx::clamp((5.0 * age) - (scalar(&p, "x") * 0.23));
            if !truth(rise) {
                continue;
            }
            invoke(
                &self.brush,
                &[
                    js(x),
                    js(y),
                    js(0.04),
                    js(size * 0.53),
                    js(0.057),
                    js("#2093d6"),
                ],
            );
            invoke(
                &self.glow,
                &[js(x), js(y - (size * 0.37)), js(0.42 * size), frost()],
            );
            let n: f64 = if scalar(&e, "kind") == 6.0 { 5.0 } else { 3.0 };
            for i in steps_from(0.0, n, 1.0, false) {
                let spread: f64 = (i / (n - 1.0)) - 0.5;
                let len: f64 = ((0.47 + (0.88 * spread.abs())) * size) * rise;
                let px: f64 = x + ((spread * size) * 0.94);
                self.crystal(px, y - len, len, 0.43 * spread, js(0.21));
                let gleam = pow(
                    f64::max(0.0, sin(((clock * 8.0) + (i * 1.17)) + scalar(&e, "id"))),
                    12.0,
                );
                if gleam > 0.05 {
                    invoke(
                        &self.star,
                        &[
                            js(px),
                            js(y - len),
                            js(0.115 * gleam),
                            js("#fff"),
                            js(PI * 0.25),
                        ],
                    );
                }
            }
        }
        if self.reduced {
            return;
        }
        for i in 0..24 {
            let i = f64::from(i);
            let a: f64 = frac((i * 0.618) + (clock * 0.4));
            invoke(
                &self.star,
                &[
                    js(((-0.8) + (frac(i * 0.319) * (scalar(&f, "edge") + 0.7)))
                        + (0.18 * sin((3.0 * clock) + i))),
                    js((-2.64) * a),
                    js(0.012 + (0.042 * sin(PI * a))),
                    js("#baffff"),
                    js(i + clock),
                ],
            );
        }
    }
    fn shatter(&self, f: J, m: J, age: f64) {
        let x = scalar(&m, "x") * scalar(&f, "ratio");
        let y = scalar(&m, "y");
        let a: f64 = crate::combat_fx::clamp(age / 0.53);
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (1.0 - (a * a)));
        if age < 0.13 {
            invoke(&self.glow, &[js(x), js(y), js(0.29), frost()]);
            invoke(&self.star, &[js(x), js(y), js(0.23), pearl(), js(-0.77)]);
        }
        let n: f64 = if self.reduced { 3.0 } else { 9.0 };
        for i in steps_from(0.0, n, 1.0, false) {
            let t: f64 = (i * 2.399) + scalar(&m, "id");
            let r: f64 =
                (0.13 + (0.77 * crate::combat_fx::ease(a))) * (0.72 + (0.25 * sin(i * 6.74)));
            let px: f64 = x + (r * cos(t));
            let py: f64 = (y + (r * sin(t)))
                + (if self.reduced {
                    0.0
                } else {
                    a * ((a * 1.12) - 0.74)
                });
            self.crystal(
                px,
                py,
                (0.12 + (0.21 * frac(i * 0.57))) * (1.0 - a),
                t + (a * 3.2),
                js(0.53),
            );
        }
        ctx(&self.c).restore();
    }
    // A jagged filament is built from a fixed event seed, so pausing mid-
    // pulse never redraws it with a different branch or destination.
    fn bolt(&self, x: f64, y: f64, tx: f64, ty: f64, seed: f64, width: f64) {
        let p = js(Path2d::new().unwrap_throw());
        as_path(&p).move_to(x, y);
        for i in 1..9 {
            let i = f64::from(i);
            let a: f64 = i / 9.0;
            as_path(&p).line_to(
                crate::combat_fx::mix(x, tx, a) + (0.084 * sin(seed + (i * 13.8))),
                crate::combat_fx::mix(y, ty, a) + (0.118 * sin(seed + (i * 22.7))),
            );
        }
        as_path(&p).line_to(tx, ty);
        invoke(&self.line, &[p.clone(), js("#1a113c9b"), js(width * 3.2)]);
        invoke(&self.line, &[p.clone(), js("#8a6aff"), js(width * 2.24)]);
        invoke(&self.line, &[p.clone(), js("#d8fcff"), js(width)]);
    }
    fn comet(&self, x: f64, y: f64, dir: f64, r: f64, length: f64, phase: f64) {
        let angle: f64 = ((-PI) * 0.5) + (0.5 * dir);
        ctx(&self.c).save();
        self.stream(self.stardust.clone(), x, y, length, r * 1.24, angle);
        self.stream(self.flame.clone(), x, y, length * 0.82, r * 0.87, angle);
        self.stream(self.light.clone(), x, y, length * 0.67, r * 0.56, angle);
        if !self.reduced {
            for i in 0..10 {
                let i = f64::from(i);
                let a: f64 = angle + ((0.06 + (0.12 * (i % 2.0))) * sin(2.4 * i));
                let d: f64 = length * frac((i * 0.187) + phase);
                let dx: f64 = x + (cos(a) * d);
                let dy: f64 = y + (sin(a) * d);
                self.stream(
                    if truth(i % 3.0) {
                        self.light.clone()
                    } else {
                        self.stardust.clone()
                    },
                    dx,
                    dy,
                    length * 0.36,
                    r * 0.072,
                    a,
                );
                invoke(&self.star, &[js(dx), js(dy), js(r * 0.13), pearl(), js(a)]);
            }
        }
        invoke(&self.glow, &[js(x), js(y), js(r * 1.31), ember()]);
        invoke(
            &self.brush,
            &[js(x), js(y), js(angle), js(r * 1.65), js(r * 0.72), gold()],
        );
        invoke(
            &self.crescent,
            &[
                js(x),
                js(y),
                js(angle + PI),
                js(r * 0.83),
                js(r * 0.19),
                pearl(),
            ],
        );
        ctx(&self.c).restore();
    }
    fn sky(&self, f: J, age: f64, clock: f64) {
        let r: f64 = crate::combat_fx::ease(age * 3.3);
        let x = scalar(&get(&f, "hero"), "x");
        self.reflect(x, 0.97, 0.36 * r, js("#2382ff"));
        if !items(&get(&f, "actors")).any(|item| {
            let source = item;
            let e = get(&source, "e");
            crate::flag(&e, "tell")
        }) {
            self.rune(x, 0.0, 0.75 * r, gold(), (-clock) * 1.3, J::UNDEFINED);
        }
        for i in 0..3 {
            let i = f64::from(i);
            let angle: f64 = (clock * 1.8) + ((i * TAU) / 3.0);
            let px: f64 = x + (0.62 * cos(angle));
            let y: f64 = (-1.12) + (0.21 * sin(angle));
            invoke(&self.glow, &[js(px), js(y), js(0.22 * r), js("#389aff")]);
            invoke(
                &self.star,
                &[js(px), js(y), js(0.106 * r), pearl(), js(angle)],
            );
            invoke(
                &self.star,
                &[js(px), js(y), js(0.063 * r), gold(), js(angle + 0.78)],
            );
        }
        if !self.reduced {
            for i in 0..6 {
                let i = f64::from(i);
                let a: f64 = frac((i * 0.1618) + (age * 1.39));
                let x2: f64 = (frac(i * 0.39) * scalar(&f, "edge")) + (1.23 * (1.0 - a));
                let y: f64 = (-3.9) + (2.52 * a);
                ctx(&self.c).save();
                ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (sin(PI * a) * 0.85));
                self.stream(self.stardust.clone(), x2, y, 0.86, 0.082, -1.108);
                self.stream(self.light.clone(), x2, y, 0.62, 0.035, -1.108);
                invoke(&self.star, &[js(x2), js(y), js(0.07), pearl()]);
                ctx(&self.c).restore();
            }
        }
    }
    fn thunder(&self, f: J, m: J, age: f64, previous: J) {
        let x = scalar(&m, "x") * scalar(&f, "ratio");
        let y = scalar(&m, "y");
        let a: f64 = crate::combat_fx::clamp(age / 0.32);
        let field: f64 =
            crate::combat_fx::clamp((-age) / (scalar(&m, "start") - scalar(&m, "tick")));
        let dir: f64 = if (scalar(&m, "id") % 2.0) == 0.0 {
            1.0
        } else {
            -1.0
        };
        let ty: f64 = y - ((2.4 * field) * field);
        let tx: f64 = x + (((dir * 1.31) * field) * field);
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (1.0 - a));
        if !previous.is_truthy() {
            if (!self.reduced) && (age < 0.23) {
                let core: f64 = 1.0 - crate::combat_fx::clamp(age / 0.23);
                self.comet(
                    tx,
                    ty,
                    dir,
                    0.137 * core,
                    2.34 * core,
                    scalar(&m, "id") + (age * 3.0),
                );
            }
        } else if (age >= 0.0) && (age < 0.22) {
            self.bolt(
                scalar(&previous, "x") * scalar(&f, "ratio"),
                scalar(&previous, "y"),
                x,
                y,
                scalar(&m, "id"),
                0.016,
            );
        }
        if age >= 0.0 {
            self.reflect(x, 0.89, 0.45, gold());
            invoke(&self.glow, &[js(x), js(y), js(0.23), js("#389aff")]);
            invoke(
                &self.star,
                &[js(x), js(y), js(0.31 * (1.0 - a)), pearl(), js(0.16)],
            );
            if !self.reduced {
                for j in 0..6 {
                    let j = f64::from(j);
                    let phase: f64 = (j * 2.4) + scalar(&m, "id");
                    let dx: f64 = x + ((0.71 * crate::combat_fx::ease(a)) * cos(phase));
                    let dy: f64 = y + ((0.67 * crate::combat_fx::ease(a)) * sin(phase));
                    self.stream(
                        if truth(j % 2.0) {
                            self.light.clone()
                        } else {
                            self.stardust.clone()
                        },
                        dx,
                        dy,
                        0.37,
                        0.053,
                        phase + PI,
                    );
                    invoke(
                        &self.star,
                        &[js(dx), js(dy), js(0.083 * (1.0 - a)), pearl(), js(phase)],
                    );
                }
            }
        }
        ctx(&self.c).restore();
    }
    // An airborne point of a snipe or a sweeping line of four bodkin arrows.
    fn shaft(&self, x: f64, y: f64, progress: f64, height: f64) {
        let cy: f64 = crate::combat_fx::mix(y, -0.51, progress) - (height * sin(progress * PI));
        let cx: f64 = crate::combat_fx::mix(x, 0.085, progress);
        let angle: f64 = atan2(
            ((-0.51) - y) - ((height * PI) * cos(progress * PI)),
            0.085 - x,
        );
        ctx(&self.c).save();
        ctx(&self.c).translate(cx, cy).unwrap_throw();
        ctx(&self.c).rotate(angle).unwrap_throw();
        self.ray(-0.68, 0.0, 0.49, 0.0, 0.036, ember());
        self.fill(self.arrow.clone(), shade());
        invoke(&self.line, &[self.arrow.clone(), gold(), js(0.016)]);
        invoke(&self.star, &[js(-0.055), js(0.0), js(0.092), pearl()]);
        ctx(&self.c).restore();
    }
    fn thorn(&self, x: f64, flight: f64, age: f64) {
        let tip: f64 = crate::combat_fx::mix(x, 0.04, flight);
        let count: f64 = if self.reduced { 4.0 } else { 8.0 };
        let root = js(Path2d::new().unwrap_throw());
        as_path(&root).move_to(x, 0.0);
        for i in steps_from(1.0, count, 1.0, true) {
            let a: f64 = i / count;
            let px: f64 = crate::combat_fx::mix(x, 0.04, a);
            let rise: f64 = crate::combat_fx::clamp(((flight - a) + 0.12) * 5.0);
            if !truth(rise) {
                break;
            }
            as_path(&root).line_to(f64::max(tip, px), 0.04 * sin(i * 8.95));
            let size: f64 = rise * (0.22 + (0.43 * frac(i * 0.578)));
            ctx(&self.c).save();
            ctx(&self.c).translate(px, 0.0).unwrap_throw();
            ctx(&self.c).scale(size, size).unwrap_throw();
            ctx(&self.c)
                .rotate((-0.41) + (0.21 * sin((i * 12.01) + age)))
                .unwrap_throw();
            invoke(&self.line, &[self.petal.clone(), shade(), js(0.09)]);
            self.fill(self.petal.clone(), js("#802547"));
            invoke(&self.line, &[self.petal.clone(), bloom(), js(0.035)]);
            self.ray(0.0, 0.0, 0.075, -0.8, 0.022, bloom());
            ctx(&self.c).restore();
        }
        self.stroke(root.clone(), js("#b5205d"), 0.071);
        invoke(&self.glow, &[js(tip), js(-0.09), js(0.305), bloom()]);
        invoke(&self.star, &[js(tip), js(-0.13), js(0.125), pearl()]);
    }
    fn rose(&self, x: f64, y: f64, r: f64, phase: f64) {
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).scale(r, r).unwrap_throw();
        ctx(&self.c).rotate(phase).unwrap_throw();
        for _ in 0..5 {
            self.fill(self.petal.clone(), bloom());
            invoke(&self.line, &[self.petal.clone(), js("#ffd4f0"), js(0.034)]);
            ctx(&self.c).rotate(TAU / 5.0).unwrap_throw();
        }
        invoke(
            &self.star,
            &[js(0.0), js(0.0), js(0.59), pearl(), js(phase)],
        );
        ctx(&self.c).restore();
    }
    // Bake the carved faces, fluted bronze and incandescent gas once. Local
    // coordinates on each plate cover [-1.5, 1.5] on both axes.
    fn plate(&self, paint: impl Fn(J)) -> J {
        let img: J = canvas();
        put(&img, "width", {
            put(&img, "height", 216.0);
            scalar(&img, "height")
        });
        let brush: J = context(&img);
        ctx(&brush).translate(108.0, 108.0).unwrap_throw();
        ctx(&brush).scale(72.0, 72.0).unwrap_throw();
        paint(brush.clone());
        img.clone()
    }
    fn lacquer(&self, white: bool) -> J {
        self.plate(|b: J| {
            let pigment = |colors: &[&str], per_side: bool| {
                let grad = ctx(&b).create_linear_gradient(
                    if per_side { 0.0 } else { -0.75 },
                    -0.54,
                    0.78,
                    0.26,
                );
                for (i, col) in colors.iter().enumerate() {
                    grad.add_color_stop(i as f32 / (colors.len() - 1) as f32, col)
                        .unwrap_throw();
                }
                js(grad)
            };
            let body = pigment(
                if white {
                    &["#442446", "#dfb294", "#fffbe7", "#dfdce0", "#383052"]
                } else {
                    &["#281326", "#d92236", "#ff914a", "#9e0830", "#220e31"]
                },
                false,
            );
            let bevel = pigment(
                &["#b75229", "#fffed1", "#e58e37", "#602437", "#ffd578"],
                true,
            );
            let cut = pigment(
                if white {
                    &["#fffdee", "#e1ddd2", "#928394", "#37254a"]
                } else {
                    &["#fd4e2e", "#9b0928", "#5a0732", "#230d2a"]
                },
                true,
            );
            let eye = if white { js("#ff2500") } else { js("#ffb713") };
            let paint = |path: &str, color: J, edge: J| {
                let p = Path2d::new_with_path_string(path).unwrap_throw();
                ctx(&b).set_fill_style(&color);
                ctx(&b).fill_with_path_2d(&p);
                if edge.is_truthy() {
                    ctx(&b).set_stroke_style(&edge);
                    ctx(&b).set_line_width(0.042);
                    ctx(&b).stroke_with_path(&p);
                }
            };
            paint(
                concat!(
                    "M-.8 -.28Q-.72 -.89 0 -.88Q.72 -.89 .8 -.28L.73 .27",
                    "L.47 .59Q.27 .99 0 1.07Q-.27 .99 -.47 .59L-.73 .27Z"
                ),
                body.clone(),
                if white { js("#312035") } else { js("#ffe3be") },
            );
            for d in [-1.0, 1.0] {
                ctx(&b).save();
                ctx(&b).scale(d, 1.0).unwrap_throw();
                paint(
                    "M.34 -.73Q.78 -.94 .98 -1.4Q.98 -.63 .72 -.24L.53 -.34Z",
                    cut.clone(),
                    js("#ffdead"),
                );
                paint(
                    "M.47 -.7L.88 -1.14L.69 -.51Z",
                    if white { js("#8c1234") } else { js("#270825") },
                    J::UNDEFINED,
                );
                paint(
                    "M.03 .04Q.25 -.27 .93 -.48L.67 .02Q.55 .17 .23 .19L.36 .36Z",
                    js("#230d24"),
                    J::UNDEFINED,
                );
                paint(
                    "M.08 -.07Q.42 -.44 .8 -.44L.65 -.6Q.29 -.58 .08 -.07",
                    bevel.clone(),
                    J::UNDEFINED,
                );
                ctx(&b).set_shadow_blur(10.0);
                ctx(&b).set_shadow_color(&text(&eye));
                paint(
                    "M.11 .025L.65 -.235Q.47 .13 .11 .025",
                    eye.clone(),
                    J::UNDEFINED,
                );
                paint(
                    "M.19 .015L.55 -.165Q.45 .035 .19 .015",
                    pearl(),
                    J::UNDEFINED,
                );
                ctx(&b).set_shadow_blur(0.0);
                paint(
                    "M.23 .15L.86 -.06L.68 .36L.19 .77L.44 .32Z",
                    cut.clone(),
                    J::UNDEFINED,
                );
                paint(
                    "M.32 .34L.8 .06L.6 .31L.23 .63L.48 .3Z",
                    if white { js("#a32039") } else { js("#fdb548") },
                    J::UNDEFINED,
                );
                paint(
                    "M.02 .44L.39 .39L.15 .79L0 .83Z",
                    js("#3d102a"),
                    J::UNDEFINED,
                );
                paint("M.05 .45L.28 .44L.12 .7Z", bevel.clone(), J::UNDEFINED);
                paint(
                    "M0 -.57L.18 -.45L0 -.14Z",
                    if white { js("#c8192b") } else { bevel.clone() },
                    J::UNDEFINED,
                );
                ctx(&b).restore();
            }

            paint(
                "M0 -.05L.21 .34L0 .44L-.21 .34Z",
                body.clone(),
                J::UNDEFINED,
            );
            paint("M-.15 .34L.15 .34L0 .47Z", js("#310f23"), J::UNDEFINED);
        })
    }
    // Tapered streamers point back along their flight paths. Bake both the
    // soft penumbra and hot core to avoid per-particle gradients every frame.
    fn wake(&self, color: J) -> J {
        let img: J = canvas();
        put(&img, "width", 384.0);
        put(&img, "height", 96.0);
        let b: J = context(&img);
        ctx(&b).translate(0.0, 48.0).unwrap_throw();
        for i in 0..12 {
            let i = f64::from(i);
            let g = js(ctx(&b).create_linear_gradient(0.0, 0.0, 384.0, 0.0));
            gradient(&g)
                .add_color_stop(
                    0.0_f32,
                    &text(
                        &(if i == 11.0 {
                            pearl()
                        } else {
                            concat(color.clone(), if i < 4.0 { js("25") } else { js("5c") })
                        }),
                    ),
                )
                .unwrap_throw();
            gradient(&g)
                .add_color_stop(1.0_f32, &text(&concat(color.clone(), js("00"))))
                .unwrap_throw();
            let h: f64 = 65.0 * pow(0.79, i);
            ctx(&b).set_fill_style(&g);
            ctx(&b).begin_path();
            ctx(&b).move_to(0.0, 0.0);
            ctx(&b).bezier_curve_to(14.0, -h, 115.0, (-h) * 0.49, 384.0, 0.0);
            ctx(&b).bezier_curve_to(115.0, h * 0.49, 14.0, h, 0.0, 0.0);
            ctx(&b).fill();
        }
        img.clone()
    }
    fn stream(&self, img: J, x: f64, y: f64, length: f64, r: f64, angle: f64) {
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).rotate(angle).unwrap_throw();
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                img.unchecked_ref(),
                0.0,
                -r,
                length,
                2.0 * r,
            )
            .unwrap_throw();
        ctx(&self.c).restore();
    }
    fn reflect(&self, x: f64, r: f64, amount: f64, color: J) {
        ctx(&self.c).save();
        ctx(&self.c)
            .set_global_composite_operation("screen")
            .unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (amount * 0.71));
        ctx(&self.c).scale(1.0, 0.24).unwrap_throw();
        invoke(&self.glow, &[js(x), js(0.04), js(r), color.clone()]);
        for j in 0..8 {
            let j = f64::from(j);
            invoke(
                &self.ellipse,
                &[
                    js(x + ((r * 0.54) * sin(j * 18.0))),
                    js(0.04 + ((0.47 * r) * cos(j * 4.2))),
                    js(r * 0.13),
                    js(0.019),
                    concat(color.clone(), js("93")),
                ],
            );
        }
        ctx(&self.c).restore();
    }
    fn sparks(&self, x: f64, y: f64, r: f64, t: f64, col: J) {
        if self.reduced {
            return;
        }
        for i in 0..14 {
            let i = f64::from(i);
            let a: f64 = i * 2.4;
            let d: f64 = frac(t + (i * 0.73));
            invoke(
                &self.ellipse,
                &[
                    js(x + ((r * d) * cos(a))),
                    js(y + (r * (((d * sin(a)) - (0.3 * d)) + ((0.47 * d) * d)))),
                    js((r * 0.086) * (1.0 - d)),
                    js((r * 0.018) * (1.0 - d)),
                    (if truth(i % 3.0) { col.clone() } else { pearl() }),
                    js(a),
                ],
            );
        }
    }
    fn mask(&self, x: f64, y: f64, angle: f64, side: f64, flight: f64, spin: f64, scale: f64) {
        let color: J = if side < 0.0 { purple() } else { crimson() };
        let size: f64 = 0.19 * scale;
        let flow: J = if side < 0.0 {
            self.smoke.clone()
        } else {
            self.silk.clone()
        };
        let pitch: f64 = side * (0.04 + (flight * 0.39));
        if !self.reduced {
            self.stream(flow.clone(), x, y, 0.44 + (flight * 0.79), size, pitch);
            for i in -1..=1 {
                let i = f64::from(i);
                let a: f64 = (pitch + (i * 0.19)) + (0.11 * sin((spin * 9.0) + i));
                self.stream(flow.clone(), x, y, 0.26 + (0.75 * flight), 0.04, a);
                invoke(
                    &self.star,
                    &[
                        js(x + (0.28 * cos(a))),
                        js(y + (0.28 * sin(a))),
                        js(0.026),
                        pearl(),
                        js(angle),
                    ],
                );
            }
            self.sparks(x, y, 0.37, spin * 2.0, color.clone());
        }
        self.reflect(x, 0.64, 0.24, color.clone());
        invoke(&self.glow, &[js(x), js(y), js(size * 1.97), color.clone()]);
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).rotate(angle).unwrap_throw();
        ctx(&self.c)
            .scale(size * (0.89 + (0.16 * sin((spin * 7.0) + side))), size)
            .unwrap_throw();
        ctx(&self.c)
            .transform(1.0, 0.0, 0.16, 1.0, 0.0, 0.0)
            .unwrap_throw();
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                (if side > 0.0 {
                    self.ivory.clone()
                } else {
                    self.carmine.clone()
                })
                .unchecked_ref(),
                -1.5,
                -1.5,
                3.0,
                3.0,
            )
            .unwrap_throw();
        ctx(&self.c).restore();
    }
    fn eclipse(&self, x: f64, y: f64, r: f64, angle: f64, flight: f64) {
        self.reflect(x, 0.86, 0.28 + (0.49 * flight), ember());
        // The eclipse descends behind the hero. Front-layer embers, rather than
        // the body of the sun, pass across the face at the contact frame.
        if (!self.reduced) && truth(flight) {
            for i in -2..=2 {
                let i = f64::from(i);
                self.stream(
                    self.flame.clone(),
                    x + (i * 0.052),
                    y,
                    flight * (1.4 + (0.39 * cos(i * 3.0))),
                    0.12,
                    ((-PI) * 0.5) + (i * 0.1),
                );
            }
        }
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).rotate(angle).unwrap_throw();
        ctx(&self.c).scale(r, r).unwrap_throw();
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                self.corona.unchecked_ref(),
                -1.5,
                -1.5,
                3.0,
                3.0,
            )
            .unwrap_throw();
        ctx(&self.c).rotate((-2.34) * angle).unwrap_throw();
        invoke(&self.glow, &[js(0.83), js(0.0), js(0.59), gold()]);
        invoke(&self.star, &[js(0.83), js(0.0), js(0.41), pearl()]);
        self.sparks(0.0, 0.0, 1.72, angle, ember());
        ctx(&self.c).restore();
    }
    // The source tracks the caster until release. Every projectile below is
    // driven by enemy.tell, which pauses under Winter Seal and never free-runs.
    fn hostile(&self, e: J, p: J, fraction: f64) {
        let left = scalar(&e, "tell") - fraction;
        let flight: f64 = spell_flight(scalar(&e, "move"), left);
        let u: f64 = crate::combat_fx::clamp(1.0 - (left / scalar(&e, "windup")));
        let age: f64 = (scalar(&e, "windup") - left) / (crate::FPS as f64);
        let spin: f64 = if self.reduced { 0.0 } else { age };
        let size = scalar(&p, "size");
        let x: f64 = f64::max(0.61, scalar(&p, "x") - (size * 0.31));
        let y = scalar(&p, "y") - (size * 0.56);
        let px: f64 = crate::combat_fx::mix(x, 0.05, flight);
        let py: f64 = crate::combat_fx::mix(y, -0.48, flight);
        let swell: f64 = crate::combat_fx::ease(u * 2.4);
        ctx(&self.c).save();
        if (scalar(&e, "move") == (crate::attack::CROSSFIRE as f64))
            || (scalar(&e, "move") == (crate::attack::SNIPE as f64))
        {
            let line_up = scalar(&e, "move") == (crate::attack::CROSSFIRE as f64);
            let lift: f64 = if line_up {
                0.21 + (0.19 * scalar(&e, "slot"))
            } else {
                0.075
            };
            if flight == 0.0 {
                let sight = js(Path2d::new().unwrap_throw());
                as_path(&sight).move_to(x, y);
                as_path(&sight).quadratic_curve_to(
                    (x + 0.085) / 2.0,
                    ((y - 0.51) / 2.0) - (2.0 * lift),
                    0.085,
                    -0.51,
                );
                invoke(&self.line, &[sight.clone(), js("#bc131583"), js(0.027)]);
                invoke(&self.line, &[sight.clone(), js("#ffddb4b7"), js(0.008)]);
                invoke(&self.glow, &[js(x), js(y), js(0.28 * swell), ember()]);
                if !crate::flag(&e, "slot") {
                    invoke(
                        &self.ring,
                        &[
                            js(0.11),
                            js(-0.51),
                            js(0.37 - (0.18 * swell)),
                            ember(),
                            js(0.026),
                            js(spin * 3.0),
                            js(PI * 1.66),
                        ],
                    );
                    invoke(&self.star, &[js(0.11), js(-0.51), js(0.115), pearl()]);
                }
            }
            self.shaft(x, y, flight, lift);
        } else if scalar(&e, "move") == (crate::attack::BRACE as f64) {
            let radius: f64 = (0.36 * size) * swell;
            let bx: f64 = if truth(flight) {
                crate::combat_fx::mix(x, 0.22, flight)
            } else {
                x
            };
            ctx(&self.c).translate(bx, y).unwrap_throw();
            ctx(&self.c).scale(0.49, 1.0).unwrap_throw();
            self.rune(0.0, 0.0, radius * 1.37, gold(), spin * 0.74, js(1.0));
            invoke(
                &self.ellipse,
                &[
                    js(0.0),
                    js(0.0),
                    js(radius * 0.98),
                    js(radius * 0.98),
                    js("#ff952660"),
                ],
            );
            invoke(&self.glow, &[js(0.0), js(0.0), js(radius * 0.53), gold()]);
            if truth(flight) && (!self.reduced) {
                for i in -1..=1 {
                    let i = f64::from(i);
                    self.ray(0.0, i * 0.12, 0.5 * flight, 0.0, 0.03, gold());
                }
            }
        } else {
            if (scalar(&e, "move") == (crate::attack::HEX as f64))
                || (scalar(&e, "move") == (crate::attack::RITUAL as f64))
            {
                let rite: bool = crate::flag(&e, "leader");
                let arch: f64 = if rite {
                    0.25 + (0.137 * scalar(&e, "slot"))
                } else {
                    0.43
                };
                let h: f64 = py - (sin(flight * PI) * arch);
                let r: f64 = (if rite { 0.127 } else { 0.2 }) * swell;
                if !crate::flag(&e, "slot") {
                    self.rune(px, h, r * 1.54, purple(), (-spin) * 1.65, js(1.0));
                }
                invoke(&self.glow, &[js(px), js(h), js(r * 2.1), purple()]);
                ctx(&self.c).translate(px, h).unwrap_throw();
                ctx(&self.c)
                    .rotate((spin * 2.0) + (if rite { scalar(&e, "slot") } else { 0.0 }))
                    .unwrap_throw();
                ctx(&self.c).scale(r, r).unwrap_throw();
                let gem: J =
                    js(Path2d::new_with_path_string("M0 -1L.85 0L0 1L-.85 0Z").unwrap_throw());
                self.fill(gem.clone(), js("#321044"));
                invoke(&self.line, &[gem.clone(), js("#bd88ff"), js(0.12)]);
                invoke(
                    &self.ellipse,
                    &[js(0.0), js(0.0), js(0.59), js(0.27), pearl()],
                );
                invoke(
                    &self.ellipse,
                    &[js(0.0), js(0.0), js(0.13), js(0.25), shade()],
                );
            } else {
                if scalar(&e, "move") == (crate::attack::ROOTS as f64) {
                    if truth(flight) {
                        self.thorn(x, flight, spin);
                    } else {
                        self.rune(x, 0.0, 0.47 * swell, bloom(), spin, J::UNDEFINED);
                        self.rose(x, -0.18, 0.213 * swell, spin);
                    }
                } else {
                    if scalar(&e, "move") == (crate::attack::BLINK as f64) {
                        let ax: f64 = f64::max(px, 0.14);
                        let ay: f64 = py;
                        if !truth(flight) {
                            self.rune(x, y, 0.4 * swell, purple(), -spin, js(1.0));
                        }
                        let length: f64 = if truth(flight) { 0.93 } else { 0.37 };
                        let alpha: f64 = if truth(flight) { 1.0 } else { 0.53 };
                        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * alpha);
                        for j in 0..3 {
                            let j = f64::from(j);
                            let lift: f64 = (j - 1.0) * 0.137;
                            self.ray(
                                ax + (lift * 0.26),
                                ay + lift,
                                length,
                                (-length) * 0.25,
                                0.023,
                                purple(),
                            );
                        }
                        invoke(&self.glow, &[js(ax), js(ay), js(0.26), purple()]);
                        if truth(flight) {
                            self.split(ax - 0.17, ay, 0.69, 0.3, purple());
                        }
                    } else {
                        if scalar(&e, "move") == (crate::attack::TOLL as f64) {
                            let height: f64 = 0.12 + (0.5 * swell);
                            self.reflect(px, 0.85, 0.48, gold());
                            invoke(&self.glow, &[js(px), js(py), js(height * 0.87), ember()]);
                            if (!self.reduced) && truth(flight) {
                                for j in -2..=2 {
                                    let j = f64::from(j);
                                    let shift: f64 = (height * 0.44) * j;
                                    self.stream(
                                        self.light.clone(),
                                        px,
                                        py + shift,
                                        flight * (1.22 + (0.28 * sin((spin * 8.0) + j))),
                                        0.114,
                                        (-shift) * 0.56,
                                    );
                                }
                                self.sparks(px, py, height * 1.25, spin * 2.0, gold());
                            }
                            for i in steps_from(1.0, 0.0, -1.0, true) {
                                let r: f64 = height * (1.0 - (i * 0.31));
                                let tx: f64 = px + ((0.32 * i) * (0.5 + flight));
                                ctx(&self.c).save();
                                ctx(&self.c).translate(tx, py).unwrap_throw();
                                ctx(&self.c)
                                    .scale(r * (0.8 + (0.15 * cos(spin * 8.0))), r)
                                    .unwrap_throw();
                                ctx(&self.c).rotate(0.14 * sin(spin * 5.0)).unwrap_throw();
                                ctx(&self.c)
                                    .draw_image_with_html_canvas_element_and_dw_and_dh(
                                        self.knell.unchecked_ref(),
                                        -1.5,
                                        -1.5,
                                        3.0,
                                        3.0,
                                    )
                                    .unwrap_throw();
                                let a: f64 = (spin * 7.0) + (i * PI);
                                invoke(
                                    &self.glow,
                                    &[js(0.42 * cos(a)), js(sin(a)), js(0.44), gold()],
                                );
                                invoke(
                                    &self.star,
                                    &[js(0.42 * cos(a)), js(sin(a)), js(0.25), pearl(), js(a)],
                                );
                                ctx(&self.c).restore();
                            }
                            invoke(
                                &self.star,
                                &[js(px), js(py), js(0.12 * swell), pearl(), js(0.37)],
                            );
                        } else {
                            if scalar(&e, "move") == (crate::attack::BLIZZARD as f64) {
                                if !truth(flight) {
                                    self.rune(0.12, -2.24, 0.76 * swell, frost(), -spin, js(0.26));
                                }
                                for i in -2..=2 {
                                    let i = f64::from(i);
                                    let dx: f64 = 0.083 + (i * (0.095 + (0.21 * (1.0 - flight))));
                                    let dy: f64 =
                                        ((-2.23) + (1.86 * pow(flight, 2.0))) - (0.083 * i.abs());
                                    let len: f64 = swell * (0.27 + (0.13 * (2.0 - i.abs())));
                                    invoke(
                                        &self.glow,
                                        &[js(dx), js(dy), js(0.29 * swell), frost()],
                                    );
                                    self.crystal(dx, dy, len, PI - (i * 0.11), js(0.41));
                                    if (!self.reduced) && truth(flight) {
                                        invoke(
                                            &self.ellipse,
                                            &[
                                                js(dx),
                                                js(dy - 0.61),
                                                js(0.013),
                                                js(0.45),
                                                js("#eafaffde"),
                                                js(0.03 * i),
                                            ],
                                        );
                                    }
                                }
                            } else {
                                if scalar(&e, "move") == (crate::attack::MIRROR as f64) {
                                    for entry in items(&array(&[js(-1.0), js(1.0)])) {
                                        let d = num(&entry);
                                        let shift: f64 = 0.43 * sin(PI * (0.5 + (0.5 * flight)));
                                        let lane: f64 = py + (d * shift);
                                        self.mask(
                                            px,
                                            lane,
                                            d * ((0.24 * sin(spin * 5.0)) + (0.27 * flight)),
                                            d,
                                            flight,
                                            spin,
                                            swell,
                                        );
                                    }
                                } else {
                                    if scalar(&e, "move") == (crate::attack::ECLIPSE as f64) {
                                        let center: f64 = 0.12;
                                        let height: f64 = (-2.24) + (1.71 * pow(flight, 2.0));
                                        if truth(flight) {
                                            self.sparks(center, height, 0.59, spin, ember());
                                            ctx(&self.c).set_global_alpha(
                                                ctx(&self.c).global_alpha() * (flight * 0.27),
                                            );
                                            invoke(
                                                &self.glow,
                                                &[js(center), js(height), js(0.61), ember()],
                                            );
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        ctx(&self.c).restore();
    }
    fn tint(&self, color: J, alpha: f64) {
        ctx(&self.c).save();
        ctx(&self.c).reset_transform().unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * alpha);
        ctx(&self.c).set_fill_style(&color);
        ctx(&self.c).fill_rect(
            0.0,
            0.0,
            num(&get(&js(ctx(&self.c).canvas().unwrap_throw()), "width")),
            num(&get(&js(ctx(&self.c).canvas().unwrap_throw()), "height")),
        );
        ctx(&self.c).restore();
    }
    fn back(&self, f: J) {
        let source = f.clone();
        let s = get(&source, "s");
        let fraction = scalar(&source, "fraction");
        let t = scalar(&source, "t");
        for entry in items(&get(&f, "casts")) {
            let a: J = entry;
            self.cast(f.clone(), a.clone());
        }
        let eclipse_caster: J = items(&get(&f, "actors"))
            .find(|item| {
                let source = item.clone();
                let e = get(&source, "e");
                (scalar(&e, "move") == (crate::attack::ECLIPSE as f64)) && crate::flag(&e, "tell")
            })
            .unwrap_or(J::UNDEFINED);
        if eclipse_caster.is_truthy() {
            let e = get(&eclipse_caster, "e");
            let strength: f64 = crate::combat_fx::clamp(
                1.0 - ((scalar(&e, "tell") - fraction) / scalar(&e, "windup")),
            );
            self.tint(js("#1d071d"), sin(PI * strength) * 0.41);
            let flight: f64 = spell_flight(scalar(&e, "move"), scalar(&e, "tell") - fraction);
            let spin: f64 = if self.reduced {
                0.0
            } else {
                (strength * scalar(&e, "windup")) / (crate::FPS as f64)
            };
            let swell: f64 = crate::combat_fx::ease(strength * 2.4);
            if !truth(flight) {
                self.rune(0.12, 0.0, 0.59 * swell, ember(), spin, J::UNDEFINED);
            }
            self.eclipse(
                0.12,
                (-2.24) + (1.71 * pow(flight, 2.0)),
                (0.48 - (0.21 * flight)) * swell,
                spin * 1.35,
                flight,
            );
        }
        let left: f64 = {
            let lhs = {
                let lhs = scalar(&s, "fury");
                if !truth(lhs) {
                    scalar(&s, "frost")
                } else {
                    lhs
                }
            };
            if !truth(lhs) {
                scalar(&s, "storm")
            } else {
                lhs
            }
        };
        if !truth(left) {
            return;
        }
        // Tick progress survives checkpoint restore. No separate canvas timer.
        let duration: f64 = if crate::flag(&s, "fury") {
            150.0
        } else if crate::flag(&s, "frost") {
            90.0
        } else {
            120.0
        };
        let age: f64 = ((duration - left) + fraction) / (crate::FPS as f64);
        let clock: f64 = if self.reduced { 0.0 } else { t };
        let alpha: f64 = crate::combat_fx::clamp((left - fraction) / 6.0);
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(alpha);
        if crate::flag(&s, "fury") {
            self.blood(f.clone(), age, clock);
        } else {
            self.tint(
                if crate::flag(&s, "frost") {
                    js("#003774")
                } else {
                    js("#001247")
                },
                crate::combat_fx::ease(age * 5.0) * (if self.reduced { 0.07 } else { 0.15 }),
            );
            if crate::flag(&s, "frost") {
                self.winter(f.clone(), age, clock);
            } else {
                self.sky(f.clone(), age, clock);
            }
        }
        ctx(&self.c).restore();
    }
    // Each linked enemy falls three ticks after the previous one. The
    // ruptured binding follows the actual order of hits, including a wall
    // whose captain is the last to fall.
    fn sever(&self, f: J, index: f64, age: f64) {
        let m: J = lookup(&get(&f, "marks"), js(index));
        for j in steps_from(index - 1.0, 0.0, -1.0, true) {
            let before: J = lookup(&get(&f, "marks"), js(j));
            if (scalar(&m, "tick") - scalar(&before, "tick")) > 0.16 {
                return;
            }
            if scalar(&before, "kind") != (crate::fx::ROUT as f64) {
                continue;
            }
            if scalar(&before, "id") == scalar(&m, "id") {
                return;
            }
            let x = scalar(&m, "x") * scalar(&f, "ratio");
            let y = scalar(&m, "y");
            let dx: f64 = (scalar(&before, "x") - scalar(&m, "x")) * scalar(&f, "ratio");
            let dy = scalar(&before, "y") - y;
            let stretch: f64 = hypot(dx, dy);
            if (stretch < 0.12) || (stretch > 2.9) {
                return;
            }
            let progress: f64 = age / 0.236;
            let strength: f64 = 1.0 - progress;
            let col: J = if get(&m, "attack") == js(crate::attack::WALL as f64) {
                frost()
            } else if get(&m, "attack") == js(crate::attack::RITUAL as f64) {
                purple()
            } else {
                gold()
            };
            ctx(&self.c).save();
            ctx(&self.c).translate(x, y).unwrap_throw();
            ctx(&self.c).rotate(atan2(dy, dx)).unwrap_throw();
            ctx(&self.c).set_global_alpha(strength);
            ctx(&self.c)
                .set_global_composite_operation("screen")
                .unwrap_throw();
            for side in steps_from(-1.0, 1.0, 2.0, true) {
                let p = js(Path2d::new().unwrap_throw());
                as_path(&p).move_to((stretch * 0.11) * progress, 0.0);
                as_path(&p).quadratic_curve_to(
                    stretch * 0.38,
                    side * (0.11 + (0.48 * progress)),
                    stretch * (1.0 - (progress * 0.61)),
                    0.0,
                );
                invoke(
                    &self.line,
                    &[
                        p.clone(),
                        concat(col.clone(), js("63")),
                        js(0.089 * strength),
                    ],
                );
                invoke(&self.line, &[p.clone(), pearl(), js(0.019 * strength)]);
                let delta: f64 = side * (0.071 + (progress * 0.48));
                invoke(
                    &self.star,
                    &[
                        js(stretch * 0.47),
                        js(delta),
                        js(0.086 * strength),
                        pearl(),
                        js((progress * side) * 2.0),
                    ],
                );
            }
            ctx(&self.c).restore();
            return;
        }
    }
    fn front(&self, f: J) {
        let source = f.clone();
        let s = get(&source, "s");
        let t = scalar(&source, "t");
        let marks = get(&source, "marks");
        let actors = get(&source, "actors");
        ctx(&self.c).save();
        ctx(&self.c).set_line_join("round");
        ctx(&self.c).set_line_cap("round");
        if crate::flag(&s, "frost") {
            let opacity: f64 = crate::combat_fx::clamp(scalar(&s, "frost") / 9.0)
                * crate::combat_fx::clamp((90.0 - scalar(&s, "frost")) / 7.0);
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (opacity * 0.36));
            for entry in items(&actors) {
                let source = entry;
                let p = get(&source, "p");
                let e = get(&source, "e");
                if scalar(&e, "x") > 665.0 {
                    continue;
                }
                self.crystal(
                    scalar(&p, "x") - (0.14 * scalar(&p, "size")),
                    scalar(&p, "y") - (0.29 * scalar(&p, "size")),
                    scalar(&p, "size") * 0.31,
                    -0.22,
                    js(0.52),
                );
                self.crystal(
                    scalar(&p, "x") + (0.19 * scalar(&p, "size")),
                    scalar(&p, "y") - (0.21 * scalar(&p, "size")),
                    scalar(&p, "size") * 0.24,
                    0.24,
                    js(0.57),
                );
                let shimmer = pow(
                    f64::max(0.0, sin((t * 7.0) + (scalar(&e, "id") * 1.36))),
                    9.0,
                );
                if (!self.reduced) && (shimmer > 0.01) {
                    let gx = scalar(&p, "x") - (0.116 * scalar(&p, "size"));
                    let gy = scalar(&p, "y") - (0.29 * scalar(&p, "size"));
                    invoke(
                        &self.star,
                        &[js(gx), js(gy), js(0.19 * shimmer), js("#efffff"), js(t)],
                    );
                    invoke(&self.glow, &[js(gx), js(gy), js(0.22 * shimmer), frost()]);
                }
            }
            ctx(&self.c).restore();
        }
        let mut previous: J = J::UNDEFINED;
        let mut swing: f64 = -1.0;
        let fury_start: f64 =
            ((scalar(&s, "tick") + scalar(&s, "fury")) - 150.0) / (crate::FPS as f64);
        for i in steps_from(scalar(&marks, "length") - 1.0, 0.0, -1.0, true) {
            let m: J = lookup(&marks, js(i));
            let age: f64 = t - scalar(&m, "start");
            if (t < scalar(&m, "tick")) || (age > 0.54) {
                continue;
            }
            if ((((scalar(&m, "kind") == (crate::fx::ROUT as f64))
                && (scalar(&m, "target") < 0.0))
                && (!self.reduced))
                && (age >= 0.0))
                && (age < 0.236)
            {
                self.sever(f.clone(), i, age);
            }
            if (scalar(&m, "kind") == (crate::fx::STAR as f64)) && (age < 0.32) {
                self.thunder(
                    f.clone(),
                    m.clone(),
                    age,
                    if get(&previous, "tick") == get(&m, "tick") {
                        previous.clone()
                    } else {
                        J::UNDEFINED
                    },
                );
                previous = m.clone();
            } else if scalar(&m, "kind") == (crate::fx::SHATTER as f64) {
                if age < 0.0 {
                    let target = scalar(&m, "x") * scalar(&f, "ratio");
                    invoke(&self.glow, &[js(target), get(&m, "y"), js(0.37), frost()]);
                    invoke(
                        &self.star,
                        &[js(target), get(&m, "y"), js(0.19), pearl(), js(0.27)],
                    );
                } else {
                    self.shatter(f.clone(), m.clone(), age);
                }
            } else {
                if (((((crate::flag(&s, "fury") && (scalar(&m, "tick") >= fury_start))
                    && (age >= 0.0))
                    && (age < 0.34))
                    && (scalar(&m, "tick") != swing))
                    && crate::flag(&m, "damage"))
                    && (((scalar(&m, "kind") == (crate::fx::CUT as f64))
                        || (scalar(&m, "kind") == (crate::fx::FINISH as f64)))
                        || (scalar(&m, "kind") == (crate::fx::RIPOSTE as f64)))
                {
                    self.drain(f.clone(), m.clone(), age);
                    swing = scalar(&m, "tick");
                }
            }
            if ((((scalar(&m, "kind") == (crate::fx::HIT as f64)) && (age >= 0.0)) && (age < 0.23))
                && crate::flag(&m, "attack"))
                && (scalar(&m, "attack") >= (crate::attack::SNIPE as f64))
            {
                let a: f64 = age / 0.23;
                ctx(&self.c).save();
                ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (1.0 - a));
                if ((scalar(&m, "attack") == (crate::attack::TOLL as f64))
                    || (scalar(&m, "attack") == (crate::attack::ECLIPSE as f64)))
                    || (scalar(&m, "attack") == (crate::attack::MIRROR as f64))
                {
                    let color: J = if scalar(&m, "attack") == (crate::attack::TOLL as f64) {
                        gold()
                    } else if scalar(&m, "attack") == (crate::attack::MIRROR as f64) {
                        crimson()
                    } else {
                        ember()
                    };
                    self.reflect(0.0, 1.1, 0.78, color.clone());
                    self.sparks(0.0, -0.42, 0.94, a, color.clone());
                    self.sparks(0.0, 0.0, 0.78, a + 0.31, color.clone());
                    invoke(&self.glow, &[js(0.1), js(-0.45), js(0.51), color.clone()]);
                    if scalar(&m, "attack") == (crate::attack::TOLL as f64) {
                        invoke(
                            &self.ring,
                            &[
                                js(0.0),
                                js(-0.51),
                                js(0.27 + (0.64 * crate::combat_fx::ease(a))),
                                pearl(),
                                js(0.043 * (1.0 - a)),
                            ],
                        );
                    }
                } else if scalar(&m, "attack") == (crate::attack::BLINK as f64) {
                    self.split(0.02, -0.47, 0.61, a - 0.95, purple());
                } else {
                    if scalar(&m, "attack") == (crate::attack::ROOTS as f64) {
                        self.rose(0.04, -0.33, 0.31 * crate::combat_fx::ease(a * 3.0), a);
                    } else {
                        if scalar(&m, "attack") == (crate::attack::BLIZZARD as f64) {
                            self.shatter(
                                f.clone(),
                                {
                                    let record = object();
                                    extend(&record, &m);
                                    put(&record, "x", js(0.0));
                                    put(&record, "y", js(-0.49));
                                    record
                                },
                                age,
                            );
                        }
                    }
                }
                ctx(&self.c).restore();
            }
        }
        ctx(&self.c).restore();
    }
    fn warnings(&self, f: J) {
        ctx(&self.c).save();
        ctx(&self.c).set_line_join(&text(&{
            ctx(&self.c).set_line_cap("round");
            get(&self.c, "lineCap")
        }));
        for entry in items(&get(&f, "actors")) {
            let source = entry;
            let e = get(&source, "e");
            let p = get(&source, "p");
            if (scalar(&e, "move") >= (crate::attack::SNIPE as f64)) && crate::flag(&e, "tell") {
                self.hostile(e.clone(), p.clone(), scalar(&f, "fraction"));
            }
        }
        ctx(&self.c).restore();
    }
}

#[wasm_bindgen(js_name=overlays)]
pub fn overlays(c: &Context, v: J, reduced: bool) -> J {
    let mut instance = Overlays::default();
    instance.c = c.clone().into();
    instance.v = v;
    instance.reduced = reduced;
    let source = instance.v.clone();
    instance.line = get(&source, "line");
    instance.glow = get(&source, "glow");
    instance.star = get(&source, "star");
    instance.ellipse = get(&source, "ellipse");
    instance.ring = get(&source, "ring");
    instance.brush = get(&source, "brush");
    instance.crescent = get(&source, "crescent");
    instance.shard = js(Path2d::new_with_path_string(
        "M0 0L-.48 .31L-.28 .93L0 1L.39 .88L.54 .32Z",
    )
    .unwrap_throw());
    instance.facet =
        js(Path2d::new_with_path_string("M0 0L-.48 .31L-.28 .93L.12 .42Z").unwrap_throw());
    instance.glint =
        js(Path2d::new_with_path_string("M0 0L.12 .42L0 1L.31 .4L.54 .32Z").unwrap_throw());
    // Freeze, shatter and Wyrm breath share a single translucent ice prism.
    // Bake the sharp internal reflection and refraction once, at full size.
    instance.ice = canvas();
    put(&instance.ice, "width", 144.0);
    put(&instance.ice, "height", 256.0);
    instance.g = context(&instance.ice);
    ctx(&instance.g).translate(72.0, 5.0).unwrap_throw();
    ctx(&instance.g).scale(112.0, 246.0).unwrap_throw();
    instance.glass = js(ctx(&instance.g).create_linear_gradient(-0.18, 0.0, 0.15, 1.0));
    gradient(&instance.glass)
        .add_color_stop(0.0_f32, "#eaffff")
        .unwrap_throw();
    gradient(&instance.glass)
        .add_color_stop(0.32_f32, "#4bbcf4e0")
        .unwrap_throw();
    gradient(&instance.glass)
        .add_color_stop(0.38_f32, "#175899ea")
        .unwrap_throw();
    gradient(&instance.glass)
        .add_color_stop(0.79_f32, "#183d71c0")
        .unwrap_throw();
    gradient(&instance.glass)
        .add_color_stop(1.0_f32, "#81fff9aa")
        .unwrap_throw();
    ctx(&instance.g).set_fill_style(&instance.glass);
    ctx(&instance.g).fill_with_path_2d(as_path(&instance.shard));
    instance.surface = js(ctx(&instance.g).create_linear_gradient(-0.45, 0.1, 0.08, 0.73));
    gradient(&instance.surface)
        .add_color_stop(0.0_f32, "#ffffff")
        .unwrap_throw();
    gradient(&instance.surface)
        .add_color_stop(0.42_f32, "#50ffffb3")
        .unwrap_throw();
    gradient(&instance.surface)
        .add_color_stop(0.45_f32, "#d4fdff")
        .unwrap_throw();
    gradient(&instance.surface)
        .add_color_stop(0.51_f32, "#39b1fcac")
        .unwrap_throw();
    gradient(&instance.surface)
        .add_color_stop(1.0_f32, "#165eab99")
        .unwrap_throw();
    ctx(&instance.g).set_fill_style(&instance.surface);
    ctx(&instance.g).fill_with_path_2d(as_path(&instance.facet));
    ctx(&instance.g).set_fill_style_str("#d4fbffca");
    ctx(&instance.g).fill_with_path_2d(as_path(&instance.glint));
    ctx(&instance.g).set_line_width(0.026);
    ctx(&instance.g).set_stroke_style_str("#ebffffd0");
    ctx(&instance.g).stroke_with_path(as_path(&instance.shard));
    ctx(&instance.g).set_line_width(0.015);
    ctx(&instance.g).stroke_with_path(as_path(&instance.glint));
    // Bake the eclipse, including the broken dry-brush halo. The dark disc
    // occludes the scenery while the open gaps between bristles let it show.
    instance.moon = canvas();
    put(&instance.moon, "width", {
        put(&instance.moon, "height", 448.0);
        scalar(&instance.moon, "height")
    });
    instance.lunar = context(&instance.moon);
    ctx(&instance.lunar).translate(224.0, 224.0).unwrap_throw();
    ctx(&instance.lunar).scale(160.0, 160.0).unwrap_throw();
    for i in 0..38 {
        let i = f64::from(i);
        let start: f64 = TAU * frac(i * 0.618);
        let radius: f64 = 1.0 + (0.2 * frac(i * 0.391));
        ctx(&instance.lunar).begin_path();
        ctx(&instance.lunar)
            .arc(
                0.035 * cos(i),
                0.047 * sin(i),
                radius,
                start,
                (start + 0.18) + (1.83 * frac(i * 0.73)),
            )
            .unwrap_throw();
        ctx(&instance.lunar).set_stroke_style(
            &(if truth(i % 5.0) {
                js("#1c0c20da")
            } else {
                js("#710920ba")
            }),
        );
        ctx(&instance.lunar).set_line_width(if truth(i % 4.0) {
            0.012 + (0.024 * frac(i * 0.31))
        } else {
            0.12
        });
        ctx(&instance.lunar).stroke();
        let r: f64 = radius + (0.16 * frac(i * 0.83));
        let drop: f64 = 0.011 + (0.019 * frac(i * 0.291));
        ctx(&instance.lunar).begin_path();
        ctx(&instance.lunar)
            .ellipse(
                r * cos(start),
                r * sin(start),
                drop,
                drop * 1.73,
                start,
                0.0,
                TAU,
            )
            .unwrap_throw();
        ctx(&instance.lunar).set_fill_style(
            &(if truth(i % 3.0) {
                js("#200d20bd")
            } else {
                js("#bc0b33")
            }),
        );
        ctx(&instance.lunar).fill();
    }
    instance.halo = js(ctx(&instance.lunar)
        .create_radial_gradient(0.0, 0.0, 0.94, 0.0, 0.0, 1.4)
        .unwrap_throw());
    gradient(&instance.halo)
        .add_color_stop(0.0_f32, "#ff1535ee")
        .unwrap_throw();
    gradient(&instance.halo)
        .add_color_stop(0.33_f32, "#ef002c4a")
        .unwrap_throw();
    gradient(&instance.halo)
        .add_color_stop(1.0_f32, "#ef002c00")
        .unwrap_throw();
    ctx(&instance.lunar).set_fill_style(&instance.halo);
    ctx(&instance.lunar).fill_rect(-1.4, -1.4, 2.8, 2.8);
    instance.disc = js(Path2d::new().unwrap_throw());
    as_path(&instance.disc)
        .arc(0.0, 0.0, 1.0, 0.0, TAU)
        .unwrap_throw();
    ctx(&instance.lunar).clip_with_path_2d(as_path(&instance.disc));
    instance.umbra = js(ctx(&instance.lunar)
        .create_radial_gradient(0.26, -0.21, 0.0, 0.26, -0.21, 1.34)
        .unwrap_throw());
    gradient(&instance.umbra)
        .add_color_stop(0.0_f32, "#160f20")
        .unwrap_throw();
    gradient(&instance.umbra)
        .add_color_stop(0.57_f32, "#370e25")
        .unwrap_throw();
    gradient(&instance.umbra)
        .add_color_stop(0.72_f32, "#7c0d29")
        .unwrap_throw();
    gradient(&instance.umbra)
        .add_color_stop(0.743_f32, "#a50c2a")
        .unwrap_throw();
    gradient(&instance.umbra)
        .add_color_stop(0.75_f32, "#ff3d32")
        .unwrap_throw();
    gradient(&instance.umbra)
        .add_color_stop(0.83_f32, "#ef0929")
        .unwrap_throw();
    gradient(&instance.umbra)
        .add_color_stop(1.0_f32, "#ff8752")
        .unwrap_throw();
    ctx(&instance.lunar).set_fill_style(&instance.umbra);
    ctx(&instance.lunar).fill_rect(-1.0, -1.0, 2.0, 2.0);
    for i in 0..24 {
        let i = f64::from(i);
        let x = sin(i * 34.31) - 0.52;
        let y: f64 = (1.74 * frac(i * 0.347)) - 0.79;
        let w: f64 = 0.35 + (0.91 * frac(i * 0.61));
        ctx(&instance.lunar).set_fill_style(
            &(if truth(i % 3.0) {
                js("#ec425333")
            } else {
                js("#18092165")
            }),
        );
        ctx(&instance.lunar).begin_path();
        ctx(&instance.lunar).move_to(x, y);
        ctx(&instance.lunar).bezier_curve_to(
            x + (w * 0.6),
            y - 0.26,
            x + (w * 0.34),
            y + 0.12,
            x + w,
            y - 0.19,
        );
        ctx(&instance.lunar).quadratic_curve_to(x + (w * 0.58), y + 0.06, x, y);
        ctx(&instance.lunar).fill();
    }
    ctx(&instance.lunar).set_stroke_style_str("#ff5a48");
    ctx(&instance.lunar).set_line_width(0.047);
    ctx(&instance.lunar).stroke_with_path(as_path(&instance.disc));
    instance.blade =
        js(Path2d::new_with_path_string("M0 -1 Q1.18 0 -.25 1 Q.68 .05 0 -1").unwrap_throw());
    instance.arrow =
        js(Path2d::new_with_path_string("M0 0L-.28 -.09L-.2 0L-.28 .09Z").unwrap_throw());
    instance.petal =
        js(Path2d::new_with_path_string("M0 0Q-.76 -.48 .12 -1 Q.68 -.53 0 0").unwrap_throw());
    instance.seal = js(Path2d::new().unwrap_throw());
    for i in 0..12 {
        let i = f64::from(i);
        let a: f64 = (i * PI) / 6.0;
        as_path(&instance.seal).move_to(0.9 * cos(a), 0.9 * sin(a));
        as_path(&instance.seal).line_to(cos(a), sin(a));
        if (i % 2.0) == 0.0 {
            as_path(&instance.seal).move_to(0.78 * cos(a), 0.78 * sin(a));
            as_path(&instance.seal).line_to(0.6 * cos(a + 0.39), 0.6 * sin(a + 0.39));
            as_path(&instance.seal).line_to(0.78 * cos(a + (PI / 3.0)), 0.78 * sin(a + (PI / 3.0)));
            as_path(&instance.seal)
                .arc(0.0, 0.0, 0.9, a + 0.08, a + 0.77)
                .unwrap_throw();
        }
    }
    // The leading lip stays at x=0 in wave space so it crosses each
    // target on tideTime, regardless of the height of the crest.
    instance.breaker = js(Path2d::new_with_path_string(concat!(
        "M-1.54 0 Q-.84 -.03 -.57 -.68 Q-.38 -1.16 -.04 -.94 L0 -.8 Q-.2 -.94 -.19 -.71 ",
        "Q-.17 -.54 -.04 -.53 Q-.4 -.31 -.03 0Z",
    ))
    .unwrap_throw());
    instance.foam = js(Path2d::new_with_path_string(concat!(
        "M-1.26 -.04 Q-.86 -.16 -.58 -.73 Q-.38 -1.15 -.04 -.94 L0 -.8 Q-.08 -.91 -.16 ",
        "-.86 L-.1 -.81 Q-.23 -.87 -.23 -.72 L-.28 -.81 Q-.35 -.71 -.3 -.63 L-.37 -.72 ",
        "Q-.66 -.12 -1.26 -.04Z",
    ))
    .unwrap_throw());
    instance.curl = js(Path2d::new_with_path_string(concat!(
        "M-1.02 -.03 Q-.5 -.27 -.38 -.66 Q-.46 -.13 -1.02 -.03 M-.72 -.04 Q-.36 -.12 -.31 ",
        "-.43 Q-.29 -.11 -.72 -.04",
    ))
    .unwrap_throw());
    instance.ivory = instance.lacquer(true);
    instance.carmine = instance.lacquer(false);
    instance.corona = instance.plate(|b: J| {
        // Thin filaments and larger loops share an angular turbulence field.
        let grad = js(ctx(&b)
            .create_radial_gradient(0.0, 0.0, 0.01, 0.0, 0.0, 1.46)
            .unwrap_throw());
        for entry in items(&array(&[
            array(&[js(0.0), js("#1c092686")]),
            array(&[js(0.35), js("#340c24d1")]),
            array(&[js(0.49), js("#871426")]),
            array(&[js(0.53), js("#ff5100")]),
            array(&[js(0.55), pearl()]),
            array(&[js(0.59), js("#ffbd28")]),
            array(&[js(0.64), js("#e13a00b6")]),
            array(&[js(1.0), js("#f8002000")]),
        ])) {
            let source = entry;
            let p = num(&lookup(&source, js(0.0)));
            let col: J = lookup(&source, js(1.0));
            gradient(&grad)
                .add_color_stop(p as f32, &text(&col))
                .unwrap_throw();
        }
        ctx(&b).set_fill_style(&grad);
        ctx(&b).fill_rect(-1.5, -1.5, 3.0, 3.0);
        ctx(&b)
            .set_global_composite_operation("lighter")
            .unwrap_throw();
        for i in 0..420 {
            let i = f64::from(i);
            let a: f64 = (i * TAU) / 420.0;
            let h: f64 = (0.07 + (0.22 * frac(i * 3.731)))
                + (0.36 * pow(0.5 + (0.5 * sin((11.0 * a) + cos(a * 21.0))), 3.0));
            ctx(&b).rotate(TAU / 420.0).unwrap_throw();
            ctx(&b).begin_path();
            ctx(&b).move_to(0.73, 0.0);
            ctx(&b).quadratic_curve_to(0.86 + h, -0.09, 0.83 + h, h * 0.37);
            ctx(&b).quadratic_curve_to(0.78 + (h * 0.5), -0.025, 0.8, 0.028);
            ctx(&b).set_fill_style(
                &(if truth(i % 5.0) {
                    js("#ff3e082d")
                } else {
                    js("#ffb82465")
                }),
            );
            ctx(&b).fill();
        }
    });
    instance.knell = instance.plate(|b: J| {
        // Side-on resonator. The interior falls away to patinated bronze.
        let metal = js(ctx(&b).create_linear_gradient(0.0, -1.14, 0.0, 1.14));
        let bands: J = array(&[
            js("#ffce66"),
            js("#854131"),
            js("#fff6ba"),
            js("#8a552f"),
            js("#321729"),
            js("#ffb032"),
            js("#fffddc"),
            js("#9d4315"),
            js("#360f22"),
            js("#ff9d23"),
        ]);
        for (index, item) in items(&bands).enumerate() {
            {
                let color: J = item;
                let i = num(&js(index as f64));
                gradient(&metal)
                    .add_color_stop((i / (scalar(&bands, "length") - 1.0)) as f32, &text(&color))
                    .unwrap_throw()
            };
        }
        for i in 0..2 {
            let i = f64::from(i);
            ctx(&b).begin_path();
            ctx(&b)
                .ellipse(
                    if truth(i) { 0.02 } else { 0.14 },
                    0.0,
                    0.42,
                    1.0,
                    0.0,
                    0.0,
                    TAU,
                )
                .unwrap_throw();
            ctx(&b).set_line_width(0.17);
            ctx(&b).set_stroke_style(
                &(if truth(i) {
                    metal.clone()
                } else {
                    js("#6c301a")
                }),
            );
            ctx(&b).stroke();
            ctx(&b).set_line_width(0.03);
            ctx(&b).set_stroke_style(&pearl());
            ctx(&b).stroke();
        }
        for j in 0..24 {
            let j = f64::from(j);
            let a: f64 = ((j + 0.5) * TAU) / 24.0;
            let x: f64 = (0.42 * cos(a)) + 0.02;
            let y = sin(a);
            ctx(&b).begin_path();
            ctx(&b)
                .ellipse(x, y, 0.044, 0.079, atan2(0.42 * sin(a), cos(a)), 0.0, TAU)
                .unwrap_throw();
            ctx(&b).set_fill_style_str("#56222a");
            ctx(&b).fill();
            ctx(&b).set_stroke_style_str("#ffda81");
            ctx(&b).set_line_width(0.018);
            ctx(&b).stroke();
        }
    });
    instance.flame = instance.wake(ember());
    instance.stardust = instance.wake(js("#459eff"));
    instance.light = instance.wake(gold());
    instance.silk = instance.wake(js("#f72263"));
    instance.smoke = instance.wake(js("#955cff"));
    let state = Rc::new(instance);
    let api = object();
    put(&api, "back", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: J| instance.back(arg0)) as Box<dyn Fn(J)>)
            .into_js_value()
    });
    put(&api, "front", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: J| instance.front(arg0)) as Box<dyn Fn(J)>)
            .into_js_value()
    });
    put(&api, "warnings", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: J| instance.warnings(arg0)) as Box<dyn Fn(J)>)
            .into_js_value()
    });
    api
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn moon_opens_from_zero_at_every_pulse_phase() {
        for i in 0..1000 {
            let clock = i as f64 / 100.0;
            assert_eq!(moon_radius(0.0, clock), 0.0);
            assert!(moon_radius(0.001, clock) > 0.0);
            assert!(moon_radius(1.0, clock) > 0.4);
        }
    }
    #[test]
    fn projectile_arrives_on_the_last_tell_tick() {
        for (kind, span) in (13..=23).zip([13, 13, 23, 27, 9, 23, 21, 20, 21, 24, 17]) {
            let flight = |left| spell_flight(kind as f64, left);
            let ticks = span as f64;
            assert_eq!(flight(ticks + 1.0), 0.0);
            assert_eq!(flight(ticks), 0.0);
            assert_eq!(flight(ticks / 2.0), 0.5);
            assert!(flight(0.05) < 1.0);
            assert_eq!(flight(0.0), 1.0);
        }
    }
}
