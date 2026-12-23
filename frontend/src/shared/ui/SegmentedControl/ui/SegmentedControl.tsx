import clsx from "clsx";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

import styles from "./SegmentedControl.module.scss";

export interface SegmentedOption<T extends string> {
    id: T;
    label: ReactNode;
    icon?: ReactNode;
}

interface SegmentedControlProps<T extends string> {
    options: SegmentedOption<T>[];
    value: T;
    onChange: (id: T) => void;
    label?: string;
    variant?: "tray" | "book";
    className?: string;
}

// Стрелки ведут по кругу. Другие клавиши остаются странице
const KEY_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

// Переключатель из нескольких вариантов (тема, категории/теги):
// выбранный подсвечен плашкой, которая переезжает между вариантами
export const SegmentedControl = <T extends string>(props: SegmentedControlProps<T>) => {
    const { options, value, onChange, variant = "tray", className } = props;

    // Плашка одна и сдвигается на индекс выбранного варианта. Без layoutId: он мерил позицию на экране
    // и на телефоне плашка прилетала снизу, когда под переключателем менялась высота контента
    const index = options.findIndex((option) => option.id === value);
    const pillStyle = { "--count": options.length, "--index": index } as CSSProperties;

    // Как у обычных радиокнопок: Tab приводит к выбранному варианту, а стрелки выбирают соседний
    const keyDownHandler = (event: KeyboardEvent<HTMLButtonElement>) => {
        const step = KEY_STEPS[event.key];
        if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();

        const buttons = Array.from(event.currentTarget.parentElement!.querySelectorAll<HTMLElement>("[role=radio]"));
        const next = (buttons.indexOf(event.currentTarget) + step + buttons.length) % buttons.length;
        buttons[next].focus();
        onChange(options[next].id);
    };

    return (
        <div className={clsx(styles.wrap, variant === "book" && styles.book, className)} role="radiogroup" aria-label={props.label}>
            {index >= 0 && variant === "tray" && <span className={styles.pill} style={pillStyle} />}
            {options.map((option, optionIndex) => {
                const isActive = option.id === value;

                return (
                    <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        tabIndex={optionIndex === Math.max(index, 0) ? 0 : -1}
                        className={clsx(styles.option, isActive && styles.optionActive)}
                        onClick={() => onChange(option.id)}
                        onKeyDown={keyDownHandler}
                    >
                        {option.icon}
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
};
