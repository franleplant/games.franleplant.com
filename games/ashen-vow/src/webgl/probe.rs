//! Skins the shipped meshes natively and measures them on the damage tick.
//! The path is the engine's own trajectory, the root is foes.rs, the pose is
//! rig_motion and the joints go through the same solver as the browser.
use super::{contact::{Haul, Reach}, ink::projected, rig::Rig, *};
use crate::{
    attack::*,
    foes,
    hero_motion::{Enemy, Mark, Pose},
    rig_motion::probe::{self, Frame},
    rig_motion::MotionPose,
};
use std::{cell::RefCell, rc::Rc};
const FPS: f64 = crate::FPS as f64;
const DUEL: f64 = 1.12;
// 1280x720. Unit and body as in scene.rs Layout.
pub(super) const RATIO: f64 = (1280. * 0.782 / 685.) / (720. * 0.21);

thread_local! {
    static ASSETS: RefCell<HashMap<u32, Rc<Asset>>> = RefCell::default();
}
pub(super) fn asset(key: u32) -> Rc<Asset> {
    ASSETS.with_borrow_mut(|all| {
        all.entry(key)
            .or_insert_with(|| {
                let name = match key {
                    0 => "hero",
                    1 => "imp",
                    2 => "wolf",
                    3 => "bat",
                    4 => "ogre",
                    5 => "monk",
                    7 => "archer",
                    8 => "knight",
                    9 => "witch",
                    100 => "oni",
                    101 => "river",
                    102 => "lord",
                    103 => "thorn",
                    104 => "ronin",
                    105 => "bell",
                    106 => "wyrm",
                    107 => "twin",
                    108 => "sun",
                    _ => return Rc::new(rig::procedural(key)),
                };
                let file = format!("{}/models/{name}.glb", env!("CARGO_MANIFEST_DIR"));
                Rc::new(glb::parse(&std::fs::read(file).unwrap(), key).unwrap())
            })
            .clone()
    })
}

/// Projected vertices with the name of the bone that carries each of them.
pub(super) struct Skin {
    pub points: Vec<V>,
    pub part: Vec<Part>,
    pub color: Vec<Vec3>,
    pub indices: Vec<u32>,
}
#[derive(Clone, Copy, PartialEq, Debug)]
pub(super) enum Part {
    Core,
    Leg,
    Limb,
    Weapon,
    Cloth,
}
use glam::Vec3;
fn part(name: &str) -> Part {
    match name {
        "hips" | "lumbar" | "torso" | "neck" | "head" | "mandible" => Part::Core,
        "weapon" | "tip" | "kanaboGrip" | "primaryGrip" | "supportGrip" => Part::Weapon,
        "arm" | "elbow" | "hand" | "offArm" | "offElbow" | "offHand" => Part::Limb,
        "thigh" | "knee" | "foot" | "offThigh" | "offKnee" | "offFoot" => Part::Leg,
        n if n.starts_with("free") || n.starts_with("grip") => Part::Limb,
        _ => Part::Cloth,
    }
}
pub(super) fn skin(r: &Rig, a: &Asset) -> Skin {
    let palette: Vec<Mat> = a
        .palette
        .iter()
        .map(|&(i, m)| r.root.local() * world(&r.bones, i) * m)
        .collect();
    let parts: Vec<Part> = a.palette.iter().map(|&(i, _)| part(&a.bones[i].name)).collect();
    let mut s = Skin { points: vec![], part: vec![], color: vec![], indices: vec![] };
    for g in &a.groups {
        let find = |n: &str| g.attrs.iter().find(|v| v.0 == n).map(|v| (v.1 as usize, &v.2));
        let base = s.points.len() as u32;
        let (_, p) = find("position").unwrap();
        let (_, j) = find("skinIndex").unwrap();
        let (_, w) = find("skinWeight").unwrap();
        let dye = find("dye").or(find("color"));
        for i in 0..p.len() / 3 {
            let v = Vec3::from_slice(&p[3 * i..]).as_dvec3();
            let mut out = V::ZERO;
            let mut top = (0., 0);
            for k in 4 * i..4 * i + 4 {
                let id = j[k] as usize;
                if w[k] > 0. {
                    out += palette[id].transform_point3(v) * w[k] as f64;
                }
                if w[k] > top.0 {
                    top = (w[k], id);
                }
            }
            s.points.push(projected(out));
            s.part.push(parts[top.1]);
            s.color.push(dye.map_or(Vec3::ONE, |(n, c)| Vec3::from_slice(&c[n * i..])));
        }
        s.indices.extend(g.indices.iter().map(|i| i + base));
    }
    s
}

