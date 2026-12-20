//! Ground projection, paving, shadows and atmosphere.
#![allow(clippy::approx_constant, deprecated)]
use crate::canvas::*;

#[wasm_bindgen(js_name=snowStage)]
pub fn snow_stage(area: f64) -> bool {
    ((area == 2.0) || (area == 5.0)) || (area == 6.0)
}

// Match modelStage's orthographic view for both casts and sole contacts.
#[wasm_bindgen(js_name=stagePitch)]
pub fn pitch() -> f64 {
    sin((14.0 * PI) / 180.0)
}

#[wasm_bindgen(js_name=stageRise)]
pub fn rise() -> f64 {
    cos((14.0 * PI) / 180.0)
}

// Paint only the scenery. Rig exposure is handled by the same envelope
// in stage-light, leaving the blade, warning marks and HUD at full value.
#[wasm_bindgen(js_name=signatureShade)]
pub fn signature_shade(c: &Context, tint: J, strength: f64) {
    if strength <= 0.0 {
        return;
    }
    c.save();
    c.reset_transform().unwrap_throw();
    c.set_fill_style(&tint);
    c.set_global_alpha(c.global_alpha() * strength);
    c.fill_rect(
        0.0,
        0.0,
        num(&get(&js(c.canvas().unwrap_throw()), "width")),
        num(&get(&js(c.canvas().unwrap_throw()), "height")),
    );
    c.restore();
}

#[wasm_bindgen(js_name=dustBank)]
pub fn dust_bank() -> J {
    js(Path2d::new_with_path_string(concat!(
        "M0 0Q.39 -.06 .6 -.49Q.65 -.63 .75 -.49C.86 -1.05 1.29 -.76 .97 -.37Q1.22 -.13 ",
        "1.46 -.23Q1.14 .15 0 0",
    ))
    .unwrap_throw())
}

// Local road coordinates. The bank rolls out first, then caught leaves
// flutter down on different arcs as the pressure front loses speed.
#[derive(Default)]
struct RoadDebris {
    c: J,
    dust: J,
    maple: J,
    vein: J,
}

impl RoadDebris {
    fn render(&self, u: f64, side: f64, seed: f64) {
        let front: f64 = 1.0 - pow(1.0 - u, 3.0);
        for i in 0..6 {
            let i = f64::from(i);
            let j: f64 = seed + i;
            let dir: f64 = if truth(side) && truth(i % 3.0) {
                side
            } else if truth(i % 2.0) {
                1.0
            } else {
                -1.0
            };
            let reach: f64 = 0.64 + (0.24 * sin(j * 17.0));
            if (i < 4.0) && (u < 0.68) {
                ctx(&self.c).save();
                ctx(&self.c).set_global_alpha(
                    ctx(&self.c).global_alpha() * (0.61 * pow(1.0 - (u / 0.68), 2.0)),
                );
                ctx(&self.c)
                    .translate((dir * front) * reach, 0.04 * cos(j * 4.0))
                    .unwrap_throw();
                ctx(&self.c)
                    .scale(
                        dir * (0.13 + (front * 0.39)),
                        0.04 + ((front * 0.24) * reach),
                    )
                    .unwrap_throw();
                ctx(&self.c).set_fill_style(
                    &(if truth(i % 2.0) {
                        js("#ffe0b9")
                    } else {
                        js("#c18d72")
                    }),
                );
                ctx(&self.c).fill_with_path_2d(as_path(&self.dust));
                ctx(&self.c).restore();
            }
            let flight = sin(PI * u);
            let turn: f64 = (j * 3.1) + ((dir * u) * 8.0);
            let x: f64 = (dir * (0.09 + ((front * reach) * 1.34))) + ((0.11 * flight) * sin(turn));
            let z: f64 = 0.08 * cos(j * 7.0);
            let h: f64 = flight * ((0.32 + (0.18 * cos(5.0 * j))) + (0.06 * cos(turn)));
            let r: f64 = 0.041 + (0.012 * sin(j));
            ctx(&self.c).save();
            ctx(&self.c).translate(x, z).unwrap_throw();
            ctx(&self.c).set_fill_style_str("#27152965");
            ctx(&self.c).fill_rect(-r, 0.0, 2.0 * r, 0.012);
            ctx(&self.c).translate(0.0, -h).unwrap_throw();
            ctx(&self.c).rotate(turn).unwrap_throw();
            ctx(&self.c)
                .scale(r, r * (0.58 + (0.42 * sin(turn * 1.4))))
                .unwrap_throw();
            ctx(&self.c).set_fill_style(
                &(if truth(i % 3.0) {
                    js("#e34617")
                } else {
                    js("#ff991d")
                }),
            );
            ctx(&self.c).set_stroke_style_str("#6e1920");
            ctx(&self.c).set_line_width(0.17);
            ctx(&self.c).stroke_with_path(as_path(&self.maple));
            ctx(&self.c).fill_with_path_2d(as_path(&self.maple));
            ctx(&self.c).set_fill_style_str("#ffe39a");
            ctx(&self.c).fill_with_path_2d(as_path(&self.vein));
            ctx(&self.c).restore();
        }
    }
}

#[wasm_bindgen(js_name=roadDebris)]
pub fn road_debris(c: &Context) -> J {
    let mut instance = RoadDebris::default();
    instance.c = c.clone().into();
    instance.dust = dust_bank();
    instance.maple = js(Path2d::new_with_path_string(concat!(
        "M0 .51 L-.76 .64 -.6 .36 -1 -.04 -.59 -.03 -.64 -.46 -.26 -.23 L-.32 -.82 -.13 ",
        "-.67 0 -1.19 .17 -.66 .36 -.8 .25 -.22 L.68 -.5 .57 -.05 1 -.1 .63 .34 .79 .63 ",
        ".08 .51 .13 1.04 .04 1Z",
    ))
    .unwrap_throw());
    instance.vein = js(Path2d::new_with_path_string(
        "M.03 .54 L-.06 .18 -.52 -.01 -.07 .08 0 -.81 .07 .14 .51 .01 .07 .27Z",
    )
    .unwrap_throw());
    let state = Rc::new(instance);
    {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: f64, arg1: f64, arg2: f64| {
            instance.render(arg0, arg1, arg2)
        }) as Box<dyn Fn(f64, f64, f64)>)
        .into_js_value()
    }
}

