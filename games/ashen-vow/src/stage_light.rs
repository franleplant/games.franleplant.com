//! Directional stage exposure, reflected spell light and sumi-e impact frames.
#![allow(clippy::approx_constant, deprecated)]
use crate::canvas::*;

// Sky, directional key and diffuse paving reflection, in panorama order.
const LANTERNS: [[u32; 3]; 9] = [
    [0xc6d3f2, 0xffb674, 0xffa93e],
    [0xb5caff, 0xff985e, 0xbf8b81],
    [0xc2dbff, 0x9becff, 0x54baff],
    [0xdeefea, 0xffc373, 0xeeb568],
    [0xe7c2ee, 0xff779b, 0xd47a86],
    [0xa9c6ff, 0x49ffdd, 0x54dcee],
    [0x95ceef, 0x56fff4, 0x66cfff],
    [0xd2c6ff, 0xff958f, 0xb68bc2],
    [0xf1ada6, 0xff6c19, 0xff7428],
];
type Rgb = [f64; 3];
struct Daylight {
    direction: Rgb,
    fill: Rgb,
    key: Rgb,
    stones: Rgb,
    cast: f64,
}

fn unpack(value: u32) -> Rgb {
    [
        (value >> 16) as f64,
        ((value >> 8) & 255) as f64,
        (value & 255) as f64,
    ]
}

fn rgb(value: u32) -> Rgb {
    unpack(value).map(|v| v * (1.0 / 255.0))
}
fn lerp(a: Rgb, b: Rgb, t: f64) -> Rgb {
    std::array::from_fn(|i| a[i] + (b[i] - a[i]) * t)
}
fn luma([r, g, b]: Rgb) -> f64 {
    r * 0.213 + g * 0.715 + b * 0.072
}
fn expose(color: Rgb, brightness: f64) -> Rgb {
    let scale = brightness / luma(color);
    color.map(|v| v * scale)
}

fn daylight(index: usize) -> Daylight {
    let [sky, sun, stone] = LANTERNS[index];
    let area = index as f64;
    let snow = crate::stage::snow_stage(area);
    let low = matches!(index, 1 | 4 | 7..);
    let x = sun_side(area) * if low { 0.88 } else { 0.76 };
    let y = if snow {
        0.79
    } else if low {
        0.44
    } else {
        0.66
    };
    let z = 0.34;
    let norm = 1.0 / (x * x + y * y + z * z).sqrt();
    let direction = [x * norm, y * norm, z * norm];
    // Keep the local hue while matching diffuse exposure across panoramas.
    let fill = expose(
        lerp(rgb(sky), [0.39, 0.5, 1.0], if snow { 0.36 } else { 0.53 }),
        0.76,
    );
    let key = expose(
        lerp(rgb(sun), [1.0, 0.72, 0.41], if snow { 0.61 } else { 0.68 }),
        0.9,
    );
    // Filter the key through the stone and sky. Snow returns more diffuse
    // light and a low sun lengthens the cast inside its soft penumbra.
    let bounce = lerp(
        lerp(rgb(stone), fill, if snow { 0.39 } else { 0.23 }),
        key,
        0.08,
    );
    let stones = expose(
        bounce,
        if snow {
            0.75
        } else if low {
            0.52
        } else {
            0.61
        },
    );
    let cast = -sun_side(area)
        * if low {
            0.94
        } else if snow {
            0.73
        } else {
            0.83
        };
    Daylight {
        direction,
        fill,
        key,
        stones,
        cast,
    }
}

fn sunlight() -> J {
    fn init() -> J {
        js(LANTERNS
            .iter()
            .enumerate()
            .map(|(index, [sky, sun, _])| {
                let d = daylight(index);
                let record = object();
                for (name, value) in [
                    ("direction", d.direction),
                    ("fill", d.fill),
                    ("key", d.key),
                    ("stones", d.stones),
                ] {
                    put(&record, name, construct("Vector3", &value.map(js)));
                }
                put(&record, "cast", d.cast);
                put(&record, "skyColor", format!("#{sky:06x}"));
                put(&record, "lanternColor", format!("#{sun:06x}"));
                record
            })
            .collect::<js_sys::Array>())
    }
    thread_local! { static LIGHTS: J = init(); }
    LIGHTS.with(Clone::clone)
}

fn set_rgb(target: J, value: f64) -> J {
    method(&target, "set", &unpack(value as u32).map(js));
    method(&target, "multiplyScalar", &[js(1.0 / 255.0)])
}

