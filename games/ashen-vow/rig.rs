// Character coordinates are in standing heights. X faces forward, Y up, Z near.
// All buffers have fixed addresses. No allocator or host callbacks on the frame path.
mod sdf;
use std::{
    cell::RefCell,
    f32::consts::TAU,
    ops::{Add, Mul, Sub},
};

#[derive(Clone, Copy, Default)]
#[repr(C)]
struct V(f32, f32, f32);
const ZERO: V = V(0., 0., 0.);
const X: V = V(1., 0., 0.);
const Y: V = V(0., 1., 0.);
const Z: V = V(0., 0., 1.);
impl Add for V {
    type Output = Self;
    fn add(self, b: Self) -> Self {
        V(self.0 + b.0, self.1 + b.1, self.2 + b.2)
    }
}
impl Sub for V {
    type Output = Self;
    fn sub(self, b: Self) -> Self {
        V(self.0 - b.0, self.1 - b.1, self.2 - b.2)
    }
}
impl Mul<f32> for V {
    type Output = Self;
    fn mul(self, b: f32) -> Self {
        V(self.0 * b, self.1 * b, self.2 * b)
    }
}
impl V {
    fn dot(self, b: V) -> f32 {
        self.0 * b.0 + self.1 * b.1 + self.2 * b.2
    }
    fn cross(self, b: V) -> V {
        V(
            self.1 * b.2 - self.2 * b.1,
            self.2 * b.0 - self.0 * b.2,
            self.0 * b.1 - self.1 * b.0,
        )
    }
    fn len(self) -> f32 {
        self.dot(self).sqrt()
    }
    fn unit(self, fallback: V) -> V {
        let n = self.len();
        if n > 1e-8 {
            self * (1. / n)
        } else {
            fallback
        }
    }
    fn perp(self) -> V {
        self.cross(if self.2.abs() < 0.9 { Z } else { X }).unit(Y)
    }
    fn mix(self, b: V, t: f32) -> V {
        self + (b - self) * t
    }
}
fn ease(t: f32) -> f32 {
    let x = t.clamp(0., 1.);
    x * x * (3. - 2. * x)
}

// One scratch mesh per module. A retained Three geometry may be cloned before
// beginning the next mesh. Keep each attribute planar for direct GPU upload.
const N: usize = 65536;
const M: usize = N * 6;
const CONTROLS: usize = 32;
#[derive(Clone, Copy)]
#[repr(C)]
struct Section {
    center: V,
    width: f32,
    depth: f32,
    skew: f32,
}
const EMPTY: Section = Section {
    center: ZERO,
    width: 0.,
    depth: 0.,
    skew: 0.,
};
#[repr(C)]
struct Command {
    axis: V,
    color: V,
    gloss: f32,
    material: f32,
    crease: f32,
    thickness: f32,
    arc: f32,
    pleats: f32,
    amplitude: f32,
    bevel: f32,
    bone: f32,
    // [start fraction, end fraction, next bone] in increasing path order
    zones: [[f32; 3]; 8],
    controls: [Section; CONTROLS],
}
struct Mesh {
    count: usize,
    used: usize,
    command: Command,
    pos: [V; N],
    normal: [V; N],
    color: [V; N],
    surface: [V; N],
    bones: [[u8; 4]; N],
    weights: [[f32; 4]; N],
    indices: [u32; M],
    next: [u32; N],
    // Smoothing splits keep their original vertex for AO and contour welding.
    source: [u32; N],
    bent: [V; N],
    bent_normal: [V; N],
}
thread_local! {
    static MESH:RefCell<Mesh>=const {RefCell::new(Mesh{
        count:0,used:0,command:Command{axis:ZERO,color:ZERO,gloss:0.,material:0.,crease:0.,thickness:0.,
        arc:0.,pleats:0.,amplitude:0.,bevel:0.,bone:0.,zones:[[0.;3];8],controls:[EMPTY;CONTROLS]},
        pos:[ZERO;N],normal:[ZERO;N],color:[ZERO;N],surface:[ZERO;N],
        bones:[[0;4];N],weights:[[0.;4];N],indices:[0;M],next:[0;N],source:[0;N],bent:[ZERO;N],bent_normal:[ZERO;N]
    })};
}
#[no_mangle]
pub extern "C" fn mesh_buffer(id: u32) -> usize {
    MESH.with_borrow(|m| match id {
        0 => &m.command as *const Command as usize,
        1 => m.pos.as_ptr() as usize,
        2 => m.normal.as_ptr() as usize,
        3 => m.color.as_ptr() as usize,
        4 => m.surface.as_ptr() as usize,
        5 => m.bones.as_ptr() as usize,
        6 => m.weights.as_ptr() as usize,
        7 => m.indices.as_ptr() as usize,
        8 => m.bent.as_ptr() as usize,
        9 => m.bent_normal.as_ptr() as usize,
        10 => m.next.as_ptr() as usize,
        _ => 0,
    })
}
#[no_mangle]
pub extern "C" fn begin_mesh() {
    MESH.with_borrow_mut(|m| {
        m.count = 0;
        m.used = 0;
    })
}

fn cubic(a: f32, b: f32, c: f32, d: f32, t: f32) -> f32 {
    b + 0.5 * t * ((c - a) + t * ((2. * a - 5. * b + 4. * c - d) + t * (3. * (b - c) + d - a)))
}
impl Command {
    fn sample(&self, n: usize, u: f32) -> Section {
        let f = u.clamp(0., 1.) * (n - 1) as f32;
        let i = (f as usize).min(n - 2);
        let curve = |get: fn(Section) -> f32| {
            let p = |j: usize| get(self.controls[j.min(n - 1)]);
            cubic(
                p(i.saturating_sub(1)),
                p(i),
                p(i + 1),
                p(i + 2),
                f - i as f32,
            )
        };
        Section {
            center: V(
                curve(|p| p.center.0),
                curve(|p| p.center.1),
                curve(|p| p.center.2),
            ),
            width: curve(|p| p.width).max(1e-6),
            depth: curve(|p| p.depth).max(1e-6),
            skew: curve(|p| p.skew),
        }
    }
    fn skin(&self, t: f32) -> ([u8; 4], [f32; 4]) {
        let mut a = self.bone as u8;
        for [start, end, b] in self.zones {
            if end <= start || t < start {
                break;
            }
            if t < end {
                let w = ease((t - start) / (end - start));
                return ([a, b as u8, 0, 0], [1. - w, w, 0., 0.]);
            }
            a = b as u8;
        }
        ([a, 0, 0, 0], [1., 0., 0., 0.])
    }
}
#[derive(PartialEq, Clone, Copy)]
enum Shape {
    Loft,
    Shell,
    Ribbon,
    Blade,
}

// Preserve peak and valley amplitudes while sharpening the return
// between neighbouring pleats into a fabric fold.
fn pleat(phase: f32) -> f32 {
    let turns = phase / TAU;
    let triangle = 4. * (turns - turns.floor() - 0.5).abs() - 1.;
    0.32 * phase.cos() + 0.68 * triangle
}

