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
const COOLDOWNS: [i32; 4] = [150, 240, 270, 390];
const IMP: i32 = 1;
const WOLF: i32 = 2;
const BAT: i32 = 3;
const OGRE: i32 = 4;
const MONK: i32 = 5;
const LORD: i32 = 6;

const EDGE: usize = 0;
const HASTE: usize = 1;
const CRIT: usize = 2;
const ECHO: usize = 3;
const SIPHON: usize = 4;
const VIGOR: usize = 5;
const ELEMENTS: usize = 6;
const FOCUS: usize = 7;
const EMBER: usize = 8;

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
    sequence: i32,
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
    foes: [Foe; PACK],
    count: i32,
    events: [Spark; 128],
    rng: u32,
    serial: i32,
    spawn: i32,
    boss: bool,
    ember: i32,
    ko: i32,
    last_pack: usize,
    talents: i32,
    dodge_reward: bool,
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
            foes: [Foe::default(); PACK],
            count: 0,
            events: [Spark::default(); 128],
            rng: seed.max(1),
            serial: 0,
            spawn: 24,
            boss: false,
            ember: 0,
            ko: 0,
            last_pack: 0,
            dodge_reward: false,
            talents,
        };
        g.update_durations();
        for (kind, x) in [(IMP, 250), (BAT, 378), (WOLF, 470), (IMP, 612)] {
            g.add(kind, x);
        }
        g
    }
    fn rand(&mut self, n: i32) -> i32 {
        self.rng ^= self.rng << 13;
        self.rng ^= self.rng >> 17;
        self.rng ^= self.rng << 5;
        (self.rng % n as u32) as i32
    }
    fn emit(&mut self, kind: Effect, foe: Foe, damage: i32) {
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

    fn add(&mut self, kind: i32, x: i32) {
        let Some(i) = self.foes.iter().position(|e| e.hp <= 0) else {
            return;
        };
        self.serial += 1;
        let n = self.stage - 1;
        let hp = if kind == LORD {
            // Divisible by three: the health meter has three visible seals.
            3 * (120 + 20 * n + 3 * n * n)
        } else {
            [0, 30, 42, 26, 93, 59][kind as usize] * (100 + 16 * n + 6 * n * n) / 100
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
    }
    // Alternate pressure and breathing room. Each region favors its own
    // formations. A large pack is followed by extra road to recover.
    fn pack(&mut self) {
        const GROUPS: &[&[i32]] = &[
            &[IMP, WOLF, IMP, BAT],
            &[WOLF, WOLF, BAT, WOLF],
            &[BAT, IMP, OGRE, BAT],
            &[MONK, BAT, IMP, BAT],
            &[OGRE, IMP, IMP],
            &[BAT, BAT, WOLF, MONK],
            &[IMP, IMP, BAT, IMP, WOLF, BAT, IMP],
            &[MONK, OGRE, WOLF, BAT],
            &[WOLF, BAT, OGRE, BAT, IMP],
        ];
        let deck = [[0, 1, 2, 4, 6, 8], [3, 5, 0, 2, 7, 6], [4, 1, 5, 7, 8, 6]][self.region()];
        let mut choice = self.rand(6) as usize;
        if self.last_pack == deck[choice] {
            choice = (choice + 1) % 6;
        }
        self.last_pack = deck[choice];
        let group = GROUPS[self.last_pack];
        for (j, &kind) in group.iter().enumerate() {
            self.add(kind, 690 + 120 * j as i32);
        }
        // Later circuits send a second lane after the lead formation.
        if self.stage > 3 && group.len() <= 4 {
            let runner = if self.region() == 0 { WOLF } else { BAT };
            self.add(runner, 1250);
        }
        if self.stage > 6 {
            self.add(if self.region() == 1 { MONK } else { OGRE }, 1500);
        }
        self.spawn =
            (72 - (self.stage * 2).min(30)) + self.rand(19) + if group.len() > 4 { 34 } else { 0 };
    }

    fn banish(&mut self) {
        for mut escort in self.foes {
            if escort.hp > 0 {
                escort.kind = -escort.kind;
                self.emit(Effect::Banish, escort, 0);
            }
        }
        self.foes.fill(Foe::default());
    }

    fn march(&mut self) {
        // A gate fight changes the camera pace but never pins the runner.
        let speed = if self.dash > 0 {
            20
        } else if self.boss {
            3
        } else {
            7
        };
        self.distance += speed;
        self.travel = (self.travel + speed).min(GATE);
        if self.ko > 0 {
            self.ko -= 1;
            if self.ko == 0 {
                self.stage += 1;
                self.travel = 0;
                self.boss = false;
                self.heal(self.max_hp / 4);
                self.emit(Effect::Gate, Foe::default(), 0);
                self.spawn = 12;
            }
            return;
        }
        // Even with a full dash, allow enough time for the banish effect
        // to finish before revealing the keeper against an empty road.
        if !self.boss && self.travel >= GATE - 350 && self.foes.iter().any(|f| f.hp > 0) {
            self.banish();
        }
        let free = self.foes.iter().filter(|e| e.hp <= 0).count();
        if self.travel == GATE && !self.boss && free > 0 {
            self.add(LORD, 675);
            self.boss = true;
        }
        self.spawn -= 1;
        if self.spawn <= 0 && free >= 9 && !self.boss && self.travel < GATE - 840 {
            self.pack();
        }
        for i in 0..PACK {
            let f = self.foes[i];
            if f.hp <= 0 {
                continue;
            }
            let e = &mut self.foes[i];
            e.soaked = (e.soaked - 1).max(0);
            e.flash = (e.flash - 1).max(0);
            if e.stun > 0 {
                e.stun -= 1;
            }
            if e.open > 0 {
                e.open -= 1;
                e.leap = (e.leap - 14).max(0);
                if e.open == 0 {
                    e.retreat = if f.kind == LORD { 18 } else { 11 };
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

            let air = matches!(f.kind, BAT | MONK);
            let pace = [0, 3, 8, 5, 2, 3, 9][f.kind as usize] + (self.stage / 4).min(3);
            let near = [0, 162, 297, 243, 350, 409, 478][f.kind as usize];
            let advance = if f.soaked > 0 {
                (pace + speed) / 2
            } else {
                pace + speed
            };
            let mut x = (f.x - advance).max(near);
            if f.kind != LORD {
                for other in &self.foes {
                    if other.hp <= 0 || (other.x, other.id) >= (f.x, f.id) || other.kind == LORD {
                        continue;
                    }
                    if matches!(other.kind, BAT | MONK) == air {
                        let gap = if other.kind >= OGRE { 154 } else { 109 };
                        x = x.max((other.x + gap).min(f.x));
                    }
                }
            }
            self.foes[i].x = x;
            if x == near {
                self.prepare(i);
            }
        }
    }

    fn prepare(&mut self, i: usize) {
        let f = self.foes[i];
        let lap = (self.stage - 1) / 3;
        let phase = if f.kind == LORD {
            // Returning gatekeepers begin on a new move each circuit. Later
            // waves arrive while the keeper winds up, offering parry targets.
            if lap > 0 && f.sequence % 3 == 1 {
                self.add([WOLF, BAT, MONK][self.region()], 710);
                if lap >= 3 {
                    self.add([BAT, IMP, WOLF][self.region()], 872);
                }
            }
            f.sequence + lap
        } else {
            f.sequence
        };
        let (attack, frames) = match f.kind {
            IMP => (SLASH, 17),
            WOLF => (POUNCE, 24),
            BAT => (POUNCE, 19),
            OGRE => (SLAM, 33),
            MONK => (ORB, 35),
            _ => match self.region() {
                0 => match phase % 3 {
                    0 => (SLAM, 57),
                    1 => (WAVE, 48),
                    _ => (RUSH, 40),
                },
                1 => match phase % 3 {
                    0 => {
                        self.add(BAT, 709);
                        self.add(BAT, 869);
                        (ORB, 54)
                    }
                    1 => (VOLLEY, 35),
                    _ => (VOLLEY, 31),
                },
                _ => match phase % 3 {
                    0 => (RUSH, 43),
                    1 => (RUSH, 33),
                    _ => (WAVE, 50),
                },
            },
        };
        let region = self.region();
        let e = &mut self.foes[i];
        // Each circuit introduces extra two-hit combinations. The first
        // blow has an ideal counter that cancels both attacks.
        if e.kind == LORD && f.sequence % 3 < lap {
            e.chain = [2, 4, 1][region];
        }
        e.attack = attack;
        let haste = ((self.stage - 1) / 3).min(6);
        e.windup = frames - haste;
        e.tell = e.windup;
    }

    fn trajectory(e: &mut Foe) {
        let (frames, end) = match e.attack {
            SLAM => (17, if e.kind == LORD { 263 } else { 188 }),
            RUSH => (11, 260),
            POUNCE => (10, 164),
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
        let e = &mut self.foes[i];
        let chain = e.chain;
        e.chain = 0;
        if chain != 0 && counter != chain {
            e.attack = match e.attack {
                ORB | VOLLEY => VOLLEY,
                SLAM | RUSH => WAVE,
                _ => RUSH,
            };
            e.shot = -1;
            e.windup = 32 - ((self.stage - 4) / 3).min(6);
            e.tell = e.windup;
            return;
        }
        self.expose(i, counter != 0);
    }

    fn expose(&mut self, i: usize, countered: bool) {
        let e = &mut self.foes[i];
        e.shot = -1;
        e.tell = 0;
        e.open = if e.kind == LORD {
            if countered {
                50
            } else if matches!(e.attack, RUSH | VOLLEY) {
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
    fn hit(&mut self, i: usize, source: Effect, power: i32) {
        let crit = self.rand(100) < 17 + 10 * self.ranks[CRIT];
        let mut damage = power * (95 + self.rand(11)) / 100 * if crit { 2 } else { 1 };
        let e = &mut self.foes[i];
        // The guard breaks during recovery. Interrupting early rewards a
        // follow-up, while indiscriminately spending skills chips at armor.
        let mut broken = false;
        if e.kind == LORD {
            let seal = e.max_hp / 3;
            let floor = (e.hp - 1) / seal * seal;
            if e.open == 0 {
                damage = (damage / 3).min(e.hp - floor - 1);
            } else if e.hp - damage <= floor {
                damage = e.hp - floor;
                if floor > 0 {
                    // Each opening can break one seal. The break triggers a
                    // swift retreat followed by a new, telegraphed stance.
                    e.open = 0;
                    e.retreat = 17;
                    e.sequence += 1;
                    broken = true;
                }
            }
        }
        e.hp -= damage;
        e.flash = 4;
        let mut foe = *e;
        if foe.hp <= 0 {
            self.kills += 1;
            self.xp += [0, 1, 1, 1, 3, 2, 10][foe.kind as usize];
            self.heal(self.ranks[SIPHON]);
            if foe.kind == LORD {
                self.ko = 30;
                self.banish();
            }
            foe.kind = -foe.kind;
        }
        self.emit(source, foe, if crit { -damage } else { damage });
        if broken {
            self.emit(Effect::Break, foe, 0);
        }
    }
    fn sword(&mut self, power: i32) {
        self.swing = (self.swing - 1).max(0);
        if self.swing > 0 || self.dash > 0 {
            return;
        }
        if !self
            .foes
            .iter()
            .any(|e| e.hp > 0 && (e.x <= 215 || e.open > 0))
        {
            return;
        }
        self.combo = self.combo % 3 + 1;
        self.swing = 14 - self.ranks[HASTE];
        let finisher = self.combo == 3;
        let reach = if finisher {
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
            if e.open > 0 && (e.x > 215 || e.kind == LORD) {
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
    }

    // A guarded seal may be chipped down to one point. Don't burn a
    // targeted spell on its last point unless Tide can expose it.
    fn targetable(e: &Foe, skill: usize) -> bool {
        e.hp > 0
            && e.x <= 665
            && (e.kind != LORD
                || e.open > 0
                || e.hp % (e.max_hp / 3) != 1
                || (skill == 1 && e.tell > 0)
                || skill == 0)
    }
    fn cast(&mut self, skill: usize, power: i32) {
        if skill >= 4 || self.cooldown[skill] > 0 {
            return;
        }
        if skill == 3 {
            let prev = self.hp;
            self.heal(self.max_hp * (40 + 15 * self.talent(10)) / 100);
            self.shield = 60 + 30 * self.talent(3);
            for i in 0..3 {
                self.recharge(i, 60 * self.talent(11));
            }
            self.cooldown[skill] = self.duration[skill];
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
                if first.is_none() {
                    self.emit(Effect::Dash, Foe::default(), 0);
                }
            } else if first.is_none() {
                return;
            }
            self.cooldown[skill] = self.duration[skill];
            if skill == 1 {
                self.recharge(2, 30 * self.talent(7));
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
                        if f.tell > 0 {
                            self.emit(Effect::Parry, f, 0);
                            self.recharge(2, 60);
                            self.defend(i, 2);
                            if self.foes[i].open > 0 {
                                self.foes[i].open += bonus;
                            }
                            if f.kind == LORD && self.foes[i].open > 0 {
                                // Leave an input window for Tide -> Bolt before
                                // an automatic riposte breaks the exposed seal.
                                self.swing = self.swing.max(18);
                                self.ember = self.ember.max(18);
                            }
                        }
                        if f.kind != LORD {
                            self.foes[i].stun = 25 + bonus;
                        }
                        self.foes[i].soaked = 120 + 30 * self.talent(1);
                        self.hit(i, Effect::Tide, power);
                    }
                    _ => {
                        let primary = first == Some(i);
                        let wet = f.soaked > 0;
                        if !primary && !wet {
                            if !fork {
                                continue;
                            }
                            fork = false;
                        }
                        let base = if primary && wet { 12 } else { 6 };
                        let boost = if wet { 30 * self.talent(9) } else { 0 };
                        self.hit(i, Effect::Bolt, power * base * (100 + boost) / 100);
                    }
                }
            }
        }
    }

    fn reward_dodge(&mut self, f: Foe) {
        if self.dodge_reward {
            self.dodge_reward = false;
            self.emit(Effect::Evade, f, 0);
            self.recharge(0, self.duration[0] / 2);
            self.heal(self.max_hp * 8 / 100);
        }
    }

    fn assault(&mut self, power: i32) {
        for i in 0..PACK {
            let f = self.foes[i];
            if f.hp <= 0 || f.tell <= 0 {
                continue;
            }
            self.foes[i].tell -= 1;
            if f.tell != 1 {
                continue;
            }
            let n = self.stage - 1;
            let base = if f.kind == LORD {
                match f.attack {
                    SLAM => 19,
                    ORB => 14,
                    VOLLEY => 9,
                    WAVE => 17,
                    _ => 14,
                }
            } else {
                [0, 5, 6, 4, 9, 7][f.kind as usize]
            };
            let blocked = self.shield > 0 || self.dash > 0;
            let damage = if blocked {
                0
            } else {
                (base * (100 + 13 * n + 8 * n * n) / 100).min(if f.kind == LORD {
                    self.max_hp * 37 / 100
                } else {
                    self.max_hp / 2
                })
            };
            self.hp = (self.hp - damage).max(0);
            let counter = if self.dash > 0 {
                1
            } else if self.shield > 0 {
                4
            } else {
                0
            };
            self.defend(i, counter);
            if self.dash > 0 {
                self.reward_dodge(f);
                self.hit(i, Effect::Riposte, power * 3);
            } else if self.shield > 0 && f.shot >= 0 {
                self.emit(Effect::Hit, f, 0);
                self.hit(i, Effect::Reflect, power * 3);
            } else {
                self.emit(Effect::Hit, f, damage);
            }
        }
    }
    fn offer(&mut self) {
        if self.bank == 0 {
            self.choices = [-1; 3];
            return;
        }
        let limits = [999, 5, 6, 4, 3, 3, 999, 3, 999];
        for j in 0..3 {
            loop {
                let n = self.rand(9);
                if !self.choices[..j].contains(&n) && self.ranks[n as usize] < limits[n as usize] {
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
    }
    fn grant(&mut self, slot: usize) {
        if self.bank == 0 || self.hp <= 0 || slot >= 3 {
            return;
        }
        let rank = self.choices[slot] as usize;
        self.ranks[rank] += 1;
        if rank == VIGOR {
            self.max_hp += 74;
            self.heal(74);
        }
        if rank == FOCUS {
            self.update_durations();
        }
        self.bank -= 1;
        self.offer();
    }
    fn step(&mut self, skill: usize) {
        self.count = 0;
        if self.hp == 0 {
            return;
        }
        self.tick += 1;
        self.shield = (self.shield - 1).max(0);
        self.dash = (self.dash - 1).max(0);
        for cd in &mut self.cooldown {
            *cd = (*cd - 1).max(0)
        }
        self.march();
        let power = 29 + 3 * (self.level - 1);
        self.cast(skill, power * (100 + 40 * self.ranks[ELEMENTS]) / 100);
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
        self.assault(power);
        if self.hp > 0 && self.xp >= self.goal {
            self.xp -= self.goal;
            self.level += 1;
            self.goal = (29 + self.level * 4).min(104);
            self.bank += 1;
            self.max_hp += 12;
            self.heal(30);
            if self.bank == 1 {
                self.offer()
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
#[no_mangle]
pub extern "C" fn step(skill: usize) {
    GAME.with_borrow_mut(|g| g.step(skill))
}
#[no_mangle]
pub extern "C" fn grant(slot: usize) {
    GAME.with_borrow_mut(|g| g.grant(slot))
}
