import { type RefObject, useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";

import type { Recipe } from "@recipe/common";

// Карточки доезжают на новые места (cardsMotion) и только потом замеряем
const SETTLE_MS = 700;

interface Measured {
    recipes: Recipe[];
    language: string;
    width: number;
    height: number;
}

// Последний замер: вернулись в коллекцию — список сразу строится без карточек за экраном
let last: Measured | undefined;

// Массив после возврата в коллекцию новый, а сами рецепты в кэше те же, пока их не правили
const isSameList = (before: Recipe[], after: Recipe[]) =>
    before === after || (before.length === after.length && before.every((recipe, index) => recipe === after[index]));

const subscribe = (onChange: () => void) => {
    window.addEventListener("resize", onChange);
    return () => window.removeEventListener("resize", onChange);
};
const getWidth = () => window.innerWidth;

// Телефон: карточки за экраном браузер не рисует (content-visibility), иначе слабый телефон подвисает на всём списке.
// Все строки сетки ростом с самую высокую карточку, поэтому рост сначала меряем на целом списке: без него
// список прыгал бы при прокрутке. Возвращает высоту карточки или undefined, пока рисовать нужно всё
export const useOffscreenCards = (listRef: RefObject<HTMLElement | null>, recipes: Recipe[], isEnabled: boolean) => {
    const { i18n: { language } } = useTranslation();
    const width = useSyncExternalStore(subscribe, getWidth);
    const [measured, setMeasured] = useState(last);
    const isActual = !!measured && isSameList(measured.recipes, recipes) && measured.language === language && measured.width === width;

    useEffect(() => {
        if (!isEnabled || isActual || recipes.length === 0) return;

        let isCancelled = false;
        const timer = setTimeout(() => {
            // Со шрифтом на замену высота была бы другой
            void document.fonts.ready.then(() => {
                const card = listRef.current?.querySelector("[data-card] > a");
                if (isCancelled || !card) return;
                last = { recipes, language, width, height: card.getBoundingClientRect().height };
                setMeasured(last);
            });
        }, SETTLE_MS);

        return () => {
            isCancelled = true;
            clearTimeout(timer);
        };
    }, [isEnabled, isActual, listRef, recipes, language, width]);

    return isEnabled && isActual ? measured.height : undefined;
};