// Camera-space portrait keys face into the duel. Keep these returns in
// linear light, independent of the panorama and spell exposure.
pub(crate) fn portrait_light() -> J {
    fn init() -> J {
        {
            let record = object();
            put(&record, "hero", {
                let record = object();
                put(
                    &record,
                    "key",
                    method(
                        &construct("Vector3", &[js(0.55), js(0.69), js(0.56)]),
                        "normalize",
                        &[],
                    ),
                );
                put(
                    &record,
                    "fill",
                    construct("Vector3", &[js(0.036), js(0.059), js(0.127)]),
                );
                record
            });
            put(&record, "lord", {
                let record = object();
                put(
                    &record,
                    "key",
                    method(
                        &construct("Vector3", &[js(-0.62), js(0.64), js(0.51)]),
                        "normalize",
                        &[],
                    ),
                );
                put(
                    &record,
                    "fill",
                    construct("Vector3", &[js(0.047), js(0.068), js(0.132)]),
                );
                record
            });
            put(&record, "oni", {
                let record = object();
                put(
                    &record,
                    "key",
                    method(
                        &construct("Vector3", &[js(-0.46), js(0.58), js(0.67)]),
                        "normalize",
                        &[],
                    ),
                );
                put(
                    &record,
                    "fill",
                    construct("Vector3", &[js(0.083), js(0.068), js(0.104)]),
                );
                record
            });
            record
        }
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

const FIRE: f64 = 0xff5515 as f64;

const KATANA: f64 = 0xffcf85 as f64;

const BLOOD: f64 = 0xf21a39 as f64;

const ICE: f64 = 0x25d5ff as f64;

const LIGHTNING: f64 = 0xab55ff as f64;

const JADE: f64 = 0x30ff9c as f64;

const STAR: f64 = 0xffbd39 as f64;

const GOLD: f64 = 0xffbe40 as f64;

pub(crate) fn swatch() -> J {
    fn init() -> J {
        {
            let record = object();
            put_at(&record, js(crate::fx::CUT as f64), js(KATANA));
            put_at(&record, js(crate::fx::FINISH as f64), js(KATANA));
            put_at(&record, js(crate::fx::RIPOSTE as f64), js(GOLD));
            put_at(&record, js(crate::fx::DASH as f64), js(0xff1234 as f64));
            put_at(&record, js(crate::fx::TIDE as f64), js(0x22f6ff as f64));
            put_at(&record, js(crate::fx::BOLT as f64), js(LIGHTNING));
            put_at(&record, js(crate::fx::BLOOM as f64), js(JADE));
            put_at(&record, js(crate::fx::FURY as f64), js(BLOOD));
            put_at(&record, js(crate::fx::HIT as f64), js(FIRE));
            put_at(&record, js(crate::fx::EVADE as f64), js(ICE));
            put_at(&record, js(crate::fx::FROST as f64), js(ICE));
            put_at(&record, js(crate::fx::SHATTER as f64), js(ICE));
            put_at(&record, js(crate::fx::STORM as f64), js(STAR));
            put_at(&record, js(crate::fx::STAR as f64), js(STAR));
            put_at(&record, js(crate::fx::REFLECT as f64), js(JADE));
            put_at(&record, js(crate::fx::EMBER as f64), js(FIRE));
            put_at(&record, js(crate::fx::PARRY as f64), js(ICE));
            record
        }
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

pub(crate) fn guardian() -> J {
    fn init() -> J {
        array(&[
            js(FIRE),
            js(ICE),
            js(KATANA),
            js(0xff527d as f64),
            js(LIGHTNING),
            js(GOLD),
            js(0x71bdff as f64),
            js(0xff3675 as f64),
            js(FIRE),
        ])
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

fn impact_element(m: J) -> J {
    if (get(&m, "cause") == js(crate::fx::FURY as f64)) && crate::flag(&m, "damage") {
        return js(crate::fx::FURY as f64);
    }
    if (scalar(&m, "kind") == (crate::fx::REFLECT as f64))
        || ((scalar(&m, "kind") == (crate::fx::HIT as f64)) && (!crate::flag(&m, "damage")))
    {
        return js(crate::fx::BLOOM as f64);
    }
    if (((scalar(&m, "kind") >= (crate::fx::DASH as f64))
        && (scalar(&m, "kind") <= (crate::fx::BLOOM as f64)))
        || (scalar(&m, "kind") == (crate::fx::SHATTER as f64)))
        || (scalar(&m, "kind") == (crate::fx::STAR as f64))
    {
        return get(&m, "kind");
    }
    J::UNDEFINED
}

#[wasm_bindgen(js_name=impactHue)]
pub fn impact_hue(m: J, element: J) -> f64 {
    let element = if element.is_undefined() {
        impact_element(m.clone())
    } else {
        element
    };
    if (element.clone() == js(crate::fx::BOLT as f64))
        && (get(&get(&m, "held"), "soaked")).is_truthy()
    {
        return 0x31eeff as f64;
    }
    if element.is_truthy() {
        return num(&lookup(&swatch(), element.clone()));
    }
    if scalar(&m, "target") == (-6.0) {
        return num(&lookup(&guardian(), {
            let lhs = get(&m, "keeper");
            if lhs.is_undefined() || lhs.is_null() {
                js(0.0)
            } else {
                lhs
            }
        }));
    }
    {
        let key_value = crate::combat_fx::contact_type(m.clone());
        if key_value == js("steel") || key_value == js("armor") {
            GOLD
        } else if key_value == js("magic") {
            ICE
        } else if key_value == js("ink") {
            BLOOD
        } else if key_value == js("guard") {
            JADE
        } else {
            {
                let lhs = lookup(&swatch(), {
                    let lhs = get(&m, "cause");
                    if lhs.is_undefined() || lhs.is_null() {
                        get(&m, "kind")
                    } else {
                        lhs
                    }
                });
                if lhs.is_undefined() || lhs.is_null() {
                    GOLD
                } else {
                    num(&lhs)
                }
            }
        }
    }
}

fn conjure(move_id: f64) -> f64 {
    {
        let key_value = move_id;
        if key_value == (crate::attack::ORB as f64)
            || key_value == (crate::attack::RAIN as f64)
            || key_value == (crate::attack::BLIZZARD as f64)
            || key_value == (crate::attack::WALL as f64)
        {
            ICE
        } else if key_value == (crate::attack::HEX as f64)
            || key_value == (crate::attack::RITUAL as f64)
            || key_value == (crate::attack::VOLLEY as f64)
            || key_value == (crate::attack::BLINK as f64)
        {
            LIGHTNING
        } else if key_value == (crate::attack::TOLL as f64)
            || key_value == (crate::attack::BRACE as f64)
        {
            GOLD
        } else if key_value == (crate::attack::ROOTS as f64)
            || key_value == (crate::attack::MIRROR as f64)
        {
            BLOOD
        } else if key_value == (crate::attack::BARRAGE as f64) {
            JADE
        } else {
            FIRE
        }
    }
}

// The same reflected hue reaches the paving and the underside of armor.
// Separate Bolt's hot core from its opposing fringe on wet and dry hits.
fn reflected_hue(lamp: J) -> f64 {
    if get(&lamp, "element") != js(crate::fx::BOLT as f64) {
        return scalar(&lamp, "rgb");
    }
    if scalar(&lamp, "rgb") == LIGHTNING {
        0x32dcff as f64
    } else {
        LIGHTNING
    }
}

// Favor nearby spell colors over steel and ambient light in the two
// shader slots. Keep the screen-blended reflection at its own exposure.
fn spell_gain(element: J) -> f64 {
    {
        let key_value = element.clone();
        if key_value == js(crate::fx::BOLT as f64)
            || key_value == js(crate::fx::DASH as f64)
            || key_value == js(crate::fx::FURY as f64)
        {
            1.68
        } else if key_value == js(crate::fx::TIDE as f64)
            || key_value == js(crate::fx::BLOOM as f64)
            || key_value == js(crate::fx::EMBER as f64)
        {
            1.48
        } else {
            1.0
        }
    }
}

fn road_power(lamp: J) -> f64 {
    road_gain(
        scalar(&lamp, "power"),
        scalar(&lamp, "y"),
        scalar(&lamp, "radius"),
        crate::flag(&lamp, "element"),
    )
}
fn road_gain(power: f64, y: f64, radius: f64, element: bool) -> f64 {
    let height: f64 = y.abs() / radius;
    power
        * (if element {
            1.0 / (1.0 + ((1.65 * height) * height))
        } else {
            crate::combat_fx::clamp(1.0 - (height / 1.26))
        })
}

fn focal_point(source: J, ratio: f64) -> J {
    let mark = get(&source, "mark");
    {
        let lhs = get(&mark, "contact");
        if lhs.is_undefined() || lhs.is_null() {
            {
                let record = object();
                put(&record, "x", js(scalar(&mark, "x") * ratio));
                put(&record, "y", get(&mark, "y"));
                record
            }
        } else {
            lhs
        }
    }
}

// Dry brush bundles share a vanishing point. Vary pressure, the split
// between bristles and the length of the unpainted tip, never the clock.
#[wasm_bindgen(js_name=inkBackdrop)]
pub fn ink_backdrop(c: &Context, frame: J, ratio: f64) {
    let source = frame.clone();
    let mark = get(&source, "mark");
    let tier = scalar(&source, "tier");
    let style = get(&source, "style");
    let paper: bool = crate::flag(&source, "paper");
    let accent = get(&source, "accent");
    let source = focal_point(frame.clone(), ratio);
    let x = scalar(&source, "x");
    let y = scalar(&source, "y");
    let winter: bool = style.clone() == js("winter");
    let moon: bool = style.clone() == js("moon");
    let black: J = if winter { js("#101342") } else { js("#060509") };
    let white: J = if winter { js("#efffff") } else { js("#fffef3") };
    let line: J = if paper { black.clone() } else { white.clone() };
    let source = js(c.canvas().unwrap_throw());
    let width = scalar(&source, "width");
    let height = scalar(&source, "height");
    let span: f64 = hypot(width, height) / num(&get(&js(c.get_transform().unwrap_throw()), "a"));
    c.save();
    c.reset_transform().unwrap_throw();
    if tier == 1.0 {
        c.set_global_composite_operation("color").unwrap_throw();
        c.set_fill_style_str("#777");
        c.fill_rect(0.0, 0.0, width, height);
        c.set_global_composite_operation("source-over")
            .unwrap_throw();
        c.set_fill_style_str("#101227ac");
    } else {
        c.set_fill_style(
            &(if paper {
                if winter {
                    white.clone()
                } else {
                    js("#fff0bd")
                }
            } else {
                black.clone()
            }),
        );
    }
    c.fill_rect(0.0, 0.0, width, height);
    c.restore();
    c.save();
    c.translate(x, y).unwrap_throw();
    if moon || (style.clone() == js("sun")) {
        c.save();
        c.rotate(-0.58).unwrap_throw();
        c.set_fill_style(&accent);
        c.begin_path();
        c.arc(0.0, 0.0, 1.2, 0.0, PI * 2.0).unwrap_throw();
        c.fill();
        c.set_fill_style(&black);
        c.begin_path();
        c.arc(
            if moon { 0.23 } else { 0.0 },
            0.0,
            if moon { 1.17 } else { 1.08 },
            0.0,
            PI * 2.0,
        )
        .unwrap_throw();
        c.fill();
        c.restore();
    }
    let seed = scalar(&mark, "id") + round(scalar(&mark, "tick") * (crate::FPS as f64));
    let count: f64 = if tier == 1.0 { 46.0 } else { 53.0 };
    for i in steps_from(0.0, count, 1.0, false) {
        let n: f64 = seed + (i * 13.71);
        let heavy: bool = (i % 4.0) == 0.0;
        let tip: f64 = (if heavy { 0.38 } else { 0.81 }) + (0.71 * (1.0 + cos(n * 3.2)));
        let end: f64 = if truth(i % 3.0) {
            span
        } else {
            (tip + 1.4) + sin(n)
        };
        let pressure: f64 = (if heavy { 0.057 } else { 0.016 }) * (1.12 + (0.63 * sin(n * 5.0)));
        c.save();
        c.rotate(((2.0 * PI) * (i + (0.46 * sin(n)))) / count)
            .unwrap_throw();
        let colored: bool = ((i % 5.0) == 1.0) || ((style.clone() == js("sun")) && heavy);
        c.set_fill_style(
            &(if (tier == 1.0) && truth(i % 3.0) {
                black.clone()
            } else if colored {
                accent.clone()
            } else {
                line.clone()
            }),
        );
        c.begin_path();
        for j in steps_from(0.0, if heavy { 7.0 } else { 3.0 }, 1.0, false) {
            let start: f64 = tip + (j * (0.28 + (0.22 * sin(n + j))));
            if end <= start {
                continue;
            }
            let edge: f64 = pressure * (if truth(j) { 0.86 + (j * 0.21) } else { 0.0 });
            let w: f64 = pressure
                * (if truth(j) {
                    0.11 + (0.07 * cos(j * n))
                } else {
                    1.0
                });
            let shoulder: f64 = crate::combat_fx::mix(start, end, 0.59 + (0.21 * cos(n + j)));
            c.move_to(start, start * edge);
            c.line_to(shoulder, shoulder * (edge - (w * 0.15)));
            c.line_to(end, end * (edge + (w * 0.38)));
            c.line_to(shoulder, shoulder * (edge + w));
            c.close_path();
        }
        c.fill();
        if (moon && truth(i % 3.0)) || ((tier == 1.0) && heavy) {
            if moon && truth(i % 2.0) {
                c.set_fill_style(&accent);
            }
            let center: f64 = 1.64 + (1.17 * sin(n));
            for j in 0..9 {
                let j = f64::from(j);
                let r: f64 = 0.006 + (0.04 * pow(cos(n + j), 8.0));
                c.begin_path();
                c.ellipse(
                    center + (0.4 * sin((7.0 * n) + j)),
                    0.12 * cos(j * n),
                    r * (if truth(j) { 1.4 } else { 4.0 }),
                    r,
                    0.0,
                    0.0,
                    2.0 * PI,
                )
                .unwrap_throw();
                c.fill();
            }
        }
        if ((tier == 2.0) || winter) && heavy {
            // Chipped edges and forked cracks, with a second ice facet.
            c.scale(1.0 + (0.39 * cos(n)), sin(n) * 1.19).unwrap_throw();
            c.begin_path();
            c.move_to(0.1, 0.0);
            c.line_to(0.96, -0.21);
            c.line_to(0.88, -0.08);
            c.line_to(1.47, -0.34);
            c.line_to(2.76, -0.19);
            c.line_to(1.54, -0.26);
            c.line_to(1.84, 0.06);
            c.line_to(1.44, -0.25);
            c.line_to(0.7, if winter { 0.18 } else { 0.03 });
            c.line_to(0.83, -0.14);
            c.fill();
            if winter {
                c.set_fill_style(&accent);
                c.begin_path();
                c.move_to(0.7, 0.18);
                c.line_to(1.44, -0.25);
                c.line_to(2.38, 0.02);
                c.line_to(1.1, -0.02);
                c.fill();
            }
        }
        c.restore();
    }
    c.restore();
    // The caller restores this after the transparent actor layer. Crush
    // midtones on the models alone, keeping the canvas HUD in full color.
    c.set_filter(&text(
        &(if paper {
            js("grayscale(1) brightness(0.65) contrast(3)")
        } else {
            js("grayscale(1) brightness(1.18) contrast(2.2) invert(1)")
        }),
    ));
}

#[wasm_bindgen(js_name=inkContact)]
pub fn ink_contact(c: &Context, frame: J, ratio: f64) {
    let source = frame.clone();
    let mark = get(&source, "mark");
    let tier = scalar(&source, "tier");
    let accent = get(&source, "accent");
    let style = get(&source, "style");
    let paper: bool = crate::flag(&source, "paper");
    let source = focal_point(frame.clone(), ratio);
    let x = scalar(&source, "x");
    let y = scalar(&source, "y");
    let axis: f64 = {
        let lhs = get(&get(&mark, "contact"), "angle");
        if lhs.is_undefined() || lhs.is_null() {
            if scalar(&mark, "kind") == (crate::fx::FINISH as f64) {
                0.48
            } else {
                -0.52
            }
        } else {
            num(&lhs)
        }
    };
    let cross: f64 = {
        let lhs = get(&get(&mark, "contact"), "crossing");
        if lhs.is_undefined() || lhs.is_null() {
            axis + 1.39
        } else {
            num(&lhs)
        }
    };
    c.save();
    c.translate(x, y).unwrap_throw();
    for entry in items(&array(&[js(axis), js(cross)])) {
        let angle = num(&entry);
        c.save();
        c.rotate(angle).unwrap_throw();
        let sweep: bool = (style.clone() == js("moon")) || (style.clone() == js("boss"));
        let length: f64 = (if sweep {
            3.6
        } else if tier == 1.0 {
            1.05
        } else {
            1.86
        }) * (if angle == axis { 1.0 } else { 0.68 });
        let bend: f64 = if sweep {
            if angle == axis {
                0.96
            } else {
                -0.68
            }
        } else {
            0.0
        };
        for entry in items(&array(&[js(-1.0), js(1.0)])) {
            let side = num(&entry);
            c.save();
            c.scale(length * side, 1.0).unwrap_throw();
            for entry in items(&array(&[js(false), js(true)])) {
                let core: bool = (entry).is_truthy();
                let w: f64 = if core {
                    0.022
                } else if sweep {
                    0.068
                } else {
                    0.052
                };
                c.set_fill_style(&(if core { js("#fff") } else { accent.clone() }));
                c.begin_path();
                c.move_to(0.0, -w);
                c.quadratic_curve_to(0.6, (-w) * 0.66, 1.0, bend);
                c.quadratic_curve_to(0.58, w * 0.33, 0.0, w);
                c.fill();
            }
            c.restore();
        }
        c.restore();
    }
    c.rotate(axis + 0.7).unwrap_throw();
    c.set_fill_style(&(if paper { js("#111131") } else { js("#fff") }));
    c.begin_path();
    for i in 0..8 {
        let i = f64::from(i);
        let radius: f64 = if truth(i % 2.0) { 0.058 } else { 0.22 };
        c.line_to(radius * cos((i * PI) / 4.0), radius * sin((i * PI) / 4.0));
    }
    c.fill();
    c.restore();
}

// The landing burst and the ink track share the Lord's extended pass.
fn dash_pass(f: J, a: J) -> f64 {
    let duel: bool = (scalar(&get(&f, "s"), "bossId") == 2.0)
        && (items(&get(&f, "actors")).any(|item| {
            let source = item;
            let e = get(&source, "e");
            scalar(&e, "kind") == 6.0
        }) || items(&get(&f, "marks")).any(|item| {
            let m: J = item;
            (scalar(&m, "target") == (-6.0)) && (scalar(&m, "start") >= scalar(&a, "start"))
        }));
    if duel {
        duel_dash_offset(0.246, scalar(&a, "end"), scalar(&f, "ratio"))
    } else {
        0.0
    }
}

// The painted light enters from the left in the pass, snow and dusk valleys.
#[wasm_bindgen(js_name=sunSide)]
pub fn sun_side(area: f64) -> f64 {
    if ((area == 0.0) || (area == 2.0)) || (area == 4.0) {
        -1.0
    } else {
        1.0
    }
}

#[derive(Default)]
struct StageLight {
    c: J,
    reduced: bool,
    glints: J,
    lamps: J,
    impact: J,
    push_points: J,
    terrace: J,
    breaker: J,
    cast_ink: J,
    blink: J,
    plates: J,
    reflect_tide: J,
    tide: RefCell<J>,
    katana_stroke: J,
    keeper_stroke: J,
    atmosphere: J,
    shade_brush: J,
    ground: J,
    vignette: J,
    contacts: J,
    hero_rig: RefCell<J>,
    lens: J,
    glass: J,
    mask: J,
    frame: RefCell<J>,
    counter: RefCell<J>,
    seal: RefCell<J>,
    seal_hit: RefCell<J>,
    contact_lamps: J,
    sweep_gain: Cell<f64>,
    counter_strength: Cell<f64>,
    detail: Cell<f64>,
    warning: RefCell<J>,
    hero_x: RefCell<J>,
    area: Cell<f64>,
    time: Cell<f64>,
    eclipse: Cell<f64>,
    accent: Cell<f64>,
    previous: J,
    color: J,
    screen_pixel: Cell<f64>,
    lobes: J,
    bloom: J,
    fire_brush: J,
    heat: J,
    hilt: J,
    fire_root: J,
    contact: J,
    brush: J,
    shade: J,
    sole_core: J,
    point: J,
    heel: J,
    steps: J,
}

impl StageLight {
    fn blood_moon(&self, f: J) {
        let age: f64 = ((150.0 - scalar(&get(&f, "s"), "fury")) + scalar(&f, "fraction"))
            / (crate::FPS as f64);
        let pulse: f64 = if self.reduced || (age >= 0.37) {
            0.0
        } else {
            sin((PI * age) / 0.37)
        };
        let radius: f64 =
            crate::overlays::moon_radius(age, if self.reduced { 0.0 } else { scalar(&f, "t") })
                * (0.86 + (0.12 * pulse));
        if radius <= 0.01 {
            return;
        }
        let x = scalar(&get(&f, "hero"), "x") - 0.36;
        let y = scalar(&get(&f, "hero"), "y") - 1.24;
        let view = js(ctx(&self.c).get_transform().unwrap_throw());
        let r: f64 = radius * scalar(&view, "a");
        ctx(&self.glass).clear_rect(
            0.0,
            0.0,
            scalar(&self.lens, "width"),
            scalar(&self.lens, "height"),
        );
        ctx(&self.glass)
            .draw_image_with_html_canvas_element_and_sw_and_sh_and_dx_and_dy_and_dw_and_dh(
                js(ctx(&self.c).canvas().unwrap_throw()).unchecked_ref(),
                (scalar(&view, "e") + (x * scalar(&view, "a"))) + (1.48 * r),
                (scalar(&view, "f") + (y * scalar(&view, "d"))) - r,
                2.0 * r,
                2.0 * r,
                0.0,
                0.0,
                scalar(&self.lens, "width"),
                scalar(&self.lens, "height"),
            )
            .unwrap_throw();
        ctx(&self.glass)
            .set_global_composite_operation("destination-in")
            .unwrap_throw();
        ctx(&self.glass).set_fill_style(&self.mask);
        ctx(&self.glass).fill_rect(
            0.0,
            0.0,
            scalar(&self.lens, "width"),
            scalar(&self.lens, "height"),
        );
        ctx(&self.glass)
            .set_global_composite_operation("source-over")
            .unwrap_throw();
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(
            ctx(&self.c).global_alpha()
                * crate::combat_fx::clamp(
                    (scalar(&get(&f, "s"), "fury") - scalar(&f, "fraction")) / 6.0,
                ),
        );
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                self.lens.unchecked_ref(),
                x - radius,
                y - radius,
                2.0 * radius,
                2.0 * radius,
            )
            .unwrap_throw();
        let halo = js(ctx(&self.c)
            .create_radial_gradient(x, y, 0.0, x, y, radius * 2.35)
            .unwrap_throw());
        gradient(&halo)
            .add_color_stop(0.0_f32, "#3a002694")
            .unwrap_throw();
        gradient(&halo)
            .add_color_stop(0.37_f32, "#90002250")
            .unwrap_throw();
        gradient(&halo)
            .add_color_stop(0.48_f32, "#fa002f88")
            .unwrap_throw();
        gradient(&halo)
            .add_color_stop(1.0_f32, "#c0002200")
            .unwrap_throw();
        ctx(&self.c).set_fill_style(&halo);
        ctx(&self.c).fill_rect(
            x - (radius * 2.35),
            y - (radius * 2.35),
            radius * 4.7,
            radius * 4.7,
        );
        if pulse > 0.0 {
            crate::combat_fx::blood_shock(
                ctx(&self.c),
                x,
                y,
                radius * (1.04 + (0.86 * crate::combat_fx::ease(age / 0.37))),
                pulse * 0.83,
            );
        }
        ctx(&self.c).restore();
    }
    fn trail_opacity(&self, m: J) -> f64 {
        return if (((self.counter.borrow().clone()).is_truthy()
            && (scalar(&m, "id") == num(&get(&self.counter.borrow().clone(), "id"))))
            && (scalar(&m, "tick") <= num(&get(&self.counter.borrow().clone(), "tick"))))
            && crate::combat_fx::response(&m).sweep
        {
            self.sweep_gain.get()
        } else {
            1.0
        };
    }
    fn add(&self, x: f64, y: f64, rgb: f64, power: f64, radius: f64, element: J) -> J {
        add_lamp(&self.lamps, x, y, rgb, power, radius, element)
    }
    fn gather(&self, f: J, tip: J) {
        *self.frame.borrow_mut() = f.clone();
        let view = js(ctx(&self.c).get_transform().unwrap_throw());
        self.screen_pixel
            .set(1.0 / f64::max(1.0, hypot(scalar(&view, "a"), scalar(&view, "b"))));
        method(&self.contact_lamps, "clear", &[]);
        *self.seal.borrow_mut() = items(&get(&f, "marks"))
            .rev()
            .find(|item| {
                let m: J = item.clone();
                ((scalar(&m, "kind") == (crate::fx::BREAK as f64))
                    && (scalar(&f, "t") >= scalar(&m, "start")))
                    && ((scalar(&f, "t") - scalar(&m, "start")) <= 0.21)
            })
            .unwrap_or(J::UNDEFINED);
        let broken: J = self.seal.borrow().clone();
        *self.seal_hit.borrow_mut() = {
            let lhs = broken.clone();
            if (lhs).is_truthy() {
                items(&get(&f, "marks"))
                    .rev()
                    .find(|item| {
                        let m: J = item.clone();
                        ((((scalar(&m, "id") == scalar(&broken, "id"))
                            && (scalar(&m, "tick") == scalar(&broken, "tick")))
                            && (scalar(&m, "start") == scalar(&broken, "start")))
                            && (scalar(&m, "damage") != 0.0))
                            && (scalar(&m, "kind") != (crate::fx::HIT as f64))
                    })
                    .unwrap_or(J::UNDEFINED)
            } else {
                lhs
            }
        };
        if (self.seal_hit.borrow().clone()).is_truthy() {
            put(&self.seal_hit.borrow().clone(), "breaksSeal", js(true));
        }
        // A dodge and its automatic return share a tick. Fade the spent
        // odachi at launch, before the travelling cut reaches the chest.
        *self.counter.borrow_mut() = items(&get(&f, "marks"))
            .rev()
            .find(|item| {
                let m: J = item.clone();
                (((scalar(&m, "kind") == (crate::fx::RIPOSTE as f64))
                    && (scalar(&m, "target").abs() == 6.0))
                    && (scalar(&f, "t") >= {
                        let lhs = get(&m, "flight");
                        if lhs.is_undefined() || lhs.is_null() {
                            scalar(&m, "start")
                        } else {
                            num(&lhs)
                        }
                    }))
                    && ((scalar(&f, "t") - scalar(&m, "start")) < 0.42)
            })
            .unwrap_or(J::UNDEFINED);
        self.sweep_gain.set(
            if (self.counter.borrow().clone()).is_truthy() && f.is_truthy() {
                0.32 * (1.0
                    - crate::combat_fx::ease(
                        (scalar(&f, "t") - {
                            let lhs = get(&self.counter.borrow().clone(), "flight");
                            if lhs.is_undefined() || lhs.is_null() {
                                num(&get(&self.counter.borrow().clone(), "start"))
                            } else {
                                num(&lhs)
                            }
                        }) / 0.055,
                    ))
            } else {
                1.0
            },
        );
        self.counter_strength.set(
            if (self.counter.borrow().clone()).is_truthy() && f.is_truthy() {
                1.0 - crate::combat_fx::ease(
                    ((scalar(&f, "t") - num(&get(&self.counter.borrow().clone(), "start")))
                        - 0.055)
                        / 0.17,
                )
            } else {
                0.0
            },
        );
        put(&self.lamps, "length", 0.0);
        *self.tide.borrow_mut() = J::UNDEFINED;
        put(&self.contacts, "length", 0.0);
        *self.hero_rig.borrow_mut() = J::UNDEFINED;
        self.area.set(if f.is_truthy() {
            (scalar(&get(&f, "s"), "stage") - 1.0) % LANTERNS.len() as f64
        } else {
            0.0
        });
        self.time.set({
            let lhs = get(&f, "t");
            if lhs.is_undefined() || lhs.is_null() {
                0.0
            } else {
                num(&lhs)
            }
        });
        self.eclipse.set(0.0);
        *self.hero_x.borrow_mut() = if (get(&get(&f, "s"), "fury")).is_truthy() {
            get(&get(&f, "hero"), "x")
        } else {
            J::UNDEFINED
        };
        if !f.is_truthy() {
            invoke(&self.terrace, &[J::UNDEFINED, js(0.0)]);
            if tip.is_truthy() {
                self.add(
                    scalar(&tip, "x"),
                    scalar(&tip, "y"),
                    FIRE,
                    0.63,
                    1.13,
                    J::UNDEFINED,
                );
            }
            return;
        }
        invoke(&self.atmosphere, &[f.clone(), js(self.area.get())]);
        let source = f.clone();
        let s = get(&source, "s");
        let t = scalar(&source, "t");
        let hero = get(&source, "hero");
        let ratio = scalar(&source, "ratio");
        // Give the approaching tell priority over secondary particles and
        // reflected light. Keep full contrast on the actual point of contact.
        self.detail.set(1.0);
        *self.warning.borrow_mut() = J::UNDEFINED;
        for entry in items(&get(&f, "actors")) {
            let source = entry;
            let e = get(&source, "e");
            if (!crate::flag(&e, "tell")) || (crate::flag(&e, "leader") && crate::flag(&e, "slot"))
            {
                continue;
            }
            // Match the scene's primary warning, keeper first then earliest hit.
            if ((!(self.warning.borrow().clone()).is_truthy())
                || ((scalar(&e, "kind") == 6.0)
                    && (num(&get(&self.warning.borrow().clone(), "kind")) != 6.0)))
                || (((scalar(&e, "kind") == 6.0)
                    == (num(&get(&self.warning.borrow().clone(), "kind")) == 6.0))
                    && ((scalar(&e, "tell") < num(&get(&self.warning.borrow().clone(), "tell")))
                        || ((scalar(&e, "tell")
                            == num(&get(&self.warning.borrow().clone(), "tell")))
                            && (scalar(&e, "x") < num(&get(&self.warning.borrow().clone(), "x"))))))
            {
                *self.warning.borrow_mut() = e.clone();
            }
            let source = crate::combat_fx::warning_phase(e.clone(), scalar(&f, "fraction"));
            let progress = scalar(&source, "progress");
            let closing = scalar(&source, "closing");
            self.detail.set(f64::min(
                self.detail.get(),
                (1.0 - (0.19 * progress)) - (0.45 * crate::combat_fx::ease(closing)),
            ));
        }
        // Formation members share the captain's clock. Accent only the
        // link adjoining the captain, behind the models and their weapons.
        for entry in items(&get(&f, "actors")) {
            let source = entry;
            let e = get(&source, "e");
            let p = get(&source, "p");
            if (((!crate::flag(&e, "leader")) || crate::flag(&e, "slot"))
                || (!crate::flag(&e, "tell")))
                || crate::flag(&e, "stun")
            {
                continue;
            }
            let next: J = items(&get(&f, "actors"))
                .find(|item| {
                    let a: J = item.clone();
                    (scalar(&get(&a, "e"), "leader") == scalar(&e, "leader"))
                        && (scalar(&get(&a, "e"), "slot") == 1.0)
                })
                .unwrap_or(J::UNDEFINED);
            if (!next.is_truthy()) || (get(&get(&next, "e"), "stun")).is_truthy() {
                continue;
            }
            let a = get(&next, "p");
            let y = scalar(&p, "y") - (scalar(&p, "size") * 0.69);
            let end = scalar(&a, "y") - (scalar(&a, "size") * 0.69);
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(
                ctx(&self.c).global_alpha()
                    * crate::combat_fx::warning_gain(
                        e.clone(),
                        scalar(&f, "fraction"),
                        self.warning.borrow().clone() == e.clone(),
                    ),
            );
            ctx(&self.c).begin_path();
            ctx(&self.c).move_to(scalar(&p, "x"), y);
            ctx(&self.c).quadratic_curve_to(
                (scalar(&p, "x") + scalar(&a, "x")) / 2.0,
                f64::min(y, end) - 0.41,
                scalar(&a, "x"),
                end,
            );
            ctx(&self.c).set_line_width(0.036);
            ctx(&self.c).set_stroke_style(
                &(if scalar(&e, "move") == (crate::attack::HOWL as f64) {
                    crate::combat_fx::orange()
                } else if scalar(&e, "move") == (crate::attack::WALL as f64) {
                    crate::combat_fx::aqua()
                } else {
                    crate::combat_fx::jade()
                }),
            );
            ctx(&self.c).stroke();
            ctx(&self.c).set_line_width(0.011);
            ctx(&self.c).set_stroke_style_str("#ffffdb");
            ctx(&self.c).stroke();
            ctx(&self.c).restore();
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
        let duration: f64 = if crate::flag(&s, "fury") {
            150.0
        } else if crate::flag(&s, "frost") {
            90.0
        } else {
            120.0
        };
        self.eclipse.set(
            crate::combat_fx::ease(((duration - left) + scalar(&f, "fraction")) / 6.0)
                * crate::combat_fx::clamp((left - scalar(&f, "fraction")) / 8.0),
        );
        self.accent.set(if crate::flag(&s, "fury") {
            BLOOD
        } else if crate::flag(&s, "frost") {
            ICE
        } else {
            STAR
        });
        crate::stage::signature_shade(
            ctx(&self.c),
            if crate::flag(&s, "fury") {
                js("#460019")
            } else if crate::flag(&s, "frost") {
                js("#061937")
            } else {
                js("#31102a")
            },
            (self.eclipse.get() * (if crate::flag(&s, "fury") { 0.29 } else { 0.12 }))
                * (if self.reduced { 0.45 } else { 1.0 }),
        );
        invoke(
            &self.terrace,
            &[
                f.clone(),
                get(&f, "scroll"),
                js(self.detail.get()),
                get(&lookup(&sunlight(), js(self.area.get())), "skyColor"),
                get(&lookup(&sunlight(), js(self.area.get())), "lanternColor"),
            ],
        );
        if crate::flag(&s, "fury") {
            self.blood_moon(f.clone());
            self.add(
                scalar(&hero, "x") - 0.36,
                scalar(&hero, "y") - 1.24,
                BLOOD,
                (0.49 * self.eclipse.get()) * self.detail.get(),
                1.26,
                js(crate::fx::FURY as f64),
            );
        } else if crate::flag(&s, "frost") || crate::flag(&s, "storm") {
            self.add(
                scalar(&hero, "x"),
                scalar(&hero, "y") - 0.02,
                self.accent.get(),
                0.92 * self.eclipse.get(),
                1.27,
                if crate::flag(&s, "frost") {
                    js(crate::fx::FROST as f64)
                } else {
                    js(crate::fx::STORM as f64)
                },
            );
        }
        if crate::flag(&s, "shield") {
            self.add(
                scalar(&hero, "x") + 0.35,
                scalar(&hero, "y") - 0.28,
                JADE,
                0.62 * crate::combat_fx::clamp(scalar(&s, "shield") / 6.0),
                1.25,
                js(crate::fx::BLOOM as f64),
            );
        }
        if crate::flag(&s, "foxTails") {
            let age: f64 = (scalar(&s, "foxAge") + (t * (crate::FPS as f64))) - scalar(&s, "tick");
            let through: f64 = (age - 4.0) / 13.0;
            let x: f64 = f64::max(-0.35, (through * 700.0) * ratio) - 0.24;
            let y: f64 = (-0.53) - (0.42 * sin(PI * crate::combat_fx::clamp(through)));
            self.add(
                x,
                y,
                num(&lookup(
                    &swatch(),
                    js((crate::fx::DASH as f64) + scalar(&s, "foxForm")),
                )),
                (if scalar(&s, "foxTails") == 9.0 {
                    1.22
                } else {
                    0.83
                }) * crate::combat_fx::clamp(age / 3.0),
                1.72,
                J::UNDEFINED,
            );
        }
        for entry in items(&get(&f, "casts")) {
            let a: J = entry;
            let age: f64 = t - scalar(&a, "start");
            if (((scalar(&a, "kind") == (crate::fx::DASH as f64)) && (!self.reduced))
                && (age > 0.056))
                && (age < 0.32)
            {
                // Sample by cast time so the echoes survive skipped display frames.
                for i in steps_from(3.0, 1.0, -1.0, true) {
                    let at: f64 = age - (i * 0.043);
                    if (at < 0.056) || (at > 0.246) {
                        continue;
                    }
                    let p: J = dash_pose(a.clone(), at, false);
                    let tail: J = dash_pose(a.clone(), f64::max(0.056, at - 0.038), false);
                    invoke(
                        &self.blink,
                        &[
                            p.clone(),
                            tail.clone(),
                            js((self.detail.get() * (0.86 - (i * 0.19)))
                                * crate::combat_fx::clamp((0.246 - at) * 29.0)),
                            js(i == 1.0),
                        ],
                    );
                }
            }
            if scalar(&a, "kind") == (crate::fx::TIDE as f64) {
                // Match the cast tick, including seal blocks with zero damage.
                // Open the foam over the current target. Prioritize the keeper's
                // weapon and shoulders when the crest passes through a group.
                let mut hit: J = J::UNDEFINED;
                for entry in items(&get(&f, "marks")) {
                    let m: J = entry;
                    if ((scalar(&m, "tick") != scalar(&a, "start"))
                        || (scalar(&m, "kind") != (crate::fx::TIDE as f64)))
                        || (!crate::flag(&m, "target"))
                    {
                        continue;
                    }
                    if scalar(&m, "target").abs() == 6.0 {
                        hit = m.clone();
                        break;
                    }
                    if (!hit.is_truthy())
                        || ((t - scalar(&m, "start")).abs() < (t - scalar(&hit, "start")).abs())
                    {
                        hit = m.clone();
                    }
                }
                let target: J = {
                    let lhs = hit.clone();
                    if (lhs).is_truthy() {
                        {
                            let lhs = get(
                                &items(&get(&f, "actors"))
                                    .find(|item| {
                                        let source = item.clone();
                                        let e = get(&source, "e");
                                        scalar(&e, "id") == scalar(&hit, "id")
                                    })
                                    .unwrap_or(J::UNDEFINED),
                                "p",
                            );
                            if lhs.is_undefined() || lhs.is_null() {
                                get(&hit, "pose")
                            } else {
                                lhs
                            }
                        }
                    } else {
                        lhs
                    }
                };
                let front = invoke(
                    &self.breaker,
                    &[
                        js(age),
                        js(wave_front(age, scalar(&f, "edge"))),
                        get(&a, "lift"),
                        js(wave_front(1.0, scalar(&f, "edge"))
                            - wave_front(0.0, scalar(&f, "edge"))),
                        target.clone(),
                    ],
                );
                if front.is_truthy()
                    && (scalar(&front, "power") > {
                        let lhs = get(&self.tide.borrow().clone(), "power");
                        if lhs.is_undefined() || lhs.is_null() {
                            0.025
                        } else {
                            num(&lhs)
                        }
                    })
                {
                    *self.tide.borrow_mut() = {
                        let record = object();
                        extend(&record, &front);
                        put(
                            &record,
                            "rgb",
                            lookup(&swatch(), js(crate::fx::TIDE as f64)),
                        );
                        put(&record, "radius", js(1.25));
                        put(&record, "element", js(crate::fx::TIDE as f64));
                        record
                    };
                }
                continue;
            }
            let source: J = if scalar(&a, "kind") == (crate::fx::BLOOM as f64) {
                get(&get(&f, "sockets"), "palm")
            } else {
                get(&get(&f, "sockets"), "tip")
            };
            invoke(
                &self.cast_ink,
                &[get(&a, "kind"), js(age), hero.clone(), source.clone()],
            );
            if (age < 0.0) || (age > 0.42) {
                continue;
            }
            let color = num(&lookup(&swatch(), get(&a, "kind")));
            if !truth(color) {
                continue;
            }
            let cutoff: f64 = if scalar(&a, "kind") == (crate::fx::BOLT as f64) {
                0.146
            } else if scalar(&a, "kind") == (crate::fx::DASH as f64) {
                0.275
            } else {
                if scalar(&a, "kind") == (crate::fx::FURY as f64) {
                    0.16
                } else {
                    0.375
                }
            };
            let power: f64 = (crate::combat_fx::ease(age * 16.0)
                * crate::combat_fx::clamp(1.5 * (1.0 - (age / cutoff))))
                * self.detail.get();
            self.add(
                {
                    let lhs = get(&source, "x");
                    if lhs.is_undefined() || lhs.is_null() {
                        scalar(&hero, "x") + 0.17
                    } else {
                        num(&lhs)
                    }
                },
                {
                    let lhs = get(&source, "y");
                    if lhs.is_undefined() || lhs.is_null() {
                        scalar(&hero, "y")
                            - (if scalar(&a, "kind") == (crate::fx::BOLT as f64) {
                                1.12
                            } else {
                                0.57
                            })
                    } else {
                        num(&lhs)
                    }
                },
                color,
                power,
                1.25,
                get(&a, "kind"),
            );
        }
        // Keep a regular lamp for procedural rigs while the GLBs load.
        if (self.tide.borrow().clone()).is_truthy() {
            num(&method(&self.lamps, "push", &[self.tide.borrow().clone()]));
        }
        for entry in items(&get(&f, "actors")) {
            let source = entry;
            let e = get(&source, "e");
            let p = get(&source, "p");
            if scalar(&e, "kind") == 2.0 {
                self.add(
                    scalar(&p, "x") + 0.2,
                    scalar(&p, "y") - 0.47,
                    FIRE,
                    0.35,
                    0.84,
                    J::UNDEFINED,
                );
            }
            if scalar(&e, "kind") == 6.0 {
                let hue = num(&lookup(&guardian(), get(&s, "bossId")));
                let gain: f64 = if get(&self.counter.borrow().clone(), "id") == get(&e, "id") {
                    1.0 - (0.6 * self.counter_strength.get())
                } else {
                    1.0
                };
                self.add(
                    scalar(&p, "x") + 0.13,
                    scalar(&p, "y") - (scalar(&p, "size") * 0.86),
                    hue,
                    gain * (if crate::flag(&e, "open") {
                        0.19
                    } else if scalar(&s, "bossId") == 2.0 {
                        0.26
                    } else {
                        0.41
                    }),
                    1.27,
                    J::UNDEFINED,
                );
            }
            if (!crate::flag(&e, "tell")) || crate::flag(&e, "slot") {
                continue;
            }
            let left = scalar(&e, "tell") - scalar(&f, "fraction");
            let amount: f64 =
                crate::combat_fx::ease(2.5 * (1.0 - (left / f64::max(1.0, scalar(&e, "windup")))));
            let hue: f64 = conjure(scalar(&e, "move"));
            let mut x: f64 = scalar(&p, "x") - (scalar(&p, "size") * 0.28);
            let mut y: f64 = scalar(&p, "y") - (scalar(&p, "size") * 0.58);
            if scalar(&e, "shot") >= 0.0 {
                let u: f64 = crate::overlays::spell_flight(scalar(&e, "move"), left);
                if ((scalar(&e, "move") == (crate::attack::ECLIPSE as f64))
                    || (scalar(&e, "move") == (crate::attack::RAIN as f64)))
                    || (scalar(&e, "move") == (crate::attack::BLIZZARD as f64))
                {
                    x = 0.0;
                    y = crate::combat_fx::mix(-2.11, -0.5, u * u);
                } else {
                    x = crate::combat_fx::mix(x, 0.08, u);
                    y = crate::combat_fx::mix(y, -0.5, u) - (0.17 * sin(u * PI));
                }
            }
            let oni_fire: bool =
                ((scalar(&e, "kind") == 6.0) && (scalar(&s, "bossId") == 0.0)) && (hue == FIRE);
            self.add(
                x,
                y,
                hue,
                (amount
                    * (if scalar(&e, "kind") == 6.0 {
                        0.92
                    } else {
                        0.54
                    }))
                    * (if scalar(&e, "shot") >= 0.0 {
                        1.0
                    } else {
                        crate::combat_fx::warning_gain(
                            e.clone(),
                            scalar(&f, "fraction"),
                            e.clone() == self.warning.borrow().clone(),
                        )
                    }),
                1.34,
                if oni_fire {
                    js(crate::fx::EMBER as f64)
                } else {
                    J::UNDEFINED
                },
            );
        }
        if tip.is_truthy() {
            self.add(
                scalar(&tip, "x"),
                scalar(&tip, "y"),
                if crate::flag(&s, "fury") {
                    BLOOD
                } else {
                    KATANA
                },
                0.74,
                0.89,
                J::UNDEFINED,
            );
        }
        for entry in items(&get(&f, "marks")) {
            let m: J = entry;
            let age: f64 = t - scalar(&m, "start");
            let ending = scalar(&m, "target") == (-6.0);
            if ((age < 0.0) && (m.clone() == self.counter.borrow().clone()))
                && (scalar(&m, "target") == 6.0)
            {
                method(&self.contact_lamps, "set", &[m.clone(), J::UNDEFINED]);
            }
            if (((age < 0.0) || (age > (if ending { 0.83 } else { 0.285 })))
                || (scalar(&m, "kind") == (crate::fx::FOX as f64)))
                || (scalar(&m, "kind") == (crate::fx::BANISH as f64))
            {
                continue;
            }
            if ((!crate::flag(&m, "target")) && (scalar(&m, "kind") != (crate::fx::HIT as f64)))
                && (scalar(&m, "kind") != (crate::fx::EVADE as f64))
            {
                continue;
            }
            // Replace stacked gold, red bounce and damage lights with one
            // tight, fast pulse. Keep the longer boss defeat lighting.
            if crate::flag(&m, "breaksSeal") {
                continue;
            }
            // Tide emits a separate parry at the same socket. The parry owns
            // the contact, while the wave continues through the target.
            if scalar(&m, "kind") == (crate::fx::TIDE as f64) {
                if get(&m, "parried").is_undefined() {
                    put(
                        &m,
                        "parried",
                        js(items(&get(&f, "marks")).any(|item| {
                            let p: J = item;
                            (((scalar(&p, "kind") == (crate::fx::PARRY as f64))
                                && (scalar(&p, "id") == scalar(&m, "id")))
                                && (scalar(&p, "tick") == scalar(&m, "tick")))
                                && (scalar(&p, "start") == scalar(&m, "start"))
                        })),
                    );
                };
                if crate::flag(&m, "parried") && (!ending) {
                    method(&self.contact_lamps, "set", &[m.clone(), J::UNDEFINED]);
                    continue;
                }
            }
            // Defeated actors have already left the live roster. Sample the
            // blade against their final standing pose before the fall carries on.
            if (crate::flag(&m, "pose") && (!crate::flag(&m, "contact")))
                && crate::combat_fx::blade_strike(scalar(&m, "kind"))
            {
                let hit: J = crate::combat_fx::anchor_impact(
                    m.clone(),
                    scalar(&m, "x") * ratio,
                    scalar(&m, "y"),
                    scalar(&get(&m, "pose"), "size") * 0.13,
                    get(&f, "sockets"),
                    J::UNDEFINED,
                );
                put(&m, "x", scalar(&hit, "x") / ratio);
                put(&m, "y", scalar(&hit, "y"));
            }
            let crate::combat_fx::Weight {
                weight,
                slam,
                sweep,
                ..
            } = crate::combat_fx::response(&m);
            // A seal break owns the single contact lamp. Keep the element of
            // the hit that broke it, including a soaked target's cyan core.
            let strike: J = if (m.clone() == self.seal.borrow().clone())
                && (self.seal_hit.borrow().clone()).is_truthy()
            {
                self.seal_hit.borrow().clone()
            } else {
                m.clone()
            };
            let element: J = impact_element(strike.clone());
            if (((scalar(&m, "kind") == (crate::fx::RIPOSTE as f64))
                || (scalar(&m, "kind") == (crate::fx::PARRY as f64)))
                || (scalar(&m, "kind") == (crate::fx::BREAK as f64)))
                && (!ending)
            {
                let lamp: J = self.add(
                    scalar(&m, "x") * ratio,
                    scalar(&m, "y"),
                    if element.is_truthy() {
                        impact_hue(strike.clone(), element.clone())
                    } else {
                        GOLD
                    },
                    1.12 * (1.0 - crate::combat_fx::ease(age / 0.145)),
                    if element.is_truthy() { 0.77 } else { 0.49 },
                    element.clone(),
                );
                method(&self.contact_lamps, "set", &[m.clone(), lamp.clone()]);
                continue;
            }
            let incoming: bool = (scalar(&m, "kind") == (crate::fx::HIT as f64))
                || (scalar(&m, "kind") == (crate::fx::EVADE as f64));
            let guard: bool =
                (scalar(&m, "kind") == (crate::fx::HIT as f64)) && (!crate::flag(&m, "damage"));
            let gain: f64 = self.trail_opacity(m.clone());
            let bolt: bool = element.clone() == js(crate::fx::BOLT as f64);
            let focused: bool = ((bolt || (element.clone() == js(crate::fx::FURY as f64)))
                || (element.clone() == js(crate::fx::DASH as f64)))
                || (element.clone() == js(crate::fx::TIDE as f64));
            let decay: f64 = if bolt {
                0.125
            } else if focused {
                0.19
            } else {
                0.285
            };
            let power: f64 = if ending {
                1.63 * crate::combat_fx::clamp(1.52 - (age * 1.87))
            } else {
                (1.0 - crate::combat_fx::ease(age / decay))
                    * (if (scalar(&m, "damage") < 0.0) || (scalar(&m, "target") < 0.0) {
                        1.19
                    } else {
                        0.87
                    })
            };
            // Fold the heavy accent into the material's own light. Stacking
            // white, gold and red here washed the plate out beneath the spark.
            let pulse: f64 = if (!incoming)
                || ((scalar(&m, "kind") == (crate::fx::HIT as f64)) && crate::flag(&m, "damage"))
            {
                (weight * (1.0 - crate::combat_fx::ease(age / 0.15)))
                    * (if self.reduced { 0.36 } else { 0.86 })
            } else {
                0.0
            };
            let oni: bool = (scalar(&m, "target") == 6.0) && (get(&m, "keeper") == js(0.0));
            if crate::flag(&m, "slam") {
                self.add(
                    scalar(&get(&m, "slam"), "x"),
                    scalar(&get(&m, "slam"), "y"),
                    FIRE,
                    power * 0.66,
                    0.74,
                    if oni {
                        js(crate::fx::EMBER as f64)
                    } else {
                        J::UNDEFINED
                    },
                );
            }
            // The shield uses a fixed arc. Keep spent light at the last
            // resolved wound once debris has separated from the fighter.
            let x: f64 = if incoming {
                scalar(&hero, "x") + (if sweep || slam { 0.13 } else { 0.0 })
            } else {
                scalar(&m, "x") * ratio
            };
            let y: f64 = if incoming {
                scalar(&hero, "y") - 0.54
            } else {
                scalar(&m, "y")
            };
            let flame: bool = ((oni && incoming) && (!guard))
                && (slam || (get(&m, "attack") == js(crate::attack::WAVE as f64)));
            let lamp: J = self.add(
                if guard {
                    0.62
                } else {
                    {
                        let lhs = get(&get(&m, "contact"), "x");
                        if lhs.is_undefined() || lhs.is_null() {
                            x
                        } else {
                            num(&lhs)
                        }
                    }
                },
                if guard {
                    -0.5
                } else {
                    {
                        let lhs = get(&get(&m, "contact"), "y");
                        if lhs.is_undefined() || lhs.is_null() {
                            y
                        } else {
                            num(&lhs)
                        }
                    }
                },
                if flame {
                    FIRE
                } else {
                    impact_hue(strike.clone(), element.clone())
                },
                gain * ((power + pulse)
                    + (if (bolt && (!self.reduced)) && (!ending) {
                        0.54 * (1.0 - crate::combat_fx::ease(age / 0.065))
                    } else {
                        0.0
                    })),
                if ending {
                    2.18
                } else if bolt {
                    0.56
                } else {
                    if focused {
                        0.72
                    } else {
                        if element.is_truthy() {
                            0.94
                        } else {
                            0.65
                        }
                    }
                },
                if flame {
                    js(crate::fx::EMBER as f64)
                } else {
                    element.clone()
                },
            );
            if (scalar(&m, "kind") != (crate::fx::EVADE as f64)) && (scalar(&m, "target") > 0.0) {
                method(&self.contact_lamps, "set", &[m.clone(), lamp.clone()]);
            }
        }
    }
    fn projected_weapon(&self, rig: J) -> J {
        {
            let record = object();
            put(
                &record,
                "hand",
                crate::combat_fx::project(method(
                    &get(&rig, "weapon"),
                    "getWorldPosition",
                    std::slice::from_ref(&self.hilt),
                )),
            );
            put(
                &record,
                "tip",
                crate::combat_fx::project(method(
                    &get(&rig, "tip"),
                    "getWorldPosition",
                    std::slice::from_ref(&self.point),
                )),
            );
            record
        }
    }
    // The scene queues opponents before the hero. Read their posed weapons
    // when the hero receives a melee hit, never for a travelling spell.
    fn focus_contacts(&self, f: J, rig: J) {
        let source = rig.clone();
        let root = get(&source, "root");
        let hero: bool = (!(get(&get(&root, "userData"), "enemy")).is_truthy())
            && (get(&get(&root, "userData"), "keeper") == J::UNDEFINED);
        let actor: J = {
            let lhs = !hero;
            if lhs {
                items(&get(&f, "actors"))
                    .find(|item| {
                        let source = item.clone();
                        let p = get(&source, "p");
                        let e = get(&source, "e");
                        (scalar(&p, "x") == scalar(&get(&root, "position"), "x"))
                            && (get(&e, "kind") == {
                                let lhs = get(&get(&root, "userData"), "enemy");
                                if lhs.is_undefined() || lhs.is_null() {
                                    js(6.0)
                                } else {
                                    lhs
                                }
                            })
                    })
                    .unwrap_or(J::UNDEFINED)
            } else {
                js(lhs)
            }
        };
        if (!hero) && (!actor.is_truthy()) {
            return;
        }
        for entry in items(&self.contact_lamps) {
            let source = entry;
            let m: J = lookup(&source, js(0.0));
            let lamp: J = lookup(&source, js(1.0));
            let incoming = scalar(&m, "kind") == (crate::fx::HIT as f64);
            let guard: bool = incoming && (!crate::flag(&m, "damage"));
            if (incoming != hero)
                || ((!incoming)
                    && ((!actor.is_truthy())
                        || (scalar(&get(&actor, "e"), "id") != scalar(&m, "id"))))
            {
                continue;
            }
            let age = scalar(&f, "t") - scalar(&m, "start");
            if age
                > (if (scalar(&m, "target") == 6.0) && (!incoming) {
                    0.21
                } else {
                    0.071
                })
            {
                continue;
            }
            method(
                &get(&rig, "torso"),
                "getWorldPosition",
                std::slice::from_ref(&self.point),
            );
            if crate::flag(&rig, "neck") {
                method(
                    &self.point,
                    "lerp",
                    &[
                        method(
                            &get(&rig, "neck"),
                            "getWorldPosition",
                            std::slice::from_ref(&self.hilt),
                        ),
                        js(0.5),
                    ],
                );
            }
            // A missed steel intersection on a block belongs on the shield arc.
            let chest: J = if guard {
                {
                    let record = object();
                    put(&record, "x", js(0.62));
                    put(&record, "y", js(-0.5));
                    record
                }
            } else {
                crate::combat_fx::project(self.point.clone())
            };
            let mut blade: J = if incoming {
                J::UNDEFINED
            } else {
                get(&f, "sockets")
            };
            let mut opposing: J = J::UNDEFINED;
            if (incoming
                && (if guard {
                    age < crate::combat_fx::debris_delay()
                } else {
                    !crate::flag(&m, "contact")
                }))
                && (((get(&m, "attack") == js(crate::attack::SLASH as f64))
                    || crate::combat_fx::response(&m).sweep)
                    || (guard && (get(&m, "attack") == js(crate::attack::SLAM as f64))))
            {
                let source: J = items(&get(&f, "actors"))
                    .find(|item| {
                        let source = item.clone();
                        let e = get(&source, "e");
                        scalar(&e, "id") == scalar(&m, "id")
                    })
                    .unwrap_or(J::UNDEFINED);
                let attacker: J = {
                    let lhs = source.clone();
                    if (lhs).is_truthy() {
                        items(&self.contacts)
                            .find(|item| {
                                let shader: J = item.clone();
                                let root = get(&posed_rig(shader.clone()), "root");
                                (get(&get(&root, "position"), "x") == get(&get(&source, "p"), "x"))
                                    && ({
                                        let lhs = get(&get(&root, "userData"), "enemy");
                                        if lhs.is_undefined() || lhs.is_null() {
                                            js(6.0)
                                        } else {
                                            lhs
                                        }
                                    } == get(&get(&source, "e"), "kind"))
                            })
                            .unwrap_or(J::UNDEFINED)
                    } else {
                        lhs
                    }
                };
                let foe: J = {
                    let lhs = attacker.clone();
                    if (lhs).is_truthy() {
                        posed_rig(attacker.clone())
                    } else {
                        lhs
                    }
                };
                if foe.is_truthy() {
                    if guard {
                        opposing = self.projected_weapon(foe.clone());
                        blade = self.projected_weapon(rig.clone());
                    } else {
                        blade = self.projected_weapon(foe.clone());
                    }
                }
            }
            // A travelling riposte can be aimed before it arrives. Only sample
            // the opposing steel during hit-stop, never during the approach.
            let strike: J = if (m.clone() == self.seal.borrow().clone())
                && (self.seal_hit.borrow().clone()).is_truthy()
            {
                self.seal_hit.borrow().clone()
            } else {
                m.clone()
            };
            if (((((!incoming) && blade.is_truthy()) && (age >= 0.0))
                && (age < crate::combat_fx::debris_delay()))
                && ((get(&get(&root, "userData"), "keeper") == js(2.0))
                    || (get(&get(&root, "userData"), "enemy") == js(1.0))))
                && (crate::combat_fx::blade_strike(scalar(&strike, "kind"))
                    || (scalar(&strike, "kind") == (crate::fx::PARRY as f64)))
            {
                opposing = self.projected_weapon(rig.clone());
            }
            let hit: J = if age < 0.0 {
                chest.clone()
            } else {
                crate::combat_fx::anchor_impact(
                    strike.clone(),
                    scalar(&chest, "x"),
                    scalar(&chest, "y"),
                    scalar(&get(&root, "scale"), "y") * 0.13,
                    blade.clone(),
                    opposing.clone(),
                )
            };
            if lamp.is_truthy() {
                put(&lamp, "x", scalar(&hit, "x"));
                put(&lamp, "y", scalar(&hit, "y"));
            }
            if !incoming {
                put(&m, "x", scalar(&hit, "x") / scalar(&f, "ratio"));
                put(&m, "y", scalar(&hit, "y"));
                if (m.clone() == self.seal.borrow().clone())
                    && (self.seal_hit.borrow().clone()).is_truthy()
                {
                    put(
                        &m,
                        "contact",
                        get(&self.seal_hit.borrow().clone(), "contact"),
                    );
                    put(&self.seal_hit.borrow().clone(), "x", scalar(&m, "x"));
                    put(&self.seal_hit.borrow().clone(), "y", scalar(&m, "y"));
                }
            }
        }
    }
    fn apply(&self, shader: J, x: f64, y: f64) {
        let u = get(&shader, "uniforms");
        let dt: f64 = self.time.get() - {
            let lhs = method(&self.previous, "get", std::slice::from_ref(&shader));
            if lhs.is_undefined() || lhs.is_null() {
                -1.0
            } else {
                num(&lhs)
            }
        };
        method(
            &self.previous,
            "set",
            &[shader.clone(), js(self.time.get())],
        );
        let blend: f64 = if ((self.frame.borrow().clone()).is_truthy() && (dt >= 0.0)) && (dt < 0.2)
        {
            1.0 - exp((-dt) * 36.0)
        } else {
            1.0
        };
        if self.reduced && crate::flag(&u, "uTime") {
            put(&get(&u, "uTime"), "value", js(0.0));
        }
        let rig: J = posed_rig(shader.clone());
        let actor = get(&get(&rig, "root"), "userData");
        let portrait: J = if get(&actor, "keeper") == js(2.0) {
            get(&portrait_light(), "lord")
        } else if get(&actor, "keeper") == js(0.0) {
            get(&portrait_light(), "oni")
        } else {
            if (actor.is_truthy() && (!crate::flag(&actor, "enemy")))
                && (get(&actor, "keeper") == J::UNDEFINED)
            {
                get(&portrait_light(), "hero")
            } else {
                J::UNDEFINED
            }
        };
        if rig.is_truthy() {
            if (self.frame.borrow().clone()).is_truthy() && crate::flag(&self.contact_lamps, "size")
            {
                self.focus_contacts(self.frame.borrow().clone(), rig.clone());
            }
            put(
                &get(&u, "screenPixel"),
                "value",
                js(self.screen_pixel.get()),
            );
            // Canvas Y points down. The orthographic shader uses view-space Y.
            if (self.tide.borrow().clone()).is_truthy() {
                method(
                    &get(&get(&u, "tide"), "value"),
                    "set",
                    &[
                        get(&self.tide.borrow().clone(), "x"),
                        js(-num(&get(&self.tide.borrow().clone(), "y"))),
                        js(num(&get(&self.tide.borrow().clone(), "power"))
                            * (if self.reduced { 0.81 } else { 1.12 })),
                    ],
                );
            } else {
                method(
                    &get(&get(&u, "tide"), "value"),
                    "set",
                    &[js(0.0), js(0.0), js(0.0)],
                );
            }
            // Use projected standing height so a crouch cannot pop the ink.
            // Respect both the final camera push and the WebGL resolution cap.
            let height: f64 = (num(&get(&get(&get(&rig, "root"), "scale"), "y"))
                * scalar(&rig, "height"))
                * crate::stage::rise();
            let pixels: f64 =
                height / f64::max(self.screen_pixel.get(), scalar(&get(&u, "pixel"), "value"));
            let t: f64 = crate::combat_fx::clamp((pixels - 190.0) / 190.0);
            put(
                &get(&u, "detailGain"),
                "value",
                js((t * t) * (3.0 - (2.0 * t))),
            );
            // The final canvas lens can enlarge a capped WebGL layer. Budget
            // ink by displayed height even when no more mesh detail resolves.
            let close: f64 =
                crate::combat_fx::clamp(((height / self.screen_pixel.get()) - 165.0) / 280.0);
            put(
                &get(&u, "inkScale"),
                "value",
                js(1.0 - (((0.33 * close) * close) * (3.0 - (2.0 * close)))),
            );
            if portrait.is_truthy() {
                method(
                    &get(&get(&u, "bounceTint"), "value"),
                    "copy",
                    &[get(&portrait, "fill")],
                );
            } else {
                method(
                    &get(&get(&u, "bounceTint"), "value"),
                    "set",
                    &[js(0.0), js(0.0), js(0.0)],
                );
            }
        }
        if rig.is_truthy() && (get(&get(&get(&rig, "root"), "userData"), "enemy") != js(3.0)) {
            num(&method(
                &self.contacts,
                "push",
                std::slice::from_ref(&shader),
            ));
            if (!(get(&get(&get(&rig, "root"), "userData"), "enemy")).is_truthy())
                && (get(&get(&get(&rig, "root"), "userData"), "keeper") == J::UNDEFINED)
            {
                *self.hero_rig.borrow_mut() = rig.clone();
            }
            if get(&get(&get(&rig, "root"), "userData"), "keeper") == js(2.0) {
                put(
                    &get(&u, "counter"),
                    "value",
                    js(self.counter_strength.get()),
                );
                // Preserve the dark armor under the contact star when another
                // attack (e.g. a bolt) also triggers the seal's damage flash.
                if (self.seal.borrow().clone()).is_truthy() {
                    put(
                        &get(&u, "flash"),
                        "value",
                        scalar(&get(&u, "flash"), "value")
                            * (0.24
                                + (0.76
                                    * crate::combat_fx::ease(
                                        (self.time.get()
                                            - num(&get(&self.seal.borrow().clone(), "start")))
                                            / 0.15,
                                    ))),
                    );
                }
                self.odachi_light(
                    rig.clone(),
                    shader.clone(),
                    (1.0 - scalar(&get(&u, "dissolve"), "value"))
                        * (1.0 - (0.76 * self.counter_strength.get())),
                );
            }
        }
        let source = lookup(&sunlight(), js(self.area.get()));
        let direction = get(&source, "direction");
        let fill = get(&source, "fill");
        let key = get(&source, "key");
        let stones = get(&source, "stones");
        method(
            &get(&get(&u, "keyDir"), "value"),
            "copy",
            &[{
                let lhs = get(&portrait, "key");
                if lhs.is_undefined() || lhs.is_null() {
                    direction.clone()
                } else {
                    lhs
                }
            }],
        );
        method(
            &get(&get(&u, "sky"), "value"),
            "copy",
            std::slice::from_ref(&fill),
        );
        method(
            &get(&get(&u, "paving"), "value"),
            "copy",
            std::slice::from_ref(&stones),
        );
        method(
            &get(&get(&u, "sun"), "value"),
            "copy",
            std::slice::from_ref(&key),
        );
        if self.eclipse.get() > 0.0 {
            let hue: J = set_rgb(self.color.clone(), self.accent.get());
            let strength: f64 = self.eclipse.get() * (if self.reduced { 0.56 } else { 1.0 });
            method(
                &get(&get(&u, "sky"), "value"),
                "lerp",
                &[hue.clone(), js(strength * 0.22)],
            );
            method(
                &get(&get(&u, "paving"), "value"),
                "lerp",
                &[hue.clone(), js(strength * 0.29)],
            );
            if self.hero_x.borrow().clone() == J::UNDEFINED {
                method(
                    &get(&get(&u, "sun"), "value"),
                    "lerp",
                    &[hue.clone(), js(strength * 0.46)],
                );
            } else {
                method(
                    &method(
                        &get(&get(&u, "sun"), "value"),
                        "lerp",
                        &[hue.clone(), js(strength * 0.23)],
                    ),
                    "multiplyScalar",
                    &[js(1.0 - (0.13 * strength))],
                );
            }
        }
        let hero: J = {
            let lhs = {
                let lhs = actor.clone();
                if (lhs).is_truthy() {
                    js(!crate::flag(&actor, "enemy"))
                } else {
                    lhs
                }
            };
            if (lhs).is_truthy() {
                js(get(&actor, "keeper") == J::UNDEFINED)
            } else {
                lhs
            }
        };
        put(
            &get(&u, "bloodRim"),
            "value",
            if (self.hero_x.borrow().clone() != J::UNDEFINED)
                && (if rig.is_truthy() {
                    hero.is_truthy()
                } else {
                    x == num(&self.hero_x.borrow().clone())
                })
            {
                js(self.eclipse.get() * (if self.reduced { 0.56 } else { 1.0 }))
            } else {
                js(0.0)
            },
        );
        // One bounce per actor, independent of how many chain targets overlap.
        let mut bounce: f64 = 0.0;
        let mut pool: J = J::UNDEFINED;
        for entry in items(&self.lamps) {
            let lamp: J = entry;
            if !crate::flag(&lamp, "element") {
                continue;
            }
            let dx: f64 = (scalar(&lamp, "x") - x) / scalar(&lamp, "radius");
            let height: f64 = f64::max(0.0, (-y) - 0.67) / scalar(&lamp, "radius");
            let spill: f64 = road_power(lamp.clone())
                * pow(
                    crate::combat_fx::clamp((1.0 - (dx * dx)) - (height * height)),
                    2.0,
                );
            if spill > bounce {
                bounce = spill;
                pool = lamp.clone();
            }
        }
        if pool.is_truthy() {
            let boost: bool = (!self.reduced) && (spell_gain(get(&pool, "element")) > 1.0);
            let strength: f64 = crate::combat_fx::clamp(bounce)
                * (if self.reduced {
                    0.29
                } else if boost {
                    0.79
                } else {
                    0.71
                });
            set_rgb(self.color.clone(), reflected_hue(pool.clone()));
            if rig.is_truthy() && boost {
                method(
                    &get(&get(&u, "bounceTint"), "value"),
                    "addScaledVector",
                    &[self.color.clone(), js(strength * 0.127)],
                );
            }
            method(
                &get(&get(&u, "paving"), "value"),
                "lerp",
                &[
                    method(
                        &self.color,
                        "multiplyScalar",
                        &[(if boost { js(1.72) } else { js(1.42) })],
                    ),
                    js(strength),
                ],
            );
        }
        for entry in items(&self.lobes) {
            let source = entry;
            let side = scalar(&source, "side");
            let center = get(&source, "center");
            let tint = get(&source, "tint");
            method(&center, "set", &[js(0.0), js(0.0), js(0.0)]);
            method(&tint, "set", &[js(0.0), js(0.0), js(0.0)]);
            let mut total: f64 = 0.0;
            for entry in items(&self.lamps) {
                let l: J = entry;
                if rig.is_truthy() && (l.clone() == self.tide.borrow().clone()) {
                    continue;
                }
                let dx = scalar(&l, "x") - x;
                let dy = scalar(&l, "y") - y;
                let inv: f64 = 1.0 / (scalar(&l, "radius") * scalar(&l, "radius"));
                let near: f64 =
                    crate::combat_fx::clamp(1.0 - ((((dx * dx) + (dy * dy)) * inv) * 0.62));
                let gain: f64 = if self.reduced {
                    1.0
                } else {
                    spell_gain(get(&l, "element"))
                };
                let weight: f64 = (((gain * scalar(&l, "power")) * near) * near)
                    * crate::combat_fx::clamp(0.5 + ((side * dx) * 1.4));
                if !truth(weight) {
                    continue;
                }
                put(
                    &center,
                    "x",
                    scalar(&center, "x") + (weight * scalar(&l, "x")),
                );
                put(
                    &center,
                    "y",
                    scalar(&center, "y") - (weight * scalar(&l, "y")),
                );
                put(&center, "z", scalar(&center, "z") + (weight * inv));
                method(
                    &tint,
                    "addScaledVector",
                    &[set_rgb(self.color.clone(), scalar(&l, "rgb")), js(weight)],
                );
                total += weight;
            }
            let pos = get(
                &lookup(&u, if side < 0.0 { js("lampA") } else { js("lampB") }),
                "value",
            );
            let power = get(
                &lookup(
                    &u,
                    if side < 0.0 {
                        js("lightA")
                    } else {
                        js("lightB")
                    },
                ),
                "value",
            );
            if total > 0.0 {
                method(&center, "multiplyScalar", &[js(1.0 / total)]);
                // Snap the lit region to a fresh strike on its peak frame.
                // Only trail the center as illumination recedes.
                method(
                    &tint,
                    "multiplyScalar",
                    &[js(
                        (if self.reduced { 0.68 } else { 1.15 }) / (1.0 + (0.36 * total))
                    )],
                );
                method(
                    &pos,
                    "lerp",
                    &[
                        center.clone(),
                        (if (num(&method(&tint, "lengthSq", &[]))
                            > num(&method(&power, "lengthSq", &[])))
                            || (num(&method(&power, "lengthSq", &[])) < 0.001)
                        {
                            js(1.0)
                        } else {
                            js(blend)
                        }),
                    ],
                );
            }
            // A flash should register on the contact frame even at high FPS.
            method(
                &power,
                "lerp",
                &[
                    tint.clone(),
                    (if num(&method(&tint, "lengthSq", &[])) > num(&method(&power, "lengthSq", &[]))
                    {
                        js(1.0)
                    } else {
                        js(blend)
                    }),
                ],
            );
        }
        // Let the local color define a heavy hit instead of whitening all
        // exposed planes while the wound and hot weapon overlap.
        if portrait.is_truthy() || (rig.is_truthy() && (self.tide.borrow().clone()).is_truthy()) {
            let exposure: f64 = f64::max(
                num(&method(&get(&get(&u, "lightA"), "value"), "length", &[])),
                num(&method(&get(&get(&u, "lightB"), "value"), "length", &[])),
            );
            put(
                &get(&u, "flash"),
                "value",
                scalar(&get(&u, "flash"), "value")
                    * (1.0 - (0.58 * crate::combat_fx::clamp((exposure - 0.65) / 0.92))),
            );
            if (self.tide.borrow().clone()).is_truthy() {
                put(
                    &get(&u, "flash"),
                    "value",
                    scalar(&get(&u, "flash"), "value")
                        * (1.0
                            - ((0.52 * num(&get(&self.tide.borrow().clone(), "power")))
                                * crate::combat_fx::clamp(
                                    1.0 - (num(&get(&self.tide.borrow().clone(), "x")) - x).abs(),
                                ))),
                );
            }
        }
    }
    // The odachi bows away from the guard-to-tip chord. Trace the foot
    // of its free tongues in the weapon's own frame, including blade roll.
    fn flame_point(&self, rig: J, along: f64) -> J {
        let tip = get(&get(&rig, "tip"), "position");
        method(
            &self.fire_root,
            "set",
            &[
                js(scalar(&tip, "x") * along),
                js(((scalar(&tip, "y") * along) * along) + (0.029 * scalar(&tip, "x"))),
                js(0.0),
            ],
        );
        method(
            &self.fire_root,
            "applyMatrix4",
            &[get(&get(&rig, "weapon"), "matrixWorld")],
        );
        put(
            &self.fire_root,
            "y",
            (scalar(&self.fire_root, "z") * crate::stage::pitch())
                - (scalar(&self.fire_root, "y") * crate::stage::rise()),
        );
        self.fire_root.clone()
    }
    fn odachi_light(&self, rig: J, shader: J, fade: f64) {
        method(
            &get(&rig, "weapon"),
            "getWorldPosition",
            std::slice::from_ref(&self.hilt),
        );
        method(
            &get(&rig, "tip"),
            "getWorldPosition",
            std::slice::from_ref(&self.point),
        );
        let u = get(&shader, "uniforms");
        let clock = get(&get(&u, "clock"), "value");
        let flicker: f64 = if self.reduced {
            1.0
        } else {
            (1.0 + (0.14 * sin(num(&clock) * 17.0))) + (0.075 * sin(num(&clock) * 29.0))
        };
        // Use the delayed Tide contact, including a seal block. The soaked
        // status starts at cast time and lasts much longer than the splash.
        let splash: J = items(&get(&self.frame.borrow().clone(), "marks"))
            .rev()
            .find(|item| {
                let m: J = item.clone();
                ((((scalar(&m, "kind") == (crate::fx::TIDE as f64))
                    && (get(&m, "keeper") == js(2.0)))
                    && (scalar(&m, "target").abs() == 6.0))
                    && (self.time.get() >= scalar(&m, "start")))
                    && ((self.time.get() - scalar(&m, "start"))
                        < crate::combat_fx::steam_duration())
            })
            .unwrap_or(J::UNDEFINED);
        let dx = scalar(&self.point, "x") - scalar(&self.hilt, "x");
        let dy: f64 = ((scalar(&self.point, "z") - scalar(&self.hilt, "z"))
            * crate::stage::pitch())
            - ((scalar(&self.point, "y") - scalar(&self.hilt, "y")) * crate::stage::rise());
        let y: f64 = (scalar(&self.hilt, "z") * crate::stage::pitch())
            - (scalar(&self.hilt, "y") * crate::stage::rise());
        let mut quench: f64 = 0.0;
        if splash.is_truthy() {
            // Pin the first intersection to the burning span. Follow the
            // recoil with that point as the crest runs past the guard.
            if !crate::flag(&splash, "steam") {
                let water: J = {
                    let lhs = self.tide.borrow().clone();
                    if lhs.is_undefined() || lhs.is_null() {
                        {
                            let record = object();
                            put(&record, "x", get(&get(&get(&rig, "root"), "position"), "x"));
                            put(&record, "y", get(&splash, "y"));
                            record
                        }
                    } else {
                        lhs
                    }
                };
                let mut nearest: f64 = f64::INFINITY;
                let mut along: f64 = 0.5;
                for i in 6..=37 {
                    let i = f64::from(i);
                    let p: J = self.flame_point(rig.clone(), i / 40.0);
                    let d = pow(scalar(&water, "x") - scalar(&p, "x"), 2.0)
                        + pow(scalar(&water, "y") - scalar(&p, "y"), 2.0);
                    if d < nearest {
                        nearest = d;
                        along = i / 40.0;
                    }
                }
                let source = self.flame_point(rig.clone(), along);
                let x = scalar(&source, "x");
                let y = scalar(&source, "y");
                put(&splash, "steam", {
                    let record = object();
                    put(&record, "along", js(along));
                    put(&record, "x", js(x));
                    put(&record, "y", js(y));
                    put(&record, "origin", {
                        let record = object();
                        put(&record, "x", js(x));
                        put(&record, "y", js(y));
                        record
                    });
                    record
                });
            } else {
                let root: J =
                    self.flame_point(rig.clone(), scalar(&get(&splash, "steam"), "along"));
                put(&get(&splash, "steam"), "x", scalar(&root, "x"));
                put(&get(&splash, "steam"), "y", scalar(&root, "y"));
            }
            let steam = get(&splash, "steam");
            let recovery: f64 = crate::combat_fx::clamp(
                (((self.time.get() - scalar(&splash, "start"))
                    / crate::combat_fx::steam_duration())
                    - 0.3)
                    / 0.7,
            );
            quench = 1.0 - ((recovery * recovery) * (3.0 - (2.0 * recovery)));
            method(
                &get(&get(&u, "steam"), "value"),
                "set",
                &[
                    get(&steam, "x"),
                    js(-scalar(&steam, "y")),
                    js(quench * (if self.reduced { 0.38 } else { 1.0 })),
                ],
            );
        } else {
            method(
                &get(&get(&u, "steam"), "value"),
                "set",
                &[js(0.0), js(0.0), js(0.0)],
            );
        }
        // Keep the armor spill and canvas bloom on the same heat curve.
        method(
            &get(&get(&u, "odachiStart"), "value"),
            "copy",
            std::slice::from_ref(&self.hilt),
        );
        method(
            &get(&get(&u, "odachiSpan"), "value"),
            "subVectors",
            &[self.point.clone(), self.hilt.clone()],
        );
        put(
            &get(&u, "odachiHeat"),
            "value",
            js((fade * flicker) * (1.0 - (0.78 * quench))),
        );
        let length: f64 = hypot(dx, dy);
        let r = num(&get(&get(&get(&rig, "root"), "scale"), "y")) * 0.16;
        if length < 0.001 {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c)
            .translate(scalar(&self.hilt, "x"), y)
            .unwrap_throw();
        ctx(&self.c).rotate(atan2(dy, dx)).unwrap_throw();
        ctx(&self.c)
            .set_global_composite_operation("screen")
            .unwrap_throw();
        ctx(&self.c).set_global_alpha(
            ctx(&self.c).global_alpha() * (0.68 * scalar(&get(&u, "odachiHeat"), "value")),
        );
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                self.bloom.unchecked_ref(),
                length * 0.02,
                -r,
                length * 1.06,
                r * 2.0,
            )
            .unwrap_throw();
        ctx(&self.c).restore();
    }
    // Use the motion clock carried by the runner. Damage can be delayed
    // several ticks, especially for a travelling counter or a multi-kill.
    fn release(&self, f: J, scroll: f64) {
        let hero = get(&f, "hero");
        if (((!crate::flag(&f, "sockets")) || crate::flag(&hero, "block"))
            || crate::flag(&hero, "spell"))
            || ({
                let lhs = get(&hero, "stagger");
                if lhs.is_undefined() || lhs.is_null() {
                    1.0
                } else {
                    num(&lhs)
                }
            } < 0.135)
        {
            method(&self.katana_stroke, "reset", &[]);
            return;
        }
        let rig: J = self.hero_rig.borrow().clone();
        let sockets = get(&f, "sockets");
        if (!rig.is_truthy()) && (!crate::flag(&sockets, "bladeSamples")) {
            method(&self.katana_stroke, "reset", &[]);
            return;
        }
        let dash: f64 = {
            let lhs = get(&hero, "dash");
            if lhs.is_undefined() || lhs.is_null() {
                -1.0
            } else {
                num(&lhs)
            }
        };
        if dash >= 0.0 {
            method(
                &self.katana_stroke,
                "draw",
                &[
                    rig.clone(),
                    js("dash"),
                    get(&f, "t"),
                    js(dash - 0.056),
                    js(scroll),
                    get(&sockets, "bladeSamples"),
                ],
            );
            return;
        }
        let cut: f64 = {
            let lhs = get(&hero, "cut");
            if lhs.is_undefined() || lhs.is_null() {
                f64::INFINITY
            } else {
                num(&lhs)
            }
        };
        let returning: bool = items(&get(&f, "marks")).any(|item| {
            let m: J = item;
            ((scalar(&m, "kind") == (crate::fx::RIPOSTE as f64))
                && (get(&m, "flight") != J::UNDEFINED))
                && (((scalar(&f, "t") - cut) - scalar(&m, "flight")).abs() < 0.001)
        });
        let stroke: J = if returning {
            js("counter")
        } else if get(&hero, "combo") == js(3.0) {
            js("spin")
        } else {
            if get(&hero, "combo") == js(2.0) {
                js("rising")
            } else {
                js("kesa")
            }
        };
        method(
            &self.katana_stroke,
            "draw",
            &[
                rig.clone(),
                stroke.clone(),
                get(&f, "t"),
                js(cut - 0.036),
                js(scroll),
                get(&sockets, "bladeSamples"),
            ],
        );
    }
    fn cleave(&self, f: J, scroll: f64) {
        let lord = scalar(&get(&f, "s"), "bossId") == 2.0;
        if (get(&get(&f, "s"), "frost")).is_truthy()
            || ((!lord) && (scalar(&get(&f, "s"), "bossId") != 0.0))
        {
            method(&self.keeper_stroke, "reset", &[]);
            return;
        }
        let boss: J = items(&get(&f, "actors"))
            .find(|item| {
                let a: J = item.clone();
                scalar(&get(&a, "e"), "kind") == 6.0
            })
            .unwrap_or(J::UNDEFINED);
        if !boss.is_truthy() {
            method(&self.keeper_stroke, "reset", &[]);
            return;
        }
        let source = boss.clone();
        let e = get(&source, "e");
        let landed: J = items(&get(&f, "marks"))
            .rev()
            .find(|item| {
                let m: J = item.clone();
                ((((scalar(&m, "id") == scalar(&e, "id")) && (scalar(&m, "target") == 6.0))
                    && ((scalar(&m, "kind") == (crate::fx::HIT as f64))
                        || (scalar(&m, "kind") == (crate::fx::EVADE as f64))))
                    && (scalar(&f, "t") >= scalar(&m, "start")))
                    && ((scalar(&f, "t") - scalar(&m, "start")) < 0.04)
            })
            .unwrap_or(J::UNDEFINED);
        let attack: f64 = {
            let lhs = get(&landed, "attack");
            if lhs.is_undefined() || lhs.is_null() {
                scalar(&e, "move")
            } else {
                num(&lhs)
            }
        };
        let wave: bool =
            (lord && (attack == (crate::attack::WAVE as f64))) && (!landed.is_truthy());
        if if lord {
            !((wave || (attack == (crate::attack::RUSH as f64)))
                || (attack == (crate::attack::FEINT as f64)))
        } else {
            attack != (crate::attack::SLAM as f64)
        } {
            method(&self.keeper_stroke, "reset", &[]);
            return;
        }
        if (!landed.is_truthy()) && (!crate::flag(&e, "tell")) {
            method(&self.keeper_stroke, "reset", &[]);
            return;
        }
        // The travelling wave leaves the odachi 21 ticks before damage.
        let age: f64 = if landed.is_truthy() {
            scalar(&f, "t") - scalar(&landed, "start")
        } else {
            ((scalar(&f, "fraction") - scalar(&e, "tell")) + (if wave { 21.0 } else { 0.0 }))
                / (crate::FPS as f64)
        };
        let rig: J = items(&js(items(&self.contacts)
            .enumerate()
            .map(|(_index, item)| posed_rig(item))
            .collect::<js_sys::Array>()))
        .find(|item| {
            let r: J = item.clone();
            (get(&get(&get(&r, "root"), "userData"), "keeper") == get(&get(&f, "s"), "bossId"))
                && (num(&get(&get(&get(&r, "root"), "position"), "x"))
                    == scalar(&get(&boss, "p"), "x"))
        })
        .unwrap_or(J::UNDEFINED);
        if !rig.is_truthy() {
            method(&self.keeper_stroke, "reset", &[]);
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * self.sweep_gain.get());
        method(
            &self.keeper_stroke,
            "draw",
            &[
                rig.clone(),
                (if lord { js("odachi") } else { js("slam") }),
                get(&f, "t"),
                js(age),
                js(scroll),
            ],
        );
        ctx(&self.c).restore();
    }
    // The long cast shadow already follows the sun. Project only the low
    // portion of a sword straight onto the road, fading back toward the hilt.
    fn blade_contact(&self, rig: J, floor: f64, lift: f64, opacity: f64) {
        method(
            &get(&rig, "weapon"),
            "getWorldPosition",
            std::slice::from_ref(&self.hilt),
        );
        method(
            &get(&rig, "tip"),
            "getWorldPosition",
            std::slice::from_ref(&self.point),
        );
        let size = num(&get(&get(&get(&rig, "root"), "scale"), "y"));
        let ground: f64 =
            num(&get(&get(&get(&rig, "root"), "position"), "y")) - (lift / crate::stage::rise());
        let reach: f64 = size * 0.16;
        if f64::min(scalar(&self.hilt, "y"), scalar(&self.point, "y")) >= (ground + reach) {
            return;
        }
        let dx = scalar(&self.point, "x") - scalar(&self.hilt, "x");
        let dy: f64 = (scalar(&self.point, "z") - scalar(&self.hilt, "z")) * crate::stage::pitch();
        let length: f64 = hypot(dx, dy);
        let w: f64 = (0.17 * length) + (size * 0.021);
        ctx(&self.c).save();
        ctx(&self.c)
            .translate(
                scalar(&self.hilt, "x"),
                floor
                    + ((scalar(&self.hilt, "z")
                        - num(&get(&get(&get(&rig, "root"), "position"), "z")))
                        * crate::stage::pitch()),
            )
            .unwrap_throw();
        ctx(&self.c).rotate(atan2(dy, dx)).unwrap_throw();
        for i in 1..=6 {
            let i = f64::from(i);
            let u: f64 = i / 6.0;
            let near: f64 = crate::combat_fx::clamp(
                1.0 - ((crate::combat_fx::mix(
                    scalar(&self.hilt, "y"),
                    scalar(&self.point, "y"),
                    u,
                ) - ground)
                    / reach),
            );
            if !truth(near) {
                continue;
            }
            let h: f64 = size * (0.038 - (0.023 * near));
            ctx(&self.c).set_global_alpha(((opacity * 0.26) * near) * near);
            ctx(&self.c)
                .draw_image_with_html_canvas_element_and_dw_and_dh(
                    self.contact.unchecked_ref(),
                    (u * length) - w,
                    -h,
                    w * 2.0,
                    h * 2.0,
                )
                .unwrap_throw();
        }
        ctx(&self.c).restore();
    }
    // A planted heavy can strike without leaving the floor. Share that
    // compression beat with the body shadow, but only load grounded soles.
    fn compression(&self, e: J) -> f64 {
        if (!(self.frame.borrow().clone()).is_truthy())
            || ((scalar(&e, "kind") != 6.0) && (scalar(&e, "kind") != 4.0))
        {
            return 0.0;
        }
        let hit: J = items(&get(&self.frame.borrow().clone(), "marks"))
            .rev()
            .find(|item| {
                let m: J = item.clone();
                (((scalar(&m, "id") == scalar(&e, "id"))
                    && (self.time.get() >= scalar(&m, "start")))
                    && ((self.time.get() - scalar(&m, "start")) < 0.18))
                    && crate::combat_fx::response(&m).slam
            })
            .unwrap_or(J::UNDEFINED);
        if hit.is_truthy() {
            pow(
                1.0 - ((self.time.get() - scalar(&hit, "start")) / 0.18),
                2.0,
            )
        } else {
            0.0
        }
    }
    fn touchdown(&self, ankle: J, clearance: f64) -> f64 {
        let last = method(&self.steps, "get", std::slice::from_ref(&ankle));
        if ((!last.is_truthy()) || (self.time.get() < scalar(&last, "t")))
            || ((self.time.get() - scalar(&last, "t")) > 0.12)
        {
            method(
                &self.steps,
                "set",
                &[ankle.clone(), {
                    let record = object();
                    put(&record, "t", js(self.time.get()));
                    put(&record, "clearance", js(clearance));
                    put(&record, "speed", js(0.0));
                    put(&record, "landed", js(-1.0));
                    put(&record, "force", js(0.0));
                    record
                }],
            );
            return 0.0;
        }
        if self.time.get() > scalar(&last, "t") {
            let dt: f64 = self.time.get() - scalar(&last, "t");
            let down: f64 = (scalar(&last, "clearance") - clearance) / dt;
            // Retain the approach speed through the last few millimetres of IK
            // easing. A stationary crouch cannot retrigger the landing pulse.
            put(
                &last,
                "speed",
                f64::max(down, scalar(&last, "speed") * exp((-dt) * 24.0)),
            );
            if (scalar(&last, "clearance") > 0.006) && (clearance <= 0.006) {
                put(
                    &last,
                    "force",
                    crate::combat_fx::clamp((scalar(&last, "speed") - 0.45) / 1.65),
                );
                put(&last, "landed", self.time.get());
                put(&last, "speed", 0.0);
            }
            put(&last, "t", self.time.get());
            put(&last, "clearance", clearance);
        }
        scalar(&last, "force")
            * pow(
                crate::combat_fx::clamp(
                    1.0 - ((self.time.get() - scalar(&last, "landed")) / 0.135),
                ),
                2.0,
            )
    }
    fn plant(&self, shader: J) {
        let rig: J = posed_rig(shader.clone());
        let source = rig.clone();
        let root = get(&source, "root");
        let foot = get(&source, "foot");
        let off_foot = get(&source, "offFoot");
        let enemy: J = {
            let lhs = get(&get(&root, "userData"), "enemy");
            if !(lhs).is_truthy() {
                js(get(&get(&root, "userData"), "keeper") != J::UNDEFINED)
            } else {
                lhs
            }
        };
        let actor: J = {
            let lhs = enemy.clone();
            if (lhs).is_truthy() {
                items(&get(&self.frame.borrow().clone(), "actors"))
                    .find(|item| {
                        let source = item.clone();
                        let p = get(&source, "p");
                        scalar(&p, "x") == scalar(&get(&root, "position"), "x")
                    })
                    .unwrap_or(J::UNDEFINED)
            } else {
                lhs
            }
        };
        if ((self.frame.borrow().clone()).is_truthy() && enemy.is_truthy()) && (!actor.is_truthy())
        {
            return;
        }
        let floor: J = if actor.is_truthy() {
            {
                let lhs = get(&get(&actor, "p"), "depth");
                if lhs.is_undefined() || lhs.is_null() {
                    js(crate::foes::ground_lane(&get(&actor, "e")))
                } else {
                    lhs
                }
            }
        } else {
            js(0.0)
        };
        let size = scalar(&get(&root, "scale"), "y");
        let lift: f64 = f64::max(
            0.0,
            (num(&floor) + (scalar(&get(&root, "position"), "y") * crate::stage::rise()))
                - (scalar(&get(&root, "position"), "z") * crate::stage::pitch()),
        );
        let opacity: f64 = 1.0 - num(&get(&get(&get(&shader, "uniforms"), "dissolve"), "value"));
        crate::stage::cast_shadow(
            ctx(&self.c),
            rig.clone(),
            num(&floor),
            lift,
            num(&get(&lookup(&sunlight(), js(self.area.get())), "cast")),
            opacity,
            crate::stage::snow_stage(self.area.get()),
        );
        if ((!enemy.is_truthy()) || (get(&get(&root, "userData"), "keeper") == js(2.0)))
            || (get(&get(&root, "userData"), "enemy") == js(1.0))
        {
            self.blade_contact(rig.clone(), num(&floor), lift, opacity);
        }
        let strike: f64 = if actor.is_truthy() {
            self.compression(get(&actor, "e"))
        } else {
            0.0
        };
        let wolf = get(&get(&root, "userData"), "enemy") == js(2.0);
        let soles: J = if wolf {
            array(&[
                foot.clone(),
                off_foot.clone(),
                get(&rig, "hand"),
                get(&rig, "offHand"),
            ])
        } else {
            array(&[foot.clone(), off_foot.clone()])
        };
        let sole: f64 = if get(&rig, "lumbar").is_truthy() {
            0.04
        } else {
            0.067
        };
        let clearance = |y: f64| -> f64 {
            f64::max(
                0.0,
                (lift + ((y - scalar(&get(&root, "position"), "y")) * crate::stage::rise())) / size,
            )
        };
        let pressure =
            |height: f64| -> f64 { pow(crate::combat_fx::clamp(1.0 - (height / 0.034)), 1.6) };
        for entry in items(&soles) {
            let ankle: J = entry;
            method(&ankle, "updateWorldMatrix", &[js(true), js(false)]);
            method(
                &method(&self.heel, "set", &[js(-0.037), js(-sole), js(0.0)]),
                "applyMatrix4",
                &[get(&ankle, "matrixWorld")],
            );
            method(
                &method(
                    &self.point,
                    "set",
                    &[
                        (if wolf { js(0.123) } else { js(0.091) }),
                        js(-sole),
                        js(0.0),
                    ],
                ),
                "applyMatrix4",
                &[get(&ankle, "matrixWorld")],
            );
            let heel_lift: f64 = clearance(scalar(&self.heel, "y"));
            let toe_lift: f64 = clearance(scalar(&self.point, "y"));
            let compression: f64 = f64::max(
                strike,
                self.touchdown(ankle.clone(), f64::min(heel_lift, toe_lift)),
            );
            let rear: f64 = pressure(heel_lift);
            let front: f64 = pressure(toe_lift);
            let load: f64 = f64::max(rear, front);
            if !truth(load) {
                continue;
            }
            let dx = scalar(&self.point, "x") - scalar(&self.heel, "x");
            let dy: f64 =
                (scalar(&self.point, "z") - scalar(&self.heel, "z")) * crate::stage::pitch();
            let center: f64 = front / (rear + front);
            let footprint: f64 = (0.48 + (0.52 * load)) * (1.0 + (0.095 * compression));
            let w: f64 = footprint
                * ((size * 0.022) + (((0.48 * hypot(dx, dy)) * f64::min(front, rear)) / load));
            let h: f64 = (f64::max(self.screen_pixel.get(), size * 0.011) * footprint)
                * (1.0 + (0.31 * compression));
            ctx(&self.c).save();
            ctx(&self.c)
                .translate(
                    scalar(&self.heel, "x") + (dx * center),
                    (num(&floor)
                        + ((scalar(&self.heel, "z") - scalar(&get(&root, "position"), "z"))
                            * crate::stage::pitch()))
                        + (dy * center),
                )
                .unwrap_throw();
            ctx(&self.c).rotate(atan2(dy, dx)).unwrap_throw();
            // Soft occlusion extends a few pixels beyond the loaded half of
            // the foot. Keep the near-black core directly against the sole.
            let alpha: f64 = (ctx(&self.c).global_alpha() * load) * opacity;
            ctx(&self.c).set_global_alpha(alpha * (0.57 + (0.43 * compression)));
            ctx(&self.c)
                .draw_image_with_html_canvas_element_and_dw_and_dh(
                    self.contact.unchecked_ref(),
                    (-w) * 1.32,
                    (-h) * 2.0,
                    w * 2.64,
                    h * 4.0,
                )
                .unwrap_throw();
            ctx(&self.c).set_global_alpha(alpha * (0.85 + (0.15 * compression)));
            ctx(&self.c).scale(w, h).unwrap_throw();
            ctx(&self.c).set_fill_style_str("#060411");
            ctx(&self.c).fill_with_path_2d(as_path(&self.sole_core));
            ctx(&self.c).restore();
        }
    }
    fn anchor(&self, mut x: f64, y: f64, floor: f64, size: f64, mass: f64) {
        let lift: f64 = f64::max(0.0, floor - y) / size;
        let pressure: f64 = (0.64 * mass) / ((1.0 + (lift * 6.0)) + ((lift * lift) * 8.0));
        if pressure < 0.015 {
            return;
        }
        let width: f64 = size / (1.0 + (1.6 * lift));
        let w: f64 = width * (0.18 + (0.13 * mass));
        let h: f64 = width * (0.027 + (0.024 * mass));
        x += (w * num(&get(&lookup(&sunlight(), js(self.area.get())), "cast"))) * 0.34;
        ctx(&self.c).set_global_alpha(pressure);
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                self.contact.unchecked_ref(),
                x - w,
                floor - h,
                w * 2.0,
                h * 2.0,
            )
            .unwrap_throw();
    }
    // Resolve after the rig pass has sampled the weapon and wound sockets.
    // A Surge can hit a whole pack at once. Give the lens one focal point.
    fn expose_impact(&self, f: J) {
        let mut focus: J = J::UNDEFINED;
        let mut tint: J = J::UNDEFINED;
        let duration: f64 = 0.083;
        for entry in items(&get(&f, "marks")) {
            let m: J = entry;
            let age = scalar(&f, "t") - scalar(&m, "start");
            if ((!crate::flag(&m, "target")) || (age < 0.0)) || (age >= duration) {
                continue;
            }
            let color: J;
            if ((((scalar(&m, "kind") == (crate::fx::HIT as f64))
                || (scalar(&m, "kind") == (crate::fx::EVADE as f64)))
                && (scalar(&m, "target") == 6.0))
                && (get(&m, "keeper") == js(0.0)))
                && (get(&m, "attack") == js(crate::attack::SLAM as f64))
            {
                color = js("#ff6925");
            } else if crate::combat_fx::response(&m).moon {
                color = js("#ff2047");
            } else {
                if scalar(&m, "kind") == (crate::fx::FINISH as f64) {
                    color = js("#ffbd48");
                } else {
                    if (scalar(&m, "kind") == (crate::fx::SHATTER as f64))
                        && items(&get(&f, "casts")).any(|item| {
                            let a: J = item;
                            ((scalar(&a, "start") == scalar(&m, "tick"))
                                && (scalar(&a, "kind") >= (crate::fx::DASH as f64)))
                                && (scalar(&a, "kind") <= (crate::fx::BLOOM as f64))
                        })
                    {
                        color = js("#55eeff");
                    } else {
                        continue;
                    }
                }
            }
            if focus.is_truthy()
                && ((scalar(&focus, "start") > scalar(&m, "start"))
                    || ((scalar(&focus, "start") == scalar(&m, "start"))
                        && (scalar(&m, "target").abs() != 6.0)))
            {
                continue;
            }
            focus = m.clone();
            tint = color.clone();
        }
        if focus.is_truthy() {
            let hit: J = {
                let lhs = get(&focus, "slam");
                if lhs.is_undefined() || lhs.is_null() {
                    get(&focus, "contact")
                } else {
                    lhs
                }
            };
            let age = scalar(&f, "t") - scalar(&focus, "start");
            let power: f64 = 1.0
                - pow(
                    crate::combat_fx::clamp((age - 0.016) / (duration - 0.016)),
                    1.25,
                );
            crate::stage::impact_vignette(
                ctx(&self.c),
                {
                    let lhs = get(&hit, "x");
                    if lhs.is_undefined() || lhs.is_null() {
                        scalar(&focus, "x") * scalar(&f, "ratio")
                    } else {
                        num(&lhs)
                    }
                },
                {
                    let lhs = get(&hit, "y");
                    if lhs.is_undefined() || lhs.is_null() {
                        scalar(&focus, "y")
                    } else {
                        num(&lhs)
                    }
                },
                tint.clone(),
                js(power),
            );
        } else {
            let contact: J = items(&get(&f, "marks"))
                .rev()
                .find(|item| {
                    let m: J = item.clone();
                    crate::combat_fx::impact_frame(m.clone(), scalar(&f, "t") - scalar(&m, "start"))
                })
                .unwrap_or(J::UNDEFINED);
            if contact.is_truthy() {
                crate::stage::impact_vignette(
                    ctx(&self.c),
                    scalar(&contact, "x") * scalar(&f, "ratio"),
                    scalar(&contact, "y"),
                    J::UNDEFINED,
                    J::UNDEFINED,
                );
            }
        }
    }
    // A reflected pool is confined to the paving and breaks up along its
    // horizontal seams. Paint each swatch once, then reuse it for each light.
    fn reflect(&self) {
        ctx(&self.c).save();
        if (self.frame.borrow().clone()).is_truthy() {
            let source = self.frame.borrow().clone();
            let hero = get(&source, "hero");
            let actors = get(&source, "actors");
            let marks = get(&source, "marks");
            let ratio = scalar(&source, "ratio");
            let t = scalar(&source, "t");
            invoke(
                &self.plates,
                &[self.frame.borrow().clone(), js(self.detail.get())],
            );
            if !self.reduced {
                self.expose_impact(self.frame.borrow().clone());
            }
            if (self.counter.borrow().clone()).is_truthy() && (!self.reduced) {
                let age: f64 = t - num(&get(&self.counter.borrow().clone(), "start"));
                if (age >= 0.0) && (age < 0.115) {
                    ctx(&self.c).set_global_alpha(0.26 * pow(1.0 - (age / 0.115), 2.0));
                    ctx(&self.c)
                        .draw_image_with_html_canvas_element_and_dw_and_dh(
                            self.shade_brush.unchecked_ref(),
                            (num(&get(&self.counter.borrow().clone(), "x")) * ratio) - 0.96,
                            num(&get(&self.counter.borrow().clone(), "y")) - 0.74,
                            1.92,
                            1.48,
                        )
                        .unwrap_throw();
                }
            }
            self.anchor(scalar(&hero, "x"), scalar(&hero, "y"), 0.0, 1.0, 0.46);
            for entry in items(&actors) {
                let source = entry;
                let p = get(&source, "p");
                let e = get(&source, "e");
                let heavy: bool = (scalar(&e, "kind") == 6.0) || (scalar(&e, "kind") == 4.0);
                self.anchor(
                    scalar(&p, "x"),
                    scalar(&p, "y"),
                    {
                        let lhs = get(&p, "depth");
                        if lhs.is_undefined() || lhs.is_null() {
                            crate::foes::ground_lane(&e)
                        } else {
                            num(&lhs)
                        }
                    },
                    scalar(&p, "size"),
                    if heavy {
                        0.57 + (0.24 * self.compression(e.clone()))
                    } else {
                        0.32
                    },
                );
            }
            ctx(&self.c).set_global_alpha(1.0);
            if !self.reduced {
                for entry in items(&get(&self.frame.borrow().clone(), "casts")) {
                    let a: J = entry;
                    if scalar(&a, "kind") != (crate::fx::DASH as f64) {
                        continue;
                    }
                    let age: f64 = t - scalar(&a, "start");
                    // Capture the trailing toe while loaded, before the body leaves
                    // the ground. A skipped windup uses the stance's rear foot.
                    if ((self.hero_rig.borrow().clone()).is_truthy() && (age >= 0.0))
                        && (age < 0.056)
                    {
                        let sole: f64 =
                            if get(&self.hero_rig.borrow().clone(), "lumbar").is_truthy() {
                                0.04
                            } else {
                                0.067
                            };
                        method(
                            &method(&self.heel, "set", &[js(0.091), js(-sole), js(0.0)]),
                            "applyMatrix4",
                            &[get(
                                &get(&self.hero_rig.borrow().clone(), "foot"),
                                "matrixWorld",
                            )],
                        );
                        method(
                            &method(&self.point, "set", &[js(0.091), js(-sole), js(0.0)]),
                            "applyMatrix4",
                            &[get(
                                &get(&self.hero_rig.borrow().clone(), "offFoot"),
                                "matrixWorld",
                            )],
                        );
                        let toe: J = if scalar(&self.heel, "x") < scalar(&self.point, "x") {
                            self.heel.clone()
                        } else {
                            self.point.clone()
                        };
                        method(
                            &self.push_points,
                            "set",
                            &[a.clone(), {
                                let record = object();
                                put(&record, "x", get(&toe, "x"));
                                put(
                                    &record,
                                    "y",
                                    js((scalar(&toe, "z")
                                        - num(&get(
                                            &get(
                                                &get(&self.hero_rig.borrow().clone(), "root"),
                                                "position",
                                            ),
                                            "z",
                                        )))
                                        * crate::stage::pitch()),
                                );
                                record
                            }],
                        );
                    }
                    let toe = method(&self.push_points, "get", std::slice::from_ref(&a));
                    ctx(&self.c).set_global_alpha(self.detail.get());
                    method(
                        &self.impact,
                        "pushOff",
                        &[
                            js(age - 0.056),
                            {
                                let lhs = get(&toe, "x");
                                if lhs.is_undefined() || lhs.is_null() {
                                    js(-0.14)
                                } else {
                                    lhs
                                }
                            },
                            {
                                let lhs = get(&toe, "y");
                                if lhs.is_undefined() || lhs.is_null() {
                                    js(0.0)
                                } else {
                                    lhs
                                }
                            },
                            js(f64::min(1.46, 0.69 + (scalar(&a, "end") * 0.18))),
                        ],
                    );
                    let pass: f64 = dash_pass(self.frame.borrow().clone(), a.clone());
                    method(
                        &self.impact,
                        "landing",
                        &[
                            js(age - 0.246),
                            js((scalar(&a, "end") + pass) + 0.074),
                            js(1.0),
                        ],
                    );
                    method(
                        &self.impact,
                        "landing",
                        &[js(age - 0.465), js(0.0), js(-1.0)],
                    );
                }
                for entry in items(&marks) {
                    let m: J = entry;
                    let age: f64 = t - scalar(&m, "start");
                    if ((age < 0.0) || (age > 0.42)) || (!crate::flag(&m, "target")) {
                        continue;
                    }
                    let incoming: bool = (scalar(&m, "kind") == (crate::fx::HIT as f64))
                        || (scalar(&m, "kind") == (crate::fx::EVADE as f64));
                    ctx(&self.c).set_global_alpha(
                        self.trail_opacity(m.clone())
                            * crate::combat_fx::mix(
                                1.0,
                                self.detail.get(),
                                crate::combat_fx::ease(age / 0.19),
                            ),
                    );
                    if !truth(ctx(&self.c).global_alpha()) {
                        continue;
                    }
                    method(
                        &self.impact,
                        "hit",
                        &[
                            m.clone(),
                            js(age),
                            {
                                let lhs = get(&get(&m, "contact"), "x");
                                if lhs.is_undefined() || lhs.is_null() {
                                    if incoming {
                                        get(&hero, "x")
                                    } else {
                                        js(scalar(&m, "x") * ratio)
                                    }
                                } else {
                                    lhs
                                }
                            },
                            {
                                let lhs = get(&get(&m, "contact"), "y");
                                if lhs.is_undefined() || lhs.is_null() {
                                    if incoming {
                                        js(scalar(&hero, "y") - 0.53)
                                    } else {
                                        get(&m, "y")
                                    }
                                } else {
                                    lhs
                                }
                            },
                        ],
                    );
                }
            }
        }
        ctx(&self.c)
            .set_global_composite_operation("screen")
            .unwrap_throw();
        if (self.tide.borrow().clone()).is_truthy() {
            invoke(
                &self.reflect_tide,
                &[
                    get(&self.tide.borrow().clone(), "x"),
                    js(num(&get(&self.tide.borrow().clone(), "power")) * self.detail.get()),
                ],
            );
        }
        for entry in items(&self.lamps) {
            let lamp: J = entry;
            if lamp.clone() == self.tide.borrow().clone() {
                continue;
            }
            let source = lamp.clone();
            let x = scalar(&source, "x");
            let radius = scalar(&source, "radius");
            let element = get(&source, "element");
            let rgb: f64 = reflected_hue(lamp.clone());
            let k: f64 = road_power(lamp.clone());
            if k < 0.02 {
                continue;
            }
            let mut image: J = method(&self.glints, "get", &[js(rgb)]);
            if !image.is_truthy() {
                image = canvas();
                put(&image, "width", 256.0);
                put(&image, "height", 96.0);
                let brush: J = context(&image);
                ctx(&brush).translate(128.0, 48.0).unwrap_throw();
                ctx(&brush).scale(128.0, 48.0).unwrap_throw();
                let color: J = concat(js("#"), js(format!("{:06x}", rgb as u32)));
                let ramp = js(ctx(&brush)
                    .create_radial_gradient(0.0, 0.0, 0.0, 0.0, 0.0, 1.0)
                    .unwrap_throw());
                gradient(&ramp)
                    .add_color_stop(0.0_f32, &text(&concat(color.clone(), js("cc"))))
                    .unwrap_throw();
                gradient(&ramp)
                    .add_color_stop(0.29_f32, &text(&concat(color.clone(), js("69"))))
                    .unwrap_throw();
                gradient(&ramp)
                    .add_color_stop(0.73_f32, &text(&concat(color.clone(), js("19"))))
                    .unwrap_throw();
                gradient(&ramp)
                    .add_color_stop(1.0_f32, &text(&concat(color.clone(), js("00"))))
                    .unwrap_throw();
                ctx(&brush).set_fill_style(&ramp);
                ctx(&brush).fill_rect(-1.0, -1.0, 2.0, 2.0);
                ctx(&brush).set_fill_style(&concat(color.clone(), js("80")));
                for j in 0..18 {
                    let j = f64::from(j);
                    let r: f64 = (j * 0.594) % 1.0;
                    ctx(&brush).fill_rect(
                        (0.19 * sin(j * 47.0)) - (0.11 * r),
                        0.4 * cos(j * 3.7),
                        0.22 * r,
                        0.03,
                    );
                }
                method(&self.glints, "set", &[js(rgb), image.clone()]);
            }
            let w: f64 = radius
                * (if element.clone() == js(crate::fx::DASH as f64) {
                    0.91
                } else if element.is_truthy() {
                    0.68
                } else {
                    0.56
                });
            let h: f64 = f64::min(
                0.28,
                radius
                    * (if element.clone() == js(crate::fx::DASH as f64) {
                        0.087
                    } else {
                        0.19
                    }),
            );
            ctx(&self.c).set_global_alpha(
                (if element.is_truthy() {
                    self.detail.get()
                } else {
                    1.0
                }) * f64::min(
                    if element.clone() == js(crate::fx::EMBER as f64) {
                        0.34
                    } else if element.is_truthy() {
                        0.68
                    } else {
                        0.49
                    },
                    k * (if self.reduced {
                        0.28
                    } else if element.is_truthy() {
                        0.76
                    } else {
                        0.51
                    }),
                ),
            );
            ctx(&self.c)
                .draw_image_with_html_canvas_element_and_dw_and_dh(
                    image.unchecked_ref(),
                    x - w,
                    (-h) * 0.92,
                    w * 2.0,
                    h * 2.0,
                )
                .unwrap_throw();
            if element.is_truthy() {
                // Stretch the hot seam toward the viewer, clear of sole shadows.
                ctx(&self.c)
                    .draw_image_with_html_canvas_element_and_dw_and_dh(
                        image.unchecked_ref(),
                        x - (w * 1.14),
                        h * 0.09,
                        w * 2.28,
                        h * 0.47,
                    )
                    .unwrap_throw();
            }
        }
        ctx(&self.c).restore();
        if ((self.frame.borrow().clone()).is_truthy()
            && (self.warning.borrow().clone()).is_truthy())
            && (self.tide.borrow().clone()).is_truthy()
        {
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(
                ctx(&self.c).global_alpha()
                    * (num(&get(&self.tide.borrow().clone(), "power"))
                        * crate::combat_fx::clamp(
                            3.4 - num(&get(&self.tide.borrow().clone(), "x")),
                        )),
            );
            crate::combat_fx::warning_rim(
                ctx(&self.c),
                self.warning.borrow().clone(),
                num(&get(&self.frame.borrow().clone(), "fraction")),
            );
            ctx(&self.c).restore();
        }
        for entry in items(&self.contacts) {
            let shader: J = entry;
            self.plant(shader.clone());
        }
        if (self.frame.borrow().clone()).is_truthy() && (!self.reduced) {
            self.cleave(
                self.frame.borrow().clone(),
                num(&get(&self.frame.borrow().clone(), "scroll")),
            );
            self.release(
                self.frame.borrow().clone(),
                num(&get(&self.frame.borrow().clone(), "scroll")),
            );
            // Posing has now resolved both blades and the chest socket.
            if (get(&self.frame.borrow().clone(), "ink")).is_truthy() {
                let m = get(&get(&self.frame.borrow().clone(), "ink"), "mark");
                if (!crate::flag(&m, "target"))
                    && (get(&self.frame.borrow().clone(), "sockets")).is_truthy()
                {
                    put(&m, "contact", {
                        let record = object();
                        extend(
                            &record,
                            &get(&get(&self.frame.borrow().clone(), "sockets"), "palm"),
                        );
                        put(&record, "dx", js(0.0));
                        put(&record, "dy", js(0.0));
                        record
                    });
                }
                ink_backdrop(
                    ctx(&self.c),
                    get(&self.frame.borrow().clone(), "ink"),
                    num(&get(&self.frame.borrow().clone(), "ratio")),
                );
            }
        }
    }
    fn reset(&self, shader: J) {
        (method(&self.previous, "delete", std::slice::from_ref(&shader))).is_truthy();
        let rig: J = posed_rig(shader.clone());
        if rig.is_truthy() {
            for entry in items(&array(&[
                get(&rig, "foot"),
                get(&rig, "offFoot"),
                get(&rig, "hand"),
                get(&rig, "offHand"),
            ])) {
                let ankle: J = entry;
                (method(&self.steps, "delete", std::slice::from_ref(&ankle))).is_truthy();
            }
        }
        let actor = get(&get(&rig, "root"), "userData");
        if get(&actor, "keeper") != J::UNDEFINED {
            method(&self.keeper_stroke, "reset", &[]);
        } else if actor.is_truthy() && (!crate::flag(&actor, "enemy")) {
            method(&self.katana_stroke, "reset", &[]);
        }
    }
}

#[wasm_bindgen(js_name=stageLight)]
pub fn stage_light(c: &Context, reduced: bool) -> J {
    let mut instance = StageLight::default();
    instance.c = c.clone().into();
    instance.reduced = reduced;
    instance.glints = construct("Map", &[]);
    instance.lamps = array(&[]);
    instance.impact = crate::combat_fx::rear_impact(c);
    instance.push_points = construct("WeakMap", &[]);
    instance.terrace = crate::combat_fx::battlefield(
        c,
        instance.reduced,
        Closure::wrap(Box::new(dash_pass) as Box<dyn Fn(J, J) -> f64>).into_js_value(),
        {
            let lights = instance.lamps.clone();
            Closure::wrap(Box::new(move |kind: f64, x: f64, power: f64, radius: f64| {
                add_lamp(
                    &lights,
                    x,
                    0.0,
                    num(&lookup(&swatch(), js(kind))),
                    power,
                    radius,
                    js(kind),
                );
            }) as Box<dyn Fn(f64, f64, f64, f64)>)
            .into_js_value()
        },
    );
    instance.breaker = crate::combat_fx::tide_crest(c, instance.reduced);
    instance.cast_ink = crate::combat_fx::cast_prints(c, instance.reduced);
    instance.blink = crate::combat_fx::blink_print(c);
    instance.plates = crate::combat_fx::skill_plates(c, instance.reduced);
    instance.reflect_tide = crate::stage::tide_reflection(c);
    instance.tide = RefCell::new(J::UNDEFINED);
    instance.katana_stroke = crate::combat_fx::release_smear(c);
    instance.keeper_stroke = crate::combat_fx::release_smear(c);
    instance.atmosphere = crate::stage::combat_atmosphere(c);
    // A short value dip behind the clash leaves the models and HUD untouched.
    instance.shade_brush = canvas();
    put(&instance.shade_brush, "width", {
        put(&instance.shade_brush, "height", 96.0);
        scalar(&instance.shade_brush, "height")
    });
    instance.ground = context(&instance.shade_brush);
    instance.vignette = js(ctx(&instance.ground)
        .create_radial_gradient(48.0, 48.0, 0.0, 48.0, 48.0, 48.0)
        .unwrap_throw());
    gradient(&instance.vignette)
        .add_color_stop(0.0_f32, "#160f2b")
        .unwrap_throw();
    gradient(&instance.vignette)
        .add_color_stop(0.45_f32, "#160f2ba8")
        .unwrap_throw();
    gradient(&instance.vignette)
        .add_color_stop(1.0_f32, "#160f2b00")
        .unwrap_throw();
    ctx(&instance.ground).set_fill_style(&instance.vignette);
    ctx(&instance.ground).fill_rect(0.0, 0.0, 96.0, 96.0);
    instance.contacts = array(&[]);
    instance.hero_rig = RefCell::new(J::UNDEFINED);
    // The moon is already baked into the back layer at this point. Refract
    // nearby scenery through its dark center, feathering to zero before the
    // painted rim. Keep this small and entirely on canvas (no pixel reads).
    instance.lens = canvas();
    put(&instance.lens, "width", {
        put(&instance.lens, "height", 24.0);
        scalar(&instance.lens, "height")
    });
    instance.glass = context(&instance.lens);
    instance.mask = js(ctx(&instance.glass)
        .create_radial_gradient(12.0, 12.0, 0.0, 12.0, 12.0, 12.0)
        .unwrap_throw());
    gradient(&instance.mask)
        .add_color_stop(0.0_f32, "#fff9")
        .unwrap_throw();
    gradient(&instance.mask)
        .add_color_stop(0.67_f32, "#fff7")
        .unwrap_throw();
    gradient(&instance.mask)
        .add_color_stop(1.0_f32, "#fff0")
        .unwrap_throw();
    instance.frame = RefCell::new(J::UNDEFINED);
    instance.counter = RefCell::new(J::UNDEFINED);
    instance.seal = RefCell::new(J::UNDEFINED);
    instance.seal_hit = RefCell::new(J::UNDEFINED);
    instance.contact_lamps = construct("Map", &[]);
    instance.sweep_gain = Cell::new(1.0);
    instance.counter_strength = Cell::new(0.0);
    instance.detail = Cell::new(1.0);
    instance.warning = RefCell::new(J::UNDEFINED);
    instance.hero_x = RefCell::new(J::UNDEFINED);
    instance.area = Cell::new(0.0);
    instance.time = Cell::new(0.0);
    instance.eclipse = Cell::new(0.0);
    instance.accent = Cell::new(0.0);
    instance.previous = construct("WeakMap", &[]);
    instance.color = construct("Vector3", &[]);
    instance.screen_pixel = Cell::new(0.0);
    // Compress all contributors into two overlapping hemispheres. A light
    // crossing an actor transfers continuously between the two shader slots.
    instance.lobes = js(items(&array(&[js(-1.0), js(1.0)]))
        .enumerate()
        .map(|(_index, item)| {
            let side = num(&item);
            {
                let record = object();
                put(&record, "side", js(side));
                put(&record, "center", construct("Vector3", &[]));
                put(&record, "tint", construct("Vector3", &[]));
                record
            }
        })
        .collect::<js_sys::Array>());
    // WebGL resolves to LDR before compositing. Carry the heat outside the
    // emissive mesh with a tapered screen blend behind the skinned blade.
    instance.bloom = canvas();
    put(&instance.bloom, "width", {
        put(&instance.bloom, "height", 96.0);
        scalar(&instance.bloom, "height")
    });
    instance.fire_brush = context(&instance.bloom);
    instance.heat = js(ctx(&instance.fire_brush)
        .create_radial_gradient(48.0, 48.0, 0.0, 48.0, 48.0, 48.0)
        .unwrap_throw());
    gradient(&instance.heat)
        .add_color_stop(0.0_f32, "#ffbe4bfa")
        .unwrap_throw();
    gradient(&instance.heat)
        .add_color_stop(0.34_f32, "#ff601cb5")
        .unwrap_throw();
    gradient(&instance.heat)
        .add_color_stop(0.69_f32, "#ff201440")
        .unwrap_throw();
    gradient(&instance.heat)
        .add_color_stop(1.0_f32, "#ff1b0900")
        .unwrap_throw();
    ctx(&instance.fire_brush).set_fill_style(&instance.heat);
    ctx(&instance.fire_brush).fill_rect(0.0, 0.0, 96.0, 96.0);
    instance.hilt = construct("Vector3", &[]);
    instance.fire_root = construct("Vector3", &[]);
    // Soft pool beneath the body. A separate, denser brush puts the weight
    // back on the sole after the road has received its light reflections.
    instance.contact = canvas();
    put(&instance.contact, "width", 128.0);
    put(&instance.contact, "height", 32.0);
    instance.brush = context(&instance.contact);
    ctx(&instance.brush).scale(64.0, 16.0).unwrap_throw();
    instance.shade = js(ctx(&instance.brush)
        .create_radial_gradient(1.0, 1.0, 0.0, 1.0, 1.0, 1.0)
        .unwrap_throw());
    gradient(&instance.shade)
        .add_color_stop(0.0_f32, "#100a20eb")
        .unwrap_throw();
    gradient(&instance.shade)
        .add_color_stop(0.48_f32, "#1a1034a4")
        .unwrap_throw();
    gradient(&instance.shade)
        .add_color_stop(1.0_f32, "#1a103400")
        .unwrap_throw();
    ctx(&instance.brush).set_fill_style(&instance.shade);
    ctx(&instance.brush).fill_rect(0.0, 0.0, 2.0, 2.0);
    // Narrow instep, squared heel and rounded toe. The same print rolls
    // onto either end as the ankle lifts.
    instance.sole_core = js(Path2d::new_with_path_string(concat!(
        "M-.95 -.73Q-.6 -.98 -.24 -.64Q.13 -.48 .39 -.85Q1.04 -1.04 1 .06Q.94 1.16 .27 ",
        ".93L-.86 .74Q-1.08 .09 -.95 -.73Z",
    ))
    .unwrap_throw());
    instance.point = construct("Vector3", &[]);
    instance.heel = construct("Vector3", &[]);
    instance.steps = construct("WeakMap", &[]);
    let state = Rc::new(instance);
    let api = object();
    put(&api, "gather", {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: J, arg1: J| instance.gather(arg0, arg1)) as Box<dyn Fn(J, J)>,
        )
        .into_js_value()
    });
    put(&api, "apply", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: J, arg1: f64, arg2: f64| {
            instance.apply(arg0, arg1, arg2)
        }) as Box<dyn Fn(J, f64, f64)>)
        .into_js_value()
    });
    put(&api, "reflect", {
        let instance = state.clone();
        Closure::wrap(Box::new(move || instance.reflect()) as Box<dyn Fn()>).into_js_value()
    });
    put(&api, "reset", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: J| instance.reset(arg0)) as Box<dyn Fn(J)>)
            .into_js_value()
    });
    api
}

