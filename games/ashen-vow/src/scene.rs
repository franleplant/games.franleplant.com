//! Presentation clock, combat staging and Canvas 2D composition.
use crate::{
    attack,
    canvas::*,
    combat_fx::{self, blade_strike, clamp, ease, mix},
    flag, foes, fx, hero_cels, hero_motion as motion, keeper_cels, stage_camera, stage_light, strike_fx,
};
use js_sys::Array;
const FPS: f64 = crate::FPS as f64;
const GATE: f64 = crate::engine::GATE_DISTANCE as f64;
const BLADE_CONTACT: f64 = 0.036;
const TOUCHDOWN: f64 = 0.255;
// The longest lunge plus the length of the blade, in hero heights.
const BLADE_REACH: f64 = 2.36;
const GOLD: &str = "#ffbd37";
const JADE: &str = "#46ffac";
const ORANGE: &str = "#ff7b21";
const AQUA: &str = "#25dbff";

fn guard_strength(s: &J, t: f64, casts: &Array, marks: &Array) -> f64 {
    if flag(s, "shield") {
        let rise = casts
            .iter()
            .rev()
            .find(|a| kind(a) == fx::BLOOM)
            .map_or(1.0, |a| foes::smooth(age(t, &a) / 0.15));
        return rise * foes::smooth(scalar(s, "shield") / 8.);
    }
    // A block can consume the shield in one tick. Let the rim settle
    // around the same root as the receding contact arc.
    marks
        .iter()
        .rev()
        .find(|m| kind(m) == fx::HIT && !flag(m, "damage") && age(t, m) >= 0.)
        .map_or(0., |m| foes::smooth(1. - age(t, &m) / 0.25))
}

pub(crate) fn draw_guard(
    c: &Context,
    v: &J,
    x: f64,
    y: f64,
    t: f64,
    shield: f64,
    strength: f64,
    reduced: bool,
) {
    if strength <= 0.0 {
        return;
    }
    c.save();
    c.set_global_alpha(c.global_alpha() * 0.46 * strength);
    let r = 0.637;
    let guard = c
        .create_radial_gradient(x, y - 0.48, r * 0.45, x, y - 0.48, r)
        .unwrap_throw();
    stop(&guard, 0.0, "#0e876700");
    stop(&guard, 0.82, "#23cf9b24");
    stop(&guard, 1.0, "#94ffcc81");
    c.set_fill_style_canvas_gradient(&guard);
    c.begin_path();
    c.arc(x, y - 0.48, r, 0.0, TAU).unwrap_throw();
    c.fill();
    call!(v, "crescent", x, y - 0.48, -0.45, r, 0.019, "#99debb");
    call!(v, "crescent", x, y - 0.48, 2.69, r, 0.012, "#83d9ae");
    call!(
        v,
        "ring",
        x,
        y - 0.48,
        r * 1.043,
        "#00a67dc4",
        0.012,
        if reduced { 0.0 } else { t },
        f64::min(TAU, (TAU * shield) / 60.0)
    );
    for j in steps_from(0.0, 4.0, 1.0, false) {
        let a = (if reduced { 0.0 } else { t * 2.0 }) + j * PI * 0.5;
        call!(
            v,
            "star",
            x + r * cos(a),
            y - 0.48 + r * sin(a),
            0.057,
            "#a0e3bd",
            a
        );
    }
    c.restore();
}

fn ground_strike(attack: f64) -> bool {
    matches!(attack as i32, attack::SLAM | attack::WALL)
}
// Half-resolution atlas coordinates. Clip extended capes and blades at load.
fn sprite(img: &J, [x, y, w, h]: [i32; 4], outline: &[i32]) -> J {
    let c = surface((w * 2) as f64, (h * 2) as f64);
    if !outline.is_empty() {
        c.begin_path();
        for pt in outline.chunks_exact(2) {
            c.line_to((2 * (pt[0] - x)) as f64, (2 * (pt[1] - y)) as f64)
        }
        c.close_path();
        c.clip();
    }
    blit(&c, img, (-2 * x) as f64, (-2 * y) as f64);
    image(&c)
}

fn sheet(img: &J, cells: &[[i32; 4]]) -> Vec<J> {
    cells.iter().map(|&r| sprite(img, r, &[])).collect()
}

#[wasm_bindgen(js_name=paintedSprites)]
pub fn painted_sprites(c: Context, images: J, skills: J) -> J {
    let [fox, a, b, ko, stroke, demon, foot, keepers, hunt, rites] =
        std::array::from_fn(|i| at(&images, i as f64));
    let poses = array(&[
        sprite(&fox, [9, 266, 184, 227], &[]),
        sprite(&fox, [231, 263, 196, 229], &[]),
        sprite(&fox, [457, 321, 311, 169], &[]),
    ]);
    let mut foes = [
        vec![
            sprite(&a, [23, 51, 202, 152], &[]),
            sprite(&b, [42, 0, 170, 225], &[]),
        ],
        vec![
            sprite(&a, [238, 20, 262, 180], &[]),
            sprite(&b, [237, 41, 266, 166], &[]),
        ],
        vec![
            sprite(&a, [500, 12, 264, 190], &[]),
            sprite(
                &b,
                [527, 28, 222, 203],
                &[527, 28, 749, 28, 749, 231, 668, 231, 608, 210, 527, 213],
            ),
        ],
        vec![
            sprite(
                &a,
                [0, 209, 218, 289],
                &[
                    0, 209, 218, 209, 213, 306, 205, 318, 217, 371, 218, 498, 0, 498,
                ],
            ),
            sprite(
                &b,
                [0, 284, 272, 216],
                &[0, 284, 214, 284, 218, 392, 272, 440, 272, 500, 0, 500],
            ),
        ],
        vec![
            sprite(
                &a,
                [211, 242, 248, 244],
                &[
                    211, 242, 459, 242, 458, 435, 406, 469, 414, 486, 219, 486, 217, 371, 207, 318,
                    214, 306,
                ],
            ),
            sprite(
                &b,
                [219, 273, 287, 219],
                &[219, 273, 506, 273, 506, 492, 284, 492, 219, 383],
            ),
        ],
    ];
    let cuts = array(&sheet(
        &stroke,
        &[
            [15, 71, 191, 168],
            [249, 28, 260, 213],
            [515, 70, 249, 173],
            [15, 262, 188, 197],
            [239, 264, 268, 192],
            [508, 280, 226, 215],
        ],
    ));
    let defeated = sheet(
        &ko,
        &[
            [29, 40, 210, 189],
            [261, 14, 248, 227],
            [540, 48, 205, 172],
            [0, 269, 254, 235],
            [255, 259, 230, 237],
        ],
    );
    for (pair, fallen) in foes.iter_mut().zip(defeated) {
        pair.push(fallen)
    }
    let steps = array(&sheet(
        &foot,
        &[
            [9, 21, 211, 212],
            [255, 20, 212, 213],
            [512, 20, 218, 210],
            [4, 278, 216, 216],
            [254, 254, 209, 241],
            [506, 253, 181, 240],
        ],
    ));
    foes[3].extend(sheet(
        &demon,
        &[
            [23, 25, 214, 228],
            [297, 32, 194, 224],
            [561, 6, 188, 217],
            [3, 303, 237, 189],
            [241, 300, 269, 186],
            [536, 277, 232, 214],
        ],
    ));
    foes[1].extend(sheet(
        &hunt,
        &[[16, 48, 220, 156], [256, 42, 244, 186], [516, 24, 252, 202]],
    ));
    foes[0].extend(sheet(
        &hunt,
        &[
            [36, 286, 195, 203],
            [251, 288, 233, 182],
            [493, 289, 269, 168],
        ],
    ));
    foes[4].extend(sheet(
        &rites,
        &[[42, 54, 170, 192], [252, 0, 202, 247], [460, 55, 308, 166]],
    ));
    foes[3].extend(sheet(
        &rites,
        &[
            [15, 255, 211, 247],
            [238, 255, 232, 246],
            [538, 271, 212, 230],
        ],
    ));
    record!(
        ("skills", skills),
        ("keeper", keeper_cels::keeper_sprites(c, keepers)),
        ("poses", poses),
        ("steps", steps),
        ("cuts", cuts),
        ("foes", array(&foes.map(|r| array(&r))))
    )
}

#[derive(Default, Clone, Copy)]
struct Layout {
    w: f64,
    h: f64,
    floor: f64,
    unit: f64,
    body: f64,
    ox: f64,
    portrait: bool,
    min_label_size: f64,
}

impl Layout {
    fn new(width: f64, height: f64, pixel_ratio: f64) -> Self {
        let dpr = 2.75f64.min(pixel_ratio).min(2160.0 / width.max(height));
        let w = round(width * dpr);
        let h = round(height * dpr);
        let portrait = h > w;
        let compact = !portrait && height <= 520.0;
        let floor = h * if portrait {
            0.66
        } else if compact {
            0.745
        } else {
            0.704
        };
        let ox = w * if portrait { 0.212 } else { 0.218 };
        let unit = w * 0.782 / 685.0;
        let body = if compact {
            (h * 0.37).min(w * 0.175)
        } else if portrait {
            (h * 0.21).min(w * 0.25)
        } else {
            (h * 0.25).min(w * 0.165)
        };
        Self {
            w,
            h,
            floor,
            unit,
            body,
            ox,
            portrait,
            min_label_size: 12.0 * dpr / body,
        }
    }
}

#[derive(Default)]
struct Road {
    start: f64,
    delta: f64,
    grip: f64,
    running: bool,
    /// Where this run began. Its first step pushes off the foot he stands on.
    origin: f64,
}
/// The phase of the stride in which the rear foot leaves the road.
const PUSH_OFF: f64 = 0.27;

impl Road {
    fn run(&mut self, on: bool) {
        if on && !self.running {
            self.origin = self.start;
        }
        self.running = on;
    }
    /// How much more road passes before a stop is complete.
    fn drift(&self, fraction: f64) -> f64 {
        if self.running {
            return 0.;
        }
        let grip = self.sample(fraction).1;
        self.delta * grip * grip * 0.5 * 0.09 * FPS
    }
    fn stride(&self, scroll: f64) -> f64 {
        (scroll - self.origin) / 111. + PUSH_OFF
    }
    fn position(travel: f64, stage: f64) -> f64 {
        let ramp = 70.0;
        let span = GATE - ramp;
        let origin = (stage - 1.0) * span;
        let remaining = GATE - travel;
        if stage > 1.0 && travel < ramp {
            origin + ramp / 2.0 + travel * travel / (2.0 * ramp)
        } else if remaining < ramp {
            origin + span + ramp / 2.0 - remaining * remaining / (2.0 * ramp)
        } else {
            origin + travel
        }
    }
    // Integrate only the moving part of a tick. Never repay skipped travel.
    fn sample(&self, fraction: f64) -> (f64, f64) {
        let target = if self.running { 1.0 } else { 0.0 };
        let ramp = 0.09 * FPS;
        let changing = fraction.min((target - self.grip).abs() * ramp);
        let change = if self.running { fraction } else { -fraction };
        let grip = clamp(self.grip + change / ramp);
        let distance = changing * (self.grip + grip) / 2.0 + (fraction - changing) * target;
        (self.start + self.delta * distance, grip)
    }

    fn advance(&mut self, delta: f64) {
        (self.start, self.grip) = self.sample(1.0);
        self.delta = delta;
    }

    fn can_run(
        busy: bool,
        since_hurt: f64,
        since_cut: f64,
        travel: f64,
        preview: bool,
        guarding: bool,
    ) -> bool {
        !busy && since_hurt >= 0.135 && since_cut >= 0.368 && travel < GATE && !preview && !guarding
    }
}

#[derive(Default, Copy, Clone)]
struct Step {
    x: f64,
    lift: f64,
}

/// From a dodged blow to the release of the cut that answers it.
const ANSWER: f64 = 0.12;
/// How long the finishing cut stays in the body.
pub(crate) const LINGER: f64 = 0.2;
/// How far from a beaten keeper's root he stops to cut it down: the last hand
/// of the blade is through the body and his own stays outside it.
fn finish_reach(boss: f64) -> f64 {
    [1.22, 1.18, 1.22, 1.2, 1.18, 1.22, 1.34, 1.18, 1.22][(boss as usize).min(8)]
}
/// Where he stands for the last cut and which one it is.
#[cfg(test)]
pub(crate) fn last_cut(boss: f64) -> (f64, f64) {
    (finish_reach(boss), finish_style(boss))
}
/// How high a cut takes him. A cut begun in the air is made on the way down,
/// so a fury of them against something high is leap, cut, land and leap again.
fn leap(from: f64, to: f64) -> f64 {
    if from > 0.12 { to.min(0.028) } else { to }
}
/// The finisher for a keeper's build: a reap under the giants, a leap for the
/// ones over his head, a drawn cut for the swordsmen and an overhead cut.
fn finish_style(boss: f64) -> f64 {
    [2., 4., 1., 1., 4., 2., 3., 4., 3.][(boss as usize).min(8)]
}
/// The killing blow bites before it throws him.
const FALL_HOLD: f64 = 0.05;

/// A dodge: he slips back out of reach and answers from the front.
#[derive(Clone, Copy)]
struct Evasion {
    /// When the dash began and when the blow it answers lands.
    start: f64,
    strike: f64,
    /// When he leaves the road and how long the leap takes.
    go: f64,
    time: f64,
    /// A warned blow, or only a guess at when it is safe to step back in.
    warned: bool,
    /// Signed distance from home, at the start and out of reach.
    from: f64,
    x: f64,
}
impl Evasion {
    /// Still home, waiting for the moment to leave.
    fn ahead(&self) -> bool {
        self.x > 0.
    }
    /// The forward dash's drawing clock: down into the skid, and held there.
    fn clock(&self, age: f64) -> f64 {
        motion::LANDING * clamp(age / self.time)
    }
    /// The leap is timed to the blow, not to the key: he is seen to leave as
    /// it comes and is down just before it lands.
    fn timing(start: f64, strike: f64, ahead: bool) -> (f64, f64) {
        if ahead {
            return (start, (strike - start - 0.005).clamp(0.06, 0.17));
        }
        let time = (strike - 0.015 - start).clamp(0.06, 0.2);
        (start.max(strike - 0.015 - time), time)
    }
}

/// Ticks until a warning strikes. A dash draws a keeper's lunge out: the
/// simulation runs its last half second at double speed while he is away.
fn ticks_left(tell: f64, away: f64) -> f64 {
    let (mut tell, mut ticks) = (tell, 0.);
    while tell > 1. {
        ticks += 1.;
        tell -= 1.;
        if tell > 2. && tell <= 15. && ticks < away {
            tell -= 1.;
        }
    }
    ticks + tell.max(0.)
}

/// How much of a cut's step is left `ticks` before a warned blow. A keeper
/// comes in over ten ticks, so he backs off in front of it, in full view.
fn homeward(ticks: f64, keeper: bool) -> f64 {
    let (home, away) = if keeper { (2., 10.) } else { (0., 4.) };
    motion::clip_arc(ticks, home, away, 0., 1., 0., 0.)
}

/// Blows that travel through the hero's mark.
fn bodily(attack: f64) -> bool {
    use crate::attack::*;
    matches!(attack as i32, SLASH | POUNCE | SLAM | RUSH | FEINT | HOWL | WALL | BRACE | BLINK | MIRROR)
}

#[derive(Clone, Copy)]
struct Approach {
    from: Step,
    to: Step,
    start: f64,
    impact: f64,
    preview: bool,
    /// How long he stays in before he springs home.
    linger: f64,
}

struct Actor {
    e: J,
    p: J,
    prev: J,
}

struct LabelBox {
    x: f64,
    y: f64,
    half: f64,
    size: f64,
}

// App owns the herald's visibility and can switch directly from a challenge
// to victory. Distinct animation names restart the fade even without a hide.
// Keep opacity transitions when reduced motion disables the spatial wipe.
fn install_herald_fade() {
    let Some(doc) = web_sys::window().and_then(|w| w.document()) else {
        return;
    };
    if doc.get_element_by_id("ashen-herald-fade").is_some() {
        return;
    }
    let style = doc.create_element("style").unwrap_throw();
    style.set_id("ashen-herald-fade");
    style.set_text_content(Some(
        r#"
        @keyframes heraldIn { from { opacity: 0 } to { opacity: 1 } }
        @keyframes victoryIn { from { opacity: 0 } to { opacity: 1 } }
        #herald { animation: heraldIn 200ms ease-in-out both !important }
        #herald.victory { animation-name: victoryIn !important }
    "#,
    ));
    doc.body()
        .unwrap_throw()
        .append_child(&style)
        .unwrap_throw();
}

#[wasm_bindgen]
pub struct Scene {
    c: Context,
    models: J,
    preference: J,
    reduced: bool,
    skeletal: bool,
    sprites: J,
    v: J,
    layers: J,
    moon: crate::overlays::BloodMoon,
    impacts: J,
    mist: J,
    spirit: crate::spectral::Spirit,
    landscape: J,
    skies: J,
    tree: J,
    gate: J,
    lamp: J,
    elements: J,
    cinders: J,
    imprint: J,
    layout: Layout,
    direction: Cell<f64>,
    departing: Option<(J, Context, f64)>,
    boss_id: f64,
    escort: bool,
    frozen_ticks: f64,
    marks: Array,
    casts: Array,
    last_cut: f64,
    transition: f64,
    hurt: f64,
    heavy_hit: f64,
    combo: f64,
    reach: f64,
    girth: f64,
    attack_y: f64,
    previous: J,
    road: Road,
    approach: Option<Approach>,
    evasion: Option<Evasion>,
    /// When the cut that ends the duel lands, from the first tick it is known.
    finish: Option<f64>,
    /// Where the hero was last drawn, and the offset an interruption left.
    at: Cell<f64>,
    carry: (f64, f64),
    /// Share of the life bar the last blow took.
    force: f64,
    blow: f64,
    lens: stage_camera::Follow,
    headroom: stage_camera::Follow,
    arrival: Cell<(f64, f64)>,
    /// The badge's owner, seat and last draw time.
    badge: Cell<(f64, f64, f64, f64)>,
    /// The foe a prompt speaks of, the skill it names and the ticks left.
    reply: Cell<Option<(f64, usize, f64)>>,
    /// The keeper as last drawn: id, x and time.
    strode: Cell<(f64, f64, f64)>,
    victory: Cell<f64>,
    /// When the keeper on the road lost its second seal.
    rage: Cell<f64>,
    /// When that keeper fell and the sky began to clear.
    calm: Cell<f64>,
}

