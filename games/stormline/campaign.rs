// The Lightkeepers. Each chapter has three objective waves followed by a named
// boss. Progress, failure, friendly AI and moving hazards all run on the same
// authoritative tick in the solo browser and multiplayer Worker.
use super::*;

const LIGHT: u32 = 1;
const ESCORT: u32 = 2;
const INTERCEPT: u32 = 3;
const SURVIVE: u32 = 4;
const REFLECT: u32 = 5;
const HUNT: u32 = 6;
const FINAL: u32 = 7;
const LEVIATHAN: u32 = 0;
const BASTION: u32 = 1;
const VESPER: u32 = 2;
const RAZOR: u32 = 3;
const CATHEDRAL: u32 = 4;
const ECLIPSE: u32 = 5;
pub(super) const HAZARDS: usize = 24;
pub(super) const ARCS: usize = 12;

#[derive(Default, Copy, Clone)]
pub(super) struct Arc {
    from: V,
    to: V,
    pub life: u32,
}
#[derive(Default, Copy, Clone)]
pub(super) struct Hazard {
    id: u32,
    pub pos: V,
    pub radius: f32,
    pub life: u32,
}
pub(super) struct Campaign {
    pub mission: u32,
    pub progress: u32,
    pub integrity: u32,
    pub current: V,
    pub hazards: [Hazard; HAZARDS],
    pub paired: u32,
    last_dash: [u32; 2],
    mode: u32,
    goal: u32,
    limit: u32,
    beacon: V,
    charge: u32,
    still: [u32; 2],
    repair: u32,
}

// The third column means number of targets, or seconds for timed survival
// and escort waves. There is no time limit on hunts or intercepts.
#[derive(Copy, Clone)]
struct Wave(u32, u32, u32);
const fn light(n: u32, seconds: u32) -> Wave {
    Wave(LIGHT, seconds, n)
}
const fn escort(seconds: u32) -> Wave {
    Wave(ESCORT, seconds, seconds)
}
const fn intercept(n: u32) -> Wave {
    Wave(INTERCEPT, 0, n)
}
const fn survive(seconds: u32) -> Wave {
    Wave(SURVIVE, seconds, seconds)
}
const fn reflect(n: u32, seconds: u32) -> Wave {
    Wave(REFLECT, seconds, n)
}
const fn hunt(kind: u32) -> Wave {
    Wave(HUNT, kind, 1)
}
const fn boss(kind: u32) -> Wave {
    Wave(FINAL, kind, 1)
}
const CHAPTERS: [[Wave; 4]; 12] = [
    [light(5, 50), survive(26), light(7, 62), boss(BASTION)],
    [escort(30), light(6, 56), escort(38), boss(VESPER)],
    [intercept(10), survive(35), intercept(14), boss(RAZOR)],
    [survive(38), hunt(BASTION), light(7, 60), boss(LEVIATHAN)],
    [
        reflect(9, 55),
        intercept(13),
        reflect(13, 60),
        boss(CATHEDRAL),
    ],
    [light(7, 60), escort(42), hunt(VESPER), boss(BASTION)],
    [survive(44), intercept(16), hunt(RAZOR), boss(VESPER)],
    [escort(40), reflect(14, 60), escort(50), boss(CATHEDRAL)],
    [hunt(LEVIATHAN), light(8, 65), hunt(CATHEDRAL), boss(RAZOR)],
    [reflect(16, 62), survive(52), hunt(BASTION), boss(LEVIATHAN)],
    [intercept(20), hunt(RAZOR), reflect(18, 70), boss(CATHEDRAL)],
    [hunt(BASTION), hunt(VESPER), hunt(LEVIATHAN), boss(ECLIPSE)],
];
const LIGHT_TICKS: u32 = 84;
const LIGHT_RADIUS: f32 = 62.;
const ESCORT_RADIUS: f32 = 44.;

