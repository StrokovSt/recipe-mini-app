// Из ключевых кадров делает живое движение: сначала считает бумагу, потом сглаживает позу и добавляет инерцию.
import { BASE, sheetPoint } from "./board.js";
import { bakePaper, profile, sheetState, FPS, GRAB, N } from "./paper.js";

const RATE = 120;
const PAW = 0.2, L_SHOULDER = [482, 380]; // толщина лапы в ширинах листа и откуда она растёт
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Ключевые кадры в функцию от времени: монотонная кубика, без перелётов. Ключ держит всю позу, а с only только названные в нём каналы */
function track(keys) {
    const full = [], curve = {};
    let last = BASE;
    for (const k of keys) { last = { ...last, ...k }; full.push(last); }
    for (const n of Object.keys(BASE)) {
        const own = full.filter((_, i) => !keys[i].only || n in keys[i]), T = own.map((k) => k.t), h = T.slice(1).map((t, i) => t - T[i]);
        curve[n] = { T, h, lines: [own[0][n]].flat(2).map((_, j) => {
            const y = own.map((k) => [k[n]].flat(2)[j]), d = h.map((x, i) => (y[i + 1] - y[i]) / x);
            const m = y.map((_, i) => (i === 0 || i === y.length - 1 || d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i])));
            return { y, m };
        }) };
    }
    const at = (n, j, time) => {
        const { T, h, lines } = curve[n], t = clamp(time, T[0], T[T.length - 1]), { y, m } = lines[j];
        if (!h.length) return y[0];
        let i = 0;
        while (i < T.length - 2 && t >= T[i + 1]) i++;
        const x = (t - T[i]) / h[i], a = x * x, b = a * x;
        return (2 * b - 3 * a + 1) * y[i] + (b - 2 * a + x) * h[i] * m[i] + (3 * a - 2 * b) * y[i + 1] + (b - a) * h[i] * m[i + 1];
    };
    const steady = (n, j) => (curve[n].lines[j].y.every((v) => v === curve[n].lines[j].y[0]) ? curve[n].lines[j].y[0] : null); // канал, который не меняется
    return { at, steady, step: (n, time) => full.findLast((k) => k.t <= time + 1e-6)?.[n] ?? full[0][n] };
}

/** Мягкое сглаживание вперёд и назад по времени: убирает рывки и не добавляет опоздания */
function soften(line, sigma) {
    const s = sigma * RATE, R = Math.ceil(s * 2.6), w = [], out = new Float64Array(line.length);
    if (s < 0.5) return line;
    let sum = 0;
    for (let i = -R; i <= R; i++) { w.push(Math.exp(-0.5 * (i / s) ** 2)); sum += w[i + R]; }
    for (let i = 0; i < line.length; i++) {
        let v = 0;
        for (let k = -R; k <= R; k++) v += line[clamp(i + k, 0, line.length - 1)] * w[k + R];
        out[i] = v / sum;
    }
    return out;
}
const delay = (line, sec) => line.map((_, i) => { const k = Math.max(0, i - sec * RATE), a = Math.floor(k); return lerp(line[a], line[Math.min(line.length - 1, a + 1)], k - a); });
/** Пружинка на конце: её тянет ускорение того, к чему она прикреплена */
function spring(force, hz, damping, limit) {
    const w = 2 * Math.PI * hz, dt = 1 / RATE, out = new Float64Array(force.length);
    let x = 0, v = 0;
    for (let i = 0; i < force.length; i++) { v += (-w * w * x - 2 * damping * w * v + force[i]) * dt; x += v * dt; out[i] = limit * Math.tanh(x / limit); }
    return out;
}
const accel = (line) => soften(line.map((v, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]; return i && i < line.length - 1 ? (a - 2 * v + b) * RATE * RATE : 0; }), 0.012);

