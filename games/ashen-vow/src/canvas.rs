//! Canvas adapters and the boundary with the live Three.js scene.
//! Keep handles for shared sockets, materials and effects. Copying a mark
//! would disconnect the wound and the light that follows it.
pub(crate) use crate::hero_motion::{duel_dash_offset, wave_front};
use js_sys::{Array, Function, Object, Reflect};
pub(crate) use std::{
    cell::{Cell, RefCell},
    f64::consts::{PI, TAU},
    rc::Rc,
};
pub(crate) use wasm_bindgen::{prelude::*, JsValue as J, UnwrapThrowExt};
pub(crate) use web_sys::{CanvasRenderingContext2d as Context, Path2d};
pub fn js(x: impl Into<J>) -> J {
    x.into()
}

pub fn num(x: &J) -> f64 {
    x.as_f64().unwrap_or(f64::NAN)
}

pub fn text(x: &J) -> String {
    x.as_string().unwrap_throw()
}

pub fn get(obj: &J, k: &str) -> J {
    if obj.is_null() || obj.is_undefined() {
        return J::UNDEFINED;
    }
    Reflect::get(obj, &js(k)).unwrap_throw()
}

pub fn lookup(obj: &J, k: J) -> J {
    if obj.is_null() || obj.is_undefined() {
        return J::UNDEFINED;
    }
    Reflect::get(obj, &k).unwrap_throw()
}

pub fn put(obj: &J, k: &str, x: impl Into<J>) {
    Reflect::set(obj, &js(k), &x.into()).unwrap_throw();
}

pub fn put_at(obj: &J, k: J, x: J) {
    Reflect::set(obj, &k, &x).unwrap_throw();
}

pub fn object() -> J {
    Object::new().into()
}

pub fn extend(obj: &J, other: &J) {
    Object::assign(
        obj.unchecked_ref::<Object>(),
        other.unchecked_ref::<Object>(),
    );
}

pub fn array(xs: &[J]) -> J {
    xs.iter().collect::<Array>().into()
}

pub fn items(obj: &J) -> impl DoubleEndedIterator<Item = J> {
    let a = if obj.is_undefined() || obj.is_null() {
        Array::new()
    } else if Array::is_array(obj) {
        obj.clone().unchecked_into::<Array>()
    } else {
        Array::from(obj)
    };
    (0..a.length()).map(move |i| a.get(i))
}

pub fn invoke(func: &J, args: &[J]) -> J {
    method_on(func, &J::UNDEFINED, args)
}

fn method_on(func: &J, obj: &J, args: &[J]) -> J {
    let f = func.unchecked_ref::<Function>();
    match args {
        [] => f.call0(obj),
        [a] => f.call1(obj, a),
        [a, b] => f.call2(obj, a, b),
        [a, b, c] => f.call3(obj, a, b, c),
        _ => f.apply(obj, array(args).unchecked_ref()),
    }
    .unwrap_or_else(|err| wasm_bindgen::throw_val(err))
}

pub fn method(obj: &J, k: &str, args: &[J]) -> J {
    method_on(&get(obj, k), obj, args)
}

thread_local! {static THREE:RefCell<J>=RefCell::default();static POSED:RefCell<J>=RefCell::default();}
#[wasm_bindgen(js_name=bindArtVectors)]
pub fn bind_art_vectors(three: J) {
    THREE.with(|v| v.replace(three));
}

#[wasm_bindgen(js_name=bindPosedRig)]
pub fn bind_posed_rig(f: J) {
    POSED.with(|v| v.replace(f));
}

pub fn posed_rig(shader: J) -> J {
    POSED.with(|v| invoke(&v.borrow(), &[shader]))
}

pub fn construct(k: &str, args: &[J]) -> J {
    let class = match k {
        "Vector3" | "CatmullRomCurve3" | "Quaternion" => THREE.with(|v| get(&v.borrow(), k)),
        _ => get(&js_sys::global(), k),
    };
    Reflect::construct(
        class.unchecked_ref::<Function>(),
        array(args).unchecked_ref(),
    )
    .unwrap_or_else(|err| wasm_bindgen::throw_val(err))
}

pub fn ctx(c: &J) -> &Context {
    c.unchecked_ref()
}

pub fn as_path(p: &J) -> &Path2d {
    p.unchecked_ref()
}

