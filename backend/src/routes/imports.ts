import { NextFunction, Request, Response, Router } from "express";

import { createError, ErrorCode } from "@recipe/common";

import prisma from "../lib/prisma";
import { isBotRequest } from "../middleware/auth";
import { checkImportLimit } from "../middleware/checkLimits";
import { parseLimiter } from "../middleware/rateLimit";
import { requireAi } from "../middleware/requireAi";
import { validateId } from "../middleware/validate";
import { rememberBotMessage } from "../services/botMessage";
import { resumeImports, waitForImport } from "../services/importQueue";
import { IMPORT_SELECT, IMPORT_SUMMARY_SELECT, importToDraft, startImport } from "../services/imports";
import { isSocialPageWithoutVideo } from "../services/socialVideo";
import { getRecipeLanguage } from "../services/user";
import { botMessageSchema, createImportSchema } from "../validation/import";

const router = Router();

// Дольше ждать ответа нельзя: соединение оборвёт хостинг или браузер
const MAX_WAIT_SECONDS = 25;

// GET /api/imports — импорты, которые приложение ещё не забрало: идут, готовы или с ошибкой
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        await resumeImports(req.userId as string);
        const imports = await prisma.recipeImport.findMany({
            where: { userId: req.userId, claimedAt: null },
            select: IMPORT_SUMMARY_SELECT,
            orderBy: { createdAt: "desc" },
        });

        res.json(imports);
    }
    catch (error) {
        next(error);
    }
});

// POST /api/imports { url } | { base64, mimeType } | { text, sourceUrl?, image?, videoFileId? } — ставит рецепт на распознавание и сразу отвечает
router.post("/", parseLimiter, requireAi, checkImportLimit, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const parsed = createImportSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json(createError(ErrorCode.INVALID_URL, "Нужна ссылка на страницу, фото или текст рецепта"));
            return;
        }

        // Отвечаем сразу и попытку не засчитываем: распознавать тут нечего
        if ("url" in parsed.data && isSocialPageWithoutVideo(parsed.data.url)) {
            res.status(422).json(createError(ErrorCode.PARSE_FAILED, "Ссылка TikTok или Instagram ведёт не на ролик"));
            return;
        }

        const userId = req.userId as string;
        const language = await getRecipeLanguage(userId, req.get("accept-language"));

        res.status(202).json(await startImport(parsed.data, userId, language));
    }
    catch (error) {
        next(error);
    }
});

// GET /api/imports/:id?wait=25 — импорт с рецептом. wait — сколько секунд ждать, пока он распознаётся
router.get("/:id", validateId, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId as string;
        const where = { id: req.params.id as string, userId };
        const wait = Math.min(Number(req.query.wait) || 0, MAX_WAIT_SECONDS);

        let found = await prisma.recipeImport.findFirst({ where, select: IMPORT_SELECT });

        if (found?.status === "pending" && wait > 0) {
            // Брошенный импорт продолжаем и здесь: форма ждёт его по id и список не открывает
            await resumeImports(userId);
            await waitForImport(found.id, wait * 1000);
            found = await prisma.recipeImport.findFirst({ where, select: IMPORT_SELECT });
        }

        if (!found) {
            res.status(404).json({ error: "Импорт не найден" });
            return;
        }

        res.json(found);
    }
    catch (error) {
        next(error);
    }
});

// POST /api/imports/:id/claim — результат забран в черновик (или ошибка закрыта): из списка импорт пропадает.
// claimed: true только тому, кто забрал первым. Так две вкладки или два устройства не создадут два черновика
router.post("/:id/claim", validateId, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { count } = await prisma.recipeImport.updateMany({
            where: { id: req.params.id as string, userId: req.userId, claimedAt: null, status: { not: "pending" } },
            data: { claimedAt: new Date() },
        });

        res.json({ ok: true, claimed: count > 0 });
    }
    catch (error) {
        next(error);
    }
});

// POST /api/imports/:id/draft — готовый рецепт в черновик. Его создаёт первый запрос (claimed: true),
// остальные получают тот же draftId. Импорт при этом пропадает из списка, как после claim.
// Бот передаёт { message }: своё сообщение с кнопкой на черновик
router.post("/:id/draft", validateId, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const id = req.params.id as string;
        const userId = req.userId as string;
        const draft = await importToDraft(id, userId);

        // Сообщение принимаем только от бота: иначе через нас можно было бы менять его сообщения в чужих чатах
        const message = botMessageSchema.safeParse(req.body?.message);
        if (draft.draftId && message.success && isBotRequest(req)) await rememberBotMessage(id, userId, message.data);

        res.json(draft);
    }
    catch (error) {
        next(error);
    }
});

export default router;
