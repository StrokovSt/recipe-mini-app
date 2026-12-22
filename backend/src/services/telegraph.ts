import type { IngredientGroup, MediaType, RecipeStep } from "@recipe/common";

import { createPage, editPage, type TelegraphAuthor, type TelegraphContent } from "../api/telegraph";
import prisma from "../lib/prisma";
import { formatIngredient, type LabelLanguage, toLabelLanguage } from "../utils/formatIngredient";
import { getYoutubeId } from "./youtube";

interface MediaInput {
    url: string;
    type: MediaType | string;
}

export interface RecipePageData {
    title: string;
    description?: string | null;
    ingredients: IngredientGroup[];
    steps: RecipeStep[];
    prepTime?: number | null;
    cookTime?: number | null;
    servings?: number | null;
    calories?: number | null;
    protein?: number | null;
    fat?: number | null;
    carbs?: number | null;
    media?: MediaInput[];
    sourceUrl?: string;
    hideSourceVideo?: boolean;
}

// Подписи страницы на языке пользователя
const LABELS = {
    ru: {
        time: (minutes: number) => `⏱ ${minutes} мин`,
        prepCook: (prep: number, cook: number) => `⏱ ${prep} мин подготовка + ${cook} мин готовка`,
        servings: (count: number) => `👤 ${count} порц.`,
        nutrition: (kcal: number) => `🔥 ≈ ${kcal} ккал на порцию`,
        protein: "Б",
        fat: "Ж",
        carbs: "У",
        grams: "г",
        ingredients: "Ингредиенты",
        approxNote: "~ — количество оценено: в источнике его не было",
        steps: "Приготовление",
        step: (number: number) => `Шаг ${number}`,
        source: "Источник рецепта",
        save: "Сохранить себе в Kokoro",
    },
    en: {
        time: (minutes: number) => `⏱ ${minutes} min`,
        prepCook: (prep: number, cook: number) => `⏱ ${prep} min prep + ${cook} min cook`,
        servings: (count: number) => `👤 serves ${count}`,
        nutrition: (kcal: number) => `🔥 ≈ ${kcal} kcal per serving`,
        protein: "P",
        fat: "F",
        carbs: "C",
        grams: "g",
        ingredients: "Ingredients",
        approxNote: "~ — estimated amount: the source didn't give one",
        steps: "Directions",
        step: (number: number) => `Step ${number}`,
        source: "Recipe source",
        save: "Save to Kokoro",
    },
} satisfies Record<LabelLanguage, unknown>;

type Labels = (typeof LABELS)[LabelLanguage];

// Подпись под заголовком страницы: «Kokoro» со ссылкой на сайт — каждая страница, которой поделились, ведёт к приложению
const getAuthor = (): TelegraphAuthor => ({
    author_name: "Kokoro",
    ...(process.env.FRONTEND_URL && { author_url: process.env.FRONTEND_URL }),
});

// «Сохранить себе»: страница импорта приложения с уже подставленной ссылкой. Без адреса сайта ссылки нет
const getSaveUrl = (url: string) => {
    const site = process.env.FRONTEND_URL;
    return site ? `${site.replace(/\/+$/, "")}/add/import?url=${encodeURIComponent(url)}` : null;
};

const isMedia = (item: MediaInput, type: "image" | "video") => item.type === type || item.type.startsWith(`${type}/`);

// Время и порции одной строкой: «⏱ 15 мин подготовка + 30 мин готовка · 👤 4 порц.»
function buildMeta(recipe: RecipePageData, labels: Labels) {
    const { prepTime, cookTime, servings } = recipe;
    const time = prepTime && cookTime ? labels.prepCook(prepTime, cookTime) : prepTime || cookTime ? labels.time((prepTime || cookTime) as number) : null;

    return [time, servings ? labels.servings(servings) : null].filter(Boolean).join("  ·  ");
}

