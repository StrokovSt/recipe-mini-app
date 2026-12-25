import { z } from "zod";

import { RECIPE_LIMITS } from "@recipe/common";

// Данные формы храним как есть, ограничиваем только размер
const MAX_DATA_LENGTH = 200_000;

const dataSchema = z.unknown().refine(
    (data) => data !== undefined && JSON.stringify(data).length <= MAX_DATA_LENGTH,
    { message: "Слишком большой черновик" },
);

const titleSchema = z.string().trim().max(RECIPE_LIMITS.title);

export const createDraftSchema = z.object({
    // id придумывает приложение: повтор после обрыва связи обновит тот же черновик, а не создаст второй
    id: z.string().cuid().optional(),
    title: titleSchema.default(""),
    origin: z.enum(["ai", "manual"]),
    source: z.enum(["pinterest", "telegram", "other"]).default("other"),
    data: dataSchema,
});

export const copyRecipeSchema = z.object({ url: z.string().url().max(RECIPE_LIMITS.url) });

export const updateDraftSchema = z.object({
    title: titleSchema.optional(),
    data: dataSchema.optional(),
});
