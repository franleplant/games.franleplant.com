//! Keeps boots on the road. A keeper that drifts during a warning, a stun
//! or a retreat takes steps, and no leg may push a sole through the stones.
use super::{contact::turn, rig::Rig, world};
use std::f64::consts::PI;

const SOLE: f64 = 0.055;
const STRIDE: f64 = 0.24;
const WIDE: f64 = 0.3;
const LEGS: [[&str; 3]; 2] = [
    ["thigh", "knee", "foot"],
    ["offThigh", "offKnee", "offFoot"],
];
fn smooth(v: f64) -> f64 {
    let v = v.clamp(0., 1.);
    v * v * (3. - 2. * v)
}

#[derive(Clone, Copy, Default)]
struct Foot {
    /// Planted road position and, during a step, where it started and when.
    at: f64,
    from: f64,
    start: Option<f64>,
    /// How far the solved boot is from the drawn one.
    off: f64,
    planted: bool,
}
#[derive(Clone, Copy, Default)]
pub(super) struct Feet {
    feet: [Foot; 2],
    time: f64,
}
impl Feet {
    /// `floor` is the road under the rig. `scroll` turns a stage position
    /// into a road position. Without `step` the drawing owns the feet.
    pub fn apply(&mut self, r: &mut Rig, floor: f64, scroll: f64, time: f64, step: bool) {
        let size = r.root.scale.y;
        let dt = (time - self.time).clamp(0., 0.1);
        self.time = time;
        let mut goal = LEGS.map(|l| r.point(l[2]));
        let sink = goal
            .iter()
            .map(|p| floor + SOLE * size - p.y)
            .fold(0., f64::max);
        let mut moved = sink > 0.004;
        // Heavy bodies stand on two feet, never on crossed ankles.
        let gap = goal[0].x - goal[1].x;
        if step && gap.abs() < WIDE * size {
            let push = 0.5 * (WIDE * size - gap.abs()) * if gap < 0. { -1. } else { 1. };
            goal[0].x += push;
            goal[1].x -= push;
            moved = true;
        }
        for i in 0..2 {
            let other = self.feet[1 - i].start.is_some();
            let p = goal[i];
            let f = &mut self.feet[i];
            let x = p.x + scroll;
            if step && p.y < floor + 0.17 * size {
                if !f.planted {
                    *f = Foot { at: x, planted: true, off: f.off, ..Foot::default() };
                }
                let error = x - f.at;
                // Walking waits for the other boot. A dash runs on.
                let reach = if other { 1.4 } else { 1. } * STRIDE * size;
                if f.start.is_none() && error.abs() > reach {
                    f.start = Some(time);
                    f.from = f.at;
                }
                let mut lift = 0.;
                if let Some(start) = f.start {
                    let u = (time - start) / 0.15;
                    // Land ahead of the drift, so the next step is later.
                    let lead = 0.5 * STRIDE * size * (x - f.from).signum();
                    f.at = f.from + (x + lead - f.from) * smooth(u);
                    lift = 0.12 * size * (PI * u.clamp(0., 1.)).sin();
                    if u >= 1. {
                        f.start = None;
                    }
                }
                f.at = x - (x - f.at).clamp(-0.4 * size, 0.4 * size);
                f.off = f.at - x;
                goal[i].y = goal[i].y.max(floor + SOLE * size) + lift;
            } else {
                f.planted = false;
                f.start = None;
                f.off *= (-dt * 18.).exp();
            }
            goal[i].x += f.off;
            goal[i].y = goal[i].y.max(floor + SOLE * size);
            moved |= f.off.abs() > 0.002;
        }
        if !moved {
            return;
        }
        // A knee that cannot fold further raises the hips a little.
        r.root.pos.y += 0.5 * sink;
        let inverse = r.root.local().inverse();
        for (leg, goal) in LEGS.iter().zip(goal) {
            let goal = inverse.transform_point3(goal);
            let end = r.index(leg[2]);
            let flat = world(&r.bones, end).to_scale_rotation_translation().1;
            for _ in 0..10 {
                turn(r, leg[1], end, goal, 0.7);
                turn(r, leg[0], end, goal, 1.);
            }
            // The boot keeps its angle to the road.
            let now = world(&r.bones, end).to_scale_rotation_translation().1;
            let b = r.edit(leg[2]);
            b.q = (b.q * now.inverse() * flat).normalize();
        }
    }
}
