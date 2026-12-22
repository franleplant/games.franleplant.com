//! Foe registration and contact in hero-height units.
use crate::{attack::*, field, flag, fx, number, set};
use js_sys::{Array, Object};
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

pub(crate) fn clamp(n: f64) -> f64 {
    n.clamp(0., 1.)
}
pub(crate) fn ease(n: f64) -> f64 {
    1. - (1. - clamp(n)).powi(3)
}
pub(crate) fn mix(a: f64, b: f64, f: f64) -> f64 {
    a + (b - a) * f
}
pub(crate) fn smooth(x: f64) -> f64 {
    let f = clamp(x);
    f * f * (3. - 2. * f)
}
fn pulse(n: f64) -> f64 {
    (PI * clamp(n)).sin()
}
// These keepers have a supporting stance. The others hover or fly.
pub(crate) fn grounded_keeper(id: usize) -> bool {
    matches!(id, 0 | 2 | 4 | 5 | 7)
}

// A wolf keeps its attack mechanics when the formation changes slots.
#[derive(Clone, Copy)]
pub(crate) struct PounceProfile {
    pub delay: f64,
    pub height: f64,
    pub style: f64,
}

pub(crate) fn pounce_profile(id: f64) -> PounceProfile {
    match id as usize % 3 {
        0 => PounceProfile {
            delay: 0.,
            height: 0.115,
            style: -1.,
        },
        1 => PounceProfile {
            delay: 0.09,
            height: 0.39,
            style: 0.,
        },
        _ => PounceProfile {
            delay: 0.24,
            height: 0.76,
            style: 1.,
        },
    }
}

pub(crate) fn wolf_phase(id: f64, phase: f64) -> f64 {
    let profile = pounce_profile(id);
    let u = clamp((phase - profile.delay) / (1. - profile.delay));
    // The skimmer extends early. All three arrive on the damage tick.
    u - 0.23 * profile.style * u * (1. - u)
}

/// Distance from the hero's root to a melee attacker on the damage tick.
/// Long bodies stop further out. The weapon covers the rest of the gap.
pub(crate) fn guard(kind: usize, boss: usize, rush: bool, captain: bool) -> f64 {
    const SLAM: [f64; 9] = [1.36, 1.17, 1.22, 1.17, 1.22, 1.22, 1.4, 1.12, 1.58];
    const RUSH: [f64; 9] = [1.62, 1.55, 1.66, 1.53, 1.7, 1.64, 1.33, 1.36, 1.83];
    match kind {
        6 if rush => RUSH[boss.min(8)],
        6 => SLAM[boss.min(8)],
        2 if captain => 0.94,
        2 => 0.83,
        3 => 0.52,
        4 if captain => 1.1,
        4 => 1.,
        8 => 0.9,
        5 | 9 => 1.28,
        _ => 0.7,
    }
}

/// Where an armoured keeper's body really stands. The planted blow holds
/// him at his mark while the road position is already backing away.
pub(crate) fn stand(e: &JsValue, boss: usize, x: f64, incoming: f64) -> f64 {
    let attack = number(e, "move") as i32;
    if number(e, "kind") != 6. || !matches!(boss, 0 | 2) || incoming > 0.62 {
        return x;
    }
    match attack {
        SLAM => x.min(guard(6, boss, false, false)),
        RUSH | FEINT | BLINK if incoming < 0.4 => x.min(guard(6, boss, true, false)),
        _ => x,
    }
}

/// How far from a foe's root the hero plants his lead foot to cut it.
/// The sword reaches 1.25. His shoulder stays clear of the ribs.
pub(crate) fn girth(kind: i32, boss: usize) -> f64 {
    match kind {
        6 => [1.45, 1.3, 1.4, 1.34, 1.32, 1.42, 1.46, 1.3, 1.48][boss.min(8)],
        4 => 1.2,
        2 => 1.12,
        5 | 7 | 8 | 9 => 1.04,
        _ => 0.96,
    }
}

fn beat(n: f64) -> f64 {
    n - n.floor()
}

// One continuous clock for suspension, wing joints and the fallback cels.
// The small frequency variation keeps neighbours from repeating a formation.
pub(crate) fn bat_phase(time: f64, id: f64) -> f64 {
    let offset = 2. * PI * beat(id * 0.38196601125);
    let phase = offset + time * (16.4 + 0.61 * offset.cos());
    phase + 0.105 * phase.sin() + 0.13 * (2.4 * time + offset).sin()
}