// Сглаживание по каналам, секунды. Глаза и веки быстрее тела, уши и хвост живут на своих пружинках
const SOFT = { eye: 0.03, lid: 0.02, gx: 0.026, gy: 0.026, smile: 0, phi: 0.04, gv: 0, breeze: 0.065, hold: 0.036, rx: 0.036, ry: 0.036, lx: 0.04, ly: 0.04, ra: 0.05, la: 0.05, T: 0.07, m1: 0.02, m2: 0.02, m3: 0.02, ask: 0.03, hide: 0.026, wall: 0.02, seen: 0.012, size: 0.012, poof: 0, wind: 0, haze: 0, fold: 0.014, wing: 0.014, clasp: 0.03, press: 0.03, tuck: 0, grip: 0, slip: 0.03, bump: 0.016 };
const SHEET = ["hold", "phi", "gv", "breeze", "under", "limp"]; // этими каналами живёт бумага
const atOnce = (steps) => { for (;;) { const { done, value } = steps.next(); if (done) return value; } };
export const FLAT = atOnce(bakePaper(() => ({ hold: 0, phi: 0, row: 0, breeze: 0 }), 0.02));

/**
 * length: сколько считать лист, поза может длиться дольше. keys: ключи позы и листа. Если лист ведут отдельные ключи sheet, то keys это функция: ей дают миг, когда лист лёг, и она раскладывает позу вокруг него.
 * paw: ведёт ли лист лапа, или он летит сам. past: последние кадры листа, если он уже в воздухе. sheet: null, если лист не трогаем */
