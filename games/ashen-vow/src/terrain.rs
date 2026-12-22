//! Orthographic causeway, shrine fixtures and cached atmospheric passes.
use crate::{canvas::*, stage_light::sun_side};
const ATMOSPHERES: [[&str; 3]; 9] = [
    // shaft color, ground tint, valley haze
    ["#ffdb8d", "#71321621", "#ac7159"],
    ["#86edff", "#093f7169", "#1d8ca0"],
    ["#ffdbba", "#a6ccf74d", "#97a2cc"],
    ["#ffe59b", "#10494850", "#658e83"],
    ["#ffa3a4", "#5015504d", "#c26381"],
    ["#5fffd7", "#053e726b", "#477ba6"],
    ["#b6faff", "#359dc078", "#68acbc"],
    ["#ffe6b6", "#36156d69", "#845494"],
    ["#ff8f32", "#a52c135c", "#b94811"],
];
// Feather the seam across the centers of the bronze fasteners.
fn paving(img: J) -> J {
    let c = surface(1624.0, 600.0);
    let edge = surface(80.0, 600.0);
    blit(&edge, &img, -1664.0, 0.0);
    let mask = edge.create_linear_gradient(0.0, 0.0, 80.0, 0.0);
    stop(&mask, 0.0, "#000");
    stop(&mask, 1.0, "#0000");
    edge.set_global_composite_operation("destination-in")
        .unwrap_throw();
    edge.set_fill_style_canvas_gradient(&mask);
    edge.fill_rect(0.0, 0.0, 80.0, 600.0);
    blit(&c, &img, -40.0, 0.0);
    blit(&c, &image(&edge), 0.0, 0.0);
    image(&c)
}

fn halo(tint: &str) -> J {
    let c = surface(120.0, 120.0);
    let fill = c
        .create_radial_gradient(60.0, 60.0, 0.0, 60.0, 60.0, 60.0)
        .unwrap_throw();
    stop(&fill, 0.0, tint);
    stop(&fill, 0.34, &format!("{tint}7d"));
    stop(&fill, 1.0, &format!("{tint}00"));
    c.set_fill_style_canvas_gradient(&fill);
    c.fill_rect(0.0, 0.0, 120.0, 120.0);
    image(&c)
}

fn air(index: f64, menu: bool) -> J {
    let [beam, _, mist] = ATMOSPHERES[index as usize];
    let c = surface(512.0, 384.0);
    // A cool upper sky, then banks of sunlit mist between the mountain
    // ridges. Leave the foreground stones outside this pass.
    let sky = c.create_linear_gradient(0.0, 0.0, 0.0, 384.0);
    stop(&sky, 0.0, if menu { "#27213c0c" } else { "#19234262" });
    stop(&sky, 0.4, "#222b4800");
    stop(&sky, 0.61, &format!("{mist}0b"));
    stop(
        &sky,
        0.83,
        &format!("{}{}", mist, (if menu { "1d" } else { "36" })),
    );
    stop(&sky, 1.0, &format!("{mist}12"));
    c.set_fill_style_canvas_gradient(&sky);
    c.fill_rect(0.0, 0.0, 512.0, 384.0);
    for [x, y, rx, ry, opacity] in [
        [174.0, 247.0, 212.0, 42.0, 0.13],
        [379.0, 283.0, 241.0, 56.0, 0.14],
        [219.0, 352.0, 321.0, 86.0, 0.17],
    ] {
        c.save();
        c.translate(x, y).unwrap_throw();
        c.scale(rx, ry).unwrap_throw();
        let haze = c
            .create_radial_gradient(0.0, 0.0, 0.0, 0.0, 0.0, 1.0)
            .unwrap_throw();
        stop(&haze, 0.0, beam);
        stop(&haze, 0.48, &format!("{beam}91"));
        stop(&haze, 1.0, &format!("{mist}00"));
        c.set_global_alpha(opacity * (if menu { 0.68 } else { 1.0 }));
        c.set_fill_style_canvas_gradient(&haze);
        c.fill_rect(-1.0, -1.0, 2.0, 2.0);
        c.restore();
    }
    // A soft mask confines the shaft fan to the gap in the high clouds.
    let shafts = surface(512.0, 384.0);
    shafts.save();
    if sun_side(index) < 0.0 {
        shafts.translate(512.0, 0.0).unwrap_throw();
        shafts.scale(-1.0, 1.0).unwrap_throw();
    }
    shafts
        .transform(1.0, 0.0, -0.55, 1.0, 0.0, 0.0)
        .unwrap_throw();
    for [x, width, opacity] in [
        [361.0, 34.0, 0.12],
        [396.0, 12.0, 0.16],
        [426.0, 19.0, 0.09],
        [456.0, 6.0, 0.11],
    ] {
        let light = shafts.create_linear_gradient(x - width, 0.0, x + width, 0.0);
        stop(&light, 0.0, &format!("{beam}00"));
        stop(&light, 0.74, beam);
        stop(&light, 1.0, &format!("{beam}00"));
        shafts.set_global_alpha(opacity * (if index >= 6.0 { 0.58 } else { 1.0 }));
        shafts.set_fill_style_canvas_gradient(&light);
        shafts.fill_rect(x - width, 0.0, width * 2.0, 384.0);
    }
    shafts.restore();
    let falloff = shafts.create_linear_gradient(0.0, 0.0, 0.0, 384.0);
    stop(&falloff, 0.0, "#fff0");
    stop(&falloff, 0.23, "#fff2");
    stop(&falloff, 0.6, "#ffff");
    stop(&falloff, 0.96, "#fff0");
    shafts
        .set_global_composite_operation("destination-in")
        .unwrap_throw();
    shafts.set_fill_style_canvas_gradient(&falloff);
    shafts.fill_rect(0.0, 0.0, 512.0, 384.0);
    blit(&c, &image(&shafts), 0.0, 0.0);
    image(&c)
}

