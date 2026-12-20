//! The rig, ink silhouette, wake and fang contacts share the same flight.
use crate::{
    canvas::*,
    combat_fx::{clamp, ease, mix},
    fx,
};
const GOLD: &str = "#ffb829";
const HOT: &str = "#fffccd";
const WHITE: &str = "#fff7db";
const PITCH: f64 = 14.0 * PI / 180.0;
const FPS: f64 = crate::FPS as f64;
#[derive(Clone, Copy)]
struct Point {
    x: f64,
    y: f64,
}

struct Motion {
    raw: J,
    x: f64,
    y: f64,
    size: f64,
    age: f64,
    slot: f64,
    nine: bool,
    reduced: bool,
    u: f64,
    rise: f64,
    charge: f64,
    release: f64,
    fan: f64,
    fire: f64,
}

impl Motion {
    fn body(&self) -> [f64; 6] {
        let f = self;
        let t = if f.reduced { 11.0 } else { f.age };
        let thrust = if f.reduced { 0.0 } else { 0.25 * cos(PI * f.u) };
        let spring = sin(PI * f.charge);
        let arc = if f.reduced { 0.0 } else { sin(2.0 * PI * f.u) };
        let hip = thrust - 0.12 * spring + 0.041 * arc;
        let yaw = -0.21 + 0.14 * f.release - 0.19 * f.rise;
        [t, thrust, spring, arc, hip, yaw]
    }
    // Recover the registered nose at impact even after the rig passes the victim.
    fn muzzle(&self) -> Point {
        let f = self;
        let [t, thrust, spring, arc, hip, yaw] = self.body();
        let chest = hip + 0.047 * arc - 0.089 * spring;
        let brow = chest - 0.84 * thrust - 0.21 * f.rise + 0.062 * sin(t * 0.55);
        let reach = 0.638 / cos(yaw);
        let head_x =
            (reach + 0.105 * sin(chest) - 0.278 * cos(brow) + 0.007 * sin(brow)) / cos(chest);
        let h = head_x * sin(chest) + 0.105 * cos(chest) + 0.278 * sin(brow) + 0.007 * cos(brow);
        Point {
            x: f.x + 0.638 * f.size,
            y: f.y - f.size * (h * cos(PITCH) + reach * sin(yaw) * sin(PITCH)),
        }
    }
}
pub(crate) struct Spirit {
    flight: J,
    plumes: Vec<[f64; 6]>,
    brush: f64,
    palette: Vec<String>,
}

impl Spirit {
    pub fn new(kit: &J) -> Self {
        let plumes = items(&get(kit, "plumes"))
            .map(|p| std::array::from_fn(|i| num(&at(&p, i as f64))))
            .collect();
        let palette = items(&get(kit, "magic"))
            .map(|v| format!("#{:06x}", num(&v) as u32))
            .collect();
        Self {
            flight: get(kit, "flight"),
            plumes,
            brush: scalar(kit, "brush"),
            palette,
        }
    }

    fn pounce(&self, age: f64, ratio: f64, slot: f64, nine: bool, reduced: bool) -> Motion {
        let raw = invoke(
            &self.flight,
            &[js(age), js(ratio), js(slot), js(nine), js(reduced)],
        );
        let gather = pow(sin(PI * clamp(age / 4.0)), 2.0);
        let land = pow(sin(PI * clamp((age - 15.6) / 3.8)), 2.0);
        let spring = pow(sin(PI * clamp((age - 18.2) / 4.6)), 2.0);
        let weight = (if nine { 1.0 } else { 0.78 }) * (if reduced { 0.24 } else { 1.0 });
        let y = scalar(&raw, "y") + weight * (0.089 * gather + 0.104 * land - 0.042 * spring);
        put(&raw, "y", y);
        let [x, size, u, rise, charge, release, fan, fire] =
            ["x", "size", "u", "rise", "charge", "release", "fan", "fire"].map(|k| scalar(&raw, k));
        Motion {
            raw,
            x,
            y,
            size,
            age,
            slot,
            nine,
            reduced,
            u,
            rise,
            charge,
            release,
            fan,
            fire,
        }
    }

