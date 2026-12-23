//! Page-lifetime controller. The replay engine and renderer exchange the same
//! immutable sim.ts frames, including the renderer's delayed impact snapshots.
use crate::{
    audio,
    engine::{answer_slot, FALL_TICKS, GATE_DISTANCE as GATE},
    field, flag, fx,
    herald::{portrait, Entrance, Herald},
    mastery::{run_xp, Mastery},
    number, outcome,
    prompts::{self, Cue},
    set,
    talents::{activate_talent, talent_details},
    trials::{self, seconds, Attempt, TrialRecords},
    FPS,
};
use js_sys::{Array, Function, Int32Array, Object};
use std::{
    cell::{Cell, RefCell},
    collections::HashMap,
    rc::Rc,
};
use wasm_bindgen::{prelude::*, JsValue as J};
use web_sys::{
    Document, Element, Event, EventTarget, FocusOptions, HtmlButtonElement, HtmlDialogElement,
    HtmlElement as El, HtmlInputElement, KeyboardEvent, MediaQueryList, MouseEvent,
    OrientationLockType, PointerEvent, ResizeObserver, ScreenOrientation, Storage, Window,
};

#[wasm_bindgen(typescript_custom_section)]
const TYPES: &str = r#"
type Battle = ReturnType<typeof import("../sim.ts").battle>;
type Renderer = Awaited<ReturnType<typeof import("../scene.ts").scene>>;
type AppBridge = Pick<typeof import("../sim.ts"), "canCast" | "canTarget" | "foxWindow" | "bossNames" | "signatureNames" | "ruleNames" | "ruleDescriptions">
  & Pick<typeof import("../prompts.ts"), "chainStopped" | "encounter" | "promptFor">
  & { enable(on: boolean): void; checkpoint(capture: () => import("../sim.ts").Run | null | undefined): ReturnType<typeof import("../../../src/checkpoint.ts").checkpoint<import("../sim.ts").Run>> };
"#;
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(typescript_type = "Battle")]
    #[derive(Clone)]
    pub type Battle;
    #[wasm_bindgen(method)]
    fn read(this: &Battle) -> J;
    #[wasm_bindgen(method)]
    fn reset(this: &Battle, seed: u32, talents: &[u8]);
    #[wasm_bindgen(method, js_name = startTrial)]
    fn start_trial(this: &Battle, id: usize);
    #[wasm_bindgen(method)]
    fn choose(this: &Battle, i: usize) -> bool;
    #[wasm_bindgen(method)]
    fn advance(this: &Battle, i: i32);
    #[wasm_bindgen(method)]
    fn save(this: &Battle) -> J;
    #[wasm_bindgen(method)]
    fn restore(this: &Battle, initial: J) -> bool;
    #[wasm_bindgen(typescript_type = "Renderer")]
    pub type Renderer;
    #[wasm_bindgen(method, js_name = reset)]
    fn reset_view(this: &Renderer);
    #[wasm_bindgen(method)]
    fn resize(this: &Renderer);
    #[wasm_bindgen(method)]
    fn title(this: &Renderer, t: f64);
    #[wasm_bindgen(method)]
    fn paint(this: &Renderer, s: &J, fraction: f64, dt: f64);
    #[wasm_bindgen(method)]
    fn update(this: &Renderer, s: &J, previous: &J) -> Array;
    #[wasm_bindgen(method, js_name = bossState)]
    fn boss_state(this: &Renderer, boss: &J, tick: i32) -> J;
    #[wasm_bindgen(method)]
    fn reply(this: &Renderer, foe: i32, slot: usize);
    #[wasm_bindgen(method, js_name=roadRuns)]
    fn road_runs(this: &Renderer) -> bool;
    #[wasm_bindgen(typescript_type = "AppBridge")]
    pub type AppBridge;
    #[wasm_bindgen(method)]
    fn enable(this: &AppBridge, on: bool);
    #[wasm_bindgen(method)]
    fn checkpoint(this: &AppBridge, capture: &Function) -> Checkpoint;
    #[wasm_bindgen(method, js_name = canCast)]
    fn can_cast(this: &AppBridge, s: &J, i: usize) -> bool;
    #[wasm_bindgen(method, js_name = canTarget)]
    fn can_target(this: &AppBridge, e: &J, i: usize) -> bool;
    #[wasm_bindgen(method)]
    fn encounter(this: &AppBridge, enemies: &Array) -> J;
    #[wasm_bindgen(method, js_name = promptFor)]
    fn prompt(this: &AppBridge, s: &J, lead: &J) -> J;
    #[wasm_bindgen(method, js_name = chainStopped)]
    fn stopped(this: &AppBridge, chain: i32, effects: &Array, dash: i32) -> bool;
    type Checkpoint;
    #[wasm_bindgen(method, getter)]
    fn initial(this: &Checkpoint) -> J;
    #[wasm_bindgen(method, js_name = save)]
    fn persist(this: &Checkpoint);

    // Element.animate is still gated by web_sys_unstable_apis.
    type Animatable;
    #[wasm_bindgen(method)]
    fn animate(this: &Animatable, frames: &Object, options: &Object) -> Animation;
    type Animation;
    #[wasm_bindgen(method)]
    fn cancel(this: &Animation);
    type LockPromise;
    #[wasm_bindgen(method)]
    fn then(this: &LockPromise, success: &Function, failure: &Function);
}

