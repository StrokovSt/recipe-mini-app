import { createContext, useContext } from "react";

export const PageShownContext = createContext(true);

// Контент страницы уже проявился. Нужно шапке, чтобы не меняться раньше фото под ней, и обучению, которое идёт поверх страницы
export const useIsPageShown = () => useContext(PageShownContext);
