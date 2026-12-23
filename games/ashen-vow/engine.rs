// The road advances at 30 fixed ticks per second. X is measured forward from
// the runner. Travel, attacks, enemy tells and leveling all use this clock.
use std::cell::RefCell;

const PACK: usize = 20;
const GATE: i32 = 8400;
const SLASH: i32 = 1;
const POUNCE: i32 = 2;
const SLAM: i32 = 3;
const ORB: i32 = 4;
const WAVE: i32 = 5;
const RUSH: i32 = 6;
const VOLLEY: i32 = 7;
const RAIN: i32 = 8;
const FEINT: i32 = 9;
const HOWL: i32 = 10;
const WALL: i32 = 11;
const BARRAGE: i32 = 12;
const SNIPE: i32 = 13;
const BRACE: i32 = 14;
const HEX: i32 = 15;
const ROOTS: i32 = 16;
const BLINK: i32 = 17;
const TOLL: i32 = 18;
const BLIZZARD: i32 = 19;
const MIRROR: i32 = 20;
const ECLIPSE: i32 = 21;
const CROSSFIRE: i32 = 22;
const RITUAL: i32 = 23;
const COOLDOWNS: [i32; 4] = [60, 90, 102, 135];
// Per-tick combat outcomes shared with sim.ts. One award per cast, even
// when the same strike kills several enemies or stops multiple attacks.
const DASH_RESET: i32 = 1;
const CONDUIT: i32 = 2;
const OVERLOAD: i32 = 4;
const BLOSSOM: i32 = 8;
const RESONANCE: i32 = 16;
const TORMENT: i32 = 32;
// A keeper's strike was answered with its own counter, or misjudged.
const CLEAN: i32 = 64;
const MISREAD: i32 = 128;
// A Dash held back until the last quarter second.
const PERFECT: i32 = 256;
const TIGHT: i32 = 7;
// The riskier second answer: a last-moment Dash through any keeper strike,
// or a last-moment Tide that meets a lunge head on.
const NERVE: i32 = 512;
// Bolt broke a soaked keeper's windup before the strike began.
const STAGGER: i32 = 1024;
const WINDUP: std::ops::RangeInclusive<i32> = 16..=25;
// Ticks from the killing blow until the result may cover the road.
const FALL: i32 = 48;
// Reading the road well speeds the runner up for this long.
const NERVE_CUT: i32 = 6;
/// How near a road foe must be for its weapon to meet the blade.
const CLASH: i32 = 190;
// Between two strikes a keeper gathers itself, and its next strike can be
// read. The first two core skills thrown then set the terms of that strike:
// Dash hurries it, Tide slows it and lets Bolt break it, Bolt loads the next
// riposte and Bloom mends. Each leaves that skill cooling, so spending the
// one the next strike calls for is the mistake to avoid.
const PRESS: i32 = 1;
const DRENCH: i32 = 2;
const LOADED: i32 = 4;
const MEND: i32 = 8;
const REST: i32 = 22;
const PAUSE: i32 = 12;
// A skill thrown in the lull stays away until the strike it shaped is over.
const SPENT: i32 = 27;
// Steel that met steel takes this long to part before a rally begins.
const CLINCH: i32 = 6;
const THAW: i32 = 12;
// A keeper always falls to the sword. The hit that beats it leaves it reeling
// for this long, stumbling onto the blade, and nothing else may touch it.
pub(crate) const DOOM: i32 = 10;
/// Where a beaten keeper stumbles to, inside the reach of the lunge.
const BLOCK: i32 = 260;
const STRIDE: i32 = 90;
/// A foe this close, in road units, is already the runner's business.
const NEARBY: i32 = 430;
/// How long a road stays empty before the next threat comes at a run.
const BREATH: i32 = 6;
const STUMBLE: i32 = 24;
// Travel left when a trial begins.
const APPROACH: i32 = 210;
// Every keeper counter lands in the last half second of the warning. The
// same skill thrown earlier, or the wrong one, leaves the hero off balance.
const COUNTER: i32 = 15;
const REEL: i32 = 28;
// Formations announce themselves for longer and accept a wider window.
const LINE_COUNTER: i32 = 24;
// Share of a strike that still lands through the wrong guard.
const GLANCE: i32 = 55;
const RESONANCE_WINDOW: i32 = 78;
const SURGE_IMPACT: usize = 3; // Shatter's 100 ms contact frame.
const FOX_WINDOW: i32 = 75;
const FOX_CAST: usize = 7;
const IMP: i32 = 1;
const WOLF: i32 = 2;
const BAT: i32 = 3;
const OGRE: i32 = 4;
const MONK: i32 = 5;
const LORD: i32 = 6;

const ARCHER: i32 = 7;
const KNIGHT: i32 = 8;
const WITCH: i32 = 9;

const REVENANTS: i32 = 1;
const BLOOD: i32 = 2;
const DOWNPOUR: i32 = 3;
const HUNT: i32 = 4;
const IRON: i32 = 5;

const EDGE: usize = 0;
const HASTE: usize = 1;
const CRIT: usize = 2;
const ECHO: usize = 3;
const SIPHON: usize = 4;
const VIGOR: usize = 5;
const ELEMENTS: usize = 6;
const FOCUS: usize = 7;
const EMBER: usize = 8;
// Keep the largest possible spell (critical, soaked, boosted Bolt) and
// every intermediate damage calculation within signed 32-bit arithmetic.
const RANK_LIMITS: [i32; 9] = [100, 5, 6, 4, 3, 3, 100, 3, 100];

#[derive(Clone, Copy, Default)]
#[repr(C)]
struct Foe {
    id: i32,
    kind: i32,
    x: i32,
    hp: i32,
    max_hp: i32,
    tell: i32,
    soaked: i32,
    flash: i32,
    stun: i32,
    attack: i32,
    windup: i32,
    open: i32,
    retreat: i32,
    leap: i32,
    shot: i32,
    chain: i32,
    leader: i32,
    slot: i32,
    sequence: i32,
}

impl Foe {
    // One-based skill slot that defeats this strike. Lunges are dodged,
    // earth and frost are broken by Tide and anything thrown is reflected.
    // A double (and every mirror) carries its own answer in `chain`.
    fn answer(&self) -> i32 {
        if self.chain != 0 {
            return self.chain;
        }
        Self::counter_to(self.attack)
    }
    fn counter_to(attack: i32) -> i32 {
        match attack {
            SLAM | ROOTS | BLIZZARD | BRACE | WALL => 2,
            ORB | WAVE | VOLLEY | TOLL | ECLIPSE | SNIPE | HEX | BARRAGE | CROSSFIRE => 4,
            RITUAL => 0,
            _ => 1,
        }
    }
    /// The least life one opening can leave a keeper. The first seal goes in
    /// one, each later seal in two, so every keeper has time to show its
    /// whole kit and to change its fight at each break.
    fn floor(&self) -> i32 {
        let half = self.max_hp / 6;
        ((self.hp - 1) / half * half).min(4 * half)
    }
    fn lunge(&self) -> bool {
        matches!(self.attack, RUSH | FEINT | BLINK)
    }
}

#[repr(i32)]
#[derive(Clone, Copy, Default)]
enum Effect {
    #[default]
    Cut = 1,
    Finisher,
    Dash,
    Tide,
    Bolt,
    Bloom,
    Hit,
    Parry,
    Ember,
    Gate,
    Riposte,
    Evade,
    Reflect,
    Break,
    Banish,
    Rout,
    Fury,
    Frost,
    Storm,
    Shatter,
    Star,
    Fox,
    Fang,
}

#[derive(Clone, Copy, Default)]
#[repr(C)]
struct Spark {
    kind: Effect,
    x: i32,
    target: i32,
    damage: i32,
    id: i32,
}

// Read-only C layout in sim.ts. Only integers, including the event discriminant.
#[repr(C)]
struct Run {
    tick: i32,
    stage: i32,
    travel: i32,
    distance: i32,
    kills: i32,
    hp: i32,
    max_hp: i32,
    level: i32,
    xp: i32,
    goal: i32,
    shield: i32,
    dash: i32,
    swing: i32,
    combo: i32,
    bank: i32,
    cooldown: [i32; 4],
    duration: [i32; 4],
    choices: [i32; 3],
    ranks: [i32; 9],
    boss_id: i32,
    rule: i32,
    second_rule: i32,
    charge: i32,
    fury: i32,
    frost: i32,
    storm: i32,
    fox_slot: i32,
    fox_ticks: i32,
    fox_combo: i32,
    fox_form: i32,
    fox_age: i32,
    fox_tails: i32,
    foes: [Foe; PACK],
    count: i32,
    events: [Spark; 128],
    outcomes: i32,
    core_cast: i32,
    // Ticks until the hero recovers from a misjudged skill.
    rattled: i32,
    // The most recent core skill, which the Twin Mask answers.
    last_skill: i32,
    // Ticks in which a new Bloom still reflects a keeper's strike.
    guard: i32,
    // Ticks in which a timely Tide still meets a keeper's strike.
    brace: i32,
    // Ticks since the killing blow.
    fallen: i32,
    // Ticks of extra pace left on the road, or of stumbling if negative.
    stride: i32,
    // The keeper's next strike and the core slot (from one) that answers it.
    // Zero while a warning is already up.
    omen: i32,
    omen_answer: i32,
    // How the player spent this lull, one bit for each core slot.
    edge: i32,
    // Ticks before the keeper may strike again.
    rest: i32,
    // The core slots, one bit each, that would call for themselves if spent
    // now. Some keepers answer the last skill thrown.
    calls: i32,
    // Ticks until the finishing cut lands on a beaten keeper.
    doom: i32,
    // Which strike was foreseen, its stance and its tempo.
    fore: [i32; 3],
    primer: i32,
    primer_tick: i32,
    surge_refund: i32,
    refunds: [[i32; 4]; SURGE_IMPACT],
    rng: u32,
    serial: i32,
    spawn: i32,
    boss: bool,
    ember: i32,
    ko: i32,
    last_pack: usize,
    talents: i32,
    dodge_reward: bool,
    dash_refunded: bool,
    charge_pool: i32,
    kills_this_tick: i32,
    crit_this_tick: bool,
    ambush: i32,
    formations: [i32; 3],
    order_rng: u32,
    next_formation: usize,
    previous_formation: i32,
    wounds: [i32; 16],
    deck: [i32; 9],
    twist_rng: u32,
    borrowed: i32,
    fox_hits: [i32; PACK],
    fox_power: i32,
    bloom_reward: bool,
    trial: bool,
    // How the current strike was met: 1 slipped, 2 stood against.
    nerve: i32,
    // When a core skill last fired.
    acted: i32,
    bold: bool,
}

