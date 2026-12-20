use super::*;

const HEAVY_RELEASE: f64 = 3.0 / 60.0;
const ONI_SEAT: f64 = 4.0 / 60.0;
const ONI_RELEASE: f64 = ONI_SEAT + 3.0 / 60.0;
fn oni_compression(t: f64) -> f64 {
    let f = clamp(t / ONI_SEAT);
    // Peak a third of the way into the catch, then brake into the hold.
    1.0 - f64::powi(1.0 - f, 3) * (1.0 + 3.0 * f)
}

fn slam_recovery(t: f64, oni: bool) -> f64 {
    if oni {
        // Seat in four presentation frames, hold the crushed silhouette
        // for three more. The free hand and beads can still carry through.
        if t < ONI_SEAT {
            return mix(0.56, 0.64, oni_compression(t));
        }
        if t < ONI_RELEASE {
            return 0.64;
        }
        // First pull stalls. Move the hips back while the iron is still down.
        if t < 0.24 {
            return clip_arc(t, ONI_RELEASE, 0.24, 0.64, 0.79, 0.0, 0.44);
        }
        // Keep tension in the arms until the legs have straightened. Once
        // the head clears the stone, carry its momentum past the shoulder.
        if t < 0.32 {
            return clip_arc(t, 0.24, 0.32, 0.79, 0.86, 0.44, 1.14);
        }
        return clip_arc(t, 0.32, 0.45, 0.86, 1.0, 1.14, 0.0);
    }
    if t < 0.067 {
        return clip_arc(t, 2.0 / 60.0, 0.067, 0.56, 0.64, 0.0, 2.1);
    }
    if t < 0.15 {
        return clip_arc(t, 0.067, 0.15, 0.64, 0.79, 2.1, 0.93);
    }
    clip_arc(t, 0.15, 0.45, 0.79, 1.0, 0.93, 0.0)
}

// Each planted ankle cancels the root's retreat until its own swing.
// On wide stages overlap the two lifts into a short back hop so the
// boots never have to cross or stretch a leg to reach the next mark.
fn step_back(p: &mut Stance, distance: f64, size: f64, phase: f64) -> f64 {
    let travel = smooth(phase);
    let stride = distance / size;
    let span = 0.5 + 0.4 * smooth((f64::abs(stride) - 0.19) / 0.56);
    let front = clamp(phase / span);
    let rear = clamp(1.0 + (phase - 1.0) / span);
    let right = stride * (travel - smooth(rear));
    let left = stride * (travel - smooth(front));
    p.right += right * f64::cos(p.yaw);
    p.right_z += right * f64::sin(p.yaw);
    p.left += left * f64::cos(p.yaw);
    p.left_z += left * f64::sin(p.yaw);
    p.toe += 0.076 * arc(front);
    p.heel += 0.061 * arc(rear);
    p.left_pitch -= 0.24 * arc(front);
    p.right_pitch -= 0.37 * arc(rear);
    distance * (1.0 - travel)
}

// The Lord's sprite sways over the road during the tell. Release that
// offset over the first two ticks of the leap or the running approach.
fn plant_lord(p: &mut Stance, m: MonsterFrame, t: f64, launch: f64) {
    if t >= launch + 2.0 / FPS {
        return;
    }
    let sway = 0.1 * f64::sin(1.5 * PI * (1.0 + (t * FPS) / f64::max(1.0, m.e.windup)));
    p.meta.ground_travel = (-sway * (1.0 - smooth(((t - launch) * FPS) / 2.0))) / m.p.size;
}

fn ground_slam(p: &mut Stance, m: MonsterFrame) {
    let e = m.e;
    let incoming = m.incoming;
    let boss_id = m.boss_id;
    let fraction = m.fraction;
    let ogre = e.kind == 4.0;
    let floating = !ogre && boss_id == 3.0;
    let left = e.tell - fraction;
    let elapsed = e.windup - left;
    let t = if active(e.tell) {
        -left / FPS
    } else {
        incoming
    };
    let oni = !ogre && boss_id == 0.0;
    let lord = !ogre && boss_id == 2.0;
    let hold = if active(e.tell) {
        smooth(elapsed / (if oni { 4.0 } else { 10.0 }))
    } else {
        if m.slam_chain {
            1.0 - smooth((t - ONI_RELEASE) / (0.181 - ONI_RELEASE))
        } else {
            if oni {
                1.0 - smooth((t - 0.355) / 0.095)
            } else {
                1.0 - smooth((t - 0.17) / 0.28)
            }
        }
    };
    if !active(hold) {
        return;
    }
    // The leap starts with 17 ticks remaining. Keep contact at .56 even
    // when a chained spell cuts the retrieval short.
    let gather = clamp(elapsed / f64::max(1.0, e.windup - 17.0));
    let release = clamp(1.0 + t / HEAVY_RELEASE);
    // At 60 Hz show the shaft passing over the fist on the penultimate
    // drawing. Save the fastest part of the arc for the strike itself.
    let swing = if oni {
        smooth(release)
    } else {
        release_curve(release, 0.0)
    };
    let hang = if oni { 0.338 } else { 0.265 };
    let phase = if t < -17.0 / FPS {
        0.16 * smooth(gather)
    } else {
        if t < -hang {
            clip_arc(t, -17.0 / FPS, -hang, 0.16, 0.38, 0.0, 0.32)
        } else {
            if t < -HEAVY_RELEASE {
                clip_arc(t, -hang, -HEAVY_RELEASE, 0.38, 0.44, 0.32, 0.0)
            } else {
                if t < 0.0 {
                    0.44 + 0.12 * swing
                } else {
                    slam_recovery(t, oni)
                }
            }
        }
    };
    play(p, motion::SLAM, phase, hold);
    if oni {
        // Hang the club off the right shoulder. Throw the belt forward
        // under it at takeoff and keep the trailing leg long in flight.
        let belt = pulse(phase, 0.009, 0.097, 0.159, 0.237);
        // Bring the hips between the planted feet before folding. Staying
        // on the back leg would bottom out the far knee throughout the tell.
        let center = pulse(phase, 0.0, 0.057, 0.08, 0.158);
        let drag = pulse(phase, 0.056, 0.16, 0.233, 0.334);
        let arch = pulse(phase, 0.225, 0.37, 0.445, 0.518);
        let land = pulse(phase, 0.49, 0.56, 0.68, 0.78);
        // The rim stops first. The belt yields, then the iron draws the
        // loaded shoulder down and across the planted feet.
        let shock =
            pulse(t, -0.026, 0.0, 0.046, 0.088) - 0.43 * pulse(t, 0.074, 0.103, 0.116, 0.155);
        // The belt rebounds while the iron stays pinned.
        let crush = oni_compression(t) * (1.0 - smooth((t - ONI_RELEASE) / 0.13));
        let yield_knee = pulse(t, ONI_SEAT, 0.101, 0.109, 0.158);
        let torque = pulse(t, 0.014, ONI_SEAT, 0.08, 0.158);
        let recoil = pulse(t, ONI_RELEASE, 0.165, 0.177, 0.232);
        let stall = pulse(t, 0.15, 0.232, 0.253, 0.352);
        let heave = pulse(t, 0.262, 0.346, 0.361, 0.439);
        let drive = pulse(t, -0.085, -0.033, -0.021, 0.0);
        // Keep the falling belt between the ankles through the last turn.
        // Reaching with either leg here makes the hips bob before impact.
        p.meta.action.center = pulse(t, -0.125, -0.072, -0.021, 0.012);
        p.meta.action.pelvis -= 0.42 * drive;
        let shoulder = pulse(t, -0.046, -0.019, 0.009, 0.042);
        // Pull against the planted rim, yield back over it, then drive
        // through the opposite hip. Keep strain upstream of the wrist IK.
        let strain = if m.reduced {
            0.0
        } else {
            0.038 * stall * f64::sin(TAU * 13.0 * t)
        };
        // Fail the first pull on the weapon side. Throw the free shoulder
        // back over the rear knee before the head of the club can leave.
        p.meta.action.pelvis += 0.38 * recoil - 0.43 * stall + 0.36 * heave;
        p.meta.action.bank += -0.23 * recoil + 0.39 * stall - 0.29 * heave + strain;
        p.meta.action.head_lag = -0.18 * crush + 0.21 * stall;
        p.meta.action.twist += 0.63 * torque - 1.4 * strain + 0.32 * stall;
        p.meta.action.pelvis -= 0.16 * crush;
        p.meta.action.shift +=
            0.161 * center + 0.038 * drag - 0.139 * land - 0.12 * crush - 0.074 * recoil
                + 0.023 * stall
                - 0.053 * heave;
        let squat = pulse(phase, 0.049, 0.128, 0.161, 0.249);
        p.meta.action.sink += 0.106 * belt + 0.085 * squat - 0.12 * center;
        p.meta.action.lean += 0.15 * belt + 0.19 * squat - 0.12 * center + 0.12 * arch;
        // Let the knees compress after contact. Keep the rim planted
        // as the shoulder recoils and the legs start to extend.
        let seat = pulse(t, -0.052, 0.0, 0.285, 0.39);
        if active(seat) {
            p.meta.action.seat = Seat {
                depth: 0.19 + 0.18 * crush - 0.021 * yield_knee - 0.069 * recoil + 0.122 * stall
                    - 0.035 * heave,
                weight: seat,
                present: true,
            };
        }
        // The bead collar rides on the ribs. Keep it moving past the
        // arrested belt and let the mane take the same impulse later.
        let overrun = pulse(t, 0.025, ONI_SEAT, 0.091, 0.176);
        p.meta.action.lean += 0.17 * overrun - 0.23 * recoil + 0.26 * stall;
        // The collar keeps falling after the belt bottoms out. Delay its
        // return until the first pull against the pinned rim.
        let fall = pulse(t, 0.032, 0.081, ONI_RELEASE, 0.19);
        // Unfold from the knees up. At the apex the belt has already
        // started down while the ribs and iron are still arcing overhead.
        let spring = pulse(phase, 0.157, 0.25, 0.32, 0.404);
        let apex = pulse(phase, 0.23, 0.376, 0.41, 0.48);
        let drop = smooth((t + 0.112) / 0.091);
        let fold = smooth((t + 0.061) / 0.061);
        let hammer = smooth((t + 0.043) / 0.048);
        p.meta.action.spine = Spine {
            belt: 0.43 * squat - 0.29 * spring + 0.66 * drop + 0.38 * crush,
            lumbar: 0.68 * squat - 0.52 * apex + 0.94 * fold + 0.49 * overrun,
            chest: 0.94 * squat - 0.89 * apex + 1.29 * hammer + 0.65 * fall,
            weight: pulse(phase, 0.043, 0.126, 0.64, 0.739),
            present: true,
        };
        p.meta.action.sink -= 0.083 * spring;
        p.meta.action.pelvis += 0.33 * spring - 0.24 * drive;
        p.meta.action.twist += -0.35 * spring + 0.28 * shoulder;
        p.whip = hold * (0.86 * apex - 1.08 * shock + 0.59 * fall);
        p.meta.action.shift += 0.021 * fall;
        p.meta.action.twist += 0.17 * fall;
        p.meta.action.bank += 0.14 * overrun;
        p.meta.action.twist +=
            -0.54 * drag + 0.49 * arch - 0.32 * drive + 0.46 * shoulder + 0.07 * overrun
                - 0.69 * recoil
                - 0.61 * heave;
        p.meta.action.pitch = 0.29 * shoulder + 0.26 * drag - 0.13 * center + 0.18 * belt
            - 0.71 * arch
            + 0.05 * shock
            - 0.14 * crush
            + 0.043 * torque
            + 0.23 * fall
            - 0.06 * recoil
            + 0.17 * stall
            - 0.38 * heave;
        p.meta.action.bank +=
            0.46 * drag - 0.13 * arch + 0.36 * shock - 0.23 * recoil - 0.26 * heave;
        // Follow the loading shoulder to keep the spine below a half turn.
        p.meta.action.pelvis += -0.31 * belt - 0.79 * drag + 0.21 * arch - 0.27 * land;
        p.brake = 1.31 * shock + 0.56 * overrun - 0.37 * yield_knee - 0.86 * recoil + 0.43 * heave;
    }
    if ogre {
        // Let the cleaver hang through the first pull. The wrist snaps
        // through only after the shoulder has committed to the drop.
        let raise = pulse(phase, 0.09, 0.32, 0.44, 0.54);
        p.meta.action.twist += 0.63 * raise;
        p.meta.action.bank -= 0.19 * raise;
        p.meta.action.pitch = -0.16 * raise + 0.24 * pulse(t, -0.056, 0.04, 0.082, 0.19);
        let drag = pulse(phase, 0.012, 0.115, 0.225, 0.364);
        let chop = pulse(t, -0.071, -0.018, 0.0, 0.063);
        // Brace the cleaver on one shoulder. Tip into a diagonal chop and
        // let the belly catch up after the steel has already struck.
        let brace = pulse(phase, 0.18, 0.35, 0.43, 0.506);
        let belly = pulse(t, 0.0, 0.064, 0.092, 0.18);
        p.meta.action.pelvis += 0.26 * brace - 0.38 * chop;
        p.meta.action.twist += 0.42 * chop;
        p.meta.action.bank += -0.27 * brace + 0.19 * belly;
        p.meta.action.pitch -= 0.39 * belly;
        p.meta.action.shift -= 0.049 * brace + 0.057 * belly;
        p.meta.action.lag += 0.82 * drag - 0.44 * raise + 0.37 * chop;
        p.meta.action.lean += 0.23 * drag + 0.09 * chop;
        p.meta.action.bank += 0.36 * drag;
        p.meta.action.extend = 0.58 * chop;
        p.meta.action.sink -= 0.042 * drag;
        p.brake = pulse(t, -0.028, 0.038, 0.081, 0.174);
    }
    if lord {
        if active(e.tell) && m.p.sprite == 5.0 {
            plant_lord(p, m, t, -17.0 / FPS);
        }
        // Leave the long odachi room to pivot around its planted point. The
        // Lord absorbs the impact farther back than the shorter club users.
        let brace = pulse(phase, 0.54, 0.62, 0.67, 0.76);
        let hoist = pulse(phase, 0.038, 0.125, 0.168, 0.275);
        let plunge = pulse(phase, 0.46, 0.56, 0.58, 0.68);
        let pull = pulse(phase, 0.63, 0.72, 0.77, 0.89);
        let hang = pulse(phase, 0.16, 0.338, 0.438, 0.536);
        let drive = pulse(phase, 0.402, 0.505, 0.56, 0.68);
        // Stay low under the pinned sword while the clip begins its pull.
        // The belt bottoms out before the shoulder reaches the leading knee.
        let seat = pulse(t, 0.0, 0.064, 0.092, 0.19);
        let fold = pulse(t, 0.012, 0.072, 0.086, 0.163);
        p.meta.action.seat = Seat {
            depth: 0.306 + 0.054 * seat,
            weight: pulse(t, 0.0, 0.05, 0.131, 0.193),
            present: true,
        };
        p.meta.action.spine = Spine {
            belt: 0.49 * hoist - 0.34 * hang + 0.65 * drive + 0.31 * brace,
            lumbar: 0.73 * hoist - 0.62 * hang + mix(0.85 * plunge, 1.43, seat),
            chest: 1.02 * hoist - 0.92 * hang + mix(1.19 * plunge, 1.82, fold),
            weight: pulse(phase, 0.035, 0.116, 0.68, 0.79),
            present: true,
        };
        p.meta.action.pelvis += 0.34 * hang - 0.39 * drive + 0.28 * pull;
        p.meta.action.bank += 0.23 * hoist - 0.27 * hang + 0.24 * brace;
        p.meta.action.coil = hoist + seat;
        p.meta.action.shift -= 0.034 * hoist + 0.129 * brace + 0.067 * plunge + 0.043 * pull;
        p.meta.action.sink += 0.063 * hoist + 0.076 * plunge + 0.042 * brace;
        p.meta.action.shift -= 0.035 * seat;
        p.meta.action.pitch += 0.19 * hoist + 0.14 * plunge - 0.22 * pull;
        p.meta.action.twist += -0.29 * hoist + 0.24 * plunge + 0.17 * brace;
        let catch_step = pulse(t, 0.278, 0.335, 0.354, 0.444);
        p.whip = hold * (1.18 * plunge - 0.81 * pull) + 0.31 * catch_step;
        p.brake = hold * (brace - 0.52 * pull) - 0.4 * catch_step;
    }
    // Set both feet wide before the downstroke so the rim can stay pinned.
    let airborne = pulse(t, -17.0 / FPS, -0.38, -0.17, -0.028);
    // Gather into the leap before opening the weapon shoulder. Unfold
    // the lead leg first, with both ankle targets back by the plant.
    let tuck = if oni || lord {
        hold * pulse(t, -17.0 / FPS, -0.346, -0.302, -0.099)
    } else {
        0.0
    };
    if active(tuck) && p.meta.action.spine.present {
        p.meta.action.spine.belt = mix(p.meta.action.spine.belt, -0.87, tuck);
        p.meta.action.spine.lumbar = mix(p.meta.action.spine.lumbar, -0.26, tuck);
        p.meta.action.spine.chest = mix(p.meta.action.spine.chest, 0.53, tuck);
        p.meta.action.bank -= 0.24 * tuck;
        p.whip -= 0.78 * tuck;
    }
    let split = pulse(t, -0.24, -0.102, -0.078, -0.028);
    let step = smooth((t - 0.15) / 0.186);
    // The Oni has already braced on approach. Other keepers spread in flight.
    let widen = if oni {
        1.0
    } else {
        smooth((t + 17.0 / FPS) / 0.17)
    };
    let rear_width = (if oni { -0.242 } else { -0.213 }) - p.right;
    let front_width = (if oni { 0.352 } else { 0.263 }) - p.left;
    {
        let amount = hold;
        if amount > 0.0 {
            p.yaw = mix(p.yaw, if oni { -0.65 } else { -0.54 }, amount);
            p.right = mix(
                p.right,
                p.right + rear_width * widen - (if oni { 0.113 } else { 0.171 }) * airborne,
                amount,
            );
            p.left = mix(
                p.left,
                p.left + front_width * widen - (if oni { 0.11 } else { 0.194 }) * airborne
                    + (if oni { 0.0 } else { 0.099 }) * split,
                amount,
            );
            p.heel = mix(p.heel, (if oni { 0.115 } else { 0.116 }) * airborne, amount);
            p.toe = mix(
                p.toe,
                (if oni {
                    0.267
                } else {
                    if !ogre && boss_id == 2.0 {
                        0.304
                    } else {
                        0.345
                    }
                }) * airborne,
                amount,
            );
            p.left_pitch = mix(p.left_pitch, -0.95 * airborne + 0.45 * split, amount);
            p.right_pitch = mix(p.right_pitch, -1.02 * airborne, amount);
            p.lift = mix(
                p.lift,
                if floating || oni || lord {
                    0.0
                } else {
                    0.067 * f64::sin(PI * step)
                },
                amount,
            );
            p.wind = mix(
                p.wind,
                0.31 + 0.79 * pulse(t, -0.159, -0.023, 0.122, 0.344),
                amount,
            );
            p.impact = mix(
                p.impact,
                pulse(t, 0.016, 0.093, 0.105, 0.216) - 0.42 * pulse(t, 0.162, 0.235, 0.246, 0.352),
                amount,
            );
        }
    };
    let exit = (t - 0.238) / 0.212;
    let lead = 1.0 - smooth(2.0 * exit);
    if oni {
        // Straighten the trailing leg as the leading knee opens. Fold
        // back into the split only once the club starts to fall.
        let stretch = pulse(t, -0.47, -0.335, -0.231, -0.103) * hold;
        p.right += 0.077 * stretch;
        p.heel -= 0.052 * stretch;
        p.toe -= 0.126 * stretch;
        p.left_pitch += 0.54 * stretch;
        // Open in flight, keeping each landing mark until its foot lifts.
        let spread = smooth((t + 0.108) / 0.08) * hold;
        let rear = spread * (1.0 - smooth((t - 0.154) / 0.084));
        let front = spread * lead;
        p.right -= 0.018 * rear;
        p.left += 0.023 * front;
        p.right_z = mix(p.right_z, 0.06, hold) + 0.044 * rear;
        p.left_z = mix(p.left_z, -0.06, hold) - 0.044 * front;
    }
    p.toe = mix(p.toe, 0.274, tuck);
    p.left = mix(p.left, 0.073, tuck);
    p.right = mix(p.right, -0.364, tuck);
    p.heel = mix(p.heel, 0.128, tuck);
    p.right_pitch -= 0.34 * tuck;
    // The interpolated root can still be one leap sample above the road
    // on the first damage frame. Settle that residual at the hips before IK.
    let plant = if m.slam_chain {
        1.0 - smooth((t - ONI_RELEASE) / 0.061)
    } else {
        if oni {
            pulse(t, -0.026, 0.0, 0.294, 0.364)
        } else {
            pulse(t, -0.043, 0.0, 0.15, 0.3)
        }
    };
    let altitude = -m.p.y / (f64::cos((14.0 * PI) / 180.0) * m.p.size);
    // The Matron remains airborne. Her hook reaches down through the
    // remaining gap while the robe clears the paving.
    let drop = if floating {
        f64::min(0.04, altitude)
    } else {
        altitude
    };
    // Cancel the road retreat through the Oni's failed pull. Allow the
    // planted rim to scrape back only when the leading foot unweights.
    let mark = if ogre {
        if active(e.leader) {
            0.84
        } else {
            0.71
        }
    } else {
        1.07
    };
    let distance = if t >= 0.0 { m.p.x - mark } else { 0.0 };
    let retreat = if m.slam_chain {
        distance * plant
    } else {
        if oni || lord {
            step_back(p, distance, m.p.size, exit)
        } else {
            distance * (1.0 - smooth((t - 0.15) / 0.16))
        }
    };
    if (oni || lord) && !m.slam_chain && t >= 0.154 {
        // Free the trailing boot from the wide impact stance while the
        // leading foot still carries the load of the pinned weapon.
        let rear = clamp((t - 0.154) / 0.084);
        let trail = 1.0 - smooth(rear);
        p.right += rear_width * (trail - hold);
        p.left += front_width * (lead - hold);
        p.heel += 0.078 * arc(rear);
        p.right_pitch -= 0.46 * arc(rear);
        p.right_z += 0.043 * arc(rear);
    }
    if active(plant) || active(retreat) {
        p.meta.strike = Strike {
            plant,
            drop: drop * plant,
            altitude,
            retreat,
            present: true,
            ..Default::default()
        };
    }
}

