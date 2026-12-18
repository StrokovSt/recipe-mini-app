import { Request, Response, Router } from "express";

import { createError, ErrorCode } from "@recipe/common";

import { toErrorCode } from "../lib/importError";
import { detectSource } from "../services/imports";
import { parseRecipeFromImage, parseRecipeFromText, parseRecipeFromUrl } from "../services/parser";
import { getRecipeLanguage as getUserRecipeLanguage } from "../services/user";
import { importUrlSchema } from "../validation/import";

// Старые адреса распознавания «одним запросом». Ими пользуется бот; приложение переходит на /api/imports

const router = Router();

const getRecipeLanguage = (req: Request) => getUserRecipeLanguage(req.userId as string, req.get("accept-language"));

// Статус ответа и текст для бота по коду ошибки
const PARSE_ERRORS: Partial<Record<ErrorCode, [number, string]>> = {
    [ErrorCode.AI_UNAVAILABLE]: [503, "AI сервис временно недоступен, попробуй позже"],
    [ErrorCode.AI_QUOTA_EXCEEDED]: [429, "Превышен лимит запросов, попробуй позже"],
    [ErrorCode.PARSE_FAILED]: [422, "Не удалось найти рецепт по этой ссылке"],
    [ErrorCode.SOURCE_UNAVAILABLE]: [422, "Не удалось открыть страницу по этой ссылке"],
    [ErrorCode.VIDEO_TOO_LONG]: [422, "Видео слишком длинное, а в описании рецепта нет"],
};

function handleParseError(error: unknown, res: Response) {
    const code = toErrorCode(error);
    const [status, message] = PARSE_ERRORS[code] ?? [500, "Не удалось распознать рецепт"];

    console.error(`Распознавание не удалось (${code}):`, error instanceof Error ? error.message : error);
    res.status(status).json(createError(code, message));
}

// POST /api/parse { url }
router.post("/", async (req: Request, res: Response) => {
    const { existingMedia = [] } = req.body;
    const parsedUrl = importUrlSchema.safeParse(req.body.url);

    if (!parsedUrl.success) {
        res.status(400).json(createError(ErrorCode.INVALID_URL, "Укажи ссылку на страницу с рецептом"));
        return;
    }

    const url = parsedUrl.data;

    try {
        const recipe = await parseRecipeFromUrl(url, req.userId as string, await getRecipeLanguage(req));
        const source = detectSource(url);
        const combinedMedia = [...existingMedia, ...(recipe.media || [])];

        res.json({ ...recipe, source, sourceUrl: url, media: combinedMedia });
    }
    catch (error) {
        handleParseError(error, res);
    }
});

// POST /api/parse/image { base64, mimeType }
router.post("/image", async (req: Request, res: Response) => {
    const { base64, mimeType } = req.body;

    if (!base64 || !mimeType) {
        res.status(400).json(createError(ErrorCode.INVALID_URL, "Укажи base64 и mimeType"));
        return;
    }

    try {
        const recipe = await parseRecipeFromImage(base64, mimeType, req.userId as string, await getRecipeLanguage(req));
        res.json({ ...recipe, source: "other", sourceUrl: "" });
    } catch (error) {
        handleParseError(error, res);
    }
});

// POST /api/parse/text { text }
router.post("/text", async (req: Request, res: Response) => {
    const { text } = req.body;

    if (!text || text.length < 10) {
        res.status(400).json(createError(ErrorCode.INVALID_URL, "Текст слишком короткий"));
        return;
    }

    try {
        const parsed = await parseRecipeFromText(text, req.userId as string, await getRecipeLanguage(req));
        res.json({ ...parsed, source: "telegram", sourceUrl: "" });
    } catch (error) {
        handleParseError(error, res);
    }
});

export default router;