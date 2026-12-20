use super::*;

// Transfer support across the two balls of the feet without a flight gap.
fn sprint(p: &mut Stance, phase: f64, stride: f64) {
    p.yaw = -0.19;
    let near = sprint_foot(phase, stride, p.yaw);
    let far = sprint_foot(phase + 0.5, stride, p.yaw);
    p.right = near.x;
    p.left = far.x;
    p.right_z = near.z;
    p.left_z = far.z;
    p.heel = near.y;
    p.toe = far.y;
    p.right_pitch = near.pitch;
    p.left_pitch = far.pitch;
    let step = frac(2.0 * phase);
    let load = pulse(step, 0.0, 0.22, 0.24, 0.78);
    let drive = f64::sin(TAU * (step - 0.14));
    let support = f64::cos(TAU * (phase - 0.1));
    p.shift = 0.048 + 0.016 * drive;
    p.sway = 0.017 * support;
    p.crouch = 0.039 + 0.035 * load + 0.011 * (TAU * (step - 0.23)).cos();
    p.lean = (21. + 1.6 * drive).to_radians();
    let ribs = (TAU * (phase + 0.014)).cos();
    p.pelvis = 10_f64.to_radians() * (TAU * (phase + 0.055)).cos();
    // Twist is local to the pelvis. Cancel it before applying the opposite yaw.
    p.twist = -p.pelvis - 10_f64.to_radians() * ribs;
    p.bank = 0.049 * support;
    p.look = 0.31 * p.lean - 0.036 - 0.009 * load;
    p.head_turn = -p.pelvis - 0.28 * p.twist;
    // Lead the short forward punch with the shoulder. Keep the elbow
    // closed past reversal, then open it through the longer pull back.
    let pump = frac(phase - 0.616);
    let reach = pulse(pump, 0.0, 0.385, 0.39, 1.0);
    let bend = pulse(frac(phase - 0.665), 0.0, 0.42, 0.46, 1.0);
    let wrist = f64::cos(TAU * (phase - 0.088));
    // Shoulder sockets share the torso joint. A large pump here
    // counteracts the rib swing, so keep the reach in the upper arm.
    p.shoulder = 0.018 - 0.036 * reach;
    p.off = -0.97 + 1.54 * pulse(frac(pump - 0.042), 0.0, 0.39, 0.401, 1.0);
    p.bend = 0.89 + 0.96 * bend + 0.08 * load;
    p.arm = -0.51 - 0.26 * ribs + 0.24 * (reach - 0.5);
    p.elbow = 0.97 - 0.18 * wrist;
    p.blade = -0.405 + 0.049 * wrist;
    p.sweep = -0.12;
    p.spread = 0.14;
    p.wind = 1.12;
    p.stream = 1.0;
}

fn stop(p: &mut Stance, age: f64) {
    let values = stop_phase(age);
    let catch_step = values.catch_step;
    let rock = values.rock;
    let settle = values.settle;
    p.shift += 0.096 * catch_step - 0.052 * rock;
    p.crouch += 0.147 * catch_step + 0.033 * settle;
    p.lean += 0.27 * catch_step - 0.31 * rock + 0.064 * settle;
    p.pelvis -= 0.29 * catch_step - 0.13 * rock;
    p.twist += 0.52 * catch_step - 0.33 * rock;
    p.left += 0.092 * pulse(age, 0.0, 0.055, 0.176, 0.296);
    p.toe += 0.044 * f64::powi(arc((age - 0.176) / 0.12), 2);
    p.heel += 0.061 * catch_step;
    p.right_pitch -= 0.71 * catch_step;
    p.arm += 0.36 * rock;
    p.blade += 0.4 * rock - 0.15 * settle;
    p.brake = catch_step - 0.62 * rock + 0.26 * settle;
    p.whip = 0.68 * catch_step - 0.42 * rock + 0.18 * settle;
}

// Corrections to the sampled katana clips. The hip turn starts while
// the ribs are still loading. Unfold the elbow before releasing the edge.
fn hero_cut(p: &mut Stance, clip: f64, phase: f64, weight: f64, high: f64, riposte: bool) {
    let mut a = start_action(clip, phase, weight, high);
    let spin = clip == motion::SPIN;
    let up = clip == motion::RISING;
    let sign = if up { -1.0 } else { 1.0 };
    let load = if spin {
        pulse(phase, 0.0, 0.135, 0.16, 0.245)
    } else {
        pulse(phase, 0.025, 0.185, 0.225, 0.325)
    };
    // The full turn begins on the pivot. Kesa opens over the front
    // knee, gyaku-kesa drives up from underneath the opposite shoulder.
    let wave = cut_wave(phase);
    let push = wave.belt;
    let ribs = wave.ribs;
    let whip = wave.arm;
    let carry = pulse(phase, 0.39, 0.5, 0.54, 0.74);
    let brake = pulse(phase, 0.47, if up { 0.61 } else { 0.635 }, 0.68, 0.87);
    let check = pulse(phase, 0.44, 0.535, 0.56, 0.695);
    let catch_step = pulse(phase, 0.46, 0.545, 0.695, 0.85);
    let unwind = pulse(phase, 0.67, 0.785, 0.81, 0.96);
    a.shift = (if up || spin { -0.056 } else { 0.097 }) * load
        + 0.042 * push
        + (if spin {
            0.039
        } else {
            if up {
                0.109
            } else {
                0.074
            }
        }) * whip
        + (if up {
            0.055
        } else {
            if spin {
                0.008
            } else {
                0.017
            }
        }) * carry
        + (if up { 0.033 } else { 0.055 }) * brake
        - 0.039 * unwind;
    // Compress over the supporting sole before the rear heel starts to roll.
    let plant = pulse(
        phase,
        0.043,
        if spin { 0.12 } else { 0.17 },
        if spin { 0.16 } else { 0.21 },
        0.28,
    );
    a.sink = (if spin { 0.048 } else { 0.065 }) * plant
        + (if up {
            0.054
        } else {
            if spin {
                0.049
            } else {
                -0.12
            }
        }) * load
        - 0.025 * push
        + (if up {
            0.089
        } else {
            if spin {
                0.018
            } else {
                0.049
            }
        }) * brake
        - 0.045 * unwind;
    // Reverse the hips under the travelling blade. The rising cut opens
    // the opposite shoulder, the turn carries farther before checking.
    a.pelvis = sign
        * (0.26 * load
            + (if up {
                1.19
            } else {
                if spin {
                    0.96
                } else {
                    0.93
                }
            }) * push
            - (if spin { 0.47 } else { 0.32 }) * carry
            + 0.17 * unwind);
    a.twist = sign
        * (-0.43 * load - (if up || spin { 0.34 } else { 0.065 }) * push
            + (if spin { 0.57 } else { 0.69 }) * ribs
            + (if up { 0.39 } else { 0.65 }) * whip
            + 0.17 * carry
            - 0.46 * catch_step
            - 0.29 * unwind);
    a.bank = sign
        * (-0.28 * load + 0.14 * carry
            - (if spin {
                0.36
            } else {
                if up {
                    0.17
                } else {
                    0.29
                }
            }) * catch_step
            - 0.15 * unwind);
    // Carry the sword shoulder past the checked hands. The mask follows
    // the shoulder only after the arms have begun folding back to guard.
    let values = follow_through(phase, 0.42, 0.88);
    let compression = values.compression;
    let overshoot = values.overshoot;
    let recovery = values.recovery;
    let overrun = compression + 0.48 * overshoot;
    // Brake the pelvis under the checked edge. The rising cut recoils up
    // off the thigh, while the full turn winds back against the landing.
    a.sink += (if spin { 0.094 } else { 0.065 }) * compression - 0.036 * overshoot;
    a.shift += 0.052 * push - 0.046 * compression + 0.043 * overshoot;
    a.pelvis += sign * (0.23 * load - 0.32 * compression + 0.26 * recovery);
    a.twist += sign * ((if spin { 0.46 } else { 0.27 }) * overrun - 0.23 * recovery);
    a.bank += sign * (0.19 * compression - 0.16 * overshoot);
    // The belt brakes before contact. Let the lumbar joint and then the
    // shoulders pass it, reversing in the same order on the catch.
    let line = |link: f64, coil: f64, hit: f64, end: f64| {
        let start = (if spin { 0.232 } else { 0.184 }) + 0.05 * link;
        let stop = 0.344 + 0.038 * link;
        let strike = smooth((phase - start) / (stop - start));
        let finish = smooth((phase - 0.42) / ((if spin { 0.136 } else { 0.075 }) + 0.02 * link));
        mix(mix(coil, hit, strike), end, finish)
    };
    if spin {
        // Load the rear leg before crossing the free knee. Brake at the
        // belt on contact, then let the shoulder sweep past the hands.
        let bite = pulse(phase, 0.359, 0.42, 0.438, 0.535);
        a.coil = f64::max(f64::max(plant, bite), overrun);
        a.shift -= 0.046 * load + 0.032 * overrun;
        a.sink += 0.061 * plant + 0.073 * bite + 0.032 * compression;
        a.spine = Spine {
            belt: line(0.0, 0.39, 0.87, 0.33) + 0.17 * compression,
            lumbar: line(1.0, 0.62 - 0.99 * smooth((phase - 0.15) / 0.09), 0.78, 0.91)
                + 0.12 * bite,
            chest: line(
                2.0,
                0.85 - 1.53 * smooth((phase - 0.15) / 0.124),
                0.61,
                1.26,
            ) + 0.11 * bite
                + 0.32 * overrun,
            weight: pulse(phase, 0.043, 0.132, 0.65, 0.82),
            present: true,
        };
        a.twist += 0.32 * whip - 0.26 * load + 0.19 * bite + 0.12 * overrun;
        a.bank += 0.39 * whip - 0.26 * overrun;
    } else {
        a.spine = Spine {
            belt: (if up {
                line(0.0, 0.81, 0.33, 0.09)
            } else {
                line(0.0, 0.09, 0.32, 0.44)
            }),
            lumbar: (if up {
                line(1.0, 1.01, 0.16, -0.34)
            } else {
                line(1.0, 0.0, 0.65, 0.95)
            }),
            chest: (if up {
                line(2.0, 1.25, -0.19, -0.9)
            } else {
                line(2.0, -0.47, 1.1, 1.44)
            }),
            weight: pulse(phase, 0.06, 0.19, 0.65, 0.82),
            present: true,
        };
        if !up && !riposte {
            a.twist += 0.4 * whip + 0.34 * catch_step;
            a.pelvis -= 0.28 * whip;
        }
    }
    a.spine.belt += 0.14 * compression - 0.13 * recovery;
    a.spine.lumbar += 0.18 * compression - sign * 0.14 * recovery;
    a.spine.chest += sign * (0.12 * overshoot - 0.23 * recovery);
    a.head_lag = sign * (-0.2 * ribs - 0.28 * overrun + 0.19 * brake);
    p.brake = weight * ((if spin { 1.0 } else { 0.73 }) * check - 0.46 * unwind);
    p.whip = weight
        * (pulse(phase, 0.39, 0.49, 0.645, if spin { 0.795 } else { 0.758 })
            - 0.32 * pulse(phase, 0.742, 0.818, 0.846, 0.959));
    a.pitch = (if up {
        0.06
    } else {
        if spin {
            0.38
        } else {
            -0.46
        }
    }) * load
        + (if up {
            0.45
        } else {
            if spin {
                0.14
            } else {
                0.31
            }
        }) * whip
        + (if up {
            -0.34
        } else {
            if spin {
                0.0
            } else {
                0.11
            }
        }) * carry
        + (if up {
            0.11
        } else {
            if spin {
                0.07
            } else {
                0.18
            }
        }) * brake
        + (if up { -0.16 } else { 0.08 }) * check
        - 0.12 * unwind;
    a.extend = -0.32 * load - 0.27 * push + 0.87 * whip - 0.31 * brake;
    a.lag = sign * (0.31 * pulse(phase, 0.24, 0.344, 0.365, 0.42) - 0.23 * wave.edge);
    p.meta.action = a;
}