#[wasm_bindgen(js_name=battleMist)]
pub fn battle_mist(c: Context) -> J {
    // A broad, cooler pocket of mist subdues the bright canopy at mane
    // height. Keep its lower edge above the boots and contact shadows.
    let canopy = surface(192.0, 128.0);
    canopy.scale(1.5, 1.0).unwrap_throw();
    let bank = canopy
        .create_radial_gradient(64.0, 64.0, 0.0, 64.0, 64.0, 64.0)
        .unwrap_throw();
    stop(&bank, 0.0, "#36415887");
    stop(&bank, 0.36, "#47576b72");
    stop(&bank, 0.72, "#68778526");
    stop(&bank, 1.0, "#77869600");
    canopy.set_fill_style_canvas_gradient(&bank);
    canopy.fill_rect(0.0, 0.0, 128.0, 128.0);
    let brushes: Vec<_> = ATMOSPHERES
        .iter()
        .enumerate()
        .map(|(i, &[_, _, haze])| {
            let g = surface(128.0, 128.0);
            let ramp = g
                .create_radial_gradient(64.0, 64.0, 0.0, 64.0, 64.0, 64.0)
                .unwrap_throw();
            stop(
                &ramp,
                0.0,
                &if i == 0 {
                    "#efcfaa56".to_owned()
                } else {
                    format!("{haze}58")
                },
            );
            stop(
                &ramp,
                0.51,
                &if i == 0 {
                    "#dfc1b333".to_owned()
                } else {
                    format!("{haze}30")
                },
            );
            stop(&ramp, 1.0, &format!("{haze}00"));
            g.set_fill_style_canvas_gradient(&ramp);
            g.fill_rect(0.0, 0.0, 128.0, 128.0);
            image(&g)
        })
        .collect();
    let draw = move |area: f64, x: f64, y: f64, size: f64| {
        // The keeper rigs stand 1.28–1.52 hero heights. Feather in by size
        // so a large foreground fighter never crosses a hard opacity cutoff.
        if size > 1.2 {
            c.save();
            c.set_global_alpha(c.global_alpha() * f64::min(1.0, (size - 1.2) / 0.16));
            stretch(
                &c,
                &image(&canopy),
                x - size * 1.13,
                y - size * 1.66,
                size * 2.19,
                size * 1.6,
            );
            c.restore();
        }
        let w = size * 0.87;
        let h = size * 0.81;
        stretch(
            &c,
            &brushes[area as usize % brushes.len()],
            x - w,
            y - h - size * 0.6,
            2.0 * w,
            2.0 * h,
        );
    };
    Closure::wrap(Box::new(draw) as Box<dyn Fn(f64, f64, f64, f64)>).into_js_value()
}

