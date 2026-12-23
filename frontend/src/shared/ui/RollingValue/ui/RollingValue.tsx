import { useLayoutEffect, useRef } from "react";

import { EASING_BASE } from "@/shared/config/animation";
import { getAnimations } from "@/shared/lib/animations";

import styles from "./RollingValue.module.scss";

const ROLL_MS = 200;

interface RollingValueProps {
    // Что показываем: число или готовый текст, например «750 г»
    text: string | number;
    // Число, от которого зависит текст: выросло — новое значение приходит снизу, уменьшилось — сверху
    by: number;
}

// Значение, которое меняют кнопками: новое мягко подъезжает на место прежнего
export const RollingValue = ({ text, by }: RollingValueProps) => {
    const ref = useRef<HTMLSpanElement>(null);
    const shownRef = useRef({ text, by, time: 0 });

    useLayoutEffect(() => {
        const previous = shownRef.current;
        if (previous.text === text) return;

        const time = performance.now();
        shownRef.current = { text, by, time };
        // Кнопку держат, значения бегут одно за другим: каждое успевало бы только побледнеть
        if (!getAnimations() || time - previous.time < ROLL_MS) return;

        const from = by > previous.by ? "0.4em" : "-0.4em";
        ref.current?.animate(
            { opacity: [0.2, 1], transform: [`translateY(${from})`, "none"] },
            { duration: ROLL_MS, easing: EASING_BASE },
        );
    }, [text, by]);

    return <span ref={ref} className={styles.value}>{text}</span>;
};
