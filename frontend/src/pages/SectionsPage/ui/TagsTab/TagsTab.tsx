import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { Tag } from "@recipe/common";

import { buildRoute } from "@/app/router/routes";
import { TagForm, TagItem, useDeleteTag, useTags } from "@/entities/tag";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { LoadErrorMessage } from "@/shared/ui/Message";
import { ConfirmModal } from "@/shared/ui/Modal";
import { Spinner } from "@/shared/ui/Spinner";

import { SectionsLayout, type SectionTabProps } from "../SectionsLayout/SectionsLayout";

import styles from "./TagsTab.module.scss";

export function TagsTab({ onlyUsed, onShowAll }: SectionTabProps) {
    const { t } = useTranslation(["sections", "common", "onboarding"]);
    const [editing, setEditing] = useState(false);
    const { data, isLoading, error, isError, isPaused, isFetching, refetch } = useTags();
    const tags = data ?? [];
    // Список не пришёл (сервер не ответил или нет сети): вместо пустого раздела — ошибка и «Повторить»
    const isFailed = !data && (isError || isPaused);
    const deletion = useDeleteTag();

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingTag, setEditingTag] = useState<Tag | null>(null);

    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [deletingTag, setDeletingTag] = useState<Tag | null>(null);

    const openCreate = () => {
        setEditing(false);
        setEditingTag(null);
        setIsFormOpen(true);
    };

    const openEdit = (tag: Tag) => {
        setEditingTag(tag);
        setIsFormOpen(true);
    };

    const closeForm = () => setIsFormOpen(false);

    const askDelete = (tag: Tag) => {
        deletion.reset();
        setDeletingTag(tag);
        setIsConfirmOpen(true);
    };

    const closeConfirm = () => setIsConfirmOpen(false);

    const confirmDelete = () => {
        if (deletingTag && !deletion.isPending) {
            deletion.mutate(deletingTag.id, { onSuccess: closeConfirm });
        }
    };

    if (isLoading || (isFailed && isFetching)) return <Spinner inline />;
    if (isFailed) return <LoadErrorMessage error={error} onRetry={() => refetch()} />;

    return (
        <>
            <SectionsLayout
                kind="tags"
                items={tags}
                onlyUsed={onlyUsed}
                onShowAll={onShowAll}
                listClass={styles.list}
                addLabel={t("tags.add")}
                onAdd={openCreate}
                editAction={(
                    <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>
                        {editing ? t("onboarding:done") : t("common:edit")}
                    </button>
                )}
                create={done => <TagForm inline onSuccess={done} />}
                render={(tag, index) => (
                    <TagItem
                        key={tag.id}
                        tag={tag}
                        editing={editing}
                        colorIndex={index}
                        to={buildRoute.homeByTag(tag.id)}
                        onEdit={openEdit}
                        onDelete={askDelete}
                    />
                )}
            />

            <BottomSheet
                isOpen={isFormOpen}
                onClose={closeForm}
                title={editingTag ? t("editing") : t("tags.add")}
            >
                <TagForm
                    key={editingTag?.id ?? "new"}
                    tag={editingTag}
                    onSuccess={closeForm}
                    onCancel={closeForm}
                />
            </BottomSheet>

            <ConfirmModal
                isOpen={isConfirmOpen}
                onClose={closeConfirm}
                onConfirm={confirmDelete}
                title={t("tags.deleteTitle", { name: deletingTag?.name })}
                text={t("tags.deleteText")}
                pending={deletion.isPending}
                error={deletion.isError ? t("deleteFailed") : undefined}
            />
        </>
    );
}
