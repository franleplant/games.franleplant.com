//! Presentation clocks, foot paths and keyframe easing in seconds.
use crate::{
    attack, field, flag,
    foes::{clamp, mix},
    fx,
};
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;
pub(crate) const FPS: f64 = crate::FPS as f64;
// Missing timestamps differ from zero (the first drawing).
pub(crate) fn optional(v: &JsValue, k: &str) -> f64 {
    field(v, k).and_then(|x| x.as_f64()).unwrap_or(f64::NAN)
}
pub(crate) fn active(x: f64) -> bool {
    x != 0. && !x.is_nan()
}
pub(crate) fn fallback(x: f64, default: f64) -> f64 {
    if x.is_nan() {
        default
    } else {
        x
    }
}

#[wasm_bindgen(js_name=imminentSwing)]
pub fn imminent_swing(swing: f64, dash: f64, enemies: &[f64]) -> bool {
    // Five ticks of warning buy a readable coil before the release.
    swing <= 5.
        && !active(dash)
        && enemies
            .chunks_exact(3)
            .any(|e| e[0] > swing || e[1] - 5. * (e[2] - e[1]).max(0.) <= 215.)
}
#[derive(Clone, Copy)]
pub(crate) struct Enemy {
    pub(crate) present: bool,
    pub(crate) id: f64,
    pub(crate) kind: f64,
    pub(crate) x: f64,
    pub(crate) tell: f64,
    pub(crate) stun: f64,
    pub(crate) attack: f64,
    pub(crate) windup: f64,
    pub(crate) open: f64,
    pub(crate) retreat: f64,
    pub(crate) leader: f64,
    pub(crate) slot: f64,
}
impl Default for Enemy {
    fn default() -> Self {
        Self {
            present: false,
            id: f64::NAN,
            kind: f64::NAN,
            x: f64::NAN,
            tell: f64::NAN,
            stun: f64::NAN,
            attack: f64::NAN,
            windup: f64::NAN,
            open: f64::NAN,
            retreat: f64::NAN,
            leader: f64::NAN,
            slot: f64::NAN,
        }
    }
}
impl Enemy {
    pub(crate) fn read(v: &JsValue) -> Self {
        if v.is_null() || v.is_undefined() {
            return Self::default();
        }
        Self {
            present: true,
            id: optional(v, "id"),
            kind: optional(v, "kind"),
            x: optional(v, "x"),
            tell: optional(v, "tell"),
            stun: optional(v, "stun"),
            attack: optional(v, "move"),
            windup: optional(v, "windup"),
            open: optional(v, "open"),
            retreat: optional(v, "retreat"),
            leader: optional(v, "leader"),
            slot: optional(v, "slot"),
        }
    }
}

#[derive(Clone, Copy)]
pub(crate) struct Pose {
    pub(crate) sprite: f64,
    pub(crate) x: f64,
    pub(crate) y: f64,
    pub(crate) size: f64,
    pub(crate) depth: f64,
}
impl Default for Pose {
    fn default() -> Self {
        Self {
            sprite: f64::NAN,
            x: f64::NAN,
            y: f64::NAN,
            size: f64::NAN,
            depth: f64::NAN,
        }
    }
}
impl Pose {
    pub(crate) fn read(v: &JsValue) -> Self {
        if v.is_null() || v.is_undefined() {
            return Self::default();
        }
        Self {
            sprite: optional(v, "sprite"),
            x: optional(v, "x"),
            y: optional(v, "y"),
            size: optional(v, "size"),
            depth: optional(v, "depth"),
        }
    }
}

#[derive(Clone, Copy)]
pub(crate) struct Mark {
    pub(crate) present: bool,
    pub(crate) kind: f64,
    pub(crate) attack: f64,
    pub(crate) cause: f64,
    pub(crate) target: f64,
    pub(crate) id: f64,
    pub(crate) damage: f64,
    pub(crate) keeper: f64,
    pub(crate) start: f64,
    pub(crate) pose: Pose,
    pub(crate) breaks_seal: bool,
    pub(crate) parried: bool,
}
impl Default for Mark {
    fn default() -> Self {
        Self {
            present: false,
            kind: f64::NAN,
            attack: f64::NAN,
            cause: f64::NAN,
            target: f64::NAN,
            id: f64::NAN,
            damage: f64::NAN,
            keeper: f64::NAN,
            start: f64::NAN,
            pose: Pose::default(),
            breaks_seal: false,
            parried: false,
        }
    }
}
impl Mark {
    pub(crate) fn read(v: &JsValue) -> Self {
        if v.is_null() || v.is_undefined() {
            return Self::default();
        }
        Self {
            present: true,
            kind: optional(v, "kind"),
            attack: optional(v, "attack"),
            cause: optional(v, "cause"),
            target: optional(v, "target"),
            id: optional(v, "id"),
            damage: optional(v, "damage"),
            keeper: optional(v, "keeper"),
            start: optional(v, "start"),
            pose: Pose::read(&field(v, "pose").unwrap_or_default()),
            breaks_seal: flag(v, "breaksSeal"),
            parried: flag(v, "parried"),
        }
    }
}

#[derive(Clone, Copy)]
pub(crate) struct Cast {
    pub(crate) end: f64,
    pub(crate) crest: f64,
    pub(crate) lift: f64,
}
impl Default for Cast {
    fn default() -> Self {
        Self {
            end: f64::NAN,
            crest: f64::NAN,
            lift: f64::NAN,
        }
    }
}
impl Cast {
    pub(crate) fn read(v: &JsValue) -> Self {
        if v.is_null() || v.is_undefined() {
            return Self::default();
        }
        Self {
            end: optional(v, "end"),
            crest: optional(v, "crest"),
            lift: optional(v, "lift"),
        }
    }
}

