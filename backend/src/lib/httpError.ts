// Ошибка запроса с кодом ответа: errorHandler отдаёт её как есть
export class HttpError extends Error {
    constructor(readonly status: number, message: string) {
        super(message);
    }
}
