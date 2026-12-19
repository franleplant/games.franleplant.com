// Ordered CSG in bind space. Grid samples, dual vertices and command lists
// all live in fixed Wasm storage. Only the final Mesh is visible to the host.
use super::{ease, Mesh, RefCell, M, MESH, N, Q, V, X, Y, Z, ZERO};

const SAMPLES: usize = 1 << 20;
const COMMANDS: usize = 256;
const TILE: usize = 8;
type Mask = [u64; COMMANDS / 64];

#[derive(Clone, Copy)]
enum Shape {
    Capsule {
        axis: V,
        length: f32,
        radius: f32,
        slope: f32,
        cosine: f32,
    },
    Ellipsoid {
        inv: V,
        min_radius: f32,
    },
    Box {
        core: V,
        radius: f32,
    },
}
#[derive(Clone, Copy)]
struct Brush {
    shape: Shape,
    origin: V,
    frame: [V; 3],
    half_height: f32,
    lo: V,
    hi: V,
    op: u32,
    k: f32,
    color: V,
    material: u32,
    bones: [u8; 2],
}
const EMPTY: Brush = Brush {
    shape: Shape::Capsule {
        axis: ZERO,
        length: 0.,
        slope: 0.,
        cosine: 0.,
        radius: 0.,
    },
    origin: ZERO,
    frame: [ZERO; 3],
    half_height: 0.,
    lo: ZERO,
    hi: ZERO,
    op: 0,
    k: 0.,
    color: ZERO,
    material: 0,
    bones: [0; 2],
};

impl V {
    fn abs(self) -> V {
        V(self.0.abs(), self.1.abs(), self.2.abs())
    }
    fn product(self, b: V) -> V {
        V(self.0 * b.0, self.1 * b.1, self.2 * b.2)
    }
    fn smallest(self) -> f32 {
        self.0.min(self.1).min(self.2)
    }
    fn largest(self) -> f32 {
        self.0.max(self.1).max(self.2)
    }
}

impl Brush {
    fn oriented(shape: Shape, origin: V, size: V, rotation: V) -> Self {
        // Intrinsic XYZ radians, matching Three's default Euler order.
        let q = Q::axis(Z, rotation.2)
            .then(Q::axis(Y, rotation.1))
            .then(Q::axis(X, rotation.0));
        let frame = [q.rotate(X), q.rotate(Y), q.rotate(Z)];
        let extent = frame[0].abs() * size.0 + frame[1].abs() * size.1 + frame[2].abs() * size.2;
        Self {
            shape,
            origin,
            frame,
            half_height: size.1,
            lo: origin - extent,
            hi: origin + extent,
            ..EMPTY
        }
    }

    #[inline(always)]
    fn distance(&self, p: V) -> f32 {
        let v = p - self.origin;
        match self.shape {
            Shape::Capsule {
                axis,
                length,
                radius,
                slope,
                cosine,
            } => {
                // Tangency planes of the two spherical caps, including taper.
                let y = axis.dot(v);
                let x = (v - axis * y).len();
                let t = y * cosine - x * slope;
                if t <= 0. {
                    v.len() - radius
                } else if t >= length * cosine {
                    (v - axis * length).len() - (radius - slope * length)
                } else {
                    x * cosine + y * slope - radius
                }
            }
            Shape::Ellipsoid { inv, min_radius } => {
                let local = V(
                    v.dot(self.frame[0]),
                    v.dot(self.frame[1]),
                    v.dot(self.frame[2]),
                );
                let q = local.product(inv);
                let l = q.len();
                // First-order Euclidean distance to the implicit quadric.
                if l < 1e-6 {
                    -min_radius
                } else {
                    l * (l - 1.) / q.product(inv).len()
                }
            }
            Shape::Box { core, radius } => {
                let d = V(
                    v.dot(self.frame[0]),
                    v.dot(self.frame[1]),
                    v.dot(self.frame[2]),
                )
                .abs()
                    - core;
                V(d.0.max(0.), d.1.max(0.), d.2.max(0.)).len() + d.largest().min(0.) - radius
            }
        }
    }

    fn bone_mix(&self, p: V) -> f32 {
        if self.bones[0] == self.bones[1] {
            return 0.;
        }
        let v = p - self.origin;
        match self.shape {
            Shape::Capsule { axis, length, .. } if length > 0. => ease(axis.dot(v) / length),
            Shape::Capsule { .. } => 0.,
            _ => ease(0.5 + 0.5 * v.dot(self.frame[1]) / self.half_height),
        }
    }

