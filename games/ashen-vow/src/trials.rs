use super::{Effect, Run, GAME, GATE, LORD};
use crate::{counter, FPS};
use wasm_bindgen::prelude::*;
use web_sys::Storage;

const TARGETS: [i32; 9] = [18, 16, 16, 19, 18, 19, 19, 21, 20];
// Records from different combat rules never compete. Old keys stay on disk.
const RULES: i32 = 3;
const HINTS: [&str; 9] = [
    "Tide breaks the slam. Bloom reflects the fire. Dash dodges the rush.",
    "Reflect orbs and volleys with Bloom. Dash out from under Skyfall.",
    "Dash through the final lunge. A feint starts by stepping back.",
    "Break the snare with Tide, then punish with Bolt. Bloom reflects thorns.",
    "Wait for the dive before you Dash. Reflect the sword wave with Bloom.",
    "Bloom answers the bell, Tide the slam and Dash the falling sky.",
    "Break Blizzard with Tide in the last half second. Reflect the orb with Bloom.",
    "Your last skill decides the next attack. Use it to set up your counter.",
    "Reflect Eclipse with Bloom. Keep Dash ready for the strike behind it.",
];

#[wasm_bindgen(js_name = trialTarget)]
pub fn trial_target(id: usize) -> Option<i32> {
    TARGETS.get(id).copied()
}

#[wasm_bindgen(js_name = trialSelection)]
pub fn trial_selection(id: usize, key: &str) -> Option<usize> {
    TARGETS.get(id)?;
    let shift = match key {
        "ArrowRight" => 1,
        "ArrowLeft" => -1,
        "ArrowDown" => 3,
        "ArrowUp" => -3,
        _ => return None,
    };
    Some((id as i32 + shift).rem_euclid(TARGETS.len() as i32) as usize)
}

#[wasm_bindgen(js_name = trialHint)]
pub fn trial_hint(id: usize) -> Option<String> {
    HINTS.get(id).map(|s| s.to_string())
}

#[wasm_bindgen(js_name = medalName)]
pub fn medal_name(id: usize) -> Option<String> {
    ["Unranked", "Bronze", "Silver", "Gold"]
        .get(id)
        .map(|s| s.to_string())
}

#[wasm_bindgen(js_name = goldGoal)]
pub fn gold_goal(id: usize) -> Option<String> {
    TARGETS.get(id).map(|t| format!("No hits in {t}s or less"))
}

#[wasm_bindgen]
pub fn seconds(ticks: f64) -> String {
    format!("{:.2}s", ticks / FPS as f64)
}

#[wasm_bindgen]
pub fn award(id: usize, ticks: i32, hits: u32) -> u8 {
    let Some(&target) = TARGETS.get(id) else {
        return 0;
    };
    1 + u8::from(ticks <= target * FPS) + u8::from(hits == 0)
}

#[wasm_bindgen]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Record {
    pub time: f64,
    pub medal: u8,
}

impl Record {
    fn merge(self, old: Option<Self>) -> Self {
        let Some(old) = old else { return self };
        Self {
            time: self.time.min(old.time),
            medal: self.medal.max(old.medal),
        }
    }

    fn read(storage: &Storage, version: i32, id: usize) -> Option<Self> {
        storage
            .get_item(&format!("ash:trial:{version}:{id}"))
            .ok()
            .flatten()
            .and_then(|entry| Self::decode(&entry))
    }

    fn decode(entry: &str) -> Option<Self> {
        let obj = js_sys::JSON::parse(entry).ok()?;
        let time = counter(&obj, "time")?;
        let medal = counter(&obj, "medal")?;
        (time > 0 && (1..=3).contains(&medal)).then_some(Self {
            time: time as f64,
            medal: medal as u8,
        })
    }
}

#[wasm_bindgen]
pub struct TrialRecords {
    storage: Option<Storage>,
    cache: [Option<Record>; 9],
}

#[wasm_bindgen]
impl TrialRecords {
    #[wasm_bindgen(constructor)]
    pub fn new(storage: Option<Storage>) -> Self {
        Self {
            storage,
            cache: [None; 9],
        }
    }

    pub fn get(&mut self, id: usize) -> Option<Record> {
        let cached = self.cache.get_mut(id)?;
        if let Some(saved) = self
            .storage
            .as_ref()
            .and_then(|s| Record::read(s, RULES, id))
        {
            *cached = Some(saved.merge(*cached));
        }
        *cached
    }

