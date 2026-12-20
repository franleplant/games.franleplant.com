//! Local-space Three.js-compatible transforms. One packed buffer crosses the
//! Wasm boundary per solve, including the optional human spine and grip pins.
use super::*;
#[derive(Clone, Copy, Default, Debug)]
struct V {
    x: f64,
    y: f64,
    z: f64,
}
const X: V = V {
    x: 1.,
    y: 0.,
    z: 0.,
};
const Y: V = V {
    x: 0.,
    y: 1.,
    z: 0.,
};
const Z: V = V {
    x: 0.,
    y: 0.,
    z: 1.,
};
const DOWN: V = V {
    x: 0.,
    y: -1.,
    z: 0.,
};
impl V {
    fn new(x: f64, y: f64, z: f64) -> Self {
        Self { x, y, z }
    }
    fn read(a: &[f64]) -> Self {
        Self::new(a[0], a[1], a[2])
    }
    fn array(self) -> [f64; 3] {
        [self.x, self.y, self.z]
    }
    fn mul(self, t: f64) -> Self {
        Self::new(self.x * t, self.y * t, self.z * t)
    }
    fn add(self, b: Self) -> Self {
        Self::new(self.x + b.x, self.y + b.y, self.z + b.z)
    }
    fn sub(self, b: Self) -> Self {
        self.add(b.mul(-1.))
    }
    fn add_scaled_vector(self, b: Self, t: f64) -> Self {
        self.add(b.mul(t))
    }
    fn dot(self, b: Self) -> f64 {
        self.x * b.x + self.y * b.y + self.z * b.z
    }
    fn cross(self, b: Self) -> Self {
        Self::new(
            self.y * b.z - self.z * b.y,
            self.z * b.x - self.x * b.z,
            self.x * b.y - self.y * b.x,
        )
    }
    fn length_sq(self) -> f64 {
        self.dot(self)
    }
    fn length(self) -> f64 {
        self.length_sq().sqrt()
    }
    fn normalize(self) -> Self {
        let len = self.length();
        if len > 0. {
            self.mul(1. / len)
        } else {
            self
        }
    }
    fn set_length(self, t: f64) -> Self {
        self.normalize().mul(t)
    }
    fn clamp_length(self, a: f64, b: f64) -> Self {
        self.set_length(self.length().min(b).max(a))
    }
    fn distance_to(self, b: Self) -> f64 {
        self.sub(b).length()
    }
    fn lerp(self, b: Self, t: f64) -> Self {
        self.add(b.sub(self).mul(t))
    }
    fn apply_quaternion(self, q: Q) -> Self {
        let v = q.xyz();
        let d = v.cross(self).mul(2.);
        self.add(d.mul(q.w)).add(v.cross(d))
    }
    fn apply_axis_angle(self, v: Self, a: f64) -> Self {
        self.apply_quaternion(Q::axis(v, a))
    }
}
#[derive(Clone, Copy, Debug)]
struct Q {
    x: f64,
    y: f64,
    z: f64,
    w: f64,
}
const ID: Q = Q {
    x: 0.,
    y: 0.,
    z: 0.,
    w: 1.,
};
impl Default for Q {
    fn default() -> Self {
        ID
    }
}
impl Q {
    fn new(v: V, w: f64) -> Self {
        Self {
            x: v.x,
            y: v.y,
            z: v.z,
            w,
        }
    }
    fn xyz(self) -> V {
        V::new(self.x, self.y, self.z)
    }
    fn read(a: &[f64]) -> Self {
        Self::new(V::read(a), a[3])
    }
    fn array(self) -> [f64; 4] {
        [self.x, self.y, self.z, self.w]
    }
    fn axis(v: V, a: f64) -> Self {
        let (s, c) = (a * 0.5).sin_cos();
        Self::new(v.mul(s), c)
    }
    fn arc(a: V, b: V) -> Self {
        let d = a.dot(b) + 1.;
        if d < f64::EPSILON {
            Self::new(
                if a.x.abs() > a.z.abs() {
                    V::new(-a.y, a.x, 0.)
                } else {
                    V::new(0., -a.z, a.y)
                },
                0.,
            )
        } else {
            Self::new(a.cross(b), d)
        }
        .normalize()
    }
    fn invert(self) -> Self {
        Self::new(self.xyz().mul(-1.), self.w)
    }
    fn normalize(self) -> Self {
        let d = (self.xyz().length_sq() + self.w * self.w).sqrt();
        if d == 0. {
            ID
        } else {
            Self::new(self.xyz().mul(1. / d), self.w / d)
        }
    }
    fn multiply(self, b: Self) -> Self {
        let u = self.xyz();
        let v = b.xyz();
        Self::new(
            u.mul(b.w).add(v.mul(self.w)).add(u.cross(v)),
            self.w * b.w - u.dot(v),
        )
    }
    fn premultiply(self, b: Self) -> Self {
        b.multiply(self)
    }
    fn angle_to(self, b: Self) -> f64 {
        2. * clamp((self.xyz().dot(b.xyz()) + self.w * b.w).abs()).acos()
    }
    fn slerp(self, b: Self, t: f64) -> Self {
        if t == 0. {
            return self;
        }
        if t == 1. {
            return b;
        }
        let d = self.xyz().dot(b.xyz()) + self.w * b.w;
        if d.abs() >= 1. {
            return self;
        }
        let s = 1. - d * d;
        let (a, k) = if s <= f64::EPSILON {
            (1. - t, t)
        } else {
            let h = s.sqrt().atan2(d.abs());
            (((1. - t) * h).sin() / s.sqrt(), (t * h).sin() / s.sqrt())
        };
        let k = if d < 0. { -k } else { k };
        let q = Self::new(self.xyz().mul(a).add(b.xyz().mul(k)), self.w * a + b.w * k);
        if s <= f64::EPSILON {
            q.normalize()
        } else {
            q
        }
    }
    fn euler(x: f64, y: f64, z: f64, order: &str) -> Self {
        let x = Self::axis(X, x);
        let y = Self::axis(Y, y);
        let z = Self::axis(Z, z);
        match order {
            "ZYX" => z.multiply(y).multiply(x),
            "ZXY" => z.multiply(x).multiply(y),
            _ => x.multiply(y).multiply(z),
        }
    }
}
#[derive(Default, Clone, Copy)]
struct Joint {
    position: V,
    q: Q,
    present: bool,
}
const HIPS: usize = 0;
const LUMBAR: usize = 1;
const TORSO: usize = 2;
const NECK: usize = 3;
const HEAD: usize = 4;
const THIGH: usize = 5;
const KNEE: usize = 6;
const FOOT: usize = 7;
const OFF_THIGH: usize = 8;
const OFF_KNEE: usize = 9;

const ARM: usize = 11;
const ELBOW: usize = 12;
const HAND: usize = 13;
const OFF_ARM: usize = 14;
const OFF_ELBOW: usize = 15;
const OFF_HAND: usize = 16;
const WEAPON: usize = 17;
const TIP: usize = 18;
const ROOT: usize = 19;
const PRIMARY: usize = 20;
const SUPPORT: usize = 21;
const PARENT: [usize; 19] = [
    ROOT, HIPS, LUMBAR, TORSO, NECK, HIPS, THIGH, KNEE, HIPS, OFF_THIGH, OFF_KNEE, TORSO, ARM,
    ELBOW, TORSO, OFF_ARM, OFF_ELBOW, HAND, WEAPON,
];
#[derive(Default)]
struct Rig {
    b: [Joint; 22],
    scale: V,
    height: f64,
    enemy: f64,
    keeper: f64,
    yaw: f64,
    sculpt: bool,
    fingers: [V; 27],
    jaw: f64,
}
impl Rig {
    fn read(data: &[f64]) -> Self {
        let mut r = Self {
            scale: V::read(data),
            height: data[3],
            enemy: data[4],
            keeper: data[5],
            yaw: data[6],
            sculpt: data[7] != 0.,
            ..Default::default()
        };
        for (j, d) in r.b.iter_mut().zip(data[8..].chunks_exact(7)) {
            if d[0].is_finite() {
                *j = Joint {
                    position: V::read(d),
                    q: Q::read(&d[3..]),
                    present: true,
                }
            }
        }
        r
    }
    fn write(&self, data: &mut [f64]) {
        for (j, d) in self.b.iter().zip(data[8..].chunks_exact_mut(7)) {
            d[..3].copy_from_slice(&j.position.array());
            d[3..].copy_from_slice(&j.q.array())
        }
        data[162] = self.jaw;
        for (v, d) in self.fingers.iter().zip(data[163..].chunks_exact_mut(3)) {
            d.copy_from_slice(&v.array())
        }
    }
    fn local(&self, mut i: usize, mut p: V) -> V {
        while i != ROOT {
            let j = self.b[i];
            p = p.apply_quaternion(j.q).add(j.position);
            i = PARENT[i]
        }
        p
    }
    fn world(&self, i: usize, p: V) -> V {
        let v = self.local(i, p);
        V::new(v.x * self.scale.x, v.y * self.scale.y, v.z * self.scale.z)
            .apply_quaternion(self.b[ROOT].q)
            .add(self.b[ROOT].position)
    }
    fn unroot(&self, p: V) -> V {
        let v = p
            .sub(self.b[ROOT].position)
            .apply_quaternion(self.b[ROOT].q.invert());
        V::new(v.x / self.scale.x, v.y / self.scale.y, v.z / self.scale.z)
    }
    fn chest_local(&self, p: V) -> V {
        self.unroot(p)
            .sub(self.local(TORSO, V::default()))
            .apply_quaternion(to_chest_space(self))
    }
    fn chest_view(&self) -> Q {
        to_chest_space(self).multiply(self.b[ROOT].q.invert())
    }
    fn limb(
        &mut self,
        top: usize,
        parent: Q,
        origin: V,
        target: V,
        pole: [f64; 3],
        end: Q,
        weight: f64,
    ) {
        let (mid, tip) = crate::rig::motion_ik(
            origin.array(),
            target.array(),
            pole,
            self.b[top + 1].position.length(),
            self.b[top + 2].position.length(),
        );
        let upper = V::read(&mid).sub(origin).normalize();
        let lower = V::read(&tip).sub(V::read(&mid)).normalize();
        let sign = if top == THIGH || top == OFF_THIGH {
            -1.
        } else {
            1.
        };
        let frame = Q::arc(DOWN, upper);
        let axis = upper.cross(lower).mul(sign);
        let bend = sign * axis.length().atan2(upper.dot(lower));
        let hinge = axis.apply_quaternion(frame.invert());
        let frame = frame.multiply(Q::axis(Y, hinge.x.atan2(hinge.z)));
        let flex = Q::axis(Z, bend);
        let goals = [
            parent.invert().multiply(frame),
            flex,
            frame.multiply(flex).invert().multiply(end),
        ];
        for (j, q) in self.b[top..top + 3].iter_mut().zip(goals) {
            j.q = j.q.slerp(q, weight)
        }
    }
    fn share_twist(&mut self, i: usize) {
        let q = self.b[i + 1].q;
        let twist = Q::axis(Y, 1.26 * q.y * q.w);
        self.b[i].q = self.b[i].q.multiply(twist);
        self.b[i + 1].q = q.premultiply(twist.invert());
    }
}
struct Palette {
    positions: [f64; 57],
    rotations: [f64; 76],
}

fn sample_clip(clip: f64, phase: f64) -> Palette {
    let (positions, rotations) = crate::rig::motion_palette(clip, phase);
    Palette {
        positions,
        rotations,
    }
}

fn retarget(r: &mut Rig, q: [f64; 76], action: Action) {
    let full = r.b[LUMBAR].present;
    let mut joint = |i: usize, parent: usize| {
        let local = Q::read(&q[parent * 4..])
            .invert()
            .multiply(Q::read(&q[i * 4..]))
            .normalize();
        r.b[i].q = r.b[i].q.slerp(local, action.weight)
    };
    if full {
        joint(LUMBAR, HIPS)
    }
    joint(TORSO, if full { LUMBAR } else { HIPS });
    if full {
        joint(NECK, TORSO)
    }
    joint(HEAD, if full { NECK } else { TORSO });
    if action.clip == BROKEN_GUARD
        || action.palm.present
        || r.keeper == 0. && action.clip == motion::SPELL
    {
        return;
    }
    for i in ARM..=OFF_HAND {
        joint(i, PARENT[i])
    }
    for (i, gain) in [(ARM, 0.32), (HAND, 0.14), (HEAD, 0.24)] {
        r.b[i].q = r.b[i]
            .q
            .multiply(Q::axis(Z, action.high * gain * action.weight))
    }
}

fn sole_height(r: &Rig) -> f64 {
    sole_height_js(r.b[LUMBAR].present)
}
#[wasm_bindgen(js_name=soleHeight)]
pub fn sole_height_js(human: bool) -> f64 {
    if human {
        0.04
    } else {
        0.067
    }
}

fn to_chest_space(r: &Rig) -> Q {
    r.b[HIPS]
        .q
        .multiply(r.b[LUMBAR].q)
        .multiply(r.b[TORSO].q)
        .invert()
}