    // Return both the field value and the new brush's interpolation weight.
    #[inline(always)]
    fn combine(&self, a: f32, mut b: f32) -> (f32, f32) {
        if self.op == 1 {
            b = -b;
        }
        let sign = if self.op == 1 || self.op == 3 {
            -1.
        } else {
            1.
        };
        let delta = (a - b) * sign;
        if delta >= self.k {
            return (b, 1.);
        }
        if delta <= -self.k {
            return (a, 0.);
        }
        let h = 0.5 + 0.5 * delta / self.k;
        (a + (b - a) * h - sign * self.k * h * (1. - h), h)
    }
}

struct Sculpt {
    start: V,
    step: V,
    size: [usize; 3],
    count: usize,
    commands: [Brush; COMMANDS],
    grid: [f32; SAMPLES],
    cell: [u16; SAMPLES],
    masks: [Mask; 8192],
}
thread_local! {
    static SCULPT: RefCell<Sculpt> = const { RefCell::new(Sculpt {
        start: ZERO, step: ZERO, size: [0;3], count: 0, commands: [EMPTY;COMMANDS],
        grid: [0.;SAMPLES], cell: [0;SAMPLES], masks: [[0;COMMANDS/64];8192],
    }) };
}

#[no_mangle]
pub extern "C" fn sdf_begin(
    x: f32,
    y: f32,
    z: f32,
    ex: f32,
    ey: f32,
    ez: f32,
    nx: usize,
    ny: usize,
    nz: usize,
) -> bool {
    let dims = [nx, ny, nz];
    if !dims.iter().all(|n| (4..=256).contains(n)) || nx * ny * nz > SAMPLES {
        return false;
    }
    let step = V(
        (ex - x) / (nx - 1) as f32,
        (ey - y) / (ny - 1) as f32,
        (ez - z) / (nz - 1) as f32,
    );
    if !(step.smallest() > 0. && step.largest().is_finite()) {
        return false;
    }
    SCULPT.with_borrow_mut(|s| {
        s.start = V(x, y, z);
        s.step = step;
        s.size = dims;
        s.count = 0;
    });
    super::begin_mesh();
    true
}

fn push(mut b: Brush, op: u32, k: f32, rgb: u32, mat: u32, a: u8, c: u8) -> bool {
    SCULPT.with_borrow_mut(|s| {
        if s.count == COMMANDS || s.size[0] == 0 || op > 4 || k < 0. {
            return false;
        }
        b.op = op;
        b.k = if op == 2 { 0. } else { k };
        b.color = V(
            (rgb >> 16 & 255) as f32,
            (rgb >> 8 & 255) as f32,
            (rgb & 255) as f32,
        ) * (1. / 255.);
        b.material = mat;
        b.bones = [a, c];
        s.commands[s.count] = b;
        s.count += 1;
        true
    })
}

