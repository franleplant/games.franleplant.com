//! Shared combat and geometry code for the web build and native tests.
//! The original stand-alone modules remain the source of the raw Wasm ABI.
pub mod app;
pub mod audio;
pub mod engine;
pub mod foes;
pub mod herald;
pub mod hero_motion;
pub mod mastery;
pub mod models;
pub mod rig;
pub mod rig_motion;
pub mod stage_camera;
pub mod talents;
pub use engine::{balance, prompts, trials};
pub use rig::sculpt as sdf;

pub const FPS: i32 = 30;

// Persistent records share the existing browser JSON format. Reject coercions
// (strings, null, fractional counters) before converting to Rust integers.
fn natural(value: f64) -> Option<u64> {
    (value.fract() == 0.0 && (0.0..=9_007_199_254_740_991.0).contains(&value))
        .then_some(value as u64)
}
fn field(obj: &wasm_bindgen::JsValue, key: &str) -> Option<wasm_bindgen::JsValue> {
    js_sys::Reflect::get(obj, &key.into()).ok()
}
fn counter(obj: &wasm_bindgen::JsValue, key: &str) -> Option<u64> {
    natural(field(obj, key)?.as_f64()?)
}

// Presentation snapshots can precede the current simulation frame. Read
// their fields from the supplied JS objects, including held enemies.
fn number(obj: &wasm_bindgen::JsValue, key: &str) -> f64 {
    field(obj, key).and_then(|v| v.as_f64()).unwrap_or_default()
}

fn flag(obj: &wasm_bindgen::JsValue, key: &str) -> bool {
    field(obj, key).is_some_and(|v| v.is_truthy())
}

fn set(obj: &js_sys::Object, key: &str, value: impl Into<wasm_bindgen::JsValue>) {
    use wasm_bindgen::UnwrapThrowExt;
    js_sys::Reflect::set(obj, &key.into(), &value.into()).unwrap_throw();
}

// Numeric IDs in the sim.ts presentation contract.
mod fx {
    pub const CUT: i32 = 1;
    pub const FINISH: i32 = 2;
    pub const DASH: i32 = 3;
    pub const TIDE: i32 = 4;
    pub const BOLT: i32 = 5;
    pub const BLOOM: i32 = 6;
    pub const HIT: i32 = 7;
    pub const PARRY: i32 = 8;
    pub const EMBER: i32 = 9;
    pub const GATE: i32 = 10;
    pub const RIPOSTE: i32 = 11;
    pub const EVADE: i32 = 12;
    pub const REFLECT: i32 = 13;
    pub const BREAK: i32 = 14;
    pub const BANISH: i32 = 15;
    pub const ROUT: i32 = 16;
    pub const FURY: i32 = 17;
    pub const FROST: i32 = 18;
    pub const STORM: i32 = 19;
    pub const SHATTER: i32 = 20;
    pub const STAR: i32 = 21;
    pub const FOX: i32 = 22;
    pub const FANG: i32 = 23;
}

mod attack {
    pub const SLASH: i32 = 1;
    pub const POUNCE: i32 = 2;
    pub const SLAM: i32 = 3;
    pub const ORB: i32 = 4;
    pub const WAVE: i32 = 5;
    pub const RUSH: i32 = 6;
    pub const VOLLEY: i32 = 7;
    pub const RAIN: i32 = 8;
    pub const FEINT: i32 = 9;
    pub const HOWL: i32 = 10;
    pub const WALL: i32 = 11;
    pub const BARRAGE: i32 = 12;
    pub const SNIPE: i32 = 13;
    pub const BRACE: i32 = 14;
    pub const HEX: i32 = 15;
    pub const ROOTS: i32 = 16;
    pub const BLINK: i32 = 17;
    pub const TOLL: i32 = 18;
    pub const BLIZZARD: i32 = 19;
    pub const MIRROR: i32 = 20;
    pub const ECLIPSE: i32 = 21;
    pub const CROSSFIRE: i32 = 22;
    pub const RITUAL: i32 = 23;
}

mod outcome {
    pub const DASH_RESET: i32 = 1;
    pub const OVERLOAD: i32 = 4;
    #[allow(dead_code)]
    pub const BLOSSOM: i32 = 8;
    pub const RESONANCE: i32 = 16;
    pub const TORMENT: i32 = 32;
    pub const CLEAN: i32 = 64;
    pub const MISREAD: i32 = 128;
    pub const PERFECT: i32 = 256;
    pub const NERVE: i32 = 512;
    pub const STAGGER: i32 = 1024;
}

mod canvas;
pub mod combat_fx;
pub mod hero_cels;
pub mod keeper_cels;
pub mod landmarks;
pub mod overlays;
pub mod requiem;
pub mod scene;
pub mod spectral;
pub mod stage;
pub mod stage_light;
mod strike_fx;
pub mod terrain;
pub mod webgl;
