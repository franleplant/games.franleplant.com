//! Pose tracks. Stage damping applies only to the public channels.
//! Meta carries exact contacts and uninterrupted clip times into the solve.
#![allow(clippy::approx_constant)]
use crate::{
    attack, field, flag,
    foes::{clamp, grounded_keeper, mix, wolf_phase},
    fx,
    hero_motion::*,
};
use std::f64::consts::{PI, TAU};
use wasm_bindgen::prelude::*;
pub(crate) mod keys;
mod motion {
    pub const READY: f64 = 0.;
    pub const KESA: f64 = 1.;
    pub const RISING: f64 = 2.;
    pub const SPIN: f64 = 3.;
    pub const DASH: f64 = 4.;
    pub const GUARD: f64 = 5.;
    pub const SPELL: f64 = 6.;
    pub const SLAM: f64 = 7.;
    pub const ODACHI: f64 = 8.;
}

fn blade_pitch(q: [f64; 76]) -> f64 {
    let [x, y, z, w] = [q[68], q[69], q[70], q[71]];
    (2. * (w * z + x * y)).atan2(1. - 2. * (x * x + z * z))
}

fn arc(x: f64) -> f64 {
    (PI * clamp(x)).sin()
}

fn frac(x: f64) -> f64 {
    x - x.floor()
}

fn pulse(t: f64, start: f64, peak: f64, release: f64, end: f64) -> f64 {
    smooth((t - start) / (peak - start)) * (1. - smooth((t - release) / (end - release)))
}

// Shared by the sampled clip, absolute spine goals and weapon IK.
// The damage socket at .42 lies on the way to the distal peaks.
struct CutWave {
    belt: f64,
    ribs: f64,
    arm: f64,
    edge: f64,
}

fn cut_wave(t: f64) -> CutWave {
    CutWave {
        belt: pulse(t, 0.025, 0.245, 0.25, 0.53),
        ribs: pulse(t, 0.155, 0.39, 0.405, 0.66),
        arm: pulse(t, 0.30, 0.465, 0.49, 0.705),
        edge: pulse(t, 0.45, 0.60, 0.635, 0.91),
    }
}

fn wave_step(e: Enemy, fraction: f64) -> f64 {
    if e.tell == 0. || e.attack != attack::WAVE as f64 || e.windup > 32. || e.x > 270. {
        1.
    } else {
        clamp((e.windup - e.tell + fraction - 1.5) / 8.)
    }
}

fn blade_strike(k: f64) -> bool {
    matches!(k as i32, fx::CUT | fx::FINISH | fx::RIPOSTE | fx::DASH)
}

fn sword_action(a: Action) -> Action {
    if (1.0..=4.0).contains(&a.clip) {
        a
    } else {
        Action::default()
    }
}

pub(crate) fn cast_frames(k: f64) -> f64 {
    use attack::*;
    match k as i32 {
        WAVE | RAIN | BLIZZARD | ECLIPSE => 21.,
        VOLLEY => 16.,
        ORB | BARRAGE => 22.,
        SNIPE => 13.,
        HEX | TOLL => 23.,
        ROOTS => 27.,
        MIRROR => 20.,
        CROSSFIRE => 17.,
        RITUAL => 24.,
        _ => f64::NAN,
    }
}

fn keeper_hem(k: f64) -> f64 {
    match k as i32 {
        1 | 3 => 0.558,
        6 => 0.298,
        8 => 0.319,
        _ => f64::NAN,
    }
}

fn enemy_hem(k: f64) -> f64 {
    match k as i32 {
        5 => 0.559,
        9 => 0.594,
        _ => f64::NAN,
    }
}

#[wasm_bindgen(js_name=batBeat)]
pub fn bat_beat(time: f64, id: f64) -> f64 {
    let t = (time + (id % 13.) * 0.087) * 19.;
    t + 0.14 * t.sin()
}

fn dive_weight(age: f64) -> f64 {
    pulse(age, -0.39, -0.27, 0.143, 0.27)
}
#[derive(Clone, Copy)]
struct Target {
    present: bool,
    x: f64,
    y: f64,
    impact: f64,
    weight: f64,
    overhead: bool,
}
impl Default for Target {
    fn default() -> Self {
        Self {
            present: false,
            x: f64::NAN,
            y: f64::NAN,
            impact: f64::NAN,
            weight: f64::NAN,
            overhead: false,
        }
    }
}
impl Target {
    fn read(v: &JsValue) -> Self {
        if v.is_null() || v.is_undefined() {
            return Self::default();
        }
        Self {
            present: true,
            x: optional(v, "x"),
            y: optional(v, "y"),
            impact: optional(v, "impact"),
            weight: optional(v, "weight"),
            overhead: flag(v, "overhead"),
        }
    }
}