// Roll around the ball. The IK pass adds the clip's lateral pivot.
pub(super) fn roll_heel(p: &mut Stance, roll: f64) {
    let ankle = sandal_roll(roll);
    p.right_pitch -= roll;
    p.heel += ankle.y;
    p.right += ankle.x;
}

fn catch_landing(p: &mut Stance, roll: f64) {
    if !active(roll) {
        return;
    }
    roll_heel(p, roll);
    let ankle = sandal_roll(roll);
    p.left_pitch -= roll;
    p.toe += ankle.y;
    p.left += ankle.x;
}

fn strike(p: &mut Stance, f: HeroFrame, release: f64) {
    let heavy = f.combo == 3.0;
    let cut = if f.riposte_target.present {
        riposte_time(
            f.cut,
            f.riposte_target.impact,
            fallback(f.riposte_target.hold, COUNTER_STOP),
        )
    } else {
        f.cut
    };
    // A linked draw already starts at the right height. Spread the
    // turn across the remaining tell and meet the same release key.
    let phase = if active(p.link) && f.cut < 0.0 {
        let edge = sword_phase(0., f.fury, heavy, false);
        let speed = (sword_phase(0.001, f.fury, heavy, false) - edge) / 0.001;
        clip_arc(f.cut, -0.125, 0., 0., edge, 0., speed)
    } else {
        mix(sword_phase(cut, f.fury, heavy, f.riposte), 1.0, release)
    };
    let high = clamp((-f.attack_y - 0.6) * 1.48);
    let leap = !f.riposte && (heavy || f.attack_y < -0.93);
    if phase == 1.0 && active(f.windup) {
        return;
    }
    let clip = cut_clip(f.combo);
    let (positions, rotations) = crate::rig::motion_palette(clip, phase);
    let weight = smooth(phase / 0.085) * (1. - smooth((phase - 0.75) / 0.25));
    hero_cut(p, clip, phase, weight, high, f.riposte);
    if heavy && cut < 0.0 && !active(p.link) {
        // The rear knee starts bending during the first held drawing,
        // before the free knee crosses the belt and the blade lifts.
        let brace = pulse(cut, -0.125, -0.109, -0.104, -0.083);
        p.shift -= 0.075 * brace;
        p.crouch += 0.087 * brace;
        p.pelvis += 0.28 * brace;
        p.twist -= 0.47 * brace;
    }
    let values = recovery_phase(f.cut, phase);
    let gather = values.gather;
    let spring = values.spring;
    let land = values.land;
    let fold = values.fold;
    let wide = values.wide;
    let settle = values.settle;
    let roll = values.roll;
    let load = values.load;
    let split = pulse(phase, 0.36, 0.42, 0.435, 0.52);
    let side = if f.combo == 2.0 { -1.0 } else { 1.0 };
    // In a passing thrust or full turn the shoulder has already overtaken
    // the hips. On the two shorter cuts keep the hip in front until carry.
    let passing = heavy || f.riposte;
    p.meta.action.pelvis += side * (if passing { -0.52 } else { 0.23 }) * split;
    p.meta.action.twist += side * (if passing { 0.32 } else { -0.12 }) * split;
    p.meta.action.bank += side * (if heavy { 0.16 } else { 0.09 }) * split;
    if f.road && !f.riposte && p.meta.action.spine.present {
        // Turn the belt under the loaded shoulder, then brake it as the
        // ribs pass through. The three cuts finish low, high and folded.
        let drive = pulse(phase, if heavy { 0.14 } else { 0.2 }, 0.28, 0.31, 0.41);
        let follow = pulse(phase, 0.33, 0.45, 0.54, 0.72);
        let turn = side * (0.21 * drive - 0.16 * follow);
        p.meta.action.pelvis += turn;
        p.meta.action.twist -= 0.84 * turn;
        p.meta.action.bank += side * (0.13 * drive - 0.12 * follow);
        p.meta.action.spine.chest +=
            side * ((if heavy { 0.24 } else { 0.15 }) * follow - 0.12 * drive);
        p.meta.action.spine.lumbar += side * (0.09 * follow - 0.14 * drive);
        // Send the check through the existing staggered scarf and hair
        // samples. Let the ends reverse after the hands have stopped.
        let trail = pulse(phase, 0.49, 0.62, 0.68, 0.81);
        p.brake += weight * side * (0.34 * trail - 0.18 * drive);
        p.whip -= weight * (if heavy { 0.49 } else { 0.39 }) * pulse(phase, 0.64, 0.75, 0.8, 0.94);
    }
    if heavy {
        // Against a close keeper shorten the airborne pass from the hips.
        // This leaves enough room to unfold both elbows behind the edge.
        let close = if f.contact.present && f.y < 0.0 {
            clamp((1.225 - f.contact.x / f.contact.size) / 0.27)
        } else {
            0.0
        };
        p.meta.action.shift += 0.046 * split - 0.18 * close * pulse(phase, 0.3, 0.416, 0.474, 0.63);
    }
    // Blend from the ready arm. Projecting the 3D elbow back to a planar
    // angle here would wrap at the top of the turn during recovery.
    {
        let amount = weight;
        if amount > 0.0 {
            p.blade = mix(
                p.blade,
                if active(p.link) {
                    p.blade
                } else {
                    blade_pitch(rotations)
                },
                amount,
            );
            p.shift = mix(p.shift, positions[0], amount);
            p.crouch = mix(p.crouch, 0.53 - positions[1], amount);
            p.look = mix(p.look, high * 0.18, amount);
            p.wind = mix(p.wind, 0.33 + 0.72 * arc((phase - 0.18) / 0.57), amount);
        }
    };
    if f.block || f.dash >= 0.0 || active(f.spell) || f.stagger < 0.135 {
        return;
    }
    // The returning sandal takes the load before the shoulder levels out.
    let catch_weight = if leap { 0.0 } else { settle * (1.0 - release) };
    p.bank -= side * 0.21 * catch_weight;
    p.crouch += (if heavy { 0.096 } else { 0.057 }) * catch_weight;
    p.shift -= 0.047 * catch_weight;
    p.meta.action.bank -= side * 0.21 * catch_weight;
    p.meta.action.sink += 0.063 * catch_weight;
    // Seat the forward sole before the edge turns through the release.
    let step = pulse(phase, 0.042, 0.196, 0.715, 0.95);
    if f.contact.present && !f.riposte && !leap {
        // Carry a long cut with a passing step. Both soles settle before
        // the grip solve, leaving the arm lengths and blade scale untouched.
        let pass = clamp((f.contact.x / f.contact.size - 1.15) / 0.34);
        let advance = pass * pulse(phase, 0.245, 0.385, 0.55, 0.745);
        p.meta.action.shift += (if f.combo == 2.0 { 0.3 } else { 0.25 }) * advance;
        p.right += (if f.combo == 2.0 { 0.305 } else { 0.255 }) * advance;
        p.left += 0.14 * pass * step;
        p.heel += 0.057
            * pass
            * (f64::powi(arc((phase - 0.245) / 0.14), 2)
                + f64::powi(arc((phase - 0.55) / 0.195), 2));
    }
    if f.riposte && !leap {
        // Stay under the enemy's guard. The heel peels up while the hip
        // travels forward, then the extended rear knee folds on recovery.
        let reach = pulse(phase, 0.255, 0.42, 0.512, 0.726);
        let brake = pulse(phase, 0.41, 0.535, 0.59, 0.78);
        if p.meta.action.spine.present {
            p.meta.action.spine.belt = mix(
                p.meta.action.spine.belt,
                0.91,
                pulse(phase, 0.21, 0.35, 0.512, 0.726),
            );
            p.meta.action.spine.lumbar = mix(p.meta.action.spine.lumbar, 1.23, reach);
            p.meta.action.spine.chest = mix(p.meta.action.spine.chest, 1.37, reach);
        }
        // Keep the wrist behind the belt until the last two release frames.
        let draw = pulse(phase, 0.08, 0.21, 0.305, 0.41);
        p.meta.action.shift += 0.123 * reach - 0.068 * draw;
        p.meta.action.bank -= side * 0.23 * draw;
        p.meta.action.head_lag = -side * 0.27 * (reach - brake);
        p.meta.action.sink += 0.106 * reach;
        p.meta.action.pitch += 0.19 * reach;
        p.meta.action.twist += side * (0.42 * reach - 0.31 * brake - 0.28 * draw);
        p.meta.action.pelvis -= (if f.combo == 2.0 { -1.0 } else { 1.0 }) * 0.23 * reach;
        p.whip += 0.42 * brake - 0.29 * pulse(phase, 0.65, 0.78, 0.8, 0.91);
        p.left += 0.082 * step;
        if f.riposte_target.present {
            // Keep the mask behind the guard and let the steel span the gap.
            let close = clamp((1.43 - f.riposte_target.x) / 0.55);
            p.meta.action.intercept = f.riposte_target;
            let press = clamp((f.riposte_target.x - 1.08) / 0.29);
            p.meta.action.shift += (0.22 * press - 0.17 * close) * reach;
            // A distant intercept needs a short passing step. Lift the rear
            // sandal during travel and set its toe before the blade arrives.
            // Draw it back under the hips while the lead sole is still locked.
            p.right += 0.285 * press * pulse(phase, 0.28, 0.406, 0.53, 0.71);
            p.heel += 0.063
                * press
                * (f64::powi(arc((phase - 0.28) / 0.126), 2)
                    + f64::powi(arc((phase - 0.53) / 0.18), 2));
            p.meta.action.pitch -= 0.16 * close * reach;
            p.left += (0.08 * press - 0.156 * close) * step;
        }
    }
    if leap && p.meta.paving.is_none() && f.y < -1e-8 && f.cut > 0.0 {
        // Drive the lead knee over a folded shin. Keep both ankles relative
        // to the moving pelvis, including the held contact drawing.
        let flight = cut_flight_time(f.cut, heavy || f.riposte);
        let tuck = arc(flight / 0.255);
        let fly = pulse(flight, 0.0, 0.034, 0.184, 0.255);
        let curl = pulse(flight, 0.036, 0.134, 0.159, 0.244) * fly;
        if p.meta.action.spine.present {
            // Round the back over the knee after contact. Limit the gap
            // between the belt and shoulders while the hips turn underneath.
            p.meta.action.spine.belt = mix(p.meta.action.spine.belt, 0.37, curl);
            p.meta.action.spine.lumbar = mix(p.meta.action.spine.lumbar, 0.62, curl);
            p.meta.action.spine.chest = mix(p.meta.action.spine.chest, 0.91, curl);
        }
        let belt = positions[0] + p.meta.action.shift;
        p.heel += 0.096 * tuck + 0.04 * curl;
        p.toe += 0.175 * tuck + 0.048 * curl;
        p.right = mix(p.right, belt - 0.27 + 0.066 * curl, fly);
        p.left = mix(p.left, belt + 0.105 - 0.047 * curl, fly);
        p.right_pitch -= 0.83 * tuck;
        p.left_pitch -= 0.57 * tuck;
        p.stream = fly;
        p.wind += 0.56 * tuck;
        p.whip -= 0.91 * pulse(f.cut, 0.097, 0.16, 0.191, 0.254);
    } else if !leap || (f.cut > 0.0 && f.cut < 0.193) {
        // A full rear-leg reach would override the drop in the foot solver.
        // Leave some flex at the driving knee while the front leg absorbs it.
        let planted = if leap {
            1.0 - smooth((f.cut - 0.16) / 0.033)
        } else {
            1.0
        };
        p.meta.action.lunge =
            (if heavy { 0.23 } else { 0.42 }) * pulse(phase, 0.34, 0.415, 0.43, 0.54);
        p.meta.action.shift += (if f.combo == 2.0 { 0.017 } else { 0.042 }) * split;
        p.meta.action.sink += (if f.combo == 2.0 { 0.085 } else { 0.07 }) * split;
        let push = planted * pulse(phase, if leap { 0.316 } else { 0.211 }, 0.354, 0.482, 0.714);
        roll_heel(
            p,
            (if heavy {
                0.66
            } else {
                if f.combo == 2.0 {
                    0.8
                } else {
                    1.04
                }
            }) * push,
        );
        p.meta.action.sink += 0.036 * planted * pulse(phase, 0.412, 0.537, 0.57, 0.72);
        if !leap {
            p.left += (if f.combo == 2.0 {
                0.236
            } else {
                if f.riposte {
                    0.193
                } else {
                    0.205
                }
            }) * step;
            p.toe += 0.048
                * (f64::powi(arc((phase - 0.042) / 0.154), 2)
                    + f64::powi(arc((phase - 0.715) / 0.235), 2));
            // Spring off the front toe and brake on the back leg. Keep the
            // outgoing high/low guard available for the next linked draw.
            let catch_step = gather * (1.0 - smooth((f.cut - 0.293) / 0.055)) * (1.0 - release);
            p.toe += 0.034 * spring;
            p.left_pitch -= 0.42 * spring;
            p.meta.action.shift -= 0.069 * spring;
            p.meta.action.sink -= 0.045 * spring;
            p.shift -= 0.094 * catch_step;
            p.crouch += 0.035 * catch_step;
            p.lean -= 0.17 * catch_step;
            p.brake -= 0.44 * spring;
        }
    }
    if heavy && !f.riposte {
        // Pivot on the ball of the rear foot and carry the other knee
        // around the turn before folding into the jump.
        let pivot = pulse(phase, 0.128, 0.216, 0.271, 0.318);
        roll_heel(p, 0.81 * pivot);
        p.toe += 0.134 * pivot;
        p.left -= 0.15 * pivot;
        p.left_z -= 0.098 * pivot;
        p.left_pitch -= 0.69 * pivot;
    }
    if leap {
        // A grounded finisher plants during release. Keep that same mark
        // through the landing pose instead of restarting the step at .193.
        let grounded = p.meta.paving.is_some() && f.cut < 0.255;
        let plant = clamp(
            (phase - (if heavy { 0.264 } else { 0.18 })) / (if heavy { 0.066 } else { 0.15 }),
        );
        // Keep the last grounded target until the knee starts to rise.
        let support = if grounded {
            1.0
        } else {
            1.0 - smooth(f.cut / 0.034)
        };
        p.left += (if heavy { 0.234 } else { 0.164 }) * mix(wide, smooth(plant), support);
        p.toe += 0.048 * f64::powi(arc(plant), 2) * support;
        p.toe += 0.048 * f64::powi(arc((f.cut - 0.29) / 0.054), 2);
        catch_landing(p, roll);
        // A hurried clip can already be in guard at contact. Give the clip
        // and the underlying stance one seat height throughout the descent.
        let seat = pulse(f.cut, 0.155, 0.224, 0.315, 0.35);
        let depth = mix(0.104, 0.159, load);
        p.meta.action.seat = Seat {
            depth,
            weight: seat,
            present: true,
        };
        p.crouch = mix(p.crouch, depth, seat);
        // Move over the split stance before the leg reaches full extension.
        // Otherwise the IK reach limit seats the hips on the contact frame.
        let center = pulse(f.cut, 0.207, 0.247, 0.263, 0.3);
        let transfer = if heavy { 0.133 } else { 0.094 };
        p.meta.action.shift = mix(p.meta.action.shift, transfer - positions[0], center);
        p.shift = mix(p.shift, transfer, center);
        let bend = if heavy {
            0.58
        } else {
            if f.combo == 2.0 {
                0.54
            } else {
                0.24
            }
        };
        p.lean += bend * fold;
        p.look -= 0.072 * fold;
        p.meta.action.pitch += bend * fold;
        p.impact += land;
        if heavy {
            p.meta.action.landing = pulse(f.cut, 0.144, 0.19, 0.316, 0.35);
            p.meta.action.shift += 0.148 * land;
            p.meta.action.bank += 0.19 * land;
            p.bank += 0.19 * land;
            p.brake += 1.08 * land;
            p.shift += 0.148 * land;
            p.twist += 0.51 * land;
            p.blade -= 0.74 * land;
        }
    }
}

