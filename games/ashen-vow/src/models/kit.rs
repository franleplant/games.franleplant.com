//! Bind-space assembly. Kernel ids address the animation palette, while
//! finished vertices address the (possibly extended) skeleton directly.
use crate::{rig, sdf};
use std::{collections::HashMap, f64::consts::PI};
use wasm_bindgen::prelude::*;

pub type Point = [f64; 3];
pub type Section = [f64; 5];
pub fn add(a: Point, b: Point) -> Point {
    std::array::from_fn(|i| a[i] + b[i])
}
pub fn sub(a: Point, b: Point) -> Point {
    std::array::from_fn(|i| a[i] - b[i])
}
pub fn scale(a: Point, t: f64) -> Point {
    a.map(|v| v * t)
}
pub fn dot(a: Point, b: Point) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
pub fn cross([x, y, z]: Point, [u, v, w]: Point) -> Point {
    [y * w - z * v, z * u - x * w, x * v - y * u]
}
pub fn length(a: Point) -> f64 {
    dot(a, a).sqrt()
}
pub fn unit(a: Point) -> Point {
    let n = length(a);
    if n == 0. {
        a
    } else {
        scale(a, 1. / n)
    }
}
pub fn rgb(color: u32) -> Point {
    [16, 8, 0].map(|s| ((color >> s) & 255) as f64 / 255.)
}
pub fn f32s(a: Point) -> [f32; 3] {
    a.map(|v| v as f32)
}
pub fn wide(a: [f32; 3]) -> Point {
    a.map(f64::from)
}

/// Animation palette slots shared by the motion, sweep and SDF kernels.
pub mod bone {
    pub const HIPS: u8 = 0;
    pub const LUMBAR: u8 = 1;
    pub const CHEST: u8 = 2;
    pub const NECK: u8 = 3;
    pub const HEAD: u8 = 4;
    pub const THIGH: u8 = 5;
    pub const KNEE: u8 = 6;
    pub const FOOT: u8 = 7;
    pub const OFF_THIGH: u8 = 8;
    pub const OFF_KNEE: u8 = 9;
    pub const OFF_FOOT: u8 = 10;
    pub const ARM: u8 = 11;
    pub const ELBOW: u8 = 12;
    pub const HAND: u8 = 13;
    pub const OFF_ARM: u8 = 14;
    pub const OFF_ELBOW: u8 = 15;
    pub const OFF_HAND: u8 = 16;
    pub const WEAPON: u8 = 17;
    pub const TIP: u8 = 18;
}
pub mod material {
    pub const CLOTH: u8 = 0;
    pub const SKIN: u8 = 1;
    pub const MASK: u8 = 2;
    pub const FUR: u8 = 3;
    pub const HAIR: u8 = 4;
    pub const LACQUER: u8 = 5;
    pub const STEEL: u8 = 6;
    pub const BRASS: u8 = 7;
    pub const HORN: u8 = 8;
    pub const BONE: u8 = 9;
    pub const EMISSIVE: u8 = 10;
    pub const MEMBRANE: u8 = 11;
    pub const LEATHER: u8 = 12;
}
use material::*;

pub struct Joint {
    pub name: String,
    pub parent: i16,
    pub at: Point,
    pub flex: Option<Point>,
    pub fold: Option<u8>,
    pub yaw: f64,
    pub offset: Point,
}
impl Joint {
    /// Rotate the attachment after binding while keeping its contact point fixed.
    pub fn pivot_y(&mut self, yaw: f64, point: Point) {
        let (y, w) = (yaw / 2.).sin_cos();
        let q = [0., y, 0.];
        let t = scale(cross(q, point), 2.);
        self.yaw = yaw;
        self.offset = sub(point, add(add(point, scale(t, w)), cross(q, t)));
    }
}
pub struct Skeleton {
    pub bones: Vec<Joint>,
    pub palette: Vec<u8>,
    pub heroic: bool,
    pub tip: Point,
}
const HEROIC: [u8; 19] = [
    0, 20, 1, 21, 2, 14, 15, 16, 17, 18, 19, 6, 7, 8, 11, 12, 13, 9, 10,
];
impl Skeleton {
    pub fn new(heroic: bool) -> Self {
        let mut r = Self {
            bones: vec![],
            palette: vec![],
            tip: [0.57, 0.025, 0.],
            heroic,
        };
        let mut joint = |name: &str, parent: i16, at: Point| {
            r.joint(name, parent, at);
        };
        joint("hips", -1, [0., 0.47, 0.]);
        joint("torso", if heroic { 20 } else { 0 }, [0., 0.08, 0.]);
        joint("head", if heroic { 21 } else { 1 }, [0.015, 0.224, 0.]);
        joint("hair", 2, [-0.045, if heroic { 0.103 } else { 0.123 }, 0.]);
        joint(
            "scarf",
            if heroic { 21 } else { 1 },
            [-0.036, if heroic { -0.008 } else { 0.201 }, 0.],
        );
        joint("tail", 0, [-0.058, 0.035, 0.]);
        joint("arm", 1, [-0.026, 0.188, 0.092]);
        joint("elbow", 6, [0., -0.155, 0.]);
        joint("hand", 7, [0., -0.15, 0.]);
        joint("weapon", 8, [0.; 3]);
        let h = heroic as i16;
        if heroic {
            joint("tip", 9, [0.57, 0.025, 0.]);
        }
        joint("offArm", 1, [0.026, 0.188, -0.092]);
        joint("offElbow", 10 + h, [0., -0.155, 0.]);
        joint("offHand", 11 + h, [0., -0.15, 0.]);
        joint("thigh", 0, [-0.02, 0., 0.064]);
        joint("knee", 13 + h, [0., -0.22, 0.]);
        joint("foot", 14 + h, [0., -0.18, 0.]);
        joint("offThigh", 0, [0.02, 0., -0.064]);
        joint("offKnee", 16 + h, [0., -0.22, 0.]);
        joint("offFoot", 17 + h, [0., -0.18, 0.]);
        if heroic {
            joint("lumbar", 0, [0.; 3]);
            joint("neck", 1, [0.; 3]);
            r.palette = HEROIC.to_vec();
            r.bind(&rig::bind_points());
        } else {
            r.palette = vec![
                0, 0, 1, 1, 2, 13, 14, 15, 16, 17, 18, 6, 7, 8, 10, 11, 12, 9, 9,
            ];
        }
        r
    }
    pub fn bind(&mut self, points: &[Point]) {
        let palette = HEROIC;
        for (i, &id) in palette.iter().enumerate() {
            let node = &mut self.bones[id as usize];
            node.at = if node.parent < 0 {
                points[i]
            } else {
                sub(
                    points[i],
                    points[palette
                        .iter()
                        .position(|&j| j as i16 == node.parent)
                        .unwrap()],
                )
            };
        }
    }
    pub fn joint(&mut self, name: &str, parent: i16, at: Point) -> u8 {
        let index = u8::try_from(self.bones.len()).unwrap();
        self.bones.push(Joint {
            name: name.into(),
            parent,
            at,
            flex: None,
            fold: None,
            yaw: 0.,
            offset: [0.; 3],
        });
        index
    }
    pub fn register(&mut self, id: u8) -> u8 {
        let key = u8::try_from(self.palette.len()).unwrap();
        self.palette.push(id);
        key
    }
    pub fn world(&self, id: usize) -> Point {
        let b = &self.bones[id];
        if b.parent < 0 {
            b.at
        } else {
            add(self.world(b.parent as usize), b.at)
        }
    }
}

pub struct Profile<'a> {
    pub bone: u8,
    pub color: u32,
    pub material: u8,
    pub sides: usize,
    pub steps: usize,
    pub axis: Point,
    pub gloss: f64,
    pub crease: f64,
    pub thickness: f64,
    pub arc: f64,
    pub pleats: f64,
    pub amplitude: f64,
    pub bevel: f64,
    pub joints: &'a [Point],
}
impl Profile<'_> {
    pub fn new(bone: u8, color: u32, material: u8) -> Self {
        Self {
            bone,
            color,
            material,
            sides: 12,
            steps: 3,
            axis: [0., 0., 1.],
            gloss: match material {
                BRASS => 0.86,
                LACQUER => 0.52,
                _ => 0.18,
            },
            crease: if matches!(material, STEEL | BRASS | LACQUER) {
                32.
            } else {
                46.
            },
            thickness: 0.003,
            arc: PI,
            pleats: 0.,
            amplitude: 0.,
            bevel: 0.,
            joints: &[],
        }
    }
}
pub enum Shape {
    Loft,
    Shell,
    Ribbon,
    Blade,
}
pub fn profile(shape: Shape, p: Profile, sections: &[[f64; 6]]) {
    rig::profile(&p, sections);
    let n = sections.len();
    assert!(match shape {
        Shape::Loft => rig::add_loft(n, p.steps, p.sides),
        Shape::Shell => rig::add_shell(n, p.steps, p.sides),
        Shape::Ribbon => rig::add_ribbon(n, p.steps, p.sides),
        Shape::Blade => rig::add_blade(n, p.steps),
    });
}
pub fn finish() -> Part {
    assert!(rig::finish_mesh() > 0);
    rig::read_part()
}
pub fn sculpt(min: Point, max: Point, grid: [u32; 3]) {
    assert!(sdf::begin_sculpt(&f32s(min), &f32s(max), &grid))
}
pub fn extract() -> Part {
    assert!(sdf::extract_sculpt() > 0);
    rig::read_part()
}

