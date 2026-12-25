import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        include: ["src/**/*.test.ts"],
        globalSetup: "src/test/globalSetup.ts",
        setupFiles: "src/test/setup.ts",
        // База одна на все файлы и держит одно соединение
        fileParallelism: false,
        testTimeout: 20_000,
        hookTimeout: 60_000,
    },
});
