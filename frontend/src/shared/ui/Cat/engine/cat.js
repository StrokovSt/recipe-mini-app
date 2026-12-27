// Живой котик: читает по кругу и по команде set("error") плавно переходит в другое состояние из любого момента.
import { BASE, PLAIN } from "./board.js";
import { createClip, createClipGently } from "./motion.js";
import { FPS } from "./paper.js";
import { READING, PARSING, STATES, PAGES, NOTE_PAGES, CALM, R_DOWN, R_CORNER, R_LIFT, L_DOWN, L_OUT, L_LIFT, T_IN, T_REST, T_TUCK } from "./states.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const CURIOUS = { ...PLAIN, brow: 1, browLy: -8, browRy: -8, spark: 0.7 }; // увидел новое: брови вверх
const CONTENT = { ...PLAIN, brow: 0.9, browLy: -4, browRy: -4, browLa: 0.2, browRa: 0.2, spark: 0.7, blush: 0.6, joy: 0.8 }; // прощается довольный
const PACE = 1.18; // темп лап в переходах: больше значит спокойнее
const JOIN = 0.3, SOAK = 0.22; // за сколько секунд гаснет разница между движениями и сменяется рисунок под листом

// ── Переходы ──

/** Куда и через какие точки идёт лапа. Прямой путь мял бы её о плечо, поэтому она обходит его дугой. Время от начала движения */
const ROUTES = {
    right: {
        kind: (p) => (p.cR > 0.5 ? "cheek" : "book"),
        book: () => [{ t: 0.3, rx: 599, ry: 548, ra: 106, cR: 0 }, { t: 0.46, ...R_DOWN, cR: 0 }],
        cheek: (to) => [{ t: 0.15, rx: 555, ry: 492, ra: 165, cR: 0.1 }, { t: 0.29, rx: 560, ry: 446, ra: 214, cR: 0.6 }, { t: 0.46, rx: to.rx, ry: to.ry, ra: to.ra, cR: 1 }],
        leave: { cheek: [{ t: 0.14, rx: 560, ry: 450, ra: 212, cR: 0.6 }, { t: 0.28, rx: 556, ry: 508, ra: 158, cR: 0.1 }] },
    },
    left: {
        kind: (p) => (p.cL > 0.5 ? "chin" : p.wL > 0.5 ? "wave" : "book"),
        book: () => [{ t: 0.4, ...L_DOWN, wL: 0, cL: 0 }],
        wave: (to) => [{ t: 0.2, lx: 262, ly: 446, la: 184, wL: 0.45, cL: 0 }, { t: 0.44, lx: to.lx, ly: to.ly, la: to.la, wL: 1 }],
        chin: (to) => [{ t: 0.16, lx: 328, ly: 470, la: 176, cL: 0.35, wL: 0 }, { t: 0.3, lx: 342, ly: 434, la: 218, cL: 0.75 }, { t: 0.44, lx: to.lx, ly: to.ly, la: to.la, cL: 1 }],
        leave: { wave: [{ t: 0.18, lx: 262, ly: 446, la: 184, wL: 0.45 }], chin: [{ t: 0.14, lx: 342, ly: 436, la: 216, cL: 0.75 }, { t: 0.28, lx: 322, ly: 476, la: 172, cL: 0.35 }] },
    },
};
/** Ключи одной лапы: с нынешнего места в позу to, начиная с момента at */
function route(side, from, to, at) {
    const R = ROUTES[side], a = R.kind(from), b = R.kind(to), shift = (list, d) => list.map((k) => ({ ...k, t: (k.t + d) * PACE + at + 0.04, only: true }));
    if (a === b) return shift(R[b](to).slice(-1), 0);
    if (a === "book") return shift(R[b](to), 0);
    const out = R.leave[a];
    return [...shift(out, 0), ...shift(R[b](to), b === "book" ? 0 : out.at(-1).t + 0.04)];
}
const only = (t, k) => ({ t, only: true, ...k });

