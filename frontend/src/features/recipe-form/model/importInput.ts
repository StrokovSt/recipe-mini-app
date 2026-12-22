import { IMPORT_LIMITS } from "@recipe/common";

// Что человек вставил в поле: ссылку или текст рецепта
export type ImportInput = { url: string } | { text: string; sourceUrl?: string };

const LINK = /https?:\/\/[^\s<>"«»]+/gi;
// Адрес без https://: «eda.ru/recepty/syrniki»
const BARE_LINK = /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.\p{L}{2,}([/?#]\S*)?$/u;

const isSite = (url: string) => {
    try {
        return new URL(url).hostname.includes(".");
    }
    catch {
        return false;
    }
};

// Короткая подпись рядом со ссылкой — всё равно ссылка: так «Поделиться» отдаёт название страницы с адресом.
// Длинный текст со ссылкой — рецепт, а ссылка его источник. Бот различает их так же
export function parseImportInput(value: string): ImportInput | null {
    const text = value.trim();
    if (!text) return null;
    if (BARE_LINK.test(text)) return { url: `https://${text}` };

    // Знаки после адреса относятся к фразе, а не к ссылке
    const url = text.match(LINK)?.map(link => link.replace(/[.,;:!?)\]]+$/, "")).find(isSite);
    if (!url) return { text };

    const rest = text.replace(LINK, "").trim();
    return rest.length < IMPORT_LIMITS.textNearLink ? { url } : { text, sourceUrl: url };
}
