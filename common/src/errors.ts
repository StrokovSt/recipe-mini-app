export const ErrorCode = {
    PARSE_FAILED: "PARSE_FAILED",
    RECIPE_NOT_FOUND: "RECIPE_NOT_FOUND",
    INVALID_URL: "INVALID_URL",
    AI_UNAVAILABLE: "AI_UNAVAILABLE",
    AI_QUOTA_EXCEEDED: "AI_QUOTA_EXCEEDED",
    VALIDATION_ERROR: "VALIDATION_ERROR",
    AI_DISABLED: "AI_DISABLED",
    // Страница по ссылке не открылась
    SOURCE_UNAVAILABLE: "SOURCE_UNAVAILABLE",
    // Видео слишком длинное для распознавания, а в тексте рецепта нет
    VIDEO_TOO_LONG: "VIDEO_TOO_LONG",
    // Сервер перезапустился, пока шло распознавание
    IMPORT_INTERRUPTED: "IMPORT_INTERRUPTED",
    // Сработал лимит запросов за 15 минут
    TOO_MANY_REQUESTS: "TOO_MANY_REQUESTS",
    // Закончились распознавания на сутки
    IMPORT_LIMIT_REACHED: "IMPORT_LIMIT_REACHED",
    // Закончились распознавания бесплатного плана на месяц
    IMPORT_MONTH_LIMIT: "IMPORT_MONTH_LIMIT",
    // Несколько раз подряд прислали то, где рецепта нет: распознавание на паузе
    IMPORT_PAUSED: "IMPORT_PAUSED",
    INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export interface AppError {
    code: ErrorCode;
    message: string;
}

export function createError(code: ErrorCode, message: string): AppError {
    return { code, message };
}