// Joints of the painted deck in causeway.webp pixels, back row first. The
// fracture opens along these seams instead of drawing a pattern over them.
const ROWS: [f64; 7] = [160., 179., 199., 227., 260., 301., 345.];
const JOINTS: [&[f64]; 6] = [
    &[100., 245., 440., 580., 755., 900., 1120., 1240., 1425., 1610.],
    &[105., 243., 435., 598., 755., 905., 1035., 1160., 1318., 1480.],
    &[120., 290., 455., 680., 790., 965., 1108., 1220., 1373., 1615.],
    &[50., 240., 395., 552., 755., 908., 1165., 1318., 1535.],
    &[105., 318., 640., 950., 1125., 1470., 1655.],
    &[120., 415., 585., 750., 930., 995., 1280., 1480.],
];
const TILE: f64 = 5.84;
const DECK_TOP: f64 = -0.89;
const PX: f64 = TILE / 1624.;

/// Broken flagstones around a blow. `c` has its origin at the impact, one
/// hero height per unit. `road` is the impact's position along the deck.
pub(crate) fn fracture(
    c: &Context,
    road: f64,
    y: f64,
    radius: f64,
    age: f64,
    seed: f64,
    glow: Option<&str>,
    pit: bool,
) {
    let alpha = c.global_alpha();
    let local = road.rem_euclid(TILE);
    let n = |k: f64| crate::strike_fx::hash(seed, k) - 0.5;
    c.save();
    c.set_line_join("bevel");
    c.set_line_cap("round");
    let wash = |color: &str| {
        let g = c
            .create_radial_gradient(0., 0., 0., 0., 0., radius)
            .unwrap_throw();
        for (at, a) in [(0., "ff"), (0.45, "d8"), (1., "00")] {
            g.add_color_stop(at, &format!("{color}{a}")).unwrap_throw();
        }
        g
    };
    let (ink, lip, heat_ink) = (wash("#0c0a14"), wash("#a99c94"), wash(glow.unwrap_or("#ffffff")));
    let trace = |points: &[(f64, f64)], width: f64, color: &web_sys::CanvasGradient, shift: f64| {
        c.begin_path();
        for &(px, py) in points {
            c.line_to(px, py + shift);
        }
        c.set_line_width(width);
        c.set_stroke_style_canvas_gradient(color);
        c.stroke();
    };
    for (r, joints) in JOINTS.iter().enumerate() {
        let (top, bottom) = (DECK_TOP + ROWS[r] * PX - y, DECK_TOP + ROWS[r + 1] * PX - y);
        let depth = (top + bottom) * 0.5;
        for (j, &joint) in joints.iter().enumerate() {
            let next = joints.get(j + 1).copied().unwrap_or(joints[0] + 1624.);
            let mut a = (joint - 40.) * PX - local;
            let mut b = (next - 40.) * PX - local;
            // The deck repeats. Take the copy of the slab nearest the blow.
            let turn = ((a + b) * 0.5 / TILE).round() * TILE;
            a -= turn;
            b -= turn;
            let near = 0f64.clamp(a, b);
            let reach = near.hypot(depth * 3.1) / radius;
            if reach >= 1. {
                continue;
            }
            let force = 1. - reach;
            let open = crate::combat_fx::ease((age - 0.05 * reach) / 0.05);
            if open <= 0. {
                continue;
            }
            let id = (r * 17 + j) as f64;
            // Each loose slab settles a little out of true.
            let drop = 0.016 * force * n(id) * 2. * open;
            let tilt = 0.028 * force * n(id + 3.) * 2. * open;
            let inset = 0.012;
            let slab = [
                (a + inset, top + 0.008 + drop - tilt),
                (b - inset, top + 0.008 + drop + tilt),
                (b - inset * 0.4, bottom - 0.008 + drop + tilt),
                (a + inset * 0.4, bottom - 0.008 + drop - tilt),
                (a + inset, top + 0.008 + drop - tilt),
            ];
            let seam = (0.004 + 0.024 * force * force) * open;
            c.set_global_alpha(alpha * (0.3 + 0.7 * force));
            // Some slabs sink into shade. Only loose ones open a full seam.
            if n(id + 21.) > 0.1 {
                c.set_global_alpha(alpha * 0.3 * force);
                c.begin_path();
                for &(px, py) in &slab {
                    c.line_to(px, py);
                }
                c.set_fill_style_canvas_gradient(&ink);
                c.fill();
                c.set_global_alpha(alpha * (0.3 + 0.7 * force));
            }
            let loose = pit && n(id + 9.) + 0.5 < force * 1.3;
            trace(if loose { &slab[..] } else { &slab[1..4] }, if pit { seam } else { 0.5 * seam }, &ink, 0.);
            if loose {
                trace(&slab[..2], 0.004 + 0.005 * force, &lip, 0.5 * seam + 0.004);
            }
            // Splits run from the corner nearest the blow to the far edge.
            let from = (near, 0f64.clamp(top, bottom));
            let splits = if !pit {
                (force > 0.62) as i32
            } else if force > 0.6 {
                3
            } else {
                (force > 0.25) as i32
            };
            for k in 0..splits {
                let s = id * 5. + k as f64;
                let across = n(s) + 0.5;
                let end = match k % 3 {
                    0 => (a + (b - a) * across, if depth < 0. { top } else { bottom }),
                    1 => (if near - a > b - near { a } else { b }, top + (bottom - top) * across),
                    _ => (a + (b - a) * across, if depth < 0. { bottom } else { top }),
                };
                let mut line = [from; 5];
                for (q, p) in line.iter_mut().enumerate() {
                    let u = q as f64 / 4. * open;
                    let bend = (u * std::f64::consts::PI).sin();
                    *p = (
                        from.0 + (end.0 - from.0) * u + 0.09 * n(s + q as f64 * 7.) * bend,
                        from.1 + (end.1 - from.1) * u + 0.03 * n(s + q as f64 * 11.) * bend,
                    );
                }
                let width = (0.008 + 0.02 * force) * if k == 0 { 1. } else { 0.65 };
                trace(&line, width, &ink, 0.);
                trace(&line, 0.0035, &lip, width * 0.62);
            }
            if glow.is_some() {
                let heat = (1. - age / 0.55).max(0.).powi(2) * force;
                if heat > 0.02 {
                    c.set_global_alpha(alpha * heat);
                    trace(&slab[1..4], 0.012, &heat_ink, 0.);
                }
            }
        }
    }
    if !pit {
        c.restore();
        return;
    }
    // The struck stone is crushed. A few plates stand up around the hollow.
    let pit = radius * 0.15 * crate::combat_fx::ease(age / 0.05);
    c.set_global_alpha(alpha);
    c.set_fill_style_str("#0b0912");
    c.begin_path();
    for i in 0..13 {
        let a = i as f64 / 13. * TAU;
        let r = pit * (0.82 + 0.5 * n(40. + i as f64));
        c.line_to(r * a.cos(), r * 0.27 * a.sin());
    }
    c.fill();
    for i in 0..7 {
        let i = i as f64;
        let a = i / 7. * TAU + n(60. + i);
        let (px, py) = (pit * 1.05 * a.cos(), pit * 0.3 * a.sin());
        let w = pit * (0.24 + 0.2 * (n(70. + i) + 0.5));
        let h = pit * (0.16 + 0.24 * (n(80. + i) + 0.5));
        let lean = w * a.cos() * 0.8;
        for (color, points) in [
            ("#2c2833", [(-w, 0.03 * w), (w, 0.), (w * 0.7 + lean, -h), (-w * 0.5 + lean, -h * 1.15)]),
            ("#8a8488", [(-w * 0.5 + lean, -h * 1.15), (w * 0.7 + lean, -h), (w * 0.5 + lean, -h - 0.2 * w), (-w * 0.35 + lean, -h * 1.15 - 0.16 * w)]),
        ] {
            c.begin_path();
            for (qx, qy) in points {
                c.line_to(px + qx, py + qy);
            }
            c.close_path();
            c.set_fill_style_str(color);
            c.fill();
        }
    }
    c.restore();
}

