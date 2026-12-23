import { AnimatePresence } from "motion/react";
import { lazy, Suspense, useCallback, useState } from "react";
import { Route, Routes, useLocation, useMatch } from "react-router-dom";

import { OpenRecipeContext } from "@/entities/recipe";
import { useLayoutMode } from "@/shared/lib/layout";
import { VideoLayoutContext } from "@/shared/lib/layout/VideoLayoutContext";

import { getRoutePage, routeConfig } from "./config";
import { AppRoute } from "./routes";
import { useRecipeTransition } from "./useRecipeTransition";

const TabletCollection = lazy(() => import("./TabletCollection"));

export function AppRouter() {
    const location = useLocation();
    const mode = useLayoutMode();
    const isTablet = mode === "tablet";
    const [playerLayout, setPlayerLayout] = useState<boolean | null>(null);
    const tablet = playerLayout ?? isTablet;
    const setPlaying = useCallback((open: boolean) => {
        setPlayerLayout(open ? tablet : null);
    }, [tablet]);
    const recipe = useMatch(AppRoute.Recipe);
    // У списка и открытого рецепта один экземпляр страницы. Меняется только содержимое справа.
    const collection = tablet && (location.pathname === AppRoute.Home || recipe);
    // На компьютере профиль и настройки — одна страница по двум адресам
    const account = (mode === "desktop" || mode === "wide")
        && (location.pathname === AppRoute.Profile || location.pathname === AppRoute.Settings);
    const pageKey = collection ? "tablet-collection" : account ? "desktop-account" : location.pathname;

    // Для перехода с обложкой браузеру нужны снимки обеих страниц, и сменяются они сразу:
    // новый AnimatePresence не ждёт, пока прежняя страница погаснет
    const { isActive, openRecipe } = useRecipeTransition();
    const [shown, setShown] = useState({ pageKey, generation: 0 });
    if (shown.pageKey !== pageKey) setShown({ pageKey, generation: shown.generation + (isActive ? 1 : 0) });

    // fallback не нужен: шапка общая и стоит на месте, а котик показывается в самих страницах
    return (
        <VideoLayoutContext.Provider value={setPlaying}>
            <OpenRecipeContext value={openRecipe}>
                <Suspense fallback={null}>
                    <AnimatePresence key={shown.generation} mode="wait" initial={false}>
                        <Routes location={location} key={pageKey}>
                            {routeConfig.map((route) => {
                                const { path } = route;
                                const { Component } = getRoutePage(route, mode);

                                return (
                                    <Route key={path} path={path} element={
                                        tablet && (path === AppRoute.Home || path === AppRoute.Recipe)
                                            ? <TabletCollection />
                                            : <Component />
                                    } />
                                );
                            })}
                        </Routes>
                    </AnimatePresence>
                </Suspense>
            </OpenRecipeContext>
        </VideoLayoutContext.Provider>
    );
}