#[derive(Clone, Copy)]
struct HeroFrame {
    x: f64,
    y: f64,
    stride: f64,
    pace: f64,
    cut: f64,
    combo: f64,
    windup: f64,
    threat: f64,
    run: bool,
    stop_age: f64,
    settle: bool,
    victory: f64,
    stagger: f64,
    hit_move: f64,
    riposte_target: Target,
    contact: Target,
    block: bool,
    block_age: f64,
    dash: f64,
    counter_age: f64,
    low_pass: bool,
    spell: f64,
    cast: f64,
    fury: bool,
    // Seconds past contact's tick while a cut is only predicted.
    draw: f64,
    // Road marks and height of the approach under this cut.
    from: f64,
    to: f64,
    rise: f64,
    // Seconds past a blow he dodged backwards, and past the one that killed.
    evade: f64,
    // Seconds into the slip before that blow, its length and its road marks.
    slip: f64,
    slip_time: f64,
    // Seconds he waits, loaded, before it.
    slip_wait: f64,
    // The cut that ends a duel, and how long it stays in the body.
    finish: bool,
    /// Which one: 0 from overhead, 1 low across the legs, 2 rising off the road.
    finisher: i32,
    linger: f64,
    slip_from: f64,
    slip_to: f64,
    fall: f64,
    blow: f64,
    // Weight of the last hit, from a graze to a third of his life.
    force: f64,
}
impl Default for HeroFrame {
    fn default() -> Self {
        Self {
            x: f64::NAN,
            y: f64::NAN,
            stride: f64::NAN,
            pace: f64::NAN,
            cut: f64::NAN,
            combo: f64::NAN,
            windup: f64::NAN,
            threat: f64::NAN,
            run: false,
            stop_age: f64::NAN,
            settle: false,
            victory: f64::NAN,
            stagger: f64::NAN,
            hit_move: f64::NAN,
            riposte_target: Target::default(),
            contact: Target::default(),
            block: false,
            block_age: f64::NAN,
            dash: f64::NAN,
            counter_age: f64::NAN,
            low_pass: false,
            spell: f64::NAN,
            cast: f64::NAN,
            fury: false,
            draw: f64::NAN,
            from: f64::NAN,
            to: f64::NAN,
            rise: f64::NAN,
            evade: f64::NAN,
            slip: f64::NAN,
            slip_time: f64::NAN,
            slip_wait: f64::NAN,
            finish: false,
            finisher: 0,
            linger: f64::NAN,
            slip_from: f64::NAN,
            slip_to: f64::NAN,
            fall: f64::NAN,
            blow: f64::NAN,
            force: f64::NAN,
        }
    }
}
impl HeroFrame {
    fn read(v: &JsValue) -> Self {
        if v.is_null() || v.is_undefined() {
            return Self::default();
        }
        Self {
            x: optional(v, "x"),
            y: optional(v, "y"),
            stride: optional(v, "stride"),
            pace: optional(v, "pace"),
            cut: optional(v, "cut"),
            combo: optional(v, "combo"),
            windup: optional(v, "windup"),
            threat: optional(v, "threat"),
            run: flag(v, "run"),
            stop_age: optional(v, "stopAge"),
            settle: flag(v, "settle"),
            victory: optional(v, "victory"),
            stagger: optional(v, "stagger"),
            hit_move: optional(v, "hitMove"),
            riposte_target: Target::read(&field(v, "riposteTarget").unwrap_or_default()),
            contact: Target::read(&field(v, "contact").unwrap_or_default()),
            block: flag(v, "block"),
            block_age: optional(v, "blockAge"),
            dash: optional(v, "dash"),
            counter_age: optional(v, "counterAge"),
            low_pass: flag(v, "lowPass"),
            spell: optional(v, "spell"),
            cast: optional(v, "cast"),
            fury: flag(v, "fury"),
            draw: optional(v, "draw"),
            from: optional(v, "from"),
            to: optional(v, "to"),
            rise: optional(v, "rise"),
            evade: optional(v, "evade"),
            slip: optional(v, "slip"),
            slip_time: optional(v, "slipTime"),
            slip_wait: optional(v, "slipWait"),
            finish: flag(v, "finish"),
            finisher: fallback(optional(v, "finisher"), 0.) as i32,
            linger: optional(v, "linger"),
            slip_from: optional(v, "slipFrom"),
            slip_to: optional(v, "slipTo"),
            fall: optional(v, "fall"),
            blow: optional(v, "blow"),
            force: optional(v, "force"),
        }
    }
}

#[derive(Clone, Copy)]
struct MonsterFrame {
    e: Enemy,
    p: Pose,
    prev: Enemy,
    boss_id: f64,
    time: f64,
    fraction: f64,
    incoming: f64,
    wound: f64,
    approach: f64,
    hit: Mark,
    landed: f64,
    clash_age: f64,
    rising_cut: bool,
    combo: f64,
    slam_chain: bool,
    reduced: bool,
    locked: bool,
}
impl Default for MonsterFrame {
    fn default() -> Self {
        Self {
            e: Enemy::default(),
            p: Pose::default(),
            prev: Enemy::default(),
            boss_id: f64::NAN,
            time: f64::NAN,
            fraction: f64::NAN,
            incoming: f64::NAN,
            wound: f64::NAN,
            approach: f64::NAN,
            hit: Mark::default(),
            landed: f64::NAN,
            clash_age: f64::NAN,
            rising_cut: false,
            combo: f64::NAN,
            slam_chain: false,
            reduced: false,
            locked: false,
        }
    }
}
impl MonsterFrame {
    fn read(v: &JsValue) -> Self {
        if v.is_null() || v.is_undefined() {
            return Self::default();
        }
        Self {
            e: Enemy::read(&field(v, "e").unwrap_or_default()),
            p: Pose::read(&field(v, "p").unwrap_or_default()),
            prev: Enemy::read(&field(v, "prev").unwrap_or_default()),
            boss_id: optional(v, "bossId"),
            time: optional(v, "time"),
            fraction: optional(v, "fraction"),
            incoming: optional(v, "incoming"),
            wound: optional(v, "wound"),
            approach: optional(v, "approach"),
            hit: Mark::read(&field(v, "hit").unwrap_or_default()),
            landed: optional(v, "landed"),
            clash_age: optional(v, "clashAge"),
            rising_cut: flag(v, "risingCut"),
            combo: optional(v, "combo"),
            slam_chain: flag(v, "slamChain"),
            reduced: flag(v, "reduced"),
            locked: flag(v, "locked"),
        }
    }
}

