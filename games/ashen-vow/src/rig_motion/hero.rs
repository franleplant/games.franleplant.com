//! The hero's drawings. Each action is a short list of full-body keys on its
//! own clock. Damage lands at CONTACT, so every cut reads coil, strike,
//! contact, follow-through and recovery around that instant.
use super::keys::{timeline, Drawing, Key};
use super::*;

const O: Key = Key {
    x: 0., y: 0.455, hip_yaw: -0.55, hip_lean: 0.05, hip_bank: 0.,
    chest_yaw: -0.4, chest_lean: 0.17, chest_bank: 0.,
    head_yaw: -0.24, head_pitch: 0.05,
    hand_x: 0.235, hand_y: -0.165, hand_z: 0.03,
    pitch: 0.72, sweep: 0.06, roll: 0., grip: 1.,
    off_x: 0.17, off_y: -0.2, off_z: -0.06,
    right: -0.2, right_y: 0., right_pitch: 0.28,
    left: 0.17, left_y: 0., left_pitch: 0.,
    lift: 0., open: 0.,
};

fn bell(u: f64) -> f64 {
    arc(u).powi(2)
}

// Two breaths per weight shift. Ribs lead, hands and point trail behind.
fn guard(time: f64, menu: bool, threat: f64) -> Key {
    let beat = time * GUARD_BEAT;
    let breath = beat.sin();
    let trail = (beat - 0.75).sin();
    let sway = (0.5 * beat).sin();
    // Settle on the back leg and set the blade across the line of attack.
    let brace = smooth(threat);
    let mut k = O;
    k.x += 0.04 * sway - 0.05 * brace;
    k.y += 0.026 * breath - 0.045 * brace;
    k.hip_yaw -= 0.05 * sway + 0.1 * brace;
    k.hip_bank += 0.03 * sway;
    k.chest_yaw -= 0.15 * trail + 0.16 * brace;
    k.chest_lean += -0.11 * breath - 0.12 * brace;
    k.head_pitch += 0.03 * trail;
    k.hand_y += 0.042 * trail + 0.13 * brace;
    k.hand_x -= 0.008 * breath - 0.03 * brace;
    k.pitch += 0.2 * (beat - 1.2).sin() + 0.4 * brace;
    if menu {
        k.hip_yaw = -0.7;
        k.chest_yaw -= 0.22;
        k.head_yaw = -0.42;
        k.y += 0.012;
        k.pitch += 0.16;
    }
    k
}

// One stride of the right foot, in road space. The ball lands moving at
// road speed and stays pinned for `BEAR` of the cycle; both feet are clear
// of the road between steps.
const BEAR: f64 = 0.33;
fn sprint_step(cycle: f64, stride: f64) -> (f64, f64, f64) {
    let t = frac(cycle);
    let front = 0.17;
    if t < BEAR {
        let peel = smooth((t - 0.13) / (BEAR - 0.13));
        let flat = smooth(t / 0.05);
        return (front - stride * t, 0., 0.85 * peel - 0.12 * (1. - flat));
    }
    let back = front - stride * BEAR;
    let swing = |t, x, y, pitch| (t, Key { x, y, hip_yaw: pitch, ..Default::default() });
    let keys = [
        swing(0., back, 0., 0.85),
        swing(0.12, back - 0.1, 0.085, 1.3),
        swing(0.32, back - 0.03, 0.2, 1.55),
        swing(0.54, 0.1, 0.225, 0.8),
        swing(0.75, 0.29, 0.15, -0.05),
        swing(0.9, 0.27, 0.05, -0.25),
        swing(1., front, 0., -0.12),
    ];
    let k = timeline(&keys, (t - BEAR) / (1. - BEAR));
    (k.x, k.y, k.hip_yaw)
}

// Contact, down, passing and up twice per cycle, then flight. The belt
// turns with the reaching thigh and the shoulders answer against it.
fn sprint(phase: f64, stride: f64) -> Key {
    let near = sprint_step(phase, stride);
    let far = sprint_step(phase + 0.5, stride);
    let step = frac(2. * phase);
    let bounce = (TAU * (step - 0.81)).cos();
    let turn = (TAU * (phase - 0.02)).cos();
    let late = (TAU * (phase - 0.05)).cos();
    Key {
        x: 0.03,
        y: 0.448 + 0.042 * bounce,
        hip_yaw: -0.18 + 0.4 * turn,
        hip_lean: 0.62,
        hip_bank: 0.09 * (TAU * (phase - 0.15)).cos(),
        chest_yaw: -0.3 - 0.82 * late,
        chest_lean: 1.15 - 0.15 * bounce,
        chest_bank: -0.16 * turn,
        head_yaw: -0.2,
        head_pitch: 0.2 + 0.03 * bounce,
        hand_x: -0.09 - 0.17 * late,
        hand_y: -0.165 + 0.05 * late,
        hand_z: 0.25,
        pitch: 3.42 + 0.27 * (TAU * (phase - 0.22)).cos() - 0.08 * (TAU * (step - 0.95)).cos(),
        sweep: 0.2,
        grip: 0.,
        off_x: 0.07 + 0.29 * late,
        off_y: -0.15 + 0.13 * late,
        off_z: -0.12 + 0.05 * late,
        right: near.0,
        right_y: near.1,
        right_pitch: near.2,
        left: far.0,
        left_y: far.1,
        left_pitch: far.2,
        ..O
    }
}

// Kesa: over the sword shoulder, down across the body to the far hip.
const KESA_COIL: Key = Key {
    x: -0.09, y: 0.415, hip_yaw: -0.95, hip_lean: -0.06,
    chest_yaw: -1.2, chest_lean: -0.2, head_yaw: -0.3, head_pitch: 0.08,
    hand_x: -0.1, hand_y: 0.17, hand_z: 0.1, pitch: 2.45, sweep: -0.15,
    right: -0.22, right_pitch: 0., left: 0.13, left_y: 0.03, left_pitch: 0.45, ..O
};
const KESA_HIT: Key = Key {
    x: 0.11, y: 0.36, hip_yaw: -0.05, hip_lean: 0.2,
    chest_yaw: 0.3, chest_lean: 0.5, head_yaw: -0.1, head_pitch: 0.12,
    hand_x: 0.3, hand_y: -0.06, hand_z: 0.02, pitch: -0.14, sweep: 0.,
    right: -0.33, right_pitch: 0.95, left: 0.29, left_pitch: 0., ..O
};
const KESA_END: Key = Key {
    x: 0.13, y: 0.325, hip_yaw: 0.25, hip_lean: 0.24,
    chest_yaw: 0.62, chest_lean: 0.66, head_yaw: 0., head_pitch: 0.1,
    hand_x: 0.2, hand_y: -0.27, hand_z: 0.1, pitch: -0.95, sweep: 0.36,
    ..KESA_HIT
};

// Gyaku-kesa: folded over the far hip, then up through the target and tall.
const RISE_COIL: Key = Key {
    x: -0.09, y: 0.325, hip_yaw: 0.45, hip_lean: 0.3,
    chest_yaw: 0.95, chest_lean: 0.76, head_yaw: -0.25, head_pitch: -0.12,
    hand_x: -0.1, hand_y: -0.2, hand_z: 0.13, pitch: -3.2, sweep: 0.42,
    right: -0.27, right_pitch: 0.3, left: 0.17, ..O
};
const RISE_HIT: Key = Key {
    x: 0.1, y: 0.43, hip_yaw: -0.5, hip_lean: 0.06,
    chest_yaw: -0.25, chest_lean: 0.3, head_yaw: -0.2, head_pitch: 0.02,
    hand_x: 0.31, hand_y: -0.02, hand_z: 0.05, pitch: 0.24, sweep: 0.,
    right: -0.26, right_pitch: 0.95, left: 0.25, ..O
};
const RISE_END: Key = Key {
    x: 0.13, y: 0.485, hip_yaw: -0.85, hip_lean: -0.08,
    chest_yaw: -1.15, chest_lean: -0.3, head_yaw: -0.35, head_pitch: -0.18,
    hand_x: 0.1, hand_y: 0.29, hand_z: 0.08, pitch: 2., sweep: -0.1,
    right: -0.15, right_pitch: 1.1, left: 0.2, ..O
};

