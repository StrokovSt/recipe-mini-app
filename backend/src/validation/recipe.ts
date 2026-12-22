import { z } from "zod";

import { RECIPE_LIMITS, UNIT_CODES } from "@recipe/common";

const ingredientSchema = z.object({
    name: z.string().trim().min(1).max(RECIPE_LIMITS.ingredientName),
    amount: z.number().positive().max(RECIPE_LIMITS.amount).nullable().default(null),
    unit: z.enum(UNIT_CODES).nullable().default(null),
    approx: z.boolean().optional(),
});

const ingredientGroupSchema = z.object({
    title: z.string().nullable(),
    items: z.array(ingredientSchema).min(1),
});

const stepSchema = z.object({
    text: z.string().trim().min(1).max(RECIPE_LIMITS.step),
    images: z.array(z.string().url()).max(RECIPE_LIMITS.stepImages).default([]),
});

const mediaItemSchema = z.object({
    url: z.string().url(),
    type: z.union([
        z.enum(["image", "video"]),
        z.string().regex(/^video\//),
        z.string().regex(/^image\//)
    ]),
});

const minutesSchema = z.number().int().min(0).max(RECIPE_LIMITS.minutes).nullable().optional();

// КБЖУ на порцию: ккал или граммы
const nutritionSchema = z.number().int().min(0).max(RECIPE_LIMITS.nutrition).nullable().optional();

// Поля без значений по умолчанию: в zod 4 .partial() сохраняет default,
// и PATCH без steps/media/tags затирал бы их пустыми массивами
const recipeShape = {
    title: z.string().trim().min(1).max(RECIPE_LIMITS.title),
    description: z.string().max(RECIPE_LIMITS.description).nullable().optional(),
    // Без категории рецепт попадает в «Разное»
    categoryId: z.string().cuid().nullable().optional(),
    // Ингредиенты и шаги необязательны: рецептом может быть, например, просто видео
    ingredients: z.array(ingredientGroupSchema),
    steps: z.array(stepSchema),
    prepTime: minutesSchema,
    cookTime: minutesSchema,
    servings: z.number().int().positive().max(RECIPE_LIMITS.servings).nullable().optional(),
    calories: nutritionSchema,
    protein: nutritionSchema,
    fat: nutritionSchema,
    carbs: nutritionSchema,
    hideSourceVideo: z.boolean().optional(),
    sourceUrl: z.string().max(RECIPE_LIMITS.url).optional(),
    source: z.enum(["pinterest", "telegram", "other"]).optional(),
    media: z.array(mediaItemSchema).max(10),
    tags: z.array(z.string().cuid()).max(RECIPE_LIMITS.tags),
};

export const createRecipeSchema = z.object({
    ...recipeShape,
    steps: recipeShape.steps.default([]),
    media: recipeShape.media.default([]),
    tags: recipeShape.tags.default([]),
    // Черновик, из которого сохраняется рецепт: после создания удаляется
    draftId: z.string().cuid().optional(),
});

export const updateRecipeSchema = z.object(recipeShape).partial();