#[wasm_bindgen]
pub fn terrain(stone_art: J, bank: J, props: J) -> J {
    let road = paving(stone_art);
    let fire = halo("#ff821c");
    let ember = halo("#ffbf4e");
    let corruption = halo("#cb2057");
    let mut last_area = -1.0;
    let mut veil = J::UNDEFINED;
    let mut fog = J::UNDEFINED;
    let landscape = move |context: J, frame: J| {
        let c = ctx(&context);
        let [w, h, floor, body, stage_index] =
            ["w", "h", "floor", "body", "stageIndex"].map(|key| scalar(&frame, key));
        let menu = crate::flag(&frame, "menu");
        let reduced = crate::flag(&frame, "reduced");
        let index = stage_index % ATMOSPHERES.len() as f64;
        let [beam, tint, mist] = ATMOSPHERES[index as usize];
        let area = if menu { -2.0 } else { index };
        if area != last_area {
            veil = air(index, menu);
            fog = halo(beam);
            last_area = area;
        }
        stretch(c, &veil, 0.0, 0.0, w, floor);
        // Work in the orthographic camera's units, one player height at a time.
        c.save();
        c.translate(0.0, floor).unwrap_throw();
        c.scale(body, body).unwrap_throw();
        let width = w / body;
        let bottom = (h - floor) / body;
        let scroll = scalar(&frame, "scroll") / body;
        let time = if reduced { 0.0 } else { scalar(&frame, "t") };
        let taint = f64::min(1.0, stage_index / 8.0);
        let souls = if index >= 6.0 { &fog } else { &corruption };
        c.set_fill_style_str("#040a18");
        c.fill_rect(0.0, -0.05, width, bottom + 0.06);
        let glow = |img: &J, x: f64, y: f64, rx: f64, ry: f64, a: f64| {
            c.set_global_alpha(a);
            stretch(c, img, x - rx, y - ry, 2.0 * rx, 2.0 * ry);
            c.set_global_alpha(1.0);
        };
        let prop = |n: f64, x: f64, y: f64, size: f64, flip: bool| {
            let (sx, sw) = match n as i32 {
                0 => (0., 300.),
                1 => (305., 295.),
                2 => (615., 262.),
                3 => (880., 320.),
                _ => return,
            };
            let pw = (size * sw) / 400.0;
            c.save();
            c.translate(x, y).unwrap_throw();
            if flip {
                c.scale(-1.0, 1.0).unwrap_throw();
            }
            crop(
                c,
                &props,
                [sx, 0.0, sw, 400.0],
                [-pw / 2.0, -size, pw, size],
            );
            c.restore();
        };
        let spacing = if index >= 6.0 { 3.87 } else { 2.74 };
        let offset = scroll * 0.87;
        let first = f64::floor(offset / spacing);
        let fixture = |x: f64, n: f64, flip: bool| {
            if n == 3.0 {
                prop(3.0, x, -0.29, 1.16, flip);
                return;
            }
            let height = if n == 2.0 { 0.64 } else { 0.55 };
            prop(n, x, -0.31, height, flip);
            if n < 2.0 {
                let pulse = 0.93 + 0.05 * sin(12.0 * time + x) + 0.02 * sin(22.0 * time);
                glow(
                    &fire,
                    x,
                    -0.31 - height * (if n == 1.0 { 0.71 } else { 0.55 }),
                    0.56,
                    0.58,
                    0.56 * pulse,
                );
                glow(
                    &ember,
                    x,
                    -0.31 - height * (if n == 1.0 { 0.71 } else { 0.55 }),
                    0.2,
                    0.15,
                    0.43 * pulse,
                );
            }
        };
        if menu {
            fixture(0.22, 2.0, true);
            fixture(width - 0.22, 2.0, false);
        } else {
            for i in steps_from(first - 1.0, first + f64::ceil(width / spacing), 1.0, true) {
                let x = 0.68 + i * spacing - offset;
                let kind = match index as i32 {
                    6 => 2.0,
                    7 => i % 2.0,
                    8 => 0.0,
                    _ => (i + stage_index) % 4.0,
                };
                fixture(x, kind, i % 2.0 == 1.0);
            }
        }
        for j in steps_from(0.0, 3.0, 1.0, false) {
            let x = (0.1 + j * 0.36 + 0.06 * sin(time * 0.27 + j * 6.1)) * width;
            glow(
                &fog,
                x,
                -0.76 - 0.14 * sin(time * 0.5 + j),
                width * 0.36,
                0.62,
                0.14,
            );
        }
        // Five rows of flagstones span about three standing heights at a 14°
        // camera angle. Keep all rows locked to the actor's planted foot speed.
        let tile = 5.84;
        let top = -0.89;
        let tile_h = (tile * scalar(&road, "height")) / scalar(&road, "width");
        for x in steps_from(-(scroll % tile), width, tile, false) {
            stretch(c, &road, x, top, tile + 1.0 / body, tile_h);
        }
        // Veil the high-contrast props and back edge of the road while
        // keeping the contact plane clear of fog.
        let valley = c.create_linear_gradient(0.0, -1.61, 0.0, -0.08);
        stop(&valley, 0.0, &format!("{mist}00"));
        stop(
            &valley,
            0.49,
            &format!("{}{}", mist, (if menu { "19" } else { "31" })),
        );
        stop(&valley, 0.77, &format!("{mist}19"));
        stop(&valley, 1.0, &format!("{mist}00"));
        c.set_fill_style_canvas_gradient(&valley);
        c.fill_rect(0.0, -1.61, width, 1.53);
        let tone = c.create_linear_gradient(0.0, -0.35, 0.0, 1.24);
        stop(&tone, 0.0, tint);
        stop(&tone, 0.36, tint);
        stop(&tone, 0.47, "#070a2321");
        stop(&tone, 0.72, "#04091b86");
        stop(&tone, 1.0, "#040a18");
        c.set_fill_style_canvas_gradient(&tone);
        c.fill_rect(0.0, -0.35, width, bottom + 0.36);
        if !menu {
            for i in steps_from(first - 1.0, first + f64::ceil(width / spacing), 1.0, true) {
                if index == 6.0 || (index < 6.0 && (i + stage_index) % 4.0 >= 2.0) {
                    continue;
                }
                let x = 0.68 + i * spacing - offset;
                glow(&fire, x, -0.22, 0.55, 0.16, 0.35);
                glow(&ember, x, 0.01, 0.15, 0.39, 0.19);
            }
        }
        // Reeds and rocks on the near bank move faster than the playable deck.
        let step = if menu { width } else { 3.62 };
        let drift = scroll * 1.28;
        for i in steps_from(
            f64::floor(drift / step) - 1.0,
            (width + drift + 2.0) / step,
            1.0,
            true,
        ) {
            let x = i * step - drift;
            let low = !menu && i % 2.0 != 0.0;
            let y = 0.36 + 0.06 * sin(i * 3.7);
            crop(
                c,
                &bank,
                [
                    0.0,
                    (if low { 210.0 } else { 0.0 }),
                    1200.0,
                    (if low { 190.0 } else { 208.0 }),
                ],
                [x - 1.82, y, 3.63, 0.61],
            );
            if !low {
                let center = x
                    + (if menu {
                        if i == 0.0 {
                            0.34
                        } else {
                            -0.34
                        }
                    } else {
                        0.09
                    });
                prop(1.0, center, 0.95, 0.67, false);
                glow(
                    &fire,
                    center,
                    0.48,
                    0.56,
                    0.45,
                    0.52 + 0.07 * sin(time * 15.0),
                );
            }
            // A sickly underglow spreads beneath the roots in later circuits.
            if taint > 0.0 {
                glow(
                    souls,
                    x + 1.3,
                    0.52,
                    1.7,
                    0.59,
                    taint * (0.31 + 0.06 * sin(time * 2.0 + i)),
                );
            }
        }
        let dark = c.create_linear_gradient(0.0, 0.32, 0.0, 1.04);
        stop(&dark, 0.0, "#03081900");
        stop(&dark, 0.51, "#0509194f");
        stop(&dark, 1.0, "#040a18");
        c.set_fill_style_canvas_gradient(&dark);
        c.fill_rect(0.0, 0.32, width, bottom);
        // Sparse live coals above the stone lip.
        let count = 12.0 + f64::min(10.0, stage_index * 2.0);
        for i in steps_from(0.0, count, 1.0, false) {
            let phase = (i * 0.395 + time * (0.21 + 0.024 * (i % 5.0))) % 1.0;
            let x = ((((i * 0.618 - scroll * 0.092 + 0.028 * sin(phase * 6.0 + i)) % 1.0) + 1.0)
                % 1.0)
                * width;
            let y = 0.85 - phase * (0.58 + 0.28 * (i % 3.0));
            let r = 0.009 + 0.005 * (i % 3.0);
            let a = sin(phase * PI);
            let cursed = i % 5.0 < 3.0 * taint;
            glow(
                if cursed { souls } else { &ember },
                x,
                y,
                r * 4.0,
                r * 4.0,
                0.34 * a,
            );
            c.set_global_alpha(a);
            c.set_fill_style_str(if index >= 6.0 {
                beam
            } else {
                if cursed {
                    "#ff556a"
                } else {
                    if truth(i % 3.0) {
                        "#ff9835"
                    } else {
                        "#fff9bc"
                    }
                }
            });
            let drift = r * (0.61 + sin(i + time * 2.1));
            c.begin_path();
            c.move_to(x, y);
            c.quadratic_curve_to(x + r + drift, y + r, x + drift, y + r * 2.4);
            c.quadratic_curve_to(x - r, y + r, x, y);
            c.fill();
        }
        c.restore();
    };
    Closure::wrap(Box::new(landscape) as Box<dyn FnMut(J, J)>).into_js_value()
}
