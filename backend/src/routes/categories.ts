import { NextFunction, Request, Response, Router } from "express";

import prisma from "../lib/prisma";
import { getFallbackCategory } from "../services/userDefaults";
import { categorySchema } from "../validation/section";

const router = Router();

// Категории пользователя вместе с количеством рецептов, «Разное» в конце
const findCategories = (userId: string) =>
    prisma.category.findMany({
        where: { userId },
        orderBy: [{ isDefault: "asc" }, { name: "asc" }],
        include: { _count: { select: { recipes: true } } },
    });

// GET /api/categories
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId as string;

        // Обычно категории уже есть: один запрос. Нет ни одной или нет «Разного» — создаём и читаем заново
        let categories = await findCategories(userId);
        if (!categories.some((category) => category.isDefault)) {
            await getFallbackCategory(userId, req.get("accept-language"));
            categories = await findCategories(userId);
        }

        res.json(categories.map(({ _count, ...category }) => ({ ...category, recipeCount: _count.recipes })));    
    } 
    catch (error) {
        next(error);
    }
});

// POST /api/categories
router.post("/", async (req: Request, res: Response,  next: NextFunction) => {
    try {
        const userId = req.userId as string;
        const parsed = categorySchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Некорректное название категории" });
            return;
        }

        const { name, iconName } = parsed.data;

        const category = await prisma.category.upsert({
            where: {
                userId_name: {
                    userId,
                    name,
                },
            },
            update: {},
            create: {
                userId,
                name,
                iconName: iconName || "Misc",
            },
        });

        res.status(201).json(category);
    }
    catch (error) {
        next(error);
    }
});

// PATCH /api/categories/:id
router.patch("/:id", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const id = req.params.id as string;
        const userId = req.userId as string;
        const parsed = categorySchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Некорректное название категории" });
            return;
        }

        const { name, iconName } = parsed.data;
        // Своё название базовой категории: дальше она не меняется вместе с языком рецептов. Сменили только иконку — меняется
        const current = await prisma.category.findFirst({ where: { id, userId }, select: { name: true } });

        // Категорию уже удалили на другом устройстве: update сообщит об этом, и ответ будет 404
        const category = await prisma.category.update({
            where: { id, userId },
            data: {
                name,
                ...(current?.name !== name && { baseKey: null }),
                ...(iconName !== undefined && { iconName }),
            },
        });

        res.json(category);
    } catch (error) {
        next(error);
    }
});

// DELETE /api/categories/:id
// Рецепты удаляемой категории переезжают в «Разное», саму «Разное» удалить нельзя
router.delete("/:id", async (req: Request, res: Response,  next: NextFunction) => {
    try {
        const id = req.params.id as string;
        const userId = req.userId as string;

        const category = await prisma.category.findFirst({ where: { id, userId } });

        if (category?.isDefault) {
            res.status(400).json({ error: "Резервную категорию удалить нельзя" });
            return;
        }

        if (category) {
            const fallback = await getFallbackCategory(userId);

            await prisma.$transaction([
                prisma.recipe.updateMany({
                    where: { userId, categoryId: id },
                    data: { categoryId: fallback.id },
                }),
                prisma.category.delete({ where: { id } }),
            ]);
        }

        res.json({ ok: true });
    }
    catch (error) {
        next(error);
    }
});

export default router;
