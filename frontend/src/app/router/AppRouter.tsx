import { AnimatePresence } from "motion/react";
import { lazy, Suspense } from "react";
import { Route, Routes, useLocation, useMatch } from "react-router-dom";

import { useLayoutMode } from "@/shared/lib/layout";

import { routeConfig } from "./config";
import { AppRoute } from "./routes";

const TabletCollection = lazy(() => import("./TabletCollection"));

export function AppRouter() {
    const location = useLocation();
    const tablet = useLayoutMode() === "tablet";
    const recipe = useMatch(AppRoute.Recipe);
    // У списка и открытого рецепта один экземпляр страницы. Меняется только содержимое справа.
    const collection = tablet && (location.pathname === AppRoute.Home || recipe);

    // fallback не нужен: шапка общая и стоит на месте, а котик показывается в самих страницах
    return (
        <Suspense fallback={null}>
            <AnimatePresence mode="wait" initial={false}>
                <Routes location={location} key={collection ? "tablet-collection" : location.pathname}>
                    {routeConfig.map(({ path, page: { Component } }) => (
                        <Route key={path} path={path} element={
                            tablet && (path === AppRoute.Home || path === AppRoute.Recipe)
                                ? <TabletCollection />
                                : <Component />
                        } />
                    ))}
                </Routes>
            </AnimatePresence>
        </Suspense>
    );
}
