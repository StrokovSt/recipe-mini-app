import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";

import {
    getCover, getVideo, type IngredientGroup, type MediaInput, type RecipeCopyResponse, type RecipeDraftData, type RecipeStep,
} from "@recipe/common";

import { retryOnConflict } from "../lib/dbError";
import prisma from "../lib/prisma";
import { isSameSection } from "../utils/section";
import { getSourceKey } from "../utils/sourceKey";
import { getFallbackCategory } from "./userDefaults";

// Один человек и один рецепт — всегда один и тот же id: второе нажатие на «Сохранить себе» откроет ту же копию,
// а не создаст ещё одну. Сохранённый рецепт получает id черновика, поэтому найдётся и он
const getCopyId = (userId: string, recipeId: string) =>
    `c${createHash("sha256").update(`copy:${userId}:${recipeId}`).digest("hex").slice(0, 24)}`;

const isSameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Рецепт из коллекции, распознанный по этой же ссылке. Со страницы Telegraph могли импортировать и раньше,
// через её источник, но у разных рецептов он бывает общим (ссылка на канал в посте), поэтому сверяем и название
async function findBySource(url: string, userId: string, shared: { title: string; sourceUrl: string } | null) {
    const key = getSourceKey(url);
    const sharedKey = shared && getSourceKey(shared.sourceUrl);
    const recipes = await prisma.recipe.findMany({
        where: { userId, sourceUrl: { not: "" } },
        select: { id: true, title: true, sourceUrl: true },
        orderBy: { createdAt: "desc" },
    });

    return recipes.find(({ title, sourceUrl }) => {
        const own = getSourceKey(sourceUrl);
        return own !== null && (own === key || (own === sharedKey && isSameTitle(title, shared!.title)));
    });
}

// Ссылка, по которой добавляют рецепт. Он уже сохранён — отдаём его, второй такой же не нужен.
// Страница Telegraph, которой поделились, — готовый рецепт целиком в черновик, без распознавания: отдаём только рецепты
// с такой страницей, ими автор уже поделился. null — рецепта у нас нет, ссылку нужно распознавать
export async function openRecipeLink(url: string, userId: string, acceptLanguage?: string): Promise<RecipeCopyResponse | null> {
    const recipe = await prisma.recipe.findFirst({
        where: { telegraphUrl: url },
        include: { category: true, media: { orderBy: { order: "asc" } }, tags: { include: { tag: true } } },
    });
    // Свой рецепт копировать незачем
    if (recipe?.userId === userId) return { recipeId: recipe.id, title: recipe.title };

    // copiedFrom находит копию и после объединения аккаунтов: её id посчитан по прежнему userId
    const id = recipe && getCopyId(userId, recipe.id);
    const isCopy = recipe && { userId, OR: [{ id: id! }, { copiedFrom: recipe.id }] };
    const saved = (isCopy && await prisma.recipe.findFirst({ where: isCopy, select: { id: true, title: true } }))
        ?? await findBySource(url, userId, recipe);
    if (saved) return { recipeId: saved.id, title: saved.title };
    if (!recipe || !id || !isCopy) return null;

    // Черновик уже есть — не трогаем: в нём могли быть правки
    const existing = await prisma.draft.findFirst({ where: isCopy, select: { id: true, title: true } });
    if (existing) return { draftId: existing.id, title: existing.title };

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

    // Два нажатия сразу: второе получит черновик первого
    const draft = await retryOnConflict(() => prisma.draft.upsert({
        where: { id },
        update: {},
        create: {
            id, userId, title: recipe.title, origin: "manual", source: recipe.source, importKind: "url", copiedFrom: recipe.id,
            data: data as unknown as Prisma.InputJsonValue,
        },
        select: { id: true, title: true },
    }));
    return { draftId: draft.id, title: draft.title };
}