#[no_mangle]
pub extern "C" fn sdf_capsule(
    ax: f32,
    ay: f32,
    az: f32,
    bx: f32,
    by: f32,
    bz: f32,
    ra: f32,
    rb: f32,
    op: u32,
    k: f32,
    rgb: u32,
    mat: u32,
    a: u8,
    b: u8,
) -> bool {
    let (p, q) = (V(ax, ay, az), V(bx, by, bz));
    let length = (q - p).len();
    if ra.min(rb) < 0. || ra.max(rb) <= 0. {
        return false;
    }
    // A short, steep taper is exactly the larger endpoint sphere.
    let (origin, length, slope) = if length <= (ra - rb).abs() {
        (if ra >= rb { p } else { q }, 0., 0.)
    } else {
        (p, length, (ra - rb) / length)
    };
    let shape = Shape::Capsule {
        axis: (q - p).unit(Y),
        length,
        radius: if length == 0. { ra.max(rb) } else { ra },
        slope,
        cosine: (1. - slope * slope).sqrt(),
    };
    let lo = V(
        (ax - ra).min(bx - rb),
        (ay - ra).min(by - rb),
        (az - ra).min(bz - rb),
    );
    let hi = V(
        (ax + ra).max(bx + rb),
        (ay + ra).max(by + rb),
        (az + ra).max(bz + rb),
    );
    push(
        Brush {
            shape,
            origin,
            lo,
            hi,
            ..EMPTY
        },
        op,
        k,
        rgb,
        mat,
        if length == 0. && rb > ra { b } else { a },
        b,
    )
}
#[no_mangle]
pub extern "C" fn sdf_ellipsoid(
    x: f32,
    y: f32,
    z: f32,
    rx: f32,
    ry: f32,
    rz: f32,
    u: f32,
    v: f32,
    w: f32,
    op: u32,
    k: f32,
    rgb: u32,
    mat: u32,
    a: u8,
    b: u8,
) -> bool {
    let size = V(rx, ry, rz);
    if size.smallest() <= 0. {
        return false;
    }
    let shape = Shape::Ellipsoid {
        inv: V(1. / rx, 1. / ry, 1. / rz),
        min_radius: size.smallest(),
    };
    push(
        Brush::oriented(shape, V(x, y, z), size, V(u, v, w)),
        op,
        k,
        rgb,
        mat,
        a,
        b,
    )
}
#[no_mangle]
pub extern "C" fn sdf_box(
    x: f32,
    y: f32,
    z: f32,
    hx: f32,
    hy: f32,
    hz: f32,
    r: f32,
    u: f32,
    v: f32,
    w: f32,
    op: u32,
    k: f32,
    rgb: u32,
    mat: u32,
    a: u8,
    b: u8,
) -> bool {
    let size = V(hx, hy, hz);
    if size.smallest() <= 0. || r < 0. || r > size.smallest() {
        return false;
    }
    let shape = Shape::Box {
        core: size - V(r, r, r),
        radius: r,
    };
    push(
        Brush::oriented(shape, V(x, y, z), size, V(u, v, w)),
        op,
        k,
        rgb,
        mat,
        a,
        b,
    )
}

// Corner bits are XYZ in increasing order.
const EDGES: [(usize, usize); 12] = [
    (0, 1),
    (2, 3),
    (4, 5),
    (6, 7),
    (0, 2),
    (1, 3),
    (4, 6),
    (5, 7),
    (0, 4),
    (1, 5),
    (2, 6),
    (3, 7),
];
fn ambiguous(mask: u8) -> u8 {
    // Alternating face signs give a four-way dual edge. Opposite isolated
    // corners give two sheets sharing just one vertex. Separate them before
    // meshing, removing the shallowest implicated inside sample.
    for face in [0x0f, 0xf0, 0x33, 0xcc, 0x55, 0xaa] {
        let bits = mask & face;
        if matches!(
            bits,
            0x09 | 0x06 | 0x90 | 0x60 | 0x21 | 0x12 | 0x84 | 0x48 | 0x41 | 0x14 | 0x82 | 0x28
        ) {
            return bits;
        }
    }
    if matches!(mask, 0x81 | 0x42 | 0x24 | 0x18 | 0x7e | 0xbd | 0xdb | 0xe7) {
        mask
    } else {
        0
    }
}

impl Sculpt {
    fn tile(&self, x: usize, y: usize, z: usize) -> usize {
        x + self.size[0].div_ceil(TILE) * (y + self.size[1].div_ceil(TILE) * z)
    }

    fn rasterize(&mut self) {
        let [nx, ny, nz] = self.size;
        self.grid[..nx * ny * nz].fill(f32::INFINITY);
        let last = self.tile((nx - 1) / TILE, (ny - 1) / TILE, (nz - 1) / TILE);
        self.masks[..=last].fill([0; COMMANDS / 64]);
        let brushes = &self.commands[..self.count];
        let blend = brushes
            .iter()
            .filter(|b| b.op == 0)
            .map(|b| b.k)
            .fold(0., f32::max);
        for (id, b) in brushes.iter().enumerate() {
            // Pad for later smooth unions, smoothing, projection and gradient
            // stencils. Intersections also cut *outside* their own bounds.
            let pad = 2. * self.step.len() + blend.max(b.k);
            let range = |lo: f32, hi: f32, start: f32, step: f32, n: usize| {
                if b.op == 3 {
                    return 0..n;
                }
                let low = ((lo - pad - start) / step) as usize;
                let high = (((hi + pad - start) / step).ceil() as usize).saturating_add(1);
                low.min(n)..high.min(n)
            };
            let xs = range(b.lo.0, b.hi.0, self.start.0, self.step.0, nx);
            let ys = range(b.lo.1, b.hi.1, self.start.1, self.step.1, ny);
            let zs = range(b.lo.2, b.hi.2, self.start.2, self.step.2, nz);
            for z in zs.start / TILE..zs.end.div_ceil(TILE) {
                for y in ys.start / TILE..ys.end.div_ceil(TILE) {
                    for x in xs.start / TILE..xs.end.div_ceil(TILE) {
                        let tile = self.tile(x, y, z);
                        self.masks[tile][id / 64] |= 1 << (id % 64);
                    }
                }
            }
            if b.op == 4 {
                continue;
            }
            for z in zs {
                let pz = self.start.2 + self.step.2 * z as f32;
                for y in ys.clone() {
                    let py = self.start.1 + self.step.1 * y as f32;
                    let row = nx * (z * ny + y);
                    for (j, d) in self.grid[row + xs.start..row + xs.end]
                        .iter_mut()
                        .enumerate()
                    {
                        let p = V(self.start.0 + self.step.0 * (xs.start + j) as f32, py, pz);
                        *d = b.combine(*d, b.distance(p)).0;
                    }
                }
            }
        }
    }

