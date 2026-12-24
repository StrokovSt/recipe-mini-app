// Разгоняется: у котика медленно, к углам экрана быстро
const EASING = "cubic-bezier(0.55, 0.03, 0.7, 0.8)";
// Край размыт широко, непрозрачна только эта доля круга
const SOLID = 0.4;
const MASK = `radial-gradient(closest-side, #000 ${SOLID * 100}%, #000a 60%, #0004 80%, transparent)`;
// Тени карточек выходят за край блока
const SHADOW = 24;
// Safari и все браузеры айфона растущую маску рисуют рывками: там содержимое проступает целиком, как без котика
const isSafari = navigator.vendor.startsWith("Apple");

// Маска режет по краю элемента, а тени и обложка рецепта выходят за него. На время волны раздвигаем край прозрачной
// рамкой: внутри из-за неё ничего не сдвигается. Контент всей страницы — до краёв main, блок внутри — на ширину тени
function getBleed(element: HTMLElement, box: DOMRect) {
    const main = element.closest("main");
    if (!main) return [0, 0, 0, 0];

    const { x, y } = main.getBoundingClientRect();
    const space = [
        box.top - y,
        x + main.clientWidth - box.right,
        main.scrollHeight - main.scrollTop - (box.bottom - y),
        box.left - x,
    ];
    const limit = element.parentElement === main ? Infinity : SHADOW;
    // Целые пиксели: дробную рамку браузер округляет, и контент съехал бы
    return space.map((side) => Math.floor(Math.max(0, Math.min(side, limit))));
}

// Волна из точки экрана открывает содержимое: круглая маска с мягким краем растёт, пока не закроет весь экран
export function playWave(element: HTMLElement, { x, y }: { x: number; y: number }) {
    if (isSafari) return;

    const box = element.getBoundingClientRect();
    const bleed = getBleed(element, box);
    const { marginTop, marginRight, marginBottom, marginLeft } = getComputedStyle(element);
    const margins = [marginTop, marginRight, marginBottom, marginLeft];
    const left = x - box.left + bleed[3];
    const top = y - box.top + bleed[0];
    const farthest = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    const getFrame = (radius: number) => ({
        maskImage: MASK,
        maskRepeat: "no-repeat",
        maskSize: `${radius * 2}px ${radius * 2}px`,
        maskPosition: `${left - radius}px ${top - radius}px`,
        boxSizing: "content-box",
        borderStyle: "solid",
        borderColor: "transparent",
        borderWidth: bleed.map((side) => `${side}px`).join(" "),
        margin: margins.map((margin, side) => `${parseFloat(margin) - bleed[side]}px`).join(" "),
    });
    element.animate([getFrame(0), getFrame(farthest / SOLID)], {
        duration: 480 + farthest * 0.2,
        easing: EASING,
    });
}