#[wasm_bindgen]
impl Scene {
    #[wasm_bindgen(constructor)]
    pub fn new(
        c: Context,
        models: J,
        preference: J,
        imprint: J,
        landscape: J,
        images: Array,
        reduced: bool,
    ) -> Scene {
        install_herald_fade();
        let props = images.get(0);
        let effect = images.get(1);
        let coals = images.get(2);
        let elements = array(&sheet(
            &effect,
            &[
                [0, 4, 249, 245],
                [250, 21, 265, 211],
                [516, 0, 252, 254],
                [0, 275, 254, 213],
                [296, 256, 161, 234],
                [484, 280, 284, 205],
            ],
        ));
        let cinders = array(&sheet(
            &coals,
            &[
                [0, 0, 248, 250],
                [249, 0, 264, 250],
                [514, 0, 254, 250],
                [0, 296, 260, 172],
                [262, 256, 239, 241],
                [503, 253, 265, 245],
            ],
        ));
        let v = combat_fx::canvas_art(&c, reduced);
        let layers = crate::overlays::overlays(&c, v.clone(), reduced);
        let mut scene = Scene {
            mist: crate::terrain::battle_mist(c.clone()),
            impacts: combat_fx::impact_track(reduced),
            spirit: crate::spectral::Spirit::new(),
            c,
            models,
            preference,
            reduced,
            skeletal: false,
            sprites: J::UNDEFINED,
            v,
            layers,
            moon: crate::overlays::BloodMoon::new(),
            landscape,
            skies: images.slice(3, images.length()).into(),
            tree: sprite(
                &props,
                [0, 0, 640, 504],
                &[0, 0, 640, 0, 640, 196, 322, 202, 327, 504, 0, 504],
            ),
            gate: sprite(&props, [322, 203, 291, 291], &[]),
            lamp: sprite(&props, [619, 174, 148, 319], &[]),
            elements,
            cinders,
            imprint,
            layout: Layout::default(),
            direction: Cell::new(1.0),
            departing: None,
            boss_id: 0.,
            escort: false,
            frozen_ticks: 0.,
            marks: Array::new(),
            casts: Array::new(),
            last_cut: -100.,
            transition: -100.,
            hurt: -100.,
            heavy_hit: -100.,
            combo: 0.,
            reach: 1.,
            girth: 0.86,
            attack_y: 0.,
            previous: J::UNDEFINED,
            road: Road::default(),
            approach: None,
            evasion: None,
            finish: None,
            at: Cell::new(0.),
            carry: (0., -9.),
            force: 0.,
            blow: 0.,
            lens: stage_camera::Follow::default(),
            headroom: stage_camera::Follow::default(),
            arrival: Cell::new((-9., 0.)),
            badge: Cell::new((-1., 0., 0., 0.)),
            reply: Cell::new(None),
            strode: Cell::new((-1., 0., 0.)),
            victory: Cell::new(-9.),
            rage: Cell::new(-9.),
            calm: Cell::new(f64::INFINITY),
        };
        scene.resize();
        scene
    }
    pub fn resize(&mut self) {
        let el = image(&self.c);
        self.layout = Layout::new(
            scalar(&el, "clientWidth"),
            scalar(&el, "clientHeight"),
            web_sys::window().unwrap_throw().device_pixel_ratio(),
        );
        put(&el, "width", self.layout.w);
        put(&el, "height", self.layout.h)
    }
    pub fn renderer(&mut self, skeletal: bool, sprites: J) {
        self.skeletal = skeletal;
        self.sprites = sprites;
    }
    pub fn reset(&mut self) {
        if self.models.is_truthy() {
            call!(&self.models, "clear");
        }
        self.boss_id = 0.;
        self.frozen_ticks = 0.;
        self.last_cut = -100.;
        self.transition = -100.;
        self.departing = None;
        self.marks = Array::new();
        call!(&self.impacts, "reset");
        self.casts = Array::new();
        self.hurt = -100.;
        self.heavy_hit = -100.;
        self.combo = 0.;
        self.reach = 1.;
        self.attack_y = 0.;
        self.approach = None;
        self.evasion = None;
        self.finish = None;
        self.previous = J::UNDEFINED;
        self.road = Road::default();
    }
    #[wasm_bindgen(js_name=bossState)]
    pub fn boss_state(&self, boss: &J, tick: f64) -> J {
        foes::visible_boss(boss, &self.marks, tick / FPS).into()
    }
    pub fn reply(&self, foe: i32, slot: usize) {
        self.reply.set(Some((foe as f64, slot, f64::MAX)))
    }
    /// Whether the road under the runner is moving.
    #[wasm_bindgen(js_name=roadRuns)]
    pub fn road_runs(&self) -> bool {
        self.road.running
    }
    #[wasm_bindgen(js_name=contactStop)]
    pub fn contact_stop(&self, _s: &J) -> f64 {
        0.
    }
}

fn point(x: f64, y: f64) -> J {
    record!(("x", x), ("y", y))
}

fn draw(c: &Context, img: &J, x: f64, y: f64, size: f64, dir: f64, anchor: f64) {
    let width = (size * scalar(img, "width")) / scalar(img, "height");
    if dir == 1.0 {
        crate::canvas::stretch(c, img, x - anchor * width, y - size, width, size);
    } else {
        c.save();
        c.translate(x, y).unwrap_throw();
        c.scale(-1.0, 1.0).unwrap_throw();
        crate::canvas::stretch(c, img, -anchor * width, -size, width, size);
        c.restore();
    }
}

impl Scene {
    fn shadow(&self, x: f64, size: f64, y: f64, height: f64) {
        let direction = self.direction.get();
        let f = 1.0 / (1.0 + (height / size) * 2.0);
        invoke(
            &self.imprint,
            &[
                point(x, y),
                point(
                    x + direction * (size * 0.48 + height * 0.31),
                    y - size * 0.102,
                ),
                js(size * 0.105 + height * 0.04),
                js(f * 0.62),
            ],
        );
        if height > size * 0.15 {
            return;
        }
        for side in [-1., 1.] {
            let foot = x + side * size * 0.115;
            invoke(
                &self.imprint,
                &[
                    point(foot - size * 0.077, y),
                    point(foot + size * 0.086, y),
                    js(size * 0.041),
                    js(f * 0.72),
                ],
            );
        }
    }

    fn scenery(&self, stage_index: f64, scroll: f64, t: f64, menu: bool) {
        let Layout {
            w,
            h,
            floor,
            unit,
            body,
            portrait,
            ..
        } = self.layout;
        let c = &self.c;
        let v = &self.v;
        let reduced = self.reduced;
        let area = stage_index % scalar(&self.skies, "length");
        self.direction.set(-stage_light::sun_side(area));
        let index = stage_index % 3.0;
        let bg = at(&self.skies, area);
        if area >= 6.0 {
            crate::landmarks::landmark(
                c,
                bg.unchecked_into(),
                area,
                w,
                h,
                scroll,
                if reduced { 0. } else { t },
                v.clone(),
            )
        } else {
            let sky_h = f64::max(floor * 1.08, w * 0.5628);
            let sky_w = (sky_h * scalar(&bg, "width")) / scalar(&bg, "height");
            let stretch = sky_w - w;
            let drift = if menu {
                0.0
            } else {
                0.19 * sin(scroll * 0.00048)
            };
            let pan = if portrait { 0.37 + drift } else { 0.47 + drift };
            crate::canvas::stretch(c, &bg, -stretch * pan, (floor - sky_h) * 0.11, sky_w, sky_h);
        }
        // The procession of shrine gates, trees and lamps moves independently of
        // the distant panorama and the stone course under the runner's feet.
        let span = f64::max(w * 1.16, h * 0.85);
        let tree_h = f64::min(w * 0.49, h * 0.58);
        if menu {
            draw(c, &self.tree, w * 0.036, floor, tree_h * 1.06, 1.0, 0.22);
            draw(c, &self.tree, w * 0.967, floor, tree_h * 0.74, -1.0, 0.22);
        } else {
            if area < 6.0 {
                let offset = scroll * unit * 0.41;
                let first = f64::floor(offset / span);
                for j in steps_from(first - 1.0, first + 1.0, 1.0, true) {
                    let x = j * span - offset;
                    let variation = 0.84 + 0.135 * sin(j * 43.13);
                    if index != 2.0 {
                        c.set_global_alpha(if index == 1.0 { 0.45 } else { 0.77 });
                        draw(
                            c,
                            &self.tree,
                            x,
                            floor,
                            tree_h * variation,
                            if truth(j % 2.0) { -1.0 } else { 1.0 },
                            0.22,
                        );
                    }
                    if j % 3.0 != 1.0 || index == 2.0 {
                        c.set_global_alpha(0.54);
                        draw(
                            c,
                            &self.gate,
                            x + span * 0.56,
                            floor,
                            tree_h * 0.75 * variation,
                            1.0,
                            0.5,
                        );
                    }
                    c.set_global_alpha(1.0);
                }
                let step = span * (if index == 1.0 { 0.45 } else { 0.84 });
                for x in steps_from(-(scroll * unit * 0.78) % step, w + step, step, false) {
                    let lx = x + 0.08 * w;
                    let base = floor - body * 0.3;
                    draw(c, &self.lamp, lx, base, tree_h * 0.25, 1.0, 0.5);
                    if index == 1.0 {
                        call!(
                            v,
                            "glow",
                            lx,
                            base - tree_h * 0.15,
                            tree_h * (0.106 + if reduced { 0.0 } else { 0.006 * sin(t * 3.0) }),
                            ORANGE
                        );
                    }
                }
            }
        }
        invoke(
            &self.landscape,
            &[
                js(c),
                record!(
                    ("w", w),
                    ("h", h),
                    ("floor", floor),
                    ("body", body),
                    ("scroll", scroll * unit),
                    // Slow the terrain lamp harmonics (12 and 22 rad/s).
                    ("t", t * 0.25),
                    ("stageIndex", stage_index),
                    ("menu", menu),
                    ("reduced", reduced)
                ),
            ],
        );
        // Floating leaves in front and distant specks behind the combat plane.
        for j in steps_from(0.0, 32.0, 1.0, false) {
            let r = (j * 89.7) % 1.0;
            let k = if reduced { 0.0 } else { t };
            let x = ((((j * 0.618 - k * (0.032 + r * 0.049) - scroll * 0.00017
                + sin(j + k) * 0.022)
                % 1.0)
                + 1.0)
                % 1.0)
                * w;
            let f = (j * 0.373 + k * (0.046 + r * 0.064)) % 1.0;
            let y = (if area == 8.0 { 1.0 - f } else { f }) * floor;
            c.save();
            c.translate(x, y).unwrap_throw();
            c.rotate(j + k * 2.6).unwrap_throw();
            let s = body * (0.008 + 0.019 * r);
            c.set_fill_style_str(if area == 7.0 {
                if truth(j % 2.0) {
                    "#ffd2f8"
                } else {
                    "#c3a0ff"
                }
            } else {
                if area == 8.0 {
                    if truth(j % 3.0) {
                        "#ff6322"
                    } else {
                        "#ffeca4"
                    }
                } else {
                    if index == 2.0 || area == 6.0 {
                        "#fff"
                    } else {
                        if index == 1.0 {
                            "#ffdb75"
                        } else {
                            if truth(j % 2.0) {
                                "#fc4c20"
                            } else {
                                "#af2614"
                            }
                        }
                    }
                }
            });
            c.set_global_alpha((0.32 + 0.47 * r) * sin(f * PI));
            c.begin_path();
            if area == 6.0 && j % 4.0 == 1.0 {
                call!(v, "star", 0.0, 0.0, s * 0.86, "#f6ffff", k * 0.68);
            } else {
                let flutter = s * (0.13 + 0.48 * f64::abs(sin(k * 2.4 + j)));
                c.move_to(-s, 0.0);
                c.quadratic_curve_to(0.39 * s, -1.35 * flutter, s, 0.0);
                c.quadratic_curve_to(0.67 * s, 1.28 * flutter, -s, 0.0);
                c.fill();
            }
            c.restore();
        }
    }
    // Capture only the departing scenery. Never crossfade over a fighter or tell.
    fn crossing(&mut self, stage: f64, scroll: f64, t: f64) {
        let Layout {
            w,
            h,
            floor,
            body,
            unit,
            ..
        } = self.layout;
        let reduced = self.reduced;
        let transition = self.transition;
        let c = &self.c;
        let v = &self.v;
        let f = clamp((t - transition) / 0.90);
        if f < 1.0 && self.departing.is_none() && stage > 1.0 {
            let canvas = image(c);
            c.save();
            c.reset_transform().unwrap_throw();
            self.scenery(stage - 2.0, scroll, t, false);
            c.restore();
            let scale = f64::min(1.0, 1200.0 / f64::max(w, h));
            let still = surface(round(w * scale), round(h * scale));
            stretch(
                &still,
                &canvas,
                0.0,
                0.0,
                scalar(&image(&still), "width"),
                scalar(&image(&still), "height"),
            );
            // Cache a narrow blend strip for the seam between panoramas.
            let seam = surface(round(w * scale * 0.30).max(1.0), round(h * scale));
            self.departing = Some((image(&still), seam, scroll));
        }
        self.scenery(stage - 1.0, scroll, t, false);
        if f >= 1.0 {
            self.departing = None;
            return;
        }
        let Some((departing, seam, old_scroll)) = &self.departing else {
            return;
        };
        c.save();
        let progress = f * f * (3.0 - 2.0 * f);
        // Reveal the next landscape from the right. Only the 30%-wide
        // boundary blends. No opacity animation spans the viewport.
        let dx = (old_scroll - scroll) * unit;
        let band = 0.30 * w;
        let left = (w - progress * (w + band)).round();
        if left > 0.0 {
            c.save();
            c.begin_path();
            c.rect(0.0, 0.0, left, h);
            c.clip();
            stretch(c, departing, dx, 0.0, w, h);
            c.restore();
        }
        let strip = image(seam);
        let sw = scalar(&strip, "width");
        let sh = scalar(&strip, "height");
        seam.save();
        seam.clear_rect(0.0, 0.0, sw, sh);
        stretch(
            seam,
            departing,
            (dx - left) * sw / band,
            0.0,
            w * sw / band,
            sh,
        );
        let edge = seam.create_linear_gradient(0.0, 0.0, sw, 0.0);
        stop(&edge, 0.0, "black");
        // For the first 200 ms the right edge is still inside the seam.
        let reveal = foes::smooth((t - transition) / 0.200);
        stop(&edge, 1.0, &format!("rgba(0,0,0,{})", 1.0 - reveal));
        seam.set_global_composite_operation("destination-in")
            .unwrap_throw();
        seam.set_fill_style_canvas_gradient(&edge);
        seam.fill_rect(0.0, 0.0, sw, sh);
        seam.restore();
        stretch(c, &strip, left, 0.0, band, h);
        if !reduced {
            // Trace the passing light with a few windborne flecks of gold leaf.
            let strength = reveal * sin(PI * progress);
            let x = left + 0.5 * band;
            for i in steps_from(0.0, 24.0, 1.0, false) {
                let px = x + cos(i * 29.6) * w * 0.32;
                let py = floor * (0.68 + 0.34 * sin(i * 4.1) - f * 0.17);
                let r = body * (0.025 + 0.017 * cos(i));
                c.set_global_alpha(strength * (0.36 + 0.12 * cos(i * 2.0)));
                call!(
                    v,
                    "ellipse",
                    px,
                    py,
                    r * 1.8,
                    r * 0.22,
                    "#ffd765",
                    sin(i * 3.0 + f * 6.0) * 0.53
                );
                if i % 4.0 == 0.0 {
                    call!(v, "star", px, py, r * 2.0, "#fff7ac", f * 0.76);
                }
            }
        }
        c.restore();
    }

    fn draw_links(&self, actors: &[Actor], t: f64) {
        let reduced = self.reduced;
        let v = &self.v;
        for Actor { e, p, .. } in actors {
            if !flag(e, "leader") || flag(e, "stun") {
                continue;
            }
            let color = if scalar(e, "move") == attack::HOWL as f64 {
                ORANGE
            } else {
                if scalar(e, "move") == attack::WALL as f64 {
                    AQUA
                } else {
                    JADE
                }
            };
            if !flag(e, "slot") {
                // The captain carries a brushed halo behind the shoulders.
                let dye = match color {
                    ORANGE => strike_fx::EMBER,
                    AQUA => strike_fx::WATER,
                    _ => strike_fx::JADE,
                };
                let size = scalar(p, "size");
                let at = (scalar(p, "x"), scalar(p, "y") - size * 0.56);
                strike_fx::seal(&self.c, at, size * 0.56, 1., 0.88, dye);
                continue;
            }
            let Some(next) = actors.iter().find(|a| {
                scalar(&a.e, "leader") == scalar(e, "leader")
                    && scalar(&a.e, "slot") == scalar(e, "slot") - 1.0
            }) else {
                continue;
            };
            let a = &next.p;
            let link = Path2d::new().unwrap_throw();
            let y = scalar(p, "y") - scalar(p, "size") * 0.69;
            let end = scalar(a, "y") - scalar(a, "size") * 0.69;
            link.move_to(scalar(p, "x"), y);
            link.quadratic_curve_to(
                (scalar(p, "x") + scalar(a, "x")) / 2.0,
                f64::min(y, end) - 0.41,
                scalar(a, "x"),
                end,
            );
            call!(v, "line", &link, "#160f2bba", 0.06);
            call!(v, "line", &link, color, 0.036);
            call!(v, "line", &link, "#ffffdb", 0.011);
            let f = if reduced {
                0.5
            } else {
                (t * 1.9 + scalar(e, "slot") * 0.17) % 1.0
            };
            call!(
                v,
                "star",
                mix(scalar(p, "x"), scalar(a, "x"), f),
                mix(y, end, f) - 4.0 * f * (1.0 - f) * (0.205 + f64::abs(y - end) * 0.25),
                0.084,
                "white"
            );
        }
    }