impl Run {
    fn new(seed: u32, talents: i32) -> Self {
        let mut g = Self {
            tick: 0,
            stage: 1,
            travel: 0,
            distance: 0,
            kills: 0,
            hp: 240,
            max_hp: 240,
            level: 1,
            xp: 0,
            goal: 16,
            shield: 0,
            dash: 0,
            swing: 0,
            combo: 0,
            bank: 0,
            cooldown: [0; 4],
            duration: COOLDOWNS,
            choices: [-1; 3],
            ranks: [0; 9],
            boss_id: 0,
            rule: 0,
            second_rule: 0,
            charge: 0,
            fury: 0,
            frost: 0,
            storm: 0,
            fox_slot: -1,
            fox_ticks: 0,
            fox_combo: 0,
            fox_form: -1,
            fox_age: 0,
            fox_tails: 0,
            fox_hits: [0; PACK],
            fox_power: 0,
            bloom_reward: false,
            trial: false,
            foes: [Foe::default(); PACK],
            count: 0,
            events: [Spark::default(); 128],
            outcomes: 0,
            core_cast: -1,
            rattled: 0,
            last_skill: 0,
            guard: 0,
            brace: 0,
            fallen: 0,
            stride: 0,
            omen: 0,
            omen_answer: 0,
            edge: 0,
            rest: 0,
            calls: 0,
            doom: 0,
            fore: [-1; 3],
            nerve: 0,
            acted: -99,
            bold: false,
            primer: -1,
            primer_tick: 0,
            surge_refund: 11,
            refunds: [[0; 4]; SURGE_IMPACT],
            rng: seed.max(1),
            serial: 0,
            spawn: 24,
            boss: false,
            ember: 0,
            ko: 0,
            last_pack: 0,
            dodge_reward: false,
            dash_refunded: false,
            charge_pool: 24,
            kills_this_tick: 0,
            crit_this_tick: false,
            ambush: 183 + (seed % 42) as i32,
            formations: [HOWL, WALL, BARRAGE],
            order_rng: seed.wrapping_mul(0x9e37_79b9).max(1),
            next_formation: 0,
            previous_formation: 0,
            wounds: [0; 16],
            deck: [0, 1, 2, 3, 4, 5, 6, 7, 8],
            twist_rng: (seed ^ 0x7ae0_fae5).max(1),
            borrowed: 0,
            talents,
        };
        g.update_durations();
        for (kind, x) in [(IMP, 250), (BAT, 378), (WOLF, 470), (IMP, 612)] {
            g.add(kind, x);
        }
        g
    }
    fn duel(keeper: i32) -> Self {
        let id = keeper.clamp(0, 8);
        let mut g = Self::new(0xa51e_0415 + id as u32, 0);
        g.trial = true;
        g.foes.fill(Foe::default());
        g.stage = id + 1;
        g.boss_id = id;
        g.level = 1 + id;
        g.max_hp = 124 + id * 24;
        g.hp = g.max_hp;
        g.travel = GATE - APPROACH;
        g.charge = 100;
        g
    }
    fn roll(rng: &mut u32, n: i32) -> i32 {
        *rng ^= *rng << 13;
        *rng ^= *rng >> 17;
        *rng ^= *rng << 5;
        (*rng % n as u32) as i32
    }
    fn rand(&mut self, n: i32) -> i32 {
        Self::roll(&mut self.rng, n)
    }
    fn emit(&mut self, kind: Effect, foe: Foe, damage: i32) {
        if self.count as usize >= self.events.len() {
            return;
        }
        self.events[self.count as usize] = Spark {
            kind,
            x: foe.x,
            target: foe.kind,
            damage,
            id: foe.id,
        };
        self.count += 1;
    }
    fn talent(&self, i: u32) -> i32 {
        (self.talents >> i) & 1
    }

    fn region(&self) -> usize {
        ((self.stage - 1) % 3) as usize
    }

    fn rule(&self, rule: i32) -> bool {
        self.rule == rule || self.second_rule == rule
    }

    // Each nine-gate act draws every keeper once. Reading from an independent
    // stream keeps the route fixed for a seed even if a player changes builds.
    fn route(&mut self) {
        let slot = ((self.stage - 1) % 9) as usize;
        if self.stage > 9 {
            if slot == 0 {
                for n in (1..self.deck.len()).rev() {
                    let i = Self::roll(&mut self.twist_rng, n as i32 + 1) as usize;
                    self.deck.swap(i, n);
                }
                if self.deck[0] == self.boss_id {
                    self.deck.swap(0, 1);
                }
            }
            let mut next = 1 + Self::roll(&mut self.twist_rng, 4);
            if next >= self.rule && self.rule != 0 {
                next += 1;
            }
            if self.rule == 0 {
                next = 1 + Self::roll(&mut self.twist_rng, 5);
            }
            self.rule = next;
            if self.stage >= 37 {
                self.second_rule = 1 + (next + Self::roll(&mut self.twist_rng, 4)) % 5;
            }
        }
        self.boss_id = self.deck[slot];
        self.borrowed = (self.boss_id + 1 + Self::roll(&mut self.twist_rng, 8)) % 9;
    }

    fn add(&mut self, kind: i32, x: i32) -> usize {
        let Some(i) = self.foes.iter().position(|e| e.hp <= 0) else {
            return PACK;
        };
        self.serial += 1;
        // After eight complete acts, elite enemies outpace the linear
        // growth in blade and spell ranks. Keep their windups readable.
        let n = (self.stage - 1).min(500);
        let n = n + (n - 72).max(0) * 3 / 4;
        let hp = if kind == LORD {
            // Divisible by three: the health meter has three visible seals.
            3 * (150 + 27 * n + 3 * n * n)
        } else {
            [0, 30, 42, 26, 93, 59, 0, 44, 74, 52][kind as usize] * (100 + 16 * n + 6 * n * n) / 100
        };
        self.foes[i] = Foe {
            id: self.serial,
            kind,
            x,
            hp,
            max_hp: hp,
            shot: -1,
            ..Foe::default()
        };
        i
    }
    // The two lanes use different formations. Staggering the starts makes
    // reach, travel speed and the order of encounters matter at each bend.
    fn pack(&mut self) {
        let deck = [
            [0, 1, 2, 4, 6, 8, 9, 11],
            [3, 5, 0, 2, 7, 6, 10, 11],
            [4, 1, 5, 7, 8, 6, 9, 10],
        ][self.region()];
        let mut choice = self.rand(8) as usize;
        if self.last_pack == deck[choice] {
            choice = (choice + 1) % 8;
        }
        self.last_pack = deck[choice];
        // Introduce one new threat per road, then draw from the mixed deck.
        if self.stage >= 4 && self.rand(10) < (self.stage + 2).min(8) {
            self.last_pack = 12 + self.rand(((self.stage - 3) * 2).min(8)) as usize;
        }
        let group: &[i32] = match self.last_pack {
            0 => &[IMP, WOLF, IMP, BAT],
            1 => &[WOLF, BAT, WOLF],
            2 => &[BAT, IMP, OGRE, BAT],
            3 => &[MONK, BAT, IMP],
            4 => &[OGRE, IMP, IMP],
            5 => &[BAT, BAT, WOLF, MONK],
            6 => &[IMP, IMP, BAT, IMP, WOLF, BAT],
            7 => &[MONK, OGRE, WOLF, BAT],
            8 => &[WOLF, BAT, OGRE, BAT, IMP],
            9 => &[WOLF, IMP, WOLF, IMP],
            10 => &[BAT, MONK, IMP, BAT, WOLF],
            11 => &[IMP, BAT, IMP, IMP],
            12 => &[ARCHER, BAT, WOLF, IMP],
            13 => &[BAT, ARCHER, BAT, ARCHER],
            14 => &[KNIGHT, IMP, MONK],
            15 => &[WOLF, KNIGHT, BAT, ARCHER],
            16 => &[WITCH, WOLF, WOLF, BAT],
            17 => &[IMP, WITCH, OGRE, BAT],
            18 => &[KNIGHT, WITCH, ARCHER],
            _ => &[WITCH, MONK, IMP, ARCHER, WOLF],
        };
        let mut x = 683;
        for &kind in group {
            self.add(kind, x);
            x += match kind {
                OGRE | KNIGHT => 175 + self.rand(60),
                BAT => 48 + self.rand(56),
                _ => 82 + self.rand(83),
            };
        }
        // Gradually open up second lanes, rather than adding a new enemy
        // to every formation at the start of an entire circuit.
        if self.rand(10) < (self.stage - 1).min(8) && group.len() <= 4 {
            self.add(if self.region() == 0 { WOLF } else { BAT }, x);
            x += 131;
        }
        if self.rand(12) < (self.stage - 2).min(8) {
            self.add(if self.region() == 1 { MONK } else { OGRE }, x);
        }
        if self.stage >= 64 {
            // Elite packs cover their advance with a second lane. Alternating
            // a fast wolf and a delayed sniper offsets their impact windows.
            self.add(if self.serial % 2 == 0 { WOLF } else { ARCHER }, x + 151);
            // A second escort arrives behind the first. Alternate the
            // delayed hex and a charging knight instead of stacking shots.
            if self.stage >= 73 && (self.stage >= 82 || self.last_pack % 2 == 0) {
                self.add(
                    if self.last_pack % 2 == 0 {
                        WITCH
                    } else {
                        KNIGHT
                    },
                    x + 342,
                );
            }
        } else if self.stage >= 37 && self.last_pack % 3 == 0 {
            let rear = if self.stage >= 55 { WITCH } else { ARCHER };
            self.add(rear, x + 158);
        }
        self.spawn = 53 - self.stage.min(30) + self.rand(22) + (group.len() as i32 - 3) * 8;
        if self.stage >= 4 {
            self.spawn = (self.spawn - 21).max(30);
        }
        if self.stage >= 55 && group.len() >= 4 {
            // Compress the long gaps after large waves, preserving the
            // separate breathing room before each captain and gate entrance.
            self.spawn -= ((self.stage - 54) / 3).min(14);
        }
    }

    // Keep the tutorial order on the first road. On subsequent roads use
    // an independent stream so critical hits and pack rolls don't select
    // the next captain. A short or extra-long road can end on any captain.
    fn shuffle_formations(&mut self) {
        let previous = self.formations;
        loop {
            let first = Self::roll(&mut self.order_rng, 3);
            let step = 1 + Self::roll(&mut self.order_rng, 2);
            let mut order = [
                HOWL + first,
                HOWL + (first + step) % 3,
                HOWL + (first + 2 * step) % 3,
            ];
            // Later roads introduce two linked spell formations. Sample
            // three different encounters without repeating at a boundary.
            if self.stage >= 5 {
                let mut pool = [HOWL, WALL, BARRAGE, CROSSFIRE, RITUAL];
                let n = if self.stage < 7 { 4 } else { 5 };
                for (i, slot) in order.iter_mut().enumerate() {
                    let at = i + Self::roll(&mut self.order_rng, n - i as i32) as usize;
                    pool.swap(i, at);
                    *slot = pool[i];
                }
            }
            if order[0] != self.previous_formation && order != previous {
                self.formations = order;
                self.next_formation = 0;
                break;
            }
        }
    }

