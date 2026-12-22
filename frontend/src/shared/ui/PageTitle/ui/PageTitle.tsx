import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconButton } from "@/shared/ui/Buttons";

import styles from "./PageTitle.module.scss";

interface PageTitleProps {
    title: ReactNode;
    // Счётчик рядом с названием
    hint?: ReactNode;
    // Кнопка «Назад» слева от названия
    onBack?: () => void;
    // Справа от названия: кнопки, переключатель
    children?: ReactNode;
}

export const PageTitle = (props: PageTitleProps) => {
    const { title, hint, onBack, children } = props;
    const { t } = useTranslation();

    return (
        <div className={styles.row}>
            <div>
                {onBack && (
                    <IconButton
                        icon="back"
                        round
                        className={styles.back}
                        type="button"
                        aria-label={t("back")}
                        onClick={onBack}
                    />
                )}
                {title && <h1 className={styles.title}>{title}</h1>}
                {hint && <p className={styles.hint}>{hint}</p>}
            </div>
            {children}
        </div>
    );
};
