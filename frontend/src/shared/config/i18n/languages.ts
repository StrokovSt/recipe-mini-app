import type { Language } from "@recipe/common";

// Список общий с ботом: язык, выбранный в боте, должен быть и на сайте
export type { Language } from "@recipe/common";
export { LANGUAGES } from "@recipe/common";

// Если ни сохранённый выбор, ни Телеграм, ни браузер не дали поддерживаемый язык
export const FALLBACK_LANGUAGE: Language = "en";