// Source pixels in terrain.paving's 1624px repeat, after the 40px crop.
// Each row records its back edge and the ends of the sloping joints.
pub(crate) fn courses() -> J {
    fn init() -> J {
        array(&[
            array(&[
                js(160.0),
                array(&[
                    js(88.0),
                    js(229.0),
                    js(403.0),
                    js(619.0),
                    js(688.0),
                    js(864.0),
                    js(1040.0),
                    js(1195.0),
                    js(1350.0),
                    js(1552.0),
                ]),
            ]),
            array(&[
                js(178.0),
                array(&[
                    js(83.0),
                    js(215.0),
                    js(389.0),
                    js(564.0),
                    js(723.0),
                    js(861.0),
                    js(990.0),
                    js(1114.0),
                    js(1256.0),
                    js(1440.0),
                ]),
            ]),
            array(&[
                js(200.0),
                array(&[
                    js(47.0),
                    js(172.0),
                    js(263.0),
                    js(430.0),
                    js(645.0),
                    js(754.0),
                    js(923.0),
                    js(1066.0),
                    js(1175.0),
                    js(1327.0),
                    js(1561.0),
                ]),
            ]),
            array(&[
                js(226.0),
                array(&[
                    js(28.0),
                    js(211.0),
                    js(365.0),
                    js(522.0),
                    js(719.0),
                    js(867.0),
                    js(1121.0),
                    js(1271.0),
                    js(1489.0),
                ]),
            ]),
            array(&[
                js(259.0),
                array(&[
                    js(70.0),
                    js(292.0),
                    js(611.0),
                    js(912.0),
                    js(1081.0),
                    js(1420.0),
                    js(1610.0),
                ]),
            ]),
            array(&[
                js(301.0),
                array(&[
                    js(103.0),
                    js(389.0),
                    js(552.0),
                    js(715.0),
                    js(889.0),
                    js(954.0),
                    js(1223.0),
                    js(1433.0),
                ]),
            ]),
            array(&[
                js(348.0),
                array(&[
                    js(21.0),
                    js(251.0),
                    js(511.0),
                    js(843.0),
                    js(1098.0),
                    js(1344.0),
                    js(1568.0),
                ]),
            ]),
        ])
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

fn paving_rows(x: f64, y: f64, radius: f64) -> J {
    let pixel: f64 = 5.84 / 1624.0;
    let center: f64 = (((x % 5.84) + 5.84) % 5.84) / pixel;
    let depth = |v: f64| -> f64 { (((v * pixel) - 0.89) - y) / (pitch() * radius) };
    js(items(&courses())
        .enumerate()
        .map(|(index, item)| {
            let source = item;
            let v = num(&lookup(&source, js(0.0)));
            let joints: J = lookup(&source, js(1.0));
            let i = num(&js(index as f64));
            let top: f64 = depth(v);
            let bottom: f64 = depth({
                let lhs = lookup(&lookup(&courses(), js(i + 1.0)), js(0.0));
                if lhs.is_undefined() || lhs.is_null() {
                    400.0
                } else {
                    num(&lhs)
                }
            });
            let seams: J = array(&[]);
            for entry in items(&array(&[js(-1624.0), js(0.0), js(1624.0)])) {
                let repeat = num(&entry);
                for entry in items(&joints) {
                    let u = num(&entry);
                    let start: f64 = (((repeat + u) - center) * pixel) / radius;
                    if start.abs() > 2.6 {
                        continue;
                    }
                    let end: f64 = start + ((((u - 812.0) / 1050.0) * (bottom - top)) * pitch());
                    num(&method(
                        &seams,
                        "push",
                        &[{
                            let record = object();
                            put(&record, "start", js(start));
                            put(&record, "end", js(end));
                            record
                        }],
                    ));
                }
            }
            {
                let record = object();
                put(&record, "top", js(top));
                put(&record, "bottom", js(bottom));
                put(&record, "seams", seams.clone());
                record
            }
        })
        .collect::<js_sys::Array>())
}

// Bake ordinary prints once per material. Each scar and wet patch gets
// its own print, registered to the road under that specific hit.
#[wasm_bindgen(js_name=terracePrint)]
pub fn terrace_print(kind: f64, x: J, y: J, radius: J, seed: J, sky: J, lantern: J) -> J {
    let x = if x.is_undefined() { 0.0 } else { num(&x) };
    let y = if y.is_undefined() { 0.0 } else { num(&y) };
    let radius = if radius.is_undefined() {
        1.0
    } else {
        num(&radius)
    };
    let seed = if seed.is_undefined() { 0.0 } else { num(&seed) };
    let sky = if sky.is_undefined() {
        js("#bcf2ff")
    } else {
        sky
    };
    let lantern = if lantern.is_undefined() {
        js("#ffde98")
    } else {
        lantern
    };
    let layer = || -> J {
        let tile: J = canvas();
        put(&tile, "width", 512.0);
        put(&tile, "height", 144.0);
        let g: J = context(&tile);
        ctx(&g).translate(256.0, 72.0).unwrap_throw();
        ctx(&g).scale(224.0, 224.0 * pitch()).unwrap_throw();
        g.clone()
    };
    let g: J = layer();
    let mut heat: J = J::UNDEFINED;
    let mut fissure: J = J::UNDEFINED;
    let mut reflection: J = J::UNDEFINED;

    let tau: f64 = 2.0 * PI;
    // Local to the bake, so skipped frames never change a fracture or
    // separate the incandescent centerline from the cooling stone.
    let generator = ScarRng::new(seed);
    let roll = || generator.next();
    let stain = |inner: J, rim: J, surface: J| {
        let surface = if surface.is_undefined() {
            g.clone()
        } else {
            surface
        };
        let glow = js(ctx(&surface)
            .create_radial_gradient(0.0, 0.0, 0.0, 0.0, 0.0, 1.1)
            .unwrap_throw());
        gradient(&glow)
            .add_color_stop(0.0_f32, &text(&inner))
            .unwrap_throw();
        gradient(&glow)
            .add_color_stop(0.52_f32, &text(&rim))
            .unwrap_throw();
        gradient(&glow)
            .add_color_stop(1.0_f32, &text(&concat(js(&text(&rim)[..7]), js("00"))))
            .unwrap_throw();
        ctx(&surface).set_fill_style(&glow);
        ctx(&surface).fill_rect(-1.1, -1.1, 2.2, 2.2);
    };
    let edge = |path: J, color: J, size: f64| {
        ctx(&g).set_stroke_style(&color);
        ctx(&g).set_line_width(size);
        ctx(&g).stroke_with_path(as_path(&path));
    };
    let pool = |radius: f64, roughness: f64, steps: f64, phase: J| -> J {
        let phase = if phase.is_undefined() {
            0.0
        } else {
            num(&phase)
        };
        let path = js(Path2d::new().unwrap_throw());
        for i in steps_from(0.0, steps, 1.0, false) {
            let a: f64 = (tau * i) / steps;
            let r: f64 =
                radius + (roughness * (sin((5.0 * a) + phase) + (0.6 * cos((13.0 * a) - phase))));
            as_path(&path).line_to(cos(a) * r, sin(a) * r);
        }
        as_path(&path).close_path();
        path.clone()
    };
    if kind == (crate::fx::DASH as f64) {
        // A loaded heel cuts a wide trough. Loose grit briefly lifts the
        // sole, leaving gaps before the toe scores the last sliver of stone.
        let skid: J = js(Path2d::new_with_path_string(concat!(
            "M-.99 .21L-.92 .06 -.72 .015 -.76 .042 -.39 -.12 -.5 -.041 L-.35 -.071 -.81 .22 ",
            "-.74 .152 -.94 .29Z M-.31 -.11Q-.12 -.21 .16 -.214L.06 -.176 -.34 -.038Z M.19 ",
            "-.2L.34 -.244 .31 -.221Q.63 -.27 1 -.4Q.47 -.19 .19 -.2Z M-.82 .34L-.57 .18 -.61 ",
            ".24 -.15 .034 -.69 .35Z M-.03 .004Q.21 -.1 .55 -.127L.17 -.031Z M-.92 -.024L-.64 ",
            "-.17 -.68 -.126 -.29 -.226 -.76 -.05Z",
        ))
        .unwrap_throw());
        ctx(&g).set_line_join("bevel");
        ctx(&g).translate(0.0, 0.068).unwrap_throw();
        ctx(&g).set_fill_style_str("#ffc68cc4");
        ctx(&g).fill_with_path_2d(as_path(&skid));
        ctx(&g).translate(0.0, -0.068).unwrap_throw();
        edge(skid.clone(), js("#321725b0"), 0.032);
        ctx(&g).set_fill_style_str("#160f1b");
        ctx(&g).fill_with_path_2d(as_path(&skid));
        let friction: J = layer();
        heat = js(ctx(&friction).canvas().unwrap_throw());
        let streak = js(ctx(&friction).create_linear_gradient(-1.0, 0.0, 1.0, 0.0));
        gradient(&streak)
            .add_color_stop(0.0_f32, "#721833")
            .unwrap_throw();
        gradient(&streak)
            .add_color_stop(0.31_f32, "#f03224")
            .unwrap_throw();
        gradient(&streak)
            .add_color_stop(0.73_f32, "#ff8c49")
            .unwrap_throw();
        gradient(&streak)
            .add_color_stop(1.0_f32, "#ff744400")
            .unwrap_throw();
        ctx(&friction).set_fill_style(&streak);
        ctx(&friction).fill_with_path_2d(as_path(&js(Path2d::new_with_path_string(concat!(
            "M-.92 .19L-.74 .083 -.71 .1 -.44 -.046 -.74 .14Z M-.29 -.09L.12 -.205 -.21 -.09Z ",
            "M.32 -.222L.88 -.353 .45 -.23Z M-.69 .29L-.38 .16 -.64 .3Z",
        ))
        .unwrap_throw())));
        for i in 0..48 {
            let i = f64::from(i);
            let u: f64 = (i * 0.618) % 1.0;
            let r: f64 = 0.009 + (0.025 * (1.0 - u));
            let x: f64 = (-0.98) + ((1.86 * u) * u);
            let y: f64 = ((-0.28) * x) + ((0.37 - (0.24 * u)) * sin(i * 13.0));
            ctx(&g).set_fill_style(
                &(if truth(i % 6.0) {
                    js("#23182acf")
                } else {
                    js("#cb9871")
                }),
            );
            ctx(&g).fill_rect(x, y, r * (1.0 + (0.6 * cos(i))), r * 1.6);
        }
    } else if kind == (crate::fx::FURY as f64) {
        let wounds = js(Path2d::new().unwrap_throw());
        let flip: f64 = if roll() < 0.5 { -1.0 } else { 1.0 };
        let tilt: f64 = (44.0 * roll()) - 22.0;
        // Two unequal blade bites. Split one edge into a trailing splinter.
        for entry in items(&array(&[js(-1.0), js(1.0)])) {
            let side = num(&entry);
            let length: f64 = 0.68 + (0.36 * roll());
            let heel: f64 = 0.37 + (0.62 * roll());
            let bend: f64 = side * (0.08 + (0.16 * roll()));
            let cut = js(Path2d::new().unwrap_throw());
            as_path(&cut).move_to(-heel, bend);
            as_path(&cut).quadratic_curve_to(-0.17, (-bend) - 0.07, length, bend * 0.4);
            as_path(&cut).quadratic_curve_to(0.13, ((-bend) * 0.39) + 0.08, -heel, bend);
            if side > 0.0 {
                as_path(&cut).move_to(0.19, 0.0);
                as_path(&cut).line_to(length * 0.78, -bend);
                as_path(&cut).line_to(0.33, 0.0);
            }
            method(
                &wounds,
                "addPath",
                &[
                    cut.clone(),
                    method(
                        &method(&construct("DOMMatrix", &[]), "scale", &[js(flip), js(1.0)]),
                        "rotate",
                        &[js(tilt + (side * (20.0 + (35.0 * roll()))))],
                    ),
                ],
            );
        }
        stain(js("#97001e98"), js("#6c002333"), J::UNDEFINED);
        ctx(&g).set_line_join("bevel");
        edge(wounds.clone(), js("#230a1e"), 0.11);
        edge(wounds.clone(), js("#ac002c"), 0.063);
        ctx(&g).set_fill_style_str("#f72b40");
        ctx(&g).fill_with_path_2d(as_path(&wounds));
        let embers: J = layer();
        heat = js(ctx(&embers).canvas().unwrap_throw());
        ctx(&embers).set_line_join("bevel");
        ctx(&embers).set_stroke_style_str("#ff003f59");
        ctx(&embers).set_line_width(0.17);
        ctx(&embers).stroke_with_path(as_path(&wounds));
        ctx(&embers).set_fill_style_str("#ff773c");
        ctx(&embers).fill_with_path_2d(as_path(&wounds));
        for i in 1..=18 {
            let i = f64::from(i);
            ctx(&g).set_fill_style(
                &(if truth(i % 4.0) {
                    js("#920627")
                } else {
                    js("#ff6d52")
                }),
            );
            ctx(&g).fill_rect(
                0.88 * sin((13.0 * i) + seed),
                0.57 * cos(i + seed),
                0.04 * sin(i),
                0.04,
            );
        }
    } else {
        if (kind == (crate::fx::BOLT as f64)) || (kind == (crate::fx::HIT as f64)) {
            let bolt: bool = kind == (crate::fx::BOLT as f64);
            let rows: J = paving_rows(x, y, radius);
            let row: J = {
                let lhs = items(&rows)
                    .find(|item| {
                        let r: J = item.clone();
                        (scalar(&r, "top") <= 0.0) && (scalar(&r, "bottom") > 0.0)
                    })
                    .unwrap_or(J::UNDEFINED);
                if lhs.is_undefined() || lhs.is_null() {
                    lookup(&rows, js(3.0))
                } else {
                    lhs
                }
            };
            let split = js(Path2d::new().unwrap_throw());
            let branches = js(Path2d::new().unwrap_throw());
            let hot = js(Path2d::new().unwrap_throw());
            let tips = js(Path2d::new().unwrap_throw());
            stain(
                js("#100b18f2"),
                if bolt {
                    js("#29102978")
                } else {
                    js("#38192366")
                },
                J::UNDEFINED,
            );
            // A hooked break follows one bed joint, a staggered break crosses
            // to the opposite joint, and a forked break splits across both slabs.
            let variant: f64 = seed % 3.0;
            let long_side: f64 = if roll() < 0.5 { 1.0 } else { -1.0 };
            let rear_side: f64 = if roll() < 0.5 { 1.0 } else { -1.0 };
            for entry in items(&array(&[js(-1.0), js(1.0)])) {
                let side = num(&entry);
                let back: bool = (if variant == 0.0 { long_side } else { side }) == rear_side;
                let near: f64 = if back {
                    scalar(&row, "top")
                } else {
                    scalar(&row, "bottom")
                };
                let far: f64 = if back {
                    scalar(&row, "bottom")
                } else {
                    scalar(&row, "top")
                };
                let reach: f64 =
                    side * ((if side == long_side { 0.55 } else { 0.23 }) + (0.24 * roll()));
                let joint: J = items(&get(&row, "seams"))
                    .reduce(|best, item| {
                        let best: J = best;
                        let seam: J = item;
                        if (scalar(&seam, "start") - reach).abs()
                            < (scalar(&best, "start") - reach).abs()
                        {
                            seam.clone()
                        } else {
                            best.clone()
                        }
                    })
                    .unwrap_throw();
                let a: f64 = if back {
                    scalar(&joint, "start")
                } else {
                    scalar(&joint, "end")
                };
                let b: f64 = if back {
                    scalar(&joint, "end")
                } else {
                    scalar(&joint, "start")
                };
                let bend: f64 = side * (0.058 + (0.14 * roll()));
                let knee: f64 = near * (0.19 + (0.34 * roll()));
                as_path(&split).move_to(0.0, 0.0);
                as_path(&split).line_to(bend, knee);
                as_path(&split).line_to(bend * (0.35 + (0.46 * roll())), near * 0.59);
                as_path(&split).line_to(bend * 1.55, near);
                let step: f64 = 0.18 + (0.58 * roll());
                let u: f64 = a + ((b - a) * step);
                let v: f64 = near + ((far - near) * step);
                let mid: f64 = (bend * 1.55) + ((a - (bend * 1.55)) * (0.24 + (0.42 * roll())));
                as_path(&split).line_to(mid, near + (side * 0.024));
                as_path(&split).line_to(mid + (0.046 * side), near - (side * 0.037));
                as_path(&split).line_to(a, near);
                as_path(&split).line_to(u, v);
                as_path(&split).line_to(u + (side * 0.072), v + ((far - v) * 0.38));
                as_path(&split).line_to(u + (side * 0.058), v + ((far - v) * 0.54));
                let end: f64 = b + (side * (0.025 + (0.087 * roll())));
                let tip: f64 = side * f64::min(1.07, ((side * end) + 0.14) + (0.25 * roll()));
                as_path(&split).line_to(end, far);
                as_path(&tips).move_to(end - (side * 0.012), far + 0.057);
                as_path(&tips).line_to(end + (side * 0.12), far + (side * 0.023));
                as_path(&tips).line_to(tip, (far + (0.46 * roll())) - 0.23);
                as_path(&tips).line_to(end + (side * 0.11), far - 0.012);
                as_path(&tips).line_to(end - (side * 0.012), far - 0.057);
                as_path(&tips).close_path();
                as_path(&branches).move_to(u, v);
                as_path(&branches).line_to(b, far);
                as_path(&branches).line_to(b - (side * 0.1), far);
                as_path(&branches).move_to(a, near);
                as_path(&branches).line_to(a + (0.09 * side), near);
                as_path(&branches).line_to(a + (0.15 * side), near - (0.12 * side));
                let shard: f64 = side * f64::min(1.06, ((side * a) + 0.23) + (0.37 * roll()));
                as_path(&branches).line_to(shard, near - ((0.51 * roll()) * side));
                // Tear diagonally across the slab opposite the long joint. Let
                // this fork carry current too, including both delayed re-strikes.
                let fork: J = if (side != long_side) || (variant == 2.0) {
                    split.clone()
                } else {
                    branches.clone()
                };
                let depth: f64 = (if back { 1.0 } else { -1.0 }) * (0.52 + (0.61 * roll()));
                let span: f64 = side * (0.34 + (0.63 * roll()));
                as_path(&fork).move_to(bend, knee);
                as_path(&fork).line_to(span * 0.48, depth * 0.32);
                as_path(&fork).line_to(span * 0.41, depth * 0.51);
                as_path(&fork).line_to(span * 0.82, depth * 0.67);
                as_path(&fork).line_to(span, depth);
                as_path(&branches).move_to(span * 0.41, depth * 0.51);
                as_path(&branches).line_to(span * 0.27, depth * 0.89);
                as_path(&hot).move_to(mid + (0.046 * side), near - (side * 0.037));
                as_path(&hot).line_to(a, near);
                as_path(&hot).line_to(u, v);
            }
            if bolt {
                // Spall and soot spread beyond the narrow conducting joint.
                ctx(&g).set_fill_style_str("#110d1db5");
                ctx(&g).fill_with_path_2d(as_path(&pool(
                    0.26 + (0.12 * roll()),
                    0.105,
                    42.0,
                    js(seed),
                )));
            } else {
                let pit: J = pool(0.24 + (0.11 * roll()), 0.084, 29.0, js(seed));
                ctx(&g).translate(0.0, 0.075).unwrap_throw();
                ctx(&g).set_fill_style_str("#d397708f");
                ctx(&g).fill_with_path_2d(as_path(&pit));
                ctx(&g).translate(0.0, -0.075).unwrap_throw();
                ctx(&g).set_fill_style_str("#160e1af2");
                ctx(&g).fill_with_path_2d(as_path(&pit));
                let count: f64 = 5.0 + (roll() * 5.0).floor();
                for i in steps_from(0.0, count, 1.0, false) {
                    let a: f64 = (((i + (0.54 * roll())) * tau) / count) + seed;
                    let kink: f64 = (a + (0.72 * roll())) - 0.36;
                    let reach: f64 = 0.58 + (0.51 * roll());
                    as_path(&branches).move_to(0.0, 0.0);
                    as_path(&branches).line_to(0.35 * cos(a), 0.35 * sin(a));
                    as_path(&branches).line_to(0.49 * cos(kink), 0.49 * sin(kink));
                    as_path(&branches).line_to(reach * cos(a), reach * sin(a));
                }
            }
            // Project the centerlines before stroking. A joint running toward
            // the camera should not become four times as thick as a bed joint.
            let project = |path: J| -> J {
                let projected = js(Path2d::new().unwrap_throw());
                method(
                    &projected,
                    "addPath",
                    &[
                        path.clone(),
                        method(
                            &construct("DOMMatrix", &[]),
                            "scale",
                            &[js(1.0), js(pitch())],
                        ),
                    ],
                );
                projected.clone()
            };
            let vein: J = project(split.clone());
            let hairlines: J = project(branches.clone());
            if bolt {
                fissure = vein.clone();
            }
            ctx(&g).save();
            ctx(&g).scale(1.0, 1.0 / pitch()).unwrap_throw();
            ctx(&g).set_line_join("bevel");
            edge(
                vein.clone(),
                if bolt {
                    js("#200e2478")
                } else {
                    js("#57211a5c")
                },
                0.112,
            );
            edge(vein.clone(), js("#210e1db0"), 0.063);
            ctx(&g).translate(0.0, 0.015).unwrap_throw();
            edge(hairlines.clone(), js("#edc9b590"), 0.013);
            edge(
                vein.clone(),
                if bolt {
                    js("#eacadbb3")
                } else {
                    js("#ffd2abd1")
                },
                0.031,
            );
            ctx(&g).translate(0.0, -0.015).unwrap_throw();
            edge(hairlines.clone(), js("#140a18e3"), 0.014);
            edge(
                vein.clone(),
                js("#0c0912"),
                if bolt { 0.032 } else { 0.039 },
            );
            ctx(&g).restore();
            ctx(&g).set_fill_style_str("#110c18");
            ctx(&g).fill_with_path_2d(as_path(&tips));
            for i in 1..=47 {
                let i = f64::from(i);
                let a: f64 = (2.4 * i) + seed;
                let d: f64 = 0.15 + (0.61 * pow(sin(i * 13.0), 2.0));
                let r: f64 = 0.016 + (0.032 * pow(cos(i * 3.0), 2.0));
                let u: f64 = d * cos(a);
                let v: f64 = d * sin(a);
                ctx(&g).set_fill_style(
                    &(if truth(i % 5.0) {
                        js("#110e1bbd")
                    } else {
                        js("#ceaab49c")
                    }),
                );
                ctx(&g).begin_path();
                ctx(&g).move_to(u, v);
                ctx(&g).line_to(u + r, v - (1.7 * r));
                ctx(&g).line_to(u + (1.6 * r), v + r);
                ctx(&g).fill();
            }
            // Cool the exposed interior sooner than the scorched lip.
            let lava: J = layer();
            heat = js(ctx(&lava).canvas().unwrap_throw());
            ctx(&lava).scale(1.0, 1.0 / pitch()).unwrap_throw();
            ctx(&lava).set_line_join("bevel");
            ctx(&lava).set_stroke_style(
                &(if bolt {
                    js("#922bff52")
                } else {
                    js("#ff491348")
                }),
            );
            ctx(&lava).set_line_width(0.059);
            ctx(&lava).stroke_with_path(as_path(&vein));
            ctx(&lava).set_stroke_style(&(if bolt { js("#b568ff") } else { js("#ff6929") }));
            ctx(&lava).set_line_width(0.017);
            ctx(&lava)
                .set_line_dash(&array(&[js(0.097), js(0.017), js(0.14), js(0.031)]))
                .unwrap_throw();
            ctx(&lava).stroke_with_path(as_path(&vein));
            ctx(&lava).set_stroke_style(&(if bolt { js("#f5dcff") } else { js("#ffdc86") }));
            ctx(&lava).set_line_width(0.01);
            ctx(&lava).set_line_dash(&array(&[])).unwrap_throw();
            ctx(&lava).stroke_with_path(as_path(&project(hot.clone())));
        } else {
            if kind == (crate::fx::TIDE as f64) {
                let wet = js(Path2d::new().unwrap_throw());
                let patch: J = pool(1.0, 0.115, 64.0, J::UNDEFINED);
                // Saturated mortar around disconnected patches of standing water.
                for entry in items(&array(&[
                    array(&[js(-0.29), js(0.08), js(0.68), js(0.59)]),
                    array(&[js(0.43), js(-0.27), js(0.52), js(0.44)]),
                    array(&[js(0.24), js(0.31), js(0.46), js(0.33)]),
                    array(&[js(-0.61), js(-0.67), js(0.24), js(0.13)]),
                    array(&[js(0.83), js(0.32), js(0.17), js(0.13)]),
                    array(&[js(-0.27), js(0.78), js(0.29), js(0.09)]),
                ])) {
                    let source = entry;
                    let x = num(&lookup(&source, js(0.0)));
                    let y = num(&lookup(&source, js(1.0)));
                    let w = num(&lookup(&source, js(2.0)));
                    let h = num(&lookup(&source, js(3.0)));
                    let matrix = construct(
                        "DOMMatrix",
                        &[array(&[
                            js(w),
                            js(0.0),
                            js((-0.12) * h),
                            js(h),
                            js(x),
                            js(y),
                        ])],
                    );
                    method(&wet, "addPath", &[patch.clone(), matrix.clone()]);
                    ctx(&g).save();
                    ctx(&g)
                        .transform(
                            scalar(&matrix, "a"),
                            scalar(&matrix, "b"),
                            scalar(&matrix, "c"),
                            scalar(&matrix, "d"),
                            scalar(&matrix, "e"),
                            scalar(&matrix, "f"),
                        )
                        .unwrap_throw();
                    // Let pigment wick beyond the standing water into the porous rim.
                    ctx(&g).scale(1.12, 1.12).unwrap_throw();
                    stain(js("#052034a3"), js("#08203678"), J::UNDEFINED);
                    ctx(&g).restore();
                }
                let water: J = layer();
                reflection = js(ctx(&water).canvas().unwrap_throw());
                ctx(&water).clip_with_path_2d(as_path(&wet));
                ctx(&g).clip_with_path_2d(as_path(&wet));
                // Leave the real stone grain visible through the glaze. The bevels
                // interrupt the reflection and the recessed mortar stays dark.
                ctx(&g).set_fill_style_str("#06182964");
                ctx(&g).fill_rect(-1.1, -1.0, 2.2, 2.0);
                for entry in items(&paving_rows(x, y, radius)) {
                    let source = entry;
                    let top = scalar(&source, "top");
                    let bottom = scalar(&source, "bottom");
                    let seams = get(&source, "seams");
                    if (bottom < (-1.0)) || (top > 1.0) {
                        continue;
                    }
                    for i in steps_from(1.0, scalar(&seams, "length"), 1.0, false) {
                        let left: J = lookup(&seams, js(i - 1.0));
                        let right: J = lookup(&seams, js(i));
                        if (scalar(&right, "start") < (-1.1)) || (scalar(&left, "start") > 1.1) {
                            continue;
                        }
                        let tilt = sin((19.0 * scalar(&left, "start")) + (7.0 * top));
                        ctx(&water).save();
                        ctx(&water).begin_path();
                        ctx(&water).move_to(scalar(&left, "start") + 0.012, top + 0.027);
                        ctx(&water).line_to(scalar(&right, "start") - 0.012, top + 0.027);
                        ctx(&water).line_to(scalar(&right, "end") - 0.012, bottom - 0.035);
                        ctx(&water).line_to(scalar(&left, "end") + 0.012, bottom - 0.035);
                        ctx(&water).clip();
                        let wash: J = js(ctx(&water).create_linear_gradient(0.0, top, 0.0, bottom));
                        gradient(&wash)
                            .add_color_stop(0.0_f32, "#26638c26")
                            .unwrap_throw();
                        gradient(&wash)
                            .add_color_stop(
                                (0.47 + (0.24 * tilt)) as f32,
                                &text(&concat(sky.clone(), js("87"))),
                            )
                            .unwrap_throw();
                        gradient(&wash)
                            .add_color_stop(1.0_f32, "#16456621")
                            .unwrap_throw();
                        ctx(&water).set_fill_style(&wash);
                        ctx(&water).set_global_alpha(0.82 + (0.17 * tilt));
                        ctx(&water).fill_rect(-1.1, top, 2.2, bottom - top);
                        for entry in items(&array(&[js(-0.32), js(0.41)])) {
                            let light = num(&entry);
                            let warm: bool = light > 0.0;
                            let v: f64 = top + ((bottom - top) * (0.53 + (0.26 * tilt)));
                            ctx(&water).save();
                            ctx(&water)
                                .translate(light + (0.074 * tilt), v)
                                .unwrap_throw();
                            ctx(&water)
                                .scale(if warm { 0.32 } else { 0.41 }, 0.19)
                                .unwrap_throw();
                            stain(
                                concat(if warm { lantern.clone() } else { sky.clone() }, js("d9")),
                                if warm {
                                    js("#ffac6423")
                                } else {
                                    js("#69e7ff39")
                                },
                                water.clone(),
                            );
                            ctx(&water).scale(0.26, 0.18).unwrap_throw();
                            for j in -2..=2 {
                                let j = f64::from(j);
                                ctx(&water).save();
                                ctx(&water)
                                    .translate(j * 0.97, 1.81 * sin((11.0 * j) + (13.0 * tilt)))
                                    .unwrap_throw();
                                stain(
                                    if warm {
                                        js("#ffe6be9a")
                                    } else {
                                        js("#daffffa9")
                                    },
                                    js("#b6fcff42"),
                                    water.clone(),
                                );
                                ctx(&water).restore();
                            }
                            ctx(&water).restore();
                        }
                        ctx(&water).restore();
                    }
                }
                ctx(&water).set_fill_style_str("#c7fcffb3");
                ctx(&water).fill_with_path_2d(as_path(&js(Path2d::new_with_path_string(concat!(
"M-.87 .24Q-.77 .42 -.57 .4Q-.78 .49 -.87 .24 M-.54 .41L-.37 .48 -.47 .47Z M.4 ",
"-.56Q.76 -.63 .83 -.35Q.68 -.58 .4 -.56 M.82 -.33L.89 -.21 .83 -.24Z M.16 ",
".44Q.32 .55 .56 .39Q.4 .58 .16 .44",
))
                .unwrap_throw())));
            } else {
                if kind == (crate::fx::BLOOM as f64) {
                    stain(js("#48ff9eb8"), js("#00c87e75"), J::UNDEFINED);
                    let petal = js(Path2d::new_with_path_string(
                        "M0 0C-.14 -.15 -.044 -.33 0 -.24C.07 -.32 .12 -.08 0 0",
                    )
                    .unwrap_throw());
                    for i in 0..43 {
                        let i = f64::from(i);
                        let a: f64 = i * 2.4;
                        let r: f64 = 0.24 + (0.59 * ((i * 0.37) % 1.0));
                        ctx(&g).save();
                        ctx(&g).translate(cos(a) * r, sin(a) * r).unwrap_throw();
                        ctx(&g).rotate(i * 17.0).unwrap_throw();
                        ctx(&g).scale(0.48, 0.71 + (0.32 * cos(i))).unwrap_throw();
                        edge(petal.clone(), js("#341236b0"), 0.045);
                        ctx(&g).set_fill_style(
                            &(if (i % 4.0) == 0.0 {
                                js("#5affa9")
                            } else {
                                if truth(i % 3.0) {
                                    js("#ff73ab")
                                } else {
                                    js("#ffe2ee")
                                }
                            }),
                        );
                        ctx(&g).fill_with_path_2d(as_path(&petal));
                        ctx(&g).restore();
                    }
                } else {
                    let frost: bool = kind == (crate::fx::FROST as f64);
                    let star: bool = kind == (crate::fx::STAR as f64);
                    if frost {
                        stain(js("#a1feffbb"), js("#549fff82"), J::UNDEFINED);
                    } else {
                        stain(js("#ffba22ec"), js("#ff41048c"), J::UNDEFINED);
                    }
                    let rim: J = pool(
                        if frost { 0.72 } else { 0.48 },
                        0.09,
                        if frost { 12.0 } else { 32.0 },
                        J::UNDEFINED,
                    );
                    ctx(&g).set_fill_style(
                        &(if frost {
                            js("#65caff8f")
                        } else {
                            js("#1e112bdd")
                        }),
                    );
                    ctx(&g).fill_with_path_2d(as_path(&rim));
                    if frost {
                        edge(rim.clone(), js("#c8ffff"), 0.04);
                    }
                    // Alternating fault lengths and raised lips break up the radial pattern.
                    let fault: J = js(Path2d::new_with_path_string(concat!(
"M0 0L.23 -.09 .35 -.03 .55 -.15 .51 -.09 .99 -.19 M.35 -.03L.44 .09 .61 .12 .77 ",
".24 M.55 -.15L.48 -.26 .55 -.42",
))
                    .unwrap_throw());
                    let spokes: f64 = if frost { 6.0 } else { 9.0 };
                    for i in steps_from(0.0, spokes, 1.0, false) {
                        ctx(&g).save();
                        ctx(&g)
                            .rotate(
                                ((i * tau) / spokes)
                                    + (if frost { 0.0 } else { 0.13 * sin(i * 5.0) }),
                            )
                            .unwrap_throw();
                        let length: f64 = if frost {
                            1.0
                        } else {
                            0.88 + (0.16 * sin(4.0 * i))
                        };
                        ctx(&g)
                            .scale(length, if truth(i % 2.0) { 1.0 } else { -1.0 })
                            .unwrap_throw();
                        if frost {
                            edge(fault.clone(), js("#407ec7"), 0.058);
                            edge(fault.clone(), js("#edffff"), 0.033);
                        } else {
                            edge(fault.clone(), js("#8b1e08"), 0.058);
                            edge(fault.clone(), js("#ff9f13"), 0.031);
                        }
                        ctx(&g).restore();
                    }
                    if star {
                        let pit = js(ctx(&g)
                            .create_radial_gradient(0.0, -0.08, 0.0, 0.0, 0.0, 0.52)
                            .unwrap_throw());
                        gradient(&pit)
                            .add_color_stop(0.0_f32, "#220f22")
                            .unwrap_throw();
                        gradient(&pit)
                            .add_color_stop(0.53_f32, "#4b1120dc")
                            .unwrap_throw();
                        gradient(&pit)
                            .add_color_stop(1.0_f32, "#ff5f00")
                            .unwrap_throw();
                        ctx(&g).set_fill_style(&pit);
                        ctx(&g).fill_with_path_2d(as_path(&rim));
                        edge(rim.clone(), js("#fb4800"), 0.12);
                        edge(rim.clone(), js("#ffda41"), 0.071);
                        edge(rim.clone(), js("#ffffba"), 0.026);
                    }
                }
            }
        }
    }
    {
        let record = object();
        put(&record, "tile", js(ctx(&g).canvas().unwrap_throw()));
        put(&record, "heat", heat.clone());
        put(&record, "fissure", fissure.clone());
        put(&record, "reflection", reflection.clone());
        record
    }
}

// Bake a long, diffuse wake and broken reflections of the white lip.
// The caller screens these onto the paving before the sole shadows.
#[derive(Default)]
struct TideReflection {
    c: J,
    tile: J,
    g: J,
    pool: J,
}

impl TideReflection {
    fn render(&self, x: f64, power: f64) {
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(0.62 * power);
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                self.tile.unchecked_ref(),
                x - 1.25,
                -0.17,
                2.0,
                0.38,
            )
            .unwrap_throw();
        ctx(&self.c).restore();
    }
}

#[wasm_bindgen(js_name=tideReflection)]
pub fn tide_reflection(c: &Context) -> J {
    let mut instance = TideReflection::default();
    instance.c = c.clone().into();
    instance.tile = canvas();
    put(&instance.tile, "width", 384.0);
    put(&instance.tile, "height", 96.0);
    instance.g = context(&instance.tile);
    ctx(&instance.g).translate(240.0, 43.0).unwrap_throw();
    ctx(&instance.g).scale(144.0, 43.0).unwrap_throw();
    instance.pool = js(ctx(&instance.g)
        .create_radial_gradient(0.0, 0.0, 0.0, 0.0, 0.0, 1.0)
        .unwrap_throw());
    gradient(&instance.pool)
        .add_color_stop(0.0_f32, "#60fffee6")
        .unwrap_throw();
    gradient(&instance.pool)
        .add_color_stop(0.28_f32, "#13e6ff86")
        .unwrap_throw();
    gradient(&instance.pool)
        .add_color_stop(1.0_f32, "#075aff00")
        .unwrap_throw();
    ctx(&instance.g).set_fill_style(&instance.pool);
    ctx(&instance.g).fill_rect(-1.0, -1.0, 2.0, 2.0);
    ctx(&instance.g).save();
    ctx(&instance.g).scale(1.35, 0.31).unwrap_throw();
    ctx(&instance.g).translate(-0.3, 0.0).unwrap_throw();
    ctx(&instance.g).fill_rect(-1.0, -1.0, 2.0, 2.0);
    ctx(&instance.g).restore();
    ctx(&instance.g).set_fill_style_str("#baffff");
    for i in 0..17 {
        let i = f64::from(i);
        let y: f64 = (i - 7.0) * 0.096;
        let x: f64 = (0.12 * sin(i * 17.0)) - ((0.17 * y) * y);
        ctx(&instance.g).set_global_alpha(0.91 * pow(1.0 - y.abs(), 2.0));
        ctx(&instance.g).fill_rect(x - 0.11, y, 0.17 + (0.12 * cos(i * 7.0)), 0.032);
        ctx(&instance.g).fill_rect(x - 0.38, y, 0.15 + (0.12 * sin(i * 4.0)), 0.025);
    }
    let state = Rc::new(instance);
    {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: f64, arg1: f64| instance.render(arg0, arg1))
                as Box<dyn Fn(f64, f64)>,
        )
        .into_js_value()
    }
}

