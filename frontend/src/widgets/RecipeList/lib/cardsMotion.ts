import { EASING_BASE } from "@/shared/config/animation";

// Карточка едет на новое место столько же, сколько появляется новая (TRANSITION_BASE)
const MOVE_MS = 300;
const LEAVE_MS = 160;
// Новые появляются лесенкой: шаг между карточками и сколько карточек ждут своей очереди, остальные идут вместе с последней
const STAGGER_MS = 40;
const STAGGER_MAX = 8;
// Запас вокруг обрезанной карточки, чтобы не срезать её тень (px)
const SHADOW = 32;

interface CardPlace {
    node: HTMLElement;
    rect: DOMRect;
    opacity: number;
}
export type CardPlaces = Map<string, CardPlace>;

const isOnScreen = ({ top, bottom, left, right }: DOMRect) =>
    bottom > 0 && right > 0 && top < window.innerHeight && left < window.innerWidth;

const getCards = (list: HTMLElement) => Array.from(list.querySelectorAll<HTMLElement>(":scope > [data-card]"));

// Где карточки стоят сейчас. Если они ещё едут после прошлой смены, то там, где их видно
export const readCardPlaces = (list: HTMLElement): CardPlaces => new Map(getCards(list).map(node => [
    node.dataset.card!,
    { node, rect: node.getBoundingClientRect(), opacity: node.getAnimations().length > 0 ? Number(getComputedStyle(node).opacity) : 1 },
]));

// Карточка, которой больше нет в списке: остаётся на прежнем месте поверх сетки и гаснет
const fadeOut = (list: HTMLElement, card: HTMLElement, { rect, opacity }: CardPlace) => {
    const { top, left } = list.getBoundingClientRect();
    card.getAnimations().forEach(animation => { animation.cancel(); });
    card.removeAttribute("data-card");
    card.inert = true;
    Object.assign(card.style, {
        position: "absolute",
        margin: "0",
        gridArea: "auto",
        top: `${rect.top - top}px`,
        left: `${rect.left - left}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
    });
    // Первой в списке: карточки, которые едут на новые места, проходят над ней
    list.prepend(card);
    card.animate({ opacity: [opacity, 0] }, { duration: LEAVE_MS, easing: "linear", fill: "forwards" }).onfinish = () => card.remove();
};

// Оставшаяся карточка едет с прежнего места на новое и ни на миг не гаснет. Выросла (широкая и высокая в живой сетке) —
// раскрывается от прежнего размера: растянутый текст был бы заметнее
const move = (card: HTMLElement, { rect: from, opacity }: CardPlace, to: DOMRect) => {
    const x = from.left - to.left;
    const y = from.top - to.top;
    const right = Math.max(to.width - from.width, 0);
    const bottom = Math.max(to.height - from.height, 0);
    const isGrown = right > 1 || bottom > 1;
    if (Math.abs(x) < 1 && Math.abs(y) < 1 && !isGrown && opacity === 1) return;

    card.animate({
        transform: [`translate(${x}px, ${y}px)`, "none"],
        opacity: [opacity, 1],
        ...(isGrown && {
            clipPath: [
                `inset(${-SHADOW}px ${right || -SHADOW}px ${bottom || -SHADOW}px ${-SHADOW}px)`,
                `inset(${-SHADOW}px)`,
            ],
        }),
    }, { duration: MOVE_MS, easing: EASING_BASE });
};

// Список уже новый, before — где карточки стояли до этого. Двигаем только то, что видно на экране
export const animateCards = (list: HTMLElement, before: CardPlaces) => {
    const cards = getCards(list);
    cards.forEach(card => card.getAnimations().forEach(animation => { animation.cancel(); }));
    // Сначала все замеры, потом все изменения: иначе браузер считал бы раскладку заново на каждой карточке
    const places = cards.map(card => ({ card, to: card.getBoundingClientRect(), from: before.get(card.dataset.card!) }));

    let entered = 0;
    places.forEach(({ card, to, from }) => {
        if (from) before.delete(card.dataset.card!);
        const wasOnScreen = !!from && isOnScreen(from.rect);
        if (!isOnScreen(to)) {
            // Уехала за край экрана: на прежнем месте гаснет её копия
            if (wasOnScreen) fadeOut(list, card.cloneNode(true) as HTMLElement, from);
        } else if (wasOnScreen) {
            move(card, from, to);
        } else {
            card.animate(
                { opacity: [0, 1], transform: ["translateY(8px)", "none"] },
                { duration: MOVE_MS, easing: EASING_BASE, delay: Math.min(entered++, STAGGER_MAX) * STAGGER_MS, fill: "backwards" },
            );
        }
    });
    before.forEach(place => {
        if (isOnScreen(place.rect)) fadeOut(list, place.node, place);
    });
};
