import { Prisma } from "@prisma/client";

import { ErrorCode } from "@recipe/common";

import { isBadRequest, type UsageEntry, usageStorage } from "../api/gemeni";
import { toErrorCode } from "../lib/importError";
import prisma from "../lib/prisma";
import { alertAdmin } from "./alerts";
import { cleanUpFiles, collectFileUrls } from "./media";
import { type ImportInput, recognize } from "./recognize";

// Очередь распознавания. Очередь — сами записи RecipeImport со статусом pending: в них лежит, что распознать.
// Процесс занимает импорт на минуту и продлевает срок, пока работает. Перезапустили сервер — срок истекает,
// и импорт забирает другой процесс. Базу по таймеру не опрашиваем, иначе бесплатный Neon никогда бы не засыпал:
// брошенные импорты ищем после запуска и когда о них спрашивает приложение

// Больше сразу не распознаём: видео держатся в памяти, а на бесплатном Render её 512 МБ
const MAX_PARALLEL = 3;
const LOCK_MS = 60_000;
const LOCK_RENEW_MS = 20_000;
// Столько раз начинаем заново. Импорт, на котором сервер падает, не должен ронять его вечно
const MAX_ATTEMPTS = 3;
// Записи без input создала старая версия сервера: продолжить их нельзя, но она может ещё работать над ними
const LEGACY_IMPORT_MS = 10 * 60 * 1000;
// Старый процесс при деплое живёт ещё до минуты после запуска нового, и ещё минуту держится его срок
const RESUME_EVERY_MS = 30_000;
const RESUME_FOR_MS = 5 * 60 * 1000;
// Render ждёт 30 секунд после SIGTERM, потом убивает процесс
const SHUTDOWN_WAIT_MS = 20_000;
// База перезапускается около 15 секунд: готовый рецепт из-за этого терять нельзя
const SAVE_ATTEMPTS = 5;
const SAVE_RETRY_MS = 5000;
const POLL_MS = 2000;
// Сбои на нашей стороне, о них узнаёт хозяин. Остальные — про то, что прислал человек: нет рецепта, сайт закрыт
const OUR_FAILURES: Partial<Record<ErrorCode, string>> = {
    [ErrorCode.INTERNAL_ERROR]: "Рецепт не распознан: ошибка сервера",
    [ErrorCode.AI_UNAVAILABLE]: "Рецепт не распознан: ИИ не отвечает",
    [ErrorCode.AI_QUOTA_EXCEEDED]: "Рецепт не распознан: закончился лимит ИИ",
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const lockTime = () => new Date(Date.now() + LOCK_MS);
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : error);

// Импорты этого процесса: ждут места или распознаются
const active = new Map<string, Promise<void>>();
// Те, что распознаются, и номер их попытки. По номеру видно, что импорт всё ещё наш: у следующего процесса он больше
const running = new Map<string, number>();
const waitingForSlot: (() => void)[] = [];
let busySlots = 0;
let stopping = false;

async function withSlot(action: () => Promise<void>) {
    if (busySlots >= MAX_PARALLEL) await new Promise<void>((resolve) => waitingForSlot.push(resolve));
    else busySlots += 1;

    try {
        await action();
    } finally {
        // Место сразу переходит следующему
        const next = waitingForSlot.shift();
        if (next) next();
        else busySlots -= 1;
    }
}

// input передаёт тот, кто только что создал импорт: незачем читать фото из базы обратно
export function enqueueImport(id: string, input?: ImportInput) {
    if (active.has(id)) return;

    const work = withSlot(() => processImport(id, input))
        .catch((error) => console.error(`Импорт ${id} прерван:`, errorMessage(error)))
        .finally(() => active.delete(id));
    active.set(id, work);
}

const isFree = () => ({ status: "pending", OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }] });