#[derive(Default)]
pub struct Sample {
    pub pos: [f32; 3],
    pub normal: [f32; 3],
    pub color: [f32; 3],
    pub surface: [f32; 3],
    pub joints: [u8; 4],
    pub weights: [f32; 4],
}
#[derive(Default)]
pub struct Part {
    pub vertices: Vec<Sample>,
    pub triangles: Vec<u32>,
    pub contours: Option<Vec<u32>>,
}

// Match Three's Float32 accumulation at split normals and welded ink rims.
fn normals(pos: &[[f32; 3]], tri: &[u32]) -> Vec<[f32; 3]> {
    let mut out = vec![[0.; 3]; pos.len()];
    for face in tri.chunks_exact(3) {
        let [a, b, c] = [0, 1, 2].map(|i| wide(pos[face[i] as usize]));
        let n = cross(sub(c, b), sub(a, b));
        for &i in face {
            let v = &mut out[i as usize];
            *v = f32s(add(wide(*v), n));
        }
    }
    for n in &mut out {
        *n = f32s(unit(wide(*n)));
    }
    out
}
impl Part {
    pub fn compute_normals(&mut self) {
        let p = self.vertices.iter().map(|v| v.pos).collect::<Vec<_>>();
        for (v, n) in self.vertices.iter_mut().zip(normals(&p, &self.triangles)) {
            v.normal = n;
        }
    }
}
#[derive(Clone, Copy, Default)]
struct Vertex {
    pos: [f32; 3],
    normal: [f32; 3],
    dye: [f32; 4],
    cover: f32,
    surface: u8,
    fiber: [f32; 3],
    joints: [u8; 4],
    weights: [u8; 4],
    uv: [f32; 2],
    tuft: f32,
}
#[derive(Default)]
pub struct Geometry {
    has_uv: bool,
    parts: usize,
    vertices: Vec<Vertex>,
    triangles: Vec<u32>,
}
impl Geometry {
    pub fn len(&self) -> usize {
        self.vertices.len()
    }
    pub fn is_empty(&self) -> bool {
        self.vertices.is_empty()
    }
    pub fn set_uv(&mut self, i: usize, uv: [f32; 2]) {
        self.has_uv = true;
        self.vertices[i].uv = uv;
    }
    fn append(&mut self, vertices: Vec<Vertex>, faces: &[u32]) {
        if vertices.is_empty() {
            return;
        }
        self.parts += 1;
        let start = self.len() as u32;
        self.vertices.extend(vertices);
        self.triangles.extend(faces.iter().map(|i| start + i));
    }
    pub fn part(
        &mut self,
        part: Part,
        rig: &Skeleton,
        palette: &[u8],
        outline: bool,
        mantle: bool,
    ) {
        let mut vertices = Vec::with_capacity(part.vertices.len());
        for v in &part.vertices {
            let mut joints = [0; 4];
            let mut weights = [0; 4];
            let mut sum = 0_f64;
            for k in 0..4 {
                let w = v.weights[k] as f64;
                if w == 0. {
                    continue;
                }
                joints[k] = palette[v.joints[k] as usize];
                assert!((joints[k] as usize) < rig.bones.len());
                let before = (sum * 255.).round();
                sum += w;
                weights[k] = ((sum * 255.).round() - before) as u8;
            }
            let [r, g, b] = v.color;
            let [ao, gloss, mat] = v.surface;
            let mut surface = mat as u8;
            if surface == CLOTH {
                let [r, g, b] = v.color.map(|n| (n * 255.).round() as u32);
                let color = (r << 16) | (g << 8) | b;
                let socket = &rig.bones[palette[v.joints[0] as usize] as usize];
                let parent = rig
                    .bones
                    .get(socket.parent as usize)
                    .map(|n| n.name.as_str());
                if color == 0x2b1924
                    && (matches!(
                        socket.name.as_str(),
                        "hand" | "offHand" | "elbow" | "offElbow"
                    ) || matches!(parent, Some("hand" | "offHand")))
                    || matches!(color, 0x191c34 | 0x485070)
                        && matches!(socket.name.as_str(), "foot" | "offFoot")
                {
                    surface = LEATHER;
                }
            }
            vertices.push(Vertex {
                pos: v.pos,
                normal: v.normal,
                dye: [r, g, b, gloss],
                cover: 1. - ao,
                surface,
                joints,
                weights,
                ..Default::default()
            });
        }
        if mantle {
            mantle_shadows(&mut vertices);
        }
        let tri = &part.triangles;
        let mut j = 0;
        while j + 5 < tri.len() {
            let [a, b, c, d] = [0, 1, 2, 5].map(|k| tri[j + k] as usize);
            j += 3;
            if tri[j] != c as u32 || tri[j + 1] != b as u32 {
                continue;
            }
            j += 3;
            if matches!(vertices[a].surface, STEEL | LEATHER | BRASS | HAIR | FUR) {
                for (u, v) in [(a, b), (c, d)] {
                    let axis = f32s(unit(sub(wide(vertices[v].pos), wide(vertices[u].pos))));
                    vertices[u].fiber = axis;
                    vertices[v].fiber = axis;
                }
            }
        }
        if part.contours.is_none() {
            for face in tri.chunks_exact(3) {
                for k in 0..3 {
                    let a = face[k] as usize;
                    let b = face[(k + 1) % 3] as usize;
                    if !matches!(vertices[a].surface, CLOTH | LACQUER) {
                        continue;
                    }
                    let tangent = sub(wide(vertices[b].pos), wide(vertices[a].pos));
                    let span = length(tangent);
                    let n = wide(vertices[a].normal);
                    let other = wide(vertices[b].normal);
                    if !(0.0001..=0.04).contains(&span) || dot(n, other) < -0.2 {
                        continue;
                    }
                    let depth =
                        ((dot(sub(n, other), tangent) / span - 0.23) * 0.82).min(0.68) as f32;
                    for i in [a, b] {
                        vertices[i].cover = vertices[i].cover.max(depth);
                    }
                }
            }
        }
        if !outline {
            self.append(vertices, tri);
            return;
        }
        let contour = part.contours.unwrap_or_else(|| weld(&vertices));
        let mut remap = vec![u32::MAX; vertices.len()];
        let mut hull = vec![];
        let mut faces = vec![];
        for &index in tri.iter().rev() {
            let i = contour[index as usize];
            if i == u32::MAX {
                continue;
            }
            let entry = &mut remap[i as usize];
            if *entry == u32::MAX {
                *entry = hull.len() as u32;
                let v = vertices[i as usize];
                hull.push(Vertex {
                    pos: v.pos,
                    joints: v.joints,
                    weights: v.weights,
                    surface: v.surface,
                    dye: [0., 0., 0., 3.],
                    ..Default::default()
                });
            }
            faces.push(*entry);
        }
        self.append(vertices, tri);
        let p = hull.iter().map(|v| v.pos).collect::<Vec<_>>();
        for (v, n) in hull.iter_mut().zip(normals(&p, &faces)) {
            v.normal = n;
        }
        self.append(hull, &faces);
    }
}

fn weld(vertices: &[Vertex]) -> Vec<u32> {
    let mut map = HashMap::<_, Vec<usize>>::new();
    vertices
        .iter()
        .enumerate()
        .map(|(i, v)| {
            let key = (
                v.pos.map(|n| if n == 0. { 0 } else { n.to_bits() }),
                v.joints[0],
                v.joints[1],
                v.weights[1],
            );
            let group = map.entry(key).or_default();
            if let Some(&j) = group
                .iter()
                .find(|&&j| dot(wide(vertices[j].normal), wide(v.normal)) > -0.8)
            {
                j as u32
            } else {
                group.push(i);
                i as u32
            }
        })
        .collect()
}
fn mantle_shadows(vertices: &mut [Vertex]) {
    let mut peaks = HashMap::new();
    for paint in [false, true] {
        for v in vertices.iter_mut().filter(|v| v.surface == CLOTH) {
            let [r, g, b, _] = v.dye.map(f64::from);
            let value = r + g + b;
            if value == 0. {
                continue;
            }
            let key = (255. * r / value).round() as u32 * 256 + (255. * g / value).round() as u32;
            let peak = peaks.entry(key).or_insert(value);
            if paint {
                let light = value / *peak;
                v.cover = -light as f32;
                for c in &mut v.dye[..3] {
                    *c = (*c as f64 / light) as f32;
                }
            } else {
                *peak = peak.max(value);
            }
        }
    }
}