    fn frame(&self, frame: &J, reduced: bool) -> Option<Motion> {
        if !frame.is_truthy() {
            return None;
        }
        let s = get(frame, "s");
        let ratio = scalar(frame, "ratio");
        let t = scalar(frame, "t");
        if crate::flag(&s, "foxTails") {
            return Some(self.pounce(
                scalar(&s, "foxAge") + (t * FPS - scalar(&s, "tick")),
                ratio,
                scalar(&s, "foxForm"),
                scalar(&s, "foxTails") == 9.0,
                reduced,
            ));
        }
        // Finish the brush sweep after the last simulation contact.
        let launch = items(&get(frame, "marks"))
            .rev()
            .find(|m| scalar(m, "kind") == fx::FOX as f64)?;
        let age = (t - scalar(&launch, "start")) * FPS;
        (18.0..=26.0).contains(&age).then(|| {
            self.pounce(
                age,
                ratio,
                scalar(&launch, "damage"),
                scalar(&launch, "x") == 9.0,
                reduced,
            )
        })
    }

    fn plume_tip(&self, f: &Motion, i: f64) -> Point {
        let [t, thrust, _, _, hip, yaw] = f.body();
        let [_, _, _, _, dx, dy] = self.plumes[i as usize];
        let fan = if i == self.brush { 1.0 } else { f.fan };
        let phase = t * 0.44 - 5.7 + i * 0.69;
        let x = dx * fan
            - (if i == self.brush {
                0.08
            } else {
                (1.0 - fan) * fan
            })
            + 0.095 * cos(phase - 0.48);
        let y = dy * fan
            + (if i == self.brush {
                (-0.26 + 0.15 * sin(5.5)) * (1.0 - f.fan)
            } else {
                0.0
            })
            + 0.106 * sin(phase)
            + (1.0 - f.rise) * 0.065;
        let z = 0.018 * (i - 4.0) * fan + sin(phase * 1.13) * 0.058;
        let bend = hip - 0.84 * thrust;
        let px = -0.339 * cos(hip) - 0.043 * sin(hip) + x * cos(bend) - y * sin(bend);
        let py = -0.339 * sin(hip) + 0.043 * cos(hip) + x * sin(bend) + y * cos(bend);
        Point {
            x: f.x + f.size * (px * cos(yaw) + z * sin(yaw)),
            y: f.y + f.size * ((z * cos(yaw) - px * sin(yaw)) * sin(PITCH) - py * cos(PITCH)),
        }
    }
    pub fn back(&self, c: &Context, v: &J, frame: &J, reduced: bool) {
        let Some(f) = self.frame(frame, reduced) else {
            return;
        };
        let Motion {
            x,
            y,
            size,
            slot,
            nine,
            age,
            fire,
            rise,
            ..
        } = f;
        let tone = &self.palette[slot as usize];
        c.save();
        c.set_global_alpha(0.63 * (1.0 - fire));
        let compression = clamp((y + 0.53) / 0.12);
        call!(
            v,
            "ellipse",
            x,
            0.038,
            0.59 - 0.11 * rise + 0.12 * compression,
            0.074 + 0.022 * compression,
            "#291438a0"
        );
        c.set_global_composite_operation("lighter").unwrap_throw();
        call!(v, "glow", x + 0.14, y, 0.69 * size, tone);
        c.translate(x, 0.0).unwrap_throw();
        c.scale(1.0, 0.163).unwrap_throw();
        call!(v, "glow", 0.15, 0.18, 1.04 * size, tone);
        c.restore();
        if reduced {
            return;
        }
        c.save();
        c.set_global_composite_operation("lighter").unwrap_throw();
        // Retrace the actual flight even after a pause or a dropped frame.
        let history: [Motion; 7] = std::array::from_fn(|j| {
            self.pounce(
                (age - j as f64 * 0.61).max(0.0),
                scalar(frame, "ratio"),
                slot,
                nine,
                false,
            )
        });
        let launch = clamp((age - 2.6) / 3.0);
        for i in steps_from(0., self.plumes.len() as f64, 1., false) {
            if !nine && i != self.brush {
                continue;
            }
            let fan = if i == self.brush { 1.0 } else { f.fan };
            if !truth(fan) {
                continue;
            }
            let points = history.each_ref().map(|p| self.plume_tip(p, i));
            let tip = points[0];
            let end = points[6];
            c.set_global_alpha((1.0 - fire) * fan * 0.46);
            call!(
                v,
                "glow",
                tip.x,
                tip.y,
                size * (if i == self.brush { 0.24 } else { 0.124 }),
                tone
            );
            let wisp = c.create_linear_gradient(tip.x, tip.y, end.x, end.y);
            stop(&wisp, 0.0, HOT);
            stop(&wisp, 0.19, tone);
            stop(&wisp, 1.0, &format!("{tone}00"));
            c.begin_path();
            c.move_to(tip.x, tip.y);
            for side in [1.0, -1.0] {
                for k in steps_from(1.0, 7.0, 1.0, false) {
                    let j = if side == 1.0 { k } else { 7.0 - 1.0 - k };
                    let u = j / (7.0 - 1.0);
                    let a = points[j as usize];
                    let width =
                        sin(PI * u) * size * launch * (if i == self.brush { 0.039 } else { 0.019 });
                    c.line_to(a.x, a.y + side * width);
                }
            }
            c.set_fill_style_canvas_gradient(&wisp);
            c.fill();
            let count = if nine { 2.0 } else { 7.0 };
            for k in steps_from(0.0, count, 1.0, false) {
                let u = (age * 0.115 + i * 0.619 + k / count) % 1.0;
                let j = f64::floor(u * 6.0);
                let a = points[j as usize];
                let b = points[j as usize + 1];
                let px = mix(a.x, b.x, u * 6.0 - j);
                let py = mix(a.y, b.y, u * 6.0 - j) - u * u * (0.13 + 0.19 * sin(i + k * 3.0));
                let radius = size * sin(PI * u) * 0.032;
                c.set_global_alpha((1.0 - fire) * fan * launch * sin(PI * u));
                call!(
                    v,
                    "ellipse",
                    px,
                    py,
                    radius,
                    radius * 0.22,
                    if truth(k % 2.0) { HOT } else { GOLD },
                    atan2(b.y - a.y, b.x - a.x)
                );
            }
        }
        c.restore();
    }
    pub fn front(&self, c: &Context, v: &J, frame: &J, reduced: bool, skeletal: bool) {
        let motion = self.frame(frame, reduced);
        if let Some(f) = &motion {
            if !skeletal {
                self.ghost(c, f)
            }
            if !reduced {
                // Concentrate the leading light at the registered muzzle.
                c.save();
                c.set_global_composite_operation("lighter").unwrap_throw();
                c.set_global_alpha((1.0 - f.fire) * f.release * 0.39);
                let nose = f.muzzle();
                call!(
                    v,
                    "glow",
                    nose.x,
                    nose.y,
                    0.23 * f.size,
                    &self.palette[f.slot as usize]
                );
                c.restore();
            }
        }
        let marks = get(frame, "marks");
        for mark in items(&marks) {
            // The weapon ribbon ends at the blade. Carry its edge across the
            // wound even when Blood Moon reaches an enemy beyond sword range.
            if scalar(&mark, "cause") == fx::FURY as f64 && crate::flag(&mark, "damage") {
                let finish = scalar(&mark, "kind") == fx::FINISH as f64;
                let u = (scalar(frame, "t") - scalar(&mark, "start"))
                    / (if finish { 0.19 } else { 0.137 });
                if u < 0.0 || u >= 1.0 {
                    continue;
                }
                let reach = (if finish { 0.61 } else { 0.42 }) * (0.73 + 0.27 * ease(u * 3.0));
                let fade = 1.0 - u;
                c.save();
                c.translate(
                    scalar(&mark, "x") * scalar(frame, "ratio"),
                    scalar(&mark, "y"),
                )
                .unwrap_throw();
                c.rotate(if finish { 0.84 } else { -0.53 }).unwrap_throw();
                c.set_global_alpha(c.global_alpha() * fade * (if reduced { 0.49 } else { 1.0 }));
                let start = reach * (u * u - 1.0);
                call!(v, "filament", start, 0.09, reach, 0.09, -0.18, 0.118, "#960d32");
                call!(v, "filament", start, 0.075, reach, 0.075, -0.18, 0.081, "#ff1831");
                call!(v, "filament", start, 0.054, reach, 0.054, -0.18, 0.025, "#ffdb79");
                if !reduced {
                    call!(
                        v,
                        "filament",
                        start * 0.68,
                        0.12,
                        reach * 1.16,
                        0.16,
                        -0.11,
                        0.021,
                        "#ed1934"
                    );
                    call!(v, "star", reach * ease(u), 0.06, 0.092 * fade, HOT, 0.13);
                }
                c.restore();
                continue;
            }
            // Fangs leave a short, angular pair of cuts at each actual contact.
            if scalar(&mark, "kind") != fx::FANG as f64 {
                continue;
            }
            let duration = if reduced { 0.135 } else { 0.25 };
            let a = (scalar(frame, "t") - scalar(&mark, "start")) / duration;
            if a < 0.0 || a >= 1.0 {
                continue;
            }
            let slot = get(&mark, "cause").as_f64().unwrap_or(fx::DASH as f64) - fx::DASH as f64;
            let hue = self
                .palette
                .get(slot as i32 as usize)
                .map(String::as_str)
                .unwrap_or(GOLD);
            let start = scalar(&mark, "start");
            let launch = items(&marks)
                .rev()
                .find(|m| scalar(m, "kind") == fx::FOX as f64 && scalar(m, "start") <= start);
            let nine = launch.as_ref().map_or_else(
                || motion.as_ref().is_some_and(|f| f.nine),
                |m| scalar(m, "x") == 9.0,
            );
            let age = (start - launch.as_ref().map_or(start, |m| scalar(m, "start"))) * FPS;
            let hit = self.pounce(age, scalar(frame, "ratio"), 0.0, nine, reduced);
            let x = scalar(&mark, "x") * scalar(frame, "ratio");
            c.save();
            c.translate(x, scalar(&mark, "y")).unwrap_throw();
            c.set_global_composite_operation("lighter").unwrap_throw();
            c.set_global_alpha(pow(1.0 - a, 2.0) * (if reduced { 0.4 } else { 1.0 }));
            call!(v, "glow", 0.0, 0.0, if nine { 0.39 } else { 0.24 }, hue);
            if !reduced {
                if launch.is_some() {
                    // Connect the actual bite tick to the victim, including high fliers.
                    let nose = hit.muzzle();
                    let dx = nose.x - x;
                    let dy = nose.y - scalar(&mark, "y");
                    c.begin_path();
                    c.move_to(dx * (1.0 - a), dy * (1.0 - a));
                    c.line_to(-0.031, 0.034);
                    c.line_to(0.048, -0.039);
                    c.set_fill_style_str(hue);
                    c.fill();
                }
                c.rotate(0.58 - 0.31 * cos(hit.u * PI)).unwrap_throw();
                let extent = (if nine { 0.64 } else { 0.39 }) * (0.26 + 0.74 * ease(a * 2.0));
                for side in if nine {
                    vec![-1.0, 0.0, 1.0]
                } else {
                    vec![0.0]
                } {
                    let offset = side * 0.088;
                    let len = extent * (if side == 0.0 { 1.0 } else { 0.76 });
                    c.begin_path();
                    c.move_to(offset - 0.106, -len);
                    c.quadratic_curve_to(offset + 0.16, 0.0, offset - 0.03, len * 0.67);
                    c.quadratic_curve_to(offset + 0.044, 0.029, offset - 0.106, -len);
                    c.set_fill_style_str(if side == 0.0 { HOT } else { hue });
                    c.fill();
                    c.set_stroke_style_str(WHITE);
                    c.set_line_width(0.005);
                    c.stroke();
                }
                call!(v, "star", 0.0, 0.0, 0.128 * (1.0 - a), HOT, 0.24);
            }
            c.restore();
        }
    }

