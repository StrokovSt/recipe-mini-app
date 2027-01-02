import type { CheckoutConfig } from "@recipe/common";

import { api } from "@/shared/api";

export const subscriptionApi = {
    getCheckout: async (): Promise<CheckoutConfig> => api.get<CheckoutConfig>("/api/subscription/checkout"),

    // Временная ссылка на страницу Paddle: карта, чеки, отмена
    getPortal: async (): Promise<{ url: string }> => api.post<{ url: string }>("/api/subscription/portal", {}),
};