    // One captain leads a single shared windup. The whole line recovers
    // together, and all survivors resume their individual attack patterns.
    fn formation(&mut self) {
        let attack = self.formations[self.next_formation];
        self.previous_formation = attack;
        self.next_formation = (self.next_formation + 1) % self.formations.len();
        let kinds = match attack {
            CROSSFIRE => [ARCHER, BAT, ARCHER, BAT],
            RITUAL => [WITCH, KNIGHT, WITCH, KNIGHT],
            HOWL if self.stage >= 4 => [WOLF, WOLF, BAT, ARCHER],
            WALL if self.stage >= 6 => [OGRE, KNIGHT, WITCH, ARCHER],
            BARRAGE if self.stage >= 6 => [MONK, ARCHER, MONK, WITCH],
            HOWL => [WOLF, WOLF, WOLF, WOLF],
            WALL => [OGRE, IMP, BAT, IMP],
            _ => [MONK, IMP, MONK, IMP],
        };
        let leader = self.serial + 1;
        let windup = 39 + self.rand(10) - (self.stage / 5).min(8);
        for (slot, kind) in kinds.into_iter().enumerate() {
            let i = self.add(kind, 690 + slot as i32 * 96);
            let e = &mut self.foes[i];
            e.leader = leader;
            e.slot = slot as i32;
            e.sequence = -23;
            e.attack = attack;
            e.windup = windup;
        }
        self.ambush = 255 + self.rand(67);
        self.spawn = 55 + self.rand(13);
        if self.stage >= 4 {
            // A separate attacker follows the captain. Routing the line
            // leaves the escort's own tell intact for a second counter.
            self.ambush = 136 - (self.stage - 4).min(34) + self.rand(28);
            self.spawn = 30;
            let escort = match attack {
                HOWL | WALL => ARCHER,
                CROSSFIRE | BARRAGE => WOLF,
                _ => OGRE,
            };
            self.add(escort, 825);
            if self.stage >= 10 {
                self.add(if escort == ARCHER { KNIGHT } else { WITCH }, 1040);
            }
        }
    }

    fn lineup(e: &mut Foe) {
        let x = match e.attack {
            HOWL => [305, 414, 525, 638],
            WALL => [270, 425, 515, 604],
            _ => [282, 392, 499, 606],
        }[e.slot as usize];
        if e.sequence < 0 {
            e.x += (x - e.x) / -e.sequence;
            e.sequence += 1;
            if e.sequence == 0 {
                e.tell = e.windup;
            }
            return;
        }
        if e.sequence > 0 {
            if e.attack == WALL && e.slot == 0 {
                e.x += 30;
            }
            return;
        }
        match e.attack {
            HOWL if e.tell <= 15 => {
                e.x += (150 + e.slot * 95 - e.x) / e.tell;
                e.leap = 4 * (16 - e.tell) * (e.tell - 1) * (42 + e.slot * 10) / 225;
            }
            WALL if e.tell <= 14 => {
                e.x += (x - 76 - e.x) / e.tell;
                if e.slot == 0 {
                    e.leap = 4 * (15 - e.tell) * (e.tell - 1) * 34 / 196;
                }
            }
            CROSSFIRE if e.tell <= 24 => e.shot = e.x * (e.tell - 1) / 24,
            RITUAL if e.tell <= 17 => e.shot = e.x * (e.tell - 1) / 17,
            BARRAGE if e.tell <= 22 => e.shot = e.x * (e.tell - 1) / 22,
            _ => {}
        }
    }

    fn rout(&mut self, captain: Foe, source: Effect) {
        self.emit(source, captain, 0);
        self.emit(Effect::Rout, captain, 0);
        self.flow();
        self.xp += 4;
        self.charge(10);
        // One Torment bounty per scattered line, never per escort.
        if self.stage >= 4 {
            self.outcomes |= TORMENT;
            self.xp += 4;
            self.charge = (self.charge + 4).min(100);
        }
        for e in &mut self.foes {
            if e.hp <= 0 || e.leader != captain.id {
                continue;
            }
            e.tell = 0;
            e.shot = -1;
            e.stun = 14;
            e.sequence = if e.attack == WALL && e.slot == 0 {
                12
            } else {
                3 + 3 * e.slot
            };
        }
    }

    fn resolve_line(&mut self, lead: Foe) {
        if lead.attack == BARRAGE && self.shield > 0 {
            self.emit(Effect::Hit, lead, 0);
            self.rout(lead, Effect::Reflect);
            self.reflection();
            return;
        }
        if lead.attack == HOWL && self.dash > 0 {
            self.reward_dodge(lead);
            self.rout(lead, Effect::Dash);
            return;
        }
        // A failed maneuver still leaves the entire line exposed to the
        // runner's automatic counter, rather than pinning them to the hero.
        for e in &mut self.foes {
            if e.leader != lead.id {
                continue;
            }
            e.tell = 0;
            e.shot = -1;
            e.open = 28;
            e.leader = 0;
            e.sequence = 0;
        }
        let base = match lead.attack {
            HOWL => 42,
            WALL => 48,
            _ => 44,
        };
        let counter = self.take_hit(lead, base);
        if self.stage >= 28 && self.dash == 0 && self.shield == 0 {
            // A missed late ambush signals the rear guard. Countering the
            // captain or avoiding impact denies this reinforcement.
            let rear = match lead.attack {
                HOWL => ARCHER,
                WALL => KNIGHT,
                BARRAGE => WITCH,
                CROSSFIRE => WOLF,
                _ => MONK,
            };
            self.add(rear, 687);
        }
        if lead.attack == RITUAL {
            self.add(WITCH, 704);
            self.add(WOLF, 824);
        }
        if counter == 1 {
            self.reward_dodge(lead);
        }
    }

    fn banish(&mut self) {
        for i in 0..PACK {
            let mut escort = self.foes[i];
            if escort.hp > 0 && escort.kind == LORD {
                continue;
            }
            if escort.hp > 0 {
                escort.kind = -escort.kind;
                self.emit(Effect::Banish, escort, 0);
            }
            self.foes[i] = Foe::default();
        }
    }

    fn march(&mut self) {
        // A gate fight changes the camera pace but never pins the runner.
        let speed = if self.dash > 0 {
            20
        } else if self.boss {
            3
        } else if self.stride > 0 {
            11
        } else if self.stride < 0 {
            4
        } else {
            7
        };
        self.distance += speed;
        self.travel = (self.travel + speed).min(GATE);
        if self.ko > 0 {
            // Hold the arena for the victory flourish. A trial never
            // advances to another road or grants a gate heal.
            if self.trial {
                return;
            }
            self.ko -= 1;
            if self.ko == 0 {
                self.stage += 1;
                self.route();
                self.shuffle_formations();
                self.travel = 0;
                self.boss = false;
                self.heal(self.max_hp / 4);
                self.emit(Effect::Gate, Foe::default(), 0);
                self.ambush = if self.stage >= 4 {
                    77 + self.rand(24)
                } else {
                    168 + self.rand(58)
                };
                self.spawn = 8;
            }
            return;
        }
        // Even with a full dash, allow enough time for the banish effect
        // to finish before revealing the keeper against an empty road.
        if !self.boss && self.travel >= GATE - 250 && self.foes.iter().any(|f| f.hp > 0) {
            self.banish();
        }
        let free = self.foes.iter().filter(|e| e.hp <= 0).count();
        // Nobody within reach and no warning up: the road owes a new threat.
        let quiet = !self
            .foes
            .iter()
            .any(|e| e.hp > 0 && (e.x <= NEARBY || e.tell > 0));
        if self.travel == GATE && !self.boss && free > 0 {
            self.add(LORD, 675);
            self.boss = true;
            self.rest = REST;
            self.edge = 0;
            self.fore = [-1; 3];
        }
        if !self.boss {
            let pace = if self.stride > 0 { 2 } else { 1 };
            self.spawn -= pace;
            self.ambush -= pace;
            let waiting = self.foes.iter().filter(|e| e.hp > 0).count();
            if quiet && waiting < 2 {
                // One breath, then the next captain steps forward, or else
                // the next pack.
                if self.ambush <= 60 {
                    self.ambush = self.ambush.min(BREATH);
                } else {
                    self.spawn = self.spawn.min(BREATH);
                }
            }
            let reserve = if self.stage >= 10 {
                6
            } else if self.stage >= 4 {
                5
            } else {
                4
            };
            if self.ambush <= 0
                && self.travel < GATE - 1220
                && free >= reserve
                && !self.foes.iter().any(|f| f.hp > 0 && f.leader > 0)
            {
                self.formation();
            } else if (self.ambush > (if self.stage >= 4 { 30 } else { 60 })
                || self.travel >= GATE - 1220)
                && self.travel < GATE - 600
                && free >= 8
                && self.spawn <= 0
            {
                self.pack();
            }
        }
        let rain = self.rule(DOWNPOUR);
        // Nothing to spend but the skill the next strike calls for.
        let idle = (0..3).all(|i| self.cooldown[i] > 0 || self.omen_answer == i as i32 + 1);
        for i in 0..PACK {
            let f = self.foes[i];
            if f.hp <= 0 {
                continue;
            }
            let e = &mut self.foes[i];
            e.soaked = if rain && self.tick % 180 == 0 {
                e.soaked.max(105)
            } else {
                (e.soaked - 1).max(0)
            };
            e.flash = (e.flash - 1).max(0);
            if self.frost > 0 && e.x <= 665 && (e.leader == 0 || e.sequence == 0) {
                continue;
            }
            if e.stun > 0 {
                e.stun -= 1;
            }
            if e.leader > 0 {
                Self::lineup(e);
                if e.sequence > 0 {
                    e.sequence -= 1;
                    if e.sequence == 0 {
                        self.hit(i, Effect::Rout, f.hp);
                    }
                }
                continue;
            }
            if e.open > 0 {
                // A long wound closes sooner when no skill is left to use on it.
                let spare = idle && f.kind == LORD && f.open > 14;
                e.open -= if spare { 3 } else { 1 };
                e.leap = (e.leap - 14).max(0);
                if e.open == 0 {
                    e.retreat = if f.kind == LORD { 8 } else { 11 };
                    if f.kind == LORD {
                        self.rest = PAUSE;
                    }
                    e.sequence += 1;
                }
                continue;
            }
            if e.stun > 0 {
                // Move the staggered foe out smoothly over the first few frames.
                if e.stun > 15 {
                    e.x = (e.x + 8).min(675);
                }
                continue;
            }
            if e.retreat > 0 {
                e.retreat -= 1;
                e.x = (e.x + if e.kind == LORD { 17 } else { 13 }).min(610);
                continue;
            }
            if e.tell > 0 {
                Self::trajectory(e);
                continue;
            }

            let air = matches!(f.kind, BAT | MONK | WITCH);
            let pace = [0, 3, 8, 5, 2, 3, 15, 4, 3, 6][f.kind as usize]
                + if rain { 4 } else { 0 }
                + (self.stage / 4).min(3);
            let near = [0, 162, 297, 243, 350, 409, 478, 508, 316, 440][f.kind as usize];
            let advance = if f.soaked > 0 {
                (pace + speed) / 2
            } else {
                pace + speed
            };
            // On an empty road the next pack comes at a run.
            let advance = if quiet && f.kind != LORD {
                advance * 8 / 5
            } else {
                advance
            };
            let mut x = if f.kind == LORD && f.x < near {
                // Still backing out to its own distance.
                (f.x + 17).min(near)
            } else {
                (f.x - advance).max(near)
            };
            if f.kind != LORD {
                for other in &self.foes {
                    if other.hp <= 0 || (other.x, other.id) >= (f.x, f.id) || other.kind == LORD {
                        continue;
                    }
                    if matches!(other.kind, BAT | MONK | WITCH) == air {
                        let gap = if other.kind >= OGRE { 154 } else { 109 };
                        x = x.max((other.x + gap).min(f.x));
                    }
                }
            }
            self.foes[i].x = x;
            // Escorts wait their turn. They never open an attack on top of
            // the keeper's warning, so each threat gets its own answer. Early
            // roads give a captain the same courtesy. Later ones overlap.
            let early = self.stage <= 3;
            let duelling = f.kind != LORD
                && self.foes.iter().any(|e| {
                    e.hp > 0 && e.tell > 0 && (e.kind == LORD || (early && e.leader > 0))
                });
            if f.kind == LORD && self.rest > 0 {
                // With every skill spent there is nothing to weigh, so the
                // next warning comes sooner if Dash answers it and will be back.
                let hurry = idle && self.omen_answer == 1 && self.cooldown[0] < 20;
                self.rest = (self.rest - if hurry { 3 } else { 1 }).max(0);
                continue;
            }
            if x == near && !duelling {
                self.prepare(i);
            }
        }
    }

