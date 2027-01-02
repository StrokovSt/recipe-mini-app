import type { Part } from "@google/genai";

import { ErrorCode, type Ingredient, type IngredientGroup, RECIPE_LIMITS, UNIT_CODES, type UnitCode } from "@recipe/common";

import cloudinary, { LIMIT_IMAGE_SIZE, UPLOAD_FOLDER } from "../api/cloudinary";
import { generateJson, isBadRequest, STRONG_MODEL, toVideoPart } from "../api/gemeni";
import { CONTAINS, type Contains } from "../config/foods";
import { ImportError, isImportError } from "../lib/importError";
import prisma from "../lib/prisma";
import { safeHttp } from "../lib/safeHttp";
import {
    amountsPrompt,
    amountsSchema,
    cookingCheckPrompt,
    cookingCheckSchema,
    NUTRITION_BASES,
    type PromptContext,
    recipeImagePrompt,
    recipePrompt,
    recipeSchema,
    recipeVideoPrompt,
} from "../prompts/recipe";
import { MediaItem, ParsedRecipeAI } from "../types/pinterest";
import { clipText, splitText } from "../utils/fitText";
import { formatIngredient } from "../utils/formatIngredient";
import { extractDescription, extractMedia, extractText, fetchPage } from "../utils/scraper";
import { alertAdmin } from "./alerts";
import { downloadBotFile } from "./botApi";
import { cleanUpFiles } from "./media";
import { type Nutrition, weighDish } from "./nutrition";
import { extractPin, fetchCaptions, isPinterestUrl, pinToText, toPlayableVideo } from "./pinterest";
import { downloadSocialVideo, fetchSocialPost, getSocialVideoUrl, type SocialPost } from "./socialVideo";
import { extractPost, getPostWidgetUrl } from "./telegram";
import { getFallbackCategory } from "./userDefaults";
import { hasRoomForVideo, storeVideo, storeVideoFrame } from "./videoStorage";
import { fetchYoutubeVideo, getYoutubeId, youtubeToText } from "./youtube";

// Видео длиннее ~3 минут (720p) в Gemini не отправляем
const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
// Ролики YouTube длиннее часа ИИ не смотрит: рецепт берём только из описания
const MAX_YOUTUBE_SECONDS = 60 * 60;
// Ролики TikTok и Instagram длиннее десяти минут не качаем: рецепт берём только из подписи
const MAX_SOCIAL_SECONDS = 10 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;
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
    contains?: unknown;
    oven?: unknown;
    nutritionPer?: unknown;
}

interface UserSection {
    id: string;
    name: string;
    // Базовый раздел или тег: его смысл известен, поэтому сверяем его с составом
    baseKey: string | null;
}

export interface UserLists {
    categories: UserSection[];
    tags: UserSection[];
    fallbackCategoryId: string;
}

// Распознанный рецепт до проверки: что ИИ заметил в составе и на сколько указано КБЖУ
interface Recognized extends ParsedRecipeAI {
    contains: Contains[];
    oven: boolean;
    nutritionPer: (typeof NUTRITION_BASES)[number];
}

export async function parseRecipeFromUrl(url: string, userId: string, language: string) {
    const youtubeId = getYoutubeId(url);
    if (youtubeId) return parseYoutube(youtubeId, userId, language);

    const socialUrl = getSocialVideoUrl(url);
    if (socialUrl) return parseSocialVideo(socialUrl, userId, language);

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
    const [completed, cover] = await Promise.all([complete(recipe, lists), storeImage(media.find((item) => item.type === "image")?.url ?? null)]);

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
        isWeak(fromText) && video.duration > 0 && video.duration <= MAX_YOUTUBE_SECONDS && (fromText || (await mayShowCooking(text, video.cover)))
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

    const [recipe, cover] = await Promise.all([complete(found, lists), storeImage(video.cover)]);

    return { ...recipe, title: recipe.title || clipText(video.title, RECIPE_LIMITS.title), media: toMediaList(cover, null) };
}