fn get(v: &J, k: &str) -> J {
    field(v, k).unwrap_or(J::UNDEFINED)
}
fn int(v: &J, k: &str) -> i32 {
    number(v, k) as i32
}
fn list(v: &J, k: &str) -> Array {
    get(v, k).unchecked_into()
}
fn strings(v: &J, k: &str) -> Vec<String> {
    list(v, k)
        .iter()
        .map(|x| x.as_string().unwrap_throw())
        .collect()
}
fn ratio(a: i32, b: i32) -> f64 {
    a as f64 / b as f64
}
fn medal(m: u8) -> String {
    trials::medal_name(m as usize).unwrap()
}
fn target(id: usize) -> i32 {
    trials::trial_target(id).unwrap()
}
fn hits(n: u32) -> String {
    format!("{n} hit{}", if n == 1 { "" } else { "s" })
}
fn roman(n: i32) -> String {
    if n > 99 {
        return n.to_string();
    }
    let tens = ["", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC"];
    let ones = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
    format!("{}{}", tens[n as usize / 10], ones[n as usize % 10])
}
fn countdown(ticks: i32) -> String {
    if ticks == 0 {
        String::new()
    } else {
        format!("{:.1}", ratio((ticks * 10 + FPS - 1) / FPS, 10))
    }
}

const AREAS: [&str; 9] = [
    "Maple Pass",
    "Lantern Ford",
    "Snow Keep",
    "Maple Pass",
    "Lantern Ford",
    "Snow Keep",
    "Rime Peak",
    "Mirror Lake",
    "Sunfall",
];
const TITLES: [&str; 9] = [
    "Warden of the mountain",
    "Voice of the flood",
    "Heir to the embers",
    "Queen of the briars",
    "Blade of twilight",
    "Bearer of the last bell",
    "Terror of the peaks",
    "Dancer of mirrors",
    "Devourer of light",
];
const TONES: [&str; 9] = [
    "#eb3e1d", "#29c9c4", "#bd64e4", "#dd307c", "#7b65ee", "#e68939", "#46c1ff", "#e34147",
    "#ed5417",
];
const ACCENTS: [&str; 7] = [
    "#ff8a40", "#61e2ff", "#d38bff", "#9bff95", "#ff5944", "#85e8ff", "#ffcc6a",
];
const POS: [&str; 7] = [
    "0 0",
    "100% 0",
    "0 100%",
    "100% 100%",
    "0 0",
    "50% 0",
    "100% 0",
];
const SIGNATURE: [i32; 3] = [150, 90, 120];
const BLOOM:&str="Your first block or reflection triggers a shockwave, +18 Signature charge and a 35% cooldown refund on Dash, Tide and Bolt.";
fn description(i: usize) -> String {
    match i {
        0=>"Blink-slash through foes. Kill or dodge to refund 60% of Dash’s cooldown once per cast. Dodge in the last quarter second to heal 8%. Answers lunges, dives and Skyfall.",
        1=>"A Hokusai wave soaks foes and breaks shield walls. Answers slams, snares and blizzards. Hit 2+ foes or interrupt an attack to refund 50% of Bolt’s cooldown.",
        2=>"Chain lightning hits the strongest foe and all soaked foes. Soaked hits trigger Overload for splash damage and a 40% cooldown refund on Dash and Tide.",
        3=>return format!("Heal, then heal again when it stops a hit. Answers orbs, waves, volleys and bells. {BLOOM}"),
        4=>"Slash twice as fast across the road. Each swing heals up to 1% of max HP.",
        5=>"Freeze enemies and interrupt a winding-up boss. Shatter soaked foes, then use Tide to shatter again.",
        _=>"Rain stars every 0.5s. Soak two targets each second for Bolt."
    }.into()
}
fn spell_tip(i: usize, name: &str, ticks: i32, timing: &str) -> String {
    let time = (ratio(ticks, FPS) * 10.).round() / 10.;
    format!("{name} · {time}s {timing} — {}", description(i))
}
fn icon(i: usize, key: bool) -> String {
    let sig = if i >= 4 { " signature" } else { "" };
    let badge = if key {
        format!("<kbd>{}</kbd>", i + 1)
    } else {
        String::new()
    };
    format!(
        r#"<span class="icon{sig}" style="--pos:{}"><b></b>{badge}</span>"#,
        POS[i]
    )
}
const UPGRADES: [(&str, &str, i32); 9] = [
    ("Honed steel", "+28% blade damage", 100),
    ("Quickdraw", "", 5),
    ("Fox eyes", "+10% critical chance", 6),
    ("Wind cut", "Longer, stronger third strike", 4),
    ("Soul drink", "Heal 1 HP per kill", 3),
    ("Iron heart", "+74 max HP and heal 74", 3),
    ("Spirit arts", "+40% skill damage", 100),
    ("Flow", "−8% base cooldowns", 3),
    ("Foxfire", "A spirit attacks every 1.3s", 100),
];
fn perk(id: usize, rank: i32) -> String {
    match (id, rank) {
        (1, _) => format!("Swing every {:.2}s", ratio(14 - rank, FPS)),
        (8, 3) => "Spirit hits a second foe".into(),
        (8, 2..) => "Stronger spirit attacks".into(),
        _ => UPGRADES[id].1.into(),
    }
}

fn text(el: &Element, value: impl ToString) {
    let value = value.to_string();
    if el.text_content().as_deref() != Some(&value) {
        el.set_text_content(Some(&value))
    }
}
fn attr(el: &Element, key: &str, value: impl ToString) {
    let value = value.to_string();
    if el.get_attribute(key).as_deref() != Some(&value) {
        el.set_attribute(key, &value).unwrap_throw()
    }
}
fn toggle(el: &Element, class: &str, on: bool) {
    let _ = el.class_list().toggle_with_force(class, on);
}
fn css(el: &El, key: &str, value: &str) {
    let style = el.style();
    if style.get_property_value(key).as_deref() != Ok(value) {
        let _ = style.set_property(key, value);
    }
}
fn hide(el: &El, hidden: bool) {
    if el.hidden() != hidden {
        el.set_hidden(hidden)
    }
}
fn focus(el: &El) {
    let options = FocusOptions::new();
    options.set_prevent_scroll(true);
    let _ = el.focus_with_options(&options);
}
fn child(el: &Element, selector: &str) -> El {
    el.query_selector(selector)
        .unwrap_throw()
        .unwrap_throw()
        .unchecked_into()
}
fn animate(el: &El, ms: i32, properties: &[(&str, &[&str])]) -> Animation {
    let frames = Object::new();
    for (key, values) in properties {
        let values: Array = values.iter().map(|v| J::from_str(v)).collect();
        set(&frames, key, values);
    }
    let options = Object::new();
    set(&options, "duration", ms);
    set(&options, "easing", "ease-out");
    el.unchecked_ref::<Animatable>().animate(&frames, &options)
}
struct Dom {
    doc: Document,
    nodes: HashMap<String, El>,
    fills: RefCell<HashMap<&'static str, f64>>,
}
impl Dom {
    fn new(doc: Document) -> Self {
        // Include the generated tree and cache persistent HUD descendants.
        let mut nodes = HashMap::new();
        let elements = doc.query_selector_all("[id]").unwrap_throw();
        for i in 0..elements.length() {
            if let Ok(el) = elements.get(i).unwrap_throw().dyn_into::<El>() {
                nodes.insert(el.id(), el);
            }
        }
        for (key, selector) in [
            ("torment", "#journey .torment"),
            ("key", "#duel kbd"),
            ("chain", "#streak strong"),
            ("chainLabel", "#streak strong span"),
            ("reaction", "#journey .reaction"),
            ("reactionLabel", "#journey .reaction span"),
            ("masteryBar", "#tree .mastery i"),
            ("baseSpell", "#tree .baseSpell"),
        ] {
            nodes.insert(key.into(), child(&doc.body().unwrap_throw(), selector));
        }
        let seals = doc.query_selector_all(".seals i").unwrap_throw();
        for i in 0..seals.length() {
            nodes.insert(
                format!("seal{i}"),
                seals.get(i).unwrap_throw().unchecked_into(),
            );
        }
        Self {
            doc,
            nodes,
            fills: RefCell::default(),
        }
    }
    fn el(&self, id: &str) -> &El {
        &self.nodes[id]
    }
    fn dialog(&self, id: &str) -> &HtmlDialogElement {
        self.el(id).unchecked_ref()
    }
    fn auto(&self) -> &HtmlInputElement {
        self.el("auto").unchecked_ref()
    }
    fn prompts(&self) -> &HtmlInputElement {
        self.el("prompts").unchecked_ref()
    }
    fn write(&self, id: &str, value: impl ToString) {
        text(self.el(id), value)
    }
    fn hide(&self, id: &str, value: bool) {
        hide(self.el(id), value)
    }
    fn class(&self, id: &str, name: &str, value: bool) {
        toggle(self.el(id), name, value)
    }
    fn fill(&self, id: &'static str, value: f64) {
        if self.fills.borrow_mut().insert(id, value) == Some(value) {
            return;
        }
        let node = self.el(id);
        match id {
            "life" | "energy" => css(
                node,
                if id == "life" {
                    "--hp-pct"
                } else {
                    "--sig-pct"
                },
                &format!("{}%", value * 100.),
            ),
            _ => css(node, "transform", &format!("scaleX({value})")),
        }
    }
    fn scroll(&self) {
        let el = self.el("panelScroll");
        let range = el.scroll_height() - el.client_height();
        toggle(el, "more", range - el.scroll_top() > 1);
        el.set_tab_index(if range > 1 { 0 } else { -1 });
    }
}

struct Button {
    el: El,
    face: El,
    caption: El,
    timer: El,
    hint: El,
    flare: Option<Animation>,
    duration: i32,
    tip: String,
}
impl Button {
    fn new(d: &Dom, i: usize, name: &str) -> Self {
        let el: El = d
            .doc
            .create_element("button")
            .unwrap_throw()
            .unchecked_into();
        el.set_class_name("spell");
        attr(&el, "aria-label", name);
        attr(&el, "aria-keyshortcuts", i + 1);
        if i >= 4 {
            el.set_title(&spell_tip(i, name, SIGNATURE[i - 4], "duration"))
        }
        el.set_inner_html(&format!(
            r#"<em></em>{}<span class="spellLabel">{name}</span>"#,
            icon(i, true)
        ));
        css(&el, "--accent", ACCENTS[i]);
        d.el(if i < 4 { "core" } else { "signatures" })
            .append_child(&el)
            .unwrap_throw();
        Self {
            face: child(&el, ".icon"),
            caption: child(&el, ".spellLabel"),
            timer: child(&el, ".icon b"),
            hint: child(&el, "em"),
            el,
            flare: None,
            duration: 0,
            tip: String::new(),
        }
    }
    fn flash(&mut self, reduced: bool) {
        if let Some(a) = self.flare.take() {
            a.cancel()
        }
        let scale: &[&str] = if reduced {
            &["none"]
        } else {
            &["scale(0.92)", "scale(1.04)", "scale(1)"]
        };
        self.flare = Some(animate(
            &self.face,
            180,
            &[
                ("outlineColor", &["#fffbea", "transparent"]),
                ("transform", scale),
            ],
        ));
    }
    fn sweep(&self, prop: &str, value: f64) {
        css(&self.face, prop, &format!("{}deg", value * 360.))
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Page {
    Title,
    Playing,
    Pause,
    Learn,
    Guide,
    Upgrade,
    Dead,
    Result,
    Quit,
}
use Page::*;
impl Page {
    fn name(self) -> &'static str {
        match self {
            Title => "title",
            Playing => "playing",
            Pause => "pause",
            Learn => "learn",
            Guide => "guide",
            Upgrade => "upgrade",
            Dead => "dead",
            Result => "result",
            Quit => "quit",
        }
    }
}
#[derive(Clone, Copy, PartialEq, Debug)]
enum Save {
    Keep,
    Clear,
    Run,
}
fn save_policy(page: Page, trial: bool) -> Save {
    if trial {
        Save::Keep
    } else if matches!(page, Title | Learn | Dead) {
        Save::Clear
    } else {
        Save::Run
    }
}

struct Frame {
    raw: J,
    enemies: Array,
    effects: Array,
    tick: i32,
    stage: i32,
    travel: i32,
    meters: i32,
    hp: i32,
    max_hp: i32,
    level: i32,
    kills: i32,
    bank: i32,
    cooldown: Vec<i32>,
    duration: Vec<i32>,
    ranks: Vec<i32>,
    choices: Vec<i32>,
    boss: usize,
    rules: [usize; 2],
    charge: i32,
    active: [i32; 3],
    fox_slot: i32,
    fox_ticks: i32,
    combo: i32,
    outcomes: i32,
    rattled: i32,
}
impl Frame {
    fn read(sim: &Battle) -> Self {
        let raw = sim.read();
        let n = |k| int(&raw, k);
        let vec = |k| get(&raw, k).unchecked_into::<Int32Array>().to_vec();
        Self {
            enemies: list(&raw, "enemies"),
            effects: list(&raw, "effects"),
            tick: n("tick"),
            stage: n("stage"),
            travel: n("travel"),
            meters: n("distance") / 20,
            hp: n("hp"),
            max_hp: n("maxHp"),
            level: n("level"),
            kills: n("kills"),
            bank: n("bank"),
            cooldown: vec("cooldown"),
            duration: vec("duration"),
            ranks: vec("ranks"),
            choices: vec("choices"),
            boss: n("bossId") as usize,
            rules: [n("rule") as usize, n("secondRule") as usize],
            charge: n("charge"),
            active: [n("fury"), n("frost"), n("storm")],
            fox_slot: n("foxSlot"),
            fox_ticks: n("foxTicks"),
            combo: n("foxCombo"),
            outcomes: n("outcomes"),
            rattled: n("rattled"),
            raw,
        }
    }
    fn fox(&self) -> bool {
        self.hp > 0 && self.fox_ticks > 0 && self.fox_slot >= 0
    }
    fn has(&self, kind: i32) -> bool {
        self.effects.iter().any(|e| int(&e, "kind") == kind)
    }
    fn keeper(&self) -> Option<J> {
        self.enemies.iter().find(|e| int(e, "kind") == 6)
    }
    fn signature(&self) -> Option<usize> {
        self.active.iter().position(|&t| t > 0)
    }
}

// Presses up to 0.4 s before a skill returns wait for it instead of failing.
const BUFFER: i32 = 12;
// What each core skill does to an exposed keeper.
const PUNISHES: [&str; 4] = ["Cut", "Soak", "Strike", "Heal"];
// Clean answers to one move before the HUD stops naming the move. The key
// and the advice go after the first.
const LEARNED: u8 = 2;

// How well the player knows each move. The prompt names a counter until it
// has landed a few times, steps back, and returns after a mistake. Slot zero
// tracks the punish that breaks a seal.
#[derive(Clone, PartialEq, Debug)]
struct Lessons([u8; 38]);
// Lessons past the moves: stopping a drenched windup, answering the single
// foes of the road by skill, and taking each chance the road offers.
const BREAKS: usize = 26;
const ROAD: usize = 27;
const CHANCE: usize = 31;
impl Default for Lessons {
    fn default() -> Self {
        Self([0; 38])
    }
}
impl Lessons {
    fn decode(entry: &str) -> Self {
        let mut book = Self::default();
        for (slot, c) in book.0.iter_mut().zip(entry.chars()) {
            *slot = c.to_digit(10).unwrap_or(0).min(LEARNED as u32) as u8;
        }
        book
    }
    fn encode(&self) -> String {
        self.0.iter().map(|n| n.to_string()).collect()
    }
    fn known(&self, id: usize) -> bool {
        self.0.get(id).is_some_and(|&n| n >= LEARNED)
    }
    // One clean answer retires the key. From then on the pose has to do.
    fn seen(&self, id: usize) -> bool {
        self.0.get(id).is_some_and(|&n| n > 0)
    }
    /// Has any strike with this answer been met cleanly?
    fn reads(&self, slot: usize) -> bool {
        (1..BREAKS).any(|id| {
            let answer = match id {
                24 => Some(1),
                25 => Some(3),
                _ => answer_slot(id as i32, 0),
            };
            answer == Some(slot) && self.seen(id)
        })
    }
    fn mark(&mut self, id: usize, good: bool) {
        if let Some(n) = self.0.get_mut(id) {
            *n = if good {
                (*n + 1).min(LEARNED)
            } else {
                n.saturating_sub(1)
            };
        }
    }
}

// Mirror dance looks the same whichever skill answers it, so each version is
// taught on its own.
fn lesson(lead: &J) -> usize {
    match (int(lead, "move"), int(lead, "chain")) {
        (crate::attack::MIRROR, 2) => 24,
        (crate::attack::MIRROR, 4) => 25,
        (id, _) => id as usize,
    }
}

// Point a first-time player at the fighter instead of a countdown.
fn sign(attack: i32, answer: usize) -> Option<&'static str> {
    use crate::attack::*;
    Some(match (attack, answer) {
        (RUSH, _) => "Dash as it lunges",
        (FEINT, _) => "Wait for the lunge",
        (BLINK, _) => "Dash as it dives",
        (RAIN, _) => "Dash as the sky falls",
        (SLAM, _) => "Tide as it drops",
        (ROOTS, _) => "Tide as thorns rise",
        (BLIZZARD, _) => "Tide as the ice falls",
        (ORB, _) => "Bloom as the orb nears",
        (WAVE, _) => "Bloom as the wave nears",
        (VOLLEY, _) => "Bloom as shots near",
        (TOLL, _) => "Bloom as the rings near",
        (ECLIPSE, _) => "Bloom at full dark",
        (HOWL, _) => "Dash as they leap",
        (WALL, _) => "Tide as they charge",
        (CROSSFIRE, _) => "Bolt once they fire",
        (MIRROR, 0) => "Dash breaks this mirror",
        (MIRROR, 1) => "Tide breaks this mirror",
        (MIRROR, 3) => "Bloom breaks this mirror",
        _ => return None,
    })
}

// Most strikes have a second, riskier answer. Offer it once, on the meeting
// after the safe one was learned.
fn gamble(attack: i32, answer: usize) -> &'static str {
    use crate::attack::*;
    match (attack, answer) {
        (RUSH | FEINT | BLINK, _) => "Or Tide at the last moment",
        (_, 1 | 3) => "Or Dash at the last moment",
        _ => "",
    }
}

// Praise marks a real stretch of play: answers in a row without being hurt.
fn streak_call(before: i32, now: i32) -> Option<String> {
    [(50, "Legendary"), (25, "Unstoppable"), (10, "Untouched")]
        .into_iter()
        .find(|&(n, _)| before < n && now >= n)
        .map(|(n, name)| format!("{name} ×{n}"))
}

