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
    // Keep distance per cycle intact while separating same-slot runners.
    let phase = phase + frac(id * 0.2360679775);
    let beat = TAU * phase;
    let stride = wolf_stride_for(id);
    let spring = 1.0 + 0.29 * f64::sin(id * 1.73);
    let lead = f64::sin(id * 2.4) < 0.0;
    let hop = p.meta.scramble.hop;
    let twist =
        p.meta.scramble.twist + 0.82 * (1. - p.meta.pounce.style.abs()) * p.meta.pounce.leap;
    let step = p.meta.scramble.step;
    let gather = p.meta.pounce.gather;
    let land = p.meta.pounce.land;
    let flight = p.meta.pounce.pitch;
    let leap = p.meta.pounce.leap;
    let style = p.meta.pounce.style;
    // Time-warp the paw throw within the leap. Both endpoints still
    // coincide with the damage clock and grounded paw constraints.
    launch = wolf_phase(id, launch);
    // Open the back from the haunches before throwing the front paws.
    let bound = smooth(launch / 0.69);
    // Keep the paws folded under the shoulders through takeoff, then
    // throw the leading paw first and close the jaws on the damage tick.
    let reach_out = smooth((launch - 0.24 - 0.15 * style) / 0.47);
    // Round the back in the collected flight, flatten it as the legs open.
    let stretch = run * f64::tanh(1.8 * f64::cos(beat + 0.68));
    let arch = 0.32 * style * leap;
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
    let pitch = rock + arch - 0.14 * extend + 0.24 * flex + 0.148 * bound + 0.13 * land + flight;
    let chest = rock - arch + 0.14 * extend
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
                        - (0.105 * style + 0.135 * diagonal * twist) * leap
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
                0.245 * reach_out + (0.11 * style + 0.084 * diagonal * twist) * leap
            } else {
                0.23 * bound
            })
            + 0.004 * (if fore { fore_fold } else { hind_fold })
            - (if fore { slide * f64::sin(pitch) } else { 0.0 });
        // Solve in the rotated socket frame. The front elbow folds forward
        // relative to the upper arm, opposite the hind hock.
        let a = if fore { chest } else { pitch };
        let z = track * f64::sin(p.yaw) + sign * 0.093 * twist * leap;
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
        hips + 0.112 * hop + p.lift + (0.105 + 0.09 * style) * leap,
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
                0.51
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
    let span = reach * f64::cos((0.24 * brace * (1.0 - lunge) + 0.12 * running).max(0.075));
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

