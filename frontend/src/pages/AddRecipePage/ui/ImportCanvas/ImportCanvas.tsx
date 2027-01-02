import clsx from "clsx";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { MonthlyImports } from "@recipe/common";

import { parseImportInput, type useImportDraft } from "@/features/recipe-form";
import { LimitNote } from "@/features/subscription";
import EditIcon from "@/shared/assets/icons/icon-edit.svg?react";
import { RegularButton } from "@/shared/ui/Buttons";
import { Cat, type CatScene } from "@/shared/ui/Cat";

import { ImportField, type Photo } from "../ImportField/ImportField";

import styles from "./ImportCanvas.module.scss";

interface ImportCanvasProps {
    importer: ReturnType<typeof useImportDraft>;
    value: string;
    onChange: (value: string) => void;
    // Сколько распознаваний осталось в этом месяце, null — без лимита
    monthlyImports: MonthlyImports | null;
    // Распознавание недоступно аккаунту: остаётся запись вручную
    locked: boolean;
    onManual: () => void;
}

// Компьютер: рабочая область нового рецепта. Котик мечтает здесь с самого начала, а когда рецепт распознаётся, записывает его в книжку.
// У котика, заголовка, поля и кнопок постоянные места: ожидание, загрузка и ошибка меняют только то, что в них написано
export function ImportCanvas({ importer, value, onChange, monthlyImports, locked, onManual }: ImportCanvasProps) {
    const { t } = useTranslation(["recipeForm", "subscription"]);
    const [photo, setPhoto] = useState<Photo | null>(null);
    const { startImport, isParsing, inputError, errorMessage, resetErrors } = importer;
    const found = useMemo(() => parseImportInput(value), [value]);
    const source = photo ? { file: photo.file } : found;

    const left = monthlyImports && monthlyImports.limit - monthlyImports.used;
    // Последнее распознавание ещё идёт: о конце лимита скажем после него
    const isLimitReached = !locked && left !== null && left <= 0 && !isParsing;

    const getTitle = () => {
        if (locked) return t("choose.aiLocked.title");
        return isLimitReached ? t("subscription:limit.canvas") : t("import.canvasTitle");
    };

    const getScene = (): CatScene => {
        if (isParsing) return "parse";
        return errorMessage ? "error" : "empty";
    };

    return (
        <form className={clsx(styles.canvas, isParsing && styles.parsing)} noValidate onSubmit={event => {
            event.preventDefault();
            if (source && !isParsing) startImport(source);
        }}>
            <div className={styles.work}>
                <Cat scene={getScene()} isMain />

                <div className={styles.status} role="status">
                    {isParsing && (
                        <>
                            <h2>{t("import.loading")}</h2>
                            <p>{t("editor.background")}</p>
                        </>
                    )}
                </div>

                <fieldset disabled={isParsing}>
                    <div className={styles.heading}>
                        {errorMessage
                            ? <h2 className={styles.error} role="alert">{errorMessage}</h2>
                            : <h2>{getTitle()}</h2>}
                    </div>
                    {locked && <p className={styles.note}>{t("choose.aiLocked.text")}</p>}
                    {isLimitReached && <LimitNote imports={monthlyImports!} />}
                    {!locked && !isLimitReached && (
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
                                disabled={isParsing}
                            />
                            <div className={styles.footer}>
                                <p className={styles.note}>
                                    {t("import.note")}
                                    {left !== null && <span>{t("subscription:limit.left", { count: Math.max(left, 0) })}</span>}
                                </p>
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
