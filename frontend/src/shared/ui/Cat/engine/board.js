// Рисует кота с книгой в заданной позе. Позу на любой момент даёт motion.js, форму листа paper.js.
import { NOISE } from "./dust.js";
import { N as LINKS, profile, sheetState } from "./paper.js";

const SIZE = 960;
/** Запас холста вокруг котика, доли от его ширины: сверху для прыжка, справа для частиц, которые уносит ветер. Сам котик занимает нижний левый квадрат */
const ROOM = { top: 0.2, right: 0.4 };
const RAD = Math.PI / 180;
const PX = 0.625; // пикселей атласа на единицу поля
const ATLAS = {
    size: [1024, 2336],
    notes: [-21, 1754], notes2: [491, 1754], // справа чисто: туда котик записывает рецепт
    pizza: [-21, -14], ramen: [491, -298], cake: [-21, 524], fruit: [491, 524],
    error: [-21, -298], lost: [-21, 801], warning: [491, 801], search: [-21, 1078], empty: [491, 1078], drafts: [-21, 1355], idea: [491, 1355],
    head: [351, 283], body: [-184, 384], tail: [-154, 278],
    smile: [690.9, 426.25], eye: [225, 541], m1: [-122, 635], m2: [-135, 661], m3: [-86, 623],
    blob: [450, 572, 64, 64], ink: [516, 700, 400, 20], floor: [520, 572, 64, 64], white: [454, 644], swatch: [661, 255], cover: [592, 548, 330, 144],
};

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const dirOf = (deg) => [Math.cos(deg * RAD), Math.sin(deg * RAD)];

function spline(p, n = 8) {
    const out = [];
    const at = (i) => p[clamp(i, 0, p.length - 1)];
    for (let i = 0; i < p.length - 1; i++) {
        const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        for (let k = 0; k < n; k++) {
            const t = k / n;
            out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t
                + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
        }
    }
    out.push(p[p.length - 1]);
    return out;
}

/** Точки через равные расстояния и накопленная длина */
function even(pts, n) {
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = len[len.length - 1], out = [];
    for (let i = 0, j = 0; i <= n; i++) {
        const d = total * i / n;
        while (j < len.length - 2 && len[j + 1] < d) j++;
        out.push(mix(pts[j], pts[j + 1], (d - len[j]) / (len[j + 1] - len[j] || 1)));
    }
    return { pts: out, total };
}

const sample = (pts, t) => {
    const f = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f));
    return mix(pts[i], pts[i + 1], f - i);
};

// ─── Отрисовка: все слои уходят одним вызовом, порядок треугольников и есть порядок слоёв ──────────

// Холст шире и выше поля котика: точка поля → место на холсте
const WIDE = SIZE * (1 + ROOM.right), TALL = SIZE * (1 + ROOM.top), PLACE = `vec4(p.x / ${(WIDE / 2).toFixed(1)} - 1., 1. - (p.y + ${(SIZE * ROOM.top).toFixed(1)}) / ${(TALL / 2).toFixed(1)}, 0., 1.)`;

// ─── Ветер ───────────────────────────────────────────────────────────────────────────────────────
// Книжка захлопнулась, и от неё по котику расходится волна. Там, где она прошла, он рассыпается на частицы: готовый рисунок разбит на мелкую сетку,
// и каждая клетка уносит с собой свой цвет. Хлопок отбрасывает частицы от книжки, потом их подхватывает ветер. s: ход от 0 до 1
const GRAIN = 6, COLS = Math.ceil(SIZE / GRAIN), ROWS = Math.ceil((SIZE * 1.02) / GRAIN), ASHORE = 0.26; // размер клетки, их число и доля времени, за которую волна проходит всего котика
const GUST = `#version 300 es
    precision highp float; precision highp int; uniform sampler2D shot; uniform float s; uniform vec2 clap;${NOISE}
    float reach(vec2 p){ return pow(length(p - clap) / 490., 1.35); }
    float leaves(vec2 p){ float torn = cloud(p / 120.) * 0.55 + cloud(p / 44.) * 0.3 + cloud(p / 15.) * 0.15; return ${ASHORE} * clamp(reach(p) * 0.8 + (torn - 0.45) * 0.42 * smoothstep(0., 0.2, reach(p)), 0., 1.); }
    vec2 spot(vec2 p){ return vec2(p.x / ${WIDE.toFixed(1)}, 1. - (p.y + ${(SIZE * ROOM.top).toFixed(1)}) / ${TALL.toFixed(1)}); }`;
const WHOLE = [`${GUST}
    out vec2 at; void main(){ vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); at = vec2(k.x * ${WIDE.toFixed(1)}, k.y * ${TALL.toFixed(1)} - ${(SIZE * ROOM.top).toFixed(1)}); vec2 p = at; gl_Position = ${PLACE}; }`, `${GUST}
    in vec2 at; out vec4 o; void main(){
        float left = leaves(at) - s, ring = ${ASHORE} * 0.8 * reach(at) - s; // перед волной рисунок вздрагивает
        vec4 c = texture(shot, spot(at - normalize(at - clap + 0.01) * 15. * smoothstep(0.09, 0.01, ring) * smoothstep(0., 0.012, s)));
        o = vec4(mix(c.rgb, c.rgb * vec3(0.97, 0.93, 0.88), 1. - smoothstep(0., 0.03, left)), c.a) * smoothstep(-0.006, mix(0.09, 0.008, smoothstep(0.2, 0.9, c.a)), left); }`];
const FLAKES = [`${GUST}
    out vec2 v; out vec4 tint;
    void main(){
        int n = gl_VertexID / 6, k = gl_VertexID % 6; ivec2 q = ivec2(n % ${COLS}, n / ${COLS});
        vec2 from = (vec2(q) + 0.5 + 0.7 * (vec2(dice(q, 1), dice(q, 2)) - 0.5)) * ${GRAIN.toFixed(1)} + vec2(0., -${(SIZE * 0.08).toFixed(1)});
        float born = leaves(from), age = (s - born) / mix(0.34, 1. - ${ASHORE}, dice(q, 3));
        vec4 c = textureLod(shot, spot(from), 0.); gl_Position = vec4(2., 2., 0., 1.); v = vec2(0.); tint = vec4(0.);
        if (age <= 0. || age >= 1. || c.a < 0.35) return;
        // Сначала частица отрывается, потом её подхватывает поток: общие вихри собирают соседей в пряди
        float go = age * (0.3 + 0.7 * age), wave = from.y * 0.012 + from.x * 0.005 - s * 8., whirl = 9. * cloud(from / vec2(210., 95.) + vec2(-5. * s, 2.));
        vec2 p = from + (from - clap) / (50. + length(from - clap)) * mix(50., 210., dice(q, 12)) * exp(-length(from - clap) / 330.) * (1. - exp(-age * 10.)) + vec2(mix(420., 1060., pow(dice(q, 4), 1.2)) * mix(1.35, 0.75, from.x / 900.) * go, -(50. + 200. * dice(q, 5)) * go);
        p += age * (vec2(34. * cos(wave), 52. * sin(wave)) + 92. * vec2(cos(whirl), sin(whirl)) * smoothstep(0., 0.35, age) + 46. * (vec2(dice(q, 6), dice(q, 7)) - 0.5));
        float big = dice(q, 8), r = ${GRAIN.toFixed(1)} * mix(0.62, 1.05, big) * (big > 0.95 ? 1.6 : 1.) * (mix(1., 0.52, smoothstep(0.1, 0.8, age)) + 0.5 * (1. - smoothstep(0., 0.22, age))), turn = 6.3 * dice(q, 9) + age * 9. * (dice(q, 10) - 0.5);
        v = vec2(k == 1 || k == 2 || k == 4 ? 1. : -1., k == 2 || k == 4 || k == 5 ? 1. : -1.);
        vec2 e = v * r * vec2(1., mix(0.55, 1., abs(cos(turn * 1.7 + age * 7.)))); p += vec2(e.x * cos(turn) - e.y * sin(turn), e.x * sin(turn) + e.y * cos(turn));
        vec3 own = c.rgb / c.a; own = mix(own, own * vec3(0.86, 0.72, 0.6), 0.8 * smoothstep(0., 0.25, age)); if (dice(q, 11) > 0.95) own = mix(own, vec3(0.93, 0.66, 0.6), smoothstep(0.12, 0.4, age));
        float k2 = (1. - smoothstep(0.55, 1., age)) * (1. - smoothstep(${(WIDE - 150).toFixed(1)}, ${(WIDE - 12).toFixed(1)}, p.x)) * smoothstep(${(-SIZE * ROOM.top + 8).toFixed(1)}, ${(-SIZE * ROOM.top + 90).toFixed(1)}, p.y);
        tint = vec4(own, 1.) * k2; gl_Position = ${PLACE};
    }`, `#version 300 es
    precision mediump float; in vec2 v; in vec4 tint; out vec4 o; void main(){ o = tint * (1. - smoothstep(0.45, 1., length(v))); }`];