    fn ghost(&self, c: &Context, f: &Motion) {
        c.save();
        c.translate(f.x, f.y).unwrap_throw();
        c.scale(f.size, -f.size).unwrap_throw();
        c.set_global_alpha(1.0 - f.fire);
        c.set_line_join("round");
        let tone = &self.palette[f.slot as usize];
        let ink = "#271435";
        c.save();
        c.translate(-0.34, 0.02).unwrap_throw();
        for (i, &[a, b, d, e, x, y]) in self.plumes.iter().enumerate() {
            let i = i as f64;
            let q = if i == self.brush { 1.0 } else { f.fan };
            if q < 0.06 {
                continue;
            }
            let tip = self.plume_tip(f, i);
            let angle = atan2(y, x);
            let nx = -sin(angle) * q * (if i == self.brush { 0.177 } else { 0.115 });
            let ny = cos(angle) * q * (if i == self.brush { 0.177 } else { 0.115 });
            c.begin_path();
            c.move_to(0.0, 0.0);
            let px = (tip.x - f.x) / f.size + 0.34;
            let py = (f.y - tip.y) / f.size - 0.02;
            c.bezier_curve_to(
                a * q + nx,
                b * q + ny,
                d * q + 2.0 * nx,
                e * q + 2.0 * ny,
                px,
                py,
            );
            c.bezier_curve_to(
                d * q - 2.0 * nx,
                e * q - 2.0 * ny,
                a * q - nx,
                b * q - ny,
                0.0,
                0.0,
            );
            let plume = c.create_linear_gradient(0.0, 0.0, px, py);
            for (u, color) in [
                (0., "#6760af"),
                (0.49, "#edefff"),
                (0.53, GOLD),
                (0.56, HOT),
                (0.62, "#b9112b"),
                (0.69, "#ef3344"),
                (0.72, HOT),
                (0.94, tone.as_str()),
                (1., HOT),
            ] {
                stop(&plume, u, color)
            }
            c.set_fill_style_canvas_gradient(&plume);
            c.set_line_width(0.016);
            c.set_stroke_style_str(ink);
            c.stroke();
            c.fill();
        }
        c.restore();
        let piece = |d: &str, fill: &J, stroke: f64| {
            let p = Path2d::new_with_path_string(d).unwrap_throw();
            if stroke != 0.0 {
                c.set_stroke_style_str(ink);
                c.set_line_width(stroke * 2.0);
                c.stroke_with_path(&p);
            }
            #[allow(deprecated)]
            c.set_fill_style(fill);
            c.fill_with_path_2d(&p);
        };
        let coat = c.create_linear_gradient(0.0, -0.17, 0.0, 0.21);
        stop(&coat, 0.0, "#7569a4");
        stop(&coat, 0.61, "#fbf2ec");
        stop(&coat, 1.0, "#fbffff");
        c.rotate(0.17 * cos(PI * f.u)).unwrap_throw();
        piece("M-.31 0 Q-.54 -.16 -.8 -.21 L-.88 -.22 L-.87 -.27 L-.65 -.31 L-.26 -.16 L0 .03 M.13 .06 L.3 -.13 L.58 -.17 L.66 -.22 L.72 -.19 L.69 -.12 L.47 -.06 L.32 .077",&js("#9187be"),0.011);
        piece("M-.37 -.066 Q-.4 .14 -.25 .17 Q-.06 .11 .137 .2 L.36 .2 L.35 -.038 L.144 -.18 L.163 -.11 L.025 -.183 L.042 -.12 Q-.22 -.07 -.33 -.14Z",&coat,0.011);
        for near in [false, true] {
            c.save();
            c.translate(if near { 0.19 } else { -0.237 }, -0.028)
                .unwrap_throw();
            c.scale(if near { 1.0 } else { -1.0 }, 1.0).unwrap_throw();
            c.rotate(-0.37 * (1.0 - f.rise)).unwrap_throw();
            piece(
                "M-.033 .068 Q-.14 -.105 .095 -.195 L.259 -.288 L.331 -.196 L.144 -.113 L.083 .031",
                &coat,
                0.011,
            );
            piece(
                "M.241 -.19 L.173 -.242 L.232 -.284 L.291 -.208Z",
                &js("#d41c38"),
                0.011,
            );
            piece(
                "M.247 -.296 L.351 -.368 L.422 -.326 L.446 -.286 L.39 -.27 L.309 -.207Z",
                &js(ink),
                0.011,
            );
            piece(
                "M.372 -.346 L.44 -.309 L.459 -.345 L.415 -.366Z",
                &js(HOT),
                0.0,
            );
            c.restore();
        }
        piece(
            "M-.625 .04 L-.33 .075 L-.12 .019 L.26 .09 L.2 -.044 L-.12 -.055 L-.38 .028Z",
            &js("#ed1633"),
            0.0,
        );
        piece(
            "M-.013 .256 Q.23 .173 .229 .007 L.33 .093 L.278 .234Z",
            &coat,
            0.011,
        );
        piece(
            "M.26 .209 Q.18 .071 .19 -.081 L.272 -.097 L.321 .144Z",
            &js("#db1836"),
            0.011,
        );
        piece(
            "M.25 .136 L.224 -.046 L.243 -.06 L.285 .116Z",
            &js(GOLD),
            0.0,
        );
        piece("M.34 .15 L.4 .407 L.472 .231Z", &coat, 0.011);
        piece("M.34 .121 L.148 .408 L.379 .285 Q.51 .283 .529 .163 L.685 .086 L.567 .03 L.432 .066 L.536 -.074 L.295 .007 L.207 -.015 L.3 .053 L.197 .114Z",&coat,0.011);
        piece(
            "M.32 .211 L.206 .336 L.346 .271ZM.216 .064 L.354 .037 L.46 .077 L.339 .071Z",
            &js("#ed1633"),
            0.0,
        );
        piece(
            "M.35 .218 L.445 .18 L.517 .096 L.398 .127Z",
            &js("#ce082b"),
            0.0,
        );
        piece("M.363 .19 L.423 .12 L.5 .1Z", &js(GOLD), 0.009);
        piece(
            "M.603 .119 L.685 .086 L.662 .058 L.619 .057Z",
            &js(ink),
            0.0,
        );
        c.restore();
    }
}