// Kabuto-wari: spring with the blade down the spine, split and kneel.
const SPLIT_LOAD: Key = Key {
    x: -0.05, y: 0.31, hip_yaw: -0.6, hip_lean: 0.12,
    chest_yaw: -0.75, chest_lean: 0.2, head_pitch: -0.1,
    hand_x: 0.06, hand_y: 0.2, hand_z: 0.05, pitch: 2.2, right_pitch: 0.4, ..O
};
const SPLIT_COIL: Key = Key {
    x: -0.02, y: 0.46, hip_yaw: -0.55, hip_lean: -0.22,
    chest_yaw: -0.65, chest_lean: -0.42, head_yaw: -0.25, head_pitch: 0.12,
    hand_x: 0., hand_y: 0.28, hand_z: 0.03, pitch: 3.15, sweep: 0.,
    right: -0.25, right_y: 0.13, right_pitch: 1.5,
    left: 0.13, left_y: 0.2, left_pitch: 0.5, lift: 0.27, ..O
};
const SPLIT_HIT: Key = Key {
    x: 0.08, y: 0.4, hip_yaw: -0.2, hip_lean: 0.3,
    chest_yaw: -0.05, chest_lean: 0.62, head_yaw: -0.1, head_pitch: 0.2,
    hand_x: 0.32, hand_y: -0.02, hand_z: 0., pitch: -0.08, sweep: 0.,
    right: -0.3, right_y: 0.06, right_pitch: 1.2,
    left: 0.31, left_y: 0., left_pitch: -0.15, lift: 0.03, ..O
};
const SPLIT_END: Key = Key {
    x: 0.08, y: 0.225, hip_yaw: -0.15, hip_lean: 0.3,
    chest_yaw: 0.1, chest_lean: 0.86, head_yaw: -0.1, head_pitch: 0.12,
    hand_x: 0.25, hand_y: -0.17, hand_z: 0., pitch: -0.35, sweep: 0.,
    right: -0.3, right_y: 0., right_pitch: 1.25,
    left: 0.3, left_y: 0., left_pitch: 0., lift: 0., ..O
};

// The hop home: both knees drawn up under an upright trunk, eyes on the foe.
const TUCK: Key = Key {
    x: -0.02, y: 0.41, hip_yaw: -0.7, hip_lean: 0.02,
    chest_yaw: -0.55, chest_lean: 0.2, head_pitch: 0.1,
    hand_x: 0.2, hand_y: -0.13, hand_z: 0.04, pitch: 0.5,
    right: -0.2, right_y: 0.05, right_pitch: 0.2,
    left: 0.17, left_y: 0.13, left_pitch: 0.2, ..O
};
// He sinks onto the front leg and drives off its ball.
const PUSH: Key = Key {
    x: 0.03, y: 0.335, hip_yaw: -0.5, hip_lean: 0.02,
    chest_lean: 0.26, pitch: 0.1, right: -0.25, right_pitch: 0.7,
    left: 0.22, left_pitch: 0.1, ..TUCK
};
// Down on the back foot first, deep in the knees, then the front one.
const LAND: Key = Key {
    x: -0.075, y: 0.3, hip_yaw: -0.6, hip_lean: 0.16,
    chest_yaw: -0.5, chest_lean: 0.44, head_pitch: 0.1,
    hand_x: 0.2, hand_y: -0.21, hand_z: 0.04, pitch: 0.55,
    right: -0.25, right_pitch: 0.1, left: 0.18, ..O
};

// The cuts that end a duel, chosen by the keeper's build. All of them bite at
// CONTACT, are down on both feet by HOME.0 and hold there while the blade
// stays in the body.
// Style 1, or any other, is the overhead cut.
const LOW: f64 = 2.;
const RISING: f64 = 3.;
const DRAWN: f64 = 4.;
fn finish(style: f64, t: f64) -> Key {
    let home = |hold: Key, rest: &[(f64, Key)]| {
        let back = Key { pitch: 0.15, hand_x: 0.27, hand_y: -0.16, ..PUSH };
        let mut keys = rest.to_vec();
        keys.extend([(HOME.0, hold), (0.175, back), (0.235, TUCK), (0.33, LAND), (0.38, LAND), (0.5, O)]);
        timeline(&keys, t)
    };
    if style == LOW {
        // Folded over the front knee with the sword trailing on the stones,
        // then a flat reap through the legs of something too big to climb.
        let coil = Key {
            x: -0.12, y: 0.29, hip_yaw: -1.05, hip_lean: 0.2, chest_yaw: -1.35, chest_lean: 0.62, head_yaw: -0.15, head_pitch: -0.1,
            hand_x: -0.16, hand_y: -0.17, hand_z: 0.16, pitch: 3.2, sweep: -0.35,
            right: -0.3, right_pitch: 0.2, left: 0.2, left_pitch: 0.2, ..O
        };
        let hit = Key {
            x: 0.12, y: 0.265, hip_yaw: 0.05, hip_lean: 0.3, chest_yaw: 0.35, chest_lean: 0.86, head_yaw: -0.1, head_pitch: 0.02,
            hand_x: 0.33, hand_y: -0.05, hand_z: 0.04, pitch: 6.1, sweep: 0.05,
            right: -0.38, right_pitch: 1.2, left: 0.33, ..O
        };
        let end = Key { x: 0.15, y: 0.24, chest_yaw: 0.75, chest_lean: 0.92, hand_x: 0.27, hand_y: -0.03, hand_z: -0.02, pitch: 6.42, sweep: 0.3, ..hit };
        let unwound = |k: Key| Key { pitch: k.pitch - TAU, ..k };
        if t > HOME.0 {
            return home(unwound(end), &[]);
        }
        return timeline(
            &[
                (-0.34, O.mix(coil, 0.15)), (-0.2, coil.mix(O, 0.2)), (-0.1, coil),
                (-0.03, Key { x: 0., hip_yaw: -0.4, y: 0.28, ..coil }),
                (CONTACT, hit), (0.08, end), (HOME.0, Key { y: 0.232, ..end }),
            ],
            t,
        );
    }
    if style == RISING {
        // Sinks to one knee, then goes up with the edge through the chest of
        // a body taller than his reach.
        let coil = Key { x: -0.1, y: 0.25, chest_lean: 0.86, right: -0.3, right_pitch: 0.9, left: 0.2, ..RISE_COIL };
        let hit = Key {
            x: 0.1, y: 0.47, hip_lean: -0.02, chest_lean: 0.14, head_pitch: -0.25, hand_x: 0.31, hand_y: 0.08, pitch: 0.62,
            right: -0.3, right_y: 0.02, right_pitch: 1.5, left: 0.2, left_y: 0.2, left_pitch: 0.7, lift: 0.2, ..RISE_HIT
        };
        let top = Key {
            y: 0.487, chest_lean: -0.26, head_pitch: -0.35, hand_x: 0.2, hand_y: 0.27, pitch: 1.2,
            right: -0.24, right_y: 0.05, right_pitch: 1.5, left: 0.18, left_y: 0.26, left_pitch: 0.6, lift: 0.34, ..RISE_END
        };
        let down = Key { x: 0.1, y: 0.33, chest_lean: 0.02, chest_yaw: -0.9, hand_x: 0.28, hand_y: 0.14, pitch: 0.72, right: -0.3, right_pitch: 0.7, left: 0.27, ..RISE_END };
        return home(
            down,
            &[
                (-0.34, O.mix(coil, 0.15)), (-0.2, coil.mix(O, 0.2)), (-0.09, coil),
                (-0.03, Key { y: 0.33, hip_yaw: 0., chest_lean: 0.6, ..coil }),
                (CONTACT, hit), (0.075, top), (0.12, Key { lift: 0.06, y: 0.42, left_y: 0.05, ..down }),
            ],
        );
    }
    if style == DRAWN {
        // From the hip like a draw: one flat line through the waist and out.
        let coil = Key {
            x: -0.08, y: 0.34, hip_yaw: 0.35, hip_lean: 0.22, chest_yaw: 0.95, chest_lean: 0.6, head_yaw: -0.25, head_pitch: 0.,
            hand_x: -0.06, hand_y: -0.2, hand_z: 0.06, pitch: 3.3, sweep: 0.3,
            right: -0.27, right_pitch: 0.4, left: 0.2, ..O
        };
        let hit = Key {
            x: 0.14, y: 0.33, hip_yaw: -0.35, hip_lean: 0.22, chest_yaw: -0.2, chest_lean: 0.5, head_yaw: -0.1, head_pitch: 0.06,
            hand_x: 0.33, hand_y: -0.02, hand_z: 0.08, pitch: 0.04, sweep: 0.05, grip: 0.,
            off_x: -0.16, off_y: -0.08, off_z: -0.2, open: 0.7, right: -0.42, right_pitch: 1.3, left: 0.33, ..O
        };
        let end = Key { x: 0.17, y: 0.315, hip_yaw: -0.75, chest_yaw: -0.95, chest_lean: 0.34, hand_x: 0.3, hand_y: 0.04, hand_z: 0.16, pitch: 0.24, sweep: -0.35, ..hit };
        return home(
            Key { y: 0.305, ..end },
            &[
                (-0.34, O.mix(coil, 0.15)), (-0.2, coil.mix(O, 0.2)), (-0.1, coil),
                (-0.03, Key { x: 0.02, hip_yaw: 0., ..coil }), (CONTACT, hit), (0.08, end),
            ],
        );
    }
    // Overhead on planted feet, down through the body and held at the belt.
    let coil = Key {
        x: -0.1, y: 0.4, hip_yaw: -0.9, hip_lean: -0.08, chest_yaw: -1.1, chest_lean: -0.26, head_pitch: 0.12,
        hand_x: -0.02, hand_y: 0.25, hand_z: 0.05, pitch: 2.7, sweep: -0.1,
        right: -0.22, left: 0.15, left_y: 0.02, left_pitch: 0.3, ..O
    };
    let hit = Key { hand_x: 0.32, hand_y: 0., pitch: 0.06, y: 0.37, ..KESA_HIT };
    let end = Key { hand_x: 0.31, hand_y: -0.08, hand_z: 0.05, pitch: -0.26, y: 0.335, chest_yaw: 0.4, chest_lean: 0.56, ..KESA_HIT };
    home(
        Key { y: 0.32, pitch: -0.3, x: end.x + 0.015, ..end },
        &[
            (-0.34, O.mix(coil, 0.15)), (-0.2, coil.mix(O, 0.2)), (-0.1, coil),
            (-0.03, Key { x: 0., hip_yaw: -0.4, y: 0.41, ..coil }),
            (CONTACT, hit), (0.075, end),
        ],
    )
}

