//! CoT simulation kernels. Each synchronous transaction borrows fixed-size
//! linear memory. No heap, pointers to JS objects or callbacks during a step.
mod bodies;
mod tendon;

#[no_mangle]
pub extern "C" fn version() -> i32 {
    1
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
pub struct Point {
    x: f64,
    z: f64,
}
impl Point {
    fn d(self, b: Self) -> f64 {
        ((b.x - self.x).powi(2) + (b.z - self.z).powi(2)).sqrt()
    }
    fn bearing(self, b: Self) -> f64 {
        (b.x - self.x).atan2(b.z - self.z)
    }
    fn offset(self, a: f64, r: f64) -> Self {
        Self {
            x: self.x + a.sin() * r,
            z: self.z + a.cos() * r,
        }
    }
    fn lerp(self, b: Self, t: f64) -> Self {
        Self {
            x: self.x + (b.x - self.x) * t,
            z: self.z + (b.z - self.z) * t,
        }
    }
    fn limit(self, b: Self) -> Self {
        Self {
            x: self.x.clamp(-b.x, b.x),
            z: self.z.clamp(-b.z, b.z),
        }
    }
    fn segment(self, a: Self, b: Self) -> f64 {
        let (x, z) = (b.x - a.x, b.z - a.z);
        let l = x * x + z * z;
        let t = if l == 0.0 {
            0.0
        } else {
            ((self.x - a.x) * x + (self.z - a.z) * z) / l
        };
        self.d(a.lerp(b, t.clamp(0.0, 1.0)))
    }
}
fn smooth(t: f64) -> f64 {
    let t = t.clamp(0., 1.);
    t * t * (3. - 2. * t)
}
fn timer(n: f64, dt: f64) -> f64 {
    (n - dt).max(0.)
}

#[no_mangle]
pub extern "C" fn line(x: f64, z: f64, ax: f64, az: f64, bx: f64, bz: f64) -> f64 {
    Point { x, z }.segment(Point { x: ax, z: az }, Point { x: bx, z: bz })
}

// One packet for a clock, strike or path transaction. The caller consumes
// results before dispatching any events which could start a new transaction.
static mut PACKET: [f64; 32] = [0.; 32];
#[no_mangle]
pub extern "C" fn packet() -> *mut f64 {
    (&raw mut PACKET).cast()
}
#[no_mangle]
pub extern "C" fn timers(real: f64, dt: f64) {
    let a = unsafe { &mut *(&raw mut PACKET) };
    for t in &mut a[0..6] {
        *t = timer(*t, real)
    }
    for t in &mut a[6..10] {
        *t = timer(*t, dt)
    }
}

// Paths are sampled by simulation time. The same output drives warning
// expiry, blade contact and the rendered root, including skipped frames.
#[no_mangle]
pub extern "C" fn travel(kind: i32, dt: f64) -> i32 {
    let a = unsafe { &mut *(&raw mut PACKET) };
    let start = Point { x: a[0], z: a[1] };
    let end = Point { x: a[2], z: a[3] };
    let hero = Point { x: a[4], z: a[5] };
    let (prev, mut yaw) = (a[6], a[7]);
    let heading = start.bearing(end);
    let mut flags = 0;
    let (t, point) = match kind {
        0 => {
            // Ground dash or vault, seconds
            let t = prev + dt;
            // Use the same rounded value for contact as position. A 75 ms
            // cut can finish one ulp short of the nominal duration.
            let weight = smooth(t / a[8]);
            if weight >= 1. {
                flags |= 1;
            }
            (t, start.lerp(end, weight))
        }
        1 | 2 => {
            // Fox leap or retreat
            let leap = kind == 1;
            let t = (prev + dt / if leap { 0.53 } else { 0.365 }).min(1.);
            let w = if leap { smooth(t / 0.89) } else { t * (2. - t) };
            let p = start.lerp(end, w);
            if leap && prev < 0.89 && t >= 0.89 {
                flags |= 2;
            }
            if !leap || t >= 1. {
                yaw = p.bearing(hero)
            }
            (t, p)
        }
        3 | 4 => {
            // Architect sweep / thrust
            let t = (prev + dt / 0.96).min(1.);
            if prev < 0.8 {
                let mut reach = start.d(end);
                if kind == 4 && hero.segment(start, end) < 1.32 {
                    let intercepted =
                        (hero.x - start.x) * heading.sin() + (hero.z - start.z) * heading.cos();
                    reach = reach.min(intercepted.max(0.));
                }
                a[8] = (reach - a[9]) * smooth((t - 0.65) / 0.15);
                if t >= 0.8 {
                    flags |= 2
                }
            }
            yaw = heading;
            (t, start.offset(heading, a[8]))
        }
        5 => {
            // Stormcoil closes its jaws ahead of the skull
            let t = (prev + dt / 1.07).min(1.);
            let turn = heading - yaw;
            yaw += turn.sin().atan2(turn.cos()) * (dt * 12.).clamp(0., 1.);
            let w = smooth((t - 0.55) / 0.21) - smooth((t - 0.79) / 0.21);
            if prev < 0.76 && t >= 0.76 {
                flags |= 2
            }
            (t, start.lerp(end.offset(heading, -1.8), w))
        }
        7 => {
            // Sweep around a broken guard, retaining sword clearance throughout
            // the turn. The hero slot carries the opponent's planted position.
            let t = prev + dt;
            let w = smooth(t / a[8]);
            let p = if w >= 1. {
                flags |= 1;
                end
            } else {
                let radius = hero.d(start) * (1. - w) + hero.d(end) * w;
                hero.offset(hero.bearing(start) + a[9] * w, radius)
            };
            yaw = p.bearing(hero);
            (t, p)
        }
        _ => {
            // The stick carries speed as well as bearing. Cap diagonals
            // from the keyboard and scale footfalls with distance travelled.
            let d = end.d(Point::default());
            let limit = d.max(1.);
            let p = if d > 0.0 {
                yaw = end.x.atan2(end.z);
                Point {
                    x: start.x + end.x * dt * 7. / limit,
                    z: start.z + end.z * dt * 7. / limit,
                }
            } else {
                start
            };
            (prev + dt * 18. * d.min(1.), p)
        }
    };
    a[0] = point.x;
    a[1] = point.z;
    a[6] = t;
    a[7] = yaw;
    a[10] = heading;
    if kind != 0 && t >= 1. {
        flags |= 1;
    }
    flags
}

// Kind: blade, guard, eye, mirror, god, duelist. The host emits effects
// after these rules commit health, combo, charge and score atomically.
#[no_mangle]
pub extern "C" fn strike(
    kind: i32,
    burst: bool,
    single: bool,
    assist: bool,
    phase: bool,
    refund: bool,
    crosscut: bool,
    predicted: bool,
) -> i32 {
    let a = unsafe { &mut *(&raw mut PACKET) };
    let mut dmg = a[2];
    let mut events = 0;
    if single {
        let set_up = if a[3] == 3. { 0. } else { a[3] };
        a[3] = if crosscut { 3. } else { set_up + 1. };
        a[4] = if assist { 0.95 } else { 0.72 };
        if a[3] == 3. {
            // One opening can fund a quick cash-out or two committed
            // prep cuts. An instant crosscut hits as hard as three taps.
            dmg = if crosscut {
                dmg + 3. + set_up
            } else {
                dmg * 2.
            };
            // A crossed guard absorbs two points of the repeated finisher.
            // Apply it before the phase and kill tests, never after a death.
            if predicted {
                dmg = (dmg - 2.).max(1.);
            }
            a[5] = (a[5] + 1.).min(8.);
            a[6] += 250.;
            events |= 1;
        }
    } else if !burst {
        a[3] = 0.;
        a[4] = 0.;
    }
    if burst {
        if kind == 3 {
            dmg = 1.
        } else if kind == 4 {
            dmg = dmg.min(2.)
        }
    }
    a[0] -= dmg;
    if !phase {
        if kind == 4 && a[0] <= (a[1] / 2.).ceil() {
            a[0] = (a[1] / 2.).ceil();
            events |= 2
        }
        if kind == 5 && a[0] <= a[1] / 2. {
            events |= 2
        }
    }
    let dead = a[0] <= 0.;
    if !burst {
        a[7] += 1.;
        a[8] += 1.;
        a[9] = a[9].max(a[8]);
        a[10] = 2.5;
        a[5] = (a[5] + (a[7] > 1.) as u8 as f64 + (dead && refund) as u8 as f64).min(8.);
    }
    let base = if !dead {
        55.
    } else {
        match kind {
            4 => 3000.,
            1 => 240.,
            _ => 130.,
        }
    };
    a[6] += (base * (1. + a[8].min(25.) * 0.15)).round();
    events
}
#[no_mangle]
pub extern "C" fn hurt(piercing: bool, dash: i32, vault: bool, soft: bool) -> bool {
    let a = unsafe { &mut *(&raw mut PACKET) };
    if a[0] > 0. || (dash >= 0 && (!piercing || (dash == 0 && !vault))) || a[1] <= 0. {
        return false;
    }
    a[0] = if soft { 1.25 } else { 0.8 };
    a[1] -= 1.;
    a[2] = 0.36;
    true
}

#[no_mangle]
pub extern "C" fn fox_pattern(round: i32, blocked: i32, phase: bool, assist: bool) -> i32 {
    // Two-bit queue, low beat first. 1 = draw cut, 2 = leap.
    let p = if round > 1 && blocked >= 2 {
        if phase {
            22
        } else {
            6
        }
    } else {
        match round {
            1 => 1,
            2 => 5,
            3 => 2,
            n if n % 2 == 0 => 37,
            _ => 25,
        }
    };
    if assist && p >= 16 {
        p >> 2
    } else {
        p
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn collapsed_segment() {
        assert_eq!(line(3., 4., 0., 0., 0., 0.), 5.);
    }
    #[test]
    fn crossing_fires_once() {
        // All tests that transact on the global packet run in this one case.
        unsafe {
            *packet().add(6) = 8. / 120.;
            *packet().add(8) = 0.07500000000000001;
        }
        assert_eq!(travel(0, 1. / 120.), 1);
        unsafe {
            *packet().add(6) = 0.75;
        }
        assert_eq!(travel(5, 0.04), 2);
        assert_eq!(travel(5, 0.04), 0);
    }
    #[test]
    fn assisted_fox_drops_first_beat() {
        assert_eq!(fox_pattern(4, 0, false, true), 9);
        assert_eq!(fox_pattern(5, 3, true, false), 22);
    }
}
