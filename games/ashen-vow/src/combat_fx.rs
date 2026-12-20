//! Contact marks, ink accents, blade trails, persistent decals and combat art.
#![allow(clippy::approx_constant, deprecated)]
use crate::canvas::*;

// Hold the contact pose for 2–3 display frames at 60 Hz. Remap the
// remaining lifetime so debris still clears at the original cutoff.
#[wasm_bindgen(js_name=debrisDelay)]
pub fn debris_delay() -> f64 {
    2.5 / 60.0
}

#[wasm_bindgen(js_name=steamDuration)]
pub fn steam_duration() -> f64 {
    0.265
}

fn aftermath(age: f64, duration: f64) -> f64 {
    (age - debris_delay()) / (duration - debris_delay())
}

#[wasm_bindgen(js_name=clamp)]
pub fn clamp(n: f64) -> f64 {
    if n == 0.0 {
        0.0
    } else {
        n.clamp(0.0, 1.0)
    }
}

#[wasm_bindgen(js_name=ease)]
pub fn ease(n: f64) -> f64 {
    1.0 - pow(1.0 - clamp(n), 3.0)
}

#[wasm_bindgen(js_name=mix)]
pub fn mix(a: f64, b: f64, t: f64) -> f64 {
    a + ((b - a) * t)
}

// Measure to the leading tongue of flame so a close-range cast still has
// a visible approach. Remaining runs from one at release to zero at impact.
#[wasm_bindgen(js_name=fireWaveEdge)]
pub fn fire_wave_edge(caster: f64, remaining: f64) -> f64 {
    mix(0.078, f64::max(1.81, caster - 0.84), pow(remaining, 0.76))
}

// Both the brass clock and the arrows on the ground follow simulation
// time. A feint changes to an actual lunge at the final half second.
#[wasm_bindgen(js_name=warningPhase)]
pub fn warning_phase(e: J, fraction: f64) -> J {
    let left: f64 = f64::max(0.0, scalar(&e, "tell") - fraction);
    let windup = scalar(&e, "windup");
    let phase = object();
    put(&phase, "progress", clamp(1.0 - left / windup.max(1.0)));
    put(&phase, "urgent", left <= 15.0_f64.min(windup * 0.4));
    put(
        &phase,
        "feint",
        scalar(&e, "move") == crate::attack::FEINT as f64 && left > 15.0,
    );
    put(&phase, "closing", clamp(1.0 - left / 15.0));
    phase
}