    fn nets(&mut self, m: &mut Mesh) -> Result<(), i32> {
        let [nx, ny, nz] = self.size;
        let layer = nx * ny;
        let offsets = [
            0,
            1,
            nx,
            nx + 1,
            layer,
            layer + 1,
            layer + nx,
            layer + nx + 1,
        ];
        let corners =
            offsets.map(|i| V((i % nx) as f32, ((i / nx) % ny) as f32, (i / layer) as f32));
        loop {
            m.count = 0;
            m.used = 0;
            let mut repair = false;
            for z in 0..nz - 1 {
                for y in 0..ny - 1 {
                    let row = layer * z + nx * y;
                    let column = |g: &[f32], j: usize| {
                        (g[j] < 0.) as u8
                            | (((g[j + nx] < 0.) as u8) << 2)
                            | (((g[j + layer] < 0.) as u8) << 4)
                            | (((g[j + layer + nx] < 0.) as u8) << 6)
                    };
                    let mut right = column(&self.grid, row);
                    for x in 0..nx - 1 {
                        let i = row + x;
                        let left = right;
                        right = column(&self.grid, i + 1);
                        let mask = left | (right << 1);
                        if mask == 0 {
                            continue;
                        }
                        if (x == 0 && left != 0)
                            || (x == nx - 2 && right != 0)
                            || (y == 0 && mask & 0x33 != 0)
                            || (y == ny - 2 && mask & 0xcc != 0)
                            || (z == 0 && mask & 0x0f != 0)
                            || (z == nz - 2 && mask & 0xf0 != 0)
                        {
                            return Err(-2);
                        }
                        if mask == 255 {
                            continue;
                        }
                        let mut bad = ambiguous(mask);
                        if bad != 0 {
                            let mut best = i + offsets[bad.trailing_zeros() as usize];
                            while bad != 0 {
                                let j = i + offsets[bad.trailing_zeros() as usize];
                                if self.grid[j] > self.grid[best] {
                                    best = j;
                                }
                                bad &= bad - 1;
                            }
                            self.grid[best] = -self.grid[best];
                            right = column(&self.grid, i + 1);
                            repair = true;
                        }
                        if repair {
                            continue;
                        }
                        if m.count == N {
                            return Err(-1);
                        }
                        let mut sum = ZERO;
                        let mut n = 0;
                        for (a, b) in EDGES {
                            if ((mask >> a) ^ (mask >> b)) & 1 == 0 {
                                continue;
                            }
                            let u = self.grid[i + offsets[a]];
                            let v = self.grid[i + offsets[b]];
                            sum = sum + corners[a].mix(corners[b], u / (u - v));
                            n += 1;
                        }
                        let local = V(x as f32, y as f32, z as f32) + sum * (1. / n as f32);
                        self.cell[i] = m.count as u16;
                        m.pos[m.count] = self.start + local.product(self.step);
                        m.source[m.count] = self.tile(x / TILE, y / TILE, z / TILE) as u32;
                        m.count += 1;
                        // Emit once per sign-changing primal edge. Its other
                        // three incident cells precede this one in scan order.
                        for (bit, u, v) in [(2, nx, layer), (4, layer, 1), (16, 1, nx)] {
                            if (mask & 1 != 0) == (mask & bit != 0) {
                                continue;
                            }
                            if m.used + 6 > M {
                                return Err(-1);
                            }
                            let (u, v) = if mask & 1 != 0 { (u, v) } else { (v, u) };
                            let [a, b, c, d] =
                                [i, i - u, i - u - v, i - v].map(|j| self.cell[j] as u32);
                            m.indices[m.used..m.used + 6].copy_from_slice(&[a, b, c, a, c, d]);
                            m.used += 6;
                        }
                    }
                }
            }
            if !repair {
                return Ok(());
            }
        }
    }
}