// Fill each feather of the cast as one silhouette so crossed limbs and
// the sword never double-darken a paving seam.
#[wasm_bindgen(js_name=castShadow)]
pub fn cast_shadow(
    c: &Context,
    rig: J,
    floor: f64,
    lift: f64,
    cast: f64,
    opacity: f64,
    snow: bool,
) {
    let source = rig.clone();
    let root = get(&source, "root");
    let hips = get(&source, "hips");
    let head = get(&source, "head");
    let foot = get(&source, "foot");
    let off_foot = get(&source, "offFoot");
    let hand = get(&source, "hand");
    let off_hand = get(&source, "offHand");
    let size = scalar(&get(&root, "scale"), "y");
    // Some jumps lift the pelvis while the stage root stays at lane depth.
    let height: f64 = (lift / size) + f64::max(0.0, scalar(&get(&hips, "position"), "y") - 0.48);
    let strength: f64 = opacity / ((1.0 + (5.0 * height)) + ((12.0 * height) * height));
    let tightness: f64 = 1.0 / (1.0 + (1.9 * height));
    if strength < 0.03 {
        return;
    }
    let wolf = get(&get(&root, "userData"), "enemy") == js(2.0);
    // Only refresh the controls. The visual skeleton is a sibling.
    method(&hips, "updateWorldMatrix", &[js(true), js(true)]);
    let project = |joint: J| -> J {
        let m = get(&get(&joint, "matrixWorld"), "elements");
        let h: f64 = f64::max(
            0.0,
            ((num(&lookup(&m, js(13.0))) - scalar(&get(&root, "position"), "y")) * rise()) + lift,
        );
        {
            let record = object();
            put(
                &record,
                "x",
                js(num(&lookup(&m, js(12.0))) + ((cast * h) * tightness)),
            );
            put(
                &record,
                "y",
                js(
                    (num(&lookup(&m, js(14.0))) - scalar(&get(&root, "position"), "z"))
                        + (((h * 0.105) * tightness) / pitch()),
                ),
            );
            record
        }
    };

    let limb = |a: J, b: J, r: f64| {
        let angle: f64 = atan2(
            scalar(&b, "y") - scalar(&a, "y"),
            scalar(&b, "x") - scalar(&a, "x"),
        ) - (PI / 2.0);
        let radius: f64 = (size * r) * tightness;
        c.move_to(
            scalar(&b, "x") + (radius * cos(angle)),
            scalar(&b, "y") + (radius * sin(angle)),
        );
        c.arc(scalar(&b, "x"), scalar(&b, "y"), radius, angle, angle + PI)
            .unwrap_throw();
        c.arc(
            scalar(&a, "x"),
            scalar(&a, "y"),
            radius,
            angle + PI,
            angle + (2.0 * PI),
        )
        .unwrap_throw();
        c.close_path();
    };
    let pelvis: J = project(hips.clone());
    let crown: J = project(head.clone());
    let grip: J = project(hand.clone());
    let other: J = project(off_hand.clone());
    let ankle: J = project(foot.clone());
    let rear: J = project(off_foot.clone());
    let tip: J = if wolf {
        J::UNDEFINED
    } else {
        project(get(&rig, "tip"))
    };
    c.save();
    c.translate(0.0, floor).unwrap_throw();
    c.scale(1.0, pitch()).unwrap_throw();
    c.set_fill_style(&(if snow { js("#101a39") } else { js("#190f29") }));
    let alpha: f64 = (c.global_alpha() * strength) * (if snow { 0.29 } else { 0.36 });
    for i in steps_from(2.0, 0.0, -1.0, true) {
        let feather: f64 = 0.031 * i;
        c.begin_path();
        limb(pelvis.clone(), crown.clone(), 0.096 + feather);
        limb(pelvis.clone(), ankle.clone(), 0.045 + feather);
        limb(pelvis.clone(), rear.clone(), 0.045 + feather);
        limb(crown.clone(), grip.clone(), 0.034 + feather);
        limb(crown.clone(), other.clone(), 0.034 + feather);
        if tip.is_truthy() {
            limb(
                grip.clone(),
                tip.clone(),
                (if get(&get(&root, "userData"), "keeper") == js(0.0) {
                    0.046
                } else {
                    0.012
                }) + (feather * 0.6),
            );
        }
        c.set_global_alpha(alpha * (0.59 - (i * 0.2)));
        c.fill();
    }
    c.restore();
}