#[derive(Default, Copy, Clone)]
struct Enemy {
    id: usize,
    kind: usize,
    x: f64,
    tell: f64,
    soaked: bool,
    stun: f64,
    attack: i32,
    windup: f64,
    open: bool,
    retreat: f64,
    leap: f64,
    shot: f64,
    leader: bool,
    slot: usize,
}
impl Enemy {
    fn read(e: &JsValue) -> Self {
        Self {
            id: number(e, "id") as usize,
            kind: number(e, "kind") as usize,
            x: number(e, "x"),
            tell: number(e, "tell"),
            soaked: flag(e, "soaked"),
            stun: number(e, "stun"),
            attack: number(e, "move") as i32,
            windup: number(e, "windup"),
            open: flag(e, "open"),
            retreat: number(e, "retreat"),
            leap: number(e, "leap"),
            shot: number(e, "shot"),
            leader: flag(e, "leader"),
            slot: number(e, "slot") as usize,
        }
    }
    fn wave_step(self, fraction: f64) -> f64 {
        if self.tell == 0. || self.attack != WAVE || self.windup > 32. || self.x > 270. {
            return 1.;
        }
        clamp((self.windup - self.tell + fraction - 1.5) / 8.)
    }
    fn lane(self) -> f64 {
        if self.kind == 6 {
            0.
        } else if self.leader {
            [0., 0.112, -0.132, 0.067]
                .get(self.slot)
                .copied()
                .unwrap_or_default()
        } else {
            [-0.14, 0.12, -0.029, 0.065][self.id % 4]
        }
    }
}

// A projectile landing and the next melee windup can share a tick.
#[wasm_bindgen(js_name=impactAge)]
pub fn impact_age(e: &JsValue, marks: &Array, t: f64) -> f64 {
    let id = number(e, "id");
    for i in (0..marks.length()).rev() {
        let m = marks.get(i);
        let start = number(&m, "start");
        if number(&m, "id") == id
            && start <= t
            && matches!(number(&m, "kind") as i32, fx::HIT | fx::EVADE)
        {
            return if field(&m, "attack") == field(e, "move") {
                t - start
            } else {
                1.
            };
        }
    }
    1.
}
#[wasm_bindgen(js_name=waveStep)]
pub fn wave_step(e: &JsValue, fraction: f64) -> f64 {
    Enemy::read(e).wave_step(fraction)
}
#[wasm_bindgen(js_name=groundLane)]
pub fn ground_lane(e: &JsValue) -> f64 {
    Enemy::read(e).lane()
}

#[wasm_bindgen(js_name=visibleBoss)]
pub fn visible_boss(boss: &JsValue, marks: &Array, t: f64) -> Object {
    let result = Object::new();
    let mut delayed = None;
    let mut broken = false;
    for mark in marks.iter() {
        let start = number(&mark, "start");
        let kind = number(&mark, "kind") as i32;
        if kind == fx::BREAK && (0.0..1.).contains(&(t - start)) {
            broken = true;
        }
        if delayed.is_none() && start > t && flag(&mark, "damage") {
            if let Some(held) =
                field(&mark, "held").filter(|v| v.is_truthy() && number(v, "kind") == 6.)
            {
                delayed = Some((kind, held));
            }
        }
    }
    set(&result, "broken", broken);
    if let Some((kind, held)) = delayed {
        let pending = !boss.is_truthy() || flag(boss, "retreat");
        let src = if pending { &held } else { boss };
        let shown = Object::assign(&Object::new(), src.unchecked_ref());
        if pending {
            set(&shown, "tell", 0);
            set(&shown, "shot", -1);
            set(&shown, "chain", 0);
            set(&result, "pending", kind);
        } else {
            set(&shown, "hp", number(&held, "hp"));
        }
        set(&result, "boss", shown);
    } else {
        set(&result, "boss", boss);
    }
    result
}

#[wasm_bindgen(js_name=recoverPose)]
pub fn recover_pose(p: &JsValue, before: &JsValue, age: f64) -> JsValue {
    // Keep the delayed hit registered, but start yielding immediately on
    // contact. Holding another 42 ms here bunches up the retreat ticks.
    let f = smooth(age / 0.272);
    if f >= 1. {
        return p.clone();
    }
    if f == 0. {
        return before.clone();
    }
    let dy = if number(p, "sprite") == 4. {
        (number(p, "size") - number(before, "size")) / 2.
    } else {
        0.
    };
    let pose = Object::assign(&Object::new(), p.unchecked_ref());
    set(&pose, "x", mix(number(before, "x"), number(p, "x"), f));
    set(&pose, "y", mix(number(before, "y") + dy, number(p, "y"), f));
    pose.into()
}

