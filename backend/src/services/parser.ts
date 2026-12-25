import type { Part } from "@google/genai";

import { ErrorCode, type Ingredient, type IngredientGroup, RECIPE_LIMITS, UNIT_CODES, type UnitCode } from "@recipe/common";

import cloudinary, { LIMIT_IMAGE_SIZE, UPLOAD_FOLDER } from "../api/cloudinary";
import { generateJson, isBadRequest, STRONG_MODEL, toVideoPart } from "../api/gemeni";
import { ImportError, isImportError } from "../lib/importError";
import prisma from "../lib/prisma";
import { safeHttp } from "../lib/safeHttp";
import {
    amountsPrompt,
    amountsSchema,
    nutritionPrompt,
    nutritionSchema,
    type PromptContext,
    recipeImagePrompt,
    recipePrompt,
    recipeSchema,
    recipeVideoPrompt,
} from "../prompts/recipe";
import { MediaItem, ParsedRecipeAI } from "../types/pinterest";
import { clipText, splitText } from "../utils/fitText";
import { formatIngredient } from "../utils/formatIngredient";
import { extractMedia, extractText, fetchPage } from "../utils/scraper";
import { downloadBotFile } from "./botApi";
import { cleanUpFiles } from "./media";
import { extractPin, fetchCaptions, isPinterestUrl, pinToText, toPlayableVideo } from "./pinterest";
import { extractPost, getPostWidgetUrl } from "./telegram";
import { getFallbackCategory } from "./userDefaults";
import { hasRoomForVideo, storeVideo, storeVideoFrame } from "./videoStorage";
import { fetchYoutubeVideo, getYoutubeId, youtubeToText } from "./youtube";

// Видео длиннее ~3 минут (720p) в Gemini не отправляем
const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
// Ролики YouTube длиннее часа ИИ не смотрит: рецепт берём только из описания
const MAX_YOUTUBE_SECONDS = 60 * 60;
// Короче этого в тексте рецепта быть не может
const MIN_TEXT_LENGTH = 50;
// Больше такой доли ингредиентов без количества или с количеством «на глаз» — результат слабый
const WEAK_SHARE = 1 / 3;

// Ответ Gemini как есть: категория и теги — названия, поля могут быть не того типа
interface RawRecipeAI {
    title?: unknown;
    description?: unknown;
    category?: unknown;
    ingredients?: unknown;
    steps?: unknown;
    prepTime?: unknown;
    cookTime?: unknown;
    servings?: unknown;
    calories?: unknown;
    protein?: unknown;
    fat?: unknown;
    carbs?: unknown;
    tags?: unknown;
}

interface UserLists {
    categories: { id: string; name: string }[];
    tags: { id: string; name: string }[];
    fallbackCategoryId: string;
}

export async function parseRecipeFromUrl(url: string, userId: string, language: string) {
    const youtubeId = getYoutubeId(url);
    if (youtubeId) return parseYoutube(youtubeId, userId, language);

    const postWidgetUrl = getPostWidgetUrl(url);
    if (postWidgetUrl) return parseTelegramPost(postWidgetUrl, userId, language);

    // Страница не открылась: закрыта, удалена, сайт не отвечает или не пускает
    const html = await fetchPage(url).catch(toSourceError);

    if (isPinterestUrl(url)) return parsePin(html, userId, language);

    const text = extractText(html);

    if (!text || text.length < MIN_TEXT_LENGTH) {
        throw notFound();
    }

    const lists = await getUserLists(userId, language);
    const recipe = await recognizeText(text, toPromptContext(lists, language), lists);
    const media = extractMedia(html, url);
    const video = media.find((item) => item.type === "video")?.url ?? null;
    // Обложка заливается, пока ИИ досчитывает количества и КБЖУ
    const [completed, cover] = await Promise.all([complete(recipe), storeImage(media.find((item) => item.type === "image")?.url ?? null)]);

    return { ...completed, media: toMediaList(cover, video) };
}