    // Keepers own three stances. After act one, their opener rotates and
    // changes with the seal. Later a rival lends its signature to seal two.
    const MOVES: [[i32; 3]; 9] = [
        [SLAM, WAVE, RUSH],
        [ORB, RAIN, VOLLEY],
        [RUSH, WAVE, FEINT],
        [ROOTS, VOLLEY, SLAM],
        [BLINK, WAVE, FEINT],
        [TOLL, SLAM, RAIN],
        [BLIZZARD, RAIN, ORB],
        [MIRROR, FEINT, RUSH],
        [ECLIPSE, RUSH, SLAM],
    ];

    /// Settle the stance and tempo of the coming strike once, ahead of time.
    fn foresee(&mut self, f: Foe) {
        let strike = f.sequence + i32::from(f.open > 0);
        if self.fore[0] == strike {
            return;
        }
        let act = (self.stage - 1) / 9;
        // The first three strikes introduce the stances in order. From then
        // on the keeper mixes them, never the same strike twice running.
        let mut phase = (strike + act + if act > 0 { self.rule } else { 0 }) % 3;
        let mut tempo = 0;
        if strike >= 3 {
            phase = self.rand(3);
            if Self::MOVES[self.boss_id as usize][phase as usize] == f.attack {
                phase = (phase + 1 + self.rand(2)) % 3;
            }
            // Held and hurried strikes. Rhythm alone no longer answers them.
            tempo = [-12, -8, -2, 6][self.rand(4) as usize];
        }
        self.fore = [strike, phase, tempo];
    }

    /// The strike a foreseen stance becomes. Some follow the last skill.
    fn stance(&self, f: Foe, last: i32) -> i32 {
        let [strike, phase, _] = self.fore;
        let seal = 2 - (f.hp - 1) / (f.max_hp / 3);
        let act = (self.stage - 1) / 9;
        let mut attack = Self::MOVES[self.boss_id as usize][phase as usize];
        if self.boss_id == 7 && attack != MIRROR {
            // One borrowed strike follows the runner's last skill directly,
            // the other one step behind.
            let last = (last + if attack == RUSH { 3 } else { 0 }) % 4;
            attack = [RUSH, WAVE, VOLLEY, RAIN][last as usize];
        }
        if act >= 2 && seal == 1 && strike % 2 == 1 {
            attack = Self::MOVES[self.borrowed as usize][0];
        }
        if act >= 5 && seal == 2 && strike % 2 == 0 {
            // The final seal mirrors the most recent core spell. Each
            // response is still telegraphed and can be dodged or parried.
            attack = [BLINK, ROOTS, TOLL, ECLIPSE][last as usize];
        }
        attack
    }

    fn ideal(attack: i32, last: i32) -> i32 {
        if attack == MIRROR {
            [1, 2, 4, 4][last as usize]
        } else {
            Foe::counter_to(attack)
        }
    }

    fn portend(&mut self) {
        (self.omen, self.omen_answer) = (0, 0);
        let keeper = self
            .foes
            .iter()
            .copied()
            .find(|e| e.hp > 0 && e.kind == LORD);
        if let Some(f) = keeper.filter(|e| e.tell == 0) {
            self.foresee(f);
            self.omen = self.stance(f, self.last_skill);
            self.omen_answer = Self::ideal(self.omen, self.last_skill);
            self.calls = (0..4)
                .filter(|&i| Self::ideal(self.stance(f, i), i) == i + 1)
                .fold(0, |bits, i| bits | 1 << i);
            // With no wound to hold and its terms set, a frozen keeper breaks
            // free early. Nobody waits out ice that has nothing left to give.
            if f.open == 0 && self.frost > THAW && self.edge.count_ones() > 1 {
                self.frost = THAW;
                self.rest = self.rest.min(THAW);
            }
        }
    }

    fn keeper_move(&mut self, f: Foe) -> (i32, i32, i32) {
        self.foresee(f);
        let seal = 2 - (f.hp - 1) / (f.max_hp / 3);
        let act = (self.stage - 1) / 9;
        let id = self.boss_id as usize;
        let attack = self.stance(f, self.last_skill);
        if attack == ORB && id == 1 {
            self.add(BAT, 709);
            self.add(BAT, 869);
        }
        if act >= 6 && seal == 2 {
            // A final lantern guard advances behind the boss. Its telegraph
            // gives the runner another chance to parry and refund Bolt.
            self.add(if self.last_skill == 3 { KNIGHT } else { WITCH }, 711);
            if act >= 9 {
                self.add(if id % 2 == 0 { ARCHER } else { WOLF }, 1050);
            }
        }
        if attack == ROOTS {
            self.add(WOLF, 690);
        }
        if attack == MIRROR {
            self.add([WOLF, KNIGHT, ARCHER, WITCH][self.last_skill as usize], 700);
        }
        if (self.stage > 1 && f.sequence % 3 == 1) || (act > 0 && f.sequence % 3 == 2) {
            self.add(
                [WOLF, BAT, MONK, IMP, ARCHER, KNIGHT, WITCH, WOLF, MONK][id],
                740,
            );
            if act > 0 {
                self.add([BAT, IMP, WOLF][self.region()], 876);
            }
        }
        // The right counter still cancels the entire double, including
        // any special consequence of the second attack.
        let mut frames = match attack {
            SLAM => 48,
            ORB => 45,
            BLIZZARD | ROOTS => 47,
            TOLL | RAIN | WAVE | MIRROR => 45,
            FEINT => 44,
            RUSH => 43,
            BLINK => 41,
            VOLLEY => 38,
            _ => 50,
        };
        if id == 7 {
            // The twin changes its mind too often to pose.
            frames -= 5;
        }
        frames += self.fore[2] - if self.edge & PRESS != 0 { 4 } else { 0 }
            + if self.edge & DRENCH != 0 { 8 } else { 0 };
        let ideal = Self::ideal(attack, self.last_skill);
        let double = self.stage > 3 || f.sequence % 3 >= 2 - self.stage / 2;
        let chain = if double || attack == MIRROR { ideal } else { 0 };
        (attack, frames, chain)
    }

    fn prepare(&mut self, i: usize) {
        let f = self.foes[i];
        let (attack, frames, chain) = match f.kind {
            IMP => (SLASH, 17, 0),
            WOLF => (POUNCE, 24, 0),
            BAT => (POUNCE, 19, 0),
            OGRE => (SLAM, 33, 0),
            MONK => (ORB, 35, 0),
            ARCHER => (SNIPE, 39, 0),
            KNIGHT => (BRACE, 35, 0),
            WITCH => (HEX, 42, 0),
            _ => self.keeper_move(f),
        };
        let haste = if f.kind == LORD {
            (self.stage / 2).min(7)
        } else {
            ((self.stage - 1) / 3).min(6)
        } + if self.rule(HUNT) { 4 } else { 0 };
        // The first road gives new players a little longer to look.
        let grace = if self.stage == 1 && f.kind != LORD { 6 } else { 0 };
        let e = &mut self.foes[i];
        e.chain = chain;
        e.attack = attack;
        e.windup = (frames + grace - haste).max(if e.kind == LORD { 27 } else { 14 });
        e.tell = e.windup;
    }

    fn trajectory(e: &mut Foe) {
        // Skyfall targets the road over the runner. Feint closes, checks
        // short of sword range, then lunges on the true warning.
        if matches!(e.attack, RAIN | BLIZZARD | ECLIPSE) {
            if e.tell <= 21 {
                e.shot = 0;
            }
            return;
        }
        if e.attack == MIRROR && e.tell > 20 {
            let midpoint = (e.windup + 20) / 2;
            if e.tell > midpoint {
                e.x += (312 - e.x) / (e.tell - midpoint);
            } else {
                e.x += (484 - e.x) / (e.tell - 20);
            }
            return;
        }
        if e.attack == BLINK {
            if e.tell > 9 {
                e.x += (603 - e.x) / (e.tell - 9);
                e.leap = (e.leap + 5).min(82);
            } else {
                e.x += (260 - e.x) / e.tell;
                e.leap -= e.leap / e.tell;
            }
            return;
        }
        if e.attack == FEINT {
            if e.tell > 25 {
                e.x += (306 - e.x) / (e.tell - 25);
            } else if e.tell > 10 {
                e.x += (489 - e.x) / (e.tell - 10);
            } else {
                e.x += (260 - e.x) / e.tell;
            }
            return;
        }
        if e.kind == LORD && matches!(e.attack, SLAM | RUSH) && e.tell > 17 && e.x < 400 {
            // Too close for a run-up, so give ground first.
            e.x += 11;
        }
        let (frames, end) = match e.attack {
            SLAM => (17, if e.kind == LORD { 263 } else { 188 }),
            RUSH => (11, 260),
            POUNCE => (10, 164),
            BRACE => (13, 175),
            SNIPE => (13, 0),
            HEX | TOLL => (23, 0),
            ROOTS => (27, 0),
            MIRROR => (20, 0),
            ORB => (22, 0),
            WAVE => (21, 0),
            VOLLEY => (16, 0),
            _ => return,
        };
        if e.tell > frames {
            return;
        }
        if end == 0 {
            e.shot = e.x * (e.tell - 1) / frames;
        } else {
            e.x -= (e.x - end) / e.tell;
            if matches!(e.attack, SLAM | POUNCE) {
                e.leap = 4
                    * (frames - e.tell + 1)
                    * (e.tell - 1)
                    * if e.attack == SLAM { 79 } else { 33 }
                    / (frames * frames);
            }
        }
    }

