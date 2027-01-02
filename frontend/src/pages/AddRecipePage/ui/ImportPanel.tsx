import clsx from "clsx";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { MonthlyImports } from "@recipe/common";

import { getHost, getYoutubeId } from "@/entities/recipe";
import { MediaPreview, parseImportInput, type useImportDraft } from "@/features/recipe-form";
import { LimitNote } from "@/features/subscription";
import { RegularButton } from "@/shared/ui/Buttons";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Spinner } from "@/shared/ui/Spinner";

import { ImportField, type Photo } from "./ImportField/ImportField";

import styles from "./ImportPanel.module.scss";

interface Props {
    value: string;
    onChange: (value: string) => void;
    // Сколько распознаваний осталось в этом месяце, null — без лимита
    monthlyImports: MonthlyImports | null;
    importer: ReturnType<typeof useImportDraft>;
}

// Распознавание рецепта: ссылка, текст или фото в одном поле
export function ImportPanel({ importer, value, onChange, monthlyImports }: Props) {
    const { t } = useTranslation(["recipeForm", "subscription"]);
    const [photo, setPhoto] = useState<Photo | null>(null);
    const { startImport, isParsing, inputError, errorMessage, resetErrors } = importer;
    const found = useMemo(() => parseImportInput(value), [value]);
    const source = photo ? { file: photo.file } : found;
    const video = !photo && found && "url" in found && getYoutubeId(found.url) ? found.url : null;

    const left = monthlyImports && monthlyImports.limit - monthlyImports.used;
    // Последнее распознавание ещё идёт: о конце лимита скажем после него
    const isLimitReached = left !== null && left <= 0 && !isParsing;

    return (
        <form className={styles.card} noValidate onSubmit={event => {
            event.preventDefault();
            if (source && !isParsing) startImport(source);
        }}>
            <h2 className={styles.heading}>{t("import.submit")}</h2>
            <div className={clsx(styles.body, isParsing && styles.parsing)}>
                {isParsing && (
                    <Spinner inline isInCard scene="parse" delay={0} label={t("import.loading")} description={t("editor.background")} />
                )}
                {isLimitReached ? <LimitNote imports={monthlyImports!} /> : (
                    <fieldset disabled={isParsing}>
                        <ImportField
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
                        {video && (
                            <div className={styles.source}>
                                <MediaPreview compact video={video} />
                                <span>YouTube<small>{getHost(video)}</small></span>
                            </div>
                        )}
                        {errorMessage && <div role="alert"><ErrorMessage message={errorMessage} /></div>}
                        <div className={styles.footer}>
                            <p>{t("import.note")}{left !== null && <span>{t("subscription:limit.left", { count: Math.max(left, 0) })}</span>}</p>
                            <RegularButton type="submit" label={t("import.submit")} disabled={!source} />
                        </div>
                    </fieldset>
                )}
            </div>
        </form>
    );
}
