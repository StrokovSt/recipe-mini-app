import { matchPath } from "react-router-dom";

import type { LayoutMode } from "@/shared/lib/layout";
import type { PageDirection } from "@/shared/ui/PageWrapper";

import { AppRoute } from "./routes";

const RECIPES = [AppRoute.Home, AppRoute.Recipe, AppRoute.EditRecipe];
const ADDING = [AppRoute.AddRecipe, AppRoute.ImportRecipe, AppRoute.Drafts, AppRoute.CreateRecipe, AppRoute.Draft];
const ACCOUNT = [AppRoute.Profile, AppRoute.Settings, AppRoute.About];

// Страницы в том порядке, в каком их кнопки стоят в меню, вложенные — сразу за своей
const PHONE_ORDER: AppRoute[] = [...RECIPES, ...ADDING, AppRoute.Sections, ...ACCOUNT];
const TABLET_ORDER: AppRoute[] = [...RECIPES, AppRoute.Sections, ...ADDING, ...ACCOUNT];
// На компьютере «Добавить» стоит над коллекцией, а у черновиков своя кнопка под ней
const DESKTOP_ORDER: AppRoute[] = [
    AppRoute.AddRecipe, AppRoute.ImportRecipe, AppRoute.CreateRecipe,
    ...RECIPES, AppRoute.Drafts, AppRoute.Draft, AppRoute.Sections, ...ACCOUNT,
];

const getPlace = (order: AppRoute[], pathname: string) => order.findIndex((path) => matchPath(path, pathname));

// Откуда приезжает новая страница: на телефоне и планшете меню стоит в ряд, на компьютере столбиком.
// null — страницы нет в меню или место то же, тогда она просто проявляется
export const getPageDirection = (from: string, to: string, mode: LayoutMode): PageDirection | null => {
    const isDesktop = mode === "desktop" || mode === "wide";
    const order = isDesktop ? DESKTOP_ORDER : mode === "tablet" ? TABLET_ORDER : PHONE_ORDER;
    const before = getPlace(order, from);
    const after = getPlace(order, to);
    if (before === -1 || after === -1 || before === after) return null;

    return { axis: isDesktop ? "Y" : "X", sign: after > before ? 1 : -1 };
};
