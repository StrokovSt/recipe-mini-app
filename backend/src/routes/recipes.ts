import { Prisma } from "@prisma/client";
import { NextFunction, Request, Response, Router } from "express";

import { IngredientGroup, RecipeStep, searchRecipes, TEXT_LIMITS } from "@recipe/common";

import { retryOnConflict } from "../lib/dbError";
import prisma from "../lib/prisma";
import { checkRecipeLimit } from "../middleware/checkLimits";
import { cuidSchema, validateId } from "../middleware/validate";
import { updateBotMessage } from "../services/botMessage";
import { cleanUpFiles, collectFileUrls } from "../services/media";
import { createRecipePage, eraseRecipePages, publishRecipeToTelegraph, refreshRecipePage } from "../services/telegraph";
import { getRecipeLanguage } from "../services/user";
import { getFallbackCategory } from "../services/userDefaults";
import { createRecipeSchema, updateRecipeSchema } from "../validation/recipe";

const router = Router();

// В базе это Json, а наружу отдаём типы из @recipe/common
function parseRecipe<T extends { ingredients: Prisma.JsonValue; steps: Prisma.JsonValue }>(recipe: T) {
    return {
        ...recipe,
        ingredients: recipe.ingredients as unknown as IngredientGroup[],
        steps: recipe.steps as unknown as RecipeStep[],
    };
}

const RECIPE_INCLUDE = {
    category: true,
    media: { orderBy: { order: "asc" } },
    tags: { include: { tag: true } },
} as const;

// Где у рецепта ссылки на фото: обложка и видео в media, фото шагов в steps
const RECIPE_FILES_SELECT = { steps: true, media: { select: { url: true } } } as const;

// GET /api/recipes?categoryId=xxx&tagIds=xxx,yyy&search=карб
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { categoryId, tagIds } = req.query;
        const search = typeof req.query.search === "string" ? req.query.search : undefined;

        // Проверяем categoryId
        if (categoryId) {
            const result = cuidSchema.safeParse(categoryId);

            if (!result.success) {
                res.status(400).json({
                    error: "Некорректный categoryId",
                });
                return;
            }
        }

        // Преобразуем tagIds из строки "tag1,tag2,tag3"
        // в массив ["tag1", "tag2", "tag3"]
        const parsedTagIds =
            typeof tagIds === "string"
                ? tagIds.split(",").filter(Boolean)
                : [];

        // Проверяем каждый tagId
        for (const tagId of parsedTagIds) {
            const result = cuidSchema.safeParse(tagId);

            if (!result.success) {
                res.status(400).json({
                    error: "Некорректный tagId",
                });
                return;
            }
        }

        // Проверяем поисковый запрос
        if (search && search.length > TEXT_LIMITS.search) {
            res.status(400).json({
                error: "Слишком длинный поисковый запрос",
            });
            return;
        }

        const recipes = await prisma.recipe.findMany({
            where: {
                userId: req.userId,

                // Фильтр по категории
                ...(categoryId
                    ? {
                        categoryId: categoryId as string,
                    }
                    : {}),

                // Фильтр по нескольким тегам
                ...(parsedTagIds.length > 0
                    ? {
                        AND: parsedTagIds.map((tagId) => ({
                            tags: {
                                some: {
                                    tagId,
                                },
                            },
                        })),
                    }
                    : {}),

            },

            include: RECIPE_INCLUDE,

            orderBy: {
                createdAt: "desc",
            },
        });

        // Поиск по названию и ингредиентам делаем здесь, а не в базе: SQLite не умеет сравнивать
        // кириллицу без регистра, а ингредиенты лежат в JSON. Для личной коллекции этого хватает
        res.json(searchRecipes(recipes.map(parseRecipe), search));
    }
    catch (error) {
        next(error);
    }
});

// GET /api/recipes/:id
router.get("/:id", validateId, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const recipe = await prisma.recipe.findFirst({
            where: {
                id: req.params.id as string,
                userId: req.userId,
            },
            include: RECIPE_INCLUDE,
        });

        if (!recipe) {
            res.status(404).json({ error: "Рецепт не найден" });
            return;
        }

        res.json(parseRecipe(recipe));    
    } 
    catch (error) {
        next(error);
    }
});