pub fn flow(keys: &[Section]) -> Vec<Section> {
    let mut out = vec![];
    for (i, &key) in keys.iter().enumerate() {
        out.push(key);
        if i + 1 < keys.len() {
            out.push(std::array::from_fn(|j| {
                (9. * (key[j] + keys[i + 1][j])
                    - keys[i.saturating_sub(1)][j]
                    - keys[(i + 2).min(keys.len() - 1)][j])
                    / 16.
            }));
        }
    }
    out
}

fn legacy_surface(name: &str, color: u32, g: f64) -> u8 {
    let [r, green, b] = [16, 8, 0].map(|s| ((color >> s) & 255) as f64);
    match name {
        _ if g > 1.5 => EMISSIVE,
        "hair" => HAIR,
        "foot" | "offFoot" if g == 0.24 => LEATHER,
        "scarf" if g < 0.47 => CLOTH,
        "elbow" | "offElbow" if b > green * 1.38 && r > green && g < 0.3 => MEMBRANE,
        _ if g >= 0.47 && green > b * 1.35 && r > green * 1.1 => {
            if name == "head" && g < 0.78 {
                HORN
            } else {
                BRASS
            }
        }
        _ if g >= 0.8 => STEEL,
        "head" if r > 210. && green > 190. && g < 0.45 => {
            if matches!(color, 0xfff5e3 | 0xffebca) {
                MASK
            } else {
                BONE
            }
        }
        _ if r > 120. && r > green * 1.55 && r > b * 1.6 && g < 0.31 && g > 0.07 => SKIN,
        _ if g >= 0.32 => LACQUER,
        _ if (0.075..=0.165).contains(&g) && (r > 200. || color == 0x29233a || name == "tail") => {
            FUR
        }
        _ => CLOTH,
    }
}

#[derive(Default)]
pub struct Paint<'a> {
    pub color: u32,
    pub gloss: f64,
    pub ink: bool,
    pub material: Option<u8>,
    pub blend: Option<(u8, &'a [f64])>,
    pub crease: bool,
}
#[derive(Default)]
struct Fragment {
    points: Vec<Point>,
    axes: Vec<Point>,
    vertices: Vec<Vertex>,
    indices: Vec<u32>,
}

#[wasm_bindgen]
pub struct Model {
    pub(crate) rig: Skeleton,
    pub(crate) mesh: Geometry,
    pieces: Vec<Fragment>,
    pub(crate) spirit: bool,
}
impl Model {
    pub fn new(heroic: bool) -> Self {
        Self {
            rig: Skeleton::new(heroic),
            mesh: Geometry::default(),
            pieces: vec![],
            spirit: false,
        }
    }
    pub fn skeleton(&mut self) -> &mut Skeleton {
        &mut self.rig
    }
    pub fn geometry(&mut self) -> &mut Geometry {
        &mut self.mesh
    }
    pub fn append(&mut self, part: Part) {
        self.mesh
            .part(part, &self.rig, &self.rig.palette, true, false);
    }
    fn piece(
        &mut self,
        id: u8,
        paint: Paint,
        points: Vec<Point>,
        indices: Vec<u32>,
        axes: &[Point],
        rings: &[usize],
        sides: usize,
    ) {
        let surface = paint.material.unwrap_or_else(|| {
            legacy_surface(&self.rig.bones[id as usize].name, paint.color, paint.gloss)
        });
        while self.pieces.len() <= id as usize {
            self.pieces.push(Fragment::default());
        }
        let part = &mut self.pieces[id as usize];
        let offset = part.points.len() as u32;
        let [r, g, b] = f32s(rgb(paint.color));
        for (i, &p) in points.iter().enumerate() {
            let ring = rings.get(i / sides).copied().unwrap_or(0);
            let (joint, weights) = paint.blend.unwrap_or((0, &[]));
            let w =
                (255. * weights.get(ring).copied().unwrap_or_default().clamp(0., 1.)).round() as u8;
            part.points.push(p);
            part.axes
                .push(axes.get(ring).copied().unwrap_or([1., 0., 0.]));
            part.vertices.push(Vertex {
                surface,
                dye: [r, g, b, paint.gloss as f32],
                joints: [id, if w > 0 { joint } else { 0 }, 0, 0],
                weights: [255 - w, w, 0, 0],
                uv: [
                    ring as f32 / (axes.len().saturating_sub(1).max(1) as f32),
                    (i % sides) as f32 / sides as f32,
                ],
                ..Default::default()
            });
        }
        part.indices.extend(indices.iter().map(|i| offset + i));
        if !paint.ink {
            return;
        }
        let mut normals = vec![[0.; 3]; points.len()];
        for tri in indices.chunks_exact(3) {
            let [a, b, c] = [0, 1, 2].map(|k| points[tri[k] as usize]);
            let n = cross(sub(b, a), sub(c, a));
            for &i in tri {
                let v = &mut normals[i as usize];
                *v = add(*v, n);
            }
        }
        for (i, &p) in points.iter().enumerate() {
            part.points.push(add(p, scale(unit(normals[i]), 0.0024)));
            part.axes.push([0.; 3]);
            part.vertices.push(Vertex {
                dye: [0.064, 0.04, 0.105, 3.],
                ..part.vertices[offset as usize + i]
            });
        }
        part.indices.extend(
            indices
                .iter()
                .rev()
                .map(|i| offset + points.len() as u32 + i),
        );
    }
    pub fn sweep(&mut self, id: u8, sections: &[Section], sides: usize, mut paint: Paint) {
        paint.ink &= sections.iter().any(|s| s[3] > 0.012);
        let shadow = paint.material == Some(CLOTH) && paint.blend.is_some();
        let muscle = shadow && paint.color == 0x33152a;
        if muscle {
            paint.color = 0x9f292d;
            paint.material = Some(SKIN);
        }
        if shadow && paint.color == 0x802132 {
            paint.material = Some(LEATHER);
        }
        let mut axes = vec![];
        let mut points = vec![];
        let mut tri = vec![];
        let center = |i: usize| {
            let [x, y, z, ..] = sections[i];
            [x, y, z]
        };
        let mut depth = [0., 0., 1.];
        for (i, section) in sections.iter().enumerate() {
            let t = unit(sub(
                center((i + 1).min(sections.len() - 1)),
                center(i.saturating_sub(1)),
            ));
            axes.push(t);
            if dot(depth, t).abs() > 0.998 {
                depth = if t[1].abs() < 0.9 {
                    [0., 1., 0.]
                } else {
                    [0., 0., 1.]
                };
            }
            let radial = unit(cross(depth, t));
            depth = cross(t, radial);
            let a = (section[3] * if muscle { 0.42 } else { 1. }).max(0.0001);
            let h = if section[4].is_nan() {
                a
            } else {
                section[4].max(0.0001)
            };
            for j in 0..sides {
                let angle = 2. * PI * j as f64 / sides as f64;
                points.push(add(
                    add(center(i), scale(radial, a * angle.cos())),
                    scale(depth, h * angle.sin()),
                ));
                if i > 0 {
                    let l = (i - 1) * sides + j;
                    let r = (i - 1) * sides + (j + 1) % sides;
                    tri.extend([l, r, r + sides, l, r + sides, l + sides]);
                }
            }
        }
        let mut rings = (0..sections.len()).collect::<Vec<_>>();
        let mut start = 0;
        let mut end = (sections.len() - 1) * sides;
        if paint.crease {
            start = points.len();
            points.extend_from_within(..sides);
            points.extend_from_within(end..start);
            end = start + sides;
            rings.extend([0, sections.len() - 1]);
        }
        for j in 1..sides - 1 {
            tri.extend([start, start + j + 1, start + j, end, end + j, end + j + 1]);
        }
        self.piece(
            id,
            paint,
            points,
            tri.into_iter().map(|i| i as u32).collect(),
            &axes,
            &rings,
            sides,
        );
    }
    pub fn orb(&mut self, id: u8, [x, y, z]: Point, [rx, ry, rz]: Point, paint: Paint) {
        let sections: [Section; 7] = std::array::from_fn(|i| {
            let a = i as f64 * PI / 6.;
            [x, y - ry * a.cos(), z, rx * a.sin(), rz * a.sin()]
        });
        self.sweep(id, &sections, 10, paint)
    }
    pub fn plate(
        &mut self,
        id: u8,
        mut path: Vec<Point>,
        thickness: f64,
        bevel: f64,
        paint: Paint,
    ) {
        let n = path.len();
        if (0..n)
            .map(|i| cross(path[i], path[(i + 1) % n])[2])
            .sum::<f64>()
            < 0.
        {
            path.reverse();
        }
        let mut points = path.clone();
        let mut tri = vec![];
        let mut walls = |front: usize, back: usize| {
            for i in 0..n {
                let j = (i + 1) % n;
                tri.extend([
                    front + i,
                    back + i,
                    back + j,
                    front + i,
                    back + j,
                    front + j,
                ]);
            }
        };
        if bevel > 0. {
            let center = scale(path.iter().copied().fold([0.; 3], add), 1. / n as f64);
            for p in &mut points {
                let d = sub(center, *p);
                *p = add(*p, scale(d, (bevel / length(d).max(0.0001)).min(0.45)));
            }
            let lip = (thickness / 2.).min(bevel);
            points.extend(path.iter().map(|&p| sub(p, [0., 0., lip])));
            points.extend_from_within(n..);
            walls(0, n);
        }
        let back = points.len();
        points.extend(path.iter().map(|&p| sub(p, [0., 0., thickness])));
        walls(back - n, back);
        for i in 1..n - 1 {
            tri.extend([0, i, i + 1, back, back + i + 1, back + i]);
        }
        self.piece(
            id,
            paint,
            points,
            tri.into_iter().map(|i| i as u32).collect(),
            &[],
            &[],
            1,
        );
    }
    pub fn assemble(&mut self, matrices: &[f64]) {
        let mut points = vec![];
        let mut vertices = vec![];
        let mut faces = vec![];
        for (id, part) in self.pieces.drain(..).enumerate() {
            let offset = vertices.len() as u32;
            faces.extend(part.indices.into_iter().map(|i| offset + i));
            let transform = |p: Point, w: f64| {
                if matrices.is_empty() {
                    return if w == 0. {
                        p
                    } else {
                        add(p, self.rig.world(id))
                    };
                }
                let m = &matrices[id * 16..];
                std::array::from_fn(|k| {
                    m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k] * w
                })
            };
            for ((mut v, p), axis) in part.vertices.into_iter().zip(part.points).zip(part.axes) {
                let pos = transform(p, 1.);
                points.push(pos);
                v.pos = f32s(pos);
                v.fiber = f32s(unit(transform(axis, 0.)));
                vertices.push(v);
            }
        }
        let p = vertices.iter().map(|v| v.pos).collect::<Vec<_>>();
        for (v, n) in vertices.iter_mut().zip(normals(&p, &faces)) {
            v.normal = n;
        }
        occlude(&points, &mut vertices);
        self.mesh.append(vertices, &faces);
    }
    pub fn stations(&mut self, arc: &[f64]) {
        let mut values = arc.iter();
        for v in &mut self.mesh.vertices {
            if v.dye[3] > 3.5 {
                v.tuft = *values.next().unwrap() as f32;
            }
        }
        assert!(values.next().is_none());
    }
}