    // A different defense prevents the first hit only. The follow-up is
    // always telegraphed and can be stopped by any ready defense.
    fn defend(&mut self, i: usize, counter: i32) {
        let cooldown = self.cooldown;
        let e = &mut self.foes[i];
        if e.kind == ARCHER && e.attack == SNIPE && counter == 0 {
            e.attack = VOLLEY;
            e.shot = -1;
            e.windup = 23;
            e.tell = 23;
            return;
        }
        let chain = e.chain;
        e.chain = 0;
        // A countered keeper is not beaten yet on the later seals. It turns
        // the parry into one more strike, which always needs another skill.
        // A last-moment answer leaves it no strength for that.
        let seal = if e.kind == LORD {
            2 - (e.hp - 1) / (e.max_hp / 3)
        } else {
            0
        };
        let rally = e.kind == LORD
            && counter != 0
            && e.slot == 0
            && self.nerve == 0
            && seal >= [2, 1, 0][((self.stage - 1) / 3).min(2) as usize];
        e.slot = i32::from(rally);
        if rally || (chain != 0 && counter != chain) {
            // The follow-up never shares its counter with the first strike. A
            // keeper takes it from its own stances, whichever comes next.
            let own = (e.kind == LORD && self.boss_id != 7)
                .then(|| {
                    let kit = Self::MOVES[self.boss_id as usize];
                    let at = kit.iter().position(|&m| m == e.attack).unwrap_or(0);
                    let met = Foe::counter_to(e.attack);
                    let fits = |m: &i32| Foe::counter_to(*m) != met;
                    let [a, b] = [1, 2].map(|n| kit[(at + n) % 3]);
                    // Never a strike whose answer is still cooling.
                    let ready = |m: &i32| cooldown[Foe::counter_to(*m) as usize - 1] < 20;
                    [a, b]
                        .into_iter()
                        .find(|m| fits(m) && ready(m))
                        .or_else(|| [a, b].into_iter().find(fits))
                })
                .flatten();
            e.attack = if let Some(own) = own {
                own
            } else {
                match e.attack {
                    RAIN | ROOTS => VOLLEY,
                    ORB | VOLLEY | TOLL => RAIN,
                    BLINK => SLAM,
                    BLIZZARD => ORB,
                    MIRROR => [WAVE, VOLLEY, RAIN, RAIN][self.last_skill as usize],
                    ECLIPSE => BLINK,
                    SLAM | RUSH | FEINT => WAVE,
                    _ => RUSH,
                }
            };
            e.shot = -1;
            e.leap = 0;
            e.windup = 32 - ((self.stage - 4) / 3).clamp(0, 5);
            e.tell = e.windup;
            // Elite keepers break a mismatched guard. The follow-up
            // still has its full windup for a fresh counter.
            if self.stage >= 37 && !rally {
                self.dash = 0;
                self.shield = 0;
            }
            return;
        }
        if self.foes[i].kind == LORD && counter == 0 {
            // A strike that lands gives nothing back. The keeper steps out
            // and presses on with the next stance.
            let e = &mut self.foes[i];
            e.shot = -1;
            e.tell = 0;
            e.retreat = 8;
            e.sequence += 1;
            self.edge = 0;
            self.rest = 0;
            return;
        }
        self.expose(i, counter != 0);
    }

    // The matching counter pays for itself. Half its cooldown comes back,
    // so a player who keeps reading correctly is never out of answers.
    fn clean(&mut self, counter: i32) {
        self.outcomes |= CLEAN;
        self.charge(8);
        if counter != 1 {
            self.refund(counter as usize - 1, 50);
        }
    }

    fn misjudge(&mut self) {
        self.outcomes |= MISREAD;
        self.rattled = REEL;
        self.primer = -1;
    }

    fn expose(&mut self, i: usize, countered: bool) {
        let e = &mut self.foes[i];
        e.shot = -1;
        e.tell = 0;
        e.chain = 0;
        if e.kind == LORD {
            e.slot = 0;
        }
        e.open = if e.kind == LORD {
            if countered {
                50
            } else if matches!(e.attack, RUSH | VOLLEY | BLINK) {
                17
            } else {
                32
            }
        } else if e.kind == MONK {
            18
        } else {
            12
        };
        e.retreat = 0;
    }

    fn heal(&mut self, n: i32) {
        self.hp = (self.hp + n).min(self.max_hp)
    }
    // Taper repeatable percentage heals as the endless waves accelerate.
    // Gate recovery and fixed upgrade rewards always retain their value.
    fn sustain(&mut self, n: i32) {
        let recovery = 100 - ((self.stage - 46) * 2).clamp(0, 93);
        self.heal((n * recovery / 100).max(1));
    }
    fn charge(&mut self, n: i32) {
        // Front-load charge for bursts, then pace sustained area damage.
        // A signature cannot buy its own replacement.
        if self.fury + self.frost + self.storm == 0 {
            let gain = n.min(self.charge_pool).min(100 - self.charge);
            self.charge_pool -= gain;
            self.charge += gain;
        }
    }
    fn hit(&mut self, i: usize, source: Effect, power: i32) {
        let crit = self.rand(100) < 17 + 10 * self.ranks[CRIT];
        let mut damage = power * (95 + self.rand(11)) / 100 * if crit { 2 } else { 1 };
        let iron = self.rule(IRON);
        let last = self.doom == 1 && matches!(source, Effect::Finisher);
        let e = &mut self.foes[i];
        if e.hp <= 0 || (e.kind == LORD && self.doom > 0 && !last) {
            return;
        }
        let pierce = matches!(source, Effect::Fang) && self.fox_tails == 9;
        if !pierce && e.tell > 0 && e.soaked == 0 && e.leader == 0 {
            if e.kind == KNIGHT {
                damage /= 4;
            } else if iron {
                damage /= 2;
            }
        }
        // The guard breaks during recovery. Interrupting early rewards a
        // follow-up, while indiscriminately spending skills chips at armor.
        let mut broken = false;
        let mut beaten = false;
        if e.leader > 0 {
            // A formation holds its guard until its single impact. Chip
            // damage softens the survivors, and the matching spell scatters them.
            if !matches!(source, Effect::Rout) {
                if e.sequence > 0 {
                    return;
                }
                damage = (damage / 5).min(e.hp - 1);
            } else {
                damage = e.hp;
            }
        }
        if e.kind == LORD {
            let half = e.max_hp / 6;
            let floor = e.floor();
            if last {
                damage = e.hp;
            } else if e.open == 0 {
                damage = (damage / 3).min(e.hp - floor - 1);
            } else if e.hp - damage <= floor {
                if floor > 0 {
                    // The wound closes with a swift retreat followed by a
                    // new, telegraphed stance.
                    damage = e.hp - floor;
                    e.open = 0;
                    e.retreat = 10;
                    e.sequence += 1;
                    broken = floor % (2 * half) == 0;
                    self.rest = if broken { REST } else { PAUSE };
                } else {
                    // Beaten. The sword takes what is left.
                    damage = e.hp - (half / 4).min(e.hp);
                    e.hp = e.hp.max(1);
                    e.open = DOOM + 2;
                    e.soaked = 0;
                    beaten = true;
                }
            }
        }
        e.hp -= damage;
        e.flash = 4;
        let mut foe = *e;
        if crit && damage > 0 && !self.crit_this_tick && !matches!(source, Effect::Rout) {
            self.crit_this_tick = true;
            self.charge(2 + self.ranks[CRIT] / 2);
        }
        if foe.hp <= 0 {
            self.kills += 1;
            if !self.trial {
                self.xp += [0, 1, 1, 1, 3, 2, 10, 2, 2, 2][foe.kind as usize];
                if self.stage >= 4 && foe.kind >= OGRE {
                    self.xp += 1 + (self.stage / 10).min(2);
                }
            }
            self.kills_this_tick += 1;
            self.charge(if self.rule(BLOOD) { 10 } else { 5 });
            if self.kills_this_tick == 2 {
                self.charge(5);
            }
            if matches!(source, Effect::Dash) {
                self.refund_dash();
            }
            if self.rule(REVENANTS) && self.kills % 6 == 0 && self.travel < GATE - 705 {
                self.add(WOLF, 700);
            }
            self.heal(self.ranks[SIPHON]);
            if foe.kind == LORD {
                self.ko = 30;
                self.banish();
            }
            foe.kind = -foe.kind;
        }
        self.emit(source, foe, if crit { -damage } else { damage });
        if beaten {
            // The duel ends between the two of them.
            self.doom = DOOM;
            self.banish();
        }
        if broken {
            // A broken seal gives some of its strength back.
            self.sustain(self.max_hp / 4);
            self.charge(10);
            if self.stage >= 28 {
                self.add(
                    [WITCH, KNIGHT, ARCHER]
                        [(self.boss_id + foe.hp / (foe.max_hp / 3)) as usize % 3],
                    754,
                );
            }
            self.emit(Effect::Break, foe, 0);
        }
    }
    /// The finishing cut. The keeper stumbles in and the blade meets it.
    fn execute(&mut self, power: i32) {
        let Some(i) = self.foes.iter().position(|e| e.hp > 0 && e.kind == LORD) else {
            return;
        };
        // The wyrm hangs back behind its own neck, so it falls further in.
        let block = if self.boss_id == 6 { BLOCK - 75 } else { BLOCK };
        let e = &mut self.foes[i];
        e.x -= (e.x - block).max(0) / self.doom;
        e.leap -= e.leap / self.doom;
        if self.doom == 1 {
            self.combo = 3;
            self.swing = 14;
            self.hit(i, Effect::Finisher, power);
        }
        self.doom -= 1;
    }

    fn sword(&mut self, power: i32) {
        if self.doom > 0 {
            return self.execute(power);
        }
        self.swing = (self.swing - 1).max(0);
        if self.swing > 0 || self.dash > 0 {
            return;
        }
        if !self
            .foes
            .iter()
            .any(|e| e.hp > 0 && (e.x <= 215 || e.open > 0 || (self.fury > 0 && e.x <= 665)))
        {
            return;
        }
        self.combo = self.combo % 3 + 1;
        self.swing = 14 - self.ranks[HASTE] - if self.stride > 0 { 4 } else { 0 };
        let finisher = self.combo == 3;
        self.charge(if finisher { 5 + self.ranks[ECHO] } else { 2 });
        let reach = if self.fury > 0 {
            self.swing /= 2;
            self.sustain(self.max_hp / 100);
            665
        } else if finisher {
            336 + 65 * self.ranks[ECHO]
        } else {
            215
        };
        let base = power * (100 + 28 * self.ranks[EDGE]) / 100;
        let power = if finisher {
            base * (155 + 37 * self.ranks[ECHO]) / 100
        } else {
            base
        };
        for i in 0..PACK {
            let e = self.foes[i];
            if e.hp <= 0 {
                continue;
            }
            if e.open > 0 && e.kind == LORD {
                // The automatic counter only opens the wound. Breaking a
                // seal in one opening takes a deliberate punish.
                self.hit(i, Effect::Riposte, power * 5 / 8);
            } else if e.open > 0 && e.x > 215 {
                self.hit(i, Effect::Riposte, power * 5 / 4);
            } else if e.x <= reach {
                self.hit(
                    i,
                    if finisher {
                        Effect::Finisher
                    } else {
                        Effect::Cut
                    },
                    power,
                );
            }
        }
    }