pub(super) struct Foe {
    pub key: u32,
    pub rig: Rig,
    pub e: Enemy,
    path: Vec<[f64; 3]>,
    last: Option<(Vec<f64>, f64)>,
    pub root: V,
    pub size: f64,
    pub pose: Option<MotionPose>,
    /// The hero has raised his blade against the blow.
    pub guarded: bool,
    reach: Reach,
    feet: super::feet::Feet,
}
impl Foe {
    pub fn new(key: u32, attack: i32, windup: i32) -> Self {
        let kind = key.min(6) as i32;
        let kind = if key < 100 { key as i32 } else { kind };
        let x = [0, 162, 297, 243, 350, 409, 478, 508, 316, 440][kind as usize];
        Self {
            key,
            rig: Rig::offline(key, &asset(key)),
            e: Enemy {
                present: true,
                id: 12.,
                kind: kind as f64,
                attack: attack as f64,
                windup: windup as f64,
                stun: 0.,
                retreat: 0.,
                leader: 0.,
                slot: 0.,
                ..Default::default()
            },
            path: crate::engine::probe_trajectory(kind, attack, windup, x),
            last: None,
            root: V::ZERO,
            size: 1.,
            pose: None,
            guarded: false,
            reach: Reach::default(),
            feet: Default::default(),
        }
    }
    /// Pose at `t` seconds from the damage tick, stepping from the previous call.
    pub fn at(&mut self, t: f64, combo: f64) {
        let windup = self.e.windup;
        let ticks = windup + t * FPS + 1e-9;
        let i = (ticks.max(0.) as usize).min(self.path.len() - 1);
        let fraction = (ticks - i as f64).min(if t < 0. { 1. } else { f64::MAX });
        let [tell, x, leap] = self.path[i];
        let before = self.path[i.saturating_sub(1)];
        let struck = tell == 0.;
        let fraction = if struck { (t * FPS).fract() } else { fraction };
        let mut e = self.e;
        (e.tell, e.x) = (tell, x);
        e.open = if struck { 20. } else { 0. };
        let incoming = if struck { t.max(0.) } else { 1. };
        let time = 10. + t;
        let boss = self.key.saturating_sub(100);
        let mut p = foes::probe(
            &e, leap, boss as usize, RATIO, time, fraction, incoming,
            Some((if struck { x } else { before[1] }, if struck { leap } else { before[2] })),
        );
        if self.key >= 100 {
            p.size *= DUEL * if boss == 0 { 1.11 } else { 1. };
        }
        let q = probe::monster(Frame {
            e,
            p,
            prev: Enemy { x: before[1], attack: e.attack, present: true, ..e },
            boss: if self.key >= 100 { boss as f64 } else { f64::NAN },
            time,
            fraction,
            incoming,
            wound: 1.,
            hit: Mark::default(),
            combo,
        });
        self.place(q, p, time, tell - fraction, tell, t);
    }
    fn place(&mut self, q: MotionPose, p: Pose, time: f64, left: f64, tell: f64, t: f64) {
        let mut c = q.channels();
        let attack = self.e.attack as i32;
        let instant = attack == SLAM && self.key == 100
            || self.key == 102 && matches!(attack, RUSH | FEINT);
        if let Some((old, at)) = self.last.as_ref().filter(|_| !instant) {
            let hit = tell != 0. && left < 7. || tell == 0. && t < 0.15;
            let f = 1. - (-(time - at) * if hit { 88. } else { 27. }).exp();
            for (i, v) in c.iter_mut().enumerate() {
                let foot = attack == SLAM && tell == 0. && t <= 0.15 && (i == 2 || (7..=14).contains(&i));
                if i != 21 && !(i == 22 && self.key == 3) && !foot && (*v - old[i]).abs() <= std::f64::consts::PI {
                    *v = old[i] + (*v - old[i]) * f;
                }
            }
        }
        let z = p.depth / crate::stage::pitch() - if self.key >= 100 { 0.02 } else { 0.06 };
        let r = &mut self.rig;
        let x = p.x + c[23] * p.size;
        r.root.pos = V::new(x, (-p.y + crate::stage::pitch() * z) / crate::stage::rise(), z);
        r.root.scale = V::new(-p.size, p.size, p.size);
        r.pose(&q, &c, time, 0.);
        if self.key == 2 {
            r.gait(&q, &c, 0., 0., (1. - left / 10.).clamp(0., 1.) * f64::from(tell != 0.) + f64::from(tell == 0.) * (1. - (t / 0.19).clamp(0., 1.)), 0., self.e.id, 0.);
        } else {
            r.creature(time, left, tell != 0., 0., self.e.id, &q, &c);
        }
        if !matches!(self.key, 2 | 3 | 5 | 9 | 101 | 103 | 106 | 108) {
            let floor = r.root.pos.y;
            let lunging = super::contact::melee(attack) && tell != 0. && left < 3.;
            self.feet.apply(r, floor, 0., time, self.key >= 100 && !lunging && p.y > -0.01);
        }
        let dt = self.last.as_ref().map_or(0., |l| time - l.1);
        let haul = if tell > 0. { Haul::Swing } else { Haul::Rest };
        self.reach.apply(r, attack, if tell > 0. { -left / FPS } else { t }, if self.key >= 100 { DUEL } else { 1. }, haul, dt,
            (tell > 0.).then(|| super::contact::gesture(self.key, attack, -left / FPS + crate::rig_motion::cast_frames(attack as f64).max(0.) / FPS, (self.e.windup - left) / FPS)).flatten(), None, self.guarded);
        if matches!(self.key, 4 | 100) {
            let air = crate::foes::aloft(attack, tell > 0., left);
            let floor = if air { f64::NEG_INFINITY } else { r.root.pos.y };
            self.reach.carry(r, super::contact::melee(attack), if tell > 0. { -left / FPS } else { t }, dt, 0., floor);
        }
        let struck = if tell > 0. { -left / FPS } else { t };
        let on = if super::contact::melee(attack) { 1. - f64::from((-0.12..0.12).contains(&struck)) } else { 1. };
        self.reach.bare(r, dt, on);
        self.reach.land(r, attack, if tell > 0. { -left / FPS } else { t }, if self.key >= 100 { DUEL } else { 1. }, self.guarded);
        super::collapse::halo(r);
        self.root = r.root.pos;
        self.size = p.size;
        self.last = Some((c, time));
        self.pose = Some(q);
    }
    pub fn skin(&self) -> Skin {
        skin(&self.rig, &asset(self.key))
    }
    /// The striking point: weapon tip, wolf muzzle or bat fang.
    pub fn tip(&self) -> V {
        if self.key == 106 {
            // It butts with the snout, which no joint marks.
            let head = projected(self.rig.point("head"));
            return V::new(trunk(&self.skin())[0], head.y, head.z);
        }
        projected(self.rig.point(if matches!(self.key, 2 | 3) { "head" } else { "tip" }))
    }
}
pub(super) fn hero(size: f64, x: f64, stagger: f64, cut: f64, combo: f64) -> Rig {
    let mut r = Rig::offline(0, &asset(0));
    r.root.scale = V::splat(size);
    r.root.pos = V::new(x, crate::stage::pitch() * 0.57 / crate::stage::rise(), 0.57);
    for i in 0..12 {
        let ago = (11 - i) as f64 / 60.;
        let q = probe::hero(9. - ago, x, if stagger < 1. { (stagger - ago).max(0.) } else { stagger }, if cut < 1. { cut - ago } else { cut }, combo);
        r.pose(&q, &q.channels(), 9. - ago, 0.);
    }
    r
}
/// Horizontal extent of the head and trunk, ignoring the outermost percent.
pub(super) fn trunk(s: &Skin) -> [f64; 2] {
    let mut x: Vec<f64> = s.points.iter().zip(&s.part).filter(|(_, &p)| p == Part::Core).map(|(p, _)| p.x).collect();
    x.sort_by(f64::total_cmp);
    let n = x.len();
    [x[n / 50], x[n - 1 - n / 50]]
}

/// The exchange that ends a duel. The keeper is beaten in the pose it has
/// `before` seconds from its blow, its guard is knocked open, and he cuts it
/// down `reach` hero heights in front of its root. Times count from contact.
fn exchange(key: u32, attack: i32, before: f64, times: &[f64], mut look: impl FnMut(f64, &Foe, &Rig)) {
    let boss = key - 100;
    let (reach, style) = crate::scene::last_cut(boss as f64);
    let mut f = Foe::new(key, attack, 40);
    let z = -0.02;
    let floor = crate::stage::pitch() * z / crate::stage::rise();
    let mut h = Rig::offline(0, &asset(0));
    h.root.scale = V::splat(DUEL);
    h.root.pos.y = crate::stage::pitch() * 0.57 / crate::stage::rise();
    h.root.pos.z = 0.57;
    // Until the blow its pose does not move on.
    for i in 0..20 { f.at(before - (20 - i) as f64 / 60., 1.); }
    f.rig.root.pos.z = z;
    f.rig.root.pos.x = 0.;
    let living: Vec<_> = f.rig.bones.iter().map(|b| (b.pos, b.q)).collect();
    let mut frozen = None;
    let mut t = -0.34;
    for &to in times {
        loop {
            t = f64::min(t + 1. / 60., to);
            // The scene's clock for him starts at the key press.
            let cut = t + crate::hero_motion::CONTACT;
            let home = smooth((cut - 0.341) / 0.19);
            h.root.pos.x = -reach * DUEL * (1. + 0.6 * home) - 0.5 * (1. - smooth((t + 0.2) / 0.2));
            let x = reach * (1. - home);
            let q = probe::finisher(9. + t, x, cut, style, crate::scene::LINGER);
            h.pose(&q, &q.channels(), 9. + t, 0.);
            for (b, &(p, q)) in f.rig.bones.iter_mut().zip(&living) { (b.pos, b.q) = (p, q); }
            if t < 0. {
                let floor = f.rig.root.pos.y;
                super::collapse::open(&mut f.rig, smooth(1.4 * (t + 0.34) / 0.34), floor);
                super::collapse::halo(&mut f.rig);
            } else {
                let last = frozen.get_or_insert_with(|| {
                    let floor = f.rig.root.pos.y;
                    super::collapse::open(&mut f.rig, 1., floor);
                    super::collapse::Frozen::new(&f.rig)
                });
                let s = super::stage::heavy_stop(t, HOLD);
                last.pose(&mut f.rig, s, t, V::new(0., 0., z), floor);
                last.drape(&mut f.rig, s);
            }
            if t >= to { break }
        }
        look(t, &f, &h);
    }
}
const HOLD: f64 = 0.12;
fn smooth(v: f64) -> f64 { let v = v.clamp(0., 1.); v * v * (3. - 2. * v) }
/// A beaten keeper's weapon is out of the way before he arrives and never comes
/// back over him, whatever the keeper was doing.
#[test]
fn no_weapon_lies_on_the_hero_in_the_last_exchange() {
    let times: Vec<f64> = (-3..=30).map(|i| i as f64 / 30.).collect();
    let mut bad = vec![];
    for key in (100..109).filter(|k| *k != 106) {
        let mut worst = (0, 0., 0, 0.);
        for attack in [SLAM, RUSH, ORB, WAVE] {
            for before in [-0.5, -0.12, 0.03, 0.5] {
                exchange(key, attack, before, &times, |t, f, h| {
                    let body = mask(&skin(h, &asset(0)), |p| !matches!(p, Part::Weapon | Part::Cloth));
                    let n = mask(&f.skin(), |p| p == Part::Weapon).intersection(&body).count();
                    if n > worst.0 { worst = (n, t, attack, before) }
                });
            }
        }
        println!("{key} weapon on him {worst:.3?}");
        if worst.0 > 0 { bad.push((key, worst)) }
    }
    assert!(bad.is_empty(), "cells, time, attack, start: {bad:?}");
}
/// The last cut drives head, chest and weapon arm away from him within two
/// pictures, by a different drawing for every keeper.
#[test]
fn the_last_cut_moves_the_victim_at_once() {
    let mut seen: Vec<(u32, V)> = vec![];
    for key in 100..109 {
        let mut at = vec![];
        exchange(key, ORB, -0.3, &[-0.001, 0.067], |_, f, _| {
            at.push(["head", "torso", if key == 106 { "wrist1" } else { "hand" }].map(|n| f.rig.point(n) / f.size));
        });
        let d = [0, 1, 2].map(|i| at[1][i] - at[0][i]);
        println!("{key} head {:.2?} chest {:.2?} arm {:.2?}", d[0], d[1], d[2]);
        assert!(d[0].length() > 0.12 && d[1].length() > 0.05 && d[2].length() > 0.1, "{key} hardly moves: {d:?}");
        assert!(d[0].x > 0.05, "{key} leans into the blade: {d:?}");
        for (other, e) in &seen { assert!((*e - d[0]).length() > 0.03, "{key} reacts like {other}"); }
        seen.push((key, d[0]));
    }
}
/// PROBE_KEYS PROBE_ATTACK PROBE_BEFORE PROBE_T PROBE_OUT as for the falls.
#[test]
#[ignore = "draws the last exchange for an artist"]
fn exchanges() {
    let var = |n: &str, d: &str| std::env::var(n).unwrap_or(d.into());
    let keys: Vec<u32> = var("PROBE_KEYS", "100,101,102,103,104,105,106,107,108").split(',').map(|k| k.parse().unwrap()).collect();
    let times: Vec<f64> = var("PROBE_T", "-0.3,-0.2,-0.1,-0.03,0,0.033,0.067,0.133,0.2,0.27,0.36,0.5").split(',').map(|x| x.parse().unwrap()).collect();
    let (cw, ch, k) = (330, 230, 80.);
    let mut s = Sheet::new(cw * times.len(), ch * keys.len());
    for (j, &key) in keys.iter().enumerate() {
        let mut i = 0;
        exchange(key, var("PROBE_ATTACK", &ORB.to_string()).parse().unwrap(), var("PROBE_BEFORE", "-0.3").parse().unwrap(), &times, |_, f, h| {
            let clip = [i * cw, j * ch, (i + 1) * cw, (j + 1) * ch];
            let (ox, oy) = (clip[0] as f64 + 190., clip[3] as f64 - 40.);
            s.draw(&f.skin(), ox, oy, k, Vec3::new(0.85, 0.4, 0.28), clip);
            s.draw(&skin(h, &asset(0)), ox, oy, k, Vec3::new(0.2, 0.55, 0.45), clip);
            s.line(clip[0], clip, [0.; 3]);
            i += 1;
        });
    }
    s.save(&std::env::var("PROBE_OUT").unwrap());
}

