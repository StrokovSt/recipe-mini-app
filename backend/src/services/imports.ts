import { Prisma } from "@prisma/client";

import { type ImportKind, type ParsedRecipe, parsedToDraftData, RECIPE_LIMITS } from "@recipe/common";

import prisma from "../lib/prisma";
import { enqueueImport } from "./importQueue";
import type { ImportInput } from "./recognize";

const getKind = (input: ImportInput): ImportKind => ("url" in input ? "url" : "text" in input ? "text" : "image");
const getSourceUrl = (input: ImportInput) => ("url" in input ? input.url : "text" in input ? input.sourceUrl ?? "" : "");

// Поля для приложения: без расхода токенов и служебных отметок
export const IMPORT_SUMMARY_SELECT = {
    id: true,
    kind: true,
    sourceUrl: true,
    status: true,
    errorCode: true,
    createdAt: true,
    finishedAt: true,
} as const;

export const IMPORT_SELECT = { ...IMPORT_SUMMARY_SELECT, result: true } as const;

// Создаёт запись об импорте и ставит её в очередь: ответ приложению уходит сразу
export async function startImport(input: ImportInput, userId: string, language: string) {
    const created = await prisma.recipeImport.create({
        data: { userId, language, kind: getKind(input), sourceUrl: getSourceUrl(input), input: input as unknown as Prisma.InputJsonValue },
        select: IMPORT_SUMMARY_SELECT,
    });

    enqueueImport(created.id, input);
    return created;
}

// Готовый импорт → черновик. Черновик создаёт тот, кто забрал импорт первым (claimedAt), в одной транзакции:
// так приложение на двух устройствах и бот не создадут два черновика. Кто опоздал, получает уже созданный draftId
export async function importToDraft(id: string, userId: string): Promise<{ claimed: boolean; draftId: string | null }> {
    return prisma.$transaction(async (tx) => {
        const { count } = await tx.recipeImport.updateMany({
            where: { id, userId, claimedAt: null, status: "done" },
            data: { claimedAt: new Date() },
        });

        const found = await tx.recipeImport.findFirst({ where: { id, userId }, select: { kind: true, result: true, draftId: true } });
        if (count === 0 || !found?.result) return { claimed: false, draftId: found?.draftId ?? null };

        const parsed = found.result as unknown as ParsedRecipe;
        const draft = await tx.draft.create({
            data: {
                userId,
                title: parsed.title.slice(0, RECIPE_LIMITS.title),
                origin: "ai",
                source: parsed.source,
                importKind: found.kind,
                data: parsedToDraftData(parsed) as unknown as Prisma.InputJsonValue,
            },
            select: { id: true },
        });
        await tx.recipeImport.update({ where: { id }, data: { draftId: draft.id } });

        return { claimed: true, draftId: draft.id };
    });
}
