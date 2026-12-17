import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";

import { useLayoutMode } from "@/shared/lib/layout";

import styles from "./SectionsLayout.module.scss";

export interface SectionTabProps {
    onlyUsed: boolean;
    onCreated: () => void;
}

interface SectionsLayoutProps<T> {
    items: T[];
    onlyUsed: boolean;
    listClass: string;
    addTile: ReactNode;
    create: (done: () => void) => ReactNode;
    onCreated: () => void;
    render: (item: T, index: number) => ReactNode;
}

export function SectionsLayout<T extends { recipeCount?: number }>({
    items, onlyUsed, listClass, addTile, create, onCreated, render,
}: SectionsLayoutProps<T>) {
    const { t } = useTranslation("sections");
    const mode = useLayoutMode();
    const [collapsed, setCollapsed] = useState(false);

    if (mode === "phone" || mode === "tablet") {
        return <div className={listClass}>{addTile}{items.map(render)}</div>;
    }

    const entries = items.map((item, index) => ({ item, index }));
    const used = entries.filter(({ item }) => (item.recipeCount ?? 0) > 0);
    const unused = entries.filter(({ item }) => !item.recipeCount);

    return (
        <>
            {create(() => {
                setCollapsed(false);
                onCreated();
            })}
            {(used.length > 0 || onlyUsed || !items.length) && (
                <section>
                    <h2 className={styles.label}>{t("used")} <span>{used.length}</span></h2>
                    <div className={listClass}>{used.map(({ item, index }) => render(item, index))}</div>
                    {!used.length && <p className={styles.empty}>{t("categories.noRecipes")}</p>}
                </section>
            )}
            {!onlyUsed && unused.length > 0 && (
                <section className={styles.unused}>
                    <h2 className={styles.label}>
                        <button type="button" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
                            {t("unused")} <span>{unused.length}</span>
                            <svg viewBox="0 0 16 16" aria-hidden><path d="m3 10 5-5 5 5" /></svg>
                        </button>
                    </h2>
                    {!collapsed && <div className={listClass}>{unused.map(({ item, index }) => render(item, index))}</div>}
                </section>
            )}
        </>
    );
}
