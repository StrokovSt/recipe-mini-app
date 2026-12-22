import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { getHost, getYoutubeId } from "@/entities/recipe";
import { MediaPreview, parseImportInput, type useImportDraft } from "@/features/recipe-form";
import { RegularButton } from "@/shared/ui/Buttons";
import { Spinner } from "@/shared/ui/Spinner";

import { ImportField, type Photo } from "./ImportField/ImportField";
import RecognizeIcon from "./OptionCard/recognize.svg?react";

import styles from "./ImportPanel.module.scss";

interface Props {
    importer: ReturnType<typeof useImportDraft>;
    initialUrl: string;
    disabled: boolean;
}

// Распознавание рецепта: ссылка, текст или фото в одном поле
export function ImportPanel({ importer, initialUrl, disabled }: Props) {
    const { t } = useTranslation("recipeForm");
    const [value, setValue] = useState(initialUrl);
    const [photo, setPhoto] = useState<Photo | null>(null);
    const { startImport, isParsing, inputError, errorMessage, resetErrors } = importer;
    const found = useMemo(() => parseImportInput(value), [value]);
    const source = photo ? { file: photo.file } : found;
    const video = !photo && found && "url" in found && getYoutubeId(found.url) ? found.url : null;

    return (
        <form className={styles.card} noValidate onSubmit={event => {
            event.preventDefault();
            if (source && !disabled && !isParsing) startImport(source);
        }}>
            <div className={styles.heading}>
                <h2>{t("import.submit")}</h2>
                <RecognizeIcon aria-hidden />
            </div>
            {isParsing && (
                <Spinner inline delay={0} loader="catMagnifier" label={t("import.loading")} description={t("editor.background")} />
            )}
            <fieldset hidden={isParsing} disabled={disabled || isParsing}>
                <ImportField
                    value={value}
                    onChange={next => {
                        setValue(next);
                        resetErrors();
                    }}
                    found={found}
                    photo={photo}
                    onPhotoChange={next => {
                        setPhoto(next);
                        resetErrors();
                    }}
                    invalid={!!inputError}
                    disabled={disabled || isParsing}
                />
                {video && (
                    <div className={styles.source}>
                        <MediaPreview compact video={video} />
                        <span>YouTube<small>{getHost(video)}</small></span>
                    </div>
                )}
                {(errorMessage || inputError) && <p role="alert" className={styles.error}>{inputError || errorMessage}</p>}
                <div className={styles.footer}>
                    <p>{t("import.note")}</p>
                    <RegularButton type="submit" label={t("import.submit")} disabled={!source} />
                </div>
            </fieldset>
        </form>
    );
}
