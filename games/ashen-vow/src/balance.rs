//! Seeded balance runs use their own Run, leaving the player's GAME untouched.
//! Policies are limited to fields visible in sim.ts, before the next step.
use super::*;
use crate::FPS;

#[wasm_bindgen]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Strategy {
    Idle = "idle",
    Auto = "auto",
    Casual = "casual",
    Spam = "spam",
    Timed = "timed",
    Trained = "trained",
    Optimized = "optimized",
    Pair = "pair",
    Patient = "patient",
    Counters = "counters",
    Signature = "signature",
    Expert = "expert",
    Hunter = "hunter",
    Mash = "mash",
    Chain = "chain",
}
use Strategy::*;

const STRATEGIES: [Strategy; 15] = [
    Idle, Auto, Casual, Spam, Timed, Trained, Optimized, Pair, Patient, Counters, Signature,
    Expert, Hunter, Mash, Chain,
];

#[wasm_bindgen]
pub fn strategies() -> Vec<String> {
    STRATEGIES.iter().map(|p| p.to_str().to_owned()).collect()
}

impl Strategy {
    fn focused(self) -> bool {
        matches!(
            self,
            Optimized | Pair | Counters | Signature | Expert | Hunter
        )
    }
    fn talents(self) -> i32 {
        if self == Trained {
            0b0110_1010_1111
        } else if self.focused() {
            0b1100_0011_1111
        } else {
            0
        }
    }
    fn pick(self, s: &Run) -> Option<usize> {
        if self == Idle {
            return None;
        }
        if matches!(self, Auto | Casual) {
            return Some(0);
        }
        if self.focused() {
            return [7, 5, 0, 3, 1, 2, 6, 4, 8]
                .iter()
                .find_map(|n| s.choices.iter().position(|c| c == n));
        }
        let weights = [12, 9, 10, 8, 13, 9, 11, 10, 11];
        // min_by_key preserves the first card on a tie.
        (0..3).filter(|&i| s.choices[i] >= 0).min_by_key(|&i| {
            let n = s.choices[i] as usize;
            2 * s.ranks[n] - weights[n]
        })
    }
    fn delay(self, skill: i32) -> i32 {
        match self {
            Casual => FPS * 6,
            _ if skill < 0 => 5,
            Chain => 12,
            Hunter => 9,
            Patient => 35,
            _ => 15,
        }
    }
}

fn captain(e: &&Foe) -> bool {
    e.leader == e.id
}
fn keeper(e: &&Foe) -> bool {
    e.kind == LORD
}
fn telling(e: &&Foe) -> bool {
    e.tell > 0
}
fn threat(e: &&Foe) -> bool {
    telling(e) && e.windup - e.tell >= 8
}

