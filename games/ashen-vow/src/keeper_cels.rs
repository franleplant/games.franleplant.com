//! Cropped atlas bounds and foot pivots for the rig stances in FOES_ART.md.
use crate::{attack::*, canvas::*};
const FRAMES: usize = 14;

// Generate the original readonly literal tuple type from the same atlas
// coordinates as the renderer. No second copy of the table in JS.
macro_rules! atlas {
    ($($cell:tt),* $(,)?) => {
        const CELLS: [[i32; 6]; 9 * FRAMES] = [$($cell),*];
        #[wasm_bindgen(typescript_custom_section)]
        const CELL_TYPES: &str = concat!(
            "type KeeperCells = readonly [",
            $("readonly ", stringify!($cell), ",",)*
            "];"
        );
    };
}
atlas![
    // Red Oni
    [1136, 987, 146, 159, 82, 152],
    [1724, 816, 113, 164, 60, 156],
    [1483, 1307, 136, 148, 84, 143],
    [613, 1459, 164, 146, 112, 138],
    [1619, 1307, 181, 148, 124, 143],
    [1670, 636, 134, 171, 56, 164],
    [879, 1459, 173, 145, 116, 139],
    [1214, 0, 125, 217, 53, 209],
    [548, 987, 115, 161, 67, 141],
    [507, 636, 131, 176, 92, 149],
    [299, 1307, 120, 151, 48, 157],
    [1524, 987, 134, 157, 50, 150],
    [638, 636, 122, 175, 54, 197],
    [0, 245, 116, 201, 43, 146],
    // River Spirit
    [707, 1150, 98, 154, 53, 149],
    [805, 1150, 101, 154, 53, 151],
    [906, 1150, 104, 154, 53, 149],
    [777, 1459, 102, 146, 63, 129],
    [346, 1459, 110, 147, 70, 134],
    [141, 1150, 94, 156, 38, 139],
    [183, 1607, 116, 141, 78, 128],
    [235, 1150, 103, 156, 54, 155],
    [419, 1307, 100, 151, 63, 147],
    [1052, 1459, 104, 145, 65, 126],
    [338, 1150, 98, 156, 41, 154],
    [1010, 1150, 112, 154, 50, 149],
    [1156, 1459, 116, 145, 43, 164],
    [1272, 1459, 100, 145, 55, 121],
    // Ashen Lord
    [1282, 816, 170, 166, 79, 159],
    [1576, 816, 148, 165, 60, 157],
    [1658, 987, 165, 157, 82, 152],
    [704, 1307, 202, 150, 115, 142],
    [0, 1459, 215, 148, 130, 143],
    [246, 987, 161, 162, 56, 155],
    [1573, 1459, 207, 143, 123, 138],
    [858, 0, 157, 219, 53, 211],
    [1122, 1150, 137, 154, 65, 140],
    [663, 987, 188, 161, 101, 148],
    [1282, 987, 117, 159, 47, 165],
    [883, 816, 134, 167, 51, 160],
    [483, 446, 139, 187, 51, 203],
    [1640, 0, 126, 203, 65, 145],
    // Thorn Matron
    [135, 636, 146, 179, 83, 174],
    [760, 636, 111, 175, 55, 173],
    [1224, 636, 138, 174, 82, 169],
    [871, 636, 152, 175, 97, 158],
    [1505, 636, 165, 173, 113, 160],
    [879, 446, 106, 184, 41, 167],
    [612, 816, 150, 168, 107, 155],
    [1524, 0, 116, 206, 46, 202],
    [396, 636, 111, 177, 60, 156],
    [0, 446, 137, 190, 83, 157],
    [1105, 446, 110, 181, 43, 179],
    [281, 636, 115, 179, 38, 174],
    [0, 987, 125, 163, 43, 182],
    [1679, 446, 129, 180, 66, 136],
    // Dusk Ronin
    [519, 1307, 185, 151, 92, 144],
    [1362, 636, 143, 174, 60, 166],
    [436, 1150, 171, 156, 94, 151],
    [1062, 1607, 215, 136, 131, 128],
    [424, 1607, 226, 137, 148, 132],
    [234, 816, 153, 170, 56, 163],
    [1277, 1607, 218, 135, 140, 130],
    [402, 0, 151, 237, 53, 229],
    [1487, 1150, 140, 153, 75, 128],
    [1372, 1459, 201, 145, 119, 125],
    [299, 1607, 125, 141, 51, 147],
    [456, 1459, 157, 147, 68, 140],
    [116, 245, 143, 201, 51, 223],
    [253, 446, 94, 188, 40, 112],
    // Bell Keeper
    [0, 1307, 133, 152, 94, 145],
    [1259, 1150, 89, 154, 60, 146],
    [906, 1307, 133, 150, 96, 145],
    [1495, 1607, 170, 135, 123, 127],
    [650, 1607, 190, 137, 133, 132],
    [1215, 446, 130, 181, 56, 174],
    [0, 1607, 183, 142, 126, 127],
    [735, 0, 123, 227, 53, 219],
    [1399, 987, 125, 159, 77, 128],
    [0, 1150, 141, 157, 102, 121],
    [1780, 1459, 108, 143, 57, 149],
    [1039, 1307, 114, 150, 56, 143],
    [985, 446, 120, 182, 54, 204],
    [125, 987, 121, 163, 43, 98],
    // Frost Wyrm
    [1023, 636, 201, 175, 55, 168],
    [207, 0, 195, 241, 65, 233],
    [387, 816, 225, 169, 64, 164],
    [553, 0, 182, 235, 63, 227],
    [614, 245, 189, 194, 70, 190],
    [851, 987, 172, 161, 51, 154],
    [0, 0, 207, 245, 74, 241],
    [1015, 0, 199, 219, 42, 210],
    [0, 816, 234, 171, 67, 162],
    [1339, 0, 185, 212, 63, 205],
    [1345, 446, 224, 181, 44, 187],
    [1073, 245, 193, 192, 45, 161],
    [840, 1607, 222, 137, 35, 157],
    [259, 245, 249, 200, 111, 177],
    // Twin Mask
    [1017, 816, 139, 167, 68, 160],
    [1156, 816, 126, 167, 61, 159],
    [407, 987, 141, 162, 72, 157],
    [133, 1307, 166, 152, 102, 144],
    [1627, 1150, 188, 153, 116, 148],
    [1348, 1150, 139, 154, 56, 147],
    [1153, 1307, 180, 150, 110, 145],
    [1766, 0, 120, 203, 64, 194],
    [762, 816, 121, 168, 56, 160],
    [1333, 1307, 150, 149, 87, 142],
    [607, 1150, 100, 156, 47, 162],
    [1023, 987, 113, 160, 50, 153],
    [1452, 816, 124, 166, 51, 188],
    [1804, 636, 91, 164, 40, 120],
    // Sun Eater
    [1266, 245, 149, 191, 69, 194],
    [1415, 245, 149, 191, 69, 196],
    [1564, 245, 149, 191, 69, 194],
    [1713, 245, 142, 191, 70, 182],
    [939, 245, 134, 193, 82, 188],
    [622, 446, 143, 187, 44, 178],
    [347, 446, 136, 188, 93, 183],
    [137, 446, 116, 190, 61, 197],
    [508, 245, 106, 195, 70, 199],
    [803, 245, 136, 194, 76, 183],
    [765, 446, 114, 187, 57, 194],
    [0, 636, 135, 180, 68, 183],
    [215, 1459, 131, 148, 61, 177],
    [1569, 446, 110, 181, 58, 164],
];
#[wasm_bindgen(js_name=keeperCells, unchecked_return_type="KeeperCells")]
pub fn keeper_cells() -> J {
    array(&CELLS.map(|row| array(&row.map(js))))
}

