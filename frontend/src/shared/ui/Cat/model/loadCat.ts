import atlas from "@/shared/assets/images/cat/atlas.webp";
import { splashHidden } from "@/shared/lib/splash";

import type { Cat, Dust, Stage } from "../engine";

export interface LiveCat {
    cat: Cat;
    stage: Stage;
    // null — открытка просто гаснет
    dust: Dust | null;
}

const MAX_ATTEMPTS = 3;

let loading: Promise<LiveCat | null> | undefined;
let attempts = 0;
// Котика уже ждут на экране: готовим его без оглядки на простой браузера
let isUrgent = false;

// Передышка между частями подготовки, чтобы страница не замирала
const rest = () => new Promise<void>((resolve) => {
    if (isUrgent || !("requestIdleCallback" in window)) setTimeout(resolve);
    else requestIdleCallback(() => resolve(), { timeout: 1000 });
});

async function load(): Promise<LiveCat | null> {
    // Заставку и первую страницу не задерживаем
    await splashHidden;
    const { createCat, createDust, createReading, createStage } = await import("../engine");
    await rest();
    const stage = await createStage(atlas, 360);
    if (!stage) {
        attempts = MAX_ATTEMPTS;
        return null;
    }

    await rest();
    const cat = createCat(stage, await createReading(rest), "away");
    for (const rehearse of cat.rehearsal) {
        await rest();
        rehearse();
    }

    // Один кадр вхолостую: видеокарта готовит всё нужное заранее
    await rest();
    cat.show("read");
    cat.draw();
    cat.show("away");

    await rest();
    return { cat, stage, dust: createDust() };
}

// null — живого котика не будет: нет WebGL2 или модель не скачалась (тогда попробуем в следующий раз)
export function loadCat(isWanted: boolean): Promise<LiveCat | null> {
    isUrgent ||= isWanted;
    if (!loading) {
        if (attempts >= MAX_ATTEMPTS) return Promise.resolve(null);
        attempts++;
        loading = load().catch(() => null).then((live) => {
            if (!live) loading = undefined;
            return live;
        });
    }
    return loading;
}

// Видеокарта забрала холст: следующий котик собирается заново
export const forgetCat = () => {
    loading = undefined;
};
