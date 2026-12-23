import { storage } from "@/shared/lib/storage";

// Экран входа показывает горы на фоне в полную силу, остальные страницы приглушают их под текстом.
// Выбор помним: при обновлении страницы index.html ставит его до первого кадра, и фон не мигает
export const setBrightBackdrop = (isBright: boolean) => {
    document.documentElement.toggleAttribute("data-bright-backdrop", isBright);

    if (isBright) storage.set("backdrop", "bright");
    else storage.remove("backdrop");
};
