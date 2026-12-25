import { Prisma } from "@prisma/client";

import { type CreateImportDto, ErrorCode, type ImportKind, type ParsedRecipe, parsedToDraftData, RECIPE_LIMITS, type RecipeSource } from "@recipe/common";

import { isBadRequest, type UsageEntry, usageStorage } from "../api/gemeni";
import { toErrorCode } from "../lib/importError";
import prisma from "../lib/prisma";
import { parseRecipeFromImage, parseRecipeFromText, parseRecipeFromUrl } from "./parser";
import { isPinterestUrl } from "./pinterest";
import { isTelegramUrl } from "./telegram";

export type ImportInput = CreateImportDto;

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

export function detectSource(url: string): RecipeSource {
    if (isPinterestUrl(url)) return "pinterest";
    if (isTelegramUrl(url)) return "telegram";
    return "other";
}

// Импорты, которые распознаются прямо сейчас в этом процессе
const running = new Map<string, Promise<void>>();

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function recognize(input: ImportInput, userId: string, language: string): Promise<ParsedRecipe> {
    if ("url" in input) {
        const recipe = await parseRecipeFromUrl(input.url, userId, language);
        return { ...recipe, source: detectSource(input.url), sourceUrl: input.url };
    }

    if ("text" in input) {
        const sourceUrl = input.sourceUrl ?? "";
        const recipe = await parseRecipeFromText(input.text, userId, language, input.image);
        return { ...recipe, source: sourceUrl ? detectSource(sourceUrl) : "other", sourceUrl };
    }

    const recipe = await parseRecipeFromImage(input.base64, input.mimeType, userId, language);
    return { ...recipe, source: "other", sourceUrl: "" };
}

// Распознаёт и записывает итог в импорт: рецепт или код ошибки, и в обоих случаях расход токенов
async function run(id: string, input: ImportInput, userId: string, language: string) {
    const usage: UsageEntry[] = [];
    const finish = (data: Prisma.RecipeImportUpdateInput) =>
        prisma.recipeImport.update({
            where: { id },
            data: { ...data, usage: usage as unknown as Prisma.InputJsonValue, finishedAt: new Date() },
        });

    const start = performance.now();
    // Сколько шёл импорт и на что ушло время: «text 2100 мс, nutrition 900 мс…». Остальное — загрузка страниц и фото
    const timing = () => {
        const total = Math.round(performance.now() - start);
        const steps = usage.map((entry) => `${entry.step} ${entry.ms} мс`).join(", ");
        return `${total} мс${steps ? ` (ИИ: ${steps})` : ""}`;
    };

    try {
        const result = await usageStorage.run(usage, () => recognize(input, userId, language));
        console.info(`Импорт ${id} (${"url" in input ? input.url : getKind(input) === "text" ? "текст" : "фото"}) готов за ${timing()}`);
        await finish({ status: "done", result: result as unknown as Prisma.InputJsonValue });
    } catch (error) {
        // Gemini не смог прочитать присланное (битое фото, закрытое видео): для человека это «рецепт не найден»
        const errorCode = isBadRequest(error) ? ErrorCode.PARSE_FAILED : toErrorCode(error);
        console.error(`Импорт ${id} не удался (${errorCode}) за ${timing()}:`, error instanceof Error ? error.message : error);

        // Аккаунт могли удалить, пока шло распознавание: записи уже нет
        await finish({ status: "failed", errorCode }).catch(() => {});
    }
}

// Создаёт запись об импорте и запускает распознавание, не дожидаясь его: ответ приложению уходит сразу
export async function startImport(input: ImportInput, userId: string, language: string) {
    const created = await prisma.recipeImport.create({
        data: { userId, language, kind: getKind(input), sourceUrl: getSourceUrl(input) },
        select: IMPORT_SUMMARY_SELECT,
    });

    running.set(
        created.id,
        run(created.id, input, userId, language).finally(() => running.delete(created.id)),
    );

    return created;
}

// Ждёт конца распознавания, но не дольше ms: приложению не нужно опрашивать сервер каждую секунду.
// Импорт могли начать не в этом процессе (во время деплоя работают два). Тогда просто ждём всё время:
// ответь мы сразу, приложение и бот спрашивали бы снова и снова без паузы
export const waitForImport = (id: string, ms: number) => Promise.race([running.get(id) ?? sleep(ms), sleep(ms)]);

// После перезапуска сервера незаконченные импорты уже никто не распознаёт
export const failInterruptedImports = () =>
    prisma.recipeImport.updateMany({
        where: { status: "pending" },
        data: { status: "failed", errorCode: ErrorCode.IMPORT_INTERRUPTED, finishedAt: new Date() },
    });

// Дольше этого импорт идти не может: у каждого шага свой предел времени. Если он всё ещё «распознаётся»,
// значит, его потеряли (сервер усыпили или перезапустили посреди работы) — приложение не должно ждать вечно
const STALE_IMPORT_MS = 10 * 60 * 1000;

export const failStaleImports = (userId: string) =>
    prisma.recipeImport.updateMany({
        where: {
            userId,
            status: "pending",
            createdAt: { lt: new Date(Date.now() - STALE_IMPORT_MS) },
            id: { notIn: [...running.keys()] },
        },
        data: { status: "failed", errorCode: ErrorCode.IMPORT_INTERRUPTED, finishedAt: new Date() },
    });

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
