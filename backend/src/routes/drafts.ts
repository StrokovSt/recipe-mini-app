import { Prisma } from "@prisma/client";
import { NextFunction, Request, Response, Router } from "express";

import type { DraftSummary } from "@recipe/common";

import { retryOnConflict } from "../lib/dbError";
import prisma from "../lib/prisma";
import { validateId } from "../middleware/validate";
import { updateBotMessage } from "../services/botMessage";
import { cleanUpFiles, collectFileUrls } from "../services/media";
import { openRecipeLink } from "../services/recipeCopy";
import { copyRecipeSchema, createDraftSchema, updateDraftSchema } from "../validation/draft";

const router = Router();

// Список без данных формы, они нужны только при открытии черновика
const SUMMARY_SELECT = {
    id: true,
    title: true,
    origin: true,
    source: true,
    importKind: true,
    createdAt: true,
    updatedAt: true,
} as const;

// GET /api/drafts
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        // Тип импорта сервер записывает в черновик сам. У черновиков, которые собрало приложение, его нет:
        // для фото там пустой sourceUrl, для ссылки — исходный адрес.
        // В новой форме уже есть пустые строки. Учитываем только название, названный продукт и текст шага.
        const drafts = await prisma.$queryRaw<DraftSummary[]>`
            SELECT id, title, origin, source, "createdAt", "updatedAt",
                CASE
                    WHEN "importKind" IS NOT NULL THEN "importKind"
                    WHEN origin = 'ai' AND data->>'sourceUrl' = '' THEN 'image'
                    WHEN origin = 'ai' AND data->>'sourceUrl' IS NOT NULL THEN 'url'
                END AS "importKind",
                (title ~ '[^[:space:]]')::int
                    + (data @? '$.values.ingredients[*].items[*].name ? (@ like_regex "[^[:space:]]")')::int
                    + (data @? '$.values.steps[*].text ? (@ like_regex "[^[:space:]]")')::int AS "filledSections"
            FROM "Draft"
            WHERE "userId" = ${req.userId}
            ORDER BY "updatedAt" DESC
        `;

        res.json(drafts);
    }
    catch (error) {
        next(error);
    }
});

// GET /api/drafts/:id
router.get("/:id", validateId, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const draft = await prisma.draft.findFirst({
            where: { id: req.params.id as string, userId: req.userId },
        });

        if (!draft) {
            res.status(404).json({ error: "Черновик не найден" });
            return;
        }

        res.json(draft);
    }
    catch (error) {
        next(error);
    }
});

// POST /api/drafts
router.post("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const parsed = createDraftSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({
                error: "Некорректные данные",
                details: parsed.error.flatten().fieldErrors,
            });
            return;
        }

        const userId = req.userId as string;
        const { id, title, origin, source } = parsed.data;
        const data = parsed.data.data as Prisma.InputJsonValue;

        // Черновик уже создан, но ответ до приложения не дошёл: записываем в него свежие данные.
        // Повтор мог прийти одновременно с первым запросом
        const save = async () => {
            const existing = id ? await prisma.draft.findUnique({ where: { id }, select: { userId: true } }) : null;
            if (id && existing?.userId === userId) {
                return { status: 200, draft: await prisma.draft.update({ where: { id }, data: { title, data } }) };
            }

            return {
                status: 201,
                draft: await prisma.draft.create({ data: { ...(!existing && { id }), userId, title, origin, source, data } }),
            };
        };
        const { status, draft } = await retryOnConflict(save);

        res.status(status).json(draft);
    }
    catch (error) {
        next(error);
    }
});

// POST /api/drafts/copy { url } — ссылка, по которой добавляют рецепт: уже сохранённый рецепт
// или копия рецепта со страницы Telegraph. 404 — ссылку нужно распознавать
router.post("/copy", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const parsed = copyRecipeSchema.safeParse(req.body);
        const copy = parsed.success ? await openRecipeLink(parsed.data.url, req.userId as string, req.get("accept-language")) : null;

        if (!copy) {
            res.status(404).json({ error: "Рецепт не найден" });
            return;
        }

        res.json(copy);
    }
    catch (error) {
        next(error);
    }
});

// PATCH /api/drafts/:id
router.patch("/:id", validateId, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const parsed = updateDraftSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({
                error: "Некорректные данные",
                details: parsed.error.flatten().fieldErrors,
            });
            return;
        }

        const id = req.params.id as string;
        const { title, data } = parsed.data;

        const existing = await prisma.draft.findFirst({ where: { id, userId: req.userId }, select: { id: true } });

        if (!existing) {
            res.status(404).json({ error: "Черновик не найден" });
            return;
        }

        const updated = await prisma.draft.update({
            where: { id },
            data: {
                ...(title !== undefined && { title }),
                ...(data !== undefined && { data: data as Prisma.InputJsonValue }),
            },
            select: SUMMARY_SELECT,
        });

        res.json(updated);
    }
    catch (error) {
        next(error);
    }
});

// DELETE /api/drafts/:id — вместе с фото, которые больше нигде не нужны
router.delete("/:id", validateId, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const where = { id: req.params.id as string, userId: req.userId };
        const draft = await prisma.draft.findFirst({ where, select: { data: true, title: true } });

        await prisma.draft.deleteMany({ where });
        if (draft) {
            cleanUpFiles(collectFileUrls(draft.data));
            updateBotMessage(req.userId as string, where.id, { title: draft.title });
        }

        res.json({ ok: true });
    }
    catch (error) {
        next(error);
    }
});

export default router;
