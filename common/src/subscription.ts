export type SubscriptionPeriod = "month" | "year";

// Kokoro Плюс, в долларах. Те же цены заведены в Paddle: там деньги, здесь только подписи
export const PLUS_PRICES: Record<SubscriptionPeriod, number> = { month: 2.99, year: 19.99 };

// Действующая подписка человека
export interface Subscription {
    period: SubscriptionPeriod;
    // Когда спишется следующая оплата. Отменённая подписка в этот день закончится
    periodEnd: string;
    isCancelled: boolean;
    // Последняя оплата не прошла, Paddle попробует ещё раз
    isPastDue: boolean;
}

// Распознавания бесплатного плана в этом месяце
export interface MonthlyImports {
    used: number;
    limit: number;
    // Когда счёт начнётся заново
    renewsAt: string;
}

// GET /api/subscription/checkout: чем открыть окно оплаты Paddle. Это открытые данные, секретов тут нет
export interface CheckoutConfig {
    token: string;
    prices: Record<SubscriptionPeriod, string>;
    userId: string;
}