impl Mesh {
    fn vertex(&mut self, p: V, t: f32) {
        let i = self.count;
        self.pos[i] = p;
        self.normal[i] = ZERO;
        self.next[i] = 0;
        self.source[i] = i as u32;
        self.color[i] = self.command.color;
        self.surface[i] = V(1., self.command.gloss, self.command.material);
        (self.bones[i], self.weights[i]) = self.command.skin(t);
        self.count += 1;
    }
    // Split only where a face departs from the accumulated smoothing group.
    // Keep coincident points identically weighted, including rims and caps.
    fn corner(&mut self, mut i: usize, face: V, angle: f32) -> Option<u32> {
        while self.normal[i].unit(face).dot(face) < self.command.crease {
            if self.next[i] == 0 {
                let j = self.count;
                if j == N {
                    return None;
                }
                self.count += 1;
                self.next[i] = j as u32;
                self.next[j] = 0;
                self.source[j] = self.source[i];
                self.pos[j] = self.pos[i];
                self.normal[j] = ZERO;
                self.color[j] = self.color[i];
                self.surface[j] = self.surface[i];
                self.bones[j] = self.bones[i];
                self.weights[j] = self.weights[i];
            }
            i = self.next[i] as usize;
        }
        self.normal[i] = self.normal[i] + face * angle;
        Some(i as u32)
    }
    fn triangle(&mut self, a: usize, b: usize, c: usize) -> Option<()> {
        let f = (self.pos[b] - self.pos[a])
            .cross(self.pos[c] - self.pos[a])
            .unit(ZERO);
        if f.dot(f) == 0. {
            return Some(());
        }
        if self.used + 3 > M {
            return None;
        }
        // Angle weighting prevents long narrow triangles and the arbitrary
        // diagonal of each quad from tilting the shading of a broad plane.
        let ab = (self.pos[b] - self.pos[a]).unit(X);
        let ac = (self.pos[c] - self.pos[a]).unit(Y);
        let bc = (self.pos[c] - self.pos[b]).unit(Z);
        let alpha = ab.dot(ac).clamp(-1., 1.).acos();
        let beta = (-ab.dot(bc)).clamp(-1., 1.).acos();
        for (v, angle) in [(a, alpha), (b, beta), (c, TAU * 0.5 - alpha - beta)] {
            self.indices[self.used] = self.corner(v, f, angle.max(1e-5))?;
            self.used += 1;
        }
        Some(())
    }
    fn sweep(&mut self, shape: Shape, n: usize, steps: usize, sides: usize) -> Option<()> {
        if !(2..=CONTROLS).contains(&n) || !(1..=32).contains(&steps) || !(3..=128).contains(&sides)
        {
            return None;
        }
        let rows = (n - 1) * steps + 1;
        let sheet = matches!(shape, Shape::Shell | Shape::Ribbon);
        let cols = if sheet {
            2 * (sides + 1)
        } else if shape == Shape::Blade {
            7
        } else {
            sides
        };
        let base = self.count;
        if base + rows * cols + 2 > N {
            return None;
        }
        let mut right = self.command.axis;
        for r in 0..rows {
            let t = r as f32 / (rows - 1) as f32;
            let s = self.command.sample(n, t);
            let tangent = (self.command.sample(n, t + 0.0005).center
                - self.command.sample(n, t - 0.0005).center)
                .unit(Y);
            // Transport the section frame instead of rebuilding it from world up.
            right = (right - tangent * tangent.dot(right)).unit(tangent.perp());
            let front = tangent.cross(right);
            for j in 0..cols {
                let cmd = &self.command;
                let mut dye = 1.;
                let (x, y) = if sheet {
                    let inner = j > sides;
                    let u = if inner { cols - 1 - j } else { j } as f32 / sides as f32;
                    let angle = (u - 0.5) * cmd.arc;
                    let (x, y) = if shape == Shape::Shell {
                        (angle.sin(), angle.cos())
                    } else {
                        (2. * u - 1., 1. - (2. * u - 1.).powi(2))
                    };
                    let fold = cmd.amplitude * pleat(TAU * cmd.pleats * u + s.skew);
                    // Self-shadow the recessed side of the pleat even
                    // when the entire sheet faces the key. Reverse the
                    // fold on the lining and preserve the edge pigment.
                    if cmd.material == 0. && cmd.amplitude > 0. && cmd.pleats > 0. {
                        let relief = if inner { -fold } else { fold };
                        let valley = ease(0.5 - 0.5 * relief / cmd.amplitude);
                        dye -= 0.27 * valley * (cmd.amplitude * 70.).min(1.);
                    }
                    let inset = if inner { cmd.thickness } else { 0. };
                    (
                        x * (s.width - if shape == Shape::Shell { inset } else { 0. }),
                        y * s.depth + fold - inset * if shape == Shape::Shell { y } else { 1. },
                    )
                } else if shape == Shape::Blade {
                    // Cutting edge, bevel shoulders, shinogi and flat spine.
                    let (x, y) = [
                        (-1., 0.),
                        (-0.46, 0.64),
                        (0.57, 1.),
                        (1., 0.68),
                        (1., -0.68),
                        (0.57, -1.),
                        (-0.46, -0.64),
                    ][j];
                    (s.width * x, s.depth * y)
                } else {
                    let a = TAU * j as f32 / cols as f32;
                    // Broad flats converge on eight ridges. Keep the four
                    // authored radii exact, even on heavily bevelled plates.
                    let power = 1. - cmd.bevel * 0.75;
                    let shape = |v: f32| {
                        if v.abs() < 1e-6 {
                            0.
                        } else {
                            v.signum() * v.abs().powf(power)
                        }
                    };
                    let (sin, cos) = a.sin_cos();
                    let x = shape(sin);
                    let y = shape(cos);
                    let (u, v) = (x.abs().max(y.abs()), x.abs().min(y.abs()));
                    let diagonal = 2_f32.powf(power * 0.5) - 1.;
                    let plane = 1. / (u + diagonal * v);
                    let flat = cmd.bevel.sqrt().min(0.84);
                    let fold =
                        (1. + cmd.amplitude * pleat(cmd.pleats * a)) * (1. + flat * (plane - 1.));
                    (s.width * x * fold, s.depth * y * fold * (1. + s.skew * sin))
                };
                self.vertex(s.center + right * x + front * y, t);
                // Carry the temper boundary down both faces, even when
                // the sharpened edge turns away from the light. The
                // shinogi separates the dark spine from the blade flat.
                self.color[self.count - 1] = if shape == Shape::Blade && self.command.material == 6.
                {
                    match j {
                        0 => V(0.96, 0.99, 1.),
                        1 | 6 => self.command.color * 0.78,
                        2 | 5 => self.command.color * 0.56,
                        _ => self.command.color * 0.32,
                    }
                } else {
                    self.command.color * dye
                };
            }
        }
        // The perimeter runs clockwise viewed down the positive tangent.
        for r in 1..rows {
            let row = base + (r - 1) * cols;
            for j in 0..cols {
                let a = row + j;
                let b = row + (j + 1) % cols;
                self.triangle(a, a + cols, b)?;
                self.triangle(b, a + cols, b + cols)?;
            }
        }
        for end in [false, true] {
            let row = if end { base + (rows - 1) * cols } else { base };
            // A boundary fan crosses the valleys of a pleated hakama.
            // Radiate from the section center to keep the cap inside its rim.
            let center = self.count;
            if !sheet {
                if center == N {
                    return None;
                }
                let control = if end { n - 1 } else { 0 };
                self.vertex(
                    self.command.controls[control].center,
                    if end { 1. } else { 0. },
                );
            }
            let mut cap = |a, b, c| {
                if end {
                    self.triangle(a, c, b)
                } else {
                    self.triangle(a, b, c)
                }
            };
            if sheet {
                for i in 0..sides {
                    let a = row + i;
                    let b = row + cols - 1 - i;
                    cap(a, a + 1, b)?;
                    cap(b, a + 1, b - 1)?;
                }
            } else {
                for i in 0..cols {
                    cap(center, row + i, row + (i + 1) % cols)?;
                }
            }
        }
        // No more faces can join these smoothing groups. Repurpose their
        // links as a welded hull index, omitting piping, paint and glints.
        let ink = shape != Shape::Blade
            && self.command.material != 10.
            && self.command.controls[..n]
                .iter()
                .any(|s| s.width.max(s.depth) > 0.014);
        if ink {
            self.next[base..self.count].copy_from_slice(&self.source[base..self.count]);
        } else {
            self.next[base..self.count].fill(u32::MAX);
        }
        Some(())
    }
    fn finish(&mut self) {
        // Use the continuous ring normal to see across sharp smoothing
        // splits, keeping the split face normals intact for lighting.
        self.bent_normal[..self.count].fill(ZERO);
        for i in 0..self.count {
            let root = self.source[i] as usize;
            self.bent_normal[root] = self.bent_normal[root] + self.normal[i];
            self.normal[i] = self.normal[i].unit(Y);
            self.surface[i].0 = 1.;
        }
        for i in 0..self.count {
            if self.source[i] as usize == i {
                self.bent_normal[i] = self.bent_normal[i].unit(self.normal[i]);
            }
        }
        // Only edges climbing above the tangent plane occlude light.
        // Reject shallow changes on almost-flat surfaces.
        for tri in self.indices[..self.used].chunks_exact(3) {
            for j in 0..3 {
                let i = self.source[tri[j] as usize] as usize;
                let edge = (self.pos[tri[(j + 1) % 3] as usize] - self.pos[i]).unit(ZERO);
                let horizon = self.bent_normal[i].dot(edge);
                let cover = 0.36 * horizon.max(0.) + 0.38 * ease((horizon - 0.06) / 0.55);
                self.surface[i].0 = self.surface[i].0.min(1. - cover);
            }
        }
        for i in 0..self.count {
            self.surface[i].0 = self.surface[self.source[i] as usize].0;
        }
    }
}
fn add(shape: Shape, n: usize, steps: usize, sides: usize) -> bool {
    MESH.with_borrow_mut(|m| {
        let before = (m.count, m.used);
        if m.sweep(shape, n, steps, sides).is_some() {
            true
        } else {
            (m.count, m.used) = before;
            false
        }
    })
}
#[no_mangle]
pub extern "C" fn add_loft(n: usize, steps: usize, sides: usize) -> bool {
    add(Shape::Loft, n, steps, sides)
}
#[no_mangle]
pub extern "C" fn add_shell(n: usize, steps: usize, sides: usize) -> bool {
    add(Shape::Shell, n, steps, sides)
}
#[no_mangle]
pub extern "C" fn add_ribbon(n: usize, steps: usize, sides: usize) -> bool {
    add(Shape::Ribbon, n, steps, sides)
}
#[no_mangle]
pub extern "C" fn add_blade(n: usize, steps: usize) -> bool {
    add(Shape::Blade, n, steps, 7)
}
#[no_mangle]
pub extern "C" fn smooth_normals_and_ao() {
    MESH.with_borrow_mut(Mesh::finish)
}
#[no_mangle]
pub extern "C" fn finish_mesh() -> usize {
    smooth_normals_and_ao();
    MESH.with_borrow(|m| m.count)
}
#[no_mangle]
pub extern "C" fn index_count() -> usize {
    MESH.with_borrow(|m| m.used)
}

