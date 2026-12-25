import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import type { DraftSummary } from "@recipe/common";

import { AppRoute, buildRoute } from "@/app/router/routes";
import { DraftItem, useDeleteDraft } from "@/entities/draft";
import ForwardIcon from "@/shared/assets/icons/icon-forward.svg?react";
import { useLayoutMode } from "@/shared/lib/layout";
import { IconButton } from "@/shared/ui/Buttons";
import { runWithLoader } from "@/shared/ui/GlobalLoader";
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
    // Полка сбоку от рабочей области: карточка с шапкой, черновики прокручиваются внутри
    isShelf?: boolean;
    // Строки над черновиками, например рецепты, которые ещё распознаются
    children?: ReactNode;
}

interface DraftPageHeaderProps {
    title: string;
    hint: string;
    // Вложенная страница: вместо бургера стрелка «Назад»
    onBack?: () => void;
}

export function DraftPageHeader({ title, hint, onBack }: DraftPageHeaderProps) {
    const { t } = useTranslation();
    const back = onBack && (
        <IconButton
            icon="back"
            round
            className={styles.back}
            type="button"
            aria-label={t("back")}
            onClick={onBack}
        />
    );

    return (
        <PageHeader className={styles.header}>
            <SectionHeading title={title} hint={hint} action={back ?? <AppMenuButton />} />
        </PageHeader>
    );
}

function DraftListHeading({ total, shown }: { total?: number | null; shown: number }) {
    const { t } = useTranslation(["recipeForm", "sections"]);
    const mode = useLayoutMode();

    if (total === undefined && (mode === "desktop" || mode === "wide")) return null;

    return (
        <div className={styles.heading}>
            <h2>{total === undefined ? t("drafts.byDate") : t("drafts.title")}</h2>
            {/* Все черновики уже на экране: ссылка вела бы на тот же список */}
            {!!total && total > shown && (
                <Link to={AppRoute.Drafts} aria-label={t("drafts.all", { count: total })}>
                    {t("sections:all")} {total} <ForwardIcon aria-hidden />
                </Link>
            )}
        </div>
    );
}

// Список черновиков: плитка открывает черновик, удаление спрашивает подтверждение
export const DraftList = ({ drafts, children, total, isShelf }: DraftListProps) => {
    const { t } = useTranslation(["recipeForm", "sections"]);
    const { mutateAsync: removeDraft } = useDeleteDraft();
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    // Не сбрасываем при закрытии, иначе заголовок окна меняется во время анимации
    const [deletingDraft, setDeletingDraft] = useState<DraftSummary | null>(null);

    const askDelete = (draft: DraftSummary) => {
        setDeletingDraft(draft);
        setIsConfirmOpen(true);
    };

    const closeConfirm = () => setIsConfirmOpen(false);

    const confirmDelete = () => {
        closeConfirm();
        if (deletingDraft) void runWithLoader(() => removeDraft(deletingDraft.id), { errorText: t("sections:deleteFailed") });
    };

    const items = (
        <>
            {children}
            {drafts.map((draft) => (
                <DraftItem key={draft.id} draft={draft} to={buildRoute.draft(draft.id)} onDelete={askDelete} />
            ))}
        </>
    );

    return (
        <>
            {isShelf ? (
                <aside className={styles.shelf}>
                    <h2>{t("drafts.title")}{drafts.length > 0 && <small>{drafts.length}</small>}</h2>
                    <div>{items}</div>
                </aside>
            ) : (
                <div className={total === undefined ? styles.list : styles.preview}>
                    <DraftListHeading total={total} shown={drafts.length} />
                    {items}
                </div>
            )}

            <ConfirmModal
                isOpen={isConfirmOpen}
                onClose={closeConfirm}
                onConfirm={confirmDelete}
                title={t("drafts.deleteTitle", { name: deletingDraft?.title || t("drafts.untitled") })}
                text={t("drafts.deleteText")}
            />
        </>
    );
};
