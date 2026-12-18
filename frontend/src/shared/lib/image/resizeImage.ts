export interface ResizeOptions {
    // Длинная сторона в пикселях, не больше
    maxSide: number;
    // Качество JPEG, от 0 до 1
    quality: number;
}

// Размер, в который картинка влезает длинной стороной в maxSide. Пропорции сохраняются, маленькие не растягиваются
export const fitSize = (width: number, height: number, maxSide: number) => {
    const scale = Math.min(1, maxSide / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

// Что перекодируем в JPEG. GIF (может быть анимацией) и SVG (рисунок, а не фото) отправляем как есть.
// HEIC с iPhone откроет только Safari, в остальных браузерах он уйдёт как есть
const RESIZABLE_TYPE = /^image\/(jpeg|png|webp|avif|bmp|heic|heif)$/;
// Эти браузеры показывают везде: небольшой файл такого формата не пересжимаем, чтобы не терять качество
const WEB_TYPE = /^image\/(jpeg|png|webp)$/;
const SMALL_FILE_BYTES = 500 * 1024;

const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Не удалось открыть картинку"));
        image.src = src;
    });

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

// Фото с телефона весит 5–10 МБ: перед отправкой уменьшаем его в браузере и сжимаем в JPEG.
// Поворот из EXIF браузер применяет сам, а сами EXIF (с ними и место съёмки) в копию не попадают.
// Не вышло (формат не открылся, не хватило памяти) или копия тяжелее оригинала — отдаём оригинал
export async function resizeImage(file: File, { maxSide, quality }: ResizeOptions): Promise<File> {
    if (!RESIZABLE_TYPE.test(file.type)) return file;

    const src = URL.createObjectURL(file);

    try {
        const image = await loadImage(src);
        const { naturalWidth, naturalHeight } = image;
        if (!naturalWidth || !naturalHeight) return file;

        const { width, height } = fitSize(naturalWidth, naturalHeight, maxSide);
        const isSmall = width === naturalWidth && file.size <= SMALL_FILE_BYTES && WEB_TYPE.test(file.type);
        if (isSmall) return file;

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext("2d");
        if (!context) return file;

        // В JPEG нет прозрачности: без белого фона прозрачные места PNG станут чёрными
        context.fillStyle = "#fff";
        context.fillRect(0, 0, width, height);
        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, width, height);

        const blob = await toJpeg(canvas, quality);
        if (!blob || blob.size >= file.size) return file;

        const name = `${file.name.replace(/\.[^.]*$/, "") || "photo"}.jpg`;
        return new File([blob], name, { type: "image/jpeg", lastModified: file.lastModified });
    } catch {
        return file;
    } finally {
        URL.revokeObjectURL(src);
    }
}
