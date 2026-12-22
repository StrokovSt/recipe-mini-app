import { describe, expect, it } from "vitest";

import { parseImportInput } from "./importInput";

const RECIPE = "Сырники как у бабушки. Творог 500 г, яйцо 1 шт., сахар 2 ст. л., мука 3 ст. л. Всё смешать, слепить шайбы и обжарить с двух сторон.";

describe("parseImportInput", () => {
    it("пустое поле ничего не значит", () => {
        expect(parseImportInput("  \n")).toBeNull();
    });

    it("узнаёт ссылку, в том числе без https://", () => {
        expect(parseImportInput(" https://eda.ru/recepty/syrniki?from=app ")).toEqual({ url: "https://eda.ru/recepty/syrniki?from=app" });
        expect(parseImportInput("eda.ru/recepty/syrniki")).toEqual({ url: "https://eda.ru/recepty/syrniki" });
        expect(parseImportInput("рецепты.рф")).toEqual({ url: "https://рецепты.рф" });
    });

    it("название страницы рядом с адресом не мешает: так отдаёт ссылку «Поделиться»", () => {
        expect(parseImportInput("Сырники из творога\nhttps://youtu.be/dQw4w9WgXcQ.")).toEqual({ url: "https://youtu.be/dQw4w9WgXcQ" });
    });

    it("рецепт целиком — текст, ссылка в нём становится источником", () => {
        expect(parseImportInput(RECIPE)).toEqual({ text: RECIPE });
        const post = `${RECIPE}\n\nИсточник: https://t.me/food/12`;
        expect(parseImportInput(post)).toEqual({ text: post, sourceUrl: "https://t.me/food/12" });
    });

    it("обычные слова и адрес без сайта — не ссылка", () => {
        expect(parseImportInput("борщ")).toEqual({ text: "борщ" });
        expect(parseImportInput("Мука 1.5 кг")).toEqual({ text: "Мука 1.5 кг" });
        expect(parseImportInput("http://localhost")).toEqual({ text: "http://localhost" });
    });
});
