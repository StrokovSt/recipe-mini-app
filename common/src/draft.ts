import type { ImportKind } from "./import";
import type { RecipeSource } from "./recipe";

// Откуда начат черновик: распознан ИИ или заполняется вручную
export type DraftOrigin = "ai" | "manual";

// Элемент списка GET /api/drafts, без данных формы
export interface DraftSummary {
    id: string;
    title: string;
    origin: DraftOrigin;
    source: RecipeSource;
    // Список отличает фото от ссылки без передачи всей формы. У старых черновиков источник может быть неизвестен.
    importKind?: ImportKind | null;
    // Только в списке. По одному баллу за название, ингредиенты и приготовление.
    filledSections?: number;
    createdAt: string;
    updatedAt: string;
}

// GET /api/drafts/:id. data — значения формы, бэкенд хранит их как есть
export interface Draft<T = unknown> extends DraftSummary {
    data: T;
}

// POST /api/drafts
export interface CreateDraftDto<T = unknown> {
    // Придуман приложением, чтобы повтор запроса не создал второй черновик. Без него id выберет сервер
    id?: string;
    title: string;
    origin: DraftOrigin;
    source?: RecipeSource;
    data: T;
}

// POST /api/drafts/copy { url }: рецепт, который можно открыть по ссылке без распознавания.
// recipeId — он уже в коллекции, draftId — копия рецепта, которым поделились страницей Telegraph
export type RecipeCopyResponse = { title: string } & ({ draftId: string } | { recipeId: string });

// PATCH /api/drafts/:id
export type UpdateDraftDto<T = unknown> = Partial<Pick<CreateDraftDto<T>, "title" | "data">>;