    fn actor(&self, e: &J, p: &J, t: f64, fraction: f64) {
        let c = &self.c;
        let v = &self.v;
        let reduced = self.reduced;
        let skeletal = self.skeletal;
        let cinders = &self.cinders;
        let elements = &self.elements;
        let [x, y, sprite, size, anchor, frame] =
            ["x", "y", "sprite", "size", "anchor", "frame"].map(|k| scalar(p, k));
        let boss = scalar(e, "kind") == 6.0;
        if !skeletal {
            let lane = get(p, "depth")
                .as_f64()
                .unwrap_or(if sprite == 2.0 || sprite == 4.0 {
                    0.0
                } else {
                    f64::max(-0.14, y)
                });
            self.shadow(x, size, lane, f64::max(0.0, lane - y));
        }
        if boss && !skeletal && sprite == 3.0 && !flag(e, "open") {
            let pulse = if reduced {
                1.0
            } else {
                1.0 + 0.045 * sin(5.0 * t)
            };
            let center = x + 0.13;
            c.save();
            c.set_global_alpha(if flag(e, "retreat") { 0.34 } else { 0.57 });
            call!(v, "draw", at(cinders, 0.0), center, y - 0.33, 1.24 * pulse);
            if !reduced {
                call!(v, "draw", at(cinders, 4.0), center, y, 1.78 * pulse);
            }
            c.restore();
        }
        if flag(e, "open") && boss {
            call!(v, "glow", x, y - size * 0.43, size * 0.69, GOLD);
            c.save();
            c.translate(x, 0.0).unwrap_throw();
            c.scale(1.0, 0.21).unwrap_throw();
            c.set_global_composite_operation("lighter").unwrap_throw();
            c.set_global_alpha(0.49);
            call!(v, "glow", 0.0, 0.0, 0.73, GOLD);
            for i in steps_from(0.0, 6.0, 1.0, false) {
                let a = (i * PI) / 3.0 + (if reduced { 0.0 } else { t * 1.8 });
                call!(v, "ring", 0.0, 0.0, 0.59, "#ffc535", 0.044, a, 0.88);
                call!(v, "star", 0.58 * cos(a), 0.58 * sin(a), 0.1, "#fff8c5", a);
            }
            c.restore();
        }
        let timing = scalar(e, "tell") - fraction;
        if !skeletal {
            let render = |px: f64, py: f64| {
                if boss {
                    invoke(
                        &get(&self.sprites, "keeper"),
                        &[
                            js(self.boss_id),
                            js(crate::number(p, "keeperCel")),
                            js(px),
                            js(py),
                            js(size),
                            js(false),
                        ],
                    );
                } else {
                    let pair = at(&get(&self.sprites, "foes"), sprite);
                    call!(v, "draw", at(&pair, frame), px, py, size, anchor);
                }
            };
            let rush = scalar(e, "move") == attack::RUSH as f64
                || scalar(e, "move") == attack::FEINT as f64;
            let backstep = if boss {
                foes::wave_step(e, fraction)
            } else {
                1.0
            };
            if !reduced && backstep > 0.0 && backstep < 1.0 {
                c.save();
                let speed = sin(PI * backstep);
                for i in steps_from(3.0, 0.0, -1.0, false) {
                    c.set_global_alpha((0.28 - i * 0.063) * speed);
                    render(x - 0.13 * i * speed, y + 0.033 * i * speed);
                }
                c.restore();
            }
            if !reduced && flag(e, "tell") && rush && timing < 10.0 {
                for i in steps_from(3.0, 0.0, -1.0, false) {
                    c.set_global_alpha((0.37 - i * 0.092) * clamp((10.0 - timing) * 0.7));
                    render(x + i * 0.22, y);
                }
                c.set_global_alpha(1.0);
            }
            c.save();
            c.translate(x, y).unwrap_throw();
            c.rotate(scalar(p, "angle")).unwrap_throw();
            render(0.0, 0.0);
            c.restore();
            if sprite == 5.0 && frame == 6.0 && (rush || backstep == 0.0) {
                // Follow the katana from its high guard through the actual thrust.
                let f = clamp(1.0 - timing / 2.4);
                let tip = x - 1.11;
                c.save();
                c.translate(tip, y - 0.54).unwrap_throw();
                c.rotate(0.52).unwrap_throw();
                c.set_global_alpha(0.42 + 0.32 * f);
                call!(v, "draw", at(cinders, 3.0), 0.0, 0.27, 0.49, 0.02);
                c.restore();
                call!(v, "glow", tip, y - 0.54, 0.17, ORANGE);
            }
        }
        if flag(e, "leader")
            && !flag(e, "stun")
            && scalar(e, "move") == attack::WALL as f64
            && !flag(e, "slot")
            && scalar(e, "tell") > 3.0
        {
            // The ward travels with the captain until the club clears it.
            let strength = clamp((timing - 3.0) / 6.0);
            c.save();
            c.translate(x - 0.5, y - 0.6).unwrap_throw();
            c.scale(0.415 * strength, 1.0).unwrap_throw();
            c.set_global_alpha(strength);
            let sheen = c.create_linear_gradient(-0.59, 0.0, 0.59, 0.0);
            stop(&sheen, 0.0, "#b9ffff");
            stop(&sheen, 0.25, "#22dfffdc");
            stop(&sheen, 0.71, "#0968de83");
            stop(&sheen, 1.0, "#23169955");
            c.set_fill_style_canvas_gradient(&sheen);
            c.begin_path();
            c.arc(0.0, 0.0, 0.59, 0.0, TAU).unwrap_throw();
            c.fill();
            call!(v, "ring", 0.0, 0.0, 0.59, "#15275f", 0.075);
            call!(v, "ring", 0.0, 0.0, 0.59, AQUA, 0.042);
            call!(v, "ring", 0.0, 0.0, 0.52, "#e5ffff", 0.016);
            for i in steps_from(0.0, 4.0, 1.0, false) {
                let a = (i * PI) / 2.0 + (if reduced { 0.0 } else { t * 1.9 });
                call!(v, "ring", 0.0, 0.0, 0.41, "#83f5ff", 0.062, a, 0.96);
                call!(v, "star", 0.59 * cos(a), 0.59 * sin(a), 0.1, "white", a);
            }
            call!(v, "draw", at(elements, 1.0), 0.0, 0.28, 0.56);
            c.restore();
        }
        if flag(e, "soaked") {
            for i in steps_from(0.0, 6.0, 1.0, false) {
                let r = (t * 1.7 + i * 0.37) % 1.0;
                call!(
                    v,
                    "ellipse",
                    x + sin(i * 52.0 + scalar(e, "id")) * size * 0.34,
                    y - r * size,
                    0.021,
                    0.038 * (1.0 - r * 0.62),
                    AQUA
                );
            }
        }
        if flag(e, "open") && boss {
            for i in steps_from(0.0, 3.0, 1.0, false) {
                let a = t * 5.0 + (i * TAU) / 3.0;
                call!(
                    v,
                    "star",
                    x + cos(a) * 0.32,
                    y - size + sin(a) * 0.073,
                    0.111,
                    "#fff1bf",
                    a
                );
            }
        }
    }
}

#[wasm_bindgen]
impl Scene {
    pub fn title(&self, t: f64) {
        self.scenery(0., 0., t, true);
        let Layout {
            w,
            h,
            portrait,
            floor,
            ..
        } = self.layout;
        let reduced = self.reduced;
        let size = f64::min(w * 0.293, h * 0.316);
        // Reserve the nameplate's lower edge at each CSS breakpoint, plus
        // the entire upstroke above the bat's pivot. The sword constrains its
        // horizontal span most on square screens.
        let logo_bottom = if portrait {
            if w / h < 0.75 {
                0.15 * h + 0.304 * w
            } else {
                0.1 * h + 0.214 * w
            }
        } else {
            0.05 * h + f64::min(0.154 * w, 0.24 * h)
        };
        let bat_size = f64::min(0.41 * size, w * (if w / h < 1.2 { 0.064 } else { 0.081 }));
        let foe_size = f64::min(w * 0.37, h * 0.386);
        let bat_height = f64::min(
            foe_size * (if portrait { 1.01 } else { 0.48 }),
            floor - logo_bottom - 1.98 * bat_size - 0.025 * h,
        ) + (if reduced {
            0.0
        } else {
            sin(t * 3.0) * 0.018 * foe_size
        });
        if self.skeletal {
            call!(
                &self.models,
                "title",
                w,
                h,
                floor,
                size,
                foe_size,
                t,
                bat_height,
                bat_size
            );
            if !reduced {
                let c = &self.c;
                c.save();
                c.translate(0., floor).unwrap_throw();
                strike_fx::leaves(c, t * 1.3, 18, w, h * 0.62, size * 0.05, 0);
                // Dust slides off the stones between the two swords.
                for i in 0..3 {
                    let u = (t * 0.16 + i as f64 / 3.).fract();
                    c.set_global_alpha(0.34 * (u * PI).sin());
                    let x = w * (0.86 - 0.8 * u);
                    strike_fx::stroke(
                        c,
                        (x + 0.16 * w, -0.01 * h),
                        (x, -0.004 * h - 0.012 * h * i as f64),
                        0.02 * h,
                        0.6,
                        "#e9c9a0",
                    );
                }
                c.restore();
            }
            return;
        }
        let x = w * 0.268;
        self.shadow(x, size, floor, 0.);
        draw(
            &self.c,
            &at(&get(&self.sprites, "poses"), 0.),
            x,
            floor,
            size,
            1.,
            0.65,
        );
        let demon = (w * 0.335).min(h * 0.383);
        self.shadow(w * 0.765, demon, floor, 0.);
        invoke(
            &get(&self.sprites, "keeper"),
            &[js(2.), js(0.), js(w * 0.765), js(floor), js(demon)],
        );
        let bat = at(
            &at(&get(&self.sprites, "foes"), 2.),
            if reduced { 0. } else { (t * 5.0).floor() % 2.0 },
        );
        draw(
            &self.c,
            &bat,
            w * if w / h < 1.3 { 0.439 } else { 0.472 },
            floor - bat_height,
            bat_size,
            1.,
            0.5,
        );
    }
}

fn kind(e: &J) -> i32 {
    scalar(e, "kind") as i32
}

/// Half the badge with its frame.
pub(crate) const BADGE: f64 = 0.36;
/// How much of a badge at this seat lies on a limb or a weapon.
pub(crate) fn badge_cover(limbs: &[f64], (x, y): (f64, f64)) -> f64 {
    limbs
        .chunks_exact(4)
        .map(|b| {
            let w = (x + BADGE).min(b[2]) - (x - BADGE).max(b[0]);
            let h = (y + BADGE).min(b[3]) - (y - BADGE).max(b[1]);
            w.max(0.) * h.max(0.)
        })
        .sum()
}
/// The open air nearest to where the badge would like to hang. It drifts
/// there, and hops when drifting would take it across a body.
pub(crate) fn badge_seat(
    limbs: &[f64],
    goal: (f64, f64),
    was: Option<(f64, f64)>,
    (left, right): (f64, f64),
    top: f64,
    dt: f64,
) -> (f64, f64) {
    let near = |a: (f64, f64), b: (f64, f64)| (a.0 - b.0).abs() + 1.3 * (a.1 - b.1).abs();
    let cost = |at| {
        let cover = badge_cover(limbs, at);
        let stay = was.map_or(0., |was| 0.4 * near(at, was));
        near(at, goal) + stay + if cover > 0. { 20. + 60. * cover } else { 0. }
    };
    let goal_in = (goal.0.min(right).max(left), goal.1.max(top));
    let mut best = (cost(goal_in), goal_in);
    for i in 0..=((right - left).max(0.) / 0.05) as usize {
        for j in 0..=15 {
            let at = (left + 0.05 * i as f64, top + 0.08 * j as f64);
            let c = cost(at);
            if c < best.0 {
                best = (c, at)
            }
        }
    }
    let to = best.1;
    let Some(was) = was else { return to };
    let k = 1. - (-9. * dt.clamp(0., 0.1)).exp();
    let at = (was.0 + (to.0 - was.0) * k, was.1 + (to.1 - was.1) * k);
    if badge_cover(limbs, at) > badge_cover(limbs, to) {
        to
    } else {
        at
    }
}

fn same(a: &J, b: &J) -> bool {
    scalar(a, "id") == scalar(b, "id")
}

fn find_enemy(s: &J, e: &J) -> J {
    items(&get(s, "enemies"))
        .find(|a| same(a, e))
        .unwrap_or_default()
}

fn copy(obj: &J) -> J {
    let result = object();
    extend(&result, obj);
    result
}

fn age(t: f64, m: &J) -> f64 {
    t - scalar(m, "start")
}

impl Scene {
    fn pain(&self, e: &J, t: f64) -> f64 {
        self.marks
            .iter()
            .rev()
            .find(|m| {
                same(m, e)
                    && scalar(m, "target") > 0.
                    && flag(m, "damage")
                    && kind(m) != fx::HIT
                    && t >= scalar(m, "start")
            })
            .map_or(1., |m| age(t, &m))
    }

    fn pose(&self, e: &J, stage: f64, t: f64, fraction: f64, prev: &J) -> J {
        let age = self.pain(e, t);
        let incoming = foes::impact_age(e, &self.marks, t);
        let clock = t - self.frozen_ticks / FPS;
        let boss = kind(e) == 6;
        let live: J = foes::enemy_pose(&record!(
            ("e", e),
            ("escort", self.escort),
            ("stage", stage),
            ("bossId", self.boss_id),
            ("skeletal", self.skeletal || boss),
            ("time", clock),
            ("fraction", fraction),
            ("ratio", self.layout.unit / self.layout.body),
            ("prev", prev),
            ("reduced", self.reduced),
            ("incoming", incoming),
            (
                "recoil",
                ease(age / 0.059) * (1. - ease((age - 0.063) / 0.21))
            )
        ))
        .into();
        if boss {
            // A leap stays under the HUD, with room for the raised weapon.
            let tall = if matches!(self.boss_id as i32, 1 | 3 | 6 | 8) { 1.6 } else { 1.42 };
            let ceiling = tall * scalar(&live, "size") - 0.86 * self.layout.floor / self.layout.body;
            let y = scalar(&live, "y");
            if y < ceiling.min(-0.2) {
                put(&live, "y", ceiling.min(-0.2) + 0.12 * (y - ceiling.min(-0.2)));
            }
            // Keepers are wide. Ease a distant stance in from the frame edge.
            let Layout { w, ox, body, .. } = self.layout;
            let half = if self.boss_id == 6. { 0.8 } else { 0.56 };
            let edge = (0.985 * w - ox) / body - half * scalar(&live, "size");
            let x = scalar(&live, "x");
            if x > edge {
                put(&live, "x", edge + 0.45 * (x - edge));
            }
        }
        if self.escort && !boss && matches!(scalar(&live, "sprite") as i32, 2 | 4) {
            // Fliers wait beside the name plate and under the frame's edge.
            let Layout { w, h, ox, body, floor, portrait, .. } = self.layout;
            let caster = scalar(&live, "sprite") == 4.;
            let plate = (0.72 * w - ox) / body + 0.4;
            if caster && !portrait {
                put(&live, "x", scalar(&live, "x").max(plate));
            }
            let clear = clamp((scalar(&live, "x") - plate + 0.6) / 0.6);
            let top = if portrait { 0.31 } else { mix(0.21, 0.09, clear) };
            let tall = if caster { 1.25 } else { 1. };
            let ceiling = tall - (floor - top * h) / body;
            put(&live, "y", scalar(&live, "y").max(ceiling.min(-0.5)));
        }
        if !self.skeletal && boss {
            let walk = !prev.is_truthy() || scalar(prev, "x") > scalar(e, "x");
            put(
                &live,
                "keeperCel",
                keeper_cels::keeper_cel(e, clock, fraction, incoming, age, walk, self.reduced)
                    as f64,
            );
            if !self.reduced
                && flag(e, "tell")
                && flag(e, "windup")
                && scalar(&live, "sprite") == 3.
            {
                let progress = clamp(1. - (scalar(e, "tell") - fraction) / scalar(e, "windup"));
                put(
                    &live,
                    "angle",
                    scalar(&live, "angle") + 0.069 * sin(TAU * progress),
                );
                put(&live, "x", scalar(&live, "x") + 0.09 * sin(PI * progress));
            }
        }
        if boss && !flag(e, "tell") {
            if let Some(last) = self.marks.iter().rev().find(|m| {
                same(m, e)
                    && flag(m, "rooted")
                    && flag(m, "held")
                    && flag(m, "before")
                    && scalar(m, "start") <= t
            }) {
                return foes::recover_pose(
                    &live,
                    &get(&last, "before"),
                    t - scalar(&last, "start"),
                );
            }
        }
        live
    }
    // The painted blade has a shorter reach than the rig. Even ground cuts
    // need a low skip so foot registration permits horizontal root travel.
    fn contact_step(&self, distance: f64, y: f64, line: f64, girth: f64) -> Step {
        let air = y < -0.93;
        let gap = if self.skeletal {
            girth
        } else if air || line == 3. {
            0.66
        } else {
            0.55
        };
        let x = (distance - gap).clamp(0., 1.48);
        let edge = if self.skeletal {
            [0., 0.66, 0.97, 0.5][line as usize]
        } else {
            0.61
        };
        let lift = if air {
            (-y - edge).clamp(0.08, 1.12)
        } else if line == 3. {
            0.11
        } else {
            0.028 * (x / 0.17).min(1.)
        };
        Step { x, lift }
    }

    fn step_at(&self, t: f64, s: &J) -> Step {
        let Some(Approach {
            from,
            to,
            start,
            impact,
            linger,
            ..
        }) = self.approach
        else {
            return Step::default();
        };
        // Hold the mark through the coil, cross it in the strike, stay for
        // the follow-through and spring home on the rig's backstep.
        let drive = motion::clip_arc(t, mix(start, impact, 0.3), impact, 0., 1., 0., 0.);
        let mut settle = motion::clip_arc(t - impact - linger, 0.105, 0.295, 1., 0., 0., 0.);
        // A leaping cut falls from its contact instead of hanging there.
        let fall = clamp((t - impact) / 0.295);
        let mut drop = if to.lift > 0.2 {
            1. - fall * (0.35 + 0.65 * fall)
        } else {
            settle
        };
        if !flag(s, "frost") && settle != 0. {
            let fraction = t * FPS - scalar(s, "tick");
            for e in items(&get(s, "enemies")) {
                if flag(&e, "tell") && !(flag(&e, "leader") && flag(&e, "slot")) {
                    let hurry = homeward(scalar(&e, "tell") - fraction, kind(&e) == 6 && bodily(scalar(&e, "move")));
                    settle = settle.min(hurry);
                    drop = drop.min(hurry);
                }
            }
        }
        // Already in the air he keeps falling; only a leap waits for the drive.
        let rise = if to.lift < from.lift { ease((t - start) / (impact - start).max(1e-6)) } else { drive };
        Step {
            x: mix(from.x, to.x, drive) * settle,
            lift: mix(from.lift, to.lift, rise) * drop,
        }
    }

    fn dash(&self, t: f64) -> Option<J> {
        if self.finish.is_some() {
            return None;
        }
        self.casts
            .iter()
            .rev()
            .find(|a| {
                let start = scalar(a, "start");
                let slip = self.evasion.is_some_and(|e| e.start == start);
                kind(a) == fx::DASH && (slip || age(t, a) < 0.5)
            })
            // A dodge ends on the blow, free to answer it.
            .filter(|a| !self.fled(t) || self.evasion.is_none_or(|e| e.start != scalar(a, "start")))
    }

    fn fled(&self, t: f64) -> bool {
        self.evasion.is_some_and(|e| t >= e.strike - 1e-9)
    }

    /// The step in that answers a dodged blow, until he is back on the road.
    fn answering(&self, t: f64) -> bool {
        self.fled(t)
            && self.evasion.is_some_and(|e| {
                (self.last_cut - e.strike - ANSWER).abs() < 1e-6 && t < self.last_cut + 0.34
            })
    }

