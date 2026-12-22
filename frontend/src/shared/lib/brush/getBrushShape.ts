// В brush.scss чередуем шесть фактурных мазков и шесть росчерков.
export const BRUSH_SHAPES = 12;

// Форма мазка по месту карточки в списке: формы идут по очереди, соседние всегда разные
export const getBrushShape = (index: number) => index % BRUSH_SHAPES + 1;
