import express, { NextFunction, Request, Response, Router } from "express";

import { getPaddle, isPaddleSignature } from "../lib/paddle";
import { applySubscriptionEvent } from "../services/subscription";

const router = Router();

// POST /api/paddle/webhook — события от Paddle. Вместо входа подпись, а она считается от тела как есть, до разбора JSON
router.post("/webhook", express.raw({ type: "*/*", limit: "1mb" }), async (req: Request, res: Response, next: NextFunction) => {
    try {
        const paddle = getPaddle();
        if (!paddle || !Buffer.isBuffer(req.body) || !isPaddleSignature(req.body, req.get("paddle-signature"), paddle.webhookSecret)) {
            res.status(401).json({ error: "Неверная подпись" });
            return;
        }

        await applySubscriptionEvent(JSON.parse(req.body.toString("utf-8")));
        res.json({ ok: true });
    }
    catch (error) {
        next(error);
    }
});

export default router;
