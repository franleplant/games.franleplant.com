//! Painted hero cels. Each cut records source bounds, hip pivot and standing scale.
use crate::canvas::*;
const CUTS: [[[f64; 6]; 6]; 4] = [
    [
        [20.0, 165.0, 437.0, 269.0, 256.0, 0.612],
        [550.0, 120.0, 389.0, 303.0, 773.0, 0.742],
        [1045.0, 114.0, 480.0, 323.0, 1282.0, 0.818],
        [32.0, 550.0, 386.0, 376.0, 253.0, 0.955],
        [532.0, 575.0, 452.0, 369.0, 740.0, 0.832],
        [1030.0, 662.0, 492.0, 289.0, 1295.0, 0.695],
    ],
    [
        [45.0, 89.0, 394.0, 361.0, 262.0, 0.826],
        [529.0, 55.0, 448.0, 396.0, 776.0, 0.918],
        [1075.0, 110.0, 402.0, 346.0, 1271.0, 0.705],
        [23.0, 517.0, 379.0, 477.0, 277.0, 1.084],
        [520.0, 515.0, 365.0, 475.0, 750.0, 1.047],
        [1027.0, 549.0, 429.0, 440.0, 1278.0, 0.976],
    ],
    [
        [22.0, 48.0, 463.0, 395.0, 294.0, 0.832],
        [527.0, 47.0, 408.0, 423.0, 782.0, 0.851],
        [1036.0, 47.0, 429.0, 427.0, 1296.0, 0.86],
        [14.0, 538.0, 456.0, 424.0, 279.0, 0.87],
        [520.0, 544.0, 392.0, 449.0, 762.0, 0.899],
        [1033.0, 544.0, 406.0, 452.0, 1287.0, 0.889],
    ],
    [
        [22.0, 47.0, 425.0, 432.0, 289.0, 0.889],
        [522.0, 49.0, 471.0, 390.0, 783.0, 0.813],
        [1033.0, 47.0, 432.0, 429.0, 1309.0, 0.856],
        [17.0, 535.0, 395.0, 460.0, 273.0, 0.864],
        [520.0, 539.0, 398.0, 452.0, 774.0, 0.912],
        [1028.0, 544.0, 416.0, 409.0, 1290.0, 0.815],
    ],
];
// Leading foot contact, compression, passing, toe-off and extension.
const STRIDE: [(usize, usize); 10] = [
    (3, 2),
    (3, 3),
    (2, 2),
    (2, 5),
    (2, 3),
    (2, 1),
    (2, 4),
    (3, 5),
    (3, 4),
    (3, 1),
];
pub(crate) const STRIDE_LENGTH: f64 = STRIDE.len() as f64;

fn cut(sheet: &J, [x, y, w, h, pivot, size]: [f64; 6]) -> J {
    let c = surface(w, h);
    blit(&c, sheet, -x, -y);
    record!(
        ("img", image(&c)),
        ("anchor", (pivot - x) / w),
        ("size", size)
    )
}

#[wasm_bindgen(js_name=heroCels)]
pub fn hero_cels(sheets: J) -> J {
    let cel = |row: usize, i: usize| cut(&at(&sheets, row as f64), CUTS[row][i]);
    let row = |r| array(&(0..6).map(|i| cel(r, i)).collect::<Vec<_>>());
    record!(
        ("dash", row(0)),
        ("channeling", row(1)),
        ("stride", array(&STRIDE.map(|(r, i)| cel(r, i))))
    )
}
pub(crate) fn stride_frame(stride: f64) -> f64 {
    ((stride % 1.0) * STRIDE_LENGTH).floor()
}
pub(crate) fn attack_frame(age: f64, leap: bool, combo: f64) -> usize {
    if leap {
        if age < 0.255 {
            4
        } else {
            5
        }
    } else if age < 0.15 {
        if combo == 1.0 {
            1
        } else {
            2
        }
    } else if combo == 1.0 {
        2
    } else {
        0
    }
}

#[test]
fn hero_cel_contacts_and_recovery() {
    assert_eq!(
        [0.0, 0.2, 0.7, 1.0].map(|t| STRIDE[stride_frame(t) as usize]),
        [(3, 2), (2, 2), (3, 5), (3, 2)]
    );
    assert_eq!([0.149, 0.15].map(|t| attack_frame(t, false, 1.0)), [1, 2]);
    assert_eq!([0.149, 0.15].map(|t| attack_frame(t, false, 2.0)), [2, 0]);
    assert_eq!([0.254, 0.255].map(|t| attack_frame(t, true, 3.0)), [4, 5]);
}
