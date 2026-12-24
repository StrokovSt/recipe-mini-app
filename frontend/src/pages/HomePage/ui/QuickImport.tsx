import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useImportDraft } from "@/features/recipe-form";
import ForwardIcon from "@/shared/assets/icons/icon-forward.svg?react";
import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { FieldError } from "@/shared/ui/Input";

import styles from "./HomePage.module.scss";

export function QuickImport() {
    const { t } = useTranslation("home");
    const [url, setUrl] = useState("");
    const { startImport, resetErrors, inputError, errorMessage, isParsing } = useImportDraft();

    return (
        <div className={styles.import}>
            <form className={styles.importRow} noValidate onSubmit={event => {
                event.preventDefault();
                startImport({ url: url.trim() });
            }}>
                <LinkIcon aria-hidden />
                <div>
                    <input
                        type="url"
                        aria-label={t("pasteLink")}
                        placeholder={t("pasteLink")}
                        value={url}
                        disabled={isParsing}
                        aria-invalid={!!inputError}
                        onChange={event => {
                            setUrl(event.target.value);
                            if (inputError || errorMessage) resetErrors();
                        }}
                    />
                    <FieldError message={inputError} />
                </div>
                <button type="submit" disabled={isParsing || !url.trim()}>
                    {t("importLink")} <ForwardIcon aria-hidden />
                </button>
            </form>
            {errorMessage && <ErrorMessage message={errorMessage} />}
        </div>
    );
}
