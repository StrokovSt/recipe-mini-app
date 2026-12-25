import type { ErrorCode } from "./errors";
import type { Language } from "./languages";
import type { ParsedRecipe } from "./recipe";

// Что распознаём: страницу по ссылке, фото или текст (пост из Telegram)
export type ImportKind = "url" | "image" | "text";

export type ImportStatus = "pending" | "done" | "failed";

// Элемент списка GET /api/imports, без распознанного рецепта
export interface RecipeImportSummary {
    id: string;
    kind: ImportKind;
    // Пусто для фото
    sourceUrl: string;
    status: ImportStatus;
    // Причина, если status = "failed"
    errorCode: ErrorCode | null;
    createdAt: string;
    finishedAt: string | null;
}

// GET /api/imports/:id. result есть, когда status = "done"
export interface RecipeImport extends RecipeImportSummary {
    result: ParsedRecipe | null;
}

interface ImportImage {
    base64: string;
    mimeType: string;
}

// POST /api/imports. Текст — пост целиком; sourceUrl — ссылка на пост, image — фото к нему, станет обложкой,
// videoFileId — ролик, присланный боту: по этому номеру бэкенд сам скачает его из Telegram
export type CreateImportDto =
    | { url: string }
    | ImportImage
    | { text: string; sourceUrl?: string; image?: ImportImage; videoFileId?: string };

// Сообщение бота о готовом рецепте. Бот передаёт его в POST /api/imports/:id/draft,
// чтобы после сохранения рецепта бэкенд убрал из него кнопку на черновик
export interface BotMessage {
    chatId: number;
    messageId: number;
    lang: Language;
}

// POST /api/imports/:id/draft. claimed — черновик создал этот запрос; draftId есть, если черновик уже создан
export interface ImportDraftResponse {
    claimed: boolean;
    draftId: string | null;
}