// At the gate the road is still. Use distance to the hero for the whole
// keeper, so the belt, shoulders and sole share the same support phase.
fn oni_step(p: &mut Stance, distance: f64) {
    let stride = 1.04;
    let phase = distance / stride;
    let foot = |t: f64, support: f64, height: f64| {
        let cycle = frac(t);
        let swing = clamp((cycle - support) / (1.0 - support));
        let lift = f64::powi(arc(f64::powf(swing, 1.5)), 2);
        Foot {
            x: stride * (support / 2.0 - cycle + smooth(swing)),
            lift: height * lift,
        }
    };
    let near = foot(phase, 0.59, 0.207);
    let far = foot(phase + 0.5, 0.54, 0.096);
    let stamp = pulse(frac(phase + 0.046), 0.0, 0.132, 0.16, 0.365);
    let step = pulse(frac(phase + 0.546), 0.0, 0.124, 0.14, 0.31);
    let weight = f64::sin(TAU * (phase + 0.034));
    let shoulders = f64::sin(TAU * (phase - 0.067));
    p.yaw = -0.49;
    p.right = near.x * f64::cos(p.yaw);
    p.right_z = 0.064 + near.x * f64::sin(p.yaw);
    p.left = far.x * f64::cos(p.yaw);
    p.left_z = -0.064 + far.x * f64::sin(p.yaw);
    p.heel = near.lift;
    p.toe = far.lift;
    p.right_pitch = -3.5 * near.lift;
    p.left_pitch = -3.1 * far.lift;
    p.crouch = 0.119 + 0.133 * stamp + 0.057 * step;
    p.shift = 0.05 * stamp - 0.026 * step;
    p.pelvis = 0.28 * weight;
    p.twist = -p.pelvis - 0.33 * shoulders;
    p.bank = 0.25 * weight + 0.18 * stamp;
    p.lean = 0.39 + 0.22 * stamp + 0.075 * step;
    p.look = 0.09 - 0.12 * stamp;
    p.arm = -1.37 - 0.23 * shoulders;
    p.elbow = 0.96 + 0.16 * stamp;
    let drag = pulse(frac(phase + 0.99), 0.0, 0.138, 0.17, 0.43);
    p.blade = 2.39 - 0.29 * f64::sin(TAU * (phase - 0.14)) + 0.32 * drag;
    p.brake = stamp - 0.54 * drag;
    p.spread = 0.34;
    p.off = 0.31 + 0.68 * shoulders;
    p.bend = 0.66 + 0.23 * weight;
    p.impact = stamp + 0.43 * step;
}

// A sliding step has no flight phase. Half a cycle of support on each
// side gives an exact handoff and keeps the soles low on the return.
const LORD_STRIDE: f64 = 0.76;
fn lord_step(p: &mut Stance, phase: f64, weight: f64, land: f64) {
    let foot = |cycle: f64| {
        let t = frac(cycle);
        let lift = if t > 0.5 {
            f64::powi(arc(2.0 * t - 1.0), 2)
        } else {
            0.0
        };
        // During support, d(x)/d(phase) = -stride. Blend the passing foot
        // forward over the other half, matching that velocity at both ends.
        let x = LORD_STRIDE * (0.25 - t + smooth(2.0 * t - 1.0));
        Foot { x, lift }
    };
    let near = foot(phase + 0.5);
    let far = foot(phase);
    let rear = (near.x + LORD_STRIDE * 0.25) * weight;
    // Finish the last passing step in road space. After touchdown the
    // forward boot cancels all remaining root travel, including in depth.
    let front = mix(
        (far.x - LORD_STRIDE * 0.25) * weight,
        -phase * LORD_STRIDE,
        land,
    );
    p.right += rear * f64::cos(p.yaw);
    p.right_z += rear * f64::sin(p.yaw);
    p.left += front * f64::cos(p.yaw);
    p.left_z += front * f64::sin(p.yaw);
    // Entering or leaving the gait changes the stride length. Clear
    // the road during that adjustment, including on a reversed feint.
    let pickup = 0.034 * arc(weight);
    p.heel = 0.048 * near.lift * weight + pickup;
    p.toe = (0.048 * far.lift * weight + pickup) * (1.0 - land);
    p.right_pitch = -0.28 * near.lift * weight;
    p.left_pitch = -0.28 * far.lift * weight * (1.0 - land);
}

// Wave launches when its projectile starts travelling, well before damage.
pub(super) fn lord_cut_age(m: MonsterFrame) -> f64 {
    let e = m.e;
    let fraction = m.fraction;
    if e.kind != 6.0 || m.boss_id != 2.0 {
        return f64::NAN;
    }
    if e.attack == attack::WAVE as f64 && active(e.tell) {
        if wave_step(e, fraction) == 0.0 && m.prev.attack != attack::SLAM as f64 {
            return (e.windup - e.tell + fraction) / FPS;
        }
        return (cast_frames(attack::WAVE as f64) - e.tell + fraction) / FPS;
    }
    if e.attack == attack::RUSH as f64 || e.attack == attack::FEINT as f64 {
        return if active(e.tell) {
            (fraction - e.tell) / FPS
        } else {
            if m.incoming < 0.52 {
                m.incoming
            } else {
                f64::NAN
            }
        };
    }
    f64::NAN
}

