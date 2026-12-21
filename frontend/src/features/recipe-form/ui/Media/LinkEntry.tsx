import { useRef } from "react";
import { useTranslation } from "react-i18next";

import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import { IconButton } from "@/shared/ui/Buttons";

import styles from "./Media.module.scss";

interface Props {
    label: string;
    value: string;
    onChange: (value: string) => void;
    invalid?: boolean;
}

export function LinkEntry({ label, value, onChange, invalid }: Props) {
    const input = useRef<HTMLInputElement>(null);
    const { t } = useTranslation(["recipeForm", "common"]);
    const paste = async () => {
        try {
            const text = await navigator.clipboard.readText();
            if (text && input.current && !input.current.value) onChange(text.trim());
        }
        catch {
            // Без доступа к буферу оставляем обычную системную вставку.
            input.current?.focus();
        }
    };

    return (
        <div className={styles.entry}>
            <LinkIcon aria-hidden />
            <input ref={input} type="url" inputMode="url" aria-label={label} aria-invalid={invalid}
                placeholder="https://…" value={value} onChange={event => onChange(event.target.value)} />
            {value ? (
                <IconButton icon="close" type="button" aria-label={t("common:close")} onClick={() => onChange("")} />
            ) : (
                <button type="button" className={styles.link} onClick={paste}>{t("editor.paste")}</button>
            )}
        </div>
    );
}
