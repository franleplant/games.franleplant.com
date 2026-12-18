// The road advances at 30 fixed ticks per second. X is measured forward from
// the runner. Travel, attacks, enemy tells and leveling all use this clock.
use std::cell::RefCell;

const PACK: usize = 20;
const GATE: i32 = 4320;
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
}

impl Run {
    fn new(seed: u32) -> Self {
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
            goal: 20,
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
        };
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
    fn add(&mut self, kind: i32, x: i32) {
        let Some(i) = self.foes.iter().position(|e| e.hp <= 0) else {
            return;
        };
        self.serial += 1;
        let n = self.stage - 1;
        let hp = [0, 30, 39, 25, 101, 60, 599][kind as usize] * (100 + 23 * n + 6 * n * n) / 100;
        self.foes[i] = Foe {
            id: self.serial,
            kind,
            x,
            hp,
            max_hp: hp,
            ..Foe::default()
        };
    }
    fn march(&mut self) {
        let locked = self.foes.iter().any(|f| f.hp > 0 && f.x <= 125);
        let speed = if self.dash > 0 {
            20
        } else if locked {
            2
        } else {
            7
        };
        self.distance += speed;
        self.travel = (self.travel + speed).min(GATE);
        if self.boss && !self.foes.iter().any(|e| e.hp > 0 && e.kind == LORD) {
            self.stage += 1;
            self.travel = 0;
            self.boss = false;
            self.heal(self.max_hp / 4);
            self.emit(Effect::Gate, Foe::default(), 0);
            self.spawn = 15;
        }
        let free = self.foes.iter().filter(|e| e.hp <= 0).count();
        if self.travel >= GATE && !self.boss && free > 0 {
            self.add(LORD, 640);
            self.boss = true;
            self.spawn = 104;
        }
        self.spawn -= 1;
        if self.spawn <= 0 && free >= 4 && (self.boss || self.travel < GATE - 310) {
            let pattern = self.rand(5);
            let group = match pattern {
                0 => [WOLF, IMP, BAT],
                1 => [BAT, IMP, MONK],
                2 => [IMP, OGRE, BAT],
                3 => [WOLF, BAT, WOLF],
                _ => [IMP, IMP, IMP],
            };
            for (j, kind) in group.into_iter().enumerate() {
                if j == 2 && self.boss {
                    break;
                }
                self.add(kind, 670 + 116 * j as i32);
            }
            if !self.boss {
                self.add(
                    if self.stage < 3 {
                        IMP
                    } else if pattern == 3 {
                        OGRE
                    } else {
                        MONK
                    },
                    1000,
                )
            }
            self.spawn = if self.boss {
                93
            } else {
                (49 - self.stage).max(43) + self.rand(10)
            };
        }
        // Space attackers along the path with air and ground enemies in separate lanes.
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
                continue;
            }
            if e.tell > 0 {
                continue;
            }
            let pace = [0, 4, 8, 6, 2, 3, 4][f.kind as usize];
            let near = if f.kind == LORD {
                [141, 189, 154][((self.stage - 1) % 3) as usize]
            } else {
                [0, 86, 99, 109, 112, 184][f.kind as usize]
            };
            let advance = if f.soaked > 0 {
                (pace + speed) / 2
            } else {
                pace + speed
            };
            let mut x = (f.x - advance).max(near);
            for other in self.foes {
                if other.hp <= 0 || (other.x, other.id) >= (f.x, f.id) {
                    continue;
                }
                if matches!(other.kind, BAT | MONK) == matches!(f.kind, BAT | MONK) {
                    let gap = if other.kind >= OGRE { 94 } else { 62 };
                    x = x.max((other.x + gap).min(f.x));
                }
            }
            self.foes[i].x = x;
            if x <= near {
                // The oni winds up a heavy swing, the spirit fires quickly from afar,
                // and the swordsman trades some speed for power.
                self.foes[i].tell = if f.kind == LORD {
                    [40, 22, 31][((self.stage - 1) % 3) as usize]
                } else {
                    [0, 13, 11, 14, 25, 23][f.kind as usize]
                }
            }
        }
    }
    fn heal(&mut self, n: i32) {
        self.hp = (self.hp + n).min(self.max_hp)
    }
    fn hit(&mut self, i: usize, source: Effect, power: i32) {
        let crit = self.rand(100) < 17 + 10 * self.ranks[CRIT];
        let damage = (power * (95 + self.rand(11)) / 100) * if crit { 2 } else { 1 };
        let e = &mut self.foes[i];
        e.hp -= damage;
        e.flash = 4;
        let mut foe = *e;
        if foe.hp <= 0 {
            self.kills += 1;
            self.xp += [0, 1, 1, 1, 3, 2, 10][foe.kind as usize];
            self.heal(self.ranks[SIPHON]);
            foe.kind = -foe.kind;
        }
        self.emit(source, foe, if crit { -damage } else { damage });
    }
    fn sword(&mut self, power: i32) {
        self.swing = (self.swing - 1).max(0);
        if self.swing > 0 || self.dash > 0 || !self.foes.iter().any(|e| e.hp > 0 && e.x <= 194) {
            return;
        }
        self.combo = self.combo % 3 + 1;
        self.swing = 14 - self.ranks[HASTE];
        let finisher = self.combo == 3;
        let reach = if finisher {
            336 + 65 * self.ranks[ECHO]
        } else {
            194
        };
        let base = power * (100 + 28 * self.ranks[EDGE]) / 100;
        for i in 0..PACK {
            if self.foes[i].hp > 0 && self.foes[i].x <= reach {
                if finisher {
                    self.hit(
                        i,
                        Effect::Finisher,
                        base * (155 + 37 * self.ranks[ECHO]) / 100,
                    )
                } else {
                    self.hit(i, Effect::Cut, base)
                }
            }
        }
    }
    fn cast(&mut self, skill: usize, power: i32) {
        if skill >= 4 || self.cooldown[skill] > 0 {
            return;
        }
        if skill == 3 {
            let prev = self.hp;
            self.heal(self.max_hp * 2 / 5);
            self.shield = 60;
            self.emit(Effect::Bloom, Foe::default(), self.hp - prev);
        } else {
            let first = self
                .foes
                .iter()
                .enumerate()
                .filter(|(_, e)| e.hp > 0 && e.x <= 665)
                .max_by_key(|(_, e)| e.hp)
                .map(|(i, _)| i);
            if skill == 0 {
                self.dash = 10;
                if first.is_none() {
                    self.emit(Effect::Dash, Foe::default(), 0);
                }
            } else if first.is_none() {
                return;
            }
            for i in 0..PACK {
                let f = self.foes[i];
                if f.hp <= 0 || f.x > 665 {
                    continue;
                }
                match skill {
                    0 => self.hit(i, Effect::Dash, power * 3),
                    1 => {
                        if f.tell > 0 {
                            self.emit(Effect::Parry, f, 0);
                            self.cooldown[2] = (self.cooldown[2] - 60).max(0);
                        }
                        self.foes[i].tell = 0;
                        self.foes[i].x = (f.x + 96).min(665);
                        self.foes[i].stun = 20;
                        self.foes[i].soaked = 120;
                        self.hit(i, Effect::Tide, power);
                    }
                    _ => {
                        // Lightning forks to every wet foe. Its main target takes two strikes.
                        let bolts = (if first == Some(i) { 2 } else { 0 })
                            + (if f.soaked > 0 { 2 } else { 0 });
                        if bolts > 0 {
                            self.hit(i, Effect::Bolt, power * 3 * bolts)
                        }
                    }
                }
            }
        }
        self.cooldown[skill] = self.duration[skill];
    }
    fn assault(&mut self) {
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
                [65, 36, 55][(n % 3) as usize]
            } else {
                [0, 9, 11, 7, 26, 17][f.kind as usize]
            };
            let damage = if self.shield > 0 || self.dash > 0 {
                0
            } else {
                base * (100 + 16 * n + 3 * n * n) / 100
            };
            self.hp = (self.hp - damage).max(0);
            self.emit(Effect::Hit, f, damage);
            self.foes[i].x += if f.kind == LORD { 68 } else { 111 };
            self.foes[i].stun = if f.kind == LORD { 16 } else { 9 };
        }
    }
    fn offer(&mut self) {
        if self.bank == 0 {
            self.choices = [-1; 3];
            return;
        }
        let limits = [999, 6, 7, 5, 3, 999, 999, 6, 5];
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
            for (i, base) in COOLDOWNS.into_iter().enumerate() {
                self.duration[i] = base * (100 - 8 * self.ranks[FOCUS]) / 100;
                self.cooldown[i] = self.cooldown[i].min(self.duration[i]);
            }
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
            if let Some((i, _)) = self
                .foes
                .iter()
                .enumerate()
                .filter(|(_, e)| e.hp > 0 && e.x <= 520)
                .min_by_key(|(_, e)| e.x)
            {
                self.hit(i, Effect::Ember, power * (1 + self.ranks[EMBER]));
                self.ember = 39;
            }
        }
        self.assault();
        if self.hp > 0 && self.xp >= self.goal {
            self.xp -= self.goal;
            self.level += 1;
            self.goal = (29 + self.level * 4).min(58);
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
    static GAME: RefCell<Run> = RefCell::new(Run::new(1));
}

#[no_mangle]
pub extern "C" fn reset(seed: u32) -> *const i32 {
    GAME.with_borrow_mut(|g| {
        *g = Run::new(seed);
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
