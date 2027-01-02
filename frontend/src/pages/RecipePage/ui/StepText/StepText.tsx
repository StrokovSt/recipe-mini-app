import clsx from "clsx";

import styles from "./StepText.module.scss";

interface StepTextProps {
    index: number;
    text: string;
    isDone: boolean;
    onToggle: () => void;
    className?: string;
}

// Шаг рецепта с номером. Тап вычёркивает его: «сделал»
export function StepText({ index, text, isDone, onToggle, className }: StepTextProps) {
    return (
        <button type="button" className={clsx(styles.step, isDone && styles.done, className)} aria-pressed={isDone} onClick={onToggle}>
            <span className={styles.number}>{index + 1}</span>
            <span className={styles.text}>{text}</span>
        </button>
    );
}
