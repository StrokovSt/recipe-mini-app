import { useTranslation } from "react-i18next";

import type { Recipe } from "@recipe/common";

import { useFormatQuantity } from "@/entities/recipe";

const NUTRIENTS = ["calories", "protein", "fat", "carbs"] as const;

export type Nutrition = Pick<Recipe, (typeof NUTRIENTS)[number]>;

// КБЖУ на порцию: подпись и значение с единицей. Только то, что известно
export function useNutritionFacts(nutrition: Nutrition) {
    const { t } = useTranslation("recipe");
    const formatQuantity = useFormatQuantity();

    return NUTRIENTS.filter((key) => nutrition[key] !== null).map((key) => ({
        key,
        label: t(`nutrition.${key}`),
        value: key === "calories" ? nutrition[key] : formatQuantity({ amount: nutrition[key], unit: "g" }),
    }));
}