fn wolf_gait(
    r: &mut Rig,
    p: Stance,
    phase: f64,
    run: f64,
    mut launch: f64,
    fall: f64,
    id: f64,
    tremor: f64,
) {
    let mut paw_goals = [V::default(); 4];
    let mut paw_pitch = [0.; 4];
    let beat = TAU * phase;
    let stride = wolf_stride_for(id);
    let spring = 1.0 + 0.29 * f64::sin(id * 1.73);
    let lead = f64::sin(id * 2.4) < 0.0;
    let hop = p.meta.scramble.hop;
    let twist = p.meta.scramble.twist;
    let step = p.meta.scramble.step;
    let gather = p.meta.pounce.gather;
    let land = p.meta.pounce.land;
    let flight = p.meta.pounce.pitch;
    let leap = p.meta.pounce.leap;
    let style = p.meta.pounce.style;
    // Time-warp the paw throw within the leap. Both endpoints still
    // coincide with the damage clock and grounded paw constraints.
    launch += style * 0.79 * launch * (1.0 - launch);
    // Open the back from the haunches before throwing the front paws.
    let bound = smooth(launch / 0.69);
    // Keep the paws folded under the shoulders through takeoff, then
    // throw the leading paw first and close the jaws on the damage tick.
    let reach_out = smooth((launch - 0.24) / 0.47);
    // Round the back in the collected flight, flatten it as the legs open.
    let stretch = run * f64::tanh(1.8 * f64::cos(beat + 0.68));
    let extend = stretch + bound - 1.27 * gather;
    let flex = f64::max(0.0, -stretch);
    let bob = run * spring * f64::cos(2.0 * beat + 1.19);
    // The chest gives way before the haunches. Ease the stage's linear
    // fall clock separately for the two pairs of legs.
    let fore_fold = smooth(fall / 0.8);
    let hind_fold = smooth((fall - 0.16) / 0.84);
    let crouch = f64::max(0.0, p.crouch - 0.08);
    let mut hips = 0.36 + 0.065 * bob
        - (0.018 - 0.036 * style) * run
        - crouch * 0.55
        - 0.14 * (0.55 * fore_fold + 0.45 * hind_fold)
        - 0.173 * gather
        - 0.113 * land;
    let rock = -0.15 * run * f64::sin(beat + 0.63);
    let pitch = rock - 0.14 * extend + 0.24 * flex + 0.148 * bound + 0.13 * land + flight;
    let chest = rock + 0.14 * extend
        - 0.24 * flex
        - 0.24 * bound
        - 0.27 * land
        - 0.21 * p.lean
        - 0.205 * fore_fold
        + 0.14 * style * (run + gather + leap)
        + flight;
    // Translate the ribcage so its stretch cannot scale the planted toes.
    let slide = 0.135 * stretch + (0.168 - 0.052 * style * leap) * bound - 0.161 * gather;
    r.b[HIPS].q = Q::euler(0.0, 0.0, pitch + p.roll, "XYZ");
    r.b[TORSO].q = Q::euler(0.0, 0.0, chest - pitch, "XYZ");
    r.b[TORSO].position.x = slide;
    r.b[HEAD].q = Q::euler(
        0.0,
        -0.08 - 0.34 * p.twist + p.head_turn,
        -0.54 * chest + run * 0.098 * f64::sin(beat - 0.7) + 0.31 * launch + p.look,
        "XYZ",
    );
    // Solve height first. Both the pitched shoulder and the haunch must
    // be able to reach their road targets throughout double support.
    let mut lowest = 0.0;
    let mut highest = f64::INFINITY;
    for i in 0..4 {
        let fore = i >= 2;
        let upper = THIGH + i * 3;
        let limb = r.b[upper];
        let knee = r.b[upper + 1];
        let paw = r.b[upper + 2];
        // Opposite leads keep each hind paw clear of the gathering forepaw.
        let lag = if (i == 0 || i == 3) != lead {
            0.089
        } else {
            0.0
        };
        let f = frac(phase - (if fore { 0.0 } else { 0.5 }) - lag);
        let contact = 0.184;
        let swing = clamp((f - contact) / (1.0 - contact));
        // Throw the hind legs back earlier and the forelegs forward later.
        // Extra reach vanishes before support so the toes track the road.
        let sign = if fore { 1.0 } else { -1.0 };
        let throw_leg = if fore {
            pulse(swing, 0.48, 0.77, 0.88, 1.0)
        } else {
            pulse(swing, 0.0, 0.16, 0.31, 0.54)
        };
        let reach = if f < contact {
            stride * (contact / 2.0 - f)
        } else {
            stride * contact * (smooth(swing) - 0.5) - 0.196 * f64::sin(TAU * swing)
                + sign * (if fore { 0.105 } else { 0.048 }) * throw_leg
        };
        let diagonal = if active(lag) { 1.0 } else { -1.0 };
        let track = run * reach + diagonal * (0.085 * hop - 0.057 * step);
        let x = limb.position.x - (if fore { slide * f64::cos(pitch) } else { 0.0 })
            + track * f64::cos(p.yaw)
            + sign
                * ((if fore {
                    (0.49 + 0.036 * diagonal) * reach_out
                } else {
                    0.379 * bound
                }) - (if fore { 0.044 } else { 0.14 }) * gather
                    + (if fore {
                        (0.146 + 0.029 * diagonal) * fore_fold
                    } else {
                        (0.117 - 0.026 * diagonal) * hind_fold
                    }));
        let clearance = run
            * (f64::sin(PI * swing)
                * ((if fore { 0.152 } else { 0.156 }) + 0.026 * f64::cos(PI * swing))
                + (if fore { 0.115 } else { 0.111 }) * spring * throw_leg);
        let mut y = 0.067
            + clearance
            + 0.057 * hop
            + 0.065 * f64::max(0.0, diagonal * twist)
            + (if fore {
                0.245 * reach_out
            } else {
                0.23 * bound
            })
            + 0.004 * (if fore { fore_fold } else { hind_fold })
            - (if fore { slide * f64::sin(pitch) } else { 0.0 });
        // Solve in the rotated socket frame. The front elbow folds forward
        // relative to the upper arm, opposite the hind hock.
        let a = if fore { chest } else { pitch };
        let z = track * f64::sin(p.yaw);
        let dx = x - limb.position.x * f64::cos(a) + limb.position.y * f64::sin(a);
        let length = knee.position.length() + paw.position.length() - 0.0001;
        let socket = limb.position.x * f64::sin(a) + limb.position.y * f64::cos(a);
        let lateral = dx * dx + z * z;
        // Pass a returning paw lower as it crosses under its socket. Lifting
        // the hips here would add a second bounce during the opposite plant.
        if clearance > 0.0 {
            let room = 0.29 * length;
            let fold = f64::max(0.0, room - lateral / (2.0 * room));
            y -= f64::min(clearance, f64::max(0.0, y - hips - socket + fold));
        }
        let base = y - socket;
        highest = f64::min(
            highest,
            base + f64::sqrt(f64::max(0.0, f64::powi(length, 2) - lateral)),
        );
        // Reserve flexion at the shoulder and hock during compression.
        if active(gather) || active(land) {
            lowest = f64::max(
                lowest,
                base + f64::sqrt(f64::max(0.0, f64::powi(0.35 * length, 2) - lateral)),
            );
        }
        paw_goals[i] = V::new(x, y, limb.position.z + z);
        paw_pitch[i] =
            -a - (if fore { 0.87 } else { 0.66 }) * run * arc(swing / 0.65) + 0.29 * bound * sign;
    }
    hips = f64::min(highest, f64::max(lowest, hips));
    r.b[HIPS].position = V::new(
        -0.102 * hop + p.shift + tremor,
        hips + 0.112 * hop + p.lift + (0.105 + 0.201 * style) * leap,
        0.115 * hop,
    );
    for i in 0..4 {
        let fore = i >= 2;
        let upper = THIGH + i * 3;
        let limb = r.b[upper];
        let _knee = r.b[upper + 1];
        let _paw = r.b[upper + 2];
        let origin = limb.position;

        let fold = if fore { fore_fold } else { hind_fold };
        paw_goals[i].y -= hips;
        paw_goals[i] = paw_goals[i].apply_axis_angle(Z, if fore { -chest } else { -pitch });
        r.limb(
            upper,
            ID,
            origin,
            paw_goals[i],
            [
                origin.x + (if fore { -1.0 } else { 1.0 }) * (1.0 - fold),
                0.0,
                origin.z + f64::signum(origin.z) * fold,
            ],
            Q::axis(Z, paw_pitch[i]),
            1.0,
        );
    }
    // The haunch and chest turn against each other during suspension.
    r.b[HIPS].q = r.b[HIPS].q.multiply(Q::axis(Y, -0.28 * twist));
    r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(Y, 0.68 * twist));
    r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(X, -0.34 * twist + p.bank));
}

// The stage knows road travel only after the runner has been sampled.
// Re-solve the feet on the distance clock without delaying attack sockets.
fn road_gait(r: &mut Rig, p: Stance, phase: f64) {
    let kind = r.enemy;
    // Hero ankles already follow the scroll distance in sprint(). Only
    // enemies need their stride resampled after the stage spaces the pack.
    if kind.is_nan() {
        return;
    }
    let imp = kind == 1.0;
    let ogre = kind == 4.0;
    let stride = road_stride(kind);
    let stagger = p.meta.stagger_step;
    let drive = 1.0 - stagger;
    let f = frac(phase);
    // One long bound and one short catch step. Both feet leave the road
    // between the push at .23 and the far heel landing at .59.
    let flight = if imp {
        drive * arc((f - 0.23) / 0.36)
    } else {
        0.0
    };
    let step = |cycle: f64, far: bool| {
        let support = if imp {
            if far {
                0.3
            } else {
                0.23
            }
        } else {
            if ogre {
                0.57
            } else {
                0.352
            }
        };
        let mut foot = foot_path(cycle, stride, support);
        let swing = clamp((frac(cycle) - support) / (1.0 - support));
        if imp {
            foot.x += (if far { 0.145 } else { -0.097 }) * flight;
            foot.y *= if far { 0.53 } else { 0.74 };
            foot.pitch += if far { 0.19 * flight } else { -0.46 * flight };
        } else if ogre {
            foot.y *= 0.5 * smooth((1.0 - swing) / 0.12);
            foot.pitch *= 0.51;
        }
        foot
    };
    let near = step(phase, false);
    let far = step(phase - (if imp { 0.59 } else { 0.5 }), true);
    let mut q = Stance {
        meta: Meta::default(),
        right: near.x * f64::cos(p.yaw),
        left: far.x * f64::cos(p.yaw),
        right_z: near.x * f64::sin(p.yaw),
        left_z: far.x * f64::sin(p.yaw),
        heel: near.y,
        toe: far.y,
        right_pitch: near.pitch,
        left_pitch: far.pitch,
        ..p
    };
    if active(stagger) {
        {
            let amount = stagger;
            if amount > 0.0 {
                q.crouch = mix(q.crouch, p.crouch, amount);
                q.lean = mix(q.lean, p.lean, amount);
                q.yaw = mix(q.yaw, p.yaw, amount);
                q.twist = mix(q.twist, p.twist, amount);
                q.bank = mix(q.bank, p.bank, amount);
                q.look = mix(q.look, p.look, amount);
                q.head_turn = mix(q.head_turn, p.head_turn, amount);
                q.right = mix(q.right, p.right, amount);
                q.left = mix(q.left, p.left, amount);
                q.heel = mix(q.heel, p.heel, amount);
                q.toe = mix(q.toe, p.toe, amount);
                q.right_pitch = mix(q.right_pitch, p.right_pitch, amount);
                q.left_pitch = mix(q.left_pitch, p.left_pitch, amount);
                q.right_z = mix(q.right_z, p.right_z, amount);
                q.left_z = mix(q.left_z, p.left_z, amount);
                q.arm = mix(q.arm, p.arm, amount);
                q.elbow = mix(q.elbow, p.elbow, amount);
                q.blade = mix(q.blade, p.blade, amount);
                q.sweep = mix(q.sweep, p.sweep, amount);
                q.off = mix(q.off, p.off, amount);
                q.bend = mix(q.bend, p.bend, amount);
                q.roll = mix(q.roll, p.roll, amount);
                q.lift = mix(q.lift, p.lift, amount);
                q.knockback = mix(q.knockback, p.knockback, amount);
                q.wind = mix(q.wind, p.wind, amount);
                q.spread = mix(q.spread, p.spread, amount);
                q.shift = mix(q.shift, p.shift, amount);
                q.sway = mix(q.sway, p.sway, amount);
                q.shoulder = mix(q.shoulder, p.shoulder, amount);
                q.open = mix(q.open, p.open, amount);
                q.tilt = mix(q.tilt, p.tilt, amount);
                q.counter = mix(q.counter, p.counter, amount);
                q.guard = mix(q.guard, p.guard, amount);
                q.guard_lift = mix(q.guard_lift, p.guard_lift, amount);
                q.link = mix(q.link, p.link, amount);
                q.impact = mix(q.impact, p.impact, amount);
                q.pelvis = mix(q.pelvis, p.pelvis, amount);
                q.stream = mix(q.stream, p.stream, amount);
                q.brake = mix(q.brake, p.brake, amount);
                q.whip = mix(q.whip, p.whip, amount);
            }
        };
    }
    let mut sink = p.crouch;
    if imp {
        let coil = drive * pulse(f, 0.0, 0.103, 0.143, 0.248);
        let catch_step = drive * pulse(f, 0.55, 0.665, 0.7, 0.91);
        let spring = drive * pulse(f, 0.135, 0.264, 0.35, 0.58);
        let trail = drive * pulse(frac(f + 0.14), 0.0, 0.243, 0.482, 0.634);
        let tuck = drive * pulse(frac(f + 0.14), 0.0, 0.092, 0.143, 0.235);
        let lash = drive * pulse(f, 0.365, 0.523, 0.595, 0.956);
        // The far hand reaches first. Open the near shoulder late, keeping
        // the sickle cocked until the elbow comes past the breast.
        q.toe *= 1.0 - 0.84 * coil;
        q.left_pitch *= 1.0 - coil;
        q.heel *= 1.0 - 0.58 * catch_step;
        sink += 0.104 * coil - 0.112 * spring + 0.058 * catch_step;
        q.lift += 0.125 * flight;
        r.b[HIPS].position.x += 0.073 * spring - 0.055 * coil - 0.044 * catch_step;
        r.b[HIPS].q = r.b[HIPS]
            .q
            .multiply(Q::axis(Y, 0.41 * flight - 0.29 * catch_step));
        r.b[TORSO].q = r.b[TORSO]
            .q
            .multiply(Q::axis(Y, -0.87 * flight + 0.49 * lash));
        r.b[TORSO].q = r.b[TORSO]
            .q
            .multiply(Q::axis(X, 0.26 * trail - 0.28 * lash));
        r.b[TORSO].q = r.b[TORSO]
            .q
            .multiply(Q::axis(Z, -0.36 * coil + 0.38 * spring - 0.32 * catch_step));
        r.b[HEAD].q = r.b[HEAD]
            .q
            .multiply(Q::axis(Z, 0.23 * coil - 0.31 * spring + 0.2 * catch_step));
        r.b[OFF_ARM].q = r.b[OFF_ARM]
            .q
            .multiply(Q::axis(Z, 2.97 * spring + 0.63 * flight + 0.51 * coil));
        r.b[ARM].q = r.b[ARM].q.multiply(Q::axis(
            Z,
            -0.42 * drive - 1.91 * trail + 0.97 * lash - 0.48 * coil,
        ));
        r.b[ELBOW].q = r.b[ELBOW]
            .q
            .multiply(Q::axis(Z, 1.17 * tuck - 0.32 * coil - 0.41 * lash));
        r.b[HAND].q = r.b[HAND].q.multiply(Q::axis(
            Z,
            1.26 * drive + 2.1 * trail - 0.93 * lash + 0.62 * coil - 1.17 * tuck,
        ));
    } else if ogre {
        // The belt shifts over the planted foot before the chest falls.
        // Let the heavy blade keep swinging as the belt starts back.
        let half = frac(phase * 2.0);
        let stamp = drive * pulse(half, 0.0, 0.16, 0.21, 0.77);
        let slump = drive * pulse(half, 0.15, 0.4, 0.46, 0.89);
        let nod = drive * pulse(half, 0.29, 0.56, 0.61, 0.98);
        let side = drive * f64::cos(TAU * (phase - 0.088));
        let ribs = drive * f64::cos(TAU * (phase - 0.224));
        let iron = drive * f64::cos(TAU * (phase - 0.356));
        sink += 0.102 * stamp + 0.04 * slump;
        r.b[HIPS].position.x += 0.081 * stamp - 0.055 * slump;
        r.b[HIPS].q = r.b[HIPS].q.multiply(Q::axis(Y, 0.29 * side));
        r.b[TORSO].q = r.b[TORSO]
            .q
            .multiply(Q::axis(Y, -0.26 * side - 0.43 * ribs));
        r.b[TORSO].q = r.b[TORSO]
            .q
            .multiply(Q::axis(Z, 0.32 * stamp - 0.43 * slump));
        r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(X, 0.23 * ribs));
        r.b[HEAD].q = r.b[HEAD].q.multiply(Q::axis(Z, 0.22 * slump - 0.29 * nod));
        r.b[HEAD].q = r.b[HEAD].q.multiply(Q::axis(Y, 0.23 * iron));
        r.b[OFF_ARM].q = r.b[OFF_ARM].q.multiply(Q::axis(Z, 0.6 * ribs));
        r.b[ARM].q = r.b[ARM]
            .q
            .multiply(Q::axis(Z, -0.64 * iron + 0.24 * slump - 0.27 * stamp));
        r.b[ELBOW].q = r.b[ELBOW].q.multiply(Q::axis(Z, -0.23 * nod));
        r.b[HAND].q = r.b[HAND]
            .q
            .multiply(Q::axis(Z, 0.32 * drive + 0.45 * iron - 0.22 * nod));
    }
    feet(r, q, r.b[HIPS].position.x, sink, 0.0);
}

