import { describe, expect, it } from "vitest";

import { getPageDirection } from "./pageDirection";

describe("getPageDirection", () => {
    it("на телефоне и планшете едет вбок в порядке кнопок меню", () => {
        expect(getPageDirection("/", "/sections", "phone")).toEqual({ axis: "X", sign: 1 });
        expect(getPageDirection("/sections", "/add", "phone")).toEqual({ axis: "X", sign: -1 });
        // На планшете «Добавить» стоит правее разделов
        expect(getPageDirection("/sections", "/add", "tablet")).toEqual({ axis: "X", sign: 1 });
    });

    it("на компьютере едет вверх и вниз, «Добавить» стоит над коллекцией", () => {
        expect(getPageDirection("/", "/add", "desktop")).toEqual({ axis: "Y", sign: -1 });
        expect(getPageDirection("/", "/add/drafts", "wide")).toEqual({ axis: "Y", sign: 1 });
    });

    it("вложенная страница открывается вперёд, возврат идёт назад", () => {
        expect(getPageDirection("/recipe/r1", "/edit/r1", "phone")?.sign).toBe(1);
        expect(getPageDirection("/add/form", "/add", "phone")?.sign).toBe(-1);
    });

    it("без стороны: другой рецепт и неизвестный адрес", () => {
        expect(getPageDirection("/recipe/r1", "/recipe/r2", "phone")).toBeNull();
        expect(getPageDirection("/", "/nowhere", "phone")).toBeNull();
    });
});