// YouTube: сначала описание под роликом и комментарии автора, там часто лежит весь рецепт. Если рецепт из него неполный
// или количества «на глаз» — ИИ смотрит сам ролик вместе с описанием. Видео в рецепт не кладём: ссылка остаётся в источнике
async function parseYoutube(id: string, userId: string, language: string) {
    const video = await fetchYoutubeVideo(id);
    const text = youtubeToText(video);
    const lists = await getUserLists(userId, language);
    const context = toPromptContext(lists, language);

    const fromText =
        video.description.length + video.comments.length >= MIN_TEXT_LENGTH
            ? await recognizeText(text, context, lists).catch((error) => {
                  if (isNotFound(error)) return null;
                  throw error;
              })
            : null;

    // Длительность неизвестна (0) — ролик не отправляем: можно случайно оплатить разбор часового видео
    const fromVideo =
        isWeak(fromText) && video.duration > 0 && video.duration <= MAX_YOUTUBE_SECONDS
            ? await generateFromVideoPart({ fileData: { fileUri: video.url } }, text, context)
                  .then((raw) => normalizeRecipe(raw, lists))
                  .catch((error) => {
                      // Рецепт из описания уже есть — ошибка видео импорт не ломает
                      if (!fromText) throw error;
                      console.warn("Не удалось распознать видео YouTube:", error instanceof Error ? error.message : error);
                      return null;
                  })
            : null;

    const found = pickBetter(fromText, fromVideo);
    // Рецепта нет в описании, а ролик слишком длинный, чтобы его смотреть
    if (!found && video.duration > MAX_YOUTUBE_SECONDS) throw new ImportError(ErrorCode.VIDEO_TOO_LONG);
    if (!found) throw notFound();

    const [recipe, cover] = await Promise.all([complete(found), storeImage(video.cover)]);

    return { ...recipe, title: recipe.title || clipText(video.title, RECIPE_LIMITS.title), media: toMediaList(cover, null) };
}

// Пост Telegram: рецепт в тексте, а если его там нет — на картинке. Картинка становится обложкой
async function parseTelegramPost(widgetUrl: string, userId: string, language: string) {
    const { text, image } = extractPost(await fetchPage(widgetUrl).catch(toSourceError));
    const lists = await getUserLists(userId, language);
    const found = await recognizePost(text, image, toPromptContext(lists, language), lists);
    const [recipe, cover] = await Promise.all([complete(found), storeImage(image)]);

    return { ...recipe, media: toMediaList(cover, null) };
}

// Пин: название, описание и субтитры видео → ИИ. Если рецепт из текста неполный или количества в нём «на глаз» —
// ИИ смотрит само видео вместе с этим текстом.
// Видео и превью берём всегда: пин с видео без рецепта сохраняется как рецепт-видео с пустыми ингредиентами и шагами
async function parsePin(html: string, userId: string, language: string) {
    const pin = extractPin(html);
    const [captions, video] = await Promise.all([
        pin.captionsUrl ? fetchCaptions(pin.captionsUrl) : "",
        pin.video ? toPlayableVideo(pin.video) : null,
    ]);
    const text = pinToText(pin, captions);
    const lists = await getUserLists(userId, language);
    const context = toPromptContext(lists, language);

    const fromText = await recognizePost(text, video ? null : pin.cover, context, lists).catch((error) => {
        if (video && isNotFound(error)) return null;
        throw error;
    });

    const fromVideo = video && isWeak(fromText) ? await recognizeVideo(video, text, context, lists) : null;
    const found = pickBetter(fromText, fromVideo);
    // Обложку заливаем только после распознавания, чтобы при ошибке не оставлять файлы в Cloudinary.
    // Досчёт количеств и КБЖУ не падает, поэтому заливаем параллельно с ним
    const [recipe, cover] = await Promise.all([found ? complete(found) : emptyRecipe(lists), storeImage(pin.cover)]);

    return { ...recipe, title: recipe.title || clipText(pin.title, RECIPE_LIMITS.title), media: toMediaList(cover, video) };
}

const allItems = (recipe: ParsedRecipeAI) => recipe.ingredients.flatMap((group) => group.items);

// Ингредиент без точного количества: пусто или оценка ИИ. «По вкусу» количеством не считается
const isVague = (item: Ingredient) => item.unit !== "to_taste" && (item.amount === null || !!item.approx);

const vagueShare = (recipe: ParsedRecipeAI) => {
    const items = allItems(recipe).filter((item) => item.unit !== "to_taste");
    return items.length ? items.filter(isVague).length / items.length : 0;
};

// Слабый результат: нет ингредиентов или шагов, либо у многих ингредиентов нет точного количества
const isWeak = (recipe: ParsedRecipeAI | null) =>
    !recipe || recipe.ingredients.length === 0 || recipe.steps.length === 0 || vagueShare(recipe) > WEAK_SHARE;