fn chain(s: &Run) -> i32 {
    let targets = s.enemies().filter(|e| Run::targetable(e, 0));
    let n = targets.clone().count();
    if n == 0 {
        return -1;
    }
    let lord = targets.clone().find(keeper);
    let lead = targets.clone().find(captain);
    let [dash, tide, bolt, bloom] = s.cooldown;
    let open = lord.is_some_and(|e| e.open > 0);
    if s.can_cast(4) {
        if lord.is_some_and(|e| e.tell > 0) {
            return 5;
        }
        if s.hp * 10 < s.max_hp * 7 || n >= 5 {
            return 4;
        }
        if n >= 2 || open {
            return 6;
        }
    }
    if let Some(e) = lead {
        match e.attack {
            WALL if tide == 0 && e.tell <= LINE_COUNTER => return 1,
            WALL => return -1,
            CROSSFIRE if bolt == 0 && e.tell <= 24 => return 2,
            RITUAL if e.soaked > 0 && dash == 0 => return 0,
            RITUAL if e.soaked == 0 && tide == 0 => return 1,
            HOWL if dash == 0 && e.tell <= 14 => return 0,
            BARRAGE if bloom == 0 && s.shield == 0 => return 3,
            _ => {}
        }
    }
    if let Some(e) = lord.filter(telling) {
        match e.chain {
            2 if tide == 0 => return 1,
            4 if bloom == 0 && s.shield <= e.tell => return 3,
            1 if dash == 0 => return if e.tell <= 14 { 0 } else { -1 },
            _ => {}
        }
    }
    let incoming = targets.clone().any(|e| (1..=13).contains(&e.tell));
    if incoming && s.dash == 0 {
        if s.shield > 0 && lead.is_none() {
            return -1;
        }
        if s.shield == 0 {
            if bloom == 0 {
                return 3;
            }
            if dash == 0 {
                return 0;
            }
        }
    }
    if bolt == 0
        && targets
            .clone()
            .any(|e| e.soaked > 1 && Run::targetable(e, 2))
    {
        return 2;
    }
    let warning = targets.clone().any(|e| e.tell > 0);
    if tide == 0 && targets.clone().any(|e| Run::targetable(e, 1)) && (n >= 2 || warning) {
        return 1;
    }
    if bolt == 0 && open {
        return 2;
    }
    if s.can_cast(7) {
        return 7;
    }
    if dash == 0 && lead.is_none() && s.dash == 0 && (open || (lord.is_none() && n >= 2)) {
        return 0;
    }
    if bloom == 0 && s.shield == 0 && warning {
        return 3;
    }
    -1
}

fn hunter(s: &Run) -> i32 {
    let skill = cast(s, Expert);
    if !s.can_cast(7) {
        return skill;
    }
    let threats = s.enemies().any(|e| (1..=16).contains(&e.tell));
    if skill >= 0 && (threats || skill >= 3) {
        return skill;
    }
    let nearby = s.enemies().filter(|e| e.leader == 0 && e.x <= 700);
    if nearby.clone().any(|e| e.kind == LORD && e.open > 10)
        || nearby.count() >= 3
        || (s.fox_slot == 3 && s.shield < 12)
        || s.fox_ticks <= 15
    {
        return 7;
    }
    skill
}

fn signature(s: &Run) -> Option<i32> {
    let nearby = s.enemies().filter(|e| e.x <= 665);
    let lord = nearby.clone().find(keeper);
    let ritual = nearby.clone().any(|e| e.attack == RITUAL && e.tell > 0);
    if lord.is_some_and(|e| e.windup - e.tell >= 8 && e.tell > 4) {
        return Some(5);
    }
    let count = nearby.clone().count();
    if ritual || (lord.is_none() && count >= 3) {
        if s.hp * 100 < s.max_hp * 78 || (!ritual && count >= 6) {
            return Some(4);
        }
        if s.shield == 0 && s.dash == 0 && nearby.clone().any(|e| (1..=10).contains(&e.tell)) {
            return Some(5);
        }
        return Some(6);
    }
    None
}

