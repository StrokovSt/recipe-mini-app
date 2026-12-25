import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { userApi } from "./api";

export const USER_KEYS = {
    me: ["me"] as const,
    providers: ["providers"] as const,
    mergeOffer: ["telegram-merge"] as const,
};

export const meQuery = {
    queryKey: USER_KEYS.me,
    queryFn: userApi.getMe,
};

// fresh — перезапросить при открытии экрана: число рецептов меняется при добавлении и удалении
export function useMe({ fresh = false }: { fresh?: boolean } = {}) {
    return useQuery({
        ...meQuery,
        // Если запрос на старте уже завершился ошибкой, AuthGate должен сразу увидеть её.
        retryOnMount: fresh,
        ...(fresh && { staleTime: 0 }),
    });
}

export function useUpdateSettings() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: userApi.updateSettings,
        onSuccess: (user, settings) => {
            queryClient.setQueryData(USER_KEYS.me, user);
            // Базовые разделы и теги переименованы, а их названия есть и в рецептах
            if ("language" in settings || "recipeLanguage" in settings) {
                void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== USER_KEYS.me[0] });
            }
        },
    });
}

export function useUnlinkProvider() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: userApi.unlinkProvider,
        onSuccess: (user) => {
            queryClient.setQueryData(USER_KEYS.me, user);
        },
    });
}

// Включён ли вход через Telegram на сайте. Пока неизвестно или сервер не ответил — считаем, что нет
export function useTelegramLogin({ enabled = true }: { enabled?: boolean } = {}) {
    const { data } = useQuery({ queryKey: USER_KEYS.providers, queryFn: userApi.getProviders, staleTime: Infinity, enabled });
    return data?.includes("telegram") ?? false;
}

export function useMergeOffer({ enabled }: { enabled: boolean }) {
    return useQuery({ queryKey: USER_KEYS.mergeOffer, queryFn: userApi.getMergeOffer, enabled, staleTime: 0, gcTime: 0 });
}

export function useMergeTelegram() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: userApi.mergeTelegram,
        onSuccess: async (user) => {
            queryClient.setQueryData(USER_KEYS.me, user);
            // Прибавились рецепты, черновики, разделы и теги: всё загруженное раньше устарело
            await queryClient.invalidateQueries();
        },
    });
}