    pub fn record(&mut self, id: usize, time: f64, medal: u8) -> Option<Record> {
        if id >= self.cache.len() || crate::natural(time)? == 0 || !(1..=3).contains(&medal) {
            return None;
        }
        let best = Record { time, medal }.merge(self.get(id));
        self.cache[id] = Some(best);
        if let Some(s) = &self.storage {
            let entry = format!(r#"{{"time":{},"medal":{}}}"#, best.time, best.medal);
            let _ = s.set_item(&format!("ash:trial:{RULES}:{id}"), &entry);
        }
        Some(best)
    }

    /// Medal earned before counters needed timing. Kept on disk, shown apart.
    pub fn legacy(&self, id: usize) -> Option<Record> {
        self.storage
            .as_ref()
            .and_then(|s| Record::read(s, RULES - 1, id))
    }
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Attempt {
    #[wasm_bindgen(readonly)]
    pub id: usize,
    #[wasm_bindgen(readonly)]
    pub time: i32,
    #[wasm_bindgen(readonly)]
    pub hits: u32,
    #[wasm_bindgen(readonly)]
    pub victory: i32,
    #[wasm_bindgen(readonly)]
    pub medal: u8,
    start: Option<i32>,
}

#[wasm_bindgen]
pub fn attempt(id: usize) -> Option<Attempt> {
    TARGETS.get(id)?;
    Some(Attempt {
        id,
        ..Attempt::default()
    })
}

#[wasm_bindgen]
impl Attempt {
    /// Call once after each advance of the current trial.
    pub fn step(&mut self) {
        GAME.with_borrow(|g| self.observe(g));
    }

    pub fn tip(&self) -> String {
        if self.victory == 0 {
            HINTS[self.id].into()
        } else if self.medal == 3 {
            "Flawless · All three seals broken".into()
        } else {
            format!("Gold · {}", gold_goal(self.id).unwrap())
        }
    }
}

impl Attempt {
    fn observe(&mut self, g: &Run) {
        self.observe_frame(
            g.tick,
            g.travel,
            g.hp,
            g.effects()
                .iter()
                .map(|e| (matches!(e.kind, Effect::Hit) && e.damage > 0, e.target)),
        );
    }

    pub(crate) fn observe_frame(
        &mut self,
        tick: i32,
        travel: i32,
        hp: i32,
        events: impl Iterator<Item = (bool, i32)>,
    ) {
        if self.victory != 0 || travel < GATE {
            return;
        }
        self.time = tick - *self.start.get_or_insert(tick);
        for (hit, target) in events {
            if hit {
                self.hits += 1;
            }
            if target == -LORD && hp > 0 {
                self.victory = tick;
            }
        }
        if self.victory != 0 {
            self.medal = award(self.id, self.time, self.hits);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::{advance, start_trial};

    #[test]
    fn roster_wraps_by_row_or_column() {
        assert_eq!(trial_selection(0, "ArrowLeft"), Some(8));
        assert_eq!(trial_selection(8, "ArrowRight"), Some(0));
        assert_eq!(trial_selection(1, "ArrowUp"), Some(7));
        assert_eq!(trial_selection(7, "ArrowDown"), Some(1));
        assert_eq!(trial_selection(3, "Enter"), None);
    }

    #[test]
    fn target_boundaries() {
        for (id, t) in TARGETS.into_iter().enumerate() {
            assert_eq!(award(id, t * FPS, 0), 3);
            assert_eq!(award(id, t * FPS + 1, 0), 2);
            assert_eq!(award(id, t * FPS, 1), 2);
            assert_eq!(award(id, t * FPS + 1, 1), 1);
        }
        assert!(attempt(9).is_none());
        assert_eq!(seconds(110.), "3.67s");
        assert_eq!(gold_goal(8).unwrap(), "No hits in 20s or less");
    }

    #[test]
    fn combat_only_and_victory_is_final() {
        let mut a = attempt(8).unwrap();
        let mut g = Run::new(1, 0);
        a.observe(&g);
        g.travel = GATE;
        g.tick = 45;
        g.count = 1;
        g.events[0].kind = Effect::Hit;
        a.observe(&g);
        assert_eq!(a.hits, 0);
        g.tick = 90;
        g.events[0].damage = 14;
        a.observe(&g);
        g.tick = 155;
        g.events[0].kind = Effect::Reflect;
        g.events[0].target = -6;
        g.hp = 0;
        a.observe(&g);
        assert_eq!(a.victory, 0);
        g.hp = 80;
        a.observe(&g);
        g.tick = 300;
        a.observe(&g);
        assert_eq!((a.victory, a.hits, a.time, a.medal), (155, 1, 110, 2));
    }

    #[test]
    fn three_right_answers_earn_gold_in_the_live_engine() {
        start_trial(0);
        let mut a = attempt(0).unwrap();
        for _ in 0..480 {
            // Press what the HUD names, as soon as it names it.
            let key = GAME.with_borrow(|g| {
                let cue = crate::prompts::prompt(g, crate::prompts::encounter(g));
                cue.slot.map_or(-1, |i| i as i32)
            });
            advance(key);
            a.step();
        }
        assert_eq!(a.medal, 3);
        assert_eq!(a.time, a.victory - 30);
    }

    #[test]
    fn records_keep_time_and_medal_independently() {
        let mut r = TrialRecords::new(None);
        r.record(1, 305., 3);
        r.record(1, 250., 2);
        assert_eq!(
            r.get(1),
            Some(Record {
                time: 250.,
                medal: 3
            })
        );
        assert_eq!(r.get(2), None);
        assert_eq!(r.record(9, 1., 1), None);
        assert_eq!(r.record(1, -1., 5), None);
    }
}
