// One fixed tick per call. Units are centimetres, positive Z points downrange.
// All fields are i32 so JS can render and checkpoint linear memory directly.
#![no_std]

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

const CAPACITY: usize = 1048576;
const GROUPS: usize = 4;

#[repr(C)]
#[derive(Clone, Copy)]
struct Body {
    x: i32,
    y: i32,
    z: i32,
    vx: i32,
    vy: i32,
    vz: i32,
}

#[repr(C)]
pub struct Flight {
    tick: i32,
    x: i32,
    y: i32,
    vx: i32,
    vy: i32,
    hull: i32,
    cooldown: i32,
    shield: i32,
    score: i32,
    core_x: i32,
    core_y: i32,
    hp: i32,
    stage: i32,
    locked: i32,
    pulse: i32,
    age: i32,
    transition: i32,
    won: i32,
    shots: [Body; 32],
    leaders: [Body; GROUPS],
    swarm: [Body; CAPACITY],
}

// Each module instance owns its flight. No allocation or host callbacks during a tick.
static mut FLIGHT: Flight = unsafe { core::mem::zeroed() };

#[no_mangle]
pub extern "C" fn state() -> *mut Flight {
    &raw mut FLIGHT
}

fn wave(time: i32) -> i32 {
    let t = time % 256 - 128;
    t * (128 - t.abs()) >> 2
}

fn hit(x: i32, y: i32, z: i32, radius: i32, hull: &mut i32, shield: &mut i32) {
    if *shield == 0 && z.abs() < 90 && x * x + y * y < radius * radius {
        *hull -= 1;
        *shield = 90;
    }
}

#[no_mangle]
pub extern "C" fn step(count: usize, dx: i32, dy: i32, pulse: i32, radius: i32) {
    let f = unsafe { &mut *state() };
    if f.hull <= 0 || f.won != 0 {
        return;
    }
    f.tick += 1;
    f.age += 1;
    f.vx = (dx * 38 / 100 + f.vx * 3) / 4;
    f.vy = (dy * 28 / 100 + f.vy * 3) / 4;
    f.x = (f.x + f.vx).clamp(-1160, 1160);
    f.y = (f.y + f.vy).clamp(-600, 600);
    f.shield = (f.shield - 1).max(0);
    f.cooldown = (f.cooldown - 1).max(0);
    f.pulse = (f.pulse - 1).max(0);
    if pulse != 0 && f.cooldown == 0 && f.transition == 0 {
        f.pulse = 72;
        f.shield = 72;
        f.cooldown = 360;
    }

    if f.transition > 0 {
        f.transition -= 1;
        if f.transition == 0 {
            if f.stage == 3 {
                f.won = 1;
                f.score += f.hull * 500;
                return;
            }
            f.stage += 1;
            f.age = 0;
            f.hp = 420 + 160 * f.stage;
            f.hull = (f.hull + 2).min(6);
            f.cooldown = 0;
        }
    }

    let t = f.age;
    let level = f.stage;
    // The benchmark flies the original reference route. In the campaign the
    // director supplies the current target and a negative radius means armoured.
    let reference = radius == 0;
    if reference {
        let phase = t * (level + 2) / 6;
        f.core_x = wave(phase + 128);
        f.core_y = wave((t * level / 3) + 90) * 7 / 16;
    }
    let reach = if reference {
        if t >= 60 {
            395
        } else {
            -1
        }
    } else {
        radius
    };
    let x = f.x - f.core_x;
    let y = f.y - f.core_y;
    f.locked = (reach > 0 && f.hp > 0 && x * x + y * y < reach * reach) as i32;
    if f.locked != 0 {
        let damage = f.hp.min(if f.pulse == 72 { 75 } else { 1 });
        f.hp -= damage;
        f.score += damage * 10;
        if reference && f.hp == 0 {
            f.transition = 112;
            f.score += 2000;
            for s in &mut f.shots {
                s.z = 0;
            }
        }
    }

    // Aimed flak. The middle round travels from the core to the pilot in 60 ticks.
    let period = 104 - level * 16;
    if reference && t >= 100 && t % period == 0 && f.hp > 0 {
        for i in -level..=level {
            let s = &mut f.shots[((t / period * 7 + i) & 31) as usize];
            s.x = f.core_x;
            s.y = f.core_y;
            s.z = 3600;
            s.vx = x / 60 + i * 5;
            s.vy = y / 60 + i * ((t / period) % 3 - 1) * 3;
        }
    }
    for s in &mut f.shots {
        if s.z > 0 {
            s.x += s.vx;
            s.y += s.vy;
            s.z -= 60;
            if f.pulse > 0 {
                s.z = 0;
            } else {
                hit(s.x - f.x, s.y - f.y, s.z, 155, &mut f.hull, &mut f.shield);
            }
        }
    }

    let cycle = 580 - level * 60;
    for (group, lead) in f.leaders.iter_mut().enumerate() {
        let g = group as i32;
        let a = (t + g * cycle / 4) % cycle;
        let sign = if g & 1 == 0 { 1 } else { -1 };
        if a < cycle - 110 || t < 140 || f.transition > 0 {
            lead.x = sign * (1400 + wave(t / 2 + g * 73) * 3 / 4);
            lead.y = wave(t / 2 + g * 91) * 3 / 4;
            lead.z = 3200 + wave(t / 3 + g * 57);
            lead.vx = f.x;
            lead.vy = f.y;
        } else {
            // Commit to a dive. The stored aim stays fixed so the pilot can dodge.
            lead.x += (lead.vx - lead.x) / 9;
            lead.y += (lead.vy - lead.y) / 9;
            lead.z = (cycle - a) * 45 - 1350;
        }
        // Resolve one attack per diving formation. The same footprint is drawn
        // on the flight plane, independent of the graphics load setting.
        if !reference && lead.z == 0 {
            hit(
                lead.vx - f.x,
                lead.vy - f.y,
                0,
                335,
                &mut f.hull,
                &mut f.shield,
            );
        }
        let dive = reference && lead.z < 1500;
        let range = group * count / GROUPS..(group + 1) * count / GROUPS;
        for (i, b) in f.swarm[range].iter_mut().enumerate() {
            let seed = (i as i32).wrapping_mul(0x5f356495);
            let rx = (seed & 1023) - 512;
            let ry = ((seed >> 10) & 1023) - 512;
            let rz = ((seed >> 20) & 1023) - 512;
            let u = b.x - lead.x;
            let v = b.y - lead.y;
            // A damped vortex with an individual rest position and tangential force.
            b.vx = (b.vx * 28 + rx - u - (v >> 2)) >> 5;
            b.vy = (b.vy * 28 + ry - v + (u >> 2)) >> 5;
            b.vz = (b.vz * 26 + rz - (b.z - lead.z)) >> 5;
            if f.pulse == 72 || f.transition == 112 {
                b.vx += rx >> 1;
                b.vy += ry >> 1;
                b.vz += rz >> 1;
            }
            b.x += b.vx;
            b.y += b.vy;
            b.z += b.vz;
            if dive && f.transition == 0 {
                hit(b.x - f.x, b.y - f.y, b.z, 84, &mut f.hull, &mut f.shield);
            }
        }
    }
}
