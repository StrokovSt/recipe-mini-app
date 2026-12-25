import { NextFunction, Request, Response, Router } from "express";

import prisma from "../lib/prisma";
import { ensureDefaults } from "../services/userDefaults";
import { tagSchema } from "../validation/section";

const router = Router();

// Теги пользователя вместе с количеством рецептов
const findTags = (userId: string) =>
    prisma.tag.findMany({
        where: { userId },
        orderBy: { name: "asc" },
        include: { _count: { select: { recipes: true } } },
    });

// GET /api/tags
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId as string;

        // Обычно теги уже есть: один запрос. Нет ни одного — человек новый или сам удалил все
        let tags = await findTags(userId);
        if (tags.length === 0) {
            await ensureDefaults(userId, req.get("accept-language"));
            tags = await findTags(userId);
        }

        res.json(tags.map(({ _count, ...tag }) => ({ ...tag, recipeCount: _count.recipes })));
    } 
    catch (error) {
        next(error);
    }
});

// POST /api/tags
router.post("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const parsed = tagSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Некорректное название тега" });
            return;
        }

        const { name } = parsed.data;
        const tag = await prisma.tag.upsert({
            where: { userId_name: { userId: req.userId, name } },
            update: {},
            create: { userId: req.userId, name },
        });

        res.status(201).json(tag);
    }
    catch (error) {
        next(error);
    }
});

// PATCH /api/tags/:id
router.patch("/:id", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const id = req.params.id as string;
        const userId = req.userId as string;
        const parsed = tagSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Некорректное название тега" });
            return;
        }

        const { name } = parsed.data;

        // Своё название базового тега: дальше он не меняется вместе с языком рецептов
        const current = await prisma.tag.findFirst({ where: { id, userId }, select: { name: true } });

        // Тег уже удалили на другом устройстве: update сообщит об этом, и ответ будет 404
        const tag = await prisma.tag.update({
            where: { id, userId },
            data: { name, ...(current?.name !== name && { baseKey: null }) },
        });

        res.json(tag);
    }
    catch (error) {
        next(error);
    }
});

// DELETE /api/tags/:id
router.delete("/:id", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const id = req.params.id as string;
        const userId = req.userId as string;

        await prisma.tag.deleteMany({
            where: { id, userId },
        });

        res.json({ ok: true });
    }
    catch (error) {
        next(error);
    }
});

export default router;