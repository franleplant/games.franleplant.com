use super::*;
use crate::{
    models,
    rig_motion::{
        skeleton::cloth::Drape,
        skin::{bind_followers, Follower},
        MotionPose,
    },
};
pub(super) const FOX: u32 = 200;
pub(super) fn procedural(key: u32) -> Asset {
    let mut model = match key {
        0 => models::hero::build(),
        FOX => models::kitsune::build(),
        100.. => models::keepers::build(key - 100),
        _ => models::enemies::build(key),
    };
    let mut a = Asset {
        procedural: Some((
            model.vertex_shader(),
            model.fragment_shader(key > 0 && key < 100),
        )),
        ..Default::default()
    };
    let c = model.controls();
    let f = model.fittings();
    for (i, n) in model.names().lines().enumerate() {
        let mut b = Bone::new(n);
        let v = &c[i * 12..];
        b.parent = (v[0] >= 0.).then_some(v[0] as usize);
        b.pos = V::from_slice(&v[1..]);
        b.flex.copy_from_slice(&v[4..7]);
        b.fold = (v[7] >= 0.).then_some(v[7] as usize);
        b.scale = V::splat(f[i * 4]);
        b.q = Quat::from_rotation_y(f[i * 4 + 1]);
        b.ember = f[i * 4 + 2];
        b.wing = f[i * 4 + 3];
        a.bones.push(b);
    }
    for i in 0..a.bones.len() {
        a.palette.push((i, world(&a.bones, i).inverse()));
    }
    for (i, b) in a.bones.iter_mut().enumerate() {
        let v = &c[i * 12..];
        if v[8] != 0. {
            b.q = Quat::from_rotation_y(v[8]);
            b.pos = V::from_slice(&v[9..]);
        }
    }
    if a.find("tip").is_none() {
        let mut b = Bone::new("tip");
        b.parent = Some(model.tip_parent() as usize);
        b.pos = V::from_slice(&model.tip());
        a.bones.push(b);
    }
    let floats = |v: Vec<u8>| v.into_iter().map(f32::from).collect();
    let attrs = vec![
        ("position", 3, model.positions()),
        ("normal", 3, model.normals()),
        ("uv", 2, model.uv()),
        ("dye", 4, model.dye()),
        ("skinIndex", 4, floats(model.joints())),
        (
            "skinWeight",
            4,
            model
                .weights()
                .into_iter()
                .map(|n| n as f32 / 255.)
                .collect(),
        ),
        ("cover", 1, model.cover()),
        ("surfaceId", 1, floats(model.surfaces())),
        ("fiber", 3, model.fiber()),
        ("tuft", 1, model.tuft()),
    ];
    a.groups.push(Geometry {
        attrs,
        indices: model.indices(),
        ..Default::default()
    });
    if key == 0 {
        followers(&mut a, key)
    }
    a
}
// Allocate follower joints in the shared palette. Only pose transforms
// change per actor. The mesh buffers remain immutable for the entire pack.
pub(super) fn followers(a: &mut Asset, key: u32) {
    if !matches!(key, 0 | 102) {
        return;
    }
    let scale = a.frame.y_axis.length();
    for g in &mut a.groups {
        for mode in 0..3 {
            let stream = mode == 0;
            let hair = mode == 1;
            let fire = g.material.flame();
            if stream && key != 0 || mode == 2 && key != 102 {
                continue;
            }
            let index = |name: &str| a.palette.iter().position(|&(i, _)| a.bones[i].name == name);
            let train = ["train1", "train2", "train3"].map(|n| index(n).map_or(-1., |i| i as f64));
            if stream && train.contains(&-1.) {
                continue;
            }
            let Some(driver) = index(if stream {
                "train1"
            } else if hair {
                "hair"
            } else if fire {
                "weapon"
            } else {
                "train3"
            }) else {
                continue;
            };
            let (parent, inv) = a.palette[driver];
            let mut rows = Vec::new();
            for (i, p) in g.attrs[0].2.chunks_exact(3).enumerate() {
                let p = Vec3::from_slice(p).as_dvec3();
                rows.extend(
                    if hair {
                        inv.transform_point3(p) / scale
                    } else {
                        p
                    }
                    .to_array(),
                );
                for k in [4, 5] {
                    rows.extend(g.attrs[k].2[4 * i..4 * i + 4].iter().map(|&v| v as f64));
                }
            }
            let kind = if stream {
                Follower::Streamer
            } else if hair {
                if key == 102 {
                    Follower::Mane
                } else {
                    Follower::Ponytail
                }
            } else if fire {
                Follower::Flame
            } else {
                Follower::Hem
            };
            let next = a.palette.len();
            let diff = bind_followers(kind, driver, next, &train, &rows);
            if diff.is_empty() {
                continue;
            }
            for row in diff[if hair { 3 } else { 0 }..].chunks_exact(9) {
                let i = row[0] as usize;
                for j in 0..4 {
                    g.attrs[4].2[4 * i + j] = row[1 + j] as f32;
                    g.attrs[5].2[4 * i + j] = row[5 + j] as f32;
                }
            }
            let first = a.bones.len();
            for k in 0..if hair && key == 102 {
                5
            } else if mode == 2 {
                2
            } else {
                3
            } {
                let mut b;
                let mut bind = inv;
                if stream {
                    let (src, m) = a.palette[train[k] as usize];
                    bind = m;
                    b = a.bones[src].clone();
                    b.name = format!("farTrain{}", k + 1);
                    b.flex = [(k + 1) as f64, 0.93, -1.];
                    if k > 0 {
                        b.parent = Some(first + k - 1);
                    }
                } else if hair {
                    let j = if k >= 3 { k - 2 } else { k };
                    b = Bone::new(&format!("hairLink{k}"));
                    b.parent = Some(match k {
                        0 => parent,
                        3 => first,
                        _ => first + k - 1,
                    });
                    b.pos.x = (if j == 0 { 0. } else { diff[j - 1] } - diff[j]) * scale;
                    b.flex = [
                        (j + 1) as f64,
                        match k {
                            3 => 0.51,
                            4 => 0.48,
                            _ => 0.56,
                        },
                        if k >= 3 { -1. } else { 1. },
                    ];
                    bind = Mat::from_translation(V::X * diff[j] * scale) * inv;
                } else {
                    b = Bone::new(&format!(
                        "{}{k}",
                        if fire { "flameTip" } else { "hemCorner" }
                    ));
                    b.parent = Some(parent);
                }
                a.palette.push((a.bones.len(), bind));
                a.bones.push(b);
            }
        }
    }
}
use crate::canvas::*;
use glam::Vec3;
const JOINTS: [&str; 22] = [
    "hips",
    "lumbar",
    "torso",
    "neck",
    "head",
    "thigh",
    "knee",
    "foot",
    "offThigh",
    "offKnee",
    "offFoot",
    "arm",
    "elbow",
    "hand",
    "offArm",
    "offElbow",
    "offHand",
    "weapon",
    "tip",
    "root",
    "primaryGrip",
    "supportGrip",
];
pub(super) fn vector(v: V) -> J {
    construct("Vector3", &v.to_array().map(js))
}
pub(super) fn set_vec(v: &J, p: V) {
    method(v, "set", &p.to_array().map(js));
}
pub(super) struct Rig {
    pub bones: Vec<Bone>,
    pub root: Bone,
    pub uniforms: J,
    pub shader: J,
    pub yaw: f64,
    pub key: u32,
    ids: HashMap<String, usize>,
    links: Vec<(usize, i32)>,
    drape: Drape,
    spec: Vec<f64>,
    fingers: Vec<Option<usize>>,
    sockets: Vec<(usize, J)>,
    /// Outline of what it strikes with: a bone and a point in its frame.
    pub edge: Vec<(usize, V)>,
}
/// The outermost points of the weapon mesh, or of the whole body of a creature
/// that strikes with its jaws. Measured once, so any new mesh is covered.
fn edge(key: u32, a: &Asset) -> Vec<(usize, V)> {
    let beast = matches!(key, 2 | 3 | 106);
    let strikes = |n: &str| {
        if key == 106 {
            matches!(n, "head" | "mandible")
        } else if beast {
            !["hair", "scarf", "mantle", "train", "tail", "wing", "hairLink", "hem"]
                .iter()
                .any(|c| n.starts_with(c))
        } else {
            matches!(n, "weapon" | "tip" | "kanaboGrip" | "primaryGrip" | "supportGrip")
        }
    };
    let mut out = vec![];
    for (i, bone) in a.bones.iter().enumerate() {
        if !strikes(&bone.name) {
            continue;
        }
        let mut points = vec![];
        for g in &a.groups {
            let find = |n: &str| g.attrs.iter().find(|v| v.0 == n).map(|v| &v.2);
            let (Some(p), Some(j), Some(w)) =
                (find("position"), find("skinIndex"), find("skinWeight"))
            else {
                continue;
            };
            for (v, p) in p.chunks_exact(3).enumerate() {
                let k = (4 * v..4 * v + 4).fold(4 * v, |a, b| if w[b] > w[a] { b } else { a });
                let (at, m) = a.palette[j[k] as usize];
                if at == i {
                    points.push(m.transform_point3(Vec3::from_slice(p).as_dvec3()));
                }
            }
        }
        if points.is_empty() {
            continue;
        }
        let lo = points.iter().fold(V::INFINITY, |a, b| a.min(*b));
        let hi = points.iter().fold(V::NEG_INFINITY, |a, b| a.max(*b));
        let span = hi - lo;
        let axis = if span.x > span.y.max(span.z) { 0 } else if span.y > span.z { 1 } else { 2 };
        let slices = if beast { 3 } else { 14 };
        for s in 0..slices {
            let u = |p: &V| (p[axis] - lo[axis]) / span[axis].max(1e-9) * slices as f64;
            let slice: Vec<&V> =
                points.iter().filter(|p| (u(p) as usize).min(slices - 1) == s).collect();
            for d in 0..3 {
                let by = |a: &&&V, b: &&&V| a[d].total_cmp(&b[d]);
                for p in [slice.iter().min_by(by), slice.iter().max_by(by)] {
                    out.extend(p.map(|p| (i, **p)));
                }
            }
        }
    }
    out
}
fn tags(key: u32) -> [f64; 2] {
    [
        if (1..100).contains(&key) {
            key as f64
        } else {
            f64::NAN
        },
        if key >= 100 {
            (key - 100) as f64
        } else {
            f64::NAN
        },
    ]
}
impl Rig {
    pub fn new(key: u32, a: &Asset) -> Self {
        let bones = a.bones.clone();
        let ids = bones
            .iter()
            .enumerate()
            .map(|(i, b)| (b.name.clone(), i))
            .collect::<HashMap<_, _>>();
        let fingers = [
            "free0-",
            "free1-",
            "free2-",
            "free3-",
            "grip0-",
            "grip1-",
            "grip2-",
            "grip3-",
            "freeThumb",
        ]
        .into_iter()
        .flat_map(|p| (0..3).map(move |i| format!("{p}{i}")))
        .map(|n| a.find(&n))
        .collect();
        let mut links = vec![];
        for name in ["scarf", "hair", "tail"] {
            if let Some(i) = a.find(name) {
                links.push((i, 0));
            }
        }
        for (i, b) in bones.iter().enumerate() {
            if b.flex[0] != 0. {
                links.push((i, b.name.starts_with("train") as i32));
            }
        }
        for (i, b) in bones.iter().enumerate() {
            if b.ember != 0. {
                links.push((i, 4));
            } else if b.name.starts_with("hemCorner") {
                links.push((i, 2));
            } else if b.name.starts_with("flameTip") {
                links.push((i, 3));
            }
        }
        let mut spec = vec![];
        for &(i, k) in &links {
            let b = &bones[i];
            let [level, gain, side] = if b.flex[0] == 0. {
                [0., 1., 1.]
            } else {
                b.flex
            };
            let mut root = b;
            while root.flex[0] != 0. {
                let Some(j) = root.parent else { break };
                root = &bones[j];
            }
            let strand = if root.name == "hair" || b.name.starts_with("hairLink") {
                2.
            } else if root.name == "tail" {
                3.
            } else if side < 0. {
                1.
            } else {
                0.
            };
            let bias = if k == 4 {
                b.ember
            } else if k >= 2 {
                if b.name.ends_with('0') {
                    1.
                } else {
                    -1.
                }
            } else {
                side
            };
            spec.extend([
                strand,
                level,
                gain,
                bias,
                b.parent.map_or(0., |j| bones[j].flex[0]),
                b.wing,
                k as f64,
                links
                    .iter()
                    .position(|&(j, _)| Some(j) == b.parent)
                    .map_or(-1., |x| x as f64),
            ]);
            spec.extend(b.pos.to_array());
        }
        let [enemy, keeper] = tags(key);
        let drape = Drape::new(enemy, keeper, &spec);
        let shader = object();
        let uniforms = object();
        put(&shader, "uniforms", &uniforms);
        let uniform = |n: &str, v: J| {
            let slot = object();
            put(&slot, "value", v);
            put(&uniforms, n, slot);
        };
        for n in [
            "clock", "ebb", "counter", "pixel", "flash", "dissolve", "frost", "bloodRim", "fracture",
            "split", "rite", "age", "fan", "fire", "lift",
        ] {
            uniform(n, js(0.));
        }
        // His dark robe needs a pale edge on every stage.
        uniform("lunar", js((key == 0) as u8 as f64));
        for n in ["scarfPull", "lampA", "lampB", "lightA", "lightB", "light"] {
            uniform(n, vector(V::ZERO));
        }
        for (n, v) in [
            ("keyDir", V::new(-0.46, 0.72, 0.52).normalize()),
            ("sky", V::ONE),
            ("sun", V::new(1., 0.68, 0.36)),
            ("paving", V::new(1., 0.73, 0.49)),
            (
                "skinRim",
                match key {
                    1 => V::new(0.27, 0.67, 0.79),
                    4 => V::new(0.21, 0.33, 0.45),
                    _ => V::ZERO,
                },
            ),
            ("embers", V::new(1., 0.46, 0.11)),
        ] {
            uniform(n, vector(v));
        }
        let mut sockets = vec![];
        if a.procedural.is_none() {
            for n in ["odachiStart", "odachiSpan", "steam", "bounceTint", "tide"] {
                uniform(n, vector(V::ZERO));
            }
            for (n, v) in [
                ("screenPixel", 0.),
                ("detailGain", 1.),
                ("inkScale", 1.),
                ("odachiHeat", 0.),
                ("oni", (key == 100) as u8 as f64),
                ("lord", (key == 102) as u8 as f64),
            ] {
                uniform(n, js(v));
            }
            put(&uniforms, "uTime", get(&uniforms, "clock"));
            let rig = object();
            put(&shader, "rig", &rig);
            put(&rig, "height", 1.);
            let root = object();
            put(&rig, "root", &root);
            let data = object();
            put(&root, "userData", &data);
            if enemy.is_finite() {
                put(&data, "enemy", enemy)
            }
            if keeper.is_finite() {
                put(&data, "keeper", keeper)
            }
            for n in ["position", "scale"] {
                put(&root, n, vector(V::ZERO));
            }
            for n in [
                "weapon", "tip", "hand", "offHand", "foot", "offFoot", "lumbar", "torso", "neck",
                "hips", "head",
            ] {
                let i = ids[n];
                let node = vector(bones[i].pos);
                put(&node, "position", vector(bones[i].pos));
                put(&rig, n, &node);
                sockets.push((i, node));
            }
        }
        Self {
            bones,
            root: Bone::new("root"),
            ids,
            uniforms,
            shader,
            key,
            yaw: 0.,
            links,
            drape,
            spec,
            fingers,
            sockets,
            edge: edge(key, a),
        }
    }
    pub fn reset(&mut self) {
        let [e, k] = tags(self.key);
        self.drape = Drape::new(e, k, &self.spec);
    }
    pub fn index(&self, n: &str) -> usize {
        self.ids[n]
    }
    pub fn bone(&self, n: &str) -> &Bone {
        &self.bones[self.ids[n]]
    }
    pub fn edit(&mut self, n: &str) -> &mut Bone {
        &mut self.bones[self.ids[n]]
    }
    pub fn has(&self, n: &str) -> bool {
        self.ids.contains_key(n)
    }
    pub fn matrix(&self, n: &str) -> Mat {
        self.root.local() * world(&self.bones, self.ids[n])
    }
    pub fn point(&self, n: &str) -> V {
        self.matrix(n).w_axis.truncate()
    }
    pub fn uniform(&self, n: &str, v: f64) {
        put(&get(&self.uniforms, n), "value", v);
    }
    pub fn tint(&self, n: &str, v: V) {
        set_vec(&get(&get(&self.uniforms, n), "value"), v);
    }
    pub fn sync(&mut self) {
        for i in 0..self.bones.len() {
            if let Some(j) = self.bones[i].fold {
                let q = self.bones[j].q;
                self.bones[i].q = Quat::IDENTITY.slerp(q, 0.5);
                self.bones[i].scale.z = 1. + 0.13 * (q.x * q.x + q.z * q.z);
            }
        }
        if self.sockets.is_empty() {
            return;
        }
        let root = get(&get(&self.shader, "rig"), "root");
        set_vec(&get(&root, "position"), self.root.pos);
        set_vec(&get(&root, "scale"), self.root.scale);
        for (i, node) in &self.sockets {
            let m = self.root.local() * world(&self.bones, *i);
            put(
                node,
                "matrixWorld",
                js_sys::Float64Array::from(m.to_cols_array().as_slice()),
            );
            set_vec(node, m.w_axis.truncate());
        }
    }
    fn pack(&self) -> [f64; 244] {
        let mut data = [0.; 244];
        let [enemy, keeper] = tags(self.key);
        data[..8].copy_from_slice(&[
            self.root.scale.x,
            self.root.scale.y,
            self.root.scale.z,
            1.,
            enemy,
            keeper,
            self.yaw,
            self.has("free0-0") as u8 as f64,
        ]);
        for (i, n) in JOINTS.iter().enumerate() {
            let k = 8 + i * 7;
            let b = if i == 19 {
                &self.root
            } else if self.has(n) {
                self.bone(n)
            } else {
                data[k] = f64::NAN;
                continue;
            };
            data[k..k + 3].copy_from_slice(&b.pos.to_array());
            data[k + 3..k + 7].copy_from_slice(&b.q.to_array());
        }
        data
    }
    fn display(&mut self, data: &[f64], full: bool) {
        for (i, n) in JOINTS[..18].iter().enumerate() {
            if !self.has(n) {
                continue;
            }
            let k = 8 + i * 7;
            let b = self.edit(n);
            if i == 0 || i == 2 {
                b.pos = V::from_slice(&data[k..]);
            }
            b.q = Quat::from_slice(&data[k + 3..]);
        }
        if !full {
            return;
        }
        if self.has("mandible") {
            self.edit("mandible").q = Quat::from_rotation_z(data[162]);
        }
        for (i, id) in self.fingers.iter().enumerate() {
            let Some(j) = id else { continue };
            let v = &data[163 + 3 * i..];
            let b = &mut self.bones[*j];
            b.q = if i == 26 {
                Quat::from_rotation_z(v[2])
            } else if (i < 12 && i % 3 == 0) || i >= 24 {
                Quat::from_euler(glam::EulerRot::XYZ, v[0], v[1], v[2])
            } else if i < 12 || i % 3 != 2 {
                Quat::from_rotation_x(v[0])
            } else {
                b.q
            };
        }
    }
    /// Turns the root and the joints from `last` by at most `most` radians.
    /// Returns what is shown now.
    pub fn ease(&mut self, last: &[Quat], most: f64) -> Vec<Quat> {
        let slow = |i: usize, name: &str, q: Quat| {
            // Turns add up along the trunk and along an arm, so they share.
            let most = match name {
                "root" | "hips" | "torso" => most / 3.,
                "arm" | "elbow" | "hand" => most / 2.,
                _ => most,
            };
            match last.get(i) {
                Some(&old) if old.angle_between(q) > most => old.slerp(q, most / old.angle_between(q)),
                _ => q,
            }
        };
        self.root.q = slow(0, "root", self.root.q);
        let mut out = vec![self.root.q];
        for n in &JOINTS[..18] {
            let q = if self.has(n) { slow(out.len(), n, self.bone(n).q) } else { Quat::IDENTITY };
            if self.has(n) {
                self.edit(n).q = q;
            }
            out.push(q);
        }
        out
    }
    pub fn pose(&mut self, p: &MotionPose, c: &[f64], time: f64, tremor: f64) {
        self.yaw = c[2] * self.root.scale.x.signum();
        self.root.q = Quat::from_rotation_y(self.yaw);
        let mut data = self.pack();
        p.apply_stance_js(c, &mut data, time, tremor);
        self.display(&data, true);
    }
    pub fn gait(
        &mut self,
        p: &MotionPose,
        c: &[f64],
        phase: f64,
        run: f64,
        launch: f64,
        fall: f64,
        id: f64,
        tremor: f64,
    ) {
        let mut data = self.pack();
        if self.key == 2 {
            p.wolf_gait_js(c, &mut data, phase, run, launch, fall, id, tremor)
        } else {
            p.road_gait_js(c, &mut data, phase)
        }
        self.display(&data, false);
    }
    pub fn cloth(&mut self, p: &MotionPose, c: &[f64], time: f64, dt: f64) {
        let mut data = self.pack();
        let mut out = vec![0.; self.links.len() * 4];
        let changed = self
            .drape
            .update(p, c, &mut data, &mut out, time, self.root.pos.y, dt);
        self.display(&data, false);
        if !changed {
            return;
        }
        for (&(i, k), v) in self.links.iter().zip(out.chunks_exact(4)) {
            let b = &mut self.bones[i];
            match k {
                4 => b.q = Quat::from_rotation_z(v[0]),
                3 => b.pos = V::from_slice(v),
                _ => b.q = Quat::from_slice(v),
            }
        }
        let z = |q: Quat| q.to_euler(glam::EulerRot::XYZ).2;
        if self.has("lantern") {
            self.edit("lantern").q = Quat::from_rotation_z(-c[17] + z(self.bone("tail").q));
        }
        if self.key == 107 {
            self.edit("offHand").q =
                Quat::from_rotation_z(-2.79 + 2.68 * c[31] + z(self.bone("hair").q) * 0.52);
        }
    }
    pub fn creature(
        &mut self,
        t: f64,
        left: f64,
        attack: bool,
        fall: f64,
        id: f64,
        p: &MotionPose,
        c: &[f64],
    ) {
        let key = self.key;
        if key == 8 {
            self.edit("offHand").q = ["hips", "lumbar", "torso", "offArm", "offElbow"]
                .iter()
                .fold(Quat::IDENTITY, |q, n| q * self.bone(n).q)
                .inverse();
        }
        if !matches!(key, 3 | 9 | 106) {
            return;
        }
        let beat = if key == 3 {
            crate::rig_motion::bat_beat(t, id)
        } else {
            t * if key == 9 { 18. } else { 6. }
        };
        let flap = beat.sin() * (1. - fall);
        let opening = if attack {
            (1. - left / 6.).clamp(0., 1.) * 0.69
        } else {
            0.
        };
        let fold = if key == 106 {
            -0.34 * (t * 18.).cos()
        } else {
            (0.32 * (beat - 1.27).sin() + 0.24 * flap.max(0.)) * (1. - fall)
        };
        for (s, names) in [
            (1., ["arm", "elbow", "hand"]),
            (-1., ["offArm", "offElbow", "offHand"]),
        ] {
            let tuck = if key == 3 {
                ((fall - if s > 0. { 0. } else { 0.18 }) / 0.76).clamp(0., 1.)
            } else {
                0.
            };
            self.edit(names[0]).q =
                Quat::from_rotation_x(s * (if key == 3 { 0.96 } else { 0.72 } * flap - opening))
                    * Quat::from_rotation_y(-s * 1.35 * tuck)
                    * Quat::from_rotation_x(s * 0.55 * tuck);
            self.edit(names[1]).q =
                Quat::from_rotation_x(s * fold) * Quat::from_rotation_y(-s * 1.7 * tuck);
            if key != 106 {
                self.edit(names[2]).q = Quat::from_rotation_x(
                    s * (if key == 3 { 0.61 } else { 0.47 } * (beat - 1.94).sin() * (1. - fall)
                        - 0.31 * opening),
                ) * Quat::from_rotation_y(-s * 1.5 * tuck);
            }
        }
        if key == 3 && fall == 0. {
            let mut data = self.pack();
            p.dive_wings_js(c, &mut data);
            self.display(&data, false);
        }
    }
    pub fn bow(&mut self, w: f64) {
        let bow = ["arm", "elbow", "hand", "weapon"]
            .iter()
            .fold(Quat::IDENTITY, |q, n| q * self.bone(n).q);
        let wrist = (self.matrix("torso").inverse() * self.matrix("weapon"))
            .transform_point3(V::new(-models::enemies::bow_draw() - 0.033, 0., -0.026));
        let origin = self.bone("offArm").pos;
        let (mid, end) = crate::rig::motion_ik(
            origin.to_array(),
            wrist.to_array(),
            [-0.36, 0.12, -0.32],
            self.bone("offElbow").pos.length(),
            self.bone("offHand").pos.length(),
        );
        let elbow = V::from_array(mid);
        let upper = Quat::from_rotation_arc(V::NEG_Y, (elbow - origin).normalize());
        let lower = Quat::from_rotation_arc(V::NEG_Y, (V::from_array(end) - elbow).normalize());
        for (n, q) in [
            ("offArm", upper),
            ("offElbow", upper.inverse() * lower),
            ("offHand", lower.inverse() * bow),
        ] {
            let b = self.edit(n);
            b.q = b.q.slerp(q, w);
        }
    }
}
impl Rig {
    pub fn rebind(&mut self, old: &mut Self) {
        std::mem::swap(&mut self.drape, &mut old.drape);
        let [e, k] = tags(self.key);
        self.drape.rebind(e, k, &self.spec);
    }
}
#[cfg(test)]
impl Rig {
    /// Same joints and solver as the browser rig, without shader uniforms or cloth.
    pub fn offline(key: u32, a: &Asset) -> Self {
        let bones = a.bones.clone();
        let [e, k] = tags(key);
        Self {
            ids: bones.iter().enumerate().map(|(i, b)| (b.name.clone(), i)).collect(),
            bones,
            root: Bone::new("root"),
            uniforms: J::UNDEFINED,
            shader: J::UNDEFINED,
            yaw: 0.,
            key,
            links: vec![],
            drape: Drape::new(e, k, &[]),
            spec: vec![],
            fingers: vec![None; 27],
            sockets: vec![],
            edge: edge(key, a),
        }
    }
}