// Frames from release to contact. Start raising a queued ranged warning
// before its handoff to the projectile, even on a long flight.
pub(crate) fn flight_ticks() -> J {
    fn init() -> J {
        {
            let record = object();
            put_at(&record, js(crate::attack::CROSSFIRE as f64), js(24.0));
            put_at(&record, js(crate::attack::SNIPE as f64), js(13.0));
            put_at(&record, js(crate::attack::ORB as f64), js(22.0));
            put_at(&record, js(crate::attack::BARRAGE as f64), js(22.0));
            put_at(&record, js(crate::attack::RAIN as f64), js(21.0));
            put_at(&record, js(crate::attack::WAVE as f64), js(21.0));
            put_at(&record, js(crate::attack::VOLLEY as f64), js(16.0));
            record
        }
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

#[wasm_bindgen(js_name=warningGain)]
pub fn warning_gain(e: J, fraction: f64, primary: bool) -> f64 {
    if primary {
        return 1.0;
    }
    let left: f64 = f64::max(0.0, scalar(&e, "tell") - fraction);
    let release: f64 = {
        let lhs = lookup(&flight_ticks(), get(&e, "move"));
        if lhs.is_undefined() || lhs.is_null() {
            0.0
        } else {
            num(&lhs)
        }
    };
    let ramp: f64 = if truth(release) {
        7.0
    } else {
        f64::min(15.0, scalar(&e, "windup") * 0.4)
    };
    0.18 + (0.62 * ease(1.0 - ((left - release) / f64::max(1.0, ramp))))
}

pub(crate) fn jade() -> J {
    thread_local! { static VALUE: J = js("#46ffac"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn orange() -> J {
    thread_local! { static VALUE: J = js("#ff7b21"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn aqua() -> J {
    thread_local! { static VALUE: J = js("#25dbff"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn violet() -> J {
    thread_local! { static VALUE: J = js("#ae61ff"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn gold() -> J {
    thread_local! { static VALUE: J = js("#ffbd37"); }
    VALUE.with(Clone::clone)
}

pub(crate) fn red() -> J {
    thread_local! { static VALUE: J = js("#ff3720"); }
    VALUE.with(Clone::clone)
}

#[wasm_bindgen(js_name=combatColors)]
pub fn colors() -> J {
    fn init() -> J {
        array(&[
            js(""),
            gold(),
            gold(),
            orange(),
            aqua(),
            violet(),
            jade(),
            red(),
            aqua(),
            orange(),
            js("#fff3bc"),
            gold(),
            aqua(),
            jade(),
            gold(),
            gold(),
            gold(),
            js("#fa183e"),
            js("#44dcff"),
            js("#e7a0ff"),
            js("#44dcff"),
            js("#e7a0ff"),
        ])
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

// Stroke first so the light plate cuts the inside half of the ink line.
fn print_cel(c: J, path: J, dye: J, ink: J, width: f64) {
    ctx(&c).set_line_join("round");
    ctx(&c).set_stroke_style(&ink);
    ctx(&c).set_line_width(width);
    ctx(&c).stroke_with_path(as_path(&path));
    ctx(&c).set_fill_style(&dye);
    ctx(&c).fill_with_path_2d(as_path(&path));
}

#[wasm_bindgen(js_name=decisiveContact)]
pub fn decisive_contact(m: J) -> bool {
    (scalar(&m, "kind") == (crate::fx::BREAK as f64))
        || ((scalar(&m, "kind") == (crate::fx::RIPOSTE as f64)) && (scalar(&m, "target") != 0.0))
}

// Compatibility query for the local contact window. No screen effect is
// driven by this predicate.
#[wasm_bindgen(js_name=impactFrame)]
pub fn impact_frame(m: J, age: f64) -> bool {
    decisive_contact(m) && (0.0..CONTACT_DURATION).contains(&age)
}

// The keeper index is shared by every foe in the stage. Only a keeper's
// own melee contact should throw a boss-sized fan of stone.
pub(crate) struct Weight {
    pub weight: f64,
    pub slam: bool,
    pub sweep: bool,
    pub overload: bool,
    pub moon: bool,
}

pub(crate) fn response(m: &J) -> Weight {
    use crate::{attack, fx};
    let k = scalar(m, "kind") as i32;
    let target = scalar(m, "target");
    let attack = scalar(m, "attack") as i32;
    let keeper = scalar(m, "keeper");
    let incoming = matches!(k, fx::HIT | fx::EVADE);
    let boss = incoming && target == 6.0;
    let sweep = boss && keeper == 2.0 && matches!(attack, attack::RUSH | attack::FEINT);
    let slam = incoming && matches!(attack, attack::SLAM | attack::WALL);
    let overload = k == fx::BOLT && crate::flag(&get(m, "held"), "soaked");
    let moon =
        scalar(m, "cause") == fx::FURY as f64 && crate::flag(m, "damage") && blade_strike(k as f64);
    let weight = if slam {
        if boss && keeper == 0.0 {
            1.0
        } else {
            0.66
        }
    } else if sweep {
        0.85
    } else if target == -6.0 || k == fx::BREAK {
        1.0
    } else if k == fx::STAR || overload {
        0.78
    } else if moon || k == fx::SHATTER {
        0.7
    } else if scalar(m, "damage") < 0.0 || matches!(k, fx::RIPOSTE | fx::REFLECT) {
        0.66
    } else if k == fx::FINISH {
        0.48
    } else {
        0.0
    };
    Weight {
        weight,
        slam,
        sweep,
        overload,
        moon,
    }
}

#[wasm_bindgen(js_name=impactWeight)]
pub fn impact_weight(m: J) -> J {
    let w = response(&m);
    let record = object();
    put(&record, "weight", w.weight);
    put(&record, "slam", w.slam);
    put(&record, "sweep", w.sweep);
    put(&record, "overload", w.overload);
    put(&record, "moon", w.moon);
    record
}

#[wasm_bindgen(js_name=bladeStrike)]
pub fn blade_strike(k: f64) -> bool {
    use crate::fx::*;
    [CUT, FINISH, RIPOSTE, DASH]
        .into_iter()
        .any(|id| k == f64::from(id))
}

// Solve in screen space so foreshortening and opposing stances agree with
// the visible edges. Reject parallel lines and intersections past a tip.
fn crossing(a: J, b: J) -> J {
    let sample = items(&get(&a, "bladeSamples"))
        .next_back()
        .unwrap_or(J::UNDEFINED);
    let base: J = if sample.is_truthy() {
        project(get(&sample, "base"))
    } else {
        get(&a, "hand")
    };
    let ax = scalar(&get(&a, "tip"), "x") - scalar(&base, "x");
    let ay = scalar(&get(&a, "tip"), "y") - scalar(&base, "y");
    let bx = scalar(&get(&b, "tip"), "x") - scalar(&get(&b, "hand"), "x");
    let by = scalar(&get(&b, "tip"), "y") - scalar(&get(&b, "hand"), "y");
    let dx = scalar(&get(&b, "hand"), "x") - scalar(&base, "x");
    let dy = scalar(&get(&b, "hand"), "y") - scalar(&base, "y");
    let det: f64 = (ax * by) - (ay * bx);
    if det.abs() < 0.000001 {
        return J::UNDEFINED;
    }
    let u: f64 = ((dx * by) - (dy * bx)) / det;
    let v: f64 = ((dx * ay) - (dy * ax)) / det;
    if (((u < 0.0) || (u > 1.0)) || (v < 0.0)) || (v > 1.0) {
        return J::UNDEFINED;
    }
    {
        let record = object();
        put(&record, "x", js(scalar(&base, "x") + (u * ax)));
        put(&record, "y", js(scalar(&base, "y") + (u * ay)));
        put(&record, "dx", js(0.0));
        put(&record, "dy", js(0.0));
        put(&record, "angle", js(atan2(ay, ax)));
        put(&record, "crossing", js(atan2(by, bx)));
        record
    }
}

// Latch the nearest point on the cutting edge in chest-relative space.
// A delayed hit can arrive after the sword has passed through the body.
// In that case keep the wound on the near edge of the torso.
#[wasm_bindgen(js_name=anchorImpact)]
pub fn anchor_impact(m: J, x: f64, y: f64, radius: f64, blade: J, opposing: J) -> J {
    if blade.is_truthy() && opposing.is_truthy() {
        let point: J = crossing(blade.clone(), opposing.clone());
        if point.is_truthy() {
            put(&m, "contact", point.clone());
        }
    }
    // Release debris from the last crossing when the blades separate.
    if get(&get(&m, "contact"), "crossing") != J::UNDEFINED {
        return get(&m, "contact");
    }
    if !crate::flag(&m, "contact") {
        let mut dx: f64 = 0.0;
        let mut dy: f64 = 0.0;
        let mut angle: J = J::UNDEFINED;
        if blade.is_truthy()
            && (blade_strike(scalar(&m, "kind"))
                || ((scalar(&m, "kind") == (crate::fx::HIT as f64)) && crate::flag(&m, "damage")))
        {
            let source = blade.clone();
            let mut hand: J = get(&source, "hand");
            let mut tip: J = get(&source, "tip");
            let mut sample: J = J::UNDEFINED;
            let mut nearest: f64 = 1.0 / 30.0;
            for entry in items(&{
                let lhs = get(&blade, "bladeSamples");
                if lhs.is_undefined() || lhs.is_null() {
                    array(&[])
                } else {
                    lhs
                }
            }) {
                let p: J = entry;
                let dt: f64 = (scalar(&p, "t") - scalar(&m, "start")).abs();
                if dt < nearest {
                    nearest = dt;
                    sample = p.clone();
                }
            }
            if sample.is_truthy() {
                hand = project(get(&sample, "base"));
                tip = project(get(&sample, "tip"));
            }
            let vx = scalar(&tip, "x") - scalar(&hand, "x");
            let vy = scalar(&tip, "y") - scalar(&hand, "y");
            if hypot(vx, vy) > 0.001 {
                angle = js(atan2(vy, vx));
            }
            let u: f64 = clamp(
                (((x - scalar(&hand, "x")) * vx) + ((y - scalar(&hand, "y")) * vy))
                    / f64::max(0.000001, (vx * vx) + (vy * vy)),
            );
            dx = (scalar(&hand, "x") + (u * vx)) - x;
            dy = (scalar(&hand, "y") + (u * vy)) - y;
            // A low cut can pass through the waist well below the chest socket.
            // Preserve that point on the edge. A distant travelling riposte
            // lands at its aim point when the physical sword cannot reach it.
            let distance: f64 = hypot(dx, if dy > 0.0 { dy * 0.46 } else { dy });
            let scale: f64 =
                if (scalar(&m, "kind") == (crate::fx::RIPOSTE as f64)) && (distance > radius) {
                    0.0
                } else {
                    f64::min(1.0, radius / f64::max(0.000001, distance))
                };
            if !truth(scale) {
                angle = J::UNDEFINED;
            }
            dx *= scale;
            dy *= scale;
        }
        put(&m, "contact", {
            let record = object();
            put(&record, "x", js(x));
            put(&record, "y", js(y));
            put(&record, "dx", js(dx));
            put(&record, "dy", js(dy));
            put(&record, "angle", angle.clone());
            record
        });
    }
    let hit = get(&m, "contact");
    put(&hit, "x", x + scalar(&hit, "dx"));
    put(&hit, "y", y + scalar(&hit, "dy"));
    hit.clone()
}

#[wasm_bindgen(js_name=project)]
pub fn project(p: J) -> J {
    {
        let record = object();
        put(&record, "x", get(&p, "x"));
        put(
            &record,
            "y",
            js((scalar(&p, "z") * crate::stage::pitch())
                - (scalar(&p, "y") * crate::stage::rise())),
        );
        record
    }
}

// Projected heights in standing rig units. Spend most of the sweep on
// the fallen body, with extra reach at either end for weapons and wings.
#[wasm_bindgen(js_name=ashHeight)]
pub fn ash_height(kind: f64, keeper: Option<f64>, burn: f64) -> f64 {
    let crown: f64 = if kind == 6.0 {
        if keeper == Some(2.0) {
            0.89
        } else {
            0.81
        }
    } else if kind == 3.0 {
        0.94
    } else {
        0.64
    };
    let floor: f64 = if kind == 1.0 { -0.19 } else { -0.09 };
    (mix(floor, crown, burn) - (0.26 * pow(clamp(1.0 - (burn * 8.0)), 2.0)))
        + (0.22 * pow(clamp((burn - 0.88) / 0.12), 2.0))
}

// Use the same material response for the graphic and its reflected light.
// A negative target is a killing blow, still on the same surface.
#[wasm_bindgen(js_name=contactType)]
pub fn contact_type(m: J) -> J {
    let k = scalar(&m, "kind");
    if (k == (crate::fx::BREAK as f64)) || crate::flag(&m, "breaksSeal") {
        return js("armor");
    }
    if get(&get(&m, "contact"), "crossing") != J::UNDEFINED {
        return js("steel");
    }
    if (k == (crate::fx::RIPOSTE as f64)) || (k == (crate::fx::PARRY as f64)) {
        return js("steel");
    }
    if (k == (crate::fx::HIT as f64)) && (!crate::flag(&m, "damage")) {
        return js("guard");
    }
    let cause: f64 = {
        let lhs = get(&m, "cause");
        if lhs.is_undefined() || lhs.is_null() {
            k
        } else {
            num(&lhs)
        }
    };
    if ((((((cause == (crate::fx::TIDE as f64)) || (cause == (crate::fx::BOLT as f64)))
        || (cause == (crate::fx::SHATTER as f64)))
        || (cause == (crate::fx::STAR as f64)))
        || (cause == (crate::fx::FROST as f64)))
        || (cause == (crate::fx::STORM as f64)))
        || ((k == (crate::fx::HIT as f64))
            && ((((((get(&m, "attack") == js(crate::attack::ORB as f64))
                || (get(&m, "attack") == js(crate::attack::RAIN as f64)))
                || (get(&m, "attack") == js(crate::attack::BLIZZARD as f64)))
                || (get(&m, "attack") == js(crate::attack::HEX as f64)))
                || (get(&m, "attack") == js(crate::attack::RITUAL as f64)))
                || (get(&m, "attack") == js(crate::attack::VOLLEY as f64))))
    {
        return js("magic");
    }
    if k == (crate::fx::HIT as f64) {
        return js("ink");
    }
    if blade_strike(k) && crate::flag(&m, "target") {
        let target = scalar(&m, "target").abs();
        if ((target == 4.0) || (target == 8.0))
            || ((target == 6.0) && (get(&m, "keeper") != js(0.0)))
        {
            return js("armor");
        }
        return js("ink");
    }
    js("other")
}

// Canvas Y increases downwards. Send sparks along the contact tangent.
fn strike_angle(kind: f64, sweep: bool) -> f64 {
    if sweep {
        return PI - 0.19;
    }
    if kind == (crate::fx::DASH as f64) {
        return -0.09;
    }
    if kind == (crate::fx::FINISH as f64) {
        return 0.48;
    }
    -0.55
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Ink {
    Steel,
    Seal,
    Surge,
    Moon,
    Winter,
    Sun,
    Boss,
}

impl Ink {
    fn palette(self) -> (&'static str, &'static str) {
        match self {
            Self::Steel => ("steel", "#e6a263"),
            Self::Seal => ("seal", "#ffb51b"),
            Self::Surge => ("surge", "#ae76ff"),
            Self::Moon => ("moon", "#d77c72"),
            Self::Winter => ("winter", "#46dcff"),
            Self::Sun => ("sun", "#ffb51b"),
            Self::Boss => ("boss", "#ffb51b"),
        }
    }
    fn tier(self) -> u8 {
        match self {
            Self::Steel => 1,
            Self::Seal | Self::Surge => 2,
            _ => 3,
        }
    }
    fn sample(self, age: f64) -> Option<ImpactSample> {
        let signature = self.tier() == 3;
        let duration = if signature {
            TINT_RISE + TINT_FALL
        } else {
            CONTACT_DURATION
        };
        if !(0.0..duration).contains(&age) {
            return None;
        }
        Some(ImpactSample {
            progress: ease(age / CONTACT_DURATION),
            contact_alpha: contact_fade(age),
            tint_alpha: if signature {
                MAX_TINT_ALPHA * tint_envelope(age)
            } else {
                0.0
            },
        })
    }
}

// 650 ms alone allows 1.54 accents/s. Leave a margin below 1.5 even
// when the next strike is a higher tier.
const ACCENT_COOLDOWN: f64 = 0.700;
pub(crate) const CONTACT_DURATION: f64 = 0.240;
const TINT_RISE: f64 = 0.220;
const TINT_FALL: f64 = 0.400;
// In sRGB source-over, linearized channel change is bounded by the
// maximum transfer slope (2.4 / 1.055) times the encoded change.
// Reserve a further 0.008 for the continuous scenery mist.
pub(crate) const MAX_TINT_ALPHA: f64 = 0.032;
pub(crate) const MIST_ALPHA: f64 = 0.008;

pub(crate) fn tint_envelope(age: f64) -> f64 {
    crate::foes::smooth(age / TINT_RISE)
        * crate::foes::smooth((TINT_RISE + TINT_FALL - age) / TINT_FALL)
}

pub(crate) fn contact_fade(age: f64) -> f64 {
    (1.0 - clamp(age / CONTACT_DURATION)).powi(2)
}

struct ImpactSample {
    progress: f64,
    contact_alpha: f64,
    tint_alpha: f64,
}

struct Accent<T> {
    mark: T,
    start: f64,
    ink: Ink,
}

struct Track<T> {
    reduced: bool,
    pending: std::collections::VecDeque<Accent<T>>,
    active: Option<Accent<T>>,
}

impl<T> Track<T> {
    fn new(reduced: bool) -> Self {
        Self {
            reduced,
            pending: Default::default(),
            active: None,
        }
    }
    fn reset(&mut self) {
        self.pending.clear();
        self.active = None;
    }
    fn queue(&mut self, plan: impl FnOnce() -> Option<Accent<T>>) {
        if self.reduced {
            return;
        }
        if let Some(hit) = plan() {
            let at = self
                .pending
                .partition_point(|other| other.start <= hit.start);
            self.pending.insert(at, hit);
        }
    }
    // Consume even the suppressed contacts, including across skipped paints.
    fn sample(&mut self, t: f64) -> Option<(&Accent<T>, ImpactSample)> {
        while self.pending.front().is_some_and(|p| p.start <= t) {
            let next = self.pending.pop_front().unwrap();
            if self
                .active
                .as_ref()
                .is_some_and(|last| next.start < last.start + ACCENT_COOLDOWN)
            {
                continue;
            }
            self.active = Some(next);
        }
        // Retain the start after the drawing expires for the rest of the cooldown.
        let hit = self.active.as_ref()?;
        Some((hit, hit.ink.sample(t - hit.start)?))
    }
}

// A signature's cast has no target. Anchor its ink to the opening wound,
// preferring a lethal keeper hit when several attacks resolve together.
fn plan_impact(batch: &J, outcomes: i32) -> Option<Accent<J>> {
    use crate::{fx, outcome};
    let kind = |m: &J| scalar(m, "kind") as i32;
    let target = |m: &J| scalar(m, "target");
    let hit = |mark: J, ink| Accent {
        start: scalar(&mark, "start"),
        mark,
        ink,
    };
    let boss = items(batch).find(|m| target(m) == -6.0 && kind(m) != fx::BANISH);
    if let Some(signature) =
        items(batch).find(|m| matches!(kind(m), fx::FURY | fx::FROST | fx::STORM))
    {
        let style = match kind(&signature) {
            fx::FURY => Ink::Moon,
            fx::FROST => Ink::Winter,
            _ => Ink::Sun,
        };
        let mark = boss
            .or_else(|| {
                items(batch).find(|m| match style {
                    Ink::Moon => blade_strike(scalar(m, "kind")) && truth(target(m)),
                    Ink::Winter => kind(m) == fx::SHATTER,
                    _ => kind(m) == fx::STAR,
                })
            })
            .unwrap_or(signature);
        return Some(hit(mark, style));
    }
    if let Some(mark) = boss {
        return Some(hit(mark, Ink::Boss));
    }
    if let Some(mark) = items(batch).find(|m| kind(m) == fx::BREAK) {
        return Some(hit(mark, Ink::Seal));
    }
    let surge = outcomes & outcome::RESONANCE != 0;
    if let Some(mark) = items(batch).find(|m| {
        surge && kind(m) == fx::SHATTER
            || outcomes & outcome::OVERLOAD != 0 && kind(m) == fx::BOLT && target(m) < 0.0
    }) {
        return Some(hit(mark, Ink::Surge));
    }
    if surge {
        let mark = items(batch).find(|m| truth(target(m)) && crate::flag(m, "damage"))?;
        let mut pulse = hit(mark, Ink::Surge);
        pulse.start = pulse.start.max(scalar(&pulse.mark, "tick") + 0.1);
        return Some(pulse);
    }
    items(batch)
        .filter(|m| {
            let weight = response(m);
            truth(target(m))
                && (matches!(kind(m), fx::PARRY | fx::RIPOSTE | fx::FINISH)
                    || weight.slam && kind(m) == fx::HIT
                    || weight.moon
                    || scalar(m, "damage") < 0.0 && blade_strike(scalar(m, "kind")))
        })
        .min_by(|a, b| scalar(a, "start").total_cmp(&scalar(b, "start")))
        .map(|m| hit(m, Ink::Steel))
}

#[wasm_bindgen(js_name=impactTrack)]
pub fn impact_track(reduced: bool) -> J {
    let state = Rc::new(RefCell::new(Track::new(reduced)));
    let api = object();
    let reset = state.clone();
    put(
        &api,
        "reset",
        Closure::wrap(Box::new(move || reset.borrow_mut().reset()) as Box<dyn Fn()>)
            .into_js_value(),
    );
    let queue = state.clone();
    put(
        &api,
        "queue",
        Closure::wrap(Box::new(move |batch: J, outcomes: i32| {
            queue.borrow_mut().queue(|| plan_impact(&batch, outcomes))
        }) as Box<dyn Fn(J, i32)>)
        .into_js_value(),
    );
    put(
        &api,
        "sample",
        Closure::wrap(Box::new(move |t: f64| {
            let mut track = state.borrow_mut();
            let Some((hit, sample)) = track.sample(t) else {
                return J::UNDEFINED;
            };
            let (style, accent) = hit.ink.palette();
            let frame = object();
            put(&frame, "mark", &hit.mark);
            put(&frame, "start", hit.start);
            put(&frame, "tier", hit.ink.tier());
            put(&frame, "style", style);
            put(&frame, "progress", sample.progress);
            put(&frame, "contactAlpha", sample.contact_alpha);
            put(&frame, "tintAlpha", sample.tint_alpha);
            put(&frame, "accent", accent);
            frame
        }) as Box<dyn Fn(f64) -> J>)
        .into_js_value(),
    );
    api
}

fn grounded(p: J) -> bool {
    p.is_truthy()
        && (scalar(&p, "sprite") != 2.0)
        && (scalar(&p, "sprite") != 4.0)
        && (scalar(&p, "y")
            >= ({
                let lhs = get(&p, "depth");
                if lhs.is_undefined() || lhs.is_null() {
                    0.0
                } else {
                    num(&lhs)
                }
            } - 0.12))
}

// Spin freely in flight, then rock onto the nearest face. Measure
// the rotated support point so even the last hop meets its own shadow.
#[derive(Default)]
struct Rubble {
    c: J,
    corners: J,
    stone: J,
}

impl Rubble {
    fn render(&self, height: f64, w: f64, h: f64, mut angle: f64, settle: f64, color: J) -> f64 {
        let mut flat: f64 = angle;
        let mut error: f64 = PI;
        if settle > 0.0 {
            for i in steps_from(0.0, scalar(&self.corners, "length"), 1.0, false) {
                let source = lookup(&self.corners, js(i));
                let x = num(&lookup(&source, js(0.0)));
                let y = num(&lookup(&source, js(1.0)));
                let source = lookup(
                    &self.corners,
                    js((i + 1.0) % scalar(&self.corners, "length")),
                );
                let u = num(&lookup(&source, js(0.0)));
                let v = num(&lookup(&source, js(1.0)));
                let normal: f64 = atan2((v - y) * h, (x - u) * w);
                let delta: f64 = atan2(sin(normal - angle), cos(normal - angle));
                if delta.abs() < error {
                    error = delta.abs();
                    flat = angle + delta;
                }
            }
        }
        angle = mix(angle, flat, settle);
        let s = sin(angle);
        let co = cos(angle);
        let mut bottom: f64 = 0.0;
        let mut contact: f64 = 0.0;
        for entry in items(&self.corners) {
            let source = entry;
            let x = num(&lookup(&source, js(0.0)));
            let y = num(&lookup(&source, js(1.0)));
            let offset: f64 = ((x * w) * s) + ((y * h) * co);
            if offset > bottom {
                bottom = offset;
                contact = ((x * w) * co) - ((y * h) * s);
            }
        }
        let load: f64 = w / (w + (height * 2.0));
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (0.12 + (0.8 * load)));
        ctx(&self.c)
            .translate((contact * load) * 0.32, 0.0)
            .unwrap_throw();
        ctx(&self.c)
            .scale(w * (1.26 - (0.31 * load)), w * (0.5 - (0.19 * load)))
            .unwrap_throw();
        ctx(&self.c).set_fill_style_str("#100918");
        ctx(&self.c).fill_with_path_2d(as_path(&self.stone));
        ctx(&self.c).restore();
        ctx(&self.c)
            .translate(0.0, (-height) - mix(h, bottom, load))
            .unwrap_throw();
        ctx(&self.c).rotate(angle).unwrap_throw();
        ctx(&self.c).scale(w, h).unwrap_throw();
        print_cel(
            self.c.clone(),
            self.stone.clone(),
            color.clone(),
            js("#24142ace"),
            0.13,
        );
        angle
    }
}

fn rubble(c: J, corners: J) -> J {
    let mut instance = Rubble::default();
    instance.c = c;
    instance.corners = corners;
    instance.stone = js(Path2d::new().unwrap_throw());
    for entry in items(&instance.corners) {
        let source = entry;
        let x = num(&lookup(&source, js(0.0)));
        let y = num(&lookup(&source, js(1.0)));
        as_path(&instance.stone).line_to(x, y);
    }
    as_path(&instance.stone).close_path();
    let state = Rc::new(instance);
    {
        let instance = state.clone();
        Closure::wrap(Box::new(
            move |arg0: f64, arg1: f64, arg2: f64, arg3: f64, arg4: f64, arg5: J| {
                instance.render(arg0, arg1, arg2, arg3, arg4, arg5)
            },
        ) as Box<dyn Fn(f64, f64, f64, f64, f64, J) -> f64>)
        .into_js_value()
    }
}

#[derive(Default)]
struct StoneChips {
    c: J,
    chip: J,
    chip_face: J,
}

impl StoneChips {
    fn render(&self, f: f64, count: f64, side: f64, seed: f64) {
        for i in steps_from(0.0, count, 1.0, false) {
            let j: f64 = i + seed;
            let u: f64 = f / (0.49 + (0.12 * cos(j * 5.17)));
            let dir: f64 = if truth(side) {
                if truth(i % 5.0) {
                    side
                } else {
                    -side
                }
            } else if truth(i % 2.0) {
                -1.0
            } else {
                1.0
            };
            let skip: bool = (i % 3.0) == 1.0;
            let speed: f64 = if truth(side) && (side != dir) {
                0.42
            } else if skip {
                1.15
            } else {
                0.84
            };
            let flight: f64 = f64::min(1.0, u);
            let rebound: f64 = f64::min(0.35, f64::max(0.0, u - 1.0));
            let travel: f64 = flight + (0.43 * rebound);
            let dx: f64 = dir * (0.045 + ((speed * travel) * (1.0 + (0.44 * sin(j * 13.8)))));
            let arc: f64 = (flight * (1.0 - flight)) + (rebound * (0.35 - rebound));
            let height: f64 =
                (arc * (if skip { 0.46 } else { 1.25 })) * (1.0 + (0.55 * cos(j * 8.74)));
            let r: f64 = 0.029 + (0.014 * sin(j * 8.0));
            let spin: f64 = j + ((dir * travel) * (4.7 + (2.0 * sin(3.0 * j))));
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * clamp((1.0 - f) * 6.0));
            ctx(&self.c)
                .translate(dx, 0.046 * sin(j * 9.0))
                .unwrap_throw();
            num(&invoke(
                &self.chip,
                &[
                    js(height),
                    js(r),
                    js(r * (0.71 + (0.22 * cos(j)))),
                    js(spin),
                    js(ease((u - 1.35) / 0.12)),
                    (if truth(i % 3.0) {
                        js("#483749")
                    } else {
                        js("#806869")
                    }),
                ],
            ));
            ctx(&self.c).set_fill_style(
                &(if truth(i % 2.0) {
                    js("#ffdda6")
                } else {
                    js("#ceaea0")
                }),
            );
            ctx(&self.c).fill_with_path_2d(as_path(&self.chip_face));
            ctx(&self.c).restore();
        }
    }
}

fn stone_chips(c: J) -> J {
    let mut instance = StoneChips::default();
    instance.c = c;
    instance.chip = rubble(
        instance.c.clone(),
        array(&[
            array(&[js(-1.0), js(-0.36)]),
            array(&[js(-0.28), js(-1.0)]),
            array(&[js(0.82), js(-0.58)]),
            array(&[js(1.0), js(0.24)]),
            array(&[js(0.21), js(0.86)]),
            array(&[js(-0.78), js(0.55)]),
        ]),
    );
    instance.chip_face =
        js(Path2d::new_with_path_string("M-1 -.36L-.28 -1L.82 -.58L.32 .12Z").unwrap_throw());
    let state = Rc::new(instance);
    {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: f64, arg1: f64, arg2: f64, arg3: f64| {
            instance.render(arg0, arg1, arg2, arg3)
        }) as Box<dyn Fn(f64, f64, f64, f64)>)
        .into_js_value()
    }
}

// The center stays clear. Draw the wide glow and narrow leading edge
// behind the actors, including when a drain lands at point-blank range.
#[wasm_bindgen(js_name=bloodShock)]
pub fn blood_shock(c: &Context, x: f64, y: f64, radius: f64, strength: f64) {
    if (strength <= 0.0) || (radius <= 0.0) {
        return;
    }
    c.save();
    c.set_global_alpha(c.global_alpha() * strength);
    c.begin_path();
    c.arc(x, y, radius, 0.0, TAU).unwrap_throw();
    c.set_line_width(0.067);
    c.set_stroke_style_str("#f309393b");
    c.stroke();
    c.set_line_width(0.024);
    c.set_stroke_style_str("#ff203dee");
    c.stroke();
    c.set_line_width(0.008);
    c.set_stroke_style_str("#fff2c4");
    c.stroke();
    c.restore();
}

pub(crate) fn katana() -> J {
    fn init() -> J {
        {
            let record = object();
            put(&record, "dye", js("#1361c9"));
            put(&record, "hot", js("#57eaff"));
            put(&record, "width", js(0.3));
            put(&record, "frames", js(2.0));
            record
        }
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

pub(crate) fn strokes() -> J {
    fn init() -> J {
        {
            let record = object();
            put(&record, "kesa", katana());
            put(&record, "rising", katana());
            put(&record, "spin", {
                let record = object();
                put(&record, "dye", js("#bf2436"));
                put(&record, "hot", js("#ff7721"));
                put(&record, "width", js(0.52));
                put(&record, "frames", js(3.0));
                record
            });
            put(&record, "counter", {
                let record = object();
                put(&record, "dye", js("#bc062e"));
                put(&record, "hot", js("#ffc126"));
                put(&record, "width", js(0.39));
                put(&record, "frames", js(2.0));
                record
            });
            put(&record, "dash", {
                let record = object();
                put(&record, "dye", js("#ed1425"));
                put(&record, "hot", js("#ffb82e"));
                put(&record, "width", js(0.34));
                put(&record, "frames", js(3.0));
                record
            });
            put(&record, "odachi", {
                let record = object();
                put(&record, "dye", js("#d1220b"));
                put(&record, "hot", js("#ff9b16"));
                put(&record, "width", js(0.49));
                put(&record, "frames", js(4.0));
                record
            });
            put(&record, "slam", {
                let record = object();
                put(&record, "dye", js("#820c29"));
                put(&record, "hot", js("#ff4152"));
                put(&record, "width", js(0.43));
                put(&record, "frames", js(3.0));
                record
            });
            record
        }
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

// Store the rigid blade in road space. Rotation between observed poses
// keeps the tip on its arc even if a whole release spans one display tick.
#[derive(Default)]
struct ReleaseSmear {
    c: J,
    poses: J,
    base: J,
    blade: J,
    steps: f64,
    strip: J,
    owner: RefCell<J>,
    peak_frame: RefCell<J>,
    last_apex: Cell<f64>,
    last_time: Cell<f64>,
    last_scroll: Cell<f64>,
}

impl ReleaseSmear {
    fn record(&self, origin: J, tip: J, t: f64, scroll: f64) {
        if t <= ({
            let lhs = get(&method(&self.poses, "at", &[js(-1.0)]), "t");
            if lhs.is_undefined() || lhs.is_null() {
                -f64::INFINITY
            } else {
                num(&lhs)
            }
        } + 1e-7)
        {
            return;
        }
        let axis = method(
            &construct("Vector3", &[]),
            "subVectors",
            &[tip.clone(), origin.clone()],
        );
        let length = num(&method(&axis, "length", &[]));
        if length < 0.04 {
            return;
        }
        let base = method(&origin, "clone", &[]);
        put(&base, "x", scalar(&base, "x") + scroll);
        // Measure the edge in 3D before projection. A turn into the camera
        // still carries energy, and the road offset removes camera tracking.
        let prev = method(&self.poses, "at", &[js(-1.0)]);
        let mut speed: f64 = 0.0;
        if prev.is_truthy() {
            method(
                &method(
                    &method(
                        &method(&self.blade, "copy", std::slice::from_ref(&base)),
                        "add",
                        std::slice::from_ref(&axis),
                    ),
                    "sub",
                    &[get(&prev, "base")],
                ),
                "addScaledVector",
                &[get(&prev, "axis"), js(-scalar(&prev, "length"))],
            );
            speed = num(&method(&self.blade, "length", &[])) / (t - scalar(&prev, "t"));
            // Center the two adjacent interval speeds on their shared sample.
            put(
                &prev,
                "speed",
                if scalar(&self.poses, "length") == 1.0 {
                    speed
                } else {
                    (scalar(&prev, "speed") + speed) * 0.5
                },
            );
        }
        num(&method(
            &self.poses,
            "push",
            &[{
                let record = object();
                put(&record, "base", base.clone());
                put(&record, "axis", method(&axis, "normalize", &[]));
                put(&record, "length", js(length));
                put(&record, "t", js(t));
                put(&record, "speed", js(speed));
                record
            }],
        ));
    }
    fn reset(&self) {
        put(&self.poses, "length", 0.0);
        *self.owner.borrow_mut() = J::UNDEFINED;
        *self.peak_frame.borrow_mut() = J::UNDEFINED;
    }
    fn draw(&self, rig: J, kind: J, time: f64, age: f64, scroll: f64, samples: J) {
        let samples = if samples.is_undefined() {
            array(&[])
        } else {
            samples
        };
        let keeper: bool = (kind.clone() == js("odachi")) || (kind.clone() == js("slam"));
        // Collect a full arc before exposing any ink. Count both the approach
        // and the held apex in the 60 Hz budget, independent of render rate.
        let source = lookup(&strokes(), kind.clone());
        let dye = get(&source, "dye");
        let hot = get(&source, "hot");
        let width = scalar(&source, "width");
        let frames = scalar(&source, "frames");
        let duration: f64 = frames / 60.0;
        let odachi = kind == js("odachi");
        let lead = if odachi { 2.0 } else { 1.0 } / 60.0;
        let end = if odachi { EMBER_DURATION } else { lead };
        if (age < ((-duration) - 0.042)) || (age >= (end - 1e-7)) {
            self.reset();
            return;
        }
        let apex: f64 = time - age;
        if (((self.owner.borrow().clone() != rig.clone()) || (time < self.last_time.get()))
            || ((time - self.last_time.get()) > 0.08))
            || ((apex - self.last_apex.get()).abs() > 0.002)
        {
            self.reset();
        }
        let continuous: bool =
            (scalar(&self.poses, "length") > 0.0) && (time > self.last_time.get());
        *self.owner.borrow_mut() = rig.clone();
        self.last_apex.set(apex);
        // The hero supplies post-IK subframes, including an exact apex sample
        // when a display interval straddles contact. Never mutate shared poses.
        for entry in items(&samples) {
            let source = entry;
            let base = get(&source, "base");
            let tip = get(&source, "tip");
            let t = scalar(&source, "t");
            if (t > (apex + 1e-7)) || (t > (time + 1e-7)) {
                continue;
            }
            let f: f64 = if continuous {
                clamp((t - self.last_time.get()) / (time - self.last_time.get()))
            } else {
                1.0
            };
            self.record(
                base.clone(),
                tip.clone(),
                f64::min(t, apex),
                mix(self.last_scroll.get(), scroll, f),
            );
        }
        // Keepers expose the live rig. Freeze the first held pose and exclude
        // all further motion once the blade has reached the cutting apex.
        let at: f64 = f64::min(time, apex);
        if rig.is_truthy()
            && (at
                > ({
                    let lhs = get(&method(&self.poses, "at", &[js(-1.0)]), "t");
                    if lhs.is_undefined() || lhs.is_null() {
                        -f64::INFINITY
                    } else {
                        num(&lhs)
                    }
                } + 1e-7))
        {
            self.record(
                method(
                    &get(&rig, "weapon"),
                    "getWorldPosition",
                    std::slice::from_ref(&self.base),
                ),
                method(
                    &get(&rig, "tip"),
                    "getWorldPosition",
                    std::slice::from_ref(&self.blade),
                ),
                at,
                scroll,
            );
        }
        self.last_time.set(time);
        self.last_scroll.set(scroll);
        let start: f64 = apex - duration;
        while (scalar(&self.poses, "length") > 1.0)
            && (num(&get(&lookup(&self.poses, js(1.0)), "t")) <= start)
        {
            method(&self.poses, "shift", &[]);
        }
        if (scalar(&self.poses, "length") < 2.0) || (age < ((lead - duration) - 1e-7)) {
            return;
        }
        let from: f64 = f64::max(start, num(&get(&lookup(&self.poses, js(0.0)), "t")));
        let to = num(&get(&method(&self.poses, "at", &[js(-1.0)]), "t"));
        if to <= from {
            return;
        }
        // Centripetal splines follow the measured lead and wrist through
        // abrupt speed changes. Normalize the axis to preserve blade length.
        let read = |v: J| glam::DVec3::new(scalar(&v, "x"), scalar(&v, "y"), scalar(&v, "z"));
        let bases: Vec<_> = items(&self.poses).map(|p| read(get(&p, "base"))).collect();
        let axes: Vec<_> = items(&self.poses).map(|p| read(get(&p, "axis"))).collect();
        // Hero heights per second. The dash travels along the blade, with
        // much less angular acceleration than a two-handed cut.
        let full_speed: f64 = if kind.clone() == js("dash") {
            16.0
        } else if keeper {
            38.0
        } else {
            46.0
        };
        let mut j: f64 = 0.0;
        let mut travel: f64 = 0.0;
        for i in steps_from(0.0, self.steps, 1.0, true) {
            let t: f64 = mix(from, to, i / self.steps);
            while (j < (scalar(&self.poses, "length") - 2.0))
                && (num(&get(&lookup(&self.poses, js(j + 1.0)), "t")) < t)
            {
                j += 1.0;
            }
            let a: J = lookup(&self.poses, js(j));
            let b: J = lookup(&self.poses, js(j + 1.0));
            let u: f64 = clamp((t - scalar(&a, "t")) / (scalar(&b, "t") - scalar(&a, "t")));
            let (base, axis) = crate::webgl::blade_arc(&bases, &axes, j as usize, u);
            method(&self.base, "set", &base.to_array().map(js));
            let blade = axis * mix(scalar(&a, "length"), scalar(&b, "length"), u);
            method(&self.blade, "set", &blade.to_array().map(js));
            let p: J = lookup(&self.strip, js(i));
            let speed: f64 = clamp(mix(scalar(&a, "speed"), scalar(&b, "speed"), u) / full_speed);
            put(
                &p,
                "pressure",
                0.055 + (((1.08 * speed) * speed) * (3.0 - (2.0 * speed))),
            );
            put(&p, "dx", -scalar(&self.blade, "x"));
            put(
                &p,
                "dy",
                (scalar(&self.blade, "y") * crate::stage::rise())
                    - (scalar(&self.blade, "z") * crate::stage::pitch()),
            );
            put(
                &p,
                "x",
                (scalar(&self.base, "x") - scroll) - scalar(&p, "dx"),
            );
            put(
                &p,
                "y",
                ((scalar(&self.base, "z") * crate::stage::pitch())
                    - (scalar(&self.base, "y") * crate::stage::rise()))
                    - scalar(&p, "dy"),
            );
            if truth(i) {
                let prev: J = lookup(&self.strip, js(i - 1.0));
                travel += hypot(
                    scalar(&p, "x") - scalar(&prev, "x"),
                    scalar(&p, "y") - scalar(&prev, "y"),
                );
            }
            put(&p, "distance", travel);
        }
        if travel < 0.025 {
            return;
        }
        if kind.clone() == js("dash") {
            for i in steps_from(0.0, self.steps, 1.0, true) {
                let a: J = lookup(&self.strip, js(f64::max(0.0, i - 1.0)));
                let b: J = lookup(&self.strip, js(f64::min(self.steps, i + 1.0)));
                let dx = scalar(&b, "x") - scalar(&a, "x");
                let dy = scalar(&b, "y") - scalar(&a, "y");
                let scale: f64 = 0.52 / f64::max(0.0001, hypot(dx, dy));
                put(&lookup(&self.strip, js(i)), "dx", (-dy) * scale);
                put(&lookup(&self.strip, js(i)), "dy", dx * scale);
            }
        }
        // Short strokes can straddle a 30 Hz frame. The odachi instead
        // follows its continuous 300 ms release.
        if !odachi && age >= (-1e-7) {
            if self.peak_frame.borrow().clone().is_undefined() {
                *self.peak_frame.borrow_mut() = js(time);
            };
        }
        let peak: f64 = if odachi {
            // Hold the sampled arc while its heat drains. A late frame
            // should never replay the peak of a spent stroke.
            crate::foes::smooth((age + duration - lead) / (duration - lead))
                * crate::foes::smooth(1.0 - age / end)
        } else if js(time) == self.peak_frame.borrow().clone() {
            1.0
        } else {
            1.0 - clamp(age.abs() / (if age < 0.0 { duration } else { end }))
        };
        let decay: f64 = if age > 0.0 { peak } else { 1.0 };
        // Retract the tail by arc length while the width collapses at contact.
        let span: f64 = f64::min(
            travel,
            num(&get(&method(&self.poses, "at", &[js(-1.0)]), "length"))
                * (if width > 0.4 { 2.1 } else { 1.7 }),
        ) * (0.42 + (0.58 * decay));
        let strength: f64 = clamp(span / 0.32);
        // Sweep both edges back toward the moving guard. The outer rail stays
        // exactly on the tip. Cut separated bristles from the receding edge.
        let band = |start: f64, end: f64, outer: f64, inner: f64, color: J, flame: J| {
            let flame = if flame.is_undefined() {
                0.0
            } else {
                num(&flame)
            };
            let low: f64 = travel - (span * (1.0 - start));
            let high: f64 = travel - (span * (1.0 - end));
            let mut first: f64 = 0.0;
            let mut last: f64 = self.steps;
            while (first < self.steps)
                && (num(&get(&lookup(&self.strip, js(first + 1.0)), "distance")) <= low)
            {
                first += 1.0;
            }
            while (last > first)
                && (num(&get(&lookup(&self.strip, js(last - 1.0)), "distance")) >= high)
            {
                last -= 1.0;
            }
            if first == last {
                return;
            }
            ctx(&self.c).begin_path();
            for k in steps_from(first, (2.0 * last) - first, 1.0, true) {
                let i: f64 = if k <= last { k } else { (2.0 * last) - k };
                let p: J = lookup(&self.strip, js(i));
                let u: f64 = clamp(1.0 - ((travel - scalar(&p, "distance")) / span));
                let taper: f64 = (u * u) * (3.0 - (2.0 * u));
                let cut: f64 = clamp(f64::min(
                    (u - start) * 10.0,
                    if end == 1.0 { 1.0 } else { (end - u) * 11.0 },
                ));
                // Asymmetric teeth lean back down the arc. Keep them registered
                // to distance so a held hit never boils or changes its silhouette.
                let mut edge: f64 = inner;
                let mut wake: f64 = 0.0;
                if truth(flame) && (k > last) {
                    let phase: f64 = (((5.0 * u) + (0.19 * sin(9.0 * u))) + 0.12) % 1.0;
                    let tooth: f64 = f64::min(phase * 4.0, (1.0 - phase) / 0.75);
                    let tongue: f64 = (tooth * tooth) * (1.0 - pow(u, 5.0));
                    edge += flame * tongue;
                    // Pull the hot tips back along the local tangent, leaving a
                    // hooked notch between each pair of tongues.
                    wake = (((0.15 * flame) * tongue) * tooth) * span;
                }
                let d: f64 = ((((width * strength) * scalar(&p, "pressure")) * decay) * taper)
                    * (outer + ((edge - outer) * (if k <= last { 0.0 } else { cut })));
                let mut x: f64 = scalar(&p, "x") + (scalar(&p, "dx") * d);
                let mut y: f64 = scalar(&p, "y") + (scalar(&p, "dy") * d);
                if wake > 0.0 {
                    let prev: J = lookup(&self.strip, js(f64::max(0.0, i - 1.0)));
                    let pull: f64 = ((((wake * taper) * cut) * decay) * scalar(&p, "pressure"))
                        / f64::max(0.001, scalar(&p, "distance") - scalar(&prev, "distance"));
                    x -= pull * (scalar(&p, "x") - scalar(&prev, "x"));
                    y -= pull * (scalar(&p, "y") - scalar(&prev, "y"));
                }
                if k == first {
                    ctx(&self.c).move_to(x, y);
                } else {
                    ctx(&self.c).line_to(x, y);
                }
            }
            ctx(&self.c).close_path();
            ctx(&self.c).set_fill_style(&color);
            ctx(&self.c).fill();
        };
        ctx(&self.c).save();
        // Hand off to the contact core as the edge reaches its apex.
        let handoff: f64 = 1.0 - (0.38 * ease((age + 0.009) / 0.026));
        ctx(&self.c).set_global_alpha(
            ctx(&self.c).global_alpha()
                * ((handoff * strength)
                    * (if age > 0.0 {
                        peak * peak
                    } else {
                        0.48 + (0.52 * peak)
                    })),
        );
        let ink: J = if lookup(&strokes(), kind.clone()) == katana() {
            js("#0b102b")
        } else {
            js("#29071e")
        };
        if kind.clone() == js("dash") {
            // A split brush rides both sides of the sampled tip. Leave a slit
            // of scenery between the outer bristle and the scarlet belly.
            band(0.0, 1.0, -0.23, 0.98, ink.clone(), J::UNDEFINED);
            band(0.12, 0.88, 1.14, 1.51, ink.clone(), J::UNDEFINED);
            band(0.24, 0.81, 1.22, 1.39, hot.clone(), J::UNDEFINED);
            band(0.045, 1.0, -0.09, 0.83, dye.clone(), J::UNDEFINED);
            band(0.18, 1.0, 0.0, 0.47, hot.clone(), J::UNDEFINED);
            band(0.39, 1.0, 0.04, 0.24, js("#fffde0"), J::UNDEFINED);
            ctx(&self.c).restore();
            return;
        }
        if odachi {
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * 0.16 * peak);
            band(0.0, 1.0, 0.0, 1.03, ink.clone(), js(0.56));
            band(0.025, 1.0, 0.04, 0.96, js("#bb1033"), js(0.54));
            band(0.1, 1.0, 0.08, 0.69, js("#ff5715"), js(0.6));
            band(0.19, 1.0, 0.12, 0.48, js("#ffb219"), js(0.32));
            band(0.31, 1.0, 0.15, 0.33, js("#e99744"), J::UNDEFINED);
            band(0.52, 1.0, 0.17, 0.24, js("#ffc47d"), J::UNDEFINED);
            ctx(&self.c).restore();
            return;
        }
        if keeper {
            // The club already carries a hot rim. Keep its broad trail
            // translucent as it crosses the silhouette.
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * 0.21);
        }
        band(0.0, 1.0, 0.0, 1.0, ink.clone(), J::UNDEFINED);
        band(0.08, 0.77, 1.09, 1.29, ink.clone(), J::UNDEFINED);
        band(0.18, 0.68, 1.12, 1.21, dye.clone(), J::UNDEFINED);
        if width > 0.4 {
            band(0.33, 0.84, 1.38, 1.51, ink.clone(), J::UNDEFINED);
        }
        band(0.09, 1.0, 0.072, 0.92, dye.clone(), J::UNDEFINED);
        band(
            0.25,
            1.0,
            0.11,
            0.44 + (0.19 * peak),
            hot.clone(),
            J::UNDEFINED,
        );
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (peak * peak));
        band(0.41, 1.0, 0.14, 0.37, js("#fffdea"), J::UNDEFINED);
        ctx(&self.c).restore();
    }
}

#[wasm_bindgen(js_name=releaseSmear)]
pub fn release_smear(c: &Context) -> J {
    let mut instance = ReleaseSmear::default();
    instance.c = c.clone().into();
    instance.poses = array(&[]);
    instance.base = construct("Vector3", &[]);
    instance.blade = construct("Vector3", &[]);
    instance.steps = 80.0;
    instance.strip = {
        let values = js_sys::Array::new();
        for _index in 0..((instance.steps + 1.0) as usize) {
            values.push(&(|| {
                let record = object();
                put(&record, "x", js(0.0));
                put(&record, "y", js(0.0));
                put(&record, "dx", js(0.0));
                put(&record, "dy", js(0.0));
                put(&record, "distance", js(0.0));
                put(&record, "pressure", js(0.0));
                record
            })());
        }
        js(values)
    };
    instance.owner = RefCell::new(J::UNDEFINED);
    instance.peak_frame = RefCell::new(J::UNDEFINED);
    instance.last_apex = Cell::new(-f64::INFINITY);
    instance.last_time = Cell::new(-f64::INFINITY);
    instance.last_scroll = Cell::new(0.0);
    let state = Rc::new(instance);
    let api = object();
    put(&api, "draw", {
        let instance = state.clone();
        Closure::wrap(Box::new(
            move |arg0: J, arg1: J, arg2: f64, arg3: f64, arg4: f64, arg5: J| {
                instance.draw(arg0, arg1, arg2, arg3, arg4, arg5)
            },
        ) as Box<dyn Fn(J, J, f64, f64, f64, J)>)
        .into_js_value()
    });
    put(&api, "reset", {
        let instance = state.clone();
        Closure::wrap(Box::new(move || instance.reset()) as Box<dyn Fn()>).into_js_value()
    });
    api
}

// Broken, tapered strokes leave windows onto the character inside the ring.
pub(crate) fn ink() -> J {
    thread_local! { static VALUE: J = js("#180e2d"); }
    VALUE.with(Clone::clone)
}

fn corona(c: J, radius: f64, dye: J, edge: J, width: f64) {
    if (radius <= 0.0) || (width <= 0.0) {
        return;
    }
    ctx(&c).save();
    ctx(&c).set_line_join("round");
    let w: f64 = f64::min(radius * 0.38, width);
    for i in 0..3 {
        let i = f64::from(i);
        // Hook the inner edge, split the dry tip and let the pressure drop
        // toward the tail. Vary the gap between successive brush passes.
        let start: f64 = (-1.0) + (0.084 * i);
        let r: f64 = radius - (w * (0.87 + (i * 0.11)));
        ctx(&c).begin_path();
        ctx(&c).arc(0.0, 0.0, radius, start, 1.03).unwrap_throw();
        ctx(&c).quadratic_curve_to(radius * 0.71, radius * 0.67, r * 0.75, r * 0.66);
        ctx(&c).line_to(r * 0.59, r * 0.84);
        ctx(&c).quadratic_curve_to(r, r * 0.49, r, 0.0);
        ctx(&c)
            .arc_with_anticlockwise(0.0, 0.0, r, 0.0, -0.36, true)
            .unwrap_throw();
        ctx(&c).quadratic_curve_to(
            radius * 0.89,
            (-radius) * 0.48,
            radius * cos(start),
            radius * sin(start),
        );
        ctx(&c).close_path();
        ctx(&c).set_line_width(f64::min(0.013, w * 0.33));
        ctx(&c).set_stroke_style_str("#180e2d98");
        ctx(&c).stroke();
        ctx(&c).set_fill_style(&dye);
        ctx(&c).fill();
        ctx(&c).begin_path();
        ctx(&c)
            .arc(0.0, 0.0, radius - (0.19 * w), -0.61, 0.88)
            .unwrap_throw();
        ctx(&c).move_to(
            (radius + (w * 0.42)) * cos(0.26),
            (radius + (w * 0.42)) * sin(0.26),
        );
        ctx(&c)
            .arc(0.0, 0.0, radius + (w * 0.42), 0.26, 0.92)
            .unwrap_throw();
        ctx(&c).set_line_width(f64::min(0.022, w * 0.29));
        ctx(&c).set_stroke_style(&edge);
        ctx(&c).stroke();
        ctx(&c).rotate(TAU / 3.0).unwrap_throw();
    }
    ctx(&c).restore();
}

// Register the opaque plates to the translucent petals in overlays.back.
// The same split tip and curved vein open outwards on a reflected strike.
#[derive(Default)]
struct Blossom {
    c: J,
    reduced: bool,
    petal: J,
    fold: J,
    vein: J,
    sakura: J,
}

impl Blossom {
    fn leaf(&self, size: f64, pale: bool, gilded: J) {
        let gilded = if gilded.is_undefined() {
            false
        } else {
            (gilded).is_truthy()
        };
        ctx(&self.c).scale(size * 0.61, size).unwrap_throw();
        print_cel(
            self.c.clone(),
            self.petal.clone(),
            if gilded { js("#ffb620") } else { js("#00685e") },
            js("#0b2034be"),
            0.071,
        );
        ctx(&self.c).set_fill_style(&(if pale { js("#ffed8c") } else { js("#39ffb1") }));
        ctx(&self.c).fill_with_path_2d(as_path(&self.fold));
        ctx(&self.c).set_fill_style_str("#fffeda");
        ctx(&self.c).fill_with_path_2d(as_path(&self.vein));
    }
    fn ward(&self, hero: J, t: f64, strength: f64) {
        ctx(&self.c).save();
        ctx(&self.c)
            .translate(scalar(&hero, "x"), scalar(&hero, "y") - 0.48)
            .unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * strength);
        let spin: f64 = if self.reduced { 0.0 } else { t * 2.7 };
        ctx(&self.c).rotate(spin * 0.48).unwrap_throw();
        corona(self.c.clone(), 0.66, js("#00cb89"), js("#fff186"), 0.061);
        ctx(&self.c).rotate(spin * 0.52).unwrap_throw();
        for i in 0..10 {
            let i = f64::from(i);
            ctx(&self.c).save();
            ctx(&self.c).rotate((i * TAU) / 10.0).unwrap_throw();
            let drift = sin((spin * 2.0) + (i * 5.0));
            ctx(&self.c)
                .translate(
                    0.0,
                    (-0.65)
                        - (if truth(i % 2.0) {
                            0.15 + (drift * 0.12)
                        } else {
                            0.0
                        }),
                )
                .unwrap_throw();
            ctx(&self.c).rotate(1.08 + (0.56 * drift)).unwrap_throw();
            if truth(i % 2.0) {
                ctx(&self.c)
                    .scale(0.122 + (0.047 * drift), 0.17)
                    .unwrap_throw();
                print_cel(
                    self.c.clone(),
                    self.sakura.clone(),
                    js("#ffacb8"),
                    js("#471340"),
                    0.123,
                );
                ctx(&self.c).set_fill_style_str("#fffce3");
                ctx(&self.c).fill_with_path_2d(as_path(&self.vein));
            } else {
                ctx(&self.c).save();
                ctx(&self.c).rotate(-0.73).unwrap_throw();
                self.leaf(0.14, true, J::UNDEFINED);
                ctx(&self.c).restore();
                self.leaf(0.23, false, js(true));
            }
            ctx(&self.c).restore();
        }
        ctx(&self.c).restore();
    }
    fn heal(&self, age: f64, palm: J, hero: J) {
        let u: f64 = age / 0.72;
        if (u <= 0.0) || (u >= 1.0) {
            return;
        }
        let r: f64 = ease(u * 3.0);
        // A low spiral draws petals into the ward before the crown opens.
        if (!self.reduced) && (u < 0.81) {
            ctx(&self.c).save();
            ctx(&self.c)
                .translate(scalar(&hero, "x"), scalar(&hero, "y"))
                .unwrap_throw();
            for i in 0..12 {
                let i = f64::from(i);
                let t: f64 = (u - ((i % 6.0) * 0.047)) / 0.57;
                if (t <= 0.0) || (t >= 1.0) {
                    continue;
                }
                let a: f64 = ((i * PI) + (6.7 * t)) + (i * 0.32);
                let radius: f64 = 0.82 - ((0.61 * t) * t);
                ctx(&self.c).save();
                ctx(&self.c)
                    .translate(radius * cos(a), ((-0.06) - t) + ((radius * 0.19) * sin(a)))
                    .unwrap_throw();
                ctx(&self.c)
                    .rotate(atan2(((-5.2) * radius) * sin(a), 1.0 - (radius * cos(a))))
                    .unwrap_throw();
                self.leaf(
                    (0.17 + (0.055 * sin(a))) * sin(PI * t),
                    (i % 3.0) == 0.0,
                    js((i % 3.0) == 0.0),
                );
                ctx(&self.c).restore();
            }
            ctx(&self.c).restore();
        }
        ctx(&self.c).save();
        ctx(&self.c)
            .translate(
                mix(scalar(&palm, "x"), scalar(&hero, "x"), ease(u * 2.0)),
                mix(
                    scalar(&palm, "y"),
                    scalar(&hero, "y") - 1.13,
                    ease(u * 1.63),
                ),
            )
            .unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * clamp((1.0 - u) * 1.67));
        for i in 0..8 {
            let i = f64::from(i);
            ctx(&self.c).save();
            ctx(&self.c)
                .rotate(((i * PI) * 0.25) + (if self.reduced { 0.0 } else { 0.67 * u }))
                .unwrap_throw();
            ctx(&self.c)
                .translate(0.0, ((-0.29) * u) * u)
                .unwrap_throw();
            self.leaf(
                r * (if truth(i % 2.0) { 0.24 } else { 0.41 }),
                (i % 2.0) == 1.0,
                J::UNDEFINED,
            );
            ctx(&self.c).restore();
        }
        ctx(&self.c).restore();
    }
    fn reflect(&self, age: f64, x: f64, y: f64) {
        let u: f64 = age / EMBER_DURATION;
        if (u < 0.0) || (u >= 1.0) {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (0.24 * ember_envelope(age)));
        let fan: f64 = if self.reduced { 0.55 } else { ease(u * 1.42) };
        ctx(&self.c).rotate(0.21 + (fan * 0.29)).unwrap_throw();
        corona(
            self.c.clone(),
            0.26 + (0.53 * fan),
            js("#00e99c"),
            js("#fff5a1"),
            0.052 * (1.0 - u),
        );
        for i in 0..5 {
            let i = f64::from(i);
            ctx(&self.c).save();
            ctx(&self.c).rotate((i * TAU) / 5.0).unwrap_throw();
            ctx(&self.c)
                .translate(0.0, (-0.024) - ((0.32 * fan) * fan))
                .unwrap_throw();
            ctx(&self.c).scale(1.04, 1.0).unwrap_throw();
            let height: f64 = (0.19 + (0.27 * fan)) * (1.0 - (u * u));
            ctx(&self.c).save();
            self.leaf(height, false, js(true));
            ctx(&self.c).restore();
            ctx(&self.c).scale(0.48, 1.0).unwrap_throw();
            self.leaf(height * 0.74, true, J::UNDEFINED);
            ctx(&self.c).restore();
        }
        ctx(&self.c).set_fill_style_str("#fff8ac");
        ctx(&self.c).begin_path();
        ctx(&self.c)
            .arc(0.0, 0.0, 0.045 * (1.0 - u), 0.0, TAU)
            .unwrap_throw();
        ctx(&self.c).fill();
        ctx(&self.c).restore();
    }
}

fn blossom(c: J, reduced: bool) -> J {
    let mut instance = Blossom::default();
    instance.c = c;
    instance.reduced = reduced;
    instance.petal = js(Path2d::new_with_path_string(
        "M0 0 Q-.69 -.444 .022 -.954 L.05 -.84 .13 -1 Q.68 -.53 0 0Z",
    )
    .unwrap_throw());
    instance.fold = js(Path2d::new_with_path_string(concat!(
        "M.01 -.056 Q-.42 -.451 -.017 -.86 Q-.13 -.59 .01 -.484 Q.074 -.683 .132 -.906 ",
        "Q.49 -.5 .01 -.056Z",
    ))
    .unwrap_throw());
    instance.vein = js(Path2d::new_with_path_string(
        "M0 -.046 Q-.104 -.433 .099 -.769 Q.006 -.478 .07 -.364 L.176 -.496Z",
    )
    .unwrap_throw());
    instance.sakura = js(Path2d::new_with_path_string(
        "M0 0 C-.33 -.2 -.62 -.83 -.14 -1 L-.02 -.8 .14 -.99 C.61 -.85 .47 -.17 0 0Z",
    )
    .unwrap_throw());
    let state = Rc::new(instance);
    let api = object();
    put(&api, "ward", {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: J, arg1: f64, arg2: f64| instance.ward(arg0, arg1, arg2))
                as Box<dyn Fn(J, f64, f64)>,
        )
        .into_js_value()
    });
    put(&api, "heal", {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: f64, arg1: J, arg2: J| instance.heal(arg0, arg1, arg2))
                as Box<dyn Fn(f64, J, J)>,
        )
        .into_js_value()
    });
    put(&api, "reflect", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: f64, arg1: f64, arg2: f64| {
            instance.reflect(arg0, arg1, arg2)
        }) as Box<dyn Fn(f64, f64, f64)>)
        .into_js_value()
    });
    api
}

pub(crate) const EMBER_DURATION: f64 = 0.300;

// The contact core, its lamp and the coals share a 50 ms rise and 250 ms decay.
pub(crate) fn ember_envelope(age: f64) -> f64 {
    crate::foes::smooth(age / 0.050) * crate::foes::smooth((EMBER_DURATION - age) / 0.250)
}

pub(crate) fn lord_contact(m: &J) -> bool {
    scalar(m, "target").abs() == 6.0 && get(m, "keeper") == js(2.0)
}

pub(crate) fn keeper_contact(m: &J) -> bool {
    scalar(m, "target").abs() == 6. && matches!(scalar(m, "keeper"), 0. | 2.)
}

// The impact drawing, debris and reflected light overlap in the same
// small area. Ease the common exposure in over three 25 Hz samples.
pub(crate) fn keeper_pulse(age: f64) -> f64 {
    crate::foes::smooth(age / 0.12) * crate::foes::smooth((EMBER_DURATION - age) / 0.18)
}

pub(crate) const COLD_PEAK: f64 = 0.45;

pub(crate) fn cold_light(kind: f64) -> bool {
    matches!(
        kind as i32,
        crate::fx::BOLT | crate::fx::FROST | crate::fx::SHATTER
    )
}

// Resolve the short attack over several frames before releasing the glow.
pub(crate) fn cold_pulse(age: f64, rise: f64, duration: f64) -> f64 {
    COLD_PEAK
        * crate::foes::smooth(age / rise)
        * crate::foes::smooth((duration - age) / (duration - rise))
}

pub(crate) fn cold_contact(age: f64) -> f64 {
    cold_pulse(age, 0.045, CONTACT_DURATION)
}

pub(crate) fn cast_light(age: f64) -> f64 {
    cold_pulse(age, 0.080, CONTACT_DURATION)
}

fn lightning(c: J, leader: J, weight: J, hue: J) {
    let weight = if weight.is_undefined() {
        1.0
    } else {
        num(&weight)
    };
    let hue = if hue.is_undefined() {
        js("#9045fc")
    } else {
        hue
    };
    ctx(&c).set_line_join("bevel");
    ctx(&c).set_stroke_style_str("#21113e9c");
    ctx(&c).set_line_width(0.069 * weight);
    ctx(&c).stroke_with_path(as_path(&leader));
    ctx(&c).set_stroke_style(&hue);
    ctx(&c).set_line_width(0.053 * weight);
    ctx(&c).stroke_with_path(as_path(&leader));
    ctx(&c).set_stroke_style_str("#fcffff");
    ctx(&c).set_line_width(0.017 * weight);
    ctx(&c).stroke_with_path(as_path(&leader));
}

// Keep Canvas construction lazy for the shared simulation and camera modules.

// Branch only from points on the conductor. Pre-cut the hooked forks so
// the silhouettes hold still through a pause or a slow display frame.
pub(crate) fn forked() -> J {
    fn init() -> J {
        js(Path2d::new_with_path_string(concat!(
            "M0 0 L.16 .14 .13 .19 .42 .26 .34 .28 .71 .54 M.42 .26 L.52 .21 .64 .29 M.16 .14 ",
            "L.24 .12 .34 .18",
        ))
        .unwrap_throw())
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

// Cross-links share the endpoints of the radial cracks. Keep the bends
// fixed through hit-stop, even as the outer tips spread apart.
pub(crate) fn fracture_web() -> J {
    fn init() -> J {
        js(Path2d::new_with_path_string(concat!(
            "M0 0 L.24 -.08 .35 -.03 .55 -.15 .51 -.09 .91 -.19 M.35 -.03 L.44 .09 .61 .12 ",
            ".77 .24 M.24 -.08 L.28 -.27 .41 -.42 M.55 -.15 L.48 -.26 .51 -.34 .36 -.47 .145 ",
            "-.551",
        ))
        .unwrap_throw())
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

fn spiderweb(c: J, seed: f64, age: f64, wet: bool) {
    ctx(&c).save();
    let reach: f64 = (if wet { 0.83 } else { 0.62 }) * (0.37 + (0.63 * ease(age / 0.1)));
    ctx(&c).set_global_alpha(ctx(&c).global_alpha() * (0.48 * contact_fade(age)));
    ctx(&c).rotate(seed * 2.37).unwrap_throw();
    ctx(&c).scale(reach, reach).unwrap_throw();
    for i in 0..4 {
        let i = f64::from(i);
        lightning(
            c.clone(),
            fracture_web(),
            js(0.42 - (0.19 * clamp(age / 0.2))),
            if truth(i % 2.0) { violet() } else { aqua() },
        );
        ctx(&c).rotate(PI / 2.0).unwrap_throw();
    }
    ctx(&c).restore();
}

fn fork_at(c: J, x: f64, y: f64, side: f64, angle: f64) {
    ctx(&c).save();
    ctx(&c).translate(x, y).unwrap_throw();
    ctx(&c).scale(side, side.abs()).unwrap_throw();
    ctx(&c).rotate(angle).unwrap_throw();
    lightning(c.clone(), forked(), js(0.5), js("#ac59ff"));
    ctx(&c).restore();
}

#[derive(Default)]
struct CastPrints {
    c: J,
    reduced: bool,
    bloom: J,
}

impl CastPrints {
    fn render(&self, kind: f64, age: f64, hero: J, source: J) {
        if kind == (crate::fx::BLOOM as f64) {
            method(
                &self.bloom,
                "heal",
                &[
                    js(age),
                    {
                        let lhs = source.clone();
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
                    },
                    hero.clone(),
                ],
            );
        }
        if kind != crate::fx::BOLT as f64 || !(0.0..CONTACT_DURATION).contains(&age) {
            return;
        }
        let p: J = {
            let lhs = source.clone();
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
        ctx(&self.c).save();
        ctx(&self.c)
            .translate(scalar(&p, "x"), scalar(&p, "y"))
            .unwrap_throw();
        // This is the rig's only charging leader. Hold the endpoint
        // as it fades instead of snapping it off at release.
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * cast_light(age));
        let age = age.min(0.135);
        let leader = js(Path2d::new().unwrap_throw());
        as_path(&leader).move_to(0.0, 0.0);
        for i in 1..9 {
            let i = f64::from(i);
            let x: f64 = (0.02 * i) + (0.084 * sin(7.0 + (i * 13.8)));
            let y: f64 = ((((-age) * 24.0) * i) / 9.0) + (0.118 * sin(7.0 + (i * 22.7)));
            as_path(&leader).line_to(x, y);
            if (!self.reduced) && (((i == 2.0) || (i == 4.0)) || (i == 7.0)) {
                fork_at(
                    self.c.clone(),
                    x,
                    y,
                    (if i == 4.0 { 1.0 } else { -0.84 }) * ease(age * 16.0),
                    -1.39,
                );
            }
        }
        as_path(&leader).line_to(0.18, (-age) * 24.0);
        lightning(self.c.clone(), leader.clone(), J::UNDEFINED, J::UNDEFINED);
        ctx(&self.c).restore();
    }
}

#[wasm_bindgen(js_name=castPrints)]
pub fn cast_prints(c: &Context, reduced: bool) -> J {
    let mut instance = CastPrints::default();
    instance.c = c.clone().into();
    instance.reduced = reduced;
    instance.bloom = blossom(instance.c.clone(), instance.reduced);
    let state = Rc::new(instance);
    {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: f64, arg1: f64, arg2: J, arg3: J| {
            instance.render(arg0, arg1, arg2, arg3)
        }) as Box<dyn Fn(f64, f64, J, J)>)
        .into_js_value()
    }
}

// Jump between consecutive contacts from the same cast. Sorting on the
// scheduled arrival tick avoids swapping branches as actors recoil.
fn chain(c: J, f: J, m: J, reduced: bool) {
    let prev: J = items(&get(&f, "marks")).fold(J::UNDEFINED, |best, item| {
        let last: J = best;
        let p: J = item;
        if ((((scalar(&p, "kind") != (crate::fx::BOLT as f64))
            || (scalar(&p, "tick") != scalar(&m, "tick")))
            || (!crate::flag(&p, "target")))
            || (scalar(&p, "start") > scalar(&m, "start")))
            || ((scalar(&p, "start") == scalar(&m, "start"))
                && (scalar(&p, "id") >= scalar(&m, "id")))
        {
            return last.clone();
        }
        if ((!last.is_truthy()) || (scalar(&p, "start") > scalar(&last, "start")))
            || ((scalar(&p, "start") == scalar(&last, "start"))
                && (scalar(&p, "id") > scalar(&last, "id")))
        {
            p.clone()
        } else {
            last.clone()
        }
    });
    // Close the first circuit from the charged blade. Later arcs bridge
    // only consecutive targets so a crowd never forms a mesh of leaders.
    let from: J = {
        let lhs = get(&prev, "contact");
        if lhs.is_undefined() || lhs.is_null() {
            if prev.is_truthy() {
                {
                    let record = object();
                    put(&record, "x", js(scalar(&prev, "x") * scalar(&f, "ratio")));
                    put(&record, "y", get(&prev, "y"));
                    record
                }
            } else {
                get(&get(&f, "sockets"), "tip")
            }
        } else {
            lhs
        }
    };
    if !from.is_truthy() {
        return;
    }
    let dx: f64 = ({
        let lhs = get(&get(&m, "contact"), "x");
        if lhs.is_undefined() || lhs.is_null() {
            scalar(&m, "x") * scalar(&f, "ratio")
        } else {
            num(&lhs)
        }
    } - scalar(&from, "x"));
    let dy: f64 = ({
        let lhs = get(&get(&m, "contact"), "y");
        if lhs.is_undefined() || lhs.is_null() {
            scalar(&m, "y")
        } else {
            num(&lhs)
        }
    } - scalar(&from, "y"));
    let span: f64 = hypot(dx, dy);
    if span < 0.16 {
        return;
    }
    ctx(&c).save();
    ctx(&c)
        .translate(scalar(&from, "x"), scalar(&from, "y"))
        .unwrap_throw();
    ctx(&c).rotate(atan2(dy, dx)).unwrap_throw();
    let path = js(Path2d::new().unwrap_throw());
    as_path(&path).move_to(0.0, 0.0);
    let steps: f64 = f64::min(24.0, 4.0 + (span * 6.0).ceil());
    for i in steps_from(1.0, steps, 1.0, false) {
        let k: f64 = (scalar(&m, "id") * 13.0) + i;
        let x: f64 = ((i + (0.59 * sin(k * 19.9))) * span) / steps;
        let y: f64 = f64::min(span * 0.25, 0.16) * sin(k * 4.1);
        as_path(&path).line_to(x, y);
        if (!reduced) && ((i % 6.0) == 2.0) {
            fork_at(
                c.clone(),
                x,
                y,
                f64::min(0.57, span * 0.39),
                if truth(i % 4.0) { 0.6 } else { -1.77 },
            );
        }
    }
    as_path(&path).line_to(span, 0.0);
    lightning(
        c.clone(),
        path.clone(),
        if prev.is_truthy() { js(0.89) } else { js(0.64) },
        js("#703cff"),
    );
    ctx(&c).restore();
}

// Keep the afterimages on the traversed road, including airborne dashes.
// The split topknot, scarf and low leading knee form one cutout per echo.
#[derive(Default)]
struct BlinkPrint {
    c: J,
    phantom: J,
    silk: J,
    rush: J,
    tear: J,
    seam: J,
}

impl BlinkPrint {
    fn render(&self, p: J, tail: J, opacity: f64, leading: bool) {
        ctx(&self.c).save();
        ctx(&self.c)
            .translate(scalar(&p, "x"), scalar(&p, "y"))
            .unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * opacity);
        ctx(&self.c).save();
        ctx(&self.c)
            .rotate(atan2(
                scalar(&p, "y") - scalar(&tail, "y"),
                scalar(&p, "x") - scalar(&tail, "x"),
            ))
            .unwrap_throw();
        // Grow the ink trail with the crossing so it clears the push-off foot.
        ctx(&self.c)
            .scale(f64::min(1.0, 0.22 + (scalar(&p, "x") * 0.48)), 1.0)
            .unwrap_throw();
        if leading {
            print_cel(
                self.c.clone(),
                self.tear.clone(),
                js("#10091f"),
                js("#ff103e"),
                0.041,
            );
            print_cel(
                self.c.clone(),
                self.seam.clone(),
                js("#fff6eb"),
                js("#ff2042"),
                0.019,
            );
        }
        ctx(&self.c).set_fill_style(&ink());
        ctx(&self.c).fill_with_path_2d(as_path(&self.rush));
        ctx(&self.c).translate(0.0, -0.022).unwrap_throw();
        ctx(&self.c).set_fill_style(
            &(if leading {
                js("#ff183a")
            } else {
                js("#ffbda7")
            }),
        );
        ctx(&self.c).fill_with_path_2d(as_path(&self.rush));
        ctx(&self.c).restore();
        print_cel(
            self.c.clone(),
            self.phantom.clone(),
            js("#340f30"),
            js("#ff4930"),
            0.032,
        );
        ctx(&self.c).set_fill_style_str("#fe162c");
        ctx(&self.c).fill_with_path_2d(as_path(&self.silk));
        ctx(&self.c).set_fill_style_str("#fff7c0");
        ctx(&self.c).fill_rect(0.16, -0.545, 0.17, 0.022);
        ctx(&self.c).restore();
    }
}

#[wasm_bindgen(js_name=blinkPrint)]
pub fn blink_print(c: &Context) -> J {
    let mut instance = BlinkPrint::default();
    instance.c = c.clone().into();
    instance.phantom = js(Path2d::new_with_path_string(concat!(
        "M.19 -.58 L.27 -.57 .25 -.51 .28 -.49 .24 -.42 .15 -.45 L.12 -.39 .29 -.36 .51 ",
        "-.4 .53 -.34 .26 -.28 .04 -.29 L.19 -.22 .16 -.05 .26 -.01 .1 -.01 .07 -.15 -.12 ",
        "-.18 L-.37 -.08 -.65 -.04 -.71 .02 -.74 -.09 -.46 -.16 -.32 -.28 L-.57 -.26 -.27 ",
        "-.39 .04 -.51 Q.02 -.6 .1 -.63 Q-.08 -.59 -.16 -.75 Q-.08 -.69 -.06 -.73 L.08 ",
        "-.71Z M.37 -.35 L1.13 -.48 .62 -.34Z",
    ))
    .unwrap_throw());
    instance.silk = js(Path2d::new_with_path_string(concat!(
        "M.14 -.46 Q-.12 -.35 -.35 -.5 L-.73 -.46 -.38 -.56 Q-.12 -.49 .04 -.53Z M-.03 ",
        "-.38 L-.39 -.28 -.18 -.36Z",
    ))
    .unwrap_throw());
    instance.rush = js(Path2d::new_with_path_string(concat!(
        "M-.05 -.44 L-1.96 -.35 -.53 -.43 -1.44 -.46Z M.24 -.14 L-1.65 -.19 -.38 -.19Z ",
        "M-.24 -.63 L-1.43 -.72 -.78 -.64Z M-.35 -.28 L-2.17 -.25 -.64 -.31Z",
    ))
    .unwrap_throw());
    instance.tear = js(Path2d::new_with_path_string(concat!(
        "M-2.06 -.32 L-.83 -.435 -.98 -.46 .62 -.49 .28 -.432 L1.18 -.486 -.13 -.32 .01 ",
        "-.358 -.68 -.316 -.56 -.35Z",
    ))
    .unwrap_throw());
    instance.seam = js(Path2d::new_with_path_string(concat!(
        "M-2.04 -.32 L-.59 -.428 .19 -.416 1.2 -.487 -.08 -.364 -.3 -.395Z M-.77 -.3 L.67 ",
        "-.411 .03 -.323Z",
    ))
    .unwrap_throw());
    let state = Rc::new(instance);
    {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: J, arg1: J, arg2: f64, arg3: bool| {
            instance.render(arg0, arg1, arg2, arg3)
        }) as Box<dyn Fn(J, J, f64, bool)>)
        .into_js_value()
    }
}

// A curved belly and a pair of dry tips leave a crisp white cutting edge.
pub(crate) fn dash_slash() -> J {
    fn init() -> J {
        js(Path2d::new_with_path_string(concat!(
            "M-1.62 -.28 Q-.77 .06 -.12 -.061 L-.29 -.008 Q.57 -.09 1.16 -.56 Q.77 -.09 .39 ",
            ".026 L.68 -.034 Q-.19 .33 -1.29 -.105 L-.89 -.037Z",
        ))
        .unwrap_throw())
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

pub(crate) fn dash_edge() -> J {
    fn init() -> J {
        js(Path2d::new_with_path_string(concat!(
            "M-1.34 -.16 Q.03 .24 1.08 -.48 Q.39 .2 -.29 .082Z M-.73 .071 Q-.04 .26 .42 .106 ",
            "Q.09 .29 -.73 .071Z",
        ))
        .unwrap_throw())
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

// Use the same origin and tangent behind and in front of the victim.
pub(crate) fn moon_blade() -> J {
    fn init() -> J {
        js(Path2d::new_with_path_string(
            "M-1 -.21 Q-.45 -.08 0 -.11 Q.42 -.12 1 -.34 Q.49 .09 0 .11 Q-.44 .12 -1 -.21Z",
        )
        .unwrap_throw())
    }
    thread_local! { static VALUE: J = init(); }
    VALUE.with(Clone::clone)
}

fn eclipse_cuts(c: J, age: f64, reduced: bool, front: bool) {
    let duration = CONTACT_DURATION;
    if (age < 0.0) || (age >= duration) {
        return;
    }
    ctx(&c).save();
    let open: f64 = if reduced { 0.65 } else { ease(age / 0.105) };
    ctx(&c).set_global_alpha(
        ctx(&c).global_alpha()
            * ((if front && reduced { 0.58 } else { 1.0 })
                * (1.0 - ease(aftermath(age, duration)))),
    );
    for i in 0..2 {
        let i = f64::from(i);
        ctx(&c).save();
        if truth(i) {
            ctx(&c).rotate(PI + 1.03).unwrap_throw();
        }
        let reach: f64 = (0.48 + (0.36 * open)) * (if truth(i) { 0.76 } else { 1.0 });
        ctx(&c)
            .scale(
                reach,
                (if front { 0.24 } else { 0.91 }) * (1.0 - (0.55 * open)),
            )
            .unwrap_throw();
        let ink = js(ctx(&c).create_linear_gradient(-1.0, 0.0, 1.0, 0.0));
        gradient(&ink)
            .add_color_stop(0.0_f32, "#76002400")
            .unwrap_throw();
        gradient(&ink)
            .add_color_stop(
                0.24_f32,
                &text(
                    &(if front {
                        js("#ff394533")
                    } else {
                        js("#ad002c82")
                    }),
                ),
            )
            .unwrap_throw();
        gradient(&ink)
            .add_color_stop(
                0.5_f32,
                &text(&(if front { js("#fffef2") } else { js("#ff1438") })),
            )
            .unwrap_throw();
        gradient(&ink)
            .add_color_stop(
                0.76_f32,
                &text(
                    &(if front {
                        js("#ff394533")
                    } else {
                        js("#ad002c82")
                    }),
                ),
            )
            .unwrap_throw();
        gradient(&ink)
            .add_color_stop(1.0_f32, "#76002400")
            .unwrap_throw();
        ctx(&c).set_fill_style(&ink);
        ctx(&c).fill_with_path_2d(as_path(&moon_blade()));
        ctx(&c).restore();
    }
    ctx(&c).restore();
}

// The wide plates go behind the actors after their contact sockets resolve.
// Keep the smaller cutting edge, sparks and petals in the foreground.
#[derive(Default)]
struct SkillPlates {
    c: J,
    reduced: bool,
    bloom: J,
    tails: J,
    last_time: Cell<f64>,
    crystal: J,
    facet: J,
    glint: J,
    meteor: J,
    sunfire: J,
    backwash: J,
}

impl SkillPlates {
    fn collapse(&self, u: f64, side: f64, floor: f64) {
        if u >= 1.0 {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c).translate(side, floor).unwrap_throw();
        ctx(&self.c).scale(side, 1.0).unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (1.0 - (u * u)));
        // The sheet buckles into a short crown, then spreads along the stone.
        let spread: f64 = ease(u);
        ctx(&self.c).save();
        ctx(&self.c)
            .scale(
                0.42 + spread,
                side.abs() * ((0.24 + sin(PI * u.sqrt())) - (0.19 * u)),
            )
            .unwrap_throw();
        print_cel(
            self.c.clone(),
            self.backwash.clone(),
            js("#139abd"),
            js("#122854"),
            0.018,
        );
        ctx(&self.c).scale(0.88, 0.67).unwrap_throw();
        ctx(&self.c).set_fill_style_str("#92cebf");
        ctx(&self.c).fill_with_path_2d(as_path(&self.backwash));
        ctx(&self.c).restore();
        ctx(&self.c).begin_path();
        ctx(&self.c)
            .ellipse(
                0.12 * spread,
                0.0,
                0.44 * spread,
                0.082 * spread,
                0.0,
                0.12,
                2.84,
            )
            .unwrap_throw();
        ctx(&self.c).set_line_width(0.018 * (1.0 - u));
        ctx(&self.c).set_stroke_style_str("#92cebf");
        ctx(&self.c).stroke();
        for j in 0..5 {
            let j = f64::from(j);
            let dx: f64 = (0.51 * cos(4.0 * j)) + 0.19;
            let lift: f64 = 0.6 + (0.39 * sin(j * 7.0));
            ctx(&self.c).begin_path();
            ctx(&self.c)
                .ellipse(
                    dx * u,
                    ((-lift) * u) * (1.0 - u),
                    0.034 * (1.0 - u),
                    0.012,
                    atan2(lift * ((2.0 * u) - 1.0), dx),
                    0.0,
                    TAU,
                )
                .unwrap_throw();
            ctx(&self.c).set_fill_style_str("#92cebf");
            ctx(&self.c).fill();
        }
        ctx(&self.c).restore();
    }
    fn splash(&self, age: f64, floor: f64, parried: bool) {
        // Thin sheets torn from the barrel. Trace the leading bead and
        // trailing edge along the same parabola as gravity takes over.
        let flight: f64 = f64::min(0.33, 0.26 + (0.06 * floor));
        for i in 0..4 {
            let i = f64::from(i);
            let elapsed: f64 = (age - 0.012) - (i * 0.012);
            let u: f64 = elapsed / flight;
            let width: f64 = if i == 1.0 { -0.67 } else { 0.94 - (0.14 * i) };
            if u >= 1.0 {
                if i < 2.0 {
                    self.collapse((elapsed - flight) / 0.18, width, floor);
                }
                continue;
            }
            if (u <= 0.0) || parried {
                continue;
            }
            let arc: f64 = 1.54 + (0.68 * sin(i * 7.4));
            let y = |t: f64| -> f64 { t * ((arc * (t - 1.0)) + (floor * t)) };
            let tail: f64 = u * u;
            let mid: f64 = (tail + u) * 0.5;
            let bend: f64 = (2.0 * y(mid)) - (0.5 * (y(tail) + y(u)));
            let sheet = js(Path2d::new().unwrap_throw());
            as_path(&sheet).move_to(width * tail, y(tail));
            as_path(&sheet).quadratic_curve_to(
                width * mid,
                bend - (0.095 * sin(PI * u)),
                width * u,
                y(u),
            );
            as_path(&sheet).quadratic_curve_to(width * mid, bend, width * tail, y(tail));
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * clamp((1.0 - u) * 9.0));
            print_cel(
                self.c.clone(),
                sheet.clone(),
                js("#92cebf"),
                js("#008abe"),
                0.019,
            );
            ctx(&self.c).begin_path();
            ctx(&self.c)
                .arc(width * u, y(u), 0.031 * sin(PI * u), 0.0, TAU)
                .unwrap_throw();
            ctx(&self.c).fill();
            // The sheet tears into beads as it folds back toward the lane.
            for j in 1..=3 {
                let j = f64::from(j);
                let t: f64 = u * (1.0 - (j * 0.075));
                let lift: f64 = ((j * 0.18) * t) * (1.0 - t);
                ctx(&self.c).begin_path();
                ctx(&self.c)
                    .ellipse(
                        width * t,
                        y(t) - lift,
                        0.027 - (0.004 * j),
                        0.011,
                        atan2(((2.0 * (arc + floor)) * t) - arc, width),
                        0.0,
                        TAU,
                    )
                    .unwrap_throw();
                ctx(&self.c).fill();
            }
            ctx(&self.c).restore();
        }
    }
    fn shatter(&self, u: f64, seed: f64) {
        let front: f64 = if self.reduced { 0.46 } else { ease(u * 1.16) };
        let size: f64 = (1.0 - (u * u)) * (0.56 + (0.36 * front));
        for i in 0..12 {
            let i = f64::from(i);
            ctx(&self.c).save();
            ctx(&self.c)
                .rotate(((i * PI) / 6.0) + (seed * 0.42))
                .unwrap_throw();
            ctx(&self.c)
                .translate(0.0, (-0.09) - (front * (0.39 + (0.13 * sin(i * 7.0)))))
                .unwrap_throw();
            let h: f64 = size * (if truth(i % 2.0) { 0.42 } else { 0.82 });
            ctx(&self.c).scale(h, h).unwrap_throw();
            print_cel(
                self.c.clone(),
                self.crystal.clone(),
                js("#14baff"),
                js("#101447"),
                0.044,
            );
            ctx(&self.c).set_fill_style_str("#3264c6");
            ctx(&self.c).fill_with_path_2d(as_path(&self.facet));
            ctx(&self.c).set_fill_style_str("#eaffff");
            ctx(&self.c).fill_with_path_2d(as_path(&self.glint));
            if (!self.reduced) && (!truth(i % 2.0)) {
                ctx(&self.c).translate(0.0, -0.52).unwrap_throw();
                ctx(&self.c).rotate(0.73).unwrap_throw();
                ctx(&self.c).scale(0.52, 0.46).unwrap_throw();
                print_cel(
                    self.c.clone(),
                    self.crystal.clone(),
                    js("#bdffff"),
                    js("#275399"),
                    0.046,
                );
                ctx(&self.c).set_fill_style_str("#fff");
                ctx(&self.c).fill_with_path_2d(as_path(&self.glint));
            }
            ctx(&self.c).restore();
        }
    }
    fn starfall(&self, m: J, age: f64) {
        // Match the diagonal and quadratic approach of the existing comet.
        let fall = pow(
            clamp((-age) / f64::max(0.001, scalar(&m, "start") - scalar(&m, "tick"))),
            2.0,
        );
        let dir: f64 = if truth(scalar(&m, "id") % 2.0) {
            -1.0
        } else {
            1.0
        };
        if (!self.reduced) && (age < 0.22) {
            ctx(&self.c).save();
            ctx(&self.c)
                .translate((dir * 1.31) * fall, (-2.4) * fall)
                .unwrap_throw();
            ctx(&self.c).rotate(dir * 0.5).unwrap_throw();
            let core: f64 = 1.0 - clamp(age / 0.22);
            ctx(&self.c).scale(core, core).unwrap_throw();
            print_cel(
                self.c.clone(),
                self.meteor.clone(),
                js("#ff7b0a"),
                js("#3c1235"),
                0.047,
            );
            print_cel(
                self.c.clone(),
                self.sunfire.clone(),
                js("#fffeda"),
                js("#ffda36"),
                0.044,
            );
            ctx(&self.c).restore();
        }
        if age < 0.0 {
            return;
        }
        let r: f64 = if self.reduced {
            0.48
        } else {
            0.26 + (0.89 * ease(age / 0.31))
        };
        if (!self.reduced) && (age < 0.27) {
            ctx(&self.c).save();
            ctx(&self.c)
                .translate(
                    0.0,
                    ({
                        let lhs = get(&get(&m, "before"), "depth");
                        if lhs.is_undefined() || lhs.is_null() {
                            0.0
                        } else {
                            num(&lhs)
                        }
                    } - scalar(&m, "y")),
                )
                .unwrap_throw();
            ctx(&self.c)
                .scale(1.0, crate::stage::pitch())
                .unwrap_throw();
            corona(
                self.c.clone(),
                1.38 * r,
                js("#ff6512"),
                js("#fff694"),
                0.16 * (1.0 - (age / 0.27)),
            );
            ctx(&self.c).restore();
        }
        ctx(&self.c).rotate(-0.15).unwrap_throw();
        ctx(&self.c).scale(1.0, 0.48).unwrap_throw();
        corona(self.c.clone(), r, js("#ff9517"), js("#fffcbb"), 0.102);
        ctx(&self.c).rotate(0.52).unwrap_throw();
        corona(self.c.clone(), r * 0.69, js("#ffe134"), js("#fff"), 0.042);
    }
    fn render(&self, f: J, detail: J) {
        let detail = if detail.is_undefined() {
            1.0
        } else {
            num(&detail)
        };
        if scalar(&f, "t") < self.last_time.get() {
            method(&self.tails, "clear", &[]);
        }
        self.last_time.set(scalar(&f, "t"));
        for entry in items(&self.tails) {
            let tail: J = entry;
            if scalar(&f, "t") >= scalar(&tail, "end") {
                (method(&self.tails, "delete", std::slice::from_ref(&tail))).is_truthy();
            } else if scalar(&f, "t") >= scalar(&tail, "start") {
                method(&tail, "draw", &[get(&f, "t")]);
            }
        }
        if crate::flag(&f, "guardStrength") {
            method(
                &self.bloom,
                "ward",
                &[
                    get(&f, "guardRoot"),
                    get(&f, "t"),
                    js(0.38 * scalar(&f, "guardStrength")),
                ],
            );
        }
        for entry in items(&get(&f, "casts")) {
            let cast: J = entry;
            if scalar(&cast, "kind") != crate::fx::FROST as f64 {
                continue;
            }
            let age = scalar(&f, "t") - scalar(&cast, "start");
            if !(0.0..0.55).contains(&age) {
                continue;
            }
            ctx(&self.c).save();
            let strength = if self.reduced { 0.52 } else { 1.0 };
            ctx(&self.c).set_global_alpha(
                ctx(&self.c).global_alpha() * strength * cold_pulse(age, 0.180, 0.55),
            );
            ctx(&self.c)
                .translate(
                    scalar(&get(&f, "hero"), "x"),
                    scalar(&get(&f, "hero"), "y") - 0.55,
                )
                .unwrap_throw();
            self.shatter(age / 0.55, 0.0);
            ctx(&self.c).restore();
        }
        for entry in items(&get(&f, "marks")) {
            let m: J = entry;
            if crate::flag(&m, "ashTail") && (!self.reduced) {
                method(&self.tails, "add", &[get(&m, "ashTail")]);
            }
            let age = scalar(&f, "t") - scalar(&m, "start");
            if (scalar(&f, "t") < scalar(&m, "tick"))
                || ((age < 0.0) && (scalar(&m, "kind") != (crate::fx::STAR as f64)))
            {
                continue;
            }
            if scalar(&m, "kind") == (crate::fx::TIDE as f64) {
                if ((!crate::flag(&m, "target")) || self.reduced) || (age >= 0.54) {
                    continue;
                }
                let y: f64 = {
                    let lhs = get(&get(&m, "contact"), "y");
                    if lhs.is_undefined() || lhs.is_null() {
                        scalar(&m, "y")
                    } else {
                        num(&lhs)
                    }
                };
                ctx(&self.c).save();
                ctx(&self.c)
                    .translate(
                        {
                            let lhs = get(&get(&m, "contact"), "x");
                            if lhs.is_undefined() || lhs.is_null() {
                                scalar(&m, "x") * scalar(&f, "ratio")
                            } else {
                                num(&lhs)
                            }
                        },
                        y,
                    )
                    .unwrap_throw();
                ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * detail * TIDE_PEAK);
                self.splash(
                    age,
                    ({
                        let lhs = get(&get(&m, "before"), "depth");
                        if lhs.is_undefined() || lhs.is_null() {
                            0.0
                        } else {
                            num(&lhs)
                        }
                    } - y),
                    crate::flag(&m, "parried") || crate::flag(&m, "breaksSeal"),
                );
                ctx(&self.c).restore();
                continue;
            }
            if (age >= 0.38) || crate::flag(&m, "breaksSeal") {
                continue;
            }
            let crate::combat_fx::Weight { moon, overload, .. } = crate::combat_fx::response(&m);
            if (((!moon) && (scalar(&m, "kind") != (crate::fx::BOLT as f64)))
                && (scalar(&m, "kind") != (crate::fx::SHATTER as f64)))
                && (scalar(&m, "kind") != (crate::fx::STAR as f64))
            {
                continue;
            }
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(
                ctx(&self.c).global_alpha()
                    * (((if self.reduced { 0.34 } else { 0.58 }) * clamp((0.38 - age) * 5.0))
                        * mix(1.0, detail, ease(age / 0.15))),
            );
            if scalar(&m, "kind") == (crate::fx::BOLT as f64) {
                ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * cold_contact(age));
                if (age < CONTACT_DURATION) && crate::flag(&m, "target") {
                    chain(self.c.clone(), f.clone(), m.clone(), self.reduced);
                    if !self.reduced {
                        ctx(&self.c)
                            .translate(scalar(&m, "x") * scalar(&f, "ratio"), scalar(&m, "y"))
                            .unwrap_throw();
                        if overload {
                            // Wet targets carry a single cyan front behind the body.
                            corona(
                                self.c.clone(),
                                0.21 + (0.51 * ease(age / 0.15)),
                                js("#22edff"),
                                js("#c6ffff"),
                                0.046,
                            );
                        }
                        spiderweb(self.c.clone(), scalar(&m, "id"), age, overload);
                    }
                }
            } else {
                ctx(&self.c)
                    .translate(
                        {
                            let lhs = get(&get(&m, "contact"), "x");
                            if lhs.is_undefined() || lhs.is_null() {
                                scalar(&m, "x") * scalar(&f, "ratio")
                            } else {
                                num(&lhs)
                            }
                        },
                        {
                            let lhs = get(&get(&m, "contact"), "y");
                            if lhs.is_undefined() || lhs.is_null() {
                                scalar(&m, "y")
                            } else {
                                num(&lhs)
                            }
                        },
                    )
                    .unwrap_throw();
                if moon {
                    ctx(&self.c)
                        .rotate({
                            let lhs = get(&get(&m, "contact"), "angle");
                            if lhs.is_undefined() || lhs.is_null() {
                                strike_angle(scalar(&m, "kind"), false)
                            } else {
                                num(&lhs)
                            }
                        })
                        .unwrap_throw();
                    eclipse_cuts(self.c.clone(), age, self.reduced, false);
                } else if scalar(&m, "kind") == (crate::fx::SHATTER as f64) {
                    ctx(&self.c).set_global_alpha(
                        ctx(&self.c).global_alpha() * cold_pulse(age, 0.065, 0.38),
                    );
                    self.shatter(age / 0.38, scalar(&m, "id"));
                } else {
                    self.starfall(m.clone(), age);
                }
            }
            ctx(&self.c).restore();
        }
    }
}

#[wasm_bindgen(js_name=skillPlates)]
pub fn skill_plates(c: &Context, reduced: bool) -> J {
    let mut instance = SkillPlates::default();
    instance.c = c.clone().into();
    instance.reduced = reduced;
    instance.bloom = blossom(instance.c.clone(), instance.reduced);
    // The scene retires marks at one second. Keep only the last airborne
    // flecks on the same simulation clock behind the rigs.
    instance.tails = construct("Set", &[]);
    instance.last_time = Cell::new(0.0);
    instance.crystal =
        js(Path2d::new_with_path_string("M0 0 L-.17 -.31 .04 -1 .16 -.41Z").unwrap_throw());
    instance.facet = js(Path2d::new_with_path_string("M0 0 L.04 -1 .16 -.41Z").unwrap_throw());
    instance.glint =
        js(Path2d::new_with_path_string("M-.17 -.31 L.04 -1 -.04 -.34 0 0Z").unwrap_throw());
    instance.meteor = js(Path2d::new_with_path_string(concat!(
        "M0 .06 Q-.22 .01 -.17 -.32 L-.13 -.24 -.08 -1.41 -.04 -1.13 0 -3.42 .08 -1.21 ",
        ".17 -1.72 .11 -.49 .2 -.61 Q.17 .01 0 .06Z",
    ))
    .unwrap_throw());
    instance.sunfire = js(Path2d::new_with_path_string(
        "M0 0 Q-.146 -.05 -.092 -.64 L-.051 -.47 0 -2.58 .061 -.67 .12 -.87 Q.12 -.17 0 0Z",
    )
    .unwrap_throw());
    instance.backwash = js(Path2d::new_with_path_string(concat!(
        "M-.42 0 Q-.19 -.008 -.25 -.11 L-.11 -.041 Q-.08 -.12 -.11 -.19 Q-.004 -.14 .04 ",
        "-.047 Q.14 -.16 .28 -.14 Q.13 -.04 .49 0 Q.14 .059 -.09 .019 L-.2 .034Z",
    ))
    .unwrap_throw());
    let state = Rc::new(instance);
    {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: J, arg1: J| instance.render(arg0, arg1)) as Box<dyn Fn(J, J)>,
        )
        .into_js_value()
    }
}

// Composite the complete print once so overlapping foam, rim and ink
// share the same alpha ceiling even where all three cover the same pixel.
#[derive(Default)]
struct TideCrest {
    destination: J,
    c: J,
    reduced: bool,
    draw_in: J,
    spray: J,
    shadow: J,
    current: J,
    light: J,
    bristles: J,
    cap: J,
    hook: J,
    sunlit: J,
    lace: J,
    front: J,
    lip: J,
    drop: J,
    finger: J,
}

const TIDE_TAIL: f64 = 0.320;
pub(crate) const TIDE_DURATION: f64 = 0.586; // 266 ms through the break, then 320 ms of mist.
const TIDE_PEAK: f64 = 0.28;

fn tide_remaining(age: f64) -> f64 {
    clamp((TIDE_DURATION - age) / TIDE_TAIL)
}

fn tide_alpha(age: f64) -> f64 {
    TIDE_PEAK * crate::foes::smooth(age / 0.120) * tide_remaining(age).powi(3)
}

fn tide_width(age: f64, lift: f64) -> f64 {
    (1.1 + lift.min(0.6)) * ease(age / 0.129)
}

fn tide_height(age: f64, lift: f64) -> f64 {
    tide_width(age, lift) * crate::foes::smooth(tide_remaining(age))
}

// Match tide_time through the farthest hit. Brake the foam over 60 ms
// so the wake can dissipate in view instead of travelling offscreen.
pub(crate) fn tide_front(age: f64, edge: f64) -> f64 {
    let coast = (age - 0.327).clamp(0.0, 0.060);
    wave_front(age.min(0.327) + coast * (1.0 - coast / 0.120), edge).max(0.05)
}

impl TideCrest {
    fn phase(&self, age: f64, from: f64, to: f64) -> f64 {
        let t: f64 = clamp((age - from) / (to - from));
        (t * t) * (3.0 - (2.0 * t))
    }
    fn print(&self, path: J, color: J, width: J) {
        let width = if width.is_undefined() {
            0.0
        } else {
            num(&width)
        };
        if truth(width) {
            ctx(&self.c).set_stroke_style_str("#102048");
            ctx(&self.c).set_line_width(width);
            ctx(&self.c).stroke_with_path(as_path(&path));
        }
        ctx(&self.c).set_fill_style(&color);
        ctx(&self.c).fill_with_path_2d(as_path(&path));
    }
    fn render(&self, age: f64, x: f64, lift: f64, speed: J, target: J) -> J {
        let speed = if speed.is_undefined() {
            0.0
        } else {
            num(&speed)
        };
        let opacity = tide_alpha(age);
        if opacity <= 0.0 {
            return J::UNDEFINED;
        }
        // Gather along the road, then lift the current into the barrel.
        let form = crate::foes::smooth(age / 0.120);
        let curl: f64 = self.phase(age, 0.066, 0.139);
        let crash: f64 = self.phase(age, 0.233, 0.319);

        let height = tide_height(age, lift);
        let width = tide_width(age, lift);
        // Work in crest space with a fixed registration point for the lip.
        let layer = ctx(&self.c);
        layer.clear_rect(0., 0., 960., 576.);
        layer.save();
        layer.translate(720., 432.).unwrap_throw();
        layer.scale(240., 240.).unwrap_throw();
        if form < 1.0 {
            let pull: f64 = self.phase(age, 0.0, 0.086);
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (1.0 - form));
            ctx(&self.c)
                .scale(1.15 - (0.39 * pull), 0.58 + (0.88 * pull))
                .unwrap_throw();
            self.print(self.draw_in.clone(), js("#0b81a6"), js(0.019));
            ctx(&self.c).scale(0.91, 0.75).unwrap_throw();
            self.print(self.draw_in.clone(), js("#83cbc2"), J::UNDEFINED);
            ctx(&self.c).restore();
        }
        ctx(&self.c).set_line_join("round");
        ctx(&self.c).save();
        // Widen the undertow as the crown collapses. Pin the lip to x=0
        // and compensate the target window for the horizontal stretch.
        let spread: f64 = (1.0 + (0.13 * curl)) + (0.24 * crash);
        ctx(&self.c).scale(spread, 1.0).unwrap_throw();
        // Open the ink around the shoulders while the lip crosses the target.
        let dx: f64 = if target.is_truthy() {
            ((scalar(&target, "x") + (0.12 * scalar(&target, "size"))) - f64::max(0.05, x))
                / (width * spread)
        } else {
            0.0
        };
        let dy: f64 = if target.is_truthy() {
            ((scalar(&target, "y") - (0.6 * scalar(&target, "size"))) - 0.012) / height
        } else {
            0.0
        };
        let radius: f64 = if target.is_truthy() {
            (0.53 * scalar(&target, "size")) / width
        } else {
            0.0
        };
        let overlap = radius > 0.0 && dx < radius && dx > -1.5 - radius;
        let glass = |color: J, center: J| -> J {
            if !overlap {
                return color.clone();
            }
            let tint = js(ctx(&self.c)
                .create_radial_gradient(dx, dy, 0.38 * radius, dx, dy, radius)
                .unwrap_throw());
            gradient(&tint)
                .add_color_stop(0.0_f32, &text(&center))
                .unwrap_throw();
            gradient(&tint)
                .add_color_stop(1.0_f32, &text(&color))
                .unwrap_throw();
            tint.clone()
        };
        self.print(
            self.shadow.clone(),
            glass(js("#171a55f5"), js("#16366840")),
            js(0.017),
        );
        self.print(
            self.current.clone(),
            glass(js("#057e99"), js("#068ca83d")),
            J::UNDEFINED,
        );
        // Light penetrates the thin curl, then falls off through the deep base.
        // Leave the existing transparent window over a target's shoulders.
        ctx(&self.c).save();
        ctx(&self.c).clip_with_path_2d(as_path(&self.shadow));
        let body = js(ctx(&self.c).create_linear_gradient(-0.33, -0.98, -0.48, 0.0));
        gradient(&body)
            .add_color_stop(0.0_f32, "#98d4c6ca")
            .unwrap_throw();
        gradient(&body)
            .add_color_stop(0.28_f32, "#35aa98a8")
            .unwrap_throw();
        gradient(&body)
            .add_color_stop(0.51_f32, "#046e9187")
            .unwrap_throw();
        gradient(&body)
            .add_color_stop(0.79_f32, "#2319569c")
            .unwrap_throw();
        gradient(&body)
            .add_color_stop(1.0_f32, "#080e36bd")
            .unwrap_throw();
        if overlap {
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * 0.36);
        }
        ctx(&self.c).set_fill_style(&body);
        ctx(&self.c).fill_rect(-1.5, -1.1, 1.6, 1.2);
        let barrel = js(ctx(&self.c)
            .create_radial_gradient(-0.11, -0.55, 0.11, -0.11, -0.55, 0.66)
            .unwrap_throw());
        gradient(&barrel)
            .add_color_stop(0.0_f32, "#070e44ec")
            .unwrap_throw();
        gradient(&barrel)
            .add_color_stop(0.32_f32, "#142064b3")
            .unwrap_throw();
        gradient(&barrel)
            .add_color_stop(0.56_f32, "#00bfa971")
            .unwrap_throw();
        gradient(&barrel)
            .add_color_stop(1.0_f32, "#006aba00")
            .unwrap_throw();
        self.print(self.shadow.clone(), barrel.clone(), J::UNDEFINED);
        self.print(
            lookup(&self.bristles, js(0.0)),
            js("#110d4591"),
            J::UNDEFINED,
        );
        self.print(
            lookup(&self.bristles, js(1.0)),
            js("#5abdaa95"),
            J::UNDEFINED,
        );
        ctx(&self.c)
            .translate(0.056 * curl, (0.12 * crash) - (0.08 * curl))
            .unwrap_throw();
        self.print(
            lookup(&self.bristles, js(2.0)),
            js("#98d4c699"),
            J::UNDEFINED,
        );
        self.print(self.light.clone(), js("#98d4c678"), J::UNDEFINED);
        ctx(&self.c).restore();
        self.print(
            self.light.clone(),
            glass(js("#499fa6"), js("#499fa63d")),
            J::UNDEFINED,
        );
        self.print(
            self.front.clone(),
            glass(js("#2aadb2"), js("#2aadb253")),
            js(0.016),
        );
        self.print(
            self.lip.clone(),
            glass(js("#98d4c6"), js("#98d4c673")),
            J::UNDEFINED,
        );
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * self.phase(age, 0.055, 0.108));
        ctx(&self.c).translate(-0.46, -0.83).unwrap_throw();
        ctx(&self.c)
            .rotate(((-0.14) * sin(PI * curl)) + (0.29 * crash))
            .unwrap_throw();
        ctx(&self.c)
            .scale(
                0.81 + (0.24 * curl),
                (1.0 + (0.095 * curl)) - (0.27 * crash),
            )
            .unwrap_throw();
        ctx(&self.c).translate(0.46, 0.83).unwrap_throw();
        self.print(
            self.cap.clone(),
            glass(js("#74bdb5"), js("#27779599")),
            js(0.014),
        );
        ctx(&self.c).save();
        ctx(&self.c).clip_with_path_2d(as_path(&self.cap));
        let foam = js(ctx(&self.c).create_linear_gradient(-0.38, -1.06, -0.29, -0.65));
        gradient(&foam)
            .add_color_stop(0.0_f32, "#7cbfb1")
            .unwrap_throw();
        gradient(&foam)
            .add_color_stop(0.29_f32, "#98d4c6")
            .unwrap_throw();
        gradient(&foam)
            .add_color_stop(0.6_f32, "#98d4c6b0")
            .unwrap_throw();
        gradient(&foam)
            .add_color_stop(1.0_f32, "#408ebbbd")
            .unwrap_throw();
        if overlap {
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * 0.51);
        }
        self.print(self.cap.clone(), foam.clone(), J::UNDEFINED);
        ctx(&self.c).restore();
        self.print(
            self.hook.clone(),
            glass(js("#399ea4"), js("#399ea480")),
            J::UNDEFINED,
        );
        self.print(
            self.lace.clone(),
            glass(js("#169db8"), js("#169db891")),
            J::UNDEFINED,
        );
        self.print(
            self.sunlit.clone(),
            glass(js("#98d4c6"), js("#98d4c68a")),
            J::UNDEFINED,
        );
        // Expose pockets of blue through the foam as the crown starts to tear.
        if crash > 0.0 {
            ctx(&self.c).save();
            ctx(&self.c).clip_with_path_2d(as_path(&self.cap));
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * crash);
            ctx(&self.c).translate(-0.025, 0.039 * crash).unwrap_throw();
            ctx(&self.c).scale(1.08, 0.97).unwrap_throw();
            self.print(self.lace.clone(), js("#0e598b"), J::UNDEFINED);
            ctx(&self.c).restore();
        }
        if overlap {
            // Retain a narrow seafoam rim on the fingers inside the window.
            ctx(&self.c).save();
            ctx(&self.c).clip_with_path_2d(as_path(&self.cap));
            ctx(&self.c).set_line_width(0.023);
            ctx(&self.c).set_stroke_style(&glass(js("#98d4c600"), js("#98d4c6")));
            ctx(&self.c).stroke_with_path(as_path(&self.cap));
            ctx(&self.c).restore();
        }
        // Shed paired beads throughout the rise. The small bead lags its
        // parent, and both follow the cap's rotation as the lip turns over.
        if !self.reduced {
            for i in 0..9 {
                let i = f64::from(i);
                let u: f64 = ((age - 0.074) - (0.017 * i)) / (0.097 + (0.021 * sin(i * 7.0)));
                if (u <= 0.0) || (u >= 1.0) {
                    continue;
                }
                let dx: f64 = 0.13 + (0.14 * cos(i * 5.0));
                let h: f64 = 0.66 + (0.23 * sin(i * 9.0));
                let size: f64 = (0.54 + (0.21 * cos(i * 11.0))) * sin(PI * u);
                ctx(&self.c).save();
                ctx(&self.c)
                    .translate(
                        ((-0.14) - (0.14 * (i % 3.0))) + (dx * u),
                        ((-1.016) - ((h * u) * (1.0 - u))) + ((0.19 * u) * u),
                    )
                    .unwrap_throw();
                ctx(&self.c)
                    .rotate(atan2((h * ((2.0 * u) - 1.0)) + (0.38 * u), dx))
                    .unwrap_throw();
                ctx(&self.c).scale(size, size).unwrap_throw();
                self.print(self.drop.clone(), js("#98d4c6"), js(0.017));
                ctx(&self.c)
                    .translate(-0.083, 0.026 * sin(i))
                    .unwrap_throw();
                ctx(&self.c).scale(0.47, 0.58).unwrap_throw();
                self.print(self.drop.clone(), js("#98d4c6"), js(0.019));
                ctx(&self.c).restore();
            }
        }
        ctx(&self.c).restore();
        // Fast beads clear the lip before impact. Each breaks away with a
        // smaller satellite, then curls down as the advancing front catches up.
        if ((!self.reduced) && (curl > 0.0)) && (crash < 1.0) {
            for i in 0..15 {
                let i = f64::from(i);
                let u: f64 = ((age - 0.082) - (i * 0.011)) / (0.081 + (0.02 * sin(i * 5.0)));
                if (u <= 0.0) || (u >= 1.0) {
                    continue;
                }
                let reach: f64 = 0.28 + (0.13 * cos(i * 7.0));
                let lift: f64 = 0.45 + (0.27 * sin(i * 9.0));
                let size: f64 = (0.89 + (0.34 * cos(i * 4.0))) * sin(PI * u);
                ctx(&self.c).save();
                ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (curl * (1.0 - crash)));
                ctx(&self.c)
                    .translate(
                        (-0.03) + ((reach * u) * (2.0 - (1.24 * u))),
                        (((-0.83) + (0.095 * (i % 4.0))) - ((lift * u) * (1.0 - u)))
                            + ((0.35 * u) * u),
                    )
                    .unwrap_throw();
                ctx(&self.c)
                    .rotate(atan2(
                        (lift * ((2.0 * u) - 1.0)) + (0.7 * u),
                        reach * (2.0 - (2.48 * u)),
                    ))
                    .unwrap_throw();
                ctx(&self.c).scale(size, size).unwrap_throw();
                self.print(
                    self.drop.clone(),
                    if truth(i % 3.0) {
                        js("#71b9b5")
                    } else {
                        js("#98d4c6")
                    },
                    js(0.011),
                );
                ctx(&self.c)
                    .translate(-0.077, 0.031 * cos(i))
                    .unwrap_throw();
                ctx(&self.c).scale(0.46, 0.55).unwrap_throw();
                self.print(self.drop.clone(), js("#98d4c6"), J::UNDEFINED);
                ctx(&self.c).restore();
            }
        }
        // Stagger the foam fingers so the crest folds over itself. The
        // falling prongs separate into spray instead of recycling at the lip.
        if crash > 0.0 {
            for i in 0..4 {
                let i = f64::from(i);
                let fall: f64 = self.phase(age, 0.233 + (i * 0.009), 0.302 + (i * 0.009));
                if !truth(fall) {
                    continue;
                }
                ctx(&self.c).save();
                ctx(&self.c)
                    .translate(
                        ((-0.085) - (i * 0.108)) + ((0.16 + (0.053 * sin(i * 5.0))) * fall),
                        ((-0.86) + (i * 0.039)) + (((0.53 + (0.09 * cos(i * 4.0))) * fall) * fall),
                    )
                    .unwrap_throw();
                ctx(&self.c)
                    .rotate((0.44 + (0.81 * fall)) - (0.29 * i))
                    .unwrap_throw();
                ctx(&self.c)
                    .scale(
                        (1.5 + (0.32 * cos(i * 3.0))) * fall,
                        fall * (1.62 - (0.61 * fall)),
                    )
                    .unwrap_throw();
                self.print(
                    self.finger.clone(),
                    if i == 1.0 {
                        js("#71b9b5")
                    } else {
                        js("#98d4c6")
                    },
                    js(0.014),
                );
                ctx(&self.c).restore();
            }
        }
        // A smaller crest peels away from the foot of the first.
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (curl * (1.0 - crash)));
        ctx(&self.c)
            .translate((-0.52) - (0.18 * crash), 0.015)
            .unwrap_throw();
        ctx(&self.c)
            .scale(0.53, (0.19 + (0.19 * curl)) - (0.15 * crash))
            .unwrap_throw();
        self.print(self.cap.clone(), js("#98d4c6"), js(0.023));
        self.print(self.hook.clone(), js("#168cac"), J::UNDEFINED);
        ctx(&self.c).restore();
        // The breaking fan loses speed at release. Keep it on screen as
        // the simulated wave front passes the last possible target.
        if ((!self.reduced) && (crash > 0.0)) && (age < 0.348) {
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(
                ctx(&self.c).global_alpha()
                    * (self.phase(age, 0.233, 0.262) * (1.0 - self.phase(age, 0.291, 0.348))),
            );
            ctx(&self.c)
                .translate(
                    (-0.18) - (((0.65 * speed) * (age - 0.233)) / width),
                    (-0.79) + (0.41 * crash),
                )
                .unwrap_throw();
            for i in 0..7 {
                let i = f64::from(i);
                ctx(&self.c).save();
                ctx(&self.c)
                    .rotate(((-0.72) + (i * 0.286)) + (crash * 0.49))
                    .unwrap_throw();
                let reach: f64 = crash * (0.58 + (0.17 * cos(i * 9.0)));
                ctx(&self.c).translate(reach, 0.0).unwrap_throw();
                ctx(&self.c)
                    .scale(0.48 + reach, 1.0 - (0.37 * crash))
                    .unwrap_throw();
                self.print(
                    self.spray.clone(),
                    if truth(i % 2.0) {
                        js("#71b9b5")
                    } else {
                        js("#98d4c6")
                    },
                    js(0.011),
                );
                ctx(&self.c).restore();
            }
            ctx(&self.c).restore();
        }
        if age > 0.3 {
            let fade: f64 = self.phase(age, 0.3, TIDE_DURATION);
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (0.27 * sin(PI * fade)));
            ctx(&self.c)
                .translate(
                    (-0.45) - ((speed * (age - 0.27).min(0.065)) / width),
                    (-0.09) - (0.12 * fade),
                )
                .unwrap_throw();
            ctx(&self.c)
                .scale(1.15 + fade, 0.45 + (0.37 * fade))
                .unwrap_throw();
            self.print(self.draw_in.clone(), js("#98d4c6"), J::UNDEFINED);
            ctx(&self.c).restore();
        }
        if (!self.reduced) && (crash > 0.0) {
            for i in 0..12 {
                let i = f64::from(i);
                // Dissipation stays in the wake. Shed most of the front's
                // horizontal speed at launch, then fall under gravity.
                let launch: f64 = 0.234 + (0.005 * i);
                let dt: f64 = age - launch;
                let f: f64 = dt / (0.153 + (0.009 * cos(i * 7.0)));
                if (f <= 0.0) || (f >= 1.0) {
                    continue;
                }
                let dx: f64 = 0.18 + (0.48 * cos(i * 7.0));
                let h: f64 = 0.74 + (0.59 * sin(i * 13.0));
                let size: f64 = (self.phase(f, 0.0, 0.14) * (1.0 - (f * f)))
                    * (if truth(i % 3.0) { 1.12 } else { 1.81 });
                ctx(&self.c).save();
                ctx(&self.c).set_global_alpha(
                    ctx(&self.c).global_alpha() * (1.0 - self.phase(f, 0.52, 1.0)),
                );
                ctx(&self.c)
                    .translate(
                        (((-0.12) - (0.075 * (i % 3.0))) + (dx * f))
                            - (((0.89 * speed) * dt.min(0.065)) / width),
                        (((-0.88) + (0.14 * (i % 3.0))) - ((h * f) * (1.0 - f))) + ((0.67 * f) * f),
                    )
                    .unwrap_throw();
                ctx(&self.c)
                    .rotate(atan2((((2.0 * f) - 1.0) * h) + (1.34 * f), dx))
                    .unwrap_throw();
                ctx(&self.c).scale(size, size).unwrap_throw();
                self.print(
                    self.drop.clone(),
                    if truth(i % 3.0) {
                        js("#71b9b5")
                    } else {
                        js("#98d4c6")
                    },
                    js(0.01),
                );
                ctx(&self.c).restore();
            }
        }
        ctx(&self.c).restore();
        let dest = ctx(&self.destination);
        dest.save();
        // Lighten keeps the ink from darkening bright scenery before the
        // foam passes. Limit the entire layer, including the palest #98d4c6.
        dest.set_global_composite_operation("lighten")
            .unwrap_throw();
        dest.set_global_alpha(dest.global_alpha() * opacity);
        stretch(
            dest,
            &image(layer),
            x.max(0.05) - 3.0 * width,
            0.012 - 1.8 * height,
            4.0 * width,
            2.4 * height,
        );
        dest.restore();
        {
            let record = object();
            put(&record, "x", js(f64::max(0.05, x) - (0.14 * width)));
            put(&record, "y", js((-(0.49 - (0.26 * crash))) * height));
            put(
                &record,
                "power",
                js((if self.reduced { 0.54 } else { 1.0 }) * opacity),
            );
            record
        }
    }
}

