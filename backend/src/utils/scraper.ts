import * as cheerio from "cheerio";

import { ErrorCode, MediaType} from "@recipe/common";

import { ImportError } from "../lib/importError";
import { MAX_PAGE_BYTES, safeHttp } from "../lib/safeHttp";
import { MediaItem, PinterestJsonLd } from "../types/pinterest";

const USER_AGENT = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1";

const PAGE_HEADERS = {
    "User-Agent": USER_AGENT,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
    "Accept-Language": "ru-RU,ru;q=0.9,en;q=0.8",
    "Accept-Encoding": "gzip, deflate, br",
    "Connection": "keep-alive",
    "Upgrade-Insecure-Requests": "1",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-User": "?1",
    "Cache-Control": "max-age=0",
};

// Ссылка ведёт не на страницу, а на файл: читать его как текст бесполезно, ИИ получил бы мусор
const FILE_TYPE = /^(image|video|audio|font)\/|^application\/(pdf|zip|octet-stream|msword|vnd\.)/i;

// Обычная страница вложена на десятки уровней. На десятках тысяч разбор HTML занимает сервер на секунды
// и падает от переполнения стека, а место это нужно всем: такие страницы не разбираем
const MAX_DEPTH = 2000;
// Эти теги не закрывают или закрывают не всегда
const UNCLOSED_TAGS = /^(area|base|br|col|colgroup|dd|dt|embed|hr|img|input|li|link|meta|option|p|param|source|tbody|td|tfoot|th|thead|tr|track|wbr)$/i;

// Один проход без повторного просмотра: на испорченной странице проверка сама не должна зависнуть
export function isTooDeep(html: string): boolean {
    let depth = 0;
    let end = -1;

    for (let start = html.indexOf("<"); start !== -1; start = html.indexOf("<", start + 1)) {
        if (end < start) end = html.indexOf(">", start);
        if (end === -1) break;

        const closing = html[start + 1] === "/";
        const nameStart = closing ? start + 2 : start + 1;
        const name = html.slice(nameStart, nameStart + 30).match(/^[a-z][^\s/>]*/i)?.[0];
        if (!name || UNCLOSED_TAGS.test(name) || html[end - 1] === "/") continue;

        depth = closing ? Math.max(0, depth - 1) : depth + 1;
        if (depth > MAX_DEPTH) return true;
    }

    return false;
}