// Keep the ward hand open through a grounded turn. The back foot pivots
// while the free knee crosses, then the lead sole catches the spin.
fn bloom_spin(p: &mut Stance, t: f64, hit: f64, duration: f64) {
    let draw = smooth(t / 0.058);
    let turn = clamp((t - 0.058) / (hit - 0.058));
    let out = clamp((t - hit) / (duration - hit));
    let phase = 0.15 * draw + 0.27 * turn + 0.58 * out;
    let weight = draw * (1.0 - smooth((out - 0.61) / 0.39));
    hero_cut(p, motion::SPIN, phase, weight, 0.37, false);
    let pivot = pulse(t, 0.029, 0.074, hit, hit + 0.084);
    let lift = 0.049;
    let knee = f64::powi(arc((t - lift) / (hit - 1.0 / 60.0 - lift)), 2);
    let ward = pulse(t, 0.095, hit, hit + 0.039, duration);
    roll_heel(p, 0.86 * pivot);
    p.toe += 0.16 * knee;
    p.left -= 0.22 * knee;
    p.left_z -= 0.12 * knee;
    p.left_pitch -= 0.73 * knee;
    p.wind += 0.97 * pivot;
    p.open = ward;
    p.meta.action.palm = Palm {
        reach: ward,
        elevation: 0.46 + 0.25 * arc(out),
        present: true,
    };
    // Bloom opens against the spin. Drop onto the standing leg, then
    // unwind the belt while the palm and sword continue in opposite arcs.
    let values = follow_through(out, 0.0, 1.0);
    let compression = values.compression;
    let overshoot = values.overshoot;
    let recovery = values.recovery;
    p.meta.action.sink += 0.095 * pulse(t, hit - 0.045, hit, hit + 0.021, duration);
    p.meta.action.shift -= 0.067 * pivot - 0.092 * overshoot;
    p.meta.action.pelvis -= 0.42 * ward - 0.33 * overshoot;
    p.meta.action.twist += 0.28 * ward - 0.36 * recovery;
    p.meta.action.bank += 0.26 * compression - 0.27 * overshoot;
    p.whip += 0.55 * overshoot - 0.47 * recovery;
    p.meta.action.bank -= 0.31 * ward;
    p.meta.action.head_lag = 0.37 * pivot - 0.58 * ward;
}

