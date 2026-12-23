import { useSyncExternalStore } from "react";

// Из аккаунта вышли: AuthGate сразу показывает экран входа, не дожидаясь сервера.
// Обратно в false — только если выйти не удалось: вход всегда идёт через страницу Google и открывает приложение заново
let isSignedOut = false;
const listeners = new Set<() => void>();

export const setSignedOut = (value: boolean) => {
    isSignedOut = value;
    listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const useSignedOut = () => useSyncExternalStore(subscribe, () => isSignedOut);
