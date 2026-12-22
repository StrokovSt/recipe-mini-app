import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getCookingProgress, saveCookingProgress } from "./cookingProgress";

const PROGRESS = { ingredients: ["Мука"], steps: [], servings: 6 };

describe("Отметки в рецепте", () => {
    beforeEach(() => {
        const items = new Map<string, string>();
        vi.stubGlobal("localStorage", {
            getItem: (key: string) => items.get(key) ?? null,
            setItem: (key: string, value: string) => items.set(key, value),
            removeItem: (key: string) => items.delete(key),
        });
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("хранятся сутки, у каждого рецепта свои", () => {
        saveCookingProgress("a", PROGRESS);
        vi.advanceTimersByTime(23 * 3600_000);
        saveCookingProgress("b", { ...PROGRESS, servings: 2 });
        expect(getCookingProgress("a")).toMatchObject(PROGRESS);
        vi.advanceTimersByTime(2 * 3600_000);
        expect(getCookingProgress("a")).toBeUndefined();
        expect(getCookingProgress("b")?.servings).toBe(2);
    });

    it("сняли всё — записи не остаётся, испорченная запись не мешает", () => {
        saveCookingProgress("a", PROGRESS);
        saveCookingProgress("a", { ingredients: [], steps: [], servings: null });
        expect(localStorage.getItem("cookingProgress")).toBeNull();
        localStorage.setItem("cookingProgress", "{oops");
        expect(getCookingProgress("a")).toBeUndefined();
    });
});
