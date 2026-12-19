// A room update advances two ticks, or ten while spectating a bot duel.
// Only movement persists beyond the first tick of an update.
use super::{state, step};

#[no_mangle]
pub extern "C" fn advance(flags: u8, one: u8, two: u8, three: u8, four: u8) -> i32 {
    unsafe { (*state()).bots = flags & 15 };
    step(one, two, three, four);
    let ticks = if flags & 128 == 0 { 2 } else { 10 };
    for _ in 1..ticks {
        step(one & 15, two & 15, three & 15, four & 15);
    }
    unsafe { (*state()).winner as i32 }
}

#[no_mangle]
pub extern "C" fn alive() -> u32 {
    let arena = unsafe { &*state() };
    let mut mask = 0;
    for (seat, player) in arena.players.iter().enumerate() {
        if player.alive != 0 {
            mask |= 1 << seat;
        }
    }
    mask
}

// The renderer supplies four acknowledged headings and one local input per
// predicted tick. The 260 ms horizon at 30 Hz requires at most eight ticks.
// This scratch space belongs to the prediction instance, outside its Arena.
static mut REPLAY: [u8; 12] = [0; 12];

#[no_mangle]
pub extern "C" fn replay_inputs() -> *mut [u8; 12] {
    &raw mut REPLAY
}

#[no_mangle]
pub extern "C" fn replay(seat: usize, steps: usize) {
    if seat >= 4 || steps > 8 {
        return;
    }
    let inputs = unsafe { *replay_inputs() };
    let mut keys = [inputs[0], inputs[1], inputs[2], inputs[3]];
    for &local in &inputs[4..4 + steps] {
        keys[seat] = local;
        step(keys[0], keys[1], keys[2], keys[3]);
    }
}

// The host supplies the previous totals on each call so restoring an Arena
// never depends on an earlier match. Layout: four wins, four KOs, seconds.
static mut SCORE: [u32; 9] = [0; 9];

#[no_mangle]
pub extern "C" fn score() -> *mut [u32; 9] {
    &raw mut SCORE
}

#[no_mangle]
pub extern "C" fn tally() -> i32 {
    let arena = unsafe { &*state() };
    if arena.winner == -2 {
        return 0;
    }
    let totals = unsafe { &mut *score() };
    for (seat, player) in arena.players.iter().enumerate() {
        if arena.winner == seat as i8 {
            totals[seat] += 1;
        }
        totals[seat + 4] += player.kills as u32;
    }
    totals[8] += (arena.tick as u32 + 15) / 30;
    1
}

#[no_mangle]
pub extern "C" fn champion(one: u32, two: u32, three: u32, four: u32) -> i32 {
    [one, two, three, four]
        .iter()
        .position(|&wins| wins == 2)
        .map_or(-1, |seat| seat as i32)
}
