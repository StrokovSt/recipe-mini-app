import clsx from "clsx";
import { useTranslation } from "react-i18next";

import { OutlineButton, RegularButton } from "@/shared/ui/Buttons";

import type { DraftStatus } from "../../model/useDraftAutosave";

import styles from "./SaveBar.module.scss";

interface SaveBarProps {
    // Кнопка стоит вне формы: в шапке страницы или в нижней плашке
    formId: string;
    status: DraftStatus;
    pending: boolean;
    submitLabel: string;
    // Плашка у нижнего края телефона, состояние черновика там в шапке. Иначе строка рядом с заголовком страницы
    floating?: boolean;
    onPreview?: () => void;
}

// Сохранение рецепта. Всегда на виду, до кнопки не нужно прокручивать форму.
// Кнопка активна и без названия: нажатие покажет, какое поле не заполнено
export const SaveBar = ({ formId, status, pending, submitLabel, floating, onPreview }: SaveBarProps) => {
    const { t } = useTranslation("recipeForm");

    return (
        <div className={clsx(styles.bar, floating && styles.floating)}>
            {!floating && (
                <span role="status" className={clsx(status === "error" && styles.error, status === "saved" && styles.saved)}>
                    {status !== "idle" && t(`draftStatus.${status}`)}
                </span>
            )}
            {onPreview && <OutlineButton type="button" label={t("editor.preview")} onClick={onPreview} />}
            <RegularButton type="submit" form={formId} label={submitLabel} disabled={pending} />
        </div>
    );
};