// Чем полнее рецепт и чем больше точных количеств, тем выше оценка
const score = (recipe: ParsedRecipeAI | null) =>
    recipe ? (recipe.ingredients.length ? 2 : 0) + (recipe.steps.length ? 2 : 0) + (1 - vagueShare(recipe)) : -1;

// При равной оценке остаётся первый
const pickBetter = (first: ParsedRecipeAI | null, second: ParsedRecipeAI | null) => (score(second) > score(first) ? second : first);

// «200 г», «2 ст. л.», «1 cup», «½ tsp»: количество с единицей в исходном тексте
const QUANTITY_PATTERN = /[\d½¼¾⅓⅔]\s*(?:г|гр|кг|мл|л|ст|ч|шт|стак|зуб|g|kg|ml|l|oz|lb|cups?|tbsp|tsp|pcs|cloves?)(?![\p{L}])/giu;

const countQuantities = (text: string) => text.match(QUANTITY_PATTERN)?.length ?? 0;

// Текст → рецепт. Быстрая модель пропустила количества, которые в тексте есть, — вторая попытка на сильной
async function recognizeText(text: string, context: PromptContext, lists: UserLists) {
    const parts = [{ text: recipePrompt(text, context) }];
    const recognizeStrong = async () => normalizeRecipe(await generateRecipe(parts, context, { step: "text-strong", model: STRONG_MODEL }), lists);

    let fast: ParsedRecipeAI;
    try {
        fast = normalizeRecipe(await generateRecipe(parts, context, { step: "text" }), lists);
    } catch (error) {
        // Быстрая модель перегружена или отвечает мусором: у сильной свои квота и нагрузка
        if (isNotFound(error)) throw error;
        console.warn("Быстрая модель не ответила, пробуем сильную:", error instanceof Error ? error.message : error);
        return recognizeStrong();
    }

    const missed = allItems(fast).filter(isVague).length;
    if (!isWeak(fast) || countQuantities(text) < missed) return fast;

    try {
        return pickBetter(fast, await recognizeStrong()) ?? fast;
    } catch (error) {
        console.warn("Вторая попытка распознавания не удалась:", error instanceof Error ? error.message : error);
        return fast;
    }
}

// Видео → рецепт. Любая ошибка импорт не ломает: остаётся то, что нашлось в тексте
async function recognizeVideo(url: string, text: string, context: PromptContext, lists: UserLists) {
    // HLS (.m3u8) Gemini не читает
    if (!url.endsWith(".mp4")) return null;

    try {
        // Размер узнать не вышло (хостинг видео отвечает медленно) — пробуем скачать, лишнее отсечёт maxContentLength
        const size = await safeHttp
            .head(url, { timeout: 15000 })
            .then(({ headers }) => Number(headers["content-length"]) || 0)
            .catch(() => 0);
        if (size > MAX_VIDEO_BYTES) return null;

        return normalizeRecipe(await generateFromVideo(url, text, context), lists);
    } catch (error) {
        console.warn("Не удалось распознать видео:", error instanceof Error ? error.message : error);
        return null;
    }
}

// Видео скачиваем сами и отдаём Gemini файлом: по чужой ссылке он его не открывает
async function generateFromVideo(url: string, text: string, context: PromptContext) {
    const { data } = await safeHttp.get<ArrayBuffer>(url, { responseType: "arraybuffer", timeout: 60000, maxContentLength: MAX_VIDEO_BYTES });
    const { part, remove } = await toVideoPart(Buffer.from(data), "video/mp4");

    try {
        return await generateFromVideoPart(part, text, context);
    } finally {
        await remove();
    }
}

// Видео смотрит сильная модель: быстрая пропускает шаги и количества. text — подпись, описание или субтитры
async function generateFromVideoPart(video: Part, text: string, context: PromptContext) {
    const parts = [video, { text: recipeVideoPrompt(context, text) }];

    try {
        return await generateRecipe(parts, context, { step: "video", model: STRONG_MODEL, lowResolution: true });
    } catch (error) {
        if (!isBadRequest(error)) throw error;

        // Не каждая модель принимает низкое разрешение видео
        console.warn("Gemini не принял видео в низком разрешении, отправляем в обычном");
        return generateRecipe(parts, context, { step: "video", model: STRONG_MODEL });
    }
}

