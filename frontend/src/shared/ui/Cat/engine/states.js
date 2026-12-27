// Состояния котика: чтение по кругу и семь реакций. Чтение задано ключами во времени, реакция одной позой.
// Эмоция у каждого состояния своя: чтение увлечённость, error испуг, lost растерянность, warning грусть, search недоумение, empty мечты, drafts раздумья, idea радость, parse сосредоточенность.
// Каждый ключ чтения меняет только то, что в нём названо. Лист считает физика: hold и phi ведут его лапой (phi в градусах, 0 справа, 180 слева).

import { CHECK, NOTE_FROM, NOTE_TO, NOTES, sheetPoint, TICK } from "./board.js";

export const L_OUT = { lx: 384, ly: 463, la: 146 };
export const L_LIFT = { lx: 292, ly: 424, la: 150 }; // над дальним краем книжки: отсюда лапа уходит за обложку
export const L_DOWN = { lx: 325, ly: 515, la: 143 };
export const R_UP = { rx: 588, ry: 520, ra: 132 };
export const R_DOWN = { rx: 599, ry: 590, ra: 93 };
export const R_LIFT = { rx: 735, ry: 542, ra: 96 }; // тоже над дальним краем
export const R_CORNER = { rx: 729, ry: 648, ra: 72 };
const KEEN = { brow: 0.75, browLy: -2, browRy: -2, browLa: 0.1, browRa: 0.1, hoodL: 0, hoodR: 0, spark: 0.7, blush: 0.45, joy: 0.55, sad: 0, wavy: 0, aside: 0, pout: 0, oh: 0, grin: 0 }; // увлечён книгой
const PRYING = { ...KEEN, browLy: -9, browRy: -9, browLa: 0.3, browRa: 0.3, spark: 1, joy: 0, oh: 0.75 }; // любопытно, что под листом
export const CALM = { gx: -4, gy: 0, eye: 1, earL: 0, earR: 0, headX: -13, headY: 14, headR: 6.3, yaw: -0.4, pitch: 0.95, sway: 0, rise: 0, smile: 0, lid: 0, ...KEEN };
export const T_REST = [[786, 632], [822, 621], [857, 597], [883, 561], [894, 521], [897, 478]];
export const T_IN = [[786, 632], [826, 618], [858, 588], [874, 546], [872, 502], [856, 462]];
export const T_OUT = [[786, 632], [824, 626], [866, 606], [899, 574], [917, 533], [922, 490]];
export const T_STIFF = [[786, 632], [821, 612], [848, 578], [862, 534], [866, 488], [862, 440]];

export const T_TUCK = [[786, 632], [768, 602], [748, 566], [734, 528], [722, 490], [712, 452]]; // хвост спрятан за спиной

export const PAGES = ["pizza", "ramen", "cake", "fruit"];