// Finishers follow the three cuts of the set: 3 + style.
const FINISH: f64 = 3.;
fn cut(combo: f64, t: f64) -> Key {
    if combo > FINISH {
        return finish(combo - FINISH, t);
    }
    let (coil, hit, end) = if combo == 3. {
        (SPLIT_COIL, SPLIT_HIT, SPLIT_END)
    } else if combo == 2. {
        (RISE_COIL, RISE_HIT, RISE_END)
    } else {
        (KESA_COIL, KESA_HIT, KESA_END)
    };
    if combo == 3. {
        return timeline(
            &[
                (-0.165, SPLIT_LOAD),
                (-0.12, SPLIT_LOAD),
                (-0.045, coil),
                (-0.022, Key { hip_lean: 0.02, x: 0.03, lift: 0.25, ..coil }),
                (CONTACT, hit),
                (0.068, Key { pitch: -0.45, y: 0.24, ..end }),
                (0.1, end),
                (0.14, Key { y: 0.22, chest_lean: 0.9, pitch: -0.4, ..end }),
                (0.175, Key { pitch: -0.35, ..PUSH }),
                (0.235, Key { pitch: 0.05, ..TUCK }),
                (0.33, Key { pitch: 0.4, ..LAND }),
                (0.375, LAND),
                (0.5, O),
            ],
            t,
        );
    }
    // The belt is already turning while the hands hold the coil.
    let lead = Key {
        x: mix(coil.x, hit.x, 0.45),
        hip_yaw: mix(coil.hip_yaw, hit.hip_yaw, 0.6),
        hip_lean: mix(coil.hip_lean, hit.hip_lean, 0.7),
        chest_lean: mix(coil.chest_lean, hit.chest_lean, 0.5),
        y: coil.y + 0.03,
        ..coil
    };
    // The point drags behind the fist, then overtakes it past the body.
    let pass = Key {
        pitch: mix(hit.pitch, end.pitch, 0.5),
        head_yaw: hit.head_yaw,
        ..hit.mix(end, 0.62)
    };
    let settle = Key {
        x: end.x + 0.02,
        y: end.y - 0.03,
        chest_yaw: end.chest_yaw * 1.15,
        head_yaw: end.head_yaw - 0.15,
        hand_x: end.hand_x - 0.03,
        pitch: end.pitch * 1.1,
        ..end
    };
    // The point leaves the cut with the feet and is back between him and the
    // foe by the time he lands. It never goes behind him.
    let carry = |body: Key, left: f64| Key {
        chest_yaw: mix(body.chest_yaw, end.chest_yaw, 0.5 * left),
        hand_x: mix(body.hand_x, end.hand_x, left),
        hand_y: mix(body.hand_y, end.hand_y, left),
        hand_z: mix(body.hand_z, end.hand_z, left),
        pitch: mix(body.pitch, end.pitch, left),
        sweep: mix(body.sweep, end.sweep, left),
        ..body
    };
    timeline(
        &[
            (-0.15, coil.mix(O, 0.25)),
            (-0.09, coil),
            (-0.03, lead),
            (CONTACT, hit),
            (0.068, pass),
            (if combo == 2. { 0.128 } else { 0.112 }, end),
            (0.141, settle),
            (0.175, carry(PUSH, 0.8)),
            (0.235, carry(TUCK, 0.4)),
            (0.33, carry(LAND, 0.1)),
            (0.375, LAND),
            (0.5, O),
        ],
        t,
    )
}

// The stage carries the body home. It may leave late in a hit stop or early
// under a threat, so the backstep reads its clock from the road itself.
const HOME: (f64, f64) = (0.141, 0.331);
fn homeward(f: HeroFrame, t: f64) -> f64 {
    let to = fallback(f.to, 0.);
    if to < 0.15 || t < 0.07 {
        return t;
    }
    let gone = clamp(1. - f.x / to);
    if gone <= 1e-6 {
        t.min(HOME.0)
    } else if gone >= 1. - 1e-6 {
        t.max(HOME.1)
    } else {
        // Undo the stage's smoothstep.
        mix(HOME.0, HOME.1, 0.5 - ((1. - 2. * gone).asin() / 3.).sin())
    }
}

// Feet are marks on the road. The body rushes past them, so each foot
// leaves its old mark, travels and lands before the edge arrives.
fn travel(k: &mut Key, f: HeroFrame, t: f64) {
    let (from, to) = (fallback(f.from, 0.), fallback(f.to, f.x));
    let far = ((to - from).abs() / 0.5).min(1.);
    let back = (to.abs() / 0.5).min(1.);
    let stage = |out: (f64, f64), home: (f64, f64), tuck: f64| {
        // The sole arrives over its mark, then drops onto it.
        let a = smooth((t - out.0) / (0.88 * (out.1 - out.0)));
        let b = smooth((t - home.0) / (0.88 * (home.1 - home.0)));
        let hop = 0.06 * far * bell((t - out.0) / (out.1 - out.0))
            + tuck * back * bell((t - home.0) / (home.1 - home.0));
        (mix(mix(from, to, a), 0., b) - f.x, hop)
    };
    let near = stage((-0.074, 0.046), (0.14, 0.29), 0.12);
    let lead = stage((-0.09, 0.03), (0.155, 0.335), 0.15);
    k.right += near.0;
    k.right_y += near.1;
    k.left += lead.0;
    k.left_y += lead.1;
    // Hang the belt between the marks while a long step carries it.
    k.lift += 0.045 * far * bell((t + 0.075) / 0.1) + 0.13 * back * bell((t - 0.138) / 0.17);
}