/// Every melee entry a kind can reach, with its shortest and longest windup.
pub(super) fn melee() -> Vec<(u32, i32, i32)> {
    let mut all = vec![(1, SLASH, 17), (2, POUNCE, 24), (3, POUNCE, 19), (4, SLAM, 33), (8, BRACE, 35)];
    for k in 100..109 {
        for (a, w) in [(SLAM, 57), (RUSH, 43), (FEINT, 46), (BLINK, 41)] {
            all.push((k, a, w));
        }
    }
    all
}
const KINDS: [u32; 17] = [1, 2, 3, 4, 5, 7, 8, 9, 100, 101, 102, 103, 104, 105, 106, 107, 108];

/// Runs every kind, keeper and attack up to a tick after the blow and
/// hands over the frames from the damage tick on.
fn sweep(mut look: impl FnMut(u32, &'static str, f64, &Foe, [f64; 2])) {
    for (key, a, w) in melee() {
        let mut f = Foe::new(key, a, w);
        for i in -(2 * w).min(48)..=8 {
            f.at(i as f64 / 60., 1.);
            if i >= 0 && i % 2 == 0 {
                let t = i as f64 / 60.;
                let duel = if key >= 100 { DUEL } else { 1. };
                look(key, name(a), t, &f, trunk(&skin(&hero(duel, 0., t, 10., 1.), &asset(0))));
            }
        }
    }
}

#[test]
fn bodies_stay_apart_from_the_damage_tick_on() {
    let mut close = vec![];
    sweep(|key, attack, t, f, hero| {
        let gap = trunk(&f.skin())[0] - hero[1];
        println!("{key} {attack} {t:.3} gap {gap:.2}");
        // Jaws and the wyrm's skull are the weapon, so those heads land on him.
        let least = match key { 2 | 3 | 106 => -0.16, _ => 0.25 };
        if gap <= least {
            close.push(format!("{key} {attack} at {t:.3}: {gap:.2} of {least}"));
        }
    });
    assert!(close.is_empty(), "bodies too close: {close:#?}");
}

#[test]
fn weapons_meet_the_hero_on_the_damage_tick() {
    sweep(|key, attack, t, f, hero| {
        if t > 0. { return }
        let tip = f.tip();
        println!("{key} {attack} tip {:.2} {:.2} hero {hero:.2?}", tip.x, tip.y);
        // The wyrm's skull is wider than the point that is measured.
        let short = match key { 2 | 3 => 0.34, 106 => 0.6, _ => 0.12 };
        assert!(tip.x < hero[1] + short, "{key} {attack} stops short: {:.2} vs {:.2}", tip.x, hero[1]);
        assert!(tip.x > hero[0] - 0.5 && (-1.25..0.1).contains(&tip.y), "{key} {attack} misses: {tip:.2}");
    });
}

#[test]
fn the_hero_blade_reaches_the_victim_without_entering_it() {
    for key in KINDS {
        let boss = key.saturating_sub(100) as usize;
        let kind = key.min(6 + 94 * u32::from(key < 100)) as i32;
        let mut f = Foe::new(key, if key < 5 { SLASH } else { ORB }, 40);
        f.at(-1.3, 1.);
        // Measured from the hero's root, which plants a girth away.
        let near = trunk(&f.skin())[0] - f.root.x + foes::girth(kind, boss);
        let size = if key >= 100 { DUEL } else { 1. };
        for combo in [1., 2., 3.] {
            let h = hero(size, 0., 10., 0.036, combo);
            // The cut itself carries the hero forwards by contact.
            let carry = 0.13;
            let front = trunk(&skin(&h, &asset(0)))[1] + carry;
            let tip = projected(h.point("tip")).x + carry;
            println!("{key} cut {combo} tip {tip:.2} body {near:.2} hero {front:.2}");
            assert!(tip > near, "{key} cut {combo} falls short: {tip:.2} vs {near:.2}");
            assert!(near - front > 0.1, "{key} cut {combo} walks into the body");
        }
    }
}

/// The iron never jumps from one side of its bearer to the other.
#[test]
fn a_club_turns_along_one_arc() {
    for (key, attack, w) in [(100, SLAM, 57), (100, WAVE, 48), (100, RUSH, 43), (4, SLAM, 50), (4, SLASH, 40)] {
        let mut f = Foe::new(key, attack, w);
        let mut last: Option<glam::DVec3> = None;
        for i in -2 * w..=36 {
            let t = i as f64 / 60.;
            f.at(t, 1.);
            let d = (f.rig.point("tip") - f.rig.point("hand")).normalize();
            if let Some(last) = last.filter(|_| !(-0.22..0.16).contains(&t)) {
                let turn = d.angle_between(last);
                assert!(turn < 0.32, "{key} {} jumps {turn:.2} at {t:.2}", name(attack));
            }
            last = Some(d);
        }
    }
}

/// No boot is pushed through the stones, and a keeper that drifts during a
/// warning steps instead of sliding on planted feet.
#[test]
fn soles_stay_on_the_road_through_a_windup() {
    for (key, attack, w) in [(100, SLAM, 57), (100, WAVE, 48), (104, BLINK, 41), (104, FEINT, 41), (105, TOLL, 48)] {
        let mut f = Foe::new(key, attack, w);
        let mut last: Option<[[f64; 2]; 2]> = None;
        let mut drag = [0; 2];
        for i in -2 * w..=0 {
            f.at(i as f64 / 60., 1.);
            let q = ["foot", "offFoot"].map(|n| projected(f.rig.point(n)));
            for (foot, q) in ["foot", "offFoot"].iter().zip(&q) {
                assert!(q.y < 0.06, "{key} {} {foot} sinks to {:.2} at {i}", name(attack), q.y);
            }
            let now = q.map(|q| [q.x, q.y]);
            // The last ticks are the lunge itself. In a hop both boots fly.
            if let Some(last) = last.filter(|_| i < -24) {
                for ((old, new), run) in last.iter().zip(&now).zip(&mut drag) {
                    let grounded = old[1].min(new[1]) > -0.11;
                    let moved = (new[0] - old[0]).abs() > 0.03;
                    *run = if grounded && moved { *run + 1 } else { 0 };
                    assert!(*run < 3, "{key} {} skates at {i}", name(attack));
                }
            }
            last = Some(now);
        }
    }
}

#[test]
#[ignore = "prints the soles through a windup"]
fn soles() {
    let key: u32 = std::env::var("PROBE").unwrap().parse().unwrap();
    for (a, w) in [(SLAM, 57), (BLINK, 41), (WAVE, 48)] {
        let mut f = Foe::new(key, a, w);
        for i in -(2 * w)..=20 {
            f.at(i as f64 / 60., 1.);
            if i % 6 == 0 {
                let p = |n: &str| { let v = f.rig.point(n); let q = projected(v); format!("{:.2},{:.2} (y{:.2} z{:.2})", q.x, q.y, v.y, v.z) };
                println!("{} {:5.2} root {:.2},{:.2} | {} | {} | hips {}", name(a), i as f64 / 60., f.root.x, projected(f.root).y, p("foot"), p("offFoot"), p("hips"));
            }
        }
    }
}

#[test]
#[ignore = "prints how far the hero's blade reaches"]
fn reach() {
    for combo in [1., 2., 3.] {
        for i in 0..14 {
            let cut = -0.02 + i as f64 * 0.01;
            let h = hero(1., 0., 10., cut, combo);
            let (a, b) = (projected(h.point("weapon")), projected(h.point("tip")));
            println!("{combo} {cut:.3} hand {:.2},{:.2} tip {:.2},{:.2} trunk {:.2?}", a.x, a.y, b.x, b.y, trunk(&skin(&h, &asset(0))));
        }
    }
}

#[test]
fn bodies_lie_still_before_they_turn_to_ash() {
    for key in KINDS {
        let at = |t: f64| super::fall::finish(key, 12., t, 1., 0.4);
        let f = at(1.);
        assert_eq!(super::fall::ash(&f, key >= 100, f.settled), 0., "{key}");
        assert_eq!(super::fall::ash(&f, key >= 100, 2.2), 1., "{key}");
        let (a, b) = (at(f.settled), at(f.settled + 0.2));
        for (a, b) in [(a.away, b.away), (a.up, b.up), (a.roll, b.roll), (a.spin, b.spin), (a.side, b.side)] {
            assert!((a - b).abs() < 0.06, "{key} still moves: {a} {b}");
        }
    }
}
fn name(a: i32) -> &'static str {
    match a { SLASH => "slash", POUNCE => "pounce", SLAM => "slam", RUSH => "rush", FEINT => "feint", BLINK => "blink", BRACE => "brace", ORB=>"orb",WAVE=>"wave",VOLLEY=>"volley",RAIN=>"rain",ROOTS=>"roots",TOLL=>"toll",BLIZZARD=>"blizzard",MIRROR=>"mirror",ECLIPSE=>"eclipse",SNIPE=>"snipe",HEX=>"hex", _ => "other" }
}

