export const enum Plan {
    FREE = "FREE",
    PRO = "PRO",
}

export const PLAN_LIMITS = {
    [Plan.FREE]: {
        recipes: 50,
        mediaPerRecipe: 3,
    },
    [Plan.PRO]: {
        recipes: Infinity,
        mediaPerRecipe: 20,
    },
} as const;

// Распознаваний на человека за сутки: каждое стоит денег, а лимит запросов за 15 минут пропускал бы почти тысячу
export const IMPORTS_PER_DAY = 30;
