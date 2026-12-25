import { describe, expect, it } from "vitest";

import { FOODS } from "../config/foods";
import { sumNutrition } from "./nutrition";

const own = { food: null, kcal: 100, protein: 10, fat: 5, carbs: 3 };

describe("подсчёт КБЖУ", () => {
    it("граммы и миллилитры считаем сами, штуки — по весу от ИИ", () => {
        const dish = sumNutrition(
            [{ name: "мука", amount: 200, unit: "g" }, { name: "масло", amount: 2, unit: "tbsp" }, { name: "яйца", amount: 2, unit: "pcs" }],
            // Граммы муки и масла ИИ посчитал неверно: берём своё
            [{ index: 1, food: "flour", grams: 20, edible: 1 }, { index: 2, food: "oil_olive", grams: 300, edible: 1 }, { index: 3, food: "egg", grams: 100, edible: 1 }],
        );
        expect(dish.grams).toBeCloseTo(200 + 30 * 0.92 + 100);
        expect(dish.total.calories).toBeCloseTo(728 + 243.98 + 143, 0);
        expect(dish.contains).toEqual(["eggs"]);
    });

    it("несъедобное не считается, незнакомый продукт — по оценке ИИ", () => {
        const dish = sumNutrition(
            [{ name: "крылья", amount: 1, unit: "kg" }, { name: "паста том ям", amount: 1, unit: "tbsp" }],
            [{ index: 1, food: "chicken_wing", grams: 1000, edible: 0.5 }, { ...own, index: 2, food: "constructor", grams: 20, edible: 1 }],
        );
        expect(dish.total.calories).toBeCloseTo(191 * 5 + 20);
        expect(dish.contains).toEqual(["meat"]);
    });

    it("без одного ингредиента суммы нет, соль по вкусу можно пропустить", () => {
        const items = [{ name: "мука", amount: 100, unit: "g" as const }, { name: "соль", amount: null, unit: "to_taste" as const }];
        expect(sumNutrition(items, [{ index: 1, food: "flour", grams: 100, edible: 1 }]).total.calories).toBe(364);
        expect(sumNutrition(items, [{ index: 2, food: "salt", grams: 5, edible: 1 }]).missing).toEqual([1]);
        // Мусор вместо чисел
        expect(sumNutrition(items, [{ ...own, index: 1, kcal: 5000, grams: 100, edible: 1 }]).missing).toEqual([1]);
    });

    it("в таблице нет опечаток: калории сходятся с белками, жирами и углеводами", () => {
        // Спирт и клетчатка дают расхождение, которое формула не видит
        const special = /^(wine_|rum|beer|vanilla|cocoa|baking_powder|yeast|pepper_black|paprika|cinnamon)/;
        for (const [key, { kcal, protein, fat, carbs }] of Object.entries(FOODS)) {
            if (special.test(key)) continue;
            expect(Math.abs(protein * 4 + fat * 9 + carbs * 4 - kcal), key).toBeLessThanOrEqual(Math.max(25, kcal * 0.2));
        }
    });
});