/// Flat software raster for looking at poses without a browser.
struct Sheet { w: usize, h: usize, px: Vec<[f32; 4]> }
impl Sheet {
    fn new(w: usize, h: usize) -> Self { Self { w, h, px: vec![[0.93, 0.89, 0.8, -1e9]; w * h] } }
    fn draw(&mut self, s: &Skin, ox: f64, oy: f64, k: f64, tint: Vec3, clip: [usize; 4]) {
        for t in s.indices.chunks_exact(3) {
            let v = [0, 1, 2].map(|i| s.points[t[i] as usize]);
            let q = v.map(|p| (ox + p.x * k, oy + p.y * k, p.z));
            let n = (v[1] - v[0]).cross(v[2] - v[0]).normalize_or_zero();
            let base = match s.part[t[0] as usize] { Part::Weapon => Vec3::new(0.15, 0.25, 0.85), Part::Cloth => tint * 0.6, Part::Limb | Part::Leg => tint * 0.85, _ => tint } ;
            let c = (base * 0.7 + s.color[t[0] as usize].clamp(Vec3::ZERO, Vec3::ONE) * 0.3) * (0.45 + 0.55 * (n.dot(V::new(0.4, -0.6, 0.7)).abs() as f32));
            let area = (q[1].0 - q[0].0) * (q[2].1 - q[0].1) - (q[2].0 - q[0].0) * (q[1].1 - q[0].1);
            if area == 0. { continue }
            let lo = |f: fn(&(f64, f64, f64)) -> f64| q.iter().map(f).fold(f64::MAX, f64::min);
            let hi = |f: fn(&(f64, f64, f64)) -> f64| q.iter().map(f).fold(f64::MIN, f64::max);
            let (x0, x1) = (lo(|p| p.0).floor().max(clip[0] as f64) as usize, hi(|p| p.0).ceil().min(clip[2] as f64) as usize);
            let (y0, y1) = (lo(|p| p.1).floor().max(clip[1] as f64) as usize, hi(|p| p.1).ceil().min(clip[3] as f64) as usize);
            for y in y0..y1 { for x in x0..x1 {
                let (px, py) = (x as f64 + 0.5, y as f64 + 0.5);
                let a = ((q[1].0 - px) * (q[2].1 - py) - (q[2].0 - px) * (q[1].1 - py)) / area;
                let b = ((q[2].0 - px) * (q[0].1 - py) - (q[0].0 - px) * (q[2].1 - py)) / area;
                if a < 0. || b < 0. || a + b > 1. { continue }
                let z = (a * q[0].2 + b * q[1].2 + (1. - a - b) * q[2].2) as f32;
                let p = &mut self.px[y * self.w + x];
                if z > p[3] { *p = [c.x, c.y, c.z, z] }
            }}
        }
    }
    fn line(&mut self, x: usize, clip: [usize; 4], c: [f32; 3]) {
        if x >= clip[0] && x < clip[2] { for y in clip[1]..clip[3] { let p = &mut self.px[y * self.w + x]; if p[3] < -1e8 { *p = [c[0], c[1], c[2], -1e9] } } }
    }
    fn save(&self, path: &str) {
        let mut out = format!("P6 {} {} 255\n", self.w, self.h).into_bytes();
        for p in &self.px { out.extend(p[..3].iter().map(|v| (v.clamp(0., 1.) * 255.) as u8)) }
        std::fs::write(path, out).unwrap();
    }
}

/// PROBE="key:attack:windup,..." PROBE_T="-0.4,-0.1,0,0.066" PROBE_OUT=file.ppm
#[test]
#[ignore = "draws pose sheets for an artist"]
fn sheet() {
    let rows: Vec<(u32, i32, i32)> = std::env::var("PROBE").map_or_else(|_| melee(), |s| s.split(',').map(|r| {
        let v: Vec<i32> = r.split(':').map(|x| x.parse().unwrap()).collect();
        (v[0] as u32, v[1], v[2])
    }).collect());
    let times: Vec<f64> = std::env::var("PROBE_T").unwrap_or("-0.8,-0.4,-0.2,-0.1,-0.0667,-0.0333,0,0.0333,0.0667,0.1333,0.3".into()).split(',').map(|x| x.parse().unwrap()).collect();
    let (cw, ch, k) = (230, 190, 62.);
    let mut s = Sheet::new(cw * times.len(), ch * rows.len());
    for (j, &(key, a, w)) in rows.iter().enumerate() {
        let mut f = Foe::new(key, a, w);
        f.guarded = std::env::var("PROBE_GUARD").is_ok();
        let duel = if key >= 100 { DUEL } else { 1. };
        let mut i = 0;
        let mut t = -(w as f64) / FPS;
        while i < times.len() {
            f.at((t * 60.).round() / 60., 1.);
            if t >= times[i] - 0.008 {
                let clip = [i * cw, j * ch, (i + 1) * cw, (j + 1) * ch];
                let follow = std::env::var("PROBE_FOLLOW").is_ok();
                let (ox, oy) = (clip[0] as f64 + if follow { 115. - f.root.x * k } else { 50. }, clip[3] as f64 - 25.);
                let h = hero(duel, 0., if times[i] >= 0. { times[i] } else { 10. }, 10., 1.);
                if !follow { s.draw(&skin(&h, &asset(0)), ox, oy, k, Vec3::new(0.2, 0.55, 0.45), clip); }
                s.draw(&f.skin(), ox, oy, k, Vec3::new(0.8, 0.35, 0.25), clip);
                s.line(clip[0], clip, [0.; 3]);
                if times[i] == 0. { for d in 0..4 { s.line(clip[0] + d, clip, [1., 0., 0.]); } }
                i += 1;
            }
            t += 1. / 60.;
        }
    }
    s.save(&std::env::var("PROBE_OUT").unwrap());
}

