import "dotenv/config"

import app from "./app";
import { sendAlert } from "./services/alerts";
import { startImportQueue, stopImportQueue } from "./services/importQueue";
import { scheduleImportCleanup } from "./services/imports";

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    startImportQueue();
    scheduleImportCleanup();
});

// Ошибка, которую никто не поймал: процесс в неизвестном состоянии, поэтому сообщаем и выходим, а Render запустит новый
process.once("uncaughtException", (error) => {
    console.error("Сервер упал:", error);
    sendAlert("Сервер упал и перезапускается", error).finally(() => process.exit(1));
});

// Render присылает SIGTERM при деплое и когда усыпляет сервер
process.once("SIGTERM", () => {
    server.close();
    stopImportQueue()
        .catch((error) => console.error("Не удалось освободить импорты:", error instanceof Error ? error.message : error))
        .finally(() => process.exit(0));
});
