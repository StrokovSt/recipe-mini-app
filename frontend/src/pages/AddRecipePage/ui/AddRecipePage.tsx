import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";

import { AppRoute } from "@/app/router";
import { useDrafts } from "@/entities/draft";
import { IMPORT_KEYS, importApi, useImports } from "@/entities/import";
import { useMe } from "@/entities/user";
import { useImportDraft } from "@/features/recipe-form";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { IconButton, RegularButton } from "@/shared/ui/Buttons";
import { LoadErrorMessage } from "@/shared/ui/Message";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { Spinner } from "@/shared/ui/Spinner";
import { BookPage } from "@/widgets/BookPage";
import { DraftList, DraftPageHeader } from "@/widgets/DraftList";

import { ImportCanvas } from "./ImportCanvas/ImportCanvas";
import { ImportingItem } from "./ImportingItem/ImportingItem";
import { ImportPanel } from "./ImportPanel";
import { OptionCard } from "./OptionCard/OptionCard";

import styles from "./AddRecipePage.module.scss";

// Сколько последних черновиков видно здесь, остальные на странице «Все черновики»
const DRAFTS_PREVIEW = 3;
// На планшете карточки по две в ряд
const TABLET_DRAFTS_PREVIEW = 4;
// Когда до лимита рецептов осталось столько или меньше, предупреждаем заранее
const LIMIT_WARNING_LEFT = 5;

// Выбор способа добавления: распознать ссылку, текст или фото либо записать вручную
const AddRecipePage = () => {
    const { t } = useTranslation(["recipeForm", "common"]);
    const navigate = useNavigate();
    const goBack = useGoBack(AppRoute.Home);
    const mode = useLayoutMode();
    const phone = mode === "phone";
    const isDesktop = mode === "desktop" || mode === "wide";
    const { data: user } = useMe({ fresh: true });
    const draftQuery = useDrafts();
    const drafts = draftQuery.data ?? [];
    const queryClient = useQueryClient();
    // Распознавания на сервере: идут или закончились ошибкой. Готовые сами становятся черновиками (ImportsSync)
    const importQuery = useImports();
    const imports = importQuery.data ?? [];
    const sources = [draftQuery, importQuery];
    const failed = sources.filter(query => !query.data && (query.isError || query.isPaused));
    const retrying = sources.some(query => query.isFetched && query.isLoading);
    const showDrafts = drafts.length > 0 || failed.length > 0 || retrying;
    const [search] = useSearchParams();
    // Текст живёт здесь: при смене ширины окна поле другое, а введённое остаётся
    const [value, setValue] = useState(search.get("url") ?? "");
    const importer = useImportDraft({ inline: true });
    const importing = imports.filter(item => item.status !== "done" && item.id !== importer.activeId);
    const [isAiSheetOpen, setIsAiSheetOpen] = useState(false);

    const isAiLocked = user?.aiEnabled === false;
    const isLimitReached = user?.recipeLimit != null && user.recipeCount >= user.recipeLimit;
    const isLimitNear = user?.recipeLimit != null && !isLimitReached
        && user.recipeLimit - user.recipeCount <= LIMIT_WARNING_LEFT;

    // Ошибку убираем из списка сразу, сервер узнаёт о ней в фоне
    const dismissImport = (id: string) => {
        queryClient.setQueryData(IMPORT_KEYS.lists(), imports.filter((item) => item.id !== id));
        importApi.claim(id).finally(() => queryClient.invalidateQueries({ queryKey: IMPORT_KEYS.lists() }));
    };

    const retryImport = (id: string, url: string) => {
        if (isLimitReached || importer.isParsing) return;
        if (isAiLocked) return setIsAiSheetOpen(true);
        dismissImport(id);
        importer.startImport({ url });
    };

    const draftNotes = (
        <>
            {retrying ? <Spinner inline /> : failed.length > 0 && (
                <div className={styles.failure}>
                    <LoadErrorMessage
                        error={failed[0].error}
                        onRetry={() => failed.forEach(query => void query.refetch())}
                    />
                </div>
            )}
            {importing.map((item) => (
                <ImportingItem
                    key={item.id}
                    item={item}
                    onRetry={(url) => retryImport(item.id, url)}
                    retryDisabled={isLimitReached || importer.isParsing}
                    onDismiss={dismissImport}
                />
            ))}
        </>
    );
    const createManually = () => navigate(AppRoute.CreateRecipe);

    return (
        <BookPage
            noSearch
            title={t("choose.title")}
            className={styles.page}
            header={
                phone ? (
                    <DraftPageHeader title={t("choose.title")} hint={t("choose.subtitle")} />
                ) : (
                    <PageHeader className={styles.header}>
                        <div>
                            <h1 className={styles.title}>{t("choose.title")}</h1>
                            <p className={styles.subtitle}>{t("choose.subtitle")}</p>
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
            {isDesktop && <PageTitle title={t("choose.title")} />}

            {isLimitReached && (
                <p className={styles.limit} role="status">
                    <strong>{t("choose.limit.title")}</strong>
                    {t("choose.limit.text", { current: user.recipeCount, limit: user.recipeLimit })}
                </p>
            )}

            {isLimitNear && (
                <p className={styles.limit} role="status">
                    <strong>{t("choose.limitNear.title")}</strong>
                    {t("choose.limitNear.text", { current: user.recipeCount, limit: user.recipeLimit })}
                </p>
            )}

            {isDesktop ? (
                <div className={styles.workshop}>
                    <ImportCanvas
                        importer={importer}
                        value={value}
                        onChange={setValue}
                        disabled={isLimitReached}
                        locked={isAiLocked}
                        onManual={createManually}
                    />
                    <DraftList isShelf drafts={drafts}>
                        {draftNotes}
                        {!showDrafts && !importing.length && draftQuery.data && <p>{t("drafts.empty.text")}</p>}
                    </DraftList>
                </div>
            ) : (
                <>
                    <div className={clsx(styles.options, !isAiLocked && styles.withImport)}>
                        {isAiLocked ? (
                            <OptionCard
                                title={t("choose.import.title")}
                                description={t("choose.locked")}
                                locked
                                disabled={isLimitReached}
                                onClick={() => setIsAiSheetOpen(true)}
                            />
                        ) : (
                            <ImportPanel importer={importer} value={value} onChange={setValue} disabled={isLimitReached} />
                        )}
                        <OptionCard
                            title={t("choose.manual.title")}
                            description={t("choose.manual.short")}
                            stacked={!isAiLocked}
                            disabled={isLimitReached}
                            onClick={createManually}
                        />
                    </div>

                    {(showDrafts || importing.length > 0) && (
                        <section>
                            <DraftList drafts={drafts.slice(0, mode === "tablet" ? TABLET_DRAFTS_PREVIEW : DRAFTS_PREVIEW)} total={draftQuery.data ? drafts.length : null}>
                                {draftNotes}
                            </DraftList>
                        </section>
                    )}
                </>
            )}

            <BottomSheet
                isOpen={isAiSheetOpen}
                onClose={() => setIsAiSheetOpen(false)}
                title={t("choose.aiLocked.title")}
                footer={
                    <RegularButton
                        type="button"
                        label={t("choose.aiLocked.action")}
                        onClick={() => navigate(AppRoute.CreateRecipe, { replace: true })}
                    />
                }
            >
                <p className={styles.sheetText}>{t("choose.aiLocked.text")}</p>
            </BottomSheet>
        </BookPage>
    );
};

export default AddRecipePage;
