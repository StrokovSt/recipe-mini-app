import clsx from "clsx";
import type { ReactNode } from "react";

import styles from "./Checkbox.module.scss";

interface CheckboxProps {
    label: ReactNode;
    // Приписка справа (например, количество), её не зачёркивает
    aside?: ReactNode;
    checked: boolean;
    onChange: (checked: boolean) => void;
    // bullet — точка, как в обычном списке: галочка рисуется на её месте
    variant?: "box" | "bullet";
    className?: string;
}

// Пункт списка дел: квадрат, в котором при отметке рисуется галочка.
// Отмеченный пункт зачёркнут и приглушён. Нажимается вся строка
export const Checkbox = (props: CheckboxProps) => {
    const { label, aside, checked, onChange, variant = "box", className } = props;

    return (
        <label className={clsx(styles.checkbox, variant === "bullet" && styles.bullet, checked && styles.checked, className)}>
            <input
                type="checkbox"
                className={styles.input}
                checked={checked}
                onChange={(event) => onChange(event.target.checked)}
            />
            <span className={styles.label}>{label}</span>
            {aside && <span className={styles.aside}>{aside}</span>}
        </label>
    );
};