#[test]
#[ignore = "prints the contact table"]
fn table() {
    for duel in [DUEL, 1.] {
        println!("hero x{duel}: trunk {:?}", trunk(&skin(&hero(duel, 0., 0., 10., 1.), &asset(0))));
    }
    for (key, a, w) in melee() {
        let mut f = Foe::new(key, a, w);
        let mut row = String::new();
        for i in -(2 * w)..=4 {
            f.at(i as f64 / 60., 1.);
            if i >= -2 && i % 2 == 0 {
                let tip = f.tip();
                let s = f.skin();
                let near = s.points.iter().zip(&s.part).filter(|(_, p)| **p == Part::Weapon).map(|(p, _)| p.x).fold(9., f64::min);
                let leg = s.points.iter().zip(&s.part).filter(|(_, p)| **p == Part::Leg).map(|(p, _)| p.x).fold(9., f64::min);
                let _ = near;
                row += &format!(" | tip {:5.2},{:5.2} body {:5.2} leg {:5.2}", tip.x, tip.y, trunk(&s)[0], leg);
            }
        }
        println!("{key:3} {:6} x{:.2} s{:.2}{row}", name(a), f.root.x, f.size);
    }
}

#[test]
#[ignore = "prints where each weapon mesh ends"]
fn weapon() {
    for key in [1, 4, 5, 7, 8, 9, 100, 101, 102, 103, 104, 105, 106, 107, 108] {
        let mut f = Foe::new(key, SLAM, 57);
        f.at(-1.5, 1.);
        let s = f.skin();
        let m = f.rig.matrix("weapon").inverse();
        let mut far = V::ZERO;
        let mut hi = V::splat(-9.);
        let mut lo = V::splat(9.);
        for (p, part) in s.points.iter().zip(&s.part) {
            if *part == Part::Weapon {
                let (c, r) = (crate::stage::pitch(), crate::stage::rise());
                let w = V::new(p.x, (p.z * c - p.y * r) / (c * c + r * r), (p.y * c + p.z * r) / (c * c + r * r));
                let l = m.transform_point3(w);
                hi = hi.max(l);
                lo = lo.min(l);
                if l.length() > far.length() { far = l; }
            }
        }
        println!("{key} mesh | far {far:.2} lo {lo:.2} hi {hi:.2} tip {:.2}", f.rig.bone("tip").pos);
    }
}

