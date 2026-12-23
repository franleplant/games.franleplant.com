//! The stage works in hero heights. Projected sockets, foot plants and
//! sub-frame blade samples share the same root and orthographic camera.
use super::{
    berth::{girth, Berth, Span},
    collapse::{self, Frozen},
    contact::{self, Clash, Haul, Reach},
    feet::Feet,
    fall,
    gpu::{Mesh, Renderer},
    hull::Hull,
    ink::*,
    rig::{Rig, FOX},
    *,
};
use crate::{
    attack,
    canvas::*,
    combat_fx::{blade_strike, clamp, ease, mix},
    flag,
    foes::{ground_lane, wave_step},
    fx,
    hero_motion::*,
    models::kitsune,
    number as n,
    rig_motion::*,
    spectral::Spirit,
    stage::{pitch, rise},
    stage_light,
};
use web_sys::{HtmlCanvasElement, ImageBitmap, WebGl2RenderingContext};
const FPS: f64 = crate::FPS as f64;
fn copy(v: &J) -> J {
    let r = object();
    extend(&r, v);
    r
}
fn smooth(v: f64) -> f64 {
    let t = clamp(v);
    t * t * (3. - 2. * t)
}
fn kind(v: &J) -> i32 {
    n(v, "kind") as i32
}
fn attack_id(v: &J) -> i32 {
    n(v, "move") as i32
}
fn lane(p: &J, e: &J) -> f64 {
    get(p, "depth").as_f64().unwrap_or_else(|| ground_lane(e))
}
/// Sideways shift of a runner from its own lane. Two side by side split up.
/// Escorts wait in the far lane. Going past, the whole runner is nearer than
/// the keeper, so it never threads between the legs.
/// Marks a corpse in the list of those on the road.
const BODY: u32 = 99;
fn runner_lane(k: i32, id: i32, x: f64, base: f64, standing: &[(i32, f64, u32)]) -> f64 {
    let (mut want, mut pass): (f64, f64) = (0., 0.);
    for &(other, ox, key) in standing {
        let gap = (x - ox).abs();
        // Imps and wolves pass an ogre as they pass a keeper.
        if key >= 100 || key == 4 && k < 3 {
            pass = pass.max(smooth((2.3 - gap) / 0.7));
        } else if key == BODY {
            // Around the dead, not over them.
            pass = pass.max(smooth((1.5 - gap) / 0.5));
        } else if other != id && k != 2 && !(k == 4 && key < 3) {
            let side = if id % 2 == 0 { 0.11 } else { -0.09 };
            want += side * clamp((1.1 - gap) / 0.5);
        }
    }
    mix(want.clamp(-0.09, 0.11), 0.2 - base, pass)
}
/// The road is cleared for whoever comes next: a corpse burns off as soon as
/// a living body is this near.
fn in_the_way(corpse: i32, k: i32, gap: f64) -> bool {
    matches!(k, 1 | 2 | 4 | 7 | 8) && gap.abs() < 0.5 * (girth(corpse) + girth(k)) + 0.6
}
/// Seconds a corpse takes to burn off once it is in the way.
const BURN: f64 = 0.2;
/// One picture of a runner on its way to the place it was given.
fn sidle(now: f64, to: f64, dt: f64) -> f64 {
    let step = (to - now) * (1. - (-dt * 13.).exp());
    now + step.clamp(-5.5 * dt, 5.5 * dt)
}
/// Bodies that can meet: runners, bats, floating casters.
fn layer(k: i32) -> u8 {
    match k {
        3 => 1,
        5 | 9 => 2,
        _ => 0,
    }
}
/// How far a runner hangs back so that nobody runs inside another body.
/// The one in front keeps its place.
fn queue_offset(k: i32, id: i32, x: f64, queue: &[(i32, f64, i32)]) -> f64 {
    let mut line: Vec<_> = queue.iter().filter(|q| q.0 != id).copied().collect();
    line.push((id, x, k));
    line.sort_by(|a, b| a.1.total_cmp(&b.1).then(a.0.cmp(&b.0)));
    let mut last: Option<(f64, i32)> = None;
    for (other, x0, key) in line {
        let at = last.map_or(x0, |(p, front)| {
            x0.max(p + 0.5 * (girth(front) + girth(key)) + 0.3)
        });
        if other == id {
            return (at - x).min(4.);
        }
        last = Some((at, key));
    }
    0.
}
fn idle() -> J {
    record!(
        ("x", 0.),
        ("y", 0.),
        ("stride", 0.),
        ("pace", 0.),
        ("cut", 10.),
        ("combo", 0.),
        ("attackY", 0.),
        ("windup", 0.),
        ("stagger", 10.),
        ("dash", -1.),
        ("spell", 0.),
        ("cast", 0.)
    )
}
fn melee(m: &J) -> bool {
    n(m, "target") == 6.
        && matches!(
            (n(m, "keeper") as i32, n(m, "attack") as i32),
            (0, attack::SLAM) | (2, attack::RUSH | attack::FEINT)
        )
}
#[derive(Default)]
struct Gait {
    world: f64,
    phase: f64,
    clock: f64,
    run: f64,
    spread: f64,
    lane: f64,
    howl: Option<(f64, J)>,
}
struct Pose {
    p: MotionPose,
    c: Vec<f64>,
}
impl Pose {
    fn new(p: MotionPose) -> Self {
        Self { c: p.channels(), p }
    }
}
struct Actor {
    id: i32,
    seen: u32,
    last: f64,
    r: Rig,
    pose: Option<Pose>,
    fall: Option<(Pose, f64)>,
    /// The joints of a keeper as the last blow found them.
    frozen: Option<Frozen>,
    /// Seconds into the fall, and the clearance below the body at its start.
    down: f64,
    top: f64,
    /// Canvas height of the living root on the last frame.
    at_y: f64,
    /// Road position on the last frame, and how much it is backing away.
    was: f64,
    back: f64,
    /// Where the last picture had the body and how it was turned.
    stood: f64,
    /// When its last blow landed or was parried.
    blown: f64,
    /// How settled it is between two moves.
    calm: f64,
    /// How far a corpse has burnt because somebody is coming.
    hurry: f64,
    turned: Vec<Quat>,
    /// Where the road stops its body: age, place and weight.
    thuds: Vec<(f64, f64, f64, f64)>,
    trail: Trail,
    smear: super::smear::Smear,
    /// The hero's sword as he lost it: place, turn and seat in the hand.
    sword: Option<(V, Quat, V)>,
    x_was: f64,
    gait: Option<Gait>,
    pack: Option<(J, f64)>,
    soles: [Plant; 4],
    block: Option<f64>,
    run: Option<f64>,
    combo: u32,
    tell: f64,
    slam: bool,
    reach: Reach,
    room: f64,
    /// Height and speed of a body whose leap was broken off, and when it
    /// came down.
    alt: f64,
    vy: f64,
    landed: f64,
    /// Road position before, and the distance it was moved to keep clear.
    sim: f64,
    dodge: f64,
    /// Where a keeper was drawn, how far that is from the sim, and how far
    /// it was when it started to close the gap.
    drawn: f64,
    glide: f64,
    span: f64,
    slide: f64,
    warns: bool,
    /// When a keeper came into view.
    born: f64,
    feet: Feet,
    /// Its side of the keeper.
    berth: Berth,
    /// Sideways offset on the road that keeps a pack apart.
    lane: f64,
    shift: f64,
    /// The outline as drawn, and how far a keeper is held in from the edge
    /// and down from the top to keep all of it in the picture.
    bounds: Option<[f64; 4]>,
    inset: f64,
    sink: f64,
    /// How far it is lifted clear of the controls, and its reach to the right.
    heave: f64,
    wide: f64,
    /// Its highest reach above the root so far.
    high: f64,
    x: f64,
    y: f64,
    clock: f64,
}
impl Actor {
    fn new(r: Rig, id: i32, time: f64) -> Self {
        Self {
            id,
            r,
            last: time,
            seen: 0,
            pose: None,
            fall: None,
            frozen: None,
            down: 0.,
            top: 0.,
            at_y: 0.,
            was: f64::NAN,
            back: 0.,
            stood: f64::NAN,
            blown: f64::NEG_INFINITY,
            calm: 0.,
            hurry: 0.,
            turned: vec![],
            thuds: vec![],
            trail: Trail::default(),
            smear: Default::default(),
            sword: None,
            x_was: 0.,
            gait: None,
            pack: None,
            soles: [Plant::default(); 4],
            block: None,
            run: None,
            combo: 0,
            tell: 0.,
            slam: false,
            reach: Reach::default(),
            room: f64::INFINITY,
            alt: 0.,
            vy: 0.,
            landed: f64::NEG_INFINITY,
            sim: 0.,
            dodge: 0.,
            drawn: 0.,
            glide: 0.,
            span: 0.3,
            slide: 0.,
            warns: false,
            born: f64::NEG_INFINITY,
            feet: Feet::default(),
            berth: Berth::default(),
            lane: 0.,
            shift: 0.,
            bounds: None,
            inset: 0.,
            sink: 0.,
            heave: 0.,
            wide: 0.,
            high: 0.,
            x: 0.,
            y: 0.,
            clock: 0.,
        }
    }
    fn damp(&self, p: &mut Pose, time: f64, rate: f64, plant: bool) {
        let dt = (time - self.last).max(0.);
        if let Some(prev) = &self.pose {
            if dt < 0.21 && rate != 0. {
                let t = 1. - (-dt * rate).exp();
                for (i, x) in p.c.iter_mut().enumerate() {
                    if i == 21
                        || (*x - prev.c[i]).abs() > PI
                        || (i == 22 && self.r.key == 3)
                        || (plant && (i == 2 || (7..=14).contains(&i)))
                    {
                        continue;
                    }
                    *x = mix(prev.c[i], *x, t);
                }
            }
        }
    }
    fn socket(&self, name: &str) -> V {
        projected(self.r.point(name))
    }
}
#[wasm_bindgen]
pub struct ModelStage {
    c: Context,
    gpu: Renderer,
    shadow: Shadow,
    reduced: bool,
    light: J,
    meshes: HashMap<u32, Mesh>,
    hulls: HashMap<u32, Hull>,
    pool: Vec<Actor>,
    active: Vec<Actor>,
    /// Live foes of the last frame: id, road position, model.
    standing: Vec<(i32, f64, u32)>,
    /// Runners of the last frame in road order: id, sim position, model.
    /// Then whether it stands before the keeper, and when it joined the line behind,
    /// and where it was drawn.
    queue: Vec<(i32, f64, i32, bool, f64, f64)>,
    /// The keeper gives a warning.
    warning: bool,
    /// The room the living keeper takes.
    room: Option<Span>,
    frame: u32,
    time: f64,
    last: f64,
    scroll: f64,
    ratio: f64,
    resized: bool,
    direction: f64,
    duel: f64,
    weight: f64,
    isolated: bool,
    boss: J,
    marks: Vec<J>,
    drawing: bool,
    vault: f64,
    spirit: Spirit,
    fox: Option<Rig>,
    events: js_sys::WeakMap,
}
impl ModelStage {
    fn acquire(&mut self, key: u32, id: i32) -> Actor {
        let pool = &mut self.pool;
        let index = pool
            .iter()
            .position(|a| a.r.key == key && a.id == id)
            .or_else(|| {
                pool.iter()
                    .position(|a| a.r.key == key && a.seen + 1 < self.frame)
            });
        let mut a = if let Some(i) = index {
            pool.swap_remove(i)
        } else {
            let mesh = self
                .meshes
                .entry(key)
                .or_insert_with(|| self.gpu.upload(key, Rc::new(rig::procedural(key)), &[]));
            self.hulls.entry(key).or_insert_with(|| Hull::new(&mesh.asset));
            Actor::new(Rig::new(key, &mesh.asset), id, self.time)
        };
        if a.id != id || a.seen + 1 < self.frame || a.last > self.time {
            call!(&self.light, "reset", &a.r.shader);
            a.r.reset();
            if let Some(f) = &a.frozen {
                f.restore(&mut a.r);
            }
            a = Actor::new(a.r, id, self.time);
        }
        a.seen = self.frame;
        a
    }
    fn place(
        &self,
        a: &mut Actor,
        p: Pose,
        x: f64,
        y: f64,
        z: f64,
        size: f64,
        clock: f64,
        flash: f64,
        fade: f64,
        ice: bool,
        tremor: f64,
    ) {
        let r = &mut a.r;
        r.root.pos = V::new(x, (-y + pitch() * z) / rise(), z);
        r.root.scale = V::new(if r.key == 0 { size } else { -size }, size, size);
        r.pose(&p.p, &p.c, clock, tremor / size);
        a.x = x;
        a.y = y - size * 0.53;
        a.last = self.time;
        a.clock = clock;
        a.pose = Some(p);
        put(&r.shader, "direction", self.direction);
        for (k, v) in [
            ("pixel", self.gpu.width / self.gpu.layer.width() as f64),
            ("flash", flash * if self.reduced { 0.52 } else { 1. }),
            ("dissolve", fade),
            ("frost", ice as u8 as f64),
            ("split", 0.),
            ("rite", (r.key.max(99) - 99) as f64 * (r.key < 109) as u8 as f64),
            ("clock", clock),
        ] {
            r.uniform(k, v)
        }
        r.tint("embers", V::new(1., 0.54, 0.22));
    }
    /// Measure the body as posed and hold all of it inside the picture. A
    /// living keeper keeps the room its widest swing needs, so it takes its
    /// ground once and never rocks. A dying one is followed as it falls.
    fn contain(&self, a: &mut Actor, dt: f64) {
        let Some(hull) = self.hulls.get(&a.r.key) else {
            return;
        };
        let b = hull.bounds(&a.r);
        a.bounds = Some(b);
        let x = a.r.root.pos.x;
        let size = a.r.root.scale.y;
        let alive = a.fall.is_none();
        a.wide = (b[2] - x).max(if alive { a.wide.max(1.05 * size) } else { 0. });
        let y = a.r.root.pos.y;
        a.high = (y - b[1]).max(if alive { a.high.max(if a.r.key == 106 { 1.95 * size } else { 0. }) } else { 0. });
        let room = (x + a.inset - 1.25).max(0.);
        let inset = (a.inset + x + a.wide - (self.gpu.left + self.gpu.width - 0.12)).clamp(0., room);
        let sink = (a.sink + 0.16 - self.gpu.top - y + a.high).clamp(0., 1.2);
        // A dropped weapon stays where it fell, so a body moves up no further
        // than the road is deep.
        let heave = (a.heave + b[3] - self.gpu.bar).clamp(0., if alive { 0.6 } else { 0.14 });
        // A thrown body is eased back from the edge and stays there.
        let edge = if alive { (40., 2.2) } else { (12., 0.) };
        for (held, want, (out, back)) in [(&mut a.inset, inset, edge), (&mut a.sink, sink, (40., 0.8)), (&mut a.heave, heave, (40., 1.2))] {
            let rate = if want > *held { out } else { back };
            *held = mix(want, *held, (-dt * rate).exp());
        }
    }
    fn footing(&self, a: &mut Actor, y: f64, air: bool, depth: f64, fade: f64, steps: bool) {
        self.shadow.footing(
            &a.r,
            y,
            air,
            depth,
            fade,
            (steps && !self.reduced).then_some((&mut a.soles, a.clock, self.scroll, self.resized)),
        );
    }
    fn keeper(&self, id: u32) -> f64 {
        // The hammer and the spear need the height of the picture.
        self.duel * match id { 0 => 1.11, 5 => 0.93, 8 => 0.95, _ => 1. }
    }
    fn event(&self, m: &J) -> J {
        if !m.is_truthy() {
            return J::UNDEFINED;
        }
        let k = m.unchecked_ref::<js_sys::Object>();
        if !self.events.has(k) {
            self.events.set(k, &object());
        }
        self.events.get(k)
    }
    fn hold(&self, m: &J) -> f64 {
        if self.reduced || !m.is_truthy() {
            return 0.;
        }
        let h = impact_duration_js(m, flag(&self.event(m), "dash"));
        if kind(m) == fx::HIT {
            return h;
        }
        self.marks
            .iter()
            .rev()
            .find(|a| {
                matches!(kind(a), fx::BREAK | fx::PARRY)
                    && ["id", "tick", "start"]
                        .iter()
                        .all(|k| get(a, k) == get(m, k))
            })
            .map_or(h, |a| h.max(impact_duration_js(a, false)))
    }
    fn find(&self, test: impl Fn(&J) -> bool) -> J {
        self.marks
            .iter()
            .rev()
            .find(|a| test(a))
            .cloned()
            .unwrap_or_default()
    }
    fn sample_hero(&mut self, f: &J, t: f64, menu: bool) -> Pose {
        let p = hero_stance_js(f, t, menu, true, self.vault);
        self.vault = p.vault_start();
        Pose::new(p)
    }
}
#[wasm_bindgen]
impl ModelStage {
    #[wasm_bindgen(constructor)]
    pub fn new(
        c: Context,
        reduced: bool,
        gl: WebGl2RenderingContext,
        layer: HtmlCanvasElement,
        aa: bool,
    ) -> Self {
        let light = stage_light::stage_light(&c, reduced);
        Self {
            shadow: Shadow::new(c.clone()),
            c,
            reduced,
            light,
            gpu: Renderer::new(gl, layer, aa),
            meshes: HashMap::new(),
            hulls: HashMap::new(),
            pool: vec![],
            active: vec![],
            standing: vec![],
            queue: vec![],
            warning: false,
            room: None,
            frame: 0,
            time: 0.,
            last: f64::NAN,
            scroll: 0.,
            ratio: 0.,
            resized: false,
            direction: 1.,
            duel: 1.,
            weight: 0.,
            isolated: false,
            boss: J::UNDEFINED,
            marks: vec![],
            drawing: false,
            vault: f64::NAN,
            spirit: Spirit::new(),
            fox: None,
            events: js_sys::WeakMap::new(),
        }
    }
    pub fn available(&self) -> bool {
        !self.gpu.gl.is_context_lost()
    }
    pub fn install(&mut self, model: &GlbModel, images: Vec<ImageBitmap>) {
        let key = model.key;
        let mesh = self.gpu.upload(key, model.asset.clone(), &images);
        self.hulls.insert(key, Hull::new(&mesh.asset));
        for actor in self
            .pool
            .iter_mut()
            .chain(self.active.iter_mut())
            .filter(|m| m.r.key == key)
        {
            let mut r = Rig::new(key, &mesh.asset);
            r.root = actor.r.root.clone();
            r.rebind(&mut actor.r);
            actor.r = r;
            actor.trail.clear();
            actor.last = self.time;
        }
        self.meshes.insert(key, mesh);
    }
    pub fn begin(
        &mut self,
        w: f64,
        h: f64,
        x: f64,
        floor: f64,
        body: f64,
        t: f64,
        area: f64,
        scroll: f64,
    ) {
        self.scroll = scroll;
        self.direction = -stage_light::sun_side(area);
        self.frame += 1;
        let step = (t - self.time).max(0.);
        // The duel's scale stays until the fallen keeper is gone, then eases
        // off slowly. A corpse must not shrink as it lies there.
        let fallen = self.active.iter().any(|a| a.r.key >= 100);
        self.weight = if self.reduced {
            self.isolated as u8 as f64
        } else {
            clamp(self.weight + if self.isolated { step / 0.19 } else if fallen { 0. } else { -step / 0.9 })
        };
        self.duel = 1. + 0.12 * smooth(self.weight);
        self.time = t;
        self.standing = self
            .active
            .iter()
            .filter(|a| a.r.key != 0 && a.fall.as_ref().is_none_or(|f| t - f.1 < 1.3))
            .map(|a| (a.id, a.x, if a.fall.is_some() { BODY } else { a.r.key }))
            .collect();
        self.queue = self
            .active
            .iter()
            // A fresh body holds its place in the line until it is ash.
            .filter(|a| a.fall.as_ref().is_none_or(|f| t - f.1 < 1.05 && a.hurry < 0.7) && (1..10).contains(&a.r.key) && (a.fall.is_none() || layer(a.r.key as i32) == 0))
            .map(|a| {
                let dead = a.fall.is_some();
                (a.id, if dead { a.x } else { a.sim }, a.r.key as i32, dead || a.berth.front, if dead || a.berth.front { f64::NAN } else { a.berth.joined }, a.x)
            })
            .collect();
        self.warning = self
            .active
            .iter()
            .any(|a| a.fall.is_none() && (100..109).contains(&a.r.key) && a.warns);
        self.room = self
            .active
            .iter()
            .find(|a| a.fall.is_none() && (100..109).contains(&a.r.key))
            .map(|a| {
                let b = a.bounds.unwrap_or([a.x - 1., 0., a.x + 1., 0.]);
                Span::follow(self.room, b[0], b[2], step)
            });
        self.pool.append(&mut self.active);
        self.boss = J::UNDEFINED;
        self.resized = (self.gpu.width - w / body).abs() > 1e-8;
        self.gpu.begin(w, h, x, floor, body);
    }
    pub fn clear(&mut self) {
        self.pool.append(&mut self.active);
        for a in self.pool.drain(..) {
            call!(&self.light, "reset", &a.r.shader);
        }
        self.duel = 1.;
        self.weight = 0.;
        self.isolated = false;
        self.drawing = false;
        self.marks.clear();
    }
    /// Right edge and height of the keeper as last drawn, for the camera.
    pub fn extent(&self) -> J {
        self.active.iter().filter(|a| a.seen == self.frame).find_map(|a| a.bounds).map_or(J::UNDEFINED, |b| {
            record!(("right", b[2]), ("top", -b[1]))
        })
    }
    /// Four edges for every limb and weapon in the picture.
    pub fn limbs(&self) -> Vec<f64> {
        self.active
            .iter()
            .filter(|a| a.seen == self.frame)
            .filter_map(|a| Some(self.hulls.get(&a.r.key)?.boxes(&a.r)))
            .flatten()
            .flatten()
            .collect()
    }
    pub fn warm(&mut self) {
        self.begin(48., 48., 24., 38., 32., 0., 0., 0.);
        let mut a = self.acquire(0, -1);
        let p = Pose::new(hero_stance_js(&idle(), 0., true, false, f64::NAN));
        self.place(&mut a, p, 0., 0., 0., 1., 0., 0., 0., false, 0.);
        self.gpu.draw(0, &self.meshes[&0], &a.r, false);
        self.clear();
    }
    pub fn title(&mut self, w: f64, h: f64, floor: f64, size: f64, foe: f64, t: f64) {
        let narrow = clamp((1.64 - w / h) / 0.54);
        let x = w * (0.273 - 0.031 * narrow);
        self.begin(w, h, x, floor, size, t, 0., 0.);
        self.c.save();
        self.c.translate(x, floor).unwrap_throw();
        self.c.scale(size, size).unwrap_throw();
        self.hero(idle(), Some(1.04), Some(true));
        let mut king = self.acquire(102, -2);
        let clock = if self.reduced { 0. } else { t };
        let kx = ((0.759 + 0.023 * narrow) * w - x) / size;
        self.place(
            &mut king,
            Pose::new(lord_stance_js(clock)),
            kx,
            0.,
            -0.14,
            foe / size,
            clock,
            0.,
            0.,
            false,
            0.,
        );
        self.footing(&mut king, 0., false, 0., 0., false);
        let flame = socket(king.socket("hand").lerp(king.socket("tip"), 0.47));
        self.active.push(king);
        self.flush(J::UNDEFINED, flame);
        self.c.restore();
    }
    #[wasm_bindgen(js_name=bladeSamples)]
    pub fn blade_samples(&self, id: Option<i32>) -> J {
        self.active
            .iter()
            .find(|a| a.id == id.unwrap_or(-1))
            .map_or_else(|| array(&[]), |a| a.trail.samples(self.frame))
    }
    pub fn flush(&mut self, overlay: J, flame: J) {
        let s = get(&overlay, "s");
        let enemies = get(&s, "enemies");
        self.marks = items(&get(&overlay, "marks")).collect();
        self.isolated = enemies.is_truthy()
            && match n(&enemies, "length") as usize {
                1 => kind(&lookup(&enemies, js(0))) == 6,
                0 => self.marks.iter().any(|m| {
                    n(m, "target") == -6. && flag(m, "pose") && self.time - n(m, "start") < 0.92
                }),
                _ => false,
            };
        self.ratio = n(&overlay, "ratio");
        for m in &self.marks {
            let e = self.event(m);
            if kind(m) == fx::CUT && get(&e, "rising").is_undefined() {
                put(&e, "rising", n(&s, "combo") == 2.);
            }
            if kind(m) == fx::RIPOSTE
                && items(&get(&overlay, "casts")).any(|c| {
                    kind(&c) == fx::DASH
                        && (0. ..15. / FPS - 1e-6).contains(&(n(m, "tick") - n(&c, "start")))
                })
            {
                put(&e, "dash", true)
            }
        }
        let tip = if flame.is_truthy() {
            flame
        } else if self.drawing {
            self.active
                .iter()
                .find(|a| a.r.key == 0)
                .map_or(J::UNDEFINED, |a| a.trail.tip())
        } else {
            J::UNDEFINED
        };
        call!(&self.light, "gather", &overlay, tip);
        let dt = (self.time - self.last).max(0.);
        self.last = self.time;
        for a in &mut self.active {
            let p = a.pose.as_ref().unwrap();
            a.r.cloth(&p.p, &p.c, a.clock, dt);
            if let Some(f) = &mut a.frozen {
                f.drape(&mut a.r, a.down);
            } else {
                collapse::halo(&mut a.r);
            }
            a.r.sync();
            call!(&self.light, "apply", &a.r.shader, a.x, a.y);
        }
        call!(&self.light, "reflect");
        let fox = self.spirit.frame(&overlay, self.reduced);
        if let Some(f) = &fox {
            let mesh = self
                .meshes
                .entry(FOX)
                .or_insert_with(|| self.gpu.upload(FOX, Rc::new(rig::procedural(FOX)), &[]));
            let r = self.fox.get_or_insert_with(|| Rig::new(FOX, &mesh.asset));
            let z = mix(0.15, 0.83, smooth((f.age - 4.) / 3.));
            let v = kitsune::pose(
                f.age,
                f.u,
                f.charge,
                f.release,
                f.rise,
                f.reduced,
                f.slot as usize,
            );
            r.root.pos = V::new(f.x, (-f.y + pitch() * z) / rise(), z);
            r.root.scale = V::splat(f.size);
            r.root.q = Quat::from_rotation_y(v[1]);
            r.edit("head").pos.x = v[2];
            for (i, name) in [
                "hips", "torso", "head", "weapon", "hair", "scarf", "tail", "arm", "elbow", "hand",
                "thigh", "knee", "foot", "offArm", "offElbow", "offHand", "offThigh", "offKnee",
                "offFoot",
            ]
            .iter()
            .enumerate()
            {
                r.edit(name).q = Quat::from_rotation_z(v[7 + i]);
            }
            r.uniform("age", v[0]);
            r.uniform("fire", f.fire);
            r.uniform("fan", f.fan);
            r.uniform("lift", v[3]);
            r.tint("light", V::from_slice(&v[4..]));
            self.gpu.draw(FOX, mesh, r, false);
        }
        for transparent in [false, true] {
            for a in self.active.iter_mut() {
                self.gpu
                    .draw(a.r.key, &self.meshes[&a.r.key], &a.r, transparent);
            }
        }
        // Dust rolls out behind the body. Only chips fly in front of it.
        for a in self.active.iter().filter(|a| a.fall.is_some()) {
            for &(age, x, y, force) in &a.thuds {
                collapse::dust(&self.c, a.r.key, x, y, age, force, false);
            }
        }
        for a in self.active.iter().filter(|a| a.smear.wet(self.time)) {
            a.smear.paint(&self.c, self.time, a.r.root.scale.y);
        }
        let g = &self.gpu;
        self.c
            .draw_image_with_html_canvas_element_and_dw_and_dh(
                &g.layer,
                g.left,
                -g.top,
                g.width,
                g.top - g.bottom,
            )
            .unwrap_throw();
        for a in self.active.iter().filter(|a| a.fall.is_some()) {
            for &(age, x, y, force) in &a.thuds {
                collapse::dust(&self.c, a.r.key, x, y, age, force, true);
            }
        }
        // The crescent is a drawing over the cel, like the ink outline.
        for a in &mut self.active {
            a.trail.hold(&a.r, self.time);
            a.trail.paint(&self.c, self.time);
        }
    }
}

