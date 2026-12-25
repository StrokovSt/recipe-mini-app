import cloudinary, { LIMIT_IMAGE_SIZE, UPLOAD_FOLDER } from "../api/cloudinary";

// Где лежат ролики рецептов. Всё про их хранение здесь: если просмотров станет много, Cloudinary для видео
// сменит хранилище без платы за трафик, и менять придётся этот файл и уборку в media.ts

// Лимит Cloudinary общий для фото и видео, а за превышение аккаунт отключают вместе с фото.
// Поэтому после этой доли новые ролики не берём: рецепт сохранится без видео
const MAX_USED_PERCENT = 70;
const USAGE_TTL_MS = 10 * 60 * 1000;

let lastUsage = { percent: 0, checkedAt: 0 };

export async function hasRoomForVideo() {
    if (Date.now() - lastUsage.checkedAt > USAGE_TTL_MS) {
        const usage: { credits?: { used_percent?: number } } = await cloudinary.api.usage();
        lastUsage = { percent: usage.credits?.used_percent ?? 0, checkedAt: Date.now() };
    }

    return lastUsage.percent < MAX_USED_PERCENT;
}

export async function storeVideo(file: Buffer): Promise<string> {
    return new Promise((resolve, reject) => {
        cloudinary.uploader
            .upload_stream({ resource_type: "video", folder: UPLOAD_FOLDER }, (error, result) => {
                if (result) resolve(result.secure_url);
                else reject(new Error(error?.message ?? "Cloudinary не ответил"));
            })
            .end(file);
    });
}

// Кадр ролика отдельным фото — обложка рецепта. Самый первый кадр часто чёрный, берём через секунду
export async function storeVideoFrame(videoUrl: string): Promise<string | null> {
    const frame = videoUrl.replace("/upload/", "/upload/so_1/").replace(/\.\w+$/, ".jpg");

    try {
        const { secure_url } = await cloudinary.uploader.upload(frame, { folder: UPLOAD_FOLDER, transformation: [LIMIT_IMAGE_SIZE] });
        return secure_url;
    } catch (error) {
        console.warn("Не удалось взять кадр ролика:", error instanceof Error ? error.message : error);
        return null;
    }
}