// Сначала текст пина или поста. Если рецепта в нём нет — картинка: часто рецепт написан прямо на ней
async function recognizePost(text: string, image: string | null, context: PromptContext, lists: UserLists) {
    if (text.length >= MIN_TEXT_LENGTH) {
        try {
            return await recognizeText(text, context, lists);
        } catch (error) {
            if (!image || !isNotFound(error)) throw error;
        }
    }

    if (!image) throw notFound();

    const { base64, mimeType } = await downloadFile(image);
    return normalizeRecipe(await generateFromImage(base64, mimeType, context), lists);
}

// В источнике нет рецепта
const notFound = () => new ImportError(ErrorCode.PARSE_FAILED, "Рецепт не найден");

const isNotFound = (error: unknown) => isImportError(error, ErrorCode.PARSE_FAILED);

const emptyRecipe = (lists: UserLists): ParsedRecipeAI => ({
    title: "",
    description: null,
    categoryId: lists.fallbackCategoryId,
    ingredients: [],
    steps: [],
    prepTime: null,
    cookTime: null,
    servings: null,
    calories: null,
    protein: null,
    fat: null,
    carbs: null,
    tags: [],
});

// Страница или файл не открылись. Ошибку, у которой уже есть код, не меняем
const toSourceError = (error: unknown): never => {
    if (error instanceof ImportError) throw error;
    throw new ImportError(ErrorCode.SOURCE_UNAVAILABLE, error instanceof Error ? error.message : String(error));
};

async function downloadFile(url: string) {
    const { data, headers } = await safeHttp
        .get<ArrayBuffer>(url, { responseType: "arraybuffer", timeout: 30000, maxContentLength: MAX_IMAGE_BYTES })
        .catch(toSourceError);
    const mimeType = String(headers["content-type"] ?? "image/jpeg").split(";")[0];
    return { base64: Buffer.from(data).toString("base64"), mimeType };
}

// Обложку с чужого сайта перезаливаем в Cloudinary (уменьшив до 1600 px): чужую ссылку могут удалить или заблокировать.
// Не получилось — оставляем исходную ссылку
async function storeImage(url: string | null) {
    if (!url) return null;

    try {
        const result = await cloudinary.uploader.upload(url, { folder: UPLOAD_FOLDER, transformation: [LIMIT_IMAGE_SIZE] });
        return result.secure_url;
    } catch (error) {
        console.warn("Не удалось перезалить обложку:", error instanceof Error ? error.message : error);
        return url;
    }
}

// Фото, которое прислали на распознавание или вместе с текстом. Не вышло — рецепт остаётся без него
async function storeUploadedImage({ base64, mimeType }: { base64: string; mimeType: string }) {
    try {
        const result = await cloudinary.uploader.upload(`data:${mimeType};base64,${base64}`, { folder: UPLOAD_FOLDER, transformation: [LIMIT_IMAGE_SIZE] });
        return result.secure_url;
    } catch (error) {
        console.warn("Не удалось сохранить присланное фото:", error instanceof Error ? error.message : error);
        return null;
    }
}

// В форме одна обложка и одно видео
const toMediaList = (cover: string | null, video: string | null): MediaItem[] => [
    ...(cover ? [{ url: cover, type: "image" as const }] : []),
    ...(video ? [{ url: video, type: "video" as const }] : []),
];

export async function parseRecipeFromImage(base64: string, mimeType: string, userId: string, language: string) {
    // Фото сохраняем, пока ИИ работает: с ним сверяют черновик. Рецепта на нём нет — файл не нужен
    const stored = storeUploadedImage({ base64, mimeType });

    try {
        const lists = await getUserLists(userId, language);
        const raw = await generateFromImage(base64, mimeType, toPromptContext(lists, language));
        const recipe = await complete(normalizeRecipe(raw, lists));
        return { ...recipe, media: [], sourceImage: await stored };
    } catch (error) {
        void stored.then((url) => url && cleanUpFiles([url]));
        throw error;
    }
}

// Ролик из поста, который переслали боту. Не вышло или место кончается — рецепт остаётся без него
async function storeTelegramVideo(fileId: string) {
    try {
        if (!(await hasRoomForVideo())) {
            console.warn("Ролик не сохранён: лимит Cloudinary почти израсходован");
            return null;
        }
        return await storeVideo(await downloadBotFile(fileId));
    } catch (error) {
        console.warn("Не удалось сохранить ролик из Telegram:", error instanceof Error ? error.message : error);
        return null;
    }
}

interface PostMedia {
    image?: { base64: string; mimeType: string };
    videoFileId?: string;
}

