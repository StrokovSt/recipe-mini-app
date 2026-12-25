import clsx from "clsx";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { getHost, getYoutubeId } from "@/entities/recipe";
import { MediaPreview, parseImportInput, type useImportDraft } from "@/features/recipe-form";
import { RegularButton } from "@/shared/ui/Buttons";
import { useAfterCat } from "@/shared/ui/Cat";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Spinner } from "@/shared/ui/Spinner";

import { ImportField, type Photo } from "./ImportField/ImportField";

import styles from "./ImportPanel.module.scss";

interface Props {
    value: string;
    onChange: (value: string) => void;
    importer: ReturnType<typeof useImportDraft>;
    disabled: boolean;
}

// Распознавание рецепта: ссылка, текст или фото в одном поле
export function ImportPanel({ importer, value, onChange, disabled }: Props) {
    const { t } = useTranslation("recipeForm");
    const [photo, setPhoto] = useState<Photo | null>(null);
    const { startImport, isParsing, inputError, errorMessage, resetErrors } = importer;
    // Поле возвращается, когда котик уже ушёл с его места
    const fieldsRef = useRef<HTMLFieldSetElement>(null);
    const isHidden = useAfterCat(isParsing, fieldsRef);
    const found = useMemo(() => parseImportInput(value), [value]);
    const source = photo ? { file: photo.file } : found;
    const video = !photo && found && "url" in found && getYoutubeId(found.url) ? found.url : null;

    return (
        <form className={styles.card} noValidate onSubmit={event => {
            event.preventDefault();
            if (source && !disabled && !isParsing) startImport(source);
        }}>
            <h2 className={styles.heading}>{t("import.submit")}</h2>
            <div className={clsx(styles.body, isHidden && styles.parsing)}>
                {isParsing && (
                    <Spinner inline isInCard delay={0} label={t("import.loading")} description={t("editor.background")} />
                )}
                <fieldset ref={fieldsRef} disabled={disabled || isParsing}>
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
                        disabled={disabled || isParsing}
                    />
                    {video && (
                        <div className={styles.source}>
                            <MediaPreview compact video={video} />
                            <span>YouTube<small>{getHost(video)}</small></span>
                        </div>
                    )}
                    {errorMessage && <div role="alert"><ErrorMessage message={errorMessage} /></div>}
                    <div className={styles.footer}>
                        <p>{t("import.note")}</p>
                        <RegularButton type="submit" label={t("import.submit")} disabled={!source} />
                    </div>
                </fieldset>
            </div>
        </form>
    );
}
