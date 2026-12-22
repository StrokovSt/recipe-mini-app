// Обложки, которые уже загрузили карточки в списке: адрес фото в рецепте → копия, которую выбрал браузер.
// Страница рецепта показывает её, пока качается большая: иначе обложка на полпути из карточки сменялась бы пустым фоном
const copies = new Map<string, string>();

export const rememberCardCover = (url: string, image: HTMLImageElement | null) => {
    if (image?.currentSrc) copies.set(url, image.currentSrc);
};

export const getCardCover = (url: string) => copies.get(url);