/// PROBE_KEYS="1,2,..." PROBE_OUT=file.ppm
#[test]
#[ignore = "draws the deaths for an artist"]
fn deaths() {
    let keys: Vec<u32> = std::env::var("PROBE_KEYS").unwrap_or("1,2,3,4,5,7,8,9".into()).split(',').map(|k| k.parse().unwrap()).collect();
    let times = [0., 0.067, 0.133, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.];
    let (cw, ch, k) = (260, 200, 60.);
    let mut s = Sheet::new(cw * times.len(), ch * keys.len());
    for (j, &key) in keys.iter().enumerate() {
        let mut f = Foe::new(key, if key < 5 { SLASH } else { ORB }, 40);
        f.at(-1.2, 1.);
        let base = f.pose.take().unwrap();
        let (c, _) = f.last.clone().unwrap();
        let start = 20.;
        f.rig.root.pos.z = -0.02;
        let mut frozen = super::collapse::Frozen::new(&f.rig);
        let y = if key == 3 { -0.9 } else if matches!(key, 9 | 101 | 103 | 106 | 108) { -0.3 } else { 0. };
        for (i, &t) in times.iter().enumerate() {
            let m = Mark {
                start, kind: crate::fx::CUT as f64,
                target: if key >= 100 { -6. } else { -(key as f64) },
                keeper: key.saturating_sub(100) as f64, id: 12.,
                pose: Pose { x: 1.1, y, size: f.size, depth: 0., sprite: 0. },
                damage: 20., ..Default::default()
            };
            let q = probe::defeat(m, &base, &c, start + t);
            let g = super::fall::finish(key, 12. + j as f64, t, 1., -y / f.size);
            let r = &mut f.rig;
            let z = -0.02;
            r.root.pos = V::new(1.1 + g.away * f.size, (g.up * f.size + crate::stage::pitch() * z) / crate::stage::rise(), z);
            let ch_ = q.channels();
            r.pose(&q, &ch_, start + t, 0.);
            if key == 2 {
                r.gait(&q, &ch_, 0., 0., 0., ((t - 0.074) / 0.223).clamp(0., 1.), 12., 0.);
            } else {
                r.creature(start + t.min(g.settled), 0., false, (t * 5.).min(1.), 12., &q, &ch_);
            }
            let floor = crate::stage::pitch() * z / crate::stage::rise();
            let scripted = super::collapse::settled(key).is_some();
            if scripted {
                frozen.pose(r, t, t, V::new(1.1, 0., z), floor);
            } else {
                super::fall::lay(r, &g, floor, t);
                super::fall::relax(r, &g, floor, t);
            }
            if !scripted && r.has("tip") && !matches!(key, 2 | 3 | 5 | 106 | 107) { f.reach.drop(r, floor, t); }
            let clip = [i * cw, j * ch, (i + 1) * cw, (j + 1) * ch];
            let (ox, oy) = (clip[0] as f64 + 50., clip[3] as f64 - 35.);
            s.draw(&skin(&hero(1., 0., 10., 10., 1.), &asset(0)), ox, oy, k, Vec3::new(0.2, 0.55, 0.45), clip);
            s.draw(&f.skin(), ox, oy, k, Vec3::new(0.8, 0.35, 0.25), clip);
            s.line(clip[0], clip, [0.; 3]);
        }
    }
    s.save(&std::env::var("PROBE_OUT").unwrap());
}
/// Every keeper through its whole fall, from the stances it can die in.
fn falls(key: u32, attack: i32, before: f64, times: &[f64], mut look: impl FnMut(f64, &Foe, f64)) {
    let mut f = Foe::new(key, attack, 40);
    for i in 0..20 { f.at(before - (20 - i) as f64 / 60., 1.); }
    let z = -0.02;
    let floor = crate::stage::pitch() * z / crate::stage::rise();
    f.rig.root.pos.z = z;
    f.rig.root.pos.x = 0.;
    let mut frozen = super::collapse::Frozen::new(&f.rig);
    let cloth: Vec<_> = f.rig.bones.iter().map(|b| (b.pos, b.q)).collect();
    let mut s: f64 = 0.;
    for &t in times {
        loop {
            s = (s + 1. / 60.).min(t);
            for (b, &(p, q)) in f.rig.bones.iter_mut().zip(&cloth) { (b.pos, b.q) = (p, q); }
            frozen.pose(&mut f.rig, s, s, V::new(0., 0., z), floor);
            frozen.drape(&mut f.rig, s);
            if s >= t { break }
        }
        look(t, &f, floor);
    }
}
/// World height above the road and reach along it of every vertex of a fallen
/// keeper, in body heights.
fn extent(f: &Foe, floor: f64) -> Vec<(Part, V)> {
    let s = f.skin();
    let (c, r) = (crate::stage::pitch(), crate::stage::rise());
    let k = c * c + r * r;
    s.points.iter().zip(&s.part).map(|(p, &part)| {
        let y = (p.z * c - p.y * r) / k;
        (part, V::new(p.x, y - floor, (p.y * c + p.z * r) / k) / f.size)
    }).collect()
}
#[test]
fn a_fallen_keeper_rises_whole_for_the_next_fight() {
    for key in 100..109 {
        let mut f = Foe::new(key, SLAM, 40);
        for i in 0..20 { f.at(i as f64 / 60., 1.); }
        let old: Vec<_> = f.rig.bones.iter().map(|b| (b.pos, b.q, b.scale)).collect();
        let mut frozen = super::collapse::Frozen::new(&f.rig);
        for i in 0..70 {
            frozen.pose(&mut f.rig, i as f64 / 60., i as f64 / 60., V::ZERO, 0.);
            frozen.drape(&mut f.rig, i as f64 / 60.);
        }
        frozen.restore(&mut f.rig);
        for (b, (p, q, s)) in f.rig.bones.iter().zip(old) {
            assert!(b.pos == p && b.q == q && b.scale == s, "{key} {}", b.name);
        }
    }
}
#[test]
fn a_struck_keeper_only_sinks() {
    let times: Vec<f64> = (0..70).map(|i| i as f64 / 60.).collect();
    let mut bad = vec![];
    for key in 100..109 {
        let mut worst = [(0f64, 0., 0, 0., 0); 3];
        for attack in [SLAM, RUSH, ORB, WAVE] {
            for before in [-0.5, -0.3, -0.12, -0.03, 0.03, 0.15, 0.5] {
                let mut old: Option<([f64; 2], Vec<V>)> = None;
                falls(key, attack, before, &times, |t, f, floor| {
                    let up = ["hips", "head"].map(|n| (f.rig.point(n).y - floor) / f.size);
                    let hips = f.rig.point("hips");
                    let limbs: Vec<V> = ["head", "knee", "offKnee"].iter().filter(|n| f.rig.has(n)).map(|n| (f.rig.point(n) - hips) / f.size).collect();
                    if let Some((o, l)) = &old {
                        let (limb, jump) = limbs.iter().zip(l).map(|(a, b)| (*a - *b).length()).enumerate().max_by(|a, b| a.1.total_cmp(&b.1)).unwrap();
                        for (w, v) in worst.iter_mut().zip([up[0] - o[0], up[1] - o[1], jump]) { if v > w.0 { *w = (v, t, attack, before, limb) } }
                    }
                    old = Some((up, limbs));
                });
            }
        }
        println!("{key} hips {:.3?} head {:.3?} jump {:.3?}", worst[0], worst[1], worst[2]);
        if worst[0].0 > 0.004 || worst[1].0 > 0.004 || worst[2].0 > 0.25 { bad.push((key, worst)) }
    }
    assert!(bad.is_empty(), "{bad:#?}");
}
#[test]
fn fallen_keepers_stay_on_the_road_and_inside_their_span() {
    let times: Vec<f64> = (0..36).map(|i| i as f64 / 30.).collect();
    let mut bad = vec![];
    for key in 100..109 {
        let [lo, hi] = super::collapse::span(key).unwrap();
        for attack in [SLAM, RUSH, ORB, WAVE] {
            let mut worst = [(0f64, 0.); 3];
            falls(key, attack, -0.3, &times, |t, f, floor| {
                let all = extent(f, floor);
                let mut deep: Vec<f64> = all.iter().filter(|(p, _)| *p != Part::Weapon).map(|(_, v)| v.y).collect();
                deep.sort_by(f64::total_cmp);
                let under = -deep[deep.len() / 200];
                let left = lo - all.iter().map(|(_, v)| v.x).fold(9., f64::min);
                let right = all.iter().map(|(_, v)| v.x).fold(-9., f64::max) - hi;
                for (w, v) in worst.iter_mut().zip([under, left, right]) { if t > 0.3 && v > w.0 { *w = (v, t) } }
            });
            println!("{key} {:6} under {:.2}@{:.2} left {:.2}@{:.2} right {:.2}@{:.2}", name(attack), worst[0].0, worst[0].1, worst[1].0, worst[1].1, worst[2].0, worst[2].1);
            if worst[0].0 > 0.16 || worst[1].0 > 0.05 || worst[2].0 > 0.05 { bad.push((key, name(attack), worst)) }
        }
    }
    assert!(bad.is_empty(), "{bad:#?}");
}
#[test]
fn a_warning_badge_never_covers_a_body() {
    use crate::scene::{badge_cover, badge_seat};
    let hero_hull = super::hull::Hull::new(&asset(0));
    let mut bad = vec![];
    for (key, a, w) in melee() {
        let hull = super::hull::Hull::new(&asset(key));
        // The hero stands, or is thrown up to where the badge likes to hang.
        for lift in [0., 0.7, 1.2] {
            let mut f = Foe::new(key, a, w);
            let mut was = None;
            for i in -(2 * w)..=0 {
                f.at(i as f64 / 60., 1.);
                let boss = key >= 100;
                let man = hero_hull.boxes(&hero(if boss { DUEL } else { 1. }, 0.6 * lift, 0., 10., 1.));
                let limbs: Vec<f64> = hull.boxes(&f.rig).into_iter()
                    .chain(man.into_iter().map(|b| [b[0], b[1] - lift, b[2], b[3] - lift]))
                    .flatten().collect();
                let goal = if boss { (f.root.x - 0.95 * f.size - 0.3, -2.18) } else { (f.root.x, -f.size - 0.4) };
                let at = badge_seat(&limbs, goal, was, (0.45, 6.2), -2.21, 1. / 60.);
                was = Some(at);
                let cover = badge_cover(&limbs, at);
                if cover > 0. { bad.push((key, name(a), lift, i, at, cover)) }
            }
        }
    }
    assert!(bad.is_empty(), "{} {:?}", bad.len(), &bad[..bad.len().min(12)]);
}
/// PROBE_KEYS="100,..." PROBE_ATTACK=n PROBE_T="0,0.1" PROBE_OUT=file.ppm
#[test]
#[ignore = "draws the keepers' falls for an artist"]
fn keeper_falls() {
    let var = |n: &str, d: &str| std::env::var(n).unwrap_or(d.into());
    let keys: Vec<u32> = var("PROBE_KEYS", "100,101,102,103,104,105,106,107,108").split(',').map(|k| k.parse().unwrap()).collect();
    let times: Vec<f64> = var("PROBE_T", "0,0.07,0.14,0.25,0.36,0.46,0.56,0.7,0.82,0.9,1.04,1.3").split(',').map(|x| x.parse().unwrap()).collect();
    let attack: i32 = var("PROBE_ATTACK", &ORB.to_string()).parse().unwrap();
    let (cw, ch, k) = (330, 230, 95.);
    let mut s = Sheet::new(cw * times.len(), ch * keys.len());
    for (j, &key) in keys.iter().enumerate() {
        let mut i = 0;
        falls(key, attack, var("PROBE_BEFORE", "-0.3").parse().unwrap(), &times, |_, f, floor| {
            let clip = [i * cw, j * ch, (i + 1) * cw, (j + 1) * ch];
            let (ox, oy) = (clip[0] as f64 + 165., clip[3] as f64 - 40.);
            s.draw(&f.skin(), ox, oy, k, Vec3::new(0.85, 0.4, 0.28), clip);
            let y = (oy + projected(V::new(0., floor, -0.02)).y * k) as usize;
            for x in clip[0]..clip[2] { let p = &mut s.px[y * s.w + x]; if p[3] < -1e8 { *p = [0.5, 0.5, 0.5, -1e9] } }
            s.line(clip[0], clip, [0.; 3]);
            i += 1;
        });
    }
    s.save(&std::env::var("PROBE_OUT").unwrap());
}
#[test]
#[ignore = "prints the joints"]
fn joints() {
    for key in 100..109 {
        let mut f = Foe::new(key, ORB, 40);
        f.at(-1.2, 1.);
        let r = &f.rig;
        let s = f.size;
        print!("@{key} size {s:.2} ");
        for n in ["hips", "torso", "neck", "head", "arm", "elbow", "hand", "tip", "offArm", "offHand", "thigh", "knee", "foot", "offFoot", "wrist1"] {
            if r.has(n) { let p = (r.point(n) - r.root.pos) / s; print!("{n} {:.2},{:.2},{:.2} ", p.x, p.y, p.z); }
        }
        println!();
    }
}

