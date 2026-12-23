import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";

import { AppRoute } from "@/app/router";
import { useDrafts } from "@/entities/draft";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { IconButton } from "@/shared/ui/Buttons";
import { PAGE_LOADER, useLoader } from "@/shared/ui/GlobalLoader";
import { LoadErrorMessage, Message } from "@/shared/ui/Message";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { SegmentedControl } from "@/shared/ui/SegmentedControl";
import { BookPage } from "@/widgets/BookPage";
import { DraftList, DraftPageHeader } from "@/widgets/DraftList";

import styles from "./DraftsPage.module.scss";

// Все черновики: на странице «Новый рецепт» видны только последние
const DraftsPage = () => {
    const { t, i18n } = useTranslation(["recipeForm", "common", "home"]);
    const [params, setParams] = useSearchParams();
    const mode = useLayoutMode();
    const isDesktop = mode === "desktop" || mode === "wide";
    const goBack = useGoBack(AppRoute.Home);
    const { data, isLoading, error, refetch } = useDrafts();
    const drafts = data ?? [];

    // Страница без данных пуста: котик сразу, без обычной задержки, иначе видна голая шапка
    useLoader(isLoading, {
        ...PAGE_LOADER,
        label: t("drafts.loadingTitle"),
        description: t("drafts.loadingText"),
    });
    if (isLoading) return null;

    const byName = isDesktop && params.get("sort") === "name";
    const sorted = byName ? [...drafts].sort((a, b) =>
        (a.title || t("drafts.untitled")).localeCompare(b.title || t("drafts.untitled"), i18n.language)
    ) : drafts;

    return (
        <BookPage
            title={t("drafts.title")}
            className={styles.page}
            header={
                mode === "phone" && drafts.length > 0 ? (
                    <DraftPageHeader title={t("drafts.title")} hint={t("drafts.hint")} onBack={goBack} />
                ) : (
                    <PageHeader className={styles.header}>
                        <div>
                            <h1 className={styles.title}>{t("drafts.title")}</h1>
                            <p className={styles.subtitle}>{t("drafts.hint")}</p>
                        </div>
                        <IconButton
                            icon="back"
                            round
                            className={styles.back}
                            type="button"
                            aria-label={t("common:back")}
                            onClick={goBack}
                        />
                    </PageHeader>
                )
            }
        >
            {isDesktop && (
                <PageTitle title={t("drafts.title")} hint={data && String(data.length)}>
                    {drafts.length > 1 && (
                        <SegmentedControl
                            variant="book"
                            label={t("home:sorting")}
                            value={byName ? "name" : "date"}
                            options={[
                                { id: "date", label: t("drafts.byDate") },
                                { id: "name", label: t("home:name") },
                            ]}
                            onChange={value => {
                                const next = new URLSearchParams(params);
                                if (value === "name") next.set("sort", value);
                                else next.delete("sort");
                                setParams(next, { replace: true });
                            }}
                        />
                    )}
                </PageTitle>
            )}
            {!data ? (
                <LoadErrorMessage error={error} onRetry={() => refetch()} />
            ) : drafts.length > 0 ? (
                <DraftList drafts={sorted} />
            ) : (
                <Message illustration="drafts" title={t("drafts.empty.title")} text={t("drafts.empty.text")} />
            )}
        </BookPage>
    );
};

export default DraftsPage;
