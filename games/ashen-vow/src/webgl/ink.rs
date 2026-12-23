use super::{
    rig::{vector, Rig},
    V,
};
use crate::{
    canvas::*,
    combat_fx::{clamp, mix},
    stage::{pitch, rise},
    strike_fx::{swath, BLOOD, EMBER, GOLD, STEEL, STROKE_LIFE},
};
use glam::DVec2 as P;
pub const EXPOSURE: f64 = 2. / 60.;
// Keep sampling the edge through the follow-through and its hitstop.
pub const FOLLOW: f64 = 0.1;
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
    held: f64,
    done: f64,
}
/// Seconds a stroke needs to dry once the cut is over.
const DRY: f64 = 0.05;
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
        _ => [0.025, 0.042, 24.],
    }
}
/// The ground a blade swept, from (tip, grip) samples: its outer edge is the
/// path of the point and its inner edge lies on the steel, `depth` of the way
/// to the grip at the live end and closing to nothing at the tail. The last
/// pair is therefore the blade as it is drawn now.
pub(crate) fn sweep(path: &[(P, P)], depth: f64) -> Vec<(P, P)> {
    const N: usize = 48;
    let mut at = vec![0.];
    for w in path.windows(2) {
        at.push(at.last().unwrap() + w[0].0.distance(w[1].0));
    }
    let travel = *at.last().unwrap();
    if path.len() < 2 || travel < 1e-6 {
        return vec![];
    }
    // Even steps by distance: the clip's substeps bunch up near its keys.
    let mut k = 1;
    let mut fan: Vec<_> = (0..=N)
        .map(|i| {
            let s = travel * i as f64 / N as f64;
            while k + 1 < path.len() && at[k] < s {
                k += 1;
            }
            let u = clamp((s - at[k - 1]) / (at[k] - at[k - 1]).max(1e-9));
            (path[k - 1].0.lerp(path[k].0, u), path[k - 1].1.lerp(path[k].1, u))
        })
        .collect();
    // Iron out the wrist, but never move either end.
    for _ in 0..14 {
        let old = fan.clone();
        for i in 1..N {
            fan[i].0 = old[i].0 * 0.5 + (old[i - 1].0 + old[i + 1].0) * 0.25;
            fan[i].1 = old[i].1 * 0.5 + (old[i - 1].1 + old[i + 1].1) * 0.25;
        }
    }
    let depth = depth * (travel / 0.9).min(1.);
    fan.iter()
        .enumerate()
        .map(|(i, &(tip, grip))| {
            let u = i as f64 / N as f64;
            let most = 0.42 / tip.distance(grip).max(1e-6);
            (tip, tip.lerp(grip, depth.min(most) * u.powf(1.35)))
        })
        .collect()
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
        _time: f64,
        frame: u32,
    ) {
        let tip = r.point("tip");
        if self.path.last().is_none_or(|s| {
            kind != self.kind || t < s.t || t - s.t > 0.08 || (start - self.start).abs() > 0.018
        }) {
            self.clear();
            self.peak = 0.;
            self.held = 0.;
        } else if self.path.last().unwrap().t == t {
            self.path.pop();
        }
        self.kind = kind;
        self.start = start;
        self.crimson = crimson;
        self.done = t;
        while self.path.len() > 1 && (self.path[1].t <= t - STROKE_LIFE - self.held || self.path.len() >= 96) {
            self.path.remove(0);
        }
        if let Some(last) = self.path.last() {
            let dt = t - last.t;
            let speed = projected(tip - last.tip).truncate().length() / dt;
            if speed < 0.6 && t > start {
                self.held = (self.held + dt).min(0.06);
            }
            let threshold = match kind {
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
    /// Keep the live end on the blade as it is finally drawn, after the arms
    /// have met their mark and for as long as the stroke is wet.
    pub fn hold(&mut self, r: &Rig, t: f64) {
        let Some(last) = self.path.last() else { return };
        if t < last.t || t - self.done >= DRY {
            return self.clear();
        }
        let live = Sample { base: r.point("weapon"), tip: r.point("tip"), t, frame: last.frame };
        if last.t == t {
            self.path.pop();
        }
        self.path.push(live);
    }
    // One continuous stroke through every sampled blade position. The age
    // clock stops with the blade, so a landed hit holds the full stroke.
    pub fn paint(&self, c: &Context, time: f64) {
        // The brush strokes of the dash itself already show the way he went.
        if self.path.len() < 2 || self.kind == "dash" || self.peak < 0.045 && self.held == 0. {
            return;
        }
        let long = matches!(self.kind, "slam" | "odachi" | "sickle");
        let [open, _, _] = gate(self.kind);
        let cutoff = (time - STROKE_LIFE - self.held).max(self.start + open - 0.06);
        let mut arc: Vec<(P, P)> = vec![];
        for pair in self.path.windows(2) {
            let (a, b) = (&pair[0], &pair[1]);
            if b.t <= cutoff {
                continue;
            }
            let flat = |s: &Sample| (projected(s.tip).truncate(), projected(s.base).truncate());
            let ((ta, ga), (tb, gb)) = (flat(a), flat(b));
            if arc.is_empty() {
                let u = clamp((cutoff - a.t) / (b.t - a.t));
                arc.push((ta.lerp(tb, u), ga.lerp(gb, u)));
            }
            if tb.distance(arc.last().unwrap().0) > 0.004 {
                arc.push((tb, gb));
            } else if arc.len() > 1 {
                *arc.last_mut().unwrap() = (tb, gb);
            }
        }
        // Keep only the last pass. A blade that turns back on itself would
        // fold the stroke into a ribbon.
        let turn = (2..arc.len()).rev().find(|&i| {
            let (a, b) = (arc[i - 1].0 - arc[i - 2].0, arc[i].0 - arc[i - 1].0);
            a.dot(b) < 0.25 * a.length() * b.length()
        });
        arc.drain(..turn.map_or(0, |i| i - 1));
        // The brush never passes under the paving, and an enemy's long weapon
        // does not paint its whole windup.
        let mut run = 0.;
        let from = (1..arc.len()).rev().find(|&i| {
            run += arc[i].0.distance(arc[i - 1].0);
            arc[i - 1].0.y > 0.1 || long && run > 1.25
        });
        arc.drain(..from.unwrap_or(0));
        let travel: f64 = arc.windows(2).map(|w| w[0].0.distance(w[1].0)).sum();
        if arc.len() < 3 || travel < 0.3 {
            return;
        }
        let dye = match self.kind {
            _ if long => EMBER,
            _ if self.crimson => BLOOD,
            "spin" => GOLD,
            _ => STEEL,
        };
        let fan: Vec<_> = sweep(&arc, if long { 0.4 } else { 0.66 })
            .iter()
            .map(|(a, b)| ((a.x, a.y), (b.x, b.y)))
            .collect();
        let fade = (1. - (time - self.done) / DRY) * clamp((travel - 0.3) / 0.25);
        swath(c, &fan, fade, dye);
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
        for (t, col) in [(0., "#2a2440f7"), (0.45, "#352b4abc"), (1., "#4a3f6000")] {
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
        // Darken the painted stones and keep their color.
        c.set_global_composite_operation("multiply").unwrap_throw();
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
        let cast = scalar(&r.shader, "direction") * 0.1 / (1. + 1.48 * h);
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
        // Above the road the shadow is one pale pool, not a stack of dark ovals.
        let f = if air || lift > 0.08 * size { 0.5 * f } else { f };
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
        // The darkest part lies under the weight, so the feet always meet it.
        // It spans both feet, however wide the stance or low the kneel.
        let hips = r.point("hips").x;
        let mut span = [hips, hips];
        if !air {
            for n in ["foot", "offFoot"] {
                let x = r.point(n).x;
                span = [span[0].min(x), span[1].max(x)];
            }
        }
        let under = P::new(0.5 * (span[0] + span[1]), floor);
        let half = P::new((0.5 * (span[1] - span[0]) + 0.05 * size).max(size * if wolf { 0.3 } else { 0.17 }), 0.);
        self.draw(under - half, under + half, size * 0.075 + pen, f * 0.62);
        self.draw(pelvis, head, size * 0.12 + pen, f * 0.55);
        self.draw(P::new(hips, floor), pelvis, size * 0.077 + pen, f * 0.27);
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
