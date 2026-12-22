import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initAppUpdate } from "./initAppUpdate";

// Страница с уже установленным приложением: window и service worker — обычные EventTarget
const openPage = ({ controller = {} as object | null } = {}) => {
    const reload = vi.fn();
    const page = Object.assign(new EventTarget(), { location: { reload } });
    const serviceWorker = Object.assign(new EventTarget(), { controller });
    vi.stubGlobal("window", page);
    vi.stubGlobal("navigator", { serviceWorker });
    initAppUpdate();

    return { reload, act: () => page.dispatchEvent(new Event("pointerdown")), update: () => serviceWorker.dispatchEvent(new Event("controllerchange")) };
};

beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
    });
});

afterEach(() => vi.unstubAllGlobals());

describe("Новая версия приложения", () => {
    it("открывается сама, пока человек ничего не сделал", () => {
        const page = openPage();
        page.update();
        expect(page.reload).toHaveBeenCalledOnce();
    });

    it("не перезагружает страницу, которой уже пользуются", () => {
        const page = openPage();
        page.act();
        page.update();
        expect(page.reload).not.toHaveBeenCalled();
    });

    it("не перезагружает первый визит: там версия и так свежая", () => {
        const page = openPage({ controller: null });
        page.update();
        expect(page.reload).not.toHaveBeenCalled();
    });

    it("не перезагружает две загрузки подряд, а следующую снова может", () => {
        openPage().update();

        const reloaded = openPage();
        reloaded.update();
        expect(reloaded.reload).not.toHaveBeenCalled();

        const next = openPage();
        next.update();
        expect(next.reload).toHaveBeenCalledOnce();
    });
});
