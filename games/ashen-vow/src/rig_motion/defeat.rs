use super::*;

// The point socket is inside the striking surface of clubs and bells.
pub(super) fn defeat_rim(keeper: f64) -> f64 {
    if keeper == 0.0 {
        0.04
    } else {
        if keeper == 5.0 {
            0.088
        } else {
            0.009
        }
    }
}

/// Bodies that end flat on the road. Their knees never take the weight.
fn sprawls(m: Mark) -> bool {
    if m.target == -6. {
        !matches!(m.keeper as i32, 2 | 5 | 7)
    } else {
        !matches!(m.target as i32, -2 | -3)
    }
}

pub(super) fn defeat_stance(m: Mark, base: Stance, t: f64, rising: bool, reduced: bool) -> Defeat {
    if t < m.start {
        return Defeat::default();
    }
    let pose = m.pose;
    // Keep the live sockets and constraints throughout the contact hold.
    if t == m.start {
        return Defeat {
            p: base,
            x: pose.x,
            y: pose.y,
            flash: 1.0,
            dissolve: 0.0,
        };
    }
    let seconds = t - m.start;
    let boss = m.target == -6.0;
    let lord = boss && m.keeper == 2.0;
    let oni = boss && (fallback(m.keeper, 0.0)) == 0.0;
    let ogre = m.target == -4.0;
    let imp = m.target == -1.0;
    let wolf = m.target == -2.0;
    let bat = m.target == -3.0;
    let duration = if boss {
        0.948
    } else {
        0.81 + 0.052 * (m.id % 3.0)
    };
    let age = clamp(seconds / duration);
    let cause = fallback(m.cause, m.kind);
    let side = if rising || cause == fx::TIDE as f64 || cause == fx::RIPOSTE as f64 {
        1.0
    } else {
        -1.0
    };
    let strength = if reduced { 0.52 } else { 1.0 };
    let force = if cause == fx::BOLT as f64 {
        0.45
    } else {
        if cause == fx::DASH as f64 || signature_impact(m) {
            1.32
        } else {
            1.0
        }
    };
    let shock = strength * (1.0 - smooth((seconds - 0.048) / 0.115));
    let lag = strength * pulse(seconds, 0.018, 0.063, 0.076, 0.175);
    let floor = fallback(pose.depth, 0.0);
    let mut p = Stance {
        meta: Meta::default(),
        ..base
    };
    // Each body has one destination pose. Release the interrupted action
    // on the same clock as the stance, without replaying a live hit reaction.
    let enter = smooth(seconds / (if boss || ogre { 0.112 } else { 0.09 }));
    let interrupted = base.meta.action;
    if interrupted.present && enter < 1.0 {
        p.meta.action = Action {
            weight: interrupted.weight * (1.0 - enter),
            ..interrupted
        };
    }
    let limp = !reduced && sprawls(m);
    let mut target;
    let travel;
    let land;
    let settled_at;
    if wolf {
        // The paws skid together. wolfGait folds the front elbows first,
        // then the hocks, keeping the muzzle just above the paving.
        let pounce = base.meta.pounce;
        if pounce.present && enter < 1.0 {
            let gather = pounce.gather;
            let land = pounce.land;
            let pitch = pounce.pitch;
            let leap = pounce.leap;
            let style = pounce.style;
            let fade = 1.0 - enter;
            p.meta.pounce = Pounce {
                gather: gather * fade,
                land: land * fade,
                pitch: pitch * fade,
                leap: leap * fade,
                style: style * fade,
                present: true,
            };
        }
        let skid = smooth(seconds / 0.292);
        let chest = smooth((seconds - 0.066) / 0.151);
        settled_at = 0.306;
        let rest = smooth((seconds - 0.146) / (settled_at - 0.146));
        travel = 0.42 * (0.56 * (1.0 - f64::powi(1.0 - skid, 3)) + 0.44 * skid);
        land = smooth(seconds / 0.157);
        target = Stance {
            yaw: -0.35 + 0.09 * side * shock,
            lean: -0.14 * shock + 0.28 * chest - 0.1 * rest,
            head_turn: 0.2 * side * lag,
            twist: -0.11 * side * shock,
            look: 0.13 * side * lag - 0.39 * rest,
            shift: -0.038 * shock,
            crouch: 0.089 + 0.051 * chest + 0.019 * rest,
            lift: 0.003 * (1.0 - rest),
            ..ready()
        };
    } else if bat {
        // The stage folds the wings over the first 200 ms. Stall high,
        // pitch into the descent, then flatten out before the breast lands.
        let dive = smooth((seconds - 0.039) / 0.144);
        let catch_air = smooth((seconds - 0.194) / 0.123);
        settled_at = 0.357;
        let settle = smooth((seconds - 0.27) / (settled_at - 0.27));
        travel = 0.3 * smooth((seconds - 0.017) / 0.311);
        land = f64::powf(smooth((seconds - 0.049) / 0.272), 1.65);
        target = Stance {
            yaw: base.yaw + 0.1 * side * lag,
            bank: 0.14 * side * lag,
            lean: 0.36 + 1.32 * dive - 0.24 * catch_air,
            look: -0.26 * dive - 0.14 * settle,
            twist: 0.0,
            crouch: 0.12 + 0.062 * catch_air + 0.027 * settle,
            right: -0.18 + 0.285 * catch_air,
            left: -0.135 + 0.21 * catch_air,
            heel: 0.075 * (1.0 - catch_air),
            toe: 0.093 * (1.0 - catch_air),
            right_pitch: -0.65 * (1.0 - catch_air),
            left_pitch: -0.71 * (1.0 - catch_air),
            ..ready()
        };
    } else {
        // A short retreat, then weight on the rear knee. The shoulders
        // continue after the knee stops and the head is the last to settle.
        let down = if lord {
            0.381
        } else {
            if boss {
                0.334
            } else {
                if ogre {
                    0.266
                } else {
                    0.219
                }
            }
        };
        let step = smooth((seconds - 0.016) / (down * 0.5));
        let drop = smooth((seconds - down * 0.47) / (down * 0.53));
        let sag = smooth((seconds - down * 0.84) / (if lord { 0.192 } else { 0.132 }));
        settled_at = down + (if lord { 0.18 } else { 0.127 });
        let bow = smooth((seconds - down) / (settled_at - down));
        let plant = smooth((seconds - 0.06) / (down * 0.62));
        // The stage releases the Oni's club separately. Follow it down,
        // then let the empty hand sink beside the knee.
        let release = if oni {
            smooth((seconds - 0.228) / 0.109)
        } else {
            0.0
        };
        let both = imp || ogre;
        let stride = if imp {
            0.29
        } else {
            if boss {
                0.117
            } else {
                0.166
            }
        };
        let lift = f64::powi(arc(step), 2);
        // Roll around the toes. Ogre sandals and armoured boots project
        // farther from the ankle than the imp's narrow foot.
        let boot = if ogre {
            0.176
        } else {
            if oni {
                0.154
            } else {
                if lord || m.target == -8.0 {
                    0.141
                } else {
                    0.119
                }
            }
        };
        let tuck = boot * f64::sin(0.94 * drop) + 0.04 * (f64::cos(0.94 * drop) - 1.0);
        travel = stride * (0.34 * smooth(seconds / 0.09) + 0.66 * step);
        land = smooth(seconds / (down * 0.78));
        target = Stance {
            yaw: (if lord {
                -0.38
            } else {
                if oni {
                    -0.53
                } else {
                    -0.35
                }
            }),
            twist: side * 0.17 * shock - 0.08 * sag,
            bank: side * 0.089 * lag + (if imp { 0.03 } else { 0.086 }) * sag,
            lean: -0.38 * shock
                + 0.17 * drop
                + (if imp {
                    1.56
                } else {
                    if lord {
                        0.31
                    } else {
                        0.49
                    }
                }) * sag,
            look: 0.12 * lag - (if imp { 0.42 } else { 0.62 }) * bow,
            shift: -0.041 * shock + (if imp { 0.075 } else { 0.02 }) * drop,
            crouch: 0.055 + 0.047 * step,
            right: -0.128 - 0.076 * step,
            left: 0.139 + (if both { -0.217 * drop } else { 0.112 * step }),
            right_z: 0.037,
            left_z: -0.036,
            heel: 0.062 * lift + tuck,
            toe: (if both { tuck } else { 0.0 }),
            right_pitch: -0.32 * lift - 0.94 * drop,
            left_pitch: (if both { -0.94 * drop } else { 0.0 }),
            arm: (if imp {
                -0.22 * lag + 0.42 * sag
            } else {
                0.42 + 0.32 * plant - 0.55 * release
            }),
            elbow: (if imp { 0.36 + 0.57 * sag } else { 0.65 }),
            blade: (if imp {
                -0.52 + 0.31 * drop
            } else {
                0.22 - 0.94 * plant
            }),
            sweep: 0.0,
            off: 0.12 + 0.17 * lag + (if imp { 0.34 } else { 0.04 }) * sag,
            bend: 0.41
                + (if imp { 0.48 } else { 0.17 }) * sag
                + (if boss && m.keeper == 7.0 {
                    0.82 * drop
                } else {
                    0.0
                }),
            spread: (if imp { 0.22 } else { 0.25 }),
            wind: 0.39 * shock + 0.16 * drop * (1.0 - bow),
            ..ready()
        };
        if limp {
            // The hips give way first, the arms trail and drop last.
            let fling = smooth(seconds / 0.16);
            let slack = smooth((seconds - settled_at) / 0.16);
            let heavy = boss || ogre;
            target = Stance {
                lean: -0.42 * shock - 0.16 * fling + 0.1 * slack,
                look: 0.34 * lag - 0.26 * fling * (1.0 - slack),
                crouch: if imp { 0.14 * (1.0 - slack) } else { 0.04 },
                shift: -0.05 * shock,
                right: -0.12 - 0.05 * fling,
                left: 0.17 + 0.05 * slack,
                heel: 0.03 * fling,
                toe: 0.05 * fling,
                right_pitch: -0.24 * fling,
                left_pitch: 0.2 * fling,
                arm: if heavy { 0.5 } else { 0.9 * fling - 0.4 * slack },
                elbow: 0.42 + 0.2 * lag,
                blade: -0.2,
                off: 0.3 + 1.05 * fling - 0.45 * slack,
                bend: 0.34 + 0.2 * (1.0 - slack),
                spread: 0.42,
                ..target
            };
        }
        p.meta.kneel = Kneel {
            weight: if limp { 0.0 } else { drop },
            both,
            present: true,
        };
        if (boss || ogre) && !limp {
            p.meta.strike = Strike {
                plant: plant * (1.0 - release),
                drop: 0.0,
                altitude: 0.0,
                retreat: 0.0,
                defeat: true,
                present: true,
            };
        }
    }
    {
        let amount = enter;
        if amount > 0.0 {
            p.crouch = mix(p.crouch, ready().crouch, amount);
            p.lean = mix(p.lean, ready().lean, amount);
            p.yaw = mix(p.yaw, ready().yaw, amount);
            p.twist = mix(p.twist, ready().twist, amount);
            p.bank = mix(p.bank, ready().bank, amount);
            p.look = mix(p.look, ready().look, amount);
            p.head_turn = mix(p.head_turn, ready().head_turn, amount);
            p.right = mix(p.right, ready().right, amount);
            p.left = mix(p.left, ready().left, amount);
            p.heel = mix(p.heel, ready().heel, amount);
            p.toe = mix(p.toe, ready().toe, amount);
            p.right_pitch = mix(p.right_pitch, ready().right_pitch, amount);
            p.left_pitch = mix(p.left_pitch, ready().left_pitch, amount);
            p.right_z = mix(p.right_z, ready().right_z, amount);
            p.left_z = mix(p.left_z, ready().left_z, amount);
            p.arm = mix(p.arm, ready().arm, amount);
            p.elbow = mix(p.elbow, ready().elbow, amount);
            p.blade = mix(p.blade, ready().blade, amount);
            p.sweep = mix(p.sweep, ready().sweep, amount);
            p.off = mix(p.off, ready().off, amount);
            p.bend = mix(p.bend, ready().bend, amount);
            p.roll = mix(p.roll, ready().roll, amount);
            p.lift = mix(p.lift, ready().lift, amount);
            p.knockback = mix(p.knockback, ready().knockback, amount);
            p.wind = mix(p.wind, ready().wind, amount);
            p.spread = mix(p.spread, ready().spread, amount);
            p.shift = mix(p.shift, ready().shift, amount);
            p.sway = mix(p.sway, ready().sway, amount);
            p.shoulder = mix(p.shoulder, ready().shoulder, amount);
            p.open = mix(p.open, ready().open, amount);
            p.tilt = mix(p.tilt, ready().tilt, amount);
            p.counter = mix(p.counter, ready().counter, amount);
            p.guard = mix(p.guard, ready().guard, amount);
            p.guard_lift = mix(p.guard_lift, ready().guard_lift, amount);
            p.link = mix(p.link, ready().link, amount);
            p.impact = mix(p.impact, ready().impact, amount);
            p.pelvis = mix(p.pelvis, ready().pelvis, amount);
            p.stream = mix(p.stream, ready().stream, amount);
            p.brake = mix(p.brake, ready().brake, amount);
            p.whip = mix(p.whip, ready().whip, amount);
            p.crouch = mix(p.crouch, target.crouch, amount);
            p.lean = mix(p.lean, target.lean, amount);
            p.yaw = mix(p.yaw, target.yaw, amount);
            p.twist = mix(p.twist, target.twist, amount);
            p.bank = mix(p.bank, target.bank, amount);
            p.look = mix(p.look, target.look, amount);
            p.head_turn = mix(p.head_turn, target.head_turn, amount);
            p.right = mix(p.right, target.right, amount);
            p.left = mix(p.left, target.left, amount);
            p.heel = mix(p.heel, target.heel, amount);
            p.toe = mix(p.toe, target.toe, amount);
            p.right_pitch = mix(p.right_pitch, target.right_pitch, amount);
            p.left_pitch = mix(p.left_pitch, target.left_pitch, amount);
            p.right_z = mix(p.right_z, target.right_z, amount);
            p.left_z = mix(p.left_z, target.left_z, amount);
            p.arm = mix(p.arm, target.arm, amount);
            p.elbow = mix(p.elbow, target.elbow, amount);
            p.blade = mix(p.blade, target.blade, amount);
            p.sweep = mix(p.sweep, target.sweep, amount);
            p.off = mix(p.off, target.off, amount);
            p.bend = mix(p.bend, target.bend, amount);
            p.roll = mix(p.roll, target.roll, amount);
            p.lift = mix(p.lift, target.lift, amount);
            p.knockback = mix(p.knockback, target.knockback, amount);
            p.wind = mix(p.wind, target.wind, amount);
            p.spread = mix(p.spread, target.spread, amount);
            p.shift = mix(p.shift, target.shift, amount);
            p.sway = mix(p.sway, target.sway, amount);
            p.shoulder = mix(p.shoulder, target.shoulder, amount);
            p.open = mix(p.open, target.open, amount);
            p.tilt = mix(p.tilt, target.tilt, amount);
            p.counter = mix(p.counter, target.counter, amount);
            p.guard = mix(p.guard, target.guard, amount);
            p.guard_lift = mix(p.guard_lift, target.guard_lift, amount);
            p.link = mix(p.link, target.link, amount);
            p.impact = mix(p.impact, target.impact, amount);
            p.pelvis = mix(p.pelvis, target.pelvis, amount);
            p.stream = mix(p.stream, target.stream, amount);
            p.brake = mix(p.brake, target.brake, amount);
            p.whip = mix(p.whip, target.whip, amount);
        }
    };
    let x = pose.x + pose.size * travel * strength * force;
    let y = mix(f64::min(floor, pose.y), floor, land);
    // Collapse keys use seconds, while the ash effect uses a seeded
    // lifetime. Reserve a grounded hold even on the shortest lifetime.
    let ash_start = if lord {
        0.66
    } else {
        if boss {
            0.59
        } else {
            if ogre {
                0.52
            } else {
                0.46
            }
        }
    };
    let fade_start = f64::max(
        ash_start,
        (settled_at + (if boss { 0.11 } else { 0.05 })) / duration,
    );
    let dissolve = smooth((age - fade_start) / ((if boss { 0.92 } else { 0.78 }) - fade_start));
    Defeat {
        p,
        x,
        y,
        flash: clamp(1.0 - age * 12.0),
        dissolve,
    }
}