// Bone frames are global, relative to the actor's road-space origin. In bind
// space limbs hang along -Y and the sword extends along +X from the palm.
#[derive(Clone, Copy)]
#[repr(C)]
struct Q(V, f32);
const ID: Q = Q(ZERO, 1.);
impl Q {
    fn blend(self, other: Self, weight: f32) -> Self {
        let sign = if self.0.dot(other.0) + self.1 * other.1 < 0. {
            -1.
        } else {
            1.
        };
        let v = self.0.mix(other.0 * sign, weight);
        let w = self.1 + (sign * other.1 - self.1) * weight;
        let scale = (v.dot(v) + w * w).sqrt().recip();
        Q(v * scale, w * scale)
    }
    fn axis(axis: V, a: f32) -> Self {
        let (s, c) = (0.5 * a).sin_cos();
        Q(axis * s, c)
    }
    fn arc(a: V, b: V) -> Self {
        let d = (1. + a.dot(b)).max(0.);
        let axis = a.cross(b);
        let n = (axis.dot(axis) + d * d).sqrt();
        if n < 1e-7 {
            return Q(a.perp(), 0.);
        }
        Q(axis * (1. / n), d / n)
    }
    fn rotate(self, p: V) -> V {
        let u = self.0.cross(p) * 2.;
        p + u * self.1 + self.0.cross(u)
    }
    fn then(self, b: Self) -> Self {
        Q(
            b.0 * self.1 + self.0 * b.1 + b.0.cross(self.0),
            self.1 * b.1 - self.0.dot(b.0),
        )
    }
}
const JOINTS: usize = 19;
const HIP: f32 = 0.53;
const CHIN: f32 = 1. - 1. / 6.8;
const THIGH: f32 = 0.25;
const SHIN: f32 = 0.24;
const ANKLE: f32 = HIP - THIGH - SHIN;
const UPPER: f32 = 0.18;
const LOWER: f32 = 0.16;
const BLADE: f32 = 0.57;
const BIND: [V; JOINTS] = [
    V(0., HIP, 0.),
    V(0., 0.60, 0.),
    V(0., 0.695, 0.),
    V(0., 0.815, 0.),
    V(0., CHIN, 0.),
    V(0., HIP, 0.056),
    V(0., HIP - THIGH, 0.056),
    V(0., ANKLE, 0.056),
    V(0., HIP, -0.056),
    V(0., HIP - THIGH, -0.056),
    V(0., ANKLE, -0.056),
    V(0., 0.78, 0.117),
    V(0., 0.78 - UPPER, 0.117),
    V(0., 0.78 - UPPER - LOWER, 0.117),
    V(0., 0.78, -0.117),
    V(0., 0.78 - UPPER, -0.117),
    V(0., 0.78 - UPPER - LOWER, -0.117),
    V(0., 0.78 - UPPER - LOWER, 0.117),
    V(BLADE, 0.78 - UPPER - LOWER, 0.117),
];
#[no_mangle]
pub extern "C" fn bind_pose() -> usize {
    BIND.as_ptr() as usize
}

// Law of cosines in the root-target-pole plane. Project the previous
// bend into the new plane if the pole passes through the target axis.
fn ik(root: V, target: V, pole: V, a: f32, b: f32, previous: &mut V) -> (V, V) {
    let delta = target - root;
    let d = delta.len().clamp((a - b).abs() + 1e-6, a + b - 1e-6);
    let u = delta.unit(Y * (-1.));
    let plane = |v: V| v - u * u.dot(v);
    let v = plane(pole - root).unit(plane(*previous).unit(u.perp()));
    *previous = v;
    let x = (a * a - b * b + d * d) / (2. * d);
    (
        root + u * x + v * (a * a - x * x).max(0.).sqrt(),
        root + u * d,
    )
}

