import { type Ingredient, UNITS } from "@recipe/common";

import { generateJson } from "../api/gemeni";
import { type Contains, type Food, FOODS } from "../config/foods";
import { weightsPrompt, weightsSchema } from "../prompts/recipe";
import { formatIngredient } from "../utils/formatIngredient";

export interface Nutrition {
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
}

// Весь рецепт: сколько в нём КБЖУ, сколько он весит и что в него входит
interface WeighedDish {
    total: Nutrition;
    grams: number;
    contains: Contains[];
    // Номера ингредиентов, про которые ИИ не ответил или ответил негодно. Они есть — сумма неполная и обманула бы
    missing: number[];
}

// Ответ ИИ по одному ингредиенту. food — ключ из FOODS, а если там продукта нет — КБЖУ на 100 г
interface RawWeight {
    index?: unknown;
    food?: unknown;
    grams?: unknown;
    edible?: unknown;
    kcal?: unknown;
    protein?: unknown;
    fat?: unknown;
    carbs?: unknown;
}

// Обычно ответ приходит за несколько секунд. Модель иногда зависает, а человек ждёт рецепт: лучше спросить ещё раз
const WEIGHTS_TIMEOUT = 20_000;

const foods = new Map(Object.entries(FOODS));

const toValue = (value: unknown, max: number) => (typeof value === "number" && value >= 0 && value <= max ? value : null);

// Вес считаем сами, когда он написан в рецепте. «2 шт.» и «пучок» оценивает ИИ
function getGrams({ amount, unit }: Ingredient, food: Food | undefined, estimate: number | null) {
    const { kind, factor } = unit ? UNITS[unit] : { kind: "count", factor: null };
    if (amount === null || factor === null) return estimate;
    if (kind === "mass") return amount * factor;
    return food?.density ? amount * factor * food.density : estimate;
}

function getPer100({ kcal, protein, fat, carbs }: RawWeight): Food | null {
    // Калорийнее чистого жира ничего не бывает
    const values = { kcal: toValue(kcal, 902), protein: toValue(protein, 100), fat: toValue(fat, 100), carbs: toValue(carbs, 100) };
    return Object.values(values).includes(null) ? null : (values as Food);
}

export function sumNutrition(items: Ingredient[], weights: RawWeight[]): WeighedDish {
    const byIndex = new Map(weights.map((weight) => [Number(weight.index), weight]));
    const total: Nutrition = { calories: 0, protein: 0, fat: 0, carbs: 0 };
    const contains = new Set<Contains>();
    const missing: number[] = [];
    let weight = 0;

    for (const [index, item] of items.entries()) {
        const raw = byIndex.get(index + 1);
        const food = typeof raw?.food === "string" ? foods.get(raw.food) : undefined;
        food?.contains?.forEach((part) => contains.add(part));

        const per100 = food ?? (raw && getPer100(raw));
        const grams = getGrams(item, food, toValue(raw?.grams, 100_000));
        if (!per100 || grams === null) {
            // Соль и специи «по вкусу» на сумму не влияют
            if (item.unit !== "to_taste") missing.push(index + 1);
            continue;
        }

        // Кости, кожура, масло и маринад, которые не съедают
        const eaten = grams * (toValue(raw?.edible, 1) ?? 1);
        weight += eaten;
        total.calories += (per100.kcal * eaten) / 100;
        total.protein += (per100.protein * eaten) / 100;
        total.fat += (per100.fat * eaten) / 100;
        total.carbs += (per100.carbs * eaten) / 100;
    }

    return { total, grams: weight, contains: [...contains], missing };
}

// ИИ узнаёт продукты и их вес, а умножаем и складываем мы: в арифметике он ошибается. Не вышло — null
export async function weighDish(title: string, items: Ingredient[]): Promise<WeighedDish | null> {
    if (items.length === 0) return null;

    const lines = items.map((item) => formatIngredient(item, "en"));
    const ask = async (missing?: number[]): Promise<RawWeight[]> => {
        const { items: weights } = await generateJson<{ items?: unknown }>({
            parts: [{ text: weightsPrompt(title, lines, missing) }],
            schema: weightsSchema,
            step: "weights",
            timeout: WEIGHTS_TIMEOUT,
        });
        return Array.isArray(weights) ? weights.filter((weight) => weight && typeof weight === "object") : [];
    };

    try {
        const weights = await ask();
        const dish = sumNutrition(items, weights);
        if (dish.missing.length === 0) return dish;

        // Пропуски случайные: про эти ингредиенты спрашиваем ещё раз
        const complete = sumNutrition(items, [...weights, ...(await ask(dish.missing))]);
        if (complete.missing.length) {
            console.warn(`Не взвешены ингредиенты: ${complete.missing.map((number) => items[number - 1].name).join(", ")}`);
        }
        return complete;
    } catch (error) {
        console.warn("Не удалось взвесить ингредиенты:", error instanceof Error ? error.message : error);
        return null;
    }
}