/// Screen cells of 0.02 hero heights covered by the parts that `keep` picks.
fn mask(s: &Skin, keep: impl Fn(Part) -> bool) -> std::collections::HashSet<(i32, i32)> {
    const CELL: f64 = 0.02;
    let mut out = std::collections::HashSet::new();
    for t in s.indices.chunks_exact(3) {
        if !keep(s.part[t[0] as usize]) { continue }
        let q = [0, 1, 2].map(|i| { let p = s.points[t[i] as usize]; (p.x / CELL, p.y / CELL) });
        let area = (q[1].0 - q[0].0) * (q[2].1 - q[0].1) - (q[2].0 - q[0].0) * (q[1].1 - q[0].1);
        let lo = |f: fn(&(f64, f64)) -> f64| q.iter().map(f).fold(f64::MAX, f64::min).floor() as i32;
        let hi = |f: fn(&(f64, f64)) -> f64| q.iter().map(f).fold(f64::MIN, f64::max).ceil() as i32;
        for y in lo(|p| p.1)..hi(|p| p.1) { for x in lo(|p| p.0)..hi(|p| p.0) {
            let (px, py) = (x as f64 + 0.5, y as f64 + 0.5);
            let a = ((q[1].0 - px) * (q[2].1 - py) - (q[2].0 - px) * (q[1].1 - py)) / area;
            let b = ((q[2].0 - px) * (q[0].1 - py) - (q[0].0 - px) * (q[2].1 - py)) / area;
            if a >= 0. && b >= 0. && a + b <= 1. { out.insert((x, y)); }
        }}
    }
    out
}
/// What a foe strikes with: its weapon, or its jaws and claws.
/// Prints the path of every blow, thirty pictures a second.
#[test]
#[ignore]
fn paths() {
    for (key, a, w) in melee() {
        let mut f = Foe::new(key, a, w);
        let mut line = String::new();
        let mut last: Option<[V; 2]> = None;
        let mut most: (f64, f64) = (0., 0.);
        for i in -(2 * w)..=24 {
            let t = i as f64 / 60.;
            f.at(t, 1.);
            if i < -14 || i % 2 != 0 { continue }
            let now = [f.tip(), projected(f.rig.point("torso"))];
            if let Some(l) = last {
                let d = [(now[0] - l[0]).truncate().length(), (now[1] - l[1]).truncate().length()];
                most = (most.0.max(d[0]), most.1.max(d[1]));
            }
            last = Some(now);
            line += &format!(" {:+.2}:{:.1},{:.1}/{:.1},{:.1}", t, now[0].x, -now[0].y, now[1].x, -now[1].y);
        }
        println!("{key} {:6} tip {:.2} trunk {:.2} {line}", name(a), most.0, most.1);
    }
}
fn strikes(key: u32, p: Part) -> bool {
    if matches!(key, 2 | 3 | 106) { p != Part::Cloth } else { p == Part::Weapon }
}

/// The first picture in which a weapon covers the hero is the one of the hit.
#[test]
fn every_blow_lands_on_the_damage_tick_and_not_before() {
    let mut wrong = vec![];
    for (key, a, w) in melee() {
        let duel = if key >= 100 { DUEL } else { 1. };
        let body = mask(&skin(&hero(duel, 0., 10., 10., 1.), &asset(0)), |p| p != Part::Weapon);
        // Pictures at 60 Hz, in step with the tick and up to a picture early.
        for phase in [0., 0.25, 0.5, 0.95] {
            let mut f = Foe::new(key, a, w);
            for i in -(2 * w)..=1 {
                let t = (i as f64 - phase) / 60.;
                f.at(t, 1.);
                if t < -4.5 / 60. { continue }
                let cells = mask(&f.skin(), |p| strikes(key, p)).intersection(&body).count();
                if (t < 0.) != (cells == 0) {
                    wrong.push(format!("{key} {} at {:.1} ms: {cells} cells", name(a), t * 1000.));
                }
            }
        }
    }
    assert!(wrong.is_empty(), "contact off the tick: {wrong:#?}");
}

/// A level blow of a heavy club comes in level. It never dips to the shins on
/// the picture before the hit.
#[test]
fn a_level_blow_does_not_dip_before_it_lands() {
    let mut wrong = vec![];
    for (key, a, w) in melee().into_iter().filter(|m| matches!(m.0, 4 | 100) && !matches!(m.1, SLAM | FEINT)) {
        for phase in [0.1, 0.25, 0.5, 0.75, 0.95] {
            let mut f = Foe::new(key, a, w);
            for i in -(2 * w)..=0 {
                let t = (i as f64 - phase) / 60.;
                f.at(t, 1.);
                let y = f.tip().y;
                if t > -0.03 && y > -0.35 {
                    wrong.push(format!("{key} {} at {:.1} ms: {y:.2}", name(a), t * 1000.));
                }
            }
        }
    }
    assert!(wrong.is_empty(), "club too low: {wrong:#?}");
}

/// The sim may already warn of the next attack on the picture of the parry.
/// The weapon still stands on the raised blade.
#[test]
fn a_parried_weapon_meets_the_guard_whatever_comes_next() {
    let mut wrong = vec![];
    for (key, a, w) in melee().into_iter().filter(|m| m.0 >= 100 && m.0 != 106) {
        let mut f = Foe::new(key, a, w);
        for i in -(2 * w)..0 {
            f.at((i as f64 + 0.7) / 60., 1.);
        }
        for next in [ORB, RAIN, RUSH, SLAM] {
            let mut g = Foe::new(key, next, 36);
            for i in 0..4 {
                g.at(-1.2 + i as f64 / 60., 1.);
            }
            let mut reach = f.reach;
            reach.keep(&f.rig);
            g.rig.root.pos = f.rig.root.pos;
            let guard = super::contact::guard(None, DUEL);
            let root = f.rig.root.pos;
            for i in 1..37 {
                let clash = super::contact::Clash { t: i as f64 / 60., hold: 0.07, guard };
                g.at(-1.1 + i as f64 / 60., 1.);
                g.rig.root.pos = root;
                reach.apply(&mut g.rig, next, -1.1, DUEL, Haul::Swing, 1. / 60., None, Some(clash), true);
                reach.keep(&g.rig);
                // Weapon on weapon through the hold, and never in his body.
                let gap = super::contact::reach_to(&g.rig, guard);
                let deep = super::contact::bite(&g.rig, DUEL);
                // His blade runs from the fists at 0.6 up to 1.45.
                if i < 5 && (gap.x.abs() > 0.06 || !(-0.39..0.46).contains(&gap.y)) || deep > 0.02 {
                    wrong.push(format!("{key} {} then {} at {i}: gap {:.2},{:.2} deep {deep:.2}", name(a), name(next), gap.x, gap.y));
                }
            }
        }
    }
    assert!(wrong.is_empty(), "parry off the guard: {wrong:#?}");
}
/// A spent weapon leaves the hero within three pictures and does not come back.
#[test]
fn a_spent_weapon_leaves_the_hero() {
    let mut wrong = vec![];
    for (key, a, w) in melee().into_iter().filter(|m| m.0 >= 100) {
        let mut f = Foe::new(key, a, w);
        for i in -(2 * w)..45 {
            let t = i as f64 / 60.;
            f.at(t, 1.);
            let (mut reach, mut r) = (f.reach, f.rig.root.pos.x);
            reach.part(&mut f.rig, a, t, DUEL, 0., 1. / 60.);
            f.reach = reach;
            let deep = super::contact::bite(&f.rig, DUEL);
            std::mem::swap(&mut r, &mut f.rig.root.pos.x);
            if t > 0.25 && deep > 0.02 {
                wrong.push(format!("{key} {} at {t:.2}: {deep:.2}", name(a)));
            }
        }
    }
    assert!(wrong.is_empty(), "weapon left in the hero: {wrong:#?}");
}
#[test]
fn a_cut_does_not_lift_a_blow_that_is_landing() {
    use super::contact::recoil;
    for i in 1..20 {
        let t = i as f64 / 60.;
        assert_eq!(recoil(t, Some(t.min(0.14))), 0.);
        assert!(recoil(t, None) > 0.);
    }
}

#[test]
#[ignore = "prints the picture cells a weapon shares with the hero around the blow"]
fn overlap() {
    for duel in [DUEL, 1.] {
        let s = skin(&hero(duel, 0., 10., 10., 1.), &asset(0));
        for (what, keep) in [("body", false), ("sword", true)] {
            let m = mask(&s, |p| (p == Part::Weapon) == keep);
            for band in 0..14 {
                let row: Vec<i32> = m.iter().filter(|c| (-c.1) / 5 == band).map(|c| c.0).collect();
                if let (Some(a), Some(b)) = (row.iter().min(), row.iter().max()) {
                    println!("hero {duel} {what} y -{:.1}: {:.2}..{:.2}", band as f64 / 10., *a as f64 * 0.02, *b as f64 * 0.02);
                }
            }
        }
    }
    for (key, a, w) in melee() {
        let duel = if key >= 100 { DUEL } else { 1. };
        let body = mask(&skin(&hero(duel, 0., 10., 10., 1.), &asset(0)), |p| p != Part::Weapon);
        let mut f = Foe::new(key, a, w);
        let mut row = String::new();
        for i in -(2 * w)..=4 {
            f.at(i as f64 / 60., 1.);
            if i >= -5 {
                let m = mask(&f.skin(), |p| strikes(key, p));
                let tip = f.tip();
                row += &format!(" | {i:2}: {:4} ({:.2},{:.2})", m.intersection(&body).count(), tip.x, tip.y);
            }
        }
        println!("{key:3} {:6}{row}", name(a));
    }
}

