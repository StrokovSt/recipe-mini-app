import type { User } from "grammy/types";

import { isLanguage, type Language, toLanguage } from "@recipe/common";

import { TEXTS } from "../texts";
import { api, ApiError, toApiUser } from "./api";

// Выбор в аккаунте Kokoro. Помним недолго: язык могут сменить и на сайте
const CHOICE_TTL_MS = 60_000;
// Бэкенд на бесплатном Render просыпается до минуты. Столько молчать нельзя, отвечаем на языке Telegram
const CHOICE_WAIT_MS = 3000;
const choices = new Map<number, { language: Language | null; time: number }>();

export function rememberLanguage(userId: number, language: Language | null) {
    const now = Date.now();
    for (const [id, { time }] of choices) if (now - time > CHOICE_TTL_MS) choices.delete(id);
    choices.set(userId, { language, time: now });
}

const getTelegramLanguage = ({ language_code }: User) => toLanguage(language_code);

// Язык ответа: выбранный в боте или на сайте, иначе язык Telegram
export async function getLanguage(from: User): Promise<Language> {
    const known = choices.get(from.id);
    if (known && Date.now() - known.time < CHOICE_TTL_MS) return known.language ?? getTelegramLanguage(from);

    try {
        const { language } = await api.getMe(toApiUser(from), AbortSignal.timeout(CHOICE_WAIT_MS));
        const choice = isLanguage(language) ? language : null;
        rememberLanguage(from.id, choice);
        return choice ?? getTelegramLanguage(from);
    }
    catch (error) {
        if (error instanceof ApiError) console.warn("Не удалось узнать язык:", error.message);
        return known?.language ?? getTelegramLanguage(from);
    }
}

export const getTexts = (language: Language) => TEXTS[language];

export const errorText = (language: Language, code: string | null | undefined) => {
    const errors = TEXTS[language].errors;
    return (code && errors[code as keyof typeof errors]) || errors.default;
};