// TikTok и Instagram: сначала подпись. Если рецепта в ней нет, он неполный или количества «на глаз» — ИИ смотрит ролик
// вместе с подписью. Ролик сохраняем в рецепте: встроить его по ссылке в статью Telegraph нельзя
async function parseSocialVideo(url: string, userId: string, language: string) {
    let post: SocialPost;
    try {
        post = await fetchSocialPost(url);
    } catch (error) {
        console.warn("yt-dlp не открыл ролик:", error instanceof Error ? error.message : error);
        // Соцсеть могла закрыть доступ всему серверу: сам человек с этим ничего не сделает
        alertAdmin("yt-dlp", "Ролик TikTok или Instagram не открылся", error);
        return parseCaption(url, userId, language);
    }

    const { description, cover, video } = post;
    const lists = await getUserLists(userId, language);
    const context = toPromptContext(lists, language);
    const isTooLong = post.duration > MAX_SOCIAL_SECONDS;
    // Качаем один раз: и для ИИ, и для рецепта
    let file: ReturnType<typeof downloadSocialVideo> | null = null;
    const download = video && !isTooLong ? () => (file ??= downloadSocialVideo(video, MAX_VIDEO_BYTES)) : null;

    const fromText = await recognizePost(description, video ? null : cover, context, lists).catch((error) => {
        if (video && isNotFound(error)) return null;
        throw error;
    });
    const fromVideo =
        download && isWeak(fromText) && (fromText || (await mayShowCooking(description, cover)))
            ? await recognizeSocialVideo(download, description, context, lists).catch((error) => {
                  // Рецепт из подписи уже есть — ошибка видео импорт не ломает
                  if (!fromText) throw error;
                  console.warn("Не удалось распознать ролик:", error instanceof Error ? error.message : error);
                  return null;
              })
            : null;

    const found = pickBetter(fromText, fromVideo);
    if (!found && isTooLong) throw new ImportError(ErrorCode.VIDEO_TOO_LONG);
    if (!found) throw notFound();

    const [recipe, image, videoUrl] = await Promise.all([
        complete(found, lists),
        storeImage(cover),
        download ? saveVideo(async () => (await download()).data) : null,
    ]);
    const coverUrl = image ?? (videoUrl && (await storeVideoFrame(videoUrl)));
    return { ...recipe, media: toMediaList(coverUrl, videoUrl) };
}

async function recognizeSocialVideo(download: () => ReturnType<typeof downloadSocialVideo>, text: string, context: PromptContext, lists: UserLists) {
    const { data, mimeType } = await download().catch(toSourceError);
    const { part, remove } = await toVideoPart(data, mimeType);

    try {
        return normalizeRecipe(await generateFromVideoPart(part, text, context), lists);
    } finally {
        await remove();
    }
}

// Запасной путь без yt-dlp: Instagram кладёт подпись в описание для предпросмотра ссылок.
// Рецепта в ней нет — это не значит, что его нет в ролике, поэтому говорим, что не открылась ссылка
async function parseCaption(url: string, userId: string, language: string) {
    const html = await fetchPage(url).catch(toSourceError);
    const text = extractDescription(html);
    if (text.length < MIN_TEXT_LENGTH) throw new ImportError(ErrorCode.SOURCE_UNAVAILABLE, "Ролик не открылся, подписи нет");

    const lists = await getUserLists(userId, language);
    const found = await recognizeText(text, toPromptContext(lists, language), lists).catch((error) => {
        if (isNotFound(error)) throw new ImportError(ErrorCode.SOURCE_UNAVAILABLE, "Ролик не открылся, в подписи нет рецепта");
        throw error;
    });
    const image = extractMedia(html, url).find((item) => item.type === "image")?.url ?? null;
    const [recipe, cover] = await Promise.all([complete(found, lists), storeImage(image)]);

    return { ...recipe, media: toMediaList(cover, null) };
}