#[derive(Clone, Copy, Default)]
struct Action {
    present: bool,
    clip: f64,
    phase: f64,
    weight: f64,
    high: f64,
    shift: f64,
    sink: f64,
    coil: f64,
    seat: Seat,
    center: f64,
    lunge: f64,
    landing: f64,
    vault: bool,
    clearance: f64,
    pelvis: f64,
    lean: f64,
    pitch: f64,
    edge_yaw: f64,
    tremor: f64,
    extend: f64,
    palm: Palm,
    intercept: Target,
    counter_cut: CounterCut,
    twist: f64,
    bank: f64,
    lag: f64,
    head_lag: f64,
    pivot: f64,
    draw: f64,
    deflect: f64,
    sweep: f64,
    spine: Spine,
}

#[derive(Clone, Copy, Default)]
struct Seat {
    present: bool,
    depth: f64,
    weight: f64,
}

#[derive(Clone, Copy, Default)]
struct Palm {
    present: bool,
    reach: f64,
    elevation: f64,
}

#[derive(Clone, Copy, Default)]
struct CounterCut {
    present: bool,
    draw: f64,
    tide: bool,
    weight: f64,
}

#[derive(Clone, Copy, Default)]
struct Spine {
    present: bool,
    belt: f64,
    lumbar: f64,
    chest: f64,
    weight: f64,
}

#[derive(Clone, Copy, Default)]
struct Strike {
    present: bool,
    plant: f64,
    drop: f64,
    altitude: f64,
    retreat: f64,
    defeat: bool,
}

#[derive(Clone, Copy, Default)]
struct Pounce {
    present: bool,
    gather: f64,
    land: f64,
    pitch: f64,
    leap: f64,
    style: f64,
}

#[derive(Clone, Copy, Default)]
struct Scramble {
    hop: f64,
    twist: f64,
    step: f64,
}

#[derive(Clone, Copy, Default)]
struct Collapse {
    present: bool,
    age: f64,
    strength: f64,
}

#[derive(Clone, Copy, Default)]
struct Kneel {
    present: bool,
    weight: f64,
    both: bool,
}

#[derive(Clone, Copy, Default)]
struct Recoil {
    present: bool,
    phase: f64,
    weight: f64,
    snap: f64,
    arch: f64,
    drag: f64,
}

#[derive(Clone, Copy)]
struct Meta {
    drawing: Option<keys::Drawing>,
    paving: Option<f64>,
    cut_height: Option<f64>,
    planted_armour: bool,
    action: Action,
    airborne: Spine,
    ground_travel: f64,
    sprint_origin: f64,
    strike: Strike,
    dive: f64,
    pounce: Pounce,
    scramble: Scramble,
    collapse: Collapse,
    stagger_step: f64,
    kneel: Kneel,
    recoil: Recoil,
    // 1 shows the authored drawing, 0 leaves the joints to the spring.
    commit: f64,
    // The root is on its way to a melee mark. Do not brake it.
    lunge: bool,
}
impl Default for Meta {
    fn default() -> Self {
        Self {
            drawing: None,
            paving: None,
            cut_height: None,
            planted_armour: false,
            action: Action::default(),
            airborne: Spine::default(),
            ground_travel: 0.0,
            sprint_origin: f64::NAN,
            strike: Strike::default(),
            dive: f64::NAN,
            pounce: Pounce::default(),
            scramble: Scramble::default(),
            collapse: Collapse::default(),
            stagger_step: 0.0,
            kneel: Kneel::default(),
            recoil: Recoil::default(),
            commit: 0.,
            lunge: false,
        }
    }
}

#[derive(Clone, Copy, Default)]
struct Foot {
    x: f64,
    lift: f64,
}

#[derive(Clone, Copy, Default)]
struct Defeat {
    p: Stance,
    x: f64,
    y: f64,
    flash: f64,
    dissolve: f64,
}

#[derive(Clone, Copy, Default)]
struct LegAngles {
    thigh: f64,
    knee: f64,
    foot: f64,
}

#[derive(Clone, Copy, Default)]
struct FootPath {
    x: f64,
    y: f64,
    pitch: f64,
}

#[derive(Clone, Copy, Default)]
struct Stance {
    crouch: f64,
    lean: f64,
    yaw: f64,
    twist: f64,
    bank: f64,
    look: f64,
    head_turn: f64,
    right: f64,
    left: f64,
    heel: f64,
    toe: f64,
    right_pitch: f64,
    left_pitch: f64,
    right_z: f64,
    left_z: f64,
    arm: f64,
    elbow: f64,
    blade: f64,
    sweep: f64,
    off: f64,
    bend: f64,
    roll: f64,
    lift: f64,
    knockback: f64,
    wind: f64,
    spread: f64,
    shift: f64,
    sway: f64,
    shoulder: f64,
    open: f64,
    tilt: f64,
    counter: f64,
    guard: f64,
    guard_lift: f64,
    link: f64,
    impact: f64,
    pelvis: f64,
    stream: f64,
    brake: f64,
    whip: f64,
    meta: Meta,
}

#[wasm_bindgen(js_name=roadStride)]
pub fn road_stride(kind: f64) -> f64 {
    if kind == 1.0 {
        0.91
    } else {
        if kind == 4.0 {
            0.74
        } else {
            0.92
        }
    }
}

// During support, the foot travels backwards at road speed.
#[wasm_bindgen(js_name=footPath)]
pub fn foot_path_js(phase: f64, distance: f64, plant: f64) -> Vec<f64> {
    let v = foot_path(phase, distance, plant);
    vec![v.x, v.y, v.pitch]
}

