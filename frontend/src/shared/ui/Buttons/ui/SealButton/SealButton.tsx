import clsx from "clsx";

import MoreIcon from "@/shared/assets/icons/icon-more.svg?react";

import styles from "./SealButton.module.scss";

interface SealButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    // Для невысокой плашки, например тега
    small?: boolean;
}

// Круглая кнопка действий на карточке или теге: «⋯» или своя иконка.
// При наведении кисть дорисовывает вокруг неё кружок
export const SealButton = ({ small, className, children, ...rest }: SealButtonProps) => (
    <button type="button" className={clsx(styles.seal, small && styles.small, className)} {...rest}>
        {children ?? <MoreIcon aria-hidden />}
        <svg className={styles.ring} viewBox="0 0 40 40" fill="none" aria-hidden>
            <circle cx="20" cy="20" r="18.5" pathLength="1" />
        </svg>
    </button>
);