// Cel height and hip pivot, independent of weapon length.
const REGISTRATION: [&[[f64; 2]]; 6] = [
    &[
        [0.68, 0.45],
        [0.85, 0.42],
        [0.7, 0.5],
        [0.7, 0.49],
        [0.64, 0.47],
        [0.54, 0.59],
    ],
    &[
        [0.56, 0.5],
        [0.48, 0.53],
        [0.72, 0.45],
        [0.61, 0.5],
        [0.58, 0.51],
        [0.65, 0.53],
    ],
    &[[0.54, 0.51], [0.54, 0.51], [0.5, 0.5]],
    &[
        [1.16, 0.5],
        [0.94, 0.56],
        [0.88, 0.55],
        [1.19, 0.56],
        [1.08, 0.53],
        [1.19, 0.48],
        [0.94, 0.58],
        [0.98, 0.596],
        [1.1, 0.453],
        [1.16, 0.56],
        [1.14, 0.57],
        [0.96, 0.6],
    ],
    &[
        [0.9, 0.55],
        [0.73, 0.61],
        [0.83, 0.47],
        [0.89, 0.53],
        [1.06, 0.5],
        [0.68, 0.62],
    ],
    &[
        [1.46, 0.58],
        [1.81, 0.5],
        [1.13, 0.47],
        [1.13, 0.37],
        [1.27, 0.38],
        [1.42, 0.38],
        [1.08, 0.595],
        [1.1, 0.58],
        [1.37, 0.48],
    ],
];

#[derive(Default)]
struct Motion {
    boss_id: usize,
    escort: bool,
    skeletal: bool,
    time: f64,
    fraction: f64,
    ratio: f64,
    incoming: f64,
    recoil: f64,
    reduced: bool,
    prev: Option<(f64, f64)>,
}
struct Pose {
    depth: Option<f64>,
    x: f64,
    y: f64,
    frame: usize,
    sprite: usize,
    anchor: f64,
    size: f64,
    angle: f64,
}

#[wasm_bindgen(js_name=enemyPose)]
pub fn enemy_pose(m: &JsValue) -> Object {
    let e = Enemy::read(&field(m, "e").unwrap_throw());
    let boss_id = field(m, "bossId")
        .and_then(|v| v.as_f64())
        .unwrap_or_else(|| (number(m, "stage") - 1.) % 3.);
    let motion = Motion {
        boss_id: boss_id as usize,
        escort: flag(m, "escort"),
        skeletal: flag(m, "skeletal"),
        time: number(m, "time"),
        fraction: number(m, "fraction"),
        ratio: number(m, "ratio"),
        incoming: number(m, "incoming"),
        recoil: number(m, "recoil"),
        reduced: flag(m, "reduced"),
        prev: field(m, "prev")
            .filter(|v| v.is_truthy())
            .map(|v| (number(&v, "x"), number(&v, "leap"))),
    };
    let p = pose(e, motion);
    let obj = Object::new();
    set(&obj, "depth", p.depth);
    set(&obj, "x", p.x);
    set(&obj, "y", p.y);
    set(&obj, "frame", p.frame as u32);
    set(&obj, "sprite", p.sprite as u32);
    set(&obj, "anchor", p.anchor);
    set(&obj, "size", p.size);
    set(&obj, "angle", p.angle);
    obj
}

// Ease into and out of the engine's 17-unit retreat ticks. The thirteenth
// step is the last one on a seal break. Leave the optional fourteenth and
// the subsequent walk in road coordinates.
pub(crate) fn retreat_progress(x: f64, mark: f64) -> f64 {
    ramped_travel((x - mark) / (13. * 17.), 0.18)
}

fn ramped_travel(u: f64, ramp: f64) -> f64 {
    let u = clamp(u);
    let end = u.min(1. - u);
    let travel = if end < ramp {
        end * end / (2. * ramp)
    } else {
        end - ramp * 0.5
    } / (1. - ramp);
    if u < 0.5 {
        travel
    } else {
        1. - travel
    }
}

// Stage units are hero heights. Leave a little margin below 0.14 per 40 ms.
pub(crate) const ONI_RETREAT_SPEED: f64 = 3.45;

pub(crate) fn oni_wave_step(elapsed: f64, chained: bool) -> f64 {
    // Keep the slam planted through compression. A long constant-speed
    // middle leaves time for both boots before the wave lands.
    ramped_travel((elapsed - if chained { 4.35 } else { 0. }) / 20., 0.16)
}

/// Is this part of a warning spent in the air?
pub(crate) fn aloft(attack: i32, tell: bool, left: f64) -> bool {
    tell && match attack {
        SLAM => left <= 17.5,
        POUNCE => left <= 10.5,
        HOWL => left <= 16.5,
        BLINK => true,
        _ => false,
    }
}
/// A keeper knocked back or backing off stays inside the frame. Farther out
/// it is still walking in, and the two meet again off screen.
fn hold_in_frame(x: f64) -> f64 {
    if x < 500. {
        x
    } else if x < 675. {
        500. + 0.26 * (x - 500.)
    } else if x < 900. {
        545.5 + (x - 675.) * (354.5 / 225.)
    } else {
        x
    }
}

