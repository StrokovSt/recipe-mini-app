import clsx from "clsx";
import { useIsPresent } from "motion/react";
import { type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";

import { useIsPageShown } from "@/shared/ui/PageWrapper";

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
    // Страница уходит вместе с фото: шапка становится обычной сразу, а не темнеет над пустым местом
    const isPresent = useIsPresent();
    // А новая страница сначала проявляется вместе с фото, и только потом шапка становится прозрачной
    const isShown = useIsPageShown();

    if (!bar) return null;

    return createPortal(
        <>
            <div className={clsx(styles.header, className)} data-over-media={(overMedia && isShown && isPresent) || undefined}>{children}</div>
            {searchRef && <div className={styles.search} ref={searchRef} />}
            {actions && <div className={styles.actions}>{actions}</div>}
        </>,
        bar
    );
}