fn aerial(k: &mut Key, f: HeroFrame, t: f64) {
    let rise = fallback(f.rise, 0.);
    if rise < 0.2 {
        return;
    }
    let up = clamp(-fallback(f.y, 0.) / rise);
    // Leave the road off a long back leg, tuck past the top, reach down.
    let tuck = smooth(up) * smooth((t + 0.02) / 0.09) * (1. - smooth((t - 0.13) / 0.13));
    k.lift = rise * up;
    k.right = mix(k.right, -0.24, tuck);
    k.right_y = mix(k.right_y, 0.12, tuck);
    k.right_pitch = mix(k.right_pitch, 1.35, tuck);
    k.left = mix(k.left, 0.12, tuck);
    k.left_y = mix(k.left_y, 0.17, tuck);
    k.left_pitch = mix(k.left_pitch, 0.55, tuck);
    // Falling, the sword comes down past the ear into guard and the belt
    // turns under it, so the drop is an action and not a held drawing.
    let drop = smooth((t - 0.12) / 0.17);
    let ear = Key { hand_x: 0.1, hand_y: 0.06, hand_z: 0.16, pitch: 1.5, chest_yaw: -0.95, chest_lean: 0.12, ..*k };
    let ready = Key { hand_x: O.hand_x, hand_y: -0.2, hand_z: O.hand_z, pitch: 0.45, sweep: O.sweep, chest_yaw: -0.35, chest_lean: 0.42, head_pitch: 0.2, hip_yaw: -0.3, ..*k };
    if k.pitch > 0. {
        *k = if drop < 0.5 { k.mix(ear, 2. * drop) } else { ear.mix(ready, 2. * drop - 1.) };
    }
}

fn block(t: f64, overhead: bool) -> Key {
    let brace = if overhead {
        Key {
            x: -0.02, y: 0.36, chest_yaw: -0.55, chest_lean: 0.08, head_pitch: -0.2,
            hand_x: 0.17, hand_y: 0.24, hand_z: 0.06, pitch: 0.28, sweep: 0.3,
            right: -0.27, right_pitch: 0.5, left: 0.22, ..O
        }
    } else {
        Key {
            x: -0.05, y: 0.4, hip_yaw: -0.75, chest_yaw: -0.7, chest_lean: 0.02,
            hand_x: 0.23, hand_y: -0.02, hand_z: 0.04, pitch: 1.32, sweep: 0.,
            right: -0.28, right_pitch: 0.2, left: 0.21, ..O
        }
    };
    let shock = Key {
        x: brace.x - 0.07, y: brace.y - 0.05, chest_lean: brace.chest_lean - 0.2,
        hand_x: brace.hand_x - 0.09, hand_y: brace.hand_y - 0.02,
        pitch: brace.pitch + 0.22, head_pitch: 0.16, ..brace
    };
    let answer = Key {
        x: 0.08, y: 0.4, hip_yaw: -0.3, chest_yaw: -0.05, chest_lean: 0.38,
        hand_x: 0.31, hand_y: -0.02, pitch: 0.75, right: -0.28, right_pitch: 0.8, left: 0.21, ..O
    };
    timeline(
        &[(0., brace), (0.03, shock), (0.085, shock.mix(brace, 0.3)), (0.13, answer), (0.165, answer), (0.24, O)],
        t,
    )
}

fn stagger(t: f64, overhead: bool, low: bool, force: f64) -> Key {
    // A graze is a flinch; a heavy blow takes longer to walk off.
    let t = t / (0.75 + 1.05 * force);
    let snap = if overhead {
        Key {
            x: -0.07, y: 0.3, hip_lean: 0.16, chest_yaw: -0.2, chest_lean: 0.8, chest_bank: 0.15,
            head_pitch: 0.9, hand_x: 0.06, hand_y: -0.24, hand_z: 0.2, pitch: -0.7, grip: 0.,
            off_x: 0.18, off_y: -0.2, off_z: -0.2, right: -0.25, right_pitch: 0.4, left: 0.2, ..O
        }
    } else {
        Key {
            x: -0.005, y: 0.42, hip_yaw: -0.75, hip_lean: -0.28, chest_yaw: -1.05,
            chest_lean: if low { -0.35 } else { -0.62 }, chest_bank: -0.12,
            head_yaw: -0.5, head_pitch: 0.25, hand_x: -0.16, hand_y: 0.04, hand_z: 0.24,
            pitch: 1.95, sweep: -0.5, grip: 0., off_x: 0.27, off_y: 0.02, off_z: -0.16, open: 0.8,
            right: -0.16, right_pitch: 0.1, left: 0.25, left_y: 0.1, left_pitch: -0.55, ..O
        }
    };
    let snap = O.mix(snap, 0.55 + 0.6 * force);
    let drift = Key { x: snap.x - 0.07, head_pitch: snap.head_pitch - 0.5, ..snap };
    let catch_step = Key {
        x: -0.08, y: 0.345, hip_yaw: -0.7, chest_yaw: -0.65, chest_lean: 0.5, head_pitch: 0.2,
        hand_x: 0.08, hand_y: -0.24, hand_z: 0.1, pitch: 0.1, grip: 0.3,
        off_x: 0.14, off_y: -0.2, right: -0.3, right_pitch: 0.3, left: 0.17, ..O
    };
    timeline(&[(0., snap), (0.04, snap), (0.09, drift), (0.165, catch_step), (0.2, catch_step), (0.29, O)], t)
}

// Out of reach: weight on the back leg, ribs and chin leaning away from the
// edge, sword trailing ready to answer.
const EVADE: Key = Key {
    x: -0.09, y: 0.36, hip_yaw: -0.85, hip_lean: -0.18, chest_yaw: -0.95, chest_lean: -0.42,
    head_yaw: -0.35, head_pitch: 0.12, hand_x: -0.12, hand_y: -0.16, hand_z: 0.2, pitch: 2.75, sweep: 0.1,
    grip: 0., off_x: 0.15, off_y: 0., off_z: -0.12, open: 0.7,
    right: -0.27, right_pitch: 0.1, left: 0.27, left_pitch: -0.25, ..O
};
/// Off the front foot, back over the road and down on the rear one, facing
/// the foe the whole way with the blade between them.
fn slip(f: HeroFrame) -> Key {
    let u = (f.slip - f.slip_wait) / f.slip_time;
    let load = Key {
        x: -0.03, y: 0.4, hip_yaw: -0.7, hip_lean: 0.02, chest_yaw: -0.6, chest_lean: 0.24, head_pitch: 0.,
        hand_x: 0.26, hand_y: -0.1, hand_z: 0.06, pitch: 0.3, right: -0.24, right_pitch: 0.5, left: 0.2, ..O
    };
    let kick = Key {
        x: -0.07, y: 0.41, hip_yaw: -0.85, hip_lean: -0.22, chest_yaw: -0.8, chest_lean: -0.3, head_yaw: -0.3, head_pitch: 0.14,
        hand_x: 0.24, hand_y: -0.02, hand_z: 0.1, pitch: 0.5, grip: 0.2, off_x: 0.2, off_y: -0.02, off_z: -0.12, open: 0.7,
        right: -0.34, right_y: 0.07, right_pitch: 0.2, left: 0.36, left_y: 0.01, left_pitch: 0.55, ..O
    };
    let float = Key {
        y: 0.4, chest_lean: -0.36, hand_x: 0.12, hand_y: -0.06, hand_z: 0.18, pitch: 1.5, grip: 0., off_x: 0.27,
        right: -0.26, right_y: 0.12, right_pitch: 0.3, left: 0.24, left_y: 0.2, left_pitch: 0.2, ..kick
    };
    // He throws a whole cut on the way out: up past the ear, out along the
    // arm, down to the hip. With time in hand he plants for it, then sinks.
    let throw = Key {
        x: 0.09, y: 0.36, hip_yaw: -0.1, hip_lean: 0.14, chest_yaw: 0.1, chest_lean: 0.36, head_yaw: -0.15,
        hand_x: 0.32, hand_y: -0.02, hand_z: 0.03, pitch: 0.05, right: -0.27, right_pitch: 0.7, left: 0.23, ..O
    };
    let up = Key { x: -0.06, y: 0.4, chest_yaw: -1.05, chest_lean: 0., hand_x: 0., hand_y: 0.2, hand_z: 0.1, pitch: 2.2, right_pitch: 0.1, ..throw };
    let past = Key { x: 0.1, y: 0.33, hip_yaw: 0.15, chest_yaw: 0.5, chest_lean: 0.56, hand_x: 0.24, hand_y: -0.24, hand_z: 0.06, pitch: -0.85, sweep: 0.2, ..throw };
    let sunk = Key { y: 0.35, x: 0.02, chest_lean: 0.34, left_pitch: 0.15, ..load };
    let t = f.slip;
    let cut = timeline(&[(0., O.mix(up, 0.7)), (0.018, up), (0.045, throw), (0.09, past), (f.slip_wait.max(0.13), sunk)], t);
    if u < 0. && f.slip_wait > 0.07 {
        return cut;
    }
    let start = if f.slip_wait > 0.07 { sunk } else { O.mix(load, 0.5) };
    let mut k = timeline(
        &[(0., start), (0.14, load), (0.36, kick), (0.62, float), (0.98, Key { y: 0.31, chest_lean: -0.2, ..EVADE }), (1.3, Key { y: 0.335, chest_lean: -0.36, ..EVADE }), (1.8, EVADE)],
        u,
    );
    // A hurried leap leaves the legs to run and the arms to finish the cut.
    let arms = if f.slip_wait > 0.07 { 0. } else { 1. - smooth((t - 0.09) / 0.07) };
    if arms > 0. {
        let hold = Key {
            chest_yaw: cut.chest_yaw, chest_lean: cut.chest_lean, hand_x: cut.hand_x, hand_y: cut.hand_y, hand_z: cut.hand_z,
            pitch: cut.pitch, sweep: cut.sweep, grip: cut.grip, off_x: cut.off_x, off_y: cut.off_y, off_z: cut.off_z, open: cut.open, ..k
        };
        k = k.mix(hold, arms);
    }
    // The front foot stays on its mark until it has pushed him off, and the
    // rear one never slides once it is down.
    if u < 0.36 {
        k.left = (f.slip_from + 0.18 - f.x).min(0.36);
        k.left_y = 0.;
    }
    if u > 0.8 {
        k.right = (f.slip_to + EVADE.right - f.x).max(-0.42);
        k.right_y = 0.;
    }
    k.lift = -fallback(f.y, 0.);
    k
}