fn pose(e: Enemy, m: Motion) -> Pose {
    let Motion {
        boss_id,
        escort,
        skeletal,
        time,
        fraction,
        ratio,
        incoming,
        recoil,
        reduced,
        prev,
    } = m;
    let boss = e.kind == 6;
    let armoured = boss && grounded_keeper(boss_id);
    let recoil = if armoured { 0. } else { recoil };
    let sprite = if boss {
        [3, 4, 5, 4, 5, 3, 4, 5, 4]
            .get(boss_id)
            .copied()
            .unwrap_or(5)
    } else {
        [0, 0, 1, 2, 3, 4, 5, 0, 3, 4]
            .get(e.kind)
            .copied()
            .unwrap_or(0)
    };
    let air = matches!(sprite, 2 | 4);
    let captain = e.leader && e.slot == 0;
    let flank = e.leader && e.slot != 0;
    let tell = e.tell > 0.;
    let left = e.tell - fraction;
    let progress = if tell {
        clamp(1. - left / e.windup)
    } else {
        0.
    };
    let speed = [2.35, 2.62, 4.9, 1.31, 1., 1.52][sprite];
    let phase = if sprite == 2 {
        beat(bat_phase(time, e.id as f64) / (2. * PI))
    } else {
        beat(time * speed * if e.soaked { 0.68 } else { 1. } + e.id as f64 * 0.38197)
    };
    let cycle = (phase * 4.).floor() as usize;
    let walking =
        !tell && e.retreat == 0. && e.stun == 0. && !e.open && prev.is_none_or(|(x, _)| x > e.x);
    let (from, old_leap) = prev.unwrap_or((e.x, e.leap));
    // The ronin draws from a planted stance. Only the step itself is quick.
    let planted = boss && skeletal && boss_id == 4 && e.attack == BLINK;
    let leap = if planted {
        0.
    } else if e.kind == 2 && tell && matches!(e.attack, HOWL | POUNCE) {
        let howl = e.attack == HOWL;
        let u = wolf_phase(e.id as f64, 1. - left / if howl { 15. } else { 10. });
        let height = pounce_profile(e.id as f64).height * if howl { 1. } else { 0.76 };
        4. * height * u * (1. - u)
    } else {
        // The sim keeps the height of a leap that was broken off. The
        // drawing lets go of it, and the stage makes the body fall.
        let rise = if e.attack == BLINK { 5. * (e.windup - left).max(0.) } else { 100. };
        if aloft(e.attack, tell, left) {
            // The last tick is held while the hero falls, so stop at the road.
            mix(old_leap, e.leap, fraction).min(rise).max(0.) / 100.
        } else {
            0.
        }
    };
    let step = if reduced || !walking || skeletal {
        0.
    } else {
        pulse(beat(phase * 2.))
    };
    let retreat = clamp((e.retreat - fraction) / if boss { 18. } else { 11. });
    let road = mix(from, e.x, fraction.min(1.));
    let position = if armoured
        && matches!(boss_id, 0 | 2)
        && !tell
        && (e.retreat > 0. || from < e.x)
        && matches!(e.attack, SLAM | RUSH | FEINT)
    {
        let mark = if e.attack == SLAM { 263. } else { 260. };
        let span = 13. * 17.;
        (mark + span * retreat_progress(road, mark) + (road - mark - span).max(0.)) * ratio
    } else {
        road * ratio
    };
    let position = if boss && skeletal {
        hold_in_frame(position / ratio) * ratio
    } else {
        position
    };
    let rush = matches!(e.attack, RUSH | FEINT | BLINK | BRACE);
    let mark = guard(e.kind, boss_id, rush, captain);
    let rest = position.max(if boss {
        // The longest reach sets the guard, so changing the attack does
        // not move the keeper.
        if skeletal { guard(6, boss_id, true, false).max(1.34) + 0.18 } else { 1.46 }
    } else if air {
        0.72
    } else {
        0.88
    });
    let wave = e.attack == WAVE;
    let windup = match e.attack {
        _ if rush => 10.,
        SLAM => 8.,
        HOWL => 12.,
        _ => 6.,
    };
    let committed = !flank && (rush || matches!(e.attack, SLAM | SLASH | WALL | POUNCE | HOWL));
    let attack = if committed && tell {
        clamp(1. - left / windup).powf(1.62)
    } else {
        0.
    };
    let impact = if boss && skeletal && boss_id == 0 && committed && !tell {
        // Do not release the entire guard-to-road gap on the first few
        // ticks of the cubic recoil. Wait for the loaded leg to push off.
        let duration = ((rest - mark) / (ONI_RETREAT_SPEED * 0.84)).clamp(0.24, 0.84);
        1. - ramped_travel((incoming - 0.12) / duration, 0.16)
    } else if committed {
        1. - ease((incoming - 0.055) / 0.26)
    } else {
        0.
    };
    // The bat closes over the full ten-tick trajectory. Round both ends
    // of the swoop and let the braking stroke carry it back up.
    let contact = if sprite == 2 && committed {
        let descent = if tell { smooth(1. - left / 10.) } else { 0. };
        descent.max(1. - smooth(incoming / 0.32))
    } else {
        attack.max(impact)
    };
    // Register the leading edge, muzzle, wing or haft at the guard.
    let target = match sprite {
        _ if skeletal => mark,
        1 if captain => 0.74,
        3 if boss => {
            if rush {
                0.96
            } else {
                0.87
            }
        }
        3 if captain => 0.84,
        3 if e.kind == 4 => 0.78,
        3 => 0.71,
        4 => 1.28,
        5 => 1.14,
        _ => 0.62,
    };
    let mut x =
        mix(rest, target, contact) + recoil * if boss { 0.078 } else { 0.15 } * (1. - contact);
    // Pounce leap is a ground launch. Applying it to a flying bat made
    // it jump upwards just as the shoulders tucked for the descent.
    let mut y = if sprite == 2 {
        0.
    } else {
        -leap - step * if sprite == 3 { 0.037 } else { 0.072 }
    };
    let mut angle = 0.;
    let mut frame = 0;
    let mut scale = if boss && sprite != 5 {
        if sprite == 4 {
            1.62
        } else {
            1.25
        }
    } else if captain {
        1.2
    } else {
        1.
    };
    let backstep = e.wave_step(fraction);
    if boss && wave && skeletal && boss_id == 0 && tell {
        let chained = e.windup <= 32. && e.x <= 270.;
        let step = oni_wave_step(e.windup - left, chained);
        let start = if chained { guard(6, boss_id, false, false) } else { rest };
        x = mix(start, rest.max(2.86), step);
    } else if boss && wave {
        if backstep < 1. {
            let start = match (skeletal, sprite) {
                (true, _) => guard(6, boss_id, sprite == 5, false),
                (false, 5) => 1.14,
                _ => 0.87,
            };
            x = mix(start, rest.max(2.86), smooth(backstep));
            if !reduced {
                y -= 0.22 * pulse(backstep);
            }
        } else {
            let retreating = if tell {
                ease((e.windup - left) / 6.)
            } else if e.open {
                1. - ease(incoming / 0.37)
            } else {
                0.
            };
            x += (2.86 - rest).max(0.) * retreating;
            if tell && !reduced {
                y -= 0.16 * pulse((e.windup - left) / 6.);
            }
        }
    }
    if air {
        let altitude = if sprite == 2 {
            1.17
        } else if boss {
            0.29
        } else {
            0.84
        };
        y -= altitude
            + if reduced {
                0.
            } else if sprite == 2 {
                (time * 2.4 + e.id as f64).sin() * 0.034
            } else {
                (time * 4. + e.id as f64).sin() * 0.084
            };
    } else if !armoured && e.retreat != 0. {
        y -= pulse(retreat) * if boss { 0.3 } else { 0.16 };
    }

    match sprite {
        0 => {
            if flank && tell {
                if e.attack == WALL && left < 14. {
                    frame = [0, 3, 4, 3][cycle];
                    if !reduced {
                        y -= 0.044 * pulse(beat(phase * 2.));
                    }
                } else if e.attack == WALL {
                    let prep = (e.windup - left) / (e.windup - 14.);
                    let shift = prep + if e.slot == 3 { 0.46 } else { 0. };
                    frame = if !(0.41..1.16).contains(&shift) {
                        0
                    } else if shift < 0.79 {
                        3
                    } else {
                        4
                    };
                    if !reduced {
                        angle = 0.072 * (2. * PI * shift).sin();
                    }
                } else if !reduced {
                    angle = 0.049 * (time * 7. + e.slot as f64).sin();
                }
            } else if contact > 0.08 {
                frame = 5;
                y -= 0.21 * contact;
            } else if tell {
                frame = if progress > 0.3 { 1 } else { 3 };
                y -= 0.14 * pulse((progress - 0.29) * 1.42);
            } else if walking {
                frame = [0, 3, 4, 3][cycle];
            } else if e.open || e.retreat != 0. {
                frame = 3;
            }
        }
        1 => {
            if tell {
                let spring = if e.attack == HOWL { 15. } else { 10. };
                frame = if left > spring {
                    1
                } else if left > spring * 0.67 {
                    5
                } else if left > spring * 0.25 {
                    0
                } else {
                    4
                };
                if e.attack == HOWL && left > spring + 4. && progress > 0.13 + e.slot as f64 * 0.054
                {
                    frame = 5;
                }
                x += 0.085 * (1. - progress * 1.65).max(0.);
            } else if impact > 0.1 {
                frame = 4;
            } else if walking {
                frame = [5, 0, 4, 3][cycle];
            } else {
                frame = if e.retreat != 0. { 3 } else { 1 };
            }
            y -= 0.19 * contact;
            if walking && !skeletal {
                y -= 0.058 * pulse(phase * 2.);
            }
            if tell && left > 10. {
                angle = 0.07 * (progress * PI).sin();
            }
        }
        2 => {
            frame = usize::from(contact <= 0.16 && phase > 0.5);
            y = mix(y, -0.43, contact);
            angle = -0.43 * contact;
        }
        3 => {
            frame = if e.retreat != 0. || (recoil > 0.42 && e.open) {
                8
            } else if impact > 0.26 {
                if rush {
                    7
                } else {
                    6
                }
            } else if e.open || e.shot >= 0. {
                6
            } else if tell {
                if e.attack == WALL {
                    if left > 14. {
                        11
                    } else if left > 3. {
                        5
                    } else {
                        6
                    }
                } else if rush {
                    if left > 11. {
                        4
                    } else {
                        7
                    }
                } else if left < 2.3 {
                    6
                } else if left < (if wave { 27. } else { 17. }) {
                    5
                } else if progress > 0.12 {
                    4
                } else {
                    3
                }
            } else if walking {
                [3, 9, 10, 4][cycle]
            } else {
                3
            };
        }
        4 => {
            let rain = e.attack == RAIN;
            if e.open || e.stun != 0. {
                frame = 2;
            } else if e.retreat != 0. {
                frame = 3;
            } else if e.shot >= 0. {
                frame = if rain { 4 } else { 5 };
            } else if tell {
                let release = if rain {
                    33.
                } else if e.attack == VOLLEY {
                    20.
                } else {
                    26.
                };
                frame = if left > release {
                    3
                } else if rain {
                    4
                } else {
                    1
                };
            }
            if tell {
                y -= if rain { 0.38 } else { 0.18 } * pulse(progress);
                angle = -0.094 * pulse(progress);
            }
            if e.open {
                y += if boss { 0.21 } else { 0.32 };
            }
        }
        5 => {
            if impact > 0.5 {
                frame = 6;
            } else if e.retreat != 0. {
                frame = if retreat > 0.54 {
                    8
                } else if retreat > 0.22 {
                    5
                } else {
                    3
                };
            } else if e.open {
                frame = if recoil > 0.33 {
                    8
                } else if incoming < 0.26 {
                    7
                } else {
                    2
                };
            } else if e.shot >= 0. {
                frame = 7;
            } else if tell && wave {
                frame = if left > 30. {
                    3
                } else if left > 23. {
                    1
                } else {
                    6
                };
            } else if tell && e.attack == FEINT && left > 15. {
                frame = if left > 33. {
                    4
                } else if left > 25. {
                    1
                } else if left > 21. {
                    5
                } else {
                    3
                };
                y -= 0.21 * pulse((25. - left) / 10.);
            } else if tell {
                frame = if left <= 2.4 {
                    6
                } else if left <= 5.3 {
                    5
                } else if left <= 10. {
                    4
                } else if left <= 16. {
                    3
                } else if progress > 0.24 {
                    1
                } else {
                    3
                };
                y -= 0.15 * pulse((10. - left) / 8.);
                x += 0.1 * (PI * progress * 1.5).sin() * (1. - contact);
                angle = 0.067 * (PI * progress * 2.).sin() * (1. - contact);
            } else if walking {
                frame = [3, 4, 5, 4][cycle];
            }
        }
        _ => unreachable!(),
    }
    if boss && wave && backstep < 1. {
        frame = if sprite == 4 {
            if backstep == 0. {
                5
            } else if backstep < 0.64 {
                3
            } else {
                1
            }
        } else if backstep == 0. {
            6
        } else if backstep < 0.64 {
            8
        } else if sprite == 5 {
            3
        } else {
            4
        };
        if !reduced {
            angle += 0.077 * pulse(backstep);
        }
    }
    if e.leader && e.stun != 0. {
        let fall = clamp((14. - e.stun + fraction) / 12.);
        frame = 2;
        y -= 0.34 * pulse(fall);
        angle = fall * 1.32;
    }
    if e.leader && e.attack == HOWL {
        // Stagger the rear wolves' takeoff and separate their landing lines.
        let flight = if tell {
            pulse(wolf_phase(e.id as f64, 1. - left / 15.))
        } else {
            0.
        };
        let rear = (e.slot % 2) as f64;
        let spread = [0.28, 0.13, -0.005, -0.116]
            .get(e.slot)
            .copied()
            .unwrap_or_default();
        x -= spread * (1. - contact);
        y -= rear * (0.099 + 0.06 * flight);
        if flank {
            scale *= 0.84;
            if tell && left > 4. && left < 16. && e.stun == 0. {
                frame = if left > 11. + rear * 2. {
                    5
                } else if left > 7. - rear * 2. {
                    0
                } else {
                    4
                };
            }
        }
    }
    if flank {
        let depth = (e.slot % 2) as f64 + e.slot as f64 * 0.18;
        scale *= 1. - 0.135 * depth;
        if sprite != 0 && (!skeletal || air) {
            y -= 0.136 * depth;
        }
    }
    let mut depth = None;
    if skeletal && escort && !boss {
        let spread = (1. - contact) * smooth((728. - position / ratio) / 220.);
        let caster = matches!(e.kind, 5 | 9);
        let lane = mix(e.lane(), -0.265, spread) * (1. - contact);
        depth = Some(lane);
        x -= spread
            * if e.kind == 7 {
                0.97
            } else if caster {
                0.86
            } else {
                0.17
            };
        y += if air {
            -spread * if caster { 0.94 } else { 0.58 }
        } else {
            lane
        };
        scale *= 1. - spread * 0.125;
    } else if skeletal && !boss && !air {
        let lane = e.lane() * (1. - contact);
        depth = Some(lane);
        y += lane;
        scale *= 1. + lane * 0.39;
    } else if !boss && !e.leader && !air && contact == 0. {
        let d = (e.id % 3) as f64 * 0.037;
        y -= d;
        scale *= 1. - d;
    }
    let frames = REGISTRATION[sprite];
    let [height, anchor] = frames.get(frame).copied().unwrap_or(frames[0]);
    let size = if !skeletal {
        height * scale
    } else if boss {
        [1.48, 1.31, 1.43, 1.34, 1.35, 1.52, 1.28, 1.44, 1.39]
            .get(boss_id)
            .copied()
            .unwrap_or(1.41)
    } else {
        [1., 0.71, 0.74, 0.62, 1.131, 0.856, 1.42, 0.87, 1.05, 0.92]
            .get(e.kind)
            .copied()
            .unwrap_or(0.8)
            * scale
    };
    angle += recoil * if boss { 0.076 } else { 0.24 } * (1. - contact);
    Pose {
        depth,
        x,
        y,
        frame,
        sprite,
        anchor,
        size,
        angle: if reduced { 0. } else { angle },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn contact(kind: usize, attack: i32, captain: bool) -> Pose {
        pose(
            Enemy {
                kind,
                attack,
                leader: captain,
                x: 260.,
                shot: -1.,
                ..Enemy::default()
            },
            Motion {
                ratio: 0.00514,
                skeletal: true,
                recoil: 0.8,
                ..Motion::default()
            },
        )
    }
    #[test]
    fn grounded_keepers_take_recoil_in_the_rig_without_stage_bounce() {
        for boss_id in [0, 2, 4, 5, 7] {
            let sample = |recoil| {
                pose(
                    Enemy {
                        kind: 6,
                        x: 310.,
                        open: true,
                        shot: -1.,
                        ..Default::default()
                    },
                    Motion {
                        boss_id,
                        skeletal: true,
                        ratio: 0.006,
                        incoming: 1.,
                        recoil,
                        ..Default::default()
                    },
                )
            };
            let p = sample(1.);
            assert_eq!((p.x, p.y, p.angle), (sample(0.).x, 0., 0.));
        }
    }

    #[test]
    fn wolf_leaps_separate_before_a_shared_contact() {
        let sample = |id, tell| {
            pose(
                Enemy {
                    id,
                    kind: 2,
                    attack: HOWL,
                    x: 240.,
                    leader: true,
                    slot: 0,
                    tell,
                    windup: 26.,
                    shot: -1.,
                    ..Default::default()
                },
                Motion {
                    skeletal: true,
                    ratio: 0.006,
                    incoming: 1.,
                    ..Default::default()
                },
            )
        };
        assert!((sample(11, 10.).y - sample(12, 10.).y).abs() > 0.05);
        let [low, mid, high] = [12, 13, 14].map(|id| sample(id, 6.).y);
        assert!(low - mid > 0.2 && mid - high > 0.2, "{low} {mid} {high}");
        assert_eq!(wolf_phase(14., 0.2), 0.);
        assert!(wolf_phase(12., 0.2) > wolf_phase(13., 0.2));
        assert_eq!(wolf_phase(11., 1.), wolf_phase(12., 1.));
        assert_eq!(wolf_phase(11., 0.), wolf_phase(12., 0.));
    }

    #[test]
    fn melee_edges_close_to_the_guard_even_during_recoil() {
        for (kind, attack, captain, x) in [
            (1, SLASH, false, 0.7),
            (2, POUNCE, false, 0.83),
            (2, HOWL, true, 0.94),
            (4, SLAM, false, 1.0),
            (4, WALL, true, 1.1),
            (8, BRACE, false, 0.9),
            (6, RUSH, false, 1.62),
            (6, SLAM, false, 1.36),
        ] {
            let p = contact(kind, attack, captain);
            assert!((p.x - x).abs() < 1e-12);
            assert_eq!(p.depth.unwrap_or_default(), 0.);
        }
    }
    #[test]
    fn bat_phase_has_independent_offsets_and_continuous_speed() {
        for id in 0..16 {
            let phase = |time| bat_phase(time, id as f64);
            for other in 0..id {
                let diff = phase(0.) - bat_phase(0., other as f64);
                assert!(diff.cos() < 0.99, "{id} {other}");
            }
            for ms in 0..1000 {
                let t = ms as f64 / 1000.;
                let speed = (phase(t + 0.001) - phase(t)) * 1000.;
                assert!((13. ..20.).contains(&speed));
            }
        }
    }

    #[test]
    fn bat_swoop_ignores_ground_leap_and_brakes_at_contact() {
        let sample = |ms: i32| {
            let time = ms as f64 * 0.001;
            let remaining = (-time * crate::FPS as f64).max(0.);
            pose(
                Enemy {
                    kind: 3,
                    id: 14,
                    attack: POUNCE,
                    x: 164. + 7.9 * remaining,
                    leap: 33.,
                    tell: remaining.ceil(),
                    windup: 19.,
                    ..Default::default()
                },
                Motion {
                    time,
                    fraction: remaining.ceil() - remaining,
                    ratio: 0.00966,
                    skeletal: true,
                    incoming: if ms < 0 { 1. } else { time },
                    ..Default::default()
                },
            )
        };
        for ms in -320..=280 {
            let a = sample(ms);
            let b = sample(ms + 40);
            assert!((b.x - a.x).abs() < 0.35, "bat horizontal jump at {ms}");
            assert!((b.y - a.y).abs() < 0.16, "bat vertical jump at {ms}");
        }
        assert!(sample(-160).y < sample(0).y && sample(160).y < sample(0).y);
        assert!((sample(1).y - sample(-1).y).abs() < 0.001);
    }

    #[test]
    fn bat_dives_to_wing_contact() {
        let p = contact(3, POUNCE, false);
        assert_eq!((p.sprite, p.frame, p.size, p.angle), (2, 0, 0.62, -0.43));
        assert!((p.y + 0.43).abs() < 1e-12);
        assert!((p.x - 0.52).abs() < 1e-12);
    }
    #[test]
    fn oni_wave_reset_transfers_weight_before_leaving_the_slam_mark() {
        for ratio in [0.00514, 0.00966, 0.011] {
            let sample = |ms: i32| {
                let ticks = ms as f64 * 0.001 * crate::FPS as f64;
                pose(
                    Enemy {
                        kind: 6,
                        x: 263.,
                        attack: WAVE,
                        windup: 32.,
                        tell: 32. - ticks.floor(),
                        shot: -1.,
                        ..Default::default()
                    },
                    Motion {
                        ratio,
                        fraction: ticks.fract(),
                        incoming: 1.,
                        boss_id: 0,
                        skeletal: true,
                        ..Default::default()
                    },
                )
            };
            assert_eq!(sample(140).x, 1.36);
            for ms in 0..820 {
                let a = sample(ms);
                let b = sample(ms + 40);
                assert_eq!((a.y, b.y), (0., 0.));
                assert!((0. ..=0.14).contains(&(b.x - a.x)), "{ratio} {ms}");
            }
            assert!((sample(820).x - (263. * ratio).max(2.86)).abs() < 1e-9);
        }
    }

    #[test]
    fn chained_wave_holds_thrust_then_opens_the_lane() {
        let mut e = Enemy {
            kind: 6,
            x: 260.,
            windup: 32.,
            tell: 31.,
            attack: WAVE,
            shot: -1.,
            ..Enemy::default()
        };
        let motion = || Motion {
            boss_id: 2,
            skeletal: true,
            ratio: 0.00514,
            ..Motion::default()
        };
        let p = pose(e, motion());
        assert_eq!((p.frame, p.x), (6, 1.66));
        e.tell = 26.;
        assert_eq!(e.wave_step(0.), 0.5625);
        assert_eq!(pose(e, motion()).frame, 8);
        e.tell = 21.;
        assert!((pose(e, motion()).x - 2.86).abs() < 1e-12);
        e.x = 280.;
        e.tell = 31.;
        assert_eq!(e.wave_step(0.), 1.);
    }
}

/// Native entry for the skinned contact sweep in webgl/probe.rs.
#[cfg(test)]
pub(crate) fn probe(
    e: &crate::hero_motion::Enemy,
    leap: f64,
    boss_id: usize,
    ratio: f64,
    time: f64,
    fraction: f64,
    incoming: f64,
    prev: Option<(f64, f64)>,
) -> crate::hero_motion::Pose {
    let n = |v: f64| if v.is_nan() { 0. } else { v };
    let p = pose(
        Enemy {
            id: n(e.id) as usize,
            kind: e.kind as usize,
            x: e.x,
            tell: n(e.tell),
            stun: n(e.stun),
            attack: n(e.attack) as i32,
            windup: n(e.windup),
            open: n(e.open) != 0.,
            retreat: n(e.retreat),
            leap,
            shot: -1.,
            leader: n(e.leader) != 0.,
            slot: n(e.slot) as usize,
            ..Enemy::default()
        },
        Motion {
            boss_id,
            skeletal: true,
            time,
            fraction,
            ratio,
            incoming,
            prev,
            ..Motion::default()
        },
    );
    crate::hero_motion::Pose {
        sprite: p.sprite as f64,
        x: p.x,
        y: p.y,
        size: p.size,
        depth: p.depth.unwrap_or(0.),
    }
}
