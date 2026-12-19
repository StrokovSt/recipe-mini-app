import type { CreateImportDto, ImportDraftResponse, RecipeImport, RecipeImportSummary } from "@recipe/common";

import { api } from "@/shared/api";

// Сколько секунд сервер держит запрос, пока рецепт распознаётся (больше 25 не даёт хостинг)
export const IMPORT_WAIT_SECONDS = 25;

// Распознавание в фоне: сервер хранит результат, пока приложение его не заберёт (claim)
export const importApi = {
    getAll: async (): Promise<RecipeImportSummary[]> => {
        return api.get<RecipeImportSummary[]>("/api/imports");
    },

    // wait — сколько секунд ждать конца распознавания: опрашивать сервер каждую секунду не нужно
    get: async (id: string, wait = 0): Promise<RecipeImport> => {
        return api.get<RecipeImport>(`/api/imports/${id}`, wait > 0 ? { wait: String(wait) } : undefined);
    },

    create: async (dto: CreateImportDto): Promise<RecipeImportSummary> => {
        return api.post<RecipeImportSummary>("/api/imports", dto);
    },

    // Готовый рецепт → черновик на сервере. claimed: true — черновик создали мы, а не другая вкладка, устройство или бот
    toDraft: async (id: string): Promise<ImportDraftResponse> => {
        return api.post<ImportDraftResponse>(`/api/imports/${id}/draft`, undefined);
    },

    // Закрыть импорт с ошибкой. claimed: true — закрыли мы, а не другая вкладка или устройство
    claim: async (id: string): Promise<{ claimed: boolean }> => {
        const response = await api.post<{ claimed?: boolean }>(`/api/imports/${id}/claim`, undefined);
        return { claimed: response?.claimed !== false };
    },
};