// Keep the blade high until the last three display frames. The .42 socket is the
// damage instant for both entries, including a chained wave's first frame.
pub(super) fn execution(p: &mut Stance, m: MonsterFrame, t: f64) {
    let e = m.e;
    let rush = (fallback(m.landed, e.attack)) == attack::RUSH as f64;
    let horizontal = (fallback(m.landed, e.attack)) == attack::FEINT as f64;
    // The stage checks the planted stance on a hit. Retain the shorter
    // check for an evade or a projectile cast.
    let check = if active(m.landed) { 0.0 } else { 1.0 / FPS };
    let wave = e.attack == attack::WAVE as f64 && wave_step(e, m.fraction) > 0.0;
    let prep = (e.windup
        - (if wave {
            cast_frames(attack::WAVE as f64)
        } else {
            0.0
        }))
        / FPS;
    // Give the back leg the first beat of the tell. The hands stay in
    // low guard until the belt has moved back over the supporting boot.
    let load = clamp((t + prep) / f64::max(0.01, prep - HEAVY_RELEASE));
    let brace_hip = if horizontal {
        pulse(load, 0.0, 0.124, 0.164, 0.35)
    } else {
        pulse(load, 0.0, 0.19, 0.19, 0.46)
    };
    let draw_time = f64::max(0.0, load - 0.094 * (1.0 - smooth((load - 0.14) / 0.42)));
    // The feint still sells a premature high guard. Spend the entire
    // straight draw on the ascent, including the first running step.
    let draw = if horizontal {
        0.32 * smooth(draw_time / 0.56) + 0.68 * draw_time
    } else {
        load
    };
    // Round off the final rise while the hips are already unwinding.
    let chamber = if draw < 0.88 {
        draw
    } else {
        clip_arc(draw, 0.88, 1.0, 0.88, 1.0, 1.0, 0.0)
    };
    let feint = if e.attack == attack::FEINT as f64 {
        pulse(t, -1.1, -0.86, -0.81, -0.51)
    } else {
        0.0
    };
    let phase = if t < -HEAVY_RELEASE {
        f64::max(0.0, 0.31 * chamber - 0.034 * feint)
    } else {
        if t < 0.0 {
            0.31 + 0.11 * release_curve(1.0 + t / HEAVY_RELEASE, 0.0)
        } else {
            if t < 0.105 {
                clip_arc(t, check, 0.105, 0.42, 0.53, 0.0, 0.85)
            } else {
                if t < 0.25 {
                    clip_arc(t, 0.105, 0.25, 0.53, 0.613, 0.85, 0.38)
                } else {
                    clip_arc(t, 0.25, 0.52, 0.613, 1.0, 0.38, 0.0)
                }
            }
        }
    };
    play(
        p,
        motion::ODACHI,
        phase,
        pulse(phase, 0.0, if rush { 0.071 } else { 0.145 }, 0.65, 0.96),
    );
    // Let the armour pitch into the run while the blade stays chambered.
    // Finish the extension before the shared rush/feint contact socket.
    let launch = -11.0 / FPS;
    let approach = if rush {
        pulse(t, launch, -0.098, -0.071, 0.0)
    } else {
        0.0
    };
    let drive = pulse(t, -0.092, -0.042, -0.032, 0.0);
    let coil = load * (1.0 - smooth((t + 0.078) / 0.078));
    let tension = coil * coil;
    // Load the rear hip before the guard rises. The belt reverses under
    // the high hands, leaving the shoulder behind until the last draw.
    let wind = pulse(
        phase,
        0.0,
        0.082,
        if horizontal { 0.23 } else { 0.094 },
        0.307,
    );
    let yoke = if horizontal {
        pulse(phase, 0.053, 0.15, 0.258, 0.315)
    } else {
        pulse(phase, 0.067, 0.24, 0.244, 0.34)
    };
    let reverse = pulse(t, -0.207, -0.115, -0.095, -0.039);
    // Crossfade the counter-turn from the ready pose into the clip.
    p.pelvis -= 0.39 * brace_hip;
    p.twist += 0.64 * brace_hip;
    p.meta.action.pelvis += -0.39 * brace_hip - 0.59 * wind + 0.35 * reverse;
    p.meta.action.twist += 0.25 * brace_hip - 0.91 * yoke;
    p.meta.action.bank += 0.21 * wind - 0.19 * reverse;
    p.meta.action.pitch -= 0.09 * yoke;
    p.meta.action.pitch += 0.52 * approach + 0.32 * drive;
    p.meta.action.pelvis += 0.31 * drive;
    p.meta.action.tremor = if m.reduced {
        0.0
    } else {
        0.013 * tension * f64::sin(TAU * 11.0 * t)
    };
    // Let the rear toe push first. The ribs and hilt follow on separate
    // clocks, with the point still climbing as the hips change direction.
    let belt = checked_time(t, 0.0, 0.104, check);
    let push = pulse(belt, -0.128, 0.022, 0.117, 0.39);
    let shoulder = pulse(t, -0.052, -0.016, -0.012, 0.0);
    p.meta.action.extend += 0.28 * shoulder;
    let cleave = pulse(belt, -0.038, 0.0, 0.012, 0.085);
    p.meta.action.pelvis -= 0.78 * cleave;
    p.meta.action.twist += 0.65 * cleave;
    p.meta.action.bank += 0.33 * cleave;
    p.meta.action.pitch += 0.21 * cleave + 0.12 * push;
    // The belt passes centre first. The shoulders keep turning over the
    // stuck point while the rear boot scrapes forward on a raised heel.
    let overshoot = pulse(belt, 0.0, 0.062, 0.092, 0.228);
    let follow = pulse(belt, 0.014, 0.116, 0.149, 0.298);
    let recoil = pulse(belt, 0.137, 0.232, 0.252, 0.338);
    // The feint shows the high guard first. Drop the hilt outside the
    // ribs, then unwind across the road into the common contact socket.
    if horizontal {
        let draw = pulse(phase, 0.105, 0.207, 0.266, 0.316);
        p.meta.action.sweep = pulse(phase, 0.105, 0.207, 0.42, 0.51);
        p.meta.action.pelvis += 0.32 * draw - 0.24 * overshoot;
        p.meta.action.twist += -0.49 * draw + 0.37 * overshoot;
        p.meta.action.bank -= 0.32 * draw;
        p.meta.action.pitch += 0.23 * draw;
    }
    p.meta.action.pelvis += 0.55 * overshoot - 0.21 * follow + 0.29 * recoil;
    p.meta.action.twist += 0.21 * overshoot + 0.56 * follow - 0.37 * recoil;
    // The gauntlets recoil above the bind while the feet are still
    // checked. Turn the breastplate back into the descending point lock.
    if !m.reduced && !m.locked && (!m.clash_age.is_nan() || active(m.landed)) {
        let age = fallback(m.clash_age, t);
        let rebound = pulse(age, 0.0, 0.022, 0.046, 0.101);
        p.meta.action.deflect = rebound;
        // Spring clear of the bind even when hit-stop holds the attack at
        // contact. The hips stay low while the breastplate rocks back.
        p.meta.action.pitch -= (1.08 + 0.21 * cleave + 0.12 * push) * rebound;
        p.meta.action.twist += 0.57 * rebound;
        p.meta.action.bank -= 0.17 * rebound;
    }
    // Fold the visor into the draw, then wind the chest back under the
    // rising guard. Free the pelvis first, before the downstroke.
    let draw_in = pulse(phase, 0.0, 0.065, 0.085, 0.153);
    let wind_back = pulse(phase, 0.078, 0.205, 0.248, 0.312);
    p.meta.action.head_lag = -0.32 * draw_in + 0.26 * wind_back - 0.21 * overshoot + 0.15 * follow
        - 0.24 * (fallback(p.meta.action.deflect, 0.0));
    p.meta.action.pitch += 0.36 * draw_in - 0.34 * wind_back;
    p.meta.action.pelvis -= 0.26 * draw_in;
    p.meta.action.twist -= 0.22 * wind_back;
    p.meta.action.bank -= 0.18 * follow;
    let catch_step = pulse(t, check, 0.125, 0.211, 0.432);
    let recover = pulse(t, 0.265, 0.378, 0.404, 0.52);
    // The rear boot takes the armour first. Straighten from the belt
    // while the point still drags, then seat the front sole under guard.
    let plant_boot = if wave {
        0.0
    } else {
        pulse(t, 0.263, 0.307, 0.32, 0.382)
    };
    // The armour keeps descending after the forward boot has braked.
    // Let the rear knee catch it again as the sword comes back to guard.
    let settle = pulse(t, 0.343, 0.426, 0.443, 0.52);
    p.meta.action.pitch += 0.19 * catch_step - 0.27 * plant_boot - 0.18 * recover + 0.14 * settle;
    // Draw the sword shoulder back around a rising spine as the rear
    // boot lands. Keep the head and the two-handed guard on target.
    p.meta.action.twist -= 0.34 * plant_boot;
    p.meta.action.pelvis += 0.15 * plant_boot;
    // Let the loaded shoulder dip after the boot lands. Continue the
    // counter-roll in the stance as the odachi clip fades out.
    let dip = 0.26 * plant_boot - 0.24 * recover + 0.13 * settle;
    p.meta.action.bank += dip * p.meta.action.weight;
    p.bank += dip;
    p.shift = -0.052 - 0.108 * brace_hip - 0.061 * coil + 0.27 * push + 0.052 * overshoot
        - 0.084 * recoil
        + 0.057 * feint
        - 0.069 * recover
        + 0.043 * settle
        + 0.045 * approach
        + 0.027 * drive
        - 0.053 * (fallback(p.meta.action.deflect, 0.0));
    p.crouch = 0.137 + 0.098 * brace_hip + 0.106 * coil + 0.022 * push + 0.146 * cleave
        - 0.043 * drive
        + 0.026 * feint
        + 0.18 * catch_step
        - 0.095 * recoil
        - 0.043 * recover
        + 0.029 * plant_boot
        + 0.136 * settle;
    // Sit into the back knee as the hands clear the helmet. Release the
    // hip before the point comes forward, including on the feint.
    let load_knee = if horizontal {
        pulse(phase, 0.089, 0.19, 0.246, 0.303)
    } else {
        pulse(phase, 0.151, 0.231, 0.231, 0.307)
    };
    // Pitch in the facing plane. Local roll alone disappears as the
    // armour turns broadside. Bow to lift, hang back under the weight,
    // then lead the shoulder out of the chamber with the belt.
    let bow = if horizontal {
        pulse(phase, 0.0, 0.083, 0.106, 0.179)
    } else {
        pulse(phase, 0.0, 0.074, 0.074, 0.164)
    };
    let hoist = if horizontal {
        pulse(phase, 0.103, 0.197, 0.276, 0.353)
    } else {
        pulse(phase, 0.087, 0.174, 0.174, 0.334)
    };
    let hips = smooth((t + 0.163) / 0.128);
    let ribs = smooth((t + 0.105) / 0.092);
    let edge = smooth((t + 0.063) / 0.063);
    let crush = pulse(belt, 0.0, 0.067, 0.143, 0.291);
    let absorb = pulse(belt, -0.032, 0.013, 0.089, 0.182);
    let bind = fallback(p.meta.action.deflect, 0.0);
    p.meta.action.spine = Spine {
        belt: 0.42 * bow + mix(-0.38 * hoist, 0.68, hips) - 0.31 * crush - 0.44 * recoil,
        lumbar: 0.67 * bow + mix(-0.61 * hoist, 0.92, ribs) + 0.24 * crush + 0.08 * absorb
            - 0.49 * bind
            - 0.57 * recoil,
        chest: 0.92 * bow
            + (if horizontal {
                mix(-0.71, 1.2, edge) * (hoist + (1.0 - hoist) * hips)
            } else {
                mix(-0.91 * hoist, 1.2, edge)
            })
            + 0.14 * absorb
            + 0.37 * overshoot
            + 0.19 * follow
            - 0.43 * recoil
            - 1.19 * bind,
        weight: pulse(phase, 0.019, 0.078, 0.613, 0.729),
        present: true,
    };
    p.meta.action.coil = f64::max(f64::max(load_knee, cleave), crush);
    p.meta.action.pelvis += 0.32 * hoist - 0.29 * crush;
    p.meta.action.twist -= 0.26 * hoist + 0.23 * reverse;
    p.meta.action.bank += (if horizontal { -0.29 } else { 0.25 }) * hoist - 0.24 * crush;
    p.shift += 0.018 * bow - 0.024 * crush + 0.026 * absorb;
    p.crouch += 0.094 * crush + 0.046 * absorb;
    if horizontal {
        p.crouch += 0.17 * load_knee + 0.068 * draw_in;
        p.shift -= 0.118 * load_knee + 0.055 * wind_back;
    } else {
        // Unweight the belt as the hands pass the shoulder. Leave enough
        // knee travel for a second, deeper compression under the high hilt.
        let rise = pulse(phase, 0.073, 0.149, 0.149, 0.224);
        let lead = pulse(phase, 0.217, 0.302, 0.31, 0.39);
        p.crouch += 0.017 * draw_in - 0.084 * rise + 0.132 * load_knee - 0.083 * drive;
        p.shift += -0.058 * draw_in - 0.157 * load_knee + 0.077 * lead;
        p.meta.action.pelvis += 0.45 * load_knee + 0.2 * drive;
        p.meta.action.twist -= 0.31 * load_knee;
        p.meta.action.bank += 0.21 * rise - 0.37 * load_knee;
        p.meta.action.spine.belt += 0.34 * lead;
        p.meta.action.spine.lumbar += 0.25 * lead;
        p.meta.action.spine.chest -= 0.21 * rise;
    }
    p.brake = 1.14 * catch_step + 0.84 * plant_boot - 0.68 * recover + 0.44 * settle;
    p.wind = 0.14 + 0.91 * tension + 1.24 * pulse(t, -0.082, 0.016, 0.055, 0.255);
    p.impact = catch_step + 0.83 * plant_boot + 0.48 * settle;
    // Launch a short travelling fold at the sword check. The hem receives
    // the impulse fourteen frames later, even during the retreat.
    p.whip = 1.21 * pulse(t, -0.045, 0.0, 0.018, 0.105)
        - 0.86 * pulse(t, 0.081, 0.15, 0.17, 0.319)
        - 0.64 * (fallback(p.meta.action.deflect, 0.0));
    if horizontal {
        p.whip += 0.57 * overshoot - 0.69 * follow;
    }
    if rush {
        plant_lord(p, m, t, launch);
    }
    let mut heel = 0.0;
    if wave {
        // Step back into the cast. The long blade finishes in low guard at
        // casting distance, without the melee point lock at the hero's feet.
        let step = wave_step(e, m.fraction);
        if step < 1.0 {
            lord_step(
                p,
                (1.28 - m.p.x) / (m.p.size * LORD_STRIDE),
                1.0 - smooth((step - 0.72) / 0.28),
                0.0,
            );
        }
    } else if t < 0.0 && (e.attack == attack::FEINT as f64 || t >= -11.0 / FPS) {
        // Count back from the melee mark. Both soles arrive on phase zero
        // on every aspect ratio, even when a feint reverses direction.
        let weight = if e.attack == attack::FEINT as f64 {
            smooth((e.windup + t * FPS) / 3.0)
        } else {
            smooth((11.0 + t * FPS) / 2.0)
        };
        let land = smooth((t + 0.078) / 0.044);
        lord_step(p, (1.28 - m.p.x) / (m.p.size * LORD_STRIDE), weight, land);
        // Skim the passing boot along the road. Stacking a full walking
        // lift on top of toe-off forces the leg solver to raise the belt.
        let rear = 1.0 - 0.62 * coil;
        let front = 1.0 - 0.48 * coil;
        p.heel *= rear;
        p.right_pitch *= rear;
        p.toe *= front;
        p.left_pitch *= front;
        heel = 0.51 * tension + (if rush { 0.41 } else { 0.25 }) * drive;
    } else if t < 0.0 {
        let push_off = if rush {
            smooth(1.0 + (t - launch) / 0.062)
        } else {
            1.0
        };
        heel = 0.51 * tension * push_off;
    } else {
        // Lock the point and soles as the stage starts pulling the root back.
        // Release the back foot first. Hold the lead mark until toe-off.
        let plant = pulse(t, check, 0.077, 0.185, 0.286);
        let retreat = step_back(p, m.p.x - 1.28, m.p.size, (t - 0.307) / 0.213);
        p.meta.strike = Strike {
            plant,
            retreat,
            altitude: 0.0,
            drop: 0.0,
            present: true,
            ..Default::default()
        };
        let drag = pulse(t, check, 0.151, 0.192, 0.307);
        let boot = arc((t - 0.192) / 0.115);
        p.right += 0.094 * drag;
        p.right_z -= 0.035 * drag;
        p.meta.action.pivot = 0.59 * drag;
        p.heel += 0.084 * boot + 0.036 * arc((t - check) / (0.192 - check));
        heel = 0.39 * drag;
        p.right_pitch -= 0.42 * boot;
        if rush {
            // Land on the point, then fold the back shin onto the road.
            // Release the knee before the correcting step takes the weight.
            let knee = pulse(t, check, 0.11, 0.162, 0.24);
            if active(knee) {
                p.meta.kneel = Kneel {
                    weight: knee,
                    both: false,
                    present: true,
                };
                p.meta.action.pivot *= 1.0 - knee;
                heel += 0.56 * knee;
                p.meta.action.pitch -= 0.16 * knee;
                p.meta.action.head_lag += 0.24 * knee;
            }
        }
    }
    if !wave {
        // Land the front boot beyond the breastplate before contact.
        // Maintain the split until the rear leg has taken the weight.
        let stride = pulse(t, -0.173, -0.034, 0.307, 0.4135);
        let step = f64::powi(arc((t + 0.173) / 0.139), 2);
        p.left += 0.185 * stride;
        p.left_z -= 0.097 * stride;
        p.toe += 0.042 * step;
        p.left_pitch -= 0.26 * step;
        roll_heel(p, heel + 0.52 * pulse(belt, -0.067, -0.018, 0.035, 0.15));
    }
}