#[wasm_bindgen(js_name=tideCrest)]
pub fn tide_crest(c: &Context, reduced: bool) -> J {
    let mut instance = TideCrest::default();
    instance.destination = c.clone().into();
    instance.c = surface(960., 576.).into();
    instance.reduced = reduced;
    instance.draw_in = js(Path2d::new_with_path_string(concat!(
        "M-1.08 -.04 Q-.62 -.038 -.12 -.18 L-.24 -.12 .08 -.155 Q-.18 -.015 -.72 -.018 ",
        "L-.56 -.052Z M-.82 -.094 Q-.39 -.19 -.23 -.177 Q-.49 -.109 -.82 -.094Z",
    ))
    .unwrap_throw());
    instance.spray = js(Path2d::new_with_path_string(
        "M0 0 L-.18 -.037 -.126 -.009 -.32 .017 -.106 .025Z",
    )
    .unwrap_throw());
    instance.shadow = js(Path2d::new_with_path_string(concat!(
        "M-1.5 0 Q-.84 -.055 -.57 -.68 Q-.42 -1.08 -.14 -.97 C-.43 -.96 -.38 -.56 -.04 ",
        "-.53 Q-.39 -.32 -.035 0 L-.41 -.035 -.3 -.074 Q-.6 -.006 -.84 -.034 L-.7 -.069Z",
    ))
    .unwrap_throw());
    instance.current = js(Path2d::new_with_path_string(concat!(
        "M-1.37 -.017 Q-.83 -.08 -.56 -.69 Q-.43 -1.01 -.19 -.965 C-.47 -.86 -.41 -.55 ",
        "-.13 -.533 Q-.49 -.48 -.48 -.676 Q-.6 -.22 -1.04 -.094 Q-.64 -.16 -.43 -.5 Q-.58 ",
        "-.11 -1.37 -.017Z M-.77 -.058 Q-.41 -.18 -.35 -.47 Q-.29 -.26 -.14 -.063 Q-.35 ",
        "-.17 -.34 -.287 Q-.42 -.098 -.77 -.058Z",
    ))
    .unwrap_throw());
    instance.light = js(Path2d::new_with_path_string(concat!(
        "M-1.16 -.055 Q-.71 -.24 -.51 -.74 Q-.62 -.2 -1.16 -.055Z M-.85 -.071 Q-.5 -.22 ",
        "-.45 -.43 Q-.44 -.21 -.85 -.071Z M-.51 -.55 Q-.46 -.9 -.27 -.91 Q-.41 -.82 -.41 ",
        "-.665 L-.444 -.735Z M-.34 -.427 Q-.255 -.2 -.12 -.05 Q-.33 -.17 -.34 -.427Z",
    ))
    .unwrap_throw());
    // Taper the bristles along the swell. Broken ends let the darker
    // underpainting show through between the long ribbons of current.
    instance.bristles = array(&[
        js(Path2d::new().unwrap_throw()),
        js(Path2d::new().unwrap_throw()),
        js(Path2d::new().unwrap_throw()),
    ]);
    for i in 0..24 {
        let i = f64::from(i);
        let u: f64 = i / 23.0;
        let path: J = lookup(&instance.bristles, js(i % 3.0));
        let x: f64 = ((-1.34) + (0.99 * u)) + (0.073 * sin(i * 7.0));
        let y: f64 = (-0.015) - (0.078 * pow(sin(i * 4.0), 2.0));
        let tip: f64 = (-0.57) + (u * 0.34);
        let h: f64 = ((-0.71) + (0.42 * u)) + (0.13 * cos(i * 8.0));
        let w: f64 = 0.009 + (0.024 * pow(sin(i * 9.0), 2.0));
        as_path(&path).move_to(x, y);
        as_path(&path).quadratic_curve_to(tip - 0.046, y - 0.12, tip, h);
        as_path(&path).quadratic_curve_to((tip - 0.046) + w, (y - 0.12) + w, x, y);
    }
    // Break the crest into hooked fingers with negative space between tips.
    instance.cap = js(Path2d::new_with_path_string(concat!(
        "M-1.22 -.048 Q-.78 -.21 -.627 -.654 Q-.61 -.74 -.68 -.71 Q-.63 -.81 -.546 -.783 ",
        "Q-.54 -.86 -.612 -.846 Q-.56 -.935 -.459 -.908 Q-.47 -.968 -.52 -.968 Q-.436 ",
        "-1.04 -.352 -1.004 C-.22 -1.12 -.014 -1.045 0 -.804 Q-.06 -.903 -.117 -.879 ",
        "Q-.049 -.843 -.087 -.767 Q-.135 -.853 -.195 -.805 C-.118 -.793 -.157 -.672 -.21 ",
        "-.709 Q-.167 -.756 -.239 -.773 Q-.288 -.746 -.265 -.662 Q-.34 -.693 -.318 -.794 ",
        "Q-.407 -.757 -.399 -.627 Q-.44 -.662 -.442 -.705 Q-.544 -.554 -.584 -.413 L-.575 ",
        "-.52 Q-.78 -.13 -1.22 -.048Z",
    ))
    .unwrap_throw());
    instance.hook = js(Path2d::new_with_path_string(concat!(
        "M-.508 -.74 C-.42 -.997 -.192 -1.067 -.1 -.946 Q-.24 -1.002 -.34 -.888 L-.279 ",
        "-.906 Q-.399 -.872 -.508 -.74Z",
    ))
    .unwrap_throw());
    instance.sunlit = js(Path2d::new_with_path_string(concat!(
        "M-.606 -.766Q-.55 -.82 -.516 -.763L-.56 -.778Z M-.567 -.868Q-.518 -.93 -.448 ",
        "-.888Q-.51 -.9 -.567 -.868Z M-.48 -.969Q-.427 -1.027 -.35 -.99Q-.414 -.993 -.48 ",
        "-.969Z M-.344 -1.002C-.227 -1.103 -.057 -1.044 -.031 -.92Q-.112 -1.029 -.202 ",
        "-1.014L-.154 -1.04Q-.236 -1.047 -.344 -1.002Z M-.418 -.817Q-.317 -.965 -.132 ",
        "-.938Q-.272 -.924 -.418 -.817Z",
    ))
    .unwrap_throw());
    // The web of foam thins into little blue pockets, stretched along the
    // curl. Keep the lip at x=0 so the white edge arrives on the damage tick.
    instance.lace = js(Path2d::new_with_path_string(concat!(
        "M-.624 -.709 Q-.583 -.77 -.546 -.73 Q-.601 -.747 -.624 -.709Z M-.557 -.844 ",
        "Q-.482 -.891 -.48 -.847 Q-.497 -.819 -.557 -.844Z M-.44 -.945 Q-.381 -1.014 ",
        "-.302 -.984 Q-.396 -.976 -.44 -.945Z M-.238 -1.016 Q-.163 -1.049 -.12 -.981 ",
        "Q-.193 -1.022 -.238 -1.016Z M-.321 -.819 C-.333 -.858 -.254 -.883 -.219 -.852 ",
        "Q-.274 -.857 -.321 -.819Z M-.523 -.623 Q-.522 -.689 -.481 -.697 Q-.493 -.652 ",
        "-.523 -.623Z",
    ))
    .unwrap_throw());
    instance.front = js(Path2d::new_with_path_string(concat!(
        "M0 -.54 Q-.31 -.302 0 0 L-.178 -.028 -.118 -.046 Q-.254 -.131 -.24 -.277 L-.206 ",
        "-.232 Q-.234 -.417 0 -.54Z",
    ))
    .unwrap_throw());
    instance.lip = js(Path2d::new_with_path_string(concat!(
        "M0 -.54 Q-.292 -.308 0 0 Q-.132 -.055 -.159 -.207 L-.17 -.159 Q-.222 -.319 -.141 ",
        "-.401 L-.166 -.332 Q-.13 -.456 0 -.54Z",
    ))
    .unwrap_throw());
    instance.drop = js(Path2d::new_with_path_string(
        "M-.044 0 Q.018 -.039 .018 0 Q.016 .026 -.044 0Z",
    )
    .unwrap_throw());
    instance.finger = js(Path2d::new_with_path_string(
        "M0 -.034 Q.14 -.055 .145 .082 Q.12 .052 .094 .058 Q.112 .086 .08 .115 Q.087 .037 0 .034Z",
    )
    .unwrap_throw());
    let state = Rc::new(instance);
    {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: f64, arg1: f64, arg2: f64, arg3: J, arg4: J| {
                instance.render(arg0, arg1, arg2, arg3, arg4)
            }) as Box<dyn Fn(f64, f64, f64, J, J) -> J>,
        )
        .into_js_value()
    }
}