    fn recharge(&mut self, slot: usize, n: i32) {
        self.cooldown[slot] = (self.cooldown[slot] - n).max(0);
        self.trim_window();
    }

    fn trim_window(&mut self) {
        // A refunded skill always regains its ordinary action at zero.
        // Losing a window to an instant refund preserves the streak.
        if self.fox_slot >= 0 {
            self.fox_ticks = self.fox_ticks.min(self.cooldown[self.fox_slot as usize]);
            if self.fox_ticks == 0 {
                self.fox_slot = -1;
            }
        }
    }

    fn offer_fox(&mut self, slot: usize) {
        // Don't move a lit button underneath the player's finger, and
        // award at most one follow-up for a volley of simultaneous hits.
        if self.fox_slot < 0 && self.fox_form < 0 && self.cooldown[slot] >= 8 {
            self.fox_slot = slot as i32;
            self.fox_ticks = FOX_WINDOW.min(self.cooldown[slot]);
        }
    }

    fn refund(&mut self, slot: usize, percent: i32) {
        self.recharge(slot, (self.duration[slot] * percent + 50) / 100);
    }

    fn refund_dash(&mut self) {
        if !self.dash_refunded {
            self.dash_refunded = true;
            self.outcomes |= DASH_RESET;
            self.refund(0, 60);
        }
    }

    // Bloom pays a quarter of its healing on the cast. The rest comes when it
    // stops a hit, so a well-timed guard is worth four idle ones.
    fn bloom_heal(&self) -> i32 {
        self.max_hp * (40 + 15 * self.talent(10)) / if self.rule(BLOOD) { 800 } else { 400 }
    }

    fn reflection(&mut self) {
        if self.bloom_reward {
            self.bloom_reward = false;
            self.outcomes |= BLOSSOM;
            self.sustain(3 * self.bloom_heal());
            if self.fury + self.frost + self.storm == 0 {
                self.charge = (self.charge + 18).min(100);
            }
            for slot in 0..3 {
                self.refund(slot, 35);
            }
            self.offer_fox(3);
            if self.guard > 0 {
                self.flow();
            }
        }
    }

    // A right answer on the road puts the runner in stride. The next pack
    // arrives sooner, the blade falls faster and the gate gets closer.
    fn flow(&mut self) {
        if !self.boss && self.ko == 0 && self.stride < STRIDE {
            self.stride = STRIDE;
            self.xp += 2;
        }
    }

    fn fox_input(&mut self, skill: usize, power: i32) {
        if self.fox_ticks == 0 {
            return;
        }
        if skill != FOX_CAST {
            self.fox_ticks -= 1;
            if self.fox_ticks == 0 {
                self.fox_combo = 0;
                self.fox_slot = -1;
            }
            return;
        }
        self.fox_form = self.fox_slot;
        self.fox_slot = -1;
        self.fox_ticks = 0;
        self.fox_combo = (self.fox_combo + 1) % 3;
        self.fox_tails = if self.fox_combo == 0 { 9 } else { 1 };
        self.fox_hits.fill(0);
        if self.fox_tails == 9 {
            self.charge(5);
        }
        // All three builds can strengthen the fox. Keep a ceiling on the
        // bonus so dozens of late perk ranks don't trivialize every pack.
        let strength = 100
            + 14 * self.ranks[EDGE].min(9)
            + 20 * self.ranks[ELEMENTS].min(9)
            + 10 * self.ranks[EMBER].min(9);
        let bonus = match self.fox_form {
            0 => {
                let pack = self.foes.iter().filter(|e| e.hp > 0 && e.x <= 700).count();
                150 + 25 * (pack as i32).min(5)
            }
            3 => {
                self.shield = (self.shield + 12).min(60 + 30 * self.talent(3));
                125
            }
            _ => 150,
        };
        self.fox_power =
            power * strength * bonus / 10_000 * if self.fox_tails == 9 { 2 } else { 1 };
        self.emit(
            Effect::Fox,
            Foe {
                x: self.fox_tails,
                ..Foe::default()
            },
            self.fox_form,
        );
    }

    fn hunt(&mut self) {
        if self.fox_form < 0 {
            return;
        }
        self.fox_age += 1;
        if self.fox_age > 17 {
            // Deep in the hunt, Nine Tails draws a pursuer from beyond
            // the lane. Leave the approach to each gate and the KO clear.
            if self.fox_tails == 9
                && self.stage >= 46
                && self.ko == 0
                && (self.boss || self.travel < GATE - 705)
            {
                self.add([KNIGHT, ARCHER, WOLF, WITCH][self.fox_form as usize], 715);
                if self.stage >= 73 {
                    self.add([WITCH, WOLF, ARCHER, KNIGHT][self.fox_form as usize], 929);
                }
            }
            self.fox_form = -1;
            self.fox_age = 0;
            self.fox_tails = 0;
            return;
        }
        // Resolve actual contacts on the moving front. A new enemy may
        // reuse a defeated enemy's array slot during this same dash.
        let edge = (self.fox_age - 4) * 700 / 13;
        for i in 0..PACK {
            let f = self.foes[i];
            if f.hp <= 0 || f.x > edge || self.fox_hits[i] == f.id || (f.leader != 0 && f.tell == 0)
            {
                continue;
            }
            self.fox_hits[i] = f.id;
            if self.fox_form == 1 {
                if f.tell > 0
                    && f.kind != LORD
                    && f.leader == 0
                    && (f.soaked > 0 || self.fox_tails == 9)
                {
                    self.expose(i, true);
                }
                self.foes[i].soaked = f.soaked.max(90);
            }
            let surge = self.fox_form == 2 && f.soaked > 0;
            self.hit(i, Effect::Fang, self.fox_power * if surge { 2 } else { 1 });
        }
    }

    // A guarded seal may be chipped down to one point. Don't burn a
    // targeted spell on its last point unless Tide can expose it.
    fn targetable(e: &Foe, skill: usize) -> bool {
        e.hp > 0
            && e.x <= 665
            && (e.leader == 0 || e.tell > 0)
            && (e.kind != LORD
                || e.open > 0
                || e.hp != e.floor() + 1
                || (skill == 1 && e.tell > 0)
                || (skill == 2 && e.tell > COUNTER && e.soaked > 0)
                || skill == 0)
    }
    fn signature(&mut self, skill: usize) {
        if self.charge < 100 || self.fury + self.frost + self.storm > 0 {
            return;
        }
        self.charge = 0;
        let fx = match skill {
            4 => {
                self.fury = 150;
                self.swing = 0;
                Effect::Fury
            }
            5 => {
                self.frost = 90;
                Effect::Frost
            }
            _ => {
                self.storm = 120;
                Effect::Storm
            }
        };
        self.emit(fx, Foe::default(), 0);
        for i in 0..PACK {
            let f = self.foes[i];
            if f.hp <= 0 || f.tell == 0 {
                continue;
            }
            if f.id == f.leader && f.attack == RITUAL {
                self.rout(f, Effect::Parry);
            }
            if skill == 5 && f.kind == LORD {
                self.expose(i, true);
            }
        }
    }

    fn pulse(&mut self, power: i32) {
        if self.frost > 0 {
            // A shatter spends the existing soak, so the player can create a
            // second one with Tide. Frozen dry foes keep their original tell.
            for i in 0..PACK {
                let e = self.foes[i];
                if e.soaked > 0 && e.leader == 0 && Self::targetable(&e, 2) {
                    self.hit(i, Effect::Shatter, power * 8);
                    self.foes[i].soaked = 0;
                }
            }
        }
        if self.storm > 0 && self.storm % 15 == 0 {
            // Every other pulse wets two nearby targets before the strike.
            if self.storm % 30 == 0 {
                for _ in 0..2 {
                    if let Some(e) = self
                        .foes
                        .iter_mut()
                        .filter(|e| Self::targetable(e, 2) && e.soaked == 0)
                        .min_by_key(|e| e.x)
                    {
                        e.soaked = 68;
                    }
                }
            }
            let primary = self
                .foes
                .iter()
                .filter(|e| Self::targetable(e, 2))
                .max_by_key(|e| e.hp)
                .map(|e| e.id);
            for i in 0..PACK {
                let e = self.foes[i];
                if Self::targetable(&e, 2) && (Some(e.id) == primary || e.soaked > 0) {
                    let strike = power * if Some(e.id) == primary { 3 } else { 2 };
                    // Soaking an advancing line lets lightning keep pace
                    // with the stronger escorts beyond the eighth act.
                    let bonus = if e.soaked > 0 {
                        (self.stage - 72).clamp(0, 50)
                    } else {
                        0
                    };
                    self.hit(i, Effect::Star, strike * (100 + bonus) / 100);
                }
            }
        }
    }

    fn resonate(&mut self, power: i32) {
        let slot = self.core_cast;
        if slot < 0 || self.rattled > 0 {
            return;
        }
        // An instant reset and recast must not inherit a pending refund.
        for pending in &mut self.refunds {
            pending[slot as usize] = 0;
        }
        if self.primer < 0 || slot == self.primer || self.tick - self.primer_tick > RESONANCE_WINDOW
        {
            self.primer = slot;
            self.primer_tick = self.tick;
            return;
        }
        self.primer = -1;
        self.outcomes |= RESONANCE;
        self.charge = (self.charge + 6).min(100);
        // Alternate whole ticks for 0.35 s at 30 Hz, on pulse contact.
        for i in 0..4 {
            if self.cooldown[i] > 0 {
                self.refunds[self.tick as usize % SURGE_IMPACT][i] = self.surge_refund;
            }
        }
        self.surge_refund = 21 - self.surge_refund;
        // Reuse the elemental impact art without consuming Tide's soak.
        for i in 0..PACK {
            let e = &self.foes[i];
            if Self::targetable(e, 2) && (e.kind != LORD || e.open > 0) {
                self.hit(i, Effect::Shatter, power);
            }
        }
    }

