import { useMutation } from "@tanstack/react-query";
import { type ComponentType, type SVGProps, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";

import type { AuthProvider, User } from "@recipe/common";

import { useMergeOffer, useMergeTelegram, useTelegramLogin, useUnlinkProvider } from "@/entities/user";
import { deleteAccount, linkProvider, useSignOut } from "@/features/auth";
import DeleteIcon from "@/shared/assets/icons/icon-delete.svg?react";
import GoogleIcon from "@/shared/assets/icons/icon-google.svg?react";
import SignOutIcon from "@/shared/assets/icons/icon-sign-out.svg?react";
import TelegramIcon from "@/shared/assets/icons/source/icon-telegram.svg?react";
import { OutlineButton } from "@/shared/ui/Buttons";
import { useLoader } from "@/shared/ui/GlobalLoader";
import { ConfirmModal } from "@/shared/ui/Modal";
import { SectionCard } from "@/shared/ui/SectionCard";
import { showToast } from "@/shared/ui/Toast";

import styles from "./AccountSection.module.scss";

const PROVIDERS: { provider: AuthProvider; name: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
    { provider: "google", name: "Google", Icon: GoogleIcon },
    { provider: "telegram", name: "Telegram", Icon: TelegramIcon },
];

// Этот способ входа уже привязан к другому аккаунту
const TAKEN_ERROR = "account_already_linked_to_different_user";

interface Props {
    user: User;
    // В мини-аппе нет сессии сайта: Google привязывается на сайте, Телеграм не отвязать, выйти некуда
    isTelegram: boolean;
}

// Способы входа в аккаунт, выход и удаление аккаунта
export const AccountSection = ({ user, isTelegram }: Props) => {
    const { t } = useTranslation(["profile", "common", "subscription"]);
    // Сервис вернул с ошибкой (?error=...): чаще всего он уже привязан к другому аккаунту
    const [searchParams, setSearchParams] = useSearchParams();
    const linkError = searchParams.get("error");
    const failedProvider = PROVIDERS.find(({ provider }) => provider === searchParams.get("provider")) ?? PROVIDERS[0];
    // Второй аккаунт Telegram — свой же, из бота или мини-аппа: предлагаем объединить
    const isTelegramTaken = linkError === TAKEN_ERROR && failedProvider.provider === "telegram";
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);

    const link = useMutation({ mutationFn: linkProvider });
    const unlink = useUnlinkProvider();
    const canLinkTelegram = useTelegramLogin({ enabled: !isTelegram });
    const { data: mergeOffer, isFetching: isOfferLoading } = useMergeOffer({ enabled: isTelegramTaken });
    const merge = useMergeTelegram();
    const signOut = useSignOut();
    const remove = useMutation({ mutationFn: deleteAccount });

    const isBusy = link.isPending || unlink.isPending || remove.isPending || merge.isPending;
    // Окно подтверждения уже закрыто: дальше котик, пока страница не перезагрузится
    useLoader(remove.isPending || merge.isPending);
    const isFailed = link.isError || unlink.isError || remove.isError || merge.isError;
    const isMergeOpen = isTelegramTaken && !!mergeOffer && !merge.isPending;
    const isLast = user.providers.length < 2;

    // Окно объединения закрыто: метки ошибки в адресе больше не нужны, иначе после обновления страницы оно открылось бы снова
    const clearLinkError = () =>
        setSearchParams((params) => {
            ["error", "error_description", "provider"].forEach((name) => params.delete(name));
            return params;
        }, { replace: true });

    const mergeAccounts = () => {
        clearLinkError();
        merge.mutate(undefined, { onSuccess: () => showToast({ text: t("accounts.merge.done") }) });
    };

    // Что можно сделать со способом входа: кнопка или короткая подсказка
    const renderAction = (provider: AuthProvider) => {
        if (user.providers.includes(provider)) {
            if (isLast || (isTelegram && provider === "telegram")) return null;
            return (
                <OutlineButton
                    label={t("accounts.unlink")}
                    type="button"
                    disabled={isBusy}
                    onClick={() => unlink.mutate(provider)}
                />
            );
        }

        // Вход через Телеграм включают на сервере
        if (provider === "telegram" && !canLinkTelegram) return <span className={styles.hint}>{t("accounts.soon")}</span>;
        if (isTelegram) return <span className={styles.hint}>{t("accounts.onSite")}</span>;

        return (
            <OutlineButton
                label={t("accounts.link")}
                type="button"
                disabled={isBusy}
                onClick={() => link.mutate(provider)}
            />
        );
    };

    return (
        <>
            <SectionCard
                className={styles.providers}
                title={t("accounts.title")}
                description={t("accounts.description")}
            >
                <ul className={styles.list}>
                    {PROVIDERS.map(({ provider, name, Icon }) => (
                        <li key={provider} className={styles.row}>
                            <span className={styles.icon}>
                                <Icon className={styles[provider]} aria-hidden />
                            </span>
                            <span className={styles.text}>
                                <span className={styles.name}>{name}</span>
                                <span className={styles.status}>
                                    {t(user.providers.includes(provider) ? "accounts.linked" : "accounts.notLinked")}
                                </span>
                            </span>
                            {renderAction(provider)}
                        </li>
                    ))}
                </ul>

                {((linkError && !isOfferLoading && !isMergeOpen) || isFailed) && (
                    <p className={styles.error} role="alert">
                        {linkError === TAKEN_ERROR ? t("accounts.taken", { provider: failedProvider.name }) : t("accounts.failed")}
                    </p>
                )}
            </SectionCard>

            <SectionCard title={t("manage")} className={styles.management}>
                <div className={styles.actions}>
                    {!isTelegram && (
                        <button type="button" disabled={isBusy} onClick={() => void signOut()}>
                            <SignOutIcon aria-hidden />
                            {t("signOut")}
                        </button>
                    )}
                    <button
                        type="button"
                        className={styles.danger}
                        disabled={isBusy}
                        onClick={() => setIsDeleteOpen(true)}
                    >
                        <DeleteIcon aria-hidden />
                        {t("deleteAccount")}
                    </button>
                </div>
            </SectionCard>

            <ConfirmModal
                isOpen={isMergeOpen}
                onClose={clearLinkError}
                onConfirm={mergeAccounts}
                title={t("accounts.merge.title")}
                text={t("accounts.merge.text", { recipes: mergeOffer?.recipes ?? 0, drafts: mergeOffer?.drafts ?? 0 })}
                confirmLabel={t("accounts.merge.confirm")}
                isDangerous={false}
            />

            <ConfirmModal
                isOpen={isDeleteOpen}
                onClose={() => setIsDeleteOpen(false)}
                onConfirm={() => {
                    setIsDeleteOpen(false);
                    remove.mutate();
                }}
                title={t("deleteConfirm.title")}
                text={[t("deleteConfirm.text"), user.subscription && t("subscription:plan.deleteNote")].filter(Boolean).join(" ")}
                confirmLabel={t("deleteConfirm.confirm")}
            />
        </>
    );
};