// The scene retires casts at .8s and tracks live wounds on moving actors.
// Stamp once in road coordinates so neither can move or erase a print.
#[derive(Default)]
struct Battlefield {
    c: J,
    reduced: bool,
    dash_pass: J,
    bounce: J,
    prints: J,
    slots: J,
    dust: J,
    rock: J,
    corners: J,
    block: J,
    facet: J,
    cleft: J,
    rim: J,
    spark: J,
    prism: J,
    glint: J,
    seen: RefCell<J>,
    stage: Cell<f64>,
    time: Cell<f64>,
    scroll: Cell<f64>,
    seal_end: Cell<f64>,
}

impl Battlefield {
    fn stamp(&self, kind: f64, start: f64, life: f64, x: f64, y: f64, radius: f64, seed: J) {
        let seed = if seed.is_undefined() { 0.0 } else { num(&seed) };
        if (start + life) <= self.time.get() {
            return;
        }
        let mut slot: J = lookup(&self.slots, js(0.0));
        for entry in items(&self.slots) {
            let s: J = entry;
            if scalar(&s, "end") <= self.time.get() {
                slot = s.clone();
                break;
            }
            if scalar(&s, "end") < scalar(&slot, "end") {
                slot = s.clone();
            }
        }
        put(&slot, "print", J::UNDEFINED);
        put(&slot, "kind", kind);
        put(&slot, "x", self.scroll.get() + x);
        put(&slot, "y", y);
        put(&slot, "start", start);
        put(&slot, "end", start + life);
        put(&slot, "radius", radius);
        put(&slot, "seed", seed);
        put(&slot, "strength", 1.0);
    }
    fn collect(&self, f: J) {
        for entry in items(&get(&f, "casts")) {
            let a: J = entry;
            if (method(&self.seen.borrow().clone(), "has", std::slice::from_ref(&a))).is_truthy() {
                continue;
            }
            let age: f64 = self.time.get() - scalar(&a, "start");
            if age
                < (if scalar(&a, "kind") == (crate::fx::DASH as f64) {
                    0.246
                } else {
                    0.15
                })
            {
                continue;
            }
            method(&self.seen.borrow().clone(), "add", std::slice::from_ref(&a));
            if scalar(&a, "kind") == (crate::fx::DASH as f64) {
                // Only the braking sole gouges the road. Leave the vault clear.
                let heel: f64 =
                    scalar(&a, "end") + num(&invoke(&self.dash_pass, &[f.clone(), a.clone()]));
                self.stamp(
                    crate::fx::DASH as f64,
                    scalar(&a, "start") + 0.246,
                    1.8,
                    heel + 0.24,
                    0.012,
                    0.63,
                    js(scalar(&a, "start") * (crate::FPS as f64)),
                );
            } else if scalar(&a, "kind") == (crate::fx::BLOOM as f64) {
                self.stamp(
                    crate::fx::BLOOM as f64,
                    scalar(&a, "start") + 0.15,
                    1.15,
                    0.0,
                    0.045,
                    1.08,
                    J::UNDEFINED,
                );
            } else {
                if scalar(&a, "kind") == (crate::fx::FROST as f64) {
                    self.stamp(
                        scalar(&a, "kind"),
                        scalar(&a, "start") + 0.15,
                        1.1,
                        0.57,
                        0.04,
                        1.42,
                        J::UNDEFINED,
                    );
                } else {
                    if (scalar(&a, "kind") == (crate::fx::STORM as f64))
                        && (!items(&get(&f, "marks")).any(|item| {
                            let m: J = item;
                            (scalar(&m, "tick") == scalar(&a, "start"))
                                && (scalar(&m, "kind") == (crate::fx::STAR as f64))
                        }))
                    {
                        self.stamp(
                            crate::fx::STAR as f64,
                            scalar(&a, "start") + 0.15,
                            1.1,
                            0.76,
                            0.0,
                            0.85,
                            J::UNDEFINED,
                        );
                    }
                }
            }
        }
        // Only a wound leaves a Blood Moon cross. The other fields also
        // imprint the stone when their area of effect collapses.
        let remaining: f64 = {
            let lhs = scalar(&get(&f, "s"), "frost");
            if !truth(lhs) {
                scalar(&get(&f, "s"), "storm")
            } else {
                lhs
            }
        };
        if (truth(remaining) && (remaining <= 7.0))
            && (self.seal_end.get() != (scalar(&get(&f, "s"), "tick") + remaining))
        {
            self.seal_end.set(scalar(&get(&f, "s"), "tick") + remaining);
            let kind: f64 = if (get(&get(&f, "s"), "frost")).is_truthy() {
                crate::fx::FROST as f64
            } else {
                crate::fx::STAR as f64
            };
            self.stamp(
                kind,
                (self.seal_end.get() - 7.0) / (crate::FPS as f64),
                1.04,
                0.54,
                0.04,
                if kind == (crate::fx::STAR as f64) {
                    0.75
                } else {
                    1.24
                },
                J::UNDEFINED,
            );
        }
        for entry in items(&get(&f, "marks")) {
            let m: J = entry;
            if ((!crate::flag(&m, "target")) || (self.time.get() < scalar(&m, "start")))
                || (method(&self.seen.borrow().clone(), "has", std::slice::from_ref(&m)))
                    .is_truthy()
            {
                continue;
            }
            let crate::combat_fx::Weight { slam, moon, .. } = crate::combat_fx::response(&m);
            // Give the club its compression frames to find the lowest socket.
            if slam && ((self.time.get() - scalar(&m, "start")) < 0.085) {
                continue;
            }
            if moon && ((self.time.get() - scalar(&m, "start")) < 0.054) {
                continue;
            }
            method(&self.seen.borrow().clone(), "add", std::slice::from_ref(&m));
            let x = scalar(&m, "x") * scalar(&f, "ratio");
            let y: f64 = {
                let lhs = get(&get(&m, "before"), "depth");
                if lhs.is_undefined() || lhs.is_null() {
                    0.0
                } else {
                    num(&lhs)
                }
            };
            // A keeper can take several strikes while the previous scar is live.
            let seed: f64 = ((round(scalar(&m, "tick") * (crate::FPS as f64)) * 997.0)
                + (scalar(&m, "id") * 31.0))
                + scalar(&m, "order");
            if slam {
                self.stamp(
                    crate::fx::HIT as f64,
                    scalar(&m, "start"),
                    2.2,
                    {
                        let lhs = get(&get(&m, "slam"), "x");
                        if lhs.is_undefined() || lhs.is_null() {
                            0.19
                        } else {
                            num(&lhs)
                        }
                    },
                    f64::max(
                        -0.06,
                        f64::min(0.04, {
                            let lhs = get(&get(&m, "slam"), "y");
                            if lhs.is_undefined() || lhs.is_null() {
                                0.0
                            } else {
                                num(&lhs)
                            }
                        }),
                    ),
                    if scalar(&m, "target") == 6.0 {
                        1.38
                    } else {
                        0.95
                    },
                    js(seed),
                );
            } else if scalar(&m, "kind") == (crate::fx::TIDE as f64) {
                self.stamp(
                    crate::fx::TIDE as f64,
                    scalar(&m, "start"),
                    2.15,
                    x,
                    y,
                    1.18,
                    get(&m, "id"),
                );
            } else {
                if scalar(&m, "kind") == (crate::fx::BOLT as f64) {
                    self.stamp(
                        crate::fx::BOLT as f64,
                        scalar(&m, "start"),
                        2.0,
                        x,
                        y,
                        if (get(&get(&m, "held"), "soaked")).is_truthy() {
                            1.2
                        } else {
                            0.97
                        },
                        js(seed),
                    );
                } else {
                    if (scalar(&m, "kind") == (crate::fx::SHATTER as f64))
                        || (scalar(&m, "kind") == (crate::fx::STAR as f64))
                    {
                        self.stamp(
                            if scalar(&m, "kind") == (crate::fx::STAR as f64) {
                                crate::fx::STAR as f64
                            } else {
                                crate::fx::FROST as f64
                            },
                            scalar(&m, "start"),
                            1.08,
                            x,
                            y,
                            0.84,
                            get(&m, "id"),
                        );
                    } else {
                        if moon {
                            self.stamp(
                                crate::fx::FURY as f64,
                                scalar(&m, "start") + 0.054,
                                1.31,
                                {
                                    let lhs = get(&get(&m, "contact"), "x");
                                    if lhs.is_undefined() || lhs.is_null() {
                                        x
                                    } else {
                                        num(&lhs)
                                    }
                                },
                                y,
                                0.69,
                                js(seed),
                            );
                        }
                    }
                }
            }
        }
    }
    fn ejecta(&self, age: f64, seed: f64, slam: bool) {
        let front: f64 = ease(age / 0.71);
        for i in 0..12 {
            let i = f64::from(i);
            let a: f64 = (i * 2.4) + seed;
            // The long throws follow the downswing. Short chips kick back.
            let dx: f64 = if slam {
                (if truth(i % 4.0) { -1.0 } else { 0.54 }) * (0.79 + (0.28 * cos(a)))
            } else {
                cos(a)
            };
            let dy: f64 = (crate::stage::pitch() * sin(a)) * (if slam { 0.69 } else { 1.0 });
            if (age < 0.78) && ((i % 2.0) == 0.0) {
                ctx(&self.c).save();
                ctx(&self.c).set_global_alpha(
                    ctx(&self.c).global_alpha()
                        * ((if slam { 0.52 } else { 0.48 }) * (1.0 - (age / 0.78))),
                );
                ctx(&self.c)
                    .translate((dx * front) * 0.77, (dy * front) * 0.77)
                    .unwrap_throw();
                ctx(&self.c)
                    .scale(
                        (if dx > 0.0 { 1.0 } else { -1.0 })
                            * (0.14 + ((if slam { 0.49 } else { 0.28 }) * front)),
                        (if slam { 0.24 + (0.051 * cos(a)) } else { 0.19 })
                            * sin((PI * age) / 0.78),
                    )
                    .unwrap_throw();
                ctx(&self.c).set_fill_style(
                    &(if truth(i % 4.0) {
                        js("#ffe0ae")
                    } else {
                        js("#c38b6f")
                    }),
                );
                ctx(&self.c).fill_with_path_2d(as_path(&self.dust));
                ctx(&self.c).restore();
            }
            ctx(&self.c).save();
            let u: f64 = if slam {
                f64::max(0.0, (age - 0.085) - (0.008 * i)) / (0.35 + (0.09 * cos(7.0 * a)))
            } else {
                age / (0.37 + (0.09 * cos(7.0 * a)))
            };
            if slam {
                ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * ease(u * 6.0));
                // Three parabolic hops. Halving flight time quarters the apex.
                let hop: f64 = if u < 1.0 {
                    u
                } else if u < 1.5 {
                    u - 1.0
                } else {
                    u - 1.5
                };
                let span: f64 = if u < 1.0 {
                    1.0
                } else if u < 1.5 {
                    0.5
                } else {
                    0.25
                };
                let h: f64 = f64::max(0.0, hop * (span - hop)) * (0.92 + (0.46 * sin(3.0 * a)));
                let travel: f64 = (f64::min(1.0, u)
                    + (0.48 * f64::min(0.5, f64::max(0.0, u - 1.0))))
                    + (0.21 * f64::min(0.25, f64::max(0.0, u - 1.5)));
                let r: f64 = (0.14 + (0.69 * travel)) * (1.0 + (0.26 * sin(a * 7.0)));
                let size: f64 = 0.03 + (0.064 * pow(0.5 + (0.5 * sin(a * 5.0)), 2.0));
                let depth: f64 = size * (0.51 + (0.48 * pow(cos(a * 11.0), 2.0)));
                let spin: f64 =
                    (if truth(i % 2.0) { -1.0 } else { 1.0 }) * (3.8 + (2.5 * sin(9.0 * a)));
                let angle: f64 = a + (spin * travel);
                ctx(&self.c).translate(dx * r, dy * r).unwrap_throw();
                let rotation = num(&invoke(
                    &self.block,
                    &[
                        js(h),
                        js(size),
                        js(depth),
                        js(angle),
                        js(ease((u - 1.75) / 0.19)),
                        (if truth(i % 3.0) {
                            js("#665263")
                        } else {
                            js("#45384a")
                        }),
                    ],
                ));
                // The split face catches firelight when it rolls upward.
                ctx(&self.c).set_fill_style_str("#20112491");
                ctx(&self.c).fill_with_path_2d(as_path(&self.cleft));
                ctx(&self.c).set_global_alpha(
                    ctx(&self.c).global_alpha() * (0.72 + (0.28 * cos(rotation - 0.48))),
                );
                ctx(&self.c).set_fill_style(
                    &(if truth(i % 2.0) {
                        js("#d4a07f")
                    } else {
                        js("#b7938c")
                    }),
                );
                ctx(&self.c).fill_with_path_2d(as_path(&self.facet));
                ctx(&self.c).set_fill_style(
                    &(if u < 1.0 {
                        js("#ffe1af")
                    } else {
                        js("#e4b696")
                    }),
                );
                ctx(&self.c).fill_with_path_2d(as_path(&self.rim));
            } else {
                let rise: f64 = u * 0.5;
                ctx(&self.c)
                    .set_global_alpha(ctx(&self.c).global_alpha() * clamp(3.0 * (1.0 - rise)));
                ctx(&self.c)
                    .translate(dx * (0.27 + (0.32 * front)), (dy * 0.45) - (rise * 0.79))
                    .unwrap_throw();
                ctx(&self.c).rotate(0.33 * dx).unwrap_throw();
                ctx(&self.c).set_fill_style(
                    &(if truth(i % 3.0) {
                        js("#ffad19")
                    } else {
                        js("#fff3a2")
                    }),
                );
                ctx(&self.c).fill_rect(-0.008, 0.0, 0.016, 0.034);
            }
            ctx(&self.c).restore();
        }
    }
    fn skid_grit(&self, age: f64, seed: f64) {
        if age >= 0.64 {
            return;
        }
        for i in 0..18 {
            let i = f64::from(i);
            let a: f64 = (i * 2.4) + seed;
            let track: f64 = 1.0 - pow(i / 18.0, 2.0);
            let u: f64 = (age - (0.065 * track)) / (0.24 + (0.086 * cos(a * 7.0)));
            if (u < 0.0) || (u >= 1.75) {
                continue;
            }
            let speed: f64 = 0.48 + (0.31 * cos(a * 9.0));
            let arc: f64 = (0.53 + (0.32 * sin(a * 5.0))) * (1.0 - (0.37 * track));
            let x: f64 = (-0.92) + (1.57 * track);
            let y: f64 = ((-x) * 0.065) + (0.05 * sin(a));
            let hop: f64 = clamp((u - 1.0) / 0.41);
            let size: f64 = (0.65 + (0.35 * track)) * clamp((1.75 - u) / 0.84);
            let h: f64 = arc * (f64::max(0.0, u * (1.0 - u)) + ((0.17 * hop) * (1.0 - hop)));
            ctx(&self.c).save();
            ctx(&self.c)
                .translate(x + (speed * (f64::min(u, 1.0) + (0.16 * hop))), y - h)
                .unwrap_throw();
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * size);
            if (i % 3.0) == 1.0 {
                ctx(&self.c)
                    .rotate(if u < 1.0 {
                        atan2(arc * ((2.0 * u) - 1.0), speed)
                    } else {
                        0.0
                    })
                    .unwrap_throw();
                ctx(&self.c)
                    .scale((if u < 1.0 { 0.27 } else { 0.12 }) * size, 0.088 * size)
                    .unwrap_throw();
                ctx(&self.c).set_fill_style(
                    &(if truth(i % 2.0) {
                        js("#ffc765")
                    } else {
                        js("#ff5926")
                    }),
                );
                ctx(&self.c).fill_with_path_2d(as_path(&self.spark));
            } else {
                ctx(&self.c)
                    .rotate(a + (7.0 * f64::min(1.41, u)))
                    .unwrap_throw();
                ctx(&self.c)
                    .scale(0.039 * size, 0.016 * size)
                    .unwrap_throw();
                ctx(&self.c).set_fill_style_str("#312435");
                ctx(&self.c).fill_with_path_2d(as_path(&self.rock));
                ctx(&self.c).set_fill_style_str("#d09c82");
                ctx(&self.c).fill_with_path_2d(as_path(&self.facet));
            }
            ctx(&self.c).restore();
        }
    }
    fn shimmer(&self, age: f64, seed: f64) {
        for i in 0..10 {
            let i = f64::from(i);
            let a: f64 = (i * 2.4) + seed;
            ctx(&self.c).save();
            let r: f64 = 0.62 + (0.18 * cos(7.0 * a));
            ctx(&self.c)
                .translate(r * cos(a), (crate::stage::pitch() * r) * sin(a))
                .unwrap_throw();
            ctx(&self.c).rotate(cos(a) * 0.69).unwrap_throw();
            ctx(&self.c)
                .scale(1.0, 0.76 + (0.42 * sin(a)))
                .unwrap_throw();
            print_cel(
                self.c.clone(),
                self.prism.clone(),
                js("#79dbff"),
                js("#dfffff"),
                0.012,
            );
            ctx(&self.c).set_fill_style_str("#3085cf");
            ctx(&self.c).begin_path();
            ctx(&self.c).move_to(0.0, -0.11);
            ctx(&self.c).line_to(0.024, -0.035);
            ctx(&self.c).line_to(0.004, 0.0);
            ctx(&self.c).fill();
            ctx(&self.c).translate(0.0, -0.09).unwrap_throw();
            ctx(&self.c).set_fill_style_str("#fff");
            ctx(&self.c).set_global_alpha(
                ctx(&self.c).global_alpha()
                    * (if self.reduced {
                        0.54
                    } else {
                        0.48 + 0.06 * sin(a + age * 3.0)
                    }),
            );
            ctx(&self.c).fill_with_path_2d(as_path(&self.glint));
            ctx(&self.c).restore();
        }
    }
    // Ripples shear the reflected light only. Let the thin outer film
    // evaporate first, leaving dark damp stone after the last glint.
    fn wet_stone(&self, image: J, age: f64, seed: f64, dry: f64) {
        if dry >= 1.0 {
            return;
        }
        for row in 0..12 {
            let row = f64::from(row);
            let depth: f64 = (row - 5.5) / 5.5;
            let water: f64 = clamp((1.0 - (dry * (1.0 + (0.48 * depth.abs())))) * 3.0);
            if !truth(water) {
                continue;
            }
            let ripple: f64 = if self.reduced {
                0.0
            } else {
                (sin(((row * 2.31) + seed) - (age * 4.0)) * 0.018) * (1.0 - ease(age / 1.36))
            };
            let width: f64 = 512.0 * (1.0 - (dry * (0.29 + (0.12 * cos(row + seed)))));
            let left: f64 = (512.0 - width) * 0.5;
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * water);
            ctx(&self.c)
                .draw_image_with_html_canvas_element_and_sw_and_sh_and_dx_and_dy_and_dw_and_dh(
                    image.unchecked_ref(),
                    left,
                    row * 12.0,
                    width,
                    12.0,
                    ripple - (width / 448.0),
                    ((row * 12.0) - 72.0) / 224.0,
                    width / 224.0,
                    12.0 / 224.0,
                )
                .unwrap_throw();
            ctx(&self.c).restore();
        }
    }
    // A single fading trace follows the original paving joint.
    fn ionize(&self, path: J, age: f64, seed: f64) {
        if !(0.0..CONTACT_DURATION).contains(&age) {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * cold_contact(age));
        ctx(&self.c)
            .set_line_dash(&array(&[js(0.095), js(0.17), js(0.038), js(0.09)]))
            .unwrap_throw();
        ctx(&self.c).set_line_dash_offset((seed * 0.37) - (age * 0.35));
        ctx(&self.c).set_line_join("bevel");
        ctx(&self.c).set_line_width(0.037);
        ctx(&self.c).set_stroke_style_str("#903bffb8");
        ctx(&self.c).stroke_with_path(as_path(&path));
        ctx(&self.c).set_line_width(0.012);
        ctx(&self.c).set_stroke_style_str("#ccfaff");
        ctx(&self.c).stroke_with_path(as_path(&path));
        ctx(&self.c).restore();
    }
    fn render(&self, f: J, road: f64, detail: J, sky: J, lantern: J) {
        let detail = if detail.is_undefined() {
            1.0
        } else {
            num(&detail)
        };
        if (!f.is_truthy()) && (!truth(self.stage.get())) {
            return;
        }
        if ((!f.is_truthy()) || (scalar(&get(&f, "s"), "stage") != self.stage.get()))
            || (scalar(&f, "t") < self.time.get())
        {
            for entry in items(&self.slots) {
                let slot: J = entry;
                put(&slot, "end", 0.0);
                put(&slot, "print", J::UNDEFINED);
            }
            // Across gates the previous road's events can still be in the scene.
            if (!f.is_truthy()) || (scalar(&f, "t") < self.time.get()) {
                *self.seen.borrow_mut() = construct("WeakSet", &[]);
            }
            self.seal_end.set(0.0);
            self.stage.set({
                let lhs = get(&get(&f, "s"), "stage");
                if lhs.is_undefined() || lhs.is_null() {
                    0.0
                } else {
                    num(&lhs)
                }
            });
            if !f.is_truthy() {
                return;
            }
        }
        self.time.set(scalar(&f, "t"));
        self.scroll.set(road);
        self.collect(f.clone());
        // Recover scene's hero origin in the landscape's body units.
        let origin: f64 = ((scalar(&f, "ratio") * 685.0) / 0.782) - scalar(&f, "edge");
        for entry in items(&self.slots) {
            let slot: J = entry;
            let source = slot.clone();
            let kind = scalar(&source, "kind");
            let start = scalar(&source, "start");
            let end = scalar(&source, "end");
            let x = scalar(&source, "x");
            let y = scalar(&source, "y");
            let radius = scalar(&source, "radius");
            let seed = scalar(&source, "seed");
            if (self.time.get() >= end) || (self.time.get() < start) {
                put(&slot, "print", J::UNDEFINED);
                continue;
            }
            let age: f64 = self.time.get() - start;
            let dry: f64 = if kind == (crate::fx::TIDE as f64) {
                clamp((age - 0.52) / ((end - start) - 0.52))
            } else {
                0.0
            };
            // Warnings suppress light and sparks more than physical damage.
            // Keep a running minimum so they cannot flare back up on release.
            let local: bool = ((kind == (crate::fx::HIT as f64))
                || (kind == (crate::fx::BOLT as f64)))
                || (kind == (crate::fx::TIDE as f64));
            let physical: bool = local || (kind == (crate::fx::DASH as f64));
            put(
                &slot,
                "strength",
                f64::min(scalar(&slot, "strength"), detail),
            );
            let alpha: f64 = ((ease(age / 0.086) * ease((end - self.time.get()) / 0.52))
                * (1.0 - (0.31 * dry)))
                * (if physical {
                    mix(0.73, 1.0, scalar(&slot, "strength"))
                } else {
                    scalar(&slot, "strength")
                });
            let center: f64 = x - self.scroll.get();
            if ((center - radius) > scalar(&f, "edge")) || ((center + radius) < (-2.0)) {
                continue;
            }
            let unique: bool = local || (kind == (crate::fx::FURY as f64));
            let mut print: J = if unique {
                get(&slot, "print")
            } else {
                method(&self.prints, "get", &[js(kind)])
            };
            if !print.is_truthy() {
                print = crate::stage::terrace_print(
                    kind,
                    js(origin + x),
                    js(y),
                    js(radius),
                    js(seed),
                    sky.clone(),
                    lantern.clone(),
                );
                if unique {
                    put(&slot, "print", print.clone());
                } else {
                    method(&self.prints, "set", &[js(kind), print.clone()]);
                }
            }
            if ((kind == (crate::fx::TIDE as f64)) || (kind == (crate::fx::BLOOM as f64)))
                || (kind == (crate::fx::FURY as f64))
            {
                invoke(
                    &self.bounce,
                    &[
                        js(kind),
                        js(center),
                        js((alpha
                            * (if kind == (crate::fx::FURY as f64) {
                                0.36
                            } else {
                                0.27
                            }))
                            * (1.0 - ease(age / 1.15))),
                        js(radius),
                    ],
                );
            }
            ctx(&self.c).save();
            ctx(&self.c).translate(center, y).unwrap_throw();
            let alpha = if cold_light(kind) {
                COLD_PEAK * alpha
            } else {
                alpha
            };
            ctx(&self.c).set_global_alpha(
                ctx(&self.c).global_alpha() * (alpha * (if self.reduced { 0.69 } else { 1.0 })),
            );
            let spread: f64 = if (!self.reduced) && (kind == (crate::fx::FROST as f64)) {
                0.21 + (0.79 * ease(age / 0.49))
            } else {
                1.0
            };
            ctx(&self.c)
                .scale(
                    radius * spread,
                    if kind == (crate::fx::DASH as f64) {
                        1.0
                    } else {
                        radius * spread
                    },
                )
                .unwrap_throw();
            if ((kind == (crate::fx::DASH as f64)) && (!self.reduced)) && (age < 0.066) {
                ctx(&self.c).begin_path();
                ctx(&self.c).rect(-1.15, -0.4, 2.3 * ease(age / 0.066), 0.8);
                ctx(&self.c).clip();
            }
            ctx(&self.c)
                .draw_image_with_html_canvas_element_and_dw_and_dh(
                    get(&print, "tile").unchecked_ref(),
                    (-256.0) / 224.0,
                    (-72.0) / 224.0,
                    512.0 / 224.0,
                    144.0 / 224.0,
                )
                .unwrap_throw();
            if crate::flag(&print, "reflection") {
                self.wet_stone(get(&print, "reflection"), age, seed, dry);
            }
            if (kind == (crate::fx::HIT as f64)) && (!self.reduced) {
                self.ejecta(age, seed, true);
            }
            if physical {
                ctx(&self.c)
                    .set_global_alpha(ctx(&self.c).global_alpha() * scalar(&slot, "strength"));
            }
            let cooling: f64 = if kind == (crate::fx::DASH as f64) {
                0.49
            } else if kind == (crate::fx::FURY as f64) {
                1.18
            } else {
                if local {
                    1.06
                } else {
                    0.73
                }
            };
            if crate::flag(&print, "heat") && (age < cooling) {
                ctx(&self.c).save();
                ctx(&self.c).set_global_alpha(
                    ctx(&self.c).global_alpha() * pow(1.0 - (age / cooling), 1.55),
                );
                ctx(&self.c)
                    .set_global_composite_operation("screen")
                    .unwrap_throw();
                ctx(&self.c)
                    .draw_image_with_html_canvas_element_and_dw_and_dh(
                        get(&print, "heat").unchecked_ref(),
                        (-256.0) / 224.0,
                        (-72.0) / 224.0,
                        512.0 / 224.0,
                        144.0 / 224.0,
                    )
                    .unwrap_throw();
                ctx(&self.c).restore();
            }
            if crate::flag(&print, "fissure") && (!self.reduced) {
                self.ionize(get(&print, "fissure"), age, seed);
            }
            if kind == (crate::fx::FROST as f64) {
                self.shimmer(age, seed);
            }
            if !self.reduced {
                if kind == (crate::fx::STAR as f64) {
                    self.ejecta(age, seed, false);
                }
                if kind == (crate::fx::DASH as f64) {
                    self.skid_grit(age, seed);
                }
            }
            ctx(&self.c).restore();
        }
    }
}