// Phase, hip advance/drop, spine lean, pelvic and rib yaw, dominant
// wrist target (shoulder-relative), edge pitch/sweep, free wrist target.
// Angles are deliberately unwrapped so a full turn survives interpolation.
type Key = [f32; 13];
const READY: Key = [
    0., 0.046, 0.133, 0.52, -0.31, 0.125, 0.189, -0.224, -0.18, 0.39, 0.07, 0.15, -0.19,
];
const END: Key = {
    let mut k = READY;
    k[0] = 1.;
    k
};
// Load the back foot, lead with the hips, then release the wrist through
// the shared .42 hit frame. Brake the blade before recovering the torso.
#[rustfmt::skip]
const KESA: [Key; 10] = [
    READY,
    [0.11, -0.089,  0.179,  0.31, -0.55, -0.37,  0.08,  0.04,  0.13,  1.79, -0.41, 0.235, -0.10],
    [0.21, -0.177,  0.286, -0.56, -0.66, -1.39, -0.171, 0.275, 0.063,  2.79, -0.11, 0.296,  0.06],
    [0.29,  0.025,  0.181, -0.38,  0.57, -1.04, -0.062, 0.312, 0.086,  2.75, -0.18,  0.25, -0.08],
    [0.34,  0.107,  0.062,  0.16,  0.68, -0.47, 0.197, 0.232, 0.078,  1.82, -0.32,  0.16, -0.14],
    [0.42,  0.172,  0.141,  0.89,  0.51,  0.18, 0.336, -0.026,  0.01, -0.21,  0.18,  0.052, -0.258],
    [0.49,  0.207,  0.183,  0.96,  0.47,  0.83, 0.294, -0.068, -0.08, -0.57,  0.16, 0.041, -0.26],
    [0.60,  0.213,  0.265,  1.08,  0.17,  1.16, 0.185, -0.089, -0.15, -0.43,  0.22, 0.075, -0.25],
    [0.79,  0.079,  0.216,  0.68,  0.08,  0.79,  0.18, -0.174, -0.09, -0.29,  0.18, 0.122, -0.24],
    END,
];
#[rustfmt::skip]
const RISING: [Key; 10] = [
    READY,
    [0.12, -0.072,   0.19,  0.71,  0.17,  0.48,  0.13, -0.24,  0.13, -0.11,  0.74,  0.19, -0.09],
    [0.22, -0.169,  0.325,  1.17,  0.59,  1.38, -0.116, -0.083, 0.125, -0.42, -0.31, 0.279, 0.114],
    [0.31,  0.046,  0.251,  1.01, -0.63,  0.93, 0.107, -0.135,  0.09, -0.46, -0.18,  0.21, -0.03],
    [0.36,  0.122,  0.133,  0.59, -0.68,  0.42, 0.258, -0.144,  0.07, -0.48,  0.03,  0.12, -0.12],
    [0.42,  0.176,  0.078,  0.57, -0.52, -0.06, 0.332, 0.029, 0.035,  0.29, -0.24, 0.041, -0.259],
    [0.53,  0.084,  0.016, -0.35, -0.38, -0.78, 0.237, 0.229,  0.04,  1.52, -0.63, 0.037, -0.27],
    [0.64,  0.064,  0.081, -0.31, -0.16, -0.98, 0.097, 0.313,  0.02,  2.22, -0.78, 0.079, -0.24],
    [0.78, -0.044,  0.136, -0.17, -0.28, -0.81,  0.18, 0.194,  0.11,  2.11, -0.34,  0.04, -0.26],
    END,
];
#[rustfmt::skip]
const SPIN: [Key; 10] = [
    READY,
    [0.15, -0.192,  0.313,  0.91, -0.91, -1.43,  0.208,-0.096, 0.164,  0.12, -0.61,  0.24, -0.12],
    [0.22, -0.038,  0.139,  0.19,  1.43,  0.32,  0.194,-0.109,  0.19,  0.04, -0.89,  0.19,  0.07],
    [0.28,  0.032,  0.094, -0.34,  3.87,  2.55, 0.236, 0.013,  0.16,  0.09, -0.78,  0.12,  0.07],
    [0.36,  0.144,  0.094,  0.23,  6.39,  5.02, 0.189, 0.261, 0.089,  1.74, -0.87,  0.29,  0.02],
    // Turn the rear hip under a long descending edge. Counter the rib
    // yaw at the wrist so the blade stays in profile through the check.
    [0.42,  0.269,  0.221,  1.12,  6.59,  6.65, 0.319, 0.068, 0.094, -0.49, -0.367, 0.109, -0.249],
    [0.50,  0.254,  0.268,  1.22,  6.69,  7.32, 0.301, 0.051, -0.062, -0.61,  0.37, 0.039, -0.27],
    [0.65,  0.232,  0.309,  1.03,  6.64,  7.67,  0.22, 0.008, -0.14, -0.53,  1.56, 0.085, -0.25],
    [0.81,  0.053,  0.191,  0.56,  6.23,  7.08, 0.169, -0.152, -0.11, -0.36,  0.47, 0.135, -0.24],
    { let mut k = END; k[4] += TAU; k[5] += TAU; k },
];
#[rustfmt::skip]
const DASH: [Key; 14] = [
    READY,
    [0.07, -0.061,  0.123,  0.46, -0.42, -0.25, 0.034, -0.235, 0.03,  1.72, -0.44, 0.214, -0.11],
    [0.14, -0.149,  0.289,  1.01, -0.41, -1.18, -0.176, -0.19,  0.08,  3.08, -1.27, 0.255, -0.08],
    [0.22,  0.051,  0.174,  0.93,  0.52, -0.51, 0.056, -0.21,  0.15,  1.63, -0.84, 0.084, -0.18],
    [0.29,   0.19,  0.158,  1.28,  0.42,   0.2, 0.337,  0.02,  0.02,  0.03,  0.09, 0.032, -0.27],
    [0.367, 0.209,  0.114,  1.19,  0.09,  0.47, 0.303, 0.045, 0.146,  0.19, -0.47, 0.123, -0.23],
    [0.46,  0.172,  0.132,  1.32,  0.28,  0.35, 0.328,  0.07,  0.04, -0.04,  0.29, 0.025, -0.272],
    [0.58,  0.147,  0.159,  0.91,  0.39,  0.68, 0.267, -0.07,  0.12, -0.31,  0.19, 0.091, -0.24],
    // Catch the skid on the front knee. Reverse the belt before the ribs
    // and keep the edge low while the rear leg loads for the return.
    [0.60,  0.148,  0.232,  1.02,  0.31,  0.83, 0.258, -0.07,  0.12, -0.31,  0.19, 0.091, -0.24],
    [0.64,  0.035,  0.322,  1.29, -0.14,  1.17, 0.199, -0.07,  0.16, -0.31,  0.19, 0.073, -0.25],
    [0.68, -0.102,  0.298,  0.83, -0.51,  1.04, 0.143, -0.11,  0.18, -0.23,  0.34, 0.091, -0.23],
    [0.76, -0.124,  0.107, -0.41, -0.65,  0.51, -0.074, -0.21,  0.11,  0.37,  0.76, 0.241, -0.11],
    [0.82, -0.041,  0.194,  0.27, -0.29,  0.06, 0.141, -0.16,  0.12,  0.85,  0.39, 0.186, -0.12],
    END,
];
#[rustfmt::skip]
const GUARD: [Key; 10] = [
    READY,
    [0.055, 0.018, 0.087, 0.21,  0.08, -0.16, 0.248,-0.054,-0.138, 1.12, 0.08, 0.15,-0.19],
    [0.10,  0.064, 0.105, 0.26,  0.28, -0.09, 0.269, 0.006,-0.132, 1.45,-0.08, 0.15,-0.19],
    [0.14,  0.078, 0.083, 0.23,  0.31,  0.04, 0.275, 0.016,-0.125, 1.48,-0.23, 0.15,-0.19],
    [0.29,  0.064, 0.096, 0.19,  0.26,  0.09, 0.275, 0.016,-0.125, 1.48,-0.23, 0.15,-0.19],
    [0.39, -0.111, 0.174,-0.29, -0.43,  0.31, 0.212, 0.053,-0.148, 1.74,-0.37, 0.15,-0.19],
    [0.51, -0.086, 0.234, 0.06, -0.23, -0.38, 0.184, 0.025,-0.158, 1.83,-0.23, 0.15,-0.19],
    [0.65,  0.114, 0.104, 0.41,  0.32, -0.03, 0.285,-0.047,-0.126, 0.81, 0.09, 0.15,-0.19],
    [0.76,  0.093, 0.155, 0.49,  0.06,  0.33, 0.253,-0.108,-0.146, 0.38, 0.17, 0.15,-0.19],
    END,
];
// Carry the raised odachi outside the crest while the pelvis starts forward.
// The ribs sweep past the stopped hips before the front leg unloads.
#[rustfmt::skip]
const ODACHI: [Key; 15] = [
    READY,
    [0.065,-0.094,  0.234,  0.54, -0.42, -0.62, 0.196, -0.171, -0.06, -0.31,  0.28,  0.13, -0.21],
    [0.11, -0.079,  0.171,  0.16, -0.32, -0.18, 0.284, -0.028, -0.08,  1.07,  0.12,  0.15, -0.16],
    // Wind the ribs against the belt. Keep raising the hands even as
    // the hips reverse and the rear leg begins to extend.
    [0.20, -0.088,  0.203,  -0.17,-0.31, -0.59, 0.27,  0.132, -0.075,  1.63,  0.16,  0.16,  0.03],
    [0.265,-0.102,  0.244, -0.24, -0.06, -0.84, 0.244, 0.165, -0.082,  1.91,  0.28,  0.18,  0.08],
    [0.31, -0.108,  0.292, -0.19,  0.09, -0.98, 0.216, 0.196, -0.094,  2.13,  0.42,  0.19,  0.12],
    [0.337, 0.012,  0.194, -0.12,  0.42, -0.57, 0.224, 0.207, -0.093,  1.87,  0.33,  0.21,  0.13],
    [0.36,  0.142,  0.082,  0.43,  0.62,  0.26, 0.274, 0.135, -0.09,  1.71, -0.26,  0.24,  0.09],
    [0.39,  0.166,  0.115,  0.68,  0.62, -0.14, 0.293, 0.086, -0.09,  0.94,  0.19,  0.23, -0.01],
    [0.42,  0.184,  0.185,  0.96,  0.41,  0.45, 0.326,  0.018,  0.08, -0.23, -0.45,  0.21, -0.04],
    [0.49,  0.193,  0.231,  0.99,  0.54,  1.01, 0.287, -0.071, -0.12, -0.48,  0.29,  0.16, -0.09],
    [0.62,  0.187,  0.255,  0.98,  0.33,  1.04, 0.264, -0.094, -0.12, -0.39,  0.33,  0.16, -0.10],
    [0.73,  0.119,  0.244,  0.66,  0.08,  0.71, 0.268, -0.141, -0.09, -0.43, -0.46,  0.14, -0.13],
    [0.86, -0.031,  0.151,  0.11, -0.09,  0.25, 0.203, -0.134, -0.07, -0.16, -0.12,  0.12, -0.15],
    END,
];
// The broken guard plays over the interrupted attack. Keep the wrist
// and edge in the facing plane so the ribs can turn away underneath.
const RECOIL: u32 = 11;
// Per-actor hold in a batch whose other clocks may still be running.
const PAUSED: u32 = 12;
#[rustfmt::skip]
const BROKEN_GUARD: [Key; 11] = [
    // time, shift, sink, lean, belt, ribs, wrist xyz, pitch, sweep, free xy
    [0.00,  0.02, 0.16,  0.34,  0.23,  0.34, 0.27,-0.08, 0.02,  0.04, 0.01, 0.21,-0.14],
    [0.08, -0.05, 0.13, -0.08,  0.17, -0.12, 0.28, 0.03, 0.06,  1.16, 0.36, 0.22,-0.08],
    [0.16, -0.13, 0.09, -0.62, -0.02, -0.44, 0.16, 0.21, 0.09,  2.04, 0.63, 0.24, 0.03],
    [0.24, -0.19, 0.12, -0.82, -0.24, -0.57, 0.115,0.26, 0.08,  2.29, 0.81, 0.25, 0.09],
    [0.33, -0.22, 0.21, -0.64, -0.36, -0.46, 0.15, 0.19, 0.10,  2.11, 0.71, 0.23, 0.04],
    [0.46, -0.21, 0.31, -0.09, -0.31, -0.21, 0.25, 0.01, 0.04,  1.43, 0.38, 0.21,-0.09],
    [0.56, -0.18, 0.29,  0.28, -0.19,  0.17, 0.28,-0.10, 0.02,  0.26, 0.13, 0.17,-0.15],
    [0.68, -0.10, 0.22,  0.37,  0.06,  0.41, 0.26,-0.14, 0.01, -0.27, 0.05, 0.12,-0.19],
    // The correcting boot lands under the rising guard. Let the armour
    // compress the knee a second time before returning to stance.
    [0.79, -0.03, 0.263, 0.44,  0.23,  0.37, 0.28,-0.14, 0.01, -0.34, 0.04, 0.14,-0.16],
    [0.89, -0.06, 0.191, 0.12,  0.25,  0.19, 0.24,-0.10, 0.02, -0.13, 0.09, 0.16,-0.20],
    [1.00, -0.05, 0.14,  0.04,  0.18,  0.23, 0.21,-0.09, 0.02, -0.39, 0.11, 0.15,-0.19],
];
const SPELL: [Key; 5] = [
    READY,
    [
        0.28, -0.07, 0.115, -0.23, -0.37, -0.64, 0.09, 0.24, 0.03, 2.26, 0.37, 0.06, 0.29,
    ],
    [
        0.49, 0.068, 0.061, 0.32, 0.12, 0.63, -0.12, -0.15, 0.14, 2.84, 0.84, 0.336, 0.03,
    ],
    [
        0.68, 0.025, 0.086, 0.22, 0.06, 0.41, -0.14, -0.14, 0.04, 3.03, 0.68, 0.27, 0.07,
    ],
    END,
];
// Sink below the club, then straighten the legs while the weapon drags.
// At .44 the chest has started down but the head of the club is still
// rising. Keep the road lock through the delayed second drop of the hips.
#[rustfmt::skip]
const SLAM: [Key; 20] = [
    READY,
    [0.065, -0.082,  0.194,  0.78, -0.18, -0.43, -0.157, -0.155,  0.19,  2.25,  0.66, 0.278, 0.021],
    [0.16, -0.192,  0.341,  1.28, -0.35, -1.39, -0.263, -0.071,  0.19,  3.12,  1.64, 0.255, 0.114],
    [0.22, -0.109,  0.237,  1.21,  0.49, -1.39, -0.276,-0.084, 0.171,  3.45,  1.68, 0.248, 0.145],
    [0.29, -0.051,  0.039,  0.03,  0.32, -1.12, -0.278, 0.031,  0.16,  3.77,  1.54, 0.248, 0.181],
    [0.38, -0.028,  0.003, -1.12,  0.39, -0.57, -0.201, 0.269,  0.04,  3.14,  1.16, 0.223, 0.229],
    [0.44,  0.054,  0.021, -0.72,  0.62, -0.41, -0.107, 0.316,  0.03,  2.89,  0.87, 0.261, 0.163],
    [0.48,  0.091,  0.061,  0.17,  0.63, -0.14, 0.189, 0.275,  0.02,  2.24,  0.41, 0.281, 0.094],
    [0.515,  0.137,  0.091,  0.78,  0.58,  0.16, 0.303, 0.139,  0.01,  1.68,  0.09, 0.269, 0.037],
    [0.54,   0.169,  0.112,  0.98,  0.49,  0.23, 0.333, 0.032,  0.01,  0.61,  0.08, 0.261, 0.031],
    [0.56,  0.169,  0.163,  0.91,  0.24,  0.41, 0.326, -0.021,  0.01, -1.15,  0.08, 0.295, 0.105],
    // Arrest the shaft. Let the knees give before the shoulder bottoms out.
    [0.58,  0.179,  0.151,  1.04,  0.41,  0.27,  0.31, -0.062,  0.01, -1.15,  0.08, 0.253, 0.026],
    [0.64,  0.195,  0.352,  1.18,  0.36,  0.61, 0.255, -0.043,  0.01,   -1.,  0.08, 0.174, 0.115],
    [0.68,  0.189,  0.298,  1.27,  0.36,  0.55, 0.243, -0.042,  0.01,   -1.,  0.08, 0.128, 0.102],
    [0.75,  0.145,  0.142,  0.86,  0.32,  0.37, 0.276, -0.073,  0.01, -0.94,  0.08, 0.172, 0.036],
    [0.79,  0.183,  0.284,  1.28,  0.29,  0.42, 0.285, -0.086,  0.01, -0.93,  0.08, 0.213, 0.023],
    // Haul back from the belt, then uncurl the spine and finally the elbow.
    [0.825, 0.023,  0.286,  1.29,  0.12,  0.41, 0.305, -0.072,  0.01, -0.97,  0.09, 0.192, 0.044],
    [0.86, -0.054,  0.181,  1.26, -0.09,  0.33, 0.267, -0.153, 0.035, -0.81,  0.13, 0.226, -0.046],
    [0.94, -0.032,  0.103,  0.33, -0.21,  0.09, 0.176, -0.226,  0.06,  0.23,  0.21, 0.167, -0.139],
    END,
];
// Additional looping clips use normalized distance. Translate the actor
// by one stride per cycle. The gait supplies both foot targets.
const SPRINT: u32 = 9;
const STOMP: u32 = 10;

