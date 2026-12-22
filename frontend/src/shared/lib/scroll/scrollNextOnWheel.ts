import type { WheelEvent } from "react";

// Firefox присылает прокрутку в строках, а не в пикселях
const LINE_HEIGHT = 16;

// Шапка карточки стоит над прокруткой, и колёсико над ней ничего не двигало бы. Передаём его блоку под шапкой
export const scrollNextOnWheel = ({ currentTarget, ctrlKey, deltaY, deltaMode }: WheelEvent<HTMLElement>) => {
    // Ctrl + колёсико меняет масштаб страницы
    if (ctrlKey) return;
    currentTarget.nextElementSibling?.scrollBy(0, deltaMode === 0 ? deltaY : deltaY * LINE_HEIGHT);
};
