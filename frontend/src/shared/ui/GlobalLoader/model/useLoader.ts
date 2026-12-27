import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

import { finishLoading, getLoaderState, handOffLoading, type LoaderOptions, startLoading, subscribeLoader } from "./loaderStore";

interface UseLoaderOptions extends LoaderOptions {
    // Если страница уходит, не дождавшись конца загрузки, котик остаётся до отрисовки следующей.
    // Например, распознавание рецепта: после него открывается форма
    handOff?: boolean;
}

// Загрузка на экране или ещё гаснет: PageWrapper до этого держит контент скрытым
export function useIsLoaderShown() {
    const { isVisible, isLeaving, isSwapping } = useSyncExternalStore(subscribeLoader, getLoaderState);
    return (isVisible || isLeaving) && !isSwapping;
}

// Показывает глобального котика, пока isLoading
export function useLoader(isLoading: boolean, options: UseLoaderOptions = {}) {
    const { scene, label, description, delay, handOff = false } = options;
    const idRef = useRef<number | null>(null);

    // До отрисовки: иначе на кадр не было бы ни сообщения, ни загрузки, которая встаёт на его место
    useLayoutEffect(() => {
        if (idRef.current !== null) {
            finishLoading(idRef.current);
            idRef.current = null;
        }

        if (isLoading) idRef.current = startLoading({ scene, label, description, delay });
    }, [isLoading, scene, label, description, delay]);

    useLayoutEffect(() => () => {
        const id = idRef.current;
        if (id === null) return;

        if (handOff) handOffLoading(id);
        else finishLoading(id);
        idRef.current = null;
    }, [handOff]);
}