// КБЖУ на порцию: только если известны калории
function buildNutrition(recipe: RecipePageData, labels: Labels) {
    if (!recipe.calories) return "";

    const macros = [
        recipe.protein != null && `${labels.protein} ${recipe.protein}`,
        recipe.fat != null && `${labels.fat} ${recipe.fat}`,
        recipe.carbs != null && `${labels.carbs} ${recipe.carbs} ${labels.grams}`,
    ].filter(Boolean);

    return [labels.nutrition(recipe.calories), ...macros].join("  ·  ");
}

// Шаги без фото — нумерованным списком. Если у шагов есть фото, список прервался бы на каждой картинке и нумерация
// сбилась (у списков Telegraph нет start), поэтому тогда — абзацы с номером, под шагом его фото с подписью «Шаг N»
function buildSteps(steps: RecipeStep[], labels: Labels): TelegraphContent {
    if (steps.every((step) => step.images.length === 0)) {
        return [{ tag: "ol", children: steps.map((step) => ({ tag: "li", children: [step.text] })) }];
    }

    return steps.flatMap((step, index) => [
        { tag: "p", children: [{ tag: "b", children: [`${index + 1}.`] }, ` ${step.text}`] },
        ...step.images.map((src) => ({
            tag: "figure",
            children: [{ tag: "img", attrs: { src } }, { tag: "figcaption", children: [labels.step(index + 1)] }],
        })),
    ]);
}

// Страница рецепта: обложка с временем и порциями в подписи, описание цитатой, КБЖУ во врезке,
// ингредиенты по группам, шаги, источник и «Сохранить себе в Kokoro». Telegraph понимает только
// h3/h4, p, списки, blockquote, aside, hr, figure, ссылки и iframe-встраивания; стилей нет
function buildContent(recipe: RecipePageData, language: LabelLanguage, pageUrl?: string): TelegraphContent {
    const labels = LABELS[language];
    const content: TelegraphContent = [];
    const meta = buildMeta(recipe, labels);
    const nutrition = buildNutrition(recipe, labels);
    const image = recipe.media?.find((item) => isMedia(item, "image"));
    const video = recipe.media?.find((item) => isMedia(item, "video"));
    const candidate = video?.url ?? (recipe.hideSourceVideo ? undefined : recipe.sourceUrl);
    const youtubeUrl = candidate && getYoutubeId(candidate) ? candidate : null;

    if (image) {
        content.push({
            tag: "figure",
            children: [{ tag: "img", attrs: { src: image.url } }, ...(meta ? [{ tag: "figcaption", children: [meta] }] : [])],
        });
    }

    // Ролик YouTube — встроенным плеером Telegraph, своё видео — файлом
    if (youtubeUrl) {
        content.push({ tag: "figure", children: [{ tag: "iframe", attrs: { src: `/embed/youtube?url=${encodeURIComponent(youtubeUrl)}` } }] });
    } else if (video) {
        content.push({ tag: "figure", children: [{ tag: "video", attrs: { src: video.url } }] });
    }

    if (recipe.description) {
        content.push({ tag: "blockquote", children: [recipe.description] });
    }

    // Без обложки время и порции некуда подписать — они идут во врезку вместе с КБЖУ
    const summary = [image ? "" : meta, nutrition].filter(Boolean);
    if (summary.length > 0) {
        content.push({ tag: "aside", children: summary.flatMap((line, index) => (index ? [{ tag: "br" }, line] : [line])) });
    }

    if (recipe.ingredients.length > 0) {
        content.push({ tag: "hr" }, { tag: "h3", children: [labels.ingredients] });

        for (const group of recipe.ingredients) {
            if (group.title) content.push({ tag: "h4", children: [group.title] });
            content.push({ tag: "ul", children: group.items.map((item) => ({ tag: "li", children: [formatIngredient(item, language)] })) });
        }

        if (recipe.ingredients.some((group) => group.items.some((item) => item.approx))) {
            content.push({ tag: "p", children: [{ tag: "i", children: [labels.approxNote] }] });
        }
    }

    if (recipe.steps.length > 0) {
        content.push({ tag: "hr" }, { tag: "h3", children: [labels.steps] }, ...buildSteps(recipe.steps, labels));
    }

    // Источник и «Сохранить себе»: получатель открывает импорт в Kokoro с исходной ссылкой, а без неё — с этой страницей
    const saveUrl = getSaveUrl(recipe.sourceUrl || pageUrl || "");
    const links = [
        recipe.sourceUrl ? { tag: "a", attrs: { href: recipe.sourceUrl }, children: [labels.source] } : null,
        saveUrl && (recipe.sourceUrl || pageUrl) ? { tag: "a", attrs: { href: saveUrl }, children: [`📥 ${labels.save}`] } : null,
    ].filter((link) => link !== null);

    if (links.length > 0) {
        content.push({ tag: "hr" }, ...links.map((link) => ({ tag: "p", children: [link] })));
    }

    return content;
}