fn stand_off(t: f64) -> Key {
    let low = Key { y: 0.375, chest_lean: -0.15, ..EVADE };
    timeline(&[(0., EVADE), (0.05, EVADE), (0.14, low), (0.27, Key { y: 0.42, ..O }), (0.44, O)], t)
}

// Three ways down, chosen by where the blow came from. All are flat and
// still by 0.95 s.
fn fall(t: f64, blow: f64) -> Key {
    let is = |a: i32| blow == a as f64;
    let back = Key {
        // On his flank, open to the camera, so the scabbard lies along the road.
        x: 0., y: 0.085, hip_yaw: -1.25, hip_lean: -1.5, chest_yaw: -1.0, chest_lean: -1.5, chest_bank: 0.,
        head_yaw: -0.9, head_pitch: -1.6, hand_x: 0.02, hand_y: -0.06, hand_z: 0.3, pitch: 0.04, sweep: 0.35,
        grip: 0., off_x: 0.1, off_y: -0.02, off_z: -0.28, open: 0.8,
        right: 0.47, right_y: 0.0, right_pitch: -0.9, left: 0.27, left_y: 0., left_pitch: 0., ..O
    };
    let front = Key {
        x: 0., y: 0.08, hip_yaw: -1.15, hip_lean: 1.52, chest_yaw: -0.8, chest_lean: 1.56,
        head_yaw: -0.9, head_pitch: 1.75, hand_x: 0.27, hand_y: -0.05, hand_z: 0.16, pitch: 0.02, sweep: 0.2,
        grip: 0., off_x: 0.16, off_y: -0.04, off_z: -0.24, open: 0.8,
        right: -0.5, right_y: 0.02, right_pitch: 1.5, left: -0.4, left_y: 0.03, left_pitch: 1.4, ..O
    };
    if is(attack::SLAM) || is(attack::WALL) || is(attack::RAIN) {
        // Driven down through both knees, then onto his face.
        let crush = Key {
            x: -0.02, y: 0.3, hip_lean: 0.3, chest_yaw: -0.2, chest_lean: 1.05, chest_bank: 0.2, head_pitch: 1.2,
            hand_x: 0.08, hand_y: -0.24, hand_z: 0.2, pitch: -0.7, grip: 0., off_x: 0.16, off_y: -0.22, off_z: -0.2,
            right: -0.24, right_pitch: 0.5, left: 0.2, ..O
        };
        let knees = Key {
            x: -0.02, y: 0.2, hip_lean: 0.1, chest_lean: 0.35, chest_bank: 0., head_pitch: 0.75,
            hand_x: 0.05, hand_y: -0.27, pitch: -0.5, off_x: 0.03, off_y: -0.29,
            right: -0.3, right_pitch: 1.4, left: -0.2, left_pitch: 1.4, ..crush
        };
        return timeline(
            &[
                (0., crush), (0.13, crush), (0.26, knees), (0.44, Key { chest_lean: 0.5, head_pitch: 0.9, ..knees }),
                (0.6, Key { y: 0.15, hip_lean: 0.95, chest_lean: 1.15, ..front }),
                (0.7, front), (0.76, Key { y: 0.085, chest_lean: 1.48, ..front }), (0.84, front),
            ],
            t,
        );
    }
    if is(attack::POUNCE) || is(attack::HOWL) || is(attack::ROOTS) {
        // Legs cut from under him: he pitches over them.
        let trip = Key {
            x: 0.05, y: 0.42, hip_lean: 0.5, chest_yaw: 0.1, chest_lean: 0.95, head_pitch: 0.5,
            hand_x: 0.2, hand_y: 0.02, hand_z: 0.24, pitch: 0.9, grip: 0., off_x: 0.28, off_y: 0., off_z: -0.16, open: 1.,
            right: -0.36, right_y: 0.1, right_pitch: 1.2, left: -0.12, left_y: 0.04, left_pitch: 0.8, ..O
        };
        return timeline(
            &[
                (0., trip), (0.12, trip),
                (0.3, Key { y: 0.27, hip_lean: 1.15, chest_lean: 1.35, right_y: 0.26, left_y: 0.16, lift: 0.04, ..front }),
                (0.44, front), (0.52, Key { y: 0.095, chest_lean: 1.45, right_y: 0.09, ..front }), (0.64, front),
            ],
            t,
        );
    }
    // Struck from the front: folded round the edge, thrown, flat on his back.
    let hit = Key {
        x: -0.1, y: 0.38, hip_yaw: -0.5, hip_lean: 0.5, chest_yaw: -0.4, chest_lean: 1.1, head_pitch: 1.1,
        hand_x: 0.24, hand_y: -0.06, hand_z: 0.22, pitch: 0.6, grip: 0., off_x: 0.3, off_y: -0.06, off_z: -0.14, open: 0.8,
        right: -0.12, right_pitch: 0.4, left: 0.2, left_y: 0.03, left_pitch: -0.3, ..O
    };
    let thrown = Key {
        x: -0.05, y: 0.36, hip_lean: -0.75, chest_yaw: -0.5, chest_lean: -0.8, head_pitch: -0.2,
        hand_x: 0.2, hand_y: 0.14, hand_z: 0.26, pitch: 1.3, off_x: 0.24, off_y: 0.16,
        right: 0.16, right_y: 0.12, right_pitch: -0.5, left: 0.36, left_y: 0.26, left_pitch: -0.7, lift: 0.07, ..hit
    };
    timeline(
        &[
            (0., hit), (0.045, hit), (0.1, thrown),
            // The seat strikes first, then the shoulders, and he slides.
            (0.165, Key { x: -0.05, y: 0.1, hip_lean: -0.7, chest_lean: -0.95, head_pitch: -0.3, right_y: 0.14, right_pitch: -0.7, left_y: 0.2, left_pitch: -0.8, lift: 0., ..back }),
            (0.235, Key { right_y: 0.2, right_pitch: -0.9, left_y: 0.3, left_pitch: -1., ..back }),
            (0.31, Key { y: 0.1, hip_lean: -1.4, chest_lean: -1.34, head_pitch: -1.3, right_y: 0.12, left_y: 0.18, ..back }),
            (0.44, Key { left: 0.36, left_y: 0.03, left_pitch: -0.5, chest_lean: -1.44, ..back }),
            (0.6, back), (0.76, Key { head_yaw: -0.8, ..back }),
        ],
        t,
    )
}