#[derive(Default)]
struct Stance {
    id: f64,
    attack: i32,
    tell: f64,
    windup: f64,
    retreat: f64,
    exposed: bool,
    released: bool,
}
impl Stance {
    fn select(
        &self,
        step: f64,
        time: f64,
        fraction: f64,
        incoming: f64,
        wound: f64,
        walk: bool,
        reduced: bool,
    ) -> usize {
        const GUARD: usize = 0;
        const BRACE: usize = 3;
        const LUNGE: usize = 4;
        const LIFT: usize = 5;
        const SLAM_FRAME: usize = 6;
        const INVOKE: usize = 7;
        const RELEASE: usize = 8;
        const EXPOSED: usize = 9;
        const LEAP: usize = 10;
        const FLINCH: usize = 11;
        let left = self.tell - fraction;
        if step < 1.0 {
            return if step == 0.0 {
                LUNGE
            } else if step < 0.64 {
                LEAP
            } else {
                INVOKE
            };
        }
        let rush = matches!(self.attack, RUSH | FEINT | BLINK);
        let melee = rush || self.attack == SLAM;
        if melee && (incoming < 0.11 || self.tell != 0.0 && left < 3.0) {
            return if rush { LUNGE } else { SLAM_FRAME };
        }
        if self.retreat != 0.0 {
            return if self.retreat > 11.0 {
                FLINCH
            } else if self.retreat > 3.0 {
                LEAP
            } else {
                GUARD
            };
        }
        if !reduced && wound > 0.03 && wound < 0.13 {
            return FLINCH;
        }
        if self.exposed {
            return EXPOSED;
        }
        if self.tell != 0.0 {
            if self.windup - left < 3.0 {
                return GUARD;
            }
            if self.attack == FEINT && left > 15.0 {
                return if left > 27.0 {
                    BRACE
                } else if left > 20.0 {
                    LIFT
                } else {
                    LEAP
                };
            }
            if melee {
                return if rush { BRACE } else { LIFT };
            }
            return if self.released { RELEASE } else { INVOKE };
        }
        if reduced || !walk {
            return GUARD;
        }
        [1, 0, 2, 0][(((time * 1.37 + self.id * 0.1341) % 1.0) * 4.0).floor() as usize]
    }
}
#[wasm_bindgen(js_name=keeperCel)]
pub fn keeper_cel(
    e: &J,
    time: f64,
    fraction: f64,
    incoming: f64,
    wound: f64,
    walk: bool,
    reduced: bool,
) -> usize {
    Stance {
        id: scalar(e, "id"),
        attack: scalar(e, "move") as i32,
        tell: scalar(e, "tell"),
        windup: scalar(e, "windup"),
        retreat: scalar(e, "retreat"),
        exposed: crate::flag(e, "open") || crate::flag(e, "stun"),
        released: scalar(e, "shot") >= 0.0,
    }
    .select(
        crate::foes::wave_step(e, fraction),
        time,
        fraction,
        incoming,
        wound,
        walk,
        reduced,
    )
}