fn feet(r: &mut Rig, p: Stance, advance: f64, drop: f64, pivot: f64) {
    let mut sockets = [V::default(); 2];
    let mut goals = [V::default(); 2];
    let reach = r.b[KNEE].position.length() + r.b[FOOT].position.length() - 0.0001;
    // At contact the planted back toe and full leg length determine belt
    // height. Release the lock before the front knee takes the overshoot.
    let action = p.meta.action;
    let cut = if active(p.guard) {
        sword_action(action)
    } else {
        Action::default()
    };
    let lunge = action.lunge;
    let brace = if cut.present {
        cut.weight * pulse(cut.phase, 0.08, 0.2, 0.66, 0.87)
    } else {
        0.0
    };
    // Retain a soft knee even on wide displays where a stride spans more
    // than a body length. The heel still tracks the full road distance.
    let running = if !action.present && r.enemy.is_nan() && r.keeper.is_nan() {
        p.stream
    } else {
        0.0
    };
    let span = reach * f64::cos(0.24 * brace * (1.0 - lunge) + 0.205 * running);
    let kneel = p.meta.kneel;
    let thigh = r.b[KNEE].position.length();
    let keeper = r.keeper;
    let enemy = r.enemy;
    let armour = if kneel.present && !action.present {
        if enemy == 4.0 || enemy == 8.0 {
            0.032
        } else {
            if enemy == 7.0 {
                0.016
            } else {
                if !keeper.is_nan() {
                    0.011
                } else {
                    0.0
                }
            }
        }
    } else {
        0.0
    };
    let seat = (if action.clip == motion::ODACHI {
        0.69
    } else {
        0.91
    }) * thigh
        + armour;
    let load = if action.clip == motion::SLAM {
        action.weight * pulse(action.phase, 0.04, 0.135, 0.2, 0.32)
    } else {
        0.0
    };
    let squat = if r.keeper == 0.0 {
        f64::max(load, (action.seat.weight) * (action.weight))
    } else {
        0.0
    };
    // Allow about six more degrees of knee flex during a loaded draw.
    // Lower the reach floor before projecting the hips, never the feet.
    let fold = (action.coil) * (action.weight);
    // A raised rear heel would otherwise lift the belt during the cleave.
    // Allow the trailing knee to fold while the lead sole stays locked.
    let yield_heel = if action.clip == motion::ODACHI {
        pulse(action.phase, 0.42, 0.49, 0.55, 0.61) * action.weight
    } else {
        0.0
    };
    // A folded recovery leg must not prop up the hips while the opposite
    // knee takes weight. Keep the lower bound on the supporting leg.
    let origin = p.meta.sprint_origin;
    let minimum = 0.344 - 0.052 * fold - 0.109 * squat;
    // Project hip travel into the overlap of the two reach intervals
    // before solving height. A high tuck must not invert the other shin.
    let mut floor = 0.0;
    for i in 0..2 {
        let offset = (r.b[THIGH + i * 3]).position;
        sockets[i] = offset.apply_quaternion(r.b[HIPS].q);
        goals[i] = offset;
        goals[i].x += if i != 0 { p.left } else { p.right };
        goals[i].y = if i != 0 { p.toe } else { p.heel };
        goals[i].z += (if i != 0 { p.left_z } else { p.right_z }) - p.sway;
        if !origin.is_nan() && (active(origin) || r.scale.y != 1.0) {
            // The paving scrolls in stage units even as the duel camera scales
            // the actor. Undo scale and root travel at the toe, before leg IK.
            let pitch = if i != 0 { p.left_pitch } else { p.right_pitch };
            let toe = goals[i].x + 0.091 * f64::cos(pitch) + sole_height(r) * f64::sin(pitch);
            let scale = 1.0 / r.scale.y;
            goals[i].x += toe * (scale - 1.0) - origin * scale * f64::cos(p.yaw);
            goals[i].z += (goals[i].z + p.sway) * (scale - 1.0) - origin * scale * f64::sin(p.yaw);
        }
        if (i == 0) && active(pivot) {
            // Invert yaw about the already pitched toe. Keep its horizontal
            // contact point fixed as the ankle arcs around it in depth.
            let forward =
                0.091 * f64::cos(p.right_pitch) + sole_height(r) * f64::sin(p.right_pitch);
            goals[i].x += forward * (1.0 - f64::cos(pivot));
            goals[i].z += forward * f64::sin(pivot);
        }
        if kneel.present && ((i == 0) || kneel.both) {
            // Place the knee pad just above the paving. Work backwards from
            // it to a tucked ankle using the actual lengths of this skeleton.
            let pad = 0.016 + armour;
            let dx = f64::sqrt(f64::max(
                0.0,
                f64::powi(thigh, 2) - f64::powi(seat + sockets[i].y - pad, 2),
            ));
            let shin = f64::sqrt(f64::max(
                0.0,
                r.b[FOOT].position.length_sq() - f64::powi(goals[i].y - pad, 2),
            ));
            // On the finishing lunge leave the knee behind the hip. On
            // defeat fold forward over it with the shin under the armour.
            let knee = if action.clip == motion::ODACHI {
                -0.52 * dx
            } else {
                dx
            };
            goals[i].x = mix(
                goals[i].x,
                advance + sockets[i].x + knee - shin,
                kneel.weight,
            );
            goals[i].z = mix(goals[i].z, sockets[i].z, kneel.weight);
        }
        // Leave room for the leading thigh in flight, then release that
        // clearance as the dash seats the hips over the planted foot.
        let bend = if cut.present && !cut.vault && i != 0 {
            0.105 * (1.0 - (cut.seat.weight)) * cut.weight * pulse(cut.phase, 0.17, 0.32, 0.7, 0.92)
        } else {
            0.0
        };
        let flex = if origin.is_nan() {
            if i != 0 {
                0.0
            } else {
                0.116 * yield_heel
            }
        } else {
            0.151 * smooth(goals[i].y / 0.19)
        };
        floor = f64::max(
            floor,
            goals[i].y - sockets[i].y + (minimum + bend - flex) * reach,
        );
    }
    let mut shift = advance;
    for i in 0..2 {
        let range = f64::sqrt(f64::max(
            0.0,
            f64::powi(span, 2)
                - f64::powi(sockets[i].z - goals[i].z, 2)
                - f64::powi(floor + sockets[i].y - goals[i].y, 2),
        ));
        let center = goals[i].x - sockets[i].x;
        shift = f64::max(center - range, f64::min(center + range, shift));
    }
    r.b[HIPS].position.x += shift - advance;
    let mut height = f64::max(floor, reach - drop);
    if kneel.present {
        height = mix(height, seat, kneel.weight);
    }
    for i in 0..2 {
        goals[i].x -= shift;
        let lateral =
            f64::powi(sockets[i].x - goals[i].x, 2) + f64::powi(sockets[i].z - goals[i].z, 2);
        let ceiling = goals[i].y - sockets[i].y + f64::sqrt(f64::max(0.001, span * span - lateral));
        if (i == 0) && active(lunge) {
            height = mix(height, ceiling, lunge);
        }
        height = f64::min(height, ceiling);
    }
    r.b[HIPS].position.y = sole_height(r) + height + p.lift - (p.meta.strike.drop);
    for i in 0..2 {
        goals[i].y -= height;
        // Track the Oni's knees out over separate toes, even at the bottom
        // of the squat. Taper the turn-out when the legs are in flight.
        let turnout = if r.keeper == 0.0 {
            (if i != 0 { -0.48 } else { 0.81 - 0.49 * load })
                * (1.0 - (kneel.weight))
                * (1.0 - smooth((if i != 0 { p.toe } else { p.heel }) / 0.2))
        } else {
            0.0
        };
        r.limb(
            THIGH + i * 3,
            r.b[HIPS].q,
            sockets[i],
            goals[i],
            [
                sockets[i].x + 1.0,
                sockets[i].y,
                sockets[i].z + turnout - (if i != 0 { 0.0 } else { 0.58 * f64::sin(pivot) }),
            ],
            Q::axis(Y, if i != 0 { 0.0 } else { pivot }).multiply(Q::axis(
                Z,
                if i != 0 { p.left_pitch } else { p.right_pitch },
            )),
            1.0,
        );
    }
}

// Carry the fist around the spine on a shortening radius. An unwrapped
// angle keeps the point on the outside of the turn even across ±PI.
fn spinning_edge(r: &mut Rig, a: Action, yaw: f64) {
    let t = a.phase;
    let load = smooth(t / 0.15);
    let turn = smooth((t - 0.15) / 0.27);
    let open = smooth((t - 0.296) / 0.116);
    let snap = blade_snap(t, 0.342);
    let cross = smooth((t - 0.42) / 0.19);
    let weight = a.weight * pulse(t, 0.0, 0.09, 0.79, 0.95);
    if !active(weight) {
        return;
    }
    let return_guard = smooth((t - 0.665) / 0.26);
    let angle = -2.49 * load + (TAU + 2.49) * turn + 0.83 * (cross - return_guard);
    // The hand clears the crown before the point drops. Delaying the
    // blade a fraction beyond the elbow gives the cleave a visible crest.
    let crown = pulse(t, 0.223, 0.314, 0.351, 0.42);
    let high_draw = pulse(t, 0.0, 0.098, 0.198, 0.3);
    let chop = smooth((t - 0.245) / 0.079) * (1.0 - snap);
    let cut = pulse(t, 0.364, 0.42, 0.44, 0.54);
    let radius =
        0.225 + 0.092 * open - 0.097 * cross - 0.194 * crown + 0.155 * arc(open) + 0.027 * cut;
    let lift = a.high * open;
    let basis = to_chest_space(r).multiply(Q::axis(Y, angle - yaw));
    let wrist = V::new(
        radius,
        -0.103 + 0.059 * open + 0.072 * cut + 0.134 * lift - 0.06 * cross
            + 0.443 * crown
            + 0.277 * high_draw,
        0.139 - 0.112 * open - 0.052 * cut,
    )
    .apply_quaternion(basis)
    .add(r.b[ARM].position);
    let pole = V::new(-0.18, -0.42, 0.38)
        .apply_quaternion(basis)
        .add(r.b[ARM].position);
    let frame = basis
        .multiply(Q::axis(
            Y,
            -0.79 * arc(turn) - 0.49 * (open - snap) - 0.34 * (cross - return_guard),
        ))
        .multiply(Q::axis(
            Z,
            0.51 - 0.43 * load - 0.56 * snap - 0.085 * cut
                + 1.9 * chop
                + 1.04 * high_draw
                + 0.44 * lift
                + 0.077 * cross
                - 0.27 * pulse(t, 0.42, 0.532, 0.59, 0.69)
                + 0.13 * pulse(t, 0.595, 0.681, 0.704, 0.79)
                + 0.72 * return_guard
                - f64::atan2(r.b[TIP].position.y, r.b[TIP].position.x),
        ));
    aim_weapon(r, wrist, pole, frame, weight);
}