/** Что делать с листом: дочитать начатое, перевернуть новый или не трогать. drop: котик уходит */
function planSheet(p, sheet, turnPage, drop = false) {
    const start = { ...p, t: 0 };
    if (sheet.lift >= 0.004) {
        // Котик уходит: лист встаёт, и обложки сходятся вокруг него
        if (drop) return { keys: [{ ...start, hold: 0, phi: sheet.turn * 180, under: 0, limp: 0 }, only(0.05, { hold: 1, phi: sheet.turn * 180, breeze: 0 }), only(0.24, { phi: 60 + sheet.turn * 76 }), only(0.44, { phi: 112, hold: 1 })], length: 0.72 }; // дальше книжка захлопнута, и лист не виден
        const held = p.hold > 0.3 && p.phi < 100, go = held ? Math.max(0.1, (100 - p.phi) / 210) : 0, keys = [start];
        if (held) keys.push(only(go, { phi: 94, hold: 1, breeze: 0.3 }), only(go + 0.09, { phi: 106, hold: 0, breeze: 0.45 }), only(go + 0.4, { breeze: 0 }));
        else keys.push(only(0.08, { hold: 0 }), only(0.3, { breeze: 0 }));
        // Левая лапа заранее уходит из-под листа
        keys.push(only(0.28, { ...L_OUT, under: p.under }), only(0.42, { under: 0 }));
        return { keys, flying: true, held, free: go + (held ? 0.09 : 0), length: go + 1.1 };
    }
    if (!turnPage) return { keys: null, free: 0, length: 0.5 };
    const raised = ROUTES.right.kind(p) !== "book" || p.hide > 0.02, c = raised ? 0.58 : 0.05 + 0.29 * Math.min(1, Math.hypot(p.rx - R_CORNER.rx, p.ry - R_CORNER.ry) / 145), up = c + 0.5;
    return {
        keys: [{ ...start, hold: 0, phi: 0, gv: 1 / 6, under: 0, limp: 0, breeze: 0 }, only(c, { hold: 0, phi: 0, breeze: 0 }), only(c + 0.08, { hold: 1, phi: 0 }), only(up, { phi: 92, hold: 1, breeze: 0.35 }), only(up + 0.09, { phi: 106, hold: 0, breeze: 0.5 }), only(up + 0.45, { breeze: 0 })],
        flying: true, held: true, corner: c, free: up + 0.09, length: up + 1.2,
    };
}

const LEVEL = { sway: -0.4, rise: 1, headX: -10, headY: 15, headR: 6, yaw: -0.3, pitch: 0.95 }, DOWN_R = { cR: 0 }, DOWN_L = { wL: 0, cL: 0 };

