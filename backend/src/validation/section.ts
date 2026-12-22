import { z } from "zod";

import { TEXT_LIMITS } from "@recipe/common";

const nameSchema = z.string().trim().min(1).max(TEXT_LIMITS.sectionName);

// Разделы — категории и теги. Те же правила при создании и переименовании
export const categorySchema = z.object({
    name: nameSchema,
    // Ключ картинки из библиотеки приложения
    iconName: z.string().max(TEXT_LIMITS.sectionName).optional(),
});

export const tagSchema = z.object({ name: nameSchema });
