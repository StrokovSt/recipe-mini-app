import { createContext } from "react";
import type { NavigateOptions, Path } from "react-router-dom";

// Открыть рецепт с карточки так, чтобы её обложка выросла в страницу. Сам переход делает AppRouter (useRecipeTransition):
// у ссылок внутри <Routes> роутер отбрасывает viewTransition, работает он только уровнем выше
export const OpenRecipeContext = createContext<(to: Partial<Path>, options: NavigateOptions) => void>(() => {});
