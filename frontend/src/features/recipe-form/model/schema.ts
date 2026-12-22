import i18next from "i18next";
import { z } from "zod";

import { EMPTY_DRAFT_VALUES, type Ingredient, RECIPE_LIMITS, type RecipeStep, UNIT_CODES } from "@recipe/common";

// Те же ограничения, что на сервере: ошибку видно у поля, а не общим окном после отправки
const tooLong = (max: number) => ({ error: () => i18next.t("recipeForm:validation.tooLong", { max }) });
const tooMany = (max: number) => ({ error: () => i18next.t("recipeForm:validation.tooMany", { max }) });
const text = (max: number) => z.string().trim().max(max, tooLong(max));
const integer = (max: number) => z.number().int().min(0).max(max, tooMany(max)).nullable().optional();

// Тексты ошибок берутся из словаря в момент проверки, поэтому они на текущем языке.
// Ингредиенты и шаги необязательны: пустые строки выкидываются при сохранении (dropEmptyRows),
// ошибка только у начатой строки — количество без названия или фото без текста
const ingredientSchema = z.object({
    name: text(RECIPE_LIMITS.ingredientName),
    approx: z.boolean().optional(),
    amount: z.number()
        .positive({ error: () => i18next.t("recipeForm:validation.amountInvalid") })
        .max(RECIPE_LIMITS.amount, tooMany(RECIPE_LIMITS.amount))
        .nullable(),
    unit: z.enum(UNIT_CODES).nullable(),
}).refine(
    (item) => item.name.trim() !== "" || (item.amount === null && item.unit === null),
    { path: ["name"], error: () => i18next.t("recipeForm:validation.ingredientEmpty") },
);

const ingredientGroupSchema = z.object({
    title: z.string().nullable(),
    items: z.array(ingredientSchema),
});

const stepSchema = z.object({
    text: text(RECIPE_LIMITS.step),
    images: z.array(z.string()),
}).refine(
    (step) => step.text.trim() !== "" || step.images.length === 0,
    { path: ["text"], error: () => i18next.t("recipeForm:validation.stepEmpty") },
);

export const EMPTY_INGREDIENT: Ingredient = { name: "", amount: null, unit: null };
export const EMPTY_STEP: RecipeStep = { text: "", images: [] };

// Пустая строка удаляется молча, без «Вернуть»
export const isEmptyIngredient = (item: Ingredient) =>
    item.name.trim() === "" && item.amount === null && item.unit === null;

export const recipeSchema = z.object({
    title: text(RECIPE_LIMITS.title).min(1, { error: () => i18next.t("recipeForm:validation.titleRequired") }),
    description: text(RECIPE_LIMITS.description).nullable().optional(),
    categoryId: z.string().nullable().optional(),
    ingredients: z.array(ingredientGroupSchema),
    steps: z.array(stepSchema).default([]),
    // Время подготовки и готовки в минутах
    prepTime: integer(RECIPE_LIMITS.minutes),
    cookTime: integer(RECIPE_LIMITS.minutes),
    servings: z.number().int().positive().nullable().optional(),
    // КБЖУ на одну порцию, все необязательные
    calories: integer(RECIPE_LIMITS.nutrition),
    protein: integer(RECIPE_LIMITS.nutrition),
    fat: integer(RECIPE_LIMITS.nutrition),
    carbs: integer(RECIPE_LIMITS.nutrition),
    tagIds: z.array(z.string()).max(RECIPE_LIMITS.tags, tooMany(RECIPE_LIMITS.tags)).default([]),
    cover: z.string().nullable(),
    hideSourceVideo: z.boolean().optional(),
    video: z.string().nullable().optional(),
});

export type RecipeFormValues = z.infer<typeof recipeSchema>;

// Пустая форма нового рецепта: одна пустая строка ингредиента и шаг, одна порция. Общая с сервером
export const EMPTY_FORM_VALUES: RecipeFormValues = EMPTY_DRAFT_VALUES;

// Перед сохранением: без пустых строк ингредиентов, пустых групп и пустых шагов
export const dropEmptyRows = <T extends Pick<RecipeFormValues, "ingredients" | "steps">>(values: T): T => ({
    ...values,
    ingredients: values.ingredients
        .map((group) => ({ ...group, items: group.items.filter((item) => item.name.trim() !== "") }))
        .filter((group) => group.items.length > 0),
    steps: values.steps.filter((step) => step.text.trim() !== "" || step.images.length > 0),
});
