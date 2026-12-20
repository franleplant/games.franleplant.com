use super::{
    rig::{vector, Rig},
    V,
};
use crate::{
    canvas::*,
    combat_fx::{clamp, mix},
    stage::{pitch, rise},
};
use glam::DVec2 as P;
pub const EXPOSURE: f64 = 2. / 60.;
pub fn projected(p: V) -> V {
    V::new(
        p.x,
        p.z * pitch() - p.y * rise(),
        p.y * pitch() + p.z * rise(),
    )
}
pub fn socket(p: V) -> J {
    record!(("x", p.x), ("y", p.y), ("depth", p.z))
}
#[derive(Default)]
pub struct Trail {
    path: Vec<Sample>,
    kind: &'static str,
    start: f64,
    crimson: bool,
    peak: f64,
    exposure: Option<(f64, u32)>,
}
struct Sample {
    base: V,
    tip: V,
    t: f64,
    frame: u32,
}
fn gate(kind: &str) -> [f64; 3] {
    match kind {
        "spin" => [0.024, 0.042, 19.],
        "dash" => [0.059, 0.13, 6.],
        "slam" => [-0.024, 0., 20.],
        "odachi" => [-0.016, 0.027, 18.],
        "sickle" => [-0.05, 0.02, 6.],
        "salute" => [0.548, 0.648, 3.],
        _ => [0.025, 0.042, 24.],
    }
}
impl Trail {
    pub fn clear(&mut self) {
        self.path.clear()
    }
    pub fn samples(&self, frame: u32) -> J {
        self.path
            .iter()
            .filter(|s| s.frame == frame)
            .map(|s| record!(("base", vector(s.base)), ("tip", vector(s.tip)), ("t", s.t)))
            .collect::<js_sys::Array>()
            .into()
    }
    pub fn tip(&self) -> J {
        self.path
            .last()
            .map_or(J::UNDEFINED, |s| socket(projected(s.tip)))
    }
    pub fn pull(&self, t: f64, size: f64) -> V {
        if self.path.len() < 2 {
            return V::ZERO;
        }
        let a = &self.path[self.path.len() - 2];
        let b = self.path.last().unwrap();
        let d = projected(a.tip) - projected(b.tip);
        (V::new(d.x, -d.y, 0.) * (0.002 / (b.t - a.t))).clamp_length_max(0.059 * size)
            * self.peak
            * (-42. * (t - b.t)).exp()
    }
    pub fn record(
        &mut self,
        r: &Rig,
        kind: &'static str,
        start: f64,
        crimson: bool,
        t: f64,
        time: f64,
        frame: u32,
    ) {
        let tip = r.point("tip");
        if self.path.last().is_none_or(|s| {
            kind != self.kind || t < s.t || t - s.t > 0.08 || (start - self.start).abs() > 0.018
        }) {
            self.clear();
            self.peak = 0.;
            self.exposure = None;
        } else if self.path.last().unwrap().t == t {
            self.path.pop();
        }
        self.kind = kind;
        self.start = start;
        self.crimson = crimson;
        while self.path.len() > 1 && (self.path[1].t <= t - EXPOSURE || self.path.len() >= 24) {
            self.path.remove(0);
        }
        if let Some(last) = self.path.last() {
            let dt = t - last.t;
            let speed = projected(tip - last.tip).truncate().length() / dt;
            let [open, close, min] = gate(kind);
            if (open..=close).contains(&(t - start)) && speed >= min {
                self.exposure.get_or_insert((time, frame));
            }
            let threshold = match kind {
                "salute" => 2.,
                "rising" => 3.,
                _ => 5.,
            };
            self.peak =
                clamp((speed - threshold) / (threshold * 1.7)).max(self.peak * (-27. * dt).exp());
        }
        self.path.push(Sample {
            base: r.point("weapon"),
            tip,
            t,
            frame,
        });
    }
    pub fn paint(&mut self, c: &Context, time: f64, frame: u32) {
        if self.path.len() < 2 {
            return;
        }
        let head = self.path.last().unwrap().t;
        let decay = 1. - (time - head) / EXPOSURE;
        if decay <= 0. || time < head {
            self.clear();
            return;
        }
        let Some((at, f)) = self.exposure else { return };
        if frame - f >= 2 || time < at || time - at >= EXPOSURE - 1e-6 || self.peak < 0.045 {
            return;
        }
        let [open, _, speed] = gate(self.kind);
        let cutoff = (time - EXPOSURE).max(self.start + open - 0.012);
        let mut arc: Vec<(P, P, f64, f64)> = vec![];
        let mut travel = 0.;
        let mut last = 0.;
        for pair in self.path.windows(2) {
            let (a, b) = (&pair[0], &pair[1]);
            let u = ((cutoff - a.t) / (b.t - a.t)).max(0.);
            if u >= 1. {
                continue;
            }
            for t in [u, 1.] {
                if t != 1. && !arc.is_empty() {
                    continue;
                }
                let x = projected(a.tip.lerp(b.tip, t)).truncate();
                let y = projected(a.base.lerp(b.base, t)).truncate() - x;
                let clock = mix(a.t, b.t, t);
                let mut pressure = 0.;
                let n = arc.len();
                if let Some(p) = arc.last_mut() {
                    let step = x.distance(p.0);
                    travel += step;
                    pressure = clamp(step / (clock - last).max(1e-6) / (3. * speed) - 0.065).sqrt();
                    p.3 = if n == 1 {
                        pressure
                    } else {
                        (pressure + p.3) * 0.5
                    };
                }
                last = clock;
                arc.push((x, y, travel, pressure));
            }
        }
        let heavy = matches!(self.kind, "spin" | "slam");
        let dash = self.kind == "dash";
        if travel < if heavy { 0.28 } else { 0.075 } {
            return;
        }
        let span = travel.min(if dash {
            0.45
        } else if heavy {
            0.79
        } else {
            0.64
        });
        let mut points = [(P::ZERO, P::ZERO, 0.); 65];
        let mut j = 1;
        for (i, p) in points.iter_mut().enumerate() {
            let d = travel - span * (1. - i as f64 / 64.);
            while j < arc.len() - 1 && arc[j].2 < d {
                j += 1;
            }
            let a = arc[j - 1];
            let b = arc[j];
            let t = if i == 64 {
                1.
            } else {
                clamp((d - a.2) / (b.2 - a.2).max(1e-6))
            };
            *p = (a.0.lerp(b.0, t), a.1.lerp(b.1, t), mix(a.3, b.3, t));
        }
        for i in 0usize..65 {
            if dash {
                let d = points[(i + 1).min(64)].0 - points[i.saturating_sub(1)].0;
                points[i].1 = d.perp() * (travel * 0.09).min(0.034) / d.length().max(0.001);
            } else {
                let max = if heavy {
                    0.126
                } else if self.kind == "salute" {
                    0.058
                } else {
                    0.105
                };
                let d = points[i].1;
                points[i].1 = d * ((travel * 0.21).min(0.078) / d.length().max(0.001)).min(max);
            }
        }
        c.save();
        c.set_global_alpha(
            c.global_alpha() * decay * decay * self.peak * if frame == f { 1. } else { 0.55 },
        );
        c.set_global_composite_operation("source-over")
            .unwrap_throw();
        let ink = if self.crimson { "#2a0619" } else { "#101328" };
        for (from, to, outer, inner, color) in [
            (0, 64, 0., 0.83, ink),
            (3, 36, 0.94, 1.08, ink),
            (40, 56, 0.89, 0.97, ink),
            (
                5,
                64,
                0.075,
                0.69,
                if self.crimson { "#ef303b" } else { "#80dafa" },
            ),
            (15, 64, 0.11, 0.37, "#fffef0"),
        ] {
            c.begin_path();
            for k in from..=2 * to - from {
                let i = if k <= to { k } else { 2 * to - k };
                let t = (i - from) as f64 / (to - from) as f64;
                let u = i as f64 / 64.;
                let (x, d, w) = points[i];
                let taper = w * 1.76 * u * (1. - u.powi(if self.kind == "slam" { 6 } else { 4 }));
                let half = (inner - outer)
                    * 0.5
                    * if from == 0 { 1. } else { clamp(6. * t) }
                    * if to == 64 { 1. } else { clamp(6. * (1. - t)) };
                let p = x + d
                    * taper
                    * ((outer + inner) * 0.5 - if dash { 0.5 } else { 0. }
                        + if k <= to { -half } else { half });
                if k == from {
                    c.move_to(p.x, p.y)
                } else {
                    c.line_to(p.x, p.y)
                }
            }
            c.close_path();
            c.set_fill_style_str(color);
            c.fill();
        }
        c.restore();
    }
}