fn cast_pose(p: &mut Stance, k: f64, mut t: f64) {
    let ultimate = k == fx::FURY as f64 || k == fx::FROST as f64 || k == fx::STORM as f64;
    let duration = spell_duration(k);
    if !active(duration) || t < 0.0 || t >= duration {
        return;
    }
    let hit = if k == fx::TIDE as f64 {
        0.075
    } else {
        if k == fx::BOLT as f64 {
            0.13
        } else {
            if ultimate {
                0.193
            } else {
                0.164
            }
        }
    };
    let tide = k == fx::TIDE as f64;
    let bolt = k == fx::BOLT as f64;
    t = cast_time(t, hit, duration);
    if k == fx::BLOOM as f64 {
        return bloom_spin(p, t, hit, duration);
    }
    let drive = smooth((t - hit + 0.061) / 0.048);
    let release = release_curve((t - hit + 2.0 / 60.0) * 30.0, 0.0);
    let flick = smooth((t - hit + 0.024) / 0.031);
    let settle = pulse(t, hit, hit + 0.054, hit + 0.071, duration);
    let active = pulse(
        t,
        0.0,
        f64::min(0.057, hit * 0.53),
        duration * 0.62,
        duration,
    );
    let lift = k == fx::STORM as f64 || k == fx::BOLT as f64;
    let frost = k == fx::FROST as f64;
    let moon = k == fx::FURY as f64;
    let sun = lift || moon;
    let launch = k == fx::TIDE as f64 || frost;
    let reach = if launch { 1.53 } else { 0.97 };
    // Key each spell's palm extension to its own release, including the
    // short tide cast. The off arm leads, reversing the sword-side twist.
    let gather = smooth(t / (hit - 2.0 / 60.0));
    let phase = 0.28 * gather + 0.21 * release + 0.51 * clamp((t - hit) / (duration - hit));
    play(p, motion::SPELL, phase, 0.76 * active);
    let coil = gather * (1.0 - release);
    let cast = release * (1.0 - smooth((phase - 0.56) / 0.32));
    p.meta.action.pelvis = 0.62 * coil - 0.48 * cast;
    p.meta.action.twist = -0.49 * coil + 0.59 * cast;
    p.meta.action.shift = -0.051 * coil + 0.072 * cast;
    p.meta.action.sink = 0.105 * coil - 0.04 * cast + 0.098 * settle;
    p.meta.action.lean = -0.13 * coil + (if launch { 0.28 } else { -0.12 }) * cast;
    p.meta.action.bank = -0.14 * coil + 0.18 * settle;
    p.meta.action.palm = Palm {
        reach: cast * active,
        elevation: (if lift {
            1.12
        } else {
            if moon {
                0.68
            } else {
                if frost {
                    -0.28
                } else {
                    0.05
                }
            }
        }),
        present: true,
    };
    {
        let amount = active;
        if amount > 0.0 {
            p.shift = mix(p.shift, -0.039 + 0.092 * drive, amount);
            p.lean = mix(
                p.lean,
                if lift {
                    -0.175 + 0.38 * release
                } else {
                    if launch {
                        0.09 + 0.35 * release
                    } else {
                        0.05
                    }
                },
                amount,
            );
            p.crouch = mix(
                p.crouch,
                if frost {
                    0.19 * release + 0.04
                } else {
                    if launch {
                        0.142
                    } else {
                        0.054
                    }
                },
                amount,
            );
            p.yaw = mix(p.yaw, -0.4, amount);
            p.pelvis = mix(p.pelvis, -0.19 + 0.39 * drive, amount);
            p.twist = mix(
                p.twist,
                -0.86 + (if moon { 1.97 } else { 1.82 }) * release,
                amount,
            );
            p.open = mix(p.open, release, amount);
            p.roll = mix(p.roll, 0.0, amount);
            p.toe = mix(p.toe, 0.0, amount);
            p.arm = mix(
                p.arm,
                mix(if sun { 1.32 } else { 0.87 }, -0.45, release),
                amount,
            );
            p.elbow = mix(p.elbow, 0.95 - 0.42 * release, amount);
            p.blade = mix(
                p.blade,
                mix(if sun { 1.85 } else { 1.29 }, -0.46, flick),
                amount,
            );
            p.sweep = mix(p.sweep, 0.28 - 0.45 * release, amount);
            p.off = mix(
                p.off,
                if lift {
                    1.32 + 0.28 * release
                } else {
                    mix(-0.23, reach, release)
                },
                amount,
            );
            p.bend = mix(
                p.bend,
                if lift || launch {
                    mix(1.42, if lift { 0.46 } else { 0.29 }, flick)
                } else {
                    1.54
                },
                amount,
            );
            p.look = mix(
                p.look,
                if sun { 0.33 * (1.0 - release) } else { 0.0 },
                amount,
            );
            p.wind = mix(p.wind, 0.93, amount);
            p.spread = mix(p.spread, 0.31, amount);
        }
    };
    p.crouch += settle
        * (if frost {
            0.024
        } else {
            if ultimate {
                0.095
            } else {
                0.059
            }
        });
    p.lean += settle * (if launch { 0.105 } else { 0.064 });
    p.off -= settle * (if lift { 0.47 } else { 0.18 });
    if tide || bolt {
        // Open Tide over the planted front knee. Bolt gathers under the
        // raised hand, then snaps across the lead thigh.
        let push = smooth((t - hit + 0.074) / 0.036);
        // Cast from the hip, then the far shoulder. The palm and the
        // counterbalancing sword stay wound until the final two drawings.
        let belt = pulse(t, hit - 0.068, hit - 0.039, hit - 0.03, hit);
        let ribs = pulse(t, hit - 0.047, hit - 0.021, hit - 0.014, hit);
        let shoulder = pulse(t, hit - 0.026, hit - 0.006, hit, hit + 0.039);
        let carry = pulse(t, hit, hit + 0.036, hit + 0.046, hit + 0.112);
        let values = follow_through(t, hit, duration);
        let compression = values.compression;
        let overshoot = values.overshoot;
        let recovery = values.recovery;
        p.meta.action.pelvis +=
            (if tide { 0.85 } else { 1.01 }) * belt - 0.21 * shoulder + 0.23 * carry;
        p.meta.action.twist +=
            (if tide { 1.03 } else { 0.92 }) * ribs + 0.36 * shoulder - 0.31 * settle;
        // Hold the hips back against the stepping foot. The palm stops
        // first, the shoulder carries through and the knees take the load.
        p.meta.action.coil = coil;
        p.meta.action.sink +=
            0.062 * belt + (if tide { 0.061 } else { 0.095 }) * coil + 0.058 * shoulder;
        p.meta.action.shift +=
            0.066 * belt - (if tide { 0.123 } else { 0.087 }) * coil - 0.043 * settle;
        p.meta.action.twist += -0.31 * coil + 0.19 * shoulder + 0.14 * carry;
        p.meta.action.bank +=
            (if tide { 0.29 } else { -0.38 }) * ribs + (if tide { 0.32 } else { -0.25 }) * carry;
        p.meta.action.head_lag = -0.21 * ribs + 0.17 * settle;
        let step = push * (1.0 - smooth((t - duration * 0.66) / (duration * 0.34)));
        let turn = push * (1.0 - smooth((t - hit) / (duration - hit)));
        // Return over the shoulder before blending back to middle guard.
        // This keeps both ends of the blend on the same side of the body.
        let draw = release * (1.0 - smooth((phase - 0.63) / 0.27));
        p.meta.action.counter_cut = CounterCut {
            draw,
            tide,
            weight: pulse(phase, 0.0, 0.21, 0.86, 1.0),
            present: true,
        };
        p.meta.action.spine = Spine {
            belt: (if tide {
                -0.24 * coil + 0.23 * cast
            } else {
                0.44 * coil + 0.51 * cast
            }),
            lumbar: (if tide {
                -0.41 * coil - 0.26 * cast
            } else {
                0.64 * coil + 0.8 * cast
            }),
            chest: (if tide {
                -0.65 * coil - 0.74 * cast - 0.31 * carry
            } else {
                0.86 * coil + 1.22 * cast + 0.27 * carry
            }),
            weight: coil + cast,
            present: true,
        };
        p.meta.action.shift += (if tide { 0.137 } else { 0.093 }) * turn;
        p.meta.action.sink += (if tide { 0.163 } else { 0.105 }) * cast + 0.034 * coil;
        p.meta.action.pitch =
            (if tide { -0.47 } else { 0.68 }) * coil + (if tide { -0.27 } else { 0.53 }) * cast;
        p.meta.action.pelvis -= 0.33 * turn;
        p.meta.action.twist += 0.24 * cast;
        // Tide arches away from the palm. Bolt folds under the raised arm.
        // Both brace against the cast before pulling the sword back to guard.
        let side = if tide { -1.0 } else { 1.0 };
        p.meta.action.shift += 0.042 * belt - 0.072 * compression + 0.054 * recovery;
        p.meta.action.sink += (if bolt { 0.104 } else { 0.072 }) * compression - 0.048 * overshoot;
        p.meta.action.pelvis += side * (0.28 * coil - 0.36 * compression + 0.21 * recovery);
        p.meta.action.twist += side * (0.36 * compression + 0.29 * overshoot - 0.31 * recovery);
        p.meta.action.spine.belt += 0.32 * belt + 0.23 * compression;
        p.meta.action.spine.lumbar += side * (0.24 * ribs - 0.23 * recovery);
        p.meta.action.spine.chest += side * (0.33 * overshoot - 0.25 * recovery);
        p.meta.action.spine.weight = f64::max(p.meta.action.spine.weight, 0.84 * overshoot);
        p.left += (if tide { 0.212 } else { 0.162 }) * step;
        p.toe += 0.048 * (arc(push) + arc((t - duration * 0.66) / (duration * 0.34)));
        roll_heel(p, (if tide { 0.59 } else { 0.47 }) * turn);
        p.brake = 1.05 * settle - 0.39 * coil;
        p.whip = 0.82 * settle - 0.29 * arc((t - hit - 0.074) / (duration - hit - 0.074));
    }
}