#[wasm_bindgen(js_name=battlefield)]
pub fn battlefield(c: &Context, reduced: bool, dash_pass: J, bounce: J) -> J {
    let mut instance = Battlefield::default();
    instance.c = c.clone().into();
    instance.reduced = reduced;
    instance.dash_pass = dash_pass;
    instance.bounce = bounce;
    instance.prints = construct("Map", &[]);
    instance.slots = {
        let values = js_sys::Array::new();
        for _index in 0..(16.0 as usize) {
            values.push(&(|| {
                let record = object();
                put(&record, "kind", js(0.0));
                put(&record, "start", js(0.0));
                put(&record, "end", js(0.0));
                put(&record, "x", js(0.0));
                put(&record, "y", js(0.0));
                put(&record, "radius", js(0.0));
                put(&record, "seed", js(0.0));
                put(&record, "strength", js(1.0));
                put(&record, "print", J::UNDEFINED);
                record
            })());
        }
        js(values)
    };
    instance.dust = crate::stage::dust_bank();
    instance.rock = js(Path2d::new().unwrap_throw());
    instance.corners = array(&[
        array(&[js(-1.0), js(0.24)]),
        array(&[js(-0.73), js(-0.62)]),
        array(&[js(0.38), js(-0.83)]),
        array(&[js(1.0), js(-0.14)]),
        array(&[js(0.58), js(0.53)]),
        array(&[js(-0.36), js(0.68)]),
    ]);
    instance.block = rubble(instance.c.clone(), instance.corners.clone());
    for entry in items(&instance.corners) {
        let source = entry;
        let x = num(&lookup(&source, js(0.0)));
        let y = num(&lookup(&source, js(1.0)));
        as_path(&instance.rock).line_to(x, y);
    }
    as_path(&instance.rock).close_path();
    instance.facet =
        js(Path2d::new_with_path_string("M-1 .24L-.73 -.62L.38 -.83L.18 -.15Z").unwrap_throw());
    instance.cleft =
        js(Path2d::new_with_path_string("M.18 -.15L.38 -.83 1 -.14 .58 .53Z").unwrap_throw());
    instance.rim = js(Path2d::new_with_path_string(
        "M-.73 -.62L.38 -.83 .12 -.69 -.44 -.56 -.62 -.51 -1 .24Z",
    )
    .unwrap_throw());
    instance.spark =
        js(Path2d::new_with_path_string("M-1 0L-.12 -.13 0 0 -.18 .12Z").unwrap_throw());
    instance.prism = js(Path2d::new_with_path_string(
        "M-.027 0L-.021 -.061L0 -.11L.024 -.035L.017 0Z",
    )
    .unwrap_throw());
    instance.glint = js(Path2d::new_with_path_string(
        "M-.04 0L-.006 -.007L0 -.047L.007 -.007L.04 0L.006 .006L0 .047L-.006 .006Z",
    )
    .unwrap_throw());
    instance.seen = RefCell::new(construct("WeakSet", &[]));
    instance.stage = Cell::new(0.0);
    instance.time = Cell::new(0.0);
    instance.scroll = Cell::new(0.0);
    instance.seal_end = Cell::new(0.0);
    let state = Rc::new(instance);
    {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: J, arg1: f64, arg2: J, arg3: J, arg4: J| {
                instance.render(arg0, arg1, arg2, arg3, arg4)
            }) as Box<dyn Fn(J, f64, J, J, J)>,
        )
        .into_js_value()
    }
}

// Share the expanding front with the foreground dust and shock crescents.
fn fault_radius(front: f64) -> f64 {
    0.26 + (0.85 * front)
}

// Lift a thin annulus of the painted paving under the travelling fault.
// Sample before the fighters are composited, without a pixel readback.
fn heave_road(c: J, age: f64) {
    let f: f64 = aftermath(age, 0.29);
    if (f < 0.0) || (f >= 0.7) {
        return;
    }
    let front: f64 = fault_radius(ease(f * 1.42));
    let power: f64 = 1.0 - (f / 0.7);
    let r: f64 = front + 0.08;
    let view = js(ctx(&c).get_transform().unwrap_throw());
    let w: f64 = r * scalar(&view, "a");
    let h: f64 = (r * 0.18) * scalar(&view, "d");
    ctx(&c).save();
    ctx(&c).scale(1.0, 0.18).unwrap_throw();
    ctx(&c).begin_path();
    ctx(&c).arc(0.0, 0.0, front, 0.0, TAU).unwrap_throw();
    ctx(&c).move_to(front - (0.17 * power), 0.0);
    ctx(&c)
        .arc_with_anticlockwise(0.0, 0.0, front - (0.17 * power), 0.0, TAU, true)
        .unwrap_throw();
    ctx(&c).clip_with_canvas_winding_rule(web_sys::CanvasWindingRule::Evenodd);
    let stretch: f64 = 1.0 + (0.085 * power);
    ctx(&c)
        .draw_image_with_html_canvas_element_and_sw_and_sh_and_dx_and_dy_and_dw_and_dh(
            js(ctx(&c).canvas().unwrap_throw()).unchecked_ref(),
            scalar(&view, "e") - w,
            scalar(&view, "f") - h,
            2.0 * w,
            2.0 * h,
            (-r) * stretch,
            ((-r) * stretch) - (0.074 * power),
            (2.0 * r) * stretch,
            (2.0 * r) * stretch,
        )
        .unwrap_throw();
    ctx(&c).set_stroke_style_str("#40243b");
    ctx(&c).set_line_width(0.052 * power);
    ctx(&c).stroke();
    ctx(&c).restore();
}

// Stone and shock rings start after the release drawing clears.
#[derive(Default)]
struct RearImpact {
    c: J,
    stones: J,
    scatter: J,
    dust: J,
    roll: J,
    rim: J,
    shard: J,
    facet: J,
}

impl RearImpact {
    // Successive rolls peel off the sole, rise into the slipstream and
    // turn back over the low, cooler bank. Positive travel kicks dust left.
    fn plume(&self, age: f64, speed: f64) {
        for i in 0..5 {
            let i = f64::from(i);
            let u: f64 = (age - (i * 0.014)) / (0.31 - (i * 0.021));
            if (u <= 0.0) || (u >= 1.0) {
                continue;
            }
            let front: f64 = ease(u);
            let lift: f64 = u.sqrt();
            let size: f64 = ((0.31 - (0.043 * i)) + (0.052 * sin(4.0 * i))) * ease(u * 3.0);
            ctx(&self.c).save();
            ctx(&self.c)
                .set_global_alpha(ctx(&self.c).global_alpha() * ((1.0 - (u * u)) * ease(u * 6.0)));
            ctx(&self.c)
                .translate(
                    (-speed) * (0.038 + (((0.52 - (i * 0.108)) + (0.084 * sin(i * 5.0))) * front)),
                    (0.018 * cos(4.0 * i)) - ((size * u) * (0.38 + (0.23 * cos(i * 3.0)))),
                )
                .unwrap_throw();
            ctx(&self.c)
                .scale(
                    ((-speed) * size) * (0.88 + u),
                    size * (0.47 + (lift * 0.56)),
                )
                .unwrap_throw();
            ctx(&self.c)
                .rotate(((0.23 * sin(i * 7.0)) - 0.32) * u)
                .unwrap_throw();
            if ((i == 1.0) || (i == 2.0)) || (i == 4.0) {
                ctx(&self.c).set_fill_style(
                    &(if i == 2.0 {
                        js("#b7816999")
                    } else {
                        js("#f2c89694")
                    }),
                );
                ctx(&self.c).fill_with_path_2d(as_path(&self.dust));
            } else {
                ctx(&self.c).set_fill_style_str("#d3a48594");
                ctx(&self.c).fill_with_path_2d(as_path(&self.roll));
                ctx(&self.c).set_fill_style_str("#ffe1abbd");
                ctx(&self.c).fill_with_path_2d(as_path(&self.rim));
            }
            ctx(&self.c).restore();
        }
    }
    fn push_off(&self, age: f64, x: f64, y: f64, speed: f64) {
        if (age < 0.0) || (age >= 0.31) {
            return;
        }
        let u: f64 = age / 0.31;
        let kick: f64 = ease(age / 0.105);
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        self.plume(age, speed);
        ctx(&self.c)
            .set_global_alpha(ctx(&self.c).global_alpha() * ((1.0 - (u * u)) * ease(age / 0.027)));
        for i in 0..4 {
            let i = f64::from(i);
            let reach: f64 = (0.15 + (0.085 * i)) * speed;
            ctx(&self.c).save();
            ctx(&self.c)
                .translate((-reach) * kick, (0.025 * sin(i * 4.0)) + 0.03)
                .unwrap_throw();
            ctx(&self.c)
                .scale(
                    -(0.09 + (reach * (0.4 + u))),
                    (0.11 + (0.077 * i)) * sin(PI * u.sqrt()),
                )
                .unwrap_throw();
            ctx(&self.c).set_fill_style(
                &(if truth(i % 2.0) {
                    js("#f8d29ca1")
                } else {
                    js("#936857ad")
                }),
            );
            ctx(&self.c).fill_with_path_2d(as_path(&self.dust));
            ctx(&self.c).scale(1.0, 0.44).unwrap_throw();
            ctx(&self.c).set_fill_style_str("#4d324360");
            ctx(&self.c).fill_with_path_2d(as_path(&self.dust));
            ctx(&self.c).restore();
        }
        ctx(&self.c).scale(0.53 * speed, 0.45).unwrap_throw();
        invoke(&self.stones, &[js(u), js(5.0), js(-1.0), js(4.0)]);
        ctx(&self.c).restore();
    }
    fn landing(&self, age: f64, x: f64, side: f64) {
        let u: f64 = age / 0.32;
        if (u < 0.0) || (u >= 1.0) {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c).translate(x, 0.0).unwrap_throw();
        let scale: f64 = if side > 0.0 { 0.77 } else { 0.54 };
        ctx(&self.c).scale(scale, scale).unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * clamp((1.0 - u) * 3.0));
        if side < 0.0 {
            invoke(&self.scatter, &[js(u), js(side), js(side)]);
        } else {
            self.plume(age, 1.0);
        }
        invoke(&self.stones, &[js(u), js(5.0), js(side), js(side)]);
        ctx(&self.c).restore();
    }
    fn kanabo(&self, f: f64, seed: f64) {
        // The club sweeps left toward the hero. A few short splinters recoil
        // toward the Oni while the long ones skip down the attack lane.
        for i in 0..6 {
            let i = f64::from(i);
            let j: f64 = seed + i;
            let u: f64 = f / (0.58 + (0.12 * cos(j * 4.0)));
            let back: bool = (i % 4.0) == 3.0;
            let dx: f64 = (if back { 0.56 } else { -1.25 }) * (1.0 + (0.39 * sin(j * 13.0)));
            let arc: f64 = (if back { 0.72 } else { 1.35 }) + (0.55 * cos(j * 8.0));
            let size: f64 = 0.052 + (0.021 * sin(j * 5.0));
            let flight: f64 = f64::min(1.0, u);
            let skid: f64 = ease((u - 1.0) / 0.23);
            ctx(&self.c).save();
            ctx(&self.c)
                .translate(
                    dx * ((0.055 + (0.91 * flight)) + (0.09 * skid)),
                    0.047 * sin(j),
                )
                .unwrap_throw();
            num(&invoke(
                &self.shard,
                &[
                    js((arc * flight) * (1.0 - flight)),
                    js(size),
                    js(size * (if back { 0.56 } else { 0.83 })),
                    js(j + (flight * (if truth(i % 2.0) { 5.0 } else { -3.0 }))),
                    js(skid),
                    (if truth(i % 2.0) {
                        js("#504052")
                    } else {
                        js("#79606a")
                    }),
                ],
            ));
            ctx(&self.c).set_fill_style(
                &(if truth(i % 3.0) {
                    js("#fcca88")
                } else {
                    js("#ffeece")
                }),
            );
            ctx(&self.c).fill_with_path_2d(as_path(&self.facet));
            ctx(&self.c).restore();
        }
    }
    fn hit(&self, m: J, age: f64, x: f64, y: f64) {
        if crate::flag(&m, "breaksSeal") {
            return;
        }
        let crate::combat_fx::Weight {
            weight,
            slam,
            sweep,
            moon,
            ..
        } = crate::combat_fx::response(&m);
        let f: f64 = aftermath(age, 0.24 + (0.18 * weight));
        if (age < 0.0) || (f >= 1.0) {
            return;
        }
        if ((f >= 0.0) && moon) && (age < 0.23) {
            let wave: f64 = aftermath(age, 0.23);
            blood_shock(
                ctx(&self.c),
                x,
                y,
                0.16 + (0.36 * ease(wave)),
                0.42 * pow(1.0 - wave, 2.0),
            );
        }
        if moon || (scalar(&m, "kind") == (crate::fx::BOLT as f64)) {
            return;
        }
        if (f >= 0.0) && ((slam || sweep) || (grounded(get(&m, "before")) && (weight > 0.0))) {
            let scale: f64 = 0.38 + (0.76 * weight);
            ctx(&self.c).save();
            ctx(&self.c)
                .translate(
                    if slam {
                        {
                            let lhs = get(&get(&m, "slam"), "x");
                            if lhs.is_undefined() || lhs.is_null() {
                                0.19
                            } else {
                                num(&lhs)
                            }
                        }
                    } else {
                        x
                    },
                    if slam {
                        f64::max(
                            -0.06,
                            f64::min(0.04, {
                                let lhs = get(&get(&m, "slam"), "y");
                                if lhs.is_undefined() || lhs.is_null() {
                                    0.0
                                } else {
                                    num(&lhs)
                                }
                            }),
                        )
                    } else if sweep {
                        0.0
                    } else {
                        {
                            let lhs = get(&get(&m, "before"), "depth");
                            if lhs.is_undefined() || lhs.is_null() {
                                0.0
                            } else {
                                num(&lhs)
                            }
                        }
                    },
                )
                .unwrap_throw();
            let gain = if keeper_contact(&m) {
                0.18 * keeper_pulse(age)
            } else {
                clamp((1.0 - f) * 3.0)
            };
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * gain);
            if slam {
                heave_road(self.c.clone(), age);
                if scalar(&m, "target") != 6.0 {
                    ctx(&self.c).scale(0.74, 0.74).unwrap_throw();
                }
                self.kanabo(f, scalar(&m, "id"));
            } else {
                ctx(&self.c)
                    .scale(scale, scale * (if sweep { 0.58 } else { 1.0 }))
                    .unwrap_throw();
                let side: f64 = if sweep {
                    -1.0
                } else if blade_strike(scalar(&m, "kind")) {
                    1.0
                } else {
                    0.0
                };
                invoke(&self.scatter, &[js(f), js(side), get(&m, "id")]);
                invoke(
                    &self.stones,
                    &[
                        js(f),
                        js(round(4.0 + (12.0 * weight))),
                        js(side),
                        get(&m, "id"),
                    ],
                );
            }
            ctx(&self.c).restore();
        }
    }
}

#[wasm_bindgen(js_name=rearImpact)]
pub fn rear_impact(c: &Context) -> J {
    let mut instance = RearImpact::default();
    instance.c = c.clone().into();
    instance.stones = stone_chips(instance.c.clone());
    instance.scatter = crate::stage::road_debris(c);
    instance.dust = crate::stage::dust_bank();
    instance.roll = js(Path2d::new_with_path_string(concat!(
        "M0 0Q.43 -.04 .52 -.46C.59 -.96 1.03 -1.15 1.24 -.79C1.4 -.49 1.04 -.31 .9 ",
        "-.53Q1.12 -.46 1.05 -.68Q.9 -.83 .8 -.53Q.74 -.17 1.54 -.19Q1.18 .08 0 0Z",
    ))
    .unwrap_throw());
    instance.rim = js(Path2d::new_with_path_string(concat!(
        "M.31 -.15Q.49 -.26 .55 -.56Q.69 -1.12 1.1 -.92Q.78 -.98 .65 -.57L.7 -.63Q.55 ",
        "-.25 .31 -.15Z M1.16 -.87Q1.38 -.58 1.08 -.47Q1.43 -.51 1.16 -.87Z",
    ))
    .unwrap_throw());
    instance.shard = rubble(
        instance.c.clone(),
        array(&[
            array(&[js(-1.0), js(0.28)]),
            array(&[js(-0.53), js(-0.49)]),
            array(&[js(0.34), js(-0.38)]),
            array(&[js(1.0), js(0.07)]),
            array(&[js(0.43), js(0.46)]),
        ]),
    );
    instance.facet =
        js(Path2d::new_with_path_string("M-1 .28L-.53 -.49L.34 -.38L.06 -.04Z").unwrap_throw());
    let state = Rc::new(instance);
    let api = object();
    put(&api, "hit", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: J, arg1: f64, arg2: f64, arg3: f64| {
            instance.hit(arg0, arg1, arg2, arg3)
        }) as Box<dyn Fn(J, f64, f64, f64)>)
        .into_js_value()
    });
    put(&api, "landing", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: f64, arg1: f64, arg2: f64| {
            instance.landing(arg0, arg1, arg2)
        }) as Box<dyn Fn(f64, f64, f64)>)
        .into_js_value()
    });
    put(&api, "pushOff", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: f64, arg1: f64, arg2: f64, arg3: f64| {
            instance.push_off(arg0, arg1, arg2, arg3)
        }) as Box<dyn Fn(f64, f64, f64, f64)>)
        .into_js_value()
    });
    api
}

// Share the exact clock, outline and arrow positions with the water pass.
// Only the thin guides need to survive above a breaker crossing the lane.
#[wasm_bindgen(js_name=warningRim)]
pub fn warning_rim(c: &Context, e: J, fraction: f64) {
    if ((scalar(&e, "kind") != 6.0) && (!crate::flag(&e, "leader")))
        && (scalar(&e, "move") != (crate::attack::SLAM as f64))
    {
        return;
    }
    let source = warning_phase(e.clone(), fraction);
    let progress = scalar(&source, "progress");
    let feint: bool = crate::flag(&source, "feint");
    let closing = scalar(&source, "closing");
    let extent: f64 = if feint { 0.48 } else { 0.65 };
    c.save();
    c.scale(extent, extent * 0.205).unwrap_throw();
    c.set_global_alpha(c.global_alpha() * ((0.61 + (0.36 * progress)) * ease(progress * 5.0)));
    c.begin_path();
    c.arc(0.0, 0.0, 0.99, 0.0, TAU).unwrap_throw();
    c.set_stroke_style_str("#210920bc");
    c.set_line_width(0.115);
    c.stroke();
    c.set_stroke_style(&(if feint { violet() } else { red() }));
    c.set_line_width(0.077);
    c.stroke();
    c.begin_path();
    c.arc(0.0, 0.0, 0.84, (-PI) * 0.5, (TAU * progress) - (PI * 0.5))
        .unwrap_throw();
    c.set_stroke_style_str("#ffebae");
    c.set_line_width(0.046);
    c.stroke();
    let x: f64 = 1.06 - (0.82 * closing);
    c.set_fill_style_str("#ffebaa");
    for entry in items(&array(&[js(-1.0), js(1.0)])) {
        let side = num(&entry);
        c.begin_path();
        c.move_to(side * ((x - 0.11) - (closing * 0.07)), 0.0);
        c.line_to(side * (x + 0.11), -0.51);
        c.line_to(side * (x + 0.044), 0.0);
        c.line_to(side * (x + 0.11), 0.51);
        c.fill();
    }
    c.restore();
}

