import { createContext } from "react";

// Сторона, в которую листаются страницы: sign 1 — дальше по меню, -1 — назад
export interface PageDirection {
    axis: "X" | "Y";
    sign: 1 | -1;
}

// null — страница проявляется на месте
export const PageDirectionContext = createContext<PageDirection | null>(null);
