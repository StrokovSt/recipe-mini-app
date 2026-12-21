import { AnimatePresence, m } from "motion/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";

import { useCategories } from "@/entities/category";
import { useTags } from "@/entities/tag";
import { TAB_HIDDEN, TAB_VISIBLE, TRANSITION_PAGE } from "@/shared/config/animation";
import { useLayoutMode } from "@/shared/lib/layout";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { SectionHeading } from "@/shared/ui/SectionHeading";
import { SegmentedControl } from "@/shared/ui/SegmentedControl";
import { AppMenuButton } from "@/widgets/AppMenu";
import { BookPage } from "@/widgets/BookPage";

import CategoriesTab from "./CategoriesTab/CategoriesTab";
import { TagsTab } from "./TagsTab/TagsTab";

import styles from "./SectionsPage.module.scss";

type Tab = "categories" | "tags";
const tabs = ["categories", "tags"] as const;

function PhoneTabs({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
    const { t } = useTranslation(["sections", "footer"]);
    const { data: categories } = useCategories();
    const { data: tags } = useTags();
    const counts = { categories: categories?.length, tags: tags?.length };

    return (
        <SegmentedControl
            label={t("footer:sections")}
            options={tabs.map(id => ({
                id,
                label: <>{t(`tabs.${id}`)}<span className={styles.count}>{counts[id]}</span></>,
            }))}
            value={tab}
            onChange={onChange}
        />
    );
}

interface BookHeadingProps {
    tab: Tab;
    onChange: (tab: Tab) => void;
    onlyUsed: boolean;
    onUsage: (onlyUsed: boolean) => void;
}

function BookHeading({ tab, onChange, onlyUsed, onUsage }: BookHeadingProps) {
    const { t } = useTranslation(["sections", "footer"]);
    const { data: categories } = useCategories();
    const { data: tags } = useTags();
    const items = tab === "categories" ? categories : tags;
    const used = items?.filter(item => (item.recipeCount ?? 0) > 0).length;
    const digits = Math.max(2, String(categories?.length ?? 0).length, String(tags?.length ?? 0).length);
    const usageLabel = (label: string, count: number | undefined) => (
        <span>{label} · <span className={styles.total} style={{ width: `${digits}ch` }}>{count ?? "–"}</span></span>
    );

    return (
        <PageTitle
            title={(
                <span className={styles.titles}>
                    <button type="button" aria-pressed={tab === "categories"} onClick={() => onChange("categories")}>
                        {t("tabs.categories")}
                    </button>
                    <span aria-hidden>/</span>
                    <button type="button" aria-pressed={tab === "tags"} onClick={() => onChange("tags")}>
                        {t("tabs.tags")}
                    </button>
                </span>
            )}
        >
            <SegmentedControl
                variant="book"
                label={t("footer:sections")}
                value={onlyUsed ? "used" : "all"}
                options={[
                    { id: "all", label: usageLabel(t("all"), items?.length) },
                    { id: "used", label: usageLabel(t("used"), used) },
                ]}
                onChange={value => onUsage(value === "used")}
            />
        </PageTitle>
    );
}

const SectionsPage = () => {
    const { t } = useTranslation(["sections", "footer"]);
    const [params, setParams] = useSearchParams();
    const tab: Tab = params.get("tab") === "tags" ? "tags" : "categories";
    // Возврат из коллекции восстанавливает вкладку. Переключения не засоряют историю.
    const setTab = (next: Tab) => {
        const updated = new URLSearchParams(params);
        if (next === "tags") updated.set("tab", next);
        else updated.delete("tab");
        setParams(updated, { replace: true });
    };
    const [onlyUsed, setOnlyUsed] = useState(false);
    const mode = useLayoutMode();
    const desktop = mode === "desktop" || mode === "wide";

    const switcher = mode === "tablet" && (
        <SegmentedControl
            className={styles.tabs}
            label={t("footer:sections")}
            options={tabs.map(id => ({ id, label: t(`tabs.${id}`) }))}
            value={tab}
            onChange={setTab}
        />
    );
    const content = tab === "categories"
        ? <CategoriesTab onlyUsed={desktop && onlyUsed} onShowAll={() => setOnlyUsed(false)} />
        : <TagsTab onlyUsed={desktop && onlyUsed} onShowAll={() => setOnlyUsed(false)} />;

    return (
        <BookPage
            className={styles.page}
            header={(
                <PageHeader className={styles.heading} actions={switcher}>
                    <SectionHeading
                        title={mode === "phone" ? t("footer:sections") : t(`${tab}.title`)}
                        hint={t(`${tab}.hint`)}
                        action={mode === "phone" && <AppMenuButton />}
                    />
                </PageHeader>
            )}
        >
            {desktop && <BookHeading tab={tab} onChange={setTab} onlyUsed={onlyUsed} onUsage={setOnlyUsed} />}
            {mode === "phone" && <PhoneTabs tab={tab} onChange={setTab} />}
            {desktop ? content : (
                <AnimatePresence mode="wait" initial={false}>
                    <m.div className={styles.groups} key={tab} initial={TAB_HIDDEN} animate={TAB_VISIBLE} exit={TAB_HIDDEN} transition={TRANSITION_PAGE}>
                        {content}
                    </m.div>
                </AnimatePresence>
            )}
        </BookPage>
    );
};

export default SectionsPage;