#[derive(Default)]
struct CanvasArt {
    c: J,
    reduced: bool,
    bloom: J,
    underdrawing: RefCell<J>,
    haloes: J,
    stroke_body: J,
    bristles: J,
    stones: J,
    dust: J,
    fault: J,
    fragments: J,
    ash_flake: J,
    ash_wisp: J,
    ash_drift: f64,
    splinter: J,
    facet: J,
    slash: J,
    fork: J,
    hiss: J,
    billow: J,
    bead: J,
    glint: J,
    blade: J,
    doubt: J,
    fin: J,
    brass: J,
    notch: J,
    emblems: J,
    lead_id: RefCell<J>,
}

impl CanvasArt {
    // Bias callouts away from the crossed blades before the scene applies
    // its HUD ceiling and occupied boxes. Keep offsets fixed through hit-stop.
    fn callout_anchor(&self, x: f64, y: f64, role: J) -> J {
        if role.clone() == js("hero") {
            return {
                let record = object();
                put(&record, "x", js(x - 0.23));
                put(&record, "y", js(y - 0.14));
                record
            };
        }
        if role.clone() == js("foe") {
            return {
                let record = object();
                put(&record, "x", js(x + 0.19));
                put(&record, "y", js(y - 0.12));
                record
            };
        }
        // Stay within the warning reservation, including the chain wings.
        let view = js(ctx(&self.c).get_transform().unwrap_throw());
        let room: f64 = (((num(&get(&js(ctx(&self.c).canvas().unwrap_throw()), "width"))
            - scalar(&view, "e"))
            / scalar(&view, "a"))
            - x)
            - 0.28;
        {
            let record = object();
            put(&record, "x", js(x + f64::min(0.095, f64::max(0.0, room))));
            put(&record, "y", js(y - 0.036));
            record
        }
    }
    fn draw(&self, img: J, x: f64, y: f64, size: f64, anchor: J) {
        let anchor = if anchor.is_undefined() {
            0.5
        } else {
            num(&anchor)
        };
        let width: f64 = (size * scalar(&img, "width")) / scalar(&img, "height");
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                img.unchecked_ref(),
                x - (anchor * width),
                y - size,
                width,
                size,
            )
            .unwrap_throw();
    }
    fn line(&self, p: J, color: J, width: f64) {
        ctx(&self.c).set_line_width(width);
        ctx(&self.c).set_stroke_style(&color);
        ctx(&self.c).stroke_with_path(as_path(&p));
    }
    fn scene_line(&self, p: J, color: J, width: f64) {
        if (color.clone() == js("#160f2bba")) || (color.clone() == js("#bc131583")) {
            *self.underdrawing.borrow_mut() = p.clone();
        }
        if p.clone() != self.underdrawing.borrow().clone() {
            self.line(p.clone(), color.clone(), width);
            return;
        }
        let alpha: f64 = ctx(&self.c).global_alpha();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * 0.2);
        self.line(p.clone(), color.clone(), width);
        ctx(&self.c).set_global_alpha(alpha);
    }
    fn ring(&self, x: f64, y: f64, r: f64, color: J, width: f64, start: J, arc: J) {
        let start = if start.is_undefined() {
            0.0
        } else {
            num(&start)
        };
        let arc = if arc.is_undefined() { TAU } else { num(&arc) };
        ctx(&self.c).set_stroke_style(&color);
        ctx(&self.c).set_line_width(width);
        ctx(&self.c).begin_path();
        ctx(&self.c).arc(x, y, r, start, start + arc).unwrap_throw();
        ctx(&self.c).stroke();
    }
    fn ellipse(&self, x: f64, y: f64, w: f64, h: f64, color: J, angle: J) {
        let angle = if angle.is_undefined() {
            0.0
        } else {
            num(&angle)
        };
        ctx(&self.c).set_fill_style(&color);
        ctx(&self.c).begin_path();
        ctx(&self.c)
            .ellipse(x, y, w, h, angle, 0.0, TAU)
            .unwrap_throw();
        ctx(&self.c).fill();
    }
    fn glow(&self, x: f64, y: f64, r: f64, color: J, warning: J) {
        let warning = if warning.is_undefined() {
            false
        } else {
            (warning).is_truthy()
        };
        let mut img: J = method(&self.haloes, "get", std::slice::from_ref(&color));
        if !img.is_truthy() {
            img = canvas();
            put(&img, "width", {
                put(&img, "height", 128.0);
                scalar(&img, "height")
            });
            let g: J = context(&img);
            let grad = js(ctx(&g)
                .create_radial_gradient(64.0, 64.0, 0.0, 64.0, 64.0, 64.0)
                .unwrap_throw());
            gradient(&grad)
                .add_color_stop(0.0_f32, "#fffef3")
                .unwrap_throw();
            gradient(&grad)
                .add_color_stop(0.21_f32, &text(&concat(color.clone(), js("e5"))))
                .unwrap_throw();
            gradient(&grad)
                .add_color_stop(0.58_f32, &text(&concat(color.clone(), js("4d"))))
                .unwrap_throw();
            gradient(&grad)
                .add_color_stop(1.0_f32, &text(&concat(color.clone(), js("00"))))
                .unwrap_throw();
            ctx(&g).set_fill_style(&grad);
            ctx(&g).fill_rect(0.0, 0.0, 128.0, 128.0);
            method(&self.haloes, "set", &[color.clone(), img.clone()]);
        }
        // Preserve the pinprick at a clash. Large warm blooms share the
        // foreground with the fighters and can stack with the flame cels.
        let alpha: f64 = ctx(&self.c).global_alpha();
        if (!warning)
            && (((color.clone() == orange()) || (color.clone() == red()))
                || (color.clone() == gold()))
        {
            ctx(&self.c).set_global_alpha(
                ctx(&self.c).global_alpha() * (1.0 - (0.63 * ease((r - 0.19) / 0.55))),
            );
        }
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                img.unchecked_ref(),
                x - r,
                y - r,
                r * 2.0,
                r * 2.0,
            )
            .unwrap_throw();
        ctx(&self.c).set_global_alpha(alpha);
    }
    fn star(&self, x: f64, y: f64, r: f64, color: J, rotation: J) {
        let rotation = if rotation.is_undefined() {
            0.0
        } else {
            num(&rotation)
        };
        ctx(&self.c).save();
        // The travelling pin on each formation link should stay below the clock.
        if (color.clone() == js("white")) && (r == 0.084) {
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * 0.35);
        }
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).rotate(rotation).unwrap_throw();
        ctx(&self.c).set_fill_style(&color);
        ctx(&self.c).begin_path();
        for i in 0..8 {
            let i = f64::from(i);
            let len: f64 = if truth(i % 2.0) {
                r * 0.15
            } else if truth(i % 4.0) {
                r * 0.64
            } else {
                r
            };
            ctx(&self.c).line_to(cos((i * PI) / 4.0) * len, sin((i * PI) / 4.0) * len);
        }
        ctx(&self.c).close_path();
        ctx(&self.c).fill();
        ctx(&self.c).restore();
    }
    fn brush(&self, x: f64, y: f64, angle: f64, length: f64, width: f64, color: J) {
        if (length <= 0.0) || (width <= 0.0) {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).rotate(angle).unwrap_throw();
        ctx(&self.c).scale(length, width).unwrap_throw();
        ctx(&self.c).set_fill_style_str("#170f26");
        ctx(&self.c).fill_with_path_2d(as_path(&self.stroke_body));
        ctx(&self.c).set_fill_style(&color);
        ctx(&self.c).fill_with_path_2d(as_path(&self.bristles));
        ctx(&self.c).scale(0.96, 0.65).unwrap_throw();
        ctx(&self.c).fill_with_path_2d(as_path(&self.stroke_body));
        ctx(&self.c).scale(0.88, 0.35).unwrap_throw();
        ctx(&self.c).set_fill_style_str("#fff9de");
        ctx(&self.c).fill_with_path_2d(as_path(&self.stroke_body));
        ctx(&self.c).restore();
    }
    // A pair of quadratic edges share both endpoints. Width is measured
    // perpendicular to the path, even when the cut runs nearly vertically.
    fn filament(&self, x: f64, y: f64, tx: f64, ty: f64, bend: f64, width: f64, color: J) {
        let dx: f64 = tx - x;
        let dy: f64 = ty - y;
        let length: f64 = hypot(dx, dy);
        if (length < 0.004) || (width <= 0.0) {
            return;
        }
        let nx: f64 = (-dy) / length;
        let ny: f64 = dx / length;
        let cx: f64 = ((x + tx) * 0.5) + (nx * bend);
        let cy: f64 = ((y + ty) * 0.5) + (ny * bend);
        let w: f64 = f64::min(length * 0.18, width);
        ctx(&self.c).begin_path();
        ctx(&self.c).move_to(x, y);
        ctx(&self.c).quadratic_curve_to(cx + (nx * w), cy + (ny * w), tx, ty);
        ctx(&self.c).quadratic_curve_to(cx - (nx * w), cy - (ny * w), x, y);
        // Spectral ribbons already use wound-local coordinates. Give their
        // crossing bristles one shared falloff, independent of tip travel.
        if ((x < 0.0) && (tx > 0.0))
            && ((((color.clone() == js("#960d32")) || (color.clone() == js("#ff1831")))
                || (color.clone() == js("#ffdb79")))
                || (color.clone() == js("#ed1934")))
        {
            let ink = js(ctx(&self.c)
                .create_radial_gradient(0.0, 0.0, 0.0, 0.0, 0.0, 0.52)
                .unwrap_throw());
            gradient(&ink)
                .add_color_stop(0.0_f32, &text(&color))
                .unwrap_throw();
            gradient(&ink)
                .add_color_stop(0.52_f32, &text(&concat(color.clone(), js("60"))))
                .unwrap_throw();
            gradient(&ink)
                .add_color_stop(1.0_f32, &text(&concat(color.clone(), js("00"))))
                .unwrap_throw();
            ctx(&self.c).set_fill_style(&ink);
        } else if (length > 0.35)
            && ((color.clone() == js("#ea396876")) || (color.clone() == js("#fffbd5")))
        {
            // Feather long blade-to-wound bridges from the contact end.
            let wash = js(ctx(&self.c).create_linear_gradient(tx, ty, x, y));
            gradient(&wash)
                .add_color_stop(0.0_f32, &text(&color))
                .unwrap_throw();
            gradient(&wash)
                .add_color_stop(
                    f64::min(1.0, 0.7 / length) as f32,
                    &text(&concat(js(&text(&color)[..7]), js("00"))),
                )
                .unwrap_throw();
            ctx(&self.c).set_fill_style(&wash);
        } else {
            ctx(&self.c).set_fill_style(&color);
        }
        ctx(&self.c).fill();
    }
    // Return light travels on a bowed path, with a shorter afterimage as it
    // settles. Sample the same parabola for both ends and its midpoint.
    fn return_light(
        &self,
        x: f64,
        y: f64,
        tx: f64,
        ty: f64,
        f: f64,
        height: f64,
        color: J,
        size: f64,
    ) -> J {
        let tail: f64 = f64::max(0.0, f - 0.24);
        let px: f64 = mix(x, tx, f);
        let py: f64 = mix(y, ty, f) - (((4.0 * height) * f) * (1.0 - f));
        let sx: f64 = mix(x, tx, tail);
        let sy: f64 = mix(y, ty, tail) - (((4.0 * height) * tail) * (1.0 - tail));
        let bend: f64 = (2.0 * height) * pow(f - tail, 2.0);
        let ribbon = |w: f64, ink: J| {
            ctx(&self.c).begin_path();
            ctx(&self.c).move_to(sx, sy);
            ctx(&self.c).quadratic_curve_to(
                (sx + px) / 2.0,
                (((sy + py) / 2.0) - bend) - w,
                px,
                py,
            );
            ctx(&self.c).quadratic_curve_to(
                (sx + px) / 2.0,
                (((sy + py) / 2.0) - bend) + w,
                sx,
                sy,
            );
            ctx(&self.c).set_fill_style(&ink);
            ctx(&self.c).fill();
        };
        ribbon(size * 0.48, concat(color.clone(), js("a8")));
        ribbon(size * 0.13, js("#fff9dc"));
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * 0.42);
        self.glow(px, py, size * 0.8, color.clone(), J::UNDEFINED);
        ctx(&self.c).restore();
        self.star(px, py, size * 0.39, js("#fffbe1"), js(-0.43));
        {
            let record = object();
            put(&record, "x", js(px));
            put(&record, "y", js(py));
            record
        }
    }
    fn road_break(&self, x: f64, y: f64, contact: f64, kind: f64) {
        if (self.reduced || (contact < 0.0)) || (contact >= 1.0) {
            return;
        }
        let slam: bool = kind == (crate::fx::HIT as f64);
        let size: f64 = if slam { 1.0 } else { 0.49 };
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).scale(size, size).unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * clamp((1.0 - contact) * 2.1));
        // The slam leaves a registered ground print behind the actors.
        // Keep the foreground clear of a second, radial fracture.
        if !slam {
            self.line(self.fault.clone(), js("#271722b5"), 0.023);
            self.line(self.fault.clone(), js("#ffca83"), 0.01);
        } else if contact < 0.28 {
            // A tight annulus loads into the pavement before the fault moves.
            let load: f64 = ease((contact * 0.29) / debris_delay());
            ctx(&self.c).save();
            ctx(&self.c)
                .set_global_alpha(ctx(&self.c).global_alpha() * clamp((0.28 - contact) / 0.14));
            ctx(&self.c).scale(1.0, 0.18).unwrap_throw();
            let radius: f64 = mix(0.43, fault_radius(0.0), load);
            self.ring(
                0.0,
                0.0,
                radius,
                js("#250e24dc"),
                0.096,
                J::UNDEFINED,
                J::UNDEFINED,
            );
            self.ring(
                0.0,
                0.0,
                radius,
                js("#ffb363"),
                0.025 + (0.026 * load),
                J::UNDEFINED,
                J::UNDEFINED,
            );
            ctx(&self.c).restore();
            self.glow(0.0, 0.0, 0.093, orange(), J::UNDEFINED);
            self.star(
                0.0,
                0.0,
                0.086 * (1.0 - (contact / 0.28)),
                js("#fffde5"),
                J::UNDEFINED,
            );
        }
        let duration: f64 = if slam { 0.29 } else { 0.27 };
        let f: f64 = aftermath(contact * duration, duration);
        if f < 0.0 {
            ctx(&self.c).restore();
            return;
        }
        let front: f64 = ease(f * 1.42);
        ctx(&self.c).save();
        ctx(&self.c).scale(1.0, 0.18).unwrap_throw();
        let radius: f64 = fault_radius(front);
        ctx(&self.c)
            .set_global_alpha(ctx(&self.c).global_alpha() * (if slam { 0.63 } else { 1.0 }));
        self.crescent(0.0, 0.0, 1.53, radius, 0.14 * (1.0 - f), js("#ffeac2dc"));
        self.crescent(0.0, 0.0, -1.79, radius, 0.09 * (1.0 - f), orange());
        ctx(&self.c).restore();
        // Roll two banks out from the club, or sweep one forward in the
        // direction of the counter. Keep the rising dust below knee level.
        for i in steps_from(0.0, if slam { 4.0 } else { 2.0 }, 1.0, false) {
            let side: f64 = if slam && truth(i % 2.0) { -1.0 } else { 1.0 };
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(
                ctx(&self.c).global_alpha() * ((if slam { 0.27 } else { 0.39 }) * (1.0 - f)),
            );
            ctx(&self.c)
                .translate(
                    side * (0.09 + (front * (0.24 + (0.17 * sin(i * 4.0))))),
                    0.024 * cos(i * 3.0),
                )
                .unwrap_throw();
            ctx(&self.c)
                .scale(
                    side * (0.16 + (0.46 * front)),
                    (0.065 + (0.17 * front)) * (1.0 + (0.37 * cos(i * 7.0))),
                )
                .unwrap_throw();
            ctx(&self.c).set_fill_style(
                &(if truth(i % 3.0) {
                    js("#eec59f")
                } else {
                    js("#a37355")
                }),
            );
            ctx(&self.c).fill_with_path_2d(as_path(&self.dust));
            ctx(&self.c).restore();
        }
        // Each piece tumbles on a short ballistic arc, independent of FPS.
        invoke(
            &self.stones,
            &[
                js(f),
                js(3.0),
                (if slam { js(-1.0) } else { js(1.0) }),
                js(0.0),
            ],
        );
        if slam && (f < 0.62) {
            let flash: f64 = 1.0 - (f / 0.62);
            self.star(0.0, 0.0, 0.16 * flash, js("#fff0bc"), js(-0.061));
            for i in 0..5 {
                let i = f64::from(i);
                let angle: f64 = (-0.19) - (0.67 * i);
                let distance: f64 = (0.24 + front) * (0.66 + (0.35 * sin(i * 11.0)));
                let dx = cos(angle) * distance;
                let dy: f64 = (sin(angle) * distance) * 0.48;
                let tail: f64 = 1.0 - (0.76 * flash);
                self.filament(dx * tail, dy * tail, dx, dy, 0.015, 0.021 * flash, orange());
                self.filament(
                    dx * tail,
                    dy * tail,
                    dx,
                    dy,
                    0.0,
                    0.009 * flash,
                    js("#fff2b5"),
                );
            }
        }
        ctx(&self.c).restore();
    }
    fn foot_dust(&self, x: f64, y: f64, f: f64, heavy: bool) {
        if heavy {
            self.road_break(x, y, f, crate::fx::HIT as f64);
            return;
        }
        if (self.reduced || (f < 0.0)) || (f >= 1.0) {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (0.62 * pow(1.0 - f, 2.0)));
        for i in 0..7 {
            let i = f64::from(i);
            let travel: f64 = ease(f) * (0.18 + (0.31 * (0.5 + (0.5 * cos(37.0 * i)))));
            let dx: f64 = -travel;
            let dy: f64 = (-sin(f * PI)) * (0.034 + (0.046 * (1.0 + sin(i * 14.0))));
            self.ellipse(
                dx,
                dy,
                0.048 + (0.082 * f),
                0.017 + (0.034 * f),
                if truth(i % 2.0) {
                    js("#dfb988")
                } else {
                    js("#a67a59")
                },
                js(0.19),
            );
            if truth(i % 3.0) {
                self.filament(
                    dx,
                    dy,
                    dx - (0.147 * (1.0 - f)),
                    dy - (0.072 * (1.0 - f)),
                    -0.018,
                    0.017,
                    if truth(i % 2.0) {
                        js("#fff4bf")
                    } else {
                        gold()
                    },
                );
            }
        }
        ctx(&self.c).restore();
    }
    // Taper both ends of an open pressure wave. Reuse the profile for water,
    // moonlight and shock fronts without changing the warning clock's arc.
    fn crescent(&self, x: f64, y: f64, angle: f64, r: f64, width: f64, color: J) {
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).rotate(angle).unwrap_throw();
        ctx(&self.c).set_fill_style(&color);
        ctx(&self.c).begin_path();
        ctx(&self.c)
            .arc(0.0, 0.0, r, (-PI) * 0.5, PI * 0.5)
            .unwrap_throw();
        let inner: f64 = r - width;
        ctx(&self.c).bezier_curve_to(inner * 0.552, r, inner, r * 0.552, inner, 0.0);
        ctx(&self.c).bezier_curve_to(inner, (-r) * 0.552, inner * 0.552, -r, 0.0, -r);
        ctx(&self.c).close_path();
        ctx(&self.c).fill();
        ctx(&self.c).restore();
    }
    fn rising_ash(
        &self,
        m: J,
        seconds: f64,
        start: f64,
        fade: f64,
        drift_time: f64,
        x: f64,
        y: f64,
        size: f64,
    ) {
        let kind: f64 = -scalar(&m, "target");
        let boss: bool = kind == 6.0;
        let lord: bool = boss && (get(&m, "keeper") == js(2.0));
        let count: f64 = if boss {
            100.0
        } else if kind == 4.0 {
            75.0
        } else {
            40.0
        };
        let spread: f64 = if kind == 2.0 {
            0.55
        } else if boss || (kind == 4.0) {
            0.21
        } else {
            0.17
        };
        let crown: f64 = if lord {
            0.87
        } else if boss {
            0.76
        } else {
            if kind == 2.0 {
                0.32
            } else {
                0.59
            }
        };
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).scale(size, size).unwrap_throw();
        for i in steps_from(0.0, count, 1.0, false) {
            // Release the last wave early enough to clear the torso. Only one
            // dark flake and two coals per fifteen particles ride the long draft.
            let linger: bool = (((i % 15.0) == 1.0) || ((i % 15.0) == 8.0)) || ((i % 15.0) == 13.0);
            let coal = lord && i % 5.0 >= 3.0;
            if !coal && (!linger) && (seconds >= (fade + 0.095)) {
                continue;
            }
            let seed: f64 = (scalar(&m, "id") * 3.71) + (i * 2.4);
            let phase: f64 = 0.03 + ((0.92 * (i + (0.35 * sin(seed)))) / count);
            let birth: f64 = mix(start, fade - 0.065, phase);
            let end: f64 = if coal {
                birth + EMBER_DURATION
            } else if linger {
                fade + mix(0.28, drift_time, 0.5 - (0.5 * cos(seed)))
            } else {
                f64::min(
                    fade + (if truth(i % 5.0) { 0.095 } else { 0.035 }),
                    (birth + 0.2) + (0.055 * cos(seed)),
                )
            };
            let elapsed: f64 = seconds - birth;
            let life: f64 = elapsed / (end - birth);
            if (life <= 0.0) || (life >= 1.0) {
                continue;
            }
            let band: f64 = ((i * 0.414214) + (scalar(&m, "id") * 0.13)) % 1.0;
            let mut dx: f64 = spread * sin(seed);
            let mut height: f64 = mix(0.035, crown, band);
            // The cleaver and odachi plant to the left. The train streams
            // right and the Lord's swept mane rises above his bowed head.
            if lord || (kind == 4.0) {
                if (i % 4.0) == 0.0 {
                    let reach: f64 = (if lord { 0.77 } else { 0.36 }) * band;
                    dx = (if truth(i % 8.0) { 1.0 } else { -1.0 }) * (0.17 + reach);
                    height = (if lord { 0.48 } else { 0.35 })
                        - ((if dx < 0.0 { 0.65 } else { 0.31 }) * reach);
                } else if lord && (band > 0.65) {
                    dx = 0.09 + (dx * 0.7);
                }
            }
            // Give the long-lived flecks the same initial gust as the wisps.
            // As the gust dies, a slower eddy carries the survivors up and right.
            let gust: f64 = ease(elapsed / (0.23 + (0.04 * cos(seed))));
            let curl = sin(((seed * 1.7) + (3.2 * gust)) + (4.0 * elapsed)) - sin(seed * 1.7);
            let drift: f64 =
                ((gust * (0.23 + (0.16 * sin(seed * 4.7)))) + (0.34 * elapsed)) + (0.075 * curl);
            let lift: f64 = (gust * (0.24 + (0.17 * cos(seed * 3.0)))) + (0.38 * elapsed);
            let r: f64 = (0.009 + (0.003 * sin(seed * 7.0))) * (1.0 - (0.46 * life));
            ctx(&self.c).save();
            ctx(&self.c)
                .translate(dx + drift, (-height) - lift)
                .unwrap_throw();
            ctx(&self.c).set_global_alpha(
                ctx(&self.c).global_alpha()
                    * if coal {
                        0.38 * ember_envelope(elapsed)
                    } else if lord {
                        0.40 * crate::foes::smooth(elapsed / 0.055) * crate::foes::smooth(1. - life)
                    } else {
                        clamp(elapsed / 0.025) * (1.0 - pow(life, if linger { 3.0 } else { 2.0 }))
                    },
            );
            if (i % 5.0) == 0.0 {
                ctx(&self.c).set_global_alpha(
                    ctx(&self.c).global_alpha() * clamp(((fade + 0.035) - seconds) / 0.11),
                );
                ctx(&self.c).rotate(0.48 + (0.32 * curl)).unwrap_throw();
                ctx(&self.c)
                    .scale(
                        (if truth(i % 2.0) { -1.0 } else { 1.0 }) * (0.048 + (0.12 * life)),
                        0.09 + (0.64 * lift),
                    )
                    .unwrap_throw();
                ctx(&self.c).set_fill_style_str("#1a152843");
                ctx(&self.c).fill_with_path_2d(as_path(&self.ash_wisp));
                ctx(&self.c).rotate(0.11 * curl).unwrap_throw();
                ctx(&self.c).scale(0.55, 0.81).unwrap_throw();
                ctx(&self.c).fill_with_path_2d(as_path(&self.ash_wisp));
            } else if (i % 5.0) < 3.0 {
                ctx(&self.c).rotate(seed + (life * 5.7)).unwrap_throw();
                ctx(&self.c)
                    .scale(1.55 * r, r * (0.4 + (0.8 * cos(seed + (life * 7.0)).abs())))
                    .unwrap_throw();
                ctx(&self.c).set_fill_style(
                    &(if truth(i % 3.0) {
                        js("#211b2b")
                    } else {
                        js("#b1a29a")
                    }),
                );
                ctx(&self.c).fill_with_path_2d(as_path(&self.ash_flake));
            } else {
                let hot: bool = (i % 2.0) == 0.0;
                self.glow(
                    0.0,
                    0.0,
                    r * (if linger { 4.5 } else { 3.5 }),
                    if coal {
                        orange()
                    } else if hot {
                        gold()
                    } else {
                        js("#dc143c")
                    },
                    J::UNDEFINED,
                );
                self.ellipse(
                    0.0,
                    0.0,
                    r * 0.65,
                    r * 1.55,
                    if coal {
                        js("#f4ad63")
                    } else if hot {
                        js("#ffdf79")
                    } else {
                        js("#ff4431")
                    },
                    js(drift * 4.0),
                );
            }
            ctx(&self.c).restore();
        }
        ctx(&self.c).restore();
    }
    fn defeat(
        self: &Rc<Self>,
        m: J,
        t: f64,
        foes: J,
        _flashes: J,
        unit: f64,
        soul: J,
        cinders: J,
        skeletal: J,
        keeper: J,
    ) {
        let skeletal = if skeletal.is_undefined() {
            false
        } else {
            (skeletal).is_truthy()
        };
        let p = get(&m, "pose");
        let boss = scalar(&m, "target") == (-6.0);
        if t < scalar(&m, "start") {
            if skeletal {
                return;
            }
            // Carry the previous recoil forward while the sword travels through
            // the pack. A diving bat springs back up into the counterattack.
            let lead: J = {
                let lhs = get(&m, "before");
                if lhs.is_undefined() || lhs.is_null() {
                    p.clone()
                } else {
                    lhs
                }
            };
            let progress: f64 =
                clamp((t - scalar(&m, "tick")) / (scalar(&m, "start") - scalar(&m, "tick")));
            ctx(&self.c).save();
            ctx(&self.c)
                .translate(
                    mix(scalar(&lead, "x"), scalar(&p, "x"), progress),
                    mix(scalar(&lead, "y"), scalar(&p, "y"), progress),
                )
                .unwrap_throw();
            ctx(&self.c)
                .rotate(mix(scalar(&lead, "angle"), scalar(&p, "angle"), progress))
                .unwrap_throw();
            if boss {
                invoke(
                    &keeper,
                    &[
                        {
                            let lhs = get(&m, "keeper");
                            if lhs.is_undefined() || lhs.is_null() {
                                js(0.0)
                            } else {
                                lhs
                            }
                        },
                        {
                            let lhs = get(&p, "keeperCel");
                            if lhs.is_undefined() || lhs.is_null() {
                                js(0.0)
                            } else {
                                lhs
                            }
                        },
                        js(0.0),
                        js(0.0),
                        get(&p, "size"),
                    ],
                );
            } else {
                self.draw(
                    lookup(&lookup(&foes, get(&p, "sprite")), get(&p, "frame")),
                    0.0,
                    0.0,
                    scalar(&p, "size"),
                    get(&p, "anchor"),
                );
            }
            ctx(&self.c).restore();
            return;
        }
        let duration: f64 = if boss {
            0.948
        } else {
            0.81 + (0.052 * (scalar(&m, "id") % 3.0))
        };
        let seconds: f64 = t - scalar(&m, "start");
        let age: f64 = seconds / duration;
        if (age >= 1.0) && self.reduced {
            return;
        }
        let f: f64 = clamp(age);
        let impact: f64 = clamp((f - 0.047) * 4.0);
        let cause: f64 = {
            let lhs = get(&m, "cause");
            if lhs.is_undefined() || lhs.is_null() {
                scalar(&m, "kind")
            } else {
                num(&lhs)
            }
        };
        let color: J = {
            let lhs = lookup(&colors(), js(cause));
            if !(lhs).is_truthy() {
                gold()
            } else {
                lhs
            }
        };
        let source = p.clone();
        let sprite = scalar(&source, "sprite");
        let fallen: bool = f > 0.052;
        let frame: f64 = if fallen { 2.0 } else { scalar(&p, "frame") };
        let size: f64 = if fallen && (skeletal || (!boss)) {
            num(&lookup(
                &array(&[
                    js(0.73),
                    js(0.77),
                    js(0.53),
                    (if boss { js(1.18) } else { js(0.94) }),
                    (if boss { js(1.38) } else { js(0.88) }),
                    js(1.13),
                ]),
                js(sprite),
            ))
        } else {
            scalar(&p, "size")
        };
        let anchor: f64 = if fallen {
            num(&lookup(
                &array(&[js(0.5), js(0.46), js(0.5), js(0.55), js(0.47), js(0.47)]),
                js(sprite),
            ))
        } else {
            scalar(&p, "anchor")
        };
        let piece = || {
            if boss {
                invoke(
                    &keeper,
                    &[
                        {
                            let lhs = get(&m, "keeper");
                            if lhs.is_undefined() || lhs.is_null() {
                                js(0.0)
                            } else {
                                lhs
                            }
                        },
                        {
                            let lhs = get(&p, "keeperCel");
                            if lhs.is_undefined() || lhs.is_null() {
                                js(0.0)
                            } else {
                                lhs
                            }
                        },
                        js(0.0),
                        js(0.5),
                        js(1.0),
                        js(false),
                        js(f),
                    ],
                );
            } else {
                self.draw(
                    lookup(&lookup(&foes, js(sprite)), js(frame)),
                    0.0,
                    0.5,
                    1.0,
                    js(anchor),
                );
            }
        };
        // Pin the defeated body for a beat, then carry its momentum into a
        // knockback arc or collapse before the silhouette scatters into cinders.
        let swept: bool = (!boss) && (cause == (crate::fx::TIDE as f64));
        let crumple: bool = (!boss) && (cause == (crate::fx::BOLT as f64));
        let skid: bool =
            ((!boss) && (cause == (crate::fx::DASH as f64))) && (scalar(&p, "y") > (-0.2));
        let shatter_start: f64 = if boss {
            0.46
        } else if swept {
            0.41
        } else {
            0.357
        };
        let shatter_rate: f64 = if boss { 2.77 } else { 2.46 };
        let shatter: f64 = clamp((f - shatter_start) * shatter_rate);
        let recoil: f64 = ease(impact);
        let spacing: f64 = clamp(scalar(&m, "order") * 0.3) * (if crumple { 0.12 } else { 0.48 });
        let x: f64 = (f64::max(scalar(&p, "x"), scalar(&m, "x") * unit) + (spacing * recoil))
            + ((size * recoil)
                * (if boss {
                    0.04
                } else if crumple {
                    0.024
                } else {
                    if skid {
                        0.78
                    } else {
                        if swept {
                            0.64
                        } else {
                            0.35
                        }
                    }
                }));
        let lift: f64 = if skid {
            0.064
        } else if crumple {
            0.0
        } else {
            if swept {
                0.94
            } else {
                if sprite == 2.0 {
                    0.38
                } else {
                    0.23
                }
            }
        };
        let ground: f64 = if crumple {
            1.0 - pow(impact, 2.0)
        } else if boss {
            1.0 - recoil
        } else {
            1.0
        };
        let squash: f64 = if crumple { 1.0 - (recoil * 0.42) } else { 1.0 };
        let y: f64 = ((scalar(&p, "y") * ground)
            - ((size * lift) * sin((impact * PI) * (if swept { 0.73 } else { 1.0 }))))
            - ((size * squash) * 0.5);
        if (skid && (f < 0.37)) && (!self.reduced) {
            ctx(&self.c).save();
            ctx(&self.c).set_global_alpha(1.0 - (f / 0.37));
            self.draw(
                lookup(&cinders, js(4.0)),
                x - (size * 0.43),
                0.14,
                0.64,
                J::UNDEFINED,
            );
            for i in 1..6 {
                let i = f64::from(i);
                self.ellipse(
                    x - ((i * 0.132) * recoil),
                    ((-0.026) * i) * recoil,
                    0.079,
                    0.017,
                    gold(),
                    J::UNDEFINED,
                );
            }
            ctx(&self.c).restore();
        }
        if !self.reduced {
            // Match defeatStance's dissolve. Sprite shards lose both area and
            // opacity, leaving under 1% of the silhouette at 80% shatter.
            let lord: bool = boss && (get(&m, "keeper") == js(2.0));
            let fade: f64 = duration
                * (if skeletal {
                    if boss {
                        0.92
                    } else {
                        0.78
                    }
                } else {
                    shatter_start + (0.8 / shatter_rate)
                });
            let start: f64 = f64::min(
                fade - 0.18,
                duration
                    * (if lord {
                        0.66
                    } else if boss {
                        0.59
                    } else {
                        if scalar(&m, "target") == (-4.0) {
                            0.52
                        } else {
                            0.46
                        }
                    }),
            );
            let drift: f64 = if skeletal || lord {
                self.ash_drift
            } else {
                f64::min(self.ash_drift, 1.0 - fade)
            };
            if (seconds > start) && (seconds < (fade + drift)) {
                // The wolf and bat slide forward before settling onto the road.
                let slide: f64 = if scalar(&m, "target") == (-2.0) {
                    0.36
                } else if scalar(&m, "target") == (-3.0) {
                    0.22
                } else {
                    0.0
                };
                let scale: f64 = if boss {
                    if ({
                        let lhs = get(&m, "keeper");
                        if lhs.is_undefined() || lhs.is_null() {
                            0.0
                        } else {
                            num(&lhs)
                        }
                    } == 0.0)
                    {
                        1.24
                    } else {
                        1.12
                    }
                } else {
                    1.0
                };
                let ax: f64 = if skeletal {
                    scalar(&p, "x") + (scalar(&p, "size") * slide)
                } else {
                    x
                };
                let ay: f64 = if skeletal {
                    {
                        let lhs = get(&p, "depth");
                        if lhs.is_undefined() || lhs.is_null() {
                            0.0
                        } else {
                            num(&lhs)
                        }
                    }
                } else {
                    y + ((size * squash) * 0.5)
                };
                let radius: f64 = if skeletal {
                    scalar(&p, "size") * scale
                } else {
                    size
                };
                self.rising_ash(m.clone(), seconds, start, fade, drift, ax, ay, radius);
                if (fade + drift) > 1.0 {
                    if get(&m, "ashTail").is_undefined() {
                        put(&m, "ashTail", {
                            let record = object();
                            put(&record, "start", js(scalar(&m, "start") + 1.0));
                            put(&record, "end", js((scalar(&m, "start") + fade) + drift));
                            put(&record, "draw", {
                                let art = self.clone();
                                let mark = object();
                                for key in ["start", "id", "target", "keeper", "tick", "order"] {
                                    put(&mark, key, get(&m, key));
                                }
                                Closure::wrap(Box::new(move |time: f64| {
                                    art.rising_ash(
                                        mark.clone(),
                                        time - scalar(&mark, "start"),
                                        start,
                                        fade,
                                        drift,
                                        ax,
                                        ay,
                                        radius,
                                    )
                                })
                                    as Box<dyn Fn(f64)>)
                                .into_js_value()
                            });
                            record
                        });
                    };
                }
            }
        }
        if age >= 1.0 {
            return;
        }
        if (!skeletal) && (shatter < 1.0) {
            ctx(&self.c).save();
            ctx(&self.c).translate(x, y).unwrap_throw();
            ctx(&self.c).scale(size, size * squash).unwrap_throw();
            let fall: f64 = if boss {
                -0.04
            } else if skid {
                -0.18
            } else {
                if crumple {
                    0.09
                } else {
                    if swept {
                        1.39
                    } else {
                        0.21 + ((scalar(&m, "id") % 4.0) * 0.097)
                    }
                }
            };
            if !self.reduced {
                ctx(&self.c)
                    .rotate(mix(
                        scalar(&p, "angle"),
                        fall,
                        if swept { impact } else { recoil },
                    ))
                    .unwrap_throw();
            }
            let a: f64 = 1.0 - shatter;
            ctx(&self.c).set_global_alpha(a);
            if (!truth(shatter)) || self.reduced {
                piece();
            } else {
                for entry in items(&self.fragments) {
                    let shard: J = entry;
                    let drift: f64 = shatter
                        * (0.715 + (sin(scalar(&m, "id") + (scalar(&shard, "x") * 73.0)) * 0.32));
                    ctx(&self.c).save();
                    ctx(&self.c)
                        .translate(
                            (scalar(&shard, "x") * drift) + (0.32 * shatter),
                            ((scalar(&shard, "y") * drift) - (0.86 * shatter))
                                + (0.54 * pow(shatter, 2.0)),
                        )
                        .unwrap_throw();
                    ctx(&self.c)
                        .rotate((scalar(&shard, "y") * shatter) * 1.93)
                        .unwrap_throw();
                    ctx(&self.c).scale(a, a).unwrap_throw();
                    ctx(&self.c).clip_with_path_2d(as_path(&get(&shard, "path")));
                    piece();
                    // Ember edges trace the moving fracture before it burns away.
                    ctx(&self.c).set_stroke_style(&color);
                    ctx(&self.c).set_line_width(0.009);
                    ctx(&self.c).stroke_with_path(as_path(&get(&shard, "path")));
                    ctx(&self.c).restore();
                }
                ctx(&self.c).set_global_alpha(if lord_contact(&m) {
                    0.32 * ember_envelope(seconds - shatter_start * duration)
                } else {
                    sin(shatter * PI)
                });
                let debris: f64 = 1.0 + (shatter * 0.92);
                self.draw(lookup(&cinders, js(4.0)), 0.09, 0.47, debris, J::UNDEFINED);
            }
            if ((f < 0.214) && (scalar(&m, "kind") != (crate::fx::CUT as f64)))
                && (scalar(&m, "kind") != (crate::fx::FINISH as f64))
            {
                let sweep: f64 = ease(f * 5.0);
                ctx(&self.c)
                    .rotate(if scalar(&m, "kind") == (crate::fx::BOLT as f64) {
                        -1.34
                    } else if scalar(&m, "kind") == (crate::fx::TIDE as f64) {
                        0.63
                    } else {
                        -0.82
                    })
                    .unwrap_throw();
                ctx(&self.c).set_global_alpha(if lord_contact(&m) {
                    0.28 * crate::foes::smooth(seconds / 0.05) * crate::foes::smooth(1.0 - f * 4.76)
                } else {
                    clamp(1.0 - (f * 4.76))
                });
                self.brush(0.0, 0.0, 0.0, sweep * 1.13, 0.078, color.clone());
            }
            ctx(&self.c).restore();
        }
        if ((f < 0.354) || self.reduced) || (scalar(&m, "kind") == (crate::fx::BANISH as f64)) {
            return;
        }
        let pulse: f64 = clamp((f - 0.354) * 5.0);
        let travel: f64 = clamp((f - 0.51) / 0.49);
        // Return a single lit mote to the hero. A curved path makes its motion
        // distinct from incoming spells and gathers the visual noise quickly.
        ctx(&self.c).save();
        let mote_alpha = if lord_contact(&m) {
            0.34 * crate::foes::smooth(pulse) * crate::foes::smooth((duration - seconds) / 0.280)
        } else {
            pulse * clamp((1.0 - f) * 14.0)
        };
        ctx(&self.c).set_global_alpha(mote_alpha);
        let mote: J = self.return_light(
            x,
            y - 0.12,
            -0.08,
            -0.56,
            travel * travel,
            0.41 + (0.055 * (scalar(&m, "id") % 5.0)),
            color.clone(),
            if boss { 0.21 } else { 0.11 },
        );
        if boss || (!skeletal) {
            self.draw(
                if boss {
                    lookup(&cinders, js(5.0))
                } else {
                    soul.clone()
                },
                scalar(&mote, "x"),
                scalar(&mote, "y") + 0.048,
                if boss { 0.31 } else { 0.14 },
                J::UNDEFINED,
            );
        }
        ctx(&self.c).restore();
    }
    // A small amber core and four drifting coals replace the white
    // crossing rays on the Lord. All share one continuous light curve.
    fn ember_contact(&self, age: f64) {
        let t = age / EMBER_DURATION;
        self.glow(0., 0., 0.125, orange(), J::UNDEFINED);
        self.ellipse(0., 0., 0.034, 0.018, js("#ffc07c"), J::UNDEFINED);
        if self.reduced {
            return;
        }
        for angle in [-2.85, -0.4, 0.16, 2.68] {
            let distance = 0.045 + 0.23 * ease(t);
            let x = distance * cos(angle);
            let y = distance * sin(angle) + 0.11 * t * t;
            self.glow(x, y, 0.041, orange(), J::UNDEFINED);
            self.ellipse(x, y, 0.023, 0.009, js("#ef9a57"), js(angle + t));
        }
    }

    // Pin the brightest value to contact. Two unequal pairs of fine rays
    // follow the blades, opening clear wedges between the fighters.
    fn contact_spark(&self, age: f64, second: f64) {
        let power = contact_fade(age);
        if !truth(power) {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * power);
        let reach: f64 = if self.reduced { 0.1 } else { 0.19 };
        for entry in items(&array(&[js(0.0), js(second)])) {
            let angle = num(&entry);
            let dx = cos(angle) * reach;
            let dy = sin(angle) * reach;
            for entry in items(&array(&[js(1.0), js(-0.69)])) {
                let side = num(&entry);
                self.filament(0.0, 0.0, side * dx, side * dy, 0.0, 0.013 * power, gold());
                self.filament(
                    0.0,
                    0.0,
                    (side * dx) * 0.55,
                    (side * dy) * 0.55,
                    0.0,
                    0.006 * power,
                    js("#fff6c1"),
                );
            }
        }
        self.glow(0.0, 0.0, 0.057, gold(), J::UNDEFINED);
        ctx(&self.c).set_fill_style_str("#ffffff");
        ctx(&self.c).begin_path();
        ctx(&self.c)
            .arc(0.0, 0.0, 0.019 * power, 0.0, TAU)
            .unwrap_throw();
        ctx(&self.c).fill();
        ctx(&self.c).restore();
    }
    fn steel(&self, age: f64, parry: bool) {
        if parry && (age < 0.13) {
            let t: f64 = age / 0.13;
            let r: f64 = 0.067 + (0.103 * ease(t));
            let w: f64 = 0.014 * (1.0 - (t * t));
            self.ring(
                0.0,
                0.0,
                r,
                js("#34132b92"),
                w * 1.29,
                J::UNDEFINED,
                J::UNDEFINED,
            );
            self.ring(0.0, 0.0, r, gold(), w, J::UNDEFINED, J::UNDEFINED);
            self.ring(
                0.0,
                0.0,
                r - (w * 0.22),
                js("#fff9ce"),
                w * 0.36,
                J::UNDEFINED,
                J::UNDEFINED,
            );
        }
        let f: f64 = aftermath(age, 0.18);
        if ((parry || self.reduced) || (f < 0.0)) || (f >= 1.0) {
            return;
        }
        for entry in items(&array(&[js(-2.85), js(-0.4), js(0.16), js(2.68)])) {
            let angle = num(&entry);
            let dx = cos(angle);
            let dy = sin(angle);
            let tip: f64 = 0.095 + ((0.24 + (0.065 * dx)) * ease(f));
            let tail: f64 = tip * (0.26 + (0.74 * f));
            self.filament(
                dx * tail,
                dy * tail,
                dx * tip,
                dy * tip,
                0.0,
                0.021 * (1.0 - f),
                gold(),
            );
            self.filament(
                dx * tail,
                dy * tail,
                dx * tip,
                dy * tip,
                0.0,
                0.009 * (1.0 - f),
                js("#fffef0"),
            );
        }
    }
    fn fracture(&self, age: f64, seal: bool) {
        // Match the outgoing seal ring's radius as it takes over the break.
        let crack = ease(age / CONTACT_DURATION);
        if crack < 1.0 {
            let r: f64 = 0.087 + ((if seal { 0.24 } else { 0.116 }) * ease(crack));
            let width: f64 = 0.017 * (1.0 - crack);
            for i in 0..5 {
                let i = f64::from(i);
                let a: f64 = ((TAU * i) / 5.0) + (0.22 * crack);
                let arc: f64 = 1.15 - (0.73 * crack);
                self.ring(0.0, 0.0, r, js("#3b192c91"), width * 1.22, js(a), js(arc));
                self.ring(0.0, 0.0, r, gold(), width, js(a), js(arc));
                self.ring(
                    0.0,
                    0.0,
                    r + (width * 0.29),
                    js("#fffad5"),
                    width * 0.32,
                    js(a),
                    js(arc),
                );
            }
        }
        let f: f64 = aftermath(age, 0.235);
        if (self.reduced || (f < 0.0)) || (f >= 1.0) {
            return;
        }
        for i in steps_from(0.0, if seal { 6.0 } else { 4.0 }, 1.0, false) {
            let angle: f64 = if i == 0.0 {
                PI - 0.26
            } else {
                0.26 * (i - 3.0)
            };
            let d: f64 =
                (if seal { 0.21 } else { 0.1 }) + (ease(f) * (0.27 + (0.12 * sin(11.0 * i))));
            let size: f64 = (if truth(i % 2.0) { 0.61 } else { 1.0 }) * (1.0 - (f * f));
            ctx(&self.c).save();
            ctx(&self.c)
                .translate(d * cos(angle), (d * sin(angle)) + ((0.21 * f) * f))
                .unwrap_throw();
            ctx(&self.c)
                .rotate(angle + ((if truth(i % 2.0) { -2.0 } else { 3.0 }) * f))
                .unwrap_throw();
            ctx(&self.c).scale(size, size).unwrap_throw();
            self.line(self.splinter.clone(), js("#421633a3"), 0.006);
            ctx(&self.c).set_fill_style_str("#ffa51e");
            ctx(&self.c).fill_with_path_2d(as_path(&self.splinter));
            ctx(&self.c).set_fill_style_str("#fff6b0");
            ctx(&self.c).fill_with_path_2d(as_path(&self.facet));
            ctx(&self.c).restore();
        }
    }
    fn ink_cut(&self, age: f64) {
        let fade: f64 = 1.0 - clamp((age - debris_delay()) / 0.102);
        if fade > 0.0 {
            ctx(&self.c).save();
            ctx(&self.c)
                .scale(0.76 + (0.39 * ease(age / 0.072)), fade)
                .unwrap_throw();
            self.line(self.slash.clone(), js("#240e2899"), 0.008);
            ctx(&self.c).set_fill_style_str("#bd052f");
            ctx(&self.c).fill_with_path_2d(as_path(&self.slash));
            self.filament(-0.19, 0.012, 0.25, -0.048, -0.016, 0.026, js("#ff3547"));
            ctx(&self.c).restore();
        }
        let f: f64 = aftermath(age, 0.192);
        if (self.reduced || (f < 0.0)) || (f >= 1.0) {
            return;
        }
        for i in 0..4 {
            let i = f64::from(i);
            let a: f64 = 0.21 * (i - 1.6);
            let d: f64 = 0.11 + (ease(f) * (0.23 + (0.1 * sin(8.0 * i))));
            self.ellipse(
                d * cos(a),
                (d * sin(a)) + ((0.13 * f) * f),
                0.048 * (1.0 - f),
                0.014 * (1.0 - f),
                if truth(i % 2.0) {
                    js("#ff203b")
                } else {
                    js("#82092d")
                },
                js(a + f),
            );
        }
    }
    fn spell_stroke(&self, age: f64, water: bool) {
        let flash = contact_fade(age);
        if flash > 0.0 {
            ctx(&self.c).save();
            ctx(&self.c)
                .scale(0.8 + (0.4 * ease(age / 0.09)), flash)
                .unwrap_throw();
            if water {
                self.filament(-0.22, 0.0, 0.24, 0.0, 0.056, 0.112, js("#067fe4"));
                self.filament(-0.17, 0.0, 0.22, 0.0, 0.041, 0.065, js("#eaffff"));
                self.filament(-0.14, -0.014, 0.14, -0.11, 0.05, 0.032, aqua());
            } else {
                self.line(self.fork.clone(), js("#0955c7b3"), 0.029);
                self.line(self.fork.clone(), aqua(), 0.02);
                ctx(&self.c).set_fill_style_str("#f3ffff");
                ctx(&self.c).fill_with_path_2d(as_path(&self.fork));
            }
            ctx(&self.c).restore();
        }
        let f: f64 = aftermath(age, 0.206);
        if (self.reduced || (f < 0.0)) || (f >= 1.0) {
            return;
        }
        for i in 0..5 {
            let i = f64::from(i);
            let a: f64 = if water {
                0.36 * (i - 2.0)
            } else {
                (i * TAU) / 5.0
            };
            let d: f64 = 0.072 + ((0.21 + (0.08 * cos(i * 9.0))) * ease(f));
            let size: f64 = 1.0 - f;
            ctx(&self.c).save();
            ctx(&self.c)
                .translate(
                    d * cos(a),
                    (d * sin(a)) + (if water { (0.16 * f) * f } else { 0.0 }),
                )
                .unwrap_throw();
            ctx(&self.c).rotate(a).unwrap_throw();
            ctx(&self.c).scale(size, size).unwrap_throw();
            if water {
                self.filament(-0.09, 0.0, 0.021, 0.0, 0.0, 0.032, aqua());
                self.ellipse(0.0, 0.0, 0.024, 0.016, js("#eaffff"), J::UNDEFINED);
            } else {
                ctx(&self.c).scale(0.32, 0.31).unwrap_throw();
                ctx(&self.c).set_fill_style(
                    &(if truth(i % 2.0) {
                        js("#edffff")
                    } else {
                        aqua()
                    }),
                );
                ctx(&self.c).fill_with_path_2d(as_path(&self.fork));
            }
            ctx(&self.c).restore();
        }
    }
    fn discharge(&self, m: J, age: f64, x: f64, y: f64) {
        // A narrow fork traces the current without a second additive bloom.
        let fade = cold_contact(age);
        let hue = if crate::flag(&get(&m, "held"), "soaked") {
            aqua()
        } else {
            violet()
        };
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * fade);
        self.line(self.fork.clone(), hue, 0.018);
        ctx(&self.c).restore();
    }
    fn vapor(&self, point: J, u: f64) {
        let open: f64 = if self.reduced { 0.78 } else { ease(u * 2.6) };
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(
            ctx(&self.c).global_alpha()
                * (if self.reduced { 0.13 } else { 0.21 })
                * crate::foes::smooth(u / 0.32)
                * crate::foes::smooth((1. - u) / 0.68),
        );
        ctx(&self.c).save();
        ctx(&self.c)
            .translate(scalar(&point, "x"), scalar(&point, "y"))
            .unwrap_throw();
        ctx(&self.c)
            .scale(1.38 + (1.16 * open), 1.29 + (1.42 * open))
            .unwrap_throw();
        ctx(&self.c).rotate(-0.13).unwrap_throw();
        print_cel(
            self.c.clone(),
            self.hiss.clone(),
            js("#c1f7ff"),
            js("#102048"),
            0.026,
        );
        ctx(&self.c).set_fill_style_str("#ffffff");
        ctx(&self.c).fill_with_path_2d(as_path(&self.billow));
        // Split the two banks at the hot seam. The center stays white as
        // the leading roll peels back over the breaker.
        self.filament(0.0, 0.0, -0.062, -0.238, 0.038, 0.089, js("#ffffff"));
        self.filament(-0.014, -0.034, -0.279, -0.211, 0.052, 0.018, js("#eaffff"));
        self.filament(0.024, -0.032, 0.178, -0.193, -0.05, 0.022, js("#ffffff"));
        self.star(0.0, 0.0, 0.106 * (1.0 - u), js("#ffdb69"), js(-0.19));
        self.star(0.0, 0.0, 0.075 * (1.0 - u), js("#ffffff"), js(-0.19));
        ctx(&self.c).restore();
        if !self.reduced {
            // Spray separates on impact. Only the steam follows the hot
            // blade when the Lord snaps his guard back above his shoulder.
            ctx(&self.c)
                .translate(
                    scalar(&get(&point, "origin"), "x"),
                    scalar(&get(&point, "origin"), "y"),
                )
                .unwrap_throw();
            for i in 0..9 {
                let i = f64::from(i);
                let f: f64 = clamp(((u + 0.09) - ((i % 3.0) * 0.035)) * 1.04);
                if (!truth(f)) || (f == 1.0) {
                    continue;
                }
                let angle: f64 = ((-3.36) + (i * 0.453)) + (0.09 * sin(5.0 * i));
                let r: f64 = ((0.59 + (0.16 * sin(8.0 * i))) - (0.54 * sin(angle))) * ease(f);
                let size: f64 = (0.62 + (0.22 * cos(4.0 * i))) * (1.0 - (f * f));
                ctx(&self.c).save();
                ctx(&self.c)
                    .translate(r * cos(angle), (r * sin(angle)) + ((0.16 * f) * f))
                    .unwrap_throw();
                ctx(&self.c).rotate(angle).unwrap_throw();
                ctx(&self.c).scale(size, size).unwrap_throw();
                print_cel(
                    self.c.clone(),
                    self.bead.clone(),
                    js("#3be3f2"),
                    js("#102048"),
                    0.023,
                );
                ctx(&self.c).set_fill_style_str("#fff");
                ctx(&self.c).fill_with_path_2d(as_path(&self.glint));
                ctx(&self.c).restore();
            }
        }
        ctx(&self.c).restore();
    }
    fn dash_burst(&self, age: f64) {
        let u: f64 = if self.reduced { 0.5 } else { ease(age / 0.18) };
        ctx(&self.c).save();
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * 0.69);
        ctx(&self.c)
            .scale(0.65 + (0.34 * u), 1.04 - (0.61 * u))
            .unwrap_throw();
        print_cel(
            self.c.clone(),
            dash_slash(),
            js("#ff2616"),
            js("#23082199"),
            0.031,
        );
        print_cel(
            self.c.clone(),
            dash_edge(),
            js("#fffdeb"),
            js("#ff9a1e"),
            0.024,
        );
        ctx(&self.c).restore();
        if !self.reduced {
            for i in 0..9 {
                let i = f64::from(i);
                let a: f64 = ((i - 4.0) * 0.145) + (0.059 * sin(i * 13.0));
                let d: f64 = (0.24 + (u * 0.62)) * (1.0 + (0.27 * sin(i * 13.0)));
                self.brush(
                    d * cos(a),
                    d * sin(a),
                    a,
                    0.36 - (u * 0.26),
                    0.052 - (u * 0.033),
                    if truth(i % 2.0) {
                        gold()
                    } else {
                        js("#ff1234")
                    },
                );
            }
        }
        let size: f64 = 0.26 - (0.14 * u);
        self.star(0.0, 0.0, size, js("#630c3096"), js(1.19));
        self.star(0.0, 0.0, size * 0.84, gold(), js(1.19));
        self.star(0.0, 0.0, size * 0.45, js("#ffefad"), js(0.36));
    }
    fn burst(&self, m: J, t: f64, mut x: f64, mut y: f64) {
        let age: f64 = t - scalar(&m, "start");
        if (crate::flag(&m, "steam") && (age >= 0.0)) && (age < steam_duration()) {
            self.vapor(get(&m, "steam"), age / steam_duration());
        }
        if (scalar(&m, "kind") == (crate::fx::REFLECT as f64))
            || ((scalar(&m, "kind") == (crate::fx::HIT as f64)) && (!crate::flag(&m, "damage")))
        {
            method(
                &self.bloom,
                "reflect",
                &[
                    js(age),
                    {
                        let lhs = get(&get(&m, "contact"), "x");
                        if lhs.is_undefined() || lhs.is_null() {
                            js(x)
                        } else {
                            lhs
                        }
                    },
                    {
                        let lhs = get(&get(&m, "contact"), "y");
                        if lhs.is_undefined() || lhs.is_null() {
                            js(y)
                        } else {
                            lhs
                        }
                    },
                ],
            );
        }
        if crate::flag(&m, "contact") {
            x = scalar(&get(&m, "contact"), "x");
            y = scalar(&get(&m, "contact"), "y");
        }
        if ((((age < 0.0) || (age >= EMBER_DURATION)) || (!crate::flag(&m, "target")))
            || crate::flag(&m, "breaksSeal"))
            || crate::flag(&m, "parried")
        {
            return;
        }
        let k = scalar(&m, "kind");
        if k == (crate::fx::BOLT as f64) {
            if age < CONTACT_DURATION {
                self.discharge(m.clone(), age, x, y);
            }
            return;
        }
        let r#type: J = contact_type(m.clone());
        let crate::combat_fx::Weight {
            weight,
            sweep,
            slam,
            moon,
            ..
        } = crate::combat_fx::response(&m);
        let water: bool = ({
            let lhs = get(&m, "cause");
            if lhs.is_undefined() || lhs.is_null() {
                k
            } else {
                num(&lhs)
            }
        } == (crate::fx::TIDE as f64))
            || ((k == (crate::fx::HIT as f64))
                && ((get(&m, "attack") == js(crate::attack::ORB as f64))
                    || (get(&m, "attack") == js(crate::attack::RAIN as f64))));
        let axis: f64 = {
            let lhs = get(&get(&m, "contact"), "angle");
            if lhs.is_undefined() || lhs.is_null() {
                if r#type.clone() == js("magic") {
                    if water {
                        -0.91
                    } else {
                        -1.39
                    }
                } else if (k == (crate::fx::HIT as f64)) && (!sweep) {
                    if slam {
                        -2.78
                    } else {
                        -2.63
                    }
                } else {
                    strike_angle(k, sweep)
                }
            } else {
                num(&lhs)
            }
        };
        if (k == (crate::fx::DASH as f64)) && grounded(get(&m, "before")) {
            self.road_break(x, scalar(&get(&m, "before"), "y"), age / 0.27, k);
        }
        ctx(&self.c).save();
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).rotate(axis).unwrap_throw();
        ctx(&self.c).set_line_join("round");
        ctx(&self.c).set_line_cap("butt");
        if moon {
            eclipse_cuts(self.c.clone(), age, self.reduced, true);
        }
        let size: f64 = (if self.reduced { 0.67 } else { 1.0 }) * (0.84 + (0.17 * weight));
        ctx(&self.c).scale(size, size).unwrap_throw();
        let cold = cold_light(k) || cold_light(scalar(&m, "cause"));
        if keeper_contact(&m) && !cold && !water && !moon && r#type != js("magic") {
            let gain = if self.reduced { 0.12 } else { 0.19 };
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * gain * keeper_pulse(age));
            self.ember_contact(age);
            ctx(&self.c).restore();
            return;
        }
        let alpha = if cold {
            cold_contact(age) * if self.reduced { 0.62 } else { 1.0 }
        } else {
            (if self.reduced { 0.42 } else { 0.68 }) * contact_fade(age)
        };
        let exposure = if keeper_contact(&m) { 0.39 } else { 1. };
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * alpha * exposure);
        ctx(&self.c).save();
        let signature: bool = (((k == (crate::fx::DASH as f64))
            || (get(&m, "cause") == js(crate::fx::FURY as f64)))
            || (get(&m, "cause") == js(crate::fx::STORM as f64)))
            || (get(&m, "cause") == js(crate::fx::FROST as f64));
        ctx(&self.c).set_global_alpha(
            ctx(&self.c).global_alpha()
                * ((if signature { 0.69 } else { 1.0 })
                    * (1.0 - ((if slam { 0.47 } else { 0.27 }) * weight))),
        );
        if ((k == (crate::fx::DASH as f64)) && (!moon)) && (age < 0.18) {
            ctx(&self.c).save();
            // Carry sparks with the moving body even if the blade rolls back.
            ctx(&self.c)
                .rotate(strike_angle(k, false) - axis)
                .unwrap_throw();
            self.dash_burst(age);
            ctx(&self.c).restore();
        }
        {
            let key_value = r#type.clone();
            if key_value == js("steel") {
                self.steel(age, k == (crate::fx::PARRY as f64));
            } else if key_value == js("armor") {
                self.fracture(age, k == (crate::fx::BREAK as f64));
            } else if key_value == js("ink") {
                self.ink_cut(age);
            } else if key_value == js("magic") {
                // Leave the keeper's hands visible during the first guard beat.
                if (k == (crate::fx::TIDE as f64)) && (scalar(&m, "target") == 6.0) {
                    ctx(&self.c).scale(0.62, 0.78).unwrap_throw();
                    if crate::flag(&m, "steam") {
                        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * 0.62);
                    }
                }
                self.spell_stroke(age, water);
            } else {
                {
                    let color: J = if r#type.clone() == js("guard") {
                        jade()
                    } else {
                        {
                            let lhs = lookup(&colors(), {
                                let lhs = get(&m, "cause");
                                if lhs.is_undefined() || lhs.is_null() {
                                    js(k)
                                } else {
                                    lhs
                                }
                            });
                            if !(lhs).is_truthy() {
                                gold()
                            } else {
                                lhs
                            }
                        }
                    };
                    let fade: f64 = 1.0 - clamp(age / 0.164);
                    if fade > 0.0 {
                        self.glow(0.0, 0.0, 0.14 * fade, color.clone(), J::UNDEFINED);
                        self.brush(0.0, 0.0, 0.0, 0.21, 0.071 * fade, color.clone());
                    }
                }
            }
        }
        ctx(&self.c).restore();
        // A small fixed pin holds the eye at the wound while debris departs.
        if (r#type.clone() == js("steel")) || (r#type.clone() == js("armor")) {
            self.contact_spark(
                age,
                if get(&get(&m, "contact"), "crossing") == J::UNDEFINED {
                    1.22
                } else {
                    scalar(&get(&m, "contact"), "crossing") - axis
                },
            );
        } else if (age < CONTACT_DURATION)
            && ((((r#type.clone() == js("ink")) || (r#type.clone() == js("magic")))
                || (r#type.clone() == js("guard")))
                || (k == (crate::fx::REFLECT as f64)))
        {
            let r: f64 = 0.074 * contact_fade(age);
            let tint: J = if r#type.clone() == js("ink") {
                orange()
            } else if r#type.clone() == js("magic") {
                aqua()
            } else {
                jade()
            };
            self.star(
                0.0,
                0.0,
                r,
                if moon {
                    js("#fff8e1")
                } else if r#type.clone() == js("ink") {
                    red()
                } else {
                    tint.clone()
                },
                J::UNDEFINED,
            );
            self.glow(0.0, 0.0, r * 0.83, tint.clone(), J::UNDEFINED);
            self.ellipse(0.0, 0.0, r * 0.24, r * 0.19, js("#fffef9"), J::UNDEFINED);
        }
        ctx(&self.c).restore();
    }
    fn spell_color(&self, e: J) -> J {
        if ((scalar(&e, "move") == (crate::attack::ORB as f64))
            || (scalar(&e, "move") == (crate::attack::RAIN as f64)))
            || (scalar(&e, "move") == (crate::attack::WALL as f64))
        {
            return aqua();
        }
        if scalar(&e, "move") == (crate::attack::BARRAGE as f64) {
            return jade();
        }
        if scalar(&e, "move") == (crate::attack::VOLLEY as f64) {
            violet()
        } else {
            orange()
        }
    }
    fn lacquer(&self, feint: bool, urgent: bool) -> J {
        let tile: J = canvas();
        put(&tile, "width", {
            put(&tile, "height", 144.0);
            scalar(&tile, "height")
        });
        let g: J = context(&tile);
        ctx(&g).translate(72.0, 72.0).unwrap_throw();
        ctx(&g).scale(46.0, 46.0).unwrap_throw();
        let metal = js(ctx(&g).create_linear_gradient(-0.8, -1.0, 0.34, 1.35));
        for entry in items(&method(
            &array(&[
                js("#61361e"),
                js("#fff1ad"),
                js("#f2b53d"),
                js("#55281a"),
                js("#f9bd54"),
                js("#fff7cd"),
            ]),
            "entries",
            &[],
        )) {
            let source = entry;
            let pos = num(&lookup(&source, js(0.0)));
            let tint: J = lookup(&source, js(1.0));
            gradient(&metal)
                .add_color_stop((pos / 5.0) as f32, &text(&tint))
                .unwrap_throw();
        }
        ctx(&g).set_line_join("round");
        ctx(&g).set_stroke_style_str("#190610");
        ctx(&g).set_line_width(0.135);
        ctx(&g).stroke_with_path(as_path(&self.brass));
        ctx(&g).set_fill_style(&metal);
        ctx(&g).fill_with_path_2d(as_path(&self.brass));
        ctx(&g).set_fill_style_str("#260f19");
        ctx(&g).begin_path();
        ctx(&g).arc(0.0, 0.0, 1.1, 0.0, TAU).unwrap_throw();
        ctx(&g).fill();
        let gem = js(ctx(&g)
            .create_radial_gradient(-0.25, -0.49, 0.0, 0.0, 0.0, 0.94)
            .unwrap_throw());
        gradient(&gem)
            .add_color_stop(
                0.0_f32,
                &text(
                    &(if feint {
                        js("#e584ff")
                    } else if urgent {
                        js("#ffad29")
                    } else {
                        js("#ff5337")
                    }),
                ),
            )
            .unwrap_throw();
        gradient(&gem)
            .add_color_stop(
                0.42_f32,
                &text(
                    &(if feint {
                        js("#ab32d7")
                    } else if urgent {
                        js("#ff4424")
                    } else {
                        js("#ba0517")
                    }),
                ),
            )
            .unwrap_throw();
        gradient(&gem)
            .add_color_stop(
                0.9_f32,
                &text(
                    &(if feint {
                        js("#38123f")
                    } else if urgent {
                        js("#990519")
                    } else {
                        js("#51031c")
                    }),
                ),
            )
            .unwrap_throw();
        gradient(&gem)
            .add_color_stop(1.0_f32, "#1d0916")
            .unwrap_throw();
        ctx(&g).set_fill_style(&gem);
        ctx(&g).begin_path();
        ctx(&g).arc(0.0, 0.0, 0.88, 0.0, TAU).unwrap_throw();
        ctx(&g).fill();
        ctx(&g).set_stroke_style_str("#fff7d56a");
        ctx(&g).set_line_width(0.042);
        ctx(&g).begin_path();
        ctx(&g).arc(0.0, 0.0, 0.738, -2.84, -1.92).unwrap_throw();
        ctx(&g).stroke();
        let mark: J = if feint {
            self.doubt.clone()
        } else {
            self.blade.clone()
        };
        ctx(&g).set_stroke_style_str("#4e0e10");
        ctx(&g).set_line_width(0.072);
        ctx(&g).stroke_with_path(as_path(&mark));
        ctx(&g).set_fill_style_str("#fff9d8");
        ctx(&g).fill_with_path_2d(as_path(&mark));
        ctx(&g).begin_path();
        ctx(&g).move_to(0.0, 0.34);
        ctx(&g).line_to(0.176, 0.526);
        ctx(&g).line_to(0.0, 0.72);
        ctx(&g).line_to(-0.176, 0.526);
        ctx(&g).close_path();
        ctx(&g).stroke();
        ctx(&g).fill();
        ctx(&g).set_fill_style_str("#fffed3");
        ctx(&g).fill_with_path_2d(as_path(&self.notch));
        tile.clone()
    }
    fn ground(&self, e: J, fraction: f64) {
        // The scene also calls this for the leader of a displaced HUD clock.
        *self.lead_id.borrow_mut() = get(&e, "id");
        if ((scalar(&e, "kind") != 6.0) && (!crate::flag(&e, "leader")))
            && (scalar(&e, "move") != (crate::attack::SLAM as f64))
        {
            return;
        }
        let source = warning_phase(e.clone(), fraction);
        let f = scalar(&source, "progress");
        let feint: bool = crate::flag(&source, "feint");
        let hue: J = if feint { violet() } else { red() };
        let extent: f64 = if feint { 0.48 } else { 0.65 };
        ctx(&self.c).save();
        ctx(&self.c).scale(extent, extent * 0.205).unwrap_throw();
        ctx(&self.c).set_global_alpha((0.61 + (0.36 * f)) * ease(f * 5.0));
        self.glow(0.0, 0.0, 1.58, hue.clone(), js(true));
        self.ellipse(
            0.0,
            0.0,
            1.0,
            0.995,
            if feint {
                js("#380b76ad")
            } else {
                js("#70041294")
            },
            J::UNDEFINED,
        );
        for i in 0..11 {
            let i = f64::from(i);
            let a: f64 = (i * TAU) / 11.0;
            let b: f64 = (a + 0.29) + (0.21 * sin(i * 35.0));
            self.filament(
                1.02 * cos(a),
                1.02 * sin(a),
                1.1 * cos(b),
                1.1 * sin(b),
                -0.05,
                0.03,
                hue.clone(),
            );
        }
        for entry in items(&array(&[js(-1.0), js(1.0)])) {
            let side = num(&entry);
            ctx(&self.c).save();
            ctx(&self.c).scale(side, 1.0).unwrap_throw();
            let phase: f64 = if self.reduced { 0.0 } else { f * 0.61 };
            for i in 0..3 {
                let i = f64::from(i);
                let a: f64 = (((i * PI) / 3.0) + phase) - 0.82;
                self.ring(0.0, 0.0, 1.08, js("#ffba71"), 0.018, js(a), js(0.71));
                self.star(0.78 * cos(a), 0.78 * sin(a), 0.083, js("#ffe5a4"), js(a));
            }
            ctx(&self.c).restore();
        }
        ctx(&self.c).restore();
        warning_rim(ctx(&self.c), e.clone(), fraction);
        if self.reduced {
            return;
        }
        ctx(&self.c).save();
        ctx(&self.c)
            .set_global_composite_operation("lighter")
            .unwrap_throw();
        ctx(&self.c).set_global_alpha(0.34 + (0.48 * f));
        for i in 0..9 {
            let i = f64::from(i);
            let phase: f64 = ((f * 2.85) + (i * 0.618)) % 1.0;
            let x: f64 = (sin(i * 46.45) * extent) * (1.0 - (0.14 * phase));
            self.ellipse(
                x,
                (-0.027) - (phase * 0.21),
                0.008,
                0.018 * (1.0 - phase),
                if truth(i % 3.0) { hue.clone() } else { gold() },
                js(phase * 0.41),
            );
        }
        ctx(&self.c).restore();
    }
    fn telegraph(&self, e: J, p: J, t: f64, fraction: f64, primary: bool) {
        let source = warning_phase(e.clone(), fraction);
        let f = scalar(&source, "progress");
        let feint: bool = crate::flag(&source, "feint");
        let urgent: bool = crate::flag(&source, "urgent");
        let color: J = self.spell_color(e.clone());
        let boss = scalar(&e, "kind") == 6.0;
        let rain = scalar(&e, "move") == (crate::attack::RAIN as f64);
        let wave = scalar(&e, "move") == (crate::attack::WAVE as f64);
        let shot: bool = (((wave || rain) || (scalar(&e, "move") == (crate::attack::ORB as f64)))
            || (scalar(&e, "move") == (crate::attack::VOLLEY as f64)))
            || (scalar(&e, "move") == (crate::attack::BARRAGE as f64));
        ctx(&self.c).save();
        let gain: f64 = warning_gain(
            e.clone(),
            fraction,
            primary || (get(&e, "id") == self.lead_id.borrow().clone()),
        );
        ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * gain);
        // A displaced clock gets a second call with shot=0. Keep the sight
        // at the original hand and release it when the arrow starts moving.
        let crossfire = scalar(&e, "move") == (crate::attack::CROSSFIRE as f64);
        if ((crossfire || (scalar(&e, "move") == (crate::attack::SNIPE as f64)))
            && (scalar(&e, "shot") < 0.0))
            && ((scalar(&e, "tell") - fraction) >= num(&lookup(&flight_ticks(), get(&e, "move"))))
        {
            let x: f64 = f64::max(0.61, scalar(&p, "x") - (scalar(&p, "size") * 0.31));
            let y = scalar(&p, "y") - (scalar(&p, "size") * 0.56);
            let lift: f64 = if crossfire {
                0.21 + (0.19 * scalar(&e, "slot"))
            } else {
                0.075
            };
            let sight = js(Path2d::new().unwrap_throw());
            as_path(&sight).move_to(x, y);
            as_path(&sight).quadratic_curve_to(
                (x + 0.085) / 2.0,
                ((y - 0.51) / 2.0) - (2.0 * lift),
                0.085,
                -0.51,
            );
            self.line(sight.clone(), js("#bc131583"), 0.027);
            self.line(sight.clone(), js("#ffddb4b7"), 0.008);
        }
        if shot && (scalar(&e, "shot") < 0.0) {
            let charge: f64 = clamp(f * 2.0);
            let radius: f64 =
                ((if crate::flag(&e, "leader") { 0.12 } else { 0.2 }) * charge) + 0.034;
            let x = scalar(&p, "x")
                - ((if rain {
                    0.0
                } else if wave {
                    0.24
                } else {
                    if scalar(&p, "frame") == 1.0 {
                        0.52
                    } else {
                        0.29
                    }
                }) * scalar(&p, "size"));
            let y = scalar(&p, "y")
                - (scalar(&p, "size")
                    * (if rain {
                        0.86
                    } else if wave {
                        0.72
                    } else {
                        0.57
                    }));
            self.glow(x, y, radius * 1.85, color.clone(), js(true));
            self.star(x, y, radius, js("#fffdf0"), js(t * 4.0));
            if !self.reduced {
                for j in 0..8 {
                    let j = f64::from(j);
                    let a: f64 = ((j * 0.37) + (t * 1.45)) % 1.0;
                    let r: f64 = radius * (1.0 + (2.85 * a));
                    let angle: f64 = (t * 3.0) + (j * 2.4);
                    self.ellipse(
                        x + (r * cos(angle)),
                        y + (r * sin(angle)),
                        0.045,
                        0.016,
                        if truth(j % 2.0) {
                            color.clone()
                        } else {
                            js("#fff5bf")
                        },
                        js(angle),
                    );
                }
            }
        }
        if rain && (scalar(&e, "shot") < 0.0) {
            let charge: f64 = ease(f * 2.0);
            let y: f64 = -2.11;
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * charge);
            for i in -1..=1 {
                let i = f64::from(i);
                let x: f64 = i * 0.41;
                self.glow(x, y - ((i * i) * 0.09), 0.25, aqua(), J::UNDEFINED);
                self.star(x, y - ((i * i) * 0.09), 0.12, js("#fff"), js(PI / 2.0));
                self.ellipse(x, y + 0.23, 0.012, 0.21, js("#b3fdffa3"), J::UNDEFINED);
            }
        }
        if !primary {
            ctx(&self.c).restore();
            return;
        }
        let r: f64 = if boss {
            0.15
        } else if crate::flag(&e, "leader") {
            0.135
        } else {
            0.113
        };
        let source = self.callout_anchor(
            scalar(&p, "x"),
            ((scalar(&p, "y") - scalar(&p, "size"))
                - (r * (if crate::flag(&e, "chain") { 1.83 } else { 1.57 })))
                - (if boss { 0.25 } else { 0.0 }),
            js("warning"),
        );
        let x = scalar(&source, "x");
        let y = scalar(&source, "y");
        let size: f64 = r
            * (if self.reduced {
                1.0
            } else {
                1.0 + (0.125 * ease((f - 0.64) * 4.0))
            });
        ctx(&self.c).set_global_alpha(1.0);
        ctx(&self.c).translate(x, y).unwrap_throw();
        ctx(&self.c).scale(size, size).unwrap_throw();
        let accent: J = if scalar(&e, "chain") == 1.0 {
            orange()
        } else if scalar(&e, "chain") == 2.0 {
            aqua()
        } else {
            if scalar(&e, "chain") == 4.0 {
                jade()
            } else {
                color.clone()
            }
        };
        if urgent || crate::flag(&e, "chain") {
            ctx(&self.c).set_global_alpha(if urgent { 0.73 } else { 0.48 });
            self.glow(
                0.0,
                0.0,
                2.05,
                if urgent { red() } else { accent.clone() },
                js(true),
            );
            ctx(&self.c).set_global_alpha(1.0);
        }
        if crate::flag(&e, "chain") || crate::flag(&e, "leader") {
            for entry in items(&array(&[js(-1.0), js(1.0)])) {
                let side = num(&entry);
                ctx(&self.c).save();
                ctx(&self.c).scale(side, 1.0).unwrap_throw();
                ctx(&self.c).set_fill_style(&accent);
                self.line(self.fin.clone(), js("#22131be3"), 0.14);
                ctx(&self.c).fill_with_path_2d(as_path(&self.fin));
                self.line(self.fin.clone(), js("#fff0a4"), 0.047);
                self.star(1.39, -0.093, 0.165, js("#fff6ce"), js(-0.6));
                ctx(&self.c).restore();
            }
        }
        let reach: f64 = 72.0 / 46.0;
        ctx(&self.c)
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                lookup(
                    &self.emblems,
                    if feint {
                        js(2.0)
                    } else if urgent {
                        js(1.0)
                    } else {
                        js(0.0)
                    },
                )
                .unchecked_ref(),
                -reach,
                -reach,
                reach * 2.0,
                reach * 2.0,
            )
            .unwrap_throw();
        let arc: f64 = (1.0 - f) * TAU;
        self.ring(
            0.0,
            0.0,
            0.97,
            if urgent { js("#fff4bb") } else { js("#ffcc5e") },
            0.179,
            js((-PI) / 2.0),
            js(arc),
        );
        let sx: f64 = 0.97 * sin(arc);
        let sy: f64 = (-0.97) * cos(arc);
        self.star(sx, sy, 0.265, js("white"), js(arc));
        ctx(&self.c).restore();
    }
    fn projectile(&self, e: J, p: J, t: f64, fraction: f64, cinders: J) {
        // The windup clock already includes this tick's movement. Interpolate
        // toward the next position so the leading edge arrives on the hit tick.
        let rain = scalar(&e, "move") == (crate::attack::RAIN as f64);
        let wave = scalar(&e, "move") == (crate::attack::WAVE as f64);
        let barrage = scalar(&e, "move") == (crate::attack::BARRAGE as f64);
        let frames: f64 = {
            let lhs = lookup(&flight_ticks(), get(&e, "move"));
            if lhs.is_undefined() || lhs.is_null() {
                22.0
            } else {
                num(&lhs)
            }
        };
        let a: f64 = clamp((scalar(&e, "tell") - fraction) / frames);
        let color: J = self.spell_color(e.clone());
        ctx(&self.c).save();
        if rain {
            for i in -1..=1 {
                let i = f64::from(i);
                let x: f64 = i * (0.1 + (0.31 * a));
                let y: f64 = mix(-0.49, (-2.11) - ((i * i) * 0.09), 1.0 - pow(1.0 - a, 2.0));
                let size: f64 = if truth(i) { 0.32 } else { 0.5 };
                self.glow(x, y, size * 0.88, aqua(), J::UNDEFINED);
                self.draw(lookup(&cinders, js(5.0)), x, y + 0.043, size, J::UNDEFINED);
                self.star(x, y, size * 0.22, js("#fff8da"), js(PI / 2.0));
            }
            ctx(&self.c).restore();
            return;
        }
        if wave {
            let x: f64 = fire_wave_edge(scalar(&p, "x"), a);
            let rise: f64 = ease((1.0 - a) * 4.0);
            let size: f64 = (0.41 + (0.47 * rise)) + (0.014 * sin(t * 4.0));
            // Keep the leading edge on the hit clock. Thin the trailing plume
            // where the wave overlaps either fighter at launch and contact.
            let clear: f64 = ease(f64::min(a, 1.0 - a) / 0.31);
            if scalar(&e, "kind") == 6. {
                ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (0.32 + 0.21 * clear));
            }
            self.glow(x + 0.31, -0.21, 0.43, orange(), J::UNDEFINED);
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (0.63 + (0.29 * clear)));
            self.draw(lookup(&cinders, js(1.0)), x, 0.0, size, js(0.0));
            ctx(&self.c).set_global_alpha(ctx(&self.c).global_alpha() * (0.48 + (0.28 * clear)));
            self.draw(
                lookup(&cinders, js(4.0)),
                x + 0.49,
                0.05,
                size * 1.04,
                J::UNDEFINED,
            );
            ctx(&self.c).restore();
            return;
        }
        let x: f64 = mix(
            0.09,
            f64::max(0.85, scalar(&p, "x") - (scalar(&p, "size") * 0.5)),
            pow(a, 0.82),
        );
        let height: f64 = if barrage {
            0.19 + (0.11 * scalar(&e, "slot"))
        } else {
            0.24
        };
        let y: f64 =
            mix(-0.5, scalar(&p, "y") - (scalar(&p, "size") * 0.55), a) - (height * sin(PI * a));
        ctx(&self.c).translate(x, y).unwrap_throw();
        if barrage {
            ctx(&self.c).scale(0.71, 0.71).unwrap_throw();
        }
        // The forward cusp is the hit point. Keep the trailing ink behind it.
        let flick: f64 = if self.reduced {
            0.0
        } else {
            0.032 * sin(4.0 * t)
        };
        self.brush(0.34, flick, 0.08, 0.42, 0.143, color.clone());
        self.brush(0.44, (-flick) - 0.073, -0.19, 0.29, 0.048, color.clone());
        self.glow(0.0, 0.0, 0.29, color.clone(), J::UNDEFINED);
        self.crescent(0.0, 0.0, PI, 0.192, 0.073, js("#26132e"));
        self.crescent(0.0, 0.0, PI, 0.174, 0.042, js("#fff8dc"));
        self.brush(0.015, 0.011, -0.49, 0.13, 0.115, color.clone());
        ctx(&self.c).restore();
    }
}