struct Gait {
    key: Key,
    bank: f32,
    sway: f32,
    feet: [(V, Q); 2],
}

fn locomotion(clip: u32, phase: f32) -> Option<Gait> {
    if !matches!(clip, SPRINT | STOMP) {
        return None;
    }
    let t = phase.rem_euclid(1.);
    let beat = t * TAU;
    if clip == SPRINT {
        // Hold the sword behind the hip. The belt leads the ribs by
        // 6.5% of a stride and the free hand pumps past the cheek.
        let support = (beat - TAU * 0.12).cos();
        let ribs = (beat - TAU * 0.185).cos();
        let load = support * support;
        let key = [
            t,
            0.051 - 0.021 * load,
            0.126 + 0.062 * load,
            0.8 + 0.085 * load,
            0.2 * support,
            -0.2 * support - 0.23 * ribs,
            -0.257 - 0.034 * ribs,
            -0.161 + 0.057 * ribs,
            0.065,
            3.32 + 0.052 * ribs,
            0.14,
            0.098 + 0.176 * ribs,
            -0.084 + 0.136 * ribs,
        ];
        let feet = [(t, 0.056), ((t + 0.5).fract(), -0.056)].map(|(cycle, z)| {
            let swing = ((cycle - 0.352) / 0.648).max(0.);
            let lift = (0.5 * TAU * swing).sin();
            // Push the toe back only after release. Both the kick and
            // its derivative vanish before the next contact.
            let kick = (0.5 * TAU * (swing / 0.57).min(1.)).sin();
            let x = 0.94 * (0.176 - cycle + ease(swing))
                - 0.106 * (TAU * swing).sin() * lift
                - 0.154 * kick * kick;
            let y = lift * (0.156 + 0.04 * (0.5 * TAU * swing).cos());
            let pitch = lift * (-0.58 - 0.62 * (0.5 * TAU * swing).cos()) - 0.24 * kick * kick;
            (V(x, y, z), Q::axis(Z, pitch))
        });
        return Some(Gait {
            key,
            bank: 0.082 * ribs,
            sway: 0.015 * support,
            feet,
        });
    }
    // Long double support. The club-side heel drops from almost twice
    // the height of the dragging foot. Delay the shoulder after the hip.
    let load =
        |cycle: f32, duration: f32| ease(cycle / 0.13) * (1. - ease((cycle - 0.155) / duration));
    let stamp = load((t + 0.046).fract(), 0.21);
    let drag = load((t + 0.546).fract(), 0.155);
    let belt = (beat + TAU * 0.034).sin();
    let ribs = (beat - TAU * 0.067).sin();
    let key = [
        t,
        0.05 * stamp - 0.026 * drag,
        0.119 + 0.133 * stamp + 0.057 * drag,
        0.39 + 0.22 * stamp + 0.075 * drag,
        0.28 * belt,
        -0.28 * belt - 0.33 * ribs,
        0.097 - 0.113 * ribs,
        -0.218 - 0.042 * stamp,
        0.102,
        0.59 - 0.21 * (beat - TAU * 0.14).sin() - 0.29 * stamp,
        0.12,
        0.147 + 0.139 * ribs,
        -0.183 + 0.077 * belt,
    ];
    let feet = [
        (t, 0.59, 0.207, 0.12),
        ((t + 0.5).fract(), 0.54, 0.096, -0.12),
    ]
    .map(|(cycle, support, height, z)| {
        let swing = ((cycle - support) / (1. - support)).max(0.);
        let lift = (0.5 * TAU * swing * swing.sqrt()).sin();
        let y = height * lift * lift;
        let x = 1.04 * (0.5 * support - cycle + ease(swing));
        (V(x, y, z), Q::axis(Z, -3.4 * y))
    });
    Some(Gait {
        key,
        bank: 0.25 * belt + 0.18 * stamp,
        sway: 0.052 * belt,
        feet,
    })
}

