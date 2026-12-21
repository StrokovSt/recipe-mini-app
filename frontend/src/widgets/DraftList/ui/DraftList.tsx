import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import type { DraftSummary } from "@recipe/common";

import { AppRoute, buildRoute } from "@/app/router/routes";
import { DraftItem, useDeleteDraft } from "@/entities/draft";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { ConfirmModal } from "@/shared/ui/Modal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { SectionHeading } from "@/shared/ui/SectionHeading";
import { AppMenuButton } from "@/widgets/AppMenu";

import styles from "./DraftList.module.scss";

interface DraftListProps {
    drafts: DraftSummary[];
    // В превью передаём число всех черновиков. На отдельной странице список уже полный.
    // null — количество недоступно, например при ошибке загрузки.
    total?: number | null;
    // Строки над черновиками, например рецепты, которые ещё распознаются
    children?: ReactNode;
}

export function DraftPageHeader({ title, hint }: { title: string; hint: string }) {
    return (
        <PageHeader className={styles.header}>
            <SectionHeading title={title} hint={hint} action={<AppMenuButton />} />
        </PageHeader>
    );
}

function DraftListHeading({ total }: { total?: number | null }) {
    const { t } = useTranslation(["recipeForm", "common", "sections"]);
    const mode = useLayoutMode();
    const goBack = useGoBack(AppRoute.AddRecipe);

    if (total === undefined && (mode === "desktop" || mode === "wide")) return null;

    return (
        <div className={styles.heading}>
            <h2>{total === undefined ? t("drafts.byDate") : t("drafts.title")}</h2>
            {total != null && <span>{total}</span>}
            {total === undefined ? (
                mode === "phone" && <button type="button" onClick={goBack}>← {t("common:back")}</button>
            ) : total != null && total > 0 && (
                <Link to={AppRoute.Drafts} aria-label={t("drafts.all", { count: total })}>
                    {t("sections:all")} →
                </Link>
            )}
        </div>
    );
}

// Список черновиков: плитка открывает черновик, удаление спрашивает подтверждение
export const DraftList = ({ drafts, children, total }: DraftListProps) => {
    const { t } = useTranslation(["recipeForm", "sections"]);
    const deletion = useDeleteDraft();
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    // Не сбрасываем при закрытии, иначе заголовок окна меняется во время анимации
    const [deletingDraft, setDeletingDraft] = useState<DraftSummary | null>(null);

    const askDelete = (draft: DraftSummary) => {
        deletion.reset();
        setDeletingDraft(draft);
        setIsConfirmOpen(true);
    };

    const closeConfirm = () => setIsConfirmOpen(false);

    const confirmDelete = () => {
        if (deletingDraft && !deletion.isPending) {
            deletion.mutate(deletingDraft.id, { onSuccess: closeConfirm });
        }
    };

    return (
        <>
            <div className={total === undefined ? styles.list : styles.preview}>
                <DraftListHeading total={total} />
                {children}
                {drafts.map((draft) => (
                    <DraftItem key={draft.id} draft={draft} to={buildRoute.draft(draft.id)} onDelete={askDelete} />
                ))}
            </div>

            <ConfirmModal
                isOpen={isConfirmOpen}
                onClose={closeConfirm}
                onConfirm={confirmDelete}
                title={t("drafts.deleteTitle", { name: deletingDraft?.title || t("drafts.untitled") })}
                text={t("drafts.deleteText")}
                pending={deletion.isPending}
                error={deletion.isError ? t("sections:deleteFailed") : undefined}
            />
        </>
    );
};