fn counters(s: &Run, policy: Strategy) -> i32 {
    let [dash, tide, bolt, bloom] = s.cooldown;
    let lead = s.enemies().filter(telling).find(captain);
    if let Some(e) = lead.filter(threat) {
        if e.attack == CROSSFIRE && e.tell <= 24 && bolt == 0 {
            return 2;
        }
        if e.attack == RITUAL {
            if e.soaked > 0 && dash == 0 {
                return 0;
            }
            if tide == 0 && dash == 0 && e.tell > 15 {
                return 1;
            }
        }
        if e.kind == WOLF && e.tell <= 14 && dash == 0 {
            return 0;
        }
        if e.attack == WALL {
            return if tide == 0 && e.tell <= LINE_COUNTER {
                1
            } else {
                -1
            };
        }
        if e.kind == MONK {
            if e.soaked > 0 && bolt == 0 {
                return 2;
            }
            if tide == 0 && bolt == 0 && e.tell > 15 {
                return 1;
            }
            if bloom == 0 && s.shield <= e.tell {
                return 3;
            }
        }
    }
    if policy == Expert {
        return optimized(s, Optimized);
    }
    let lord = s.enemies().find(keeper);
    if let Some(e) = lord.filter(threat) {
        if e.chain == 4 && bloom == 0 && s.shield <= e.tell {
            return 3;
        }
        if e.chain == 2 && tide == 0 {
            return 1;
        }
        if e.chain == 1 && dash <= e.tell {
            return if e.tell <= 14 && dash == 0 { 0 } else { -1 };
        }
    }
    if lord.is_some_and(|e| e.open > 0) && bolt == 0 {
        return 2;
    }
    if bloom == 0 && s.hp * 100 < s.max_hp * 52 {
        return 3;
    }
    if lead.is_some() {
        return -1;
    }
    if policy == Patient && lord.is_none() {
        if dash == 0
            && s.enemies()
                .filter(telling)
                .any(|e| e.tell < 15 && e.kind > 3)
        {
            return 0;
        }
        if tide == 0 && s.enemies().filter(telling).count() >= 2 {
            return 1;
        }
        return -1;
    }
    let mut threats = s.enemies().filter(threat);
    if s.shield == 0 && dash == 0 && threats.clone().any(|e| e.tell <= 14) {
        return 0;
    }
    if tide == 0 && s.shield == 0 && s.dash == 0 && threats.next().is_some() {
        return 1;
    }
    if bolt == 0 && s.enemies().filter(|e| e.soaked > 0).count() >= 2 {
        return 2;
    }
    -1
}

fn optimized(s: &Run, policy: Strategy) -> i32 {
    let [dash, tide, bolt, bloom] = s.cooldown;
    if dash == 0 && s.shield <= 12 && s.enemies().any(|e| (1..=15).contains(&e.tell)) {
        return 0;
    }
    if bloom == 0 && s.hp * 100 < s.max_hp * 58 {
        return 3;
    }
    if policy == Pair {
        return -1;
    }
    if bolt == 0
        && s.enemies()
            .any(|e| e.soaked > 0 || (e.kind == LORD && e.open > 0))
    {
        return 2;
    }
    if tide == 0 && s.shield == 0 && s.dash == 0 && s.enemies().any(|e| e.tell > 0) {
        return 1;
    }
    if bolt == 0
        && s.enemies().find(keeper).is_none()
        && tide > 55
        && s.enemies().filter(|e| e.x <= 665).count() >= 4
    {
        return 2;
    }
    -1
}

fn timed(s: &Run, policy: Strategy) -> i32 {
    let [dash, tide, bolt, bloom] = s.cooldown;
    if bloom == 0 && s.hp * 100 <= s.max_hp * 63 {
        return 3;
    }
    let foes = s.enemies().filter(|e| e.x <= 665);
    let n = foes.clone().count();
    if n == 0 {
        return -1;
    }
    if policy == Casual {
        return if tide == 0 {
            1
        } else if bolt == 0 {
            2
        } else if dash == 0 {
            0
        } else {
            -1
        };
    }
    if let Some(e) = foes.clone().find(keeper) {
        if threat(&e) {
            if tide == 0 {
                return 1;
            }
            if e.tell <= 13 && dash == 0 {
                return 0;
            }
            if e.tell <= 11 && bloom == 0 {
                return 3;
            }
        }
        if e.open > 0 && bolt == 0 {
            return 2;
        }
        if e.open > 14 && dash == 0 {
            return 0;
        }
        return -1;
    }
    if s.travel > GATE - 840 {
        return -1;
    }
    if bolt == 0 && foes.clone().any(|e| e.soaked > 0) {
        return 2;
    }
    let mut threats = foes.clone().filter(threat);
    if s.shield == 0 && dash == 0 && threats.clone().any(|e| e.tell <= 14) {
        return 0;
    }
    if tide == 0 && (threats.next().is_some() || n >= 5) {
        return 1;
    }
    if dash == 0 && n >= 4 {
        return 0;
    }
    if bolt == 0 && foes.clone().any(|e| matches!(e.kind, OGRE | MONK)) {
        return 2;
    }
    -1
}

