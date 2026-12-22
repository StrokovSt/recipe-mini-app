import { matchPath } from "react-router-dom";

import { lazyWithPreload } from "@/shared/lib/lazy";

import { ImportRedirect } from "./ImportRedirect";
import { AppRoute, type RouteConfig } from "./routes";

// Вход не входит в фоновую загрузку страниц авторизованного пользователя.
export const loginPage = lazyWithPreload(() => import("@/pages/LoginPage").then(m => ({ default: m.LoginPage })));

const PAGES = {
    HomePage: lazyWithPreload(() => import("@/pages/HomePage").then(m => ({ default: m.HomePage }))),
    RecipePage: lazyWithPreload(() => import("@/pages/RecipePage").then(m => ({ default: m.RecipePage }))),
    AddRecipePage: lazyWithPreload(() => import("@/pages/AddRecipePage").then(m => ({ default: m.AddRecipePage }))),
    CreateRecipePage: lazyWithPreload(() => import("@/pages/CreateRecipePage").then(m => ({ default: m.CreateRecipePage }))),
    DraftsPage: lazyWithPreload(() => import("@/pages/DraftsPage").then(m => ({ default: m.DraftsPage }))),
    SectionsPage: lazyWithPreload(() => import("@/pages/SectionsPage").then(m => ({ default: m.SectionsPage }))),
    EditRecipePage: lazyWithPreload(() => import("@/pages/EditRecipePage").then(m => ({ default: m.EditRecipePage }))),
    ProfilePage: lazyWithPreload(() => import("@/pages/ProfilePage").then(m => ({ default: m.ProfilePage }))),
    SettingsPage: lazyWithPreload(() => import("@/pages/SettingsPage").then(m => ({ default: m.SettingsPage }))),
    AboutPage: lazyWithPreload(() => import("@/pages/AboutPage").then(m => ({ default: m.AboutPage }))),
    NotFoundPage: lazyWithPreload(() => import("@/pages/NotFoundPage").then(m => ({ default: m.NotFoundPage }))),
};

let isPreloaded = false;

// Подгружаем код всех страниц в фоне один раз, чтобы переходы были без ожидания
export const preloadPages = () => {
    if (isPreloaded) return;
    isPreloaded = true;
    Object.values(PAGES).forEach(({ preload }) => preload());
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
        page: { Component: ImportRedirect, preload: () => Promise.resolve() },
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
    },
    {
        path: AppRoute.Settings,
        page: PAGES.SettingsPage,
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

// Дольше этого нажатие без ответа заметно, мс
const PAGE_WAIT = 300;

// Код страницы рецепта: true — загружен и страница откроется сразу, false — за PAGE_WAIT не успел или не загрузился
export const waitForRecipePage = () => Promise.race([
    PAGES.RecipePage.preload().then(() => true, () => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), PAGE_WAIT)),
]);

export const preloadCurrentPage = () => {
    return routeConfig.find(({ path }) => matchPath(path, location.pathname))?.page.preload();
};
