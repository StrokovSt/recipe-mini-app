import { describe, expect, it } from "vitest";

import { fitSize } from "./resizeImage";

describe("fitSize", () => {
    it("уменьшает фото с телефона по длинной стороне, пропорции сохраняются", () => {
        expect(fitSize(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
        expect(fitSize(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
    });

    it("маленькую картинку не растягивает", () => {
        expect(fitSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
        expect(fitSize(1600, 1600, 1600)).toEqual({ width: 1600, height: 1600 });
    });

    it("очень узкая полоска не сжимается в ноль", () => {
        expect(fitSize(10000, 2, 1600)).toEqual({ width: 1600, height: 1 });
    });
});
