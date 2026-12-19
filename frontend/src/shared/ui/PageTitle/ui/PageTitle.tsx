import type { ReactNode } from "react";

import styles from "./PageTitle.module.scss";

interface PageTitleProps {
    title: ReactNode;
    // Счётчик рядом с названием
    hint?: ReactNode;
    // Справа от названия: кнопки, переключатель
    children?: ReactNode;
}

export const PageTitle = (props: PageTitleProps) => {
    const { title, hint, children } = props;

    return (
        <div className={styles.row}>
            <div>
                <h1 className={styles.title}>{title}</h1>
                {hint && <p className={styles.hint}>{hint}</p>}
            </div>
            {children}
        </div>
    );
};