fn foot_path(phase: f64, distance: f64, plant: f64) -> FootPath {
    let f = frac(phase);
    let front = distance * plant * 0.5;
    if f < plant {
        return FootPath {
            x: front - distance * f,
            y: 0.0,
            pitch: 0.0,
        };
    }
    let swing = (f - plant) / (1.0 - plant);
    let lift = f64::sin(PI * swing);
    FootPath {
        x: mix(-front, front, smooth(swing)) - 0.106 * f64::sin(TAU * swing) * lift,
        y: lift * (0.156 + 0.04 * f64::cos(PI * swing)),
        pitch: -0.8 * arc(swing / 0.69) + 0.15 * arc((swing - 0.69) / 0.31),
    }
}

// Planar projection of the creature rig's .22/.18 analytic solve.
#[wasm_bindgen(js_name=legAngles)]
pub fn leg_angles_js(x: f64, drop: f64, pitch: f64) -> Vec<f64> {
    let v = leg_angles(x, drop, pitch);
    vec![v.thigh, v.knee, v.foot]
}

fn leg_angles(x: f64, drop: f64, pitch: f64) -> LegAngles {
    let (mid, end) = crate::rig::motion_ik(
        [0.0, 0.0, 0.0],
        [x, -drop, 0.0],
        [1.0, 0.0, 0.0],
        0.22,
        0.18,
    );
    let thigh = f64::atan2(mid[0], -mid[1]);
    let knee = f64::atan2(end[0] - mid[0], mid[1] - end[1]) - thigh;
    LegAngles {
        thigh,
        knee,
        foot: pitch - thigh - knee,
    }
}

fn ready() -> Stance {
    Stance {
        crouch: 0.062,
        lean: 0.113,
        yaw: -0.4,
        twist: 0.19,
        bank: 0.0,
        look: 0.02,
        head_turn: 0.0,
        right: -0.151,
        left: 0.164,
        heel: 0.0,
        toe: 0.0,
        right_pitch: 0.0,
        left_pitch: 0.0,
        right_z: 0.0,
        left_z: 0.0,
        arm: 0.32,
        elbow: 1.04,
        blade: 0.99,
        sweep: 0.04,
        off: 0.55,
        bend: 1.26,
        roll: 0.0,
        lift: 0.0,
        knockback: 0.0,
        wind: 0.14,
        spread: 0.17,
        shift: 0.0,
        sway: 0.0,
        shoulder: 0.0,
        open: 0.0,
        tilt: 0.0,
        counter: 0.0,
        guard: 0.0,
        guard_lift: 0.0,
        link: 0.0,
        impact: 0.0,
        pelvis: 0.0,
        stream: 0.0,
        brake: 0.0,
        whip: 0.0,
        ..Default::default()
    }
}

// Keep the hips over the rear heel. Bring the sword shoulder forward
// and carry the guard hand low, with the pommel above the near vambrace.
fn lord_stance(time: f64) -> Stance {
    let beat = time * 1.68;
    let breath = f64::sin(beat) + 0.18 * f64::sin(2.0 * beat);
    let settle = f64::sin(beat - 0.79);
    Stance {
        yaw: -0.54,
        pelvis: 0.19,
        twist: 0.07,
        bank: 0.146 + 0.024 * settle,
        lean: 0.027 - 0.029 * breath,
        shift: -0.052 - 0.012 * settle,
        crouch: 0.137 - 0.018 * breath,
        right: -0.233,
        left: 0.252,
        right_z: 0.049,
        left_z: -0.052,
        look: -0.075 - 0.012 * breath,
        arm: 0.72 + 0.026 * settle,
        elbow: 0.97,
        spread: -0.39,
        blade: -0.51 + 0.019 * f64::sin(beat - 1.19),
        wind: 0.21 + 0.092 * f64::sin(beat - 0.96) + 0.034 * f64::sin(beat * 2.3),
        sweep: 0.14,
        off: -0.39,
        bend: 0.85,
        ..ready()
    }
}

fn walk(p: &mut Stance, phase: f64, stride: f64, speed: f64) {
    let near = foot_path(phase, stride, 0.53);
    let far = foot_path(phase + 0.5, stride, 0.53);
    let swing = f64::cos(TAU * (phase - 0.155));
    let spring = f64::powi(f64::sin(TAU * (phase - 0.16)), 2);
    {
        let amount = speed;
        if amount > 0.0 {
            p.right = mix(p.right, near.x, amount);
            p.left = mix(p.left, far.x, amount);
            p.heel = mix(p.heel, near.y, amount);
            p.toe = mix(p.toe, far.y, amount);
            p.right_pitch = mix(p.right_pitch, near.pitch, amount);
            p.left_pitch = mix(p.left_pitch, far.pitch, amount);
            p.crouch = mix(p.crouch, 0.082 - spring * 0.066, amount);
            p.lean = mix(p.lean, 0.49 - 0.065 * spring, amount);
            p.pelvis = mix(p.pelvis, -0.13 * swing, amount);
            p.twist = mix(p.twist, 0.44 * swing, amount);
            p.yaw = mix(p.yaw, -0.34, amount);
            p.arm = mix(p.arm, -0.35 - 0.76 * swing, amount);
            p.elbow = mix(p.elbow, 1.06 - 0.49 * swing, amount);
            p.off = mix(p.off, -0.21 + 0.89 * swing, amount);
            p.bend = mix(p.bend, 1.35 + 0.29 * swing, amount);
            p.blade = mix(p.blade, 3.48 + 0.26 * swing, amount);
            p.sweep = mix(p.sweep, -0.13, amount);
            p.wind = mix(p.wind, 0.73, amount);
            p.spread = mix(p.spread, 0.23, amount);
        }
    };
}

