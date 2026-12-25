import type { CreateDraftDto, Draft, DraftSummary, RecipeCopyResponse, UpdateDraftDto } from "@recipe/common";

import { api } from "@/shared/api";

// Приложение сворачивают или закрывают: последние правки всё равно должны дойти
const lastChance = () => ({ keepalive: document.visibilityState === "hidden" });

export const draftApi = {
    getAll: async (): Promise<DraftSummary[]> => {
        return api.get<DraftSummary[]>("/api/drafts");
    },

    getById: async <T>(id: string): Promise<Draft<T>> => {
        return api.get<Draft<T>>(`/api/drafts/${id}`);
    },

    create: async <T>(dto: CreateDraftDto<T>): Promise<Draft<T>> => {
        return api.post<Draft<T>>("/api/drafts", dto, lastChance());
    },

    // Уже сохранённый рецепт с этой ссылкой или копия рецепта, которым поделились. 404 — ссылку нужно распознавать
    openLink: async (url: string): Promise<RecipeCopyResponse> => {
        return api.post<RecipeCopyResponse>("/api/drafts/copy", { url });
    },

    update: async <T>(id: string, dto: UpdateDraftDto<T>): Promise<DraftSummary> => {
        return api.patch<DraftSummary>(`/api/drafts/${id}`, dto, lastChance());
    },

    delete: async (id: string): Promise<void> => {
        await api.delete(`/api/drafts/${id}`);
    },
};
