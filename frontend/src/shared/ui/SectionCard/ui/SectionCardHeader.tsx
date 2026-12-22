import clsx from "clsx";
import type { ReactNode } from "react";

import styles from "./SectionCard.module.scss";

export interface SectionCardHeaderProps {
    title: string;
    description?: string;
    // Знак в рамке-печати слева от заголовка, например «一»
    mark?: string;
    // Кнопка в шапке справа, например «+ Группа»
    action?: ReactNode;
    className?: string;
}

// Шапка карточки-секции: печать с номером, заголовок и подпись. Отдельно нужна там, где шапка стоит над прокруткой
export const SectionCardHeader = ({ title, description, mark, action, className }: SectionCardHeaderProps) => (
    <header className={clsx(styles.header, className)}>
        {mark && (
            <span className={styles.mark} aria-hidden>
                {mark}
            </span>
        )}
        <div className={styles.heading}>
            <h2 className={styles.title}>{title}</h2>
            {description && <p className={styles.description}>{description}</p>}
        </div>
        {action}
    </header>
);