// Rear boot turns first, against the cut on the rising line. Keep the
// ankle target in road space. The stage adds the toe offset for each skin.
fn rear_pivot(clip: u32, t: f32) -> f32 {
    let turn = |a, b, c, d| ease((t - a) / (b - a)) - ease((t - c) / (d - c));
    match clip {
        1 => 0.59 * turn(0.235, 0.392, 0.517, 0.69),
        2 => -0.51 * turn(0.235, 0.392, 0.517, 0.69),
        3 => 0.94 * turn(0.128, 0.216, 0.271, 0.318),
        4 => 0.51 * turn(0.06, 0.247, 0.29, 0.32),
        8 => 0.53 * turn(0.278, 0.356, 0.42, 0.54),
        _ => 0.,
    }
}

fn sample(clip: u32, t: f32) -> Key {
    let keys: &[Key] = match clip {
        1 => &KESA,
        2 => &RISING,
        3 => &SPIN,
        4 => &DASH,
        5 => &GUARD,
        6 => &SPELL,
        7 => &SLAM,
        8 => &ODACHI,
        RECOIL => &BROKEN_GUARD,
        _ => return READY,
    };
    for (index, pair) in keys.windows(2).enumerate() {
        let (a, b) = (pair[0], pair[1]);
        if t <= b[0] {
            let span = b[0] - a[0];
            let u = ((t - a[0]) / span).clamp(0., 1.);
            // Monotone Hermite tangents carry velocity through the strike
            // without overshooting a reversal or rounding off a hold.
            return std::array::from_fn(|i| {
                let tangent = |j: usize| {
                    if j == 0 || j + 1 == keys.len() {
                        return 0.;
                    }
                    let speed =
                        |k: usize| (keys[k + 1][i] - keys[k][i]) / (keys[k + 1][0] - keys[k][0]);
                    let (l, r) = (speed(j - 1), speed(j));
                    if l * r > 0. {
                        2. * l * r / (l + r)
                    } else {
                        0.
                    }
                };
                a[i] + (b[i] - a[i]) * ease(u)
                    + span * u * (1. - u) * ((1. - u) * tangent(index) - u * tangent(index + 1))
            });
        }
    }
    *keys.last().unwrap()
}

