import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useMe } from "@/entities/user";
import { useImportDraft } from "@/features/recipe-form";
import ForwardIcon from "@/shared/assets/icons/icon-forward.svg?react";
import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

import styles from "./HomePage.module.scss";

export function QuickImport() {
    const { t } = useTranslation("home");
    const { data: user } = useMe();
    const [url, setUrl] = useState("");
    const { startImport, resetErrors, urlError, errorMessage, isParsing } = useImportDraft();

    if (!user || user.aiEnabled === false || (user.recipeLimit != null && user.recipeCount >= user.recipeLimit)) return null;

    return (
        <div>
            <form className={styles.importRow} noValidate onSubmit={event => {
                event.preventDefault();
                startImport({ url: url.trim() });
            }}>
                <LinkIcon aria-hidden />
                <input
                    type="url"
                    aria-label={t("pasteLink")}
                    placeholder={t("pasteLink")}
                    value={url}
                    disabled={isParsing}
                    aria-invalid={!!urlError}
                    onChange={event => {
                        setUrl(event.target.value);
                        if (urlError || errorMessage) resetErrors();
                    }}
                />
                <button type="submit" disabled={isParsing || !url.trim()}>
                    {t("importLink")} <ForwardIcon aria-hidden />
                </button>
            </form>
            {(urlError || errorMessage) && <ErrorMessage message={urlError || errorMessage || ""} />}
        </div>
    );
}