fn land_vault(p: &mut Stance, step: DashPhase) {
    catch_landing(p, step.roll);
    if active(step.settle) && !p.meta.sprint_origin.is_nan() {
        // Shorten the first recovery swing under the descending belt.
        // Preserve the toe pivot and full horizontal road travel.
        let gather = 0.64 * step.settle;
        p.heel = mix(p.heel, sandal_roll(-p.right_pitch).y, gather);
        p.toe = mix(p.toe, sandal_roll(-p.left_pitch).y, gather);
    }
    p.crouch = mix(p.crouch, 0.156, step.settle);
    p.lean = mix(p.lean, 0.46, step.fold);
    p.look -= 0.061 * step.fold;
    p.shift += 0.072 * step.settle;
    p.impact += step.settle;
    p.brake += 1.16 * step.settle;
}

fn dash(p: &mut Stance, t: f64, travel: f64) -> DashPhase {
    let pose = dash_phase(t);
    let drive = pose.drive;
    let brake = pose.brake;
    let hop = pose.hop;
    let recoil = pose.recoil;
    let plant = pose.plant;
    let flight = pose.flight;
    let whip = pose.whip;
    let fly = drive * (1.0 - brake);
    // Keep the tucked limbs and the rotation on the same clock.
    // Ground crossings still use the travel clock for both planted soles.
    let step = if t == travel {
        pose
    } else {
        dash_phase(travel)
    };
    let catch_step = step.brake * (1.0 - hop);
    let brace = brake * (1.0 - hop);
    let stab = smooth((t - 0.031) / 0.035);
    let tuck = smooth((t - 0.246) / 0.092);
    {
        let amount = pulse(t, 0.0, 0.029, RETURN_END - 0.065, RETURN_END);
        if amount > 0.0 {
            p.lean = mix(
                p.lean,
                0.31 + fly * 0.46 - 0.42 * brace + 0.31 * recoil,
                amount,
            );
            p.crouch = mix(
                p.crouch,
                0.115 - 0.036 * fly + 0.028 * brace + 0.033 * plant - 0.017 * recoil,
                amount,
            );
            p.arm = mix(
                p.arm,
                mix(-0.52, 1.19, stab) - 2.37 * tuck + 1.41 * hop,
                amount,
            );
            p.elbow = mix(p.elbow, 0.93 - 0.81 * fly + recoil * 0.61, amount);
            p.blade = mix(
                p.blade,
                mix(2.73, -0.05, stab) - 0.61 * brake + 1.68 * hop,
                amount,
            );
            p.sweep = mix(p.sweep, -0.81 + 1.23 * stab + 0.25 * brace, amount);
            p.off = mix(
                p.off,
                -0.42 - 0.81 * fly + brace * 1.43 + 1.05 * hop,
                amount,
            );
            p.bend = mix(p.bend, 0.83 + recoil * 0.68, amount);
            p.left = mix(
                p.left,
                0.19 - 0.095 * step.flight + 0.166 * catch_step - 0.15 * recoil,
                amount,
            );
            p.right = mix(
                p.right,
                -0.166 - 0.119 * step.flight - 0.071 * catch_step + 0.026 * recoil,
                amount,
            );
            p.heel = mix(p.heel, step.flight * 0.084 + recoil * 0.066, amount);
            p.toe = mix(p.toe, step.flight * 0.111 + recoil * 0.089, amount);
            p.left_pitch = mix(p.left_pitch, -0.44 * step.flight - 0.36 * recoil, amount);
            p.right_pitch = mix(p.right_pitch, -0.55 * step.flight - 0.41 * recoil, amount);
            p.shift = mix(p.shift, -0.06 + 0.102 * drive - 0.042 * brake, amount);
            p.pelvis = mix(p.pelvis, -0.21 + 0.45 * drive - 0.39 * tuck, amount);
            p.twist = mix(
                p.twist,
                0.68 - 1.34 * drive + 1.06 * tuck - 0.32 * plant,
                amount,
            );
            p.wind = mix(p.wind, 0.64 + 0.36 * fly - 0.91 * recoil, amount);
            p.roll = mix(p.roll, 0.04 * fly - 0.26 * recoil, amount);
            p.look = mix(p.look, 0.18 * fly, amount);
        }
    };
    // Stay square to the road as the feet switch direction.
    p.roll += 0.23 * recoil;
    p.brake = 1.14 * plant - 0.68 * recoil;
    p.impact = step.plant;
    catch_landing(p, step.skid_roll);
    land_vault(p, step);
    p.stream = flight;
    p.whip = whip - 0.72 * recoil;
    pose
}

