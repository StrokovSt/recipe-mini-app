import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";

import { useLayoutMode } from "@/shared/lib/layout";
import { AddTile } from "@/shared/ui/Buttons";

import styles from "./SectionsLayout.module.scss";

export interface SectionTabProps {
    onlyUsed: boolean;
    onCreated: () => void;
}

interface SectionsLayoutProps<T> {
    items: T[];
    onlyUsed: boolean;
    listClass: string;
    addLabel: string;
    onAdd: () => void;
    editAction?: ReactNode;
    create: (done: () => void) => ReactNode;
    onCreated: () => void;
    render: (item: T, index: number) => ReactNode;
}

export function SectionsLayout<T extends { recipeCount?: number }>({
    items, onlyUsed, listClass, addLabel, onAdd, editAction, create, onCreated, render,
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
                    onCreated();
                }) : (
                    <AddTile className={styles.add} label={addLabel} onClick={() => {
                        setCollapsed(false);
                        onAdd();
                    }} />
                )}
            </section>
            {(used.length > 0 || onlyUsed || (desktop && !items.length)) && (
                <section>
                    <h2 className={styles.label}>
                        {t("used")} {desktop && <span>{used.length}</span>}
                        {used.length > 0 && editAction}
                    </h2>
                    <div className={listClass}>{used.map(({ item, index }) => render(item, index))}</div>
                    {!used.length && <p className={styles.empty}>{t("categories.noRecipes")}</p>}
                </section>
            )}
            {!onlyUsed && unused.length > 0 && (
                <section>
                    <h2 className={styles.label}>
                        <button type="button" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
                            {t("unused")} {desktop && <span>{unused.length}</span>}
                            <svg viewBox="0 0 16 16" aria-hidden><path d="m3 10 5-5 5 5" /></svg>
                        </button>
                        {!used.length && editAction}
                    </h2>
                    {!collapsed && <div className={listClass}>{unused.map(({ item, index }) => render(item, index))}</div>}
                </section>
            )}
        </>
    );
}