#[derive(Clone, Copy, Default)]
pub(crate) struct Step {
    pub(crate) x: f64,
    pub(crate) y: f64,
    pub(crate) frame: f64,
    pub(crate) turn: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct SandalRoll {
    pub(crate) x: f64,
    pub(crate) y: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct SprintFoot {
    pub(crate) x: f64,
    pub(crate) z: f64,
    pub(crate) y: f64,
    pub(crate) pitch: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct GuardCoil {
    pub(crate) step: f64,
    pub(crate) load: f64,
    pub(crate) catch_blade: f64,
    pub(crate) roll: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct ReadyGuard {
    pub(crate) right: f64,
    pub(crate) left: f64,
    pub(crate) shift: f64,
    pub(crate) crouch: f64,
    pub(crate) yaw: f64,
    pub(crate) pelvis: f64,
    pub(crate) twist: f64,
    pub(crate) bank: f64,
    pub(crate) lean: f64,
    pub(crate) look: f64,
    pub(crate) head_turn: f64,
    pub(crate) wind: f64,
    pub(crate) arm: f64,
    pub(crate) elbow: f64,
    pub(crate) blade: f64,
    pub(crate) sweep: f64,
    pub(crate) spread: f64,
    pub(crate) off: f64,
    pub(crate) bend: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct StopPhase {
    pub(crate) catch_step: f64,
    pub(crate) rock: f64,
    pub(crate) settle: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct ParryPhase {
    pub(crate) phase: f64,
    pub(crate) shock: f64,
    pub(crate) load: f64,
    pub(crate) answer: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct HitPhase {
    pub(crate) recoil: f64,
    pub(crate) lag: f64,
    pub(crate) flight: f64,
    pub(crate) fold: f64,
    pub(crate) catch_step: f64,
    pub(crate) reset: f64,
    pub(crate) settle: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct Touchdown {
    pub(crate) roll: f64,
    pub(crate) load: f64,
    pub(crate) land: f64,
    pub(crate) fold: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct DashPhase {
    pub(crate) vault: f64,
    pub(crate) coil: f64,
    pub(crate) drive: f64,
    pub(crate) flight: f64,
    pub(crate) brake: f64,
    pub(crate) skid_roll: f64,
    pub(crate) plant: f64,
    pub(crate) whip: f64,
    pub(crate) hop: f64,
    pub(crate) recoil: f64,
    pub(crate) roll: f64,
    pub(crate) settle: f64,
    pub(crate) fold: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct RecoveryPhase {
    pub(crate) wide: f64,
    pub(crate) settle: f64,
    pub(crate) roll: f64,
    pub(crate) load: f64,
    pub(crate) land: f64,
    pub(crate) fold: f64,
    pub(crate) gather: f64,
    pub(crate) spring: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct FollowThrough {
    pub(crate) compression: f64,
    pub(crate) overshoot: f64,
    pub(crate) recovery: f64,
}

#[derive(Clone, Copy, Default)]
pub(crate) struct CutLink {
    pub(crate) hold: f64,
    pub(crate) release: f64,
    pub(crate) load: f64,
}

// Use one curve for the sword and the contact time of every target it crosses.
// The last third of the animation is the rebound, ending back in guard.
pub(crate) const LAUNCH: f64 = 0.056;
pub(crate) const TRAVERSE: f64 = 0.19;
#[wasm_bindgen(js_name=cutTime)]
pub fn cut_time(x: f64, end: f64) -> f64 {
    LAUNCH + TRAVERSE * clamp((x - 0.41) / end)
}

#[wasm_bindgen(js_name=tideTime)]
pub fn tide_time(x: f64, edge: f64) -> f64 {
    0.075 + 0.252 * clamp((x - 0.2) / edge)
}

#[wasm_bindgen(js_name=waveFront)]
pub fn wave_front(t: f64, edge: f64) -> f64 {
    0.2 + edge * ((t - 0.075) / 0.252)
}
pub(crate) fn smooth(x: f64) -> f64 {
    let f = clamp(x);
    f * f * (3.0 - 2.0 * f)
}

// Ankle displacement about the same contact point used by the sole shadow.
#[wasm_bindgen(js_name=sandalRoll)]
pub fn sandal_roll_js(angle: f64) -> Vec<f64> {
    let v = sandal_roll(angle);
    vec![v.x, v.y]
}
pub(crate) fn sandal_roll(angle: f64) -> SandalRoll {
    let c = f64::cos(angle);
    let s = f64::sin(angle);
    SandalRoll {
        x: 0.091 * (1.0 - c) + 0.04 * s,
        y: 0.091 * s + 0.04 * (c - 1.0),
    }
}

// Touch the ball down already moving at road speed. Lower the heel, then
// peel it up about that same point before folding the shin under the hip.
#[wasm_bindgen(js_name=sprintFoot)]
pub fn sprint_foot_js(cycle: f64, stride: f64, yaw: f64) -> Vec<f64> {
    let v = sprint_foot(cycle, stride, yaw);
    vec![v.x, v.z, v.y, v.pitch]
}
pub(crate) fn sprint_foot(cycle: f64, stride: f64, yaw: f64) -> SprintFoot {
    let t = cycle - f64::floor(cycle);
    let support = 0.51;
    let catch_toe = 1.0 - smooth(t / 0.105) + smooth((t - 0.88) / 0.12);
    let peel = smooth((t - 0.29) / (support - 0.29));
    let fold = smooth((t - support) / 0.157) * (1.0 - smooth((t - 0.667) / 0.24));
    let roll = 0.12 * catch_toe + 0.64 * peel * (1.0 - smooth((t - support) / 0.31));
    let pitch = roll + 0.35 * fold;
    // The heel leads the knee. Keep it behind the belt at maximum flexion,
    // then open the shin and sweep back into the next contact.
    let swing = clamp((t - support) / (1.0 - support));
    let travel = stride * (0.225 - t + smooth(swing));
    let lift = 0.093 * fold + 0.036 * (PI * swing).sin().powi(2);
    SprintFoot {
        x: travel * f64::cos(yaw) + sandal_roll(roll).x - 0.028 * fold,
        z: travel * f64::sin(yaw),
        y: sandal_roll(pitch).y + lift,
        pitch: -pitch,
    }
}
pub(crate) const GUARD_BEAT: f64 = 2.62;
// Step the rear foot out first. The shoulders turn against the belt,
// then the lead heel rises around the ball as the point comes up.
#[wasm_bindgen(js_name=guardCoil)]
pub fn guard_coil_js(progress: f64) -> Vec<f64> {
    let v = guard_coil(progress);
    vec![v.step, v.load, v.catch_blade, v.roll]
}
pub(crate) fn guard_coil(progress: f64) -> GuardCoil {
    let step = smooth(progress / 0.43);
    let load = smooth((progress - 0.12) / 0.73);
    let catch_blade = smooth((progress - 0.54) / 0.46);
    GuardCoil {
        step,
        load,
        catch_blade,
        roll: 0.23 * catch_blade,
    }
}

// Keep both soles planted. Transfer weight over two breaths, with the
// sword shoulder rising a little after the belt. Keep the portrait stiller.
#[wasm_bindgen(js_name=readyGuard)]
pub fn ready_guard_js(time: f64, menu: bool) -> Vec<f64> {
    let v = ready_guard(time, menu);
    vec![
        v.right,
        v.left,
        v.shift,
        v.crouch,
        v.yaw,
        v.pelvis,
        v.twist,
        v.bank,
        v.lean,
        v.look,
        v.head_turn,
        v.wind,
        v.arm,
        v.elbow,
        v.blade,
        v.sweep,
        v.spread,
        v.off,
        v.bend,
    ]
}
pub(crate) fn ready_guard(time: f64, menu: bool) -> ReadyGuard {
    let beat = time * GUARD_BEAT;
    let sway = (if menu { 0.32 } else { 1.0 }) * f64::sin(0.5 * beat - 0.38);
    let breath = f64::sin(beat) + 0.14 * f64::sin(2.0 * beat);
    let follow = f64::sin(beat - 0.52);
    // Let the point finish rising after the ribs. A slower transfer
    // through the knees keeps successive breaths from tracing one loop.
    let settle = if menu {
        0.0
    } else {
        f64::sin(0.31 * beat - 0.21)
    };
    let wrist = if menu { 0.0 } else { f64::sin(beat - 0.87) };
    ReadyGuard {
        right: -0.166,
        left: 0.19,
        shift: 0.018 + 0.014 * sway + 0.006 * settle,
        crouch: (if menu { 0.052 } else { 0.066 }) - 0.006 * breath + 0.004 * sway + 0.003 * settle,
        yaw: (if menu { -0.49 } else { -0.36 }),
        pelvis: -0.14 - 0.035 * sway,
        twist: 0.21 + 0.041 * sway + 0.019 * follow,
        bank: 0.042 + 0.015 * breath - 0.01 * settle,
        lean: (if menu { 0.105 } else { 0.165 }) - 0.014 * breath + 0.018 * sway,
        look: 0.041 - 0.005 * breath + 0.006 * sway,
        head_turn: 0.02 * sway - 0.005 * follow,
        wind: 0.14 + 0.057 * follow,
        arm: (if menu { 0.95 } else { 0.78 }) + 0.026 * follow,
        elbow: 0.85 - 0.018 * breath,
        blade: (if menu { 0.47 } else { 0.39 }) + 0.018 * follow + 0.023 * wrist,
        sweep: (if menu { 0.12 } else { 0.07 - 0.034 * settle }),
        spread: 0.13,
        off: 0.18 + 0.016 * follow,
        bend: 1.25 - 0.022 * breath,
    }
}

// The forward sole catches the body first. The shoulders continue past
// the belt, rock back, then lower as the rear foot takes weight again.
#[wasm_bindgen(js_name=stopPhase)]
pub fn stop_phase_js(age: f64) -> Vec<f64> {
    let v = stop_phase(age);
    vec![v.catch_step, v.rock, v.settle]
}
pub(crate) fn stop_phase(age: f64) -> StopPhase {
    let catch_step = smooth(age / 0.071) * (1.0 - smooth((age - 0.084) / 0.116));
    let rock = smooth((age - 0.061) / 0.087) * (1.0 - smooth((age - 0.15) / 0.17));
    let settle = f64::powi(f64::sin(PI * clamp((age - 0.17) / 0.21)), 2);
    StopPhase {
        catch_step,
        rock,
        settle,
    }
}

// The block cue starts the intercept. The blade checks for two frames,
// then the rear hip takes the load and the lead knee catches the riposte.
#[wasm_bindgen(js_name=parryPhase)]
pub fn parry_phase_js(age: f64) -> Vec<f64> {
    let v = parry_phase(age);
    vec![v.phase, v.shock, v.load, v.answer]
}
pub(crate) fn parry_phase(age: f64) -> ParryPhase {
    let shock = smooth((age + 0.008) * 60.0) * (1.0 - smooth((age - 0.048) / 0.041));
    let load = smooth(age / 0.082) * (1.0 - smooth((age - 0.09) / 0.055));
    let answer = smooth((age - 0.108) / 0.038) * (1.0 - smooth((age - 0.16) / 0.061));
    // Bring the gauntlets up and yield with a continuous velocity.
    let phase = if age < 0.05 {
        clip_arc(age, 0., 0.05, 0., 0.29, 0., 4.4)
    } else {
        clip_arc(age, 0.05, 0.221, 0.29, 1., 4.4, 0.)
    };
    ParryPhase {
        phase,
        shock,
        load,
        answer,
    }
}

// The head and weapon trail the ribs. The knee takes the load after
// the upper body checks, then carries the weight back into guard.
#[wasm_bindgen(js_name=hitPhase)]
pub fn hit_phase_js(age: f64) -> Vec<f64> {
    let v = hit_phase(age);
    vec![
        v.recoil,
        v.lag,
        v.flight,
        v.fold,
        v.catch_step,
        v.reset,
        v.settle,
    ]
}
pub(crate) fn hit_phase(age: f64) -> HitPhase {
    let beat = |on: f64, peak: f64, hold: f64, end: f64| {
        smooth((age - on) / (peak - on)) * (1.0 - smooth((age - hold) / (end - hold)))
    };
    HitPhase {
        recoil: beat(-0.017, 0.013, 0.046, 0.139),
        lag: beat(-0.005, 0.028, 0.068, 0.17), // Leave the first checked drawing grounded. Return the leading
        // sandal before the rear step and the transition back to guard.
        flight: beat(1.0 / 60.0, 0.059, 0.064, 0.128),
        fold: smooth((age - 0.024) / 0.076),
        catch_step: beat(0.016, 0.091, 0.115, 0.234),
        reset: beat(0.104, 0.173, 0.19, 0.27),
        settle: beat(0.161, 0.214, 0.225, 0.27),
    }
}

// The scene owns a 500 ms cast. Reserve the last 20 ms for landing.
// Limit the physical pass even on wide arenas with distant targets.
pub(crate) const LANDING: f64 = LAUNCH + TRAVERSE;
pub(crate) const MAX_PASS: f64 = 1.94;
// With the pass capped, 20 ms of linear braking costs at most
// 0.103 heights. The remaining 24 ms belong to the planted knee.
const BRAKE_TIME: f64 = 0.020;
pub(crate) const RETURN_START: f64 = LANDING + BRAKE_TIME + 0.024;
pub(crate) const RETURN_END: f64 = 0.48;
pub(crate) const SNAP: f64 = 2.0 / 60.0;
// First catch the road on the ball, then yield through the ankle and
// knee. Give the ribs another half frame to follow the belt down.
pub(crate) fn contact_roll(age: f64) -> f64 {
    0.31 * smooth((age + 0.033) / 0.033) * (1.0 - smooth(age / 0.035))
}
pub(crate) fn touchdown(age: f64, peak: f64, release: f64) -> Touchdown {
    let load = smooth(age / peak);
    let chest = peak + 0.008;
    Touchdown {
        roll: contact_roll(age),
        load,
        land: load * (1.0 - smooth((age - peak) / (release - peak))),
        fold: smooth((age - 0.008) / peak) * (1.0 - smooth((age - chest) / (release - chest))),
    }
}

#[wasm_bindgen(js_name=dashPhase)]
pub fn dash_phase_js(t: f64) -> Vec<f64> {
    let v = dash_phase(t);
    vec![
        v.vault,
        v.coil,
        v.drive,
        v.flight,
        v.brake,
        v.skid_roll,
        v.plant,
        v.whip,
        v.hop,
        v.recoil,
        v.roll,
        v.settle,
        v.fold,
    ]
}
pub(crate) fn dash_phase(t: f64) -> DashPhase {
    let hop = clamp((t - RETURN_START) / (RETURN_END - RETURN_START));
    // Guard damping resumes at 500 ms. Allow for the extra frame of lag.
    let values = touchdown(t - RETURN_END, 0.052, 0.165);
    let roll = values.roll;
    let land = values.land;
    let fold = values.fold;
    // Integrate a trapezoidal speed profile. Short acceleration ramps
    // avoid the high mid-pass velocity of a full-length smoothstep.
    let ramp = 0.14;
    let travel = if hop < ramp {
        0.5 * hop * hop / ramp
    } else if hop > 1. - ramp {
        1. - ramp - 0.5 * (1. - hop).powi(2) / ramp
    } else {
        hop - 0.5 * ramp
    };
    let recoil = (PI * hop).sin().powi(2);
    DashPhase {
        // WebGL multiplies this by the opponent's excess height.
        vault: 0.08 * recoil,
        coil: smooth(t / 0.028) * (1.0 - smooth((t - 0.028) / (LAUNCH - 0.028))),
        drive: smooth((t - LAUNCH + SNAP) / SNAP),
        flight: smooth((t - LAUNCH) / 0.036) * (1.0 - smooth((t - LANDING + 0.058) / 0.058)),
        brake: smooth((t - LANDING + 0.047) / 0.047),
        skid_roll: contact_roll(t - LANDING),
        plant: smooth((t - LANDING + 0.033) / 0.033)
            * (1.0 - smooth((t - LANDING - 0.025) / 0.019)),
        whip: smooth((t - LANDING) / 0.032) * (1.0 - smooth((t - RETURN_START) / 0.055))
            + 0.46 * f64::powi(f64::sin(PI * clamp((t - RETURN_END + 0.034) / 0.069)), 2),
        hop: travel / (1. - ramp),
        recoil,
        roll,
        settle: land,
        fold,
    }
}

// The blade crosses at full speed. Track the planted sole separately from
// the moving body through the short braking interval.
#[wasm_bindgen(js_name=dashFootTravel)]
pub fn dash_foot_travel(t: f64, x: f64) -> f64 {
    if t < LAUNCH {
        return x;
    }
    if t < LANDING {
        return 0.0;
    }
    // Invert x = speed * (traverse + braking time integral). Recover
    // the peak first when the returning boot has already pushed off.
    let release = 1. - smooth((t - RETURN_START) / 0.041);
    if release == 0. {
        return 0.;
    }
    let peak = if t > RETURN_START {
        x / (1. - dash_phase(t).hop)
    } else {
        x
    };
    let brake = brake_travel(t);
    release * peak * brake / (TRAVERSE + brake)
}

fn brake_travel(age: f64) -> f64 {
    let u = clamp((age - LANDING) / BRAKE_TIME);
    BRAKE_TIME * u * (1. - 0.5 * u)
}

/// A slip back out of reach by its own progress: the share of the way and the
/// height. One push off the front foot, spent before the rear foot lands.
pub(crate) fn slip(u: f64) -> (f64, f64) {
    let u = clamp(u);
    let go = clamp((u - 0.1) / 0.9);
    (1. - (1. - go).powf(1.9), 0.11 * (PI * clamp((u - 0.12) / 0.72)).sin())
}

// The duel and the road now share one trajectory. Keep the stage and
// lighting callers on the same pass without a late clearance extension.
#[wasm_bindgen(js_name=duelDashOffset)]
pub fn duel_dash_offset(_t: f64, _x: f64, _ratio: f64) -> f64 {
    0.
}

#[wasm_bindgen(js_name=dashPose)]
pub fn dash_pose_js(cast: &JsValue, age: f64, reduced: bool) -> Vec<f64> {
    let v = dash_pose(Cast::read(cast), age, reduced);
    vec![v.x, v.y, v.frame, v.turn]
}
pub(crate) fn dash_pose(cast: Cast, age: f64, reduced: bool) -> Step {
    let end = cast.end.clamp(0., MAX_PASS);
    let crest = fallback(cast.crest, 1.);
    let lift = fallback(cast.lift, 0.).clamp(0., 0.11);
    let speed = end / TRAVERSE;
    let gather = f64::min(0.024, 0.16 / speed);
    if age < LAUNCH {
        let load = smooth(age / (LAUNCH - gather));
        let push = clamp(1.0 - (LAUNCH - age) / gather);
        return Step {
            frame: 0.0,
            x: 0.5 * speed * gather * (f64::powi(push, 2) - load),
            y: 0.0,
            turn: (if reduced { 0.0 } else { 0.09 * (load - push) }),
        };
    }
    if age < LANDING {
        let f = clamp((age - LAUNCH) / TRAVERSE);
        let x = end * f;
        let peak = ((crest - 0.42) / end.max(0.01)).clamp(0.37, 0.63);
        let arc = if f < peak {
            f / peak
        } else {
            (1.0 - f) / (1.0 - peak)
        };
        let rise = smooth(arc);
        return Step {
            x,
            y: -(if reduced { 0.055 } else { 0.105 + lift }) * rise,
            frame: (if f < 0.17 {
                1.0
            } else {
                if f < peak + 0.14 {
                    2.0
                } else {
                    4.0
                }
            }),
            turn: (if reduced {
                0.0
            } else {
                0.11 * f64::sin(f * PI * 2.0)
            }),
        };
    }
    let values = dash_phase(age);
    let hop = values.hop;
    let recoil = values.recoil;
    let settle = values.settle;
    let distance = speed * brake_travel(age);
    if age < RETURN_START {
        return Step {
            frame: 5.0,
            x: end + distance,
            y: 0.0,
            turn: (if reduced {
                0.0
            } else {
                -0.14 * f64::sin((PI * (age - LANDING)) / (RETURN_START - LANDING))
            }),
        };
    }
    Step {
        frame: (if age < RETURN_END { 3.0 } else { 0.0 }),
        x: mix(end + distance, 0.0, hop),
        y: -(if reduced { 0.06 } else { 0.13 }) * recoil,
        turn: (if reduced {
            0.0
        } else {
            -0.14 * recoil + 0.035 * settle
        }),
    }
}

#[wasm_bindgen(js_name=spellDuration)]
pub fn spell_duration(kind: f64) -> f64 {
    if kind == fx::FURY as f64 || kind == fx::FROST as f64 || kind == fx::STORM as f64 {
        return 0.55;
    }
    if kind == fx::BOLT as f64 {
        return 0.293;
    }
    if kind == fx::BLOOM as f64 {
        return 0.34;
    }
    if kind == fx::TIDE as f64 {
        return 0.31;
    }
    0.0
}

// Ease through launch and recover on the projectile clock.
#[wasm_bindgen(js_name=castTime)]
pub fn cast_time(age: f64, hit: f64, duration: f64) -> f64 {
    checked_time(age, hit, duration, SNAP).min(duration)
}

#[wasm_bindgen(js_name=spellPose)]
pub fn spell_pose(kind: f64, age: f64) -> f64 {
    if age < 0.0 || age >= spell_duration(kind) {
        return -1.0;
    }
    if kind == fx::FURY as f64 {
        return if age < 0.174 {
            4.0
        } else {
            if age < 0.354 {
                3.0
            } else {
                5.0
            }
        };
    }
    if kind == fx::FROST as f64 {
        return if age < 0.153 {
            0.0
        } else {
            if age < 0.376 {
                2.0
            } else {
                1.0
            }
        };
    }
    if kind == fx::STORM as f64 {
        return if age < 0.114 {
            4.0
        } else {
            if age < 0.384 {
                3.0
            } else {
                1.0
            }
        };
    }
    if kind == fx::BOLT as f64 {
        return if age < 0.115 {
            3.0
        } else {
            if age < 0.245 {
                2.0
            } else {
                0.0
            }
        };
    }
    if kind == fx::BLOOM as f64 {
        return if age < 0.2 { 4.0 } else { 5.0 };
    }
    if kind == fx::TIDE as f64 {
        return if age < 0.075 {
            0.0
        } else {
            if age < 0.232 {
                1.0
            } else {
                5.0
            }
        };
    }
    -1.0
}
pub(crate) const CONTACT: f64 = 0.036;
// Seconds on the presentation clock. Keep the release speed independent
// of the time spent on the contact drawing.
pub(crate) const LIGHT_STOP: f64 = 1. / 60.;
pub(crate) const FINISHER_STOP: f64 = 2. / 60.;
pub(crate) const COUNTER_STOP: f64 = 2. / 60.;
// Seconds of visible hitstop on a landed hit, separate from the short
// checks built into the clips above.
pub(crate) const HOLD_LIGHT: f64 = 0.067;
pub(crate) const HOLD_HEAVY: f64 = 0.100;
pub(crate) const HOLD_COUNTER: f64 = 0.134;
pub(crate) const HOLD_SIGNATURE: f64 = 0.150;
fn target_lives(mark: Mark) -> bool {
    mark.target > 0.
}
pub(crate) const RELEASE_HOLD: f64 = CONTACT + LIGHT_STOP;
pub(crate) const HEAVY_HOLD: f64 = CONTACT + FINISHER_STOP;
// The clip already checks at contact. Add only the tick rounding and
// the difference in weight for a critical or signature hit.
#[wasm_bindgen(js_name=finisherTime)]
pub fn finisher_time(age: f64, impact: f64, heavy: bool, hold: f64) -> f64 {
    // Stop on the drawing where the edge meets the body, a hair past the
    // contact key so the blade reads as buried. A late kill in a sweep
    // stops the arm a little further along the same arc.
    let late = f64::min(1.0 / FPS, f64::max(0.0, impact - CONTACT));
    hit_stop(
        age,
        CONTACT + 0.006 + late,
        if heavy { 0.315 } else { 0.31 },
        hold,
    )
}

// The return hit can arrive on the pass, in the skid, or in the vault.
// Keep the two road contacts on their original clock.
#[wasm_bindgen(js_name=dashCounterTime)]
pub fn dash_counter_time(age: f64, at: f64, hold: f64) -> f64 {
    if at > 0.381 || !active(hold) {
        return age;
    }
    let resume = if at < LANDING { LANDING } else { RETURN_END };
    hit_stop(age, at, resume, hold)
}

// The light cut gathers the lead sandal under the hip. The finisher
// accepts weight after touchdown, even if haste has finished the arm clip.
#[wasm_bindgen(js_name=recoveryPhase)]
pub fn recovery_phase_js(age: f64, phase: f64) -> Vec<f64> {
    let v = recovery_phase(age, phase);
    vec![
        v.wide, v.settle, v.roll, v.load, v.land, v.fold, v.gather, v.spring,
    ]
}
pub(crate) fn recovery_phase(age: f64, phase: f64) -> RecoveryPhase {
    let gather = smooth((phase - 0.715) / 0.235);
    let contact = touchdown(age - 0.255, 0.06, 0.095);
    RecoveryPhase {
        gather,
        spring: f64::sin(PI * gather),
        wide: smooth((age - 0.193) / 0.062) * (1.0 - smooth((age - 0.29) / 0.054)), // Keep a bend after the returning foot touches down, even with haste.
        settle: smooth((age - 0.27) / 0.044) * (1.0 - smooth((age - 0.319) / 0.031)),
        land: contact.land,
        roll: contact.roll,
        load: contact.load,
        fold: contact.fold,
    }
}

#[wasm_bindgen(js_name=signatureImpact)]
pub fn signature_impact_js(mark: &JsValue) -> bool {
    signature_impact(Mark::read(mark))
}
pub(crate) fn signature_impact(mark: Mark) -> bool {
    let cause = fallback(mark.cause, mark.kind);
    mark.breaks_seal
        || mark.kind == fx::BREAK as f64
        || cause == fx::FURY as f64
        || cause == fx::FROST as f64
        || cause == fx::STORM as f64
        || cause == fx::SHATTER as f64
        || cause == fx::STAR as f64
}

// The engine emits Riposte for both a travelling dash return and a
// standing counter. A missed dash or cast has no recipient.
#[wasm_bindgen(js_name=impactDuration)]
pub fn impact_duration_js(mark: &JsValue, dash_return: bool) -> f64 {
    impact_duration(Mark::read(mark), dash_return)
}
pub(crate) fn impact_duration(mark: Mark, dash_return: bool) -> f64 {
    if !active(mark.target) {
        return 0.0;
    }
    let kind = mark.kind;
    let damage = mark.damage;
    let attack = mark.attack;
    // Blood Moon lands several cuts a second. A full stop on each would
    // turn the flurry into a stutter.
    if fallback(mark.cause, mark.kind) == fx::FURY as f64 && target_lives(mark) {
        return HOLD_LIGHT;
    }
    if signature_impact(mark) || mark.target == -6.0 {
        return HOLD_SIGNATURE;
    }
    if mark.parried
        || kind == fx::PARRY as f64
        || kind == fx::REFLECT as f64
        || (kind == fx::HIT as f64 && !active(damage))
    {
        return HOLD_COUNTER;
    }
    if kind == fx::RIPOSTE as f64 {
        return if dash_return { HOLD_HEAVY } else { HOLD_COUNTER };
    }
    if kind == fx::HIT as f64 {
        return if attack == attack::SLAM as f64
            || attack == attack::WALL as f64
            || attack == attack::RUSH as f64
            || attack == attack::FEINT as f64
            || attack == attack::BLINK as f64
        {
            HOLD_HEAVY
        } else {
            HOLD_LIGHT
        };
    }
    if damage < 0.0 && kind == fx::FINISH as f64 {
        return HOLD_COUNTER;
    }
    if damage < 0.0
        || kind == fx::FINISH as f64
        || kind == fx::DASH as f64
        || kind == fx::TIDE as f64
        || kind == fx::BOLT as f64
    {
        return HOLD_HEAVY;
    }
    if active(damage) || kind == fx::CUT as f64 {
        HOLD_LIGHT
    } else {
        0.0
    }
}

// Show the first recoil drawing immediately. Recover the borrowed time
// inside this reaction, leaving the next action on its original tick.
#[wasm_bindgen(js_name=reactionTime)]
pub fn reaction_time(age: f64, hold: f64, end: f64) -> f64 {
    if !active(hold) || age < 0.0 || age >= end {
        return age;
    }
    // Skip the neutral drawing. The body holds in its first recoil shape.
    let flinch = f64::min(0.04, 0.3 * end);
    if age < hold {
        return flinch * clamp(age / 0.012);
    }
    hit_stop(age, 0., end, hold).max(flinch)
}

// A damped 23 Hz impulse at the struck belt. Keep the soles in IK.
#[wasm_bindgen(js_name=impactTremor)]
pub fn impact_tremor(age: f64, hold: f64) -> f64 {
    if age < 0.0 || age >= hold {
        return 0.0;
    }
    let amplitude = 0.004 + 0.012 * clamp(hold / HOLD_SIGNATURE);
    -amplitude * f64::cos(46.0 * PI * age) * (1.0 - smooth(age / hold))
}

// Leave room to recover from a late intercept before the next tell.
#[wasm_bindgen(js_name=riposteTime)]
pub fn riposte_time(age: f64, impact: f64, hold: f64) -> f64 {
    let delay = f64::min(0.24 - HEAVY_HOLD, f64::max(0.0, impact + hold - HEAVY_HOLD));
    checked_time(age, HEAVY_HOLD, 0.29, delay)
}

// Cubic Hermite interpolation. Share velocities (clip units per second)
// across adjacent keys so the blade can pass a key without stopping.
#[wasm_bindgen(js_name=clipArc)]
pub fn clip_arc(time: f64, start: f64, end: f64, from: f64, to: f64, entry: f64, exit: f64) -> f64 {
    let span = end - start;
    let f = clamp((time - start) / span);
    mix(from, to, smooth(f)) + span * f * (1.0 - f) * (entry * (1.0 - f) - exit * f)
}

// Bias peak speed toward the last drawing, then brake into hit stop.
// The optional incoming slope carries the hip turn through the release.
#[wasm_bindgen(js_name=releaseCurve)]
pub fn release_curve(fraction: f64, slope: f64) -> f64 {
    let f = clamp(fraction);
    f64::powi(f, 3) * (4.0 - 3.0 * f) + slope * f * f64::powi(1.0 - f, 2)
}

// The grip is already travelling when the edge starts to turn. Keep
// some angular velocity at contact for the carry after the checked pose.
#[wasm_bindgen(js_name=bladeSnap)]
pub fn blade_snap(phase: f64, start: f64) -> f64 {
    let f = clamp((phase - start) / (0.42 - start));
    f * f * (2.64 - 1.64 * f)
}

// Keep the body on the weapon clock. The knees bottom out first.
#[wasm_bindgen(js_name=followThrough)]
pub fn follow_through_js(phase: f64, hit: f64, end: f64) -> Vec<f64> {
    let v = follow_through(phase, hit, end);
    vec![v.compression, v.overshoot, v.recovery]
}
pub(crate) fn follow_through(phase: f64, hit: f64, end: f64) -> FollowThrough {
    let u = clamp((phase - hit) / (end - hit));
    let compress = smooth(u / 0.19);
    let pass = smooth((u - 0.14) / 0.32);
    let catch_up = smooth((u - 0.45) / 0.32);
    FollowThrough {
        compression: compress * (1.0 - pass),
        overshoot: pass * (1.0 - catch_up),
        recovery: catch_up * (1.0 - smooth((u - 0.77) / 0.23)),
    }
}

#[wasm_bindgen(js_name=checkedTime)]
pub fn checked_time(age: f64, hit: f64, resume: f64, duration: f64) -> f64 {
    if age <= hit || age >= resume {
        return age;
    }
    // Borrow a little time at impact and give it back without freezing.
    // The derivative of sin²(pi*u) is bounded by pi. Reserve headroom
    // for a second check (flight + finisher) on the same presentation clock.
    let span = resume - hit;
    let u = (age - hit) / span;
    let depth = (duration / span).clamp(0., 0.04);
    age - span * depth * (PI * u).sin().powi(2) / PI
}

// Freeze the drawing on a landed hit, then recover the borrowed time
// before the clip ends. Only the pose clock stops. The simulation, the
// input queue and every cast keep running, so a new action cuts in at once.
#[wasm_bindgen(js_name=hitStop)]
pub fn hit_stop(age: f64, hit: f64, resume: f64, duration: f64) -> f64 {
    if age <= hit || age >= resume || duration <= 0. {
        return age;
    }
    let span = resume - hit;
    let hold = duration.min(0.57 * span);
    if age <= hit + hold {
        return hit;
    }
    // Leave the stop fast and settle to normal speed at the end.
    let left = span - hold;
    let f = (age - hit - hold) / left;
    let end = left / span;
    let start = (3. - end).min(1.6);
    let (g, h) = (1. - f, f * f * (3. - 2. * f));
    hit + span * (h + start * f * g * g - end * f * f * g)
}

// Keep the root and tucked legs on the same drawing. Allow the heavy
// ascent more time to catch up, preserving the landing at 255 ms.
#[wasm_bindgen(js_name=cutFlightTime)]
pub fn cut_flight_time(age: f64, heavy: bool) -> f64 {
    if heavy {
        checked_time(age, CONTACT, 0.185, FINISHER_STOP)
    } else {
        checked_time(age, CONTACT, 0.1275, LIGHT_STOP)
    }
}

// Ramp into haste over 60 ms. Reserve headroom for two simultaneous
// impact checks (1.10 * 1.04² < 1.20). The contact key never moves.
fn recovery_time(age: f64, fury: bool) -> f64 {
    if !fury || age <= CONTACT {
        return age;
    }
    let elapsed = age - CONTACT;
    let ramp = elapsed.min(0.06);
    age + 0.10 * (elapsed - ramp + 0.5 * ramp * ramp / 0.06)
}

// Spend the full tell on the draw and release. Pass through the 36 ms
// damage socket at speed, then brake through the first follow-through key.
#[wasm_bindgen(js_name=swordPhase)]
pub fn sword_phase(age: f64, fury: bool, spin: bool, counter: bool) -> f64 {
    let heavy = spin || counter;
    let load = if spin { -0.095 } else { -0.087 };
    let coil = if spin { 0.12 } else { 0.145 };
    // Carry the draw into the swing instead of stopping at the coil.
    // This spreads the steep middle of the turn over more display samples.
    let entry = 1.65;
    if age < load {
        return clip_arc(age, -0.125, load, 0., coil, 0., entry);
    }
    if age < CONTACT {
        return clip_arc(age, load, CONTACT, coil, 0.42, entry, 1.65);
    }
    let t = recovery_time(age, fury);
    let carry = if heavy { 0.125 } else { 0.108 };
    if t < carry {
        return clip_arc(t, CONTACT, carry, 0.42, 0.532, 1.65, 1.35);
    }
    if t < 0.19 {
        return clip_arc(t, carry, 0.19, 0.532, 0.67, 1.35, 1.82);
    }
    clip_arc(t, 0.19, 0.319, 0.67, 1.0, 1.82, 0.)
}

// Blend into the next load while the outgoing forearm is still braking.
#[wasm_bindgen(js_name=cutLink)]
pub fn cut_link_js(age: f64, windup: f64) -> Vec<f64> {
    let v = cut_link(age, windup);
    vec![v.hold, v.release, v.load]
}
pub(crate) fn cut_link(age: f64, windup: f64) -> CutLink {
    let finish = smooth((age - RELEASE_HOLD) / 0.065);
    CutLink {
        hold: finish
            * (if active(windup) {
                1.0
            } else {
                1.0 - smooth((age - 0.34) / 0.145)
            }),
        release: finish * smooth(windup / 0.42),
        load: clamp((windup - 0.24) / 0.76),
    }
}

// The dash clip extends its arm at launch, brakes at the far edge and
// recovers during the return hop. Travel and hit times stay in dashPose.
#[wasm_bindgen(js_name=dashClipPhase)]
pub fn dash_clip_phase(t: f64) -> f64 {
    if t < LAUNCH {
        return clip_arc(t, 0., LAUNCH, 0., 0.29, 0., 1.6);
    }
    if t < LANDING {
        return clip_arc(t, LAUNCH, LANDING, 0.29, 0.58, 1.6, 1.48);
    }
    if t < RETURN_START {
        return clip_arc(t, LANDING, RETURN_START, 0.58, 0.68, 1.48, 1.55);
    }
    clip_arc(t, RETURN_START, 0.5, 0.68, 1., 1.55, 0.)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_keeps_intermediate_drawings_on_the_way_to_contact() {
        for spin in [false, true] {
            let phase = |age| sword_phase(age, false, spin, false);
            for ms in -87..=36 {
                let t = ms as f64 * 0.001;
                let step = phase(t + 0.04) - phase(t);
                assert!((0.048..0.107).contains(&step), "{spin} {ms} {step}");
            }
            let drawings = [-0.084, -0.044, -0.004, CONTACT].map(phase);
            assert!(drawings[1] < 0.28 && drawings[2] > 0.31 && drawings[3] == 0.42);
        }
    }

    #[test]
    fn cut_passes_through_impact_even_with_haste() {
        for spin in [false, true] {
            let hold = if spin { HEAVY_HOLD } else { RELEASE_HOLD };
            for fury in [false, true] {
                let phase = |t| sword_phase(t, fury, spin, false);
                assert!(phase(CONTACT - 0.001) < 0.42);
                assert_eq!(phase(CONTACT), 0.42);
                assert!(phase(hold - 0.001) > 0.42 && phase(hold) < 0.51);
                assert!(phase(hold + 0.01) > 0.42);
                assert_eq!(phase(0.32), 1.);
            }
        }
    }

    #[test]
    fn hitstop_freezes_the_pose_and_returns_the_borrowed_time() {
        for hold in [HOLD_LIGHT, HOLD_HEAVY, HOLD_COUNTER, HOLD_SIGNATURE] {
            for heavy in [false, true] {
                let cut = |age| finisher_time(age, CONTACT, heavy, hold);
                assert_eq!(cut(CONTACT + 0.010), cut(CONTACT + hold));
                assert_eq!(cut(0.32), 0.32);
                let sample = |age| {
                    [
                        cut(age),
                        reaction_time(age, hold, 0.29),
                        dash_counter_time(age, 0.16, hold),
                        dash_counter_time(age, 0.38, hold),
                    ]
                };
                for frame in 0..500 {
                    let age = frame as f64 * 0.001;
                    for (a, b) in sample(age).into_iter().zip(sample(age + 0.001)) {
                        // Never run a clip backwards or skip its drawings.
                        assert!((-1e-9..=4.).contains(&((b - a) * 1000.)), "{age}");
                    }
                }
            }
        }
    }

    #[test]
    fn casts_never_stop() {
        for frame in 0..500 {
            let age = frame as f64 * 0.001;
            let step = cast_time(age + 0.001, 0.13, 0.55) - cast_time(age, 0.13, 0.55);
            assert!((0.85..=1.20).contains(&(step * 1000.)));
        }
    }

    #[test]
    fn sprint_toe_roll_preserves_road_speed() {
        let stride = 1.05;
        let yaw = -0.19;
        for i in 0..=51 {
            let cycle = i as f64 / 100.;
            let foot = sprint_foot(cycle, stride, yaw);
            let roll = sandal_roll(-foot.pitch);
            let travel = stride * (0.225 - cycle);
            assert!((foot.x - roll.x - travel * yaw.cos()).abs() < 1e-12);
            assert!((foot.y - roll.y).abs() < 1e-12);
            assert!((foot.z - travel * yaw.sin()).abs() < 1e-12);
        }
    }

    #[test]
    fn dash_and_return_riposte_bound_root_travel_at_every_frame_offset() {
        for end in [0.5, 1.64, 2.04, 3.7, 12.] {
            for reduced in [false, true] {
                let cast = Cast {
                    end,
                    crest: end * 0.8,
                    lift: 0.87,
                };
                let sample = |t| {
                    let p = dash_pose(cast, t, reduced);
                    let extra = if reduced {
                        0.
                    } else {
                        dash_phase(t).vault * (2. - 1.07)
                    };
                    (p.x + duel_dash_offset(t, p.x, 0.01), p.y - extra)
                };
                for ms in 0..=500 {
                    let t = ms as f64 * 0.001;
                    let (x, y) = sample(t);
                    assert!((-0.35..=0.).contains(&y));
                    for dt in [0.001, 1. / 60., 0.04] {
                        let (u, v) = sample(t + dt);
                        assert!((x - u).hypot(y - v) <= 13.5 * dt + 1e-9, "{t} {x} {u}");
                    }
                }
                assert_eq!(sample(0.5).0, 0.);
            }
        }
    }

    #[test]
    fn dash_lands_at_crossing_and_returns_to_guard() {
        let cast = Cast {
            end: 3.7,
            crest: 1.7,
            lift: 0.6,
        };
        assert_eq!(cut_time(cast.end + 0.41, cast.end), LANDING);
        for i in 0..=40 {
            let t = LANDING + i as f64 / 1000.;
            let pose = dash_pose(cast, t, false);
            assert!((pose.x - dash_foot_travel(t, pose.x) - cast.end.min(MAX_PASS)).abs() < 1e-9);
        }
        assert_eq!(dash_pose(cast, RETURN_END, false).x, 0.);
    }
}
