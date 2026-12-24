import { type RefObject, useLayoutEffect } from "react";

import { getCatPoint } from "@/shared/ui/Cat";

// Ставит сообщение по высоте так, чтобы котик оказался в общей для всех экранов точке, сколько бы текста под ним ни было.
// Над сообщением стоит что-то ещё или места мало — ближе к ней, насколько позволяет свободное место
export function useCatPoint(messageRef: RefObject<HTMLElement | null>, panelRef: RefObject<HTMLElement | null>) {
    useLayoutEffect(() => {
        const message = messageRef.current;
        const panel = panelRef.current;
        const cat = panel?.querySelector<HTMLElement>("[data-cat]");
        if (!message || !panel || !cat) return;

        const place = () => {
            const free = message.clientHeight - panel.offsetHeight;
            const catCenter = cat.offsetTop + cat.offsetHeight / 2;
            const margin = getCatPoint(message) - catCenter;
            panel.style.marginTop = `${Math.max(0, Math.min(margin, free))}px`;
        };

        place();
        const observer = new ResizeObserver(place);
        observer.observe(message);
        observer.observe(panel);
        return () => observer.disconnect();
    }, [messageRef, panelRef]);
}
