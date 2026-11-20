import type { ErrorCode } from "./errors";
import type { ParsedRecipe } from "./recipe";

// Что распознаём: страницу по ссылке или фото
export type ImportKind = "url" | "image";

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

// POST /api/imports
export type CreateImportDto = { url: string } | { base64: string; mimeType: string };
