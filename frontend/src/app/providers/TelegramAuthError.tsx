import { useTranslation } from "react-i18next";

import { getTelegram } from "@/shared/lib/telegram";
import { OutlineButton } from "@/shared/ui/Buttons";
import { Message } from "@/shared/ui/Message";
import { PageWrapper } from "@/shared/ui/PageWrapper";

// Мини-апп открыт, но сервер не принял вход через Telegram: подпись устарела (приложение открыто больше суток)
// или бот не настроен на сервере. Вместо пустого приложения — что случилось и что делать
export function TelegramAuthError() {
    const { t } = useTranslation("auth");

    return (
        <PageWrapper>
            <Message
                illustration="warning"
                title={t("telegramError.title")}
                text={t("telegramError.text")}
                action={<OutlineButton type="button" label={t("telegramError.close")} onClick={() => getTelegram()?.close()} />}
            />
        </PageWrapper>
    );
}