function createPainter(canvas) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return null;
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const link = (vs, fs) => { const made = gl.createProgram(); gl.attachShader(made, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(made, shader(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(made); return made; };
    const program = link(`#version 300 es
        layout(location=0) in vec2 p; layout(location=1) in vec2 t; layout(location=2) in vec4 c; layout(location=3) in float h; out vec2 uv; out vec4 tint; out float above;
        void main(){ uv = t; tint = c; above = h; gl_Position = ${PLACE}; }`, `#version 300 es
        precision mediump float; in vec2 uv; in vec4 tint; in float above; uniform sampler2D map; out vec4 o;
        void main(){ vec4 c = texture(map, uv, -0.6); o = vec4(c.rgb * tint.rgb, c.a) * tint.a * clamp(above + 0.5, 0., 1.); }`);
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    [[0, 2, 0], [1, 2, 8], [2, 4, 16], [3, 1, 32]].forEach(([i, n, o]) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o);
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const data = new Float32Array(36 * 6000);
    let used = 0, sunk = 0, wall = null, move = null, whole = null;
    const [TW, TH] = ATLAS.size;
    const vertex = (p, u, v, c) => {
        if (used + 9 > data.length) return;
        if (move) p = move(p);
        const y = p[1] + sunk, above = wall ? wall(p[0]) - y : 9;
        if (whole) { const [cx, cy, k] = whole; data.set([cx + (p[0] - cx) * k, cy + (y - cy) * k, u / TW, v / TH, c[0], c[1], c[2], c[3], above], used); }
        else data.set([p[0], y, u / TW, v / TH, c[0], c[1], c[2], c[3], above], used);
        used += 9;
    };
    const WHITE = [1, 1, 1, 1];
    const flush = () => {
        if (used) { gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, used), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, used / 9); }
        used = 0;
    };

    const atlas = gl.createTexture(), shot = gl.createTexture(), bare = gl.createVertexArray();
    const wind = [WHOLE, FLAKES].map(([vs, fs]) => ({ made: link(vs, fs), s: null, clap: null }));
    gl.bindTexture(gl.TEXTURE_2D, shot);
    for (const [k, v] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
    let kept = null; // рисунок, который развеивает ветер, запомнен: тут место, где захлопнулась книжка

    const painter = {
        load(image) {
            gl.bindTexture(gl.TEXTURE_2D, atlas);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            // Ветер вхолостую: видеокарта собирает его программы сейчас, а не посреди первого ухода
            for (const w of wind) for (const n of ["s", "clap"]) w[n] = gl.getUniformLocation(w.made, n);
            painter.begin(); painter.keep([438, 500]); painter.blow(0.2); painter.begin();
            kept = null;
        },
        /** Четырёхугольник: углы на экране a b c d и те же углы на рисунке слоя */
        quad(name, a, b, c, d, ta, tb, tc, td, tint = WHITE) {
            const [ox, oy] = ATLAS[name];
            const put = (p, t, k) => vertex(p, t[0] * PX + ox, t[1] * PX + oy, k);
            const [ka, kb, kc, kd] = Array.isArray(tint[0]) ? tint : [tint, tint, tint, tint];
            put(a, ta, ka); put(b, tb, kb); put(c, tc, kc); put(a, ta, ka); put(c, tc, kc); put(d, td, kd);
        },
        /** Сетка: at(u, v) → [где на экране, где на рисунке, оттенок] */
        mesh(name, nx, ny, at) {
            const [ox, oy] = ATLAS[name], rows = [];
            for (let j = 0; j <= ny; j++) {
                const row = [];
                for (let i = 0; i <= nx; i++) row.push(at(i / nx, j / ny));
                rows.push(row);
            }
            const put = ([p, t, c]) => vertex(p, t[0] * PX + ox, t[1] * PX + oy, c ?? WHITE);
            for (let j = 0; j < ny; j++) {
                for (let i = 0; i < nx; i++) {
                    const [a, b, c, d] = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]];
                    put(a); put(b); put(c); put(a); put(c); put(d);
                }
            }
        },
        /** Линия тушью по точкам. fade: сколько единиц линия проявляется в начале и в конце */
        ink(pts, width = 7, { alpha = 1, fade = [14, 14], taper = 0.45, seed = 0, tone = WHITE } = {}) {
            if (pts.length < 2 || alpha < 0.01) return;
            const [ix, iy, iw, ih] = ATLAS.ink;
            const len = [0];
            for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
            const total = len[len.length - 1], side = [];
            pts.forEach((p, i) => {
                const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
                const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
                const k = Math.min(fade[0] ? smooth(0, fade[0], len[i]) : 1, fade[1] ? smooth(0, fade[1], total - len[i]) : 1);
                const w = width * 0.8 * lerp(taper, 1, k);
                const c = alpha * (fade[0] + fade[1] ? Math.min(1, k * 2.2) : 1);
                const u = ix + 2 + (Math.abs(seed * 53) % 120) + Math.min(len[i] * PX, iw - 126);
                side.push([[p[0] - dy / l * w, p[1] + dx / l * w], [p[0] + dy / l * w, p[1] - dx / l * w], u, [tone[0], tone[1], tone[2], c]]);
            });
            for (let i = 1; i < side.length; i++) {
                const [a, b, u, c] = side[i - 1], [d, e, w, f] = side[i];
                vertex(a, u, iy + 0.5, c); vertex(b, u, iy + ih - 0.5, c); vertex(e, w, iy + ih - 0.5, f);
                vertex(a, u, iy + 0.5, c); vertex(e, w, iy + ih - 0.5, f); vertex(d, w, iy + 0.5, f);
            }
        },
        /** Мягкое пятно: blob тает от середины, floor ровное с мягким краем */
        blob(x, y, rx, ry, color, rot = 0, name = "blob") {
            const [bx, by, bw, bh] = ATLAS[name], c = Math.cos(rot), s = Math.sin(rot);
            const p = (a, b) => [x + a * rx * c - b * ry * s, y + a * rx * s + b * ry * c];
            const q = [[p(-1, -1), bx, by], [p(1, -1), bx + bw, by], [p(1, 1), bx + bw, by + bh], [p(-1, 1), bx, by + bh]];
            for (const i of [0, 1, 2, 0, 2, 3]) vertex(q[i][0], q[i][1], q[i][2], color);
        },
        flat(a, b, c, d, ca, cb, cc, cd) {
            const [x, y] = ATLAS.white;
            vertex(a, x, y, ca); vertex(b, x, y, cb); vertex(c, x, y, cc); vertex(a, x, y, ca); vertex(c, x, y, cc); vertex(d, x, y, cd);
        },
        /** Кусок лапы: свой оттенок и прозрачность в каждом углу */
        piece(a, b, c, d, ta, tb, tc, td, ca, cb, cc, cd) {
            vertex(a, ...ta, ca); vertex(b, ...tb, cb); vertex(c, ...tc, cc);
            vertex(a, ...ta, ca); vertex(c, ...tc, cc); vertex(d, ...td, cd);
        },
        /** Всё дальнейшее рисуется ниже на down и прячется за линией edge(x): так котик опускается за книгу. Без аргументов снова как обычно */
        sink(down = 0, edge = null) { sunk = down; wall = edge; },
        /** Всё дальнейшее едет целиком: f(точка) → точка. Без аргумента снова на месте */
        shift(f = null) { move = f; },
        /** Кусок с рисунком из прямоугольника атласа: at(u, v) → [точка, оттенок] */
        art(name, nx, ny, at) {
            const [x, y, w, h] = ATLAS[name], put = (i, j) => { const [p, c] = at(i / nx, j / ny); vertex(p, x + 1 + (w - 2) * i / nx, y + 1 + (h - 2) * j / ny, c); };
            for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) put(i + a, j + b);
        },
        /** Всё дальнейшее сжато к точке x, y в size раз. Без аргументов снова как обычно */
        gather(x, y, size = 1) { whole = size === 1 ? null : [x, y, size]; },
        /** Клочок тумана номер n: мягкий, повёрнут на rot */
        mist(n, x, y, r, color, rot) {
            const c = Math.cos(rot) * r, s = Math.sin(rot) * r, u = n * 128 + 8, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [[x + a * c - b * s, y + a * s + b * c], u + (a + 1) * 56, 1936 + (b + 1) * 56]);
            for (const i of [0, 1, 2, 0, 2, 3]) vertex(...q[i], color);
        },
        /** Пока on, всё нарисованное не добавляется, а стирает то, что под ним */
        erase(on) { flush(); gl.blendFunc(on ? gl.ZERO : gl.ONE, gl.ONE_MINUS_SRC_ALPHA); },
        /** Запоминает всё нарисованное и очищает холст: дальше это развеет ветер. clap: откуда пойдёт волна */
        keep(clap) {
            flush();
            gl.bindTexture(gl.TEXTURE_2D, shot);
            gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, canvas.width, canvas.height, 0);
            gl.bindTexture(gl.TEXTURE_2D, atlas);
            gl.clear(gl.COLOR_BUFFER_BIT);
            kept = clap;
        },
        /** Запомненный рисунок рассыпается и улетает по ветру. s: ход от 0 до 1 */
        blow(s) {
            if (!kept || s < 0.004 || s > 0.996) return;
            flush();
            gl.bindVertexArray(bare);
            gl.bindTexture(gl.TEXTURE_2D, shot);
            wind.forEach(({ made, s: at, clap }, i) => {
                if (!i && s > ASHORE + 0.01) return; // целого уже ничего не осталось
                gl.useProgram(made);
                gl.uniform1f(at, s);
                gl.uniform2f(clap, ...kept);
                if (i) gl.drawArrays(gl.TRIANGLES, 0, COLS * ROWS * 6);
                else gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            });
            gl.bindTexture(gl.TEXTURE_2D, atlas);
            gl.bindVertexArray(null);
            gl.useProgram(program);
        },
        begin() {
            used = 0; sunk = 0; wall = null; move = null; whole = null;
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
        },
        end() { flush(); },
        free() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    };
    return painter;
}

// ─── Книга ───────────────────────────────────────────────────────────────────────────────────────

const GUTTER = [[502, 565], [343, 784]];
// Края страниц сняты с линий рисунка, чтобы контур летящего листа ложился точно на них
const TOP_R = even(spline([GUTTER[0], [552, 562], [600, 571], [652, 587], [700, 605], [756, 626], [812, 650]]), 24).pts;
const LOW_R = even(spline([GUTTER[1], [420, 787], [560, 826], [672, 864]]), 24).pts;
const TOP_L = even(spline([GUTTER[0], [476, 546], [444, 532], [412, 521.5], [372, 512], [320, 504.5], [263, 498]]), 24).pts;
const LOW_L = even(spline([GUTTER[1], [316, 764], [284, 748], [248, 734], [200, 718], [140, 701], [84, 685]]), 24).pts;
const pageR = (u, v) => mix(sample(TOP_R, u), sample(LOW_R, u), v);
const pageL = (u, v) => mix(sample(TOP_L, u), sample(LOW_L, u), v);
/** Высота верхнего края левой страницы над точкой x */
const pageTop = (x) => { const i = clamp(TOP_L.findIndex((q) => q[0] <= x), 1, TOP_L.length - 1), [a, b] = [TOP_L[i - 1], TOP_L[i]]; return lerp(a[1], b[1], (a[0] - x) / (a[0] - b[0])); };
/** Дальний край книги над точкой x: за ним котик и прячется. Слева от угла это боковой обрез страницы */
const bookEdge = (x) => {
    if (x < 263) return 498 + (263 - x) * 1.045;
    if (x > 812) return 650;
    const line = x < GUTTER[0][0] ? TOP_L : TOP_R, i = clamp(line.findIndex((q) => (line === TOP_L ? q[0] <= x : q[0] >= x)), 1, line.length - 1), [a, b] = [line[i - 1], line[i]];
    return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0])));
};
// Правая половина книги закрывается как крышка: жёсткая доска с толщиной. x: от корешка к краю, d: 0 страница, 1 обложка снизу, v: от котика к нам
const THICK = 0.22, SLIDE = 190;
const L_FAR = [TOP_L.at(-1), LOW_L.at(-1)], R_FAR = [TOP_R.at(-1), LOW_R.at(-1)], BOARD = { low: [[343, 821], [690, 907]], side: [[835, 661], [690, 907]] };
const flatSide = (far, u, v) => mix(mix(GUTTER[0], far[0], u), mix(GUTTER[1], far[1], u), v);
function plane(x, v, flat, soft) {
    const side = (far, page, u) => { const f = flatSide(far, u, v); if (flat >= 1 || u <= 0) return f; const e = page(Math.min(1, u), v), g = flatSide(far, Math.min(1, u), v); return [f[0] + (e[0] - g[0]) * (1 - flat), f[1] + (e[1] - g[1]) * (1 - flat)]; };
    if (Math.abs(x) < soft) return mix(side(L_FAR, pageL, -x), side(R_FAR, pageR, x), smooth(-soft, soft, x));
    return x >= 0 ? side(R_FAR, pageR, x) : side(L_FAR, pageL, -x);
}
/** Где точка доски, раскрытой на fold (0 лежит справа, 1 закрыла книгу) */
function board(x, d, v, fold) {
    const at = (a) => {
        const c = Math.cos(a), s = Math.sin(a), xx = x * (1 + 0.05 * d), X = xx * c + d * THICK * s, h = xx * s - d * THICK * c;
        return add(plane(X, v + d * (0.085 * v - 0.03), Math.max(d, smooth(0.3, 0.8, a / Math.PI)), 0.3 * smooth(0, 0.4, s)), [10, -RISE], h);
    };
    const q = at(fold * Math.PI), own = d > 0 && (v >= 1 || x >= 1) ? 1 - smooth(0, 0.3, fold) : 0;
    if (own <= 0) return q;
    // Пока доска лежит, она совпадает с рисунком книги точка в точку
    const flat = at(0), art = edgeArt(x, d, v);
    return add(q, [art[0] - flat[0], art[1] - flat[1]], own);
}
/** Та же точка на рисунке раскрытой книги: передний обрез и боковой */
const edgeArt = (x, d, v) => mix(pageR(x, v), v >= 1 ? mix(...BOARD.low, x) : mix(...BOARD.side, v), d);
// Левая половина поднимается так же, только навстречу. wing: 0 лежит, 0.5 стоит торчком
const BOARD_L = { low: [[343, 821], [62, 702]], side: [[249, 504], [58, 694]] };
const edgeArtL = (x, d, v) => mix(pageL(x, v), v >= 1 ? mix(...BOARD_L.low, x) : mix(...BOARD_L.side, v), d);
function boardL(x, d, v, wing) {
    const at = (a) => {
        const c = Math.cos(a), s = Math.sin(a), xx = x * (1 + 0.05 * d);
        return add(plane(-xx * c - d * THICK * s, v + d * (0.085 * v - 0.03), Math.max(d, smooth(0.1, 0.4, a / Math.PI)), 0.3 * smooth(0, 0.4, s)), [10, -RISE], xx * s - d * THICK * c);
    };
    const q = at(wing * Math.PI), own = d > 0 && (v >= 1 || x >= 1) ? 1 - smooth(0, 0.2, wing) : 0;
    if (own <= 0) return q;
    const flat = at(0), art = edgeArtL(x, d, v);
    return add(q, [art[0] - flat[0], art[1] - flat[1]], own);
}
// Строки рецепта в долях страницы: u от корешка к краю, v от котика к нам
export const NOTE_FROM = 0.74, NOTE_TO = 0.2, TICK = 0.83;
/** Галочка вокруг своего кружка. Стоит прямо для того, кто смотрит на экран: перевёрнутую не узнать */
export const CHECK = [[-0.04, -0.02], [0, 0.04], [0.05, -0.085]];
export const NOTES = [
    { v: 0.52, words: [[0.74, 0.56], [0.52, 0.42], [0.37, 0.2]] },
    { v: 0.36, words: [[0.74, 0.62], [0.58, 0.38], [0.33, 0.24]] },
    { v: 0.2, words: [[0.74, 0.5], [0.45, 0.33]] },
];
const DEPTH = 560; // на сколько опускается котик, чтобы скрыться целиком
const RISE = 136; // высота листа, поставленного торчком

