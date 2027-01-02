import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import type { Recipe } from "@recipe/common";

import { AppRoute } from "@/app/router";
import { buildRoute } from "@/app/router/routes";
import { useDeleteRecipe, useShareRecipe } from "@/entities/recipe";
import { ApiError } from "@/shared/api";
import CheckIcon from "@/shared/assets/icons/icon-check.svg?react";
import DeleteIcon from "@/shared/assets/icons/icon-delete.svg?react";
import EditIcon from "@/shared/assets/icons/icon-edit.svg?react";
import ShareIcon from "@/shared/assets/icons/icon-share.svg?react";
import SpinnerIcon from "@/shared/assets/spinner.svg?react";
import { getErrorMessage } from "@/shared/lib/errors";
import { shareLink } from "@/shared/lib/share";
import { IconButton, OutlineButton } from "@/shared/ui/Buttons";
import { Dropdown, type DropdownItem } from "@/shared/ui/Dropdown";
import { runWithLoader } from "@/shared/ui/GlobalLoader";
import { ConfirmModal } from "@/shared/ui/Modal";
import { showToast } from "@/shared/ui/Toast";

import { ReadButton } from "../ReadButton/ReadButton";

import styles from "./RecipeActions.module.scss";

// Сколько висит галочка «Ссылка скопирована» на кнопке «Поделиться»
const COPIED_HINT_MS = 2000;

interface RecipeActionsProps {
    recipe: Pick<Recipe, "id" | "title" | "telegraphUrl">;
    // Телефон: кнопка «⋯» на карточке, действия во всплывающем меню. Планшет и компьютер: кнопки на виду в карточке
    isMenu?: boolean;
    // Ставит «Читать» первой
    onRead?: () => void;
}

// Действия с рецептом: читать, поделиться, изменить, удалить
export function RecipeActions({ recipe, isMenu = false, onRead }: RecipeActionsProps) {
    const { t } = useTranslation(["recipe", "common"]);
    const navigate = useNavigate();
    const { mutateAsync: deleteRecipe } = useDeleteRecipe();
    const { mutateAsync: createShareLink, isPending: isSharing } = useShareRecipe();
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [isLinkCopied, setIsLinkCopied] = useState(false);

    // Ссылку скопировали: в меню говорим уведомлением (меню уже закрылось), на кнопке — галочкой
    const share = async (url: string) => {
        const result = await shareLink(url, recipe.title);
        if (result !== "copied") return;

        if (isMenu) {
            showToast({ text: t("shareCopied") });
            return;
        }
        setIsLinkCopied(true);
        setTimeout(() => setIsLinkCopied(false), COPIED_HINT_MS);
    };

    // Делимся публичной Telegraph-страницей: сам рецепт в приложении видит только автор.
    // Страницы ещё нет — сервер создаёт её при первом нажатии
    // Ждём на самой кнопке, рецепт остаётся на экране
    const handleShare = async () => {
        if (isSharing) return;
        let url = recipe.telegraphUrl;

        if (!url) {
            try {
                url = (await createShareLink(recipe.id)).telegraphUrl;
            } catch (error) {
                showToast({ text: getErrorMessage(error instanceof ApiError ? error.code : undefined) });
                return;
            }
        }

        try {
            await share(url);
        } catch {
            // Пока сервер создавал страницу, браузер мог перестать считать это нажатием и не открыть меню.
            // Тогда делимся по второму нажатию — из уведомления
            const pageUrl = url;
            showToast({
                text: t("shareReady"),
                action: { label: t("share"), onClick: () => void share(pageUrl).catch(() => undefined) },
            });
        }
    };

    const handleEdit = () => navigate(buildRoute.editRecipe(recipe.id));

    const handleDelete = () => {
        setIsConfirmOpen(false);
        void runWithLoader(async () => {
            await deleteRecipe(recipe.id);
            navigate(AppRoute.Home);
        });
    };

    const confirmModal = (
        <ConfirmModal
            isOpen={isConfirmOpen}
            onClose={() => setIsConfirmOpen(false)}
            onConfirm={handleDelete}
            title={t("deleteTitle", { title: recipe.title })}
            text={t("deleteText")}
        />
    );

    if (isMenu) {
        const items: DropdownItem[] = [
            { label: t("share"), icon: <ShareIcon />, onClick: handleShare },
            { label: t("common:edit"), icon: <EditIcon />, onClick: handleEdit },
            { label: t("common:delete"), icon: <DeleteIcon />, danger: true, onClick: () => setIsConfirmOpen(true) },
        ];

        return (
            <div className={styles.menu}>
                {onRead && <ReadButton onClick={onRead} />}
                <Dropdown
                    trigger={
                        <IconButton icon="more" round type="button" className={styles.trigger} aria-label={t("actions")} aria-busy={isSharing}>
                            {isSharing ? <SpinnerIcon aria-hidden /> : undefined}
                        </IconButton>
                    }
                    items={items}
                />
                {confirmModal}
            </div>
        );
    }

    return (
        <div className={styles.actions}>
            {onRead && <ReadButton onClick={onRead} />}
            <OutlineButton
                type="button"
                label={t("share")}
                className={styles.button}
                aria-busy={isSharing}
                onClick={() => void handleShare()}
            >
                {isSharing ? <SpinnerIcon aria-hidden /> : isLinkCopied ? <CheckIcon /> : <ShareIcon />}
                {t(isLinkCopied ? "shareCopied" : "share")}
            </OutlineButton>
            <OutlineButton type="button" label={t("common:edit")} className={styles.button} onClick={handleEdit}>
                <EditIcon />
                {t("common:edit")}
            </OutlineButton>
            <OutlineButton
                type="button"
                label={t("common:delete")}
                className={styles.danger}
                onClick={() => setIsConfirmOpen(true)}
            >
                <DeleteIcon />
                {t("common:delete")}
            </OutlineButton>

            {confirmModal}
        </div>
    );
}