fn monster_attack(p: &mut Stance, m: MonsterFrame) {
    let e = m.e;
    let fraction = m.fraction;
    let incoming = m.incoming;
    let left = e.tell - fraction;
    let attack = e.attack;
    let length = cast_frames(attack);
    let progress = if active(e.tell) {
        clamp(1.0 - left / e.windup)
    } else {
        0.0
    };
    let backstep = wave_step(e, fraction);
    let heavy = e.kind == 6.0 && [0.0, 2.0, 5.0, 8.0].contains(&m.boss_id);
    let duelist = e.kind == 6.0 && m.boss_id == 4.0;
    let after_hit = 1.0 - smooth((incoming - 0.078) / (if heavy { 0.23 } else { 0.176 }));
    let wind = if active(e.tell) {
        smooth((e.windup - left) / 5.0)
    } else {
        0.0
    };
    if backstep < 1.0 {
        let recoil = f64::sin(backstep * PI);
        {
            let amount = 1.0 - smooth((backstep - 0.72) / 0.28);
            if amount > 0.0 {
                p.lean = mix(p.lean, 0.48 - 0.84 * recoil, amount);
                p.arm = mix(p.arm, 1.48 - 0.69 * recoil, amount);
                p.elbow = mix(p.elbow, 0.12 + 0.61 * recoil, amount);
                p.off = mix(p.off, -0.97 + recoil, amount);
                p.left = mix(p.left, 0.231, amount);
                p.right = mix(p.right, -0.208, amount);
                p.crouch = mix(p.crouch, 0.137 - 0.089 * recoil, amount);
                p.heel = mix(p.heel, 0.157 * recoil, amount);
                p.blade = mix(p.blade, -0.06 + 1.33 * recoil, amount);
                p.wind = mix(p.wind, 1.0, amount);
            }
        };
    } else if active(length) && active(e.tell) {
        let sky = attack == attack::RAIN as f64
            || attack == attack::BLIZZARD as f64
            || attack == attack::ECLIPSE as f64;
        let bow = e.kind == 7.0;
        let wave = attack == attack::WAVE as f64
            || attack == attack::TOLL as f64
            || attack == attack::ROOTS as f64;
        let ticks = length - left;
        let drive = smooth((ticks + 4.7) / 3.9);
        let release = smooth((ticks + 3.1) / 3.0);
        let snap = smooth((ticks + 1.96) / 1.96);
        let follow = pulse(ticks, 0.55, 3.4, 4.6, 9.0);
        let cast = wind * (1.0 - smooth((ticks - 4.0) / (if heavy { 12.0 } else { 8.0 })));
        if e.kind == 6.0 && m.boss_id == 6.0 {
            // Preload the throat, then open the jaw as the storm breaks.
            p.open = pulse(ticks, -13.0, -1.0, 4.0, 11.0);
            p.tilt = 0.23 * pulse(ticks, -14.0, -6.0, -4.0, 0.0) - 0.19 * follow;
        }
        let lift = f64::sin(progress * PI);
        if attack == attack::MIRROR as f64 {
            let feint = arc(progress * 1.6);
            p.lean += 0.53 * feint;
            p.twist -= 0.7 * feint;
        }
        if bow {
            {
                let amount = cast;
                if amount > 0.0 {
                    p.lean = mix(p.lean, -0.03 + 0.06 * follow, amount);
                    p.twist = mix(p.twist, 0.48 - 0.32 * drive, amount);
                    p.arm = mix(p.arm, 1.41, amount);
                    p.elbow = mix(p.elbow, 0.157, amount);
                    p.off = mix(p.off, 0.085 - 0.75 * snap, amount);
                    p.bend = mix(p.bend, 2.39 - 1.45 * release, amount);
                    p.blade = mix(p.blade, 0.0, amount);
                    p.spread = mix(p.spread, 0.09, amount);
                    p.wind = mix(p.wind, 0.51, amount);
                }
            };
        } else {
            {
                let amount = cast;
                if amount > 0.0 {
                    p.pelvis = mix(p.pelvis, -0.23 + 0.43 * drive - 0.09 * follow, amount);
                    p.shift = mix(p.shift, -0.061 + 0.138 * drive - 0.023 * follow, amount);
                    p.lean = mix(
                        p.lean,
                        if wave {
                            -0.18 + drive * 0.64
                        } else {
                            -0.14 + 0.41 * drive
                        },
                        amount,
                    );
                    p.arm = mix(
                        p.arm,
                        if wave {
                            2.47 - release * 1.61
                        } else {
                            (if sky { 2.54 } else { 1.89 }) - 0.57 * release
                        },
                        amount,
                    );
                    p.elbow = mix(p.elbow, 0.79 - 0.58 * snap + 0.18 * follow, amount);
                    p.blade = mix(
                        p.blade,
                        (if wave {
                            2.14 - snap * 2.68
                        } else {
                            1.91 - snap * 1.92
                        }) - 0.25 * follow,
                        amount,
                    );
                    p.off = mix(
                        p.off,
                        if wave {
                            1.67 - release * 1.96
                        } else {
                            if sky {
                                2.21
                            } else {
                                1.4 - 1.63 * release
                            }
                        },
                        amount,
                    );
                    p.bend = mix(p.bend, if wave { 0.93 } else { 0.62 }, amount);
                    p.spread = mix(
                        p.spread,
                        0.18 + (if wave { 0.0 } else { 0.45 * lift }),
                        amount,
                    );
                    p.crouch = mix(
                        p.crouch,
                        0.088
                            + 0.049 * lift * (1.0 - drive)
                            + (if wave { 0.068 } else { -0.042 }) * drive
                            + 0.059 * follow,
                        amount,
                    );
                    p.twist = mix(
                        p.twist,
                        0.71 - 1.27 * drive
                            - 0.29 * follow
                            - (if attack == attack::MIRROR as f64 {
                                0.56 * arc(progress * 1.6)
                            } else {
                                0.0
                            }),
                        amount,
                    );
                    p.look = mix(p.look, if sky { 0.31 * lift } else { 0.0 }, amount);
                    p.wind = mix(p.wind, 0.76 + 0.16 * follow, amount);
                }
            };
        }
    } else if !active(length) && !(active(e.leader) && active(e.slot)) {
        let slam = attack == attack::SLAM as f64 || attack == attack::WALL as f64;
        let rush = attack == attack::RUSH as f64
            || attack == attack::BLINK as f64
            || attack == attack::FEINT as f64;
        let leap = attack == attack::HOWL as f64 || attack == attack::POUNCE as f64;
        // Advance each link on its own clock, all converging at tell == 0.
        let lead = if duelist {
            0.81
        } else {
            if heavy {
                1.3
            } else {
                1.06
            }
        };
        let link = |start: f64, end: f64| {
            if active(e.tell) {
                smooth((start - left / lead) / (start - end))
            } else {
                after_hit
            }
        };
        let drive = link(if slam { 6.2 } else { 5.4 }, 1.65);
        let twist = link(4.5, 0.93);
        let shoulder = link(3.8, 0.62);
        let extend = link(2.96, 0.34);
        let flick = link(2.28, 0.0);
        let follow = if active(e.tell) {
            0.0
        } else {
            pulse(
                incoming,
                0.022,
                0.104,
                0.126,
                if heavy { 0.31 } else { 0.23 },
            )
        };
        let land = if active(e.tell) {
            0.0
        } else {
            if heavy {
                pulse(incoming, 0.0, 0.063, 0.079, 0.289)
            } else {
                pulse(incoming, 0.0, 0.044, 0.061, 0.194)
            }
        };
        let false_step = if attack == attack::FEINT as f64 {
            arc((left - 19.0) / 14.0)
        } else {
            0.0
        };
        let tension = wind;
        if leap {
            {
                let amount = tension;
                if amount > 0.0 {
                    p.lean = mix(p.lean, 0.49, amount);
                    p.crouch = mix(p.crouch, 0.178, amount);
                    p.wind = mix(p.wind, 0.78, amount);
                    p.look = mix(p.look, 0.146, amount);
                }
            };
        } else if attack == attack::BRACE as f64 {
            {
                let amount = tension;
                if amount > 0.0 {
                    p.lean = mix(p.lean, 0.49, amount);
                    p.crouch = mix(p.crouch, 0.125, amount);
                    p.arm = mix(p.arm, 0.93, amount);
                    p.elbow = mix(p.elbow, 1.07, amount);
                    p.off = mix(p.off, 1.58, amount);
                    p.bend = mix(p.bend, 0.18, amount);
                    p.blade = mix(p.blade, 0.13, amount);
                }
            };
        } else if attack == attack::WALL as f64 && left > 14.0 {
            {
                let amount = tension;
                if amount > 0.0 {
                    p.lean = mix(p.lean, 0.17, amount);
                    p.crouch = mix(p.crouch, 0.135, amount);
                    p.arm = mix(p.arm, 1.13, amount);
                    p.elbow = mix(p.elbow, 0.73, amount);
                    p.off = mix(p.off, 1.45, amount);
                    p.bend = mix(p.bend, 0.46, amount);
                    p.blade = mix(p.blade, 1.44, amount);
                }
            };
        } else {
            {
                let amount = tension;
                if amount > 0.0 {
                    p.arm = mix(
                        p.arm,
                        if duelist {
                            -0.45
                        } else {
                            if slam {
                                2.23
                            } else {
                                if rush {
                                    0.23
                                } else {
                                    1.98
                                }
                            }
                        },
                        amount,
                    );
                    p.elbow = mix(p.elbow, 1.06, amount);
                    p.off = mix(p.off, if rush { 1.43 } else { 1.28 }, amount);
                    p.bend = mix(p.bend, 1.26, amount);
                    p.blade = mix(
                        p.blade,
                        if duelist {
                            -0.47
                        } else {
                            if slam {
                                2.41
                            } else {
                                if rush {
                                    0.04
                                } else {
                                    2.29
                                }
                            }
                        },
                        amount,
                    );
                    p.sweep = mix(p.sweep, -0.54, amount);
                    p.twist = mix(p.twist, if heavy { -0.94 } else { -0.71 }, amount);
                    p.pelvis = mix(p.pelvis, if heavy { 0.34 } else { 0.24 }, amount);
                    p.lean = mix(
                        p.lean,
                        if slam {
                            -0.17
                        } else {
                            0.43 - 0.58 * false_step
                        },
                        amount,
                    );
                    p.crouch = mix(
                        p.crouch,
                        (if heavy { 0.206 } else { 0.166 }) - 0.112 * false_step,
                        amount,
                    );
                    p.shift = mix(p.shift, -0.055, amount);
                    p.wind = mix(p.wind, 0.78, amount);
                }
            };
        }
        if false_step > 0.0 {
            {
                let amount = false_step;
                if amount > 0.0 {
                    p.arm = mix(p.arm, 2.15, amount);
                    p.elbow = mix(p.elbow, 0.63, amount);
                    p.blade = mix(p.blade, 2.31, amount);
                }
            };
        }
        {
            let amount = drive;
            if amount > 0.0 {
                p.shift = mix(p.shift, 0.085, amount);
                p.lean = mix(p.lean, if slam { 0.68 } else { 0.57 }, amount);
                p.crouch = mix(p.crouch, 0.116, amount);
                p.pelvis = mix(p.pelvis, -0.213, amount);
                p.wind = mix(p.wind, 1.0, amount);
            }
        };
        let twin = e.kind == 6.0 && m.boss_id == 7.0;
        // The curved twin blades and the floating keepers have different reach.
        let floating = e.kind == 6.0 && [1.0, 3.0, 8.0].contains(&m.boss_id);
        let contact_twist = if twin {
            0.54
        } else {
            if floating {
                0.24
            } else {
                if duelist {
                    -0.05
                } else {
                    if slam {
                        -0.15
                    } else {
                        0.04
                    }
                }
            }
        };
        {
            let amount = twist;
            if amount > 0.0 {
                p.twist = mix(p.twist, contact_twist, amount);
                p.off = mix(p.off, if slam { 1.27 } else { -0.93 }, amount);
            }
        };
        {
            let amount = shoulder;
            if amount > 0.0 {
                p.arm = mix(p.arm, if slam { 0.82 } else { 1.48 }, amount);
                p.spread = mix(p.spread, 0.12, amount);
            }
        };
        {
            let amount = extend;
            if amount > 0.0 {
                p.elbow = mix(p.elbow, if slam { 0.21 } else { 0.12 }, amount);
                p.bend = mix(p.bend, 0.54, amount);
            }
        };
        {
            let amount = flick;
            if amount > 0.0 {
                p.blade = mix(
                    p.blade,
                    if twin {
                        -0.84
                    } else {
                        if slam {
                            -0.31
                        } else {
                            -0.089
                        }
                    },
                    amount,
                );
                p.sweep = mix(p.sweep, if duelist { 0.28 } else { 0.04 }, amount);
            }
        };
        if heavy && !active(e.tell) {
            p.impact = pulse(incoming, 0.015, 0.081, 0.094, 0.201)
                - 0.31 * pulse(incoming, 0.147, 0.22, 0.234, 0.31);
        }
        p.crouch += (if heavy { 0.094 } else { 0.031 }) * land;
        p.lean += (if heavy { 0.139 } else { 0.081 }) * land;
        p.twist += 0.39 * follow;
        p.pelvis += 0.124 * follow;
        p.blade += (if slam { 0.23 } else { -0.34 }) * follow;
        p.sweep += (if duelist { 0.84 } else { 0.43 }) * follow;
        p.arm -= 0.19 * follow;
        p.counter = shoulder - 0.61 * follow;
    }
}

