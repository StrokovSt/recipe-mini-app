import clsx from "clsx";
import { type Dispatch, type SetStateAction, useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { Category } from "@recipe/common";

import { getCategoryIconName } from "@/entities/category";
import type { GetRecipesProps } from "@/entities/recipe/types";
import { ExpandableList } from "@/shared/ui/ExpandableList";

import styles from "./CategoryStrip.module.scss";

// Сколько рядов категорий видно, пока список свёрнут
const COLLAPSED_ROWS = 1;

interface CategoryStripProps {
    categories: Category[];
    filters: GetRecipesProps;
    setFilters: Dispatch<SetStateAction<GetRecipesProps>>;
}

export function CategoryStrip(props: CategoryStripProps) {
    const { categories, filters, setFilters } = props;
    const { t } = useTranslation("home");

    const populated = useMemo(() => categories.filter(category => category.recipeCount !== 0), [categories]);
    if (!populated.length) return null;

    const select = (categoryId?: string) => setFilters((prev) => ({ ...prev, categoryId }));

    return (
        <nav className={styles.tabs} aria-label={t("categories")}>
            <div className={styles.viewport}>
                <ExpandableList
                    items={populated}
                    rows={COLLAPSED_ROWS}
                    isPinned={(category) => filters.categoryId === category.id}
                    className={styles.strip}
                    leading={
                        <button
                            type="button"
                            className={clsx(styles.item, styles.misc, !filters.categoryId && styles.active)}
                            aria-pressed={!filters.categoryId}
                            onClick={() => select(undefined)}
                        >
                            <span className={styles.text}>{t("allRecipes")}</span>
                        </button>
                    }
                    renderItem={(category) => {
                        const isActive = filters.categoryId === category.id;

                        return (
                            <button
                                key={category.id}
                                title={category.name}
                                type="button"
                                className={clsx(
                                    styles.item,
                                    styles[getCategoryIconName(category.iconName).toLowerCase()],
                                    isActive && styles.active
                                )}
                                aria-pressed={isActive}
                                onClick={() => select(isActive ? undefined : category.id)}
                            >
                                <span className={styles.text}>{category.name}</span>
                            </button>
                        );
                    }}
                />
            </div>
        </nav>
    );
}