// Старые сайты (russianfood и т.п.) отдают windows-1251: кодировку берём из заголовка или <meta>, иначе UTF-8
export async function fetchPage(url: string): Promise<string> {
    const { data, headers } = await safeHttp.get<ArrayBuffer>(url, {
        responseType: "arraybuffer",
        headers: PAGE_HEADERS,
        timeout: 10000,
        maxContentLength: MAX_PAGE_BYTES,
    });
    const contentType = String(headers["content-type"] ?? "");
    if (FILE_TYPE.test(contentType)) throw new ImportError(ErrorCode.PARSE_FAILED, `По ссылке файл, а не страница: ${contentType}`);

    const buffer = Buffer.from(data);
    const head = buffer.subarray(0, 2048).toString("latin1");
    const charset = (contentType.match(/charset=([\w-]+)/i) ?? head.match(/charset=["']?([\w-]+)/i))?.[1];

    const html = decode(buffer, charset);
    if (isTooDeep(html)) throw new ImportError(ErrorCode.PARSE_FAILED, "Страница вложена слишком глубоко");
    return html;
}

function decode(buffer: Buffer, charset = "utf-8") {
    try {
        return new TextDecoder(charset).decode(buffer);
    } catch {
        return buffer.toString("utf-8");
    }
}

const toAbsoluteUrl = (value: string, pageUrl: string) => {
    try {
        return value ? new URL(value, pageUrl).href : null;
    } catch {
        return null;
    }
};

export function extractJsonLd(html: string): PinterestJsonLd[] {
    const $ = cheerio.load(html);
    const results: PinterestJsonLd[] = [];

    $('script[type="application/ld+json"]').each((_i, el) => {
        try {
            const json: unknown = JSON.parse($(el).html() || "");
            // Бывает и null, и строка: искать в них нечего
            if (json && typeof json === "object") results.push(json);
        } catch (error) {
            console.warn("Failed to parse JSON-LD:", error instanceof Error ? error.message : error);
        }
    });

    return results;
}

type JsonLdNode = Record<string, unknown>;

const asArray = <T>(value: T | T[] | null | undefined): T[] => (Array.isArray(value) ? value : value == null ? [] : [value]);

const asText = (value: unknown): string =>
    typeof value === "string" || typeof value === "number" ? cheerio.load(`<i>${value}</i>`)("i").text().replace(/\s+/g, " ").trim() : "";

const isType = (node: JsonLdNode, type: string) => asArray(node["@type"]).includes(type);

// Рецепт в разметке schema.org лежит где угодно: на верхнем уровне, в массиве или в @graph (WordPress)
function findRecipeNode(items: unknown[]): JsonLdNode | null {
    for (const item of items.flatMap((entry) => asArray(entry))) {
        if (!item || typeof item !== "object") continue;

        const node = item as JsonLdNode;
        if (isType(node, "Recipe")) return node;

        const nested = findRecipeNode(asArray(node["@graph"]));
        if (nested) return nested;
    }

    return null;
}

// PT1H30M → 90 (минуты)
const toMinutes = (value: unknown) => {
    const match = typeof value === "string" ? value.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/) : null;
    const minutes = match ? Number(match[1] ?? 0) * 1440 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0) : 0;
    return minutes > 0 ? `${minutes} min` : "";
};

// Шаги: строка, HowToStep или раздел HowToSection со своими шагами
const toStepLines = (value: unknown): string[] =>
    asArray(value).flatMap((step) => {
        if (typeof step === "string") return asText(step) ? [asText(step)] : [];
        if (!step || typeof step !== "object") return [];

        const node = step as JsonLdNode;
        if (node.itemListElement) return [asText(node.name) && `[${asText(node.name)}]`, ...toStepLines(node.itemListElement)].filter(Boolean) as string[];

        const text = asText(node.text) || asText(node.name);
        return text ? [text] : [];
    });

const NUTRITION_FIELDS = ["servingSize", "calories", "proteinContent", "fatContent", "carbohydrateContent"];

// Рецепт из разметки schema.org → чистый текст для ИИ. null — разметки нет или в ней нет ингредиентов
export function extractRecipeText(html: string): { text: string; complete: boolean } | null {
    const recipe = findRecipeNode(extractJsonLd(html));
    if (!recipe) return null;

    const ingredients = asArray(recipe.recipeIngredient ?? recipe.ingredients).map(asText).filter(Boolean);
    if (ingredients.length === 0) return null;

    const steps = toStepLines(recipe.recipeInstructions);
    const nutrition = (recipe.nutrition ?? {}) as JsonLdNode;
    const nutritionLine = NUTRITION_FIELDS.map((field) => asText(nutrition[field]) && `${field}: ${asText(nutrition[field])}`).filter(Boolean).join(", ");

    const lines = [
        ["Title", asText(recipe.name)],
        ["Description", asText(recipe.description)],
        ["Category", asArray(recipe.recipeCategory).map(asText).join(", ")],
        ["Cuisine", asArray(recipe.recipeCuisine).map(asText).join(", ")],
        ["Keywords", asArray(recipe.keywords).map(asText).join(", ")],
        ["Servings", asArray(recipe.recipeYield).map(asText).join(", ")],
        ["Prep time", toMinutes(recipe.prepTime)],
        ["Cook time", toMinutes(recipe.cookTime)],
        ["Total time", toMinutes(recipe.totalTime)],
        ["Nutrition", nutritionLine],
        ["Ingredients", `\n${ingredients.map((line) => `- ${line}`).join("\n")}`],
        ["Steps", steps.length ? `\n${steps.map((line) => (line.startsWith("[") ? line : `- ${line}`)).join("\n")}` : ""],
    ];

    return {
        text: lines.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join("\n"),
        complete: steps.length > 0,
    };
}

const PAGE_TEXT_LIMIT = 15000;

// Текст статьи со строками: списки ингредиентов не слипаются в одну строку
function extractPageText(html: string): string {
    const $ = cheerio.load(html);

    $("script, style, noscript, svg, nav, footer, header, aside, iframe, form, button, [class*='comment'], #comments").remove();
    $("br").replaceWith("\n");
    $("p, li, div, tr, h1, h2, h3, h4, h5, h6").append("\n");
    $("td, th").append(" ");

    const content = $("main, article").first().text() || $("body").text();

    return content
        .split("\n")
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join("\n")
        // С запасом: на старых сайтах рецепт идёт после длинного меню
        .slice(0, PAGE_TEXT_LIMIT);
}

// Текст страницы для ИИ. Сначала разметка рецепта schema.org: в ней нет мусора, ингредиенты и шаги уже списками.
// Если в разметке нет шагов — добавляем текст страницы. Разметки нет — только текст страницы
export function extractText(html: string): string {
    const recipe = extractRecipeText(html);
    if (recipe?.complete) return recipe.text;

    const page = extractPageText(html);
    if (recipe) return `${recipe.text}\n\nPAGE TEXT:\n${page}`.slice(0, PAGE_TEXT_LIMIT);

    // Страница собирается скриптами, а текст статьи лежит только в разметке
    const article = collectNodes(extractJsonLd(html))
        .map((node) => asArray(node.articleBody).filter((body) => typeof body === "string").join("\n").trim())
        .find((body) => body.length > page.length);

    const text = article ?? page;
    // Соцсети и сайты на скриптах отдают пустую страницу, а подпись к посту кладут в описание для предпросмотра ссылок
    const description = extractDescription(html);

    return description.length > text.length ? `${description}\n${text}`.trim() : text;
}

export function extractDescription(html: string): string {
    const $ = cheerio.load(html);
    return ($("meta[property='og:description']").attr("content") ?? $("meta[name='description']").attr("content") ?? "").trim();
}

// Узлы разметки schema.org: верхний уровень, массивы и @graph (WordPress)
function collectNodes(items: unknown[], nodes: JsonLdNode[] = []): JsonLdNode[] {
    for (const item of items.flatMap((entry) => asArray(entry))) {
        if (!item || typeof item !== "object") continue;

        const node = item as JsonLdNode;
        nodes.push(node);
        collectNodes(asArray(node["@graph"]), nodes);
    }

    return nodes;
}

// Логотипы, аватары авторов и отдельные картинки (до нужных доходим по ссылке {"@id"}) — не обложка рецепта
const SKIPPED_TYPES = ["Organization", "Corporation", "Person", "WebSite", "Brand", "ImageObject", "BreadcrumbList"];

// Ссылки из поля картинки или видео: строка, массив, ImageObject/VideoObject с url или contentUrl
// или ссылка {"@id": "…#primaryimage"} на узел из @graph
const toUrls = (value: unknown, byId: Map<string, JsonLdNode>, depth = 0): string[] =>
    asArray(value).flatMap((item) => {
        if (typeof item === "string") return [item];
        if (!item || typeof item !== "object" || depth > 2) return [];

        const node = item as JsonLdNode;
        const own = [node.url, node.contentUrl].filter((url): url is string => typeof url === "string");
        const linked = typeof node["@id"] === "string" ? byId.get(node["@id"]) : undefined;

        return own.length || !linked || linked === node ? own : toUrls(linked, byId, depth + 1);
    });

// В <video> играют только файлы. Ролики YouTube и плееры сайтов (страница, embed, m3u8) видео рецепта не годятся
const isVideoFile = (url: string) => /\.(mp4|webm|mov|m4v)$/i.test(new URL(url).pathname);

// Медиа узла: картинки из image и thumbnailUrl, видео из contentUrl (сам VideoObject) и video (VideoObject в рецепте)
function addNodeMedia(node: JsonLdNode, byId: Map<string, JsonLdNode>, add: (value: string, type: MediaType) => void) {
    const videos = [node.video, ...(isType(node, "VideoObject") ? [node.contentUrl] : [])];

    toUrls(node.image, byId).forEach((url) => add(url, "image"));
    toUrls(node.thumbnailUrl, byId).forEach((url) => add(url, "image"));
    videos.forEach((video) => {
        toUrls(video, byId).forEach((url) => add(url, "video"));
        // Обложка ролика — запасная картинка
        asArray(video).forEach((item) => {
            if (item && typeof item === "object") toUrls((item as JsonLdNode).thumbnailUrl, byId).forEach((url) => add(url, "image"));
        });
    });
}

// Фото и видео страницы, лучшие первыми: из рецепта в разметке, из остальной разметки (статья, страница, ролик),
// потом og:image и og:video. pageUrl нужен для относительных ссылок: «//site.com/img.jpg», «/img.jpg»
export function extractMedia(html: string, pageUrl: string): MediaItem[] {
    const $ = cheerio.load(html);
    const media: MediaItem[] = [];
    const seen = new Set<string>();

    const add = (value: string, type: MediaType) => {
        const url = toAbsoluteUrl(value.trim(), pageUrl);
        if (!url || seen.has(url) || !/^https?:$/.test(new URL(url).protocol)) return;
        if (type === "video" && !isVideoFile(url)) return;

        seen.add(url);
        media.push({ url, type });
    };

    const nodes = collectNodes(extractJsonLd(html));
    const byId = new Map(nodes.filter((node) => typeof node["@id"] === "string").map((node) => [node["@id"] as string, node]));
    const recipes = nodes.filter((node) => isType(node, "Recipe"));
    const others = nodes.filter((node) => !isType(node, "Recipe") && !SKIPPED_TYPES.some((type) => isType(node, type)));

    [...recipes, ...others].forEach((node) => addNodeMedia(node, byId, add));

    // Разметка не дала картинки или видео — берём из мета-тегов для соцсетей
    const ogImage = $('meta[property="og:image"]').attr("content");
    const twitterImage = $('meta[name="twitter:image"]').attr("content");
    const ogVideo = $('meta[property="og:video"]').attr("content");

    if (!media.some((item) => item.type === "image")) {
        if (ogImage) add(ogImage, "image");
        if (twitterImage) add(twitterImage, "image");
    }
    if (ogVideo && !media.some((item) => item.type === "video")) add(ogVideo, "video");

    return media;
}