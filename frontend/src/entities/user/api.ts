import type { AccountMergeOffer, AuthProvider, UpdateUserSettingsDto, User } from "@recipe/common";

import { api } from "@/shared/api";

export const userApi = {
    getMe: async (): Promise<User> => {
        return api.get<User>("/api/me");
    },

    // Отвязать способ входа: ответ — профиль с оставшимися способами
    unlinkProvider: async (provider: AuthProvider): Promise<User> => {
        return api.delete<User>(`/api/me/providers/${provider}`);
    },

    // Через что можно войти на сайте: Telegram включают на сервере
    getProviders: async (): Promise<AuthProvider[]> => {
        return api.get<AuthProvider[]>("/api/providers");
    },

    // У привязываемого Telegram уже есть свой аккаунт: что из него перенесётся. null — объединять нечего
    getMergeOffer: async (): Promise<AccountMergeOffer | null> => {
        return api.get<AccountMergeOffer | null>("/api/me/telegram-merge");
    },

    mergeTelegram: async (): Promise<User> => {
        return api.post<User>("/api/me/telegram-merge", {});
    },

    updateSettings: async (settings: UpdateUserSettingsDto): Promise<User> => {
        return api.patch<User>("/api/me", settings);
    },
};
