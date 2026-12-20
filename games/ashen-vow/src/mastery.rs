use crate::{counter, field, natural};
use js_sys::{Array, JSON};
use wasm_bindgen::prelude::*;
use web_sys::Storage;

const KEY: &str = "ashen-vow:mastery:1";
const THRESHOLDS: [u64; 8] = [0, 30, 100, 260, 680, 1580, 3400, 6000];
const MAX_RUNS: usize = 32;
pub const COUNT: usize = 12;

#[wasm_bindgen(js_name = rootOf)]
pub fn root_of(id: usize) -> usize {
    if id < 4 {
        id
    } else {
        (id - 4) / 2
    }
}

#[wasm_bindgen(js_name = runXP)]
pub fn run_xp(kills: f64, stage: f64) -> f64 {
    kills + 30.0 * (stage - 1.0)
}

fn level(xp: u64) -> usize {
    THRESHOLDS.partition_point(|&t| t <= xp)
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Mastery {
    storage: Option<Storage>,
    xp: u64,
    ranks: [u8; COUNT],
    ledger: Vec<(u32, u64)>,
}

#[wasm_bindgen]
pub struct Stats {
    pub xp: f64,
    pub level: usize,
    pub progress: f64,
    pub goal: f64,
    pub points: usize,
    ranks: [u8; COUNT],
}
#[wasm_bindgen]
impl Stats {
    #[wasm_bindgen(getter)]
    pub fn ranks(&self) -> Vec<u8> {
        self.ranks.to_vec()
    }
}

fn array(v: JsValue) -> Option<Array> {
    Array::is_array(&v).then(|| v.unchecked_into())
}

fn valid_ranks(ranks: &[u8; COUNT], xp: u64) -> bool {
    ranks
        .iter()
        .enumerate()
        .all(|(id, &r)| r == 0 || (r == 1 && ranks[root_of(id)] == 1))
        && ranks.iter().filter(|&&r| r == 1).count() <= level(xp)
}

impl Mastery {
    fn decode(entry: &str) -> Option<Self> {
        let data = JSON::parse(entry).ok()?;
        let xp = counter(&data, "xp")?;
        let mut book = Self {
            xp,
            ..Self::default()
        };
        if let Some(values) = field(&data, "ranks")
            .and_then(array)
            .filter(|a| a.length() == COUNT as u32)
        {
            let ranks = std::array::from_fn(|i| match values.get(i as u32).as_f64() {
                Some(0.) => 0,
                Some(1.) => 1,
                _ => 2,
            });
            if valid_ranks(&ranks, xp) {
                book.ranks = ranks;
            }
        }
        if let Some(ledger) = field(&data, "ledger").and_then(array) {
            book.ledger = ledger
                .iter()
                .filter_map(|value| {
                    let pair = array(value)?;
                    if pair.length() != 2 {
                        return None;
                    }
                    let seed = u32::try_from(natural(pair.get(0).as_f64()?)?).ok()?;
                    let earned = natural(pair.get(1).as_f64()?)?;
                    (earned <= xp).then_some((seed, earned))
                })
                .take(MAX_RUNS)
                .collect();
        }
        Some(book)
    }
    fn save(&mut self) {
        let Some(storage) = &self.storage else { return };
        let ranks = Array::from_iter(self.ranks.into_iter().map(JsValue::from));
        let ledger = Array::from_iter(
            self.ledger
                .iter()
                .map(|&(seed, xp)| Array::of2(&seed.into(), &(xp as f64).into())),
        );
        let data = js_sys::Object::new();
        for (key, value) in [
            ("xp", (self.xp as f64).into()),
            ("ranks", ranks.into()),
            ("ledger", ledger.into()),
        ] {
            js_sys::Reflect::set(&data, &key.into(), &value).unwrap();
        }
        let json = JSON::stringify(&data).unwrap();
        if storage.set_item(KEY, &String::from(json)).is_err() {
            self.storage = None;
        }
    }
    pub(crate) fn learned(&self, id: usize) -> bool {
        self.ranks.get(id) == Some(&1)
    }
}

#[wasm_bindgen]
impl Mastery {
    #[wasm_bindgen(constructor)]
    pub fn new(storage: Option<Storage>) -> Self {
        let mut book = Self {
            storage,
            ..Self::default()
        };
        book.sync();
        book
    }

    pub fn sync(&mut self) {
        let Some(storage) = self.storage.take() else {
            return;
        };
        if let Ok(entry) = storage.get_item(KEY) {
            *self = entry.as_deref().and_then(Self::decode).unwrap_or_default();
            self.storage = Some(storage);
        }
    }

    pub fn stats(&self) -> Stats {
        let level = level(self.xp);
        let base = THRESHOLDS[level - 1];
        Stats {
            xp: self.xp as f64,
            level,
            progress: (self.xp - base) as f64,
            goal: (THRESHOLDS.get(level).copied().unwrap_or(base) - base) as f64,
            points: level - self.ranks.iter().filter(|&&r| r == 1).count(),
            ranks: self.ranks,
        }
    }

    #[wasm_bindgen(js_name = talentMask)]
    pub fn talent_mask(&self) -> u32 {
        self.ranks
            .iter()
            .enumerate()
            .fold(0, |mask, (i, &r)| mask | (u32::from(r) << i))
    }

    pub fn earn(&mut self, kills: f64, stage: f64, seed: f64) -> usize {
        let Some(earned) = natural(run_xp(kills, stage)).filter(|&x| x > 0) else {
            return 0;
        };
        let Some(seed) = natural(seed).and_then(|s| u32::try_from(s).ok()) else {
            return 0;
        };
        if self
            .ledger
            .first()
            .is_some_and(|&(s, v)| s == seed && v >= earned)
        {
            return 0;
        }
        self.sync();
        let prior = self.ledger.iter().find(|p| p.0 == seed).map_or(0, |p| p.1);
        if prior >= earned {
            return 0;
        }
        let previous = level(self.xp);
        self.xp += earned - prior;
        self.ledger.retain(|p| p.0 != seed);
        self.ledger.insert(0, (seed, earned));
        self.ledger.truncate(MAX_RUNS);
        self.save();
        level(self.xp) - previous
    }

    pub fn learn(&mut self, id: usize) -> bool {
        self.sync();
        if id >= COUNT
            || self.learned(id)
            || self.stats().points == 0
            || (id >= 4 && !self.learned(root_of(id)))
        {
            return false;
        }
        self.ranks[id] = 1;
        self.save();
        true
    }

    pub fn refund(&mut self, id: usize) -> bool {
        self.sync();
        if !self.learned(id) {
            return false;
        }
        self.ranks[id] = 0;
        if id < 4 {
            self.ranks[4 + 2 * id..6 + 2 * id].fill(0);
        }
        self.save();
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checkpoints_pay_only_the_difference() {
        let mut m = Mastery::new(None);
        assert_eq!(m.stats().points, 1);
        assert_eq!(m.earn(29., 1., 113.), 0);
        assert_eq!(m.earn(32., 1., 113.), 1);
        m.earn(19., 1., 113.);
        m.earn(38., 2., 113.);
        assert_eq!(m.stats().xp, 68.);
        assert_eq!(m.earn(38., 1., 114.), 1);
        m.earn(38., 2., 113.);
        assert_eq!(m.stats().xp, 106.);
        assert_eq!(m.stats().points, 3);
    }

    #[test]
    fn branches_refund_without_changing_snapshots() {
        let mut m = Mastery::default();
        assert!(!m.learn(4));
        assert!(m.learn(1));
        assert!(!m.learn(0));
        for i in 0..4 {
            m.earn(930., 20., i as f64);
            assert_eq!(m.stats().level, i + 5);
        }
        for id in [0, 4, 5, 6, 7, 3, 10] {
            assert!(m.learn(id));
        }
        let before = m.stats();
        assert_eq!((before.xp, before.goal, before.points), (6000., 0., 0));
        assert!(m.refund(0));
        assert_eq!(m.stats().points, 3);
        assert!(!m.refund(0));
        assert!(m.refund(6));
        assert_eq!(m.stats().points, 4);
        assert_eq!(before.ranks()[0], 1);
        assert_eq!(m.talent_mask(), (1 << 1) | (1 << 3) | (1 << 7) | (1 << 10));
    }

    #[test]
    fn invalid_values_and_ledger_limit() {
        let mut m = Mastery::default();
        for v in [-1., 0.5, f64::NAN, f64::INFINITY, 9_007_199_254_740_992.] {
            m.earn(v, 1., 0.);
            m.earn(100., 1., v);
        }
        m.earn(1., 1., 4294967296.);
        assert_eq!(m.xp, 0);
        for seed in 0..33 {
            m.earn(1., 1., seed as f64);
        }
        assert_eq!(m.ledger.len(), 32);
        assert_eq!(m.ledger.last(), Some(&(1, 1)));
        assert!(!m.learn(12));
        assert!(!m.refund(12));
    }

    #[test]
    fn validate_rank_budget_and_dependencies() {
        let mut ranks = [0; COUNT];
        ranks[4] = 1;
        assert!(!valid_ranks(&ranks, 6000));
        ranks[0] = 1;
        assert!(!valid_ranks(&ranks, 29));
        assert!(valid_ranks(&ranks, 30));
        ranks[0] = 2;
        assert!(!valid_ranks(&ranks, 6000));
    }
}
