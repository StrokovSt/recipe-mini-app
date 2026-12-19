import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { AppRoute } from "@/app/router";
import { useDrafts } from "@/entities/draft";
import { IMPORT_KEYS, importApi, useImports } from "@/entities/import";
import { useMe } from "@/entities/user";
import { useImportDraft } from "@/features/recipe-form";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { IconButton, RegularButton } from "@/shared/ui/Buttons";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { preloadLoader } from "@/shared/ui/Spinner";
import { BookPage } from "@/widgets/BookPage";
import { DraftList, DraftPageHeader } from "@/widgets/DraftList";

import { ImportingItem } from "./ImportingItem/ImportingItem";
import ManualIcon from "./OptionCard/manual.svg?react";
import { OptionCard } from "./OptionCard/OptionCard";
import RecognizeIcon from "./OptionCard/recognize.svg?react";

import styles from "./AddRecipePage.module.scss";

// Сколько последних черновиков видно здесь, остальные на странице «Все черновики»
const DRAFTS_PREVIEW = 3;
// Когда до лимита рецептов осталось столько или меньше, предупреждаем заранее
const LIMIT_WARNING_LEFT = 5;

// Выбор способа добавления: вручную или распознать по ссылке и фото
const AddRecipePage = () => {
    const { t } = useTranslation(["recipeForm", "common"]);
    const navigate = useNavigate();
    const goBack = useGoBack(AppRoute.Home);
    const mode = useLayoutMode();
    const phone = mode === "phone";
    const isDesktop = mode === "desktop" || mode === "wide";
    const { data: user } = useMe({ fresh: true });
    const { data: drafts = [] } = useDrafts();
    const queryClient = useQueryClient();
    // Распознавания на сервере: идут или закончились ошибкой. Готовые сами становятся черновиками (ImportsSync)
    const { data: imports = [] } = useImports();
    const importing = imports.filter((item) => item.status !== "done");
    const { startImport } = useImportDraft();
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
        dismissImport(id);
        startImport({ url });
    };

    const handleImport = () => {
        if (isAiLocked) {
            setIsAiSheetOpen(true);
            return;
        }

        // Котик с лупой нужен только при распознавании: подгружаем его, пока пользователь вставляет ссылку
        preloadLoader("catMagnifier");
        navigate(AppRoute.ImportRecipe);
    };

    return (
        <BookPage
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

            <div className={styles.options}>
                <OptionCard
                    icon={<ManualIcon />}
                    title={t("choose.manual.title")}
                    description={t("choose.manual.short")}
                    disabled={isLimitReached}
                    onClick={() => navigate(AppRoute.CreateRecipe)}
                />
                <OptionCard
                    icon={<RecognizeIcon />}
                    title={t("choose.import.title")}
                    description={isAiLocked ? t("choose.locked") : t("choose.import.short")}
                    locked={isAiLocked}
                    disabled={isLimitReached}
                    onClick={handleImport}
                />
            </div>

            {(drafts.length > 0 || importing.length > 0) && (
                <section className={styles.drafts}>
                    <DraftList drafts={drafts.slice(0, DRAFTS_PREVIEW)} total={drafts.length}>
                        {importing.map((item) => (
                            <ImportingItem
                                key={item.id}
                                item={item}
                                onRetry={(url) => retryImport(item.id, url)}
                                onDismiss={dismissImport}
                            />
                        ))}
                    </DraftList>
                </section>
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