    /// Commit the dash to a way out of the first blow it will meet.
    fn plan_evasion(&mut self, s: &J, tick: f64) {
        let Some(start) = self.dash(tick).map(|a| scalar(&a, "start")) else {
            return;
        };
        let known = self.evasion.filter(|e| e.start == start);
        if tick - start > 0.17 || known.is_some_and(|e| e.warned) {
            return;
        }
        let steady = scalar(s, "rattled") > 0.;
        let away = scalar(s, "dash");
        let left = |e: &J| {
            let answer = crate::engine::answer_slot(scalar(e, "move") as i32, scalar(e, "chain") as i32);
            ticks_left(scalar(e, "tell"), if kind(e) == 6 && answer == Some(0) && !steady { away } else { 0. })
        };
        let keeper = items(&get(s, "enemies")).any(|e| kind(&e) == 6 && scalar(&e, "hp") > 0.);
        let strike = items(&get(s, "enemies"))
            .filter(|e| {
                let tell = left(e);
                let attack = scalar(e, "move");
                tell > 0.
                    && tick + tell / FPS - start < 0.5
                    && (keeper || bodily(attack) || attack == crate::attack::RAIN as f64)
                    && !(flag(e, "leader") && flag(e, "slot"))
            })
            .map(|e| (tick + left(&e) / FPS, scalar(&e, "move") == crate::attack::RAIN as f64))
            .min_by(|a, b| a.0.total_cmp(&b.0));
        // A keeper leaves no road to dash along, warned or not.
        if strike.is_none() && (!keeper || known.is_some()) {
            return;
        }
        let Layout { ox, body, .. } = self.layout;
        // The sky falls on his mark from behind and its caller keeps far off,
        // so that one time the way out is ahead.
        let from = known.map_or(self.at.get(), |e| e.from);
        // From out on the road one leap back need not take him past his mark.
        let back = -(ox / body - 0.8).clamp(0.25, 0.85);
        let x = if strike.is_some_and(|s| s.1) { 1. } else { back.max((from - 1.1).min(-0.1)) };
        let blow = strike.map_or(start + 9. / FPS, |s| s.0);
        let (go, time) = match known {
            Some(e) if tick > e.go => (e.go, e.time),
            _ => Evasion::timing(start, blow, x > 0.),
        };
        self.evasion = Some(Evasion {
            start,
            strike: blow,
            go,
            time,
            warned: strike.is_some(),
            from,
            x,
        });
        if let Some(cast) = self.dash(tick) {
            // Everything the dash leaves on the road belongs where he lands.
            put(&cast, "end", x);
        }
    }

    fn spell(&self, t: f64) -> Option<J> {
        if self.finish.is_some() {
            return None;
        }
        self.casts
            .iter()
            .rev()
            .find(|a| motion::spell_pose(scalar(a, "kind"), age(t, a)) >= 0.)
    }

    fn blocked(&self, t: f64) -> bool {
        self.marks
            .iter()
            .rev()
            .any(|m| kind(&m) == fx::HIT && !flag(&m, "damage") && age(t, &m) < 0.148)
    }

    fn preview(&self) -> bool {
        self.approach.is_some_and(|a| a.preview)
    }

    fn prepare_step(
        &mut self,
        s: &J,
        previous: &J,
        tick: f64,
        busy: bool,
        impact: Option<f64>,
        swing: f64,
    ) {
        let left = self.at.get();
        let doom = scalar(s, "doom");
        if let (Some(impact), true) = (self.finish, doom > 0.) {
            // The keeper is beaten and stumbles in. He sets himself, then
            // steps to sword's length as it arrives.
            let known = self.approach.filter(|a| a.preview && a.linger > 0.);
            let from = known.map_or(Step { x: left, lift: 0. }, |a| a.from);
            let to = items(&get(s, "enemies")).find(|e| kind(e) == 6).map_or(from, |e| {
                let block = if self.boss_id == 6. { 185. } else { 260. };
                let fallen = copy(&e);
                put(&fallen, "x", scalar(&e, "x").min(block));
                let p = self.pose(&fallen, scalar(s, "stage"), tick, 1., &J::UNDEFINED);
                Step { x: (scalar(&p, "x") - finish_reach(self.boss_id)).clamp(0., 1.48), lift: 0. }
            });
            self.approach = Some(Approach { from, to, start: impact - 0.2, impact, preview: true, linger: LINGER });
            self.road.running = false;
            return;
        }
        if (busy && !self.answering(tick)) || tick == self.hurt {
            // Whatever cut the step short takes over from where he stands.
            if self.approach.take().is_some() && left.abs() > 0.02 {
                self.carry = (left, tick);
            }
        }
        let fled = self.evasion.filter(|e| (tick - e.strike).abs() < 1e-6);
        let enemies: Vec<_> = items(&get(s, "enemies")).collect();
        let imminent = || {
            let positions: Vec<_> = enemies
                .iter()
                .flat_map(|e| {
                    let x = scalar(e, "x");
                    [
                        scalar(e, "open"),
                        x,
                        get(&find_enemy(previous, e), "x").as_f64().unwrap_or(x),
                    ]
                })
                .collect();
            motion::imminent_swing(scalar(s, "swing"), scalar(s, "dash"), &positions)
        };
        if let Some(impact) = impact.filter(|_| !busy) {
            if self.approach.filter(|a| a.preview).is_none_or(|a| tick - a.start < 0.1) && items(&get(s, "enemies")).any(|e| kind(&e) == 6) {
                // No coil was drawn for this cut, so his feet stay on the road.
                self.attack_y = self.attack_y.max(-0.92);
            }
            let mut to = self.contact_step(
                self.reach * self.layout.unit / self.layout.body,
                self.attack_y,
                self.combo,
                self.girth,
            );
            if self.finish.is_some() {
                to.lift = 0.;
            }
            let from = if fled.is_some() { Step { x: left, lift: 0. } } else { self.step_at(swing, previous) };
            to.lift = leap(from.lift, to.lift);
            self.approach = Some(Approach {
                from,
                to,
                start: if fled.is_some() { tick } else { swing },
                impact,
                preview: false,
                linger: if self.finish.is_some() { LINGER } else { 0. },
            })
        } else if fled.is_some() {
            // Nothing to answer: stand off for a beat, then step back in.
            let x = Step { x: left, lift: 0. };
            self.approach = Some(Approach { from: x, to: x, start: tick, impact: tick + 0.06, preview: false, linger: 0. });
        } else if !busy && tick >= self.hurt + 0.135 && imminent() {
            // Predict the crossing once, carrying the actual offset through release.
            if !self.preview() {
                let foe = enemies
                    .iter()
                    .reduce(|a, b| {
                        if scalar(a, "x") < scalar(b, "x") {
                            a
                        } else {
                            b
                        }
                    })
                    .unwrap_throw();
                let x = scalar(foe, "x");
                let closing =
                    (get(&find_enemy(previous, foe), "x").as_f64().unwrap_or(x) - x).max(1.);
                let ticks = 1f64.max(scalar(s, "swing")).max(if flag(foe, "open") {
                    0.
                } else {
                    ((x - 215.) / closing).ceil()
                });
                let predicted = copy(foe);
                put(
                    &predicted,
                    "tell",
                    (scalar(foe, "tell") - ticks + 1.).max(0.),
                );
                put(
                    &predicted,
                    "x",
                    if flag(foe, "open") {
                        x
                    } else {
                        (x - (ticks - 1.) * closing).min(215.)
                    },
                );
                let p = self.pose(&predicted, scalar(s, "stage"), tick, 1., &J::UNDEFINED);
                let held = foes::impact_age(foe, &self.marks, tick) + ticks / FPS;
                let from = self.step_at(tick, previous);
                let mut to = self.contact_step(
                        foes::stand(foe, self.boss_id as usize, scalar(&p, "x"), held),
                        scalar(&p, "y") - scalar(&p, "size") * 0.54,
                        scalar(s, "combo") % 3. + 1.,
                        foes::girth(kind(foe), self.boss_id as usize),
                    );
                to.lift = leap(from.lift, to.lift);
                self.approach = Some(Approach {
                    from,
                    to,
                    start: tick,
                    impact: tick + ticks / FPS + BLADE_CONTACT,
                    preview: true,
                    linger: 0.,
                });
            }
        } else if self.preview() {
            self.approach = Some(Approach {
                from: self.step_at(tick, previous),
                to: Step::default(),
                start: tick,
                impact: tick + 0.13,
                preview: false,
                linger: 0.,
            });
        }
        let guarding = enemies
            .iter()
            .any(|e| kind(e) == 6 || scalar(e, "x") < 287. || flag(e, "open"));
        let run = Road::can_run(
            busy,
            tick - self.hurt,
            tick - self.last_cut,
            scalar(s, "travel"),
            self.preview(),
            guarding,
        );
        self.road.run(run);
    }
}

#[wasm_bindgen]
impl Scene {
    pub fn update(&mut self, s: &J, previous: &J) -> Array {
        let Layout {
            w, ox, unit, body, ..
        } = self.layout;
        let stage = scalar(s, "stage");
        let prior_stage = scalar(previous, "stage");
        let delta = if stage == prior_stage {
            (Road::position(scalar(s, "travel"), stage)
                - Road::position(scalar(previous, "travel"), prior_stage))
            .max(0.)
        } else {
            0.
        };
        self.road.advance(delta);
        self.previous = previous.clone();
        self.escort = scalar(previous, "travel") == GATE;
        self.boss_id = scalar(s, "bossId");
        if flag(s, "frost") {
            self.frozen_ticks += 1.
        }
        let tick = scalar(s, "tick") / FPS;
        let effects: Vec<_> = items(&get(s, "effects")).collect();
        if effects
            .iter()
            .any(|e| kind(e) == fx::HIT && flag(e, "damage"))
        {
            self.hurt = tick;
            let blow = effects
                .iter()
                .filter(|e| kind(e) == fx::HIT && flag(e, "damage"))
                .max_by(|a, b| scalar(a, "damage").total_cmp(&scalar(b, "damage")))
                .unwrap_throw();
            self.blow = scalar(&find_enemy(previous, blow), "move");
            self.force = clamp((scalar(previous, "hp") - scalar(s, "hp")) / scalar(s, "maxHp").max(1.) / 0.44);
            // The blow takes him where he stands, mid-step or not.
            self.carry = (self.at.get(), tick);
        }
        let edge = (w - ox) / body;
        let mut kills: Vec<_> = effects
            .iter()
            .filter(|e| scalar(e, "target") < 0. && kind(e) != fx::BANISH)
            .collect();
        kills.sort_by(|a, b| scalar(a, "x").total_cmp(&scalar(b, "x")));
        // A cut that answers a hit or a dodge keeps a drawn coil.
        let swing = tick
            .max(self.hurt + 0.15 + 0.2 * self.force)
            .max(self.evasion.filter(|e| e.strike <= tick + 1e-9).map_or(tick, |e| e.strike + ANSWER));
        let last = effects.iter().any(|e| kind(e) == fx::FINISH && scalar(e, "target") == -6.);
        // The countdown has already drawn this one. It lands on its tick.
        let swing = if last { tick } else { swing };
        if let Some(spell) = effects
            .iter()
            .find(|e| matches!(kind(e),fx::DASH..=fx::BLOOM|fx::FURY..=fx::STORM))
        {
            let limit = edge - 0.77;
            let mut end = limit.min(1.64);
            let mut crest = 1.;
            let mut lift = 0.;
            for e in effects.iter().filter(|e| kind(e) == kind(spell)) {
                let source = find_enemy(previous, e);
                let (x, altitude) = if source.is_truthy() {
                    let p = self.pose(&source, prior_stage, tick, 1., &J::UNDEFINED);
                    (
                        scalar(&p, "x"),
                        -scalar(&p, "y") + scalar(&p, "size") * 0.5 - 0.7,
                    )
                } else {
                    (scalar(e, "x") * unit / body, 0.)
                };
                end = limit.min(end.max(x + 0.38));
                if altitude > lift {
                    lift = altitude;
                    crest = x
                }
            }
            self.casts.push(&record!(
                ("kind", kind(spell)),
                ("start", tick),
                ("end", end),
                ("crest", crest),
                ("lift", lift.min(0.87))
            ));
        }
        if let Some(cast) = self.casts.iter().last().filter(|c| kind(c) == fx::DASH && scalar(c, "start") == tick) {
            // He runs through what falls and pulls up in front of what stands.
            let wall = items(&get(s, "enemies"))
                .filter(|e| scalar(e, "hp") > 0.)
                .map(|e| scalar(&self.pose(&e, stage, tick, 1., &J::UNDEFINED), "x") - if kind(&e) == 4 { 1.2 } else { 0.95 })
                .fold(f64::MAX, f64::min);
            put(&cast, "end", scalar(&cast, "end").min(wall.max(0.3)));
        }
        self.plan_evasion(s, tick);
        let dash = self.dash(tick);
        let delays = Array::new();
        let batch_start = self.marks.length();
        let mut impact = None;
        for e in &effects {
            let k = kind(e);
            let target = scalar(e, "target");
            let blade = matches!(k, fx::CUT | fx::FINISH | fx::RIPOSTE);
            let order = if target < 0. {
                kills.iter().position(|&a| a == e).map_or(-1., |i| i as f64)
            } else {
                0.
            };
            let source = find_enemy(previous, e);
            let ground = ground_strike(scalar(&source, "move"));
            if k == fx::HIT && flag(e, "damage") && ground {
                self.heavy_hit = tick
            }
            // Only a body that has stopped may be held where a hit found it. One
            // struck during its warning still has a lunge or a retreat to make.
            // Nor is one that is already backing away, or a beaten keeper on
            // its way down to the sword.
            let rooted = !flag(&find_enemy(s, e), "tell")
                && !flag(&source, "retreat")
                && !(target == 6. && flag(s, "doom"));
            // While an earlier hit is still on its way the body waits for it.
            let waiting = self.marks.iter().find(|m| {
                same(m, e)
                    && flag(m, "rooted")
                    && flag(m, "held")
                    && flag(m, "before")
                    && scalar(m, "start") > tick
            });
            let shape = if let Some(m) =
                waiting.filter(|_| !flag(&source, "tell") && !flag(&source, "leader"))
            {
                get(&m, "before")
            } else if source.is_truthy() {
                self.pose(&source, prior_stage, tick, 1., &J::UNDEFINED)
            } else {
                J::UNDEFINED
            };
            let (x, y) = if shape.is_truthy() {
                let held = foes::impact_age(&source, &self.marks, tick);
                let stand = foes::stand(&source, self.boss_id as usize, scalar(&shape, "x"), held);
                (
                    stand * body / unit,
                    scalar(&shape, "y") - scalar(&shape, "size") * 0.54,
                )
            } else {
                (scalar(e, "x"), -0.5)
            };
            let distance = x * unit / body;
            let prior = self.marks.iter().rev().find(|m| {
                same(m, e) && (flag(m, "damage") || kind(m) == fx::TIDE) && kind(m) != fx::HIT
            });
            let mut start = if blade { swing } else { tick };
            let mut flight = J::UNDEFINED;
            start += match k {
                // Slipping away, he throws the cut from the end of the blade.
                fx::DASH if self.evasion.is_some_and(|e| e.start == tick) => {
                    flight = js(start + 0.03);
                    0.03 + (distance * 0.036).clamp(0.04, 0.15)
                }
                fx::DASH if dash.is_some() => {
                    motion::cut_time(distance, scalar(dash.as_ref().unwrap_throw(), "end"))
                }
                fx::SHATTER => 0.1,
                fx::STAR => 0.082,
                fx::TIDE => motion::tide_time(distance, edge),
                fx::BOLT => 0.122 + (distance * 0.015).min(0.078),
                // A riposte inside the lunge lands with the steel itself.
                fx::RIPOSTE if dash.is_none() && distance <= BLADE_REACH => BLADE_CONTACT,
                fx::REFLECT | fx::EMBER | fx::RIPOSTE => {
                    flight = js(start);
                    0.046 + (distance * 0.036).min(0.164)
                }
                // Past the sword's lunge the cut leaves the blade and has to
                // cross the gap. Damage waits for the ink to arrive.
                _ if blade && dash.is_none() && distance > BLADE_REACH => {
                    flight = js(start + BLADE_CONTACT);
                    BLADE_CONTACT + (distance * 0.026).clamp(0.05, 0.155)
                }
                _ if blade => BLADE_CONTACT + (0.052 * order).min(0.146),
                fx::EVADE
                    if !ground
                        && prior
                            .as_ref()
                            .is_some_and(|m| kind(m) == fx::DASH && scalar(m, "target") < 0.) =>
                {
                    0.06
                }
                _ => 0.,
            };
            if let Some(m) = prior
                .filter(|_| blade || matches!(k, fx::BREAK | fx::BOLT | fx::EMBER | fx::REFLECT))
            {
                start = start.max(scalar(&m, "start") + if k == fx::BREAK { 0. } else { 0.033 });
            }
            if target.abs() == 6. && start > tick {
                start = (start * FPS - 1e-8).ceil() / FPS
            }
            if blade && dash.is_none() {
                // Surviving attackers close through release. Kills hold their contact pose.
                let live = if target > 0. && target != 6. {
                    find_enemy(s, e)
                } else {
                    J::UNDEFINED
                };
                let (aim, aim_y) = if live.is_truthy() {
                    let p = self.pose(&live, stage, tick, 1., &J::UNDEFINED);
                    (
                        scalar(&p, "x") * body / unit,
                        scalar(&p, "y") - scalar(&p, "size") * 0.54,
                    )
                } else {
                    (x, y)
                };
                if impact.is_none() || aim < self.reach {
                    impact = Some(if k == fx::RIPOSTE {
                        start.min(swing + 0.1)
                    } else {
                        swing + BLADE_CONTACT
                    });
                    self.last_cut = swing;
                    self.combo = scalar(s, "combo");
                    self.reach = aim;
                    self.girth = foes::girth(target.abs() as i32, self.boss_id as usize);
                    if k == fx::FINISH && target == -6. {
                        // The last cut goes in past the guard, into the body.
                        self.girth = finish_reach(self.boss_id);
                    }
                    self.attack_y = if last { aim_y.max(-0.92) } else { aim_y };
                }
            }
            if k == fx::GATE {
                self.transition = tick
            }
            delays.push(&js(start - tick));
            let cause = if k == fx::FANG {
                js(fx::DASH as f64
                    + 0f64
                        .max(scalar(s, "foxForm"))
                        .max(scalar(previous, "foxForm")))
            } else if flag(s, "fury") && blade {
                js(fx::FURY)
            } else if k == fx::ROUT {
                self.casts
                    .iter()
                    .rev()
                    .find(|a| age(tick, a) <= 0.45)
                    .map_or(J::UNDEFINED, |c| get(&c, "kind"))
            } else {
                js(k)
            };
            let hold = target != 0.
                && start > tick
                && (target < 0.
                    || flag(e, "damage")
                    || matches!(k, fx::TIDE | fx::DASH | fx::BOLT));
            // Marks open along the edge's path, so remember which cut this was.
            let axis = match k {
                fx::DASH => -0.06,
                fx::HIT if ground => -2.5,
                fx::HIT => -2.86,
                fx::PARRY | fx::REFLECT => -0.5,
                fx::EMBER => -0.2,
                _ if !flight.is_undefined() => (y + 0.7).atan2(distance.max(0.4)),
                _ if blade => match scalar(s, "combo") as i32 {
                    2 => -0.82,
                    3 => 0.2,
                    _ => 0.62,
                },
                _ => -0.35,
            };
            let mark = copy(e);
            extend(
                &mark,
                &record!(
                    ("keeper", self.boss_id),
                    ("x", if k == fx::FOX { scalar(e, "x") } else { x }),
                    ("start", start),
                    ("y", y),
                    ("scroll", self.road.start),
                    (
                        "pose",
                        if target < 0. {
                            shape.clone()
                        } else {
                            J::UNDEFINED
                        }
                    ),
                    ("attack", get(&source, "move")),
                    ("tick", tick),
                    ("order", order),
                    ("flight", flight),
                    ("cause", cause),
                    ("held", if hold { source } else { J::UNDEFINED }),
                    ("rooted", rooted),
                    ("before", shape),
                    ("axis", axis)
                ),
            );
            self.marks.push(&mark);
        }
        if self.marks.length() > batch_start && !self.reduced && !flag(&self.preference, "matches")
        {
            call!(
                &self.impacts,
                "queue",
                self.marks.slice(batch_start, self.marks.length()),
                get(s, "outcomes")
            );
        }
        let doom = scalar(s, "doom");
        if doom > 0. {
            self.finish = Some(tick + doom / FPS + BLADE_CONTACT);
            self.evasion = None;
            self.carry = (0., tick);
        } else if self.finish.is_some_and(|t| tick > t + LINGER + 0.4) {
            self.finish = None;
        }
        let dash = self.dash(tick);
        let busy = dash.is_some() || self.spell(tick).is_some() || self.blocked(tick);
        self.prepare_step(s, previous, tick, busy, impact, swing);
        delays
    }
}