// Draw into the scenery before the WebGL layer. Keep the contact clear
// and feather the value drop out toward the corners of the current lens.
#[wasm_bindgen(js_name=impactVignette)]
pub fn impact_vignette(c: &Context, x: f64, y: f64, flash: J, power: J) {
    let power = if power.is_undefined() {
        1.0
    } else {
        num(&power)
    };
    let view = js(c.get_transform().unwrap_throw());
    let source = js(c.canvas().unwrap_throw());
    let width = scalar(&source, "width");
    let height = scalar(&source, "height");
    let cx: f64 = (scalar(&view, "e") + (x * scalar(&view, "a"))) + (y * scalar(&view, "c"));
    let cy: f64 = (scalar(&view, "f") + (x * scalar(&view, "b"))) + (y * scalar(&view, "d"));
    let radius: f64 = hypot(f64::max(cx, width - cx), f64::max(cy, height - cy));
    c.save();
    c.reset_transform().unwrap_throw();
    c.set_global_alpha(c.global_alpha() * power);
    let shade = js(c
        .create_radial_gradient(cx, cy, 0.0, cx, cy, radius)
        .unwrap_throw());
    gradient(&shade)
        .add_color_stop(0.0_f32, "#100b2000")
        .unwrap_throw();
    if flash.is_truthy() {
        gradient(&shade)
            .add_color_stop((0.31 - (0.17 * power)) as f32, "#10092100")
            .unwrap_throw();
        gradient(&shade)
            .add_color_stop((0.68 - (0.23 * power)) as f32, "#10092145")
            .unwrap_throw();
        gradient(&shade)
            .add_color_stop(1.0_f32, "#0c071e78")
            .unwrap_throw();
    } else {
        gradient(&shade)
            .add_color_stop(0.45_f32, "#100b2026")
            .unwrap_throw();
        gradient(&shade)
            .add_color_stop(1.0_f32, "#100b204d")
            .unwrap_throw();
    }
    c.set_fill_style(&shade);
    c.fill_rect(0.0, 0.0, width, height);
    if flash.is_truthy() {
        // The aperture follows the lens, the hot core follows the model scale.
        let r: f64 = hypot(scalar(&view, "a"), scalar(&view, "b")) * (1.32 - (0.29 * power));
        let exposure = js(c
            .create_radial_gradient(cx, cy, 0.0, cx, cy, r)
            .unwrap_throw());
        gradient(&exposure)
            .add_color_stop(0.0_f32, "#ffffff")
            .unwrap_throw();
        gradient(&exposure)
            .add_color_stop(0.12_f32, "#fffdebea")
            .unwrap_throw();
        gradient(&exposure)
            .add_color_stop(0.29_f32, &text(&concat(flash.clone(), js("b8"))))
            .unwrap_throw();
        gradient(&exposure)
            .add_color_stop(0.58_f32, &text(&concat(flash.clone(), js("47"))))
            .unwrap_throw();
        gradient(&exposure)
            .add_color_stop(1.0_f32, &text(&concat(flash.clone(), js("00"))))
            .unwrap_throw();
        c.set_global_composite_operation("screen").unwrap_throw();
        c.set_fill_style(&exposure);
        c.fill_rect(cx - r, cy - r, 2.0 * r, 2.0 * r);
    }
    c.restore();
}