    fn cast(&mut self, skill: usize, power: i32) {
        if (4..=6).contains(&skill) {
            self.signature(skill);
            return;
        }
        if skill >= 4 || self.cooldown[skill] > 0 || self.rattled > 0 {
            return;
        }
        // A keeper with no warning up and no wound open is gathering itself.
        let lull = self
            .foes
            .iter()
            .any(|e| e.hp > 0 && e.kind == LORD && e.tell == 0 && e.open == 0);
        let shapes = lull && self.edge.count_ones() < 2;
        // Read the warning before the cast changes it. An escort's strike is
        // a fair reason to act, whatever the keeper is doing.
        let keeper = self
            .foes
            .iter()
            .copied()
            .find(|e| e.hp > 0 && e.kind == LORD && e.tell > 0);
        let escort = self
            .foes
            .iter()
            .any(|e| e.hp > 0 && e.kind != LORD && (1..=COUNTER).contains(&e.tell));
        // Soak a keeper in one opening and Bolt can break its next windup.
        // Both need composure: nothing else thrown since the warning began.
        let calm = keeper.is_some_and(|e| self.tick - self.acted > e.windup - e.tell);
        let stagger =
            calm && skill == 2 && keeper.is_some_and(|e| WINDUP.contains(&e.tell) && e.soaked > 0);
        // The safe answer has half a second. The bold one has half of that.
        let bold = keeper.is_some_and(|e| {
            calm && e.tell <= TIGHT + 1 && (skill == 0 || (skill == 1 && e.lunge()))
        });
        let timely = keeper.is_none_or(|e| e.tell <= COUNTER && e.answer() == skill as i32 + 1)
            || bold
            || stagger
            || (skill == 2 && self.brace > 0);
        if skill == 3 {
            let prev = self.hp;
            self.core_cast = 3;
            self.acted = self.tick;
            self.last_skill = 3;
            self.sustain(self.bloom_heal());
            self.guard = COUNTER + 3;
            if keeper.is_some_and(|e| e.answer() == 4 && e.tell > self.guard) {
                // Too soon to reflect. Say so now, not when the blow lands.
                self.outcomes |= MISREAD;
            }
            if shapes {
                self.edge |= MEND;
                self.sustain(self.max_hp * 8 / 100);
            }
            self.shield = 60 + 30 * self.talent(3);
            self.bloom_reward = true;
            for i in 0..3 {
                self.recharge(i, 60 * self.talent(11));
            }
            self.cooldown[skill] = self.duration[skill] + if lull { SPENT } else { 0 };
            self.emit(Effect::Bloom, Foe::default(), self.hp - prev);
        } else {
            let first = self
                .foes
                .iter()
                .enumerate()
                .filter(|(_, e)| Self::targetable(e, skill))
                .max_by_key(|(_, e)| e.hp)
                .map(|(i, _)| i);
            let mut fork = skill == 2 && self.talent(8) == 1;
            if skill == 0 {
                self.dash = 15;
                self.dodge_reward = true;
                self.dash_refunded = false;
                if first.is_none() {
                    self.emit(Effect::Dash, Foe::default(), 0);
                }
            } else if first.is_none() {
                return;
            }
            if shapes {
                self.edge |= 1 << skill;
                if skill == 0 {
                    self.rest = 0;
                }
            }
            self.last_skill = skill as i32;
            self.core_cast = skill as i32;
            self.acted = self.tick;
            self.bold = bold;
            if !timely && !escort {
                self.misjudge();
            }
            self.cooldown[skill] = self.duration[skill] + if lull { SPENT } else { 0 };
            if skill == 1 && keeper.is_some() && timely {
                // The blade waits for the strike to arrive.
                self.brace = COUNTER + 3;
            }
            // Snapshot before a rout removes the entire line from targeting.
            let mut overload = None;
            if skill == 1 {
                self.recharge(2, 30 * self.talent(7));
                let mut targets = 0;
                let mut interrupt = false;
                let soak = 120 + 30 * self.talent(1);
                for f in &mut self.foes {
                    if Self::targetable(f, skill) {
                        targets += 1;
                        interrupt |= f.tell > 0 && (f.leader == 0 || f.attack == WALL);
                        f.soaked = soak;
                    }
                }
                if targets >= 2 || interrupt {
                    self.outcomes |= CONDUIT;
                    self.refund(2, 50);
                }
            } else if skill == 2 {
                overload = self
                    .foes
                    .iter()
                    .filter(|e| Self::targetable(e, skill) && e.soaked > 0)
                    .max_by_key(|e| e.hp)
                    .map(|e| e.x);
                if overload.is_some() {
                    self.outcomes |= OVERLOAD;
                    self.refund(0, 40);
                    self.refund(1, 40);
                    self.charge(13);
                    self.offer_fox(2);
                }
            }
            if let Some(lead) = self
                .foes
                .iter()
                .copied()
                .find(|f| f.hp > 0 && f.id == f.leader && f.tell > 0)
            {
                match (lead.attack, skill) {
                    (CROSSFIRE, 2) if lead.tell <= 24 => {
                        self.rout(lead, Effect::Bolt);
                        self.offer_fox(2);
                    }
                    (RITUAL, 0) if lead.soaked > 0 => {
                        self.reward_dodge(lead);
                        self.rout(lead, Effect::Dash);
                    }
                    (HOWL, 0) if lead.tell <= self.dash => {
                        self.reward_dodge(lead);
                        self.heal(12 * self.talent(5));
                        self.rout(lead, Effect::Dash);
                    }
                    (WALL, 1) if lead.tell <= LINE_COUNTER => {
                        if lead.x <= CLASH {
                            self.emit(Effect::Parry, lead, 0);
                        }
                        self.rout(lead, Effect::Tide);
                        self.offer_fox(1);
                    }
                    (BARRAGE, 2) if lead.soaked > 0 => {
                        self.rout(lead, Effect::Bolt);
                        self.offer_fox(2);
                    }
                    _ => {}
                }
            }
            for i in 0..PACK {
                let f = self.foes[i];
                if !Self::targetable(&f, skill) {
                    continue;
                }
                match skill {
                    0 => {
                        self.heal(3 * self.talent(5));
                        self.hit(i, Effect::Dash, power * 3 * (2 + self.talent(4)) / 2);
                        // A lethal dodge still counts even though the attacker
                        // disappears before its scheduled impact.
                        if f.tell > 0 && f.tell <= self.dash && self.foes[i].hp <= 0 {
                            self.reward_dodge(f);
                        }
                    }
                    1 => {
                        let bonus = 15 * self.talent(6);
                        if f.leader > 0 {
                            self.hit(i, Effect::Tide, power);
                            continue;
                        }
                        if f.tell > 0 && f.kind != LORD {
                            // Any Tide interrupts a road foe. Only a timely
                            // one is a parry and calls the fox.
                            if f.tell <= COUNTER {
                                self.charge(13);
                                self.offer_fox(1);
                                self.flow();
                                // Only steel on steel is called a parry.
                                if f.x <= CLASH {
                                    self.emit(Effect::Parry, f, 0);
                                }
                            }
                            self.defend(i, 2);
                            if self.foes[i].open > 0 {
                                self.foes[i].open += bonus;
                            }
                        }
                        if f.kind != LORD {
                            self.foes[i].stun = 25 + bonus;
                        }
                        self.hit(i, Effect::Tide, power);
                    }
                    _ => {
                        let primary = first == Some(i);
                        let wet = f.soaked > 0;
                        let splash = overload
                            .is_some_and(|x| (f.x - x).abs() <= 270 + 40 * self.ranks[ECHO]);
                        if !primary && !wet && !splash {
                            if !fork {
                                continue;
                            }
                            fork = false;
                        }
                        let base = if primary && wet { 12 } else { 6 };
                        let boost = if wet { 30 * self.talent(9) } else { 0 };
                        let chain = if splash { 4 + self.ranks[ECHO] } else { 0 };
                        self.hit(
                            i,
                            Effect::Bolt,
                            power * (base + chain) * (100 + boost) / 100,
                        );
                        if stagger && f.kind == LORD {
                            self.outcomes |= CLEAN | STAGGER;
                            self.foes[i].soaked = 0;
                            self.edge = 0;
                            self.expose(i, true);
                        }
                    }
                }
            }
        }
    }

    fn reward_dodge(&mut self, f: Foe) {
        if self.dodge_reward {
            self.dodge_reward = false;
            self.flow();
            self.emit(Effect::Evade, f, 0);
            self.charge(13);
            self.refund_dash();
            if self.rule(HUNT) {
                self.recharge(0, self.duration[0]);
            }
            // Nerve pays. Only a late dodge heals.
            let tight = if self.dash == 15 {
                f.tell <= TIGHT
            } else {
                self.dash > 15 - TIGHT
            };
            if tight {
                self.outcomes |= PERFECT;
                self.sustain(self.max_hp * 8 / 100);
            }
            self.offer_fox(0);
        }
    }

    // Return the successful defense, using the same one-based slots as chain.
    fn take_hit(&mut self, f: Foe, base: i32) -> i32 {
        let guarded = self.shield > 0 || self.dash > 0 || self.brace > 0;
        self.nerve = 0;
        let mut counter = if self.dash > 0 { 1 } else { 4 };
        // Only the matching guard, raised in time, turns a keeper or a
        // whole formation aside. Any other guard softens the blow.
        let answer = f.answer();
        let matched = if f.kind == LORD {
            let safe = match answer {
                1 => self.dash > 0,
                2 => self.brace > 0,
                _ => self.guard > 0,
            };
            if !safe && self.bold {
                if self.dash > 14 - TIGHT {
                    self.nerve = 1;
                } else if self.brace > 0 && f.lunge() {
                    self.nerve = 2;
                }
            }
            safe || self.nerve > 0
        } else if f.leader > 0 {
            (answer == 1 && self.dash > 0) || (answer == 4 && self.shield > 0)
        } else {
            true
        };
        if matched && (f.kind == LORD || f.leader > 0) {
            // Slipping past a double leaves its second strike to come.
            counter = [answer, 1, 2][self.nerve as usize];
        }
        // Scattering a captain or matching the keeper's double fully
        // prevents damage. In later acts an unmatched guard lets part of
        // the impact through. Never punish an input before the tell ends.
        let pressure = if f.leader > 0 {
            ((self.stage - 9) / 3).clamp(0, 34)
        } else {
            0
        };
        if guarded && matched && (pressure == 0 || f.kind == LORD) {
            if counter == 4 || (self.dash == 0 && self.brace == 0) {
                self.emit(Effect::Hit, f, 0);
                self.reflection();
            }
            if f.kind == LORD {
                self.clean(counter);
                if self.nerve > 0 {
                    self.outcomes |= NERVE;
                }
            }
            return if self.nerve == 2 { answer } else { counter };
        }
        let n = (self.stage - 1).min(250);
        let mut raw = base * (100 + 18 * n + 8 * n * n) / 100;
        if f.kind == LORD {
            // Road characters arrive tougher than trial ones. A keeper's
            // strike is never less than a sixth of the bar.
            let share = self.max_hp * base;
            raw = if self.trial {
                // Trials are long. Four or five clean blows end one.
                share / (117 - 3 * self.boss_id)
            } else {
                raw.max(share / 165)
            };
        } else if self.stage <= 3 {
            // The first roads teach that blows matter before the packs grow.
            raw = raw * 14 / 10;
        }
        // Endgame keeps the cost of a missed tell proportional to its
        // commitment. A stray bat remains a poke even after many circuits.
        let cap = self.max_hp
            * if f.leader > 0 {
                34
            } else {
                match f.kind {
                    BAT => 10,
                    IMP => 13,
                    WOLF | ARCHER => 17,
                    MONK | WITCH => 20,
                    KNIGHT | OGRE => 27,
                    _ => match f.attack {
                        VOLLEY | ORB => 26,
                        RUSH | WAVE | BLINK | MIRROR => 34,
                        _ => 42,
                    },
                }
            }
            / 100;
        // Sum the last half second, including simultaneous hits. Even a
        // cluster of late attacks leaves time to read the next warning.
        let budget = (self.max_hp * 48 / 100 - self.wounds.iter().sum::<i32>()).max(0);
        let damage = if guarded && !matched {
            self.shield = 0;
            self.outcomes |= MISREAD;
            raw.min(cap) * GLANCE.max(pressure) / 100
        } else if guarded {
            (self.max_hp * pressure / 100).min(cap)
        } else {
            raw.min(cap)
        }
        .min(budget);
        self.wounds[self.tick as usize % 16] += damage;
        self.hp = (self.hp - damage).max(0);
        if damage > 0 {
            // A blow breaks the runner's stride for a moment.
            self.stride = -STUMBLE;
            self.emit(Effect::Hit, f, damage);
            match f.attack {
                ROOTS => self.delay(0, 36),
                TOLL => {
                    self.add(MONK, 700);
                    self.add(BAT, 848);
                }
                HEX | BLIZZARD => {
                    for slot in 0..4 {
                        if self.cooldown[slot] > 0 {
                            self.delay(slot, if f.attack == HEX { 10 } else { 24 });
                        }
                    }
                }
                ECLIPSE => self.charge = (self.charge - 20).max(0),
                _ => {}
            }
        }
        0
    }

