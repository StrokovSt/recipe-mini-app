import { NextFunction,Request, Response } from "express";
import { z } from "zod";

export const cuidSchema = z.string().cuid();

export const validateId = (req: Request, res: Response, next: NextFunction) => {
    const result = cuidSchema.safeParse(req.params.id);

    if (!result.success) {
        // Записи с таким id быть не может: приложение покажет «Рецепт не найден», а не «Попробуйте ещё раз»
        res.status(404).json({ error: "Не найдено" });
        return;
    }

    next();
};