// Every policy that reads warnings waits for the keeper's counter window and
// answers with the matching skill. Casting anything else would whiff.
fn stance(s: &Run, policy: Strategy) -> Option<i32> {
    let lord = s.enemies().filter(telling).find(keeper)?;
    if matches!(policy, Signature | Expert | Hunter | Chain) && s.can_cast(5) && lord.tell > 4 {
        return Some(5);
    }
    let slot = lord.answer() - 1;
    if s.enemies()
        .any(|e| e.kind != LORD && (1..=COUNTER).contains(&e.tell))
        && lord.tell > COUNTER
        && slot != 0
        && s.can_cast(0)
    {
        return Some(0);
    }
    if lord.tell > COUNTER || (policy == Pair && !matches!(slot, 0 | 3)) {
        return Some(-1);
    }
    Some(if s.can_cast(slot as usize) { slot } else { -1 })
}

fn cast(s: &Run, policy: Strategy) -> i32 {
    if !matches!(policy, Idle | Auto | Casual | Spam | Mash) {
        if let Some(skill) = stance(s, policy) {
            return skill;
        }
    }
    match policy {
        Idle | Auto => -1,
        Chain => chain(s),
        Hunter => hunter(s),
        Mash if s.can_cast(7) => 7,
        Mash | Spam => {
            if s.cooldown[3] == 0 && s.hp < s.max_hp {
                return 3;
            }
            if s.enemies().next().is_none() {
                return -1;
            }
            s.cooldown[..3]
                .iter()
                .position(|&cd| cd == 0)
                .map_or(-1, |i| i as i32)
        }
        Counters | Patient | Signature | Expert => {
            if matches!(policy, Signature | Expert) && s.can_cast(4) {
                if let Some(skill) = signature(s) {
                    return skill;
                }
            }
            counters(s, policy)
        }
        Optimized | Pair => optimized(s, policy),
        _ => timed(s, policy),
    }
}

#[wasm_bindgen]
#[derive(Default, Clone, Debug, PartialEq)]
pub struct Stage {
    pub stage: i32,
    #[wasm_bindgen(js_name=bossId)]
    pub boss_id: i32,
    pub rule: i32,
    #[wasm_bindgen(js_name=secondRule)]
    pub second_rule: i32,
    pub damage: i32,
    pub hits: i32,
    pub cleared: bool,
    pub seconds: i32,
}

#[wasm_bindgen]
#[derive(Default, Debug, PartialEq)]
pub struct Report {
    stages: Vec<Stage>,
    signatures: [i32; 3],
    foxes: [i32; 4],
    #[wasm_bindgen(js_name=firstFox)]
    pub first_fox: f64,
    #[wasm_bindgen(js_name=nineTails)]
    pub nine_tails: i32,
    #[wasm_bindgen(js_name=fangHits)]
    pub fang_hits: i32,
    #[wasm_bindgen(js_name=bossHits)]
    pub boss_hits: i32,
    #[wasm_bindgen(js_name=bossDamage)]
    pub boss_damage: i32,
    #[wasm_bindgen(js_name=earlyHits)]
    pub early_hits: i32,
    #[wasm_bindgen(js_name=formationCount)]
    pub formation_count: i32,
    pub routs: i32,
    pub surges: i32,
    pub torment: i32,
    pub empty: f64,
    pub peak: f64,
    pub gates: i32,
    pub seconds: i32,
    pub alive: bool,
    pub level: i32,
    pub taps: i32,
    pub kills: i32,
    pub first: f64,
}