impl Game {
    pub(super) fn storm(&self) -> bool {
        self.campaign.mission >= 15
    }
    fn chapter_number(&self) -> u32 {
        (self.campaign.mission - 3) % 12 + 1
    }
    // Each successful dash can be paired only once. Use actual launch ticks
    // rather than requests, which may arrive during a cooldown or rescue.
    pub(super) fn pair_dashes(&mut self) {
        let c = &mut self.campaign;
        c.paired = c.paired.saturating_sub(1);
        for i in 0..2 {
            if self.pilots[i].dash == 12 {
                c.last_dash[i] = self.tick;
            }
        }
        let [a, b] = c.last_dash;
        if a > 0 && b > 0 && a.abs_diff(b) <= 36 {
            c.last_dash = [0, 0];
            c.paired = 36;
            if self.overload == 0 {
                self.charge = (self.charge + 20.).min(100.);
            }
        }
    }
    pub(super) fn mirror_dash(&self, buttons: i32) -> bool {
        let p = self.pilots[0];
        let recent = self.campaign.last_dash[0];
        p.hp > 0
            && ((buttons & 1 != 0 && p.cooldown <= 1) || (recent > 0 && self.tick - recent <= 36))
    }
    // Side batteries fire on the same telegraph as the main attack. Their
    // converging salvos leave the central line open for a paired dash.
    pub(super) fn flank(&mut self, e: &Enemy) {
        let normal = V::heading(e.angle).turn();
        for side in [-1., 1.] {
            let origin = e.pos + normal * (e.radius * side);
            self.fan(
                origin,
                e.angle - 0.50 * side,
                0.24,
                if e.hp < e.max_hp * 0.5 { 4 } else { 3 },
                226.,
                8.,
            );
        }
    }
    pub(super) fn begin_wave(&mut self) {
        let level = self.chapter_number();
        let Wave(mode, parameter, goal) = CHAPTERS[level as usize - 1][self.stage as usize - 1];
        let c = &mut self.campaign;
        c.hazards.fill(Hazard::default());
        c.mode = mode;
        c.goal = goal;
        c.progress = 0;
        c.integrity = 100;
        c.charge = 0;
        c.repair = 0;
        c.still = [0, 0];
        c.paired = 0;
        c.last_dash = [0, 0];
        c.current = V::default();
        c.limit = if mode >= HUNT { 0 } else { parameter * 60 };
        c.beacon = if mode == ESCORT {
            V(175., 360.)
        } else {
            V(640., 360.)
        };
        if mode >= HUNT {
            let storm = self.storm();
            self.spawn(BOSS, V(640., -75.));
            let e = &mut self.enemies[0];
            e.boss = parameter;
            e.mini = mode == HUNT;
            e.radius =
                [82., 87., 73., 67., 98., 95.][parameter as usize] * if e.mini { 0.76 } else { 1. };
            e.max_hp = if e.mini {
                1810. + level as f32 * 85.
            } else {
                3700. + level as f32 * 170. + if parameter == ECLIPSE { 1000. } else { 0. }
            };
            if storm {
                e.max_hp *= 1.18;
            }
            e.hp = e.max_hp;
            e.attack = 110;
        }
    }
    fn next_wave(&mut self) {
        self.stage += 1;
        self.age = 0;
        self.enemies.fill(Enemy::default());
        self.shots.fill(Shot::default());
        self.arcs.fill(Arc::default());
        let repair = if self.storm() { 1 } else { 2 };
        for p in &mut self.pilots {
            p.hp = (p.hp + repair).min(5);
            p.revive = 0;
            p.shield = 135;
            p.cooldown = 0;
        }
        self.begin_wave();
    }
    // A moving waypoint guides the CPU to the far side of a lit circle.
    // If the player is almost centered, let the wingmate keep fighting.
    pub(super) fn guide(&self, goal: V) -> V {
        let c = &self.campaign;
        let pilot = self.pilots[0];
        if c.mode == LIGHT && c.still[0] < 75 || c.mode == ESCORT && c.integrity < 90 {
            let delta = c.beacon - pilot.pos;
            if delta.len() > 50. && (c.mode == ESCORT || delta.len() < 375.) {
                return (c.beacon + delta.unit() * 145.).bounds(40.);
            }
        }
        if c.mode == REFLECT && (goal - pilot.pos).len() < 360. {
            return V(WIDTH - pilot.pos.0, HEIGHT - pilot.pos.1);
        }
        goal
    }
    fn marker(&self) -> f32 {
        match self.campaign.mode {
            LIGHT => LIGHT_RADIUS,
            ESCORT => ESCORT_RADIUS,
            _ => 0.,
        }
    }
    fn mine(&mut self, pos: V, radius: f32) {
        if let Some(h) = self.campaign.hazards.iter_mut().find(|h| h.life == 0) {
            self.next += 1;
            *h = Hazard {
                id: self.next,
                pos: pos.bounds(38.),
                radius,
                life: 93,
            };
        }
    }
    fn pattern(&mut self) {
        let level = self.chapter_number();
        let t = self.age as f32 / 60.;
        let mode = self.campaign.mode;
        // The storm rotates in exposed waters. A stronger alternating
        // crosscurrent pulls the team across the intercept lanes.
        let v = match mode {
            SURVIVE => V::heading(t * (0.42 + 0.018 * level as f32)) * (56. + level as f32 * 5.),
            INTERCEPT => V(-23., (t * 0.8).sin() * 58.),
            ESCORT => V(35., (t * 0.65).sin() * 36.),
            REFLECT => V(32. * t.sin(), 26. * (t * 0.7).cos()),
            LIGHT if level >= 4 => V::heading(t * 0.52) * 42.,
            _ if level >= 9 => V::heading(t * 0.28) * 32.,
            _ => V::default(),
        };
        self.campaign.current = v;
        if self.storm() {
            // The front sweeps across the arena and lays three depth charges
            // along the live tether. Break formation before the detonation.
            self.campaign.current = v * 1.2 + V::heading(t * 0.83) * 49.;
            if self.age % 192 == 105 {
                let [a, b] = self.pilots;
                for fraction in [0.04, 0.50, 0.96] {
                    self.mine(a.pos + (b.pos - a.pos) * fraction, 83.);
                }
            }
        }
        // A stationary wake attracts depth charges. There is time to see
        // the warning and leave before the blast, even with a slow kit.
        for i in 0..2 {
            let p = self.pilots[i];
            let still = if p.hp > 0 && p.vel.len() < 24. {
                self.campaign.still[i] + 1
            } else {
                0
            };
            self.campaign.still[i] = still;
            if still >= 150 && still % 150 == 0 {
                self.mine(p.pos, 86.);
            }
        }
        if mode == ESCORT {
            let x = self.age as f32 / self.campaign.limit as f32;
            self.campaign.beacon = V(
                175. + 930. * x,
                360. + (t * 0.39).sin() * 123. + (t * 0.87).sin() * (level as f32 * 4.),
            );
        }
        if mode == LIGHT && level >= 4 {
            let center = self.campaign.beacon;
            self.campaign.beacon =
                (center + V::heading(t * 1.4) * if level >= 9 { 1.25 } else { 0.65 }).bounds(85.);
        }
        if mode == SURVIVE {
            let period = 147 - level * 5;
            if self.age % period == 55 {
                let n = self.age / period;
                let radius = 63. + level as f32 * 2.;
                if n % 3 == 0 {
                    for p in self.pilots {
                        self.mine(p.pos, radius);
                    }
                } else if n % 3 == 1 {
                    // A row of depth charges with a navigable gap.
                    let gap = (self.random() * 5.) as u32;
                    let y = 145. + 430. * self.random();
                    for k in 0..6 {
                        if k != gap {
                            self.mine(V(108. + k as f32 * 211., y), radius + 25.);
                        }
                    }
                } else {
                    let center = (self.pilots[0].pos + self.pilots[1].pos) * 0.5;
                    for i in 0..5 {
                        self.mine(center + V::heading(TAU * i as f32 / 5. + t) * 160., radius);
                    }
                }
            }
        } else if level >= 6 && self.age % 219 == 122 && mode < HUNT {
            self.mine(self.pilots[(self.age / 219 % 2) as usize].pos, 74.);
        }
    }
    fn spawn_runner(&mut self) {
        let escort = self.campaign.mode == ESCORT;
        let pos = if escort {
            let edge = (self.random() * 3.) as u32;
            match edge {
                0 => V(WIDTH + 20., 100. + self.random() * 520.),
                1 => V(140. + self.random() * 1000., -20.),
                _ => V(140. + self.random() * 1000., HEIGHT + 20.),
            }
        } else {
            V(-20., 100. + self.random() * 520.)
        };
        let id = self.next + 1;
        self.spawn(CHARGER, pos);
        if let Some(e) = self.enemies.iter_mut().find(|e| e.id == id) {
            e.runner = true;
            e.hp = if escort { 28. } else { 44. };
            e.max_hp = e.hp;
        }
    }
    pub(super) fn runner_move(&mut self, e: &mut Enemy) {
        let escort = self.campaign.mode == ESCORT;
        let dir = if escort {
            (self.campaign.beacon - e.pos).unit()
        } else {
            V(1., (e.age as f32 * 0.044 + e.id as f32).sin() * 0.36)
        };
        e.angle = dir.angle();
        e.pos =
            e.pos + dir * (if escort { 1.45 } else { 2.75 } + self.chapter_number() as f32 * 0.042);
        if (escort && (e.pos - self.campaign.beacon).len() <= ESCORT_RADIUS + 12.)
            || (!escort && e.pos.0 > WIDTH + 16.)
        {
            e.hp = 0.;
            self.campaign.integrity =
                self.campaign
                    .integrity
                    .saturating_sub(if escort { 20 } else { 25 });
        }
    }
    pub(super) fn runner_killed(&mut self) {
        if self.campaign.mode == INTERCEPT {
            self.campaign.progress = (self.campaign.progress + 1).min(self.campaign.goal);
        }
        self.score += 1200;
        self.energy(5.);
    }
    pub(super) fn counterfire(&mut self) {
        if self.campaign.mode == REFLECT {
            self.campaign.progress = (self.campaign.progress + 1).min(self.campaign.goal);
            self.score += 1750;
        }
    }
    pub(super) fn chapter(&mut self) {
        let mode = self.campaign.mode;
        let level = self.chapter_number();
        self.pattern();
        let t = self.age;
        if self.storm() && t % 365 == 175 {
            self.formation(
                if mode >= HUNT || t % 730 == 175 {
                    SHOOTER
                } else {
                    CHARGER
                },
                1,
            );
        }
        if mode >= HUNT {
            if t % 440 == 360 {
                self.formation(CHASER, 3 + self.difficulty);
                if level > 6 && self.campaign.mode == FINAL {
                    self.formation(CHARGER, 1);
                }
            }
            return;
        }
        if mode == INTERCEPT || mode == ESCORT {
            let period = if mode == ESCORT {
                152 - level * 4
            } else {
                162 - level * 4
            };
            if t % period == 25 {
                self.spawn_runner();
            }
        }
        if mode == REFLECT && t % 100 == 45 {
            let edge = if t % 200 == 45 {
                V(0., 90. + self.random() * 540.)
            } else {
                V(WIDTH, 90. + self.random() * 540.)
            };
            let target = (self.pilots[0].pos + self.pilots[1].pos) * 0.5;
            let angle = (target - edge).angle();
            for n in -3..=3 {
                self.launch(2, edge, angle + n as f32 * 0.13, 206., 9.);
            }
        }
        // Objectives share a common difficulty ramp. Chapter-specific enemy
        // groups leave room for the routes, lanes and reflected volleys.
        let period = 143 - level * 2;
        if t % period == 30 {
            let n = t / period;
            self.formation(CHASER, 2 + (level > 2) as u32 + (level > 7) as u32);
            if mode == REFLECT || n % 3 == 1 || level >= 9 && n % 2 == 1 {
                self.formation(SHOOTER, 1);
            }
            if mode == SURVIVE && n % 2 == 0 || level >= 4 && n % 3 == 2 {
                self.formation(CHARGER, 1);
            }
            if level >= 6 && n % 5 == 3 {
                self.formation(ELITE, 1);
            }
        }
    }
    fn relight(&mut self) {
        self.campaign.progress += 1;
        self.campaign.charge = 0;
        self.score += 4200;
        self.energy(20.);
        if self.campaign.progress >= self.campaign.goal {
            return;
        }
        // Place the next buoy on the opposite side, away from the last one.
        let right = self.campaign.beacon.0 <= 640.;
        let x = if right { 795. } else { 155. } + self.random() * 330.;
        let y = 118. + self.random() * 484.;
        self.campaign.beacon = V(x, y);
    }
    pub(super) fn resolve_chapter(&mut self) {
        for n in 0..HAZARDS {
            let h = self.campaign.hazards[n];
            if h.life == 0 {
                continue;
            }
            if h.life <= 30 {
                for side in 0..2 {
                    if (self.pilots[side].pos - h.pos).len() < h.radius + 12. {
                        self.hit(side);
                    }
                }
            }
            self.campaign.hazards[n].life -= 1;
        }
        if self.campaign.integrity == 0 || self.pilots.iter().all(|p| p.hp == 0) {
            self.status = 2;
            return;
        }
        let width = self.link_radius();
        let touching = width > 0.
            && self
                .campaign
                .beacon
                .distance_to_link(self.pilots[0].pos, self.pilots[1].pos)
                < self.marker() + width;
        match self.campaign.mode {
            LIGHT if touching => {
                self.campaign.charge += 1;
                if self.campaign.charge >= LIGHT_TICKS {
                    self.relight();
                }
            }
            ESCORT | SURVIVE => {
                self.campaign.progress = self.age / 60;
                if self.campaign.mode == ESCORT && touching && self.campaign.integrity < 100 {
                    self.campaign.repair += 1;
                    if self.campaign.repair >= 12 {
                        self.campaign.repair = 0;
                        self.campaign.integrity += 1;
                    }
                }
            }
            _ => {}
        }
        if self.campaign.progress >= self.campaign.goal {
            if self.stage < 4 {
                // Award the inter-wave bonus only for reaching a new wave.
                // Final kills already earn boss points and a hull bonus.
                self.score += 10000 + self.stage * 3000 + self.campaign.integrity * 30;
                self.next_wave();
            } else {
                self.status = 1;
            }
        } else if self.campaign.limit > 0 && self.age >= self.campaign.limit {
            self.status = 2;
        }
    }
    pub(super) fn chain(&mut self, index: usize) {
        let mut origin = self.enemies[index].pos;
        let mut previous = index;
        for n in 0..2 {
            let mut best = 220.;
            let mut target = None;
            for (j, e) in self.enemies.iter().enumerate() {
                if j == index || j == previous || e.hp <= 0. {
                    continue;
                }
                let distance = (e.pos - origin).len();
                if distance < best {
                    best = distance;
                    target = Some(j);
                }
            }
            let Some(j) = target else {
                return;
            };
            let mut e = self.enemies[j];
            self.damage(&mut e, if n == 0 { 8. } else { 6. }, false);
            self.enemies[j] = e;
            if let Some(a) = self.arcs.iter_mut().find(|a| a.life == 0) {
                *a = Arc {
                    from: origin,
                    to: e.pos,
                    life: 10,
                };
            }
            origin = e.pos;
            previous = j;
        }
    }
    pub(super) fn trailer(&self, out: &mut [f32]) -> usize {
        let c = &self.campaign;
        out[..16].copy_from_slice(&[
            c.mission as f32,
            c.mode as f32,
            c.progress as f32,
            c.goal as f32,
            c.limit.saturating_sub(self.age) as f32 / 60.,
            c.integrity as f32,
            c.current.0,
            c.current.1,
            c.beacon.0,
            c.beacon.1,
            self.marker(),
            c.charge as f32 / LIGHT_TICKS as f32,
            self.pilots[0].kit as f32,
            self.pilots[1].kit as f32,
            0.,
            0.,
        ]);
        let mut i = 16;
        for e in self.enemies.iter().filter(|e| e.hp > 0.) {
            out[i] = (e.boss + (e.mini as u32) * 8 + (e.runner as u32) * 16) as f32;
            i += 1;
        }
        for h in c.hazards.iter().filter(|h| h.life > 0) {
            out[14] += 1.;
            out[i..i + 6].copy_from_slice(&[
                h.id as f32,
                h.pos.0,
                h.pos.1,
                h.radius,
                ((93 - h.life) as f32 / 63.).min(1.),
                (h.life <= 30) as u32 as f32,
            ]);
            i += 6;
        }
        for arc in self.arcs.iter().filter(|a| a.life > 0) {
            out[15] += 1.;
            out[i..i + 5].copy_from_slice(&[
                arc.from.0,
                arc.from.1,
                arc.to.0,
                arc.to.1,
                arc.life as f32 / 60.,
            ]);
            i += 5;
        }
        if self.storm() {
            out[i] = c.paired as f32 / 60.;
            i += 1;
        }
        i
    }
}

