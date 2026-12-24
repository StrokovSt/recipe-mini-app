// Рассыпает на частицы готовый рисунок любого размера: так ветер уносит открытку вслед за котиком.
// Частицы летят по тем же законам, что и у котика (GUST в board.js), и в тех же единицах его поля, поэтому выглядят одним облаком

/** Случайность на GPU: dice — число от 0 до 1 для клетки сетки, cloud — плавный шум */
export const NOISE = `
    float dice(ivec2 q, int k){ uint h = uint(q.x) * 374761393u + uint(q.y) * 668265263u + uint(k) * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; return float((h ^ (h >> 16)) & 65535u) / 65535.; }
    float cloud(vec2 p){ ivec2 i = ivec2(floor(p)) + 64; vec2 f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i, 0), dice(i + ivec2(1, 0), 0), f.x), mix(dice(i + ivec2(0, 1), 0), dice(i + ivec2(1, 1), 0), f.x), f.y); }`;

const FLAKES = 60000; // частиц на весь рисунок: мельче на экране уже не видно, а слабой видеокарте тяжело
const ASHORE = 0.27; // доля времени, за которую волна доходит до дальнего угла. Рядом с котиком она идёт вровень с его собственной

// area и view: рисунок и холст в единицах поля котика [x, y, ширина, высота], clap: откуда идёт волна, far: сколько ей до дальнего угла
const GUST = `#version 300 es
    precision highp float; precision highp int; uniform sampler2D shot; uniform float s, far; uniform vec2 clap; uniform vec4 area, view;${NOISE}
    float reach(vec2 p){ return pow(length(p - clap) / far, 0.65); }
    float leaves(vec2 p){ float torn = cloud(p / 120.) * 0.55 + cloud(p / 44.) * 0.3 + cloud(p / 15.) * 0.15; return ${ASHORE} * clamp(reach(p) * 0.86 + (torn - 0.45) * 0.3 * smoothstep(0., 0.25, reach(p)), 0., 1.); }
    vec2 spot(vec2 p){ return (p - area.xy) / area.zw; }
    vec4 place(vec2 p){ vec2 k = (p - view.xy) / view.zw; return vec4(k.x * 2. - 1., 1. - k.y * 2., 0., 1.); }`;
const WHOLE = [`${GUST}
    out vec2 at; void main(){ at = area.xy + area.zw * vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = place(at); }`, `${GUST}
    in vec2 at; out vec4 o; void main(){
        float left = leaves(at) - s, ring = ${ASHORE} * 0.86 * reach(at) - s; // перед волной рисунок вздрагивает
        vec4 c = texture(shot, spot(at - normalize(at - clap + 0.01) * 15. * smoothstep(0.09, 0.01, ring) * smoothstep(0., 0.012, s)));
        o = vec4(mix(c.rgb, c.rgb * vec3(0.97, 0.93, 0.88), 1. - smoothstep(0., 0.03, left)), c.a) * smoothstep(-0.006, mix(0.09, 0.008, smoothstep(0.2, 0.9, c.a)), left); }`];