pub struct Shadow {
    c: Context,
    brush: web_sys::HtmlCanvasElement,
}
impl Shadow {
    pub fn new(c: Context) -> Self {
        let brush = web_sys::window()
            .unwrap_throw()
            .document()
            .unwrap_throw()
            .create_element("canvas")
            .unwrap_throw()
            .unchecked_into::<web_sys::HtmlCanvasElement>();
        brush.set_width(128);
        brush.set_height(48);
        let g = brush
            .get_context("2d")
            .unwrap_throw()
            .unwrap_throw()
            .unchecked_into::<Context>();
        g.translate(64., 24.).unwrap_throw();
        g.scale(64., 24.).unwrap_throw();
        let ramp = g
            .create_radial_gradient(0., 0., 0., 0., 0., 1.)
            .unwrap_throw();
        for (t, col) in [(0., "#100e22f7"), (0.45, "#160e24bc"), (1., "#261b3900")] {
            ramp.add_color_stop(t, col).unwrap_throw();
        }
        g.set_fill_style_canvas_gradient(&ramp);
        g.fill_rect(-1., -1., 2., 2.);
        Self { c, brush }
    }
    fn draw(&self, a: P, b: P, r: f64, opacity: f64) {
        if opacity < 0.01 {
            return;
        }
        let c = &self.c;
        let d = b - a;
        let mid = (a + b) * 0.5;
        let w = d.length() * 0.5 + r * 1.32;
        c.save();
        c.set_global_alpha(c.global_alpha() * opacity);
        c.translate(mid.x, mid.y).unwrap_throw();
        c.rotate(d.y.atan2(d.x)).unwrap_throw();
        c.draw_image_with_html_canvas_element_and_dw_and_dh(&self.brush, -w, -r, w * 2., r * 2.)
            .unwrap_throw();
        c.restore();
    }
    pub fn footing(
        &self,
        r: &Rig,
        y: f64,
        air: bool,
        floor: f64,
        fade: f64,
        steps: Option<(&mut [Plant; 4], f64, f64, bool)>,
    ) {
        let size = r.root.scale.y;
        let x = r.root.pos.x;
        let wolf = r.key == 2;
        let lift = (floor - y).max(0.);
        let h = lift + (r.bone("hips").pos.y - 0.48).max(0.) * size;
        let f = (1. - fade) / (1. + h * 1.32 + h * h * 0.68);
        let cast = scalar(&r.shader, "direction") * 0.83 / (1. + 1.48 * h);
        let spread = 0.105 / (1. + 1.76 * h);
        let project = |p: V| {
            let z = ((p.y - r.root.pos.y) * rise() + lift).max(0.);
            (
                P::new(
                    p.x + cast * z,
                    floor + (p.z - r.root.pos.z) * pitch() + z * spread,
                ),
                z / size,
            )
        };
        let joint = |n: &str| project(r.point(n)).0;
        let pelvis = joint("hips");
        let head = joint("head");
        let pen = (size * 0.047).min(h * 0.044);
        if air || lift > 0.001 {
            let chest = joint("torso");
            let core = P::new(mix(x, chest.x, 0.37), mix(floor, chest.y, 0.46));
            self.draw(core, chest, size * 0.066 + pen, f * 0.72);
            if air {
                for (a, b, d) in [("arm", "elbow", "hand"), ("offArm", "offElbow", "offHand")] {
                    self.draw(joint(a), joint(b), size * 0.064 + pen, f * 0.63);
                    self.draw(joint(b), joint(d), size * 0.033 + pen, f * 0.46);
                }
            }
        }
        self.draw(pelvis, head, size * 0.12 + pen, f * 0.55);
        self.draw(P::new(x, floor), pelvis, size * 0.077 + pen, f * 0.27);
        if air {
            return;
        }
        let mut steps = steps;
        for (i, n) in ["foot", "offFoot", "hand", "offHand"].iter().enumerate() {
            if i >= 2 && !wolf {
                break;
            }
            self.draw(
                joint(n),
                if i >= 2 { head } else { pelvis },
                size * 0.058 + pen,
                f * 0.41,
            );
            let m = r.matrix(n);
            let contact = |x| {
                project(m.transform_point3(V::new(
                    x,
                    -crate::rig_motion::skeleton::sole_height_js(r.has("lumbar")),
                    0.,
                )))
            };
            let (heel, a) = contact(-0.037);
            let (arch, b) = contact(0.019);
            let (toe, d) = contact(if wolf { 0.123 } else { 0.091 });
            self.draw(heel, toe, size * 0.041 + pen, f * 0.46);
            self.draw(heel, arch, size * 0.024, f * 0.95 * clamp(1. - a / 0.048));
            self.draw(arch, toe, size * 0.02, f * 0.93 * clamp(1. - d / 0.048));
            self.draw(heel, toe, size * 0.011, f * 0.83 * clamp(1. - b / 0.048));
            if let Some((plants, clock, scroll, resize)) = &mut steps {
                plants[i].step(&self.c, r, i, arch, a.min(d), *clock, *scroll, *resize);
            }
        }
        if !wolf {
            let grip = joint("hand");
            let tip = joint("tip");
            if grip.distance(tip) > 0.12 * size {
                self.draw(grip, tip, size * 0.034, f * 0.28);
            }
        }
    }
}
#[derive(Default, Clone, Copy)]
pub struct Plant {
    last: Option<(f64, f64, f64)>,
    clearance: f64,
    burst: Option<(P, f64, f64, f64)>,
}
impl Plant {
    fn step(
        &mut self,
        c: &Context,
        r: &Rig,
        i: usize,
        p: P,
        h: f64,
        t: f64,
        scroll: f64,
        resize: bool,
    ) {
        let x = p.x + scroll;
        let size = r.root.scale.y;
        let heavy = r.key == 100;
        let Some((prev, old, px)) = self
            .last
            .replace((t, h, x))
            .filter(|(prev, _, _)| !resize && t >= *prev && t - *prev <= 0.1)
        else {
            self.clearance = h;
            self.burst = None;
            return;
        };
        let dt = t - prev;
        if dt > 0. {
            let speed = (old - h) / dt;
            if h <= 0.009 {
                if self.clearance > 0.02 && speed > 0.08 {
                    let dx = (x - px) / (size * dt);
                    let dir = if dx.abs() > 0.48 {
                        dx.signum()
                    } else {
                        r.root.scale.x.signum() * if i > 0 { 1. } else { -1. }
                    };
                    self.burst = Some((
                        P::new(x, p.y),
                        t,
                        dir,
                        if heavy { 1.15 } else { 0.84 }
                            * (0.45 + 0.55 * clamp(speed / 2.6 + self.clearance)),
                    ));
                }
                self.clearance = 0.;
            } else {
                self.clearance = self.clearance.max(h);
            }
        }
        let Some((pos, start, dir, strength)) = self.burst else {
            return;
        };
        let u = (t - start) / if heavy { 0.185 } else { 0.135 };
        if u >= 1. {
            self.burst = None;
            return;
        }
        let spread = 1. - (1. - u).powi(3);
        let s = size * strength;
        c.save();
        c.translate(pos.x - scroll, pos.y).unwrap_throw();
        c.scale(s * dir, s).unwrap_throw();
        c.set_global_alpha(c.global_alpha() * 0.84 * (1. - u * u));
        for k in 0..3 {
            let dx = (0.18 + k as f64 * 0.076) * spread;
            let dy = if k == 0 {
                0.
            } else {
                (if k == 1 { 0.098 } else { 0.057 }) * (1. - (1. - 1.45 * u).powi(2))
            };
            let w = if k == 0 { 0.102 } else { 0.041 } * (1. - u);
            let h = if k == 0 { 0.013 } else { 0.027 } * (1. - u);
            c.begin_path();
            c.move_to(dx - w, -dy);
            c.quadratic_curve_to(dx, -dy - h, dx + 0.6 * w, -dy - 1.6 * h);
            c.line_to(dx + w, -dy);
            c.line_to(dx + 0.14 * w, -dy + 0.35 * h);
            c.close_path();
            c.set_fill_style_str(if k == 1 { "#efb477" } else { "#ffe4ad" });
            c.fill();
        }
        c.restore();
    }
}
#[wasm_bindgen(js_name=roadShadow)]
pub fn road_shadow(c: Context) -> J {
    let shadow = Shadow::new(c);
    let p = |v: J| P::new(scalar(&v, "x"), scalar(&v, "y"));
    Closure::wrap(
        Box::new(move |a: J, b: J, r: f64, o: f64| shadow.draw(p(a), p(b), r, o))
            as Box<dyn Fn(J, J, f64, f64)>,
    )
    .into_js_value()
}
