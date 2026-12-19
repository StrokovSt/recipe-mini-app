// Настройки бота из окружения. Без токена бот не запустится
const token = process.env.TELEGRAM_TOKEN;
if (!token) throw new Error("TELEGRAM_TOKEN не задан");

export const config = {
    token,
    // Бэкенд Kokoro и адрес мини-аппа (сайта)
    apiUrl: process.env.API_URL ?? "http://localhost:3000",
    appUrl: (process.env.APP_URL ?? "http://localhost:5173").replace(/\/$/, ""),
    // Общий с бэкендом секрет: с ним бэкенд верит, что запрос пришёл от бота
    botSecret: process.env.BOT_SECRET ?? "",
    // Публичный адрес бота: есть — получаем обновления вебхуком (прод), нет — сами опрашиваем Telegram (локально).
    // Render задаёт RENDER_EXTERNAL_URL сам
    publicUrl: (process.env.WEBHOOK_URL ?? process.env.RENDER_EXTERNAL_URL)?.replace(/\/$/, ""),
    port: Number(process.env.PORT) || 3001,
    // Адрес Bot API. Свой сервер Bot API (или заглушка в проверках) — через TELEGRAM_API_ROOT
    telegramApiRoot: process.env.TELEGRAM_API_ROOT ?? "https://api.telegram.org",
};

export const appLink = (path = "/") => `${config.appUrl}${path}`;
