import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { User } from "@recipe/common";

import { getTelegram } from "@/shared/lib/telegram";
import { OutlineButton, RegularButton } from "@/shared/ui/Buttons";
import { SectionCard } from "@/shared/ui/SectionCard";
import { showToast } from "@/shared/ui/Toast";

import { subscriptionApi } from "../../api/subscriptionApi";
import { canBuy } from "../../lib/canBuy";
import { formatRenewal } from "../../lib/formatRenewal";
import { PlusSheet } from "../PlusSheet/PlusSheet";

import styles from "./PlanCard.module.scss";

const PlusPlan = ({ subscription }: Pick<User, "subscription">) => {
    const { t, i18n } = useTranslation("subscription");
    const portal = useMutation({
        mutationFn: subscriptionApi.getPortal,
        onSuccess: ({ url }) => {
            const telegram = getTelegram();
            if (telegram) telegram.openLink(url);
            // Не новая вкладка: после ожидания ответа браузер принял бы её за всплывающее окно
            else window.location.assign(url);
        },
        onError: () => showToast({ text: t("plan.manageFailed") }),
    });

    return (
        <SectionCard
            className={styles.plus}
            title={t("plus")}
            description={t(subscription?.isCancelled ? "plan.cancelled" : "plan.thanks")}
        >
            {/* Подаренный Плюс: ни срока, ни оплаты */}
            {subscription && (
                <div className={styles.details}>
                    <dl className={styles.period}>
                        <div>
                            <dt>{t("plan.period")}</dt>
                            <dd>{t(`plan.${subscription.period}`)}</dd>
                        </div>
                        {!subscription.isPastDue && (
                            <div>
                                <dt>{t(subscription.isCancelled ? "plan.endsOn" : "plan.renewsOn")}</dt>
                                <dd>{new Date(subscription.periodEnd).toLocaleDateString(i18n.language, { day: "numeric", month: "long", year: "numeric" })}</dd>
                            </div>
                        )}
                    </dl>
                    {subscription.isPastDue && <p className={styles.warning} role="status">{t("plan.pastDue")}</p>}
                    <OutlineButton
                        className={styles.manage}
                        type="button"
                        label={t("plan.manage")}
                        disabled={portal.isPending}
                        onClick={() => portal.mutate()}
                    />
                </div>
            )}
        </SectionCard>
    );
};

const FreePlan = ({ imports }: { imports: NonNullable<User["monthlyImports"]> }) => {
    const { t, i18n } = useTranslation("subscription");
    const [isOpen, setIsOpen] = useState(false);
    // Если лимит уменьшат, сделанного окажется больше, чем можно
    const used = Math.min(imports.used, imports.limit);

    return (
        <SectionCard className={styles.plan} title={t("plan.free")}>
            <div>
                <dl className={styles.lines}>
                    <div>
                        <dt>{t("plan.used")}</dt>
                        <dd>{t("plan.usedOf", { used, limit: imports.limit })}</dd>
                    </div>
                </dl>
                <div className={styles.bar} aria-hidden><span style={{ width: `${(used / imports.limit) * 100}%` }} /></div>
                <p className={styles.hint}>{t("plan.renews", { date: formatRenewal(imports.renewsAt, i18n.language), limit: imports.limit })}</p>
            </div>
            {canBuy() && (
                <>
                    <RegularButton className={styles.more} type="button" label={t("plan.more")} onClick={() => setIsOpen(true)} />
                    <PlusSheet isOpen={isOpen} onClose={() => setIsOpen(false)} />
                </>
            )}
        </SectionCard>
    );
};

// План человека в профиле. Пока оплата на сервере не подключена, карточки нет
export const PlanCard = ({ user }: { user: User }) => {
    if (user.plan === "PRO") return <PlusPlan subscription={user.subscription} />;
    return user.monthlyImports ? <FreePlan imports={user.monthlyImports} /> : null;
};