#[wasm_bindgen]
impl Report {
    #[wasm_bindgen(getter)]
    pub fn stages(&self) -> Vec<Stage> {
        self.stages.clone()
    }
    #[wasm_bindgen(getter)]
    pub fn signatures(&self) -> Vec<i32> {
        self.signatures.to_vec()
    }
    #[wasm_bindgen(getter)]
    pub fn foxes(&self) -> Vec<i32> {
        self.foxes.to_vec()
    }
}

#[derive(Default)]
struct Metrics {
    report: Report,
    stage: Stage,
    recent: [i32; 16],
    road: i32,
    empty: i32,
    last_captain: i32,
}

impl Metrics {
    fn observe(&mut self, s: &Run, done: bool) {
        let r = &mut self.report;
        r.surges += i32::from(s.outcomes & RESONANCE != 0);
        r.torment += i32::from(s.outcomes & TORMENT != 0);
        if s.travel < GATE {
            self.road += 1;
            if !s.enemies().any(|e| e.x <= 665) {
                self.empty += 1;
            }
        }
        let index = s.tick as usize % 16;
        self.recent[index] = 0;
        let mut rout = None;
        for e in s.effects() {
            match e.kind {
                Effect::Fury | Effect::Frost | Effect::Storm => {
                    r.signatures[e.kind as usize - Effect::Fury as usize] += 1
                }
                Effect::Fox => {
                    r.foxes[e.damage as usize] += 1;
                    r.nine_tails += i32::from(e.x == 9);
                    if r.first_fox == 0. {
                        r.first_fox = s.tick as f64 / FPS as f64;
                    }
                }
                Effect::Fang if e.damage != 0 => r.fang_hits += 1,
                Effect::Rout if e.target > 0 && rout.is_none() => rout = Some(e.id),
                Effect::Gate => self.stage.cleared = true,
                Effect::Hit if e.damage != 0 => {
                    self.stage.damage += e.damage;
                    self.stage.hits += 1;
                    self.recent[index] += e.damage;
                    r.peak = r
                        .peak
                        .max(self.recent.iter().sum::<i32>() as f64 / s.max_hp as f64);
                    if e.target == LORD {
                        r.boss_hits += 1;
                        r.early_hits += i32::from(s.stage <= 6);
                        r.boss_damage += e.damage;
                    }
                }
                _ => {}
            }
        }
        // Count a frozen captain only once, including a first-frame rout.
        let lead = rout.or_else(|| s.enemies().filter(telling).find(captain).map(|e| e.id));
        if let Some(id) = lead.filter(|&id| id != 0 && id != self.last_captain) {
            self.last_captain = id;
            r.formation_count += 1;
        }
        r.routs += i32::from(rout.is_some());
        if done || self.stage.cleared {
            self.stage.stage = r.gates + 1;
            r.gates += i32::from(self.stage.cleared);
            r.seconds = (s.tick + FPS / 2) / FPS;
            self.stage.seconds = r.seconds;
            let next = Stage {
                boss_id: s.boss_id,
                rule: s.rule,
                second_rule: s.second_rule,
                ..Stage::default()
            };
            r.stages.push(std::mem::replace(&mut self.stage, next));
        }
        if done {
            r.alive = s.hp > 0;
            r.level = s.level;
            r.kills = s.kills;
            r.empty = self.empty as f64 / self.road as f64;
        }
    }
}

fn run(seed: u32, policy: Strategy, seconds: f64, mut observe: impl FnMut(&Run)) -> Report {
    let mut s = Run::new(seed, policy.talents());
    let mut next = 10;
    let mut metrics = Metrics::default();
    let limit = (seconds * FPS as f64).ceil() as i32;
    loop {
        observe(&s);
        let done = s.hp == 0 || s.tick >= limit;
        metrics.observe(&s, done);
        if done {
            return metrics.report;
        }
        // Both decisions use the same pre-upgrade HUD snapshot.
        let mut skill = -1;
        if s.tick >= next {
            skill = cast(&s, policy);
            if skill >= 0 {
                metrics.report.taps += 1;
            }
            next = s.tick + policy.delay(skill);
        }
        if s.bank > 0 {
            if metrics.report.first == 0. {
                metrics.report.first = s.tick as f64 / FPS as f64;
            }
            if let Some(slot) = policy.pick(&s) {
                s.grant(slot);
            }
        }
        s.step(skill as usize);
    }
}

