import { NextFunction, Request, Response } from "express";

export const errorHandler = (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error("Unhandled error:", error);

    if (error instanceof Error) {
        // Битый или слишком большой запрос: express.json сам ставит код 4xx, это не ошибка сервера
        const { status, expose } = error as { status?: number; expose?: boolean };
        if (expose && status && status < 500) {
            res.status(status).json({ error: "Некорректный запрос" });
            return;
        }

        if (error.message.includes("Record to update not found")) {
            res.status(404).json({ error: "Запись не найдена" });
            return;
        }

        if (error.message.includes("Unique constraint")) {
            res.status(409).json({ error: "Такая запись уже существует" });
            return;
        }
    }

    res.status(500).json({ error: "Внутренняя ошибка сервера" });
};