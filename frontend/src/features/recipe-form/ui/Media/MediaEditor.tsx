import clsx from "clsx";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { getHost, getYoutubeId, isVideoLink, useUploadMedia } from "@/entities/recipe";
import CheckIcon from "@/shared/assets/icons/icon-check.svg?react";
import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import PlayIcon from "@/shared/assets/icons/icon-play.svg?react";
import { useLayoutMode } from "@/shared/lib/layout";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { RegularButton } from "@/shared/ui/Buttons";
import { runWithLoader } from "@/shared/ui/GlobalLoader";
import { ImageInput } from "@/shared/ui/ImageInput";
import { Modal } from "@/shared/ui/Modal";

import { LinkEntry } from "./LinkEntry";
import { MediaPreview } from "./MediaPreview";

import styles from "./Media.module.scss";

interface Props {
    kind: "cover" | "video";
    current: string | null;
    onApply: (value: string | null) => void;
}

const LIMIT_MB = 7;

// Окно закрывает себя само и остаётся на странице: иначе оно пропадало бы рывком.
// Чтобы открыть заново с чистыми полями, меняют key
export function MediaEditor({ kind, current: currentValue, onApply }: Props) {
    const { t } = useTranslation(["recipeForm", "common"]);
    const phone = useLayoutMode() === "phone";
    const { mutateAsync, isPending } = useUploadMedia();
    const [isOpen, setIsOpen] = useState(true);
    const close = () => setIsOpen(false);
    // Что было при открытии: пока окно гаснет после «Сохранить», заголовок и кнопки не меняются
    const [current] = useState(currentValue);
    const [url, setUrl] = useState("");
    const [file, setFile] = useState<File>();
    const [preview, setPreview] = useState("");
    const [byFile, setByFile] = useState(false);
    const [image, setImage] = useState(current);
    const [remove, setRemove] = useState(false);
    const [failed, setFailed] = useState(false);
    const isCover = kind === "cover";
    const link = url.trim();
    const valid = isVideoLink(link);
    const tooLarge = !!file && file.size > LIMIT_MB * 1024 * 1024;

    useEffect(() => {
        if (!file || tooLarge) return;
        const local = URL.createObjectURL(file);
        setPreview(local);
        return () => URL.revokeObjectURL(local);
    }, [file, tooLarge]);

    const canApply = isCover ? image !== current : remove || (byFile ? !!file && !tooLarge : valid);

    const apply = () => {
        if (isPending || !canApply) return;
        close();
        if (isCover) return onApply(image);
        if (remove) return onApply(null);
        if (!byFile) return onApply(link);
        if (!file) return;
        // Видео грузится долго: окно уже закрыто, дальше котик
        void runWithLoader(async () => {
            const upload = await mutateAsync(file);
            if (upload.type !== "video") throw new Error("Expected video");
            onApply(upload.url);
        }, { label: t("editor.uploadingVideo"), errorText: t("editor.uploadFailed") });
    };

    const title = isCover ? t("sections.cover") : remove ? t("editor.removeVideo") :
        current ? t("editor.changeVideo") : t("editor.addVideo");
    const footer = (
        <div className={styles.actions}>
            {current && !isCover && !remove && (
                <button type="button" className={clsx(styles.link, styles.delete)} disabled={isPending} onClick={() => setRemove(true)}>
                    {t("common:delete")}
                </button>
            )}
            <button type="button" className={styles.link} disabled={isPending} onClick={close}>{t("common:cancel")}</button>
            <RegularButton type="button" disabled={isPending || !canApply} onClick={apply}
                label={isPending ? t("common:loading") : remove ? t("common:delete") : isCover ? t("common:save") : t("editor.attach")} />
        </div>
    );
    const selectedVideo = byFile ? preview : valid ? link : null;
    const content = isCover ? (
        <ImageInput value={image} onChange={setImage} onUpload={async selected => (await mutateAsync(selected)).url} />
    ) : remove ? <p className={styles.note}>{t("editor.confirmRemove")}</p> : (
        <fieldset className={styles.editor} disabled={isPending}>
            <div className={styles.methods}>
                <button type="button" aria-pressed={!byFile} onClick={() => setByFile(false)}><LinkIcon />{t("drafts.origin.url")}</button>
                <button type="button" aria-pressed={byFile} onClick={() => setByFile(true)}><PlayIcon />{t("editor.file")}</button>
            </div>
            {byFile ? (
                <>
                    <label className={styles.file}>
                        {file?.name || t("editor.selectVideo")}
                        <input type="file" accept="video/*" onChange={event => {
                            const next = event.target.files?.[0];
                            event.target.value = "";
                            if (!next) return;
                            setPreview("");
                            setFile(next.type.startsWith("video/") ? next : undefined);
                            setFailed(!next.type.startsWith("video/"));
                        }} />
                    </label>
                    <p role={tooLarge ? "alert" : undefined}>{t("editor.fileLimit", { size: LIMIT_MB })}</p>
                    {failed && <p role="alert">{t("common:loadError.title")}</p>}
                </>
            ) : (
                <>
                    <LinkEntry value={url} label={t("editor.video")} onChange={setUrl} invalid={!!link && !valid} />
                    {!valid && (
                        <p role={link ? "alert" : undefined}>{t("editor.videoHint")}</p>
                    )}
                </>
            )}
            {selectedVideo && (
                <div className={styles.selected}>
                    <MediaPreview compact video={selectedVideo} />
                    <span>{byFile ? file?.name : getYoutubeId(link) ? "YouTube" : getHost(link)}</span>
                    <CheckIcon aria-hidden />
                </div>
            )}
            <p className={styles.note}>{t("editor.videoNote")}</p>
        </fieldset>
    );
    const Dialog = phone ? BottomSheet : Modal;
    return (
        <Dialog isOpen={isOpen} className={styles.dialog} onClose={() => { if (!isPending) close(); }} title={title} footer={footer}>
            {content}
        </Dialog>
    );
}
