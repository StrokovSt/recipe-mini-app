import clsx from "clsx";

import ChevronIcon from "@/shared/assets/icons/icon-chevron-right.svg?react";
import LockIcon from "@/shared/assets/icons/icon-lock.svg?react";
import ManualIcon from "@/shared/assets/icons/manual.svg?react";

import styles from "./OptionCard.module.scss";

interface OptionCardProps {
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
    const { title, description, locked, disabled, stacked, onClick } = props;

    return (
        <button
            type="button"
            className={clsx(styles.card, locked && styles.locked, stacked && styles.stacked)}
            disabled={disabled}
            onClick={onClick}
        >
            <span className={styles.icon} aria-hidden>{locked ? <LockIcon /> : <ManualIcon />}</span>
            <span className={styles.title}>{title}</span>
            <span className={styles.description}>{description}</span>
            <ChevronIcon className={styles.chevron} aria-hidden />
        </button>
    );
};