pub(super) fn hero_stance(
    f: HeroFrame,
    time: f64,
    menu: bool,
    has_sampler: bool,
    vault_start: &mut f64,
) -> Stance {
    let mut p = ready();

    p.guard = if menu
        || (!f.run && !f.settle && !active(f.spell) && f.stagger >= 0.27 && f.victory.is_nan())
    {
        1.0
    } else {
        0.0
    };
    // Keep the idle weight transfer out of the held contact drawing.
    let idle_time = if !menu && active(time) && f.cut >= 0.0 && f.cut < 0.185 {
        time + cut_flight_time(f.cut, f.combo == 3.0 || f.riposte) - f.cut
    } else {
        time
    };
    {
        let guard = ready_guard(idle_time, menu);
        p.right = guard.right;
        p.left = guard.left;
        p.shift = guard.shift;
        p.crouch = guard.crouch;
        p.yaw = guard.yaw;
        p.pelvis = guard.pelvis;
        p.twist = guard.twist;
        p.bank = guard.bank;
        p.lean = guard.lean;
        p.look = guard.look;
        p.head_turn = guard.head_turn;
        p.wind = guard.wind;
        p.arm = guard.arm;
        p.elbow = guard.elbow;
        p.blade = guard.blade;
        p.sweep = guard.sweep;
        p.spread = guard.spread;
        p.off = guard.off;
        p.bend = guard.bend;
    };
    // The approach also lifts the stage root for ordinary passing cuts
    // (up to .028, or .11 for a finisher). Only an airborne target, dash
    // or launch should take the supporting foot off the causeway.
    // Preview carries the previous target until the swing tick. Recognize a
    // high approach by its lift above even the largest grounded skip.
    let preview = active(f.windup) && f.cut >= 0.255;
    let age = if preview {
        -0.125 * (1. - f.windup)
    } else {
        f.cut
    };
    let aerial = !menu
        && !f.riposte
        && !f.block
        && !active(f.spell)
        && f.stagger >= 0.135
        && f.dash < 0.
        && f.y < -1e-8
        && (-0.095..0.255).contains(&age)
        && (if preview || age < 0. {
            f.y < -0.11
        } else {
            f.attack_y < -0.93
        });
    if aerial {
        // Stage lift is a reach request. Keep the flight on the same
        // clock as the folded shin, even during impact checks.
        let flight = cut_flight_time(age, f.combo == 3.);
        // Scale shallow approaches down so a low bat remains in reach.
        let apex = if preview || age < 0. {
            (-f.y).min(0.39)
        } else {
            let edge = if f.combo == 2. {
                0.97
            } else if f.combo == 3. {
                0.5
            } else {
                0.66
            };
            (-f.attack_y - edge).clamp(0.08, 0.39)
        };
        p.meta.cut_height = Some(apex * cut_height(flight));
    }
    if menu || (!aerial && f.dash < 0. && f.stagger >= 0.135) {
        p.meta.paving = Some(fallback(f.y, 0.) / crate::stage::rise());
    }
    if menu {
        return p;
    }
    if active(p.guard) && active(f.threat) && !f.block && f.block_age.is_nan() && f.dash < 0.0 {
        let values = guard_coil(f.threat);
        let step = values.step;
        let load = values.load;
        let catch_blade = values.catch_blade;
        let roll = values.roll;
        let weight = smooth((f.cut - 0.31) / 0.16) * (1.0 - smooth(f.windup));
        p.right -= weight * 0.075 * step;
        p.heel += weight * 0.031 * arc(step);
        p.left_pitch -= weight * roll;
        p.toe += weight * (0.091 * f64::sin(roll) + 0.04 * (f64::cos(roll) - 1.0));
        p.left += weight * (0.091 * (1.0 - f64::cos(roll)) + 0.04 * f64::sin(roll));
        p.shift += weight * (0.067 * load - 0.019 * step + 0.022 * catch_blade);
        p.crouch += weight * (0.016 * step + 0.029 * load + 0.01 * catch_blade);
        p.pelvis -= weight * 0.12 * load;
        p.twist += weight * (0.22 * load - 0.12 * catch_blade);
        p.bank -= weight * (0.106 * load - 0.074 * catch_blade);
        p.lean += weight * (0.135 * load - 0.09 * catch_blade);
        p.look += weight * 0.04 * load;
        p.blade += weight * (-0.23 * step + 0.32 * load + 0.48 * catch_blade);
        p.guard_lift = weight * (0.035 * load + 0.145 * catch_blade);
        p.sweep -= weight * 0.28 * load;
    }
    if f.run && f.dash < 0. && !f.riposte {
        sprint(&mut p, f.stride, f.pace * 0.94);
        p.meta.sprint_origin = f.x;
    } else if f.dash < 0.0 && (f.riposte || f64::abs(f.y) < 1e-8) {
        // The jump ends at sin(PI), just shy of zero. Lock the soles
        // while the last horizontal follow-through finishes.
        p.meta.ground_travel = f.x;
    }
    if f.settle && f.dash < 0. {
        {
            p.arm = -0.05;
            p.elbow = 0.28;
            p.off = 0.05;
            p.bend = 0.31;
            p.blade = if f.stop_age.is_nan() {
                -0.61
            } else {
                mix(1.12, -0.61, smooth(f.stop_age / 0.38))
            };
            p.lean = 0.0;
            p.look = -0.14;
            p.right = -0.083;
            p.left = 0.096;
            p.crouch = 0.023;
        };
    }
    if f.dash < 0. && !f.stop_age.is_nan() {
        stop(&mut p, f.stop_age);
    }
    // Use the outgoing blade line as the base of the next windup.
    // Only an uninterrupted chain gets this carry through the waist.
    let chain = (f.combo == 1.0 || f.combo == 2.0)
        && f.cut >= 0.0
        && f.cut < 0.485
        && active(p.guard)
        && !f.block
        && f.dash < 0.0;
    let link = cut_link(
        if f.riposte {
            cut_flight_time(f.cut, true)
        } else {
            f.cut
        },
        f.windup,
    );
    if chain {
        let low = f.combo == 1.0;
        let carry = link.hold;
        p.link = (if low { -1.0 } else { 1.0 }) * carry;
        if low {
            {
                let amount = carry;
                if amount > 0.0 {
                    p.crouch = mix(p.crouch, 0.214, amount);
                    p.lean = mix(p.lean, 0.61, amount);
                    p.shift = mix(p.shift, 0.083, amount);
                    p.pelvis = mix(p.pelvis, 0.08, amount);
                    p.twist = mix(p.twist, 0.66, amount);
                    p.bank = mix(p.bank, 0.18, amount);
                    p.blade = mix(p.blade, -0.68, amount);
                    p.sweep = mix(p.sweep, 0.31, amount);
                }
            };
        } else {
            {
                let amount = carry;
                if amount > 0.0 {
                    p.crouch = mix(p.crouch, 0.119, amount);
                    p.lean = mix(p.lean, -0.09, amount);
                    p.shift = mix(p.shift, -0.043, amount);
                    p.pelvis = mix(p.pelvis, -0.24, amount);
                    p.twist = mix(p.twist, -0.43, amount);
                    p.bank = mix(p.bank, -0.17, amount);
                    p.blade = mix(p.blade, 1.93, amount);
                    p.sweep = mix(p.sweep, -0.23, amount);
                }
            };
        };
        // Keep moving through the interval after the clip has eased
        // out. Let the hips lead the next draw and the point trail it.
        let side = if low { 1. } else { -1. };
        let unwind = |delay: f64| carry * smooth((f.cut - 0.155 - delay) / 0.255);
        p.shift -= 0.047 * unwind(0.);
        p.crouch -= 0.039 * unwind(0.012);
        p.pelvis -= side * 0.24 * unwind(0.);
        p.twist -= side * 0.26 * unwind(0.036);
        p.lean -= side * 0.14 * unwind(0.025);
        p.blade += side * 0.35 * unwind(0.059);
    }
    if f.dash < 0. && f.stagger >= 0.135 && f.cut >= -0.125 && f.cut < 0.35 {
        strike(&mut p, f, if chain { link.release } else { 0.0 });
    }
    if f.combo == 3.0 && active(p.guard) && !active(f.windup) && !f.block && f.dash < 0.0 {
        // Once the lead foot is down, check the backward sway with the
        // rear heel. The knee stays soft under the low sword shoulder.
        let catch_step = pulse(f.cut, 0.313, 0.35, 0.378, 0.456);
        // Wait for the lead sole to return at .344 before unloading the
        // back foot. Lift again on the return so it never slides flat.
        let correction = clamp((f.cut - 0.344) / 0.051);
        let reset = clamp((f.cut - 0.405) / 0.075);
        let step = f64::powi(arc(correction), 2) + f64::powi(arc(reset), 2);
        p.right += 0.074 * smooth(correction) * (1.0 - smooth(reset));
        p.heel += 0.036 * step;
        roll_heel(&mut p, 0.47 * step);
        p.head_turn -= 0.16 * pulse(f.cut, 0.329, 0.38, 0.395, 0.472);
        p.shift -= 0.097 * catch_step;
        p.bank += 0.23 * catch_step;
        p.lean += 0.19 * catch_step;
        p.twist -= 0.26 * catch_step;
        p.crouch += 0.117 * pulse(f.cut, 0.315, 0.35, 0.39, 0.48);
        p.whip -= 0.43 * pulse(f.cut, 0.316, 0.376, 0.403, 0.48);
    }
    if f.dash < 0. && f.stagger >= 0.135 && active(f.windup) && !p.meta.action.present {
        // Play the same loaded pose on both sides of the tick that changes
        // the combo. Fading the joints for the entire windup can take the
        // opposite quaternion path halfway through the spinning cut.
        strike(
            &mut p,
            HeroFrame {
                combo: (f.combo % 3.0) + 1.0,
                cut: -0.125 * (1.0 - (if chain { link.load } else { f.windup })),
                attack_y: -0.6,
                ..f
            },
            0.0,
        );
    }
    // Bend before springing out of the draw, including a preview whose
    // target has not yet been committed by the simulation.
    if f.dash < 0.
        && !f.riposte
        && !f.block
        && !active(f.spell)
        && f.stagger >= 0.135
        && (-0.125..0.034).contains(&age)
    {
        // The preview still carries the outgoing attack's target. Start
        // gathering before its stage lift crosses the aerial threshold.
        let reach = if preview {
            0.38 + 0.62 * smooth((-fallback(f.y, 0.) - 0.025) / 0.085)
        } else {
            f64::from(f.attack_y < -0.93)
        };
        let load = pulse(age, -0.125, -0.088, -0.062, 0.006) * reach;
        let push = pulse(age, -0.067, -0.026, -0.016, 0.034) * reach;
        p.crouch += 0.102 * load;
        p.meta.action.sink += 0.102 * load;
        p.shift -= 0.033 * load;
        p.meta.action.shift -= 0.033 * load;
        roll_heel(&mut p, 0.48 * push);
    }
    if active(f.spell) && f.dash < 0.0 {
        cast_pose(&mut p, f.spell, f.cast);
        let counter_cut = p.meta.action.counter_cut;
        if counter_cut.present && !f.run {
            p.guard = 1.0 - counter_cut.weight;
        }
    }
    if f.block || (!f.block_age.is_nan() && active(p.guard) && !p.meta.action.present) {
        let age = fallback(f.block_age, 0.046);
        let values = parry_phase(age);
        let phase = values.phase;
        let shock = values.shock;
        let load = values.load;
        let answer = values.answer;
        p.brake = shock - 0.66 * answer;
        p.wind += 0.79 * load;
        play(
            &mut p,
            motion::GUARD,
            phase,
            pulse(phase, 0.0, 0.055, 0.79, 1.0),
        );
        p.meta.action.bank = 0.21 * shock - 0.26 * load + 0.25 * answer;
        p.meta.action.twist = 0.26 * shock + 0.19 * load - 0.65 * answer;
        p.meta.action.pitch = -0.22 * load + 0.43 * answer;
        p.meta.action.lag = 0.16 * load - 0.18 * answer;
        // Take the impact over the rear leg, behind the crossing of the blades.
        let yield_step = if f.contact.overhead { 0.0 } else { 0.073 };
        p.meta.action.shift =
            -0.029 * load + 0.084 * answer - yield_step * (fallback(f.contact.weight, 0.0));
        p.meta.action.sink = 0.19 * (fallback(f.contact.weight, 0.0)) + 0.043 * load;
        p.left += 0.106 * answer;
        roll_heel(&mut p, 0.43 * answer);
        p.whip = 0.64 * answer - 0.24 * shock;
        p.meta.action.lunge = pulse(phase, 0.54, 0.65, 0.66, 0.75);
    }
    if f.dash >= 0.0 {
        if has_sampler && f.dash >= RETURN_START {
            *vault_start = time - f.dash;
        }
        // Pin the supporting sole through takeoff, the far brake, and
        // the final catch. The stage supplies the height between plants.
        p.meta.paving = Some(0.);
        let cut = fallback(f.dash_cut, f.dash);
        let values = dash(&mut p, cut, f.dash);
        let hop = values.hop;
        let coil = values.coil;
        let recoil = values.recoil;
        let vault = hop > 0.0 && hop < 1.0;
        play(
            &mut p,
            motion::DASH,
            dash_clip_phase(cut),
            pulse(cut, 0.0, 0.047, 0.283, 0.477),
        );
        let launch = pulse(f.dash, 0.009, 0.05, 0.056, 0.091);
        p.meta.action.vault = vault;
        let extension = arc((p.meta.action.phase - 0.29) / 0.17);
        p.meta.action.spine = Spine {
            belt: 0.74 + 0.085 * extension,
            lumbar: 0.91 + 0.09 * extension,
            chest: 1.04 + 0.07 * extension,
            weight: pulse(p.meta.action.phase, 0.17, 0.29, 0.635, 0.68),
            present: true,
        };
        let push = pulse(cut, 0.012, 0.028, 0.033, 0.052);
        let ribs = pulse(cut, 0.024, 0.041, 0.044, 0.056);
        let release = pulse(cut, 0.039, 0.053, 0.056, 0.097);
        let carry = pulse(cut, 0.056, 0.097, 0.112, 0.181);
        p.meta.action.spine.chest += 0.082 * carry;
        p.meta.action.spine.belt -= 0.12 * carry;
        p.meta.action.coil = coil;
        p.meta.action.sink += 0.132 * coil;
        p.meta.action.shift -= 0.061 * coil;
        p.meta.action.lean += 0.24 * coil;
        p.meta.action.twist -= 0.29 * coil;
        p.meta.action.pelvis += 0.28 * push - 0.23 * release;
        p.meta.action.twist += 0.32 * p.meta.action.spine.weight + 0.34 * ribs + 0.28 * carry;
        p.meta.action.bank -= 0.19 * release + 0.23 * carry;
        p.meta.action.head_lag = -0.26 * ribs + 0.19 * carry;
        p.meta.action.extend -= 0.35 * push;
        p.whip += 0.62 * carry;
        // Keep the mask and sword low through the skid. The lead foot
        // arrests the hips while the shoulder continues past the knee.
        let skid = pulse(p.meta.action.phase, 0.46, 0.58, 0.635, 0.68);
        // The blade may be checked mid-pass. Seat the hips on the actual
        // road clock, then push off into the return vault.
        let load_knee = pulse(f.dash, LANDING, 0.278, RETURN_START, 0.335);
        p.meta.action.center = pulse(f.dash, 0.204, 0.241, 0.291, 0.327);
        p.meta.action.seat = Seat {
            depth: 0.132 + 0.072 * load_knee,
            weight: pulse(f.dash, 0.201, 0.242, RETURN_START, 0.342),
            present: true,
        };
        let values = follow_through(p.meta.action.phase, 0.58, 0.68);
        let compression = values.compression;
        let overshoot = values.overshoot;
        let recovery = values.recovery;
        p.meta.action.spine.chest += 0.16 * overshoot - 0.09 * skid + 0.14 * load_knee;
        p.meta.action.spine.lumbar -= 0.22 * recovery;
        p.meta.action.spine.belt -= 0.36 * compression + 0.29 * overshoot;
        p.meta.action.shift += 0.092 * skid - 0.078 * compression + 0.036 * overshoot;
        p.meta.action.sink += 0.079 * skid + 0.083 * compression - 0.055 * recovery;
        p.meta.action.pelvis += 0.27 * push - 0.36 * compression + 0.24 * recovery;
        p.meta.action.twist += 0.31 * overshoot - 0.29 * recovery;
        p.meta.action.pelvis -= 0.23 * skid;
        p.meta.action.twist += 0.34 * skid;
        if vault {
            p.meta.action.clearance = f64::max(0.0, -f.y);
        }
        roll_heel(&mut p, 0.78 * launch);
        p.meta.action.lunge = 0.26 * pulse(p.meta.action.phase, 0.47, 0.56, 0.575, 0.614);
        p.meta.action.pitch = 0.23 * pulse(p.meta.action.phase, 0.02, 0.14, 0.46, 0.61);
        p.meta.action.lag = 0.24 * p.stream;
        if !f.counter_age.is_nan() {
            // A second lash can start mid-pass. Wind under the travelling
            // shoulder, lead with the hip and re-extend into the return hit.
            let age = f.counter_age;
            let load = pulse(age, -0.089, -0.056, -0.049, -0.009);
            let drive = pulse(age, -0.061, -0.031, -0.02, 0.026);
            let ribs = pulse(age, -0.038, -0.012, 0.018, 0.083);
            let follow = pulse(age, 0.06, 0.092, 0.104, 0.156);
            p.meta.action.pelvis += -0.45 * load + 0.7 * drive - 0.18 * follow;
            p.meta.action.twist += -0.42 * load + 0.27 * ribs + 0.35 * follow;
            p.meta.action.head_lag = -0.23 * ribs + 0.15 * follow;
            p.meta.action.draw = pulse(age, -0.067, -0.031, -0.024, 0.0);
            p.meta.action.bank += 0.19 * follow;
            p.meta.action.pitch += 0.14 * drive;
            p.whip += 0.61 * follow;
        }
        if f.low_pass {
            // Pass below the visor. Unfold the trailing leg close to the
            // paving and leave the airborne return on its own arc.
            let skim = pulse(f.dash, 0.062, 0.11, 0.19, 0.232);
            p.heel -= 0.055 * skim;
            p.toe -= 0.067 * skim;
            p.crouch += 0.036 * skim;
            p.meta.action.pitch += 0.12 * skim;
            p.meta.action.lag -= 0.14 * skim;
        }
        if !f.evade_at.is_nan() {
            // Slip under the incoming edge, then gather the rear ankle
            // beneath the belt as the lead knee crosses the chest.
            let evade = smooth((f.dash - f.evade_at) / 0.033);
            let slip = evade * pulse(f.dash, 0.056, 0.102, 0.187, 0.239);
            let fold = evade * recoil;
            p.meta.action.spine.chest += 0.14 * slip;
            p.meta.action.bank -= 0.36 * slip;
            p.right += 0.049 * slip + 0.026 * fold;
            p.left -= 0.041 * slip;
            p.right_pitch -= 0.19 * fold;
            p.left_z -= 0.036 * fold;
            p.lean += 0.14 * fold;
            p.look -= 0.17 * fold;
            p.whip -= 0.38 * fold;
        }
        p.meta.action.bank -= 0.14 * pulse(p.meta.action.phase, 0.47, 0.58, 0.61, 0.72);
        // A new cast can arrive before the return hop finishes. Release
        // the support hand on its own clock without replacing the dash's
        // sword, travel or leg targets with the grounded casting stance.
        if active(f.spell) && f.cast < f.dash {
            let mut cast = ready();
            cast_pose(&mut cast, f.spell, f.cast);
            let palm = cast.meta.action.palm;
            if active(palm.reach) {
                p.meta.action.palm = palm;
                p.meta.action.twist += 0.32 * palm.reach;
                p.meta.action.bank += (if f.spell == fx::BOLT as f64 {
                    -0.21
                } else {
                    0.24
                }) * palm.reach;
                p.open = cast.open;
                p.whip += cast.whip * palm.reach;
            }
        }
        p.meta.ground_travel = dash_foot_travel(f.dash, f.x);
    } else if has_sampler {
        let start = *vault_start;
        if !start.is_nan() {
            let age = time - start;
            if !(0.5 - 1e-7..RETURN_END + 0.165).contains(&age)
                || p.meta.action.present
                || f.stagger < 0.27
                || active(f.spell)
            {
                *vault_start = f64::NAN;
            } else {
                land_vault(&mut p, dash_phase(age));
            }
        }
    }
    if !f.victory.is_nan() && f.dash < 0.0 {
        // Recover into a high guard, clear the edge and turn the blade down
        // as the last of the keeper's light returns to the mask.
        let age = f.victory;
        let lift = smooth((age - 0.227) / 0.28);
        let sweep = smooth((age - 0.535) / 0.152);
        let step = smooth((age - 0.38) / 0.29);
        {
            let amount = pulse(age, 0.174, 0.311, 0.85, 0.979);
            if amount > 0.0 {
                p.yaw = mix(p.yaw, -0.31 - 0.52 * lift + 0.25 * sweep, amount);
                p.lean = mix(p.lean, 0.32 - 0.33 * lift + 0.17 * sweep, amount);
                p.blade = mix(p.blade, -0.69 + 2.73 * lift - 2.93 * sweep, amount);
                p.arm = mix(p.arm, 0.48 + 1.28 * lift - 1.63 * sweep, amount);
                p.elbow = mix(p.elbow, 0.33 + 0.44 * lift - 0.47 * sweep, amount);
                p.twist = mix(p.twist, 0.54 * lift - 0.81 * sweep, amount);
                p.right = mix(p.right, -0.2 + 0.11 * step, amount);
                p.heel = mix(p.heel, 0.14 * arc((age - 0.37) / 0.31), amount);
                p.left = mix(p.left, 0.17, amount);
                p.wind = mix(p.wind, 0.36 + 0.51 * arc((age - 0.47) / 0.36), amount);
                p.off = mix(p.off, 0.58 - 0.71 * lift + 0.44 * sweep, amount);
                p.look = mix(p.look, 0.19 - 0.12 * lift - 0.18 * sweep, amount);
            }
        };
    }
    if f.stagger < 0.27 && !f.block {
        let values = hit_phase(f.stagger);
        let recoil = values.recoil;
        let lag = values.lag;
        let catch_step = values.catch_step;
        let reset = values.reset;
        let settle = values.settle;
        let flight = values.flight;
        let fold = values.fold;
        let overhead = f.hit_move == attack::SLAM as f64 || f.hit_move == attack::WALL as f64;
        let low = f.hit_move == attack::POUNCE as f64 || f.hit_move == attack::HOWL as f64;
        let side = if low { -1.0 } else { 1.0 };
        // A descending blow folds the chest. A body check drives the near
        // shoulder back, leaving the sword behind as the lead knee buckles.
        p.lean += (if overhead {
            0.74
        } else {
            if low {
                -0.53
            } else {
                -0.97
            }
        }) * recoil
            + 0.31 * catch_step;
        p.look += (if overhead { -0.31 } else { 0.32 }) * lag - 0.16 * reset;
        p.twist += side * (-0.84 * recoil + 0.32 * reset);
        p.bank += side * (0.21 * recoil + 0.31 * lag - 0.23 * reset);
        p.pelvis += side * (0.32 * recoil - 0.17 * catch_step);
        p.crouch +=
            0.046 * recoil + (if overhead { 0.23 } else { 0.156 }) * catch_step + 0.072 * settle;
        p.shift += 0.089 * catch_step - 0.11 * recoil - 0.054 * settle;
        p.spread += 0.32 * recoil;
        p.right -= 0.065 * f64::powi(arc((f.stagger - 0.006) / 0.145), 2);
        p.heel += (if low { 0.107 } else { 0.04 }) * lag;
        p.right_pitch -= (if low { 0.65 } else { 0.32 }) * lag;
        p.brake = recoil - 0.62 * reset;
        p.whip = side * (-0.58 * lag + 0.79 * reset - 0.33 * settle);
        p.arm -= 0.94 * lag;
        p.blade += 0.42 * recoil - 1.02 * lag + 0.54 * reset;
        p.off -= 0.79 * recoil;
        let launched = f.y < 0.0
            || f.hit_move == attack::RUSH as f64
            || f.hit_move == attack::FEINT as f64
            || f.hit_move == attack::POUNCE as f64;
        if launched && active(flight) {
            if f.y >= 0.0 {
                p.lift += 0.146 * flight;
            }
            air_recoil(&mut p, flight, fold, true);
        }
        p.guard = f64::max(p.guard, smooth((f.stagger - 0.115) / 0.094));
    }
    if f.stagger < 0.135 || (fallback(f.victory, 0.0)) > 0.174 {
        p.meta.action = Default::default();
    }

    if p.meta.action.present
        && f.contact.present
        && (sword_action(p.meta.action).present || p.meta.action.clip == motion::GUARD)
    {
        p.meta.action.intercept = f.contact;
    }
    p
}