fn katana_line(r: &mut Rig, a: Action, p: Stance) {
    let yaw = p.yaw;
    let t = a.phase;
    if a.clip == motion::SPIN {
        return spinning_edge(r, a, yaw);
    }
    if a.clip == motion::DASH {
        // One long rising line from trailing sandal to tip. Keep the point
        // in the facing plane as the ribs roll into the crouched skid.
        let fly = pulse(t, 0.23, 0.29, 0.46, 0.59);
        let skid = pulse(t, 0.46, 0.58, 0.66, 0.76);
        let inverted = pulse(t, 0.76, 0.805, 0.814, 0.879);
        let w = a.weight * (fly + skid) + inverted;
        if !active(w) {
            return;
        }
        let mut view = to_chest_space(r).multiply(Q::axis(Y, -yaw));
        // Carry the line through the return rotation instead of flipping
        // between opposite wrist targets as the mask passes under the hips.
        if active(inverted) {
            view = view.multiply(Q::axis(Z, p.roll + 0.26));
        }
        let draw = a.draw;
        let wrist = V::new(
            0.352 - 0.009 * skid - 0.16 * draw,
            0.068 - 0.074 * skid + 0.12 * draw,
            -0.052,
        )
        .apply_quaternion(view)
        .add(r.b[ARM].position);
        let pole = V::new(-0.23, -0.47, 0.31)
            .apply_quaternion(view)
            .add(r.b[ARM].position);
        let pitch = 0.19 - 0.19 * skid + 0.83 * draw
            - 0.46 * pulse(t, 0.2, 0.24, 0.255, 0.29)
            - f64::atan2(r.b[TIP].position.y, r.b[TIP].position.x);
        aim_weapon(r, wrist, pole, view.multiply(Q::axis(Z, pitch)), w);
        return;
    }
    let up = a.clip == motion::RISING;
    let weight = a.weight * pulse(t, 0.0, 0.044, 0.434, 0.54);
    let load = smooth(t / 0.18);
    if !active(weight) {
        return;
    }
    let reach = smooth((t - (if up { 0.286 } else { 0.274 })) / (if up { 0.114 } else { 0.126 }));
    // The elbow opens first. Keep the edge behind it until the last two frames.
    let snap = blade_snap(t, 0.332);
    let lift = a.high * reach;
    let basis = to_chest_space(r).multiply(Q::axis(Y, -yaw));
    let low = if a.intercept.present && !a.intercept.impact.is_nan() {
        clamp((1.32 - a.intercept.x) / 0.45)
    } else {
        0.0
    };
    let angle = (if up { 0.13 } else { 0.31 }) + 0.36 * lift - (if up { 0.61 } else { 0.48 }) * low;
    let length = r.b[ELBOW].position.length() + r.b[HAND].position.length() - 0.004;
    let wrist = V::new(
        mix(
            mix(0.2, if up { -0.258 } else { -0.155 }, load),
            length * f64::cos(angle) - (if up { 0.063 } else { 0.123 }) * low,
            reach,
        ),
        mix(
            mix(-0.16, if up { -0.114 } else { 0.279 }, load),
            length * f64::sin(angle),
            reach,
        ) + (if up { -0.126 } else { 0.15 }) * arc(reach),
        0.125 * load * (1.0 - reach) + 0.035 + (if up { 0.203 } else { -0.105 }) * arc(reach),
    )
    .apply_quaternion(basis)
    .add(r.b[ARM].position);
    let pole = V::new(
        -0.25 - 0.51 * load * (1.0 - reach),
        -0.47,
        0.08 + 0.14 * load,
    )
    .apply_quaternion(basis)
    .add(r.b[ARM].position);
    // Bow the edge around the wrist's path. The arc vanishes at both
    // endpoints so the same contact socket serves a cut and a riposte.
    let carry = smooth((t - 0.42) / 0.081);
    let pitch = if up {
        -0.14 - 0.6 * arc(snap) + 0.61 * snap + 0.31 * carry
    } else {
        mix(0.5, -0.15, snap) + 0.52 * arc(snap) - 0.28 * carry
    };
    let target = basis
        .multiply(Q::axis(
            Y,
            (if up { -PI } else { PI }) * load * (1.0 - snap),
        ))
        .multiply(Q::axis(
            Z,
            mix(if up { -0.29 } else { 1.06 }, pitch, load) + 0.32 * lift
                - f64::atan2(r.b[TIP].position.y, r.b[TIP].position.x),
        ));
    aim_weapon(r, wrist, pole, target, weight);
}

// Interpolate the whole weapon in chest space. Independent shoulder
// and wrist blends can take opposite arcs and flip the weapon.
fn aim_weapon(r: &mut Rig, wrist: V, pole: V, target: Q, weight: f64) {
    let tip_q: Q = r.b[ARM]
        .q
        .multiply(r.b[ELBOW].q)
        .multiply(r.b[HAND].q)
        .slerp(target, weight);
    r.limb(
        ARM,
        ID,
        r.b[ARM].position,
        wrist,
        pole.array(),
        tip_q,
        weight,
    );
    r.b[HAND].q = r.b[ARM].q.multiply(r.b[ELBOW].q).invert().multiply(tip_q);
}

// The Oni swings a longer club than the source clip. Sweep the grip
// from behind the loaded shoulder to the flight diagonal, then let the
// iron head overtake the fist on the way down to the road constraint.
fn swing_kanabo(r: &mut Rig, a: Action, p: Stance) {
    let t = a.phase;
    let load = smooth(t / 0.165);
    let lift = smooth((t - 0.219) / 0.133);
    let cast = smooth((t - 0.438) / 0.103);
    let haul = smooth((t - 0.854) / 0.118);
    let strain = pulse(t, 0.786, 0.828, 0.839, 0.905);
    // The fist pulls back outside the knee before takeoff. The iron head
    // stays out of plane until the shoulder has started the downstroke.
    let drag = pulse(t, 0.045, 0.2, 0.32, 0.505);
    let angle = 3.94 - 0.69 * load - 1.54 * lift - 2.08 * cast - 0.23 * strain - 2.19 * haul;
    // Let the shaft sag as the shoulders rise. The head trails the fist
    // until the last two frames, then swings under it into the rim lock.
    let sag = pulse(t, 0.178, 0.246, 0.259, 0.342);
    let lag = pulse(t, 0.32, 0.399, 0.444, 0.519);
    let edge = 2.13 + 1.19 * load + 0.39 * sag + 0.28 * lag
        - 0.91 * lift
        - 0.34 * smooth((t - 0.418) / 0.065)
        - 2.17 * smooth((t - 0.476) / 0.084)
        - 0.41 * smooth((t - 0.56) / 0.08)
        + 2.64 * smooth((t - 0.85) / 0.15);
    let basis = to_chest_space(r).multiply(Q::axis(Y, -p.yaw));
    let near = r.b[ARM].position;
    let reach = 0.249 + 0.056 * load - 0.033 * drag - 0.065 * haul + 0.047 * lag;
    let wrist = V::new(
        reach * f64::cos(angle),
        reach * f64::sin(angle),
        0.044 + 0.132 * drag + 0.107 * lag + 0.159 * arc(haul),
    )
    .apply_quaternion(basis)
    .add(near);
    let pole = V::new(-0.23, -0.38, 0.61).apply_quaternion(basis).add(near);
    let frame = basis
        .multiply(Q::axis(
            Y,
            0.92 * drag + 0.37 * lag - 0.34 * haul - 0.54 * arc(haul),
        ))
        .multiply(Q::axis(
            Z,
            edge - f64::atan2(r.b[TIP].position.y, r.b[TIP].position.x),
        ));
    ready_arm(r, p);
    aim_weapon(r, wrist, pole, frame, a.weight);
}

// Retarget the slam to the actual rim (each Keeper has a different length).
// Intersect the shoulder reach sphere with the pinned weapon sphere, then
// solve the elbow to that grip. The sword remains rigid in the palm.
fn pin_rim(r: &mut Rig, contact: Strike) {
    let scale = r.scale.y;
    let mut point = V::new(
        r.b[ROOT].position.x - contact.retreat
            + f64::signum(r.scale.x)
                * (if r.enemy == 4.0 {
                    0.62
                } else {
                    if r.keeper == 0.0 {
                        1.07
                    } else {
                        0.93
                    }
                }),
        r.b[ROOT].position.y - contact.altitude * scale,
        r.b[ROOT].position.z,
    );
    point = r.unroot(point);
    let shoulder = r.local(ARM, V::default());
    let mut wrist = r.local(HAND, V::default());
    let mut parent = r.b[HIPS].q;
    if r.b[LUMBAR].present {
        parent = parent.multiply(r.b[LUMBAR].q);
    }
    parent = parent.multiply(r.b[TORSO].q);
    let length = r.b[TIP].position.length();
    if contact.defeat {
        // Use rig units so a giant and a smaller keeper can both reach
        // the same relative mark, regardless of the stage scale.
        point = V::new(length * 0.87, defeat_rim(r.keeper), 0.2);
        wrist = shoulder.add(V::new(0.23, 0.04, 0.1));
    }
    let reach = r.b[ELBOW].position.length() + r.b[HAND].position.length() - 0.0001;
    let distance = point.distance_to(shoulder);
    if !contact.defeat && r.keeper == 0.0 {
        // Raise the pommel over the pinned head. The elbow clears the knee
        // while the shaft stays on a steep, readable diagonal.
        wrist = V::new(0.142, 0.24, 0.104)
            .apply_axis_angle(Y, r.yaw)
            .add(shoulder);
    }
    let radius = f64::min(
        reach,
        f64::max(
            f64::max(0.14, wrist.distance_to(shoulder)),
            f64::abs(distance - length) + 0.001,
        ),
    );
    let grip = crate::rig::motion_ik(
        shoulder.array(),
        point.array(),
        wrist.array(),
        radius,
        length,
    )
    .0;
    wrist = V::read(&grip[0..]);
    let tip_q: Q = Q::arc(r.b[TIP].position.normalize(), point.sub(wrist).normalize());
    r.limb(
        ARM,
        parent,
        shoulder,
        wrist,
        [shoulder.x - 0.24, shoulder.y - 0.59, shoulder.z + 0.56],
        tip_q,
        contact.plant,
    );
}

// Pose the free arm for the transition between a stride and a closed grip.
fn free_guard(r: &mut Rig, p: Stance, action: Action) {
    let sword = sword_action(action);
    let dash = sword.clip == motion::DASH;
    let weight = sword.weight;
    // Set the guard before the parry IK blends toward the hilt.
    let guard = mix(p.guard, 1.0, weight);
    if !active(guard) || action.palm.present {
        return;
    }
    let t = action.phase;
    let chamber = weight * pulse(t, 0.03, 0.16, 0.23, 0.37);
    let sweep = weight
        * (if dash {
            pulse(t, 0.18, 0.29, 0.47, 0.62)
        } else {
            pulse(t, 0.31, 0.42, 0.5, 0.63)
        });
    let check = weight * pulse(t, 0.5, 0.61, 0.7, 0.91);
    // Work in the rib cage frame. The shoulder follows the turn, while
    // the forearm folds forward and slightly in across the belt.
    let upper = mix(p.off + p.lean, 0.18, weight) + 0.21 * chamber + 0.48 * sweep + 0.27 * check;
    let bend = mix(p.bend, 1.25, weight) + 0.31 * chamber - 0.24 * sweep + 0.19 * check;
    // Stage damping can leave a fractional guard during the first
    // strides. Fade the shoulder roll along with the rest of the pose.
    let local_q: Q = Q::axis(Z, upper)
        .multiply(Q::axis(X, 0.12 + 0.14 * chamber))
        .multiply(Q::axis(Y, -0.61 + 0.28 * weight));
    r.b[OFF_ARM].q = r.b[OFF_ARM].q.slerp(local_q, guard);
    r.b[OFF_ELBOW].q = r.b[OFF_ELBOW].q.slerp(Q::axis(Z, bend), guard);
    r.b[OFF_HAND].q = r.b[OFF_HAND]
        .q
        .slerp(Q::axis(Z, 0.16 - 0.09 * sweep), guard);
}

// Hold the katana just below the sternum. Work in rib space so breathing
// carries both palms together. Release into the clip before the blade turns.
fn middle_guard(r: &mut Rig, p: Stance) {
    // Let the elbow hang below the hilt. Lift from the same two-handed
    // grip when the previous cross-cut has already opened the chest.
    let near = r.b[ARM].position;
    let high = f64::max(0.0, p.link);
    let low = f64::max(0.0, -p.link);
    let wrist = V::new(
        0.266 - 0.036 * high - 0.041 * low - 0.26 * p.guard_lift,
        -0.105 + 0.266 * high - 0.018 * low + p.guard_lift,
        -0.163 + 0.041 * high,
    )
    .add(near);
    let tip_q: Q = Q::axis(Y, p.sweep)
        .multiply(Q::axis(Z, p.blade + p.lean))
        .multiply(Q::axis(X, 0.27));
    r.limb(
        ARM,
        ID,
        near,
        wrist,
        [near.x - 0.25, near.y - 0.23, near.z + 0.51],
        tip_q,
        p.guard,
    );
}

