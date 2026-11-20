import { ErrorCode } from "@recipe/common";

// Ошибка распознавания с кодом: по нему приложение показывает понятный текст на языке интерфейса
export class ImportError extends Error {
    readonly code: ErrorCode;

    constructor(code: ErrorCode, message: string = code) {
        super(message);
        this.code = code;
    }
}

export const isImportError = (error: unknown, code: ErrorCode) => error instanceof ImportError && error.code === code;

// Ошибка без кода — наша недоработка или неожиданный ответ ИИ
export const toErrorCode = (error: unknown): ErrorCode => (error instanceof ImportError ? error.code : ErrorCode.INTERNAL_ERROR);
