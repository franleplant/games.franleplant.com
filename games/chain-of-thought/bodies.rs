use super::{timer, Point};

// 22 contiguous doubles per opponent, also used for stationary obstacles.
// Event bits are consumed in unit order after the batch, before projectiles.
#[repr(C)]
#[derive(Clone, Copy, Default)]
struct Body {
    p: Point,
    kind: f64,
    face: f64,
    age: f64,
    hit: f64,
    swing: f64,
    wind: f64,
    delay: f64,
    step: f64,
    launch: Point,
    plant: Point,
    aim: Point,
    landed: f64,
    marked: f64,
    flank: f64,
    skip: f64,
    events: f64,
    pad: f64,
}
const CAP: usize = 64;
static mut ROWS: [f64; CAP * 22] = [0.; CAP * 22];
const _: () = assert!(size_of::<Body>() == 22 * 8);
#[no_mangle]
pub extern "C" fn rows() -> *mut f64 {
    (&raw mut ROWS).cast()
}

const CHALLENGE: i32 = 1;
const ATTACK: i32 = 2;
const CONTACT: i32 = 4;
const FOLLOW: i32 = 8;
const CHARGE: i32 = 16;

fn advance(b: &mut Body, index: usize, all: &[Body], h: Point, bounds: Point, dt: f64) -> i32 {
    let kind = b.kind as i32;
    let (guard, eye, boss, rival) = (kind == 1, kind == 2, kind == 4, kind == 5);
    let held = b.hit > 0. || b.marked > 0.;
    let before = b.swing;
    b.swing = timer(before, dt);
    if before > 0.147 && !boss && !eye {
        if !rival && held {
            b.swing = 0.;
            return 0;
        }
        let t = ((b.swing - 0.147) / 0.163).clamp(0., 1.);
        b.p = b.plant.lerp(b.launch, t * t);
        let mut events = 0;
        if b.landed == 0.
            && t < (if rival { 0.59 } else { 0.32 })
            && h.segment(b.launch, b.aim) < blade_radius(kind)
        {
            b.landed = 1.;
            events |= CONTACT
        }
        if rival && b.swing <= 0.147 {
            events |= FOLLOW
        }
        return events;
    }
    if b.age < (if rival { 0.08 } else { 0.23 }) || (!rival && !boss && held) {
        return 0;
    }
    if b.wind > 0. {
        b.wind = timer(b.wind, dt);
        return if b.wind == 0. { ATTACK } else { 0 };
    }
    b.delay -= dt;
    b.face = b.p.bearing(h);
    let distance = b.p.d(h);
    if b.delay <= 0. {
        if rival && distance < 5.1 {
            return CHALLENGE;
        }
        if !rival && (distance < (if guard { 4.8 } else { 2.8 }) || eye || boss) {
            b.aim = h;
            b.wind = if boss {
                0.83
            } else if guard {
                0.9
            } else {
                0.68
            };
            return CHARGE;
        }
    }
    let speed = match kind {
        5 => 6.4,
        4 => 1.3,
        2 => 1.4,
        1 => 2.1,
        _ => 3.25,
    };
    let mut v = Point::default();
    if rival && b.flank > 0. && b.delay > 0. && dt > 0. {
        // First Breath. Make room for a sword between the two fighters
        // before planting the feet. A close dodge can force a backstep.
        let pace = ((distance - 1.68) / dt).clamp(-speed, speed);
        v = v.offset(b.face, pace);
    } else if eye
        || distance
            > (if b.flank > 0. && b.delay > 0. {
                3.65
            } else {
                1.32
            })
    {
        let orbit = if !eye {
            0.
        } else if distance < 5. {
            2.25
        } else {
            1.07
        };
        v = v.offset(b.face + orbit, speed);
    }
    for (j, o) in all.iter().enumerate() {
        if index == j {
            continue;
        }
        let radius = if boss || o.kind == 4. { 3. } else { 2.05 };
        let d = b.p.d(o.p);
        if d > 0.001 && d < radius {
            v.x += (b.p.x - o.p.x) * (radius - d) * 3. / d;
            v.z += (b.p.z - o.p.z) * (radius - d) * 3. / d;
        }
    }
    b.p.x += v.x * dt;
    b.p.z += v.z * dt;
    b.p = b.p.limit(bounds);
    b.step += v.d(Point::default()) * dt * 3.4;
    0
}
#[no_mangle]
pub extern "C" fn enemies(n: usize, x: f64, z: f64, bx: f64, bz: f64, dt: f64) {
    assert!(n <= CAP);
    let all = unsafe { std::slice::from_raw_parts_mut(rows().cast::<Body>(), n) };
    for i in 0..n {
        let mut b = all[i];
        if b.skip == 0. {
            b.events = advance(&mut b, i, all, Point { x, z }, Point { x: bx, z: bz }, dt) as f64;
            all[i] = b;
        }
    }
}
fn blade_radius(kind: i32) -> f64 {
    match kind {
        5 => 1.12,
        1 => 1.35,
        _ => 0.9,
    }
}
#[no_mangle]
pub extern "C" fn parry(
    kind: i32,
    wind: f64,
    swing: f64,
    window: f64,
    landed: bool,
    face: f64,
) -> bool {
    let a = unsafe { &*(&raw const super::PACKET) };
    let p = Point { x: a[0], z: a[1] };
    let h = Point { x: a[2], z: a[3] };
    if kind == 4 {
        return wind > 0. && wind <= window && p.d(h) < 3.6;
    }
    if kind == 2 || kind > 5 {
        return false;
    }
    let end = if wind > 0. {
        if wind > window {
            return false;
        }
        p.offset(
            face,
            match kind {
                5 => 5.8,
                1 => 5.5,
                _ => 3.4,
            },
        )
        .limit(Point { x: a[6], z: a[7] })
    } else {
        if landed || swing <= 0.147 {
            return false;
        }
        Point { x: a[4], z: a[5] }
    };
    h.segment(p, end) < blade_radius(kind)
}
#[no_mangle]
pub extern "C" fn bolts(n: usize, x: f64, z: f64, dt: f64) {
    assert!(n <= CAP * 22 / 6);
    let h = Point { x, z };
    let a = unsafe { &mut *(&raw mut ROWS) };
    for b in a[..n * 6].chunks_exact_mut(6) {
        let start = Point { x: b[0], z: b[1] };
        b[0] += b[2] * dt;
        b[1] += b[3] * dt;
        b[4] -= dt;
        b[5] = (h.segment(start, Point { x: b[0], z: b[1] }) < 0.58) as u8 as f64;
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cut_connects_only_once() {
        let mut b = Body {
            kind: 5.,
            swing: 0.27,
            aim: Point { x: 3., z: 0. },
            ..Default::default()
        };
        let mut step = || {
            advance(
                &mut b,
                0,
                &[],
                Point { x: 1., z: 0. },
                Point { x: 8., z: 6. },
                0.05,
            )
        };
        assert_eq!(step(), CONTACT);
        assert_eq!(step(), 0);
        assert_eq!(step(), FOLLOW);
    }
}