// Coil over the rear leg, skewer along one line, skid low, vault home.
fn dash(f: HeroFrame) -> Key {
    let t = f.dash;
    let coil = Key {
        x: -0.08, y: 0.29, hip_yaw: -0.8, hip_lean: 0.3, chest_yaw: -1., chest_lean: 0.72,
        head_yaw: -0.25, head_pitch: 0., hand_x: -0.2, hand_y: -0.1, hand_z: 0.1, pitch: 0.12,
        right: -0.27, right_pitch: 0.9, left: 0.12, ..O
    };
    let fly = Key {
        x: 0., y: 0.36, hip_yaw: 0.1, hip_lean: 1.05, chest_yaw: 0.5, chest_lean: 1.16,
        head_yaw: -0.1, head_pitch: 0.35, hand_x: 0.33, hand_y: 0.02, hand_z: 0.05, pitch: 0.02,
        grip: 0., off_x: -0.24, off_y: 0.02, off_z: -0.16,
        right: -0.44, right_y: 0.16, right_pitch: 1.5, left: -0.2, left_y: 0.1, left_pitch: 1.2, ..O
    };
    let skid = Key {
        x: -0.05, y: 0.24, hip_yaw: -0.2, hip_lean: 0.1, chest_yaw: 0.45, chest_lean: 0.45,
        head_yaw: -0.1, head_pitch: 0.08, hand_x: 0.31, hand_y: -0.05, hand_z: 0.05, pitch: 0.04,
        grip: 0., off_x: -0.25, off_y: 0.05, off_z: -0.18, open: 0.6,
        right: -0.27, right_y: 0., right_pitch: 1.2, left: 0.3, left_y: 0., left_pitch: -0.2, ..O
    };
    // He kicks off the front foot, folds over the leap and reaches back for the
    // road, so the return is a push, a flight and a catch.
    let kick = Key {
        x: -0.06, y: 0.36, hip_yaw: -0.4, hip_lean: -0.12, chest_yaw: -0.1, chest_lean: 0.12,
        head_yaw: -0.25, head_pitch: 0.2, hand_x: 0.22, hand_y: -0.1, hand_z: 0.1, pitch: 0.7,
        grip: 0.3, off_x: 0.1, off_y: -0.1,
        right: -0.34, right_y: 0.1, right_pitch: 0.7, left: 0.34, left_y: 0.05, left_pitch: 0.9, ..O
    };
    let vault = Key {
        x: -0.02, y: 0.44, hip_yaw: -0.6, hip_lean: 0.5, chest_yaw: -0.7, chest_lean: 0.95,
        head_yaw: -0.2, head_pitch: -0.05, hand_x: 0., hand_y: -0.2, hand_z: 0.18, pitch: 2.75,
        grip: 0., off_x: 0.24, off_y: 0.06, off_z: -0.12,
        right: -0.3, right_y: 0.2, right_pitch: 1.1, left: 0.1, left_y: 0.26, left_pitch: 0.8, ..O
    };
    let land = if f.evade.is_nan() {
        Key { y: 0.32, chest_lean: 0.42, right: -0.24, left: 0.21, pitch: 0.95, ..O }
    } else {
        EVADE
    };
    let mut k = timeline(
        &[
            (0., O.mix(coil, 0.4)),
            (0.03, coil),
            (0.05, Key { hip_yaw: -0.3, x: 0.02, ..coil }),
            (0.085, fly),
            (0.2, Key { hip_lean: 0.95, ..fly }),
            (LANDING, skid),
            (RETURN_START, Key { x: -0.09, y: 0.285, chest_lean: 0.26, chest_yaw: 0.2, pitch: 0.42, off_x: -0.12, off_y: -0.12, ..skid }),
            (0.325, kick),
            (0.385, vault),
            (0.445, Key { right: -0.36, right_y: 0.08, right_pitch: 0.5, chest_lean: 0.55, pitch: 1.9, ..vault }),
            (RETURN_END, Key { y: if f.evade.is_nan() { 0.42 } else { 0.38 }, ..land }),
            (0.5, land),
        ],
        t,
    );
    let plant = dash_foot_travel(t, f.x);
    k.right -= plant;
    k.left -= plant;
    k.lift = -fallback(f.y, 0.);
    if f.low_pass {
        k.lift *= 1. - 0.4 * pulse(t, 0.06, 0.11, 0.19, 0.23);
    }
    // The return hit is a full turn of the wrist on its own clock.
    let age = f.counter_age;
    let slash = pulse(age, -0.09, -0.045, 0.07, 0.16);
    if slash > 0. {
        let back = Key { chest_yaw: -1.1, hand_x: -0.08, hand_y: 0.16, hand_z: 0.12, pitch: 2.5, ..k };
        let through = Key { chest_yaw: 0.4, hand_x: 0.31, hand_y: -0.03, hand_z: 0.02, pitch: 0.02, ..k };
        let past = Key { chest_yaw: 0.8, hand_x: 0.1, hand_y: -0.26, hand_z: -0.08, pitch: -1.4, ..k };
        let arm = timeline(&[(-0.05, back), (0., through), (0.05, past)], age);
        k = k.mix(arm, slash);
    }
    k
}

