import { type RefObject, useEffect, useRef } from "react";

import { useLayoutMode } from "@/shared/lib/layout";

// Прокрутка замерла: человек остановился и читает
const REST_MS = 400;
// Сколько после чтения можно добираться до вкладок наверху, чтобы это считалось «заглянул и вернусь»
const RETURN_MS = 10_000;

interface Rest {
    top: number;
    // Когда с этого места поехали дальше
    leftAt?: number;
}

interface TabPlacesProps<T> {
    tab: T;
    // Карточка с вкладками и содержимое открытой вкладки
    contentRef: RefObject<HTMLElement | null>;
    panelRef: RefObject<HTMLElement | null>;
    // Своя колонка: прокручивается только содержимое вкладки
    isColumn: boolean;
}

// Помнит, до какого места дочитали каждую вкладку: заглянул с шестого шага в ингредиенты и вернулся на шестой шаг.
// На компьютере вкладки всегда на виду, место — просто прокрутка вкладки. На телефоне до вкладок надо подняться
// к началу списка, поэтому там место — где человек читал перед тем, как поехал наверх
export function useTabPlaces<T extends string>({ tab, contentRef, panelRef, isColumn }: TabPlacesProps<T>) {
    const isPhone = useLayoutMode() === "phone";
    const placesRef = useRef(new Map<T, number>());
    const restRef = useRef<Rest | null>(null);

    const getScroller = () => {
        if (isColumn) return panelRef.current;
        return isPhone ? contentRef.current?.closest("main") : contentRef.current?.parentElement;
    };

    useEffect(() => {
        const page = contentRef.current?.closest("main");
        if (!isPhone || !page) return;

        let timer: ReturnType<typeof setTimeout> | undefined;
        const stopHandler = () => {
            const view = page.getBoundingClientRect();
            const list = panelRef.current?.getBoundingClientRect();
            // Начало списка ещё на экране: вкладки рядом, это не чтение, а путь к ним
            if (!list || list.top > view.top) return;
            // Дочитали до конца: возвращаться некуда, вкладка откроется с начала
            restRef.current = list.bottom > view.bottom ? { top: page.scrollTop } : null;
        };
        const scrollHandler = () => {
            if (restRef.current && !restRef.current.leftAt) restRef.current.leftAt = Date.now();
            clearTimeout(timer);
            timer = setTimeout(stopHandler, REST_MS);
        };

        page.addEventListener("scroll", scrollHandler, { passive: true });
        return () => {
            clearTimeout(timer);
            page.removeEventListener("scroll", scrollHandler);
        };
    }, [isPhone, contentRef, panelRef]);

    // Вызывается до смены вкладки: запоминает место прежней и отдаёт, куда прокрутить новую
    const leaveTab = (next: T) => {
        const places = placesRef.current;
        const scroller = getScroller();
        const start = isColumn ? 0 : contentRef.current?.offsetTop ?? 0;
        let place: number | undefined;

        if (isPhone) {
            const rest = restRef.current;
            restRef.current = null;
            if (rest?.leftAt && Date.now() - rest.leftAt < RETURN_MS) place = rest.top;
        } else if (scroller && scroller.scrollTop > start) {
            place = scroller.scrollTop;
        }

        if (place === undefined) places.delete(tab);
        else places.set(tab, place);

        return { scroller, start, place: places.get(next) };
    };

    return leaveTab;
}
