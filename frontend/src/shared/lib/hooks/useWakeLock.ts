import { useEffect } from "react";

// Экран телефона и планшета не гаснет, пока открыта страница (рецепт на кухне листают редко).
// Браузер снимает блокировку, когда вкладку свернули, поэтому после возвращения просим снова.
// Не умеет или отказал (старый WebView, режим экономии заряда) — экран гаснет как обычно
export function useWakeLock() {
    useEffect(() => {
        if (!("wakeLock" in navigator) || !matchMedia("(pointer: coarse)").matches) return;

        let lock: WakeLockSentinel | null = null;
        let isActive = true;

        const request = async () => {
            if (document.visibilityState !== "visible") return;
            try {
                const next = await navigator.wakeLock.request("screen");
                // Пока браузер отвечал, страницу уже закрыли
                if (isActive) lock = next;
                else void next.release();
            } catch {
                // Отказ не мешает читать рецепт
            }
        };

        void request();
        document.addEventListener("visibilitychange", request);

        return () => {
            isActive = false;
            document.removeEventListener("visibilitychange", request);
            void lock?.release();
        };
    }, []);
}