function* bakeClip({ length, keys, sheet = keys, past = null, paw = true }) {
    let count = Math.round(length * RATE) + 1, step = null;
    const line = {};
    const lay = function* (list, names) {
        const curve = track(list);
        step ??= curve.step;
        for (const n of names) { yield; line[n] = [BASE[n]].flat(2).map((_, j) => {
            const steady = curve.steady(n, j);
            return steady === null ? soften(Float64Array.from({ length: count }, (_, i) => curve.at(n, j, i / RATE)), SOFT[n] ?? 0.056) : new Float64Array(count).fill(steady);
        }); }
    };
    yield* lay(sheet ?? [{ t: 0 }], [...SHEET, "lx", "ly"]);
    const at = (l, t) => { const k = clamp(t * RATE, 0, count - 1.001), i = Math.floor(k); return lerp(l[i], l[i + 1], k - i); };
    // Левая лапа под листом: мягкий валик от кончика до плеча, лист ложится на него
    const under = (t) => {
        const on = at(line.under[0], t);
        if (on < 0.01) return null;
        const q = [at(line.lx[0], t), at(line.ly[0], t)], d = [L_SHOULDER[0] - q[0], L_SHOULDER[1] - q[1]], len = Math.hypot(...d);
        return (u, v) => {
            const [x, y] = sheetPoint(-u, 0, v), dx = x - q[0], dy = y - q[1], along = clamp((dx * d[0] + dy * d[1]) / len, 0, len);
            const far = Math.hypot(dx - d[0] / len * along, dy - d[1] / len * along) / 44;
            return far < 1 ? PAW * on * Math.sqrt(1 - far * far) : 0;
        };
    };
    const paper = !sheet ? FLAT : yield* bakePaper((t) => ({ hold: at(line.hold[0], t), phi: at(line.phi[0], t) * Math.PI / 180, row: at(line.gv[0], t), breeze: at(line.breeze[0], t), paw: under(t), limp: at(line.limp[0], t), wide: !paw }), length, past);
    const landing = sheet ? (paper.findLastIndex((f) => f.lift >= 0.004) + 1) / FPS : 0;
    if (typeof keys === "function") {
        keys = keys(landing);
        length = Math.max(length, keys.at(-1).t + 0.1);
        count = Math.round(length * RATE) + 1;
        yield* lay(sheet ?? [{ t: 0 }], SHEET);
    }
    step = null;
    yield* lay(keys, Object.keys(BASE).filter((n) => !SHEET.includes(n)));

    // Правая лапа идёт точно за листом, а кисть смотрит туда же, куда предплечье
    const touch = paw ? soften(line.hold[0], 0.064) : new Float64Array(count), S = [655, 420];
    const path = Array.from({ length: count }, (_, i) => { const v = line.gv[0][i], [x, h] = profile(paper, i / RATE, v)[GRAB]; return sheetPoint(x, h, v); });
    const aim = path.map((q) => Math.atan2(q[1] - S[1], q[0] - S[0]));
    line.ra[0] = soften(line.ra[0].map((v, i) => lerp(v, aim[i] * 180 / Math.PI, touch[i])), 0.05);
    for (const [n, j, d] of [["rx", 0, Math.cos], ["ry", 1, Math.sin]]) line[n][0] = soften(line[n][0].map((v, i) => lerp(v, path[i][j] - d(aim[i]) * 22, touch[i])), 0.04);
    line.hold[0] = touch;
    line.lead[0] = soften(touch, 0.1);

    yield;
    // Взгляд и голова ведут летящий лист
    const seen = (i) => { const f = paper[Math.min(paper.length - 1, Math.round(i / RATE * FPS))], k = 2 * (N + 1) + 11 - (N + 1); return { p: sheetPoint(f.x[k], f.h[k], 0.25), on: smooth(0.03, 0.2, f.lift) }; };
    const look = Array.from({ length: count }, (_, i) => seen(i)), follow = line.follow[0];
    const on = soften(Float64Array.from(look, (q, i) => q.on * follow[i]), 0.07), lx = soften(Float64Array.from(look, (q) => clamp((q.p[0] - 500) / 300, -1, 1)), 0.05), ly = soften(Float64Array.from(look, (q) => clamp((q.p[1] - 520) / 120, -1, 1)), 0.05);
    line.gx[0] = line.gx[0].map((v, i) => lerp(v, 1 + lx[i] * 8, on[i]));
    line.gy[0] = line.gy[0].map((v, i) => lerp(v, 1 + ly[i] * 4, on[i]));
    const lead = delay(soften(lx.map((v, i) => v * on[i]), 0.09), 0.065);
    line.yaw[0] = line.yaw[0].map((v, i) => v + lead[i] * 0.22);
    line.headR[0] = line.headR[0].map((v, i) => v + lead[i] * 1.6);

    // Тело ведёт, голова чуть опаздывает, кисть опаздывает за локтем
    for (const n of ["headX", "headY", "headR", "yaw", "pitch"]) line[n][0] = delay(line[n][0], 0.036);
    for (const n of ["ra", "la"]) line[n][0] = delay(line[n][0], 0.028);
    yield;
    // Уши и усы на пружинках
    const sway = line.sway[0], headX = line.headX[0].map((v, i) => v + sway[i] * 5), headY = line.headY[0].map((v, i) => v - line.rise[0][i] + line.hide[0][i] * 120), turn = line.headR[0].map((v, i) => v + sway[i]);
    const ax = accel(headX), ay = accel(headY), ar = accel(turn);
    const ear = (side) => spring(ax.map((v, i) => -v * 0.0035 - ar[i] * 0.012 + side * ay[i] * 0.0028), 3.1, 0.3, 0.14);
    [["earL", -1], ["earR", 1]].forEach(([n, side]) => { const f = ear(side); line[n][0] = line[n][0].map((v, i) => v + f[i]); });
    const hair = spring(ay.map((v) => -v * 0.35), 3.6, 0.28, 9);
    line.hair[0] = line.hair[0].map((v, i) => v + hair[i]);
    // По хвосту движение идёт волной от основания к кончику
    const whip = spring(accel(sway).map((v) => -v * 0.9), 1.5, 0.35, 16);
    line.T = line.T.map((l, j) => { const k = Math.floor(j / 2); return delay(l, k * 0.045).map((v, i) => v + (j % 2 ? 0 : whip[i] * (k / 5) ** 2)); });

    const pose = (t) => {
        const out = {};
        for (const n of Object.keys(BASE)) {
            const v = line[n].map((l) => at(l, t));
            out[n] = n === "T" ? v.reduce((o, q, j) => (j % 2 ? o[o.length - 1].push(q) : o.push([q]), o), []) : v[0];
        }
        out.smile = step("smile", t);
        return out;
    };
    return { length, paper, landing, pose, state: (t) => sheetState(paper, t) };
}
export const createClip = (options) => atOnce(bakeClip(options));
/** То же самое, но по частям: rest() отдаёт поток браузеру, чтобы страница не замирала */
export async function createClipGently(options, rest) {
    const steps = bakeClip(options);
    for (;;) {
        const until = performance.now() + 6;
        do { const { done, value } = steps.next(); if (done) return value; } while (performance.now() < until);
        await rest();
    }
}
