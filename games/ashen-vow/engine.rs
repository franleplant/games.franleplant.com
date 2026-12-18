// One fixed step is 1/30 second. All distances are tenths of an arena unit.
// The hero is the origin. Each monster advances along a spoke, in degrees.
use std::cell::RefCell;

const CAPACITY: usize = 56;
const WAVE: i32 = 660;
const SWORD_REACH: i32 = 2820;
const COOLDOWNS: [i32; 4] = [210, 300, 240, 420];
const SKELETON: i32 = 1;
const HOUND: i32 = 2;
const SHADE: i32 = 3;
const BRUTE: i32 = 4;
const KING: i32 = 5;

// The first part of Battle is the read-only view consumed by sim.ts.
// All exported records are C layout with only 32-bit integers.
#[derive(Clone, Copy, Default)]
#[repr(C)]
struct Enemy {
    id: i32,
    kind: i32,
    angle: i32,
    radius: i32,
    hp: i32,
    max_hp: i32,
    windup: i32,
    ice: i32,
    flash: i32,
}

#[derive(Clone, Copy, Default)]
#[repr(C)]
struct Event {
    kind: i32,
    angle: i32,
    radius: i32,
    value: i32,
    target: i32,
}

#[repr(C)]
struct Battle {
    tick: i32,
    wave: i32,
    wave_time: i32,
    kills: i32,
    hp: i32,
    max_hp: i32,
    level: i32,
    xp: i32,
    goal: i32,
    ward: i32,
    facing: i32,
    cooldown: [i32; 4],
    duration: [i32; 4],
    choices: [i32; 3],
    ranks: [i32; 9],
    enemies: [Enemy; CAPACITY],
    event_count: i32,
    events: [Event; 256],
    // Private state
    rng: u32,
    serial: i32,
    spawn_in: i32,
    swing_in: i32,
    impact_in: i32,
    meteors: [Enemy; 3],
}

const EDGE: usize = 0;
const HASTE: usize = 1;
const CRIT: usize = 2;
const CLEAVE: usize = 3;
const LEECH: usize = 4;
const VIGOR: usize = 5;
const ARCANA: usize = 6;
const FOCUS: usize = 7;
const ARMOR: usize = 8;

impl Battle {
    fn new(seed: u32) -> Self {
        let mut b = Self {
            tick: 0,
            wave: 1,
            wave_time: 0,
            kills: 0,
            hp: 350,
            max_hp: 350,
            level: 1,
            xp: 0,
            goal: 45,
            ward: 0,
            facing: 0,
            cooldown: [0; 4],
            duration: COOLDOWNS,
            choices: [-1; 3],
            ranks: [0; 9],
            enemies: [Enemy::default(); CAPACITY],
            event_count: 0,
            events: [Event::default(); 256],
            rng: seed.max(1),
            serial: 0,
            spawn_in: 6,
            swing_in: 3,
            impact_in: 0,
            meteors: [Enemy::default(); 3],
        };
        // Start in the thick of battle with enemies at staggered ranges.
        for i in 0..22 {
            b.spawn(if i % 4 == 3 { HOUND } else { SKELETON });
            b.enemies[i].radius = 1780 + (i as i32 * 431) % 2770;
        }
        b
    }

    fn rand(&mut self, n: i32) -> i32 {
        self.rng ^= self.rng << 13;
        self.rng ^= self.rng >> 17;
        self.rng ^= self.rng << 5;
        (self.rng % n as u32) as i32
    }

    fn emit(&mut self, kind: i32, at: Enemy, value: i32) {
        self.events[self.event_count as usize] = Event {
            kind,
            angle: at.angle,
            radius: at.radius,
            value,
            target: at.kind,
        };
        self.event_count += 1;
    }

    fn spawn(&mut self, kind: i32) {
        let Some(i) = self.enemies.iter().position(|e| e.hp <= 0) else {
            return;
        };
        self.serial += 1;
        let w = self.wave - 1;
        let base = [0, 32, 23, 53, 108, 850][kind as usize];
        let hp = base * (100 + 14 * w + w * w + (w - 5).max(0).pow(3) / 2) / 100;
        // A golden-angle sequence spreads each group around the full circle.
        let angle = if kind == KING {
            270
        } else {
            (137 * self.serial + self.rand(29)) % 360
        };
        self.enemies[i] = Enemy {
            id: self.serial,
            kind,
            angle,
            radius: 4450,
            hp,
            max_hp: hp,
            windup: if kind == KING { 75 } else { 18 + self.rand(19) },
            ..Enemy::default()
        };
    }

