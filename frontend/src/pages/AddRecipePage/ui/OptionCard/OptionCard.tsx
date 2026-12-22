import clsx from "clsx";
import type { ReactNode } from "react";

import LockIcon from "@/shared/assets/icons/icon-lock.svg?react";

import styles from "./OptionCard.module.scss";

interface OptionCardProps {
    icon: ReactNode;
    title: string;
    description: string;
    // Способ недоступен аккаунту: замок вместо иконки, карточка приглушена, но нажимается
    locked?: boolean;
    disabled?: boolean;
    // Стоит сбоку от высокой карточки: на планшете и компьютере значок над текстом
    stacked?: boolean;
    onClick: () => void;
}

// Большая карточка-кнопка способа добавления рецепта
export const OptionCard = (props: OptionCardProps) => {
    const { icon, title, description, locked, disabled, stacked, onClick } = props;

    return (
        <button
            type="button"
            className={clsx(styles.card, locked && styles.locked, stacked && styles.stacked)}
            disabled={disabled}
            onClick={onClick}
        >
            <span className={styles.icon}>{locked ? <LockIcon /> : icon}</span>
            <span className={styles.title}>{title}</span>
            <span className={styles.description}>{description}</span>
        </button>
    );
};