/** Ключи позы от нынешней p до состояния name. land: миг, когда лист лёг. haste: лист надо только проводить и сразу взяться за следующий */
function planPose(p, name, plan, land, haste) {
    const to = target(name), keys = [{ ...p, t: 0 }], add = (t, k) => keys.push(only(t, k)), put = (side, from, at) => keys.push(...route(side, from, to, at));
    const reading = name === "read", T = plan.free, startled = to.m1 > 0.5, book = { ...p, ...DOWN_R, ...DOWN_L };
    // Лист в лапе: тело тянется к углу и ведёт его. Поднятые лапы сначала опускаются
    if (plan.corner) {
        const c = plan.corner;
        for (const side of ["right", "left"]) keys.push(...(ROUTES[side].leave[ROUTES[side].kind(p)] ?? []).map((k) => ({ ...k, t: k.t * PACE + 0.04, only: true })));
        add(c, { ...R_CORNER, ...DOWN_R, sway: 2.4, rise: -3, headX: -7, headY: 17, headR: 8, headS: BASE.headS, yaw: -0.2, pitch: 0.95, gx: 8, gy: 5, eye: 1, ...CURIOUS, up: 0, T: T_IN, follow: 1 });
        add(c + 0.08, R_CORNER);
        if (ROUTES.left.kind(p) !== "book") add(c, { ...L_DOWN, ...DOWN_L });
    }
    if (T > 0.05) add(T, { ...LEVEL, follow: 1 });
    if (plan.held) add(T, { rx: 545, ry: 506, ra: 148, ...DOWN_R });

    // Увидел новый рисунок, на миг замер, потом отозвался
    const see = plan.flying ? T + 0.1 : 0.02, act = reading ? see : see + 0.17, top = act + 0.42;
    if (reading) add(see + 0.05, { follow: haste ? 1 : 0 });
    else {
        add(see, { follow: 0 });
        if (plan.flying) add(act, { up: 0, headS: BASE.headS });
        add(act, { headX: -6, headY: 20, headR: 8.5, yaw: 0.05, pitch: 1.06, sway: 0.6, rise: -2, gx: 5, gy: 6, eye: startled ? 1.3 : 1.15, ...CURIOUS, earL: startled ? -0.05 : 0, earR: startled ? 0.05 : 0 });
    }
    const face = Object.fromEntries(["up", "headX", "headR", "yaw", "pitch", "gx", "gy", "T", "earL", "earR", "smile", ...Object.keys(PLAIN)].map((n) => [n, to[n]])), lift = to.up > 0.5 ? 1 : 0.35;
    add(top, { ...face, headS: to.headS * (1 + 0.012 * lift), headY: to.headY - 7 * lift, rise: 6 * lift, sway: 0, eye: to.eye + 0.08 });
    add(top + 0.34, { ...face, headS: to.headS, headY: to.headY, rise: 0, sway: 0, eye: to.eye });
    add(0.1, { lid: 0 }); add(0.12, { smile: 0 });
    // Передумал уходить: лапки открывают книжку обратно
    const ajar = p.fold + p.wing > 0.02 || p.tuck > 0.5, wide = 0.12 + 0.3 * (p.fold + p.wing), free = ajar ? wide + 0.1 : 0; // free: когда лапы вернулись из-за обложек
    if (p.fold > 0.02) add(wide * 0.6, { clasp: 1, slip: 0.8 });
    if (ajar) { add(0.1, R_LIFT); add(wide + 0.03, { grip: p.grip }); add(wide + 0.05, { grip: 0 }); add(free, { ...R_LIFT, cR: 0 }); add(0.1, L_LIFT); add(wide * 0.7, { press: p.press }); add(wide, { press: 0, tuck: p.tuck }); add(wide + 0.02, { tuck: 0 }); add(free, L_LIFT); }
    add(wide, { fold: 0, wing: 0 }); add(wide, { clasp: 0 }); add(wide + 0.1, { press: 0, slip: 0.8 }); add(0.16, { bump: 0, seen: 1, size: 1 });
    // Ещё выглядывает, а уже просят другое: выскакивает сразу
    if (p.hide > 0.02 || p.wall > 0.5) { for (const [t, v] of HOP) add(0.06 + t, { hide: v }); add(0.06 + OVER - 0.005, { wall: 1 }); add(0.06 + OVER + 0.005, { wall: 0 }); }
    else { add(0.2, { hide: 0 }); add(0.16, { wall: 0 }); }
    if (!startled && !reading) for (const [d, v] of [[0.02, 0], [0.1, 1], [0.2, 0]]) add(act + d, { lid: v });

    // Правая лапа. Если торопимся, она тянется к углу, пока лист ещё ложится
    if (haste) {
        const out = ROUTES.right.leave[ROUTES.right.kind(p)] ?? [], c = Math.max(land - 0.02, out.length ? 0.58 : 0.34);
        keys.push(...out.map((k) => ({ ...k, t: k.t * PACE + 0.04, only: true })));
        if (!out.length && p.ry < 560) add(c * 0.45, { rx: 612, ry: 545, ra: 104, ...DOWN_R });
        add(c, { ...R_CORNER, ...DOWN_R });
    } else if (ajar) put("right", { ...p, ...R_LIFT, cR: 0 }, Math.max(free, T));
    else put("right", plan.held ? book : p, plan.flying ? Math.max(T, reading ? 0 : act - 0.12) : 0);
    // Левая не ложится на книгу, пока лист в воздухе
    if (plan.flying) {
        const out = plan.corner ? T - 0.04 : Math.max(0.28, free + 0.08), chin = to.cL > 0.5;
        if (plan.corner) add(out - 0.28, ROUTES.left.kind(p) === "book" ? { lx: p.lx, ly: p.ly, la: p.la } : L_DOWN);
        if (reading || !(to.wL + to.cL)) { const back = Math.max(land + 0.03, out + 0.1); add(out, { ...L_OUT, ...DOWN_L }); add(back, L_OUT); put("left", book, back); }
        else if (plan.corner && !chin) put("left", book, Math.max(out - 0.2, act - 0.05));
        else { const back = Math.max(out + 0.04, act - 0.05, chin ? land - 0.14 : 0); add(out, { ...L_OUT, ...DOWN_L }); add(back, L_OUT); put("left", book, back); }
    } else put("left", ajar ? { ...p, ...L_LIFT } : p, free);

    // Штрихи и вопросик: прежние гаснут сразу, новые появляются вслед за движением
    for (const [n, d] of [["m1", 0], ["m2", 0.05], ["m3", 0.1], ["ask", 0.04], ["swish", 0.2]]) {
        add(0.14, { [n]: 0 });
        if (to[n]) { add(top - 0.12 + d, { [n]: 0 }); add(top + 0.02 + d, { [n]: n === "swish" ? 1 : 1.14 }); add(top + 0.16 + d, { [n]: 1 }); }
    }
    // Записи улетают вместе со своей страницей, следующая должна быть чистой
    if (plan.flying && p.note > 0) { add(land, { note: p.note, done: p.done }); add(land + 0.02, { note: 0, done: 0 }); }
    add(0.16, { askX: p.askX });
    add(0.18, { askX: to.askX });
    // Сменил состояние посреди появления: туман и прежний ветер тают дальше, а не замирают на книжке
    if (p.poof > 0.004 && p.poof < 0.996) pass(add, "poof", 0, MIST, p.poof);
    if (p.haze > 0.004 && p.haze < 0.996) pass(add, "haze", 0, WIND, p.haze);
    return keys.sort((a, b) => a.t - b.t);
}

