import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initAppUpdate } from "./initAppUpdate";

const HOUR = 60 * 60 * 1000;

// Страница с уже установленным приложением: window, document и service worker — обычные EventTarget
const openPage = ({ controller = {} as object | null, pathname = "/", dialog = false } = {}) => {
    const reload = vi.fn();
    const check = vi.fn(() => Promise.resolve());
    const page = Object.assign(new EventTarget(), { location: { reload, pathname } });
    const screen = Object.assign(new EventTarget(), {
        hidden: false,
        querySelector: () => (dialog ? {} : null),
        querySelectorAll: () => [],
    });
    const serviceWorker = Object.assign(new EventTarget(), { controller, getRegistration: () => Promise.resolve({ update: check }) });
    vi.stubGlobal("window", page);
    vi.stubGlobal("document", screen);
    vi.stubGlobal("navigator", { serviceWorker });
    initAppUpdate();

    const turn = (hidden: boolean) => {
        screen.hidden = hidden;
        screen.dispatchEvent(new Event("visibilitychange"));
    };

    return {
        reload,
        check,
        act: () => page.dispatchEvent(new Event("pointerdown")),
        update: () => serviceWorker.dispatchEvent(new Event("controllerchange")),
        leave: () => turn(true),
        // Сколько приложение было свёрнуто
        comeBack: (away: number) => {
            vi.setSystemTime(Date.now() + away);
            turn(false);
        },
    };
};

beforeEach(() => {
    vi.useFakeTimers();
    const values = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
    });
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("Новая версия приложения", () => {
    it("открывается сама, пока человек ничего не сделал", () => {
        const page = openPage();
        page.update();
        expect(page.reload).toHaveBeenCalledOnce();
    });

    it("не перезагружает страницу, которой пользуются, и открывается, когда приложение свернули", () => {
        const page = openPage();
        page.act();
        page.update();
        expect(page.reload).not.toHaveBeenCalled();
        page.leave();
        expect(page.reload).toHaveBeenCalledOnce();
    });

    it("ищется при каждом возвращении в приложение и раз в час в открытом окне", async () => {
        const page = openPage();
        page.leave();
        expect(page.check).not.toHaveBeenCalled();
        page.comeBack(1000);
        await vi.advanceTimersByTimeAsync(0);
        expect(page.check).toHaveBeenCalledOnce();
        await vi.advanceTimersByTimeAsync(HOUR);
        expect(page.check).toHaveBeenCalledTimes(2);
    });

    it("после долгого перерыва открывается сразу, после короткого ждёт", () => {
        const long = openPage();
        long.act();
        long.leave();
        long.comeBack(HOUR);
        long.update();
        expect(long.reload).toHaveBeenCalledOnce();

        sessionStorage.removeItem("app-updated");
        const short = openPage();
        short.act();
        short.leave();
        short.comeBack(1000);
        short.update();
        expect(short.reload).not.toHaveBeenCalled();
    });

    it.each([{ pathname: "/add/form" }, { pathname: "/edit/r1" }, { dialog: true }])("не стирает начатое: %o", (options) => {
        const page = openPage(options);
        page.update();
        page.leave();
        expect(page.reload).not.toHaveBeenCalled();
    });

    it("первый визит не перезагружает, а следующую версию находит и там", () => {
        const page = openPage({ controller: null });
        page.update();
        expect(page.reload).not.toHaveBeenCalled();
        page.update();
        expect(page.reload).toHaveBeenCalledOnce();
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
