import { useQueryClient } from "@tanstack/react-query";
import i18next from "i18next";
import { useNavigate } from "react-router-dom";

import { AppRoute } from "@/app/router/routes";
import { USER_KEYS } from "@/entities/user";
import { animateScreenChange } from "@/shared/lib/animations";
import { getErrorMessage } from "@/shared/lib/errors";
import { showToast } from "@/shared/ui/Toast";

import { signOut } from "../api/signOut";
import { setSignedOut } from "./signedOut";

// Экран меняется с растворением, поэтому не в тот же миг: дожидаемся, когда он сменился
const showSignedOut = (value: boolean) => new Promise<void>((resolve) => {
    animateScreenChange(() => {
        setSignedOut(value);
        resolve();
    });
});

// Выход на сайте: экран входа виден сразу после нажатия, сессию сервер закрывает в это время.
// Не вышло — возвращаем приложение и говорим об этом
export function useSignOut() {
    const queryClient = useQueryClient();
    const navigate = useNavigate();

    const leave = async () => {
        // Сначала закрываем страницы: форма рецепта успевает отправить последние правки, пока сессия ещё жива
        await showSignedOut(true);

        try {
            await signOut();
        }
        catch {
            await showSignedOut(false);
            showToast({ text: getErrorMessage(undefined), action: { label: i18next.t("loadError.retry"), onClick: () => void leave() } });
            return;
        }

        // Адрес чужого рецепта и загруженные данные следующему аккаунту не нужны
        navigate(AppRoute.Home, { replace: true });
        queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== USER_KEYS.me[0] });
        void queryClient.resetQueries({ queryKey: USER_KEYS.me });
    };

    return leave;
}
