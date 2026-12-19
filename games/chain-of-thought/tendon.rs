//! Evaluate all soft-tissue and costume correctives for a character in one pass.
//! The persistent spring values live with the actor. Three uploads the resulting
//! palette once per draw, independently of mesh density.
const STRIDE: usize = 18;
static mut POSE: [f64; STRIDE * 8] = [0.; STRIDE * 8];
#[no_mangle]
pub extern "C" fn palette() -> *mut f64 {
    (&raw mut POSE).cast()
}

// Rotation about a hinge keeps length, but the linear blend cuts the corner
// by cos(angle/2). Use a half-angle pivot with a bounded radial correction.
fn solve(a: &mut [f64], leg: bool, dt: f64, weight: f64, effort: f64, speed: f64, turn: f64) {
    let (x, y, z, w, angle) = (a[0], a[1], a[2], a[3], a[4]);
    let half = 0.5 * angle;
    let flex = half.sin().abs();
    // Forward kinematics. Rotate both segments into the hip or clavicle
    // frame. The projected reach sets the loaded leg and sleeve tension.
    let (l, r) = if leg { (0.585, 0.555) } else { (0.419, 0.391) };
    let dy = -l - r * angle.cos();
    let dz = -r * angle.sin();
    let height = (1. - 2. * (x * x + z * z)) * dy + 2. * (y * z - w * x) * dz;
    let reach = 2. * (y * z + w * x) * dy + (1. - 2. * (x * x + y * y)) * dz;
    let load = if leg {
        (-height / 1.14 * weight).clamp(0., 1.)
    } else {
        effort
    };
    let contraction = flex * (0.64 + 0.36 * load);
    let bulge = if leg {
        0.13 * contraction + 0.05 * load
    } else {
        0.24 * contraction + 0.05 * effort
    };
    a[5] = half;
    a[6] = 1. + 0.31 * flex * flex;
    a[7] = 1. + bulge;
    // Constant section-volume approximation. Ends have zero muscle weight.
    a[8] = 1. / (a[7] * a[7]);
    a[9] = 1. + 0.13 * flex + 0.08 * load;
    if leg {
        // Two-link inverse constraint on the trailing coat. Lift the hem
        // over the rear thigh, then ease back into gravity with critical damping.
        let back = (-reach).max(0.);
        let clearance = (back + 0.08 + 0.08 * speed).min(0.86);
        let bend = (clearance / 0.89).asin();
        let target = (bend + 0.51 * speed + 0.12 * turn * a[10]).clamp(0.04, 1.39);
        let rate = if target > a[11] { 32. } else { 13. };
        let (v, d) = (a[12], a[11] - target);
        let j = v + rate * d;
        let decay = (-rate * dt).exp();
        a[11] = if dt <= 0. {
            target
        } else {
            target + (d + j * dt) * decay
        };
        a[12] = if dt <= 0. {
            0.
        } else {
            (v - rate * j * dt) * decay
        };
        a[13] = (a[11] + 0.19 * a[12].clamp(-2.1, 2.1)).clamp(-0.12, 1.4);
        a[14] = 0.12 * turn + 0.18 * a[10] * (speed + 0.7 * flex);
    }
    a[15] = 0.09 * flex + 0.19 * effort;
    a[16] = reach;
    a[17] = height;
}