fn taubin(m: &mut Mesh) {
    // Walk the four directed sides of each quad, ignoring its diagonal.
    for factor in [0.5, -0.53] {
        m.bent[..m.count].fill(ZERO);
        m.next[..m.count].fill(0);
        for q in m.indices[..m.used].chunks_exact(6) {
            for (a, b) in [(q[0], q[1]), (q[1], q[2]), (q[2], q[5]), (q[5], q[0])] {
                let i = a as usize;
                m.bent[i] = m.bent[i] + m.pos[b as usize];
                m.next[i] += 1;
            }
        }
        for i in 0..m.count {
            m.pos[i] = m.pos[i].mix(m.bent[i] * (1. / m.next[i] as f32), factor);
        }
    }
}

#[derive(Default)]
struct Pigment {
    color: V,
    material: u32,
    ids: [u8; 4],
    weights: [f32; 4],
}
impl Pigment {
    fn apply(&mut self, b: &Brush, p: V, h: f32) {
        if h == 0. {
            return;
        }
        // Separate the paint edge from the broad geometric blend of a
        // muscle or pelt. Explicit paint brushes keep their authored falloff.
        let pigment = if b.op == 4 { h } else { ease((h - 0.25) * 2.) };
        self.color = self.color.mix(b.color, pigment);
        if h >= 0.5 {
            self.material = b.material;
        }
        if b.op == 4 {
            return;
        }
        let t = b.bone_mix(p);
        let mut ids = [0; 6];
        let mut weights = [0.; 6];
        ids[..4].copy_from_slice(&self.ids);
        for j in 0..4 {
            weights[j] = self.weights[j] * (1. - h);
        }
        for (id, w) in [(b.bones[0], (1. - t) * h), (b.bones[1], t * h)] {
            if w == 0. {
                continue;
            }
            let j = (0..6)
                .find(|&j| ids[j] == id && weights[j] > 0.)
                .unwrap_or_else(|| weights.iter().position(|&w| w == 0.).unwrap());
            ids[j] = id;
            weights[j] += w;
        }
        let mut total = 0.;
        for j in 0..4 {
            let mut best = j;
            for k in j + 1..6 {
                if weights[k] > weights[best] {
                    best = k;
                }
            }
            weights.swap(j, best);
            ids.swap(j, best);
            self.ids[j] = if weights[j] > 0. { ids[j] } else { 0 };
            total += weights[j];
        }
        for j in 0..4 {
            self.weights[j] = weights[j] / total;
        }
    }
}

impl Sculpt {
    // Evaluate the whole central-difference stencil in command order so the
    // center, six neighbors and pigment share one walk of the tile's mask.
    fn stencil<const ATTR: bool>(
        &self,
        mask: &Mask,
        p: V,
        r: f32,
        attrs: &mut Pigment,
    ) -> (f32, V, f32) {
        let points = [
            p,
            p + X * r,
            p - X * r,
            p + Y * r,
            p - Y * r,
            p + Z * r,
            p - Z * r,
        ];
        let mut d = [f32::INFINITY; 7];
        for (word, &bits) in mask[..self.count.div_ceil(64)].iter().enumerate() {
            let mut pending = bits;
            while pending != 0 {
                let b = &self.commands[word * 64 + pending.trailing_zeros() as usize];
                pending &= pending - 1;
                if b.op == 4 {
                    if ATTR {
                        let dist = b.distance(p);
                        let h = if b.k > 0. {
                            ease(0.5 - dist / b.k)
                        } else {
                            (dist <= 0.) as u8 as f32
                        };
                        attrs.apply(b, p, h);
                    }
                    continue;
                }
                for j in 0..7 {
                    let (v, h) = b.combine(d[j], b.distance(points[j]));
                    d[j] = v;
                    // Cuts expose the underlying tissue and preserve its skeleton.
                    if ATTR && j == 0 && (b.op == 0 || b.op == 2) {
                        attrs.apply(b, p, h);
                    }
                }
            }
        }
        let grad = V(d[1] - d[2], d[3] - d[4], d[5] - d[6]).unit(Y);
        let lap = d[1..].iter().map(|v| v - d[0]).sum::<f32>() / r;
        (d[0], grad, lap)
    }

