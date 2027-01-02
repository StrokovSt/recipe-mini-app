// Шрифты грузятся, только когда текст ими уже нарисован, и при подмене текст перескакивает. Поэтому загружаем их до первого экрана.
// Каждый алфавит лежит в своём файле, остальные символы браузер запросит по мере необходимости.
const FONTS = ["Literata Variable", "Noto Sans Variable", "Noto Serif Variable"];

// Цифры, пробелы и знаки препинания лежат вместе с латиницей, поэтому она нужна при любом языке
const LATIN = "Aa";
const ALPHABETS: Record<string, string> = { ru: "Аа", uk: "Аа", tr: "ğ" };

// Медленная сеть не держит заставку дольше этого: дальше шрифты догрузятся сами
const MAX_WAIT_MS = 5000;

const load = (sample: string) => Promise.all(FONTS.map((font) => document.fonts.load(`1em "${font}"`, sample)));

// languageReady — язык интерфейса определён. Латиницу качаем, не дожидаясь его
export function loadFonts(languageReady: Promise<unknown>): Promise<unknown> {
    const alphabet = languageReady.then(() => {
        const sample = ALPHABETS[document.documentElement.lang];
        return sample ? load(sample) : undefined;
    });
    const fonts = Promise.all([load(LATIN), alphabet]).catch(() => undefined);
    const timeout = new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS));

    return Promise.race([fonts, timeout]);
}