fn air_recoil(p: &mut Stance, weight: f64, fold: f64, hero: bool) {
    if weight <= 0.0 {
        return;
    }
    // The pelvis rolls away from the blow. Close the ribs over the
    // leading thigh as the head catches up, then reach for the road.
    p.meta.airborne = Spine {
        belt: (if hero {
            -0.38 + 0.49 * fold
        } else {
            -0.92 + 0.46 * fold
        }),
        lumbar: (if hero {
            -0.19 + 0.47 * fold
        } else {
            -0.52 + 0.78 * fold
        }),
        chest: 0.09 + (if hero { 0.56 } else { 1.01 }) * fold,
        weight,
        present: true,
    };
    {
        let amount = weight;
        if amount > 0.0 {
            p.right = mix(
                p.right,
                if hero {
                    -0.21 - 0.045 * fold
                } else {
                    -0.29 - 0.084 * fold
                },
                amount,
            );
            p.left = mix(
                p.left,
                0.08 + (if hero { 0.087 } else { 0.17 }) * fold,
                amount,
            );
            p.heel = mix(
                p.heel,
                0.11 + (if hero { 0.035 } else { 0.075 }) * fold,
                amount,
            );
            p.toe = mix(
                p.toe,
                (if hero { 0.214 } else { 0.247 }) - 0.129 * fold,
                amount,
            );
            p.right_pitch = mix(p.right_pitch, if hero { -0.84 } else { -1.18 }, amount);
            p.left_pitch = mix(p.left_pitch, -0.64 + 0.87 * fold, amount);
            p.arm = mix(
                p.arm,
                if hero {
                    -0.53 + 0.39 * fold
                } else {
                    -1.19 - 0.47 * fold
                },
                amount,
            );
            p.elbow = mix(p.elbow, 0.56 + 0.35 * fold, amount);
            p.off = mix(
                p.off,
                if hero {
                    0.67 - 0.34 * fold
                } else {
                    1.76 - 0.62 * fold
                },
                amount,
            );
            p.bend = mix(
                p.bend,
                (if hero { 0.78 } else { 0.39 }) + 0.62 * fold,
                amount,
            );
            p.spread = mix(p.spread, if hero { 0.22 } else { 0.49 }, amount);
            p.open = mix(p.open, 1.0, amount);
        }
    };
    p.whip += (1.04 - 2.12 * fold) * weight;
}

fn start_action(clip: f64, phase: f64, weight: f64, high: f64) -> Action {
    // Add breakdown poses in clip space. The pelvis changes direction first,
    // the ribs unwind later and the wrist catches up at contact.

    Action {
        clip,
        phase: clamp(phase),
        weight: clamp(weight),
        high,
        shift: 0.0,
        sink: 0.0,
        pelvis: 0.0,
        lean: 0.0,
        pitch: 0.0,
        edge_yaw: 0.0,
        extend: 0.0,
        twist: 0.0,
        bank: 0.0,
        lag: 0.0,
        present: true,
        ..Default::default()
    }
}

