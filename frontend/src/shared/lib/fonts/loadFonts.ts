// Шрифты грузятся, только когда текст ими уже нарисован, и при подмене текст перескакивает.
// Загружаем заранее только алфавит интерфейса. Другие символы браузер запросит по мере необходимости.
const FONTS = ["Literata Variable", "Noto Sans Variable", "Noto Serif Variable"];

// Медленная сеть не держит заставку дольше этого: дальше шрифты догрузятся сами
const MAX_WAIT_MS = 1000;

export function loadFonts(): Promise<unknown> {
    const sample = ["ru", "uk"].includes(document.documentElement.lang) ? "Аа" : "Aa";
    const fonts = Promise.all(FONTS.map((font) => document.fonts.load(`1em "${font}"`, sample))).catch(() => undefined);
    const timeout = new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS));

    return Promise.race([fonts, timeout]);
}
