import { Navigate, useLocation } from "react-router-dom";

import { AppRoute } from "./routes";

// Старый адрес импорта (ссылки со страниц Telegraph, закладки): импорт теперь на странице добавления.
// Параметры сохраняем, ?url= подставит ссылку в поле
export function ImportRedirect() {
    const { search } = useLocation();
    return <Navigate to={`${AppRoute.AddRecipe}${search}`} replace />;
}