// ── Уход и появление. Уходит: двумя лапками закрывает книжку, и ветер уносит обоих по частицам. Появляется: из тумана проступает книжка и раскрывается, котик выглядывает из-за неё, смотрит по сторонам и выпрыгивает ──

const QUIET = { m1: 0, m2: 0, m3: 0, ask: 0, swish: 0 }, HIDDEN = { hide: 1, wall: 1, seen: 0, size: 0.9, fold: 1, wind: 0, T: T_TUCK, ...QUIET };
const HOP = [[0.04, 0.46], [0.09, 0.31], [0.18, -0.12], [0.23, -0.16], [0.28, -0.12], [0.37, 0.018], [0.46, 0]], OVER = 0.23; // присел, выпрыгнул, приземлился. OVER: он в верхней точке, лапы целиком над книжкой
const PEEK = { headX: -6, headY: 10, headR: 2, yaw: -0.05, pitch: 0.3, gx: 0, gy: 0, eye: 1.15, earL: 0, earR: 0, smile: 0, ...CURIOUS };

const MISTY = ["poof", "wind", "haze", "tuck", "grip", "wall"], MIST = 0.9, WIND = 1.7; // эти каналы идут своим чередом, без сглаживания на стыке. Секунд живёт туман и дует ветер
/** Туман или ветер с момента at: идёт с ровной скоростью */
const pass = (add, name, at, long, from = 0) => { for (const v of [0, 0.05, 0.5, 0.95, 1]) if (v >= from) add(at + (v - from) * long, { [name]: v }); };