// Рецепт получает id своего черновика. Если такой уже есть, это повтор: рецепт сохранился, а ответ до приложения не дошёл.
// Лимит для него не проверяем: он уже посчитан
async function checkNewRecipeLimit(req: Request, res: Response, next: NextFunction) {
    try {
        const draftId = cuidSchema.safeParse(req.body?.draftId);
        const saved = draftId.success
            ? await prisma.recipe.findFirst({ where: { id: draftId.data, userId: req.userId }, select: { id: true } })
            : null;

        if (saved) next();
        else await checkRecipeLimit(req, res, next);
    }
    catch (error) {
        next(error);
    }
}

// POST /api/recipes
router.post("/", checkNewRecipeLimit, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const parsed = createRecipeSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ 
                error: "Некорректные данные",
                details: parsed.error.flatten().fieldErrors,
            });
            return;
        }

        const userId = req.userId as string;
        const { title, description, categoryId, ingredients, steps, prepTime, cookTime, servings, calories, protein, fat, carbs, sourceUrl, source, media, tags, draftId } = parsed.data;

        const data = {
            userId,
            title,
            description: description || null,
            ingredients,
            steps,
            prepTime: prepTime ?? null,
            cookTime: cookTime ?? null,
            servings: servings ?? null,
            calories: calories ?? null,
            protein: protein ?? null,
            fat: fat ?? null,
            carbs: carbs ?? null,
            sourceUrl: sourceUrl || "",
            hideSourceVideo: parsed.data.hideSourceVideo ?? false,
            source: source || "other",
        };
        const recipeMedia = media.map((m, i) => ({ url: m.url, type: m.type, order: i }));

        // Рецепт и удаление черновика вместе: либо сохранилось всё, либо можно спокойно повторить.
        // Повтор не создаёт копию, а записывает в тот же рецепт то, что сейчас в форме
        const save = async () => {
            const links = { categoryId: await resolveCategoryId(categoryId, userId, req.get("accept-language")) };
            const recipeTags = await resolveTags(tags, userId);

            return prisma.$transaction(async (tx) => {
                const saved = draftId ? await tx.recipe.findUnique({ where: { id: draftId }, select: { userId: true, ...RECIPE_FILES_SELECT } }) : null;
                const draft = draftId ? await tx.draft.findFirst({ where: { id: draftId, userId }, select: { data: true, copiedFrom: true } }) : null;

                const recipe = saved?.userId === userId
                    ? await tx.recipe.update({
                        where: { id: draftId },
                        data: {
                            ...data,
                            ...links,
                            media: { deleteMany: {}, create: recipeMedia },
                            tags: { deleteMany: {}, create: recipeTags },
                        },
                        include: RECIPE_INCLUDE,
                    })
                    : await tx.recipe.create({
                        data: { ...data, ...links, ...(!saved && { id: draftId }), copiedFrom: draft?.copiedFrom, media: { create: recipeMedia }, tags: { create: recipeTags } },
                        include: RECIPE_INCLUDE,
                    });
                if (draft) await tx.draft.deleteMany({ where: { id: draftId, userId } });

                return { recipe, files: collectFileUrls([draft?.data, saved?.userId === userId && [saved.media, saved.steps]]) };
            });
        };

        // Соседний запрос успел раньше. Такой же рецепт: второй запишет в него же. Удалил категорию или тег: сохраняем без них
        const { recipe, files } = await retryOnConflict(save);

        // Фото, которые убрали из формы перед сохранением, больше не нужны
        cleanUpFiles(files);
        if (draftId) updateBotMessage(userId, draftId, { title: recipe.title, recipeId: recipe.id });

        res.status(201).json(parseRecipe(recipe));
    } catch (error) {
        next(error);
    }
});