// The hook leads with its inside edge. Fold the free arm under the
// chin on the way in and fling it back as the sickle crosses the body.
fn sickle(p: &mut Stance, m: MonsterFrame) {
    let e = m.e;
    let fraction = m.fraction;
    let t = if active(e.tell) {
        (fraction - e.tell) / FPS
    } else {
        m.incoming
    };
    let coil = pulse(t, -f64::max(e.windup / FPS, 0.32), -0.26, -0.145, -0.042);
    let launch = pulse(t, -0.125, -0.012, 0.04, 0.226);
    let hook = pulse(t, -3.0 / 60.0, 0.0, 2.0 / 60.0, 0.205);
    let carry = pulse(t, 2.0 / 60.0, 0.084, 0.093, 0.261);
    // Show a false rise, then disappear below the hook before springing.
    let feint = pulse(t, -0.43, -0.34, -0.31, -0.206);
    p.shift += -0.106 * coil + 0.142 * launch;
    p.crouch += 0.135 * coil - 0.058 * feint - 0.085 * launch + 0.094 * carry;
    p.lean += 0.32 * coil - 0.29 * feint + 0.28 * launch - 0.28 * carry;
    p.look += 0.15 * coil;
    p.pelvis += -0.32 * coil + 0.46 * launch - 0.32 * carry;
    p.twist += -1.09 * coil - 0.37 * launch + 0.66 * carry;
    p.arm += -1.84 * coil + 0.63 * launch - 0.72 * carry;
    p.elbow += 0.47 * coil - 0.54 * hook;
    p.blade += 1.73 * coil - 0.69 * hook - 0.64 * carry;
    p.sweep += -0.84 * coil + 0.84 * carry;
    // Hide the hook behind the cocked elbow, then snap the wrist
    // across the ankles while the free hand flies out for balance.
    p.bank += 0.43 * coil - 0.39 * hook + 0.18 * carry;
    p.off += 2.78 * coil - 0.62 * launch;
    p.bend += 0.94 * coil - 0.44 * launch;
    p.spread += 0.67 * launch;
    p.sweep -= 0.43 * hook;
    p.open = launch;
    p.left += 0.201 * launch;
    p.heel += 0.14 * launch;
    p.right_pitch -= 0.86 * launch;
    p.wind += 0.81 * launch;
    p.brake = carry;
}

// Private keeper clip in rig.rs, after the two distance-driven gaits.
// Layer it over the live attack so a seal can break mid-draw or mid-slam.
pub(super) const BROKEN_GUARD: f64 = 11.0;
const RECOIL_DURATION: f64 = 0.432;
const LORD_SETTLE_DURATION: f64 = 0.298;
fn breaks_guard(mark: Mark) -> bool {
    mark.present
        && (mark.kind == fx::TIDE as f64
            || mark.kind == fx::PARRY as f64
            || mark.kind == fx::RIPOSTE as f64
            || signature_impact(mark))
}

// Lean into the approaching cut, then yield onto the back boot. The
// odachi clip drives its own spine, but shares the stance's hip travel.
fn brace_lord(p: &mut Stance, m: MonsterFrame) {
    let approach = m.approach;
    let hit = m.hit;
    let wound = m.wound;
    let contact = hit.present && blade_strike(hit.kind) && wound < 0.196;
    if approach.is_nan() && !contact {
        return;
    }
    let strength = if m.reduced { 0.52 } else { 1.0 };
    let meet = strength
        * (if !approach.is_nan() {
            smooth((1.0 - approach) / 0.83)
        } else {
            1.0 - smooth(wound / 0.067)
        });
    let catch_weight = if contact {
        strength
            * (if hit.kind == fx::CUT as f64 && hit.damage >= 0.0 {
                0.36
            } else {
                1.0
            })
            * pulse(wound, 0.0, 0.056, 0.088, 0.196)
    } else {
        0.0
    };

    let shift = 0.069 * meet - 0.127 * catch_weight;
    let sink = 0.105 * meet + 0.087 * catch_weight;
    let pitch = 0.46 * meet - 0.69 * catch_weight;
    let turn = 0.44 * meet - 0.51 * catch_weight;
    p.shift += shift;
    p.crouch += sink;
    p.lean += pitch;
    p.pelvis += turn;
    if p.meta.action.present {
        p.meta.action.pitch += pitch;
        p.meta.action.pelvis += turn;
        p.meta.action.twist -= 0.27 * meet;
        p.meta.action.shift += shift;
        p.meta.action.sink += sink;
    }
}

// Continue past the odachi clip or the guard recoil. Reverse the
// shoulder once, then pass a smaller return through the cape and mane.
fn settle_lord(p: &mut Stance, t: f64) {
    let shoulder =
        pulse(t, -0.105, -0.015, 0.012, 0.126) - 0.42 * pulse(t, 0.063, 0.146, 0.162, 0.263);
    let cloth = pulse(t, -0.064, 0.032, 0.061, 0.171)
        - 0.38 * pulse(t, 0.125, 0.192, 0.207, LORD_SETTLE_DURATION);
    p.bank += 0.15 * shoulder;
    p.twist -= 0.21 * shoulder;
    p.lean -= 0.084 * shoulder;
    p.arm += 0.095 * shoulder;
    p.brake += 0.54 * shoulder;
    p.whip += 0.47 * cloth;
    p.wind += 0.29 * cloth;
}

fn lord_counter(p: &mut Stance, t: f64, strength: f64) {
    // reactionTime holds the first 60 Hz drawing. Get the chest and
    // guard apart on that drawing, then rejoin the authored boot skid.
    let weight = strength * pulse(t, 0.0, 1.0 / 60.0, 0.363, RECOIL_DURATION);
    if !active(weight) {
        return;
    }
    let shock = pulse(t, 0.0, 1.0 / 60.0, 0.022, 0.102);
    // The mask leads the breastplate. Arrest the blade at the bottom
    // of its return while the shoulders start to right themselves.
    let snap = pulse(t, 0.0, 1.0 / 60.0, 0.036, 0.113);
    let arch = pulse(t, 0.028, 0.094, 0.119, 0.19);
    let drag_blade = pulse(t, 0.157, 0.246, 0.328, 0.411);
    p.meta.recoil = Recoil {
        phase: (t + 0.014 * shock) / RECOIL_DURATION,
        weight,
        snap,
        arch,
        drag: drag_blade,
        present: true,
    };

    // Free the point before the breastplate takes the full impulse.
    if p.meta.strike.present {
        p.meta.strike.plant *= f64::powi(1.0 - weight, 3);
    }

    if p.meta.kneel.present {
        p.meta.kneel.weight *= 1.0 - weight;
    }
    // The back heel digs in. Keep the front sole flat for the skid,
    // then pick it up to make the correcting step under the guard.
    let skid = pulse(t, 0.036, 0.147, 0.23, 0.335);
    let step = f64::powi(arc((t - 0.23) / 0.105), 2);
    let drag = pulse(t, 0.017, 0.112, 0.166, 0.245);
    let lash = pulse(t, 0.073, 0.147, 0.172, 0.253);
    let haul = pulse(t, 0.316, 0.377, 0.386, RECOIL_DURATION);
    let settle = pulse(t, 0.288, 0.327, 0.341, 0.398);
    {
        let amount = weight;
        if amount > 0.0 {
            p.right = mix(p.right, -0.233 - 0.048 * drag, amount);
            p.right_z = mix(p.right_z, 0.049 + 0.024 * drag, amount);
            p.left = mix(p.left, 0.252 - 0.301 * skid, amount);
            p.left_z = mix(p.left_z, -0.052 + 0.055 * skid, amount);
            p.heel = mix(p.heel, 0.0, amount);
            p.toe = mix(p.toe, 0.119 * step, amount);
            p.right_pitch = mix(p.right_pitch, 0.0, amount);
            p.left_pitch = mix(p.left_pitch, 0.31 * step, amount);
            p.impact = mix(p.impact, 0.92 * settle, amount);
            p.brake = mix(
                p.brake,
                0.81 * shock + 1.34 * arch - 0.94 * haul + 1.12 * settle,
                amount,
            );
            p.counter = mix(p.counter, pulse(t, 0.053, 0.11, 0.14, 0.237), amount);
            p.wind = mix(p.wind, 0.14 + 0.72 * arch + 0.84 * haul, amount);
            p.whip = mix(
                p.whip,
                -1.71 * lash + 1.18 * pulse(t, 0.213, 0.292, 0.318, 0.416),
                amount,
            );
        }
    };
    roll_heel(p, 0.32 * weight * drag);
}

// Work in the defender's frame (+X faces the hero). The weapon reaches
// the ribs first, then the head trails and the feet catch the weight.
// Use the same first beats for a killing blow and a surviving target.
fn directional_hit(hit: f64) -> bool {
    hit == fx::CUT as f64
        || hit == fx::FINISH as f64
        || hit == fx::TIDE as f64
        || hit == fx::BOLT as f64
        || hit == fx::DASH as f64
        || hit == fx::RIPOSTE as f64
}

