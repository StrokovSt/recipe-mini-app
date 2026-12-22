import type { MouseEvent } from "react";

// По какой ссылке ушли со страницы, по записям истории (location.key): после «Назад» фокус возвращается на неё
const leftBy = new Map<string, { href: string; byKeyboard: boolean }>();
let currentKey: string | undefined;

export const rememberLink = (key: string, { target, detail }: MouseEvent) => {
    const href = target instanceof Element && target.closest("a")?.getAttribute("href");
    // detail — номер нажатия мышью или пальцем, у Enter он 0
    if (href) leftBy.set(key, { href, byKeyboard: detail === 0 });
};

// Элемент с фокусом исчез вместе с прежней страницей. Сам браузер бросает фокус в начало документа:
// Tab идёт заново через шапку, а экранный диктор молчит. Ведём фокус на новую страницу, а после «Назад» — на ссылку, с которой ушли
export const focusPage = (page: HTMLElement, key: string) => {
    const isFirstPage = currentKey === undefined;
    const isSamePage = currentKey === key;
    currentKey = key;
    if (isFirstPage || isSamePage) return;

    // Фокус на месте: страница сама поставила его в поле, или нажали то, что остаётся на экране.
    // На планшете список и рецепт — одна страница, там фокус ещё может стоять на ней самой или на спрятанной карточке
    const focused = document.activeElement;
    if (focused && focused !== document.body && focused !== page && focused.checkVisibility()) return;

    const left = leftBy.get(key);
    const link = left && Array.from(page.querySelectorAll("a")).find((item) => item.getAttribute("href") === left.href);
    // Прокрутку восстанавливает сама страница. Рамка нужна тому, кто ходит с клавиатуры, после мыши она лишняя
    if (link) link.focus({ preventScroll: true, focusVisible: left.byKeyboard } as FocusOptions);
    else page.focus({ preventScroll: true });
};