const STRANDS: usize = 12;
const LINKS: usize = 4;
const BONES: usize = JOINTS + LINKS * STRANDS;
const H: f32 = 1. / 120.;
#[repr(C)]
#[derive(Clone, Copy)]
struct Strand {
    parent: f32,
    offset: V,
    direction: V,
    length: f32,
    limit: f32,
    drag: f32,
    stiffness: f32,
}
#[derive(Clone, Copy)]
struct Chain {
    points: [V; 5],
    old: [V; 5],
    velocity: V,
    airflow: [V; LINKS],
    impulse: [V; LINKS],
    initialized: bool,
}
const CHAIN: Chain = Chain {
    points: [ZERO; 5],
    old: [ZERO; 5],
    velocity: ZERO,
    airflow: [ZERO; LINKS],
    impulse: [ZERO; LINKS],
    initialized: false,
};
impl Chain {
    fn advance(&mut self, s: Strand, pin: V, axis: V, wind: V, integrate: bool) {
        let length = s.length * 0.25;
        if !self.initialized {
            self.points = std::array::from_fn(|i| pin + axis * (length * i as f32));
            self.old = self.points;
            self.velocity = ZERO;
            self.airflow.fill(wind);
            self.impulse.fill(ZERO);
            self.initialized = true;
        }
        if integrate {
            let (sin, cos) = s.limit.sin_cos();
            // Carry both Verlet samples with an unusually large pin move.
            // Keep relative velocity through clip changes and long vaults.
            let travel = pin - self.points[0];
            let dx = travel * (length / travel.len().max(length));
            let carry = travel - dx;
            let impulse = dx - self.velocity;
            // A true reversal carries the loose end past the pin. Scale by
            // link travel so a quiet change of direction adds no flutter.
            let reverse = (-dx.dot(self.velocity) / (length * length)).clamp(0., 0.25);
            self.velocity = dx;
            self.points[0] = pin;
            let mut parent_dir = axis;
            // Cascade the wind vector down the links at the fixed tick rate.
            // A long, damped train responds more slowly than short hair.
            let response = (0.26 + 5. * s.stiffness - 1.45 * s.drag).clamp(0.12, 0.85);
            let mut upstream = wind;
            // Transmit a stop down the chain separately from the breeze.
            // A short stiff tuft takes up tension in a few fixed ticks.
            // A heavy train keeps moving while its yoke has already stopped.
            let tension = (0.38 + 6. * s.stiffness - 1.7 * s.drag).clamp(0.2, 0.9);
            let mut shock = impulse;
            for i in 1..=LINKS {
                let p = self.points[i] + carry;
                let flow = &mut self.airflow[i - 1];
                *flow = flow.mix(upstream, response);
                upstream = *flow;
                // The collar shelters the first link. Expose more of the
                // free end to the breeze, keeping gravity uniform.
                let exposure = 0.55 + 0.18 * i as f32;
                let accel = (*flow * exposure - Y * 9.81) * (H * H);
                let inertia = (self.points[i] - self.old[i]) * (1. - s.drag);
                // A sharp stop runs down the whole strand. The loose cape
                // carries farther than the stiffer head tuft. Limit the
                // kick from a discontinuous pin when a counter cuts a clip.
                let free = i as f32 / LINKS as f32;
                let link = &mut self.impulse[i - 1];
                *link = link.mix(shock, tension);
                shock = *link;
                let kick = shock * (0.54 - 4. * s.stiffness).clamp(0.18, 0.5);
                let gain = 1. + 1.4 * reverse * free;
                let whip = dx * 0.035 + kick * (gain * length / (length + kick.len()));
                let next = p + inertia + accel - whip * free;
                self.old[i] = p;
                // Project from the pin outward. Each projection preserves
                // all preceding distances and clamps the local bend cone.
                let prev = self.points[i - 1];
                let mut dir = (next - prev)
                    .mix(axis * length, s.stiffness)
                    .unit(parent_dir);
                let dot = dir.dot(parent_dir);
                if dot < cos {
                    let side = (dir - parent_dir * dot).unit(parent_dir.perp());
                    dir = parent_dir * cos + side * sin;
                }
                self.points[i] = prev + dir * length;
                parent_dir = dir;
            }
        }
    }
}
#[repr(C)]
#[derive(Clone, Copy)]
struct Frame {
    clip: f32,
    phase: f32,
    root: V,
    wind: V,
    feet: [V; 2],
}
const INITIAL: Frame = Frame {
    clip: 0.,
    phase: 0.,
    root: ZERO,
    wind: ZERO,
    feet: [ZERO; 2],
};
#[repr(C)]
#[derive(Clone, Copy)]
struct Input {
    frame: Frame,
    strands: [Strand; STRANDS],
}
#[derive(Clone, Copy)]
struct Rig {
    input: Input,
    previous: Frame,
    joints: [V; BONES],
    rotations: [Q; BONES],
    bind: [V; BONES],
    poles: [V; 4],
    chains: [Chain; STRANDS],
    carry: f64,
    active: bool,
}
const NEW: Rig = Rig {
    previous: INITIAL,
    input: Input {
        frame: INITIAL,
        strands: [Strand {
            parent: 0.,
            offset: ZERO,
            direction: ZERO,
            length: 0.,
            limit: 0.,
            drag: 0.,
            stiffness: 0.,
        }; STRANDS],
    },
    joints: [ZERO; BONES],
    rotations: [Q(ZERO, 0.); BONES],
    bind: [ZERO; BONES],
    poles: [ZERO; 4],
    chains: [CHAIN; STRANDS],
    carry: 0.,
    active: false,
};
impl Rig {
    fn limb(&mut self, j: usize, root: V, target: V, pole: V, end: Q) {
        let (a, b) = if j < 11 {
            (THIGH, SHIN)
        } else {
            (UPPER, LOWER)
        };
        // Keep a little flexion in a reaching arm and stop the wrist
        // short of the shoulder during transitions between opposing keys.
        let target = if j >= 11 {
            let d = target - root;
            root + d.unit(X) * d.len().clamp(0.11, a + b - 0.0005)
        } else {
            target
        };
        let (mid, tip) = ik(root, target, pole, a, b, &mut self.poles[(j - 5) / 3]);
        let down = Y * (-1.);
        self.joints[j..j + 3].copy_from_slice(&[root, mid, tip]);
        // Roll the proximal frame onto the bend plane once. The distal
        // frame then differs only by signed flexion about local Z.
        let upper = (mid - root).unit(down);
        let lower = (tip - mid).unit(down);
        let sign = if j < 11 { -1. } else { 1. };
        let normal = upper.cross(lower);
        let swing = Q::arc(down, upper);
        let axis = Q(swing.0 * -1., swing.1).rotate(normal * sign);
        let roll = axis.0.atan2(axis.2);
        let bend = sign * normal.len().atan2(upper.dot(lower));
        self.rotations[j] = Q::axis(Y, roll).then(swing);
        self.rotations[j + 1] = Q::axis(Z, bend).then(self.rotations[j]);
        self.rotations[j + 2] = end;
    }
    fn pose(&mut self, input: Frame) {
        let clip = input.clip as u32;
        let gait = locomotion(clip, input.phase);
        let mut k = gait
            .as_ref()
            .map_or_else(|| sample(clip, input.phase), |g| g.key);
        // Match the two-breath guard cycle at the cloth solver's 120 Hz.
        // Stage root motion already includes the planted hip displacement.
        let mut idle_bank = 0.;
        if clip == 0 {
            let cycle = TAU * input.phase;
            let sway = (cycle - 0.38).sin() + 0.38_f32.sin();
            let beat = 2. * cycle;
            let breath = beat.sin() + 0.14 * (2. * beat).sin();
            let follow = (beat - 0.52).sin() + 0.52_f32.sin();
            k[3] += 0.032 * sway - 0.026 * breath;
            k[4] -= 0.053 * sway;
            k[5] += 0.024 * sway + 0.033 * follow;
            idle_bank = 0.023 * breath;
        }
        let pivot = rear_pivot(clip, input.phase);
        k[4] += 0.23 * pivot;
        let pelvis = Q::axis(Y, k[4]);
        // Carry the lean through the lumbar joint. Roll the loaded
        // shoulder down under the club, then lead the leap with it.
        let slam = input.clip == 7.;
        let bank = if let Some(g) = &gait {
            g.bank
        } else if matches!(clip, 1..=3) {
            let t = input.phase;
            let load = ease(t / 0.18) - ease((t - 0.24) / 0.15);
            let brake = ease((t - 0.38) / 0.14) - ease((t - 0.65) / 0.23);
            match clip {
                1 => -0.26 * load + 0.16 * brake,
                2 => 0.31 * load - 0.17 * brake,
                _ => -0.21 * load + 0.23 * brake,
            }
        } else if clip == RECOIL {
            let t = input.phase;
            0.34 * (ease(t / 0.18) - ease((t - 0.23) / 0.23))
                - 0.25 * (ease((t - 0.33) / 0.18) - ease((t - 0.55) / 0.24))
        } else if slam {
            let t = input.phase;
            0.68 * ease(t / 0.16) - 1.02 * ease((t - 0.235) / 0.145)
                + 0.34 * ease((t - 0.44) / 0.12)
                + 0.27 * (ease((t - 0.58) / 0.055) - ease((t - 0.65) / 0.095))
                - 0.13 * (ease((t - 0.68) / 0.07) - ease((t - 0.75) / 0.06))
                - 0.14 * (ease((t - 0.79) / 0.13) - ease((t - 0.92) / 0.08))
        } else {
            0.
        };
        // Lower the sword shoulder at rest, and settle into the same
        // shoulder line on the last frame of each returning clip.
        let rest = match clip {
            SPRINT | STOMP => 0.,
            0 => 1.,
            _ => 1. - ease(input.phase.min(1. - input.phase) / 0.1),
        };
        let bank = bank + 0.083 * rest + idle_bank;
        let hinge = match input.clip as u32 {
            1..=5 | 7 | 8 | SPRINT | STOMP | RECOIL => k[3] - (0.22 + (READY[3] - 0.22) * rest),
            _ => 0.,
        };
        let spine = Q::axis(X, 0.4 * bank)
            .then(Q::axis(Y, (k[4] + k[5]) * 0.5))
            .then(Q::axis(Z, -0.48 * k[3] - 0.22 * hinge));
        let chest = Q::axis(X, bank)
            .then(Q::axis(Y, k[5]))
            .then(Q::axis(Z, -k[3]));
        // Track the opponent in the coil and spot the exit of the turn.
        let gaze = k[5] - 0.63 * k[5].sin();
        let snap = if clip == RECOIL {
            let t = input.phase;
            0.77 * (ease((t - 0.07) / 0.12) - ease((t - 0.26) / 0.21))
                - 0.26 * (ease((t - 0.39) / 0.16) - ease((t - 0.58) / 0.23))
        } else {
            0.
        };
        let head = Q::axis(Z, snap - 0.23 * k[3]).then(Q::axis(Y, gaze));
        let mut feet = input.feet.map(|p| p + Y * ANKLE);
        let mut ankles = [Q::axis(Y, pivot), ID];
        let mut sway = 0.;
        if let Some(g) = gait {
            sway = g.sway;
            for (i, (offset, pitch)) in g.feet.into_iter().enumerate() {
                feet[i] = input.root + offset + Y * ANKLE;
                ankles[i] = pitch;
            }
        }
        let offsets = [5, 8].map(|j| pelvis.rotate(BIND[j] - BIND[0]));
        let mut hips = input.root + V(k[1], HIP - k[2], sway);
        // Constrain horizontal travel first, then lower the pelvis to the
        // intersection of both reach spheres. Targets remain in road space.
        let reach = THIGH + SHIN - 1e-5;
        // As in the stage solve, reserve vertical space for at most
        // about 140 degrees of knee flexion before limiting hip travel.
        let floor = feet[0].1.max(feet[1].1) + 0.34 * reach;
        hips.1 = hips.1.max(floor);
        for i in 0..2 {
            let d = hips + offsets[i] - feet[i];
            let horizontal = V(d.0, 0., d.2);
            let rise = floor - feet[i].1;
            let excess = horizontal.len() - (reach * reach - rise * rise).max(0.).sqrt();
            if excess > 0. {
                hips = hips - horizontal.unit(X) * excess;
            }
        }
        for i in 0..2 {
            let d = hips + offsets[i] - feet[i];
            hips.1 = hips
                .1
                .min(feet[i].1 + (reach * reach - d.0 * d.0 - d.2 * d.2).max(0.).sqrt());
        }
        self.joints[0] = hips;
        self.rotations[..5].copy_from_slice(&[pelvis, spine, chest, head, head]);
        for j in 1..5 {
            self.joints[j] =
                self.joints[j - 1] + self.rotations[j - 1].rotate(BIND[j] - BIND[j - 1]);
        }
        // A forward pole keeps each shin folding back in the plane
        // through its own hip and ankle, including wide landings.
        for i in 0..2 {
            let root = hips + offsets[i];
            let pole = if i == 0 {
                X - Z * (0.58 * pivot.sin())
            } else {
                X
            };
            self.limb(5 + 3 * i, root, feet[i], root + pole, ankles[i]);
        }
        let shoulder = |j: usize| chest.rotate(BIND[j] - BIND[2]);
        let near = self.joints[2] + shoulder(11);
        let far = self.joints[2] + shoulder(14);
        let yaw = Q::axis(Y, k[5]);
        let mut target = near + yaw.rotate(V(k[6], k[7], k[8]));
        let mut sweep = k[10] + k[5];
        let mut pitch = k[9];
        if clip == RECOIL {
            target = (near + far) * 0.5 + V(k[6], k[7], k[8]);
            sweep = k[10];
        }
        if slam && (0.48..=1.).contains(&input.phase) {
            let t = input.phase;
            let release = ease((t - 0.849) / 0.131);
            let lock = ease((t - 0.48) / 0.08) * (1. - release);
            // Lift the rim clear before the wrist starts to draw it back.
            let clearance =
                0.052 * ease((t - 0.835) / 0.095) + 0.024 * (1. - ease((t - 0.515) / 0.045));
            let pin = V(input.root.0 + 0.68, clearance, input.root.2);
            let aim = (pin - target).unit(X);
            target = target.mix(pin - aim * BLADE, lock);
            pitch += (aim.1.clamp(-1., 1.).asin() - pitch) * lock;
            sweep += ((-aim.2).atan2(aim.0) - sweep) * lock;
        }
        let grip = Q::axis(Z, pitch).then(Q::axis(Y, sweep));
        self.limb(
            11,
            near,
            target,
            near + yaw.rotate(V(-0.42, -0.56, 0.46).mix(V(-0.25, -0.23, 0.51), rest)),
            grip,
        );
        self.joints[17] = self.joints[13];
        self.rotations[17] = grip;
        self.rotations[18] = grip;
        self.joints[18] = self.joints[17] + grip.rotate(X * BLADE);
        // In middle guard the trailing palm follows the pommel through
        // the whole parry. The renderer adds the skin's palm thickness.
        let support = if matches!(clip, 5 | RECOIL) { 1. } else { rest };
        let pommel = self.joints[13] - grip.rotate(X * 0.094);
        // Sweep the counterarm outside the leading knee as the shoulders
        // turn away from the target, keeping the tusks clear of the fist.
        let spread = if slam {
            ease(input.phase / 0.15) * (1. - ease((input.phase - 0.22) / 0.14))
        } else {
            0.
        };
        let inward = -0.055 + 0.12 * rest - 0.17 * spread;
        let free = far + yaw.rotate(V(k[11], k[12], inward));
        // Aim behind the wrist on a low guard and underneath it on
        // extension. A small outward bias clears the side of the jacket.
        let pole =
            V(k[12].min(-0.045), -k[11].max(0.04), -0.094).mix(V(-0.51, -0.45, -0.18), support);
        self.limb(
            14,
            far,
            free.mix(pommel, support),
            far + yaw.rotate(pole),
            ID,
        );
        // Open the thumb side as the arm reaches forward. Let the palm
        // trail along the forearm on the outward sweep of the counterarm.
        let guard = ease((k[11] + 0.04) / 0.24);
        self.rotations[16] = Q::axis(Y, -0.26 * guard)
            .then(Q::axis(X, -0.12 - 0.18 * guard))
            .then(Q::axis(Z, -0.14 + 0.41 * guard))
            .then(self.rotations[15])
            .blend(grip, support);
    }
    fn update(&mut self, dt: f64) {
        let current = self.input.frame;
        if current.clip as u32 == PAUSED {
            return;
        }
        let prev = self.previous;
        self.previous = current;
        if !self.input.strands.iter().any(|s| s.length > 0.) {
            self.pose(current);
            return;
        }
        let ticks = self.carry + dt * 120.;
        let steps = (ticks + 1e-9).floor() as usize;
        // Sample the authored curve at each fixed tick. Interpolating only
        // the two end positions cuts corners during a rapid turn.
        for k in 1..=steps {
            let f = ((k as f64 - self.carry) / (dt * 120.)) as f32;
            let mut frame = current;
            if f < 1. {
                if prev.clip == current.clip {
                    let mut delta = current.phase - prev.phase;
                    if matches!(current.clip as u32, 0 | SPRINT | STOMP) {
                        // Take the short path through the looping pose.
                        delta -= delta.round();
                    }
                    frame.phase = prev.phase + delta * f;
                }
                frame.root = prev.root.mix(current.root, f);
                frame.feet = std::array::from_fn(|i| prev.feet[i].mix(current.feet[i], f));
            }
            self.pose(frame);
            self.cloth(prev.wind.mix(current.wind, f), true);
        }
        self.carry = (ticks - steps as f64).max(0.);
        if steps == 0 || self.carry > 1e-9 {
            self.pose(current);
            self.cloth(current.wind, false);
        }
    }
    fn cloth(&mut self, wind: V, integrate: bool) {
        for (i, s) in self.input.strands.iter().copied().enumerate() {
            if s.length <= 0. {
                continue;
            }
            let j = (s.parent as usize).min(JOINTS - 1);
            let root = self.joints[j] + self.rotations[j].rotate(s.offset);
            let dir = s.direction.unit(Y * (-1.));
            let rest = self.rotations[j].rotate(dir);
            let strand = &mut self.chains[i];
            strand.advance(s, root, rest, wind, integrate);
            for l in 0..LINKS {
                let b = JOINTS + i * LINKS + l;
                self.bind[b] = BIND[j] + s.offset + dir * (s.length * 0.25 * l as f32);
                self.joints[b] = strand.points[l];
                self.rotations[b] =
                    Q::arc(dir, (strand.points[l + 1] - strand.points[l]).unit(rest));
            }
        }
    }
    // Dual-quaternion skinning. Blend rigid transforms in the same hemisphere
    // to avoid the radial collapse of linearly blended matrices on deep bends.
    fn deform(&self, m: &mut Mesh) {
        for i in 0..m.count {
            let ids = m.bones[i].map(|x| x as usize);
            let weights = m.weights[i];
            let pair = |j: usize| {
                let r = self.rotations[j];
                let d = self.joints[j] - r.rotate(self.bind[j]);
                (r, r.then(Q(d, 0.)))
            };
            let (r, d) = pair(ids[0]);
            let mut v = r.0 * weights[0];
            let mut f = r.1 * weights[0];
            let mut dual = Q(d.0 * weights[0], d.1 * weights[0]);
            for j in 1..4 {
                if weights[j] == 0. {
                    continue;
                }
                let (s, e) = pair(ids[j]);
                let w = if r.0.dot(s.0) + r.1 * s.1 < 0. {
                    -weights[j]
                } else {
                    weights[j]
                };
                v = v + s.0 * w;
                f += s.1 * w;
                dual = Q(dual.0 + e.0 * w, dual.1 + e.1 * w);
            }
            let inv = 1. / (v.dot(v) + f * f).sqrt();
            let q = Q(v * inv, f * inv);
            let offset = Q(q.0 * (-1.), q.1).then(dual).0 * inv;
            m.bent[i] = q.rotate(m.pos[i]) + offset;
            m.bent_normal[i] = q.rotate(m.normal[i]);
        }
    }
}

