import clsx from "clsx";
import { type ChangeEvent, type DragEvent, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { RECIPE_LIMITS } from "@recipe/common";

import CloseIcon from "@/shared/assets/icons/icon-close.svg?react";
import ImageIcon from "@/shared/assets/icons/icon-image.svg?react";
import SpinnerIcon from "@/shared/assets/spinner.svg?react";
import { MediaLightbox } from "@/shared/ui/MediaLightbox";

import styles from "./StepPhotos.module.scss";

const MAX_IMAGES = RECIPE_LIMITS.stepImages;

interface StepPhotosProps {
    images: string[];
    onAdd: (urls: string[]) => void;
    onRemove: (index: number) => void;
    // Загружает файл на сервер и возвращает ссылку на картинку
    onUpload: (file: File) => Promise<string>;
}

// Фото шага: миниатюры с крестиком и плитка добавления (выбор нескольких файлов или перетаскивание).
// Пока фото нет, вместо плитки небольшая кнопка «Фото», чтобы шаг не вырастал
const StepPhotos = ({ images, onAdd, onRemove, onUpload }: StepPhotosProps) => {
    const { t } = useTranslation(["recipeForm", "common"]);
    const [isLightboxOpen, setIsLightboxOpen] = useState(false);
    const listRef = useRef<HTMLUListElement>(null);
    const [lightboxIndex, setLightboxIndex] = useState(0);
    const [overLimit, setOverLimit] = useState(false);
    const [uploading, setUploading] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [hasError, setHasError] = useState(false);
    // После перестановки шага загрузка должна записать фото по новому индексу.
    const addRef = useRef(onAdd);
    useLayoutEffect(() => {
        addRef.current = onAdd;
        return () => { addRef.current = () => undefined; };
    }, [onAdd]);
    const isEmpty = images.length === 0 && uploading === 0;

    // Файлы грузятся параллельно, пока идут — на их месте плитки со спиннером
    const uploadFiles = async (files: File[]) => {
        const imageFiles = files.filter((file) => file.type.startsWith("image/"));
        const over = images.length + uploading + imageFiles.length > MAX_IMAGES;
        setOverLimit(over);
        if (imageFiles.length === 0 || over) return;

        setHasError(false);
        setUploading((count) => count + imageFiles.length);
        const results = await Promise.allSettled(imageFiles.map(onUpload));
        setUploading((count) => count - imageFiles.length);

        const urls = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
        if (urls.length > 0) addRef.current(urls);
        if (urls.length < results.length) setHasError(true);
    };

    const handleFiles = (event: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        uploadFiles(files);
    };

    const handleDragOver = (event: DragEvent<HTMLLabelElement>) => {
        event.preventDefault();
        setIsDragging(true);
    };

    const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
        event.preventDefault();
        setIsDragging(false);
        uploadFiles(Array.from(event.dataTransfer.files));
    };

    return (
        <div>
            <ul ref={listRef} className={styles.list}>
                {images.map((url, index) => (
                    <li key={`${index}:${url}`} className={styles.photo}>
                        <button type="button" className={styles.zoom} aria-label={t("steps.photo") + " " + (index + 1)} onClick={() => {
                            setLightboxIndex(index);
                            setIsLightboxOpen(true);
                        }}>
                            <img src={url} alt="" />
                        </button>
                        <button
                            type="button"
                            className={styles.remove}
                            aria-label={t("steps.removePhoto")}
                            onClick={() => onRemove(index)}
                        >
                            <CloseIcon />
                        </button>
                    </li>
                ))}

                {Array.from({ length: uploading }, (_, index) => (
                    <li key={`uploading-${index}`} className={clsx(styles.photo, styles.uploading)}>
                        <SpinnerIcon aria-label={t("common:imageInput.uploading")} />
                    </li>
                ))}

                {images.length + uploading < MAX_IMAGES && <li>
                    <label
                        className={clsx(styles.add, isEmpty && styles.chip, isDragging && styles.dragging)}
                        onDragOver={handleDragOver}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={handleDrop}
                    >
                        <input type="file" aria-label={t("steps.photo")} accept="image/*" multiple className={styles.file} onChange={handleFiles} />
                        {isEmpty ? <><ImageIcon aria-hidden />{t("steps.photo")}</> : <span aria-hidden>＋</span>}
                    </label>
                </li>}
            </ul>
            <MediaLightbox isOpen={isLightboxOpen} media={images.map(url => ({ type: "image", url }))}
                index={lightboxIndex} thumbs={listRef} onClose={() => setIsLightboxOpen(false)} onChange={setLightboxIndex} />
            {overLimit && <p role="alert" className={styles.error}>{t("editor.photoLimit")}</p>}

            {hasError && <p className={styles.error}>{t("common:imageInput.uploadFailed")}</p>}
        </div>
    );
};

export default StepPhotos;
