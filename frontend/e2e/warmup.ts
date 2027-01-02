import type { FullConfig } from "@playwright/test";

// Адреса, по которым браузер возьмёт соседние модули: import … from "…", import("…")
const IMPORTS = /(?:from|import)\s*\(?\s*"(\/[^"]+)"/g;

// Перед тестами просим у Vite весь код приложения по одному разу. Vite готовит файл при первом запросе,
// и на только что запущенном сервере первые тесты не дожидались своих страниц
export default async function warmup({ projects: [{ use: { baseURL } }] }: FullConfig) {
    const seen = new Set<string>();

    const load = async (path: string): Promise<void> => {
        if (seen.has(path)) return;
        seen.add(path);
        const response = await fetch(new URL(path, baseURL));
        const code = await response.text();
        await Promise.all(Array.from(code.matchAll(IMPORTS), ([, next]) => load(next)));
    };

    await load("/src/main.tsx");
}