#[no_mangle]
pub extern "C" fn deform(count: usize, dt: f64, weight: f64, effort: f64, speed: f64, turn: f64) {
    let rows = unsafe { &mut *(&raw mut POSE) };
    for (i, a) in rows[..count * STRIDE].chunks_exact_mut(STRIDE).enumerate() {
        solve(a, i < 2, dt, weight, effort, speed, turn)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn contracted_volume() {
        let mut a = [0.; STRIDE];
        a[3] = 1.;
        a[4] = 2.;
        solve(&mut a, false, 0.01, 1., 1., 0., 0.);
        assert!(a[7] > 1.2 && (a[7] * a[7] * a[8] - 1.).abs() < 1e-10);
    }
    #[test]
    fn planted_leg() {
        let mut a = [0.; STRIDE];
        a[3] = 1.;
        solve(&mut a, true, 0., 1., 0., 0., 0.);
        assert!(a[16].abs() < 1e-10 && (a[17] + 1.14).abs() < 1e-10);
        assert!(a[11].is_finite());
    }
}

// One transaction per rig, irrespective of the number of sword arms. The
// target, rest lengths and pole are in actor space. Columns of the resulting
// orthonormal basis become a local quaternion in Three.
#[derive(Clone, Copy)]
struct V(f64, f64, f64);
impl V {
    fn read(r: &[f64]) -> Self {
        Self(r[0], r[1], r[2])
    }
    fn write(self, r: &mut [f64]) {
        r[..3].copy_from_slice(&[self.0, self.1, self.2])
    }
    fn dot(self, b: Self) -> f64 {
        self.0 * b.0 + self.1 * b.1 + self.2 * b.2
    }
    fn cross(self, b: Self) -> Self {
        Self(
            self.1 * b.2 - self.2 * b.1,
            self.2 * b.0 - self.0 * b.2,
            self.0 * b.1 - self.1 * b.0,
        )
    }
    fn scale(self, k: f64) -> Self {
        Self(self.0 * k, self.1 * k, self.2 * k)
    }
    fn add(self, b: Self) -> Self {
        Self(self.0 + b.0, self.1 + b.1, self.2 + b.2)
    }
    fn norm(self) -> Self {
        self.scale(1. / self.dot(self).sqrt().max(1e-12))
    }
}

fn limb(r: &mut [f64]) {
    let d = V::read(r);
    let pole = V::read(&r[3..]);
    let old = V::read(&r[6..]);
    let (a, b, sign, dt) = (r[9], r[10], r[11], r[12]);
    let len = d.dot(d).sqrt();
    let reach = len.clamp((a - b).abs() + 0.0001, a + b - 0.0001);
    let aim = if len < 1e-9 {
        V(0., -1., 0.)
    } else {
        d.scale(1. / len)
    };
    let mut side = pole.cross(aim);
    // Handle collinear targets without collapsing the bend plane.
    if side.dot(side) < 1e-10 {
        side = if aim.0.abs() < 0.8 {
            V(1., 0., 0.)
        } else {
            V(0., 1., 0.)
        }
        .cross(aim);
    }
    side = side.norm().scale(sign);
    // Transport the previous elbow pole around the wrist vector and
    // blend along its shortest arc. Feet take the authored knee pole.
    let prev = old.add(aim.scale(-old.dot(aim)));
    if dt > 0. && prev.dot(prev) > 0.001 {
        let p = prev.norm();
        let angle = p.cross(side).dot(aim).atan2(p.dot(side));
        let limit = dt * 12.;
        if angle.abs() > limit {
            let (s, c) = (angle.signum() * limit).sin_cos();
            side = p.scale(c).add(aim.cross(p).scale(s))
        }
    }
    let lift = aim.cross(side).scale(sign);
    let c = ((a * a + reach * reach - b * b) / (2. * a * reach)).clamp(-1., 1.);
    let up = aim.scale(-c).add(lift.scale(-(1. - c * c).sqrt()));
    side.write(r);
    up.write(&mut r[3..]);
    side.cross(up).write(&mut r[6..]);
    r[9] = sign
        * ((reach * reach - a * a - b * b) / (2. * a * b))
            .clamp(-1., 1.)
            .acos();
}
#[no_mangle]
pub extern "C" fn limbs(n: usize) {
    let rows = unsafe { &mut *(&raw mut POSE) };
    for r in rows[..n * STRIDE].chunks_exact_mut(STRIDE) {
        limb(r);
    }
}

#[cfg(test)]
mod ik_tests {
    use super::*;
    #[test]
    fn ik_round_trip() {
        for d in [V(0.3, -0.28, 0.4), V(0., 0., 0.78), V(0., -0.2, 0.)] {
            let mut r = [0.; 18];
            d.write(&mut r);
            V(0., 0., 1.).write(&mut r[3..]);
            r[9] = 0.419;
            r[10] = 0.391;
            r[11] = -1.;
            limb(&mut r);
            let tip = V::read(&r[3..])
                .scale(-0.419 - 0.391 * r[9].cos())
                .add(V::read(&r[6..]).scale(-0.391 * r[9].sin()));
            let error = tip.add(d.scale(-1.));
            assert!(error.dot(error) < 1e-12);
        }
    }
}