fn play(p: &mut Stance, clip: f64, phase: f64, weight: f64) {
    let mut a = start_action(clip, phase, weight, 0.0);
    if clip == motion::SLAM {
        let drag = pulse(phase, 0.0, 0.135, 0.18, 0.31);
        let overhead = pulse(phase, 0.19, 0.35, 0.435, 0.51);
        let strike = pulse(phase, 0.46, 0.56, 0.66, 0.81);
        let crush = pulse(phase, 0.56, 0.635, 0.68, 0.8);
        // Keep both grips in reach until the road lock releases at .79.
        let rebound = pulse(phase, 0.76, 0.84, 0.86, 0.97);
        a.shift = -0.058 * drag - 0.04 * overhead + 0.026 * crush - 0.051 * rebound;
        a.sink = 0.059 * drag - 0.035 * overhead + 0.056 * crush - 0.047 * rebound;
        a.pelvis = 0.46 * drag + 0.25 * overhead - 0.43 * strike;
        a.twist = -0.24 * drag - 0.26 * overhead + 0.49 * strike;
        a.lean = 0.16 * drag - 0.19 * overhead + 0.1 * crush - 0.27 * rebound;
        a.bank = -0.21 * overhead + 0.13 * crush;
        a.lag = 0.24 * pulse(phase, 0.39, 0.46, 0.48, 0.54) + 0.31 * rebound;
    } else if clip == motion::ODACHI {
        // Open the belt first. Hold the weapon shoulder behind it, then
        // let the ribs pass the hips as the two gauntlets drive through.
        let chamber = pulse(phase, 0.0, 0.21, 0.31, 0.39);
        let drive = pulse(phase, 0.285, 0.354, 0.37, 0.46);
        let sweep = pulse(phase, 0.353, 0.444, 0.48, 0.65);
        let arrest = pulse(phase, 0.43, 0.52, 0.63, 0.81);
        a.pelvis = 0.43 * chamber + 0.43 * drive - 0.27 * arrest;
        a.twist = -0.16 * chamber - 0.24 * drive + 0.69 * sweep + 0.17 * arrest;
        a.pitch = -0.14 * chamber - 0.14 * sweep - 0.04 * arrest;
        a.edge_yaw = -0.24 * drive + 0.39 * arrest;
        a.bank = 0.25 * chamber + 0.16 * arrest;
        a.lag = 0.24 * pulse(phase, 0.325, 0.369, 0.38, 0.42)
            + 0.275 * pulse(phase, 0.39, 0.42, 0.43, 0.49);
        a.extend = 0.76 * sweep;
    } else if clip == motion::DASH {
        let launch = pulse(phase, 0.02, 0.13, 0.16, 0.25);
        let fly = pulse(phase, 0.22, 0.29, 0.46, 0.58);
        let brake = pulse(phase, 0.49, 0.6, 0.64, 0.735);
        a.shift = -0.053 * launch + 0.066 * brake;
        a.sink = 0.07 * launch + 0.058 * brake;
        // Push from the back leg while the sword is still behind the belt.
        let push = pulse(phase, 0.095, 0.181, 0.194, 0.29);
        let ribs = pulse(phase, 0.162, 0.234, 0.246, 0.31);
        a.shift += 0.065 * push;
        a.pelvis = 0.5 * launch + 0.6 * push - 0.57 * fly - 0.16 * brake;
        a.twist = -0.24 * launch + 0.53 * ribs + 0.48 * fly + 0.27 * brake;
        a.head_lag = -0.19 * ribs + 0.17 * brake;
        a.bank = -0.17 * fly + 0.19 * brake;
        a.edge_yaw = 1.79 * launch;
        a.extend = fly;
    } else if clip == motion::KESA || clip == motion::RISING || clip == motion::SPIN {
        let spin = clip == motion::SPIN;
        let up = clip == motion::RISING;
        let direction = if up { -1.0 } else { 1.0 };
        let coil = pulse(
            phase,
            0.03,
            if spin { 0.14 } else { 0.19 },
            if spin { 0.15 } else { 0.22 },
            if spin { 0.21 } else { 0.31 },
        );
        let drive = pulse(phase, if spin { 0.34 } else { 0.28 }, 0.408, 0.433, 0.54);
        let carry = pulse(phase, 0.43, 0.54, 0.62, 0.83);
        let catch_step = pulse(phase, 0.465, 0.58, 0.68, 0.84);
        let settle = pulse(phase, 0.69, 0.8, 0.83, 0.98);
        a.shift = -0.048 * coil
            + (if spin {
                0.022
            } else {
                if up {
                    0.04
                } else {
                    0.064
                }
            }) * drive
            + (if spin { 0.014 } else { 0.043 }) * carry
            - 0.027 * settle;
        a.sink = (if up { 0.043 } else { 0.066 }) * coil
            + (if spin {
                -0.023
            } else {
                if up {
                    0.022
                } else {
                    0.008
                }
            }) * drive
            + (if up {
                0.032
            } else {
                if spin {
                    -0.015
                } else {
                    0.022
                }
            }) * catch_step
            + 0.046 * settle;
        a.pelvis =
            direction * ((if up { 0.72 } else { 0.45 }) * coil - 0.64 * drive - 0.29 * carry);
        a.twist = direction
            * (-0.25 * coil + 0.68 * drive + (if spin { 0.08 } else { 0.23 }) * carry
                - 0.14 * settle);
        a.lean = (if up { 0.13 } else { -0.12 }) * coil + (if up { -0.12 } else { 0.09 }) * drive;
        a.bank = direction * (-0.16 * coil + 0.13 * carry);
        a.lag = direction * 0.19 * pulse(phase, 0.25, 0.34, 0.365, 0.42);
        // Keep the loaded blade in profile even when the ribs face upstage.
        a.edge_yaw = (if spin {
            2.19
        } else {
            if up {
                2.36
            } else {
                1.37
            }
        }) * coil
            + (if up { 0.42 } else { 0.0 }) * drive;
        a.extend = 0.58 * drive - 0.22 * coil - (if up { 0.0 } else { 0.24 }) * catch_step;
    }
    p.meta.action = a;
}

// Roll around the ball. The IK pass adds the clip's lateral pivot.
fn roll_heel(p: &mut Stance, roll: f64) {
    let ankle = sandal_roll(roll);
    p.right_pitch -= roll;
    p.heel += ankle.y;
    p.right += ankle.x;
}

fn cut_clip(combo: f64) -> f64 {
    if combo == 3.0 {
        motion::SPIN
    } else {
        if combo == 2.0 {
            motion::RISING
        } else {
            motion::KESA
        }
    }
}

// A rotary gallop has two suspension phases. The forefeet land after
// extension, the hind feet after gathering underneath the chest. Each
// contact travels one stride backwards per cycle in road coordinates.
const WOLF_STRIDE: f64 = 1.68;
#[wasm_bindgen(js_name=wolfStrideFor)]
pub fn wolf_stride_for(id: f64) -> f64 {
    WOLF_STRIDE * (1.0 + 0.102 * f64::sin(id * 2.4))
}

mod defeat;
mod hero;
mod monster;
pub(crate) mod skeleton;
pub(crate) mod skin;
use defeat::{defeat_rim, defeat_stance};
use hero::hero_stance;
use monster::{lord_cut_age, monster_stance, BROKEN_GUARD};

#[wasm_bindgen]
#[derive(Clone)]
pub struct MotionPose {
    stance: Stance,
    fall: [f64; 4],
    vault_start: f64,
    actor: i32,
}
impl MotionPose {
    fn new(stance: Stance) -> Self {
        Self {
            stance,
            fall: [0.; 4],
            vault_start: f64::NAN,
            actor: 0,
        }
    }
    fn damped(&self, data: &[f64]) -> Stance {
        let mut p = self.stance;
        if data.len() >= 40 {
            p.crouch = data[0];
            p.lean = data[1];
            p.yaw = data[2];
            p.twist = data[3];
            p.bank = data[4];
            p.look = data[5];
            p.head_turn = data[6];
            p.right = data[7];
            p.left = data[8];
            p.heel = data[9];
            p.toe = data[10];
            p.right_pitch = data[11];
            p.left_pitch = data[12];
            p.right_z = data[13];
            p.left_z = data[14];
            p.arm = data[15];
            p.elbow = data[16];
            p.blade = data[17];
            p.sweep = data[18];
            p.off = data[19];
            p.bend = data[20];
            p.roll = data[21];
            p.lift = data[22];
            p.knockback = data[23];
            p.wind = data[24];
            p.spread = data[25];
            p.shift = data[26];
            p.sway = data[27];
            p.shoulder = data[28];
            p.open = data[29];
            p.tilt = data[30];
            p.counter = data[31];
            p.guard = data[32];
            p.guard_lift = data[33];
            p.link = data[34];
            p.impact = data[35];
            p.pelvis = data[36];
            p.stream = data[37];
            p.brake = data[38];
            p.whip = data[39];
        }
        p
    }
}

