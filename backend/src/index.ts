import "dotenv/config"

import app from "./app";
import { startImportQueue, stopImportQueue } from "./services/importQueue";

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    startImportQueue();
});

// Render присылает SIGTERM при деплое и когда усыпляет сервер
process.once("SIGTERM", () => {
    server.close();
    stopImportQueue()
        .catch((error) => console.error("Не удалось освободить импорты:", error instanceof Error ? error.message : error))
        .finally(() => process.exit(0));
});