async function processImport(id: string, knownInput?: ImportInput) {
    // Сервер останавливается: импорт заберёт следующий процесс
    if (stopping) return;

    // Занять импорт может только один процесс: условие и запись — один запрос
    const [taken] = await prisma.recipeImport.updateManyAndReturn({
        where: { id, attempts: { lt: MAX_ATTEMPTS }, ...isFree() },
        data: { lockedUntil: lockTime(), attempts: { increment: 1 } },
        select: { attempts: true, userId: true, language: true, kind: true, sourceUrl: true },
    });
    if (!taken) return;

    const { attempts, userId, language } = taken;
    const mine = { id, attempts, status: "pending" };
    running.set(id, attempts);
    const renewal = setInterval(() => {
        prisma.recipeImport
            .updateMany({ where: mine, data: { lockedUntil: lockTime() } })
            .catch((error) => console.warn(`Не удалось продлить импорт ${id}:`, errorMessage(error)));
    }, LOCK_RENEW_MS);

    const usage: UsageEntry[] = [];
    const start = performance.now();
    // Сколько шёл импорт и на что ушло время: «text 2100 мс, nutrition 900 мс…». Остальное — загрузка страниц и фото
    const timing = () => {
        const total = Math.round(performance.now() - start);
        const steps = usage.map((entry) => `${entry.step} ${entry.ms} мс`).join(", ");
        return `${total} мс${steps ? ` (ИИ: ${steps})` : ""}${attempts > 1 ? `, попытка ${attempts}` : ""}`;
    };

    // Итог записывается, только если импорт всё ещё наш. input больше не нужен: в нём бывает фото на несколько мегабайт
    const finish = async (data: Prisma.RecipeImportUpdateManyMutationInput) => {
        for (let attempt = 1; ; attempt += 1) {
            try {
                const { count } = await prisma.recipeImport.updateMany({
                    where: mine,
                    data: { ...data, usage: usage as unknown as Prisma.InputJsonValue, finishedAt: new Date(), lockedUntil: null, input: Prisma.DbNull },
                });
                return count > 0;
            } catch (error) {
                if (attempt >= SAVE_ATTEMPTS) throw error;
                console.warn(`Не удалось записать импорт ${id}, повтор:`, errorMessage(error));
                await sleep(SAVE_RETRY_MS);
            }
        }
    };

    try {
        const input = knownInput ?? (await readInput(id));
        const recognized = await usageStorage.run(usage, () => recognize(input, userId, language)).then(
            (result) => ({ result }),
            (error: unknown) => ({ error }),
        );

        if ("error" in recognized) {
            const { error } = recognized;
            // Gemini не смог прочитать присланное (битое фото, закрытое видео): для человека это «рецепт не найден»
            const errorCode = isBadRequest(error) ? ErrorCode.PARSE_FAILED : toErrorCode(error);
            console.error(`Импорт ${id} не удался (${errorCode}) за ${timing()}:`, errorMessage(error));
            const failure = OUR_FAILURES[errorCode];
            if (failure) alertAdmin(`import:${errorCode}`, failure, error);
            await finish({ status: "failed", errorCode });
            return;
        }

        console.info(`Импорт ${id} (${taken.sourceUrl || taken.kind}) готов за ${timing()}`);
        const saved = await finish({ status: "done", result: recognized.result as unknown as Prisma.InputJsonValue });
        // Пока шло распознавание, удалили аккаунт или импорт закончил другой процесс: фото этого рецепта никому не нужны
        if (!saved) cleanUpFiles(collectFileUrls(recognized.result));
    } finally {
        clearInterval(renewal);
        running.delete(id);
    }
}

async function readInput(id: string) {
    const { input } = await prisma.recipeImport.findUniqueOrThrow({ where: { id }, select: { input: true } });
    return input as unknown as ImportInput;
}

// Продолжить брошенные импорты: все (после запуска) или одного человека (когда он о них спрашивает)
export async function resumeImports(userId?: string) {
    if (stopping) return;
    const abandoned = { ...isFree(), ...(userId && { userId }), id: { notIn: [...active.keys()] } };

    const { count: interrupted } = await prisma.recipeImport.updateMany({
        where: {
            ...abandoned,
            AND: { OR: [{ attempts: { gte: MAX_ATTEMPTS } }, { input: { equals: Prisma.DbNull }, createdAt: { lt: new Date(Date.now() - LEGACY_IMPORT_MS) } }] },
        },
        data: { status: "failed", errorCode: ErrorCode.IMPORT_INTERRUPTED, finishedAt: new Date(), lockedUntil: null, input: Prisma.DbNull },
    });

    if (interrupted) alertAdmin("import:interrupted", `Распознавание оборвалось после ${MAX_ATTEMPTS} попыток, рецептов: ${interrupted}`);

    const found = await prisma.recipeImport.findMany({
        where: { ...abandoned, attempts: { lt: MAX_ATTEMPTS }, input: { not: Prisma.DbNull } },
        select: { id: true },
        orderBy: { createdAt: "asc" },
    });
    found.forEach(({ id }) => enqueueImport(id));
}

// После запуска ищем несколько минут: импорты старого процесса освобождаются не сразу
export function startImportQueue() {
    const resume = () => {
        resumeImports().catch((error) => console.error("Не удалось продолжить импорты:", errorMessage(error)));
    };

    resume();
    const timer = setInterval(resume, RESUME_EVERY_MS);
    setTimeout(() => clearInterval(timer), RESUME_FOR_MS);
}

// Сервер останавливают: новое не начинаем, начатому даём закончиться, остальное сразу отдаём следующему процессу
export async function stopImportQueue(waitMs = SHUTDOWN_WAIT_MS) {
    stopping = true;
    await Promise.race([Promise.allSettled([...active.values()]), sleep(waitMs)]);

    await Promise.all(
        [...running].map(([id, attempts]) => prisma.recipeImport.updateMany({ where: { id, attempts, status: "pending" }, data: { lockedUntil: null } })),
    );
}

// Ждёт конца распознавания, но не дольше ms: приложению не нужно опрашивать сервер каждую секунду
export async function waitForImport(id: string, ms: number) {
    const work = active.get(id);
    if (work) {
        await Promise.race([work, sleep(ms)]);
        return;
    }

    // Над импортом работает другой процесс (во время деплоя их два)
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
        await sleep(Math.min(POLL_MS, deadline - Date.now()));
        const found = await prisma.recipeImport.findUnique({ where: { id }, select: { status: true } });
        if (found?.status !== "pending") return;
    }
}