fn seat_pommel(r: &mut Rig, weight: f64, sculpt: bool, cut: Action) {
    let mut local_q: Q;
    let mut tip_q: Q;
    let delta: V;
    let mut frame = r.b[ARM].q.multiply(r.b[ELBOW].q);
    let mut wrist = r.b[ELBOW]
        .position
        .apply_quaternion(r.b[ARM].q)
        .add(r.b[ARM].position)
        .add(r.b[HAND].position.apply_quaternion(frame));
    frame = frame.multiply(r.b[HAND].q);
    // The Blender hilt runs through the fist below the wrist joint. The
    // procedural sword has a curved tip and its handle sits on the joint.
    let socket = r.b[SUPPORT];
    if sculpt && socket.present {
        delta = socket.position;
    } else if sculpt {
        delta = V::new(-0.094, -0.024, 0.036);
    } else {
        delta = V::new(-0.078, 0.0, 0.0);
    }
    let mut spacing = delta.apply_quaternion(frame);
    let mut blade = frame;
    frame = frame.multiply(Q::axis(X, -0.32 - 0.27 * weight));
    let palm = if sculpt {
        V::new(0.0, -0.037, -0.023)
    } else {
        V::new(0.0, -0.036, 0.015)
    };
    spacing = spacing.sub(palm.apply_quaternion(frame));
    let far = r.b[OFF_ARM].position;
    if cut.present {
        // Fit the rigid handle between both arms. Pull the front wrist in
        // when the far palm would have to leave the pommel to reach it.
        let near = r.b[ARM].position;
        let mut center = far.sub(spacing);
        let front = r.b[ELBOW].position.length() + r.b[HAND].position.length() - 0.003;
        let back = r.b[OFF_ELBOW].position.length() + r.b[OFF_HAND].position.length() - 0.003;
        // The rising pommel passes close to the far socket. Guide it in
        // front of the ribs so the support elbow never flips across its pole.
        if cut.clip == motion::RISING {
            let clear = pulse(cut.phase, 0.42, 0.469, 0.525, 0.62);
            wrist.x = mix(
                wrist.x,
                f64::max(wrist.x, center.x + 0.143),
                clear * cut.weight,
            );
        }
        // Aim through the projected breastplate. The support hand can
        // pull the wrist back, so refit the rigid pair after each correction.
        let hit = cut.intercept;
        let guard = cut.clip == motion::GUARD;
        let aim = if !hit.present {
            0.0
        } else {
            if !hit.weight.is_nan() {
                hit.weight
            } else {
                pulse(cut.phase, 0.386, 0.42, 0.427, 0.498)
            }
        };
        let view = r.chest_view();
        let angle = (14.0 * PI) / 180.0;
        // Carry the bracer above the loaded knee while the sword comes
        // back. Use the solved knee so haste and a late plant agree.
        if active(cut.landing) {
            let knee = r.world(OFF_KNEE, V::default());
            let grip = r.world(TORSO, wrist);
            let lift = (knee.y - grip.y) * f64::cos(angle) - (knee.z - grip.z) * f64::sin(angle);
            let up =
                V::new(0.0, f64::cos(angle), -f64::sin(angle)).apply_quaternion(r.chest_view());
            wrist =
                wrist.add_scaled_vector(up, cut.landing * f64::max(0.0, 0.16 + lift / r.scale.y));
        }
        // Three refits should spend one blend weight in total.
        let correction = if active(aim) {
            1.0 - f64::cbrt(1.0 - aim)
        } else {
            0.0
        };
        if active(aim) && hit.present {
            // Leave a blade's width beyond the tsuba at close range. Drop the
            // guarding fist under the incoming line to cross steel at a steep angle.
            let grip = r.world(TORSO, wrist);
            let size = r.scale.y;
            let dx = hit.x - grip.x;
            let spread = if hit.overhead { 0.134 } else { 0.031 };
            let pull = if guard {
                dx + spread * size
            } else {
                f64::min(0.0, dx - 0.14 * size)
            };
            let lower = if guard {
                (grip.z * f64::sin(angle) - hit.y) / f64::cos(angle) - grip.y - 0.23 * size
            } else {
                0.0
            };
            wrist = wrist
                .add_scaled_vector(V::new(pull, lower, 0.0).apply_quaternion(view), aim / size);
        }
        for i in 0..4 {
            if i != 0 && active(aim) && hit.present {
                let grip = r.world(TORSO, wrist);
                let dx = if guard {
                    hit.x - grip.x
                } else {
                    f64::max(0.055, hit.x - grip.x)
                };
                let dy = (grip.z * f64::sin(angle) - hit.y) / f64::cos(angle) - grip.y;
                let target = V::new(
                    dx,
                    if guard {
                        f64::max(0.105 * r.scale.y, dy)
                    } else {
                        dy
                    },
                    0.0,
                )
                .normalize()
                .apply_quaternion(view);
                let ray = r.b[TIP].position.normalize().apply_quaternion(blade);
                local_q = Q::arc(ray, target);
                tip_q = ID.slerp(local_q, correction);
                blade = blade.premultiply(tip_q);
                frame = frame.premultiply(tip_q);
                spacing = spacing.apply_quaternion(tip_q);
                center = far.sub(spacing);
            }
            wrist = wrist.sub(near).clamp_length(0.121, front).add(near);
            wrist = wrist.sub(center).clamp_length(0.121, back).add(center);
        }
        let mut pole = r.b[ELBOW].position.apply_quaternion(r.b[ARM].q).add(near);
        if active(cut.landing) {
            pole = pole.add_scaled_vector(
                V::new(-0.09, 0.04, 0.24).apply_quaternion(r.chest_view()),
                cut.landing,
            );
        }
        r.limb(ARM, ID, near, wrist, pole.array(), blade, 1.0);
        r.share_twist(ELBOW);
    }
    wrist = wrist.add(spacing);
    r.limb(
        OFF_ARM,
        ID,
        far,
        wrist,
        [
            far.x - 0.51,
            far.y - 0.45,
            far.z - 0.18 - 0.34 * (cut.weight),
        ],
        frame,
        weight,
    );
    r.share_twist(OFF_ELBOW);
}

// Solve in chest space, after all edge pitch and ground corrections.
// Translate the second reach sphere by the distance between the hands.
// Both arms can then reach any primary wrist in their intersection.
fn support_odachi(
    r: &mut Rig,
    yaw: f64,
    guard: f64,
    recoil: Recoil,
    sample: &Palette,
    contact: Strike,
    action: Action,
) {
    let t = action.phase;
    let weight = (action.weight) * (1.0 - (recoil.weight));
    let chamber = weight * pulse(t, 0.0, 0.067, 0.37, 0.42);
    let cock = pulse(t, 0.096, 0.246, 0.246, 0.362);
    let strike = weight * pulse(t, 0.35, 0.42, 0.455, 0.54);
    let drag = weight * pulse(t, 0.435, 0.54, 0.62, 0.84);
    let near = r.b[ARM].position;
    let far = r.b[OFF_ARM].position;
    let mut frame = r.b[ARM].q.multiply(r.b[ELBOW].q);
    let mut wrist = r.b[ELBOW]
        .position
        .apply_quaternion(r.b[ARM].q)
        .add(near)
        .add(r.b[HAND].position.apply_quaternion(frame));
    frame = frame.multiply(r.b[HAND].q);
    if active(chamber) {
        // Aim from the midpoint of the shoulder line in camera space.
        // Carry the tsuba beyond the visor before lifting. Both hands
        // stay on the same side of the crest as the belt turns underneath.
        // Pull low across the belt, circle up outside the mask, then lead
        // with the pommel while the point is still falling behind the crown.
        let low = pulse(t, 0.0, 0.066, 0.066, 0.157);
        let raise = smooth((t - 0.056) / 0.148);
        let draw = smooth((t - 0.15) / 0.137);
        let throw_arm = smooth((t - 0.246) / 0.104);
        let lag = pulse(t, 0.195, 0.298, 0.298, 0.36);
        let mut view = to_chest_space(r).multiply(Q::axis(Y, -yaw));
        let goal = V::new(
            0.32 - 0.185 * low - 0.204 * cock + 0.089 * throw_arm,
            -0.146 + 0.308 * raise + 0.206 * draw - 0.157 * throw_arm,
            0.051 + 0.145 * low + 0.074 * cock + 0.052 * lag,
        )
        .apply_quaternion(view)
        .add(near.lerp(far, 0.5));
        wrist = wrist.lerp(goal, chamber);
        let pitch = -0.26 + 1.68 * raise + 0.8 * draw + 0.39 * lag + (action.tremor);
        // Cant the returning edge outboard of the kabuto as it passes vertical.
        view = view.multiply(Q::axis(Y, 0.42 * (cock - low)));
        frame = frame.slerp(view.multiply(Q::axis(Z, pitch)), chamber);
    }
    // Drive both fists past the visor, then let the point trail the
    // rising breastplate. Solve both arms around the same edge line.
    let intercept = weight * pulse(t, 0.302, 0.356, 0.49, 0.55);
    let haul = weight * pulse(t, 0.48, 0.55, 0.805, 0.95) * (1.0 - (contact.plant));
    if active(intercept) || active(haul) {
        let mut view = to_chest_space(r).multiply(Q::axis(Y, -yaw));
        let lift = smooth((t - 0.722) / 0.176);
        // Carry the hilt past the brow while the point hangs behind. Keep
        // one continuous arc through the check and into the road pin.
        let hands = smooth((t - 0.314) / 0.092);
        let edge = blade_snap(t, 0.336);
        let pass = smooth((t - 0.42) / 0.114);
        let goal = V::new(
            0.346 - 0.047 * (1.0 - hands) + 0.039 * arc(hands) - 0.128 * lift,
            0.068 + 0.143 * (1.0 - hands) - 0.124 * pass - 0.082 * haul,
            0.016 + 0.152 * (1.0 - hands),
        )
        .apply_quaternion(view)
        .add(near.lerp(far, 0.5));
        let guide = f64::max(intercept, haul);
        wrist = wrist.lerp(goal, guide);
        let pitch = mix(2.24, -0.085, edge) - 0.48 * pass + 0.35 * lift + 0.62 * (action.deflect);
        view = view.multiply(Q::axis(
            Z,
            pitch - f64::atan2(r.b[TIP].position.y, r.b[TIP].position.x),
        ));
        frame = frame.slerp(view, guide);
    }
    if active(action.sweep) {
        let amount = weight * action.sweep;
        let turn = smooth((t - 0.279) / 0.119);
        let mut view = to_chest_space(r).multiply(Q::axis(Y, -yaw));
        let goal = V::new(
            mix(-0.138, 0.346, turn),
            0.065 - 0.084 * arc(turn),
            0.016 + 0.309 * (1.0 - turn),
        )
        .apply_quaternion(view)
        .add(near.lerp(far, 0.5));
        wrist = wrist.lerp(goal, amount);
        // Lag the point behind the wrists until the blade passes broadside.
        let edge = blade_snap(t, 0.33);
        let pass = smooth((t - 0.42) / 0.09);
        view = view.multiply(Q::axis(Y, -2.81 * (1.0 - edge) + 0.48 * pass));
        view = view.multiply(Q::axis(
            Z,
            0.36 * (1.0 - edge) + 0.62 * (action.deflect)
                - f64::atan2(r.b[TIP].position.y, r.b[TIP].position.x),
        ));
        frame = frame.slerp(view, amount);
    }
    // Turn the flaming edge out of the crest's silhouette on launch.
    // Roll both gauntlets together as the pommel hand pulls through.
    frame = frame.multiply(Q::axis(
        X,
        -(0.67 + 0.67 * smooth((t - 0.305) / 0.052)) * chamber + 0.54 * strike - 0.36 * drag,
    ));
    // Blow the elbows apart around the rigid hilt. Transfer the sampled
    // wrist from the midpoint of the two shoulders, outside the visor.
    let flare = if recoil.present {
        recoil.weight * pulse(recoil.phase, 0.025, 0.14, 0.36, 0.65)
    } else {
        0.0
    };
    if recoil.present {
        let view = to_chest_space(r).multiply(Q::axis(Y, -yaw));
        let mut goal = V::read(&sample.positions[(13.0 * 3.0) as usize..]);
        for id in [11.0, 14.0] {
            goal = goal.add_scaled_vector(V::read(&sample.positions[(id * 3.0) as usize..]), -0.5);
        }
        // Collapse the shared grip toward the plate before the ribs yield.
        goal.x -= 0.087 * recoil.snap;
        goal.y -= 0.056 * recoil.snap + 0.105 * recoil.drag;
        goal = goal.apply_quaternion(view).add(near.lerp(far, 0.5));
        wrist = wrist.lerp(goal, recoil.weight);
        let lead = 1.0 - smooth(recoil.phase / 0.1);
        let deflect = recoil.weight * (1.0 + lead * (1.0 - recoil.weight));
        frame = frame.slerp(
            view.multiply(Q::axis(Z, 0.34 * recoil.snap - 0.71 * recoil.drag))
                .multiply(Q::read(&sample.rotations[(17.0 * 4.0) as usize..])),
            deflect,
        );
    }
    let primary = r.b[PRIMARY];
    let support = r.b[SUPPORT];
    let span = f64::abs(
        (primary.position.x)
            - (if support.present {
                support.position.x
            } else {
                -0.148
            }),
    );
    let mut spacing = V::new(span, 0.0, 0.0).apply_quaternion(frame);

    let reach = r.b[ELBOW].position.length() + r.b[HAND].position.length() - 0.004;
    let rear_reach = r.b[OFF_ELBOW].position.length() + r.b[OFF_HAND].position.length() - 0.006;
    // The off-hand gauntlet needs clearance over the breastplate on the
    // low guard. Move the pair as a unit before constraining their reach.
    let chest = 1.0 - smooth((f64::abs(wrist.y - spacing.y - near.y) - 0.13) / 0.12);
    // Above the visor the wrist can pass behind the local shoulder as
    // the chest turns. Keep the low-guard stop out of that overhead arc.
    wrist.x = mix(
        f64::max(wrist.x, spacing.x + chest * 0.138 * (1.0 - flare)),
        wrist.x,
        chamber,
    );
    let fit = |frame: Q, wrist: &mut V, spacing: &mut V| {
        let center: V;
        {
            *spacing = V::new(span, 0.0, 0.0).apply_quaternion(frame);
            center = far.add(*spacing);
            // Leave space for the bracer when the sword passes the far shoulder.
            *wrist = wrist.sub(center).clamp_length(0.11, rear_reach).add(center);
            let radius = wrist.distance_to(near);
            if radius > reach || radius < 0.11 {
                let front = if radius < 0.11 { 0.11 } else { reach };
                *wrist = wrist.sub(near).set_length(front).add(near);
                let d = wrist.distance_to(center);
                if d > rear_reach || d < 0.11 {
                    let solve = crate::rig::motion_ik(
                        near.array(),
                        center.array(),
                        wrist.array(),
                        front,
                        if d < 0.11 { 0.11 } else { rear_reach },
                    )
                    .0;
                    *wrist = V::read(&solve[0..]);
                }
            }
        }
    };
    fit(frame, &mut wrist, &mut spacing);
    // The odachi extends well past the impact lane. Pin its point beyond
    // the target, rotating the whole grip around it to satisfy both arms.
    let plant = contact.plant;
    let scale = r.scale.y;
    let floor = -(contact.altitude) * scale + (1.0 - plant) * 0.025 * scale;
    if contact.present && active(plant) {
        // The road projection and free swing use different wrist paths.
        // Blend the solved grip back to its free arc before the pin expires.
        let free_frame = frame;
        let free_wrist = wrist;
        let mut pin = r.world(TORSO, r.b[TIP].position.apply_quaternion(frame).add(wrist));
        pin.y = f64::max(pin.y, r.b[ROOT].position.y + floor);
        pin = pin.lerp(
            V::new(
                r.b[ROOT].position.x - contact.retreat
                    + (if contact.defeat { 0.94 } else { 1.23 }) * r.scale.x,
                r.b[ROOT].position.y - contact.altitude * scale,
                r.b[ROOT].position.z,
            ),
            plant,
        );
        pin = r.chest_local(pin);
        // On the club clip the shorter hilt path can pass through the
        // Lord's shoulder. Guide the longer odachi in front of the breastplate
        // before fitting the two reaches around the pinned tip.
        if !action.present {
            wrist = wrist.lerp(V::new(0.29, 0.155, -0.035), plant);
        }
        let aim = pin.sub(wrist);
        let blade = r.b[TIP].position.apply_quaternion(frame);
        frame = frame.premultiply(Q::arc(blade.normalize(), aim.normalize()));
        let support = r.b[TIP].position.add(V::new(span, 0.0, 0.0));
        for pass in 0..4 {
            let rear = pass % 2 == 0;
            let origin = if rear { far } else { near };
            let length = if rear { rear_reach } else { reach };
            let ray = (if rear { support } else { r.b[TIP].position }).apply_quaternion(frame);
            let mut goal = pin.sub(ray);
            if goal.distance_to(origin) <= length {
                continue;
            }
            let joint = crate::rig::motion_ik(
                origin.array(),
                pin.array(),
                goal.array(),
                length,
                ray.length(),
            )
            .0;
            goal = V::read(&joint[0..]).sub(pin).mul(-1.0).normalize();
            frame = frame.premultiply(Q::arc(ray.normalize(), goal));
        }
        wrist = pin.sub(r.b[TIP].position.apply_quaternion(frame));
        let release = 1.0 - smooth(plant / 0.5);
        frame = frame.slerp(free_frame, release);
        wrist = wrist.lerp(free_wrist, release);
        fit(frame, &mut wrist, &mut spacing);
    }
    // Swing around the wrists on low casts. Preserve the blade length
    // and roll, even when the point is almost vertically below the grip.
    let mut parent = r.b[HIPS].q;
    if r.b[LUMBAR].present {
        parent = parent.multiply(r.b[LUMBAR].q);
    }
    let up = Y.apply_quaternion(parent.multiply(r.b[TORSO].q).invert());

    for _i in 0..4 {
        let blade = r.b[TIP].position.apply_quaternion(frame);
        let y = blade.dot(up);
        let height = r.world(TORSO, wrist).y;
        let limit = (r.b[ROOT].position.y + floor - height) / scale;
        if y >= limit - 0.00001 {
            break;
        }
        let aim = blade
            .add_scaled_vector(up, -y)
            .set_length(f64::sqrt(f64::max(0.0, blade.length_sq() - limit * limit)))
            .add_scaled_vector(up, limit);
        frame = frame.premultiply(Q::arc(blade.normalize(), aim.normalize()));
        fit(frame, &mut wrist, &mut spacing);
    }
    r.limb(
        ARM,
        ID,
        near,
        wrist,
        [
            near.x - 0.29 + 0.52 * chamber,
            near.y - 0.46 + (0.15 + 0.54 * cock) * chamber - 0.22 * drag + 0.61 * flare,
            near.z + 0.67 - 0.42 * guard
                + (0.24 + 0.4 * cock) * chamber
                + 0.26 * strike
                + 0.57 * flare,
        ],
        frame,
        1.0,
    );
    r.limb(
        OFF_ARM,
        ID,
        far,
        wrist.sub(spacing),
        [
            far.x - 0.37 + 0.215 * guard + 2.4 * guard * (1.0 - guard) - 0.18 * strike,
            far.y - 0.68 + 0.47 * guard + 0.19 * chamber + 0.19 * drag + 0.55 * flare,
            far.z - 0.24 - 0.19 * guard - 0.1 * drag - 0.65 * flare - 0.55 * cock * chamber,
        ],
        frame,
        1.0,
    );
    r.share_twist(OFF_ELBOW);
}