// Carry the fist around the spine on a shortening radius, using the
// same shoulder arc on either side of takeoff.
fn spinning_edge(r: &mut Rig, a: Action, yaw: f64) {
    let t = a.phase;
    let load = smooth(t / 0.15);
    let turn = smooth((t - 0.15) / 0.27);
    let open = smooth((t - 0.185) / 0.235);
    let snap = blade_snap(t, 0.22);
    let cross = smooth((t - 0.42) / 0.19);
    let weight = a.weight * pulse(t, 0.0, 0.09, 0.79, 0.95);
    if !active(weight) {
        return;
    }
    let return_guard = smooth((t - 0.665) / 0.26);
    let angle = -2.49 * load + 2.49 * turn + 0.83 * (cross - return_guard);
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
                - 0.29 * cut_wave(t).edge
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
        let tuck = pulse(t, 0.71, 0.79, 0.82, 0.91);
        let w = a.weight * (fly + skid + tuck);
        if !active(w) {
            return;
        }
        let mut view = to_chest_space(r).multiply(Q::axis(Y, -yaw));
        // Carry the line with the shoulders through the return tuck.
        if active(tuck) {
            view = view.multiply(Q::axis(Z, (p.roll + 0.26) * tuck));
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
    let weight = a.weight * pulse(t, 0.0, 0.07, 0.46, 0.71);
    let load = smooth(t / 0.18);
    if !active(weight) {
        return;
    }
    // Lead from the shoulder, open the elbow, then turn the edge. All
    // three clocks meet the same damage socket even on a rising cut.
    let shoulder = smooth((t - 0.145) / 0.275);
    let reach = smooth((t - 0.18) / 0.24);
    // Start rolling the wrist while the elbow opens. Blend angular
    // velocity into the carry at contact, with a level yaw tangent.
    let snap = smooth((t - 0.187) / (0.42 - 0.187));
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
            mix(0.2, if up { -0.112 } else { -0.155 }, load),
            length * f64::cos(angle) - (if up { 0.063 } else { 0.123 }) * low,
            reach,
        ),
        mix(
            mix(-0.16, if up { -0.064 } else { 0.279 }, load),
            length * f64::sin(angle),
            reach,
        ) + (if up { -0.126 } else { 0.15 }) * arc(reach),
        0.125 * load * (1.0 - reach) + 0.035 + (if up { 0.203 } else { -0.105 }) * arc(reach),
    )
    .apply_quaternion(basis)
    .add(r.b[ARM].position);
    let pole = V::new(
        -0.25 - 0.51 * load * (1.0 - shoulder),
        -0.47 + (if up { -0.09 } else { 0.11 }) * arc(shoulder),
        0.08 + 0.14 * load,
    )
    .apply_quaternion(basis)
    .add(r.b[ARM].position);
    // Bow the edge around the wrist's path. The arc vanishes at both
    // endpoints so the same contact socket serves a cut and a riposte.
    let carry = 0.46 * smooth((t - 0.42) / 0.11) + 0.54 * cut_wave(t).edge;
    let pitch = if up {
        -0.03 - 0.39 * arc(snap) + 0.5 * snap + 0.31 * carry
    } else {
        mix(0.5, -0.29, snap) + 0.52 * arc(snap) - 0.28 * carry
    };
    let target = basis
        .multiply(Q::axis(
            Y,
            (if up { -1.28 } else { 2.36 }) * load * (1.0 - snap),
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
    let haul = smooth((t - 0.817) / 0.165);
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
        + 0.19 * pulse(t, 0.667, 0.776, 0.789, 0.884)
        + 2.64 * smooth((t - 0.836) / 0.164);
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
                * (if r.enemy == 4. {
                    crate::foes::guard(4, 0, false, false) - 0.09
                } else {
                    crate::foes::guard(6, r.keeper.max(0.) as usize, false, false)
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

fn seat_pommel(r: &mut Rig, weight: f64, delta: V, palm: V, cut: Action) {
    let mut local_q: Q;
    let mut tip_q: Q;
    let mut frame = r.b[ARM].q.multiply(r.b[ELBOW].q);
    let mut wrist = r.b[ELBOW]
        .position
        .apply_quaternion(r.b[ARM].q)
        .add(r.b[ARM].position)
        .add(r.b[HAND].position.apply_quaternion(frame));
    frame = frame.multiply(r.b[HAND].q);
    let mut spacing = delta.apply_quaternion(frame);
    let mut blade = frame;
    frame = frame.multiply(Q::axis(X, -0.32 - 0.27 * weight));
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
    let span = odachi_span(r);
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
    if hero && p.meta.paving.is_some() {
        // A deep authored hip key and its additive compression used to
        // stack, leaving both knees folded even at full extension.
        drop = drop.clamp(0.018, 0.159);
    }
    r.b[HIPS].position = V::new(
        transfer - advance + back * f64::cos(p.yaw),
        0.0,
        (back - travel) * f64::sin(p.yaw) + p.sway,
    );
    // Only the return tuck rotates the whole leg frame. At launch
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
    let drive = if r.b[LUMBAR].present && !action.present {
        0.092 * p.stream
    } else {
        0.
    };
    if active(drive) {
        // Carry the forward pitch through the belt and lumbar joints.
        // The knees are solved below against the tilted hip sockets.
        let pitch = 0.4 * p.lean * p.stream;
        // Lean the entire body into the push, in addition to flexing the
        // spine. The supporting foot stays on the road through leg IK.
        let axis = V::new(-f64::sin(p.yaw), 0.0, f64::cos(p.yaw));
        r.b[HIPS].q = r.b[HIPS].q.premultiply(Q::axis(axis, -pitch - drive));
        r.b[TORSO].q = Q::euler(p.bank, p.twist, -p.lean + pitch, "ZYX");
    }
    r.b[HEAD].q = Q::euler(
        -p.bank * 0.72,
        -p.twist * 0.72 - 0.11 + p.head_turn,
        p.lean * 0.69 + p.look + p.tilt + drive,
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
        let yield_hip = smooth(recoil.phase / 0.37);
        let seat = pulse(recoil.phase, 0.166, 0.349, 0.428, 0.61);
        // The road supplies the rest of the displacement. Keep the clip's
        // hip offset within the support polygon throughout the catch.
        let drift = 0.045 * (sample.positions[0] / 0.105).tanh() - 0.013 * seat + 0.03 * catch_step;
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
    if hero && cut.present && cut.clip != motion::DASH {
        // Use the same turn through liftoff and landing. Switching to
        // the embedded full revolution mid-cut reverses the shoulder.
        let f = cut.phase;
        let side = if cut.clip == motion::RISING { -1. } else { 1. };
        // Step into the draw, then turn through the planted front foot.
        // Use absolute yaw goals so the upper back still turns after the
        // underlying clip is replaced by the grounded variant.
        let wave = cut_wave(f);
        let wind = pulse(f, 0., 0.115, 0.13, 0.24);
        let hip_turn =
            side * (-0.56 * wind + 0.38 * wave.belt + 0.34 * pulse(f, 0.12, 0.245, 0.445, 0.78));
        let chest_turn =
            side * (-0.55 * pulse(f, 0.02, 0.15, 0.18, 0.34) + 0.79 * wave.ribs + 0.14 * wave.arm);
        let belt = cut.spine.belt.clamp(-0.12, 0.46);
        let lean = cut.spine.chest.clamp(-0.32, 0.86) - belt;
        let twist = chest_turn - hip_turn;
        let bank = cut.bank.clamp(-0.26, 0.26);
        let goal = [
            Q::euler(0., hip_turn, -belt, "ZYX"),
            Q::euler(0.38 * bank, 0.4 * twist, -0.4 * lean, "ZYX"),
            Q::euler(0.62 * bank, 0.6 * twist, -0.6 * lean, "ZYX"),
        ];
        for (joint, q) in r.b[..=TORSO].iter_mut().zip(goal) {
            joint.q = joint.q.slerp(q, weight);
        }
        let gaze = Q::euler(
            -0.75 * bank,
            -0.78 * chest_turn,
            0.62 * (belt + lean),
            "XYZ",
        );
        r.b[NECK].q = r.b[NECK].q.slerp(ID, weight);
        r.b[HEAD].q = r.b[HEAD].q.slerp(gaze, weight);
    }
    if hero {
        let reach = if cut.present {
            cut.extend * weight
        } else {
            0.0
        };
        let shoulder = if cut.present && cut.clip != motion::DASH {
            let side = if cut.clip == motion::RISING { -1. } else { 1. };
            side * weight * (0.19 * cut_wave(cut.phase).ribs - 0.085 * cut_wave(cut.phase).edge)
        } else {
            0.18 * reach
        };
        turn_shoulders(r, p.shoulder * (1.0 - weight) + shoulder);
    }
    // Share the gaze correction between the neck and skull. Keep the
    // original world aim while the shoulders lead the turn.
    if r.b[NECK].present {
        let gaze = r.b[NECK].q.multiply(r.b[HEAD].q).normalize();
        r.b[NECK].q = ID.slerp(gaze, 0.55);
        if enemy == 3. && p.meta.dive.is_finite() {
            // Extend the muzzle through the tuck, then let the skull
            // counter-rotate so the eyes stay trained on the same point.
            let reach = pulse(p.meta.dive, -0.22, -0.065, 0., 0.12);
            r.b[NECK].q = r.b[NECK].q.premultiply(Q::axis(Z, -0.32 * reach));
        }
        r.b[HEAD].q = r.b[NECK].q.invert().multiply(gaze);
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
    // Carry the rigid blade past the contact socket before folding back.
    // Apply in actor space, upstream of the road limit and two-hand fit.
    if hero && cut.present && cut.clip != motion::DASH {
        let carry = cut_wave(cut.phase).edge * weight;
        if carry > 0. {
            let frame = to_chest_space(r)
                .invert()
                .multiply(r.b[ARM].q)
                .multiply(r.b[ELBOW].q);
            let hand = frame.multiply(r.b[HAND].q);
            let ray = r.b[TIP].position.apply_quaternion(hand).normalize();
            let pitch = if cut.clip == motion::RISING {
                1.32
            } else {
                -0.88
            };
            let goal = X.apply_axis_angle(Z, pitch).apply_axis_angle(Y, -p.yaw);
            let turn = ID.slerp(Q::arc(ray, goal), carry);
            r.b[HAND].q = frame.invert().multiply(turn).multiply(hand);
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
        let support = support_pin(r, p);
        let grip = support.map_or(0., |(_, _, weight)| weight);
        articulate_hands(r, p, grip, action);
        if let Some((pin, palm, _)) = support {
            // Aim at the target from the authored flight height. The stage
            // may have requested a much higher approach to an airborne foe.
            let origin = r.b[ROOT].position.y;
            r.b[ROOT].position.y += p
                .meta
                .cut_height
                .map_or(p.meta.paving.unwrap_or(0.), |lift| {
                    (lift - stage_height(r)) * r.scale.y
                });
            seat_pommel(
                r,
                grip,
                pin,
                palm,
                if action.intercept.present {
                    action
                } else {
                    cut
                },
            );
            r.b[ROOT].position.y = origin;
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

// WebGL lays down generic wing rotations after the stance pass. Rebuild
// the bat's complete mirrored chain here, including the final creature pass.
fn dive_wings(r: &mut Rig, p: Stance) {
    let age = p.meta.dive;
    let collapse = p.meta.collapse;
    if r.enemy != 3. && !collapse.present {
        return;
    }
    for s in [1.0, -1.0] {
        if r.enemy == 3. {
            let mut wing = [
                (p.arm, p.sweep, 0.),
                (p.elbow, p.spread, 0.),
                (p.blade, p.off, p.bend),
            ];
            if age.is_finite() {
                // Let the wrist finish folding after the shoulder. Keep the
                // delta through contact, then present the palm to the air.
                let w = dive_weight(age);
                for (i, joint) in wing.iter_mut().enumerate() {
                    let t = age - 0.013 * i as f64;
                    let gather = pulse(t, -0.39, -0.285, -0.248, -0.13);
                    let tuck = pulse(t, -0.255, -0.097, 0., 0.122);
                    let flare = pulse(t, 0., 0.103, 0.146, 0.27);
                    let (flap, sweep, roll) = match i {
                        0 => (
                            -0.59 * gather + 0.44 * tuck - 0.33 * flare,
                            0.19 * gather - 1.04 * tuck + 0.33 * flare,
                            0.,
                        ),
                        1 => (
                            0.38 + 0.31 * tuck + 0.12 * flare,
                            -0.41 * gather - 0.48 * tuck - 0.22 * flare,
                            0.,
                        ),
                        _ => (
                            0.27 * tuck - 0.24 * flare,
                            -0.19 * tuck + 0.14 * flare,
                            -0.13 * tuck + 0.34 * flare,
                        ),
                    };
                    *joint = (
                        mix(joint.0, flap, w),
                        mix(joint.1, sweep, w),
                        mix(joint.2, roll, w),
                    );
                }
            }
            let joints = if s > 0. {
                [ARM, ELBOW, HAND]
            } else {
                [OFF_ARM, OFF_ELBOW, OFF_HAND]
            };
            for (i, (flap, sweep, roll)) in joints.into_iter().zip(wing) {
                r.b[i].q = Q::axis(Y, s * sweep)
                    .multiply(Q::axis(X, s * flap))
                    .multiply(Q::axis(Z, roll));
            }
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

fn articulate_hands(r: &mut Rig, p: Stance, grip: f64, a: Action) {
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
}

// Joint coordinates are a swing vector in the XZ plane followed by twist
// about the bone's longitudinal Y axis. This keeps pronation separate from
// elbow flexion and makes the knee a true hinge even after clip blending.
fn rotation_vector(q: Q) -> V {
    let axis = q.xyz();
    let angle = 2. * axis.length().atan2(q.w.abs());
    axis.set_length(if q.w < 0. { -angle } else { angle })
}

fn rotation(v: V) -> Q {
    Q::axis(v.normalize(), v.length())
}

fn coordinates(q: Q) -> V {
    let twist = Q::new(Y.mul(q.y), q.w).normalize();
    let swing = rotation_vector(q.multiply(twist.invert()));
    V::new(swing.x, rotation_vector(twist).y, swing.z)
}

fn compose(v: V) -> Q {
    rotation(V::new(v.x, 0., v.z)).multiply(Q::axis(Y, v.y))
}

const OFF_FOOT: usize = OFF_KNEE + 1;

fn bounds(i: usize, v: V, wolf: bool) -> V {
    let (side, twist, min, max) = match i {
        LUMBAR => (0.30, 0.43, -0.58, 0.38),
        TORSO if wolf => (0.48, 0.65, -0.83, 0.83),
        TORSO => (0.43, 0.66, -0.72, 0.46),
        NECK => (0.29, 0.63, -0.48, 0.48),
        HEAD => (0.33, 0.62, -0.49, 0.49),
        THIGH | OFF_THIGH if wolf => (0.88, 0.86, -1.57, 1.78),
        THIGH | OFF_THIGH => (0.75, 0.78, -0.55, 2.18),
        KNEE | OFF_KNEE => (0., 0., -2.49, -0.10),
        FOOT | OFF_FOOT if wolf => (0.68, 0.7, -1.18, 1.43),
        FOOT | OFF_FOOT => (0.41, 0.42, -0.86, 0.59),
        ARM | OFF_ARM if wolf => (0.91, 0.94, -1.84, 1.65),
        ARM | OFF_ARM => (1.79, 1.44, -1.02, 2.89),
        ELBOW | OFF_ELBOW => (0., if wolf { 0. } else { 1.44 }, 0.08, 2.53),
        HAND | OFF_HAND if wolf => (0.66, 0.71, -1.48, 1.04),
        HAND | OFF_HAND => (0.57, 0.48, -1.16, 1.08),
        _ => return v,
    };
    let mut v = V::new(
        v.x.clamp(-side, side),
        v.y.clamp(-twist, twist),
        v.z.clamp(min, max),
    );
    if matches!(i, ARM | OFF_ARM) {
        let scale = (2.89 / v.x.hypot(v.z)).min(1.);
        v.x *= scale;
        v.z *= scale;
    }
    v
}

fn angular_speed(i: usize) -> f64 {
    match i {
        HIPS => 22.,
        LUMBAR | TORSO | HEAD | NECK => 12.,
        ARM | OFF_ARM => 28.,
        ELBOW | OFF_ELBOW => 24.,
        HAND | OFF_HAND => 20.,
        _ => 21.,
    }
}

// Exact critically damped response. A stationary target is 95% settled
// in 91 ms at any display rate, including the stage's trail subsamples.
fn spring(error: V, velocity: &mut V, dt: f64) -> V {
    let omega = 52.;
    let decay = (-omega * dt).exp();
    let impulse = velocity.add(error.mul(omega)).mul(dt);
    *velocity = velocity.sub(impulse.mul(omega)).mul(decay);
    error.add(impulse).mul(decay)
}

#[derive(Clone, Copy, Default)]
struct Sample {
    time: f64,
    pose: [Q; WEAPON],
    velocity: [V; WEAPON],
    belt: V,
    body_y: f64,
    height: f64,
    rise_speed: f64,
    world_x: f64,
    support: [Option<V>; 2],
    travel: V,
    linear: V,
}

impl Sample {
    fn read(r: &Rig, time: f64) -> Self {
        Self {
            time,
            pose: std::array::from_fn(|i| r.b[i].q.normalize()),
            belt: r.b[HIPS].position,
            ..Default::default()
        }
    }

    fn restore(&self, r: &mut Rig) {
        for (joint, q) in r.b.iter_mut().zip(self.pose) {
            joint.q = q;
        }
        r.b[HIPS].position = self.belt;
    }
}

// Interpolate inside the joint's admissible region. The sum of swing
// and twist distances bounds the actual quaternion travel, including a
// correction made by the two-hand grip solver.
fn limited(i: usize, v: V, previous: Option<&Sample>, dt: f64, wolf: bool) -> Q {
    let goal = bounds(i, v, wolf);
    let Some(last) = previous else {
        return compose(goal);
    };
    let from = coordinates(last.pose[i]);
    let d = goal.sub(from);
    let distance = d.x.hypot(d.z) + d.y.abs();
    compose(from.lerp(goal, (angular_speed(i) * dt / distance).min(1.)))
}

// Lowest point of the actual pitched sole, measured in actor space.
// The front pin matches sandal_roll, the back pin supports heel strikes.
fn sole(r: &Rig, i: usize) -> V {
    let toe = r.local(i, V::new(0.091, -sole_height(r), 0.));
    let heel = r.local(i, V::new(-0.035, -sole_height(r), 0.));
    if toe.y < heel.y {
        toe
    } else {
        heel
    }
}

fn odachi_span(r: &Rig) -> f64 {
    let rear = if r.b[SUPPORT].present {
        r.b[SUPPORT].position.x
    } else {
        -0.148
    };
    (rear - r.b[PRIMARY].position.x).abs()
}

// Use the same two hand sockets for authored IK and the final refit.
// The sculpted hilt sits below the wrist, the procedural one on it.
fn support_pin(r: &Rig, p: Stance) -> Option<(V, V, f64)> {
    if r.keeper == 2. {
        return Some((X.mul(-odachi_span(r)), V::default(), 1.));
    }
    if !r.enemy.is_nan() || !r.keeper.is_nan() {
        return None;
    }
    let a = p.meta.action;
    let weight = if a.clip == motion::GUARD || sword_action(a).present {
        mix(p.guard, 1., a.weight) * (1. - a.palm.reach)
    } else {
        p.guard * (1. - a.weight)
    };
    if weight <= 0. {
        return None;
    }
    let pin = if r.sculpt && r.b[SUPPORT].present {
        r.b[SUPPORT].position
    } else if r.sculpt {
        V::new(-0.094, -0.024, 0.036)
    } else {
        X.mul(-0.078)
    };
    let palm = if r.sculpt {
        V::new(0., -0.037, -0.023)
    } else {
        V::new(0., -0.036, 0.015)
    };
    Some((pin, palm, weight))
}

// Track the tip with the whole chain. Solve distal to proximal so the
// forearm and shoulder absorb turns outside the wrist's range.
fn align_edge(r: &mut Rig, tip: V, last: Option<&Sample>, dt: f64) {
    let mut tip = tip;
    // Respect authored airborne clearance and the odachi's road pin.
    let floor = tip.y.min(0.018);
    let below = (floor - r.local(TIP, V::default()).y).max(0.);
    tip.y += 1.6 * below;
    let mut target = tip
        .sub(r.local(TORSO, V::default()))
        .apply_quaternion(to_chest_space(r));
    let mut local = [V::default(); 3];
    for i in ARM..=HAND {
        target = target.sub(r.b[i].position);
        local[i - ARM] = target.normalize();
        target = target.apply_quaternion(r.b[i].q.invert());
    }
    let mut edge = r.b[TIP].position;
    for i in (ARM..=HAND).rev() {
        if i == ELBOW {
            // The forearm can roll around its own axis without moving
            // the wrist. Spend that freedom before changing the hinge.
            let mut flex = coordinates(r.b[i].q);
            let aim = local[i - ARM].apply_axis_angle(Z, -flex.z);
            flex.y = (aim.x.atan2(aim.z) - edge.x.atan2(edge.z) + PI).rem_euclid(TAU) - PI;
            let next = limited(i, flex, last, dt, false);
            if edge.apply_quaternion(next).dot(local[i - ARM])
                > edge.apply_quaternion(r.b[i].q).dot(local[i - ARM])
            {
                r.b[i].q = next;
            }
        }
        let q = r.b[i].q;
        let turn = Q::arc(edge.normalize().apply_quaternion(q), local[i - ARM]);
        let desired = turn.multiply(q);
        let next = limited(i, coordinates(desired), last, dt, false);
        let score = |q: Q| edge.apply_quaternion(q).dot(local[i - ARM]);
        if score(next) > score(q) {
            r.b[i].q = next;
        }
        edge = r.b[i].position.add(edge.apply_quaternion(r.b[i].q));
    }
}

// Refit the support palm after limiting both arms. Work in chest space,
// moving the main fist only when the support arm cannot close the gap.
fn grip_solve(r: &mut Rig, p: Stance, last: Option<&Sample>, dt: f64, tip: V) {
    if r.keeper == 2. || (r.enemy.is_nan() && r.keeper.is_nan()) {
        align_edge(r, tip, last, dt);
    }
    let Some((pin, palm, weight)) = support_pin(r, p) else {
        return;
    };
    let point = |r: &Rig, arm: usize, offset: V| {
        let wrist = r.b[arm + 2]
            .position
            .add(offset.apply_quaternion(r.b[arm + 2].q));
        let elbow = r.b[arm + 1]
            .position
            .add(wrist.apply_quaternion(r.b[arm + 1].q));
        r.b[arm].position.add(elbow.apply_quaternion(r.b[arm].q))
    };
    let gap = |r: &Rig| point(r, ARM, pin).sub(point(r, OFF_ARM, palm));
    let rest = gap(r).mul(1. - weight);
    for iteration in 0..20 {
        if iteration < 5 {
            align_edge(r, tip, last, dt);
        }
        if gap(r).sub(rest).length_sq() < 1e-6 {
            break;
        }
        for (arm, offset, gain) in [(OFF_ARM, palm, 1.), (ARM, pin, -0.45)] {
            let delta = gap(r).sub(rest).mul(gain);
            let end = point(r, arm, offset).sub(r.b[arm].position);
            let target = end.add(delta);
            let q = r.b[arm]
                .q
                .premultiply(Q::arc(end.normalize(), target.normalize()));
            r.b[arm].q = limited(arm, coordinates(q), last, dt, false);
            let elbow = arm + 1;
            let axis = Z.apply_quaternion(r.b[arm].q);
            let pivot = r.b[arm]
                .position
                .add(r.b[elbow].position.apply_quaternion(r.b[arm].q));
            let tangent = axis.cross(point(r, arm, offset).sub(pivot));
            let mut v = coordinates(r.b[elbow].q);
            v.z += gain * tangent.dot(gap(r).sub(rest)) / (0.002 + tangent.length_sq());
            r.b[elbow].q = limited(elbow, v, last, dt, false);
        }
    }
}

// Actor placement includes the camera's depth offset. Measure from the
// road directly under this actor, in units of the displayed hero height.
fn stage_height(r: &Rig) -> f64 {
    let root = r.b[ROOT].position;
    (root.y - root.z * crate::stage::pitch() / crate::stage::rise()) / r.scale.y
}

fn constrain(r: &mut Rig, p: Stance, time: f64, previous: Option<&Sample>) -> Sample {
    let wolf = r.enemy == 2.;
    let hero = r.enemy.is_nan() && r.keeper.is_nan();
    let dt = previous.map_or(0., |last| time - last.time);
    // A strike and a flinch have to be drawn on their own tick. Fade the
    // spring and the speed limit out around them (enemy rigs only).
    let commit = if hero { 0. } else { clamp(p.meta.commit) };
    let loose = dt / (1. - commit).max(1e-3);
    let mut tip = r.local(TIP, V::default());
    // Lift the rising draw clear of the back knee while the front foot
    // is still loading. Release the guide before the damage key.
    if hero && p.meta.action.clip == motion::RISING {
        tip.y = tip
            .y
            .max(0.54 * (1. - smooth((p.meta.action.phase - 0.19) / 0.14)));
    }
    let mut result = Sample::read(r, time);
    if hero {
        // Smooth the body relative to its planted sole. Smoothing the
        // stage compensation too would replay a fast approach on release.
        let travel = p.meta.ground_travel / (r.scale.y * r.height);
        result.travel = V::new(p.yaw.cos() * travel, 0., p.yaw.sin() * travel);
    }
    if let Some(last) = previous {
        let error = rotation_vector(last.pose[HIPS].multiply(result.pose[HIPS].invert()));
        let mut velocity = last.velocity[HIPS];
        let step = spring(error, &mut velocity, dt)
            .sub(error)
            .clamp_length(0., angular_speed(HIPS) * dt);
        result.velocity[HIPS] = velocity.clamp_length(0., angular_speed(HIPS));
        r.b[HIPS].q = rotation(step).multiply(last.pose[HIPS]);
        result.linear = last.linear;
        let mut error = last
            .belt
            .add(last.travel)
            .sub(result.belt.add(result.travel));
        if hero {
            // Keep stage compensation out of the local body spring.
            error.y = last.body_y - result.belt.y;
        }
        let residual = spring(error, &mut result.linear, dt).mul(1. - commit);
        r.b[HIPS].position = result.belt.add(residual);
        if commit > 0. {
            r.b[HIPS].q = r.b[HIPS].q.slerp(result.pose[HIPS], commit);
            result.velocity[HIPS] = result.velocity[HIPS].mul(1. - commit);
        }
    }
    for i in LUMBAR..WEAPON {
        if !r.b[i].present {
            continue;
        }
        let mut goal = bounds(i, coordinates(result.pose[i]), wolf);
        if let Some(last) = previous {
            let mut velocity = last.velocity[i];
            goal = goal.add(
                spring(coordinates(last.pose[i]).sub(goal), &mut velocity, dt).mul(1. - commit),
            );
            result.velocity[i] = velocity
                .clamp_length(0., angular_speed(i))
                .mul(1. - commit);
        }
        // During retrieval the weight of the club limits the wrist and
        // elbow even when the authored grip passes through a half turn.
        let budget = if r.keeper == 0.
            && (ARM..=HAND).contains(&i)
            && ((p.meta.action.clip == motion::SLAM && p.meta.action.phase >= 0.64)
                || (p.meta.planted_armour && !p.meta.action.present))
        {
            loose * 13. / angular_speed(i)
        } else {
            loose
        };
        r.b[i].q = limited(i, goal, previous, budget, wolf);
    }
    if r.keeper == 0. || r.keeper == 2. {
        // The stage can change the road mark while a held strike is
        // releasing. Filter the combined world-space retreat after IK.
        // Exclude the compensation from the next local spring sample.
        let mut belt = r.world(HIPS, V::default());
        if let Some(last) = previous {
            let delta = belt.x - last.world_x;
            let reset = p.meta.planted_armour
                || (p.meta.strike.present && p.meta.action.phase >= 0.56)
                || (r.keeper == 0. && last.travel.length_sq() > 1e-8);
            // Ease the final few centimetres into the new stance. Keep
            // the forward lunge free to reach its contact mark on time.
            let limit = if r.keeper == 0. {
                crate::foes::ONI_RETREAT_SPEED
            } else {
                3.8
            } * dt;
            if !p.meta.lunge
                && (delta > limit
                    || (reset && delta < -limit)
                    || (delta > 0. && last.travel.length_sq() > 1e-8))
            {
                let step = delta * (1. - (-dt / 0.038).exp());
                belt.x = last.world_x + step.clamp(-limit, limit);
                let local = r.unroot(belt);
                result.travel = r.b[HIPS].position.sub(local);
                r.b[HIPS].position = local;
            }
        }
        result.world_x = belt.x;
    }
    if p.meta.planted_armour {
        // Re-solve the supporting leg on the paving and the swinging
        // boot at its authored clearance after the joint filter.
        for (i, x, z, lift, pitch) in [
            (THIGH, p.right, p.right_z, p.heel, p.right_pitch),
            (OFF_THIGH, p.left, p.left_z, p.toe, p.left_pitch),
        ] {
            let socket = r.b[i].position;
            let hip = r.local(i, V::default());
            let back = p.meta.strike.retreat / r.scale.y;
            let mut ankle = V::new(
                socket.x + x + back * p.yaw.cos(),
                sole_height(r) + lift,
                socket.z + z + back * p.yaw.sin(),
            );
            ankle = ankle.sub(result.travel);
            // Retain the bearing ankle in world space as the belt moves.
            // Release the pin on toe-off or at the leg's reach boundary.
            let foot = usize::from(i == OFF_THIGH);
            if !p.meta.strike.present
                && lift < 0.01
                && (r.keeper == 0. || r.keeper == 2.)
                && (p.meta.recoil.present || p.heel.max(p.toe) > 1e-5)
            {
                if let Some(pin) = previous.and_then(|last| last.support[foot]) {
                    let target = r.unroot(pin);
                    let leg = r.b[i + 1].position.length() + r.b[i + 2].position.length();
                    let radius = (leg.powi(2) - (hip.y - ankle.y).powi(2)).max(0.).sqrt();
                    let flat = V::new(target.x - hip.x, 0., target.z - hip.z);
                    let shift = hip.add(flat.clamp_length(0., 0.95 * radius)).sub(ankle);
                    let offset = V::new(shift.x, 0., shift.z)
                        .clamp_length(0., if foot == 0 { 0.085 } else { 0.036 });
                    let weight = if p.meta.recoil.present {
                        p.meta.recoil.weight
                    } else {
                        smooth(p.heel.max(p.toe) / 0.02)
                    };
                    ankle = ankle.add(offset.mul(weight * (1. - smooth(lift / 0.01))));
                }
                result.support[foot] = Some(r.world(ROOT, ankle));
            }
            let pole = hip.add(X);
            // A capped knee can overshoot on a later iteration when a
            // counter interrupts a kneel. Keep the closest sole contact.
            let mut best = [r.b[i].q, r.b[i + 1].q, r.b[i + 2].q];
            let mut residual = f64::INFINITY;
            for _ in 0..4 {
                r.limb(
                    i,
                    r.b[HIPS].q,
                    hip,
                    ankle,
                    pole.array(),
                    Q::axis(Z, pitch),
                    1.,
                );
                for j in i..=i + 2 {
                    r.b[j].q = limited(j, coordinates(r.b[j].q), previous, dt, false);
                }
                // With a deeply flexed knee the ankle reaches its limit
                // before the boot lies flat. Pivot on the actual sole.
                let error = sole(r, i + 2).y - lift;
                if error.abs() < residual {
                    best = [r.b[i].q, r.b[i + 1].q, r.b[i + 2].q];
                    residual = error.abs();
                }
                if error.abs() < 0.0002 {
                    break;
                }
                ankle.y -= error;
            }
            for (joint, q) in r.b[i..=i + 2].iter_mut().zip(best) {
                joint.q = q;
            }
        }
    }
    if p.meta.paving.is_some()
        || (p.meta.planted_armour && (p.meta.recoil.present || p.heel.max(p.toe) > 1e-5))
    {
        let low = sole(r, FOOT).y.min(sole(r, OFF_FOOT).y);
        r.b[HIPS].position.y -= low;
    }
    grip_solve(r, p, previous, loose, tip);
    if hero {
        result.body_y = r.b[HIPS].position.y;
        let stage = stage_height(r);
        let lift = p
            .meta
            .cut_height
            .unwrap_or_else(|| stage + p.meta.paving.unwrap_or(0.) / r.scale.y);
        result.height = result.body_y + lift;
        if let Some(last) = previous {
            // Limit the *combined* displacement after IK, sole pinning and
            // stage travel, including any intermediate blade trail samples.
            // A planted leg can brake harder than a tuck. Reserve the
            // stopping distance at high sampling rates to avoid bouncing
            // around a suddenly cancelled target.
            let acceleration = if p.meta.paving.is_some() { 360. } else { 155. };
            let delta = result.height - last.height;
            let braking_speed = (2. * acceleration * delta.abs()).sqrt().min(5.4);
            let desired = (delta / dt).clamp(-braking_speed, braking_speed);
            let dv = acceleration * dt;
            // A late bat target can arrive after the arc has started.
            // Budget the entire solved ascent, including the leg extension.
            let up = if p.meta.cut_height.is_some() {
                3.4
            } else {
                5.4
            };
            result.rise_speed = desired
                .clamp(last.rise_speed - dv, last.rise_speed + dv)
                .min(up);
            result.height = last.height + result.rise_speed * dt;
        }
        r.b[HIPS].position.y = result.height - stage;

        // A corrected aerial target can move the stage root a full stride
        // at release. Limit horizontal travel on the same clock as lift.
        // Remove the stage correction from the next local spring error.
        let mut belt = r.world(HIPS, V::default());
        if let Some(last) = previous.filter(|_| p.meta.cut_height.is_some()) {
            let limit = 7.5 * r.scale.y * dt;
            let dx = belt.x - last.world_x;
            if dx.abs() > limit {
                belt.x = last.world_x + dx.clamp(-limit, limit);
                let local = r.unroot(belt);
                result.travel = result.travel.add(r.b[HIPS].position.sub(local));
                r.b[HIPS].position = local;
            }
        }
        result.world_x = belt.x;
    }
    result.pose = std::array::from_fn(|i| r.b[i].q);
    result.belt = r.b[HIPS].position;
    result
}

// MotionPose is rebuilt on every sample. The packed skeleton carries the
// previous joint transforms but has no velocity fields. Keep a bounded set
// of actor histories and validate the incoming rig on reuse or rewind.
// Road and wolf gait replace the first solve at the same instant.
#[derive(Default)]
struct Track {
    key: (i32, i32),
    prior: Option<Sample>,
    raw: Sample,
    displayed: Sample,
}
thread_local! {
    static TRACKS: std::cell::RefCell<Vec<Track>> = const { std::cell::RefCell::new(Vec::new()) };
}

fn present(r: &mut Rig, p: Stance, actor: i32, time: Option<f64>, solve: impl FnOnce(&mut Rig)) {
    // Wing joints have their own local axes and an independent flight solve.
    if r.enemy == 3. || r.enemy == 9. || r.keeper == 6. {
        solve(r);
        return;
    }
    let model = if r.keeper.is_nan() {
        r.enemy as i32
    } else {
        100 + r.keeper as i32
    };
    let key = (actor, model);
    TRACKS.with_borrow_mut(|tracks| {
        let index = tracks.iter().position(|t| t.key == key);
        let slot = index.unwrap_or_else(|| {
            if tracks.len() >= 48 {
                // Evict stale actors first, including samples from a prior run.
                let now = time.unwrap_or_default();
                let stale = tracks
                    .iter()
                    .enumerate()
                    .max_by(|(_, a), (_, b)| {
                        (a.displayed.time - now)
                            .abs()
                            .total_cmp(&(b.displayed.time - now).abs())
                    })
                    .unwrap()
                    .0;
                tracks.swap_remove(stale);
            }
            tracks.push(Track {
                key,
                ..Default::default()
            });
            tracks.len() - 1
        });
        let track = &mut tracks[slot];
        let last = track.displayed;
        // Cloth adds an axial rotation to ARM and cancels it at ELBOW
        // after presentation. Validate against the unaffected belt instead,
        // or each impact drops the previous world position and velocities.
        let matches = index.is_some()
            && last.belt.distance_to(r.b[HIPS].position) < 1e-5
            && last.pose[HIPS].angle_to(r.b[HIPS].q.normalize()) < 1e-4;
        if let Some(t) = time {
            // Positive duplicate timestamps are paused render samples.
            // Time zero is also used to inspect independent static poses.
            if matches && t == last.time && t > 0. {
                solve(r);
                last.restore(r);
                let hero = r.enemy.is_nan() && r.keeper.is_nan();
                if hero {
                    r.b[HIPS].position.y = last.height - stage_height(r);
                    track.displayed.belt = r.b[HIPS].position;
                }
                if r.keeper == 0. || r.keeper == 2. || (hero && p.meta.cut_height.is_some()) {
                    let mut belt = r.world(HIPS, V::default());
                    belt.x = last.world_x;
                    r.b[HIPS].position = r.unroot(belt);
                    track.displayed.travel = last.travel.add(last.belt).sub(r.b[HIPS].position);
                    track.displayed.belt = r.b[HIPS].position;
                }
                return;
            }
            track.prior = (matches && t > last.time && t - last.time < 0.2).then_some(last);
        } else if matches {
            track.raw.restore(r);
        } else {
            track.prior = None;
        }
        let t = time.unwrap_or(last.time);
        solve(r);
        track.raw = Sample::read(r, t);
        track.displayed = constrain(r, p, t, track.prior.as_ref());
    });
}

#[wasm_bindgen]
impl MotionPose {
    #[wasm_bindgen(js_name=applyStance)]
    pub fn apply_stance_js(&self, channels: &[f64], data: &mut [f64], time: f64, tremor: f64) {
        if data.len() < 244 {
            return;
        }
        let mut r = Rig::read(data);
        let p = self.damped(channels);
        present(&mut r, p, self.actor, Some(time), |r| {
            apply_stance(r, p, time, tremor)
        });
        r.write(data)
    }
    #[wasm_bindgen(js_name=roadGait)]
    pub fn road_gait_js(&self, channels: &[f64], data: &mut [f64], phase: f64) {
        if data.len() < 244 {
            return;
        }
        let mut r = Rig::read(data);
        let p = self.damped(channels);
        present(&mut r, p, self.actor, None, |r| road_gait(r, p, phase));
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
        let p = self.damped(channels);
        present(&mut r, p, id as i32, None, |r| {
            wolf_gait(r, p, phase, run, launch, fall, id, tremor)
        });
        r.write(data)
    }
    #[wasm_bindgen(js_name=diveWings)]
    pub fn dive_wings_js(&self, channels: &[f64], data: &mut [f64]) {
        if data.len() < 244 {
            return;
        }
        let mut r = Rig::read(data);
        // Lift bypasses stage damping. Keep the wings on that same clock.
        let p = if r.enemy == 3. {
            self.stance
        } else {
            self.damped(channels)
        };
        dive_wings(&mut r, p);
        r.write(data)
    }
}
pub(crate) mod cloth;

#[cfg(test)]
mod tests {
    use super::*;

    fn human() -> Rig {
        let mut r = Rig {
            enemy: f64::NAN,
            keeper: f64::NAN,
            height: 1.,
            scale: V::new(1., 1., 1.),
            ..Default::default()
        };
        let points = crate::rig::bind_points().map(|p| V::read(&p));
        for (i, &parent) in PARENT.iter().enumerate() {
            r.b[i].present = true;
            if parent != ROOT {
                r.b[i].position = points[i].sub(points[parent]);
            }
        }
        r.b[TIP].position = V::new(0.57, 0.047, 0.);
        r
    }

    fn hero(state: usize, t: f64) -> Stance {
        let mut f = HeroFrame {
            x: 0.,
            y: 0.,
            cut: 1.,
            combo: 1.,
            windup: 0.,
            attack_y: -0.6,
            dash: -1.,
            spell: 0.,
            stagger: 1.,
            ..Default::default()
        };
        match state {
            1 => {
                f.run = true;
                f.stride = t * 1.85;
                f.pace = 1.12;
            }
            2..=4 => {
                f.combo = (state - 1) as f64;
                f.cut = t - 0.125;
            }
            5 => {
                f.dash = t;
                f.y = -0.1;
            }
            6 => {
                f.block = true;
                f.block_age = t;
            }
            7..=12 => {
                f.spell = [
                    fx::BOLT,
                    fx::FURY,
                    fx::STORM,
                    fx::FROST,
                    fx::BLOOM,
                    fx::TIDE,
                ][state - 7] as f64;
                f.cast = t;
            }
            13 => {
                let m = Mark {
                    start: 0.,
                    id: 1.,
                    target: 1.,
                    kind: fx::FINISH as f64,
                    pose: Pose {
                        x: 0.,
                        y: 0.,
                        size: 1.,
                        ..Default::default()
                    },
                    ..Default::default()
                };
                return defeat_stance(m, ready(), t, false, false).p;
            }
            _ => {}
        }
        let mut vault = f64::NAN;
        hero_stance(f, t, false, false, &mut vault)
    }

    #[test]
    fn grounded_cuts_drive_the_belt_before_the_ribs_and_continue_after_contact() {
        for state in 2..=4 {
            let pose = |phase: f64| {
                let mut r = human();
                let mut p = ready();
                p.guard = 1.;
                p.meta.paving = Some(0.);
                p.meta.action = start_action(cut_clip((state - 1) as f64), phase, 1., 0.);
                apply_stance(&mut r, p, phase, 0.);
                (
                    coordinates(r.b[HIPS].q).y,
                    coordinates(to_chest_space(&r).invert()).y,
                )
            };
            let side = if state == 3 { -1. } else { 1. };
            let (belt, chest) = pose(0.235);
            assert!(side * (belt - chest) > 0.25);
            let (belt, chest) = pose(0.42);
            assert!(side * belt > 0.45 && side * chest > 0.65);
            assert!(side * (chest - pose(0.61).1) > 0.18);
        }
        for state in 2..=3 {
            let a = hero(state, 0.125 + 0.319);
            let b = hero(state, 0.125 + 0.34);
            assert!((a.twist - b.twist).abs() > 0.01);
            assert!((a.blade - b.blade).abs() > 0.01);
        }
    }

    fn cut_frame(combo: f64, age: f64, air: bool) -> HeroFrame {
        HeroFrame {
            x: 0.,
            dash: -1.,
            spell: 0.,
            stagger: 1.,
            windup: 0.,
            y: if air { -1.12 } else { 0. },
            attack_y: if air { -1.8 } else { -0.6 },
            combo,
            cut: age,
            road: true,
            ..Default::default()
        }
    }

    #[test]
    fn hero_belt_is_continuous_through_bat_cuts_interrupts_and_vaults() {
        let cast = Cast {
            end: 3.7,
            crest: 1.5,
            lift: 0.87,
        };
        // Offset the 25 Hz clock across the switch from preview to live
        // target. Also exercise short, successive blade trail samples.
        for (step, offsets) in [(40, 40), (5, 5)] {
            for offset in 0..offsets {
                let mut r = human();
                let mut vault = f64::NAN;
                let mut history = Vec::new();
                let mut highest = 0f64;
                let scale = [0.85, 1., 1.35][offset % 3];
                r.scale = V::new(scale, scale, scale);
                for ms in (offset..2500).step_by(step) {
                    let time = ms as f64 / 1000.;
                    let age = (ms % 500) as f64 * 0.001 - 0.125;
                    let segment = ms / 500;
                    let mut f = cut_frame((segment % 3 + 1) as f64, age, segment < 3);
                    f.fury = offset % 2 == 1;
                    if segment < 3 {
                        if age < 0. {
                            f.attack_y = -0.6;
                            f.cut = 0.5;
                            f.windup = (1. + age / 0.125).clamp(0., 1.);
                            f.y = if segment == 0 { 0. } else { -1.12 * f.windup };
                        } else if age >= 0.255 {
                            f.y = 0.;
                        } else if segment == 1 && age > 0.075 {
                            f.y = 0.;
                            f.block = true;
                        }
                    } else if segment == 4 {
                        let dash = (ms - 2000) as f64 * 0.001;
                        let s = dash_pose(cast, dash, false);
                        f.x = s.x;
                        f.y = s.y;
                        f.dash = dash;
                        f.dash_cut = dash_counter_time(dash, 0.32, COUNTER_STOP);
                        f.counter_age = dash - 0.32;
                    }
                    let extra = if f.dash >= 0. {
                        0.93 * dash_phase(f.dash).vault
                    } else {
                        0.
                    };
                    r.b[ROOT].position = V::new(
                        f.x,
                        (-f.y + extra + crate::stage::pitch() * 0.57) / crate::stage::rise(),
                        0.57,
                    );
                    let p = hero_stance(f, time, false, true, &mut vault);
                    r.b[ROOT].q = Q::axis(Y, p.yaw);
                    present(&mut r, p, 48, Some(time), |r| apply_stance(r, p, time, 0.));
                    let y = r.world(HIPS, V::default()).y / scale;
                    highest = highest.max(y);
                    let span = 40 / step;
                    if history.len() >= span {
                        let prev: f64 = history[history.len() - span];
                        if p.meta.cut_height.is_some() && age < 0.12 {
                            assert!(y - prev <= 0.14, "launch {ms} step {step} {prev} -> {y}");
                        }
                        assert!(
                            (y - prev).abs() <= 0.22,
                            "ms {ms} step {step} {prev} -> {y}"
                        );
                    }
                    history.push(y);
                }
                assert!(highest - history[0] > 0.21);
            }
        }
    }

    #[test]
    fn aerial_launch_loads_knees_and_bounds_the_solved_first_step() {
        for combo in [1., 2., 3.] {
            for preview in [false, true] {
                let mut r = human();
                let mut last = None;
                let mut heights = Vec::new();
                let mut knees = Vec::new();
                let mut vault = f64::NAN;
                for ms in (-165..=195).step_by(5) {
                    let t = ms as f64 / 1000.;
                    let mut f = cut_frame(combo, t, true);
                    if preview && t < 0. {
                        f.attack_y = -0.6;
                        f.cut = 0.5;
                        f.windup = clamp(1. + t / 0.125);
                        f.y = -1.12 * smooth(f.windup);
                    }
                    let p = hero_stance(f, t, false, true, &mut vault);
                    r.b[ROOT].position.y = -f.y / crate::stage::rise();
                    apply_stance(&mut r, p, t, 0.);
                    let frame = constrain(&mut r, p, t, last.as_ref());
                    let y = r.world(HIPS, V::default()).y;
                    if (5..=175).contains(&ms) {
                        let prior = last.as_ref().unwrap();
                        let moving = [HIPS, TORSO, ARM, ELBOW, HAND, KNEE]
                            .iter()
                            .any(|&j| prior.pose[j].angle_to(frame.pose[j]) > 1e-4);
                        assert!(moving, "held aerial pose {combo} {preview} {ms}");
                    }
                    heights.push(y);
                    knees.push(-coordinates(r.b[KNEE].q).z);
                    if heights.len() > 8 && ms >= -55 && ms <= 120 {
                        let rise = y - heights[heights.len() - 9];
                        assert!(rise <= 0.14, "{combo} {preview} {ms} rise {rise}");
                    }
                    last = Some(frame);
                }
                let load = knees[10..25].iter().copied().fold(0f64, f64::max);
                assert!(
                    load > knees[0] + 0.08,
                    "{combo} {preview} {load} {}",
                    knees[0]
                );
                assert!(heights[48] > heights[18] + 0.18);
            }
        }
    }

    #[test]
    fn solved_cut_peaks_travel_from_pelvis_to_ribs_to_blade() {
        for stride in [1, 10] {
            for combo in [1., 2., 3.] {
                for air in [false, true] {
                    let mut r = human();
                    let mut prev = None;
                    let mut peaks = [(f64::NEG_INFINITY, 0.); 3];
                    let side = if combo == 2. { -1. } else { 1. };
                    for tick in (0..=110).step_by(stride) {
                        let t = tick as f64 * 0.004 - 0.125;
                        let f = cut_frame(combo, t, air);
                        let mut vault = f64::NAN;
                        let p = hero_stance(f, t, false, false, &mut vault);
                        r.b[ROOT].position.y = -f.y / crate::stage::rise();
                        apply_stance(&mut r, p, t, 0.);
                        prev = Some(constrain(&mut r, p, t, prev.as_ref()));
                        let edge = r.local(TIP, V::default()).sub(r.local(HAND, V::default()));
                        let values = [
                            coordinates(r.b[HIPS].q).y,
                            coordinates(to_chest_space(&r).invert()).y,
                            -edge.y,
                        ];
                        for (peak, value) in peaks.iter_mut().zip(values) {
                            if side * value > peak.0 {
                                *peak = (side * value, t);
                            }
                        }
                    }
                    let [belt, ribs, blade] = peaks;
                    assert!(belt.0 > 0.4 && ribs.0 > 0.6 && blade.0 > 0.18);
                    assert!(
                        ribs.1 - belt.1 >= 0.04 - 1e-9 && blade.1 - ribs.1 >= 0.04 - 1e-9,
                        "combo {combo} air {air} {peaks:?}"
                    );
                }
            }
        }
    }
    #[test]
    fn bat_downstroke_lifts_and_extends_then_recovers_and_flares() {
        let sample = |time: f64, age: f64| {
            let p = monster_stance(MonsterFrame {
                e: Enemy {
                    kind: 3.,
                    id: 0.,
                    attack: attack::POUNCE as f64,
                    tell: (-age * FPS).max(0.),
                    windup: 19.,
                    ..Default::default()
                },
                time,
                fraction: 0.,
                incoming: if age < 0. { 1. } else { age },
                wound: 1.,
                ..Default::default()
            });
            // Simulate the creature pass overwriting the stance's wings.
            let mut r = human();
            r.enemy = 3.;
            r.b[ELBOW].position = V::new(-0.127, 0.028, 0.2024);
            r.b[HAND].position = V::new(0.197, 0.401, 0.21436);
            let mut data = [0.; 244];
            r.write(&mut data);
            data[4] = 3.;
            let pose = MotionPose::new(p);
            pose.dive_wings_js(&pose.channels(), &mut data);
            let r = Rig::read(&data);
            let tip = r
                .local(HAND, V::new(-0.319, -0.3, 0.39744))
                .sub(r.local(ARM, V::default()));
            let near = Z.apply_quaternion(r.b[ARM].q);
            let far = Z.mul(-1.).apply_quaternion(r.b[OFF_ARM].q);
            assert!(near.sub(V::new(far.x, far.y, -far.z)).length() < 1e-9);
            (p, tip, near)
        };
        let (top, _, _) = sample(-0.08, 1.);
        let (down, wide, _) = sample(0., 1.);
        let (bottom, _, _) = sample(0.08, 1.);
        let (up, folded, _) = sample(0.18, 1.);
        assert!(top.lift < down.lift && down.lift < bottom.lift && up.lift < bottom.lift);
        assert!(top.arm < down.arm && down.arm < bottom.arm && up.arm < bottom.arm);
        assert!(down.blade < 0. && bottom.blade > 0. && down.bend > up.bend);
        assert!(wide.z > folded.z + 0.2, "{wide:?} {folded:?}");
        let (dive, tucked, swept) = sample(0., 0.);
        let (brake, flare, spread) = sample(0.12, 0.12);
        assert!(dive.lean > brake.lean + 0.6 && dive.shift > brake.shift);
        assert!(swept.x < -0.7 && spread.x > 0.2);
        assert!(flare.z > tucked.z + 0.3, "{tucked:?} {flare:?}");
        for i in 0..200 {
            let t = i as f64 * 0.005;
            let (_, tip, _) = sample(t, 1.);
            assert!(tip.z > 0.08, "wing crossed body at {t}: {tip:?}");
        }
    }

    #[test]
    fn stalled_frame_releases_without_a_launch_jump() {
        let mut r = human();
        let mut time = 1.;
        let mut last = 4680.;
        let mut vault = f64::NAN;
        let mut previous = None;
        for ms in [4680., 4680., 4680., 4680., 4880., 4920., 4960.] {
            let dt = crate::app::frame_delta(last, ms);
            time += dt;
            let age = time - 1.08;
            let mut f = cut_frame(1., age, true);
            f.y = -1.12 * smooth((age + 0.095) / 0.131);
            f.x = if time > 1. { 105. / (720. * 0.21) } else { 0. };
            r.b[ROOT].position.x = f.x;
            let p = hero_stance(f, time, false, true, &mut vault);
            r.b[ROOT].position.y = -f.y / crate::stage::rise();
            present(&mut r, p, 50, Some(time), |r| apply_stance(r, p, time, 0.));
            let hip = r.world(HIPS, V::default());
            let phase = crate::foes::bat_phase(time, 3.);
            if let Some((x, y, beat)) = previous {
                let dx: f64 = hip.x - x;
                let dy: f64 = hip.y - y;
                assert!(dx.abs() <= 7.5 * dt + 1e-9);
                assert!(dy.abs() <= 0.14);
                assert!(phase - beat <= 0.8);
                if dt == 0. {
                    assert!(dy.abs() < 1e-10);
                    assert_eq!(phase, beat);
                } else {
                    assert!(phase > beat && dy > 0.);
                }
            }
            previous = Some((hip.x, hip.y, phase));
            last = ms;
        }
    }

    #[test]
    fn oni_keeps_the_previous_belt_across_a_297_pixel_road_reset() {
        let mut r = human();
        r.keeper = 0.;
        r.scale = V::new(-1.48, 1.48, 1.48);
        let mut before = None;
        let mut p = ready();
        p.meta.planted_armour = true;
        let reset = 297. / (720. * 0.21);
        for frame in 0..=24 {
            let t = 1. + frame as f64 * 0.04;
            r.b[ROOT].position.x = if frame == 0 { 1.07 } else { 1.07 + reset };
            r.b[ROOT].q = Q::axis(Y, -p.yaw);
            present(&mut r, p, 207, Some(t), |r| apply_stance(r, p, t, 0.));
            let x = r.world(HIPS, V::default()).x;
            if let Some(last) = before {
                let dx: f64 = x - last;
                assert!(dx.abs() <= 0.14, "{frame} {dx}");
            }
            before = Some(x);
            // The last frame of a held hit still carries armor movement.
            r.b[ARM].q = r.b[ARM].q.multiply(Q::axis(Y, 0.1));
        }
        assert!((before.unwrap() - 1.07 - reset).abs() < 0.02);
    }

    #[test]
    fn oni_reset_bounds_world_travel_through_seal_break_and_windup() {
        for dt in [0.005f64, 0.04] {
            let span = (0.04 / dt).round() as usize;
            let mut r = human();
            r.keeper = 0.;
            r.scale = V::new(-1.48, 1.48, 1.48);
            let mut history = Vec::new();
            let mut lifts = [0f64; 2];
            for i in 0..=(1.4 / dt) as usize {
                let time = i as f64 * dt;
                let ticks = ((time - 0.32) * FPS).max(0.);
                let tell = ticks >= 14.;
                let road = 263. + 17. * ticks.min(13.);
                let x = 1.07
                    + smooth((time - 0.055) / 0.26)
                        * (0.00966 * (263. + 221. * crate::foes::retreat_progress(road, 263.))
                            - 1.07);
                let p = monster_stance(MonsterFrame {
                    e: Enemy {
                        id: 12.,
                        kind: 6.,
                        x: road,
                        attack: if tell { attack::WAVE } else { attack::SLAM } as f64,
                        windup: 48.,
                        tell: if tell { 62. - ticks.floor() } else { 0. },
                        open: f64::from(time < 0.32),
                        retreat: (13. - ticks.floor()).max(0.) * f64::from(time >= 0.32),
                        ..Default::default()
                    },
                    p: Pose {
                        x,
                        y: 0.,
                        size: 1.48,
                        ..Default::default()
                    },
                    boss_id: 0.,
                    time,
                    fraction: ticks.fract(),
                    incoming: if tell { 1. } else { time },
                    wound: 1.,
                    ..Default::default()
                });
                r.b[ROOT].position.x = x;
                r.b[ROOT].q = Q::axis(Y, -p.yaw);
                // The renderer applies a plate twist after every solve.
                // This must not invalidate history at the next stance.
                present(&mut r, p, 12, Some(time), |r| apply_stance(r, p, time, 0.));
                let plate = Q::axis(Y, 0.08);
                r.b[ARM].q = r.b[ARM].q.multiply(plate);
                r.b[ELBOW].q = r.b[ELBOW].q.premultiply(plate.invert());
                let x = r.world(HIPS, V::default()).x;
                if history.len() >= span {
                    let before: f64 = history[history.len() - span];
                    assert!((x - before).abs() <= 0.14, "{time} {before} -> {x}");
                }
                history.push(x);
                lifts[0] = lifts[0].max(p.heel);
                lifts[1] = lifts[1].max(p.toe);
            }
            assert!(lifts.iter().all(|v| *v > 0.04));
            assert!((history.last().unwrap() - 4.68).abs() < 0.2);
        }
    }

    #[test]
    fn oni_recovery_is_bounded_through_release() {
        let mut r = human();
        r.keeper = 0.;
        let mut last = None;
        let mut bottom = 0.;
        for tick in 0..=90 {
            let t = tick as f64 * 0.01;
            let p = monster_stance(MonsterFrame {
                e: Enemy {
                    id: 4.,
                    kind: 6.,
                    x: 263.,
                    attack: attack::SLAM as f64,
                    tell: 0.,
                    windup: 28.,
                    open: 1.,
                    ..Default::default()
                },
                boss_id: 0.,
                time: t,
                fraction: 0.,
                incoming: t,
                wound: 1.,
                p: Pose {
                    x: 1.07,
                    y: 0.,
                    size: 1.48,
                    ..Default::default()
                },
                ..Default::default()
            });
            let before = r.b;
            apply_stance(&mut r, p, t, 0.);
            last = Some(constrain(&mut r, p, t, last.as_ref()));
            if tick == 14 {
                bottom = r.b[HIPS].position.y;
            }
            if tick == 56 {
                assert!(r.b[HIPS].position.y > bottom + 0.09);
            }
            if t > 0.102 {
                let speed = (r.b[HIPS].position.y - before[HIPS].position.y).abs() * 100.;
                assert!(speed < 1.2, "{t} belt speed {speed}");
                for (j, bound) in [(HIPS, 8.), (TORSO, 10.), (ARM, 14.), (HAND, 14.)] {
                    let angular = before[j].q.angle_to(r.b[j].q) * 100.;
                    assert!(angular < bound, "{t} joint {j} speed {angular}");
                }
            }
        }
    }

    #[test]
    fn standing_riposte_absorbs_the_stage_approach_without_a_root_jump() {
        let mut r = human();
        let mut last = None;
        let mut previous = V::default();
        let mut vault = f64::NAN;
        for i in 0..=24 {
            let t = i as f64 / 60.;
            let drive = smooth(t / CONTACT) * (1. - smooth((t - CONTACT - 0.08) / 0.164));
            let x = 1.48 * drive;
            let y = -1.12 * drive;
            let p = hero_stance(
                HeroFrame {
                    dash: -1.,
                    x,
                    y,
                    cut: t,
                    combo: 1.,
                    stagger: 1.,
                    riposte: true,
                    windup: 0.,
                    spell: 0.,
                    attack_y: -1.8,
                    ..Default::default()
                },
                t,
                false,
                false,
                &mut vault,
            );
            r.b[ROOT].q = Q::axis(Y, p.yaw);
            r.b[ROOT].position = V::new(x, -y / crate::stage::rise(), 0.);
            apply_stance(&mut r, p, t, 0.);
            last = Some(constrain(&mut r, p, t, last.as_ref()));
            let hip = r.world(HIPS, V::default());
            assert!(hip.y < 0.53 + 0.35, "{i} {hip:?}");
            if i > 0 {
                assert!(hip.distance_to(previous) < 0.25, "{i} {hip:?} {previous:?}");
            }
            previous = hip;
        }
    }

    #[test]
    fn dash_counter_and_landing_keep_the_solved_root_near_the_road() {
        let mut r = human();
        let mut last = None;
        let mut vault = f64::NAN;
        let mut prev = V::default();
        let cast = Cast {
            end: 3.7,
            crest: 1.5,
            lift: 0.87,
        };
        for i in 0..=40 {
            let t = i as f64 / 60.;
            let step = dash_pose(cast, t, false);
            let p = hero_stance(
                HeroFrame {
                    dash: if t < 0.5 { t } else { -1. },
                    dash_cut: dash_counter_time(t, 0.32, COUNTER_STOP),
                    low_pass: true,
                    counter_age: t - 0.32,
                    evade_at: 0.078,
                    x: step.x,
                    y: step.y,
                    cut: 1.,
                    combo: 2.,
                    stagger: 1.,
                    windup: 0.,
                    spell: 0.,
                    attack_y: -0.6,
                    ..Default::default()
                },
                t,
                false,
                true,
                &mut vault,
            );
            apply_stance(&mut r, p, t, 0.);
            last = Some(constrain(&mut r, p, t, last.as_ref()));
            let height = -step.y + (1.43 - 1.07) * dash_phase(t).vault;
            let hip = r.b[HIPS].position.add(V::new(step.x, height, 0.));
            if i > 0 {
                assert!(hip.distance_to(prev) < 0.28, "{i} {hip:?} {prev:?}");
            }
            assert!(hip.y < 0.53 + 0.35, "{i} {hip:?}");
            if t >= RETURN_END {
                assert!(sole(&r, FOOT).y.min(sole(&r, OFF_FOOT).y).abs() < 1e-6);
                if i == 32 {
                    assert!(p.crouch > 0.14);
                }
            }
            prev = hip;
        }
    }

    #[test]
    fn sprint_keeps_the_solved_chest_forward_and_mask_level() {
        let mut r = human();
        let mut last = None;
        let mut yaw = [0.; 2];
        for i in 0..=120 {
            let t = i as f64 / 60.;
            let p = hero(1, t);
            apply_stance(&mut r, p, t, 0.);
            last = Some(constrain(&mut r, p, t, last.as_ref()));
            let chest = to_chest_space(&r).invert();
            let pitch = forward_pitch(chest, p.yaw).to_degrees();
            let head = chest.multiply(r.b[NECK].q).multiply(r.b[HEAD].q);
            assert!((24. ..=31.).contains(&pitch), "{i} {pitch}");
            assert!(forward_pitch(r.b[HIPS].q, p.yaw) > 0.19);
            assert!(forward_pitch(head, p.yaw).abs() < 0.12);
            let turn = coordinates(chest).y;
            if turn * coordinates(r.b[HIPS].q).y < 0. {
                let index = usize::from(turn > 0.);
                yaw[index] = f64::max(yaw[index], turn.abs());
            }
        }
        assert!(yaw.iter().all(|v| *v > 0.12), "{yaw:?}");
    }

    #[test]
    fn lord_recoil_steps_back_before_the_lead_boot_reanchors() {
        for (interrupted, stride) in [(false, 1), (true, 1), (false, 4), (true, 4)] {
            let mut r = human();
            r.keeper = 2.;
            r.scale = V::new(-1.43, 1.43, 1.43);
            let mut last = None;
            let mut rear = 0f64;
            let mut front = 0f64;
            let mut reach = 0f64;
            let mut lanes = None;
            for i in (0..=52).step_by(stride) {
                let t = i as f64 * 0.01;
                let road_x = 1.84 + 1.3 * smooth(t / 0.432);
                let p = monster_stance(MonsterFrame {
                    e: Enemy {
                        kind: 6.,
                        id: 47.,
                        x: 481.,
                        tell: 0.,
                        retreat: (13. - (t * FPS).floor()).max(0.),
                        attack: if interrupted {
                            attack::RUSH
                        } else {
                            attack::WAVE
                        } as f64,
                        windup: 32.,
                        ..Default::default()
                    },
                    prev: Enemy {
                        present: true,
                        x: 481.,
                        ..Default::default()
                    },
                    boss_id: 2.,
                    time: t,
                    fraction: (t * FPS).fract(),
                    incoming: if interrupted { t + 0.19 } else { 1. },
                    wound: t,
                    p: Pose {
                        x: road_x,
                        y: 0.,
                        size: 1.43,
                        ..Default::default()
                    },
                    hit: Mark {
                        present: true,
                        breaks_seal: true,
                        kind: fx::CUT as f64,
                        damage: 1.,
                        start: 0.,
                        ..Default::default()
                    },
                    ..Default::default()
                });
                r.b[ROOT].position.x = road_x;
                r.b[ROOT].q = Q::axis(Y, -p.yaw);
                apply_stance(&mut r, p, t, 0.);
                last = Some(constrain(&mut r, p, t, last.as_ref()));
                let back = sole(&r, FOOT).y;
                let lead = sole(&r, OFF_FOOT).y;
                let rear_pos = r.world(FOOT, V::default());
                let front_pos = r.world(OFF_FOOT, V::default());
                let (rear_lane, front_lane) = *lanes.get_or_insert((rear_pos.z, front_pos.z));
                assert!(rear_pos.x - front_pos.x > 0.55, "bunched stance at {t}");
                // The odachi's kneel yields to the counter over one 60 Hz tick.
                if interrupted && t < 1. / 60. {
                    continue;
                }
                assert!(back.min(lead).abs() < 0.012, "{t} ground {back} {lead}");
                if t < 0.21 {
                    assert!(lead.abs() < 0.012, "{interrupted} {stride} {t} lead {lead}");
                    assert!(
                        (front_pos.z - front_lane).abs() < 0.11,
                        "lead lane {t} {front_pos:?}"
                    );
                    rear = rear.max(back);
                    reach = reach.max(-0.233 - p.right);
                } else if t < 0.43 {
                    assert!(back.abs() < 0.012, "{t} back {back}");
                    assert!(
                        (rear_pos.z - rear_lane).abs() < 0.11,
                        "rear lane {t} {rear_pos:?}"
                    );
                    front = front.max(lead);
                }
            }
            assert!(
                rear > 0.04 && front > 0.02 && reach > 0.07,
                "{rear} {front} {reach}"
            );
            for foot in [FOOT, OFF_FOOT] {
                assert!(sole(&r, foot).y.abs() < 0.01);
            }
        }
    }

    #[test]
    fn lord_alternates_and_damps_repeated_fury_hits_with_both_boots_down() {
        let mut r = human();
        r.keeper = 2.;
        let mut last = None;
        let mut peaks = [0.; 3];
        for i in 0..=36 {
            let index = (i / 10).min(2);
            let start = 2. + index as f64 / 6.;
            let time = 2. + i as f64 / 60.;
            let p = monster_stance(MonsterFrame {
                e: Enemy {
                    kind: 6.,
                    id: 47.,
                    open: 1.,
                    tell: 0.,
                    retreat: 0.,
                    stun: 0.,
                    ..Default::default()
                },
                boss_id: 2.,
                time,
                fraction: 0.,
                incoming: 1.,
                wound: time - start,
                p: Pose {
                    x: 1.46,
                    y: 0.,
                    size: 1.43,
                    ..Default::default()
                },
                hit: Mark {
                    present: true,
                    kind: fx::CUT as f64,
                    cause: fx::FURY as f64,
                    damage: 1.,
                    start,
                    ..Default::default()
                },
                ..Default::default()
            });
            assert!(p.meta.planted_armour);
            assert_eq!((p.lift, p.heel, p.toe, p.knockback), (0., 0., 0., 0.));
            if i == 10 * index + 5 {
                peaks[index] = p.twist - lord_stance(time).twist;
            }
            apply_stance(&mut r, p, time, 0.);
            last = Some(constrain(&mut r, p, time, last.as_ref()));
            for (foot, x) in [(FOOT, p.right), (OFF_FOOT, p.left)] {
                let ground = sole(&r, foot).y;
                let drift = r.local(foot, V::default()).x - r.b[foot - 2].position.x - x;
                assert!(
                    ground.abs() < 0.01 && drift.abs() < 0.01,
                    "{i} {foot} {ground} {drift}"
                );
            }
        }
        assert!(
            peaks[0] > 0.3 && peaks[1] < -0.12 && peaks[2] > 0.12,
            "{peaks:?}"
        );
        assert!(peaks[1].abs() < peaks[0] && peaks[2] < peaks[0]);
    }

    #[test]
    fn pack_lunges_have_distinct_spines_and_forepaws() {
        let poses = [12., 13., 14.].map(|id| {
            let mut r = human();
            r.enemy = 2.;
            let mut last = None;
            for i in 0..=30 {
                let t = i as f64 * 0.01;
                let p = monster_stance(MonsterFrame {
                    e: Enemy {
                        kind: 2.,
                        id,
                        slot: id - 12.,
                        attack: attack::HOWL as f64,
                        tell: 15. - t * FPS,
                        ..Default::default()
                    },
                    fraction: 0.,
                    incoming: 1.,
                    wound: 1.,
                    time: t,
                    ..Default::default()
                });
                wolf_gait(&mut r, p, 0.3, 0., 2. * t, 0., id, 0.);
                last = Some(constrain(&mut r, p, t, last.as_ref()));
            }
            r
        });
        for (a, b) in [(0, 1), (0, 2), (1, 2)] {
            for joint in [TORSO, HEAD, ARM] {
                let delta = poses[a].b[joint].q.angle_to(poses[b].b[joint].q);
                assert!(delta > 0.12, "{a} {b} joint {joint} {delta}");
            }
        }
    }

    #[test]
    fn wolves_separate_even_at_equal_pack_slot_and_distance() {
        let sample = |id, running| {
            let p = monster_stance(MonsterFrame {
                e: Enemy {
                    kind: 2.,
                    id,
                    slot: 1.,
                    attack: attack::HOWL as f64,
                    tell: if running { 0. } else { 10. },
                    ..Default::default()
                },
                fraction: 0.,
                incoming: 1.,
                wound: 1.,
                time: 2.,
                ..Default::default()
            });
            let mut r = human();
            r.enemy = 2.;
            wolf_gait(
                &mut r,
                p,
                0.3,
                if running { 1. } else { 0. },
                if running { 0. } else { 1. / 3. },
                0.,
                id,
                0.,
            );
            (p.meta.pounce.leap, r.b[THIGH].q, r.b[TORSO].q, r.b[HEAD].q)
        };
        for running in [true, false] {
            let a = sample(11., running);
            let b = sample(12., running);
            if !running {
                assert!((a.0 - b.0).abs() > 0.1);
            }
            assert!(a.1.angle_to(b.1) > 0.025);
            assert!(a.2.angle_to(b.2) > 0.025);
            assert!(a.3.angle_to(b.3) > 0.025);
            assert!(a.1.angle_to(sample(11., running).1) < 1e-6);
        }
    }

    #[test]
    fn hero_joint_limits_across_all_clips() {
        for state in 0..=13 {
            for frame in 0..=60 {
                let mut r = human();
                let t = frame as f64 / 60.;
                let p = hero(state, t);
                apply_stance(&mut r, p, t, 0.);
                constrain(&mut r, p, t, None);
                for i in LUMBAR..WEAPON {
                    let q = r.b[i].q;
                    let v = coordinates(q);
                    assert!((q.xyz().length_sq() + q.w * q.w - 1.).abs() < 1e-6);
                    assert!(
                        v.distance_to(bounds(i, v, false)) < 1e-6,
                        "{state} {frame} {i} {v:?}"
                    );
                    match i {
                        KNEE | OFF_KNEE => {
                            assert!(v.z < 0. && v.z >= -2.491 && v.x.abs() + v.y.abs() < 1e-6)
                        }
                        ELBOW | OFF_ELBOW => assert!(v.z > 0. && v.z < 2.54 && v.x.abs() < 1e-6),
                        _ => {}
                    }
                }
            }
        }
    }

    #[test]
    fn sixty_hz_interruptions_limit_each_joint_and_plant_the_lowest_sole() {
        let mut r = human();
        let mut time = 0.;
        for state in [0, 1, 2, 6, 3, 5, 4, 7, 8, 9, 10, 11, 12, 13] {
            for frame in 0..36 {
                let p = hero(state, frame as f64 / 60.);
                let prev = r.b;
                present(&mut r, p, 0, Some(time), |r| apply_stance(r, p, time, 0.));
                if time > 0. {
                    for i in HIPS..WEAPON {
                        let speed = prev[i].q.angle_to(r.b[i].q) * 60.;
                        assert!(
                            speed <= angular_speed(i) + 1e-5,
                            "{state} {frame} {i} {speed}"
                        );
                    }
                }
                if state != 5 && state != 13 {
                    let low = sole(&r, FOOT).y.min(sole(&r, OFF_FOOT).y);
                    assert!(low.abs() < 1e-6, "{state} {frame} {low}");
                }
                time += 1. / 60.;
            }
        }
    }

    #[test]
    fn critical_response_settles_in_the_same_time_at_different_frame_rates() {
        for hz in [30, 60, 120, 240] {
            let mut error = X;
            let mut speed = V::default();
            for frame in 1..=hz / 5 {
                let next = spring(error, &mut speed, 1. / hz as f64);
                assert!(next.x >= 0. && next.x < error.x);
                error = next;
                if frame == hz / 10 {
                    assert!((0.03..0.04).contains(&error.x));
                }
            }
        }
    }

    #[test]
    fn interruptions_and_pauses_in_the_packed_rig() {
        let mut data = [0.; 244];
        data[..8].copy_from_slice(&[1., 1., 1., 1., f64::NAN, f64::NAN, 0., 0.]);
        human().write(&mut data);
        let mut prev = human();
        for frame in 0..60 {
            let state = [1, 2, 6, 3, 5, 8, 0, 4, 13][(frame / 4) % 9];
            let pose = MotionPose::new(hero(state, 0.16));
            let t = 1. + frame as f64 / 60.;
            pose.apply_stance_js(&pose.channels(), &mut data, t, 0.);
            let next = Rig::read(&data);
            if frame > 0 {
                for i in HIPS..WEAPON {
                    assert!(prev.b[i].q.angle_to(next.b[i].q) <= angular_speed(i) / 60. + 1e-6);
                }
            }
            pose.apply_stance_js(&pose.channels(), &mut data, t, 0.);
            let paused = Rig::read(&data);
            for i in HIPS..WEAPON {
                assert!(paused.b[i].q.angle_to(next.b[i].q) < 1e-6);
            }
            prev = next;
        }
    }

    #[test]
    fn passing_cuts_cancel_stage_lift_at_different_camera_scales() {
        for scale in [0.85, 1., 1.35] {
            for (combo, lift) in [(1., 0.028), (2., 0.028), (3., 0.11)] {
                let mut r = human();
                r.scale = V::new(scale, scale, scale);
                r.b[ROOT].position.y = lift / crate::stage::rise();
                let f = HeroFrame {
                    x: 0.31,
                    y: -lift,
                    attack_y: -0.6,
                    combo,
                    cut: CONTACT,
                    dash: -1.,
                    spell: 0.,
                    stagger: 1.,
                    windup: 0.,
                    ..Default::default()
                };
                let mut vault = f64::NAN;
                let p = hero_stance(f, CONTACT, false, false, &mut vault);
                present(&mut r, p, 0, Some(0.), |r| apply_stance(r, p, CONTACT, 0.));
                let ground =
                    sole(&r, FOOT).y.min(sole(&r, OFF_FOOT).y) * scale + r.b[ROOT].position.y;
                assert!(
                    ground.abs() < 1e-6,
                    "combo {combo}, scale {scale}, sole {ground}"
                );
                let high = hero_stance(
                    HeroFrame {
                        attack_y: -1.2,
                        ..f
                    },
                    CONTACT,
                    false,
                    false,
                    &mut vault,
                );
                assert!(high.meta.paving.is_none());
            }
        }
    }

    #[test]
    fn grounded_sole_and_grip() {
        for state in 0..=4 {
            let mut r = human();
            let mut gap = 0f64;
            let mut height = 1f64;
            for frame in 0..=60 {
                let t = frame as f64 / 60.;
                let p = hero(state, t);
                present(&mut r, p, 0, Some(t), |r| apply_stance(r, p, t, 0.));
                let low = sole(&r, FOOT).y.min(sole(&r, OFF_FOOT).y);
                assert!(low.abs() < 1e-6);
                height = height.min(r.b[HIPS].position.y);
                if state >= 2 {
                    assert!(
                        r.local(TIP, V::default()).y >= 0.,
                        "blade below paving {state} {frame}"
                    );
                }
                if let Some((pin, palm, _)) = support_pin(&r, p) {
                    gap = gap.max(r.local(HAND, pin).distance_to(r.local(OFF_HAND, palm)));
                }
            }
            assert!(gap < 0.01, "katana support hand slipped by {gap}");
            if state <= 1 {
                assert!(height > 0.41);
            }
        }
    }

    #[test]
    fn odachi_grip() {
        let m = MonsterFrame {
            boss_id: 2.,
            e: Enemy {
                kind: 6.,
                attack: attack::RUSH as f64,
                windup: 30.,
                ..Default::default()
            },
            p: Pose {
                x: 1.28,
                size: 1.,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut r = human();
        r.keeper = 2.;
        let mut gap = 0f64;
        for frame in 0..90 {
            let t = frame as f64 / 60.;
            let mut p = lord_stance(t);
            monster::execution(&mut p, m, t - 1.);
            present(&mut r, p, 1, Some(t), |r| apply_stance(r, p, t, 0.));
            let (pin, palm, _) = support_pin(&r, p).unwrap();
            gap = gap.max(r.local(HAND, pin).distance_to(r.local(OFF_HAND, palm)));
        }
        assert!(gap < 0.01, "odachi support hand slipped by {gap}");
    }
    #[test]
    fn contact_lines() {
        let [kesa, rising, spin] = [2, 3, 4].map(|state| {
            let mut r = human();
            let [start, hit, end] = [0., CONTACT, 0.16].map(|t| {
                let p = hero(state, t + 0.125);
                apply_stance(&mut r, p, t, 0.);
                constrain(&mut r, p, t, None);
                r.local(TIP, V::default()).y
            });
            if state == 3 {
                assert!(start < hit && hit < end);
            } else {
                assert!(start > hit && hit > end);
            }
            hit
        });
        assert!(rising > kesa + 0.15 && kesa > spin + 0.1);
    }

    #[test]
    fn live_cuts_reach_forward_on_the_damage_frame() {
        let [down, up, heavy] = [2, 3, 4].map(|state| {
            let mut r = human();
            for frame in 0..=9 {
                let t = 0.125 + CONTACT - (9 - frame) as f64 / 60.;
                let p = hero(state, t);
                present(&mut r, p, 0, Some(t), |r| apply_stance(r, p, t, 0.));
            }
            let tip = r.local(TIP, V::default());
            assert!(tip.x > 0.7, "{state} {tip:?}");
            tip.y
        });
        assert!(up > down && down > heavy, "{up} {down} {heavy}");
    }

    #[test]
    fn wolf_uses_opposite_hinges_for_fore_and_hind_legs() {
        let mut r = human();
        r.enemy = 2.;
        r.b[LUMBAR].present = false;
        r.b[NECK].present = false;
        for frame in 0..60 {
            let p = ready();
            let t = frame as f64 / 60.;
            let prev = r.b;
            present(&mut r, p, 9, Some(t), |r| apply_stance(r, p, t, 0.));
            present(&mut r, p, 9, None, |r| {
                wolf_gait(r, p, t * 2., 1., smooth((t - 0.5) * 3.), 0., 9., 0.)
            });
            for i in [KNEE, OFF_KNEE, ELBOW, OFF_ELBOW] {
                let angle = coordinates(r.b[i].q).z;
                if i < ARM {
                    assert!((-2.5..0.).contains(&angle));
                } else {
                    assert!((0.0..2.54).contains(&angle));
                }
                if frame > 0 {
                    assert!(r.b[i].q.angle_to(prev[i].q) <= angular_speed(i) / 60. + 1e-6);
                }
            }
        }
    }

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