export function sheetPoint(x, h, v) {
    // Над корешком правая и левая страницы сходятся под углом: у поднятого листа переход между ними плавный
    const soft = 0.45 * smooth(0, 0.35, h), side = (page, u) => { if (u >= 0) return page(u, v); const g = page(0, v), q = page(0.12, v); return add(g, [q[0] - g[0], q[1] - g[1]], u / 0.12); };
    const p = soft > 0.01 && Math.abs(x) < soft ? mix(side(pageL, -x), side(pageR, x), smooth(-soft, soft, x)) : x >= 0 ? pageR(x, v) : pageL(-x, v);
    return [p[0] + h * 10, p[1] - h * RISE];
}

/**
 * Контур лапы: мягкая трубка от плеча S до кисти H.
 * bulge: куда и насколько выгнут локоть, fat: полнота у плеча, flare: насколько плечо расширяется к корпусу, crease: складка запястья (−1…1, знак выбирает сторону)
 */
export function armShape(S, H, angle, { bulge = 0, grow = 1, fat = 16, crease = 0, wrist = 30, flare = 0, egg = 0 }) {
    const d = dirOf(angle), W = add(H, d, -wrist), tip = add(H, d, 36 * grow);
    const len = Math.hypot(W[0] - S[0], W[1] - S[1]) || 1;
    const n = [-(W[1] - S[1]) / len, (W[0] - S[0]) / len];
    const raw = even(spline([S, add(mix(S, W, 0.3), n, bulge * 0.86), add(mix(S, W, 0.62), n, bulge * 0.86), W, H, tip], 12), 120), total = raw.total;
    const N = 44, pts = [], dist = [], L = [], R = [];
    for (let i = 0; i <= N; i++) {
        const k = i < 24 ? lerp(total, 40, i / 24) : 40 * (1 - Math.sin((i - 24) / 20 * Math.PI / 2)); // к кончику точки чаще
        const t = 1 - k / total, g = 13 / total;
        const a = sample(raw.pts, t - g), b = sample(raw.pts, Math.max(t + g * 0.2, t - g + 0.01)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const body = 37 - 4 * smooth(44, 78, k) + fat * smooth(70, 150, k) + flare * (1 - smooth(0, clamp(total - 78, 60, 150), total - k)) ** 1.3;
        // У согнутой лапы бока плавно расходятся к круглому локтю
        const oval = (from, late) => 37 + 19 * Math.sin(clamp((k - from) / (total - from)) * Math.PI / 2) ** late;
        const cap = k < 38 ? Math.sqrt(Math.max(0, 1 - (1 - k / 38) ** 2)) : 1;
        const c = Math.exp(-(((k - 74) / 13) ** 2)) * 5;
        const q = [-(b[1] - a[1]) / l * grow, (b[0] - a[0]) / l * grow];
        dist.push(k);
        pts.push(sample(raw.pts, t));
        L.push(add(pts[i], q, (lerp(body, oval(66, 1.4), egg) - Math.max(0, crease) * c) * cap));
        R.push(add(pts[i], q, -(lerp(body, oval(26, 1.1), egg) - Math.max(0, -crease) * c) * cap));
    }
    // Внутри сгиба край убираем и сглаживаем, чтобы не было петель
    const relax = (e) => {
        for (let i = 1; i <= 30; i++) {
            const back = (k) => (e[k][0] - e[k - 1][0]) * (pts[k][0] - pts[k - 1][0]) + (e[k][1] - e[k - 1][1]) * (pts[k][1] - pts[k - 1][1]) < 0;
            if (!back(i)) continue;
            let k = i;
            while (k < 30 && back(k + 1)) k++;
            const c = mix(e[i - 1], e[k], 0.5);
            for (let q = Math.max(0, i - 2); q <= k + 1; q++) e[q] = mix(e[q], c, 0.9);
            i = k + 1;
        }
        for (let r = 0; r < 7 + flare * 0.5 + 14 * egg; r++) e = e.map((q, i) => (i < 1 || i > 26 ? q : [0, 1].map((j) => (e[i - 1][j] + e[i][j] * 2 + e[i + 1][j]) / 4)));
        return e;
    };
    return { L: relax(L), R: relax(R), dist, total, d, tip };
}

// ─── Поза ────────────────────────────────────────────────────────────────────────────────────────

const READ = {
    up: 0, rise: 0, sway: 0,
    headX: -13, headY: 14, headR: 6.3, headS: 0.93, yaw: -0.4, pitch: 0.95,
    eye: 1, earL: 0, earR: 0,
    lx: 325, ly: 515, la: 143, rx: 599, ry: 590, ra: 93,
    m1: 0, m2: 0, m3: 0,
};
// Форма лап снята с рисунков приложения: плечо, выгиб локтя, полнота, докуда тянется контур по обе стороны
const LEFT = {
    read: { S: [482, 380], bulge: -4, fat: 20, grow: 1.1, wrist: 39, crease: 0, toe: 0, a: 160, b: 136 },
    wave: { S: [392, 446], bulge: -20, fat: 15, grow: 1.04, wrist: 40, crease: 0, toe: 0, a: 190, b: 230 },
    chin: { S: [434, 495], bulge: 0, fat: 30, grow: 1.1, wrist: 40, crease: 0.6, toe: 0, a: 92, b: 400 },
};
const RIGHT = {
    read: { S: [614, 402], bulge: -4, fat: 15, grow: 1.3, wrist: 45, crease: 0, toe: 0, a: 131, b: 85 },
    reach: { S: [668, 382], bulge: -4, fat: 3, grow: 1.22, wrist: 44, crease: 0, toe: 0, a: 134, b: 120 },
    cheek: { S: [632, 508], bulge: 0, fat: 30, grow: 1.1, wrist: 40, crease: 0.6, toe: 0, a: 96, b: 400 },
    hold: { S: [668, 468], bulge: 6, fat: 15, grow: 1.22, wrist: 44, crease: 0, toe: 0, a: 105, b: 105 },
};
const blend = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, k === "S" ? mix(a.S, b.S, t) : lerp(a[k], b[k], t)]));

const WARM = [1.8, 1.3, 1.25]; // знаки в воздухе теплее туши: их видно и на светлом фоне, и на тёмном
const HEAD_PIVOT = [520, 372];
const HIPS = [590, 640];
const REST = [[786, 632], [822, 621], [857, 597], [883, 561], [894, 521], [897, 478]];
/** Лицо без выражения. brow: видны ли брови, browLy и browRy: их высота, browLa и browRa: наклон, hoodL и hoodR: приспущенные веки, spark: второй блик, blush: румянец. Остальное форма рта */
export const PLAIN = { brow: 0, browLy: 0, browRy: 0, browLa: 0, browRa: 0, hoodL: 0, hoodR: 0, spark: 0, blush: 0, joy: 0, sad: 0, wavy: 0, aside: 0, pout: 0, oh: 0, grin: 0 };
export const BASE = {
    ...PLAIN,
    ...READ, gx: -4, gy: 0, lid: 0, smile: 0, hair: 0, T: REST,
    hold: 0, lead: 0, phi: 0, gv: 0.06, breeze: 0, follow: 1, under: 0, limp: 0,
    cR: 0, cL: 0, wL: 0, ask: 0, askX: 0, swish: 0,
    note: 0, done: 0, // сколько строк рецепта записано и сколько отмечено галочкой
    fold: 0, wing: 0, clasp: 0, slip: 0.8, press: 0, tuck: 0, grip: 0, bump: 0, // fold: насколько закрыта правая половина книги, wing: насколько поднята левая, clasp: правая лапа толкает свою обложку снаружи, slip: в каком месте, press: то же для левой, tuck и grip: левая и правая лапа за книгой (меняются, только пока лапа над её краем), bump: книга подпрыгнула
    hide: 0, wall: 0, seen: 1, size: 1, // hide: насколько котик опустился за книгу, wall: лапы уже за её краем, seen и size: видны ли котик с книгой и какого они размера
    poof: 0, wind: 0, haze: 0, // poof: ход тумана, из которого проступает книжка, wind: ход ветра, который уносит котика, haze: прежний ветер, который ещё не утих. Все от 0 до 1
};

