import clsx from "clsx";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { parseImportInput, type useImportDraft } from "@/features/recipe-form";
import EditIcon from "@/shared/assets/icons/icon-edit.svg?react";
import { RegularButton } from "@/shared/ui/Buttons";
import { Cat, type CatScene } from "@/shared/ui/Cat";

import { ImportField, type Photo } from "../ImportField/ImportField";

import styles from "./ImportCanvas.module.scss";

interface ImportCanvasProps {
    importer: ReturnType<typeof useImportDraft>;
    value: string;
    onChange: (value: string) => void;
    disabled: boolean;
    // Распознавание недоступно аккаунту: остаётся запись вручную
    locked: boolean;
    onManual: () => void;
}

// Компьютер: рабочая область нового рецепта. Котик сидит здесь с самого начала и берётся за книжку, когда рецепт распознаётся.
// У котика, заголовка, поля и кнопок постоянные места: ожидание, загрузка и ошибка меняют только то, что в них написано
export function ImportCanvas({ importer, value, onChange, disabled, locked, onManual }: ImportCanvasProps) {
    const { t } = useTranslation("recipeForm");
    const [photo, setPhoto] = useState<Photo | null>(null);
    const { startImport, isParsing, isLeaving, inputError, errorMessage, resetErrors } = importer;
    const found = useMemo(() => parseImportInput(value), [value]);
    const source = photo ? { file: photo.file } : found;

    const getScene = (): CatScene => {
        if (isParsing) return "read";
        return errorMessage ? "error" : "ready";
    };

    return (
        <form className={clsx(styles.canvas, isParsing && styles.parsing, isLeaving && styles.leaving)} noValidate onSubmit={event => {
            event.preventDefault();
            if (source && !disabled && !isParsing) startImport(source);
        }}>
            <div className={styles.work}>
                <Cat scene={getScene()} isMain isQuiet />

                <div className={styles.status} role="status">
                    {isParsing && (
                        <>
                            <h2>{t("import.loading")}</h2>
                            <p>{t("editor.background")}</p>
                        </>
                    )}
                </div>

                <fieldset disabled={disabled || isParsing}>
                    <div className={styles.heading}>
                        {errorMessage
                            ? <h2 className={styles.error} role="alert">{errorMessage}</h2>
                            : <h2>{locked ? t("choose.aiLocked.title") : t("import.canvasTitle")}</h2>}
                    </div>
                    {locked ? <p className={styles.note}>{t("choose.aiLocked.text")}</p> : (
                        <>
                            <ImportField
                                className={styles.field}
                                placeholder={t("import.sources")}
                                value={value}
                                onChange={next => {
                                    onChange(next);
                                    resetErrors();
                                }}
                                found={found}
                                photo={photo}
                                onPhotoChange={next => {
                                    setPhoto(next);
                                    resetErrors();
                                }}
                                error={inputError}
                                disabled={disabled || isParsing}
                            />
                            <div className={styles.footer}>
                                <p className={styles.note}>{t("import.note")}</p>
                                <RegularButton type="submit" label={t("import.submit")} disabled={!source} />
                            </div>
                            <span className={styles.or}>{t("import.or")}</span>
                        </>
                    )}
                    <button type="button" className={styles.manual} onClick={onManual}>
                        <EditIcon aria-hidden />{t("choose.manual.title")}
                    </button>
                </fieldset>
            </div>
        </form>
    );
}