impl Scene {
    fn runner(&self, s: &J, t: f64, visual_scroll: f64) -> J {
        let Layout { body, unit, .. } = self.layout;
        let c = &self.c;
        let v = &self.v;
        let elements = &self.elements;
        let skeletal = self.skeletal;
        let reduced = self.reduced;
        let combo = self.combo;
        let attack_y = self.attack_y;
        let heavy_hit = self.heavy_hit;
        let hero_running = self.road.running;
        let stride = self.road.stride(visual_scroll);
        let stride_length = 111.0 * unit / body;
        let age = t - self.last_cut;
        let ready = self.approach.filter(|a| a.preview);
        let settling =
            scalar(s, "travel") == GATE && !items(&get(s, "enemies")).any(|e| kind(&e) == 6);
        let victory = if !reduced && settling {
            self.marks
                .iter()
                .rev()
                .find(|m| scalar(m, "target") == -6. && scalar(m, "start") <= t)
                .map_or(J::UNDEFINED, |m| js(t - scalar(&m, "start")))
        } else {
            J::UNDEFINED
        };
        let since_hit = t - self.hurt;
        let stagger = since_hit < 0.135;
        let dash = self.dash(t);
        // A cut that follows the release of a spell is swung, not only thrown.
        let magic = self.spell(t).filter(|m| {
            let since = self.last_cut - scalar(m, "start");
            !self.answering(t) && !(since > 0.16 && (0. ..0.35).contains(&(t - self.last_cut)))
        });
        let blocked = self.blocked(t);
        let beaten = scalar(s, "hp") <= 0. && since_hit >= 0.;
        let evade = self.marks.iter().rev().find(|m| {
            kind(m) == fx::EVADE && t >= scalar(m, "start") && t - scalar(m, "start") < 0.19
        });
        // A slam displaces the hero on contact, then settles into normal recovery.
        let room = (self.layout.ox / body - 0.98).clamp(0.15, 1.);
        let knock = if reduced || skeletal && since_hit > 0.7 {
            0.
        } else {
            let heavy = if t - heavy_hit < 0.55 { 0.1 } else { 0. };
            (0.04 + 0.72 * self.force + heavy).min(room)
                * ease((since_hit - 0.02) / 0.09)
                * (1. - ease((since_hit - 0.1 - 0.2 * self.force) / 0.3))
        };
        let carried = self.carry.0 * (1. - ease((t - self.carry.1) / 0.16));
        let follow = ease(age / BLADE_CONTACT) * (1.0 - ease((age - 0.1) / 0.18));
        let leap = combo == 3.0 || attack_y < -0.93;
        let busy = stagger || dash.is_some() || blocked || magic.is_some() && self.approach.is_none();
        let step = if busy {
            Step::default()
        } else {
            self.step_at(t, s)
        };
        let jump = step.lift;
        let mut x = step.x - knock;
        let mut turn = 0.0;
        let mut y = -jump;
        let sprite = |name: &str, i: f64| at(&get(&self.sprites, name), i);
        let skill = |name: &str, i: f64| {
            let cel = at(&get(&get(&self.sprites, "skills"), name), i);
            (
                get(&cel, "img"),
                scalar(&cel, "size"),
                scalar(&cel, "anchor"),
            )
        };
        let cut = |i: usize| {
            (
                sprite("cuts", i as f64),
                [0.726, 0.97, 0.808, 0.852, 0.86, 0.855][i],
                [0.59, 0.452, 0.42, 0.602, 0.42, 0.65][i],
            )
        };
        let (img, size, anchor) = if stagger {
            y = 0.;
            (sprite("steps", 3.), 0.91, 0.54)
        } else if let Some(dash) = &dash {
            let plan = self.evasion.filter(|e| e.start == scalar(dash, "start"));
            let phase = t - scalar(dash, "start");
            let cast = motion::Cast::read(dash);
            let p = motion::dash_pose(cast, phase, reduced);
            (x, y, turn) = (p.x, p.y, p.turn);
            if let Some(e) = plan {
                let (share, lift) = motion::slip((t - e.go) / e.time);
                (x, y, turn) = (mix(e.from, e.x, share), -lift, 0.);
                if e.ahead() {
                    x = mix(e.from, e.x, clamp((e.clock(phase) - motion::LAUNCH) / motion::TRAVERSE));
                }
            }
            if plan.is_none() && phase > 0.235 && phase < 0.364 {
                call!(v, "glow", x, -0.36, 0.8, GOLD);
            }
            if !skeletal && !reduced && plan.is_none() && phase > 0.055 && phase < 0.47 {
                c.save();
                for i in [4., 3., 2., 1.] {
                    let tail = motion::dash_pose(cast, phase - i * 0.014, false);
                    let (img, size, anchor) = skill("dash", tail.frame);
                    c.set_global_alpha(0.37 - i * 0.069);
                    call!(v, "draw", img, tail.x, tail.y, size, anchor);
                }
                c.restore();
            }
            skill("dash", p.frame)
        } else if blocked || magic.is_some() {
            let frame = if blocked {
                5.
            } else {
                let m = magic.as_ref().unwrap_throw();
                motion::spell_pose(scalar(m, "kind"), t - scalar(m, "start"))
            };
            if blocked { x = -0.045 }
            y = 0.;
            skill("channeling", frame)
        } else if age >= 0. && age < if leap { 0.345 } else { 0.28 } {
            cut(hero_cels::attack_frame(age, leap, combo))
        } else if settling {
            (sprite("steps", 5.), 1., 0.62)
        } else if ready.is_some() {
            let airborne = items(&get(s, "enemies"))
                .any(|e| scalar(&e, "x") < 240. && matches!(kind(&e), 5 | 3));
            if airborne || scalar(s, "combo") == 2. {
                cut(3)
            } else {
                (sprite("poses", 1.), 1., 0.56)
            }
        } else if !hero_running {
            if !reduced {
                turn = 0.026 * sin(t * 6.1)
            }
            (sprite("steps", 4.), 0.978, 0.63)
        } else if !skeletal {
            let beat = stride * 2. % 1.;
            let phase = stride * hero_cels::STRIDE_LENGTH % 1.;
            let airborne = sin(PI * clamp((beat - 0.45) / 0.55));
            y = if reduced { 0. } else { -airborne * 0.092 };
            if !reduced {
                x += if beat < 0.6 {
                    (0.5 - phase) * (stride_length / hero_cels::STRIDE_LENGTH)
                } else {
                    0.017 * airborne
                }
            }
            skill("stride", hero_cels::stride_frame(stride))
        } else {
            (J::UNDEFINED, 1., 0.65)
        };
        if !skeletal {
            self.shadow(x, 1.0, 0.0, f64::max(0.0, -y));
            draw_guard(
                c,
                v,
                x,
                y,
                t,
                scalar(s, "shield"),
                guard_strength(s, t, &self.casts, &self.marks),
                reduced,
            );
        }
        if !skeletal && !busy && !settling && follow > 0.1 {
            c.save();
            for i in steps_from(3.0, 0.0, -1.0, false) {
                c.set_global_alpha((0.35 - i * 0.09) * follow);
                call!(
                    v,
                    "draw",
                    &img,
                    x - i * 0.106,
                    y + i * jump * 0.18,
                    size,
                    anchor
                );
            }
            c.restore();
        }
        if let Some(evade) = evade {
            let a = clamp((t - scalar(&evade, "start")) / 0.19);
            c.save();
            c.set_global_alpha(0.57 * (1.0 - a));
            if !skeletal {
                call!(
                    v,
                    "draw",
                    at(&get(&self.sprites, "steps"), 4.0),
                    -0.18 * a,
                    0.0,
                    0.95,
                    0.63
                );
            }
            c.set_global_alpha(1.0 - a);
            call!(
                v,
                "ring",
                0.0,
                -0.45,
                0.29 + 0.4 * ease(a),
                AQUA,
                0.043 * (1.0 - a)
            );
            call!(
                v,
                "star",
                -0.08,
                -0.53,
                0.316 * (1.0 - a),
                "#e0fffa",
                -PI / 4.0
            );
            c.restore();
        }
        if truth(num(&at(&get(s, "ranks"), 8.0))) {
            let ex = x - 0.47;
            let ey = y - (1.02 + 0.07 * cos(t * 4.0));
            call!(v, "glow", ex, ey, 0.19, ORANGE);
            c.save();
            c.translate(ex, ey).unwrap_throw();
            c.rotate(PI).unwrap_throw();
            call!(v, "draw", at(elements, 5.0), 0.0, 0.095, 0.19);
            c.restore();
        }
        if !skeletal {
            c.save();
            c.translate(x, y - size / 2.0).unwrap_throw();
            if truth(turn) {
                c.rotate(turn).unwrap_throw();
            }
            call!(v, "draw", &img, 0.0, size / 2.0, size, anchor);
            c.restore();
        }
        if !skeletal && hero_running && !reduced {
            for j in steps_from(0.0, 6.0, 1.0, false) {
                let f = (stride * 2.0 + j * 0.16) % 1.0;
                c.set_global_alpha((1.0 - f) * 0.6);
                call!(
                    v,
                    "ellipse",
                    -0.21 - f * stride_length * 0.5,
                    -0.018 - f * 0.127,
                    0.043 + f * 0.041,
                    0.022 + f * 0.033,
                    "#f9ca83"
                );
            }
            c.set_global_alpha(1.0);
        }
        x += carried;
        if beaten {
            // One long skid from wherever the blow found him.
            // It stops with his head, a body length behind his feet, in view.
            let slide = if reduced { 0.2 } else { 0.3 + 0.35 * self.force };
            let rest = (self.carry.0 - slide).max(1.2 - self.layout.ox / body).min(self.carry.0);
            x = mix(self.carry.0, rest, ease((since_hit - FALL_HOLD) / 0.5));
            y = 0.;
        }
        // However far a dodge or a blow throws him, he stays in the picture.
        x = x.max(0.8 - self.layout.ox / body);
        self.at.set(x);
        let slip = dash.as_ref().filter(|_| !beaten && !stagger).and_then(|m| self.evasion.filter(|e| e.start == scalar(m, "start")));
        let ahead = slip.filter(Evasion::ahead).map(|e| e.clock(t - e.start));
        let slip = slip.filter(|e| !e.ahead());
        let dash_age = ahead.unwrap_or_else(|| dash.as_ref().filter(|_| slip.is_none()).map_or(-1., |m| t - scalar(m, "start")));
        // A dodge ends whatever cut it broke off; only its answer is drawn.
        let stale = self.evasion.is_some_and(|e| self.last_cut < e.strike && t < e.strike + 0.5);
        // A parry with no cut or spell of its own is still taken on the blade.
        let parried = self.marks.iter().rev().any(|m| {
            kind(&m) == fx::PARRY
                && (0. ..0.148).contains(&self::age(t, &m))
                && self.last_cut < scalar(&m, "tick")
                && !self.casts.iter().any(|a| scalar(&a, "start") >= scalar(&m, "tick") && scalar(&a, "start") <= t)
        });
        let shift = x - step.x;
        record!(
            ("x", x),
            ("y", y),
            ("evade", self.evasion.map_or(J::UNDEFINED, |e| js(t - e.strike))),
            ("slip", slip.map_or(J::UNDEFINED, |e| js(t - e.start))),
            ("slipTime", slip.map_or(0., |e| e.time)),
            ("slipWait", slip.map_or(0., |e| e.go - e.start)),
            ("slipFrom", slip.map_or(0., |e| e.from)),
            ("slipTo", self.evasion.map_or(0., |e| e.x)),
            ("fall", if beaten { js(since_hit) } else { J::UNDEFINED }),
            ("blow", self.blow),
            ("force", self.force),
            ("stride", stride),
            ("drift", self.road.drift((t * FPS - scalar(s, "tick")).clamp(0., 1.)) * unit / body),
            ("pace", stride_length / 0.94),
            ("cut", if beaten || slip.is_some() || stale { 9. } else { age }),
            // The countdown winds up the last cut, the third of the set.
            ("combo", if self.finish.is_some() && ready.is_some() { 2. } else { combo }),
            ("finish", if self.finish.is_some() { finish_style(self.boss_id) } else { 0. }),
            ("linger", self.approach.map_or(0., |a| a.linger)),
            ("reach", self.reach * unit / body),
            ("attackY", attack_y),
            (
                "windup",
                if self.finish.is_some() && ready.is_some() {
                    1.
                } else if ready.is_some() {
                    clamp((6. - scalar(s, "swing")) / 5.)
                } else {
                    0.
                }
            ),
            // The rig counts down to the predicted contact and steps
            // between the same road marks as the approach.
            (
                "draw",
                ready.map_or(J::UNDEFINED, |a| js(t - a.impact + BLADE_CONTACT))
            ),
            ("from", shift + self.approach.map_or(0., |a| a.from.x)),
            ("to", shift + self.approach.map_or(0., |a| a.to.x)),
            ("rise", self.approach.map_or(0., |a| a.to.lift.max(a.from.lift))),
            // Brace a raised guard over the last eight ticks of a tell.
            (
                "threat",
                if flag(s, "shield") {
                    items(&get(s, "enemies"))
                        .filter(|e| flag(e, "tell"))
                        .map(|e| clamp((8. - scalar(&e, "tell")) / 5.))
                        .fold(0., f64::max)
                } else {
                    0.
                }
            ),
            ("run", hero_running),
            ("settle", settling),
            ("victory", victory),
            ("stagger", since_hit),
            ("block", (blocked || parried) && !beaten && slip.is_none() && dash_age < 0.),
            ("dash", if beaten { -1. } else { dash_age }),
            ("spell", magic.as_ref().filter(|_| !beaten).map_or(0., |m| scalar(m, "kind"))),
            ("cast", magic.map_or(0., |m| t - scalar(&m, "start"))),
            ("fury", flag(s, "fury"))
        )
    }

    fn rig_frame(&self, hero: &J) -> J {
        let age = scalar(hero, "cut");
        if !flag(hero, "y") || scalar(hero, "dash") >= 0. || age <= BLADE_CONTACT || age >= 0.24 {
            return hero.clone();
        }
        let mark = self.marks.iter().find(|m| {
            !self.reduced
                && matches!(kind(m), fx::CUT | fx::FINISH)
                && flag(m, "damage")
                && !flag(m, "order")
                && scalar(m, "tick") == self.last_cut
        });
        let heavy = self.combo == 3.;
        let checked = mark.map_or(age, |m| {
            motion::finisher_time(
                age,
                scalar(&m, "start") - scalar(&m, "tick"),
                heavy,
                motion::impact_duration_js(&m, false),
            )
        });
        let flight = motion::cut_flight_time(checked, heavy);
        let scale = sin(PI * age / TOUCHDOWN) / sin(PI * flight / TOUCHDOWN);
        let out = copy(hero);
        put(&out, "y", scalar(hero, "y") * scale);
        out
    }
}

fn painted_tip(hero: &J) -> J {
    let leap = scalar(hero, "combo") == 3. || scalar(hero, "attackY") < -0.93;
    let cut = scalar(hero, "cut");
    if scalar(hero, "stagger") < 0.135
        || flag(hero, "block")
        || flag(hero, "spell")
        || scalar(hero, "dash") >= 0.
        || cut < 0.
        || cut >= if leap { TOUCHDOWN } else { 0.15 }
    {
        return J::UNDEFINED;
    }
    let x = scalar(hero, "x");
    let y = scalar(hero, "y");
    if leap {
        point(x + 0.76, y - 0.61)
    } else {
        point(
            x + 0.63,
            y - if scalar(hero, "combo") == 1. {
                0.93
            } else {
                0.05
            },
        )
    }
}

impl Scene {
    fn arc(&self, x: f64, y: f64, tx: f64, ty: f64, seed: f64, age: f64) {
        // Redraw from a second plate late in the strike. Two drawings keep
        // it alive without a flicker.
        let plate = if self.reduced || age < 0.06 { 0. } else { 17. };
        strike_fx::bolt(&self.c, (x, y), (tx, ty), seed + plate, 0.16, strike_fx::STORM);
    }