fn cast(kind: f64, t: f64) -> Key {
    let duration = spell_duration(kind);
    let is = |k: i32| kind == k as f64;
    let (hit, coil, release, carry) = if is(fx::TIDE) {
        (
            0.075,
            // The edge drags low behind him, scoops along the stones and
            // rises with the wave as he stands.
            Key {
                x: -0.08, y: 0.31, hip_yaw: 0.3, hip_lean: 0.2, chest_yaw: 0.7, chest_lean: 0.6, head_yaw: -0.2, head_pitch: 0.,
                hand_x: -0.04, hand_y: -0.24, hand_z: 0.12, pitch: -2.7, sweep: 0.36, right: -0.26, right_pitch: 0.2, left: 0.17, ..O
            },
            Key {
                x: 0.07, y: 0.345, hip_yaw: -0.3, hip_lean: 0.1, chest_yaw: -0.15, chest_lean: 0.4,
                hand_x: 0.3, hand_y: -0.16, hand_z: 0.04, pitch: -0.3, sweep: 0.1, right: -0.28, right_pitch: 0.8, left: 0.24, ..O
            },
            Key {
                x: 0.05, y: 0.465, hip_yaw: -0.8, hip_lean: -0.04, chest_yaw: -0.95, chest_lean: -0.1, head_pitch: -0.05,
                hand_x: 0.24, hand_y: 0.2, hand_z: 0.05, pitch: 1.15, sweep: 0., right: -0.2, right_pitch: 0.7, left: 0.2, ..O
            },
        )
    } else if is(fx::BOLT) {
        (
            0.13,
            // One arm holds the sword up to the sky, then points it at the foe.
            Key {
                x: -0.04, y: 0.487, hip_yaw: -0.5, chest_yaw: -0.7, chest_lean: -0.2, head_pitch: -0.4,
                hand_x: 0.05, hand_y: 0.33, hand_z: 0.04, pitch: 1.65, grip: 0., off_x: -0.12, off_y: -0.2, off_z: -0.16, open: 1.,
                right: -0.16, right_pitch: 0.6, left: 0.14, ..O
            },
            Key {
                x: 0.06, y: 0.43, hip_yaw: -0.15, hip_lean: 0.1, chest_yaw: 0.35, chest_lean: 0.24, head_yaw: -0.1,
                hand_x: 0.34, hand_y: 0.03, hand_z: 0.02, pitch: 0.02, grip: 0., off_x: -0.26, off_y: 0., off_z: -0.16, open: 1.,
                right: -0.24, right_pitch: 0.8, left: 0.2, ..O
            },
            // The arm is kicked back by what leaves it.
            Key {
                x: 0.02, y: 0.42, hip_yaw: -0.3, hip_lean: 0.04, chest_yaw: 0.1, chest_lean: 0.08, head_yaw: -0.15,
                hand_x: 0.28, hand_y: 0.09, hand_z: 0.04, pitch: 0.3, grip: 0., off_x: -0.2, off_y: -0.08, off_z: -0.16, open: 1.,
                right: -0.24, right_pitch: 0.6, left: 0.2, ..O
            },
        )
    } else if is(fx::BLOOM) {
        (
            0.164,
            Key {
                x: -0.02, y: 0.32, hip_yaw: -0.3, chest_yaw: -0.2, chest_lean: 0.5, head_pitch: 0.3,
                hand_x: 0.12, hand_y: -0.12, hand_z: 0.08, pitch: 2.1, sweep: 0.2, grip: 0.,
                off_x: 0.13, off_y: -0.1, off_z: -0.04, open: 0.2, ..O
            },
            Key {
                x: 0., y: 0.48, hip_yaw: -0.8, chest_yaw: -1.05, chest_lean: -0.18, head_yaw: -0.4, head_pitch: -0.18,
                hand_x: -0.22, hand_y: 0.1, hand_z: 0.18, pitch: 1.9, sweep: -0.3, grip: 0.,
                off_x: 0.3, off_y: 0.13, off_z: -0.02, open: 1., right: -0.17, right_pitch: 0.7, left: 0.18, ..O
            },
            Key {
                x: 0., y: 0.46, hip_yaw: -0.8, chest_yaw: -1.1, chest_lean: -0.12, head_yaw: -0.4, head_pitch: -0.1,
                hand_x: -0.24, hand_y: 0.04, hand_z: 0.18, pitch: 2.1, sweep: -0.3, grip: 0.,
                off_x: 0.31, off_y: 0.08, off_z: -0.02, open: 1., right: -0.17, right_pitch: 0.5, left: 0.18, ..O
            },
        )
    } else if is(fx::FROST) {
        // Drive the point into the road.
        (
            0.193,
            Key {
                x: -0.02, y: 0.485, chest_yaw: -0.7, chest_lean: -0.25, head_pitch: -0.2,
                hand_x: 0.1, hand_y: 0.31, hand_z: 0.02, pitch: 1.75, right_pitch: 0.8, left: 0.15, ..O
            },
            Key {
                x: 0.02, y: 0.22, hip_lean: 0.15, chest_yaw: -0.3, chest_lean: 0.6, head_pitch: 0.35,
                hand_x: 0.27, hand_y: -0.1, hand_z: 0., pitch: -0.75, right: -0.27, right_pitch: 1.25, left: 0.24, ..O
            },
            Key {
                x: 0.02, y: 0.225, hip_lean: 0.12, chest_yaw: -0.35, chest_lean: 0.5, head_pitch: 0.1,
                hand_x: 0.26, hand_y: -0.1, hand_z: 0., pitch: -0.7, right: -0.27, right_pitch: 1.25, left: 0.24, ..O
            },
        )
    } else if is(fx::STORM) {
        // Point the sword at the sky.
        (
            0.193,
            Key {
                x: -0.03, y: 0.33, chest_yaw: -0.5, chest_lean: 0.45, head_pitch: 0.2,
                hand_x: 0.08, hand_y: -0.27, hand_z: 0.05, pitch: -0.6, right_pitch: 0.4, ..O
            },
            Key {
                x: 0.02, y: 0.487, hip_yaw: -0.75, chest_yaw: -1., chest_lean: -0.16, head_yaw: -0.4, head_pitch: -0.45,
                hand_x: 0.07, hand_y: 0.33, hand_z: 0.03, pitch: 1.5, grip: 0., off_x: -0.18, off_y: -0.18, off_z: -0.16,
                open: 1., right: -0.15, right_pitch: 0.9, left: 0.15, ..O
            },
            Key {
                x: 0.02, y: 0.475, hip_yaw: -0.75, chest_yaw: -1.02, chest_lean: -0.12, head_yaw: -0.4, head_pitch: -0.4,
                hand_x: 0.07, hand_y: 0.32, hand_z: 0.03, pitch: 1.56, grip: 0., off_x: -0.2, off_y: -0.14, off_z: -0.16,
                open: 1., right: -0.15, right_pitch: 0.7, left: 0.15, ..O
            },
        )
    } else {
        // Blood Moon: a two-handed crescent from behind the shoulder.
        (
            0.193,
            Key { x: -0.12, y: 0.37, pitch: 2.9, chest_yaw: -1.35, ..KESA_COIL },
            KESA_HIT,
            KESA_END,
        )
    };
    timeline(
        &[
            (0., O.mix(coil, 0.35)),
            (0.55 * hit, coil),
            (hit - 0.034, Key { x: mix(coil.x, release.x, 0.4), hip_yaw: mix(coil.hip_yaw, release.hip_yaw, 0.5), ..coil }),
            (hit, release),
            (hit + 0.06, carry),
            (mix(hit, duration, 0.45), carry),
            (duration + 0.04, O),
        ],
        t,
    )
}

const REST: Key = Key {
    x: 0., y: 0.48, hip_yaw: -0.6, hip_lean: 0., chest_yaw: -0.65, chest_lean: 0.02,
    head_yaw: -0.35, head_pitch: 0.06, hand_x: 0.05, hand_y: -0.3, hand_z: 0.12,
    pitch: -0.75, sweep: -0.15, grip: 0., off_x: 0.02, off_y: -0.31, off_z: -0.1,
    right: -0.12, right_pitch: 0., left: 0.12, ..O
};

// Rise from the last cut, flick the blade clean and let the point fall.
fn salute(t: f64) -> Key {
    let high = Key {
        y: 0.488, chest_yaw: -1., chest_lean: -0.2, head_pitch: -0.22, hand_x: 0.12, hand_y: 0.3,
        hand_z: 0.1, pitch: 1.75, grip: 0., off_x: 0.02, off_y: -0.27, off_z: -0.16,
        right: -0.17, right_pitch: 0.3, left: 0.15, ..REST
    };
    let flick = Key {
        y: 0.43, chest_yaw: -0.05, chest_lean: 0.26, head_pitch: 0.2, hand_x: 0.2, hand_y: -0.24,
        hand_z: 0.18, pitch: -1., sweep: -0.35, off_x: -0.1, off_y: -0.22, off_z: -0.18,
        right: -0.2, right_pitch: 0.2, left: 0.18, ..REST
    };
    timeline(
        &[(0., O), (0.2, Key { y: 0.42, ..O }), (0.44, high), (0.545, high), (0.63, flick), (0.76, flick), (1.05, REST)],
        t,
    )
}

