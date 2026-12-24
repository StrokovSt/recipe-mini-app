import clsx from "clsx";
import { type ReactNode, useContext } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { IconButton } from "@/shared/ui/Buttons";

import { TitlePlaceContext } from "../model/titlePlace";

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
    const place = useContext(TitlePlaceContext);

    const row = (
        <div className={clsx(styles.row, place && styles.inBar)}>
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

    if (place === undefined) return row;
    return place && createPortal(row, place);
};