    fn strike(&self, m: &J, t: f64, unit: f64, visual_scroll: f64, tip: &J, root: &J) {
        let c = &self.c;
        let v = &self.v;
        let reduced = self.reduced;
        let cinders = &self.cinders;
        let age = t - scalar(m, "start");
        let k = scalar(m, "kind");
        let x = scalar(m, "x") * unit;
        let y = scalar(m, "y");
        if k >= fx::FURY as f64
            || k == fx::GATE as f64
            || k == fx::BANISH as f64
            || (!flag(m, "target") && k == fx::DASH as f64)
        {
            return;
        }
        let flight = scalar(m, "flight");
        if t >= flight && age < 0. {
            let f = clamp((t - scalar(m, "flight")) / (scalar(m, "start") - scalar(m, "flight")));
            let origin = self
                .casts
                .iter()
                .rev()
                .find(|a| {
                    kind(a) == fx::DASH
                        && flight - scalar(a, "start") < 0.5
                        && scalar(a, "start") <= flight
                })
                .map_or(J::UNDEFINED, |a| {
                    let phase = flight - scalar(&a, "start");
                    dash_pose(a, phase, reduced)
                });
            if blade_strike(k) && tip.is_truthy() && !flag(m, "launch") {
                // Never from a blade that trails behind his back.
                let from = copy(tip);
                put(&from, "x", scalar(tip, "x").max(self.at.get() + 0.4));
                put(m, "launch", from)
            }
            let launch = get(m, "launch");
            let sx = get(&launch, "x")
                .as_f64()
                .unwrap_or(if k == fx::EMBER as f64 {
                    -0.48
                } else {
                    if k == fx::REFLECT as f64 {
                        0.62
                    } else {
                        get(&origin, "x").as_f64().unwrap_or(0.32)
                    }
                });
            let sy = get(&launch, "y")
                .as_f64()
                .unwrap_or(if k == fx::EMBER as f64 {
                    -1.04
                } else {
                    if origin.is_truthy() {
                        scalar(&origin, "y") - 0.46
                    } else {
                        -0.47
                    }
                });
            let dye = match k as i32 {
                _ if scalar(m, "cause") as i32 == fx::FURY => strike_fx::BLOOD,
                fx::RIPOSTE | fx::EMBER => strike_fx::GOLD,
                _ => strike_fx::STEEL,
            };
            let size = 0.36 + 0.2 * strike_fx::force(m).power;
            // A body already at the sword needs no flight. The crescent is
            // there. Any gap gets a cut that touches on the last drawing.
            let gap = (x - sx).hypot(y - sy);
            if matches!(k as i32, fx::REFLECT | fx::EMBER | fx::RIPOSTE) {
                // Answers no sword stroke threw fly as darts, not crescents.
                let dye = if k == fx::REFLECT as f64 { strike_fx::JADE } else { dye };
                strike_fx::returned(c, (sx, sy), (x, y), f * 1.1, 1., dye);
            } else if gap > 1.1 && x > sx {
                // A body he has already dashed past was cut by the sword itself.
                let size = size * clamp(0.45 + 0.4 * gap);
                strike_fx::flying_cut(c, (sx, sy), (x, y), f * 1.18, size, dye);
                put(m, "thrown", true);
            }
        }
        if age < 0.0 {
            return;
        }
        let incoming = k == fx::HIT as f64 || k == fx::EVADE as f64;
        // The fire breaks on his guard and dies in front of him.
        if incoming
            && scalar(m, "attack") == attack::WAVE as f64
            && scalar(m, "keeper") != 4.
            && age < 0.3
        {
            let clock = if reduced { 0. } else { t };
            strike_fx::blaze(c, 0.4 + 0.25 * ease(age / 0.3), 0.6, clock, 0.25 + 0.75 * age / 0.3, scalar(m, "keeper") as i32);
        }
        let lord = combat_fx::lord_contact(m);
        if incoming && age < 0.29 && ground_strike(scalar(m, "attack")) {
            let f = age / 0.29;
            let source_x = get(m, "slamX").as_f64().unwrap_or(
                0.19f64.max(x - get(&get(m, "before"), "size").as_f64().unwrap_or(1.) * 0.69),
            );
            let source_y = crate::number(&get(m, "slam"), "y");
            let hue = if k == fx::EVADE as f64 {
                AQUA
            } else {
                if flag(m, "damage") {
                    ORANGE
                } else {
                    JADE
                }
            };
            // The entire fault opens under the hero on the damage frame. Only
            // the ejected sparks and dust travel after the club hits the road.
            let ground = f64::max(-0.06, f64::min(0.04, source_y));
            let intensity = combat_fx::contact_fade(age);
            c.save();
            c.translate((scalar(m, "scroll") - visual_scroll) * unit, 0.0)
                .unwrap_throw();
            c.set_global_alpha((1.0 - f) * (if reduced { 0.28 } else { 0.54 }));
            call!(v, "glow", source_x, ground, 0.33 + 0.21 * intensity, hue);
            if !reduced && f < 0.42 {
                let spread = 0.08 + 0.25 * ease(f * 2.4);
                for i in steps_from(0.0, 5.0, 1.0, false) {
                    let dx = spread * sin(i * 12.13 + 3.1);
                    call!(
                        v,
                        "filament",
                        source_x,
                        ground,
                        source_x + dx,
                        ground - 0.13 - 0.058 * cos(i * 8.0),
                        dx * 0.26,
                        0.014,
                        "#ffce83"
                    );
                }
            }
            call!(v, "glow", 0.0, -0.016, 0.21 + 0.12 * intensity, hue);
            call!(v, "footDust", source_x, ground, f, true);
            call!(v, "footDust", 0.0, 0.0, f, false);
            c.restore();
        }
        if k == fx::HIT as f64 && !flag(m, "damage") {
            let f = clamp(age / 0.302);
            if f < 1.0 {
                c.save();
                c.translate(scalar(root, "x"), scalar(root, "y"))
                    .unwrap_throw();
                c.set_global_alpha(0.32 * combat_fx::ember_envelope(age));
                call!(
                    v,
                    "ring",
                    0.0,
                    -0.48,
                    0.63,
                    JADE,
                    0.092 * (1.0 - f),
                    -0.96,
                    1.92
                );
                call!(
                    v,
                    "ring",
                    0.0,
                    -0.48,
                    0.65 + 0.21 * ease(f),
                    "#93dcc9",
                    0.03,
                    -0.51,
                    1.02
                );
                c.restore();
                call!(
                    v,
                    "burst",
                    m,
                    t,
                    scalar(root, "x") + 0.62,
                    scalar(root, "y") - 0.5
                );
            }
            return;
        }
        if k == fx::EVADE as f64 {
            return;
        }
        let cinder_duration = if lord {
            combat_fx::EMBER_DURATION
        } else {
            0.18
        };
        if incoming
            && age < cinder_duration
            && (scalar(m, "attack") == attack::POUNCE as f64
                || scalar(m, "attack") == attack::SLASH as f64
                || scalar(m, "attack") == attack::RUSH as f64
                || scalar(m, "attack") == attack::FEINT as f64
                || scalar(m, "attack") == attack::HOWL as f64)
        {
            let f = age / cinder_duration;
            c.save();
            c.translate(0.21, -0.566).unwrap_throw();
            c.rotate(if scalar(m, "attack") == attack::POUNCE as f64 {
                -0.62
            } else {
                0.57
            })
            .unwrap_throw();
            c.set_global_alpha(if lord {
                0.32 * combat_fx::ember_envelope(age)
            } else {
                clamp(1.0 - f)
            });
            call!(v, "draw", at(cinders, 3.0), -0.12 * f, 0.15, 0.31);
            c.restore();
        } else {
            if k == fx::BOLT as f64 && age < combat_fx::CONTACT_DURATION {
                c.save();
                c.set_global_alpha(combat_fx::cold_contact(age) / combat_fx::COLD_PEAK);
                self.arc(
                    x + 0.56 * sin(scalar(m, "id") * 41.3),
                    y - 3.7,
                    x,
                    y,
                    scalar(m, "id"),
                    age,
                );
                c.translate(x, y).unwrap_throw();
                c.rotate(1.57 * sin(scalar(m, "id") * 2.73) + age * 2.0)
                    .unwrap_throw();
                let flare = (if scalar(m, "target") == -6.0 {
                    0.46
                } else {
                    0.36
                }) * (0.4 + 0.6 * ease(age * 18.0));
                for j in 0..if flag(m, "yields") { 0 } else { 5 } {
                    let a = j as f64 * TAU / 5. + 0.5 * sin(j as f64 * 7.3);
                    let r = flare * (0.55 + 0.4 * strike_fx::hash(scalar(m, "id"), j as f64));
                    let to = (r * cos(a), r * sin(a));
                    strike_fx::bolt(c, (0., 0.), to, j as f64, 0.1, strike_fx::STORM);
                }
                c.restore();
            } else {
                if k == fx::TIDE as f64 && age < 0.175 {
                    let surge = ease(age / 0.175);
                    c.save();
                    c.set_global_alpha(0.35 * (1.0 - surge));
                    call!(
                        v,
                        "filament",
                        x - 0.23,
                        y + 0.13,
                        x + 0.17,
                        y - 0.3 - surge * 0.18,
                        0.23,
                        0.053,
                        "#88c9bd"
                    );
                    call!(v, "star", x, y, 0.14, "#98d4c6", -0.91);
                    c.restore();
                }
            }
        }
        if k != fx::BLOOM as f64 {
            call!(
                v,
                "burst",
                m,
                t,
                if incoming { 0.0 } else { x },
                if incoming { -0.53 } else { y }
            );
        }
    }
}

impl Scene {
    fn collect_chip(&self, m: &J) {
        let damage = scalar(m, "damage");
        let incoming = kind(m) == fx::HIT;
        if !get(m, "chipTotal").is_undefined()
            || damage <= 0.
            || damage > 12.
            || scalar(m, "target") <= 0.
            || kind(m) == fx::REFLECT
            || incoming && ground_strike(scalar(m, "attack"))
        {
            return;
        }
        let previous = self.marks.iter().rev().find(|other| {
            flag(other, "chipTotal")
                && (scalar(m, "start") - scalar(other, "start")).abs() <= 0.28
                && if incoming {
                    kind(other) == fx::HIT
                } else {
                    kind(other) != fx::HIT && same(other, m)
                }
        });
        put(
            m,
            "chipTotal",
            damage + previous.as_ref().map_or(0., |p| scalar(p, "chipTotal")),
        );
        if let Some(p) = previous {
            put(&p, "chipTotal", 0.)
        }
    }

    /// Blows that reach one body together share one number. Returns their
    /// sum, whether any was heavy, and when the last one landed. None for a
    /// mark whose number another one already carries.
    fn tally(&self, m: &J, t: f64) -> Option<(f64, bool, f64)> {
        let counts = |a: &J| {
            same(a, m)
                && flag(a, "damage")
                && !matches!(kind(a), fx::HIT | fx::BLOOM)
                && scalar(a, "start") <= t
        };
        let mut hits: Vec<J> = self.marks.iter().filter(counts).collect();
        hits.sort_by(|a, b| scalar(a, "start").total_cmp(&scalar(b, "start")));
        let mut lead = hits.first()?.clone();
        let mut sum = (0., false, 0.);
        for a in hits {
            if scalar(&a, "start") - scalar(&lead, "start") > 0.3 {
                if &lead == m {
                    break;
                }
                lead = a.clone();
                sum = (0., false, 0.);
            }
            let d = scalar(&a, "damage");
            sum = (sum.0 + d.abs(), sum.1 || d < 0., scalar(&a, "start"));
        }
        (&lead == m).then_some(sum)
    }
    fn label(
        &self,
        m: &J,
        t: f64,
        visual_scroll: f64,
        unit: f64,
        world: &J,
        hud_bottom: f64,
        occupied: &mut Vec<LabelBox>,
        defenses: &mut Vec<f64>,
        hero_x: f64,
    ) {
        let c = &self.c;
        let v = &self.v;
        let reduced = self.reduced;
        let Layout {
            w, min_label_size, ..
        } = self.layout;
        let k = scalar(m, "kind");
        let age = age(t, m);
        let total = get(m, "chipTotal").as_f64();
        let chip = total.is_some();
        let life = 0.5;
        let target = scalar(m, "target");
        let damage = scalar(m, "damage");
        let tick = scalar(m, "tick");
        let shared = damage != 0. && k != fx::HIT as f64 && kind(m) != fx::BLOOM;
        if age < 0.
            || !shared && (age >= life || total == Some(0.))
            || kind(m) == fx::FOX
            || target == -6.
        {
            return;
        }
        let points = total.unwrap_or(damage.abs());
        if target == 6.
            && points == 1.
            && self
                .marks
                .iter()
                .any(|a| same(&a, m) && scalar(&a, "tick") == tick && kind(&a) == fx::BREAK)
        {
            return;
        }
        let incoming = k == fx::HIT as f64 || k == fx::EVADE as f64;
        let text = if k == fx::PARRY as f64 {
            // Only steel on steel is a parry. Roots and ice have no blade.
            match scalar(m, "attack") as i32 {
                attack::ROOTS => "CUT",
                attack::BLIZZARD => "SHATTER",
                _ => "PARRY",
            }
        } else {
            if k == fx::EVADE as f64 {
                "DODGE"
            } else {
                if incoming && !flag(m, "damage") {
                    "BLOCK"
                } else {
                    if k == fx::BLOOM as f64 && !flag(m, "damage") {
                        "GUARD"
                    } else {
                        ""
                    }
                }
            }
        };
        if text.is_empty() && !flag(m, "damage") {
            return;
        }
        let mut count = 1;
        if damage == 0. && (incoming || kind(m) == fx::PARRY) {
            let key = tick * 32. + k;
            if defenses.contains(&key) {
                return;
            }
            defenses.push(key);
            count += self
                .marks
                .iter()
                .filter(|a| {
                    a != m
                        && scalar(a, "tick") == tick
                        && kind(a) == kind(m)
                        && !flag(a, "damage")
                        && scalar(a, "start") <= t
                })
                .count();
        }
        let (points, crit, last) = match text.is_empty() && !incoming && kind(m) != fx::BLOOM {
            true => match self.tally(m, t) {
                Some(sum) => sum,
                None => return,
            },
            false => (points, damage < 0., scalar(m, "start")),
        };
        let age = t - last;
        let value = if count > 1 {
            format!("{text} ×{count}")
        } else if !text.is_empty() {
            text.into()
        } else {
            let prefix = if incoming {
                "−"
            } else if kind(m) == fx::BLOOM {
                "+"
            } else {
                ""
            };
            format!("{prefix}{points}{}", if crit { "!" } else { "" })
        };
        let color = if crit {
            "#ffc328"
        } else {
            if k == fx::HIT as f64 && !flag(m, "damage") {
                JADE
            } else {
                if k == fx::PARRY as f64 || k == fx::EVADE as f64 {
                    "#57efff"
                } else {
                    if incoming {
                        "#ff7757"
                    } else {
                        if k == fx::BLOOM as f64 || k == fx::REFLECT as f64 {
                            "#62ffb9"
                        } else {
                            "#fff7dd"
                        }
                    }
                }
            }
        };
        let size = f64::max(
            min_label_size,
            (if crit {
                0.23
            } else {
                if !text.is_empty() {
                    0.139
                } else {
                    0.15 + 0.03 * clamp((points - 30.) / 120.)
                }
            }) * (1.0
                + if reduced { 0. } else { if crit { 0.55 } else { 0.3 } }
                    * (1. - ease(age / 0.085))),
        );
        // Ride with the body. A corpse stays on its stone as the road moves.
        let drift = visual_scroll - scalar(m, "scroll");
        // The pop of the first frames must not change the layout.
        let shown = size;
        let size = if text.is_empty() {
            f64::max(min_label_size, if crit { 0.23 } else { 0.15 + 0.03 * clamp((points - 30.) / 120.) })
        } else {
            size
        };
        let tag = get(m, "tagX").as_f64();
        let hero = incoming || !flag(m, "target") || k == fx::PARRY as f64;
        let half = (value.chars().count() as f64 * size * 0.34 + 0.024) * if crit { 1.35 } else { 1. };
        let left = -scalar(world, "e") / scalar(world, "a") + half;
        let right = (w - scalar(world, "e")) / scalar(world, "a") - half;
        let ceiling = hud_bottom + size;
        let top = if hero {
            -1.0
        } else {
            get(m, "tagY").as_f64().unwrap_or_else(|| {
                scalar(m, "y") - get(&get(m, "before"), "size").as_f64().unwrap_or(1.0) * 0.2
            }) + 0.06
        };
        let climb = if reduced { 0. } else if chip { 0.09 } else { 0.15 };
        // Numbers take their final place at once and climb into it, so two of
        // them never meet on the way.
        if age >= life {
            return;
        }
        let below = if text.is_empty() { climb * (1. - ease(age / 0.3)) } else { 0. };
        let lift = if text.is_empty() { climb } else { climb * ease(age / 0.3) };
        // A leaping keeper can reach the HUD. Ease the number to the opposite
        // side of the diamond so the ceiling doesn't pin it over the face.
        let offset = f64::min(0.55, 2.0 * f64::max(0.0, ceiling - top + 0.16));
        let anchor = call!(
            v,
            "calloutAnchor",
            if hero {
                hero_x
            } else {
                tag.unwrap_or((scalar(m, "x") - drift) * unit) + offset
            },
            top - (if k == fx::BLOOM as f64 { 0.4 } else if hero { 0.12 } else { 0.03 }) - lift,
            if hero { "hero" } else { "foe" }
        );
        let center = f64::max(left, f64::min(right, scalar(&anchor, "x")));
        let mut x = center;
        let mut y = f64::max(ceiling, scalar(&anchor, "y"));
        // A number is laid out once. After that it only rises and rides the
        // road, so a falling body or a new neighbour cannot shake it.
        let road = visual_scroll * unit;
        let kept = (get(m, "laidX").as_f64(), get(m, "laidY").as_f64());
        let settled = text.is_empty() && kept.0.is_some();
        // Step beside a warning before trying one higher row.
        let overlaps = |x: f64, y: f64| {
            occupied.iter().find(|b| {
                (b.x - x).abs() < b.half + half && (b.y - y).abs() < (b.size + size) * 0.61
            })
        };
        if let (true, (Some(lx), Some(ly))) = (settled, kept) {
            x = f64::max(left, f64::min(right, lx - road));
            y = ly;
        } else if let Some(obstacle) = overlaps(x, y) {
            let gap = obstacle.half + half + 0.02;
            let side = if center < obstacle.x { -gap } else { gap };
            x = obstacle.x + side;
            if x < left || x > right || overlaps(x, y).is_some() {
                x = obstacle.x - side
            }
            if x < left || x > right || overlaps(x, y).is_some() {
                x = center;
                y -= size * 1.35;
                for _ in 0..2 {
                    if overlaps(x, y).is_some() {
                        y -= size * 1.35;
                    }
                }
                if y < ceiling || overlaps(x, y).is_some() {
                    // Numbers can give way. The verdict on a strike cannot.
                    if text.is_empty() {
                        return;
                    }
                    y = f64::max(ceiling, scalar(&anchor, "y"));
                }
            }
        }
        if text.is_empty() && !settled {
            put(m, "laidX", x + road);
            put(m, "laidY", y);
        }
        occupied.push(LabelBox { x, y, half, size });
        let size = shown;
        c.save();
        c.translate(x, y + below).unwrap_throw();
        // Keep a generous nominal font size for engines that round subpixel text.
        c.scale(0.01, 0.01).unwrap_throw();
        c.set_text_align("center");
        c.set_font(&format!("italic 900 {}px Barlow,sans-serif", size * 100.));
        let alpha = clamp((life - age) / 0.13);
        c.set_global_alpha(alpha);
        if crit {
            // A loaded brush dragged once behind the figure.
            let r = half * 74.;
            c.rotate(-0.09).unwrap_throw();
            strike_fx::stroke(c, (-1.25 * r, 5.), (1.35 * r, -3.), size * 66., 0.4, "#a51424");
            strike_fx::stroke(c, (-0.9 * r, 10.), (1.6 * r, 5.), size * 16., 0.6, "#2a0615");
        }
        c.set_line_width(size * 19.0);
        c.set_text_baseline("middle");
        c.set_line_join("round");
        c.set_stroke_style_str("#191626");
        c.stroke_text(&value, 0.0, 0.0).unwrap_throw();
        c.set_fill_style_str(color);
        c.fill_text(&value, 0.0, 0.0).unwrap_throw();
        c.restore();
    }

