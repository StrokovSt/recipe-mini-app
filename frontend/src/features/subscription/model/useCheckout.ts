import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import type { SubscriptionPeriod } from "@recipe/common";

import { meQuery, USER_KEYS } from "@/entities/user";
import { showToast } from "@/shared/ui/Toast";

import { closeCheckout, openCheckout } from "../lib/paddle";

const CHECK_MS = 2000;
const MAX_CHECKS = 30;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Оплата в окне Paddle. Плюс включает сервер, когда Paddle сообщит ему об оплате: обычно это пара секунд
export function useCheckout() {
    const { t, i18n } = useTranslation("subscription");
    const queryClient = useQueryClient();

    const waitForPlus = async () => {
        for (let check = 0; check < MAX_CHECKS; check++) {
            await sleep(CHECK_MS);
            const user = await meQuery.queryFn().catch(() => null);
            if (user?.plan !== "PRO") continue;

            queryClient.setQueryData(USER_KEYS.me, user);
            closeCheckout();
            showToast({ text: t("checkout.done") });
            return;
        }
        closeCheckout();
        showToast({ text: t("checkout.wait") });
    };

    return (period: SubscriptionPeriod) =>
        openCheckout(period, { language: i18n.language, onPaid: () => void waitForPlus() })
            .catch(() => showToast({ text: t("checkout.failed") }));
}
