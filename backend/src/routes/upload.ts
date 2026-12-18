import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";

import cloudinary, { LIMIT_IMAGE_SIZE, UPLOAD_FOLDER } from "../api/cloudinary";

const router = Router();

// Форматы фото, которые Cloudinary примет по подписи. Видео и прочие файлы по ней не загрузить
const IMAGE_FORMATS = "jpg,jpeg,png,webp,gif,avif,heic,heif";

// Файл через сервер — не больше 7 МБ: в base64 он на треть длиннее и должен влезть в лимит тела запроса 10 МБ
const MAX_FILE_BYTES = 7 * 1024 * 1024;
const MAX_BASE64_LENGTH = Math.ceil(MAX_FILE_BYTES / 3) * 4;

const uploadSchema = z.object({
    base64: z.string().min(1).max(MAX_BASE64_LENGTH).regex(/^[A-Za-z0-9+/]+={0,2}$/),
    mimeType: z.string().regex(/^(image|video)\/[\w.+-]+$/),
});

// Ошибка Cloudinary: SDK отдаёт не Error, а объект с кодом ответа
const getHttpCode = (error: unknown) =>
    typeof error === "object" && error !== null && "http_code" in error ? Number(error.http_code) : null;

// POST /api/upload/signature — подпись для загрузки фото из браузера прямо в Cloudinary: файл не идёт через сервер.
// Подписаны папка, форматы и уменьшение до 1600 px, без новой подписи их не изменить. Cloudinary принимает подпись час
router.post("/signature", (_req: Request, res: Response, next: NextFunction) => {
    try {
        const { cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret } = cloudinary.config();

        if (!cloudName || !apiKey || !apiSecret) {
            throw new Error("Cloudinary не настроен: нет CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY или CLOUDINARY_SECRET");
        }

        const { width, height, crop } = LIMIT_IMAGE_SIZE;
        const params = {
            timestamp: String(Math.round(Date.now() / 1000)),
            folder: UPLOAD_FOLDER,
            allowed_formats: IMAGE_FORMATS,
            transformation: `c_${crop},h_${height},w_${width}`,
        };

        res.json({
            url: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
            fields: { ...params, api_key: apiKey, signature: cloudinary.utils.api_sign_request(params, apiSecret) },
        });
    }
    catch (error) {
        next(error);
    }
});

// POST /api/upload { base64, mimeType } — загрузка через сервер. Нужна для видео, старых версий приложения
// и как запасной путь, если до Cloudinary из браузера не достучаться
router.post("/", async (req: Request, res: Response, next: NextFunction) => {
    const parsed = uploadSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({
            error: "Некорректный файл",
            details: parsed.error.flatten().fieldErrors,
        });
        return;
    }

    const { base64, mimeType } = parsed.data;
    const resourceType = mimeType.startsWith("video/") ? "video" : "image";

    try {
        const result = await cloudinary.uploader.upload(`data:${mimeType};base64,${base64}`, {
            resource_type: resourceType,
            folder: UPLOAD_FOLDER,
            ...(resourceType === "image" && { transformation: [LIMIT_IMAGE_SIZE] }),
        });

        res.json({
            url: result.secure_url,
            type: resourceType,
        });
    }
    catch (error) {
        // Cloudinary не принял файл (битый или не того формата) — ошибка запроса, а не сервера
        if (getHttpCode(error) === 400) {
            console.warn("Cloudinary не принял файл:", (error as { message?: string }).message);
            res.status(400).json({ error: "Не удалось загрузить файл" });
            return;
        }

        // Ответ на ошибку один — его отправляет errorHandler
        next(error);
    }
});

export default router;
