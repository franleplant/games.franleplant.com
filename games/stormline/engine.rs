// STORMLINE • One WASM instance per game. World units are pixels,
// positive Y points down, angles clockwise from east, one tick is 1/60 s.
// All entity storage is fixed so a crowded room cannot cause a memory grow.
use std::f32::consts::{PI, TAU};
use std::ops::{Add, Mul, Sub};
mod campaign;
use campaign::{Arc, Campaign, ARCS, HAZARDS};

const WIDTH: f32 = 1280.;
const HEIGHT: f32 = 720.;
const FOES: usize = 42;
const SHOTS: usize = 192;
const SPEED: f32 = 340.;
const CHASER: u32 = 0;
const SHOOTER: u32 = 1;
const CHARGER: u32 = 2;
const ELITE: u32 = 3;
const BOSS: u32 = 4;

#[derive(Copy, Clone, Default)]
struct V(f32, f32);
impl Add for V {
    type Output = V;
    fn add(self, b: Self) -> V {
        V(self.0 + b.0, self.1 + b.1)
    }
}
impl Sub for V {
    type Output = V;
    fn sub(self, b: Self) -> V {
        V(self.0 - b.0, self.1 - b.1)
    }
}
impl Mul<f32> for V {
    type Output = V;
    fn mul(self, k: f32) -> V {
        V(self.0 * k, self.1 * k)
    }
}
impl V {
    fn dot(self, b: V) -> f32 {
        self.0 * b.0 + self.1 * b.1
    }
    fn len(self) -> f32 {
        self.dot(self).sqrt()
    }
    fn unit(self) -> V {
        self * (1. / self.len().max(0.001))
    }
    fn turn(self) -> V {
        V(-self.1, self.0)
    }
    fn angle(self) -> f32 {
        self.1.atan2(self.0)
    }
    fn heading(angle: f32) -> V {
        V(angle.cos(), angle.sin())
    }
    fn bounds(self, margin: f32) -> V {
        V(
            self.0.clamp(margin, WIDTH - margin),
            self.1.clamp(margin, HEIGHT - margin),
        )
    }
    fn distance_to_link(self, a: V, b: V) -> f32 {
        let line = b - a;
        let t = ((self - a).dot(line) / line.dot(line).max(0.01)).clamp(0., 1.);
        (self - (a + line * t)).len()
    }
}

#[derive(Copy, Clone, Default)]
struct Pilot {
    kit: u32,
    pos: V,
    vel: V,
    angle: f32,
    hp: u32,
    shield: u32,
    dash: u32,
    cooldown: u32,
    revive: u32,
    reload: u32,
}
impl Pilot {
    fn drive(&mut self, dir: V, buttons: i32) {
        let dir = if dir.0.is_finite() && dir.1.is_finite() {
            V(dir.0.clamp(-1., 1.), dir.1.clamp(-1., 1.))
        } else {
            V::default()
        };
        self.shield = self.shield.saturating_sub(1);
        self.cooldown = self.cooldown.saturating_sub(1);
        self.dash = self.dash.saturating_sub(1);
        self.reload = self.reload.saturating_sub(1);
        if self.dash == 0 {
            let strength = dir.len();
            if strength > 0.04 {
                self.angle = dir.angle();
            }
            if self.hp > 0 && buttons & 1 != 0 && self.cooldown == 0 {
                self.dash = 12;
                self.cooldown = if self.kit == 1 { 66 } else { 120 };
                self.shield = self.shield.max(21);
                self.vel = V::heading(self.angle) * 950.;
            } else {
                // A disabled pilot can still drift into rescue range.
                let speed = if self.hp == 0 {
                    95.
                } else if self.kit == 1 {
                    391.
                } else {
                    SPEED
                };
                let desired = dir * (speed / strength.max(1.));
                if self.vel.len() > speed {
                    self.vel = desired;
                }
                self.vel = self.vel + (desired - self.vel) * 0.28;
            }
        }
        let next = self.pos + self.vel * (1. / 60.);
        self.pos = next.bounds(29.);
        // Pushing against a wall must not earn the movement charge bonus.
        if next.0 != self.pos.0 {
            self.vel.0 = 0.;
        }
        if next.1 != self.pos.1 {
            self.vel.1 = 0.;
        }
    }
}

