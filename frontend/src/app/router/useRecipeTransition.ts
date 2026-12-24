import { useCallback, useEffect, useLayoutEffect } from "react";
import { matchPath, type NavigateOptions, type Path, useMatch, useNavigate, useViewTransitionState } from "react-router-dom";

import { firstPageShown } from "@/shared/ui/PageWrapper";

import { preloadRecipePage, waitForRecipePage } from "./config";
import { AppRoute } from "./routes";

// Возврат жестом браузер иногда показывает сам (свайп от края в Safari). Второй раз показывать его не нужно
let isShownByBrowser = false;
window.addEventListener("popstate", (event) => {
    isShownByBrowser = event.hasUAVisualTransition;
});

// Рецепт открывают с карточки: её обложка вырастает в страницу, а после «Назад» возвращается в карточку.
// Делает это браузер (View Transitions), «Назад» роутер повторяет сам. Где браузер не умеет, страницы гаснут и проявляются, как все.
// Стили — [data-recipe-transition] в index.scss, обложки помечены data-recipe-cover
export const useRecipeTransition = () => {
    const isActive = useViewTransitionState(AppRoute.Recipe);
    const navigate = useNavigate();

    // Первым действием после запуска часто и открывают рецепт. Остальные страницы ждут его (preloadOnFirstAction),
    // а код этой качаем заранее, как только список показан: иначе первый рецепт открывался бы без перелёта обложки
    const isHome = !!useMatch(AppRoute.Home);
    useEffect(() => {
        if (isHome) void firstPageShown.then(preloadRecipePage).catch(() => undefined);
    }, [isHome]);

    const openRecipe = useCallback(async (to: Partial<Path>, options: NavigateOptions) => {
        // Рецепт открыли сразу после запуска, код его страницы ещё не успел скачаться. На время перехода браузер
        // останавливает экран, поэтому ждём код до него, а на медленной сети открываем рецепт обычным переходом
        const isLoaded = await waitForRecipePage();
        // Нажали дважды подряд: рецепт уже открывается
        if (window.location.pathname === to.pathname) return;

        isShownByBrowser = false;
        void navigate(to, { ...options, viewTransition: isLoaded });
    }, [navigate]);

    // Адрес роутер меняет до начала перехода
    useLayoutEffect(() => {
        if (!isActive) return;
        const root = document.documentElement;
        const direction = matchPath(AppRoute.Recipe, window.location.pathname) ? "open" : "close";
        root.dataset.recipeTransition = isShownByBrowser ? "none" : direction;
        return () => {
            delete root.dataset.recipeTransition;
        };
    }, [isActive]);

    return { isActive, openRecipe };
};