fn road_impact(
    p: &mut Stance,
    kind: f64,
    hit: f64,
    rising: bool,
    t: f64,
    strength: f64,
    critical: bool,
) {
    let oni = kind == 6.0;
    let force = strength
        * (if oni {
            0.61
        } else {
            if kind == 4.0 {
                0.75
            } else {
                1.0
            }
        });
    let beat = |a: f64, b: f64, c: f64, d: f64| force * pulse(t, a, b, c, d);
    let ribs = beat(-0.011, 0.025, 0.044, 0.132);
    let head = beat(0.0, 0.046, 0.058, 0.153);
    let catch_step = beat(0.082, 0.163, 0.181, 0.284);
    // Bolt arrests the stride. Two diminishing contractions at the
    // shoulders precede a late buckle, with the belt still over the feet.
    if hit == fx::BOLT as f64 {
        let lock = beat(0.0, 0.024, 0.129, 0.224);
        let jerk = beat(0.0, 0.024, 0.039, 0.077) - 0.79 * beat(0.056, 0.089, 0.101, 0.135)
            + 0.46 * beat(0.117, 0.146, 0.157, 0.203);
        let buckle = beat(0.151, 0.213, 0.224, 0.289);
        {
            let amount = lock;
            if amount > 0.0 {
                p.lean = mix(p.lean, -0.09, amount);
                p.crouch = mix(p.crouch, 0.035, amount);
                p.roll = mix(p.roll, 0.0, amount);
                p.heel = mix(p.heel, 0.0, amount);
                p.toe = mix(p.toe, 0.0, amount);
            }
        };
        p.twist += 0.87 * jerk;
        p.bank -= 0.49 * jerk;
        p.lean += 0.39 * buckle - 0.21 * jerk;
        p.look += 0.36 * jerk - 0.23 * buckle;
        p.crouch += 0.14 * buckle;
        p.arm += 0.55 * jerk;
        p.off += 1.06 * lock - 0.56 * jerk;
        p.bend -= 0.81 * lock;
        p.spread += 0.78 * lock;
        p.brake += jerk;
        if oni {
            // Draw the forward boot in to leave room for the heavy belt
            // to rise. A full split would cap the lift in the leg solve.
            p.left -= 0.17 * lock;
            p.toe += 0.056 * beat(0.0, 0.021, 0.028, 0.061);
        }
        if kind == 1.0 || kind == 4.0 {
            p.meta.stagger_step = lock;
        }
        return;
    }
    // Carry the impact direction into the extremities after the ribs
    // have stopped. The wolf's shoulder rotation is solved in wolfGait.
    let up = hit == fx::TIDE as f64 || hit == fx::RIPOSTE as f64 || rising;
    let direction = if hit == fx::FINISH as f64 {
        -1.0
    } else {
        if up {
            1.0
        } else {
            0.0
        }
    };
    let follow = beat(0.014, 0.059, 0.081, 0.203);
    if kind == 1.0 {
        p.off += (if active(direction) { direction } else { -0.65 }) * 1.13 * follow;
        p.blade += 0.81 * direction * follow;
        p.right_pitch -= 0.48 * follow;
    } else if kind == 2.0 {
        p.look += 0.39 * direction * follow;
        p.shift -= 0.09 * ribs;
        p.bank += 0.37 * (if active(direction) { direction } else { -1.0 }) * follow;
    } else if kind == 3.0 {
        p.yaw += 0.51 * (if active(direction) { direction } else { 1.0 }) * ribs;
        p.roll += 0.37 * direction * follow;
    } else if kind == 4.0 {
        p.pelvis -= 0.35 * ribs;
        p.arm -= 0.68 * direction * follow;
        p.sweep += 0.61 * follow;
        p.crouch += 0.074 * catch_step;
    }
    if hit == fx::FINISH as f64 {
        let crush = beat(0.0, 0.068, 0.094, 0.197);
        p.lean += 0.81 * crush - 0.32 * catch_step;
        p.roll -= 0.21 * ribs;
        p.look -= 0.43 * head;
        p.bank -= 0.38 * crush;
        p.crouch += 0.19 * crush;
        p.blade -= 0.83 * crush;
        if kind == 3.0 {
            p.lift -= 0.27 * crush;
        }
    } else if up {
        let wave = hit == fx::TIDE as f64;
        let launch = if wave {
            beat(0.0, 0.089, 0.098, 0.204)
        } else {
            beat(0.0, 0.084, 0.097, 0.184)
        };
        p.roll += (if wave { 0.51 } else { 0.27 }) * launch;
        p.lean += -0.54 * ribs + 0.38 * catch_step;
        p.look += 0.49 * head - 0.21 * catch_step;
        p.twist += 0.45 * ribs;
        p.crouch += 0.117 * catch_step - 0.066 * launch;
        p.lift += (if wave { 0.49 } else { 0.117 }) * launch;
        if oni {
            air_recoil(p, launch, smooth((t - 0.03) / 0.11), false);
        }
        if wave {
            p.knockback = 0.31 * beat(0.0, 0.135, 0.17, 0.289);
            p.toe += 0.119 * launch;
            p.right_pitch -= 0.62 * launch;
            p.off += 0.83 * launch;
            p.brake += launch - catch_step;
        }
    } else {
        p.twist -= 0.78 * ribs - 0.29 * catch_step;
        p.head_turn -= 0.52 * head - 0.16 * catch_step;
        p.bank += 0.34 * ribs;
        p.shift -= 0.059 * ribs;
        p.roll += 0.13 * ribs;
    }
    // Snap along the crossing, then let the head and weapon overshoot
    // the stopped breastplate. Keep the vertical component of crits.
    if hit == fx::DASH as f64 || critical {
        let snap = beat(0.0, 0.021, 0.044, 0.119);
        let side = if up { 1.0 } else { -1.0 };
        p.lean -= (if hit == fx::DASH as f64 { 0.67 } else { 0.32 }) * snap - 0.24 * catch_step;
        p.twist += side * (0.54 * snap - 0.42 * catch_step);
        p.head_turn += side * 0.37 * head;
        p.shift -= 0.054 * snap;
        p.off -= 0.75 * follow;
        p.brake += snap - 0.46 * catch_step;
        if kind == 1.0 || kind == 4.0 {
            p.arm += 0.85 * snap;
            p.elbow += 0.34 * follow;
        }
    }
}

// Local +X faces the player. Let the rear foot clear the ground before
// taking the weight, then recover it under the belt as the ribs unfold.
fn stagger_weight(p: &mut Stance, kind: f64, t: f64, strength: f64) {
    let fold = strength * pulse(t, 0.027, 0.092, 0.12, 0.244);
    let step = strength * pulse(t, 0.038, 0.129, 0.201, 0.289);
    let heel = strength
        * (f64::powi(arc((t - 0.038) / 0.091), 2) + 0.6 * f64::powi(arc((t - 0.201) / 0.088), 2));
    p.lean += 0.56 * fold;
    p.look -= 0.26 * fold;
    p.crouch += 0.081 * fold;
    p.shift -= 0.094 * step;
    p.right -= 0.16 * step;
    p.heel += 0.088 * heel;
    p.right_pitch -= 0.46 * heel;
    p.brake += fold - 0.53 * step;
    if kind == 1.0 || kind == 4.0 {
        p.meta.stagger_step = f64::max(f64::max(p.meta.stagger_step, step), heel);
    }
}

fn stagger(p: &mut Stance, m: MonsterFrame, strength: f64) -> bool {
    let t = m.wound;
    let e = m.e;
    let beat =
        |start: f64, peak: f64, hold: f64, end: f64| strength * pulse(t, start, peak, hold, end);
    match e.kind as i32 {
        1 => {
            let snap = beat(-0.012, 0.019, 0.043, 0.116);
            let flail = beat(0.0, 0.054, 0.076, 0.169);
            let catch_step = beat(0.07, 0.14, 0.164, 0.283);
            p.meta.stagger_step = beat(-0.002, 0.038, 0.141, 0.282);
            p.lean += -1.39 * snap + 0.46 * catch_step;
            p.twist += -0.97 * snap + 0.51 * catch_step;
            p.bank += 0.62 * flail - 0.29 * catch_step;
            p.look += 0.41 * flail;
            p.arm += 1.29 * flail - 0.68 * catch_step;
            p.off += 2.62 * snap + 1.12 * flail;
            p.spread += 0.87 * flail;
            p.blade += 1.37 * flail;
            p.shift -= 0.082 * snap;
            p.toe += 0.135 * flail;
            p.left_pitch -= 0.71 * flail;
            p.heel += 0.058 * catch_step;
            p.crouch += 0.088 * catch_step;
            return true;
        }
        2 => {
            let hop = beat(-0.005, 0.054, 0.068, 0.143);
            let twist = beat(-0.014, 0.027, 0.054, 0.13) - 0.46 * beat(0.082, 0.149, 0.171, 0.267);
            let step = beat(0.078, 0.132, 0.172, 0.287);
            p.look += 0.36 * twist;
            p.twist += 0.86 * twist;
            p.crouch += 0.12 * step;
            p.meta.scramble = Scramble { hop, twist, step };
            return true;
        }
        3 => {
            let fold = beat(-0.012, 0.024, 0.068, 0.112);
            let dip = beat(0.013, 0.106, 0.123, 0.269);
            p.lift -= 0.31 * dip;
            p.roll -= 0.67 * fold - 0.22 * dip;
            p.bank += 0.48 * fold;
            p.look += 0.34 * fold;
            p.meta.collapse = Collapse {
                age: t,
                strength,
                present: true,
            };
            return true;
        }
        4 => {
            let body = beat(-0.003, 0.084, 0.112, 0.236);
            let drag = beat(0.045, 0.138, 0.169, 0.29);
            p.meta.stagger_step = body;
            p.lean += -0.69 * body + 0.43 * drag;
            p.twist += -0.93 * body + 0.34 * drag;
            p.bank += 0.32 * body;
            p.shift -= 0.082 * body;
            p.crouch += 0.104 * drag;
            p.arm -= 0.85 * drag;
            p.sweep += 0.53 * body;
            p.blade -= 1.19 * drag;
            p.off += 0.72 * body;
            return true;
        }
        6 => {
            {
                // The shoulder reacts on the first held drawing. A rising cut
                // opens the guard upwards, a cleave drives the ribs into the hip.
                // Leave the boulder catch and committed odachi arcs on their clips.
                let slash = m.hit.kind == fx::CUT as f64 || m.hit.kind == fx::FINISH as f64;
                let check_edge = if slash && !active(e.tell) && m.incoming >= 0.52 {
                    beat(-0.012, 1.0 / 60.0, 0.054, 0.156)
                } else {
                    0.0
                };
                let direction = if m.rising_cut { -1.0 } else { 1.0 };
                // Cancel the generic stage recoil at the boots while the keeper
                // is braced. Give ground with a step only after the initial catch.
                if (m.boss_id == 0.0 || m.boss_id == 2.0)
                    && !active(e.tell)
                    && !active(e.retreat)
                    && m.incoming >= 0.52
                {
                    let recoil = ease(t / 0.059) * (1.0 - ease((t - 0.063) / 0.21));
                    // A held target stays at its pre-hit mark until the blade
                    // arrives. Cancel only the recoil actually shown on the road.
                    let held = if m.boss_id == 2.0 && m.hit.held.present {
                        m.hit.before
                    } else {
                        Pose::default()
                    };
                    let travel = if held.present {
                        f64::min(0.078 * recoil, f64::max(0.0, m.p.x - held.x))
                    } else {
                        if m.hit.present && !active(m.hit.damage) {
                            0.0
                        } else {
                            0.078 * recoil
                        }
                    };
                    p.meta.ground_travel = -travel / m.p.size;
                }
                if m.boss_id == 0.0 {
                    let shoulder = beat(-0.012, 0.046, 0.073, 0.197);
                    let sink = beat(0.022, 0.109, 0.141, 0.289);
                    p.bank -= 0.43 * shoulder;
                    p.twist += 0.62 * shoulder - 0.26 * sink;
                    p.lean -= 0.65 * shoulder - 0.19 * sink;
                    p.shift -= 0.099 * shoulder;
                    p.crouch += 0.096 * sink;
                    p.arm += 0.31 * sink;
                    p.brake += shoulder - 0.54 * sink;
                    p.lean -= 0.18 * check_edge;
                    p.bank += direction * 0.21 * check_edge;
                    p.crouch += direction * 0.042 * check_edge;
                    p.off += 0.48 * check_edge;
                    p.spread += 0.23 * check_edge;
                    return true;
                }
                if m.boss_id == 2.0 {
                    if breaks_guard(m.hit) {
                        lord_counter(p, t, if m.reduced { 0.52 } else { 1.0 });
                        return true;
                    }
                    // Turn the near pauldron in first. Catch on the rear boot,
                    // brake the lead sole a beat later and press back behind the steel.
                    let check = beat(-0.014, 0.021, 0.049, 0.144);
                    let brace = beat(-0.008, 0.032, 0.116, 0.208);
                    let skid = beat(0.014, 0.086, 0.13, 0.247);
                    let reset = beat(0.118, 0.177, 0.194, 0.278);
                    let lateral = m.hit.kind == fx::DASH as f64;
                    let turn = if lateral { -1.0 } else { direction };
                    p.twist += turn * (0.86 * check - 0.19 * reset);
                    p.head_turn -= turn * 0.38 * skid;
                    p.lean -= (if lateral {
                        0.82
                    } else {
                        if m.rising_cut {
                            0.48
                        } else {
                            0.0
                        }
                    }) * check;
                    p.lean += if m.hit.kind == fx::FINISH as f64 {
                        0.65 * skid
                    } else {
                        0.0
                    };
                    p.pelvis -= 0.34 * brace;
                    p.bank += 0.36 * check - 0.19 * reset;
                    p.lean += 0.29 * check - 0.17 * skid + 0.14 * reset - 0.47 * check_edge;
                    p.bank += direction * 0.23 * check_edge;
                    p.crouch += (direction * 0.048 - 0.034) * check_edge;
                    p.shift += -0.103 * brace + 0.057 * reset;
                    p.crouch += 0.075 * check + 0.117 * skid + 0.039 * reset;
                    if !slash && m.hit.kind != fx::DASH as f64 {
                        p.right -= 0.057 * brace;
                        p.left -= 0.041 * skid;
                    }
                    p.toe += 0.026 * reset;
                    p.blade += 1.54 * brace + 0.27 * reset;
                    p.sweep -= 0.33 * brace;
                    p.arm += 0.42 * brace;
                    p.arm += 0.75 * check_edge;
                    p.blade += 1.08 * check_edge;
                    p.elbow -= 0.25 * brace;
                    p.brake += check - 0.64 * reset;
                    p.whip += turn * (0.85 * skid - 0.47 * reset);
                    return true;
                }
            }
        }
        _ => {}
    }
    false
}