// Текст поста. Фото к посту (если есть) становится обложкой, распознаём только текст.
// Рецепта в тексте нет — фото и видео не нужны
export async function parseRecipeFromText(text: string, userId: string, language: string, { image, videoFileId }: PostMedia = {}) {
    const cover = image ? storeUploadedImage(image) : null;
    let video: Promise<string | null> | null = null;

    try {
        const lists = await getUserLists(userId, language);
        const found = await recognizeText(text, toPromptContext(lists, language), lists);
        // Ролик тяжёлый: качаем, только когда рецепт нашёлся
        video = videoFileId ? storeTelegramVideo(videoFileId) : null;
        const [recipe, videoUrl, imageUrl] = await Promise.all([complete(found), video, cover]);
        const coverUrl = imageUrl ?? (videoUrl && (await storeVideoFrame(videoUrl)));
        return { ...recipe, media: toMediaList(coverUrl, videoUrl) };
    } catch (error) {
        for (const file of [cover, video]) void file?.then((url) => url && cleanUpFiles([url]));
        throw error;
    }
}

async function getUserLists(userId: string, language: string): Promise<UserLists> {
    // Новому пользователю она заодно создаёт стандартные категории и теги, поэтому идёт первой
    const fallback = await getFallbackCategory(userId, language);

    const [categories, tags] = await Promise.all([
        prisma.category.findMany({ where: { userId }, select: { id: true, name: true } }),
        prisma.tag.findMany({ where: { userId }, select: { id: true, name: true } }),
    ]);

    return { categories, tags, fallbackCategoryId: fallback.id };
}

const toPromptContext = (lists: UserLists, language: string): PromptContext => ({
    categories: lists.categories.map((category) => category.name),
    tags: lists.tags.map((tag) => tag.name),
    language,
});

// Сравнение названий без учёта регистра и лишних пробелов
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const toText = (value: unknown) => (typeof value === "string" ? value.trim() : "");

// Число больше предела — ошибка ИИ («5000000 порций»): с ним форма рецепт не сохранит, поэтому считаем его неизвестным
const toNumber = (value: unknown, max: number) => {
    const number = typeof value === "string" ? Number(value.replace(",", ".")) : value;
    return typeof number === "number" && number > 0 && number <= max ? number : null;
};

const toInteger = (value: unknown, max: number) => {
    const number = toNumber(value, max);
    return number === null ? null : Math.round(number);
};

const toMinutes = (value: unknown) => toInteger(value, RECIPE_LIMITS.minutes);
const toNutrition = (value: unknown) => toInteger(value, RECIPE_LIMITS.nutrition);

const isUnitCode = (value: unknown): value is UnitCode =>
    typeof value === "string" && (UNIT_CODES as string[]).includes(value);

// Приводит ответ AI к формату рецепта: категория и теги — id из списков пользователя,
// неизвестная категория → «Разное», неизвестные теги и единицы отбрасываются.
// Длинное укладываем в ограничения формы, иначе черновик нельзя было бы сохранить без ручной правки
function normalizeRecipe(raw: RawRecipeAI, lists: UserLists): ParsedRecipeAI {
    const categoryName = toText(raw.category);
    const category = lists.categories.find((item) => sameName(item.name, categoryName));

    const tagNames = Array.isArray(raw.tags) ? raw.tags.map(toText) : [];
    const tags = lists.tags.filter((tag) => tagNames.some((name) => sameName(tag.name, name)));

    const groups = Array.isArray(raw.ingredients) ? raw.ingredients : [];
    const ingredients: IngredientGroup[] = groups
        .map((group) => ({
            title: toText(group?.title) || null,
            items: (Array.isArray(group?.items) ? group.items : [])
                .map((item: unknown) => {
                    const { name, amount, unit, approx } = (item ?? {}) as Record<string, unknown>;
                    const value = toNumber(amount, RECIPE_LIMITS.amount);

                    return {
                        name: clipText(toText(name), RECIPE_LIMITS.ingredientName),
                        amount: value,
                        unit: isUnitCode(unit) ? unit : null,
                        // Пометка «~» только там, где количество есть и его оценил ИИ
                        ...(approx === true && value !== null && { approx: true }),
                    };
                })
                .filter((item: Ingredient) => item.name),
        }))
        .filter((group) => group.items.length > 0);

    const steps = (Array.isArray(raw.steps) ? raw.steps : [])
        .map((step) => toText(typeof step === "object" && step ? (step as { text?: unknown }).text : step))
        .flatMap((text) => splitText(text, RECIPE_LIMITS.step))
        .map((text) => ({ text, images: [] }));

    // На картинке или странице нет рецепта: ИИ вернул пустоту, черновик открывать нечем
    if (ingredients.length === 0 && steps.length === 0) {
        throw notFound();
    }

    return {
        title: clipText(toText(raw.title), RECIPE_LIMITS.title),
        description: clipText(toText(raw.description), RECIPE_LIMITS.description) || null,
        categoryId: category?.id ?? lists.fallbackCategoryId,
        ingredients,
        steps,
        prepTime: toMinutes(raw.prepTime),
        cookTime: toMinutes(raw.cookTime),
        // «0,3 порции» округлились бы до нуля
        servings: toInteger(raw.servings, RECIPE_LIMITS.servings) || null,
        calories: toNutrition(raw.calories),
        protein: toNutrition(raw.protein),
        fat: toNutrition(raw.fat),
        carbs: toNutrition(raw.carbs),
        tags: tags.slice(0, RECIPE_LIMITS.tags).map((tag) => tag.id),
    };
}

