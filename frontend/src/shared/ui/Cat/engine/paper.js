// Бумага: семь полосок по 14 звеньев, скреплённых между собой. Длина не меняется, лист упругий, лёгкий и опирается на воздух.
// Координаты профиля: x от корешка (1 край справа, −1 край слева), h высота над страницей. Единица равна ширине листа.
export const N = 14, ROWS = 7, FPS = 120;
const STEP = 1 / 240, LINK = 1 / N, PASSES = 14;
const GRAVITY = 12, AIR = 8.7, BEND = 0.09, WEAVE = 0.0022;
export const GRAB = 12; // за какое звено берётся лапа, ряд 0 ближе всего к коту

const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * drive(t) → { hold, phi, row, breeze, paw, wide }. wide: лист ведут за весь край, а не за угол. paw(u, v) → насколько лапа под листом приподнимает его над левой страницей.
 * start → кадры прошлого движения, последний из них показан прямо сейчас: лист продолжает лететь с того же места.
 * Считает движение листа целиком и отдаёт кадры. Делает это по частям: на каждом yield работу можно прервать */
export function* bakePaper(drive, length, start = null) {
    const n = N + 1, X = new Float64Array(ROWS * n), H = new Float64Array(ROWS * n), PX = new Float64Array(ROWS * n), PH = new Float64Array(ROWS * n), under = new Float64Array(ROWS * n);
    for (let r = 0; r < ROWS; r++) for (let i = 0; i <= N; i++) X[r * n + i] = PX[r * n + i] = i * LINK;
    if (start) {
        const now = start.at(-1), was = start.at(-2) ?? now;
        for (let k = 0; k < X.length; k++) { X[k] = now.x[k]; H[k] = now.h[k]; PX[k] = X[k] - (X[k] - was.x[k]) * STEP * FPS; PH[k] = H[k] - (H[k] - was.h[k]) * STEP * FPS; }
    }
    let grip = null, asleep = !start;
    const frames = [], total = Math.round(length / STEP), every = Math.round(1 / FPS / STEP);
    for (let s = 0; s <= total; s++) {
        if (s % 24 === 23) yield;
        const t = s * STEP, d = drive(t), bend = BEND * (1 - 0.95 * (d.limp ?? 0));
        if (s % every === 0) frames.push({ x: Float32Array.from(X), h: Float32Array.from(H) });
        // Лежит, и никто его не трогает: считать нечего
        if (asleep && d.hold <= 0.02 && !d.paw) continue;
        asleep = false;
        for (let r = 0; r < ROWS; r++) {
            const v = r / (ROWS - 1);
            for (let i = 1; i <= N; i++) {
                const k = r * n + i, a = r * n + Math.max(0, i - 1), b = r * n + Math.min(N, i + 1);
                const tx = X[b] - X[a], th = H[b] - H[a], l = Math.sqrt(tx * tx + th * th) || 1, nx = -th / l, nh = tx / l;
                const vx = (X[k] - PX[k]) / STEP, vh = (H[k] - PH[k]) / STEP;
                const wx = -d.breeze * 2.4, wh = d.breeze * 3.5 * (i / N) * (1 - 0.35 * v); // ветерок обнимает лист целиком
                const push = AIR * ((wx - vx) * nx + (wh - vh) * nh), cushion = vh < 0 ? 1 + 2.2 * Math.exp(-H[k] * 9) : 1; // у самой страницы воздух не успевает выйти
                const ax = push * nx * cushion - vx * 0.35, ah = push * nh * cushion - vh * 0.35 - GRAVITY;
                PX[k] = X[k]; PH[k] = H[k];
                X[k] += vx * STEP + ax * STEP * STEP;
                H[k] += vh * STEP + ah * STEP * STEP;
            }
        }
        // Лапа берёт лист там, где он есть, и только потом ведёт
        const held = d.hold > 0.02, firm = ease(0.05, 0.95, d.hold) ** 3, row = Math.round(d.row * (ROWS - 1)), at = row * n + GRAB;
        if (!held) grip = null;
        else grip ??= { t, phi: Math.atan2(H[at], X[at]) - d.phi, rad: Math.hypot(H[at], X[at]) };
        const left = held ? 1 - ease(0, 0.35, t - grip.t) : 0, phi = held ? d.phi + grip.phi * left : 0, rad = held ? grip.rad + (GRAB * LINK * 0.985 - grip.rad) * (1 - left) : 0;
        const gx = Math.cos(phi) * rad, gh = Math.max(0, Math.sin(phi) * rad);
        for (let k = 0; k < under.length; k++) under[k] = d.paw && X[k] < 0 ? d.paw(-X[k], Math.floor(k / n) / (ROWS - 1)) : 0;
        for (let q = 0; q < PASSES; q++) {
            for (let r = 0; r < ROWS; r++) {
                const o = r * n;
                for (let i = 1; i < N; i++) { // упругость на изгиб
                    const k = o + i, cx = (X[k - 1] + X[k + 1]) / 2 - X[k], ch = (H[k - 1] + H[k + 1]) / 2 - H[k];
                    X[k] += cx * bend; H[k] += ch * bend;
                    if (i > 1) { X[k - 1] -= cx * bend / 2; H[k - 1] -= ch * bend / 2; }
                    X[k + 1] -= cx * bend / 2; H[k + 1] -= ch * bend / 2;
                }
                if (r) for (let i = 1; i <= N; i++) { // ряды держатся друг за друга
                    const k = o + i, dx = (X[k] - X[k - n]) * WEAVE, dh = (H[k] - H[k - n]) * WEAVE;
                    X[k] -= dx; H[k] -= dh; X[k - n] += dx; H[k - n] += dh;
                }
                if (held && (d.wide || r === row)) { const k = o + GRAB; X[k] += (gx - X[k]) * firm; H[k] += (gh - H[k]) * firm; }
                for (let i = 1; i <= N; i++) { // длина звена
                    const k = o + i, dx = X[k] - X[k - 1], dh = H[k] - H[k - 1], l = Math.sqrt(dx * dx + dh * dh) || 1e-6, g = (l - LINK) / l;
                    const w = i === 1 ? 1 : 0.5;
                    X[k] -= dx * g * w; H[k] -= dh * g * w;
                    if (i > 1) { X[k - 1] += dx * g * 0.5; H[k - 1] += dh * g * 0.5; }
                }
                for (let i = 1; i <= N; i++) {
                    const k = o + i, floor = under[k];
                    if (H[k] < floor) { H[k] = floor; PX[k] += (X[k] - PX[k]) * 0.1; }
                }
            }
        }
        if (!held && !d.paw && s % 8 === 0 && Math.max(...H) < 0.003) { asleep = true; H.fill(0); PH.fill(0); PX.set(X); }
    }
    // Лёг: последние крохи высоты и длины дотягиваем до ровной страницы
    for (const f of frames) {
        const flat = 1 - ease(0.004, 0.07, Math.max(...f.h)), side = f.x[3 * n + N] < 0 ? -1 : 1;
        if (flat > 0) for (let r = 0; r < ROWS; r++) for (let i = 1; i <= N; i++) {
            const k = r * n + i;
            f.x[k] += (side * i * LINK - f.x[k]) * flat; f.h[k] *= 1 - flat;
        }
    }
    yield;
    // Соседние кадры чуть сглаживаем между собой: дрожи и толчков на касаниях не остаётся
    const W = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((q) => [q, Math.exp(-q * q / 14)]), all = W.reduce((a, [, w]) => a + w, 0), raw = frames.map((f) => ({ x: f.x.slice(), h: f.h.slice() }));
    for (const [q, f] of frames.entries()) {
        if (q % 60 === 59) yield;
        const near = W.map(([o, w]) => [q + o < 0 && start ? start.at(Math.max(-start.length, q + o - 1)) : raw[Math.min(raw.length - 1, Math.max(0, q + o))], w / all]);
        for (let k = 0; k < f.x.length; k++) { f.x[k] = 0; f.h[k] = 0; for (const [g, w] of near) { f.x[k] += g.x[k] * w; f.h[k] += g.h[k] * w; } }
        let sum = 0;
        for (let r = 0; r < ROWS; r++) for (let i = 1; i <= N; i++) {
            const k = r * n + i, a = Math.atan2(f.h[k] - f.h[k - 1], f.x[k] - f.x[k - 1]);
            sum += a < -1.6 ? a + 2 * Math.PI : a;
        }
        f.lift = Math.max(...f.h);
        f.turn = Math.min(1, Math.max(0, sum / (ROWS * N * Math.PI)));
        f.side = f.x[3 * n + N] < 0 ? 1 : 0;
    }
    return frames;
}

/** Профиль листа в момент t на высоте v: [x, h, угол] */
export function profile(frames, t, v) {
    const f = Math.min(frames.length - 1.0001, Math.max(0, t * FPS)), a = frames[Math.floor(f)], b = frames[Math.floor(f) + 1], m = f % 1;
    const n = N + 1, r = Math.min(ROWS - 1.0001, v * (ROWS - 1)), j = Math.floor(r), z = r - j, s = z * z * (3 - 2 * z) * 0.5 + z * 0.5, out = [];
    const get = (key, i) => { const at = (q) => (1 - s) * q[key][j * n + i] + s * q[key][(j + 1) * n + i]; return at(a) * (1 - m) + at(b) * m; };
    for (let i = 0; i <= N; i++) {
        const x = get("x", i), h = get("h", i), p = out[i - 1];
        out.push([x, h, p ? Math.atan2(h - p[1], x - p[0]) : 0]);
    }
    out[0][2] = out[1][2];
    return out;
}
export const sheetState = (frames, t) => { const f = frames[Math.min(frames.length - 1, Math.max(0, Math.round(t * FPS)))]; return { lift: f.lift, turn: f.lift < 0.004 ? f.side : f.turn, side: f.side }; };
