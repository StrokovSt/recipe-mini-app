import type { Ingredient, UnitCode } from "@recipe/common";

// Язык подписей для Telegraph и бота: русский или английский. Подписи для приложения на всех языках
// лежат в словарях фронта (namespace units)
export type LabelLanguage = "ru" | "en";

// Язык пользователя → язык подписей: русский только для русского, остальным — английский
export const toLabelLanguage = (language: string): LabelLanguage => (language === "ru" ? "ru" : "en");

// Короткие подписи единиц
const UNIT_LABELS: Record<LabelLanguage, Record<UnitCode, string>> = {
    ru: {
        g: "г",
        kg: "кг",
        oz: "унц.",
        lb: "фунт.",
        ml: "мл",
        l: "л",
        tsp: "ч. л.",
        tbsp: "ст. л.",
        glass: "стак.",
        cup_us: "чаш.",
        pcs: "шт.",
        clove: "зуб.",
        slice: "лом.",
        bunch: "пуч.",
        sprig: "вет.",
        can: "бан.",
        pack: "уп.",
        pinch: "щеп.",
        handful: "горсть",
        to_taste: "по вкусу",
    },
    en: {
        g: "g",
        kg: "kg",
        oz: "oz",
        lb: "lb",
        ml: "ml",
        l: "l",
        tsp: "tsp",
        tbsp: "tbsp",
        glass: "glass",
        cup_us: "cup",
        pcs: "pcs",
        clove: "clove",
        slice: "slice",
        bunch: "bunch",
        sprig: "sprig",
        can: "can",
        pack: "pack",
        pinch: "pinch",
        handful: "handful",
        to_taste: "to taste",
    },
};

// «Мука — 200 г», «Соль — по вкусу», «Яйца — 2», «Сахар — ~50 г» (количество оценил ИИ).
// По-русски дробная часть через запятую: «0,5 л»
export function formatIngredient({ name, amount, unit, approx }: Ingredient, language: LabelLanguage = "ru") {
    const digits = amount !== null ? (language === "ru" ? String(amount).replace(".", ",") : String(amount)) : null;
    const number = digits && approx ? `~${digits}` : digits;
    const quantity = [number, unit ? UNIT_LABELS[language][unit] : null].filter(Boolean).join(" ");

    return quantity ? `${name} — ${quantity}` : name;
}
