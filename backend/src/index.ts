import "dotenv/config"

import app from "./app";
import { failInterruptedImports } from "./services/imports";

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);

    failInterruptedImports().catch((error) => console.error("Не удалось закрыть прерванные импорты:", error));
});
