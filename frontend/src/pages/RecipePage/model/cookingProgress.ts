import { storage } from "@/shared/lib/storage";

// Что отметили в рецепте, пока готовят: ингредиенты, шаги и порции
export interface CookingProgress {
    ingredients: string[];
    steps: string[];
    servings: number | null;
}

type Saved = Record<string, CookingProgress & { savedAt: number }>;

// Ключ удаляется и при выходе из аккаунта (features/auth)
const STORAGE_KEY = "cookingProgress";
// Готовят обычно за один подход, а через сутки отметки уже мешают готовить рецепт заново
const LIFETIME_MS = 24 * 60 * 60 * 1000;

function readFresh(): Saved {
    try {
        const saved = JSON.parse(storage.get(STORAGE_KEY) ?? "{}") as Saved;
        return Object.fromEntries(Object.entries(saved).filter(([, { savedAt }]) => Date.now() - savedAt < LIFETIME_MS));
    } catch {
        // Запись испорчена: начинаем без отметок
        return {};
    }
}

export const getCookingProgress = (recipeId: string): CookingProgress | undefined => readFresh()[recipeId];

export function saveCookingProgress(recipeId: string, progress: CookingProgress) {
    const { [recipeId]: _previous, ...saved } = readFresh();
    const isEmpty = progress.ingredients.length === 0 && progress.steps.length === 0 && progress.servings === null;

    if (!isEmpty) saved[recipeId] = { ...progress, savedAt: Date.now() };
    if (Object.keys(saved).length > 0) storage.set(STORAGE_KEY, JSON.stringify(saved));
    else storage.remove(STORAGE_KEY);
}