    fn health_bar(&self, e: &J, p: &J, occupied: &mut Vec<LabelBox>) {
        if kind(e) == 6
            || scalar(e, "hp") == scalar(e, "maxHp")
            || flag(e, "tell")
            || flag(e, "stun")
            || flag(e, "leader")
        {
            return;
        }
        let c = &self.c;
        let track = if scalar(p, "sprite") >= 3.0 {
            0.58
        } else {
            0.45
        };
        let y = scalar(p, "y") - scalar(p, "size") - 0.071;
        let x = scalar(p, "x");
        if occupied
            .iter()
            .any(|b| (b.x - x).abs() < b.half + track / 2. && (b.y - y).abs() < b.size + 0.08)
        {
            return;
        }
        occupied.push(LabelBox {
            x,
            y,
            half: track / 2.,
            size: 0.074,
        });
        let left = scalar(p, "x") - track / 2.0;
        let h = 0.064;
        let pad = 0.011;
        let fill_w = f64::max(
            0.0,
            ((track - pad * 2.0) * scalar(e, "hp")) / scalar(e, "maxHp"),
        );
        // Soft dark drop shadow beneath forged bar
        c.set_fill_style_str("rgba(8, 5, 10, 0.68)");
        c.fill_rect(left - 0.014, y + 0.012, track + 0.028, h + 0.012);
        // Outer oxidized antique-bronze bevel plate
        c.set_fill_style_str("#7a5832");
        c.fill_rect(left - 0.012, y - 0.01, track + 0.024, h + 0.02);
        c.set_fill_style_str("#c89d60");
        c.fill_rect(left - 0.012, y - 0.01, track + 0.024, 0.011);
        // Recessed obsidian trough
        c.set_fill_style_str("#141018");
        c.fill_rect(left, y, track, h);
        // Forged crimson (or soaked aqua) health fill with top sheen
        if fill_w > 0.002 {
            c.set_fill_style_str(if flag(e, "soaked") {
                "#1c9bc4"
            } else {
                "#9c1b22"
            });
            c.fill_rect(left + pad, y + pad, fill_w, h - pad * 2.0);
            c.set_fill_style_str(if flag(e, "soaked") { AQUA } else { "#ea4b33" });
            c.fill_rect(left + pad, y + pad, fill_w, (h - pad * 2.0) * 0.55);
            c.set_fill_style_str("rgba(255, 240, 214, 0.45)");
            c.fill_rect(left + pad, y + pad, fill_w, 0.009);
        }
        // Bronze end-cap rivets
        c.set_fill_style_str("#dfbc82");
        c.fill_rect(left - 0.008, y + h * 0.5 - 0.008, 0.014, 0.016);
        c.fill_rect(left + track - 0.006, y + h * 0.5 - 0.008, 0.014, 0.016);
    }
}

impl Scene {
    /// A keeper crosses the road, it never skips along it. Whatever moves the
    /// pose, the body covers at most this much ground between two drawings.
    fn stride(&self, e: &J, p: J, t: f64) -> J {
        if kind(e) != 6 {
            return p;
        }
        let (id, was, at) = self.strode.get();
        let x = scalar(&p, "x");
        let gap = t - at;
        // Hero heights a second. A committed lunge is the fastest.
        let pace = if flag(e, "tell") && scalar(e, "tell") < 12. {
            21.
        } else {
            10.
        };
        let next = if id == scalar(e, "id") && (0. ..0.25).contains(&gap) {
            was + (x - was).clamp(-pace * gap, pace * gap)
        } else {
            x
        };
        self.strode.set((scalar(e, "id"), next, t));
        if next == x {
            return p;
        }
        let p = copy(&p);
        put(&p, "x", next);
        p
    }

    fn actors(&self, s: &J, t: f64, fraction: f64, motion_fraction: f64) -> Vec<Actor> {
        let Layout {
            unit, w, ox, body, ..
        } = self.layout;
        let mut visible: Vec<_> = items(&get(s, "enemies"))
            .filter(|e| scalar(e, "x") * unit < w - ox + body)
            .collect();
        visible.sort_by(|a, b| scalar(b, "x").total_cmp(&scalar(a, "x")));
        visible
            .into_iter()
            .map(|e| {
                let held = self
                    .marks
                    .iter()
                    .find(|m| same(m, &e) && flag(m, "held") && scalar(m, "start") > t);
                if let Some(m) = held.filter(|m| {
                    flag(m, "rooted")
                        && flag(m, "before")
                        && !flag(&e, "leader")
                        && !flag(&e, "tell")
                }) {
                    let prev = get(&m, "held");
                    let held = copy(&prev);
                    put(&held, "tell", 0);
                    put(&held, "shot", -1);
                    return Actor {
                        p: self.stride(&e, get(&m, "before"), t),
                        e: held,
                        prev,
                    };
                }
                let prev = find_enemy(&self.previous, &e);
                let p = self.pose(
                    &e,
                    scalar(s, "stage"),
                    t - (fraction - motion_fraction) / FPS,
                    motion_fraction,
                    &prev,
                );
                if kind(&e) == 6 {
                    put(&p, "keeper", self.boss_id)
                }
                let p = self.stride(&e, p, t);
                Actor { e, p, prev }
            })
            .collect()
    }

    fn camera(&self, s: &J, t: f64, actors: &[Actor]) {
        let Layout {
            w,
            body,
            ox,
            portrait,
            floor,
            ..
        } = self.layout;
        let shot = stage_camera::camera_move(
            t,
            scalar(s, "travel"),
            &self.marks,
            &self.casts,
            portrait,
            self.reduced,
        );
        // Move in on the victor once the keeper has gone to ash.
        let won = t - self.victory.get();
        if !self.reduced && (0.0..3.4).contains(&won) {
            let hold = foes::smooth((won - 0.7) / 0.7) * foes::smooth((3.4 - won) / 0.9);
            put(&shot, "zoom", scalar(&shot, "zoom") + if portrait { 0.05 } else { 0.13 } * hold);
        }
        // Two footfalls and a landing announce the keeper.
        if !self.reduced {
            let (at, _) = self.arrival.get();
            let land = t - at - 0.3;
            let step = self.footfall(s).map_or(0., |(_, p)| 0.35 * (1. - p).powi(3));
            let thud = if (0.0..0.4).contains(&land) { (1. - land / 0.4).powi(3) } else { 0. };
            put(&shot, "drop", scalar(&shot, "drop") + 0.011 * step.max(thud));
        }
        let mut right = 0.704f64;
        let mut apex = 0f64;
        // The keeper as it was really drawn, weapon and wings and all.
        let extent = if self.skeletal { call!(&self.models, "extent") } else { J::UNDEFINED };
        if extent.is_truthy() {
            // One steady frame for the whole duel. Chasing each swing made the
            // picture lurch and still lost the tip of it.
            right = 0.978;
            apex = scalar(&extent, "top").max(2.55);
        }
        for Actor { e, p, .. } in actors {
            let boss = kind(e) == 6;
            // Hold warnings, keepers and anyone being cut inside the frame.
            let struck = self.marks.iter().any(|m| {
                same(&m, e) && flag(&m, "damage") && (0.0..0.4).contains(&(t - scalar(&m, "start")))
            });
            if !flag(e, "tell") && !boss && !struck {
                continue;
            }
            let size = scalar(p, "size");
            let half = if boss { 0.5 * size } else { 0.3 * size.max(0.8) };
            right = right.max(0.978f64.min((ox + body * (scalar(p, "x") + half)) / w));
            // A leap carries the weapon above the head.
            if boss && scalar(p, "y") < -0.12 {
                apex = apex.max(size * 1.3 - scalar(p, "y"));
            }
        }
        let apex = self.headroom.follow(t, apex, if (0.0..4.).contains(&won) { 2.6 } else { 0.12 });
        put(&shot, "headroom", scalar(&shot, "headroom").max(apex));

        for m in self.marks.iter() {
            if !extent.is_truthy() && scalar(&m, "target") == -6. && flag(&m, "pose") {
                right = right.max((ox + body * (scalar(&get(&m, "pose"), "x") + 0.58)) / w);
            }
        }
        let right = self.lens.follow(t, right, 2.6);
        let lens = stage_camera::framing(&shot, ox / w, right, floor, body);
        self.c.save();
        self.c
            .translate(scalar(&lens, "shift") * w, scalar(&lens, "lift"))
            .unwrap_throw();
        self.c
            .scale(scalar(&lens, "zoom"), scalar(&lens, "zoom"))
            .unwrap_throw();
    }

    // The paint clock outlives the marks, which retire after a second.
    fn watch(&self, t: f64, actors: &[Actor]) {
        if t < self.arrival.get().0 || t < self.victory.get() {
            self.arrival.set((-9., 0.));
            self.victory.set(-9.);
        }
        // The last seal turns the fight. The break has to land first.
        let raging = actors
            .iter()
            .any(|a| kind(&a.e) == 6 && scalar(&a.e, "hp") * 3. <= scalar(&a.e, "maxHp"));
        if !raging && self.calm.get().is_infinite() {
            self.calm.set(t);
        }
        if t < self.rage.get() - 1. || t > self.calm.get() + 0.6 {
            self.rage.set(-9.);
        }
        if raging && (self.rage.get() < 0. || self.calm.get().is_finite()) {
            self.calm.set(f64::INFINITY);
            let lands = self
                .marks
                .iter()
                .filter(|m| kind(m) == fx::BREAK)
                .map(|m| scalar(&m, "start"));
            self.rage.set(lands.fold(t, f64::max));
        }
        if let Some(a) = actors.iter().find(|a| kind(&a.e) == 6) {
            let id = scalar(&a.e, "id");
            if self.arrival.get().1 != id {
                self.arrival.set((t, id));
            }
        }
        for m in self.marks.iter() {
            if scalar(&m, "target") == -6. && flag(&m, "pose") && t >= scalar(&m, "start") {
                self.victory.set(scalar(&m, "start"));
            }
        }
    }

    /// Distance to the gate marks the keeper's steps before it is in view.
    fn footfall(&self, s: &J) -> Option<(f64, f64)> {
        let left = GATE - scalar(s, "travel");
        [150., 90., 34.]
            .iter()
            .enumerate()
            .map(|(i, at)| (i as f64, (at - left) / 48.))
            .find(|(_, p)| (0.0..1.).contains(p))
    }

    /// Dusk falls over the last seal, and the keeper burns through it.
    fn dusk(&self, t: f64, actors: &[Actor]) {
        let rage = self.rage.get();
        if rage < 0. || t < rage {
            return;
        }
        let Layout { w, h, ox, floor, body, .. } = self.layout;
        let deep =
            foes::smooth((t - rage) / 0.5) * (1. - foes::smooth((t - self.calm.get()) / 0.6));
        // The dark gathers at the edges. The keeper stands in the open light.
        let at = actors.iter().find(|a| kind(&a.e) == 6).map_or((0.7 * w, floor - body), |a| {
            let x = get(&a.p, "drawn").as_f64().unwrap_or(scalar(&a.p, "x"));
            (ox + body * x, floor + body * (scalar(&a.p, "y") - 0.6 * scalar(&a.p, "size")))
        });
        let shade = self.c.create_radial_gradient(at.0, at.1, 0.9 * body, at.0, at.1, 5.2 * body).unwrap_throw();
        shade.add_color_stop(0., "#1c071400").unwrap_throw();
        shade.add_color_stop(0.45, "#1c071470").unwrap_throw();
        shade.add_color_stop(1., "#1c0714").unwrap_throw();
        self.c.set_global_alpha(0.4 * deep);
        self.c.set_fill_style_canvas_gradient(&shade);
        self.c.fill_rect(-0.2 * w, -0.2 * h, 1.4 * w, 1.4 * h);
        self.c.set_global_alpha(1.);
    }

    /// The broken seals of an enraged keeper turn behind its shoulders.
    fn fervor(&self, t: f64, actors: &[Actor]) {
        let rage = self.rage.get();
        if rage < 0. || t < rage {
            return;
        }
        let Some(a) = actors.iter().find(|a| kind(&a.e) == 6) else {
            return;
        };
        let x = get(&a.p, "drawn").as_f64().unwrap_or(scalar(&a.p, "x"));
        let (y, size) = (scalar(&a.p, "y"), scalar(&a.p, "size"));
        let crown = get(&a.p, "crown");
        let head = if crown.is_truthy() { (scalar(&crown, "x"), scalar(&crown, "y")) } else { (x, y - size * 0.8) };
        let c = &self.c;
        let drawn = if self.reduced {
            1.
        } else {
            ease((t - rage) / 0.45)
        };
        strike_fx::seal(
            c,
            // A halo behind the head and shoulders. It leaves the arms, the
            // weapon and the road clear.
            head,
            size * 0.4,
            drawn,
            // It burns in with the broken seal, then stays as an ember.
            0.62 - 0.3 * foes::smooth((t - rage - 0.6) / 0.8),
            strike_fx::EMBER,
        );
        if self.reduced {
            return;
        }
        // Sparks climb off the body for as long as the seal holds.
        for i in 0..12 {
            let q = i as f64;
            let life = (t * (0.7 + 0.4 * strike_fx::hash(q, 1.)) + strike_fx::hash(q, 2.)).fract();
            let side = (strike_fx::hash(q, 3.) - 0.5) * size * 1.1;
            let at = (
                x + side + 0.05 * (t * 3. + q).sin(),
                y - size * (0.1 + 1.15 * life),
            );
            let long = 0.05 + 0.05 * strike_fx::hash(q, 4.);
            c.set_global_alpha(drawn * (1. - life));
            strike_fx::stroke(
                c,
                at,
                (at.0 + 0.01, at.1 - long),
                0.016,
                0.4,
                if i % 3 == 0 { "#ffd56a" } else { "#ff6a2a" },
            );
        }
        c.set_global_alpha(1.);
    }

    /// Entrance and victory, printed behind the fighters.
    fn ceremony(&self, s: &J, t: f64, actors: &[Actor]) {
        let c = &self.c;
        let Layout { w, ox, body, .. } = self.layout;
        let edge = (w - ox) / body;
        c.save();
        if let Some((i, p)) = self.footfall(s) {
            if actors.is_empty() {
                call!(&self.v, "footDust", edge - 0.75 + 0.18 * i, 0.02, p, true);
            }
        }
        let since = t - self.arrival.get().0;
        if (0.0..0.8).contains(&since) {
            if let Some(a) = actors.iter().find(|a| kind(&a.e) == 6) {
                let (x, y, size) = (scalar(&a.p, "x"), scalar(&a.p, "y"), scalar(&a.p, "size"));
                // The streaks are gone before the first warning can be read.
                let warned = if flag(&a.e, "tell") { (scalar(&a.e, "windup") - scalar(&a.e, "tell")) / FPS } else { 0. };
                let dry = foes::smooth((0.6 - since) / 0.24) * (1. - foes::smooth(warned / 0.1));
                let reach = ease(since / 0.32);
                c.set_global_alpha(dry * if self.reduced { 0.4 } else { 0.92 });
                for i in 0..3 {
                    let q = i as f64;
                    let at = y - size * (0.24 + 0.3 * q);
                    let start = edge + 0.6;
                    let long = 1.7 + 0.9 * f64::sin(q * 5.1 + 1.);
                    let tip = start + (x - 0.55 * long - start) * reach;
                    let wide = 0.09 + 0.05 * f64::sin(q * 3.7);
                    let slant = 0.2 + 0.06 * f64::cos(q * 2.3);
                    strike_fx::stroke(c, (start, at - slant), (tip, at + slant), wide, 0.38, "#1a0d1c");
                    if i % 2 == 0 {
                        strike_fx::stroke(c, (start, at - slant), (tip + 0.35, at), wide * 0.42, 0.42, "#b3162c");
                    }
                }
                c.set_global_alpha(1.);
                if (0.3..0.72).contains(&since) {
                    call!(&self.v, "footDust", x - 0.25, y, (since - 0.3) / 0.42, true);
                }
            }
        }
        let won = t - self.victory.get();
        if (0.75..3.4).contains(&won) {
            let fade = foes::smooth((3.4 - won) / 0.7);
            if !self.reduced {
                c.set_global_alpha(fade * foes::smooth((won - 0.75) / 0.4));
                strike_fx::leaves(c, won * 2.4, 16, edge, 2.3, 0.055, self.boss_id as i32);
            }
        }
        c.restore();
    }

///  Hits that share a body within a fifth of a second share one effect.
    /// The strongest plays in full. The rest keep a small cut.
    fn elect(&self, t: f64) {
        let live = |m: &J| {
            scalar(m, "target") != 0. && !matches!(kind(m), fx::HIT | fx::EVADE) && (0. ..0.45).contains(&age(t, m))
        };
        let marks: Vec<J> = self.marks.iter().filter(live).collect();
        for (i, m) in marks.iter().enumerate() {
            let keeper = scalar(m, "target").abs() == 6.;
            let beaten = marks.iter().enumerate().any(|(j, o)| {
                let one_body = scalar(o, "id") == scalar(m, "id") || keeper && scalar(o, "target").abs() == 6.;
                let gap = scalar(o, "start") - scalar(m, "start");
                let lead = strike_fx::rank(o) - strike_fx::rank(m);
                i != j && one_body && gap.abs() < 0.2 && !flag(o, "yields") && (lead > 0. || lead == 0. && j < i)
            });
            if beaten {
                put(m, "yields", true);
            }
        }
    }

    fn track_hits(&self, actors: &[Actor], t: f64, visual_scroll: f64, ratio: f64) {
        for m in self.marks.iter() {
            if scalar(&m, "start") <= t {
                self.collect_chip(&m)
            }
            if let Some(x) = get(&m, "slamX").as_f64() {
                put(
                    &get(&m, "slam"),
                    "x",
                    x + (scalar(&m, "scroll") - visual_scroll) * ratio,
                )
            }
            let target = scalar(&m, "target");
            if target <= 0.
                || age(t, &m) > 0.55
                || matches!(kind(&m), fx::HIT | fx::EVADE)
            {
                continue;
            }
            if let Some(Actor { p, .. }) = actors.iter().find(|a| same(&a.e, &m)) {
                // The rig carries a keeper off its mark. Follow the body.
                let x = get(p, "drawn").as_f64().unwrap_or(scalar(p, "x"));
                put(&m, "tagX", x);
                put(&m, "tagY", scalar(p, "y") - scalar(p, "size"));
                if age(t, &m) > if target == 6. { 0.21 } else { 0.071 } {
                    continue;
                }
                put(&m, "x", x / ratio);
                put(&m, "y", scalar(p, "y") - scalar(p, "size") * 0.54);
                put(&m, "scroll", visual_scroll);
            }
        }
    }