fn add_lamp(lamps: &J, x: f64, y: f64, rgb: f64, power: f64, radius: f64, element: J) -> J {
    if power <= 0.025 {
        return J::UNDEFINED;
    }
    let lamp: J = {
        let record = object();
        put(&record, "x", js(x));
        put(&record, "y", js(y));
        put(&record, "rgb", js(rgb));
        put(&record, "power", js(power));
        put(&record, "radius", js(radius));
        put(&record, "element", element.clone());
        record
    };
    num(&method(lamps, "push", std::slice::from_ref(&lamp)));
    lamp.clone()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn directional_key_and_contact_shadow_agree_across_panoramas() {
        for i in 0..9 {
            let d = daylight(i);
            let side = if matches!(i, 0 | 2 | 4) { -1.0 } else { 1.0 };
            assert_eq!(d.direction[0].signum(), side);
            assert_eq!(d.cast.signum(), -side);
            assert!((luma(d.key) - 0.9).abs() < 1e-12);
            assert!((luma(d.fill) - 0.76).abs() < 1e-12);
            let expected = match i {
                2 | 5 | 6 => 0.75,
                1 | 4 | 7 | 8 => 0.52,
                _ => 0.61,
            };
            assert!((luma(d.stones) - expected).abs() < 1e-12);
        }
    }

    #[test]
    fn paving_reflects_the_full_power_at_ground_contact() {
        for spell in [false, true] {
            assert_eq!(road_gain(0.9, 0.0, 1.0, spell), 0.9);
            assert!(road_gain(0.9, -0.6, 1.0, spell) < 0.9);
        }
        assert_eq!(road_gain(1.0, -1.26, 1.0, false), 0.0);
        assert!(road_gain(1.0, -1.26, 1.0, true) > 0.0);
    }
}
