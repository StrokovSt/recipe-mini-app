import { useTranslation } from "react-i18next";

import type { FormSectionId } from "../../model/types";
import { useSections } from "../../model/useSections";

import styles from "./SectionTabs.module.scss";

interface SectionTabsProps {
    active: FormSectionId;
    onSelect: (id: FormSectionId) => void;
}

// Разделы формы на телефоне: вкладки в самой шапке, рядом с названием число заполненных строк
export const SectionTabs = ({ active, onSelect }: SectionTabsProps) => {
    const { t } = useTranslation("recipeForm");
    const { products, steps, hasError } = useSections();
    const tabs = [
        { id: "main", count: 0 },
        { id: "ingredients", count: products },
        { id: "steps", count: steps },
    ] as const;

    return (
        <nav className={styles.tabs} aria-label={t("form.editTitle")}>
            {tabs.map(({ id, count }) => (
                <button key={id} type="button" aria-label={t(`sections.${id}`)} aria-current={active === id ? "step" : undefined}
                    onClick={() => onSelect(id)}>
                    <span>{t(`sections.${id}`)}</span>
                    {hasError(id) ? <b>!</b> : count > 0 && <small>{count}</small>}
                </button>
            ))}
        </nav>
    );
};
