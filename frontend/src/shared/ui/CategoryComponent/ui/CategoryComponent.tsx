import clsx from 'clsx';
import type { ReactNode } from 'react';

import styles from './CategoryComponent.module.scss';

interface CategoryComponentProps {
    label: string;
    icon?: ReactNode;
    isActive?: boolean;
    // Ключ цветов категории (category-colors.scss): без него пилюля нейтральная
    colorKey?: string;
    // Без него это не кнопка, а просто подпись
    onClick?: () => void;
}

const CategoryComponent = (props: CategoryComponentProps) => {
    const { label, icon, isActive = false, colorKey, onClick } = props;

    const className = clsx(
        styles.category,
        colorKey && styles[colorKey],
        isActive && styles['category--isActive'],
    );
    const content = (
        <>
            {icon}
            <span className={styles.label}>{label}</span>
        </>
    );

    if (!onClick) return <span className={className}>{content}</span>;

    return (
        <button type="button" className={className} aria-pressed={isActive} title={label} onClick={onClick}>
            {content}
        </button>
    );
};

export default CategoryComponent;