/// PROBE_KEYS="4,1" PROBE_OUT=file.ppm
#[test]
#[ignore = "draws a road walk for an artist"]
fn walks() {
    let keys: Vec<u32> = std::env::var("PROBE_KEYS").unwrap_or("4,1".into()).split(',').map(|k| k.parse().unwrap()).collect();
    let (cw, ch, k) = (200, 190, 110.);
    let mut s = Sheet::new(cw * 12, ch * keys.len());
    for (j, &key) in keys.iter().enumerate() {
        let mut f = Foe::new(key, if key == 2 { POUNCE } else { SLASH }, 40);
        f.path = vec![[0., 400., 0.]; 2];
        let mut phase = 0.;
        let speed = 1.7;
        for i in 0..72 {
            let t = i as f64 / 60.;
            // Off the clock of the blow, so nothing but the walk is drawn.
            f.at(t + 2., 1.);
            let x = f.rig.root.pos.x;
            let (q, c) = (f.pose.take().unwrap(), f.last.clone().unwrap().0);
            phase += speed / 60. / (f.size * crate::rig_motion::road_stride(key as f64));
            f.rig.gait(&q, &c, phase, 1., 0., 0., 12., 0.);
            let floor = f.rig.root.pos.y;
            f.feet.apply(&mut f.rig, floor, -speed * t, 20. + t, true);
            if key == 4 {
                f.reach.apply(&mut f.rig, 0, 1., 1., Haul::Trail, 1. / 60., None, None, false);
                f.reach.carry(&mut f.rig, false, 1., 1. / 60., 0., floor);
            }
            if i >= 24 && i % 4 == 0 {
                let i = (i - 24) / 4;
                let clip = [i * cw, j * ch, (i + 1) * cw, (j + 1) * ch];
                let (ox, oy) = (clip[0] as f64 + 90. - x * k, clip[3] as f64 - 25.);
                s.draw(&f.skin(), ox, oy, k, Vec3::new(0.8, 0.35, 0.25), clip);
                s.line(clip[0], clip, [0.; 3]);
            }
        }
    }
    s.save(&std::env::var("PROBE_OUT").unwrap());
}

/// A blade may pass the face of its bearer in a swing. It never rests there.
#[test]
fn no_weapon_rests_across_its_bearers_face() {
    let mut wrong = vec![];
    for key in [100, 101, 102, 103, 104, 105, 107, 108] {
        for (a, w) in [(SLAM, 57), (RUSH, 43), (FEINT, 46), (BLINK, 41), (ORB, 40), (WAVE, 48), (VOLLEY, 48), (RAIN, 48)] {
            let mut f = Foe::new(key, a, w);
            let mut run = 0;
            for i in -(2 * w)..=50 {
                let t = i as f64 / 60.;
                f.at(t, 1.);
                let flat = |p: V| glam::DVec2::new(projected(p).x, projected(p).y);
                let (hand, tip) = (flat(f.rig.point("hand")), flat(f.rig.point("tip")));
                let face = flat(f.rig.point("head") + V::Y * 0.06 * f.size);
                let d = tip - hand;
                let u = ((face - hand).dot(d) / d.length_squared()).clamp(0., 1.);
                let near = (hand + d * u - face).length() / f.size;
                run = if near < 0.1 { run + 1 } else { 0 };
                // Heavy iron takes a quarter second to pass on its way up.
                if run == if key == 100 { 15 } else { 9 } {
                    wrong.push(format!("{key} {} at {t:.2}: {near:.2}", name(a)));
                }
            }
        }
    }
    assert!(wrong.is_empty(), "across the face: {wrong:#?}");
}

/// A keeper that is carried backwards walks there on planted boots.
/// Faster than this it hops, so there are no steps to measure.
#[test]
fn a_retreat_takes_steps() {
    for key in [100, 102, 104, 105, 107] {
        for speed in [0.8, 1.5, 2.1] {
            let mut f = Foe::new(key, ORB, 40);
            f.at(-1.2, 1.);
            let start = f.rig.root.pos;
            let held: Vec<_> = f.rig.bones.iter().map(|b| (b.pos, b.q)).collect();
            let mut last: Option<[V; 2]> = None;
            let (mut slides, mut steps, mut air) = (0, 0, [false; 2]);
            for i in 0..90 {
                let t = i as f64 / 60.;
                for (b, &(pos, q)) in f.rig.bones.iter_mut().zip(&held) {
                    (b.pos, b.q) = (pos, q);
                }
                f.rig.root.pos = start + V::X * speed * t;
                f.feet.back = (t * 8.).min(1.);
                f.feet.apply(&mut f.rig, start.y, 0., 30. + t, true);
                let now = ["foot", "offFoot"].map(|n| f.rig.point(n));
                let low = now[0].y.min(now[1].y) - start.y;
                assert!(low < 0.11 * f.size, "{key} at {speed} floats {low:.2} at {t:.2}");
                if let Some(last) = last.filter(|_| i > 12) {
                    let mut down = 0;
                    for j in 0..2 {
                        let lifted = now[j].y > start.y + 0.075 * f.size;
                        steps += i32::from(lifted && !air[j]);
                        air[j] = lifted;
                        down += i32::from(!lifted && (now[j].x - last[j].x).abs() > 0.012);
                    }
                    slides += i32::from(down == 2);
                }
                last = Some(now);
            }
            println!("{key} at {speed}: {steps} steps, both boots slide in {slides} pictures");
            assert!(steps >= 2, "{key} at {speed} takes {steps} steps");
            assert!(slides <= 4, "{key} at {speed} slides in {slides} pictures");
        }
    }
}

/// A chained warning is short. Its turn still grows from the first picture.
#[test]
fn a_short_warning_turns_from_rest() {
    for key in 101..=108 {
        for attack in [MIRROR, TOLL, BLINK] {
            for windup in [12., 18., 24., 45.] {
                let spin = |i: i32| {
                    let since = i as f64 / 30.;
                    super::contact::gesture(key, attack, since - windup / 30., since).map_or(0., |g| g.spin)
                };
                assert_eq!(spin(0), 0., "{key} {} starts turned", name(attack));
                let first = (spin(1) - spin(0)).abs();
                assert!(first < 0.2, "{key} {} jumps {first:.2}", name(attack));
            }
        }
    }
}

/// PROBE_OUT=file.ppm
#[test]
#[ignore = "draws the floating keepers at rest for an artist"]
fn hovers() {
    let (cw, ch, k) = (230, 210, 62.);
    let mut s = Sheet::new(cw * 10, ch * 2);
    for (j, calm) in [0., 1.].into_iter().enumerate() {
        for i in 0..10 {
            let mut f = Foe::new(108, SLASH, 40);
            f.path = vec![[0., 400., 0.]; 2];
            f.at(3., 1.);
            super::contact::rest(&mut f.rig, 3. + i as f64 * 0.27, calm);
            let clip = [i * cw, j * ch, (i + 1) * cw, (j + 1) * ch];
            let (ox, oy) = (clip[0] as f64 + 115. - f.rig.root.pos.x * k, clip[3] as f64 - 25.);
            s.draw(&f.skin(), ox, oy, k, Vec3::new(0.8, 0.35, 0.25), clip);
            s.line(clip[0], clip, [0.; 3]);
        }
    }
    s.save(&std::env::var("PROBE_OUT").unwrap());
}

/// Thirty pictures a second must show an overhead blow on its way down.
#[test]
fn overhead_blows_are_seen_coming_down() {
    for key in 100..109 {
        for guarded in [false, true] {
            let mut f = Foe::new(key, SLAM, 57);
            f.guarded = guarded;
            let mut tips = vec![];
            for i in -114..=0 {
                f.at(i as f64 / 60., 1.);
                if i >= -6 && i % 2 == 0 {
                    tips.push(f.tip());
                }
            }
            let up = |i: usize| -tips[i].y;
            assert!(up(2) > 1.1, "{key} is already down one picture early: {:.2}", up(2));
            assert!(up(2) > up(3) + 0.2, "{key} does not come down");
            for w in tips.windows(2) {
                assert!(w[1].x < w[0].x + 0.05, "{key} swings away from the hero");
                let step = (w[1] - w[0]).truncate().length();
                assert!(step < 2.4, "{key} jumps {step:.2} in one picture");
            }
        }
    }
}
