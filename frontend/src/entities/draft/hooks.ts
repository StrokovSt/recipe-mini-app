import { type QueryClient, QueryObserver, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { DraftSummary } from "@recipe/common";

import { draftApi } from "./api";
import { flushPendingSave } from "./pendingSaves";

export const DRAFT_KEYS = {
    all: ["drafts"] as const,
    lists: () => [...DRAFT_KEYS.all, "list"] as const,
    detail: (id: string) => [...DRAFT_KEYS.all, "detail", id] as const,
};

const HOLD_MS = 2000;

export const draftsQuery = {
    queryKey: DRAFT_KEYS.lists(),
    queryFn: draftApi.getAll,
};

export function useDrafts() {
    return useQuery(draftsQuery);
}

// Черновик меняется автосохранением, поэтому в кэше его не держим: при открытии всегда свежий
const getDraftQuery = <T>(id: string) => ({
    queryKey: DRAFT_KEYS.detail(id),
    queryFn: async () => {
        await flushPendingSave(id);
        return draftApi.getById<T>(id);
    },
    gcTime: 0,
    retry: false,
});

export function useDraft<T>(id: string | undefined) {
    return useQuery({ ...getDraftQuery<T>(id ?? ""), enabled: !!id });
}

// Загружает черновик до перехода к нему и держит, пока страница его не подхватит. Не вышло — она загрузит сама
export function holdDraft(queryClient: QueryClient, id: string): Promise<void> {
    return new Promise((resolve) => {
        const release = new QueryObserver(queryClient, getDraftQuery(id)).subscribe(({ isPending }) => {
            if (isPending) return;
            resolve();
            setTimeout(() => release(), HOLD_MS);
        });
    });
}

// Повтор безопасен: сервер вернёт ту же копию. В кэше не держим: копию могли сохранить или удалить
export function useRecipeLink(url: string) {
    const queryClient = useQueryClient();

    return useQuery({
        queryKey: [...DRAFT_KEYS.all, "copy", url],
        queryFn: async () => {
            const copy = await draftApi.openLink(url);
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