// Named bosses lock their aim during the wind-up. Faster phases add patterns
// at two thirds and one third hull. Leviathan retains its original attack.
impl Game {
    fn fan(&mut self, origin: V, angle: f32, step: f32, count: u32, speed: f32, radius: f32) {
        for n in 0..count {
            self.launch(
                2,
                origin,
                angle + (n as f32 - (count - 1) as f32 * 0.5) * step,
                speed,
                radius,
            );
        }
    }
    pub(super) fn boss_attack(&mut self, e: &mut Enemy, target: V) {
        let phase = (e.hp < e.max_hp * 2. / 3.) as u32 + (e.hp < e.max_hp / 3.) as u32;
        let t = e.age as f32 / 60.;
        let warn = match e.boss {
            RAZOR => 54,
            BASTION => 58,
            _ => 40,
        };
        e.tell = 0.;
        if e.lunge > 0 {
            let dir = V::heading(e.angle);
            e.pos = (e.pos + dir * if e.boss == RAZOR { 18.5 } else { 14. }).bounds(e.radius);
            if e.lunge % 6 == 0 {
                for offset in [-1., 1.] {
                    self.launch(
                        2,
                        e.pos,
                        e.angle + offset * PI * 0.5,
                        145. + 30. * phase as f32,
                        9.,
                    );
                }
            }
            e.lunge -= 1;
            return;
        }
        if e.attack > warn {
            e.angle = (target - e.pos).angle();
        }
        let (goal, speed) = match e.boss {
            BASTION => (
                V(
                    640. + (t * 0.41).sin() * 420.,
                    360. + (t * 0.71).cos() * 150.,
                ),
                1.8,
            ),
            VESPER => (
                V(
                    640. + (t * 0.78).cos() * 360.,
                    360. + (t * 1.22).sin() * 208.,
                ),
                3.6,
            ),
            RAZOR => (
                V(
                    640. + (t * 1.35).sin() * 425.,
                    360. + (t * 1.25).cos() * 208.,
                ),
                5.7,
            ),
            CATHEDRAL => (
                V(
                    640. + (t * 0.38).cos() * 430.,
                    360. + (t * 0.76).sin() * 190.,
                ),
                2.9,
            ),
            _ => (
                V(
                    640. + (t * 0.81).sin() * 405.,
                    360. + (t * 1.62).sin() * 205.,
                ),
                5.2,
            ),
        };
        if e.age < 82 || e.boss != RAZOR || e.attack > warn {
            let delta = goal - e.pos;
            let cap = if e.age < 82 {
                5.4
            } else {
                speed + 0.5 * phase as f32
            };
            e.pos = e.pos + delta.unit() * delta.len().min(cap);
        }
        if e.attack <= warn {
            e.tell = 1. - (e.attack - 1) as f32 / warn as f32;
        }
        e.attack -= 1;
        if e.attack > 0 {
            return;
        }
        e.volley += 1;
        let normal = V::heading(e.angle).turn();
        e.attack = match e.boss {
            BASTION => {
                // Open claws in an inward pincer. Later salvos seed the
                // pilots' last known positions with delayed mines.
                for n in [-1., 1.] {
                    let origin = e.pos + normal * (n * e.radius);
                    self.fan(
                        origin,
                        e.angle - n * 0.25,
                        0.21,
                        4 + phase,
                        185. + phase as f32 * 25.,
                        11.,
                    );
                }
                if phase > 0 && (phase == 2 || e.volley % 2 == 0) {
                    for p in self.pilots {
                        self.mine(p.pos, 72.);
                    }
                }
                138 - phase * 26
            }
            VESPER => {
                // Offset petals overlap across consecutive discharges.
                let arms = 5 + phase;
                for j in 0..arms {
                    let angle = t * 0.94 + j as f32 * TAU / arms as f32;
                    self.fan(e.pos, angle, 0.18, 2 + phase, 154. + phase as f32 * 18., 8.);
                    if phase == 2 && e.volley % 2 == 0 {
                        self.mine(e.pos + V::heading(angle) * 202., 54.);
                    }
                }
                95 - phase * 20
            }
            RAZOR => {
                self.fan(e.pos, e.angle, 0.28, 3 + phase * 2, 268., 8.);
                e.lunge = 31 + phase * 5;
                99 - phase * 16
            }
            CATHEDRAL => {
                // Carrier escorts split off from both sides between broadsides.
                for n in [-1., 1.] {
                    let origin = e.pos + normal * (n * e.radius);
                    self.fan(origin, e.angle + n * 1.18, 0.27, 7 + phase, 192., 9.);
                    self.spawn(
                        if phase > 0 && e.volley % 3 == 0 {
                            CHARGER
                        } else {
                            CHASER
                        },
                        origin,
                    );
                }
                if phase == 2 {
                    self.fan(e.pos, e.angle, 0.14, 5, 259., 8.);
                }
                145 - phase * 26
            }
            _ => {
                // Eclipse alternates a solar corona and a sweeping dive.
                // Twin rows of mines close on the center in its final phase.
                if e.volley % 2 == 1 {
                    for j in 0..8 {
                        self.fan(
                            e.pos,
                            t * 0.73 + j as f32 * PI / 4.,
                            0.15,
                            2 + phase,
                            175. + phase as f32 * 21.,
                            9.,
                        );
                    }
                } else {
                    self.fan(e.pos, e.angle, 0.24, 5, 283., 9.);
                    e.lunge = 30;
                }
                if phase > 0 {
                    for n in [-1., 1.] {
                        self.mine(e.pos + normal * (175. * n), 79.);
                        if phase == 2 {
                            self.mine(e.pos + normal * (335. * n), 80.);
                        }
                    }
                }
                105 - phase * 25
            }
        };
    }
}