impl ModelStage {
    // Resolve pack spacing before integrating road travel. A stationary paw
    // on a scrolling stone contributes no extra distance to the gait.
    fn plant(&mut self) {
        let pack: Vec<_> = self
            .active
            .iter()
            .filter_map(|a| {
                a.pack
                    .as_ref()
                    .filter(|_| a.r.key == 2)
                    .map(|(m, _)| m.clone())
            })
            .collect();
        for a in &mut self.active {
            let Some((m, tremor)) = a.pack.take() else {
                continue;
            };
            let e = get(&m, "e");
            let p = get(&m, "p");
            let clock = n(&m, "time");
            let fraction = n(&m, "fraction");
            let incoming = n(&m, "incoming");
            let wolf = a.r.key == 2;
            let slot = n(&e, "slot");
            let leader = n(&e, "leader");
            let tell = n(&e, "tell");
            let howl = attack_id(&e) == attack::HOWL;
            let fresh = a.gait.is_none();
            let x = n(&p, "x");
            let size = n(&p, "size");
            let depth = lane(&p, &e);
            let g = a.gait.get_or_insert_with(|| Gait {
                clock,
                phase: if wolf && leader != 0. {
                    (leader * 0.381966 + 0.25 * slot) % 1.
                } else {
                    (a.id as f64 * 0.381966) % 1.
                },
                world: self.scroll + x,
                ..Default::default()
            });
            let dt = (clock - g.clock).max(0.);
            let mut dx = 0.;
            let mut dy = 0.;
            if wolf {
                if slot != 0. && leader != 0. && tell != 0. && howl {
                    g.howl = Some((clock + (tell - fraction) / FPS, p.clone()));
                }
                let mut rear = x;
                let mut crowd: f64 = 0.;
                let mut push = 0.;
                for other in &pack {
                    if *other == m {
                        continue;
                    }
                    let oe = get(other, "e");
                    let ox = n(&get(other, "p"), "x");
                    if attack_id(&oe) == attack::HOWL {
                        rear = rear.max(ox)
                    }
                    let gap = x - ox;
                    let near = clamp((1.37 - gap.abs()) / 0.65);
                    crowd = crowd.max(near);
                    push += near
                        * if gap == 0. {
                            (a.id as f64 - n(&oe, "id")).signum()
                        } else {
                            gap.signum()
                        };
                }
                let escort =
                    howl && slot > 0. && (leader != 0. || flag(&e, "open") && incoming < 0.4);
                let rank = escort || leader != 0. && howl;
                let room = clamp((self.gpu.left + self.gpu.width - rear) / 0.54);
                let spread = if rank {
                    crowd * mix((slot - 2.5) * 0.085, (slot - 1.) * 0.183, room)
                } else {
                    0.21 * push.clamp(-1., 1.)
                };
                let lane = crowd
                    * if rank {
                        if slot % 2. != 0. {
                            0.126
                        } else {
                            -0.098
                        }
                    } else if depth == 0. {
                        0.
                    } else {
                        depth.signum() * 0.094
                    };
                let blend = if fresh { 1. } else { 1. - (-dt * 16.).exp() };
                g.spread = mix(g.spread, spread, blend);
                g.lane = mix(g.lane, lane, blend);
                let weight = clamp((x - 0.73) / if rank { 0.51 } else { 0.82 })
                    * smooth(if escort {
                        1.
                    } else if tell != 0. {
                        (tell - fraction) / 10.
                    } else {
                        (incoming - 0.15) / 0.18
                    });
                dx = g.spread * weight;
                dy = g.lane * weight;
                a.r.root.pos.x += dx;
                a.r.root.pos.z += dy / pitch();
                a.x += dx;
                a.y += dy;
            }
            let world = self.scroll + x + dx;
            let grounded = !["tell", "stun", "retreat", "open", "leap"]
                .iter()
                .any(|k| flag(&e, k));
            // A marked wolf that keeps its distance backs away over the road.
            let stalks = wolf && !self.reduced && tell - fraction > if howl { 15. } else { 10. }
                && !["stun", "retreat", "open", "leap"].iter().any(|k| flag(&e, k));
            let step = if fresh || self.resized {
                0.
            } else if stalks {
                (g.world - world).clamp(-0.5, 0.5)
            } else if !grounded {
                0.
            } else {
                (g.world - world).max(0.)
            };
            let stride = if wolf {
                wolf_stride_for(a.id as f64)
            } else {
                road_stride(kind(&e) as f64)
            };
            g.world = world;
            let drawn = if wolf { size } else { a.r.root.scale.y };
            g.phase += step / (drawn * stride);
            if dt > 0. || step != 0. || !grounded {
                g.run = (step.abs() > 1e-10) as u8 as f64
            }
            g.clock = clock;
            let launch = if tell != 0. {
                clamp(1. - (tell - fraction) / if howl { 15. } else { 10. })
            } else {
                1. - clamp(incoming / 0.19)
            };
            let q = a.pose.as_ref().unwrap();
            a.r.gait(
                &q.p,
                &q.c,
                g.phase,
                g.run,
                launch,
                0.,
                a.id as f64,
                tremor / size,
            );
            if !wolf && !self.reduced {
                // The drawn cycle is close to the road speed. The planted boot
                // makes up the rest.
                let floor = a.r.root.pos.y;
                let mut feet = a.feet;
                feet.apply(&mut a.r, floor, self.scroll, self.time, true);
                a.feet = feet;
            }
            if wolf && !self.reduced && !(flag(&e, "leader") && flag(&e, "slot")) && !flag(&e, "stun") {
                // The pack takes its places first. Then the jaws close on time.
                let struck = if tell != 0. { (fraction - tell) / FPS } else { incoming };
                let mut reach = a.reach;
                reach.land(&mut a.r, attack_id(&e), struck, self.duel, false);
                a.reach = reach;
            }
            if a.r.key == 4 {
                let mut reach = a.reach;
                reach.apply(&mut a.r, 0, 1., self.duel, Haul::Trail, 0., None, None, false);
                let floor = a.r.root.pos.y;
                reach.carry(&mut a.r, false, 1., 0., 0., floor);
            }
            self.shadow.footing(
                &a.r,
                n(&p, "y") + dy,
                false,
                depth + dy,
                a.berth.fade(),
                (!self.reduced).then_some((&mut a.soles, clock, self.scroll, self.resized)),
            );
        }
    }
    fn release(&self, a: &mut Actor, m: &J, age: f64, y: f64, style: &'static str) {
        let dt = self.time - a.last;
        if a.pose.is_none() || dt <= 0. || dt > 0.08 || age < -0.085 || age >= dt {
            return;
        }
        let e = get(m, "e");
        let source = if style == "slam" && attack_id(&e) != attack::SLAM {
            get(m, "prev")
        } else {
            e
        };
        if !source.is_truthy() {
            return;
        }
        let p = get(m, "p");
        let start = (age - dt).max(-0.085);
        let end = age.min(0.);
        let steps = ((end - start) * 240. - 1e-7).ceil() as usize;
        let root = a.r.root.pos;
        for i in 1..=steps {
            if i == steps && end == age {
                break;
            }
            let t = if i == steps {
                end
            } else {
                mix(start, end, i as f64 / steps as f64)
            };
            let ago = age - t;
            let f = 1. - ago / dt;
            let x = mix(root.x, n(&p, "x"), f);
            let height = mix(root.y, (-y + pitch() * root.z) / rise(), f);
            let sample = copy(m);
            let pose = copy(&p);
            let enemy = copy(&source);
            put(
                &enemy,
                "tell",
                if attack_id(&source) == attack::WAVE {
                    n(&source, "tell") - n(m, "fraction") + ago * FPS
                } else {
                    -t * FPS
                },
            );
            put(&pose, "x", x);
            put(&pose, "y", pitch() * root.z - rise() * height);
            put(&sample, "p", pose);
            put(&sample, "e", enemy);
            put(&sample, "fraction", 0.);
            put(&sample, "time", n(m, "time") - ago);
            put(
                &sample,
                "incoming",
                if t == 0. { 0. } else { f64::INFINITY },
            );
            let q = monster_stance_js(&sample);
            a.r.root.pos = V::new(x, height, root.z);
            a.r.pose(&q, &q.channels(), n(m, "time") - ago, 0.);
            a.trail.record(
                &a.r,
                style,
                self.time - age,
                true,
                self.time - ago,
                self.time,
                self.frame,
            );
        }
    }
}

