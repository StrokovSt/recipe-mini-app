import { describe, expect, it } from "vitest";

import { detectSource } from "./recognize";
import { extractPost, getPostWidgetUrl } from "./telegram";

describe("ссылки на посты Telegram", () => {
    it.each([
        ["https://t.me/cook/12", "https://t.me/cook/12?embed=1&mode=tme"],
        ["https://t.me/s/cook/12?single", "https://t.me/cook/12?embed=1&mode=tme"],
        ["https://telegram.me/cook_chat/3/12", "https://t.me/cook_chat/3/12?embed=1&mode=tme"],
    ])("%s", (url, widget) => {
        expect(getPostWidgetUrl(url)).toBe(widget);
    });

    it.each(["https://t.me/cook", "https://t.me/c/123456/12", "https://t.me/+AbCdEf", "https://smart.menu/cook/12", "не ссылка"])("не пост: %s", (url) => {
        expect(getPostWidgetUrl(url)).toBeNull();
    });

    it("достаёт текст со строками и фото, цитату не берёт", () => {
        const post = extractPost(`
            <div class="tgme_widget_message_text js-message_reply_text">Чужая цитата</div>
            <a class="tgme_widget_message_photo_wrap 1" style="width:800px;background-image:url('https://cdn4.telesco.pe/file/a.jpg')"></a>
            <div class="tgme_widget_message_text js-message_text">Борщ<br/>Свёкла <b>2 шт</b></div>`);

        expect(post).toEqual({ text: "Борщ\nСвёкла 2 шт", image: "https://cdn4.telesco.pe/file/a.jpg" });
    });

    it("пост удалён: пусто", () => {
        expect(extractPost('<div class="tgme_widget_message_error">Post not found</div>')).toEqual({ text: "", image: null });
    });
});

describe("источник рецепта", () => {
    it.each([
        ["https://t.me/cook/12", "telegram"],
        ["https://telegram.me/cook/12", "telegram"],
        ["https://smart.menu/borsch", "other"],
        ["https://site.ru/?from=t.me", "other"],
        ["https://pin.it/abc", "pinterest"],
    ])("%s — %s", (url, source) => {
        expect(detectSource(url)).toBe(source);
    });
});
