import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";

import {
    getCover, getVideo, type IngredientGroup, type MediaInput, type RecipeCopyResponse, type RecipeDraftData, type RecipeStep,
} from "@recipe/common";

import { retryOnConflict } from "../lib/dbError";
import prisma from "../lib/prisma";
import { isSameSection } from "../utils/section";
import { getFallbackCategory } from "./userDefaults";

// Один человек и один рецепт — всегда один и тот же id: второе нажатие на «Сохранить себе» откроет ту же копию,
// а не создаст ещё одну. Сохранённый рецепт получает id черновика, поэтому найдётся и он
const getCopyId = (userId: string, recipeId: string) =>
    `c${createHash("sha256").update(`copy:${userId}:${recipeId}`).digest("hex").slice(0, 24)}`;

// «Сохранить себе» на странице Telegraph: готовый рецепт целиком в черновик, без распознавания.
// Отдаём только рецепты со страницей Telegraph: ими автор уже поделился. null — такой страницы у нас нет
export async function copySharedRecipe(telegraphUrl: string, userId: string, acceptLanguage?: string): Promise<RecipeCopyResponse | null> {
    const recipe = await prisma.recipe.findFirst({
        where: { telegraphUrl },
        include: { category: true, media: { orderBy: { order: "asc" } }, tags: { include: { tag: true } } },
    });
    if (!recipe) return null;
    // Свой рецепт копировать незачем
    if (recipe.userId === userId) return { recipeId: recipe.id };

    const id = getCopyId(userId, recipe.id);
    const saved = await prisma.recipe.findFirst({ where: { id, userId }, select: { id: true } });
    if (saved) return { recipeId: saved.id };

    // Разделы и теги у каждого свои: подбираем с тем же названием, а базовые узнаём на любом языке. Новых не заводим
    const fallback = await getFallbackCategory(userId, acceptLanguage);
    const [categories, tags] = await Promise.all([
        prisma.category.findMany({ where: { userId }, select: { id: true, name: true, baseKey: true } }),
        prisma.tag.findMany({ where: { userId }, select: { id: true, name: true, baseKey: true } }),
    ]);
    const category = categories.find((own) => isSameSection(own, recipe.category)) ?? fallback;
    const media = recipe.media.map(({ url, type }) => ({ url, type }) as MediaInput);

    const data: RecipeDraftData = {
        values: {
            title: recipe.title,
            description: recipe.description,
            categoryId: category.id,
            ingredients: recipe.ingredients as unknown as IngredientGroup[],
            steps: recipe.steps as unknown as RecipeStep[],
            prepTime: recipe.prepTime,
            cookTime: recipe.cookTime,
            servings: recipe.servings,
            calories: recipe.calories,
            protein: recipe.protein,
            fat: recipe.fat,
            carbs: recipe.carbs,
            tagIds: tags.filter((own) => recipe.tags.some(({ tag }) => isSameSection(own, tag))).map((tag) => tag.id),
            // Файлы общие с исходным рецептом: они удаляются, только когда на них не останется ссылок (services/media.ts)
            cover: getCover(media),
            video: getVideo(media),
            hideSourceVideo: recipe.hideSourceVideo,
        },
        sourceUrl: recipe.sourceUrl,
    };

    // Черновик уже есть — не трогаем: в нём могли быть правки
    const draft = await retryOnConflict(() => prisma.draft.upsert({
        where: { id },
        update: {},
        create: {
            id, userId, title: recipe.title, origin: "manual", source: recipe.source, importKind: "url",
            data: data as unknown as Prisma.InputJsonValue,
        },
        select: { id: true },
    }));
    return { draftId: draft.id };
}