const CAP: usize = 64;
thread_local! {
    static RIGS:RefCell<[Rig;CAP]>=const {RefCell::new([NEW;CAP])};
}
#[no_mangle]
pub extern "C" fn rig_alloc() -> usize {
    RIGS.with_borrow_mut(|pool| {
        let Some(i) = pool.iter().position(|r| !r.active) else {
            return 0;
        };
        pool[i] = NEW;
        pool[i].active = true;
        pool[i].input.frame.feet = [V(-0.178, 0., 0.056), V(0.166, 0., -0.056)];
        pool[i].rotations.fill(ID);
        pool[i].bind[..JOINTS].copy_from_slice(&BIND);
        pool[i].update(0.);
        i + 1
    })
}
fn with_rig(h: usize, op: impl FnOnce(&mut Rig) -> usize) -> usize {
    RIGS.with_borrow_mut(|pool| {
        pool.get_mut(h.wrapping_sub(1))
            .filter(|r| r.active)
            .map(op)
            .unwrap_or(0)
    })
}
#[no_mangle]
pub extern "C" fn rig_free(h: usize) {
    with_rig(h, |r| {
        r.active = false;
        0
    });
}
#[no_mangle]
pub extern "C" fn rig_reset(h: usize) {
    with_rig(h, |r| {
        r.chains = [CHAIN; STRANDS];
        r.carry = 0.;
        r.poles = [ZERO; 4];
        r.update(0.);
        0
    });
}
#[no_mangle]
pub extern "C" fn rig_buffer(h: usize, id: usize) -> usize {
    with_rig(h, |r| match id {
        0 => &r.input as *const Input as usize,
        1 => r.joints.as_ptr() as usize,
        2 => r.rotations.as_ptr() as usize,
        3..=14 => r.chains[id - 3].points.as_ptr() as usize,
        _ => 0,
    })
}
#[no_mangle]
pub extern "C" fn rig_update_batch(dt: f64) {
    if !(0.0..=1.0).contains(&dt) {
        return;
    }
    RIGS.with_borrow_mut(|pool| {
        for r in pool.iter_mut().filter(|r| r.active) {
            r.update(dt)
        }
    });
}
#[no_mangle]
pub extern "C" fn rig_skin(h: usize) -> bool {
    with_rig(h, |r| {
        MESH.with_borrow_mut(|m| {
            if m.bones[..m.count]
                .iter()
                .any(|ids| ids.iter().any(|&j| j as usize >= BONES))
            {
                return 0;
            }
            r.deform(m);
            1
        })
    }) != 0
}

// Standalone IK workspace for custom skeletons. The last vector caches
// the bend plane across calls and may be seeded by the caller.
thread_local! {
    static LIMB:RefCell<[V;6]>=const {RefCell::new([ZERO;6])};
}
#[no_mangle]
pub extern "C" fn limb_buffer() -> usize {
    LIMB.with_borrow(|p| p.as_ptr() as usize)
}
#[no_mangle]
pub extern "C" fn solve_ik(a: f32, b: f32) {
    LIMB.with_borrow_mut(|p| {
        let (mid, end) = ik(p[0], p[1], p[2], a, b, &mut p[5]);
        p[3] = mid;
        p[4] = end;
    })
}
