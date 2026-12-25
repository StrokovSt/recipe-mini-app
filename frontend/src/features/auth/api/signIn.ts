import type { AuthProvider } from "@recipe/common";

import { api } from "@/shared/api";

import { waitForSignOut } from "./signOut";

// Better Auth отдаёт адрес страницы входа сервиса. После входа он вернёт на эту же страницу,
// при ошибке — тоже на неё, с ?error=<код> в адресе
// и с ?provider=<сервис>: по нему понятно, что именно не привязалось. Метки прошлой неудачи убираем, иначе ошибка осталась бы и после успеха
const goToProvider = async (path: string, provider: AuthProvider) => {
    const page = new URL(location.href);
    ["error", "error_description", "provider"].forEach((name) => page.searchParams.delete(name));
    const callbackURL = page.href;
    page.searchParams.set("provider", provider);

    const { url } = await api.post<{ url: string }>(path, { provider, callbackURL, errorCallbackURL: page.href });
    location.assign(url);
};

// Вход на сайте через Google и т. п.
export const signIn = async (provider: AuthProvider) => {
    await waitForSignOut();
    await goToProvider("/api/auth/sign-in/social", provider);
};

// Привязать ещё один способ входа к аккаунту, в который уже вошли
export const linkProvider = (provider: AuthProvider) => goToProvider("/api/auth/link-social", provider);
