//! Parallax and local lights for the three late-stage panoramas.
#![allow(clippy::approx_constant, deprecated)]
use crate::canvas::*;

// The dragon's eye, the pair of masks and the eclipse each have a different
// vanishing point. Pan around those points, keeping the landmarks below the
// phone's boss gauge and above the moving silhouettes.
#[wasm_bindgen(js_name=landmark)]
pub fn landmark(
    c: &Context,
    bg: web_sys::HtmlImageElement,
    area: f64,
    w: f64,
    h: f64,
    scroll: f64,
    t: f64,
    art: J,
) {
    let source = art;
    let glow = get(&source, "glow");
    let star = get(&source, "star");
    let portrait: bool = w < h;
    let anchor: f64 = if area == 6.0 {
        0.535
    } else if area == 7.0 {
        0.356
    } else {
        0.641
    };
    let sky_h: f64 = f64::max(
        h * (if portrait { 0.542 } else { 0.674 }),
        (w * f64::from(bg.height())) / f64::from(bg.width()),
    );
    let sky_w: f64 = (sky_h * f64::from(bg.width())) / f64::from(bg.height());
    let drift: f64 = 0.047 * sin(scroll * 0.00072);
    let left: f64 = -f64::max(
        0.0,
        f64::min(sky_w - w, (sky_w * anchor) - (w * (0.5 + drift))),
    );
    let top: f64 = (if portrait {
        if area == 7.0 {
            0.161
        } else if (area == 8.0) && ((w / h) > 0.53) {
            0.238
        } else {
            0.202
        }
    } else if area == 7.0 {
        0.035
    } else {
        0.113
    }) * h;
    // Hide the top edge under a soft falloff behind the status panel.
    c.set_fill_style_str("#090b1a");
    c.fill_rect(0.0, 0.0, w, top + 1.0);
    c.draw_image_with_html_image_element_and_dw_and_dh(&bg, left, top, sky_w, sky_h)
        .unwrap_throw();
    let shadow = js(c.create_linear_gradient(0.0, top, 0.0, top + (0.118 * h)));
    gradient(&shadow)
        .add_color_stop(0.0_f32, "#090b1a")
        .unwrap_throw();
    gradient(&shadow)
        .add_color_stop(1.0_f32, "#090b1a00")
        .unwrap_throw();
    c.set_fill_style(&shadow);
    c.fill_rect(0.0, top, w, 0.12 * h);
    c.save();
    c.set_global_composite_operation("lighter").unwrap_throw();
    c.translate(left, top).unwrap_throw();
    c.scale(sky_w, sky_w).unwrap_throw();
    if area == 6.0 {
        // Eye and shrine lamps flicker out of sync through blowing ice.
        let breath: f64 = 0.5 + (0.5 * cos(t * 1.5));
        c.set_global_alpha(0.7 + (breath * 0.28));
        invoke(
            &glow,
            &[
                js(0.606),
                js(0.144),
                js(0.017 + (breath * 0.005)),
                js("#ff9c21"),
            ],
        );
        invoke(
            &star,
            &[
                js(0.606),
                js(0.144),
                js(0.0073 + (breath * 0.004)),
                js("#ffffba"),
            ],
        );
        for j in 0..9 {
            let j = f64::from(j);
            let phase: f64 = 0.5 + (0.5 * sin((j * 83.0) + (t * 4.0)));
            c.set_global_alpha(0.29 + (0.41 * phase));
            invoke(
                &glow,
                &[
                    js(0.349 + (0.011 * j)),
                    js((0.21 + (0.005 * sin(1.46 * j))) + (0.003 * j)),
                    js(0.006 + (0.004 * phase)),
                    js("#ffaf4b"),
                ],
            );
        }
    } else if area == 7.0 {
        // Floating lanterns and broken specular streaks below them.
        for i in 0..11 {
            let i = f64::from(i);
            let x: f64 = (0.365 + (0.059 * (i - 5.0))) + (0.011 * cos(i + (t * 0.19)));
            let y: f64 = (0.35 - (0.023 * cos((5.0 * i) + (t * 0.39)))) - (0.047 * (i % 3.0));
            let r: f64 = 0.0032 + (0.0014 * sin(i * 56.0));
            c.set_global_alpha(0.78 + (0.12 * cos(i + (t * 3.2))));
            c.set_fill_style_str("#ff8d36");
            c.fill_rect(x - r, y - (r * 1.4), r * 2.0, r * 2.9);
            invoke(&glow, &[js(x), js(y), js(r * 4.0), js("#ff6a35")]);
            c.set_global_alpha(0.57);
            for j in 0..6 {
                let j = f64::from(j);
                let z: f64 = (t * 0.63) + (j * 0.78);
                c.fill_rect(
                    (x - r) + (r * cos(z)),
                    (0.376 + (j * 0.004)) + (r * sin(z)),
                    r * (2.0 + cos(3.0 * z)),
                    0.0015,
                );
            }
        }
    } else {
        // The black disk stays opaque. The arcs follow its painted hot edge.
        c.translate(0.639, 0.112).unwrap_throw();
        for i in 0..12 {
            let i = f64::from(i);
            let theta: f64 = (i * 2.391) + (t * 0.065);
            let radius: f64 = 0.064 + (0.0015 * sin((theta * 8.0) + (t * 0.8)));
            let intensity: f64 = 0.55 + (0.45 * sin((i * 2.37) + (t * 0.83)));
            let x: f64 = radius * cos(theta);
            let y: f64 = radius * sin(theta);
            c.set_global_alpha(0.33 + (0.58 * intensity));
            invoke(
                &glow,
                &[js(x), js(y), js(0.014 + (0.009 * intensity)), js("#ff4511")],
            );
            c.set_line_width(0.0007 + (intensity * 0.001));
            c.set_stroke_style_str("#ffc238");
            c.begin_path();
            c.arc(0.0, 0.0, radius, theta, theta + (TAU * 0.033))
                .unwrap_throw();
            c.stroke();
        }
    }
    c.restore();
}