// Four short horizon queries pick out seams, hems and interlocking plates.
fn occlude(points: &[Point], vertices: &mut [Vertex]) {
    let mut cells = vec![0; points.len()];
    for (a, b, c, dir) in [(0, 2, 1, 1.), (0, 1, 2, 1.), (2, 1, 0, 1.), (2, 1, 0, -1.)] {
        let mut raster = vec![-10_f32; 72 * 72];
        for (p, cell) in points.iter().zip(&mut cells) {
            let x = (p[a] * 42. + 36.).floor() as usize;
            let y = ((p[b] - if b == 1 { 0.5 } else { 0. }) * 42. + 36.).floor() as usize;
            *cell = 0;
            if (1..71).contains(&x) && (1..71).contains(&y) {
                *cell = x + 72 * y;
                raster[*cell] = raster[*cell].max((p[c] * dir) as f32);
            }
        }
        for ((v, p), &j) in vertices.iter_mut().zip(points).zip(&cells) {
            if j == 0 {
                continue;
            }
            let gap = [j, j + 1, j - 1, j + 72, j - 72]
                .into_iter()
                .map(|i| raster[i])
                .fold(-10., f32::max) as f64
                - p[c] * dir;
            if gap > 0.016 {
                v.cover = (v.cover as f64 + (gap * 0.93).min(0.11)) as f32;
            }
        }
    }
}

