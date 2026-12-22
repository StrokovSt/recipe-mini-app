import { onFirstAction } from "@/shared/lib/first-action";
import { registerServiceWorker } from "@/shared/lib/pwa";
import { preloadBottomSheet } from "@/shared/ui/BottomSheet";
import { preloadModal } from "@/shared/ui/Modal";
import { preloadLoader } from "@/shared/ui/Spinner";

import { preloadPages } from "./config";

// Код остальных страниц, шторок и окон (и service worker) качаем в фоне, когда первая страница уже показана и человек начал ею пользоваться
// (коснулся, прокрутил, нажал клавишу). Так он не отбирает сеть у данных и обложек, а Lighthouse
// не видит лишних цепочек запросов при загрузке. Вызывается из main.tsx после firstPageShown
export const preloadOnFirstAction = () => {
    // Приложение уже на устройстве: новую версию ищем, не дожидаясь первого действия
    if (navigator.serviceWorker?.controller) registerServiceWorker();

    onFirstAction(() => {
        // Шторки первыми: первое действие часто и есть открытие меню или фильтров
        preloadBottomSheet();
        preloadModal();
        preloadLoader();
        preloadLoader("catMagnifier");
        preloadPages();
        registerServiceWorker();
    });
};