#[wasm_bindgen]
impl MotionPose {
    pub fn channels(&self) -> Vec<f64> {
        let p = self.stance;
        vec![
            p.crouch,
            p.lean,
            p.yaw,
            p.twist,
            p.bank,
            p.look,
            p.head_turn,
            p.right,
            p.left,
            p.heel,
            p.toe,
            p.right_pitch,
            p.left_pitch,
            p.right_z,
            p.left_z,
            p.arm,
            p.elbow,
            p.blade,
            p.sweep,
            p.off,
            p.bend,
            p.roll,
            p.lift,
            p.knockback,
            p.wind,
            p.spread,
            p.shift,
            p.sway,
            p.shoulder,
            p.open,
            p.tilt,
            p.counter,
            p.guard,
            p.guard_lift,
            p.link,
            p.impact,
            p.pelvis,
            p.stream,
            p.brake,
            p.whip,
        ]
    }
    pub fn fall(&self) -> Vec<f64> {
        self.fall.to_vec()
    }
    #[wasm_bindgen(getter,js_name=vaultStart)]
    pub fn vault_start(&self) -> f64 {
        self.vault_start
    }
}

#[wasm_bindgen(js_name=neutralPose)]
pub fn neutral_pose() -> MotionPose {
    MotionPose::new(ready())
}

#[wasm_bindgen(js_name=heroStance)]
pub fn hero_stance_js(
    frame: &JsValue,
    time: f64,
    menu: bool,
    _has_sampler: bool,
    vault: f64,
) -> MotionPose {
    let mut pose = MotionPose::new(hero_stance(HeroFrame::read(frame), time, menu));
    pose.vault_start = vault;
    pose
}

#[wasm_bindgen(js_name=monsterStance)]
pub fn monster_stance_js(frame: &JsValue) -> MotionPose {
    let frame = MonsterFrame::read(frame);
    let mut pose = MotionPose::new(monster_stance(frame));
    pose.actor = frame.e.id as i32;
    pose
}

#[wasm_bindgen(js_name=lordStance)]
pub fn lord_stance_js(time: f64) -> MotionPose {
    MotionPose::new(lord_stance(time))
}

#[wasm_bindgen(js_name=lordCutAge)]
pub fn lord_cut_age_js(frame: &JsValue) -> Option<f64> {
    let age = lord_cut_age(MonsterFrame::read(frame));
    (!age.is_nan()).then_some(age)
}

#[wasm_bindgen(js_name=defeatStance)]
pub fn defeat_stance_js(
    mark: &JsValue,
    base: &MotionPose,
    channels: &[f64],
    time: f64,
    rising: bool,
    reduced: bool,
) -> Option<MotionPose> {
    let m = Mark::read(mark);
    if time < m.start {
        return None;
    }
    let d = defeat_stance(m, base.damped(channels), time, rising, reduced);
    let mut result = MotionPose::new(d.p);
    result.actor = m.id as i32;
    result.fall = [d.x, d.y, d.flash, d.dissolve];
    Some(result)
}

