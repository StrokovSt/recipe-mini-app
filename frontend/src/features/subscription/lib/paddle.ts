import type { CheckoutConfig, SubscriptionPeriod } from "@recipe/common";

import { subscriptionApi } from "../api/subscriptionApi";

// Окно оплаты Paddle: https://developer.paddle.com/paddle-js. Их код нельзя хранить у себя, он всегда грузится с их адреса
const SCRIPT_URL = "https://cdn.paddle.com/paddle/v2/paddle.js";

interface Paddle {
    Environment: { set: (environment: "sandbox") => void };
    Initialize: (options: { token: string; eventCallback: (event: { name?: string }) => void }) => void;
    Checkout: {
        open: (options: {
            items: { priceId: string; quantity: number }[];
            customData: { userId: string };
            settings: { theme: "light" | "dark"; locale: string };
        }) => void;
        close: () => void;
    };
}

declare global {
    interface Window {
        Paddle?: Paddle;
    }
}

// Языки, которые в Paddle называются иначе. Украинского и индонезийского там нет: окно откроется на английском
const PADDLE_LOCALES: Record<string, string> = { zh: "zh-Hans", pt: "pt-BR", uk: "en", id: "en" };

const loadScript = () =>
    new Promise<Paddle>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = SCRIPT_URL;
        script.onload = () => (window.Paddle ? resolve(window.Paddle) : reject(new Error("Paddle не загрузился")));
        script.onerror = () => {
            script.remove();
            reject(new Error("Paddle не загрузился"));
        };
        document.head.append(script);
    });

let paid: (() => void) | undefined;
let ready: Promise<{ paddle: Paddle; config: CheckoutConfig }> | undefined;

// Заранее, пока человек читает условия: тогда окно откроется сразу. Не вышло — попробуем ещё раз при нажатии
export function loadPaddle() {
    ready ??= Promise.all([loadScript(), subscriptionApi.getCheckout()]).then(([paddle, config]) => {
        if (config.token.startsWith("test_")) paddle.Environment.set("sandbox");
        paddle.Initialize({
            token: config.token,
            eventCallback: ({ name }) => {
                if (name === "checkout.completed") paid?.();
            },
        });
        return { paddle, config };
    }).catch((error) => {
        ready = undefined;
        throw error;
    });
    return ready;
}

export async function openCheckout(period: SubscriptionPeriod, { language, onPaid }: { language: string; onPaid: () => void }) {
    const { paddle, config } = await loadPaddle();
    paid = onPaid;
    paddle.Checkout.open({
        items: [{ priceId: config.prices[period], quantity: 1 }],
        // По нему сервер узнает, кому включить Плюс
        customData: { userId: config.userId },
        settings: {
            theme: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
            locale: PADDLE_LOCALES[language] ?? language,
        },
    });
}

export const closeCheckout = () => window.Paddle?.Checkout.close();
