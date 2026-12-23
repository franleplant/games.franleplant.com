//! Fit the hero's skeleton to one drawing. Feet are placed first, then the
//! belt, spine, sword arm and support hand.
use super::*;
use crate::rig_motion::keys::{Drawing, Key, EDGE};

const FEET_Z: [f64; 2] = [0.085, -0.075];
const FOOT_YAW: [f64; 2] = [-0.34, -0.1];

pub(super) fn drawn(r: &Rig, p: Stance) -> Option<Drawing> {
    p.meta
        .drawing
        .filter(|_| r.enemy.is_nan() && r.keeper.is_nan())
}

fn frame(yaw: f64, lean: f64, bank: f64) -> Q {
    Q::axis(Z, -lean).multiply(Q::axis(Y, yaw)).multiply(Q::axis(X, bank))
}

// Peel the heel about the ball, or the toe about the heel.
fn ankle(pitch: f64) -> (f64, f64) {
    let (s, c) = pitch.sin_cos();
    if pitch >= 0. {
        (0.091 * (1. - c) + 0.04 * s, 0.091 * s + 0.04 * (c - 1.))
    } else {
        (-0.035 * (1. - c) + 0.04 * s, -0.035 * s + 0.04 * (c - 1.))
    }
}

pub(super) fn solve(r: &mut Rig, p: Stance, k: Key, tremor: f64) {
    let sole = sole_height(r);
    let stage = stage_height(r);
    let hips = frame(k.hip_yaw, k.hip_lean, k.hip_bank);
    let chest = frame(k.chest_yaw, k.chest_lean, k.chest_bank);
    // The mask is modelled with its chin up.
    let head = frame(k.head_yaw, k.head_pitch + 0.14, 0.);
    r.b[HIPS].q = hips;
    let spine = hips.invert().multiply(chest).normalize();
    r.b[LUMBAR].q = ID.slerp(spine, 0.45);
    r.b[TORSO].q = r.b[LUMBAR].q.invert().multiply(spine);
    let gaze = chest.invert().multiply(head).normalize();
    if r.b[NECK].present {
        r.b[NECK].q = ID.slerp(gaze, 0.5);
        r.b[HEAD].q = r.b[NECK].q.invert().multiply(gaze);
    } else {
        r.b[HEAD].q = gaze;
    }

    // Lower the belt until both bearing legs reach their marks.
    let reach = r.b[KNEE].position.length() + r.b[FOOT].position.length() - 0.004;
    let feet = [
        (k.right, k.right_y, k.right_pitch),
        (k.left, k.left_y, k.left_pitch),
    ];
    let x = k.x + tremor;
    let mut height = sole + k.y;
    let mut goals = [V::default(); 2];
    let mut sockets = goals;
    for i in 0..2 {
        let (fx, fy, pitch) = feet[i];
        let (dx, dy) = ankle(pitch);
        goals[i] = V::new(fx + dx, sole + fy.max(0.) + dy, FEET_Z[i]);
        sockets[i] = r.b[THIGH + 3 * i].position.apply_quaternion(hips);
        let mut flat = V::new(goals[i].x - x - sockets[i].x, 0., goals[i].z - sockets[i].z);
        let limit = 0.97 * reach;
        if flat.length() > limit {
            let short = flat.set_length(limit);
            goals[i] = goals[i].add(short.sub(flat));
            flat = short;
        }
        let ceiling = goals[i].y + (reach * reach - flat.length_sq()).sqrt() - sockets[i].y;
        height = height.min(ceiling);
    }
    let belt = V::new(x, height, 0.);
    r.b[HIPS].position = belt.add(V::new(0., k.lift - stage, 0.));
    for i in 0..2 {
        let foot = Q::axis(Y, FOOT_YAW[i]).multiply(Q::axis(Z, -feet[i].2));
        // Knees point where the belt does. Lying down, that is the sky.
        let flat = smooth((k.hip_lean.abs() - 1.12) / 0.3);
        let front = V::new(1., 0., 0.).lerp(V::new(1., 0., 0.).apply_quaternion(hips), flat);
        let pole = V::new(
            sockets[i].x + front.x,
            sockets[i].y + front.y,
            sockets[i].z + front.z + if i == 0 { 0.3 } else { 0.06 },
        );
        r.limb(
            THIGH + 3 * i,
            hips,
            sockets[i],
            goals[i].sub(belt),
            pole.array(),
            foot,
            1.,
        );
    }

    // Solve the arms in chest space. The collar is level with the sockets.
    let view = chest.invert();
    let collar = V::new(0., r.b[ARM].position.y, 0.);
    let near = r.b[ARM].position;
    let far = r.b[OFF_ARM].position;
    let mut edge = Q::axis(Y, k.sweep)
        .multiply(Q::axis(Z, k.pitch))
        .multiply(Q::axis(X, k.roll));
    // Bring the edge onto the body it is about to open.
    let hit = p.meta.action.intercept;
    let mut wrist = V::new(k.hand_x, k.hand_y, k.hand_z);
    if hit.present && hit.weight > 0. {
        let grip = r.world(TORSO, collar).add(wrist.mul(r.scale.y));
        let dy = (grip.z * crate::stage::pitch() - hit.y) / crate::stage::rise() - grip.y;
        let aim = dy.atan2((hit.x - grip.x).max(0.3 * r.scale.y));
        let turn = (aim - k.pitch).clamp(-0.42, 0.42) * hit.weight;
        edge = Q::axis(Z, turn).multiply(edge);
        wrist.y += 0.09 * turn;
    }
    // Skim the paving instead of burying the point.
    let grip = k.lift.max(0.) + belt.y + collar_height(r, chest) + wrist.y;
    let ray = r.b[TIP].position.apply_quaternion(edge);
    let dip = (0.025 - grip) - ray.y;
    if dip > 0. {
        let y = (ray.y + dip).min(0.);
        let flat = V::new(ray.x, 0., ray.z).set_length((ray.length_sq() - y * y).max(0.).sqrt());
        edge = Q::arc(ray.normalize(), V::new(flat.x, y, flat.z).normalize()).multiply(edge);
    }
    let blade = view.multiply(edge);
    let mut wrist = wrist.apply_quaternion(view).add(collar);
    // Fingers curl from rest every frame; the wrist must not accumulate.
    r.b[OFF_HAND].q = ID;
    let hands = Stance { open: k.open, guard: k.grip, ..p };
    articulate_hands(r, hands, k.grip, Action::default());
    let support = support_pin(r, hands);
    if let Some((pin, palm, _)) = support {
        // Slide the rigid hilt into the overlap of both arms' reach.
        let hold = blade.multiply(Q::axis(X, -0.32 - 0.27 * k.grip));
        let spacing = pin.apply_quaternion(blade).sub(palm.apply_quaternion(hold));
        let center = far.sub(spacing);
        for _ in 0..4 {
            wrist = wrist.sub(near).clamp_length(0.1, 0.334).add(near);
            let fitted = wrist.sub(center).clamp_length(0.1, 0.334).add(center);
            wrist = wrist.lerp(fitted, k.grip);
        }
    }
    let elbow = |s: f64| V::new(-0.24, -0.42, 0.3 * s).apply_quaternion(view.multiply(Q::axis(Y, 0.5 * k.chest_yaw)));
    r.limb(ARM, ID, near, wrist, near.add(elbow(1.)).array(), blade, 1.);
    r.share_twist(ELBOW);
    let palm = V::new(k.off_x, k.off_y, k.off_z).apply_quaternion(view).add(collar);
    let curl = r.b[OFF_HAND].q;
    r.limb(OFF_ARM, ID, far, palm, far.add(elbow(-1.)).array(), ID, 1.);
    r.b[OFF_HAND].q = Q::euler(-0.41 * k.open, 0., 0.5 * k.open, "XYZ").multiply(curl);
    if let Some((pin, palm, weight)) = support {
        seat_pommel(r, weight, pin, palm, Action::default());
    }
    r.b[WEAPON].q = ID;
}