const DUST = [`${GUST}
    uniform float grain, scale; uniform int cols; out vec4 tint; out vec3 spin;
    void main(){
        ivec2 q = ivec2(gl_VertexID % cols, gl_VertexID / cols);
        vec2 from = area.xy + (vec2(q) + 0.5 + 0.7 * (vec2(dice(q, 1), dice(q, 2)) - 0.5)) * grain;
        // Открытка больше котика, и целое облако заслонило бы страницу: почти все частицы гаснут сразу за волной, дальше прядями летят немногие
        float flight = pow(dice(q, 3), 1.6) * smoothstep(0.42, 0.85, cloud(from / vec2(150., 60.) + 7.) + 0.12 * dice(q, 13)), born = leaves(from), age = (s - born) / mix(0.1, 1. - ${ASHORE}, flight);
        vec4 c = textureLod(shot, spot(from), 0.); gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.; tint = vec4(0.); spin = vec3(0.);
        if (age <= 0. || age >= 1. || c.a < 0.35) return;
        float go = age * (0.5 + 0.5 * age) * mix(0.6, 2.2, sqrt(flight)), wave = from.y * 0.012 + from.x * 0.005 - s * 8., whirl = 9. * cloud(from / vec2(210., 95.) + vec2(-5. * s, 2.));
        vec2 p = from + (from - clap) / (50. + length(from - clap)) * mix(50., 210., dice(q, 12)) * exp(-length(from - clap) / 330.) * (1. - exp(-age * 10.)) + vec2(mix(420., 1060., pow(dice(q, 4), 1.2)) * mix(1.35, 0.75, clamp(from.x / 900., 0., 1.)) * go, -(50. + 200. * dice(q, 5)) * go);
        p += age * mix(0.4, 1., flight) * (vec2(34. * cos(wave), 52. * sin(wave)) + 92. * vec2(cos(whirl), sin(whirl)) * smoothstep(0., 0.35, age) + 46. * (vec2(dice(q, 6), dice(q, 7)) - 0.5));
        float big = dice(q, 8), r = grain * mix(0.62, 1.05, big) * (big > 0.95 ? 1.6 : 1.) * (mix(1., 0.52, smoothstep(0.1, 0.8, age)) + 0.5 * (1. - smoothstep(0., 0.22, age))), turn = 6.3 * dice(q, 9) + age * 9. * (dice(q, 10) - 0.5);
        spin = vec3(cos(turn), sin(turn), mix(0.55, 1., abs(cos(turn * 1.7 + age * 7.))));
        vec3 own = c.rgb / c.a; own = mix(own, own * vec3(0.86, 0.72, 0.6), 0.8 * smoothstep(0., 0.25, age)); if (dice(q, 11) > 0.95) own = mix(own, vec3(0.93, 0.66, 0.6), smoothstep(0.12, 0.4, age));
        vec2 rim = min(p - view.xy, view.xy + view.zw - p); // у края холста частицы тают, а не обрезаются
        tint = vec4(own, 1.) * (1. - smoothstep(0.55, 1., age)) * mix(1., smoothstep(0., 90., min(rim.x, rim.y)), smoothstep(0., 0.2, age));
        gl_Position = place(p); gl_PointSize = 2. * r * scale;
    }`, `#version 300 es
    precision mediump float; in vec4 tint; in vec3 spin; out vec4 o;
    void main(){ vec2 e = gl_PointCoord * 2. - 1.; e = vec2(e.x * spin.x + e.y * spin.y, (e.y * spin.x - e.x * spin.y) / spin.z); o = tint * (1. - smoothstep(0.45, 1., length(e))); }`];
const NAMES = ["s", "far", "clap", "area", "view", "grain", "scale", "cols"];

/** Холст с частицами или null, если браузер не умеет WebGL2 */
export function createDust() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!gl) return null;
    const shader = (type, src) => { const made = gl.createShader(type); gl.shaderSource(made, src); gl.compileShader(made); return made; };
    const programs = [WHOLE, DUST].map(([vs, fs]) => {
        const made = gl.createProgram();
        gl.attachShader(made, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(made, shader(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(made);
        return { made, at: Object.fromEntries(NAMES.map((name) => [name, gl.getUniformLocation(made, name)])) };
    });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    const dust = {
        canvas,
        /** Берёт рисунок. area и view: где он и холст в единицах поля котика, scale: точек холста в такой единице. false, если видеокарта забрала холст */
        load(picture, { area, view, clap, scale }) {
            if (gl.isContextLost()) return false;
            canvas.width = Math.round(view[2] * scale); canvas.height = Math.round(view[3] * scale);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
            const [x, y, w, h] = area, grain = Math.max(6, Math.sqrt(w * h / FLAKES)), cols = Math.ceil(w / grain);
            const far = Math.hypot(Math.max(clap[0] - x, x + w - clap[0]), Math.max(clap[1] - y, y + h - clap[1]));
            dust.count = cols * Math.ceil(h / grain);
            for (const { made, at } of programs) {
                gl.useProgram(made);
                gl.uniform4f(at.area, ...area); gl.uniform4f(at.view, ...view); gl.uniform2f(at.clap, ...clap);
                gl.uniform1f(at.far, far); gl.uniform1f(at.grain, grain); gl.uniform1f(at.scale, scale); gl.uniform1i(at.cols, cols);
            }
            return true;
        },
        /** Рисунок рассыпается и улетает по ветру. s: ход от 0 до 1 */
        blow(s) {
            gl.clear(gl.COLOR_BUFFER_BIT);
            programs.forEach(({ made, at }, i) => {
                if (!i && s > ASHORE + 0.01) return; // целого уже ничего не осталось
                gl.useProgram(made);
                gl.uniform1f(at.s, s);
                if (i) gl.drawArrays(gl.POINTS, 0, dust.count);
                else gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            });
        },
        /** Между уходами память не держит */
        clear() { canvas.width = canvas.height = 1; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); },
    };
    // Вхолостую: видеокарта собирает программы сейчас, а не посреди первого ухода
    dust.load(canvas, { area: [0, 0, 9, 9], view: [0, 0, 9, 9], clap: [0, 0], scale: 1 });
    dust.blow(0.2);
    dust.clear();
    return dust;
}
