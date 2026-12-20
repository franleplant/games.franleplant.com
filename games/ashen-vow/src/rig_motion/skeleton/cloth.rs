//! Four fixed-step chains drive a variable number of mesh followers.
//! Keep the delayed edge and hair samples on each actor's own clock.
use super::*;
use crate::rig::ClothSolver;
use std::collections::VecDeque;

#[derive(Default)]
struct Spring {
    frequency: f64,
    decay: f64,
    angle: f64,
    velocity: f64,
}
impl Spring {
    fn new(frequency: f64, decay: f64) -> Self {
        Self {
            frequency,
            decay,
            ..Default::default()
        }
    }
    fn step(&mut self, target: f64, dt: f64) -> f64 {
        if dt <= 0. {
            self.velocity = 0.;
            self.angle = target;
            return target;
        }
        let offset = self.angle - target;
        let fade = (-self.decay * dt).exp();
        let (s, c) = (self.frequency * dt).sin_cos();
        let s = s / self.frequency;
        self.angle = target + fade * (offset * c + (self.velocity + self.decay * offset) * s);
        self.velocity = fade
            * (self.velocity * (c - self.decay * s)
                - offset * (self.frequency * self.frequency + self.decay * self.decay) * s);
        self.angle
    }
}
#[derive(Clone, Copy, Default)]
struct Wave {
    billow: f64,
    tuck: f64,
    lift: f64,
    turn: f64,
    brake: f64,
    stream: f64,
    whip: f64,
    pitch: f64,
}
impl Wave {
    fn blend(self, b: Self, f: f64) -> Self {
        Self {
            billow: mix(self.billow, b.billow, f),
            tuck: mix(self.tuck, b.tuck, f),
            lift: mix(self.lift, b.lift, f),
            turn: mix(self.turn, b.turn, f),
            brake: mix(self.brake, b.brake, f),
            stream: mix(self.stream, b.stream, f),
            whip: mix(self.whip, b.whip, f),
            pitch: mix(self.pitch, b.pitch, f),
        }
    }
}
#[derive(Clone, Copy, Default)]
struct Reading {
    time: f64,
    cloth: Wave,
    hair: Wave,
}
#[derive(Default)]
struct Link {
    strand: usize,
    level: f64,
    gain: f64,
    side: f64,
    parent_level: usize,
    phase: f64,
    frequency: f64,
    wing: f64,
    spring: Spring,
    twist: Spring,
    previous: Q,
    node: Joint,
    kind: i32,
    parent: usize,
}

#[wasm_bindgen]
pub struct Drape {
    solver: ClothSolver,
    axes: [V; 4],
    links: Vec<Link>,
    history: VecDeque<Reading>,
    time: f64,
    anchor: V,
    velocity: V,
    plate: f64,
    hair_frame: Q,
}

fn profiles(hero: bool, lord: bool, cape: bool, tail: bool) -> [[f64; 11]; 4] {
    let params = if lord {
        [
            (0.153, 0.009, 0.51),
            (0.136, 0.013, 0.56),
            (0.098, 0.032, 0.45),
        ]
    } else {
        [
            (0.026, 0.026, 0.74),
            (0.033, 0.031, 0.68),
            (0.047, 0.074, 0.55),
        ]
    };
    let mut rows = [
        [2., -0.06, 0.11, 0.04, -1., -0.24, 0.15, 0.46, 0., 0., 0.],
        [2., -0.06, 0.09, -0.045, -1., -0.39, -0.24, 0.39, 0., 0., 0.],
        [4., -0.061, 0.078, 0., -1., -0.46, 0., 0.29, 0., 0., 0.],
        [0., -0.068, 0.044, 0., -0.74, -1., 0., 0.34, 0., 0., 0.],
    ];
    if cape {
        rows[0][4..8].copy_from_slice(&[-0.43, -1., 0.13, 0.64]);
        rows[1][4..8].copy_from_slice(&[-0.56, -1., -0.18, 0.57]);
    }
    if tail {
        rows[3] = [0., -0.35, 0.044, 0., -1., 0.16, 0.09, 0.63, 0., 0., 0.]
    }
    for (i, row) in rows.iter_mut().enumerate() {
        let (drag, k, limit) = if (hero || lord) && i < 3 {
            params[i]
        } else {
            (
                if cape { 0.063 } else { 0.043 },
                if i == 2 {
                    0.053
                } else if cape {
                    0.021
                } else {
                    0.016
                },
                if i == 2 {
                    0.46
                } else if cape {
                    0.59
                } else {
                    0.65
                },
            )
        };
        row[8..].copy_from_slice(&[limit, drag, k]);
    }
    rows
}

