//! Mountain temple impulse, sampled instruments and live combat score.
use crate::{attack, field, fx, number, outcome, FPS};
use js_sys::Array;
use std::{cell::RefCell, collections::HashMap, f64::consts::TAU, rc::Rc};
use wasm_bindgen::prelude::*;
use web_sys::{
    AudioBuffer, AudioContext, AudioContextState, AudioScheduledSourceNode, BiquadFilterType,
    GainNode, OscillatorType, OverSampleType,
};

// Run the long noise loops locally, seeding each bank from the browser.
struct Noise(u32);
impl Noise {
    fn next(&mut self) -> f64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        x as f64 / 2147483648.0 - 1.0
    }
}
fn random() -> f64 {
    js_sys::Math::random() * 2.0 - 1.0
}

fn temple(hz: f64, noise: &mut Noise) -> [Vec<f32>; 2] {
    std::array::from_fn(|ear| {
        let mut out = vec![0f32; (hz * 1.7).ceil() as usize];
        let mut low = 0.0;
        let mut energy = 0.0;
        // Leave space for the direct path, then diffuse the late field.
        for (i, s) in out
            .iter_mut()
            .enumerate()
            .skip((hz * 0.022).ceil() as usize)
        {
            let t = i as f64 / hz;
            let cutoff = 850.0 + 4600.0 * (-3.0 * t).exp();
            low += (noise.next() - low) * (1.0 - (-TAU * cutoff / hz).exp());
            *s = (low * ((t - 0.022) / 0.048).min(1.0) * (-3.7 * t).exp()) as f32;
            energy += f64::from(*s).powi(2);
        }
        let scale = 0.84 / energy.sqrt();
        for s in &mut out {
            *s = (f64::from(*s) * scale) as f32;
        }
        for (j, ms) in [12., 19., 27., 38., 51., 69., 82.].into_iter().enumerate() {
            let offset = if ear == 0 {
                0.
            } else if j % 2 == 0 {
                2.3
            } else {
                -2.3
            };
            let start = (hz * (ms + offset) / 1000.).round() as usize;
            for i in 0..(0.005 * hz).ceil() as usize {
                let gain = 0.09 * (-(i as f64) / (0.001 * hz) - j as f64 * 0.16).exp();
                out[start + i] = (f64::from(out[start + i]) + noise.next() * gain) as f32;
            }
        }
        out
    })
}

fn saturation() -> Vec<f32> {
    (0..=4096)
        .map(|i| (0.94 * (1.6 * (i as f64 / 2048. - 1.)).tanh()) as f32)
        .collect()
}
fn ceiling() -> Vec<f32> {
    (0..=4096)
        .map(|i| {
            let x = i as f64 / 1024. - 2.;
            if x.abs() <= 0.75 {
                x as f32
            } else {
                (x.signum() * (0.75 + 0.15 * ((x.abs() - 0.75) / 0.15).tanh())) as f32
            }
        })
        .collect()
}

fn sample(hz: f64, seconds: f64, mut render: impl FnMut(f64, usize) -> f64) -> Vec<f32> {
    let n = (seconds * hz).ceil() as usize;
    let mut peak = 0.001f32;
    let mut out = Vec::with_capacity(n);
    for i in 0..n {
        let fade = ((n - i - 1) as f64 / (0.02 * hz)).min(1.);
        let value = (render(i as f64 / hz, i) * fade) as f32;
        peak = peak.max(value.abs());
        out.push(value);
    }
    for x in &mut out {
        *x /= peak;
    }
    out
}

// The bridge filter adds half a sample of delay. A comb in the initial
// displacement controls picking position on the koto and shamisen.
fn string(hz: f64, f: f64, grain: &[f32]) -> Vec<f32> {
    let period = hz / f - 0.5;
    let n = period.floor() as usize;
    let frac = period.fract();
    let pick = (n as f64 * 0.18).round() as usize;
    let mut wire = vec![0f32; (1.85 * hz).ceil() as usize];
    let mut body = 0.;
    sample(hz, 1.85, |_, i| {
        wire[i] = if i < n {
            let displacement = if i < pick {
                i as f64 / pick as f64
            } else {
                (n - i) as f64 / (n - pick) as f64
            };
            displacement - 0.5 + 0.65 * (grain[(i + pick) % n] as f64 - grain[i] as f64)
        } else {
            let k = i - n;
            let tap = |lag| wire.get(k.wrapping_sub(lag)).copied().unwrap_or_default() as f64;
            0.497 * ((1. - frac) * tap(0) + tap(1) + frac * tap(2))
        } as f32;
        body += 0.35 * (wire[i] as f64 - body);
        body + 0.27 * (wire[i] as f64 - body)
    })
}
fn skin(
    hz: f64,
    grain: &[f32],
    start: f64,
    end: f64,
    bend: f64,
    length: f64,
    drive: f64,
) -> Vec<f32> {
    sample(hz, length, |t, i| {
        let phase = TAU * (end * t + (start - end) * bend * (1. - (-t / bend).exp()));
        let modes = phase.sin()
            + 0.38 * (1.59 * phase).sin() * (-14. * t).exp()
            + 0.21 * (2.14 * phase).sin() * (-30. * t).exp();
        (drive * modes).tanh() * (t / 0.002).min(1.) * (-4.8 * t / length).exp()
            + grain[i] as f64 * 0.13 * (-160. * t).exp()
    })
}

// Advance each damped sinusoid by recurrence. Modes are frequency ratio,
// amplitude and decay in seconds.
fn resonator(hz: f64, f: f64, length: f64, modes: &[[f64; 3]]) -> Vec<f32> {
    let mut poles: Vec<_> = modes
        .iter()
        .map(|&[ratio, level, decay]| {
            let radius = (-1. / (hz * decay)).exp();
            let angle = TAU * f * ratio / hz;
            (
                2. * radius * angle.cos(),
                radius * radius,
                0.,
                level * radius * angle.sin(),
            )
        })
        .collect();
    sample(hz, length, |_, _| {
        let mut value = 0.;
        for (a, b, previous, current) in &mut poles {
            value += *previous;
            let next = *a * *current - *b * *previous;
            *previous = *current;
            *current = next;
        }
        value
    })
}