    fn advance_wave(&mut self) {
        self.wave_time += 1;
        let boss_alive = self.enemies.iter().any(|e| e.hp > 0 && e.kind == KING);
        if self.wave_time >= WAVE && !boss_alive {
            self.wave += 1;
            self.wave_time = 0;
            self.heal(self.max_hp / 10);
        }
        if self.wave % 3 == 0 && self.wave_time == 0 {
            self.spawn(KING);
        }
        self.spawn_in -= 1;
        // Reserve a slot for the next king.
        if self.spawn_in <= 0 && self.enemies.iter().filter(|e| e.hp <= 0).count() > 1 {
            let roll = self.rand(100);
            let kind = match roll {
                0..=9 if self.wave >= 2 => BRUTE,
                10..=23 if self.tick > 240 => SHADE,
                24..=49 => HOUND,
                _ => SKELETON,
            };
            self.spawn(kind);
            self.spawn_in = if self.enemies.iter().filter(|e| e.hp > 0).count() < 15 {
                3
            } else {
                (8 - self.wave / 4).max(4)
            };
        }
    }

    fn heal(&mut self, amount: i32) {
        self.hp = (self.hp + amount).min(self.max_hp);
    }

    fn hit(&mut self, i: usize, damage: i32, source: i32) {
        let e = self.enemies[i];
        let crit = self.rand(100) < 18 + self.ranks[CRIT] * 10;
        let amount = damage * (94 + self.rand(13)) / 100
            * if crit { 2 } else { 1 }
            * if e.ice > 0 { 2 } else { 1 };
        self.enemies[i].hp -= amount;
        self.enemies[i].flash = 4;
        // Sign encodes a critical. Negative target kind indicates a killing blow.
        let dead = self.enemies[i].hp <= 0;
        let mut target = e;
        if dead {
            target.kind = -e.kind;
            self.kills += 1;
            self.xp += [0, 1, 1, 2, 3, 12][e.kind as usize];
            self.heal(self.ranks[LEECH]);
        }
        self.emit(source, target, if crit { -amount } else { amount });
    }

    fn swing(&mut self, power: i32) {
        self.swing_in -= 1;
        if self.swing_in > 0 {
            return;
        }
        let Some((first, &victim)) = self
            .enemies
            .iter()
            .enumerate()
            .filter(|(_, e)| e.hp > 0 && e.radius < SWORD_REACH)
            .min_by_key(|(_, e)| e.radius)
        else {
            return;
        };
        self.swing_in = 12 - self.ranks[HASTE];
        self.facing = victim.angle;
        self.hit(first, power, 1);
        // Sweep adjacent enemies in the same arc, nearest first.
        let mut struck = 1u64 << first;
        for _ in 0..2 + self.ranks[CLEAVE] {
            let next = self
                .enemies
                .iter()
                .enumerate()
                .filter(|(i, e)| {
                    let diff = (e.angle - victim.angle).abs();
                    e.hp > 0
                        && struck & (1u64 << i) == 0
                        && e.radius < SWORD_REACH
                        && diff.min(360 - diff) <= 53 + 7 * self.ranks[CLEAVE]
                })
                .min_by_key(|(_, e)| e.radius);
            let Some((i, _)) = next else { break };
            struck |= 1u64 << i;
            self.hit(i, power * 4 / 5, 2);
        }
    }

    fn cast(&mut self, skill: usize, power: i32) {
        if skill >= 4 || self.cooldown[skill] > 0 {
            return;
        }
        if skill != 3 && !self.enemies.iter().any(|e| e.hp > 0) {
            return;
        }
        self.cooldown[skill] = self.duration[skill];
        match skill {
            0 => {
                // Lock three impacts to different groups, prioritizing a boss.
                self.impact_in = 13;
                self.meteors = [Enemy::default(); 3];
                for j in 0..3 {
                    let Some(&e) = self
                        .enemies
                        .iter()
                        .filter(|e| {
                            e.hp > 0 && self.meteors[..j].iter().all(|m| distance(m, e) > 1750.)
                        })
                        .min_by_key(|e| if e.kind == KING { 0 } else { e.radius })
                    else {
                        break;
                    };
                    self.meteors[j] = e;
                    self.emit(3, e, 0);
                }
            }
            1 => {
                self.emit(4, Enemy::default(), 0);
                for e in &mut self.enemies {
                    if e.hp > 0 {
                        e.ice = 90
                    }
                }
            }
            2 => {
                // Chain lightning seeks high-health enemies first.
                let mut struck = 0u64;
                for _ in 0..8 {
                    let Some((i, _)) = self
                        .enemies
                        .iter()
                        .enumerate()
                        .filter(|(i, e)| e.hp > 0 && struck & (1u64 << i) == 0)
                        .max_by_key(|(_, e)| e.hp)
                    else {
                        break;
                    };
                    struck |= 1u64 << i;
                    self.hit(i, power * 3, 5);
                }
            }
            _ => {
                let old = self.hp;
                self.heal(self.max_hp * 2 / 5);
                self.ward = 60;
                self.emit(6, Enemy::default(), self.hp - old);
            }
        }
    }

