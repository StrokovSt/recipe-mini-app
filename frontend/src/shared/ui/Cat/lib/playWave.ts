// Разгоняется: у котика медленно, к углам экрана быстро
const EASING = "cubic-bezier(0.55, 0.03, 0.7, 0.8)";
// Край размыт широко, непрозрачна только эта доля круга
const SOLID = 0.4;
const MASK = `radial-gradient(closest-side, #000 ${SOLID * 100}%, #000a 60%, #0004 80%, transparent)`;
// Safari и все браузеры айфона растущую маску рисуют рывками: там содержимое проступает целиком, как без котика
const isSafari = navigator.vendor.startsWith("Apple");

// Волна из точки экрана открывает содержимое: круглая маска с мягким краем растёт, пока не закроет весь экран
export function playWave(element: HTMLElement, { x, y }: { x: number; y: number }) {
    if (isSafari) return;

    const box = element.getBoundingClientRect();
    const left = x - box.left;
    const top = y - box.top;
    const farthest = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    const getFrame = (radius: number) => ({
        maskImage: MASK,
        maskRepeat: "no-repeat",
        // Тени карточек и обложка рецепта выходят за край элемента: их маска открывает, а не срезает
        maskClip: "no-clip",
        maskSize: `${radius * 2}px ${radius * 2}px`,
        maskPosition: `${left - radius}px ${top - radius}px`,
    });
    element.animate([getFrame(0), getFrame(farthest / SOLID)], {
        duration: 480 + farthest * 0.2,
        easing: EASING,
    });
}