pub(super) fn monster_stance(m: MonsterFrame) -> Stance {
    let e = m.e;
    let time = m.time;
    let prev = m.prev;
    let wound = m.wound;
    let fraction = m.fraction;
    let lord = e.kind == 6.0 && m.boss_id == 2.0;
    let oni = e.kind == 6.0 && m.boss_id == 0.0;
    let mut p = ready();
    // Use phase in cycles so instance separation is independent of gait rate.
    let offset = frac(e.id * 0.38196601125);
    let phase = time + (offset * TAU) / 5.0;
    let swing = f64::sin(phase * 5.0);
    let walk_speed = if e.kind == 6.0 { 1.37 } else { 1.62 };
    let age = lord_cut_age(m);
    let executing = !age.is_nan();
    // The road can already be retreating on a checked strike. A walk
    // cycle here would move the ankles underneath the planted weapon.
    let walking = !active(e.tell)
        && !active(e.retreat)
        && !active(e.open)
        && !active(e.stun)
        && !executing
        && !((oni || lord) && e.attack == attack::SLAM as f64 && m.incoming < 0.45)
        && (!prev.present || prev.x > e.x);
    p.yaw = -0.51;
    p.twist += 0.043 * swing;
    p.lean += 0.021 * f64::sin(phase * 5.0 - 0.76);
    p.crouch += 0.018 * swing;
    p.arm = if e.kind == 6.0 { 0.15 } else { 0.53 };
    p.elbow = 0.73 + 0.08 * swing;
    p.blade = 0.74 + 0.11 * swing;
    if e.kind == 2.0 {
        // A single distance clock drives all four paws once the stage has
        // both the wolf's position and this frame's road displacement.
        p.yaw = -0.37;
        p.twist = 0.0;
        p.pelvis = 0.0;
        p.lean = 0.0;
        let t = if active(e.tell) {
            (fraction - e.tell) / FPS
        } else {
            m.incoming
        };
        // Alternate low stalkers and high vaulters. The slot survives the
        // formation breaking, so a wolf keeps its landing rhythm.
        let howl = e.attack == attack::HOWL as f64;
        let style = if howl {
            [-0.48, 1.0, -1.0, 0.45]
                .get(e.slot as usize)
                .copied()
                .unwrap_or(0.)
        } else {
            f64::sin(e.id * 2.4)
        };
        let spring = (if howl { 15.0 } else { 10.0 }) / FPS;
        let load = t + spring + 0.079 * style;
        let gather = (0.87 - 0.24 * style) * pulse(load, -0.32, -0.083, -0.014, 0.143);
        let land = (0.92 + 0.21 * style)
            * pulse(
                t,
                0.0,
                0.095 + 0.039 * style,
                0.135 + 0.039 * style,
                0.31 + 0.084 * style,
            );
        let flight = clamp((t + spring) / spring);
        let leap = f64::powi(arc(flight), 2);
        let pitch = (0.22 + 0.116 * style)
            * f64::sin(TAU * flight)
            * (1.0 - smooth((flight - 0.26) / 0.32))
            - 0.11 * pulse(t, -0.078, 0.0, 0.021, 0.126);
        p.meta.pounce = Pounce {
            gather,
            land,
            pitch,
            leap,
            style,
            present: true,
        };
        p.look = (0.28 + 0.21 * style) * gather - 0.21 * land;
        p.open = pulse(t, -spring, -0.09, -0.036, 0.028);
        p.head_turn = -0.24 * gather + 0.21 * land;
    } else if walking && oni {
        oni_step(&mut p, -m.p.x / m.p.size);
    } else if walking && !lord && e.kind > 4.0 {
        walk(&mut p, time * walk_speed + offset, 0.92, 0.82);
        let step = (time * walk_speed + offset) * TAU;
        p.blade = 1.08 + f64::sin(step) * 0.46;
    }
    if e.kind == 5.0
        || e.kind == 9.0
        || (e.kind == 6.0 && [1.0, 3.0, 6.0, 8.0].contains(&m.boss_id))
    {
        {
            p.yaw = -0.65;
            p.arm = 0.29 + 0.16 * swing;
            p.off = 0.57;
            p.bend = 0.83;
            p.elbow = 0.72;
            p.spread = 0.86;
            p.lean = 0.08;
            p.blade = 0.35;
            p.twist = 0.31;
            p.right = -0.19;
            p.left = -0.026;
            p.toe = 0.125 + 0.04 * swing;
            p.right_pitch = -0.63;
            p.left_pitch = -0.91;
        };
    }
    if e.kind == 5.0 || e.kind == 9.0 {
        // Narrow the hanging legs inside the pleated robe.
        {
            p.right = -0.094;
            p.left = -0.083;
            p.heel = 0.036;
            p.toe = 0.051;
            p.crouch = 0.018;
        };
    }
    if e.kind == 3.0 {
        {
            p.right = -0.17;
            p.left = -0.14;
            p.heel = 0.058;
            p.toe = 0.081;
            p.crouch = 0.093;
            p.lean = 0.4;
        };
    }
    if e.kind == 7.0 {
        {
            p.blade = 0.08;
            p.arm = 1.22;
            p.elbow = 0.47;
            p.sweep = 0.18;
            p.off = -0.3;
            p.bend = 2.19;
            p.twist = 0.48;
            p.spread = 0.08;
            p.lean = 0.13;
            p.crouch = 0.079;
            p.shift = -0.024;
        };
    }
    if e.kind == 8.0 {
        {
            p.off = 1.16;
            p.bend = 0.68;
            p.spread = 0.18;
            p.arm = -0.86;
            p.elbow = 1.05;
            p.blade = 1.99;
            p.sweep = -0.18;
            p.twist = -0.13;
            p.pelvis = 0.14;
            p.crouch = 0.101;
            p.lean = 0.23;
            p.right = -0.228;
            p.left = 0.218;
        };
    }
    if e.kind == 4.0 {
        {
            p.lean = 0.42;
            p.bank = 0.105;
            p.look = 0.12;
            p.shift = 0.034;
            p.arm = 0.44;
            p.elbow = 1.25;
            p.blade = 0.59 + 0.064 * swing;
            p.off = 0.13;
            p.bend = 0.84;
            p.spread = 0.39;
            p.right = -0.25;
            p.left = 0.257;
            p.crouch = 0.127 + 0.012 * swing;
        };
    }
    if e.kind == 5.0 {
        {
            p.lean = -0.085;
            p.blade = 1.12;
            p.sweep = 0.36;
            p.arm = 0.84;
            p.elbow = 0.89;
        };
    }
    if e.kind == 1.0 {
        {
            p.lean = 0.76;
            p.crouch = 0.17 + 0.014 * swing;
            p.bank = 0.045;
            p.twist = 0.42;
            p.look = 0.18;
            p.right = -0.236;
            p.left = 0.19;
            p.arm = 0.84;
            p.elbow = 0.65;
            p.blade = 0.04;
            p.sweep = 0.12;
            p.off = -1.67;
            p.bend = 0.71;
        };
    }
    if lord {
        let mut load = lord_stance(if m.reduced { 0.0 } else { time });
        if walking {
            let cycle = (1.28 - m.p.x) / (m.p.size * LORD_STRIDE);
            let weight = f64::sin(TAU * cycle);
            let plant = f64::powi(f64::cos(TAU * (cycle - 0.069)), 6);
            lord_step(&mut load, cycle, 1.0, 0.0);
            load.shift += 0.043 * weight;
            load.crouch += 0.052 * plant;
            load.lean += 0.147 + 0.114 * plant;
            load.pelvis -= 0.143 * weight;
            load.twist += 0.24 * f64::sin(TAU * (cycle - 0.074));
            load.bank -= 0.085 * weight;
            load.blade -= 0.057 * plant;
        }
        p = Stance {
            meta: p.meta,
            ..load
        };
    }
    if oni {
        // The simulation selects the move at x=478. Gather on the last
        // approach step, before the tell clock and warning ring start.
        let distance = mix(fallback(prev.x, e.x), e.x, fraction) - 478.0;
        // Two quick shoulder checks, then let the iron pull the wrist back.
        let beat = frac(phase * 0.79);
        let bounce =
            |f: f64| pulse(f, 0.0, 0.095, 0.12, 0.31) + 0.58 * pulse(f, 0.31, 0.39, 0.41, 0.61);
        let shrug = if m.reduced { 0.0 } else { bounce(beat) };
        let drag = if m.reduced {
            0.0
        } else {
            bounce(frac(beat - 0.074))
        };
        {
            let amount = if walking {
                smooth(1.0 - distance / 76.0)
            } else {
                1.0
            };
            if amount > 0.0 {
                p.yaw = mix(p.yaw, -0.65, amount);
                p.pelvis = mix(p.pelvis, 0.26, amount);
                p.twist = mix(p.twist, -0.51, amount);
                p.elbow = mix(p.elbow, 1.02, amount);
                p.off = mix(p.off, 0.18, amount);
                p.bend = mix(p.bend, 1.03, amount);
                p.spread = mix(p.spread, 0.42, amount);
                p.right = mix(p.right, -0.242, amount);
                p.left = mix(p.left, 0.352, amount);
                p.right_z = mix(p.right_z, 0.06, amount);
                p.left_z = mix(p.left_z, -0.06, amount);
                p.heel = mix(p.heel, 0.0, amount);
                p.toe = mix(p.toe, 0.0, amount);
                p.right_pitch = mix(p.right_pitch, 0.0, amount);
                p.left_pitch = mix(p.left_pitch, 0.0, amount);
                p.arm = mix(p.arm, -1.28 + 0.095 * shrug - 0.051 * drag, amount);
                p.blade = mix(p.blade, 2.62 + 0.12 * drag - 0.046 * shrug, amount);
                p.crouch = mix(p.crouch, 0.158 - 0.026 * shrug + 0.013 * drag, amount);
                p.bank = mix(p.bank, -0.098 * shrug + 0.06 * drag, amount);
                p.shift = mix(p.shift, -0.052 + 0.035 * shrug - 0.018 * drag, amount);
                p.lean = mix(p.lean, 0.43 + 0.087 * drag, amount);
                p.look = mix(p.look, 0.018 - 0.042 * shrug, amount);
            }
        };
    }
    if e.kind == 6.0 && !walking {
        if m.boss_id == 4.0 {
            {
                p.lean = 0.32;
                p.crouch = 0.124;
                p.arm = -0.25;
                p.blade = -0.14;
                p.off = 0.09;
                p.bend = 1.03;
                p.look = 0.105;
                p.twist = -0.21;
                p.pelvis = 0.12;
            };
        }
        if m.boss_id == 5.0 {
            {
                p.arm = 0.56 + 0.036 * swing;
                p.elbow = 1.03;
                p.blade = -0.29 + 0.035 * swing;
                p.lean = 0.12;
                p.twist = 0.16;
                p.off = -0.19;
            };
        }
        if m.boss_id == 7.0 {
            {
                p.off = -0.94;
                p.bend = 0.48;
                p.arm = 0.55;
                p.elbow = 0.72;
                p.blade = 0.35;
                p.spread = 0.39;
                p.twist = 0.04;
                p.look = 0.056;
            };
        }
        if m.boss_id == 1.0 || m.boss_id == 3.0 {
            {
                p.off = 1.32;
                p.bend = 0.59;
                p.spread = 0.41;
                p.arm = 0.21;
                p.elbow = 0.79;
                p.twist = -0.12;
                p.pelvis = 0.13;
                p.look = 0.039;
                p.blade = if m.boss_id == 1.0 { 0.18 } else { 0.37 };
            };
        }
        if m.boss_id == 6.0 {
            {
                p.lean = 0.21;
                p.look = 0.088 * swing;
                p.twist = 0.13 * swing;
            };
        }
        if m.boss_id == 8.0 {
            {
                p.arm = 0.039;
                p.elbow = 1.14;
                p.blade = 0.14;
                p.spread = 0.51;
                p.lean = 0.16;
            };
        }
    }
    let slam = (e.kind == 6.0 || e.kind == 4.0) && e.attack == attack::SLAM as f64;
    if executing {
        execution(&mut p, m, age);
    } else if e.kind == 1.0
        && e.attack == attack::SLASH as f64
        && !(active(e.leader) && active(e.slot))
    {
        sickle(&mut p, m);
    } else if !slam && e.kind != 2.0 && e.kind != 3.0 {
        monster_attack(&mut p, m);
        let ticks = e.tell - fraction;
        let attack = e.attack;
        let release = cast_frames(attack);
        if active(e.tell) && active(release) {
            let phase = if ticks > release {
                0.49 * clamp((e.windup - ticks) / f64::max(1.0, e.windup - release))
            } else {
                0.49 + 0.51 * (1.0 - ticks / release)
            };
            let cast = if m.slam_chain {
                smooth(((e.windup - ticks) / FPS - 0.181) / 0.094)
            } else {
                1.0
            };
            play(
                &mut p,
                motion::SPELL,
                phase,
                (if e.kind == 7.0 { 0.12 } else { 0.56 }) * cast,
            );
        } else if active(e.tell) && attack == attack::BRACE as f64 {
            play(
                &mut p,
                motion::GUARD,
                0.26,
                smooth((e.windup - ticks) / 6.0),
            );
        } else if !active(release)
            && !(active(e.leader) && active(e.slot))
            && (active(e.tell) || m.incoming < 0.31)
        {
            let rush = attack == attack::BLINK as f64 || attack == attack::RUSH as f64;
            let combo = fallback(m.combo, 1.0);
            let clip = if rush { motion::DASH } else { cut_clip(combo) };
            let contact = if rush { 0.29 } else { 0.42 };
            let loaded = if rush {
                0.14
            } else {
                if combo == 3.0 {
                    0.15
                } else {
                    0.21
                }
            };
            let lead = if rush { 0.17 } else { 0.3 };
            let phase = if active(e.tell) {
                if ticks > 6.0 {
                    loaded * smooth((e.windup - ticks) / f64::max(1.0, e.windup - 6.0))
                } else {
                    if ticks > 1.5 {
                        mix(loaded, lead, smooth(1.0 - (ticks - 1.5) / 4.5))
                    } else {
                        mix(lead, contact, release_curve(1.0 - ticks / 1.5, 0.0))
                    }
                }
            } else {
                mix(
                    contact,
                    1.0,
                    smooth((m.incoming - 2.0 / 60.0) / (0.31 - 2.0 / 60.0)),
                )
            };
            play(
                &mut p,
                clip,
                phase,
                smooth(phase / (if oni && rush { 0.075 } else { 0.14 }))
                    * (1.0 - smooth((phase - 0.68) / 0.32)),
            );
            if oni {
                // Let the club span the gap. Open the weapon arm outside the
                // horns and arrest the chest before it crowds the defender.
                let wind = pulse(phase, 0.0, loaded, lead, contact);
                let strike = pulse(phase, lead, contact, contact + 0.09, 0.71);
                let pull = pulse(phase, contact + 0.08, 0.64, 0.71, 0.94);
                p.meta.action.shift -= 0.046 * wind + 0.096 * strike + 0.074 * pull;
                p.meta.action.sink += 0.057 * wind + 0.064 * strike;
                p.meta.action.pitch -= 0.18 * wind + 0.16 * strike + 0.29 * pull;
                p.meta.action.edge_yaw += 0.39 * wind - 0.24 * pull;
                p.meta.action.bank += 0.24 * strike - 0.21 * pull;
                p.brake += p.meta.action.weight * (strike - 0.63 * pull);
            }
        }
    }
    if e.kind == 3.0 || e.kind == 9.0 {
        let beat = if e.kind == 3.0 {
            bat_beat(time, if m.reduced { 0.0 } else { e.id })
        } else {
            TAU * offset + time * 18.0
        };
        let heading = (if e.kind == 3.0 { -1.045 } else { -0.91 }) + 0.1 * f64::sin(phase * 2.0);
        p.yaw = heading;
        if !m.reduced && (e.kind == 3.0 || !active(e.tell)) {
            if e.kind == 3.0 {
                // Positive flap drives the wings down. The breast rises through
                // mid-stroke and coasts past the wrists before the slower return.
                let turn = f64::sin(3.7 * time + TAU * offset);
                let bank = turn * (0.27 + 0.13 * turn);
                p.lift = 0.174 * f64::sin(beat - 0.54) - 0.036 * turn;
                p.roll = 0.13 * f64::cos(beat) + 0.19 * bank;
                p.bank = bank;
                p.yaw += 0.37 * bank;
                p.lean += 0.26 * f64::cos(beat - 0.34);
                p.look += 0.12 * f64::cos(beat - 0.34);
            } else {
                p.roll = 0.079 * f64::cos(beat);
                p.lift = 0.033 * f64::sin(beat - 0.6);
            }
        }
        p.twist = 0.0;
        if e.kind == 3.0 {
            let t = if active(e.tell) {
                (fraction - e.tell) / FPS
            } else {
                m.incoming
            };
            if t > -0.39 && t < 0.27 {
                p.meta.dive = t;
                let dive = pulse(t, -0.26, -0.07, 0.0, 0.144);
                // The wing stroke drives the dive. Keep the muzzle on target.
                let flare = pulse(t, -0.39, -0.307, -0.261, -0.132);
                let recover = pulse(t, 0.0, 0.115, 0.15, 0.27);
                let bank = pulse(t, -0.376, -0.222, -0.164, -0.034)
                    - 0.81 * pulse(t, -0.08, 0.068, 0.091, 0.26);
                // Transfer suspension and roll on the same envelope as the wings.
                {
                    let amount = dive_weight(t);
                    if amount > 0.0 {
                        p.lean = mix(
                            p.lean,
                            0.26 - 0.45 * flare + 0.81 * dive - 0.43 * recover,
                            amount,
                        );
                        p.look = mix(p.look, 0.24 * dive - 0.21 * flare, amount);
                        p.open = mix(p.open, dive, amount);
                        p.bank = mix(p.bank, -0.26 * dive + 0.54 * bank, amount);
                        p.yaw = mix(p.yaw, heading + 0.33 * bank, amount);
                        p.roll = mix(p.roll, -0.28 * dive + 0.23 * bank, amount);
                        p.lift = mix(p.lift, 0.071 * bank + 0.126 * flare, amount);
                        p.pelvis = mix(p.pelvis, 0.0, amount);
                    }
                };
            }
        }
    }
    if active(e.retreat) && !executing {
        let lift = arc((e.retreat - fraction) / (if e.kind == 6.0 { 14.0 } else { 11.0 }));
        {
            let amount = lift;
            if amount > 0.0 {
                p.lean = mix(p.lean, -0.33, amount);
                p.twist = mix(p.twist, -0.42, amount);
                p.arm = mix(p.arm, 0.63, amount);
                p.elbow = mix(p.elbow, 0.86, amount);
                p.blade = mix(p.blade, 0.61, amount);
                p.left = mix(p.left, 0.071, amount);
                p.right = mix(p.right, -0.17, amount);
                p.heel = mix(p.heel, 0.073, amount);
                p.toe = mix(p.toe, 0.17, amount);
                p.off = mix(p.off, -0.58, amount);
                p.wind = mix(p.wind, -0.35, amount);
            }
        };
    }
    // Carry the exposed posture through the start of the Lord's retreat.
    // The open timer clears in one tick, before the shoulders have risen.
    let rising = if lord && active(e.retreat) && !m.reduced {
        1.0 - smooth((14.0 - e.retreat + fraction) / 4.0)
    } else {
        0.0
    };
    if active(e.open) || active(e.stun) || active(rising) {
        let club = if oni {
            smooth((m.incoming - 0.45) / 0.105)
        } else {
            0.0
        };
        let fold = if active(rising) {
            rising
        } else {
            if executing && !active(e.stun) {
                smooth((m.incoming - 0.32) / 0.2)
            } else {
                smooth((m.incoming - 0.053) / 0.154)
            }
        };
        {
            let amount = fold;
            if amount > 0.0 {
                p.lean = mix(p.lean, 0.47, amount);
                p.crouch = mix(p.crouch, 0.178, amount);
                p.look = mix(p.look, -0.23, amount);
                p.arm = mix(p.arm, mix(0.12, -1.06, club), amount);
                p.elbow = mix(p.elbow, 0.32, amount);
                p.blade = mix(p.blade, mix(-0.34, 2.55, club), amount);
                p.off = mix(p.off, 0.42, amount);
                p.bend = mix(p.bend, 0.29, amount);
                p.spread = mix(p.spread, 0.38, amount);
            }
        };
    }
    if slam {
        ground_slam(&mut p, m);
    }
    // A chained spell can replace the melee move on its contact tick.
    // Keep the last downward strike until the visible backstep begins.
    if e.kind == 6.0
        && e.attack == attack::WAVE as f64
        && (m.slam_chain || (wave_step(e, fraction) == 0.0 && prev.attack == attack::SLAM as f64))
    {
        let incoming = (e.windup - e.tell + fraction) / FPS;
        ground_slam(
            &mut p,
            MonsterFrame {
                e: Enemy { tell: 0.0, ..e },
                incoming,
                ..m
            },
        );
    }
    let counter = lord && breaks_guard(m.hit);
    if lord && !m.locked {
        brace_lord(&mut p, m);
    }
    if wound < (if counter { RECOIL_DURATION } else { 0.29 }) {
        // Signed damage is the simulation's critical flag. A light hit snaps
        // the shoulders, a heavy hit buckles the knees, a crit rebounds across
        // the body. Protect committed swings from interruptions.
        let critical = (fallback(m.hit.damage, 0.0)) < 0.0;
        let cause = if m.hit.kind == fx::ROUT as f64 {
            m.hit.cause
        } else {
            m.hit.kind
        };
        let launch = cause == fx::TIDE as f64 || (m.hit.present && signature_impact(m.hit));
        let heavy = critical
            || launch
            || cause == fx::FINISH as f64
            || cause == fx::DASH as f64
            || cause == fx::RIPOSTE as f64
            || cause == fx::PARRY as f64
            || cause == fx::REFLECT as f64
            || cause == fx::BOLT as f64;
        let weight = if active(e.stun) {
            1.0
        } else {
            if e.kind == 6.0 {
                if active(e.tell) || m.incoming < 0.18 {
                    0.09
                } else {
                    0.52
                }
            } else {
                0.87
            }
        };
        let strength = (if critical {
            1.0
        } else {
            if heavy {
                0.88
            } else {
                0.46
            }
        }) * (if m.reduced { 0.52 } else { 1.0 });
        let committed = !counter && !active(e.stun) && (active(e.tell) || m.incoming < 0.18);
        let scale = if committed {
            if e.kind == 6.0 {
                0.19
            } else {
                0.57
            }
        } else {
            1.0
        };

        if p.meta.action.present && !counter && !active(e.stun) && (oni || lord || e.kind == 4.0) {
            // During a committed attack the retargeted clip owns the ribs.
            // Absorb the shock there without releasing the planted weapon.
            let check = strength
                * scale
                * pulse(
                    wound,
                    -0.012,
                    if lord { 0.022 } else { 0.058 },
                    0.071,
                    if lord { 0.122 } else { 0.203 },
                );
            p.meta.action.bank -= (if lord { 0.28 } else { 0.44 }) * check;
            p.meta.action.twist += (if lord { -0.36 } else { 0.42 }) * check;
        }
        let directional = !launch
            && (e.kind != 6.0 || oni)
            && !cause.is_nan()
            && (directional_hit(cause) || critical);
        // Keep each species' flinch (wings, paws, free arm) underneath the
        // hit direction. A full backward flinch would cancel a downward cut.
        let flinch = if launch || !heavy {
            0.24
        } else {
            if directional {
                if cause == fx::BOLT as f64 {
                    0.0
                } else {
                    0.46
                }
            } else {
                1.0
            }
        };
        if !(stagger(&mut p, m, strength * scale * flinch)) {
            let f = weight
                * flinch
                * (if critical {
                    pulse(wound, -0.009, 0.032, 0.07, 0.224)
                } else {
                    if heavy {
                        pulse(wound, -0.012, 0.051, 0.091, 0.285)
                    } else {
                        0.52 * pulse(wound, -0.01, 0.029, 0.043, 0.151)
                    }
                });
            let buckle = weight * pulse(wound, 0.018, 0.093, 0.114, 0.281);
            p.crouch += (if critical {
                0.099
            } else {
                if heavy {
                    0.072
                } else {
                    0.018
                }
            }) * buckle;
            p.shift -= (if heavy { 0.061 } else { 0.023 }) * f;
            {
                let amount = f;
                if amount > 0.0 {
                    p.lean = mix(p.lean, if critical { -0.72 } else { -0.48 }, amount);
                    p.twist = mix(p.twist, if critical { -0.84 } else { -0.31 }, amount);
                    p.look = mix(p.look, if critical { 0.35 } else { 0.101 }, amount);
                    p.arm = mix(p.arm, -0.47, amount);
                    p.elbow = mix(p.elbow, 0.57, amount);
                    p.wind = mix(p.wind, -0.1, amount);
                    p.blade = mix(p.blade, 0.21, amount);
                }
            };
            if critical {
                p.twist += 0.37 * weight * pulse(wound, 0.117, 0.196, 0.207, 0.289);
                p.off -= 0.82 * f;
                p.wind -= 0.57 * f;
            }
        }
        if launch {
            // Lift the whole pose, including the paws and both soles. The Lord
            // keeps his two-handed guard recoil, with a shorter flight in armour.
            let force = (if m.reduced { 0.32 } else { 1.0 })
                * scale
                * (if lord {
                    0.45
                } else {
                    if oni {
                        0.62
                    } else {
                        if e.kind == 4.0 {
                            0.77
                        } else {
                            1.0
                        }
                    }
                });
            let flight = force * arc((wound - 0.014) / 0.196);
            let arch = force * pulse(wound, 0.0, 0.056, 0.102, 0.21);
            let land = force * pulse(wound, 0.153, 0.211, 0.228, 0.29);
            p.lift += 0.59 * flight;
            p.knockback += 0.34
                * force
                * pulse(
                    wound,
                    0.0,
                    0.134,
                    0.169,
                    if lord || oni { 0.21 } else { 0.289 },
                );
            p.lean += -0.81 * arch + 0.47 * land;
            p.roll += 0.42 * flight;
            p.look += 0.49 * arch - 0.23 * land;
            p.off += 1.13 * arch;
            p.right_pitch -= 0.71 * flight;
            p.toe += 0.107 * flight;
            p.crouch += 0.147 * land;
            p.brake += arch - land;
            if oni || lord {
                // Armour shortens the arc, but the limbs still fold fully.
                let tuck = (if m.reduced { 0.32 } else { 1.0 })
                    * scale
                    * pulse(wound, 0.014, 0.088, 0.125, 0.21);
                air_recoil(&mut p, tuck, smooth((wound - 0.049) / 0.119), false);
            }
        } else if !heavy {
            let side = if m.rising_cut { 1.0 } else { -1.0 };
            let snap = strength * scale * pulse(wound, -0.008, 0.017, 0.035, 0.118);
            let lag = strength * scale * pulse(wound, 0.006, 0.038, 0.05, 0.142);
            p.twist += side * 0.91 * snap;
            p.bank -= side * 0.62 * snap;
            p.head_turn += side * 0.86 * lag;
            p.look += side * 0.48 * lag;
            p.arm += 0.49 * snap;
        } else if cause != fx::BOLT as f64 && !counter {
            stagger_weight(&mut p, e.kind, wound, strength * scale);
        }
        if directional && heavy {
            let force = strength * (if committed && oni { 0.52 } else { scale });
            road_impact(&mut p, e.kind, cause, m.rising_cut, wound, force, critical);
            // A committed clip overrides stance rotations. Carry the impulse
            // into the sampled ribs too, leaving a planted club on its mark.
            if p.meta.action.present && !active(e.stun) {
                let snap = force * pulse(wound, 0.0, 0.023, 0.047, 0.149);
                let sign = if cause == fx::FINISH as f64 {
                    1.0
                } else {
                    -1.0
                };
                p.meta.action.pitch += sign * 0.48 * snap;
                p.meta.action.twist += (if m.rising_cut { 0.52 } else { -0.52 }) * snap;
            }
        }
    }
    if lord && !active(e.tell) && !m.locked && !m.reduced {
        let melee = e.attack == attack::RUSH as f64 || e.attack == attack::FEINT as f64;
        let reset = if melee && m.incoming < wound {
            m.incoming - 0.52
        } else {
            wound - (if counter { RECOIL_DURATION } else { 0.29 })
        };
        settle_lord(&mut p, reset);
    }

    if p.meta.action.present
        && !counter
        && (active(e.stun) || (!active(e.tell) && wound < 0.22 && !slam && !executing))
    {
        p.meta.action.weight *= smooth(wound / 0.22);
    }
    p
}