const hasText = (content: TelegraphContent): boolean =>
    content.some((node) => (typeof node === "string" ? node.trim() !== "" : hasText(node.children ?? [])));

// Нет pageUrl — новая страница. Есть (правка рецепта) — обновляем ту же страницу,
// чтобы ссылка, которой уже поделились, показывала свежую версию. language — язык пользователя
export async function publishRecipeToTelegraph(recipe: RecipePageData, language: string, pageUrl?: string | null): Promise<string> {
    const accessToken = process.env.TELEGRAPH_TOKEN;
    if (!accessToken) throw new Error("TELEGRAPH_TOKEN не задан");

    const labelLanguage = toLabelLanguage(language);
    const author = getAuthor();
    const edit = (url: string) =>
        editPage(accessToken, new URL(url).pathname.slice(1), recipe.title, buildContent(recipe, labelLanguage, url), author);

    if (pageUrl) return (await edit(pageUrl)).url;

    // Telegraph требует содержимое страницы, а в рецепте может быть одно название или фото. Тогда пишем в неё название
    const content = buildContent(recipe, labelLanguage);
    const page = await createPage(accessToken, recipe.title, hasText(content) ? content : [...content, { tag: "p", children: [recipe.title] }], author);

    // Рецепт без источника: адрес страницы известен только после создания, а «Сохранить себе» ведёт на неё саму —
    // дописываем ссылку второй правкой. Не вышло — страница остаётся без этой ссылки
    if (!recipe.sourceUrl && getSaveUrl(page.url)) {
        await edit(page.url).catch((error) => console.warn("Не удалось добавить ссылку «Сохранить себе»:", error instanceof Error ? error.message : error));
    }

    return page.url;
}

// Рецепты, страницы которых создаются прямо сейчас: второе нажатие «Поделиться» ждёт первое, а не создаёт ещё одну страницу
const publishing = new Map<string, Promise<string>>();

// Публичная страница рецепта для «Поделиться». Создаётся при первом нажатии, дальше отдаётся та же ссылка.
// Рецепт сам по себе нигде не публикуется: им делятся, только если автор этого захотел
export function createRecipePage(recipeId: string, recipe: RecipePageData, language: string): Promise<string> {
    const running = publishing.get(recipeId);
    if (running) return running;

    const publish = publishRecipeToTelegraph(recipe, language)
        .then(async (telegraphUrl) => {
            // Ссылку записываем, только если её ещё нет: иначе остаётся та, которой уже могли поделиться
            await prisma.recipe.updateMany({ where: { id: recipeId, telegraphUrl: null }, data: { telegraphUrl } });
            const saved = await prisma.recipe.findUnique({ where: { id: recipeId }, select: { telegraphUrl: true } });
            return saved?.telegraphUrl ?? telegraphUrl;
        })
        .finally(() => publishing.delete(recipeId));

    publishing.set(recipeId, publish);
    return publish;
}
