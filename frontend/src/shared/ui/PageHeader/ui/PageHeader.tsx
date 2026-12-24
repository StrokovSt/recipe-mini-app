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
    // Компьютер: поиск по центру шапки, а на страницах без поиска на его месте строка с названием и кнопками
    searchRef?: Ref<HTMLDivElement>;
    titleRef?: Ref<HTMLDivElement>;
    // Кнопки справа
    actions?: ReactNode;
    // Телефон: под шапкой фото или видео, полоса прозрачная
    overMedia?: boolean;
}

// Что стояло посередине шапки на прошлой странице
let shownMiddle: "search" | "title" | undefined;

// Содержимое шапки страницы: порталом в общую полосу PageHeaderBar.
// На компьютере полоса разбита на зоны: слева логотип, по центру поиск, справа кнопки, с краю профиль.
// Без анимации: при смене страницы шапка меняется сразу, кнопки на тех же местах не моргают
export function PageHeader(props: PageHeaderProps) {
    const { children, className, searchRef, titleRef, actions, overMedia } = props;
    const bar = usePageHeaderBar();
    // Страница уходит вместе с фото: шапка становится обычной сразу, а не темнеет над пустым местом
    const isPresent = useIsPresent();
    // А новая страница сначала проявляется вместе с фото, и только потом шапка становится прозрачной
    const isShown = useIsPageShown();

    // Поиск сменяется названием плавно. Между страницами с поиском он стоит на месте и не моргает
    const middle = searchRef ? "search" : "title";
    const [isNew] = useState(() => shownMiddle !== undefined && shownMiddle !== middle);
    useEffect(() => {
        shownMiddle = middle;
    }, [middle]);

    if (!bar) return null;

    return createPortal(
        <>
            <div className={clsx(styles.header, className)} data-over-media={(overMedia && isShown && isPresent) || undefined}>{children}</div>
            {searchRef && <div className={clsx(styles.search, isNew && styles.appearing)} ref={searchRef} />}
            {titleRef && <div className={clsx(styles.title, isNew && styles.appearing)} ref={titleRef} />}
            {actions && <div className={styles.actions}>{actions}</div>}
        </>,
        bar
    );
}