fn bind_links(hero: bool, lord: bool, spec: &[f64]) -> Vec<Link> {
    let mut lock = 0.;
    let mut links = Vec::new();
    // Rows describe the hierarchy once, including procedural sibling locks.
    for (i, row) in spec.chunks_exact(11).enumerate() {
        let strand = (row[0] as usize).min(3);
        let level = row[1].clamp(0., 3.);
        let side = row[3];
        let kind = row[6] as i32;
        let hair = (hero || lord) && strand == 2 && level > 0.;
        let phase = if hair {
            lock += 1.;
            2.4 * (lock - 1.) + 0.71 * side
        } else {
            0.
        };
        let frequency = if hero { 52. } else { 43. } - 7. * level + 3. * phase.sin();
        let mut spring = Spring::default();
        let mut twist = Spring::default();
        if kind == 2 {
            (spring, twist) = if side > 0. {
                (Spring::new(18., 6.), Spring::new(30., 8.5))
            } else {
                (Spring::new(26., 7.5), Spring::new(23., 6.5))
            }
        } else if hair {
            spring = Spring::new(
                frequency,
                if hero {
                    18. - 3. * level
                } else {
                    14. - 2. * level
                } + phase.cos(),
            )
        } else if level == 3. && strand < 2 {
            if hero {
                spring = if side < 0. {
                    Spring::new(26., 8.)
                } else {
                    Spring::new(32., 10.)
                }
            }
            if lord {
                spring = if side < 0. {
                    Spring::new(21., 7.)
                } else {
                    Spring::new(28., 9.)
                }
            }
        }
        links.push(Link {
            strand,
            level,
            gain: if i == 1 {
                if lord {
                    0.83
                } else {
                    0.68
                }
            } else {
                row[2]
            },
            side,
            parent_level: (row[4] as usize).min(3),
            wing: row[5],
            kind,
            parent: (row[7] as usize).min(i.saturating_sub(1)),
            node: Joint {
                position: V::read(&row[8..]),
                ..Default::default()
            },
            frequency,
            phase,
            spring,
            twist,
            ..Default::default()
        });
    }
    links
}

#[wasm_bindgen]
impl Drape {
    // Replacing a procedural mesh with a loaded skin changes its bones.
    // Keep the same actor clock, velocity and live Verlet chains.
    pub fn rebind(&mut self, enemy: f64, keeper: f64, spec: &[f64]) {
        self.links = bind_links(enemy.is_nan() && keeper.is_nan(), keeper == 2., spec);
        self.history.clear();
    }

