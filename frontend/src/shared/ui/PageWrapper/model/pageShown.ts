import { createContext, useContext } from "react";

export const PageShownContext = createContext(true);

// Контент страницы уже проявился. Нужно шапке, чтобы не меняться раньше фото под ней, и обучению, которое идёт поверх страницы
export const useIsPageShown = () => useContext(PageShownContext);

export const PageCoveredContext = createContext(false);

// Показанную страницу накрыл котик-загрузчик, например рецепт сохраняется. Нужно форме, чтобы спрятать свою шапку и кнопки
// вместе с содержимым: возвращаются они тоже вместе
export const useIsPageCovered = () => useContext(PageCoveredContext);
