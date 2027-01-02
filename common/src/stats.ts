// Статистика для хозяина Kokoro, команда /stats в боте. Только количества: ни имён, ни рецептов
export interface Stats {
    users: {
        total: number;
        newWeek: number;
        withRecipes: number;
        activeDay: number;
        activeWeek: number;
        activeMonth: number;
        // Сколько человек сейчас с Kokoro Плюс
        plus: number;
    };
    recipes: {
        total: number;
        newWeek: number;
        // Откуда рецепты за месяц, по убыванию
        sourcesMonth: { source: string; count: number }[];
    };
    // Распознавание за неделю
    imports: {
        total: number;
        done: number;
        failed: number;
        // По убыванию. Код из ErrorCode
        errors: { code: string; count: number }[];
        // Запросы к ИИ и токены по моделям
        ai: { model: string; requests: number; tokens: number }[];
    };
}