// Engine cooldowns decrement before a cast. Leave a buffered Bolt behind
// Tide even when other queued skills are ready to fire.
fn dequeue(
    queue: &mut Vec<usize>,
    cooldown: &[i32],
    legal: impl Fn(usize) -> bool,
) -> Option<usize> {
    let mut j = 0;
    while j < queue.len() {
        let i = queue[j];
        if cooldown.get(i).is_some_and(|&n| n > 1) || (i == 2 && queue[..j].contains(&1)) {
            j += 1;
            continue;
        }
        queue.remove(j);
        if legal(i) {
            return Some(i);
        }
    }
    None
}
#[derive(Default)]
struct Feedback {
    chain: i32,
    /// Hits taken since this keeper arrived.
    gate_hits: i32,
    streak_until: i32,
    pending: Vec<&'static str>,
    /// The skill that would have answered the last unanswered blow.
    missed: usize,
    reaction_at: Option<i32>,
    /// When a mistimed or wrong skill was last explained.
    misread_at: Option<i32>,
    seal_at: Option<i32>,
    opening: i32,
    cancel_at: i32,
    cancel_until: i32,
    herald: Herald,
    banner: Option<Entrance>,
    until: f64,
}
impl Feedback {
    fn push(&mut self, key: &'static str) {
        if !self.pending.contains(&key) {
            self.pending.push(key)
        }
    }
    fn reaction(&mut self, tick: i32) -> Option<&'static str> {
        if self.pending.is_empty()
            || self
                .reaction_at
                .is_some_and(|t| (tick - t) * 100 < FPS * 55)
        {
            return None;
        }
        let index = self
            .pending
            .iter()
            .position(|&k| matches!(k, "seal" | "last"))
            .unwrap_or(0);
        self.reaction_at = Some(tick);
        Some(self.pending.remove(index))
    }
}
struct App {
    window: Window,
    dom: Dom,
    sim: Battle,
    view: Renderer,
    bridge: AppBridge,
    count_play: Function,
    storage: Option<Storage>,
    saved: Checkpoint,
    policy: Rc<Cell<Save>>,
    names: Vec<String>,
    bosses: Vec<String>,
    rules: Vec<String>,
    descriptions: Vec<String>,
    base: Vec<i32>,
    fox_window: i32,
    /// Metres on the counter. It holds while the road does and then catches up.
    paced: i32,
    /// Fox calls this run. The spelled-out cue retires after a few.
    foxes: u32,
    buttons: Vec<Button>,
    denied: Option<usize>,
    last_denied: i32,
    touch: bool,
    coarse: MediaQueryList,
    reduced: MediaQueryList,
    orientation: Option<ScreenOrientation>,
    locked: bool,
    resize_pending: bool,
    rotation_timer: Option<i32>,
    page: Page,
    muted: bool,
    best: i32,
    seed: u32,
    s: Frame,
    queue: Vec<usize>,
    feedback: Feedback,
    lessons: Lessons,
    /// The very first trial still spells out each answer once.
    tutor: bool,
    /// The road hint on show: its lesson and the skill it names.
    hint: Option<(usize, usize)>,
    /// The skill the last prompt named. A verdict must not name another.
    cued: Option<usize>,
    /// Fox Spirit offers explained so far.
    offers: usize,
    book: Mastery,
    selected: usize,
    records: TrialRecords,
    keeper: usize,
    trial: Option<Attempt>,
    last: f64,
    fraction: f64,
}
impl App {
    fn save(&self) {
        self.policy
            .set(save_policy(self.page, self.trial.is_some()));
        self.saved.persist()
    }
    fn count(&self, event: &str) {
        let _ = self.count_play.call1(&J::UNDEFINED, &event.into());
    }
    fn store(&self) {
        if let Some(s) = &self.storage {
            let _ = s.set_item("road:best", &self.best.max(best(s)).to_string());
            let _ = s.set_item("ash:mute", if self.muted { "1" } else { "0" });
            let _ = s.set_item(
                "road:auto",
                if self.dom.auto().checked() { "1" } else { "0" },
            );
            let _ = s.set_item(
                "ash:prompts",
                if self.dom.prompts().checked() { "1" } else { "0" },
            );
            let _ = s.set_item("ash:lessons:1", &self.lessons.encode());
        }
    }
    fn label(&self) {
        let b = self.dom.el("audio");
        attr(
            b,
            "aria-label",
            if self.muted { "Enable sound" } else { "Mute" },
        );
        attr(
            &b.query_selector("use").unwrap_throw().unwrap_throw(),
            "href",
            if self.muted { "#quiet" } else { "#volume" },
        );
    }
    fn mute(&mut self) {
        self.muted = !self.muted;
        self.label();
        self.bridge.enable(!self.muted);
        if !self.muted {
            audio::chime(None)
        }
        self.store();
    }
    fn set_touch(&mut self, touch: bool) {
        self.touch = touch;
        toggle(
            &self.dom.doc.document_element().unwrap_throw(),
            "touch",
            touch,
        );
    }
    fn clear_denial(&mut self) {
        if let Some(i) = self.denied.take() {
            toggle(&self.buttons[i].el, "refused", false)
        }
    }
    fn refuse(&mut self, i: usize, reason: &str) {
        if self.s.tick - self.last_denied < 6 {
            return;
        }
        self.last_denied = self.s.tick;
        self.clear_denial();
        self.denied = Some(i);
        let b = &self.buttons[i].el;
        attr(b, "data-reason", reason);
        toggle(b, "refused", true);
        audio::denied();
    }
    fn cast(&mut self, i: usize) {
        let s = &self.s;
        if self.page != Playing
            || self.s.hp == 0
            || self
                .trial
                .as_ref()
                .is_some_and(|t| t.victory != 0 || s.travel < GATE)
        {
            return;
        }
        self.buttons[i].flash(self.reduced.matches());
        if i < 4 && s.fox_slot == i as i32 && s.fox() {
            if !self.queue.contains(&7) {
                self.queue.insert(0, 7)
            }
            return;
        }
        if self.queue.contains(&i) {
            return;
        }
        if i >= 4 {
            if !self.bridge.can_cast(&s.raw, i) || self.queue.iter().any(|v| (4..7).contains(v)) {
                let reason = if s.signature().is_some() {
                    "Active".into()
                } else {
                    format!("{}%", s.charge)
                };
                return self.refuse(i, &reason);
            }
        } else {
            if s.rattled > BUFFER {
                return self.refuse(i, "Off balance");
            }
            if s.cooldown[i] > BUFFER {
                return self.refuse(i, "Wait");
            }
            if matches!(i, 1 | 2)
                && !(i == 2 && self.queue.contains(&1))
                && !s.enemies.iter().any(|e| self.bridge.can_target(&e, i))
            {
                return self.refuse(i, "No target");
            }
        }
        self.queue.push(i);
    }
    fn next_cast(&mut self) -> Option<usize> {
        let s = &self.s;
        // Recovering from a misjudged skill delays every core skill alike.
        let wait: Vec<i32> = s.cooldown.iter().map(|&n| n.max(s.rattled)).collect();
        dequeue(&mut self.queue, &wait, |i| {
            self.bridge.can_cast(&s.raw, i)
                || (wait.get(i) == Some(&1)
                    && (matches!(i, 0 | 3)
                        || s.enemies.iter().any(|e| self.bridge.can_target(&e, i))))
        })
    }
    fn notice(&mut self, msg: impl ToString, length: f64) {
        self.dom.write("cue", msg);
        self.feedback.until = self.s.tick as f64 + FPS as f64 * length;
    }
    fn feedback(&mut self, prev: &Frame, delays: &[f64]) {
        let (s, f, d) = (&self.s, &mut self.feedback, &self.dom);
        let answered = s.outcomes & outcome::CLEAN != 0
            || [fx::EVADE, fx::PARRY, fx::REFLECT, fx::ROUT]
                .into_iter()
                .any(|k| s.has(k));
        let hurt = s
            .effects
            .iter()
            .any(|e| int(&e, "kind") == fx::HIT && int(&e, "damage") > 0);
        let before = f.chain;
        f.chain = if hurt { 0 } else { before + i32::from(answered) };
        if s.travel < GATE {
            f.gate_hits = 0
        } else if hurt {
            f.gate_hits += 1
        }
        let call = if let Some(call) = streak_call(before, f.chain) {
            Some(call)
        } else if s.has(fx::FOX) && s.combo == 0 {
            Some("Nine Tails!".into())
        } else {
            None
        };
        if let Some(label) = call {
            d.write("chainLabel", label);
            d.hide("chain", false);
            f.streak_until = s.tick + FPS * 8 / 5;
            if !self.reduced.matches() {
                animate(
                    d.el("chain"),
                    310,
                    &[("transform", &["scale(1.04)", "scale(0.98)", "scale(1)"])],
                );
            }
        } else if s.tick >= f.streak_until {
            d.hide("chain", true)
        }
        // Routine refunds and combos show on the skill bar. The banner is for
        // broken seals, and for telling the player why a counter failed.
        let since = |at: Option<i32>| at.is_some_and(|t| s.tick - t < FPS * 2);
        let (recent, told) = (since(f.reaction_at), since(f.misread_at));
        if s.outcomes & outcome::MISREAD != 0 && (s.rattled > prev.rattled || !told) {
            f.misread_at = Some(s.tick);
            let captain = Some(self.bridge.encounter(&prev.enemies)).filter(|e| e.is_truthy());
            let lead = prev.keeper().or_else(|| s.keeper()).or(captain);
            let answer = lead.and_then(|e| answer_slot(int(&e, "move"), int(&e, "chain")));
            let early = if s.rattled > prev.rattled {
                answer == Some(int(&s.raw, "coreCast") as usize)
            } else {
                // The right shield, raised too soon to reflect.
                answer == Some(3) && int(&prev.raw, "dash") == 0
            };
            f.pending.clear();
            f.reaction_at = None;
            f.missed = answer.unwrap_or(usize::MAX);
            f.push(if early { "early" } else { "wrong" });
        }
        if s.outcomes & (outcome::NERVE | outcome::STAGGER) != 0 {
            f.push(if s.outcomes & outcome::STAGGER != 0 {
                "stagger"
            } else if s.has(fx::PARRY) {
                "stand"
            } else {
                "slip"
            });
        }
        let chosen = int(&s.raw, "edge") & !int(&prev.raw, "edge");
        if chosen > 0 {
            f.push(["hurry", "slow", "load", "mend"][chosen.trailing_zeros() as usize]);
        }
        // Once the strike is on its way the banner carries this news.
        if s.keeper().is_some_and(|e| flag(&e, "tell")) {
            f.pending
                .retain(|k| !matches!(*k, "hurry" | "slow" | "load" | "mend"));
        }
        // An unanswered blow names the skill that was missing.
        if s.outcomes & outcome::MISREAD == 0 && !told {
            let blow = s.effects.iter().find(|e| {
                int(&e, "kind") == fx::HIT && int(&e, "damage") * 100 >= s.max_hp * 7
            });
            let foe = blow.and_then(|b| {
                prev.enemies
                    .iter()
                    .find(|e| int(&e, "id") == int(&b, "id"))
            });
            if let Some(slot) =
                foe.and_then(|e| answer_slot(int(&e, "move"), int(&e, "chain")))
            {
                let slot = self.cued.filter(|&i| i < 4).unwrap_or(slot);
                // The blow that just landed outranks anything still on show.
                f.pending.clear();
                f.reaction_at = None;
                f.missed = slot;
                // Missing the window and having nothing to press are different
                // mistakes. Name the one that happened.
                f.push(if prev.cooldown[slot] > 0 { "spent" } else { "late" });
            }
        }
        let impact = |i: usize| s.tick + (delays[i] * FPS as f64).round() as i32;
        if let Some(i) = s.effects.iter().position(|e| int(&e, "kind") == fx::BREAK) {
            f.seal_at = Some(impact(i))
        }
        if f.seal_at == Some(s.tick) {
            let last = s
                .keeper()
                .is_some_and(|e| int(&e, "hp") * 3 <= int(&e, "maxHp"));
            f.push(if last { "last" } else { "seal" })
        }
        // A beaten keeper has the last word. Nothing older is still news.
        if int(&s.raw, "doom") > 0 || s.effects.iter().any(|e| int(&e, "target") == -6) {
            f.pending.clear();
            f.seal_at = None;
            f.reaction_at = None;
            d.write("reactionLabel", "");
        }
        if let Some(key) = f.reaction(s.tick) {
            attr(d.el("reaction"), "data-kind", key);
            let text = if key == "slow" && self.lessons.seen(BREAKS) {
                "Drenched".into()
            } else {
                prompts::reaction(key).unwrap()
            };
            d.write(
                "reactionLabel",
                if matches!(key, "late" | "spent" | "wrong") && f.missed < self.names.len() {
                    format!("{text} · {}", self.names[f.missed])
                } else {
                    text
                },
            );
            if !self.reduced.matches() {
                animate(
                    d.el("reaction"),
                    200,
                    &[
                        ("transform", &["scale(1.14)", "scale(1)"]),
                        ("filter", &["brightness(2)", "brightness(1)"]),
                    ],
                );
            }
        } else if f.reaction_at.is_some_and(|t| {
            // A verdict on the last strike never sits beside the next one.
            let warns = |e: Option<J>| e.is_some_and(|e| flag(&e, "tell"));
            let news = d
                .el("reaction")
                .get_attribute("data-kind")
                .is_some_and(|k| {
                    matches!(
                        k.as_str(),
                        "hurry" | "slow" | "load" | "mend" | "seal" | "last"
                    )
                });
            (s.tick - t) * 100 >= FPS * 90
                || news && warns(s.keeper())
                || s.tick - t >= 10 && warns(s.keeper()) && !warns(prev.keeper())
        }) {
            d.write("reactionLabel", "")
        }
        let chain = prev.keeper().map_or(0, |e| int(&e, "chain"));
        if chain != 0 {
            let dash = int(&s.raw, "dash");
            if let Some(i) = s
                .effects
                .iter()
                .position(|e| self.bridge.stopped(chain, &Array::of1(&e), dash))
            {
                f.cancel_at = impact(i);
                f.cancel_until = f.cancel_at + FPS;
            }
        }
    }
}

