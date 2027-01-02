import { useEffect, useState } from "react";

import { getCookingProgress, saveCookingProgress } from "./cookingProgress";

interface State {
    recipeId: string;
    ingredients: Set<string>;
    steps: Set<string>;
    // null — как в рецепте
    servings: number | null;
}

const load = (recipeId: string): State => {
    const saved = getCookingProgress(recipeId);
    return { recipeId, ingredients: new Set(saved?.ingredients), steps: new Set(saved?.steps), servings: saved?.servings ?? null };
};

// Переключает элемент в наборе отмеченных (вычеркнутых)
const toggle = (set: Set<string>, item: string) => {
    const next = new Set(set);
    if (next.has(item)) next.delete(item);
    else next.add(item);
    return next;
};

// Место вместе с текстом: если рецепт изменили, отметка не перейдёт на чужую строку
const getKey = (text: string, ...place: number[]) => `${place.join("-")} ${text}`;

// Отметки и порции, пока готовят: общие у страницы рецепта и режима чтения.
// Помним их сутки: из рецепта выходят в другое приложение или в соседний рецепт и возвращаются
export function useCookingProgress(recipeId: string, baseServings: number) {
    const [state, setState] = useState(() => load(recipeId));
    // На планшете рецепты сменяются на одной и той же странице
    if (state.recipeId !== recipeId) setState(load(recipeId));

    useEffect(() => {
        saveCookingProgress(state.recipeId, {
            ingredients: [...state.ingredients],
            steps: [...state.steps],
            servings: state.servings,
        });
    }, [state]);

    const servings = state.servings ?? baseServings;

    return {
        servings,
        ratio: servings / baseServings,
        setServings: (next: number) => setState((prev) => ({ ...prev, servings: next === baseServings ? null : next })),
        getIngredient: (name: string, groupIndex: number, index: number) => {
            const key = getKey(name, groupIndex, index);
            return {
                checked: state.ingredients.has(key),
                onChange: () => setState((prev) => ({ ...prev, ingredients: toggle(prev.ingredients, key) })),
            };
        },
        getStep: (text: string, index: number) => {
            const key = getKey(text, index);
            return {
                isDone: state.steps.has(key),
                onToggle: () => setState((prev) => ({ ...prev, steps: toggle(prev.steps, key) })),
            };
        },
    };
}

export type RecipeProgress = ReturnType<typeof useCookingProgress>;
