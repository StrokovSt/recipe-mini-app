import type { MonthlyImports, Subscription } from "./subscription";

export type Plan = "FREE" | "PRO";

export type Theme = "light" | "dark";

// Настройки интерфейса. null — пользователь не выбирал, устройство определяет само
export interface UserSettings {
    language: string | null;
    // Язык новых рецептов, базовых разделов и тегов. null — как в интерфейсе
    recipeLanguage: string | null;
    theme: Theme | null;
    animations: boolean | null;
}

// Способы входа в аккаунт
export type AuthProvider = "telegram" | "google";

// GET /api/me
export interface User extends UserSettings {
    id: string;
    // Имя и фото из Google или Телеграма. Пустое имя — не указано
    name: string;
    image: string | null;
    providers: AuthProvider[];
    // PRO: действует Kokoro Плюс
    plan: Plan;
    // null, когда подписки нет или Плюс подарен
    subscription: Subscription | null;
    // null, когда месячного лимита нет: у человека Плюс или оплата на сервере ещё не подключена
    monthlyImports: MonthlyImports | null;
    recipeCount: number;
    aiEnabled: boolean;
}

// GET /api/me/telegram-merge: сколько всего перенесётся из аккаунта Telegram
export interface AccountMergeOffer {
    recipes: number;
    drafts: number;
}

// PATCH /api/me: меняются только настройки
export type UpdateUserSettingsDto = Partial<UserSettings>;
