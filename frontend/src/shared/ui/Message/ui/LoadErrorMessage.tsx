import { useTranslation } from "react-i18next";

import { ApiError } from "@/shared/api";
import ResetIcon from "@/shared/assets/icons/icon-reset.svg?react";

import { Message, MessageButton } from "./Message";

interface LoadErrorMessageProps {
    error: unknown;
    onRetry: () => void;
}

export function LoadErrorMessage({ error, onRetry }: LoadErrorMessageProps) {
    const { t } = useTranslation();
    const text = error instanceof ApiError
        ? t(error.status >= 500 ? "loadError.server" : "errors.INTERNAL_ERROR")
        : t("loadError.text");

    return (
        <Message
            illustration="error"
            title={t("loadError.title")}
            text={text}
            action={<MessageButton icon={<ResetIcon aria-hidden />} label={t("loadError.retry")} onClick={onRetry} />}
        />
    );
}
