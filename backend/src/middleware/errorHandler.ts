import { NextFunction, Request, Response } from "express";

import { isBrokenLink, isDbUnavailable, isDuplicate, isRecordMissing } from "../lib/dbError";
import { HttpError } from "../lib/httpError";

export const errorHandler = (error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (error instanceof HttpError && !res.headersSent) {
        res.status(error.status).json({ error: error.message });
        return;
    }

    console.error("Unhandled error:", error);

    // Ответ уже начали отправлять: другой не отправить, Express закроет соединение
    if (res.headersSent) {
        next(error);
        return;
    }

    if (error instanceof Error) {
        // Битый или слишком большой запрос: express.json сам ставит код 4xx, это не ошибка сервера
        const { status, expose } = error as { status?: number; expose?: boolean };
        if (expose && status && status < 500) {
            res.status(status).json({ error: "Некорректный запрос" });
            return;
        }
    }

    // Запись удалили на другом устройстве
    if (isRecordMissing(error)) {
        res.status(404).json({ error: "Запись не найдена" });
        return;
    }

    if (isDuplicate(error)) {
        res.status(409).json({ error: "Такая запись уже существует" });
        return;
    }

    if (isBrokenLink(error)) {
        res.status(409).json({ error: "Связанная запись уже удалена" });
        return;
    }

    // Временный сбой: приложение повторит запрос само
    if (isDbUnavailable(error)) {
        res.status(503).json({ error: "База данных временно недоступна" });
        return;
    }

    res.status(500).json({ error: "Внутренняя ошибка сервера" });
};