// The HUD follows visible impacts. The simulation may already have advanced
// past a seal break while the renderer is still showing its incoming hit.
impl App {
    fn announce(&mut self, lead: &J) {
        let (s, f, d) = (&self.s, &mut self.feedback, &self.dom);
        let rest = !lead.is_truthy() || (!flag(lead, "tell") && !flag(lead, "open"));
        let next = f.herald.update(
            s.stage,
            s.tick,
            s.travel,
            s.boss as i32,
            rest,
            !lead.is_truthy() && s.travel == GATE,
        );
        if next == f.banner {
            return;
        }
        f.banner = next;
        // Leave the outgoing title mounted for the crossfade. The rail
        // owns the background throughout the encounter.
        if next.is_some() {
            d.hide("herald", false);
        }
        attr(d.el("herald"), "aria-hidden", next.is_none());
        d.class("journey", "quiet", next.is_some());
        let Some(e) = next else { return };
        let id = e.keeper as usize;
        d.class("herald", "victory", e.victory);
        d.class("herald", "longName", self.bosses[id].len() >= 11);
        css(d.el("herald"), "--keeper", &portrait(id as u32));
        css(d.el("herald"), "--tone", TONES[id]);
        d.write(
            "ordinal",
            format!(
                "{} {}{}",
                if self.trial.is_some() {
                    "Trial"
                } else {
                    "Gate"
                },
                e.stage,
                if e.victory { " cleared" } else { "" }
            ),
        );
        d.write("keeper", &self.bosses[id]);
        if !e.victory {
            d.write("writ", TITLES[id]);
            audio::challenge(id as f64);
        } else if let Some(t) = &self.trial {
            d.write(
                "writ",
                format!("{} · {}", medal(t.medal), seconds(t.time as f64)),
            );
        } else {
            d.write(
                "writ",
                if f.gate_hits == 0 {
                    "Flawless duel  ·  +30 Mastery XP"
                } else {
                    "+30 Mastery XP  ·  +25% HP"
                },
            )
        }
    }
    fn duel(&mut self, lead: &J, cue: &Cue, broken: bool, quiet: u8) {
        let (s, d, f) = (&self.s, &self.dom, &mut self.feedback);
        let boss = lead.is_truthy();
        let defeated = !boss && s.travel == GATE;
        // Single heavy blows on the first roads use the same panel, so the
        // player learns one language for packs and keepers.
        // The very first road also points out chances to strike.
        let danger = matches!(cue.action.as_deref(), Some("Dodge" | "Parry" | "Guard"));
        let road = !boss
            && !defeated
            && cue.slot.is_some()
            && (s.stage <= if danger { 3 } else { 1 } || d.prompts().checked());
        d.hide("duel", s.hp == 0 || !boss && !defeated && !road);
        // The key stays in the document for assistive tools and captures.
        d.class("duel", "learned", quiet > 0);
        d.class("duel", "mastered", quiet > 1);
        let taught = quiet > 0 || self.lessons.seen(BREAKS);
        if road {
            let slot = cue.slot.unwrap();
            css(d.el("duel"), "--answer", ACCENTS[slot]);
            for (class, on) in [
                ("opening", false),
                ("warning", danger),
                ("chain", false),
                ("waiting", false),
                ("answered", true),
                ("go", danger),
            ] {
                d.class("duel", class, on)
            }
            d.write("key", (slot + 1).to_string());
            d.write("phase", if danger { "Incoming" } else { "Chance" });
            d.write("tip", &cue.message);
            d.fill("clock", 0.);
            return;
        }
        if !boss && !defeated {
            return;
        }
        let open = if boss { int(lead, "open") } else { 0 };
        let tell = boss && flag(lead, "tell");
        let chain = boss && flag(lead, "chain");
        let answer = if tell {
            answer_slot(int(lead, "move"), int(lead, "chain"))
        } else {
            None
        };
        // Between strikes the panel tells what comes next, in the colour that
        // answers it. What to do about that is the player's business.
        let lull = boss && !tell && open == 0 && int(lead, "kind") == 6;
        let omen = if lull { int(&s.raw, "omen") } else { 0 };
        let foretold = (omen > 0)
            .then(|| (int(&s.raw, "omenAnswer") as usize).checked_sub(1))
            .flatten();
        let edge = int(&s.raw, "edge");
        d.class("duel", "choice", boss && !tell);
        // The color of the warning is the color of the skill that answers it.
        css(
            d.el("duel"),
            "--answer",
            answer.or(foretold).map_or("", |i| ACCENTS[i]),
        );
        for (class, on) in [
            ("opening", open > 0 || defeated),
            ("warning", tell),
            ("chain", chain),
            ("waiting", cue.wait.unwrap_or(false)),
            ("answered", answer.or(foretold).is_some()),
            ("go", tell && int(lead, "tell") <= FPS / 2),
        ] {
            d.class("duel", class, on)
        }
        d.write(
            "key",
            cue.slot
                .filter(|_| boss)
                .map(|i| (i + 1).to_string())
                .unwrap_or_default(),
        );
        if defeated {
            d.write("phase", "Defeated");
            d.write("tip", "");
            d.fill("clock", 0.);
            return;
        }
        // A nearer blow can borrow the panel from the captain or the keeper.
        let aside = tell
            && matches!(
                cue.message.as_str(),
                "Dash to dodge" | "Tide to parry" | "Bloom to guard"
            );
        if let Some(slot) = cue.slot.filter(|_| aside || cue.foe.is_some()) {
            css(d.el("duel"), "--answer", ACCENTS[slot]);
        }
        let phase = if aside {
            "Incoming".into()
        } else if tell {
            format!(
                "{}{}",
                // A feint opens like a rush. The false step gives it away.
                prompts::strike_name(
                    if int(lead, "move") == crate::attack::FEINT
                        && int(lead, "tell") > FPS / 2
                        && !d.prompts().checked()
                    {
                        crate::attack::RUSH
                    } else {
                        int(lead, "move")
                    },
                    s.boss
                ),
                if chain { " ×2" } else { "" }
            )
        } else if (f.cancel_at..f.cancel_until).contains(&s.tick) {
            "Chain broken".into()
        } else if broken {
            "Seal broken".into()
        } else if open > 0 {
            "Exposed".into()
        } else if omen > 0 {
            format!("Next: {}", prompts::strike_name(omen, s.boss))
        } else if flag(lead, "retreat") {
            "Retreat".into()
        } else {
            "Guarded".into()
        };
        d.write("phase", phase);
        let shaped = tell && edge & 2 != 0;
        let hint = if shaped {
            // The prompt already says so once the moment comes.
            if taught || cue.slot == Some(2) {
                ""
            } else {
                "or Bolt breaks it"
            }
        } else {
            answer
                .filter(|_| {
                    quiet == 1 && tell && self.trial.is_none() && self.lessons.seen(lesson(lead))
                })
                .map_or("", |i| gamble(int(lead, "move"), i))
        };
        d.class("duel", "shaped", shaped && !hint.is_empty());
        attr(d.el("duel"), "data-gamble", hint);
        let tip = if cue.message == "Riposte" {
            "Auto riposte"
        } else {
            &cue.message
        };
        d.write(
            "tip",
            format!(
                "{}{tip}",
                if self.touch && cue.slot.is_some() {
                    "Tap "
                } else {
                    ""
                }
            ),
        );
        if open > f.opening || open == 0 {
            f.opening = open
        }
        d.fill(
            "clock",
            if tell {
                number(lead, "tell") / number(lead, "windup")
            } else if open > 0 {
                ratio(open, f.opening)
            } else {
                0.
            },
        );
    }
    fn cue(&self, lead: &J, pending: i32, fox_name: &str) -> Cue {
        if pending != 0 {
            return Cue {
                message: match pending {
                    fx::REFLECT => "Reflecting",
                    fx::RIPOSTE => "Riposte",
                    _ => "Striking",
                }
                .into(),
                ..Cue::default()
            };
        }
        let value = self.bridge.prompt(&self.s.raw, lead);
        let slot = get(&value, "slot").as_f64().map(|i| i as usize);
        if !self.dom.prompts().checked() && lead.is_truthy() {
            let tell = flag(lead, "tell");
            let wait = get(&value, "wait").is_truthy();
            let attack = int(lead, "move");
            let sign = answer_slot(attack, int(lead, "chain")).and_then(|i| sign(attack, i));
            if tell && wait && self.s.rattled == 0 && int(lead, "tell") > FPS / 2 {
                if let Some(text) = sign {
                    return Cue {
                        message: text.into(),
                        wait: Some(true),
                        ..Cue::default()
                    };
                }
            }
        }
        if self.s.fox() && slot == Some(self.s.fox_slot as usize) {
            return Cue {
                message: fox_name.into(),
                slot,
                ..Cue::default()
            };
        }
        // The warning wears the colour of the skill the prompt names.
        if let (Some(slot), Some(foe)) = (slot, get(&value, "foe").as_f64()) {
            self.view.reply(foe as i32, slot);
        }
        let action = get(&value, "action").as_string();
        let mut message = get(&value, "message").as_string().unwrap_or_default();
        if action.as_deref() == Some("Heal") {
            message = "Bloom to heal".into()
        } else if message == "Any signature" {
            if let Some(i) = slot {
                message = self.names[i].clone()
            }
        }
        Cue {
            message,
            slot,
            action,
            wait: get(&value, "wait").as_bool(),
            foe: get(&value, "foe").as_f64().map(|i| i as i32),
        }
    }
    /// How much of the prompt the player has outgrown: nothing, the key and
    /// advice, or the name of the move as well.
    fn quiet(&self, lead: &J, cue: &Cue) -> u8 {
        if self.dom.prompts().checked() {
            return 0;
        }
        if !lead.is_truthy() {
            let Some((id, _)) = self.hint else { return 0 };
            return u8::from(id < CHANCE && self.lessons.seen(id))
                + 2 * u8::from(self.lessons.known(id));
        }
        let advice = cue.slot.is_some() || cue.wait.unwrap_or(false);
        if !advice && !flag(lead, "tell") {
            return 0;
        }
        // A duel is read from the keeper. Its briefing has given the answers,
        // and a wrong one is explained afterwards.
        let duel = self.trial.is_some() && !self.tutor && flag(lead, "tell");
        let id = if flag(lead, "tell") {
            lesson(lead)
        } else if flag(lead, "open") {
            0
        } else {
            return 0;
        };
        // One answer learned anywhere is a colour the player can read.
        let read = || {
            flag(lead, "tell")
                && answer_slot(int(lead, "move"), int(lead, "chain"))
                    .is_some_and(|i| self.lessons.reads(i))
        };
        u8::from(duel || self.lessons.seen(id) || read()) + u8::from(self.lessons.known(id))
    }
    fn hud(&mut self) {
        let live = self.bridge.encounter(&self.s.enemies);
        let keeper = if live.is_truthy() && int(&live, "kind") == 6 {
            &live
        } else {
            &J::UNDEFINED
        };
        let state = self.view.boss_state(keeper, self.s.tick);
        let boss = get(&state, "boss");
        let lead = if boss.is_truthy() { &boss } else { &live };
        self.announce(lead);
        let fox_name = if self.s.combo == 2 {
            "Nine Tails"
        } else {
            "Fox Spirit"
        };
        let cue = self.cue(lead, int(&state, "pending"), fox_name);
        self.hint = cue.slot.filter(|_| !lead.is_truthy()).map(|slot| {
            let danger = matches!(cue.action.as_deref(), Some("Dodge" | "Parry" | "Guard"));
            (if danger { ROAD } else { CHANCE } + slot, slot)
        });
        self.cued = cue.slot.filter(|_| cue.wait != Some(true));
        let quiet = self.quiet(lead, &cue);
        self.duel(lead, &cue, flag(&state, "broken"), quiet);
        // What the panel no longer says, the skill bar must not give away.
        let ours = boss.is_truthy() && !flag(&boss, "tell") && int(&state, "pending") == 0;
        let cue = if quiet > 0 || boss.is_truthy() && !flag(&boss, "tell") {
            Cue::default()
        } else {
            cue
        };
        let open = ours && flag(&boss, "open");
        let warned = flag(lead, "tell");
        if self.s.tick - self.last_denied > 15
            || self.s.fox() && self.denied == Some(self.s.fox_slot as usize)
        {
            self.clear_denial()
        }
        let (s, d) = (&self.s, &self.dom);
        let gate = s.travel == GATE;
        d.write("level", s.level);
        d.write("hp", format!("{} / {}", s.hp, s.max_hp));
        d.class("hp", "compact", s.max_hp >= 1000);
        d.class("hud", "low", (s.hp as f64) < s.max_hp as f64 * 0.27);
        d.fill("life", ratio(s.hp, s.max_hp));
        if let Some(t) = &self.trial {
            let goal = target(t.id);
            d.write("meters", hits(t.hits));
            d.write("kills", format!("{} / {goal}s", seconds(t.time as f64)));
            let grade = medal(trials::award(t.id, t.time, t.hits));
            let rank = d.doc.get_element_by_id("trialRank").unwrap_throw();
            attr(&rank, "data-grade", &grade);
            attr(&rank, "aria-label", format!("{grade} pace"));
            let inert = !gate || t.victory != 0;
            if d.el("skills").inert() != inert {
                d.el("skills").set_inert(inert)
            }
            d.fill("xp", (1. - ratio(t.time, goal * FPS)).max(0.));
        } else {
            if s.meters < self.paced || s.hp == 0 {
                self.paced = s.meters;
            } else if self.view.road_runs() || gate {
                self.paced += (s.meters - self.paced).min(1);
            }
            d.write("meters", format!("{} m", self.paced));
            d.write("kills", s.kills);
            d.fill("xp", number(&s.raw, "xp") / number(&s.raw, "goal"));
        }
        d.class("journey", "boss", gate);
        if gate {
            css(
                d.el("enemyFace"),
                "background-position",
                &portrait(s.boss as u32),
            );
            d.write("area", &self.bosses[s.boss]);
            let remaining = if boss.is_truthy() {
                3. * number(&boss, "hp") / number(&boss, "maxHp")
            } else {
                0.
            };
            for (i, id) in ["seal0", "seal1", "seal2"].into_iter().enumerate() {
                let fraction = (remaining - i as f64).clamp(0., 1.);
                d.fill(id, fraction);
                d.class(id, "broken", fraction == 0.);
            }
        } else {
            d.write(
                "area",
                format!(
                    "{} · {}",
                    s.stage,
                    AREAS[(s.stage - 1) as usize % AREAS.len()]
                ),
            );
            d.fill("progress", ratio(s.travel, GATE));
        }
        let tier = if self.trial.is_some() {
            0
        } else {
            (s.stage - 1) / 3
        };
        d.hide("torment", tier == 0);
        d.write(
            "torment",
            if tier > 0 {
                format!("Act {} · Torment {}", roman(tier + 1), roman(tier))
            } else {
                String::new()
            },
        );
        d.hide("rules", s.rules[0] == 0);
        if s.rules[0] != 0 {
            d.write(
                "rules",
                s.rules
                    .iter()
                    .filter(|&&n| n != 0)
                    .map(|&n| self.rules[n].as_str())
                    .collect::<Vec<_>>()
                    .join(" · "),
            )
        }
        // Bonus tips give way to any attack that is on its way.
        let threat = s.enemies.iter().any(|e| int(&e, "tell") > 0);
        // The lit tile says enough after the first two.
        let versed = s.fox() && (self.foxes >= 2 || self.offers > 2) && !d.prompts().checked();
        d.hide(
            "cue",
            s.hp == 0 || gate || threat || versed || !d.el("duel").hidden() && quiet < 2,
        );
        if s.fox() {
            let prefix = ["Dodge", "Parry", "Bolt", "Counter"][s.fox_slot as usize];
            let input = if self.touch {
                "Tap ".into()
            } else {
                format!("Press {} for ", s.fox_slot + 1)
            };
            d.write("cue", format!("{prefix} · {input}{fox_name}"));
            self.feedback.until = (s.tick + 1) as f64;
        } else if s.tick as f64 >= self.feedback.until {
            d.write("cue", "")
        }
        d.hide("upgrade", s.bank == 0);
        if s.bank > 0 {
            d.write(
                "upgradeLabel",
                if s.bank > 1 {
                    format!("Upgrade ×{}", s.bank)
                } else {
                    "Upgrade".into()
                },
            )
        }
        let full = self.bridge.can_cast(&s.raw, 4);
        let sig = s.signature();
        d.class("signatures", "charged", full);
        d.class("charge", "charged", full);
        if let Some(i) = sig {
            d.write("chargeHeading", &self.names[i + 4]);
            d.write("chargeLabel", format!("{}s", countdown(s.active[i])));
            d.fill("energy", ratio(s.active[i], SIGNATURE[i]));
        } else {
            d.write("chargeHeading", if full { "Ready!" } else { "Signature" });
            d.write("chargeLabel", format!("{}%", s.charge));
            d.fill("energy", ratio(s.charge, 100));
        }
        attr(d.el("rankPips"), "data-count", s.combo);
        d.class("rankPips", "lit", s.fox());
        d.class("hud", "stride", int(&s.raw, "stride") > 0);
        d.class("hud", "warned", warned);
        let choice = if open {
            Some(PUNISHES)
        } else if ours && int(&s.raw, "omen") > 0 && int(&s.raw, "edge").count_ones() < 2 {
            Some(prompts::EDGES)
        } else {
            None
        };
        self.skills(&cue, lead.is_truthy(), fox_name, full, sig, choice);
    }
    fn skills(
        &mut self,
        cue: &Cue,
        lead: bool,
        fox_name: &str,
        full: bool,
        sig: Option<usize>,
        choice: Option<[&str; 4]>,
    ) {
        let s = &self.s;
        // The skill the coming strike will need. Spending it is allowed.
        let keep = choice.and((int(&s.raw, "omenAnswer") as usize).checked_sub(1));
        let action = cue.action.as_deref().unwrap_or("");
        let dock = if lead {
            ""
        } else if action == "Combo" {
            "Overload"
        } else {
            action
        };
        for (i, b) in self.buttons.iter_mut().enumerate() {
            let el = &b.el;
            let suggested = cue.slot == Some(i);
            if i >= 4 {
                let running = sig == Some(i - 4);
                toggle(el, "active", running);
                toggle(el, "dormant", !running && !full);
                toggle(el, "prompt", suggested && full);
                text(&b.hint, if suggested && full { dock } else { "" });
                attr(el, "aria-disabled", !full);
                continue;
            }
            let fox = s.fox() && s.fox_slot == i as i32;
            let label = if fox { fox_name } else { &self.names[i] };
            text(&b.caption, label);
            attr(el, "aria-label", label);
            let available = self.bridge.can_cast(&s.raw, i);
            toggle(
                el,
                "combo",
                !fox && i == 2
                    && available
                    && s.enemies
                        .iter()
                        .any(|e| int(&e, "soaked") > 1 && self.bridge.can_target(&e, 2)),
            );
            toggle(
                el,
                "parry",
                !fox && suggested && action.starts_with("Parry"),
            );
            toggle(el, "fox", fox);
            toggle(el, "nine", fox && s.combo == 2);
            let cd = s.cooldown[i];
            let inactive = cd == 0 && !available && s.rattled == 0;
            toggle(el, "reeling", s.rattled > 0);
            toggle(el, "cool", !fox && cd != 0);
            toggle(el, "ready", !fox && available);
            toggle(el, "dormant", !fox && inactive);
            toggle(el, "prompt", !fox && available && suggested);
            let offered = choice.filter(|_| !fox && available);
            toggle(el, "offer", offered.is_some());
            toggle(el, "keep", offered.is_some() && keep == Some(i));
            attr(el, "aria-disabled", !fox && !available);
            if fox {
                b.sweep("--remain", ratio(s.fox_ticks, self.fox_window));
                let press = if self.touch {
                    "Tap".into()
                } else {
                    format!("Press {}", i + 1)
                };
                attr(el, "title", format!("{press} again for a free {label}"));
                text(
                    &b.hint,
                    if lead && cue.slot.is_none() {
                        if self.touch {
                            "Tap again"
                        } else {
                            "Press again"
                        }
                    } else {
                        ""
                    },
                );
                text(&b.timer, "");
            } else {
                text(&b.timer, countdown(cd));
                if b.duration != s.duration[i] {
                    b.duration = s.duration[i];
                    b.tip = spell_tip(i, label, b.duration, "cooldown");
                }
                if inactive {
                    attr(el, "title", format!("No target in range. {}", b.tip))
                } else {
                    attr(el, "title", &b.tip)
                }
                text(
                    &b.hint,
                    if let Some(verbs) = offered {
                        if keep == Some(i) {
                            "Keep"
                        } else {
                            verbs[i]
                        }
                    } else if suggested && available {
                        dock
                    } else {
                        ""
                    },
                );
                if cd != 0 {
                    b.sweep("--sweep", ratio(cd, b.duration).min(1.))
                }
            }
        }
    }
}

