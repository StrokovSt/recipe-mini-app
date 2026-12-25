import { NextFunction, Request, Response, Router } from "express";

import { isAdminRequest, isBotRequest } from "../middleware/auth";
import { getStats } from "../services/stats";

const router = Router();

// GET /api/stats — только хозяину через бота. Остальным 404, будто такого адреса нет
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        if (!isAdminRequest(req)) {
            // Свой Telegram id в самом Telegram не увидеть: подсказываем его хозяину в логах Render
            if (!process.env.ADMIN_TELEGRAM_ID && isBotRequest(req)) {
                console.warn(`Статистику спросил Telegram id ${String(req.headers["x-user-id"])}. Если это ты, задай его в ADMIN_TELEGRAM_ID`);
            }
            res.status(404).json({ error: "Не найдено" });
            return;
        }

        res.json(await getStats());
    }
    catch (error) {
        next(error);
    }
});

export default router;