function planLeave(p) {
    const keys = [{ ...p, t: 0 }], add = (t, k) => keys.push(only(t, k));
    const vanish = (at) => { pass(add, "wind", at, WIND); add(at + 0.06, { seen: 1, size: 1 }); add(at + 0.4, { seen: 0.3 }); add(at + 0.8, { seen: 0 }); };
    if (p.poof > 0.004 && p.poof < 0.996) pass(add, "poof", 0, MIST, p.poof);
    if (p.haze > 0.004 && p.haze < 0.99) add(0.2, { haze: 1 });
    // Ещё не вылез, а уже просят уйти: ныряет обратно, книжка захлопывается за ним
    if (Math.abs(p.hide) > 0.03 || p.wall > 0.5 || p.seen < 0.9) {
        const dive = p.hide > 0.95 ? 0 : 0.2, C = p.fold > 0.995 ? 0.06 : dive * 0.5 + 0.17 + 0.2 * (1 - p.fold);
        add(0.1, { bump: 0 }); add(0.2, { seen: 1, size: 1 });
        if (dive) { add(0.05, { hide: p.hide }); add(dive, { hide: 1 }); add(0.01, { wall: 1 }); }
        for (const [k, v] of [[0.2, 0], [0.5, 0.12], [0.75, 0.42], [1, 1]]) if (v > p.fold) add(C * k, { fold: v });
        vanish(C + 0.012);
        return keys.sort((a, b) => a.t - b.t);
    }
    // Лапки идут к обложкам: правая берётся за дальний угол, левая поднимается над краем книжки, чтобы уйти за неё
    const free = ROUTES.right.kind(p) === "book", left = ROUTES.left.kind(p), A = left !== "book" || !free ? 0.32 : 0.16, C = A + 0.36; // A: взялся, C: хлоп
    add(0.09, QUIET); add(0.08, { bump: 0, hide: 0, wall: 0, seen: 1, size: 1 });
    if (!free) for (const [t, k] of [[0.1, 0], [0.2, 1]]) add(t, { ...ROUTES.right.leave.cheek[k], t });
    if (left !== "book") ROUTES.left.leave[left].forEach((k, i) => add(0.1 * (i + 1), { ...k, t: 0.1 * (i + 1) }));
    add(A - 0.02, { press: 0, tuck: 0, grip: 0 }); add(A, { clasp: 0, slip: 0.8, ...R_LIFT, cR: 0, grip: 1, tuck: 1, ...L_LIFT, wL: 0, cL: 0 }); add(A + 0.12, { clasp: 1 });
    add(A, { headX: -10, headY: 19, headR: 6, yaw: -0.2, pitch: 1, gx: 0, gy: 6, eye: 1.04, ...CONTENT, up: 0, sway: 0.4, rise: -3, follow: 0, headS: BASE.headS, T: T_IN, lid: 0 });
    // Сводит обложки навстречу друг другу, всё быстрее, и захлопывает
    for (const [t, v] of [[0.02, 0], [0.09, 0.05], [0.16, 0.18], [0.23, 0.4], [0.3, 0.7], [0.36, 1], [0.5, 1]]) { if (v * 0.62 >= p.fold) add(A + t, { fold: v * 0.62 }); if (v * 0.38 >= p.wing) add(A + t, { wing: v * 0.38 }); }
    add(A + 0.2, { press: 1 }); add(A + 0.16, { slip: 0.8, ra: 104, la: 146 }); add(C - 0.1, { ra: 112 }); add(C, { slip: 0.42, ra: 146, la: 118 });
    add(A + 0.17, { headY: 13, pitch: 0.85, rise: 5, sway: 0 });
    // Хлоп: он кивнул вслед за обложками и зажмурился. В этот же миг от книжки расходится волна
    for (const t of [C - 0.03, C + 0.2]) add(t, { headX: -12, headY: 26, headR: 4.5, yaw: -0.25, pitch: 1, gx: 0, gy: 6, rise: -5 });
    add(C - 0.07, { lid: 0, smile: 1 }); add(C - 0.01, { lid: 1 }); add(0.12, { smile: 0 });
    vanish(C + 0.012);
    return keys.sort((a, b) => a.t - b.t);
}
/** from: прежний туман мог ещё не растаять, он тает дальше своим чередом */
function planArrive(name, from) {
    const old = from.wind > 0.004 && from.wind < 0.95, keys = [{ ...REST, ...HIDDEN, ...PEEK, haze: old ? from.wind : 0, t: 0 }], add = (t, k) => t > 0.005 && keys.push(only(t, k));
    if (old) pass(add, "haze", 0, WIND, from.wind);
    pass(add, "poof", 0, MIST);
    // Книжка проступила из тумана, приземлилась и раскрылась
    add(0.06, { seen: 0, size: 0.9 }); add(0.24, { seen: 1 }); add(0.2, { size: 1.03 }); add(0.3, { size: 1 });
    for (const [t, v] of [[0.06, 0], [0.18, 26], [0.31, 0], [0.35, 4], [0.39, 0]]) add(t, { bump: v });
    for (const [t, v] of [[0.44, 1], [0.5, 0.88], [0.57, 0.55], [0.62, 0.29], [0.67, 0.08], [0.71, 0], [0.75, 0.03], [0.79, 0]]) add(t, { fold: v });
    // Котик выглядывает: над книжкой только уши и глаза, лапки ещё за ней
    for (const [t, v] of [[0.66, 1], [0.82, 0.38], [0.89, 0.31], [1.5, 0.31]]) add(t, { hide: v });
    for (const [t, v] of HOP) add(1.57 + t, { hide: v });
    add(0.66, { lid: 0, T: T_TUCK, ...QUIET, ...DOWN_R, ...DOWN_L, up: 0 });
    // Посмотрел налево, посмотрел направо: сначала глаза, за ними голова
    add(0.86, { gx: 0, headX: PEEK.headX, headR: PEEK.headR, yaw: PEEK.yaw });
    add(0.95, { gx: -11, gy: 2 }); add(1.0, { headX: -13, headR: -4, yaw: -1.3 }); add(1.14, { gx: -11, headX: -13, headR: -4, yaw: -1.3 });
    add(1.26, { gx: 11, gy: 2 }); add(1.33, { headX: 26, headR: 8.5, yaw: 1.35 }); add(1.47, { gx: 11, headX: 26, headR: 8.5, yaw: 1.35 });
    for (const [t, v] of [[1.15, 0], [1.2, 1], [1.25, 0], [1.56, 0], [1.61, 0.7], [1.68, 0]]) add(t, { lid: v });
    // Присел и выскочил: лапки поднялись вместе с ним, в верхней точке прошли над краем и легли на страницы
    add(1.6, { headX: PEEK.headX, headR: PEEK.headR, yaw: PEEK.yaw, gx: 0, gy: 0 });
    add(1.62, { wall: 1, ...R_DOWN, ...L_DOWN, headY: 12, pitch: 0.3, eye: 1.08 });
    add(1.75, { headY: 4, pitch: 0.1, eye: 1.16, rise: 6, T: T_TUCK });
    add(1.57 + OVER - 0.005, { wall: 1 }); add(1.57 + OVER + 0.005, { wall: 0 });
    add(1.57 + OVER, { ry: 568, ra: 96, ly: 496, la: 146 }); add(1.84, { headY: 9 });
    add(1.95, { ...R_DOWN, ...L_DOWN, headY: 25, pitch: 0.7, eye: 1.04, rise: -5 });
    // Дальше он видит рисунок и отзывается, как после перелистывания
    const out = 1.81, next = planPose(REST, name, { flying: false, free: 0 }, 0, false).slice(1).filter((k) => !["seen", "size", "hide", "wall", "fold", "wing", "tuck", "press", "clasp", "poof", "wind", "haze"].some((n) => n in k));
    if (name === "read") { add(2.03, { rise: 1 }); add(2.11, { ...CALM, rise: 0, T: T_REST }); }
    else { add(2.11, { rise: 0, T: T_REST }); for (const k of next) keys.push({ ...k, t: Math.max(1.96, k.t + out) }); }
    return keys.sort((a, b) => a.t - b.t);
}

