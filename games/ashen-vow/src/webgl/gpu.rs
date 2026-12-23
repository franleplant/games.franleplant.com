//! WebGL objects are owned by one context. Actor instances share the
//! material programs, texture atlases and VAOs, including the ink passes.
use super::*;
use crate::canvas::*;
use js_sys::{Float32Array, Uint32Array};
use web_sys::{
    HtmlCanvasElement, ImageBitmap, WebGl2RenderingContext as Gl, WebGlProgram, WebGlTexture,
    WebGlUniformLocation, WebGlVertexArrayObject,
};

struct Program {
    handle: WebGlProgram,
    uniforms: HashMap<String, WebGlUniformLocation>,
}
impl Program {
    fn new(gl: &Gl, (vs, fs): (String, String)) -> Self {
        let handle = gl.create_program().unwrap_throw();
        for (kind, source) in [(Gl::VERTEX_SHADER, vs), (Gl::FRAGMENT_SHADER, fs)] {
            let s = gl.create_shader(kind).unwrap_throw();
            gl.shader_source(&s, &source);
            gl.compile_shader(&s);
            if !gl.get_shader_parameter(&s, Gl::COMPILE_STATUS).is_truthy() {
                wasm_bindgen::throw_str(&gl.get_shader_info_log(&s).unwrap_or_default())
            }
            gl.attach_shader(&handle, &s);
            gl.delete_shader(Some(&s));
        }
        gl.link_program(&handle);
        if !gl
            .get_program_parameter(&handle, Gl::LINK_STATUS)
            .is_truthy()
        {
            wasm_bindgen::throw_str(&gl.get_program_info_log(&handle).unwrap_or_default())
        }
        let mut uniforms = HashMap::new();
        for i in 0..num(&gl.get_program_parameter(&handle, Gl::ACTIVE_UNIFORMS)) as u32 {
            let name = gl.get_active_uniform(&handle, i).unwrap_throw().name();
            if let Some(l) = gl.get_uniform_location(&handle, &name) {
                uniforms.insert(name, l);
            }
        }
        Self { handle, uniforms }
    }
    fn mat(&self, gl: &Gl, name: &str, m: Mat) {
        gl.uniform_matrix4fv_with_f32_array(
            self.uniforms.get(name),
            false,
            &m.as_mat4().to_cols_array(),
        )
    }
    fn vector(&self, gl: &Gl, name: &str, v: V) {
        gl.uniform3fv_with_f32_array(self.uniforms.get(name), &v.as_vec3().to_array())
    }
    fn float(&self, gl: &Gl, name: &str, v: f64) {
        gl.uniform1f(self.uniforms.get(name), v as f32)
    }
}
struct Draw {
    program: Rc<Program>,
    vao: WebGlVertexArrayObject,
    count: i32,
    group: usize,
    hull: bool,
}
pub(super) struct Mesh {
    pub asset: Rc<Asset>,
    draws: Vec<Draw>,
    textures: HashMap<(usize, bool), WebGlTexture>,
}
pub(super) struct Renderer {
    pub gl: Gl,
    pub layer: HtmlCanvasElement,
    programs: HashMap<String, Rc<Program>>,
    bones: WebGlTexture,
    pub left: f64,
    pub width: f64,
    pub top: f64,
    pub bottom: f64,
    /// Where the controls begin below the road.
    pub bar: f64,
    aa: bool,
}
impl Renderer {
    pub fn new(gl: Gl, layer: HtmlCanvasElement, aa: bool) -> Self {
        gl.enable(Gl::DEPTH_TEST);
        gl.depth_func(Gl::LEQUAL);
        gl.blend_func_separate(
            Gl::SRC_ALPHA,
            Gl::ONE_MINUS_SRC_ALPHA,
            Gl::ONE,
            Gl::ONE_MINUS_SRC_ALPHA,
        );
        let bones = gl.create_texture().unwrap_throw();
        gl.bind_texture(Gl::TEXTURE_2D, Some(&bones));
        for p in [Gl::TEXTURE_MIN_FILTER, Gl::TEXTURE_MAG_FILTER] {
            gl.tex_parameteri(Gl::TEXTURE_2D, p, Gl::NEAREST as i32);
        }
        Self {
            gl,
            layer,
            bones,
            programs: HashMap::new(),
            left: -1.,
            width: 5.,
            top: 3.,
            bottom: -0.5,
            bar: 0.4,
            aa,
        }
    }
    pub fn begin(&mut self, w: f64, h: f64, x: f64, floor: f64, size: f64) {
        self.left = -x / size;
        self.width = w / size;
        self.top = (floor / size).min(3.28);
        self.bar = (if h > w { 0.78 } else { 0.795 } * h - floor) / size;
        self.bottom = -((h - floor) / size).min(0.47);
        // MSAA resolves the hulls. The extra layer resolution also filters the
        // cel bands and ink inside them, which multisampling cannot see. Two
        // samples per axis land on an exact box filter at a 1x display.
        let scale = (3072. / w).clamp(1., if self.aa { 2. } else { 1.25 });
        let width = (w * scale).round() as u32;
        let height = ((self.top - self.bottom) * size * scale).round() as u32;
        if self.layer.width() != width {
            self.layer.set_width(width)
        }
        if self.layer.height() != height {
            self.layer.set_height(height)
        }
        self.gl.viewport(0, 0, width as i32, height as i32);
        self.gl.depth_mask(true);
        self.gl.clear(Gl::COLOR_BUFFER_BIT | Gl::DEPTH_BUFFER_BIT);
    }
    pub fn upload(&mut self, key: u32, mut asset: Rc<Asset>, images: &[ImageBitmap]) -> Mesh {
        let gl = &self.gl;
        let mut draws = vec![];
        let mut textures = HashMap::new();
        for (group, g) in asset.groups.iter().enumerate() {
            let m = &g.material;
            for (slot, src) in m.maps.iter().enumerate() {
                let Some(i) = *src else { continue };
                let color = slot != 1;
                textures.entry((i, color)).or_insert_with(|| {
                    let t = gl.create_texture().unwrap_throw();
                    gl.bind_texture(Gl::TEXTURE_2D, Some(&t));
                    gl.tex_image_2d_with_u32_and_u32_and_image_bitmap(
                        Gl::TEXTURE_2D,
                        0,
                        if color { Gl::SRGB8_ALPHA8 } else { Gl::RGBA8 } as i32,
                        Gl::RGBA,
                        Gl::UNSIGNED_BYTE,
                        &images[i],
                    )
                    .unwrap_throw();
                    gl.generate_mipmap(Gl::TEXTURE_2D);
                    gl.tex_parameteri(
                        Gl::TEXTURE_2D,
                        Gl::TEXTURE_MIN_FILTER,
                        Gl::LINEAR_MIPMAP_LINEAR as i32,
                    );
                    t
                });
            }
            gl.bind_vertex_array(None);
            let index = gl.create_buffer().unwrap_throw();
            gl.bind_buffer(Gl::ELEMENT_ARRAY_BUFFER, Some(&index));
            gl.buffer_data_with_array_buffer_view(
                Gl::ELEMENT_ARRAY_BUFFER,
                &Uint32Array::from(g.indices.as_slice()),
                Gl::STATIC_DRAW,
            );
            let mut buffers = vec![];
            for (name, n, data) in &g.attrs {
                if data.is_empty() {
                    continue;
                }
                let buf = gl.create_buffer().unwrap_throw();
                gl.bind_buffer(Gl::ARRAY_BUFFER, Some(&buf));
                gl.buffer_data_with_array_buffer_view(
                    Gl::ARRAY_BUFFER,
                    &Float32Array::from(data.as_slice()),
                    Gl::STATIC_DRAW,
                );
                buffers.push((*name, *n, buf));
            }
            for pass in ["", "CONTOUR", "RIM", "SILHOUETTE"] {
                let hull = !pass.is_empty();
                let mut defs = String::new();
                let cache = if asset.procedural.is_some() {
                    if hull {
                        break;
                    }
                    if key == rig::FOX {
                        "fox"
                    } else if key > 0 && key < 100 {
                        "road"
                    } else {
                        "human"
                    }
                    .to_owned()
                } else {
                    defs.push_str("#define USE_SKINNING\n#define USE_COLOR_ALPHA\n");
                    if hull {
                        defs.push_str(&format!("#define HULL\n#define {pass}\n"));
                    }
                    for (name, enabled) in [
                        ("FORM", g.attrs.iter().any(|x| x.0 == "form")),
                        ("PORCELAIN", m.name.contains("porcelain")),
                        ("LINEN", !hull && m.name.contains("linen")),
                        ("MEMBRANE", !hull && m.name.contains("patagium")),
                        ("FLAME", m.flame()),
                        ("EMBERS", hull && key == 2 && m.flame()),
                        ("ODACHI", !hull && key == 102 && !m.flame()),
                        (
                            "SCARF",
                            m.name.contains("scarf") || m.name.contains("streamer"),
                        ),
                        ("USE_MAP", !hull || m.blend),
                        ("EMISSION_MAP", !hull && m.maps[2].is_some()),
                    ] {
                        if enabled {
                            defs.push_str(&format!("#define {name}\n"))
                        }
                    }
                    defs.clone()
                };
                let program = self
                    .programs
                    .entry(cache)
                    .or_insert_with(|| {
                        Rc::new(Program::new(
                            gl,
                            shaders::sources(asset.procedural.as_ref(), &defs),
                        ))
                    })
                    .clone();
                let vao = gl.create_vertex_array().unwrap_throw();
                gl.bind_vertex_array(Some(&vao));
                gl.bind_buffer(Gl::ELEMENT_ARRAY_BUFFER, Some(&index));
                for (name, size, buffer) in &buffers {
                    let i = gl.get_attrib_location(&program.handle, name);
                    if i >= 0 {
                        gl.bind_buffer(Gl::ARRAY_BUFFER, Some(buffer));
                        gl.enable_vertex_attrib_array(i as u32);
                        gl.vertex_attrib_pointer_with_i32(i as u32, *size, Gl::FLOAT, false, 0, 0);
                    }
                }
                draws.push(Draw {
                    program,
                    vao,
                    count: g.indices.len() as i32,
                    group,
                    hull,
                });
            }
            gl.bind_vertex_array(None);
        }
        // Procedural data can be released immediately. Imported meshes
        // share a single asset with the loader for context restoration.
        if let Some(a) = Rc::get_mut(&mut asset) {
            for g in &mut a.groups {
                g.indices = vec![];
                g.attrs = vec![];
            }
        }
        Mesh {
            asset,
            draws,
            textures,
        }
    }
    pub fn draw(&self, key: u32, mesh: &Mesh, rig: &rig::Rig, transparent: bool) {
        let gl = &self.gl;
        let a = &mesh.asset;
        if !mesh
            .draws
            .iter()
            .any(|d| a.groups[d.group].material.blend == transparent)
        {
            return;
        }
        let view = Mat::from_translation(-V::Z * 20.) * Mat::from_rotation_x(14f64.to_radians());
        let proj = Mat::orthographic_rh_gl(
            self.left,
            self.left + self.width,
            self.bottom,
            self.top,
            0.1,
            45.,
        );
        let mv = view * rig.root.local() * a.frame;
        let normal = glam::Mat3::from_mat4(mv.as_mat4()).inverse().transpose();
        let inv = a.frame.inverse();
        let palette: Vec<f32> = a
            .palette
            .iter()
            .flat_map(|&(i, m)| (inv * world(&rig.bones, i) * m).as_mat4().to_cols_array())
            .collect();
        gl.active_texture(Gl::TEXTURE0);
        gl.bind_texture(Gl::TEXTURE_2D, Some(&self.bones));
        gl.tex_image_2d_with_i32_and_i32_and_i32_and_format_and_type_and_opt_array_buffer_view(
            Gl::TEXTURE_2D,
            0,
            Gl::RGBA32F as i32,
            4,
            a.palette.len() as i32,
            0,
            Gl::RGBA,
            Gl::FLOAT,
            Some(&Float32Array::from(palette.as_slice())),
        )
        .unwrap_throw();
        if transparent {
            gl.enable(Gl::BLEND)
        } else {
            gl.disable(Gl::BLEND)
        }
        gl.depth_mask(!transparent);
        gl.front_face(if rig.root.scale.x < 0. {
            Gl::CW
        } else {
            Gl::CCW
        });
        let u = &rig.uniforms;
        for d in &mesh.draws {
            let m = &a.groups[d.group].material;
            if m.blend != transparent {
                continue;
            }
            if m.double && !d.hull {
                gl.disable(Gl::CULL_FACE)
            } else {
                gl.enable(Gl::CULL_FACE);
                gl.cull_face(if d.hull { Gl::FRONT } else { Gl::BACK });
            }
            let p = &d.program;
            gl.use_program(Some(&p.handle));
            gl.bind_vertex_array(Some(&d.vao));
            p.mat(gl, "projectionMatrix", proj);
            p.mat(gl, "viewMatrix", view);
            p.mat(gl, "modelViewMatrix", mv);
            p.mat(gl, "restFrame", a.frame);
            gl.uniform_matrix3fv_with_f32_array(
                p.uniforms.get("normalMatrix"),
                false,
                &normal.to_cols_array(),
            );
            gl.uniform1i(p.uniforms.get("bones"), 0);
            for (slot, name) in ["albedo", "pbr", "emission"].iter().enumerate() {
                if let Some(i) = m.maps[slot] {
                    gl.active_texture(Gl::TEXTURE1 + slot as u32);
                    gl.bind_texture(Gl::TEXTURE_2D, mesh.textures.get(&(i, slot != 1)));
                    gl.uniform1i(p.uniforms.get(*name), 1 + slot as i32);
                }
            }
            p.vector(gl, "bladeAxis", a.blade);
            p.vector(gl, "hairAxis", inv.transform_vector3(-V::X).normalize());
            p.vector(gl, "diffuse", V::ONE);
            // The light in the eyes goes out with the life.
            let ebb = get(&get(u, "ebb"), "value").as_f64().unwrap_or(0.);
            p.vector(gl, "emissive", m.emission * (1. - ebb));
            for name in ["roughness", "metalness", "opacity"] {
                p.float(gl, name, 1.);
            }
            p.float(gl, "unitHeight", 1. / a.frame.y_axis.length());
            p.float(
                gl,
                "organic",
                if ["skin", "face", "flesh", "organic", "muscle"]
                    .iter()
                    .any(|s| m.name.contains(s))
                {
                    1.
                } else {
                    0.
                },
            );
            p.float(
                gl,
                "outline",
                if !d.hull {
                    0.
                } else if key == 0 {
                    0.0038
                } else {
                    0.0035
                },
            );
            for (name, l) in &p.uniforms {
                let v = get(&get(u, name), "value");
                if v.is_undefined() {
                    continue;
                }
                if let Some(x) = v.as_f64() {
                    gl.uniform1f(Some(l), x as f32)
                } else {
                    let x = scalar(&v, "x") as f32;
                    let y = scalar(&v, "y") as f32;
                    if name == "scarfPull" {
                        gl.uniform2f(Some(l), x, y)
                    } else {
                        gl.uniform3f(Some(l), x, y, scalar(&v, "z") as f32)
                    }
                }
            }
            gl.draw_elements_with_i32(Gl::TRIANGLES, d.count, Gl::UNSIGNED_INT, 0);
        }
    }
}