/** Заглянул под лист, перевернул его себе на лапку и слегка отдёрнул её */
export const READING = {
    length: 5,
    keys: [
        { t: 0, gv: 1 / 6, ...CALM },
        { t: 0.22, gx: 3, gy: 2, ...R_DOWN },
        { t: 0.46, rx: 668, ry: 562, ra: 78, sway: 1.2, gx: 8, gy: 5 },
        { t: 0.71, ...R_CORNER, hold: 0, phi: 0, sway: 2.6, rise: -4, headY: 18, headX: -8, T: T_IN, ...KEEN },
        { t: 0.8, hold: 1, phi: 0, sway: 2.7 },
        { t: 1.3, phi: 36, sway: 4, rise: -6, headX: 12, headY: 28, headR: 14, yaw: 0.35, pitch: 1.05, follow: 0, gx: 9, gy: 6, eye: 1.2, ...PRYING },
        { t: 1.66, phi: 41, sway: 4.5, headX: 14, headR: 15.5, eye: 1.3 },
        { t: 1.82, phi: 39, sway: 4, headR: 14.5, follow: 0, eye: 1.3, breeze: 0, under: 0, ...PRYING },
        { t: 2.4, phi: 84, hold: 1, breeze: 0.3, sway: 0, rise: 1, headX: -9, headY: 15, headR: 6.3, yaw: -0.3, pitch: 0.95, follow: 1, eye: 1.12, under: 1, limp: 0, ...KEEN, joy: 1, blush: 0.8, browLy: -6, browRy: -6 },
        { t: 2.52, phi: 100, hold: 0, breeze: 0.45, rx: 545, ry: 506, ra: 148 },
        { t: 2.65, rx: 532, ry: 501, ra: 151 },
        { t: 2.86, breeze: 0.3, rx: 566, ry: 510, ra: 140, sway: -1.2, T: T_OUT, limp: 0.2 },
        // Лист лёг на лапку, она лежит где лежала. Котик посмотрел на неё, моргнул
        { t: 2.95, only: true, ...R_UP },
        { t: 3.08, only: true, breeze: 0, follow: 1, eye: 1.05, earL: 0, earR: 0, lid: 0, limp: 1 },
        { t: 3.16, only: true, rx: 599, ry: 552, ra: 106 },
        { t: 3.34, ...R_DOWN, follow: 0, sway: -0.8, headX: -20, headY: 21, headR: 1, yaw: -0.9, pitch: 1.08, gx: -8, gy: 5, eye: 1.15, earL: 0.05, earR: -0.05, T: T_REST, ...KEEN, joy: 0.1, browLy: -8, browRy: 1 },
        { t: 3.45, lid: 0 },
        { t: 3.52, lid: 1 },
        { t: 3.6, lid: 0 },
        { t: 3.74, ...L_DOWN, sway: -0.8, rise: 0 },
        // И слегка отдёрнул её к себе
        { t: 4.12, ...L_OUT, sway: 0.8, rise: 2, headX: -14, headY: 15, headR: 4.5, yaw: -0.6, pitch: 0.95, eye: 1.04, under: 1, ...KEEN },
        { t: 4.22, only: true, under: 0 },
        { t: 4.34, ...L_OUT, sway: 0.3, rise: 0.5, gx: -7, gy: 4, eye: 1, limp: 0 },
        { t: 4.66, ...L_DOWN, sway: -0.2, rise: 0 },
        { t: 4.84, ...CALM },
        { t: 5, ...CALM },
    ],
};

// ── Разбор рецепта ──
// Ведёт левой лапкой по строчкам, правой записывает найденное на чистую страницу, задумывается, догадывается, отмечает всё галочками и переворачивает лист

/** Кисть, чей кончик стоит на странице в точке u, v. side: 1 правая страница и правая лапа, -1 левые */
function touch(side, u, v, lift = 0) {
    const [x, y] = sheetPoint(side * u, 0, v), [sx, sy] = side > 0 ? [655, 420] : [482, 380], a = Math.atan2(y - sy, x - sx), tip = side > 0 ? 46 : 40;
    const hand = [x - Math.cos(a) * tip, y - Math.sin(a) * tip - lift], deg = a * 180 / Math.PI;
    return side > 0 ? { rx: hand[0], ry: hand[1], ra: deg } : { lx: hand[0], ly: hand[1], la: deg };
}
const TO_LEFT = { gx: -3, gy: 7, headX: -15, headY: 20, headR: 4.5, yaw: -0.6, pitch: 1.08, eye: 1.06 };
const FAR_LEFT = { gx: -11, gy: 6, headX: -23, headY: 21, headR: 1, yaw: -1.05, pitch: 1.05, eye: 1.06 };
const TO_RIGHT = { gx: 9, gy: 7, headX: 7, headY: 24, headR: 11, yaw: 0.4, pitch: 1.08, eye: 1.04 };
const NEAR_RIGHT = { gx: 2, gy: 7, headX: -3, headY: 23, headR: 7.5, yaw: -0.1, pitch: 1.08, eye: 1.04 };
const BUSY = { ...KEEN, joy: 0.35, browLy: 0, browRy: 0, browLa: -0.12, browRa: -0.12, pout: 0.2 }; // сосредоточен
const FOUND = { ...KEEN, brow: 1, browLy: -9, browRy: -9, joy: 0.6, spark: 1 }; // нашёл в тексте
const PONDER = { ...KEEN, brow: 1, browLy: -10, browRy: 1, browLa: 0.1, browRa: -0.35, hoodR: 0.14, aside: 0.9, joy: 0, blush: 0.3 };
const PROUD = { ...KEEN, brow: 1, browLy: -6, browRy: -6, joy: 1, blush: 1, spark: 1 };

