use super::*;

// One byte per input tick. Rebuild the trail in a separate simulation so
// the ghost can never collide, plant bombs or collect stars in the live run.
const MAX: usize = 40 * 30;
struct Trail {
    inputs: [u8; MAX],
    poses: [Player; MAX + 1],
    splits: [u16; 5],
    duration: usize,
}

static mut TRAIL: Trail = unsafe { core::mem::zeroed() };

pub(super) fn clear() {
    unsafe { TRAIL.duration = 0 };
}

pub(super) fn record(tick: u16, input: u8) {
    unsafe { TRAIL.inputs[tick as usize] = input };
}

#[no_mangle]
pub extern "C" fn run_inputs() -> *mut [u8; MAX] {
    unsafe { &raw mut TRAIL.inputs }
}

#[no_mangle]
pub extern "C" fn load_run(ticks: usize) -> u32 {
    let mut copy = unsafe { *state() };
    let trail = unsafe { &mut *(&raw mut TRAIL) };
    if copy.reserved[0] == 0 || copy.tick != 0 || ticks == 0 || ticks > MAX {
        return 0;
    }
    trail.duration = 0;
    trail.poses[0] = copy.players[0];
    for tick in 1..=ticks {
        let input = trail.inputs[tick - 1];
        if input > 63 || (input & 15).count_ones() > 1 || copy.winner != -2 {
            return 0;
        }
        let stars = copy.reserved[1];
        simulate(&mut copy, [input, 0, 0, 0]);
        trail.poses[tick] = copy.players[0];
        if copy.reserved[1] != stars {
            trail.splits[stars as usize] = copy.tick;
        }
    }
    if copy.winner != 0 {
        return 0;
    }
    trail.duration = ticks;
    ticks as u32
}

#[no_mangle]
pub extern "C" fn ghost_pose() -> *const Player {
    let a = unsafe { &*state() };
    let trail = unsafe { &*(&raw const TRAIL) };
    if a.reserved[0] == 0 || a.tick as usize >= trail.duration {
        return core::ptr::null();
    }
    &trail.poses[a.tick as usize]
}

#[no_mangle]
pub extern "C" fn ghost_split(stars: usize) -> u16 {
    let trail = unsafe { &*(&raw const TRAIL) };
    if trail.duration > 0 && (1..=5).contains(&stars) {
        trail.splits[stars - 1]
    } else {
        0
    }
}

// Only the clock on the winning tick can earn a medal.
#[no_mangle]
pub extern "C" fn rush_medal() -> u8 {
    let a = unsafe { &*state() };
    if a.reserved[0] == 0 || a.winner != 0 {
        return 0;
    }
    let gold = rush::rush_gold(a.reserved[0] - 1);
    if a.tick <= gold {
        3
    } else if a.tick <= gold * 3 / 2 {
        2
    } else {
        1
    }
}