// Cloth shares normals across a row. Plate strips split vertices at ridges.
// Row coordinates use the same thousandths as Profile control points.
#[derive(Clone)]
pub struct Row {
    pub bone: u8,
    pub next: u8,
    pub points: Vec<Point>,
    pub weights: Vec<f64>,
}
impl Row {
    pub fn new(bone: u8, points: impl Into<Vec<Point>>) -> Self {
        let points = points.into();
        Self {
            bone,
            next: bone,
            weights: vec![0.; points.len()],
            points,
        }
    }
    pub fn blend(mut self, next: u8, weight: impl Fn(Point) -> f64) -> Self {
        self.next = next;
        self.weights = self.points.iter().copied().map(weight).collect();
        self
    }
    pub fn band(&self, a: usize, b: usize) -> Self {
        Self {
            points: self.points[a..=b].to_vec(),
            weights: self.weights[a..=b].to_vec(),
            ..*self
        }
    }
}
#[derive(Default)]
pub struct Panels(pub Part);
impl Panels {
    fn point(&mut self, r: &Row, k: usize, color: u32, value: f64, gloss: f32, mat: u8) {
        let w = r.weights[k];
        self.0.vertices.push(Sample {
            pos: f32s(r.points[k].map(|v| v / 1000.)),
            color: f32s(scale(rgb(color), value)),
            surface: [1., gloss, mat as f32],
            joints: [r.bone, r.next, 0, 0],
            weights: [(1. - w) as f32, w as f32, 0., 0.],
            ..Default::default()
        });
    }
    pub fn strip(&mut self, mats: &[u8], colors: &[u32], rows: &[Row], side: f64) {
        for j in 0..rows[0].points.len() - 1 {
            let mat = mats[j % mats.len()];
            let color = colors[j % colors.len()];
            let gloss = match mat {
                BRASS => 0.87,
                STEEL => 0.98,
                LACQUER => 0.54,
                MASK => 0.32,
                _ => 0.14,
            };
            for (i, row) in rows.iter().enumerate() {
                let a = self.0.vertices.len() as u32;
                let apex = i == rows.len() - 1 && row.points[j] == row.points[j + 1];
                self.point(row, j, color, 1., gloss, mat);
                if !apex {
                    self.point(row, j + 1, color, 1., gloss, mat);
                }
                if i == 0 {
                    continue;
                }
                let tri = &mut self.0.triangles;
                if apex {
                    tri.extend(if side > 0. {
                        [a - 2, a - 1, a]
                    } else {
                        [a - 2, a, a - 1]
                    });
                } else if side > 0. {
                    tri.extend([a - 1, a + 1, a - 2, a - 2, a + 1, a]);
                } else if mat == CLOTH {
                    tri.extend([a - 2, a, a + 1, a + 1, a - 1, a - 2]);
                } else {
                    tri.extend([a - 2, a, a - 1, a - 1, a, a + 1]);
                }
            }
        }
    }
    pub fn cloth(
        &mut self,
        rows: &[Row],
        side: f64,
        colors: &[u32],
        shade: impl Fn(f64, f64, usize) -> f64,
    ) {
        let n = colors.len() as u32;
        for (i, row) in rows.iter().enumerate() {
            for (j, &color) in colors.iter().enumerate() {
                let [x, y, _] = row.points[j];
                let a = self.0.vertices.len() as u32;
                let b = a + 1;
                self.point(row, j, color, shade(y, x, j), 0.18, CLOTH);
                if i > 0 && j + 1 < colors.len() {
                    self.0.triangles.extend(if side > 0. {
                        [a - n, b - n, a, b - n, b, a]
                    } else {
                        [a - n, a, b - n, b - n, a, b]
                    });
                }
            }
        }
    }
    pub fn finish(mut self) -> Part {
        self.0.compute_normals();
        self.0
    }
}
pub fn sections<const N: usize>(keys: &[[f64; N]], steps: usize) -> Vec<[f64; N]> {
    let mut rows = vec![];
    for i in 0..keys.len() - 1 {
        for k in 0..steps {
            let t = k as f64 / steps as f64;
            rows.push(std::array::from_fn(|j| {
                let a = keys[i][j];
                let b = keys[i + 1][j];
                let m = (b - keys[i.saturating_sub(1)][j]) / 2.;
                let n = (keys[(i + 2).min(keys.len() - 1)][j] - a) / 2.;
                a + t * (m + t * (3. * (b - a) - 2. * m - n + t * (2. * (a - b) + m + n)))
            }));
        }
    }
    rows.push(*keys.last().unwrap());
    rows
}
pub const VERTEX: &str = r#"
      #include <skinning_pars_vertex>
      attribute vec4 dye;
      attribute float surfaceId;
      uniform vec3 keyDir;
      flat varying float surface;
      attribute vec3 fiber;
      centroid varying vec3 strand;
      uniform float pixel;
      uniform vec2 scarfPull;
      uniform float clock;
      attribute float cover;
      centroid varying vec4 tone;
      centroid varying vec3 N;
      varying vec3 point;
      varying vec2 stage;
      centroid varying float cavity;
      mat4 actorBone(float id){
        // Cancel the stage scale and left-facing reflection before testing
        // rigidity. Both are restored by modelViewMatrix after deformation.
        return bindMatrixInverse*getBoneMatrix(id)*bindMatrix;
      }
      bool rigid(mat3 m){
        mat3 d=transpose(m)*m-mat3(1.);
        return dot(d[0],d[0])+dot(d[1],d[1])+dot(d[2],d[2])<1.e-6
            && determinant(m)>0.;
      }
      vec4 rotationOf(mat3 m){
        // Choose a large component even at half turns.
        float x=m[0].x,y=m[1].y,z=m[2].z;
        vec3 s=vec3(m[1].z-m[2].y,m[2].x-m[0].z,m[0].y-m[1].x);
        if(x+y+z>0.)return normalize(vec4(s,1.+x+y+z));
        float xy=m[0].y+m[1].x,xz=m[0].z+m[2].x,yz=m[1].z+m[2].y;
        if(x>y&&x>z)return normalize(vec4(1.+x-y-z,xy,xz,s.x));
        if(y>z)return normalize(vec4(xy,1.-x+y-z,yz,s.y));
        return normalize(vec4(xz,yz,1.-x-y+z,s.z));
      }
      vec4 dual(vec3 t,vec4 q){
        return vec4(q.w*t+cross(t,q.xyz),-dot(t,q.xyz));
      }
      void blendBone(mat4 m,float weight,vec4 reference,inout vec4 q,inout vec4 d){
        vec4 s=rotationOf(mat3(m));
        float w=dot(reference,s)<0.?-weight:weight;
        q+=s*w;
        d+=dual(m[3].xyz,s)*w;
      }
      mat4 deform(){
        mat4 a=actorBone(skinIndex.x);
        if(skinWeight.y+skinWeight.z+skinWeight.w==0.)return a;
        mat4 b=actorBone(skinIndex.y);
        if(skinWeight.y==1.)return b;
        // Keep rigid three- and four-way sculpt blends on the same dual
        // quaternion path as the CPU. Affine animation retains its scale.
        mat4 c=mat4(1.),e=mat4(1.);
        if(skinWeight.z>0.)c=actorBone(skinIndex.z);
        if(skinWeight.w>0.)e=actorBone(skinIndex.w);
        if(!rigid(mat3(a)) || !rigid(mat3(b))
          || (skinWeight.z>0. && !rigid(mat3(c))) || (skinWeight.w>0. && !rigid(mat3(e)))){
          mat4 m=a*skinWeight.x+b*skinWeight.y;
          m+=c*skinWeight.z+e*skinWeight.w;
          return m;
        }
        vec4 r=rotationOf(mat3(a));
        vec4 q=r*skinWeight.x,d=dual(a[3].xyz,r)*skinWeight.x;
        blendBone(b,skinWeight.y,r,q,d);
        if(skinWeight.z>0.)blendBone(c,skinWeight.z,r,q,d);
        if(skinWeight.w>0.)blendBone(e,skinWeight.w,r,q,d);
        float inv=inversesqrt(dot(q,q));
        q*=inv;
        vec3 t=(q.w*d.xyz-d.w*q.xyz+cross(q.xyz,d.xyz))*inv;
        mat3 k=mat3(0.,q.z,-q.y,-q.z,0.,q.x,q.y,-q.x,0.);
        mat4 m=mat4(mat3(1.)+2.*k*(q.w*mat3(1.)+k));
        m[3].xyz=t;
        return m;
      }
      void main(){
        surface=surfaceId;
        mat4 skin=deform();
        vec3 posed=position;
        vec4 loose=vec4(equal(skinIndex,vec4(HAIR_INDEX.)))+vec4(equal(skinIndex,vec4(TAIL_INDEX.)));
        float wind=dot(loose,skinWeight);
        if(wind>0.){
          // Waves grow away from the anchor. Neighboring strands oscillate
          // out of phase, while their extruded contours travel with them.
          float w=max(0.,-position.x-.076)*wind;
          float phase=position.x*12.+position.z*8.+clock*12.;
          posed.y+=sin(phase)*w*.082;
          posed.z+=cos(phase*1.11)*w*.073;
        }
        if(dye.w>3.9){
          float t=clock*19.+position.x*31.;
          float heat=max(position.y-.478,0.);
          posed.y+=heat*sin(t)*.39;
          posed.x+=heat*cos(t*1.44)*.16;
        }
        vec4 eye=modelViewMatrix*skin*vec4(posed,1.);
        // The hero's two streamers trail the cut. Pin the cowl and apply
        // identical displacement to both sides of the silk and its hull.
        if(surface==MAT_cloth && position.y>.61)
          eye.xy+=scarfPull*smoothstep(.15,.52,-position.x);
        mat3 basis=mat3(skin);
        mat3 poseNormal=abs(determinant(basis))>.00001 ? transpose(inverse(basis)) : basis;
        N=normalMatrix*poseNormal*normal;
        strand=mat3(modelViewMatrix)*basis*fiber;
        // Hull triangles have reversed winding. Press harder on the shadow
        // edge and keep the line legible on distant faces and small screens.
        if(dye.w==3.){
          vec2 outward=-N.xy/max(length(N),.0001);
          float size=length(modelViewMatrix[0].xyz);
          float width=clamp(.0051*size,pixel*1.04,pixel*2.75);
          float lit=smoothstep(-.36,.51,dot(outward,keyDir.xy));
          float pressure=mix(1.24,.63,lit)*(1.-.12*outward.y);
          if(surface==MAT_skin || surface==MAT_bone)pressure*=.83;
          if(surface==MAT_membrane || surface==MAT_brass || surface==MAT_hair || surface==MAT_mask)pressure*=.76;
          // Legacy hulls already include a physical offset.
          float offset=dye.r>0. ? .0024*size : 0.;
          eye.xy+=outward*(width*pressure-offset);
          // With an orthographic camera depth never changes line width.
          // Put soft contours behind the full thickness of the body so
          // overlapping muscles and folded fabric mask each other's hulls.
          bool soft=surface==MAT_skin || surface==MAT_cloth || surface==MAT_membrane;
          // Recess the hull enough to let the cavity stroke describe
          // interior plate boundaries without doubling the silhouette.
          eye.z-=max((soft ? .58 : .024)*size,width*1.7);
        }
        gl_Position=projectionMatrix*eye;
        stage=eye.xy;
        tone=dye;
        if(tone.a>3.9)tone.a-=4.;
        point=position;
        cavity=cover;
      }
    "#;
