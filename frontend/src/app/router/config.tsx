import { matchPath } from "react-router-dom";

import { getLayoutMode, type LayoutMode } from "@/shared/lib/layout";
import { lazyWithPreload } from "@/shared/lib/lazy";

import { AppRoute, type RouteConfig } from "./routes";

// Экран входа: не адрес, его вместо страниц показывает AuthGate
export const loginPage = lazyWithPreload(() => import("@/pages/LoginPage").then(m => ({ default: m.LoginPage })));
// «О приложении» без входа: как работает Kokoro и сколько стоит
export const guestAboutPage = lazyWithPreload(() => import("@/pages/GuestAboutPage").then(m => ({ default: m.GuestAboutPage })));

// Что видит человек без входа по этому адресу
export const getGuestPage = (pathname: string) => matchPath(AppRoute.About, pathname) ? guestAboutPage : loginPage;

const PAGES = {
    HomePage: lazyWithPreload(() => import("@/pages/HomePage").then(m => ({ default: m.HomePage }))),
    RecipePage: lazyWithPreload(() => import("@/pages/RecipePage").then(m => ({ default: m.RecipePage }))),
    AddRecipePage: lazyWithPreload(() => import("@/pages/AddRecipePage").then(m => ({ default: m.AddRecipePage }))),
    CreateRecipePage: lazyWithPreload(() => import("@/pages/CreateRecipePage").then(m => ({ default: m.CreateRecipePage }))),
    ImportPage: lazyWithPreload(() => import("@/pages/ImportPage").then(m => ({ default: m.ImportPage }))),
    DraftsPage: lazyWithPreload(() => import("@/pages/DraftsPage").then(m => ({ default: m.DraftsPage }))),
    SectionsPage: lazyWithPreload(() => import("@/pages/SectionsPage").then(m => ({ default: m.SectionsPage }))),
    EditRecipePage: lazyWithPreload(() => import("@/pages/EditRecipePage").then(m => ({ default: m.EditRecipePage }))),
    ProfilePage: lazyWithPreload(() => import("@/pages/ProfilePage").then(m => ({ default: m.ProfilePage }))),
    SettingsPage: lazyWithPreload(() => import("@/pages/SettingsPage").then(m => ({ default: m.SettingsPage }))),
    AccountPage: lazyWithPreload(() => import("@/pages/AccountPage").then(m => ({ default: m.AccountPage }))),
    AboutPage: lazyWithPreload(() => import("@/pages/AboutPage").then(m => ({ default: m.AboutPage }))),
    NotFoundPage: lazyWithPreload(() => import("@/pages/NotFoundPage").then(m => ({ default: m.NotFoundPage }))),
};

let isPreloaded = false;

// Подгружаем код всех страниц в фоне один раз, чтобы переходы были без ожидания. И экран входа: он виден сразу после выхода
export const preloadPages = () => {
    if (isPreloaded) return;
    isPreloaded = true;
    [...Object.values(PAGES), loginPage, guestAboutPage].forEach(({ preload }) => preload());
};

export const routeConfig: RouteConfig[] = [
    {
        path: AppRoute.Home,
        page: PAGES.HomePage,
    },
    {
        path: AppRoute.Recipe,
        page: PAGES.RecipePage,
    },
    {
        path: AppRoute.AddRecipe,
        page: PAGES.AddRecipePage,
    },
    {
        path: AppRoute.ImportRecipe,
        page: PAGES.ImportPage,
    },
    {
        path: AppRoute.CreateRecipe,
        page: PAGES.CreateRecipePage,
    },
    {
        path: AppRoute.Draft,
        page: PAGES.CreateRecipePage,
    },
    {
        path: AppRoute.Drafts,
        page: PAGES.DraftsPage,
    },
    {
        path: AppRoute.Sections,
        page: PAGES.SectionsPage,
    },
    { 
        path: AppRoute.EditRecipe,
        page: PAGES.EditRecipePage,
    },
    {
        path: AppRoute.Profile,
        page: PAGES.ProfilePage,
        desktopPage: PAGES.AccountPage,
    },
    {
        path: AppRoute.Settings,
        page: PAGES.SettingsPage,
        desktopPage: PAGES.AccountPage,
    },
    {
        path: AppRoute.About,
        page: PAGES.AboutPage,
    },
    {
        path: AppRoute.NotFound,
        page: PAGES.NotFoundPage,
    },
];

export const preloadRecipePage = () => PAGES.RecipePage.preload();

// Дольше этого нажатие без ответа заметно, мс
const PAGE_WAIT = 300;

// Код страницы рецепта: true — загружен и страница откроется сразу, false — за PAGE_WAIT не успел или не загрузился
export const waitForRecipePage = () => Promise.race([
    preloadRecipePage().then(() => true, () => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), PAGE_WAIT)),
]);

// Страница адреса для раскладки: на компьютере у некоторых адресов она своя
export const getRoutePage = ({ page, desktopPage }: RouteConfig, mode: LayoutMode) =>
    (mode === "desktop" || mode === "wide") && desktopPage ? desktopPage : page;

export const preloadCurrentPage = () => {
    const route = routeConfig.find(({ path }) => matchPath(path, location.pathname));
    return route && getRoutePage(route, getLayoutMode()).preload();
};