#[wasm_bindgen(js_name=canvasArt)]
pub fn canvas_art(c: &Context, reduced: bool) -> J {
    let mut instance = CanvasArt::default();
    instance.c = c.clone().into();
    instance.reduced = reduced;
    instance.bloom = blossom(instance.c.clone(), instance.reduced);
    // The scene sends each formation link and archer sight as a stack
    // of strokes on one path. Keep the common underdrawing quiet. The
    // captain's link and each bow's sight get their timed accents separately.
    instance.underdrawing = RefCell::new(J::UNDEFINED);
    instance.haloes = construct("Map", &[]);
    // Split bristles leave a sliver of the background between the two tips.
    instance.stroke_body = js(Path2d::new_with_path_string(concat!(
        "M-1 .32 Q-.39 -.72 .28 -.4 L.16 -.23 Q.57 -.39 1 -.92 Q.82 -.3 .39 .09 L.69 -.06 ",
        "Q.1 .76 -.59 .32 L-.28 .51 Z",
    ))
    .unwrap_throw());
    instance.bristles = js(Path2d::new_with_path_string(concat!(
        "M-.96 .63 Q-.43 .22 .05 .55 Q-.25 .54 -.96 .63 M-.21 -.57 Q.51 -.83 .81 -1.12 ",
        "Q.53 -.68 -.21 -.57",
    ))
    .unwrap_throw());
    instance.stones = stone_chips(instance.c.clone());
    instance.dust = crate::stage::dust_bank();
    // The broken fault stays in the paving. Only the pressure front expands.
    instance.fault = js(Path2d::new().unwrap_throw());
    for i in 0..7 {
        let i = f64::from(i);
        let a: f64 = (i * 0.91) + (0.12 * sin(i * 11.0));
        let r: f64 = 0.38 + (0.12 * cos(i * 8.0));
        as_path(&instance.fault).move_to(0.06 * cos(a), 0.012 * sin(a));
        as_path(&instance.fault).line_to((0.54 * r) * cos(a + 0.31), (0.12 * r) * sin(a + 0.31));
        for j in 0..6 {
            let j = f64::from(j);
            let angle: f64 = a + (0.118 * j);
            let reach: f64 = r * (1.0 + (0.12 * sin((j * 16.0) + i)));
            as_path(&instance.fault).line_to(reach * cos(angle), (0.21 * reach) * sin(angle));
        }
        as_path(&instance.fault).line_to((1.48 * r) * cos(a + 0.47), (0.31 * r) * sin(a + 0.47));
    }
    // Every shard is a wedge of the actual defeated sprite. Clip paths are
    // reused across kills, with a diagonal fracture across the point of impact.
    instance.fragments = {
        let values = js_sys::Array::new();
        for index in 0..(9.0 as usize) {
            values.push(&(|| {
                let _: J = J::UNDEFINED;
                let i = num(&js(index as f64));
                let a: f64 = ((i * TAU) / 9.0) - 0.55;
                let b: f64 = a + (TAU / 9.0);
                let path = js(Path2d::new().unwrap_throw());
                as_path(&path).move_to(0.0, 0.0);
                for entry in items(&array(&[
                    array(&[js(a), js(0.28)]),
                    array(&[js(a - 0.19), js(0.45)]),
                    array(&[js(a), js(2.0)]),
                    array(&[js(b), js(2.0)]),
                    array(&[js(b - 0.19), js(0.45)]),
                    array(&[js(b), js(0.28)]),
                ])) {
                    let source = entry;
                    let angle = num(&lookup(&source, js(0.0)));
                    let r = num(&lookup(&source, js(1.0)));
                    as_path(&path).line_to(r * cos(angle), r * sin(angle));
                }
                as_path(&path).close_path();
                {
                    let record = object();
                    put(&record, "path", path.clone());
                    put(&record, "x", js(cos((a + b) * 0.5)));
                    put(&record, "y", js(sin((a + b) * 0.5)));
                    record
                }
            })());
        }
        js(values)
    };
    instance.ash_flake =
        js(Path2d::new_with_path_string("M-1 -.3 L.3 -.6 L1 .2 L-.45 .5Z").unwrap_throw());
    instance.ash_wisp=js(Path2d::new_with_path_string("M0 0 C-.8 -.17 .64 -.41 .12 -.64 Q-.31 -.85 .38 -1 Q.03 -.84 .46 -.64 C1 -.36 -.24 -.23 0 0").unwrap_throw());
    instance.ash_drift = 0.36;
    // The scene draws travelling cuts, spell leaders and the expanding seal.
    // Keep this layer local to the wound and open its center after the hold.
    instance.splinter = js(Path2d::new_with_path_string(
        "M-.067 .013 L-.018 -.023 .052 -.006 .024 .017Z",
    )
    .unwrap_throw());
    instance.facet = js(Path2d::new_with_path_string(
        "M-.067 .013 L-.018 -.023 .052 -.006 -.009 -.004Z",
    )
    .unwrap_throw());
    instance.slash = js(Path2d::new_with_path_string(concat!(
        "M-.28 .026 Q-.12 -.036 .012 -.033 L-.04 -.077 .082 -.035 .044 -.028 .32 -.069 ",
        "Q.126 .003 .054 .008 L.145 .036 .009 .021 -.126 .058 -.076 .025Z",
    ))
    .unwrap_throw());
    instance.fork = js(Path2d::new_with_path_string(concat!(
        "M-.26 .042 L-.039 -.049 -.055 -.008 .063 -.02 .027 .012 .26 -.038 -.012 .062 ",
        ".002 .019 -.108 .047 -.082 .005Z",
    ))
    .unwrap_throw());
    // The narrow throat stays on the blade. Roll the leading edge back
    // into the wave while the smaller lobe peels off to the right.
    instance.hiss = js(Path2d::new_with_path_string(concat!(
        "M0 .012 Q-.038 -.074 -.19 -.104 Q-.159 -.111 -.137 -.105 C-.302 -.162 -.219 ",
        "-.294 -.132 -.243 C-.129 -.372 .055 -.386 .05 -.262 Q.124 -.295 .138 -.223 Q.188 ",
        "-.174 .088 -.122 Q.112 -.151 .093 -.166 Q.044 -.143 .014 -.063 L.122 -.105Z",
    ))
    .unwrap_throw());
    instance.billow = js(Path2d::new_with_path_string(concat!(
        "M.002 -.007 Q-.043 -.112 -.161 -.142 C-.287 -.2 -.165 -.295 -.13 -.2 Q-.123 ",
        "-.238 -.082 -.239 C-.121 -.252 -.092 -.326 -.035 -.328 C.04 -.337 .056 -.236 ",
        "-.019 -.244 Q.009 -.218 .044 -.241 C.113 -.292 .168 -.202 .112 -.173 Q.126 -.21 ",
        ".077 -.208 Q.015 -.201 .01 -.106 Q.005 -.142 -.039 -.156 Q0 -.112 .002 -.007Z",
    ))
    .unwrap_throw());
    instance.bead = js(
        Path2d::new_with_path_string("M-.077 0 L.009 -.027 Q.067 .003 .019 .023Z").unwrap_throw(),
    );
    instance.glint =
        js(Path2d::new_with_path_string("M-.052 0 L.009 -.02 .028 -.004Z").unwrap_throw());
    // The red lacquer hangs over the attacker's head. Keep the brass clock
    // separate from the pendant so the counter color cannot obscure time left.
    instance.blade = js(Path2d::new_with_path_string(
        "M0 -0.79 Q.12 -.76 .22 -.63 L.068 .18 L-.065 .24 L-.22 -.59 Z",
    )
    .unwrap_throw());
    instance.doubt = js(Path2d::new_with_path_string(concat!(
        "M-.4 -.42 C-.34 -.96 .52 -.92 .4 -.33 Q.37 -.14 .15 -.04 L.05 .22 L-.11 .22 ",
        "Q-.16 -.05 .055 -.27 C.28 -.54 -.15 -.71 -.19 -.31 Z",
    ))
    .unwrap_throw());
    instance.fin = js(Path2d::new_with_path_string(
        "M.7 -.26 Q1.36 -.21 1.91 -.93 L1.64 -.25 L1.84 -.38 Q1.45 .26 .85 .44 Z",
    )
    .unwrap_throw());
    instance.brass = js(Path2d::new_with_path_string(
        "M0 -1.38 L1.13 -.32 L1.1 .37 L0 1.47 L-1.1 .37 L-1.13 -.32 Z",
    )
    .unwrap_throw());
    instance.notch =
        js(Path2d::new_with_path_string("M-.16 1.07 L0 1.37 L.16 1.07 L0 1.16 Z").unwrap_throw());
    instance.emblems = array(&[
        instance.lacquer(false, false),
        instance.lacquer(false, true),
        instance.lacquer(true, false),
    ]);
    // Project onto the causeway below the player. The two live edges converge
    // exactly at impact and hold still when a Winter Seal freezes the tell.
    instance.lead_id = RefCell::new(J::UNDEFINED);
    let state = Rc::new(instance);
    let api = object();
    put(&api, "draw", {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: J, arg1: f64, arg2: f64, arg3: f64, arg4: J| {
                instance.draw(arg0, arg1, arg2, arg3, arg4)
            }) as Box<dyn Fn(J, f64, f64, f64, J)>,
        )
        .into_js_value()
    });
    put(&api, "brush", {
        let instance = state.clone();
        Closure::wrap(Box::new(
            move |arg0: f64, arg1: f64, arg2: f64, arg3: f64, arg4: f64, arg5: J| {
                instance.brush(arg0, arg1, arg2, arg3, arg4, arg5)
            },
        ) as Box<dyn Fn(f64, f64, f64, f64, f64, J)>)
        .into_js_value()
    });
    put(&api, "filament", {
        let instance = state.clone();
        Closure::wrap(Box::new(
            move |arg0: f64, arg1: f64, arg2: f64, arg3: f64, arg4: f64, arg5: f64, arg6: J| {
                instance.filament(arg0, arg1, arg2, arg3, arg4, arg5, arg6)
            },
        ) as Box<dyn Fn(f64, f64, f64, f64, f64, f64, J)>)
        .into_js_value()
    });
    put(&api, "returnLight", {
        let instance = state.clone();
        Closure::wrap(Box::new(
            move |arg0: f64,
                  arg1: f64,
                  arg2: f64,
                  arg3: f64,
                  arg4: f64,
                  arg5: f64,
                  arg6: J,
                  arg7: f64| {
                instance.return_light(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7)
            },
        )
            as Box<dyn Fn(f64, f64, f64, f64, f64, f64, J, f64) -> J>)
        .into_js_value()
    });
    put(&api, "footDust", {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: f64, arg1: f64, arg2: f64, arg3: bool| {
                instance.foot_dust(arg0, arg1, arg2, arg3)
            }) as Box<dyn Fn(f64, f64, f64, bool)>,
        )
        .into_js_value()
    });
    put(&api, "crescent", {
        let instance = state.clone();
        Closure::wrap(Box::new(
            move |arg0: f64, arg1: f64, arg2: f64, arg3: f64, arg4: f64, arg5: J| {
                instance.crescent(arg0, arg1, arg2, arg3, arg4, arg5)
            },
        ) as Box<dyn Fn(f64, f64, f64, f64, f64, J)>)
        .into_js_value()
    });
    put(&api, "line", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: J, arg1: J, arg2: f64| {
            instance.scene_line(arg0, arg1, arg2)
        }) as Box<dyn Fn(J, J, f64)>)
        .into_js_value()
    });
    put(&api, "ring", {
        let instance = state.clone();
        Closure::wrap(Box::new(
            move |arg0: f64, arg1: f64, arg2: f64, arg3: J, arg4: f64, arg5: J, arg6: J| {
                instance.ring(arg0, arg1, arg2, arg3, arg4, arg5, arg6)
            },
        ) as Box<dyn Fn(f64, f64, f64, J, f64, J, J)>)
        .into_js_value()
    });
    put(&api, "ellipse", {
        let instance = state.clone();
        Closure::wrap(Box::new(
            move |arg0: f64, arg1: f64, arg2: f64, arg3: f64, arg4: J, arg5: J| {
                instance.ellipse(arg0, arg1, arg2, arg3, arg4, arg5)
            },
        ) as Box<dyn Fn(f64, f64, f64, f64, J, J)>)
        .into_js_value()
    });
    put(&api, "glow", {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: f64, arg1: f64, arg2: f64, arg3: J, arg4: J| {
                instance.glow(arg0, arg1, arg2, arg3, arg4)
            }) as Box<dyn Fn(f64, f64, f64, J, J)>,
        )
        .into_js_value()
    });
    put(&api, "star", {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: f64, arg1: f64, arg2: f64, arg3: J, arg4: J| {
                instance.star(arg0, arg1, arg2, arg3, arg4)
            }) as Box<dyn Fn(f64, f64, f64, J, J)>,
        )
        .into_js_value()
    });
    put(&api, "defeat", {
        let instance = state.clone();
        Closure::wrap(Box::new(
            move |arg0: J, arg1: f64, arg2: J, arg3: J, arg4: f64, arg5: J, arg6: J, arg7: J| {
                instance.defeat(
                    arg0,
                    arg1,
                    arg2,
                    arg3,
                    arg4,
                    arg5,
                    arg6,
                    lookup(&arg7, js(0.0)),
                    lookup(&arg7, js(1.0)),
                )
            },
        ) as Box<dyn Fn(J, f64, J, J, f64, J, J, J)>)
        .into_js_value()
    });
    put(&api, "burst", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: J, arg1: f64, arg2: f64, arg3: f64| {
            instance.burst(arg0, arg1, arg2, arg3)
        }) as Box<dyn Fn(J, f64, f64, f64)>)
        .into_js_value()
    });
    put(&api, "calloutAnchor", {
        let instance = state.clone();
        Closure::wrap(Box::new(move |arg0: f64, arg1: f64, arg2: J| {
            instance.callout_anchor(arg0, arg1, arg2)
        }) as Box<dyn Fn(f64, f64, J) -> J>)
        .into_js_value()
    });
    put(&api, "telegraph", {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: J, arg1: J, arg2: f64, arg3: f64, arg4: bool| {
                instance.telegraph(arg0, arg1, arg2, arg3, arg4)
            }) as Box<dyn Fn(J, J, f64, f64, bool)>,
        )
        .into_js_value()
    });
    put(&api, "ground", {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: J, arg1: f64| instance.ground(arg0, arg1)) as Box<dyn Fn(J, f64)>,
        )
        .into_js_value()
    });
    put(&api, "projectile", {
        let instance = state.clone();
        Closure::wrap(
            Box::new(move |arg0: J, arg1: J, arg2: f64, arg3: f64, arg4: J| {
                instance.projectile(arg0, arg1, arg2, arg3, arg4)
            }) as Box<dyn Fn(J, J, f64, f64, J)>,
        )
        .into_js_value()
    });
    api
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tide_opacity_and_height_dissolve_over_320_ms() {
        for (age, expected) in [
            (0., 0.),
            (0.060, 0.14),
            (0.120, 0.28),
            (0.266, 0.28),
            (0.346, 0.118125),
            (0.426, 0.035),
            (0.506, 0.004375),
            (0.586, 0.0),
        ] {
            assert!((tide_alpha(age) - expected).abs() < 1e-12);
        }
        for lift in [0.0, 0.6, 0.87] {
            let peak = tide_height(0.266, lift);
            for ms in 266..586 {
                let age = ms as f64 / 1000.;
                let next = age + 0.001;
                assert!(tide_alpha(age) > tide_alpha(next));
                let drop = (tide_height(age, lift) - tide_height(next, lift)) / peak;
                assert!(drop > 0.0 && drop < 0.005);
            }
            assert!(tide_alpha(0.585) < 2e-8);
            assert!(tide_height(0.585, lift) < 0.00005);
            assert_eq!(tide_height(0.586, lift), 0.0);
            assert_eq!(tide_alpha(0.586), 0.0);
        }
    }

    #[test]
    fn tide_composite_gain_is_bounded_at_25_hz() {
        for ms in -40..=586 {
            let age = ms as f64 / 1000.;
            let alpha = tide_alpha(age);
            assert!((0.0..=0.55).contains(&alpha));
            assert!((tide_alpha(age + 0.040) - alpha).abs() < 0.18);
        }
        for ms in 75..=327 {
            let age = ms as f64 / 1000.;
            assert_eq!(tide_front(age, 4.), wave_front(age, 4.));
        }
        assert_eq!(tide_front(0.387, 4.), tide_front(0.586, 4.));
    }

    #[test]
    fn tide_lighten_stays_below_a_tenth_on_static_srgb() {
        // Bound every channel independently over every 8-bit backdrop.
        // This isolates the crest from scenery motion and other lamps.
        let linear = |v: f64| {
            let s = v / 255.;
            if s <= 0.04045 {
                s / 12.92
            } else {
                ((s + 0.055) / 1.055).powf(2.4)
            }
        };
        let mut bound = 0.0;
        for (channel, weight) in [(0x98, 0.2126), (0xd4, 0.7152), (0xc6, 0.0722)] {
            let max_step = (0..=255)
                .map(|v| {
                    let bright = mix(v as f64, v.max(channel) as f64, TIDE_PEAK).ceil();
                    linear(bright) - linear(v as f64)
                })
                .fold(0.0, f64::max);
            bound += weight * max_step;
        }
        assert!(bound < 0.1, "crest luminance step {bound}");
    }

    #[test]
    fn keeper_exposure_has_one_gradual_peak() {
        assert_eq!(keeper_pulse(0.), 0.);
        assert_eq!(keeper_pulse(0.12), 1.);
        assert_eq!(keeper_pulse(EMBER_DURATION), 0.);
        for ms in 0..300 {
            let t = ms as f64 / 1000.;
            let delta = keeper_pulse(t + 0.001) - keeper_pulse(t);
            assert!(if ms < 120 { delta >= 0. } else { delta <= 0. });
            assert!((keeper_pulse(t + 0.04) - keeper_pulse(t)).abs() < 0.49);
        }
    }

    #[test]
    fn ember_pulse_has_one_peak_and_a_quarter_second_decay() {
        assert_eq!(ember_envelope(0.), 0.);
        assert_eq!(ember_envelope(0.050), 1.);
        assert_eq!(ember_envelope(0.300), 0.);
        for ms in 0..300 {
            let delta = ember_envelope((ms + 1) as f64 / 1000.) - ember_envelope(ms as f64 / 1000.);
            assert!(if ms < 50 { delta > 0. } else { delta < 0. });
        }
    }

    #[test]
    fn cold_effects_open_and_dissipate_smoothly() {
        for (rise, end) in [
            (45, 240),
            (80, 240),
            (180, 550),
            (65, 380),
            (80, 530),
            (100, 230),
        ] {
            let mut previous = 0.;
            for ms in 0..=end {
                let age = ms as f64 / 1000.;
                let value = cold_pulse(age, rise as f64 / 1000., end as f64 / 1000.);
                assert!((0.0..=0.45).contains(&value));
                if ms == 0 || ms == end {
                    assert_eq!(value, 0.);
                }
                if ms <= rise {
                    assert!(value >= previous);
                } else {
                    assert!(value <= previous);
                }
                previous = value;
            }
        }
    }

    fn queue(track: &mut Track<()>, ink: Ink, start: f64) {
        track.queue(|| {
            Some(Accent {
                mark: (),
                ink,
                start,
            })
        });
    }

    #[test]
    fn all_tiers_stay_within_screen_alpha_and_luminance_budget() {
        for ink in [
            Ink::Steel,
            Ink::Seal,
            Ink::Surge,
            Ink::Moon,
            Ink::Winter,
            Ink::Sun,
            Ink::Boss,
        ] {
            let mut previous = 0.0;
            for ms in 0..=700 {
                let age = ms as f64 / 1000.0;
                let alpha = ink.sample(age).map_or(0.0, |s| s.tint_alpha);
                assert!((0.0..=0.14).contains(&alpha));
                assert!((alpha + MIST_ALPHA) * 2.4 / 1.055 < 0.10);
                if ink.tier() < 3 || ms == 0 || ms >= 620 {
                    assert_eq!(alpha, 0.0);
                } else if ms == 220 {
                    assert_eq!(alpha, MAX_TINT_ALPHA);
                }
                assert!(if ms <= 220 {
                    alpha >= previous
                } else {
                    alpha <= previous
                });
                previous = alpha;
            }
        }
    }

    #[test]
    fn consecutive_hits_cannot_preempt_or_replay_after_cooldown() {
        let mut track = Track::new(false);
        for (start, ink) in [
            (5.7, Ink::Boss),
            (5.0, Ink::Steel),
            (5.01, Ink::Seal),
            (5.025, Ink::Winter),
            (5.649, Ink::Sun),
            (5.68, Ink::Steel),
        ] {
            queue(&mut track, ink, start);
        }
        assert!(track.sample(4.99).is_none());
        assert_eq!(track.sample(5.04).unwrap().0.ink, Ink::Steel);
        assert!(track.sample(5.69).is_none());
        assert_eq!(track.sample(5.7).unwrap().0.ink, Ink::Boss);
        for ms in 1..=699 {
            queue(&mut track, Ink::Moon, 5.7 + ms as f64 / 1000.0);
        }
        assert!(track.sample(6.399).is_none());
        track.reset();
        assert!(track.sample(6.4).is_none());
    }

    #[test]
    fn no_inversion_or_paper_phase_in_impact_renderer() {
        // Guard both the exported frame and the canvas operations consuming it.
        let fx = include_str!("combat_fx.rs")
            .split("#[cfg(test)]")
            .next()
            .unwrap();
        for source in [
            fx,
            include_str!("stage_light.rs"),
            include_str!("scene.rs"),
            include_str!("overlays.rs"),
        ] {
            for op in [
                "\"paper\"",
                "invert(",
                "set_filter(",
                "\"difference\"",
                "\"exclusion\"",
                "impact_vignette(",
            ] {
                assert!(!source.contains(op), "unexpected impact operation {op}");
            }
        }
        for ms in 0..620 {
            let s = Ink::Winter.sample(ms as f64 / 1000.0).unwrap();
            assert!((0.0..=1.0).contains(&s.progress));
            assert_eq!(s.contact_alpha > 0.0, ms < 240);
        }
    }

    #[test]
    fn reduced_motion_skips_even_signature_planning() {
        let mut track = Track::<()>::new(true);
        track.queue(|| panic!("reduced motion must skip the batch"));
        assert!(track.sample(1.0).is_none());
    }

    #[test]
    fn only_physical_blades_can_open_a_moon_strike() {
        let kinds: Vec<_> = (1..=23).filter(|&k| blade_strike(k as f64)).collect();
        assert_eq!(kinds, [1, 2, 3, 11]);
        assert!(debris_delay() > 2.0 / 60.0);
        assert_eq!(aftermath(debris_delay(), 0.24), 0.0);
    }

    #[test]
    fn fire_wave_approaches_the_same_contact_from_any_range() {
        for caster in [0.4, 2.0, 5.0] {
            assert_eq!(fire_wave_edge(caster, 0.0), 0.078);
            let end = fire_wave_edge(caster, 1.0);
            assert!((end - (caster - 0.84).max(1.81)).abs() < 1e-12);
            assert!((0.078..end).contains(&fire_wave_edge(caster, 0.5)));
        }
    }

    #[test]
    fn ash_sweeps_from_below_the_sole_past_the_crown() {
        for (kind, keeper, start, end) in [
            (1.0, None, -0.45, 0.86),
            (3.0, None, -0.35, 1.16),
            (6.0, Some(2.0), -0.35, 1.11),
            (6.0, Some(0.0), -0.35, 1.03),
        ] {
            let mut y = ash_height(kind, keeper, 0.0);
            assert!((y - start).abs() < 1e-12);
            for i in 1..=100 {
                let next = ash_height(kind, keeper, i as f64 / 100.0);
                assert!(next > y);
                y = next;
            }
            assert!((y - end).abs() < 1e-12);
        }
    }
}
