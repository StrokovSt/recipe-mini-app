export interface Spot {
    x: number;
    y: number;
    size: number;
    height: number;
}

// Где стоит место для котика, когда всё доехало: сдвиги появляющейся страницы вычитаем, иначе котик ехал бы вместе с ней.
// isSettled — страница уже видна целиком и никуда не едет
export function measurePlace(place: HTMLElement): Spot & { isSettled: boolean } {
    const rect = place.getBoundingClientRect();
    let { x, y } = rect;
    let isSettled = true;

    for (let node: HTMLElement | null = place; node; node = node.parentElement) {
        const { opacity, transform } = getComputedStyle(node);
        if (opacity !== "1") isSettled = false;

        // «none» тоже единичная матрица
        const { e, f, isIdentity } = new DOMMatrixReadOnly(transform);
        if (isIdentity) continue;
        x -= e;
        y -= f;
        isSettled = false;
    }

    return { x, y, size: rect.width, height: rect.height, isSettled };
}