const parsing = [{ t: 0, gv: 1 / 6, note: 0, done: 0, ...CALM, ...R_DOWN, ...L_DOWN, T: T_REST }];
const at = (t, k) => parsing.push({ t, only: true, ...k });
/** Прочитал строчку: лапка едет вдоль неё, глаза и голова следом */
function readLine(t, v, long) {
    at(t, { ...L_DOWN }); at(t + 0.15, { ...BUSY });
    at(t + 0.34, { ...touch(-1, 0.2, v), ...TO_LEFT });
    at(t + 0.34 + long * 0.5, { ...touch(-1, 0.37, v) });
    at(t + 0.34 + long, { ...touch(-1, 0.55, v), ...FAR_LEFT });
    at(t + 0.5 + long, { ...FAR_LEFT, ...BUSY });
    at(t + 0.72 + long, { ...L_DOWN, ...FOUND, eye: 1.2, headY: 17, sway: 0, rise: 2 });
}
/** Записал строку номер row: кончик лапки ведёт линию */
function writeLine(t, row, long) {
    const { v } = NOTES[row], end = t + 0.5 + long;
    at(t, { ...R_DOWN, note: row }); at(t + 0.22, { ...touch(1, 0.72, v, 26), sway: 0.8, rise: 0 });
    at(t + 0.4, { ...touch(1, NOTE_FROM + 0.06, v), ...TO_RIGHT, ...BUSY, sway: 1.8 - row * 0.5, rise: -3, T: T_IN });
    at(t + 0.5, { ...touch(1, NOTE_FROM, v), note: row });
    for (const k of [0.25, 0.5, 0.75]) at(t + 0.5 + long * k, { ...touch(1, NOTE_FROM + (NOTE_TO - NOTE_FROM) * k, v), note: row + k });
    at(end, { ...touch(1, NOTE_TO, v), ...NEAR_RIGHT, ...BUSY, note: row + 1, sway: 0.4, rise: -1 });
    at(end + 0.22, { ...touch(1, NOTE_TO + 0.05, v, 24) }); at(end + 0.45, { ...R_DOWN, sway: 0, rise: 0, T: T_REST });
}
readLine(0.2, 0.36, 1.15);
writeLine(2.15, 0, 1.2);
readLine(4.05, 0.21, 0.95);
writeLine(5.8, 1, 1.05);
// Задумался: лапка у щеки, взгляд уходит вверх, ухо дрогнуло
at(7.35, { cR: 0, headS: 0.93, earR: 0, earL: 0, lid: 0 });
at(7.6, { rx: 555, ry: 492, ra: 165, cR: 0.1 }); at(7.78, { rx: 560, ry: 446, ra: 214, cR: 0.6 });
at(7.98, { rx: 611, ry: 426, ra: 258, cR: 1, headS: 0.95, headX: -4, headY: 4, headR: 9, yaw: -0.1, pitch: 0.4, gx: -7, gy: -8, eye: 1.08, ...PONDER, T: T_OUT });
at(8.5, { gx: -7, gy: -8, earR: 0, headR: 9 }); at(8.58, { earR: 0.16 }); at(8.68, { earR: -0.03 }); at(8.8, { earR: 0 }); at(8.72, { gx: 7, gy: -9, headR: 7, yaw: 0.1 });
at(9.3, { gx: 7, gy: -9, headR: 7, yaw: 0.1, lid: 0, ...PONDER }); at(9.36, { lid: 1 }); at(9.44, { lid: 0 });
// Догадался
at(9.5, { rx: 611, ry: 426, ra: 258, cR: 1, headX: -4, headY: 5, earL: 0 });
at(9.66, { headX: -4, headY: -9, headR: 2, headS: 0.95, yaw: 0, pitch: 0.2, gx: 0, gy: 0, eye: 1.4, rise: 9, earL: 0.1, earR: -0.1, ...PROUD, browLy: -13, browRy: -13 });
at(9.72, { rx: 560, ry: 450, ra: 212, cR: 0.6 }); at(9.9, { rx: 556, ry: 508, ra: 158, cR: 0.1 }); at(10.05, { cR: 0, headS: 0.93, rise: 0, earL: 0, earR: 0 });
writeLine(10.05, 2, 0.8);
// Отметил всё по порядку
for (const row of [0, 1, 2]) {
    const t = 12.0 + row * 0.42, { v } = NOTES[row];
    at(t - 0.14, { ...touch(1, TICK - 0.02, v, 28), headY: 19, done: row });
    at(t, { ...touch(1, TICK + CHECK[0][0], v + CHECK[0][1]), ...TO_RIGHT, ...PROUD, joy: 0.6, headY: 26, done: row }); at(t + 0.07, { ...touch(1, TICK + CHECK[1][0], v + CHECK[1][1]), done: row + 0.4 }); at(t + 0.18, { ...touch(1, TICK + CHECK[2][0], v + CHECK[2][1]), done: row + 1 });
}
// Полюбовался
at(13.05, { ...touch(1, TICK, 0.26, 30) }); at(13.3, { ...R_DOWN, sway: 0, rise: 3, headX: -8, headY: 12, headR: 9, yaw: 0.1, pitch: 0.8, gx: 5, gy: 5, eye: 1.1, ...PROUD, T: T_OUT });
at(13.42, { lid: 0 }); at(13.54, { lid: 1 }); at(13.95, { lid: 1, headR: 3.5 }); at(14.08, { lid: 0 });
at(14.35, { ...CALM, ...R_DOWN, ...L_DOWN, T: T_REST });
const TURN_AT = 14.35;
export const PARSING = {
    length: TURN_AT + READING.length,
    keys: [...parsing.sort((a, b) => a.t - b.t), ...READING.keys.slice(1).map((k) => ({ ...k, t: k.t + TURN_AT }))],
};
export const NOTE_PAGES = ["notes", "notes2"];

