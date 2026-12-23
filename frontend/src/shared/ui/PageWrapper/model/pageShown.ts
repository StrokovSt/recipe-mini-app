import { createContext, useContext } from "react";

export const PageShownContext = createContext(true);

// Контент страницы уже проявился. Шапке это нужно, чтобы не меняться раньше фото под ней
export const useIsPageShown = () => useContext(PageShownContext);