    #[wasm_bindgen(constructor)]
    pub fn new(enemy: f64, keeper: f64, spec: &[f64]) -> Self {
        let hero = enemy.is_nan() && keeper.is_nan();
        let lord = keeper == 2.;
        let specs = profiles(
            hero,
            lord,
            [2., 4., 7.].contains(&keeper) || [5., 9.].contains(&enemy),
            enemy == 2.,
        );
        Self {
            solver: ClothSolver::new(specs),
            axes: specs.map(|s| V::read(&s[4..]).normalize()),
            links: bind_links(hero, lord, spec),
            history: VecDeque::new(),
            time: f64::NAN,
            anchor: V::default(),
            velocity: V::default(),
            plate: 0.,
            hair_frame: ID,
        }
    }
    pub fn update(
        &mut self,
        pose: &MotionPose,
        channels: &[f64],
        data: &mut [f64],
        output: &mut [f64],
        time: f64,
        road_y: f64,
        step: f64,
    ) -> bool {
        if data.len() < 244 || output.len() < self.links.len() * 4 {
            return false;
        }
        let mut r = Rig::read(data);
        let paused = time == self.time;
        if !paused {
            self.advance(&r, pose.damped(channels), time, road_y, step.clamp(0., 0.2));
            for (link, out) in self.links.iter().zip(output.chunks_exact_mut(4)) {
                if link.kind == 3 {
                    out[..3].copy_from_slice(&link.node.position.array())
                } else {
                    out.copy_from_slice(&link.node.q.array())
                }
            }
        }
        // Cancel each plate rotation at the distal joint to keep feet and grips fixed.
        if self.plate != 0.
            && r.enemy.is_nan()
            && (r.keeper.is_nan() || r.keeper == 0. || r.keeper == 2.)
        {
            for (i, scale) in [
                (ARM, 1.),
                (OFF_ARM, -0.62),
                (THIGH, -0.53),
                (OFF_THIGH, 0.41),
            ] {
                let q = Q::axis(r.b[i + 1].position.normalize(), self.plate * scale);
                r.b[i].q = r.b[i].q.multiply(q);
                r.b[i + 1].q = r.b[i + 1].q.premultiply(q.invert())
            }
            r.write(data);
        }
        !paused
    }
}
impl Drape {
    fn advance(&mut self, r: &Rig, p: Stance, t: f64, road_y: f64, step: f64) {
        let hero = r.keeper.is_nan() && r.enemy.is_nan();
        let lord = r.keeper == 2.;
        let oni = r.keeper == 0.;
        let reset = !(t >= self.time) || t - self.time > 0.2;
        let dt = if reset { 0. } else { t - self.time };
        self.time = t;
        let root = r.b[ROOT];
        let hips = r.b[HIPS];
        let x = root.position.x / r.scale.x;
        let y = road_y / r.scale.y;
        let a = p.meta.action;
        let recoil = p.meta.recoil;
        let (clip, phase) = if recoil.present {
            (BROKEN_GUARD, recoil.phase)
        } else if a.present {
            (a.clip, a.phase)
        } else {
            (
                motion::READY,
                if active(p.guard) {
                    frac(GUARD_BEAT * t / (2. * TAU))
                } else {
                    0.
                },
            )
        };
        let mut travel = V::new(x, y, hips.position.z);
        if !a.present && !recoil.present {
            travel.x += hips.position.x;
            travel.y += hips.position.y - 0.48
        }
        let feet = [
            travel.add(V::new(p.right, p.heel, 0.056)).array(),
            travel.add(V::new(p.left, p.toe, -0.056)).array(),
        ];
        let grip = r.b[HAND]
            .position
            .apply_quaternion(r.b[ELBOW].q)
            .add(r.b[ELBOW].position)
            .apply_quaternion(r.b[ARM].q)
            .mul(0.35)
            .add(r.b[ARM].position);
        let anchor = r.local(TORSO, grip).add(V::new(x, y, 0.));
        let mut gust = V::default();
        if reset {
            self.velocity = V::default();
            self.history.clear();
            self.plate = 0.
        } else {
            let velocity = anchor.sub(self.anchor).mul(1. / dt).clamp_length(0., 14.);
            let response = 1. - (-dt / 0.032).exp();
            gust = self.velocity.sub(velocity).mul(0.31 * response / dt);
            self.velocity = self.velocity.lerp(velocity, response);
            gust = gust
                .add_scaled_vector(self.velocity, -3.8)
                .clamp_length(0., 106.)
                .mul(
                    a.weight
                        .max(recoil.weight)
                        .max(p.brake.abs())
                        .max(0.32 * p.stream),
                );
            let kick = ((gust.x + 0.48 * gust.y) / 86.).clamp(-1., 1.);
            self.plate = mix(self.plate, 0.125 * kick, 1. - (-dt / 0.012).exp());
        }
        self.anchor = anchor;
        let wind = V::new(
            -3. - 16. * p.wind,
            2. + 9. * p.wind - 22. * p.impact,
            2.4 * (t * 4.3).sin() - 7. * p.twist,
        )
        .add(gust);
        self.solver
            .advance(step, reset, clip, phase, travel.array(), wind.array(), feet);
        let reset = reset || ((hero || lord || oni) && self.history.is_empty());
        let dt = if reset { 0. } else { dt };
        let mut hair_lag = ID;
        if hero || lord || oni {
            let cut = sword_action(a);
            let whip = cut.weight
                * (pulse(cut.phase, 0.17, 0.36, 0.43, 0.56)
                    - 0.88 * pulse(cut.phase, 0.45, 0.57, 0.61, 0.74));
            let sweep = if a.clip == motion::ODACHI {
                a.weight
            } else {
                0.
            };
            let lift = if lord {
                (0.51 + 0.18 * sweep) * (p.wind - 0.14) - 0.26 * p.impact
            } else {
                0.66 * whip
            };
            let last = self.history.back().copied().unwrap_or_default();
            let drag = if reset {
                0.
            } else {
                (-dt / if lord {
                    0.087
                } else if hero {
                    0.011
                } else {
                    0.019
                })
                .exp()
            };
            let chest = to_chest_space(r).invert();
            let head = root
                .q
                .multiply(chest.multiply(r.b[NECK].q).multiply(r.b[HEAD].q));
            if hero || lord {
                self.hair_frame = if reset {
                    head
                } else {
                    self.hair_frame
                        .slerp(head, 1. - (-dt / if lord { 0.081 } else { 0.049 }).exp())
                };
                hair_lag = head.invert().multiply(self.hair_frame);
                let angle = hair_lag.angle_to(ID);
                if angle > 0.61 {
                    hair_lag = hair_lag.slerp(ID, 1. - 0.61 / angle)
                }
            }
            let turn = 0.005 * gust.z
                + if lord {
                    -0.57 * X.apply_quaternion(chest).z * sweep
                } else {
                    0.39 * a.twist * a.weight
                };
            let impulse = ((gust.y - 0.64 * gust.x) / 74.).clamp(-1., 1.);
            let billow = mix(
                last.cloth.billow,
                impulse,
                1. - (-dt / if lord { 0.064 } else { 0.034 }).exp(),
            );
            self.history.push_back(Reading {
                time: t,
                cloth: Wave {
                    billow,
                    tuck: if lord {
                        smooth((0.37 - hips.position.y) / 0.15)
                    } else {
                        0.
                    },
                    lift: mix(
                        lift - 0.003 * gust.x + 0.002 * gust.y,
                        last.cloth.lift,
                        drag,
                    ),
                    turn: mix(turn, last.cloth.turn, drag),
                    brake: mix(p.brake, last.cloth.brake, drag),
                    stream: mix(p.stream, last.cloth.stream, drag),
                    whip: mix(
                        p.whip,
                        last.cloth.whip,
                        if lord { drag * drag } else { drag },
                    ),
                    pitch: 0.,
                },
                hair: Wave {
                    brake: p.brake + 0.52 * p.impact - 0.46 * billow,
                    pitch: Y.apply_quaternion(head).x,
                    whip: mix(
                        p.whip,
                        -0.88 * recoil.snap + 1.48 * recoil.arch - 1.13 * recoil.drag,
                        recoil.weight,
                    ),
                    turn,
                    stream: p.stream,
                    ..Default::default()
                },
            });
            while self.history.len() > 2 && self.history[1].time < t - 0.3 {
                self.history.pop_front();
            }
        }
        let sample = |delay: f64, hair: bool| {
            let at = t - delay / 60.;
            let Some(mut b) = self.history.back() else {
                return Wave::default();
            };
            let mut a = b;
            for item in self.history.iter().rev().skip(1) {
                a = item;
                if a.time <= at {
                    break;
                }
                b = item;
            }
            let f = if b.time == a.time {
                0.
            } else {
                clamp((at - a.time) / (b.time - a.time))
            };
            if hair {
                a.hair.blend(b.hair, f)
            } else {
                a.cloth.blend(b.cloth, f)
            }
        };
        let delays = if lord {
            [0.5, 3., 8., 14.]
        } else if hero {
            [0.25, 1.75, 4.5, 8.5]
        } else {
            [1., 3., 5., 8.]
        };
        let delayed = delays.map(|d| sample(d, false));
        let far = std::array::from_fn::<_, 4, _>(|i| {
            sample(delays[i] + i as f64 * if lord { 0.94 } else { 0.57 }, false)
        });
        let hair = (if lord {
            [0.5, 3.5, 7.5, 12.5]
        } else {
            [0.5, 2.5, 6., 10.75]
        })
        .map(|d| sample(d, true));
        let direction = |s, i| {
            V::read(&self.solver.link(s, i + 1))
                .sub(V::read(&self.solver.link(s, i)))
                .normalize()
        };
        let hem = delayed[3];
        let fold = delayed[2];
        let curl = hem.whip - fold.whip + 0.47 * (hem.turn - fold.turn);
        let drift = 0.48 * hem.brake + 0.72 * hem.whip;
        for (index, link) in self.links.iter_mut().enumerate() {
            let node = &mut link.node;
            let spring = &mut link.spring;
            if link.kind == 2 || link.kind == 3 {
                let bias = link.side;
                let tip = node;
                if link.kind == 2 {
                    let twist = &mut link.twist;
                    let edge = if bias > 0.0 { far } else { delayed };
                    let corner = edge[3];
                    let upstream = edge[2];
                    let tuck = corner.tuck;
                    let pull = corner.whip - upstream.whip;
                    let shear =
                        corner.billow - upstream.billow + 0.64 * (corner.brake - upstream.brake);
                    let flutter = bias
                        * f64::sin((if bias > 0.0 { 19.0 } else { 31.0 }) * t + bias * 1.27)
                        * (0.023 + 0.24 * f64::tanh(f64::abs(pull) + f64::abs(shear)));
                    let fan = twist.step(f64::tanh(0.62 * shear - 0.43 * pull + flutter), dt);
                    let kick = spring.step(
                        f64::tanh(
                            0.73 * pull
                                + 0.22 * corner.brake
                                + 0.28 * corner.billow
                                + bias * 0.37 * corner.turn
                                + flutter,
                        ),
                        dt,
                    );
                    tip.q = Q::euler(
                        bias * (0.27 * kick + 0.48 * fan),
                        bias * (0.14 * tuck + 0.56 * kick - 0.29 * fan) - 0.21 * curl,
                        -(if bias > 0.0 { 0.81 } else { 0.62 }) * kick
                            + bias * (0.09 * tuck + 0.39 * fan),
                        "XYZ",
                    );
                } else {
                    let wave = drift + bias * 0.67 * curl;
                    // Keep the hot tongues alive between impulses. Their carrier is
                    // independent of the damped mantle and never rotates the blade.
                    let flicker =
                        f64::sin(TAU * 17.0 * t + bias) + 0.46 * f64::sin(TAU * 23.0 * t - bias);
                    let follow = if dt > 0.0 {
                        1.0 - f64::exp(-dt / 0.007)
                    } else {
                        1.0
                    };
                    tip.position = tip.position.lerp(
                        V::new(
                            -0.079 * wave + 0.012 * flicker,
                            0.023 * curl + 0.019 * flicker,
                            bias * (0.037 * drift + 0.008 * flicker),
                        ),
                        follow,
                    );
                }
                continue;
            }
            if link.kind == 4 {
                let i = link.side;
                node.q.x = 0.061
                    * (t * if lord { TAU * (15. + i % 5.) } else { 10. + i } + i * 2.41).sin()
                    + 0.025 * (if lord { TAU * 23. } else { 21. } * t - i).sin()
                    + if i >= 10. {
                        0.38 * drift
                    } else {
                        0.18 * fold.whip
                    };
                continue;
            }
            let s = link.strand;
            let strand = s as f64;
            let level = link.level;
            let gain = link.gain;
            let side = link.side;
            let frequency = link.frequency;
            let phase = link.phase;
            let mut previous = link.previous;
            let mut pin = Q::read(&self.solver.pin(s)).invert();
            let prev = if level > 0. {
                direction(
                    if hero && s == 1 && link.parent_level == 0 {
                        0
                    } else {
                        s
                    },
                    (level as usize - 1).min(link.parent_level),
                )
                .apply_quaternion(pin)
            } else {
                self.axes[s]
            };
            let next = direction(s, level as usize).apply_quaternion(pin);
            let local_q = Q::arc(prev, next);
            let silk = strand < 2.0 && (hero || lord);
            let edge = if strand == 1.0 { far } else { delayed };
            let response = if silk {
                if lord {
                    0.29
                } else {
                    0.64 - 0.36 * edge[(level) as usize].stream
                }
            } else {
                if hero {
                    0.58
                } else {
                    1.0
                }
            };
            node.q = ID.slerp(local_q, gain * response);
            if silk {
                let lift = edge[(level) as usize].lift;
                let turn = edge[(level) as usize].turn;
                let brake = edge[(level) as usize].brake;
                let stream = edge[(level) as usize].stream;
                let whip = edge[(level) as usize].whip;
                let tuck = edge[(level) as usize].tuck;
                let billow = edge[(level) as usize].billow;
                // A fold still moving against its upstream neighbour carries
                // past neutral. Bound the extra curl on rapid chained reversals.
                let upstream = edge[(f64::max(0.0, level - 1.0)) as usize];
                // A downstream fold resists the change of the panel above it.
                // Only the difference is inherited, so a steady pull stays long.
                let bend = f64::tanh(
                    0.83 * (brake - upstream.brake)
                        + 0.72 * (upstream.lift - lift)
                        + 0.54 * (billow - upstream.billow),
                );
                let reversal = f64::max(
                    -1.0,
                    f64::min(1.0, whip - upstream.whip + turn - upstream.turn),
                );
                if lord {
                    // Oppose adjacent bends. The upper panel hangs against the
                    // back, the middle folds over the calf and the hem turns down.
                    let fold = 0.19 + 0.32 * tuck + 0.14 * f64::abs(reversal);
                    let pull = turn - upstream.turn;
                    if !active(level) {
                        node.q = node.q.multiply(Q::axis(
                            Z,
                            -0.16 - 0.28 * tuck - 0.23 * lift - 0.17 * billow,
                        ));
                        node.q = node.q.multiply(Q::axis(Y, -0.54 * turn + 0.36 * p.counter));
                    } else {
                        let wave = 0.58 * whip + 0.46 * reversal + 0.24 * billow;
                        // Oppose the middle and outer folds when the delayed
                        // sweep crosses the shoulder, before the hem catches up.
                        let curl = 0.26 * reversal + 0.13 * pull + 0.39 * bend;
                        node.q = node.q.multiply(Q::axis(
                            Z,
                            if level == 1.0 {
                                0.66 * fold - 0.27 * wave + curl
                            } else {
                                if level == 2.0 {
                                    -fold - wave - 0.24 * lift - curl
                                } else {
                                    0.94 * fold - 1.23 * wave + 0.31 * brake + curl
                                }
                            },
                        ));
                        node.q = node
                            .q
                            .multiply(Q::axis(Y, 0.72 * pull - 0.23 * turn - 0.39 * reversal));
                        node.q = node
                            .q
                            .multiply(Q::axis(X, 0.19 * pull - 0.16 * whip + side * 0.15 * billow));
                        if spring.frequency > 0. {
                            let flutter =
                                f64::sin(t * (if side > 0.0 { 32.0 } else { 25.0 }) + side)
                                    * f64::abs(wave);
                            let flick =
                                spring.step(0.24 * bend - 0.17 * reversal + 0.09 * flutter, dt);
                            node.q = node.q.multiply(Q::axis(Z, flick));
                            node.q = node.q.multiply(Q::axis(X, side * flick));
                        }
                    }
                } else {
                    // Keep the collar clear of the guarding arm. The tips snap
                    // through neutral after the wrist stops, then damp to rest.
                    node.q = node.q.multiply(Q::axis(
                        Z,
                        (if active(level) { 0.0 } else { -0.075 })
                            + (1.0 - p.stream)
                                * (if active(level) { 0.043 } else { 0.073 })
                                * f64::sin(GUARD_BEAT * t - 0.78 * level + side * 0.42 - 0.64)
                            - lift * (if active(level) { 0.38 } else { 0.14 })
                            + brake * (if active(level) { 0.42 } else { 0.19 }),
                    ));
                    node.q = node.q.multiply(Q::axis(
                        Y,
                        -turn * 0.43 + (if active(level) { 0.32 * lift } else { 0.0 }),
                    ));
                    // Carry the silk around the outside of the shoulder. The long
                    // edge follows the collar, then the tips curl back independently.
                    if whip < 0.0 {
                        node.q = node.q.multiply(Q::axis(Y, 1.35 * whip));
                        node.q = node.q.multiply(Q::axis(Z, -0.82 * whip));
                    } else if active(whip) {
                        if !active(level) {
                            pin = r.b[NECK]
                                .q
                                .invert()
                                .multiply(to_chest_space(r))
                                .multiply(Q::axis(Y, 1.87 - p.yaw));
                            pin = pin.multiply(Q::axis(Z, 0.24));
                            node.q = node.q.slerp(pin, f64::min(1.0, whip));
                        } else {
                            pin = Q::axis(Y, if level == 1.0 { 0.93 } else { 0.24 })
                                .multiply(Q::axis(Z, -side * 0.14));
                            node.q = node.q.slerp(pin, f64::min(1.0, whip));
                        }
                    }
                    if active(level) {
                        // Split the two edges while they reverse, even when the
                        // collar is locked to the dash direction.
                        node.q = node
                            .q
                            .multiply(Q::axis(Y, 0.47 * reversal + side * 0.17 * billow));
                        node.q = node.q.multiply(Q::axis(
                            Z,
                            0.41 * bend + 0.19 * reversal
                                - (if side < 0.0 { 0.36 } else { 0.23 }) * billow,
                        ));
                        if spring.frequency > 0. {
                            // Let the tips coast through the collar's stop. Opposing
                            // turns cancel at rest and cannot accumulate on a combo.
                            let curl = spring.step(0.29 * bend + 0.18 * reversal, dt);
                            node.q = node.q.multiply(Q::axis(Z, curl));
                            node.q = node.q.multiply(Q::axis(X, side * 0.67 * curl));
                        }
                    }
                    if !active(level) && active(stream) {
                        // Undo the pitched neck at speed. Both ends keep their own
                        // wave, with the lower ribbon catching the slipstream later.
                        pin = r.b[NECK]
                            .q
                            .invert()
                            .multiply(to_chest_space(r))
                            .multiply(Q::axis(Y, -p.yaw));
                        node.q = node.q.slerp(pin, stream);
                    } else if active(level) {
                        node.q = node.q.multiply(Q::axis(
                            Z,
                            stream
                                * (0.085 * f64::sin(16.0 * t - level * 1.35 + side)
                                    - (if side < 0.0 { 0.16 } else { 0.025 })),
                        ));
                    }
                }
            } else if (hero || lord) && strand == 2.0 {
                // Rotate each link relative to its parent's older/newer sample.
                // The hairline follows the mask, the bend travels down the strand.
                let tuft = hair[(level) as usize];
                let parent = hair[link.parent_level];
                let swing = tuft.whip - parent.whip;
                let pitch = 0.47 * (parent.pitch - tuft.pitch) + 0.42 * (tuft.brake - parent.brake)
                    - (if lord { 0.55 } else { 0.73 }) * swing;
                let turn = 0.49 * (parent.turn - tuft.turn) + 0.38 * swing;
                if active(level) {
                    let carry = level / 3.0;
                    node.q = node.q.multiply(Q::axis(
                        Z,
                        0.56 * f64::tanh(pitch) - 0.17 * carry * tuft.whip,
                    ));
                    node.q = node.q.multiply(Q::axis(
                        Y,
                        0.49 * f64::tanh(turn) - 0.12 * carry * tuft.turn,
                    ));
                    if spring.frequency > 0. {
                        // A reversal drives adjacent segments in opposition. Let
                        // the far locks fan away as the near ones snap back.
                        let bias = (if level == 2.0 { -1.0 } else { 1.0 }) * side;
                        let brake = tuft.brake - parent.brake;
                        let strength = f64::tanh(
                            f64::abs(swing) + f64::abs(pitch) + f64::abs(brake) + tuft.stream,
                        );
                        let flutter = strength * f64::sin(frequency * t + phase);
                        let flick = spring.step(
                            f64::tanh(
                                0.51 * pitch
                                    + bias
                                        * (0.37 * swing
                                            + 0.31 * brake
                                            + (0.14 + 0.16 * carry) * flutter),
                            ),
                            dt,
                        );
                        node.q = node.q.multiply(Q::axis(Z, (0.37 + 0.45 * carry) * flick));
                        node.q = node
                            .q
                            .multiply(Q::axis(Y, side * (0.46 * flick + 0.19 * carry * strength)));
                        node.q = node.q.multiply(Q::axis(X, 0.21 * bias * flick));
                    }
                } else {
                    node.q = node.q.multiply(Q::axis(
                        Z,
                        0.37 * tuft.brake
                            - (if lord { 0.46 } else { 0.68 }) * tuft.whip
                            - 0.16 * tuft.stream,
                    ));
                    node.q = node.q.multiply(Q::axis(
                        Y,
                        -0.31 * tuft.turn
                            + 0.32 * tuft.whip
                            + 0.045 * p.guard * f64::sin(GUARD_BEAT * t - 1.1),
                    ));
                }
            } else if hero && strand == 3.0 {
                let brake = delayed[2].brake;
                let stream = delayed[2].stream;
                let turn = delayed[2].turn;
                let billow = delayed[2].billow;
                let whip = delayed[2].whip;
                node.q = node
                    .q
                    .multiply(Q::axis(Z, -0.69 * stream + 0.72 * brake - 0.38 * billow));
                node.q = node
                    .q
                    .multiply(Q::axis(Y, -0.58 * turn + 0.36 * (whip - delayed[3].whip)));
            } else if oni && strand == 2.0 {
                let brake = delayed[(f64::min(3.0, level + 1.0)) as usize].brake;
                let stream = delayed[(f64::min(3.0, level + 1.0)) as usize].stream;
                let turn = delayed[(f64::min(3.0, level + 1.0)) as usize].turn;
                node.q = node
                    .q
                    .multiply(Q::axis(Z, gain * (0.55 * brake - 0.16 * stream)));
                node.q = node.q.multiply(Q::axis(Y, -gain * 0.29 * turn));
            }
            if (hero || lord) && index == 1 {
                node.q = node.q.premultiply(hair_lag);
            }
            // Bound the displayed change when a clip switches pin frames. The
            // solver keeps integrating, including during the held sword drawing.
            if hero || (lord && strand < 3.0) {
                let lag = if silk {
                    if lord {
                        0.055 + level * 0.009
                    } else {
                        0.009 + 0.004 * level
                    }
                } else {
                    if lord {
                        0.043 + level * 0.008
                    } else {
                        0.016 + 0.005 * level
                    }
                };
                if dt > 0.0 {
                    let rate = if silk {
                        if lord {
                            16.0
                        } else {
                            52.0
                        }
                    } else {
                        if lord {
                            19.0
                        } else {
                            29.0
                        }
                    };
                    let change = previous.angle_to(node.q);
                    if change > 0. {
                        previous =
                            previous.slerp(node.q, (rate * dt / change).min(1. - (-dt / lag).exp()))
                    }
                    node.q = previous;
                } else {
                    previous = node.q;
                }
            }
            // Cancel most of the live neck roll after filtering, otherwise
            // the entire train swings rigidly with the mask on a reversal.
            if lord && index == 0 {
                let mantle = r.b[NECK].q.invert().multiply(to_chest_space(r));
                node.q = node.q.premultiply(ID.slerp(mantle, 0.79));
            }
            if link.wing != 0. {
                node.q = node.q.multiply(Q::axis(
                    X,
                    -0.19 * link.wing * f64::cos(t * 6.0 - level * 0.24),
                ));
            }
            link.previous = previous;
        }
        if lord {
            self.clear_cape(r)
        }
    }
}