// Лапы реакций: плечо и кисть сняты с картинок приложения
const CHEEK = { cR: 1, rx: 611, ry: 426, ra: 258, headS: 0.95 };
const CHIN = { cL: 1, lx: 398, ly: 416, la: 272, headS: 0.94 };

/** art: рисунок в книге, без него котик лист не переворачивает. pose: чем поза отличается от спокойного чтения */
export const STATES = {
    error: { art: "error", pose: { ...CHIN, ...CHEEK, lx: 406, ly: 414, la: 279, rx: 600, ry: 426, ra: 256, headX: -4, headY: 2, headR: 2, headS: 0.98, yaw: -0.1, pitch: 0.35, gx: 0, gy: 0, eye: 1.42, brow: 1, browLy: -7, browRy: -7, browLa: 0.9, browRa: 0.9, oh: 1, earL: -0.26, earR: 0.24, m1: 1, m2: 1, m3: 1, T: T_STIFF } },
    lost: { art: "lost", pose: { headX: -2, headY: 2, headR: 9, headS: 0.98, yaw: -0.1, pitch: 0.3, gx: 0, gy: 0, eye: 1.1, brow: 1, browLy: -9, browRy: 1, browLa: 0.2, browRa: 0.9, wavy: 1, earL: 0, earR: 0.26, ask: 1, askX: 0 } },
    warning: { art: "warning", pose: { ...CHEEK, headX: -16, headY: 12, headR: 7, yaw: -0.2, pitch: 0.75, gx: 2, gy: 3, eye: 1.15, brow: 1, browLy: 2, browRy: 2, browLa: 1.15, browRa: 1.15, hoodL: 0.36, hoodR: 0.36, spark: 1, sad: 1, earL: -0.32, earR: 0.32 } },
    search: { art: "search", pose: { ...CHEEK, headX: -4, headY: 2, headR: 9, yaw: -0.15, pitch: 0.55, gx: -3, gy: 2, eye: 1.12, brow: 1, browLy: -11, browRy: 7, browLa: -0.1, browRa: -0.7, hoodR: 0.52, pout: 1, earL: 0.1, earR: 0.12, ask: 1, askX: 1 } },
    empty: { art: "empty", pose: { ...CHIN, headX: -4, headY: 22, headR: 4, yaw: 0.1, pitch: 0.95, gx: 2, gy: -5, eye: 1.2, brow: 0.9, browLy: -5, browRy: -5, browLa: 0.45, browRa: 0.45, spark: 1, blush: 0.8, joy: 0.8 } },
    drafts: { art: "drafts", pose: { ...CHIN, headX: -8, headY: 20, headR: 7, yaw: -0.3, pitch: 0.7, gx: 10, gy: -9, eye: 1.1, brow: 1, browLy: -2, browRy: -10, browLa: -0.2, browRa: 0.15, hoodL: 0.12, aside: 0.9, earL: -0.1, earR: -0.08 } },
    idea: { art: "idea", pose: { up: 1, wL: 1, headX: 0, headY: -2, headR: 2, headS: 0.98, yaw: 0, pitch: 0.05, eye: 1.25, smile: 1, brow: 1, browLy: -8, browRy: -8, browLa: 0.1, browRa: 0.1, spark: 1, blush: 1, joy: 1, grin: 1, lx: 240, ly: 336, la: 236, gx: 0, gy: 0, swish: 1, T: T_OUT } },
    parse: { art: "notes", pose: { ...CALM } },
};
