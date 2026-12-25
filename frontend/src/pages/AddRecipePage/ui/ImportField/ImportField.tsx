import clsx from "clsx";
import { type ClipboardEvent, type DragEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { getHost } from "@/entities/recipe";
import { type ImportInput } from "@/features/recipe-form";
import FormIcon from "@/shared/assets/icons/icon-form.svg?react";
import ImageIcon from "@/shared/assets/icons/icon-image.svg?react";
import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import { IconButton } from "@/shared/ui/Buttons";
import { FieldError } from "@/shared/ui/Input";
import { showToast } from "@/shared/ui/Toast";

import styles from "./ImportField.module.scss";

// Файл и ссылка на него для превью (object URL)
export interface Photo {
    file: File;
    url: string;
}

interface ImportFieldProps {
    value: string;
    onChange: (value: string) => void;
    // Что нашли в тексте: ссылку или рецепт
    found: ImportInput | null;
    photo: Photo | null;
    onPhotoChange: (photo: Photo | null) => void;
    error?: string;
    disabled?: boolean;
    placeholder?: string;
    className?: string;
}

// Одно поле для ссылки, текста и фото рецепта: что в него попало, показывает метка внизу.
// На сервер всё уходит только по кнопке «Распознать», здесь просто запоминается
export const ImportField = (props: ImportFieldProps) => {
    const { value, onChange, found, photo, onPhotoChange, error, disabled, placeholder, className } = props;
    const { t } = useTranslation("recipeForm");
    const fileId = useId();
    const input = useRef<HTMLTextAreaElement>(null);
    const [isDragging, setIsDragging] = useState(false);

    // Превью освобождаем при замене фото и при уходе со страницы, иначе файл висит в памяти до перезагрузки
    useEffect(() => {
        if (!photo) return;
        return () => URL.revokeObjectURL(photo.url);
    }, [photo]);

    const pickPhoto = (files: FileList | null) => {
        const file = [...files ?? []].find(item => item.type.startsWith("image/"));
        if (file && !disabled) onPhotoChange({ file, url: URL.createObjectURL(file) });
        return !!file;
    };

    // Узнать заранее, есть ли что вставить, браузеры не дают: только прочитать буфер по нажатию.
    // Поэтому кнопка видна всегда, а о пустом буфере говорим
    const paste = async () => {
        try {
            const text = (await navigator.clipboard.readText()).trim();
            if (!text) {
                showToast({ text: t("import.clipboardEmpty") });
                return;
            }
            if (!input.current?.value) onChange(text);
        }
        catch {
            // Без доступа к буферу оставляем обычную системную вставку
        }
        input.current?.focus();
    };

    // Скриншот из буфера. Word и таблицы кладут вместе с текстом его картинку, там нужен текст
    const handlePaste = (event: ClipboardEvent) => {
        if (!event.clipboardData.getData("text/plain") && pickPhoto(event.clipboardData.files)) event.preventDefault();
    };

    // Со ссылкой Enter отправляет форму, как в обычной строке. В тексте рецепта это новая строка
    const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
        if (!event.ctrlKey && !event.metaKey && !(found && "url" in found)) return;
        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
    };

    const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

    const handleDragOver = (event: DragEvent) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setIsDragging(true);
    };

    // dragleave приходит и при переходе на дочерний элемент поля, его пропускаем
    const handleDragLeave = (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false);
    };

    const handleDrop = (event: DragEvent) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setIsDragging(false);
        pickPhoto(event.dataTransfer.files);
    };

    return (
        <div
            className={clsx(styles.field, isDragging && styles.dragging, photo && styles.withPhoto, className)}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <input
                id={fileId}
                type="file"
                accept="image/*"
                className={styles.file}
                disabled={disabled}
                onChange={event => {
                    pickPhoto(event.target.files);
                    event.target.value = "";
                }}
            />
            {photo ? (
                <>
                    <img className={styles.preview} src={photo.url} alt="" />
                    <div className={styles.about}>
                        <strong>{photo.file.name}</strong>
                        <small>{t("import.photoCheck")}</small>
                        <label htmlFor={fileId} className={styles.action}>{t("import.photoReplace")}</label>
                    </div>
                    <IconButton
                        icon="close"
                        round
                        type="button"
                        className={styles.close}
                        aria-label={t("steps.removePhoto")}
                        onClick={() => onPhotoChange(null)}
                    />
                </>
            ) : (
                <>
                    <div className={styles.box}>
                        <textarea
                            ref={input}
                            rows={3}
                            aria-label={t("import.field")}
                            aria-invalid={!!error}
                            placeholder={placeholder ?? t("import.field")}
                            value={value}
                            onChange={event => onChange(event.target.value)}
                            onKeyDown={handleKeyDown}
                            onPaste={handlePaste}
                        />
                        <FieldError message={error} className={styles.error} />
                        {found && (
                            <span className={styles.found}>
                                {"url" in found ? <LinkIcon aria-hidden /> : <FormIcon aria-hidden />}
                                <span>{"url" in found ? `${t("import.foundLink")} · ${getHost(found.url)}` : t("import.foundText")}</span>
                                <IconButton
                                    icon="close"
                                    variant="empty"
                                    type="button"
                                    aria-label={t("import.clear")}
                                    onClick={() => {
                                        onChange("");
                                        input.current?.focus();
                                    }}
                                />
                            </span>
                        )}
                    </div>
                    <div className={styles.tools}>
                        {!found && (
                            <button type="button" className={clsx(styles.action, styles.paste)} onClick={paste}>{t("editor.paste")}</button>
                        )}
                        <label htmlFor={fileId} className={styles.action} title={t("import.photoButton")}>
                            <ImageIcon aria-hidden />
                            {/* Рядом с меткой подпись к значку уже не помещается, на телефоне места хватает */}
                            <span className={clsx(found && styles.hiddenLabel)}>{t("import.photoButton")}</span>
                        </label>
                    </div>
                </>
            )}
        </div>
    );
};
