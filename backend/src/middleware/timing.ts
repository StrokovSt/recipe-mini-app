import type { NextFunction, Request, Response } from "express";

// Только в разработке: сколько шёл каждый запрос, в консоли бэкенда
export function requestTiming(req: Request, res: Response, next: NextFunction) {
    const start = performance.now();
    res.on("finish", () => {
        console.log(`${req.method} ${req.originalUrl} ${res.statusCode} — ${Math.round(performance.now() - start)} мс`);
    });
    next();
}