// Bring bright sky and dark foliage toward a shared, low-chroma midtone.
// The cool shoulder gives way to reflected road light below the waist.
fn halo(shoulder: J, road: J) -> J {
    let canvas: J = canvas();
    put(&canvas, "width", {
        put(&canvas, "height", 96.0);
        scalar(&canvas, "height")
    });
    let c: J = context(&canvas);
    let depth = js(ctx(&c).create_linear_gradient(0.0, 0.0, 0.0, scalar(&canvas, "height")));
    gradient(&depth)
        .add_color_stop(0.15_f32, &text(&shoulder))
        .unwrap_throw();
    gradient(&depth)
        .add_color_stop(0.72_f32, &text(&road))
        .unwrap_throw();
    ctx(&c).set_fill_style(&depth);
    ctx(&c).fill_rect(0.0, 0.0, 96.0, 96.0);
    let falloff = js(ctx(&c)
        .create_radial_gradient(48.0, 48.0, 0.0, 48.0, 48.0, 48.0)
        .unwrap_throw());
    gradient(&falloff)
        .add_color_stop(0.45_f32, "#000")
        .unwrap_throw();
    gradient(&falloff)
        .add_color_stop(0.69_f32, "#0009")
        .unwrap_throw();
    gradient(&falloff)
        .add_color_stop(0.87_f32, "#0002")
        .unwrap_throw();
    gradient(&falloff)
        .add_color_stop(1.0_f32, "#0000")
        .unwrap_throw();
    ctx(&c)
        .set_global_composite_operation("destination-in")
        .unwrap_throw();
    ctx(&c).set_fill_style(&falloff);
    ctx(&c).fill_rect(0.0, 0.0, 96.0, 96.0);
    canvas.clone()
}

