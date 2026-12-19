import { lazy, type ReactNode, Suspense } from "react";

import { loginPage } from "@/app/router/config";
import { useMe } from "@/entities/user";
import { ApiError } from "@/shared/api";
import { getTelegram } from "@/shared/lib/telegram";

const LoginPage = loginPage.Component;
// Экран ошибки нужен только в Telegram и редко: его код качается, только когда он понадобился
const TelegramAuthError = lazy(() => import("./TelegramAuthError").then((m) => ({ default: m.TelegramAuthError })));

interface Props {
    children: ReactNode;
}

// Сайт без входа видит только страницу входа. В мини-аппе запросы подписаны initData
export function AuthGate({ children }: Props) {
    const { data, error } = useMe();

    // 401 важнее уже загруженного профиля: сессия могла истечь, пока приложение открыто
    const isUnauthorized = error instanceof ApiError && error.status === 401;

    // Мини-апп входит подписью Telegram, страница входа ему не нужна. Сервер её не принял — объясняем, что делать
    if (getTelegram()?.initData) {
        if (!isUnauthorized) return children;

        return (
            <Suspense fallback={null}>
                <TelegramAuthError />
            </Suspense>
        );
    }

    if (isUnauthorized) {
        return (
            <Suspense fallback={null}>
                <LoginPage />
            </Suspense>
        );
    }

    // Нет сети или бэкенд недоступен: приложение само покажет ошибку. Пока ждём ответа, на экране заставка
    return data || error ? children : null;
}
