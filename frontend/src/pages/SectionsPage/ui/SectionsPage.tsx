import { AnimatePresence, m } from "motion/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { AppRoute } from "@/app/router/routes";
import { useCategories } from "@/entities/category";
import { useTags } from "@/entities/tag";
import { TAB_HIDDEN, TAB_VISIBLE, TRANSITION_PAGE } from "@/shared/config/animation";
import { useLayoutMode } from "@/shared/lib/layout";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { PageWrapper } from "@/shared/ui/PageWrapper";
import { SectionHeading } from "@/shared/ui/SectionHeading";
import { SegmentedControl } from "@/shared/ui/SegmentedControl";
import { AppMenuButton } from "@/widgets/AppMenu";
import { RecipeFilters } from "@/widgets/RecipeFilters";

import CategoriesTab from "./CategoriesTab/CategoriesTab";
import { TagsTab } from "./TagsTab/TagsTab";

import styles from "./SectionsPage.module.scss";

type Tab = "categories" | "tags";
const tabs = ["categories", "tags"] as const;

interface BookHeadingProps {
    tab: Tab;
    onChange: (tab: Tab) => void;
    onlyUsed: boolean;
    onUsage: (onlyUsed: boolean) => void;
}

function BookHeading({ tab, onChange, onlyUsed, onUsage }: BookHeadingProps) {
    const { t } = useTranslation(["sections", "footer"]);
    const navigate = useNavigate();
    const [search, setSearch] = useState<HTMLDivElement | null>(null);
    const [open, setOpen] = useState(false);
    const { data: categories = [] } = useCategories();
    const { data: tags = [] } = useTags();
    const items = tab === "categories" ? categories : tags;
    const used = items.filter(item => (item.recipeCount ?? 0) > 0).length;

    return (
        <>
            <PageHeader search={<div className={styles.search} ref={setSearch} />} />
            <RecipeFilters
                desktop
                submitOnly
                barContainer={search}
                categories={categories}
                tags={tags}
                filters={{}}
                isOpen={open}
                onOpenChange={setOpen}
                setFilters={action => {
                    const next = typeof action === "function" ? action({}) : action;
                    const params = new URLSearchParams();
                    if (next.search) params.set("search", next.search);
                    if (next.categoryId) params.set("category", next.categoryId);
                    next.tagIds?.forEach(id => params.append("tag", id));
                    navigate({ pathname: AppRoute.Home, search: params.toString() });
                }}
            />
            <PageTitle
                inline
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
                        { id: "all", label: `${t("all")} · ${items.length}` },
                        { id: "used", label: `${t("used")} · ${used}` },
                    ]}
                    onChange={value => onUsage(value === "used")}
                />
            </PageTitle>
        </>
    );
}

const SectionsPage = () => {
    const { t } = useTranslation("sections");
    const [tab, setTab] = useState<Tab>("categories");
    const [onlyUsed, setOnlyUsed] = useState(false);
    const mode = useLayoutMode();
    const desktop = mode === "desktop" || mode === "wide";

    const switcher = (
        <SegmentedControl
            className={mode === "tablet" ? styles.tabs : undefined}
            options={tabs.map(id => ({ id, label: t(`tabs.${id}`) }))}
            value={tab}
            onChange={setTab}
        />
    );
    const content = tab === "categories"
        ? <CategoriesTab onlyUsed={onlyUsed} onCreated={() => setOnlyUsed(false)} />
        : <TagsTab onlyUsed={onlyUsed} onCreated={() => setOnlyUsed(false)} />;

    return (
        <PageWrapper
            book={desktop}
            className={styles.page}
            header={!desktop && (
                <PageHeader actions={mode === "tablet" && switcher}>
                    <SectionHeading
                        title={t(`${tab}.title`)}
                        hint={t(`${tab}.hint`)}
                        action={mode === "phone" && <AppMenuButton />}
                    />
                </PageHeader>
            )}
        >
            {desktop && <BookHeading tab={tab} onChange={setTab} onlyUsed={onlyUsed} onUsage={setOnlyUsed} />}
            {mode === "phone" && switcher}
            {desktop ? content : (
                <AnimatePresence mode="wait" initial={false}>
                    <m.div key={tab} initial={TAB_HIDDEN} animate={TAB_VISIBLE} exit={TAB_HIDDEN} transition={TRANSITION_PAGE}>
                        {content}
                    </m.div>
                </AnimatePresence>
            )}
        </PageWrapper>
    );
};

export default SectionsPage;
