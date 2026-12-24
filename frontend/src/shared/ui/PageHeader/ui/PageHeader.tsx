import clsx from "clsx";
import { useIsPresent } from "motion/react";
import { type ReactNode, type Ref, useEffect, useState } from "react";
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
    // Прячет всю полосу: страницу накрыл котик-загрузчик
    isHidden?: boolean;
}

// Был ли поиск в шапке прошлой страницы
let hadSearch: boolean | undefined;
// Прятала ли прошлая страница шапку под котика
let wasHidden = false;

// Содержимое шапки страницы: порталом в общую полосу PageHeaderBar.
// На компьютере полоса разбита на зоны: слева логотип, по центру поиск, справа кнопки, с краю профиль.
// Без анимации: при смене страницы шапка меняется сразу, кнопки на тех же местах не моргают
export function PageHeader(props: PageHeaderProps) {
    const { children, className, searchRef, actions, overMedia, isHidden } = props;
    const bar = usePageHeaderBar();
    // Страница уходит вместе с фото: шапка становится обычной сразу, а не темнеет над пустым местом
    const isPresent = useIsPresent();
    // А новая страница сначала проявляется вместе с фото, и только потом шапка становится прозрачной
    const isShown = useIsPageShown();

    // После страницы без поиска он проявляется плавно. Между страницами с поиском стоит на месте и не моргает
    const hasSearch = !!searchRef;
    const [isNew] = useState(hadSearch === false);
    useEffect(() => {
        hadSearch = hasSearch;
    }, [hasSearch]);

    const [isReturning] = useState(wasHidden);
    useEffect(() => {
        wasHidden = !!isHidden;
    }, [isHidden]);

    if (!bar) return null;

    return createPortal(
        <>
            <div
                className={clsx(styles.header, isReturning && styles.returning, className)}
                data-over-media={(overMedia && isShown && isPresent) || undefined}
                data-header-hidden={isHidden || undefined}
            >
                {children}
            </div>
            {searchRef && <div className={clsx(styles.search, isNew && styles.appearing)} ref={searchRef} />}
            {actions && <div className={styles.actions}>{actions}</div>}
        </>,
        bar
    );
}