    fn impact(&mut self, power: i32) {
        if self.impact_in == 0 {
            return;
        }
        self.impact_in -= 1;
        if self.impact_in != 0 {
            return;
        }
        for m in self.meteors {
            if m.hp == 0 {
                continue;
            }
            self.emit(7, m, 0);
            for i in 0..CAPACITY {
                let e = self.enemies[i];
                if e.hp > 0 && distance(&m, &e) <= 1820. {
                    self.hit(i, power * 5, 8);
                }
            }
        }
    }

    fn assault(&mut self) {
        for i in 0..CAPACITY {
            let e = &mut self.enemies[i];
            if e.hp <= 0 {
                continue;
            }
            e.flash = (e.flash - 1).max(0);
            if e.ice > 0 {
                e.ice -= 1;
                continue;
            }
            let k = e.kind as usize;
            // Even a distant shade must enter sword range to attack.
            let reach = ([0, 910, 820, 2560, 1190, 1770][k] + e.id % 5 * 54).min(SWORD_REACH - 1);
            if e.radius > reach {
                e.radius = (e.radius - [0, 15, 27, 12, 11, 17][k] - self.wave.min(12)).max(reach);
                continue;
            }
            e.windup -= 1;
            if e.windup > 0 {
                continue;
            }
            e.windup = [0, 49, 38, 79, 64, 116][k];
            let attacker = *e;
            let base = [0, 6, 5, 9, 16, 77][k];
            let damage = if self.ward > 0 {
                0
            } else {
                (base
                    * (95 + self.wave * 5 + (self.wave - 10).max(0).pow(2))
                    * (100 - self.ranks[ARMOR] * 10)
                    / 10000)
                    .max(1)
            };
            self.hp = (self.hp - damage).max(0);
            self.emit(9, attacker, damage);
            if self.hp == 0 {
                return;
            }
        }
    }

    fn level_up(&mut self) {
        self.level += 1;
        self.xp -= self.goal;
        self.goal = (61 + self.level * 8).min(195);
        self.max_hp += 15;
        self.heal(40);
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
        if slot >= 3 || self.choices[0] < 0 {
            return;
        }
        let choice = self.choices[slot] as usize;
        self.ranks[choice] += 1;
        if choice == VIGOR {
            self.max_hp += 90;
            self.heal(90);
        }
        if choice == FOCUS {
            for i in 0..4 {
                self.duration[i] = COOLDOWNS[i] * (100 - 7 * self.ranks[FOCUS]) / 100;
                self.cooldown[i] = self.cooldown[i].min(self.duration[i]);
            }
        }
        self.choices = [-1; 3];
    }

    fn step(&mut self, skill: usize) {
        self.event_count = 0;
        if self.hp == 0 || self.choices[0] >= 0 {
            return;
        }
        self.tick += 1;
        self.advance_wave();
        self.ward = (self.ward - 1).max(0);
        for cd in &mut self.cooldown {
            *cd = (*cd - 1).max(0);
        }
        let power = 28 + 3 * (self.level - 1);
        let magic = power * (100 + 40 * self.ranks[ARCANA]) / 100;
        self.cast(skill, magic);
        self.impact(magic);
        self.swing(power * (100 + 28 * self.ranks[EDGE]) / 100);
        self.assault();
        if self.xp >= self.goal && self.hp > 0 {
            self.level_up()
        }
    }
}

fn distance(a: &Enemy, b: &Enemy) -> f32 {
    let angle = ((a.angle - b.angle) as f32).to_radians();
    let (r, s) = (a.radius as f32, b.radius as f32);
    (r * r + s * s - 2. * r * s * angle.cos()).sqrt()
}

thread_local! {
    static GAME: RefCell<Battle> = RefCell::new(Battle::new(1));
}

#[no_mangle]
pub extern "C" fn reset(seed: u32) -> *const i32 {
    GAME.with_borrow_mut(|b| {
        *b = Battle::new(seed);
        &b.tick as *const i32
    })
}

#[no_mangle]
pub extern "C" fn step(skill: usize) {
    GAME.with_borrow_mut(|b| b.step(skill));
}

#[no_mangle]
pub extern "C" fn grant(slot: usize) {
    GAME.with_borrow_mut(|b| b.grant(slot));
}