fn forward_pitch(rotation: Q, yaw: f64) -> f64 {
    let up = Y.apply_quaternion(rotation);
    f64::atan2(up.x * f64::cos(yaw) + up.z * f64::sin(yaw), up.y)
}

// Split the turn about the actor's vertical, before the spine pitches.
// The shoulders carry the wrists forward, but the sword keeps its attack
// line as the chest passes through it. Spot the target with the head.
fn accent(r: &mut Rig, a: Action, yaw: f64) {
    let mut local_q: Q;
    let lower_q: Q;
    let delta: V;
    let midpoint: V;
    let head_joint = if r.b[NECK].present { NECK } else { HEAD };
    let spine_joint = if r.b[LUMBAR].present { LUMBAR } else { TORSO };
    let w = a.weight;
    r.b[HIPS].q = r.b[HIPS].q.multiply(Q::axis(Y, a.pelvis * w));
    (r.b[spine_joint]).q = (r.b[spine_joint])
        .q
        .premultiply(Q::axis(Y, (a.twist - a.pelvis) * w));
    let vertical = Y.apply_quaternion(to_chest_space(r));
    (r.b[head_joint]).q = (r.b[head_joint])
        .q
        .premultiply(Q::axis(vertical, ((a.head_lag) - 0.8 * a.twist) * w));
    r.b[ARM].q = r.b[ARM].q.premultiply(Q::axis(vertical, -a.twist * w));
    if active(a.extend) {
        // Split the change evenly between shoulder and wrist. Both rotate
        // around the elbow axis, preserving the orientation of the steel.
        let flexion = r.b[ELBOW].q.angle_to(ID);
        let next = f64::max(0.075, f64::min(2.52, flexion * (1.0 - 0.92 * a.extend * w)));
        local_q = Q::axis(Z, (flexion - next) / 2.0);
        r.b[ARM].q = r.b[ARM].q.multiply(local_q);
        r.b[HAND].q = r.b[HAND].q.premultiply(local_q);
        r.b[ELBOW].q = Q::axis(Z, next);
    }
    if active(a.edge_yaw) {
        lower_q = r.b[ARM].q.multiply(r.b[ELBOW].q).invert();
        r.b[HAND].q = r.b[HAND]
            .q
            .premultiply(Q::axis(vertical.apply_quaternion(lower_q), a.edge_yaw * w));
    }
    r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(Z, -a.lean * w));
    r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(X, a.bank * w));
    // Pitch along the line of travel even when the chest is turned into
    // depth. Let the shoulder travel with the spine and keep the gaze level.
    if active(a.pitch) {
        let axis = V::new(-f64::sin(yaw), 0.0, f64::cos(yaw)).apply_quaternion(to_chest_space(r));
        r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(axis, -a.pitch * w));
        (r.b[head_joint]).q = (r.b[head_joint])
            .q
            .premultiply(Q::axis(axis, 0.72 * a.pitch * w));
        r.b[ARM].q = r.b[ARM].q.premultiply(Q::axis(axis, 0.78 * a.pitch * w));
    }
    if r.keeper == 0.0 && a.clip == motion::SLAM {
        // Under this much twist a local bank can raise the loaded shoulder.
        // Tip the shoulder line against gravity, keeping the head on target.
        let drag = pulse(a.phase, 0.035, 0.15, 0.24, 0.337);
        let arch = pulse(a.phase, 0.246, 0.36, 0.441, 0.506);
        let up = Y.apply_quaternion(to_chest_space(r));
        let slope = f64::asin(f64::max(-1.0, f64::min(1.0, up.z)));
        let crush = pulse(a.phase, 0.515, 0.593, 0.68, 0.75);
        let pull = pulse(a.phase, 0.737, 0.79, 0.831, 0.904);
        // The shaft trails the downswing. Let the near shoulder keep
        // dropping after the rim stops, then dip again on the failed pull.
        let yield_shoulder = pulse(a.phase, 0.56, 0.64, 0.65, 0.731);
        let tilt = (-0.96 - slope) * drag
            + (0.67 - slope) * arch
            + (-0.49 - 0.42 * yield_shoulder - slope) * crush
            + (-0.82 - slope) * pull;
        if active(tilt) && f64::abs(up.z) < 0.999 {
            let axis = Z.cross(up).normalize();
            r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(axis, tilt * w));
            (r.b[head_joint]).q = (r.b[head_joint])
                .q
                .premultiply(Q::axis(axis, -0.72 * tilt * w));
        }
    }
    r.b[HAND].q = r.b[HAND].q.multiply(Q::axis(Z, a.lag * w));
    if a.palm.present {
        let elevation = a.palm.elevation;
        let reach = a.palm.reach;
        // Turn the palm out of depth and point it down the spell's line.
        let horizontal = f64::cos(elevation);
        delta = V::new(
            horizontal * f64::cos(yaw),
            f64::sin(elevation),
            horizontal * f64::sin(yaw),
        )
        .apply_quaternion(to_chest_space(r));
        midpoint = DOWN.apply_quaternion(r.b[OFF_ARM].q);
        local_q = Q::arc(midpoint, delta);
        r.b[OFF_ARM].q = r.b[OFF_ARM].q.premultiply(ID.slerp(local_q, reach));
        r.b[OFF_ELBOW].q = r.b[OFF_ELBOW].q.slerp(Q::axis(Z, 0.15), reach);
    } else if !r.keeper.is_nan() || !r.enemy.is_nan() {
        if !(sword_action(a).present) {
            return;
        }
        // Sweep the free arm around the ribs. The clip's wrist crosses the
        // shoulder during this pass, where the IK elbow can switch sides.
        let dash = a.clip == motion::DASH;
        let sweep = w
            * (if dash {
                pulse(a.phase, 0.14, 0.22, 0.46, 0.6)
            } else {
                if a.clip == motion::SPIN {
                    pulse(a.phase, 0.31, 0.36, 0.49, 0.67)
                } else {
                    pulse(a.phase, 0.21, 0.32, 0.49, 0.67)
                }
            });
        if active(sweep) {
            let drive = smooth(if dash {
                (a.phase - 0.19) / 0.1
            } else {
                (a.phase - 0.3) / 0.12
            });
            local_q = Q::axis(X, 0.34 + 0.49 * f64::sin(PI * drive)).multiply(Q::axis(
                Z,
                mix(1.12, if dash { -0.53 } else { -0.38 }, drive),
            ));
            r.b[OFF_ARM].q = r.b[OFF_ARM].q.slerp(local_q, sweep);
            r.b[OFF_ELBOW].q = r.b[OFF_ELBOW]
                .q
                .slerp(Q::axis(Z, 1.18 - 0.34 * drive), sweep);
            r.b[OFF_HAND].q = r.b[OFF_HAND].q.slerp(ID, sweep);
        }
    }
}

fn ready_arm(r: &mut Rig, p: Stance) {
    r.b[ARM].q = Q::euler(-p.spread, 0.0, p.arm + p.lean, "ZXY");
    r.b[ELBOW].q = Q::euler(0.0, 0.0, p.elbow, "XYZ");
    r.b[HAND].q = Q::euler(0.0, p.sweep, p.blade - p.arm - p.elbow, "ZYX");
}

// The shoulder sockets share the chest bone on both hero skeletons.
// Advance the leading socket around the spine and preserve the gaze
// and arm directions before fitting the two hands to the katana.
fn turn_shoulders(r: &mut Rig, angle: f64) {
    let mut local_q: Q;
    let head_joint = if r.b[NECK].present { NECK } else { HEAD };
    if !active(angle) {
        return;
    }
    let vertical = Y.apply_quaternion(to_chest_space(r));
    local_q = Q::axis(vertical, angle);
    r.b[TORSO].q = r.b[TORSO].q.multiply(local_q);
    local_q = local_q.invert();
    (r.b[head_joint]).q = (r.b[head_joint]).q.premultiply(local_q);
    r.b[ARM].q = r.b[ARM].q.premultiply(local_q);
    r.b[OFF_ARM].q = r.b[OFF_ARM].q.premultiply(local_q);
}

