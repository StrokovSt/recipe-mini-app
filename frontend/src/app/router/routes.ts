import type { ComponentType } from "react";

export const AppRoute = {
    Home: "/",
    Recipe: "/recipe/:id",
    AddRecipe: "/add",
    ImportRecipe: "/add/import",
    CreateRecipe: "/add/form",
    Draft: "/add/draft/:id",
    Drafts: "/add/drafts",
    EditRecipe: "/edit/:id",
    Sections: "/sections",
    Profile: "/profile",
    Settings: "/settings",
    About: "/about",
    // Любой неизвестный адрес
    NotFound: "*",
} as const;

export type AppRoute = (typeof AppRoute)[keyof typeof AppRoute];

export const buildRoute = {
    recipe: (id: string) => `/recipe/${id}`,
    editRecipe: (id: string) => `/edit/${id}`,
    draft: (id: string) => `/add/draft/${id}`,
    // Черновик, который форма нового рецепта создала сама: страница остаётся той же
    ownDraft: (id: string) => `/add/form?draft=${id}`,
    // Главная с включённым фильтром
    homeByCategory: (id: string) => `/?category=${id}`,
    homeByTag: (id: string) => `/?tag=${id}`,
};

// Страница из lazyWithPreload: компонент и загрузка его кода заранее
interface LazyPage {
    Component: ComponentType;
    preload: () => Promise<unknown>;
}

export interface RouteConfig {
    path: AppRoute;
    page: LazyPage;
    // Другая страница на компьютере. Адреса с одной и той же desktopPage там открывают один экран
    desktopPage?: LazyPage;
    protected?: boolean;
}