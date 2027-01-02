import { lazy, type ReactNode, Suspense, useEffect } from "react";
import { useLocation } from "react-router-dom";

import { getGuestPage } from "@/app/router/config";
import { useMe } from "@/entities/user";
import { useSignedOut } from "@/features/auth";
import { ApiError } from "@/shared/api";
import { setBrightBackdrop } from "@/shared/lib/backdrop";
import { getTelegram } from "@/shared/lib/telegram";
import { LoadErrorMessage } from "@/shared/ui/Message";
import { PageWrapper } from "@/shared/ui/PageWrapper";
import { Spinner } from "@/shared/ui/Spinner";

// Экран ошибки нужен только в Telegram и редко: его код качается, только когда он понадобился
const TelegramAuthError = lazy(() => import("./TelegramAuthError").then((m) => ({ default: m.TelegramAuthError })));

interface Props {
    children: ReactNode;
}

// Сайт без входа видит только страницу входа и «О приложении» с ценами. В мини-аппе запросы подписаны initData
export function AuthGate({ children }: Props) {
    const { data, error, isLoading, refetch } = useMe();
    const isSignedOut = useSignedOut();
    const { pathname } = useLocation();

    // 401 важнее уже загруженного профиля: сессия могла истечь, пока приложение открыто
    const isUnauthorized = error instanceof ApiError && error.status === 401;

    const isLogin = isSignedOut || (isUnauthorized && !getTelegram()?.initData);
    useEffect(() => {
        if (isLogin || !isLoading) setBrightBackdrop(isLogin);
    }, [isLoading, isLogin]);

    // Мини-апп входит подписью Telegram, страница входа ему не нужна. Сервер её не принял — объясняем, что делать
    if (getTelegram()?.initData) {
        if (!isUnauthorized) return children;

        return (
            <Suspense fallback={null}>
                <TelegramAuthError />
            </Suspense>
        );
    }

    if (isLogin) {
        const { Component } = getGuestPage(pathname);

        return (
            <Suspense fallback={null}>
                <Component />
            </Suspense>
        );
    }

    // Без сети и без сохранённого профиля приложение всё равно открываем:
    // разделы возьмут последние ответы из кэша service worker и сами покажут ошибку, если их нет
    const isOffline = !!error && !(error instanceof ApiError);
    if (data || isOffline) return children;

    // Сервер ответил ошибкой: пока неизвестно, кто вошёл, не запускаем запросы к остальным разделам
    return (
        <PageWrapper>
            {isLoading ? <Spinner inline delay={0} /> : (
                <LoadErrorMessage error={error} onRetry={() => refetch()} />
            )}
        </PageWrapper>
    );
}