impl Drape {
    // Move a point or direction up the articulated train into collar space.
    fn collar(&self, mut i: usize, mut v: V, point: bool) -> V {
        while i != 0 {
            let link = &self.links[i];
            v = v.apply_quaternion(link.node.q);
            if point {
                v = v.add(link.node.position)
            }
            i = link.parent
        }
        v
    }
    fn local_axis(&self, mut i: usize, axis: V) -> V {
        let mut q = ID;
        while i != 0 {
            let link = &self.links[i];
            q = q.premultiply(link.node.q);
            i = link.parent
        }
        axis.apply_quaternion(q.invert())
    }
    fn clear_cape(&mut self, r: &Rig) {
        if self.links.is_empty() {
            return;
        }
        let collar = r.local(NECK, self.links[0].node.position);
        let frame = r.b[NECK].q.invert().multiply(to_chest_space(r));
        let hem = self.links.iter().position(|l| l.kind == 1 && l.level == 3.);
        if let Some(i) = hem {
            let up = self.local_axis(
                i,
                Y.apply_quaternion(frame)
                    .apply_quaternion(self.links[0].node.q.invert()),
            );
            let fall = 0.18 * up.x + 0.16 * up.y;
            let q = &mut self.links[i].node.q;
            *q = q.multiply(Q::axis(Z, ((0.146 - fall) * 2.6).clamp(0., 0.48)));
        }
        let floor = 0.018 - collar.y;
        for pass in 0..7 {
            let inv = self.links[0].node.q.invert().multiply(frame);
            let up = Y.apply_quaternion(inv);
            let socket = |i| r.local(i, V::default()).sub(collar).apply_quaternion(inv);
            let guards = [
                (socket(THIGH), socket(KNEE), 0.106),
                (socket(KNEE), socket(FOOT), 0.084),
                (socket(WEAPON), socket(TIP), 0.073),
            ];
            let mut depth = 0.0001;
            let mut hinge = 0;
            let mut axis = V::default();
            for (i, link) in self.links.iter().enumerate().skip(3) {
                if link.strand >= 2 || link.kind > 1 {
                    continue;
                }
                let mut probe = |x, y, z| {
                    let point = self.collar(i, V::new(x, y, z), true);
                    let lift = floor - point.dot(up);
                    if lift > depth {
                        hinge = if pass < 4 && Some(i) == hem {
                            link.parent
                        } else {
                            0
                        };
                        axis = point.sub(self.collar(hinge, V::default(), true)).cross(up);
                        depth = lift
                    }
                    for (a, b, radius) in guards {
                        let d = b.sub(a);
                        let normal = point.sub(
                            a.add_scaled_vector(d, clamp(point.sub(a).dot(d) / d.length_sq())),
                        );
                        let gap = normal.length();
                        if radius - gap > depth {
                            hinge = 0;
                            axis = point.cross(normal.normalize());
                            depth = radius - gap
                        }
                    }
                };
                if link.kind == 0 {
                    probe(0., 0., 0.);
                    probe(-0.075, -0.084, -0.12 * link.side);
                    continue;
                }
                for z in [-0.17_f64, -0.09, 0., 0.09, 0.18] {
                    probe(if z.abs() > 0.15 { 0. } else { -0.07 }, -0.045, z);
                    probe(-0.14, -0.09, z)
                }
                match link.level as usize {
                    1 => {
                        probe(-0.05, 0.012, 0.16);
                        probe(-0.12, 0.012, 0.14);
                        probe(-0.122, 0.018, 0.06);
                        probe(-0.21, -0.021, 0.1);
                        probe(0.028, -0.011, 0.17);
                    }
                    2 => probe(-0.27, -0.135, 0.15),
                    3 => {
                        probe(0.016, -0.122, 0.191);
                        probe(-0.06, -0.159, 0.249);
                        probe(-0.164, -0.194, 0.2);
                        probe(-0.178, -0.174, -0.032);
                        probe(-0.223, -0.164, -0.138);
                        probe(-0.12, -0.09, -0.2);
                        probe(-0.22, -0.166, -0.092);
                        probe(-0.31, -0.145, -0.055);
                        probe(-0.24, 0.01, 0.17);
                        probe(-0.25, -0.125, 0.218);
                        probe(-0.09, -0.134, 0.2);
                        probe(0.095, -0.045, 0.214);
                    }
                    _ => {}
                }
            }
            if depth <= 0.0001 || axis.length_sq() < 1e-10 {
                break;
            }
            let turn = (depth / axis.length().max(0.08)).min(0.28);
            let local = self.local_axis(hinge, axis).normalize();
            let q = &mut self.links[hinge].node.q;
            *q = q.multiply(Q::axis(local, turn))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn verlet_links_keep_length_through_reversals_and_seeks() {
        for hz in [30, 60, 120] {
            let profiles = profiles(true, false, false, false);
            let mut cloth = ClothSolver::new(profiles);
            for i in 0..hz * 3 {
                let t = i as f64 / hz as f64;
                cloth.advance(
                    1. / hz as f64,
                    i % hz == 0,
                    motion::SPIN,
                    frac(t),
                    [t.sin(), 0., 0.],
                    [if i % hz < hz / 2 { 35. } else { -35. }, 4., -7.],
                    [[0.; 3]; 2],
                );
                for (s, profile) in profiles.iter().enumerate() {
                    for j in 0..4 {
                        let a = V::read(&cloth.link(s, j));
                        let b = V::read(&cloth.link(s, j + 1));
                        assert!((b.distance_to(a) - profile[7] / 4.).abs() < 1e-5);
                    }
                }
            }
        }
    }
}