#[derive(Default)]
struct CombatAtmosphere {
    c: J,
    amber: J,
    blue: J,
    snow: J,
    lord: J,
    oni: J,
    layer: J,
    mist: J,
}

impl CombatAtmosphere {
    fn render(&self, frame: J, area: f64) {
        let warm: bool = (((area == 0.0) || (area == 3.0)) || (area == 4.0)) || (area == 8.0);
        let brush: J = if snow_stage(area) {
            self.snow.clone()
        } else if warm {
            self.amber.clone()
        } else {
            self.blue.clone()
        };
        let view = js(ctx(&self.c).get_transform().unwrap_throw());
        let left: f64 = (-scalar(&view, "e")) / scalar(&view, "a");
        let top: f64 = (-scalar(&view, "f")) / scalar(&view, "d");
        let width: f64 =
            num(&get(&js(ctx(&self.c).canvas().unwrap_throw()), "width")) / scalar(&view, "a");
        let height: f64 =
            num(&get(&js(ctx(&self.c).canvas().unwrap_throw()), "height")) / scalar(&view, "d");
        let sx = scalar(&self.layer, "width") / width;
        let sy = scalar(&self.layer, "height") / height;
        ctx(&self.mist).reset_transform().unwrap_throw();
        ctx(&self.mist).clear_rect(
            0.0,
            0.0,
            scalar(&self.layer, "width"),
            scalar(&self.layer, "height"),
        );
        ctx(&self.mist)
            .set_transform(sx, 0.0, 0.0, sy, (-left) * sx, (-top) * sy)
            .unwrap_throw();
        let bank = js(ctx(&self.mist).create_linear_gradient(0.0, -1.47, 0.0, -0.03));
        let dye: J = if snow_stage(area) {
            js("#52698a")
        } else if warm {
            js("#977882")
        } else {
            js("#7583a2")
        };
        gradient(&bank)
            .add_color_stop(0.0_f32, &text(&concat(dye.clone(), js("00"))))
            .unwrap_throw();
        gradient(&bank)
            .add_color_stop(0.39_f32, &text(&concat(dye.clone(), js("44"))))
            .unwrap_throw();
        gradient(&bank)
            .add_color_stop(0.67_f32, &text(&concat(dye.clone(), js("36"))))
            .unwrap_throw();
        gradient(&bank)
            .add_color_stop(1.0_f32, &text(&concat(dye.clone(), js("00"))))
            .unwrap_throw();
        ctx(&self.mist).set_fill_style(&bank);
        ctx(&self.mist).fill_rect(left, -1.47, width, 1.44);
        let behind = |x: f64, y: f64, size: f64, kind: J| {
            let kind = if kind.is_undefined() { 0.0 } else { num(&kind) };
            let bat: bool = kind == 3.0;
            let keeper: f64 = if kind == 6.0 {
                scalar(&get(&frame, "s"), "bossId")
            } else {
                -1.0
            };
            let tint: J = if keeper == 2.0 {
                self.lord.clone()
            } else if keeper == 0.0 {
                self.oni.clone()
            } else {
                brush.clone()
            };
            let w: f64 = size * (if bat { 1.06 } else { 0.78 });
            let h: f64 = size * (if bat { 0.62 } else { 0.83 });
            // Let sky show through above a leaping fighter. Keep the bank
            // grounded as the pocket follows the pose.
            ctx(&self.mist)
                .set_global_alpha(1.0 - (0.42 * f64::min(1.0, f64::max(0.0, (-y) / size))));
            ctx(&self.mist)
                .draw_image_with_html_canvas_element_and_dw_and_dh(
                    tint.unchecked_ref(),
                    x - w,
                    (y - (size * 0.58)) - h,
                    2.0 * w,
                    2.0 * h,
                )
                .unwrap_throw();
        };
        for entry in items(&get(&frame, "actors")) {
            let source = entry;
            let e = get(&source, "e");
            let p = get(&source, "p");
            behind(
                scalar(&p, "x"),
                scalar(&p, "y"),
                scalar(&p, "size"),
                get(&e, "kind"),
            );
        }
        behind(
            scalar(&get(&frame, "hero"), "x"),
            scalar(&get(&frame, "hero"), "y"),
            1.0,
            J::UNDEFINED,
        );
        ctx(&self.mist).set_global_alpha(1.0);
        // Mix a low-resolution copy into the feathered mask. The neutral
        // underpaint quiets saturated leaves while the downsample suppresses
        // branches and roof lines. Preserve the original mask alpha.
        ctx(&self.mist).save();
        ctx(&self.mist).reset_transform().unwrap_throw();
        ctx(&self.mist)
            .set_global_composite_operation("source-atop")
            .unwrap_throw();
        ctx(&self.mist).set_global_alpha(0.26);
        put(&self.mist, "imageSmoothingQuality", js("medium"));
        ctx(&self.mist)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                js(ctx(&self.c).canvas().unwrap_throw()).unchecked_ref(),
                0.0,
                0.0,
                scalar(&self.layer, "width"),
                scalar(&self.layer, "height"),
            )
            .unwrap_throw();
        ctx(&self.mist).restore();
        ctx(&self.c).save();
        ctx(&self.c)
            .set_global_alpha(ctx(&self.c).global_alpha() * (if warm { 0.59 } else { 0.56 }));
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                self.layer.unchecked_ref(),
                left,
                top,
                width,
                height,
            )
            .unwrap_throw();
        ctx(&self.c).restore();
    }
}

