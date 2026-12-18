import type { QueryClient } from "@tanstack/react-query";
import { preload } from "react-dom";

import { categoriesQuery } from "@/entities/category";
import { recipesQuery } from "@/entities/recipe";
import { tagsQuery } from "@/entities/tag";
import { meQuery } from "@/entities/user";
import { ApiError } from "@/shared/api";
import paper from "@/shared/assets/images/textures/paper-soft.webp";
import { getTelegram } from "@/shared/lib/telegram";

import { loginPage, preloadCurrentPage } from "./config";
import { AppRoute } from "./routes";

// Запускаем запросы главной вместе с её кодом. При монтировании хуки подхватят те же запросы.
function preloadCollection(client: QueryClient) {
    if (location.pathname !== AppRoute.Home) return;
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
        preloadCollection(client);
    } else {
        await profile;
        const error = client.getQueryState(meQuery.queryKey)?.error;
        // Как и в AuthGate, только 401 ведёт на вход. При сетевой ошибке откроется сама страница.
        if (error instanceof ApiError && error.status === 401) {
            await loginPage.preload();
            return;
        }
        if (!error) preloadCollection(client);
    }
    await preloadCurrentPage();
}