#[derive(Copy, Clone, Default)]
struct Enemy {
    boss: u32,
    mini: bool,
    runner: bool,
    lunge: u32,
    id: u32,
    kind: u32,
    pos: V,
    angle: f32,
    hp: f32,
    max_hp: f32,
    radius: f32,
    flash: u32,
    link: u32,
    tell: f32,
    age: u32,
    attack: u32,
    volley: u32,
}
#[derive(Copy, Clone, Default)]
struct Shot {
    last_hit: u32,
    id: u32,
    side: u32,
    pos: V,
    vel: V,
    angle: f32,
    radius: f32,
    life: u32,
}

struct Game {
    campaign: Campaign,
    arcs: [Arc; ARCS],
    rng: u32,
    difficulty: u32,
    next: u32,
    tick: u32,
    stage: u32,
    age: u32,
    score: u32,
    combo: u32,
    streak: u32,
    charge: f32,
    overload: u32,
    kills: u32,
    status: u32,
    pilots: [Pilot; 2],
    enemies: [Enemy; FOES],
    shots: [Shot; SHOTS],
}
impl Game {
    fn random(&mut self) -> f32 {
        self.rng ^= self.rng << 13;
        self.rng ^= self.rng >> 17;
        self.rng ^= self.rng << 5;
        (self.rng >> 8) as f32 / 16777216.
    }
    fn spawn(&mut self, kind: u32, pos: V) {
        let (radius, hp, attack) = match kind {
            SHOOTER => (24., 58., 115),
            CHARGER => (22., 52., 100),
            ELITE => (39., 205., 130),
            BOSS => (82., 3200. + self.difficulty as f32 * 325., 115),
            _ => (19., 28., 0),
        };
        if let Some(e) = self.enemies.iter_mut().find(|e| e.hp <= 0.) {
            self.next += 1;
            *e = Enemy {
                id: self.next,
                kind,
                pos,
                hp,
                max_hp: hp,
                radius,
                attack,
                angle: (V(640., 360.) - pos).angle(),
                ..Enemy::default()
            };
        }
    }
    fn formation(&mut self, kind: u32, count: u32) {
        let edge = (self.random() * 4.) as u32;
        let center = 0.18 + 0.64 * self.random();
        for i in 0..count {
            let offset = (i as f32 - (count - 1) as f32 * 0.5) * 62.;
            let pos = match edge {
                0 => V(center * WIDTH + offset, -31.),
                1 => V(WIDTH + 31., center * HEIGHT + offset),
                2 => V(center * WIDTH + offset, HEIGHT + 31.),
                _ => V(-31., center * HEIGHT + offset),
            };
            self.spawn(kind, pos);
        }
    }
    fn launch(&mut self, side: u32, pos: V, angle: f32, speed: f32, radius: f32) {
        let storm = self.storm();
        if let Some(s) = self.shots.iter_mut().find(|s| s.life == 0) {
            self.next += 1;
            *s = Shot {
                last_hit: 0,
                id: self.next,
                side,
                pos,
                vel: V::heading(angle)
                    * (speed / 60.)
                    * if side == 2 {
                        1. + 0.08 * self.difficulty as f32 + if storm { 0.10 } else { 0. }
                    } else {
                        1.
                    },
                angle,
                radius,
                life: if side == 2 { 360 } else { 80 },
            };
        }
    }
    fn waves(&mut self) {
        if self.campaign.mission >= 3 {
            self.chapter();
            return;
        }
        if self.stage == 4 {
            if self.age == 1 {
                self.spawn(BOSS, V(640., -80.));
            }
            if self.age % 480 == 380 {
                self.formation(CHASER, 3 + self.difficulty);
                if self.age > 1000 {
                    self.formation(CHARGER, 1);
                }
            }
            return;
        }
        if self.stage == 1 && self.age == 1 {
            // Close opening formation teaches cutting before the first volley.
            self.spawn(CHASER, V(570., 272.));
            self.spawn(CHASER, V(710., 448.));
            self.spawn(CHASER, V(640., 20.));
        }
        if self.age <= 1320 && self.age % 120 == 60 {
            let n = self.age / 120;
            self.formation(CHASER, 2 + self.stage + self.difficulty);
            if self.stage >= 2 || n % 3 == 2 {
                self.formation(SHOOTER, if self.stage == 3 && n % 2 == 0 { 2 } else { 1 });
            }
            if self.stage >= 2 && n % 2 == 0 {
                self.formation(CHARGER, self.stage - 1);
            }
            if self.stage == 3 && n % 3 == 1 {
                self.formation(ELITE, 1);
            }
        }
        if self.age >= 1440 && (self.age >= 1680 || self.enemies.iter().all(|e| e.hp <= 0.)) {
            self.stage += 1;
            self.age = 0;
            self.score += 1000 * self.stage;
            self.enemies.fill(Enemy::default());
            self.shots.fill(Shot::default());
            for p in &mut self.pilots {
                if self.difficulty == 2 && p.hp == 0 {
                    continue;
                }
                p.hp = (p.hp + 2).min(5);
                p.shield = 105;
                p.revive = 0;
            }
        }
    }

