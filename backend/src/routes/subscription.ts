import { NextFunction, Request, Response, Router } from "express";

import type { CheckoutConfig } from "@recipe/common";

import { getPaddle } from "../lib/paddle";
import { getPortalUrl } from "../services/subscription";

const router = Router();

// GET /api/subscription/checkout — чем открыть окно оплаты. 404 — оплата не подключена
router.get("/checkout", (req: Request, res: Response) => {
    const paddle = getPaddle();
    if (!paddle) {
        res.status(404).json({ error: "Оплата не подключена" });
        return;
    }

    const config: CheckoutConfig = { token: paddle.clientToken, prices: paddle.prices, userId: req.userId as string };
    res.json(config);
});

// POST /api/subscription/portal — ссылка на страницу Paddle: карта, чеки, отмена
router.post("/portal", async (req: Request, res: Response, next: NextFunction) => {
    try {
        res.json({ url: await getPortalUrl(req.userId as string) });
    }
    catch (error) {
        next(error);
    }
});

export default router;
