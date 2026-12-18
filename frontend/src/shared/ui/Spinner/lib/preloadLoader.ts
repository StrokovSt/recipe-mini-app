import { getAnimations } from "@/shared/lib/animations";
import { splashHidden } from "@/shared/lib/splash";

import { DEFAULT_LOADER, type LoaderName, LOADERS } from "../config/loaders";
import { getVideoUrl, isApple, setLoaded } from "./getLoaderSrc";

// Каждый котик качается один раз, сколько бы мест его ни просили
const preloads = new Set<LoaderName>();

// Файл целиком в память: дальше video и постер берут его оттуда, без нового запроса
const download = (url: string) =>
    fetch(url)
        .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(url))))
        .then((blob) => URL.createObjectURL(blob));

// Safari играет видео кусками (Range-запросы) и с blob: капризен: ему обычная ссылка, её подхватит HTTP-кэш
const preloadVideo = async (name: LoaderName) => {
    const url = getVideoUrl(name);
    if (isApple) await fetch(url);
    else setLoaded(name, "src", await download(url));
};

export function preloadLoader(name: LoaderName = DEFAULT_LOADER) {
    if (preloads.has(name)) return;
    preloads.add(name);

    const poster = download(LOADERS[name].poster).then((url) => {
        setLoaded(name, "poster", url);
        const image = new Image();
        image.src = url;
        return image.decode();
    });

    // Видео после постера: на медленной сети они не делят её, и неподвижный котик виден раньше
    Promise.all([poster.catch(() => undefined), splashHidden])
        .then(() => getAnimations() ? preloadVideo(name) : undefined)
        .catch(() => undefined);
}
