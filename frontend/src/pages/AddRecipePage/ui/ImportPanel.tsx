import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getHost, getYoutubeId } from "@/entities/recipe";
import { LinkEntry, MediaPreview, type useImportDraft } from "@/features/recipe-form";
import ImageIcon from "@/shared/assets/icons/icon-image.svg?react";
import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import { RegularButton } from "@/shared/ui/Buttons";
import { Spinner } from "@/shared/ui/Spinner";

import RecognizeIcon from "./OptionCard/recognize.svg?react";
import PhotoZone, { type Photo } from "./PhotoZone/PhotoZone";

import styles from "./ImportPanel.module.scss";

interface Props {
    importer: ReturnType<typeof useImportDraft>;
    initialUrl: string;
    disabled: boolean;
}

export function ImportPanel({ importer, initialUrl, disabled }: Props) {
    const { t } = useTranslation("recipeForm");
    const [url, setUrl] = useState(initialUrl);
    const [photo, setPhoto] = useState<Photo | null>(null);
    const [byPhoto, setByPhoto] = useState(false);
    const { startImport, isParsing, urlError, errorMessage, resetErrors } = importer;
    const link = url.trim();

    const switchSource = (next: boolean) => {
        if (next === byPhoto) return;
        resetErrors();
        setByPhoto(next);
    };

    return (
        <form className={styles.card} noValidate onSubmit={event => {
            event.preventDefault();
            if (disabled || isParsing || (byPhoto ? !photo : !link)) return;
            startImport(byPhoto && photo ? { file: photo.file } : { url: link });
        }}>
            <div className={styles.heading}>
                <h2>{t("import.title")}</h2>
                <RecognizeIcon aria-hidden />
            </div>
            {isParsing && (
                <Spinner inline delay={0} loader="catMagnifier" label={t("import.loading")} description={t("editor.background")} />
            )}
            <fieldset hidden={isParsing} disabled={disabled || isParsing}>
                <div className={styles.tabs}>
                    <button type="button" aria-pressed={!byPhoto} onClick={() => switchSource(false)}>
                        <LinkIcon />{t("drafts.origin.url")}
                    </button>
                    <button type="button" aria-pressed={byPhoto} onClick={() => switchSource(true)}>
                        <ImageIcon />{t("drafts.origin.image")}
                    </button>
                </div>
                <div hidden={byPhoto}>
                    <LinkEntry label={t("import.link")} value={url} invalid={!!urlError} onChange={value => {
                        setUrl(value);
                        resetErrors();
                    }} />
                    {!byPhoto && getYoutubeId(link) && (
                        <div className={styles.source}>
                            <MediaPreview compact video={link} />
                            <span>YouTube<small>{getHost(link)}</small></span>
                        </div>
                    )}
                </div>
                <div hidden={!byPhoto}>
                    <PhotoZone value={photo} disabled={disabled || isParsing || !byPhoto} onChange={next => {
                        setPhoto(next);
                        resetErrors();
                    }} />
                </div>
                {(errorMessage || urlError) && <p role="alert" className={styles.error}>{urlError || errorMessage}</p>}
                <div className={styles.footer}>
                    <p>{t("import.note")}</p>
                    <RegularButton type="submit" label={t("import.submit")} disabled={byPhoto ? !photo : !link} />
                </div>
            </fieldset>
        </form>
    );
}
