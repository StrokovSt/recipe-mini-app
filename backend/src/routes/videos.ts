import { NextFunction, Request, Response, Router } from "express";

import { HttpError } from "../lib/httpError";
import { findPostVideo, getPostWidgetUrl } from "../services/telegram";

const router = Router();

// GET /api/videos/telegram?url=https://t.me/канал/12 — адрес видеофайла из поста, url: null — ролика нет
router.get("/telegram", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { url } = req.query;
        if (typeof url !== "string" || !getPostWidgetUrl(url)) {
            res.status(400).json({ error: "Это не ссылка на пост Telegram" });
            return;
        }

        const video = await findPostVideo(url).catch((error: unknown) => {
            console.error("Пост Telegram не открылся:", error instanceof Error ? error.message : error);
            throw new HttpError(502, "Telegram не ответил");
        });

        // Адрес живёт недолго: браузер не должен показывать вчерашний
        res.set("Cache-Control", "no-store").json({ url: video });
    }
    catch (error) {
        next(error);
    }
});

export default router;