pub fn gradient(g: &J) -> &web_sys::CanvasGradient {
    g.unchecked_ref()
}

pub fn canvas() -> J {
    web_sys::window()
        .unwrap_throw()
        .document()
        .unwrap_throw()
        .create_element("canvas")
        .unwrap_throw()
        .into()
}

pub fn context(el: &J) -> J {
    el.unchecked_ref::<web_sys::HtmlCanvasElement>()
        .get_context("2d")
        .unwrap_throw()
        .unwrap_throw()
        .into()
}

pub fn dash_pose(cast: J, age: f64, reduced: bool) -> J {
    let p = crate::hero_motion::dash_pose(crate::hero_motion::Cast::read(&cast), age, reduced);
    let step = object();
    for (key, v) in ["x", "y", "frame", "turn"]
        .into_iter()
        .zip([p.x, p.y, p.frame, p.turn])
    {
        put(&step, key, v);
    }
    step
}

// Match the browser math library for fractional powers and trig at pixel boundaries.
#[cfg(target_arch = "wasm32")]
pub use js_sys::Math::{atan2, cos, exp, hypot, pow, round, sin};
#[cfg(not(target_arch = "wasm32"))]
mod native {
    pub fn hypot(a: f64, b: f64) -> f64 {
        a.hypot(b)
    }
    pub fn sin(x: f64) -> f64 {
        x.sin()
    }
    pub fn cos(x: f64) -> f64 {
        x.cos()
    }
    pub fn atan2(y: f64, x: f64) -> f64 {
        y.atan2(x)
    }
    pub fn pow(x: f64, y: f64) -> f64 {
        x.powf(y)
    }
    pub fn exp(x: f64) -> f64 {
        x.exp()
    }
    pub fn round(x: f64) -> f64 {
        (x + 0.5).floor()
    }
}

#[cfg(not(target_arch = "wasm32"))]
pub use native::*;
pub fn concat(a: J, b: J) -> J {
    js(text(&a) + &text(&b))
}

pub fn steps_from(start: f64, end: f64, step: f64, inclusive: bool) -> impl Iterator<Item = f64> {
    std::iter::successors(Some(start), move |v| Some(*v + step))
        .take_while(move |&v| if step > 0.0 { v < end } else { v > end } || inclusive && v == end)
}

pub fn truth(v: f64) -> bool {
    v != 0.0 && !v.is_nan()
}

pub fn scalar(obj: &J, key: &str) -> f64 {
    num(&get(obj, key))
}

/// Shared offscreen surface for atlas crops, masks and landscape passes.
pub fn surface(w: f64, h: f64) -> Context {
    let el = canvas();
    put(&el, "width", w);
    put(&el, "height", h);
    context(&el).unchecked_into()
}

pub fn image(c: &Context) -> J {
    c.canvas().unwrap_throw().into()
}

// These overloads accept either a decoded image or a cached canvas.
pub fn blit(c: &Context, img: &J, x: f64, y: f64) {
    c.draw_image_with_html_canvas_element(img.unchecked_ref(), x, y)
        .unwrap_throw()
}
pub fn stretch(c: &Context, img: &J, x: f64, y: f64, w: f64, h: f64) {
    c.draw_image_with_html_canvas_element_and_dw_and_dh(img.unchecked_ref(), x, y, w, h)
        .unwrap_throw()
}
pub fn crop(c: &Context, img: &J, [sx, sy, sw, sh]: [f64; 4], [x, y, w, h]: [f64; 4]) {
    c.draw_image_with_html_canvas_element_and_sw_and_sh_and_dx_and_dy_and_dw_and_dh(
        img.unchecked_ref(),
        sx,
        sy,
        sw,
        sh,
        x,
        y,
        w,
        h,
    )
    .unwrap_throw()
}
pub fn stop(g: &web_sys::CanvasGradient, at: f64, color: &str) {
    g.add_color_stop(at as f32, color).unwrap_throw()
}
pub fn at(a: &J, i: f64) -> J {
    lookup(a, js(i))
}

macro_rules! record {
    ($(($key:literal, $value:expr)),* $(,)?) => {{
        let record = object();
        $(put(&record,$key,$value);)*
        record
    }}
}
pub(crate) use record;
macro_rules! call {
    ($obj:expr,$name:literal $(,$arg:expr)* $(,)?) => {
        method($obj,$name,&[$(js($arg)),*])
    }
}
pub(crate) use call;
