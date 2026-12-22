//! Embedded glTF 2.0 triangle meshes. Resolve accessor ranges against both
//! their buffer view and BIN before allocating or decoding a vertex stream.
use super::*;
use glam::{Vec3, Vec4};
use serde_json::Value as Json;
type Result<T> = std::result::Result<T, &'static str>;
const REQUIRED: [&str; 22] = [
    "hips", "lumbar", "torso", "neck", "head", "hair", "scarf", "tail", "arm", "elbow", "hand",
    "weapon", "tip", "offArm", "offElbow", "offHand", "thigh", "knee", "foot", "offThigh",
    "offKnee", "offFoot",
];
fn idx(x: &Json) -> Result<usize> {
    x.as_u64()
        .and_then(|v| v.try_into().ok())
        .ok_or("invalid index")
}
fn list(x: &Json) -> Result<&[Json]> {
    x.as_array().map(Vec::as_slice).ok_or("expected array")
}
fn numbers<const N: usize>(x: &Json, mut out: [f64; N]) -> Result<[f64; N]> {
    if !x.is_null() {
        if list(x)?.len() != N {
            return Err("bad vector");
        }
        for (i, v) in out.iter_mut().enumerate() {
            *v = x[i].as_f64().ok_or("bad component")?;
        }
    }
    Ok(out)
}
fn word(b: &[u8]) -> Result<u32> {
    Ok(u32::from_le_bytes(
        b.get(..4).ok_or("truncated word")?.try_into().unwrap(),
    ))
}
fn chunk<'a>(bytes: &mut &'a [u8], tag: &[u8]) -> Result<&'a [u8]> {
    let n = word(bytes)? as usize;
    if bytes.get(4..8) != Some(tag) || n % 4 != 0 || n > bytes.len() - 8 {
        return Err("invalid GLB chunk");
    }
    let (chunk, rest) = bytes.split_at(8 + n);
    *bytes = rest;
    Ok(&chunk[8..])
}
struct File<'a> {
    json: Json,
    bin: &'a [u8],
}
impl File<'_> {
    fn view(&self, index: &Json) -> Result<(&[u8], &Json)> {
        let v = &self.json["bufferViews"][idx(index)?];
        let start = idx(&v["byteOffset"]).unwrap_or(0);
        if v["buffer"] != 0 {
            return Err("external buffer");
        }
        let data = self
            .bin
            .get(start..)
            .and_then(|b| b.get(..idx(&v["byteLength"]).ok()?))
            .ok_or("invalid buffer view")?;
        Ok((data, v))
    }
    fn read(&self, index: &Json, n: usize) -> Result<Vec<f32>> {
        let a = &self.json["accessors"][idx(index)?];
        let (bytes, v) = self.view(&a["bufferView"])?;
        let bytes = bytes
            .get(idx(&a["byteOffset"]).unwrap_or(0)..)
            .ok_or("bad offset")?;
        let kind = idx(&a["componentType"])?;
        let width = match kind {
            5120 | 5121 => 1,
            5122 | 5123 => 2,
            5125 | 5126 => 4,
            _ => return Err("unsupported component"),
        };
        let count = idx(&a["count"])?;
        let stride = idx(&v["byteStride"]).unwrap_or(n * width);
        if a["type"]
            != match n {
                1 => "SCALAR",
                2 => "VEC2",
                3 => "VEC3",
                4 => "VEC4",
                16 => "MAT4",
                _ => unreachable!(),
            }
            || stride < n * width
            || bytes.len() < n * width
            || count == 0
            || count - 1 > (bytes.len() - n * width) / stride
        {
            return Err("bad accessor");
        }
        let mut out = Vec::with_capacity(count * n);
        for row in bytes.chunks(stride).take(count) {
            for b in row[..width * n].chunks_exact(width) {
                let (num, den) = match kind {
                    5120 => (b[0] as i8 as f32, 127.),
                    5121 => (b[0] as f32, 255.),
                    5122 => (i16::from_le_bytes([b[0], b[1]]) as f32, 32767.),
                    5123 => (u16::from_le_bytes([b[0], b[1]]) as f32, 65535.),
                    5125 => (word(b)? as f32, 1.),
                    _ => (f32::from_bits(word(b)?), 1.),
                };
                if !num.is_finite() {
                    return Err("nonfinite attribute");
                }
                out.push(if a["normalized"] == true {
                    (num / den).max(-1.)
                } else {
                    num
                });
            }
        }
        Ok(out)
    }
    fn material(&self, i: usize) -> Result<Material> {
        let m = &self.json["materials"][i];
        let p = &m["pbrMetallicRoughness"];
        let mut maps = [None; 3];
        for (slot, t) in maps.iter_mut().zip([
            &p["baseColorTexture"],
            &p["metallicRoughnessTexture"],
            &m["emissiveTexture"],
        ]) {
            if !t.is_null() {
                let id = idx(&self.json["textures"][idx(&t["index"])?]["source"])?;
                if id >= list(&self.json["images"])?.len() {
                    return Err("bad texture");
                }
                *slot = Some(id);
            }
        }
        Ok(Material {
            name: m["name"].as_str().ok_or("missing material")?.to_lowercase(),
            double: m["doubleSided"] == true,
            blend: m["alphaMode"] == "BLEND",
            maps,
            emission: V::from_array(numbers(&m["emissiveFactor"], [0.; 3])?)
                * m["extensions"]["KHR_materials_emissive_strength"]["emissiveStrength"]
                    .as_f64()
                    .unwrap_or(1.),
        })
    }
    fn geometry(&self, p: &Json, bones: usize) -> Result<Geometry> {
        let a = &p["attributes"];
        let mut g = Geometry {
            material: self.material(idx(&p["material"])?)?,
            ..Default::default()
        };
        for (name, src, n) in [
            ("position", "POSITION", 3),
            ("normal", "NORMAL", 3),
            ("uv", "TEXCOORD_0", 2),
            ("color", "COLOR_0", 4),
            ("skinIndex", "JOINTS_0", 4),
            ("skinWeight", "WEIGHTS_0", 4),
        ] {
            let mut data = self.read(&a[src], n)?;
            if !g.attrs.is_empty() && data.len() / n != g.attrs[0].2.len() / 3 {
                return Err("inconsistent attribute counts");
            }
            if name == "skinIndex"
                && data
                    .iter()
                    .any(|&x| x < 0. || x.fract() != 0. || x as usize >= bones)
            {
                return Err("bad joint");
            }
            if name == "skinWeight" {
                for w in data.chunks_exact_mut(4) {
                    let sum = w.iter().sum::<f32>();
                    if (sum - 1.).abs() > 0.002 || w.iter().any(|x| *x < 0.) {
                        return Err("invalid weights");
                    }
                    for x in w {
                        *x /= sum;
                    }
                }
            }
            g.attrs.push((name, n as i32, data));
        }
        g.indices = self
            .read(&p["indices"], 1)?
            .into_iter()
            .map(|x| x as u32)
            .collect();
        if g.indices.len() % 3 != 0
            || g.indices
                .iter()
                .any(|&x| x as usize >= g.attrs[0].2.len() / 3)
        {
            return Err("bad triangle");
        }
        Ok(g)
    }
}
pub(super) fn parse(bytes: &[u8], key: u32) -> Result<Asset> {
    if bytes.get(..4) != Some(b"glTF")
        || word(&bytes[4..])? != 2
        || word(&bytes[8..])? as usize != bytes.len()
    {
        return Err("invalid GLB header");
    }
    let mut chunks = &bytes[12..];
    let file = File {
        json: serde_json::from_slice(chunk(&mut chunks, b"JSON")?).map_err(|_| "invalid JSON")?,
        bin: chunk(&mut chunks, b"BIN\0")?,
    };
    let j = &file.json;
    if j["asset"]["version"] != "2.0" {
        return Err("unsupported glTF version");
    }
    let mut a = Asset::default();
    for img in list(&j["images"])? {
        a.images.push(file.view(&img["bufferView"])?.0.to_vec());
    }
    let nodes = list(&j["nodes"])?;
    for n in nodes {
        let mut b = Bone::new(n["name"].as_str().unwrap_or(""));
        b.pos = V::from_array(numbers(&n["translation"], [0.; 3])?);
        b.scale = V::from_array(numbers(&n["scale"], [1.; 3])?);
        b.q = Quat::from_array(numbers(&n["rotation"], [0., 0., 0., 1.])?).normalize();
        if b.name.starts_with("train") {
            b.flex = [b.name[5..].parse().unwrap_or(0.), 0.93, 1.];
        }
        // Follower chains carry their cloth row: level, gain and side.
        b.flex = numbers(&n["extras"]["flex"], b.flex)?;
        b.wing = n["extras"]["wing"].as_f64().unwrap_or(0.);
        a.bones.push(b);
    }
    for (i, n) in nodes.iter().enumerate() {
        if let Some(kids) = n["children"].as_array() {
            for k in kids {
                if a.bones
                    .get_mut(idx(k)?)
                    .ok_or("missing child")?
                    .parent
                    .replace(i)
                    .is_some()
                {
                    return Err("duplicate parent");
                }
            }
        }
    }
    for b in &a.bones {
        let mut next = b.parent;
        for _ in 0..nodes.len() {
            let Some(i) = next else { break };
            next = a.bones[i].parent;
        }
        if next.is_some() {
            return Err("cycle");
        }
    }
    let mesh = nodes
        .iter()
        .find(|n| n["skin"].is_number())
        .ok_or("missing skin")?;
    let skin = &j["skins"][idx(&mesh["skin"])?];
    let joints = list(&skin["joints"])?;
    let ibm = file.read(&skin["inverseBindMatrices"], 16)?;
    if ibm.len() != 16 * joints.len() {
        return Err("incomplete skin");
    }
    for (n, m) in joints.iter().zip(ibm.chunks_exact(16)) {
        let i = idx(n)?;
        if i >= nodes.len() {
            return Err("bad bone");
        }
        a.palette
            .push((i, glam::Mat4::from_cols_slice(m).as_dmat4()));
    }
    for name in REQUIRED {
        if !a.palette.iter().any(|&(i, _)| a.bones[i].name == name) {
            return Err("incomplete armature");
        }
    }
    for p in list(&j["meshes"][idx(&mesh["mesh"])?]["primitives"])? {
        a.groups.push(file.geometry(p, joints.len())?);
    }
    // Horns, ears and hair may rise above the height the poses were tuned for.
    // An authored height keeps the joints at the same scale regardless.
    normalize(&mut a, key, j["asset"]["extras"]["height"].as_f64())?;
    for g in &mut a.groups {
        paint(g, &a.bones, &a.palette, a.frame, key);
    }
    super::rig::followers(&mut a, key);
    Ok(a)
}
// Convert the authored rest frame to the solver's unit-height, down-axis
// limbs. Restore each original bone's roll in its palette entry.
fn normalize(a: &mut Asset, key: u32, standing: Option<f64>) -> Result<()> {
    let rest: Vec<_> = (0..a.bones.len()).map(|i| world(&a.bones, i)).collect();
    let point = |n: &str| rest[a.find(n).unwrap()].w_axis.truncate();
    let side = |l, r| ((point(l) - point(r)) * V::new(1., 0., 1.)).normalize_or_zero();
    let lateral = side("thigh", "offThigh") + side("arm", "offArm");
    let rot = Quat::from_rotation_y(-lateral.x.atan2(lateral.z));
    let (lo, hi) = a
        .groups
        .iter()
        .flat_map(|g| g.attrs[0].2.chunks_exact(3))
        .fold((f64::INFINITY, f64::NEG_INFINITY), |(l, h), v| {
            (l.min(v[1] as f64), h.max(v[1] as f64))
        });
    // Later characters are authored in rig units, crown and all, so their
    // sockets match the code-built skeleton that the poses were tuned on.
    let (lo, hi) = if matches!(key, 0..=4 | 100 | 102) {
        (lo, hi)
    } else {
        (0., 1.)
    };
    let height = standing.unwrap_or(hi - lo);
    if !height.is_finite() || height <= 0. {
        return Err("invalid height");
    }
    let hip = point("hips");
    let origin = V::new(hip.x, lo, hip.z);
    let blade = (point("tip") - point("weapon")).normalize_or_zero();
    let frame =
        Mat::from_scale_rotation_translation(V::splat(1. / height), rot, rot * (-origin) / height);
    let mut axes = vec![Quat::IDENTITY; rest.len()];
    if key != 3 {
        for (start, end) in [
            ("arm", "elbow"),
            ("elbow", "hand"),
            ("offArm", "offElbow"),
            ("offElbow", "offHand"),
            ("thigh", "knee"),
            ("knee", "foot"),
            ("offThigh", "offKnee"),
            ("offKnee", "offFoot"),
        ] {
            let d = rot * (point(end) - point(start));
            if d.length_squared() > 1e-12 {
                axes[a.find(start).unwrap()] = Quat::from_rotation_arc(d.normalize(), V::NEG_Y);
            }
        }
    }
    a.blade = blade;
    a.frame = frame;
    for (i, b) in a.bones.iter_mut().enumerate() {
        let p = frame.transform_point3(rest[i].w_axis.truncate());
        b.pos = if let Some(j) = b.parent {
            axes[j] * (p - frame.transform_point3(rest[j].w_axis.truncate()))
        } else {
            p
        };
        b.scale = V::ONE;
        if !b.name.ends_with("Grip") {
            b.q = b.parent.map_or(Quat::IDENTITY, |j| axes[j]) * axes[i].inverse();
        }
    }
    for (i, m) in &mut a.palette {
        let mut basis = frame * rest[*i];
        basis.w_axis = glam::DVec4::W;
        *m = Mat::from_quat(axes[*i]) * basis * *m;
    }
    // A bow is held at its middle, with the tip socket on the arrow line.
    if key != 7 {
        seat_haft(a);
    }
    Ok(())
}
// The solver swings the weapon along its tip socket. Turn a mesh that was
// exported across that axis back onto it, about the grip.
fn seat_haft(a: &mut Asset) {
    let (Some(weapon), Some(tip)) = (a.find("weapon"), a.find("tip")) else {
        return;
    };
    let Some(slot) = a.palette.iter().position(|p| p.0 == weapon) else {
        return;
    };
    let m = a.palette[slot].1;
    let hand = a
        .find("hand")
        .and_then(|h| a.palette.iter().position(|p| p.0 == h));
    let mut far = V::ZERO;
    // The middle of the fist, in the space of the hand.
    let mut fist = V::ZERO;
    let mut count = 0.;
    for g in &a.groups {
        let find = |n: &str| g.attrs.iter().find(|v| v.0 == n).map(|v| &v.2);
        let (Some(p), Some(j), Some(w)) =
            (find("position"), find("skinIndex"), find("skinWeight"))
        else {
            continue;
        };
        for i in 0..p.len() / 3 {
            let held: f32 = (4 * i..4 * i + 4)
                .filter(|&k| j[k] as usize == slot)
                .map(|k| w[k])
                .sum();
            let v = m.transform_point3(Vec3::from_slice(&p[3 * i..]).as_dvec3());
            if let Some(hand) = hand {
                let share: f32 = (4 * i..4 * i + 4)
                    .filter(|&k| j[k] as usize == hand)
                    .map(|k| w[k])
                    .sum();
                if share > 0.5 {
                    let v = Vec3::from_slice(&p[3 * i..]).as_dvec3();
                    fist += a.palette[hand].1.transform_point3(v);
                    count += 1.;
                }
            }
            if held > 0.5 && v.length_squared() > far.length_squared() {
                far = v;
            }
        }
    }
    let axis = a.bones[tip].pos;
    if far.length() < 0.2 || axis.length() < 0.2 {
        return;
    }
    if far.angle_between(axis) > 0.6 {
        let turn = Quat::from_rotation_arc(far.normalize(), axis.normalize());
        let seat = Mat::from_quat(turn) * m;
        // The pommel sat at the wrist. Pass the grip through the fist.
        let (mut grip, mut held) = (V::ZERO, 0.);
        for g in &a.groups {
            let find = |n: &str| g.attrs.iter().find(|v| v.0 == n).map(|v| &v.2);
            let (Some(p), Some(j), Some(w)) =
                (find("position"), find("skinIndex"), find("skinWeight"))
            else {
                continue;
            };
            for i in 0..p.len() / 3 {
                let v = seat.transform_point3(Vec3::from_slice(&p[3 * i..]).as_dvec3());
                let along = v.dot(axis.normalize());
                let share: f32 = (4 * i..4 * i + 4)
                    .filter(|&k| j[k] as usize == slot)
                    .map(|k| w[k])
                    .sum();
                if share > 0.5 && (0.02..0.24).contains(&along) {
                    grip += v;
                    held += 1.;
                }
            }
        }
        let bone = &a.bones[weapon];
        let shift = if count > 0. && held > 0. {
            bone.q.inverse() * (fist / count - bone.pos) - grip / held
        } else {
            V::ZERO
        };
        a.palette[slot].1 = Mat::from_translation(shift) * seat;
    }
}
#[derive(Clone, Copy)]
struct Bounds(Vec3, Vec3);
impl Default for Bounds {
    fn default() -> Self {
        Self(Vec3::INFINITY, Vec3::NEG_INFINITY)
    }
}
impl Bounds {
    fn add(&mut self, p: Vec3) {
        self.0 = self.0.min(p);
        self.1 = self.1.max(p);
    }
    fn center(self) -> Vec3 {
        (self.0 + self.1) * 0.5
    }
    fn size(self) -> Vec3 {
        self.1 - self.0
    }
}
fn smooth(x: f32, a: f32, b: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0., 1.);
    t * t * (3. - 2. * t)
}
fn body(name: &str, y: f32, lord: bool) -> f32 {
    if !lord {
        return matches!(name, "hips" | "thigh" | "offThigh" | "knee" | "offKnee") as u8 as f32;
    }
    match name {
        "head" => 1. - smooth(y, 0.84, 0.87),
        "neck" => 1.,
        "torso" => smooth(y, 0.766, 0.805),
        "arm" | "offArm" => 1. - smooth((y - 0.696).abs(), 0.012, 0.055),
        "lumbar" => 1. - smooth(y, 0.59, 0.622),
        "hips" => 1. - smooth((y - 0.526).abs(), 0.012, 0.042),
        _ => 0.,
    }
}
// Side channels are baked before follower weights change. UV splits keep
// authored surface normals but share a hull normal and curvature radius.
fn paint(g: &mut Geometry, bones: &[Bone], palette: &[(usize, Mat)], frame: Mat, key: u32) {
    let hero = key == 0;
    let lord = key == 102;
    let positions: Vec<_> = g.attrs[0].2.chunks_exact(3).map(Vec3::from_slice).collect();
    let count = positions.len();
    let mut region = vec![Vec4::ZERO; count];
    let mut seam = vec![0.; count];
    let mut form = vec![Vec3::ZERO; count];
    let mut mane = Bounds::default();
    let mut bounds = vec![Bounds::default(); palette.len()];
    let mut dominant = vec![0; count];
    let mut sections = HashMap::<i32, Bounds>::new();
    let mut sums = HashMap::<[u32; 3], Vec3>::new();
    let station = |p: Vec3| (p.x * 1000.).round() as i32;
    let hash = |p: Vec3| p.to_array().map(|x| if x == 0. { 0 } else { x.to_bits() });
    let normal = |i: usize| Vec3::from_slice(&g.attrs[1].2[3 * i..]);
    for (i, &p) in positions.iter().enumerate() {
        *sums.entry(hash(p)).or_default() += normal(i);
        let w = &g.attrs[5].2[4 * i..];
        let k = (1..4).fold(0, |j, k| if w[k] > w[j] { k } else { j });
        let j = g.attrs[4].2[i * 4 + k] as usize;
        dominant[i] = j;
        bounds[j].add(p);
        let n = bones[palette[j].0].name.as_str();
        let hand = ["hand", "grip", "thumb", "free"]
            .iter()
            .any(|s| n.to_ascii_lowercase().contains(s));
        let drape = n.starts_with("train") || n == "scarf";
        let blade = matches!(key, 0 | 1 | 4 | 102) && matches!(n, "weapon" | "tip");
        let head = n == "head";
        let hair = n == "hair";
        if blade {
            sections.entry(station(p)).or_default().add(p);
        }
        if hair {
            mane.add(frame.as_mat4().transform_point3(p))
        }
        region[i] = Vec4::new(
            if head {
                if lord {
                    -p.y
                } else {
                    -1.
                }
            } else if hair {
                1.
            } else {
                0.
            },
            if hand {
                -1.
            } else if hero || lord {
                body(n, p.y, lord)
            } else {
                0.
            },
            if drape {
                -1.
            } else if blade {
                1.
            } else {
                0.
            },
            if hand {
                0.16
            } else if head {
                if hero {
                    0.44
                } else {
                    0.62
                }
            } else if blade {
                0.48
            } else if drape {
                0.52
            } else {
                1.
            },
        );
        seam[i] = if matches!(key, 0 | 100 | 102) {
            match n {
                "neck" | "torso" | "lumbar" | "hips" | "head" => 1.,
                "arm" | "elbow" | "offArm" | "offElbow" => 2.,
                "thigh" | "knee" | "foot" | "offThigh" | "offKnee" | "offFoot" => 3.,
                _ => 0.,
            }
        } else if (key == 2 && matches!(n, "hand" | "offHand"))
            || (key != 3 && matches!(n, "foot" | "offFoot"))
        {
            -1.
        } else {
            0.
        };
    }
    let mut hull = Vec::with_capacity(count);
    for (i, &p) in positions.iter().enumerate() {
        let sum = sums[&hash(p)];
        hull.push(
            if sum.length_squared() < 1e-10 {
                normal(i)
            } else {
                sum.normalize()
            }
            .extend(1.),
        );
        let r = &mut region[i];
        if matches!(key, 4 | 100 | 102) {
            let b = bounds[dominant[i]];
            form[i] = (p - b.center()) / b.size().max(Vec3::splat(0.025));
        }
        if r.z == 1. {
            let x = station(p);
            let b = sections[&x];
            let w = b.size().y;
            r.y = if w > 0. { (p.y - b.0.y) / w } else { 0. };
            if hero && x > 66 {
                r.z = 2.;
                let d = p - b.center();
                form[i] = Vec3::new(d.y, d.z, w);
            }
        }
        if r.x == 1. {
            let d = (frame.as_mat4().transform_point3(p) - mane.center())
                / mane.size().max(Vec3::splat(0.0001));
            r.x = 1.5 - d.x;
            r.y = d.y;
            r.w = 0.77 - 0.42 * (r.x - 1.);
        }
    }
    for tri in g.indices.chunks_exact(3) {
        for k in 0..3 {
            let i = tri[k] as usize;
            let j = tri[(k + 1) % 3] as usize;
            let turn = hull[i].truncate().distance(hull[j].truncate());
            let chord = positions[i].distance(positions[j]);
            if turn >= 0.08 && chord >= 1e-6 {
                for x in [i, j] {
                    hull[x].w = hull[x].w.min(chord / turn);
                }
            }
        }
    }
    g.attrs.push((
        "region",
        4,
        region.into_iter().flat_map(|x| x.to_array()).collect(),
    ));
    g.attrs.push(("seam", 1, seam));
    g.attrs.push((
        "smoothNormal",
        4,
        hull.into_iter().flat_map(|x| x.to_array()).collect(),
    ));
    if matches!(key, 0 | 4 | 100 | 102) {
        g.attrs.push((
            "form",
            3,
            form.into_iter().flat_map(|x| x.to_array()).collect(),
        ));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn check(name: &str, key: u32, n: usize) {
        let bytes =
            std::fs::read(format!("{}/models/{name}.glb", env!("CARGO_MANIFEST_DIR"))).unwrap();
        let asset = parse(&bytes, key).unwrap();
        let authored = &asset.palette[..n];
        let joint = |name: &str| authored.iter().any(|&(i, _)| asset.bones[i].name == name);
        assert_eq!(asset.images.len(), 2);
        for name in REQUIRED {
            assert!(joint(name), "{name}");
        }
        if matches!(key, 0 | 102) {
            for i in 1..=3 {
                assert!(joint(&format!("train{i}")));
            }
            assert!(asset.find("hairLink2").is_some());
        }
        if key == 0 {
            for prefix in ["grip", "free"] {
                for i in 0..4 {
                    for j in 0..3 {
                        assert!(joint(&format!("{prefix}{i}-{j}")));
                    }
                }
            }
            for i in 0..3 {
                assert!(joint(&format!("thumb{i}")));
                assert!(joint(&format!("freeThumb{i}")));
            }
            for name in ["primaryGrip", "supportGrip", "farTrain3"] {
                assert!(asset.find(name).is_some(), "{name}");
            }
        }
        if key == 102 {
            for name in ["hemCorner0", "flameTip1", "hairLink4"] {
                assert!(asset.find(name).is_some(), "{name}");
            }
        }
        for &(i, m) in &asset.palette {
            // seat_haft turns the ogre's club onto its grip.
            if key == 4 && asset.bones[i].name == "weapon" {
                continue;
            }
            assert!(
                (world(&asset.bones, i) * m).abs_diff_eq(asset.frame, 0.0001),
                "{}",
                asset.bones[i].name
            );
        }
        assert!(asset.groups.len() >= 2);
        for g in asset.groups {
            assert!(!g.indices.is_empty());
            assert!(g.material.maps[..2].iter().all(Option::is_some));
            for (k, _, data) in &g.attrs {
                assert!(data.iter().all(|x| x.is_finite()), "{k}");
            }
            for j in &g.attrs[4].2 {
                assert!(*j >= 0. && (*j as usize) < asset.palette.len());
            }
            for row in g.attrs[5].2.chunks_exact(4) {
                assert!(row.iter().all(|v| (0.0..=1.).contains(v)));
                assert!((row.iter().sum::<f32>() - 1.).abs() < 1e-5);
            }
        }
    }
    #[test]
    fn hero() {
        check("hero", 0, 55)
    }
    #[test]
    fn imp() {
        check("imp", 1, 22)
    }
    #[test]
    fn wolf() {
        check("wolf", 2, 22)
    }
    #[test]
    fn bat() {
        check("bat", 3, 22)
    }
    #[test]
    fn ogre() {
        check("ogre", 4, 22)
    }
    #[test]
    fn oni() {
        check("oni", 100, 22)
    }
    #[test]
    fn lord() {
        check("lord", 102, 25)
    }
    #[test]
    fn wyrm() {
        check("wyrm", 106, 28)
    }
    #[test]
    fn bell() {
        check("bell", 105, 25)
    }
    #[test]
    fn thorn() {
        check("thorn", 103, 31)
    }
    #[test]
    fn river() {
        check("river", 101, 33)
    }
    #[test]
    fn ronin() {
        check("ronin", 104, 25)
    }
    #[test]
    fn twin() {
        check("twin", 107, 26)
    }
    #[test]
    fn sun() {
        check("sun", 108, 22)
    }
    #[test]
    fn monk() {
        check("monk", 5, 25)
    }
    #[test]
    fn archer() {
        check("archer", 7, 25)
    }
    #[test]
    fn knight() {
        check("knight", 8, 25)
    }
    #[test]
    fn witch() {
        check("witch", 9, 25)
    }
    #[test]
    fn follower_rows_survive_the_import() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/models/wyrm.glb");
        let asset = parse(&std::fs::read(path).unwrap(), 106).unwrap();
        let bone = |n: &str| &asset.bones[asset.find(n).unwrap()];
        assert_eq!(bone("spine1").flex, [2., 0.69, 1.]);
        assert_eq!(bone("wrist-1").wing, -1.);
        // Rig units pass through, so the hips keep the solver's height.
        assert!((bone("hips").pos.y - 0.47).abs() < 1e-6);
    }
    #[test]
    fn truncated() {
        let mut bytes =
            std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/models/imp.glb")).unwrap();
        let end = bytes.len();
        for len in [0, 4, 8, 11, 12, 19, 20, 100, end - 1] {
            bytes[8..12].copy_from_slice(&(len as u32).to_le_bytes());
            assert!(parse(&bytes[..len], 1).is_err());
        }
    }
}
