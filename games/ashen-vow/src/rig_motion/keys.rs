//! Authored full-body keys for the hero. Every channel is absolute in stage
//! axes (x forward, y up, z toward the camera) so a key reads as a drawing.
//! Lengths are hero heights, angles are radians.
use super::*;

macro_rules! key {
    ($($name:ident),+ $(,)?) => {
        #[derive(Clone, Copy, Debug, Default, PartialEq)]
        pub(crate) struct Key { $(pub(crate) $name: f64),+ }
        impl Key {
            pub(crate) const N: usize = [$(stringify!($name)),+].len();
            pub(crate) fn array(self) -> [f64; Self::N] { [$(self.$name),+] }
            pub(crate) fn from(a: [f64; Self::N]) -> Self {
                let mut i = 0;
                $(let $name = a[i]; i += 1;)+
                let _ = i;
                Self { $($name),+ }
            }
        }
    };
}

// Yaw below zero opens the body to the camera. Lean tips it forward and
// bank tips it toward the viewer. Hands are measured from the collar.
// Feet store the flat ankle, their height, and heel-up pitch about the ball
// (negative pitch lifts the toe about the heel).
key! {
    x, y, hip_yaw, hip_lean, hip_bank,
    chest_yaw, chest_lean, chest_bank,
    head_yaw, head_pitch,
    hand_x, hand_y, hand_z,
    pitch, sweep, roll,
    grip,
    off_x, off_y, off_z,
    right, right_y, right_pitch,
    left, left_y, left_pitch,
    lift, open,
}

// Channels 13 to 15 aim a free edge. Offsets take the short way round.
pub(crate) const EDGE: std::ops::Range<usize> = 13..16;

impl Key {
    pub(crate) fn mix(self, b: Self, f: f64) -> Self {
        let (a, b) = (self.array(), b.array());
        Self::from(std::array::from_fn(|i| mix(a[i], b[i], f)))
    }
}

// Monotone cubic through the drawings. Equal neighbours hold exactly, so a
// planted sole never drifts, and no channel overshoots a drawn extreme.
pub(crate) fn timeline(keys: &[(f64, Key)], t: f64) -> Key {
    let last = keys.len() - 1;
    if t <= keys[0].0 {
        return keys[0].1;
    }
    if t >= keys[last].0 {
        return keys[last].1;
    }
    let i = keys.iter().rposition(|k| k.0 <= t).unwrap_or(0);
    let rows = |j: usize| keys[j].1.array();
    let slope = |j: usize, c: usize| (rows(j + 1)[c] - rows(j)[c]) / (keys[j + 1].0 - keys[j].0);
    let tangent = |j: usize, c: usize| {
        if j == 0 || j == last {
            return 0.;
        }
        let (a, b) = (slope(j - 1, c), slope(j, c));
        if a * b <= 0. {
            0.
        } else {
            3. * a * b / (a + b + a.abs().max(b.abs()) * a.signum())
        }
    };
    let span = keys[i + 1].0 - keys[i].0;
    let u = (t - keys[i].0) / span;
    let (a, b) = (rows(i), rows(i + 1));
    Key::from(std::array::from_fn(|c| {
        let (m, n) = (tangent(i, c) * span, tangent(i + 1, c) * span);
        let v = 1. - u;
        a[c] * (1. + 2. * u) * v * v + m * u * v * v + b[c] * u * u * (3. - 2. * u) - n * u * u * v
    }))
}

// A change of tag marks a new action. The solver carries the difference
// between the two drawings and lets it decay over `blend` seconds.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Drawing {
    pub(crate) key: Key,
    pub(crate) tag: i32,
    pub(crate) clock: f64,
    pub(crate) blend: f64,
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn drawings_hold_and_never_overshoot() {
        let key = |x, y| Key { x, y, ..Default::default() };
        let keys = [(0., key(0., 1.)), (0.1, key(1., 1.)), (0.14, key(5., 1.)), (0.3, key(5., 0.))];
        let mut last = 0.;
        for i in 0..=300 {
            let k = timeline(&keys, i as f64 / 1000.);
            assert!(k.x >= last - 1e-9 && k.x <= 5. + 1e-9 && (-1e-9..=1. + 1e-9).contains(&k.y));
            assert!(i > 140 || (k.y - 1.).abs() < 1e-9);
            last = k.x;
        }
        for (t, k) in keys {
            assert_eq!(timeline(&keys, t), k);
        }
    }
}
