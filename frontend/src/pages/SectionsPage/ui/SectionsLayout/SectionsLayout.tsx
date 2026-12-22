import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";

import ChevronIcon from "@/shared/assets/icons/icon-chevron.svg?react";
import { useLayoutMode } from "@/shared/lib/layout";
import { AddTile } from "@/shared/ui/Buttons";
import { Message, MessageButton } from "@/shared/ui/Message";

import styles from "./SectionsLayout.module.scss";

export interface SectionTabProps {
    onlyUsed: boolean;
    onShowAll: () => void;
}

interface SectionsLayoutProps<T> extends SectionTabProps {
    kind: "categories" | "tags";
    items: T[];
    listClass: string;
    addLabel: string;
    onAdd: () => void;
    editAction?: ReactNode;
    create: (done: () => void) => ReactNode;
    render: (item: T, index: number) => ReactNode;
}

export function SectionsLayout<T extends { recipeCount?: number }>({
    kind, items, onlyUsed, listClass, addLabel, onAdd, editAction, create, onShowAll, render,
}: SectionsLayoutProps<T>) {
    const { t } = useTranslation("sections");
    const mode = useLayoutMode();
    const [collapsed, setCollapsed] = useState(false);

    const desktop = mode === "desktop" || mode === "wide";
    const entries = items.map((item, index) => ({ item, index }));
    const used = entries.filter(({ item }) => (item.recipeCount ?? 0) > 0);
    const unused = entries.filter(({ item }) => !item.recipeCount);

    return (
        <>
            <section className={styles.creation}>
                <h2 className={styles.label}>{t("create.heading")}</h2>
                {desktop ? create(() => {
                    setCollapsed(false);
                    onShowAll();
                }) : (
                    <AddTile className={styles.add} label={addLabel} onClick={() => {
                        setCollapsed(false);
                        onAdd();
                    }} />
                )}
            </section>
            {!used.length && (onlyUsed || !items.length) ? (
                <Message
                    illustration={items.length ? "search" : "empty"}
                    title={items.length ? t("categories.noRecipes") : t(`create.${kind}.title`)}
                    text={items.length ? undefined : t(`create.${kind}.text`)}
                    action={items.length > 0 && <MessageButton label={t("all")} onClick={onShowAll} />}
                />
            ) : used.length > 0 && (
                <section>
                    <h2 className={styles.label}>
                        {t("used")} {desktop && <span>{used.length}</span>}
                        {used.length > 0 && editAction}
                    </h2>
                    <div className={listClass}>{used.map(({ item, index }) => render(item, index))}</div>
                </section>
            )}
            {!onlyUsed && unused.length > 0 && (
                <section>
                    <h2 className={styles.label}>
                        <button type="button" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
                            {t("unused")} {desktop && <span>{unused.length}</span>}
                            <ChevronIcon aria-hidden />
                        </button>
                        {!used.length && editAction}
                    </h2>
                    <div className={styles.panel} inert={collapsed}>
                        <div><div className={listClass}>{unused.map(({ item, index }) => render(item, index))}</div></div>
                    </div>
                </section>
            )}
        </>
    );
}
