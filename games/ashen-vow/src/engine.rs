// The children use Run directly so prompts and policies see precisely the
// frame exposed to sim.ts, without parsing a second copy of the C layout.
include!("../engine.rs");

#[path = "balance.rs"]
pub mod balance;
#[path = "decisions.rs"]
pub mod decisions;
#[path = "prompts.rs"]
pub mod prompts;
#[path = "trials.rs"]
pub mod trials;

use wasm_bindgen::prelude::*;
pub const GATE_DISTANCE: i32 = GATE;
pub(crate) const FALL_TICKS: i32 = FALL;

/// Core slot (0–3) that answers a move, or none for a ritual.
pub(crate) fn answer_slot(attack: i32, chain: i32) -> Option<usize> {
    let answer = if chain != 0 { chain } else { Foe::counter_to(attack) };
    (answer as usize).checked_sub(1)
}

impl Run {
    fn enemies(&self) -> impl Iterator<Item = &Foe> + Clone {
        self.foes.iter().filter(|f| f.hp > 0)
    }

    fn effects(&self) -> &[Spark] {
        &self.events[..self.count as usize]
    }

    fn can_cast(&self, skill: usize) -> bool {
        if self.hp <= 0 || self.doom > 0 {
            return false;
        }
        match skill {
            7 => self.fox_ticks > 0 && self.fox_slot >= 0,
            4..=6 => self.charge == 100 && self.fury == 0 && self.frost == 0 && self.storm == 0,
            0..=3 => {
                self.cooldown[skill] == 0
                    && self.rattled == 0
                    && (matches!(skill, 0 | 3)
                        || self.enemies().any(|f| Self::targetable(f, skill)))
            }
            _ => false,
        }
    }
}

/// Returns the byte offset of the sim.ts frame in the unified Wasm memory.
#[wasm_bindgen(js_name = resetBattle)]
pub fn reset_battle(seed: u32, talent_mask: i32) -> usize {
    reset(seed, talent_mask) as usize
}

#[wasm_bindgen(js_name = startTrial)]
pub fn start_trial(keeper: i32) -> Option<usize> {
    (0..9).contains(&keeper).then(|| trial(keeper) as usize)
}

#[wasm_bindgen]
pub fn advance(skill: i32) {
    GAME.with_borrow_mut(|g| {
        if g.hp > 0 || g.fallen < FALL {
            g.step(if g.trial && g.travel < GATE {
                usize::MAX
            } else {
                skill as usize
            });
        }
    })
}

#[wasm_bindgen]
pub fn choose(slot: usize) -> bool {
    GAME.with_borrow_mut(|g| {
        let before = g.bank;
        g.grant(slot);
        g.bank < before
    })
}

#[wasm_bindgen(js_name = canCast)]
pub fn can_cast(skill: usize) -> bool {
    GAME.with_borrow(|g| g.can_cast(skill))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frame_layout_and_legacy_inputs() {
        use std::mem::{offset_of, size_of};
        assert_eq!(offset_of!(Run, foes), 48 * 4);
        assert_eq!(size_of::<Foe>(), 19 * 4);
        assert_eq!(offset_of!(Run, outcomes), (48 + 20 * 19 + 1 + 128 * 5) * 4);
        assert_ne!(reset_battle(1, 0), 0);
        assert!(can_cast(0));
        advance(0);
        assert!(!can_cast(0));
        assert!(!choose(0));
        GAME.with_borrow(|g| assert_eq!((g.kills, g.cooldown[0], g.outcomes), (4, 24, DASH_RESET)));
    }

    #[test]
    fn trial_approach_ignores_inputs() {
        assert_eq!(start_trial(9), None);
        for id in 0..9 {
            assert!(start_trial(id).is_some());
            for _ in 0..30 {
                advance(0);
            }
            GAME.with_borrow(|g| assert_eq!((g.travel, g.boss_id, g.dash), (GATE, id, 0)));
        }
    }
}

/// The x and leap of an attacker after every tick of its real trajectory.
#[cfg(test)]
pub(crate) fn probe_trajectory(kind: i32, attack: i32, windup: i32, x: i32) -> Vec<[f64; 3]> {
    let mut f = Foe { kind, attack, windup, tell: windup, x, shot: -1, ..Foe::default() };
    let mut path = vec![[windup as f64, x as f64, 0.]];
    while f.tell > 0 {
        Run::trajectory(&mut f);
        f.tell -= 1;
        path.push([f.tell as f64, f.x as f64, f.leap as f64]);
    }
    path
}
