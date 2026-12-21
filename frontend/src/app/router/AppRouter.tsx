import { AnimatePresence } from "motion/react";
import { lazy, Suspense, useCallback, useState } from "react";
import { Route, Routes, useLocation, useMatch } from "react-router-dom";

import { useLayoutMode } from "@/shared/lib/layout";
import { VideoLayoutContext } from "@/shared/lib/layout/VideoLayoutContext";

import { routeConfig } from "./config";
import { AppRoute } from "./routes";

const TabletCollection = lazy(() => import("./TabletCollection"));

export function AppRouter() {
    const location = useLocation();
    const isTablet = useLayoutMode() === "tablet";
    const [playerLayout, setPlayerLayout] = useState<boolean | null>(null);
    const tablet = playerLayout ?? isTablet;
    const setPlaying = useCallback((open: boolean) => {
        setPlayerLayout(open ? tablet : null);
    }, [tablet]);
    const recipe = useMatch(AppRoute.Recipe);
    // У списка и открытого рецепта один экземпляр страницы. Меняется только содержимое справа.
    const collection = tablet && (location.pathname === AppRoute.Home || recipe);

    // fallback не нужен: шапка общая и стоит на месте, а котик показывается в самих страницах
    return (
        <VideoLayoutContext.Provider value={setPlaying}>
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
        </VideoLayoutContext.Provider>
    );
}
