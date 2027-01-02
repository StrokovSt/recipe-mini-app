import type { QueryClient } from "@tanstack/react-query";
import { preload } from "react-dom";
import { matchPath } from "react-router-dom";

import { categoriesQuery } from "@/entities/category";
import { recipeQuery, recipesQuery } from "@/entities/recipe";
import { tagsQuery } from "@/entities/tag";
import { meQuery } from "@/entities/user";
import { ApiError } from "@/shared/api";
import paper from "@/shared/assets/images/textures/paper-soft.webp";
import { getLayoutMode } from "@/shared/lib/layout";
import { getTelegram } from "@/shared/lib/telegram";

import { getGuestPage, preloadCurrentPage } from "./config";
import { AppRoute } from "./routes";

// Запускаем запросы главной и рецепта вместе с кодом страницы. При монтировании хуки подхватят те же запросы.
function preloadData(client: QueryClient) {
    const { pathname } = location;
    const opened = matchPath(AppRoute.Recipe, pathname);
    const id = (opened ?? matchPath(AppRoute.EditRecipe, pathname))?.params.id;
    // На планшете рецепт открывается рядом со списком и берётся из него, отдельный запрос не нужен
    if (id && !(opened && getLayoutMode() === "tablet")) {
        void client.prefetchQuery(recipeQuery(id));
        return;
    }
    if (!id && pathname !== AppRoute.Home) return;
    // Фактура нужна всем карточкам. Начинаем загрузку до отрисовки сетки и только для непустого списка.
    void client.fetchQuery(recipesQuery).then(recipes => {
        if (recipes.length) preload(paper, { as: "image", fetchPriority: "high" });
    }).catch(() => undefined);
    void client.prefetchQuery(categoriesQuery);
    void client.prefetchQuery(tagsQuery);
}

export async function preloadFirstPage(client: QueryClient) {
    const profile = client.prefetchQuery(meQuery);

    // В мини-аппе запросы уже подписаны, ждать профиль не нужно.
    if (getTelegram()?.initData) {
        preloadData(client);
    } else {
        await profile;
        const error = client.getQueryState(meQuery.queryKey)?.error;
        // Как и в AuthGate, только 401 ведёт на вход. При сетевой ошибке откроется сама страница.
        if (error instanceof ApiError && error.status === 401) {
            await getGuestPage(location.pathname).preload();
            return;
        }
        if (!error) preloadData(client);
    }
    await preloadCurrentPage();
}