// Доводим рецепт: сначала недостающие количества, потом КБЖУ (ему количества нужны)
const complete = async (recipe: ParsedRecipeAI) => withNutrition(await withAmounts(recipe));

// ИИ оставил ингредиенты без количества — оцениваем их отдельным запросом и помечаем «~». Не вышло — оставляем пустыми
async function withAmounts(recipe: ParsedRecipeAI): Promise<ParsedRecipeAI> {
    const items = allItems(recipe);
    const missing = items.flatMap((item, index) => (item.amount === null && item.unit !== "to_taste" ? [index + 1] : []));
    if (missing.length === 0) return recipe;

    try {
        const raw = await generateJson<{ items?: { index?: unknown; amount?: unknown; unit?: unknown }[] }>({
            parts: [{ text: amountsPrompt(recipe.title, recipe.servings, items.map((item) => formatIngredient(item)), missing) }],
            schema: amountsSchema,
            step: "amounts",
        });
        const estimates = new Map((raw.items ?? []).map((item) => [Number(item.index), item]));
        let number = 0;

        return {
            ...recipe,
            ingredients: recipe.ingredients.map((group) => ({
                ...group,
                items: group.items.map((item) => {
                    number += 1;
                    const estimate = missing.includes(number) ? estimates.get(number) : undefined;
                    const amount = toNumber(estimate?.amount, RECIPE_LIMITS.amount);
                    if (amount === null) return item;

                    return { ...item, amount, unit: isUnitCode(estimate?.unit) && estimate.unit !== "to_taste" ? estimate.unit : item.unit, approx: true };
                }),
            })),
        };
    } catch (error) {
        console.warn("Не удалось оценить количества:", error instanceof Error ? error.message : error);
        return recipe;
    }
}

// КБЖУ не пришло вместе с рецептом — досчитываем отдельным запросом. Не вышло — оставляем пустым
async function withNutrition(recipe: ParsedRecipeAI): Promise<ParsedRecipeAI> {
    if (recipe.calories !== null || recipe.ingredients.length === 0) return recipe;

    const ingredients = allItems(recipe).map((item) => formatIngredient(item));

    try {
        const raw = await generateJson<RawRecipeAI>({
            parts: [{ text: nutritionPrompt(recipe.title, recipe.servings, ingredients) }],
            schema: nutritionSchema,
            step: "nutrition",
        });
        return {
            ...recipe,
            calories: toNutrition(raw.calories),
            protein: toNutrition(raw.protein),
            fat: toNutrition(raw.fat),
            carbs: toNutrition(raw.carbs),
        };
    } catch (error) {
        console.warn("Не удалось оценить КБЖУ:", error instanceof Error ? error.message : error);
        return recipe;
    }
}

interface RecipeRequest {
    step: string;
    model?: string;
    lowResolution?: boolean;
}

const generateRecipe = (parts: Part[], context: PromptContext, { step, model, lowResolution }: RecipeRequest) =>
    generateJson<RawRecipeAI>({ parts, schema: recipeSchema(context), model, lowResolution, step });

const generateFromImage = (base64: string, mimeType: string, context: PromptContext) =>
    generateRecipe([{ inlineData: { mimeType, data: base64 } }, { text: recipeImagePrompt(context) }], context, { step: "image" });