    fn hud(
        &self,
        s: &J,
        actors: &[Actor],
        threats: &[usize],
        overlay: &J,
        t: f64,
        clock: f64,
        fraction: f64,
        visual_scroll: f64,
        ratio: f64,
    ) {
        let Layout { h, portrait, .. } = self.layout;
        let world: J = self.c.get_transform().unwrap_throw().into();
        let hud_bottom = (h * if portrait {
            0.31
        } else if flag(s, "rule") {
            0.3
        } else {
            0.22
        } - scalar(&world, "f"))
            / scalar(&world, "d");
        let mut occupied = Vec::new();
        let mut defenses = Vec::new();
        let mut warning = J::UNDEFINED;
        let first = threats.first().copied();
        let limbs: Vec<f64> = if first.is_some() && self.skeletal {
            js_sys::Float64Array::from(call!(&self.models, "limbs")).to_vec()
        } else {
            actors
                .iter()
                .flat_map(|a| {
                    let [x, y, size] = ["x", "y", "size"].map(|k| scalar(&a.p, k));
                    [x - 0.35 * size, y - size, x + 0.35 * size, y]
                })
                .chain([-0.3, -1., 0.3, 0.])
                .collect()
        };
        for &i in threats {
            let Actor { e, p, .. } = &actors[i];
            let boss = kind(e) == 6;
            let [x, y, size] = ["x", "y", "size"].map(|k| scalar(p, k));
            if Some(i) == first {
                let offset = size + if boss { 0.51 } else { 0.4 };
                // A keeper's badge hangs in the air before its face, high
                // under the banner, and points back at whoever strikes.
                let level = hud_bottom + if boss { 0.13 } else { 0.31 } + offset - y;
                let drop = if boss { level } else { level.max(0.) };
                let id = scalar(e, "id");
                let (owner, bx, by, at) = self.badge.get();
                let was = (owner == id).then_some((bx, by));
                let goal = if boss {
                    x - 0.95 * size - 0.3
                } else {
                    x - (drop * 2.1).min(0.95)
                };
                let edge = scalar(overlay, "edge") - 0.42;
                let seat = badge_seat(
                    &limbs,
                    (goal, y + drop - offset),
                    was,
                    (0.45, edge),
                    hud_bottom + 0.1,
                    t - at,
                );
                self.badge.set((id, seat.0, seat.1, t));
                warning = copy(p);
                put(&warning, "x", seat.0);
                put(&warning, "y", seat.1 + offset);
                put(&warning, "ownerX", x);
                put(&warning, "ownerY", y - if boss { 0.8 } else { 0.6 } * size);
                occupied.push(LabelBox {
                    x: seat.0,
                    y: seat.1,
                    half: if boss { 0.39 } else { 0.31 },
                    size: if boss { 0.62 } else { 0.47 },
                });
            }
            let attack = scalar(e, "move") as i32;
            if scalar(e, "shot") < 0.
                && matches!(
                    attack,
                    attack::RAIN | attack::WAVE | attack::ORB | attack::VOLLEY | attack::BARRAGE
                )
            {
                occupied.push(LabelBox {
                    x: x - 0.3 * size,
                    y: y - 0.68 * size,
                    half: 0.4 * size,
                    size: 0.54 * size,
                });
                if attack == attack::RAIN {
                    occupied.push(LabelBox {
                        x: 0.,
                        y: -2.1,
                        half: 0.66,
                        size: 0.44,
                    })
                }
            }
        }
        for Actor { e, p, .. } in actors {
            self.health_bar(e, p, &mut occupied)
        }
        // Numbers already on screen keep their place. New ones go round them.
        let laid = |m: &J| get(m, "laidX").as_f64().is_some();
        let marks: Vec<J> = self.marks.iter().rev().collect();
        let (old, new): (Vec<&J>, Vec<&J>) = marks.iter().partition(|m| laid(m));
        for m in old.into_iter().chain(new) {
            self.label(
                m,
                t,
                visual_scroll,
                ratio,
                &world,
                hud_bottom,
                &mut occupied,
                &mut defenses,
                scalar(&get(overlay, "hero"), "x"),
            )
        }
        for Actor { e, p, .. } in actors {
            if scalar(e, "shot") >= 0. && scalar(e, "move") < attack::SNIPE as f64 {
                if kind(e) == 6 {
                    put(e, "keeper", self.boss_id);
                }
                put(p, "heroX", self.at.get());
                call!(&self.v, "projectile", e, p, clock, fraction, &self.cinders);
            }
        }
        call!(&self.layers, "warnings", overlay);
        for (i, Actor { e, p, .. }) in actors.iter().enumerate() {
            if !flag(e, "tell") {
                continue;
            }
            let primary = Some(i) == first;
            if primary && warning.is_truthy() {
                // Keep the charging orb on the real hand, displacing only its diamond.
                call!(&self.v, "telegraph", e, p, t, fraction, false);
                let released = copy(e);
                put(&released, "shot", 0.);
                call!(&self.v, "telegraph", released, &warning, t, fraction, true);
            } else {
                call!(&self.v, "telegraph", e, p, t, fraction, primary);
            }
        }
    }
}

#[wasm_bindgen]
impl Scene {
    pub fn paint(&mut self, s: &J, fraction: f64, _dt: f64) {
        self.escort = scalar(s, "travel") == GATE;
        self.boss_id = scalar(s, "bossId");
        let stage = scalar(s, "stage");
        let tick = scalar(s, "tick");
        let t = (tick + fraction) / FPS;
        let (visual_scroll, _) = self.road.sample(fraction);
        // A keeper's body needs its mark until the last of it has burnt away.
        let life = |m: &J| match scalar(m, "target") {
            -6. => 2.4,
            v if v < 0. => 1.7,
            _ => 1.,
        };
        self.marks = self.marks.iter().filter(|m| age(t, m) < life(m)).collect();
        self.casts = self.casts.iter().filter(|m| age(t, m) < 0.8).collect();
        let Layout {
            w,
            h,
            floor,
            body,
            unit,
            ox,
            ..
        } = self.layout;
        let ratio = unit / body;
        let road_scroll = visual_scroll * ratio;
        let locked = flag(s, "frost");
        let motion_fraction = if locked { 0. } else { fraction };
        let clock = (tick + motion_fraction - self.frozen_ticks) / FPS;
        let actors = self.actors(s, t, fraction, motion_fraction);
        // Keep the cooldown history even when motion preferences change.
        let sample = call!(&self.impacts, "sample", t);
        let ink = if self.reduced || flag(&self.preference, "matches") {
            J::UNDEFINED
        } else {
            sample
        };
        self.watch(t, &actors);
        self.camera(s, t, &actors);
        self.crossing(stage, visual_scroll, t);
        let c = &self.c;
        let models = &self.models;
        let v = &self.v;
        let skeletal = self.skeletal;
        let reduced = self.reduced;
        if ink.is_truthy() {
            stage_light::ink_backdrop(c, ink.clone(), ratio);
        }
        if flag(s, "fury") {
            self.moon.draw(c, w, h, scalar(s, "fury") - fraction);
        }
        self.dusk(t, &actors);
        c.translate(ox, floor).unwrap_throw();
        c.scale(body, body).unwrap_throw();
        invoke(&self.mist, &[js(stage - 1.), js(0.), js(0.), js(1.12)]);
        for Actor { p, .. } in actors.iter().filter(|a| kind(&a.e) != 6 || !self.skeletal) {
            invoke(
                &self.mist,
                &[js(stage - 1.), get(p, "x"), get(p, "y"), get(p, "size")],
            );
        }
        let mut threats: Vec<_> = (0..actors.len())
            .filter(|&i| {
                let e = &actors[i].e;
                flag(e, "tell") && !(flag(e, "leader") && flag(e, "slot"))
            })
            .collect();
        // A prompt holds until its blow lands. A fresh windup starts clean.
        let named = self.reply.get().and_then(|(id, slot, left)| {
            let e = threats
                .iter()
                .map(|&i| &actors[i].e)
                .find(|e| scalar(e, "id") == id)?;
            let tell = scalar(e, "tell");
            (tell <= left).then(|| {
                put(e, "reply", slot as f64);
                (id, slot, tell)
            })
        });
        self.reply.set(named);
        let named = named.map(|n| n.0);
        threats.sort_by(|&i, &j| {
            let (a, b) = (&actors[i], &actors[j]);
            (Some(scalar(&b.e, "id")) == named)
                .cmp(&(Some(scalar(&a.e, "id")) == named))
                .then_with(|| (kind(&b.e) == 6).cmp(&(kind(&a.e) == 6)))
                .then_with(|| scalar(&a.e, "tell").total_cmp(&scalar(&b.e, "tell")))
                .then_with(|| scalar(&a.p, "x").total_cmp(&scalar(&b.p, "x")))
        });
        self.ceremony(s, t, &actors);
        if !skeletal {
            self.fervor(t, &actors);
        }
        if let Some(&i) = threats.first() {
            call!(v, "ground", &actors[i].e, motion_fraction);
        }
        if skeletal {
            call!(
                models,
                "begin",
                w,
                h,
                ox,
                floor,
                body,
                t,
                (stage - 1.) % scalar(&self.skies, "length"),
                road_scroll
            );
        }
        self.draw_links(&actors, t);
        for Actor { e, p, prev } in &actors {
            self.actor(e, p, t, motion_fraction);
            if !skeletal {
                continue;
            }
            let weapon = call!(
                models,
                "foe",
                record!(
                    ("e", e),
                    ("p", p),
                    ("prev", prev),
                    ("bossId", self.boss_id),
                    ("time", clock),
                    ("fraction", motion_fraction),
                    ("incoming", foes::impact_age(e, &self.marks, t)),
                    ("wound", self.pain(e, t)),
                    ("doom", get(s, "doom")),
                    (
                        "dodged",
                        self.evasion
                            .filter(|e| !e.ahead() && t < e.strike + 0.5)
                            // His front leg leads him: leave air in front of it as well.
                            .map_or(J::UNDEFINED, |e| js(e.x.max(0.8 - self.layout.ox / body) + 0.28))
                    ),
                    ("reduced", reduced),
                    ("locked", locked)
                )
            );
            // Leave the fracture at the lowest club position through compression.
            for mark in self.marks.iter() {
                if !same(&mark, e)
                    || t < scalar(&mark, "start")
                    || age(t, &mark) > 0.085
                    || !matches!(kind(&mark), fx::HIT | fx::EVADE)
                    || !ground_strike(scalar(&mark, "attack"))
                {
                    continue;
                }
                if !flag(&mark, "slam") || scalar(&weapon, "y") > scalar(&get(&mark, "slam"), "y") {
                    put(&mark, "slam", &weapon);
                    put(&mark, "slamX", get(&weapon, "x"));
                    put(&mark, "scroll", visual_scroll);
                }
            }
        }
        if skeletal {
            // The rig is posed now, so mist and halo stay on the drawn keeper.
            for Actor { p, .. } in actors.iter().filter(|a| kind(&a.e) == 6) {
                let x = get(p, "drawn").as_f64().unwrap_or(scalar(p, "x"));
                invoke(&self.mist, &[js(stage - 1.), js(x), get(p, "y"), get(p, "size")]);
            }
            self.fervor(t, &actors);
        }
        // The rig may move a runner aside. Hits and labels follow it.
        self.track_hits(&actors, t, visual_scroll, ratio);
        for m in self.marks.iter().filter(|m| flag(m, "pose")) {
            if skeletal {
                call!(models, "defeated", &m, clock, locked);
            }
            call!(
                v,
                "defeat",
                m,
                t,
                get(&self.sprites, "foes"),
                J::UNDEFINED,
                ratio,
                at(&self.elements, 4.),
                &self.cinders,
                // The canvas-art closure groups its two optional arguments.
                array(&[js(skeletal), get(&self.sprites, "keeper")])
            );
        }
        let hero = self.runner(s, t, visual_scroll);
        let sockets = if skeletal {
            call!(models, "hero", self.rig_frame(&hero))
        } else {
            J::UNDEFINED
        };
        let overlay_actors: Array = actors
            .iter()
            .map(|a| record!(("e", &a.e), ("prev", &a.prev), ("p", &a.p)))
            .collect();
        let overlay = record!(
            ("s", s),
            ("t", t),
            ("fraction", motion_fraction),
            ("actors", overlay_actors),
            ("marks", &self.marks),
            ("ratio", ratio),
            ("scroll", road_scroll),
            ("edge", (w - ox) / body),
            ("hero", &hero),
            ("guardArt", v),
            ("guardRoot", &hero),
            (
                "guardStrength",
                guard_strength(s, t, &self.casts, &self.marks)
                    // The fight is over. He lowers his guard with his sword.
                    * match t - self.victory.get() {
                        won if won >= 0. && self.victory.get() > 0. => 1. - foes::smooth(won / 0.3),
                        _ => 1.,
                    }
            ),
            ("sockets", &sockets),
            ("casts", &self.casts)
        );
        self.elect(t);
        call!(&self.layers, "back", &overlay);
        self.spirit.back(c, v, &overlay, reduced);
        for m in self.marks.iter() {
            let at = get(&m, "contact");
            let at = if at.is_truthy() { (scalar(&at, "x"), scalar(&at, "y")) } else { (scalar(&m, "x") * ratio, scalar(&m, "y")) };
            let axis = get(&m, "axis").as_f64().unwrap_or_else(|| crate::combat_fx::strike_angle(kind(&m) as f64, false));
            strike_fx::backing(c, &m, at, axis, age(t, &m), reduced);
        }
        if skeletal {
            call!(models, "flush", &overlay);
        }
        self.spirit.front(c, v, &overlay, reduced, skeletal);
        let tip = if skeletal {
            get(&sockets, "tip")
        } else {
            painted_tip(&hero)
        };
        let guard_root = get(&overlay, "guardRoot");
        for m in self.marks.iter() {
            self.strike(&m, t, ratio, visual_scroll, &tip, &guard_root)
        }
        call!(&self.layers, "front", &overlay);
        for m in self.marks.iter() {
            // Keep ordinary ash motes. The keeper branch adds a second
            // screen-spanning cut and landing blast outside the ink cooldown.
            if flag(&m, "pose")
                && scalar(&m, "target") != -6.0
                && kind(&m) != fx::BANISH
                && t >= scalar(&m, "start")
            {
                crate::requiem::break_seal(c, v.clone(), m.clone(), age(t, &m), reduced)
            }
        }
        // Flush resolves the rig contact. Keep all other passes continuous.
        if ink.is_truthy() {
            stage_light::ink_contact(c, ink, ratio);
        }
        self.hud(
            s,
            &actors,
            &threats,
            &overlay,
            t,
            clock,
            motion_fraction,
            visual_scroll,
            ratio,
        );
        c.restore();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_dodge_only_gives_ground_and_is_set_before_the_blow() {
        for ticks in 3..15 {
            let strike = 1. + ticks as f64 / FPS;
            let (go, time) = Evasion::timing(1., strike, false);
            let e = Evasion { start: 1., strike, go, time, warned: true, from: 0., x: -0.75 };
            let at = |age: f64| mix(e.from, e.x, motion::slip((e.start + age - e.go) / e.time).0);
            // He leaves as the blow comes, however early the key was.
            assert!(e.go >= e.start && e.strike - e.go < 0.2151);
            let steps: Vec<_> = (0..=60).map(|i| at((e.strike - e.start) * i as f64 / 60.)).collect();
            assert!(steps.windows(2).all(|w| w[1] <= w[0] + 1e-12), "{ticks}: {steps:?}");
            assert!((steps[60] - e.x).abs() < 1e-9);
            assert!(motion::slip(1.).1.abs() < 1e-9);
        }
    }

    #[test]
    fn he_backs_off_before_a_keeper_arrives() {
        // Longest step of a cut, in hero heights, at thirty pictures a second.
        let mut last = 1.48;
        for i in 0..=12 {
            let at = 1.48 * homeward(12. - i as f64, true);
            assert!(last - at < 0.4, "{} ticks: {last} to {at}", 12 - i);
            last = at;
        }
        assert!(homeward(2., true) < 1e-9);
    }
    #[test]
    fn a_dash_draws_the_lunge_out() {
        assert_eq!(ticks_left(9., 0.), 9.);
        assert_eq!(ticks_left(9., 15.), 6.);
        assert_eq!(ticks_left(17., 15.), 10.);
        assert_eq!(ticks_left(0., 15.), 0.);
    }
    #[test]
    fn landscape_uses_css_height_for_mobile_breakpoint() {
        let mobile = Layout::new(844., 390., 2.);
        assert_eq!(mobile.floor, 780. * 0.745);
        assert_eq!(mobile.body, 780. * 0.37);
        assert_eq!(Layout::new(1024., 520., 1.).floor, 520. * 0.745);
        assert_eq!(Layout::new(1024., 521., 1.).floor, 521. * 0.704);
        assert_eq!(Layout::new(390., 844., 1.).floor, 844. * 0.66);
    }
    #[test]
    fn road_ramps_over_ninety_ms_and_repaints_do_not_advance() {
        let mut road = Road {
            running: true,
            delta: 10.,
            ..Default::default()
        };
        assert_eq!(road.sample(0.), (0., 0.));
        let half = road.sample(0.5);
        assert_eq!(half, road.sample(0.5));
        assert!((half.0 - 10. * 0.125 / (0.09 * FPS)).abs() < 1e-12);
        for _ in 0..2 {
            road.advance(10.)
        }
        assert!(road.sample(0.69).1 < 1.);
        assert!((road.sample(0.7).0 - 13.5).abs() < 1e-12);
        assert_eq!(road.sample(1.).1, 1.);
        assert!((road.sample(1.).0 - 16.5).abs() < 1e-12);
    }
    #[test]
    fn guard_slash_and_cast_brake_to_zero_slip() {
        for (busy, since_cut, guarding) in
            [(false, 1., true), (false, 0.1, false), (true, 1., false)]
        {
            let running = Road::can_run(busy, 1., since_cut, 1500., false, guarding);
            assert!(!running);
            let mut road = Road {
                running,
                start: 100.,
                delta: 10.,
                grip: 1.,
                origin: 0.,
            };
            assert!((road.drift(0.) - 13.5).abs() < 1e-12);
            for _ in 0..3 {
                road.advance(10.)
            }
            assert_eq!(road.grip, 0.);
            let planted = road.start;
            assert_eq!(road.drift(0.5), 0.);
            assert!((planted - 113.5).abs() < 1e-12);
            for _ in 0..30 {
                assert_eq!(road.sample(0.375), (planted, 0.));
                assert_eq!(road.sample(1.), (planted, 0.));
                road.advance(10.);
            }
            road.running = Road::can_run(false, 1., 1., 1500., false, false);
            assert_eq!(road.sample(0.), (planted, 0.));
            assert!(road.sample(1.).0 > planted && road.sample(1.).0 < planted + 2.);
        }
    }
    #[test]
    fn cuts_at_something_high_land_between_leaps() {
        let (mut lift, mut landed, mut top) = (0., 0, 0f64);
        for _ in 0..12 {
            lift = leap(lift, 0.9);
            top = top.max(lift);
            landed += (lift < 0.05) as i32;
        }
        assert_eq!((landed, top), (6, 0.9));
    }
    #[test]
    fn a_run_starts_off_the_rear_foot() {
        let mut road = Road { start: 1234.5, delta: 9., ..Default::default() };
        road.run(true);
        assert_eq!(road.stride(road.start), PUSH_OFF);
        road.advance(9.);
        road.run(true);
        assert!(road.stride(road.start) > PUSH_OFF);
    }
    #[test]
    fn crossing_gate_keeps_same_stone() {
        assert_eq!(Road::position(GATE, 1.), Road::position(0., 2.));
    }
}
