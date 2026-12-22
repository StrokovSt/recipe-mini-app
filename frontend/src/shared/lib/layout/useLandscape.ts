import { useSyncExternalStore } from "react";

const landscape = matchMedia("(orientation: landscape)");

const subscribe = (onChange: () => void) => {
    landscape.addEventListener("change", onChange);
    return () => landscape.removeEventListener("change", onChange);
};

// Экран лежит на боку. На планшете список и рецепт тогда стоят рядом
export const useLandscape = () => useSyncExternalStore(subscribe, () => landscape.matches);
