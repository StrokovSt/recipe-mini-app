import { useLayoutEffect, useState } from "react";

import { isCatLeaving, subscribeCat } from "./catStore";

// Скрыто ли содержимое на том месте, откуда уходит котик. Оно появляется с хлопком книжки, частицы летят уже над ним.
// isBusy — ещё идёт загрузка. Дальше содержимое больше не прячется, даже если котик придёт и уйдёт снова
export function useAfterCat(isBusy: boolean) {
    const [isWaiting, setIsWaiting] = useState(() => isBusy || isCatLeaving());

    useLayoutEffect(() => {
        if (isBusy) return setIsWaiting(true);

        // К этому моменту новое содержимое уже попросило котика остаться, если он ему нужен
        setIsWaiting(isCatLeaving());
        return subscribeCat(() => {
            if (!isCatLeaving()) setIsWaiting(false);
        });
    }, [isBusy]);

    return isBusy || isWaiting;
}