    // Seek the far side of a target so the player can sweep the live wire.
    // Prefer nearby targets with space behind them, then dodge incoming shots.
    fn wingman(&self) -> (V, i32) {
        let [friend, me] = self.pilots;
        if me.hp == 0 {
            return ((friend.pos - me.pos).unit(), 0);
        }
        let mut goal = friend.pos + V::heading(self.tick as f32 * 0.009) * 360.;
        let mut best = f32::MAX;
        for e in self.enemies.iter().filter(|e| e.hp > 0.) {
            let delta = e.pos - friend.pos;
            let far = friend.pos + delta.unit() * (delta.len() + 148.).clamp(260., 635.);
            let dest = far.bounds(48.);
            let cost = (dest - me.pos).len() * 0.72
                + (e.pos - me.pos).len() * 0.48
                + delta.len() * 0.5
                + (dest - far).len() * 2.5
                - if e.runner { 300. } else { 0. };
            if cost < best {
                best = cost;
                goal = dest;
            }
        }
        if self.campaign.mission >= 3 {
            goal = self.guide(goal);
        }
        if friend.hp == 0 {
            goal = friend.pos;
        }
        let mut steering = (goal.bounds(45.) - me.pos) * (1. / 96.);
        steering = steering * (1. / steering.len().max(1.));
        let mut danger = false;
        if me.shield == 0 {
            for h in self
                .campaign
                .hazards
                .iter()
                .filter(|h| h.life > 0 && h.life < 68)
            {
                let v = me.pos - h.pos;
                if v.len() < h.radius + 38. {
                    steering = steering + v.unit() * 1.45;
                    danger |= h.life < 42;
                }
            }
            for shot in self.shots.iter().filter(|s| s.life > 0 && s.side == 2) {
                let v = me.pos - shot.pos;
                if v.len() > 125. || shot.vel.dot(v) < 0. {
                    continue;
                }
                let normal = shot.vel.turn().unit();
                let lateral = normal.dot(v);
                if lateral.abs() < 34. {
                    steering = steering + normal * (lateral.signum() * 1.7);
                    danger |= v.len() < 56.;
                }
            }
            for e in self.enemies.iter().filter(|e| e.hp > 0.) {
                let v = me.pos - e.pos;
                let clearance = v.len() - e.radius;
                if clearance < 83. {
                    steering = steering + v.unit() * 1.05 + v.unit().turn() * 0.72;
                    danger |= clearance < 40.;
                }
            }
        }
        (
            steering,
            (danger || (friend.hp == 0 && (goal - me.pos).len() > 285.)) as i32,
        )
    }
    fn pilots(&mut self, inputs: [(V, i32); 2]) {
        self.overload = self.overload.saturating_sub(1);
        if self.charge >= 100.
            && inputs
                .iter()
                .enumerate()
                .any(|(i, (_, b))| self.pilots[i].hp > 0 && b & 2 != 0)
        {
            self.overload = 240;
            self.charge = 0.;
            for s in &mut self.shots {
                if s.side == 2 {
                    s.life = 0;
                }
            }
            let healing = self.pilots.iter().any(|p| p.kit == 4 && p.hp > 0);
            for p in &mut self.pilots {
                p.shield = 240;
                if healing && p.hp > 0 {
                    p.hp = (p.hp + 1).min(5);
                }
            }
        }
        for (i, (dir, buttons)) in inputs.into_iter().enumerate() {
            self.pilots[i].drive(dir, buttons);
            if self.campaign.mission >= 3 && self.pilots[i].dash == 0 {
                self.pilots[i].pos =
                    (self.pilots[i].pos + self.campaign.current * (1. / 60.)).bounds(29.);
            }
        }
        for i in 0..2 {
            let p = self.pilots[i];
            if p.hp == 0 {
                let near = (self.pilots[1 - i].pos - p.pos).len() < 105.;
                self.pilots[i].revive += if near {
                    if self.pilots[1 - i].kit == 4 {
                        16
                    } else {
                        8
                    }
                } else if self.campaign.mission == 2 {
                    0
                } else {
                    1
                };
                if self.pilots[i].revive >= 480 {
                    self.pilots[i].hp = if near { 4 } else { 2 };
                    self.pilots[i].revive = 0;
                    self.pilots[i].shield = 135;
                    if near {
                        self.score += 500;
                    }
                }
            } else if p.reload == 0 {
                let mut best = f32::MAX;
                let mut target = None;
                for e in &self.enemies {
                    if e.hp <= 0. || (e.pos - e.pos.bounds(0.)).len() > 16. {
                        continue;
                    }
                    let distance = (e.pos - p.pos).len() - e.radius;
                    if distance < best {
                        best = distance;
                        target = Some(e.pos);
                    }
                }
                if let Some(pos) = target {
                    let angle = (pos - p.pos).angle();
                    let (radius, speed, reload, fast) = match p.kit {
                        2 => (4., 990., 15, 9),
                        3 => (9., 1550., 28, 16),
                        5 => (6., 1040., 14, 8),
                        _ => (5., 1040., 12, 7),
                    };
                    self.launch(i as u32, p.pos, angle, speed, radius);
                    if p.kit == 2 {
                        for offset in [-0.20, 0.20] {
                            self.launch(i as u32, p.pos, angle + offset, speed, radius);
                        }
                    }
                    self.pilots[i].reload = if self.overload > 0 { fast } else { reload };
                }
            }
        }
    }
    fn hit(&mut self, i: usize) {
        let protection = if self.storm() { 68 } else { 80 };
        let p = &mut self.pilots[i];
        if self.status != 0 || p.hp == 0 || p.shield > 0 || self.overload > 0 {
            return;
        }
        p.hp -= 1;
        p.shield = if p.hp > 0 { protection } else { 0 };
        if p.hp == 0 {
            p.vel = V::default();
        }
        self.combo = 1;
        self.streak = 0;
    }
    fn energy(&mut self, amount: f32) {
        if self.overload == 0 {
            // Reward flying together. A stationary pair can still charge the
            // link slowly. Extra foes at higher difficulties carry less charge.
            let moving = self.pilots.iter().all(|p| p.vel.len() > 70.);
            let gain = if moving { 1.12 } else { 0.46 };
            self.charge = (self.charge
                + amount * gain
                    / (1. + 0.24 * self.difficulty as f32 + if self.storm() { 0.7 } else { 0. }))
            .min(100.);
        }
    }
    fn damage(&mut self, e: &mut Enemy, dmg: f32, link: bool) {
        let shell = e.kind == BOSS && e.boss == 1 && e.tell == 0. && e.link == 0 && !link;
        e.hp -= if shell { dmg * 0.45 } else { dmg };
        e.flash = 6;
        if e.hp > 0. {
            return;
        }
        self.kills += 1;
        self.combo = (self.combo + 1).min(9);
        self.streak = 180;
        let value = match e.kind {
            BOSS => 3000,
            ELITE => 430,
            CHASER => 80,
            _ => 150,
        };
        self.score += value * self.combo * if link { 2 } else { 1 };
        self.energy(if link { 5. } else { 1.5 });
        if e.runner {
            self.runner_killed();
        }
        if e.kind == BOSS {
            if self.campaign.mission < 3 {
                self.status = 1;
            } else {
                // Settle the objective after all hits on this tick. At least
                // one pilot must survive the final salvo to clear a chapter.
                self.campaign.progress = 1;
            }
            self.score += self.pilots.iter().map(|p| p.hp * 500).sum::<u32>();
        }
    }
    fn link_radius(&self) -> f32 {
        if self.pilots.iter().any(|p| p.hp == 0) {
            0.
        } else if self.overload > 0 {
            34.
        } else if self.pilots.iter().any(|p| p.dash > 0) {
            22.
        } else {
            6.
        }
    }

