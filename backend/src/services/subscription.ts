import type { User } from "@prisma/client";
import { z } from "zod";

import type { MonthlyImports, Subscription, SubscriptionPeriod } from "@recipe/common";

import { FREE_IMPORTS_PER_MONTH } from "../config/limits";
import { HttpError } from "../lib/httpError";
import { callPaddle, getPaddle } from "../lib/paddle";
import prisma from "../lib/prisma";
import { alertAdmin } from "./alerts";
import { countImports } from "./importCount";

const DAY_MS = 24 * 60 * 60 * 1000;
// Продление списывается в последний день срока, и событие о нём может задержаться
const RENEWAL_GRACE_MS = 2 * DAY_MS;
// Карта не сработала: Paddle повторяет списание, а человек успевает её поменять
const PAST_DUE_GRACE_MS = 7 * DAY_MS;

// Действует ли Плюс прямо сейчас
export const hasPlus = ({ plan, planExpiry }: Pick<User, "plan" | "planExpiry">) =>
    plan === "PRO" && (!planExpiry || planExpiry.getTime() > Date.now());

// Сколько распознаваний осталось в этом месяце. Месяц по UTC: на сервере другого времени нет.
// Пока оплатить Плюс нельзя, лимита тоже нет
export async function getMonthlyImports(user: Pick<User, "id" | "plan" | "planExpiry">): Promise<MonthlyImports | null> {
    if (!getPaddle() || hasPlus(user)) return null;

    const now = new Date();
    const [year, month] = [now.getUTCFullYear(), now.getUTCMonth()];
    return {
        used: await countImports(new Date(Date.UTC(year, month)), user.id),
        limit: FREE_IMPORTS_PER_MONTH,
        renewsAt: new Date(Date.UTC(year, month + 1)).toISOString(),
    };
}

// Подписка, по которой сейчас действует Плюс
export async function getSubscription(userId: string): Promise<Subscription | null> {
    const found = await prisma.subscription.findFirst({
        where: { userId, accessUntil: { gt: new Date() }, status: { not: "canceled" } },
        orderBy: { accessUntil: "desc" },
    });
    return found && {
        period: found.period as SubscriptionPeriod,
        periodEnd: (found.periodEnd ?? found.accessUntil).toISOString(),
        isCancelled: found.isCancelled,
        isPastDue: found.status === "past_due",
    };
}

// Клиент внутри транзакции
type Transaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

// План человека по всем его подпискам: их бывает две, если оформил второй раз. Бессрочный подаренный Плюс не трогаем
export async function refreshPlan(tx: Transaction, userId: string) {
    const last = await tx.subscription.findFirst({ where: { userId }, orderBy: { accessUntil: "desc" }, select: { accessUntil: true } });
    if (!last) return;

    await tx.user.updateMany({
        where: { id: userId, NOT: { plan: "PRO", planExpiry: null } },
        data: { plan: "PRO", planExpiry: last.accessUntil },
    });
}

// Из события берём только нужное: https://developer.paddle.com/webhooks/subscriptions/subscription-updated
const subscriptionEventSchema = z.object({
    event_type: z.string().startsWith("subscription."),
    occurred_at: z.coerce.date(),
    data: z.object({
        id: z.string(),
        status: z.string(),
        customer_id: z.string(),
        custom_data: z.object({ userId: z.string() }).partial().nullish(),
        billing_cycle: z.object({ interval: z.string() }),
        current_billing_period: z.object({ ends_at: z.coerce.date() }).nullish(),
        scheduled_change: z.object({ action: z.string() }).nullish(),
    }),
});

// Событие Paddle о подписке. Остальные события не нужны. Ошибка — Paddle пришлёт его ещё раз
export async function applySubscriptionEvent(event: unknown) {
    const parsed = subscriptionEventSchema.safeParse(event);
    if (!parsed.success) {
        const type = String((event as { event_type?: unknown } | null)?.event_type);
        if (type.startsWith("subscription.")) alertAdmin("paddle-event", `Непонятное событие Paddle: ${type}`, parsed.error);
        return;
    }

    const { occurred_at: eventAt, data } = parsed.data;
    const isMissed = await prisma.$transaction(async (tx) => {
        // События одной подписки приходят разом: второе ждёт первого
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${data.id}))`;

        const known = await tx.subscription.findUnique({ where: { id: data.id } });
        if (known && known.eventAt > eventAt) return false;

        // Известная подписка могла перейти к другому аккаунту при объединении, поэтому custom_data только для новой
        const userId = known?.userId ?? data.custom_data?.userId;
        if (!userId || !(await tx.user.findUnique({ where: { id: userId }, select: { id: true } }))) return data.status !== "canceled";

        const periodEnd = data.current_billing_period?.ends_at ?? known?.periodEnd ?? null;
        const isCancelled = data.status === "canceled" || data.scheduled_change?.action === "cancel";
        const getAccessUntil = () => {
            if (data.status === "past_due") {
                return known?.status === "past_due" ? known.accessUntil : new Date(eventAt.getTime() + PAST_DUE_GRACE_MS);
            }
            if (!["active", "trialing"].includes(data.status) || !periodEnd) return eventAt;
            return isCancelled ? periodEnd : new Date(periodEnd.getTime() + RENEWAL_GRACE_MS);
        };

        const values = {
            userId,
            customerId: data.customer_id,
            status: data.status,
            period: data.billing_cycle.interval,
            periodEnd,
            accessUntil: getAccessUntil(),
            isCancelled,
            eventAt,
        };
        await tx.subscription.upsert({ where: { id: data.id }, create: { id: data.id, ...values }, update: values });
        await refreshPlan(tx, userId);
        return false;
    });

    // Деньги списаны, а включать Плюс некому: вернуть их может только хозяин
    if (isMissed) alertAdmin(`paddle-user:${data.id}`, `Подписка ${data.id} оплачена, а аккаунта нет. Отмени её в Paddle и верни деньги`);
}

// Страница Paddle, где человек меняет карту, смотрит чеки и отменяет подписку. Ссылка временная
export async function getPortalUrl(userId: string): Promise<string> {
    const found = await prisma.subscription.findFirst({ where: { userId }, orderBy: { accessUntil: "desc" } });
    if (!found) throw new HttpError(404, "Подписки нет");

    const { urls } = await callPaddle<{ urls: { general: { overview: string } } }>(`/customers/${found.customerId}/portal-sessions`, { subscription_ids: [found.id] });
    return urls.general.overview;
}

// Аккаунт удаляют: без этого Paddle списывал бы деньги и дальше. Не вышло — аккаунт пока не удаляем
export async function cancelSubscriptions(userId: string) {
    const active = await prisma.subscription.findMany({ where: { userId, status: { not: "canceled" } }, select: { id: true } });
    for (const { id } of active) {
        await callPaddle(`/subscriptions/${id}/cancel`, { effective_from: "immediately" }).catch((error: Error) => {
            // Уже отменена, а событие об этом до нас не дошло
            if (!error.message.includes("subscription_is_canceled")) throw error;
        });
        // Второе удаление после сбоя не должно отменять уже отменённое
        await prisma.subscription.update({ where: { id }, data: { status: "canceled", isCancelled: true } });
    }
}