/** Один холст WebGL на всю страницу: рисует кадр, а страница копирует его куда нужно */
export async function createStage(src, size) {
    const canvas = document.createElement("canvas");
    const resize = (width) => { canvas.width = Math.round(width * (1 + ROOM.right)); canvas.height = Math.round(width * (1 + ROOM.top)); };
    resize(size);
    const painter = createPainter(canvas);
    if (!painter) return null;
    // ImageBitmap распаковывается в фоне. Обычную картинку браузер распаковал бы при загрузке в видеокарту, и страница замерла бы
    const image = await createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: "premultiply" });
    painter.load(image);
    image.close();
    let p = BASE, clock = 0, caught = false; // caught: котик уже запомнен и рассыпается, рисовать его заново не нужно
    let breath = 0; // вдох от 0 до 1

    // ── Рисование частей ──

    /** Точка корпуса: бёдра стоят, рёбра и плечи качаются вокруг них, дышат и приседают */
    function onBody(q) {
        const a = p.sway * RAD * smooth(HIPS[1], 440, q[1]), c = Math.cos(a), n = Math.sin(a);
        const dx = q[0] - HIPS[0], dy = q[1] - HIPS[1];
        return [HIPS[0] + dx * c - dy * n, HIPS[1] + dx * n + dy * c - (p.rise + breath * 3) * smooth(HIPS[1], 420, q[1])];
    }
    /** Лапа на книге стоит, поднятая едет вместе с корпусом */
    const carry = (q, home) => mix(q, onBody(q), smooth(4, 70, home - q[1]));

    function drawTail() {
        const rest = even(spline([[786, 632], [822, 621], [857, 597], [883, 561], [894, 521], [897, 478]]), 16).pts;
        const t = clock, live = even(spline(p.T, 10), 16).pts, seat = smooth(0, 0.35, p.fold) * (1 - smooth(0, 0.1, p.hide)); // книга больше не закрывает основание, и оно уходит глубже за бок
        const pts = live.map((q, i) => { const s = i / 16; return add(add(add(q, [-20, 9], 1 - smooth(0, 0.55, s)), [-46, 4], seat * (1 - smooth(0.1, 0.75, s))), [Math.sin(t * 1.35 - s * 2.4), Math.cos(t * 1.1 - s * 2)], 5 * s * s); });
        pts[0] = add(rest[0], [-24, 9]); // основание заходит под бок и за книгу, чтобы между хвостом и котиком не было щели
        const across = (line, i, w) => {
            const a = line[Math.max(0, i - 1)], b = line[Math.min(16, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
            return add(line[i], [(a[1] - b[1]) / l, (b[0] - a[0]) / l], w);
        };
        painter.mesh("tail", 16, 2, (u, v) => {
            const i = Math.round(u * 16), w = (v - 0.5) * 84;
            return [across(pts, i, w), across(rest, i, w)];
        });
    }

    const BODY_L = [spline([[426, 330], [412, 390], [396, 450], [396, 505], [402, 600]], 5), spline([[366, 330], [342, 372], [338, 425], [358, 490], [361, 600]], 5)];
    const BODY_R = [spline([[676, 300], [704, 345], [736, 420], [766, 500], [786, 580], [793, 668]], 5), spline([[676, 306], [716, 342], [757, 388], [781, 480], [794, 580], [796, 668]], 5)];

    function bodyEdge(curves, v) {
        const e = mix(sample(curves[0], v), sample(curves[1], v), curves === BODY_R ? 0 : p.up), out = curves === BODY_R ? 1 : -1;
        return add(onBody(e), [out, 0], (breath * 2.2 - p.rise * 0.3) * Math.sin(Math.PI * v));
    }
    const box = (name, x0, y0, x1, y1, k = 1) => painter.quad(name, [x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0], [x1, y0], [x1, y1], [x0, y1], [1, 1, 1, k]);

    function drawBody() {
        painter.mesh("body", 10, 14, (u, v) => [
            mix(bodyEdge(BODY_L, v), bodyEdge(BODY_R, v), u),
            mix(sample(BODY_L[1], v), sample(BODY_R[1], v), u),
        ]);
        // Загривок продолжается под головой: когда голова уходит в сторону, у спины нет обрыва
        const nape = [bodyEdge(BODY_L, 0), bodyEdge(BODY_R, 0)];
        painter.mesh("body", 4, 1, (u, v) => [add(mix(nape[0], nape[1], u), [-32 * u, -44], 1 - v), mix(sample(BODY_L[1], 0.02), sample(BODY_R[1], 0.02), u)]);
        const foot = [bodyEdge(BODY_L, 1), bodyEdge(BODY_R, 1)];
        if (p.hide < -0.0005) painter.mesh("body", 4, 1, (u, v) => [add(mix(foot[0], foot[1], u), [0, 90], v), mix(sample(BODY_L[1], 0.98), sample(BODY_R[1], 0.98), u)]);
        const seat = p.fold + p.wing > 0.0005 && p.hide <= 0.0005 && p.hide >= -0.0005, hem = (u) => add(mix(foot[0], foot[1], u), [0, 54 * Math.max(0, 1 - Math.abs(u * 2 - 1) ** 3.2) ** 0.5]);
        if (seat) painter.mesh("body", 20, 3, (s, v) => { const u = 1 - (1 - s) ** 2.4; return [mix(mix(foot[0], foot[1], u), hem(u), v), mix(sample(BODY_L[1], 0.98), sample(BODY_R[1], 0.98), u)]; });
        const back = [add(nape[1], [-32, -44]), add(nape[1], [-15, -21])], left = [], low = [];
        for (let i = 0; i <= 24; i++) back.push(bodyEdge(BODY_R, i / 24));
        if (p.hide < -0.0005) back.push(add(foot[1], [2, 90]));
        if (seat) for (let i = 1; i <= 28; i++) back.push(hem((1 + Math.cos(i / 28 * Math.PI)) / 2));
        painter.ink(back, 6.8, { fade: [4, 0], seed: 1 });
        // Левый бок: читая, виден от плеча до книги, как только лапа его открывает
        for (let i = 0; i <= 8; i++) left.push(bodyEdge(BODY_L, i / 24));
        painter.ink(left, 6.5, { alpha: Math.max(smooth(0.35, 0.8, p.up), smooth(0.35, 0.6, p.cL)), fade: [0, 10], seed: 2 });
        for (let i = 9; i <= (seat ? 24 : 20); i++) low.push(bodyEdge(BODY_L, i / 24));
        painter.ink(low, 6.5, { alpha: (1 - smooth(0.4, 0.7, p.up)) * (1 - smooth(0.4, 0.8, p.cL)), fade: [12, 0], seed: 9 });
    }

    /** Лапа: форма из armShape, мех с тенью снизу, контур тушью и два пальчика */
    function drawArm(H, angle, limb, seed, alpha = 1, chin = null) {
        const { S, bulge, fat, grow, wrist, crease, toe, a, b, root, flare = 0, join = 0, veil = 120, bend = 0, solid = 0, cap = solid, pads = 0, rest = 0, merge = bend } = limb; // rest: локоть лежит на странице, merge: насколько бок слился с грудью
        // Кисть сгибается относительно предплечья не сильнее живой, у самого плеча рука короче и прямее
        const v = [H[0] - S[0], H[1] - S[1]], near = Math.hypot(v[0], v[1]) || 1, bow = bulge * smooth(40, 130, near);
        const elbow = add(add(S, v, 0.6), [-v[1] / near, v[0] / near], bow * 0.86);
        const fore = Math.atan2(H[1] - elbow[1], H[0] - elbow[0]) / RAD, off = ((angle - fore + 900) % 360) - 180, most = Math.abs(off), free = lerp(20, 42, smooth(80, 140, near));
        if (most > free) angle = fore + Math.sign(off) * lerp(most, free + 14 * Math.tanh((most - free) / 14), smooth(20, 60, near));
        const arm = armShape(S, H, angle, { bulge: bow, fat, grow, crease, wrist: Math.min(wrist, near * 0.6), flare, egg: bend });
        // Наружный край плеча плавно подходит к линии спины и дальше неё не выходит
        const back = join > 0 ? Array.from({ length: 33 }, (_, i) => bodyEdge(BODY_R, i / 32)) : null;
        const high = (i) => smooth(arm.total * 0.4, arm.total * 0.7, arm.dist[i]);
        const gap = (q) => { const i = clamp(back.findIndex((e) => e[1] > q[1]), 1, 32), [c, e] = [back[i - 1], back[i]]; return lerp(c[0], e[0], clamp((q[1] - c[1]) / (e[1] - c[1]))) - 4 - q[0]; };
        if (back) arm.R = arm.R.map((q, i) => { const g = gap(q); return [q[0] + join * high(i) * (g - 9 * Math.log1p(Math.exp(clamp(g / 9, -30, 30)))), q[1]]; });
        const { L, R, dist, total, d, tip } = arm, N = dist.length - 1;
        const [ox, oy] = ATLAS.swatch;
        const uv = (i, s) => [(436 + s * 68) * PX + ox, (446 + (dist[i] * 0.4) % 104) * PX + oy];
        const cover = (i) => alpha * lerp(smooth(0, clamp(total - 84, 24, veil), total - dist[i]), 1, solid);
        const melt = (i) => 1 - merge * smooth(76, total, dist[i]); // со стороны груди мех согнутой лапы сливается с телом
        const tone = (i, e) => { // низ и правый край лапы в тени
            const c = mix(L[i], R[i], 0.5), l = Math.hypot(e[0] - c[0], e[1] - c[1]) || 1;
            const k = clamp(((e[0] - c[0]) * 0.45 + (e[1] - c[1]) * 0.9) / l) * 0.85 * smooth(0, 14, dist[i]) * smooth(total, Math.min(total - 40, 110), dist[i]);
            return [1 - 0.1 * k, 1 - 0.17 * k, 1 - 0.27 * k, cover(i) * (e === L[i] ? melt(i) : 1)];
        };
        for (let i = 1; i <= N; i++) {
            const m0 = mix(L[i - 1], R[i - 1], 0.5), m1 = mix(L[i], R[i], 0.5), w0 = [1, 1, 1, cover(i - 1)], w1 = [1, 1, 1, cover(i)];
            painter.piece(L[i - 1], m0, m1, L[i], uv(i - 1, 0), uv(i - 1, 0.5), uv(i, 0.5), uv(i, 0), tone(i - 1, L[i - 1]), w0, w1, tone(i, L[i]));
            painter.piece(m0, R[i - 1], R[i], m1, uv(i - 1, 0.5), uv(i - 1, 1), uv(i, 1), uv(i, 0.5), w0, tone(i - 1, R[i - 1]), tone(i, R[i]), w1);
        }
        // Согнутая лапа: круглый локоть, контур заходит под него и тает на груди
        const round = [];
        let touch = 0, end = 12 * bend; // touch: насколько локоть лёг на книгу, end: где кончается его контур
        if (cap > 0.01) {
            const from = Math.atan2(R[0][1] - S[1], R[0][0] - S[0]), wide = Math.hypot(R[0][0] - S[0], R[0][1] - S[1]), c = [1, 1, 1, alpha * cap];
            const rim = (i) => { const k = clamp((round[i][0] - S[0]) * 0.45 + (round[i][1] - S[1]) * 0.9, 0, 60) / 60 * 0.8 * bend * (1 - smooth(9, 15, i)); return [1 - 0.1 * k, 1 - 0.17 * k, 1 - 0.27 * k, alpha * cap * (1 - smooth(lerp(8 * bend, end, touch), lerp(6 + 10 * bend, Math.min(16, end + 4), touch), i))]; };
            for (let i = 0; i <= 16; i++) { const g = from - Math.PI * i / 16; round.push(add(S, [Math.cos(g), Math.sin(g)], wide * lerp(1, 0.94, Math.sin(Math.PI * i / 16)))); }
            // Лежащий локоть обведён ровно до края страницы: дальше он уже на груди
            const deep = round.map((q) => (rest ? q[1] - pageTop(q[0]) : -1)), last = deep.findLastIndex((v) => v > 0);
            if (last >= 0 && last < 16) { touch = smooth(0, 9, Math.max(...deep)) * bend; end = lerp(end, last + deep[last] / (deep[last] - deep[last + 1]), touch); }
            for (let i = 0; i < 16; i++) painter.piece(S, round[i], round[i + 1], S, uv(0, 0.5), uv(0, 1 - i / 16), uv(0, 1 - (i + 1) / 16), uv(0, 0.5), c, rim(i), rim(i + 1), c);
        }
        // Контур кончается ровно в нужной точке, даже если она между вершинами: иначе конец линии дрожит
        const cut = (e, far) => {
            const i = dist.findIndex((d) => d <= far), out = e.slice(i);
            return i > 0 ? [mix(e[i], e[i - 1], (far - dist[i]) / (dist[i - 1] - dist[i])), ...out] : out;
        };
        const [la, lb] = root ? [total - root[0], total - root[1]] : [Math.min(a, total - 6), Math.min(b, total - 6)];
        // Внутренняя линия уходит под подбородок, наружная вливается в спину
        const until = (e, stop) => { const i = e.findLastIndex(stop); return i < 0 ? e : e.slice(i); };
        const inner = chin ? until(cut(L, la), chin) : cut(L, la), upper = dist.filter((k) => k <= lb && k > total * 0.55).length;
        const outer = back ? until(cut(R, lb), (q, i) => i < upper && gap(q) < 2.5) : cut(R, lb);
        const hook = cap > 0.01 && bend > 0.01 ? [...round.slice(1, Math.max(2, Math.ceil(end))), mix(round[Math.max(1, Math.ceil(end) - 1)], round[Math.max(2, Math.ceil(end))], end - Math.ceil(end) + 1)] : [];
        painter.ink([...inner, ...(chin ? until(outer, chin) : outer).slice().reverse().slice(1), ...hook], 6.8, { alpha, fade: [24, lerp(24, lerp(60, 6, touch), bend)], taper: 0.35, seed });
        const c = [-d[1], d[0]], at2 = (back, y) => add(add(tip, d, -back * grow), c, y * grow);
        for (const [y, bow] of [[-13 + toe, 1], [12 + toe, -1]]) {
            const back = 38 * (1 - Math.sqrt(1 - (y / 37) ** 2)) + 1;
            painter.ink(spline([at2(back, y), at2(back + 9, y + bow * 2.5), at2(back + 22, y - bow * 1.5)], 6), 4.8, { alpha: alpha * (1 - pads), fade: [0, 16], taper: 0.3, seed: seed + y });
        }
        // Ладошка: большая подушечка и три маленьких
        if (pads > 0.02) for (const [back, y, rx, ry] of [[46, 1, 15, 12], [33, -20, 6.4, 6.6], [21, -8, 6.6, 7], [20, 9, 6.6, 7]]) { const q = at2(back, y); painter.blob(q[0], q[1], ry * 1.12, rx * 1.12, [0.92, 0.65, 0.56, pads * alpha], Math.atan2(d[1], d[0]), "floor"); }
    }

    // Голова: сетка гнётся, мордочка едет по ней, как по шару
    const EARS = { l: { base: [392, 132], dir: [-0.38, -0.925], len: 118 }, r: { base: [646, 158], dir: [0.3, -0.954], len: 122 } };
    function bendEar(q, ear, angle) {
        const dx = q[0] - ear.base[0], dy = q[1] - ear.base[1];
        const along = (dx * ear.dir[0] + dy * ear.dir[1]) / ear.len, side = -dx * ear.dir[1] + dy * ear.dir[0];
        if (along <= 0) return q;
        const k = angle * Math.min(1.15, along) ** 1.15 * Math.exp(-((side / 82) ** 4));
        const c = Math.cos(k), s = Math.sin(k);
        return [ear.base[0] + dx * c - dy * s, ear.base[1] + dx * s + dy * c];
    }
    function warpHead(x, y) {
        const r = Math.hypot((x - 520) / 204, (y - 240) / 166);
        const edge = 0.32 * smooth(200, 300, y);
        const w = lerp(1, edge, smooth(0.55, 1.02, r));
        const over = smooth(170, 60, y); // уши чуть отстают от поворота
        let q = [x + p.yaw * 26 * w - p.yaw * 7 * over, y + p.pitch * 41 * w - p.pitch * 3 * over];
        if (x < 352 && y > 250) q[1] += (p.hair + Math.sin(clock * 2.3) * 1.5) * smooth(352, 285, x);
        q = bendEar(q, EARS.l, p.earL);
        return bendEar(q, EARS.r, p.earR);
    }
    // Склонённая к книге голова повёрнута вполоборота, поэтому чуть уже
    function placeHead(q) {
        const s = p.headS, o = onBody(add(HEAD_PIVOT, [p.headX, p.headY]));
        const dx = (q[0] - HEAD_PIVOT[0]) * s * lerp(0.945, 1, p.up), dy = (q[1] - HEAD_PIVOT[1]) * s;
        const a = (p.headR + p.sway) * RAD, c = Math.cos(a), n = Math.sin(a);
        return [o[0] + dx * c - dy * n, o[1] + dx * n + dy * c];
    }
    const onHead = (x, y) => placeHead(warpHead(x, y));
    const CHIN = [[340, 344], [380, 374], [420, 389], [460, 394], [500, 397], [540, 396], [580, 392], [620, 385], [660, 370], [680, 353], [700, 335], [720, 294]];
    /** Попала ли точка под голову: по ней обрываются линии лапы, нарисованной поверх мордочки */
    function underChin() {
        const line = CHIN.map(([x, y]) => onHead(x, y));
        return ([x, y]) => { const i = line.findIndex((q) => q[0] > x); return i > 0 && y < lerp(line[i - 1][1], line[i][1], (x - line[i - 1][0]) / (line[i][0] - line[i - 1][0])) - 3; };
    }

    const GRIN = 0.65; // во сколько раз улыбка меньше, чем на рисунке
    const LIPS = {
        rest: [[435, 344], [444, 342], [453, 334], [462, 343], [471, 346]],
        joy: [[429, 338], [440, 347], [453, 338], [466, 348], [478, 342]],
        sad: [[435, 357], [443, 346], [453, 340], [464, 347], [472, 359]],
        wavy: [[430, 351], [442, 341], [453, 350], [464, 341], [476, 351]],
        aside: [[443, 351], [452, 351], [461, 348], [470, 342], [478, 333]],
        pout: [[441, 353], [449, 345], [458, 342], [467, 346], [474, 355]],
        oh: [[445, 346], [448, 341], [453, 339], [458, 341], [461, 346]],
    };
    function drawHead() {
        const chin = placeHead([505, 398]);
        painter.blob(chin[0] + 34, chin[1] + 14, 150, 52, [0.55, 0.36, 0.2, 0.26], (p.headR + p.sway) * RAD);
        painter.mesh("head", 22, 20, (u, v) => {
            const q = [lerp(268, 742, u), lerp(10, 414, v)];
            return [onHead(q[0], q[1]), q];
        });
        const shut = clamp(p.lid), open = 1 - shut;
        if (p.blush > 0.02) for (const [x, y] of [[366, 318], [598, 346]]) { const c = onHead(x, y); painter.blob(c[0], c[1], 40, 25, [0.93, 0.5, 0.4, 0.4 * p.blush], (p.headR + p.sway) * RAD); }
        // Глаза во всех состояниях нарисованы одинаково: тёмные, с маленьким бликом. Выражение им дают веко, бровь и размер. side: где внешний уголок
        for (const [x, y, side, hood, high, tilt] of [[398, 276, -1, p.hoodL, p.browLy, p.browLa], [541, 298, 1, p.hoodR, p.browRy, p.browRa]]) {
            const e = 1.14 + (p.eye - 1) * 0.35, sx = e * (1 + shut * 0.12), sy = e * Math.max(0.1, open);
            const at2 = (dx, dy) => onHead(x + p.gx + dx * sx, y + p.gy + dy * sy + shut * 4);
            if (open > 0.22) {
                // Веко срезает глаз сверху, его наклон повторяет бровь
                const low = lerp(-20, 6, clamp(hood)), lean = 4 * tilt * smooth(0, 0.3, hood), a = low - lean * side, b = low + lean * side;
                painter.quad("eye", at2(-20, a), at2(20, b), at2(20, 20), at2(-20, 20), [378, 276 + a], [418, 276 + b], [418, 296], [378, 296]);
                const shine = smooth(0.35, 0.75, open), c = at2(-5, Math.max(-6, low + 8 + lean * 0.4 * -side)), d = at2(5, 7);
                painter.blob(c[0], c[1], 5.4, 5.4 * open, [1, 0.97, 0.92, 0.9 * shine], 0, "floor");
                if (p.spark > 0.02) painter.blob(d[0], d[1], 3.4, 3.2 * open, [1, 0.93, 0.84, 0.75 * shine * p.spark], 0, "floor");
                if (hood > 0.05) painter.ink(spline([at2(-16, a + 3), at2(-6, low - 0.5), at2(6, low - 0.5), at2(16, b + 3)], 5), 5.6, { alpha: smooth(0.05, 0.3, hood), fade: [5, 5], taper: 0.5 });
            } else {
                // Закрытый глаз: мягкая дужка, а у довольного котика она смотрит вверх
                if (p.smile > 0.5) { const e2 = (dx, dy) => onHead(x + dx, y + dy); painter.ink(spline([e2(-16, 7), e2(-8, -4), e2(0, -7), e2(8, -4), e2(16, 7)], 5), 6.5, { fade: [6, 6], taper: 0.5 }); }
                else painter.ink(spline([at2(-15, 0), [0, 1].map((j) => (at2(-6, 0)[j] + at2(-6, 40)[j]) / 2), [0, 1].map((j) => (at2(6, 0)[j] + at2(6, 40)[j]) / 2), at2(15, 0)], 5), 6.5, { fade: [6, 6], taper: 0.5 });
            }
            // Бровь: короткий штрих. tilt больше нуля поднимает внутренний уголок (грустит), меньше нуля опускает (хмурится)
            if (p.brow > 0.02) {
                const top = y - 33 + high + p.gy * 0.4 + shut * 3, b = (out, dy) => onHead(x + p.gx * 0.4 + side * out, top + dy);
                painter.ink(spline([b(-12, 1 - tilt * 7), b(-2, -3 - tilt * 1.5), b(13, 2 + tilt * 5)], 6), 6, { alpha: p.brow, fade: [5, 7], taper: 0.4, seed: 4 + side });
            }
        }
        // Рот везде одна тонкая линия, эмоции только сдвигают её точки. У круглого «о» есть и нижняя губа. grin: открытая улыбка с рисунка
        const sum = (rest, list) => rest.map((v, k) => v + list.reduce((o, [q, w]) => o + (q[k] - v) * w, 0));
        const lip = LIPS.rest.map((q, i) => sum(q, ["joy", "sad", "wavy", "aside", "pout", "oh"].map((n) => [LIPS[n][i], clamp(p[n])])));
        const curve = (drop) => spline(lip.map(([x, y], i) => onHead(x, y + drop[i])), 5), upper = curve([0, 0, 0, 0, 0]), gap = p.oh, grin = clamp(p.grin), line = 1 - smooth(0.05, 0.4, grin);
        if (gap > 0.03) {
            const lower = curve([0, 1, 2, 1, 0].map((k) => [0, 10, 14][k] * p.oh)), tone = [0.5, 0.22, 0.18, 0.92 * smooth(0.03, 0.25, gap)];
            for (let i = 1; i < upper.length; i++) painter.flat(upper[i - 1], upper[i], lower[i], lower[i - 1], tone, tone, tone, tone);
            painter.ink(lower, 4.6, { alpha: smooth(0.03, 0.2, gap), fade: [0, 0], taper: 0.2 });
        }
        painter.ink(upper, 4.8, { alpha: line, taper: 0.4 * (1 - gap), fade: [lerp(7, 0, gap), lerp(7, 0, gap)] });
        const stem = clamp(p.joy + p.sad) * (1 - clamp(p.oh + p.wavy + p.aside + p.pout));
        if (stem > 0.05) painter.ink([onHead(453, 331), onHead(453, (331 + lip[2][1]) / 2), onHead(...lip[2])], 4.4, { alpha: line * stem, fade: [0, 0], taper: 0.6 });
        if (grin > 0.04) {
            const f = (x, y) => onHead(453 + (x - 453) * GRIN * lerp(0.7, 1, grin), 326 + (y - 326) * GRIN * lerp(0.15, 1, grin));
            painter.quad("smile", f(405, 310), f(507, 310), f(507, 400), f(405, 400), [405, 310], [507, 310], [507, 400], [405, 400], [1, 1, 1, smooth(0.04, 0.3, grin)]);
        }
    }

    /** Тень кота на страницах: по ней видно, что он сидит за книгой, а не вырезан по её краю */
    const shaded = (k) => [0.36, 0.22, 0.1, 0.34 * k * (1 - smooth(0.25, 0.9, p.hide))];
    function contact() {
        const strip = (page, to) => {
            for (let i = 0; i < 12; i++) {
                const a = to * i / 12, b = to * (i + 1) / 12;
                painter.flat(page(a, 0.012), page(b, 0.012), page(b, 0.17), page(a, 0.17), shaded(catShade(a, to)), shaded(catShade(b, to)), shaded(0), shaded(0));
            }
        };
        strip(pageL, 0.62);
        strip(pageR, 1);
    }
    const catShade = (u, to) => 1 - smooth(to * 0.55, to, u);

    /** Контур страницы. У лежащей и у летящей он один и тот же, поэтому при посадке линии не гаснут и не вспыхивают */
    function edges(top, low, end) {
        painter.ink(top, 5, { fade: [10, 0], seed: 3 });
        painter.ink(low, 5, { fade: [10, 0], seed: 5 });
        painter.ink(end, 5, { fade: [0, 0], seed: 7 });
    }
    const along = (at) => Array.from({ length: 29 }, (_, i) => at(i / 28)), resting = (page) => edges(along((u) => page(u, 0)), along((u) => page(u, 1)), along((v) => page(1, v)).filter((_, i) => i % 2 === 0));

    // Свет сверху слева: по нему видно, как выгнут лист
    const light = (a, front) => { const k = (0.45 * Math.sin(a) + 0.9 * Math.cos(a)) * (front ? 1 : -1); return 1 - (front ? 0.13 : 0.15) * (1 - clamp(k / 0.9, -0.1, 1.05)); };

    // Рецепт, который котик записывает на чистой странице. Он сидит за книгой, поэтому строки идут от нас справа налево, а первая дальше от него
    function drawNotes(layers, at) {
        const k = layers.reduce((sum, [name, k]) => (name.startsWith("notes") ? Math.max(sum, k) : sum * (1 - k)), 0);
        if (k < 0.01 || p.note < 0.01) return;
        // Сторона листа, повёрнутая от нас, рисунка не показывает
        const seen = (u, v) => { const o = at(u, v), a = at(u + 0.02, v), b = at(u, v + 0.02); return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]) > 0; };
        const line = (pts, width, options) => { if (pts.length > 1 && pts.every(([u, v]) => seen(u, v))) painter.ink(pts.map(([u, v]) => at(u, v)), width, { alpha: k, taper: 0.5, fade: [5, 5], ...options }); };
        NOTES.forEach(({ v, words }, row) => {
            const part = clamp(p.note - row), pen = lerp(NOTE_FROM + 0.02, NOTE_TO, part);
            if (part < 0.01) return;
            line(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [TICK + 0.036 * Math.cos(a), v + 0.056 * Math.sin(a)]; }), 3.4, { alpha: k * smooth(0, 0.12, part), fade: [0, 0], seed: row });
            words.forEach(([from, to], n) => {
                const end = Math.max(to, pen), steps = Math.max(2, Math.round((from - end) / 0.012));
                if (end < from) line(Array.from({ length: steps + 1 }, (_, i) => { const u = lerp(from, end, i / steps); return [u, v + 0.02 * Math.sin((from - u) * 170 + n * 2) * (0.6 + 0.4 * Math.sin(u * 41 + row))]; }), 3.5, { seed: row * 3 + n });
            });
            const check = clamp(p.done - row), mark = CHECK.map(([u, dv]) => [TICK + u, v + dv]);
            if (check > 0.02) line(check < 0.4 ? [mark[0], mix(mark[0], mark[1], check / 0.4)] : [mark[0], mark[1], mix(mark[1], mark[2], (check - 0.4) / 0.6)], 6.4, { taper: 0.25, fade: [0, 0], seed: 8, tone: [2.1, 0.95, 0.85] });
        });
    }

    function drawBook() {
        const st = sheetState(p.paper, p.at), S = p.spreads;
        if (p.fold > 0.0005 || p.wing > 0.0005) return drawFolding(S[st.side || st.lift >= 0.004 ? 1 : 0], S[st.lift < 0.004 && st.side ? 1 : 0]);
        for (const [name, k] of S[st.lift < 0.004 && st.side ? 1 : 0]) box(name, 40, 484, 848, 920, k);
        if (st.lift >= 0.004) for (const [name, k] of S[1]) painter.mesh(name, 14, 4, (u, v) => { const q = pageR(u, v); return [q, q, [1, 1, 1, k]]; });
        if (st.lift < 0.004 && !st.side) drawNotes(S[0], pageR);
        resting(pageL);
        resting(pageR);
        contact();
        if (st.lift < 0.004) return;
        // Тень листа: чем выше бумага, тем дальше, шире и бледнее. В каждой точке страницы берём самую тёмную, поэтому без швов
        const ground = (x, v) => (x >= 0 ? pageR(x, v) : pageL(-x, v)), COLS = 48, rows = [];
        for (let j = 0; j <= 6; j++) {
            const v = lerp(0.005, 0.995, j / 6), marks = spline(profile(p.paper, p.at, v).map(([x, h]) => [x, Math.max(0, h)]), 3).map(([x, h]) => [x + h * 0.3, 0.3 * Math.exp(-h * 2.2) * smooth(0, 0.14, h), 0.05 + 0.2 * h]);
            rows.push(Array.from({ length: COLS + 1 }, (_, k) => {
                const x = k / COLS * 2 - 1;
                let dark = 0;
                for (const [at, power, wide] of marks) { const d = (x - at) / wide; if (d * d < 6) dark = Math.max(dark, power * Math.exp(-d * d)); }
                return [ground(x, v), [0.32, 0.2, 0.1, dark * smooth(1, 0.94, Math.abs(x))]];
            }));
        }
        for (let j = 0; j < 6; j++) for (let k = 0; k < COLS; k++) {
            const [a, b, c, d] = [rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]];
            if (a[1][3] + b[1][3] + c[1][3] + d[1][3] > 0.004) painter.flat(a[0], b[0], c[0], d[0], a[1], b[1], c[1], d[1]);
        }
    }
    /** Книга закрывается: левая половина лежит, правая поднимается и ложится на неё обложкой к нам */
    function drawFolding(right, left) {
        const f = p.fold, g = p.wing, shut = f + g, q = (x, d, v) => board(x, d, v, f), w = (x, d, v) => (g > 0.0005 ? boardL(x, d, v, g) : pageL(x, v)), line = (at, n = 12) => Array.from({ length: n + 1 }, (_, i) => at(i / n));
        const spine = () => {
            const RED = (k) => [0.61 * k, 0.405 * k, 0.33 * k, 1], PAPER = [0.88, 0.81, 0.69, 1], turned = smooth(0, 0.2, g), hinge = [mix([504, 590], boardL(0, 1, 0, g), turned), g > 0.0005 ? boardL(0, 1, 1, g) : BOARD.low[0]];
            // Корешок: между обложками, чуть выпуклый
            const s0 = q(0, 1, 0), s1 = q(0, 1, 1), round = (a, b, k) => add(mix(a, b, k), [15, 4], Math.sin(Math.PI * k) * smooth(0.3, 1, f)), N = 6;
            const mid = round(hinge[1], s1, 0.5), [ta, tb, tc] = [hinge[1], mid, s1].map((e) => mix(GUTTER[1], e, 0.68)), back = RED(0.95);
            painter.flat(ta, GUTTER[1], tc, tb, PAPER, PAPER, PAPER, PAPER);
            painter.flat(ta, tb, mid, hinge[1], back, back, back, back);
            painter.flat(tb, tc, s1, mid, back, back, back, back);
            for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, t = (k) => RED(lerp(0.74, 0.98, k)); painter.flat(round(hinge[0], s0, a), round(hinge[0], s0, b), round(hinge[1], s1, b), round(hinge[1], s1, a), t(a), t(b), t(b), t(a)); }
            painter.ink(line((k) => round(hinge[1], s1, k), 8), 5.5, { alpha: smooth(0.02, 0.2, f), fade: [0, 0], seed: 11 });
            painter.ink(line((k) => round(hinge[0], s0, k), 8), 5.5, { alpha: smooth(0.4, 0.7, f), fade: [0, 0], seed: 12 });
            painter.ink(line((k) => round(mix(hinge[0], hinge[1], k), mix(s0, s1, k), 0)), 5.5, { alpha: smooth(0.4, 0.7, f), fade: [0, 0], seed: 13 });
        };
        if (g > 0.0005) spine();
        const tone = (k, a = 1) => [k, k * lerp(1, 0.985, (1 - k) * 6), k * lerp(1, 0.93, (1 - k) * 6), a];
        if (g > 0.0005) {
            const lit = light(-g * Math.PI, true);
            for (const [name, k] of left) {
                painter.mesh(name, 2, 8, (d, v) => [w(1, d, Math.min(0.999, v)), edgeArtL(1, d, Math.min(0.999, v)), [1, 1, 1, k]]);
                painter.mesh(name, 2, 8, (d, v) => [w(1, d, v), edgeArt(1, d, Math.min(0.999, v)), [1, 1, 1, k * smooth(0.04, 0.16, g)]]);
                painter.mesh(name, 14, 2, (x, d) => [w(x, d, 1), edgeArtL(x, d, 1), [1, 1, 1, k]]);
                painter.mesh(name, 12, 6, (u, v) => [w(u, 0, v), pageL(u, v), tone(lit, k)]);
            }
            edges(line((u) => w(u, 0, 0), 28), line((u) => w(u, 0, 1), 28), line((v) => w(1, 0, v), 14));
        } else {
            for (const [name, k] of left) for (const [a, b, c, d] of [[[40, 484], [502, 484], [502, 565], [40, 565]], [[40, 565], [502, 565], [343, 784], [40, 784]], [[40, 784], [343, 784], [343, 920], [40, 920]]]) painter.quad(name, a, b, c, d, a, b, c, d, [1, 1, 1, k]);
            resting(pageL);
        }
        for (let i = 0; i < 12; i++) { // тень котика и тень крышки на левой странице
            const a = i / 12, b = (i + 1) / 12, cat = (u) => shaded(catShade(u, 0.62)), lid = (u) => [0.3, 0.19, 0.1, 0.42 * smooth(0.3, 0.85, shut) * (1 - smooth(-0.5, 0.45, u + Math.cos(shut * Math.PI)))];
            painter.flat(w(a, 0, 0.012), w(b, 0, 0.012), w(b, 0, 0.17), w(a, 0, 0.17), cat(a), cat(b), shaded(0), shaded(0));
            painter.flat(w(a, 0, 0), w(b, 0, 0), w(b, 0, 1), w(a, 0, 1), lid(a), lid(b), lid(b), lid(a));
        }
        if (f >= 0.3 || g > 0.16) drawSheets(); // лист уже почти лёг или стоит между половинами, крышка накрывает его сверху
        if (g <= 0.0005) spine();
        const faces = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), page = faces(q(0.2, 0, 0), q(0.9, 0, 0), q(0.2, 0, 1)) > 0, cover = faces(q(0.2, 1, 0), q(0.9, 1, 0), q(0.2, 1, 1)) < 0;
        const lit = tone(light(f * Math.PI, true)).slice(0, 3), names = right;
        // Боковой обрез, страница или обложка, передний обрез
        if (faces(q(1, 0, 0), q(1, 1, 0), q(1, 0, 1)) > 0) for (const [name, k] of names) painter.mesh(name, 2, 8, (d, v) => [q(1, d, v), edgeArt(1, d, Math.min(0.999, v)), [1, 1, 1, k]]);
        if (page) for (const [name, k] of names) painter.mesh(name, 12, 6, (u, v) => [q(u, 0, v), pageR(u, v), [...lit, k]]);
        for (const [name, k] of names) painter.mesh(name, 14, 2, (x, d) => [q(x, d, 1), edgeArt(x, d, 1), [1, 1, 1, k]]);
        if (page) edges(line((u) => q(u, 0, 0), 28), line((u) => q(u, 0, 1), 28), line((v) => q(1, 0, v), 14));
        else painter.ink(line((u) => q(u, 0, 1), 28), 5, { fade: [10, 0], seed: 5 });
        if (cover) {
            const shine = lerp(0.8, 1.04, smooth(0.5, 1, f));
            painter.art("cover", 10, 6, (u, v) => [q(1 - u, 1, v), [shine, shine, shine, 1]]);
            for (const [at, seed] of [[(u) => q(u, 1, 0), 14], [(u) => q(u, 1, 1), 15], [(v) => q(1, 1, v), 16], [(v) => q(0, 1, v), 17]]) painter.ink(line(at), 5.5, { fade: [0, 0], seed });
        }
    }
    function drawSheets() {
        const st = sheetState(p.paper, p.at);
        if (st.lift < 0.004) return;
        const [now, next] = p.spreads, NX = LINKS * 2, NY = 10, rows = [];
        for (let j = 0; j <= NY; j++) {
            const line = spline(profile(p.paper, p.at, j / NY).map(([x, h]) => [x, Math.max(0, h)]), 2);
            rows.push(line.map(([x, h], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(NX, i + 1)]; return [sheetPoint(x, Math.max(0, h), j / NY), Math.atan2(b[1] - a[1], b[0] - a[0]), Math.max(0, h)]; }));
        }
        // Склон к зрителю чуть темнее: так виден бугор над лапой
        rows.forEach((row, j) => row.forEach((q, i) => { const a = rows[Math.max(0, j - 1)][i], b = rows[Math.min(NY, j + 1)][i]; q[3] = 1 - 0.13 * clamp((a[2] - b[2]) * 7 - 0.1); }));
        const quads = [];
        for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
            const q = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]], [a, b, c, d] = q.map((z) => z[0]);
            const front = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0;
            const page = front ? pageR : pageL, tone = q.map((z) => { const k = light(z[1], front) * z[3]; return [k, k * lerp(1, 0.985, (1 - k) * 6), k * lerp(1, 0.93, (1 - k) * 6), 1]; });
            quads.push([front ? now : next, a, b, c, d, page(i / NX, j / NY), page((i + 1) / NX, j / NY), page((i + 1) / NX, (j + 1) / NY), page(i / NX, (j + 1) / NY), tone]);
        }
        for (const [layers, ...q] of quads) {
            const tone = q.pop();
            for (const [name, k] of layers) painter.quad(name, ...q, k < 1 ? tone.map((c) => [c[0], c[1], c[2], k]) : tone);
        }
        // Записанное поднимается вместе с листом
        const bends = Array.from({ length: 21 }, (_, j) => profile(p.paper, p.at, j / 20));
        drawNotes(now, (u, v) => { const j = Math.round(clamp(v) * 20), [x, h] = sample(bends[j], u); return sheetPoint(x, Math.max(0, h), v); });
        // Пока лист низко, на нём лежит та же тень кота, что и на странице
        const strip = [0.012, 0.17].map((v) => spline(profile(p.paper, p.at, v).map(([x, h]) => [x, Math.max(0, h)]), 2).map(([x, h]) => [sheetPoint(x, h, v), x, h]));
        for (let i = 0; i < NX; i++) {
            const k = (n) => { const [, x, h] = strip[0][n]; return shaded((x >= 0 ? catShade(x, 1) : catShade(-x, 0.62)) * (1 - smooth(0.02, 0.3, h))); };
            painter.flat(strip[0][i][0], strip[0][i + 1][0], strip[1][i + 1][0], strip[1][i][0], k(i), k(i + 1), shaded(0), shaded(0));
        }
        edges(rows[0].map((q) => q[0]), rows[NY].map((q) => q[0]), rows.map((r) => r[NX][0]));
    }

    // Книжка проступает из тумана. Туман это полторы сотни полупрозрачных клочков: каждый родился в своём месте, разлетается, замедляется, всплывает и тает
    const dice = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    const MIST = Array.from({ length: 130 }, (_, i) => ({ turn: i * 2.39996, from: Math.sqrt((i + 0.5) / 130), a: dice(i, 1), b: dice(i, 2), c: dice(i, 3), d: dice(i, 4), kind: i % 8 }));
    const DUST = Array.from({ length: 96 }, (_, i) => ({ turn: i * 2.39996 + dice(i, 5), a: dice(i, 6), b: dice(i, 7), c: dice(i, 8), d: dice(i, 9) }));
    const HOLES = Array.from({ length: 48 }, (_, i) => ({ x: 80 + (i % 6) * 164 + 70 * (dice(i, 10) - 0.5), y: -20 + Math.floor(i / 6) * 128 + 70 * (dice(i, 11) - 0.5), wait: dice(i, 12), kind: (i * 5) % 8, turn: i }));
    const CLOUD = [484, 676];
    /** Пока книжка не проступила, туман закрывает её клочками */
    function dissolve() {
        const m = 1 - clamp(p.seen);
        if (m < 0.004) return;
        painter.erase(true);
        for (const h of HOLES) painter.mist(h.kind, h.x, h.y, 190, [1, 1, 1, smooth(h.wait * 0.5, h.wait * 0.5 + 0.45, m)], h.turn);
        const k = [1, 1, 1, smooth(0.35, 1, m)], up = -SIZE * ROOM.top;
        painter.flat([0, up], [WIDE, up], [WIDE, SIZE], [0, SIZE], k, k, k, k);
        painter.erase(false);
    }
    function drawPoof(force = 1) {
        const s = p.poof, [x, y] = CLOUD;
        if (s < 0.004 || s > 0.996) return;
        const inside = (i, j, r) => smooth(-10, 70, Math.min(i, SIZE - j) - r * 0.8); // у края холста туман сходит на нет, чтобы его не обрезало
        const puffs = MIST.map((q) => {
            const t = clamp((s - 0.1 * q.a - 0.04 * q.from) / (0.5 + 0.36 * q.b)), go = 1 - (1 - t) ** 3, way = q.turn + (q.c - 0.5) * 0.9, run = (29 + 126 * q.d) * go * lerp(q.c < 0.45 ? 0.12 : 0.6, 1, q.from), sway = 26 * Math.sin(t * 3.2 + q.a * 6.3) * t;
            const i = x + Math.cos(q.turn) * 133 * q.from + Math.cos(way) * run - Math.sin(way) * sway, j = y + Math.sin(q.turn) * 81 * q.from + Math.sin(way) * run * 0.92 + Math.cos(way) * sway - 58 * t ** 1.6 * (0.5 + q.c);
            const r = lerp(43, 111, go) * (0.6 + 0.75 * q.b), k = smooth(0, 0.16, t) * (1 - smooth(0.2, 1, t)) ** 1.2 * (0.45 + 0.75 * q.b * q.a + 0.25 * (1 - q.from));
            return [q.kind, i, j, r, k * inside(i, j, r), q.a * 6.3 + (q.d - 0.5) * 1.6 * t];
        }).filter((q) => q[4] > 0.004);
        // Сначала тёплая тень снизу, чтобы туман читался и на светлой странице, потом сам свет
        for (const [n, i, j, r, k, turn] of puffs) painter.mist(n, i + r * 0.05, j + r * 0.13, r * 1.04, [0.9, 0.76, 0.68, k * 0.36 * force], turn);
        for (const [n, i, j, r, k, turn] of puffs) painter.mist(n, i, j, r, [1, 0.985, 0.955, k * 0.56 * force], turn);
        for (const q of DUST) {
            const t = clamp((s - 0.06 * q.a) / (0.62 + 0.32 * q.b)), go = 1 - (1 - t) ** 2.4, run = (50 + 238 * q.c) * go, k = smooth(0, 0.1, t) * (1 - smooth(0.45, 1, t)) * inside(x + Math.cos(q.turn) * run, y, 0);
            if (k > 0.01) painter.blob(x + Math.cos(q.turn) * (64 + run), y + Math.sin(q.turn) * (39 + run * 0.9) - 43 * t * t + 10 * Math.sin(t * 7 + q.d * 6), 2.6 + 4.4 * q.d, 2.6 + 4.4 * q.d, q.a > 0.7 ? [0.95, 0.72, 0.64, k * 0.85] : [0.9, 0.78, 0.6, k * 0.7], 0, "floor");
        }
    }

    function draw() {
        painter.begin();
        const u = p.up, soft = (k) => [0.33, 0.21, 0.12, k];
        const blown = p.wind > 0.004;
        if (!blown) caught = false;
        if (caught) { painter.blow(p.wind); painter.end(); return; }
        drawPoof(); // книжка выходит вперёд: почти весь туман остаётся за ней
        if (p.seen < 0.004) { painter.blow(p.haze); painter.end(); return; }
        painter.gather(...CLOUD, p.size);
        // Закрываясь, книга съезжает к середине: тень на полу едет и сужается вместе с ней
        const shut = smooth(0.35, 1, p.fold + p.wing), stand = clamp(p.wing / 0.38), slide = lerp(SLIDE, 60, stand) * shut, hop = p.bump; // stand: книга закрыта с двух сторон и стоит, а не лежит
        painter.blob(lerp(462, lerp(286, 400, stand), shut) + slide, 856 - lerp(14, 40, stand) * shut, lerp(446, lerp(262, 210, stand), shut) * (1 - hop * 0.002), lerp(58, 50, shut), soft(0.2 * (1 - hop * 0.008)), 0, "floor"); // тень на полу, как в ролике
        if (p.fold > 0.0005 && p.hide < 0.0005) painter.blob(600, 726, 250, 26, soft(0.16 * smooth(0.1, 0.4, p.fold)), 0, "floor"); // и под самим котиком
        const rides = slide || hop ? ([x, y]) => { const a = hop * 0.0011, dx = x - 300, dy = y - 800; return [300 + dx + dy * a + slide, 800 + dy - dx * a - hop]; } : null;
        // Пока котик прячется, всё его тело опускается и видно только над краем книги
        const away = Math.abs(p.hide) > 0.0005 || p.wall > 0.0005, down = p.hide * DEPTH;
        // Приподнятая крышка закрывает котика выше, чем лежащая
        const crest = p.fold > 0.0005 ? Array.from({ length: 13 }, (_, i) => board(i / 12, 0, 0, Math.min(0.5, p.fold))) : null;
        const rim = (x) => {
            if (!crest || x < GUTTER[0][0]) return bookEdge(x);
            const i = crest.findIndex((q) => q[0] >= x);
            if (i < 0) return crest[12][1];
            return i ? lerp(crest[i - 1][1], crest[i][1], (x - crest[i - 1][0]) / (crest[i][0] - crest[i - 1][0] || 1)) : crest[0][1];
        };
        const behind = (gap) => { if (away) painter.sink(down, (x) => rim(x) + (typeof gap === "number" ? gap : gap(x))); };
        behind(12);
        drawTail();
        drawBody();

        const HL = carry([p.lx, p.ly], READ.ly), angR = p.ra, HR = mix(carry([p.rx, p.ry], READ.ry), [p.rx, p.ry], clamp(p.hold));
        // Правая обложка повернулась к нам наружной стороной: лапка, которая толкает её снаружи, оказывается перед книжкой. Меняется, когда обложка видна с ребра и лапку не задевает
        const lid = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, v]) => board(x, 1, v, p.fold)), area = p.grip > 0.5 ? lid.reduce((o, a, i) => { const b = lid[(i + 1) % 4]; return o - (a[0] * b[1] - b[0] * a[1]) / 2; }, 0) : 0, facing = smooth(9000, 24000, area), flat = smooth(9000, 46000, area);
        const onBook = (q) => add(rides ? rides(q) : q, [0, -down]), pair = clamp(p.wing / 0.38);
        if (p.clasp > 0) HR.splice(0, 2, ...mix(HR, onBook(board(p.slip, lerp(1.6, 1.12, flat), lerp(0.1, 0.24, flat), p.fold)), p.clasp));
        if (p.press > 0) HL.splice(0, 2, ...mix(HL, add(onBook(boardL(0.94, 1, lerp(0.08, 0.3, pair), p.wing)), [lerp(14, -16, pair), lerp(-6, -12, pair)]), p.press));
        const limbL = blend(blend(LEFT.read, LEFT.wave, p.wL), LEFT.chin, p.cL);
        const limbR = blend(blend(RIGHT.read, RIGHT.hold, smooth(READ.ry - 8, READ.ry - 80, HR[1])), RIGHT.cheek, p.cR);
        const far = Math.max(smooth(620, 730, HR[0]), p.lead, p.clasp); // тянется к дальнему углу: плечо подаётся вперёд, рука тоньше
        if (far > 0) Object.assign(limbR, blend(limbR, RIGHT.reach, far));
        // Верхняя линия левой лапы всегда доходит до подбородка, а мех у плеча плотный, иначе сквозь него виден фон
        const open = Math.max(p.wL, p.cL);
        Object.assign(limbL, { a: lerp(400, limbL.a, open), veil: lerp(50, 30, open), bend: smooth(0.45, 0.95, p.cL), solid: smooth(0.1, 0.3, p.cL), cap: smooth(0.3, 0.5, p.cL), pads: smooth(0.35, 0.9, p.wL), rest: 1, merge: smooth(0.86, 1, p.cL) });
        limbL.S = onBody(limbL.S);
        limbR.S = onBody(mix(limbR.S, [733, 425], p.clasp * smooth(0.05, 0.35, p.fold)));
        // Обе линии правой лапы доходят до плеча в любой позе. У тянущейся лапы плечо шире: внутренняя линия уходит под подбородок, наружная вливается в спину
        const stretch = far * (1 - p.cR) * Math.max(smooth(575, 672, HR[0]), p.clasp);
        Object.assign(limbR, { root: [lerp(30, 4, stretch), lerp(46, 4, stretch)], flare: 30 * stretch, join: stretch, bend: smooth(0.4, 0.95, p.cR), solid: smooth(0.4, 0.9, p.cR) });
        // Тень правой лапы на груди
        const mid = mix(limbR.S, HR, 0.5), slope = Math.atan2(HR[1] - limbR.S[1], HR[0] - limbR.S[0]);
        painter.blob(mid[0] + 26, mid[1] + 16, 96, 58, [0.5, 0.33, 0.18, 0.26 * (1 - u) * (1 - smooth(0, 0.6, p.cR)) * (1 - p.clasp * smooth(0.02, 0.2, p.fold))], slope);

        painter.sink();
        // Обложки поднимаются: лапки держат их снаружи, поэтому они за книжкой
        const outside = p.tuck > 0.5, beyond = p.grip > 0.5;
        if (beyond && facing < 1) drawArm(HR, angR, limbR, 6);
        if (outside) drawArm(HL, p.la, limbL, 3);
        painter.shift(rides);
        drawBook();
        painter.shift();

        // Тень под лапой на странице: сходит, когда лапа поднялась
        const shade = ([x, y], home, rot) => {
            const up = clamp((home - y) / 70), k = (1 - up) * (1 - p.wall) * (1 - smooth(0.02, 0.2, p.fold));
            if (k > 0.02) painter.blob(x + 8, y + 20 + up * 20, 64, 38, [0.36, 0.22, 0.1, 0.42 * k], rot);
        };
        if (!outside) shade([HL[0], HL[1] + down], READ.ly, 0.4);
        if (!beyond) shade([HR[0], HR[1] + down], READ.ry, 0.2);
        // Лапка прижала закрытую обложку
        if (facing > 0.02) painter.blob(HR[0] - 4, HR[1] + 18, 58, 38, [0.2, 0.09, 0.05, 0.4 * p.clasp * smooth(0.45, 0.62, p.fold)], 0.3);
        if (limbL.bend > 0.02) painter.blob(limbL.S[0] + 8, limbL.S[1] + 46, 70, 24, [0.36, 0.22, 0.1, 0.4 * limbL.bend * (1 - p.wall)], 0.28); // локоть лежит на краю страницы
        const st = sheetState(p.paper, p.at);
        // Правая лапа уходит под подбородок. Когда лист встаёт перед мордочкой, лист и лапа ложатся поверх неё, переход плавный
        const high = st.side ? smooth(0.45, 0.65, st.lift) : smooth(0.68, 0.85, st.lift), over = Math.max(high, smooth(0, 0.3, p.cR)), front = smooth(0.2, 0.45, p.cL);
        const cover = 70 * (1 - p.wall) - 2.5, brink = p.wall > 0.5 ? -2.5 : 400; // лапы либо за книгой, либо уже целиком над ней
        behind(brink);
        if (front < 1 && !outside) drawArm(HL, p.la, limbL, 3);
        // Линия груди, за которую уходит машущая лапа
        painter.ink(spline([[373, 428], [366, 462], [361, 512]].map(onBody)), 6.5, { alpha: smooth(0.3, 0.7, p.wL), fade: [26, 0], seed: 9 });
        painter.sink();
        const loose = p.fold < 0.3 && p.wing <= 0.16;
        if (loose && high < 1) drawSheets();
        behind(brink);
        if (beyond ? facing > 0 : over < 1) drawArm(HR, angR, limbR, 6, beyond ? facing : 1);
        painter.sink();
        behind(() => (p.hide > 0.0005 ? -2.5 : cover));
        drawHead();
        behind(brink);
        if (front > 0 && !outside) drawArm(HL, p.la, limbL, 3, front, p.cL < 0.6 ? underChin() : null);
        painter.sink();
        if (loose && high >= 1) drawSheets();
        behind(brink);
        if (over > 0 && !beyond) drawArm(HR, angR, limbR, 6, over, p.cR > 0 ? null : underChin());
        painter.sink();
        // Вопросик у головы
        if (p.ask > 0.04) {
            const k = p.ask * (1 + Math.sin(clock * 2.2) * 0.02), c = add(onBody([lerp(776, 262, p.askX), 172]), [0, Math.sin(clock * 1.7) * 2.5]), a = lerp(0.12, -0.12, p.askX), f = ([x, y]) => add(c, [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)], k);
            painter.ink(spline([[-19, -24], [-14, -40], [3, -46], [19, -36], [19, -18], [6, -5], [1, 8], [1, 18]].map(f), 6), 9.5 * Math.min(1, k), { alpha: smooth(0.04, 0.4, p.ask), fade: [10, 8], taper: 0.6, seed: 4, tone: WARM });
            const dot = f([1, 38]); painter.blob(dot[0], dot[1], 7.4 * k, 7.4 * k, [0.7, 0.42, 0.3, smooth(0.04, 0.4, p.ask)], 0, "floor");
        }
        // Две чёрточки у машущей лапки
        if (p.swish > 0.03) for (const [r, w] of [[60, 0.34], [78, 0.42]]) painter.ink(spline([-w, 0, w].map((g) => add(HL, dirOf(p.la - 52 + g / RAD), r)), 6), 4.6, { alpha: p.swish, fade: [12, 12], taper: 0.4, seed: r, tone: WARM });

        [["m1", [752, 172], [742, 106, 806, 178]], ["m2", [768, 194], [762, 148, 832, 200]], ["m3", [776, 218], [766, 208, 832, 240]]].forEach(([k, o, [x0, y0, x1, y1]], i) => {
            const s = p[k];
            if (s < 0.2) return;
            const j = 1 + Math.sin(clock * 6 + i * 1.7) * 0.03;
            const h = add(onBody([650, 300]), [-650, -300]);
            const f = (x, y) => [o[0] + (x - o[0]) * s * j + h[0], o[1] + (y - o[1]) * s * j + h[1]];
            painter.quad(k, f(x0, y0), f(x1, y0), f(x1, y1), f(x0, y1), [x0, y0], [x1, y0], [x1, y1], [x0, y1], [1, 1, 1, clamp(s * 1.6)]);
        });
        painter.gather();
        dissolve();
        drawPoof(lerp(1, 0.3, smooth(0, 0.8, p.seen)));
        if (blown) { painter.keep(mix([470, 690], [438, 500], stand)); painter.blow(p.wind); caught = true; }
        else painter.blow(p.haze);
        painter.end();
    }


    return {
        canvas,
        room: ROOM,
        /** Новая ширина поля котика в пикселях, холст подстраивается */
        resize,
        /** pose: поза, spreads: [разворот сейчас, следующий], у каждого стопка рисунков [имя, плотность], at: момент ролика для листа, time: общее время для дыхания */
        render(pose, spreads, paper, at, time = 0) {
            p = { ...pose, fold: clamp(pose.fold), spreads, paper, at };
            clock = time;
            const b = (time % 3.6) / 3.6;
            breath = b < 0.4 ? smooth(0, 0.4, b) : 1 - smooth(0.4, 1, b);
            draw();
            return canvas;
        },
    };
}
