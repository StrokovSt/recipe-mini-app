import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { DraftSummary } from "@recipe/common";

import { draftApi } from "./api";
import { flushPendingSave } from "./pendingSaves";

export const DRAFT_KEYS = {
    all: ["drafts"] as const,
    lists: () => [...DRAFT_KEYS.all, "list"] as const,
    detail: (id: string) => [...DRAFT_KEYS.all, "detail", id] as const,
};

export function useDrafts() {
    return useQuery({
        queryKey: DRAFT_KEYS.lists(),
        queryFn: draftApi.getAll,
    });
}

// Черновик меняется автосохранением, поэтому в кэше его не держим: при открытии всегда свежий
export function useDraft<T>(id: string | undefined) {
    return useQuery({
        queryKey: DRAFT_KEYS.detail(id ?? ""),
        queryFn: async () => {
            await flushPendingSave(id!);
            return draftApi.getById<T>(id!);
        },
        enabled: !!id,
        gcTime: 0,
        retry: false,
    });
}

// Повтор безопасен: сервер вернёт ту же копию. В кэше не держим: копию могли сохранить или удалить
export function useSharedRecipeCopy(url: string) {
    const queryClient = useQueryClient();

    return useQuery({
        queryKey: [...DRAFT_KEYS.all, "copy", url],
        queryFn: async () => {
            const copy = await draftApi.copyShared(url);
            void queryClient.invalidateQueries({ queryKey: DRAFT_KEYS.lists() });
            return copy;
        },
        staleTime: 0,
        gcTime: 0,
        retry: false,
    });
}

export function useDeleteDraft() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: string) => draftApi.delete(id),
        onSuccess: (_, id) => {
            // Убираем из списка сами: он верный сразу, без ожидания второго запроса
            queryClient.setQueryData<DraftSummary[]>(DRAFT_KEYS.lists(), (drafts) => drafts?.filter((draft) => draft.id !== id));
            queryClient.invalidateQueries({ queryKey: DRAFT_KEYS.lists() });
        },
    });
}
