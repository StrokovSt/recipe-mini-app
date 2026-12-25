import type { AppError } from "@recipe/common";

import { detectLanguage } from "@/shared/lib/i18n";
import { getTelegram } from "@/shared/lib/telegram";

// Ответ с ошибкой: код ответа всегда, code и текст — если бэкенд их прислал
export class ApiError extends Error {
    code?: string;
    status: number;

    constructor(status: number, appError?: AppError) {
        // Без текста от бэкенда — тот же текст, что был у axios
        super(appError?.message ?? `Request failed with status code ${status}`);
        this.code = appError?.code;
        this.status = status;
    }
}

// Предел браузера 64 КБ на все такие запросы сразу, берём с запасом
const MAX_KEEPALIVE_BYTES = 60 * 1024;

type QueryParams = Record<string, string | undefined>;

const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

// Параметры без значения в адрес не попадают
const buildUrl = (path: string, params: QueryParams = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) query.append(key, value);
    });

    const search = query.toString();
    return API_URL + path + (search ? `?${search}` : "");
};

// Кто делает запрос: в Телеграме бэкенд проверяет его по initData
const getAuthHeaders = (): Record<string, string> => {
    const telegram = getTelegram();
    const headers: Record<string, string> = {};
    if (telegram?.initData) headers["x-init-data"] = telegram.initData;
    // Язык интерфейса, а не браузера: пока человек не выбрал язык, на нём создаются рецепты, базовые разделы и теги.
    // Определяем сами, а не берём из i18next: первые запросы уходят раньше, чем загрузятся словари
    headers["Accept-Language"] = detectLanguage();

    return headers;
};

const isAppError = (data: unknown): data is AppError =>
    typeof data === "object" && data !== null && "code" in data;

// Тело ответа: JSON, пустой ответ — undefined, не JSON — как есть
const parseBody = (text: string): unknown => {
    if (!text) return undefined;
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
};

interface RequestOptions {
    // Браузер доведёт запрос до конца, даже если страницу закроют. Слишком большой запрос уйдёт как обычный
    keepalive?: boolean;
}

async function request<T>(method: string, path: string, body?: unknown, params?: QueryParams, options: RequestOptions = {}): Promise<T> {
    const headers = getAuthHeaders();
    if (body !== undefined) headers["Content-Type"] = "application/json";

    const payload = body === undefined ? undefined : JSON.stringify(body);
    const keepalive = options.keepalive && new Blob([payload ?? ""]).size <= MAX_KEEPALIVE_BYTES;

    let response: Response;
    try {
        response = await fetch(buildUrl(path, params), {
            method,
            headers,
            body: payload,
            ...(keepalive && { keepalive }),
        });
    } catch {
        // Нет сети или бэкенд недоступен. Текст как у axios: в разных браузерах fetch пишет по-разному
        throw new Error("Network Error");
    }

    const data = parseBody(await response.text());
    if (!response.ok) throw new ApiError(response.status, isAppError(data) ? data : undefined);

    return data as T;
}

export const api = {
    get: <T>(path: string, params?: QueryParams) => request<T>("GET", path, undefined, params),
    post: <T>(path: string, body: unknown, options?: RequestOptions) => request<T>("POST", path, body, undefined, options),
    patch: <T>(path: string, body: unknown, options?: RequestOptions) => request<T>("PATCH", path, body, undefined, options),
    delete: <T = void>(path: string) => request<T>("DELETE", path),
};
