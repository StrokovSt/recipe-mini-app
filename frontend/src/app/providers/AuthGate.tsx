import { type ReactNode, Suspense } from "react";

import { loginPage } from "@/app/router/config";
import { useMe } from "@/entities/user";
import { ApiError } from "@/shared/api";
import { getTelegram } from "@/shared/lib/telegram";

const LoginPage = loginPage.Component;

interface Props {
    children: ReactNode;
}

// Сайт без входа видит только страницу входа. В мини-аппе вход всегда есть: запросы подписаны initData
export function AuthGate({ children }: Props) {
    const { data, error } = useMe();

    if (getTelegram()?.initData) return children;

    // 401 важнее уже загруженного профиля: сессия могла истечь, пока приложение открыто
    if (error instanceof ApiError && error.status === 401) {
        return (
            <Suspense fallback={null}>
                <LoginPage />
            </Suspense>
        );
    }

    // Нет сети или бэкенд недоступен: приложение само покажет ошибку. Пока ждём ответа, на экране заставка
    return data || error ? children : null;
}