fn instruments(hz: f64, noise: &mut Noise, mut emit: impl FnMut(&'static str, &[f32])) {
    let grain = sample(hz, 3., |_, _| noise.next());
    emit("white", &grain);
    let (mut a, mut b, mut c, mut d) = (0., 0., 0., 0.);
    let pink = sample(hz, 3., |_, i| {
        let x = grain[i] as f64;
        a = 0.997 * a + 0.055 * x;
        b = 0.963 * b + 0.26 * x;
        c = 0.57 * c + x;
        a + b + c + 0.19 * x
    });
    emit("pink", &pink);
    emit(
        "brown",
        &sample(hz, 3., |_, i| {
            d = 0.996 * d + grain[i] as f64;
            d
        }),
    );
    emit(
        "wood",
        &resonator(
            hz,
            840.,
            0.16,
            &[
                [1., 1., 0.027],
                [1.57, 0.65, 0.018],
                [2.96, 0.57, 0.011],
                [4.2, 0.31, 0.009],
            ],
        ),
    );
    emit(
        "bronze",
        &resonator(
            hz,
            110.,
            4.,
            &[
                [1., 1., 1.16],
                [1.012, 0.47, 0.98],
                [2.03, 0.52, 0.74],
                [2.71, 0.44, 0.49],
                [4.15, 0.22, 0.38],
                [5.38, 0.16, 0.2],
                [8.2, 0.11, 0.12],
            ],
        ),
    );
    emit(
        "jade",
        &resonator(
            hz,
            587.33,
            2.,
            &[
                [1., 1., 0.43],
                [1.005, 0.36, 0.56],
                [2., 0.24, 0.28],
                [2.76, 0.31, 0.19],
                [4.1, 0.12, 0.09],
            ],
        ),
    );
    emit(
        "flute",
        &sample(hz, 4., |t, i| {
            let phase = TAU * 220. * t + 0.22 * (TAU * 4.7 * t).sin() + 0.45 * (7. * t).sin();
            phase.sin()
                + 0.31 * (2. * phase).sin()
                + 0.13 * (3. * phase).sin()
                + 0.24 * pink[i % grain.len()] as f64
        }),
    );
    for (name, f) in [("low", 146.83), ("mid", 293.66), ("high", 587.33)] {
        emit(name, &string(hz, f, &grain));
    }
    for (name, start, end, bend, length, drive) in [
        ("punch", 135., 44., 0.046, 0.34, 1.7),
        ("drop", 86., 36., 0.095, 0.92, 1.4),
        ("taiko", 152., 57., 0.022, 0.88, 1.24),
        ("shime", 312., 174., 0.012, 0.31, 1.16),
    ] {
        emit(name, &skin(hz, &grain, start, end, bend, length, drive));
    }
}

type Bank = HashMap<&'static str, AudioBuffer>;
fn bake(ctx: &AudioContext) -> Bank {
    let hz = ctx.sample_rate();
    let mut noise = Noise((js_sys::Math::random() * 4294967296.) as u32 | 1);
    let mut bank = Bank::new();
    instruments(hz.into(), &mut noise, |key, data| {
        let buffer = ctx.create_buffer(1, data.len() as u32, hz).unwrap_throw();
        buffer.copy_to_channel(data, 0).unwrap_throw();
        bank.insert(key, buffer);
    });
    let ir = temple(hz.into(), &mut noise);
    let room = ctx.create_buffer(2, ir[0].len() as u32, hz).unwrap_throw();
    for (ear, data) in ir.iter().enumerate() {
        room.copy_to_channel(data, ear as i32).unwrap_throw();
    }
    bank.insert("room", room);
    bank
}

#[derive(Clone, Copy)]
struct Shape {
    attack: f64,
    pan: f64,
    sweep: f64,
    music: bool,
}
const DRY: Shape = Shape {
    attack: 0.001,
    pan: 0.,
    sweep: 0.,
    music: false,
};
struct Voice {
    end: f64,
    music: bool,
    cost: u32,
}
struct Stage {
    ctx: AudioContext,
    bank: Rc<Bank>,
    dry: GainNode,
    voices: Vec<Voice>,
    next_beat: f64,
    pulse: usize,
    next_threat: f64,
    charged: bool,
    lit: i32,
    fang_at: f64,
    strong_fox: bool,
    priority: bool,
}

impl Stage {
    fn new(ctx: AudioContext, output: GainNode, bank: Rc<Bank>) -> Result<Self, JsValue> {
        let dry = ctx.create_gain()?;
        let send = ctx.create_biquad_filter()?;
        send.set_type(BiquadFilterType::Highpass);
        send.frequency().set_value(180.);
        let hall = ctx.create_convolver()?;
        hall.set_normalize(false);
        hall.set_buffer(Some(&bank["room"]));
        let wet = ctx.create_gain()?;
        wet.gain().set_value(0.24);
        let drive = ctx.create_wave_shaper()?;
        drive.set_curve_opt_f32_slice(Some(&mut saturation()));
        drive.set_oversample(OverSampleType::N2x);
        let rumble = ctx.create_biquad_filter()?;
        rumble.set_type(BiquadFilterType::Highpass);
        rumble.frequency().set_value(28.);
        rumble.q().set_value(-3.);
        let glue = ctx.create_dynamics_compressor()?;
        glue.threshold().set_value(-12.);
        glue.knee().set_value(8.);
        glue.ratio().set_value(3.);
        glue.attack().set_value(0.004);
        glue.release().set_value(0.16);
        // Leave 6 dB in the lookup table for peaks during compressor attack.
        let trim = ctx.create_gain()?;
        trim.gain().set_value(0.5);
        let limiter = ctx.create_wave_shaper()?;
        limiter.set_curve_opt_f32_slice(Some(&mut ceiling()));
        dry.connect_with_audio_node(&send)?;
        send.connect_with_audio_node(&hall)?;
        hall.connect_with_audio_node(&wet)?;
        wet.connect_with_audio_node(&drive)?;
        dry.connect_with_audio_node(&drive)?;
        drive.connect_with_audio_node(&rumble)?;
        rumble.connect_with_audio_node(&glue)?;
        glue.connect_with_audio_node(&trim)?;
        trim.connect_with_audio_node(&limiter)?;
        limiter.connect_with_audio_node(&output)?;
        Ok(Self {
            ctx,
            bank,
            dry,
            voices: Vec::new(),
            next_beat: 0.,
            pulse: 0,
            next_threat: 0.,
            charged: false,
            lit: -1,
            fang_at: 0.,
            strong_fox: false,
            priority: false,
        })
    }

    fn envelope(
        &mut self,
        t: f64,
        duration: f64,
        level: f64,
        shape: Shape,
        decay: bool,
        cost: u32,
    ) -> Option<GainNode> {
        let now = self.ctx.current_time();
        let (mut total, mut musical) = (0, 0);
        self.voices.retain(|v| {
            if v.end <= now {
                return false;
            }
            total += v.cost;
            if v.music {
                musical += v.cost;
            }
            true
        });
        // Count pending starts and reserve slots for tells and counters.
        if total + cost > if self.priority { 56 } else { 44 }
            || (shape.music && (musical + cost > 10 || total >= 30))
        {
            return None;
        }
        let level = if shape.music { level * 0.64 } else { level };
        let end = t + duration;
        self.voices.push(Voice {
            end,
            music: shape.music,
            cost,
        });
        let gain = self.ctx.create_gain().ok()?;
        let rise = shape.attack.min(duration * 0.7);
        let amp = gain.gain();
        amp.set_value_at_time(0., t).ok()?;
        amp.linear_ramp_to_value_at_time(level as f32, t + rise)
            .ok()?;
        if decay {
            amp.exponential_ramp_to_value_at_time((level * 0.008) as f32, end - 0.002)
                .ok()?;
        } else {
            amp.set_value_at_time(level as f32, end - (duration * 0.23).min(0.15))
                .ok()?;
        }
        amp.linear_ramp_to_value_at_time(0., end).ok()?;
        if shape.sweep != 0. || shape.pan != 0. {
            let side = self.ctx.create_stereo_panner().ok()?;
            if shape.sweep != 0. {
                side.pan().set_value_at_time(-shape.sweep as f32, t).ok()?;
                side.pan()
                    .linear_ramp_to_value_at_time(
                        shape.sweep as f32,
                        t + rise + (duration - rise) * 0.39,
                    )
                    .ok()?;
            } else {
                side.pan().set_value_at_time(shape.pan as f32, t).ok()?;
            }
            gain.connect_with_audio_node(&side).ok()?;
            side.connect_with_audio_node(&self.dry).ok()?;
        } else {
            gain.connect_with_audio_node(&self.dry).ok()?;
        }
        Some(gain)
    }

    fn play(&mut self, name: &str, delay: f64, level: f64, rate: f64, shape: Shape, length: f64) {
        let duration = (self.bank[name].duration() / rate).min(length);
        let t = self.ctx.current_time() + delay;
        let Some(gain) = self.envelope(t, duration, level, shape, false, 1) else {
            return;
        };
        let src = self.ctx.create_buffer_source().unwrap_throw();
        src.set_buffer(Some(&self.bank[name]));
        src.playback_rate().set_value(rate as f32);
        src.connect_with_audio_node(&gain).unwrap_throw();
        src.start_with_when(t).unwrap_throw();
        AudioScheduledSourceNode::stop_with_when(&src, t + duration).unwrap_throw();
    }
    #[allow(clippy::too_many_arguments)]
    fn air(
        &mut self,
        color: &str,
        delay: f64,
        level: f64,
        start: f64,
        end: f64,
        duration: f64,
        shape: Shape,
        q: f64,
    ) {
        let t = self.ctx.current_time() + delay;
        let Some(gain) = self.envelope(t, duration, level, shape, true, 1) else {
            return;
        };
        let src = self.ctx.create_buffer_source().unwrap_throw();
        let buffer = &self.bank[color];
        src.set_buffer(Some(buffer));
        let filter = self.ctx.create_biquad_filter().unwrap_throw();
        filter.set_type(BiquadFilterType::Bandpass);
        filter.q().set_value(q as f32);
        filter
            .frequency()
            .set_value_at_time(start as f32, t)
            .unwrap_throw();
        filter
            .frequency()
            .exponential_ramp_to_value_at_time(end as f32, t + duration * 0.68)
            .unwrap_throw();
        src.connect_with_audio_node(&filter).unwrap_throw();
        filter.connect_with_audio_node(&gain).unwrap_throw();
        src.start_with_when_and_grain_offset(
            t,
            js_sys::Math::random() * (buffer.duration() - duration),
        )
        .unwrap_throw();
        AudioScheduledSourceNode::stop_with_when(&src, t + duration).unwrap_throw();
    }
    // Noisy sidebands die away before the ringing steel carrier.
    #[allow(clippy::too_many_arguments)]
    fn fm(
        &mut self,
        delay: f64,
        level: f64,
        pitch: f64,
        ratio: f64,
        index: f64,
        duration: f64,
        shape: Shape,
        end_pitch: Option<f64>,
        wave: OscillatorType,
    ) {
        let t = self.ctx.current_time() + delay;
        let Some(gain) = self.envelope(t, duration, level, shape, true, 2) else {
            return;
        };
        let carrier = self.ctx.create_oscillator().unwrap_throw();
        let oscillator = self.ctx.create_oscillator().unwrap_throw();
        oscillator.set_type(wave);
        let depth = self.ctx.create_gain().unwrap_throw();
        oscillator.frequency().set_value((pitch * ratio) as f32);
        depth
            .gain()
            .set_value_at_time((index * oscillator.frequency().value() as f64) as f32, t)
            .unwrap_throw();
        depth
            .gain()
            .exponential_ramp_to_value_at_time(1., t + duration * 0.55)
            .unwrap_throw();
        oscillator.connect_with_audio_node(&depth).unwrap_throw();
        depth
            .connect_with_audio_param(&carrier.frequency())
            .unwrap_throw();
        carrier
            .frequency()
            .set_value_at_time(pitch as f32, t)
            .unwrap_throw();
        carrier
            .frequency()
            .exponential_ramp_to_value_at_time(
                end_pitch.unwrap_or(pitch) as f32,
                t + duration * 0.72,
            )
            .unwrap_throw();
        carrier.connect_with_audio_node(&gain).unwrap_throw();
        for osc in [oscillator, carrier] {
            osc.start_with_when(t).unwrap_throw();
            osc.stop_with_when(t + duration).unwrap_throw();
        }
    }

    fn pluck(&mut self, f: f64, t: f64, level: f64, pan: f64, music: bool) {
        let (name, root) = if f < 210. {
            ("low", 146.83)
        } else if f < 420. {
            ("mid", 293.66)
        } else {
            ("high", 587.32)
        };
        self.play(
            name,
            t,
            level,
            f / root,
            Shape { pan, music, ..DRY },
            f64::INFINITY,
        );
    }

    fn chime(&mut self, win: bool) {
        self.play(
            "bronze",
            0.0,
            0.23,
            if win { 1.335 } else { 0.89 },
            Shape {
                attack: 0.012,
                ..DRY
            },
            f64::INFINITY,
        );
        let tones = if win {
            [293.66, 440.0, 587.33, 880.0]
        } else {
            [293.66, 220.0, 164.81, 146.83]
        };
        for (index, f) in tones.into_iter().enumerate() {
            let i = index as f64;
            let t = i * (if win { 0.115 } else { 0.23 });
            self.pluck(f, t, 0.24, if i % 2.0 != 0. { 0.32 } else { -0.32 }, false);
            if win && i >= 2.0 {
                self.play(
                    "jade",
                    t,
                    0.093,
                    f / 587.33,
                    Shape {
                        pan: 0.3 - i * 0.19,
                        ..DRY
                    },
                    f64::INFINITY,
                );
            };
        }
    }

    fn challenge(&mut self, keeper: f64) {
        let root = [73.42, 110., 61.74, 98., 82.41, 55., 123.47, 87.31, 65.41]
            .get(keeper as usize)
            .copied()
            .unwrap_or(73.42);
        self.air(
            "pink",
            0.0,
            0.65,
            530.0,
            3100.0,
            0.56,
            Shape {
                attack: 0.11,
                sweep: -0.62,
                ..DRY
            },
            0.85,
        );
        self.play("taiko", 0.09, 0.37, 1., DRY, f64::INFINITY);
        self.play(
            "bronze",
            0.1,
            0.21,
            root / 110.0,
            Shape {
                attack: 0.032,
                ..DRY
            },
            f64::INFINITY,
        );
        self.air(
            "brown",
            0.11,
            0.58,
            230.0,
            62.0,
            1.3,
            Shape {
                attack: 0.05,
                ..DRY
            },
            0.85,
        );
        self.pluck(root * 2.0, 0.24, 0.25, -0.42, false);
        self.pluck(
            root * (if keeper % 2.0 != 0. { 3.0 } else { 1.5 }),
            0.53,
            0.23,
            0.42,
            false,
        );
    }

    fn crack(&mut self, t: f64, level: f64) {
        self.air(
            "white",
            t,
            level,
            5100.0,
            880.0,
            0.067,
            Shape {
                attack: 0.003,
                ..DRY
            },
            0.52,
        );
        self.air(
            "pink",
            t + 0.004,
            level * 1.15,
            1360.0,
            240.0,
            0.16,
            DRY,
            0.46,
        );
    }

    fn blade(&mut self, combo: f64, riposte: bool, critical: bool, t: f64, moon: bool) {
        let heavy = riposte || combo == 3.0 || critical;
        let up = combo == 2.0 && !riposte;
        let pitch = (if riposte {
            1390.0
        } else if up {
            1190.0
        } else if heavy {
            825.0
        } else {
            970.0
        }) * (1.0 + random() * 0.063);
        let sweep = if up { -0.74 } else { 0.74 };
        let wind = f64::max(0.0, t - (if heavy { 0.09 } else { 0.042 }));
        self.air(
            "pink",
            wind,
            0.84,
            if up { 420.0 } else { 2800.0 },
            if up { 5200.0 } else { 240.0 },
            if heavy { 0.39 } else { 0.24 },
            Shape {
                attack: if heavy { 0.056 } else { 0.026 },
                sweep,
                ..DRY
            },
            0.61,
        );
        self.air(
            "white",
            wind,
            0.39,
            if up { 2100.0 } else { 6100.0 },
            if up { 7100.0 } else { 640.0 },
            0.2,
            Shape {
                attack: 0.023,
                sweep,
                ..DRY
            },
            0.85,
        );
        self.crack(t, if heavy { 0.59 } else { 0.5 });
        self.play(
            "punch",
            t,
            if moon { 0.24 } else { 0.32 },
            if moon { 1.27 } else { 1.0 },
            DRY,
            f64::INFINITY,
        );
        self.fm(
            t,
            0.104,
            pitch,
            1.426,
            1.8,
            if heavy { 0.52 } else { 0.23 },
            Shape {
                pan: sweep * 0.35,
                ..DRY
            },
            Some(pitch * 0.95),
            OscillatorType::Sine,
        );
        if heavy {
            self.play("drop", t + 0.027, 0.32, 1., DRY, f64::INFINITY);
            self.fm(
                t + 0.013,
                0.088,
                pitch * 2.18,
                1.19,
                0.72,
                0.8,
                Shape {
                    pan: -sweep * 0.55,
                    ..DRY
                },
                None,
                OscillatorType::Sine,
            );
        }
        if moon {
            self.fm(
                t + 0.019,
                0.071,
                320.0,
                2.01,
                0.75,
                0.32,
                Shape {
                    attack: 0.042,
                    sweep: -sweep,
                    ..DRY
                },
                Some(690.0),
                OscillatorType::Sine,
            );
        }
    }

    // Stack inharmonic steel partials. A clean deflection also rings the jade.
    fn clash(&mut self, t: f64, blocked: bool, reflected: bool) {
        let f = if blocked {
            731.0
        } else if reflected {
            1320.0
        } else {
            1167.0
        };
        self.crack(t, if blocked { 0.47 } else { 0.69 });
        self.play(
            "shime",
            t,
            if blocked { 0.24 } else { 0.33 },
            0.85,
            DRY,
            f64::INFINITY,
        );
        self.fm(
            t,
            0.18,
            f,
            1.413,
            2.52,
            if blocked { 0.31 } else { 0.93 },
            DRY,
            None,
            OscillatorType::Sine,
        );
        self.fm(
            t + 0.006,
            0.128,
            f * 1.531,
            1.21,
            1.4,
            0.53,
            Shape { pan: -0.31, ..DRY },
            None,
            OscillatorType::Sine,
        );
        if !blocked {
            self.fm(
                t + 0.012,
                0.08,
                f * 2.006,
                1.31,
                0.69,
                0.73,
                Shape { pan: 0.43, ..DRY },
                None,
                OscillatorType::Sine,
            );
            self.play(
                "jade",
                t + 0.014,
                0.09,
                f / 587.33,
                Shape {
                    attack: 0.019,
                    ..DRY
                },
                f64::INFINITY,
            );
            self.air(
                "white",
                t + 0.015,
                0.32,
                7900.0,
                2600.0,
                0.23,
                Shape { sweep: 0.6, ..DRY },
                0.85,
            );
        }
    }

    fn dash(&mut self, t: f64, last: f64) {
        self.air(
            "white",
            0.0,
            0.58,
            6300.0,
            190.0,
            0.41,
            Shape {
                attack: 0.046,
                sweep: 0.87,
                ..DRY
            },
            0.56,
        );
        self.air(
            "brown",
            0.0,
            0.88,
            280.0,
            48.0,
            0.54,
            Shape {
                attack: 0.079,
                ..DRY
            },
            0.52,
        );
        self.play("punch", t, 0.33, 0.89, DRY, f64::INFINITY);
        if last - t > 0.06 {
            self.crack(last, 0.29);
        }
        self.air(
            "pink",
            0.29,
            0.64,
            410.0,
            3500.0,
            0.28,
            Shape {
                attack: 0.06,
                sweep: -0.81,
                ..DRY
            },
            0.85,
        );
        self.play("shime", 0.452, 0.18, 0.64, DRY, f64::INFINITY);
        for offset in [0.0, 0.019, 0.051, 0.089] {
            self.air(
                "white",
                0.45 + offset,
                0.29 - offset * 2.0,
                2900.0 + random() * 600.0,
                510.0,
                0.092,
                Shape { pan: -0.42, ..DRY },
                0.85,
            );
        }
    }

    fn tide(&mut self, t: f64, last: f64) {
        self.air(
            "brown",
            0.0,
            1.05,
            68.0,
            410.0,
            1.92,
            Shape {
                attack: 0.28,
                sweep: 0.54,
                ..DRY
            },
            0.48,
        );
        self.air(
            "pink",
            0.0,
            0.57,
            370.0,
            3600.0,
            1.19,
            Shape {
                attack: 0.21,
                sweep: -0.7,
                ..DRY
            },
            0.56,
        );
        self.play("punch", t, 0.3, 1., DRY, f64::INFINITY);
        self.fm(
            t,
            0.14,
            184.0,
            1.63,
            1.21,
            0.32,
            Shape {
                attack: 0.009,
                ..DRY
            },
            Some(73.0),
            OscillatorType::Sine,
        );
        self.air(
            "white",
            t,
            0.26,
            3500.0,
            860.0,
            1.48,
            Shape {
                attack: 0.13,
                sweep: 0.51,
                ..DRY
            },
            0.51,
        );
        let wash = f64::max(t + 0.19, last);
        self.air(
            "pink",
            wash,
            0.48,
            660.0,
            2800.0,
            1.36,
            Shape {
                attack: 0.24,
                sweep: -0.57,
                ..DRY
            },
            0.85,
        );
        for offset in [0.0, 0.083, 0.139, 0.31, 0.39] {
            let f = 820.0 + random() * 340.0;
            self.air(
                "white",
                wash + offset,
                0.54,
                f,
                f * 2.24,
                0.116,
                Shape {
                    pan: random() * 0.69,
                    ..DRY
                },
                12.0,
            );
        }
    }

    fn bolt(&mut self, t: f64, last: f64, overload: bool) {
        self.air(
            "white",
            0.0,
            0.36,
            930.0,
            7400.0,
            0.16,
            Shape {
                attack: 0.072,
                ..DRY
            },
            0.85,
        );
        self.crack(t, 0.66);
        self.play("drop", t + 0.018, 0.4, 1.12, DRY, f64::INFINITY);
        for (index, offset) in [0.0, 0.017, 0.068, f64::max(0.147, last - t)]
            .into_iter()
            .enumerate()
        {
            let i = index as f64;
            let f = 1540.0 + random() * 620.0;
            self.fm(
                t + offset,
                0.2,
                f,
                1.37,
                3.6,
                0.054,
                Shape {
                    pan: if i % 2.0 != 0. { 0.51 } else { -0.51 },
                    ..DRY
                },
                Some(142.0),
                OscillatorType::Sawtooth,
            );
            self.air("white", t + offset, 0.38, 7200.0, 370.0, 0.16, DRY, 0.85);
        }
        self.air(
            "brown",
            t + 0.05,
            0.95,
            340.0,
            58.0,
            1.48,
            Shape {
                attack: 0.042,
                ..DRY
            },
            0.49,
        );
        self.air(
            "pink",
            t + 0.12,
            0.75,
            760.0,
            90.0,
            1.12,
            Shape {
                attack: 0.072,
                sweep: -0.49,
                ..DRY
            },
            0.55,
        );
        if overload {
            let roll = f64::max(last, t + 0.18);
            self.play("taiko", roll, 0.31, 0.78, DRY, f64::INFINITY);
            self.air(
                "brown",
                roll + 0.12,
                0.81,
                94.0,
                190.0,
                1.37,
                Shape {
                    attack: 0.18,
                    sweep: 0.57,
                    ..DRY
                },
                0.85,
            );
            for offset in [0.0, 0.052, 0.077] {
                self.fm(
                    roll + offset,
                    0.15,
                    930.0,
                    2.35,
                    3.9,
                    0.073,
                    Shape {
                        sweep: -0.72,
                        ..DRY
                    },
                    Some(136.0),
                    OscillatorType::Sawtooth,
                );
            }
        }
    }

    fn bloom(&mut self, t: f64) {
        self.play(
            "drop",
            t,
            0.24,
            1.17,
            Shape {
                attack: 0.025,
                ..DRY
            },
            f64::INFINITY,
        );
        self.air(
            "pink",
            t,
            0.38,
            740.0,
            4100.0,
            1.25,
            Shape {
                attack: 0.32,
                sweep: 0.62,
                ..DRY
            },
            0.85,
        );
        for (index, f) in [293.66, 349.23, 440.0, 523.25, 587.33, 880.0]
            .into_iter()
            .enumerate()
        {
            let i = index as f64;
            self.pluck(f, t + i * 0.068, 0.24 - i * 0.016, -0.6 + i * 0.24, false);
        }
        self.play(
            "jade",
            t + 0.18,
            0.16,
            1.0,
            Shape {
                attack: 0.022,
                ..DRY
            },
            f64::INFINITY,
        );
    }

    fn surge(&mut self, t: f64) {
        self.play("punch", t, 0.27, 1.15, DRY, f64::INFINITY);
        self.play(
            "bronze",
            t,
            0.31,
            1.0,
            Shape {
                attack: 0.167,
                ..DRY
            },
            f64::INFINITY,
        );
        for (index, f) in [220.0, 330.0, 440.0, 660.0].into_iter().enumerate() {
            let i = index as f64;
            self.play(
                "flute",
                t + i * 0.019,
                0.071 - i * 0.009,
                f / 220.0,
                Shape {
                    attack: 0.09,
                    pan: -0.45 + i * 0.3,
                    ..DRY
                },
                0.58 - i * 0.05,
            );
        }
    }

    fn blood(&mut self, t: f64) {
        self.play("drop", t, 0.41, 1., DRY, f64::INFINITY);
        self.play("punch", t + 0.225, 0.36, 0.88, DRY, f64::INFINITY);
        for dir in [-1.0, 1.0] {
            let at = if dir < 0.0 { t } else { t + 0.21 };
            self.air(
                "white",
                at,
                0.45,
                640.0,
                5800.0,
                0.36,
                Shape {
                    attack: 0.073,
                    sweep: dir * 0.78,
                    ..DRY
                },
                0.85,
            );
            self.fm(
                at + 0.054,
                0.14,
                1200.0 + dir * 230.0,
                1.417,
                1.86,
                0.59,
                Shape {
                    sweep: dir * 0.7,
                    ..DRY
                },
                Some(1320.0 + dir * 170.0),
                OscillatorType::Sine,
            );
        }
    }

    fn ice(&mut self, mut t: f64, freeze: bool) {
        if freeze {
            self.play(
                "jade",
                t,
                0.17,
                0.75,
                Shape {
                    attack: 0.21,
                    ..DRY
                },
                f64::INFINITY,
            );
            self.air(
                "white",
                t,
                0.46,
                670.0,
                7200.0,
                1.18,
                Shape {
                    attack: 0.27,
                    sweep: -0.57,
                    ..DRY
                },
                0.85,
            );
            t += 0.18;
        }
        self.crack(t, 0.53);
        self.play("shime", t, 0.3, 0.88, DRY, f64::INFINITY);
        for (index, f) in [1760.0, 2637.0, 1175.0, 3520.0, 2217.0]
            .into_iter()
            .enumerate()
        {
            let i = index as f64;
            let shard = t + i * i * (if freeze { 0.024 } else { 0.012 });
            let pan = if i % 2.0 != 0. { -0.62 } else { 0.62 };
            self.fm(
                shard,
                0.103 - i * 0.012,
                f,
                1.29,
                0.49,
                if freeze { 1.21 } else { 0.49 },
                Shape { pan, ..DRY },
                None,
                OscillatorType::Sine,
            );
            if i > 1.0 {
                self.air(
                    "white",
                    shard,
                    0.22,
                    7400.0,
                    2100.0,
                    0.059,
                    Shape { pan, ..DRY },
                    0.85,
                );
            }
        }
    }

    fn meteor(&mut self, t: f64, opening: bool) {
        let lead = if opening { 0.38 } else { 0.106 };
        let start = if opening { t } else { f64::max(0.0, t - lead) };
        let impact = if opening { t + lead } else { t };
        let sweep = random() * 0.72;
        self.air(
            "pink",
            start,
            0.79,
            4300.0,
            320.0,
            lead + 0.29,
            Shape {
                attack: lead * 0.86,
                sweep,
                ..DRY
            },
            0.84,
        );
        self.air(
            "white",
            start,
            0.96,
            2350.0 + random() * 310.0,
            740.0,
            lead + 0.22,
            Shape {
                attack: lead * 0.71,
                sweep,
                ..DRY
            },
            17.0,
        );
        self.play(
            if opening { "drop" } else { "punch" },
            impact,
            if opening { 0.43 } else { 0.27 },
            1.,
            DRY,
            f64::INFINITY,
        );
        self.air(
            "brown",
            impact,
            0.87,
            390.0,
            56.0,
            if opening { 1.28 } else { 0.52 },
            DRY,
            0.45,
        );
        self.air("pink", impact, 0.64, 3300.0, 190.0, 0.55, DRY, 0.54);
    }

    fn spirit(&mut self, slot: f64, nine: bool) {
        let f = [440., 587.33, 659.26, 493.88]
            .get(slot as usize)
            .copied()
            .unwrap_or(440.0);
        self.strong_fox = nine;
        self.fang_at = 0.0;
        self.air(
            "pink",
            0.0,
            0.72,
            870.0,
            4270.0,
            0.42,
            Shape {
                attack: 0.09,
                sweep: 0.55,
                ..DRY
            },
            0.85,
        );
        self.fm(
            0.059,
            0.13,
            f * 0.76,
            2.01,
            0.61,
            0.41,
            Shape {
                attack: 0.087,
                pan: 0.42,
                ..DRY
            },
            Some(f * 1.25),
            OscillatorType::Sine,
        );
        self.fm(
            0.244,
            0.094,
            f * 1.245,
            2.01,
            0.46,
            0.48,
            Shape {
                attack: 0.044,
                ..DRY
            },
            Some(f * 0.7),
            OscillatorType::Sine,
        );
        self.air(
            "brown",
            0.14,
            0.77,
            480.0,
            66.0,
            0.83,
            Shape {
                attack: 0.14,
                sweep: 0.68,
                ..DRY
            },
            0.85,
        );
        self.play(
            if nine { "drop" } else { "punch" },
            0.16,
            0.34,
            1.,
            DRY,
            f64::INFINITY,
        );
        if nine {
            self.surge(0.22);
        }
    }

    fn collapse(&mut self, kind: i32, boss: bool, count: f64, contact: f64) {
        let t = contact
            + if boss {
                0.49
            } else if kind == fx::TIDE {
                0.37
            } else {
                0.32
            };
        self.play(
            if boss { "drop" } else { "taiko" },
            contact + 0.058,
            if boss { 0.41 } else { 0.2 },
            0.86,
            DRY,
            f64::INFINITY,
        );
        self.air("brown", contact + 0.06, 0.52, 285.0, 82.0, 0.44, DRY, 0.47);
        self.air(
            "pink",
            t,
            0.38 + f64::min(count, 4.0) * 0.074,
            2700.0,
            470.0,
            if boss { 1.82 } else { 0.74 },
            Shape {
                attack: 0.036,
                sweep: -0.35,
                ..DRY
            },
            0.5,
        );
        if boss {
            self.play(
                "bronze",
                t,
                0.29,
                0.667,
                Shape {
                    attack: 0.023,
                    ..DRY
                },
                f64::INFINITY,
            );
            self.play(
                "bronze",
                t + 0.127,
                0.13,
                1.0,
                Shape {
                    attack: 0.069,
                    pan: 0.25,
                    ..DRY
                },
                f64::INFINITY,
            );
        }
    }

    fn clack(&mut self, t: f64, rate: f64, level: f64) {
        self.play("wood", t, level, rate, DRY, f64::INFINITY);
        self.air("white", t, level * 0.85, 3200.0, 1150.0, 0.054, DRY, 0.85);
    }

    // Schedule the draw at windup, then follow the live countdown for release.
    fn warning(&mut self, e: &Enemy) {
        if e.tell == e.windup - 1 {
            match e.attack {
                attack::SNIPE | attack::CROSSFIRE => {
                    self.air(
                        "pink",
                        0.0,
                        0.55,
                        820.0,
                        3600.0,
                        0.51,
                        Shape {
                            attack: 0.21,
                            ..DRY
                        },
                        2.0,
                    );
                    self.fm(
                        0.0,
                        0.092,
                        167.0,
                        2.98,
                        0.95,
                        0.39,
                        Shape {
                            attack: 0.19,
                            ..DRY
                        },
                        Some(232.0),
                        OscillatorType::Sine,
                    );
                    self.clack(0.0, 1.26, 0.14);
                    if e.attack == attack::CROSSFIRE {
                        self.clack(0.084, 1.48, 0.17);
                    }
                }
                attack::TOLL => {
                    self.play("bronze", 0.0, 0.24, 1.189, DRY, f64::INFINITY);
                }
                attack::ROOTS | attack::BARRAGE => {
                    for i in [0., 1., 2.] {
                        self.clack(
                            i * 0.106,
                            (if e.attack == attack::ROOTS {
                                0.49
                            } else {
                                0.91
                            }) + i * 0.16,
                            0.24,
                        );
                    }
                }
                attack::BLINK | attack::FEINT | attack::MIRROR => {
                    self.air(
                        "white",
                        0.0,
                        0.31,
                        1240.0,
                        5130.0,
                        0.39,
                        Shape {
                            attack: 0.09,
                            sweep: 0.69,
                            ..DRY
                        },
                        0.85,
                    );
                    self.pluck(440.0, 0.0, 0.28, -0.57, false);
                    if e.attack == attack::MIRROR {
                        self.pluck(659.0, 0.11, 0.24, 0.57, false);
                    }
                }
                attack::RAIN | attack::BLIZZARD => {
                    self.air(
                        "pink",
                        0.0,
                        0.63,
                        460.0,
                        4100.0,
                        0.88,
                        Shape {
                            attack: 0.26,
                            sweep: -0.68,
                            ..DRY
                        },
                        0.85,
                    );
                    self.play(
                        "jade",
                        0.03,
                        0.14,
                        if e.attack == attack::RAIN { 1.5 } else { 2.0 },
                        DRY,
                        f64::INFINITY,
                    );
                }
                attack::WALL | attack::BRACE => {
                    self.play("shime", 0.0, 0.21, 0.83, DRY, f64::INFINITY);
                    self.clack(0.022, 0.72, 0.24);
                    if e.attack == attack::WALL {
                        self.play("taiko", 0.15, 0.25, 1., DRY, f64::INFINITY);
                    }
                }
                attack::RITUAL | attack::ECLIPSE | attack::HEX | attack::HOWL => {
                    self.play(
                        "bronze",
                        0.0,
                        0.23,
                        if e.attack == attack::ECLIPSE {
                            0.63
                        } else {
                            0.89
                        },
                        Shape {
                            attack: 0.084,
                            ..DRY
                        },
                        f64::INFINITY,
                    );
                    self.play(
                        "flute",
                        0.0,
                        0.13,
                        if e.attack == attack::HOWL { 1.33 } else { 0.67 },
                        Shape {
                            attack: 0.19,
                            ..DRY
                        },
                        0.73,
                    );
                    self.air(
                        "brown",
                        0.0,
                        0.46,
                        135.0,
                        530.0,
                        0.85,
                        Shape {
                            attack: 0.23,
                            ..DRY
                        },
                        0.85,
                    );
                }
                _ => {
                    let ranged = e.attack == attack::ORB
                        || e.attack == attack::VOLLEY
                        || e.attack == attack::WAVE;
                    self.clack(0.0, if ranged { 1.32 } else { 0.94 }, 0.24);
                    self.play(
                        "taiko",
                        0.024,
                        0.18,
                        if ranged { 1.32 } else { 0.95 },
                        DRY,
                        f64::INFINITY,
                    );
                    self.play(
                        "flute",
                        0.0,
                        0.092,
                        if ranged { 1.0 } else { 0.5 },
                        Shape {
                            attack: 0.177,
                            ..DRY
                        },
                        0.53,
                    );
                }
            }
        }
        if (e.attack == attack::SNIPE && e.tell == 13)
            || (e.attack == attack::CROSSFIRE && e.tell == 24)
        {
            self.pluck(330.0, 0.0, 0.31, -0.17, false);
            self.air(
                "white",
                0.0,
                0.36,
                5140.0,
                410.0,
                0.24,
                Shape {
                    sweep: -0.68,
                    ..DRY
                },
                0.85,
            );
        }
        if (e.attack == attack::BLINK && e.tell == 9) || (e.attack == attack::FEINT && e.tell == 25)
        {
            self.air(
                "white",
                0.0,
                0.45,
                5400.0,
                410.0,
                0.26,
                Shape {
                    attack: 0.016,
                    sweep: 0.65,
                    ..DRY
                },
                0.85,
            );
        }
        if e.attack == attack::TOLL && e.tell == 23 {
            self.play("jade", 0.0, 0.15, 0.445, DRY, f64::INFINITY);
        }
        if e.attack == attack::RITUAL && e.tell == 17 {
            self.clack(0.0, 1.18, 0.24);
        }
        if e.tell == 15 && (e.kind == 6 || e.attack == attack::HOWL) {
            self.clack(0.0, 0.81, 0.24);
        }
    }

    // Eight subdivisions per bar. Dots in the pentatonic phrases are rests.
    fn music(&mut self, s: &JsValue, boss: bool, now: f64) {
        if now + 0.075 < self.next_beat
            || (!boss && number(s, "travel") == crate::engine::GATE_DISTANCE as f64)
        {
            return;
        }
        let region = (number(s, "stage") as usize).saturating_sub(1) % 3;
        let (root, scale, step) = REGIONS[region];
        let interval = step * if boss { 0.81 } else { 1. };
        if self.next_beat == 0. || now - self.next_beat > step {
            self.pulse = (number(s, "tick") / (FPS as f64 * step * 8.)).floor() as usize * 8;
            self.next_beat = now;
        }
        let t = (self.next_beat - now).max(0.);
        self.next_beat = self.next_beat.max(now) + interval;
        let beat = self.pulse % 8;
        let bar = (self.pulse / 8 + 4 * region) % PHRASES.len();
        self.pulse += 1;
        if number(s, "frost") != 0. {
            return;
        }
        let pattern = if boss {
            DRUMS
                .get(number(s, "bossId") as usize)
                .copied()
                .unwrap_or("")
        } else if bar % 2 == 1 {
            "05"
        } else {
            "0"
        };
        let accent = beat == 0 || beat == 4;
        let intensity = if boss {
            1. + 0.14 * (bar % 4) as f64
        } else {
            0.82
        };
        let music = Shape { music: true, ..DRY };
        let rim = Shape {
            pan: -0.24,
            ..music
        };
        if pattern.as_bytes().contains(&(b'0' + beat as u8)) {
            let hit = t + if accent {
                0.
            } else {
                js_sys::Math::random() * 0.012
            };
            let rate = if accent { 1. } else { 1.08 } + random() * 0.026;
            self.play(
                if accent { "taiko" } else { "shime" },
                hit,
                if accent { 0.137 } else { 0.079 } * intensity,
                rate,
                Shape {
                    pan: if accent { 0. } else { 0.26 },
                    ..music
                },
                f64::INFINITY,
            );
            self.play(
                "wood",
                hit + 0.003,
                0.064 * intensity,
                rate * 0.87,
                rim,
                f64::INFINITY,
            );
        }
        if boss && beat == 7 && bar % 2 == 1 {
            self.play(
                "shime",
                t + interval * 0.51,
                0.072,
                1.12,
                rim,
                f64::INFINITY,
            );
        }
        if beat == 0 {
            let bass = root * if bar % 4 == 3 { 0.375 } else { 0.25 };
            self.play(
                "flute",
                t,
                0.033,
                bass / 220.,
                Shape {
                    attack: 0.46,
                    ..music
                },
                interval * 8.6,
            );
            if !boss && bar.is_multiple_of(2) {
                self.play(
                    "flute",
                    t,
                    0.025,
                    root * 0.75 / 220.,
                    Shape {
                        attack: 0.59,
                        pan: 0.32,
                        ..music
                    },
                    interval * 6.,
                );
                self.air(
                    "pink",
                    t,
                    0.082,
                    640.,
                    1480.,
                    1.93,
                    Shape {
                        attack: 0.55,
                        pan: 0.32,
                        ..music
                    },
                    0.85,
                );
            }
        }
        if number(s, "fury") != 0. || number(s, "storm") != 0. || (boss && beat % 2 == 1) {
            return;
        }
        let digit = PHRASES[bar].as_bytes()[beat];
        if digit == b'.' {
            return;
        }
        let degree = (digit - b'0') as usize;
        let f = if boss { root / 2. } else { root }
            * 2f64.powf(scale[degree % 5] as f64 / 12. + (degree / 5) as f64);
        self.pluck(
            f,
            t + 0.009,
            0.121 + random() * 0.012,
            if !beat.is_multiple_of(3) { 0.34 } else { -0.31 },
            true,
        );
    }

    fn score(&mut self, s: &JsValue, delays: &[f64]) {
        let now = self.ctx.current_time();
        let enemies: Array = field(s, "enemies").unwrap_throw().unchecked_into();
        let lead = enemies.iter().find(|e| {
            number(e, "kind") == 6.
                || (number(e, "leader") == number(e, "id") && number(e, "tell") > 0.)
        });
        // Release cues follow the countdown, which Winter Seal can freeze.
        if number(s, "frost") == 0. {
            self.priority = true;
            if let Some(e) = lead.as_ref().filter(|e| number(e, "tell") != 0.) {
                self.warning(&Enemy::read(e));
            } else if now >= self.next_threat {
                for e in enemies.iter() {
                    if number(&e, "kind") < 7. || number(&e, "leader") != 0. {
                        continue;
                    }
                    let e = Enemy::read(&e);
                    if e.tell > 0
                        && (e.tell == e.windup - 1 || (e.attack == attack::SNIPE && e.tell == 13))
                    {
                        self.warning(&e);
                        self.next_threat = now + 0.28;
                        break;
                    }
                }
            }
            self.priority = false;
        }
        let charged = number(s, "charge") == 100.;
        if charged && !self.charged {
            self.pluck(659., 0., 0.16, -0.26, false);
            self.play("jade", 0.089, 0.083, 1.5, DRY, f64::INFINITY);
        }
        self.charged = charged;
        let fox = if number(s, "hp") > 0. && number(s, "foxTicks") > 0. {
            field(s, "foxSlot").and_then(|x| x.as_f64()).unwrap_or(-1.) as i32
        } else {
            -1
        };
        if fox >= 0 && fox != self.lit {
            self.pluck(440., 0., 0.17, -0.32, false);
            self.pluck(660., 0.061, 0.16, 0.32, false);
            if number(s, "foxCombo") == 2. {
                self.play("jade", 0.115, 0.076, 2., DRY, f64::INFINITY);
            }
        }
        self.lit = fox;
        self.music(s, lead.is_some_and(|e| number(&e, "kind") == 6.), now);
        let outcomes = number(s, "outcomes") as i32;
        if outcomes & outcome::RESONANCE != 0 {
            self.surge(0.047);
        }
        let effects: Array = field(s, "effects").unwrap_throw().unchecked_into();
        if effects.length() == 0 {
            return;
        }

        // Preserve insertion order when multiple actions contend for voices.
        let mut first = [None::<f64>; fx::FANG as usize + 1];
        let mut order = Vec::new();
        let (mut deaths, mut killed_by, mut boss_kill, mut critical, mut hurt) =
            (0., 0, false, false, false);
        let (mut release, mut blade, mut last_blade, mut last_cast) =
            (f64::INFINITY, f64::INFINITY, 0f64, 0f64);
        let (mut captain, mut falling) = (0, 0);
        let mut spirit = None;
        for (i, e) in effects.iter().enumerate() {
            let t = delays.get(i).copied().unwrap_or(0.);
            let k = number(&e, "kind") as i32;
            let target = number(&e, "target") as i32;
            let damage = number(&e, "damage");
            if k == fx::ROUT {
                if target > 0 {
                    captain = target;
                } else {
                    falling += 1;
                }
                continue;
            }
            let Some(at) = first.get_mut(k as usize) else {
                continue;
            };
            if at.is_none() {
                order.push(k);
                if k == fx::FOX {
                    spirit = Some((damage, number(&e, "x") == 9.));
                }
            }
            *at = Some(t.min(at.unwrap_or(f64::INFINITY)));
            if matches!(k, fx::DASH | fx::TIDE | fx::BOLT) {
                last_cast = last_cast.max(t);
            }
            if target < 0 && k != fx::BANISH {
                deaths += 1.;
                boss_kill |= target == -6;
                if target == -6 || (!boss_kill && t < release) {
                    killed_by = k;
                    release = t;
                }
            }
            hurt |= k == fx::HIT && damage != 0.;
            if matches!(k, fx::CUT | fx::FINISH | fx::RIPOSTE) {
                blade = blade.min(t);
                last_blade = last_blade.max(t);
                critical |= damage < 0.;
            }
        }
        if captain != 0 {
            self.pluck(
                if captain == 2 { 587. } else { 440. },
                0.,
                0.25,
                -0.39,
                false,
            );
            if captain == 4 {
                self.play("taiko", 0., 0.28, 1., DRY, f64::INFINITY);
            } else {
                self.play(
                    "jade",
                    0.083,
                    0.13,
                    if captain == 7 { 0.75 } else { 1.5 },
                    DRY,
                    f64::INFINITY,
                );
            }
        }
        if falling > 0 {
            self.clack(0., if falling > 1 { 0.52 } else { 0.72 }, 0.17);
        }
        let contact = |k: i32| first[k as usize];
        self.priority = true;
        if boss_kill {
            self.collapse(killed_by, true, deaths, release);
        }
        let counter = contact(fx::PARRY).or(contact(fx::REFLECT));
        if let Some(t) = counter {
            self.clash(t, false, contact(fx::REFLECT).is_some());
        }
        self.priority = false;
        if blade.is_finite() {
            let fury = number(s, "fury") != 0.;
            self.blade(
                if contact(fx::FINISH).is_some() {
                    3.
                } else {
                    number(s, "combo")
                },
                contact(fx::RIPOSTE).is_some(),
                critical,
                blade,
                fury,
            );
            if !fury && last_blade - blade > 0.045 {
                self.crack(last_blade, 0.31);
            }
        }
        for k in order {
            let t = contact(k).unwrap();
            match k {
                fx::FOX => {
                    let (slot, nine) = spirit.unwrap();
                    self.spirit(slot, nine);
                }
                fx::FANG if now >= self.fang_at => {
                    self.fang_at = now + 0.066;
                    self.air(
                        "white",
                        t,
                        0.42,
                        5100.,
                        460.,
                        0.155,
                        Shape {
                            sweep: random() * 0.66,
                            ..DRY
                        },
                        0.85,
                    );
                    self.play(
                        "punch",
                        t,
                        if self.strong_fox { 0.32 } else { 0.22 },
                        if self.strong_fox { 0.82 } else { 1.3 },
                        DRY,
                        f64::INFINITY,
                    );
                }
                fx::FURY => self.blood(t),
                fx::FROST => self.ice(t, true),
                fx::SHATTER => self.ice(t, false),
                fx::STORM => self.meteor(t, true),
                fx::STAR => self.meteor(t, false),
                fx::DASH => self.dash(t, last_cast),
                fx::TIDE => self.tide(t, last_cast),
                fx::BOLT => self.bolt(t, last_cast, outcomes & outcome::OVERLOAD != 0),
                fx::BLOOM => self.bloom(t),
                fx::EMBER => self.air("pink", t, 0.42, 3100., 540., 0.24, DRY, 0.85),
                fx::EVADE if captain == 0 => {
                    self.air(
                        "white",
                        t,
                        0.43,
                        4300.,
                        320.,
                        0.33,
                        Shape {
                            attack: 0.046,
                            sweep: -0.72,
                            ..DRY
                        },
                        0.85,
                    );
                    self.pluck(880., t + 0.045, 0.19, 0.52, false);
                }
                fx::HIT if hurt => {
                    self.play("punch", t, 0.43, 0.83, DRY, f64::INFINITY);
                    self.crack(t, 0.51);
                    self.air("brown", t, 0.64, 550., 134., 0.31, DRY, 0.85);
                }
                fx::HIT if counter.is_none() => self.clash(t, true, false),
                fx::BREAK => {
                    self.play("drop", t, 0.36, 1., DRY, f64::INFINITY);
                    self.ice(t, false);
                }
                fx::GATE => {
                    self.play("bronze", t, 0.27, 1.335, DRY, f64::INFINITY);
                    for (i, f) in [293.66, 440., 587.33, 739.99, 880.].into_iter().enumerate() {
                        self.pluck(f, t + i as f64 * 0.09, 0.24, -0.48 + i as f64 * 0.24, false);
                    }
                }
                _ => {}
            }
        }
        if deaths > 0. && !boss_kill {
            self.collapse(killed_by, false, deaths, release);
        }
    }
}

struct Enemy {
    kind: i32,
    tell: i32,
    attack: i32,
    windup: i32,
}
impl Enemy {
    fn read(e: &JsValue) -> Self {
        Self {
            kind: number(e, "kind") as i32,
            tell: number(e, "tell") as i32,
            attack: number(e, "move") as i32,
            windup: number(e, "windup") as i32,
        }
    }
}

const REGIONS: [(f64, [i32; 5], f64); 3] = [
    (293.66, [0, 3, 5, 7, 10], 0.316),
    (220., [0, 2, 3, 7, 8], 0.348),
    (246.94, [0, 1, 5, 7, 8], 0.29),
];
const PHRASES: [&str; 16] = [
    "0..3.21.", "...10...", "3.45..3.", "2..10...", "5..7.65.", ".3..4.3.", "2.1.3..1", "0.......",
    "..34.5.7", "8..7.5..", "6.5..31.", "..2.1...", "3.5...43", "5..32..1", "0...1.3.", "5.......",
];
const DRUMS: [&str; 9] = [
    "0347", "0256", "047", "036", "027", "04", "0357", "0246", "03456",
];

thread_local! {
    static STAGE:RefCell<Option<Stage>>=const{RefCell::new(None)};
    static BANK:RefCell<Option<Rc<Bank>>>=const{RefCell::new(None)};
}

// The arcade owns the context, gesture recovery and disconnectable output.
#[wasm_bindgen]
pub fn enable(
    on: bool,
    ctx: Option<AudioContext>,
    output: Option<GainNode>,
) -> Result<(), JsValue> {
    STAGE.with_borrow_mut(|stage| {
        if !on {
            *stage = None;
            return Ok(());
        }
        let (Some(ctx), Some(output)) = (ctx, output) else {
            return Ok(());
        };
        if stage.as_ref().is_some_and(|s| s.ctx == ctx) {
            return Ok(());
        }
        let bank = BANK.with_borrow_mut(|cache| {
            if let Some(bank) = cache {
                if bank["white"].sample_rate() == ctx.sample_rate() {
                    return Rc::clone(bank);
                }
            }
            let bank = Rc::new(bake(&ctx));
            *cache = Some(Rc::clone(&bank));
            bank
        });
        *stage = Some(Stage::new(ctx, output, bank)?);
        Ok(())
    })
}
fn with_stage(f: impl FnOnce(&mut Stage)) {
    STAGE.with_borrow_mut(|s| {
        if let Some(stage) = s {
            f(stage)
        }
    });
}
#[wasm_bindgen]
pub fn chime(win: Option<bool>) {
    with_stage(|s| s.chime(win.unwrap_or(true)));
}
#[wasm_bindgen]
pub fn denied() {
    with_stage(|s| {
        s.play("wood", 0., 0.18, 0.61, DRY, f64::INFINITY);
        s.play("shime", 0.032, 0.117, 0.68, DRY, f64::INFINITY);
    });
}
#[wasm_bindgen]
pub fn challenge(keeper: f64) {
    with_stage(|s| s.challenge(keeper));
}
#[wasm_bindgen]
pub fn score(state: &JsValue, delays: Option<Vec<f64>>) {
    with_stage(|s| {
        if s.ctx.state() == AudioContextState::Running {
            s.score(state, delays.as_deref().unwrap_or_default())
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    fn energy(data: &[f32]) -> f64 {
        assert!(data.iter().all(|v| v.is_finite() && v.abs() <= 1.));
        let power = data.iter().map(|&v| f64::from(v).powi(2)).sum::<f64>();
        assert!(power > 0.);
        power
    }
    #[test]
    fn temple_has_independent_early_reflections_and_decaying_tails() {
        for rate in [44100, 48000] {
            let [left, right] = temple(rate as f64, &mut Noise(37));
            assert_ne!(left, right);
            for ear in [left, right] {
                assert_eq!(ear.len(), rate * 17 / 10);
                assert!(ear[..rate * 12 / 1000].iter().all(|&x| x == 0.));
                assert!(energy(&ear) > 0.69);
                assert!(energy(&ear[..rate / 2]) > 100. * energy(&ear[rate..]));
            }
        }
    }
    #[test]
    fn symmetric_monotone_saturation_and_unity_limiter() {
        for curve in [saturation(), ceiling()] {
            energy(&curve);
            assert_eq!(curve.len(), 4097);
            assert_eq!(curve[2048], 0.);
            assert!(curve.windows(2).all(|w| w[1] >= w[0]));
            for (a, b) in curve.iter().zip(curve.iter().rev()) {
                assert_eq!(*a, -b);
            }
        }
        assert_eq!(ceiling()[2816], 0.75);
        assert!((saturation()[4096] - 0.94 * 1.6f32.tanh()).abs() < 1e-6);
    }
    #[test]
    fn every_instrument_is_normalized_and_fades_to_zero() {
        let mut count = 0;
        instruments(44100., &mut Noise(15), |name, data| {
            energy(data);
            assert_eq!(data.last(), Some(&0.), "{name}");
            assert_eq!(
                data.iter().map(|x| x.abs()).fold(0f32, f32::max),
                1.,
                "{name}"
            );
            count += 1;
        });
        assert_eq!(count, 14);
    }
    #[test]
    fn fractional_delay_strings_resonate_at_the_requested_period() {
        let hz = 48000.;
        let mut noise = Noise(48);
        let grain = sample(hz, 0.1, |_, _| noise.next());
        for f in [146.83, 293.66, 587.33] {
            let data = string(hz, f, &grain);
            let period = (hz / f).round() as usize;
            let window = &data[4800..9600];
            let similarity = |lag: usize| {
                window
                    .iter()
                    .zip(&data[4800 + lag..])
                    .map(|(&a, &b)| f64::from(a) * f64::from(b))
                    .sum::<f64>()
            };
            assert!(similarity(period) > 0.95 * energy(window));
            assert!(similarity(period) > similarity(period / 2));
            assert!(energy(&data[..4800]) > energy(&data[72000..76800]));
        }
    }
}