    fn delay(&mut self, slot: usize, ticks: i32) {
        self.cooldown[slot] = (self.cooldown[slot] + ticks).min(self.duration[slot]);
    }
    fn assault(&mut self, power: i32, spell: i32) {
        if self.frost > 0 {
            return;
        }
        for i in 0..PACK {
            let f = self.foes[i];
            if f.hp <= 0 || f.tell <= 0 {
                continue;
            }
            self.foes[i].tell -= 1;
            // A timely Dash draws the lunge out. The strike arrives while
            // the hero is still away, never after the return.
            let drawn = f.kind == LORD
                && f.answer() == 1
                && self.dash > 0
                && self.rattled == 0
                && f.tell <= COUNTER;
            if drawn && f.tell > 2 {
                self.foes[i].tell -= 1;
            }
            if f.tell != 1 {
                continue;
            }
            if f.leader > 0 {
                if f.slot == 0 {
                    self.resolve_line(f);
                }
                continue;
            }
            let base = if f.kind == LORD {
                match f.attack {
                    SLAM => 30,
                    ORB => 24,
                    RAIN => 27,
                    VOLLEY => 20,
                    WAVE => 28,
                    FEINT => 30,
                    _ => 24,
                }
            } else {
                [0, 15, 20, 13, 34, 23, 0, 20, 30, 20][f.kind as usize]
            };
            let counter = self.take_hit(f, base);
            let steel = f.kind == LORD && counter != 0 && self.brace > 0 && self.nerve != 1;
            self.defend(i, counter);
            if f.kind == LORD && counter != 0 && self.foes[i].open > 0 {
                self.foes[i].open = [self.foes[i].open, 32, 72][self.nerve as usize];
            }
            if f.kind == LORD && self.foes[i].open > 0 {
                // The choice made in the lull pays out with the wound.
                let edge = std::mem::take(&mut self.edge);
                if edge & PRESS != 0 {
                    self.foes[i].open += 24;
                }
                // So does the late answer. That is what the risk buys.
                if self.nerve > 0 {
                    self.charge(12);
                }
                if self.nerve > 0 || edge & LOADED != 0 {
                    self.hit(i, Effect::Riposte, power * NERVE_CUT);
                }
            }
            if steel && self.foes[i].tell > 0 {
                self.foes[i].tell += CLINCH;
                self.foes[i].windup += CLINCH;
            }
            if steel {
                self.brace = 0;
                self.charge(13);
                self.offer_fox(1);
                self.emit(Effect::Parry, f, 0);
                if self.foes[i].open > 0 {
                    self.foes[i].open += 15 * self.talent(6);
                    self.foes[i].soaked = self.foes[i].soaked.max(90);
                    // Leave an input window for Bolt before an automatic
                    // riposte breaks the exposed seal.
                    self.swing = self.swing.max(18);
                    self.ember = self.ember.max(18);
                }
            } else if counter == 1 {
                self.reward_dodge(f);
                self.hit(i, Effect::Riposte, power * if f.kind == LORD { 2 } else { 3 });
            } else if counter == 4 && f.shot >= 0 && self.outcomes & BLOSSOM == 0 {
                self.hit(i, Effect::Reflect, power * 3);
            }
        }
        // Resolve after every simultaneous impact so array order cannot
        // suppress a block or change which keeper stance is exposed.
        if self.outcomes & BLOSSOM != 0 {
            for i in 0..PACK {
                if Self::targetable(&self.foes[i], 2) {
                    let force = if self.foes[i].kind == LORD { 2 } else { 4 };
                    self.hit(i, Effect::Reflect, spell * force);
                }
            }
        }
    }
    fn offer(&mut self) {
        self.choices = [-1; 3];
        if self.bank == 0 {
            return;
        }
        let mut eligible = 0;
        for (i, limit) in RANK_LIMITS.iter().enumerate() {
            if self.ranks[i] < *limit {
                if eligible < 3 {
                    self.choices[eligible] = i as i32;
                }
                eligible += 1;
            }
        }
        if eligible < 3 {
            return;
        }
        // Preserve the seeded draw order while a full hand is possible.
        for j in 0..3 {
            loop {
                let n = self.rand(9);
                if !self.choices[..j].contains(&n)
                    && self.ranks[n as usize] < RANK_LIMITS[n as usize]
                {
                    self.choices[j] = n;
                    break;
                }
            }
        }
    }
    fn update_durations(&mut self) {
        for (i, base) in COOLDOWNS.into_iter().enumerate() {
            let base = base
                - if i == 0 || i == 2 {
                    30 * self.talent(i as u32)
                } else {
                    0
                };
            self.duration[i] = base * (100 - 8 * self.ranks[FOCUS]) / 100;
            self.cooldown[i] = self.cooldown[i].min(self.duration[i]);
        }
        self.trim_window();
    }
    fn grant(&mut self, slot: usize) {
        if self.bank == 0 || self.hp <= 0 || slot >= 3 || self.choices[slot] < 0 {
            return;
        }
        let rank = self.choices[slot] as usize;
        self.ranks[rank] += 1;
        if rank == VIGOR {
            self.max_hp += 74;
            self.heal(74);
        }
        if rank == FOCUS {
            for slot in 0..4 {
                self.refund(slot, 8);
            }
            self.update_durations();
        }
        self.bank -= 1;
        self.offer();
    }
    // The blow that ends a run plays out before anything covers it. Time
    // moves on, but nothing can be cast, hit or spawned.
    fn fall(&mut self) {
        self.outcomes = 0;
        self.core_cast = -1;
        if self.fallen >= FALL {
            return;
        }
        self.fallen += 1;
        self.tick += 1;
        for n in [
            &mut self.shield,
            &mut self.dash,
            &mut self.guard,
            &mut self.brace,
            &mut self.stride,
            &mut self.rattled,
            &mut self.fury,
            &mut self.frost,
            &mut self.storm,
            &mut self.fox_ticks,
            &mut self.swing,
        ] {
            *n = 0;
        }
        self.fox_slot = -1;
        self.fox_form = -1;
        for e in self.foes.iter_mut().filter(|e| e.hp > 0) {
            e.tell = 0;
            e.shot = -1;
            e.open = 0;
            e.retreat = 0;
            e.leader = 0;
            e.flash = (e.flash - 1).max(0);
            e.leap = (e.leap - 14).max(0);
            // Give the body room, then stand over it.
            if e.x < 380 {
                e.x += 5;
            }
        }
    }
    fn step(&mut self, skill: usize) {
        self.count = 0;
        if self.hp == 0 {
            self.fall();
            return;
        }
        self.tick += 1;
        self.outcomes = 0;
        self.core_cast = -1;
        self.rattled = (self.rattled - 1).max(0);
        self.kills_this_tick = 0;
        self.crit_this_tick = false;
        if self.tick % 7 == 0 {
            self.charge_pool = (self.charge_pool + 1).min(24);
        }
        self.wounds[self.tick as usize % 16] = 0;
        self.shield = (self.shield - 1).max(0);
        self.guard = (self.guard - 1).max(0);
        self.brace = (self.brace - 1).max(0);
        self.stride -= self.stride.signum();
        self.dash = (self.dash - 1).max(0);
        self.fury = (self.fury - 1).max(0);
        self.frost = (self.frost - 1).max(0);
        self.storm = (self.storm - 1).max(0);
        let pending = std::mem::take(&mut self.refunds[self.tick as usize % SURGE_IMPACT]);
        for (slot, refund) in pending.into_iter().enumerate() {
            if refund > 0 {
                self.recharge(slot, refund);
            }
            self.cooldown[slot] = (self.cooldown[slot] - 1).max(0);
        }
        self.march();
        let power = 29 + 3 * (self.level.min(512) - 1);
        let spell = power * (100 + 40 * self.ranks[ELEMENTS]) / 100;
        self.hunt();
        self.fox_input(skill, power);
        self.cast(skill, spell);
        self.resonate(spell);
        self.pulse(spell);
        self.sword(power);
        self.ember = (self.ember - 1).max(0);
        if self.ranks[EMBER] > 0 && self.ember == 0 {
            let rank = self.ranks[EMBER];
            // A stronger spirit forks its attack across nearby enemies.
            let mut last = None;
            for _ in 0..(1 + rank / 3).min(2) {
                let Some((i, target)) = self
                    .foes
                    .iter()
                    .enumerate()
                    .filter(|(_, e)| e.hp > 0 && e.x <= 520 && Some((e.x, e.id)) > last)
                    .min_by_key(|(_, e)| (e.x, e.id))
                else {
                    break;
                };
                last = Some((target.x, target.id));
                self.hit(i, Effect::Ember, power * (1 + rank));
                self.ember = 39;
            }
        }
        self.assault(power, spell);
        self.portend();
        if self.hp > 0 && self.xp >= self.goal {
            self.xp -= self.goal;
            self.level += 1;
            self.goal = (29 + self.level * 4).min(148);
            self.max_hp += 12;
            self.heal(16);
            // Levels still award health and power after every upgrade is
            // learned. Bank only points that can actually be spent.
            let remaining = RANK_LIMITS.iter().sum::<i32>() - self.ranks.iter().sum::<i32>();
            if self.bank < remaining {
                self.bank += 1;
                if self.bank == 1 {
                    self.offer()
                }
            }
        }
    }
}

thread_local! {
    static GAME: RefCell<Run> = RefCell::new(Run::new(1,0));
}

#[no_mangle]
pub extern "C" fn reset(seed: u32, talents: i32) -> *const i32 {
    GAME.with_borrow_mut(|g| {
        *g = Run::new(seed, talents);
        &g.tick as *const i32
    })
}
// A clean attempt with deterministic critical rolls, no road upgrades
// and exactly 30 ticks of approach before the keeper enters the arena.
#[no_mangle]
pub extern "C" fn trial(keeper: i32) -> *const i32 {
    GAME.with_borrow_mut(|g| {
        *g = Run::duel(keeper);
        &g.tick as *const i32
    })
}
#[no_mangle]
pub extern "C" fn step(skill: usize) {
    GAME.with_borrow_mut(|g| g.step(skill))
}
#[no_mangle]
pub extern "C" fn grant(slot: usize) {
    GAME.with_borrow_mut(|g| g.grant(slot))
}