    fn attack(&mut self, e: &mut Enemy, target: V) {
        e.age += 1;
        if e.runner {
            self.runner_move(e);
            return;
        }
        if e.kind == BOSS && e.boss != 0 {
            self.boss_attack(e, target);
            return;
        }
        let delta = target - e.pos;
        let dir = delta.unit();
        e.tell = 0.;
        if e.kind == CHASER {
            let drift = (e.age as f32 * 0.085 + e.id as f32).sin();
            e.angle = delta.angle();
            e.pos = e.pos
                + (dir + dir.turn() * drift * 0.38)
                    * (1.82
                        + self.stage as f32 * 0.35
                        + self.difficulty as f32 * 0.19
                        + if self.storm() { 0.28 } else { 0. });
            return;
        }
        let phase = (e.hp < e.max_hp * 2. / 3.) as u32 + (e.hp < e.max_hp / 3.) as u32;
        let warn = if e.kind == CHARGER { 45 } else { 36 };
        if e.attack > warn && !(e.kind == CHARGER && e.attack > 144) {
            e.angle = delta.angle();
        }
        match e.kind {
            CHARGER => {
                if e.attack > 144 {
                    e.pos = (e.pos + V::heading(e.angle) * 17.).bounds(20.);
                } else if e.attack > warn {
                    e.pos = e.pos + dir * 2.1;
                }
            }
            SHOOTER => {
                if e.attack > warn {
                    let approach = ((delta.len() - 285.) / 110.).clamp(-0.5, 1.);
                    let side = if e.id % 2 == 0 { 1. } else { -1. };
                    e.pos = (e.pos + dir * approach * 2.1 + dir.turn() * side * 0.82).bounds(28.);
                }
            }
            ELITE => e.pos = e.pos + dir * 1.15,
            _ => {
                let t = e.age as f32 / 60.;
                let sway = V(
                    640. + 335. * (t * 0.46).sin(),
                    340. + 172. * (t * 0.93).sin(),
                );
                let movement = sway - e.pos;
                e.pos = e.pos
                    + movement.unit()
                        * movement.len().min(if e.age < 100 {
                            4.8
                        } else {
                            2.5 + phase as f32 * 0.7
                        });
            }
        }
        if e.attack <= warn {
            e.tell = 1. - (e.attack - 1) as f32 / warn as f32;
        }
        e.attack -= 1;
        if e.attack == 0 {
            e.volley += 1;
            e.attack = match e.kind {
                CHARGER => 168,
                SHOOTER => {
                    for n in -1..=1 {
                        self.launch(2, e.pos, e.angle + n as f32 * 0.27, 238., 8.);
                    }
                    147
                }
                ELITE => {
                    for n in 0..12 {
                        self.launch(2, e.pos, e.angle + n as f32 * TAU / 12., 182., 10.);
                    }
                    125
                }
                _ => {
                    // Rotating fans, then aimed bursts from the two fins.
                    if phase > 0 && e.volley % 2 == 0 {
                        for side in [-1., 1.] {
                            let origin = e.pos + V::heading(e.angle + side * PI * 0.5) * 65.;
                            for n in -2..=2 {
                                self.launch(2, origin, e.angle + n as f32 * 0.19, 285., 9.);
                            }
                        }
                    } else {
                        let count = 14 + phase * 3;
                        for n in 0..count {
                            self.launch(
                                2,
                                e.pos,
                                e.angle + (n as f32 + 0.5) * TAU / count as f32,
                                165. + phase as f32 * 25.,
                                10.,
                            );
                        }
                    }
                    116 - phase * 26
                }
            };
        }
    }

