import { NextFunction, Request, Response } from "express";

// Бэкенд отдаёт данные, а не страницы: показывать его ответы в чужом окне или угадывать их тип браузеру незачем.
// Заголовки самого сайта задаются на Render, в настройках статического сайта
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
    res.set({
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "frame-ancestors 'none'",
        "Strict-Transport-Security": "max-age=31536000",
    });
    next();
}
