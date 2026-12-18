import { Prisma } from "@prisma/client";

import { ErrorCode, type ParsedRecipe, type RecipeSource } from "@recipe/common";

import { type UsageEntry, usageStorage } from "../api/gemeni";
import { toErrorCode } from "../lib/importError";
import prisma from "../lib/prisma";
import { parseRecipeFromImage, parseRecipeFromUrl } from "./parser";
import { isPinterestUrl } from "./pinterest";

export type ImportInput = { url: string } | { base64: string; mimeType: string };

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
    if (url.includes("t.me") || url.includes("telegram.me")) return "telegram";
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
        console.info(`Импорт ${id} (${"url" in input ? input.url : "фото"}) готов за ${timing()}`);
        await finish({ status: "done", result: result as unknown as Prisma.InputJsonValue });
    } catch (error) {
        const errorCode = toErrorCode(error);
        console.error(`Импорт ${id} не удался (${errorCode}) за ${timing()}:`, error instanceof Error ? error.message : error);

        // Аккаунт могли удалить, пока шло распознавание: записи уже нет
        await finish({ status: "failed", errorCode }).catch(() => {});
    }
}

// Создаёт запись об импорте и запускает распознавание, не дожидаясь его: ответ приложению уходит сразу
export async function startImport(input: ImportInput, userId: string, language: string) {
    const created = await prisma.recipeImport.create({
        data: { userId, language, kind: "url" in input ? "url" : "image", sourceUrl: "url" in input ? input.url : "" },
        select: IMPORT_SUMMARY_SELECT,
    });

    running.set(
        created.id,
        run(created.id, input, userId, language).finally(() => running.delete(created.id)),
    );

    return created;
}

// Ждёт конца распознавания, но не дольше ms: приложению не нужно опрашивать сервер каждую секунду
export const waitForImport = (id: string, ms: number) => Promise.race([running.get(id), sleep(ms)]);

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