    fn enemies(&mut self) {
        for i in 0..FOES {
            let mut e = self.enemies[i];
            if e.hp <= 0. {
                continue;
            }
            e.flash = e.flash.saturating_sub(1);
            e.link = e.link.saturating_sub(1);
            let [a, b] = self.pilots;
            let target = if a.hp == 0 || (b.hp > 0 && (b.pos - e.pos).len() < (a.pos - e.pos).len())
            {
                b
            } else {
                a
            };
            let volley = e.volley;
            self.attack(&mut e, target.pos);
            if self.storm() && e.kind == BOSS && e.volley != volley {
                self.flank(&e);
            }
            if e.hp <= 0. {
                self.enemies[i] = e;
                continue;
            }
            // Keep formations readable even as they converge on the same pilot.
            if e.kind != BOSS {
                for (j, other) in self.enemies.iter().enumerate() {
                    if i == j || other.hp <= 0. {
                        continue;
                    }
                    let offset = e.pos - other.pos;
                    let overlap = (other.radius + e.radius) * 0.93 - offset.len();
                    if overlap > 0. {
                        e.pos = e.pos + offset.unit() * overlap * 0.23;
                    }
                }
            }
            let width = self.link_radius();
            if width > 0. && e.pos.distance_to_link(a.pos, b.pos) <= width + e.radius {
                // Rearm after 0.3s away so repeated crossings beat camping.
                let first = e.link == 0;
                e.link = 18;
                if first {
                    self.energy(9.);
                }
                if first || self.tick % 6 == 0 {
                    let boost = if self.overload > 0 {
                        2.6
                    } else if width > 6. {
                        1.65
                    } else {
                        1.
                    };
                    let paired = if self.campaign.paired > 0 { 2. } else { 1. };
                    self.damage(&mut e, paired * boost * if first { 32. } else { 5. }, true);
                    self.energy(0.65);
                }
            }
            if e.hp > 0. {
                for side in 0..2 {
                    if (e.pos - self.pilots[side].pos).len() < e.radius + 16. {
                        self.hit(side);
                    }
                }
            }
            self.enemies[i] = e;
        }
    }
    fn projectiles(&mut self) {
        for i in 0..SHOTS {
            let mut s = self.shots[i];
            if s.life == 0 {
                continue;
            }
            s.pos = s.pos + s.vel;
            s.life -= 1;
            if (s.pos - s.pos.bounds(0.)).len() > 45. {
                s.life = 0;
            }
            if s.side == 2 {
                let width = self.link_radius();
                if width > 6.
                    && s.pos
                        .distance_to_link(self.pilots[0].pos, self.pilots[1].pos)
                        <= width + s.radius
                {
                    self.energy(4.);
                    self.score += 40 * self.combo;
                    // Dash catches can be slung at another attacker. Reuse the
                    // projectile slot so a dense fan cannot exhaust the pool.
                    if self.pilots.iter().any(|p| p.dash > 0) {
                        self.counterfire();
                        let mut nearest = f32::MAX;
                        let mut target = s.vel * -1.;
                        for e in self.enemies.iter().filter(|e| e.hp > 0.) {
                            let delta = e.pos - s.pos;
                            let distance = delta.len() - e.radius;
                            if distance < nearest {
                                target = delta;
                                nearest = distance;
                            }
                        }
                        s.angle = target.angle();
                        s.vel = V::heading(s.angle) * 13.;
                        s.side = 3;
                        s.life = 110;
                    } else {
                        s.life = 0;
                    }
                } else {
                    for side in 0..2 {
                        let p = self.pilots[side];
                        if p.hp > 0 && (p.pos - s.pos).len() < 16. + s.radius {
                            self.hit(side);
                            s.life = 0;
                            break;
                        }
                    }
                }
            } else {
                for j in 0..FOES {
                    let mut e = self.enemies[j];
                    if e.hp > 0.
                        && s.last_hit != e.id
                        && (e.pos - s.pos).len() < e.radius + s.radius
                    {
                        let dmg = if s.side == 3 {
                            35.
                        } else if s.radius == 9. {
                            23.
                        } else if s.radius == 4. {
                            5.
                        } else if e.kind == ELITE {
                            3.
                        } else {
                            7.
                        };
                        self.damage(&mut e, dmg, false);
                        self.enemies[j] = e;
                        if s.side != 3 && s.radius == 6. {
                            self.chain(j);
                        }
                        if s.side != 3 && s.radius == 9. {
                            s.last_hit = e.id;
                        } else {
                            s.life = 0;
                        }
                        break;
                    }
                }
            }
            self.shots[i] = s;
        }
    }
    fn step(&mut self, a: (V, i32), b: (V, i32)) {
        if self.status != 0 {
            return;
        }
        self.tick += 1;
        self.age += 1;
        for arc in &mut self.arcs {
            arc.life = arc.life.saturating_sub(1);
        }
        if self.streak > 0 {
            self.streak -= 1;
            if self.streak == 0 {
                self.combo = 1;
            }
        }
        self.waves();
        let b = if b.1 < 0 {
            let mut ai = self.wingman();
            if self.storm() && self.mirror_dash(a.1) {
                ai.1 |= 1;
            }
            ai
        } else {
            b
        };
        self.pilots([a, b]);
        if self.storm() {
            self.pair_dashes();
        }
        self.enemies();
        self.projectiles();
        if self.campaign.mission >= 3 && self.status == 0 {
            self.resolve_chapter();
        }
        if self.status == 0 && self.pilots.iter().all(|p| p.hp == 0) {
            self.status = 2;
        }
    }
}

