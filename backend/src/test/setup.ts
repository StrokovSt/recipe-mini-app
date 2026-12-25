import { beforeEach, inject } from "vitest";

import { gemini, startGemini } from "./gemini";
import { startTelegramLogin } from "./telegramLogin";

// Тесты не должны достучаться до настоящих сервисов: .env не читаем, а ключи подменяем до загрузки кода бэкенда.
// Prisma ищет .env сама, но уже заданные переменные не меняет
Object.assign(process.env, {
    DOTENV_CONFIG_PATH: "нет-такого-файла",
    DOTENV_CONFIG_QUIET: "true",
    NODE_ENV: "test",
    DATABASE_URL: inject("databaseUrl"),
    DIRECT_URL: inject("databaseUrl"),
    BOT_SECRET: "test-bot-secret",
    TELEGRAM_TOKEN: "100:test-token",
    BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret",
    BETTER_AUTH_URL: "http://localhost:3000",
    FRONTEND_URL: "http://localhost:5173",
    GOOGLE_CLIENT_ID: "test",
    GOOGLE_CLIENT_SECRET: "test",
    TELEGRAM_CLIENT_ID: "100",
    TELEGRAM_CLIENT_SECRET: "test-client-secret",
    TELEGRAM_LOGIN_URL: await startTelegramLogin(),
    GEMINI_API_KEY: "test",
    GEMINI_MODEL: "test-lite",
    GEMINI_STRONG_MODEL: "test-strong",
    GOOGLE_GEMINI_BASE_URL: await startGemini(),
    CLOUDINARY_CLOUD_NAME: "",
    CLOUDINARY_API_KEY: "",
    CLOUDINARY_SECRET: "",
    CLOUDINARY_URL: "",
    TELEGRAPH_TOKEN: "",
    YOUTUBE_API_KEY: "",
    DEV_USER_ID: "",
});

beforeEach(() => gemini.reset());
