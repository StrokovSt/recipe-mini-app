export interface Spot {
    x: number;
    y: number;
    size: number;
}

// Где стоит место для котика, когда всё доехало: сдвиги появляющейся страницы вычитаем.
export function measurePlace(place: HTMLElement): Spot {
    const rect = place.getBoundingClientRect();
    let { x, y } = rect;

    for (let node: HTMLElement | null = place; node; node = node.parentElement) {
        // У «none» сдвиг нулевой
        const { e, f } = new DOMMatrixReadOnly(getComputedStyle(node).transform);
        x -= e;
        y -= f;
    }

    return { x, y, size: rect.width };
}
