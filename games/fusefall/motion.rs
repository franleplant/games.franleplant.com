// Client-only pose solver. Each WebAssembly instance belongs to one spirit,
// so a ghost and a live racer can share a sculpt without sharing momentum.
use std::f64::consts::PI;

#[derive(Clone, Copy)]
struct Spring {
    offset: f64,
    speed: f64,
}

impl Spring {
    const REST: Self = Self {
        offset: 0.0,
        speed: 0.0,
    };

    fn track(&mut self, target: f64, stiffness: f64, damping: f64, dt: f64) -> f64 {
        self.speed += dt * (stiffness * (target - self.offset) - damping * self.speed);
        self.offset += self.speed * dt;
        self.offset
    }
}

struct Motion {
    stride: f64,
    run: f64,
    ears: Spring,
    silk: Spring,
    tail: Spring,
    pose: [f64; 30],
}

static mut MOTION: Motion = Motion {
    stride: 0.0,
    run: 0.0,
    ears: Spring::REST,
    silk: Spring::REST,
    tail: Spring::REST,
    pose: [0.0; 30],
};

#[no_mangle]
pub extern "C" fn pose() -> *mut [f64; 30] {
    unsafe { &raw mut MOTION.pose }
}

#[no_mangle]
pub extern "C" fn animate(
    id: usize,
    time: f64,
    dt: f64,
    moving: bool,
    action: u32,
    elapsed: f64,
    yaw: f64,
) {
    let m = unsafe { &mut *(&raw mut MOTION) };
    let id = id & 3;
    let t = time + id as f64 * 0.83;
    let dt = dt.clamp(0.0, 0.05);
    let elapsed = elapsed.max(0.0);
    let drop = if action == 1 {
        (PI * (elapsed / 0.28).min(1.0)).sin()
    } else {
        0.0
    };
    let dash = (action == 2) as u8 as f64;
    let out = if action == 3 {
        (elapsed / 0.65).min(1.0)
    } else {
        0.0
    };
    let win = (action == 4) as u8 as f64;

    let target = (moving && win == 0.0 && out == 0.0) as u8 as f64;
    m.run += (target - m.run) * (1.0 - (-17.0 * dt).exp());
    let run = m.run;
    m.stride += dt * run * (16.0 + dash * 9.0);
    let step = m.stride.sin() * run;
    let lift = step.abs();
    let cheer = win * (9.0 * elapsed).sin().max(0.0);
    let bounce = 4.0 * lift + cheer * 23.0 + (PI * out).sin() * 35.0;
    let breath = (t * 3.7).sin();
    let squash = 1.0 + 0.017 * breath - 0.15 * drop + 0.07 * cheer - 0.12 * dash;
    let fade = ((out - 0.32) / 0.68).clamp(0.0, 1.0);
    const SIZE: f64 = 0.0089;
    let scale = SIZE * (1.0 - fade * fade * (3.0 - 2.0 * fade));
    let pitch = 0.62 + 0.21 * yaw.cos();
    let blink = (t + 1.8) % 3.6;
    let open = if out > 0.1 {
        0.09
    } else {
        (1.0 - 0.94 * (1.0 - 13.0 * (blink - 0.09).abs()).max(0.0)) * (1.0 - 0.32 * dash)
    };
    // Small glances sit inside the stitched mask. Focus forward in motion.
    let glance = (t * [1.7, 1.3, 2.1, 1.5][id]).sin() * (1.0 - run) * (1.0 - out) * 0.85;
    let pose = &mut m.pose;
    pose[..12].copy_from_slice(&[
        scale / squash.sqrt(),
        scale * squash,
        SIZE * bounce,
        out * 10.0,
        -0.08 * step + win * 0.16 * (t * 8.0).sin() + out * 2.0,
        74.0 + breath * 0.7 - 0.9 * lift,
        -4.0 + run * 2.0 + dash * 4.0,
        -pitch + 0.13 * run + 0.23 * drop + 0.25 * dash - 0.18 * cheer,
        0.09 * step,
        0.045 * breath + 0.08 * step,
        open,
        glance,
    ]);

    // Longer ears flex further than the panda's short rounded ones.
    let tilt = m.ears.track(
        0.23 * run + 0.35 * dash - 0.26 * drop - 0.19 * lift,
        145.0,
        13.0,
        dt,
    );
    let angle = [0.58, 0.76, 0.31, 0.84][id];
    let flex = [1.0, 0.83, 1.09, 0.93][id];
    for (i, s) in [-1.0, 1.0].into_iter().enumerate() {
        let start = 12 + i * 6;
        pose[start..start + 6].copy_from_slice(&[
            -0.05 - tilt * flex + 0.09 * (t * 3.0 + i as f64).sin(),
            s * 0.22,
            -s * (angle + 0.07 * breath + 0.05 * step + out * 0.6),
            -s * step * 0.93 + s * 0.7 * cheer,
            s * step * 0.96 + dash * 0.9 - drop * 1.1,
            s * (0.54 + 0.11 * breath + 1.9 * win + 0.5 * out),
        ]);
    }

    // Let the loose cloth and train settle at different rates after a dash.
    let silk = m
        .silk
        .track(0.12 * dash - 0.06 * drop + 0.04 * step, 112.0, 11.0, dt);
    let sway = m
        .tail
        .track(0.08 * step - 0.07 * dash + 0.04 * cheer, 88.0, 10.0, dt);
    pose[24..].copy_from_slice(&[
        0.12 + 0.18 * breath + 0.3 * run,
        0.18 * (t * 4.0).cos() + step * 0.36,
        sway,
        -0.18 + 0.18 * breath + 0.18 * step + tilt,
        -0.22 + run * 0.62 + 0.1 * (t * 5.0).sin(),
        -0.25 + 0.17 * (t * 5.5).sin() + 0.32 * run + silk,
    ]);
}
