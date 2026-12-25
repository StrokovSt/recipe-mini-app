import { describe, expect, it } from "vitest";

import { extractMedia, extractText, isTooDeep } from "./scraper";

const page = (jsonLd: unknown, body = "") => `<html><head><script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body>${body}</body></html>`;

describe("текст страницы", () => {
    it("берёт рецепт из разметки schema.org внутри @graph", () => {
        const text = extractText(page({
            "@graph": [{ "@type": "WebPage" }, {
                "@type": ["Recipe"],
                name: "Борщ",
                recipeIngredient: ["свёкла 2 шт", "капуста 300 г"],
                recipeInstructions: [{ "@type": "HowToSection", name: "Бульон", itemListElement: [{ text: "Сварить мясо" }] }],
                cookTime: "PT1H30M",
            }],
        }, "<nav>меню</nav>"));

        expect(text).toContain("Title: Борщ");
        expect(text).toContain("- свёкла 2 шт\n- капуста 300 г");
        expect(text).toContain("[Бульон]\n- Сварить мясо");
        expect(text).toContain("Cook time: 90 min");
        expect(text).not.toContain("меню");
    });

    it("в разметке нет шагов: добавляет текст страницы", () => {
        const text = extractText(page({ "@type": "Recipe", name: "Борщ", recipeIngredient: ["свёкла"] }, "<main><p>Сварить свёклу.</p></main>"));

        expect(text).toContain("- свёкла");
        expect(text).toContain("PAGE TEXT:\nСварить свёклу.");
    });

    it("без разметки берёт текст статьи, а не меню и комментарии", () => {
        expect(extractText("<body><nav>меню</nav><article><li>мука 200 г</li><li>яйцо</li></article><div class='comments'>вкусно</div></body>")).toBe("мука 200 г\nяйцо");
    });

    it("на странице пусто: берёт описание для предпросмотра, а при полном тексте его не добавляет", () => {
        const head = "<head><meta property='og:description' content='Борщ: свёкла 2 шт'></head>";

        expect(extractText(`${head}<body>Войти</body>`)).toBe("Борщ: свёкла 2 шт\nВойти");
        expect(extractText(`${head}<body><p>Борщ: свёкла 2 шт, капуста 300 г</p></body>`)).toBe("Борщ: свёкла 2 шт, капуста 300 г");
    });
});

describe("обложка и видео страницы", () => {
    it("разбирает картинку-объект, массив и относительную ссылку", () => {
        const media = extractMedia(page({ "@type": "Recipe", image: [{ "@type": "ImageObject", url: "/a.jpg" }, "//cdn.site.ru/b.jpg"] }), "https://site.ru/recipe");

        expect(media.map(({ url }) => url)).toEqual(["https://site.ru/a.jpg", "https://cdn.site.ru/b.jpg"]);
    });
});

describe("защита от страниц, на которых зависает разбор", () => {
    it("находит слишком глубокую вложенность", () => {
        expect(isTooDeep("<div>".repeat(5000))).toBe(true);
    });

    it("длинную обычную страницу пропускает: незакрытые абзацы и пункты не считаются", () => {
        expect(isTooDeep("<ul><li>мука<li>соль</ul><p>текст<br><img src='a.jpg'><svg><path d='1'/></svg>".repeat(5000))).toBe(false);
    });

    it("проверяет быстро даже испорченную страницу", () => {
        const start = performance.now();
        isTooDeep("<a ".repeat(1_500_000));
        isTooDeep(`${"<br ".repeat(1_000_000)}>`);
        expect(performance.now() - start).toBeLessThan(2000);
    });
});
