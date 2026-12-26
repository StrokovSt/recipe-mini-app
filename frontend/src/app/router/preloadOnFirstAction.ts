import { onFirstAction } from "@/shared/lib/first-action";
import { registerServiceWorker } from "@/shared/lib/pwa";
import { splashHidden } from "@/shared/lib/splash";
import { preloadBottomSheet } from "@/shared/ui/BottomSheet";
import { preloadCat } from "@/shared/ui/Cat";
import { preloadModal } from "@/shared/ui/Modal";

import { preloadPages } from "./config";

const warmUpBottomSheet = () => preloadBottomSheet().catch(() => undefined);

// Код остальных страниц и окон (и service worker) качаем в фоне, когда первая страница уже показана и человек начал ею пользоваться
// (коснулся, прокрутил, нажал клавишу). Так он не отбирает сеть у данных и обложек, а Lighthouse
// не видит лишних цепочек запросов при загрузке. Вызывается из main.tsx после firstPageShown
export const preloadOnFirstAction = () => {
    // Приложение уже на устройстве: новую версию ищем, не дожидаясь первого действия
    if (navigator.serviceWorker?.controller) registerServiceWorker();

    // Первым нажатием часто открывают фильтры. Если сеть подвела, повторим при первом действии.
    void splashHidden.then(warmUpBottomSheet);

    onFirstAction(() => {
        void warmUpBottomSheet();
        preloadModal();
        preloadPages();
        void preloadCat();
        registerServiceWorker();
    });
};
