import { createContext } from "react";

// Место для названия в общей шапке (BookPage). undefined — названию место в самой странице,
// null — место в шапке ещё не отрисовано
export const TitlePlaceContext = createContext<HTMLElement | null | undefined>(undefined);
