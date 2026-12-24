import { m, type MotionStyle } from "motion/react";
import { Component, createRef, type ReactNode } from "react";

import { TRANSITION_BASE } from "@/shared/config/animation";
import { getAnimations } from "@/shared/lib/animations";

import { animateCards, type CardPlaces, readCardPlaces } from "../lib/cardsMotion";

interface CardsMotionProps {
    // Какие карточки в списке и в каком порядке
    order: string;
    className: string;
    style?: MotionStyle;
    // Список сменяет сообщение и ждёт, пока котик из него уйдёт
    isHidden: boolean;
    children: ReactNode;
}

// Список карточек (элементы с data-card). Когда меняется набор или порядок, оставшиеся едут на новые места, лишние гаснут,
// новые проявляются. Весь список гаснет и проявляется, только если вместо него сообщение о пустом поиске.
// Класс, а не функция: место карточек перед самой сменой умеет замерить только getSnapshotBeforeUpdate
export class CardsMotion extends Component<CardsMotionProps, object, CardPlaces | null> {
    private readonly listRef = createRef<HTMLDivElement>();

    getSnapshotBeforeUpdate(prevProps: CardsMotionProps) {
        const list = this.listRef.current;
        return list && prevProps.order !== this.props.order && getAnimations() ? readCardPlaces(list) : null;
    }

    componentDidUpdate(_prevProps: CardsMotionProps, _prevState: object, before: CardPlaces | null) {
        if (before && this.listRef.current) animateCards(this.listRef.current, before);
    }

    render() {
        return (
            <m.div
                ref={this.listRef}
                className={this.props.className}
                style={this.props.style}
                initial={{ opacity: 0 }}
                animate={{ opacity: this.props.isHidden ? 0 : 1 }}
                exit={{ opacity: 0 }}
                transition={TRANSITION_BASE}
            >
                {this.props.children}
            </m.div>
        );
    }
}
