import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { Category } from "@recipe/common";

import { buildRoute } from "@/app/router/routes";
import { CategoryForm, CategoryItem, useCategories, useDeleteCategory } from "@/entities/category";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { runWithLoader } from "@/shared/ui/GlobalLoader";
import { LoadErrorMessage } from "@/shared/ui/Message";
import { ConfirmModal } from "@/shared/ui/Modal";
import { Spinner } from "@/shared/ui/Spinner";

import { SectionsLayout, type SectionTabProps } from "../SectionsLayout/SectionsLayout";

import styles from "./CategoriesTab.module.scss";

const CategoriesTab = ({ onlyUsed, onShowAll }: SectionTabProps) => {
    const { t } = useTranslation("sections");
    const { data, isLoading, error, isError, isPaused, isFetching, refetch } = useCategories();
    const categories = data ?? [];
    // Список не пришёл (сервер не ответил или нет сети): вместо пустого раздела — ошибка и «Повторить»
    const isFailed = !data && (isError || isPaused);
    const { mutateAsync: removeCategory } = useDeleteCategory();
    const fallback = categories.find(category => category.isDefault);

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<Category | null>(null);

    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);

    const openCreate = () => {
        setEditingCategory(null);
        setIsFormOpen(true);
    };

    const openEdit = (category: Category) => {
        setEditingCategory(category);
        setIsFormOpen(true);
    };

    const closeForm = () => setIsFormOpen(false);

    const askDelete = (category: Category) => {
        setDeletingCategory(category);
        setIsConfirmOpen(true);
    };

    const closeConfirm = () => setIsConfirmOpen(false);

    const confirmDelete = () => {
        closeConfirm();
        if (deletingCategory) void runWithLoader(() => removeCategory(deletingCategory.id), { errorText: t("deleteFailed") });
    };

    if (isLoading || (isFailed && isFetching)) return <Spinner inline />;
    if (isFailed) return <LoadErrorMessage error={error} onRetry={() => refetch()} />;

    return (
        <>
            <SectionsLayout
                kind="categories"
                items={categories}
                onlyUsed={onlyUsed}
                onShowAll={onShowAll}
                listClass={styles.list}
                addLabel={t("categories.add")}
                onAdd={openCreate}
                create={done => <CategoryForm inline onSuccess={done} />}
                render={(category) => (
                    <CategoryItem
                        key={category.id}
                        category={category}
                        to={buildRoute.homeByCategory(category.id)}
                        onEdit={openEdit}
                        onDelete={askDelete}
                    />
                )}
            />

            <BottomSheet
                isOpen={isFormOpen}
                onClose={closeForm}
                title={editingCategory ? t("editing") : t("categories.add")}
            >
                <CategoryForm
                    key={editingCategory?.id ?? "new"}
                    category={editingCategory}
                    onClose={closeForm}
                />
            </BottomSheet>

            <ConfirmModal
                isOpen={isConfirmOpen}
                onClose={closeConfirm}
                onConfirm={confirmDelete}
                title={t("categories.deleteTitle", { name: deletingCategory?.name })}
                text={deletingCategory?.recipeCount && fallback
                    ? t("categories.deleteText", { name: fallback.name })
                    : undefined}
            />
        </>
    );
};

export default CategoriesTab;