fn build_tree(doc: &Document, book: &Mastery, base: &[i32]) {
    let tree = doc.create_element("dialog").unwrap_throw();
    tree.set_id("tree");
    attr(&tree, "aria-labelledby", "treeHeading");
    let twig = |id: usize| {
        let t = talent_details(book, id, false).unwrap();
        let (class, prop) = if id < 4 {
            ("icon", "--pos")
        } else {
            ("twig", "background-position")
        };
        format!(
            r#"<button type="button" data-node="{id}"><span class="seal"><span class="{class}" style="{prop}:{}"></span></span><span>{}</span></button>"#,
            t.art, t.name
        )
    };
    let mut grove = String::new();
    for root in 0..4 {
        let child = root * 2 + 4;
        grove += &format!(
            r#"<div class="branch" role="group" aria-label="{}">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M25 67C25 37 50 47 50 20C50 47 75 37 75 67" vector-effect="non-scaling-stroke"/></svg>
          {}{}{}</div>"#,
            talent_details(book, root, false).unwrap().name,
            twig(root),
            twig(child),
            twig(child + 1)
        );
    }
    tree.set_inner_html(&format!(r#"
      <div class="treeTop">
        <h2 id="treeHeading">Skill tree</h2><strong id="points"></strong>
        <button id="treeBack" aria-label="Close skill tree"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M5 19L19 5"/></svg></button>
        <div class="mastery"><strong id="masteryLevel"></strong><div><i></i></div><span id="masteryXp"></span></div>
      </div>
      <div class="grove">{grove}</div>
      <div class="treeDetail">
        <div aria-live="polite"><strong id="skillName"></strong><p id="skillEffect"></p><p class="baseSpell"></p></div>
        <button id="spend" class="brush"></button><p id="treeHint"></p>
      </div>"#));
    for (i, &ticks) in base.iter().enumerate() {
        let name = talent_details(book, i, false).unwrap().name;
        child(&tree, &format!("[data-node='{i}']")).set_title(&spell_tip(
            i,
            &name,
            ticks,
            "base cooldown",
        ));
    }
    doc.body().unwrap_throw().append_child(&tree).unwrap_throw();
}

fn badge(m: u8) -> String {
    format!(
        r##"<span class="trialMedal m{m}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 1h5l2 5 2-5h5l-4 8H9z"/><circle cx="12" cy="15" r="7"/><path d="M12 11l3 4-3 4-3-4z" fill="#2d1612"/></svg></span>"##
    )
}
/// The medal of the result page: the keeper's portrait set in a cast
/// chrysanthemum, hung on red silk. Three studs stand for the three seals.
fn crest(m: u8) -> String {
    let ray = |n: usize, k: usize| (k as f64 / n as f64 * std::f64::consts::TAU).sin_cos();
    let mut petals = String::new();
    for (n, r, rx, ry, class) in [(24, 82., 9.6, 15., "back"), (24, 75., 8.4, 14., "front")] {
        for k in 0..n {
            let turn = (k as f64 + if class == "back" { 0.5 } else { 0. }) * 360. / n as f64;
            petals += &format!(
                r##"<g class="{class}" transform="rotate({turn} 110 146)"><ellipse cx="110" cy="{:.1}" rx="{rx}" ry="{ry}"/><path d="M110 {:.1}v{:.1}"/></g>"##,
                146. - r,
                146. - r - ry * 0.6,
                ry * 1.1
            )
        }
    }
    let beads: String = (0..40)
        .map(|k| {
            let (s, c) = ray(40, k);
            format!(
                r#"<circle cx="{:.1}" cy="{:.1}" r="2.6"/>"#,
                110. + 65.5 * s,
                146. + 65.5 * c
            )
        })
        .collect();
    let studs: String = [-26, 0, 26]
        .iter()
        .map(|turn| {
            format!(
                r#"<g transform="rotate({turn} 110 146)"><path class="stud" d="M110 208l8 11-8 11-8-11z"/><path class="gem" d="M110 213l4.4 6-4.4 6-4.4-6z"/></g>"#
            )
        })
        .collect();
    format!(
        r##"<span class="trialMedal crest m{m}" aria-hidden="true"><i class="crestFace"></i><svg viewBox="0 0 220 252"><defs>
        <linearGradient id="cast" x1=".15" y1="0" x2=".75" y2="1"><stop offset="0" class="hi"/><stop offset=".42" class="mid"/><stop offset="1" class="lo"/></linearGradient>
        <linearGradient id="castUp" x1=".8" y1="1" x2=".2" y2="0"><stop offset="0" class="hi"/><stop offset=".5" class="mid"/><stop offset="1" class="lo"/></linearGradient>
        <linearGradient id="silk" x1="0" x2="1"><stop offset="0" stop-color="#5d0d1a"/><stop offset=".35" stop-color="#d43a35"/><stop offset=".6" stop-color="#a71d28"/><stop offset="1" stop-color="#4a0916"/></linearGradient>
        <radialGradient id="glaze" cx=".35" cy=".25" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset=".72" stop-color="#0a0408" stop-opacity="0"/><stop offset="1" stop-color="#0a0408" stop-opacity=".78"/></radialGradient>
        <filter id="hammer" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".11 .16" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .0 2.6 0 0 -1.05"/><feComposite in2="SourceAlpha" operator="in" result="pits"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="pits"/></feMerge></filter></defs>
        <g class="cord"><path d="M64 0h34l22 66-18 12z"/><path d="M156 0h-34l-22 66 18 12z"/><path class="thread" d="M71 2l35 68M91 2l22 62M149 2l-35 68M129 2l-22 62"/></g>
        <g filter="url(#hammer)"><g class="petals">{petals}</g>
        <path class="band" fill-rule="evenodd" d="M36 146a74 74 0 1 0 148 0 74 74 0 1 0-148 0M52 146a58 58 0 1 1 116 0 58 58 0 1 1-116 0"/>
        <circle class="lip" cx="110" cy="146" r="59"/><g class="beads">{beads}</g>
        <path class="bail" d="M92 58q18-14 36 0l-5 16h-26z"/></g>
        <circle cx="110" cy="146" r="57" fill="url(#glaze)"/>{studs}</svg></span>"##
    )
}
fn personal_best(r: trials::Record) -> String {
    format!("Best {} · {}", seconds(r.time), medal(r.medal))
}
fn decorate_hint(hint: &str, names: &[String]) -> String {
    // Only interpolate built-in trial copy. Match whole spell names, including
    // multiword signatures, before adding the corresponding atlas icon.
    let mut rest = hint;
    let mut html = String::new();
    while !rest.is_empty() {
        let hit = names
            .iter()
            .enumerate()
            .filter_map(|(i, name)| {
                rest.match_indices(name)
                    .find(|(at, _)| {
                        let word = |c: char| c.is_ascii_alphanumeric() || c == '_';
                        !rest[..*at].ends_with(word) && !rest[*at + name.len()..].starts_with(word)
                    })
                    .map(|(at, _)| (at, i))
            })
            .min();
        let Some((at, i)) = hit else {
            html += rest;
            break;
        };
        html += &rest[..at];
        html += &format!("<strong>{}{}</strong>", icon(i, false), names[i]);
        rest = &rest[at + names[i].len()..];
    }
    html
}
impl App {
    fn training(&self) {
        let d = &self.dom;
        let stats = self.book.stats();
        let labels = d.doc.query_selector_all(".unspent").unwrap_throw();
        for i in 0..labels.length() {
            let label: El = labels.get(i).unwrap_throw().unchecked_into();
            hide(&label, stats.points == 0);
            text(&label, stats.points);
        }
        d.write("trainingRank", format!("Mastery {}", stats.level));
        d.write("trainingProgress", stats.xp_label());
        d.fill("trainingBar", stats.fraction());
    }
    fn render_tree(&self) {
        let d = &self.dom;
        let stats = self.book.stats();
        d.write("points", stats.point_label());
        d.write("masteryLevel", format!("Mastery {}", stats.level));
        d.write("masteryXp", stats.xp_label());
        d.fill("masteryBar", stats.fraction());
        for id in 0..12 {
            let node = child(d.el("tree"), &format!("[data-node='{id}']"));
            let t = talent_details(&self.book, id, self.page == Pause).unwrap();
            attr(&node, "data-state", &t.state);
            attr(&node, "aria-pressed", id == self.selected);
            attr(&node, "aria-label", format!("{}, {}", t.name, t.state));
            if id == self.selected {
                d.write("skillName", t.title);
                d.write("skillEffect", t.effect);
                d.write("baseSpell", node.title());
                d.write("treeHint", t.hint);
                d.el("spend")
                    .unchecked_ref::<HtmlButtonElement>()
                    .set_disabled(t.disabled);
                d.write("spend", t.button);
                d.class("spend", "refund", t.state == "learned");
            }
        }
    }
    fn open_tree(&mut self) {
        self.book.sync();
        self.render_tree();
        let tree = self.dom.dialog("tree");
        tree.show_modal().unwrap_throw();
        tree.set_scroll_top(0);
    }
    fn trial_button(&self, id: usize) -> El {
        self.dom
            .el("trialRoster")
            .children()
            .item(id as u32)
            .unwrap_throw()
            .unchecked_into()
    }
    fn select_trial(&mut self, id: usize) {
        self.keeper = id;
        for i in 0..self.bosses.len() {
            attr(&self.trial_button(i), "aria-pressed", i == id)
        }
        let detail = self.dom.el("trialDetails");
        css(detail, "--face", &portrait(id as u32));
        let hint = decorate_hint(&trials::trial_hint(id).unwrap(), &self.names);
        let best = self
            .records
            .get(id)
            .map(personal_best)
            .or_else(|| {
                self.records
                    .legacy(id)
                    .map(|r| format!("Earlier rules: {} · {}", seconds(r.time), medal(r.medal)))
            })
            .unwrap_or_else(|| "Fixed gear · Full charge".into());
        detail.set_inner_html(&format!(
            r#"
          <div class="trialIllustration"></div><h3>{}</h3>
          <p class="trialTip">{hint}</p>
          <p class="trialGoal">{}Gold · {}s or less · No hits</p>
          <p class="trialBest">{best}</p>"#,
            self.bosses[id],
            badge(3),
            target(id)
        ));
    }
    fn open_trials(&mut self) {
        let mut won = 0;
        for (id, name) in self.bosses.iter().enumerate() {
            let best = self.records.get(id);
            if best.is_some() {
                won += 1
            }
            let button = self.trial_button(id);
            button.set_inner_html(&format!(
                r#"<span class="trialIcon"></span><span class="trialName">{name}</span>{}"#,
                best.map(|r| badge(r.medal)).unwrap_or_default()
            ));
            attr(
                &button,
                "aria-label",
                format!(
                    "{name}{}",
                    best.map(|r| format!(" · {}", medal(r.medal)))
                        .unwrap_or_default()
                ),
            );
        }
        self.dom
            .write("wonTrials", format!("{won} / {}", self.bosses.len()));
        self.select_trial(self.keeper);
        self.dom.dialog("trials").show_modal().unwrap_throw();
        focus(&self.trial_button(self.keeper));
    }
    fn trial_summary(&mut self) {
        let t = self.trial.as_ref().unwrap();
        let best = self
            .records
            .get(t.id)
            .map(|r| format!("<p>{}</p>", personal_best(r)))
            .unwrap_or_default();
        let prize = if t.victory != 0 {
            crest(t.medal)
        } else {
            String::new()
        };
        self.dom.el("actions").set_inner_html(&format!(
            r#"<div class="trialResult" style="--face:{}">
          <span class="trialIcon"></span><div><strong>{}</strong>
          <p>{} · {}</p>{best}</div>{prize}
        </div><p class="trialTip">{}</p>"#,
            portrait(t.id as u32),
            self.bosses[t.id],
            seconds(t.time as f64),
            hits(t.hits),
            t.tip()
        ));
    }
    fn summary(&self) {
        let (s, d) = (&self.s, &self.dom);
        let cleared = s.stage - 1;
        d.write(
            "gateCount",
            format!(
                "{cleared} gate{} cleared",
                if cleared == 1 { "" } else { "s" }
            ),
        );
        d.write(
            "upNext",
            format!("Gate {} · {}", s.stage, self.bosses[s.boss]),
        );
        let mut roster = String::new();
        for (id, name) in self.bosses.iter().enumerate() {
            let beaten = if id < cleared as usize { " beaten" } else { "" };
            let current = if id == s.boss { " current" } else { "" };
            let face = portrait(id as u32);
            roster += &format!(
                r#"<div class="seal{beaten}{current}" title="{name}" style="background-position:{face}"></div>"#
            );
        }
        d.el("roster").set_inner_html(&roster);
        let totals: String = [
            (format!("{} m", s.meters), "Distance"),
            (s.kills.to_string(), "Slain"),
            (s.level.to_string(), "Run level"),
            (
                format!("+{}", run_xp(s.kills as f64, s.stage as f64)),
                "Mastery XP",
            ),
        ]
        .into_iter()
        .map(|(v, k)| format!("<span><strong>{v}</strong>{k}</span>"))
        .collect();
        d.el("totals").set_inner_html(&totals);
    }
    fn dialog(&mut self, page: Page, heading: &str, sub: &str, ok: &str, cancel: &str) {
        self.page = page;
        self.queue.clear();
        self.bridge.enable(false);
        let d = &self.dom;
        d.write("heading", heading);
        d.write("sub", sub);
        let stats = self.trial.is_none() && matches!(page, Pause | Dead);
        d.hide("training", !stats);
        d.hide("summary", !stats);
        d.hide("guide", page != Pause);
        attr(d.el("panel"), "data-page", page.name());
        if stats {
            self.training();
            self.summary()
        }
        d.el("actions").set_inner_html("");
        d.hide(
            "autoLabel",
            self.trial.is_some() || !matches!(page, Pause | Learn | Upgrade),
        );
        d.hide("promptsLabel", !matches!(page, Pause | Learn | Guide));
        d.hide("ok", ok.is_empty());
        d.write("ok", ok);
        d.write("cancel", cancel);
        let p = d.dialog("panel");
        if !p.open() {
            p.show_modal().unwrap_throw()
        }
        d.el("panelScroll").set_scroll_top(0);
        if !ok.is_empty() {
            focus(d.el("ok"))
        }
        self.save();
    }
    fn show_title(&mut self) {
        if self.locked {
            self.unlock()
        }
        self.trial = None;
        self.page = Title;
        self.bridge.enable(false);
        let d = &self.dom;
        d.dialog("panel").close();
        d.hide("hud", true);
        d.hide("pause", true);
        d.hide("title", false);
        self.training();
        d.hide("record", self.best == 0);
        d.write("record", format!("Best distance  ·  {} m", self.best));
        self.save();
    }
    fn pause(&mut self) {
        if !matches!(self.page, Playing | Quit | Guide) {
            return;
        }
        if self.trial.is_some() {
            self.dialog(Pause, "Trial paused", "", "Resume", "Choose keeper");
            self.trial_summary();
            return;
        }
        self.dialog(Pause, "Paused", "", "Resume", "End run");
        let mut html = String::new();
        for n in self.s.rules {
            if n != 0 {
                html += &format!(
                    r#"<div class="rule"><strong>{} · </strong>{}</div>"#,
                    self.rules[n], self.descriptions[n]
                )
            }
        }
        let mut build = String::new();
        for (i, &rank) in self.s.ranks.iter().enumerate() {
            if rank > 0 {
                let icon = portrait(i as u32);
                let name = UPGRADES[i].0;
                build += &format!(
                    r#"<span><i class="perk" style="background-position:{icon}"></i>{name} <b>{rank}</b></span>"#
                );
            }
        }
        if !build.is_empty() {
            html += &format!(r#"<div class="build">{build}</div>"#)
        }
        self.dom.el("actions").set_inner_html(&html);
    }

    fn help(&mut self) {
        let paused = self.page == Pause;
        let trial = self.trial.is_some();
        let intro = if trial {
            "Each warning has one right skill. Use it in the last half second, then strike the opening. Break three seals to win. Your first signature is ready."
        } else {
            "Your hero runs and attacks automatically. The skills are yours. Save them for warnings, because each keeper strike has one right answer. Scatter a formation for +4 XP."
        };
        self.dialog(
            if paused { Guide } else { Learn },
            "How to play",
            intro,
            if paused { "Resume" } else { "Start run" },
            if paused { "Back to pause" } else { "Back" },
        );
        let ranks = if trial {
            vec![0; 12]
        } else if paused {
            list(&self.sim.save(), "talents")
                .iter()
                .map(|r| r.as_f64().unwrap_or_default() as u8)
                .collect()
        } else {
            self.book.stats().ranks()
        };
        let row = |i: usize| {
            let time = if i >= 4 {
                ratio(SIGNATURE[i - 4], FPS).to_string()
            } else if paused {
                format!("{:.1}", ratio(self.s.duration[i], FPS))
            } else {
                (ratio(self.base[i], FPS)
                    - if i == 0 || i == 2 {
                        ranks[i] as f64
                    } else {
                        0.
                    })
                .to_string()
            };
            let desc = if i == 3 {
                let heal = (40 + 15 * ranks[10]) as f64
                    / if paused && self.s.rules.contains(&2) {
                        2.
                    } else {
                        1.
                    };
                format!(
                    "Heal {}% on the cast and {}% more when it stops a hit. Reflects orbs, waves, volleys and barrages. Guards for {}s. {BLOOM}",
                    heal / 4.,
                    heal * 0.75,
                    2 + ranks[3]
                )
            } else {
                description(i)
            };
            format!(
                r#"<div class="row">{}<div><strong>{} · {time}s</strong>{desc}</div></div>"#,
                icon(i, false),
                self.names[i]
            )
        };
        let chapter = |title: &str, copy: &str| {
            format!(r#"<div class="chapter"><strong>{title}</strong>{copy}</div>"#)
        };
        let mut html: String = (0..4).map(row).collect();
        html += &chapter(
            "Read the keeper",
            "Dash through lunges and Skyfall, break slams and frost with Tide and reflect anything thrown with Bloom. Wait for the last half second. The right counter refunds half its cooldown and opens the keeper. Too early or the wrong skill leaves you off balance for a second, with only signatures to save you. On later seals a countered keeper strikes once more and needs a different skill.",
        );
        html += &chapter(
            "Chain your skills",
            "Pair two different core skills within 2.6s for Resonance Surge. The pulse hits nearby foes, cuts active cooldowns by 0.35s and grants 6 Signature charge. Parry with Tide, then cast Bolt within 0.6s for Overload. Tide then Dash breaks a dark ritual. Bolt scatters Crossfire in its last 0.8s.",
        );
        let fox = if self.touch {
            "Tap the glowing fox"
        } else {
            "Press the same skill key again"
        };
        html += &chapter(
            "Fox Spirit",
            &format!("Dodge at the last instant, parry with Tide, trigger Overload, block or reflect with Bloom or scatter a formation. {fox} before the ring runs out. Your cooldown keeps ticking. Three calls in a row unleash Nine Tails for double damage. Miss a call and the chain resets."),
        );
        let cast = if self.touch {
            "tap a signature"
        } else {
            "press 5, 6 or 7"
        };
        html += &chapter(
            "Signatures",
            &format!("Hits, kills and counters fill one shared meter. At 100%, {cast} to cast. Any signature breaks a dark ritual. Only Surge bonuses charge the meter during a signature."),
        );
        html.extend((4..7).map(row));
        if !trial {
            html += &chapter(
                "Gate rules",
                "From gate 4, scatter a formation for Torment Surge, an extra 4 run XP and 4 Signature charge. Each three-gate act raises the tier. Special rules start at gate 10 and stack from gate 37. Pause to check their effects.",
            );
        }
        html += &chapter(
            "Gate Trials",
            "Choose a keeper from the title screen for a timed duel with fixed gear. Win for bronze. Finish on time or without taking a hit for silver. Do both for gold. Medals from the earlier combat rules are kept separately. Trials save medals and times separately from road progress.",
        );
        let controls = if self.touch {
            "Tap a skill to cast. Pause is at the top right."
        } else {
            "Press 1–7 to cast. Press P to pause."
        };
        let extra = if trial {
            "Reloading ends the trial."
        } else if self.touch {
            "Tap Upgrade to choose a perk."
        } else {
            "Press U to upgrade and 1–3 to choose."
        };
        html += &chapter("Controls", &format!("{controls} {extra}"));
        self.dom.el("actions").set_inner_html(&html);
    }
    fn apply(&mut self, i: usize) {
        let id = self.s.choices[i] as usize;
        if self.sim.choose(i) {
            self.s = Frame::read(&self.sim);
            self.notice(format!("↑ {}", UPGRADES[id].0), 1.65);
        }
    }
    fn resume(&mut self) {
        self.count("start");
        while self.dom.auto().checked() && self.s.bank > 0 && self.s.hp > 0 {
            self.apply(0)
        }
        self.page = Playing;
        self.dom.dialog("panel").close();
        self.last = 0.;
        self.fraction = 0.;
        if let Some(active) = self
            .dom
            .doc
            .active_element()
            .and_then(|e| e.dyn_into::<El>().ok())
        {
            let _ = active.blur();
        }
        self.bridge.enable(!self.muted);
        self.hud();
        self.save();
    }
    fn earn(&mut self) -> bool {
        self.book
            .earn(self.s.kills as f64, self.s.stage as f64, self.seed as f64)
            > 0
    }
    fn start(&mut self, restore: bool, keeper: Option<usize>) {
        if !restore {
            self.prefer_landscape()
        }
        self.trial = keeper.and_then(trials::attempt);
        self.tutor = keeper == Some(0) && (0..9).all(|id| self.records.get(id).is_none());
        self.hint = None;
        self.dom.class("hud", "trial", keeper.is_some());
        self.dom.el("skills").set_inert(false);
        if let Some(id) = keeper {
            self.sim.start_trial(id)
        } else if restore {
            self.seed = number(&self.sim.save(), "seed") as u32
        } else {
            self.book.sync();
            self.seed = (js_sys::Math::random() * 4294967296.) as u32;
            self.sim.reset(self.seed, &self.book.stats().ranks());
        }
        self.feedback = Feedback::default();
        self.dom.hide("chain", true);
        self.dom.write("reactionLabel", "");
        self.clear_denial();
        self.last_denied = -20;
        self.dom.hide("herald", true);
        self.dom.class("journey", "quiet", false);
        self.s = Frame::read(&self.sim);
        if keeper.is_none() {
            self.earn();
        }
        self.queue.clear();
        self.view.reset_view();
        self.dom.hide("title", true);
        self.dom.hide("hud", false);
        self.dom.hide("pause", false);
        if keeper.is_some() {
            self.bridge.enable(!self.muted)
        }
        self.hud();
        self.view.paint(&self.s.raw, 0., 0.);
        if restore {
            self.page = Playing;
            self.pause()
        } else {
            self.resume();
            if keeper.is_none() {
                audio::chime(None)
            }
        }
    }
    fn pick(&mut self, i: usize) {
        if self.page != Upgrade || self.s.bank == 0 || i >= self.s.choices.len() {
            return;
        }
        self.apply(i);
        self.resume();
        audio::chime(None);
    }
    fn choose(&mut self) {
        if self.page != Playing || self.s.bank == 0 || self.s.hp == 0 {
            return;
        }
        let more = if self.s.bank > 1 {
            format!(" · {} available", self.s.bank)
        } else {
            String::new()
        };
        self.dialog(
            Upgrade,
            &format!("Run level {}", self.s.level),
            &format!("Choose an upgrade for this run{more}"),
            "",
            "Decide later",
        );
        let mut html = String::new();
        for (i, &n) in self.s.choices.iter().enumerate() {
            let id = n as usize;
            let (name, _, cap) = UPGRADES[id];
            let color = ["#61cfff", "#ffca63", "#ff5461"][i];
            let rank = self.s.ranks[id] + 1;
            let icon = portrait(id as u32);
            let detail = perk(id, rank);
            let key = i + 1;
            html += &format!(
                r#"<button class="choice" data-pick="{i}" style="--choice:{color}"><span class="perk" style="background-position:{icon}"></span>
                <span><strong>{name} <em>Rank {rank}/{cap}</em></strong>{detail}</span><kbd>{key}</kbd></button>"#
            );
        }
        let actions = self.dom.el("actions");
        actions.set_inner_html(&html);
        focus(&child(actions, "button"));
    }
    fn finish(&mut self) {
        self.count("finish");
        let mut won = false;
        if let Some(t) = &self.trial {
            won = t.victory != 0;
            let heading = if won {
                format!("{} medal", medal(t.medal))
            } else {
                "Trial failed".into()
            };
            self.dialog(Result, &heading, "", "Retry", "Choose keeper");
            self.trial_summary();
        } else {
            let record = self.s.meters > self.best;
            self.best = self.best.max(self.s.meters);
            self.store();
            self.dialog(
                Dead,
                if record { "New record" } else { "Run ended" },
                "",
                "Run again",
                "Main menu",
            );
            self.dom
                .write("actions", format!("Best distance · {} m", self.best));
        }
        self.bridge.enable(!self.muted);
        audio::chime(Some(won));
    }
    fn back(&mut self) {
        match self.page {
            Playing | Quit | Guide => self.pause(),
            Pause | Upgrade => self.resume(),
            Learn | Dead | Result => self.show_title(),
            Title => (),
        }
    }
    fn confirm(&mut self) {
        match self.page {
            Result => self.start(false, self.trial.as_ref().map(|t| t.id)),
            Pause | Quit | Guide => self.resume(),
            Title | Dead | Learn => self.start(false, None),
            _ => (),
        }
    }
    fn cancel(&mut self) {
        match self.page {
            Pause | Result if self.trial.is_some() => {
                self.show_title();
                self.open_trials()
            }
            Pause => self.dialog(
                Quit,
                "End this run?",
                "You keep your mastery XP. Run upgrades will reset.",
                "Keep running",
                "End run",
            ),
            Guide => self.pause(),
            Upgrade => self.resume(),
            _ => self.show_title(),
        }
    }
    fn tick(&mut self) {
        let skill = self.next_cast();
        self.sim.advance(skill.map_or(-1, |i| i as i32));
        let prev = std::mem::replace(&mut self.s, Frame::read(&self.sim));
        let delays: Vec<f64> = self
            .view
            .update(&self.s.raw, &prev.raw)
            .iter()
            .map(|v| v.as_f64().unwrap_or_default())
            .collect();
        self.feedback(&prev, &delays);
        self.learn(&prev, skill);
        self.offers += usize::from(self.s.fox() && !prev.fox());
        audio::score(&self.s.raw, Some(delays));
        if self.s.hp == 0 {
            // Hold the road while the runner falls. Nothing covers it yet.
            self.queue.clear();
            if prev.hp == 0 {
                self.hud();
                if int(&self.s.raw, "fallen") >= FALL_TICKS {
                    self.finish()
                }
                return;
            }
        }
        if let Some(t) = &mut self.trial {
            let s = &self.s;
            t.observe_frame(
                s.tick,
                s.travel,
                s.hp,
                s.effects.iter().map(|e| {
                    (
                        int(&e, "kind") == fx::HIT && int(&e, "damage") > 0,
                        int(&e, "target"),
                    )
                }),
            );
            if t.victory == s.tick {
                self.queue.clear();
                self.records.record(t.id, t.time as f64, t.medal);
            }
            if self
                .feedback
                .banner
                .is_some_and(|b| b.victory && s.tick >= b.end)
            {
                self.finish();
                return;
            }
            self.hud();
            return;
        }
        if skill.is_some_and(|i| i < 4 && self.s.cooldown[i] == 0) {
            self.notice(
                if self.s.keeper().is_some_and(|e| !flag(&e, "open")) {
                    "Guarded · Wait for an opening"
                } else {
                    "No target in range"
                },
                0.8,
            );
        }
        if self.s.has(fx::FOX) {
            self.foxes += 1;
            self.notice(
                if self.s.combo == 0 {
                    "Nine Tails · Double damage".into()
                } else {
                    format!("Fox Spirit · {} / 3", self.s.combo)
                },
                1.65,
            )
        }
        if self.s.has(fx::EVADE) {
            self.notice(
                if self.s.outcomes & outcome::PERFECT != 0 {
                    "Perfect dodge · +8% HP"
                } else {
                    "Dodge"
                },
                1.3,
            );
        }
        if self.s.has(fx::REFLECT) {
            self.notice("Reflected", 1.)
        }
        let pace = |f: &Frame| int(&f.raw, "stride");
        if pace(&prev) <= 0 && pace(&self.s) > 0 {
            self.notice("In stride · Faster road and blade", 1.5)
        }
        if self.s.level > prev.level {
            if self.dom.auto().checked() {
                self.apply(0)
            } else {
                self.notice(format!("Level {}!", self.s.level), 1.65)
            }
            audio::chime(None);
        }
        let levelled = self.earn();
        if self.s.outcomes & outcome::TORMENT != 0 {
            self.notice(
                format!(
                    "Torment Surge · +8 XP · +4 charge{}",
                    if levelled { " · Mastery up" } else { "" }
                ),
                1.4,
            );
        } else if self
            .s
            .effects
            .iter()
            .any(|e| int(&e, "kind") == fx::ROUT && int(&e, "target") > 0)
        {
            self.notice(
                if levelled {
                    "Pack scattered · Mastery up"
                } else {
                    "Pack scattered · +4 run XP"
                },
                1.4,
            );
        } else if levelled {
            self.notice("Mastery up · +1 skill point", 2.)
        }
        self.hud();
    }
    fn learn(&mut self, prev: &Frame, skill: Option<usize>) {
        let s = &self.s;
        let known = self.lessons.clone();
        if s.outcomes & outcome::STAGGER != 0 {
            self.lessons.mark(BREAKS, true)
        }
        if let Some((id, slot)) = self.hint {
            if id >= CHANCE {
                if skill == Some(slot) {
                    self.lessons.mark(id, true)
                }
            } else {
                let met = [fx::EVADE, fx::PARRY, fx::HIT, fx::REFLECT];
                let hurt = |e: &J| int(e, "kind") == fx::HIT && int(e, "damage") > 0;
                if s.effects.iter().any(|e| hurt(&e)) {
                    self.lessons.mark(id, false)
                } else if slot != 2 && s.has(met[slot]) {
                    self.lessons.mark(id, true)
                }
            }
        }
        if known != self.lessons {
            self.store()
        }
        let s = &self.s;
        let lead = self.bridge.encounter(&prev.enemies);
        if !lead.is_truthy() || !flag(&lead, "tell") {
            if s.has(fx::BREAK) {
                self.lessons.mark(0, true)
            }
            return;
        }
        let id = int(&lead, "id");
        let event = |kind: i32| {
            s.effects
                .iter()
                .any(|e| int(&e, "kind") == kind && int(&e, "id") == id && int(&e, "damage") >= 0)
        };
        let landed = s.effects.iter().any(|e| {
            int(&e, "kind") == fx::HIT && int(&e, "id") == id && int(&e, "damage") > 0
        });
        let known = self.lessons.clone();
        if landed || s.outcomes & outcome::MISREAD != 0 {
            self.lessons.mark(lesson(&lead), false)
        } else if s.outcomes & outcome::CLEAN != 0 || (flag(&lead, "leader") && event(fx::ROUT)) {
            self.lessons.mark(lesson(&lead), true)
        }
        if known != self.lessons {
            self.store()
        }
    }
    fn frame(&mut self, ms: f64) {
        if std::mem::take(&mut self.resize_pending) {
            self.view.resize();
            if self.page != Playing && !self.dom.el("hud").hidden() {
                self.view.paint(&self.s.raw, 0., 0.)
            }
        }
        let dt = frame_delta(self.last, ms);
        self.last = ms;
        if self.page == Playing {
            self.fraction += dt * FPS as f64;
            while self.fraction >= 1. && self.page == Playing {
                self.fraction -= 1.;
                self.tick()
            }
            self.view.paint(&self.s.raw, self.fraction, dt);
        } else if self.page == Result && self.trial.as_ref().is_some_and(|t| t.victory != 0) {
            // The stage lives on behind the medal. The record is already set.
            self.fraction += dt * FPS as f64;
            while self.fraction >= 1. {
                self.fraction -= 1.;
                self.sim.advance(-1);
                let prev = std::mem::replace(&mut self.s, Frame::read(&self.sim));
                self.view.update(&self.s.raw, &prev.raw);
            }
            self.view.paint(&self.s.raw, self.fraction, dt);
        } else if matches!(self.page, Title | Learn) {
            self.view.title(ms / 1000.)
        }
    }
}

// A stalled RAF has no intervening paints. Discard excess wall time here,
// before both the fixed-step simulation and the fractional render clock.
pub(crate) fn frame_delta(last: f64, ms: f64) -> f64 {
    if last == 0. {
        return 0.;
    }
    ((ms - last) / 1000.).clamp(0., 0.040)
}

// One controller and animation callback per document. Event targets retain
// their JS closures. Replaced menu content uses delegated click handlers.
thread_local! {
    static APP: RefCell<Option<App>> = const { RefCell::new(None) };
    static RAF: Closure<dyn FnMut(f64)> = Closure::new(|ms| {
        with_app(|a| {
            a.frame(ms);
            request_frame(&a.window);
        });
    });
    static RESIZE: Closure<dyn FnMut()> = Closure::new(|| with_app(|a| a.resize_pending = true));
}
fn with_app(f: impl FnOnce(&mut App)) {
    APP.with_borrow_mut(|slot| f(slot.as_mut().unwrap_throw()))
}
fn request_frame(window: &Window) {
    RAF.with(|cb| {
        window
            .request_animation_frame(cb.as_ref().unchecked_ref())
            .unwrap_throw()
    });
}
fn listen(
    target: &EventTarget,
    event: &str,
    capture: bool,
    handler: impl Fn(&mut App, Event) + 'static,
) {
    let cb = Closure::<dyn Fn(Event)>::new(move |e| with_app(|a| handler(a, e))).into_js_value();
    target
        .add_event_listener_with_callback_and_bool(event, cb.unchecked_ref(), capture)
        .unwrap_throw();
}
fn best(storage: &Storage) -> i32 {
    storage
        .get_item("road:best")
        .ok()
        .flatten()
        .and_then(|s| s.parse().ok())
        .unwrap_or_default()
}

impl App {
    fn unlock(&mut self) {
        self.locked = false;
        if let Some(o) = &self.orientation {
            let _ = o.unlock();
        }
    }
    fn prefer_landscape(&self) {
        if self.locked || !self.coarse.matches() {
            return;
        }
        let Some(o) = &self.orientation else { return };
        // Unsupported, fullscreen-only and denied locks must all allow play.
        if !get(o, "lock").is_function() {
            return;
        }
        if let Ok(promise) = o.lock(OrientationLockType::Landscape) {
            let success = Closure::once_into_js(|| {
                with_app(|a| {
                    if a.page == Title {
                        a.unlock()
                    } else {
                        a.locked = true
                    }
                })
            });
            let failure = Closure::once_into_js(|| {});
            promise
                .unchecked_ref::<LockPromise>()
                .then(success.unchecked_ref(), failure.unchecked_ref());
        }
    }
    fn rotation(&mut self) {
        self.resize_pending = true;
        if let Some(timer) = self.rotation_timer.take() {
            self.window.clear_timeout_with_handle(timer)
        }
        // Browser chrome may settle well after the first layout pass.
        self.rotation_timer = RESIZE.with(|cb| {
            self.window
                .set_timeout_with_callback_and_timeout_and_arguments_0(
                    cb.as_ref().unchecked_ref(),
                    250,
                )
                .ok()
        });
    }
    fn key(&mut self, e: &KeyboardEvent) {
        let d = &self.dom;
        if d.dialog("tree").open() || e.repeat() || e.meta_key() || e.ctrl_key() || e.alt_key() {
            return;
        }
        let key = e.key().to_lowercase();
        if d.dialog("trials").open() {
            return;
        }
        let slot = key
            .parse::<usize>()
            .ok()
            .filter(|i| (1..=7).contains(i))
            .map(|i| i - 1);
        if slot.is_some() || matches!(key.as_str(), "p" | "u" | "m" | "enter" | " ") {
            // A phone with a keyboard still shows tiles without numbers.
            self.set_touch(self.coarse.matches())
        }
        match key.as_str() {
            "p" | "escape" => {
                e.prevent_default();
                self.back()
            }
            "m" => self.mute(),
            "u" => self.choose(),
            "enter"
                if !self.dom.dialog("panel").open()
                    && !self
                        .dom
                        .doc
                        .active_element()
                        .is_some_and(|el| el.matches("button,a,input").unwrap_or(false)) =>
            {
                self.confirm()
            }
            _ => {
                if let Some(i) = slot {
                    if self.page == Upgrade && i < 3 {
                        self.pick(i)
                    } else {
                        self.cast(i)
                    }
                }
            }
        }
    }
    fn challenge(&mut self) {
        self.dom.dialog("trials").close();
        self.start(false, Some(self.keeper));
    }
    fn bind(&self) {
        let d = &self.dom;
        let w = &self.window;
        listen(w, "pointerdown", true, |a, e| {
            let e = e.unchecked_ref::<PointerEvent>();
            a.set_touch(matches!(e.pointer_type().as_str(), "touch" | "pen"));
        });
        for (i, b) in self.buttons.iter().enumerate() {
            listen(&b.el, "pointerdown", false, move |a, e| {
                if e.unchecked_ref::<PointerEvent>().button() == 0 {
                    a.cast(i)
                }
            });
            listen(&b.el, "click", false, move |a, e| {
                if e.unchecked_ref::<MouseEvent>().detail() == 0 || !flag(&a.window, "PointerEvent")
                {
                    a.cast(i)
                }
            });
        }
        let click = |id: &str, action: fn(&mut App)| {
            listen(d.el(id), "click", false, move |a, _| action(a))
        };
        click("cancel", Self::cancel);
        click("begin", Self::confirm);
        click("ok", Self::confirm);
        click("audio", Self::mute);
        click("pause", Self::pause);
        click("help", Self::help);
        click("guide", Self::help);
        click("upgrade", Self::choose);
        click("openTree", Self::open_tree);
        click("panelTree", Self::open_tree);
        click("treeBack", |a| a.dom.dialog("tree").close());
        click("spend", |a| {
            a.selected = activate_talent(&mut a.book, a.selected).unwrap();
            a.render_tree();
        });
        for id in 0..12 {
            let node = child(d.el("tree"), &format!("[data-node='{id}']"));
            listen(&node, "click", false, move |a, _| {
                a.selected = id;
                a.render_tree()
            });
        }
        listen(d.el("tree"), "close", false, |a, _| a.training());
        click("openTrials", Self::open_trials);
        click("trialClose", |a| a.dom.dialog("trials").close());
        click("challenge", Self::challenge);
        for id in 0..self.bosses.len() {
            let b: El = d
                .doc
                .create_element("button")
                .unwrap_throw()
                .unchecked_into();
            css(&b, "--face", &portrait(id as u32));
            listen(&b, "click", false, move |a, _| a.select_trial(id));
            d.el("trialRoster").append_child(&b).unwrap_throw();
        }
        listen(d.el("trials"), "keydown", false, |a, e| {
            let key = e.unchecked_ref::<KeyboardEvent>().key();
            if let Some(next) = trials::trial_selection(a.keeper, &key) {
                e.prevent_default();
                a.select_trial(next);
                let _ = a.trial_button(next).focus();
            } else if key == "Enter"
                && a.dom.doc.active_element() == Some(a.trial_button(a.keeper).into())
            {
                e.prevent_default();
                a.challenge();
            }
        });
        listen(d.el("auto"), "change", false, |a, _| a.store());
        listen(d.el("prompts"), "change", false, |a, _| a.store());
        listen(d.el("actions"), "click", false, |a, e| {
            let index = e
                .target()
                .and_then(|t| t.dyn_into::<Element>().ok())
                .and_then(|el| el.closest("[data-pick]").ok().flatten())
                .and_then(|b| b.get_attribute("data-pick"))
                .and_then(|s| s.parse().ok());
            if let Some(i) = index {
                a.pick(i)
            }
        });
        listen(d.el("panel"), "cancel", false, |a, e| {
            e.prevent_default();
            a.back()
        });
        listen(d.el("panelScroll"), "scroll", false, |a, _| a.dom.scroll());
        let scroll = Closure::<dyn Fn()>::new(|| with_app(|a| a.dom.scroll())).into_js_value();
        let observer = ResizeObserver::new(scroll.unchecked_ref()).unwrap_throw();
        observer.observe(d.el("panelScroll"));
        observer.observe(d.el("details"));
        listen(d.el("panelButtons"), "keydown", false, |a, e| {
            let scroll = a.dom.el("panelScroll");
            if scroll.tab_index() == 0
                && matches!(
                    e.unchecked_ref::<KeyboardEvent>().key().as_str(),
                    "ArrowUp" | "ArrowDown" | "Home" | "End" | "PageUp" | "PageDown"
                )
            {
                focus(scroll)
            }
        });
        listen(w, "keydown", false, |a, e| a.key(e.unchecked_ref()));
        listen(&d.doc, "visibilitychange", false, |a, _| {
            if a.dom.doc.hidden() {
                if a.page == Playing {
                    a.pause()
                }
                a.bridge.enable(false)
            }
        });
        listen(w, "pagehide", false, |a, _| {
            if a.page == Playing {
                a.pause()
            }
        });
        listen(w, "resize", false, |a, _| a.resize_pending = true);
        if let Some(v) = w.visual_viewport() {
            listen(&v, "resize", false, |a, _| a.resize_pending = true)
        }
        listen(w, "orientationchange", false, |a, _| a.rotation());
        if let Some(o) = &self.orientation {
            if get(o, "addEventListener").is_function() {
                listen(o, "change", false, |a, _| a.rotation())
            }
        }
    }
}

#[wasm_bindgen]
pub fn start_app(sim: Battle, view: Renderer, count_play: Function, bridge: AppBridge) {
    let window = web_sys::window().unwrap_throw();
    let doc = window.document().unwrap_throw();
    let storage = window.local_storage().ok().flatten();
    let setting = |key: &str| {
        storage
            .as_ref()
            .and_then(|s| s.get_item(key).ok().flatten())
            .as_deref()
            == Some("1")
    };
    let muted = setting("ash:mute");
    let best = storage.as_ref().map_or(0, best);
    let s = Frame::read(&sim);
    let base = s.duration.clone();
    let book = Mastery::new(storage.clone());
    let records = TrialRecords::new(storage.clone());
    build_tree(&doc, &book, &base);
    let dom = Dom::new(doc);
    dom.auto().set_checked(setting("road:auto"));
    dom.prompts().set_checked(setting("ash:prompts"));
    let lessons = storage
        .as_ref()
        .and_then(|s| s.get_item("ash:lessons:1").ok().flatten())
        .map(|entry| Lessons::decode(&entry))
        .unwrap_or_default();
    let mut names: Vec<String> = (0..4)
        .map(|i| talent_details(&book, i, false).unwrap().name)
        .collect();
    names.extend(strings(&bridge, "signatureNames"));
    let buttons = names
        .iter()
        .enumerate()
        .map(|(i, name)| Button::new(&dom, i, name))
        .collect();
    let bosses = strings(&bridge, "bossNames");
    let rules = strings(&bridge, "ruleNames");
    let descriptions = strings(&bridge, "ruleDescriptions");
    let fox_window = int(&bridge, "foxWindow");
    let media = |q| window.match_media(q).unwrap_throw().unwrap_throw();
    let coarse = media("(pointer: coarse)");
    let touch = coarse.matches();
    let reduced = media("(prefers-reduced-motion: reduce)");
    let orientation = window
        .screen()
        .ok()
        .map(|s| s.orientation())
        .filter(|o| o.is_truthy());

    // checkpoint.save calls capture synchronously, including while a menu
    // transition borrows the controller. Only share the policy and engine.
    let policy = Rc::new(Cell::new(Save::Keep));
    let capture = {
        let policy = policy.clone();
        let sim = sim.clone();
        Closure::<dyn Fn() -> J>::new(move || match policy.get() {
            Save::Keep => J::UNDEFINED,
            Save::Clear => J::NULL,
            Save::Run => sim.save(),
        })
        .into_js_value()
    };
    let saved = bridge.checkpoint(capture.unchecked_ref());
    let mut app = App {
        window,
        dom,
        sim,
        view,
        bridge,
        count_play,
        storage,
        saved,
        policy,
        names,
        bosses,
        rules,
        descriptions,
        base,
        fox_window,
        foxes: 0,
        paced: 0,
        buttons,
        denied: None,
        last_denied: -20,
        touch,
        coarse,
        reduced,
        orientation,
        locked: false,
        resize_pending: false,
        rotation_timer: None,
        page: Title,
        muted,
        best,
        seed: 0,
        s,
        queue: Vec::new(),
        feedback: Feedback::default(),
        lessons,
        tutor: false,
        hint: None,
        cued: None,
        offers: 0,
        book,
        selected: 0,
        records,
        keeper: 0,
        trial: None,
        last: 0.,
        fraction: 0.,
    };
    app.set_touch(touch);
    app.label();
    app.bind();
    for id in ["openTree", "openTrials", "begin", "help"] {
        app.dom
            .el(id)
            .unchecked_ref::<HtmlButtonElement>()
            .set_disabled(false);
    }
    if app.sim.restore(app.saved.initial()) {
        app.start(true, None)
    } else {
        app.view
            .title(app.window.performance().unwrap_throw().now() / 1000.);
        app.show_title()
    }
    app.dom.el("loading").remove();
    request_frame(&app.window);
    APP.set(Some(app));
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stalled_launch_discards_time_without_a_catch_up_frame() {
        let mut last = 4680.;
        let mut fraction = 0.91;
        let mut tick = 0;
        for ms in [4680., 4680., 4680., 4680., 4880., 4920., 4936.] {
            let before = tick as f64 + fraction;
            fraction += frame_delta(last, ms) * FPS as f64;
            while fraction >= 1. {
                fraction -= 1.;
                tick += 1;
            }
            let advance = (tick as f64 + fraction - before) / FPS as f64;
            assert!((advance - ((ms - last) / 1000.).min(0.04)).abs() < 1e-10);
            last = ms;
        }
        assert!((tick as f64 + fraction - 0.91 - 0.096 * FPS as f64).abs() < 1e-10);
    }
    #[test]
    fn checkpoint_follows_road_and_leaves_trials_alone() {
        for page in [Playing, Pause, Quit, Upgrade, Guide] {
            assert_eq!(save_policy(page, false), Save::Run)
        }
        for page in [Title, Learn, Dead] {
            assert_eq!(save_policy(page, false), Save::Clear)
        }
        for page in [Playing, Pause, Guide, Result] {
            assert_eq!(save_policy(page, true), Save::Keep)
        }
    }
    #[test]
    fn fox_precedes_buffer_and_tide_precedes_bolt() {
        let mut q = vec![7, 1, 2, 0];
        let mut cd = [0, 2, 0, 0];
        assert_eq!(dequeue(&mut q, &cd, |_| true), Some(7));
        assert_eq!(dequeue(&mut q, &cd, |_| true), Some(0));
        assert_eq!(dequeue(&mut q, &cd, |_| true), None);
        cd[1] = 1;
        assert_eq!(dequeue(&mut q, &cd, |_| true), Some(1));
        assert_eq!(dequeue(&mut q, &cd, |_| true), Some(2));
    }
    #[test]
    fn stale_inputs_are_discarded() {
        let mut q = vec![7, 1, 2, 3];
        assert_eq!(dequeue(&mut q, &[0; 4], |i| i == 3), Some(3));
        assert!(q.is_empty());
    }
    #[test]
    fn a_broken_seal_outranks_other_calls_once() {
        let mut f = Feedback::default();
        for key in ["early", "wrong", "seal", "early"] {
            f.push(key)
        }
        assert_eq!(f.reaction(1), Some("seal"));
        assert_eq!(f.reaction(17), None);
        assert_eq!(f.reaction(18), Some("early"));
        assert_eq!(f.reaction(35), Some("wrong"));
        assert_eq!(f.reaction(52), None);
    }
    #[test]
    fn praise_waits_for_long_unhurt_streaks() {
        assert_eq!(streak_call(3, 5), None);
        assert_eq!(streak_call(9, 10).unwrap(), "Untouched ×10");
        assert_eq!(streak_call(26, 27), None);
        assert_eq!(streak_call(49, 50).unwrap(), "Legendary ×50");
    }
    #[test]
    fn prompts_fade_after_two_answers_and_return_after_a_mistake() {
        let mut book = Lessons::default();
        for _ in 0..4 {
            assert!(!book.known(6) || book.0[6] == LEARNED);
            book.mark(6, true);
            assert!(book.seen(6));
        }
        assert!(book.known(6) && !book.known(5));
        assert_eq!(Lessons::decode(&book.encode()), book);
        book.mark(6, false);
        assert!(!book.known(6));
        assert!(!Lessons::decode("junk").known(1));
        book.mark(99, true);
    }
    #[test]
    fn cooldown_rounds_up_to_tenths() {
        assert_eq!(countdown(0), "");
        assert_eq!(countdown(1), "0.1");
        assert_eq!(countdown(30), "1.0");
        assert_eq!(countdown(31), "1.1");
        assert!(spell_tip(0, "Dash", 90, "cooldown").starts_with("Dash · 3s cooldown — "));
    }
    #[test]
    fn labels_and_perk_ranks() {
        assert_eq!(roman(49), "XLIX");
        assert_eq!(roman(99), "XCIX");
        assert_eq!(roman(100), "100");
        assert_eq!(hits(1), "1 hit");
        assert_eq!(hits(2), "2 hits");
        assert_eq!(perk(1, 1), "Swing every 0.43s");
        assert_eq!(perk(8, 3), "Spirit hits a second foe");
        assert_eq!(perk(8, 4), "Stronger spirit attacks");
    }
    #[test]
    fn briefing_marks_only_whole_spell_names() {
        let html = decorate_hint(
            "Dash past Dashing. Winter Seal!",
            &["Dash".into(), "Winter Seal".into()],
        );
        assert_eq!(html.matches("<strong>").count(), 2);
        assert!(html.contains("past Dashing."));
        assert!(html.ends_with("Winter Seal</strong>!"));
    }
}