#[wasm_bindgen(js_name=spiritRig)]
pub fn spirit_rig(scene: J, pitch: f64, rise: f64, reduced: bool, model: J, kit: J) -> J {
    let spirit = Spirit::new(&kit);
    let pose = move |frame: J| {
        let Some(f) = spirit.frame(&frame, reduced) else {
            return;
        };
        let root = get(&model, "root");
        if !crate::flag(&root, "parent") {
            call!(&scene, "add", &root);
        }
        put(&root, "visible", true);
        let lane = clamp((f.age - 4.0) / 3.0);
        let z = mix(0.15, 0.83, lane * lane * (3.0 - 2.0 * lane));
        call!(
            &get(&root, "position"),
            "set",
            f.x,
            (-f.y + pitch * z) / rise,
            z
        );
        call!(&model, "pose", f.raw);
    };
    Closure::wrap(Box::new(pose) as Box<dyn Fn(J)>).into_js_value()
}

#[wasm_bindgen]
pub fn spectral(c: Context, v: J, reduced: bool, kit: J) -> J {
    let spirit = Rc::new(Spirit::new(&kit));
    let back = {
        let spirit = spirit.clone();
        let c = c.clone();
        let v = v.clone();
        Closure::wrap(
            Box::new(move |frame: J| spirit.back(&c, &v, &frame, reduced)) as Box<dyn Fn(J)>,
        )
        .into_js_value()
    };
    let front = Closure::wrap(Box::new(move |frame: J, skeletal: J| {
        spirit.front(&c, &v, &frame, reduced, skeletal.as_bool().unwrap_or(true))
    }) as Box<dyn Fn(J, J)>)
    .into_js_value();
    record!(("back", back), ("front", front))
}