fn apply_stance(r: &mut Rig, p: Stance, time: f64, tremor: f64) {
    let mut local_q: Q;
    let mut lower_q: Q;
    let upper_q: Q;
    let tip_q: Q;
    let head_joint = if r.b[NECK].present { NECK } else { HEAD };
    let action = p.meta.action;
    let mut sample = sample_clip(action.clip, action.phase);
    let weight = action.weight;
    // Hero travel arrives in stage units. Keeper steps are normalized
    // by the displayed height in monsterStance.
    let keeper = r.keeper;
    let enemy = r.enemy;
    let hero = keeper.is_nan() && enemy.is_nan();
    // Read the absolute boot yaw before the recoil reuses the scratch palette.
    let boot = 7.0 * 4.0;
    let pivot = if hero || keeper == 2.0 {
        2.0 * f64::atan2(
            sample.rotations[(boot + 1.0) as usize],
            sample.rotations[(boot + 3.0) as usize],
        ) * weight
    } else {
        0.0
    };
    let travel = (p.meta.ground_travel) / (if hero { r.scale.y * r.height } else { 1.0 });
    let contact = p.meta.strike;
    let back = (contact.retreat) / r.scale.y;
    let advance = travel * f64::cos(p.yaw);
    // The odachi has a single grounded weight transfer under the raised arms.
    let executioner = action.clip == motion::ODACHI;
    let mut transfer = if executioner {
        p.shift
    } else {
        mix(
            f64::max(-0.113, f64::min(0.113, p.shift + advance)),
            sample.positions[0] + (action.shift),
            weight,
        )
    };
    let sink = 0.53 - sample.positions[1] + (action.sink);
    if active(action.center) {
        transfer = mix(transfer, (p.left + p.right) / 2.0, action.center * weight);
    }
    let seat = action.seat;
    let mut drop = if executioner {
        p.crouch
    } else {
        mix(
            p.crouch,
            if seat.present {
                mix(sink, seat.depth, seat.weight)
            } else {
                sink
            },
            weight,
        )
    };
    r.b[HIPS].position = V::new(
        transfer - advance + back * f64::cos(p.yaw),
        0.0,
        (back - travel) * f64::sin(p.yaw) + p.sway,
    );
    // Only the return somersault rotates the whole leg frame. At launch
    // even a subpixel toe lift must leave the rear pivot in road space.
    let roll = if action.vault { 0.0 } else { p.roll };
    r.b[HIPS].q = Q::euler(0.0, p.pelvis, roll, "ZYX");
    if active(weight) {
        local_q = Q::axis(Z, roll).multiply(Q::read(&sample.rotations[(0.0) as usize..]));
        r.b[HIPS].q = r.b[HIPS].q.slerp(local_q, weight);
    }
    r.b[LUMBAR].q = ID;
    r.b[NECK].q = ID;
    r.b[TORSO].q = Q::euler(p.bank, p.twist, -p.lean, "ZYX");
    if r.b[LUMBAR].present && active(p.stream) && !action.present {
        // Carry the forward pitch through the belt and lumbar joints.
        // The knees are solved below against the tilted hip sockets.
        let pitch = 0.93 * p.lean * p.stream;
        let axis = V::new(-f64::sin(p.yaw), 0.0, f64::cos(p.yaw));
        r.b[HIPS].q = r.b[HIPS].q.premultiply(Q::axis(axis, -pitch));
        r.b[TORSO].q = Q::euler(p.bank, p.twist, -p.lean + pitch, "ZYX");
    }
    r.b[HEAD].q = Q::euler(
        -p.bank * 0.72,
        -p.twist * 0.72 - 0.11 + p.head_turn,
        p.lean * 0.69 + p.look + p.tilt,
        "XYZ",
    );
    ready_arm(r, p);
    r.b[OFF_ARM].q = Q::euler(
        p.spread + 0.102 * p.impact,
        0.0,
        p.off + p.lean - 0.21 * p.impact,
        "ZXY",
    );
    r.b[OFF_ELBOW].q = Q::euler(0.0, 0.0, p.bend, "XYZ");
    r.b[OFF_HAND].q = Q::euler(-0.41 * p.open, 0.0, 0.34 * p.open, "XYZ");
    r.b[WEAPON].q = ID;
    // Set odachi pitch in chest space so drawing the elbow inward does
    // not roll the pommel through the breastplate.
    if keeper == 2.0 {
        r.b[HAND].q = r.b[ARM]
            .q
            .multiply(r.b[ELBOW].q)
            .invert()
            .multiply(Q::axis(Y, p.sweep))
            .multiply(Q::axis(Z, p.blade + p.lean));
    }
    if hero && active(p.guard) {
        middle_guard(r, p);
    }
    if action.present && active(weight) {
        retarget(r, sample.rotations, action);
        accent(r, action, p.yaw);
    }
    // The scratch handle is reused. Consume the attack palette completely
    // before sampling the interruption, including on a frozen contact.
    let recoil = p.meta.recoil;
    if recoil.present {
        sample = sample_clip(BROKEN_GUARD, recoil.phase);
        let shock = pulse(recoil.phase, 0.0, 0.105, 0.154, 0.32);
        let catch_step = pulse(recoil.phase, 0.65, 0.78, 0.82, 1.0);
        // Hold the belt under the first guard check. Let the breastplate
        // retreat before the legs absorb the horizontal skid.
        let yield_hip = smooth((recoil.phase - 0.087) / 0.26);
        let seat = pulse(recoil.phase, 0.166, 0.349, 0.428, 0.61);
        let drift = sample.positions[0] - 0.062 * seat + 0.03 * catch_step;
        let dx = (mix(-0.042, drift, yield_hip) - transfer) * recoil.weight;
        transfer += dx;
        r.b[HIPS].position.x += dx;
        let absorb = 0.53 - sample.positions[1] + 0.094 * seat - 0.017 * catch_step;
        drop = mix(drop, mix(0.135, absorb, yield_hip), recoil.weight);
        r.b[HIPS].q = r.b[HIPS]
            .q
            .slerp(Q::read(&sample.rotations[0..]), recoil.weight);
        retarget(
            r,
            sample.rotations,
            Action {
                clip: BROKEN_GUARD,
                weight: recoil.weight,
                present: true,
                ..Default::default()
            },
        );
        // Buckle under the leading plate, then catch on the other shoulder.
        // The shared hilt is fitted after this interruption.
        r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(
            X,
            (0.31 * shock - 0.24 * catch_step) * recoil.weight,
        ));
        let skid = pulse(recoil.phase, 0.094, 0.27, 0.39, 0.65);
        let swing = pulse(recoil.phase, 0.21, 0.414, 0.49, 0.77);
        r.b[HIPS].q = r.b[HIPS]
            .q
            .multiply(Q::axis(Y, -0.37 * skid * recoil.weight));
        r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(
            Y,
            (0.31 * skid - 0.26 * shock - 0.39 * swing) * recoil.weight,
        ));
        r.b[HEAD].q = r.b[HEAD]
            .q
            .multiply(Q::axis(Y, 0.28 * swing * recoil.weight));
        r.b[HEAD].q = r.b[HEAD].q.multiply(Q::axis(
            Z,
            (0.53 * recoil.snap - 0.19 * recoil.arch) * recoil.weight,
        ));
        let axis =
            V::new(-f64::sin(p.yaw), 0.0, f64::cos(p.yaw)).apply_quaternion(to_chest_space(r));
        let retreat = pulse(recoil.phase, 0.068, 0.161, 0.192, 0.305);
        r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(
            axis,
            (0.25 * recoil.arch + 0.21 * retreat + 0.24 * recoil.snap * (1.0 - recoil.arch)
                - 0.22 * recoil.drag)
                * recoil.weight,
        ));
    }
    let cut = if hero {
        sword_action(action)
    } else {
        Action::default()
    };
    let air = p.meta.airborne;
    let line = if action.vault {
        Spine::default()
    } else {
        action.spine
    };
    let flight = air.weight;
    let shape = flight + (line.weight) * weight * (1.0 - (recoil.weight)) * (1.0 - flight);
    // Crossfade even when a launch interrupts an unfinished attack.
    let spine = if air.present && line.present && active(shape) {
        Spine {
            belt: mix(line.belt, air.belt, flight / shape),
            lumbar: mix(line.lumbar, air.lumbar, flight / shape),
            chest: mix(line.chest, air.chest, flight / shape),
            present: true,
            ..Default::default()
        }
    } else {
        if air.present {
            air
        } else {
            line
        }
    };
    if spine.present && (cut.present || active(shape)) {
        // Keep the transition out of the thighs. During the action let
        // each line override that safety limit, preserving bank and yaw.
        let incline = forward_pitch(to_chest_space(r).invert(), p.yaw);
        let limit = if cut.clip == motion::KESA { 0.87 } else { 0.74 };
        let open = mix(
            if cut.present {
                f64::max(0.0, incline - limit) * weight * pulse(cut.phase, 0.09, 0.28, 0.71, 0.9)
            } else {
                0.0
            },
            incline - spine.chest,
            shape,
        );
        if active(open) {
            let axis =
                V::new(-f64::sin(p.yaw), 0.0, f64::cos(p.yaw)).apply_quaternion(to_chest_space(r));
            r.b[TORSO].q = r.b[TORSO].q.multiply(Q::axis(axis, open));
            (r.b[head_joint]).q = (r.b[head_joint])
                .q
                .premultiply(Q::axis(axis, -0.83 * open * (1.0 - flight)));
            r.b[ARM].q = r.b[ARM]
                .q
                .premultiply(Q::axis(axis, -(shape - flight) * open));
            if action.palm.present {
                r.b[OFF_ARM].q = r.b[OFF_ARM]
                    .q
                    .premultiply(Q::axis(axis, -action.palm.reach * open));
            }
        }
    }
    let slump = if enemy == 1.0 {
        p.meta.kneel.weight
    } else {
        0.0
    };
    if r.b[LUMBAR].present && (hero || keeper == 0.0 || keeper == 2.0 || active(slump)) {
        // Follow deep leans and turns with the belt. Share the remaining
        // rotation across lumbar and ribs without changing the chest aim.
        local_q = r.b[LUMBAR].q.multiply(r.b[TORSO].q).normalize();
        // The odachi winds just beyond a half turn. Preserve the clip's
        // signed arc here: shortest-path slerp would flip the pelvis when
        // the chest crosses 180 degrees, twice on the horizontal feint.
        let angle = if executioner && !recoil.present {
            2.0 * f64::acos(f64::min(1.0, f64::max(-1.0, local_q.w)))
        } else {
            local_q.angle_to(ID)
        };
        if angle > 1.15 {
            let follow = 0.76 * (angle - 1.15);
            if angle > PI {
                let axis = V::new(local_q.x, local_q.y, local_q.z).normalize();
                lower_q = Q::axis(axis, follow);
            } else {
                lower_q = ID.slerp(local_q, follow / angle);
            }
            r.b[HIPS].q = r.b[HIPS].q.multiply(lower_q);
            local_q = local_q.premultiply(lower_q.invert());
        }
        // The low spine otherwise stays vertical through most of a cut.
        // Carry part of the screen-plane incline into the belt, removing
        // exactly that rotation from the spine to preserve the weapon aim.
        let cutting = action.present
            && (executioner
                || action.clip == motion::SLAM
                || (hero && (sword_action(action).present || action.counter_cut.present)));
        // Lead with the mask in middle guard as well. Carry the pitch
        // through the belt while the sword shoulder hangs loose.
        let amount = mix(
            if cutting {
                weight
                    * (if hero {
                        0.45
                    } else {
                        if executioner {
                            0.39
                        } else {
                            0.29
                        }
                    })
            } else {
                0.0
            },
            0.38,
            recoil.weight,
        ) + (if hero {
            0.62 * p.guard * (1.0 - weight)
        } else {
            0.49 * slump
        });
        if active(amount) || active(shape) {
            let up = Y.apply_quaternion(local_q).apply_quaternion(r.b[HIPS].q);
            let incline = f64::atan2(
                up.x * f64::cos(p.yaw) + up.z * f64::sin(p.yaw),
                f64::max(0.25, up.y),
            );
            let axis = V::new(-f64::sin(p.yaw), 0.0, f64::cos(p.yaw))
                .apply_quaternion(r.b[HIPS].q.invert());
            let belt = if spine.present && active(shape) {
                mix(
                    -amount * incline,
                    forward_pitch(r.b[HIPS].q, p.yaw) - spine.belt,
                    shape,
                )
            } else {
                -amount * incline + 0.19 * (action.deflect) * (1.0 - (recoil.weight))
            };
            lower_q = Q::axis(axis, belt);
            r.b[HIPS].q = r.b[HIPS].q.multiply(lower_q);
            local_q = local_q.premultiply(lower_q.invert());
        }
        if active(shape) && cut.clip == motion::DASH {
            // Once horizontal, roll the belt about the long axis of the
            // lunge. Counter-rotate above it so the point stays on target.
            lower_q = Q::axis(Y, -0.28 * shape);
            r.b[HIPS].q = r.b[HIPS].q.multiply(lower_q);
            local_q = local_q.premultiply(lower_q.invert());
        }
        r.b[LUMBAR].q = ID.slerp(local_q, 0.46);
        if spine.present && active(shape) {
            // Bend through the waist without disturbing the solved shoulder
            // frame. The remaining rotation belongs to the upper back.
            upper_q = r.b[HIPS].q.multiply(r.b[LUMBAR].q);
            let bend = forward_pitch(upper_q, p.yaw) - spine.lumbar;
            let axis =
                V::new(-f64::sin(p.yaw), 0.0, f64::cos(p.yaw)).apply_quaternion(upper_q.invert());
            r.b[LUMBAR].q = r.b[LUMBAR].q.multiply(Q::axis(axis, bend * shape));
        }
        r.b[TORSO].q = r.b[LUMBAR].q.invert().multiply(local_q);
    }
    if hero {
        let reach = if cut.present {
            cut.extend * weight
        } else {
            0.0
        };
        turn_shoulders(r, p.shoulder * (1.0 - weight) + 0.18 * reach);
    }
    r.b[HIPS].position.x += tremor;
    feet(
        r,
        p,
        transfer + tremor,
        drop,
        mix(
            pivot + (action.pivot),
            if recoil.present {
                -0.46 * pulse(recoil.phase, 0.1, 0.32, 0.44, 0.71)
            } else {
                0.0
            },
            recoil.weight,
        ),
    );
    if action.vault {
        r.b[HIPS].q = r.b[HIPS].q.premultiply(Q::axis(Z, p.roll));
    }
    if p.meta.kneel.present {
        // Hovering robes are skinned to the belt, with no ankle joint at
        // the hem. Rest the hem on the paving before solving the weapon.
        let hem = fallback(keeper_hem(keeper), enemy_hem(enemy));
        // Keep the wyrm's claws above the paving while the toes uncurl.
        let claws = if keeper == 6.0 {
            0.006 + f64::max(0.0, -0.08 * f64::sin(p.right_pitch) - p.heel)
        } else {
            0.0
        };
        r.b[HIPS].position.y = f64::max(hem, r.b[HIPS].position.y + claws);
    }
    if hero {
        free_guard(r, p, action);
    }
    if cut.present {
        katana_line(r, cut, p);
    }
    if hero && action.clip == motion::RISING {
        // Keep the fist ahead of the mask through the high guard. Preserve the
        // sword rotation while the projecting elbow traces the shorter arc.
        let lift = pulse(action.phase, 0.414, 0.475, 0.815, 0.955) * weight;
        if active(lift) {
            let angle = 0.15 + 0.36 * pulse(action.phase, 0.46, 0.63, 0.69, 0.815)
                - 0.56 * smooth((action.phase - 0.78) / 0.14);
            let basis = to_chest_space(r).multiply(Q::axis(Y, -p.yaw));
            let goal = V::new(0.315 * f64::cos(angle), 0.315 * f64::sin(angle), 0.018)
                .apply_quaternion(basis)
                .add(r.b[ARM].position);
            let pole = V::new(0.13, -0.39, 0.28)
                .apply_quaternion(basis)
                .add(r.b[ARM].position);
            let frame = r.b[ARM].q.multiply(r.b[ELBOW].q).multiply(r.b[HAND].q);
            r.limb(ARM, ID, r.b[ARM].position, goal, pole.array(), frame, lift);
            r.b[HAND].q = r.b[ARM].q.multiply(r.b[ELBOW].q).invert().multiply(frame);
        }
    }
    if action.counter_cut.present {
        // Tide clears the casting palm with a backward draw. Bolt drives
        // the point ahead of the raised palm, then folds to high guard.
        let draw = action.counter_cut.draw;
        let tide = action.counter_cut.tide;
        let basis = to_chest_space(r).multiply(Q::axis(Y, -p.yaw));
        let wrist = V::new(
            0.12 + (if tide { -0.39 } else { 0.234 }) * draw,
            0.19 - (if tide { 0.25 } else { 0.162 }) * draw + 0.114 * arc(draw),
            0.096,
        )
        .apply_quaternion(basis)
        .add(r.b[ARM].position);
        let pole = V::new(-0.19, -0.37, 0.41)
            .apply_quaternion(basis)
            .add(r.b[ARM].position);
        let frame = basis.multiply(Q::axis(
            Z,
            mix(1.26, if tide { 2.91 } else { 0.14 }, draw)
                - f64::atan2(r.b[TIP].position.y, r.b[TIP].position.x),
        ));
        aim_weapon(r, wrist, pole, frame, action.counter_cut.weight);
    }
    if r.keeper == 0.0 && action.clip == motion::SLAM {
        swing_kanabo(r, action, p);
    }
    if keeper == 2.0 {
        support_odachi(
            r,
            p.yaw,
            1.0 - weight,
            recoil,
            &sample,
            contact,
            if executioner {
                action
            } else {
                Action::default()
            },
        );
    } else if active(contact.plant)
        || hero
        || enemy == 1.0
        || enemy == 4.0
        || p.meta.kneel.present
        || (keeper == 0.0 && action.clip == motion::SLAM)
    {
        if active(contact.plant) {
            pin_rim(r, contact);
        }
        // A slam may touch the road, even if the root is still airborne.
        let floor = if contact.present {
            (if contact.defeat {
                defeat_rim(keeper)
            } else {
                0.0
            }) - contact.altitude
        } else {
            (if enemy == 8.0 && p.meta.kneel.present {
                0.027
            } else {
                0.018
            }) - (action.clearance) / r.scale.y
        };
        let height = r.local(TIP, V::default()).y;
        if height < floor - 0.0001 {
            let grip = r.local(HAND, V::default());
            let mut offset = r.local(TIP, V::default()).sub(grip);
            let limit = f64::max(-offset.length(), floor - grip.y);
            offset.y = 0.0;
            offset = offset.set_length(f64::sqrt(f64::max(
                0.0,
                r.b[TIP].position.length_sq() - f64::powi(limit, 2),
            )));
            offset.y = limit;
            let mut forearm = r.b[HIPS].q;
            if r.b[LUMBAR].present {
                forearm = forearm.multiply(r.b[LUMBAR].q);
            }
            forearm = forearm
                .multiply(r.b[TORSO].q)
                .multiply(r.b[ARM].q)
                .multiply(r.b[ELBOW].q);
            // Apply only the pitch correction so the palm keeps its authored roll.
            tip_q = Q::arc(
                r.b[TIP].position.normalize().apply_quaternion(r.b[HAND].q),
                offset.normalize().apply_quaternion(forearm.invert()),
            );
            r.b[HAND].q = r.b[HAND].q.premultiply(tip_q);
        }
    }
    if r.keeper == 0.0 || r.keeper == 2.0 {
        r.share_twist(ELBOW);
    }
    if hero {
        let grip = if action.clip == motion::GUARD || cut.present {
            mix(p.guard, 1.0, weight) * (1.0 - (action.palm.reach))
        } else {
            p.guard * (1.0 - weight)
        };
        let sculpt = articulate_hands(r, p, grip, action);
        if active(grip) {
            seat_pommel(
                r,
                grip,
                sculpt,
                if action.intercept.present {
                    action
                } else {
                    cut
                },
            );
            // Pronate after fitting both wrists. This preserves the guard
            // roll while the shoulder solve fades out at the end of a cut.
            let roll = Q::axis(Y, -1.28 * p.guard * (1.0 - weight));
            r.b[ELBOW].q = r.b[ELBOW].q.multiply(roll);
            r.b[HAND].q = r.b[HAND].q.premultiply(roll.invert());
        }
    }
    dive_wings(r, p);

    r.jaw = 0.14 - 0.34 * p.open + 0.028 * (4.0 * time).sin();
}

