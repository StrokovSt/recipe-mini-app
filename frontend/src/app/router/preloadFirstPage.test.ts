import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { recipeQuery, recipesQuery } from "@/entities/recipe";

import { getGuestPage, preloadCurrentPage } from "./config";
import { preloadFirstPage } from "./preloadFirstPage";

// Проверяем настоящие запросы и кеш, не загружая компоненты страниц.
vi.mock("@/entities/category", () => import("@/entities/category/hooks"));
vi.mock("@/entities/recipe", () => import("@/entities/recipe/hooks"));
vi.mock("@/entities/tag", () => import("@/entities/tag/hooks"));
vi.mock("@/entities/user", () => import("@/entities/user/hooks"));
const guestPage = vi.hoisted(() => ({ preload: vi.fn() }));
vi.mock("./config", () => ({ getGuestPage: vi.fn(() => guestPage), preloadCurrentPage: vi.fn() }));
const telegram = vi.hoisted(() => vi.fn());
vi.mock("@/shared/lib/telegram", () => ({ getTelegram: telegram }));
const layout = vi.hoisted(() => vi.fn(() => "phone"));
vi.mock("@/shared/lib/layout", () => ({ getLayoutMode: layout }));

function setup(status: number, pathname = "/") {
    vi.stubGlobal("location", { pathname });
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
        requests.push(url);
        return url === "/api/me" ? new Response("{}", { status }) : new Response("[]");
    }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
    return { client, requests };
}

afterEach(() => {
    telegram.mockReset();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

describe("Предзагрузка первой страницы", () => {
    it("в Telegram начинает подписанные запросы параллельно с профилем", async () => {
        telegram.mockReturnValue({ initData: "test" });
        const { client, requests } = setup(200);
        const ready = preloadFirstPage(client);
        expect(requests).toEqual(["/api/me", "/api/recipes", "/api/categories", "/api/tags"]);
        for (const [, init] of vi.mocked(fetch).mock.calls) {
            expect(init?.headers).toMatchObject({ "x-init-data": "test" });
        }
        await ready;
    });

    it.each(["/", "/about"])("при 401 на %s загружает только страницу гостя", async (pathname) => {
        const { client, requests } = setup(401, pathname);
        await preloadFirstPage(client);
        expect(requests).toEqual(["/api/me"]);
        expect(getGuestPage).toHaveBeenCalledWith(pathname);
        expect(guestPage.preload).toHaveBeenCalledOnce();
        expect(preloadCurrentPage).not.toHaveBeenCalled();
    });

    it("при ошибке сервера оставляет обработку открытой странице", async () => {
        const { client, requests } = setup(503);
        await preloadFirstPage(client);
        expect(requests).toEqual(["/api/me"]);
        expect(preloadCurrentPage).toHaveBeenCalledOnce();
        expect(guestPage.preload).not.toHaveBeenCalled();
    });

    it("на главной использует тот же запрос, что и список рецептов", async () => {
        const { client, requests } = setup(200);
        await preloadFirstPage(client);
        await client.fetchQuery(recipesQuery);
        expect(requests).toEqual(["/api/me", "/api/recipes", "/api/categories", "/api/tags"]);
        expect(preloadCurrentPage).toHaveBeenCalledOnce();
    });

    it.each(["/recipe/r1", "/edit/r1"])("на %s сразу запрашивает рецепт, страница берёт тот же запрос", async (pathname) => {
        const { client, requests } = setup(200, pathname);
        await preloadFirstPage(client);
        await client.fetchQuery(recipeQuery("r1"));
        expect(requests).toEqual(["/api/me", "/api/recipes/r1"]);
        expect(preloadCurrentPage).toHaveBeenCalledOnce();
    });

    it("на планшете рядом с рецептом нужен список, рецепт берётся из него", async () => {
        layout.mockReturnValueOnce("tablet");
        const { client, requests } = setup(200, "/recipe/r1");
        await preloadFirstPage(client);
        expect(requests).toEqual(["/api/me", "/api/recipes", "/api/categories", "/api/tags"]);
    });

    it("не загружает коллекцию на других маршрутах", async () => {
        const { client, requests } = setup(200, "/settings");
        await preloadFirstPage(client);
        expect(requests).toEqual(["/api/me"]);
        expect(preloadCurrentPage).toHaveBeenCalledOnce();
    });
});