// ── Жизнь внутри состояния: дыхание рисует сама модель, здесь взгляд, моргание и лёгкие покачивания ──

const REST = { ...BASE, ...CALM, ...R_DOWN, ...L_DOWN, T: T_REST };
const target = (name) => (name === "read" || name === "away" ? REST : { ...REST, ...PLAIN, ...STATES[name].pose });
const wave = (t, period, shift = 0) => Math.sin((t / period + shift) * 2 * Math.PI);
/** Взгляд стоит на месте и мягко перескакивает: stops это [секунда, x, y] по кругу */
function glance(t, period, stops) {
    const k = t % period;
    let [, x, y] = stops.at(-1);
    for (const [at, nx, ny] of stops) { const s = smooth(at, at + 0.16, k); x += (nx - x) * s; y += (ny - y) * s; }
    return [x, y];
}
function alive(name, p, t, force) {
    if (name === "read" || name === "parse" || name === "away" || force <= 0) return p;
    const q = { ...p }, k = force, dx = wave(t, 5.4) * 2.2 * k, dy = wave(t, 4.1, 0.2) * 1.4 * k, turn = wave(t, 6.3, 0.1) * 0.9 * k;
    q.headX += dx; q.headY += dy; q.headR += turn; q.sway += wave(t, 5.4) * 0.25 * k;
    for (const at of [1.7, 4.9, 5.25, 8.6]) q.lid = Math.max(q.lid, k * (1 - smooth(0, 0.09, Math.abs(t % 10 - at) - 0.01)));
    const flick = (at, period) => { const s = t % period - at; return s > 0 ? Math.exp(-s * 7) * Math.sin(s * 26) : 0; };
    q.earR += flick(3.1, 7.4) * 0.09 * k; q.earL += flick(6.2, 8.9) * 0.08 * k;
    let look = [0, 0];
    if (name === "error" || name === "lost") {
        if (name === "error") { q.lx += dx * 0.8; q.ly += dy - turn * 1.2; q.la += turn; q.rx += dx * 0.9; q.ry += dy + turn * 1.4; q.ra += turn; }
        if (name === "lost") { const s = glance(t, 7, [[1, -1, 0], [2.1, 1, 0], [3.4, 0, 0]])[0] * k; q.browLy += s * 4; q.browRy -= s * 4; q.earL -= Math.max(0, s) * 0.12; } // брови пожимают вслед за взглядом
        else q.oh += wave(t, 1.9) * 0.08 * k;
        look = glance(t, 7, name === "lost" ? [[1, -6, 5], [2.1, 6, 5], [3.4, 0, 0]] : [[2.2, 3, 6], [3.6, 0, 0]]);
    } else if (name === "warning" || name === "search") {
        q.rx += dx * 0.9; q.ry += dy + turn * 1.4; q.ra += turn;
        look = glance(t, 6, name === "search" ? [[0.8, -6, 5], [1.9, 1, 5], [2.9, 8, 5], [4.2, 0, 0]] : [[1.2, 4, 4], [3.4, -5, 1], [4.6, 0, 0]]);
        // Грустит: вздыхает. Недоумевает: щурится сильнее, когда вглядывается
        if (name === "warning") { const sigh = smooth(1.6, 2.3, t % 6) * (1 - smooth(2.7, 3.7, t % 6)) * k; q.headY += sigh * 5; q.hoodL += sigh * 0.22; q.hoodR += sigh * 0.22; q.earL -= sigh * 0.08; q.earR += sigh * 0.08; }
        else { const peer = glance(t, 6, [[0.8, 1, 0], [2.7, -0.6, 0], [4.2, 0, 0]])[0] * k; q.hoodR += peer * 0.16; q.browRy += peer * 2; }
    } else if (name === "empty" || name === "drafts") {
        q.lx += dx * 0.8; q.ly += dy - turn * 1.2; q.la += turn;
        look = glance(t, 6.5, name === "drafts" ? [[1.6, -10, 13], [3.2, -17, 1], [4.8, 0, 0]] : [[3.3, 5, -2], [5.2, 0, 0]]);
        // Мечтает: прикрывает глаза и улыбается шире
        if (name === "empty") { const dream = smooth(1.2, 1.35, t % 6.5) * (1 - smooth(2.6, 2.75, t % 6.5)) * k; q.lid = Math.max(q.lid, dream); q.joy += smooth(1, 1.4, t % 6.5) * (1 - smooth(2.6, 3.2, t % 6.5)) * 0.2 * k; }
    } else if (name === "idea") {
        // Помахал три раза, передохнул
        const s = t % 4.2, on = smooth(0.1, 0.4, s) * (1 - smooth(1.9, 2.4, s)) * k, a = Math.sin(s * 2 * Math.PI * 1.55) * on;
        q.la += a * 13; q.lx += a * 9; q.ly -= a * 3; q.swish *= Math.max(1 - k, on); q.headR += a * 0.7;
        q.lid = Math.max(q.lid, smooth(0.7, 0.8, s) * (1 - smooth(1.5, 1.6, s)) * k); // жмурится от радости
    }
    q.gx += look[0] * k; q.gy += look[1] * k;
    return q;
}