// Пост Telegram: рецепт в тексте, а если его там нет — на картинке. Картинка становится обложкой
async function parseTelegramPost(widgetUrl: string, userId: string, language: string) {
    const { text, image } = extractPost(await fetchPage(widgetUrl).catch(toSourceError));
    const lists = await getUserLists(userId, language);
    const found = await recognizePost(text, image, toPromptContext(lists, language), lists);
    const [recipe, cover] = await Promise.all([complete(found, lists), storeImage(image)]);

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

    const fromVideo = video && isWeak(fromText) && (fromText || (await mayShowCooking(text, pin.cover))) ? await recognizeVideo(video, text, context, lists, !!fromText) : null;
    const found = pickBetter(fromText, fromVideo);
    // Обложку заливаем только после распознавания, чтобы при ошибке не оставлять файлы в Cloudinary.
    // Досчёт количеств и КБЖУ не падает, поэтому заливаем параллельно с ним
    const [recipe, cover] = await Promise.all([found ? complete(found, lists) : emptyRecipe(lists), storeImage(pin.cover)]);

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
const pickBetter = (first: Recognized | null, second: Recognized | null) => (score(second) > score(first) ? second : first);

// «200 г», «2 ст. л.», «1 cup», «½ tsp»: количество с единицей в исходном тексте
const QUANTITY_PATTERN = /[\d½¼¾⅓⅔]\s*(?:г|гр|кг|мл|л|ст|ч|шт|стак|зуб|g|kg|ml|l|oz|lb|cups?|tbsp|tsp|pcs|cloves?)(?![\p{L}])/giu;

const countQuantities = (text: string) => text.match(QUANTITY_PATTERN)?.length ?? 0;

// Текст → рецепт. Быстрая модель пропустила количества, которые в тексте есть, — вторая попытка на сильной
async function recognizeText(text: string, context: PromptContext, lists: UserLists) {
    const parts = [{ text: recipePrompt(text, context) }];
    const recognizeStrong = async () => normalizeRecipe(await generateRecipe(parts, context, { step: "text-strong", model: STRONG_MODEL }), lists);

    let fast: Recognized;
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

// Для проверки точности (scripts/check-recipes.ts): ответ ИИ как есть и он же после наших подсчётов и сверок
export async function checkText(text: string, lists: UserLists, language: string) {
    const recognized = await recognizeText(text, toPromptContext(lists, language), lists);
    return { recognized, completed: await complete(recognized, lists) };
}

// Рецепта в подписи нет: прежде чем смотреть ролик, быстрая модель решает по подписи и обложке, может ли он быть про еду.
// Отказываем, только когда она уверена. Проверка не удалась — смотрим: терять рецепт хуже, чем заплатить за лишний ролик
async function mayShowCooking(text: string, cover: string | null) {
    try {
        const image = cover ? await downloadFile(cover).catch(() => null) : null;
        if (!image && !text) return true;

        const parts: Part[] = [{ text: cookingCheckPrompt(text) }, ...(image ? [{ inlineData: { mimeType: image.mimeType, data: image.base64 } }] : [])];
        const { cooking } = await generateJson<{ cooking?: unknown }>({ parts, schema: cookingCheckSchema, step: "check" });
        return cooking !== "no";
    } catch (error) {
        console.warn("Не удалось проверить, про еду ли ролик:", error instanceof Error ? error.message : error);
        return true;
    }
}

// Видео → рецепт. Ошибка импорт не ломает: остаётся то, что нашлось в тексте.
// В тексте рецепта нет, а ИИ не ответил — это сбой: иначе сохранился бы пустой рецепт, и человек решил бы, что рецепта нет в ролике
async function recognizeVideo(url: string, text: string, context: PromptContext, lists: UserLists, hasRecipe: boolean) {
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
        if (!hasRecipe && isAiFailure(error)) throw error;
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

// Видео смотрит сильная модель: быстрая пропускает шаги и количества. Но когда сильная перегружена, быстрая лучше, чем ничего.
// text — подпись, описание или субтитры
async function generateFromVideoPart(video: Part, text: string, context: PromptContext) {
    const parts = [video, { text: recipeVideoPrompt(context, text) }];

    try {
        return await watchVideo(parts, context, { step: "video", model: STRONG_MODEL });
    } catch (error) {
        if (!isAiFailure(error)) throw error;

        console.warn("Сильная модель не посмотрела видео, пробуем быструю:", error instanceof Error ? error.message : error);
        return watchVideo(parts, context, { step: "video-fast" });
    }
}

async function watchVideo(parts: Part[], context: PromptContext, request: RecipeRequest) {
    try {
        return await generateRecipe(parts, context, { ...request, lowResolution: true });
    } catch (error) {
        if (!isBadRequest(error)) throw error;

        // Не каждая модель принимает низкое разрешение видео
        console.warn("Gemini не принял видео в низком разрешении, отправляем в обычном");
        return generateRecipe(parts, context, request);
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
    return recognizeImage(base64, mimeType, context, lists);
}

// В источнике нет рецепта
const notFound = () => new ImportError(ErrorCode.PARSE_FAILED, "Рецепт не найден");

const isNotFound = (error: unknown) => isImportError(error, ErrorCode.PARSE_FAILED);

// Gemini перегружен или закончился лимит: про сам ролик это ничего не говорит
const isAiFailure = (error: unknown) => isImportError(error, ErrorCode.AI_UNAVAILABLE) || isImportError(error, ErrorCode.AI_QUOTA_EXCEEDED);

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
        const recipe = await complete(await recognizeImage(base64, mimeType, toPromptContext(lists, language), lists), lists);
        return { ...recipe, media: [], sourceImage: await stored };
    } catch (error) {
        void stored.then((url) => url && cleanUpFiles([url]));
        throw error;
    }
}

// Ролик из соцсети или из поста, который переслали боту. Не вышло или место кончается — рецепт остаётся без него
async function saveVideo(download: () => Promise<Buffer>) {
    try {
        if (!(await hasRoomForVideo())) {
            console.warn("Ролик не сохранён: лимит Cloudinary почти израсходован");
            alertAdmin("video-room", "Место для видео в Cloudinary кончается: новые рецепты сохраняются без роликов", undefined, DAY_MS);
            return null;
        }
        return await storeVideo(await download());
    } catch (error) {
        console.warn("Не удалось сохранить ролик:", error instanceof Error ? error.message : error);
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
        video = videoFileId ? saveVideo(() => downloadBotFile(videoFileId)) : null;
        const [recipe, videoUrl, imageUrl] = await Promise.all([complete(found, lists), video, cover]);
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
        prisma.category.findMany({ where: { userId }, select: { id: true, name: true, baseKey: true } }),
        prisma.tag.findMany({ where: { userId }, select: { id: true, name: true, baseKey: true } }),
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
function normalizeRecipe(raw: RawRecipeAI, lists: UserLists): Recognized {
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
        contains: CONTAINS.filter((part) => Array.isArray(raw.contains) && raw.contains.includes(part)),
        oven: raw.oven === true,
        nutritionPer: NUTRITION_BASES.find((base) => base === raw.nutritionPer) ?? "estimate",
    };
}

// Доводим рецепт: сначала недостающие количества, потом вес (ему количества нужны), а по нему КБЖУ и проверка раздела и тегов
async function complete(recognized: Recognized, lists: UserLists): Promise<ParsedRecipeAI> {
    const { contains, oven, nutritionPer, ...recipe } = await withAmounts(recognized);
    const dish = await weighDish(recipe.title, allItems(recipe));

    return {
        ...recipe,
        ...getNutrition(recipe, nutritionPer, dish?.missing.length ? null : dish),
        ...checkSections(recipe, new Set([...contains, ...(dish?.contains ?? [])]), oven, lists),
    };
}

const EMPTY_NUTRITION = { calories: null, protein: null, fat: null, carbs: null };

// КБЖУ на порцию. Делим и пересчитываем сами. Своя оценка ИИ остаётся, только когда взвесить ингредиенты не вышло
function getNutrition(recipe: ParsedRecipeAI, base: Recognized["nutritionPer"], dish: { total: Nutrition; grams: number } | null) {
    const { calories, protein, fat, carbs, servings } = recipe;
    const perServing = (values: { [Key in keyof Nutrition]: number | null }, share: number) => ({
        calories: toNutrition((values.calories ?? 0) * share),
        protein: toNutrition((values.protein ?? 0) * share),
        fat: toNutrition((values.fat ?? 0) * share),
        carbs: toNutrition((values.carbs ?? 0) * share),
    });
    const stated = { calories, protein, fat, carbs };
    const isStated = base !== "estimate" && calories !== null;

    if (isStated && base === "serving") return stated;
    if (isStated && base === "dish" && servings) return perServing(stated, 1 / servings);
    if (isStated && base === "100g" && servings && dish) return perServing(stated, dish.grams / 100 / servings);
    if (dish && servings) return perServing(dish.total, 1 / servings);
    // Число из источника на 100 г или на всё блюдо выдавать за порцию нельзя
    return isStated ? EMPTY_NUTRITION : stated;
}

// С чем базовый раздел или тег несовместим
const FORBIDDEN: Record<string, Contains[]> = {
    vegan: ["meat", "fish", "eggs", "dairy", "honey", "gelatin"],
    Veg: ["meat", "fish", "gelatin"],
    sugarFree: ["sugar", "honey"],
};

// Дольше этого — уже не «быстро», как и в промпте
const QUICK_MINUTES = 30;

// ИИ может поставить «веганское» пирогу с яйцами. Снимаем то, что противоречит составу.
// Свои и переименованные разделы и теги не трогаем: их смысл знает только человек
function checkSections({ categoryId, tags, prepTime, cookTime }: ParsedRecipeAI, contains: Set<Contains>, oven: boolean, lists: UserLists) {
    const minutes = (prepTime ?? 0) + (cookTime ?? 0);
    const fits = ({ baseKey }: UserSection) =>
        !baseKey || !((baseKey === "noBake" && oven) || (baseKey === "quick" && minutes > QUICK_MINUTES) || FORBIDDEN[baseKey]?.some((part) => contains.has(part)));
    const category = lists.categories.find(({ id }) => id === categoryId);

    return {
        categoryId: category && !fits(category) ? lists.fallbackCategoryId : categoryId,
        tags: tags.filter((id) => lists.tags.some((tag) => tag.id === id && fits(tag))),
    };
}

// ИИ оставил ингредиенты без количества — оцениваем их отдельным запросом и помечаем «~». Не вышло — оставляем пустыми
async function withAmounts(recipe: Recognized): Promise<Recognized> {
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

interface RecipeRequest {
    step: string;
    model?: string;
    lowResolution?: boolean;
}

const generateRecipe = (parts: Part[], context: PromptContext, { step, model, lowResolution }: RecipeRequest) =>
    generateJson<RawRecipeAI>({ parts, schema: recipeSchema(context), model, lowResolution, step });

// Фото → рецепт. Мелкий или рукописный текст быстрая модель читает хуже: рецепт неполный или не нашёлся — пробуем сильную
async function recognizeImage(base64: string, mimeType: string, context: PromptContext, lists: UserLists) {
    const parts = [{ inlineData: { mimeType, data: base64 } }, { text: recipeImagePrompt(context) }];
    const recognizeWith = async (request: RecipeRequest) => normalizeRecipe(await generateRecipe(parts, context, request), lists);

    let fast: Recognized | null = null;
    let fastError: unknown;
    try {
        fast = await recognizeWith({ step: "image" });
        if (!isWeak(fast)) return fast;
    } catch (error) {
        // Сам файл битый: сильная модель его тоже не прочитает
        if (isBadRequest(error)) throw error;
        fastError = error;
    }

    try {
        return pickBetter(fast, await recognizeWith({ step: "image-strong", model: STRONG_MODEL }))!;
    } catch (error) {
        console.warn("Вторая попытка распознать фото не удалась:", error instanceof Error ? error.message : error);
        if (fast) return fast;
        throw fastError;
    }
}