pub const FRAGMENT: &str = r#"
      flat varying float surface;
      uniform float flash,dissolve,frost,fracture,split;
      uniform vec3 sky,sun,embers,keyDir,paving;
      uniform float bloodRim;
      uniform vec3 skinRim;
      centroid varying vec3 strand;
      uniform vec3 lampA,lightA,lampB,lightB;
      float salt(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      centroid varying vec4 tone;
      centroid varying vec3 N;
      varying vec3 point;
      varying vec2 stage;
      centroid varying float cavity;
      // Limit the transition to a pixel, retaining a solid interior even
      // when the normals swing rapidly around a small knuckle or bevel.
      float band(float x,float edge,float feather){
        float w=clamp(.44*fwidth(x),feather,.065);
        return smoothstep(edge-w,edge+w,x);
      }
      // Each light's XY and the fragment are in the same camera plane.
      // Z stores the inverse squared falloff radius in hero heights.
      vec3 illuminate(vec3 lamp,vec3 color,vec3 n,float polish){
        vec2 d=lamp.xy-stage;
        float w=max(0.,1.-dot(d,d)*lamp.z);
        vec3 beam=normalize(vec3(d,.225));
        float facing=max(0.,dot(n,beam));
        float spec=dot(n,normalize(beam+vec3(0.,0.,1.)));
        // The same pool painted on the stones returns light to the lower
        // planes of a sleeve, jaw or blade, even when facing away.
        float pool=max(0.,1.-(d.x*d.x+lamp.y*lamp.y+stage.y*stage.y)*lamp.z);
        float bounce=pool*pool*(.025+.11*band(-n.y,.39,.004));
        float direct=w*w*(.04+.24*band(facing,.32,.006)+.16*band(facing,.79,.006)
                         +polish*.38*band(spec,.972,.002));
        return color*(direct+bounce*paving);
      }
      // Suppress secondary glints when the projected surface is too small.
      float detail(vec2 p){
        vec2 span=fwidth(p);
        return 1.-smoothstep(.32,.86,max(span.x,span.y));
      }
      void main(){
        vec3 n=N/max(length(N),.0001);
        vec3 soot=vec3(.032,.019,.061);
        float back=smoothstep(-.41,.62,dot(n.xy,keyDir.xy));
        float scaleDetail=detail(point.xy*32.);
        if(tone.a>2.5 && dissolve<=0. && split<=0.){
          vec3 line=soot+vec3(.031,.017,.028)*back;
          gl_FragColor=vec4(pow(line,vec3(2.2)),1.);
          #include <colorspace_fragment>
          return;
        }
        vec3 T=strand/max(length(strand),.0001);
        vec3 base=tone.rgb;
        float cloth=float(surface==MAT_cloth), skin=float(surface==MAT_skin);
        float leather=float(surface==MAT_leather);
        float coat=float(surface==MAT_lacquer), mask=float(surface==MAT_mask);
        float hair=float(surface==MAT_hair), fur=float(surface==MAT_fur);
        float horn=float(surface==MAT_horn), bone=float(surface==MAT_bone);
        float brass=float(surface==MAT_brass), steel=float(surface==MAT_steel);
        float web=float(surface==MAT_membrane), metal=brass+steel;
        float pile=hair+fur;
        // Only the porcelain mask has a hard rouge boundary. Skin
        // pigments, including painted markings, come straight from the mesh.
        float porcelain=band(base.g,.49,.016);
        float rouge=mask*smoothstep(.63,.84,base.r);
        base=mix(base,mix(vec3(.89,.1,.095),vec3(1.,.951,.863),porcelain),rouge);
        // Separate the dark coat, guard hairs and pale muzzle without
        // tinting the tips. Retain the original chroma within each group.
        float value=dot(base,vec3(.25,.6,.15));
        float pelt=.24+.19*band(value,.335,.009)+.35*band(value,.62,.009);
        base=max(vec3(0.),base+fur*clamp(pelt-value,-.12,.12)*.82);
        base=mix(base,vec3(.83,.605,.323),brass*.48);
        base=mix(base,vec3(.82,.635,.429),horn*.68+bone*.18);
        float red=smoothstep(.21,.61,base.r-max(base.g,base.b));
        float matte=skin+cloth;
        float nl=dot(n,keyDir);
        float nv=clamp(abs(n.z),0.,1.);
        float grazing=1.-nv;
        float rim=band(grazing,.72,.004);
        // Broad shadows on fabric and flesh. Deep contact can move a
        // plane into shadow without multiplying dark patches into the dye.
        float depth=max(cavity,0.);
        // Negative cover is the cape's authored light mask. Only the
        // darkest returns receive contact ink.
        if (cloth>0. && cavity<0.) depth=1.-smoothstep(.35,.64,-cavity);
        float recess=mix(smoothstep(.24,.58,depth),smoothstep(.49,.82,depth),skin);
        float contact=smoothstep(.10,.55,depth);
        float brow=smoothstep(.82,.94,point.y);
        float diffuse=nl+.08*pile+.19*web-.31*recess
                     +skin*(.06+.08*brow)+mask*.09*brow;
        // Give the broad painted planes precedence over individual pleats.
        if (cloth>0. && cavity<0.) diffuse=.21*nl+1.9*(-cavity-.61);
        float splitLight=.16+.085*skin-.10*mask+.04*coat+.11*cloth;
        float day=band(diffuse,splitLight,.003);
        // Red light travels just into the unlit side of flesh. Keep this
        // interval in light space so the edge follows the moving key.
        float shade=band(diffuse,splitLight-.025*(horn+bone)-.093*skin,.003);
        float terminator=max(0.,shade-day);
        float peak=band(diffuse,.79,.004);
        float ao=1.-(.31-.14*mask)*recess*(1.-matte);
        ao*=1.-contact*(.59*coat+.41*brass+.32*leather+.12*skin);
        ao*=1.-cloth*.47*band(depth,.38,.015);
        vec3 cool=mix(vec3(.72,.76,.9),sky,.63);
        vec3 key=mix(vec3(1.,.968,.934),sun,.21);
        vec3 umbra=mix(vec3(.34,.31,.56),vec3(.49,.245,.44),red);
        umbra=mix(umbra,vec3(.52,.485,.68),mask);
        umbra=mix(umbra,vec3(.39,.45,.65),cloth);
        umbra=mix(umbra,vec3(.14,.14,.26),coat);
        umbra=mix(umbra,vec3(.55,.365,.46),leather);
        umbra=mix(umbra,vec3(.59,.39,.53),skin);
        vec3 hot=mix(vec3(.83,.39,.38),vec3(1.,.67,.345),horn);
        hot=mix(hot,vec3(1.03,.36,.26),skin);
        vec3 ramp=umbra*(1.-shade)+hot*terminator+key*day;
        ramp+=cloth*day*vec3(.048,.021,.0);
        // Diffuse dyed fibers scatter sky light at grazing angles.
        // No half-vector or direct specular term on fabric or flesh.
        vec3 velvet=mix(cool,base,.36)*smoothstep(.68,.96,grazing)*(.045+.082*back);
        vec3 scatter=vec3(.155,.061,.009)*terminator*(1.-recess)
                     +.041*paving*base*(1.-day);
        // Silver hair keeps a violet half-tone even under the warm sun.
        float silver=hair*smoothstep(.53,.92,base.b);
        ramp=mix(ramp,ramp*vec3(.81,.79,.84)+vec3(.05,.023,.041),silver);
        // The road is at eye-space y=0. Its soft return reaches upright
        // hems near the ground and favors downward bevels higher up.
        float low=1.-smoothstep(.02,.91,stage.y);
        float road=(.028*low+(.087+.087*low)*band(-n.y,.43,.005))*(1.-.64*day);
        float skyView=.31+.59*band(n.y,.27,.006);
        vec3 ink=(base*ramp+cloth*velvet+skin*scatter)*ao;
        ink+=(1.-matte)*ao*(cool*skyView*(.019+.021*(1.-day))
                        +paving*road*(.32+.53*metal+.11*base));
        ink+=vec3(.037,.023,.043)*(1.-ao);
        vec3 H=normalize(keyDir+vec3(0.,0.,1.));
        float nh=max(0.,dot(n,H));
        vec3 along=T-n*dot(T,n);
        float ht=dot(H,along)/max(length(along),.001);
        // Brushed steel stretches a reflection along the transported
        // grinding direction. The reflected horizon has a near-black
        // trough immediately beneath its bright lip.
        // The narrow axis is perpendicular to the grinding marks.
        float crossGrain=max(0.,1.-nh*nh-ht*ht);
        float spec=(1.-band(crossGrain+.055*ht*ht,.042-.023*clamp(tone.a,0.,1.),.002))
                   *band(nh,.62,.006);
        float horizon=2.*nv*n.y;
        float fresnel=.16*band(grazing,.55,.005)+.58*rim;
        float skyBand=band(horizon,.22,.004);
        float trough=band(horizon,-.19,.005)*(1.-band(horizon,.098,.004));
        float streak=(1.-band(abs(horizon-.143),.044,.003))*scaleDetail;
        vec3 silverBlue=vec3(.72,.89,1.);
        // Preserve the authored pale temper line through a turn. Leave
        // a value step below the white hot ha, even on the sunward face.
        float temper=steel*smoothstep(.77,.91,value);
        ink*=1.-steel*(.34-.22*skyBand+.47*trough);
        ink+=ao*steel*silverBlue*(.53*spec+.12*skyBand+.39*fresnel+streak*.46);
        ink=mix(ink,clamp(ink,vec3(.71,.83,.93)*ao,vec3(.87,.94,1.)),temper);
        // Hard enamel and gilt share a crisp white core, with distinct
        // reflected colors. Leather has a broad, low-value wax bloom.
        float glaze=.074*band(nh,.959,.003)+.21*band(nh,.988,.001);
        float edgeLight=band(grazing,.68,.006)*(.27+.73*back);
        float core=band(nh,.985,.002);
        ink+=ao*brass*(vec3(1.,.68,.22)*(.36*edgeLight+.13*skyBand)
                      +vec3(1.,.93,.68)*(.56*core+.21*band(nh,.942,.003)));
        float wax=smoothstep(.61,.98,nh)*(1.-.72*abs(ht));
        ink+=ao*leather*(vec3(.135,.09,.067)*wax+.072*cool*rim*(.4+.6*back));
        float arc=abs(horizon-.58+.38*n.x*n.x);
        float stripe=(1.-band(arc,.026,.003))*band(nh,.76,.006);
        float glint=(1.-band(abs(nv-.235),.065,.004))*band(back,.56,.016);
        float polishLine=max(glint,max(.76*stripe,.62*band(nh,.996,.001)));
        ink*=1.-coat*(.19+.29*(1.-day));
        ink+=coat*ao*(vec3(.92,.96,1.)*polishLine+.13*cool*edgeLight);
        float pearl=band(grazing,.53,.006)*(1.-band(grazing,.91,.005));
        ink+=ao*(mask*(key*glaze+cool*(.057*fresnel+.133*pearl*(.51+.49*back)))
               +(horn+bone)*cool*(.066*peak+.072*fresnel));
        float sheen=1.-band(abs(dot(H,T)-.13),.118,.006);
        // One curved ribbon of light across neighboring locks. The strand
        // tangent only breaks its lower edge, so the band moves as a group.
        float lock=point.y-.974+.43*point.z*point.z-.105*point.x;
        float ribbon=1.-band(abs(lock),.016,.003);
        float accent=(1.-band(abs(lock+.037),.004,.002))*scaleDetail*sheen;
        ink+=ao*(hair*mix(cool,key,.45)*((.18+.04*sheen)*ribbon+.12*accent)*(.32+.68*shade)
                +fur*key*sheen*(.058+.023*day)
                +pile*sun*back*rim*.093);
        ink+=mix(vec3(.048,.023,.078),vec3(.025,.019,.047),matte)*(1.-shade)*ao;
        // Warm transmission through the thin span between wing fingers.
        // Keep it opaque in the depth buffer for overlapping wings.
        float through=smoothstep(.54,.96,1.-depth)*(.32+.68*max(0.,-nl));
        ink+=web*(vec3(.032,.012,.045)+vec3(.42,.115,.064)*through);
        ink+=ao*sun*rim*back*.16*(1.-matte-coat-metal);
        // A cold graphic rim separates red road demons from the leaves.
        ink+=skin*band(grazing,.61,.008)*skinRim*(.48+.52*back);
        float polish=metal+.56*coat+.32*mask+.08*leather;
        vec3 spell=illuminate(lampA,lightA,n,polish)+illuminate(lampB,lightB,n,polish);
        ink+=spell*ao*mix(.59+rim*.37,.19,matte);
        // Crimson in the forged facets leaves the emissive cutting edge white.
        ink=mix(ink,vec3(.98,.065,.12),bloodRim*steel*.42);
        ink+=bloodRim*vec3(1.,.076,.115)*(.48*rim*(1.-matte)+.19*steel*peak+.14*coat*fresnel);
        // Threshold the signed cavity bake independently of light, texture
        // and pose. Screen derivatives only control antialiasing and width.
        float crease=band(depth,.82-.18*(coat+metal),.009);
        // Soft surfaces use the silhouette hull. Grazing normals inside a
        // bent limb or a pleat must never turn into black strokes.
        float foldInk=crease*(.87-.44*pile-.12*mask-.38*cloth-.87*skin);
        float contour=clamp(fwidth(nv)*mix(.77,.42,back),.014,.125);
        float line=(1.-smoothstep(.18*contour,1.22*contour,nv))*(.82-.25*mask-.18*metal)*(1.-matte);
        // Road creatures omit the expanded silhouette mesh.
        float roadLine=ROAD_LINE*(1.-smoothstep(.012,clamp(1.7*contour,.074,.21),nv))*(.72-.33*back);
        ink=mix(ink,soot,max(roadLine,max(line,foldInk)));
        if(surface==MAT_emissive)ink=tone.rgb+.09*sun;
        if(tone.a>2.5){
          ink=soot+vec3(.031,.017,.028)*back;
        }else{
          ink=mix(ink,vec3(.34,.82,1.),frost*(.14+.54*rim));
          ink=mix(ink,vec3(1.,.92,.79),flash*(.38+.36*rim));
          ink+=flash*(.11+rim*.41)*mix(key,embers,.46);
        }
        if(dissolve>0. || split>0.){
          vec2 loc=point.xy-vec2(0.,.48);
          float cut=loc.y+loc.x*fracture;
          // Break the moving armor along an elemental cleave. A coarse
          // fractured mosaic lets the hot edges crumble into smaller chips.
          vec2 q=mat2(14.,-7.,3.,15.)*loc;
          float chip=salt(vec3(floor(q),step(1.,fract(q.x)+fract(q.y))));
          float jagged=chip*.049+salt(floor(point*210.))*.013;
          float heat=abs(cut)+jagged-dissolve*(.89+abs(fracture)*.62);
          if(heat<0.)discard;
          float fire=max(split,dissolve);
          ink+=embers*fire*(.93-smoothstep(.05,.27,heat))*.66;
          ink=mix(ink,embers*1.17+.09,fire*(1.-smoothstep(.037,.091,heat)));
          ink+=vec3(.86,.83,.77)*fire*(1.-smoothstep(.028,.047,heat));
        }
        gl_FragColor=vec4(pow(max(ink,vec3(0.)),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }
    "#;
// Transfer owned, planar attributes. JS can keep these arrays after freeing
// the builder, including across subsequent WebAssembly memory growth.
#[wasm_bindgen]
impl Model {
    pub fn is_spirit(&self) -> bool {
        self.spirit
    }
    pub fn wide_indices(&self) -> bool {
        self.mesh.len() >= 65536 || self.mesh.parts == 1 && !self.spirit
    }
    // Child insertion order affects traversal of the pending keeper surfaces.
    // The palette order remains stable regardless of the hierarchy.
    pub fn hierarchy(&self) -> Vec<u8> {
        let mut order = (0..self.rig.bones.len())
            .map(|v| v as u8)
            .collect::<Vec<_>>();
        if self.rig.heroic {
            order[..22].copy_from_slice(&[
                0, 20, 1, 21, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
            ]);
        }
        if self.spirit {
            order[3..10].copy_from_slice(&[9, 4, 3, 5, 6, 7, 8]);
        }
        order
    }
    pub fn names(&self) -> String {
        self.rig
            .bones
            .iter()
            .map(|b| b.name.as_str())
            .collect::<Vec<_>>()
            .join("\n")
    }
    pub fn tip(&self) -> Vec<f64> {
        self.rig.tip.to_vec()
    }
    pub fn palette(&self) -> Vec<u8> {
        self.rig.palette.clone()
    }
    // Each control has 12 doubles: parent, bind XYZ, flex XYZ, fold target,
    // post-bind yaw and post-bind translation XYZ.
    pub fn controls(&self) -> Vec<f64> {
        let mut controls = vec![];
        for b in &self.rig.bones {
            controls.push(b.parent as f64);
            controls.extend(b.at);
            controls.extend(b.flex.unwrap_or_default());
            controls.push(b.fold.map_or(-1., f64::from));
            controls.push(b.yaw);
            controls.extend(b.offset);
        }
        controls
    }
    pub fn positions(&self) -> Vec<f32> {
        self.mesh.vertices.iter().flat_map(|v| v.pos).collect()
    }
    pub fn normals(&self) -> Vec<f32> {
        self.mesh.vertices.iter().flat_map(|v| v.normal).collect()
    }
    pub fn dye(&self) -> Vec<f32> {
        self.mesh.vertices.iter().flat_map(|v| v.dye).collect()
    }
    pub fn cover(&self) -> Vec<f32> {
        self.mesh.vertices.iter().map(|v| v.cover).collect()
    }
    pub fn fiber(&self) -> Vec<f32> {
        self.mesh.vertices.iter().flat_map(|v| v.fiber).collect()
    }
    pub fn surfaces(&self) -> Vec<u8> {
        self.mesh.vertices.iter().map(|v| v.surface).collect()
    }
    pub fn joints(&self) -> Vec<u8> {
        self.mesh.vertices.iter().flat_map(|v| v.joints).collect()
    }
    pub fn weights(&self) -> Vec<u8> {
        self.mesh.vertices.iter().flat_map(|v| v.weights).collect()
    }
    pub fn tuft(&self) -> Vec<f32> {
        self.mesh.vertices.iter().map(|v| v.tuft).collect()
    }
    pub fn has_uv(&self) -> bool {
        self.mesh.has_uv
    }
    pub fn uv(&self) -> Vec<f32> {
        self.mesh.vertices.iter().flat_map(|v| v.uv).collect()
    }
    pub fn indices(&mut self) -> Vec<u32> {
        std::mem::take(&mut self.mesh.triangles)
    }
    pub fn lighting(&self, enemy: Option<u32>) -> Vec<f64> {
        let rim = match enemy {
            Some(1) => [0.27, 0.67, 0.79],
            Some(4) => [0.21, 0.33, 0.45],
            _ => [0.; 3],
        };
        [
            unit([-0.46, 0.72, 0.52]),
            [1., 1., 1.],
            [1., 0.68, 0.36],
            [1., 0.73, 0.49],
            rim,
            [1., 0.46, 0.11],
        ]
        .as_flattened()
        .to_vec()
    }
    pub fn radius(&self) -> f64 {
        if self.spirit {
            3.
        } else {
            2.
        }
    }
    pub fn vertex_shader(&self) -> String {
        if self.spirit {
            return super::kitsune::VERTEX.into();
        }
        VERTEX.replace("HAIR_INDEX", "3").replace("TAIL_INDEX", "5")
    }
    pub fn fragment_shader(&self, road: bool) -> String {
        if self.spirit {
            return super::kitsune::FRAGMENT.into();
        }
        FRAGMENT.replace("ROAD_LINE", if road { "1." } else { "0." })
    }

    // Compatibility bridge for the actors still authored in TypeScript.
    pub fn legacy(bind: &[f32]) -> Model {
        let mut m = Self::new(!bind.is_empty());
        if !bind.is_empty() {
            m.rig.bind(
                &bind
                    .as_chunks::<3>()
                    .0
                    .iter()
                    .copied()
                    .map(wide)
                    .collect::<Vec<_>>(),
            );
        }
        m
    }
    pub fn secondary(&mut self, name: &str, parent: u8) {
        self.rig.joint(name, parent as i16, [0.; 3]);
    }
    pub fn piece_sweep(
        &mut self,
        id: u8,
        color: u32,
        path: &[f64],
        sides: usize,
        gloss: f64,
        ink: bool,
        material: Option<u8>,
        crease: bool,
        secondary: Option<u8>,
        weights: &[f64],
    ) {
        self.sweep(
            id,
            path.as_chunks::<5>().0,
            sides,
            Paint {
                color,
                gloss,
                ink,
                material,
                crease,
                blend: secondary.map(|b| (b, weights)),
            },
        );
    }
    pub fn piece_plate(
        &mut self,
        id: u8,
        color: u32,
        path: &[f64],
        thickness: f64,
        gloss: f64,
        ink: bool,
        bevel: f64,
        material: Option<u8>,
    ) {
        self.plate(
            id,
            path.as_chunks::<3>().0.to_vec(),
            thickness,
            bevel,
            Paint {
                color,
                gloss,
                ink,
                material,
                ..Default::default()
            },
        );
    }
    pub fn piece_orb(
        &mut self,
        id: u8,
        color: u32,
        at: &[f64],
        radii: &[f64],
        gloss: f64,
        ink: bool,
        material: Option<u8>,
    ) {
        self.orb(
            id,
            at.try_into().unwrap(),
            radii.try_into().unwrap(),
            Paint {
                color,
                gloss,
                ink,
                material,
                ..Default::default()
            },
        );
    }
    pub fn append_part(
        &mut self,
        positions: &[f32],
        normals: &[f32],
        colors: &[f32],
        surfaces: &[f32],
        joints: &[u8],
        weights: &[f32],
        triangles: Vec<u32>,
        contour: Vec<u32>,
        palette: &[u8],
        outline: bool,
        mantle: bool,
    ) {
        let vertices = positions
            .as_chunks::<3>()
            .0
            .iter()
            .enumerate()
            .map(|(i, &pos)| Sample {
                pos,
                normal: normals.as_chunks::<3>().0[i],
                color: colors.as_chunks::<3>().0[i],
                surface: surfaces.as_chunks::<3>().0[i],
                joints: joints.as_chunks::<4>().0[i],
                weights: weights.as_chunks::<4>().0[i],
            })
            .collect();
        self.mesh.part(
            Part {
                vertices,
                triangles,
                contours: (!contour.is_empty()).then_some(contour),
            },
            &self.rig,
            palette,
            outline,
            mantle,
        );
    }
    pub fn finish_pieces(&mut self, matrices: &[f64]) {
        self.assemble(matrices)
    }
}

#[wasm_bindgen(js_name=modelFlow)]
pub fn model_flow(keys: &[f64]) -> Vec<f64> {
    flow(keys.as_chunks::<5>().0).into_flattened()
}

/// SDF brushes use the same thousandths of a height as the loft controls.
/// Rotation is intrinsic XYZ in radians. The bone pair runs along the brush.
#[derive(Clone, Copy)]
pub struct Brush {
    pub op: u32,
    pub k: f64,
    pub color: u32,
    pub material: u8,
    pub a: u8,
    pub b: u8,
}
fn mm(p: Point) -> [f32; 3] {
    f32s(p.map(|v| v / 1000.))
}
impl Brush {
    pub fn new(a: u8, color: u32, material: u8, k: f64) -> Self {
        Self {
            op: 0,
            k: k / 1000.,
            color,
            material,
            a,
            b: a,
        }
    }
    pub fn cut(k: f64) -> Self {
        Self {
            op: 1,
            ..Self::new(0, 0xffffff, SKIN, k)
        }
    }
    pub fn paint(color: u32, material: u8, k: f64) -> Self {
        Self {
            op: 4,
            ..Self::new(0, color, material, k)
        }
    }
    pub fn to(self, b: u8) -> Self {
        Self { b, ..self }
    }
    pub fn stroke(self, start: Point, end: Point, ra: f64, rb: f64) {
        let [x, y, z] = mm(start);
        let [u, v, w] = mm(end);
        assert!(sdf::sdf_capsule(
            x,
            y,
            z,
            u,
            v,
            w,
            (ra / 1000.) as f32,
            (rb / 1000.) as f32,
            self.op,
            self.k as f32,
            self.color,
            self.material as u32,
            self.a,
            self.b
        ));
    }
    pub fn oval(self, at: Point, radii: Point, rotation: Point) {
        let [x, y, z] = mm(at);
        let [a, b, c] = mm(radii);
        let [u, v, w] = f32s(rotation);
        assert!(sdf::sdf_ellipsoid(
            x,
            y,
            z,
            a,
            b,
            c,
            u,
            v,
            w,
            self.op,
            self.k as f32,
            self.color,
            self.material as u32,
            self.a,
            self.b
        ));
    }
    pub fn block(self, at: Point, half: Point, radius: f64, rotation: Point) {
        let [x, y, z] = mm(at);
        let [a, b, c] = mm(half);
        let [u, v, w] = f32s(rotation);
        assert!(sdf::sdf_box(
            x,
            y,
            z,
            a,
            b,
            c,
            (radius / 1000.) as f32,
            u,
            v,
            w,
            self.op,
            self.k as f32,
            self.color,
            self.material as u32,
            self.a,
            self.b
        ));
    }
}

/// Open drapery has independent front and back normals. Supply samples in
/// bind space, after transforming the authored points by the anchor bone.
pub struct ClothPoint {
    pub at: Point,
    pub color: u32,
    pub gloss: f32,
    pub weight: f64,
}
impl Geometry {
    pub fn grid(
        &mut self,
        bone: u8,
        flex: u8,
        surface: u8,
        rows: usize,
        cols: usize,
        sample: impl Fn(f64, f64) -> ClothPoint,
    ) {
        assert!(rows > 0 && cols > 0);
        let mut vertices = vec![];
        let mut points = vec![];
        let mut faces = vec![];
        let step = cols + 1;
        for i in 0..=rows {
            for j in 0..=cols {
                let u = i as f64 / rows as f64;
                let v = j as f64 / cols as f64;
                let ClothPoint {
                    at,
                    color,
                    gloss,
                    weight,
                } = sample(u, v);
                let [r, g, b] = f32s(rgb(color));
                let w = (weight * 255.).round() as u8;
                let index = points.len() as u32;
                points.push(at);
                vertices.push(Vertex {
                    pos: f32s(at),
                    surface,
                    dye: [r, g, b, gloss],
                    joints: [bone, flex, 0, 0],
                    weights: [255 - w, w, 0, 0],
                    uv: [u as f32, v as f32],
                    ..Default::default()
                });
                if i > 0 && j > 0 {
                    let prev = index - step as u32;
                    faces.extend([prev - 1, prev, index, prev - 1, index, index - 1]);
                }
            }
        }
        for (i, v) in vertices.iter_mut().enumerate() {
            v.fiber = f32s(unit(sub(
                points[if i / step == rows { i } else { i + step }],
                points[if i < step { i } else { i - step }],
            )));
        }
        let count = vertices.len() as u32;
        vertices.extend_from_within(..);
        for i in (0..faces.len()).rev() {
            faces.push(count + faces[i]);
        }
        let p = vertices.iter().map(|v| v.pos).collect::<Vec<_>>();
        for (v, n) in vertices.iter_mut().zip(normals(&p, &faces)) {
            v.normal = n;
        }
        self.has_uv = true;
        self.append(vertices, &faces);
    }
}