#[wasm_bindgen]
impl ModelStage {
    pub fn foe(&mut self, motion: J) -> J {
        let m = copy(&motion);
        // Labels and hits read the pose after this, so they learn the shift.
        let shared = get(&m, "p");
        let p = copy(&shared);
        put(&m, "p", &p);
        let e = get(&m, "e");
        let k = kind(&e);
        let boss = n(&m, "bossId") as u32;
        let id = n(&e, "id") as i32;
        let key = if k == 6 { 100 + boss } else { k as u32 };
        let clock = n(&m, "time");
        let locked = flag(&m, "locked");
        if k == 6 {
            self.boss = motion;
            put(&p, "size", n(&p, "size") * self.keeper(boss));
        }
        if !flag(&e, "leader") && matches!(k, 1 | 2 | 4) {
            let x = n(&p, "x");
            put(
                &p,
                "x",
                x + match k {
                    4 => 0.102,
                    2 => -0.094,
                    _ => -0.022,
                } * smooth((x - 0.88) / 0.86),
            );
        }
        let mut a = self.acquire(key, id);
        let last = a.last;
        let mv = attack_id(&e);
        let tell = n(&e, "tell");
        let fraction = n(&m, "fraction");
        if k == 2 && flag(&e, "slot") && mv == attack::HOWL && tell == 0. && flag(&e, "open") {
            if let Some((end, prev)) = a.gait.as_ref().and_then(|g| g.howl.as_ref()) {
                let age = clock - end;
                if (0. ..0.4).contains(&age) {
                    let f = smooth(age / (0.16 + 0.03 * n(&e, "slot")));
                    let l = lane(&p, &e);
                    let depth = mix(get(prev, "depth").as_f64().unwrap_or(l), l, f);
                    put(&m, "incoming", age);
                    put(&p, "depth", depth);
                    put(&p, "y", n(&p, "y") + depth - l);
                    for name in ["x", "size"] {
                        put(&p, name, mix(n(prev, name), n(&p, name), f));
                    }
                }
            }
        }
        a.warns = k == 6 && tell != 0.;
        a.sim = n(&p, "x");
        if k != 6 {
            // The sim stacks runners on one spot. Drawn, they queue up, and
            // they leave a keeper alone while it gives a warning.
            let x = n(&p, "x");
            let mut to = x;
            // Bats and floating casters have the air to themselves, except
            // around a keeper, where everybody stands in one line.
            let duel = self.room.is_some();
            let queue: Vec<_> = self
                .queue
                .iter()
                .filter(|q| duel && q.3 || !duel && layer(q.2) == layer(k))
                .map(|q| (q.0, q.1, q.2))
                .collect();
            to += queue_offset(k, id, x, &queue);
            if k == 2 && mv == attack::HOWL && tell - fraction > 14. {
                // The pack falls back to gather and closes in again. It does
                // not gallop on one spot of the screen.
                let u = (tell - fraction - 14.) / (n(&e, "windup") - 14.).max(1.);
                to += 0.7 * (std::f64::consts::PI * u.clamp(0., 1.)).sin();
            }
            let dt = (self.time - last).clamp(0., 0.12);
            a.dodge = if a.pose.is_none() {
                to - x
            } else {
                sidle(a.dodge, to - x, dt)
            };
            // Its own strike still lands where the sim says.
            let free = if tell != 0. {
                // Only the first in line reaches the hero. The others keep
                // the gap, though the whole pack shares one warning.
                smooth((tell - fraction - 1.) / 12.).max(smooth((x - 1.35) / 0.4))
            } else {
                smooth((n(&m, "incoming") - 0.2) / 0.4).max(smooth((x - 1.35) / 0.4))
            };
            // The hero cuts at the sim position, so whoever is right in front
            // of him stays there. The next in line keeps its gap.
            a.slide = a.dodge * free * smooth((x - 0.85) / 0.45);
            if let Some(room) = self.room {
                let busy = tell != 0. || n(&m, "incoming") < 0.45;
                let line: Vec<_> = self.queue.iter().filter(|q| q.0 != id && q.4.is_finite()).map(|q| (q.4, q.2, q.5)).collect();
                let edge = self.gpu.left + self.gpu.width;
                a.slide = a.berth.step(k, x + a.slide, busy, self.warning, &line, room, edge, self.time + id as f64 * 1e-6, dt) - x;
            } else {
                a.berth.leave(dt);
            }
            put(&p, "x", x + a.slide);
            put(&shared, "x", x + a.slide);
        }
        if !matches!(k, 3 | 5 | 6 | 9) {
            // Runners pass their keeper on the near side of the road, and
            // two side by side split up. All of them close in on the hero.
            let x = n(&p, "x");
            let base = lane(&p, &e);
            let want = runner_lane(k, id, x, base, &self.standing);
            a.lane = if a.pose.is_none() {
                want
            } else {
                mix(want, a.lane, (-(self.time - last).max(0.) * 9.).exp())
            };
            let close = smooth((x - 0.95) / 0.7)
                * if tell != 0. {
                    smooth((tell - fraction) / 9.)
                } else {
                    1.
                };
            a.shift = a.lane * close;
            put(&p, "depth", base + a.shift);
            put(&p, "y", n(&p, "y") + a.shift);
        }
        // Steel met steel. The recoil runs over whatever the sim does next.
        let met = self.find(|v| {
            let age = self.time - n(v, "start");
            n(v, "id") == id as f64
                && kind(v) == fx::PARRY
                && contact::melee(n(v, "attack") as i32)
                && (0. ..Clash::END).contains(&age)
        });
        let clash = (k == 6 && met.is_truthy() && !locked && !self.reduced)
            .then(|| {
                // The body stops for the whole hit. The steel lets go sooner.
                let sword = self.pool.iter().find(|h| h.r.key == 0 && h.seen + 1 >= self.frame);
                let sword = sword.map(|h| (h.socket("hand"), h.socket("tip")));
                Clash {
                    t: self.time - n(&met, "start"),
                    hold: self.hold(&met).clamp(0.05, 0.085),
                    guard: contact::guard(sword, self.duel),
                }
            });
        if k == 6 && !locked {
            // The sim's keeper may change its plan in one tick. The drawn one
            // has to cover the ground.
            let x = n(&p, "x");
            let dt = (self.time - last).clamp(0., 0.12);
            if a.pose.is_none() || self.reduced {
                a.glide = 0.;
            } else {
                let jump = a.drawn - x - a.glide;
                if jump.abs() > 0.1 + 22. * dt {
                    a.glide += jump;
                    a.span = a.glide.abs().max(0.3);
                } else {
                    let step = a.span / 0.26 * dt;
                    a.glide -= a.glide.clamp(-step, step);
                }
            }
            let to = x + a.glide + clash.map_or(0., |c| c.away() * n(&p, "size"));
            a.drawn = x + a.glide;
            a.slide = to - x;
            put(&p, "x", to);
            put(&shared, "x", to);
        }
        let lord = key == 102;
        let reaction_end = if lord { 0.73 } else { 0.432 };
        let time = self.time;
        let same = |v: &J| n(v, "id") == id as f64;
        let age = |v: &J| time - n(v, "start");
        let guarded = self.find(|v| {
            same(v)
                && n(v, "target") > 0.
                && (kind(v) == fx::PARRY
                    || lord && (kind(v) == fx::TIDE || blade_strike(n(v, "kind"))))
                && !flag(v, "damage")
                && age(v) >= 0.
                && age(v) < n(&m, "wound").min(reaction_end)
        });
        let wound = if guarded.is_truthy() {
            age(&guarded)
        } else {
            n(&m, "wound")
        };
        let lunge = self.marks.iter().find(|v| {
            lord && !locked
                && same(v)
                && n(v, "target") == 6.
                && blade_strike(n(v, "kind"))
                && age(v) < 0.
                && age(v) > -0.14
        });
        let mark = if guarded.is_truthy() {
            guarded
        } else {
            self.find(|v| {
                wound < reaction_end
                    && same(v)
                    && n(v, "target") > 0.
                    && flag(v, "damage")
                    && kind(v) != fx::HIT
                    && (age(v) - wound).abs() < 1e-5
            })
        };
        if tell > a.tell {
            a.combo = a.combo % 3 + 1
        }
        a.tell = tell;
        let prev_slam = attack_id(&get(&m, "prev")) == attack::SLAM;
        a.slam = key == 100 && wave_step(&e, fraction) < 1. && (prev_slam || a.slam);
        let hold = self.hold(&mark);
        let reaction = reaction_time(wound, hold, 0.29);
        let tremor = impact_tremor(wound, hold);
        let blow = self.find(|v| {
            !self.reduced
                && !locked
                && k == 6
                && same(v)
                && kind(v) == fx::HIT
                && (0. ..0.31).contains(&age(v))
                && melee(v)
        });
        let incoming = n(&m, "incoming");
        let chained_blow = blow.is_truthy() && mv == attack::WAVE && tell != 0.;
        let elapsed = if chained_blow {
            (n(&e, "windup") - tell + fraction) / FPS
        } else {
            incoming
        };
        let pose_age =
            if blow.is_truthy() && !(boss == 0 && n(&blow, "attack") == attack::SLAM as f64) {
                hit_stop(
                    elapsed,
                    0.,
                    if chained_blow { 0.15 } else { 0.29 },
                    impact_duration_js(&blow, false),
                )
            } else {
                elapsed
            };
        let recoil = if !locked && hold != 0. && wound <= incoming {
            wound - reaction
        } else {
            0.
        };
        let pm = copy(&m);
        let t = if locked {
            clock
        } else {
            clock
                - if hold != 0. {
                    wound - reaction
                } else if elapsed == pose_age {
                    0.
                } else {
                    elapsed - pose_age
                }
        };
        put(&pm, "time", t);
        put(&pm, "wound", reaction);
        if let Some(v) = lunge {
            put(
                &pm,
                "approach",
                clamp(-age(v) / (0.14f64).min(n(v, "start") - n(v, "tick"))),
            );
        }
        if blow.is_truthy() {
            put(&pm, "landed", get(&blow, "attack"));
            if lord {
                put(&pm, "clashAge", elapsed);
            }
        }
        if chained_blow {
            put(&pm, "fraction", pose_age * FPS - (n(&e, "windup") - tell));
        } else {
            put(&pm, "incoming", (pose_age - recoil).max(0.));
        }
        put(&pm, "hit", &mark);
        put(&pm, "risingCut", flag(&self.event(&mark), "rising"));
        if a.combo != 0 {
            put(&pm, "combo", a.combo);
        }
        put(&pm, "slamChain", a.slam);
        let mut q = Pose::new(monster_stance_js(&pm));
        if matches!(key, 101 | 103..=108) {
            // Keepers are heavy. A broken seal moves them half a body at most.
            q.c[22] *= 0.45;
            // Wings, hats and briars reach far behind, so those three move less.
            q.c[23] *= if matches!(key, 101 | 103 | 106) { 0.3 } else { 0.6 };
        }
        let size = n(&p, "size");
        let x = n(&p, "x") + q.c[23] * size - a.inset;
        // Until the blow lets go a keeper crosses ground, it does not jump.
        let due = if tell != 0. { (fraction - tell) / FPS } else { incoming };
        let free = k == 6
            && !locked
            && !self.reduced
            && a.pose.is_some()
            && mv != attack::BLINK
            && wound > 0.05
            // A beaten keeper falls onto the sword, which does not wait.
            && !(n(&m, "doom") > 0.)
            && !(contact::melee(mv) && (-0.3..0.12).contains(&due));
        let cut_age = lord_cut_age_js(&m);
        let odachi = cut_age.is_some();
        let y = if (odachi || lord && flag(&e, "retreat")) && !flag(&e, "leap") {
            0.
        } else {
            n(&p, "y")
        };
        let y = if (k == 6 && key != 106 || matches!(k, 5 | 9)) && !locked {
            // The top of a leap, a retreat or a hover stays below the keeper's name and seals.
            let road = lane(&p, &e);
            let tall = if key == 103 { 1.2 } else { 1.05 };
            let room = (road - self.gpu.top - 0.46 - tall * size).max(0.12);
            let up = (road - y).max(0.);
            road - up / (1. + (up / room).powi(4)).powf(0.25)
        } else {
            y
        };
        let y = if clash.is_some() && a.pose.is_some() {
            let dt = (self.time - last).clamp(0., 0.12);
            mix(a.at_y, y, 1. - (-dt * 12.).exp())
        } else {
            y
        };
        a.at_y = y;
        // A leap that is broken off ends on the road, not in mid-air.
        let aloft = crate::foes::aloft(mv, tell != 0., tell - fraction);
        let grounded = !matches!(n(&p, "sprite") as i32, 2 | 4) && k != 2;
        let dt = (self.time - last).clamp(0., 0.12);
        let height = (lane(&p, &e) - y).max(0.);
        if k == 6 && a.pose.is_none() && !locked && !self.reduced && tell == 0. {
            // Keepers come down on the road. Nobody just appears.
            a.born = self.time;
            if grounded {
                (a.alt, a.vy) = (1.9, -1.5);
            }
        }
        if grounded && aloft {
            (a.alt, a.vy) = (height, 0.5);
        } else if grounded && a.alt > 0. {
            a.vy -= 11. * dt;
            a.alt += a.vy * dt;
            if a.alt <= 0. {
                (a.alt, a.landed) = (0., self.time);
            }
        }
        let falling = grounded && !aloft && a.alt > height;
        let y = if falling { lane(&p, &e) - a.alt } else { y };
        let y = if grounded { y } else { y - 1.9 * (1. - smooth((self.time - a.born) / 0.6)) };
        // Whatever leaves the road stays under the top edge.
        let y = if k == 6 && !locked { (y + a.sink).min(lane(&p, &e).max(y)) - if grounded && !aloft && !falling { 0. } else { a.heave } } else { y };
        put(&p, "y", y);
        let hit = tell != 0. && tell - fraction < 7. || incoming < 0.15;
        let keeper = matches!(key, 100 | 102);
        let walk = !["tell", "stun", "retreat", "open"]
            .iter()
            .any(|s| flag(&e, s));
        let plant =
            mv == attack::SLAM && tell == 0. && incoming <= if key == 100 { 0.45 } else { 0.15 }
                || keeper && walk;
        let slam = mv == attack::SLAM && key == 100 || a.slam;
        let chained = mv == attack::WAVE && prev_slam;
        let cut = odachi && !chained;
        let age = if chained {
            (n(&e, "windup") - tell + fraction) / FPS
        } else {
            cut_age.unwrap_or(if tell != 0. {
                (fraction - tell) / FPS
            } else {
                incoming
            })
        };
        if !self.reduced && !locked && (cut || slam) {
            self.release(&mut a, &m, age, y, if cut { "odachi" } else { "slam" });
        }
        let instant = locked
            || odachi
            || slam
            || lunge.is_some()
            || wound < 0.29
            || lord && kind(&mark) == fx::TIDE
            || flag(&mark, "breaksSeal")
            || kind(&mark) == fx::RIPOSTE;
        a.damp(
            &mut q,
            time,
            if k == 6 && !lord && key != 100 && !locked && tell == 0. && (0.2..0.8).contains(&wound) {
                // Thrown off balance, it catches itself over ten drawings.
                8.
            } else if k == 6 && !locked && flag(&e, "stun") && wound < 0.12 {
                // A keeper is driven to its knees, not switched there.
                34.
            } else if clash.is_some() && !lord && key != 100 {
                // The next move may already have begun. The body still has
                // to come up out of the blow that was stopped.
                13.
            } else if instant {
                0.
            } else if k == 6 && !hit && tell != 0. && n(&e, "windup") - tell + fraction < 7. {
                // A new warning grows out of the last pose.
                13.
            } else if hit {
                88.
            } else {
                27.
            },
            plant,
        );
        let depth = lane(&p, &e);
        let z = depth / pitch() - if k == 6 { 0.02 } else { 0.06 };
        // One full flash in any third of a second. Cuts that land inside it
        // only tint, so a flurry stays under three flashes a second.
        let recent = mark.is_truthy()
            && self
                .find(|v| {
                    let gap = n(&mark, "start") - n(v, "start");
                    same(v) && flag(v, "damage") && kind(v) != fx::HIT && gap > 1e-5 && gap < 0.34
                })
                .is_truthy();
        let fade = a.berth.fade();
        self.place(
            &mut a,
            q,
            x,
            y,
            z,
            size,
            clock,
            // Two drawings, then the recoil reads in full color.
            clamp(1. - (n(&m, "wound") - 0.034) / 0.03)
                * if k == 6 { 0.85 } else { 0.95 }
                * if recent { 0.2 } else { 1. },
            fade,
            locked,
            tremor,
        );
        if k == 6 {
            // The stance itself can carry him off his mark.
            put(&shared, "drawn", a.socket("torso").x);
        }
        if k != 2 {
            if k == 7 && !flag(&e, "stun") && !flag(&e, "retreat") {
                let w = clamp(if tell != 0. {
                    (tell - fraction) / 2.
                } else {
                    (incoming - 0.15) / 0.18
                });
                if w > 0. {
                    a.r.bow(w);
                }
            }
            let q = a.pose.as_ref().unwrap();
            a.r.creature(
                t,
                tell - fraction,
                tell != 0.,
                0.,
                if self.reduced { 0. } else { id as f64 },
                &q.p,
                &q.c,
            );
        }
        let dt = (time - last).clamp(0., 0.1);
        if k == 6 {
            // The pose locks its boots to the road and lets go of them at once,
            // so the limit is on the hips that are seen, not on the root.
            let hips = a.r.point("hips").x;
            let windup = contact::melee(mv) && due < -0.02;
            let glides = (free || windup && wound > 0.05 && !locked && !self.reduced && mv != attack::BLINK)
                && a.stood.is_finite()
                && dt > 0.;
            // After a blow it holds its ground on both feet, and only then
            // steps or hops away. It never slides out of the lunge.
            if contact::melee(mv) && tell == 0. && incoming < 0.06 || clash.is_some_and(|c| c.t < 0.06) {
                a.blown = time;
            }
            let rooted = tell == 0. || tell - fraction > 14.;
            let go = if rooted { smooth((time - a.blown - 0.42) / 0.16) } else { 1. };
            let most = if free { 0.15 + 8.85 * go } else { 22. } * dt;
            let shown = if glides { hips.clamp(a.stood - most, a.stood + most) } else { hips };
            a.r.root.pos.x += shown - hips;
            a.stood = shown;
            // No limb turns faster than a body can throw it, so one move grows
            // out of the other. Blows and fresh wounds keep their snap.
            let held = free && wound > 0.1 && clash.is_none();
            a.turned = a.r.ease(&a.turned, if held { 18. * dt } else { f64::INFINITY });
        }
        // Backing off, whatever the reason: the drawn body moves away.
        let at = a.r.root.pos.x + self.scroll;
        if dt > 0. {
            let away = a.was.is_finite() && (at - a.was) / dt > 0.12;
            let ease = 1. - (-dt * if away { 14. } else { 5. }).exp();
            a.back += (f64::from(away) - a.back) * ease;
        }
        a.was = at;
        let backing = k == 6 && !self.reduced && !locked && a.back > 0.08;
        let haul = if tell != 0. && !flag(&e, "stun") {
            Haul::Swing
        } else if walk && !(k == 6 && (backing || incoming < 0.9)) {
            Haul::Trail
        } else {
            Haul::Rest
        };
        let blow = if flag(&e, "stun") || flag(&e, "leader") && flag(&e, "slot") {
            0
        } else {
            mv
        };
        let struck = if tell != 0. {
            (fraction - tell) / FPS
        } else {
            incoming
        };
        let mut reach = a.reach;
        let windup = n(&e, "windup");
        let pose = (tell != 0. && blow != 0 && wave_step(&e, fraction) >= 1.)
            .then(|| {
                let lead = cast_frames(mv as f64).max(0.) / FPS;
                contact::gesture(key, mv, struck + lead, (windup - tell + fraction) / FPS)
            })
            .flatten();
        let air = matches!(n(&p, "sprite") as i32, 2 | 4);
        if !self.reduced && !locked && k != 2 && k != 3 {
            // A hit bends the body even while it is backing away.
            let striking = tell != 0. && tell - fraction < 4. || incoming < 0.07;
            if !striking && clash.is_none() {
                let force = if k == 6 { 0.8 } else { 0.5 };
                let force = if kind(&mark) == fx::PARRY { 1.25 } else { force };
                contact::flinch(&mut a.r, reaction, force, kind(&mark) == fx::FINISH);
                contact::flinch(&mut a.r, self.time - a.landed, 0.7, true);
            }
        }
        if k == 6 && !self.reduced {
            let still = tell == 0. && incoming > 0.45 && clash.is_none() && !locked && !aloft && !falling;
            a.calm += (if still { 1. } else { 0. } - a.calm) * (1. - (-dt * 5.).exp());
            contact::rest(&mut a.r, time, a.calm);
        }
        // Walkers are planted later, once the whole pack is known.
        let marching = !air && !keeper && walk && incoming >= if odachi { 0.52 } else { 0.31 };
        if !air && k != 2 && !marching {
            let leap = aloft || falling;
            let lunging = blow != 0 && contact::melee(mv) && tell != 0. && tell - fraction < 3.;
            let step = !self.reduced && k == 6 && (!walk || backing) && !leap && !lunging;
            let floor = a.r.root.pos.y;
            let mut feet = a.feet;
            feet.back = if step { a.back } else { 0. };
            feet.apply(&mut a.r, floor, self.scroll, time, step);
            a.feet = feet;
        }
        // The wave has just been cast against a blow that it can turn.
        let guarded = k == 6
            && !self.reduced
            && self
                .find(|m| kind(m) == fx::TIDE && (0. ..0.5).contains(&(self.time - n(m, "start"))))
                .is_truthy();
        reach.apply(&mut a.r, blow, struck, self.duel, haul, dt, pose, clash, guarded);
        if let Some(at) = reach.spark.filter(|_| clash.is_some()) {
            // The sparks fly from the steel, not from the keeper's chest.
            let lean = -0.6;
            put(&met, "contact", record!(("x", at.x), ("y", at.y), ("dx", 0.), ("dy", 0.), ("angle", lean), ("crossing", lean - 1.2)));
        }
        if matches!(key, 4 | 100) && !locked && clash.is_none() {
            // The parried head bounces off and drags the arm after it.
            let lands = (blow != 0 && contact::melee(blow)).then_some(struck);
            let kick = if tell == 0. { contact::recoil(reaction, lands) } else { 0. };
            let floor = if aloft || falling { f64::NEG_INFINITY } else { a.r.root.pos.y };
            reach.carry(&mut a.r, blow != 0 && contact::melee(blow), struck, dt, kick, floor);
        }
        if !locked && !self.reduced && k != 2 {
            let on = if blow != 0 && contact::melee(mv) {
                // The follow-through is one arc. The guard comes later.
                1. - smooth((struck + 0.12) / 0.05) * (1. - smooth((struck - 0.35) / 0.25))
            } else {
                1.
            };
            reach.bare(&mut a.r, dt, on * clash.map_or(1., |c| 1. - c.weight()));
            if k == 6 && clash.is_none() {
                let hero = self.pool.iter().find(|h| h.r.key == 0 && h.seen + 1 >= self.frame);
                let at = hero.map_or(0., |h| h.r.point("hips").x);
                let spent = if tell == 0. { struck } else { -1. };
                reach.part(&mut a.r, mv, spent, self.duel, at, dt);
            }
        }
        if !locked && !self.reduced && clash.is_none() && k != 2 {
            reach.land(&mut a.r, blow, struck, self.duel, guarded);
            reach.spare(&mut a.r, blow, struck, self.duel, get(&m, "dodged").as_f64(), dt);
        }
        reach.keep(&a.r);
        a.reach = reach;
        if k == 6 && !self.reduced && a.r.has("tip") && !matches!(key, 103 | 106) {
            // A long weapon rests on the road, not in the ledge below it.
            for _ in 0..2 {
                let low = self.hulls.get(&key).map_or(0., |h| h.low(&a.r, a.r.index("weapon")));
                let over = low - (self.gpu.bar - 0.1);
                if over > 0. {
                    contact::Reach::raise(&mut a.r, over.min(0.9));
                }
            }
        }
        let doom = n(&m, "doom");
        if k == 6 && doom > 0. && !self.reduced && !locked {
            let floor = a.r.root.pos.y;
            collapse::open(&mut a.r, smooth(1.4 * (1. - (doom - fraction).max(0.) / crate::engine::DOOM as f64)), floor);
        }
        if k == 6 {
            self.contain(&mut a, dt);
            // Halo, mist, cast light and labels follow the finished pose.
            put(&shared, "drawn", a.socket("torso").x);
            put(&shared, "crown", socket(a.socket("head")));
            if a.r.has("hand") {
                put(&shared, "palm", socket(a.socket("hand")));
            }
        }
        if k == 2 || marching {
            a.pack = Some((pm, tremor));
        } else {
            a.gait = None;
            self.footing(&mut a, y, air, depth, fade, keeper);
        }
        // The striking blade crosses in front of the hero, never through.
        // Towards the camera only: the picture does not move.
        if (k == 6 || k == 4) && blow != 0 && contact::melee(mv) {
            let near = 0.95 * smooth((struck + 0.12) / 0.06) * (1. - smooth((struck - 0.3) / 0.15));
            a.r.root.pos += V::new(0., pitch() / rise(), 1.) * near;
        }
        let sickle = k == 1 && mv == attack::SLASH && !(flag(&e, "leader") && flag(&e, "slot"));
        if !self.reduced
            && !locked
            && (k == 6 || k == 4 || sickle)
            && (cut || sickle || mv == attack::SLAM || chained)
            && age >= if cut { -0.08 } else { -0.085 }
            && age <= if cut || slam { 0.07 } else { 1. / FPS }
        {
            a.trail.record(
                &a.r,
                if cut {
                    "odachi"
                } else if sickle {
                    "sickle"
                } else {
                    "slam"
                },
                time - age,
                true,
                time,
                time,
                self.frame,
            );
        }
        let tip = socket(a.socket(if k == 2 { "head" } else { "tip" }));
        self.active.push(a);
        tip
    }
    pub fn defeated(&mut self, m: J, clock: f64, locked: bool) {
        let p = get(&m, "pose");
        let k = -n(&m, "target") as u32;
        let id = n(&m, "id") as i32;
        let keeper = n(&m, "keeper") as u32;
        let start = n(&m, "start");
        let age = self.time - start;
        if age < 0. {
            if flag(&m, "held") {
                self.foe(record!(
                    ("e", get(&m, "held")),
                    ("p", copy(&p)),
                    ("bossId", keeper),
                    ("time", clock),
                    ("fraction", 1.),
                    ("incoming", 1.),
                    ("wound", 1.),
                    // Beaten: his guard stays open until the cut lands.
                    ("doom", 1e-3),
                    ("locked", locked),
                    ("reduced", self.reduced)
                ));
            }
            return;
        }
        let mut a = self.acquire(if k == 6 { 100 + keeper } else { k }, id);
        let step = (self.time - a.last).clamp(0., 0.1);
        let hold = self.hold(&m);
        let fall = if k == 6 { heavy_stop(age, hold) } else { hit_stop(age, 0., 0.36, hold) };
        if a.fall.is_none() {
            // A body thrown back lands short of the next foe in line.
            let old = n(&p, "x");
            if k == 6 && a.pose.is_some() && !self.reduced {
                // It dies where it stands, not where the sim has it.
                a.slide = a.r.root.pos.x - old;
                (a.inset, a.heave) = (0., 0.);
            }
            put(&p, "x", old + a.slide);
            // The killing blow and its number land on the body as drawn.
            if old.abs() > 0.1 && a.slide != 0. {
                for v in self.marks.iter() {
                    if n(&v, "id") as i32 == id && (n(&v, "start") - start).abs() < 0.2 {
                        put(&v, "x", n(&v, "x") * (1. + a.slide / old));
                        if let Some(tag) = get(&v, "tagX").as_f64() {
                            put(&v, "tagX", tag + a.slide);
                        }
                    }
                }
            }
            if k == 6 && a.pose.is_some() && !self.reduced {
                a.frozen = Some(Frozen::new(&a.r));
                let floor = (pitch() * a.r.root.pos.z - n(&p, "depth") - a.shift) / rise();
                a.top = fall::clearance(&a.r, floor);
            }
            let from = n(&p, "x");
            a.room = self
                .standing
                .iter()
                .filter(|(other, x, _)| *other != id && *x > from)
                .map(|(_, x, _)| (x - from) / n(&p, "size") - 0.62)
                .fold(f64::INFINITY, f64::min)
                .max(0.24);
            a.fall = Some((
                a.pose.take().unwrap_or_else(|| {
                    Pose::new(hero_stance_js(&idle(), self.time, false, false, f64::NAN))
                }),
                start,
            ));
        }
        let base = &a.fall.as_ref().unwrap().0;
        let Some(impact) = defeat_stance_js(
            &m,
            &base.p,
            &base.c,
            if hold != 0. { start + fall } else { self.time },
            flag(&self.event(&m), "rising"),
            self.reduced,
        ) else {
            return;
        };
        let v = impact.fall();
        let (mut x, mut y, flash, mut fade) = (v[0], v[1], v[2], v[3]);
        let size = n(&p, "size") * if k == 6 { self.keeper(keeper) } else { 1. };
        // Bodies are thrown to the back of the road, out of the way of the
        // runners behind them.
        let clear = match (k, keeper) {
            _ if self.reduced => 0.,
            // The wyrm's long neck needs road below it.
            (6, 6) => 0.16 * smooth(age / 0.35),
            (6, _) => 0.,
            _ => 0.1 * smooth(age / 0.35),
        };
        // Lifted up the road until body and weapon clear the controls.
        let clear = clear + if k == 6 { a.heave } else { 0. };
        let depth = n(&p, "depth") + a.shift - clear;
        let key = if k == 6 { 100 + keeper } else { k };
        let cause = get(&m, "cause").as_f64().unwrap_or(n(&m, "kind")) as i32;
        // Reduced motion keeps the quiet kneel without the tumbling.
        let body = (!self.reduced).then(|| {
            let force = match cause {
                fx::BOLT => 0.6,
                fx::DASH | fx::SHATTER | fx::STAR => 1.18,
                _ => 1.,
            };
            let up = if keeper == 6 && k == 6 && a.frozen.is_some() {
                a.top
            } else {
                (depth + clear - a.shift - n(&p, "y")) / size
            };
            fall::finish(key, id as f64, fall, force, up)
        });
        if let Some(f) = &body {
            // Ease into the limit, so a short throw keeps its arc.
            let away = f.away / (1. + (f.away / a.room).powi(4)).powf(0.25);
            x = n(&p, "x") + away * size;
            if k == 6 {
                // A keeper ends whole inside the frame, however far back it
                // was struck. The long bodies need more room.
                let right = self.gpu.left + self.gpu.width - 0.12;
                let [lo, hi] = collapse::span(key).unwrap_or([-0.5, 1.5]);
                let most = right - hi * size;
                let least = (0.62 - lo * size).min(most);
                // One move to one resting place. Thrown first and corrected
                // later, the body flew out and slid back.
                let from = n(&p, "x");
                let rest = fall::finish(key, id as f64, 9., 1., 0.).away;
                let end = (from + rest * size).max(least).min(most);
                x = mix(from, end, smooth(fall / 0.6));
            }
            y = depth - f.up * size;
            if k == 6 {
                // Its last rise stays on the canvas too.
                y = y.max(self.gpu.top + 0.4 + 0.95 * size).min(depth.max(y));
            }
            // The road's dead lose a little colour at once, a wolf first. Shape
            // and dye stay until the ash takes them.
            let out = match k {
                6 => 0.,
                2 => 0.12 * smooth(age / 0.14),
                _ => 0.12 * smooth((age - 0.1) / 0.3),
            };
            fade = fall::ash(f, k == 6, age).max(out);
        }
        if k != 6 {
            let here = a.x;
            let near = self.standing.iter().any(|&(other, ox, key)| other != id && in_the_way(k as i32, key as i32, ox - here));
            if a.hurry > 0. || near && age > 0.08 {
                a.hurry += step / BURN;
            }
            fade = fade.max(clamp(a.hurry).sqrt());
        }
        if fade >= 1. {
            // Remembered, or the next picture would start its fall again.
            self.pool.push(a);
            return;
        }
        if let Some(room) = self.room.filter(|_| k != 6 && !a.berth.front && !self.reduced) {
            // A keeper that backs into a fallen escort shoves the body along.
            a.inset = a.inset.min(x - (room.right + 0.45));
        }
        x -= a.inset;
        let z = depth / pitch() - if k == 6 { 0.02 } else { 0.06 };
        // A dead body has no breath, wing beat or wind left in it.
        let still = body.as_ref().map_or(fall, |f| fall.min(f.settled + 0.05));
        let tremor = impact_tremor(age, hold);
        let scripted = a.frozen.is_some() && collapse::settled(key).is_some();
        let pose = if age == 0. || scripted {
            Pose {
                p: base.p.clone(),
                c: base.c.clone(),
            }
        } else {
            // The body goes down from the pose of the killing blow. It does
            // not stand up first.
            let mut pose = Pose::new(impact);
            let from = if k == 6 { smooth(fall / 0.6) } else { smooth(fall / 0.12) };
            for (i, v) in pose.c.iter_mut().enumerate() {
                if i != 21 && (*v - base.c[i]).abs() < PI {
                    *v = mix(base.c[i], *v, from);
                }
            }
            pose
        };
        self.place(
            &mut a,
            pose,
            x,
            y,
            z,
            size,
            self.time - fall + still,
            if hold != 0. {
                flash.min(clamp(1. - age * 12.))
            } else {
                flash
            } * 0.88,
            fade,
            false,
            tremor,
        );
        let rgb = stage_light::impact_hue(m.clone(), J::UNDEFINED) as u32;
        a.r.tint(
            "embers",
            V::new(
                (rgb >> 16) as f64,
                ((rgb >> 8) & 255) as f64,
                (rgb & 255) as f64,
            ) / 255.,
        );
        a.r.uniform(
            "fracture",
            match cause {
                fx::SHATTER | fx::BOLT | fx::STAR => 1.79,
                fx::DASH => 0.11,
                _ if id % 2 != 0 => -0.68,
                _ => 0.68,
            },
        );
        // The Lord's sword and the Sun's disc burn on by themselves.
        a.r.uniform("ebb", if k == 6 && !matches!(keeper, 2 | 8) { smooth((age - 0.1) / 0.5) } else { 0. });
        a.r.uniform(
            "split",
            if kind(&m) == fx::BANISH {
                0.
            } else {
                clamp(age * 8.6)
            },
        );
        let q = a.pose.as_ref().unwrap();
        if k == 2 {
            a.r.gait(
                &q.p,
                &q.c,
                a.gait.as_ref().map_or(0., |g| g.phase),
                a.gait.as_ref().map_or(0., |g| g.run) * (1. - clamp((fall - 0.037) / 0.138)),
                0.,
                clamp((fall - 0.074) / 0.223),
                id as f64,
                tremor / size,
            );
        } else {
            a.r.creature(
                start + still,
                0.,
                false,
                clamp(fall * 5.),
                if self.reduced { 0. } else { id as f64 },
                &q.p,
                &q.c,
            );
        }
        if let Some(f) = &body {
            let floor = (pitch() * z - depth) / rise();
            if scripted {
                let mut frozen = a.frozen.take().unwrap();
                a.down = fall;
                let at = V::new(x, 0., a.r.root.pos.z);
                frozen.pose(&mut a.r, fall, age, at, floor);
                a.frozen = Some(frozen);
            } else {
                fall::lay(&mut a.r, f, floor, fall);
                fall::relax(&mut a.r, f, floor, fall);
            }
            a.thuds = if k == 6 {
                collapse::impacts(key).into_iter().map(|(t, at, force)| (fall - t, x + at * size, depth, force * size)).collect()
            } else {
                vec![]
            };
            if !scripted && a.r.has("tip") && !matches!(key, 2 | 3 | 5 | 106) {
                let mut reach = a.reach;
                reach.drop(&mut a.r, floor, fall);
            }
            a.x = a.r.point("hips").x;
        }
        if k == 6 {
            self.contain(&mut a, step);
        }
        self.footing(
            &mut a,
            y,
            matches!(n(&p, "sprite") as i32, 2 | 4),
            depth,
            fade,
            false,
        );
        self.active.push(a);
    }
}
/// A keeper leaves the hit stop slowly and makes up the held time over the
/// whole fall. Caught up at once, its first drawing was a single jump.
pub(super) fn heavy_stop(age: f64, hold: f64) -> f64 {
    const END: f64 = 0.9;
    if hold <= 0. || age >= END {
        return age;
    }
    let left = END - hold;
    let f = (age - hold).max(0.) / left;
    let g = 1. - f;
    END * (f * f * (3. - 2. * f) + 0.45 * f * g * g) - left * f * f * g
}
fn meet(hero: &mut Actor, edge: Option<&Actor>, target: V, weight: f64) {
    let r = edge.unwrap_or(hero);
    let a = r.socket("weapon");
    let d = r.socket("tip") - a;
    let u =
        clamp((target - a).truncate().dot(d.truncate()) / d.truncate().length_squared().max(1e-6));
    let delta = target - a - d * u;
    let gap = delta.truncate().length();
    let shift = delta.z
        * weight
        * (1. - ease((gap - 0.095) / 0.16))
        * if edge.is_some() { -1. } else { 1. };
    hero.r.root.pos += V::new(0., pitch(), rise()) * shift;
}
/// The blade's sweep in the cut he throws as he slips away, in seconds of it.
const THROW: (f64, f64) = (0.018, 0.09);
/// A lost sword `s` seconds after it left the hand: its place from there to
/// where it lies (0 to 1), its height over the straight line in body heights
/// and how much of its turn is left.
fn loose(s: f64) -> (f64, f64, f64) {
    const AIR: f64 = 0.2;
    const HOP: f64 = 0.13;
    let u = clamp(s / AIR);
    let hop = clamp((s - AIR) / HOP);
    let skid = 1. - (1. - clamp((s - AIR) / 0.3)).powi(2);
    let up = 0.3 * u * (1. - u) + 0.1 * (PI * hop).sin().max(0.);
    (0.78 * u + 0.22 * skid, up, 1. - u + 0.03 * (PI * hop).sin().max(0.))
}
/// The killing blow opens his hand. The sword is struck out of it the way the
/// blow goes, turns over once, bounces on the stones in front of him and skids
/// flat. It lies nearer the camera than the body and out of the next swing.
fn drop_sword(a: &mut Actor, fall: Option<f64>, size: f64, left: f64) {
    const LOOSE: f64 = 0.06;
    let i = a.r.index("weapon");
    let Some(s) = fall.filter(|s| *s >= LOOSE) else {
        if let Some((_, _, seat)) = a.sword.take() {
            a.r.bones[i].pos = seat;
        }
        return;
    };
    let Some(parent) = a.r.bones[i].parent else { return };
    let hand = a.r.root.local() * world(&a.r.bones, parent);
    if a.sword.is_none() {
        let (_, q, p) = (a.r.root.local() * world(&a.r.bones, i)).to_scale_rotation_translation();
        a.sword = Some((p, q, a.r.bones[i].pos));
    }
    let Some((from, turn, _)) = a.sword else { return };
    let (go, up, left_to_turn) = loose(s - LOOSE);
    let edge = turn * a.r.bones[a.r.index("tip")].pos;
    let angle = edge.y.atan2(edge.x);
    let floor = a.r.root.pos.y + 0.03 * size;
    let to = V::new((from.x - 0.8 * size).max(left + 0.12 * size), floor, from.z.max(a.r.root.pos.z) + 0.5 * size);
    let mut at = from.lerp(to, go);
    let u = clamp((s - LOOSE) / 0.2);
    at.y = mix(from.y, floor, u * u) + up * size;
    let spin = Quat::from_rotation_z(left_to_turn * (angle + TAU) - angle);
    let local = hand.inverse() * Mat::from_scale_rotation_translation(V::splat(size), spin * turn, at);
    let (_, q, p) = local.to_scale_rotation_translation();
    (a.r.bones[i].q, a.r.bones[i].pos) = (q, p);
}
#[wasm_bindgen]
impl ModelStage {
    pub fn hero(&mut self, frame: J, size: Option<f64>, menu: Option<bool>) -> J {
        self.plant();
        let menu = menu.unwrap_or(false);
        let size = size.unwrap_or(self.duel);
        let time = self.time;
        let f = copy(&frame);
        let mut a = self.acquire(0, -1);
        if !menu && !self.reduced {
            let boss = get(&self.boss, "e");
            let threat = if flag(&boss, "tell") && !flag(&boss, "stun") {
                clamp(
                    1. - (n(&boss, "tell") - n(&self.boss, "fraction"))
                        / n(&boss, "windup").max(1.),
                )
            } else {
                0.
            };
            put(&f, "threat", threat);
            put(&f, "road", !self.boss.is_truthy());
        }
        let root = &mut a.r.root;
        root.pos.y += (0.57 - root.pos.z) * pitch() / rise();
        root.pos.z = 0.57;
        let cut = n(&f, "cut");
        let dash_age = n(&f, "dash");
        let dash = dash_age >= 0.;
        let slip = get(&f, "slip").as_f64().is_some();
        let slash = (-0.125..0.35).contains(&cut);
        let combo = n(&f, "combo") as i32;
        let heavy = combo == 3;
        let spell = flag(&f, "spell");
        let block = flag(&f, "block");
        let run = flag(&f, "run");
        let stagger = n(&f, "stagger");
        let mut x = n(&f, "x");
        let mut y = n(&f, "y");
        if flag(&f, "windup") {
            let ticks = time * FPS;
            let frac = ticks - (ticks + 1e-7).floor();
            put(&f, "windup", clamp(n(&f, "windup") - (1. - frac) / 4.));
            if combo == 2 && cut >= 0.345 && !dash && !spell && !block {
                y = 0.;
            }
        }
        if dash && !self.reduced {
            let evade = self.find(|m| {
                kind(m) == fx::EVADE
                    && n(m, "tick") >= time - dash_age - 1e-6
                    && n(m, "start") <= time
            });
            if evade.is_truthy() {
                put(&f, "evadeAt", n(&evade, "start") - (time - dash_age));
            }
        }
        let mark = self
            .marks
            .iter()
            .find(|m| {
                !self.reduced
                    && !dash
                    && slash
                    && cut >= 0.
                    && matches!(kind(m), fx::FINISH | fx::CUT)
                    && !flag(m, "order")
                    && flag(m, "damage")
                    && flag(m, "target")
                    && (n(m, "tick") - (time - cut)).abs() < 1e-5
            })
            .cloned()
            .unwrap_or_default();
        let cut_age = if mark.is_truthy() {
            finisher_time(
                cut,
                n(&mark, "start") - n(&mark, "tick"),
                heavy,
                self.hold(&mark),
            )
        } else {
            cut
        };
        let flight = cut_flight_time(cut_age, heavy || flag(&f, "riposte"));
        if flight != cut && !dash && !spell && !block && stagger >= 0.135 {
            if y < 0. {
                y *= (PI * flight / 0.255).sin() / (PI * cut / 0.255).sin();
            }
            let follow = |t: f64| ease(t / 0.05) * (1. - ease((t - 0.1) / 0.18));
            x += 0.17 * (follow(flight) - follow(cut));
        }
        put(&f, "x", x);
        put(&f, "y", y);
        let blocked = self.find(|m| {
            block
                && kind(m) == fx::HIT
                && !flag(m, "damage")
                && (0. ..0.148).contains(&(time - n(m, "start")))
        });
        if block {
            if blocked.is_truthy() {
                a.block = Some(n(&blocked, "start"));
            } else {
                a.block.get_or_insert(time);
            }
        } else if a.block.is_some_and(|t| time - t >= 0.221) {
            a.block = None
        }
        if run && !self.reduced {
            a.run = Some(time)
        } else if menu
            || dash
            || slash
            || flag(&f, "windup")
            || block
            || spell
            || stagger < 0.135
            || a.run.is_some_and(|t| time - t >= 0.38)
        {
            a.run = None
        }
        let stop = a.run.filter(|_| !run).map(|t| time - t);
        let block_hold = self.hold(&blocked);
        let struck = self.find(|m| {
            stagger < 0.27
                && kind(m) == fx::HIT
                && flag(m, "damage")
                && (time - n(m, "start") - stagger).abs() < 1e-5
        });
        let hold = self.hold(&struck);
        let reaction = reaction_time(stagger, hold, 0.135);
        let counter = self.find(|m| {
            dash && !self.reduced
                && kind(m) == fx::RIPOSTE
                && n(m, "tick") >= time - dash_age - 1e-6
                && flag(m, "target")
                && flag(m, "damage")
        });
        let at = n(&counter, "start") - (time - dash_age);
        let counter_hold = self.hold(&counter);
        let dash_cut = |age| {
            if counter.is_truthy() {
                dash_counter_time(age, at, counter_hold)
            } else {
                age
            }
        };
        let duel = self
            .active
            .iter()
            .find(|o| dash && !self.reduced && o.r.key == 102)
            .map(|o| o.r.root.scale.y);
        let pass = if duel.is_some() {
            duel_dash_offset(dash_age, x, self.ratio)
        } else {
            0.
        };
        let incoming = blocked.is_truthy() || struck.is_truthy();
        let hit = if blocked.is_truthy() {
            blocked.clone()
        } else if incoming {
            struck.clone()
        } else if dash {
            counter.clone()
        } else if slash && !spell && !block {
            if mark.is_truthy() {
                mark
            } else {
                self.marks
                    .iter()
                    .find(|m| {
                        kind(m) == fx::RIPOSTE && (time - cut - scalar(m, "flight")).abs() < 1e-5
                    })
                    .cloned()
                    .unwrap_or_default()
            }
        } else {
            J::UNDEFINED
        };
        let other = self
            .active
            .iter()
            .position(|o| hit.is_truthy() && o.id as f64 == n(&hit, "id"));
        let mut target = None;
        let mut weight = 0.;
        if let Some(i) = other.filter(|_| !menu) {
            let o = &self.active[i];
            let age = time - n(&hit, "start");
            let end = self.hold(&hit);
            if incoming && melee(&hit) {
                weight = 1. - ease((age - end) / 0.054);
                if block {
                    let grip = o.socket("weapon");
                    let tip = o.socket("tip");
                    let cross = (grip.x - 0.24 * size) / (grip.x - tip.x).max(0.01);
                    let overhead = n(&hit, "attack") == attack::SLAM as f64;
                    let p = grip.lerp(
                        tip,
                        if overhead {
                            0.33
                        } else {
                            cross.clamp(0.082, 0.19)
                        },
                    );
                    target = Some(p);
                    let v = socket(p);
                    put(&v, "weight", weight);
                    put(&v, "size", size);
                    put(&v, "overhead", overhead);
                    put(&f, "contact", v);
                }
            } else if !incoming {
                let returning = kind(&hit) == fx::RIPOSTE;
                weight = clamp(
                    1. + if dash {
                        age / 0.026
                    } else {
                        (cut_age - 0.036) / 0.011
                    },
                ) * (1. - ease((age - end) / 0.036));
                let ev = self.event(&hit);
                let prev = get(&ev, "contact");
                let p = if prev.is_truthy() {
                    V::new(n(&prev, "x"), n(&prev, "y"), n(&prev, "depth"))
                } else {
                    let mut p = o.socket("hips").lerp(
                        o.socket(if o.r.has("neck") { "neck" } else { "head" }),
                        if returning {
                            0.74
                        } else if heavy {
                            0.16
                        } else if combo == 2 {
                            0.85
                        } else {
                            0.42
                        },
                    );
                    if !dash
                        && matches!(n(&hit, "keeper") as i32, 0 | 2)
                        && n(&hit, "target").abs() == 6.
                    {
                        p.x -= (0.105 * size).min((p.x - 1.28 * size).max(0.));
                    }
                    if age >= 0. {
                        put(&ev, "contact", socket(p));
                    }
                    p
                };
                target = Some(p);
                if returning && !dash {
                    put(&f, "riposte", true);
                    if !heavy && y == 0. && p.x < 1.58 * size {
                        let v = socket(p);
                        put(&v, "impact", n(&hit, "start") - n(&hit, "flight"));
                        put(&v, "hold", end);
                        put(&f, "riposteTarget", v);
                    }
                }
                let dist = (p.x - x - pass) / size;
                weight *= clamp((dist - 0.23) / 0.18) * clamp((1.66 - dist) / 0.12);
                if !flag(&f, "riposteTarget") && if dash { weight > 0. } else { p.x < 1.58 * size }
                {
                    let v = socket(p);
                    put(&v, "size", size);
                    put(&v, "weight", weight);
                    put(&f, "contact", v);
                }
            }
        }
        let live = copy(&f);
        put(&live, "cut", cut_age);
        put(&live, "stagger", reaction);
        put(&live, "dashCut", dash_cut(dash_age));
        put(&live, "lowPass", duel.is_some());
        if let Some(t) = a.block {
            put(
                &live,
                "blockAge",
                reaction_time(time - t, block_hold, 0.148),
            );
        }
        if let Some(t) = stop {
            put(&live, "stopAge", t);
        }
        if struck.is_truthy() {
            put(&live, "hitMove", get(&struck, "attack"));
        }
        if counter.is_truthy() {
            put(&live, "counterAge", dash_age - at);
        }
        let mut pose = self.sample_hero(
            &live,
            if self.reduced {
                0.
            } else if hold != 0. {
                time + (reaction - stagger)
            } else {
                time + (cut_age - cut)
            },
            menu,
        );
        if let Some(height) = duel {
            x += pass;
            y -= (height - 1.07) * dash_phase(dash_age).vault;
        }
        let cutting = slash
            && !spell
            && !block
            && stagger >= 0.135
            && cut >= -0.018
            && cut_age <= FOLLOW;
        // The cut he throws before he slips away has its own clock.
        let thrown = get(&f, "slip")
            .as_f64()
            .filter(|t| !menu && *t <= THROW.1 + 0.02 && stagger >= 0.135);
        let style = if dash {
            "dash"
        } else if heavy {
            "spin"
        } else if combo == 2 {
            "rising"
        } else {
            "kesa"
        };
        self.drawing = !self.reduced
            && !menu
            && if dash {
                dash_age >= 0.056 - EXPOSURE && dash_age <= 0.246
            } else {
                cutting || thrown.is_some_and(|t| t >= THROW.0)
            };
        let dt = time - a.last;
        let age = if dash {
            dash_age
        } else if let Some(t) = thrown {
            t
        } else {
            cut
        };
        let fury = flag(&f, "fury");
        // Sample the wrist up to contact, splitting a dash exactly at launch.
        if self.drawing && a.pose.is_some() && dt > 0. && dt <= 0.08
        {
            let r = &mut a.r;
            let origin = r.root.pos;
            let scale = r.root.scale.y;
            let start = (age - dt).max(if dash { 0.056 - EXPOSURE } else if thrown.is_some() { THROW.0 } else { -0.018 });
            let end = age.min(if dash { 0.246 } else if thrown.is_some() { THROW.1 } else { 0.036 });
            let hz = if !dash && end > 0.02 { 480. } else { 240. };
            let apex = if dash && start < 0.056 {
                end.min(0.056)
            } else {
                end
            };
            let before = ((apex - start) * hz - 1e-7).ceil() as i32;
            let after = ((end - apex) * hz - 1e-7).ceil() as i32;
            for i in 1..=before + after {
                if i == before + after && end == age {
                    break;
                }
                let at = if i <= before {
                    mix(start, apex, i as f64 / before as f64)
                } else {
                    mix(apex, end, (i - before) as f64 / after as f64)
                };
                let ago = age - at;
                let fwd = 1. - ago / dt;
                let travel = if !dash && y < 0. {
                    (at - age + dt) / (end - age + dt)
                } else {
                    fwd
                };
                r.root.scale = V::splat(mix(scale, size, fwd));
                if dash && start < 0.056 && end >= 0.056 {
                    let push = clamp((at - 0.056) / (end - 0.056).max(1e-7));
                    let load = clamp((at - start) / (0.056 - start));
                    r.root.pos.x = origin.x * (1. - load) + x * push;
                    r.root.pos.y = (pitch() * 0.57 - y * push) / rise();
                } else {
                    r.root.pos.x = mix(origin.x, x, travel);
                    r.root.pos.y = mix(origin.y, (-y + pitch() * 0.57) / rise(), travel);
                }
                let sample = copy(&f);
                put(&sample, "cut", if dash { cut - ago } else if thrown.is_some() { cut } else { at });
                if thrown.is_some() {
                    put(&sample, "slip", at);
                }
                put(&sample, "dash", if dash { at } else { -1. });
                put(&sample, "dashCut", dash_cut(at));
                if counter.is_truthy() {
                    put(&sample, "counterAge", time - ago - n(&counter, "start"));
                }
                if flag(&f, "contact") {
                    let v = copy(&get(&f, "contact"));
                    put(
                        &v,
                        "weight",
                        weight.min(if dash && counter.is_truthy() {
                            clamp(1. + (time - ago - n(&counter, "start")) / 0.026)
                        } else {
                            clamp((at - 0.025) / 0.011)
                        }),
                    );
                    put(&sample, "contact", v);
                }
                put(&sample, "lowPass", duel.is_some());
                put(&sample, "x", r.root.pos.x);
                put(&sample, "y", pitch() * 0.57 - rise() * r.root.pos.y);
                let q = self.sample_hero(&sample, time - ago, false);
                r.pose(&q.p, &q.c, time - ago, 0.);
                a.trail
                    .record(r, style, time - age, fury, time - ago, time, self.frame);
            }
        }
        let rate = if stagger < 0.135 || block || spell || dash || slip || slash && cut <= 0.19 {
            0.
        } else if slash {
            77.
        } else if run || stop.is_some() {
            51.
        } else {
            24.
        };
        a.damp(
            &mut pose,
            time,
            rate,
            run || dash || slash || stop.unwrap_or(0.) >= 0.055,
        );
        let tremor = if blocked.is_truthy() {
            impact_tremor(time - n(&blocked, "start"), block_hold)
        } else {
            impact_tremor(stagger, hold)
        };
        self.place(
            &mut a,
            pose,
            x,
            y,
            0.57,
            size,
            if self.reduced { 0. } else { time },
            clamp(1. - stagger * 15.) * 0.27,
            0.,
            false,
            tremor,
        );
        if !menu {
            // However far a dodge throws him, he stays in the picture.
            let out = self.gpu.left + 1.15 - a.socket("torso").x;
            if out > 0. {
                a.r.root.pos.x += out;
                a.x += out;
            }
        }
        drop_sword(&mut a, get(&f, "fall").as_f64().filter(|_| !menu), size, self.gpu.left);
        if let Some(i) = other.filter(|_| weight != 0.) {
            if let Some(p) = target {
                meet(&mut a, None, p, weight)
            } else if incoming {
                let p = a.socket(if n(&hit, "attack") == attack::SLAM as f64 {
                    "offKnee"
                } else {
                    "torso"
                });
                meet(&mut a, Some(&self.active[i]), p, weight);
            }
        }
        let lunge = slash && (0. ..0.06).contains(&cut) && x > a.x_was + 0.02;
        a.x_was = x;
        a.smear.follow(time, x, y, (dash || slip || lunge) && !menu && !self.reduced);
        self.footing(&mut a, y, false, 0., 0., !menu);
        if self.drawing && (dash || cut_age <= FOLLOW || thrown.is_some()) {
            a.trail
                .record(&a.r, style, time - age, fury, time, time, self.frame);
        } else if menu || block || spell || stagger < 0.135 {
            a.trail.clear();
        }
        a.r.tint("scarfPull", a.trail.pull(time, size));
        let output = record!(
            ("tip", socket(a.socket("tip"))),
            ("hand", socket(a.socket("hand"))),
            ("palm", socket(a.socket("offHand"))),
            ("bladeSamples", a.trail.samples(self.frame))
        );
        self.active.push(a);
        output
    }
}
#[cfg(test)]
mod lane_tests {
    use super::*;
    #[test]
    fn a_runner_passes_in_front_of_its_keeper() {
        let standing = [(1, 4., 105), (7, 4.4, 1)];
        for k in [1, 2, 4, 7, 8] {
            for base in [-0.265, 0., 0.05] {
                for x in [2.6, 3.4, 4., 4.6, 5.4] {
                    let lane = base + runner_lane(k, 7, x, base, &standing);
                    // Ground depth is foreshortened by the camera pitch.
                    assert!(lane / pitch() > 0.7, "{k} at {x}: {lane}");
                }
                assert_eq!(runner_lane(k, 7, 7., base, &standing), 0.);
            }
        }
    }
}
#[cfg(test)]
mod crowd_tests {
    use super::*;
    #[test]
    fn runners_keep_half_a_body_apart() {
        let queue = [(1, 3., 1), (2, 3.1, 2), (3, 3.1, 1), (4, 3.6, 4)];
        let mut drawn: Vec<_> = queue
            .iter()
            .map(|&(id, x, k)| (x + queue_offset(k, id, x, &queue), girth(k)))
            .collect();
        drawn.sort_by(|a, b| a.0.total_cmp(&b.0));
        assert_eq!(drawn[0].0, 3.);
        for w in drawn.windows(2) {
            assert!(w[1].0 - w[0].0 - 0.5 * (w[0].1 + w[1].1) > 0.29);
        }
    }
    /// Runners reach the dead at every speed and distance. Nobody is drawn
    /// inside a body that can still be seen.
    #[test]
    fn nobody_stands_in_a_corpse() {
        let dt = 1. / 60.;
        for (dead, k) in [(1, 1), (1, 2), (2, 1), (2, 2), (4, 2), (4, 1), (1, 4), (7, 8)] {
            for speed in [1., 2.5, 4.] {
                for from in [0.8, 1.2, 2., 3.] {
                    let inside = 0.5 * girth(k).min(girth(dead));
                    // It was already on top of the other one when that died.
                    if from <= inside {
                        continue;
                    }
                    let (mut x, mut dodge, mut hurry) = (3. + from, 0., 0.);
                    for i in 0..120 {
                        x -= speed * dt;
                        let mut queue = vec![(9, x, k)];
                        if hurry < 0.7 && i as f64 * dt < 1.05 {
                            queue.push((1, 3., dead));
                        }
                        dodge = sidle(dodge, queue_offset(k, 9, x, &queue), dt);
                        let at = x + dodge;
                        if hurry > 0. || in_the_way(dead, k, at - 3.) && i > 4 {
                            hurry += dt / BURN;
                        }
                        assert!(
                            hurry.sqrt() > 0.6 || (at - 3.).abs() > inside,
                            "{k} in {dead} at {speed} from {from}: {at} {hurry}"
                        );
                    }
                }
            }
        }
    }
}
#[cfg(test)]
mod fall_tests {
    use super::*;
    #[test]
    fn a_keeper_leaves_the_hit_stop_without_a_jump() {
        assert_eq!(heavy_stop(0.15, 0.15), 0.);
        assert_eq!(heavy_stop(0.4, 0.), 0.4);
        let mut last = 0.;
        for i in 1..120 {
            let age = i as f64 / 60.;
            let at = heavy_stop(age, 0.15);
            assert!(at >= last && at <= age + 1e-9, "{age}: {at}");
            assert!(at - last < 1.5 / 60., "{age} jumps");
            last = at;
        }
    }
}