// Carry the last displayed drawing across a change of action and spend the
// difference on a short, eased decay. Within an action keys play untouched.
#[derive(Clone, Copy, Default)]
struct Carry {
    time: f64,
    tag: i32,
    clock: f64,
    since: f64,
    blend: f64,
    offset: [f64; Key::N],
    shown: Key,
    /// Leaving a run, the foot that bears him: right, left or neither.
    bears: [bool; 2],
    /// Speed of that foot under him.
    slide: f64,
    /// When the picture before this one was drawn, and the sword's pitch in it.
    before: (f64, f64),
}
thread_local! {
    static CARRY: std::cell::Cell<Option<Carry>> = const { std::cell::Cell::new(None) };
}

pub(super) fn blend(d: Drawing, time: f64) -> Key {
    let previous = CARRY.get().filter(|c| time > 0. && (0. ..0.2).contains(&(time - c.time)));
    let mut now = previous.unwrap_or(Carry {
        tag: d.tag,
        since: f64::NEG_INFINITY,
        ..Default::default()
    });
    if now.tag != d.tag || (previous.is_some() && d.clock < now.clock - 0.06) {
        let low = now.shown.right_y < now.shown.left_y;
        let apart = (now.shown.right_y - now.shown.left_y).abs() > 0.02;
        now.bears = if now.tag == 8 || apart && now.bears != [false; 2] { [low, !low] } else { [false; 2] };
        // The stone under it went on since the last picture.
        let mut from = now.shown;
        if now.tag == 8 {
            let gone = now.slide * (time - now.time).max(0.);
            *(if low { &mut from.right } else { &mut from.left }) += gone;
        }
        let (from, to) = (from.array(), d.key.array());
        now.offset = std::array::from_fn(|i| {
            let gap = from[i] - to[i];
            if EDGE.contains(&i) {
                (gap + PI).rem_euclid(TAU) - PI
            } else {
                gap
            }
        });
        now.since = previous.map_or(time, |c| c.time);
        now.blend = d.blend;
    }
    // A paused clock draws the same picture again.
    if time > now.time {
        now.before = (now.time, now.shown.pitch);
    }
    let (then, pitch) = now.before;
    now.tag = d.tag;
    now.clock = d.clock;
    now.time = time;
    let u = clamp((time - now.since) / now.blend.max(1e-6));
    let spent = |u: f64| 1. - u * u * u * (u * (6. * u - 15.) + 10.);
    let left = spent(u);
    let mut a = d.key.array();
    if left > 0. {
        for i in 0..Key::N {
            a[i] += now.offset[i] * left;
        }
    }
    let mut key = Key::from(a);
    if left > 0. {
        // Step to the new mark instead of sliding there on a flat sole.
        let hop = 4. * u * (1. - u);
        let step = |gap: f64| (0.45 * gap.abs()).min(0.09) * hop;
        let gap = Key::from(now.offset);
        if now.bears == [false; 2] {
            key.right_y += step(gap.right);
            key.left_y += step(gap.left);
        } else {
            // Out of a run the flying foot comes down first. The other one
            // stays on its stone until then, and only then steps.
            let foot = |bears: bool| {
                let u = clamp(if bears { (u - 0.5) / 0.5 } else { u / 0.5 });
                (spent(u), 4. * u * (1. - u))
            };
            let (r, l) = (foot(now.bears[0]), foot(now.bears[1]));
            let rise = |gap: f64, hop: f64| (0.6 * gap.abs()).min(0.09) * hop;
            key.right = d.key.right + gap.right * r.0;
            key.right_y = d.key.right_y + gap.right_y * r.0 + rise(gap.right, r.1);
            key.right_pitch = d.key.right_pitch + gap.right_pitch * r.0;
            key.left = d.key.left + gap.left * l.0;
            key.left_y = d.key.left_y + gap.left_y * l.0 + rise(gap.left, l.1);
            key.left_pitch = d.key.left_pitch + gap.left_pitch * l.0;
        }
    }
    // Change stance over a bearing foot, never from a seat in the air.
    let floor = |k: Key| k.right_y.min(k.left_y);
    if d.key.lift < 0.01 && floor(d.key) < 0.01 {
        let float = floor(key).max(0.);
        key.right_y -= float;
        key.left_y -= float;
        key.lift = key.lift.min(d.key.lift.max(now.shown.lift * left));
    }
    // Out of a run, into one and through a windup the wrist turns the sword at
    // a speed the eye can follow. Only the strike itself is faster.
    const WRIST: f64 = 13.;
    let easy = d.tag == 8 || ((5..8).contains(&d.tag) || d.tag > 40) && d.clock < -0.04;
    if easy && previous.is_some() && (0. ..0.2).contains(&(time - then)) {
        let most = WRIST * (time - then);
        let turn = (key.pitch - pitch + PI).rem_euclid(TAU) - PI;
        key.pitch += turn.clamp(-most, most) - turn;
    }
    if d.tag == 8 && previous.is_some_and(|c| c.tag == 8 && c.time < time) {
        let old = now.shown;
        let step = if key.right_y < key.left_y { key.right - old.right } else { key.left - old.left };
        now.slide = (step / (time - then)).min(0.);
    }
    now.shown = key;
    CARRY.set(Some(now));
    key
}

// Height of the collar above the belt.
fn collar_height(r: &Rig, chest: Q) -> f64 {
    let waist = r.b[HIPS].q.multiply(r.b[LUMBAR].q);
    r.b[LUMBAR].position.apply_quaternion(r.b[HIPS].q).y
        + r.b[TORSO].position.apply_quaternion(waist).y
        + V::new(0., r.b[ARM].position.y, 0.).apply_quaternion(chest).y
}
