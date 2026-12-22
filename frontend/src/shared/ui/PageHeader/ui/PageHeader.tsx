import clsx from "clsx";
import { type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";

import { usePageHeaderBar } from "../lib/pageHeaderContext";

import styles from "./PageHeader.module.scss";

interface PageHeaderProps {
    // Заголовок или кнопки (на телефоне всё здесь)
    children?: ReactNode;
    className?: string;
    // Компьютер: поиск по центру шапки и кнопки справа, каждое в своей зоне
    searchRef?: Ref<HTMLDivElement>;
    actions?: ReactNode;
    // Телефон: под шапкой фото или видео, полоса прозрачная
    overMedia?: boolean;
}

// Содержимое шапки страницы: порталом в общую полосу PageHeaderBar.
// На компьютере полоса разбита на зоны: слева логотип, по центру поиск, справа кнопки, с краю профиль.
// Без анимации: при смене страницы шапка меняется сразу, кнопки на тех же местах не моргают
export function PageHeader(props: PageHeaderProps) {
    const { children, className, searchRef, actions, overMedia } = props;
    const bar = usePageHeaderBar();

    if (!bar) return null;

    return createPortal(
        <>
            <div className={clsx(styles.header, className)} data-over-media={overMedia || undefined}>{children}</div>
            {searchRef && <div className={styles.search} ref={searchRef} />}
            {actions && <div className={styles.actions}>{actions}</div>}
        </>,
        bar
    );
}
