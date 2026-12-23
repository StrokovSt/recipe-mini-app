import type { MouseEvent } from "react";
import { useLocation } from "react-router-dom";

import type { AppRoute } from "@/app/router/routes";
import { scrollPageToTop } from "@/shared/lib/scroll";

// Нажали на раздел, который уже открыт: страница поднимается к началу, как в других приложениях.
// Переходить некуда, лишняя запись в истории не нужна. Поиск и фильтры на телефоне остаются (keepSearch),
// на планшете и компьютере такое нажатие, как и раньше, их сбрасывает
export const useScrollTopOnActive = ({ keepSearch = false } = {}) => {
    const { pathname, search } = useLocation();

    return (to: AppRoute) => (event: MouseEvent) => {
        // Новая вкладка и другие особые нажатия остаются браузеру
        if (pathname !== to || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (keepSearch || !search) event.preventDefault();
        scrollPageToTop();
    };
};