/// Optional observer receives a copy of each Int32Array frame in sim.ts layout.
#[wasm_bindgen]
pub fn simulate(
    seed: u32,
    policy: Strategy,
    seconds: Option<f64>,
    observe: Option<js_sys::Function>,
) -> Report {
    run(seed, policy, seconds.unwrap_or(1800.), |s| {
        if let Some(callback) = &observe {
            let memory = wasm_bindgen::memory().unchecked_into::<js_sys::WebAssembly::Memory>();
            let frame = js_sys::Int32Array::new_with_byte_offset_and_length(
                &memory.buffer(),
                std::ptr::addr_of!(s.tick) as u32,
                (std::mem::offset_of!(Run, primer) / 4) as u32,
            );
            callback
                .call1(&JsValue::UNDEFINED, &frame.slice(0, frame.length()))
                .unwrap_throw();
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_policies_replay_seed_23() {
        let expected = [
            (19, 0, 28, 0, 2, 2, 0, 0),
            (18, 0, 28, 0, 2, 1, 0, 0),
            (48, 0, 66, 8, 3, 3, 0, 0),
            (120, 1, 181, 222, 7, 5, 2, 45),
            (120, 3, 265, 107, 9, 10, 3, 43),
            (120, 3, 242, 114, 9, 11, 2, 43),
            (120, 2, 239, 107, 9, 12, 5, 50),
            (120, 3, 237, 70, 9, 12, 3, 10),
            (120, 2, 234, 53, 9, 12, 10, 20),
            (120, 3, 242, 80, 10, 13, 13, 33),
            (120, 2, 249, 76, 10, 12, 11, 25),
            (120, 2, 256, 100, 9, 12, 8, 42),
            (120, 2, 279, 112, 10, 13, 8, 35),
            (120, 2, 254, 216, 8, 6, 1, 60),
            (120, 2, 285, 137, 10, 11, 10, 43),
        ];
        for (policy, row) in STRATEGIES.into_iter().zip(expected) {
            let r = simulate(23, policy, Some(120.), None);
            assert_eq!(
                (
                    r.seconds,
                    r.gates,
                    r.kills,
                    r.taps,
                    r.level,
                    r.formation_count,
                    r.routs,
                    r.surges
                ),
                row,
                "{policy:?}"
            );
            assert_eq!(
                r.stages.iter().filter(|x| x.cleared).count(),
                r.gates as usize
            );
        }
    }

    #[test]
    fn observer_sees_terminal_frame_and_game_is_isolated() {
        reset(123, 0);
        advance(0);
        let mut frames = 0;
        let a = run(9, Hunter, 60., |s| {
            assert_eq!(s.tick, frames);
            frames += 1;
        });
        assert_eq!(frames, 1801);
        assert_eq!(a, run(9, Hunter, 60., |_| {}));
        assert!(a.first_fox > 0. && a.foxes.iter().sum::<i32>() > 0);
        GAME.with_borrow(|s| assert_eq!(s.tick, 1));
    }

    #[test]
    fn choices_preserve_ties_and_handle_depleted_pool() {
        let mut s = Run::new(1, 0);
        s.choices = [1, 5, -1];
        assert_eq!(Spam.pick(&s), Some(0));
        assert_eq!(Expert.pick(&s), Some(1));
        s.ranks[1] = 1;
        assert_eq!(Spam.pick(&s), Some(1));
        s.choices = [-1; 3];
        assert_eq!(Expert.pick(&s), None);
        assert_eq!(Spam.pick(&s), None);
    }
}