#[wasm_bindgen(js_name=cutPitch)]
pub fn cut_pitch(combo: f64, t: f64) -> f64 {
    blade_pitch(
        crate::rig::motion_palette(cut_clip(combo), sword_phase(t, false, combo == 3., false)).1,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn three_distinct_cut_arcs_cross_at_36_ms() {
        for (combo, expected) in [(1., -0.21), (2., 0.29), (3., -0.49)] {
            assert!((cut_pitch(combo, 0.036) - expected).abs() < 1e-5);
        }
        let tip = |clip, phase| crate::rig::motion_palette(clip, phase).0[55];
        assert!(tip(motion::KESA, 0.34) > 1.4 && tip(motion::KESA, 0.63) < 0.2);
        assert!(tip(motion::RISING, 0.22) < 0.1 && tip(motion::RISING, 0.64) > 1.4);
        assert!(tip(motion::SPIN, 0.36) > 1.4 && tip(motion::SPIN, 0.65) < 0.12);
    }
    #[test]
    fn defeated_lord_kneels_and_bows_before_dissolving() {
        let m = Mark {
            kind: fx::FINISH as f64,
            target: -6.,
            id: 7.,
            keeper: 2.,
            start: 0.,
            pose: Pose {
                x: 2.,
                y: -0.2,
                size: 1.,
                depth: 0.,
                ..Default::default()
            },
            ..Default::default()
        };
        let base = lord_stance(0.);
        let sample = |t| defeat_stance(m, base, t, false, false);
        assert_eq!(sample(0.).p.lean, base.lean);
        let bowed = sample(0.62);
        assert_eq!(bowed.p.meta.kneel.weight, 1.);
        assert!(!bowed.p.meta.kneel.both);
        assert!(bowed.p.look < -0.5 && bowed.p.lean > 0.4);
        assert_eq!(bowed.y, 0.);
        assert_eq!(bowed.dissolve, 0.);
        assert_eq!(sample(0.95).dissolve, 1.);
    }
    #[test]
    fn oni_plants_before_compressing_and_pulls_the_club_after_the_chest() {
        let sample = |t| {
            monster_stance(MonsterFrame {
                e: Enemy {
                    id: 4.,
                    kind: 6.,
                    x: 263.,
                    attack: attack::SLAM as f64,
                    tell: 0.,
                    windup: 28.,
                    open: 1.,
                    ..Default::default()
                },
                boss_id: 0.,
                time: t,
                fraction: 0.,
                incoming: t,
                wound: 1.,
                p: Pose {
                    x: 1.07,
                    y: 0.,
                    size: 1.48,
                    ..Default::default()
                },
                ..Default::default()
            })
        };
        let plant = sample(0.);
        let seat = sample(0.102);
        let breath = sample(0.25);
        let lift = sample(0.49);
        assert_eq!(
            (plant.heel, plant.toe, plant.meta.strike.plant),
            (0., 0., 1.)
        );
        assert!(seat.meta.action.seat.depth > plant.meta.action.seat.depth + 0.10);
        assert!(breath.meta.action.seat.depth < seat.meta.action.seat.depth);
        assert!(breath.meta.action.spine.chest < seat.meta.action.spine.chest);
        assert_eq!(breath.meta.strike.plant, 1.);
        assert!(lift.meta.strike.plant < 0.5);
        assert_eq!(sample(0.49).meta.action.clip, motion::SLAM);
        assert!(!sample(0.743).meta.action.present);
        for i in 0..74 {
            let t = i as f64 * 0.01;
            assert!(sample(t + 0.01).meta.action.phase > sample(t).meta.action.phase);
        }
    }

    #[test]
    fn oni_blends_once_on_the_last_approach_step() {
        // Hold the gait phase fixed while crossing the 76-unit transition.
        let sample = |x| {
            monster_stance(MonsterFrame {
                e: Enemy {
                    x,
                    kind: 6.,
                    id: 28.,
                    attack: attack::ORB as f64,
                    windup: 40.,
                    tell: 0.,
                    stun: 0.,
                    open: 0.,
                    retreat: 0.,
                    ..Default::default()
                },
                p: Pose {
                    x: 2.,
                    size: 1.,
                    ..Default::default()
                },
                boss_id: 0.,
                time: 0.45,
                fraction: 0.18,
                incoming: 0.52,
                wound: 0.39,
                reduced: true,
                ..Default::default()
            })
        };
        let [walk, mid, brace] = [554., 516., 478.].map(sample);
        assert!((walk.lean - brace.lean).abs() > 1e-4);
        assert!((mid.lean - (walk.lean + brace.lean) / 2.).abs() < 1e-10);
        assert!((mid.shift - (walk.shift + brace.shift) / 2.).abs() < 1e-10);
    }
    #[test]
    fn odachi_load_chamber_release_and_recovery() {
        let m = MonsterFrame {
            boss_id: 2.,
            e: Enemy {
                kind: 6.,
                attack: attack::RUSH as f64,
                windup: 30.,
                ..Default::default()
            },
            p: Pose {
                x: 1.28,
                size: 1.,
                ..Default::default()
            },
            ..Default::default()
        };
        let pose = |t| {
            let mut p = lord_stance(0.);
            monster::execution(&mut p, m, t);
            p
        };
        let phases = [-0.9, -0.45, -0.05, 0., 0.19].map(|t| pose(t).meta.action.phase);
        assert!(phases.windows(2).all(|pair| pair[1] > pair[0]));
        assert!((phases[2] - 0.31).abs() < 1e-8);
        assert_eq!(phases[3], 0.42);
        assert_eq!(pose(0.).meta.action.clip, motion::ODACHI);
    }
}

/// Typed frames for the native contact sweep. The browser reads JS records.
#[cfg(test)]
pub(crate) mod probe {
    use super::*;
    #[derive(Clone, Copy)]
    pub(crate) struct Frame {
        pub e: Enemy,
        pub p: Pose,
        pub prev: Enemy,
        pub boss: f64,
        pub time: f64,
        pub fraction: f64,
        pub incoming: f64,
        pub wound: f64,
        pub hit: Mark,
        pub combo: f64,
    }
    pub(crate) fn monster(f: Frame) -> MotionPose {
        let mut q = MotionPose::new(monster_stance(MonsterFrame {
            e: f.e,
            p: f.p,
            prev: f.prev,
            boss_id: f.boss,
            time: f.time,
            fraction: f.fraction,
            incoming: f.incoming,
            wound: f.wound,
            hit: f.hit,
            combo: f.combo,
            ..Default::default()
        }));
        q.actor = f.e.id as i32;
        q
    }
    pub(crate) fn hero(time: f64, x: f64, stagger: f64, cut: f64, combo: f64) -> MotionPose {
        MotionPose::new(hero_stance(
            HeroFrame {
                x,
                y: 0.,
                stride: 0.,
                pace: 0.,
                cut,
                combo,
                windup: 0.,
                stagger,
                dash: -1.,
                spell: 0.,
                cast: 0.,
                ..Default::default()
            },
            time,
            false,
        ))
    }
    /// The last cut of a duel, `cut` seconds after its key.
    pub(crate) fn finisher(time: f64, x: f64, cut: f64, finisher: i32, linger: f64) -> MotionPose {
        MotionPose::new(hero_stance(
            HeroFrame { x, y: 0., cut, combo: 1., windup: 0., stagger: 10., dash: -1., spell: 0., cast: 0., finish: true, finisher, linger, ..Default::default() },
            time,
            false,
        ))
    }
    pub(crate) fn defeat(m: Mark, base: &MotionPose, c: &[f64], time: f64) -> MotionPose {
        let d = defeat_stance(m, base.damped(c), time, false, false);
        let mut q = MotionPose::new(d.p);
        q.actor = m.id as i32;
        q.fall = [d.x, d.y, d.flash, d.dissolve];
        q
    }
}