pub(super) fn hero_stance(f: HeroFrame, time: f64, menu: bool) -> Stance {
    let mut p = Stance { yaw: 0., wind: 0.16, ..ready() };
    let threat = if f.dash < 0. && !menu { fallback(f.threat, 0.) } else { 0. };
    let next = f.combo % 3. + 1.;
    // A raised guard waits for the blow; it does not coil for a cut.
    let f = HeroFrame { windup: if threat > 0. { 0. } else { f.windup }, ..f };
    let late = fallback(f.linger, 0.);
    let live = f.cut >= -0.17 && f.cut < late + if f.run { 0.37 } else { 0.5 } && !active(f.windup);
    let overhead = f.hit_move == attack::SLAM as f64 || f.hit_move == attack::WALL as f64;
    let low = f.hit_move == attack::POUNCE as f64 || f.hit_move == attack::HOWL as f64;
    let drift = fallback(f.drift, 0.);
    let mut draw = |mut key: Key, tag, clock, blend| {
        // While the road still slides under a stop, his boots ride on it.
        if tag != 8 {
            key.right += drift;
            key.left += drift;
        }
        p.meta.drawing = Some(Drawing { key, tag, clock, blend });
    };
    if menu {
        draw(guard(time, true, 0.), 0, 0., 0.15);
        return p;
    }
    // A cut that starts after the blow answers it at once.
    let answers = |since: f64| live && f.cut >= -0.075 && f.cut < since;
    let force = clamp(fallback(f.force, 0.5));
    let recoils = f.stagger < 0.27 * (0.75 + 1.05 * force)
        && !answers(f.stagger)
        && !(active(f.windup) && f.stagger > 0.13);
    if f.fall >= 0. {
        draw(fall(f.fall, f.blow), 30, f.fall, 0.03);
        p.whip = -0.6 * pulse(f.fall, 0., 0.03, 0.12, 0.4);
        p.brake = pulse(f.fall, 0.3, 0.5, 0.55, 0.8);
        p.wind = 0.16 * (1. - smooth((f.fall - 0.4) / 0.4));
        return p;
    }
    if f.slip >= 0. {
        let k = slip(f);
        draw(k, 21, f.slip, 0.03);
        let u = (f.slip - f.slip_wait) / f.slip_time;
        p.stream = -0.5 * pulse(u, 0.1, 0.4, 0.7, 1.1);
        p.wind = 0.5;
        p.brake = -0.6 * pulse(u, 0.75, 1., 1.2, 2.);
        if active(f.spell) && f.cast < f.slip {
            // A cast on the way back borrows only the free hand.
            let c = cast(f.spell, f.cast);
            let key = Key { grip: 0., off_x: c.off_x, off_y: c.off_y, off_z: c.off_z, open: 1., ..k };
            let w = pulse(f.cast, 0., 0.05, 0.2, 0.3);
            p.meta.drawing = Some(Drawing { key: k.mix(key, w), tag: 21, clock: f.slip, blend: 0.03 });
        }
    } else if recoils && !f.block && f.dash < 0. {
        draw(stagger(f.stagger, overhead, low, force), 1, f.stagger, 0.03);
        p.whip = -0.58 * pulse(f.stagger, 0., 0.03, 0.07, 0.17);
        p.brake = pulse(f.stagger, 0., 0.02, 0.05, 0.14);
    } else if f.dash >= 0. {
        let k = dash(f);
        draw(k, 2, f.dash, 0.045);
        p.stream = pulse(f.dash, 0.056, 0.09, 0.19, 0.246);
        p.wind = 0.5 + 0.6 * p.stream;
        p.brake = pulse(f.dash, 0.21, 0.255, 0.27, 0.33);
        p.whip = p.brake;
        if active(f.spell) && f.cast < f.dash {
            // A cast during the pass borrows only the free hand.
            let c = cast(f.spell, f.cast);
            let w = pulse(f.cast, 0., 0.05, 0.2, 0.3);
            let key = Key { grip: 0., off_x: c.off_x, off_y: c.off_y, off_z: c.off_z, open: 1., ..k };
            p.meta.drawing = Some(Drawing { key: k.mix(key, w), tag: 2, clock: f.dash, blend: 0.045 });
        }
    } else if (f.block && !answers(fallback(f.block_age, 0.))) || (f.block_age < 0.24 && !live && !active(f.windup) && !f.run && !active(f.spell)) {
        let age = fallback(f.block_age, 0.);
        draw(block(age, f.contact.overhead), 3, age, 0.055);
        p.brake = pulse(age, 0., 0.02, 0.05, 0.12);
        p.whip = -0.4 * p.brake;
    } else if active(f.spell) {
        draw(cast(f.spell, f.cast), 10 + f.spell as i32, f.cast, 0.07);
        p.wind = 0.8;
        p.whip = 0.5 * pulse(f.cast, 0.05, 0.13, 0.2, 0.3);
    } else if live || active(f.windup) {
        // The preview counts down to the same contact as the live cut, so
        // the coil and the strike are one uninterrupted drawing.
        let (combo, t) = if active(f.windup) {
            let t = if f.draw.is_nan() { -0.125 * (1. - f.windup) } else { f.draw };
            (if active(f.finish) { FINISH + f.finish } else { next }, if t > 0. { -t.min(0.045) } else { t })
        } else {
            let haste = if f.fury && f.cut > CONTACT { 1.3 } else { 1. };
            let t = CONTACT + (f.cut - CONTACT) * haste;
            // The last cut stays in the body before he springs home.
            let t = if t > HOME.0 { (t - late).max(HOME.0) } else { t };
            (if active(f.finish) { FINISH + f.finish } else { f.combo }, homeward(f, t))
        };
        let mut k = cut(combo, t);
        travel(&mut k, f, t);
        aerial(&mut k, f, t);
        // An answering cut has no coil of its own and must arrive on time.
        draw(k, if combo > FINISH { 40 } else { 4 } + combo as i32, t, (-0.02 - t).clamp(0.036, 0.13));
        let side = if combo == 2. { -1. } else { 1. };
        p.wind = 0.35 + 0.7 * pulse(t, -0.05, 0.03, 0.06, 0.2);
        p.whip = side * (pulse(t, 0.01, 0.06, 0.12, 0.2) - 0.4 * pulse(t, 0.17, 0.25, 0.28, 0.36));
        p.brake = 0.9 * pulse(t, 0.03, 0.07, 0.12, 0.22);
        p.impact = if combo == 3. { 0.7 * pulse(t, 0.05, 0.075, 0.1, 0.17) } else { 0. };
    } else if (0. ..0.44).contains(&f.evade) {
        let mut k = stand_off(f.evade);
        // Three short steps under his hips: rear boot, lead, rear again. They
        // follow the body itself, so his legs never have to span the way home.
        let from = f.slip_to;
        let gone = if from.abs() < 0.05 { 1. } else { clamp(1. - f.x / from) };
        let step = |a: f64, b: f64| (smooth((gone - a) / (b - a)), 0.07 * bell((gone - a) / (b - a)));
        let (close, stride, home) = (step(0., 0.35), step(0.25, 0.75), step(0.65, 1.));
        let near = (from * (1. - 0.55 * close.0 - 0.45 * home.0) - f.x, close.1 + home.1);
        let lead = (from * (1. - stride.0) - f.x, stride.1);
        // A long way home is a hop: no boot trails further than his stride.
        let reach = |rest: f64, step: (f64, f64)| {
            let at = rest + step.0;
            let held = at.clamp(-0.34, 0.34);
            (held, step.1.max(0.09 * clamp((at - held).abs() / 0.12)))
        };
        let (near, lead) = (reach(k.right, near), reach(k.left, lead));
        (k.right, k.left) = (near.0, lead.0);
        k.right_y += near.1;
        k.left_y += lead.1;
        draw(k, 20, f.evade, 0.06);
        p.brake = pulse(f.evade, 0., 0.03, 0.08, 0.2);
    } else if f.run {
        draw(sprint(f.stride, f.pace * 0.94), 8, 0., 0.15);
        p.stream = 1.;
        p.wind = 1.12;
    } else if f.settle {
        let key = if f.victory.is_nan() { REST } else { salute(f.victory - 0.7) };
        let breath = (time * GUARD_BEAT).sin();
        let key = Key {
            y: key.y - 0.004 * (1. + breath),
            chest_lean: key.chest_lean - 0.02 * breath,
            hand_y: key.hand_y + 0.005 * breath,
            ..key
        };
        draw(key, 9, 0., 0.22);
        p.whip = pulse(fallback(f.victory - 0.7, 0.), 0.53, 0.62, 0.7, 0.85);
        p.wind = 0.25;
    } else {
        // Brake on the front leg before standing up into the guard.
        let brake = pulse(fallback(f.stop_age, 1.), 0., 0.09, 0.13, 0.34);
        let mut k = guard(time, false, threat);
        k.x -= 0.07 * brake;
        k.y -= 0.09 * brake;
        k.hip_lean -= 0.1 * brake;
        k.chest_lean += 0.16 * brake;
        k.left += 0.05 * brake;
        draw(k, 0, 0., 0.15);
        p.brake = 0.8 * pulse(fallback(f.stop_age, 1.), 0., 0.05, 0.1, 0.25);
    }
    p.meta.action.intercept = if f.contact.present { f.contact } else { f.riposte_target };
    if p.meta.action.intercept.weight.is_nan() {
        p.meta.action.intercept.weight = pulse(f.cut, 0.012, CONTACT, 0.05, 0.09);
    }
    if f.block || f.stagger < 0.27 {
        p.meta.action.intercept.present = false;
    }
    p
}