// Plain numeric fields, no pointers. The host enters the module synchronously
// and the module has no imports, so no calls can re-enter while borrowed.
static mut GAME: Game = unsafe { std::mem::zeroed() };
const WORDS: usize = 31 + FOES * 10 + SHOTS * 6 + 17 + FOES + HAZARDS * 6 + ARCS * 5;
static mut OUTPUT: [f32; WORDS] = [0.; WORDS];

#[no_mangle]
pub extern "C" fn reset(seed: u32, mission: u32, kit_a: u32, kit_b: u32) {
    let game = unsafe { &mut *(&raw mut GAME) };
    *game = unsafe { std::mem::zeroed() };
    game.rng = seed.max(1);
    let mission = if mission <= 26 { mission } else { 0 };
    game.campaign.mission = mission;
    game.campaign.integrity = 100;
    let base = if game.storm() { mission - 12 } else { mission };
    game.difficulty = match base {
        0..=2 => mission,
        3..=6 => 0,
        7..=11 => 1,
        _ => 2,
    };
    game.stage = 1;
    game.combo = 1;
    for (i, p) in game.pilots.iter_mut().enumerate() {
        let kit = [kit_a, kit_b][i];
        p.kit = if kit <= 5 { kit } else { 0 };
        p.pos = V(400. + 480. * i as f32, 360.);
        p.angle = if i == 0 { 0. } else { PI };
        p.hp = 5;
        p.shield = 90;
    }
    if mission >= 3 {
        game.begin_wave();
    }
}
#[no_mangle]
pub extern "C" fn tick(ax: f32, ay: f32, a: i32, bx: f32, by: f32, b: i32) {
    let game = unsafe { &mut *(&raw mut GAME) };
    game.step((V(ax, ay), a), (V(bx, by), b));
}
#[no_mangle]
pub extern "C" fn data() -> *const f32 {
    (&raw const OUTPUT).cast()
}
#[no_mangle]
pub extern "C" fn snapshot(legacy: u32) -> usize {
    let g = unsafe { &*(&raw const GAME) };
    let out = unsafe { &mut *(&raw mut OUTPUT) };
    let seconds = |t: u32| t as f32 / 60.;
    out[..11].copy_from_slice(&[
        seconds(g.tick),
        g.stage as f32,
        seconds(g.age),
        (g.score * (2 + g.difficulty) * if g.storm() { 3 } else { 2 } / 4) as f32,
        g.combo as f32,
        g.charge,
        seconds(g.overload),
        g.kills as f32,
        g.status as f32,
        0.,
        0.,
    ]);
    let mut i = 11;
    for p in &g.pilots {
        out[i..i + 10].copy_from_slice(&[
            p.pos.0,
            p.pos.1,
            p.vel.0,
            p.vel.1,
            p.angle,
            p.hp as f32,
            seconds(p.shield),
            seconds(p.dash),
            seconds(p.cooldown),
            p.revive as f32 / 480.,
        ]);
        i += 10;
    }
    for e in g.enemies.iter().filter(|e| e.hp > 0.) {
        out[9] += 1.;
        out[i..i + 10].copy_from_slice(&[
            e.id as f32,
            e.kind as f32,
            e.pos.0,
            e.pos.1,
            e.angle,
            e.hp,
            e.max_hp,
            e.radius,
            seconds(e.flash),
            e.tell,
        ]);
        i += 10;
    }
    for s in g.shots.iter().filter(|s| s.life > 0) {
        out[10] += 1.;
        out[i..i + 6].copy_from_slice(&[
            s.id as f32,
            s.side as f32,
            s.pos.0,
            s.pos.1,
            s.angle,
            s.radius,
        ]);
        i += 6;
    }
    if legacy == 0 {
        i += g.trailer(&mut out[i..]);
    }
    i
}
