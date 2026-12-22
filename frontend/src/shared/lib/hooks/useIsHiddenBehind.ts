import { useEffect, useState } from "react";

// true, когда элемент целиком ушёл вверх под cover (например, под липкую шапку страницы).
// rest — раньше: из-под cover осталось видно не больше стольких пикселей
export const useIsHiddenBehind = (
    target: HTMLElement | null,
    cover: HTMLElement | null,
    rest = 0
) => {
    const [isHidden, setIsHidden] = useState(false);

    useEffect(() => {
        if (!target || !cover) return;

        // Высота шапки зависит от безопасной зоны экрана и ориентации устройства.
        let observer: IntersectionObserver | undefined;
        const resize = new ResizeObserver(() => {
            observer?.disconnect();
            const bottom = cover.getBoundingClientRect().bottom + rest;
            observer = new IntersectionObserver(
                ([entry]) => setIsHidden(!entry.isIntersecting && entry.boundingClientRect.top < bottom),
                { rootMargin: `-${bottom}px 0px 0px 0px` }
            );
            observer.observe(target);
        });
        resize.observe(cover);

        return () => {
            resize.disconnect();
            observer?.disconnect();
        };
    }, [target, cover, rest]);

    return !!target && isHidden;
};