// PATCH /api/recipes/:id
router.patch("/:id", validateId, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const parsed = updateRecipeSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({
                error: "Некорректные данные",
                details: parsed.error.flatten().fieldErrors,
            });
            return;
        }

        const userId = req.userId as string;
        const id = req.params.id as string;
        const { title, description, categoryId, ingredients, steps, prepTime, cookTime, servings, calories, protein, fat, carbs, media, tags } = parsed.data;

        const existing = await prisma.recipe.findFirst({ where: { id, userId }, select: RECIPE_FILES_SELECT });

        if (!existing) {
            res.status(404).json({ error: "Рецепт не найден" });
            return;
        }

        const save = async () => {
            const resolvedTags = tags !== undefined ? await resolveTags(tags, userId) : undefined;

            return prisma.recipe.update({
                where: { id },
                data: {
                    ...(title && { title }),
                    hideSourceVideo: parsed.data.hideSourceVideo,
                    ...(description !== undefined && { description: description || null }),
                    ...(categoryId !== undefined && { categoryId: await resolveCategoryId(categoryId, userId, req.get("accept-language")) }),
                    ...(ingredients && { ingredients }),
                    ...(steps && { steps }),
                    ...(prepTime !== undefined && { prepTime }),
                    ...(cookTime !== undefined && { cookTime }),
                    ...(servings !== undefined && { servings }),
                    ...(calories !== undefined && { calories }),
                    ...(protein !== undefined && { protein }),
                    ...(fat !== undefined && { fat }),
                    ...(carbs !== undefined && { carbs }),
                    // Медиа и теги заменяются целиком
                    ...(media && {
                        media: {
                            deleteMany: {},
                            create: media.map((m, i) => ({ url: m.url, type: m.type, order: i })),
                        },
                    }),
                    ...(resolvedTags && {
                        tags: {
                            deleteMany: {},
                            create: resolvedTags,
                        },
                    }),
                },
                include: RECIPE_INCLUDE,
            });
        };
        const updated = await retryOnConflict(save);
        const recipe = parseRecipe(updated);

        // Фото, которые убрали из рецепта или заменили другими
        const keptUrls = new Set(collectFileUrls([updated.media, updated.steps]));
        cleanUpFiles(collectFileUrls([existing.media, existing.steps]).filter((url) => !keptUrls.has(url)));

        // Рецептом уже поделились — его Telegraph-страница обновляется в фоне, ссылка остаётся прежней.
        // Не делились — ничего не публикуем: страница появится при первом «Поделиться»
        if (recipe.telegraphUrl) {
            const pageUrl = recipe.telegraphUrl;

            getRecipeLanguage(userId, req.get("accept-language"))
                .then((language) => publishRecipeToTelegraph(recipe, language, pageUrl))
                .catch((err) => {
                    console.error("Telegraph update error:", err instanceof Error ? err.message : err);
                });
        }

        res.json(recipe);
    } catch (error) {
        next(error);
    }
});

// POST /api/recipes/:id/share — ссылка на публичную Telegraph-страницу рецепта, чтобы им поделиться.
// Страница создаётся при первом запросе, дальше отдаётся та же ссылка
router.post("/:id/share", validateId, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId as string;
        const recipe = await prisma.recipe.findFirst({
            where: { id: req.params.id as string, userId },
            include: RECIPE_INCLUDE,
        });

        if (!recipe) {
            res.status(404).json({ error: "Рецепт не найден" });
            return;
        }

        const language = await getRecipeLanguage(userId, req.get("accept-language"));
        if (recipe.telegraphUrl) {
            res.json({ telegraphUrl: recipe.telegraphUrl });
            refreshRecipePage(recipe.id, parseRecipe(recipe), language, recipe.telegraphUrl);
            return;
        }

        const telegraphUrl = await createRecipePage(recipe.id, parseRecipe(recipe), language);

        res.json({ telegraphUrl });
    }
    catch (error) {
        next(error);
    }
});

// DELETE /api/recipes/:id — вместе с фото, которые больше нигде не нужны, и страницей «Поделиться»
router.delete("/:id", validateId, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const where = { id: req.params.id as string, userId: req.userId };
        const [recipe, language] = await Promise.all([
            prisma.recipe.findFirst({ where, select: { ...RECIPE_FILES_SELECT, telegraphUrl: true } }),
            getRecipeLanguage(req.userId as string, req.get("accept-language")),
        ]);

        await prisma.recipe.deleteMany({ where });
        if (recipe) {
            cleanUpFiles(collectFileUrls(recipe));
            eraseRecipePages([recipe.telegraphUrl], language);
        }

        res.json({ ok: true });    
    } 
    catch (error) {
        next(error);
    }
});

// Категория должна принадлежать пользователю, иначе рецепт попадает в «Разное»
async function resolveCategoryId(categoryId: string | null | undefined, userId: string, acceptLanguage?: string) {
    if (categoryId) {
        const category = await prisma.category.findFirst({ where: { id: categoryId, userId } });
        if (category) return category.id;
    }

    const fallback = await getFallbackCategory(userId, acceptLanguage);
    return fallback.id;
}

// Только существующие теги пользователя, новые не создаются
async function resolveTags(tagIds: string[], userId: string) {
    const userTags = await prisma.tag.findMany({
        where: {
            userId,
            id: { in: tagIds },
        },
    });

    return userTags.map((tag: { id: string }) => ({ tagId: tag.id }));
}

export default router;