// Arrest the upstroke, scythe back at the shoulder and snap the wrist
// through last. Mirror about the sternum. The far wing leads the bank.
fn dive_wings(r: &mut Rig, p: Stance) {
    let age = p.meta.dive;
    let collapse = p.meta.collapse;
    if age.is_nan() && !collapse.present {
        return;
    }
    for s in [1.0, -1.0] {
        if !age.is_nan() {
            let t = age - 0.012 * s;
            let load = pulse(t, -0.39, -0.28, -0.19, -0.088);
            let fold = pulse(t, -0.308, -0.186, -0.139, -0.049);
            let sweep = pulse(t, -0.173, -0.063, -0.016, 0.097);
            let catch_air = pulse(t, -0.054, 0.049, 0.071, 0.208);
            let flick = pulse(t, -0.142, -0.023, 0.008, 0.132);
            let weight = dive_weight(age);
            let set = |q: &mut Q, flap: f64, yaw: f64| {
                *q = q.slerp(Q::axis(Y, s * yaw).multiply(Q::axis(X, s * flap)), weight)
            };
            set(
                &mut r.b[if s > 0.0 { ARM } else { OFF_ARM }].q,
                -0.91 * load + 0.73 * sweep - 0.58 * catch_air,
                0.29 * load - 0.94 * fold - 1.14 * sweep + 0.36 * catch_air,
            );
            set(
                &mut r.b[if s > 0.0 { ELBOW } else { OFF_ELBOW }].q,
                0.32 * load - 0.45 * sweep + 0.36 * catch_air,
                -1.14 * fold - 0.49 * sweep + 0.13 * catch_air,
            );
            set(
                &mut r.b[if s > 0.0 { HAND } else { OFF_HAND }].q,
                0.65 * flick - 0.47 * catch_air,
                -0.62 * fold - 0.38 * flick,
            );
        }
        if collapse.present {
            let age = collapse.age;
            let strength = collapse.strength;
            let fold = strength * pulse(age, -0.013, 0.023, 0.07, 0.119);
            let flutter = strength * pulse(age, 0.071, 0.115, 0.205, 0.288);
            let beat = (age - 0.097) * 72.0 + 0.26 * s;
            let wing = &mut r.b[if s > 0.0 { ARM } else { OFF_ARM }];
            wing.q = wing.q.slerp(Q::axis(Y, -1.17 * s), fold);
            wing.q = wing.q.multiply(Q::axis(
                X,
                s * (0.67 * fold + 0.88 * flutter * f64::sin(beat)),
            ));
            let elbow = &mut r.b[if s > 0.0 { ELBOW } else { OFF_ELBOW }];
            elbow.q = elbow.q.multiply(Q::axis(Y, -0.97 * s * fold));
            elbow.q = elbow.q.multiply(Q::axis(
                X,
                s * (0.63 * fold + 0.49 * flutter * f64::sin(beat - 0.95)),
            ));
            let tip = &mut r.b[if s > 0.0 { HAND } else { OFF_HAND }];
            tip.q = tip.q.multiply(Q::axis(
                X,
                s * (-0.66 * fold + 0.63 * flutter * f64::sin(beat - 1.67)),
            ));
        }
    }
}

fn articulate_hands(r: &mut Rig, p: Stance, grip: f64, a: Action) -> bool {
    let open = clamp(p.open);
    let tension = if a.clip == motion::GUARD {
        1.
    } else {
        a.weight * pulse(a.phase, 0.1, 0.32, 0.52, 0.81)
    };
    let curl = (1. - open) * (0.91 + 0.27 * p.guard + 0.21 * tension);
    let rest = 1. - a.weight;
    r.b[OFF_HAND].q = r.b[OFF_HAND]
        .q
        .multiply(Q::axis(X, -0.12 * rest))
        .multiply(Q::axis(Z, -0.21 * rest * (1. - p.guard)))
        .multiply(Q::axis(Y, -0.48 + 0.31 * open + 0.58 * p.guard));
    for (i, end) in [0.46, 0.48, 0.31, 0.04].into_iter().enumerate() {
        let k = i as f64;
        let hook = mix(curl * (0.39 + k * 0.098), end, grip);
        r.fingers[i * 3] = V::new(
            -hook,
            (k - 1.5) * 0.043,
            (k - 1.5) * 0.109 * curl * (1. - grip),
        );
        r.fingers[i * 3 + 1].x = mix(-0.71 * hook + 0.18 * open, -0.86 + 0.09 * k, grip);
        r.fingers[i * 3 + 2].x = mix(0.29 * hook + 0.21 * open, -0.48, grip);
        r.fingers[i * 3 + 12].x = -0.028 * tension;
        r.fingers[i * 3 + 13].x = -(0.02 + k * 0.014) * tension;
    }
    r.fingers[24] = V::new(
        0.21 * curl,
        mix(-0.35 * curl, 0.29, grip),
        mix(-0.59 * curl, -0.22, grip),
    );
    r.fingers[25] = V::new(-0.52 * grip, -0.14 * curl, -0.39 * curl);
    r.fingers[26].z = -0.21 * curl;
    r.sculpt
}

#[wasm_bindgen]
impl MotionPose {
    #[wasm_bindgen(js_name=applyStance)]
    pub fn apply_stance_js(&self, channels: &[f64], data: &mut [f64], time: f64, tremor: f64) {
        if data.len() < 244 {
            return;
        }
        let mut r = Rig::read(data);
        apply_stance(&mut r, self.damped(channels), time, tremor);
        r.write(data)
    }
    #[wasm_bindgen(js_name=roadGait)]
    pub fn road_gait_js(&self, channels: &[f64], data: &mut [f64], phase: f64) {
        if data.len() < 244 {
            return;
        }
        let mut r = Rig::read(data);
        road_gait(&mut r, self.damped(channels), phase);
        r.write(data)
    }
    #[wasm_bindgen(js_name=wolfGait)]
    pub fn wolf_gait_js(
        &self,
        channels: &[f64],
        data: &mut [f64],
        phase: f64,
        run: f64,
        launch: f64,
        fall: f64,
        id: f64,
        tremor: f64,
    ) {
        if data.len() < 244 {
            return;
        }
        let mut r = Rig::read(data);
        wolf_gait(
            &mut r,
            self.damped(channels),
            phase,
            run,
            launch,
            fall,
            id,
            tremor,
        );
        r.write(data)
    }
    #[wasm_bindgen(js_name=diveWings)]
    pub fn dive_wings_js(&self, channels: &[f64], data: &mut [f64]) {
        if data.len() < 244 {
            return;
        }
        let mut r = Rig::read(data);
        dive_wings(&mut r, self.damped(channels));
        r.write(data)
    }
}
pub(crate) mod cloth;

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sole_height_locks_both_ankles_on_the_road() {
        for human in [false, true] {
            let mut r = Rig {
                scale: V::new(1., 1., 1.),
                height: 1.,
                enemy: f64::NAN,
                keeper: f64::NAN,
                ..Default::default()
            };
            r.b[LUMBAR].present = human;
            for (i, side) in [(THIGH, 1.), (OFF_THIGH, -1.)] {
                r.b[i].position = V::new(0., 0., 0.056 * side);
                r.b[i + 1].position = DOWN.mul(if human { 0.25 } else { 0.22 });
                r.b[i + 2].position = DOWN.mul(if human { 0.24 } else { 0.18 });
            }
            let sole = if human { 0.04 } else { 0.067 };
            assert_eq!(sole_height(&r), sole);
            for shift in [-0.04, 0., 0.05] {
                r.b[HIPS].position.x = shift;
                feet(&mut r, ready(), shift, 0.06, 0.);
                for (i, x) in [(THIGH, -0.151), (OFF_THIGH, 0.164)] {
                    let foot = r.local(i + 2, V::default());
                    assert!((foot.y - sole).abs() < 1e-6);
                    assert!((foot.x - x).abs() < 1e-6);
                }
            }
        }
    }
}
