use crate::engine::GATE_DISTANCE;
use wasm_bindgen::prelude::*;

/// The body burns until about 2.2 s after the blow. Nothing covers it.
const VICTORY: i32 = 72;

#[wasm_bindgen]
pub fn portrait(id: u32) -> String {
    format!("{}% {}%", id % 3 * 50, id / 3 * 50)
}

#[wasm_bindgen]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Entrance {
    pub stage: i32,
    pub keeper: i32,
    pub victory: bool,
    pub end: i32,
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Herald {
    previous: Option<Entrance>,
}

#[wasm_bindgen]
impl Herald {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn update(
        &mut self,
        stage: i32,
        tick: i32,
        travel: i32,
        keeper: i32,
        at_rest: bool,
        defeated: bool,
    ) -> Option<Entrance> {
        self.previous = if !at_rest {
            None
        } else if self
            .previous
            .is_some_and(|e| e.end > tick && (e.victory || !defeated))
        {
            self.previous
        } else if defeated || (GATE_DISTANCE - 230..GATE_DISTANCE).contains(&travel) {
            Some(Entrance {
                stage,
                keeper,
                victory: defeated,
                end: tick + if defeated { VICTORY } else { 38 },
            })
        } else {
            None
        };
        self.previous
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn approach_holds_until_combat_or_expiration() {
        let mut h = Herald::new();
        assert_eq!(h.update(5, 99, GATE_DISTANCE - 231, 4, true, false), None);
        let e = h.update(5, 100, GATE_DISTANCE - 230, 4, true, false);
        assert_eq!(e.unwrap().end, 138);
        assert_eq!(h.update(5, 137, GATE_DISTANCE, 4, true, false), e);
        assert_eq!(h.update(5, 138, GATE_DISTANCE, 4, true, false), None);
        h.update(5, 160, GATE_DISTANCE - 100, 4, true, false);
        assert_eq!(h.update(5, 161, GATE_DISTANCE, 4, false, false), None);
    }
    #[test]
    fn victory_replaces_challenge_and_survives_stage_change() {
        let mut h = Herald::new();
        h.update(9, 41, GATE_DISTANCE - 10, 8, true, false);
        let v = h.update(9, 42, GATE_DISTANCE, 8, true, true).unwrap();
        assert!(v.victory);
        assert_eq!(h.update(10, 72, 0, 1, true, false), Some(v));
        assert_eq!(h.update(10, 114, 0, 1, true, false), None);
        assert_eq!(portrait(4), "50% 50%");
        assert_eq!(portrait(8), "100% 100%");
    }
}
