import { ErrorCode } from "@recipe/common";

import prisma from "../lib/prisma";

// Человек не виноват, что страница не открылась, а сервер или ИИ не справились: такие попытки не считаем
const FREE_ERRORS: string[] = [
    ErrorCode.SOURCE_UNAVAILABLE,
    ErrorCode.AI_UNAVAILABLE,
    ErrorCode.AI_QUOTA_EXCEEDED,
    ErrorCode.IMPORT_INTERRUPTED,
    ErrorCode.INTERNAL_ERROR,
];

export const COUNTED_IMPORT = { OR: [{ errorCode: null }, { errorCode: { notIn: FREE_ERRORS } }] };

// Распознавания с этого времени. Без userId — у всех
export const countImports = (since: Date, userId?: string) =>
    prisma.recipeImport.count({ where: { userId, createdAt: { gte: since }, ...COUNTED_IMPORT } });