    fn finish(&self, m: &mut Mesh) {
        let step = self.step.smallest();
        for i in 0..m.count {
            let mask = &self.masks[m.source[i] as usize];
            let mut p = m.pos[i];
            let mut attrs = Pigment::default();
            let (d, grad, _) = self.stencil::<false>(mask, p, 0.35 * step, &mut attrs);
            p = p - grad * d.clamp(-step, step);
            // Keep the normal stencil inside one cell across a bevel. The
            // projection stencil above is independent of the ink bake.
            let (_, normal, lap) = self.stencil::<true>(mask, p, 0.48 * step, &mut attrs);
            // A narrow groove must turn inward by a substantial fraction
            // of a cell. Gentle saddle points on joined muscles stay clear.
            // A cut between rigid plates casts a shadow even at a shallow
            // angle. Require a tighter radius before darkening soft tissue.
            let (onset, width) = match attrs.material {
                5 | 6 | 7 => (0.072, 0.16),
                0 | 12 => (0.095, 0.19),
                3 => (0.135, 0.23),
                _ => (0.115, 0.185),
            };
            let valley = ease((-lap - onset) / width);
            // Match model-kit material IDs. Matte pigments carry no
            // polish. Separate the narrower ground steel lobe from gilt.
            let gloss = match attrs.material {
                0 | 1 => 0.,
                2 => 0.65,
                5 => 0.82,
                6 => 0.96,
                7 => 0.87,
                12 => 0.31,
                _ => 0.24,
            };
            m.pos[i] = p;
            m.normal[i] = normal;
            m.color[i] = attrs.color;
            m.surface[i] = V(1. - valley, gloss, attrs.material as f32);
            m.bent[i] = ZERO;
            m.bones[i] = attrs.ids;
            m.weights[i] = attrs.weights;
            m.next[i] = i as u32;
            m.source[i] = i as u32;
        }
        // A drawn crease continues through adjacent cells. Find the two
        // strongest neighbours, including BOTH diagonals so a slanting fold
        // gets the same support whichever way its quads were triangulated.
        // Only visit the outgoing edge and opposite corner of each quad.
        for q in m.indices[..m.used].chunks_exact(6) {
            let ring = [q[0], q[1], q[2], q[5]];
            for j in 0..4 {
                let i = ring[j] as usize;
                let best = &mut m.bent[i];
                for offset in [1, 2] {
                    let other = ring[(j + offset) % 4] as usize;
                    let v = 1. - m.surface[other].0;
                    // Confirm the concavity on the projected mesh. Across a
                    // crease the normals converge. A convex rim diverges.
                    let edge = (m.pos[other] - m.pos[i]).unit(ZERO);
                    let turn = (m.normal[i] - m.normal[other]).dot(edge);
                    best.2 = best.2.max(turn);
                    best.1 = best.1.max(v.min(best.0));
                    best.0 = best.0.max(v);
                }
            }
        }
        for i in 0..m.count {
            let V(a, b, turn) = m.bent[i];
            // Stronger response along a continuous seam than at the end
            // of a single pair of dark samples.
            let support = ease((0.24 * a + 0.76 * b) / 0.58);
            let crease = support * ease((turn - 0.18) / 0.34);
            // Retain shallow occlusion at an isolated dimple, never black ink.
            let cavity = (1. - m.surface[i].0) * (0.16 + 0.84 * crease);
            // A polished plate reflects very little sky in a recess.
            // Retain softer contact in fabric and muscle valleys without
            // drawing a hard contour around every convex muscle.
            let occlusion = match m.surface[i].2 as u32 {
                5..=7 => cavity.max(0.81 * support * ease((turn - 0.09) / 0.29)),
                0 => cavity.max(0.53 * support * ease((turn - 0.16) / 0.39)),
                12 => cavity.max(0.42 * support * ease((turn - 0.13) / 0.4)),
                1 => cavity.max(0.30 * support * ease((turn - 0.16) / 0.41)),
                3 => 0.82 * cavity,
                _ => cavity,
            };
            m.surface[i].0 = 1. - occlusion;
        }
    }
}

#[no_mangle]
pub extern "C" fn sdf_extract() -> i32 {
    SCULPT.with_borrow_mut(|s| {
        MESH.with_borrow_mut(|m| {
            if s.count == 0 {
                return 0;
            }
            s.rasterize();
            if let Err(code) = s.nets(m) {
                m.count = 0;
                m.used = 0;
                return code;
            }
            taubin(m);
            s.finish(m);
            m.count as i32
        })
    })
}
