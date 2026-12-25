import { genericOAuth } from "better-auth/plugins";
import { decodeJwt } from "jose";

// Вход через Telegram на сайте: https://core.telegram.org/bots/telegram-login (OpenID Connect, как у Google).
// Client ID и Client Secret выдаёт BotFather: бот → Login Widget. Пока их нет, вход выключен
const { TELEGRAM_CLIENT_ID: clientId, TELEGRAM_CLIENT_SECRET: clientSecret } = process.env;
const ISSUER = process.env.TELEGRAM_LOGIN_URL ?? "https://oauth.telegram.org";

export const isTelegramLoginEnabled = Boolean(clientId && clientSecret);

// У Telegram нет почты, а Better Auth её требует. Такой же адрес получают те, кто пришёл из мини-аппа или бота
export const toTelegramEmail = (telegramId: string) => `${telegramId}@telegram.invalid`;

const telegramLogin = () =>
    genericOAuth({
        config: [{
            providerId: "telegram",
            name: "Telegram",
            discoveryUrl: `${ISSUER}/.well-known/openid-configuration`,
            clientId: clientId as string,
            clientSecret,
            authentication: "basic",
            tokenUrlParams: { client_id: clientId as string },
            scopes: ["openid", "profile"],
            pkce: true,
            // Подпись токена проверяется всегда. nonce в описании токена у Telegram нет, от подмены ответа защищают state и PKCE
            requireIdTokenVerification: true,
            disableIdTokenNonceBinding: true,
            // Аккаунт узнаём по Telegram id (id), а не по sub: с тем же id приходят мини-апп и бот
            accountSubject: ({ profile }) => String(profile.id),
            getUserInfo: async ({ idToken }) => {
                const claims = idToken ? decodeJwt(idToken) : null;
                if (!claims?.id) return null;

                const id = String(claims.id);
                return {
                    id,
                    sub: claims.sub,
                    name: typeof claims.name === "string" ? claims.name : "",
                    image: typeof claims.picture === "string" ? claims.picture : undefined,
                    email: toTelegramEmail(id),
                    emailVerified: false,
                };
            },
        }],
    });

export const telegramLoginPlugins = () => (isTelegramLoginEnabled ? [telegramLogin()] : []);