#[wasm_bindgen(js_name=combatAtmosphere)]
pub fn combat_atmosphere(c: &Context) -> J {
    let mut instance = CombatAtmosphere::default();
    instance.c = c.clone().into();
    instance.amber = halo(js("#695e73"), js("#b38b6e"));
    instance.blue = halo(js("#5b6781"), js("#8793ad"));
    instance.snow = halo(js("#405478"), js("#80a3c5"));
    // Darken the snow behind the mane, then lift the value behind the
    // cuirass. A cooler pocket separates the Oni from the red maples.
    instance.lord = halo(js("#303955"), js("#95aec7"));
    instance.oni = halo(js("#46536c"), js("#9b97a0"));
    // Lay a thin bank across the lane to quiet fine branches between actors.
    // The denser pockets share its buffer so clustered enemies can't stack fog.
    instance.layer = canvas();
    put(&instance.layer, "width", 320.0);
    put(&instance.layer, "height", 144.0);
    instance.mist = context(&instance.layer);
    let state = Rc::new(instance);
    {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: J, arg1: f64| instance.render(arg0, arg1)) as Box<dyn Fn(J, f64)>,
        )
        .into_js_value()
    }
}

// One deterministic stream per stain, independent of frame rate.
struct ScarRng(Cell<u32>);
impl ScarRng {
    fn new(seed: f64) -> Self {
        Self(Cell::new(
            ((seed + 1.0) as i64 as u32).wrapping_mul(0x9e3779b1),
        ))
    }
    fn next(&self) -> f64 {
        let state = self.0.get().wrapping_mul(1664525).wrapping_add(1013904223);
        self.0.set(state);
        f64::from(state) / 4294967296.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn scar_stream_matches_imul_and_distinguishes_sixty_impacts() {
        let hash = |seed: f64| {
            let stream = ScarRng::new(seed);
            std::array::from_fn::<_, 3, _>(|_| (stream.next() * 4294967296.0) as u32)
        };
        assert_eq!(hash(0.0), [1107666780, 795024139, 3310400750]);
        assert_eq!(hash(59.0), [2344690347, 2881542158, 3836575765]);
        let variants: std::collections::HashSet<_> = (0..60).map(|i| hash(i as f64)).collect();
        assert_eq!(variants.len(), 60);
    }

    #[test]
    fn ground_and_body_share_the_camera_pitch() {
        assert!((pitch() - 0.24192189559966773).abs() < 1e-15);
        assert!((rise() - 0.9702957262759965).abs() < 1e-15);
    }
}
