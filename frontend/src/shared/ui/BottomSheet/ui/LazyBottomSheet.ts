import { lazyWhenOpen } from "@/shared/lib/lazy";

// Код шторки вместе с headlessui (~21 КБ gzip) для первой отрисовки не нужен: шторки на старте закрыты.
// Качается после заставки или раньше, если человек уже начал пользоваться страницей (app/router/preloadOnFirstAction)
export const { Component: BottomSheet, preload: preloadBottomSheet } = lazyWhenOpen(() =>
    import("./BottomSheet").then((module) => module.BottomSheet),
);