// ── Проигрыватель ──

const mapPose = (a, f) => Object.fromEntries(Object.keys(a).map((n) => [n, n === "T" ? a.T.map((q, i) => q.map((v, j) => f(v, n, i, j))) : f(a[n], n)]));
const pick = (p, n, i, j) => (i === undefined ? p[n] : p.T[i][j]);

/** Чтение и разбор рецепта по кругу: самые долгие движения, их готовят заранее */
export const createLoops = async (rest) => ({ read: await createClipGently(READING, rest), parse: await createClipGently(PARSING, rest) });

/** first: с чего начать. "away" значит, что котика ещё нет и он появится с первым set() */
export function createCat(stage, loops, first = "read") {
    let state = first, aim = first, queue = null, clip = loops.read, loop = true, t = 0, life = 0, join = null; // state: что котик делает, aim: что попросили
    let now = [{ name: PAGES[0], born: -9 }], next = [{ name: PAGES[1], born: -9 }]; // рисунки разворотов стопкой: верхний проступает поверх прежнего

    const going = (p) => p.seen > 0.02; // прежний котик ещё не исчез
    const poseAt = (time) => {
        const p = alive(state, clip.pose(time), Math.max(0, time - clip.length + 0.35), loop ? 0 : smooth(clip.length - 0.35, clip.length + 0.5, time));
        if (!join || time >= JOIN) return p;
        const k = 1 - smooth(0, JOIN, time);
        return mapPose(p, (v, n, i, j) => v + (pick(join.off, n, i, j) + pick(join.speed, n, i, j) * time) * k);
    };
    const layers = (stack) => stack.map(({ name, born }, i) => [name, i ? smooth(0, SOAK, life - born) : 1]).filter(([, k]) => k > 0);
    const prune = (stack) => { const i = stack.findLastIndex((q) => life - q.born >= SOAK); return i > 0 ? stack.slice(i) : stack; };

    /** Сменить движение без скачка: место и скорость каждой части подхватываются */
    function start(make) {
        const p = poseAt(t), was = t > 0.02 ? poseAt(t - 0.01) : p;
        join = null;
        make(p);
        const first = poseAt(t), soon = poseAt(t + 0.01);
        join = {
            off: mapPose(p, (v, n, i, j) => (MISTY.includes(n) ? 0 : v - pick(first, n, i, j))), // туман всегда идёт своим чередом
            speed: mapPose(p, (v, n, i, j) => !MISTY.includes(n) && clamp((v - pick(was, n, i, j) - pick(soon, n, i, j) + pick(first, n, i, j)) / 0.01, -900, 900)),
        };
    }
    const after = (stack, pages = state === "parse" ? NOTE_PAGES : PAGES) => [{ name: pages[(pages.indexOf(stack.at(-1).name) + 1) % pages.length], born: -9 }];
    /** Рисунок для состояния. После разбора читать по записям нельзя, поэтому котик переворачивает страницу */
    const artOf = (name) => STATES[name]?.art ?? (name === "read" && NOTE_PAGES.includes((clip.state(t).side ? next : now).at(-1).name) ? PAGES[0] : null);
    /** Последние кадры листа в воздухе */
    const lately = () => { const frame = Math.round(t * FPS); return clip.paper.slice(Math.max(0, frame - 7), frame + 1); };
    /** Перейти к состоянию прямо сейчас. Лист в воздухе продолжает лететь с того же места */
    function go(name) {
        const from = poseAt(t);
        if (name !== "away" && state === "away" && (from.wind > 0.004 || from.seen < 0.02 || clip.length <= t)) {
            // Котика уносит ветер: дождёмся, пока его не станет, и пусть появится заново уже с новым рисунком
            if (going(from)) { queue = name; return; }
            const art = STATES[name]?.art;
            queue = null;
            now = art ? [{ name: art, born: -9 }] : clip.state(t).side ? next : now; next = after(now);
            const keys = planArrive(name, from);
            clip = createClip({ length: keys.at(-1).t + 0.1, keys, sheet: null });
            join = null; state = name; loop = false; t = 0;
            return;
        }
        const sheet = clip.state(t), flying = sheet.lift >= 0.004, ajar = name !== "away" && from.fold > 0.02, art = ajar ? null : artOf(name);
        start((p) => {
            if (ajar) p = { ...p, hold: 0 }; // лапки заняты обложками, лист ложится сам
            const held = flying && p.hold > 0.3 && p.phi < 100, fits = !art || next.at(-1).name === art;
            // Лист уже отпущен и под ним видно другую страницу: он ложится, и только потом котик переворачивает следующий
            const haste = flying && !held && !fits;
            queue = haste || (ajar && STATES[name]?.art) ? name : null; // приоткрытую книжку сначала раскрывает, лист переворачивает потом
            if (!flying && sheet.side) now = next;
            if (!flying) next = art ? [{ name: art, born: -9 }] : after(now);
            else if (held && !fits) next = [...next, { name: art, born: life }];
            const past = flying ? lately() : null, plan = planSheet(p, sheet, !!art, name === "away"), pose = queue ? "read" : name;
            clip = createClip({ length: plan.length, keys: (land) => (name === "away" ? planLeave(p) : planPose(p, pose, plan, land, haste)), sheet: plan.keys, past, paw: name !== "away" });
            state = pose; loop = false; t = 0;
        });
    }
    function set(name) {
        if (name === aim || (name !== "read" && name !== "away" && !STATES[name])) return;
        aim = name;
        if (queue && name !== "read" && name !== "away") queue = name; // лист ещё ложится, просто меняем, что будет после
        else if (queue && name === "read") queue = null;
        else go(name);
    }
    function update(dt) {
        t += dt; life += dt;
        if (queue && state === "away") { t += dt * 0.7; if (!going(poseAt(t))) go(queue); } // уже снова зовут, исчезает быстрее
        else if (queue && clip.state(t).lift < 0.004 && poseAt(t).hide < 0.01 && poseAt(t).fold < 0.01) go(queue);
        else if (loop && t >= clip.length) { t -= clip.length; join = null; now = next; next = after(now); }
        else if (!loop && loops[state] && t >= clip.length) {
            if (clip.state(t).side) { now = next; next = after(now); }
            start(() => { clip = loops[state]; loop = true; t = 0; });
        }
        now = prune(now); next = prune(next);
    }
    /** Встать в позу name сразу, без перехода: котик заменяет такую же неподвижную картинку. "away": сразу никого */
    function show(name) {
        if (loops[name]) { clip = loops[name]; loop = true; }
        else if (name === "away") { clip = createClip({ length: 0.1, keys: [{ ...REST, ...HIDDEN, t: 0 }], sheet: null }); loop = false; }
        else { clip = createClip({ length: 0.1, keys: [{ ...target(name), t: 0 }], sheet: null }); loop = false; }
        const art = STATES[name]?.art;
        state = aim = name;
        now = [{ name: art ?? PAGES[0], born: -9 }]; next = after(now);
        queue = join = null; t = loop ? 0 : clip.length;
    }
    // Два перехода вхолостую, в новую позу и уход посреди страницы: браузер разогревает код, и первый настоящий начнётся без заминки
    const rehearsal = [() => {
        const p = loops.read.pose(0), plan = planSheet(p, { lift: 0 }, true);
        createClip({ length: plan.length, keys: (land) => planPose(p, "error", plan, land), sheet: plan.keys });
    }, () => {
        const at = 2 * FPS, p = loops.read.pose(2), plan = planSheet(p, loops.read.state(2), false, true);
        createClip({ length: plan.length, keys: () => planLeave(p), sheet: plan.keys, past: loops.read.paper.slice(at - 7, at + 1), paw: false });
    }];
    const draw = () => stage.render(poseAt(t), [layers(now), layers(next)], clip.paper, t, life);
    if (first !== "read") show(first);
    return {
        set, show, update, draw, rehearsal, pose: () => poseAt(t),
        get state() { return aim; },
        /** Уходит, но книжку ещё не захлопнул. После хлопка можно показывать то, что под ним: частицы летят поверх */
        get closing() { return state === "away" && t < clip.length && poseAt(t).wind < 0.004; },
        /** Ход ветра от хлопка, от 0 до 1. 0: ветра нет */
        get wind() { const p = poseAt(t); return p.wind > 0.004 ? p.wind : p.haze; },
        /** Книжка ещё не проступила из тумана: можно просто убрать холст */
        get faint() { const p = poseAt(t); return p.seen < 0.3 && p.wind < 0.004; },
        /** Котик ушёл совсем, рисовать больше нечего */
        get gone() { return state === "away" && t >= clip.length; },
    };
}
