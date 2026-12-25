import type { User as TelegramUser } from "grammy/types";

import type {
    BotMessage, CreateImportDto, ImportDraftResponse, Language, Recipe, RecipeCopyResponse, RecipeImport, RecipeImportSummary, Stats, User,
} from "@recipe/common";

import { config } from "./config";

// Бэкенд ответил ошибкой: статус и код из ErrorCode, если он есть
export class ApiError extends Error {
    constructor(readonly status: number, readonly code?: string) {
        super(`API ${status}${code ? ` ${code}` : ""}`);
    }
}

// От чьего имени запрос: Telegram id и язык Telegram. На этом языке распознаётся рецепт,
// если в настройках Kokoro язык не выбран
export interface ApiUser {
    id: number;
    language?: string;
}

export const toApiUser = ({ id, language_code }: TelegramUser): ApiUser => ({ id, language: language_code });

// Бэкенд верит x-user-id только вместе с секретом бота
async function request<T>(path: string, user: ApiUser, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${config.apiUrl}${path}`, {
        ...init,
        headers: {
            "Content-Type": "application/json",
            "x-bot-secret": config.botSecret,
            "x-user-id": String(user.id),
            ...(user.language ? { "Accept-Language": user.language } : {}),
        },
    });

    if (!response.ok) {
        const body = await response.json().catch(() => null) as { code?: string } | null;
        throw new ApiError(response.status, body?.code);
    }

    return response.json() as Promise<T>;
}

export const api = {
    getMe: (user: ApiUser, signal?: AbortSignal) => request<User>("/api/me", user, { signal }),

    // Язык хранится в аккаунте, поэтому сайт и мини-апп откроются на нём же
    setLanguage: (user: ApiUser, language: Language) =>
        request<User>("/api/me", user, { method: "PATCH", body: JSON.stringify({ language }) }),

    // Рецепт, который по этой ссылке уже сохранили, или копия рецепта со страницы Telegraph.
    // Остальные ссылки нужно распознавать: бэкенд отвечает 404
    openLink: (user: ApiUser, url: string) =>
        request<RecipeCopyResponse>("/api/drafts/copy", user, { method: "POST", body: JSON.stringify({ url }) }),

    createImport: (user: ApiUser, dto: CreateImportDto) =>
        request<RecipeImportSummary>("/api/imports", user, { method: "POST", body: JSON.stringify(dto) }),

    // Сервер держит запрос до wait секунд, пока рецепт распознаётся
    getImport: (user: ApiUser, id: string, wait: number) =>
        request<RecipeImport>(`/api/imports/${id}?wait=${wait}`, user),

    // Готовый рецепт → черновик. Если его уже забрало приложение, приходит тот же draftId.
    // message — наше сообщение с кнопкой: бэкенд изменит его, когда рецепт сохранят
    importToDraft: (user: ApiUser, id: string, message: BotMessage) =>
        request<ImportDraftResponse>(`/api/imports/${id}/draft`, user, { method: "POST", body: JSON.stringify({ message }) }),

    // Ошибку человек увидел в чате: в приложении она больше не нужна
    dismissImport: (user: ApiUser, id: string) =>
        request<{ claimed: boolean }>(`/api/imports/${id}/claim`, user, { method: "POST" }),

    getRecipes: (user: ApiUser) => request<Recipe[]>("/api/recipes", user),

    getRecipe: (user: ApiUser, id: string) => request<Recipe>(`/api/recipes/${id}`, user),

    // Остальным, кроме хозяина, бэкенд отвечает 404
    getStats: (user: ApiUser) => request<Stats>("/api/stats", user),

    // Публичная страница Telegraph. Создаётся при первом запросе, дальше приходит та же ссылка
    shareRecipe: (user: ApiUser, id: string) =>
        request<{ telegraphUrl: string }>(`/api/recipes/${id}/share`, user, { method: "POST" }),
};