#[wasm_bindgen(js_name=fallenKeeperCel)]
pub fn fallen_keeper_cel(initial: f64, age: f64) -> f64 {
    if age < 0.052 {
        initial
    } else if age < 0.32 {
        12.0
    } else {
        13.0
    }
}
#[wasm_bindgen(js_name=keeperSprites)]
pub fn keeper_sprites(c: Context, atlas: J) -> J {
    // Cache one white silhouette, even when rendering an entire defeat sequence.
    let flash = canvas();
    let mask = context(&flash);
    let last = Cell::new(None);
    let draw = move |id: f64, frame: f64, x: f64, y: f64, size: f64, white: J, fall: J| {
        let index = id as usize * FRAMES
            + fallen_keeper_cel(frame, fall.as_f64().unwrap_or_default()) as usize;
        let [sx, sy, w, h, px, py] = CELLS[index].map(f64::from);
        let scale = size / 144.0;
        let white = white.is_truthy();
        if white && last.replace(Some(index)) != Some(index) {
            put(&flash, "width", w);
            put(&flash, "height", h);
            let mask = ctx(&mask);
            crop(mask, &atlas, [sx, sy, w, h], [0.0, 0.0, w, h]);
            mask.set_global_composite_operation("source-in")
                .unwrap_throw();
            mask.set_fill_style_str("#fffada");
            mask.fill_rect(0.0, 0.0, w, h);
        }
        let (img, x0, y0) = if white {
            (&flash, 0.0, 0.0)
        } else {
            (&atlas, sx, sy)
        };
        crop(
            &c,
            img,
            [x0, y0, w, h],
            [x - px * scale, y - py * scale, w * scale, h * scale],
        );
    };
    Closure::wrap(Box::new(draw) as Box<dyn Fn(f64, f64, f64, f64, f64, J, J)>).into_js_value()
}
#[test]
fn keeper_windup_contact_and_fall() {
    let mut e = Stance {
        attack: FEINT,
        windup: 40.0,
        ..Default::default()
    };
    assert_eq!(
        [40., 30., 25., 17., 10., 2.].map(|t| {
            e.tell = t;
            e.select(1., 0., 0., 1., 1., false, false)
        }),
        [0, 3, 5, 10, 3, 4]
    );
    assert_eq!(
        [0., 0.4, 0.64].map(|s| e.select(s, 0., 0., 1., 1., false, false)),
        [4, 10, 7]
    );
    assert_eq!(
        [0.051, 0.052, 0.32].map(|age| fallen_keeper_cel(4., age)),
        [4., 12., 13.]
    );
}
